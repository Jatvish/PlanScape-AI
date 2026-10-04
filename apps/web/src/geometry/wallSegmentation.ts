import type {
  Door,
  FloorPlan,
  Wall,
  WallOpening,
} from '../domain/floorPlan';
import { mmToWorld } from './scale';
import { getWallTransform, type WallTransform } from './wallTransform';
import { createWallJunctionCaps } from './surfaceSeams';

export type StructuralOpeningKind = 'door' | 'wall_opening' | 'window' | 'vent';

export interface WallOpeningDescriptor extends WallOpening {
  readonly kind: StructuralOpeningKind;
}

export type WallSolidKind = 'full' | 'side' | 'sill' | 'header' | 'junction';

export interface WallSolid extends WallTransform {
  readonly id: string;
  readonly kind: WallSolidKind;
  readonly sourceDoorId?: string;
  readonly sourceOpeningId?: string;
  readonly wallId: string;
  readonly junctionTargetWallId?: string;
  readonly junctionGapMm?: number;
}

export interface StructuralOpeningTransform extends WallTransform {
  readonly code?: string;
  readonly kind: StructuralOpeningKind;
  readonly openingId: string;
  readonly wallId: string;
}

export interface DoorwayTransform extends StructuralOpeningTransform {
  readonly doorId: string;
  readonly kind: 'door';
}

export interface SegmentedWall {
  readonly doorways: readonly DoorwayTransform[];
  readonly openings: readonly StructuralOpeningTransform[];
  readonly solids: readonly WallSolid[];
}

export interface FloorPlanWallLayout {
  readonly doorways: readonly DoorwayTransform[];
  readonly openings: readonly StructuralOpeningTransform[];
  readonly solids: readonly WallSolid[];
}

interface ValidatedOpeningSpan {
  readonly endOffset: number;
  readonly opening: WallOpeningDescriptor;
  readonly openingTop: number;
}

type CompatibleOpeningInput = Door | WallOpeningDescriptor;

function normalizeOpening(
  opening: CompatibleOpeningInput,
): WallOpeningDescriptor {
  return 'kind' in opening ? opening : { ...opening, kind: 'door' };
}

function entityLabel(opening: WallOpeningDescriptor): string {
  return `${opening.kind[0].toUpperCase()}${opening.kind.slice(1)} "${opening.id}"`;
}

function assertFiniteOpeningValue(
  opening: WallOpeningDescriptor,
  field: 'offset' | 'width' | 'height' | 'sillHeight',
): void {
  if (!Number.isFinite(opening[field])) {
    throw new TypeError(`${entityLabel(opening)} ${field} must be finite.`);
  }
}

function validateAndSortOpenings(
  wall: Wall,
  wallLength: number,
  inputs: readonly CompatibleOpeningInput[],
): readonly ValidatedOpeningSpan[] {
  const openings = inputs.map(normalizeOpening);
  const identifiers = openings.map(({ id }) => id);
  if (new Set(identifiers).size !== identifiers.length) {
    throw new RangeError(
      `Structural opening identifiers must be unique on wall "${wall.id}".`,
    );
  }

  const spans = openings.map((opening) => {
    if (opening.wallId !== wall.id) {
      throw new RangeError(
        `${entityLabel(opening)} does not belong to wall "${wall.id}".`,
      );
    }

    assertFiniteOpeningValue(opening, 'offset');
    assertFiniteOpeningValue(opening, 'width');
    assertFiniteOpeningValue(opening, 'height');
    assertFiniteOpeningValue(opening, 'sillHeight');

    if (opening.offset < 0) {
      throw new RangeError(
        `${entityLabel(opening)} offset must not be negative.`,
      );
    }
    if (opening.width <= 0) {
      throw new RangeError(`${entityLabel(opening)} width must be positive.`);
    }
    if (opening.height <= 0) {
      throw new RangeError(`${entityLabel(opening)} height must be positive.`);
    }
    if (opening.sillHeight < 0) {
      throw new RangeError(
        `${entityLabel(opening)} sill height must not be negative.`,
      );
    }
    if (opening.sillHeight >= wall.height) {
      throw new RangeError(
        `${entityLabel(opening)} sill height must be below wall "${wall.id}" height.`,
      );
    }

    const openingTop = opening.sillHeight + opening.height;
    if (openingTop > wall.height) {
      throw new RangeError(
        `${entityLabel(opening)} sill plus height exceeds wall "${wall.id}" height.`,
      );
    }

    const endOffset = opening.offset + opening.width;
    if (!Number.isFinite(endOffset) || endOffset > wallLength) {
      throw new RangeError(
        `${entityLabel(opening)} lies outside wall "${wall.id}" bounds.`,
      );
    }

    return { endOffset, opening, openingTop };
  });

  spans.sort(
    (first, second) =>
      first.opening.offset - second.opening.offset ||
      first.opening.id.localeCompare(second.opening.id),
  );

  for (let index = 1; index < spans.length; index += 1) {
    const previous = spans[index - 1];
    const current = spans[index];
    if (current.opening.offset < previous.endOffset) {
      throw new RangeError(
        `Structural openings "${previous.opening.id}" and "${current.opening.id}" overlap horizontally on wall "${wall.id}".`,
      );
    }
  }

  return spans;
}

function createSpanTransform(
  wall: Wall,
  startOffset: number,
  endOffset: number,
  bottom: number,
  height: number,
  rotationY: number,
): WallTransform {
  const deltaX = wall.end[0] - wall.start[0];
  const deltaY = wall.end[1] - wall.start[1];
  const wallLength = Math.hypot(deltaX, deltaY);
  const directionX = deltaX / wallLength;
  const directionY = deltaY / wallLength;
  const centreOffset = (startOffset + endOffset) / 2;

  return {
    dimensions: [
      mmToWorld(endOffset - startOffset),
      mmToWorld(height),
      mmToWorld(wall.thickness),
    ],
    position: [
      mmToWorld(wall.start[0] + directionX * centreOffset),
      mmToWorld(bottom + height / 2),
      mmToWorld(wall.start[1] + directionY * centreOffset),
    ],
    rotationY,
  };
}

