// Path checks for files the webview asks to open. Pure Node (no `vscode`), unit-tested with vitest.
import * as fs from 'fs';
import * as path from 'path';

/** Absolute in POSIX or Windows terms: "/x", "\x", "C:\x", "C:x", "\\server\share". */
function looksAbsolute(p: string): boolean {
  return path.isAbsolute(p) || path.posix.isAbsolute(p) || path.win32.isAbsolute(p) || /^[A-Za-z]:/.test(p);
}

/**
 * The absolute path of rel inside repoRoot, or undefined when rel is empty, absolute, contains NUL, or
 * normalizes to the root itself or to anywhere outside it ("..", "docs/../../x").
 */
export function resolveInRepo(repoRoot: string, rel: string): string | undefined {
  if (rel === '' || rel.includes('\0') || looksAbsolute(rel)) return undefined;
  const root = path.resolve(repoRoot);
  const full = path.resolve(root, rel.replace(/\\/g, '/'));
  const inside = path.relative(root, full);
  if (inside === '' || inside === '..' || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) return undefined;
  return full;
}

/** A 1-based line from the webview as a non-negative integer; undefined when it is not a finite number. */
export function clampLine(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : undefined;
}

/**
 * The speclog.roots entries as absolute folders: "~" and "~/..." (or "~\...") expand to home;
 * relative paths (they would depend on the extension host's working folder), "~user" forms, empty
 * and non-string entries are skipped. On Windows a root needs a drive letter ("C:\x", "C:/x") or a UNC
 * prefix ("\\server\share"): "\x" and "/x" are relative to the current drive. pathApi: path.win32 /
 * path.posix (default: this platform's).
 */
export function expandRoots(raw: unknown, home: string, pathApi: path.PlatformPath = path): string[] {
  if (!Array.isArray(raw)) return [];
  const windows = pathApi.sep === '\\';
  const absolute = (p: string) => pathApi.isAbsolute(p) && (!windows || /^[A-Za-z]:[\\/]|^[\\/]{2}/.test(p));
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const s = v.trim();
    let p: string;
    if (s === '~') p = home;
    else if (s.startsWith('~/') || s.startsWith('~\\')) p = pathApi.join(home, s.slice(2));
    else p = s;
    if (p !== '' && absolute(p)) out.push(p);
  }
  return out;
}

/**
 * The repository (from repoPaths) that holds file, the innermost one for nested repositories, with the
 * file's repo-relative path in forward slashes; undefined when none holds it. pathApi as for expandRoots.
 */
export function repoForFile(repoPaths: readonly string[], file: string,
  pathApi: path.PlatformPath = path): { repoPath: string; rel: string } | undefined {
  let best: { repoPath: string; rel: string } | undefined;
  for (const repoPath of repoPaths) {
    const rel = pathApi.relative(repoPath, file);
    if (rel === '' || rel === '..' || rel.startsWith(`..${pathApi.sep}`) || pathApi.isAbsolute(rel)) continue;
    if (!best || repoPath.length > best.repoPath.length) best = { repoPath, rel: rel.split(pathApi.sep).join('/') };
  }
  return best;
}

/** The real path of file (symlinks and Windows short names resolved), else of its folder; file itself when neither exists. */
export function realPathOf(file: string, pathApi: path.PlatformPath = path): string {
  try {
    return fs.realpathSync.native(file);
  } catch {
    try {
      return pathApi.join(fs.realpathSync.native(pathApi.dirname(file)), pathApi.basename(file));
    } catch {
      return file;
    }
  }
}

/**
 * repoForFile for an editor's file: repository paths are real paths (discovery resolves them), an
 * editor's path need not be (macOS /var -> /private/var, Windows short names), so the file's real path is
 * tried when its own path is in no repository.
 */
export function locateFile(repoPaths: readonly string[], file: string): { repoPath: string; rel: string } | undefined {
  return repoForFile(repoPaths, file) ?? repoForFile(repoPaths, realPathOf(file));
}
