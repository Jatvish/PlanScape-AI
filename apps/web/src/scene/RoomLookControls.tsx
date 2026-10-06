import { DEFAULT_ROOM_LOOK, type RoomLookSettings } from './roomLook';

export function RoomLookControls({ value = DEFAULT_ROOM_LOOK, onChange }: {
  readonly value?: RoomLookSettings;
  readonly onChange: (value: RoomLookSettings) => void;
}) {
  const update = (patch: Partial<RoomLookSettings>) => onChange({ ...value, ...patch });
  return <details className="room-look-controls">
    <summary>Room lighting &amp; detail</summary>
    <div className="room-look-content">
      <label>Render quality<select aria-label="Room render quality" value={value.quality}
        onChange={event => update({ quality: event.target.value as RoomLookSettings['quality'] })}>
        <option value="editing">Editing · lighter GPU load</option>
        <option value="presentation">Presentation · soft shadows</option>
      </select></label>
      <label>Exposure <output>{value.exposure.toFixed(2)}</output><input aria-label="Room exposure" type="range"
        min="0.4" max="1.8" step="0.05" value={value.exposure}
        onChange={event => update({ exposure: Number(event.target.value) })} /></label>
      <label>Sun direction <output>{value.sunAzimuthDegrees}°</output><input aria-label="Sun direction" type="range"
        min="0" max="360" step="5" value={value.sunAzimuthDegrees}
        onChange={event => update({ sunAzimuthDegrees: Number(event.target.value) })} /></label>
      <label>Sun height <output>{value.sunElevationDegrees}°</output><input aria-label="Sun height" type="range"
        min="10" max="80" step="1" value={value.sunElevationDegrees}
        onChange={event => update({ sunElevationDegrees: Number(event.target.value) })} /></label>
      <label className="room-look-check"><input type="checkbox" checked={value.daylight}
        onChange={event => update({ daylight: event.target.checked })} />Window daylight</label>
      <label className="room-look-check"><input type="checkbox" checked={value.skirting}
        onChange={event => update({ skirting: event.target.checked })} />Ivory skirting · 120 mm</label>
      <small>Focus a room for tighter shadows. Presentation enables shadows and up to two window lights. Sun controls are artistic, not geographic. Skirting is decorative only.</small>
      <small>Edit placed fixtures in Ceiling to switch their lights on and adjust brightness and colour. Editing illuminates up to two fixtures; Presentation up to four. Fixture shadows stay active to limit light passing through walls.</small>
      <button type="button" onClick={() => onChange(DEFAULT_ROOM_LOOK)}>Reset lighting &amp; detail</button>
    </div>
  </details>;
}
