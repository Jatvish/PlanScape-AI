export type CopyMethod = 'clipboard' | 'legacy';

export interface ClipboardAdapters {
  readonly legacyCopy: (content: string) => boolean;
  readonly writeText: ((content: string) => Promise<void>) | null;
}

function legacyBrowserCopy(content: string): boolean {
  const textArea = document.createElement('textarea');
  textArea.value = content;
  textArea.setAttribute('aria-hidden', 'true');
  textArea.setAttribute('readonly', '');
  textArea.style.position = 'fixed';
  textArea.style.inset = '0 auto auto 0';
  textArea.style.opacity = '0';
  textArea.style.pointerEvents = 'none';
  document.body.appendChild(textArea);
  try {
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, content.length);
    return document.execCommand('copy');
  } finally {
    textArea.remove();
  }
}

function browserClipboardAdapters(): ClipboardAdapters {
  const writeText = navigator.clipboard?.writeText.bind(navigator.clipboard) ?? null;
  return { legacyCopy: legacyBrowserCopy, writeText };
}

export async function copyTextWithFallback(
  content: string,
  adapters: ClipboardAdapters = browserClipboardAdapters(),
): Promise<CopyMethod> {
  if (adapters.writeText) {
    try {
      await adapters.writeText(content);
      return 'clipboard';
    } catch {
      // Browser permission policies can reject the modern API; use the local fallback.
    }
  }
  try {
    if (adapters.legacyCopy(content)) return 'legacy';
  } catch {
    // The caller presents a selectable manual-copy field when both methods fail.
  }
  throw new Error('The browser blocked automatic clipboard access.');
}
