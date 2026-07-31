import { describe, expect, it, vi } from 'vitest';

import { copyTextWithFallback } from './clipboard';

describe('copyTextWithFallback', () => {
  it('uses the modern clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const legacyCopy = vi.fn(() => true);

    await expect(copyTextWithFallback('prompt', { legacyCopy, writeText })).resolves.toBe(
      'clipboard',
    );
    expect(writeText).toHaveBeenCalledWith('prompt');
    expect(legacyCopy).not.toHaveBeenCalled();
  });

  it('falls back when clipboard permission is denied', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    const legacyCopy = vi.fn(() => true);

    await expect(copyTextWithFallback('repair', { legacyCopy, writeText })).resolves.toBe(
      'legacy',
    );
    expect(legacyCopy).toHaveBeenCalledWith('repair');
  });

  it('reports failure only when both copy mechanisms are blocked', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'));

    await expect(copyTextWithFallback('prompt', {
      legacyCopy: () => false,
      writeText,
    })).rejects.toThrow('blocked automatic clipboard access');
  });
});
