import type { Wall } from '../domain/floorPlan';
import { PlaneGeometry } from 'three';
import { mmToWorld, worldToMm } from '../geometry/scale';
import type { WallSolid } from '../geometry/wallSegmentation';
import type {
  WallFinishId,
  WallFinishRegion,
  WallFinishState,
  WallSurfaceSide,
} from './wallFinishTypes';

export interface WallSurfaceCoordinates {
  readonly uMm: number;
  readonly vMm: number;
}

export interface WallSurfaceTransform {
  readonly dimensions: readonly [width: number, height: number];
  readonly position: readonly [x: number, y: number, z: number];
  readonly rotationY: number;
}

export interface WallSolidSurfaceTransform extends WallSurfaceTransform {
  readonly uEndMm: number;
  readonly uStartMm: number;
  readonly vEndMm: number;
  readonly vStartMm: number;
}

export interface WallFinishPanelTransform {
  readonly uStartMm: number;
  readonly vStartMm: number;
  readonly dimensions: readonly [width: number, height: number, depth: number];
  readonly finishId: WallFinishId;
  readonly id: string;
  readonly position: readonly [x: number, y: number, z: number];
  readonly regionId: string;
  readonly rotationY: number;
  readonly side: WallSurfaceSide;
  readonly wallId: string;
}

interface WallFrame {
  readonly directionX: number;
  readonly directionY: number;
  readonly lengthMm: number;
  readonly normalX: number;
  readonly normalY: number;
  readonly rotationY: number;
}

/** Correct outward normals without mirroring wall-local texture coordinates. */
export function createWallFinishSurfaceGeometry(width: number, height: number, side: WallSurfaceSide) {
  const plane = new PlaneGeometry(width, height);
  if (side === 'right') {
    plane.rotateY(Math.PI);
    const uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, 1 - uv.getX(i));
  }
  return plane;
}

function getWallFrame(wall: Wall): WallFrame {
  const deltaX = wall.end[0] - wall.start[0];
  const deltaY = wall.end[1] - wall.start[1];
  const lengthMm = Math.hypot(deltaX, deltaY);
  if (!Number.isFinite(lengthMm) || lengthMm <= Number.EPSILON) {
    throw new RangeError(`Wall "${wall.id}" must have non-zero finite length.`);
  }
  const directionX = deltaX / lengthMm;
  const directionY = deltaY / lengthMm;
  return {
    directionX,
    directionY,
    lengthMm,
    normalX: -directionY,
    normalY: directionX,
    rotationY: -Math.atan2(deltaY, deltaX),
  };
}

function sideSign(side: WallSurfaceSide): number {
  return side === 'left' ? 1 : -1;
}

export function getWallSurfaceTransform(
  wall: Wall,
  side: WallSurfaceSide,
  additionalOffsetMm = 0,
): WallSurfaceTransform {
  const frame = getWallFrame(wall);
  const offsetMm = sideSign(side) * (wall.thickness / 2 + additionalOffsetMm);
  return {
    dimensions: [mmToWorld(frame.lengthMm), mmToWorld(wall.height)],
    position: [
      mmToWorld((wall.start[0] + wall.end[0]) / 2 + frame.normalX * offsetMm),
      mmToWorld(wall.height / 2),
      mmToWorld((wall.start[1] + wall.end[1]) / 2 + frame.normalY * offsetMm),
    ],
    rotationY: frame.rotationY,
  };
}

export function worldPointToWallSurfaceCoordinates(
  wall: Wall,
  worldPoint: readonly [x: number, y: number, z: number],
): WallSurfaceCoordinates {
  const frame = getWallFrame(wall);
  const planX = worldToMm(worldPoint[0]);
  const planY = worldToMm(worldPoint[2]);
  const uMm = (planX - wall.start[0]) * frame.directionX + (planY - wall.start[1]) * frame.directionY;
  return {
    uMm: Math.min(frame.lengthMm, Math.max(0, uMm)),
    vMm: Math.min(wall.height, Math.max(0, worldToMm(worldPoint[1]))),
  };
}

export function getWallSolidBoundsOnWall(wall: Wall, solid: WallSolid): readonly [number, number, number, number] {
  const frame = getWallFrame(wall);
  const planX = worldToMm(solid.position[0]);
  const planY = worldToMm(solid.position[2]);
  const uCentre = (planX - wall.start[0]) * frame.directionX + (planY - wall.start[1]) * frame.directionY;
  const halfWidth = worldToMm(solid.dimensions[0]) / 2;
  const vCentre = worldToMm(solid.position[1]);
  const halfHeight = worldToMm(solid.dimensions[1]) / 2;
  return [uCentre - halfWidth, uCentre + halfWidth, vCentre - halfHeight, vCentre + halfHeight];
}

