import type { TraversalSupportSurface } from '../geometry/traversalSupport';

export const GOLDEN_FLOOR_SEAM_TOLERANCE_MM = 50;

export const GOLDEN_FLOOR_VOID_CORRECTION_SUPPORT_IDS = [
  'floor_interstitial_service_junction',
  'floor_interstitial_wet_core_junction',
] as const;

/**
 * The room polygons remain exact-size rectangles. These small, explicit
 * support polygons close only audited traversal defects and are not rooms.
 */
export const goldenTraversalSupports = [
  {
    id: 'floor_seam_toilet3_bed3',
    name: 'Toilet 3 / Bed 3 floor seam connector',
    polygon: [
      [5970, 900],
      [6120, 900],
      [6120, 1700],
      [5970, 1700],
    ],
    floorElevation: 0,
    kind: 'floor-seam-connector',
    purpose:
      'Replaces the D2 threshold across the canonical 150 mm wall band; adjacent audited 25 mm strips use separate floor-wall supports.',
    replacesDoorThresholdId: 'door_toilet_3_to_bed_3',
    spawnAllowed: false,
  },
  {
    id: 'floor_wall_seam_toilet3_dress3',
    name: 'Toilet 3 / Dress 3 wall-face seam connector',
    polygon: [
      [5945, 0],
      [5970, 0],
      [5970, 3960],
      [5945, 3960],
    ],
    floorElevation: 0,
    kind: 'floor-wall-seam-connector',
    purpose:
      'Closes the audited 25 mm room-edge-to-wall-face strip on the Toilet 3 / Dress 3 side of the canonical partition.',
    spawnAllowed: false,
  },
  {
    id: 'floor_wall_seam_bed3',
    name: 'Bed 3 wall-face seam connector',
    polygon: [
      [6120, 0],
      [6145, 0],
      [6145, 3960],
      [6120, 3960],
    ],
    floorElevation: 0,
    kind: 'floor-wall-seam-connector',
    purpose:
      'Closes the audited 25 mm room-edge-to-wall-face strip on the Bed 3 side of the canonical partition.',
    spawnAllowed: false,
  },
  {
    id: 'floor_wall_seam_drawing_service',
    name: 'Drawing / Foyer service-wall seam connector',
    polygon: [
      [11220, 5490],
      [13650, 5490],
      [13650, 5520],
      [11220, 5520],
    ],
    floorElevation: 0,
    kind: 'floor-wall-seam-connector',
    purpose:
      'Closes the measured 30 mm Drawing/Foyer floor-edge-to-wall-face strip not already covered by the Powder approach floor.',
    spawnAllowed: false,
  },
  {
    id: 'floor_wall_seam_maid_service',
    name: 'Maid Room service-wall seam connector',
    polygon: [
      [11370, 5670],
      [13600, 5670],
      [13600, 5700],
      [11370, 5700],
    ],
    floorElevation: 0,
    kind: 'floor-wall-seam-connector',
    purpose:
      'Closes the measured 30 mm Maid Room floor-edge-to-wall-face strip on the opposite side of the same estimated partition.',
    spawnAllowed: false,
  },
  {
    id: 'floor_interstitial_service_junction',
    name: 'Powder approach / Maid service junction support',
    polygon: [
      [11220, 5670],
      [11370, 5670],
      [11370, 5700],
      [11220, 5700],
    ],
    floorElevation: 0,
    kind: 'interstitial-floor-support',
    purpose:
      'Closes the audited 150 x 30 mm interstitial slab strip at the Powder approach, Drawing service wall, and Maid Room junction.',
    spawnAllowed: false,
  },
  {
    id: 'floor_interstitial_wet_core_junction',
    name: 'West wet-core cross-junction support',
    polygon: [
      [2740, 10490],
      [2890, 10490],
      [2890, 10640],
      [2740, 10640],
    ],
    floorElevation: 0,
    kind: 'interstitial-floor-support',
    purpose:
      'Closes the audited 150 x 150 mm slab cell beneath the Toilet 2, Dress 2, Master Toilet, and Master Dress partition cross-junction.',
    spawnAllowed: false,
  },
] as const satisfies readonly TraversalSupportSurface[];
