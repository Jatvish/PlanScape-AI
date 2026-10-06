import { Color, MeshStandardMaterial, type Group } from 'three';
import type { CeilingFeatureId } from './ceilingTypes';

export interface FixtureLightSettings {
  readonly enabled: boolean;
  readonly brightnessPercent: number;
  readonly temperatureKelvin: number;
}

export const DEFAULT_FIXTURE_LIGHT: FixtureLightSettings = { enabled: false, brightnessPercent: 100, temperatureKelvin: 3000 };

export function hasCeilingLamp(id: CeilingFeatureId): boolean {
  return ['beaumont-crystal', 'veneto-glass', 'alabaster-linear', 'camellia-petal',
    'ring-chandelier', 'classic-chandelier', 'pendant-cluster', 'crystal-cascade', 'four-blade-fan', 'fandelier'].includes(id);
}

export function parseFixtureLight(value: unknown): FixtureLightSettings {
  if (!value || typeof value !== 'object') throw new TypeError('Fixture light settings must be an object.');
  const record = value as Record<string, unknown>;
  if (typeof record.enabled !== 'boolean' || typeof record.brightnessPercent !== 'number' ||
    !Number.isFinite(record.brightnessPercent) || record.brightnessPercent < 0 || record.brightnessPercent > 200 ||
    typeof record.temperatureKelvin !== 'number' || !Number.isFinite(record.temperatureKelvin) ||
    record.temperatureKelvin < 2000 || record.temperatureKelvin > 6500) {
    throw new RangeError('Fixture light requires on/off, brightness from 0–200%, and colour temperature from 2000–6500 K.');
  }
  return { enabled: record.enabled, brightnessPercent: record.brightnessPercent, temperatureKelvin: record.temperatureKelvin };
}

/** Authored colour approximation, not a calibrated spectral/photometric model. */
export function fixtureLightColour(kelvin: number): string {
  const stops = [[2000, 255, 155, 66], [3000, 255, 201, 143], [4000, 255, 225, 195], [6500, 248, 248, 255]];
  const temperature = Math.max(2000, Math.min(6500, kelvin));
  const upperIndex = stops.findIndex(stop => stop[0] >= temperature);
  const upper = stops[upperIndex]; const lower = stops[Math.max(0, upperIndex - 1)];
  const t = upper[0] === lower[0] ? 0 : (temperature - lower[0]) / (upper[0] - lower[0]);
  return `#${[1, 2, 3].map(index => Math.round(lower[index] + (upper[index] - lower[index]) * t).toString(16).padStart(2, '0')).join('')}`;
}

export function fixtureEmission(settings?: FixtureLightSettings): { colour: string; intensity: number } {
  return settings ? { colour: fixtureLightColour(settings.temperatureKelvin),
    intensity: settings.enabled ? 1.7 * settings.brightnessPercent / 100 : 0 }
    : { colour: '#ffd49a', intensity: 1.7 }; // Catalogue previews retain their warm demonstration light.
}

/** Change instance-owned diffuser materials without rebuilding meshes or disposing shared textures. */
export function applyPremiumLampEmission(model: Group, settings?: FixtureLightSettings): void {
  const emission = fixtureEmission(settings);
  for (const material of model.userData.ownedMaterials as unknown[]) {
    if (material instanceof MeshStandardMaterial && material.name === 'warm opal diffuser') {
      material.emissive.copy(new Color(emission.colour)); material.emissiveIntensity = emission.intensity;
    }
  }
}
