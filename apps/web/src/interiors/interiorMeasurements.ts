export const INTERIOR_MEASUREMENT_UNITS = ['mm', 'ft_in'] as const;

export type InteriorMeasurementUnit =
  (typeof INTERIOR_MEASUREMENT_UNITS)[number];

const MILLIMETRES_PER_INCH = 25.4;
const INCHES_PER_FOOT = 12;
const EIGHTH_INCH_GLYPHS = [
  '',
  '\u215b',
  '\u00bc',
  '\u215c',
  '\u00bd',
  '\u215d',
  '\u00be',
  '\u215e',
] as const;
const FRACTION_VALUES: Readonly<Record<string, number>> = {
  '\u215b': 0.125,
  '\u00bc': 0.25,
  '\u215c': 0.375,
  '\u00bd': 0.5,
  '\u215d': 0.625,
  '\u00be': 0.75,
  '\u215e': 0.875,
};

export interface InteriorMeasurementParseOptions {
  readonly allowNegative?: boolean;
  readonly allowZero?: boolean;
}

function formatMillimetres(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function parseMixedInches(value: string): number | null {
  const match = /^(\d+(?:\.\d+)?)?\s*([\u215b\u00bc\u215c\u00bd\u215d\u00be\u215e])?$/u.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  return Number(match[1] ?? 0) + (FRACTION_VALUES[match[2] ?? ''] ?? 0);
}

function parseFeetAndInches(value: string): number | null {
  const normalized = value
    .trim()
    .replaceAll('\u2032', "'")
    .replaceAll('\u2033', '"');
  const match = /^(-)?\s*(\d+(?:\.\d+)?)\s*'\s*([^"']*)\s*"?$/u.exec(normalized);
  if (!match) return null;
  const feet = Number(match[2]);
  const inches = match[3].trim() === '' ? 0 : parseMixedInches(match[3]);
  if (!Number.isFinite(feet) || inches === null || inches >= INCHES_PER_FOOT) {
    return null;
  }
  const sign = match[1] ? -1 : 1;
  return sign * (feet * INCHES_PER_FOOT + inches) * MILLIMETRES_PER_INCH;
}

export function formatInteriorMeasurement(
  millimetres: number,
  unit: InteriorMeasurementUnit,
): string {
  if (!Number.isFinite(millimetres)) return 'unresolved';
  if (unit === 'mm') return formatMillimetres(millimetres);

  const sign = millimetres < 0 ? '-' : '';
  const totalEighths = Math.round((Math.abs(millimetres) / MILLIMETRES_PER_INCH) * 8);
  let feet = Math.floor(totalEighths / (INCHES_PER_FOOT * 8));
  const remainderEighths = totalEighths - feet * INCHES_PER_FOOT * 8;
  let wholeInches = Math.floor(remainderEighths / 8);
  const eighths = remainderEighths - wholeInches * 8;
  if (wholeInches === INCHES_PER_FOOT) {
    feet += 1;
    wholeInches = 0;
  }
  return `${sign}${feet}\u2032${wholeInches}${EIGHTH_INCH_GLYPHS[eighths]}\u2033`;
}

export function parseInteriorMeasurement(
  value: string,
  unit: InteriorMeasurementUnit,
  { allowNegative = false, allowZero = false }: InteriorMeasurementParseOptions = {},
): number | null {
  const trimmed = value.trim();
  const parsed = unit === 'mm'
    ? /^-?\d+(?:\.\d+)?\s*(?:mm)?$/iu.test(trimmed)
      ? Number(trimmed.replace(/\s*mm$/iu, ''))
      : null
    : parseFeetAndInches(trimmed);
  if (
    parsed === null ||
    !Number.isFinite(parsed) ||
    (!allowNegative && parsed < 0) ||
    (!allowZero && parsed === 0)
  ) {
    return null;
  }
  return Math.round(parsed * 1000) / 1000;
}

export function interiorMeasurementUnitLabel(
  unit: InteriorMeasurementUnit,
): string {
  return unit === 'mm' ? 'mm' : 'ft/in';
}
