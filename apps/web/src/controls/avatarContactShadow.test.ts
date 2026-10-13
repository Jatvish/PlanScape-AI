import { describe, expect, it } from 'vitest';
import { createAvatarContactShadow } from './avatarContactShadow';

describe('inexpensive character ground cue', () => {
  it('uses one small local texture with a soft centre and fully transparent edges', () => {
    const texture = createAvatarContactShadow();
    const { data, width, height } = texture.image;
    if (!data) throw new Error('Contact texture pixels are missing');
    expect(width).toBe(32); expect(height).toBe(32);
    expect(data.byteLength).toBe(4096);
    expect(data[3]).toBe(0);
    expect(data[((height - 1) * width + width - 1) * 4 + 3]).toBe(0);
    expect(data[(16 * width + 16) * 4 + 3]).toBeGreaterThan(200);
    expect(data[(16 * width + 4) * 4 + 3]).toBeLessThan(data[(16 * width + 12) * 4 + 3]);
    texture.dispose();
  });
});
