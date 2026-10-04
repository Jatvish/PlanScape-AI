import { Suspense, useEffect, useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import { DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, TextureLoader, Vector2, type Texture } from 'three';
import { AssetBoundary } from './AssetBoundary';
import type { WallFinishId } from './wallFinishTypes';
import { createProceduralWallMaps, wallSurfaceRecipe, wallSurfaceUV } from './wallSurfaceRecipe';

interface Props { readonly finishId: WallFinishId; readonly width: number; readonly height: number; readonly uStartMm: number; readonly vStartMm: number; readonly sourceColorTint?: string }
// Bounded by the catalogue. Clone samplers, but share immutable pixel sources.
const proceduralSources = new Map<WallFinishId, readonly DataTexture[]>();

export function WallSurfaceMaterial(props: Props) {
  const recipe = useMemo(() => wallSurfaceRecipe(props.finishId), [props.finishId]);
  const fallback = <ProceduralWallMaterial {...props} />;
  return recipe.texture ? <AssetBoundary key={props.finishId} fallback={fallback}>
    <Suspense fallback={fallback}><LoadedWallMaterial {...props} textureId={recipe.texture} /></Suspense>
  </AssetBoundary> : fallback;
}

function LoadedWallMaterial(props: Props & { readonly textureId: string }) {
  const urls = useMemo(() => ['color', 'normal', 'roughness'].map(channel =>
    `${import.meta.env.BASE_URL}assets/flooring/${props.textureId}/${channel}.jpg`), [props.textureId]);
  const source = useLoader(TextureLoader, urls);
  const textures = useMemo(() => source.map(texture => texture.clone()), [source]);
  useEffect(() => () => textures.forEach(texture => texture.dispose()), [textures]);
  return <SurfaceMaterial {...props} textures={textures} sourceTint />;
}

function ProceduralWallMaterial(props: Props) {
  const textures = useMemo(() => {
    let source = proceduralSources.get(props.finishId);
    if (!source) {
      const maps = createProceduralWallMaps(props.finishId);
      source = [maps.color, maps.normal, maps.roughness].map(data => {
        const texture = new DataTexture(data, maps.size, maps.size, RGBAFormat);
        texture.generateMipmaps = true; texture.minFilter = LinearMipmapLinearFilter; texture.magFilter = LinearFilter;
        return texture;
      });
      proceduralSources.set(props.finishId, source);
    }
    return source.map(texture => texture.clone());
  }, [props.finishId]);
  useEffect(() => () => textures.forEach(texture => texture.dispose()), [textures]);
  return <SurfaceMaterial {...props} textures={textures} />;
}

function SurfaceMaterial({ textures, sourceTint = false, ...props }: Props & { readonly textures: readonly Texture[]; readonly sourceTint?: boolean }) {
  const { gl } = useThree();
  const recipe = useMemo(() => wallSurfaceRecipe(props.finishId), [props.finishId]);
  useMemo(() => {
    const uv = wallSurfaceUV(props.width, props.height, props.uStartMm, props.vStartMm, recipe.sizeMm);
    textures.forEach((texture, index) => {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.colorSpace = index === 0 ? SRGBColorSpace : NoColorSpace;
      texture.repeat.set(...uv.repeat); texture.offset.set(...uv.offset);
      texture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
    });
  }, [textures, gl, props.width, props.height, props.uStartMm, props.vStartMm, recipe.sizeMm]);
  return <meshPhysicalMaterial color={sourceTint ? props.sourceColorTint ?? recipe.tint : '#ffffff'} map={textures[0]} normalMap={textures[1]}
    normalScale={new Vector2(recipe.normalStrength, recipe.normalStrength)} roughness={recipe.roughness}
    roughnessMap={textures[2]} metalness={recipe.metalness} side={DoubleSide}
    clearcoat={recipe.roughness < 0.4 ? 0.15 : 0} clearcoatRoughness={0.3} />;
}
