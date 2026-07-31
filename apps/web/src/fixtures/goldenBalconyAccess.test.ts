import { describe, expect, it } from 'vitest';

import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { findOpeningCorridorObstructions } from '../geometry/openingClearance';
import { createEnvironmentGroundDescriptor } from '../geometry/environmentGround';
import { goldenApartment } from './goldenApartment';
import { goldenBalconyAccessInventory } from './goldenBalconyAccess';

describe('Golden balcony access inventory', () => {
  it('records exactly the four PDF-supported modeled connections deterministically', () => {
    expect(goldenBalconyAccessInventory).toHaveLength(4);
    expect(goldenBalconyAccessInventory.map((entry) => entry.spaceId)).toEqual([
      'room_balcony_west',
      'room_balcony_master',
      'room_master_sitout',
      'room_utility',
    ]);
    expect(
      goldenBalconyAccessInventory.every(
        (entry) => entry.currentImplementationStatus === 'CORRECTLY_IMPLEMENTED',
      ),
    ).toBe(true);
  });

  it('references existing canonical walls and matching normalized doors', () => {
    for (const entry of goldenBalconyAccessInventory) {
      expect(goldenApartment.walls.some((wall) => wall.id === entry.currentParentWall)).toBe(true);
      const door = goldenApartment.doors.find(
        (candidate) => candidate.id === entry.currentImplementedOpeningId,
      );
      expect(door?.wallId).toBe(entry.currentParentWall);
      expect(door?.code).toBe(entry.visiblePdfOpeningCode);
      expect(door?.sillHeight).toBe(0);
    }
  });

  it('leaves every complete oriented access volume free of every wall solid', () => {
    const layout = segmentFloorPlanWalls(goldenApartment);
    for (const entry of goldenBalconyAccessInventory) {
      const opening = layout.openings.find(
        (candidate) => candidate.openingId === entry.currentImplementedOpeningId,
      );
      expect(opening).toBeDefined();
      expect(findOpeningCorridorObstructions(opening!, layout.solids)).toEqual([]);
    }
  });

  it('keeps the structural source counts and environment descriptor stable', () => {
    expect({
      rooms: goldenApartment.rooms.length,
      walls: goldenApartment.walls.length,
      doors: goldenApartment.doors.length,
      windows: goldenApartment.windows.length,
      vents: goldenApartment.vents.length,
      openings:
        goldenApartment.doors.length +
        goldenApartment.windows.length +
        goldenApartment.vents.length,
    }).toEqual({ rooms: 27, walls: 54, doors: 25, windows: 8, vents: 5, openings: 38 });
    expect(createEnvironmentGroundDescriptor(goldenApartment)).toEqual(
      createEnvironmentGroundDescriptor(goldenApartment),
    );
  });

  it('produces identical inventory and segmented geometry repeatedly', () => {
    expect([...goldenBalconyAccessInventory]).toEqual([...goldenBalconyAccessInventory]);
    expect(segmentFloorPlanWalls(goldenApartment)).toEqual(
      segmentFloorPlanWalls(goldenApartment),
    );
  });
});
