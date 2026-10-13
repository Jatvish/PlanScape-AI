import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { CuboidCollider, Physics, RigidBody, TrimeshCollider } from '@react-three/rapier';
import { useEffect, useMemo, type ComponentProps } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4 } from 'three';
import type { Point2D } from '../domain/floorPlan';
import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import { alignedStorey, type BuildingModel } from './buildingModel';
import { buildBuildingGeometry, type BuildingSurface } from './buildingGeometry';
import { BuildingWalker } from './BuildingWalker';
import { FurnitureLayer } from '../interiors/FurnitureLayer';
import { CeilingLayer, type CeilingInteraction } from '../interiors/CeilingLayer';
import { WallFinishLayer } from '../interiors/WallFinishLayer';
import { FloorFinishLayer } from '../interiors/FloorFinishLayer';
import { MaterialEnvironment } from '../scene/MaterialEnvironment';
import { FixtureLights } from '../scene/FixtureLights';
import { createFixtureRoomLights } from '../scene/fixtureLighting';
import { getFloorPlanBounds } from '../geometry/planBounds';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { EMPTY_STOREY_INTERIORS, buildingStructureKey, storeyFloorHoles } from './storeyInteriors';
import type { Storey } from './buildingModel';

export interface StoreyEditing {
  readonly id: string; readonly focusedRoomId?: string | null; readonly enabled: boolean; readonly busy: boolean;
  readonly furniture: Pick<ComponentProps<typeof FurnitureLayer>, 'selectedId' | 'pendingKind' | 'pendingDesignId' | 'onSelect' | 'onDragStart' | 'onDragEnd' | 'onMove' | 'onAdd'>;
  readonly ceiling: CeilingInteraction;
  readonly wall: Pick<ComponentProps<typeof WallFinishLayer>, 'editing' | 'tool' | 'onFill' | 'onArea' | 'onDividerAdd' | 'onDividerMove'>;
}
const noop = () => undefined;
function StoreyDecor({ building, storey, editing, light }: { readonly building: BuildingModel; readonly storey: Storey; readonly editing?: StoreyEditing; readonly light: boolean }) {
  const localMatrix = useMemo(() => new Matrix4().makeTranslation((storey.alignment?.offsetMm[0] ?? 0) / 1000, storey.elevationMm / 1000, (storey.alignment?.offsetMm[1] ?? 0) / 1000)
    .multiply(new Matrix4().makeRotationY(-(storey.alignment?.rotationDegrees ?? 0) * Math.PI / 180)).invert(), [storey.alignment, storey.elevationMm]);
  const state = storey.interiors ?? EMPTY_STOREY_INTERIORS;
  const bounds = useMemo(() => getFloorPlanBounds(storey.plan), [storey.plan]);
  const walls = useMemo(() => segmentFloorPlanWalls(storey.plan).solids, [storey.plan]);
  const holes = useMemo(() => storeyFloorHoles(building, storey), [building, storey]);
  const lights = useMemo(() => light ? createFixtureRoomLights(storey.plan, state.ceilings, { quality: 'editing', selectedId: editing?.ceiling.selectedId }) : [], [light, storey.plan, state.ceilings, editing?.ceiling.selectedId]);
  return <group position={[(storey.alignment?.offsetMm[0] ?? 0) / 1000, storey.elevationMm / 1000, (storey.alignment?.offsetMm[1] ?? 0) / 1000]} rotation={[0, -(storey.alignment?.rotationDegrees ?? 0) * Math.PI / 180, 0]}>
    <FloorFinishLayer floorPlan={storey.plan} state={state.floorFinishes} holesByRoom={holes} />
    <WallFinishLayer worldToLocalMatrix={localMatrix} shadows walls={storey.plan.walls} wallSolids={walls} state={state.wallFinishes} editing={false} tool="navigate" onFill={noop} onArea={noop} onDividerAdd={noop} onDividerMove={noop} {...editing?.wall} />
    <FurnitureLayer focusedRoom={null} items={state.furnitureItems} planBounds={bounds} shadowsEnabled editable={Boolean(editing?.enabled) && !editing?.wall.editing} pendingKind={null} pendingDesignId={null} selectedId={null} onAdd={noop} onSelect={noop} onMove={noop} onDragStart={noop} onDragEnd={noop} {...editing?.furniture} />
    <CeilingLayer floorPlan={storey.plan} state={state.ceilings} interaction={editing?.ceiling} />
    <FixtureLights lights={lights} />
  </group>;
}

