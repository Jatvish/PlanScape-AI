import { describe, expect, it } from 'vitest';

import type { PromotionResult } from '../reconstruction/reconstructionTypes';
import { createFurnitureItem } from '../interiors/interiorTypes';
import { EMPTY_WALL_FINISH_STATE, fillWallPartition } from '../interiors/wallFinishTypes';
import {assignFloorFinish,defaultFlooringConfig} from '../interiors/floorFinishTypes';
import {
  createCatalogPlanProject,
  createPlanScapeProject,
  parsePlanScapeProject,
} from './projectFile';

const promotion: PromotionResult = {
  candidate: {
    version: '1.0', units: 'mm',
    building: { name: 'Saved candidate', defaultCeilingHeight: 3000 },
    source: { kind: 'image', scaleStatus: 'estimated', filename: 'plan.jpg' },
    rooms: [{ id: 'room', name: 'Room', polygon: [[0, 0], [1000, 0], [1000, 1000]], floorElevation: 0 }],
    walls: [{ id: 'wall', start: [0, 0], end: [1000, 0], thickness: 150, height: 3000 }],
    doors: [], wallOpenings: [], windows: [], vents: [], diagnostics: [],
  },
  manifest: {
    version: '1.0', candidateId: 'candidate-test', proposalId: 'proposal-test', reviewId: 'review-test',
    promotedAt: '2026-08-10T00:00:00Z', confidence: 0.5, excludedEntityIds: [],
    acceptedAssumptionIds: [], sourceEvidenceFilename: 'plan.jpg',
  },
};

describe('local PlanScape project files', () => {
  it('preserves candidate architecture alongside fully configured room flooring',()=>{
    const flooring=assignFloorFinish({assignments:[]},'room','wood-chevron',{...defaultFlooringConfig('wood-chevron'),rotation:180,units:'ft_in'});
    const furniture=[createFurnitureItem('chair',[250,250],[])];
    const project=createPlanScapeProject(promotion,furniture,undefined,undefined,undefined,flooring);
    const parsed=parsePlanScapeProject(JSON.parse(JSON.stringify(project)));
    expect(parsed.floorFinishes).toEqual(flooring);expect(parsed.interiors).toEqual(furniture);
    expect('promotion' in parsed&&parsed.promotion).toEqual(promotion);
  });
  it('round-trips a promoted candidate through a versioned envelope', () => {
    const furniture = [createFurnitureItem('sofa', [2500, 1800], [])];
    const wallFinishes = fillWallPartition(
      EMPTY_WALL_FINISH_STATE,
      promotion.candidate.walls[0],
      'left',
      100,
      100,
      'warm_ivory_paint',
    );
    const project = createPlanScapeProject(
      promotion,
      furniture,
      '2026-08-10T00:00:00Z',
      wallFinishes,
      { wallAndCeilingHeightMm: 3657.6 },
    );
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  });

  it('opens pre-interior project files with an empty interior layer', () => {
    const project = createPlanScapeProject(
      promotion,
      [],
      '2026-08-10T00:00:00Z',
    );
    const legacyProject = {
      format: project.format,
      promotion: project.promotion,
      savedAt: project.savedAt,
      version: project.version,
    };
    expect(parsePlanScapeProject(legacyProject).interiors).toEqual([]);
    expect(parsePlanScapeProject(legacyProject).wallFinishes).toEqual(EMPTY_WALL_FINISH_STATE);
    expect(parsePlanScapeProject(legacyProject).scenePresentation.wallAndCeilingHeightMm).toBeNull();
  });

  it('round-trips a Golden interior project without copying its frozen fixture', () => {
    const project = createCatalogPlanProject(
      'golden',
      [createFurnitureItem('chair', [1200, 800], [])],
      '2026-08-10T00:00:00Z',
    );
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  });

  it('rejects an unsupported envelope before it reaches the viewer', () => {
    expect(() => parsePlanScapeProject({ format: 'Other', version: '1.0' })).toThrow(/supported PlanScape project/);
  });
});
