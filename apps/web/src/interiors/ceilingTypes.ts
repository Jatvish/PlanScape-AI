import type { Room } from '../domain/floorPlan';

export type CeilingFeatureFamily = 'false_ceiling' | 'fan' | 'chandelier';

export const CEILING_FEATURES = [
  { id: 'recessed-tray', family: 'false_ceiling', label: 'Illuminated recessed tray', description: 'Layered ivory tray with a warm brass cove.', defaultDropMm: 140 },
  { id: 'floating-island', family: 'false_ceiling', label: 'Travertine floating island', description: 'Central stone-look island with a champagne reveal.', defaultDropMm: 180 },
  { id: 'geometric-panel', family: 'false_ceiling', label: 'Art Deco geometric ceiling', description: 'Balanced stepped panels with brass geometry.', defaultDropMm: 160 },
  { id: 'coffered-walnut', family: 'false_ceiling', label: 'Walnut coffered ceiling', description: 'Premium walnut beams with ivory inset coffers.', defaultDropMm: 220 },
  { id: 'three-blade-fan', family: 'fan', label: 'Aero walnut fan', description: 'Three sculpted walnut blades and brushed brass motor.', defaultDropMm: 320 },
  { id: 'four-blade-fan', family: 'fan', label: 'Executive four-blade fan', description: 'Four balanced charcoal blades with a warm light.', defaultDropMm: 340 },
  { id: 'palm-leaf-fan', family: 'fan', label: 'Five-blade turbine fan', description: 'Five tapered satin-metal blades with a brushed bronze motor.', defaultDropMm: 360 },
  { id: 'fandelier', family: 'fan', label: 'Crystal fandelier', description: 'Compact fan enclosed by a crystal-lit brass ring.', defaultDropMm: 420 },
  { id: 'ring-chandelier', family: 'chandelier', label: 'Twin halo chandelier', description: 'Two suspended champagne-brass illuminated rings.', defaultDropMm: 650 },
  { id: 'classic-chandelier', family: 'chandelier', label: 'Heritage crystal chandelier', description: 'Curved brass arms, candle lights, and crystal drops.', defaultDropMm: 850 },
  { id: 'pendant-cluster', family: 'chandelier', label: 'Smoked-glass pendant cluster', description: 'Five staggered smoked and amber glass pendants.', defaultDropMm: 750 },
  { id: 'crystal-cascade', family: 'chandelier', label: 'Crystal cascade chandelier', description: 'A descending spiral of illuminated crystal drops.', defaultDropMm: 1000 },
] as const satisfies readonly {
  readonly defaultDropMm: number;
  readonly description: string;
  readonly family: CeilingFeatureFamily;
  readonly id: string;
  readonly label: string;
}[];

export type CeilingFeatureId = (typeof CEILING_FEATURES)[number]['id'];

export interface CeilingFeature {
  readonly dropMm: number;
  readonly featureId: CeilingFeatureId;
  readonly id: string;
  readonly roomId: string;
}

export interface CeilingState {
  readonly features: readonly CeilingFeature[];
}

export const EMPTY_CEILING_STATE: CeilingState = { features: [] };

export function getCeilingFeatureDesign(id: CeilingFeatureId) {
  const design = CEILING_FEATURES.find((item) => item.id === id);
  if (!design) throw new RangeError(`Unknown ceiling feature "${id}".`);
  return design;
}

export function setCeilingFeatureForRoom(
  state: CeilingState,
  roomId: string,
  featureId: CeilingFeatureId,
  dropMm: number,
): CeilingState {
  if (!Number.isFinite(dropMm) || dropMm < 0) throw new RangeError('Ceiling drop must be finite and non-negative.');
  const family = getCeilingFeatureDesign(featureId).family;
  const features = state.features.filter((feature) =>
    feature.roomId !== roomId || getCeilingFeatureDesign(feature.featureId).family !== family,
  );
  return {
    features: [
      ...features,
      { id: `ceiling-${roomId}-${family}`, roomId, featureId, dropMm },
    ].sort((left, right) => left.id.localeCompare(right.id)),
  };
}

export function validateCeilingState(value: unknown, rooms: readonly Room[]): CeilingState {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { features?: unknown }).features)) {
    return EMPTY_CEILING_STATE;
  }
  const roomIds = new Set(rooms.map((room) => room.id));
  const featureIds = new Set<string>(CEILING_FEATURES.map((item) => item.id));
  const valid = (value as { features: unknown[] }).features.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    return typeof record.id === 'string' &&
      typeof record.roomId === 'string' &&
      typeof record.featureId === 'string' &&
      typeof record.dropMm === 'number' &&
      roomIds.has(record.roomId) &&
      featureIds.has(record.featureId) &&
      Number.isFinite(record.dropMm) &&
      record.dropMm >= 0
      ? [{ id: record.id, roomId: record.roomId, featureId: record.featureId as CeilingFeatureId, dropMm: record.dropMm }]
      : [];
  });
  // Normalize legacy files that may contain several designs from one family.
  return valid.reduce(
    (state, feature) => setCeilingFeatureForRoom(state, feature.roomId, feature.featureId, feature.dropMm),
    EMPTY_CEILING_STATE,
  );
}
