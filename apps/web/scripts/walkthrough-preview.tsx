/* eslint-disable react-refresh/only-export-components -- standalone offline entry */
// Offline asset-review entry; not part of the product bundle or saved schema.
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { StrictMode, Suspense, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WalkingAvatar, type AvatarPose } from '../src/controls/WalkingAvatar';

function Preview() {
  const pose = useRef<AvatarPose>({ x: 0, y: 0, z: 0, heading: 0, speed: 0, active: true, visible: true });
  const [motion, setMotion] = useState('Idle');
  const [height, setHeight] = useState(1778);
  return <>
    <div style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
      <strong>Human / real walkthrough component</strong>
      {['Idle', 'Walk', 'Run'].map(name => <button key={name} type="button" aria-pressed={motion === name}
        onClick={() => { setMotion(name); pose.current.speed = name === 'Walk' ? 2.4 : name === 'Run' ? 5 : 0; }}>{name}</button>)}
      <label>Person height <select value={height} onChange={event => setHeight(Number(event.target.value))}>
        {[1200, 1778, 2200].map(value => <option key={value} value={value}>{value} mm</option>)}
      </select></label>
      <span>Drag to inspect front, back and feet</span>
    </div>
    <div style={{ height: 'calc(100dvh - 65px)' }}>
      <Canvas shadows camera={{ position: [2.2, 1.45, 3.7], fov: 38 }}>
        <color attach="background" args={['#c6ceca']} />
        <ambientLight intensity={1.2} />
        <directionalLight position={[3, 5, 4]} intensity={3} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-4, 3, -2]} intensity={1.1} />
        <Suspense fallback={null}><WalkingAvatar height={height / 1000} pose={pose} /></Suspense>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} /><meshStandardMaterial color="#969e97" roughness={0.9} />
        </mesh>
        <OrbitControls target={[0, 0.9, 0]} />
      </Canvas>
    </div>
  </>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
