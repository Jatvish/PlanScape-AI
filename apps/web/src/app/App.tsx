import { WalkthroughControls } from '../controls/WalkthroughControls';
import { handleChoiceNavigation } from '../ui/choiceNavigation';
import { FailureNotice } from '../ui/FailureNotice';
import { createFailure, type AppFailure } from '../ui/failures';
import { DEFAULT_WALKTHROUGH, type WalkthroughView } from '../controls/walkthroughSettings';
import { validatePlayerSpawnAgainstSceneGeometry } from '../geometry/playerSpawnCatalog';
import { Canvas } from '@react-three/fiber';
import { LazyFeature } from './LazyFeature';
import { Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState, type SetStateAction } from 'react';
import {readProjectAutosave,writeProjectAutosave} from './projectAutosave';

import {
  PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
  type PlayerWorldPosition,
} from '../controls/playerConstants';
import {
  DEFAULT_PLAN_ID,
  PLAN_CATALOG,
  resolvePlanSpawn,
  type PlanId,
} from '../fixtures/planCatalog';
import { PlanScene, type ViewerMode } from '../scene/PlanScene';
import { RoomLookControls } from '../scene/RoomLookControls';
import {
  DEFAULT_SHADOWS_ENABLED,
  getShadowConfiguration,
} from '../scene/shadowSettings';
import {
  validateSpatialSpawnCandidate,
  type CardinalHeading,
} from '../geometry/spatialSpawn';
import {
  applySpatialSpawnValidation,
  beginGoldenStartSelection,
  confirmGoldenStart,
  createInitialGoldenViewerState,
  isFirstPersonPlayerActive,
  resetGoldenViewerState,
  returnGoldenOverview,
  setSpatialSpawnHeading,
} from './spatialSpawnState';
import type { PromotionResult } from '../reconstruction/reconstructionTypes';
import { createCandidatePlanEntry } from '../reconstruction/candidatePlan';
import { downloadText } from './textDownload';
import {
  catalogProjectFilename,
  createCatalogPlanProject,
  createPlanScapeProject,
  parsePlanScapeProject,
  projectFilename,
  type PlanScapeProject,
} from './projectFile';
import type { UploadWorkspaceState } from './uploadWorkspace';
import { LazyInteriorsPanel as InteriorsPanel } from '../interiors/LazyInteriorsPanel';
import {
  createFurnitureItem,
  getFurnitureCatalogEntry,
  type FurnitureItem,
  type FurnitureKind,
  type InteriorDesignId,
} from '../interiors/interiorTypes';
import type { Wall } from '../domain/floorPlan';
import {
  applyScenePresentationSettings,
  DEFAULT_SCENE_PRESENTATION,
  type ScenePresentationSettings,
} from '../scene/scenePresentation';
import {
  formatInteriorMeasurement,
  parseInteriorMeasurement,
  type InteriorMeasurementUnit,
} from '../interiors/interiorMeasurements';
import {
  EMPTY_WALL_FINISH_STATE,
  WALL_FINISH_DESIGNS,
  addWallDivider,
  addWallFinishArea,
  fillVisibleWallBay,
  moveWallDivider,
  undoLastWallFinishAction,
  validateWallFinishStateForWalls,
  type WallDividerOrientation,
  type WallFinishId,
  type WallFinishState,
  type WallFinishSurfaceBounds,
  type WallFinishTool,
  type WallSurfaceSide,
} from '../interiors/wallFinishTypes';
import { EMPTY_FLOOR_FINISH_STATE, assignFloorFinish, validateFloorFinishState, type FloorFinishState } from '../interiors/floorFinishTypes';
import { EMPTY_CEILING_STATE, getCeilingFeatureDesign, validateCeilingState, type CeilingState } from '../interiors/ceilingTypes';
import { addCeilingFixture, addCeilingFixtureAtPoint, updateCeilingFixtureAtPoint, duplicateCeilingFixture } from '../interiors/ceilingEditing';
import type { CeilingScenePlacement } from '../interiors/ceilingScenePlacement';
import { createInteriorHistory, interiorHistoryReducer, type InteriorDocument, type InteriorSelection } from '../interiors/interiorHistory';
import { copyInteriorSelection, pasteInteriorClipboard, type InteriorClipboard } from '../interiors/interiorClipboard';
import type { InteriorCommand } from '../interiors/interiorShortcuts';
import { createFixtureRoomLights, FIXTURE_LIGHT_LIMITS } from '../scene/fixtureLighting';
import { EMPTY_DOOR_DESIGN_STATE, assignDoorDesign, validateDoorDesignState, type DoorDesignState } from '../interiors/doorDesignTypes';
import { EMPTY_DOOR_OPENING_EDITS, applyDoorOpeningEdits, resizeDoorOpening, resetDoorOpening, type DoorOpeningEditState } from '../interiors/doorOpeningEdits';

type SelectablePlanId = PlanId | 'candidate';

const loadBuilding = () => import('../building/BuildingWorkspace').then(module => ({ default: module.BuildingWorkspace }));
const loadEvidence = () => import('./EvidenceWorkspace').then(module => ({ default: module.EvidenceWorkspace }));
const EMPTY_FURNITURE_ITEMS: readonly FurnitureItem[] = [];

