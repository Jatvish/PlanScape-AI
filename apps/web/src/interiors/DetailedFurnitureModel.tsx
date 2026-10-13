import { Html, useGLTF } from '@react-three/drei';
import { Suspense, useMemo, useState } from 'react';
import { AssetBoundary } from './AssetBoundary';
import { normalizeInteriorAsset } from './assetNormalization';
import { detailedAssetUrl, type DetailedAsset } from './detailedAssets';
import { applyBeddingContrast } from './beddingContrast';
import { useShadowRefresh } from '../scene/useShadowRefresh';
import { FailureNotice } from '../ui/FailureNotice';
import { createFailure } from '../ui/failures';

function ModelFailure({ asset, onRetry }: { readonly asset: DetailedAsset; readonly onRetry: () => void }) {
  const [failure] = useState(() => createFailure('furniture-model', 'MODEL_LOAD_FAILED', { resource: asset.kind, message: `${asset.label} could not load.` }));
  return <div className="asset-load-notice"><FailureNotice failure={failure} onRetry={onRetry} retryLabel="Retry model" compact /></div>;
}

function LoadedModel({ asset, shadowsEnabled }: { readonly asset: DetailedAsset; readonly shadowsEnabled: boolean }) {
  const { scene } = useGLTF(detailedAssetUrl(asset));
  const instance = useMemo(() => { const model=normalizeInteriorAsset(scene,asset.yaw,shadowsEnabled);if(asset.family==='Beds')applyBeddingContrast(model,asset.kind);return model; }, [asset, scene, shadowsEnabled]);
  useShadowRefresh(instance);
  // Shared geometry/textures live in the loader cache. Unmounting a preview must
  // not dispose resources still used by placed instances in another canvas.
  return <primitive dispose={null} object={instance} />;
}

export function DetailedFurnitureModel({ asset, shadowsEnabled }: { readonly asset: DetailedAsset; readonly shadowsEnabled: boolean }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <AssetBoundary key={`${asset.kind}:${attempt}`} fallback={
      <Html center position={[0, 0.5, 0]}>
        <ModelFailure asset={asset} onRetry={() => { useGLTF.clear(detailedAssetUrl(asset)); setAttempt(value => value + 1); }} />
      </Html>
    }>
      <Suspense fallback={<Html center position={[0, 0.5, 0]}><span className="asset-load-notice" role="status">Loading detailed model…</span></Html>}>
        <LoadedModel asset={asset} shadowsEnabled={shadowsEnabled} />
      </Suspense>
    </AssetBoundary>
  );
}
