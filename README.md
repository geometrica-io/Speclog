# Speclog

**Is your task list telling the truth? Speclog asks git.**

Speclog is a VS Code extension that shows the tasks of all your git repositories on one screen and
verifies each task's status from git. A task is **Done** only when a commit on the main branch says so
(`Task: <id>` in the commit message). Work that sits on an unmerged branch shows as **On branch**. A
"done" that someone or some agent wrote into a file, with no commit behind it, shows as **Unverified**.

Reports show any period at a glance — what was finished, what is in progress and how far each repository
came — and export as HTML, Markdown or PDF.

![The Speclog board grouped by repository and program: a program's items with Done, On branch, Needs verification and Bug statuses, and the program's summary with its progress and statuses](docs/images/board-program.png)

![The same board grouped by time: items by the month and day they were created, with every status from Not started to Needs decision](docs/images/board-time.png)

![A Speclog report for last week: the item finished in the period with its closing commit, the item in progress with the reason, the remaining items with their status, and the repository selection of the report](docs/images/report-summary.png)

*Screenshots use a generated demo workspace of fictional repositories (`node scripts/demo-workspace.mjs`).*

Speclog reads the formats you already use and never modifies a task file.

## Install

- Marketplace / Open VSX: search for **Speclog** (`geometricaio.speclog`).
- From a file: `code --install-extension speclog-0.1.0.vsix`.

Works in VS Code and VS Code based editors (Antigravity, Cursor, Windsurf, VSCodium) on Windows, macOS
and Linux. Requires git 2.31 or later on the `PATH` of the machine where the workspace runs, and VS
Code 1.90 or newer.

## Task formats

Task files are read **from git** (the main-branch tip, plus items that exist only on unmerged
branches), not from the working tree. Uncommitted changes in task files are shown as one Attention row
and do not change any status. A repository that uses several formats is read in all of them.

### `docs/tasks`

Speclog's own format: one Markdown file per program under `docs/tasks/`.

```markdown
# Initial stiffness: open ends
program: BL52
area: Analysis/Buckling
created: 2026-11-07

## BL52.2 Load-case based buckling
status: open
size: M
note: Selectable but not used.
```

Each item starts with `## <id> <title>`; below it come `status:` (`open`, `partial`, `bug`, `verify`,
`decision`, `dropped`), optional `size:`, `note:`, `depends:`, `evidence:`, `priority:`. `###` headings
group items. `done` is never written by hand: it is computed from git. IDs may contain
`A-Z a-z 0-9 . _ / -` and are case-sensitive.

### Backlog.md

Tested with **Backlog.md v1.55.3**. Reads `backlog/tasks/*.md` and `backlog/completed/` (also the hidden
`.backlog/` folder) and the status names from the backlog config. The first status maps to open, middle
statuses to partial, the last status to "done in the file". The task `id` (for example `task-12`) is
the item ID, matched case-insensitively. The first label becomes the area; milestones become groups.

- YAML aliases in front matter are refused; the file is reported as a syntax issue.
- A custom `backlog_directory` is not supported in v1.
- `archive/` and `drafts/` are skipped.

### GitHub Spec Kit

Tested with **GitHub Spec Kit v1.4.0**. Every `specs/<feature-folder>/tasks.md` is a program; `## Phase`
headings are groups; `- [ ] T001 [P] [US1] Description` lines are items, `[x]` means "done in the file".
The ID is `<feature-folder>/T001` and is case-sensitive.

## Linking commits to tasks

Put a line in the commit message body:

```
Task: BL52.2                      finishes the item
Task-Progress: BL52.2             links the commit without finishing it
Task: OtherRepo:BL52.2            an item in another repository (name from the origin URL)
Task: owner/OtherRepo:BL52.2      the same, when two repositories share a name
```

Repository names are case-insensitive. Status order: a closing commit on main gives **Done** (dated by the
newest closing commit); otherwise a closing commit on an unmerged branch gives **On branch**; otherwise
the status written in the file. The main branch is the one `origin/HEAD` points to, else `main`, else
`master`; a commit counts as on main when it is reachable from `origin/<main>` or from the local branch.

