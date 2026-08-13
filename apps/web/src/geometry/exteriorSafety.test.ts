import { describe, expect, it } from 'vitest';

import {
  GOLDEN_EXPOSED_EDGE_CURB_HEIGHT_MM,
  goldenApartment,
} from '../fixtures/goldenApartment';
import { goldenExteriorEdgeInventory } from '../fixtures/goldenExteriorEdges';
import { createEnvironmentGroundDescriptor } from './environmentGround';
import {
  createExteriorSafetyDescriptors,
  PHASE_3B_SAFETY_HEIGHT_MM,
} from './exteriorSafety';
import { segmentFloorPlanWalls } from './wallSegmentation';

describe('Golden exposed-edge safety descriptors', () => {
  it('classifies all sixteen perimeter edges explicitly and deterministically', () => {
    expect(goldenExteriorEdgeInventory).toHaveLength(16);
    expect(new Set(goldenExteriorEdgeInventory.map((edge) => edge.id)).size).toBe(16);
    expect(goldenExteriorEdgeInventory).toEqual([...goldenExteriorEdgeInventory]);
    expect(
      new Set(goldenExteriorEdgeInventory.map((edge) => edge.spaceId)),
    ).toEqual(
      new Set(['room_balcony_west', 'room_balcony_master', 'room_master_sitout', 'room_utility']),
    );
  });

  it('references canonical walls and keeps access edges out of exposed safety', () => {
    for (const edge of goldenExteriorEdgeInventory) {
      expect(goldenApartment.walls.some((wall) => wall.id === edge.canonicalWallId)).toBe(true);
      if (edge.classification === 'ACCESS_OPENING') {
        expect(edge.accessOpeningId).not.toBeNull();
        expect(goldenApartment.doors.some((door) => door.id === edge.accessOpeningId)).toBe(true);
      } else {
        expect(edge.accessOpeningId).toBeNull();
      }
    }
  });

  it('includes only four true exposed edges backed by 150 mm curbs', () => {
    const exposed = goldenExteriorEdgeInventory.filter((edge) => edge.classification === 'EXPOSED_EDGE');
    expect(exposed.map((edge) => edge.id)).toEqual([
      'west:left',
      'master:bottom',
      'sitout:bottom',
      'utility:bottom',
    ]);
    for (const edge of exposed) {
      const wall = goldenApartment.walls.find((candidate) => candidate.id === edge.canonicalWallId);
      expect(wall?.height).toBe(GOLDEN_EXPOSED_EDGE_CURB_HEIGHT_MM);
    }
  });

  it('derives matching visible rails and one fixed-boundary transform per exposed edge', () => {
    const descriptors = createExteriorSafetyDescriptors(goldenApartment, goldenExteriorEdgeInventory);
    expect(descriptors).toHaveLength(4);
    expect(descriptors).toEqual(
      createExteriorSafetyDescriptors(goldenApartment, goldenExteriorEdgeInventory),
    );
    for (const descriptor of descriptors) {
      expect(descriptor.edge.classification).toBe('EXPOSED_EDGE');
      expect(descriptor.edge.accessOpeningId).toBeNull();
      expect(descriptor.barrier.sourceEdgeId).toBe(descriptor.edge.id);
      expect(descriptor.barrier.dimensions[1]).toBe(PHASE_3B_SAFETY_HEIGHT_MM / 1000);
      expect(descriptor.visualBoxes.length).toBeGreaterThanOrEqual(4);
      expect(descriptor.visualBoxes.every((box) => box.sourceEdgeId === descriptor.edge.id)).toBe(true);
      expect(
        [descriptor.barrier, ...descriptor.visualBoxes].every((box) =>
          box.dimensions.every((value) => Number.isFinite(value) && value > 0),
        ),
      ).toBe(true);
    }
  });

  it('uses reviewed curb and railing heights for a candidate edge while preserving visual/collider parity', () => {
    const wall = goldenApartment.walls.find((candidate) => candidate.id === 'wall_v_n1805_5460_8810');
    expect(wall).toBeDefined();
    const candidatePlan = {
      ...goldenApartment,
      walls: goldenApartment.walls.map((candidate) =>
        candidate.id === wall?.id ? { ...candidate, height: 150 } : candidate,
      ),
    };
    const [descriptor] = createExteriorSafetyDescriptors(candidatePlan, [
      {
        id: 'reviewed-edge-001',
        spaceId: 'reviewed-balcony',
        canonicalWallId: wall!.id,
        classification: 'EXPOSED_EDGE',
        accessOpeningId: null,
        curbHeightMm: 150,
        railingHeightMm: 1100,
      },
    ]);

    expect(descriptor.barrier.dimensions[1]).toBeCloseTo(0.95);
    expect(descriptor.barrier.position[1]).toBeCloseTo(0.625);
    expect(descriptor.visualBoxes.some((box) => box.id.endsWith(':topRail'))).toBe(true);
    expect(descriptor.visualBoxes.every((box) => box.sourceEdgeId === descriptor.barrier.sourceEdgeId)).toBe(true);
  });

  it('preserves canonical counts, segmented openings, and environment bounds', () => {
    expect(goldenApartment.walls).toHaveLength(54);
    expect(segmentFloorPlanWalls(goldenApartment).openings).toHaveLength(38);
    const environment = createEnvironmentGroundDescriptor(goldenApartment);
    expect(environment.bounds.width).toBe(environment.architecturalBounds.width + 20_000);
    expect(environment.bounds.depth).toBe(environment.architecturalBounds.depth + 20_000);
  });
});
