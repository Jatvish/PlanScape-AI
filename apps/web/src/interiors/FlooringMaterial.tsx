import { Suspense, useEffect, useMemo } from "react";
import { useLoader, useThree } from "@react-three/fiber";
import {
  Color,
  DataTexture,
  DoubleSide,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  type Texture,
} from "three";
import { AssetBoundary } from "./AssetBoundary";
import { FLOOR_PATTERN_GLSL } from "./floorPattern";
import { getFloorFinishDesign, type FlooringConfig } from "./floorFinishTypes";
const blank = new DataTexture(
  new Uint8Array([255, 255, 255, 255]),
  1,
  1,
  RGBAFormat,
);
blank.needsUpdate = true;
const flatNormal = new DataTexture(
  new Uint8Array([128, 128, 255, 255]),
  1,
  1,
  RGBAFormat,
);
flatNormal.needsUpdate = true;
interface Props {
  readonly finishId: string;
  readonly config: FlooringConfig;
  readonly origin: readonly [number, number];
}
export function FlooringMaterial(props: Props) {
  const d = getFloorFinishDesign(props.finishId);
  const fallback = (
    <meshStandardMaterial
      color={d.color}
      roughness={d.roughness}
      side={DoubleSide}
    />
  );
  return (
    <AssetBoundary key={props.finishId} fallback={fallback}>
      <Suspense fallback={fallback}>
        {d.texture ? (
          <TexturedFloorMaterial {...props} textureId={d.texture} />
        ) : (
          <CompiledFloorMaterial
            {...props}
            textures={[blank, flatNormal, blank]}
          />
        )}
      </Suspense>
    </AssetBoundary>
  );
}
function TexturedFloorMaterial(props: Props & { readonly textureId: string }) {
  const urls = useMemo(
    () =>
      ["color", "normal", "roughness"].map(
        (channel) =>
          `${import.meta.env.BASE_URL}assets/flooring/${props.textureId}/${channel}.jpg`,
      ),
    [props.textureId],
  );
  const textures = useLoader(TextureLoader, urls);
  const { gl } = useThree();
  useMemo(() => {
    textures.forEach((t, i) => {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.colorSpace = i === 0 ? SRGBColorSpace : NoColorSpace;
      t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
    });
  }, [textures, gl]);
  return <CompiledFloorMaterial {...props} textures={textures} />;
}
function CompiledFloorMaterial({
  finishId,
  config: c,
  origin,
  textures,
}: Props & { readonly textures: readonly Texture[] }) {
  const d = getFloorFinishDesign(finishId);
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({
      color: "#ffffff",
      metalness: 0,
      roughness: 1,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uFloorColor: { value: textures[0] },
        uFloorNormal: { value: textures[1] },
        uFloorRoughness: { value: textures[2] },
        uFloorOrigin: {
          value: new Vector2(origin[0] / 1000, origin[1] / 1000),
        },
        uFloorSize: { value: new Vector2(c.widthMm / 1000, c.lengthMm / 1000) },
        uFloorTurn: {
          value: new Vector2(
            Math.cos((c.rotation * Math.PI) / 180),
            Math.sin((c.rotation * Math.PI) / 180),
          ),
        },
        uFloorLayout: {
          value: [
            "grid",
            "offset",
            "herringbone",
            "chevron",
            "continuous",
          ].indexOf(c.layout),
        },
        uFloorWood: { value: d.wood ? 1 : 0 },
        uFloorHasTexture: { value: d.texture ? 1 : 0 },
        uFloorScale: {
          value: new Vector2(
            d.textureScaleMm[0] / 1000,
            d.textureScaleMm[1] / 1000,
          ),
        },
        uFloorTint: { value: new Color(d.color) },
        uFloorGrout: { value: new Color(c.groutColor) },
        uFloorLift: { value: d.id === "wood-light-oak" ? 0.24 : 0 },
        uFloorJoint: { value: c.groutMm / 1000 },
        uFloorNormalStrength: { value: d.normalStrength },
        uFloorFinish: {
          value:
            c.finish === "polished" ? 0.16 : c.finish === "satin" ? 0.39 : 0.78,
        },
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec2 vFloorPlan;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvFloorPlan=vec2(position.x,-position.y);",
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <common>",
        `#include <common>
        varying vec2 vFloorPlan;uniform sampler2D uFloorColor,uFloorNormal,uFloorRoughness;
        uniform vec2 uFloorOrigin,uFloorSize,uFloorTurn,uFloorScale;
        uniform int uFloorLayout;uniform float uFloorWood,uFloorHasTexture,uFloorJoint,uFloorNormalStrength,uFloorFinish,uFloorLift;
        uniform vec3 uFloorTint,uFloorGrout;
        ${FLOOR_PATTERN_GLSL}`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        FloorCell flooringCell=floorCellAt(vFloorPlan-uFloorOrigin);
        float flooringSeed=floorHash(flooringCell.id);
        vec2 flooringUv=flooringCell.grain/uFloorScale+vec2(flooringSeed,floorHash(flooringCell.id+19.))*2.;
        float flooringAA=max(fwidth(flooringCell.edge),.00008);
        float flooringCover=uFloorLayout==4||uFloorJoint==0.?1.:smoothstep(uFloorJoint*.5-flooringAA,uFloorJoint*.5+flooringAA,flooringCell.edge);
        vec3 flooringAlbedo=uFloorHasTexture>.5?texture2D(uFloorColor,flooringUv).rgb:vec3(1.);
        flooringAlbedo=mix(flooringAlbedo,vec3(.82),uFloorLift);
        float flooringVariation=uFloorLayout==4?1.:uFloorWood>.5?mix(.86,1.08,flooringSeed):mix(.97,1.03,flooringSeed);
        diffuseColor.rgb*=mix(uFloorGrout,flooringAlbedo*uFloorTint*flooringVariation,flooringCover);
      `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        `
        float flooringRough=uFloorHasTexture>.5?texture2D(uFloorRoughness,flooringUv).g:.5;
        float roughnessFactor=mix(.93,clamp(uFloorFinish+(flooringRough-.5)*.2,.09,.98),flooringCover);
      `,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_maps>",
        `
        vec3 fn=texture2D(uFloorNormal,flooringUv).xyz*2.-1.;
        vec3 fdx=dFdx(-vViewPosition),fdy=dFdy(-vViewPosition);vec2 fux=dFdx(flooringUv),fuy=dFdy(flooringUv);
        float fdet=fux.x*fuy.y-fux.y*fuy.x;
        vec3 ft=normalize((fdx*fuy.y-fdy*fux.y)*sign(fdet));
        vec3 fb=normalize((-fdx*fuy.x+fdy*fux.x)*sign(fdet));
        normal=normalize(normal*fn.z+(ft*fn.x+fb*fn.y)*uFloorNormalStrength*flooringCover);
        float fh=uFloorLayout==4?0.:smoothstep(uFloorJoint*.5,uFloorJoint*.5+.0015,flooringCell.edge)*.00035;
        normal=floorBump(normal,fh,-vViewPosition);
      `,
      );
    };
    m.customProgramCacheKey = () => "planscape-flooring-v1";
    return m;
  }, [c, d, origin, textures]);
  useEffect(() => () => material.dispose(), [material]);
  return <primitive attach="material" object={material} />;
}
