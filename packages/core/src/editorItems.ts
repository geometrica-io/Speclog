// Items of one task file as the editor holds it, each matched to its status from git. Lines come from the
// text being edited (the working tree), statuses only from the scanned workspace (read from git): an item
// whose entry in this file is not in git yet has no resolved item.
import { ADAPTERS, backlogMdAdapter } from './adapters';
import type { SourceFile } from './adapters';
import { itemFile } from './model';
import type { ParseIssue } from './model';
import { findItem } from './status';
import type { CommitLink, ResolvedItem, Workspace } from './status';

export interface EditorItem {
  id: string;
  title: string;
  /** 1-based line of the item in the text. */
  line: number;
  /** The item as git has it in this file; undefined when this file's entry is not committed yet. */
  resolved?: ResolvedItem;
  /** Done from a commit on main: the newest closing commit there. */
  closing?: CommitLink;
}

/** True when an adapter reads relPath (repo-relative, forward slashes). */
export function isTaskFile(relPath: string): boolean {
  return ADAPTERS.some((a) => a.select([relPath]).length > 0);
}

/** The items written in text, read as file relPath of a repository (forward slashes); [] when no adapter reads it. */
export function itemsInText(relPath: string, text: string): { id: string; title: string; line: number }[] {
  const a = ADAPTERS.find((x) => x.select([relPath]).length > 0);
  if (!a) return [];
  const out: { id: string; title: string; line: number }[] = [];
  for (const p of a.parse([{ path: relPath, text }]).programs) {
    for (const t of p.items) {
      if (itemFile(p, t) === relPath) out.push({ id: t.id, title: t.title, line: Math.max(1, t.line) });
    }
  }
  return out.sort((x, y) => x.line - y.line);
}

/** The items of text (file relPath of the repository at repoPath) with their status from ws. */
export function editorItems(ws: Workspace, repoPath: string, relPath: string, text: string): EditorItem[] {
  return itemsInText(relPath, text).map((x): EditorItem => {
    const r = findItem(ws, repoPath, x.id);
    // The id in git, but in another file: this file's entry is new (moved or copied, not committed).
    if (!r || r.repoPath !== repoPath || itemFile(r.program, r.item) !== relPath) return { ...x };
    // Main commits come first in r.commits, so the first closing one at the done date is main's newest.
    const closing = r.status === 'done' && !r.historical && !r.trustedFromFile && !r.flaggedUnverified
      ? r.commits.find((c) => c.closes && c.date === r.doneDate)
      : undefined;
    return closing ? { ...x, resolved: r, closing } : { ...x, resolved: r };
  });
}

/** Backlog.md config files that set the statuses (or the folder) a Backlog.md task file is read with. */
const BACKLOG_CONFIGS = ['backlog.config.yml', 'backlog/config.yml', 'backlog/config.yaml', '.backlog/config.yml', '.backlog/config.yaml'];

/** Other files of the repository that reading relPath depends on (Backlog.md: its config files); [] for most. */
export function contextPathsFor(relPath: string): string[] {
  if (backlogMdAdapter.select([relPath]).length === 0) return [];
  return BACKLOG_CONFIGS.filter((p) => p !== relPath);
}

/** True when relPath is a file other task files are read with (a Backlog.md config). */
export function isContextFile(relPath: string): boolean {
  return BACKLOG_CONFIGS.includes(relPath);
}

/**
 * Format issues of text, read as file relPath (forward slashes), with context: the files contextPathsFor
 * names, as far as they exist. Only issues of relPath itself; issues that need the other task files
 * (a Backlog.md id defined in another file) are not found here.
 */
export function issuesInText(relPath: string, text: string, context: readonly SourceFile[] = []): ParseIssue[] {
  const a = ADAPTERS.find((x) => x.select([relPath]).length > 0);
  if (!a) return [];
  const files = [{ path: relPath, text }, ...context.filter((f) => f.path !== relPath)];
  const issues = a.parse(files).issues.filter((i) => i.path === relPath);
  if (a !== backlogMdAdapter) return issues;
  // Backlog.md reports a bad status on line 1: put it on the status line of the front matter.
  const statusLine = frontMatterLine(text, 'status');
  return issues.map((i) => (statusLine > 0 && i.line === 1 && i.kind === 'bad-status' ? { ...i, line: statusLine } : i));
}

/** 1-based line of "key:" inside the YAML front matter of text; 0 when absent. */
function frontMatterLine(text: string, key: string): number {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trimEnd() !== '---') return 0;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trimEnd() === '---') return 0;
    if (lines[i].startsWith(`${key}:`)) return i + 1;
  }
  return 0;
}
