import type { FloorPlan, Room, Wall } from '../domain/floorPlan';
import type { PlayerSpawnCatalogEntry } from '../geometry/playerSpawnCatalog';
import { GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM } from '../geometry/wallDiagnostics';
import {
  goldenOpeningInventory,
  type GoldenOpeningGeometry,
  type GoldenTopologyConfidence,
} from './goldenTopology';
import {
  goldenVentInventory,
  goldenWindowInventory,
  goldenWindowVentInventory,
  type GoldenWindowVentGeometry,
  type GoldenWindowVentKind,
} from './goldenStructuralOpenings';

export type ReconstructionConfidence = 'EXACT' | 'DERIVED' | 'ESTIMATED';

type RectSide = 'bottom' | 'left' | 'right' | 'top';
type WallOrientation = 'horizontal' | 'vertical';

interface GoldenRoomRectangle {
  readonly depth: number;
  readonly externalSides?: readonly RectSide[];
  readonly exposedSides?: readonly RectSide[];
  readonly id: string;
  readonly name: string;
  readonly openSides?: readonly RectSide[];
  readonly placementConfidence: ReconstructionConfidence;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

interface RawWallLine {
  readonly coordinate: number;
  readonly end: number;
  readonly height: number;
  readonly orientation: WallOrientation;
  readonly start: number;
  readonly thickness: number;
}

interface GoldenCirculationSpace {
  readonly confidence: Exclude<ReconstructionConfidence, 'EXACT'>;
  readonly id: string;
  readonly name: string;
  readonly polygon: Room['polygon'];
  readonly purpose: string;
  readonly sourceReasoning: string;
}

export interface GoldenRoomEvidence {
  readonly architecturalLabel: string;
  readonly depth: number;
  readonly dimensionConfidence: 'EXACT';
  readonly notes: string;
  readonly placementConfidence: ReconstructionConfidence;
  readonly roomId: string;
  readonly width: number;
}

export interface GoldenWallEvidence {
  readonly confidence: Exclude<ReconstructionConfidence, 'EXACT'>;
  readonly notes: string;
  readonly wallId: string;
}

export interface GoldenCirculationEvidence {
  readonly confidence: Exclude<ReconstructionConfidence, 'EXACT'>;
  readonly polygon: Room['polygon'];
  readonly purpose: string;
  readonly roomId: string;
  readonly sourceReasoning: string;
}

export interface GoldenDoorEvidence {
  readonly architecturalCode: string;
  readonly doorId: string;
  readonly heightConfidence: 'ESTIMATED';
  readonly notes: string;
  readonly offsetConfidence: 'ESTIMATED';
  readonly widthConfidence: 'ESTIMATED';
}

export interface GoldenStructuralOpeningEvidence {
  readonly associatedSpaceIds: readonly string[];
  readonly architecturalCode: string;
  readonly existenceConfidence: GoldenTopologyConfidence;
  readonly height: number;
  readonly heightConfidence: GoldenTopologyConfidence;
  readonly id: string;
  readonly kind: 'door' | GoldenWindowVentKind;
  readonly notes: string;
  readonly offset: number;
  readonly offsetConfidence: GoldenTopologyConfidence;
  readonly parentWallId: string;
  readonly sillConfidence: GoldenTopologyConfidence;
  readonly sillHeight: number;
  readonly width: number;
  readonly widthConfidence: GoldenTopologyConfidence;
}

export interface GoldenApartmentEvidence {
  readonly assumptions: readonly string[];
  readonly circulationSpaces: readonly GoldenCirculationEvidence[];
  readonly coordinateOrigin: string;
  readonly doors: readonly GoldenDoorEvidence[];
  readonly structuralOpenings: readonly GoldenStructuralOpeningEvidence[];
  readonly rooms: readonly GoldenRoomEvidence[];
  readonly sourceFilename: string;
  readonly sourceRepositoryPath: string;
  readonly walls: readonly GoldenWallEvidence[];
}

export const GOLDEN_INTERNAL_WALL_THICKNESS_MM = 150;
export const GOLDEN_EXTERNAL_WALL_THICKNESS_MM = 250;
export const GOLDEN_WALL_HEIGHT_MM = 3000;
export const GOLDEN_EXPOSED_EDGE_CURB_HEIGHT_MM = 150;
const GOLDEN_CANONICAL_SLIVER_THRESHOLD_MM = 300;

const GOLDEN_DIMENSIONED_ROOMS: readonly GoldenRoomRectangle[] = [
  {
    id: 'room_bed_1',
    name: 'Bed Room 1',
    x: 0,
    y: 0,
    width: 4270,
    depth: 3485,
    externalSides: ['top', 'left'],
    placementConfidence: 'EXACT',
  },
  {
    id: 'room_toilet_1',
    name: 'Toilet 1',
    x: 0,
    y: 3635,
    width: 2740,
    depth: 1675,
    externalSides: ['left'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_bed_2',
    name: 'Bed Room 2',
    x: 0,
    y: 5460,
    width: 4270,
    depth: 3350,
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_balcony_west',
    name: 'West Balcony',
    x: -1680,
    y: 5460,
    width: 1530,
    depth: 3350,
    externalSides: ['top', 'left', 'bottom'],
    exposedSides: ['left'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_toilet_2',
    name: 'Toilet 2',
    x: 0,
    y: 8960,
    width: 2740,
    depth: 1530,
    externalSides: ['left'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_dress_bed_2',
    name: 'Dress (Bed 2)',
    x: 2890,
    y: 8960,
    width: 1430,
    depth: 1530,
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_master_toilet',
    name: 'Master Toilet',
    x: 0,
    y: 10640,
    width: 2740,
    depth: 1980,
    externalSides: ['left'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_master_dress',
    name: 'Master Dress',
    x: 2890,
    y: 10640,
    width: 2500,
    depth: 1980,
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_master_bed',
    name: 'Master Bed Room',
    x: 0,
    y: 12770,
    width: 5340,
    depth: 3960,
    externalSides: ['left'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_balcony_master',
    name: 'Master Balcony',
    x: 0,
    y: 16880,
    width: 5340,
    depth: 1530,
    externalSides: ['left', 'right', 'bottom'],
    exposedSides: ['bottom'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_toilet_3',
    name: 'Toilet 3',
    x: 4420,
    y: 0,
    width: 1525,
    depth: 2590,
    externalSides: ['top'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_dress_bed_3',
    name: 'Dress (Bed 3)',
    x: 4420,
    y: 2690,
    width: 1525,
    depth: 1270,
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_bed_3',
    name: 'Bed Room 3',
    x: 6145,
    y: 0,
    width: 3395,
    depth: 3960,
    externalSides: ['top'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_living',
    name: 'Living',
    x: 4420,
    y: 4110,
    width: 5120,
    depth: 6480,
    openSides: ['bottom'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_drawing',
    name: 'Drawing / Foyer',
    x: 9690,
    y: 0,
    width: 3960,
    depth: 5490,
    externalSides: ['top', 'right'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_powder',
    name: 'Powder Room',
    x: 9690,
    y: 6920,
    width: 1530,
    depth: 2130,
    placementConfidence: 'ESTIMATED',
  },
  {
    id: 'room_maid',
    name: 'M. Room',
    x: 11370,
    y: 5700,
    width: 2230,
    depth: 2130,
    externalSides: ['right'],
    placementConfidence: 'ESTIMATED',
  },
  {
    id: 'room_maid_toilet',
    name: 'M. Toilet',
    x: 11370,
    y: 7980,
    width: 2230,
    depth: 1070,
    externalSides: ['right'],
    placementConfidence: 'ESTIMATED',
  },
  {
    id: 'room_study',
    name: 'Study Room',
    x: 9690,
    y: 9200,
    width: 3960,
    depth: 2230,
    externalSides: ['right'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_pooja',
    name: 'Pooja',
    x: 9540,
    y: 11580,
    width: 1620,
    depth: 1500,
    placementConfidence: 'ESTIMATED',
  },
  {
    id: 'room_store',
    name: 'Store',
    x: 11310,
    y: 11580,
    width: 2440,
    depth: 1500,
    externalSides: ['right'],
    placementConfidence: 'ESTIMATED',
  },
  {
    id: 'room_dining',
    name: 'Dining',
    x: 5490,
    y: 10590,
    width: 4050,
    depth: 5265,
    openSides: ['top'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_master_sitout',
    name: 'Sit-out',
    x: 5490,
    y: 16005,
    width: 4050,
    depth: 2605,
    externalSides: ['bottom'],
    exposedSides: ['bottom'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_kitchen',
    name: 'Kitchen',
    x: 9690,
    y: 13230,
    width: 3960,
    depth: 3660,
    externalSides: ['right'],
    placementConfidence: 'DERIVED',
  },
  {
    id: 'room_utility',
    name: 'Utility',
    x: 9690,
    y: 17040,
    width: 3960,
    depth: 1330,
    externalSides: ['right', 'bottom'],
    exposedSides: ['bottom'],
    placementConfidence: 'DERIVED',
  },
];

const GOLDEN_CIRCULATION_SPACES: readonly GoldenCirculationSpace[] = [
  {
    id: 'room_passage_bedroom_west',
    name: 'Bedroom West Passage',
    polygon: [
      [2740, 3485],
      [4420, 3485],
      [4420, 5460],
      [2740, 5460],
    ],
    confidence: 'DERIVED',
    purpose:
      'Continuous approach shared by Bed Room 1, Toilet 1, Bed Room 2, and Living.',
    sourceReasoning:
      'The PDF visibly shows a walkable passage between the exact adjacent room faces; its bounds are derived from those faces without changing their dimensions.',
  },
  {
    id: 'room_passage_powder',
    name: 'Powder Room Approach',
    polygon: [
      [9690, 5490],
      [11220, 5490],
      [11220, 6920],
      [9690, 6920],
    ],
    confidence: 'ESTIMATED',
    purpose: 'Short internal approach from Living to the Powder Room door.',
    sourceReasoning:
      'The PDF clearly depicts floor between the foyer boundary and Powder Room, but the incomplete global chain requires deterministic estimated bounds.',
  },
];

function roomFromRectangle(rectangle: GoldenRoomRectangle): Room {
  return {
    id: rectangle.id,
    name: rectangle.name,
    polygon: [
      [rectangle.x, rectangle.y],
      [rectangle.x + rectangle.width, rectangle.y],
      [rectangle.x + rectangle.width, rectangle.y + rectangle.depth],
      [rectangle.x, rectangle.y + rectangle.depth],
    ],
    floorElevation: 0,
  };
}

function sideIsListed(
  sides: readonly RectSide[] | undefined,
  side: RectSide,
): boolean {
  return sides?.includes(side) ?? false;
}

function wallLineForSide(
  rectangle: GoldenRoomRectangle,
  side: RectSide,
): RawWallLine {
  const thickness = sideIsListed(rectangle.externalSides, side)
    ? GOLDEN_EXTERNAL_WALL_THICKNESS_MM
    : GOLDEN_INTERNAL_WALL_THICKNESS_MM;
  const halfThickness = thickness / 2;
  const height = sideIsListed(rectangle.exposedSides, side)
    ? GOLDEN_EXPOSED_EDGE_CURB_HEIGHT_MM
    : GOLDEN_WALL_HEIGHT_MM;

  if (side === 'top' || side === 'bottom') {
    return {
      coordinate:
        side === 'top'
          ? rectangle.y - halfThickness
          : rectangle.y + rectangle.depth + halfThickness,
      end: rectangle.x + rectangle.width,
      height,
      orientation: 'horizontal',
      start: rectangle.x,
      thickness,
    };
  }

  return {
    coordinate:
      side === 'left'
        ? rectangle.x - halfThickness
        : rectangle.x + rectangle.width + halfThickness,
    end: rectangle.y + rectangle.depth,
    height,
    orientation: 'vertical',
    start: rectangle.y,
    thickness,
  };
}

function coordinateToken(value: number): string {
  return String(value).replace('-', 'n').replace('.', '_');
}

function wallFromLine(line: RawWallLine): Wall {
  const id = `wall_${line.orientation === 'horizontal' ? 'h' : 'v'}_${coordinateToken(line.coordinate)}_${coordinateToken(line.start)}_${coordinateToken(line.end)}`;

  return line.orientation === 'horizontal'
    ? {
        id,
        start: [line.start, line.coordinate],
        end: [line.end, line.coordinate],
        thickness: line.thickness,
        height: line.height,
      }
    : {
        id,
        start: [line.coordinate, line.start],
        end: [line.coordinate, line.end],
        thickness: line.thickness,
        height: line.height,
      };
}

function wallBoxesTouchOrOverlap(
  first: RawWallLine,
  second: RawWallLine,
): boolean {
  return (
    Math.abs(first.coordinate - second.coordinate) <=
    (first.thickness + second.thickness) / 2
  );
}

/**
 * Adjacent source rectangles can reconstruct one physical wall continuation
 * on centerlines that differ by a few millimetres. Only exact end-to-end
 * continuations inside the explicit 40 mm tolerance participate. A component
 * resolves to its longest member's coordinate (then the lowest coordinate as
 * a stable tie-break), preserving documented larger architectural jogs.
 */
function snapNearWallContinuations(
  lines: readonly RawWallLine[],
): readonly RawWallLine[] {
  const parents = lines.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parents[root] !== root) {
      root = parents[root];
    }
    while (parents[index] !== index) {
      const next = parents[index];
      parents[index] = root;
      index = next;
    }
    return root;
  };
  const union = (firstIndex: number, secondIndex: number): void => {
    const firstRoot = find(firstIndex);
    const secondRoot = find(secondIndex);
    if (firstRoot !== secondRoot) {
      parents[Math.max(firstRoot, secondRoot)] = Math.min(firstRoot, secondRoot);
    }
  };

  for (let firstIndex = 0; firstIndex < lines.length; firstIndex += 1) {
    const first = lines[firstIndex];
    for (
      let secondIndex = firstIndex + 1;
      secondIndex < lines.length;
      secondIndex += 1
    ) {
      const second = lines[secondIndex];
      const endpointsMeet =
        first.end === second.start || second.end === first.start;
      if (
        first.orientation === second.orientation &&
        endpointsMeet &&
        Math.abs(first.coordinate - second.coordinate) <=
          GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM
      ) {
        union(firstIndex, secondIndex);
      }
    }
  }

  const targetCoordinateByRoot = new Map<number, number>();
  for (let index = 0; index < lines.length; index += 1) {
    const root = find(index);
    const component = lines
      .map((line, candidateIndex) => ({ line, candidateIndex }))
      .filter(({ candidateIndex }) => find(candidateIndex) === root)
      .map(({ line }) => line)
      .sort(
        (first, second) =>
          second.end -
            second.start -
            (first.end - first.start) ||
          first.coordinate - second.coordinate ||
          first.start - second.start ||
          first.end - second.end,
      );
    targetCoordinateByRoot.set(root, component[0].coordinate);
  }

  return lines.map((line, index) => ({
    ...line,
    coordinate: targetCoordinateByRoot.get(find(index))!,
  }));
}

function mergeContiguousWallLines(
  lines: readonly RawWallLine[],
): readonly RawWallLine[] {
  const sorted = [...lines].sort(
    (first, second) =>
      first.orientation.localeCompare(second.orientation) ||
      first.coordinate - second.coordinate ||
      first.thickness - second.thickness ||
      first.height - second.height ||
      first.start - second.start ||
      first.end - second.end,
  );
  const merged: RawWallLine[] = [];

  for (const line of sorted) {
    const previous = merged.at(-1);
    if (
      previous &&
      previous.orientation === line.orientation &&
      previous.coordinate === line.coordinate &&
      previous.thickness === line.thickness &&
      previous.height === line.height &&
      previous.end === line.start
    ) {
      merged[merged.length - 1] = { ...previous, end: line.end };
    } else {
      merged.push(line);
    }
  }

  return merged;
}

/**
 * Room faces produce candidate wall centerlines. For each elementary span this
 * routine consolidates only candidates whose physical wall boxes touch or
 * overlap. Merely nearby parallel walls are retained for diagnostic review.
 */
function canonicalizeRawWallLines(
  lines: readonly RawWallLine[],
): readonly RawWallLine[] {
  const canonicalLines: RawWallLine[] = [];
  const orientations: readonly WallOrientation[] = ['horizontal', 'vertical'];

  for (const orientation of orientations) {
    const orientedLines = lines.filter(
      (line) => line.orientation === orientation,
    );
    const breakpoints = [
      ...new Set(orientedLines.flatMap((line) => [line.start, line.end])),
    ].sort((first, second) => first - second);

    for (let index = 0; index < breakpoints.length - 1; index += 1) {
      const start = breakpoints[index];
      const end = breakpoints[index + 1];
      if (end <= start) {
        continue;
      }

      const active = orientedLines
        .filter((line) => line.start <= start && line.end >= end)
        .sort(
          (first, second) =>
            first.coordinate - second.coordinate ||
            first.thickness - second.thickness,
        );
      const clusters: RawWallLine[][] = [];

      for (const line of active) {
        const cluster = clusters.find((candidate) =>
          candidate.some((member) => wallBoxesTouchOrOverlap(member, line)),
        );
        if (cluster) {
          cluster.push(line);
        } else {
          clusters.push([line]);
        }
      }

      for (const cluster of clusters) {
        const coordinates = [...new Set(cluster.map((line) => line.coordinate))];
        canonicalLines.push({
          coordinate:
            coordinates.reduce((total, coordinate) => total + coordinate, 0) /
            coordinates.length,
          end,
          orientation,
          start,
          thickness: Math.max(...cluster.map((line) => line.thickness)),
          height: Math.max(...cluster.map((line) => line.height)),
        });
      }
    }
  }

  const withoutSliverJogs = canonicalLines.map((line) => {
    if (line.end - line.start >= GOLDEN_CANONICAL_SLIVER_THRESHOLD_MM) {
      return line;
    }

    const neighbour = canonicalLines
      .filter(
        (candidate) =>
          candidate !== line &&
          candidate.orientation === line.orientation &&
          (candidate.end === line.start || candidate.start === line.end) &&
          Math.abs(candidate.coordinate - line.coordinate) <=
            GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM,
      )
      .sort(
        (first, second) =>
          Math.abs(first.coordinate - line.coordinate) -
            Math.abs(second.coordinate - line.coordinate) ||
          second.end -
            second.start -
            (first.end - first.start) ||
          first.coordinate - second.coordinate,
      )[0];

    return neighbour
      ? {
          ...line,
          coordinate: neighbour.coordinate,
          thickness: Math.max(line.thickness, neighbour.thickness),
        }
      : line;
  });

  const coalescedLines = mergeContiguousWallLines(withoutSliverJogs);
  return mergeContiguousWallLines(snapNearWallContinuations(coalescedLines));
}

function createGoldenWalls(): readonly Wall[] {
  const lines: RawWallLine[] = [];
  const sides: readonly RectSide[] = ['top', 'right', 'bottom', 'left'];

  for (const rectangle of GOLDEN_DIMENSIONED_ROOMS) {
    for (const side of sides) {
      if (!sideIsListed(rectangle.openSides, side)) {
        lines.push(wallLineForSide(rectangle, side));
      }
    }
  }

  // The Living/Dining boundary is open over the Dining width. This segment
  // retains only the dimensioned western return visible in the PDF.
  lines.push({
    coordinate: 10590,
    end: 5490,
    orientation: 'horizontal',
    start: 4420,
    thickness: GOLDEN_INTERNAL_WALL_THICKNESS_MM,
    height: GOLDEN_WALL_HEIGHT_MM,
  });

  return canonicalizeRawWallLines(lines)
    .map(wallFromLine)
    .sort((first, second) => first.id.localeCompare(second.id));
}

interface GoldenDoorDefinition extends GoldenOpeningGeometry {
  readonly architecturalCode: string;
  readonly id: string;
  readonly notes: string;
}

interface GoldenWindowVentDefinition extends GoldenWindowVentGeometry {
  readonly architecturalCode: string;
  readonly id: string;
  readonly kind: GoldenWindowVentKind;
  readonly notes: string;
}

const GOLDEN_DOOR_DEFINITIONS: readonly GoldenDoorDefinition[] =
  goldenOpeningInventory
    .filter(
      (opening) =>
        opening.status === 'IMPLEMENTED' &&
        opening.representation === 'SCHEMA_DOOR' &&
        opening.geometry !== undefined,
    )
    .map((opening) => ({
      ...opening.geometry!,
      architecturalCode: opening.architecturalCode,
      id: opening.id,
      notes: opening.notes,
    }));

const GOLDEN_WINDOW_DEFINITIONS: readonly GoldenWindowVentDefinition[] =
  goldenWindowInventory
    .filter(
      (opening) =>
        opening.status === 'IMPLEMENTED' && opening.geometry !== undefined,
    )
    .map((opening) => ({
      ...opening.geometry!,
      architecturalCode: opening.architecturalCode,
      id: opening.id,
      kind: 'window',
      notes: opening.notes,
    }));

const GOLDEN_VENT_DEFINITIONS: readonly GoldenWindowVentDefinition[] =
  goldenVentInventory
    .filter(
      (opening) =>
        opening.status === 'IMPLEMENTED' && opening.geometry !== undefined,
    )
    .map((opening) => ({
      ...opening.geometry!,
      architecturalCode: opening.architecturalCode,
      id: opening.id,
      kind: 'vent',
      notes: opening.notes,
    }));

interface GoldenLocatedOpeningDefinition {
  readonly id: string;
  readonly openingStart: number;
  readonly orientation: WallOrientation;
  readonly wallCoordinate: number;
  readonly width: number;
}

function findOpeningWall(
  walls: readonly Wall[],
  definition: GoldenLocatedOpeningDefinition,
): Wall {
  const openingEnd = definition.openingStart + definition.width;
  const candidates = walls.filter((wall) => {
    if (definition.orientation === 'horizontal') {
      return (
        wall.start[1] === definition.wallCoordinate &&
        wall.end[1] === definition.wallCoordinate &&
        wall.start[0] <= definition.openingStart &&
        wall.end[0] >= openingEnd
      );
    }

    return (
      wall.start[0] === definition.wallCoordinate &&
      wall.end[0] === definition.wallCoordinate &&
      wall.start[1] <= definition.openingStart &&
      wall.end[1] >= openingEnd
    );
  });

  if (candidates.length !== 1) {
    const nearbyWallIds = walls
      .filter((wall) =>
        definition.orientation === 'horizontal'
          ? Math.abs(wall.start[1] - definition.wallCoordinate) <=
            GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM
          : Math.abs(wall.start[0] - definition.wallCoordinate) <=
            GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM,
      )
      .map((wall) => wall.id)
      .join(', ');
    throw new RangeError(
      `Golden structural opening "${definition.id}" must resolve to exactly one wall; nearby canonical walls: ${nearbyWallIds || 'none'}.`,
    );
  }

  return candidates[0];
}

function createGoldenDoors(walls: readonly Wall[]): FloorPlan['doors'] {
  return GOLDEN_DOOR_DEFINITIONS.map((definition) => {
    const wall = findOpeningWall(walls, definition);
    const wallStart =
      definition.orientation === 'horizontal' ? wall.start[0] : wall.start[1];

    return {
      id: definition.id,
      code: definition.architecturalCode,
      wallId: wall.id,
      offset: definition.openingStart - wallStart,
      width: definition.width,
      height: definition.height,
      sillHeight: 0,
    };
  });
}

function createGoldenWindowVents(
  walls: readonly Wall[],
  definitions: readonly GoldenWindowVentDefinition[],
): FloorPlan['windows'] {
  return definitions.map((definition) => {
    const wall = findOpeningWall(walls, definition);
    const wallStart =
      definition.orientation === 'horizontal' ? wall.start[0] : wall.start[1];

    return {
      id: definition.id,
      code: definition.architecturalCode,
      wallId: wall.id,
      offset: definition.openingStart - wallStart,
      width: definition.width,
      height: definition.height,
      sillHeight: definition.sillHeight,
    };
  });
}

export function createGoldenApartmentFixture(): FloorPlan {
  const walls = createGoldenWalls();

  return {
    version: '1.0',
    units: 'mm',
    building: {
      name: 'Vue 3735 Golden Apartment',
      defaultCeilingHeight: GOLDEN_WALL_HEIGHT_MM,
    },
    source: {
      kind: 'pdf',
      filename: 'vue_exact_measurements.pdf',
      pageIndex: 0,
      scaleStatus: 'confirmed',
      scaleEvidence:
        'Explicit millimetre room dimensions in the authoritative AutoCAD PDF; global placement contains documented derived and estimated coordinates.',
    },
    walls,
    rooms: [
      ...GOLDEN_DIMENSIONED_ROOMS.map(roomFromRectangle),
      ...GOLDEN_CIRCULATION_SPACES.map((space) => ({
        id: space.id,
        name: space.name,
        polygon: space.polygon,
        floorElevation: 0,
      })),
    ],
    doors: createGoldenDoors(walls),
    wallOpenings: [],
    windows: createGoldenWindowVents(walls, GOLDEN_WINDOW_DEFINITIONS),
    vents: createGoldenWindowVents(walls, GOLDEN_VENT_DEFINITIONS),
    diagnostics: [
      {
        severity: 'warning',
        code: 'MANUAL_RECONSTRUCTION_ESTIMATES',
        message:
          'Global placement, wall thickness, ceiling height, and opening dimensions include documented estimates; see GOLDEN_PLAN_SPEC.md.',
        entityId: null,
      },
      {
        severity: 'info',
        code: 'OPENING_DIMENSIONS_ESTIMATED',
        message:
          'Window and vent locations are PDF-backed, but offset, width, sill, and height use the documented deterministic Phase 3A estimated schedules.',
        entityId: null,
      },
      {
        severity: 'info',
        code: 'UNMODELED_COMMON_LOBBY_WINDOW',
        message:
          'The visible common-lobby W7 has no canonical apartment wall and remains unsupported rather than being attached to invented geometry.',
        entityId: 'window_common_lobby_w7',
      },
      {
        severity: 'warning',
        code: 'AMBIGUOUS_DRESS_3_ACCESS',
        message:
          'The PDF does not resolve a distinct opening into Dress (Bed 3); no unsupported route is modeled.',
        entityId: 'room_dress_bed_3',
      },
      {
        severity: 'info',
        code: 'NON_AUTHORITATIVE_ENVIRONMENT_GROUND',
        message:
          'One finite continuous developer ground box supports the complete exterior world and continues beneath the apartment, but it is not PDF-derived architecture or reconstructed common/service lobby geometry.',
        entityId: null,
      },
    ],
  };
}

export const goldenApartment = createGoldenApartmentFixture();

/**
 * Spawned in the dimensioned Drawing/Foyer rectangle, facing west through the
 * documented D1 circulation opening. Nearest polygon boundary clearance is 990 mm.
 */
export const goldenPlayerSpawns = [
  {
    id: 'drawing_foyer',
    label: 'Drawing / Foyer',
    roomId: 'room_drawing',
    point: [11800, 4500],
    headingRadians: Math.PI / 2,
  },
  {
    id: 'living',
    label: 'Living',
    roomId: 'room_living',
    point: [7000, 7000],
    headingRadians: Math.PI,
  },
  {
    id: 'dining',
    label: 'Dining',
    roomId: 'room_dining',
    point: [7500, 13000],
    headingRadians: 0,
  },
  {
    id: 'master_bedroom',
    label: 'Master Bedroom',
    roomId: 'room_master_bed',
    point: [2670, 14750],
    headingRadians: -Math.PI / 2,
  },
  {
    id: 'bedroom_1',
    label: 'Bed Room 1',
    roomId: 'room_bed_1',
    point: [2135, 1742.5],
    headingRadians: Math.PI,
  },
  {
    id: 'bedroom_2',
    label: 'Bed Room 2',
    roomId: 'room_bed_2',
    point: [2135, 7135],
    headingRadians: 0,
  },
  {
    id: 'bedroom_3',
    label: 'Bed Room 3',
    roomId: 'room_bed_3',
    point: [7842.5, 1980],
    headingRadians: Math.PI,
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    roomId: 'room_kitchen',
    point: [11670, 15060],
    headingRadians: 0,
  },
  {
    id: 'study',
    label: 'Study',
    roomId: 'room_study',
    point: [11670, 10315],
    headingRadians: Math.PI / 2,
  },
  {
    id: 'maid_room',
    label: 'Maid Room',
    roomId: 'room_maid',
    point: [12485, 6765],
    headingRadians: -Math.PI / 2,
  },
] as const satisfies readonly PlayerSpawnCatalogEntry[];

/** Backward-compatible default: the first deterministic catalog entry. */
export const goldenPlayerSpawn = goldenPlayerSpawns[0];

function createGoldenStructuralOpeningEvidence(): readonly GoldenStructuralOpeningEvidence[] {
  const doorEvidence = goldenOpeningInventory
    .filter(
      (opening) =>
        opening.status === 'IMPLEMENTED' &&
        opening.representation === 'SCHEMA_DOOR',
    )
    .map((inventory) => {
      const opening = goldenApartment.doors.find(
        (candidate) => candidate.id === inventory.id,
      )!;
      return {
        associatedSpaceIds: [
          inventory.sourceSpaceId,
          inventory.destinationSpaceId,
        ],
        architecturalCode: inventory.architecturalCode,
        existenceConfidence: inventory.existenceConfidence,
        height: opening.height,
        heightConfidence: inventory.heightConfidence,
        id: opening.id,
        kind: 'door' as const,
        notes: inventory.notes,
        offset: opening.offset,
        offsetConfidence: inventory.offsetConfidence,
        parentWallId: opening.wallId,
        sillConfidence: 'EXACT' as const,
        sillHeight: opening.sillHeight,
        width: opening.width,
        widthConfidence: inventory.widthConfidence,
      };
    });

  const windowVentEvidence = goldenWindowVentInventory
    .filter((inventory) => inventory.status === 'IMPLEMENTED')
    .map((inventory) => {
      const collection = inventory.kind === 'window'
        ? goldenApartment.windows
        : goldenApartment.vents;
      const opening = collection.find((candidate) => candidate.id === inventory.id)!;
      return {
        associatedSpaceIds: inventory.associatedSpaceIds,
        architecturalCode: inventory.architecturalCode,
        existenceConfidence: inventory.existenceConfidence,
        height: opening.height,
        heightConfidence: inventory.heightConfidence,
        id: opening.id,
        kind: inventory.kind,
        notes: inventory.notes,
        offset: opening.offset,
        offsetConfidence: inventory.offsetConfidence,
        parentWallId: opening.wallId,
        sillConfidence: inventory.sillConfidence,
        sillHeight: opening.sillHeight,
        width: opening.width,
        widthConfidence: inventory.widthConfidence,
      };
    });

  return [...doorEvidence, ...windowVentEvidence].sort((first, second) =>
    first.id.localeCompare(second.id),
  );
}

export const goldenApartmentEvidence: GoldenApartmentEvidence = {
  sourceFilename: 'vue_exact_measurements(1).pdf',
  sourceRepositoryPath: 'docs/references/vue_exact_measurements.pdf',
  coordinateOrigin:
    'Plan (0, 0) is the north-west interior corner of BED ROOM-1; x increases right and y increases down the PDF.',
  assumptions: [
    'Room width and depth values are exact transcriptions of printed millimetre dimensions.',
    'Room global placements are derived from shared alignments where dimension chains are clear and estimated otherwise.',
    'External walls use an estimated 250 mm thickness; internal walls use an estimated 150 mm thickness.',
    'Wall and ceiling height is estimated at 3000 mm because the PDF contains no vertical schedule; four confirmed exposed balcony/sit-out/utility perimeter walls use a 150 mm Phase 3B estimated curb beneath safety railings.',
    'Opening offsets, widths, and heights are estimated from visible symbols because no opening schedule is supplied.',
    'Window schedule estimates are W1 1600 x 1200 mm at 900 mm sill, W4 900 x 1000 mm at 1100 mm sill, W6 600 x 900 mm at 1200 mm sill, and KW 1200 x 900 mm at 1200 mm sill.',
    'V and V1 structural vents use an estimated 450 x 450 mm aperture at 2100 mm sill; no grille, fan, duct, or equipment is represented.',
    'Sliding codes remain estimated rectangular traversal openings; Phase 3B derives non-structural, partially open visual panels from their accepted transforms.',
    'Phase 3B window frames, glazing, vent grilles, static door leaves, sliding panels, curb heights, and safety railing schedules are visual/safety estimates rather than source measurements.',
    'Unlabelled circulation polygons are derived or estimated from visibly walkable PDF regions and never form a universal slab.',
    'Seven separate non-room support polygons close the audited Toilet 3/Bed 3 doorway, floor-to-wall seams, Drawing/Maid-side wall-face seams, and two confirmed interstitial slab cells without changing exact room dimensions.',
    'One finite continuous environment ground box covers the plan bounds plus a ten-metre margin and continues beneath the apartment at a 5 mm lower top surface; it is world support, not architectural evidence or reconstructed lobby geometry.',
    'Touching or overlapping candidate wall boxes are consolidated into one deterministic canonical structural centerline.',
    'Dress (Bed 3) access remains unresolved; main and service-lobby entries connect externally through non-authoritative developer ground without inventing an internal door.',
  ],
  circulationSpaces: GOLDEN_CIRCULATION_SPACES.map((space) => ({
    roomId: space.id,
    polygon: space.polygon,
    confidence: space.confidence,
    purpose: space.purpose,
    sourceReasoning: space.sourceReasoning,
  })),
  rooms: GOLDEN_DIMENSIONED_ROOMS.map((room) => ({
    roomId: room.id,
    architecturalLabel: room.name,
    width: room.width,
    depth: room.depth,
    dimensionConfidence: 'EXACT',
    placementConfidence: room.placementConfidence,
    notes:
      room.placementConfidence === 'EXACT'
        ? 'Defines the documented reconstruction origin.'
        : room.placementConfidence === 'DERIVED'
          ? 'Placed from exact dimensions plus visible shared-wall alignment.'
          : 'Placed deterministically from PDF topology where global dimension chains are incomplete.',
  })),
  walls: goldenApartment.walls.map((wall) => ({
    wallId: wall.id,
    confidence: 'ESTIMATED',
    notes:
      wall.height === GOLDEN_EXPOSED_EDGE_CURB_HEIGHT_MM
        ? 'Phase 3B estimated 150 mm curb on a PDF-supported exposed edge; its descriptor-driven railing and safety collider are not claimed as measured architecture.'
        : wall.thickness === GOLDEN_EXTERNAL_WALL_THICKNESS_MM
        ? 'Estimated external-wall thickness; centerline is the audited canonical result from supported room/facade boundaries.'
        : 'Estimated internal-wall thickness; centerline is the audited canonical result from room-boundary candidates.',
  })),
  doors: GOLDEN_DOOR_DEFINITIONS.map((door) => ({
    doorId: door.id,
    architecturalCode: door.architecturalCode,
    offsetConfidence: 'ESTIMATED',
    widthConfidence: 'ESTIMATED',
    heightConfidence: 'ESTIMATED',
    notes: door.notes,
  })),
  structuralOpenings: createGoldenStructuralOpeningEvidence(),
};
