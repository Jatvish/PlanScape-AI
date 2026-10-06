import type { Room } from '../domain/floorPlan';
import { createFurnitureItem, getFurnitureCatalogEntry, type FurnitureItem } from './interiorTypes';
import { addCeilingFixture, getCeilingFeaturePlanPosition, updateCeilingFixture } from './ceilingEditing';
import { getCeilingFeatureDesign, type CeilingFeature } from './ceilingTypes';
import { isCeilingMountInsideRoom } from './ceilingFootprint';
import type { InteriorDocument, InteriorSelection, InteriorSnapshot } from './interiorHistory';

export type InteriorClipboard =
  | { readonly kind: 'furniture'; readonly item: FurnitureItem; readonly pasted: number }
  | { readonly kind: 'ceiling'; readonly feature: CeilingFeature; readonly pasted: number };

export function copyInteriorSelection(snapshot: InteriorSnapshot, rooms: readonly Room[]): InteriorClipboard | null {
  if (snapshot.selection?.kind === 'furniture') {
    const item = snapshot.furnitureItems.find(item => item.id === snapshot.selection?.id);
    return item ? { kind: 'furniture', item: structuredClone(item), pasted: 0 } : null;
  }
  if (snapshot.selection?.kind === 'ceiling') {
    const feature = snapshot.ceilingState.features.find(item => item.id === snapshot.selection?.id);
    const room = rooms.find(room => room.id === feature?.roomId);
    if (!feature || !room || getCeilingFeatureDesign(feature.featureId).family === 'false_ceiling') return null;
    return { kind: 'ceiling', feature: structuredClone({ ...feature, position: getCeilingFeaturePlanPosition(feature, room) }), pasted: 0 };
  }
  return null;
}

export function pasteInteriorClipboard(document: InteriorDocument, clipboard: InteriorClipboard, rooms: readonly Room[]): {
  readonly document: InteriorDocument; readonly selection: InteriorSelection; readonly clipboard: InteriorClipboard; readonly label: string;
} {
  const pasted = clipboard.pasted + 1, offset = pasted * 250;
  if (clipboard.kind === 'furniture') {
    const source = clipboard.item;
    const shifted = [source.position[0] + offset, source.position[1] + offset] as const;
    // Keep copies near the source when an offset would leave the room.
    const sourceRoom = rooms.find(room => isCeilingMountInsideRoom(source.position, room));
    const position = sourceRoom && !isCeilingMountInsideRoom(shifted, sourceRoom) ? source.position : shifted;
    const item = { ...structuredClone(source), id: createFurnitureItem(source.kind, position, [...document.furnitureItems, source]).id, position: [...position] as [number, number] };
    return { document: { ...document, furnitureItems: [...document.furnitureItems, item] }, selection: { kind: 'furniture', id: item.id },
      clipboard: { ...clipboard, pasted }, label: `Paste ${getFurnitureCatalogEntry(item.kind).label}` };
  }
  const source = clipboard.feature, room = rooms.find(room => room.id === source.roomId);
  if (!room) throw new RangeError('The copied fixture room no longer exists.');
  const point = getCeilingFeaturePlanPosition(source, room), shifted = [point[0] + offset, point[1] + offset] as const;
  const sourceExists = document.ceilingState.features.some(item => item.id === source.id);
  const reserved = sourceExists ? document.ceilingState : { features: [...document.ceilingState.features, source] };
  const next = addCeilingFixture(reserved, room, source.featureId, source.dropMm,
    isCeilingMountInsideRoom(shifted, room) ? shifted : point);
  const added = next.features.find(item => !reserved.features.some(old => old.id === item.id))!;
  const withoutReservation = sourceExists ? next : { features: next.features.filter(item => item.id !== source.id) };
  const ceilingState = updateCeilingFixture(withoutReservation, { ...structuredClone(source), id: added.id, position: added.position }, room);
  return { document: { ...document, ceilingState }, selection: { kind: 'ceiling', id: added.id },
    clipboard: { ...clipboard, pasted }, label: `Paste ${getCeilingFeatureDesign(source.featureId).label}` };
}
