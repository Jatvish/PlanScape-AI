import type { CeilingFeatureId } from './ceilingTypes';

export interface CeilingScenePlacement {
  readonly featureId: CeilingFeatureId;
  readonly dropMm: number;
}