function Surface({ surface, onPick }: { readonly surface: BuildingSurface; readonly onPick?: (p: Point2D) => void }) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(surface.vertices, 3)); g.setIndex(new BufferAttribute(surface.indices, 1)); g.computeVertexNormals(); return g;
  }, [surface]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} onClick={onPick ? e => { e.stopPropagation(); onPick([e.point.x * 1000, e.point.z * 1000]); } : undefined}>
    <meshStandardMaterial color={surface.kind === 'floor' ? '#c8b79c' : '#f0eee8'} side={DoubleSide} roughness={0.85} />
  </mesh>;
}
function Camera({ building, level, all, enabled, topView, focusedRoomId }: { readonly building: BuildingModel; readonly level: string; readonly all: boolean; readonly enabled: boolean; readonly topView: boolean; readonly focusedRoomId?: string | null }) {
  const camera = useThree(s => s.camera);
  const storey = building.storeys.find(s => s.id === level) ?? building.storeys[0];
  const local = alignedStorey(storey);
  const focusedRoom = local.plan.rooms.find(r => r.id === focusedRoomId);
  const points = focusedRoom ? focusedRoom.polygon : (all ? building.storeys : [storey]).flatMap(s => alignedStorey(s).plan.rooms.flatMap(r => r.polygon));
  const minX = Math.min(...points.map(p => p[0])) / 1000, maxX = Math.max(...points.map(p => p[0])) / 1000;
  const minZ = Math.min(...points.map(p => p[1])) / 1000, maxZ = Math.max(...points.map(p => p[1])) / 1000;
  const x = (minX + maxX) / 2, z = (minZ + maxZ) / 2;
  const y = all ? building.storeys.reduce((sum, s) => sum + s.elevationMm, 0) / building.storeys.length / 1000 : storey.elevationMm / 1000;
  const span = Math.max(maxX - minX, maxZ - minZ, ...building.storeys.map(s => Math.abs(s.elevationMm / 1000 - y)), 5);
  useEffect(() => { camera.position.set(topView ? x : x + span, y + span * (topView ? 1.7 : 1.1), topView ? z - 0.01 : z - span); camera.lookAt(x, y + 1, z); }, [camera, x, y, z, span, topView]);
  return <OrbitControls enabled={enabled} makeDefault target={[x, y + 1, z]} maxPolarAngle={Math.PI / 2 - 0.02} minDistance={2} maxDistance={200} />;
}
export function BuildingScene({ building, level, all, spawn, onPick, onElevation, editing, topView = false }: { readonly building: BuildingModel; readonly level: string; readonly all: boolean; readonly spawn: ValidatedPlayerSpawn | null; readonly onPick?: (p: Point2D) => void; readonly onElevation: (y: number) => void; readonly editing?: StoreyEditing; readonly topView?: boolean }) {
  const structureKey = buildingStructureKey(building);
  const geometry = useMemo(() => buildBuildingGeometry(JSON.parse(structureKey) as BuildingModel), [structureKey]);
  const visible = (storeyId: string) => spawn || all || storeyId === level;
  return <>
    <color attach="background" args={['#24342f']} />
    <MaterialEnvironment intensity={0.6} />
    <ambientLight intensity={1.2} /><directionalLight position={[12, 30, 8]} intensity={2.4} />
    {!spawn && <Camera building={building} level={level} all={all} topView={topView} focusedRoomId={editing?.enabled ? editing.focusedRoomId : null} enabled={!editing?.busy} />}
    {building.storeys.filter(s => visible(s.id)).map(s => <StoreyDecor key={s.id} building={building} storey={s} editing={editing?.id === s.id ? editing : undefined} light={s.id === level} />)}
    {geometry.surfaces.filter(s => visible(s.storeyId) && (s.kind === 'floor' || spawn)).map(s => <Surface key={s.id} surface={s} onPick={s.kind === 'floor' && s.storeyId === level ? onPick : undefined} />)}
    {geometry.boxes.filter(b => visible(b.storeyId)).map(b => <mesh key={b.id} position={b.position} rotation={[0, b.rotationY, 0]}>
      <boxGeometry args={b.dimensions} /><meshStandardMaterial color={b.kind === 'step' ? '#ae8a62' : b.kind === 'guard' ? '#526c66' : '#e6e1d5'} roughness={0.8} />
    </mesh>)}
    <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60} paused={!spawn}>
      <RigidBody type="fixed" colliders={false}>
        {geometry.boxes.map(b => <CuboidCollider key={b.id} args={[b.dimensions[0] / 2, b.dimensions[1] / 2, b.dimensions[2] / 2]} position={b.position} rotation={[0, b.rotationY, 0]} />)}
        {geometry.surfaces.map(s => <TrimeshCollider key={s.id} args={[s.vertices, s.indices]} />)}
      </RigidBody>
      {spawn && <BuildingWalker spawn={spawn} minimumY={Math.min(...building.storeys.map(s => s.elevationMm)) / 1000} onElevation={onElevation} />}
    </Physics>
    {!spawn && <gridHelper args={[50, 50, '#638e7d', '#344c44']} position={[0, Math.min(...building.storeys.map(s => s.elevationMm)) / 1000 - 0.02, 0]} />}
  </>;
}
