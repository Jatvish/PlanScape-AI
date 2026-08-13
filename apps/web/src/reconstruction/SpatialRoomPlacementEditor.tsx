import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { FloorPlan, Point2D } from '../domain/floorPlan';
import {
  openingFromWallSpan,
  pointAtWallOffset,
  snapPointToWall,
  snapPointToWalls,
  type OpeningPlacementRequest,
  type WallSnap,
} from './graphicalOpeningPlacement';
import type { RoomReviewPlacement } from './reconstructionPresentation';
import type {
  ProposalRoom,
  ReviewedExteriorEdgeAddition,
  ReviewedOpeningAddition,
  ReviewedRoomAddition,
} from './reconstructionTypes';
import {
  calculateMillimetresPerPixel,
  draggedRoomPlacement,
  feetAndInchesToMillimetres,
  formatMillimetresAsFeetAndInches,
  millimetresToFeetAndInchesParts,
  nextDeterministicReviewId,
  parseArchitecturalLengthInput,
  placementFromNormalizedPoint,
  rectangleFromPlanPoints,
  resolvedRoomSides,
  roomSizeForRotation,
  type PlanRectangle,
  type SourceImageSize,
  type SpatialPoint,
} from './spatialReview';

interface SpatialRoomPlacementEditorProps {
  readonly onOpeningPlacementCancel: () => void;
  readonly onOpeningPlacementComplete: (
    opening: ReviewedOpeningAddition | ReviewedExteriorEdgeAddition,
  ) => void;
  readonly onPlacementsChange: (
    placements: Readonly<Record<string, RoomReviewPlacement>>,
  ) => void;
  readonly onRoomAdditionsChange: (
    additions: readonly ReviewedRoomAddition[],
  ) => void;
  readonly openingAdditions: readonly ReviewedOpeningAddition[];
  readonly openingPlacement: OpeningPlacementRequest | null;
  readonly placements: Readonly<Record<string, RoomReviewPlacement>>;
  readonly reviewedFloorPlan: FloorPlan | null;
  readonly roomAdditions: readonly ReviewedRoomAddition[];
  readonly rooms: readonly ProposalRoom[];
}

type CalibrationUnit = 'ft_in' | 'mm';
type PlacementTarget =
  | { readonly id: string; readonly kind: 'proposal' }
  | { readonly id: string; readonly kind: 'addition' };
type DrawTarget =
  | { readonly kind: 'proposal'; readonly roomId: string }
  | { readonly kind: 'addition'; readonly name: string };

interface RoomDragState {
  readonly offsetMm: SpatialPoint;
  readonly placement: RoomReviewPlacement;
  readonly pointerId: number;
  readonly target: PlacementTarget;
}

interface RoomDrawState {
  readonly current: SpatialPoint;
  readonly pointerId: number;
  readonly start: SpatialPoint;
  readonly target: DrawTarget;
}

interface OpeningSnapState {
  readonly request: OpeningPlacementRequest;
  readonly snap: WallSnap;
}

function displayedRoomName(room: ProposalRoom, index: number): string {
  return `${room.normalizedLabel.value ?? room.rawLabels[0] ?? room.id} #${index + 1}`;
}

