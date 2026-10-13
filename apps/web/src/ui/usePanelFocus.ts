import { useEffect, useRef, type RefObject } from 'react';

/** Non-modal workspaces receive focus, while the scene remains available. */
export function usePanelFocus(ref: RefObject<HTMLElement | null>, active = true, viewKey = '', returnTargetId?: string) {
  const returnTarget = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const panel = ref.current;
    if (!active || !panel) return;
    returnTarget.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.focus({ preventScroll: true });
    return () => {
      const focused = document.activeElement;
      // Do not take focus back after someone deliberately moved elsewhere.
      if (!document.pointerLockElement && (focused === document.body || (focused && panel.contains(focused)))) {
        const previous = returnTarget.current;
        const target = previous?.isConnected && previous !== document.body ? previous
          : returnTargetId ? document.getElementById(returnTargetId) : null;
        target?.focus();
      }
    };
  }, [active, ref, returnTargetId]);

  useEffect(() => {
    // A placement/view action can remove its own focused button.
    if (active && document.activeElement === document.body && !document.pointerLockElement) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [active, ref, viewKey]);
}
