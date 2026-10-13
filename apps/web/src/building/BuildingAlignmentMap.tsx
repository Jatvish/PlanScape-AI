import type { BuildingModel } from './buildingModel';
import { alignedStorey, stairFootprint } from './buildingModel';

/** Same derived coordinates as the scene, flattened for checking floor registration. */
export function BuildingAlignmentMap({ building, selectedId }: { readonly building: BuildingModel; readonly selectedId: string }) {
  const storeys = building.storeys.map(alignedStorey);
  const points = storeys.flatMap(s => s.plan.rooms.flatMap(r => r.polygon));
  const minX = Math.min(...points.map(p => p[0])), minY = Math.min(...points.map(p => p[1]));
  const width = Math.max(...points.map(p => p[0])) - minX, height = Math.max(...points.map(p => p[1])) - minY;
  const margin = Math.max(width, height) * 0.06;
  return <figure className="building-alignment-map">
    <figcaption>Floor alignment · top view</figcaption>
    <svg role="img" aria-label="Floor alignment overlay: selected floor solid, other floors dashed" viewBox={`${minX - margin} ${minY - margin} ${width + 2 * margin} ${height + 2 * margin}`}>
      {storeys.filter(s => s.id !== selectedId).map(s => <g key={s.id} fill="none" stroke="#acbcc5" strokeDasharray="6 4">{s.plan.rooms.map(r => <polygon key={r.id} points={r.polygon.map(p => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke"><title>{s.name} · {r.name}</title></polygon>)}</g>)}
      {storeys.filter(s => s.id === selectedId).map(s => <g key={s.id} fill="#88b59d44" stroke="#a6d8b9">{s.plan.rooms.map(r => <polygon key={r.id} points={r.polygon.map(p => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke"><title>{s.name} · {r.name}</title></polygon>)}</g>)}
      {building.stairs.filter(s => s.lowerStoreyId === selectedId || s.upperStoreyId === selectedId).map(s => <polygon key={s.id} points={stairFootprint(s).map(p => p.join(',')).join(' ')} fill="#d7b67466" stroke="#f0cb80" vectorEffect="non-scaling-stroke"><title>{s.name}</title></polygon>)}
    </svg>
    <p>Solid green: selected floor. Dashed: other floors. Gold: stairs. Apply floor to update this overlay and the 3D scene.</p>
  </figure>;
}
