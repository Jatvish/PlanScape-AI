import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  CanvasTexture,
  DoubleSide,
  LinearFilter,
  Plane,
  RepeatWrapping,
  Vector3,
} from 'three';

import type { Wall } from '../domain/floorPlan';
import { mmToWorld } from '../geometry/scale';
import type { WallSolid } from '../geometry/wallSegmentation';
import {
  createWallFinishPanels,
  getWallLengthMm,
  getWallSolidSurfaceTransform,
  getWallSurfaceTransform,
  worldPointToWallSurfaceCoordinates,
} from './wallFinishGeometry';
import {
  getWallFinishDesign,
  type WallDivider,
  type WallDividerOrientation,
  type WallFinishId,
  type WallFinishState,
  type WallFinishSurfaceBounds,
  type WallFinishTool,
  type WallSurfaceSide,
} from './wallFinishTypes';

interface WallCoordinateEvent {
  readonly side: WallSurfaceSide;
  readonly solidId: string;
  readonly surfaceBounds: WallFinishSurfaceBounds;
  readonly uMm: number;
  readonly vMm: number;
  readonly wall: Wall;
}

interface WallFinishLayerProps {
  readonly editing: boolean;
  readonly onArea: (
    event: WallCoordinateEvent,
    end: readonly [uMm: number, vMm: number],
  ) => void;
  readonly onDividerAdd: (
    event: WallCoordinateEvent,
    orientation: WallDividerOrientation,
  ) => void;
  readonly onDividerMove: (wall: Wall, dividerId: string, offsetMm: number) => void;
  readonly onFill: (event: WallCoordinateEvent) => void;
  readonly state: WallFinishState;
  readonly tool: WallFinishTool;
  readonly wallSolids: readonly WallSolid[];
  readonly walls: readonly Wall[];
}

interface PointerCaptureTarget {
  releasePointerCapture(pointerId: number): void;
  setPointerCapture(pointerId: number): void;
}

function captureTarget(event: ThreeEvent<PointerEvent>): PointerCaptureTarget {
  return event.target as unknown as PointerCaptureTarget;
}

interface AreaDraft extends WallCoordinateEvent {
  readonly currentU: number;
  readonly currentV: number;
  readonly pointerId: number;
}

function stopInteraction(event: ThreeEvent<PointerEvent>): void {
  event.stopPropagation();
  event.nativeEvent.preventDefault();
  event.nativeEvent.stopImmediatePropagation();
}

function createFinishTexture(finishId: WallFinishId): CanvasTexture {
  const finish = getWallFinishDesign(finishId);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is required for wall finishes.');
  context.fillStyle = finish.primary;
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = finish.secondary;
  context.fillStyle = finish.secondary;
  context.lineWidth = 3;

  if (finish.pattern === 'linen') {
    context.globalAlpha = 0.38;
    for (let line = 4; line < 128; line += 8) {
      context.beginPath(); context.moveTo(line, 0); context.lineTo(line, 128); context.stroke();
      context.beginPath(); context.moveTo(0, line); context.lineTo(128, line); context.stroke();
    }
  } else if (finish.pattern === 'geometric') {
    context.lineWidth = 7;
    for (let offset = -128; offset < 256; offset += 48) {
      context.beginPath(); context.moveTo(offset, 128); context.lineTo(offset + 128, 0); context.stroke();
    }
  } else if (finish.pattern === 'botanical') {
    context.globalAlpha = 0.58;
    context.lineWidth = 4;
    for (const origin of [18, 70, 122]) {
      context.beginPath();
      context.moveTo(origin, 138);
      context.bezierCurveTo(origin - 20, 96, origin + 24, 58, origin - 4, -10);
      context.stroke();
      for (let y = 24; y < 118; y += 28) {
        context.beginPath();
        context.ellipse(origin + (y % 56 === 0 ? -10 : 10), y, 10, 5, y * 0.04, 0, Math.PI * 2);
        context.fill();
      }
    }
  } else if (finish.pattern === 'metal') {
    const gradient = context.createLinearGradient(0, 0, 128, 0);
    gradient.addColorStop(0, finish.primary);
    gradient.addColorStop(0.32, finish.secondary);
    gradient.addColorStop(0.5, finish.primary);
    gradient.addColorStop(0.72, finish.secondary);
    gradient.addColorStop(1, finish.primary);
    context.globalAlpha = 0.88;
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  } else if (finish.pattern === 'quilted') {
    context.globalAlpha = 0.48;
    context.lineWidth = 3;
    for (let offset = -128; offset < 256; offset += 32) {
      context.beginPath(); context.moveTo(offset, 0); context.lineTo(offset + 128, 128); context.stroke();
      context.beginPath(); context.moveTo(offset, 128); context.lineTo(offset + 128, 0); context.stroke();
    }
    for (let y = 16; y < 128; y += 32) {
      for (let x = 16; x < 128; x += 32) {
        context.beginPath(); context.arc(x, y, 2.5, 0, Math.PI * 2); context.fill();
      }
    }
  } else if (finish.pattern === 'wood' || finish.pattern === 'fluted') {
    const width = finish.pattern === 'fluted' ? 12 : 24;
    for (let x = 0; x < 128; x += width) {
      context.globalAlpha = x % (width * 2) === 0 ? 0.55 : 0.3;
      context.fillRect(x, 0, Math.max(3, width / 4), 128);
    }
  } else if (finish.pattern === 'stone' || finish.pattern === 'marble' || finish.pattern === 'plaster') {
    context.globalAlpha = finish.pattern === 'marble' ? 0.52 : 0.22;
    for (let line = 0; line < 6; line += 1) {
      context.beginPath();
      context.moveTo(-20, 18 + line * 24);
      context.bezierCurveTo(28, line * 17, 74, 52 + line * 11, 148, 20 + line * 18);
      context.stroke();
    }
  }
  context.globalAlpha = 1;
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearFilter;
  return texture;
}

