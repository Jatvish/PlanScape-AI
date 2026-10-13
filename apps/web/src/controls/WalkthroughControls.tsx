import { useId, useState } from 'react';
import { formatInteriorMeasurement, parseInteriorMeasurement, type InteriorMeasurementUnit } from '../interiors/interiorMeasurements';
import { DEFAULT_WALKTHROUGH, playerDimensions, type WalkthroughSettings } from './walkthroughSettings';

export function WalkthroughControls({ value = DEFAULT_WALKTHROUGH, active, onChange }: {
  readonly value?: WalkthroughSettings;
  readonly active: boolean;
  readonly onChange: (value: WalkthroughSettings) => void;
}) {
  const [unit, setUnit] = useState<InteriorMeasurementUnit>('ft_in');
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hintId = useId();
  const errorId = useId();
  const apply = () => {
    const height = parseInteriorMeasurement(draft ?? formatInteriorMeasurement(value.heightMm, unit), unit);
    try {
      playerDimensions(height ?? Number.NaN);
      onChange({ ...value, heightMm: height! });
      setDraft(null); setError(null);
    } catch (issue) { setError((issue as Error).message); }
  };
  return <fieldset className="person-controls">
    <legend>Walkthrough person</legend>
    <form className="person-height-row" onSubmit={event => { event.preventDefault(); apply(); }}>
      <label>Height<input aria-label="Person height" disabled={active} aria-invalid={error ? true : undefined}
        aria-describedby={`${hintId}${error ? ` ${errorId}` : ''}`}
        value={draft ?? formatInteriorMeasurement(value.heightMm, unit)} onChange={event => { setDraft(event.target.value); setError(null); }} /></label>
      <label>Units<select aria-label="Person height units" disabled={active} value={unit}
        onChange={event => { setUnit(event.target.value as InteriorMeasurementUnit); setDraft(null); setError(null); }}>
        <option value="mm">Millimetres</option><option value="ft_in">Feet / inches</option>
      </select></label>
      <button type="submit" disabled={active} aria-label="Apply person height">Apply</button>
    </form>
    <small id={hintId}>{active ? 'Return to Overview to change height safely.' : '1200–2200 mm. Applies to the person, eye level and clearance in both walking views.'}</small>
    {error && <p role="alert" id={errorId}>{error}</p>}
  </fieldset>;
}
