import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Shape, Group, Plane, Vector2, Vector3 } from 'three';
import { useThree } from '@react-three/fiber';

import type { FloorPlan } from '../domain/floorPlan';
import { mmToWorld } from '../geometry/scale';
import { getCeilingFeatureDesign, type CeilingFeatureId, type CeilingState } from './ceilingTypes';
import { PremiumCeilingModel } from './PremiumCeilingModel';
import { isDetailedCeiling } from './premiumCeilingGeometry';
import { AssetBoundary } from './AssetBoundary';
import { fitRoomCeilingToWalls } from '../geometry/surfaceSeams';
import { getCeilingFeaturePositionY } from './ceilingPlacement';
import { getCeilingFeaturePlanPosition } from './ceilingEditing';
import { worldToMm } from '../geometry/scale';
import { DEFAULT_FIXTURE_LIGHT, fixtureEmission, hasCeilingLamp, type FixtureLightSettings } from './fixtureLightSettings';
import { CeilingPlacementSurface } from './CeilingPlacementSurface';
import type { CeilingScenePlacement } from './ceilingScenePlacement';
import { isRectangularRoom } from '../geometry/roomInteriorPoint';

export interface CeilingInteraction {
  readonly enabled: boolean; readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onMove: (id: string, position: readonly [number, number]) => void;
  readonly onDragStart: (id: string) => void; readonly onDragEnd: () => void;
  readonly placement?: CeilingScenePlacement | null;
  readonly placementSurface?: 'floor' | 'ceiling';
  readonly onPlace?: (point: readonly [number, number]) => void;
}

const IVORY = '#e9e2d4';
const WARM_WHITE = '#fff1c2';
const BRASS = '#b99655';
const WALNUT = '#4c3023';
const CHARCOAL = '#303737';

function Box({ args, color, metalness = 0.05, position = [0, 0, 0], roughness = 0.66, rotation = [0, 0, 0] }: {
  readonly args: readonly [number, number, number];
  readonly color: string;
  readonly metalness?: number;
  readonly position?: readonly [number, number, number];
  readonly roughness?: number;
  readonly rotation?: readonly [number, number, number];
}) {
  return <mesh position={position} rotation={rotation}><boxGeometry args={[...args]} /><meshStandardMaterial color={color} metalness={metalness} roughness={roughness} /></mesh>;
}

