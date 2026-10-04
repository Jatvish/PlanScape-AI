import { useEffect, useMemo } from 'react';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FloorPlan } from '../domain/floorPlan';
import type { WallSolid } from '../geometry/wallSegmentation';
import { createSkirtingRuns } from './roomRealismGeometry';

export function SkirtingLayer({ plan, solids, shadows }: {
  readonly plan: FloorPlan; readonly solids: readonly WallSolid[]; readonly shadows: boolean;
}) {
  const geometry = useMemo(() => {
    const parts = createSkirtingRuns(plan, solids).map(run => {
      const g = new RoundedBoxGeometry(...run.dimensions, 1, 0.002);
      g.rotateY(run.rotationY);
      g.translate(...run.position);
      return g;
    });
    const merged = parts.length ? mergeGeometries(parts) : null;
    parts.forEach(part => part.dispose());
    return merged;
  }, [plan, solids]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry ? <mesh geometry={geometry} name="decorative-ivory-skirting" raycast={() => null}
    castShadow={shadows} receiveShadow={shadows}>
    <meshStandardMaterial color="#e5e0d6" roughness={0.48} />
  </mesh> : null;
}
