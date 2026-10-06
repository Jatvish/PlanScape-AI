import type { RoomReviewPlacement } from './reconstructionPresentation';
import type { ProposalRoom } from './reconstructionTypes';
import { calculateMillimetresPerPixel, type SourceImageSize, type SpatialPoint } from './spatialReview';

/** Translation only. A reviewed scale and upright drawing are required; no inferred rotation/warp. */
export interface DrawingRegistration {
  readonly offsetMm: SpatialPoint;
  readonly sizeMm: SourceImageSize;
}

export function drawingRegistration(
  image: SourceImageSize,
  millimetresPerPixel: number | null,
  offsetMm: SpatialPoint,
): DrawingRegistration | null {
  const values = [image.width, image.height, millimetresPerPixel, offsetMm.x, offsetMm.y];
  if (values.some((value) => value === null || !Number.isFinite(value))
    || image.width <= 0 || image.height <= 0 || !millimetresPerPixel || millimetresPerPixel <= 0) return null;
  const sizeMm = { width: image.width * millimetresPerPixel, height: image.height * millimetresPerPixel };
  return Number.isFinite(sizeMm.width) && Number.isFinite(sizeMm.height) ? { offsetMm, sizeMm } : null;
}

export function imagePointToPlan(point: SpatialPoint, registration: DrawingRegistration): SpatialPoint {
  return { x: point.x * registration.sizeMm.width + registration.offsetMm.x, y: point.y * registration.sizeMm.height + registration.offsetMm.y };
}

export function planPointToImage(point: SpatialPoint, registration: DrawingRegistration): SpatialPoint {
  return { x: (point.x - registration.offsetMm.x) / registration.sizeMm.width, y: (point.y - registration.offsetMm.y) / registration.sizeMm.height };
}

export function alignDrawingPoint(
  imagePoint: SpatialPoint,
  planPoint: SpatialPoint,
  image: SourceImageSize,
  scale: number,
): SpatialPoint | null {
  if (![imagePoint.x, imagePoint.y, planPoint.x, planPoint.y].every(Number.isFinite)
    || imagePoint.x < 0 || imagePoint.x > 1 || imagePoint.y < 0 || imagePoint.y > 1) return null;
  const registration = drawingRegistration(image, scale, { x: 0, y: 0 });
  if (!registration) return null;
  return { x: planPoint.x - imagePoint.x * registration.sizeMm.width, y: planPoint.y - imagePoint.y * registration.sizeMm.height };
}

export function effectiveRoomPlacement(
  room: ProposalRoom,
  reviewed: Readonly<Record<string, RoomReviewPlacement>>,
): RoomReviewPlacement | null {
  if (reviewed[room.id]) return reviewed[room.id];
  const xMm = room.placement.xMm.value;
  const yMm = room.placement.yMm.value;
  const widthMm = room.dimensions.selectedWidthMm.value;
  const depthMm = room.dimensions.selectedDepthMm.value;
  const rotationDegrees = room.placement.rotationDegrees.value;
  return [xMm, yMm, widthMm, depthMm].every((value) => value !== null && Number.isFinite(value))
    && widthMm !== null && widthMm > 0 && depthMm !== null && depthMm > 0
    && xMm !== null && yMm !== null
    && (rotationDegrees === 0 || rotationDegrees === 90 || rotationDegrees === 180 || rotationDegrees === 270)
    ? { xMm, yMm, widthMm, depthMm, rotationDegrees } : null;
}

export function checkDrawingScale(
  first: SpatialPoint,
  second: SpatialPoint,
  image: SourceImageSize,
  scale: number,
  knownLengthMm: number,
) {
  const checkScale = calculateMillimetresPerPixel(first, second, image, knownLengthMm);
  if (checkScale === null || !Number.isFinite(scale) || scale <= 0) return null;
  const measuredMm = knownLengthMm * scale / checkScale;
  const errorMm = Math.abs(measuredMm - knownLengthMm);
  // Review screening threshold, not a claim of extraction or survey accuracy.
  return { measuredMm, errorMm, errorPercent: errorMm / knownLengthMm * 100, consistent: errorMm <= Math.max(10, knownLengthMm * 0.02) };
}

export function outsideDrawing(
  placement: RoomReviewPlacement,
  registration: DrawingRegistration,
): boolean {
  const corner = planPointToImage({ x: placement.xMm, y: placement.yMm }, registration);
  const epsilon = 1e-6;
  return corner.x < -epsilon || corner.y < -epsilon
    || corner.x + placement.widthMm / registration.sizeMm.width > 1 + epsilon
    || corner.y + placement.depthMm / registration.sizeMm.height > 1 + epsilon;
}
