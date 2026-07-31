import { describe, expect, it } from 'vitest';

import type { ProposalRoom } from './reconstructionTypes';
import {
  calculateMillimetresPerPixel,
  draggedRoomPlacement,
  feetAndInchesToMillimetres,
  formatMillimetresAsFeetAndInches,
  millimetresToFeetAndInchesParts,
  nextDeterministicReviewId,
  parseArchitecturalLengthInput,
  placementFromNormalizedPoint,
  rectangleFromPlanPoints,
  resolvedRoomSides,
  roomSizeForRotation,
} from './spatialReview';

const room = {
  dimensions: {
    sideAMm: { value: 3000 },
    sideBMm: { value: 4500 },
  },
} as ProposalRoom;

describe('human spatial review math', () => {
  it('calibrates source pixels from a known millimetre length', () => {
    expect(
      calculateMillimetresPerPixel(
        { x: 0.1, y: 0.25 },
        { x: 0.6, y: 0.25 },
        { width: 2000, height: 1000 },
        5000,
      ),
    ).toBe(5);
  });

  it('rejects zero-distance and non-positive calibration inputs', () => {
    expect(
      calculateMillimetresPerPixel(
        { x: 0.25, y: 0.25 },
        { x: 0.25, y: 0.25 },
        { width: 1000, height: 1000 },
        3000,
      ),
    ).toBeNull();
    expect(
      calculateMillimetresPerPixel(
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { width: 1000, height: 1000 },
        0,
      ),
    ).toBeNull();
  });

  it('maps reviewed image coordinates deterministically into plan millimetres', () => {
    expect(
      placementFromNormalizedPoint(
        { x: 0.125, y: 0.5 },
        { width: 1600, height: 900 },
        4,
        90,
        4500,
        3000,
      ),
    ).toEqual({
      xMm: 800,
      yMm: 1800,
      widthMm: 4500,
      depthMm: 3000,
      rotationDegrees: 90,
    });
  });

  it('swaps room footprint axes only for quarter-turn orientations', () => {
    expect(resolvedRoomSides(room)).toEqual([3000, 4500]);
    expect(roomSizeForRotation(room, 0)).toEqual([3000, 4500]);
    expect(roomSizeForRotation(room, 90)).toEqual([4500, 3000]);
    expect(roomSizeForRotation(room, 180)).toEqual([3000, 4500]);
    expect(roomSizeForRotation(room, 270)).toEqual([4500, 3000]);
  });

  it('converts feet and fractional inches to canonical millimetres', () => {
    expect(feetAndInchesToMillimetres(11, 0)).toBeCloseTo(3352.8);
    expect(feetAndInchesToMillimetres(13, 7.5)).toBeCloseTo(4152.9);
    expect(feetAndInchesToMillimetres(4, 12)).toBeNull();
    expect(feetAndInchesToMillimetres(0, 0)).toBeNull();
  });

  it('formats canonical millimetres as familiar architectural fractions', () => {
    expect(formatMillimetresAsFeetAndInches(3352.8)).toBe('11′0″');
    expect(formatMillimetresAsFeetAndInches(4152.9)).toBe('13′7½″');
    expect(formatMillimetresAsFeetAndInches(3000)).toBe('≈ 9′10⅛″');
    expect(millimetresToFeetAndInchesParts(304.8)).toEqual([1, 0]);
  });

  it('parses editable architectural lengths without requiring manual conversion', () => {
    expect(parseArchitecturalLengthInput('13′7½″')).toBeCloseTo(4152.9);
    expect(parseArchitecturalLengthInput("11'0\"")).toBeCloseTo(3352.8);
    expect(parseArchitecturalLengthInput('3352.8 mm')).toBe(3352.8);
    expect(parseArchitecturalLengthInput('3352.8')).toBe(3352.8);
    expect(parseArchitecturalLengthInput('ordinary prose')).toBeNull();
  });

  it('normalizes a drawn rectangle and allocates deterministic review IDs', () => {
    expect(
      rectangleFromPlanPoints(
        { x: 4500, y: 3000 },
        { x: 1000, y: 500 },
        { width: 6000, height: 4000 },
      ),
    ).toEqual({ xMm: 1000, yMm: 500, widthMm: 3500, depthMm: 2500 });
    expect(
      rectangleFromPlanPoints(
        { x: 10, y: 10 },
        { x: 50, y: 50 },
        { width: 6000, height: 4000 },
      ),
    ).toBeNull();
    expect(
      nextDeterministicReviewId(
        'manual-room',
        new Set(['manual-room-001', 'manual-room-003']),
      ),
    ).toBe('manual-room-002');
  });

  it('moves a dragged room smoothly while clamping it inside the plan image', () => {
    expect(
      draggedRoomPlacement(
        { x: 4500, y: 3000 },
        { x: 500, y: 250 },
        [3000, 2000],
        { width: 6000, height: 4000 },
        90,
      ),
    ).toEqual({
      xMm: 3000,
      yMm: 2000,
      widthMm: 3000,
      depthMm: 2000,
      rotationDegrees: 90,
    });
    expect(
      draggedRoomPlacement(
        { x: 100, y: 100 },
        { x: 500, y: 250 },
        [3000, 2000],
        { width: 6000, height: 4000 },
        0,
      ),
    ).toEqual({
      xMm: 0,
      yMm: 0,
      widthMm: 3000,
      depthMm: 2000,
      rotationDegrees: 0,
    });
  });
});
