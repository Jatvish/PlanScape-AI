import type { CeilingFeature } from './ceilingTypes';
import type { KeyboardEvent, PointerEvent } from 'react';
import { DEFAULT_FIXTURE_LIGHT, hasCeilingLamp, type FixtureLightSettings } from './fixtureLightSettings';

export function FixtureLightControls({ feature, active, onUpdate, onBeginEdit, onEndEdit }: {
  readonly feature: CeilingFeature; readonly active: boolean; readonly onUpdate: (feature: CeilingFeature) => void;
  readonly onBeginEdit: () => void; readonly onEndEdit: () => void;
}) {
  if (!hasCeilingLamp(feature.featureId)) return <small>This fan has no integrated light.</small>;
  const light = feature.light ?? DEFAULT_FIXTURE_LIGHT;
  const update = (patch: Partial<FixtureLightSettings>) => onUpdate({ ...feature, light: { ...light, ...patch } });
  const rangeGesture = {
    onPointerDown: (event: PointerEvent<HTMLInputElement>) => { onBeginEdit(); event.currentTarget.setPointerCapture(event.pointerId); },
    onPointerUp: onEndEdit, onPointerCancel: onEndEdit, onLostPointerCapture: onEndEdit, onBlur: onEndEdit,
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (!event.repeat && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) onBeginEdit();
    },
    onKeyUp: onEndEdit,
  };
  return <fieldset className="fixture-light-controls">
    <legend>Fixture light</legend>
    <label className="room-look-check"><input aria-label="Fixture light on" type="checkbox" checked={light.enabled}
      onChange={event => update({ enabled: event.target.checked })} />Light on</label>
    <label>Brightness <output>{light.brightnessPercent}%</output><input aria-label="Fixture brightness" type="range"
      {...rangeGesture} min="0" max="200" step="5" value={light.brightnessPercent}
      onChange={event => update({ brightnessPercent: Number(event.target.value) })} /></label>
    <label>Light colour <output>{light.temperatureKelvin} K</output><input aria-label="Fixture colour temperature" type="range"
      {...rangeGesture} min="2000" max="6500" step="100" value={light.temperatureKelvin}
      onChange={event => update({ temperatureKelvin: Number(event.target.value) })} /><small>Warm ← → Cool</small></label>
    <small>{!light.enabled || light.brightnessPercent === 0 ? 'Light is off.' : active ? 'Illuminating this view.'
      : 'Light is paused in this view. Focus its room, approach it in the walkthrough, or check its height above the floor.'}</small>
  </fieldset>;
}
