/** Artist-controlled presentation, not surveyed sun position or a lighting simulation. */
export interface RoomLookSettings {
  readonly quality: 'editing' | 'presentation';
  readonly exposure: number;
  readonly sunAzimuthDegrees: number;
  readonly sunElevationDegrees: number;
  readonly daylight: boolean;
  readonly skirting: boolean;
}

export const DEFAULT_ROOM_LOOK: RoomLookSettings = {
  quality: 'editing', exposure: 1, sunAzimuthDegrees: 135,
  sunElevationDegrees: 38, daylight: true, skirting: false,
};

export function parseRoomLook(value: unknown): RoomLookSettings {
  if (value === undefined) return DEFAULT_ROOM_LOOK;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Room look must be an object.');
  }
  const record = value as Record<string, unknown>;
  const quality = record.quality ?? DEFAULT_ROOM_LOOK.quality;
  if (quality !== 'editing' && quality !== 'presentation') throw new TypeError('Unknown room look quality.');
  const number = (key: 'exposure' | 'sunAzimuthDegrees' | 'sunElevationDegrees', min: number, max: number) => {
    const candidate = record[key] ?? DEFAULT_ROOM_LOOK[key];
    if (typeof candidate !== 'number' || !Number.isFinite(candidate) || candidate < min || candidate > max) {
      throw new RangeError(`${key} must be between ${min} and ${max}.`);
    }
    return candidate;
  };
  const boolean = (key: 'daylight' | 'skirting') => {
    const candidate = record[key] ?? DEFAULT_ROOM_LOOK[key];
    if (typeof candidate !== 'boolean') throw new TypeError(`${key} must be a boolean.`);
    return candidate;
  };
  return { quality, exposure: number('exposure', 0.4, 1.8),
    sunAzimuthDegrees: number('sunAzimuthDegrees', 0, 360),
    sunElevationDegrees: number('sunElevationDegrees', 10, 80),
    daylight: boolean('daylight'), skirting: boolean('skirting') };
}
