// Copy to apps/web/.tmp-door-review.tsx for local QA; uses production components.
import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { parsePlanScapeProject } from './src/app/projectFile';
import { DoorStudio } from './src/interiors/DoorStudio';
import { assignDoorDesign } from './src/interiors/doorDesignTypes';
import { applyDoorOpeningEdits, resizeDoorOpening, resetDoorOpening } from './src/interiors/doorOpeningEdits';
import { createArchitecturalAssemblyLayout } from './src/geometry/architecturalAssemblies';
import { ArchitecturalAssemblies } from './src/scene/ArchitecturalAssemblies';
import { MaterialEnvironment } from './src/scene/MaterialEnvironment';
import input from '../../artifacts/interiors/door-qa/doors.planscape.json';
import './src/styles.css';
const project = parsePlanScapeProject(input);
if (!('promotion' in project)) throw new Error('Expected the synthetic candidate');
const source = project.promotion.candidate;
type View = 'Front' | 'Back' | 'Side' | 'Handle';
function Camera({ view, height, width }: { view: View; height: number; width: number }) {
  const camera = useThree(state => state.camera);
  const target: [number, number, number] = view === 'Handle' ? [width / 2 - .1, Math.min(0, 1 - (height - .05) / 2) - .025, 0] : [0, 0, 0];
  useEffect(() => {
    const distance = Math.max(height, width) * 1.65;
    const position = view === 'Handle' ? [target[0] - .28, target[1] + .10, .22]
      : view === 'Side' ? [distance, .1, .75] : view === 'Back' ? [-.55, .12, -distance] : [.55, .12, distance];
    camera.position.set(...position as [number, number, number]);
    camera.lookAt(...target); camera.updateProjectionMatrix();
  }, [camera, view, height, width]);
  return <OrbitControls makeDefault target={target} enablePan={false} />;
}
function RenderProof({ label }: { label: string }) {
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current === 2) {
      const output = document.getElementById('render-proof');
      if (output) output.textContent = label;
    }
  });
  return null;
}
function Review() {
  const [designs, setDesigns] = useState(project.doorDesigns);
  const [edits, setEdits] = useState(project.doorOpeningEdits);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('Front');
  const [targetId, setTargetId] = useState(source.doors[0].id);
  const plan = useMemo(() => applyDoorOpeningEdits(source, edits), [edits]);
  const door = plan.doors.find(door => door.id === targetId)!;
  const wall = plan.walls.find(wall => wall.id === door.wallId)!;
  const width = door.width / 1000, height = door.height / 1000;
  const layout = createArchitecturalAssemblyLayout([{ kind: 'door', openingId: door.id, wallId: wall.id, code: door.code,
    dimensions: [width, height, wall.thickness / 1000], position: [0, 0, 0], rotationY: 0 }], { doorsOpen: open });
  const map = new Map(designs.assignments.map(assignment => [assignment.doorId, assignment.designId]));
  const proof = `Rendered ${door.id} · ${view} · ${open ? 'open' : 'closed'} · ${door.width} × ${door.height} mm`;
  return <div style={{ padding: 20, color: '#e6ede8', background: '#15251e', minHeight: '100vh' }}>
    <style>{`button,select,input { background:#24392e;color:#e6ede8;padding:7px;border:1px solid #749183;border-radius:5px }
      .door-studio .live-furniture-preview-stage { display:block; padding:12px }
      .door-studio .live-furniture-preview-stage > div { min-width:0 }
      .door-studio .door-live-preview { height:220px }
      .door-studio .live-furniture-preview-stage strong {display:block}`}</style>
    <h1>Shared door assembly inspection</h1><p>Synthetic room · production preview, leaf, jamb and hardware · {door.width} × {door.height} mm</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 430px) minmax(400px, 1fr)', gap: 20 }}>
      <div style={{ background: '#17221d', padding: 16 }}><DoorStudio floorPlan={plan} state={designs} doorsOpen={open}
        onDoorsOpenChange={setOpen} onAssign={(id, design) => setDesigns(assignDoorDesign(designs, id, design))}
        onResize={(id, w, h) => { try { setEdits(resizeDoorOpening(source, edits, id, w, h)); return null; } catch (error) { return String(error); } }}
        onResetSize={id => { setEdits(resetDoorOpening(source, edits, id)); return null; }} compact={false} onToggleView={() => {}} /></div>
      <div><label>Large inspection target<select aria-label="Large inspection target" value={targetId} onChange={event => setTargetId(event.target.value)}>
        {plan.doors.map(door => <option key={door.id} value={door.id}>{door.id}</option>)}</select></label>
        <div>{(['Front', 'Back', 'Side', 'Handle'] as const).map(name => <button key={name} onClick={() => setView(name)}>{name}</button>)}</div>
        <output id="render-proof">Waiting for rendered frames…</output>
        <div style={{ height: 480 }}><Canvas camera={{ fov: 34, near: .01, far: 50 }} dpr={[1, 1.5]}>
          <RenderProof key={proof} label={proof} />
          <Camera view={view} height={height} width={width} /><ambientLight intensity={.4} /><MaterialEnvironment intensity={.7} />
          <directionalLight intensity={2.1} position={[3, 4, 4]} /><directionalLight intensity={.6} position={[-2, 1, -2]} />
          <ArchitecturalAssemblies openingBoxes={layout.boxes} safetyBoxes={[]} doorDesigns={map} shadowsEnabled={false} />
        </Canvas></div></div>
    </div></div>;
}
document.body.style.margin = '0';
createRoot(document.getElementById('root')!).render(<Review />);
