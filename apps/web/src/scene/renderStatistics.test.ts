import { describe, expect, it, vi } from 'vitest';
import { Scene, PerspectiveCamera, BufferGeometry, MeshBasicMaterial, Group, type WebGLRenderer } from 'three';
import { formatRenderStatistics, observeSceneRender } from './renderStatistics';

describe('render feedback under demand rendering', () => {
  it('labels idle overviews without treating intentionally missing frames as low FPS', () => {
    expect(formatRenderStatistics({ fps: 0, calls: 1712, triangles: 1406244 }, false))
      .toBe('Presentation · renders on change · 1712 draws · 1406k triangles');
    expect(formatRenderStatistics({ fps: 60, calls: 3, triangles: 500 }, true)).toContain('60 fps');
  });
  it('keeps a renderer callback, reports after rendering and restores it on teardown', () => {
    const scene = new Scene(), previous = vi.fn(), report = vi.fn();
    scene.onAfterRender = previous;
    const dispose = observeSceneRender(scene, report);
    scene.onAfterRender({} as WebGLRenderer, scene, new PerspectiveCamera(),
      new BufferGeometry(), new MeshBasicMaterial(), new Group());
    expect(previous).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledOnce();
    expect(previous.mock.invocationCallOrder[0]).toBeLessThan(report.mock.invocationCallOrder[0]);
    dispose();
    expect(scene.onAfterRender).toBe(previous);
  });
  it('does not overwrite a newer callback owner when it unmounts', () => {
    const scene = new Scene(), dispose = observeSceneRender(scene, vi.fn());
    const newer = vi.fn(); scene.onAfterRender = newer;
    dispose(); expect(scene.onAfterRender).toBe(newer);
  });
});
