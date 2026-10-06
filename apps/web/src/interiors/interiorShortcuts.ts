export type InteriorCommand = 'delete' | 'undo' | 'redo' | 'copy' | 'paste';
export interface InteriorKey {
  readonly key: string; readonly ctrlKey: boolean; readonly metaKey: boolean;
  readonly altKey: boolean; readonly shiftKey: boolean; readonly repeat: boolean;
  readonly isComposing: boolean; readonly defaultPrevented: boolean;
}
export function interiorCommandForKey(event: InteriorKey): InteriorCommand | null {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey) return null;
  const modifier = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
  if (!modifier) return !event.shiftKey && key === 'delete' ? 'delete' : null;
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
  if (event.shiftKey) return null;
  return key === 'y' ? 'redo' : key === 'c' ? 'copy' : key === 'v' ? 'paste' : null;
}
export function isInteriorTypingTarget(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="spinbutton"], [role="slider"]');
}
