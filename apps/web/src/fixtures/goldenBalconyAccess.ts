export type GoldenBalconyAccessStatus =
  | 'AMBIGUOUS'
  | 'CORRECTLY_IMPLEMENTED'
  | 'MISSING'
  | 'UNSUPPORTED'
  | 'WRONG_CONNECTION'
  | 'WRONG_OFFSET'
  | 'WRONG_PARENT_WALL';

export interface GoldenBalconyAccessEntry {
  readonly adjacentInteriorSpaceIds: readonly string[];
  readonly architecturalLabel: string;
  readonly currentImplementationStatus: GoldenBalconyAccessStatus;
  readonly currentImplementedOpeningId: string | null;
  readonly currentParentWall: string | null;
  readonly expectedAccessType: 'HINGED_DOOR' | 'SLIDING_DOOR';
  readonly expectedAccessWall: string;
  readonly spaceId: string;
  readonly visiblePdfOpeningCode: string | null;
}

/**
 * Source-audited against docs/references/vue_exact_measurements.pdf. The PDF
 * supports these four modeled exterior-space connections and no additional
 * modeled balcony connection clearly enough to add one responsibly.
 */
export const goldenBalconyAccessInventory = [
  {
    spaceId: 'room_balcony_west',
    architecturalLabel: 'West Balcony',
    adjacentInteriorSpaceIds: ['room_bed_2'],
    visiblePdfOpeningCode: 'SLD1',
    expectedAccessWall: 'shared Bed Room 2 / West Balcony vertical edge',
    expectedAccessType: 'SLIDING_DOOR',
    currentImplementedOpeningId: 'door_bed_2_to_balcony',
    currentParentWall: 'wall_v_n75_5460_8810',
    currentImplementationStatus: 'CORRECTLY_IMPLEMENTED',
  },
  {
    spaceId: 'room_balcony_master',
    architecturalLabel: 'Master Balcony',
    adjacentInteriorSpaceIds: ['room_master_bed'],
    visiblePdfOpeningCode: 'SLD2',
    expectedAccessWall: 'shared Master Bedroom / Master Balcony horizontal edge',
    expectedAccessType: 'SLIDING_DOOR',
    currentImplementedOpeningId: 'door_master_bed_to_balcony',
    currentParentWall: 'wall_h_16805_0_5340',
    currentImplementationStatus: 'CORRECTLY_IMPLEMENTED',
  },
  {
    spaceId: 'room_master_sitout',
    architecturalLabel: 'Sit-out',
    adjacentInteriorSpaceIds: ['room_dining'],
    visiblePdfOpeningCode: 'SLD1',
    expectedAccessWall: 'shared Dining / Sit-out horizontal edge',
    expectedAccessType: 'SLIDING_DOOR',
    currentImplementedOpeningId: 'door_dining_to_sitout',
    currentParentWall: 'wall_h_15930_5490_9540',
    currentImplementationStatus: 'CORRECTLY_IMPLEMENTED',
  },
  {
    spaceId: 'room_utility',
    architecturalLabel: 'Utility',
    adjacentInteriorSpaceIds: ['room_kitchen'],
    visiblePdfOpeningCode: 'D2',
    expectedAccessWall: 'shared Kitchen / Utility horizontal edge',
    expectedAccessType: 'HINGED_DOOR',
    currentImplementedOpeningId: 'door_kitchen_to_utility',
    currentParentWall: 'wall_h_16965_9690_13650',
    currentImplementationStatus: 'CORRECTLY_IMPLEMENTED',
  },
] as const satisfies readonly GoldenBalconyAccessEntry[];
