import type { Room } from '../domain/floorPlan';

export type CeilingFeatureFamily = 'false_ceiling' | 'fan' | 'chandelier';

export const CEILING_FEATURES = [
  { id: 'beaumont-crystal', family: 'chandelier', label: 'Beaumont tiered crystal', description: 'Three graduated bronze crowns with individually faceted crystal drops and concealed warm lamps.', defaultDropMm: 900 },
  { id: 'veneto-glass', family: 'chandelier', label: 'Veneto fluted glass chandelier', description: 'Eight curved amber-glass arms, fluted glass shades, candle lamps and pendant crystals.', defaultDropMm: 850 },
  { id: 'alabaster-linear', family: 'chandelier', label: 'Atelier alabaster chandelier', description: 'Six softly veined carved alabaster lanterns suspended from a satin-bronze dining rail.', defaultDropMm: 750 },
  { id: 'camellia-petal', family: 'chandelier', label: 'Camellia glass blossom', description: 'Layered sculpted champagne-glass petals, a cast bronze centre and warm opal lamps.', defaultDropMm: 650 },
  { id: 'atelier-cove', family: 'false_ceiling', label: 'Atelier layered cove', description: 'Sculpted ivory plaster, recessed warm light, and four inset downlights.', defaultDropMm: 180 },
  { id: 'heritage-coffers', family: 'false_ceiling', label: 'Heritage moulded coffers', description: 'Nine recessed plaster coffers with stepped cornices and bronze downlights.', defaultDropMm: 220 },
  { id: 'walnut-slat-island', family: 'false_ceiling', label: 'Walnut acoustic island', description: 'Real wood-grain slats, black acoustic backing, and integrated linear lights.', defaultDropMm: 160 },
  { id: 'oval-cove', family: 'false_ceiling', label: 'Ellipse sculpted ceiling', description: 'An oval recessed tray with continuous curved moulding and a concealed light reveal.', defaultDropMm: 200 },
  { id: 'recessed-tray', family: 'false_ceiling', label: 'Illuminated recessed tray', description: 'Layered ivory tray with a warm brass cove.', defaultDropMm: 140 },
  { id: 'floating-island', family: 'false_ceiling', label: 'Travertine floating island', description: 'Central stone-look island with a champagne reveal.', defaultDropMm: 180 },
  { id: 'geometric-panel', family: 'false_ceiling', label: 'Art Deco geometric ceiling', description: 'Balanced stepped panels with brass geometry.', defaultDropMm: 160 },
  { id: 'coffered-walnut', family: 'false_ceiling', label: 'Walnut coffered ceiling', description: 'Premium walnut beams with ivory inset coffers.', defaultDropMm: 220 },
  { id: 'three-blade-fan', family: 'fan', label: 'Aero carved walnut fan', description: 'Three swept walnut airfoils, grained PBR wood, vented bronze motor and blade fittings.', defaultDropMm: 360 },
  { id: 'four-blade-fan', family: 'fan', label: 'Executive graphite fan', description: 'Four pitched graphite blades, brushed-metal fittings and a frosted circular light.', defaultDropMm: 380 },
  { id: 'palm-leaf-fan', family: 'fan', label: 'Heritage five-blade fan', description: 'Five broad walnut blades with rounded tips, cast bronze brackets and a ribbed motor.', defaultDropMm: 420 },
  { id: 'fandelier', family: 'fan', label: 'Crystal drum fandelier', description: 'Five compact blades inside a bronze cage with faceted glass prisms and a warm diffuser.', defaultDropMm: 450 },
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
