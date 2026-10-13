import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Group, Vector3 } from 'three';
import { formatRenderStatistics, observeSceneRender } from './renderStatistics';

/** In-view developer/client quality feedback, not a device-independent benchmark. */
export function RoomRenderStats() {
  const accumulated = useRef({ seconds: 0, frames: 0 });
  const anchor = useRef<Group>(null);
  const label = useRef<HTMLDivElement>(null);
  const direction = useRef(new Vector3());
  const fps = useRef(0);
  const scene = useThree(state => state.scene);
  const gl = useThree(state => state.gl);
  const frameloop = useThree(state => state.frameloop);
  useLayoutEffect(() => {
    accumulated.current = { seconds: 0, frames: 0 };
    fps.current = 0;
    return observeSceneRender(scene, () => {
      const text = formatRenderStatistics({ fps: fps.current, calls: gl.info.render.calls,
        triangles: gl.info.render.triangles }, frameloop === 'always');
      // Updating this DOM label cannot request another WebGL frame. React state
      // here would keep an otherwise idle demand canvas rendering indefinitely.
      if (label.current && label.current.textContent !== text) label.current.textContent = text;
    });
  }, [gl, scene, frameloop]);
  useFrame(({ camera }, delta) => {
    if (anchor.current) {
      camera.getWorldDirection(direction.current);
      anchor.current.position.copy(camera.position).addScaledVector(direction.current, 0.5);
    }
    if (frameloop !== 'always') return;
    accumulated.current.seconds += delta;
    accumulated.current.frames += 1;
    if (accumulated.current.seconds >= 1.5) {
      fps.current = Math.round(accumulated.current.frames / accumulated.current.seconds);
      accumulated.current = { seconds: 0, frames: 0 };
    }
  });
  return <group ref={anchor}><Html fullscreen style={{ pointerEvents: 'none' }}>
    <div ref={label} className="room-render-stats" aria-label="Presentation render statistics">
      Presentation · loading render statistics…
    </div>
  </Html></group>;
}
