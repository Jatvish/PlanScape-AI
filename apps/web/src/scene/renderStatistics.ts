import type { Scene } from 'three';

export interface RenderStatistics { readonly fps: number; readonly calls: number; readonly triangles: number }

export function formatRenderStatistics(stats: RenderStatistics, continuous: boolean): string {
  const rate = continuous ? `${stats.fps || '…'} fps` : 'renders on change';
  return `Presentation · ${rate} · ${stats.calls} draws · ${(stats.triangles / 1000).toFixed(0)}k triangles`;
}

/** Renderer callback, after shadows and transmission passes are counted. */
export function observeSceneRender(scene: Scene, report: () => void): () => void {
  const previous = scene.onAfterRender;
  const callback: typeof previous = (...args) => { previous.apply(scene, args); report(); };
  scene.onAfterRender = callback;
  return () => { if (scene.onAfterRender === callback) scene.onAfterRender = previous; };
}
