import type { FloorPlan } from '../domain/floorPlan';
import {
  getFloorPlanBounds,
  getRoomInventoryBounds,
  type PlanBounds,
} from './planBounds';
import { mmToWorld } from './scale';
import type { WallTransform } from './wallTransform';

export const ENVIRONMENT_GROUND_CLASSIFICATION =
  'NON_AUTHORITATIVE_ENVIRONMENT_GROUND' as const;
export const ENVIRONMENT_GROUND_ID = 'non_authoritative_environment_ground';
export const GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM = 10_000;
export const ENVIRONMENT_GROUND_THICKNESS_MM = 100;
export const GOLDEN_ENVIRONMENT_GROUND_ELEVATION_MM = -5;

export interface EnvironmentGroundDescriptor {
  readonly architecturalBounds: PlanBounds;
  readonly architecturalInventoryBounds: PlanBounds;
  readonly bounds: PlanBounds;
  readonly classification: typeof ENVIRONMENT_GROUND_CLASSIFICATION;
  readonly elevationMm: number;
  readonly id: string;
  readonly marginMm: number;
  readonly purpose: string;
  readonly spawnAllowed: false;
  readonly thicknessMm: number;
}

export interface EnvironmentGroundTransform extends WallTransform {
  readonly id: string;
}

function createBounds(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): PlanBounds {
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    depth: maxY - minY,
  };
}

/**
 * Creates one finite, continuous world-support rectangle. It deliberately
 * continues beneath the architectural model: room, shaft, and exterior-void
 * semantics remain owned by normalized geometry and Golden diagnostics.
 */
export function createEnvironmentGroundDescriptor(
  floorPlan: FloorPlan,
  marginMm = GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM,
): EnvironmentGroundDescriptor {
  if (!Number.isFinite(marginMm) || marginMm <= 0) {
    throw new RangeError('Environment ground margin must be finite and positive.');
  }

  const architecturalBounds = getFloorPlanBounds(floorPlan);
  const architecturalInventoryBounds = getRoomInventoryBounds(floorPlan);
  const bounds = createBounds(
    architecturalBounds.minX - marginMm,
    architecturalBounds.maxX + marginMm,
    architecturalBounds.minY - marginMm,
    architecturalBounds.maxY + marginMm,
  );
  return {
    architecturalBounds,
    architecturalInventoryBounds,
    bounds,
    classification: ENVIRONMENT_GROUND_CLASSIFICATION,
    elevationMm: GOLDEN_ENVIRONMENT_GROUND_ELEVATION_MM,
    id: ENVIRONMENT_GROUND_ID,
    marginMm,
    purpose:
      'Finite continuous developer world support beneath and around the reconstructed apartment; not PDF-derived architecture.',
    spawnAllowed: false,
    thicknessMm: ENVIRONMENT_GROUND_THICKNESS_MM,
  };
}

export function createEnvironmentGroundTransform(
  descriptor: EnvironmentGroundDescriptor,
): EnvironmentGroundTransform {
  return {
    dimensions: [
      mmToWorld(descriptor.bounds.width),
      mmToWorld(descriptor.thicknessMm),
      mmToWorld(descriptor.bounds.depth),
    ],
    id: descriptor.id,
    position: [
      mmToWorld((descriptor.bounds.minX + descriptor.bounds.maxX) / 2),
      mmToWorld(descriptor.elevationMm - descriptor.thicknessMm / 2),
      mmToWorld((descriptor.bounds.minY + descriptor.bounds.maxY) / 2),
    ],
    rotationY: 0,
  };
}

export function environmentGroundContainsPoint(
  descriptor: EnvironmentGroundDescriptor,
  point: readonly [number, number],
): boolean {
  return (
    Number.isFinite(point[0]) &&
    Number.isFinite(point[1]) &&
    point[0] >= descriptor.bounds.minX &&
    point[0] <= descriptor.bounds.maxX &&
    point[1] >= descriptor.bounds.minY &&
    point[1] <= descriptor.bounds.maxY
  );
}
