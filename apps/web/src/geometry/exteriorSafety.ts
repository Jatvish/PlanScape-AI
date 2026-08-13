import type { FloorPlan } from '../domain/floorPlan';
import { mmToWorld } from './scale';
import { getWallTransform, type WallTransform } from './wallTransform';

export type ExteriorEdgeClassification =
  | 'ACCESS_OPENING'
  | 'AMBIGUOUS'
  | 'CONNECTED_TO_BUILDING'
  | 'EXPOSED_EDGE'
  | 'STRUCTURAL_WALL';

/** Explicit exterior semantics consumed by both visual railing and safety collider derivation. */
export interface ExteriorEdgeEntry {
  readonly accessOpeningId: string | null;
  readonly canonicalWallId: string;
  readonly classification: ExteriorEdgeClassification;
  readonly id: string;
  /** Reviewed candidate values; Golden uses the Phase 3B defaults when omitted. */
  readonly curbHeightMm?: number;
  readonly railingHeightMm?: number;
  readonly spaceId: string;
}

export const PHASE_3B_SAFETY_HEIGHT_MM = 1100;
export const PHASE_3B_SAFETY_RAIL_PROFILE_MM = 50;
export const PHASE_3B_SAFETY_POST_PROFILE_MM = 40;
export const PHASE_3B_SAFETY_MAX_POST_SPACING_MM = 1200;

export interface SafetyVisualBox extends WallTransform {
  readonly id: string;
  readonly sourceEdgeId: string;
}

export interface SafetyBarrierTransform extends WallTransform {
  readonly id: string;
  readonly sourceEdgeId: string;
}

export interface SafetyEdgeAssemblyDescriptor {
  readonly barrier: SafetyBarrierTransform;
  readonly edge: ExteriorEdgeEntry;
  readonly visualBoxes: readonly SafetyVisualBox[];
}

function offsetAlongWall(
  transform: WallTransform,
  localX: number,
  elevation: number,
): [number, number, number] {
  return [
    transform.position[0] + localX * Math.cos(transform.rotationY),
    elevation,
    transform.position[2] - localX * Math.sin(transform.rotationY),
  ];
}

export function createExteriorSafetyDescriptors(
  floorPlan: FloorPlan,
  inventory: readonly ExteriorEdgeEntry[],
): readonly SafetyEdgeAssemblyDescriptor[] {
  return inventory
    .filter((edge) => edge.classification === 'EXPOSED_EDGE')
    .map((edge) => {
      if (edge.accessOpeningId !== null) {
        throw new RangeError(`Exposed edge "${edge.id}" must not carry an access opening.`);
      }
      const wall = floorPlan.walls.find((candidate) => candidate.id === edge.canonicalWallId);
      if (!wall) {
        throw new RangeError(`Exposed edge "${edge.id}" references missing wall "${edge.canonicalWallId}".`);
      }

      const wallTransform = getWallTransform(wall);
      const length = wallTransform.dimensions[0];
      const railProfile = mmToWorld(PHASE_3B_SAFETY_RAIL_PROFILE_MM);
      const postProfile = mmToWorld(PHASE_3B_SAFETY_POST_PROFILE_MM);
      const curbHeight = edge.curbHeightMm === undefined ? 0 : mmToWorld(edge.curbHeightMm);
      const railingTop = mmToWorld(edge.railingHeightMm ?? PHASE_3B_SAFETY_HEIGHT_MM);
      const safetyHeight = railingTop - curbHeight;
      if (!Number.isFinite(safetyHeight) || safetyHeight <= 0) {
        throw new RangeError(`Exposed edge "${edge.id}" has an invalid railing/curb height.`);
      }
      const postSegments = Math.max(1, Math.ceil(length / mmToWorld(PHASE_3B_SAFETY_MAX_POST_SPACING_MM)));
      const visualBoxes: SafetyVisualBox[] = [
        {
          dimensions: [length, railProfile, railProfile],
          id: `${edge.id}:topRail`,
          position: offsetAlongWall(wallTransform, 0, curbHeight + safetyHeight - railProfile / 2),
          rotationY: wallTransform.rotationY,
          sourceEdgeId: edge.id,
        },
        {
          dimensions: [length, railProfile, railProfile],
          id: `${edge.id}:lowerRail`,
          position: offsetAlongWall(wallTransform, 0, curbHeight + safetyHeight * 0.52),
          rotationY: wallTransform.rotationY,
          sourceEdgeId: edge.id,
        },
      ];

      for (let index = 0; index <= postSegments; index += 1) {
        const localX = -length / 2 + (length * index) / postSegments;
        visualBoxes.push({
          dimensions: [postProfile, safetyHeight, postProfile],
          id: `${edge.id}:post:${index}`,
          position: offsetAlongWall(wallTransform, localX, curbHeight + safetyHeight / 2),
          rotationY: wallTransform.rotationY,
          sourceEdgeId: edge.id,
        });
      }

      return {
        edge,
        visualBoxes,
        barrier: {
          dimensions: [length, safetyHeight, wallTransform.dimensions[2]],
          id: `${edge.id}:safetyBarrier`,
          position: [wallTransform.position[0], curbHeight + safetyHeight / 2, wallTransform.position[2]],
          rotationY: wallTransform.rotationY,
          sourceEdgeId: edge.id,
        },
      };
    });
}
