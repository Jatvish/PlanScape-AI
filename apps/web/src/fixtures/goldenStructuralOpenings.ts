import type {
  GoldenOpeningStatus,
  GoldenTopologyConfidence,
  GoldenWallOrientation,
} from './goldenTopology';

export type GoldenWindowVentKind = 'window' | 'vent';
export type GoldenWallSide = 'east' | 'north' | 'south' | 'west';

export interface GoldenWindowVentGeometry {
  readonly height: number;
  readonly openingStart: number;
  readonly orientation: GoldenWallOrientation;
  readonly sillHeight: number;
  readonly wallCoordinate: number;
  readonly width: number;
}

export interface GoldenWindowVentInventoryEntry {
  readonly architecturalCode: string;
  readonly associatedSpaceIds: readonly string[];
  readonly existenceConfidence: GoldenTopologyConfidence;
  readonly geometry?: GoldenWindowVentGeometry;
  readonly heightConfidence: GoldenTopologyConfidence;
  readonly id: string;
  readonly kind: GoldenWindowVentKind;
  readonly notes: string;
  readonly offsetConfidence: GoldenTopologyConfidence;
  readonly parentWallCandidate: string;
  readonly sillConfidence: GoldenTopologyConfidence;
  readonly status: GoldenOpeningStatus;
  readonly wallSide: GoldenWallSide;
  readonly widthConfidence: GoldenTopologyConfidence;
}

const ESTIMATED_WINDOW = {
  existenceConfidence: 'EXACT',
  heightConfidence: 'ESTIMATED',
  kind: 'window',
  offsetConfidence: 'ESTIMATED',
  sillConfidence: 'ESTIMATED',
  status: 'IMPLEMENTED',
  widthConfidence: 'ESTIMATED',
} as const;

const ESTIMATED_VENT = {
  existenceConfidence: 'EXACT',
  heightConfidence: 'ESTIMATED',
  kind: 'vent',
  offsetConfidence: 'ESTIMATED',
  sillConfidence: 'ESTIMATED',
  status: 'IMPLEMENTED',
  widthConfidence: 'ESTIMATED',
} as const;

/**
 * PDF-backed inventory. Existence and code are transcribed from the visible
 * architectural annotation; all numeric aperture geometry is an explicit
 * deterministic estimate because the supplied sheet has no window schedule.
 */
export const goldenWindowInventory: readonly GoldenWindowVentInventoryEntry[] = [
  {
    ...ESTIMATED_WINDOW,
    id: 'window_bed_1_north_w1',
    architecturalCode: 'W1',
    associatedSpaceIds: ['room_bed_1', 'exterior_north'],
    parentWallCandidate: 'north facade centerline y=-125 mm',
    wallSide: 'north',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: -125,
      openingStart: 1335,
      width: 1600,
      sillHeight: 900,
      height: 1200,
    },
    notes: 'Centered estimate for the clearly marked W1 on Bed Room 1 north wall.',
  },
  {
    ...ESTIMATED_WINDOW,
    id: 'window_bed_1_west_w4',
    architecturalCode: 'W4',
    associatedSpaceIds: ['room_bed_1', 'exterior_west'],
    parentWallCandidate: 'west facade centerline x=-125 mm, Bed Room 1 span',
    wallSide: 'west',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: -125,
      openingStart: 2250,
      width: 900,
      sillHeight: 1100,
      height: 1000,
    },
    notes: 'Offset follows the lower-half W4 symbol visible on the west facade.',
  },
  {
    ...ESTIMATED_WINDOW,
    id: 'window_bed_3_north_w1',
    architecturalCode: 'W1',
    associatedSpaceIds: ['room_bed_3', 'exterior_north'],
    parentWallCandidate: 'north facade centerline y=-125 mm, Bed Room 3 span',
    wallSide: 'north',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: -125,
      openingStart: 7042.5,
      width: 1600,
      sillHeight: 900,
      height: 1200,
    },
    notes: 'Centered estimate for the clearly marked W1 on Bed Room 3 north wall.',
  },
  {
    ...ESTIMATED_WINDOW,
    id: 'window_drawing_north_w1',
    architecturalCode: 'W1',
    associatedSpaceIds: ['room_drawing', 'exterior_north'],
    parentWallCandidate: 'north facade centerline y=-125 mm, Drawing span',
    wallSide: 'north',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: -125,
      openingStart: 10870,
      width: 1600,
      sillHeight: 900,
      height: 1200,
    },
    notes: 'Centered estimate for the clearly marked W1 on the Drawing north wall.',
  },
  {
    ...ESTIMATED_WINDOW,
    id: 'window_master_bed_west_w1',
    architecturalCode: 'W1',
    associatedSpaceIds: ['room_master_bed', 'exterior_west'],
    parentWallCandidate: 'west facade centerline x=-125 mm, Master Bed span',
    wallSide: 'west',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: -125,
      openingStart: 13950,
      width: 1600,
      sillHeight: 900,
      height: 1200,
    },
    notes: 'Estimated W1 placement follows the visible Master Bedroom west-wall symbol.',
  },
  {
    ...ESTIMATED_WINDOW,
    id: 'window_study_east_w4',
    architecturalCode: 'W4',
    associatedSpaceIds: ['room_study', 'exterior_east'],
    parentWallCandidate: 'east facade centerline x=13775 mm, Study span',
    wallSide: 'east',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 13775,
      openingStart: 9865,
      width: 900,
      sillHeight: 1100,
      height: 1000,
    },
    notes: 'Centered estimate for the clearly marked W4 on the Study east wall.',
  },
  {
    ...ESTIMATED_WINDOW,
    id: 'window_store_east_w6',
    architecturalCode: 'W6',
    associatedSpaceIds: ['room_store', 'exterior_east'],
    parentWallCandidate: 'east facade centerline x=13875 mm, Store span',
    wallSide: 'east',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 13875,
      openingStart: 12030,
      width: 600,
      sillHeight: 1200,
      height: 900,
    },
    notes: 'Centered small-window estimate for the clearly marked Store W6.',
  },
  {
    ...ESTIMATED_WINDOW,
    id: 'window_kitchen_east_kw',
    architecturalCode: 'KW',
    associatedSpaceIds: ['room_kitchen', 'exterior_east'],
    parentWallCandidate: 'east facade centerline x=13775 mm, Kitchen span',
    wallSide: 'east',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 13775,
      openingStart: 13680,
      width: 1200,
      sillHeight: 1200,
      height: 900,
    },
    notes: 'Upper-half placement follows the clearly marked Kitchen KW symbol.',
  },
  {
    id: 'window_common_lobby_w7',
    architecturalCode: 'W7',
    associatedSpaceIds: ['external_service_lobby'],
    parentWallCandidate: 'common/service lobby wall outside the apartment inventory',
    wallSide: 'south',
    kind: 'window',
    existenceConfidence: 'EXACT',
    offsetConfidence: 'ESTIMATED',
    widthConfidence: 'ESTIMATED',
    sillConfidence: 'ESTIMATED',
    heightConfidence: 'ESTIMATED',
    status: 'UNSUPPORTED',
    notes: 'W7 is visible in common lobby architecture that has no canonical apartment wall; no wall or opening is invented.',
  },
];

