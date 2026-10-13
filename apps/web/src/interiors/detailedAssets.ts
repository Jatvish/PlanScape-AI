import { LUXURY_COLLECTION } from './luxuryCollection';
import { SEATING_OFFICE_COLLECTION } from './seatingOfficeCollection';
import { REFINED_SEATING_BEDS } from './refinedSeatingBeds';
import { REFERENCE_SOFAS } from './referenceSofas';
import { PREMIUM_TABLES } from './premiumTables';
import { PREMIUM_RECLINERS } from './premiumRecliners';
import { RESIDENTIAL_COLLECTION } from './residentialCollection';
import { ATELIER_COLLECTION } from './atelierCollection';
import { CRAFTED_STORAGE } from './craftedStorage';
import { STORAGE_COLLECTION_II } from './storageCollectionII';
import { KITCHEN_COLLECTION } from './kitchenCollection';
import { BATHROOM_COLLECTION } from './bathroomCollection';
import { STUDIO_ACCESS_COLLECTION } from './studioAccessCollection';
import { DINING_LOUNGE_COLLECTION } from './diningLoungeCollection';
import { KITCHEN_CABINETRY_COLLECTION } from './kitchenCabinetryCollection';

/** Curated, locally bundled licensed models. Dimensions describe the asset, not a
 * verified retail product or a measurement inferred from a user's blueprint. */
export const DETAILED_ASSETS = [
  ...ATELIER_COLLECTION,
  ...STORAGE_COLLECTION_II,
  ...CRAFTED_STORAGE,
  ...RESIDENTIAL_COLLECTION,
  ...KITCHEN_COLLECTION,
  ...BATHROOM_COLLECTION,
  ...STUDIO_ACCESS_COLLECTION,
  ...KITCHEN_CABINETRY_COLLECTION,
  ...DINING_LOUNGE_COLLECTION,
  ...PREMIUM_TABLES,
  ...PREMIUM_RECLINERS,
  ...REFERENCE_SOFAS,
  ...REFINED_SEATING_BEDS,
  ...SEATING_OFFICE_COLLECTION,
  ...LUXURY_COLLECTION,
  { kind: 'asset_carved_bed', assetId: 'GothicBed_01', label: 'Carved oak & linen bed', family: 'Beds', category: 'furniture', width: 1494, depth: 2040, height: 1534, yaw: Math.PI, detail: 'Carved timber, turned posts, folded linen and upholstered details.' },
  { kind: 'asset_leather_sofa', assetId: 'sofa_02', label: 'Tufted leather salon sofa', family: 'Sofas', category: 'furniture', width: 1807, depth: 818, height: 709, yaw: Math.PI, detail: 'Button tufting, curved timber frame and authored leather grain.' },
  { kind: 'asset_heritage_sofa', assetId: 'sofa_03', label: 'Heritage jacquard sofa', family: 'Sofas', category: 'furniture', width: 2731, depth: 925, height: 1118, yaw: Math.PI, detail: 'Carved frame, patterned upholstery, shaped cushions and fringe.' },
  { kind: 'asset_leather_armchair', assetId: 'modern_arm_chair_01', label: 'Sculpted leather lounge chair', family: 'Chairs', category: 'furniture', width: 820, depth: 987, height: 1023, yaw: Math.PI, detail: 'Contoured leather cushions, soft creases and shaped wooden arms.' },
  { kind: 'asset_inlay_coffee_table', assetId: 'modern_coffee_table_01', label: 'Stone & oak inlay table', family: 'Tables', category: 'furniture', width: 1202, depth: 600, height: 390, yaw: Math.PI / 2, detail: 'Stone tabletop, directional oak inlays and joinery.' },
  { kind: 'asset_sculpted_sideboard', assetId: 'modern_wooden_cabinet', label: 'Wave-front timber sideboard', family: 'Storage', category: 'furniture', width: 2440, depth: 520, height: 680, yaw: Math.PI, detail: 'Sculpted slatted doors, timber grain and slim metal feet.' },
  { kind: 'asset_leather_ottoman', assetId: 'Ottoman_01', label: 'Tufted leather ottoman', family: 'Miscellaneous', category: 'furniture', width: 885, depth: 621, height: 624, yaw: 0, detail: 'Deep button tufting, curved upholstery and carved wooden legs.' },
  { kind: 'asset_woven_basket', assetId: 'wicker_basket_01', label: 'Handwoven wicker basket', family: 'Miscellaneous', category: 'furniture', width: 383, depth: 295, height: 117, yaw: 0, detail: 'Individual woven strands, open interior and natural fibre variation.' },
  { kind: 'asset_leafy_planter', assetId: 'potted_plant_01', label: 'Leafy terracotta planter', family: 'Planters', category: 'decor', width: 587, depth: 634, height: 1350, yaw: 0, detail: 'Sculpted leaves, branching stems and textured terracotta. High-detail asset.' },
] as const;

