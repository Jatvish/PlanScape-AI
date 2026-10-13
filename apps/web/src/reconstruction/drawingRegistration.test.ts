import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Wall } from '../domain/floorPlan';
import { sampleApartment } from '../fixtures/sampleApartment';
import { measuredOpeningMarker } from './blueprintOpeningReview';
import { alignDrawingPoint, checkDrawingScale, drawingRegistration, effectiveRoomPlacement, imagePointToPlan, outsideDrawing, planPointToImage } from './drawingRegistration';
import fixtures from './fixtures/drawing-registration.json';
import { openingFromWallSpan, snapPointToWalls } from './graphicalOpeningPlacement';
import type { RoomReviewPlacement } from './reconstructionPresentation';
import type { ProposalRoom } from './reconstructionTypes';
import { SpatialRoomPlacementEditor } from './SpatialRoomPlacementEditor';
import { calculateMillimetresPerPixel, parseArchitecturalLengthInput } from './spatialReview';

describe('drawing registration accuracy cases', () => {
  it.each(fixtures.cases)('$name: registers a source point and preserves its inverse', (fixture) => {
    const scale = calculateMillimetresPerPixel(fixture.calibration[0], fixture.calibration[1], fixture.image, parseArchitecturalLengthInput(fixture.known)!);
    const offset = alignDrawingPoint(fixture.corner, fixture.planCorner, fixture.image, scale!)!;
    const registration = drawingRegistration(fixture.image, scale, offset)!;
    const point = imagePointToPlan(fixture.point, registration);
    expect(point.x).toBeCloseTo(fixture.expected.x, 8);
    expect(point.y).toBeCloseTo(fixture.expected.y, 8);
    const inverse = planPointToImage(point, registration);
    expect(inverse.x).toBeCloseTo(fixture.point.x, 8);
    expect(inverse.y).toBeCloseTo(fixture.point.y, 8);
  });

  it('uses the same registration for aperture snapping and marker position on a diagonal wall', () => {
    const wall: Wall = { id: 'diagonal', start: [1000, 1000], end: [4000, 5000], thickness: 150, height: 3000 };
    const registration = drawingRegistration({ width: 1000, height: 1000 }, 10, { x: -2000, y: -1000 })!;
    const firstPlan = imagePointToPlan({ x: 0.42, y: 0.36 }, registration);
    const secondPlan = imagePointToPlan({ x: 0.48, y: 0.44 }, registration);
    const first = snapPointToWalls([firstPlan.x, firstPlan.y], [wall], 50)!;
    const second = snapPointToWalls([secondPlan.x, secondPlan.y], [wall], 50)!;
    const opening = openingFromWallSpan('opening', { kind: 'window', code: 'W1', bottomMm: 900, topMm: 2100 }, first, second)!;
    if ('classification' in opening) throw new Error('Expected an aperture');
    expect(opening.offsetMm).toBeCloseTo(2000);
    expect(opening.widthMm).toBeCloseTo(1000);
    const marker = measuredOpeningMarker(opening, { ...sampleApartment, walls: [wall] }, 10000, 10000, registration.offsetMm)!;
    expect(marker.x).toBeCloseTo(0.45);
    expect(marker.y).toBeCloseTo(0.4);
    expect(wall.start).toEqual([1000, 1000]);
  });

  it('accepts another known length and diagnoses a stretched scan without changing geometry', () => {
    const image = { width: 1000, height: 1000 };
    const vertical = [{ x: 0.2, y: 0.1 }, { x: 0.2, y: 0.4 }];
    const matching = checkDrawingScale(vertical[0], vertical[1], image, 10, 3000)!;
    expect(matching.consistent).toBe(true);
    expect(matching.errorMm).toBeCloseTo(0, 8);
    const stretched = checkDrawingScale(vertical[0], vertical[1], image, 12, 3000)!;
    expect(stretched.consistent).toBe(false);
    expect(stretched.measuredMm).toBeCloseTo(3600, 8);
    expect(stretched.errorMm).toBeCloseTo(600, 8);
    expect(stretched.errorPercent).toBeCloseTo(20, 8);
    expect(checkDrawingScale(vertical[0], vertical[0], image, 10, 3000)).toBeNull();
  });

  it.each([NaN, Infinity, -1, 0])('rejects unsafe scales (%s)', (scale) => {
    expect(drawingRegistration({ width: 1000, height: 1000 }, scale, { x: 0, y: 0 })).toBeNull();
  });

  it.each([NaN, Infinity, -0.1, 1.1])('rejects unsafe normalized calibration points (%s)', (x) => {
    expect(calculateMillimetresPerPixel({ x, y: 0.1 }, { x: 0.7, y: 0.1 }, { width: 1000, height: 1000 }, 4000)).toBeNull();
  });

  it('rejects a calibration span under five source pixels', () => {
    expect(calculateMillimetresPerPixel({ x: 0.1, y: 0.1 }, { x: 0.104, y: 0.1 }, { width: 1000, height: 1000 }, 4000)).toBeNull();
  });

  it('keeps model coordinates while detecting clipped room outlines', () => {
    const registration = drawingRegistration({ width: 1000, height: 1000 }, 10, { x: -2000, y: -1000 })!;
    const room: RoomReviewPlacement = { xMm: 0, yMm: 0, widthMm: 4000, depthMm: 3000, rotationDegrees: 0 };
    const snapshot = JSON.stringify(room);
    expect(outsideDrawing(room, registration)).toBe(false);
    expect(outsideDrawing({ ...room, xMm: 7000 }, registration)).toBe(true);
    expect(JSON.stringify(room)).toBe(snapshot);
  });

  it('uses complete proposed room coordinates for alignment without creating review overrides', () => {
    const room = { id: 'room', placement: { xMm: { value: 0 }, yMm: { value: 0 }, rotationDegrees: { value: 90 } }, dimensions: { selectedWidthMm: { value: 4000 }, selectedDepthMm: { value: 3000 } } } as ProposalRoom;
    const result = effectiveRoomPlacement(room, {});
    expect(result).toMatchObject({ xMm: 0, yMm: 0, widthMm: 4000, depthMm: 3000, rotationDegrees: 90 });
    expect(effectiveRoomPlacement({ ...room, placement: { ...room.placement, xMm: { ...room.placement.xMm, value: null } } }, {})).toBeNull();
    expect(effectiveRoomPlacement(room, { room: { ...result!, xMm: 500 } })?.xMm).toBe(500);
  });

  it('opens an empty or unmeasured review without inventing a scale or crashing', () => {
    const markup = renderToStaticMarkup(createElement(SpatialRoomPlacementEditor, {
      rooms: [], placements: {}, roomAdditions: [], openingEvidence: [], openingSuggestions: [], openingAdditions: [], openingPlacement: null, sourcePages: [], rejectedIds: new Set<string>(), reviewedFloorPlan: null, preparingWalls: false,
      onToggleRejected: vi.fn(), onOpeningsChange: vi.fn(), onBeginOpeningPlacement: vi.fn(), onPrepareWalls: vi.fn(), onOpeningPlacementCancel: vi.fn(), onOpeningPlacementComplete: vi.fn(), onPlacementsChange: vi.fn(), onRoomAdditionsChange: vi.fn(),
    }));
    expect(markup).toContain('Custom shape — straight or curved lines');
    expect(markup).toContain('Mark a known printed length');
    expect(markup).not.toContain('Align using selected room');
    expect(markup).toContain('fully placed list does not confirm');
    expect(markup).not.toContain('Drawing aligned');
    expect(markup).not.toContain('mm/source pixel');
  });
});