export const goldenVentInventory: readonly GoldenWindowVentInventoryEntry[] = [
  {
    ...ESTIMATED_VENT,
    id: 'vent_toilet_3_north_v1',
    architecturalCode: 'V1',
    associatedSpaceIds: ['room_toilet_3', 'exterior_north'],
    parentWallCandidate: 'north facade centerline y=-125 mm, Toilet 3 span',
    wallSide: 'north',
    geometry: {
      orientation: 'horizontal',
      wallCoordinate: -125,
      openingStart: 4957.5,
      width: 450,
      sillHeight: 2100,
      height: 450,
    },
    notes: 'V1 exists in the source-visible Toilet 3 facade projection; the rectangular fixture maps it to the canonical north wall.',
  },
  {
    ...ESTIMATED_VENT,
    id: 'vent_toilet_1_west_v',
    architecturalCode: 'V',
    associatedSpaceIds: ['room_toilet_1', 'exterior_west'],
    parentWallCandidate: 'west facade centerline x=-125 mm, Toilet 1 span',
    wallSide: 'west',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: -125,
      openingStart: 4247.5,
      width: 450,
      sillHeight: 2100,
      height: 450,
    },
    notes: 'Centered high-level estimate for the clearly marked Toilet 1 V opening.',
  },
  {
    ...ESTIMATED_VENT,
    id: 'vent_toilet_2_west_v',
    architecturalCode: 'V',
    associatedSpaceIds: ['room_toilet_2', 'exterior_west'],
    parentWallCandidate: 'west facade centerline x=-125 mm, Toilet 2 span',
    wallSide: 'west',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: -125,
      openingStart: 9500,
      width: 450,
      sillHeight: 2100,
      height: 450,
    },
    notes: 'Centered high-level estimate for the clearly marked Toilet 2 V opening.',
  },
  {
    ...ESTIMATED_VENT,
    id: 'vent_master_toilet_west_v',
    architecturalCode: 'V',
    associatedSpaceIds: ['room_master_toilet', 'exterior_west'],
    parentWallCandidate: 'west facade centerline x=-125 mm, Master Toilet span',
    wallSide: 'west',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: -125,
      openingStart: 11405,
      width: 450,
      sillHeight: 2100,
      height: 450,
    },
    notes: 'Centered high-level estimate for the clearly marked Master Toilet V opening.',
  },
  {
    ...ESTIMATED_VENT,
    id: 'vent_maid_toilet_east_v',
    architecturalCode: 'V',
    associatedSpaceIds: ['room_maid_toilet', 'exterior_service_side'],
    parentWallCandidate: 'east facade centerline x=13725 mm, Maid Toilet span',
    wallSide: 'east',
    geometry: {
      orientation: 'vertical',
      wallCoordinate: 13725,
      openingStart: 8300,
      width: 450,
      sillHeight: 2100,
      height: 450,
    },
    notes: 'High-level estimate for the visible V beside M. Toilet; it shares the canonical facade wall with the service door without overlap.',
  },
  {
    id: 'vent_utility_exhaust_above',
    architecturalCode: 'EXHAUST ABOVE',
    associatedSpaceIds: ['room_utility'],
    parentWallCandidate: 'utility wet-area facade/ceiling condition',
    wallSide: 'east',
    kind: 'vent',
    existenceConfidence: 'EXACT',
    offsetConfidence: 'ESTIMATED',
    widthConfidence: 'ESTIMATED',
    sillConfidence: 'ESTIMATED',
    heightConfidence: 'ESTIMATED',
    status: 'AMBIGUOUS',
    notes: 'The note is visible, but the sheet does not prove a rectangular wall aperture rather than overhead equipment; Phase 3A does not invent one.',
  },
];

export const goldenWindowVentInventory = [
  ...goldenWindowInventory,
  ...goldenVentInventory,
] as const;
