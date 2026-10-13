import { ShapeUtils, Vector2 } from 'three';
import type { Point2D, Room } from '../domain/floorPlan';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { createDoorThresholdTransforms } from '../geometry/physicsGeometry';
import { validatePlayerSpawnAgainstSceneGeometry } from '../geometry/playerSpawnCatalog';
import { isPointStrictlyInsideRoom, type ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import { roomInteriorPoint } from '../geometry/roomInteriorPoint';
import type { WallTransform } from '../geometry/wallTransform';
import { alignedStorey, stairFootprint, stairLayout, stairPoint, stairRoom, type BuildingModel, type Storey, type StraightStair } from './buildingModel';

export interface BuildingBox extends WallTransform { readonly id: string; readonly storeyId: string; readonly kind: 'wall' | 'step' | 'guard' | 'threshold' }
export interface BuildingSurface { readonly id: string; readonly storeyId: string; readonly kind: 'floor' | 'ceiling'; readonly vertices: Float32Array; readonly indices: Uint32Array }
export interface BuildingGeometry { readonly boxes: readonly BuildingBox[]; readonly surfaces: readonly BuildingSurface[] }

export function surfaceWithHoles(storey: Storey, room: Room, holes: readonly (readonly Point2D[])[], ceiling: boolean): BuildingSurface {
  const contour = room.polygon.map(([x, y]) => new Vector2(x / 1000, y / 1000));
  const rings = holes.map(hole => hole.map(([x, y]) => new Vector2(x / 1000, y / 1000)));
  const elevation = (storey.elevationMm + (ceiling ? room.ceilingHeight ?? storey.plan.building.defaultCeilingHeight : 0)) / 1000;
  const vertices = new Float32Array([...contour, ...rings.flat()].flatMap(p => [p.x, elevation, p.y]));
  const triangles = ShapeUtils.triangulateShape(contour, rings);
  // Consistent upward normals on floors, downward on ceilings, independent of source winding.
  const indices = new Uint32Array(triangles.flatMap(([a, b, c]) => {
    const normalY = (vertices[b * 3 + 2] - vertices[a * 3 + 2]) * (vertices[c * 3] - vertices[a * 3]) - (vertices[b * 3] - vertices[a * 3]) * (vertices[c * 3 + 2] - vertices[a * 3 + 2]);
    return (normalY > 0) !== ceiling ? [a, b, c] : [a, c, b];
  }));
  return { id: `${storey.id}/${room.id}/${ceiling ? 'ceiling' : 'floor'}`, storeyId: storey.id, kind: ceiling ? 'ceiling' : 'floor', vertices, indices };
}

export function stairBoxes(building: BuildingModel, stair: StraightStair): readonly BuildingBox[] {
  const lower = building.storeys.find(s => s.id === stair.lowerStoreyId)!;
  const upper = building.storeys.find(s => s.id === stair.upperStoreyId)!;
  const rise = (upper.elevationMm - lower.elevationMm) / stair.risers;
  const layout = stairLayout(stair);
  const boxes: BuildingBox[] = [];
  function box(id: string, p: Point2D, direction: number, y: number, width: number, height: number, depth: number, kind: BuildingBox['kind'], storeyId = lower.id) {
    boxes.push({ id: `${stair.id}/${id}`, storeyId, kind, position: [p[0] / 1000, y / 1000, p[1] / 1000], dimensions: [width / 1000, height / 1000, depth / 1000], rotationY: direction * Math.PI / 180 });
  }
  for (const flight of layout.flights) {
    const tread = flight.runMm / flight.risers;
    for (let i = 0; i < flight.risers; i++) {
      const index = flight.riserStart + i, height = (index + 1) * rise;
      const top = lower.elevationMm + height;
      // Every visible riser is the actual physics solid; no hidden ramp bridges the landing.
      box(`step-${index}`, stairPoint(flight, 0, (i + 0.5) * tread), flight.direction, lower.elevationMm + height / 2, flight.widthMm, height, tread, 'step');
      for (const side of [-1, 1]) box(`rail-${index}-${side}`, stairPoint(flight, side * (flight.widthMm / 2 + 30), (i + 0.5) * tread), flight.direction, top + 550, 60, 1100, tread, 'guard');
    }
  }
  if (layout.landing) {
    const landing = layout.landing, height = landing.riserIndex * rise;
    box('landing', landing.centre, landing.direction, lower.elevationMm + height / 2, landing.widthMm, height, landing.depthMm, 'step');
    const first = layout.flights[0], second = layout.flights[1];
    const ports: readonly (readonly [Point2D, Point2D])[] = [
      [stairPoint(first, -first.widthMm / 2, first.runMm), stairPoint(first, first.widthMm / 2, first.runMm)],
      [stairPoint(second, -second.widthMm / 2, 0), stairPoint(second, second.widthMm / 2, 0)],
    ];
    polygonGuards(landing.polygon, ports, 'landing-guard', lower.elevationMm + height, lower.id);
  }
  // The upper-floor cutout follows the same union as the surfaces. Its only open edge is the exit.
  polygonGuards(layout.outline, [layout.upperExit], 'upper-guard', upper.elevationMm, upper.id);
  return boxes;

  function polygonGuards(polygon: readonly Point2D[], ports: readonly (readonly [Point2D, Point2D])[], prefix: string, floor: number, storeyId: string) {
    const winding = Math.sign(polygon.reduce((area, p, i) => {
      const q = polygon[(i + 1) % polygon.length];
      return area + p[0] * q[1] - q[0] * p[1];
    }, 0));
    polygon.forEach((a, edge) => {
      const b = polygon[(edge + 1) % polygon.length], dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
      if (length < 1e-6) return;
      let sections: readonly (readonly [number, number])[] = [[0, 1]];
      for (const [p, q] of ports) {
        // Subtract only collinear entry/exit segments, including ports occupying part of an edge.
        if (Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) > 1e-5 || Math.abs(dx * (q[1] - a[1]) - dy * (q[0] - a[0])) > 1e-5) continue;
        const t = (point: Point2D) => ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (length * length);
        const from = Math.max(0, Math.min(t(p), t(q))), to = Math.min(1, Math.max(t(p), t(q)));
        if (to <= from) continue;
        sections = sections.flatMap(([start, end]): readonly (readonly [number, number])[] => to <= start || from >= end ? [[start, end]] : [
          ...(from > start ? [[start, from] as const] : []), ...(to < end ? [[to, end] as const] : []),
        ]);
      }
      sections.forEach(([start, end], section) => {
        if ((end - start) * length < 1e-6) return;
        const onPort = (point: Point2D) => ports.some(([p, q]) => {
          const vx = q[0] - p[0], vy = q[1] - p[1], px = point[0] - p[0], py = point[1] - p[1];
          return Math.abs(vx * py - vy * px) < 1e-5 && px * vx + py * vy >= -1e-5 && px * vx + py * vy <= vx * vx + vy * vy + 1e-5;
        });
        // Meet adjacent closed guards at their outside corners, without narrowing either port.
        const guardStart = start === 0 && !onPort(a) ? start - 60 / length : start;
        const guardEnd = end === 1 && !onPort(b) ? end + 60 / length : end;
        const t = (guardStart + guardEnd) / 2;
        // Put the 60 mm solid guard outside the walkable polygon, matching flight-side guards.
        const p: Point2D = [a[0] + dx * t + winding * dy / length * 30, a[1] + dy * t - winding * dx / length * 30];
        box(`${prefix}-${edge}-${section}`, p, Math.atan2(dx, dy) * 180 / Math.PI, floor + 550, 60, 1100, (guardEnd - guardStart) * length, 'guard', storeyId);
      });
    });
  }
}

