import type { FloorPlan } from '../domain/floorPlan';
import { ENVIRONMENT_GROUND_ID } from '../geometry/environmentGround';

export type GoldenOpeningStatus =
  | 'IMPLEMENTED'
  | 'MISSING'
  | 'AMBIGUOUS'
  | 'UNSUPPORTED';

export type GoldenOpeningRepresentation =
  | 'SCHEMA_DOOR'
  | 'OPEN_BOUNDARY'
  | 'NOT_REPRESENTED';

export type GoldenTopologyConfidence = 'EXACT' | 'DERIVED' | 'ESTIMATED';
export type GoldenWallOrientation = 'horizontal' | 'vertical';

export interface GoldenOpeningGeometry {
  readonly height: number;
  readonly openingStart: number;
  readonly orientation: GoldenWallOrientation;
  readonly wallCoordinate: number;
  readonly width: number;
}

export interface GoldenOpeningInventoryEntry {
  readonly architecturalCode: string;
  readonly destinationSpaceId: string;
  readonly existenceConfidence: GoldenTopologyConfidence;
  readonly geometry?: GoldenOpeningGeometry;
  readonly heightConfidence: GoldenTopologyConfidence;
  readonly id: string;
  readonly initialStatus: GoldenOpeningStatus;
  readonly notes: string;
  readonly offsetConfidence: GoldenTopologyConfidence;
  readonly parentWallCandidate: string;
  readonly representation: GoldenOpeningRepresentation;
  readonly sourceSpaceId: string;
  readonly status: GoldenOpeningStatus;
  readonly widthConfidence: GoldenTopologyConfidence;
}

const ESTIMATED_SCHEMA_OPENING = {
  existenceConfidence: 'EXACT',
  heightConfidence: 'ESTIMATED',
  offsetConfidence: 'ESTIMATED',
  representation: 'SCHEMA_DOOR',
  status: 'IMPLEMENTED',
  widthConfidence: 'ESTIMATED',
} as const;

