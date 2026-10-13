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
import type { ArchitecturalEvidence, OpeningEvidence } from '../evidence/evidenceTypes';
import { OpeningSuggestionReview } from './OpeningSuggestionReview';
import type { OpeningScheduleReview } from './openingScheduleReview';
import { OpeningPlacementDraftReview } from './OpeningPlacementDraftReview';
import { measuredOpeningMarker, openingEvidenceRegion, openingPlacementError, openingSuggestionName } from './blueprintOpeningReview';
import { checkDrawingScale, drawingRegistration, effectiveRoomPlacement, imagePointToPlan, planPointToImage } from './drawingRegistration';
import { openingCoverage } from './openingCoverage';
import { roomInteriorPoint } from '../geometry/roomInteriorPoint';
import { fitRoomOutline, moveOutlineCorner, outlineBounds, roomOutlineError, sampleRoomCurve } from './reviewedRoomPolygons';
import {
  openingFromWallSpan,
  openingWithReferenceWidth,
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
  readonly textEvidence?: Pick<ArchitecturalEvidence, 'annotations' | 'dimensions'>;
  readonly scheduleReview?: OpeningScheduleReview;
  readonly scheduleRestoreWarning?: string;
  readonly onScheduleChange?: (review: OpeningScheduleReview) => void;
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
  | { readonly kind: 'addition'; readonly name: string; readonly additionId?: string };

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

interface OpeningDraftState {
  readonly request: OpeningPlacementRequest;
  readonly registrationKey: string;
  readonly plan: FloorPlan;
  readonly additions: readonly ReviewedOpeningAddition[];
  readonly opening: ReviewedOpeningAddition;
  readonly useReference: boolean;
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
  textEvidence,
  scheduleReview,
  scheduleRestoreWarning,
  onScheduleChange,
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
  const [drawShape, setDrawShape] = useState<'rectangle' | 'outline'>('rectangle');
  const [outlineDraft, setOutlineDraft] = useState<{ readonly key: string; readonly target: DrawTarget; readonly points: readonly Point2D[] } | null>(null);
  const [outlineHover, setOutlineHover] = useState<Point2D | null>(null);
  const [outlineTool, setOutlineTool] = useState<'line' | 'curve'>('line');
  const [curveControl, setCurveControl] = useState<Point2D | null>(null);
  const [firstOpeningState, setFirstOpeningState] =
    useState<OpeningSnapState | null>(null);
  const [hoveredOpeningState, setHoveredOpeningState] =
    useState<OpeningSnapState | null>(null);
  const [openingDraftState, setOpeningDraftState] = useState<OpeningDraftState | null>(null);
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
  const [drawingMode, setDrawingMode] = useState<'check' | null>(null);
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
  // Traced footprints use the image corner as a stable origin. Calibration
  // supplies scale; no separate alignment confirmation is needed.
  const registration = imageSize
    ? drawingRegistration(imageSize, millimetresPerPixel, {x:0,y:0}) : null;
  const currentCheckPoints = checkPoints?.key === calibrationKey ? checkPoints.points : [];
  const scaleCheck = imageSize && millimetresPerPixel && currentCheckPoints.length === 2
    ? checkDrawingScale(currentCheckPoints[0], currentCheckPoints[1], imageSize, millimetresPerPixel, parseArchitecturalLengthInput(checkLength) ?? 0) : null;
  const drawingReady = registration !== null && (currentCheckPoints.length !== 2 || scaleCheck?.consistent === true);
  const outlinePoints = drawingReady && outlineDraft?.key === calibrationKey && outlineDraft.target === drawTarget ? outlineDraft.points : [];
  const linkedOutline = (roomId: string) => roomAdditions.find(item => item.sourceRoomCandidateId === roomId);
  const selectedOutline = linkedOutline(selectedRoomId);
  const coverage = openingCoverage(openingSuggestions, openingEvidence, openingAdditions, rejectedIds, pageIndex);
  const normalizedPlanPoint = (point: Point2D) => registration ? planPointToImage({ x: point[0], y: point[1] }, registration) : null;
  const firstOpeningSnap = drawingReady && firstOpeningState?.request === openingPlacement && firstOpeningState.registrationKey === calibrationKey ? firstOpeningState.snap : null;
  const hoveredOpeningSnap = drawingReady && hoveredOpeningState?.request === openingPlacement && hoveredOpeningState.registrationKey === calibrationKey ? hoveredOpeningState.snap : null;
  const openingDraft = drawingReady && openingDraftState?.request === openingPlacement && openingDraftState.registrationKey === calibrationKey && openingDraftState.plan === reviewedFloorPlan && openingDraftState.additions === openingAdditions && (!openingDraftState.request.sourceOpeningCandidateId || !rejectedIds.has(openingDraftState.request.sourceOpeningCandidateId)) ? openingDraftState : null;
  const draftSpan = openingDraft ? openingDraft.useReference && openingDraft.request.referenceWidthMm !== undefined ? openingWithReferenceWidth(openingDraft.opening, openingDraft.request.referenceWidthMm) : openingDraft.opening : null;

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
    setOutlineDraft(null);
    setOutlineHover(null);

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

  const beginDrawingMode = (mode: 'check') => {
    onOpeningPlacementCancel();
    replaceDragState(null);
    replaceDrawState(null);
    setDrawTarget(null);
    setInputError(null);
    setCheckPoints(null);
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
    if (drawingMode === 'check') {
      const nextPoints = [...currentCheckPoints, point];
      setCheckPoints({ key: calibrationKey, points: nextPoints });
      if (nextPoints.length === 2) setDrawingMode(null);
      return;
    }
    if (!drawingReady) {
      setInputError(scaleCheck?.consistent === false ? 'The two known lengths disagree. Recheck the scale before placing objects.' : 'Confirm a printed scale length before drawing rooms or openings.');
      return;
    }
    if (drawTarget && drawShape === 'outline' && !openingPlacement) {
      const planPoint = planPointFromClient(event.clientX, event.clientY);
      if (!planPoint) return;
      if (outlinePoints.length >= 64) { setInputError('An outline supports up to 64 corners. Finish or undo a corner.'); return; }
      const first=outlinePoints[0], nearFirst=first && Math.hypot(planPoint.x-first[0],planPoint.y-first[1]) <= Math.max(50,(millimetresPerPixel ?? 1)*12);
      const corner: Point2D=nearFirst && outlinePoints.length>=3 ? first : [Math.round(planPoint.x*1000)/1000,Math.round(planPoint.y*1000)/1000];
      if (corner[0]<0 || corner[1]<0) {setInputError('Draw inside the source image.');return;}
      if (outlineTool==='curve' && outlinePoints.length>0 && !curveControl) {setCurveControl(corner);setInputError(null);return;}
      const edge=curveControl && outlinePoints.length ? sampleRoomCurve(outlinePoints.at(-1)!,curveControl,corner) : [corner];
      const closing=nearFirst && outlinePoints.length>=3;
      const next=[...outlinePoints,...(closing ? edge.slice(0,-1) : edge)];
      if(next.length>64) {setInputError('This shape exceeds 64 points. Undo a corner or use fewer curves.');return;}
      if(closing) {finishOutline(next);setCurveControl(null);return;}
      if(next.some((point,i)=>next.findIndex(p=>p[0]===point[0]&&p[1]===point[1])!==i)){setInputError('This point is already used. Close at the first point or undo.');return;}
      setOutlineDraft({key:calibrationKey,target:drawTarget,points:next});setCurveControl(null);
      setOutlineHover(null);
      setInputError(null);
      return;
    }
    if (openingPlacement && reviewedFloorPlan && millimetresPerPixel) {
      if (openingDraft) return;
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
        if (openingPlacement.reviewPlacement) {
          setOpeningDraftState({ request: openingPlacement, registrationKey: calibrationKey, plan: reviewedFloorPlan, additions: openingAdditions, opening, useReference: false });
          setFirstOpeningState(null);
          setHoveredOpeningState(null);
          setInputError(null);
          requestAnimationFrame(() => document.getElementById('opening-placement-draft')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
          return;
        }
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
    if (linkedOutline(selectedRoomId)) return;
    const room = rooms.find((candidate) => candidate.id === selectedRoomId);
    const size = room ? roomSizeForRotation(room, rotation) : null;
    if (!size) {
      setInputError('This room needs a footprint drawn because two dimensions are not available.');
      return;
    }
    if (!registration) return;
    const planPoint = imagePointToPlan(point, registration);
    if (planPoint.x < 0 || planPoint.y < 0) {
      setInputError('Reviewed placements require non-negative model coordinates. Draw inside the source image.');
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
    try {
      onRoomAdditionsChange(roomAdditions.map((addition) => {
        if (addition.id !== additionId) return addition;
        if (updates.polygonMm) return { ...addition, ...updates };
        const next = { ...addition, ...updates };
        return fitRoomOutline(next.name !== addition.name ? { ...addition, name: next.name } : addition, next);
      }));
      setInputError(null);
    } catch (error) { setInputError(error instanceof Error ? error.message : 'The outline is invalid.'); }
  };

  const updateTargetPlacement = (
    target: PlacementTarget,
    placement: RoomReviewPlacement,
  ) => {
    if (placement.xMm < 0 || placement.yMm < 0) {
      setInputError('Reviewed placements require non-negative model coordinates. Keep the room inside the source image.');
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
    if (openingPlacement || !drawTarget || drawShape === 'outline' || calibrationPoints.length !== 2) return;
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
      openingDraft ||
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
    if (drawTarget && drawShape === 'outline') {
      const point = planPointFromClient(event.clientX, event.clientY);
      setOutlineHover(point ? [point.x,point.y] : null);
    }
  };

  const startRoomDrawing = (target: DrawTarget) => {
    onOpeningPlacementCancel();
    replaceDrawState(null); replaceDragState(null);
    setDrawTarget(target); setOutlineDraft(null); setOutlineHover(null); setCurveControl(null); setInputError(null);
    canvasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const finishOutline = (points: readonly Point2D[] = outlinePoints) => {
    if (!drawTarget || !drawingReady || points.length === 0 || curveControl && points === outlinePoints) return;
    const error = roomOutlineError(points);
    if (error) { setInputError(error); return; }
    const target = drawTarget;
    const existing = target.kind === 'proposal' ? linkedOutline(target.roomId) : roomAdditions.find(item => item.id === target.additionId);
    const source = target.kind === 'proposal' ? rooms.find(room => room.id === target.roomId) : null;
    const addition: ReviewedRoomAddition = {
      id: existing?.id ?? nextDeterministicReviewId('manual-room', new Set([...rooms.map(r => r.id), ...roomAdditions.map(r => r.id)])),
      name: target.kind === 'addition' ? target.name : source?.rawLabels[0] ?? source?.normalizedLabel.value ?? 'Reviewed room',
      ...outlineBounds(points), polygonMm: [...points],
      ...(target.kind === 'proposal' ? { sourceRoomCandidateId: target.roomId } : existing?.sourceRoomCandidateId ? { sourceRoomCandidateId: existing.sourceRoomCandidateId } : {}),
    };
    onRoomAdditionsChange([...roomAdditions.filter(item => item.id !== existing?.id), addition]);
    if (target.kind === 'proposal') removePlacement(target.roomId);
    setNewRoomName(''); setDrawTarget(null); setOutlineDraft(null); setOutlineHover(null); setCurveControl(null); setInputError(null);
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
      const outline = linkedOutline(target.roomId);
      if (outline) onRoomAdditionsChange(roomAdditions.filter(item => item.id !== outline.id));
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
      ...roomAdditions.filter(item => item.id !== target.additionId),
      {
        id: target.additionId ?? nextDeterministicReviewId('manual-room', existingIds),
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
    outline?: ReviewedRoomAddition,
  ) => {
    if (totalWidthMm === null || totalHeightMm === null || !registration) return null;
    const placement =
      dragState && targetKey(dragState.target) === targetKey(target)
        ? dragState.placement
        : savedPlacement;
    const labelPoint = outline?.polygonMm ? roomInteriorPoint({ id: outline.id, name: label, floorElevation: 0, polygon: outline.polygonMm }) : null;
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
          ...(outline?.polygonMm ? { clipPath: `polygon(${outline.polygonMm.map(([x, y]) => `${(x - outline.xMm) / outline.widthMm * 100}% ${(y - outline.yMm) / outline.depthMm * 100}%`).join(',')})` } : {}),
          height: `${(placement.depthMm / totalHeightMm) * 100}%`,
          left: `${((placement.xMm - registration.offsetMm.x) / totalWidthMm) * 100}%`,
          top: `${((placement.yMm - registration.offsetMm.y) / totalHeightMm) * 100}%`,
          width: `${(placement.widthMm / totalWidthMm) * 100}%`,
        }}
        type="button"
      >
        {labelPoint && outline ? <span style={{ position: 'absolute', left: `${(labelPoint[0] - outline.xMm) / outline.widthMm * 100}%`, top: `${(labelPoint[1] - outline.yMm) / outline.depthMm * 100}%`, transform: 'translate(-50%, -50%)', maxWidth: '85%' }}>{label}</span> : label}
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
            onBlur={(event) => { if (event.target.value !== event.target.defaultValue) updateSize(target, field, event.target.value); }}
            onKeyDown={commitSizeOnEnter}
            type="text"
          />
          <small>{placement[field].toFixed(1)} mm</small>
        </label>
      ))}
    </div>
  );

  const editOutlineCorner = (addition: ReviewedRoomAddition, index: number, axis: 0 | 1, raw: string) => {
    if (!addition.polygonMm) return;
    const value = /^0\s*(?:mm)?$/iu.test(raw.trim()) ? 0 : parseArchitecturalLengthInput(raw);
    if (value === null) { setInputError('Enter a non-negative coordinate in mm or feet/inches.'); return; }
    const points = moveOutlineCorner(addition.polygonMm, index, axis, value);
    const error = roomOutlineError(points);
    if (error) { setInputError(error); return; }
    updateAddition(addition.id, { polygonMm: points, ...outlineBounds(points) });
  };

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
          1. Confirm a printed scale length. 2. Select a room and draw its rectangle or custom shape.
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
            disabled={!!selectedOutline}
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

      <div className="room-outline-tools" aria-label="Room shape drawing">
        <label>Room shape<select aria-label="Room shape" value={drawShape} onChange={event=>{setDrawShape(event.target.value as 'rectangle'|'outline');setDrawTarget(null);setOutlineDraft(null);setCurveControl(null);replaceDrawState(null);}}>
          <option value="rectangle">Rectangle — drag opposite corners</option><option value="outline">Custom shape — straight or curved lines</option>
        </select></label>
        <button disabled={!selectedRoomId||!drawingReady||rejectedIds.has(selectedRoomId)} onClick={()=>startRoomDrawing({kind:'proposal',roomId:selectedRoomId})} type="button">{drawShape==='outline'?'Draw custom room shape':'Draw selected room rectangle'}</button>
        <p>Select the room, then trace its boundary on the image. Custom shapes can use straight lines or curves. Close the shape to apply it; crossed or incomplete shapes cannot be used.</p>
        <small>Curves become short straight wall segments. Dimensions use your confirmed image scale. Finish room shapes before adding openings; changed boundaries require their openings to be reviewed again.</small>
      </div>
      <div className="drawing-review-diagnostics" aria-label="Drawing scale checks">
        {!millimetresPerPixel && <p>Mark a known printed length above to enable drawing.</p>}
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
            startRoomDrawing({ kind: 'addition', name: newRoomName.trim() });
          }}
          type="button"
        >
          Draw missing space
        </button>
      </div>
      <p className="spatial-review-warning">
        A traced Balcony is recorded as a reviewed space. Exposed edges,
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
        openingEvidence={openingEvidence}
        textEvidence={textEvidence}
        scheduleReview={scheduleReview}
        scheduleRestoreWarning={scheduleRestoreWarning}
        onScheduleChange={onScheduleChange}
        sourcePages={sourcePages}
        pageIndex={pageIndex}
        preparingWalls={preparingWalls}
        rejectedIds={rejectedIds}
        rooms={rooms}
        selectedId={selectedOpeningId}
      />
      {openingSuggestions.some((opening) => !openingEvidenceRegion(opening, openingEvidence, pageIndex)) && <p className="spatial-review-instruction">Some suggestions have no detected position on this page. Select them from the list and mark their edges; the app does not guess where they belong.</p>}
      </div>
      <div className="drawing-opening-workspace__surface">
      {drawTarget && <div className="spatial-draw-status" role="status">
        <strong>{drawShape === 'outline' ? 'Draw room outline' : 'Draw rectangle'}</strong>
        <span>{drawShape === 'outline' ? `${outlinePoints.length} corners · click each corner in order, then close the shape. For a curve: choose the bend point, then its endpoint.` : 'Drag between opposite corners on your calibrated drawing.'}</span>
        {drawShape === 'outline' && <>
          <button aria-pressed={outlineTool==='line'} onClick={()=>{setOutlineTool('line');setCurveControl(null);}} type="button">Straight line</button>
          <button aria-pressed={outlineTool==='curve'} onClick={()=>{setOutlineTool('curve');setCurveControl(null);}} type="button">Curved line</button>
          {curveControl && <span>Now click the curve endpoint.</span>}
          <button disabled={outlinePoints.length === 0} onClick={() => { if (outlineDraft) setOutlineDraft({ ...outlineDraft, points: outlinePoints.slice(0, -1) }); setOutlineHover(null); setCurveControl(null); setInputError(null); }} type="button">Undo corner</button>
          <button disabled={outlinePoints.length < 3 || !!curveControl} onClick={()=>finishOutline()} type="button">Close shape & apply room</button>
        </>}
        <button onClick={() => { setDrawTarget(null); setOutlineDraft(null); setOutlineHover(null); replaceDrawState(null); setInputError(null); }} type="button">Cancel draw</button>
      </div>}
      {inputError && <p role="alert" className="evidence-message evidence-message--error">{inputError}</p>}
      {openingDraft && reviewedFloorPlan && <OpeningPlacementDraftReview
        drawn={openingDraft.opening}
        referenceWidthMm={openingDraft.request.referenceWidthMm}
        useReference={openingDraft.useReference}
        plan={reviewedFloorPlan}
        others={openingAdditions}
        onWidthChoice={(useReference) => setOpeningDraftState({ ...openingDraft, useReference })}
        onConfirm={(opening) => {
          setSelectedOpeningId(opening.sourceOpeningCandidateId ?? opening.id);
          setOpeningDraftState(null);
          setInputError(null);
          onOpeningPlacementComplete(opening);
        }}
        onRedraw={() => { setOpeningDraftState(null); setFirstOpeningState(null); setHoveredOpeningState(null); setInputError(null); }}
        onCancel={() => { setOpeningDraftState(null); onOpeningPlacementCancel(); }}
      />}
          {drawingMode && <output className="spatial-review-mode-status">Click the endpoints of the second known length.</output>}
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
            {openingDraft ? 'Review the highlighted draft beside the drawing, then confirm or redraw its edges.' : firstOpeningSnap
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
            {registration && roomAdditions.filter(item => item.polygonMm).map(item => {
              const current = dragState?.target.kind === 'addition' && dragState.target.id === item.id ? dragState.placement : item;
              const points = item.polygonMm!.map(([x, y]) => normalizedPlanPoint([x + current.xMm - item.xMm, y + current.yMm - item.yMm])!);
              return <polygon className="reviewed-room-outline" key={`outline-${item.id}`} points={points.map(p => `${p.x},${p.y}`).join(' ')} />;
            })}
            {registration && drawTarget && drawShape === 'outline' && outlinePoints.length > 0 && <>
              <polyline className="room-outline-draft" points={[...outlinePoints, ...(outlineHover ? curveControl && outlinePoints.length ? sampleRoomCurve(outlinePoints.at(-1)!,curveControl,outlineHover) : [outlineHover] : [])].map(point => { const p = normalizedPlanPoint(point)!; return `${p.x},${p.y}`; }).join(' ')} />
              {outlinePoints.map((point, index) => { const p = normalizedPlanPoint(point)!; return <circle className="room-outline-corner" key={`corner-${index}`} cx={p.x} cy={p.y} r="0.007" />; })}
            </>}
            {reviewedFloorPlan && registration &&
              reviewedFloorPlan.walls.map((wall) => {
                const selectedWallId = draftSpan?.wallId ?? firstOpeningSnap?.wallId ?? hoveredOpeningSnap?.wallId;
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
              [...openingAdditions, ...(draftSpan ? [draftSpan] : [])].map((opening) => {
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
                    className={opening === draftSpan ? 'reviewed-opening-line opening-draft-line' : 'reviewed-opening-line'}
                    key={opening === draftSpan ? `draft-${opening.id}` : opening.id}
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
            if (linkedOutline(room.id)) return null;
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
              addition,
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
        to the opposite corner. Use Room shape for a custom outline. Drag any saved room to reposition it.
      </p>

      <div className="spatial-room-table" role="table" aria-label="Reviewed room placements">
        {rooms.map((room, index) => {
          if (linkedOutline(room.id)) return null;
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
                    if (!sides) startRoomDrawing({ kind: 'proposal', roomId: room.id });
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
                {addition.sourceRoomCandidateId ? 'Reviewed room shape' : 'Human-added space'}
                <input
                  disabled={!!addition.sourceRoomCandidateId}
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
                <small>{addition.polygonMm ? `${addition.polygonMm.length} corners · bounding size` : 'human-traced; not AI evidence'}</small>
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
              <button disabled={!drawingReady} onClick={() => { setDrawShape(addition.polygonMm ? 'outline' : 'rectangle'); startRoomDrawing(addition.sourceRoomCandidateId ? { kind: 'proposal', roomId: addition.sourceRoomCandidateId } : { kind: 'addition', name: addition.name, additionId: addition.id }); }} type="button">Redraw</button>
              <button
                onClick={() => onRoomAdditionsChange(
                  roomAdditions.filter((candidate) => candidate.id !== addition.id),
                )}
                type="button"
              >
                Remove
              </button>
              {addition.polygonMm && <details className="room-outline-coordinates">
                <summary>Edit {addition.polygonMm.length} corner coordinates</summary>
                <p>Coordinates use the model origin. Enter mm or feet/inches. Changing one coordinate moves that corner and any adjoining straight vertical or horizontal edge. Width/depth resize the entire outline.</p>
                <ol>{addition.polygonMm.map((point, index) => <li key={`${addition.id}-${index}`}>
                  <span>Corner {index + 1}</span>
                  {([0, 1] as const).map(axis => <label key={`${axis}-${point[axis]}`}>
                    {axis === 0 ? 'X' : 'Y'} (mm or ft/in)
                    <input defaultValue={`${inputNumber(point[axis])} mm`} onBlur={event => { if (event.target.value !== `${inputNumber(point[axis])} mm`) { editOutlineCorner(addition, index, axis, event.target.value); event.target.value = `${inputNumber(point[axis])} mm`; } }} onKeyDown={commitSizeOnEnter} />
                  </label>)}
                </li>)}</ol>
              </details>}
            </div>
          );
        })}
      </div>
      <output className="spatial-review-progress">
        {Object.keys(placements).length + roomAdditions.filter(item => item.sourceRoomCandidateId).length} existing room(s) placed ·{' '}
        {roomAdditions.filter(item => !item.sourceRoomCandidateId).length} missing space(s) traced
      </output>
    </section>
  );
}
