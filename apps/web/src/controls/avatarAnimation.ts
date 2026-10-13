import { AnimationMixer, type AnimationClip, type Object3D } from 'three';
import { locomotionWeights } from './playerMotion';

/** Private imperative Three.js state, independent from React renders. */
export class AvatarAnimation {
  readonly mixer;
  readonly actions;
  private weights = { Idle: 1, Walk: 0, Run: 0 };
  private stridePhase = 0;

  constructor(model: Object3D, clips: readonly AnimationClip[]) {
    this.mixer = new AnimationMixer(model);
    this.actions = Object.fromEntries(clips.map(clip => [clip.name, this.mixer.clipAction(clip)]));
  }

  start(): void {
    this.weights = { Idle: 1, Walk: 0, Run: 0 };
    this.stridePhase = 0;
    for (const [name, action] of Object.entries(this.actions)) {
      action.reset().setEffectiveWeight(name === 'Idle' ? 1 : 0).play();
      if (name !== 'Idle') action.setEffectiveTimeScale(0);
    }
    this.mixer.update(0);
  }

  stop(): void { this.mixer.stopAllAction(); }

  update(speed: number, active: boolean, delta: number, height: number): void {
    const dt = Math.max(0, Math.min(delta, 0.05));
    const desired = locomotionWeights(speed, active);
    const blend = -Math.expm1(-18 * dt);
    for (const name of ['Idle', 'Walk', 'Run'] as const) {
      this.weights[name] += (desired[name] - this.weights[name]) * blend;
      this.actions[name].setEffectiveWeight(this.weights[name]);
    }
    // Keep walk/run feet in the same gait phase instead of restarting clips.
    // Cadence follows real travel and height, including movement along a wall.
    const strideLength = (1.3 * desired.Walk + 2.5 * desired.Run) / Math.max(0.001, desired.Walk + desired.Run);
    if (active && speed > 0.025) this.stridePhase = (this.stridePhase + speed * dt / (strideLength * height / 1.778)) % 1;
    for (const name of ['Walk', 'Run'] as const) {
      this.actions[name].time = this.stridePhase * this.actions[name].getClip().duration;
    }
    this.mixer.update(dt);
  }
}
