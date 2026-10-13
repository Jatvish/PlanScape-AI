/** Local-only, synthetic furnishing benchmark. Not shipped in the product entry. */
/* eslint-disable react-refresh/only-export-components -- standalone QA entry */
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { goldenApartment } from '../src/fixtures/goldenApartment';
import { goldenExteriorEdgeInventory } from '../src/fixtures/goldenExteriorEdges';
import { PlanScene } from '../src/scene/PlanScene';
import { DEFAULT_ROOM_LOOK } from '../src/scene/roomLook';
import { createFixtureRoomLights } from '../src/scene/fixtureLighting';
import { observeSceneRender } from '../src/scene/renderStatistics';
import { Mesh, type WebGLRenderer } from 'three';
import { WalkingAvatar, type AvatarPose } from '../src/controls/WalkingAvatar';
import { createFurnitureItem, type FurnitureKind } from '../src/interiors/interiorTypes';
import type { CeilingState } from '../src/interiors/ceilingTypes';
import { EMPTY_WALL_FINISH_STATE } from '../src/interiors/wallFinishTypes';
import '../src/styles.css';

const noop = () => undefined;
const kinds: FurnitureKind[] = ['dining_wrap_chair', 'dining_cane_chair', 'dining_channel_chair',
  'dining_oak_chair', 'dining_counter_stool', 'dining_oval_table'];
const rooms = goldenApartment.rooms.filter(room => /bed|living|drawing|dining|study|kitchen/i.test(room.name) && !/dress|passage/i.test(room.name));
const items = rooms.flatMap((room, r) => {
  const xs = room.polygon.map(p => p[0]), zs = room.polygon.map(p => p[1]);
  const x = Math.min(...xs), z = Math.min(...zs), w = Math.max(...xs) - x, d = Math.max(...zs) - z;
  return Array.from({ length: 6 }, (_, i) => ({ ...createFurnitureItem(kinds[(i + r) % kinds.length],
    [x + w * (0.25 + (i % 2) * 0.5), z + d * (0.2 + Math.floor(i / 2) * 0.3)], []), id: `qa-${r}-${i}` }));
});
const ceilings: CeilingState = { features: rooms.slice(0, 6).map((room, i) => ({
  id: `qa-lamp-${i}`, roomId: room.id, featureId: i % 2 ? 'four-blade-fan' : 'alabaster-linear', dropMm: 650,
  light: { enabled: true, brightnessPercent: 80, temperatureKelvin: 3000 },
})) };
const emptyAssignments = { assignments: [] };
const emptyWall = EMPTY_WALL_FINISH_STATE;
const emptySupports: [] = [];
const look = { ...DEFAULT_ROOM_LOOK, quality: 'presentation' as const };
const lights = createFixtureRoomLights(goldenApartment, ceilings, { quality: look.quality });
const living = goldenApartment.rooms.find(room => room.name === 'Living')!;
const humanPose: { current: AvatarPose } = { current: { x: living.polygon.reduce((n, p) => n + p[0], 0) / living.polygon.length / 1000, y: living.floorElevation / 1000, z: living.polygon.reduce((n, p) => n + p[1], 0) / living.polygon.length / 1000, heading: 0, speed: 2.4, active: true, visible: true } };
const measurement = { frames: 0, calls: 0, triangles: 0, shadowFrames: 0 };
function setShadowPolicy(gl: WebGLRenderer, baseline: boolean, dirty = false) {
  gl.shadowMap.autoUpdate = baseline;
  if (dirty) gl.shadowMap.needsUpdate = true;
}