function FalseCeilingModel({ depth, featureId, width }: { readonly depth: number; readonly featureId: CeilingFeatureId; readonly width: number }) {
  const border = Math.max(0.12, Math.min(width, depth) * 0.1);
  if (featureId === 'recessed-tray') {
    return <group>
      <Box args={[width, 0.09, border]} color={IVORY} position={[0, 0, -depth / 2 + border / 2]} />
      <Box args={[width, 0.09, border]} color={IVORY} position={[0, 0, depth / 2 - border / 2]} />
      <Box args={[border, 0.09, depth - border * 2]} color={IVORY} position={[-width / 2 + border / 2, 0, 0]} />
      <Box args={[border, 0.09, depth - border * 2]} color={IVORY} position={[width / 2 - border / 2, 0, 0]} />
      <Box args={[width - border * 2.2, 0.025, 0.035]} color={BRASS} metalness={0.75} position={[0, -0.052, -depth / 2 + border * 1.25]} />
      <Box args={[width - border * 2.2, 0.025, 0.035]} color={BRASS} metalness={0.75} position={[0, -0.052, depth / 2 - border * 1.25]} />
    </group>;
  }
  if (featureId === 'floating-island') {
    return <group>
      <Box args={[width * 0.68, 0.12, depth * 0.58]} color="#c6b79f" position={[0, 0, 0]} roughness={0.82} />
      <Box args={[width * 0.74, 0.025, depth * 0.64]} color={BRASS} metalness={0.68} position={[0, 0.072, 0]} />
      <Box args={[width * 0.58, 0.02, depth * 0.48]} color={WARM_WHITE} position={[0, -0.071, 0]} roughness={0.35} />
    </group>;
  }
  if (featureId === 'geometric-panel') {
    return <group>
      <Box args={[width * 0.72, 0.08, depth * 0.26]} color={IVORY} position={[0, 0, 0]} rotation={[0, Math.PI / 4, 0]} />
      <Box args={[width * 0.72, 0.08, depth * 0.26]} color="#b9aa92" position={[0, -0.02, 0]} rotation={[0, -Math.PI / 4, 0]} />
      <mesh position={[0, -0.065, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[Math.min(width, depth) * 0.23, 0.025, 10, 48]} /><meshStandardMaterial color={BRASS} metalness={0.78} roughness={0.28} /></mesh>
    </group>;
  }
  const columns = 3;
  const rows = 3;
  return <group>
    <Box args={[width * 0.82, 0.04, depth * 0.82]} color={IVORY} position={[0, 0.025, 0]} />
    {Array.from({ length: columns + 1 }, (_, index) => <Box args={[0.07, 0.12, depth * 0.82]} color={WALNUT} key={`v-${index}`} position={[-width * 0.41 + width * 0.82 * index / columns, -0.025, 0]} roughness={0.54} />)}
    {Array.from({ length: rows + 1 }, (_, index) => <Box args={[width * 0.82, 0.12, 0.07]} color={WALNUT} key={`h-${index}`} position={[0, -0.025, -depth * 0.41 + depth * 0.82 * index / rows]} roughness={0.54} />)}
  </group>;
}

function FanBlade({ angle, color, fiveBlade, length, width }: { readonly angle: number; readonly color: string; readonly fiveBlade: boolean; readonly length: number; readonly width: number }) {
  const taperedBlade = useMemo(() => {
    const tipWidth = width * 0.58;
    return new Shape()
      .moveTo(0, -width * 0.34)
      .lineTo(length * 0.72, -width / 2)
      .quadraticCurveTo(length, -tipWidth / 2, length, 0)
      .quadraticCurveTo(length, tipWidth / 2, length * 0.72, width / 2)
      .lineTo(0, width * 0.34)
      .quadraticCurveTo(-width * 0.12, 0, 0, -width * 0.34);
  }, [length, width]);
  return (
    <group rotation={[0, angle, 0]}>
      {fiveBlade ? (
        <mesh position={[0.16, -0.055, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <extrudeGeometry args={[taperedBlade, { depth: 0.035, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.012, bevelThickness: 0.012 }]} />
          <meshStandardMaterial color={color} metalness={0.28} roughness={0.28} />
        </mesh>
      ) : (
        <mesh position={[length / 2 + 0.16, -0.035, 0]} rotation={[0, 0.11, 0]}>
          <boxGeometry args={[length, 0.04, width]} />
          <meshStandardMaterial color={color} roughness={0.42} />
        </mesh>
      )}
    </group>
  );
}

function FanModel({ featureId }: { readonly featureId: CeilingFeatureId }) {
  const bladeCount = featureId === 'three-blade-fan' ? 3 : featureId === 'four-blade-fan' ? 4 : featureId === 'palm-leaf-fan' ? 5 : 4;
  const bladeColor = featureId === 'four-blade-fan' ? CHARCOAL : featureId === 'palm-leaf-fan' ? '#7c776e' : featureId === 'fandelier' ? '#69523c' : WALNUT;
  return <group>
    <mesh position={[0, 0.33, 0]}><cylinderGeometry args={[0.12, 0.12, 0.035, 24]} /><meshStandardMaterial color={BRASS} metalness={0.8} roughness={0.26} /></mesh>
    <mesh position={[0, 0.14, 0]}><cylinderGeometry args={[0.035, 0.035, 0.38, 16]} /><meshStandardMaterial color={BRASS} metalness={0.8} roughness={0.26} /></mesh>
    <mesh position={[0, -0.03, 0]}><cylinderGeometry args={[0.18, 0.13, 0.18, 24]} /><meshStandardMaterial color={featureId === 'four-blade-fan' ? '#222827' : BRASS} metalness={0.7} roughness={0.3} /></mesh>
    {Array.from({ length: bladeCount }, (_, index) => <FanBlade angle={index * Math.PI * 2 / bladeCount} color={bladeColor} fiveBlade={featureId === 'palm-leaf-fan'} key={index} length={featureId === 'palm-leaf-fan' ? 0.88 : 0.82} width={featureId === 'palm-leaf-fan' ? 0.21 : featureId === 'four-blade-fan' ? 0.18 : 0.15} />)}
    {(featureId === 'four-blade-fan' || featureId === 'fandelier') && <mesh position={[0, -0.13, 0]}><sphereGeometry args={[0.17, 24, 14]} /><meshStandardMaterial color={WARM_WHITE} emissive="#ffd77c" emissiveIntensity={0.55} roughness={0.25} /></mesh>}
    {featureId === 'fandelier' && <group>{Array.from({ length: 12 }, (_, index) => { const angle = index * Math.PI / 6; return <mesh key={index} position={[Math.cos(angle) * 0.25, -0.15, Math.sin(angle) * 0.25]}><octahedronGeometry args={[0.045]} /><meshPhysicalMaterial color="#f7ead1" transmission={0.4} roughness={0.15} /></mesh>; })}<mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.28, 0.025, 8, 36]} /><meshStandardMaterial color={BRASS} metalness={0.85} /></mesh></group>}
  </group>;
}

function ChandelierModel({ featureId, light }: { readonly featureId: CeilingFeatureId; readonly light?: FixtureLightSettings }) {
  const emission = fixtureEmission(light);
  if (featureId === 'ring-chandelier') return <group>
    <Box args={[0.025, 0.45, 0.025]} color={BRASS} metalness={0.8} position={[0, 0.22, 0]} />
    {[{ radius: 0.42, y: 0 }, { radius: 0.27, y: -0.25 }].map(({ radius, y }) => <mesh key={radius} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[radius, 0.035, 12, 52]} /><meshStandardMaterial color={WARM_WHITE} emissive={emission.colour} emissiveIntensity={emission.intensity} /></mesh>)}
  </group>;
  if (featureId === 'pendant-cluster') return <group>{Array.from({ length: 5 }, (_, index) => { const angle = index * Math.PI * 0.8; const radius = index === 0 ? 0 : 0.28; const y = -0.2 - (index % 3) * 0.18; return <group key={index} position={[Math.cos(angle) * radius, y, Math.sin(angle) * radius]}><Box args={[0.018, 0.55 + (index % 3) * 0.16, 0.018]} color={BRASS} metalness={0.8} position={[0, 0.32, 0]} /><mesh><sphereGeometry args={[0.11 + (index % 2) * 0.025, 22, 14]} /><meshPhysicalMaterial color={index % 2 ? '#8f664c' : '#605b56'} opacity={0.78} roughness={0.18} transparent emissive={emission.colour} emissiveIntensity={emission.intensity * 0.25} /></mesh></group>; })}</group>;
  if (featureId === 'crystal-cascade') return <group><mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.3, 0.025, 8, 40]} /><meshStandardMaterial color={BRASS} metalness={0.86} /></mesh>{Array.from({ length: 18 }, (_, index) => { const angle = index * Math.PI * 0.56; const radius = 0.07 + index * 0.013; const y = 0.15 - index * 0.045; return <mesh key={index} position={[Math.cos(angle) * radius, y, Math.sin(angle) * radius]}><octahedronGeometry args={[0.055]} /><meshPhysicalMaterial color="#f9efe0" transmission={0.55} roughness={0.08} emissive={emission.colour} emissiveIntensity={emission.intensity * 0.25} /></mesh>; })}</group>;
  return <group>
    <Box args={[0.025, 0.5, 0.025]} color={BRASS} metalness={0.8} position={[0, 0.25, 0]} />
    <mesh><sphereGeometry args={[0.1, 18, 12]} /><meshStandardMaterial color={BRASS} metalness={0.82} /></mesh>
    {Array.from({ length: 6 }, (_, index) => { const angle = index * Math.PI / 3; return <group key={index} rotation={[0, angle, 0]}><mesh position={[0.25, -0.08, 0]} rotation={[0, 0, -0.45]}><cylinderGeometry args={[0.018, 0.018, 0.5, 10]} /><meshStandardMaterial color={BRASS} metalness={0.82} /></mesh><mesh position={[0.42, -0.22, 0]}><sphereGeometry args={[0.075, 18, 12]} /><meshStandardMaterial color={WARM_WHITE} emissive={emission.colour} emissiveIntensity={emission.intensity} /></mesh><mesh position={[0.29, -0.28, 0]}><octahedronGeometry args={[0.045]} /><meshPhysicalMaterial color="#f8ead7" transmission={0.5} /></mesh></group>; })}
  </group>;
}

