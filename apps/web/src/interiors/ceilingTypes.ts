import type { Room } from '../domain/floorPlan';
import { isCeilingMountInsideRoom } from './ceilingFootprint';
import { hasCeilingLamp, parseFixtureLight, type FixtureLightSettings } from './fixtureLightSettings';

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
  /** Optional for legacy centred saves; plan X/Y in canonical millimetres. */
  readonly position?: readonly [number, number];
  readonly rotationDegrees?: 0 | 90 | 180 | 270;
  /** Decorative illumination only; older projects have no active fixture light. */
  readonly light?: FixtureLightSettings;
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
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const featureIds = new Set<string>(CEILING_FEATURES.map((item) => item.id));
  const valid = (value as { features: unknown[] }).features.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    const family = typeof record.featureId === 'string' && featureIds.has(record.featureId)
      ? getCeilingFeatureDesign(record.featureId as CeilingFeatureId).family : null;
    const room = typeof record.roomId === 'string' ? roomById.get(record.roomId) : undefined;
    const position = record.position;
    const validPosition = position === undefined || (family !== 'false_ceiling' && room &&
      Array.isArray(position) && position.length === 2 && position.every(value => typeof value === 'number' && Number.isFinite(value)) &&
      isCeilingMountInsideRoom(position as [number, number], room));
    const rotation = record.rotationDegrees;
    return typeof record.id === 'string' && record.id.trim().length > 0 &&
      typeof record.roomId === 'string' &&
      typeof record.featureId === 'string' &&
      typeof record.dropMm === 'number' &&
      room !== undefined &&
      featureIds.has(record.featureId) &&
      Number.isFinite(record.dropMm) &&
      record.dropMm >= 0 && validPosition &&
      (rotation === undefined || [0, 90, 180, 270].includes(rotation as number))
      ? [{ id: record.id, roomId: record.roomId, featureId: record.featureId as CeilingFeatureId, dropMm: record.dropMm,
        ...(position === undefined ? {} : { position: [...position as [number, number]] as [number, number] }),
        ...(rotation === undefined ? {} : { rotationDegrees: rotation as CeilingFeature['rotationDegrees'] }),
        ...(record.light === undefined ? {} : { light: parseFixtureLight(record.light) }) }]
      : [];
  });
  // Retain legacy family replacement; independently positioned fixtures have stable unique IDs.
  for (const feature of valid) {
    if (feature.light && !hasCeilingLamp(feature.featureId)) throw new RangeError('This ceiling design has no controllable lamp.');
  }
  const legacy = valid.filter(feature => feature.position === undefined).reduce<CeilingState>((state, feature) => {
    const next = setCeilingFeatureForRoom(state, feature.roomId, feature.featureId, feature.dropMm);
    const canonicalId = `ceiling-${feature.roomId}-${getCeilingFeatureDesign(feature.featureId).family}`;
    return { features: next.features.map(item => item.id === canonicalId ? { ...feature, id: canonicalId } : item) };
  }, EMPTY_CEILING_STATE);
  const ids = new Set(legacy.features.map(feature => feature.id));
  const positioned = valid.filter(feature => {
    if (!feature.position || ids.has(feature.id)) return false;
    ids.add(feature.id); return true;
  });
  return { features: [...legacy.features, ...positioned].sort((a, b) => a.id.localeCompare(b.id)) };
}