## Statuses

`Open`, `Partial`, `Bug`, `Verify`, `Decision`, `Dropped`, `Done`, `On branch` and, for Backlog.md and
Spec Kit only, **Unverified**: the file says done but git has no closing commit. Unverified items are
not counted as finished. The `speclog.unverifiedDone` setting chooses how they are shown:

| Value | Effect |
|-------|--------|
| `unverified` (default) | Shown as Unverified, with its own filter and count. |
| `done` | Counted as Done, flagged, and listed under Attention. |
| `open` | The file's "done" is ignored; the item shows as open. |

**Trust current task files.** In a repository that never used `Task:` lines every done item would be
unverified. Run **Speclog: Trust current task files** to store the current main-branch tip as a cutoff
for that repository (kept in Speclog's own storage, nothing is written to the repository). Items that
were already done in the task files at that commit show as **Done (from file)**, and the untagged-work
and manual-done checks start from there. **Speclog: Stop trusting task files** removes the cutoff.

## Views and sorting

**View** groups the board by Program, Area or Time. **Sort** orders items by **Created** or by **Last
activity**, oldest (↑) or newest (↓) first. Last activity is the newest of an item's created date, its
`Task:` / `Task-Progress:` commits (on the main branch or any branch Speclog reads) and its done date, so
`Last activity ↓` brings the day's work, including work on branches, to the top. In the Time view the
day groups follow the chosen date.

## Reports

Run **Speclog: Open Report** or click **Report** on the board to see what was done in a period. Pick a
period: **This week**, **Last week**, **This month**, **Last month** or **Custom** (two dates). Weeks start
on Monday and the end of a period is clamped to today.

A report shows, per repository and per program, the progress at the start and at the end of the period
and the change in points, a progress curve, and the lists **Finished**, **In progress**, **Added**,
**Remaining**, and **Reopened, dropped or removed**.

The numbers are replayed from git: for every day, Speclog reads main as it was at the end of that day.
A report follows the main branch Speclog reads (local main when it is ahead of origin, otherwise
origin/main), so local work on a diverged main may differ from what the board shows. Counts cover main
only; items that exist only on a branch are listed under **In progress**, and only when the period ends
today. An Unverified item is not done, and Dropped items are outside the totals. The date shown for a
**Finished** item is the date of its closing commit, so an item closed on a branch and merged during the
period can show a date before the period starts. Added items show their created date, if any. When a
repository's latest scan failed, the report uses the data Speclog still has and names the repository
under **Data notes**.

The repository selection starts as the repositories visible on the board; repositories found after the
tab opened start unchecked. The board's other filters (status, size and search) do not apply to a report.
When a newer scan changes the data under an open report, a **Data changed** banner with a **Refresh**
button appears; click it to recompute.

Export a report with **Export HTML** (a single HTML file) or **Export Markdown**, or use **Print / PDF…**,
which opens the report in your browser so you can print it or save it as PDF there.

## Attention list

The bottom panel lists what needs a look: stale branches with unmerged task work, commits that changed
code (files outside `docs/` and the task folders of the formats the repository uses) without a `Task:`
line, items whose file status contradicts git (closed in git but still open in the file), items done
only in the file (one summary row per repository; see **Speclog: Trust current task files**), unknown
IDs in `Task:` lines, duplicate IDs, format issues, repositories without
task files, manual `done` after the cutoff, uncommitted task changes, fetch failures and git errors.
The commit-msg hook exempts every format's task folders in every repository, so in a repository that
does not use Backlog.md a commit touching only `backlog/` gets no hook warning but is listed here.

## In the editor

Opening a task file (any format) shows a CodeLens above each item heading with its status from git:
**Done in `<commit>` on `<date>`** with the closing commit, **On branch `<name>`**, **Unverified**, or the
item's other status. Click it to show the item in the Speclog panel; an item that can be sent also gets
**Send to agent**. Speclog reads task files from git, not the working tree, so an item you have just added
shows **not committed yet** until its file is committed. Turn the lenses off with
`speclog.codeLens.enabled`.

Format issues (a bad status, a duplicate id, an unknown field, ...) show as warnings on their line while
you type, before the file is saved or committed. They are the issues the Attention list reports from git,
read here from the editor's text; a Backlog.md id that another task file already uses is only found by the
scan. Turn them off with `speclog.diagnostics.enabled`.

The status bar shows the repository of the active editor and its progress, the Attention count and the
unverified items, for example `my-repo 12/30 · ⚠ 2`; click it to open the board. With no file of a
scanned repository active it shows only `Speclog` and the Attention count.

## Send to agent

Select an open item and click **Send to agent** in the property table header (or right-click the item
row, or run **Speclog: Send selected item to agent**). Speclog hands a coding agent a prompt with the
item, its task file, dependencies and spec, and the rule for closing it: a `Task: <id>` line in the
commit that finishes it. Speclog does not track what was sent; the item turns **On branch** and then
**Done** the usual way, from git.

Where the prompt goes is set by `speclog.agent.target`:

- `chat`: VS Code chat opens with the prompt filled in, not sent, so you can edit it and pick the agent.
  The prompt is also copied to the clipboard, in case no agent answers in that chat.
- `terminal`: a new terminal named `Speclog: <id>` opens in the repository and runs
  `speclog.agent.terminalCommand` (default `claude`) with the prompt as one argument. No shell parses
  the prompt, so quotes, `$`, backticks and `%` arrive unchanged. The executable is a name found on
  `PATH` or an absolute path; a relative path (such as `./bin/agent`) is refused with a message, and so is
  an empty or malformed setting (Speclog never falls back to `claude` silently).
- `clipboard`: the prompt is copied; paste it into any agent (Cursor, Windsurf, Antigravity, ...).
- `auto` (default): chat (also copied to the clipboard) when this editor has it, else the clipboard.

Chat is used only when the repository is open in this window; otherwise the prompt is copied and an
**Open repository in new window** button is offered. **Speclog: Copy agent prompt** copies the prompt
whatever the target.

On Windows, npm installs CLIs as `.cmd` launchers, and cmd.exe would mangle a prompt passed to them. A
`.cmd` / `.bat` launcher on Windows, or any prompt over 4,000 characters, gets the prompt through a file:
Speclog writes the prompt to a file in its own extension storage (never in a repository; deleted after
7 days) and passes `Read the task in <file> and follow it.` instead.

Done and dropped items, and repositories with a git error or not scanned yet, cannot be sent (the
button's tooltip says why). A pending decision, dependencies that are not done, work already on a
branch, or an unverified done ask for confirmation first, and the prompt tells the agent about them.

`speclog.agent.promptTemplate` replaces the built-in prompt, for example `/my-skill {repo}:{id}` to call
your own agent skill. Placeholders: `{repo}`, `{repoPath}`, `{id}`, `{title}`, `{status}`, `{size}`,
`{priority}`, `{area}`, `{file}`, `{line}`, `{branch}` (the branch the task file is read from),
`{workBranch}` (the branch to continue on; empty for items on main), `{note}`, `{evidence}`,
`{depends}`, `{spec}`, `{closingRules}` and `{guards}` (the confirmation lines above, for the agent).
Unknown placeholders are left as written and listed in a warning. Guard lines are not added to a custom
template unless it contains `{guards}`.

## Settings

| Setting | Default | Meaning |
|---------|---------|---------|
| `speclog.roots` | `[]` | Folders whose direct child folders are scanned for repositories, in addition to the workspace folders. Absolute paths; `~` is your home folder; relative paths are ignored. |
| `speclog.exclude` | `[]` | Folder names that are never scanned. |
| `speclog.originFilter` | `[]` | Only repositories whose `origin` URL contains one of these fragments (for example `github.com/owner/`). Empty: all. |
| `speclog.fetch.enabled` | `true` | Fetch `origin` in the background. Only `refs/remotes/origin/*` is updated; the working tree is never touched. |
| `speclog.fetch.intervalSeconds` | `300` | Seconds between two background fetches of a repository (minimum 30). |
| `speclog.staleBranchDays` | `7` | A branch with unmerged task work older than this many days is listed under Attention (minimum 1). |
| `speclog.branchDays` | `30` | Only unmerged branches with a commit in the last this many days are read; older branches add no items, show no On branch and no stale row. `0` reads all branches (slow with thousands of branches). Minimum 0. |
| `speclog.codeLens.enabled` | `true` | Show each item's status from git (and Send to agent) above its heading in task files (see In the editor). |
| `speclog.diagnostics.enabled` | `true` | Show format issues of task files as warnings in the editor while you type (see In the editor). |
| `speclog.unverifiedDone` | `"unverified"` | How a hand-written "done" without a `Task:` commit is shown (see Statuses). |
| `speclog.agent.target` | `"auto"` | Where Send to agent delivers the prompt: `auto`, `chat`, `terminal` or `clipboard` (see Send to agent). |
| `speclog.agent.terminalCommand` | `["claude"]` | The `terminal` target's command: executable first (a name on `PATH` or an absolute path), then fixed arguments (for example `["claude", "--model", "opus"]`). Never split from a string. A per-machine setting (`machine-overridable`). |
| `speclog.agent.promptTemplate` | `""` | A custom prompt with placeholders; empty uses the built-in one. |

Worktrees (where `.git` is a file) are not separate repositories.

## Credentials and fetch

Speclog reads your local clones with local git and never needs a GitHub (or any other) sign-in to show
repositories. The only network operation is the optional background `git fetch --prune origin`. A
repository without an `origin` remote is never fetched and has no fetch state.

Speclog never shows a credential prompt or window: git runs with `GIT_TERMINAL_PROMPT=0`,
`GCM_INTERACTIVE=never` and `credential.interactive=false`, and ssh runs with `BatchMode=yes`. Without
stored credentials the fetch simply fails, quietly, and the board keeps showing the last known state.
When you set `GIT_SSH_COMMAND`, `GIT_SSH` or `core.sshCommand` yourself, Speclog does not override it,
so that command must not prompt (for example, add `-o BatchMode=yes`).

When a fetch fails, the fetch indicator in the top bar turns red and its tooltip lists each repository's
error. If a repository's fetch keeps failing for an hour, it gets a "Fetch failing" row in Attention.
Set `speclog.fetch.enabled` to `false` to turn background fetching off.

## Commands

- **Speclog: Open**
- **Speclog: Refresh**
- **Speclog: Open Report**
- **Speclog: Install commit-msg hook in this repository**
- **Speclog: Trust current task files** / **Speclog: Stop trusting task files**
- **Speclog: Send selected item to agent** / **Speclog: Copy agent prompt**

The hook is a portable POSIX `sh` script, installed per repository by the command above. It only warns
(on stderr) when a commit changes files outside the task folders and has no `Task:` / `Task-Progress:`
line; it never blocks a commit. An existing `commit-msg` hook is kept and chained. If `core.hooksPath`
is set, Speclog warns and does not install.

## Remote development

Speclog runs where the workspace is (`extensionKind: workspace`): locally, in Remote-WSL, Remote-SSH and
Dev Containers. Open the folder inside WSL rather than scanning `\\wsl$` paths from Windows (not
supported). Untrusted and virtual workspaces are not supported.

## Relationship to ProjectManager

Speclog succeeds the author's earlier C++/ImGui tool ProjectManager and reads its `docs/tasks` format
unchanged.

## Roadmap

- v2: GitHub sign-in and lightweight clone of selected repositories.
- v2: a `speclog` CLI and an MCP server for agents.
- Later: open a commit in VS Code's git view from the property table (v1 copies its hash).

## Contributing

```
npm ci
npm run build       # type-check and bundle
npm test            # core and extension unit tests (vitest)
npm run test:ext    # extension smoke test inside VS Code
npm run package     # builds packages/vscode/speclog-<version>.vsix
```

Layout: `packages/core` (VS Code independent, git via `child_process`), `packages/vscode` (extension
and webview). Commit messages are short and imperative, in English.

## License

MIT, copyright Geometrica.io. See [LICENSE](LICENSE).