export const goldenOpeningInventory: readonly GoldenOpeningInventoryEntry[] = [
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_foyer_to_living',
    architecturalCode: 'D1',
    sourceSpaceId: 'room_drawing',
    destinationSpaceId: 'room_living',
    parentWallCandidate: 'vertical centerline x=9615 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 9615,
      openingStart: 4300,
      width: 900,
      height: 2100,
    },
    notes: 'Main D1 between the PDF foyer/drawing zone and Living.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_bed_3_to_living',
    architecturalCode: 'D1',
    sourceSpaceId: 'room_bed_3',
    destinationSpaceId: 'room_living',
    parentWallCandidate: 'horizontal centerline y=4035 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 4035,
      openingStart: 7900,
      width: 900,
      height: 2100,
    },
    notes: 'D1 swing visible on the Bed Room 3 south wall.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_bed_1_to_passage',
    architecturalCode: 'D1',
    sourceSpaceId: 'room_bed_1',
    destinationSpaceId: 'room_passage_bedroom_west',
    parentWallCandidate: 'horizontal centerline y=3560 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 3560,
      openingStart: 3300,
      width: 800,
      height: 2100,
    },
    notes: 'D1 swing clearly visible at the Bed Room 1 passage approach.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_toilet_1_to_passage',
    architecturalCode: 'D2',
    sourceSpaceId: 'room_toilet_1',
    destinationSpaceId: 'room_passage_bedroom_west',
    parentWallCandidate: 'vertical centerline x=2815 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 2815,
      openingStart: 3850,
      width: 800,
      height: 2100,
    },
    notes: 'D2 swing clearly visible on the Toilet 1 east wall.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_bed_2_to_passage',
    architecturalCode: 'D1',
    sourceSpaceId: 'room_bed_2',
    destinationSpaceId: 'room_passage_bedroom_west',
    parentWallCandidate: 'horizontal centerline y=5385 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 5385,
      openingStart: 3350,
      width: 800,
      height: 2100,
    },
    notes: 'The PDF places this D1 on the Bed Room 2 north passage wall; the pre-correction fixture incorrectly cut the east wall.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'opening_passage_to_living',
    architecturalCode: 'OPEN',
    existenceConfidence: 'DERIVED',
    sourceSpaceId: 'room_passage_bedroom_west',
    destinationSpaceId: 'room_living',
    parentWallCandidate: 'vertical centerline x=4345 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 4345,
      openingStart: 4450,
      width: 850,
      height: 3000,
    },
    notes: 'Full-height deterministic approximation of the visibly continuous Living-side passage connection.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'opening_bed_2_to_dress',
    architecturalCode: 'OPEN',
    existenceConfidence: 'DERIVED',
    sourceSpaceId: 'room_bed_2',
    destinationSpaceId: 'room_dress_bed_2',
    parentWallCandidate: 'horizontal centerline y=8885 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 8885,
      openingStart: 3420,
      width: 800,
      height: 3000,
    },
    notes: 'Doorless bedroom-to-dress opening visible in the PDF; kept full-height in the structural approximation.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_dress_bed_2_to_toilet_2',
    architecturalCode: 'D2',
    sourceSpaceId: 'room_dress_bed_2',
    destinationSpaceId: 'room_toilet_2',
    parentWallCandidate: 'vertical centerline x=2815 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 2815,
      openingStart: 9100,
      width: 800,
      height: 2100,
    },
    notes: 'D2 preserves the PDF chain Bed Room 2 -> Dress -> Toilet 2.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_toilet_3_to_bed_3',
    architecturalCode: 'D2',
    sourceSpaceId: 'room_bed_3',
    destinationSpaceId: 'room_toilet_3',
    parentWallCandidate: 'canonical vertical centerline x=6045 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 6045,
      openingStart: 900,
      width: 800,
      height: 2100,
    },
    notes: 'D2 swing clearly visible between Bed Room 3 and Toilet 3.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_study_to_living',
    architecturalCode: 'D1',
    sourceSpaceId: 'room_living',
    destinationSpaceId: 'room_study',
    parentWallCandidate: 'vertical centerline x=9615 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 9615,
      openingStart: 9650,
      width: 900,
      height: 2100,
    },
    notes: 'D1 swing clearly visible on the Study west wall.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'opening_living_to_powder_passage',
    architecturalCode: 'OPEN',
    existenceConfidence: 'DERIVED',
    sourceSpaceId: 'room_living',
    destinationSpaceId: 'room_passage_powder',
    parentWallCandidate: 'vertical centerline x=9615 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 9615,
      openingStart: 5600,
      width: 800,
      height: 3000,
    },
    notes: 'Full-height structural opening into the visibly supported Powder approach.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_powder_to_passage',
    architecturalCode: 'D2',
    sourceSpaceId: 'room_passage_powder',
    destinationSpaceId: 'room_powder',
    parentWallCandidate: 'horizontal centerline y=6845 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 6845,
      openingStart: 9800,
      width: 800,
      height: 2100,
    },
    notes: 'D2 swing clearly visible at the Powder Room approach.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'opening_living_to_dining',
    architecturalCode: 'OPEN',
    existenceConfidence: 'DERIVED',
    sourceSpaceId: 'room_living',
    destinationSpaceId: 'room_dining',
    parentWallCandidate: 'none; documented open boundary',
    initialStatus: 'IMPLEMENTED',
    representation: 'OPEN_BOUNDARY',
    notes: 'The PDF shows continuous open Living/Dining circulation.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_master_bed_to_dining',
    architecturalCode: 'D1',
    sourceSpaceId: 'room_dining',
    destinationSpaceId: 'room_master_bed',
    parentWallCandidate: 'vertical centerline x=5415 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 5415,
      openingStart: 13250,
      width: 900,
      height: 2100,
    },
    notes: 'D1 swing clearly visible between Dining and Master Bed Room.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'opening_master_bed_to_dress',
    architecturalCode: 'OPEN',
    existenceConfidence: 'DERIVED',
    sourceSpaceId: 'room_master_bed',
    destinationSpaceId: 'room_master_dress',
    parentWallCandidate: 'horizontal centerline y=12695 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 12695,
      openingStart: 4300,
      width: 900,
      height: 3000,
    },
    notes: 'Doorless Master Bedroom-to-Dress connection visible in the PDF.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_master_dress_to_toilet',
    architecturalCode: 'D2',
    sourceSpaceId: 'room_master_dress',
    destinationSpaceId: 'room_master_toilet',
    parentWallCandidate: 'vertical centerline x=2815 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 2815,
      openingStart: 11100,
      width: 800,
      height: 2100,
    },
    notes: 'D2 preserves the PDF chain Master Bedroom -> Master Dress -> Master Toilet.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'opening_dining_to_pooja',
    architecturalCode: 'OPEN',
    existenceConfidence: 'DERIVED',
    sourceSpaceId: 'room_dining',
    destinationSpaceId: 'room_pooja',
    parentWallCandidate: 'canonical vertical centerline x=9540 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 9540,
      openingStart: 11580,
      width: 1500,
      height: 3000,
    },
    notes: 'The Pooja west edge is visibly open to Dining; the full span removes the former double-face wall pair.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'opening_dining_to_kitchen',
    architecturalCode: 'OPEN',
    existenceConfidence: 'DERIVED',
    sourceSpaceId: 'room_dining',
    destinationSpaceId: 'room_kitchen',
    parentWallCandidate: 'vertical centerline x=9615 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 9615,
      openingStart: 14000,
      width: 1200,
      height: 3000,
    },
    notes: 'Full-height approximation of the visibly open Dining/Kitchen connection.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_store_to_kitchen',
    architecturalCode: 'D2',
    sourceSpaceId: 'room_kitchen',
    destinationSpaceId: 'room_store',
    parentWallCandidate: 'horizontal centerline y=13155 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 13155,
      openingStart: 12000,
      width: 800,
      height: 2100,
    },
    notes: 'D2 swing clearly visible between Store and Kitchen.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_maid_to_toilet',
    architecturalCode: 'D3',
    sourceSpaceId: 'room_maid',
    destinationSpaceId: 'room_maid_toilet',
    parentWallCandidate: 'horizontal centerline y=7905 mm',
    initialStatus: 'MISSING',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 7905,
      openingStart: 12200,
      width: 800,
      height: 2100,
    },
    notes: 'D3 swing clearly visible between M. Room and M. Toilet.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_bed_2_to_balcony',
    architecturalCode: 'SLD1',
    sourceSpaceId: 'room_bed_2',
    destinationSpaceId: 'room_balcony_west',
    parentWallCandidate: 'vertical centerline x=-75 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: -75,
      openingStart: 6300,
      width: 1600,
      height: 2400,
    },
    notes: 'SLD1 remains a traversable rectangular zero-sill approximation.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_dining_to_sitout',
    architecturalCode: 'SLD1',
    sourceSpaceId: 'room_dining',
    destinationSpaceId: 'room_master_sitout',
    parentWallCandidate: 'horizontal centerline y=15930 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 15930,
      openingStart: 6315,
      width: 2400,
      height: 2400,
    },
    notes: 'SLD1 remains a traversable rectangular zero-sill approximation.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_master_bed_to_balcony',
    architecturalCode: 'SLD2',
    sourceSpaceId: 'room_master_bed',
    destinationSpaceId: 'room_balcony_master',
    parentWallCandidate: 'horizontal centerline y=16805 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 16805,
      openingStart: 1470,
      width: 2400,
      height: 2400,
    },
    notes: 'SLD2 remains a traversable rectangular zero-sill approximation.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_kitchen_to_utility',
    architecturalCode: 'D2',
    sourceSpaceId: 'room_kitchen',
    destinationSpaceId: 'room_utility',
    parentWallCandidate: 'horizontal centerline y=16965 mm',
    initialStatus: 'IMPLEMENTED',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: 16965,
      openingStart: 11100,
      width: 900,
      height: 2100,
    },
    notes: 'D2 swing clearly visible between Kitchen and Utility.',
  },
  {
    id: 'opening_bed_3_to_dress_ambiguous',
    architecturalCode: 'UNREADABLE',
    sourceSpaceId: 'room_bed_3',
    destinationSpaceId: 'room_dress_bed_3',
    parentWallCandidate: 'canonical vertical centerline x=6045 mm',
    existenceConfidence: 'ESTIMATED',
    offsetConfidence: 'ESTIMATED',
    widthConfidence: 'ESTIMATED',
    heightConfidence: 'ESTIMATED',
    initialStatus: 'AMBIGUOUS',
    status: 'AMBIGUOUS',
    representation: 'NOT_REPRESENTED',
    notes: 'The PDF does not resolve a distinct traversable opening into the small Dress (Bed 3) space; no route is invented.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_main_entry_external',
    architecturalCode: 'MDG',
    sourceSpaceId: 'external_common_lobby',
    destinationSpaceId: 'room_drawing',
    parentWallCandidate: 'vertical centerline x=13775 mm',
    initialStatus: 'UNSUPPORTED',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 13775,
      openingStart: 4200,
      width: 1000,
      height: 2400,
    },
    notes: 'MDG is clearly visible on the Drawing/Foyer east wall. Offset, width, and height are deterministic estimates because the PDF has no door schedule; traversal continues onto non-authoritative environment ground, not reconstructed lobby geometry.',
  },
  {
    ...ESTIMATED_SCHEMA_OPENING,
    id: 'door_maid_service_entry_external',
    architecturalCode: 'D2',
    sourceSpaceId: 'external_service_lobby',
    destinationSpaceId: 'room_maid',
    parentWallCandidate: 'vertical centerline x=13725 mm',
    initialStatus: 'UNSUPPORTED',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 13725,
      openingStart: 5700,
      width: 800,
      height: 2100,
    },
    notes: 'The visible D2 enters M. Room from the external service side. Its zero offset, width, and height are deterministic estimates; developer traversal uses environment ground and D3 separately preserves M. Room to M. Toilet connectivity.',
  },
];

