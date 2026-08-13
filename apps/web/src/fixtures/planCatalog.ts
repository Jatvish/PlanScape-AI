import type { FloorPlan } from '../domain/floorPlan';
import { PLAYER_MINIMUM_SPAWN_CLEARANCE_MM } from '../controls/playerConstants';
import { getFloorPlanBounds, type PlanBounds } from '../geometry/planBounds';
import {
  NO_TRAVERSAL_SUPPORTS,
  type TraversalSupportSurface,
} from '../geometry/traversalSupport';
import {
  resolvePlayerSpawn,
  validatePlayerSpawnCatalog,
  type PlayerSpawnCatalogEntry,
} from '../geometry/playerSpawnCatalog';
import { createGoldenPlanTopologyReport } from '../validation/goldenPlanValidation';
import {
  goldenApartment,
  goldenApartmentEvidence,
  goldenPlayerSpawns,
} from './goldenApartment';
import { sampleApartment, samplePlayerSpawns } from './sampleApartment';
import { goldenTraversalSupports } from './goldenTraversalSupports';
import {
  createEnvironmentGroundDescriptor,
  type EnvironmentGroundDescriptor,
} from '../geometry/environmentGround';
import { goldenExteriorEdgeInventory, NO_EXTERIOR_EDGE_INVENTORY } from './goldenExteriorEdges';
import type { ExteriorEdgeEntry } from '../geometry/exteriorSafety';

export type PlanId = 'golden' | 'sample';

export interface PlanCatalogEntry {
  readonly bounds: PlanBounds;
  readonly confidenceSummary: string;
  readonly floorPlan: FloorPlan;
  readonly environmentGround: EnvironmentGroundDescriptor | null;
  readonly exteriorEdges: readonly ExteriorEdgeEntry[];
  readonly id: PlanId;
  readonly label: string;
  readonly playerSpawns: readonly PlayerSpawnCatalogEntry[];
  readonly traversalSupports: readonly TraversalSupportSurface[];
}

const goldenReport = createGoldenPlanTopologyReport(
  goldenApartment,
  goldenApartmentEvidence,
);

const validatedSampleSpawns = validatePlayerSpawnCatalog(
  sampleApartment,
  samplePlayerSpawns,
  PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
).map(({ entry }) => entry);
const validatedGoldenSpawns = validatePlayerSpawnCatalog(
  goldenApartment,
  goldenPlayerSpawns,
  PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
).map(({ entry }) => entry);

export const PLAN_CATALOG: Readonly<Record<PlanId, PlanCatalogEntry>> = {
  sample: {
    id: 'sample',
    label: 'Sample',
    floorPlan: sampleApartment,
    environmentGround: null,
    exteriorEdges: NO_EXTERIOR_EDGE_INVENTORY,
    playerSpawns: validatedSampleSpawns,
    traversalSupports: NO_TRAVERSAL_SUPPORTS,
    bounds: getFloorPlanBounds(sampleApartment),
    confidenceSummary: 'Confirmed hand-authored deterministic fixture',
  },
  golden: {
    id: 'golden',
    label: 'Golden',
    floorPlan: goldenApartment,
    environmentGround: createEnvironmentGroundDescriptor(goldenApartment),
    exteriorEdges: goldenExteriorEdgeInventory,
    playerSpawns: validatedGoldenSpawns,
    traversalSupports: goldenTraversalSupports,
    bounds: getFloorPlanBounds(goldenApartment),
    confidenceSummary: `${goldenReport.exactEvidenceEntries} exact · ${goldenReport.derivedEvidenceEntries} derived · ${goldenReport.estimatedEvidenceEntries} estimated evidence entries`,
  },
};

export const DEFAULT_PLAN_ID: PlanId = 'golden';

export function resolvePlanSpawn(
  planId: PlanId,
  requestedSpawnId?: string,
): PlayerSpawnCatalogEntry {
  return resolvePlayerSpawn(PLAN_CATALOG[planId].playerSpawns, requestedSpawnId);
}
