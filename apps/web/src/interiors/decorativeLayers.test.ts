import { describe, expect, it } from 'vitest';

import { assignDoorDesign, EMPTY_DOOR_DESIGN_STATE } from './doorDesignTypes';
import { assignFloorFinish, EMPTY_FLOOR_FINISH_STATE } from './floorFinishTypes';
import { CEILING_FEATURES, EMPTY_CEILING_STATE, getCeilingFeatureDesign, setCeilingFeatureForRoom } from './ceilingTypes';

describe('decorative interior layers', () => {
  it('replaces a room floor finish deterministically without altering a room footprint', () => {
    const state = assignFloorFinish(
      assignFloorFinish(EMPTY_FLOOR_FINISH_STATE, 'room-1', 'oak-plank'),
      'room-1',
      'terrazzo',
    );
    expect(state.assignments).toEqual([{ roomId: 'room-1', finishId: 'terrazzo' }]);
  });

  it('replaces a door visual finish without creating structural openings', () => {
    const state = assignDoorDesign(
      assignDoorDesign(EMPTY_DOOR_DESIGN_STATE, 'door-1', 'walnut-panel'),
      'door-1',
      'charcoal-modern',
    );
    expect(state.assignments).toEqual([{ doorId: 'door-1', designId: 'charcoal-modern' }]);
  });

  it('preserves legacy ceilings and offers four additional detailed false ceilings', () => {
    expect(new Set(CEILING_FEATURES.map((feature) => feature.id)).size).toBe(20);
    expect(CEILING_FEATURES.filter((feature) => feature.family === 'false_ceiling')).toHaveLength(8);
    expect(CEILING_FEATURES.filter((feature) => feature.family === 'fan')).toHaveLength(4);
    expect(CEILING_FEATURES.filter((feature) => feature.family === 'chandelier')).toHaveLength(8);
    expect(CEILING_FEATURES.every((feature) => feature.description.length > 20)).toBe(true);
  });

  it('replaces only the selected room and family instead of stacking the same generic model', () => {
    const withFan = setCeilingFeatureForRoom(EMPTY_CEILING_STATE, 'living', 'three-blade-fan', 320);
    const withChandelier = setCeilingFeatureForRoom(withFan, 'living', 'classic-chandelier', 850);
    const replacedFan = setCeilingFeatureForRoom(withChandelier, 'living', 'fandelier', 420);

    expect(replacedFan.features).toHaveLength(2);
    expect(replacedFan.features.map((feature) => getCeilingFeatureDesign(feature.featureId).family)).toEqual([
      'chandelier',
      'fan',
    ]);
    expect(replacedFan.features.find((feature) => getCeilingFeatureDesign(feature.featureId).family === 'fan')?.featureId).toBe('fandelier');
  });
});
