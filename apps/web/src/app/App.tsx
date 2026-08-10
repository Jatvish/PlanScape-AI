import { Canvas } from '@react-three/fiber';
import { Suspense, useCallback, useMemo, useRef, useState } from 'react';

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
  createPlanScapeProject,
  parsePlanScapeProject,
  projectFilename,
} from './projectFile';
import { InteriorsPanel } from '../interiors/InteriorsPanel';
import {
  createFurnitureItem,
  type FurnitureItem,
  type FurnitureKind,
} from '../interiors/interiorTypes';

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
  const [furnitureItems, setFurnitureItems] = useState<readonly FurnitureItem[]>([]);
  const [interiorsOpen, setInteriorsOpen] = useState(false);
  const [pendingFurnitureKind, setPendingFurnitureKind] =
    useState<FurnitureKind | null>(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
  const [draggingFurnitureId, setDraggingFurnitureId] = useState<string | null>(null);
  const shadowConfiguration = getShadowConfiguration(shadowsEnabled);
  const candidatePlan = useMemo(
    () => promotedCandidate ? createCandidatePlanEntry(promotedCandidate) : null,
    [promotedCandidate],
  );
  const selectedPlan = selectedPlanId === 'candidate'
    ? candidatePlan ?? PLAN_CATALOG[DEFAULT_PLAN_ID]
    : PLAN_CATALOG[selectedPlanId];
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
    setInteriorsOpen(false);
    setPendingFurnitureKind(null);
    setSelectedFurnitureId(null);
    setDraggingFurnitureId(null);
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
  }, []);

  const promoteCandidate = useCallback((promotion: PromotionResult) => {
    setPromotedCandidate(promotion);
    setFurnitureItems([]);
    setInteriorsOpen(false);
    setPendingFurnitureKind(null);
    setSelectedFurnitureId(null);
    setDraggingFurnitureId(null);
  }, []);

  const saveProject = useCallback(() => {
    if (!promotedCandidate) return;
    const project = createPlanScapeProject(promotedCandidate, furnitureItems);
    downloadText({
      content: `${JSON.stringify(project, null, 2)}\n`,
      filename: projectFilename(promotedCandidate),
      mediaType: 'application/json',
    });
    setProjectMessage('Project downloaded. Keep this file to reopen the candidate later.');
  }, [furnitureItems, promotedCandidate]);

  const loadProject = useCallback(async (file: File | null) => {
    if (!file) return;
    try {
      const project = parsePlanScapeProject(JSON.parse(await file.text()) as unknown);
      setPromotedCandidate(project.promotion);
      setFurnitureItems(project.interiors);
      setSelectedPlanId('candidate');
      setWorkspaceMode('viewer');
      setGoldenViewer(resetGoldenViewerState());
      setInteriorsOpen(false);
      setPendingFurnitureKind(null);
      setSelectedFurnitureId(null);
      setDraggingFurnitureId(null);
      setProjectMessage(`Loaded ${project.promotion.candidate.building.name}.`);
    } catch (caught) {
      setProjectMessage(caught instanceof Error ? caught.message : 'Could not load this project file.');
    } finally {
      if (projectFileInput.current) projectFileInput.current.value = '';
    }
  }, []);

  const addFurniture = useCallback((
    kind: FurnitureKind,
    position: readonly [number, number],
  ) => {
    const item = createFurnitureItem(
      kind,
      [Math.round(position[0]), Math.round(position[1])],
      furnitureItems,
    );
    setFurnitureItems([...furnitureItems, item]);
    setSelectedFurnitureId(item.id);
    setPendingFurnitureKind(null);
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
      rotationDegrees: source.rotationDegrees,
    };
    setFurnitureItems([...furnitureItems, duplicate]);
    setSelectedFurnitureId(duplicate.id);
  }, [furnitureItems]);

  return (
    <>
      <EvidenceWorkspace
        active={workspaceMode === 'evidence'}
        onCandidatePromoted={promoteCandidate}
        onReturnToViewer={() => setWorkspaceMode('viewer')}
      />
      {workspaceMode === 'viewer' && (
      <main className="app-shell">
      <section
        className="scene-panel"
        aria-label="3D floor plan viewer"
        data-furniture-placing={Boolean(pendingFurnitureKind)}
        data-spawn-selecting={spawnSelectionActive}
      >
        <Canvas
          camera={{ far: 200, fov: 48, near: 0.05, position: [13, 11, 14] }}
          shadows={shadowConfiguration.rendererEnabled}
          dpr={[1, 2]}
          gl={{ antialias: true }}
        >
          <Suspense fallback={null}>
            <PlanScene
              environmentGround={selectedPlan.environmentGround}
              exteriorEdges={selectedPlan.exteriorEdges}
              floorPlan={selectedPlan.floorPlan}
              furnitureDraggingId={
                selectedPlanId === 'candidate' ? draggingFurnitureId : null
              }
              furnitureEditable={
                selectedPlanId === 'candidate' && interiorsOpen && !spawnSelectionActive
              }
              furnitureItems={
                selectedPlanId === 'candidate' ? furnitureItems : []
              }
              furniturePendingKind={
                selectedPlanId === 'candidate' ? pendingFurnitureKind : null
              }
              furnitureSelectedId={
                selectedPlanId === 'candidate' ? selectedFurnitureId : null
              }
              isPointerLocked={isPointerLocked}
              key={selectedPlan.id}
              mode={mode}
              onFurnitureAdd={addFurniture}
              onFurnitureDragEnd={() => setDraggingFurnitureId(null)}
              onFurnitureDragStart={setDraggingFurnitureId}
              onFurnitureMove={moveFurniture}
              onFurnitureSelect={setSelectedFurnitureId}
              onPlayerPositionChange={setPlayerPosition}
              onPointerLockChange={setIsPointerLocked}
              onSpatialSpawnPick={pickSpatialSpawn}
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
              shadowsEnabled={shadowsEnabled}
              spawnSelectionActive={spawnSelectionActive}
              traversalSupports={selectedPlan.traversalSupports}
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
        {promotedCandidate && (
          <button className="project-file-action" onClick={saveProject} type="button">
            Save project
          </button>
        )}
        {selectedPlanId === 'candidate' && mode === 'overview' && (
          <button
            aria-pressed={interiorsOpen}
            className="interiors-toggle"
            onClick={() => {
              setGoldenViewer(returnGoldenOverview());
              setInteriorsOpen((open) => !open);
              setPendingFurnitureKind(null);
              setSelectedFurnitureId(null);
              setDraggingFurnitureId(null);
            }}
            type="button"
          >
            {interiorsOpen ? 'Close interiors' : `Edit interiors (${furnitureItems.length})`}
          </button>
        )}
        {projectMessage && <p className="interaction-hint">{projectMessage}</p>}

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
          aria-pressed={shadowsEnabled}
          className="shadow-toggle"
          onClick={() => setShadowsEnabled((enabled) => !enabled)}
          type="button"
        >
          Shadows: {shadowsEnabled ? 'On' : 'Off'}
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
            {playerPosition && (
              <output className="player-position" data-testid="player-position">
                X {playerPosition.x.toFixed(2)} · Y {playerPosition.y.toFixed(2)} · Z{' '}
                {playerPosition.z.toFixed(2)} m
              </output>
            )}
          </div>
        )}
      </header>

      {selectedPlanId === 'candidate' && mode === 'overview' && interiorsOpen && (
        <InteriorsPanel
          items={furnitureItems}
          onAddKind={(kind) => {
            setPendingFurnitureKind(kind);
            setSelectedFurnitureId(null);
          }}
          onClose={() => {
            setInteriorsOpen(false);
            setPendingFurnitureKind(null);
            setSelectedFurnitureId(null);
            setDraggingFurnitureId(null);
          }}
          onDelete={deleteFurniture}
          onDuplicate={duplicateFurniture}
          onUpdate={updateFurniture}
          pendingKind={pendingFurnitureKind}
          selectedId={selectedFurnitureId}
        />
      )}

      {mode === 'overview' ? (
        <aside className="axis-key" aria-label="Coordinate mapping">
          <span><b>X</b> plan x</span>
          <span><b>Y</b> elevation</span>
          <span><b>Z</b> plan y</span>
        </aside>
      ) : (
        <div className="crosshair" aria-hidden="true" />
      )}
      </main>
      )}
    </>
  );
}
