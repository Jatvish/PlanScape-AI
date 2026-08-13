import { describe, expect, it } from 'vitest';

import {
  formatInteriorMeasurement,
  parseInteriorMeasurement,
} from './interiorMeasurements';

describe('interior measurement units', () => {
  it('formats canonical millimetres as feet and inches without changing storage', () => {
    expect(formatInteriorMeasurement(3352.8, 'ft_in')).toBe('11\u20320\u2033');
    expect(formatInteriorMeasurement(1600, 'mm')).toBe('1600');
  });

  it('accepts ASCII or Unicode feet/inches and stores millimetres', () => {
    expect(parseInteriorMeasurement("5'10\"", 'ft_in')).toBeCloseTo(1778);
    expect(parseInteriorMeasurement('13\u20327\u00bd\u2033', 'ft_in')).toBeCloseTo(4152.9);
    expect(parseInteriorMeasurement('900 mm', 'mm')).toBe(900);
  });

  it('permits signed plan coordinates but rejects invalid furniture dimensions', () => {
    expect(parseInteriorMeasurement("-2'0\"", 'ft_in', { allowNegative: true, allowZero: true })).toBeCloseTo(-609.6);
    expect(parseInteriorMeasurement('0', 'mm')).toBeNull();
    expect(parseInteriorMeasurement("1'12\"", 'ft_in')).toBeNull();
  });
});
