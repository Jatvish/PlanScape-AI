/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { AnimationMixer, Box3, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import lock from '../../public/assets/walkthrough/human-asset-lock.json';
import { AvatarAnimation } from './avatarAnimation';

const data = readFileSync(new URL('../../public/assets/walkthrough/human.glb', import.meta.url));
const jsonLength = data.readUInt32LE(12);
const doc = JSON.parse(data.subarray(20, 20 + jsonLength).toString());
let asset: GLTF;
beforeAll(async () => {
  // Exercise the actual geometry/skin/motion in Node without an image decoder.
  // Full embedded textures are inspected in the browser, and checked below.
  const geometryDoc = structuredClone(doc);
  delete geometryDoc.images; delete geometryDoc.textures;
  for (const material of geometryDoc.materials) {
    delete material.normalTexture;
    delete material.pbrMetallicRoughness.baseColorTexture;
  }
  let json = Buffer.from(JSON.stringify(geometryDoc));
  json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const binary = data.subarray(28 + jsonLength);
  const header = Buffer.alloc(20);
  header.write('glTF'); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + json.length + binary.length, 8);
  header.writeUInt32LE(json.length, 12); header.write('JSON', 16);
  const binHeader = Buffer.alloc(8); binHeader.writeUInt32LE(binary.length); binHeader.write('BIN\0', 4);
  const glb = Buffer.concat([header, json, binHeader, binary]);
  asset = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
});

describe('clothed local human avatar', () => {
  it('has licensed embedded face/eyes/hair, joined clothing and only the three retained motions', () => {
    expect(createHash('sha256').update(data).digest('hex')).toBe(lock.sha256);
    expect(lock.license).toBe('CC0-1.0');
    expect(lock.triangles).toBeLessThan(35000);
    expect(lock.bytes).toBeLessThan(4 * 1024 * 1024);
    expect(doc.images.length).toBe(5);
    expect(doc.images.every((image: { uri?: string; bufferView?: number }) => image.uri === undefined && image.bufferView !== undefined)).toBe(true);
    expect(doc.buffers.every((buffer: { uri?: string }) => !buffer.uri)).toBe(true);
    expect(doc.nodes.filter((node: { mesh?: number; skin?: number }) => node.mesh !== undefined).every((node: { skin?: number }) => node.skin === 0)).toBe(true);
    expect(doc.materials.map((material: { name: string }) => material.name)).toContain('Slate blue cotton T-shirt');
    expect(new Set(asset.animations.map(clip => clip.name))).toEqual(new Set(['Idle', 'Walk', 'Run']));
  });
  it.each([1200, 1778, 2200])('retains physical standing height and foot origin at %i mm', heightMm => {
    const model = clone(asset.scene), scale = heightMm / 1000 / lock.standingHeight;
    model.scale.setScalar(scale); model.position.y = -lock.standingMinY * scale;
    model.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(model, true);
    expect(bounds.min.y).toBeCloseTo(0, 4);
    expect(bounds.getSize(new Vector3()).y).toBeCloseTo(heightMm / 1000, 4);
  });
  it.each(['Idle', 'Walk', 'Run'])('keeps %s in place with valid independent skin weights', name => {
    const model = clone(asset.scene), other = clone(asset.scene), mixer = new AnimationMixer(model);
    const clip = asset.animations.find(item => item.name === name)!;
    const action = mixer.clipAction(clip).play();
    const rest = other.getObjectByName('thigh_l')!.quaternion.clone();
    for (let frame = 0; frame < 20; frame++) {
      mixer.setTime(clip.duration * frame / 20); model.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(model, true);
      expect(Math.abs(bounds.getCenter(new Vector3()).z)).toBeLessThan(0.3);
      expect(bounds.min.y).toBeGreaterThan(lock.standingMinY - 0.06);
      // Sprint includes the original airborne phase; idle/walk remain grounded.
      expect(bounds.min.y).toBeLessThan(lock.standingMinY + (name === 'Run' ? 0.35 : 0.006));
      expect(model.position.length()).toBe(0);
    }
    expect(other.getObjectByName('thigh_l')!.quaternion.equals(rest)).toBe(true);
    model.traverse(object => {
      if (!(object instanceof SkinnedMesh)) return;
      const weights = object.geometry.getAttribute('skinWeight');
      for (let i = 0; i < weights.count; i++) expect(weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i)).toBeCloseTo(1, 5);
    });
    action.stop(); mixer.uncacheRoot(model);
  });
  it('blends actual clips through sprint and release without restarting gait phase', () => {
    const controller = new AvatarAnimation(clone(asset.scene), asset.animations);
    controller.start();
    for (let frame = 0; frame < 60; frame++) controller.update(2.4, true, 1 / 60, 1.778);
    expect(controller.actions.Walk.getEffectiveWeight()).toBeGreaterThan(0.99);
    const phase = controller.actions.Walk.time / controller.actions.Walk.getClip().duration;
    controller.update(3.21, true, 1 / 60, 1.778);
    const nextPhase = controller.actions.Walk.time / controller.actions.Walk.getClip().duration;
    expect((nextPhase - phase + 1) % 1).toBeGreaterThan(0);
    expect((nextPhase - phase + 1) % 1).toBeLessThan(0.1);
    expect(controller.actions.Run.time / controller.actions.Run.getClip().duration).toBeCloseTo(nextPhase, 8);
    for (let frame = 0; frame < 60; frame++) {
      controller.update(5, true, 1 / 60, 1.778);
      expect(Object.values(controller.actions).reduce((sum, action) => sum + action.getEffectiveWeight(), 0)).toBeCloseTo(1, 10);
    }
    expect(controller.actions.Run.getEffectiveWeight()).toBeGreaterThan(0.99);
    for (let frame = 0; frame < 30; frame++) controller.update(5, false, 1 / 60, 1.778);
    expect(controller.actions.Idle.getEffectiveWeight()).toBeGreaterThan(0.999);
    controller.stop(); controller.start();
    expect(controller.actions.Idle.getEffectiveWeight()).toBe(1);
    expect(controller.actions.Walk.getEffectiveWeight()).toBe(0);
  });
  it('keeps walking and sprinting on the same left/right stride phase', () => {
    const samples = ['Walk', 'Run'].map(name => {
      const model = clone(asset.scene), mixer = new AnimationMixer(model);
      const clip = asset.animations.find(item => item.name === name)!;
      mixer.clipAction(clip).play();
      const values = Array.from({ length: 24 }, (_, frame) => {
        mixer.setTime(clip.duration * frame / 24); model.updateMatrixWorld(true);
        return model.getObjectByName('foot_l')!.getWorldPosition(new Vector3()).z - model.getObjectByName('foot_r')!.getWorldPosition(new Vector3()).z;
      });
      mixer.stopAllAction();
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      return values.map(value => value - average);
    });
    const covariance = samples[0].reduce((sum, value, i) => sum + value * samples[1][i], 0);
    const magnitudes = samples.map(values => Math.hypot(...values));
    expect(covariance / (magnitudes[0] * magnitudes[1])).toBeGreaterThan(0.5);
  });
});
