import type { Point2D } from '../domain/floorPlan';
import { DETAILED_ASSETS } from './detailedAssets';

export const FURNITURE_KINDS = [
  ...DETAILED_ASSETS.map(asset => asset.kind),
  'single_bed',
  'double_bed',
  'platform_bed',
  'bunk_bed',
  'canopy_bed',
  'upholstered_bed',
  'floating_luxury_bed',
  'sleigh_bed',
  'winged_tufted_bed',
  'rattan_bed',
  'japanese_luxury_bed',
  'storage_lift_bed',
  'four_poster_luxury_bed',
  'sofa',
  'sectional_sofa',
  'loveseat',
  'sleeper_sofa',
  'curved_sofa',
  'chesterfield_sofa',
  'tuxedo_sofa',
  'chaise_sofa',
  'cloud_sofa',
  'camelback_sofa',
  'lawson_sofa',
  'cabriole_sofa',
  'modular_island_sofa',
  'dual_power_recliner_sofa',
  'theatre_recliner_sofa',
  'chair',
  'armchair',
  'dining_chair',
  'lounge_chair',
  'recliner',
  'wingback_chair',
  'lounge_ottoman_chair',
  'executive_chair',
  'barrel_chair',
  'swivel_boucle_chair',
  'rocking_lounge_chair',
  'accent_shell_chair',
  'chaise_lounge_chair',
  'leather_power_recliner',
  'zero_gravity_recliner',
  'swivel_recliner_chair',
  'table',
  'dining_table',
  'coffee_table',
  'side_table',
  'desk',
  'marble_dining_table',
  'glass_coffee_table',
  'pedestal_table',
  'sculptural_stone_table',
  'live_edge_table',
  'nesting_coffee_table',
  'luxury_console_table',
  'oval_dining_table',
  'wardrobe',
  'cupboard',
  'cabinet',
  'bookshelf',
  'dresser',
  'nightstand',
  'glass_wardrobe',
  'fluted_sideboard',
  'display_cabinet',
  'mirrored_wardrobe',
  'arched_cabinet',
  'media_console',
  'open_display_shelf',
  'luxury_bookcase',
  'sliding_panel_wardrobe',
  'cane_credenza',
  'leather_bar_cabinet',
  'sculptural_sideboard',
  'shoe_storage_bench',
  'corner_display_cabinet',
  'fluted_oak_wardrobe',
  'reeded_glass_wardrobe',
  'walnut_panel_wardrobe',
  'carved_heritage_wardrobe',
  'lacquer_pocket_wardrobe',
  'open_dressing_wardrobe',
  'television',
  'wall_tv',
  'premium_wall_tv',
  'frameless_wall_tv',
  'curved_tv',
  'console_tv',
  'cinema_tv',
  'refrigerator',
  'microwave',
  'oven',
  'dishwasher',
  'kitchen_sink',
  'washing_machine',
  'tumble_dryer',
  'cooktop',
  'range_hood',
  'espresso_machine',
  'toaster',
  'air_fryer',
  'water_purifier',
  'kitchen_chimney',
  'gas_range',
  'electric_kettle',
  'blender',
  'stand_mixer',
  'rice_cooker',
  'vacuum_cleaner',
  'robot_vacuum',
  'dehumidifier',
  'water_heater',
  'steam_iron',
  'wine_cooler',
  'smart_wc',
  'wall_hung_wc',
  'pedestal_basin',
  'vanity_basin',
  'rainfall_shower',
  'glass_shower_enclosure',
  'freestanding_bathtub',
  'bathroom_mirror_cabinet',
  'flower_pot',
  'indoor_plant',
  'miniature_statue',
  'floor_lamp',
  'rug',
  'ceramic_vase',
  'glass_vase',
  'wall_art',
  'round_mirror',
  'candle_holder',
  'decorative_bowl',
  'bonsai',
  'table_lamp',
  'floor_sculpture',
] as const;

export type FurnitureKind = (typeof FURNITURE_KINDS)[number];
export type FurnitureRotation = 0 | 90 | 180 | 270;
export const TELEVISION_KINDS = [
  'television',
  'wall_tv',
  'premium_wall_tv',
  'frameless_wall_tv',
  'curved_tv',
  'console_tv',
  'cinema_tv',
] as const;
export const TELEVISION_SCREEN_SIZES_INCHES = [43, 50, 55, 65, 75, 85] as const;
export type TelevisionKind = (typeof TELEVISION_KINDS)[number];
export type TelevisionScreenSizeInches = (typeof TELEVISION_SCREEN_SIZES_INCHES)[number];
export const INTERIOR_DESIGN_IDS = [
  'ivory-boucle', 'walnut-ribbed', 'travertine', 'midnight-brass', 'emerald-velvet',
  'smoked-glass', 'sand-linen', 'charcoal-leather', 'alabaster', 'champagne-metal',
  'cream-channel', 'black-marble', 'oak-slatted', 'sapphire-lacquer', 'forest-velvet',
  'taupe-minimal', 'terracotta-ceramic', 'pearl-chrome', 'warm-white', 'modern-noir',
] as const;
export type InteriorDesignId = (typeof INTERIOR_DESIGN_IDS)[number];

export interface InteriorDesign {
  readonly accent: string;
  readonly id: InteriorDesignId;
  readonly label: string;
  readonly primary: string;
  readonly secondary: string;
}

