import { describe, expect, it } from 'vitest';
import { docsTasksAdapter } from '../src/adapters';
import { editorItems, isTaskFile, itemsInText } from '../src/editorItems';
import { resolveAll } from '../src/status';
import type { CommitInfo } from '../src/git/repo';
import type { Program } from '../src/model';
import type { RepoSnapshot } from '../src/snapshot';

const PATH = 'docs/tasks/a.md';
const COMMITTED = `# A
program: A

## A.1 First
status: open

## A.2 Second
status: open

## A.3 Old
status: done
done: 2026-10-01
`;

function programsOf(path: string, text: string): Program[] {
  return docsTasksAdapter.parse([{ path, text }]).programs;
}
function commit(hash: string, date: string, done: string[], progress: string[] = []): CommitInfo {
  const refs = (ids: string[]) => ids.map((id) => ({ repo: '', id }));
  return { hash, date, subject: `s ${hash}`, parents: [], refs: { done: refs(done), progress: refs(progress) } };
}
function snapshot(programs: Program[]): RepoSnapshot {
  return {
    repo: { name: 'R', owner: '', path: '/r/R', origin: '', key: '/r/R' },
    main: { name: 'main', tipRef: 'refs/heads/main', reachRefs: ['refs/heads/main'] },
    tipHash: '', formats: ['docsTasks'], hasTaskFiles: true, programs, issues: [], mainCommits: [], branches: [], evidence: [],
    sinceCommit: '', hasSinceFile: false, programsAtSince: [], commitsAfterSince: new Set(),
    trustCommit: '', programsAtTrust: [], uncommittedTaskChanges: false, changedFiles: new Map(), error: '',
  };
}

describe('itemsInText', () => {
  it('reads the items of a task file with their lines in the given text', () => {
    expect(itemsInText(PATH, COMMITTED).map((x) => [x.id, x.line])).toEqual([['A.1', 4], ['A.2', 7], ['A.3', 10]]);
  });
  it('reads nothing from a file no adapter reads', () => {
    expect(itemsInText('docs/notes.md', COMMITTED)).toEqual([]);
    expect(isTaskFile('docs/notes.md')).toBe(false);
    expect(isTaskFile(PATH)).toBe(true);
    expect(isTaskFile('specs/001-x/tasks.md')).toBe(true);
  });
  it('reads one Backlog.md task file', () => {
    const text = '---\nid: task-7\ntitle: Seven\nstatus: To Do\n---\n\nBody\n';
    expect(itemsInText('backlog/tasks/task-7 - Seven.md', text)).toEqual([{ id: 'task-7', title: 'Seven', line: 1 }]);
  });
  it('reads Spec Kit task lines', () => {
    const text = '# Tasks\n\n## Phase 1\n\n- [ ] T001 Do it\n- [x] T002 Done it\n';
    expect(itemsInText('specs/001-x/tasks.md', text).map((x) => x.line)).toEqual([5, 6]);
  });
});

describe('editorItems', () => {
  const s = snapshot(programsOf(PATH, COMMITTED));
  s.mainCommits.push(commit('h2', '2026-11-05', ['A.1']), commit('h1', '2026-11-01', ['A.1']));
  s.branches.push({
    tip: { name: 'feat', ref: 'refs/heads/feat', hash: 'b1', date: '2026-11-05' }, programs: [],
    commits: [commit('b1', '2026-11-05', ['A.1', 'A.2'])],
  });
  const ws = resolveAll([s], 'unverified');

  it('matches by id against git, using the lines of the edited text', () => {
    // Edited text: a new item above, so every line moved; A.4 is not in git.
    const edited = COMMITTED.replace('## A.1 First', '## A.4 New\nstatus: open\n\n## A.1 First');
    const got = editorItems(ws, '/r/R', PATH, edited);
    expect(got.map((x) => [x.id, x.line, x.resolved?.status ?? 'notCommitted'])).toEqual([
      ['A.4', 4, 'notCommitted'], ['A.1', 7, 'done'], ['A.2', 10, 'onBranch'], ['A.3', 13, 'done'],
    ]);
  });
  it('names the newest closing commit on main, not a branch one of the same date', () => {
    const a1 = editorItems(ws, '/r/R', PATH, COMMITTED)[0];
    expect(a1.closing?.hash).toBe('h2');
  });
  it('gives no closing commit for history done, or for an item not done', () => {
    const got = editorItems(ws, '/r/R', PATH, COMMITTED);
    expect(got[1].closing).toBeUndefined();
    expect(got[2].resolved?.historical).toBe(true);
    expect(got[2].closing).toBeUndefined();
  });
  it('treats an id that git has in another file as not committed', () => {
    const got = editorItems(ws, '/r/R', 'docs/tasks/b.md', '# B\n\n## A.1 Copied\nstatus: open\n');
    expect(got).toEqual([{ id: 'A.1', title: 'Copied', line: 3 }]);
  });
  it('finds nothing for an unknown repository', () => {
    expect(editorItems(ws, '/r/Other', PATH, COMMITTED).every((x) => x.resolved === undefined)).toBe(true);
  });
});
