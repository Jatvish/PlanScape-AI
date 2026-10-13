// Temporary local QA harness. Copy alongside review.html into apps/web using
// the .tmp-realism-review names; all models use the production adapter.
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { FurnitureShape } from './src/interiors/FurnitureLayer';
import { DETAILED_ASSETS } from './src/interiors/detailedAssets';
import { MaterialEnvironment } from './src/scene/MaterialEnvironment';
import type { FurnitureKind } from './src/interiors/interiorTypes';

const assets = DETAILED_ASSETS.filter(asset => asset.kind.startsWith('atelier_') || asset.kind.startsWith('refined_') || ['luxury_cloud_bed', 'luxury_wing_bed', 'luxury_cane_bed', 'luxury_arch_bed', 'luxury_canopy_bed', 'asset_carved_bed'].includes(asset.kind));
const views = { Front: [0.65, 0.75, -1.7], Overhead: [0.18, 2.2, -0.95], Back: [-0.7, 0.7, 1.7], Side: [1.8, 0.6, 0.1] } as const;
function Camera({ extent, height, view }: {extent:number; height:number; view:keyof typeof views}) {
  const camera = useThree(state => state.camera);
  useEffect(() => { const p = views[view]; camera.position.set(p[0]*extent, height/2+p[1]*extent, p[2]*extent); camera.lookAt(0,height/2,0); camera.updateProjectionMatrix(); },[camera,extent,height,view]);
  return <OrbitControls makeDefault target={[0,height/2,0]} enablePan={false} />;
}
function Stats() {
  const gl = useThree(state => state.gl);
  let frames = 0, start = performance.now();
  useFrame(() => { frames++; const elapsed = performance.now()-start; if(elapsed>1000) { const panel=document.querySelector('#stats'); if(panel) panel.textContent=`${Math.round(frames*1000/elapsed)} rendered fps · ${gl.info.render.triangles.toLocaleString()} triangles/frame · ${gl.info.render.calls} draw calls · ${gl.info.memory.geometries} geometries · ${gl.info.memory.textures} textures`; frames=0;start=performance.now(); } });
  return null;
}
function Review() {
  const [kind,setKind]=useState(assets[0].kind as FurnitureKind);
  const [view,setView]=useState<keyof typeof views>('Front');
  const asset=assets.find(asset=>asset.kind===kind)!;
  const extent=Math.max(asset.width,asset.depth)/1000, height=asset.height/1000;
  return <div style={{height:'100vh',background:'#21332a',color:'#e7ede9',fontFamily:'system-ui'}}>
    <header style={{padding:'14px 24px'}}><h1 style={{fontSize:22,margin:'0 0 8px'}}>Actual sofa and bed model review</h1>
      <select aria-label="Review model" value={kind} onChange={event=>setKind(event.target.value as FurnitureKind)}>{assets.map(asset=><option key={asset.kind} value={asset.kind}>{asset.label}</option>)}</select>
      {Object.keys(views).map(name=><button key={name} onClick={()=>setView(name as keyof typeof views)}>{name}</button>)}
      <p style={{margin:'8px 0'}}>{asset.width} × {asset.depth} × {asset.height} mm · bundled production mesh and PBR materials · {view}</p><div id="stats">Loading rendered statistics…</div>
    </header>
    <div style={{height:'calc(100vh - 145px)'}}><Canvas shadows="percentage" dpr={[1,1.5]} camera={{fov:32,near:0.01,far:100}} gl={{antialias:true}}>
      <Camera extent={extent} height={height} view={view}/><Stats/>
      <ambientLight intensity={0.35}/><MaterialEnvironment intensity={0.85}/>
      <directionalLight castShadow intensity={2.5} position={[-5,8,-5]} shadow-mapSize={[2048,2048]} shadow-bias={-0.0002} shadow-normalBias={0.01} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5}/>
      <directionalLight intensity={0.5} position={[4,2,4]}/>
      <group scale={[asset.width/1000,height,asset.depth/1000]}><FurnitureShape kind={kind} designId="ivory-boucle" shadowsEnabled/></group>
      <mesh receiveShadow position={[0,-0.002,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[16,16]}/><meshStandardMaterial color="#758176" roughness={0.95}/></mesh>
    </Canvas></div>
  </div>;
}
document.body.style.margin='0';
createRoot(document.getElementById('root')!).render(<Review/>);
