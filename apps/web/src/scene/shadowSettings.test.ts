import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SHADOWS_ENABLED,
  getShadowConfiguration,
} from './shadowSettings';

describe('getShadowConfiguration', () => {
  it('defaults shadows and all shadow work to off', () => {
    expect(DEFAULT_SHADOWS_ENABLED).toBe(false);
    expect(getShadowConfiguration()).toEqual({
      directionalLightCastShadow: false,
      meshCastShadow: false,
      meshReceiveShadow: false,
      rendererEnabled: false,
    });
  });

  it('restores the renderer, light, and mesh shadow configuration when enabled', () => {
    expect(getShadowConfiguration(true)).toEqual({
      directionalLightCastShadow: true,
      meshCastShadow: true,
      meshReceiveShadow: true,
      rendererEnabled: true,
    });
  });

  it('disables the complete shadow configuration again when toggled off', () => {
    expect(getShadowConfiguration(false)).toEqual({
      directionalLightCastShadow: false,
      meshCastShadow: false,
      meshReceiveShadow: false,
      rendererEnabled: false,
    });
  });
});
