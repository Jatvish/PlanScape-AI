import type { Room } from '../domain/floorPlan';
import type { DoorThresholdTransform } from './physicsGeometry';

export type TraversalSupportKind =
  | 'floor-seam-connector'
  | 'floor-wall-seam-connector'
  | 'interstitial-floor-support';

/**
 * A deterministic walkable surface outside normalized room inventory. The
 * same polygon is sent through the existing visual-floor and Rapier trimesh
 * paths. Support surfaces are never eligible spatial-spawn targets.
 */
export interface TraversalSupportSurface extends Room {
  readonly kind: TraversalSupportKind;
  readonly purpose: string;
  readonly replacesDoorThresholdId?: string;
  readonly spawnAllowed: false;
}

export const NO_TRAVERSAL_SUPPORTS: readonly TraversalSupportSurface[] = [];

export function removeReplacedDoorThresholds(
  thresholds: readonly DoorThresholdTransform[],
  supports: readonly TraversalSupportSurface[],
): readonly DoorThresholdTransform[] {
  const replacedDoorIds = new Set(
    supports.flatMap((support) =>
      support.replacesDoorThresholdId
        ? [support.replacesDoorThresholdId]
        : [],
    ),
  );
  return thresholds.filter(
    (threshold) => !replacedDoorIds.has(threshold.doorId),
  );
}
