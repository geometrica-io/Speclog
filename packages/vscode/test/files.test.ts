// openFile: only paths that stay inside the repository are opened.
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { clampLine, expandRoots, locateFile, repoForFile, resolveInRepo } from '../src/files';

const root = path.resolve('/work/repo');

describe('resolveInRepo', () => {
  it('resolves a relative path inside the repository', () => {
    expect(resolveInRepo(root, 'docs/tasks/a.md')).toBe(path.join(root, 'docs', 'tasks', 'a.md'));
    expect(resolveInRepo(root, 'docs/../README.md')).toBe(path.join(root, 'README.md'));
    expect(resolveInRepo(root, 'specs/001-x/tasks.md')).toBe(path.join(root, 'specs', '001-x', 'tasks.md'));
  });

  it('rejects ../ paths that escape the repository', () => {
    expect(resolveInRepo(root, '../other/a.md')).toBeUndefined();
    expect(resolveInRepo(root, 'docs/../../a.md')).toBeUndefined();
    expect(resolveInRepo(root, '..\\a.md')).toBeUndefined();
    expect(resolveInRepo(root, '..')).toBeUndefined();
  });

  it('rejects absolute paths, the root itself and empty paths', () => {
    expect(resolveInRepo(root, path.join(root, 'a.md'))).toBeUndefined();
    expect(resolveInRepo(root, '/etc/passwd')).toBeUndefined();
    expect(resolveInRepo(root, '\\a.md')).toBeUndefined();
    expect(resolveInRepo(root, 'C:\\Windows\\a.md')).toBeUndefined();
    expect(resolveInRepo(root, 'C:a.md')).toBeUndefined();
    expect(resolveInRepo(root, '\\\\server\\share\\a.md')).toBeUndefined();
    expect(resolveInRepo(root, '.')).toBeUndefined();
    expect(resolveInRepo(root, '')).toBeUndefined();
    expect(resolveInRepo(root, 'a\0b')).toBeUndefined();
  });

  it('does not treat a sibling folder sharing the prefix as inside', () => {
    expect(resolveInRepo(root, '../repo2/a.md')).toBeUndefined();
  });
});

describe('clampLine', () => {
  it('gives a non-negative integer or undefined', () => {
    expect(clampLine(7)).toBe(7);
    expect(clampLine(3.9)).toBe(3);
    expect(clampLine(-2)).toBe(0);
    expect(clampLine(Number.NaN)).toBeUndefined();
    expect(clampLine(Infinity)).toBeUndefined();
    expect(clampLine('4')).toBeUndefined();
    expect(clampLine(undefined)).toBeUndefined();
  });
});

describe('expandRoots', () => {
  const home = path.resolve('/home/me');
  it('expands ~ to the home folder', () => {
    expect(expandRoots(['~', '~/code', '~\\work'], home)).toEqual([home, path.join(home, 'code'), path.join(home, 'work')]);
  });
  it('keeps absolute folders, trimmed', () => {
    const abs = path.resolve('/srv/repos');
    expect(expandRoots([`  ${abs} `], home)).toEqual([abs]);
  });
  it('skips relative, empty, ~user and non-string entries', () => {
    expect(expandRoots(['code', './x', '', '   ', '~bob/x', 3, null], home)).toEqual([]);
    expect(expandRoots('not a list', home)).toEqual([]);
  });
  it('Windows: only drive-letter and UNC paths are absolute (not drive-relative \\x or /x)', () => {
    const w = path.win32;
    const wHome = 'C:\\Users\\me';
    expect(expandRoots(['C:\\work', 'd:/repos', '\\\\server\\share\\x', '//server/share', '~\\code'], wHome, w))
      .toEqual(['C:\\work', 'd:/repos', '\\\\server\\share\\x', '//server/share', 'C:\\Users\\me\\code']);
    expect(expandRoots(['\\work', '/work', 'C:work', 'work'], wHome, w)).toEqual([]);
  });
  it('POSIX: a leading / is absolute, a drive letter is not', () => {
    const p = path.posix;
    expect(expandRoots(['/srv/repos', '~/code', 'C:\\work', 'rel'], '/home/me', p)).toEqual(['/srv/repos', '/home/me/code']);
  });
});

describe('repoForFile', () => {
  it('gives the innermost repository and a forward-slash relative path', () => {
    const repos = ['/w/a', '/w/a/nested', '/w/ab'];
    expect(repoForFile(repos, '/w/a/docs/tasks/x.md', path.posix)).toEqual({ repoPath: '/w/a', rel: 'docs/tasks/x.md' });
    expect(repoForFile(repos, '/w/a/nested/docs/tasks/x.md', path.posix))
      .toEqual({ repoPath: '/w/a/nested', rel: 'docs/tasks/x.md' });
    expect(repoForFile(repos, '/w/ab/x.md', path.posix)).toEqual({ repoPath: '/w/ab', rel: 'x.md' });
  });
  it('gives nothing for a file outside every repository, or a repository folder itself', () => {
    expect(repoForFile(['/w/a'], '/w/b/x.md', path.posix)).toBeUndefined();
    expect(repoForFile(['/w/a'], '/w/a', path.posix)).toBeUndefined();
    expect(repoForFile([], '/w/a/x.md', path.posix)).toBeUndefined();
  });
  it('handles Windows paths', () => {
    expect(repoForFile(['C:\\w\\a'], 'c:\\w\\a\\docs\\tasks\\x.md', path.win32))
      .toEqual({ repoPath: 'C:\\w\\a', rel: 'docs/tasks/x.md' });
    expect(repoForFile(['C:\\w\\a'], 'D:\\w\\a\\x.md', path.win32)).toBeUndefined();
  });
});

describe('locateFile', () => {
  it('finds a file reached through a symlinked folder in its real repository', () => {
    // Native, as discovery resolves repository paths (Windows: long names, not RUNNER~1).
    const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'sl-locate-')));
    try {
      const repo = path.join(base, 'repo');
      fs.mkdirSync(path.join(repo, 'docs', 'tasks'), { recursive: true });
      fs.writeFileSync(path.join(repo, 'docs', 'tasks', 'a.md'), '# A\n');
      const link = path.join(base, 'link');
      try {
        fs.symlinkSync(repo, link, 'junction');
      } catch {
        return; // no symlinks here (Windows without the privilege)
      }
      expect(locateFile([repo], path.join(link, 'docs', 'tasks', 'a.md'))).toEqual({ repoPath: repo, rel: 'docs/tasks/a.md' });
      // A file not saved yet: its folder is resolved.
      expect(locateFile([repo], path.join(link, 'docs', 'tasks', 'new.md'))).toEqual({ repoPath: repo, rel: 'docs/tasks/new.md' });
      expect(locateFile([repo], path.join(base, 'elsewhere.md'))).toBeUndefined();
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });
});
