import { describe, expect, it } from 'vitest';

import { createArchitecturalAssemblyLayout } from '../geometry/architecturalAssemblies';
import { createEnvironmentGroundDescriptor } from '../geometry/environmentGround';
import { createExteriorSafetyDescriptors } from '../geometry/exteriorSafety';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { createGoldenPlanTopologyReport } from '../validation/goldenPlanValidation';
import {
  goldenApartment,
  goldenApartmentEvidence,
} from './goldenApartment';
import { goldenExteriorEdgeInventory } from './goldenExteriorEdges';
import { goldenOpeningInventory } from './goldenTopology';
import { goldenTraversalSupports } from './goldenTraversalSupports';

describe('frozen Golden architectural baseline', () => {
  it('retains the accepted normalized and topology counts', () => {
    expect({
      rooms: goldenApartment.rooms.length,
      walls: goldenApartment.walls.length,
      doors: goldenApartment.doors.length,
      windows: goldenApartment.windows.length,
      vents: goldenApartment.vents.length,
      structuralOpenings:
        goldenApartment.doors.length +
        goldenApartment.windows.length +
        goldenApartment.vents.length,
      wallFreeOpenBoundaries: goldenOpeningInventory.filter(
        ({ representation }) => representation === 'OPEN_BOUNDARY',
      ).length,
      traversalSupports: goldenTraversalSupports.length,
    }).toEqual({
      rooms: 27,
      walls: 54,
      doors: 25,
      windows: 8,
      vents: 5,
      structuralOpenings: 38,
      wallFreeOpenBoundaries: 1,
      traversalSupports: 7,
    });
  });

  it('retains accepted assembly and exterior-safety output', () => {
    const segmented = segmentFloorPlanWalls(goldenApartment);
    const assemblies = createArchitecturalAssemblyLayout(segmented.openings);
    const assemblyKindCounts: Record<string, number> = {};
    for (const box of assemblies.boxes) {
      assemblyKindCounts[box.assemblyKind] =
        (assemblyKindCounts[box.assemblyKind] ?? 0) + 1;
    }
    const safety = createExteriorSafetyDescriptors(
      goldenApartment,
      goldenExteriorEdgeInventory,
    );

    // New decorative jambs do not change any accepted legacy assembly count.
    expect(assemblies.boxes.filter(box => box.assemblyKind !== 'doorFrame')).toHaveLength(119);
    expect(assemblies.boxes.filter(box => box.assemblyKind === 'doorFrame')).toHaveLength(48);
    expect(assemblyKindCounts).toEqual({
      doorFrame: 48,
      doorLeaf: 16,
      slidingFrame: 12,
      slidingPanel: 6,
      ventFrame: 20,
      ventSlat: 20,
      windowFrame: 37,
      windowGlazing: 8,
    });
    expect(safety).toHaveLength(4);
    expect(safety.flatMap(({ visualBoxes }) => visualBoxes)).toHaveLength(28);
  });

  it('retains environment bounds and validation confidence totals', () => {
    const environment = createEnvironmentGroundDescriptor(goldenApartment);
    const report = createGoldenPlanTopologyReport(
      goldenApartment,
      goldenApartmentEvidence,
    );

    expect(environment).toMatchObject({
      elevationMm: -5,
      marginMm: 10000,
      thicknessMm: 100,
      architecturalBounds: {
        minX: -1805,
        maxX: 13875,
        minY: -125,
        maxY: 18735,
      },
      bounds: {
        minX: -11805,
        maxX: 23875,
        minY: -10125,
        maxY: 28735,
      },
    });
    expect(report).toEqual({
      rooms: 27,
      walls: 54,
      doors: 25,
      windows: 8,
      vents: 5,
      implementedOpenings: 26,
      implementedWindows: 8,
      implementedVents: 5,
      ambiguousOpenings: 1,
      unsupportedOpenings: 0,
      unreachableSpaces: 3,
      exactEvidenceEntries: 39,
      derivedEvidenceEntries: 20,
      estimatedEvidenceEntries: 189,
      estimatedFloorSupportEvidenceEntries: 2,
    });
  });
});
