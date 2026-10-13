import { describe, expect, it, vi } from 'vitest';
import type { WebGLRenderer } from 'three';
import { cacheStaticShadows, fixtureShadowSignature, refreshStaticShadows } from './staticShadows';
import type { FixtureRoomLight } from './fixtureLighting';

const light: FixtureRoomLight = { id: 'lamp', roomId: 'living', position: [1, 2, 3], target: [1, 0.1, 3],
  colour: '#ffddaa', intensity: 40, distance: 9, shadowMapSize: 1024 };
function renderer(autoUpdate = true) {
  return { shadowMap: { autoUpdate, needsUpdate: false } } as Pick<WebGLRenderer, 'shadowMap'>;
}
describe('static apartment shadow lifecycle', () => {
  it('renders an initial map, reuses it, and requests a new frame after a change', () => {
    const gl = renderer(), invalidate = vi.fn();
    const cache = cacheStaticShadows(gl, invalidate);
    expect(gl.shadowMap).toMatchObject({ autoUpdate: false, needsUpdate: true });
    gl.shadowMap.needsUpdate = false; // WebGLShadowMap clears this after rendering.
    expect(gl.shadowMap.autoUpdate || gl.shadowMap.needsUpdate).toBe(false);
    cache.refresh();
    expect(gl.shadowMap.needsUpdate).toBe(true);
    expect(invalidate).toHaveBeenCalledTimes(2);
    cache.dispose();
    expect(gl.shadowMap.autoUpdate).toBe(true);
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
  it('preserves a previously disabled policy and supports asynchronous caster mounts/removals', () => {
    const gl = renderer(false), invalidate = vi.fn();
    const cache = cacheStaticShadows(gl, invalidate);
    gl.shadowMap.needsUpdate = false;
    refreshStaticShadows(gl, invalidate);
    expect(gl.shadowMap.needsUpdate).toBe(true);
    gl.shadowMap.needsUpdate = false;
    cache.dispose();
    expect(gl.shadowMap.autoUpdate).toBe(false);
    expect(gl.shadowMap.needsUpdate).toBe(true);
  });
  it('does not dirty maps for recreated arrays or a priority reorder of the same lights', () => {
    const other = { ...light, id: 'other' };
    expect(fixtureShadowSignature([light, other])).toBe(fixtureShadowSignature([
      structuredClone(other), structuredClone(light)]));
  });
  it.each([
    { id: 'replacement' }, { position: [2, 2, 3] as [number, number, number] },
    { target: [1, 1, 3] as [number, number, number] }, { colour: '#ffffff' },
    { intensity: 0 }, { distance: 5 }, { shadowMapSize: 512 },
  ])('refreshes for actual light changes: %j', change => {
    expect(fixtureShadowSignature([{ ...light, ...change }])).not.toBe(fixtureShadowSignature([light]));
  });
  it('refreshes when the light budget chooses a different set', () => {
    expect(fixtureShadowSignature([])).not.toBe(fixtureShadowSignature([light]));
  });
});
