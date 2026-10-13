// Copy to apps/web/.tmp-fan-review.tsx; baseline copy goes in src/interiors/fanQaBaseline.ts.
import { createRoot } from 'react-dom/client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useTexture } from '@react-three/drei';
import { Box3, InstancedMesh, Mesh } from 'three';
import { MaterialEnvironment } from './src/scene/MaterialEnvironment';
import { buildPremiumCeiling, disposePremiumCeiling, DETAILED_FANS, DETAILED_FALSE_CEILINGS } from './src/interiors/premiumCeilingGeometry';
import { buildPremiumCeiling as beforeFactory, disposePremiumCeiling as beforeDispose } from './src/interiors/fanQaBaseline';
import { fanFalseCeilingClearance } from './src/interiors/fanClearance';
import { ceilingFixtureWarnings } from './src/interiors/ceilingEditing';
import type { CeilingFeatureId } from './src/interiors/ceilingTypes';
const room = { id: 'qa', name: 'Synthetic 6 m room', floorElevation: 600, ceilingHeight: 3000,
  polygon: [[0, 0], [6000, 0], [6000, 6000], [0, 6000]] as [number, number][] };

function Models({ fanId, ceilingId, drop, mount, baseline, copies }: {
  fanId: CeilingFeatureId; ceilingId: CeilingFeatureId; drop: number; mount: number; baseline: boolean; copies: number;
}) {
  const [color, normal, arm] = useTexture(['/assets/realism/materials/fine_grained_wood/diffuse.jpg',
    '/assets/realism/materials/fine_grained_wood/normal.jpg', '/assets/realism/materials/fine_grained_wood/arm.jpg']);
  const factory = baseline ? beforeFactory : buildPremiumCeiling;
  const fans = useMemo(() => Array.from({ length: copies }, () => factory(fanId, 6, 6, drop / 1000, { color, normal, arm })),
    [copies, factory, fanId, drop, color, normal, arm]);
  const ceiling = useMemo(() => buildPremiumCeiling(ceilingId, 6, 6, .22, { color, normal, arm }), [ceilingId, color, normal, arm]);
  useEffect(() => () => { fans.forEach(baseline ? beforeDispose : disposePremiumCeiling); }, [fans, baseline]);
  useEffect(() => () => disposePremiumCeiling(ceiling), [ceiling]);
  useMemo(() => {
    let meshes = 0; let triangles = 0;
    fans[0].traverse(object => { if (object instanceof Mesh) { meshes++; triangles +=
      (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3 * (object instanceof InstancedMesh ? object.count : 1); } });
    const bounds = new Box3().setFromObject(fans[0]);
    const output = document.getElementById('model-proof');
    if (output) output.textContent = JSON.stringify({ meshes, triangles, bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() } });
  }, [fans]);
  return <group><primitive object={ceiling} position={[3, 3.6, 3]} dispose={null} />
    {fans.map((fan, index) => <primitive key={index} object={fan} position={[copies === 1 ? mount : 1.5 + index % 3 * 1.5, 3.6,
      copies === 1 ? 3 : 2 + Math.floor(index / 3) * 2]} dispose={null} />)}
  </group>;
}
function Proof({ label }: { label: string }) {
  const gl = useThree(state => state.gl); const frames = useRef(0);
  useFrame(() => { if (++frames.current === 2) {
    document.getElementById('render-proof')!.textContent = `Rendered ${label}`;
    document.getElementById('render-stats')!.textContent = JSON.stringify({ calls: gl.info.render.calls, triangles: gl.info.render.triangles,
      canvas: [gl.domElement.width, gl.domElement.height], dpr: gl.getPixelRatio(), visibility: document.visibilityState });
  } });
  return null;
}
function Camera({ view, copies }: { view: string; copies: number }) {
  const camera = useThree(state => state.camera);
  const target: [number, number, number] = view === 'Above' ? [3, 3.2, 3] : [3, 3.3, 3];
  useEffect(() => {
    camera.position.set(...(view === 'Above' ? [4.5, 7.5, 6.5] : copies === 6 ? [4.4, 1.5, 8.5] : [4.4, 1.7, 5.6]) as [number, number, number]);
    camera.lookAt(...target); camera.updateProjectionMatrix();
  }, [camera, view, copies]);
  return <OrbitControls target={target} makeDefault />;
}
function Review() {
  const [fanId, setFan] = useState<CeilingFeatureId>('fandelier'); const [ceilingId, setCeiling] = useState<CeilingFeatureId>('atelier-cove');
  const [drop, setDrop] = useState(300); const [mount, setMount] = useState(3); const [baseline, setBaseline] = useState(false);
  const [copies, setCopies] = useState(1); const [view, setView] = useState('Below');
  const fan = { id: 'fan', roomId: 'qa', featureId: fanId, dropMm: drop, position: [mount * 1000, 3000] as [number, number] };
  const ceiling = { id: 'ceiling', roomId: 'qa', featureId: ceilingId, dropMm: 220 };
  const label = `${fanId} / ${ceilingId} / ${drop} mm / X ${mount} m / ${baseline ? 'before' : 'after'} / ${copies} copies / ${view}`;
  return <main style={{ background: '#17271f', color: '#eef1e7', minHeight: '100vh', padding: 18, fontFamily: 'system-ui' }}>
    <style>{'button,select,input {background:#294333;color:#eff5e9;border:1px solid #96b6a2;border-radius:6px;padding:8px;margin:5px} output {display:block;font:12px monospace;overflow-wrap:anywhere}'}</style>
    <h1>Fan clearance and renderer submission check</h1><p>Authored synthetic 6 m room · 600 mm raised floor · 3000 mm ceiling · 220 mm relief · stationary fans</p>
    <label>Fan<select aria-label="Fan" value={fanId} onChange={e => setFan(e.target.value as CeilingFeatureId)}>{DETAILED_FANS.map(id => <option key={id}>{id}</option>)}</select></label>
    <label>False ceiling<select aria-label="False ceiling" value={ceilingId} onChange={e => setCeiling(e.target.value as CeilingFeatureId)}>{DETAILED_FALSE_CEILINGS.map(id => <option key={id}>{id}</option>)}</select></label>
    <label>Fixture drop<input aria-label="Fixture drop" type="number" value={drop} onChange={e => setDrop(Number(e.target.value))} /></label>
    <label>Mount X<select aria-label="Mount X" value={mount} onChange={e => setMount(Number(e.target.value))}><option value={3}>Centre</option><option value={.7}>Near perimeter</option></select></label>
    <label>Factory<select aria-label="Factory" value={baseline ? 'before' : 'after'} onChange={e => setBaseline(e.target.value === 'before')}><option value="before">Before batching</option><option value="after">After batching</option></select></label>
    <label>Copies<select aria-label="Copies" value={copies} onChange={e => setCopies(Number(e.target.value))}><option>1</option><option>6</option></select></label>
    <button onClick={() => setView(view === 'Below' ? 'Above' : 'Below')}>View {view === 'Below' ? 'above' : 'below'}</button>
    <p>Clearance advisory: {JSON.stringify(fanFalseCeilingClearance(fan, fan.position, ceiling, room))}</p>
    <ul>{ceilingFixtureWarnings(fan, { features: [fan, ceiling] }, room, 3000).map(warning => <li key={warning}>{warning}</li>)}</ul>
    <output id="render-proof">Waiting for frames…</output><output id="model-proof" /><output id="render-stats" />
    <div style={{ height: 560 }}><Canvas camera={{ fov: 48, near: .01, far: 40 }} dpr={1} shadows="percentage">
      <Camera view={view} copies={copies} /><ambientLight intensity={.4} /><MaterialEnvironment intensity={.7} />
      <directionalLight intensity={2.1} position={[4, 4, 6]} /><directionalLight intensity={.6} position={[0, 3, 0]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3, .6, 3]}><planeGeometry args={[6, 6]} /><meshStandardMaterial color="#b8ae96" /></mesh>
      <mesh position={[3, 2.1, 0]}><boxGeometry args={[6, 3, .15]} /><meshStandardMaterial color="#e6dece" /></mesh>
      <mesh position={[0, 2.1, 3]}><boxGeometry args={[.15, 3, 6]} /><meshStandardMaterial color="#e6dece" /></mesh>
      {Array.from({ length: 12 }, (_, i) => <mesh key={i} position={[1 + i % 4 * 1.15, .85, 1 + Math.floor(i / 4) * 1.5]}>
        <boxGeometry args={[.65, .5, .8]} /><meshStandardMaterial color={i % 2 ? '#4a6056' : '#8b7058'} /></mesh>)}
      <Suspense fallback={null}><Models fanId={fanId} ceilingId={ceilingId} drop={drop} mount={mount} baseline={baseline} copies={copies} />
        <Proof key={label} label={label} /></Suspense>
    </Canvas></div><p>Calls and triangles include the transmission pass and fixed synthetic clutter. Background frame timing is unsuitable for FPS claims; measure GPU/device performance in your normal browser.</p>
  </main>;
}
const root = createRoot(document.getElementById('root')!);
root.render(<Review />);
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount());