function FinishPanel({ panel }: { readonly panel: ReturnType<typeof createWallFinishPanels>[number] }) {
  const finish = getWallFinishDesign(panel.finishId);
  const texture = useMemo(() => {
    const created = createFinishTexture(panel.finishId);
    created.repeat.set(Math.max(1, panel.dimensions[0] / 0.7), Math.max(1, panel.dimensions[1] / 0.7));
    return created;
  }, [panel.dimensions, panel.finishId]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group
      name={panel.id}
      position={panel.position}
      rotation={[0, panel.rotationY, 0]}
    >
      <mesh raycast={() => null}>
        <boxGeometry args={panel.dimensions} />
        <meshStandardMaterial map={texture} roughness={0.74} />
      </mesh>
      {finish.relief && (
        <WallRelief
          finish={finish}
          height={panel.dimensions[1]}
          outward={panel.side === 'left' ? 1 : -1}
          surfaceDepth={panel.dimensions[2]}
          width={panel.dimensions[0]}
        />
      )}
    </group>
  );
}

function WallRelief({
  finish,
  height,
  outward,
  surfaceDepth,
  width,
}: {
  readonly finish: ReturnType<typeof getWallFinishDesign>;
  readonly height: number;
  readonly outward: 1 | -1;
  readonly surfaceDepth: number;
  readonly width: number;
}) {
  const depth = 0.018;
  const z = outward * (surfaceDepth / 2 + depth / 2 + 0.001);
  const material = (colour: string) => <meshStandardMaterial color={colour} roughness={0.68} />;

  if (finish.relief === 'ribbed' || finish.relief === 'planked' || finish.relief === 'scalloped') {
    const targetSpacing = finish.relief === 'ribbed' ? 0.11 : finish.relief === 'scalloped' ? 0.18 : 0.28;
    const count = Math.min(28, Math.max(2, Math.round(width / targetSpacing)));
    const spacing = width / count;
    return (
      <group>
        {Array.from({ length: count }, (_, index) => {
          const x = -width / 2 + spacing * (index + 0.5);
          const variation = finish.relief === 'planked' ? 0.72 + (index % 3) * 0.1 : 0.72;
          const localDepth = finish.relief === 'planked' ? depth * (0.65 + (index % 3) * 0.22) : depth;
          if (finish.relief === 'scalloped') {
            return (
              <mesh key={index} position={[x, 0, z]} raycast={() => null} scale={[spacing * 0.82, height, localDepth * 1.8]}>
                <cylinderGeometry args={[0.5, 0.5, 1, 18]} />
                {material(index % 2 === 0 ? finish.secondary : finish.primary)}
              </mesh>
            );
          }
          return (
            <mesh key={index} position={[x, 0, outward * (surfaceDepth / 2 + localDepth / 2 + 0.001)]} raycast={() => null}>
              <boxGeometry args={[spacing * variation, height * 0.96, localDepth]} />
              {material(index % 2 === 0 ? finish.secondary : finish.primary)}
            </mesh>
          );
        })}
      </group>
    );
  }

  if (finish.relief === 'coffered') {
    const columns = Math.min(6, Math.max(2, Math.round(width / 0.75)));
    const rows = Math.min(4, Math.max(2, Math.round(height / 0.8)));
    return (
      <group>
        {Array.from({ length: columns + 1 }, (_, index) => (
          <mesh key={`v:${index}`} position={[-width / 2 + width * index / columns, 0, z]} raycast={() => null}>
            <boxGeometry args={[0.045, height, depth]} />
            {material(finish.secondary)}
          </mesh>
        ))}
        {Array.from({ length: rows + 1 }, (_, index) => (
          <mesh key={`h:${index}`} position={[0, -height / 2 + height * index / rows, z]} raycast={() => null}>
            <boxGeometry args={[width, 0.045, depth]} />
            {material(finish.secondary)}
          </mesh>
        ))}
      </group>
    );
  }

  if (finish.relief === 'chevron') {
    const columns = Math.min(12, Math.max(2, Math.round(width / 0.42)));
    const rows = Math.min(7, Math.max(2, Math.round(height / 0.48)));
    const cellWidth = width / columns;
    const cellHeight = height / rows;
    const stripLength = Math.min(cellWidth * 1.25, cellHeight * 0.9);
    return (
      <group>
        {Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (__, column) => (
          <mesh
            key={`${row}:${column}`}
            position={[-width / 2 + cellWidth * (column + 0.5), -height / 2 + cellHeight * (row + 0.5), z]}
            raycast={() => null}
            rotation={[0, 0, (column + row) % 2 === 0 ? 0.62 : -0.62]}
          >
            <boxGeometry args={[stripLength, 0.035, depth]} />
            {material((column + row) % 2 === 0 ? finish.secondary : finish.primary)}
          </mesh>
        )))}
      </group>
    );
  }

  if (finish.relief === 'woven') {
    const verticalCount = Math.min(18, Math.max(4, Math.round(width / 0.18)));
    const horizontalCount = Math.min(14, Math.max(4, Math.round(height / 0.18)));
    return (
      <group>
        {Array.from({ length: verticalCount }, (_, index) => (
          <mesh key={`v:${index}`} position={[-width / 2 + width * (index + 0.5) / verticalCount, 0, z]} raycast={() => null}>
            <boxGeometry args={[0.035, height * 0.98, depth]} />
            {material(index % 2 === 0 ? finish.secondary : finish.primary)}
          </mesh>
        ))}
        {Array.from({ length: horizontalCount }, (_, index) => (
          <mesh key={`h:${index}`} position={[0, -height / 2 + height * (index + 0.5) / horizontalCount, z + outward * 0.008]} raycast={() => null}>
            <boxGeometry args={[width * 0.98, 0.035, depth]} />
            {material(index % 2 === 0 ? finish.primary : finish.secondary)}
          </mesh>
        ))}
      </group>
    );
  }

  const arches = Math.min(8, Math.max(2, Math.round(width / 0.6)));
  const archWidth = width / arches;
  const radius = Math.min(archWidth * 0.38, height * 0.2);
  return (
    <group>
      {Array.from({ length: arches }, (_, index) => {
        const x = -width / 2 + archWidth * (index + 0.5);
        return (
          <group key={index}>
            <mesh position={[x, height * 0.12, z]} raycast={() => null}>
              <torusGeometry args={[radius, 0.025, 8, 24, Math.PI]} />
              {material(finish.secondary)}
            </mesh>
            {([-radius, radius] as const).map((offset) => (
              <mesh key={offset} position={[x + offset, -height * 0.18, z]} raycast={() => null}>
                <boxGeometry args={[0.045, height * 0.6, depth]} />
                {material(finish.secondary)}
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function rayPointOnWall(
  event: ThreeEvent<PointerEvent>,
  wall: Wall,
  side: WallSurfaceSide,
): readonly [number, number, number] | null {
  const surface = getWallSurfaceTransform(wall, side, 4);
  const deltaX = wall.end[0] - wall.start[0];
  const deltaY = wall.end[1] - wall.start[1];
  const length = Math.hypot(deltaX, deltaY);
  const sign = side === 'left' ? 1 : -1;
  const normal = new Vector3(sign * -deltaY / length, 0, sign * deltaX / length);
  const intersection = event.ray.intersectPlane(
    new Plane().setFromNormalAndCoplanarPoint(normal, new Vector3(...surface.position)),
    new Vector3(),
  );
  return intersection ? [intersection.x, intersection.y, intersection.z] : null;
}

function DividerGuide({
  divider,
  onMove,
  wall,
}: {
  readonly divider: WallDivider;
  readonly onMove: (wall: Wall, dividerId: string, offsetMm: number) => void;
  readonly wall: Wall;
}) {
  const [dragging, setDragging] = useState(false);
  const surface = getWallSurfaceTransform(wall, divider.side, 5);
  const wallLength = getWallLengthMm(wall);
  const vertical = divider.orientation === 'vertical';
  const localX = vertical ? mmToWorld(divider.offsetMm - wallLength / 2) : 0;
  const localY = vertical ? 0 : mmToWorld(divider.offsetMm - wall.height / 2);
  const width = vertical ? 0.018 : surface.dimensions[0];
  const height = vertical ? surface.dimensions[1] : 0.018;
  const hitWidth = vertical ? 0.11 : surface.dimensions[0];
  const hitHeight = vertical ? surface.dimensions[1] : 0.11;
  return (
    <group position={surface.position} rotation={[0, surface.rotationY, 0]}>
      <mesh position={[localX, localY, 0.006]} raycast={() => null}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial color="#f4c66e" depthTest={false} />
      </mesh>
      <mesh
        onPointerDown={(event) => {
          stopInteraction(event);
          setDragging(true);
          captureTarget(event).setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!dragging) return;
          stopInteraction(event);
          const point = rayPointOnWall(event, wall, divider.side);
          if (!point) return;
          const coordinate = worldPointToWallSurfaceCoordinates(wall, point);
          onMove(wall, divider.id, vertical ? coordinate.uMm : coordinate.vMm);
        }}
        onPointerUp={(event) => {
          if (!dragging) return;
          stopInteraction(event);
          setDragging(false);
          captureTarget(event).releasePointerCapture(event.pointerId);
        }}
        position={[localX, localY, 0.008]}
      >
        <planeGeometry args={[hitWidth, hitHeight]} />
        <meshBasicMaterial color="#f4c66e" opacity={0.04} side={DoubleSide} transparent />
      </mesh>
    </group>
  );
}

export function WallFinishLayer({
  editing,
  onArea,
  onDividerAdd,
  onDividerMove,
  onFill,
  state,
  tool,
  wallSolids,
  walls,
}: WallFinishLayerProps) {
  const [areaDraft, setAreaDraft] = useState<AreaDraft | null>(null);
  const [hoveredSurface, setHoveredSurface] = useState<WallCoordinateEvent | null>(null);
  const panels = useMemo(
    () => createWallFinishPanels(walls, wallSolids, state),
    [state, wallSolids, walls],
  );
  const wallsById = useMemo(() => new Map(walls.map((wall) => [wall.id, wall])), [walls]);
  const handleCoordinates = (
    event: ThreeEvent<PointerEvent>,
    wall: Wall,
    side: WallSurfaceSide,
    solid: WallSolid,
  ): WallCoordinateEvent => {
    const coordinates = worldPointToWallSurfaceCoordinates(wall, [event.point.x, event.point.y, event.point.z]);
    const surface = getWallSolidSurfaceTransform(wall, solid, side);
    return {
      wall,
      side,
      solidId: solid.id,
      surfaceBounds: { uStartMm: surface.uStartMm, uEndMm: surface.uEndMm },
      ...coordinates,
    };
  };

  return (
    <group name="wall-finish-layer">
      {panels.map((panel) => <FinishPanel key={panel.id} panel={panel} />)}

      {editing && state.dividers.map((divider) => {
        const wall = wallsById.get(divider.wallId);
        return wall ? <DividerGuide divider={divider} key={divider.id} onMove={onDividerMove} wall={wall} /> : null;
      })}

      {editing && tool !== 'navigate' && wallSolids.flatMap((solid) => {
        const wall = wallsById.get(solid.wallId);
        if (!wall) return [];
        return (['left', 'right'] as const).map((side) => {
          const surface = getWallSolidSurfaceTransform(wall, solid, side, 4);
          const surfaceUCentre = (surface.uStartMm + surface.uEndMm) / 2;
          const surfaceVCentre = (surface.vStartMm + surface.vEndMm) / 2;
          const draftForSurface = tool === 'area' && areaDraft?.solidId === solid.id && areaDraft.side === side ? areaDraft : null;
          const hoverForSurface = hoveredSurface?.solidId === solid.id && hoveredSurface.side === side
            ? hoveredSurface
            : null;
          const draftWidth = draftForSurface ? Math.abs(draftForSurface.currentU - draftForSurface.uMm) : 0;
          const draftHeight = draftForSurface ? Math.abs(draftForSurface.currentV - draftForSurface.vMm) : 0;
          const draftX = draftForSurface
            ? mmToWorld((draftForSurface.currentU + draftForSurface.uMm) / 2 - surfaceUCentre)
            : 0;
          const draftY = draftForSurface
            ? mmToWorld((draftForSurface.currentV + draftForSurface.vMm) / 2 - surfaceVCentre)
            : 0;
          const dividerVertical = tool === 'divider_vertical';
          const dividerHorizontal = tool === 'divider_horizontal';
          const dividerPreviewX = hoverForSurface && dividerVertical
            ? mmToWorld(hoverForSurface.uMm - surfaceUCentre)
            : 0;
          const dividerPreviewY = hoverForSurface && dividerHorizontal
            ? mmToWorld(hoverForSurface.vMm - surfaceVCentre)
            : 0;
          return (
            <group key={`${wall.id}:${solid.id}:${side}`} position={surface.position} rotation={[0, surface.rotationY, 0]}>
              {hoverForSurface && (
                <mesh position={[0, 0, 0.009]} raycast={() => null}>
                  <planeGeometry args={surface.dimensions} />
                  <meshBasicMaterial
                    color={dividerVertical || dividerHorizontal ? '#f6c453' : '#71e4ac'}
                    depthTest={false}
                    opacity={dividerVertical || dividerHorizontal ? 0.08 : 0.14}
                    side={DoubleSide}
                    transparent
                  />
                </mesh>
              )}
              {hoverForSurface && (dividerVertical || dividerHorizontal) && (
                <mesh
                  position={[dividerPreviewX, dividerPreviewY, 0.016]}
                  raycast={() => null}
                  renderOrder={20}
                >
                  <planeGeometry args={dividerVertical
                    ? [0.026, surface.dimensions[1]]
                    : [surface.dimensions[0], 0.026]}
                  />
                  <meshBasicMaterial color="#ffd34f" depthTest={false} side={DoubleSide} />
                </mesh>
              )}
              {draftForSurface && draftWidth > 0 && draftHeight > 0 && (
                <mesh position={[draftX, draftY, 0.012]} raycast={() => null}>
                  <planeGeometry args={[mmToWorld(draftWidth), mmToWorld(draftHeight)]} />
                  <meshBasicMaterial color="#74e0ad" opacity={0.38} side={DoubleSide} transparent />
                </mesh>
              )}
              <mesh
                onPointerDown={(event) => {
                  stopInteraction(event);
                  const coordinateEvent = handleCoordinates(event, wall, side, solid);
                  setHoveredSurface(coordinateEvent);
                  if (tool === 'fill') onFill(coordinateEvent);
                  else if (tool === 'divider_vertical' || tool === 'divider_horizontal') {
                    onDividerAdd(coordinateEvent, tool === 'divider_vertical' ? 'vertical' : 'horizontal');
                  } else if (tool === 'area') {
                    setAreaDraft({ ...coordinateEvent, currentU: coordinateEvent.uMm, currentV: coordinateEvent.vMm, pointerId: event.pointerId });
                    captureTarget(event).setPointerCapture(event.pointerId);
                  }
                }}
                onPointerMove={(event) => {
                  const coordinates = handleCoordinates(event, wall, side, solid);
                  event.stopPropagation();
                  setHoveredSurface(coordinates);
                  if (areaDraft && areaDraft.pointerId === event.pointerId && tool === 'area' && areaDraft.solidId === solid.id && areaDraft.side === side) {
                    event.nativeEvent.preventDefault();
                    setAreaDraft((current) => current ? { ...current, currentU: coordinates.uMm, currentV: coordinates.vMm } : null);
                  }
                }}
                onPointerOut={() => {
                  if (!areaDraft) setHoveredSurface(null);
                }}
                onPointerUp={(event) => {
                  if (!areaDraft || areaDraft.pointerId !== event.pointerId || tool !== 'area') return;
                  stopInteraction(event);
                  const coordinates = handleCoordinates(event, wall, side, solid);
                  if (areaDraft.solidId === solid.id && areaDraft.side === side) {
                    onArea(areaDraft, [coordinates.uMm, coordinates.vMm]);
                  }
                  setAreaDraft(null);
                  setHoveredSurface(handleCoordinates(event, wall, side, solid));
                  captureTarget(event).releasePointerCapture(event.pointerId);
                }}
              >
                <planeGeometry args={surface.dimensions} />
                <meshBasicMaterial color="#80d9af" opacity={0.012} side={DoubleSide} transparent />
              </mesh>
            </group>
          );
        });
      })}
    </group>
  );
}
