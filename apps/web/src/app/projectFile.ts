import {
  parsePromotionResult,
  type PromotionResult,
} from '../reconstruction/reconstructionTypes';
import {
  parseFurnitureItems,
  type FurnitureItem,
} from '../interiors/interiorTypes';
import {
  EMPTY_WALL_FINISH_STATE,
  parseWallFinishState,
  type WallFinishState,
} from '../interiors/wallFinishTypes';
import {
  DEFAULT_SCENE_PRESENTATION,
  parseScenePresentationSettings,
  type ScenePresentationSettings,
} from '../scene/scenePresentation';
import { EMPTY_FLOOR_FINISH_STATE, parseFloorFinishState, type FloorFinishState } from '../interiors/floorFinishTypes';
import { EMPTY_CEILING_STATE, validateCeilingState, type CeilingState } from '../interiors/ceilingTypes';
import { EMPTY_DOOR_DESIGN_STATE, type DoorDesignState } from '../interiors/doorDesignTypes';
import { parseUploadWorkspaceState, type UploadWorkspaceState } from './uploadWorkspace';
import { EMPTY_DOOR_OPENING_EDITS, applyDoorOpeningEdits, parseDoorOpeningEdits, type DoorOpeningEditState } from '../interiors/doorOpeningEdits';
import { applyScenePresentationSettings } from '../scene/scenePresentation';
import { goldenApartment } from '../fixtures/goldenApartment';

export const PLANSCAPE_PROJECT_FORMAT = 'PlanScapeProject';
export const PLANSCAPE_PROJECT_VERSION = '1.0';
export type SavedCatalogPlanId = 'golden';

interface PlanScapeProjectBase {
  readonly format: typeof PLANSCAPE_PROJECT_FORMAT;
  readonly interiors: readonly FurnitureItem[];
  readonly savedAt: string;
  readonly scenePresentation: ScenePresentationSettings;
  readonly version: typeof PLANSCAPE_PROJECT_VERSION;
  readonly wallFinishes: WallFinishState;
  readonly floorFinishes: FloorFinishState;
  readonly ceilings: CeilingState;
  readonly doorDesigns: DoorDesignState;
  readonly doorOpeningEdits: DoorOpeningEditState;
  readonly uploadWorkspace: UploadWorkspaceState | null;
}

export interface PromotedCandidateProject extends PlanScapeProjectBase {
  readonly promotion: PromotionResult;
}

export interface CatalogPlanProject extends PlanScapeProjectBase {
  readonly catalogPlanId: SavedCatalogPlanId;
}

export type PlanScapeProject = PromotedCandidateProject | CatalogPlanProject;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function createPlanScapeProject(
  promotion: PromotionResult,
  interiors: readonly FurnitureItem[] = [],
  savedAt = new Date().toISOString(),
  wallFinishes: WallFinishState = EMPTY_WALL_FINISH_STATE,
  scenePresentation: ScenePresentationSettings = DEFAULT_SCENE_PRESENTATION,
  floorFinishes: FloorFinishState = EMPTY_FLOOR_FINISH_STATE,
  ceilings: CeilingState = EMPTY_CEILING_STATE,
  doorDesigns: DoorDesignState = EMPTY_DOOR_DESIGN_STATE,
  uploadWorkspace: UploadWorkspaceState | null = null,
  doorOpeningEdits: DoorOpeningEditState = EMPTY_DOOR_OPENING_EDITS,
): PromotedCandidateProject {
  return {
    format: PLANSCAPE_PROJECT_FORMAT,
    version: PLANSCAPE_PROJECT_VERSION,
    savedAt,
    promotion,
    interiors: parseFurnitureItems(interiors),
    wallFinishes: parseWallFinishState(wallFinishes),
    floorFinishes: parseFloorFinishState(floorFinishes),
    ceilings,
    doorDesigns,
    doorOpeningEdits: parseDoorOpeningEdits(doorOpeningEdits),
    uploadWorkspace,
    scenePresentation: parseScenePresentationSettings(scenePresentation),
  };
}