export const goldenConnectivityExclusions = {
  room_dress_bed_3:
    'No unambiguous supported opening is visible in the supplied PDF; the space remains represented for dimensional fidelity.',
  room_maid:
    'The PDF enters M. Room from an external service lobby; the door connects through non-authoritative developer ground, not an invented internal apartment route.',
  room_maid_toilet:
    'Reachable internally from M. Room through D3; apartment access to that service component remains external through the environment node.',
} as const;

/**
 * The PDF shows a deliberate 75 mm centerline jog around Pooja. These pairs
 * are source-supported architectural returns, not near-continuation defects.
 */
export const goldenValidArchitecturalWallPairKeys: ReadonlySet<string> =
  new Set([
    'wall_v_9540_11580_13080|wall_v_9615_0_11580',
    'wall_v_9540_11580_13080|wall_v_9615_13080_18610',
  ]);

export interface GoldenConnectivityReport {
  readonly adjacency: Readonly<Record<string, readonly string[]>>;
  readonly combinedAdjacency: Readonly<Record<string, readonly string[]>>;
  readonly environmentReachableSpaceIds: readonly string[];
  readonly externalEnvironmentAdjacency: Readonly<
    Record<string, readonly string[]>
  >;
  readonly externalEnvironmentEdges: readonly GoldenExternalConnectivityEdge[];
  readonly internalApartmentAdjacency: Readonly<
    Record<string, readonly string[]>
  >;
  readonly reachableSpaceIds: readonly string[];
  readonly requiredUnreachableSpaceIds: readonly string[];
  readonly unreachableSpaceIds: readonly string[];
}

