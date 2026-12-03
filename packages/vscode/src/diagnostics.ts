// Editor diagnostics for task file format issues (bad status, duplicate id, unknown field, ...): the issues
// the Attention list reports from git, here parsed from the editor's text so they show while typing.
import * as fs from 'fs';
import * as vscode from 'vscode';
import { contextPathsFor, isContextFile, issuesInText } from '@speclog/core';
import type { SourceFile } from '@speclog/core';
import { repoForFile, resolveInRepo } from './files';
import type { SpeclogHost } from './host';
import { SECTION } from './settings';
import { issueKindLabel } from './strings';

const SETTING = 'diagnostics.enabled';
/** Wait after the last keystroke before parsing again. */
const TYPING_MS = 300;

export class TaskDiagnostics implements vscode.Disposable {
  private readonly collection = vscode.languages.createDiagnosticCollection('speclog');
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly subscriptions: vscode.Disposable[];

  constructor(private readonly host: SpeclogHost) {
    this.subscriptions = [
      this.collection,
      host.onDidChangeState(() => this.updateAll()),
      vscode.workspace.onDidOpenTextDocument((d) => this.update(d)),
      vscode.workspace.onDidChangeTextDocument((e) => this.schedule(e.document)),
      vscode.workspace.onDidCloseTextDocument((d) => {
        this.cancel(d.uri);
        this.collection.delete(d.uri);
      }),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(`${SECTION}.${SETTING}`)) this.updateAll();
      }),
    ];
    this.updateAll();
  }

  private enabled(): boolean {
    return vscode.workspace.getConfiguration(SECTION).get<boolean>(SETTING) !== false;
  }

  private schedule(doc: vscode.TextDocument): void {
    this.cancel(doc.uri);
    this.timers.set(doc.uri.toString(), setTimeout(() => {
      this.timers.delete(doc.uri.toString());
      this.update(doc);
      // A changed Backlog.md config changes how the other open task files read.
      const where = this.locate(doc);
      if (where && isContextFile(where.rel)) this.updateAll();
    }, TYPING_MS));
  }

  private cancel(uri: vscode.Uri): void {
    const key = uri.toString();
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
  }

  private updateAll(): void {
    for (const d of vscode.workspace.textDocuments) this.update(d);
  }

  /** The scanned repository holding doc and its repo-relative path; undefined before the first scan. */
  private locate(doc: vscode.TextDocument): { repoPath: string; rel: string } | undefined {
    if (doc.uri.scheme !== 'file') return undefined;
    const ws = this.host.currentState()?.workspace;
    return ws ? repoForFile(ws.snapshots.map((s) => s.repo.path), doc.uri.fsPath) : undefined;
  }

  private update(doc: vscode.TextDocument): void {
    if (doc.isClosed) return;
    const where = this.enabled() ? this.locate(doc) : undefined;
    const issues = where ? issuesInText(where.rel, doc.getText(), this.context(where.repoPath, where.rel)) : [];
    if (issues.length === 0) {
      this.collection.delete(doc.uri);
      return;
    }
    this.collection.set(doc.uri, issues.map((i) => {
      const line = doc.lineAt(Math.min(Math.max(0, i.line - 1), doc.lineCount - 1));
      const start = line.firstNonWhitespaceCharacterIndex;
      const range = new vscode.Range(line.lineNumber, start, line.lineNumber, Math.max(start + 1, line.text.length));
      const d = new vscode.Diagnostic(range, `${issueKindLabel(i.kind)}: ${i.detail}`, vscode.DiagnosticSeverity.Warning);
      d.source = 'Speclog';
      d.code = i.kind;
      return d;
    }));
  }

  /** The files reading rel depends on, from open editors first, else from disk (working tree). */
  private context(repoPath: string, rel: string): SourceFile[] {
    const out: SourceFile[] = [];
    for (const p of contextPathsFor(rel)) {
      const full = resolveInRepo(repoPath, p);
      if (!full) continue;
      const open = vscode.workspace.textDocuments.find((d) => d.uri.scheme === 'file' && d.uri.fsPath === full);
      if (open) {
        out.push({ path: p, text: open.getText() });
        continue;
      }
      try {
        out.push({ path: p, text: fs.readFileSync(full, 'utf8') });
      } catch {
        // Absent: Backlog.md uses its defaults.
      }
    }
    return out;
  }

  dispose(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    for (const d of this.subscriptions.splice(0)) d.dispose();
  }
}
