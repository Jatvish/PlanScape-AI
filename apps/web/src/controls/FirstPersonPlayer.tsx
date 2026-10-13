import { Html, PointerLockControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useEffect, useMemo, useRef } from 'react';
import { Group, Vector3 } from 'three';
import { LazyFeature } from '../app/LazyFeature';
import { DEFAULT_WALKTHROUGH, playerDimensions, sampleAvatarTravel, type WalkthroughSettings } from './walkthroughSettings';
import { clearCameraDistance } from './thirdPersonCamera';
import { approachWalkingVelocity, smoothCameraBoom, smoothHeading } from './playerMotion';
import type { AvatarPose } from './WalkingAvatar';
const loadAvatar = () => import('./WalkingAvatar').then(module => ({ default: module.WalkingAvatar }));

import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import {
  PLAYER_CAPSULE_RADIUS,
  type PlayerWorldPosition,
} from './playerConstants';
import { resolvePlayerFallRecovery } from './playerFallRecovery';
import {
  resolvePlayerMovement,
  type PlayerMovementInput,
} from './playerMovement';

interface FirstPersonPlayerProps {
  readonly walkthrough?: WalkthroughSettings;
  readonly onReturnToOverview?: () => void;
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
  walkthrough = DEFAULT_WALKTHROUGH,
  onReturnToOverview = () => undefined,
}: FirstPersonPlayerProps) {
  const dimensions = useMemo(() => playerDimensions(walkthrough.heightMm), [walkthrough.heightMm]);
  const thirdPerson = walkthrough.view === 'thirdPerson';
  const { world, rapier } = useRapier();
  const cameraBall = useMemo(() => new rapier.Ball(0.14), [rapier]);
  const previous = useRef<Vector3 | null>(null);
  const visualBody = useRef<Group>(null);
  const boomDistance = useRef<number | null>(null);
  const travel = useRef({ seconds: 0, distance: 0, speed: 0 });
  const cameraVectors = useRef({ pivot: new Vector3(), direction: new Vector3(), position: new Vector3() });
  const avatarPose = useRef<AvatarPose>({ x: 0, y: 0, z: 0, heading: spawn.headingRadians + Math.PI, speed: 0, active: false, visible: false });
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
    spawn.worldFloorPosition[1] + dimensions.bodyCentreHeight,
    spawn.worldFloorPosition[2],
  ];

  const [spawnX, spawnY, spawnZ] = spawn.worldFloorPosition;
  const spawnHeading = spawn.headingRadians;
  useEffect(() => {
    camera.position.set(
      spawnX, spawnY + dimensions.eyeHeight, spawnZ,
    );
    camera.rotation.set(0, spawnHeading, 0, 'YXZ');
    camera.updateMatrixWorld();
  }, [camera, spawnX, spawnY, spawnZ, spawnHeading, dimensions.eyeHeight]);

  useEffect(() => {
    boomDistance.current = null;
    if (thirdPerson) camera.rotation.set(-0.2, camera.rotation.y, 0, 'YXZ');
  }, [camera, thirdPerson]);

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
      if (document.pointerLockElement && setKey(event.code, true)) {
        event.preventDefault();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (setKey(event.code, false) && document.pointerLockElement) {
        event.preventDefault();
      }
    };
    const onBlur = () => {
      resetMovement(movement.current);
      // Losing focus is an editing/safety stop, not a normal eased key release.
      const body = rigidBody.current;
      if (body) body.setLinvel({ x: 0, y: body.linvel().y, z: 0 }, true);
    };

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

  useBeforePhysicsStep(physicsWorld => {
    const body = rigidBody.current;
    if (!body) {
      return;
    }

    const recovery = resolvePlayerFallRecovery(body.translation().y, spawn, dimensions.bodyCentreHeight);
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
      previous.current = null;
      boomDistance.current = null;
      travel.current = { seconds: 0, distance: 0, speed: 0 };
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

    const velocity = approachWalkingVelocity(currentVelocity,
      { x: direction.x * resolvedMovement.speed, z: direction.z * resolvedMovement.speed }, physicsWorld.timestep);
    body.setLinvel(
      {
        x: velocity.x,
        y: currentVelocity.y,
        z: velocity.z,
      },
      true,
    );
  });

  useFrame(({ clock }, delta) => {
    const body = rigidBody.current;
    if (!body) {
      return;
    }

    const translation = body.translation();
    // Rapier updates this group's parent with interpolated transforms before
    // this frame callback. Raw translation only advances at the 60 Hz physics tick.
    const rendered = cameraVectors.current.position;
    if (visualBody.current) visualBody.current.getWorldPosition(rendered);
    else rendered.set(translation.x, translation.y, translation.z);
    // Recovery is a deliberate teleport. Do not interpolate from the fall back
    // through walls for a frame before Rapier's next interpolation snapshot.
    if (rendered.distanceToSquared(translation) > 0.25) {
      rendered.set(translation.x, translation.y, translation.z);
      previous.current = null;
      travel.current = { seconds: 0, distance: 0, speed: 0 };
      boomDistance.current = null;
    }
    const footY = rendered.y - dimensions.height / 2;
    const pose = avatarPose.current;
    const old = previous.current;
    const distance = old ? Math.hypot(rendered.x - old.x, rendered.z - old.z) : 0;
    travel.current = sampleAvatarTravel(travel.current, distance, delta);
    pose.speed = travel.current.speed;
    if (old && distance > 0.00001) pose.heading = smoothHeading(pose.heading,
      Math.atan2(rendered.x - old.x, rendered.z - old.z), delta);
    pose.x = rendered.x; pose.y = footY; pose.z = rendered.z;
    pose.active = isPointerLocked;
    if (!old) previous.current = new Vector3();
    previous.current!.copy(rendered);
    if (thirdPerson) {
      const { pivot, direction } = cameraVectors.current;
      pivot.set(rendered.x, footY + dimensions.cameraPivotHeight, rendered.z);
      camera.getWorldDirection(direction).negate();
      const clearDistance = clearCameraDistance(world, cameraBall, pivot, direction, dimensions.followDistance, body);
      const distance = smoothCameraBoom(boomDistance.current, clearDistance, delta);
      boomDistance.current = distance;
      camera.position.copy(pivot).addScaledVector(direction, distance);
      pose.visible = distance > 0.65;
    } else {
      camera.position.set(rendered.x, rendered.y + dimensions.eyeHeight - dimensions.bodyCentreHeight, rendered.z);
      pose.visible = false;
    }

    if (clock.elapsedTime - lastPositionReport.current >= 0.1) {
      onPlayerPositionChange({
        x: translation.x,
        y: translation.y,
        z: translation.z,
      });
      lastPositionReport.current = clock.elapsedTime;
    }
  }, -10);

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
        <group ref={visualBody} />
        <CapsuleCollider
          args={[dimensions.capsuleHalfHeight, PLAYER_CAPSULE_RADIUS]}
          friction={0}
          restitution={0}
        />
      </RigidBody>
      {thirdPerson && <LazyFeature load={loadAvatar} label="walking person" layout="scene"
        onCancel={onReturnToOverview} componentProps={{ height: dimensions.height, pose: avatarPose }}
        renderNotice={notice => <Html center>{notice}</Html>} />}
      <PointerLockControls
        enabled={pointerLockEnabled}
        makeDefault
        minPolarAngle={thirdPerson ? Math.PI / 2 - 0.75 : 0}
        maxPolarAngle={thirdPerson ? Math.PI / 2 + 0.9 : Math.PI}
        onLock={() => onPointerLockChange(true)}
        onUnlock={() => onPointerLockChange(false)}
        selector=".scene-panel canvas"
      />
    </>
  );
}
