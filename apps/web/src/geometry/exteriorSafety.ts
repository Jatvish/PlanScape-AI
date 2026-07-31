import type { FloorPlan } from '../domain/floorPlan';
import type { GoldenExteriorEdgeEntry } from '../fixtures/goldenExteriorEdges';
import { mmToWorld } from './scale';
import { getWallTransform, type WallTransform } from './wallTransform';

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
  readonly edge: GoldenExteriorEdgeEntry;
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
  inventory: readonly GoldenExteriorEdgeEntry[],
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
      const safetyHeight = mmToWorld(PHASE_3B_SAFETY_HEIGHT_MM);
      const postSegments = Math.max(1, Math.ceil(length / mmToWorld(PHASE_3B_SAFETY_MAX_POST_SPACING_MM)));
      const visualBoxes: SafetyVisualBox[] = [
        {
          dimensions: [length, railProfile, railProfile],
          id: `${edge.id}:topRail`,
          position: offsetAlongWall(wallTransform, 0, safetyHeight - railProfile / 2),
          rotationY: wallTransform.rotationY,
          sourceEdgeId: edge.id,
        },
        {
          dimensions: [length, railProfile, railProfile],
          id: `${edge.id}:lowerRail`,
          position: offsetAlongWall(wallTransform, 0, safetyHeight * 0.52),
          rotationY: wallTransform.rotationY,
          sourceEdgeId: edge.id,
        },
      ];

      for (let index = 0; index <= postSegments; index += 1) {
        const localX = -length / 2 + (length * index) / postSegments;
        visualBoxes.push({
          dimensions: [postProfile, safetyHeight, postProfile],
          id: `${edge.id}:post:${index}`,
          position: offsetAlongWall(wallTransform, localX, safetyHeight / 2),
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
          position: [wallTransform.position[0], safetyHeight / 2, wallTransform.position[2]],
          rotationY: wallTransform.rotationY,
          sourceEdgeId: edge.id,
        },
      };
    });
}
