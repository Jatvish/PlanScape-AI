import { useEffect, useRef, type PointerEvent } from 'react';
import type { Point2D, Room } from '../domain/floorPlan';
import type { FurnitureItem } from './interiorTypes';
import { getFurnitureCatalogEntry } from './interiorTypes';
import { getRoomFocusBounds } from './roomFocus';
import { getCeilingFeatureDesign, type CeilingFeature } from './ceilingTypes';
import { getCeilingFeaturePlanPosition } from './ceilingEditing';

export function CeilingPlanView({ room, rooms = [room], items, features, selectedId, placing, onPlace, onSelect, onMove, onDragStart, onDragEnd }: {
  readonly room: Room; readonly items: readonly FurnitureItem[]; readonly features: readonly CeilingFeature[];
  readonly rooms?: readonly Room[];
  readonly selectedId: string | null; readonly placing: boolean;
  readonly onPlace: (point: Point2D) => void; readonly onSelect: (id: string) => void;
  readonly onMove: (id: string, point: Point2D) => void;
  readonly onDragStart: () => void; readonly onDragEnd: () => void;
}) {
  const roomBounds = rooms.map(getRoomFocusBounds);
  const minX = Math.min(...roomBounds.map(bounds => bounds.minX));
  const minY = Math.min(...roomBounds.map(bounds => bounds.minY));
  const maxX = Math.max(...roomBounds.map(bounds => bounds.maxX));
  const maxY = Math.max(...roomBounds.map(bounds => bounds.maxY));
  const bounds = { minX, minY, width: maxX - minX, depth: maxY - minY, centreX: (minX + maxX) / 2, centreY: (minY + maxY) / 2 };
  const span = Math.max(bounds.width, bounds.depth);
  const pad = span * 0.04; const marker = span * 0.021;
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<{ id: string; pointer: number } | null>(null);
  useEffect(() => {
    const cancel = () => {
      const active = dragging.current;
      if (!active) return;
      dragging.current = null;
      if (svgRef.current?.hasPointerCapture(active.pointer)) svgRef.current.releasePointerCapture(active.pointer);
      onDragEnd();
    };
    window.addEventListener('blur', cancel);
    return () => { window.removeEventListener('blur', cancel); cancel(); };
  }, [onDragEnd]);
  const pointAt = (event: PointerEvent<SVGSVGElement>): Point2D | null => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [Math.round(point.x), Math.round(point.y)];
  };
  const endDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (dragging.current?.pointer !== event.pointerId) return;
    dragging.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    onDragEnd();
  };
  return <svg ref={svgRef} className="ceiling-plan-view" role="group" aria-label={rooms.length > 1 ? 'Ceiling top view of whole plan' : `Ceiling top view of ${room.name}`}
    viewBox={`${bounds.minX - pad} ${bounds.minY - pad} ${bounds.width + pad * 2} ${bounds.depth + pad * 2}`}
    onPointerDown={event => {
      if (!placing || event.button !== 0) return;
      const point = pointAt(event); if (point) onPlace(point);
    }}
    onPointerMove={event => {
      if (dragging.current?.pointer !== event.pointerId) return;
      const point = pointAt(event); if (point) onMove(dragging.current.id, point);
    }}
    onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
    {rooms.map(item => {
      const centre = getRoomFocusBounds(item);
      return <g key={item.id}>
        <polygon points={item.polygon.map(point => point.join(',')).join(' ')} className="ceiling-plan-room" />
        {rooms.length > 1 && <text x={centre.centreX} y={centre.centreY} textAnchor="middle" fontSize={Math.min(span * 0.019, centre.width / Math.max(1, item.name.length) * 1.2)}
          className="ceiling-plan-room-label" pointerEvents="none">{item.name}</text>}
        <title>{item.name}</title>
      </g>;
    })}
    {items.map(item => <g key={item.id} pointerEvents="none"
      transform={`translate(${item.position[0]},${item.position[1]}) rotate(${item.rotationDegrees})`}>
      <rect x={-item.bounds.width / 2} y={-item.bounds.depth / 2} width={item.bounds.width} height={item.bounds.depth}
        className="ceiling-plan-furniture" />
      <title>{getFurnitureCatalogEntry(item.kind).label}</title>
    </g>)}
    <path d={`M ${bounds.centreX - marker} ${bounds.centreY} h ${marker * 2} M ${bounds.centreX} ${bounds.centreY - marker} v ${marker * 2}`}
      className="ceiling-plan-centre" pointerEvents="none" />
    {features.map(feature => {
      const featureRoom = rooms.find(item => item.id === feature.roomId);
      if (!featureRoom) return null;
      const point = getCeilingFeaturePlanPosition(feature, featureRoom); const design = getCeilingFeatureDesign(feature.featureId);
      return <g key={feature.id} role="button" tabIndex={0} aria-label={`Select ${design.label} ${feature.id}`}
        aria-pressed={selectedId === feature.id} transform={`translate(${point[0]},${point[1]})`}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(feature.id); } }}
        onPointerDown={event => {
          if (placing || event.button !== 0) return;
          event.stopPropagation(); onSelect(feature.id);
          const svg = event.currentTarget.ownerSVGElement!;
          svg.setPointerCapture(event.pointerId); dragging.current = { id: feature.id, pointer: event.pointerId };
          onDragStart();
        }}>
        <circle r={marker * 1.7} className={selectedId === feature.id ? 'ceiling-plan-fixture selected' : 'ceiling-plan-fixture'} />
        <path transform={`rotate(${feature.rotationDegrees ?? 0})`} d={`M ${-marker} 0 h ${marker * 2} M 0 ${-marker} v ${marker * 2}`}
          className="ceiling-plan-fixture-axis" pointerEvents="none" />
        <text y={marker * 0.38} fontSize={marker * 1.15} textAnchor="middle" pointerEvents="none">{design.family === 'fan' ? 'F' : 'C'}</text>
        <title>{design.label}</title>
      </g>;
    })}
  </svg>;
}
