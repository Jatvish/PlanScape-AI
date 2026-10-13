import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Point2D, Room } from '../domain/floorPlan';
import { sampleApartment } from '../fixtures/sampleApartment';
import { createRoomFloorColliderMesh } from '../geometry/physicsGeometry';
import { createRoomShape } from '../geometry/roomGeometry';
import { createCandidateInteriorFloorInfill } from '../geometry/candidateFloorInfill';
import { isRectangularRoom, roomInteriorPoint } from '../geometry/roomInteriorPoint';
import { isCeilingMountInsideRoom } from '../interiors/ceilingFootprint';
import { addCeilingFixture, getCeilingFeaturePlanPosition, resolveCeilingFixtureRoom } from '../interiors/ceilingEditing';
import { EMPTY_CEILING_STATE, type CeilingFeature } from '../interiors/ceilingTypes';
import { fitRoomOutline, isValidSavedRoomOutline, moveOutlineCorner, outlineBounds, roomOutlineError, sampleRoomCurve, snapOutlineCorner } from './reviewedRoomPolygons';
import { parseReconstructionWorkspaceState } from './reconstructionWorkspace';
import { createReconstructionReview } from './reconstructionPresentation';
import { parseReconstructionProposal, type ProposalRoom, type ReviewedRoomAddition } from './reconstructionTypes';
import { SpatialRoomPlacementEditor } from './SpatialRoomPlacementEditor';

const points: readonly Point2D[] = [[0, 0], [6000, 0], [6000, 2000], [2000, 2000], [2000, 6000], [0, 6000]];
const room: Room = { id: 'room', name: 'Synthetic L room', floorElevation: 0, polygon: points };
const addition: ReviewedRoomAddition = { id: 'outline', name: room.name, ...outlineBounds(points), polygonMm: points };
const proposal = parseReconstructionProposal({ version: '1.0', metadata: { proposalId: 'synthetic', generatedAt: '2026-10-06' }, rooms: [{ id: 'room' }], walls: [], openings: [], diagnostics: [] });

