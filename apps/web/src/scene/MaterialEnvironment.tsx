import { Environment } from '@react-three/drei';
import { Suspense } from 'react';
import { AssetBoundary } from '../interiors/AssetBoundary';
import { REALISM_ASSET_ROOT } from '../interiors/detailedAssets';

/** Local HDR supplies indirect material response/reflections, not baked GI.
 * Existing direct lighting remains available if the environment fails to load. */
export function MaterialEnvironment({ intensity = 0.65 }: { readonly intensity?: number }) {
  return <AssetBoundary fallback={null}>
    <Suspense fallback={null}>
      <Environment files={`${REALISM_ASSET_ROOT}studio_small_09_1k.hdr`} environmentIntensity={intensity} />
    </Suspense>
  </AssetBoundary>;
}
