import { describe, expect, it } from 'vitest';

import { sampleApartment } from '../fixtures/sampleApartment';
import {
  CANDIDATE_FLOOR_SEAM_OFFSET_MM,
  CANDIDATE_FLOOR_SEAM_OVERHANG_MM,
  createCandidateFloorSupports,
  createCandidateInteriorFloorInfill,
  createCandidateWallFloorSeamSupports,
} from './candidateFloorInfill';

describe('candidate interior floor infill', () => {
  it('fills interior wall-to-room gaps without extending past exterior wall faces', () => {
    const wall = sampleApartment.walls[0];
    const plan = {...sampleApartment, rooms:[{...sampleApartment.rooms[0],polygon:[[100,100],[2900,100],[2900,2900],[100,2900]] as const}],
      walls:[
        {...wall,id:'north',start:[0,0] as const,end:[3000,0] as const,thickness:150},
        {...wall,id:'east',start:[3000,0] as const,end:[3000,3000] as const,thickness:150},
        {...wall,id:'south',start:[3000,3000] as const,end:[0,3000] as const,thickness:150},
        {...wall,id:'west',start:[0,3000] as const,end:[0,0] as const,thickness:150},
      ]};
    const supports=createCandidateFloorSupports(plan);
    for(const support of supports)for(const [x,y] of support.polygon){expect(x).toBeGreaterThanOrEqual(-75);expect(y).toBeGreaterThanOrEqual(-75);expect(x).toBeLessThanOrEqual(3075);expect(y).toBeLessThanOrEqual(3075);}
    expect(createCandidateInteriorFloorInfill(plan).some(s=>s.polygon.some(([x])=>x===75))).toBe(true);
    expect(createCandidateWallFloorSeamSupports(plan)[0].polygon).toEqual([[0,75],[3000,75],[3000,-75],[0,-75]]);
  });

  it('does not create axis-aligned infill across an angled room edge', () => {
    const plan={...sampleApartment,walls:[],rooms:[{...sampleApartment.rooms[0],polygon:[[0,0],[3000,0],[2000,3000],[0,3000]] as const}]};
    expect(createCandidateInteriorFloorInfill(plan)).toEqual([]);
  });

  it('fills a deterministic enclosed floor cell without creating a room', () => {
    const floorPlan = {
      ...sampleApartment,
      walls: [],
      rooms: [
        { ...sampleApartment.rooms[0], id: 'top', polygon: [[0, 0], [3000, 0], [3000, 1000], [0, 1000]] as const },
        { ...sampleApartment.rooms[0], id: 'bottom', polygon: [[0, 2000], [3000, 2000], [3000, 3000], [0, 3000]] as const },
        { ...sampleApartment.rooms[0], id: 'left', polygon: [[0, 1000], [1000, 1000], [1000, 2000], [0, 2000]] as const },
        { ...sampleApartment.rooms[0], id: 'right', polygon: [[2000, 1000], [3000, 1000], [3000, 2000], [2000, 2000]] as const },
      ],
    };

    const supports = createCandidateInteriorFloorInfill(floorPlan);

    expect(supports).toHaveLength(1);
    expect(supports[0]).toMatchObject({
      id: 'candidate_interior_floor_infill_001',
      kind: 'interstitial-floor-support',
      spawnAllowed: false,
      polygon: [[1000, 1000], [2000, 1000], [2000, 2000], [1000, 2000]],
    });
    expect(createCandidateInteriorFloorInfill(floorPlan)).toEqual(supports);
  });

  it('does not fill an empty cell connected to the exterior', () => {
    const floorPlan = {
      ...sampleApartment,
      walls: [],
      rooms: [
        { ...sampleApartment.rooms[0], id: 'top', polygon: [[0, 0], [3000, 0], [3000, 1000], [0, 1000]] as const },
        { ...sampleApartment.rooms[0], id: 'left', polygon: [[0, 1000], [1000, 1000], [1000, 3000], [0, 3000]] as const },
      ],
    };

    expect(createCandidateInteriorFloorInfill(floorPlan)).toEqual([]);
  });

  it('covers every reviewed wall seam, including a pass-through wall opening', () => {
    const floorPlan = {
      ...sampleApartment,
      wallOpenings: [
        {
          id: 'pass-through',
          wallId: sampleApartment.walls[0].id,
          offset: 1000,
          width: 900,
          height: 2100,
          sillHeight: 0,
        },
      ],
    };

    const seams = createCandidateWallFloorSeamSupports(floorPlan);
    expect(seams).toHaveLength(floorPlan.walls.length);
    expect(seams[0]).toMatchObject({
      kind: 'floor-wall-seam-connector',
      floorElevation: CANDIDATE_FLOOR_SEAM_OFFSET_MM,
      spawnAllowed: false,
    });
    const firstWall = floorPlan.walls[0];
    const seamWidth = Math.hypot(
      seams[0].polygon[0][0] - seams[0].polygon[3][0],
      seams[0].polygon[0][1] - seams[0].polygon[3][1],
    );
    expect(seamWidth).toBeCloseTo(firstWall.thickness + 2 * CANDIDATE_FLOOR_SEAM_OVERHANG_MM);
    expect(createCandidateFloorSupports(floorPlan)).toContainEqual(seams[0]);
  });
});
