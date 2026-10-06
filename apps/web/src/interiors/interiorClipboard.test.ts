import { describe, expect, it } from 'vitest';
import type { Room } from '../domain/floorPlan';
import { copyInteriorSelection, pasteInteriorClipboard } from './interiorClipboard';
import { createFurnitureItem, getTelevisionBounds } from './interiorTypes';
import { EMPTY_CEILING_STATE, type CeilingFeature } from './ceilingTypes';
import { createInteriorHistory } from './interiorHistory';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import { goldenApartment } from '../fixtures/goldenApartment';
import { getRoomFocusBounds } from './roomFocus';

const room: Room = { id: 'living', name: 'Living', floorElevation: 0, polygon: [[0, 0], [6000, 0], [6000, 6000], [0, 6000]] };
const item = { ...createFurnitureItem('television', [2000, 3000], []), bounds: getTelevisionBounds('television', 75),
  elevation: 1100, rotationDegrees: 270 as const, screenSizeInches: 75 as const };
const fixture: CeilingFeature = { id: 'lamp-1', roomId: room.id, featureId: 'alabaster-linear', dropMm: 762,
  rotationDegrees: 90, position: [2000, 3000], light: { enabled: true, brightnessPercent: 135, temperatureKelvin: 3100 } };

describe('interior object clipboard', () => {
  it('preserves full furniture settings with a new ID, independent data and incremental offsets', () => {
    const initial = { ...createInteriorHistory({ furnitureItems: [item], ceilingState: EMPTY_CEILING_STATE }).present, selection: { kind: 'furniture' as const, id: item.id } };
    const copied = copyInteriorSelection(initial, [room])!;
    expect(copied.kind).toBe('furniture');
    const first = pasteInteriorClipboard(initial, copied, [room]);
    const second = pasteInteriorClipboard(first.document, first.clipboard, [room]);
    const a = first.document.furnitureItems[1], b = second.document.furnitureItems[2];
    expect(a).toEqual({ ...item, id: a.id, position: [2250, 3250] });
    expect(b.position).toEqual([2500, 3500]);
    expect(new Set([item.id, a.id, b.id]).size).toBe(3);
    expect(a.bounds).not.toBe(item.bounds);
    expect(a.bounds).not.toBe(b.bounds);
    expect(first.selection).toEqual({ kind: 'furniture', id: a.id });
  });
  it('can paste after deleting the source and keeps the originally copied snapshot', () => {
    const initial = { ...createInteriorHistory({ furnitureItems: [item], ceilingState: EMPTY_CEILING_STATE }).present, selection: { kind: 'furniture' as const, id: item.id } };
    const copied = copyInteriorSelection(initial, [room])!;
    const pasted = pasteInteriorClipboard({ furnitureItems: [], ceilingState: EMPTY_CEILING_STATE }, copied, [room]);
    expect(pasted.document.furnitureItems[0].bounds).toEqual(item.bounds);
    expect(pasted.document.furnitureItems[0].elevation).toBe(1100);
    expect(pasted.document.furnitureItems[0].id).not.toBe(item.id);
    expect(initial.furnitureItems).toEqual([item]);
  });
  it('preserves ceiling drop, rotation and light settings, including legacy centred fixtures', () => {
    const legacy = { ...fixture, position: undefined };
    const initial = { ...createInteriorHistory({ furnitureItems: [item], ceilingState: { features: [legacy] } }).present, selection: { kind: 'ceiling' as const, id: fixture.id } };
    const copied = copyInteriorSelection(initial, [room])!;
    const pasted = pasteInteriorClipboard(initial, copied, [room]);
    const added = pasted.document.ceilingState.features.find(feature => feature.id !== fixture.id)!;
    expect(added).toEqual({ ...fixture, id: added.id, position: [3250, 3250] });
    expect(pasted.document.furnitureItems).toEqual([item]);
    expect(added.light).not.toBe(fixture.light);
    expect(pasted.selection).toEqual({ kind: 'ceiling', id: added.id });
  });
  it('retains a valid room point when an offset would cross its edge', () => {
    const edge = { ...fixture, position: [5900, 5900] as const };
    const initial = { ...createInteriorHistory({ furnitureItems: [], ceilingState: { features: [edge] } }).present, selection: { kind: 'ceiling' as const, id: edge.id } };
    const pasted = pasteInteriorClipboard(initial, copyInteriorSelection(initial, [room])!, [room]);
    expect(pasted.document.ceilingState.features.find(feature => feature.id !== edge.id)!.position).toEqual([5900, 5900]);
  });
  it('rejects fitted false ceilings and stale selections as copy targets', () => {
    const initial = createInteriorHistory({ furnitureItems: [], ceilingState: { features: [{ ...fixture, featureId: 'atelier-cove' }] } }).present;
    expect(copyInteriorSelection({ ...initial, selection: { kind: 'ceiling', id: fixture.id } }, [room])).toBeNull();
    expect(copyInteriorSelection({ ...initial, selection: { kind: 'furniture', id: 'missing' } }, [room])).toBeNull();
  });
  it('uses a new fixture identity after source deletion and round-trips pasted objects in project files', () => {
    const nativeRoom = goldenApartment.rooms.find(room => room.name === 'Living')!;
    const bounds = getRoomFocusBounds(nativeRoom);
    const nativeFixture = { ...fixture, id: `ceiling-${nativeRoom.id}-fixture-1`, roomId: nativeRoom.id,
      position: [bounds.centreX, bounds.centreY] as const };
    const initial = { ...createInteriorHistory({ furnitureItems: [item], ceilingState: { features: [nativeFixture] } }).present, selection: { kind: 'ceiling' as const, id: nativeFixture.id } };
    const copied = copyInteriorSelection(initial, [nativeRoom])!;
    const pasted = pasteInteriorClipboard({ furnitureItems: [item], ceilingState: EMPTY_CEILING_STATE }, copied, [nativeRoom]);
    expect(pasted.document.ceilingState.features).toHaveLength(1);
    expect(pasted.document.ceilingState.features[0].id).not.toBe(nativeFixture.id);
    const furnitureCopy = pasteInteriorClipboard(pasted.document, { kind: 'furniture', item, pasted: 0 }, [room]);
    const project = createCatalogPlanProject('golden', furnitureCopy.document.furnitureItems, '2026-10-06T00:00:00Z', undefined, undefined, undefined, furnitureCopy.document.ceilingState);
    const restored = parsePlanScapeProject(JSON.parse(JSON.stringify(project)));
    expect(restored.interiors).toEqual(furnitureCopy.document.furnitureItems);
    expect(restored.ceilings).toEqual(furnitureCopy.document.ceilingState);
  });
});
