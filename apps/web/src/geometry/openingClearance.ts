import type {
  StructuralOpeningTransform,
  WallSolid,
} from './wallSegmentation';

const INTERSECTION_EPSILON = 1e-9;

interface HorizontalBox {
  readonly axes: readonly [readonly [number, number], readonly [number, number]];
  readonly centre: readonly [number, number];
  readonly halfExtents: readonly [number, number];
}

function toHorizontalBox(
  transform: Pick<WallSolid, 'dimensions' | 'position' | 'rotationY'>,
): HorizontalBox {
  const cosine = Math.cos(transform.rotationY);
  const sine = Math.sin(transform.rotationY);
  return {
    axes: [
      [cosine, -sine],
      [sine, cosine],
    ],
    centre: [transform.position[0], transform.position[2]],
    halfExtents: [transform.dimensions[0] / 2, transform.dimensions[2] / 2],
  };
}

function dot(
  first: readonly [number, number],
  second: readonly [number, number],
): number {
  return first[0] * second[0] + first[1] * second[1];
}

function horizontalBoxesOverlap(
  first: HorizontalBox,
  second: HorizontalBox,
): boolean {
  const centreDelta: readonly [number, number] = [
    second.centre[0] - first.centre[0],
    second.centre[1] - first.centre[1],
  ];

  for (const axis of [...first.axes, ...second.axes]) {
    const firstRadius =
      first.halfExtents[0] * Math.abs(dot(first.axes[0], axis)) +
      first.halfExtents[1] * Math.abs(dot(first.axes[1], axis));
    const secondRadius =
      second.halfExtents[0] * Math.abs(dot(second.axes[0], axis)) +
      second.halfExtents[1] * Math.abs(dot(second.axes[1], axis));
    if (
      Math.abs(dot(centreDelta, axis)) >=
      firstRadius + secondRadius - INTERSECTION_EPSILON
    ) {
      return false;
    }
  }

  return true;
}

function verticalIntervalsOverlap(
  first: Pick<WallSolid, 'dimensions' | 'position'>,
  second: Pick<WallSolid, 'dimensions' | 'position'>,
): boolean {
  const firstMinimum = first.position[1] - first.dimensions[1] / 2;
  const firstMaximum = first.position[1] + first.dimensions[1] / 2;
  const secondMinimum = second.position[1] - second.dimensions[1] / 2;
  const secondMaximum = second.position[1] + second.dimensions[1] / 2;
  return (
    Math.min(firstMaximum, secondMaximum) -
      Math.max(firstMinimum, secondMinimum) >
    INTERSECTION_EPSILON
  );
}

/**
 * Returns every generated wall solid that occupies an opening's oriented
 * world-space volume. Merely touching its jamb, sill, or header is allowed.
 * This checks all canonical walls, so it also catches a second overlapping wall.
 */
export function findOpeningCorridorObstructions(
  opening: StructuralOpeningTransform,
  solids: readonly WallSolid[],
): readonly WallSolid[] {
  const openingBox = toHorizontalBox(opening);
  return solids.filter(
    (solid) =>
      verticalIntervalsOverlap(opening, solid) &&
      horizontalBoxesOverlap(openingBox, toHorizontalBox(solid)),
  );
}

export function isOpeningCorridorUnobstructed(
  opening: StructuralOpeningTransform,
  solids: readonly WallSolid[],
): boolean {
  return findOpeningCorridorObstructions(opening, solids).length === 0;
}
