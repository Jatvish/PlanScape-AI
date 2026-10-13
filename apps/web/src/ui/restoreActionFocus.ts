/** Restore only focus lost when a loading/retry button was disabled or removed. */
export function restoreActionFocus(target: HTMLElement | null, fallback: HTMLElement | null = null): void {
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body || document.pointerLockElement) return;
    const visible = (node: HTMLElement | null) => node?.isConnected && node.getClientRects().length;
    const next = visible(target) ? target : visible(fallback) ? fallback : null;
    next?.focus();
  });
}