export const GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID =
  ENVIRONMENT_GROUND_ID;

export interface GoldenExternalConnectivityEdge {
  readonly connectivity: 'EXTERNAL_ENVIRONMENT_CONNECTIVITY';
  readonly environmentNodeId: typeof GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID;
  readonly openingId: string;
  readonly roomId: string;
}

function sortedAdjacency(
  adjacency: ReadonlyMap<string, ReadonlySet<string>>,
): Readonly<Record<string, readonly string[]>> {
  return Object.fromEntries(
    [...adjacency.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([id, neighbours]) => [id, [...neighbours].sort()]),
  );
}

function reachableFrom(
  adjacency: ReadonlyMap<string, ReadonlySet<string>>,
  startId: string,
): ReadonlySet<string> {
  const reachable = new Set<string>();
  const queue = adjacency.has(startId) ? [startId] : [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (reachable.has(id)) {
      continue;
    }
    reachable.add(id);
    queue.push(
      ...[...(adjacency.get(id) ?? [])]
        .filter((candidate) => !reachable.has(candidate))
        .sort(),
    );
  }
  return reachable;
}

export function createGoldenConnectivityReport(
  floorPlan: FloorPlan,
  spawnRoomId: string,
): GoldenConnectivityReport {
  const roomIds = new Set(floorPlan.rooms.map((room) => room.id));
  const doorIds = new Set(floorPlan.doors.map((door) => door.id));
  const adjacency = new Map<string, Set<string>>(
    [...roomIds].map((roomId) => [roomId, new Set<string>()]),
  );
  const externalAdjacency = new Map<string, Set<string>>([
    [GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID, new Set<string>()],
  ]);
  const externalEdges: GoldenExternalConnectivityEdge[] = [];

  for (const opening of goldenOpeningInventory) {
    if (opening.status !== 'IMPLEMENTED') {
      continue;
    }
    if (
      opening.representation === 'SCHEMA_DOOR' &&
      !doorIds.has(opening.id)
    ) {
      continue;
    }
    const sourceIsRoom = roomIds.has(opening.sourceSpaceId);
    const destinationIsRoom = roomIds.has(opening.destinationSpaceId);
    if (sourceIsRoom !== destinationIsRoom) {
      const roomId = sourceIsRoom
        ? opening.sourceSpaceId
        : opening.destinationSpaceId;
      if (!externalAdjacency.has(roomId)) {
        externalAdjacency.set(roomId, new Set<string>());
      }
      externalAdjacency
        .get(GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID)!
        .add(roomId);
      externalAdjacency.get(roomId)!.add(
        GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
      );
      externalEdges.push({
        connectivity: 'EXTERNAL_ENVIRONMENT_CONNECTIVITY',
        environmentNodeId: GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
        openingId: opening.id,
        roomId,
      });
      continue;
    }
    if (!sourceIsRoom || !destinationIsRoom) {
      continue;
    }

    adjacency.get(opening.sourceSpaceId)!.add(opening.destinationSpaceId);
    adjacency.get(opening.destinationSpaceId)!.add(opening.sourceSpaceId);
  }

  const reachable = reachableFrom(adjacency, spawnRoomId);
  const combinedAdjacency = new Map<string, Set<string>>(
    [...adjacency.entries()].map(([id, neighbours]) => [
      id,
      new Set(neighbours),
    ]),
  );
  for (const [id, neighbours] of externalAdjacency) {
    if (!combinedAdjacency.has(id)) {
      combinedAdjacency.set(id, new Set<string>());
    }
    for (const neighbour of neighbours) {
      combinedAdjacency.get(id)!.add(neighbour);
    }
  }
  const environmentReachable = reachableFrom(combinedAdjacency, spawnRoomId);

  const unreachableSpaceIds = [...roomIds]
    .filter((roomId) => !reachable.has(roomId))
    .sort();
  const excludedIds = new Set(Object.keys(goldenConnectivityExclusions));

  return {
    adjacency: sortedAdjacency(adjacency),
    combinedAdjacency: sortedAdjacency(combinedAdjacency),
    environmentReachableSpaceIds: [...environmentReachable].sort(),
    externalEnvironmentAdjacency: sortedAdjacency(externalAdjacency),
    externalEnvironmentEdges: externalEdges.sort((first, second) =>
      first.openingId.localeCompare(second.openingId),
    ),
    internalApartmentAdjacency: sortedAdjacency(adjacency),
    reachableSpaceIds: [...reachable].sort(),
    requiredUnreachableSpaceIds: unreachableSpaceIds.filter(
      (roomId) => !excludedIds.has(roomId),
    ),
    unreachableSpaceIds,
  };
}
