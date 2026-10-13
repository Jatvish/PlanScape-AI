import { PointerLockControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, useBeforePhysicsStep, useRapier, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import { createBuildingCharacterController } from './buildingMovement';
import { PLAYER_BODY_CENTRE_HEIGHT, PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS, PLAYER_EYE_HEIGHT } from '../controls/playerConstants';

export function BuildingWalker({ spawn, minimumY, onElevation }: { readonly spawn: ValidatedPlayerSpawn; readonly minimumY: number; readonly onElevation: (elevation: number) => void }) {
  const { world } = useRapier();
  const camera = useThree(s => s.camera);
  const body = useRef<RapierRigidBody>(null);
  const keys = useRef(new Set<string>());
  const locked = useRef(false);
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const velocityY = useRef(0);
  const lastReport = useRef(0);
  const direction = useRef(new Vector3());
  useEffect(() => {
    const control = createBuildingCharacterController(world);
    controller.current = control;
    camera.rotation.set(0, spawn.headingRadians, 0, 'YXZ');
    const down = (event: KeyboardEvent) => { if (locked.current && ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft'].includes(event.code)) { event.preventDefault(); keys.current.add(event.code); } };
    const up = (event: KeyboardEvent) => { keys.current.delete(event.code); };
    const clear = () => { keys.current.clear(); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); controller.current = null; world.removeCharacterController(control); };
  }, [world, camera, spawn]);
  useBeforePhysicsStep(() => {
    const rb = body.current, control = controller.current;
    if (!rb || !control) return;
    const position = rb.translation();
    if (position.y < minimumY - 3) { rb.setTranslation({ x: spawn.worldFloorPosition[0], y: spawn.worldFloorPosition[1] + PLAYER_BODY_CENTRE_HEIGHT, z: spawn.worldFloorPosition[2] }, true); velocityY.current = 0; return; }
    camera.getWorldDirection(direction.current); direction.current.y = 0; direction.current.normalize();
    const forward = Number(keys.current.has('KeyW')) - Number(keys.current.has('KeyS'));
    const right = Number(keys.current.has('KeyD')) - Number(keys.current.has('KeyA'));
    const length = Math.max(1, Math.hypot(forward, right));
    const speed = locked.current ? (keys.current.has('ShiftLeft') ? 4 : 2.4) / 60 / length : 0;
    const dx = (direction.current.x * forward - direction.current.z * right) * speed;
    const dz = (direction.current.z * forward + direction.current.x * right) * speed;
    velocityY.current = control.computedGrounded() ? -0.5 : Math.max(-15, velocityY.current - 9.81 / 60);
    control.computeColliderMovement(rb.collider(0), { x: dx, y: velocityY.current / 60, z: dz });
    const delta = control.computedMovement();
    rb.setNextKinematicTranslation({ x: position.x + delta.x, y: position.y + delta.y, z: position.z + delta.z });
  });
  useFrame(({ clock }) => {
    const p = body.current?.translation(); if (!p) return;
    camera.position.set(p.x, p.y + PLAYER_EYE_HEIGHT - PLAYER_BODY_CENTRE_HEIGHT, p.z);
    if (clock.elapsedTime - lastReport.current > 0.25) { onElevation((p.y - PLAYER_BODY_CENTRE_HEIGHT) * 1000); lastReport.current = clock.elapsedTime; }
  });
  return <>
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[spawn.worldFloorPosition[0], spawn.worldFloorPosition[1] + PLAYER_BODY_CENTRE_HEIGHT, spawn.worldFloorPosition[2]]}>
      <CapsuleCollider args={[PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS]} />
    </RigidBody>
    <PointerLockControls makeDefault selector=".building-canvas canvas" onLock={() => { locked.current = true; }} onUnlock={() => { locked.current = false; keys.current.clear(); }} />
  </>;
}
