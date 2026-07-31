import { describe, expect, it } from 'vitest';

import { assertSupportedRoomPolygon } from '../geometry/roomGeometry';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import {
  createWallDiagnosticReport,
  createStructuralWallAudit,
  GOLDEN_SUSPICIOUS_SHORT_WALL_MM,
} from '../geometry/wallDiagnostics';
import {
  createGoldenFloorCoverageReport,
  goldenTraversalWaypoints,
  roomPolygonCoversPoint,
} from '../validation/goldenFloorCoverage';
import {
  createGoldenApartmentFixture,
  goldenApartment,
  goldenApartmentEvidence,
} from './goldenApartment';
import {
  createGoldenConnectivityReport,
  GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
  goldenConnectivityExclusions,
  goldenOpeningInventory,
  goldenValidArchitecturalWallPairKeys,
} from './goldenTopology';

function expectAdjacent(
  adjacency: Readonly<Record<string, readonly string[]>>,
  first: string,
  second: string,
): void {
  expect(adjacency[first], first).toContain(second);
  expect(adjacency[second], second).toContain(first);
}

describe('Golden architectural topology correction', () => {
  it('covers the known Bed Room 1 / Bed Room 2 approach with real floor', () => {
    const passage = goldenApartment.rooms.find(
      (room) => room.id === 'room_passage_bedroom_west',
    );
    expect(passage).toBeDefined();
    expect(roomPolygonCoversPoint(passage!, [3500, 3900])).toBe(true);
    expect(roomPolygonCoversPoint(passage!, [3500, 5200])).toBe(true);
  });

  it('covers every Golden traversal waypoint deterministically', () => {
    const first = createGoldenFloorCoverageReport(goldenApartment);
    const second = createGoldenFloorCoverageReport(goldenApartment);
    expect(first).toEqual(second);
    expect(first).toHaveLength(goldenTraversalWaypoints.length);
    expect(first.every(({ coveringRoomIds }) => coveringRoomIds.length > 0)).toBe(
      true,
    );
  });

  it('keeps circulation polygons valid, classified, and deterministic', () => {
    const circulationIds = goldenApartmentEvidence.circulationSpaces.map(
      (space) => space.roomId,
    );
    expect(circulationIds).toEqual([
      'room_passage_bedroom_west',
      'room_passage_powder',
    ]);

    for (const evidence of goldenApartmentEvidence.circulationSpaces) {
      const room = goldenApartment.rooms.find(
        (candidate) => candidate.id === evidence.roomId,
      );
      expect(room).toBeDefined();
      expect(room!.polygon).toEqual(evidence.polygon);
      expect(['DERIVED', 'ESTIMATED']).toContain(evidence.confidence);
      expect(() => assertSupportedRoomPolygon(room!)).not.toThrow();
    }

    expect(createGoldenApartmentFixture()).toEqual(
      createGoldenApartmentFixture(),
    );
  });

  it('has no duplicate, reversed duplicate, or wall-face-double encoding', () => {
    const report = createWallDiagnosticReport(goldenApartment.walls);
    expect(
      report.pairs.filter(({ classification }) =>
        [
          'DUPLICATE',
          'NEAR_DUPLICATE',
          'POSSIBLE_WALL_FACE_DOUBLE_ENCODING',
        ].includes(classification),
      ),
    ).toEqual([]);
  });

  it('has no unintended tiny wall slivers and deterministic diagnostics', () => {
    const first = createWallDiagnosticReport(goldenApartment.walls);
    const second = createWallDiagnosticReport(goldenApartment.walls);
    expect(first).toEqual(second);
    expect(first.shortWalls).toEqual([]);
    expect(
      goldenApartment.walls.every(
        (wall) =>
          Math.hypot(
            wall.end[0] - wall.start[0],
            wall.end[1] - wall.start[1],
          ) >= GOLDEN_SUSPICIOUS_SHORT_WALL_MM,
      ),
    ).toBe(true);
    expect(
      first.junctions.filter(
        ({ classification }) => classification === 'LAYERED_JUNCTION_CLUSTER',
      ),
    ).toEqual([]);
  });

  it('has no confirmed continuation fragments, box gaps, or tiny segmented solids', () => {
    const options = {
      sourceConfidenceByWallId: Object.fromEntries(
        goldenApartmentEvidence.walls.map((wall) => [
          wall.wallId,
          wall.confidence,
        ]),
      ),
      validArchitecturalPairKeys: goldenValidArchitecturalWallPairKeys,
    };
    const first = createStructuralWallAudit(goldenApartment, options);
    const second = createStructuralWallAudit(goldenApartment, options);

    expect(first).toEqual(second);
    expect(
      first.clusters.filter(
        ({ classification }) =>
          classification !== 'VALID_ARCHITECTURAL_STRUCTURE',
      ),
    ).toEqual([]);
    expect(first.endpointGaps).toEqual([]);
    expect(first.tinySolids).toEqual([]);
    expect(first.clusters.every(({ sourceConfidence }) =>
      sourceConfidence.every((confidence) => confidence === 'ESTIMATED'),
    )).toBe(true);
  });

  it('implements every supported inventory opening and only inventoried doors', () => {
    const doorIds = new Set(goldenApartment.doors.map((door) => door.id));
    const requiredSchemaDoors = goldenOpeningInventory.filter(
      (opening) =>
        opening.status === 'IMPLEMENTED' &&
        opening.representation === 'SCHEMA_DOOR',
    );
    expect(requiredSchemaDoors.every((opening) => doorIds.has(opening.id))).toBe(
      true,
    );

    const inventoriedSchemaDoorIds = new Set(
      goldenOpeningInventory
        .filter((opening) => opening.representation === 'SCHEMA_DOOR')
        .map((opening) => opening.id),
    );
    expect(
      goldenApartment.doors.every((door) =>
        inventoriedSchemaDoorIds.has(door.id),
      ),
    ).toBe(true);
  });

  it('retains the explicit ambiguous entry and no unsupported supported doors', () => {
    expect(
      goldenOpeningInventory.filter(
        (opening) => opening.status === 'AMBIGUOUS',
      ).map((opening) => opening.id),
    ).toEqual(['opening_bed_3_to_dress_ambiguous']);
    expect(
      goldenOpeningInventory.filter(
        (opening) => opening.status === 'UNSUPPORTED',
      ).map((opening) => opening.id),
    ).toEqual([]);
  });

  it('implements the main entrance and Maid service-entry topology', () => {
    expect(
      goldenOpeningInventory.find(
        (opening) => opening.id === 'door_main_entry_external',
      ),
    ).toMatchObject({
      status: 'IMPLEMENTED',
      representation: 'SCHEMA_DOOR',
      geometry: {
        orientation: 'vertical',
        wallCoordinate: 13775,
        openingStart: 4200,
        width: 1000,
        height: 2400,
      },
    });
    expect(
      goldenOpeningInventory.find(
        (opening) => opening.id === 'door_maid_service_entry_external',
      ),
    ).toMatchObject({
      status: 'IMPLEMENTED',
      representation: 'SCHEMA_DOOR',
      geometry: {
        orientation: 'vertical',
        wallCoordinate: 13725,
        openingStart: 5700,
        width: 800,
        height: 2100,
      },
    });

    const serviceReport = createGoldenConnectivityReport(
      goldenApartment,
      'room_maid',
    );
    expectAdjacent(serviceReport.adjacency, 'room_maid', 'room_maid_toilet');
    expect(serviceReport.reachableSpaceIds).toEqual([
      'room_maid',
      'room_maid_toilet',
    ]);
  });

  it('distinguishes internal apartment and external environment connectivity', () => {
    const report = createGoldenConnectivityReport(
      goldenApartment,
      'room_drawing',
    );

    expect(report.externalEnvironmentEdges).toEqual([
      {
        connectivity: 'EXTERNAL_ENVIRONMENT_CONNECTIVITY',
        environmentNodeId: GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
        openingId: 'door_maid_service_entry_external',
        roomId: 'room_maid',
      },
      {
        connectivity: 'EXTERNAL_ENVIRONMENT_CONNECTIVITY',
        environmentNodeId: GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
        openingId: 'door_main_entry_external',
        roomId: 'room_drawing',
      },
    ]);
    expectAdjacent(
      report.externalEnvironmentAdjacency,
      GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
      'room_drawing',
    );
    expectAdjacent(
      report.externalEnvironmentAdjacency,
      GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
      'room_maid',
    );
    expectAdjacent(
      report.combinedAdjacency,
      'room_maid',
      'room_maid_toilet',
    );
    expect(report.environmentReachableSpaceIds).toContain(
      GOLDEN_ENVIRONMENT_CONNECTIVITY_NODE_ID,
    );
    expect(report.environmentReachableSpaceIds).toContain('room_maid');
    expect(report.environmentReachableSpaceIds).toContain('room_maid_toilet');
    expect(report.internalApartmentAdjacency.room_drawing).not.toContain(
      'room_maid',
    );
  });

  it('references canonical walls and segments every opening successfully', () => {
    const wallIds = new Set(goldenApartment.walls.map((wall) => wall.id));
    expect(
      goldenApartment.doors.every((door) => wallIds.has(door.wallId)),
    ).toBe(true);

    const layout = segmentFloorPlanWalls(goldenApartment);
    expect(layout.doorways).toHaveLength(goldenApartment.doors.length);
    expect(layout.openings).toHaveLength(
      goldenApartment.doors.length +
        goldenApartment.windows.length +
        goldenApartment.vents.length,
    );
    for (const solid of layout.solids) {
      expect(solid.dimensions.every(Number.isFinite)).toBe(true);
      expect(solid.dimensions.every((dimension) => dimension > 0)).toBe(true);
      expect(solid.position.every(Number.isFinite)).toBe(true);
    }
  });

  it('builds deterministic representative adjacency and suite chains', () => {
    const first = createGoldenConnectivityReport(
      goldenApartment,
      'room_drawing',
    );
    const second = createGoldenConnectivityReport(
      goldenApartment,
      'room_drawing',
    );
    expect(first).toEqual(second);

    expectAdjacent(first.adjacency, 'room_drawing', 'room_living');
    expectAdjacent(
      first.adjacency,
      'room_living',
      'room_passage_bedroom_west',
    );
    expectAdjacent(first.adjacency, 'room_living', 'room_dining');
    expectAdjacent(first.adjacency, 'room_dining', 'room_master_bed');
    expectAdjacent(first.adjacency, 'room_dining', 'room_kitchen');
    expectAdjacent(first.adjacency, 'room_living', 'room_study');
    expectAdjacent(first.adjacency, 'room_bed_2', 'room_balcony_west');
    expectAdjacent(first.adjacency, 'room_master_bed', 'room_balcony_master');
    expectAdjacent(first.adjacency, 'room_dining', 'room_master_sitout');
    expectAdjacent(first.adjacency, 'room_kitchen', 'room_utility');
    expectAdjacent(first.adjacency, 'room_bed_2', 'room_dress_bed_2');
    expectAdjacent(
      first.adjacency,
      'room_dress_bed_2',
      'room_toilet_2',
    );
    expectAdjacent(first.adjacency, 'room_master_bed', 'room_master_dress');
    expectAdjacent(
      first.adjacency,
      'room_master_dress',
      'room_master_toilet',
    );
  });

  it('reaches every required traversable space and documents exclusions', () => {
    const report = createGoldenConnectivityReport(
      goldenApartment,
      'room_drawing',
    );
    expect(report.requiredUnreachableSpaceIds).toEqual([]);
    expect(report.unreachableSpaceIds).toEqual(
      Object.keys(goldenConnectivityExclusions).sort(),
    );
  });
});