export const INTERIOR_DESIGNS: readonly InteriorDesign[] = [
  ['ivory-boucle', 'Ivory Bouclé', '#c8bca9', '#ded5c7', '#c8bca9'],
  ['walnut-ribbed', 'Walnut Ribbed', '#493127', '#68483a', '#493127'],
  ['travertine', 'Travertine', '#aa9d86', '#c7baa3', '#aa9d86'],
  ['midnight-brass', 'Midnight', '#171d1c', '#293130', '#171d1c'],
  ['emerald-velvet', 'Emerald Velvet', '#19483d', '#2b6154', '#19483d'],
  ['smoked-glass', 'Smoked Grey', '#283133', '#465255', '#283133'],
  ['sand-linen', 'Sand Linen', '#aa9275', '#c4ad8e', '#aa9275'],
  ['charcoal-leather', 'Charcoal Leather', '#272a29', '#424644', '#272a29'],
  ['alabaster', 'Alabaster Stone', '#c9c5bc', '#dfdbd2', '#c9c5bc'],
  ['champagne-metal', 'Champagne', '#8f7f66', '#aa987a', '#8f7f66'],
  ['cream-channel', 'Cream Channel', '#c0b19f', '#d8cbbb', '#c0b19f'],
  ['black-marble', 'Black Marble', '#171a1a', '#2c3030', '#171a1a'],
  ['oak-slatted', 'Oak Slatted', '#674a34', '#876348', '#674a34'],
  ['sapphire-lacquer', 'Sapphire Lacquer', '#183953', '#28516f', '#183953'],
  ['forest-velvet', 'Forest Velvet', '#193b2f', '#2c5543', '#193b2f'],
  ['taupe-minimal', 'Taupe Minimal', '#746d65', '#918980', '#746d65'],
  ['terracotta-ceramic', 'Terracotta', '#814b3b', '#a46550', '#814b3b'],
  ['pearl-chrome', 'Pearl Grey', '#909895', '#abb2ae', '#909895'],
  ['warm-white', 'Warm White', '#c9c1b2', '#e0d9cc', '#c9c1b2'],
  ['modern-noir', 'Modern Noir', '#151918', '#282e2c', '#151918'],
].map(([id, label, primary, secondary, accent]) => ({ id: id as InteriorDesignId, label, primary, secondary, accent }));
export const DEFAULT_INTERIOR_DESIGN_ID: InteriorDesignId = 'walnut-ribbed';

export interface FurnitureBoundsMm {
  readonly depth: number;
  readonly height: number;
  readonly width: number;
}

const MILLIMETRES_PER_INCH = 25.4;
const SIXTEEN_BY_NINE_DIAGONAL_FACTOR = Math.sqrt(16 ** 2 + 9 ** 2);
const TELEVISION_DEPTH_BY_KIND: Readonly<Record<TelevisionKind, number>> = {
  television: 260,
  wall_tv: 90,
  premium_wall_tv: 110,
  frameless_wall_tv: 72,
  curved_tv: 190,
  console_tv: 450,
  cinema_tv: 170,
};
const TELEVISION_HEIGHT_ALLOWANCE_BY_KIND: Readonly<Record<TelevisionKind, number>> = {
  television: 80,
  wall_tv: 0,
  premium_wall_tv: 35,
  frameless_wall_tv: 0,
  curved_tv: 0,
  console_tv: 100,
  cinema_tv: 60,
};

export function isTelevisionKind(kind: FurnitureKind): kind is TelevisionKind {
  return (TELEVISION_KINDS as readonly string[]).includes(kind);
}

/** Deterministic 16:9 display envelope, with variant-specific depth and stand/frame allowance. */
export function getTelevisionBounds(
  kind: TelevisionKind,
  screenSizeInches: TelevisionScreenSizeInches,
): FurnitureBoundsMm {
  const diagonalMm = screenSizeInches * MILLIMETRES_PER_INCH;
  return {
    width: Math.round(diagonalMm * 16 / SIXTEEN_BY_NINE_DIAGONAL_FACTOR),
    depth: TELEVISION_DEPTH_BY_KIND[kind],
    height: Math.round(diagonalMm * 9 / SIXTEEN_BY_NINE_DIAGONAL_FACTOR) +
      TELEVISION_HEIGHT_ALLOWANCE_BY_KIND[kind],
  };
}

export interface FurnitureItem {
  readonly bounds: FurnitureBoundsMm;
  readonly id: string;
  readonly kind: FurnitureKind;
  readonly designId: InteriorDesignId;
  /** Vertical offset from the finished floor in canonical millimetres. */
  readonly elevation: number;
  readonly playerCollision: false;
  readonly position: Point2D;
  readonly rotationDegrees: FurnitureRotation;
  /** Selected display diagonal for television variants. Custom dimensions omit it. */
  readonly screenSizeInches?: TelevisionScreenSizeInches;
}