export function createCatalogPlanProject(
  catalogPlanId: SavedCatalogPlanId,
  interiors: readonly FurnitureItem[] = [],
  savedAt = new Date().toISOString(),
  wallFinishes: WallFinishState = EMPTY_WALL_FINISH_STATE,
  scenePresentation: ScenePresentationSettings = DEFAULT_SCENE_PRESENTATION,
  floorFinishes: FloorFinishState = EMPTY_FLOOR_FINISH_STATE,
  ceilings: CeilingState = EMPTY_CEILING_STATE,
  doorDesigns: DoorDesignState = EMPTY_DOOR_DESIGN_STATE,
  uploadWorkspace: UploadWorkspaceState | null = null,
  doorOpeningEdits: DoorOpeningEditState = EMPTY_DOOR_OPENING_EDITS,
): CatalogPlanProject {
  return {
    format: PLANSCAPE_PROJECT_FORMAT,
    version: PLANSCAPE_PROJECT_VERSION,
    savedAt,
    catalogPlanId,
    interiors: parseFurnitureItems(interiors),
    wallFinishes: parseWallFinishState(wallFinishes),
    floorFinishes: parseFloorFinishState(floorFinishes),
    ceilings,
    doorDesigns,
    doorOpeningEdits: parseDoorOpeningEdits(doorOpeningEdits),
    uploadWorkspace,
    scenePresentation: parseScenePresentationSettings(scenePresentation),
  };
}

export function parsePlanScapeProject(value: unknown): PlanScapeProject {
  if (
    !isRecord(value) ||
    value.format !== PLANSCAPE_PROJECT_FORMAT ||
    value.version !== PLANSCAPE_PROJECT_VERSION ||
    typeof value.savedAt !== 'string'
  ) {
    throw new TypeError('This is not a supported PlanScape project file.');
  }
  const shared = {
    format: PLANSCAPE_PROJECT_FORMAT,
    version: PLANSCAPE_PROJECT_VERSION,
    savedAt: value.savedAt,
    interiors: parseFurnitureItems(value.interiors ?? []),
    wallFinishes: parseWallFinishState(value.wallFinishes),
    floorFinishes: parseFloorFinishState(value.floorFinishes),
    ceilings: (value.ceilings ?? EMPTY_CEILING_STATE) as CeilingState,
    doorDesigns: (value.doorDesigns ?? EMPTY_DOOR_DESIGN_STATE) as DoorDesignState,
    doorOpeningEdits: parseDoorOpeningEdits(value.doorOpeningEdits),
    uploadWorkspace: parseUploadWorkspaceState(value.uploadWorkspace),
    scenePresentation: parseScenePresentationSettings(value.scenePresentation),
  } as const;
  if (value.catalogPlanId === 'golden') {
    applyDoorOpeningEdits(applyScenePresentationSettings(goldenApartment, shared.scenePresentation), shared.doorOpeningEdits);
    return { ...shared, ceilings: validateCeilingState(shared.ceilings, goldenApartment.rooms), catalogPlanId: 'golden' };
  }
  if (!isRecord(value.promotion)) {
    throw new TypeError('This is not a supported PlanScape project file.');
  }
  const promotion = parsePromotionResult(value.promotion);
  applyDoorOpeningEdits(applyScenePresentationSettings(promotion.candidate, shared.scenePresentation), shared.doorOpeningEdits);
  return {
    ...shared,
    ceilings: validateCeilingState(shared.ceilings, promotion.candidate.rooms),
    promotion,
  };
}

export function projectFilename(promotion: PromotionResult): string {
  return `${promotion.manifest.candidateId}.planscape.json`;
}

export function catalogProjectFilename(catalogPlanId: SavedCatalogPlanId): string {
  return `${catalogPlanId}-interior-project.planscape.json`;
}
