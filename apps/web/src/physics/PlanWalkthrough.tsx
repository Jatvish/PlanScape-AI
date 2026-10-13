import { Physics } from '@react-three/rapier';
import { FirstPersonPlayer } from '../controls/FirstPersonPlayer';
import type { WalkthroughSettings } from '../controls/walkthroughSettings';
import type { PlayerWorldPosition } from '../controls/playerConstants';
import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import { BuildingColliders } from './BuildingColliders';
import type { ComponentProps } from 'react';

interface Props extends ComponentProps<typeof BuildingColliders> {
  readonly walkthrough?: WalkthroughSettings;
  readonly onReturnToOverview: () => void;
  readonly spawn: ValidatedPlayerSpawn;
  readonly isPointerLocked: boolean;
  readonly pointerLockEnabled: boolean;
  readonly onPlayerPositionChange: (position: PlayerWorldPosition) => void;
  readonly onPointerLockChange: (locked: boolean) => void;
}

/** Same deterministic collider descriptors and player; loaded only on walk entry. */
export function PlanWalkthrough({ walkthrough, onReturnToOverview, spawn, isPointerLocked, pointerLockEnabled, onPlayerPositionChange, onPointerLockChange, ...colliders }: Props) {
  return <Physics gravity={[0, -9.81, 0]} interpolate timeStep={1 / 60} updatePriority={-20}>
    <BuildingColliders {...colliders} />
    <FirstPersonPlayer walkthrough={walkthrough} onReturnToOverview={onReturnToOverview} spawn={spawn} isPointerLocked={isPointerLocked} pointerLockEnabled={pointerLockEnabled}
      onPlayerPositionChange={onPlayerPositionChange} onPointerLockChange={onPointerLockChange} />
  </Physics>;
}
