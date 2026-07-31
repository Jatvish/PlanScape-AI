import { describe, expect, it } from 'vitest';

import { goldenApartment, goldenApartmentEvidence } from '../fixtures/goldenApartment';
import { goldenTraversalSupports } from '../fixtures/goldenTraversalSupports';
import {
  createGoldenFloorToWallAudit,
  GOLDEN_FLOOR_TO_WALL_FLUSH_TOLERANCE_MM,
} from './goldenFloorToWallDiagnostics';

describe('Golden floor-edge-to-wall-face diagnostics', () => {
  it('reports the exact pre-correction Drawing/Foyer service-wall seam', () => {
    const openingOnlySupports = goldenTraversalSupports.filter(
      (support) => support.kind === 'floor-seam-connector',
    );
    const report = createGoldenFloorToWallAudit(
      goldenApartment,
      openingOnlySupports,
      goldenApartmentEvidence,
    );
    const diagnostic = report.relationships.find(
      ({ roomId, wallId }) =>
        roomId === 'room_drawing' &&
        wallId === 'wall_h_5595_9690_13650',
    );

    expect(GOLDEN_FLOOR_TO_WALL_FLUSH_TOLERANCE_MM).toBe(5);
    expect(diagnostic).toMatchObject({
      candidateWallFaceCoordinates: [5520, 5670],
      classification: 'FLOOR_TO_WALL_SEAM_DEFECT',
      floorEdgeCoordinate: 5490,
      floorEdgeOrientation: 'horizontal',
      longitudinalOverlapLength: 3960,
      preCorrectionSeparationMm: 30,
      remainingSeparationMm: 30,
      roomId: 'room_drawing',
      roomPlacementConfidence: 'DERIVED',
      selectedRoomFacingWallFace: 5520,
      uncoveredLongitudinalIntervals: [{ start: 11220, end: 13650 }],
      wallCenterlineCoordinate: 5595,
      wallId: 'wall_h_5595_9690_13650',
      wallSourceConfidence: 'ESTIMATED',
      wallThickness: 150,
    });
  });

  it('finds all seven pre-correction relationships from two wall consolidations', () => {
    const openingOnlySupports = goldenTraversalSupports.filter(
      (support) => support.kind === 'floor-seam-connector',
    );
    const defects = createGoldenFloorToWallAudit(
      goldenApartment,
      openingOnlySupports,
    ).relationships.filter(
      ({ classification }) => classification === 'FLOOR_TO_WALL_SEAM_DEFECT',
    );

    expect(defects).toHaveLength(7);
    expect([...new Set(defects.map(({ preCorrectionSeparationMm }) =>
      preCorrectionSeparationMm,
    ))].sort()).toEqual([25, 30]);
    expect([...new Set(defects.map(({ wallId }) => wallId))].sort()).toEqual([
      'wall_h_5595_9690_13650',
      'wall_v_6045_0_3960',
    ]);
  });

  it('audits every represented space deterministically with no remaining defect', () => {
    const first = createGoldenFloorToWallAudit(goldenApartment);
    const second = createGoldenFloorToWallAudit(goldenApartment);
    expect(first).toEqual(second);
    expect(first.auditedRoomIds).toEqual(
      goldenApartment.rooms.map((room) => room.id).sort(),
    );
    expect(
      first.relationships.filter(
        ({ classification }) =>
          classification === 'FLOOR_TO_WALL_SEAM_DEFECT',
      ),
    ).toEqual([]);
  });
});