/**
 * Convert one schema wall and its structural openings into deterministic boxes.
 * Horizontal overlap is deliberately rejected in Phase 3A, even for vertically
 * disjoint apertures, so every wall span has one unambiguous vertical partition.
 * The returned world-space boxes are the shared source for meshes and colliders.
 */
export function segmentWall(
  wall: Wall,
  openingInputs: readonly CompatibleOpeningInput[],
): SegmentedWall {
  const fullWallTransform = getWallTransform(wall);
  const wallLength = Math.hypot(
    wall.end[0] - wall.start[0],
    wall.end[1] - wall.start[1],
  );
  const openingSpans = validateAndSortOpenings(
    wall,
    wallLength,
    openingInputs,
  );

  if (openingSpans.length === 0) {
    return {
      doorways: [],
      openings: [],
      solids: [
        {
          ...fullWallTransform,
          id: `${wall.id}:full`,
          kind: 'full',
          wallId: wall.id,
        },
      ],
    };
  }

  const solids: WallSolid[] = [];
  const openings: StructuralOpeningTransform[] = [];
  const doorways: DoorwayTransform[] = [];
  let cursor = 0;
  let sideIndex = 0;

  for (const { endOffset, opening, openingTop } of openingSpans) {
    if (opening.offset > cursor) {
      solids.push({
        ...createSpanTransform(
          wall,
          cursor,
          opening.offset,
          0,
          wall.height,
          fullWallTransform.rotationY,
        ),
        id: `${wall.id}:side:${sideIndex}`,
        kind: 'side',
        wallId: wall.id,
      });
      sideIndex += 1;
    }

    if (opening.sillHeight > 0) {
      solids.push({
        ...createSpanTransform(
          wall,
          opening.offset,
          endOffset,
          0,
          opening.sillHeight,
          fullWallTransform.rotationY,
        ),
        id: `${wall.id}:sill:${opening.id}`,
        kind: 'sill',
        sourceOpeningId: opening.id,
        wallId: wall.id,
      });
    }

    if (openingTop < wall.height) {
      solids.push({
        ...createSpanTransform(
          wall,
          opening.offset,
          endOffset,
          openingTop,
          wall.height - openingTop,
          fullWallTransform.rotationY,
        ),
        id: `${wall.id}:header:${opening.id}`,
        kind: 'header',
        sourceDoorId: opening.kind === 'door' ? opening.id : undefined,
        sourceOpeningId: opening.id,
        wallId: wall.id,
      });
    }

    const openingTransform: StructuralOpeningTransform = {
      ...createSpanTransform(
        wall,
        opening.offset,
        endOffset,
        opening.sillHeight,
        opening.height,
        fullWallTransform.rotationY,
      ),
      code: opening.code,
      kind: opening.kind,
      openingId: opening.id,
      wallId: wall.id,
    };
    openings.push(openingTransform);

    if (opening.kind === 'door') {
      doorways.push({
        ...openingTransform,
        doorId: opening.id,
        kind: 'door',
      });
    }

    cursor = endOffset;
  }

  if (cursor < wallLength) {
    solids.push({
      ...createSpanTransform(
        wall,
        cursor,
        wallLength,
        0,
        wall.height,
        fullWallTransform.rotationY,
      ),
      id: `${wall.id}:side:${sideIndex}`,
      kind: 'side',
      wallId: wall.id,
    });
  }

  return { doorways, openings, solids };
}

export function createFloorPlanOpeningDescriptors(
  floorPlan: FloorPlan,
): readonly WallOpeningDescriptor[] {
  return [
    ...floorPlan.doors.map((opening) => ({ ...opening, kind: 'door' as const })),
    ...(floorPlan.wallOpenings ?? []).map((opening) => ({
      ...opening,
      kind: 'wall_opening' as const,
    })),
    ...floorPlan.windows.map((opening) => ({
      ...opening,
      kind: 'window' as const,
    })),
    ...floorPlan.vents.map((opening) => ({ ...opening, kind: 'vent' as const })),
  ];
}

export function segmentFloorPlanWalls(
  floorPlan: FloorPlan,
): FloorPlanWallLayout {
  const wallIds = new Set(floorPlan.walls.map((wall) => wall.id));
  const openings = createFloorPlanOpeningDescriptors(floorPlan);
  const openingIds = openings.map(({ id }) => id);
  if (new Set(openingIds).size !== openingIds.length) {
    throw new RangeError(
      'Structural opening identifiers must be globally unique across doors, wall openings, windows, and vents.',
    );
  }

  for (const opening of openings) {
    if (!wallIds.has(opening.wallId)) {
      throw new RangeError(
        `${entityLabel(opening)} references missing wall "${opening.wallId}".`,
      );
    }
  }

  const solids: WallSolid[] = [];
  const openingTransforms: StructuralOpeningTransform[] = [];
  const doorways: DoorwayTransform[] = [];

  for (const wall of floorPlan.walls) {
    const segmented = segmentWall(
      wall,
      openings.filter((opening) => opening.wallId === wall.id),
    );
    solids.push(...segmented.solids);
    openingTransforms.push(...segmented.openings);
    doorways.push(...segmented.doorways);
  }

  return { doorways, openings: openingTransforms,
    solids: [...solids, ...createWallJunctionCaps(floorPlan.walls, solids, openingTransforms)] };
}
