// Items of one task file as the editor holds it, each matched to its status from git. Lines come from the
// text being edited (the working tree), statuses only from the scanned workspace (read from git): an item
// whose entry in this file is not in git yet has no resolved item.
import { ADAPTERS } from './adapters';
import { itemFile } from './model';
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
