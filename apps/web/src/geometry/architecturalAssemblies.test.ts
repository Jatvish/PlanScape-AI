import { describe, expect, it } from 'vitest';

import { goldenApartment } from '../fixtures/goldenApartment';
import { segmentFloorPlanWalls } from './wallSegmentation';
import {
  createArchitecturalAssemblyLayout,
  PHASE_3B_DOOR_OPEN_ANGLE_DEGREES,
  PHASE_3B_VENT_SLAT_COUNT,
} from './architecturalAssemblies';

const structuralLayout = segmentFloorPlanWalls(goldenApartment);

describe('Phase 3B architectural assembly descriptors', () => {
  it('creates deterministic, unique, finite, positive visual boxes', () => {
    const first = createArchitecturalAssemblyLayout(structuralLayout.openings);
    const second = createArchitecturalAssemblyLayout(structuralLayout.openings);
    expect(first).toEqual(second);
    expect(new Set(first.boxes.map((box) => box.id)).size).toBe(first.boxes.length);
    for (const box of first.boxes) {
      expect(box.dimensions.every((value) => Number.isFinite(value) && value > 0)).toBe(true);
      expect(box.position.every(Number.isFinite)).toBe(true);
      expect(Number.isFinite(box.rotationY)).toBe(true);
    }
  });

  it('gives every accepted Golden window an in-aperture frame and glazing pane', () => {
    const layout = createArchitecturalAssemblyLayout(structuralLayout.openings);
    for (const window of structuralLayout.openings.filter((opening) => opening.kind === 'window')) {
      const boxes = layout.boxes.filter((box) => box.sourceOpeningId === window.openingId);
      expect(boxes.filter((box) => box.assemblyKind === 'windowFrame').length).toBeGreaterThanOrEqual(4);
      expect(boxes.filter((box) => box.assemblyKind === 'windowGlazing')).toHaveLength(1);
      expect(boxes.every((box) => box.dimensions[0] <= window.dimensions[0])).toBe(true);
      expect(boxes.every((box) => box.dimensions[1] <= window.dimensions[1])).toBe(true);
    }
  });

  it('gives every accepted vent a four-part frame and deterministic slats', () => {
    const layout = createArchitecturalAssemblyLayout(structuralLayout.openings);
    for (const vent of structuralLayout.openings.filter((opening) => opening.kind === 'vent')) {
      const boxes = layout.boxes.filter((box) => box.sourceOpeningId === vent.openingId);
      expect(boxes.filter((box) => box.assemblyKind === 'ventFrame')).toHaveLength(4);
      expect(boxes.filter((box) => box.assemblyKind === 'ventSlat')).toHaveLength(PHASE_3B_VENT_SLAT_COUNT);
      expect(boxes.every((box) => box.dimensions[0] <= vent.dimensions[0])).toBe(true);
      expect(boxes.every((box) => box.dimensions[1] <= vent.dimensions[1])).toBe(true);
    }
  });

  it('creates one partially open, non-structural leaf for every hinged door', () => {
    const layout = createArchitecturalAssemblyLayout(structuralLayout.openings);
    const hinged = structuralLayout.openings.filter(
      (opening) => opening.kind === 'door' && !opening.code?.startsWith('SLD') && opening.code !== 'OPEN',
    );
    expect(PHASE_3B_DOOR_OPEN_ANGLE_DEGREES).toBe(85);
    expect(layout.boxes.filter((box) => box.assemblyKind === 'doorLeaf')).toHaveLength(hinged.length);
    for (const opening of hinged) {
      const leaves = layout.boxes.filter(
          (box) => box.sourceOpeningId === opening.openingId && box.assemblyKind === 'doorLeaf',
        );
      expect(leaves).toHaveLength(1);
      expect(leaves[0].dimensions[0]).toBeLessThan(opening.dimensions[0]);
      expect(leaves[0].dimensions[1]).toBeLessThan(opening.dimensions[1]);
    }
  });

  it('closes hinged and sliding door visuals without changing structural openings', () => {
    const openLayout = createArchitecturalAssemblyLayout(structuralLayout.openings);
    const closedLayout = createArchitecturalAssemblyLayout(structuralLayout.openings, { doorsOpen: false });
    const hinged = structuralLayout.openings.find(
      (opening) => opening.kind === 'door' && !opening.code?.startsWith('SLD') && opening.code !== 'OPEN',
    );
    expect(hinged).toBeDefined();
    const openLeaf = openLayout.boxes.find(
      (box) => box.sourceOpeningId === hinged!.openingId && box.assemblyKind === 'doorLeaf',
    );
    const closedLeaf = closedLayout.boxes.find(
      (box) => box.sourceOpeningId === hinged!.openingId && box.assemblyKind === 'doorLeaf',
    );
    expect(openLeaf).toBeDefined();
    expect(closedLeaf).toBeDefined();
    expect(openLeaf!.rotationY).not.toBeCloseTo(hinged!.rotationY);
    expect(closedLeaf!.rotationY).toBeCloseTo(hinged!.rotationY);
    expect(closedLeaf!.position[0]).toBeCloseTo(hinged!.position[0]);
    expect(closedLeaf!.position[2]).toBeCloseTo(hinged!.position[2]);
    expect(closedLayout.slidingClearIntervals).toEqual([]);
    expect(structuralLayout.openings).toEqual(segmentFloorPlanWalls(goldenApartment).openings);
  });

  it('leaves a positive clear interval in every static SLD assembly', () => {
    const layout = createArchitecturalAssemblyLayout(structuralLayout.openings);
    const sliding = structuralLayout.openings.filter(
      (opening) => opening.kind === 'door' && opening.code?.startsWith('SLD'),
    );
    expect(layout.slidingClearIntervals).toHaveLength(sliding.length);
    for (const opening of sliding) {
      const clearInterval = layout.slidingClearIntervals.find(
        (candidate) => candidate.openingId === opening.openingId,
      );
      expect(clearInterval).toBeDefined();
      expect(clearInterval!.endLocalX - clearInterval!.startLocalX).toBeGreaterThan(0.45);
      expect(
        layout.boxes.filter(
          (box) => box.sourceOpeningId === opening.openingId && box.assemblyKind === 'slidingPanel',
        ),
      ).toHaveLength(2);
    }
  });

  it('does not mutate or redefine structural openings or wall solids', () => {
    const before = segmentFloorPlanWalls(goldenApartment);
    createArchitecturalAssemblyLayout(before.openings);
    expect(segmentFloorPlanWalls(goldenApartment)).toEqual(before);
    expect(goldenApartment.doors).toHaveLength(25);
    expect(goldenApartment.windows).toHaveLength(8);
    expect(goldenApartment.vents).toHaveLength(5);
  });

  it('does not place a door or another assembly inside a pass-through wall opening', () => {
    const layout = segmentFloorPlanWalls({
      ...goldenApartment,
      wallOpenings: [
        {
          id: 'reviewed-pass-through',
          wallId: goldenApartment.walls[0].id,
          offset: 500,
          width: 900,
          height: 2100,
          sillHeight: 0,
        },
      ],
    });

    expect(
      createArchitecturalAssemblyLayout(layout.openings).boxes.filter(
        (box) => box.sourceOpeningId === 'reviewed-pass-through',
      ),
    ).toEqual([]);
  });
});
