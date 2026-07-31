import type { PlanBounds } from '../geometry/planBounds';
import type { PlayerSpawn } from '../geometry/playerSpawn';
import { mmToWorld } from '../geometry/scale';

interface SpatialSpawnMarkerProps {
  readonly bounds: PlanBounds;
  readonly onPick: (worldPoint: readonly [number, number, number]) => void;
  readonly selectionActive: boolean;
  readonly spawn: PlayerSpawn | null;
}

export function SpatialSpawnMarker({
  bounds,
  onPick,
  selectionActive,
  spawn,
}: SpatialSpawnMarkerProps) {
  const width = mmToWorld(bounds.width);
  const depth = mmToWorld(bounds.depth);
  const centreX = mmToWorld((bounds.minX + bounds.maxX) / 2);
  const centreZ = mmToWorld((bounds.minY + bounds.maxY) / 2);

  return (
    <>
      {selectionActive && (
        <mesh
          name="spatial-spawn-picking-plane"
          onClick={(event) => {
            if (event.delta > 4) {
              return;
            }
            event.stopPropagation();
            onPick([event.point.x, event.point.y, event.point.z]);
          }}
          position={[centreX, 0.02, centreZ]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[width, depth]} />
          <meshBasicMaterial
            color="#ffffff"
            depthWrite={false}
            opacity={0}
            transparent
          />
        </mesh>
      )}

      {spawn && (
        <group
          name="spatial-spawn-marker"
          position={[
            mmToWorld(spawn.point[0]),
            0.04,
            mmToWorld(spawn.point[1]),
          ]}
          rotation={[0, spawn.headingRadians, 0]}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.2, 0.31, 32]} />
            <meshBasicMaterial color="#ffd166" />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.035, 0.055, 0.5, 12]} />
            <meshBasicMaterial color="#ffd166" />
          </mesh>
          <mesh position={[0, 0.08, -0.46]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.13, 0.32, 16]} />
            <meshBasicMaterial color="#fff1a6" />
          </mesh>
        </group>
      )}
    </>
  );
}
