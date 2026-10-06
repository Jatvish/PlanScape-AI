import { describe, expect, it } from 'vitest';
import { interiorCommandForKey, type InteriorKey } from './interiorShortcuts';

const key = (key: string, patch: Partial<InteriorKey> = {}): InteriorKey => ({ key, ctrlKey: false, metaKey: false, shiftKey: false,
  altKey: false, repeat: false, isComposing: false, defaultPrevented: false, ...patch });
describe('interior keyboard shortcuts', () => {
  it('supports Delete, Ctrl/Cmd+C, V, Z, Y and Shift+Z', () => {
    expect(interiorCommandForKey(key('Delete'))).toBe('delete');
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
      for (const [value, command] of [['c', 'copy'], ['V', 'paste'], ['z', 'undo'], ['y', 'redo']]) expect(interiorCommandForKey(key(value, modifier))).toBe(command);
      expect(interiorCommandForKey(key('Z', { ...modifier, shiftKey: true }))).toBe('redo');
    }
  });
  it('ignores repeats, composing text, Alt shortcuts and already handled keys', () => {
    for (const patch of [{ repeat: true }, { isComposing: true }, { altKey: true }, { defaultPrevented: true }]) {
      expect(interiorCommandForKey(key('Delete', patch))).toBeNull();
      expect(interiorCommandForKey(key('v', { ctrlKey: true, ...patch }))).toBeNull();
    }
  });
  it('leaves Backspace, Shift+Delete and unrelated browser shortcuts alone', () => {
    for (const event of [key('Backspace'), key('c'), key('Delete', { shiftKey: true }), key('Delete', { ctrlKey: true }),
      key('c', { ctrlKey: true, shiftKey: true }), key('s', { ctrlKey: true })]) expect(interiorCommandForKey(event)).toBeNull();
  });
});
