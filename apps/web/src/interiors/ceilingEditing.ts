import { Box3 } from 'three';
import type { Point2D, Room, Wall } from '../domain/floorPlan';
import { distanceToRoomEdgeMm, isCeilingMountInsideRoom } from './ceilingFootprint';
import { isRectangularRoom, roomInteriorPoint } from '../geometry/roomInteriorPoint';
import { getCeilingFeatureDesign, setCeilingFeatureForRoom, type CeilingFeature, type CeilingFeatureId, type CeilingState } from './ceilingTypes';
import { buildPremiumCeiling, disposePremiumCeiling, isDetailedCeiling } from './premiumCeilingGeometry';
import { DEFAULT_FIXTURE_LIGHT, hasCeilingLamp, parseFixtureLight } from './fixtureLightSettings';
import { fitRoomCeilingToWalls } from '../geometry/surfaceSeams';
import { FAN_INSPECTION_GAP_MM, fanFalseCeilingClearance } from './fanClearance';

export function getCeilingFeaturePlanPosition(feature: CeilingFeature, room: Room): Point2D {
  return feature.position ?? roomInteriorPoint(room);
}

/** Assign only from actual room footprints; never guess a room from its bounding box. */
export function resolveCeilingFixtureRoom(rooms: readonly Room[], point: Point2D, preferredRoomId?: string): Room {
  const matches = rooms.filter(room => isCeilingMountInsideRoom(point, room));
  const preferred = matches.find(room => room.id === preferredRoomId);
  if (preferred) return preferred;
  if (matches.length === 0) throw new RangeError('Place the mounting point inside a room, away from wall boundaries.');
  if (matches.length > 1) throw new RangeError('Room footprints overlap here. Choose an unambiguous mounting point.');
  return matches[0];
}

export function addCeilingFixtureAtPoint(state: CeilingState, rooms: readonly Room[], featureId: CeilingFeatureId,
  dropMm: number, position: Point2D): CeilingState {
  if (getCeilingFeatureDesign(featureId).family === 'false_ceiling') throw new RangeError('Choose a room to fit a false ceiling.');
  return addCeilingFixture(state, resolveCeilingFixtureRoom(rooms, position), featureId, dropMm, position);
}

/** Main-scene drags and numeric edits share automatic room reassignment. */
export function updateCeilingFixtureAtPoint(state: CeilingState, feature: CeilingFeature, rooms: readonly Room[]): CeilingState {
  const previousRoom = rooms.find(room => room.id === feature.roomId);
  if (!previousRoom) throw new RangeError('Fixture room no longer exists.');
  const position = getCeilingFeaturePlanPosition(feature, previousRoom);
  const room = resolveCeilingFixtureRoom(rooms, position, feature.roomId);
  return updateCeilingFixture(state, { ...feature, roomId: room.id, position }, room);
}

export function assertCeilingFixture(feature: CeilingFeature, room: Room): void {
  if (feature.roomId !== room.id || !Number.isFinite(feature.dropMm) || feature.dropMm < 0) {
    throw new RangeError('Fixture room and non-negative drop must be valid.');
  }
  if (getCeilingFeatureDesign(feature.featureId).family === 'false_ceiling') {
    throw new RangeError('False ceilings are fitted to the room; they cannot be moved as fixtures.');
  }
  const position = getCeilingFeaturePlanPosition(feature, room);
  if (!isCeilingMountInsideRoom(position, room)) {
    throw new RangeError('The mounting point must stay inside the selected room.');
  }
  if (![0, 90, 180, 270].includes(feature.rotationDegrees ?? 0)) throw new RangeError('Invalid fixture rotation.');
  if (feature.light !== undefined) {
    parseFixtureLight(feature.light);
    if (!hasCeilingLamp(feature.featureId)) throw new RangeError('This ceiling design has no controllable lamp.');
  }
}

export function addCeilingFixture(state: CeilingState, room: Room, featureId: CeilingFeatureId, dropMm: number, position: Point2D): CeilingState {
  if (getCeilingFeatureDesign(featureId).family === 'false_ceiling') {
    if (!isRectangularRoom(room)) throw new RangeError('Fitted false ceilings currently need a rectangular room. Fans and chandeliers can be placed inside this outline.');
    return setCeilingFeatureForRoom(state, room.id, featureId, dropMm);
  }
  let suffix = 1;
  while (state.features.some(feature => feature.id === `ceiling-${room.id}-fixture-${suffix}`)) suffix++;
  const feature: CeilingFeature = { id: `ceiling-${room.id}-fixture-${suffix}`, roomId: room.id, featureId, dropMm,
    position: [...position], rotationDegrees: 0,
    ...(hasCeilingLamp(featureId) ? { light: { ...DEFAULT_FIXTURE_LIGHT, enabled: true } } : {}) };
  assertCeilingFixture(feature, room);
  return { features: [...state.features, feature].sort((a, b) => a.id.localeCompare(b.id)) };
}