function initialCalibrationUnit(rooms: readonly ProposalRoom[]): CalibrationUnit {
  return rooms.some((room) =>
    room.dimensions.rawEvidence.some((value) => /['′]/u.test(value)),
  )
    ? 'ft_in'
    : 'mm';
}

function inputNumber(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function asPlacement(addition: ReviewedRoomAddition): RoomReviewPlacement {
  return { ...addition, rotationDegrees: 0 };
}

function targetKey(target: PlacementTarget): string {
  return `${target.kind}:${target.id}`;
}

export function SpatialRoomPlacementEditor({
  onOpeningPlacementCancel,
  onOpeningPlacementComplete,
  onPlacementsChange,
  onRoomAdditionsChange,
  openingAdditions,
  openingPlacement,
  placements,
  reviewedFloorPlan,
  roomAdditions,
  rooms,
}: SpatialRoomPlacementEditorProps) {
  const dimensionedRooms = useMemo(
    () => rooms.filter((room) => resolvedRoomSides(room) !== null),
    [rooms],
  );
  const firstSideMm = resolvedRoomSides(dimensionedRooms[0])?.[0] ?? 0;
  const firstImperial = millimetresToFeetAndInchesParts(firstSideMm) ?? [0, 0];
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<RoomDragState | null>(null);
  const drawStateRef = useRef<RoomDrawState | null>(null);
  const suppressClickRef = useRef(false);
  const [dragState, setDragState] = useState<RoomDragState | null>(null);
  const [drawState, setDrawState] = useState<RoomDrawState | null>(null);
  const [drawTarget, setDrawTarget] = useState<DrawTarget | null>(null);
  const [firstOpeningState, setFirstOpeningState] =
    useState<OpeningSnapState | null>(null);
  const [hoveredOpeningState, setHoveredOpeningState] =
    useState<OpeningSnapState | null>(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<SourceImageSize | null>(null);
  const [calibrationPoints, setCalibrationPoints] = useState<
    readonly SpatialPoint[]
  >([]);
  const [calibrationUnit, setCalibrationUnit] = useState<CalibrationUnit>(
    initialCalibrationUnit(rooms),
  );
  const [calibrationLengthMm, setCalibrationLengthMm] = useState(
    firstSideMm > 0 ? inputNumber(firstSideMm) : '',
  );
  const [calibrationFeet, setCalibrationFeet] = useState(
    inputNumber(firstImperial[0]),
  );
  const [calibrationInches, setCalibrationInches] = useState(
    inputNumber(firstImperial[1]),
  );
  const [selectedRoomId, setSelectedRoomId] = useState(
    dimensionedRooms[0]?.id ?? rooms[0]?.id ?? '',
  );
  const [rotation, setRotation] =
    useState<RoomReviewPlacement['rotationDegrees']>(0);

  useEffect(
    () => () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    },
    [imageUrl],
  );

  const firstOpeningSnap =
    firstOpeningState?.request === openingPlacement
      ? firstOpeningState.snap
      : null;
  const hoveredOpeningSnap =
    hoveredOpeningState?.request === openingPlacement
      ? hoveredOpeningState.snap
      : null;

  const knownLengthMm = useMemo(
    () =>
      calibrationUnit === 'mm'
        ? Number(calibrationLengthMm)
        : feetAndInchesToMillimetres(
            Number(calibrationFeet),
            Number(calibrationInches),
          ),
    [
      calibrationFeet,
      calibrationInches,
      calibrationLengthMm,
      calibrationUnit,
    ],
  );

  const millimetresPerPixel = useMemo(() => {
    if (calibrationPoints.length !== 2 || !imageSize || knownLengthMm === null) {
      return null;
    }
    const [first, second] = calibrationPoints;
    return calculateMillimetresPerPixel(first, second, imageSize, knownLengthMm);
  }, [calibrationPoints, imageSize, knownLengthMm]);

  const totalWidthMm =
    imageSize && millimetresPerPixel
      ? imageSize.width * millimetresPerPixel
      : null;
  const totalHeightMm =
    imageSize && millimetresPerPixel
      ? imageSize.height * millimetresPerPixel
      : null;

  const replaceDragState = (next: RoomDragState | null) => {
    dragStateRef.current = next;
    setDragState(next);
  };

  const replaceDrawState = (next: RoomDrawState | null) => {
    drawStateRef.current = next;
    setDrawState(next);
  };

  const resetCalibrationPoints = () => {
    setCalibrationPoints([]);
    replaceDragState(null);
    replaceDrawState(null);
    setDrawTarget(null);
  };

  const selectBlueprint = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.item(0) ?? null;
    setImageUrl(file ? URL.createObjectURL(file) : null);
    setImageSize(null);
    resetCalibrationPoints();
    onPlacementsChange({});
    onRoomAdditionsChange([]);
    onOpeningPlacementCancel();
  };

  const normalizedPointFromClient = (
    clientX: number,
    clientY: number,
  ): SpatialPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height)),
    };
  };

  const planPointFromClient = (
    clientX: number,
    clientY: number,
  ): SpatialPoint | null => {
    const normalized = normalizedPointFromClient(clientX, clientY);
    if (!normalized || totalWidthMm === null || totalHeightMm === null) {
      return null;
    }
    return {
      x: normalized.x * totalWidthMm,
      y: normalized.y * totalHeightMm,
    };
  };

  const selectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    setRotation(placements[roomId]?.rotationDegrees ?? 0);
    setDrawTarget(null);
    setInputError(null);
  };

  const interactWithBlueprint = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (!imageSize) return;
    const point = normalizedPointFromClient(event.clientX, event.clientY);
    if (!point) return;
    if (calibrationPoints.length < 2) {
      setCalibrationPoints([...calibrationPoints, point]);
      return;
    }
    if (openingPlacement && reviewedFloorPlan && millimetresPerPixel) {
      const planPoint = planPointFromClient(event.clientX, event.clientY);
      if (!planPoint) return;
      const point: Point2D = [planPoint.x, planPoint.y];
      const toleranceMm = Math.max(100, millimetresPerPixel * 18);
      if (!firstOpeningSnap) {
        const snap = snapPointToWalls(
          point,
          reviewedFloorPlan.walls,
          toleranceMm,
        );
        if (!snap) {
          setInputError('Click closer to one of the highlighted generated walls.');
          return;
        }
        setFirstOpeningState({ request: openingPlacement, snap });
        setHoveredOpeningState({ request: openingPlacement, snap });
        setInputError(null);
        return;
      }
      const wall = reviewedFloorPlan.walls.find(
        (candidate) => candidate.id === firstOpeningSnap.wallId,
      );
      const second = wall
        ? snapPointToWall(point, wall, toleranceMm)
        : null;
      if (!second) {
        setInputError('The second endpoint must be on the same highlighted wall.');
        return;
      }
      const existingIds = new Set(openingAdditions.map((opening) => opening.id));
      const opening = openingFromWallSpan(
        nextDeterministicReviewId('manual-opening', existingIds),
        openingPlacement,
        firstOpeningSnap,
        second,
      );
      if (!opening) {
        setInputError('Opening endpoints must be at least 100 mm apart on one wall.');
        return;
      }
      setFirstOpeningState(null);
      setHoveredOpeningState(null);
      setInputError(null);
      onOpeningPlacementComplete(opening);
      return;
    }
    if (!millimetresPerPixel || !selectedRoomId || drawTarget) return;
    const room = rooms.find((candidate) => candidate.id === selectedRoomId);
    const size = room ? roomSizeForRotation(room, rotation) : null;
    if (!size) {
      setInputError('This room needs a footprint drawn because two dimensions are not available.');
      return;
    }
    const placement = placementFromNormalizedPoint(
      point,
      imageSize,
      millimetresPerPixel,
      rotation,
      size[0],
      size[1],
    );
    if (!placement) return;
    onPlacementsChange({ ...placements, [selectedRoomId]: placement });
  };

  const updatePlacement = (roomId: string, placement: RoomReviewPlacement) => {
    onPlacementsChange({ ...placements, [roomId]: placement });
  };

  const updateAddition = (
    additionId: string,
    updates: Partial<ReviewedRoomAddition>,
  ) => {
    onRoomAdditionsChange(
      roomAdditions.map((addition) =>
        addition.id === additionId ? { ...addition, ...updates } : addition,
      ),
    );
  };

  const updateTargetPlacement = (
    target: PlacementTarget,
    placement: RoomReviewPlacement,
  ) => {
    if (target.kind === 'proposal') {
      updatePlacement(target.id, placement);
    } else {
      updateAddition(target.id, {
        xMm: placement.xMm,
        yMm: placement.yMm,
        widthMm: placement.widthMm,
        depthMm: placement.depthMm,
      });
    }
  };

  const updateCoordinate = (
    target: PlacementTarget,
    field: 'xMm' | 'yMm',
    value: string,
  ) => {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) return;
    if (target.kind === 'proposal') {
      const current = placements[target.id];
      if (current) updatePlacement(target.id, { ...current, [field]: numeric });
    } else {
      updateAddition(target.id, { [field]: numeric });
    }
  };

  const updateSize = (
    target: PlacementTarget,
    field: 'widthMm' | 'depthMm',
    value: string,
  ) => {
    const numeric = parseArchitecturalLengthInput(value);
    if (numeric === null) {
      setInputError('Enter a positive size such as 11′0″, 13′7½″, or 3352.8 mm.');
      return;
    }
    setInputError(null);
    if (target.kind === 'proposal') {
      const current = placements[target.id];
      if (current) updatePlacement(target.id, { ...current, [field]: numeric });
    } else {
      updateAddition(target.id, { [field]: numeric });
    }
  };

  const commitSizeOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur();
  };

  const removePlacement = (roomId: string) => {
    const next = { ...placements };
    delete next[roomId];
    onPlacementsChange(next);
  };

  const changeRotation = (
    nextRotation: RoomReviewPlacement['rotationDegrees'],
  ) => {
    const previousRotation = rotation;
    setRotation(nextRotation);
    const current = placements[selectedRoomId];
    if (current) {
      const previousQuarterTurn = previousRotation === 90 || previousRotation === 270;
      const nextQuarterTurn = nextRotation === 90 || nextRotation === 270;
      updatePlacement(selectedRoomId, {
        ...current,
        widthMm: previousQuarterTurn === nextQuarterTurn
          ? current.widthMm
          : current.depthMm,
        depthMm: previousQuarterTurn === nextQuarterTurn
          ? current.depthMm
          : current.widthMm,
        rotationDegrees: nextRotation,
      });
    }
  };

  const changeCalibrationUnit = (nextUnit: CalibrationUnit) => {
    if (nextUnit === calibrationUnit) return;
    if (nextUnit === 'ft_in') {
      const parts = millimetresToFeetAndInchesParts(Number(calibrationLengthMm));
      if (parts) {
        setCalibrationFeet(inputNumber(parts[0]));
        setCalibrationInches(inputNumber(parts[1]));
      }
    } else {
      const converted = feetAndInchesToMillimetres(
        Number(calibrationFeet),
        Number(calibrationInches),
      );
      if (converted !== null) setCalibrationLengthMm(inputNumber(converted));
    }
    setCalibrationUnit(nextUnit);
    resetCalibrationPoints();
  };

  const startDragging = (
    event: PointerEvent<HTMLButtonElement>,
    target: PlacementTarget,
    placement: RoomReviewPlacement,
  ) => {
    const pointer = planPointFromClient(event.clientX, event.clientY);
    if (!pointer || totalWidthMm === null || totalHeightMm === null) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (target.kind === 'proposal') selectRoom(target.id);
    replaceDragState({
      offsetMm: {
        x: pointer.x - placement.xMm,
        y: pointer.y - placement.yMm,
      },
      placement,
      pointerId: event.pointerId,
      target,
    });
  };

  const continueDragging = (event: PointerEvent<HTMLButtonElement>) => {
    const current = dragStateRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const pointer = planPointFromClient(event.clientX, event.clientY);
    if (!pointer || totalWidthMm === null || totalHeightMm === null) return;
    event.preventDefault();
    const placement = draggedRoomPlacement(
      pointer,
      current.offsetMm,
      [current.placement.widthMm, current.placement.depthMm],
      { width: totalWidthMm, height: totalHeightMm },
      current.placement.rotationDegrees,
    );
    if (placement) replaceDragState({ ...current, placement });
  };

  const finishDragging = (event: PointerEvent<HTMLButtonElement>) => {
    const current = dragStateRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    replaceDragState(null);
    updateTargetPlacement(current.target, current.placement);
  };

  const beginDrawing = (event: PointerEvent<HTMLDivElement>) => {
    if (openingPlacement || !drawTarget || calibrationPoints.length !== 2) return;
    const point = planPointFromClient(event.clientX, event.clientY);
    if (!point) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    replaceDrawState({
      current: point,
      pointerId: event.pointerId,
      start: point,
      target: drawTarget,
    });
  };

  const continueDrawing = (event: PointerEvent<HTMLDivElement>) => {
    const current = drawStateRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const point = planPointFromClient(event.clientX, event.clientY);
    if (!point) return;
    event.preventDefault();
    replaceDrawState({ ...current, current: point });
  };

  const trackOpeningWall = (event: PointerEvent<HTMLDivElement>) => {
    if (
      !openingPlacement ||
      !reviewedFloorPlan ||
      !millimetresPerPixel ||
      drawStateRef.current
    ) {
      return;
    }
    const planPoint = planPointFromClient(event.clientX, event.clientY);
    if (!planPoint) return;
    const point: Point2D = [planPoint.x, planPoint.y];
    const toleranceMm = Math.max(100, millimetresPerPixel * 18);
    if (firstOpeningSnap) {
      const wall = reviewedFloorPlan.walls.find(
        (candidate) => candidate.id === firstOpeningSnap.wallId,
      );
      const snap = wall ? snapPointToWall(point, wall, toleranceMm) : null;
      setHoveredOpeningState(
        snap ? { request: openingPlacement, snap } : null,
      );
    } else {
      const snap = snapPointToWalls(
        point,
        reviewedFloorPlan.walls,
        toleranceMm,
      );
      setHoveredOpeningState(
        snap ? { request: openingPlacement, snap } : null,
      );
    }
  };

  const handleCanvasPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    continueDrawing(event);
    trackOpeningWall(event);
  };

  const commitDrawnRectangle = (
    target: DrawTarget,
    rectangle: PlanRectangle,
  ) => {
    if (target.kind === 'proposal') {
      const placement: RoomReviewPlacement = {
        ...rectangle,
        rotationDegrees: 0,
      };
      setSelectedRoomId(target.roomId);
      setRotation(0);
      updatePlacement(target.roomId, placement);
      return;
    }
    const existingIds = new Set([
      ...rooms.map((room) => room.id),
      ...roomAdditions.map((addition) => addition.id),
    ]);
    onRoomAdditionsChange([
      ...roomAdditions,
      {
        id: nextDeterministicReviewId('manual-room', existingIds),
        name: target.name.trim(),
        ...rectangle,
      },
    ]);
    setNewRoomName('');
  };

  const finishDrawing = (event: PointerEvent<HTMLDivElement>) => {
    const current = drawStateRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    event.preventDefault();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const point = planPointFromClient(event.clientX, event.clientY) ?? current.current;
    const rectangle =
      totalWidthMm !== null && totalHeightMm !== null
        ? rectangleFromPlanPoints(current.start, point, {
            width: totalWidthMm,
            height: totalHeightMm,
          })
        : null;
    replaceDrawState(null);
    suppressClickRef.current = true;
    if (!rectangle) {
      setInputError('Draw a rectangle at least 100 mm wide and deep.');
      return;
    }
    setInputError(null);
    commitDrawnRectangle(current.target, rectangle);
    setDrawTarget(null);
  };

  const drawPreview =
    drawState && totalWidthMm !== null && totalHeightMm !== null
      ? rectangleFromPlanPoints(
          drawState.start,
          drawState.current,
          { width: totalWidthMm, height: totalHeightMm },
          0.001,
        )
      : null;

  const renderBox = (
    target: PlacementTarget,
    label: string,
    savedPlacement: RoomReviewPlacement,
  ) => {
    if (totalWidthMm === null || totalHeightMm === null) return null;
    const placement =
      dragState && targetKey(dragState.target) === targetKey(target)
        ? dragState.placement
        : savedPlacement;
    return (
      <button
        aria-label={`Drag ${label}`}
        className="spatial-room-box"
        data-addition={target.kind === 'addition'}
        data-dragging={
          dragState ? targetKey(dragState.target) === targetKey(target) : false
        }
        key={targetKey(target)}
        onClick={(event) => event.stopPropagation()}
        onPointerCancel={() => replaceDragState(null)}
        onPointerDown={(event) => startDragging(event, target, placement)}
        onPointerMove={continueDragging}
        onPointerUp={finishDragging}
        style={{
          height: `${(placement.depthMm / totalHeightMm) * 100}%`,
          left: `${(placement.xMm / totalWidthMm) * 100}%`,
          top: `${(placement.yMm / totalHeightMm) * 100}%`,
          width: `${(placement.widthMm / totalWidthMm) * 100}%`,
        }}
        type="button"
      >
        {label}
      </button>
    );
  };

  const sizeInputs = (
    target: PlacementTarget,
    placement: RoomReviewPlacement,
  ) => (
    <div className="spatial-room-size-inputs" role="cell">
      {(['widthMm', 'depthMm'] as const).map((field) => (
        <label key={`${targetKey(target)}-${field}-${placement[field]}`}>
          {field === 'widthMm' ? 'Width' : 'Depth'} (ft/in or mm)
          <input
            defaultValue={formatMillimetresAsFeetAndInches(placement[field])}
            inputMode="text"
            onBlur={(event) => updateSize(target, field, event.target.value)}
            onKeyDown={commitSizeOnEnter}
            type="text"
          />
          <small>{placement[field].toFixed(1)} mm</small>
        </label>
      ))}
    </div>
  );

  return (
    <section
      className="spatial-review-editor"
      id="reviewed-room-footprints"
      aria-labelledby="spatial-review-title"
    >
      <div>
        <div className="eyebrow">Human spatial calibration</div>
        <h3 id="spatial-review-title">Trace and place rooms on the blueprint</h3>
        <p>
          The image stays in this browser. Calibration, edited sizes, traced
          footprints, and positions become explicit review data; imported AI
          evidence remains unchanged.
        </p>
      </div>

      <label className="file-picker">
        <span>Blueprint image for placement</span>
        <input
          accept="image/png,image/jpeg,image/webp"
          onChange={selectBlueprint}
          type="file"
        />
        <small>Use a high-resolution PNG, JPEG, or WebP. Convert a PDF page first.</small>
      </label>

      <div className="spatial-review-calibration">
        <label>
          Calibration units
          <select
            onChange={(event) =>
              changeCalibrationUnit(event.target.value as CalibrationUnit)
            }
            value={calibrationUnit}
          >
            <option value="ft_in">Feet and inches</option>
            <option value="mm">Millimetres</option>
          </select>
        </label>
        {calibrationUnit === 'ft_in' ? (
          <>
            <label>
              Feet
              <input
                inputMode="decimal"
                min="0"
                onChange={(event) => {
                  setCalibrationFeet(event.target.value);
                  resetCalibrationPoints();
                }}
                step="1"
                type="number"
                value={calibrationFeet}
              />
            </label>
            <label>
              Inches
              <input
                inputMode="decimal"
                max="11.999"
                min="0"
                onChange={(event) => {
                  setCalibrationInches(event.target.value);
                  resetCalibrationPoints();
                }}
                step="0.125"
                type="number"
                value={calibrationInches}
              />
              <small>Use 7.5 for 7½ inches.</small>
            </label>
          </>
        ) : (
          <label>
            Known printed length (mm)
            <input
              inputMode="decimal"
              min="0"
              onChange={(event) => {
                setCalibrationLengthMm(event.target.value);
                resetCalibrationPoints();
              }}
              type="number"
              value={calibrationLengthMm}
            />
          </label>
        )}
        <button onClick={resetCalibrationPoints} type="button">
          Reset calibration points
        </button>
        <output>
          {millimetresPerPixel && knownLengthMm !== null
            ? `${millimetresPerPixel.toFixed(4)} mm/source pixel · ${inputNumber(knownLengthMm)} mm (${formatMillimetresAsFeetAndInches(knownLengthMm)})`
            : `Click ${2 - calibrationPoints.length} calibration point(s)`}
        </output>
      </div>

      <div className="spatial-review-selection">
        <label>
          Existing room to place
          <select
            onChange={(event) => selectRoom(event.target.value)}
            value={selectedRoomId}
          >
            {rooms.map((room, index) => (
              <option key={room.id} value={room.id}>
                {displayedRoomName(room, index)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Dimension orientation
          <select
            onChange={(event) =>
              changeRotation(
                Number(event.target.value) as RoomReviewPlacement['rotationDegrees'],
              )
            }
            value={rotation}
          >
            <option value={0}>Width along X</option>
            <option value={90}>Depth along X</option>
            <option value={180}>Width along X (180°)</option>
            <option value={270}>Depth along X (270°)</option>
          </select>
        </label>
      </div>

      <div className="spatial-manual-room-controls">
        <label>
          Missing space label
          <input
            onChange={(event) => setNewRoomName(event.target.value)}
            placeholder="Example: Utility or Balcony"
            type="text"
            value={newRoomName}
          />
        </label>
        <button
          disabled={!newRoomName.trim() || millimetresPerPixel === null}
          onClick={() => {
            setDrawTarget({ kind: 'addition', name: newRoomName.trim() });
            setInputError(null);
          }}
          type="button"
        >
          Draw missing rectangular space
        </button>
      </div>
      <p className="spatial-review-warning">
        A traced Balcony is recorded as a rectangular space only. Exposed edges,
        balcony railings, and exterior traversal are not inferred by this tool.
      </p>

      {reviewedFloorPlan && (
        <div className="blueprint-wall-legend">
          <strong>{reviewedFloorPlan.walls.length} generated wall segments</strong>
          <span><i data-swatch="wall" /> Wall</span>
          <span><i data-swatch="opening" /> Saved opening</span>
          <span><i data-swatch="selected" /> Selected wall</span>
        </div>
      )}
      {openingPlacement && (
        <div className="blueprint-opening-status" role="status">
          <strong>
            Placing {openingPlacement.kind.replace('_', ' ')}
          </strong>
          <span>
            {firstOpeningSnap
              ? `Start selected on ${firstOpeningSnap.wallId}. Click the other endpoint on this same wall.`
              : 'Click the first endpoint on a highlighted wall, then click the second endpoint.'}
          </span>
          <button onClick={onOpeningPlacementCancel} type="button">Cancel</button>
        </div>
      )}

      {imageUrl ? (
        <div
          aria-label="Blueprint spatial placement surface"
          className="spatial-review-canvas"
          data-drawing={drawTarget !== null}
          data-opening-mode={openingPlacement !== null}
          id="blueprint-spatial-canvas"
          onClick={interactWithBlueprint}
          onPointerDown={beginDrawing}
          onPointerLeave={() => {
            if (!firstOpeningSnap) setHoveredOpeningState(null);
          }}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={finishDrawing}
          ref={canvasRef}
          role="application"
        >
          <img
            alt="Blueprint used for human spatial review"
            draggable={false}
            onLoad={(event) =>
              setImageSize({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
            src={imageUrl}
          />
          <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1 1">
            {reviewedFloorPlan && totalWidthMm !== null && totalHeightMm !== null &&
              reviewedFloorPlan.walls.map((wall) => {
                const selectedWallId = firstOpeningSnap?.wallId ?? hoveredOpeningSnap?.wallId;
                return (
                  <line
                    className="generated-wall-line"
                    data-selected={selectedWallId === wall.id}
                    key={wall.id}
                    x1={wall.start[0] / totalWidthMm}
                    x2={wall.end[0] / totalWidthMm}
                    y1={wall.start[1] / totalHeightMm}
                    y2={wall.end[1] / totalHeightMm}
                  />
                );
              })}
            {reviewedFloorPlan && totalWidthMm !== null && totalHeightMm !== null &&
              openingAdditions.map((opening) => {
                const wall = reviewedFloorPlan.walls.find(
                  (candidate) => candidate.id === opening.wallId,
                );
                if (!wall) return null;
                const start = pointAtWallOffset(wall, opening.offsetMm);
                const end = pointAtWallOffset(
                  wall,
                  opening.offsetMm + opening.widthMm,
                );
                if (!start || !end) return null;
                return (
                  <line
                    className="reviewed-opening-line"
                    key={opening.id}
                    x1={start[0] / totalWidthMm}
                    x2={end[0] / totalWidthMm}
                    y1={start[1] / totalHeightMm}
                    y2={end[1] / totalHeightMm}
                  />
                );
              })}
            {calibrationPoints.map((point, index) => (
              <circle
                className="calibration-point"
                cx={point.x}
                cy={point.y}
                key={index}
                r="0.008"
              />
            ))}
            {calibrationPoints.length === 2 && (
              <line
                className="calibration-line"
                x1={calibrationPoints[0].x}
                x2={calibrationPoints[1].x}
                y1={calibrationPoints[0].y}
                y2={calibrationPoints[1].y}
              />
            )}
            {firstOpeningSnap && totalWidthMm !== null && totalHeightMm !== null && (
              <circle
                className="opening-endpoint opening-endpoint--start"
                cx={firstOpeningSnap.point[0] / totalWidthMm}
                cy={firstOpeningSnap.point[1] / totalHeightMm}
                r="0.009"
              />
            )}
            {hoveredOpeningSnap && totalWidthMm !== null && totalHeightMm !== null && (
              <circle
                className="opening-endpoint opening-endpoint--hover"
                cx={hoveredOpeningSnap.point[0] / totalWidthMm}
                cy={hoveredOpeningSnap.point[1] / totalHeightMm}
                r="0.008"
              />
            )}
          </svg>
          {rooms.map((room, index) => {
            const placement = placements[room.id];
            return placement
              ? renderBox(
                  { id: room.id, kind: 'proposal' },
                  displayedRoomName(room, index),
                  placement,
                )
              : null;
          })}
          {roomAdditions.map((addition) =>
            renderBox(
              { id: addition.id, kind: 'addition' },
              addition.name,
              asPlacement(addition),
            ),
          )}
          {drawPreview && totalWidthMm !== null && totalHeightMm !== null && (
            <div
              className="spatial-room-box spatial-room-box--draft"
              style={{
                height: `${(drawPreview.depthMm / totalHeightMm) * 100}%`,
                left: `${(drawPreview.xMm / totalWidthMm) * 100}%`,
                top: `${(drawPreview.yMm / totalHeightMm) * 100}%`,
                width: `${(drawPreview.widthMm / totalWidthMm) * 100}%`,
              }}
            >
              Drawing…
            </div>
          )}
        </div>
      ) : (
        <p className="evidence-message">Choose the blueprint image to begin calibration.</p>
      )}

      <p className="spatial-review-instruction">
        First click both endpoints of the known length. Click to place a room
        with two dimensions, or choose Draw footprint and drag from one corner
        to the opposite corner. Drag any saved rectangle to reposition it.
      </p>
      {drawTarget && (
        <div className="spatial-draw-status">
          <strong>Draw mode active</strong>
          <span>Drag a rectangle on the calibrated blueprint.</span>
          <button onClick={() => setDrawTarget(null)} type="button">Cancel draw</button>
        </div>
      )}
      {inputError && (
        <p className="evidence-message evidence-message--error">{inputError}</p>
      )}

      <div className="spatial-room-table" role="table" aria-label="Reviewed room placements">
        {rooms.map((room, index) => {
          const placement = placements[room.id];
          const sides = resolvedRoomSides(room);
          const target = { id: room.id, kind: 'proposal' } as const;
          return (
            <div className="spatial-room-row" key={room.id} role="row">
              <strong role="cell">{displayedRoomName(room, index)}</strong>
              <span className="spatial-room-measurement" role="cell">
                {sides ? (
                  <>
                    <span>
                      {formatMillimetresAsFeetAndInches(sides[0])} ×{' '}
                      {formatMillimetresAsFeetAndInches(sides[1])}
                    </span>
                    <small>
                      {sides[0].toFixed(1)} × {sides[1].toFixed(1)} mm
                    </small>
                  </>
                ) : (
                  <span>Footprint unresolved</span>
                )}
                {room.dimensions.rawEvidence[0] && (
                  <small>source: {room.dimensions.rawEvidence[0]}</small>
                )}
              </span>
              {placement ? (
                <>
                  {sizeInputs(target, placement)}
                  <label role="cell">
                    X (mm)
                    <input
                      min="0"
                      onChange={(event) => updateCoordinate(target, 'xMm', event.target.value)}
                      type="number"
                      value={placement.xMm}
                    />
                    <small>{formatMillimetresAsFeetAndInches(placement.xMm)}</small>
                  </label>
                  <label role="cell">
                    Y (mm)
                    <input
                      min="0"
                      onChange={(event) => updateCoordinate(target, 'yMm', event.target.value)}
                      type="number"
                      value={placement.yMm}
                    />
                    <small>{formatMillimetresAsFeetAndInches(placement.yMm)}</small>
                  </label>
                  <span role="cell">{placement.rotationDegrees}°</span>
                  <button onClick={() => removePlacement(room.id)} type="button">Remove</button>
                </>
              ) : (
                <button
                  disabled={millimetresPerPixel === null}
                  onClick={() => {
                    selectRoom(room.id);
                    if (!sides) setDrawTarget({ kind: 'proposal', roomId: room.id });
                  }}
                  type="button"
                >
                  {sides ? 'Select for placement' : 'Draw footprint'}
                </button>
              )}
            </div>
          );
        })}
        {roomAdditions.map((addition) => {
          const placement = asPlacement(addition);
          const target = { id: addition.id, kind: 'addition' } as const;
          return (
            <div className="spatial-room-row spatial-room-row--addition" key={addition.id} role="row">
              <label role="cell">
                Human-added space
                <input
                  onChange={(event) => updateAddition(addition.id, { name: event.target.value })}
                  type="text"
                  value={addition.name}
                />
              </label>
              <span className="spatial-room-measurement" role="cell">
                <span>
                  {formatMillimetresAsFeetAndInches(addition.widthMm)} ×{' '}
                  {formatMillimetresAsFeetAndInches(addition.depthMm)}
                </span>
                <small>human-traced; not AI evidence</small>
              </span>
              {sizeInputs(target, placement)}
              <label role="cell">
                X (mm)
                <input
                  min="0"
                  onChange={(event) => updateCoordinate(target, 'xMm', event.target.value)}
                  type="number"
                  value={addition.xMm}
                />
                <small>{formatMillimetresAsFeetAndInches(addition.xMm)}</small>
              </label>
              <label role="cell">
                Y (mm)
                <input
                  min="0"
                  onChange={(event) => updateCoordinate(target, 'yMm', event.target.value)}
                  type="number"
                  value={addition.yMm}
                />
                <small>{formatMillimetresAsFeetAndInches(addition.yMm)}</small>
              </label>
              <span role="cell">0°</span>
              <button
                onClick={() => onRoomAdditionsChange(
                  roomAdditions.filter((candidate) => candidate.id !== addition.id),
                )}
                type="button"
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>
      <output className="spatial-review-progress">
        {Object.keys(placements).length} existing room(s) placed ·{' '}
        {roomAdditions.length} missing space(s) traced
      </output>
    </section>
  );
}
