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
import type { OpeningEvidence } from '../evidence/evidenceTypes';
import { OpeningSuggestionReview } from './OpeningSuggestionReview';
import { measuredOpeningMarker, openingEvidenceRegion, openingPlacementError, openingSuggestionName } from './blueprintOpeningReview';
import { alignDrawingPoint, checkDrawingScale, drawingRegistration, effectiveRoomPlacement, imagePointToPlan, outsideDrawing, planPointToImage } from './drawingRegistration';
import { openingCoverage } from './openingCoverage';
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
  ProposalOpening,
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
  rectangleFromPlanPoints,
  resolvedRoomSides,
  roomSizeForRotation,
  type PlanRectangle,
  type SourceImageSize,
  type SpatialPoint,
} from './spatialReview';

interface SpatialRoomPlacementEditorProps {
  readonly sourceImage?: File | null;
  readonly openingEvidence: readonly OpeningEvidence[];
  readonly openingSuggestions: readonly ProposalOpening[];
  readonly sourcePages: readonly { readonly pageIndex: number }[];
  readonly rejectedIds: ReadonlySet<string>;
  readonly onToggleRejected: (id: string) => void;
  readonly onOpeningsChange: (openings: readonly ReviewedOpeningAddition[]) => void;
  readonly onBeginOpeningPlacement: (request: OpeningPlacementRequest) => void;
  readonly onPrepareWalls: () => void;
  readonly preparingWalls: boolean;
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
  readonly registrationKey: string;
  readonly request: OpeningPlacementRequest;
  readonly snap: WallSnap;
}

