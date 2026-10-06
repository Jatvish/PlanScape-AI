import { useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import type { CeilingFeatureId } from './ceilingTypes';
import { buildPremiumCeiling, disposePremiumCeiling } from './premiumCeilingGeometry';
import { applyPremiumLampEmission, type FixtureLightSettings } from './fixtureLightSettings';

export function PremiumCeilingModel({ featureId, width, depth, drop, light }: {
  readonly featureId: CeilingFeatureId; readonly width: number; readonly depth: number; readonly drop: number;
  readonly light?: FixtureLightSettings;
}) {
  const base = `${import.meta.env.BASE_URL}assets/realism/materials/fine_grained_wood/`;
  const [color, normal, arm] = useTexture([`${base}diffuse.jpg`, `${base}normal.jpg`, `${base}arm.jpg`]);
  const model = useMemo(() => buildPremiumCeiling(featureId, width, depth, drop, { color, normal, arm }), [featureId, width, depth, drop, color, normal, arm]);
  useEffect(() => () => disposePremiumCeiling(model), [model]);
  useEffect(() => { applyPremiumLampEmission(model, light); }, [model, light]);
  return <primitive object={model} dispose={null} />;
}
