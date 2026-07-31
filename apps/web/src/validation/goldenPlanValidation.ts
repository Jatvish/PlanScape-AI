import type { FloorPlan } from '../domain/floorPlan';
import type {
  GoldenApartmentEvidence,
  ReconstructionConfidence,
} from '../fixtures/goldenApartment';
import { PLAYER_MINIMUM_SPAWN_CLEARANCE_MM } from '../controls/playerConstants';
import { getRoomBounds } from '../geometry/planBounds';
import { validatePlayerSpawn, type PlayerSpawn } from '../geometry/playerSpawn';
import { assertSupportedRoomPolygon } from '../geometry/roomGeometry';
import { getWallTransform } from '../geometry/wallTransform';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import {
  createStructuralWallAudit,
  createWallDiagnosticReport,
} from '../geometry/wallDiagnostics';
import {
  createGoldenConnectivityReport,
  goldenOpeningInventory,
  goldenValidArchitecturalWallPairKeys,
} from '../fixtures/goldenTopology';
import { createGoldenFloorCoverageReport } from './goldenFloorCoverage';
import { createGoldenFloorGapDiagnostics } from './goldenFloorGapDiagnostics';
import { createGoldenFloorToWallAudit } from './goldenFloorToWallDiagnostics';
import { createGoldenTraversalCoverageAudit } from './goldenTraversalCoverageDiagnostics';
import {
  GOLDEN_FLOOR_VOID_CORRECTION_SUPPORT_IDS,
  goldenTraversalSupports,
} from '../fixtures/goldenTraversalSupports';
import { createEnvironmentGroundDescriptor } from '../geometry/environmentGround';
import { createGoldenUncoveredRegionAudit } from './goldenUncoveredRegionDiagnostics';
import {
  goldenVentInventory,
  goldenWindowInventory,
} from '../fixtures/goldenStructuralOpenings';

export interface GoldenPlanTopologyReport {
  readonly ambiguousOpenings: number;
  readonly derivedEvidenceEntries: number;
  readonly doors: number;
  readonly estimatedEvidenceEntries: number;
  readonly estimatedFloorSupportEvidenceEntries: number;
  readonly exactEvidenceEntries: number;
  readonly implementedOpenings: number;
  readonly implementedVents: number;
  readonly implementedWindows: number;
  readonly rooms: number;
  readonly unsupportedOpenings: number;
  readonly unreachableSpaces: number;
  readonly walls: number;
  readonly vents: number;
  readonly windows: number;
}

function assertUniqueIdentifiers(
  identifiers: readonly string[],
  entityName: string,
): void {
  if (new Set(identifiers).size !== identifiers.length) {
    throw new RangeError(`Golden plan ${entityName} identifiers must be unique.`);
  }
}

