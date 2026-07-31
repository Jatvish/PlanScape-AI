import { Html } from '@react-three/drei';

import type { StructuralOpeningTransform } from '../geometry/wallSegmentation';

interface OpeningLabelsProps {
  readonly openings: readonly StructuralOpeningTransform[];
}

export function OpeningLabels({ openings }: OpeningLabelsProps) {
  return (
    <group name="structural-opening-labels">
      {openings.map((opening) => (
        <Html center key={opening.openingId} position={opening.position}>
          <span className={`opening-label opening-label--${opening.kind}`}>
            <strong>{opening.code ?? opening.openingId}</strong>
            <small>{opening.kind.toUpperCase()}</small>
          </span>
        </Html>
      ))}
    </group>
  );
}