/** Shared model used by both catalog preview and placed scene geometry. */
export function CeilingFeatureModel({ depth = 2.4, drop, featureId, width = 3.2, light }: { readonly depth?: number; readonly drop?: number; readonly featureId: CeilingFeatureId; readonly width?: number; readonly light?: FixtureLightSettings }) {
  if (isDetailedCeiling(featureId)) return <AssetBoundary fallback={null}><Suspense fallback={null}>
    <PremiumCeilingModel depth={depth} drop={drop ?? mmToWorld(getCeilingFeatureDesign(featureId).defaultDropMm)} featureId={featureId} width={width} light={light} />
  </Suspense></AssetBoundary>;
  const family = getCeilingFeatureDesign(featureId).family;
  if (family === 'false_ceiling') return <FalseCeilingModel depth={depth} featureId={featureId} width={width} />;
  if (family === 'fan') return <FanModel featureId={featureId} />;
  return <ChandelierModel featureId={featureId} light={light} />;
}

export function CeilingLayer({ floorPlan, state, interaction }: { readonly floorPlan: FloorPlan; readonly state: CeilingState; readonly interaction?: CeilingInteraction }) {
  const root = useRef<Group>(null);
  const { camera, gl, raycaster } = useThree();
  const activeDrag = useRef<{ id: string; pointer: number; offset: [number, number] } | null>(null);
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0)), []);
  const hit = useMemo(() => new Vector3(), []);
  const pointer = useMemo(() => new Vector2(), []);
  const interactionRef = useRef(interaction);
  useEffect(() => { interactionRef.current = interaction; }, [interaction]);
  useEffect(() => {
    const move = (event: PointerEvent) => {
      const active = activeDrag.current;
      if (!active || active.pointer !== event.pointerId || !interactionRef.current?.enabled) return;
      const bounds = gl.domElement.getBoundingClientRect();
      pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(plane, hit)) {
        root.current?.worldToLocal(hit);
        interactionRef.current.onMove(active.id, [Math.round(worldToMm(hit.x) + active.offset[0]), Math.round(worldToMm(hit.z) + active.offset[1])]);
      }
    };
    const cancel = () => {
      const active = activeDrag.current;
      if (!active) return;
      activeDrag.current = null;
      if (gl.domElement.hasPointerCapture(active.pointer)) gl.domElement.releasePointerCapture(active.pointer);
      interactionRef.current?.onDragEnd();
    };
    const end = (event: PointerEvent) => { if (activeDrag.current?.pointer === event.pointerId) cancel(); };
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true);
    window.addEventListener('blur', cancel); gl.domElement.addEventListener('lostpointercapture', end);
    return () => {
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', end, true); window.removeEventListener('pointercancel', end, true);
      window.removeEventListener('blur', cancel); gl.domElement.removeEventListener('lostpointercapture', end);
      cancel();
    };
  }, [camera, gl, hit, plane, pointer, raycaster]);
  useEffect(() => {
    const active = activeDrag.current;
    if (!active || (interaction?.enabled && state.features.some(feature => feature.id === active.id))) return;
    if (gl.domElement.hasPointerCapture(active.pointer)) gl.domElement.releasePointerCapture(active.pointer);
    activeDrag.current = null; interactionRef.current?.onDragEnd();
  }, [gl, interaction?.enabled, state.features]);
  const rooms = useMemo(() => new Map(floorPlan.rooms.map((room) => [room.id, room])), [floorPlan.rooms]);
  const fittedRooms = useMemo(() => new Map(floorPlan.rooms.map(room => [room.id,
    fitRoomCeilingToWalls(room, floorPlan.walls, floorPlan.building.defaultCeilingHeight)])), [floorPlan]);
  return <group ref={root} name="ceiling-feature-layer">
    {interaction?.enabled && interaction.placement && interaction.onPlace && <CeilingPlacementSurface plan={floorPlan}
      surface={interaction.placementSurface ?? 'floor'} onPlace={interaction.onPlace} />}
    {state.features.map((feature) => {
    const originalRoom = rooms.get(feature.roomId);
    if (!originalRoom) return null;
    if (getCeilingFeatureDesign(feature.featureId).family === 'false_ceiling' && !isRectangularRoom(originalRoom)) return null;
    const room = getCeilingFeatureDesign(feature.featureId).family === 'false_ceiling'
      ? fittedRooms.get(originalRoom.id)! : originalRoom;
    const bounds = room.polygon.reduce(([minX, minY, maxX, maxY], [x, y]) => [Math.min(minX, x), Math.min(minY, y), Math.max(maxX, x), Math.max(maxY, y)], [Infinity, Infinity, -Infinity, -Infinity]);
    const [minX, minY, maxX, maxY] = bounds;
    const point = getCeilingFeaturePlanPosition(feature, room);
    const position: [number, number, number] = [mmToWorld(point[0]), getCeilingFeaturePositionY(room, floorPlan.building.defaultCeilingHeight, feature.featureId, feature.dropMm), mmToWorld(point[1])];
    const movable = getCeilingFeatureDesign(feature.featureId).family !== 'false_ceiling';
    return <group key={feature.id} position={position} rotation={[0, -(feature.rotationDegrees ?? 0) * Math.PI / 180, 0]}
      onPointerDown={event => {
        if (!movable || !interaction?.enabled || event.button !== 0) return;
        event.stopPropagation(); event.nativeEvent.preventDefault(); event.nativeEvent.stopImmediatePropagation();
        interaction.onSelect(feature.id);
        // Drag through the clicked body point so the model follows the cursor without jumping.
        plane.constant = -event.point.y;
        const initial = event.ray.intersectPlane(plane, hit);
        if (!initial) return;
        root.current?.worldToLocal(hit);
        activeDrag.current = { id: feature.id, pointer: event.pointerId,
          offset: [point[0] - worldToMm(hit.x), point[1] - worldToMm(hit.z)] };
        gl.domElement.setPointerCapture(event.pointerId); interaction.onDragStart(feature.id);
      }}>
      <CeilingFeatureModel depth={mmToWorld(maxY - minY)} drop={mmToWorld(feature.dropMm)} featureId={feature.featureId} width={mmToWorld(maxX - minX)}
        light={hasCeilingLamp(feature.featureId) ? feature.light ?? DEFAULT_FIXTURE_LIGHT : undefined} />
      {movable && interaction?.selectedId === feature.id && <mesh position={[0, -mmToWorld(feature.dropMm), 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.19, 0.21, 32]} /><meshBasicMaterial color="#ebc675" side={2} depthWrite={false} />
      </mesh>}
    </group>;
  })}</group>;
}
