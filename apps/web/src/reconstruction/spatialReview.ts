import type { ProposalRoom } from './reconstructionTypes';
import type { RoomReviewPlacement } from './reconstructionPresentation';

export interface SpatialPoint {
  readonly x: number;
  readonly y: number;
}

export interface SourceImageSize {
  readonly height: number;
  readonly width: number;
}

const MILLIMETRES_PER_INCH = 25.4;
const INCHES_PER_FOOT = 12;
const EIGHTH_INCH_GLYPHS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
const FRACTION_VALUES: Readonly<Record<string, number>> = {
  '⅛': 0.125,
  '¼': 0.25,
  '⅜': 0.375,
  '½': 0.5,
  '⅝': 0.625,
  '¾': 0.75,
  '⅞': 0.875,
};

function parseMixedNumber(value: string): number | null {
  const match = /^(\d+(?:\.\d+)?)?\s*([⅛¼⅜½⅝¾⅞])?$/u.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  return Number(match[1] ?? 0) + (FRACTION_VALUES[match[2] ?? ''] ?? 0);
}

export function parseArchitecturalLengthInput(value: string): number | null {
  const normalized = value
    .trim()
    .replace(/^≈\s*/u, '')
    .replaceAll('′', "'")
    .replaceAll('″', '"');
  const millimetreMatch = /^(\d+(?:\.\d+)?)\s*(?:mm)?$/iu.exec(normalized);
  if (millimetreMatch) {
    const millimetres = Number(millimetreMatch[1]);
    return Number.isFinite(millimetres) && millimetres > 0
      ? millimetres
      : null;
  }
  const match = /^(\d+(?:\.\d+)?)\s*'\s*([^"']*)\s*"?$/u.exec(normalized);
  if (!match) return null;
  const feet = Number(match[1]);
  const inches = match[2].trim() === '' ? 0 : parseMixedNumber(match[2]);
  return inches === null ? null : feetAndInchesToMillimetres(feet, inches);
}

export interface PlanRectangle {
  readonly depthMm: number;
  readonly widthMm: number;
  readonly xMm: number;
  readonly yMm: number;
}

export function rectangleFromPlanPoints(
  first: SpatialPoint,
  second: SpatialPoint,
  planSize: SourceImageSize,
  minimumSideMm = 100,
): PlanRectangle | null {
  const values = [
    first.x,
    first.y,
    second.x,
    second.y,
    planSize.width,
    planSize.height,
    minimumSideMm,
  ];
  if (
    values.some((item) => !Number.isFinite(item)) ||
    planSize.width <= 0 ||
    planSize.height <= 0 ||
    minimumSideMm <= 0
  ) {
    return null;
  }
  const left = Math.max(0, Math.min(planSize.width, Math.min(first.x, second.x)));
  const top = Math.max(0, Math.min(planSize.height, Math.min(first.y, second.y)));
  const right = Math.max(0, Math.min(planSize.width, Math.max(first.x, second.x)));
  const bottom = Math.max(0, Math.min(planSize.height, Math.max(first.y, second.y)));
  const widthMm = right - left;
  const depthMm = bottom - top;
  if (widthMm < minimumSideMm || depthMm < minimumSideMm) return null;
  const round = (item: number) => Math.round(item * 1000) / 1000;
  return {
    xMm: round(left),
    yMm: round(top),
    widthMm: round(widthMm),
    depthMm: round(depthMm),
  };
}

export function nextDeterministicReviewId(
  prefix: string,
  existingIds: ReadonlySet<string>,
): string {
  let index = 1;
  while (existingIds.has(`${prefix}-${index.toString().padStart(3, '0')}`)) {
    index += 1;
  }
  return `${prefix}-${index.toString().padStart(3, '0')}`;
}

export function feetAndInchesToMillimetres(
  feet: number,
  inches: number,
): number | null {
  if (
    !Number.isFinite(feet) ||
    !Number.isFinite(inches) ||
    feet < 0 ||
    inches < 0 ||
    inches >= INCHES_PER_FOOT
  ) {
    return null;
  }
  const millimetres =
    (feet * INCHES_PER_FOOT + inches) * MILLIMETRES_PER_INCH;
  return millimetres > 0 ? millimetres : null;
}

export function millimetresToFeetAndInchesParts(
  millimetres: number,
): readonly [feet: number, inches: number] | null {
  if (!Number.isFinite(millimetres) || millimetres < 0) return null;
  const totalInches = millimetres / MILLIMETRES_PER_INCH;
  const feet = Math.floor(totalInches / INCHES_PER_FOOT);
  const inches = Math.round((totalInches - feet * INCHES_PER_FOOT) * 1e9) / 1e9;
  return [feet, inches];
}

