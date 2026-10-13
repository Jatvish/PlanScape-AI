import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping, Object3D, PCFShadowMap, type WebGLRenderer } from 'three';
import type { FloorPlan } from '../domain/floorPlan';
import type { RoomLookSettings } from './roomLook';
import { createWindowDaylights, type WindowDaylight } from './roomRealismGeometry';
import { MaterialEnvironment } from './MaterialEnvironment';

function configureRenderer(renderer: WebGLRenderer, exposure: number) {
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.needsUpdate = true;
}

function WindowLight({ light, shadows }: { readonly light: WindowDaylight; readonly shadows: boolean }) {
  const target = useMemo(() => {
    const object = new Object3D(); object.position.set(...light.target); return object;
  }, [light.target]);
  return <>
    <primitive object={target} />
    <spotLight name={`window-daylight:${light.id}`} position={light.position} target={target}
      color="#fff1dc" intensity={light.intensity} distance={light.distance} decay={2}
      angle={1.05} penumbra={1} castShadow={shadows}
      shadow-mapSize-width={1024} shadow-mapSize-height={1024}
      shadow-camera-near={0.05} shadow-camera-far={light.distance}
      shadow-radius={3} shadow-bias={-0.0005} shadow-normalBias={0.015} />
  </>;
}

export function RoomLighting({ settings, materialLighting, shadows, centreX, centreZ, span, plan, focusedRoomId }: {
  readonly settings: RoomLookSettings; readonly materialLighting: boolean; readonly shadows: boolean;
  readonly centreX: number; readonly centreZ: number; readonly span: number;
  readonly plan: FloorPlan; readonly focusedRoomId: string | null;
}) {
  const gl = useThree(state => state.gl);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    configureRenderer(gl, settings.exposure);
    invalidate();
  }, [gl, settings.exposure, settings.quality, invalidate]);
  const target = useMemo(() => {
    const object = new Object3D(); object.position.set(centreX, 0, centreZ); return object;
  }, [centreX, centreZ]);
  const daylight = useMemo(() => createWindowDaylights(plan, focusedRoomId), [plan, focusedRoomId]);
  const azimuth = settings.sunAzimuthDegrees * Math.PI / 180;
  const elevation = settings.sunElevationDegrees * Math.PI / 180;
  const distance = Math.max(span * 2.5, 14);
  const detailed = settings.quality === 'presentation';
  return <>
    {materialLighting && <MaterialEnvironment intensity={0.38} />}
    <ambientLight intensity={materialLighting ? 0.13 : 0.85} />
    <hemisphereLight args={['#e8efff', '#a08c72', materialLighting ? 0.32 : 1.25]} />
    <primitive object={target} />
    <directionalLight name="art-directed-sun" target={target} color="#fff1dd"
      intensity={settings.daylight ? 2.4 : 0.35} castShadow={shadows}
      position={[centreX + Math.cos(azimuth) * Math.cos(elevation) * distance,
        Math.sin(elevation) * distance, centreZ + Math.sin(azimuth) * Math.cos(elevation) * distance]}
      shadow-camera-left={-span * 0.85} shadow-camera-right={span * 0.85}
      shadow-camera-top={span * 0.85} shadow-camera-bottom={-span * 0.85}
      shadow-camera-near={0.1} shadow-camera-far={distance + span * 2}
      shadow-bias={-0.0001} shadow-normalBias={0.008}
      shadow-radius={detailed ? 3 : 1}
      shadow-mapSize-width={detailed ? 2048 : 1024} shadow-mapSize-height={detailed ? 2048 : 1024}
    />
    {materialLighting && detailed && settings.daylight && daylight.map(light =>
      <WindowLight key={light.id} light={light} shadows={shadows} />)}
  </>;
}
