/* eslint-disable react-refresh/only-export-components -- standalone offline entry */
// Offline image authoring page served by Vite. One renderer, the real placement
// component, local materials. This entry is not included in the product build.
import { Canvas, useFrame } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ACESFilmicToneMapping, Box3, Group, Mesh, Vector3 } from 'three';
import { FurnitureShape } from '../src/interiors/FurnitureLayer';
import { DINING_LOUNGE_COLLECTION } from '../src/interiors/diningLoungeCollection';
import { MaterialEnvironment } from '../src/scene/MaterialEnvironment';
import { AVAILABLE_FURNITURE_CATALOG, INTERIOR_DESIGNS, type FurnitureCatalogEntry } from '../src/interiors/interiorTypes';

const designId = INTERIOR_DESIGNS[0].id;
type ImageRecord = { kind: string; data: string };

function Capture({ entry, onCapture }: { entry: FurnitureCatalogEntry; onCapture: (record: ImageRecord) => void }) {
  const root = useRef<Group>(null);
  const frames = useRef(0);
  const done = useRef(false);
  const bounds = entry.defaultBounds;
  const largest = Math.max(bounds.width, bounds.height, bounds.depth);
  useFrame(({ gl, scene, camera }) => {
    if (done.current || !root.current) return;
    let meshes = 0;
    root.current.traverse(child => { if (child instanceof Mesh) meshes++; });
    if (!meshes || useProgress.getState().active || document.querySelector('.asset-load-notice')) { frames.current = 0; return; }
    // Effects (finish/bedding) and HDR/reflection uploads must have settled.
    if (++frames.current < 24) return;
    const box = new Box3().setFromObject(root.current, true);
    const size = box.getSize(new Vector3()), center = box.getCenter(new Vector3());
    const extent = Math.max(size.x * .75, size.y, size.z * .5);
    camera.position.set(center.x + extent * .24, center.y + extent * .36, center.z - extent * 3.05);
    camera.lookAt(center);
    gl.render(scene, camera);
    done.current = true;
    onCapture({ kind: entry.kind, data: gl.domElement.toDataURL('image/webp', .9) });
  });
  return <group ref={root} scale={[bounds.width / largest, bounds.height / largest, bounds.depth / largest]}>
    <FurnitureShape kind={entry.kind} designId={designId} shadowsEnabled={false} />
  </group>;
}

function AuthorImages() {
  const [scope, setScope] = useState('all');
  const [running, setRunning] = useState(false);
  const [index, setIndex] = useState(0);
  const records = useRef<ImageRecord[]>([]);
  const entries = AVAILABLE_FURNITURE_CATALOG.filter(entry => scope === 'all' || DINING_LOUNGE_COLLECTION.some(asset => asset.kind === entry.kind));
  const complete = index === entries.length;
  const entry = entries[index];
  function download() {
    const blob = new Blob([JSON.stringify({ version: 1, designId, view: 'front', width: 320, height: 240, completeCatalogue: scope === 'all', items: records.current })], { type: 'application/json' });
    const url = URL.createObjectURL(blob), anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'planscape-catalogue-thumbnails.json'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <>
    <h1>Catalogue image authoring</h1>
    <p>Front view of every available item, using its actual placement model. Customisable items use Ivory Bouclé.</p>
    <label>Image scope <select disabled={running || complete} value={scope} onChange={event => setScope(event.target.value)}>
      <option value="all">Entire catalogue</option><option value="dining">Dining and lounge collection</option>
    </select></label>{' '}
    <button disabled={running || complete} onClick={() => setRunning(true)}>Generate thumbnails</button>{' '}
    <button disabled={!complete} onClick={download}>Download thumbnail bundle</button>
    <p role="status">{complete ? `Complete: ${index} images` : `${index} / ${entries.length} · ${entry.label}`}</p>
    <div style={{ width: 320, height: 240 }}>
      {running && !complete && <Canvas dpr={1} camera={{ fov: 34, position: [0, .5, -3], near: .01, far: 50 }} gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: ACESFilmicToneMapping }}>
        <color attach="background" args={['#27332f']} />
        <ambientLight intensity={.4} />
        <MaterialEnvironment intensity={.85} />
        <directionalLight intensity={2.5} position={[-3, 5, -4]} />
        <directionalLight intensity={.65} position={[3, 2, 2]} />
        <Capture key={entry.kind} entry={entry} onCapture={record => { records.current.push(record); setIndex(value => value + 1); }} />
      </Canvas>}
    </div>
    {complete && <p>Download, then run: node scripts/import-catalogue-thumbnails.mjs &lt;download-path&gt;</p>}
  </>;
}
createRoot(document.getElementById('root')!).render(<AuthorImages />);