function Probe({ baseline, orbit }: { baseline: boolean; orbit: boolean }) {
  const { gl, scene, invalidate } = useThree();
  const angle = useRef(0);
  useLayoutEffect(() => {
    return observeSceneRender(scene, () => {
      measurement.frames += 1;
      measurement.calls = gl.info.render.calls;
      measurement.triangles = gl.info.render.triangles;
    });
  }, [gl, scene]);
  useLayoutEffect(() => {
    setShadowPolicy(gl, baseline, true);
    invalidate();
  }, [baseline, orbit, gl, invalidate]);
  useFrame(({ camera }) => {
    // Explicitly restore the old policy for the controlled comparison. Canvas
    // configuration can otherwise overwrite it after a DOM-only UI render.
    setShadowPolicy(gl, baseline);
    scene.getObjectByName('walkthrough-person')?.traverse(object => { if (object instanceof Mesh && object.name !== 'walkthrough-contact-shadow') object.castShadow = baseline; });
    invalidate();
    if (gl.shadowMap.autoUpdate || gl.shadowMap.needsUpdate) measurement.shadowFrames += 1;
    if (orbit) {
      angle.current += 0.003;
      camera.position.set(7 + Math.cos(angle.current) * 22, 22, 9 + Math.sin(angle.current) * 22);
      camera.lookAt(7, 0.8, 9);
    }
  });
  return null;
}
function Benchmark() {
  const [baseline, setBaseline] = useState(true);
  const [orbit, setOrbit] = useState(false);
  const [moved, setMoved] = useState(false);
  const [result, setResult] = useState('Wait for models, then measure.');
  const [busy, setBusy] = useState(false);
  const furniture = useMemo(() => moved ? items.map((item, i) => i === 0 ? { ...item, position: [item.position[0] + 700, item.position[1]] as const } : item) : items, [moved]);
  const measure = () => {
    setBusy(true);
    setTimeout(() => {
      // Exclude the button/Canvas update and damping tail from the idle sample.
      const start = { ...measurement }, startedAt = performance.now();
      setTimeout(() => {
        setResult(JSON.stringify({ baseline, orbit, durationSeconds: (performance.now() - startedAt) / 1000,
          avatar: 'slim clothed human, continuous walk', policy: baseline ? 'previous full-map refresh emulated' : 'cached architecture / contact cue', furniture: items.length, fixtures: ceilings.features.length, activeLights: lights.length,
          renderedFrames: measurement.frames - start.frames, shadowFrames: measurement.shadowFrames - start.shadowFrames,
          draws: measurement.calls, triangles: measurement.triangles }));
        setBusy(false);
      }, 5000);
    }, 1000);
  };
  return <>
    <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 20, background: '#17201e', padding: 12, maxWidth: 600 }}>
      <strong>Animated human shadow benchmark: {items.length} items, six fixtures / four active lights</strong><br />
      <label><input type="checkbox" checked={baseline} onChange={e => setBaseline(e.target.checked)} />Emulate previous full shadow refresh</label>
      <label><input type="checkbox" checked={orbit} onChange={e => setOrbit(e.target.checked)} />Moving camera</label>
      <button onClick={measure} disabled={busy}>{busy ? 'Measuring…' : 'Measure five seconds'}</button>
      <button onClick={() => setMoved(value => !value)}>Move first item</button>
      <output style={{ display: 'block', overflowWrap: 'anywhere' }}>{result}</output>
    </div>
    <div style={{ height: '100vh' }}><Canvas frameloop="always" camera={{ far: 200, fov: 48, near: 0.05, position: [13,11,14] }} shadows="percentage" dpr={1}>
      <PlanScene floorPlan={goldenApartment} ceilingState={ceilings} doorDesignState={emptyAssignments}
        floorFinishState={emptyAssignments} wallFinishState={emptyWall} exteriorEdges={goldenExteriorEdgeInventory}
        environmentGround={null} traversalSupports={emptySupports} furnitureItems={furniture} fixtureLights={lights}
        roomLook={look} mode="overview" focusedRoomId={null} doorsOpen furnitureEditable
        furnitureDraggingId={null} furniturePendingKind={null} furniturePendingDesignId={null} furnitureSelectedId={null}
        isPointerLocked={false} roomFocusPicking={false} playerSpawn={null} selectedSpatialSpawn={null}
        showAxes={false} showAssemblies showCeilings={false} showGrid={false} showOpenings={false}
        showRoomLabels={false} shadowsEnabled materialLighting spawnSelectionActive={false}
        wallFinishEditing={false} wallFinishTool="navigate" onFurnitureAdd={noop} onFurnitureDragEnd={noop}
        onFurnitureDragStart={noop} onFurnitureMove={noop} onFurnitureSelect={noop} onRoomFocusPick={noop}
        onPlayerPositionChange={noop} onPointerLockChange={noop} onReturnToOverview={noop} onSpatialSpawnPick={noop}
        onWallFinishArea={noop} onWallFinishDividerAdd={noop} onWallFinishDividerMove={noop} onWallFinishFill={noop} />
      <Suspense fallback={null}><WalkingAvatar height={1.778} pose={humanPose} /></Suspense>
      <Probe baseline={baseline} orbit={orbit} />
    </Canvas></div>
  </>;
}
createRoot(document.getElementById('root')!).render(<Benchmark />);
