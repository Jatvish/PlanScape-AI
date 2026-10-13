import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import type { FloorPlan } from '../domain/floorPlan';
import { PLAYER_BODY_CENTRE_HEIGHT, PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS } from '../controls/playerConstants';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { createDoorThresholdTransforms } from '../geometry/physicsGeometry';
import { createArchitecturalAssemblyLayout } from '../geometry/architecturalAssemblies';
import { EMPTY_DOOR_OPENING_EDITS, applyDoorOpeningEdits, resizeDoorOpening } from './doorOpeningEdits';
import { parseInteriorMeasurement } from './interiorMeasurements';

beforeAll(async () => { await RAPIER.init(); });

describe('resized door aperture and actual walkthrough capsule', () => {
  for (const [name, end] of [['horizontal', [5000, 0]], ['vertical', [0, 5000]], ['diagonal', [3000, 4000]]] as const) {
    it(`${name} door widening clears the capsule while the old jamb blocks that route`, () => {
      const source: FloorPlan = { version: '1.0', units: 'mm', building: { name: 'Synthetic traversal', defaultCeilingHeight: 3000 },
        source: { kind: 'fixture', scaleStatus: 'confirmed' }, rooms: [], diagnostics: [], windows: [], vents: [], wallOpenings: [],
        walls: [{ id: 'wall', start: [0, 0], end: [...end], thickness: 150, height: 3000 }],
        doors: [{ id: 'door', wallId: 'wall', offset: 1500, width: 700, height: 2100, sillHeight: 0 }] };
      const width = parseInteriorMeasurement('3\'6"', 'ft_in')!, height = parseInteriorMeasurement('7\'0"', 'ft_in')!;
      const edited = applyDoorOpeningEdits(source, resizeDoorOpening(source, EMPTY_DOOR_OPENING_EDITS, 'door', width, height));
      // This route uses the newly gained space on the wall-end side.
      const doorway = segmentFloorPlanWalls(edited).doorways[0];
      const x = doorway.position[0], z = doorway.position[2], angle = doorway.rotationY;
      const start = { x: x - Math.sin(angle), y: PLAYER_BODY_CENTRE_HEIGHT, z: z - Math.cos(angle) };
      const velocity = { x: 2 * Math.sin(angle), y: 0, z: 2 * Math.cos(angle) };
      const cast = (plan: FloorPlan) => {
        const layout = segmentFloorPlanWalls(plan), world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
        try {
          for (const box of [...layout.solids, ...createDoorThresholdTransforms(layout.doorways)]) {
            const [w, h, d] = box.dimensions;
            world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
              .setTranslation(...box.position).setRotation({ x: 0, y: Math.sin(box.rotationY / 2), z: 0, w: Math.cos(box.rotationY / 2) }));
          }
          world.updateSceneQueries();
          return world.castShape(start, { x: 0, y: 0, z: 0, w: 1 }, velocity,
            new RAPIER.Capsule(PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS), 1, true)?.toi ?? null;
        } finally { world.free(); }
      };
      expect(cast(source)).not.toBeNull();
      expect(cast(edited)).toBeNull();
      const leaf = createArchitecturalAssemblyLayout([doorway], { doorsOpen: false }).boxes.find(box => box.assemblyKind === 'doorLeaf')!;
      expect(doorway.dimensions[0]).toBeCloseTo(1.0668);
      expect(doorway.dimensions[1]).toBeCloseTo(2.1336);
      expect(leaf.dimensions[0]).toBeCloseTo(doorway.dimensions[0] - .070);
      expect(leaf.position[1] - leaf.dimensions[1] / 2).toBeCloseTo(0);
      expect(source.doors[0].width).toBe(700);
    });
  }
});
