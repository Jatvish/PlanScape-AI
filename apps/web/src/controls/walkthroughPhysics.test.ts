import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@react-three/rapier/node_modules/@dimforge/rapier3d-compat';
import { playerDimensions } from './walkthroughSettings';
import { clearCameraDistance } from './thirdPersonCamera';
import { createRoomCeilingColliderMesh } from '../geometry/physicsGeometry';
import { sampleApartment } from '../fixtures/sampleApartment';
import { approachWalkingVelocity, smoothCameraBoom } from './playerMotion';

beforeAll(async () => { await RAPIER.init(); });
describe('actual walkthrough physics', () => {
  it('sweeps a camera sphere before architecture and ignores its player capsule', () => {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    try {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0.9, 0));
      world.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3), body);
      world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 0.1).setTranslation(0, 1, 1.5));
      world.step();
      const distance = clearCameraDistance(world, new RAPIER.Ball(0.14), { x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: 1 }, 3, body);
      expect(distance).toBeCloseTo(1.22, 2);
      expect(clearCameraDistance(world, new RAPIER.Ball(0.14), { x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: -1 }, 3, body)).toBe(3);
      expect(clearCameraDistance(world, new RAPIER.Ball(0.14), { x: 0, y: 1.4, z: 1.4 }, { x: 0, y: 0, z: 1 }, 3, body)).toBe(0);
    } finally { world.free(); }
  });
  it.each([1200, 1778, 2200])('uses physical doorway headers at %i mm, without allowing a taller capsule through', heightMm => {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try {
      const d = playerDimensions(heightMm);
      world.createCollider(RAPIER.ColliderDesc.cuboid(4, 0.1, 4).setTranslation(0, -0.1, 0));
      world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.5, 0.1).setTranslation(0, 2.5, 0));
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true).setTranslation(0, d.bodyCentreHeight, 1));
      world.createCollider(RAPIER.ColliderDesc.capsule(d.capsuleHalfHeight, d.radius).setFriction(0), body);
      for (let i = 0; i < 100; i++) {
        body.setLinvel({ x: 0, y: body.linvel().y, z: -2.4 }, true); world.step();
      }
      if (heightMm > 2000) expect(body.translation().z).toBeGreaterThan(0.3);
      else expect(body.translation().z).toBeLessThan(-1);
      expect(body.translation().y).toBeCloseTo(d.height / 2, 1);
    } finally { world.free(); }
  });
  it('uses actual room ceiling elevation for obstruction even when the ceiling display is hidden', () => {
    const room = { ...sampleApartment.rooms[0], floorElevation: 500, ceilingHeight: 2400 };
    const mesh = createRoomCeilingColliderMesh(room, 3000);
    expect(mesh.vertices.filter((_, i) => i % 3 === 1)).toEqual([2.9, 2.9, 2.9, 2.9]);
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    try {
      world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(mesh.vertices), new Uint32Array(mesh.indices)));
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()); world.step();
      const distance = clearCameraDistance(world, new RAPIER.Ball(0.14), { x: 3, y: 1.5, z: 3 }, { x: 0, y: 1, z: 0 }, 3, body);
      expect(distance).toBeCloseTo(1.22, 2);
    } finally { world.free(); }
  });
  it('blocks a tall person entering a lower-ceiling room at its ceiling edge', () => {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try {
      const d = playerDimensions(2200);
      world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, -0.1, 0));
      const ceiling = createRoomCeilingColliderMesh({ id: 'low', name: 'Low room', floorElevation: 0, ceilingHeight: 2100,
        polygon: [[2000, -3000], [5000, -3000], [5000, 3000], [2000, 3000]] }, 3000);
      world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(ceiling.vertices), new Uint32Array(ceiling.indices)));
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true).setTranslation(1, d.bodyCentreHeight, 0));
      world.createCollider(RAPIER.ColliderDesc.capsule(d.capsuleHalfHeight, d.radius).setFriction(0), body);
      for (let i = 0; i < 100; i++) { body.setLinvel({ x: 2.4, y: body.linvel().y, z: 0 }, true); world.step(); }
      expect(body.translation().x).toBeLessThan(1.9);
      expect(body.translation().y).toBeGreaterThan(1.0);
    } finally { world.free(); }
  });
  it('accelerates smoothly, slides along architecture and brakes without crossing a wall', () => {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try {
      const d = playerDimensions(1778);
      world.createCollider(RAPIER.ColliderDesc.cuboid(10, 0.1, 10).setTranslation(0, -0.1, 0));
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.1, 3, 10).setTranslation(1.5, 1, 0));
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true).setTranslation(0, d.bodyCentreHeight, 0));
      world.createCollider(RAPIER.ColliderDesc.capsule(d.capsuleHalfHeight, d.radius).setFriction(0), body);
      for (let i = 0; i < 120; i++) {
        const velocity = approachWalkingVelocity(body.linvel(), { x: 5 / Math.SQRT2, z: 5 / Math.SQRT2 }, world.timestep);
        body.setLinvel({ ...velocity, y: body.linvel().y }, true); world.step();
        // Keep the capsule's far edge before the wall centre even with the
        // solver's contact tolerance; repeated sprint input cannot cross it.
        expect(body.translation().x + d.radius).toBeLessThan(1.5);
      }
      expect(body.translation().z).toBeGreaterThan(3);
      const start = body.translation().z;
      for (let i = 0; i < 30; i++) {
        const velocity = approachWalkingVelocity(body.linvel(), { x: 0, z: 0 }, world.timestep);
        body.setLinvel({ ...velocity, y: body.linvel().y }, true); world.step();
      }
      expect(Math.hypot(body.linvel().x, body.linvel().z)).toBeLessThan(0.001);
      expect(body.translation().z - start).toBeLessThan(0.35);
    } finally { world.free(); }
  });
  it('keeps the eased follow boom within the real swept camera clearance', () => {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    try {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1, 0));
      const wall = world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 0.1).setTranslation(0, 1, 1.5));
      world.step();
      const pivot = { x: 0, y: 1.4, z: 0 }, direction = { x: 0, y: 0, z: 1 };
      const clear = clearCameraDistance(world, new RAPIER.Ball(0.14), pivot, direction, 3, body);
      expect(smoothCameraBoom(3, clear, 1 / 144)).toBe(clear);
      world.removeCollider(wall, true); world.step();
      const unblocked = clearCameraDistance(world, new RAPIER.Ball(0.14), pivot, direction, 3, body);
      expect(smoothCameraBoom(clear, unblocked, 1 / 144)).toBeLessThan(1.4);
    } finally { world.free(); }
  });
});