export type DetailedAsset = typeof DETAILED_ASSETS[number];
export type DetailedAssetKind = DetailedAsset['kind'];
export const REALISM_ASSET_ROOT = `${import.meta.env.BASE_URL}assets/realism/`;
export function getDetailedAsset(kind: string): DetailedAsset | undefined {
  return DETAILED_ASSETS.find(asset => asset.kind === kind);
}
export function detailedAssetUrl(asset: DetailedAsset): string {
  const beddingRevision = asset.kind.startsWith('refined_') ||
    ['luxury_wing_bed', 'luxury_cane_bed', 'luxury_arch_bed', 'luxury_canopy_bed'].includes(asset.kind);
  const tableRevision = ['premium_grey_marble_dining', 'premium_cream_marble_dining'].includes(asset.kind);
  const reclinerRevision = asset.kind === 'premium_espresso_recliner';
  const drapedTextileRevision = ['refined_upholstered_divan_bed', 'refined_low_walnut_bed'].includes(asset.kind);
  const sleighRevision = asset.kind === 'luxury_arch_bed';
  return `${REALISM_ASSET_ROOT}${asset.assetId}/${asset.assetId}_1k.gltf${sleighRevision ? '?v=sleigh3' : drapedTextileRevision ? '?v=draped3' : beddingRevision ? '?v=bedding2' : tableRevision ? '?v=rectangle4legs' : reclinerRevision ? '?v=cinema2' : ''}`;
}
export function detailedAssetCredit(asset: DetailedAsset): { label: string; url?: string } {
  if ((asset.kind.startsWith('residential_') || asset.kind.startsWith('atelier_')) && asset.family === 'Beds') {
    return { label: 'PlanScape frame · CC0 linen by Kirill Sannikov', url: 'https://polyhaven.com/a/GothicBed_01' };
  }
  if ('provider' in asset && asset.provider === 'khronos') {
    return { label: 'Wayfair / Eric Chadwick · CC BY 4.0', url: 'https://github.com/KhronosGroup/glTF-Sample-Assets/blob/main/Models/GlamVelvetSofa/README.md' };
  }
  if (asset.kind.startsWith('refined_')) {
    return { label: 'PlanScape frame · CC0 linen by Kirill Sannikov', url: 'https://polyhaven.com/a/GothicBed_01' };
  }
  if (['luxury_wing_bed', 'luxury_cane_bed', 'luxury_arch_bed', 'luxury_canopy_bed'].includes(asset.kind)) {
    return { label: 'PlanScape frame · CC0 linen by Kirill Sannikov', url: 'https://polyhaven.com/a/GothicBed_01' };
  }
  return 'provider' in asset && asset.provider === 'authored'
    ? { label: 'Original PlanScape design · CC0' }
    : { label: 'Model credit / CC0', url: `https://polyhaven.com/a/${asset.assetId}` };
}