export function App() {
  const projectFileInput = useRef<HTMLInputElement>(null);
  const [workspaceMode, setWorkspaceMode] = useState<'evidence' | 'viewer' | 'building'>(
    'viewer',
  );
  const [evidenceRequested, setEvidenceRequested] = useState(false);
  const [controlsExpanded, setControlsExpanded] = useState(() => !window.matchMedia('(max-width: 900px)').matches);
  const previousWorkspace = useRef(workspaceMode);
  const workspaceReturnTarget = useRef('upload-plan-button');
  useEffect(() => {
    if (workspaceMode === 'viewer' && previousWorkspace.current !== 'viewer') {
      document.getElementById(workspaceReturnTarget.current)?.focus();
    }
    previousWorkspace.current = workspaceMode;
  }, [workspaceMode]);
  const [showGrid, setShowGrid] = useState(true);
  const [showAssemblies, setShowAssemblies] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [showCeilings, setShowCeilings] = useState(false);
  const [showRoomLabels, setShowRoomLabels] = useState(true);
  const [showOpenings, setShowOpenings] = useState(false);
  const [scenePresentation, setScenePresentation] = useState<ScenePresentationSettings>({
    wallAndCeilingHeightMm: 3657.6,
  });
  const walkthrough = scenePresentation.walkthrough ?? DEFAULT_WALKTHROUGH;
  const doorsOpen = scenePresentation.doorsOpen !== false;
  const setDoorsOpen = (open: boolean) => setScenePresentation(current => ({ ...current, doorsOpen: open }));
  const [sceneHeightUnit, setSceneHeightUnit] = useState<InteriorMeasurementUnit>('ft_in');
  const [sceneHeightInput, setSceneHeightInput] = useState('12\u20320\u2033');
  const [sceneHeightError, setSceneHeightError] = useState<string | null>(null);
  const [focusedRoomId, setFocusedRoomId] = useState<string | null>(null);
  const [roomFocusPicking, setRoomFocusPicking] = useState(false);
  const [shadowsEnabled, setShadowsEnabled] = useState(
    DEFAULT_SHADOWS_ENABLED,
  );
  const [sampleMode, setSampleMode] = useState<ViewerMode>('overview');
  const [selectedPlanId, setSelectedPlanId] = useState<SelectablePlanId>(
    DEFAULT_PLAN_ID,
  );
  const [promotedCandidate, setPromotedCandidate] =
    useState<PromotionResult | null>(null);
  const [goldenViewer, setGoldenViewer] = useState(
    createInitialGoldenViewerState,
  );
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [playerPosition, setPlayerPosition] = useState<PlayerWorldPosition | null>(
    null,
  );
  const [projectMessage, setProjectMessage] = useState<string | null>(null);
  const [projectFailure, setProjectFailure] = useState<AppFailure | null>(null);
  const [autosaveFailure, setAutosaveFailure] = useState<AppFailure | null>(null);
  const [autosaveAttempt, setAutosaveAttempt] = useState(0);
  const [autosaveReady,setAutosaveReady]=useState(false);
  const [autosaveMessage,setAutosaveMessage]=useState('Checking locally saved project…');
  const [uploadWorkspace, setUploadWorkspace] = useState<UploadWorkspaceState | null>(null);
  const [workspaceSessionKey, setWorkspaceSessionKey] = useState(0);
  const [editHistory, dispatchEditHistory] = useReducer(interiorHistoryReducer, undefined, () => createInteriorHistory());
  const { furnitureItems, ceilingState, selection } = editHistory.present;
  const selectedFurnitureId = selection?.kind === 'furniture' ? selection.id : null;
  const selectedCeilingId = selection?.kind === 'ceiling' ? selection.id : null;
  const [interiorClipboard, setInteriorClipboard] = useState<InteriorClipboard | null>(null);
  const [interiorFeedback, setInteriorFeedback] = useState<string | null>(null);
  const setFurnitureItems = useCallback((update: SetStateAction<readonly FurnitureItem[]>, label = 'Edit furniture', selection?: InteriorSelection) => {
    dispatchEditHistory({ type: 'furniture', update, label, selection });
  }, []);
  const setCeilingState = useCallback((update: SetStateAction<CeilingState>, label = 'Edit ceiling', selection?: InteriorSelection) => {
    dispatchEditHistory({ type: 'ceiling', update, label, selection });
  }, []);
  const setSelectedFurnitureId = useCallback((id: SetStateAction<string | null>) => dispatchEditHistory({ type: 'select', kind: 'furniture', id }), []);
  const setSelectedCeilingId = useCallback((id: SetStateAction<string | null>) => dispatchEditHistory({ type: 'select', kind: 'ceiling', id }), []);
  const resetInteriors = useCallback((document: InteriorDocument) => {
    dispatchEditHistory({ type: 'reset', document }); setInteriorClipboard(null); setInteriorFeedback(null);
  }, []);
  const beginObjectEdit = useCallback((label: string) => dispatchEditHistory({ type: 'begin', label }), []);
  const endObjectEdit = useCallback(() => dispatchEditHistory({ type: 'end' }), []);
  const [interiorsOpen, setInteriorsOpen] = useState(false);
  const previousStudioOpen = useRef(interiorsOpen);
  useEffect(() => {
    if (previousStudioOpen.current && !interiorsOpen && document.activeElement === document.body) {
      document.getElementById('interior-studio-button')?.focus();
    }
    previousStudioOpen.current = interiorsOpen;
  }, [interiorsOpen]);
  const [pendingFurnitureKind, setPendingFurnitureKind] =
    useState<FurnitureKind | null>(null);
  const [pendingFurnitureDesignId, setPendingFurnitureDesignId] =
    useState<InteriorDesignId | null>(null);
  const [draggingFurnitureId, setDraggingFurnitureId] = useState<string | null>(null);
  const [interiorPlanId, setInteriorPlanId] =
    useState<SelectablePlanId | null>(null);
  const [wallFinishState, setWallFinishState] = useState<WallFinishState>(
    EMPTY_WALL_FINISH_STATE,
  );
  const [wallFinishTool, setWallFinishTool] = useState<WallFinishTool>('navigate');
  const [wallFinishId, setWallFinishId] = useState<WallFinishId>(WALL_FINISH_DESIGNS[0].id);
  const [wallFinishEditing, setWallFinishEditing] = useState(false);
  const [floorFinishState, setFloorFinishState] = useState<FloorFinishState>(EMPTY_FLOOR_FINISH_STATE);
  const [draggingCeilingId, setDraggingCeilingId] = useState<string | null>(null);
  const [pendingCeilingPlacement, setPendingCeilingPlacement] = useState<CeilingScenePlacement | null>(null);
  const [editedCeilingLightId, setEditedCeilingLightId] = useState<string | null>(null);
  const [doorDesignState, setDoorDesignState] = useState<DoorDesignState>(EMPTY_DOOR_DESIGN_STATE);
  const [doorOpeningEdits, setDoorOpeningEdits] = useState<DoorOpeningEditState>(EMPTY_DOOR_OPENING_EDITS);
  const effectiveShadows = shadowsEnabled || scenePresentation.roomLook?.quality === 'presentation';
  const candidatePlan = useMemo(
    () => promotedCandidate ? createCandidatePlanEntry(promotedCandidate) : null,
    [promotedCandidate],
  );
  const selectedPlan = selectedPlanId === 'candidate'
    ? candidatePlan ?? PLAN_CATALOG[DEFAULT_PLAN_ID]
    : PLAN_CATALOG[selectedPlanId];
  const presentedSourcePlan = useMemo(
    () => applyScenePresentationSettings(selectedPlan.floorPlan, { wallAndCeilingHeightMm: scenePresentation.wallAndCeilingHeightMm }),
    [scenePresentation.wallAndCeilingHeightMm, selectedPlan.floorPlan],
  );
  const effectiveFloorPlan = useMemo(() => applyDoorOpeningEdits(presentedSourcePlan,
    interiorPlanId === selectedPlanId ? doorOpeningEdits : EMPTY_DOOR_OPENING_EDITS), [presentedSourcePlan, interiorPlanId, selectedPlanId, doorOpeningEdits]);
  const focusedRoom = useMemo(
    () => focusedRoomId
      ? effectiveFloorPlan.rooms.find((room) => room.id === focusedRoomId) ?? null
      : null,
    [effectiveFloorPlan.rooms, focusedRoomId],
  );
  const defaultSpawn = selectedPlanId === 'candidate'
    ? null
    : resolvePlanSpawn(selectedPlanId);
  const playerActive = selectedPlanId === 'candidate'
    ? Boolean(candidatePlan?.firstPersonEnabled) &&
      isFirstPersonPlayerActive('golden', sampleMode, goldenViewer)
    : isFirstPersonPlayerActive(
        selectedPlanId,
        sampleMode,
        goldenViewer,
      );
  const mode: ViewerMode = playerActive ? 'firstPerson' : 'overview';
  const spatialStartPlan =
    selectedPlanId === 'golden' || selectedPlanId === 'candidate';
  const spawnSelectionActive =
    spatialStartPlan && goldenViewer.phase === 'SELECTING_START';
  const playerSpawn = selectedPlanId === 'candidate'
    ? goldenViewer.committedSpawn
    : selectedPlanId === 'golden'
    ? goldenViewer.committedSpawn
    : defaultSpawn;
  const interiorsAvailable =
    selectedPlanId === 'candidate'
      ? interiorPlanId === 'candidate'
      : selectedPlanId === 'golden' && interiorPlanId === 'golden';
  const activeFurnitureItems = interiorPlanId === selectedPlanId
    ? furnitureItems
    : EMPTY_FURNITURE_ITEMS;
  const activeWallFinishState = interiorPlanId === selectedPlanId
    ? wallFinishState
    : EMPTY_WALL_FINISH_STATE;
  const activeFloorFinishState = interiorPlanId === selectedPlanId ? floorFinishState : EMPTY_FLOOR_FINISH_STATE;
  const activeCeilingState = interiorPlanId === selectedPlanId ? ceilingState : EMPTY_CEILING_STATE;
  const lightQuality = scenePresentation.roomLook?.quality ?? 'editing';
  const fixtureLights = useMemo(() => createFixtureRoomLights(effectiveFloorPlan, activeCeilingState, {
    quality: lightQuality, focusedRoomId,
    viewerPoint: mode === 'firstPerson' ? playerPosition ? [playerPosition.x * 1000, playerPosition.z * 1000] : playerSpawn?.point : null,
    selectedId: interiorsOpen ? selectedCeilingId ?? editedCeilingLightId : null,
  }), [effectiveFloorPlan, activeCeilingState, lightQuality, focusedRoomId, mode, playerPosition, playerSpawn, selectedCeilingId, interiorsOpen, editedCeilingLightId]);
  const shadowConfiguration = getShadowConfiguration(effectiveShadows || fixtureLights.length > 0);
  const activeDoorDesignState = interiorPlanId === selectedPlanId ? doorDesignState : EMPTY_DOOR_DESIGN_STATE;

  useEffect(() => {
    if (!pendingCeilingPlacement && !pendingFurnitureKind) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setPendingCeilingPlacement(null); setPendingFurnitureKind(null); setPendingFurnitureDesignId(null); }
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [pendingCeilingPlacement, pendingFurnitureKind]);

  useEffect(() => {
    const finish = () => endObjectEdit();
    window.addEventListener('blur', finish);
    return () => {
      window.removeEventListener('blur', finish);
    };
  }, [endObjectEdit]);

  const selectOverview = useCallback(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setIsPointerLocked(false);
    setPlayerPosition(null);
    if (spatialStartPlan) {
      setGoldenViewer(returnGoldenOverview());
    } else {
      setSampleMode('overview');
    }
  }, [spatialStartPlan]);

  const requestFirstPerson = useCallback((view: WalkthroughView) => {
    setProjectMessage(null);
    if (document.pointerLockElement) document.exitPointerLock();
    setIsPointerLocked(false);
    setScenePresentation(current => ({ ...current, walkthrough: { ...(current.walkthrough ?? DEFAULT_WALKTHROUGH), view } }));
    if (mode === 'firstPerson') return;
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
    setInteriorsOpen(false);
    setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
    setSelectedFurnitureId(null);
    setSelectedCeilingId(null);
    setDraggingCeilingId(null);
    setDraggingFurnitureId(null);
    setWallFinishEditing(false);
    setWallFinishTool('navigate');
    if (selectedPlanId === 'candidate') {
      if (candidatePlan?.firstPersonEnabled) {
        setGoldenViewer((current) => beginGoldenStartSelection(current));
      }
      return;
    }
    setIsPointerLocked(false);
    setPlayerPosition(null);
    if (selectedPlanId === 'golden') {
      setGoldenViewer((current) => beginGoldenStartSelection(current));
      return;
    }
    try {
      if (defaultSpawn) validatePlayerSpawnAgainstSceneGeometry(effectiveFloorPlan, defaultSpawn, PLAYER_MINIMUM_SPAWN_CLEARANCE_MM, walkthrough.heightMm);
    } catch (issue) { setProjectMessage((issue as Error).message); return; }
    setSampleMode('firstPerson');
  }, [mode, defaultSpawn, effectiveFloorPlan, walkthrough.heightMm, candidatePlan?.firstPersonEnabled, selectedPlanId, setSelectedFurnitureId, setSelectedCeilingId]);

  const enterFirstPerson = useCallback(() => {
    setGoldenViewer((current) => confirmGoldenStart(current));
  }, []);

  const pickSpatialSpawn = useCallback(
    (point: readonly [number, number]) => {
      const result = validateSpatialSpawnCandidate(
        effectiveFloorPlan,
        point,
        goldenViewer.heading,
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
        walkthrough.heightMm,
      );
      setGoldenViewer((current) =>
        applySpatialSpawnValidation(current, result),
      );
    },
    [goldenViewer.heading, effectiveFloorPlan, walkthrough.heightMm],
  );

  const chooseHeading = useCallback((heading: CardinalHeading) => {
    setGoldenViewer((current) =>
      setSpatialSpawnHeading(current, heading),
    );
  }, []);

  const cancelSpatialSelection = useCallback(() => {
    setGoldenViewer(returnGoldenOverview());
  }, []);

  const selectPlan = useCallback((nextPlanId: SelectablePlanId) => {
    if (nextPlanId !== selectedPlanId) {
      dispatchEditHistory({ type: 'clear' }); setInteriorClipboard(null); setInteriorFeedback(null);
    }
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setIsPointerLocked(false);
    setPlayerPosition(null);
    setSampleMode('overview');
    setGoldenViewer(resetGoldenViewerState());
    setSelectedPlanId(nextPlanId);
    setInteriorsOpen(false);
    setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
    setSelectedFurnitureId(null);
    setSelectedCeilingId(null);
    setDraggingCeilingId(null);
    setDraggingFurnitureId(null);
    setWallFinishEditing(false);
    setWallFinishTool('navigate');
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
  }, [selectedPlanId, setSelectedFurnitureId, setSelectedCeilingId]);

  const openEvidenceWorkspace = useCallback(() => {
    workspaceReturnTarget.current = 'upload-plan-button';
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setIsPointerLocked(false);
    setPlayerPosition(null);
    setSampleMode('overview');
    setGoldenViewer(returnGoldenOverview());
    setInteriorsOpen(false);
    setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
    setSelectedFurnitureId(null);
    setSelectedCeilingId(null);
    setDraggingCeilingId(null);
    setDraggingFurnitureId(null);
    setWorkspaceMode('evidence');
    setEvidenceRequested(true);
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
  }, [setSelectedFurnitureId, setSelectedCeilingId]);

  const returnToPlanEditing = useCallback(() => {
    openEvidenceWorkspace();
    // A reopened source workspace restores its review after mounting. Wait for
    // that visible drawing section rather than scrolling the upload form.
    let frames = 0;
    const showDrawing = () => {
      const drawing = document.getElementById('reviewed-room-footprints');
      if (drawing && drawing.getBoundingClientRect().height > 0) {
        drawing.scrollIntoView({behavior:'smooth',block:'start'});
      } else if (frames++ < 120) window.requestAnimationFrame(showDrawing);
    };
    window.requestAnimationFrame(showDrawing);
  },[openEvidenceWorkspace]);

  const promoteCandidate = useCallback((promotion: PromotionResult) => {
    setPromotedCandidate(promotion);
    resetInteriors({ furnitureItems: [], ceilingState: EMPTY_CEILING_STATE });
    setWallFinishState(EMPTY_WALL_FINISH_STATE);
    setFloorFinishState(EMPTY_FLOOR_FINISH_STATE);
    setDoorDesignState(EMPTY_DOOR_DESIGN_STATE);
    setDoorOpeningEdits(EMPTY_DOOR_OPENING_EDITS);
    setInteriorPlanId('candidate');
    setInteriorsOpen(false);
    setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
    setSelectedFurnitureId(null);
    setSelectedCeilingId(null);
    setDraggingCeilingId(null);
    setDraggingFurnitureId(null);
    setWallFinishEditing(false);
    setWallFinishTool('navigate');
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
    setProjectMessage(null);
  }, [resetInteriors, setSelectedFurnitureId, setSelectedCeilingId]);

  const saveProject = useCallback(() => {
    try {
    const project = interiorPlanId === 'golden'
      ? createCatalogPlanProject('golden', furnitureItems, undefined, wallFinishState, scenePresentation, floorFinishState, ceilingState, doorDesignState, uploadWorkspace, doorOpeningEdits)
      : promotedCandidate
      ? createPlanScapeProject(promotedCandidate, furnitureItems, undefined, wallFinishState, scenePresentation, floorFinishState, ceilingState, doorDesignState, uploadWorkspace, doorOpeningEdits)
      : null;
    if (!project) return;
    downloadText({
      content: `${JSON.stringify(project, null, 2)}\n`,
      filename: interiorPlanId === 'golden'
        ? catalogProjectFilename('golden')
        : projectFilename(promotedCandidate!),
      mediaType: 'application/json',
    });
    setProjectMessage('Project downloaded. Keep this file to reopen the editable interior layer later.');
    setProjectFailure(null);
    } catch {
      setProjectMessage(null);
      setProjectFailure(createFailure('project-save', 'PROJECT_SAVE_FAILED'));
    }
  }, [ceilingState, doorDesignState, doorOpeningEdits, floorFinishState, furnitureItems, interiorPlanId, promotedCandidate, scenePresentation, uploadWorkspace, wallFinishState]);

  const downloadGoldenInteriorProject = useCallback(() => {
    try {
    const project = createCatalogPlanProject('golden');
    downloadText({
      content: `${JSON.stringify(project, null, 2)}\n`,
      filename: catalogProjectFilename('golden'),
      mediaType: 'application/json',
    });
    setProjectMessage('Golden interior project downloaded. Open it below to start furnishing a separate Golden overlay.');
    setProjectFailure(null);
    } catch {
      setProjectMessage(null);
      setProjectFailure(createFailure('project-save', 'PROJECT_SAVE_FAILED'));
    }
  }, []);

  const restoreProject = useCallback((project:PlanScapeProject) => {
      setProjectFailure(null);
      setWallFinishState(validateWallFinishStateForWalls(
        project.wallFinishes,
        'catalogPlanId' in project
          ? PLAN_CATALOG[project.catalogPlanId].floorPlan.walls
          : project.promotion.candidate.walls,
      ));
      const planForInteriors = 'catalogPlanId' in project
        ? PLAN_CATALOG[project.catalogPlanId].floorPlan
        : project.promotion.candidate;
      setFloorFinishState(validateFloorFinishState(project.floorFinishes, planForInteriors.rooms));
      resetInteriors({ furnitureItems: project.interiors, ceilingState: validateCeilingState(project.ceilings, planForInteriors.rooms) });
      setDoorDesignState(validateDoorDesignState(project.doorDesigns, planForInteriors.doors));
      setDoorOpeningEdits(project.doorOpeningEdits);
      setScenePresentation(project.scenePresentation);
      setUploadWorkspace(project.uploadWorkspace);
      setWorkspaceSessionKey((current) => current + 1);
      const displayHeight = project.scenePresentation.wallAndCeilingHeightMm;
      setSceneHeightInput(formatInteriorMeasurement(
        displayHeight ?? ('catalogPlanId' in project
          ? PLAN_CATALOG[project.catalogPlanId].floorPlan.building.defaultCeilingHeight
          : project.promotion.candidate.building.defaultCeilingHeight),
        sceneHeightUnit,
      ));
      setSceneHeightError(null);
      if ('catalogPlanId' in project) {
        setPromotedCandidate(null);
        setInteriorPlanId(project.catalogPlanId);
        setSelectedPlanId(project.catalogPlanId);
      } else {
        setPromotedCandidate(project.promotion);
        setInteriorPlanId('candidate');
        setSelectedPlanId('candidate');
      }
      setWorkspaceMode('viewer');
      setGoldenViewer(resetGoldenViewerState());
      setInteriorsOpen(false);
      setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
      setSelectedFurnitureId(null);
      setSelectedCeilingId(null);
      setDraggingCeilingId(null);
      setDraggingFurnitureId(null);
      setWallFinishEditing(false);
      setWallFinishTool('navigate');
      setFocusedRoomId(null);
      setRoomFocusPicking(false);
      setProjectMessage(
        'catalogPlanId' in project
          ? 'Loaded Golden interior project. Edit interiors is available in Overview and after releasing the cursor in First person.'
          : `Loaded ${project.promotion.candidate.building.name}.`,
      );
  }, [sceneHeightUnit, resetInteriors, setSelectedFurnitureId, setSelectedCeilingId]);

  const loadProject = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      restoreProject(parsePlanScapeProject(JSON.parse(await file.text()) as unknown));
    } catch {
      setProjectMessage(null);
      setProjectFailure(createFailure('project-open', 'PROJECT_INVALID'));
    } finally {
      if (projectFileInput.current) projectFileInput.current.value = '';
    }
  }, [restoreProject]);

  const initialRestore=useRef(restoreProject);
  useEffect(()=>{
    let active=true;
    void readProjectAutosave().then(project=>{
      if(!active)return;
      if(project)initialRestore.current(project);
      setAutosaveMessage(project?'Restored local project.':'Local autosave ready.');
    }).catch(()=>{if(active){setAutosaveMessage('Local recovery unavailable.');setAutosaveFailure(createFailure('local-recovery','LOCAL_RECOVERY_FAILED'));}})
      .finally(()=>{if(active)setAutosaveReady(true);});
    return()=>{active=false;};
  },[]);

  useEffect(()=>{
    if(!autosaveReady)return;
    const project=interiorPlanId==='golden'
      ?createCatalogPlanProject('golden',furnitureItems,undefined,wallFinishState,scenePresentation,floorFinishState,ceilingState,doorDesignState,uploadWorkspace,doorOpeningEdits)
      :interiorPlanId==='candidate'&&promotedCandidate
      ?createPlanScapeProject(promotedCandidate,furnitureItems,undefined,wallFinishState,scenePresentation,floorFinishState,ceilingState,doorDesignState,uploadWorkspace,doorOpeningEdits):null;
    if(!project)return;
    let active=true;
    void writeProjectAutosave(project).then(()=>{if(active){setAutosaveMessage('Project saved locally · use Save project for a portable backup.');setAutosaveFailure(null);}})
      .catch(()=>{if(active){setAutosaveMessage('Local autosave unavailable.');setAutosaveFailure(createFailure('local-autosave','LOCAL_AUTOSAVE_FAILED'));}});
    return()=>{active=false;};
  },[autosaveReady,autosaveAttempt,interiorPlanId,promotedCandidate,furnitureItems,wallFinishState,scenePresentation,floorFinishState,ceilingState,doorDesignState,doorOpeningEdits,uploadWorkspace]);

  const applySceneHeight = useCallback(() => {
    const value = parseInteriorMeasurement(sceneHeightInput, sceneHeightUnit);
    if (value === null || value < 2100 || value > 6000) {
      setSceneHeightError('Enter a height from 2100 to 6000 mm (about 6\u203211\u2033 to 19\u20328\u2033).');
      return;
    }
    try {
      if (interiorPlanId === selectedPlanId) applyDoorOpeningEdits(applyScenePresentationSettings(selectedPlan.floorPlan, { wallAndCeilingHeightMm: value }), doorOpeningEdits);
    } catch (error) { setSceneHeightError(error instanceof Error ? error.message : 'Edited door does not fit this wall height.'); return; }
    selectOverview();
    setScenePresentation(current => ({ ...current, wallAndCeilingHeightMm: value }));
    setSceneHeightInput(formatInteriorMeasurement(value, sceneHeightUnit));
    setSceneHeightError(null);
  }, [sceneHeightInput, sceneHeightUnit, selectedPlan.floorPlan, selectedPlanId, interiorPlanId, doorOpeningEdits, selectOverview]);

  const usePlanHeight = useCallback(() => {
    try {
      if (interiorPlanId === selectedPlanId) applyDoorOpeningEdits(selectedPlan.floorPlan, doorOpeningEdits);
    } catch (error) { setSceneHeightError(error instanceof Error ? error.message : 'Edited door does not fit the source wall height.'); return; }
    selectOverview();
    setScenePresentation(current => ({ ...current, ...DEFAULT_SCENE_PRESENTATION }));
    setSceneHeightInput(formatInteriorMeasurement(selectedPlan.floorPlan.building.defaultCeilingHeight, sceneHeightUnit));
    setSceneHeightError(null);
  }, [sceneHeightUnit, selectedPlan.floorPlan, selectedPlanId, interiorPlanId, doorOpeningEdits, selectOverview]);

  const addFurniture = useCallback((
    kind: FurnitureKind,
    designId: InteriorDesignId,
    position: readonly [number, number],
  ) => {
    const item = createFurnitureItem(
      kind,
      [Math.round(position[0]), Math.round(position[1])],
      furnitureItems,
      designId,
    );
    setFurnitureItems([...furnitureItems, item], `Place ${getFurnitureCatalogEntry(kind).label}`, { kind: 'furniture', id: item.id });
    setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
    setPendingFurnitureDesignId(null);
    setInteriorFeedback(`Placed ${getFurnitureCatalogEntry(kind).label}. Drag it to adjust its position.`);
  }, [furnitureItems, setFurnitureItems]);

  const moveFurniture = useCallback((
    id: string,
    position: readonly [number, number],
  ) => {
    setFurnitureItems((current) => current.map((item) =>
      item.id === id
        ? { ...item, position: [Math.round(position[0]), Math.round(position[1])] }
        : item,
    ), 'Move furniture');
  }, [setFurnitureItems]);

  const updateFurniture = useCallback((updated: FurnitureItem) => {
    setFurnitureItems((current) => current.map((item) =>
      item.id === updated.id ? updated : item,
    ), `Edit ${getFurnitureCatalogEntry(updated.kind).label}`);
  }, [setFurnitureItems]);

  const deleteFurniture = useCallback((id: string) => {
    setFurnitureItems((current) => current.filter((item) => item.id !== id), 'Delete furniture');
    setSelectedFurnitureId((selected) => selected === id ? null : selected);
    setInteriorFeedback('Furniture removed. Undo restores it.');
  }, [setFurnitureItems, setSelectedFurnitureId]);

  const duplicateFurniture = useCallback((id: string) => {
    const source = furnitureItems.find((item) => item.id === id);
    if (!source) return;
    const copied = copyInteriorSelection({ ...editHistory.present, selection: { kind: 'furniture', id } }, effectiveFloorPlan.rooms)!;
    const pasted = pasteInteriorClipboard(editHistory.present, copied, effectiveFloorPlan.rooms);
    setFurnitureItems(pasted.document.furnitureItems, `Duplicate ${getFurnitureCatalogEntry(source.kind).label}`, pasted.selection);
    setInteriorFeedback(`Duplicated ${getFurnitureCatalogEntry(source.kind).label}. The copy is selected.`);
  }, [furnitureItems, editHistory.present, effectiveFloorPlan.rooms, setFurnitureItems]);

  const deleteCeilingFeature = useCallback((id: string) => {
    setCeilingState(current => ({ features: current.features.filter(item => item.id !== id) }), 'Delete ceiling fixture');
    setInteriorFeedback('Ceiling fixture removed. Undo restores it.');
  }, [setCeilingState]);

  const objectEditingBusy = !!editHistory.transaction || !!draggingFurnitureId || !!draggingCeilingId;
  const handleInteriorCommand = useCallback((command: InteriorCommand): boolean => {
    if (objectEditingBusy || isPointerLocked || document.pointerLockElement || spawnSelectionActive || !interiorsAvailable) return false;
    if (command === 'undo' || command === 'redo') {
      const change = (command === 'undo' ? editHistory.past : editHistory.future).at(-1);
      if (!change) return false;
      setPendingFurnitureKind(null); setPendingFurnitureDesignId(null); setPendingCeilingPlacement(null);
      dispatchEditHistory({ type: command });
      setInteriorFeedback(`${command === 'undo' ? 'Undid' : 'Redid'}: ${change.label}.`);
      return true;
    }
    if (command === 'delete') {
      if (selectedFurnitureId) deleteFurniture(selectedFurnitureId);
      else if (selectedCeilingId) deleteCeilingFeature(selectedCeilingId);
      else return false;
      return true;
    }
    if (command === 'copy') {
      const copied = copyInteriorSelection(editHistory.present, effectiveFloorPlan.rooms);
      if (!copied) return false;
      setInteriorClipboard(copied);
      setInteriorFeedback(`Copied ${copied.kind === 'furniture' ? getFurnitureCatalogEntry(copied.item.kind).label : getCeilingFeatureDesign(copied.feature.featureId).label}. Paste creates a new selected copy.`);
      return true;
    }
    if (!interiorClipboard) return false;
    try {
      const pasted = pasteInteriorClipboard(editHistory.present, interiorClipboard, effectiveFloorPlan.rooms);
      if (interiorClipboard.kind === 'furniture') setFurnitureItems(pasted.document.furnitureItems, pasted.label, pasted.selection);
      else setCeilingState(pasted.document.ceilingState, pasted.label, pasted.selection);
      setInteriorClipboard(pasted.clipboard);
      setPendingFurnitureKind(null); setPendingFurnitureDesignId(null); setPendingCeilingPlacement(null);
      setInteriorFeedback(`${pasted.label}. The new copy is selected.`);
    } catch (error) { setInteriorFeedback(error instanceof Error ? error.message : 'Could not paste the copied fixture.'); }
    return true;
  }, [objectEditingBusy, isPointerLocked, spawnSelectionActive, interiorsAvailable, editHistory, selectedFurnitureId, selectedCeilingId,
    deleteFurniture, deleteCeilingFeature, effectiveFloorPlan.rooms, interiorClipboard, setFurnitureItems, setCeilingState]);

  const fillWallFinish = useCallback((
    wall: Wall,
    side: WallSurfaceSide,
    uMm: number,
    vMm: number,
    bounds: WallFinishSurfaceBounds,
  ) => {
    setWallFinishState((current) => fillVisibleWallBay(current, wall, side, uMm, vMm, wallFinishId, bounds));
  }, [wallFinishId]);

  const addWallFinishSelection = useCallback((
    wall: Wall,
    side: WallSurfaceSide,
    start: readonly [number, number],
    end: readonly [number, number],
  ) => {
    if (Math.abs(start[0] - end[0]) < 25 || Math.abs(start[1] - end[1]) < 25) {
      setProjectMessage('Drag a visible wall area at least 25 mm wide and high.');
      return;
    }
    setWallFinishState((current) => addWallFinishArea(current, wall, side, start, end, wallFinishId));
  }, [wallFinishId]);

  const addFinishDivider = useCallback((
    wall: Wall,
    side: WallSurfaceSide,
    orientation: WallDividerOrientation,
    offsetMm: number,
  ) => {
    setWallFinishState((current) => addWallDivider(current, wall, side, orientation, offsetMm));
  }, []);

  const moveFinishDivider = useCallback((wall: Wall, dividerId: string, offsetMm: number) => {
    setWallFinishState((current) => moveWallDivider(current, wall, dividerId, offsetMm));
  }, []);

  return (
    <>
      {workspaceMode === 'building' && <LazyFeature load={loadBuilding} label="Multi-storey Beta" layout="workspace"
        onCancel={() => setWorkspaceMode('viewer')}
        componentProps={{ sourcePlan: effectiveFloorPlan, onClose: () => setWorkspaceMode('viewer') }} />}
      {/* Keep the requested workspace mounted while hidden: source images/drafts
          survive a return to 3D. A new imported project starts its own session. */}
      {evidenceRequested && <div hidden={workspaceMode !== 'evidence'}>
        <LazyFeature load={loadEvidence} label="Plan editing" layout="workspace" key={workspaceSessionKey}
          onCancel={() => setWorkspaceMode('viewer')}
          componentProps={{ active: workspaceMode === 'evidence', initialWorkspace: uploadWorkspace,
            onCandidatePromoted: promoteCandidate, onReturnToViewer: () => setWorkspaceMode('viewer'),
            onWorkspaceChange: setUploadWorkspace }} />
      </div>}
      {workspaceMode === 'viewer' && (
      <main className="app-shell" data-studio-open={interiorsAvailable && interiorsOpen && !isPointerLocked}>
      <a className="skip-link" href="#viewer-controls-toggle">Skip to viewer controls</a>
      <section
        className="scene-panel"
        aria-label="3D floor plan viewer"
        data-furniture-placing={Boolean(pendingFurnitureKind)}
        data-ceiling-placing={Boolean(pendingCeilingPlacement)}
        data-room-focus-picking={roomFocusPicking}
        data-spawn-selecting={spawnSelectionActive}
      >
        <Canvas
          frameloop={mode === 'firstPerson' ? 'always' : 'demand'}
          camera={{ far: 200, fov: 48, near: 0.05, position: [13, 11, 14] }}
          shadows={shadowConfiguration.rendererEnabled ? 'percentage' : false}
          dpr={[1, scenePresentation.roomLook?.quality === 'presentation' ? 1.75 : 1.25]}
          gl={{ antialias: true }}
        >
          <Suspense fallback={null}>
            <PlanScene
              walkthrough={walkthrough}
              roomLook={scenePresentation.roomLook}
              materialLighting={scenePresentation.materialLighting !== false}
              ceilingState={activeCeilingState}
              fixtureLights={fixtureLights}
              ceilingDraggingId={draggingCeilingId}
              ceilingInteraction={{ enabled: interiorsAvailable && interiorsOpen && !spawnSelectionActive && !isPointerLocked,
                selectedId: selectedCeilingId,
                placement: pendingCeilingPlacement, placementSurface: mode === 'firstPerson' ? 'ceiling' : 'floor',
                onPlace: position => {
                  if (!pendingCeilingPlacement) return;
                  try {
                    const next = addCeilingFixtureAtPoint(activeCeilingState, effectiveFloorPlan.rooms,
                      pendingCeilingPlacement.featureId, pendingCeilingPlacement.dropMm, position);
                    const feature = next.features.find(item => !activeCeilingState.features.some(previous => previous.id === item.id))!;
                    setCeilingState(next, `Place ${getCeilingFeatureDesign(feature.featureId).label}`, { kind: 'ceiling', id: feature.id }); setPendingCeilingPlacement(null);
                    setProjectMessage(`Placed ${getCeilingFeatureDesign(feature.featureId).label} in ${effectiveFloorPlan.rooms.find(room => room.id === feature.roomId)?.name}. Drag it to adjust its position.`);
                  } catch (error) { setProjectMessage(error instanceof Error ? error.message : 'Choose a point inside a room.'); }
                },
                onSelect: id => { setSelectedCeilingId(id); setSelectedFurnitureId(null); setPendingFurnitureKind(null); setPendingCeilingPlacement(null); setPendingFurnitureDesignId(null); setWallFinishEditing(false); setWallFinishTool('navigate'); setProjectMessage(null); },
                onMove: (id, position) => {
                  const feature = activeCeilingState.features.find(item => item.id === id);
                  if (!feature) return;
                  try { setCeilingState(updateCeilingFixtureAtPoint(activeCeilingState, { ...feature, position }, effectiveFloorPlan.rooms), 'Move ceiling fixture'); } catch { /* Wall/outside points retain the last accepted mounting point. */ }
                },
                onDragStart: id => { setDraggingCeilingId(id); beginObjectEdit('Move ceiling fixture'); },
                onDragEnd: () => { setDraggingCeilingId(null); endObjectEdit(); } }}
              doorDesignState={activeDoorDesignState}
              doorsOpen={doorsOpen}
              environmentGround={selectedPlan.environmentGround}
              exteriorEdges={selectedPlan.exteriorEdges}
              floorPlan={effectiveFloorPlan}
              floorFinishState={activeFloorFinishState}
              focusedRoomId={focusedRoomId}
              furnitureDraggingId={
                interiorsAvailable ? draggingFurnitureId : null
              }
              furnitureEditable={
                interiorsAvailable &&
                interiorsOpen &&
                !pendingCeilingPlacement &&
                !spawnSelectionActive &&
                !isPointerLocked
              }
              furnitureItems={activeFurnitureItems}
              furniturePendingKind={
                interiorsAvailable ? pendingFurnitureKind : null
              }
              furniturePendingDesignId={
                interiorsAvailable ? pendingFurnitureDesignId : null
              }
              furnitureSelectedId={
                interiorsAvailable ? selectedFurnitureId : null
              }
              isPointerLocked={isPointerLocked}
              key={selectedPlan.id}
              mode={mode}
              roomFocusPicking={roomFocusPicking}
              onFurnitureAdd={addFurniture}
              onFurnitureDragEnd={() => { setDraggingFurnitureId(null); endObjectEdit(); }}
              onFurnitureDragStart={id => { setDraggingFurnitureId(id); beginObjectEdit('Move furniture'); }}
              onFurnitureMove={moveFurniture}
              onFurnitureSelect={(id) => {
                setInteriorFeedback(null);
                setSelectedCeilingId(null);
                setSelectedFurnitureId(id);
                setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
                setPendingFurnitureDesignId(null);
              }}
              onRoomFocusPick={(roomId) => {
                setFocusedRoomId(roomId);
                setRoomFocusPicking(false);
                setProjectMessage(null);
              }}
              onPlayerPositionChange={setPlayerPosition}
              onPointerLockChange={setIsPointerLocked}
              onReturnToOverview={selectOverview}
              onSpatialSpawnPick={pickSpatialSpawn}
              onWallFinishArea={addWallFinishSelection}
              onWallFinishDividerAdd={addFinishDivider}
              onWallFinishDividerMove={moveFinishDivider}
              onWallFinishFill={fillWallFinish}
              playerSpawn={playerSpawn}
              selectedSpatialSpawn={
                spatialStartPlan
                  ? goldenViewer.candidateSpawn
                  : null
              }
              showAxes={showAxes}
              showAssemblies={showAssemblies}
              showCeilings={showCeilings}
              showGrid={showGrid}
              showOpenings={showOpenings}
              showRoomLabels={showRoomLabels}
              shadowsEnabled={effectiveShadows}
              spawnSelectionActive={spawnSelectionActive}
              traversalSupports={selectedPlan.traversalSupports}
              wallFinishEditing={
                interiorsAvailable &&
                interiorsOpen &&
                wallFinishEditing &&
                !spawnSelectionActive &&
                !isPointerLocked
              }
              wallFinishState={activeWallFinishState}
              wallFinishTool={wallFinishTool}
            />
          </Suspense>
        </Canvas>
      </section>

      <header className="hud-card" aria-label="Viewer controls">
        <div className="hud-card__heading">
          <h1>{selectedPlan.floorPlan.building.name}</h1>
          <button id="viewer-controls-toggle" className="viewer-controls-toggle" type="button"
            aria-expanded={controlsExpanded} aria-controls="viewer-controls"
            onClick={() => setControlsExpanded(open => !open)}>
            {controlsExpanded ? 'Hide controls' : 'Show controls'}
          </button>
        </div>
        <div className="hud-card__content" id="viewer-controls" hidden={!controlsExpanded}>
        {selectedPlanId === 'candidate' && uploadWorkspace && <button className="upload-plan-action" onClick={returnToPlanEditing} type="button">Back to plan editing</button>}
        <details className="beta-workspace-entry"><summary id="multi-storey-entry">Multi-storey <span>Beta</span></summary>
          <p>Optional workspace for connected floors. Your current plan and interiors are edited here in the main viewer.</p>
          <button className="beta-workspace-button" onClick={() => { workspaceReturnTarget.current = 'multi-storey-entry'; document.exitPointerLock(); setWorkspaceMode('building'); }}>Open multi-storey Beta</button>
        </details>
        <div className="eyebrow">Golden plan integration</div>
        <p className="scale-copy">1000 mm = 1 world unit = 1 metre</p>
        <p className="source-copy">
          {selectedPlan.confidenceSummary} · {selectedPlan.floorPlan.rooms.length} rooms ·{' '}
          {selectedPlan.floorPlan.walls.length} walls ·{' '}
          {selectedPlan.floorPlan.doors.length +
            selectedPlan.floorPlan.windows.length +
            selectedPlan.floorPlan.vents.length} structural openings
        </p>
        <p className="bounds-copy">
          Bounds {(selectedPlan.bounds.width / 1000).toFixed(2)} ×{' '}
          {(selectedPlan.bounds.depth / 1000).toFixed(2)} m
        </p>

        <div className="plan-switch" role="group" aria-label="Floor plan" onKeyDown={handleChoiceNavigation}>
          {(Object.keys(PLAN_CATALOG) as PlanId[]).map((planId) => (
            <button
              aria-pressed={selectedPlanId === planId}
              key={planId}
              onClick={() => selectPlan(planId)}
              type="button"
            >
              {PLAN_CATALOG[planId].label}
            </button>
          ))}
          {candidatePlan && (
            <button
              aria-pressed={selectedPlanId === 'candidate'}
              onClick={() => selectPlan('candidate')}
              type="button"
            >
              CANDIDATE
            </button>
          )}
        </div>

        <div className="mode-switch" role="group" aria-label="Viewer mode" onKeyDown={handleChoiceNavigation}>
          <button
            aria-pressed={mode === 'overview'}
            onClick={selectOverview}
            type="button"
          >
            Overview
          </button>
          <button
            aria-pressed={
              (mode === 'firstPerson' || spawnSelectionActive) && walkthrough.view === 'firstPerson'
            }
            disabled={
              selectedPlanId === 'candidate' && !candidatePlan?.firstPersonEnabled
            }
            onClick={() => requestFirstPerson('firstPerson')}
            type="button"
          >
            First person
          </button>
          <button aria-pressed={(mode === 'firstPerson' || spawnSelectionActive) && walkthrough.view === 'thirdPerson'}
            disabled={selectedPlanId === 'candidate' && !candidatePlan?.firstPersonEnabled}
            onClick={() => requestFirstPerson('thirdPerson')} type="button">Third person</button>
        </div>
        <WalkthroughControls key={workspaceSessionKey} value={walkthrough} active={mode === 'firstPerson'}
          onChange={value => { selectOverview(); setScenePresentation(current => ({ ...current, walkthrough: value })); }} />
        {selectedPlanId === 'candidate' && !candidatePlan?.firstPersonEnabled && (
          <p className="interaction-hint">
            Add and promote at least one reviewed door or pass-through wall
            opening before candidate first-person mode is enabled.
          </p>
        )}

        <button
          className="upload-plan-action"
          id="upload-plan-button"
          onClick={selectedPlanId === 'candidate' && uploadWorkspace ? returnToPlanEditing : openEvidenceWorkspace}
          type="button"
        >
          {selectedPlanId === 'candidate' && uploadWorkspace ? 'Edit plan / doors & windows' : 'Upload Plan'}
        </button>
        <input
          accept=".json,application/json"
          className="visually-hidden"
          hidden
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => void loadProject(event.target.files?.item(0) ?? null)}
          ref={projectFileInput}
          type="file"
        />
        <button
          className="project-file-action"
          onClick={() => projectFileInput.current?.click()}
          type="button"
        >
          Open saved project
        </button>
        {interiorPlanId && (
          <button className="project-file-action" onClick={saveProject} type="button">
            Save project
          </button>
        )}
        {selectedPlanId === 'golden' && interiorPlanId !== 'golden' && (
          <button
            className="project-file-action"
            onClick={downloadGoldenInteriorProject}
            type="button"
          >
            Download Golden interior project
          </button>
        )}
        {interiorsAvailable && (
          <button
            aria-pressed={interiorsOpen}
            className="interiors-toggle"
            id="interior-studio-button"
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              setIsPointerLocked(false);
              setInteriorsOpen((open) => !open);
              setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
              setSelectedFurnitureId(null);
              setSelectedCeilingId(null);
              setDraggingCeilingId(null);
              setDraggingFurnitureId(null);
              setWallFinishEditing(false);
              setWallFinishTool('navigate');
            }}
            type="button"
          >
            {interiorsOpen
              ? 'Close interior studio'
              : isPointerLocked
                ? 'Press Esc to edit interiors'
                : `Edit interiors (${activeFurnitureItems.length})`}
          </button>
        )}
        {projectMessage && <p className="interaction-hint" role="status">{projectMessage}</p>}
        {projectFailure && <FailureNotice key={projectFailure.reportId} failure={projectFailure} compact
          onRetry={projectFailure.code === 'PROJECT_SAVE_FAILED' ? (interiorsAvailable ? saveProject : downloadGoldenInteriorProject) : undefined} retryLabel="Retry project download" />}
        <p className="interaction-hint" role="status">{autosaveMessage}</p>
        {autosaveFailure && <FailureNotice key={autosaveFailure.reportId} failure={autosaveFailure} compact
          onRetry={autosaveFailure.code === 'LOCAL_AUTOSAVE_FAILED' ? () => setAutosaveAttempt(value => value + 1) : undefined} retryLabel="Retry local saving" />}

        {spawnSelectionActive && spatialStartPlan && mode === 'overview' && (
          <div
            className="spatial-spawn-picker"
            role="group"
            aria-label="Choose spatial starting point"
          >
            <strong>Choose a start point on the apartment floor</strong>
            <p>{goldenViewer.status}</p>
            {goldenViewer.candidateSpawn && (
              <output>
                X {goldenViewer.candidateSpawn.point[0].toFixed(0)} mm · Z{' '}
                {goldenViewer.candidateSpawn.point[1].toFixed(0)} mm
              </output>
            )}
            <div className="heading-picker" role="group" aria-label="Heading">
              {(['north', 'east', 'south', 'west'] as const).map((heading) => (
                <button
                  aria-pressed={goldenViewer.heading === heading}
                  key={heading}
                  onClick={() => chooseHeading(heading)}
                  type="button"
                >
                  {heading[0].toUpperCase() + heading.slice(1)}
                </button>
              ))}
            </div>
            <div className="spawn-actions">
              <button
                className="spawn-start-action"
                disabled={!goldenViewer.candidateSpawn}
                onClick={enterFirstPerson}
                type="button"
              >
                Start here
              </button>
              <button
                className="spawn-cancel-action"
                onClick={cancelSpatialSelection}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <button
          aria-pressed={effectiveShadows}
          className="shadow-toggle"
          onClick={() => {
            if (scenePresentation.roomLook?.quality === 'presentation') {
              setScenePresentation(current => ({ ...current, roomLook: { ...current.roomLook!, quality: 'editing' } }));
              setShadowsEnabled(false);
            } else setShadowsEnabled(enabled => !enabled);
          }}
          type="button"
        >
          Sun/daylight shadows: {effectiveShadows ? 'On' : 'Off'}
        </button>

        {mode === 'overview' ? (
          <>
            <fieldset className="debug-controls">
              <legend>Debug view</legend>
              <label>
                <input
                  checked={showGrid}
                  onChange={(event) => setShowGrid(event.target.checked)}
                  type="checkbox"
                />
                Metre grid
              </label>
              <label>
                <input
                  checked={showAxes}
                  onChange={(event) => setShowAxes(event.target.checked)}
                  type="checkbox"
                />
                Coordinate axes
              </label>
              <label>
                <input
                  checked={showCeilings}
                  onChange={(event) => setShowCeilings(event.target.checked)}
                  type="checkbox"
                />
                Ceilings
              </label>
              <label>
                <input
                  checked={showRoomLabels}
                  onChange={(event) => setShowRoomLabels(event.target.checked)}
                  type="checkbox"
                />
                Room labels
              </label>
              <label>
                <input
                  checked={showOpenings}
                  onChange={(event) => setShowOpenings(event.target.checked)}
                  type="checkbox"
                />
                Openings
              </label>
              <label>
                <input
                  checked={showAssemblies}
                  onChange={(event) => setShowAssemblies(event.target.checked)}
                  type="checkbox"
                />
                Assemblies
              </label>
              <label>
                <input
                  checked={doorsOpen}
                  onChange={(event) => setDoorsOpen(event.target.checked)}
                  type="checkbox"
                />
                Doors open
              </label>
              <label title="HDR material lighting and reflections. Enable Shadows above for contact shadows in the apartment.">
                <input type="checkbox" checked={scenePresentation.materialLighting !== false}
                  onChange={event => setScenePresentation(current => ({ ...current, materialLighting: event.target.checked }))} />
                Material lighting
              </label>
              <div className="scene-height-control">
                <strong>Wall &amp; ceiling height</strong>
                <div className="scene-height-inputs">
                  <input
                    aria-label="Wall and ceiling height"
                    aria-invalid={sceneHeightError ? true : undefined}
                    aria-describedby={sceneHeightError ? 'scene-height-error' : undefined}
                    onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); applySceneHeight(); } }}
                    onChange={(event) => setSceneHeightInput(event.target.value)}
                    value={sceneHeightInput}
                  />
                  <select
                    aria-label="Wall and ceiling height unit"
                    onChange={(event) => {
                      const nextUnit = event.target.value as InteriorMeasurementUnit;
                      const current = scenePresentation.wallAndCeilingHeightMm
                        ?? selectedPlan.floorPlan.building.defaultCeilingHeight;
                      setSceneHeightUnit(nextUnit);
                      setSceneHeightInput(formatInteriorMeasurement(current, nextUnit));
                    }}
                    value={sceneHeightUnit}
                  >
                    <option value="ft_in">Feet / inches</option>
                    <option value="mm">Millimetres</option>
                  </select>
                  <button onClick={applySceneHeight} type="button">Apply</button>
                </div>
                <div className="scene-height-actions">
                  <button onClick={usePlanHeight} type="button">Use plan height</button>
                </div>
                <small>
                  {scenePresentation.wallAndCeilingHeightMm === null
                    ? `Using the plan default: ${formatInteriorMeasurement(selectedPlan.floorPlan.building.defaultCeilingHeight, sceneHeightUnit)}.`
                    : 'Display override only; the saved source plan remains unchanged.'}
                </small>
                {sceneHeightError && <small className="scene-height-error" id="scene-height-error" role="alert">{sceneHeightError}</small>}
              </div>
              <div className="room-focus-control">
                <strong>Room focus</strong>
                {focusedRoom ? (
                  <>
                    <span>{focusedRoom.name}</span>
                    <button
                      onClick={() => {
                        setFocusedRoomId(null);
                        setRoomFocusPicking(false);
                      }}
                      type="button"
                    >
                      Show whole plan
                    </button>
                  </>
                ) : (
                  <button
                    aria-pressed={roomFocusPicking}
                    onClick={() => {
                      setRoomFocusPicking((active) => !active);
                      setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
                      setPendingFurnitureDesignId(null);
                      setSelectedFurnitureId(null);
                      setSelectedCeilingId(null);
                      setDraggingCeilingId(null);
                      setDraggingFurnitureId(null);
                      setWallFinishEditing(false);
                      setWallFinishTool('navigate');
                    }}
                    type="button"
                  >
                    {roomFocusPicking ? 'Cancel room selection' : 'Select room to focus'}
                  </button>
                )}
                <small>
                  {roomFocusPicking
                    ? 'Click a room floor in the 3D view.'
                    : focusedRoom
                      ? 'New furniture centres and dragging are constrained to this room.'
                      : 'Focus the camera and edit one room at a time.'}
                </small>
              </div>
            </fieldset>
            <p className="interaction-hint">
              Drag to orbit · scroll to zoom · right-drag to pan
            </p>
          </>
        ) : (
          <div className="walkthrough-instructions">
            <p className="pointer-status" data-locked={isPointerLocked}>
              {isPointerLocked
                ? 'Cursor captured'
                : 'Click the 3D viewport to capture cursor'}
            </p>
            <p>WASD — Move</p>
            <p>Left Shift — Sprint</p>
            <p>Mouse — {walkthrough.view === 'thirdPerson' ? 'Orbit person' : 'Look'}</p>
            {walkthrough.view === 'thirdPerson' && <p>The camera pulls in near walls; the person hides when the camera is very close.</p>}
            <p>Esc — Release cursor</p>
            <p>After Esc — Edit interiors</p>
            {playerPosition && (
              <output className="player-position" data-testid="player-position">
                X {playerPosition.x.toFixed(2)} · Y {playerPosition.y.toFixed(2)} · Z{' '}
                {playerPosition.z.toFixed(2)} m
              </output>
            )}
          </div>
        )}
        <RoomLookControls value={scenePresentation.roomLook}
          onChange={roomLook => setScenePresentation(current => ({ ...current, roomLook }))} />
        </div>
      </header>

      {interiorsAvailable && interiorsOpen && (
        <InteriorsPanel
          editingTools={{
            undoLabel: editHistory.past.at(-1)?.label ?? null, redoLabel: editHistory.future.at(-1)?.label ?? null,
            busy: objectEditingBusy || isPointerLocked || spawnSelectionActive,
            canCopy: !!selection && (selection.kind === 'furniture' || getCeilingFeatureDesign(activeCeilingState.features.find(item => item.id === selection.id)!.featureId).family !== 'false_ceiling'),
            canPaste: !!interiorClipboard, canDelete: !!selection,
            status: pendingFurnitureKind ? `Placing: ${getFurnitureCatalogEntry(pendingFurnitureKind).label}. Click a floor surface; Esc cancels.`
              : pendingCeilingPlacement ? `Placing: ${getCeilingFeatureDesign(pendingCeilingPlacement.featureId).label}. Click a room; Esc cancels.`
              : selection ? `${objectEditingBusy ? 'Moving / editing' : 'Selected'}: ${selection.kind === 'furniture'
                ? getFurnitureCatalogEntry(activeFurnitureItems.find(item => item.id === selection.id)!.kind).label
                : getCeilingFeatureDesign(activeCeilingState.features.find(item => item.id === selection.id)!.featureId).label}. Drag in the scene to move it.`
              : 'Select furniture or a ceiling fixture in the scene to edit it.',
            feedback: interiorFeedback, onCommand: handleInteriorCommand,
          }}
          onBeginObjectEdit={beginObjectEdit} onEndObjectEdit={endObjectEdit}
          ceilingState={activeCeilingState}
          pendingCeilingPlacement={pendingCeilingPlacement}
          onCancelCeilingPlacement={() => setPendingCeilingPlacement(null)}
          onPlaceCeilingInScene={placement => {
            setPendingFurnitureKind(null); setPendingFurnitureDesignId(null); setSelectedFurnitureId(null);
            setSelectedCeilingId(null); setDraggingCeilingId(null); setWallFinishEditing(false); setWallFinishTool('navigate');
            setRoomFocusPicking(false); setFocusedRoomId(null); setPendingCeilingPlacement(placement); setProjectMessage(null);
          }}
          onSelectCeilingFixture={id => { setSelectedCeilingId(id); setPendingCeilingPlacement(null); setPendingFurnitureKind(null); setPendingFurnitureDesignId(null); setSelectedFurnitureId(null); setProjectMessage(null); }}
          activeLightIds={fixtureLights.map(light => light.id)} lightLimit={FIXTURE_LIGHT_LIMITS[lightQuality]}
          doorDesignState={activeDoorDesignState}
          doorsOpen={doorsOpen}
          onDoorsOpenChange={setDoorsOpen}
          floorFinishState={activeFloorFinishState}
          floorPlan={effectiveFloorPlan}
          firstPerson={mode === 'firstPerson'}
          focusedRoomId={focusedRoomId}
          onViewFloorRoom={(roomId)=>{selectOverview();setFocusedRoomId(roomId);setRoomFocusPicking(false);}}
          items={activeFurnitureItems}
          onAddKind={(kind, designId) => {
            setPendingCeilingPlacement(null);
            setPendingFurnitureKind(kind);
            setPendingFurnitureDesignId(designId ?? null);
            setSelectedFurnitureId(null);
            setSelectedCeilingId(null);
            setDraggingCeilingId(null);
          }}
          selectedCeilingId={selectedCeilingId}
          onClearCeilingSelection={() => setSelectedCeilingId(null)}
          onAddCeilingFeature={(roomId, featureId, dropMm, position) => {
            const room = effectiveFloorPlan.rooms.find(item => item.id === roomId);
            if (!room) return 'Choose an existing room.';
            try {
              const next = addCeilingFixture(activeCeilingState, room, featureId, dropMm, position);
              const added = next.features.find(item => !activeCeilingState.features.some(previous => previous.id === item.id));
              setCeilingState(next, `Place ${getCeilingFeatureDesign(featureId).label}`,
                getCeilingFeatureDesign(featureId).family !== 'false_ceiling' && added ? { kind: 'ceiling', id: added.id } : null);
              return null;
            }
            catch (error) { return error instanceof Error ? error.message : 'Invalid ceiling fixture.'; }
          }}
          onUpdateCeilingFeature={feature => {
            try { setCeilingState(updateCeilingFixtureAtPoint(activeCeilingState, feature, effectiveFloorPlan.rooms), `Edit ${getCeilingFeatureDesign(feature.featureId).label}`); setEditedCeilingLightId(feature.id); return null; }
            catch (error) { return error instanceof Error ? error.message : 'Invalid ceiling fixture.'; }
          }}
          onDuplicateCeilingFeature={id => {
            const feature = activeCeilingState.features.find(item => item.id === id);
            const room = effectiveFloorPlan.rooms.find(item => item.id === feature?.roomId);
            if (!feature || !room) return 'Select an existing fixture.';
            try {
              const next = duplicateCeilingFixture(activeCeilingState, feature, room);
              const added = next.features.find(item => !activeCeilingState.features.some(previous => previous.id === item.id))!;
              setCeilingState(next, `Duplicate ${getCeilingFeatureDesign(feature.featureId).label}`, { kind: 'ceiling', id: added.id }); return null;
            }
            catch (error) { return error instanceof Error ? error.message : 'Cannot duplicate fixture.'; }
          }}
          onDeleteCeilingFeature={deleteCeilingFeature}
          onAssignDoorDesign={(doorId, designId) => setDoorDesignState((current) => assignDoorDesign(current, doorId, designId))}
          onResizeDoor={(doorId, widthMm, heightMm) => {
            try { setDoorOpeningEdits(resizeDoorOpening(presentedSourcePlan, doorOpeningEdits, doorId, widthMm, heightMm)); return null; }
            catch (error) { return error instanceof Error ? error.message : 'Invalid door size.'; }
          }}
          onResetDoorSize={doorId => {
            try { setDoorOpeningEdits(resetDoorOpening(presentedSourcePlan, doorOpeningEdits, doorId)); return null; }
            catch (error) { return error instanceof Error ? error.message : 'Cannot restore source door size.'; }
          }}
          onAssignFloorFinish={(roomId, finishId, config) => setFloorFinishState((current) => assignFloorFinish(current, roomId, finishId, config))}
          onClose={() => {
            setInteriorsOpen(false);
            setPendingFurnitureKind(null); setPendingCeilingPlacement(null);
            setPendingFurnitureDesignId(null);
            setSelectedFurnitureId(null);
            setSelectedCeilingId(null);
            setDraggingCeilingId(null);
            setDraggingFurnitureId(null);
            setWallFinishEditing(false);
            setWallFinishTool('navigate');
          }}
          onClearWallFinishes={() => setWallFinishState(EMPTY_WALL_FINISH_STATE)}
          onDelete={deleteFurniture}
          onDuplicate={duplicateFurniture}
          onUndoWallFinish={() => setWallFinishState(undoLastWallFinishAction)}
          onUpdate={updateFurniture}
          onWallFinishEditingChange={setWallFinishEditing}
          onWallFinishIdChange={setWallFinishId}
          onWallFinishToolChange={setWallFinishTool}
          pendingKind={pendingFurnitureKind}
          pendingDesignId={pendingFurnitureDesignId}
          selectedId={selectedFurnitureId}
          wallFinishEditing={wallFinishEditing}
          wallFinishId={wallFinishId}
          wallFinishState={activeWallFinishState}
          wallFinishTool={wallFinishTool}
        />
      )}

      {mode === 'overview' ? (
        <aside className="axis-key" aria-label="Coordinate mapping">
          <span><b>X</b> plan x</span>
          <span><b>Y</b> elevation</span>
          <span><b>Z</b> plan y</span>
        </aside>
      ) : !interiorsOpen ? (
        <div className="crosshair" aria-hidden="true" />
      ) : null}
      </main>
      )}
    </>
  );
}
