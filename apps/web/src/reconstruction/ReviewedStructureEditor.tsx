import { useState } from 'react';

import { formatMillimetresAsFeetAndInches, parseArchitecturalLengthInput } from './spatialReview';
import type {
  ReviewedWallAddition,
  ReviewedWallClassification,
} from './reconstructionTypes';

interface ReviewedStructureEditorProps {
  readonly onOpenPreview: () => void;
  readonly onWallsChange: (walls: readonly ReviewedWallAddition[]) => void;
  readonly walls: readonly ReviewedWallAddition[];
}

function parseLength(value: string): number | null {
  if (/^0(?:\.0+)?\s*(?:mm)?$/iu.test(value.trim())) return 0;
  return parseArchitecturalLengthInput(value);
}

function nextId(prefix: string, entries: readonly { readonly id: string }[]): string {
  const highest = entries.reduce((current, entry) => {
    const match = new RegExp(`^${prefix}-(\\d+)$`).exec(entry.id);
    return match ? Math.max(current, Number(match[1])) : current;
  }, 0);
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`;
}

export function ReviewedStructureEditor({
  onOpenPreview,
  onWallsChange,
  walls,
}: ReviewedStructureEditorProps) {
  const [startX, setStartX] = useState('0 mm');
  const [startY, setStartY] = useState('0 mm');
  const [endX, setEndX] = useState('1000 mm');
  const [endY, setEndY] = useState('0 mm');
  const [thickness, setThickness] = useState('150 mm');
  const [height, setHeight] = useState('3000 mm');
  const [classification, setClassification] = useState<ReviewedWallClassification>('PARTITION');
  const [error, setError] = useState<string | null>(null);

  const addWall = () => {
    const values = [startX, startY, endX, endY, thickness, height].map(parseLength);
    if (values.some((value) => value === null)) {
      setError('Use millimetres or feet/inches for every wall measurement.');
      return;
    }
    const [startXMm, startYMm, endXMm, endYMm, thicknessMm, heightMm] = values as number[];
    if (startXMm === endXMm && startYMm === endYMm) {
      setError('Wall start and end cannot be the same point.');
      return;
    }
    if (thicknessMm <= 0 || heightMm <= 0) {
      setError('Wall thickness and height must be greater than zero.');
      return;
    }
    onWallsChange([
      ...walls,
      {
        id: nextId('manual-wall', walls),
        startMm: { x: startXMm, y: startYMm },
        endMm: { x: endXMm, y: endYMm },
        thicknessMm,
        heightMm,
        classification,
      },
    ]);
    setError(null);
  };


  return (
    <section className="reviewed-structure-editor" id="reviewed-structural-layout">
      <div>
        <div className="eyebrow">Human structural layout review</div>
        <h3>Correct walls and classify balcony edges</h3>
        <p>
          Add a measured divider or exterior wall only when the generated room boundaries are insufficient. Then explicitly classify balcony or terrace edges. A railing is created only for a reviewed exposed edge.
        </p>
      </div>

      <section className="reviewed-structure-section">
        <h4>Add measured structural wall</h4>
        <p>All values are reviewed measurements. They are stored in millimetres and are not AI evidence.</p>
        <div className="reviewed-structure-form">
          <label>Start X<input onChange={(event) => setStartX(event.target.value)} value={startX} /></label>
          <label>Start Y<input onChange={(event) => setStartY(event.target.value)} value={startY} /></label>
          <label>End X<input onChange={(event) => setEndX(event.target.value)} value={endX} /></label>
          <label>End Y<input onChange={(event) => setEndY(event.target.value)} value={endY} /></label>
          <label>Thickness<input onChange={(event) => setThickness(event.target.value)} value={thickness} /></label>
          <label>Height<input onChange={(event) => setHeight(event.target.value)} value={height} /></label>
          <label>
            Wall role
            <select onChange={(event) => setClassification(event.target.value as ReviewedWallClassification)} value={classification}>
              <option value="PARTITION">Internal partition</option>
              <option value="EXTERIOR">Exterior wall</option>
            </select>
          </label>
          <button onClick={addWall} type="button">Add reviewed wall</button>
        </div>
        {walls.length > 0 && (
          <div className="reviewed-structure-list">
            {walls.map((wall) => (
              <div key={wall.id}>
                <strong>{wall.id}</strong>
                <span>{wall.classification.toLowerCase()} - ({formatMillimetresAsFeetAndInches(wall.startMm.x)}, {formatMillimetresAsFeetAndInches(wall.startMm.y)}) to ({formatMillimetresAsFeetAndInches(wall.endMm.x)}, {formatMillimetresAsFeetAndInches(wall.endMm.y)})</span>
                <button onClick={() => onWallsChange(walls.filter((item) => item.id !== wall.id))} type="button">Remove</button>
              </div>
            ))}
          </div>
        )}
        <button onClick={onOpenPreview} type="button">Generate reviewed walls in 3D</button>
      </section>

      {error && <p className="evidence-message evidence-message--error">{error}</p>}
    </section>
  );
}