function assertFinitePositive(value: number, description: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${description} must be finite and positive.`);
  }
}

export function validateGoldenPlan(
  floorPlan: FloorPlan,
  spawn: PlayerSpawn,
  evidence: GoldenApartmentEvidence,
): void {
  assertUniqueIdentifiers(
    floorPlan.rooms.map((room) => room.id),
    'room',
  );
  assertUniqueIdentifiers(
    floorPlan.walls.map((wall) => wall.id),
    'wall',
  );
  assertUniqueIdentifiers(
    floorPlan.doors.map((door) => door.id),
    'door',
  );
  assertUniqueIdentifiers(
    floorPlan.windows.map((window) => window.id),
    'window',
  );
  assertUniqueIdentifiers(
    floorPlan.vents.map((vent) => vent.id),
    'vent',
  );
  assertUniqueIdentifiers(
    [...floorPlan.doors, ...floorPlan.windows, ...floorPlan.vents].map(
      (opening) => opening.id,
    ),
    'structural opening',
  );

  for (const room of floorPlan.rooms) {
    assertSupportedRoomPolygon(room);
    if (!Number.isFinite(room.floorElevation)) {
      throw new TypeError(`Room "${room.id}" floor elevation must be finite.`);
    }
  }

  for (const roomEvidence of evidence.rooms) {
    const room = floorPlan.rooms.find(
      (candidate) => candidate.id === roomEvidence.roomId,
    );
    if (!room) {
      throw new RangeError(
        `Golden evidence references missing room "${roomEvidence.roomId}".`,
      );
    }

    const bounds = getRoomBounds(room);
    const tolerance =
      roomEvidence.dimensionConfidence === 'EXACT' ? 0 : Number.EPSILON;
    if (
      Math.abs(bounds.width - roomEvidence.width) > tolerance ||
      Math.abs(bounds.depth - roomEvidence.depth) > tolerance
    ) {
      throw new RangeError(
        `Room "${room.id}" does not match its documented dimensions.`,
      );
    }
  }

  for (const circulationEvidence of evidence.circulationSpaces) {
    const room = floorPlan.rooms.find(
      (candidate) => candidate.id === circulationEvidence.roomId,
    );
    if (!room) {
      throw new RangeError(
        `Golden circulation evidence references missing room "${circulationEvidence.roomId}".`,
      );
    }
    if (
      JSON.stringify(room.polygon) !==
      JSON.stringify(circulationEvidence.polygon)
    ) {
      throw new RangeError(
        `Golden circulation room "${room.id}" does not match its evidence polygon.`,
      );
    }
  }

  for (const wall of floorPlan.walls) {
    assertFinitePositive(wall.thickness, `Wall "${wall.id}" thickness`);
    assertFinitePositive(wall.height, `Wall "${wall.id}" height`);
    getWallTransform(wall);
  }

  const wallIds = new Set(floorPlan.walls.map((wall) => wall.id));
  for (const opening of [
    ...floorPlan.doors,
    ...floorPlan.windows,
    ...floorPlan.vents,
  ]) {
    if (!wallIds.has(opening.wallId)) {
      throw new RangeError(
        `Structural opening "${opening.id}" references missing wall "${opening.wallId}".`,
      );
    }
  }


  const doorIds = new Set(floorPlan.doors.map((door) => door.id));
  const inventoriedDoorIds = new Set(
    goldenOpeningInventory
      .filter((opening) => opening.representation === 'SCHEMA_DOOR')
      .map((opening) => opening.id),
  );
  for (const opening of goldenOpeningInventory) {
    if (
      opening.status === 'IMPLEMENTED' &&
      opening.representation === 'SCHEMA_DOOR' &&
      !doorIds.has(opening.id)
    ) {
      throw new RangeError(
        `Implemented Golden opening "${opening.id}" is missing from the normalized doors.`,
      );
    }
  }
  for (const door of floorPlan.doors) {
    if (!inventoriedDoorIds.has(door.id)) {
      throw new RangeError(
        `Golden door "${door.id}" is missing from the opening inventory.`,
      );
    }
  }

  const assertInventoryMatchesFixture = (
    inventory: typeof goldenWindowInventory,
    fixtureOpenings: FloorPlan['windows'],
    kind: 'vent' | 'window',
  ): void => {
    const implementedIds = new Set(
      inventory
        .filter((opening) => opening.status === 'IMPLEMENTED')
        .map((opening) => opening.id),
    );
    for (const openingId of implementedIds) {
      if (!fixtureOpenings.some((opening) => opening.id === openingId)) {
        throw new RangeError(
          `Implemented Golden ${kind} "${openingId}" is missing from the normalized fixture.`,
        );
      }
    }
    for (const opening of fixtureOpenings) {
      if (!implementedIds.has(opening.id)) {
        throw new RangeError(
          `Golden ${kind} "${opening.id}" is missing from the implemented inventory.`,
        );
      }
    }
  };
  assertInventoryMatchesFixture(
    goldenWindowInventory,
    floorPlan.windows,
    'window',
  );
  assertInventoryMatchesFixture(
    goldenVentInventory,
    floorPlan.vents,
    'vent',
  );

  const normalizedStructuralOpenings = [
    ...floorPlan.doors,
    ...floorPlan.windows,
    ...floorPlan.vents,
  ];
  assertUniqueIdentifiers(
    evidence.structuralOpenings.map((opening) => opening.id),
    'structural opening evidence',
  );
  for (const opening of normalizedStructuralOpenings) {
    const openingEvidence = evidence.structuralOpenings.find(
      (candidate) => candidate.id === opening.id,
    );
    if (!openingEvidence) {
      throw new RangeError(
        `Golden structural opening "${opening.id}" is missing evidence.`,
      );
    }
    if (
      openingEvidence.parentWallId !== opening.wallId ||
      openingEvidence.offset !== opening.offset ||
      openingEvidence.width !== opening.width ||
      openingEvidence.sillHeight !== opening.sillHeight ||
      openingEvidence.height !== opening.height
    ) {
      throw new RangeError(
        `Golden structural opening "${opening.id}" does not match its evidence geometry.`,
      );
    }
  }
  if (evidence.structuralOpenings.length !== normalizedStructuralOpenings.length) {
    throw new RangeError(
      'Golden structural opening evidence contains an unnormalized entry.',
    );
  }

  const layout = segmentFloorPlanWalls(floorPlan);
  for (const solid of layout.solids) {
    for (const dimension of solid.dimensions) {
      assertFinitePositive(dimension, `Wall solid "${solid.id}" dimension`);
    }
    for (const coordinate of solid.position) {
      if (!Number.isFinite(coordinate)) {
        throw new TypeError(`Wall solid "${solid.id}" position must be finite.`);
      }
    }
    if (!Number.isFinite(solid.rotationY)) {
      throw new TypeError(`Wall solid "${solid.id}" rotation must be finite.`);
    }
  }


  const floorCoverage = createGoldenFloorCoverageReport(floorPlan);
  const uncoveredWaypoint = floorCoverage.find(
    ({ coveringRoomIds }) => coveringRoomIds.length === 0,
  );
  if (uncoveredWaypoint) {
    throw new RangeError(
      `Golden traversal waypoint "${uncoveredWaypoint.waypointId}" has no walkable floor coverage.`,
    );
  }

  const floorGapDiagnostics = createGoldenFloorGapDiagnostics(floorPlan);
  const suspectedFloorSeam = floorGapDiagnostics.find(
    ({ classification }) => classification === 'SUSPECTED_FLOOR_SEAM',
  );
  if (suspectedFloorSeam) {
    throw new RangeError(
      `Golden spaces "${suspectedFloorSeam.involvedSpaceIds.join('" and "')}" retain a ${suspectedFloorSeam.uncoveredAfterThresholdMm} mm floor seam.`,
    );
  }

  const floorToWallAudit = createGoldenFloorToWallAudit(floorPlan);
  const floorToWallDefect = floorToWallAudit.relationships.find(
    ({ classification }) => classification === 'FLOOR_TO_WALL_SEAM_DEFECT',
  );
  if (floorToWallDefect) {
    throw new RangeError(
      `Golden room "${floorToWallDefect.roomId}" retains a ${floorToWallDefect.remainingSeparationMm} mm seam to wall "${floorToWallDefect.wallId}".`,
    );
  }

  const traversalCoverage = createGoldenTraversalCoverageAudit(
    floorPlan,
    goldenTraversalSupports,
    createEnvironmentGroundDescriptor(floorPlan),
  );
  const traversalDefect = traversalCoverage.find(
    ({ classification }) =>
      classification === 'FLOOR_COVERAGE_DEFECT' ||
      classification === 'UNSUPPORTED',
  );
  if (traversalDefect) {
    throw new RangeError(
      `Golden opening "${traversalDefect.openingId}" retains ${traversalDefect.uncoveredExtentMm} mm of unsupported traversal floor.`,
    );
  }

  const uncoveredRegions = createGoldenUncoveredRegionAudit(
    floorPlan,
    goldenTraversalSupports,
  );
  const unexplainedRegion = uncoveredRegions.regions.find(({ classification }) =>
    [
      'AMBIGUOUS',
      'MISSING_CIRCULATION_FLOOR',
      'MISSING_INTERSTITIAL_FLOOR',
    ].includes(classification),
  );
  if (unexplainedRegion) {
    throw new RangeError(
      `Golden uncovered region "${unexplainedRegion.id}" retains classification ${unexplainedRegion.classification}.`,
    );
  }

  const wallDiagnostics = createWallDiagnosticReport(floorPlan.walls);
  const confirmedWallDefect = wallDiagnostics.pairs.find(({ classification }) =>
    [
      'DUPLICATE',
      'NEAR_DUPLICATE',
      'POSSIBLE_WALL_FACE_DOUBLE_ENCODING',
    ].includes(classification),
  );
  if (confirmedWallDefect) {
    throw new RangeError(
      `Golden walls "${confirmedWallDefect.wallIds.join('" and "')}" retain a confirmed canonicalization defect.`,
    );
  }
  if (wallDiagnostics.shortWalls.length > 0) {
    throw new RangeError(
      `Golden wall "${wallDiagnostics.shortWalls[0].wallId}" is an unintended short sliver.`,
    );
  }

  const structuralAudit = createStructuralWallAudit(floorPlan, {
    sourceConfidenceByWallId: Object.fromEntries(
      evidence.walls.map((wall) => [wall.wallId, wall.confidence]),
    ),
    validArchitecturalPairKeys: goldenValidArchitecturalWallPairKeys,
  });
  const structuralDefect = structuralAudit.clusters.find(
    ({ classification }) => classification !== 'VALID_ARCHITECTURAL_STRUCTURE',
  );
  if (structuralDefect) {
    throw new RangeError(
      `Golden walls "${structuralDefect.wallIds.join('" and "')}" retain a ${structuralDefect.classification} defect.`,
    );
  }
  if (structuralAudit.endpointGaps.length > 0) {
    throw new RangeError(
      `Golden wall junction "${structuralAudit.endpointGaps[0].sourceWallId}" retains a sub-tolerance box gap.`,
    );
  }
  if (structuralAudit.tinySolids.length > 0) {
    throw new RangeError(
      `Golden wall solid "${structuralAudit.tinySolids[0].solidId}" is an unintended tiny fragment.`,
    );
  }

  const connectivity = createGoldenConnectivityReport(floorPlan, spawn.roomId);
  if (connectivity.requiredUnreachableSpaceIds.length > 0) {
    throw new RangeError(
      `Golden required spaces are unreachable: ${connectivity.requiredUnreachableSpaceIds.join(', ')}.`,
    );
  }

  validatePlayerSpawn(
    floorPlan,
    spawn,
    PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
  );
}

function countConfidences(
  confidences: readonly ReconstructionConfidence[],
  confidence: ReconstructionConfidence,
): number {
  return confidences.filter((candidate) => candidate === confidence).length;
}

export function createGoldenPlanTopologyReport(
  floorPlan: FloorPlan,
  evidence: GoldenApartmentEvidence,
): GoldenPlanTopologyReport {
  const confidences: ReconstructionConfidence[] = [
    ...evidence.rooms.flatMap((room) => [
      room.dimensionConfidence,
      room.placementConfidence,
    ]),
    ...evidence.walls.map((wall) => wall.confidence),
    ...evidence.circulationSpaces.map((space) => space.confidence),
    ...evidence.doors.flatMap((door) => [
      door.offsetConfidence,
      door.widthConfidence,
      door.heightConfidence,
    ]),
    ...evidence.structuralOpenings
      .filter(({ kind }) => kind !== 'door')
      .flatMap((opening) => [
        opening.existenceConfidence,
        opening.offsetConfidence,
        opening.widthConfidence,
        opening.sillConfidence,
        opening.heightConfidence,
      ]),
    ...GOLDEN_FLOOR_VOID_CORRECTION_SUPPORT_IDS.map(() => 'ESTIMATED' as const),
  ];

  const connectivity = createGoldenConnectivityReport(
    floorPlan,
    'room_drawing',
  );

  return {
    rooms: floorPlan.rooms.length,
    walls: floorPlan.walls.length,
    doors: floorPlan.doors.length,
    windows: floorPlan.windows.length,
    vents: floorPlan.vents.length,
    implementedOpenings: goldenOpeningInventory.filter(
      (opening) => opening.status === 'IMPLEMENTED',
    ).length,
    ambiguousOpenings: goldenOpeningInventory.filter(
      (opening) => opening.status === 'AMBIGUOUS',
    ).length,
    unsupportedOpenings: goldenOpeningInventory.filter(
      (opening) => opening.status === 'UNSUPPORTED',
    ).length,
    implementedWindows: goldenWindowInventory.filter(
      (opening) => opening.status === 'IMPLEMENTED',
    ).length,
    implementedVents: goldenVentInventory.filter(
      (opening) => opening.status === 'IMPLEMENTED',
    ).length,
    unreachableSpaces: connectivity.unreachableSpaceIds.length,
    exactEvidenceEntries: countConfidences(confidences, 'EXACT'),
    derivedEvidenceEntries: countConfidences(confidences, 'DERIVED'),
    estimatedEvidenceEntries: countConfidences(confidences, 'ESTIMATED'),
    estimatedFloorSupportEvidenceEntries:
      GOLDEN_FLOOR_VOID_CORRECTION_SUPPORT_IDS.length,
  };
}
