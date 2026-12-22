import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Group, Mesh, SkinnedMesh } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { useShadowRefresh } from '../scene/useShadowRefresh';
import { AvatarAnimation } from './avatarAnimation';
import { createAvatarContactShadow } from './avatarContactShadow';
import humanAsset from '../../public/assets/walkthrough/human-asset-lock.json';

export interface AvatarPose {
  x: number; y: number; z: number; heading: number; speed: number; active: boolean; visible: boolean;
}
interface Props {
  readonly height: number;
  readonly pose: RefObject<AvatarPose>;
}

/** A separately cloned skeleton; no animation can mutate the loader's cached asset. */
export function WalkingAvatar({ height, pose }: Props) {
  const gltf = useGLTF(`${import.meta.env.BASE_URL}assets/walkthrough/human.glb`);
  const group = useRef<Group>(null);
  const contactShadow = useMemo(() => createAvatarContactShadow(), []);
  const instance = useMemo(() => {
    const model = clone(gltf.scene);
    model.traverse(object => { if (object instanceof Mesh) { object.castShadow = false; object.receiveShadow = true; object.frustumCulled = false; } });
    return { model, animation: new AvatarAnimation(model, gltf.animations) };
  }, [gltf]);
  useShadowRefresh(instance);
  useEffect(() => {
    instance.animation.start();
    // StrictMode replays setup, so keep action bindings reusable. Free only
    // cloned skeleton textures; cached geometry and materials remain shared.
    return () => {
      instance.animation.stop();
      instance.model.traverse(object => { if (object instanceof SkinnedMesh) object.skeleton.dispose(); });
    };
  }, [instance]);
  useEffect(() => {
    return () => contactShadow.dispose();
  }, [contactShadow]);
  useFrame((_, delta) => {
    if (!group.current) return;
    const state = pose.current;
    group.current.position.set(state.x, state.y, state.z);
    group.current.rotation.y = state.heading;
    group.current.visible = state.visible;
    instance.animation.update(state.speed, state.active, delta, height);
    // The human receives existing lighting/shadows, while its soft ground cue
    // moves with the body. Apartment shadow maps remain cached during walking.
  }, -5);
  const scale = height / humanAsset.standingHeight;
  // Ordinary/slimmer proportions; standing height and the physics capsule stay
  // unchanged. Only this presentation mesh is narrowed.
  return <group ref={group} name="walkthrough-person">
    <primitive object={instance.model} dispose={null} scale={[scale * 0.84, scale, scale * 0.88]} position={[0, -humanAsset.standingMinY * scale, 0]} />
    <mesh name="walkthrough-contact-shadow" rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}
      scale={[Math.min(0.58, height * 0.32), Math.min(0.5, height * 0.25), 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={contactShadow} transparent opacity={0.4} depthWrite={false} toneMapped={false} />
    </mesh>
  </group>;
}
