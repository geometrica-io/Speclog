// The status bar item: `$(checklist) <active repository> <done>/<total> · ⚠ <n> · ? <n>`; a click opens the panel.
import * as vscode from 'vscode';
import { Summary } from './summary';

/**
 * `<repo> <done>/<total>` for the active repository, else `Speclog` (one total over many repositories means
 * little), + ` · ⚠ <n>` when Attention has rows + ` · ? <n>` when items (of the active repository) are unverified.
 */
export function statusLabel(sum: Summary): string {
  let t = sum.active ? `${sum.active.name} ${sum.active.done}/${sum.active.total}` : 'Speclog';
  if (sum.attention > 0) t += ` · ⚠ ${sum.attention}`;
  const unverified = sum.active ? sum.active.unverified : sum.unverified;
  if (unverified > 0) t += ` · ? ${unverified}`;
  return t;
}

function statusTooltip(sum: Summary): string {
  const lines = [sum.active
    ? vscode.l10n.t('Speclog: {0} done of {1} in {2}.', sum.active.done, sum.active.total, sum.active.name)
    : vscode.l10n.t('Speclog: {0} done of {1} in {2} repositories.', sum.done, sum.total, sum.repos)];
  if (sum.attention > 0) lines.push(vscode.l10n.t('Attention: {0}', sum.attention));
  lines.push(vscode.l10n.t('Click to open the board.'));
  return lines.join('\n');
}

export class SpeclogStatusBar implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;

  constructor() {
    this.item = vscode.window.createStatusBarItem('speclog.status', vscode.StatusBarAlignment.Left, 0);
    this.item.name = 'Speclog';
    this.item.command = 'speclog.open';
    this.item.tooltip = vscode.l10n.t('Open Speclog');
    this.item.text = `$(sync~spin) ${vscode.l10n.t('Speclog: scanning')}`;
    this.item.show();
  }

  /** The current text, for the smoke test. */
  get text(): string {
    return this.item.text;
  }

  update(sum: Summary): void {
    this.item.text = `$(checklist) ${statusLabel(sum)}`;
    this.item.tooltip = statusTooltip(sum);
    this.item.backgroundColor = undefined;
  }

  gitMissing(): void {
    this.item.text = `$(error) ${vscode.l10n.t('Speclog: git not found')}`;
    this.item.tooltip = vscode.l10n.t('Speclog needs git 2.31 or newer on the PATH.');
    this.item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
  }

  dispose(): void {
    this.item.dispose();
  }
}
