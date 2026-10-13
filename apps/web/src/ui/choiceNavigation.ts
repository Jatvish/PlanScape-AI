import type { KeyboardEvent } from 'react';

/** Extra navigation for native button groups. Enter/Space retain native activation. */
export function handleChoiceNavigation(event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const target = event.target instanceof Element ? event.target.closest('button') : null;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
    .filter(button => !button.disabled && button.getClientRects().length > 0);
  const current = buttons.findIndex(button => button === target);
  if (current < 0) return;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
    : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
  event.preventDefault();
  buttons[next].focus();
}