export function updateCeilingFixture(state: CeilingState, feature: CeilingFeature, room: Room): CeilingState {
  assertCeilingFixture(feature, room);
  if (!state.features.some(item => item.id === feature.id)) throw new RangeError('Fixture no longer exists.');
  return { features: state.features.map(item => item.id === feature.id ? { ...feature,
    position: [...getCeilingFeaturePlanPosition(feature, room)],
    ...(feature.light ? { light: { ...feature.light } } : {}) } : item) };
}

export function duplicateCeilingFixture(state: CeilingState, feature: CeilingFeature, room: Room): CeilingState {
  assertCeilingFixture(feature, room);
  const point = getCeilingFeaturePlanPosition(feature, room);
  const shifted: Point2D = [point[0] + 250, point[1] + 250];
  const next = addCeilingFixture(state, room, feature.featureId, feature.dropMm,
    isCeilingMountInsideRoom(shifted, room) ? shifted : point);
  const created = next.features.find(item => !state.features.some(old => old.id === item.id))!;
  return updateCeilingFixture(next, { ...created, rotationDegrees: feature.rotationDegrees ?? 0,
    ...(hasCeilingLamp(feature.featureId) ? { light: { ...(feature.light ?? DEFAULT_FIXTURE_LIGHT) } } : {}) }, room);
}

const radiusCache = new Map<CeilingFeatureId, number>();
/** Conservative mesh-bound envelope for advisory checks, not a retail specification. */
export function ceilingFixtureRadiusMm(id: CeilingFeatureId): number {
  if (!radiusCache.has(id)) {
    if (!isDetailedCeiling(id)) radiusCache.set(id, 650); // Conservative envelope for retained authored fixtures.
    else {
      const model = buildPremiumCeiling(id, 3, 3, getCeilingFeatureDesign(id).defaultDropMm / 1000);
      const bounds = new Box3().setFromObject(model);
      radiusCache.set(id, Math.hypot(Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x)),
        Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z))) * 1000);
      disposePremiumCeiling(model);
    }
  }
  return radiusCache.get(id)!;
}

export function ceilingFixtureWarnings(feature: CeilingFeature, state: CeilingState, room: Room, defaultHeightMm: number,
  walls: readonly Wall[] = []): string[] {
  const warnings: string[] = []; const point = getCeilingFeaturePlanPosition(feature, room);
  const radius = ceilingFixtureRadiusMm(feature.featureId);
  const nearestEdge = distanceToRoomEdgeMm(point, room);
  if (nearestEdge < radius) warnings.push('Fixture envelope may reach a wall. Move it inward or inspect clearance in 3D.');
  const family = getCeilingFeatureDesign(feature.featureId).family;
  const physicalDrop = Math.max(feature.dropMm, isDetailedCeiling(feature.featureId) ? family === 'fan' ? 240 : 550 : feature.dropMm);
  if ((room.ceilingHeight ?? defaultHeightMm) - physicalDrop < 2100) warnings.push('Fixture bottom is below 2100 mm above the floor. Check head clearance, especially outside table areas.');
  for (const other of state.features.filter(item => item.id !== feature.id && item.roomId === room.id)) {
    if (getCeilingFeatureDesign(other.featureId).family === 'false_ceiling') {
      const clearance = fanFalseCeilingClearance(feature, point, other, fitRoomCeilingToWalls(room, walls, defaultHeightMm));
      if (!clearance) warnings.push('A false ceiling occupies this room. Check its relief against the fixture body and suspension in 3D.');
      else if (clearance.gapMm < FAN_INSPECTION_GAP_MM) {
        warnings.push(`Fan blade/body envelope may reach the false ceiling. Increase Fixture drop to at least ${clearance.suggestedDropMm} mm or move it away from the relief, then inspect in 3D. This includes a ${FAN_INSPECTION_GAP_MM} mm visual allowance; mounting and suspension need separate review.`);
      }
    } else {
      const otherPoint = getCeilingFeaturePlanPosition(other, room);
      if (Math.hypot(point[0] - otherPoint[0], point[1] - otherPoint[1]) < radius + ceilingFixtureRadiusMm(other.featureId)) {
        warnings.push(`Footprint may overlap ${getCeilingFeatureDesign(other.featureId).label}; inspect vertical clearance.`);
      }
    }
  }
  return [...new Set(warnings)];
}
