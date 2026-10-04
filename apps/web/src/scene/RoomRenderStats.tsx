import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { Group, Vector3 } from 'three';

/** In-view developer/client quality feedback, not a device-independent benchmark. */
export function RoomRenderStats() {
  const accumulated = useRef({ seconds: 0, frames: 0 });
  const anchor = useRef<Group>(null);
  const direction = useRef(new Vector3());
  const [stats, setStats] = useState({ fps: 0, calls: 0, triangles: 0 });
  useFrame(({ gl, camera }, delta) => {
    if (anchor.current) {
      camera.getWorldDirection(direction.current);
      anchor.current.position.copy(camera.position).addScaledVector(direction.current, 0.5);
    }
    accumulated.current.seconds += delta;
    accumulated.current.frames += 1;
    if (accumulated.current.seconds >= 1.5) {
      setStats({ fps: Math.round(accumulated.current.frames / accumulated.current.seconds),
        calls: gl.info.render.calls, triangles: gl.info.render.triangles });
      accumulated.current = { seconds: 0, frames: 0 };
    }
  });
  return <group ref={anchor}><Html fullscreen style={{ pointerEvents: 'none' }}>
    <div className="room-render-stats" aria-label="Presentation render statistics">
      Presentation · {stats.fps || '…'} fps · {stats.calls} draws · {(stats.triangles / 1000).toFixed(0)}k triangles
    </div>
  </Html></group>;
}
