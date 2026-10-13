import { describe, expect, it } from 'vitest';
import type { Point2D, Room } from '../domain/floorPlan';
import { fanFalseCeilingClearance, FAN_INSPECTION_GAP_MM } from './fanClearance';
import { ceilingFixtureWarnings } from './ceilingEditing';
import type { CeilingFeature } from './ceilingTypes';
import { DETAILED_FALSE_CEILINGS, DETAILED_FANS } from './premiumCeilingGeometry';

const room: Room = { id: 'test', name: 'Synthetic room', floorElevation: 600, ceilingHeight: 3000,
  polygon: [[1000, 2000], [7000, 2000], [7000, 8000], [1000, 8000]] };
const fan: CeilingFeature = { id: 'fan', roomId: room.id, featureId: 'fandelier', position: [4000, 5000], dropMm: 240 };
const ceiling: CeilingFeature = { id: 'ceiling', roomId: room.id, featureId: 'walnut-slat-island', dropMm: 200 };

describe('fan and fitted-ceiling visual clearance', () => {
  it.each(DETAILED_FANS)('%s warns under deep relief and a suggested drop clears its envelope', id => {
    const current = { ...fan, featureId: id };
    const snapshot = structuredClone({ current, ceiling, room });
    const result = fanFalseCeilingClearance(current, current.position!, ceiling, room)!;
    expect(result.gapMm).toBeLessThan(0);
    const warnings = ceilingFixtureWarnings(current, { features: [current, ceiling] }, room, 3000);
    expect(warnings.join(' ')).toContain(`${result.suggestedDropMm} mm`);
    const lowered = { ...current, dropMm: result.suggestedDropMm };
    expect(fanFalseCeilingClearance(lowered, lowered.position!, ceiling, room)!.gapMm).toBeGreaterThanOrEqual(FAN_INSPECTION_GAP_MM);
    expect(ceilingFixtureWarnings(lowered, { features: [lowered, ceiling] }, room, 3000).join(' ')).not.toMatch(/blade\/body/);
    expect({ current, ceiling, room }).toEqual(snapshot);
  });

  it('checks the relief at the mounting point instead of treating the entire room as a deep panel', () => {
    const cove = { ...ceiling, featureId: 'atelier-cove' as const, dropMm: 220 };
    const current = { ...fan, dropMm: 300 };
    const centre = fanFalseCeilingClearance(current, [4000, 5000], cove, room)!;
    const edge = fanFalseCeilingClearance(current, [1700, 5000], cove, room)!;
    expect(centre.gapMm).toBeGreaterThan(FAN_INSPECTION_GAP_MM);
    expect(edge.gapMm).toBeLessThan(0);
    expect(edge.suggestedDropMm).toBeGreaterThan(centre.suggestedDropMm);
  });

  it('respects the oval recess rather than using the annulus bounding box', () => {
    const oval = { ...ceiling, featureId: 'oval-cove' as const, dropMm: 220 };
    const current = { ...fan, dropMm: 300 };
    expect(fanFalseCeilingClearance(current, [4000, 5000], oval, room)!.gapMm).toBeGreaterThan(20);
    expect(fanFalseCeilingClearance(current, [6500, 5000], oval, room)!.gapMm).toBeLessThan(20);
  });

  it.each(DETAILED_FALSE_CEILINGS)('%s preserves relative clearance across floor/ceiling elevations and room translation', id => {
    const fitted = { ...ceiling, featureId: id };
    const result = fanFalseCeilingClearance(fan, fan.position!, fitted, room)!;
    const translated: Room = { ...room, floorElevation: 1800, ceilingHeight: 3600,
      polygon: room.polygon.map(([x, y]) => [x - 9000, y + 7000] as Point2D) };
    expect(fanFalseCeilingClearance(fan, [-5000, 12000], fitted, translated)).toEqual(result);
    const lower = { ...fan, dropMm: fan.dropMm + 400 };
    expect(fanFalseCeilingClearance(lower, fan.position!, fitted, room)!.gapMm - result.gapMm).toBeCloseTo(400);
  });

  it('retains unknown/manual guidance for legacy ceilings and nonrectangular rooms', () => {
    const legacy = { ...ceiling, featureId: 'floating-island' as const };
    expect(fanFalseCeilingClearance(fan, fan.position!, legacy, room)).toBeNull();
    expect(ceilingFixtureWarnings(fan, { features: [fan, legacy] }, room, 3000).join(' ')).toContain('Check its relief');
    const concave: Room = { ...room, polygon: [[0, 0], [6000, 0], [6000, 2000], [2000, 2000], [2000, 6000], [0, 6000]] };
    expect(fanFalseCeilingClearance(fan, [1000, 1000], ceiling, concave)).toBeNull();
    expect(fanFalseCeilingClearance({ ...fan, featureId: 'beaumont-crystal' }, fan.position!, ceiling, room)).toBeNull();
  });

  it('uses the physical minimum when saved drop is zero, and keeps head-height warnings separate', () => {
    const zero = { ...fan, dropMm: 0 };
    expect(fanFalseCeilingClearance(zero, fan.position!, ceiling, room)).toEqual(fanFalseCeilingClearance(fan, fan.position!, ceiling, room));
    const low = { ...fan, dropMm: 1000 };
    const warnings = ceilingFixtureWarnings(low, { features: [low, ceiling] }, room, 3000).join(' ');
    expect(warnings).toContain('2100 mm'); expect(warnings).not.toContain('blade/body');
  });
});
