import type { Point2D } from '../domain/floorPlan';

export type GoldenExteriorEdgeClassification =
  | 'ACCESS_OPENING'
  | 'AMBIGUOUS'
  | 'CONNECTED_TO_BUILDING'
  | 'EXPOSED_EDGE'
  | 'STRUCTURAL_WALL';

export interface GoldenExteriorEdgeEntry {
  readonly accessOpeningId: string | null;
  readonly canonicalWallId: string;
  readonly classification: GoldenExteriorEdgeClassification;
  readonly id: string;
  readonly polygonEnd: Point2D;
  readonly polygonStart: Point2D;
  readonly side: 'bottom' | 'left' | 'right' | 'top';
  readonly spaceId: string;
}

/**
 * Every polygon edge of the four modeled semi-exterior spaces is classified
 * explicitly. Safety is generated only for EXPOSED_EDGE entries; it is never
 * inferred from an `external` flag or applied to an access-bearing edge.
 */
export const goldenExteriorEdgeInventory = [
  { id: 'west:top', spaceId: 'room_balcony_west', side: 'top', polygonStart: [-1680, 5460], polygonEnd: [-150, 5460], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_h_5335_n1680_n150', accessOpeningId: null },
  { id: 'west:right', spaceId: 'room_balcony_west', side: 'right', polygonStart: [-150, 5460], polygonEnd: [-150, 8810], classification: 'ACCESS_OPENING', canonicalWallId: 'wall_v_n75_5460_8810', accessOpeningId: 'door_bed_2_to_balcony' },
  { id: 'west:bottom', spaceId: 'room_balcony_west', side: 'bottom', polygonStart: [-150, 8810], polygonEnd: [-1680, 8810], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_h_8935_n1680_n150', accessOpeningId: null },
  { id: 'west:left', spaceId: 'room_balcony_west', side: 'left', polygonStart: [-1680, 8810], polygonEnd: [-1680, 5460], classification: 'EXPOSED_EDGE', canonicalWallId: 'wall_v_n1805_5460_8810', accessOpeningId: null },

  { id: 'master:top', spaceId: 'room_balcony_master', side: 'top', polygonStart: [0, 16880], polygonEnd: [5340, 16880], classification: 'ACCESS_OPENING', canonicalWallId: 'wall_h_16805_0_5340', accessOpeningId: 'door_master_bed_to_balcony' },
  { id: 'master:right', spaceId: 'room_balcony_master', side: 'right', polygonStart: [5340, 16880], polygonEnd: [5340, 18410], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_v_5415_16880_18610', accessOpeningId: null },
  { id: 'master:bottom', spaceId: 'room_balcony_master', side: 'bottom', polygonStart: [5340, 18410], polygonEnd: [0, 18410], classification: 'EXPOSED_EDGE', canonicalWallId: 'wall_h_18535_0_5340', accessOpeningId: null },
  { id: 'master:left', spaceId: 'room_balcony_master', side: 'left', polygonStart: [0, 18410], polygonEnd: [0, 16880], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_v_n125_16880_18410', accessOpeningId: null },

  { id: 'sitout:top', spaceId: 'room_master_sitout', side: 'top', polygonStart: [5490, 16005], polygonEnd: [9540, 16005], classification: 'ACCESS_OPENING', canonicalWallId: 'wall_h_15930_5490_9540', accessOpeningId: 'door_dining_to_sitout' },
  { id: 'sitout:right', spaceId: 'room_master_sitout', side: 'right', polygonStart: [9540, 16005], polygonEnd: [9540, 18610], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_v_9615_13080_18610', accessOpeningId: null },
  { id: 'sitout:bottom', spaceId: 'room_master_sitout', side: 'bottom', polygonStart: [9540, 18610], polygonEnd: [5490, 18610], classification: 'EXPOSED_EDGE', canonicalWallId: 'wall_h_18735_5490_9540', accessOpeningId: null },
  { id: 'sitout:left', spaceId: 'room_master_sitout', side: 'left', polygonStart: [5490, 18610], polygonEnd: [5490, 16005], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_v_5415_16880_18610', accessOpeningId: null },

  { id: 'utility:top', spaceId: 'room_utility', side: 'top', polygonStart: [9690, 17040], polygonEnd: [13650, 17040], classification: 'ACCESS_OPENING', canonicalWallId: 'wall_h_16965_9690_13650', accessOpeningId: 'door_kitchen_to_utility' },
  { id: 'utility:right', spaceId: 'room_utility', side: 'right', polygonStart: [13650, 17040], polygonEnd: [13650, 18370], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_v_13775_17040_18370', accessOpeningId: null },
  { id: 'utility:bottom', spaceId: 'room_utility', side: 'bottom', polygonStart: [13650, 18370], polygonEnd: [9690, 18370], classification: 'EXPOSED_EDGE', canonicalWallId: 'wall_h_18495_9690_13650', accessOpeningId: null },
  { id: 'utility:left', spaceId: 'room_utility', side: 'left', polygonStart: [9690, 18370], polygonEnd: [9690, 17040], classification: 'STRUCTURAL_WALL', canonicalWallId: 'wall_v_9615_13080_18610', accessOpeningId: null },
] as const satisfies readonly GoldenExteriorEdgeEntry[];

export const NO_EXTERIOR_EDGE_INVENTORY: readonly GoldenExteriorEdgeEntry[] = [];