export function getWallSolidSurfaceTransform(
  wall: Wall,
  solid: WallSolid,
  side: WallSurfaceSide,
  additionalOffsetMm = 0,
): WallSolidSurfaceTransform {
  const frame = getWallFrame(wall);
  const [uStartMm, uEndMm, vStartMm, vEndMm] = getWallSolidBoundsOnWall(wall, solid);
  const solidHalfDepthMm = worldToMm(solid.dimensions[2]) / 2;
  const offsetMm = sideSign(side) * (solidHalfDepthMm + additionalOffsetMm);
  return {
    dimensions: [solid.dimensions[0], solid.dimensions[1]],
    position: [
      solid.position[0] + mmToWorld(frame.normalX * offsetMm),
      solid.position[1],
      solid.position[2] + mmToWorld(frame.normalY * offsetMm),
    ],
    rotationY: frame.rotationY,
    uStartMm,
    uEndMm,
    vStartMm,
    vEndMm,
  };
}

function panelForIntersection(
  wall: Wall,
  region: WallFinishRegion,
  regionIndex: number,
  solid: WallSolid,
  solidIndex: number,
): WallFinishPanelTransform | null {
  const [solidUStart, solidUEnd, solidVStart, solidVEnd] = getWallSolidBoundsOnWall(wall, solid);
  const length = getWallFrame(wall).lengthMm;
  // Only a finish that actually reaches the canonical endpoint may continue
  // over its bounded derived junction cap. Interior paint partitions stay put.
  const regionStart = solid.kind === 'junction' && region.uStartMm <= 0.1 ? Math.min(region.uStartMm, solidUStart) : region.uStartMm;
  const regionEnd = solid.kind === 'junction' && region.uEndMm >= length - 0.1 ? Math.max(region.uEndMm, solidUEnd) : region.uEndMm;
  const uStart = Math.max(regionStart, solidUStart);
  const uEnd = Math.min(regionEnd, solidUEnd);
  const vStart = Math.max(region.vStartMm, solidVStart);
  const vEnd = Math.min(region.vEndMm, solidVEnd);
  if (uEnd - uStart <= 0.1 || vEnd - vStart <= 0.1) return null;

  const frame = getWallFrame(wall);
  const uCentre = (uStart + uEnd) / 2;
  const vCentre = (vStart + vEnd) / 2;
  const surfaceOffsetMm = sideSign(region.side) * (wall.thickness / 2 + 2 + regionIndex * 0.2);
  return {
    id: `${region.id}:${solid.id}:${solidIndex}`,
    regionId: region.id,
    wallId: wall.id,
    side: region.side,
    finishId: region.finishId,
    uStartMm: uStart,
    vStartMm: vStart,
    dimensions: [mmToWorld(uEnd - uStart), mmToWorld(vEnd - vStart), 0.004],
    position: [
      mmToWorld(wall.start[0] + frame.directionX * uCentre + frame.normalX * surfaceOffsetMm),
      mmToWorld(vCentre),
      mmToWorld(wall.start[1] + frame.directionY * uCentre + frame.normalY * surfaceOffsetMm),
    ],
    rotationY: frame.rotationY,
  };
}

/**
 * Clips every decorative finish region against structural wall solids. This
 * preserves doors, windows, vents, and pass-throughs without changing geometry.
 */
export function createWallFinishPanels(
  walls: readonly Wall[],
  wallSolids: readonly WallSolid[],
  state: WallFinishState,
): readonly WallFinishPanelTransform[] {
  const wallsById = new Map(walls.map((wall) => [wall.id, wall]));
  const solidsByWall = new Map<string, WallSolid[]>();
  for (const solid of wallSolids) {
    const solids = solidsByWall.get(solid.wallId) ?? [];
    solids.push(solid);
    solidsByWall.set(solid.wallId, solids);
  }
  return state.regions.flatMap((region, regionIndex) => {
    const wall = wallsById.get(region.wallId);
    if (!wall) return [];
    return (solidsByWall.get(region.wallId) ?? []).flatMap((solid, solidIndex) => {
      const panel = panelForIntersection(wall, region, regionIndex, solid, solidIndex);
      return panel ? [panel] : [];
    });
  });
}

export function getWallLengthMm(wall: Wall): number {
  return getWallFrame(wall).lengthMm;
}