export function formatMillimetresAsFeetAndInches(millimetres: number): string {
  const parts = millimetresToFeetAndInchesParts(millimetres);
  if (!parts) return 'unresolved';
  const eighthInchValue = (millimetres / MILLIMETRES_PER_INCH) * 8;
  const approximate = Math.abs(eighthInchValue - Math.round(eighthInchValue)) > 1e-7;
  let feet = parts[0];
  const inches = parts[1];
  let wholeInches = Math.floor(inches);
  let eighths = Math.round((inches - wholeInches) * 8);
  if (eighths === 8) {
    wholeInches += 1;
    eighths = 0;
  }
  if (wholeInches === INCHES_PER_FOOT) {
    feet += 1;
    wholeInches = 0;
  }
  return `${approximate ? '≈ ' : ''}${feet}′${wholeInches}${EIGHTH_INCH_GLYPHS[eighths]}″`;
}

export function resolvedRoomSides(
  room: ProposalRoom,
): readonly [number, number] | null {
  const sideA = room.dimensions.sideAMm.value;
  const sideB = room.dimensions.sideBMm.value;
  if (
    sideA === null ||
    sideB === null ||
    !Number.isFinite(sideA) ||
    !Number.isFinite(sideB) ||
    sideA <= 0 ||
    sideB <= 0
  ) {
    return null;
  }
  return [sideA, sideB];
}

export function calculateMillimetresPerPixel(
  first: SpatialPoint,
  second: SpatialPoint,
  imageSize: SourceImageSize,
  knownLengthMm: number,
): number | null {
  if (
    ![first.x, first.y, second.x, second.y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1) ||
    !Number.isFinite(knownLengthMm) ||
    knownLengthMm <= 0 ||
    !Number.isFinite(imageSize.width) ||
    !Number.isFinite(imageSize.height) ||
    imageSize.width <= 0 ||
    imageSize.height <= 0
  ) {
    return null;
  }
  const pixelDistance = Math.hypot(
    (second.x - first.x) * imageSize.width,
    (second.y - first.y) * imageSize.height,
  );
  const scale = knownLengthMm / pixelDistance;
  return pixelDistance >= 5 && Number.isFinite(scale) ? scale : null;
}

export function roomSizeForRotation(
  room: ProposalRoom,
  rotation: RoomReviewPlacement['rotationDegrees'],
): readonly [number, number] | null {
  const sides = resolvedRoomSides(room);
  if (!sides) return null;
  return rotation === 0 || rotation === 180 ? sides : [sides[1], sides[0]];
}

export function placementFromNormalizedPoint(
  point: SpatialPoint,
  imageSize: SourceImageSize,
  millimetresPerPixel: number,
  rotationDegrees: RoomReviewPlacement['rotationDegrees'],
  widthMm: number,
  depthMm: number,
): RoomReviewPlacement | null {
  if (
    !Number.isFinite(millimetresPerPixel) ||
    millimetresPerPixel <= 0 ||
    !Number.isFinite(widthMm) ||
    !Number.isFinite(depthMm) ||
    widthMm <= 0 ||
    depthMm <= 0
  ) {
    return null;
  }
  const xMm = point.x * imageSize.width * millimetresPerPixel;
  const yMm = point.y * imageSize.height * millimetresPerPixel;
  if (!Number.isFinite(xMm) || !Number.isFinite(yMm) || xMm < 0 || yMm < 0) {
    return null;
  }
  return {
    depthMm,
    xMm: Math.round(xMm * 1000) / 1000,
    yMm: Math.round(yMm * 1000) / 1000,
    rotationDegrees,
    widthMm,
  };
}

export function draggedRoomPlacement(
  pointerPlanPoint: SpatialPoint,
  dragOffsetMm: SpatialPoint,
  roomSizeMm: readonly [number, number],
  planSizeMm: SourceImageSize,
  rotationDegrees: RoomReviewPlacement['rotationDegrees'],
): RoomReviewPlacement | null {
  const values = [
    pointerPlanPoint.x,
    pointerPlanPoint.y,
    dragOffsetMm.x,
    dragOffsetMm.y,
    roomSizeMm[0],
    roomSizeMm[1],
    planSizeMm.width,
    planSizeMm.height,
  ];
  if (values.some((value) => !Number.isFinite(value)) || values.slice(4).some(
    (value) => value <= 0,
  )) {
    return null;
  }
  const maximumX = Math.max(0, planSizeMm.width - roomSizeMm[0]);
  const maximumY = Math.max(0, planSizeMm.height - roomSizeMm[1]);
  const xMm = Math.max(0, Math.min(maximumX, pointerPlanPoint.x - dragOffsetMm.x));
  const yMm = Math.max(0, Math.min(maximumY, pointerPlanPoint.y - dragOffsetMm.y));
  return {
    depthMm: roomSizeMm[1],
    xMm: Math.round(xMm * 1000) / 1000,
    yMm: Math.round(yMm * 1000) / 1000,
    rotationDegrees,
    widthMm: roomSizeMm[0],
  };
}
