import {
  parsePromotionResult,
  type PromotionResult,
} from '../reconstruction/reconstructionTypes';
import {
  parseFurnitureItems,
  type FurnitureItem,
} from '../interiors/interiorTypes';

export const PLANSCAPE_PROJECT_FORMAT = 'PlanScapeProject';
export const PLANSCAPE_PROJECT_VERSION = '1.0';

export interface PlanScapeProject {
  readonly format: typeof PLANSCAPE_PROJECT_FORMAT;
  readonly interiors: readonly FurnitureItem[];
  readonly promotion: PromotionResult;
  readonly savedAt: string;
  readonly version: typeof PLANSCAPE_PROJECT_VERSION;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function createPlanScapeProject(
  promotion: PromotionResult,
  interiors: readonly FurnitureItem[] = [],
  savedAt = new Date().toISOString(),
): PlanScapeProject {
  return {
    format: PLANSCAPE_PROJECT_FORMAT,
    version: PLANSCAPE_PROJECT_VERSION,
    savedAt,
    promotion,
    interiors: parseFurnitureItems(interiors),
  };
}

export function parsePlanScapeProject(value: unknown): PlanScapeProject {
  if (
    !isRecord(value) ||
    value.format !== PLANSCAPE_PROJECT_FORMAT ||
    value.version !== PLANSCAPE_PROJECT_VERSION ||
    typeof value.savedAt !== 'string' ||
    !isRecord(value.promotion)
  ) {
    throw new TypeError('This is not a supported PlanScape project file.');
  }
  return {
    format: PLANSCAPE_PROJECT_FORMAT,
    version: PLANSCAPE_PROJECT_VERSION,
    savedAt: value.savedAt,
    promotion: parsePromotionResult(value.promotion),
    interiors: parseFurnitureItems(value.interiors ?? []),
  };
}

export function projectFilename(promotion: PromotionResult): string {
  return `${promotion.manifest.candidateId}.planscape.json`;
}