describe('reviewed room outlines', () => {
  it('accepts closed angled polygons and deterministic bounded curve samples', () => {
    const triangle: readonly Point2D[] = [[0,0],[3000,0],[1500,3000]];
    expect(roomOutlineError(triangle)).toBeNull();
    const samples=sampleRoomCurve([3000,0],[4500,1500],[3000,3000]);
    expect(samples.length).toBeGreaterThan(2);expect(samples.length).toBeLessThanOrEqual(16);
    expect(samples.at(-1)).toEqual([3000,3000]);
    expect(samples).toEqual(sampleRoomCurve([3000,0],[4500,1500],[3000,3000]));
    expect(roomOutlineError([[0,0],[3000,0],...samples,[0,3000]])).toBeNull();
    expect(roomOutlineError([[0,0],[3000,3000],[3000,0],[0,3000]])).not.toBeNull();
  });

  it('accepts both winding orders and identifies bounding dimensions', () => {
    expect(roomOutlineError(points)).toBeNull();
    expect(roomOutlineError([...points].reverse())).toBeNull();
    expect(outlineBounds(points)).toEqual({ xMm: 0, yMm: 0, widthMm: 6000, depthMm: 6000 });
  });

  it.each(([
    [...points, points[0]],
    [[0, 0], [40, 0], [40, 1000], [0, 1000]],
    [[0, 0], [500, 0], [1000, 0], [1000, 1000], [0, 1000]],
    [[-1, 0], [1000, 0], [1000, 1000], [-1, 1000]],
    [[0, 0], [NaN, 0], [1000, 1000], [0, 1000]],
    [[0, 0], [4000, 0], [4000, 4000], [1000, 4000], [1000, 1000], [5000, 1000], [5000, 5000], [0, 5000]],
  ] as Point2D[][]).map(points => ({ points })))('rejects unsupported or ambiguous geometry $points', ({ points }) => {
    expect(roomOutlineError(points)).not.toBeNull();
  });

  it('snaps drawing to turns and the first corner without inventing a closing edge', () => {
    expect(snapOutlineCorner({ x: 6030, y: 1980 }, points.slice(0, 2), 50)).toEqual([6000, 1980]);
    expect(snapOutlineCorner({ x: 20, y: 5990 }, points.slice(0, 5), 50)).toEqual([0, 6000]);
    expect(snapOutlineCorner({ x: 3, y: 4 }, points, 50)).toEqual([0, 0]);
  });

  it('dragging and resizing retain the concave shape and reject collapsed edges', () => {
    const next = fitRoomOutline(addition, { xMm: 1000, yMm: 500, widthMm: 3000, depthMm: 9000 });
    expect(next.polygonMm).toEqual([[1000, 500], [4000, 500], [4000, 3500], [2000, 3500], [2000, 9500], [1000, 9500]]);
    expect(points[0]).toEqual([0, 0]);
    expect(() => fitRoomOutline(addition, { ...addition, widthMm: 100 })).toThrow('50 mm');
  });

  it('coordinate edits move the adjoining edge and retain right angles', () => {
    const edited = moveOutlineCorner(points, 3, 0, 3000);
    expect(edited[3]).toEqual([3000, 2000]);
    expect(edited[4]).toEqual([3000, 6000]);
    expect(roomOutlineError(edited)).toBeNull();
  });

  it('save restoration guards bounds, malformed coordinates, foreign and duplicated targets', () => {
    const linked = { ...addition, sourceRoomCandidateId: 'room' };
    const review = createReconstructionReview(proposal, { acceptProposal: false, acceptWallEstimates: false, openingValues: {}, rejectedCandidateIds: new Set(), roomAdditions: [linked] }, '2026-10-06');
    const workspace = { proposal, review };
    expect(parseReconstructionWorkspaceState(JSON.parse(JSON.stringify(workspace)))?.review.roomAdditions[0]).toEqual(linked);
    expect(parseReconstructionWorkspaceState({ proposal, review: { ...review, roomAdditions: [linked, { ...linked, id: 'duplicate' }] } })).toBeNull();
    expect(isValidSavedRoomOutline({ ...linked, widthMm: 5000 }, new Set(['room']))).toBe(false);
    expect(isValidSavedRoomOutline({ ...linked, sourceRoomCandidateId: 'foreign' }, new Set(['room']))).toBe(false);
    expect(isValidSavedRoomOutline({ ...linked, polygonMm: [[0, '0']] }, new Set(['room']))).toBe(false);
    expect(isValidSavedRoomOutline({ ...addition, polygonMm: undefined }, new Set())).toBe(true);
  });

  it('visual floors and physics triangulate the same concave area, leaving the notch empty', () => {
    expect(createRoomShape(room, 'floor').getPoints()).toContainEqual(expect.objectContaining({ x: 2, y: -2 }));
    const collider = createRoomFloorColliderMesh(room);
    let area = 0;
    for (let i = 0; i < collider.indices.length; i += 3) {
      const [a, b, c] = collider.indices.slice(i, i + 3).map(index => [collider.vertices[index * 3], collider.vertices[index * 3 + 2]]);
      area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      const centroid: Point2D = [(a[0] + b[0] + c[0]) * 1000 / 3, (a[1] + b[1] + c[1]) * 1000 / 3];
      expect(centroid[0] > 2000 && centroid[1] > 2000).toBe(false);
    }
    expect(area).toBe(20);
    expect(createCandidateInteriorFloorInfill({ ...sampleApartment, rooms: [room], walls: [] })).toEqual([]);
  });

  it('keeps centred labels/fixtures inside the outline and guards rectangular false ceilings', () => {
    const point = roomInteriorPoint(room);
    expect(isCeilingMountInsideRoom(point, room)).toBe(true);
    expect(isRectangularRoom(room)).toBe(false);
    expect(isRectangularRoom(sampleApartment.rooms[0])).toBe(true);
    const feature: CeilingFeature = { id: 'lamp', roomId: room.id, featureId: 'alabaster-linear', dropMm: 300 };
    expect(getCeilingFeaturePlanPosition(feature, room)).toEqual(point);
    expect(() => resolveCeilingFixtureRoom([room], [4000, 4000])).toThrow();
    expect(() => addCeilingFixture(EMPTY_CEILING_STATE, room, 'atelier-cove', 180, point)).toThrow('rectangular');
  });

  it('retains interior labels for existing canonical angled rooms', () => {
    const triangle: Room = { ...room, polygon: [[0, 0], [3000, 0], [3000, 3000]] };
    expect(roomInteriorPoint(triangle)).toEqual([2000, 1000]);
    expect(isCeilingMountInsideRoom(roomInteriorPoint(triangle), triangle)).toBe(true);
  });

  it('exposes shape drawing and exact corner controls beside the existing workflow', () => {
    const html = renderToStaticMarkup(createElement(SpatialRoomPlacementEditor, {
      rooms: [], placements: {}, roomAdditions: [addition], openingEvidence: [], openingSuggestions: [], openingAdditions: [], openingPlacement: null, sourcePages: [], rejectedIds: new Set<string>(), reviewedFloorPlan: null, preparingWalls: false,
      onToggleRejected: vi.fn(), onOpeningsChange: vi.fn(), onBeginOpeningPlacement: vi.fn(), onPrepareWalls: vi.fn(), onOpeningPlacementCancel: vi.fn(), onOpeningPlacementComplete: vi.fn(), onPlacementsChange: vi.fn(), onRoomAdditionsChange: vi.fn(),
    }));
    expect(html).toContain('Custom shape — straight or curved lines');
    expect(html).toContain('Edit 6 corner coordinates');
    expect(html).toContain('Draw selected room rectangle');
    expect(html).toContain('6 corners · bounding size');
  });

  it('keeps calibration available when a source room is replaced by an outline', () => {
    const sourceRoom = {
      id: 'room', rawLabels: ['Living'], normalizedLabel: { value: 'living' },
      dimensions: { rawEvidence: [], sideAMm: { value: null }, sideBMm: { value: null }, selectedWidthMm: { value: null }, selectedDepthMm: { value: null } },
      placement: { xMm: { value: null }, yMm: { value: null }, rotationDegrees: { value: null } },
    } as unknown as ProposalRoom;
    const html = renderToStaticMarkup(createElement(SpatialRoomPlacementEditor, {
      rooms: [sourceRoom], placements: {}, roomAdditions: [{ ...addition, sourceRoomCandidateId: 'room' }], openingEvidence: [], openingSuggestions: [], openingAdditions: [], openingPlacement: null, sourcePages: [], rejectedIds: new Set<string>(), reviewedFloorPlan: null, preparingWalls: false,
      onToggleRejected: vi.fn(), onOpeningsChange: vi.fn(), onBeginOpeningPlacement: vi.fn(), onPrepareWalls: vi.fn(), onOpeningPlacementCancel: vi.fn(), onOpeningPlacementComplete: vi.fn(), onPlacementsChange: vi.fn(), onRoomAdditionsChange: vi.fn(),
    }));
    expect(html.match(/Calibration units.*?<select([^>]*)>/su)?.[1]).not.toContain('disabled');
    expect(html.match(/Dimension orientation.*?<select([^>]*)>/su)?.[1]).toContain('disabled');
    expect(html).not.toContain('Drawing aligned');
    expect(html).not.toContain('Align using selected room');
  });
});