function displayedRoomName(room: ProposalRoom, index: number): string {
  return `${room.rawLabels[0] ?? room.normalizedLabel.value ?? room.id} #${index + 1}`;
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
  sourceImage = null,
  openingEvidence,
  openingSuggestions,
  sourcePages,
  rejectedIds,
  onToggleRejected,
  onOpeningsChange,
  onBeginOpeningPlacement,
  onPrepareWalls,
  preparingWalls,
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
  const firstSideMm = dimensionedRooms[0] ? resolvedRoomSides(dimensionedRooms[0])?.[0] ?? 0 : 0;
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
  const [imageUrl, setImageUrl] = useState<string | null>(() => sourceImage ? URL.createObjectURL(sourceImage) : null);
  const [pageIndex, setPageIndex] = useState(sourcePages[0]?.pageIndex ?? 0);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(openingSuggestions[0]?.id ?? null);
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
  const [alignment, setAlignment] = useState<{ readonly key: string; readonly offset: SpatialPoint; readonly anchorId?: string; readonly anchorPoint?: SpatialPoint } | null>(null);
  const [drawingMode, setDrawingMode] = useState<'align' | 'check' | null>(null);
  const [checkLength, setCheckLength] = useState('');
  const [checkPoints, setCheckPoints] = useState<{ readonly key: string; readonly points: readonly SpatialPoint[] } | null>(null);

  useEffect(
    () => () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    },
    [imageUrl],
  );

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

  const calibrationKey = JSON.stringify([imageUrl, pageIndex, imageSize, calibrationPoints, millimetresPerPixel]);
  const anchorRoom = rooms.find((room) => room.id === alignment?.anchorId);
  const anchorPlacement = anchorRoom ? effectiveRoomPlacement(anchorRoom, placements) : null;
  const anchorUnchanged = !alignment?.anchorId || (anchorPlacement?.xMm === alignment.anchorPoint?.x && anchorPlacement?.yMm === alignment.anchorPoint?.y);
  const registration = imageSize && alignment?.key === calibrationKey && anchorUnchanged
    ? drawingRegistration(imageSize, millimetresPerPixel, alignment.offset) : null;
  const currentCheckPoints = checkPoints?.key === calibrationKey ? checkPoints.points : [];
  const scaleCheck = imageSize && millimetresPerPixel && currentCheckPoints.length === 2
    ? checkDrawingScale(currentCheckPoints[0], currentCheckPoints[1], imageSize, millimetresPerPixel, parseArchitecturalLengthInput(checkLength) ?? 0) : null;
  const drawingReady = registration !== null && (currentCheckPoints.length !== 2 || scaleCheck?.consistent === true);
  const selectedAnchor = rooms.find((room) => room.id === selectedRoomId);
  const selectedAnchorPlacement = selectedAnchor ? effectiveRoomPlacement(selectedAnchor, placements) : null;
  const coverage = openingCoverage(openingSuggestions, openingEvidence, openingAdditions, rejectedIds, pageIndex);
  const clippedRoomCount = registration ? rooms.filter((room) => {
    const placement = effectiveRoomPlacement(room, placements);
    return placement && outsideDrawing(placement, registration);
  }).length + roomAdditions.filter((room) => outsideDrawing(asPlacement(room), registration)).length : 0;
  const normalizedPlanPoint = (point: Point2D) => registration ? planPointToImage({ x: point[0], y: point[1] }, registration) : null;
  const firstOpeningSnap = drawingReady && firstOpeningState?.request === openingPlacement && firstOpeningState.registrationKey === calibrationKey ? firstOpeningState.snap : null;
  const hoveredOpeningSnap = drawingReady && hoveredOpeningState?.request === openingPlacement && hoveredOpeningState.registrationKey === calibrationKey ? hoveredOpeningState.snap : null;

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
    setAlignment(null);
    setDrawingMode(null);
    setCheckPoints(null);
    onOpeningPlacementCancel();
  };

  const selectBlueprint = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.item(0) ?? null;
    setImageUrl(file ? URL.createObjectURL(file) : null);
    setImageSize(null);
    resetCalibrationPoints();
    onOpeningPlacementCancel();
  };

  const beginDrawingMode = (mode: 'align' | 'check') => {
    onOpeningPlacementCancel();
    replaceDragState(null);
    replaceDrawState(null);
    setDrawTarget(null);
    setInputError(null);
    if (mode === 'align') setAlignment(null);
    else setCheckPoints(null);
    setDrawingMode(mode);
    canvasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
    if (!normalized || !registration || !drawingReady || drawingMode) {
      return null;
    }
    return imagePointToPlan(normalized, registration);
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
    if (drawingMode === 'align' && selectedAnchorPlacement && imageSize && millimetresPerPixel) {
      const anchorPoint = { x: selectedAnchorPlacement.xMm, y: selectedAnchorPlacement.yMm };
      const offset = alignDrawingPoint(point, anchorPoint, imageSize, millimetresPerPixel);
      if (offset) setAlignment({ key: calibrationKey, offset, anchorId: selectedRoomId, anchorPoint });
      setDrawingMode(null);
      setInputError(null);
      return;
    }
    if (drawingMode === 'check') {
      const nextPoints = [...currentCheckPoints, point];
      setCheckPoints({ key: calibrationKey, points: nextPoints });
      if (nextPoints.length === 2) setDrawingMode(null);
      return;
    }
    if (!drawingReady) {
      setInputError(scaleCheck?.consistent === false ? 'The two known lengths disagree. Recheck the scale before placing objects.' : 'Align the drawing before placing rooms or openings.');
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
        setFirstOpeningState({ request: openingPlacement, snap, registrationKey: calibrationKey });
        setHoveredOpeningState({ request: openingPlacement, snap, registrationKey: calibrationKey });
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
      if (!('classification' in opening)) {
        const problem = openingPlacementError(opening, reviewedFloorPlan, openingAdditions);
        if (problem) { setInputError(problem); return; }
        setSelectedOpeningId(opening.sourceOpeningCandidateId ?? opening.id);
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
    if (!registration) return;
    const planPoint = imagePointToPlan(point, registration);
    if (planPoint.x < 0 || planPoint.y < 0) {
      setInputError('Reviewed placements require non-negative model coordinates. Check alignment or start a new layout using the drawing corner as origin.');
      return;
    }
    const placement: RoomReviewPlacement = { xMm: Math.round(planPoint.x * 1000) / 1000, yMm: Math.round(planPoint.y * 1000) / 1000, widthMm: size[0], depthMm: size[1], rotationDegrees: rotation };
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
    if (placement.xMm < 0 || placement.yMm < 0) {
      setInputError('Reviewed placements require non-negative model coordinates. Check drawing alignment before moving this room.');
      return;
    }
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
    if (!pointer || totalWidthMm === null || totalHeightMm === null || !registration) return;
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
    if (!pointer || totalWidthMm === null || totalHeightMm === null || !registration) return;
    event.preventDefault();
    const placement = draggedRoomPlacement(
      { x: pointer.x - registration.offsetMm.x, y: pointer.y - registration.offsetMm.y },
      current.offsetMm,
      [current.placement.widthMm, current.placement.depthMm],
      { width: totalWidthMm, height: totalHeightMm },
      current.placement.rotationDegrees,
    );
    if (placement) replaceDragState({ ...current, placement: { ...placement, xMm: placement.xMm + registration.offsetMm.x, yMm: placement.yMm + registration.offsetMm.y } });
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
    if (!drawingReady || drawingMode) return;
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
      setHoveredOpeningState(snap ? { request: openingPlacement, snap, registrationKey: calibrationKey } : null);
    } else {
      const snap = snapPointToWalls(
        point,
        reviewedFloorPlan.walls,
        toleranceMm,
      );
      setHoveredOpeningState(snap ? { request: openingPlacement, snap, registrationKey: calibrationKey } : null);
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
    if (rectangle.xMm < 0 || rectangle.yMm < 0) {
      setInputError('Reviewed placements require non-negative model coordinates. Choose a drawing origin that includes this space before drawing it.');
      return;
    }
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
    if (!drawingReady || drawingMode) {
      replaceDrawState(null);
      return;
    }
    const point = planPointFromClient(event.clientX, event.clientY) ?? current.current;
    const rectangle =
      totalWidthMm !== null && totalHeightMm !== null && registration
        ? rectangleFromPlanPoints({ x: current.start.x - registration.offsetMm.x, y: current.start.y - registration.offsetMm.y }, { x: point.x - registration.offsetMm.x, y: point.y - registration.offsetMm.y }, {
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
    commitDrawnRectangle(current.target, { ...rectangle, xMm: rectangle.xMm + (registration?.offsetMm.x ?? 0), yMm: rectangle.yMm + (registration?.offsetMm.y ?? 0) });
    setDrawTarget(null);
  };

  const drawPreview =
    drawState && totalWidthMm !== null && totalHeightMm !== null && registration
      ? rectangleFromPlanPoints(
          { x: drawState.start.x - registration.offsetMm.x, y: drawState.start.y - registration.offsetMm.y },
          { x: drawState.current.x - registration.offsetMm.x, y: drawState.current.y - registration.offsetMm.y },
          { width: totalWidthMm, height: totalHeightMm },
          0.001,
        )
      : null;

  const renderBox = (
    target: PlacementTarget,
    label: string,
    savedPlacement: RoomReviewPlacement,
  ) => {
    if (totalWidthMm === null || totalHeightMm === null || !registration) return null;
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
          left: `${((placement.xMm - registration.offsetMm.x) / totalWidthMm) * 100}%`,
          top: `${((placement.yMm - registration.offsetMm.y) / totalHeightMm) * 100}%`,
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
        <div className="eyebrow">Review your drawing</div>
        <h3 id="spatial-review-title">Check rooms, doors &amp; windows on the plan</h3>
        <p>
          1. Confirm the scale using a printed length. 2. Align the drawing and check room outlines.
          3. Select a suggested opening and mark its edges. Preview in 3D when ready.
        </p>
      </div>

      <label className="file-picker">
        <span>Blueprint image for placement</span>
        <input
          accept="image/png,image/jpeg,image/webp"
          onChange={selectBlueprint}
          type="file"
        />
        <small>Use a high-resolution PNG, JPEG, or WebP. Convert a PDF page first. Reattaching an image keeps your saved measurements; confirm its scale again.</small>
      </label>
      {sourcePages.length > 1 && <label>Drawing page shown<select value={pageIndex} onChange={(event) => {
        setPageIndex(Number(event.target.value));
        resetCalibrationPoints();
        onOpeningPlacementCancel();
      }}>{sourcePages.map((page) => <option key={page.pageIndex} value={page.pageIndex}>Page {page.pageIndex + 1}</option>)}</select><small>Choose the page matching your image. Suggestions from other pages are not shown on it.</small></label>}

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

      <div className="drawing-review-diagnostics" aria-label="Drawing alignment and scale checks">
        <strong>{registration ? 'Drawing aligned' : 'Align your drawing'}</strong>
        <p>A printed length sets the scale. Alignment places the model on the image without moving your saved rooms or openings. Use an upright image with no stretch or perspective.</p>
        <div className="proposal-actions">
          <button disabled={!millimetresPerPixel || !selectedAnchorPlacement} type="button" onClick={() => beginDrawingMode('align')}>Align using selected room</button>
          <button disabled={!millimetresPerPixel} type="button" onClick={() => {
            onOpeningPlacementCancel(); replaceDragState(null); replaceDrawState(null); setDrawTarget(null);
            setAlignment({ key: calibrationKey, offset: { x: 0, y: 0 } }); setDrawingMode(null); setInputError(null);
          }}>Use drawing corner as origin</button>
        </div>
        <p>{selectedAnchorPlacement ? 'Choose a room above, then mark its top-left corner on the source drawing.' : 'For a new layout with no placed rooms, use the drawing corner as origin, then place the room outlines.'} Reconfirm alignment after changing the image, page or scale. Moving the anchor room also requires alignment again.</p>
        {registration && <p role="status">Alignment confirmed for this image and scale. Compare the room outlines and wall lines against your drawing.</p>}
        {currentCheckPoints.length === 2 && scaleCheck?.consistent !== true && <p role="alert">Drawing placement is paused because the second length check disagrees or is invalid. Recheck calibration, correct the check length, or clear the optional check.</p>}
        {clippedRoomCount > 0 && <p role="alert">{clippedRoomCount} room outline(s) extend outside this image. Check the selected page, alignment, scale and room measurements.</p>}
        {calibrationPoints.length === 2 && !millimetresPerPixel && <p role="alert">Calibration is invalid. Enter a positive known length and choose endpoints at least five source pixels apart.</p>}
        <details><summary>Check a second printed length</summary>
          <p>Use a different known length, preferably in the other direction, to check for a wrong scale or a stretched scan. This check does not resize the model.</p>
          <label>Second known length (mm or feet/inches)<input value={checkLength} onChange={(event) => setCheckLength(event.target.value)} placeholder="Example: 3000 mm or 10′0″" /></label>
          <div className="proposal-actions"><button disabled={!millimetresPerPixel || !parseArchitecturalLengthInput(checkLength)} onClick={() => beginDrawingMode('check')} type="button">Mark check length on drawing</button>
          <button disabled={!checkPoints} onClick={() => { setCheckPoints(null); setDrawingMode(null); onOpeningPlacementCancel(); }} type="button">Clear length check</button></div>
          {scaleCheck && <p role={scaleCheck.consistent ? 'status' : 'alert'}>{scaleCheck.consistent ? 'Lengths agree within the review tolerance.' : 'Lengths disagree. Recheck calibration or use an undistorted image before placing objects.'} Measured {inputNumber(scaleCheck.measuredMm)} mm; difference {inputNumber(scaleCheck.errorMm)} mm ({scaleCheck.errorPercent.toFixed(2)}%). The screening tolerance is 2% or 10 mm, whichever is larger; it is not an accuracy guarantee.</p>}
          {currentCheckPoints.length === 2 && !scaleCheck && <p role="alert">The check is invalid. Supply a positive known length and mark distinct endpoints at least five source pixels apart.</p>}
        </details>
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
          disabled={!newRoomName.trim() || !drawingReady}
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

      <div className="drawing-opening-workspace">
      <div className="drawing-opening-workspace__controls">
      <OpeningSuggestionReview
        additions={openingAdditions}
        calibrated={drawingReady}
        coverage={coverage}
        floorPlan={reviewedFloorPlan}
        onBegin={onBeginOpeningPlacement}
        onChange={onOpeningsChange}
        onPrepareWalls={onPrepareWalls}
        onSelect={(id) => { setSelectedOpeningId(id); onOpeningPlacementCancel(); setDrawTarget(null); }}
        onToggleRejected={onToggleRejected}
        openings={openingSuggestions}
        preparingWalls={preparingWalls}
        rejectedIds={rejectedIds}
        rooms={rooms}
        selectedId={selectedOpeningId}
      />
      {openingSuggestions.some((opening) => !openingEvidenceRegion(opening, openingEvidence, pageIndex)) && <p className="spatial-review-instruction">Some suggestions have no detected position on this page. Select them from the list and mark their edges; the app does not guess where they belong.</p>}
      </div>
      <div className="drawing-opening-workspace__surface">
      {drawingMode && <div className="blueprint-opening-status" role="status"><strong>{drawingMode === 'align' ? 'Align drawing' : 'Check scale'}</strong><span>{drawingMode === 'align' ? `Click the top-left corner of ${selectedAnchor?.rawLabels[0] ?? selectedAnchor?.normalizedLabel.value ?? 'the selected room'} on this drawing.` : `Click ${2 - currentCheckPoints.length} endpoint(s) of the second known length.`}</span><button type="button" onClick={() => setDrawingMode(null)}>Cancel</button></div>}
      {reviewedFloorPlan && (
        <div className="blueprint-wall-legend">
          <strong>{reviewedFloorPlan.walls.length} generated wall segments</strong>
          <span><i data-swatch="wall" /> Wall</span>
          <span><i data-swatch="opening" /> Measured opening</span>
          <span><i data-swatch="suggestion" /> Suggested symbol</span>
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
              ? 'First edge selected. Click the other edge on this same wall.'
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
          data-drawing-mode={drawingMode !== null}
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
            {reviewedFloorPlan && registration &&
              reviewedFloorPlan.walls.map((wall) => {
                const selectedWallId = firstOpeningSnap?.wallId ?? hoveredOpeningSnap?.wallId;
                const start = normalizedPlanPoint(wall.start)!;
                const end = normalizedPlanPoint(wall.end)!;
                return (
                  <line
                    className="generated-wall-line"
                    data-selected={selectedWallId === wall.id}
                    key={wall.id}
                    x1={start.x}
                    x2={end.x}
                    y1={start.y}
                    y2={end.y}
                  />
                );
              })}
            {reviewedFloorPlan && registration &&
              openingAdditions.map((opening) => {
                const wall = reviewedFloorPlan.walls.find(
                  (candidate) => candidate.id === opening.wallId,
                );
                if (!wall) return null;
                const startPoint = pointAtWallOffset(wall, opening.offsetMm);
                const endPoint = pointAtWallOffset(
                  wall,
                  opening.offsetMm + opening.widthMm,
                );
                const start = startPoint ? normalizedPlanPoint(startPoint) : null;
                const end = endPoint ? normalizedPlanPoint(endPoint) : null;
                if (!start || !end) return null;
                return (
                  <line
                    className="reviewed-opening-line"
                    key={opening.id}
                    x1={start.x}
                    x2={end.x}
                    y1={start.y}
                    y2={end.y}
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
            {currentCheckPoints.map((point, index) => <circle className="scale-check-point" key={`check-${index}`} cx={point.x} cy={point.y} r="0.008" />)}
            {currentCheckPoints.length === 2 && <line className="scale-check-line" x1={currentCheckPoints[0].x} x2={currentCheckPoints[1].x} y1={currentCheckPoints[0].y} y2={currentCheckPoints[1].y} />}
            {calibrationPoints.length === 2 && (
              <line
                className="calibration-line"
                x1={calibrationPoints[0].x}
                x2={calibrationPoints[1].x}
                y1={calibrationPoints[0].y}
                y2={calibrationPoints[1].y}
              />
            )}
            {firstOpeningSnap && registration && (
              <circle
                className="opening-endpoint opening-endpoint--start"
                cx={normalizedPlanPoint(firstOpeningSnap.point)!.x}
                cy={normalizedPlanPoint(firstOpeningSnap.point)!.y}
                r="0.009"
              />
            )}
            {hoveredOpeningSnap && registration && (
              <circle
                className="opening-endpoint opening-endpoint--hover"
                cx={normalizedPlanPoint(hoveredOpeningSnap.point)!.x}
                cy={normalizedPlanPoint(hoveredOpeningSnap.point)!.y}
                r="0.008"
              />
            )}
          </svg>
          {rooms.map((room, index) => {
            const placement = effectiveRoomPlacement(room, placements);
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
          {openingSuggestions.map((opening, index) => {
            if (rejectedIds.has(opening.id)) return null;
            const source = openingEvidence.find((item) => opening.provenance.sourceEvidenceIds.includes(item.id));
            if (source && source.pageIndex !== pageIndex) return null;
            const region = openingEvidenceRegion(opening, openingEvidence, pageIndex);
            const placed = openingAdditions.find((item) => item.sourceOpeningCandidateId === opening.id);
            const marker = placed && registration ? measuredOpeningMarker(placed, reviewedFloorPlan, totalWidthMm, totalHeightMm, registration.offsetMm) : null;
            if (!marker && !region) return null;
            return <button className="blueprint-opening-marker" data-measured={!!marker} aria-pressed={selectedOpeningId === opening.id} key={opening.id} type="button"
              aria-label={`${index + 1}. ${openingSuggestionName(opening, rooms)}${marker ? ', measured placement' : ', suggested symbol location'}`}
              style={{ left: `${(marker?.x ?? (region!.x + region!.width / 2)) * 100}%`, top: `${(marker?.y ?? (region!.y + region!.height / 2)) * 100}%` }}
              onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); setSelectedOpeningId(opening.id); onOpeningPlacementCancel(); setDrawTarget(null); }}
            >{index + 1}<span>{opening.code ?? opening.kind.replace('_', ' ')}</span></button>;
          })}
          {openingAdditions.filter((opening) => !opening.sourceOpeningCandidateId).map((opening) => {
            const marker = registration ? measuredOpeningMarker(opening, reviewedFloorPlan, totalWidthMm, totalHeightMm, registration.offsetMm) : null;
            return marker ? <button className="blueprint-opening-marker" data-measured="true" aria-pressed={selectedOpeningId === opening.id} key={opening.id} type="button" aria-label={`Edit ${opening.code ?? opening.kind}`}
              style={{ left: `${marker.x * 100}%`, top: `${marker.y * 100}%` }} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); setSelectedOpeningId(opening.id); onOpeningPlacementCancel(); setDrawTarget(null); }}
            >+<span>{opening.code ?? opening.kind.replace('_', ' ')}</span></button> : null;
          })}
        </div>
      ) : (
        <p className="evidence-message">Choose the blueprint image to begin calibration.</p>
      )}
      </div>
      </div>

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
                  disabled={!drawingReady}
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
