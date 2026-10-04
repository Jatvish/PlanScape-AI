import { Canvas } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { EvidenceWorkspace } from './EvidenceWorkspace';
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
import { InteriorsPanel } from '../interiors/InteriorsPanel';
import {
  createFurnitureItem,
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
import { EMPTY_CEILING_STATE, setCeilingFeatureForRoom, validateCeilingState, type CeilingState } from '../interiors/ceilingTypes';
import { EMPTY_DOOR_DESIGN_STATE, assignDoorDesign, validateDoorDesignState, type DoorDesignState } from '../interiors/doorDesignTypes';
import { EMPTY_DOOR_OPENING_EDITS, applyDoorOpeningEdits, resizeDoorOpening, resetDoorOpening, type DoorOpeningEditState } from '../interiors/doorOpeningEdits';

type SelectablePlanId = PlanId | 'candidate';

export function App() {
  const projectFileInput = useRef<HTMLInputElement>(null);
  const [workspaceMode, setWorkspaceMode] = useState<'evidence' | 'viewer'>(
    'viewer',
  );
  const [showGrid, setShowGrid] = useState(true);
  const [showAssemblies, setShowAssemblies] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [showCeilings, setShowCeilings] = useState(false);
  const [showRoomLabels, setShowRoomLabels] = useState(true);
  const [showOpenings, setShowOpenings] = useState(false);
  const [scenePresentation, setScenePresentation] = useState<ScenePresentationSettings>({
    wallAndCeilingHeightMm: 3657.6,
  });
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
  const [autosaveReady,setAutosaveReady]=useState(false);
  const [autosaveMessage,setAutosaveMessage]=useState('Checking locally saved project…');
  const [uploadWorkspace, setUploadWorkspace] = useState<UploadWorkspaceState | null>(null);
  const [workspaceSessionKey, setWorkspaceSessionKey] = useState(0);
  const [furnitureItems, setFurnitureItems] = useState<readonly FurnitureItem[]>([]);
  const [interiorsOpen, setInteriorsOpen] = useState(false);
  const [pendingFurnitureKind, setPendingFurnitureKind] =
    useState<FurnitureKind | null>(null);
  const [pendingFurnitureDesignId, setPendingFurnitureDesignId] =
    useState<InteriorDesignId | null>(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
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
  const [ceilingState, setCeilingState] = useState<CeilingState>(EMPTY_CEILING_STATE);
  const [doorDesignState, setDoorDesignState] = useState<DoorDesignState>(EMPTY_DOOR_DESIGN_STATE);
  const [doorOpeningEdits, setDoorOpeningEdits] = useState<DoorOpeningEditState>(EMPTY_DOOR_OPENING_EDITS);
  const effectiveShadows = shadowsEnabled || scenePresentation.roomLook?.quality === 'presentation';
  const shadowConfiguration = getShadowConfiguration(effectiveShadows);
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
    : [];
  const activeWallFinishState = interiorPlanId === selectedPlanId
    ? wallFinishState
    : EMPTY_WALL_FINISH_STATE;
  const activeFloorFinishState = interiorPlanId === selectedPlanId ? floorFinishState : EMPTY_FLOOR_FINISH_STATE;
  const activeCeilingState = interiorPlanId === selectedPlanId ? ceilingState : EMPTY_CEILING_STATE;
  const activeDoorDesignState = interiorPlanId === selectedPlanId ? doorDesignState : EMPTY_DOOR_DESIGN_STATE;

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

  const requestFirstPerson = useCallback(() => {
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
    setInteriorsOpen(false);
    setPendingFurnitureKind(null);
    setSelectedFurnitureId(null);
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
    setSampleMode('firstPerson');
  }, [candidatePlan?.firstPersonEnabled, selectedPlanId]);

  const enterFirstPerson = useCallback(() => {
    setGoldenViewer((current) => confirmGoldenStart(current));
  }, []);

  const pickSpatialSpawn = useCallback(
    (point: readonly [number, number]) => {
      const result = validateSpatialSpawnCandidate(
        selectedPlan.floorPlan,
        point,
        goldenViewer.heading,
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      );
      setGoldenViewer((current) =>
        applySpatialSpawnValidation(current, result),
      );
    },
    [goldenViewer.heading, selectedPlan.floorPlan],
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
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setIsPointerLocked(false);
    setPlayerPosition(null);
    setSampleMode('overview');
    setGoldenViewer(resetGoldenViewerState());
    setSelectedPlanId(nextPlanId);
    setInteriorsOpen(false);
    setPendingFurnitureKind(null);
    setSelectedFurnitureId(null);
    setDraggingFurnitureId(null);
    setWallFinishEditing(false);
    setWallFinishTool('navigate');
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
  }, []);

  const openEvidenceWorkspace = useCallback(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setIsPointerLocked(false);
    setPlayerPosition(null);
    setSampleMode('overview');
    setGoldenViewer(returnGoldenOverview());
    setInteriorsOpen(false);
    setPendingFurnitureKind(null);
    setSelectedFurnitureId(null);
    setDraggingFurnitureId(null);
    setWorkspaceMode('evidence');
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
  }, []);

  const promoteCandidate = useCallback((promotion: PromotionResult) => {
    setPromotedCandidate(promotion);
    setFurnitureItems([]);
    setWallFinishState(EMPTY_WALL_FINISH_STATE);
    setFloorFinishState(EMPTY_FLOOR_FINISH_STATE);
    setCeilingState(EMPTY_CEILING_STATE);
    setDoorDesignState(EMPTY_DOOR_DESIGN_STATE);
    setDoorOpeningEdits(EMPTY_DOOR_OPENING_EDITS);
    setInteriorPlanId('candidate');
    setInteriorsOpen(false);
    setPendingFurnitureKind(null);
    setSelectedFurnitureId(null);
    setDraggingFurnitureId(null);
    setWallFinishEditing(false);
    setWallFinishTool('navigate');
    setFocusedRoomId(null);
    setRoomFocusPicking(false);
  }, []);

  const saveProject = useCallback(() => {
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
  }, [ceilingState, doorDesignState, doorOpeningEdits, floorFinishState, furnitureItems, interiorPlanId, promotedCandidate, scenePresentation, uploadWorkspace, wallFinishState]);

  const downloadGoldenInteriorProject = useCallback(() => {
    const project = createCatalogPlanProject('golden');
    downloadText({
      content: `${JSON.stringify(project, null, 2)}\n`,
      filename: catalogProjectFilename('golden'),
      mediaType: 'application/json',
    });
    setProjectMessage('Golden interior project downloaded. Open it below to start furnishing a separate Golden overlay.');
  }, []);

  const restoreProject = useCallback((project:PlanScapeProject) => {
      setFurnitureItems(project.interiors);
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
      setCeilingState(validateCeilingState(project.ceilings, planForInteriors.rooms));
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
      setPendingFurnitureKind(null);
      setSelectedFurnitureId(null);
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
  }, [sceneHeightUnit]);

  const loadProject = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      restoreProject(parsePlanScapeProject(JSON.parse(await file.text()) as unknown));
    } catch (caught) {
      setProjectMessage(caught instanceof Error ? caught.message : 'Could not load this project file.');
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
    }).catch(()=>{if(active)setAutosaveMessage('Local recovery unavailable. Use Save project for a backup.');})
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
    void writeProjectAutosave(project).then(()=>{if(active)setAutosaveMessage('Project saved locally · use Save project for a portable backup.');})
      .catch(()=>{if(active)setAutosaveMessage('Local autosave failed (storage may be full). Please use Save project.');});
    return()=>{active=false;};
  },[autosaveReady,interiorPlanId,promotedCandidate,furnitureItems,wallFinishState,scenePresentation,floorFinishState,ceilingState,doorDesignState,doorOpeningEdits,uploadWorkspace]);

  const applySceneHeight = useCallback(() => {
    const value = parseInteriorMeasurement(sceneHeightInput, sceneHeightUnit);
    if (value === null || value < 2100 || value > 6000) {
      setSceneHeightError('Enter a height from 2100 to 6000 mm (about 6\u203211\u2033 to 19\u20328\u2033).');
      return;
    }
    try {
      if (interiorPlanId === selectedPlanId) applyDoorOpeningEdits(applyScenePresentationSettings(selectedPlan.floorPlan, { wallAndCeilingHeightMm: value }), doorOpeningEdits);
    } catch (error) { setSceneHeightError(error instanceof Error ? error.message : 'Edited door does not fit this wall height.'); return; }
    setScenePresentation(current => ({ ...current, wallAndCeilingHeightMm: value }));
    setSceneHeightInput(formatInteriorMeasurement(value, sceneHeightUnit));
    setSceneHeightError(null);
  }, [sceneHeightInput, sceneHeightUnit, selectedPlan.floorPlan, selectedPlanId, interiorPlanId, doorOpeningEdits]);

  const usePlanHeight = useCallback(() => {
    try {
      if (interiorPlanId === selectedPlanId) applyDoorOpeningEdits(selectedPlan.floorPlan, doorOpeningEdits);
    } catch (error) { setSceneHeightError(error instanceof Error ? error.message : 'Edited door does not fit the source wall height.'); return; }
    setScenePresentation(current => ({ ...current, ...DEFAULT_SCENE_PRESENTATION }));
    setSceneHeightInput(formatInteriorMeasurement(selectedPlan.floorPlan.building.defaultCeilingHeight, sceneHeightUnit));
    setSceneHeightError(null);
  }, [sceneHeightUnit, selectedPlan.floorPlan, selectedPlanId, interiorPlanId, doorOpeningEdits]);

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
    setFurnitureItems([...furnitureItems, item]);
    setSelectedFurnitureId(item.id);
    setPendingFurnitureKind(null);
    setPendingFurnitureDesignId(null);
  }, [furnitureItems]);

  const moveFurniture = useCallback((
    id: string,
    position: readonly [number, number],
  ) => {
    setFurnitureItems((current) => current.map((item) =>
      item.id === id
        ? { ...item, position: [Math.round(position[0]), Math.round(position[1])] }
        : item,
    ));
  }, []);

  const updateFurniture = useCallback((updated: FurnitureItem) => {
    setFurnitureItems((current) => current.map((item) =>
      item.id === updated.id ? updated : item,
    ));
  }, []);

  const deleteFurniture = useCallback((id: string) => {
    setFurnitureItems((current) => current.filter((item) => item.id !== id));
    setSelectedFurnitureId((selected) => selected === id ? null : selected);
  }, []);

  const duplicateFurniture = useCallback((id: string) => {
    const source = furnitureItems.find((item) => item.id === id);
    if (!source) return;
    const duplicate = {
      ...createFurnitureItem(
        source.kind,
        [source.position[0] + 250, source.position[1] + 250],
        furnitureItems,
      ),
      bounds: { ...source.bounds },
      designId: source.designId,
      elevation: source.elevation,
      rotationDegrees: source.rotationDegrees,
    };
    setFurnitureItems([...furnitureItems, duplicate]);
    setSelectedFurnitureId(duplicate.id);
  }, [furnitureItems]);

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
      <EvidenceWorkspace
        active={workspaceMode === 'evidence'}
        key={workspaceSessionKey}
        initialWorkspace={uploadWorkspace}
        onCandidatePromoted={promoteCandidate}
        onReturnToViewer={() => setWorkspaceMode('viewer')}
        onWorkspaceChange={setUploadWorkspace}
      />
      {workspaceMode === 'viewer' && (
      <main className="app-shell">
      <section
        className="scene-panel"
        aria-label="3D floor plan viewer"
        data-furniture-placing={Boolean(pendingFurnitureKind)}
        data-room-focus-picking={roomFocusPicking}
        data-spawn-selecting={spawnSelectionActive}
      >
        <Canvas
          camera={{ far: 200, fov: 48, near: 0.05, position: [13, 11, 14] }}
          shadows={shadowConfiguration.rendererEnabled}
          dpr={[1, scenePresentation.roomLook?.quality === 'presentation' ? 1.75 : 1.25]}
          gl={{ antialias: true }}
        >
          <Suspense fallback={null}>
            <PlanScene
              roomLook={scenePresentation.roomLook}
              materialLighting={scenePresentation.materialLighting !== false}
              ceilingState={activeCeilingState}
              doorDesignState={activeDoorDesignState}
              doorsOpen={doorsOpen}
              environmentGround={selectedPlan.environmentGround}
              exteriorEdges={selectedPlan.exteriorEdges}
              floorPlan={effectiveFloorPlan}
              floorFinishState={activeFloorFinishState}
              focusedRoomId={focusedRoomId}
              furnitureDraggingId={
                selectedPlanId === 'candidate' ? draggingFurnitureId : null
              }
              furnitureEditable={
                interiorsAvailable &&
                interiorsOpen &&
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
              onFurnitureDragEnd={() => setDraggingFurnitureId(null)}
              onFurnitureDragStart={setDraggingFurnitureId}
              onFurnitureMove={moveFurniture}
              onFurnitureSelect={setSelectedFurnitureId}
              onRoomFocusPick={(roomId) => {
                setFocusedRoomId(roomId);
                setRoomFocusPicking(false);
                setProjectMessage(null);
              }}
              onPlayerPositionChange={setPlayerPosition}
              onPointerLockChange={setIsPointerLocked}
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

      <header className="hud-card">
        <div className="eyebrow">Golden plan integration</div>
        <h1>{selectedPlan.floorPlan.building.name}</h1>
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

        <div className="plan-switch" role="group" aria-label="Floor plan">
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

        <div className="mode-switch" role="group" aria-label="Viewer mode">
          <button
            aria-pressed={mode === 'overview'}
            onClick={selectOverview}
            type="button"
          >
            Overview
          </button>
          <button
            aria-pressed={
              mode === 'firstPerson' || spawnSelectionActive
            }
            disabled={
              selectedPlanId === 'candidate' && !candidatePlan?.firstPersonEnabled
            }
            onClick={requestFirstPerson}
            type="button"
          >
            First person
          </button>
        </div>
        {selectedPlanId === 'candidate' && !candidatePlan?.firstPersonEnabled && (
          <p className="interaction-hint">
            Add and promote at least one reviewed door or pass-through wall
            opening before candidate first-person mode is enabled.
          </p>
        )}

        <button
          className="upload-plan-action"
          onClick={openEvidenceWorkspace}
          type="button"
        >
          Upload Plan
        </button>
        <input
          accept=".json,application/json"
          className="visually-hidden"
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
            onClick={() => {
              if (document.pointerLockElement) document.exitPointerLock();
              setIsPointerLocked(false);
              setInteriorsOpen((open) => !open);
              setPendingFurnitureKind(null);
              setSelectedFurnitureId(null);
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
        {projectMessage && <p className="interaction-hint">{projectMessage}</p>}
        <p className="interaction-hint" role="status">{autosaveMessage}</p>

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
          Shadows: {effectiveShadows ? 'On' : 'Off'}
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
                {sceneHeightError && <small className="scene-height-error">{sceneHeightError}</small>}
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
                      setPendingFurnitureKind(null);
                      setPendingFurnitureDesignId(null);
                      setSelectedFurnitureId(null);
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
            <p>Mouse — Look</p>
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
      </header>

      {interiorsAvailable && interiorsOpen && (
        <InteriorsPanel
          ceilingState={activeCeilingState}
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
            setPendingFurnitureKind(kind);
            setPendingFurnitureDesignId(designId ?? null);
            setSelectedFurnitureId(null);
          }}
          onAddCeilingFeature={(roomId, featureId, dropMm) => {
            setCeilingState((current) => setCeilingFeatureForRoom(current, roomId, featureId, dropMm));
          }}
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
            setPendingFurnitureKind(null);
            setSelectedFurnitureId(null);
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
