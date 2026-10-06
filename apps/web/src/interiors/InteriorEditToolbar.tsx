import type { InteriorCommand } from './interiorShortcuts';

export interface InteriorEditToolbarProps {
  readonly undoLabel: string | null; readonly redoLabel: string | null;
  readonly busy: boolean; readonly canCopy: boolean; readonly canPaste: boolean; readonly canDelete: boolean;
  readonly status: string; readonly feedback: string | null;
  readonly onCommand: (command: InteriorCommand) => boolean;
}
export function InteriorEditToolbar({ undoLabel, redoLabel, busy, canCopy, canPaste, canDelete, status, feedback, onCommand }: InteriorEditToolbarProps) {
  return <section className="interior-edit-tools" aria-label="Furniture and ceiling editing controls">
    <div className="interior-edit-tools__buttons" role="group" aria-label="Object editing actions">
      <button type="button" disabled={busy || !undoLabel} title={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : 'No furniture or ceiling edits to undo'} onClick={() => onCommand('undo')}>↶ Undo</button>
      <button type="button" disabled={busy || !redoLabel} title={redoLabel ? `Redo: ${redoLabel} (Ctrl+Y)` : 'No furniture or ceiling edits to redo'} onClick={() => onCommand('redo')}>↷ Redo</button>
      <button type="button" disabled={busy || !canCopy} title="Copy selected object (Ctrl+C)" onClick={() => onCommand('copy')}>Copy</button>
      <button type="button" disabled={busy || !canPaste} title="Paste a new copy (Ctrl+V)" onClick={() => onCommand('paste')}>Paste</button>
      <button type="button" className="danger-action" disabled={busy || !canDelete} title="Delete selected object (Delete)" onClick={() => onCommand('delete')}>Delete</button>
    </div>
    <p className="interior-selection-status" role="status">{status}</p>
    {feedback && <p className="interior-action-feedback" role="status">{feedback}</p>}
    <small>Furniture &amp; ceiling edits · Ctrl+Z undo · Ctrl+Y redo · Ctrl+C/V copy/paste · Delete. On Mac, use ⌘. Shortcuts pause while typing.</small>
  </section>;
}
