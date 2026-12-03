// CodeLens in task files: above each item heading, its status as git has it and a Send to agent action.
// Lines come from the editor's text, statuses from the scan (read from git), so an item whose entry is not
// committed yet says so instead of showing the file's own status.
import * as vscode from 'vscode';
import {
  EditorItem, ResolvedItem, Status, TreeNode, Workspace, agentAvailability, applyPreset, buildTree, editorItems, isTaskFile,
  sourceBranch,
} from '@speclog/core';
import { keyOfItem } from './dto';
import { repoForFile } from './files';
import type { SpeclogHost } from './host';
import { SECTION } from './settings';

export const SHOW_ITEM_COMMAND = 'speclog.showItem';

function statusName(s: Status): string {
  switch (s) {
    case 'open': return vscode.l10n.t('Not started');
    case 'partial': return vscode.l10n.t('Partial');
    case 'bug': return vscode.l10n.t('Bug');
    case 'verify': return vscode.l10n.t('Needs verification');
    case 'decision': return vscode.l10n.t('Needs decision');
    case 'dropped': return vscode.l10n.t('Dropped');
    case 'done': return vscode.l10n.t('Done');
    case 'onBranch': return vscode.l10n.t('On branch');
    case 'unverified': return vscode.l10n.t('Unverified');
  }
}

/** The status text of a lens. */
export function lensTitle(ws: Workspace, e: EditorItem): string {
  const r = e.resolved;
  if (!r) return vscode.l10n.t('Speclog: not committed yet');
  if (r.status === 'done') {
    if (e.closing) return vscode.l10n.t('Speclog: Done in {0} on {1}', e.closing.hash.slice(0, 7), e.closing.date);
    if (r.historical) {
      return r.doneDate ? vscode.l10n.t('Speclog: Done on {0} (task file history)', r.doneDate)
        : vscode.l10n.t('Speclog: Done (task file history)');
    }
    if (r.trustedFromFile) return vscode.l10n.t('Speclog: Done (from file)');
    if (r.flaggedUnverified) return vscode.l10n.t('Speclog: Done (unverified, no closing commit)');
  }
  if (r.status === 'onBranch') {
    const branches = r.branches.length > 0 ? r.branches : [sourceBranch(ws, r)].filter((b) => b !== '');
    return branches.length > 0 ? vscode.l10n.t('Speclog: On branch {0}', branches.join(', '))
      : vscode.l10n.t('Speclog: On branch');
  }
  if (r.status === 'unverified') return vscode.l10n.t('Speclog: Unverified (done in the file, no closing commit)');
  return vscode.l10n.t('Speclog: {0}', statusName(r.status));
}

function lensTooltip(e: EditorItem): string {
  if (!e.resolved) {
    return vscode.l10n.t('Speclog reads task files from git; this item shows its status once its file is committed.');
  }
  return e.closing ? vscode.l10n.t('{0} (click to show the item in Speclog)', e.closing.subject)
    : vscode.l10n.t('Show the item in Speclog');
}

export class TaskCodeLensProvider implements vscode.CodeLensProvider, vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeCodeLenses = this.changed.event;
  private readonly subscriptions: vscode.Disposable[];
  /** Item keys of the unfiltered program tree, built once per scanned workspace. */
  private keyTree: { ws: Workspace; tree: TreeNode } | undefined;

  constructor(private readonly host: SpeclogHost) {
    this.subscriptions = [
      this.changed,
      host.onDidChangeState(() => this.changed.fire()),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(`${SECTION}.codeLens.enabled`)) this.changed.fire();
      }),
    ];
  }

  provideCodeLenses(doc: vscode.TextDocument): vscode.CodeLens[] {
    if (doc.uri.scheme !== 'file' || vscode.workspace.getConfiguration(SECTION).get<boolean>('codeLens.enabled') === false) return [];
    const ws = this.host.currentState()?.workspace;
    if (!ws) return [];
    const where = repoForFile(ws.snapshots.map((s) => s.repo.path), doc.uri.fsPath);
    if (!where || !isTaskFile(where.rel)) return [];
    const lenses: vscode.CodeLens[] = [];
    for (const e of editorItems(ws, where.repoPath, where.rel, doc.getText())) {
      const line = Math.min(e.line - 1, doc.lineCount - 1);
      const range = new vscode.Range(line, 0, line, 0);
      const title = lensTitle(ws, e);
      const tooltip = lensTooltip(e);
      // A lens with no command is shown as plain text.
      lenses.push(new vscode.CodeLens(range, e.resolved
        ? { title, tooltip, command: SHOW_ITEM_COMMAND, arguments: [e.resolved.repoPath, e.resolved.item.id] }
        : { title, tooltip, command: '' }));
      const send = e.resolved && this.sendCommand(ws, e.resolved);
      if (send) lenses.push(new vscode.CodeLens(range, send));
    }
    return lenses;
  }

  private sendCommand(ws: Workspace, r: ResolvedItem): vscode.Command | undefined {
    if (!agentAvailability(ws, r).enabled) return undefined;
    if (this.keyTree?.ws !== ws) this.keyTree = { ws, tree: buildTree(ws, 'program', applyPreset('all')) };
    const key = keyOfItem(this.keyTree.tree, r);
    return key ? { title: vscode.l10n.t('Send to agent'), command: 'speclog.sendToAgent', arguments: [key] } : undefined;
  }

  dispose(): void {
    for (const d of this.subscriptions.splice(0)) d.dispose();
  }
}

export function registerCodeLens(host: SpeclogHost): vscode.Disposable[] {
  const provider = new TaskCodeLensProvider(host);
  return [
    provider,
    vscode.languages.registerCodeLensProvider({ scheme: 'file', language: 'markdown' }, provider),
    vscode.commands.registerCommand(SHOW_ITEM_COMMAND, (repoPath?: unknown, id?: unknown) => {
      if (typeof repoPath === 'string' && typeof id === 'string') host.showItem(repoPath, id);
      else host.open();
    }),
  ];
}