export interface FurnitureCatalogEntry {
  readonly defaultElevation?: number;
  readonly category: 'decor' | 'furniture';
  readonly defaultBounds: FurnitureBoundsMm;
  readonly family: string;
  readonly kind: FurnitureKind;
  readonly label: string;
  readonly finishMode?: 'customizable' | 'fixed';
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogEntry[] = [
  ...DETAILED_ASSETS.map(asset => ({
    category: asset.category, family: asset.family, kind: asset.kind,
    label: asset.label, finishMode: 'fixed' as const,
    defaultBounds: { width: asset.width, depth: asset.depth, height: asset.height },
    ...('elevation' in asset ? { defaultElevation: asset.elevation } : {}),
  })),
  {
    category: 'furniture',
    family: 'Beds',
    kind: 'single_bed',
    label: 'Single bed',
    defaultBounds: { width: 1000, depth: 2000, height: 650 },
  },
  {
    category: 'furniture',
    family: 'Beds',
    kind: 'double_bed',
    label: 'Double bed',
    defaultBounds: { width: 1600, depth: 2000, height: 650 },
  },
  { category: 'furniture', family: 'Beds', kind: 'platform_bed', label: 'Platform bed', defaultBounds: { width: 1800, depth: 2100, height: 500 } },
  { category: 'furniture', family: 'Beds', kind: 'bunk_bed', label: 'Bunk bed', defaultBounds: { width: 1000, depth: 2100, height: 1800 } },
  { category: 'furniture', family: 'Beds', kind: 'canopy_bed', label: 'Canopy bed', defaultBounds: { width: 1800, depth: 2100, height: 2200 } },
  { category: 'furniture', family: 'Beds', kind: 'upholstered_bed', label: 'Premium channel bed', finishMode: 'fixed', defaultBounds: { width: 1900, depth: 2200, height: 1150 } },
  { category: 'furniture', family: 'Beds', kind: 'floating_luxury_bed', label: 'Premium floating bed', finishMode: 'fixed', defaultBounds: { width: 1900, depth: 2250, height: 900 } },
  { category: 'furniture', family: 'Beds', kind: 'sleigh_bed', label: 'Premium sleigh bed', finishMode: 'fixed', defaultBounds: { width: 1900, depth: 2300, height: 1200 } },
  { category: 'furniture', family: 'Beds', kind: 'winged_tufted_bed', label: 'Atelier winged bed', finishMode: 'fixed', defaultBounds: { width: 2050, depth: 2250, height: 1350 } },
  { category: 'furniture', family: 'Beds', kind: 'rattan_bed', label: 'Artisan rattan bed', finishMode: 'fixed', defaultBounds: { width: 1900, depth: 2200, height: 1100 } },
  { category: 'furniture', family: 'Beds', kind: 'japanese_luxury_bed', label: 'Japanese oak bed', finishMode: 'fixed', defaultBounds: { width: 2100, depth: 2300, height: 700 } },
  { category: 'furniture', family: 'Beds', kind: 'storage_lift_bed', label: 'Tailored storage bed', finishMode: 'fixed', defaultBounds: { width: 1950, depth: 2250, height: 1050 } },
  { category: 'furniture', family: 'Beds', kind: 'four_poster_luxury_bed', label: 'Brass four-poster bed', finishMode: 'fixed', defaultBounds: { width: 2050, depth: 2300, height: 2400 } },
  {
    category: 'furniture',
    family: 'Sofas',
    kind: 'sofa',
    label: 'Sofa',
    defaultBounds: { width: 2100, depth: 900, height: 850 },
  },
  { category: 'furniture', family: 'Sofas', kind: 'sectional_sofa', label: 'Five-seat L-shape sectional', defaultBounds: { width: 3048, depth: 3048, height: 950 } },
  { category: 'furniture', family: 'Sofas', kind: 'loveseat', label: 'Loveseat', defaultBounds: { width: 1600, depth: 900, height: 850 } },
  { category: 'furniture', family: 'Sofas', kind: 'sleeper_sofa', label: 'Sleeper sofa', defaultBounds: { width: 2100, depth: 1100, height: 780 } },
  { category: 'furniture', family: 'Sofas', kind: 'curved_sofa', label: 'Curved sofa', defaultBounds: { width: 2400, depth: 1050, height: 850 } },
  { category: 'furniture', family: 'Sofas', kind: 'chesterfield_sofa', label: 'Premium Chesterfield', finishMode: 'fixed', defaultBounds: { width: 2300, depth: 980, height: 820 } },
  { category: 'furniture', family: 'Sofas', kind: 'tuxedo_sofa', label: 'Premium tuxedo sofa', finishMode: 'fixed', defaultBounds: { width: 2200, depth: 920, height: 820 } },
  { category: 'furniture', family: 'Sofas', kind: 'chaise_sofa', label: 'Premium chaise sofa', finishMode: 'fixed', defaultBounds: { width: 2400, depth: 1500, height: 850 } },
  { category: 'furniture', family: 'Sofas', kind: 'cloud_sofa', label: 'Cloud modular sofa', finishMode: 'fixed', defaultBounds: { width: 2600, depth: 1100, height: 780 } },
  { category: 'furniture', family: 'Sofas', kind: 'camelback_sofa', label: 'Camelback salon sofa', finishMode: 'fixed', defaultBounds: { width: 2250, depth: 950, height: 1050 } },
  { category: 'furniture', family: 'Sofas', kind: 'lawson_sofa', label: 'Tailored Lawson sofa', finishMode: 'fixed', defaultBounds: { width: 2350, depth: 980, height: 900 } },
  { category: 'furniture', family: 'Sofas', kind: 'cabriole_sofa', label: 'Cabriole lounge sofa', finishMode: 'fixed', defaultBounds: { width: 2100, depth: 900, height: 950 } },
  { category: 'furniture', family: 'Sofas', kind: 'modular_island_sofa', label: 'Luxury island sofa', finishMode: 'fixed', defaultBounds: { width: 2400, depth: 1600, height: 780 } },
  { category: 'furniture', family: 'Sofas', kind: 'dual_power_recliner_sofa', label: 'Dual power recliner sofa', finishMode: 'fixed', defaultBounds: { width: 2200, depth: 1050, height: 1050 } },
  { category: 'furniture', family: 'Sofas', kind: 'theatre_recliner_sofa', label: 'Three-seat theatre recliner', finishMode: 'fixed', defaultBounds: { width: 2900, depth: 1100, height: 1100 } },
  {
    category: 'furniture',
    family: 'Chairs',
    kind: 'chair',
    label: 'Chair',
    defaultBounds: { width: 500, depth: 550, height: 900 },
  },
  { category: 'furniture', family: 'Chairs', kind: 'armchair', label: 'Armchair', defaultBounds: { width: 850, depth: 850, height: 950 } },
  { category: 'furniture', family: 'Chairs', kind: 'dining_chair', label: 'Dining chair', defaultBounds: { width: 500, depth: 550, height: 950 } },
  { category: 'furniture', family: 'Chairs', kind: 'lounge_chair', label: 'Lounge chair', defaultBounds: { width: 850, depth: 900, height: 850 } },
  { category: 'furniture', family: 'Chairs', kind: 'recliner', label: 'Recliner', defaultBounds: { width: 900, depth: 1050, height: 1000 } },
  { category: 'furniture', family: 'Chairs', kind: 'wingback_chair', label: 'Premium wingback chair', finishMode: 'fixed', defaultBounds: { width: 850, depth: 900, height: 1200 } },
  { category: 'furniture', family: 'Chairs', kind: 'lounge_ottoman_chair', label: 'Premium lounge and ottoman', finishMode: 'fixed', defaultBounds: { width: 950, depth: 1350, height: 950 } },
  { category: 'furniture', family: 'Chairs', kind: 'executive_chair', label: 'Premium executive chair', finishMode: 'fixed', defaultBounds: { width: 760, depth: 760, height: 1250 } },
  { category: 'furniture', family: 'Chairs', kind: 'barrel_chair', label: 'Channel barrel chair', finishMode: 'fixed', defaultBounds: { width: 900, depth: 850, height: 850 } },
  { category: 'furniture', family: 'Chairs', kind: 'swivel_boucle_chair', label: 'Boucle swivel chair', finishMode: 'fixed', defaultBounds: { width: 900, depth: 850, height: 820 } },
  { category: 'furniture', family: 'Chairs', kind: 'rocking_lounge_chair', label: 'Walnut rocking chair', finishMode: 'fixed', defaultBounds: { width: 850, depth: 1050, height: 1050 } },
  { category: 'furniture', family: 'Chairs', kind: 'accent_shell_chair', label: 'Velvet shell chair', finishMode: 'fixed', defaultBounds: { width: 800, depth: 820, height: 980 } },
  { category: 'furniture', family: 'Chairs', kind: 'chaise_lounge_chair', label: 'Leather chaise chair', finishMode: 'fixed', defaultBounds: { width: 850, depth: 1550, height: 850 } },
  { category: 'furniture', family: 'Chairs', kind: 'leather_power_recliner', label: 'Leather power recliner', finishMode: 'fixed', defaultBounds: { width: 950, depth: 1100, height: 1080 } },
  { category: 'furniture', family: 'Chairs', kind: 'zero_gravity_recliner', label: 'Zero-gravity recliner', finishMode: 'fixed', defaultBounds: { width: 900, depth: 1450, height: 1050 } },
  { category: 'furniture', family: 'Chairs', kind: 'swivel_recliner_chair', label: 'Swivel lounge recliner', finishMode: 'fixed', defaultBounds: { width: 920, depth: 1050, height: 1020 } },
  {
    category: 'furniture',
    family: 'Tables',
    kind: 'table',
    label: 'Table',
    defaultBounds: { width: 1400, depth: 800, height: 750 },
  },
  { category: 'furniture', family: 'Tables', kind: 'dining_table', label: 'Dining table', defaultBounds: { width: 1800, depth: 900, height: 760 } },
  { category: 'furniture', family: 'Tables', kind: 'coffee_table', label: 'Coffee table', defaultBounds: { width: 1100, depth: 600, height: 450 } },
  { category: 'furniture', family: 'Tables', kind: 'side_table', label: 'Side table', defaultBounds: { width: 500, depth: 500, height: 550 } },
  { category: 'furniture', family: 'Tables', kind: 'desk', label: 'Desk', defaultBounds: { width: 1400, depth: 700, height: 760 } },
  { category: 'furniture', family: 'Tables', kind: 'marble_dining_table', label: 'Premium marble table', finishMode: 'fixed', defaultBounds: { width: 2200, depth: 1050, height: 760 } },
  { category: 'furniture', family: 'Tables', kind: 'glass_coffee_table', label: 'Premium glass table', finishMode: 'fixed', defaultBounds: { width: 1250, depth: 700, height: 420 } },
  { category: 'furniture', family: 'Tables', kind: 'pedestal_table', label: 'Premium pedestal table', finishMode: 'fixed', defaultBounds: { width: 1200, depth: 1200, height: 760 } },
  { category: 'furniture', family: 'Tables', kind: 'sculptural_stone_table', label: 'Sculptural stone table', finishMode: 'fixed', defaultBounds: { width: 2100, depth: 1050, height: 760 } },
  { category: 'furniture', family: 'Tables', kind: 'live_edge_table', label: 'Live-edge dining table', finishMode: 'fixed', defaultBounds: { width: 2400, depth: 1000, height: 760 } },
  { category: 'furniture', family: 'Tables', kind: 'nesting_coffee_table', label: 'Brass nesting tables', finishMode: 'fixed', defaultBounds: { width: 1350, depth: 850, height: 480 } },
  { category: 'furniture', family: 'Tables', kind: 'luxury_console_table', label: 'Marble console table', finishMode: 'fixed', defaultBounds: { width: 1600, depth: 450, height: 850 } },
  { category: 'furniture', family: 'Tables', kind: 'oval_dining_table', label: 'Oval walnut table', finishMode: 'fixed', defaultBounds: { width: 2200, depth: 1100, height: 760 } },
  {
    category: 'furniture',
    family: 'Storage',
    kind: 'wardrobe',
    label: 'Wardrobe',
    defaultBounds: { width: 1800, depth: 600, height: 2100 },
  },
  {
    category: 'furniture',
    family: 'Storage',
    kind: 'cabinet',
    label: 'Cabinet',
    defaultBounds: { width: 1200, depth: 450, height: 900 },
  },
  { category: 'furniture', family: 'Storage', kind: 'cupboard', label: 'Cupboard', defaultBounds: { width: 1200, depth: 500, height: 1800 } },
  { category: 'furniture', family: 'Storage', kind: 'bookshelf', label: 'Bookshelf', defaultBounds: { width: 900, depth: 350, height: 1800 } },
  { category: 'furniture', family: 'Storage', kind: 'dresser', label: 'Dresser', defaultBounds: { width: 1200, depth: 500, height: 900 } },
  { category: 'furniture', family: 'Storage', kind: 'nightstand', label: 'Nightstand', defaultBounds: { width: 500, depth: 450, height: 550 } },
  { category: 'furniture', family: 'Storage', kind: 'glass_wardrobe', label: 'Premium glass wardrobe', finishMode: 'fixed', defaultBounds: { width: 2200, depth: 650, height: 2400 } },
  { category: 'furniture', family: 'Storage', kind: 'fluted_sideboard', label: 'Premium fluted sideboard', finishMode: 'fixed', defaultBounds: { width: 1800, depth: 480, height: 850 } },
  { category: 'furniture', family: 'Storage', kind: 'display_cabinet', label: 'Premium display cabinet', finishMode: 'fixed', defaultBounds: { width: 1100, depth: 450, height: 2100 } },
  { category: 'furniture', family: 'Storage', kind: 'mirrored_wardrobe', label: 'Bronze mirrored wardrobe', finishMode: 'fixed', defaultBounds: { width: 2400, depth: 650, height: 2400 } },
  { category: 'furniture', family: 'Storage', kind: 'arched_cabinet', label: 'Arched display cabinet', finishMode: 'fixed', defaultBounds: { width: 1100, depth: 500, height: 2200 } },
  { category: 'furniture', family: 'Storage', kind: 'media_console', label: 'Floating media console', finishMode: 'fixed', defaultBounds: { width: 2200, depth: 450, height: 550 } },
  { category: 'furniture', family: 'Storage', kind: 'open_display_shelf', label: 'Asymmetric display shelf', finishMode: 'fixed', defaultBounds: { width: 1600, depth: 420, height: 2100 } },
  { category: 'furniture', family: 'Storage', kind: 'luxury_bookcase', label: 'Library bookcase', finishMode: 'fixed', defaultBounds: { width: 2000, depth: 450, height: 2400 } },
  { category: 'furniture', family: 'Storage', kind: 'sliding_panel_wardrobe', label: 'Stone sliding wardrobe', finishMode: 'fixed', defaultBounds: { width: 2700, depth: 680, height: 2450 } },
  { category: 'furniture', family: 'Storage', kind: 'cane_credenza', label: 'Artisan cane credenza', finishMode: 'fixed', defaultBounds: { width: 1900, depth: 500, height: 900 } },
  { category: 'furniture', family: 'Storage', kind: 'leather_bar_cabinet', label: 'Leather cocktail cabinet', finishMode: 'fixed', defaultBounds: { width: 1200, depth: 520, height: 1750 } },
  { category: 'furniture', family: 'Storage', kind: 'sculptural_sideboard', label: 'Sculptural stone sideboard', finishMode: 'fixed', defaultBounds: { width: 2100, depth: 520, height: 850 } },
  { category: 'furniture', family: 'Storage', kind: 'shoe_storage_bench', label: 'Tailored shoe storage bench', finishMode: 'fixed', defaultBounds: { width: 1500, depth: 480, height: 620 } },
  { category: 'furniture', family: 'Storage', kind: 'corner_display_cabinet', label: 'Bronze corner vitrine', finishMode: 'fixed', defaultBounds: { width: 1050, depth: 700, height: 2200 } },
  { category: 'furniture', family: 'Storage', kind: 'fluted_oak_wardrobe', label: 'Fluted oak wardrobe', finishMode: 'fixed', defaultBounds: { width: 2600, depth: 680, height: 2450 } },
  { category: 'furniture', family: 'Storage', kind: 'reeded_glass_wardrobe', label: 'Reeded glass wardrobe', finishMode: 'fixed', defaultBounds: { width: 2400, depth: 650, height: 2400 } },
  { category: 'furniture', family: 'Storage', kind: 'walnut_panel_wardrobe', label: 'Tailored walnut wardrobe', finishMode: 'fixed', defaultBounds: { width: 2800, depth: 700, height: 2500 } },
  { category: 'furniture', family: 'Storage', kind: 'carved_heritage_wardrobe', label: 'Carved heritage wardrobe', finishMode: 'fixed', defaultBounds: { width: 2300, depth: 700, height: 2450 } },
  { category: 'furniture', family: 'Storage', kind: 'lacquer_pocket_wardrobe', label: 'Pocket-door lacquer wardrobe', finishMode: 'fixed', defaultBounds: { width: 2700, depth: 680, height: 2450 } },
  { category: 'furniture', family: 'Storage', kind: 'open_dressing_wardrobe', label: 'Open dressing wardrobe', finishMode: 'fixed', defaultBounds: { width: 3000, depth: 650, height: 2450 } },
  { category: 'furniture', family: 'Appliances', kind: 'television', label: 'Television', defaultBounds: getTelevisionBounds('television', 65) },
  { category: 'furniture', family: 'Appliances', kind: 'wall_tv', label: 'Wall television', defaultBounds: getTelevisionBounds('wall_tv', 65) },
  { category: 'furniture', family: 'Appliances', kind: 'premium_wall_tv', label: 'Premium graphite wall television', finishMode: 'fixed', defaultBounds: getTelevisionBounds('premium_wall_tv', 65) },
  { category: 'furniture', family: 'Appliances', kind: 'frameless_wall_tv', label: 'Frameless OLED wall television', finishMode: 'fixed', defaultBounds: getTelevisionBounds('frameless_wall_tv', 65) },
  { category: 'furniture', family: 'Appliances', kind: 'curved_tv', label: 'Curved television', defaultBounds: getTelevisionBounds('curved_tv', 65) },
  { category: 'furniture', family: 'Appliances', kind: 'console_tv', label: 'Console television', defaultBounds: getTelevisionBounds('console_tv', 65) },
  { category: 'furniture', family: 'Appliances', kind: 'cinema_tv', label: 'Cinema television', defaultBounds: getTelevisionBounds('cinema_tv', 65) },
  { category: 'furniture', family: 'Appliances', kind: 'refrigerator', label: 'Refrigerator', defaultBounds: { width: 900, depth: 750, height: 1800 } },
  { category: 'furniture', family: 'Appliances', kind: 'microwave', label: 'Detailed microwave', finishMode: 'fixed', defaultBounds: { width: 600, depth: 450, height: 380 } },
  { category: 'furniture', family: 'Appliances', kind: 'oven', label: 'Detailed built-in oven', finishMode: 'fixed', defaultBounds: { width: 600, depth: 580, height: 600 } },
  { category: 'furniture', family: 'Appliances', kind: 'dishwasher', label: 'Detailed dishwasher', finishMode: 'fixed', defaultBounds: { width: 600, depth: 600, height: 850 } },
  { category: 'furniture', family: 'Appliances', kind: 'kitchen_sink', label: 'Detailed kitchen sink', finishMode: 'fixed', defaultBounds: { width: 900, depth: 600, height: 300 } },
  { category: 'furniture', family: 'Appliances', kind: 'washing_machine', label: 'Detailed washing machine', finishMode: 'fixed', defaultBounds: { width: 600, depth: 650, height: 850 } },
  { category: 'furniture', family: 'Appliances', kind: 'tumble_dryer', label: 'Detailed tumble dryer', finishMode: 'fixed', defaultBounds: { width: 600, depth: 650, height: 850 } },
  { category: 'furniture', family: 'Appliances', kind: 'cooktop', label: 'Detailed induction cooktop', finishMode: 'fixed', defaultBounds: { width: 750, depth: 520, height: 70 } },
  { category: 'furniture', family: 'Appliances', kind: 'range_hood', label: 'Detailed range hood', finishMode: 'fixed', defaultBounds: { width: 900, depth: 500, height: 600 } },
  { category: 'furniture', family: 'Appliances', kind: 'espresso_machine', label: 'Detailed espresso machine', finishMode: 'fixed', defaultBounds: { width: 350, depth: 450, height: 450 } },
  { category: 'furniture', family: 'Appliances', kind: 'toaster', label: 'Detailed toaster', finishMode: 'fixed', defaultBounds: { width: 350, depth: 220, height: 220 } },
  { category: 'furniture', family: 'Appliances', kind: 'air_fryer', label: 'Detailed air fryer', finishMode: 'fixed', defaultBounds: { width: 320, depth: 400, height: 370 } },
  { category: 'furniture', family: 'Appliances', kind: 'water_purifier', label: 'Detailed water purifier', finishMode: 'fixed', defaultBounds: { width: 400, depth: 300, height: 650 } },
  { category: 'furniture', family: 'Appliances', kind: 'kitchen_chimney', label: 'Detailed kitchen chimney', finishMode: 'fixed', defaultBounds: { width: 900, depth: 480, height: 900 } },
  { category: 'furniture', family: 'Appliances', kind: 'gas_range', label: 'Detailed gas range', finishMode: 'fixed', defaultBounds: { width: 900, depth: 700, height: 900 } },
  { category: 'furniture', family: 'Appliances', kind: 'electric_kettle', label: 'Detailed electric kettle', finishMode: 'fixed', defaultBounds: { width: 240, depth: 220, height: 300 } },
  { category: 'furniture', family: 'Appliances', kind: 'blender', label: 'Detailed countertop blender', finishMode: 'fixed', defaultBounds: { width: 220, depth: 220, height: 480 } },
  { category: 'furniture', family: 'Appliances', kind: 'stand_mixer', label: 'Detailed stand mixer', finishMode: 'fixed', defaultBounds: { width: 420, depth: 420, height: 450 } },
  { category: 'furniture', family: 'Appliances', kind: 'rice_cooker', label: 'Detailed rice cooker', finishMode: 'fixed', defaultBounds: { width: 320, depth: 350, height: 300 } },
  { category: 'furniture', family: 'Appliances', kind: 'vacuum_cleaner', label: 'Detailed upright vacuum', finishMode: 'fixed', defaultBounds: { width: 350, depth: 400, height: 1150 } },
  { category: 'furniture', family: 'Appliances', kind: 'robot_vacuum', label: 'Detailed robot vacuum', finishMode: 'fixed', defaultBounds: { width: 360, depth: 360, height: 100 } },
  { category: 'furniture', family: 'Appliances', kind: 'dehumidifier', label: 'Detailed air dehumidifier', finishMode: 'fixed', defaultBounds: { width: 400, depth: 300, height: 650 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'water_heater', label: 'Detailed water heater', finishMode: 'fixed', defaultBounds: { width: 500, depth: 500, height: 850 } },
  { category: 'furniture', family: 'Appliances', kind: 'steam_iron', label: 'Detailed steam iron', finishMode: 'fixed', defaultBounds: { width: 300, depth: 140, height: 170 } },
  { category: 'furniture', family: 'Appliances', kind: 'wine_cooler', label: 'Detailed wine cooler', finishMode: 'fixed', defaultBounds: { width: 600, depth: 600, height: 850 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'smart_wc', label: 'Premium smart WC', finishMode: 'fixed', defaultBounds: { width: 420, depth: 700, height: 520 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'wall_hung_wc', label: 'Wall-hung WC', finishMode: 'fixed', defaultBounds: { width: 380, depth: 560, height: 400 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'pedestal_basin', label: 'Sculpted pedestal basin', finishMode: 'fixed', defaultBounds: { width: 600, depth: 480, height: 880 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'vanity_basin', label: 'Marble vanity and basin', finishMode: 'fixed', defaultBounds: { width: 1200, depth: 520, height: 900 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'rainfall_shower', label: 'Brushed-brass rainfall shower', finishMode: 'fixed', defaultBounds: { width: 500, depth: 500, height: 2200 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'glass_shower_enclosure', label: 'Frameless shower enclosure', finishMode: 'fixed', defaultBounds: { width: 1000, depth: 1000, height: 2100 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'freestanding_bathtub', label: 'Stone freestanding bathtub', finishMode: 'fixed', defaultBounds: { width: 1750, depth: 800, height: 600 } },
  { category: 'furniture', family: 'Bathroom fixtures', kind: 'bathroom_mirror_cabinet', label: 'Illuminated mirror cabinet', finishMode: 'fixed', defaultBounds: { width: 1000, depth: 160, height: 750 } },
  { category: 'decor', family: 'Planters', kind: 'flower_pot', label: 'Flower pot', finishMode: 'fixed', defaultBounds: { width: 350, depth: 350, height: 450 } },
  { category: 'decor', family: 'Planters', kind: 'indoor_plant', label: 'Indoor plant', finishMode: 'fixed', defaultBounds: { width: 600, depth: 600, height: 1400 } },
  { category: 'decor', family: 'Objects', kind: 'miniature_statue', label: 'Miniature statue', finishMode: 'fixed', defaultBounds: { width: 300, depth: 300, height: 500 } },
  { category: 'decor', family: 'Lighting', kind: 'floor_lamp', label: 'Floor lamp', finishMode: 'fixed', defaultBounds: { width: 450, depth: 450, height: 1600 } },
  { category: 'decor', family: 'Textiles', kind: 'rug', label: 'Area rug', finishMode: 'fixed', defaultBounds: { width: 1800, depth: 1200, height: 20 } },
  { category: 'decor', family: 'Vases', kind: 'ceramic_vase', label: 'Sculpted ceramic vase', finishMode: 'fixed', defaultBounds: { width: 320, depth: 320, height: 650 } },
  { category: 'decor', family: 'Vases', kind: 'glass_vase', label: 'Smoked glass vase', finishMode: 'fixed', defaultBounds: { width: 280, depth: 280, height: 550 } },
  { category: 'decor', family: 'Wall decor', kind: 'wall_art', label: 'Framed wall art', finishMode: 'fixed', defaultBounds: { width: 1000, depth: 60, height: 700 } },
  { category: 'decor', family: 'Wall decor', kind: 'round_mirror', label: 'Brass round mirror', finishMode: 'fixed', defaultBounds: { width: 900, depth: 70, height: 900 } },
  { category: 'decor', family: 'Objects', kind: 'candle_holder', label: 'Brass candle trio', finishMode: 'fixed', defaultBounds: { width: 420, depth: 220, height: 500 } },
  { category: 'decor', family: 'Objects', kind: 'decorative_bowl', label: 'Stone decorative bowl', finishMode: 'fixed', defaultBounds: { width: 500, depth: 500, height: 180 } },
  { category: 'decor', family: 'Planters', kind: 'bonsai', label: 'Bonsai planter', finishMode: 'fixed', defaultBounds: { width: 700, depth: 450, height: 750 } },
  { category: 'decor', family: 'Lighting', kind: 'table_lamp', label: 'Luxury table lamp', finishMode: 'fixed', defaultBounds: { width: 380, depth: 380, height: 650 } },
  { category: 'decor', family: 'Objects', kind: 'floor_sculpture', label: 'Abstract floor sculpture', finishMode: 'fixed', defaultBounds: { width: 600, depth: 600, height: 1600 } },
] as const;

const FURNITURE_KIND_SET = new Set<string>(FURNITURE_KINDS);
const ROTATIONS = new Set<number>([0, 90, 180, 270]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireFinite(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`Furniture ${field} must be a finite number.`);
  }
  return value;
}

function requirePositive(value: unknown, field: string): number {
  const parsed = requireFinite(value, field);
  if (parsed <= 0) {
    throw new RangeError(`Furniture ${field} must be greater than zero.`);
  }
  return parsed;
}

/** Only the recently authored realism-collection sofas were rejected. The
 * original sofa library, approved sourced sofas and their saved IDs stay. */
const RETIRED_SOFA_KINDS: readonly string[] = [
  'luxury_cloud_sofa', 'luxury_equal_sectional', 'luxury_crescent_sofa',
  'luxury_tuxedo_sofa', 'luxury_chaise_sofa', 'luxury_linen_corner',
  'luxury_leather_corner', 'luxury_low_corner', 'luxury_linen_two_seat',
  'luxury_club_two_seat', 'luxury_linen_three_seat', 'luxury_track_three_seat',
];
export const AVAILABLE_FURNITURE_CATALOG = FURNITURE_CATALOG.filter(entry =>
  !RETIRED_SOFA_KINDS.includes(entry.kind));

/** Keep catalogue grouping keys stable while using short visible room names. */
export function furnitureFamilyLabel(family: string): string {
  return family === 'Bathroom fixtures' ? 'Bathroom' : family;
}

export function getFurnitureCatalogEntry(
  kind: FurnitureKind,
): FurnitureCatalogEntry {
  const entry = FURNITURE_CATALOG.find((candidate) => candidate.kind === kind);
  if (!entry) throw new RangeError(`Unknown furniture kind: ${kind}`);
  return entry;
}

export function getInteriorDesign(id: InteriorDesignId): InteriorDesign {
  const design = INTERIOR_DESIGNS.find((candidate) => candidate.id === id);
  if (!design) throw new RangeError(`Unknown interior design: ${id}`);
  return design;
}

export function nextFurnitureId(items: readonly FurnitureItem[]): string {
  const highestSuffix = items.reduce((highest, item) => {
    const match = /^furniture-(\d+)$/.exec(item.id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `furniture-${String(highestSuffix + 1).padStart(3, '0')}`;
}

export function createFurnitureItem(
  kind: FurnitureKind,
  position: Point2D,
  existingItems: readonly FurnitureItem[],
  designId: InteriorDesignId = DEFAULT_INTERIOR_DESIGN_ID,
): FurnitureItem {
  const entry = getFurnitureCatalogEntry(kind);
  const x = requireFinite(position[0], 'position x');
  const y = requireFinite(position[1], 'position y');
  return {
    id: nextFurnitureId(existingItems),
    kind,
    designId,
    bounds: isTelevisionKind(kind)
      ? getTelevisionBounds(kind, 65)
      : { ...entry.defaultBounds },
    elevation: entry.defaultElevation ?? 0,
    position: [x, y],
    rotationDegrees: 0,
    playerCollision: false,
    ...(isTelevisionKind(kind) ? { screenSizeInches: 65 as TelevisionScreenSizeInches } : {}),
  };
}

export function parseFurnitureItems(value: unknown): readonly FurnitureItem[] {
  if (!Array.isArray(value)) {
    throw new TypeError('Project interiors must be an array.');
  }
  const ids = new Set<string>();
  return value.map((item, index) => {
    if (!isRecord(item) || !isRecord(item.bounds)) {
      throw new TypeError(`Furniture item ${index + 1} is invalid.`);
    }
    if (typeof item.id !== 'string' || item.id.length === 0 || ids.has(item.id)) {
      throw new TypeError(`Furniture item ${index + 1} must have a unique ID.`);
    }
    if (typeof item.kind !== 'string' || !FURNITURE_KIND_SET.has(item.kind)) {
      throw new TypeError(`Furniture item ${item.id} has an unsupported kind.`);
    }
    if (
      !Array.isArray(item.position) ||
      item.position.length !== 2
    ) {
      throw new TypeError(`Furniture item ${item.id} requires an x/y position.`);
    }
    const rotation = requireFinite(item.rotationDegrees, 'rotation');
    const elevation = item.elevation === undefined
      ? 0
      : requireFinite(item.elevation, 'elevation');
    if (elevation < 0) {
      throw new RangeError(`Furniture item ${item.id} elevation must be zero or greater.`);
    }
    if (!ROTATIONS.has(rotation)) {
      throw new RangeError(`Furniture item ${item.id} must use a quarter-turn rotation.`);
    }
    if (item.playerCollision !== false) {
      throw new TypeError(`Furniture item ${item.id} must use non-colliding MVP mode.`);
    }
    const screenSizeInches = item.screenSizeInches === undefined
      ? undefined
      : typeof item.screenSizeInches === 'number' &&
          TELEVISION_SCREEN_SIZES_INCHES.includes(item.screenSizeInches as TelevisionScreenSizeInches)
        ? item.screenSizeInches as TelevisionScreenSizeInches
        : null;
    if (screenSizeInches === null || (screenSizeInches !== undefined && !isTelevisionKind(item.kind as FurnitureKind))) {
      throw new TypeError(`Furniture item ${item.id} has an invalid television screen size.`);
    }
    ids.add(item.id);
    return {
      id: item.id,
      kind: item.kind as FurnitureKind,
      designId: typeof item.designId === 'string' && INTERIOR_DESIGN_IDS.includes(item.designId as InteriorDesignId)
        ? item.designId as InteriorDesignId
        : DEFAULT_INTERIOR_DESIGN_ID,
      bounds: {
        width: requirePositive(item.bounds.width, 'width'),
        depth: requirePositive(item.bounds.depth, 'depth'),
        height: requirePositive(item.bounds.height, 'height'),
      },
      elevation,
      position: [
        requireFinite(item.position[0], 'position x'),
        requireFinite(item.position[1], 'position y'),
      ],
      rotationDegrees: rotation as FurnitureRotation,
      playerCollision: false,
      ...(screenSizeInches === undefined ? {} : { screenSizeInches }),
    };
  });
}
