/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { AnimationMixer, Box3, Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import lock from '../../public/assets/walkthrough/asset-lock.json';

let asset: GLTF;
beforeAll(async () => {
  const data = readFileSync(new URL('../../public/assets/walkthrough/person.glb', import.meta.url));
  asset = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
});
describe('licensed local walking human', () => {
  it('matches the recorded package, contains only idle/walk/run and has no remote dependencies', () => {
    const data = readFileSync(new URL('../../public/assets/walkthrough/person.glb', import.meta.url));
    expect(createHash('sha256').update(data).digest('hex')).toBe(lock.sha256);
    expect(lock.license).toBe('CC0-1.0');
    expect(new Set(asset.animations.map(clip => clip.name))).toEqual(new Set(['Idle', 'Walk', 'Run']));
    const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString());
    expect(json.buffers.every((buffer: { uri?: string }) => !buffer.uri)).toBe(true);
    expect(json.images ?? []).toEqual([]);
  });
  it.each([1200, 1778, 2200])('scales the actual standing human to %i mm from its feet', height => {
    const model = clone(asset.scene);
    const scale = height / 1000 / lock.standingHeight;
    model.scale.setScalar(scale); model.position.y = -lock.standingMinY * scale;
    model.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(model, true);
    expect(bounds.min.y).toBeCloseTo(0, 4);
    expect(bounds.getSize(new Vector3()).y).toBeCloseTo(height / 1000, 4);
  });
  it('animates cloned bones without moving the root or altering another instance', () => {
    const first = clone(asset.scene), second = clone(asset.scene);
    const mixer = new AnimationMixer(first);
    const bone = first.getObjectByName('thigh_l')!;
    const otherBone = second.getObjectByName('thigh_l')!;
    const original = otherBone.quaternion.clone();
    mixer.clipAction(asset.animations.find(clip => clip.name === 'Walk')!).play(); mixer.update(0.35);
    expect(bone.quaternion.equals(original)).toBe(false);
    expect(otherBone.quaternion.equals(original)).toBe(true);
    expect(first.position.length()).toBe(0);
    const bounds = new Box3().setFromObject(first, true);
    expect(Math.abs(bounds.getCenter(new Vector3()).z)).toBeLessThan(0.3);
    mixer.stopAllAction(); mixer.uncacheRoot(first);
  });
  it('restores a relaxed idle after the setup/cleanup/setup cycle used by StrictMode', () => {
    const model = clone(asset.scene), mixer = new AnimationMixer(model);
    const bone = model.getObjectByName('upperarm_l')!;
    const rest = bone.quaternion.clone();
    const idle = mixer.clipAction(asset.animations.find(clip => clip.name === 'Idle')!);
    idle.reset().play(); mixer.update(0);
    expect(bone.quaternion.equals(rest)).toBe(false);
    mixer.stopAllAction();
    idle.reset().play(); mixer.update(0.1);
    expect(bone.quaternion.equals(rest)).toBe(false);
  });
});
