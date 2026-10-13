import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  DoubleSide, Matrix4, Ray,
  Plane,
  Vector3,
} from 'three';

import type { Wall } from '../domain/floorPlan';
import { WallSurfaceMaterial } from './WallSurfaceMaterial';
import { mmToWorld } from '../geometry/scale';
import type { WallSolid } from '../geometry/wallSegmentation';
import {
  createWallFinishPanels,
  createWallFinishSurfaceGeometry,
  getWallLengthMm,
  getWallSolidSurfaceTransform,
  getWallSurfaceTransform,
  worldPointToWallSurfaceCoordinates,
} from './wallFinishGeometry';
import {
  getWallFinishDesign,
  type WallDivider,
  type WallDividerOrientation,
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
  readonly worldToLocalMatrix?: Matrix4;
  readonly shadows?: boolean;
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

function FinishPanel({ panel, shadows }: { readonly panel: ReturnType<typeof createWallFinishPanels>[number]; readonly shadows: boolean }) {
  const finish = getWallFinishDesign(panel.finishId);
  const geometry = useMemo(() => createWallFinishSurfaceGeometry(panel.dimensions[0], panel.dimensions[1], panel.side),
    [panel.dimensions, panel.side]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group name={panel.id} position={panel.position} rotation={[0, panel.rotationY, 0]}>
      <mesh geometry={geometry} position={[0, 0, panel.side === 'left' ? 0.002 : -0.002]} raycast={() => null} receiveShadow={shadows}>
        <WallSurfaceMaterial finishId={panel.finishId} width={panel.dimensions[0]} height={panel.dimensions[1]}
          uStartMm={panel.uStartMm} vStartMm={panel.vStartMm} />
      </mesh>
      {finish.relief && (
        <WallRelief finish={finish} height={panel.dimensions[1]} outward={panel.side === 'left' ? 1 : -1}
          surfaceDepth={panel.dimensions[2]} width={panel.dimensions[0]} shadows={shadows} />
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
  shadows,
}: {
  readonly finish: ReturnType<typeof getWallFinishDesign>;
  readonly height: number;
  readonly outward: 1 | -1;
  readonly surfaceDepth: number;
  readonly width: number;
  readonly shadows: boolean;
}) {
  const depth = 0.018;
  const z = outward * (surfaceDepth / 2 + depth / 2 + 0.001);
  const material = (localWidth = 0.045, localHeight = height) => <WallSurfaceMaterial
    finishId={finish.id} width={localWidth} height={localHeight} uStartMm={0} vStartMm={0} />;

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
              <mesh key={index} position={[x, 0, z]} raycast={() => null} scale={[spacing * 0.82, height, localDepth * 1.8]} castShadow={shadows} receiveShadow={shadows}>
                <cylinderGeometry args={[0.5, 0.5, 1, 18]} />
                {material(spacing * 0.82, height)}
              </mesh>
            );
          }
          return (
            <mesh key={index} position={[x, 0, outward * (surfaceDepth / 2 + localDepth / 2 + 0.001)]} raycast={() => null} castShadow={shadows} receiveShadow={shadows}>
              <boxGeometry args={[spacing * variation, height * 0.96, localDepth]} />
              {material(spacing * variation, height * 0.96)}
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
            {material()}
          </mesh>
        ))}
        {Array.from({ length: rows + 1 }, (_, index) => (
          <mesh key={`h:${index}`} position={[0, -height / 2 + height * index / rows, z]} raycast={() => null}>
            <boxGeometry args={[width, 0.045, depth]} />
            {material(width, 0.045)}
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
            {material(stripLength, 0.035)}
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
            {material(0.035, height * 0.98)}
          </mesh>
        ))}
        {Array.from({ length: horizontalCount }, (_, index) => (
          <mesh key={`h:${index}`} position={[0, -height / 2 + height * (index + 0.5) / horizontalCount, z + outward * 0.008]} raycast={() => null}>
            <boxGeometry args={[width * 0.98, 0.035, depth]} />
            {material(width * 0.98, 0.035)}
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
              {material(radius * Math.PI, 0.05)}
            </mesh>
            {([-radius, radius] as const).map((offset) => (
              <mesh key={offset} position={[x + offset, -height * 0.18, z]} raycast={() => null}>
                <boxGeometry args={[0.045, height * 0.6, depth]} />
                {material(0.045, height * 0.6)}
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function rayPointOnWall(
  ray: Ray,
  wall: Wall,
  side: WallSurfaceSide,
): readonly [number, number, number] | null {
  const surface = getWallSurfaceTransform(wall, side, 4);
  const deltaX = wall.end[0] - wall.start[0];
  const deltaY = wall.end[1] - wall.start[1];
  const length = Math.hypot(deltaX, deltaY);
  const sign = side === 'left' ? 1 : -1;
  const normal = new Vector3(sign * -deltaY / length, 0, sign * deltaX / length);
  const intersection = ray.intersectPlane(
    new Plane().setFromNormalAndCoplanarPoint(normal, new Vector3(...surface.position)),
    new Vector3(),
  );
  return intersection ? [intersection.x, intersection.y, intersection.z] : null;
}

function DividerGuide({
  toLocalRay,
  divider,
  onMove,
  wall,
}: {
  readonly toLocalRay: (ray: Ray) => Ray;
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
          const point = rayPointOnWall(toLocalRay(event.ray), wall, divider.side);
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
  worldToLocalMatrix,
  shadows = false,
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
    const local = event.point.clone().applyMatrix4(worldToLocalMatrix ?? new Matrix4());
    const coordinates = worldPointToWallSurfaceCoordinates(wall, [local.x, local.y, local.z]);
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
      {panels.map((panel) => <FinishPanel key={panel.id} panel={panel} shadows={shadows} />)}

      {editing && state.dividers.map((divider) => {
        const wall = wallsById.get(divider.wallId);
        return wall ? <DividerGuide toLocalRay={ray => ray.clone().applyMatrix4(worldToLocalMatrix ?? new Matrix4())} divider={divider} key={divider.id} onMove={onDividerMove} wall={wall} /> : null;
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
