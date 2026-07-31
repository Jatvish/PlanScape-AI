export const DEFAULT_SHADOWS_ENABLED = false;

export interface ShadowConfiguration {
  readonly directionalLightCastShadow: boolean;
  readonly meshCastShadow: boolean;
  readonly meshReceiveShadow: boolean;
  readonly rendererEnabled: boolean;
}

export function getShadowConfiguration(
  enabled = DEFAULT_SHADOWS_ENABLED,
): ShadowConfiguration {
  return {
    directionalLightCastShadow: enabled,
    meshCastShadow: enabled,
    meshReceiveShadow: enabled,
    rendererEnabled: enabled,
  };
}
