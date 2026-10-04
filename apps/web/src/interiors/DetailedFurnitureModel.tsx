import { Html, useGLTF } from '@react-three/drei';
import { Suspense, useMemo, useState } from 'react';
import { AssetBoundary } from './AssetBoundary';
import { normalizeInteriorAsset } from './assetNormalization';
import { detailedAssetUrl, type DetailedAsset } from './detailedAssets';

function LoadedModel({ asset, shadowsEnabled }: { readonly asset: DetailedAsset; readonly shadowsEnabled: boolean }) {
  const { scene } = useGLTF(detailedAssetUrl(asset));
  const instance = useMemo(() => normalizeInteriorAsset(scene, asset.yaw, shadowsEnabled), [asset, scene, shadowsEnabled]);
  // Shared geometry/textures live in the loader cache. Unmounting a preview must
  // not dispose resources still used by placed instances in another canvas.
  return <primitive dispose={null} object={instance} />;
}

export function DetailedFurnitureModel({ asset, shadowsEnabled }: { readonly asset: DetailedAsset; readonly shadowsEnabled: boolean }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <AssetBoundary key={`${asset.kind}:${attempt}`} fallback={
      <Html center position={[0, 0.5, 0]}>
        <div className="asset-load-notice" role="alert">
          <strong>{asset.label} could not load.</strong>
          <button type="button" onClick={() => { useGLTF.clear(detailedAssetUrl(asset)); setAttempt(value => value + 1); }}>Retry model</button>
        </div>
      </Html>
    }>
      <Suspense fallback={<Html center position={[0, 0.5, 0]}><span className="asset-load-notice" role="status">Loading detailed model…</span></Html>}>
        <LoadedModel asset={asset} shadowsEnabled={shadowsEnabled} />
      </Suspense>
    </AssetBoundary>
  );
}
