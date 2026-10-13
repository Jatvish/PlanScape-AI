import type { WebGLRenderer } from 'three';
import type { FixtureRoomLight } from './fixtureLighting';

/** Camera movement cannot change these static light-space depth maps. */
export function cacheStaticShadows(renderer: Pick<WebGLRenderer, 'shadowMap'>, invalidate: () => void) {
  const previous = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  const refresh = () => refreshStaticShadows(renderer, invalidate);
  refresh();
  return { refresh, dispose: () => {
    renderer.shadowMap.autoUpdate = previous;
    refresh();
  } };
}

export function refreshStaticShadows(renderer: Pick<WebGLRenderer, 'shadowMap'>, invalidate: () => void) {
  renderer.shadowMap.needsUpdate = true;
  invalidate();
}

/** Four lights at most. Viewer-position reports recreate arrays without changing
 * the actual lights; compare their values, independent of priority ordering. */
export function fixtureShadowSignature(lights: readonly FixtureRoomLight[]): string {
  return JSON.stringify([...lights].sort((a, b) => a.id.localeCompare(b.id)));
}
