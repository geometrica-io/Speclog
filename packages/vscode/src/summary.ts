// The numbers behind the status bar. Pure: no `vscode` import, so it is unit-tested with vitest.
import { AttentionKind, EngineState, buildTree, defaultFilter, repoNodeKey } from '@speclog/core';

/** Rows counted as unverified items (`? <n>`), not as Attention (`⚠ <n>`). */
const UNVERIFIED_KINDS: ReadonlySet<AttentionKind> = new Set<AttentionKind>(['unverifiedSummary']);

/** One repository's progress (the status bar's active repository). */
export interface RepoSummary {
  /** As the board labels it: same-named clones get their location appended. */
  name: string;
  done: number;
  total: number;
  unverified: number;
}

export interface Summary {
  repos: number;
  done: number;
  total: number;
  unverified: number;
  attention: number;
  /** The active repository, when one is given and scanned. */
  active?: RepoSummary;
}

/** activeRepo: the path of the repository to report on (the active editor's), if any. */
export function summarize(s: EngineState, activeRepo?: string): Summary {
  // Root counts cover the whole workspace and do not depend on the filter.
  const root = buildTree(s.workspace, 'program', defaultFilter());
  const node = activeRepo === undefined ? undefined : root.children.find((c) => c.key === repoNodeKey(activeRepo));
  return {
    ...(node ? { active: { name: node.label, done: node.done, total: node.total, unverified: node.unverified } } : {}),
    repos: s.workspace.snapshots.length,
    done: root.done,
    total: root.total,
    unverified: root.unverified,
    attention: s.attention.filter((a) => !UNVERIFIED_KINDS.has(a.kind)).length,
  };
}