export function buildBuildingGeometry(building: BuildingModel): BuildingGeometry {
  const boxes: BuildingBox[] = [], surfaces: BuildingSurface[] = [];
  for (const source of building.storeys) {
    const storey = alignedStorey(source);
    const layout = segmentFloorPlanWalls(storey.plan);
    for (const solid of layout.solids) boxes.push({ ...solid, id: `${storey.id}/${solid.id}`, storeyId: storey.id, kind: 'wall', position: [solid.position[0], solid.position[1] + storey.elevationMm / 1000, solid.position[2]] });
    for (const solid of createDoorThresholdTransforms(layout.doorways)) boxes.push({ ...solid, id: `${storey.id}/${solid.id}`, storeyId: storey.id, kind: 'threshold', position: [solid.position[0], solid.position[1] + storey.elevationMm / 1000, solid.position[2]] });
    for (const room of storey.plan.rooms) for (const ceiling of [false, true]) {
      const holes = building.stairs.filter(s => (ceiling ? s.lowerStoreyId : s.upperStoreyId) === storey.id && stairRoom(storey, s)?.id === room.id).map(s => stairFootprint(s));
      surfaces.push(surfaceWithHoles(storey, room, holes, ceiling));
    }
  }
  for (const stair of building.stairs) boxes.push(...stairBoxes(building, stair));
  return { boxes, surfaces };
}

export function buildingSpawn(building: BuildingModel, storeyId: string, point: Point2D): ValidatedPlayerSpawn {
  const source = building.storeys.find(s => s.id === storeyId);
  if (!source) throw new Error('Select a floor first.');
  const storey = alignedStorey(source);
  const room = storey.plan.rooms.find(r => isPointStrictlyInsideRoom(point, r));
  if (!room) throw new Error('Choose a point inside a room.');
  for (const stair of building.stairs.filter(s => [s.lowerStoreyId, s.upperStoreyId].includes(storeyId))) {
    // Include the capsule radius around voids, steps, and side/end guards.
    const outline = stairFootprint(stair);
    const nearEdge = outline.some((a, i) => {
      const b = outline[(i + 1) % outline.length], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(point[0] - a[0] - dx * t, point[1] - a[1] - dy * t) <= 425;
    });
    if (isPointStrictlyInsideRoom(point, { polygon: outline } as Room) || nearEdge) throw new Error('Choose a start away from the stairs and stairwell edge.');
  }
  const target = roomInteriorPoint(room);
  const headingRadians = Math.atan2(point[0] - target[0], point[1] - target[1]);
  const spawn = validatePlayerSpawnAgainstSceneGeometry(storey.plan, { point, roomId: room.id, headingRadians }, 400);
  return { ...spawn, worldFloorPosition: [spawn.worldFloorPosition[0], storey.elevationMm / 1000, spawn.worldFloorPosition[2]] };
}
