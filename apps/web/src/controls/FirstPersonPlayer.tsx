import { PointerLockControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';

import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import {
  PLAYER_BODY_CENTRE_HEIGHT,
  PLAYER_CAPSULE_HALF_HEIGHT,
  PLAYER_CAPSULE_RADIUS,
  PLAYER_EYE_HEIGHT,
  type PlayerWorldPosition,
} from './playerConstants';
import { resolvePlayerFallRecovery } from './playerFallRecovery';
import {
  resolvePlayerMovement,
  type PlayerMovementInput,
} from './playerMovement';

interface FirstPersonPlayerProps {
  readonly isPointerLocked: boolean;
  readonly onPlayerPositionChange: (position: PlayerWorldPosition) => void;
  readonly onPointerLockChange: (locked: boolean) => void;
  readonly pointerLockEnabled: boolean;
  readonly spawn: ValidatedPlayerSpawn;
}

function resetMovement(state: PlayerMovementInput): void {
  state.backward = false;
  state.forward = false;
  state.left = false;
  state.right = false;
  state.sprint = false;
}

export function FirstPersonPlayer({
  isPointerLocked,
  onPlayerPositionChange,
  onPointerLockChange,
  pointerLockEnabled,
  spawn,
}: FirstPersonPlayerProps) {
  const rigidBody = useRef<RapierRigidBody>(null);
  const movement = useRef<PlayerMovementInput>({
    backward: false,
    forward: false,
    left: false,
    right: false,
    sprint: false,
  });
  const lastPositionReport = useRef(Number.NEGATIVE_INFINITY);
  const camera = useThree((state) => state.camera);
  const movementVectors = useRef({
    direction: new Vector3(),
    forward: new Vector3(),
    right: new Vector3(),
  });

  const bodyPosition: [number, number, number] = [
    spawn.worldFloorPosition[0],
    spawn.worldFloorPosition[1] + PLAYER_BODY_CENTRE_HEIGHT,
    spawn.worldFloorPosition[2],
  ];

  useEffect(() => {
    camera.position.set(
      spawn.worldFloorPosition[0],
      spawn.worldFloorPosition[1] + PLAYER_EYE_HEIGHT,
      spawn.worldFloorPosition[2],
    );
    camera.rotation.set(0, spawn.headingRadians, 0, 'YXZ');
    camera.updateMatrixWorld();
  }, [camera, spawn]);

  useEffect(() => {
    const setKey = (code: string, pressed: boolean): boolean => {
      switch (code) {
        case 'KeyW':
          movement.current.forward = pressed;
          return true;
        case 'KeyS':
          movement.current.backward = pressed;
          return true;
        case 'KeyA':
          movement.current.left = pressed;
          return true;
        case 'KeyD':
          movement.current.right = pressed;
          return true;
        case 'ShiftLeft':
          movement.current.sprint = pressed;
          return true;
        default:
          return false;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (setKey(event.code, true)) {
        event.preventDefault();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (setKey(event.code, false)) {
        event.preventDefault();
      }
    };
    const onBlur = () => resetMovement(movement.current);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (!isPointerLocked) {
      resetMovement(movement.current);
    }
  }, [isPointerLocked]);

  useBeforePhysicsStep(() => {
    const body = rigidBody.current;
    if (!body) {
      return;
    }

    const recovery = resolvePlayerFallRecovery(body.translation().y, spawn);
    if (recovery) {
      body.setTranslation(
        {
          x: recovery.position[0],
          y: recovery.position[1],
          z: recovery.position[2],
        },
        true,
      );
      body.setLinvel(
        {
          x: recovery.linearVelocity[0],
          y: recovery.linearVelocity[1],
          z: recovery.linearVelocity[2],
        },
        true,
      );
      body.setAngvel(
        {
          x: recovery.angularVelocity[0],
          y: recovery.angularVelocity[1],
          z: recovery.angularVelocity[2],
        },
        true,
      );
      camera.rotation.set(0, recovery.headingRadians, 0, 'YXZ');
      resetMovement(movement.current);
      return;
    }

    const currentVelocity = body.linvel();
    if (!isPointerLocked) {
      body.setLinvel({ x: 0, y: currentVelocity.y, z: 0 }, true);
      return;
    }

    const { direction, forward, right } = movementVectors.current;

    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() > Number.EPSILON) {
      forward.normalize();
    }

    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    right.y = 0;
    if (right.lengthSq() > Number.EPSILON) {
      right.normalize();
    }

    const resolvedMovement = resolvePlayerMovement(movement.current);

    direction
      .copy(forward)
      .multiplyScalar(resolvedMovement.forwardAxis)
      .addScaledVector(right, resolvedMovement.rightAxis);

    body.setLinvel(
      {
        x: direction.x * resolvedMovement.speed,
        y: currentVelocity.y,
        z: direction.z * resolvedMovement.speed,
      },
      true,
    );
  });

  useFrame(({ clock }) => {
    const body = rigidBody.current;
    if (!body) {
      return;
    }

    const translation = body.translation();
    camera.position.set(
      translation.x,
      translation.y + PLAYER_EYE_HEIGHT - PLAYER_BODY_CENTRE_HEIGHT,
      translation.z,
    );

    if (clock.elapsedTime - lastPositionReport.current >= 0.1) {
      onPlayerPositionChange({
        x: translation.x,
        y: translation.y,
        z: translation.z,
      });
      lastPositionReport.current = clock.elapsedTime;
    }
  });

  return (
    <>
      <RigidBody
        canSleep={false}
        ccd
        colliders={false}
        lockRotations
        position={bodyPosition}
        ref={rigidBody}
        userData={{ entityType: 'player' }}
      >
        <CapsuleCollider
          args={[PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS]}
          friction={0}
          restitution={0}
        />
      </RigidBody>
      <PointerLockControls
        enabled={pointerLockEnabled}
        makeDefault
        onLock={() => onPointerLockChange(true)}
        onUnlock={() => onPointerLockChange(false)}
        selector=".scene-panel canvas"
      />
    </>
  );
}
