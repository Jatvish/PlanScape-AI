import type { Wall } from '../domain/floorPlan';

export const WALL_FINISH_IDS = [
  'warm_ivory_paint',
  'soft_sage_paint',
  'charcoal_paint',
  'venetian_plaster',
  'linen_wallpaper',
  'geometric_wallpaper',
  'travertine_slab',
  'white_marble',
  'oak_panels',
  'fluted_walnut',
  'polished_concrete',
  'terracotta_texture',
  'alabaster_paint',
  'midnight_blue_paint',
  'forest_green_paint',
  'muted_clay_paint',
  'warm_greige_paint',
  'cloud_limewash',
  'champagne_silk_wallpaper',
  'art_deco_wallpaper',
  'botanical_wallpaper',
  'black_marble',
  'verde_marble',
  'bookmatched_onyx',
  'smoked_oak_panels',
  'ash_slatted_panels',
  'brushed_brass_panels',
  'quilted_leather_panels',
  'ribbed_oak_relief',
  'carved_walnut_arches',
  'chevron_oak_inlay',
  'coffered_ash_panels',
  'scalloped_teak_panels',
  'live_edge_walnut_cladding',
  'woven_cane_panels',
  'charred_timber_relief',
] as const;

export type WallFinishId = (typeof WALL_FINISH_IDS)[number];
export type WallFinishPattern =
  | 'botanical'
  | 'fluted'
  | 'geometric'
  | 'linen'
  | 'marble'
  | 'metal'
  | 'plaster'
  | 'quilted'
  | 'solid'
  | 'stone'
  | 'wood';
export type WallFinishRelief =
  | 'arched'
  | 'chevron'
  | 'coffered'
  | 'planked'
  | 'ribbed'
  | 'scalloped'
  | 'woven';

export interface WallFinishDesign {
  readonly id: WallFinishId;
  readonly label: string;
  readonly pattern: WallFinishPattern;
  readonly primary: string;
  readonly relief?: WallFinishRelief;
  readonly secondary: string;
}

export const WALL_FINISH_DESIGNS: readonly WallFinishDesign[] = [
  { id: 'warm_ivory_paint', label: 'Warm ivory paint', pattern: 'solid', primary: '#d8d0c0', secondary: '#ede8de' },
  { id: 'soft_sage_paint', label: 'Soft sage paint', pattern: 'solid', primary: '#87998c', secondary: '#b6c0b7' },
  { id: 'charcoal_paint', label: 'Charcoal paint', pattern: 'solid', primary: '#343b3a', secondary: '#59615f' },
  { id: 'venetian_plaster', label: 'Venetian plaster', pattern: 'plaster', primary: '#c6b8a2', secondary: '#e0d6c7' },
  { id: 'linen_wallpaper', label: 'Linen wallpaper', pattern: 'linen', primary: '#b9ad98', secondary: '#d2c8b7' },
  { id: 'geometric_wallpaper', label: 'Geometric wallpaper', pattern: 'geometric', primary: '#243d38', secondary: '#bd9e62' },
  { id: 'travertine_slab', label: 'Travertine slab', pattern: 'stone', primary: '#a99a80', secondary: '#d0c3aa' },
  { id: 'white_marble', label: 'White marble', pattern: 'marble', primary: '#d7d5cf', secondary: '#8e9794' },
  { id: 'oak_panels', label: 'Oak wall panels', pattern: 'wood', primary: '#8b6544', secondary: '#b68b61' },
  { id: 'fluted_walnut', label: 'Fluted walnut', pattern: 'fluted', primary: '#4b3024', relief: 'ribbed', secondary: '#78523a' },
  { id: 'polished_concrete', label: 'Polished concrete', pattern: 'plaster', primary: '#858783', secondary: '#b1b2ad' },
  { id: 'terracotta_texture', label: 'Terracotta texture', pattern: 'stone', primary: '#87513f', secondary: '#b9755b' },
  { id: 'alabaster_paint', label: 'Alabaster paint', pattern: 'solid', primary: '#e2ddd1', secondary: '#f5f1e8' },
  { id: 'midnight_blue_paint', label: 'Midnight blue paint', pattern: 'solid', primary: '#172735', secondary: '#304758' },
  { id: 'forest_green_paint', label: 'Forest green paint', pattern: 'solid', primary: '#263f35', secondary: '#4a6557' },
  { id: 'muted_clay_paint', label: 'Muted clay paint', pattern: 'solid', primary: '#9b6859', secondary: '#c18b78' },
  { id: 'warm_greige_paint', label: 'Warm greige paint', pattern: 'solid', primary: '#a59d90', secondary: '#cbc4b9' },
  { id: 'cloud_limewash', label: 'Cloud limewash', pattern: 'plaster', primary: '#c8c3b9', secondary: '#e6e1d8' },
  { id: 'champagne_silk_wallpaper', label: 'Champagne silk wallpaper', pattern: 'linen', primary: '#b9a47d', secondary: '#e0d1aa' },
  { id: 'art_deco_wallpaper', label: 'Art Deco wallpaper', pattern: 'geometric', primary: '#172d2b', secondary: '#c4a35d' },
  { id: 'botanical_wallpaper', label: 'Botanical wallpaper', pattern: 'botanical', primary: '#d7d4c4', secondary: '#4e6654' },
  { id: 'black_marble', label: 'Black marble', pattern: 'marble', primary: '#1d2020', secondary: '#a79d8a' },
  { id: 'verde_marble', label: 'Verde marble', pattern: 'marble', primary: '#24463d', secondary: '#bdc3aa' },
  { id: 'bookmatched_onyx', label: 'Bookmatched onyx', pattern: 'marble', primary: '#ad8052', secondary: '#ead2a8' },
  { id: 'smoked_oak_panels', label: 'Smoked oak panels', pattern: 'wood', primary: '#49382d', secondary: '#78604a' },
  { id: 'ash_slatted_panels', label: 'Ash slatted panels', pattern: 'fluted', primary: '#a78f70', relief: 'ribbed', secondary: '#d3bd99' },
  { id: 'brushed_brass_panels', label: 'Brushed brass panels', pattern: 'metal', primary: '#8c6c35', secondary: '#d5b76c' },
  { id: 'quilted_leather_panels', label: 'Quilted leather panels', pattern: 'quilted', primary: '#5a4033', secondary: '#8a6653' },
  { id: 'ribbed_oak_relief', label: 'Ribbed natural oak relief', pattern: 'wood', primary: '#8a6847', relief: 'ribbed', secondary: '#c19b6b' },
  { id: 'carved_walnut_arches', label: 'Carved walnut arches', pattern: 'wood', primary: '#493127', relief: 'arched', secondary: '#806047' },
  { id: 'chevron_oak_inlay', label: 'Chevron oak inlay', pattern: 'wood', primary: '#74543b', relief: 'chevron', secondary: '#b28b61' },
  { id: 'coffered_ash_panels', label: 'Coffered ash panels', pattern: 'wood', primary: '#a28d70', relief: 'coffered', secondary: '#d2bd9b' },
  { id: 'scalloped_teak_panels', label: 'Scalloped teak panels', pattern: 'wood', primary: '#694631', relief: 'scalloped', secondary: '#9d7050' },
  { id: 'live_edge_walnut_cladding', label: 'Uneven walnut cladding', pattern: 'wood', primary: '#3f2d24', relief: 'planked', secondary: '#71513c' },
  { id: 'woven_cane_panels', label: 'Woven cane wall panels', pattern: 'wood', primary: '#9e7950', relief: 'woven', secondary: '#d1ae79' },
  { id: 'charred_timber_relief', label: 'Charred timber relief', pattern: 'wood', primary: '#1d211f', relief: 'planked', secondary: '#454d48' },
] as const;

export type WallSurfaceSide = 'left' | 'right';
export type WallDividerOrientation = 'horizontal' | 'vertical';
export type WallFinishTool =
  | 'area'
  | 'divider_horizontal'
  | 'divider_vertical'
  | 'fill'
  | 'navigate';

export interface WallFinishRegion {
  readonly finishId: WallFinishId;
  readonly id: string;
  readonly side: WallSurfaceSide;
  readonly uEndMm: number;
  readonly uStartMm: number;
  readonly vEndMm: number;
  readonly vStartMm: number;
  readonly wallId: string;
}

export interface WallDivider {
  readonly id: string;
  readonly offsetMm: number;
  readonly orientation: WallDividerOrientation;
  readonly side: WallSurfaceSide;
  readonly wallId: string;
}

export interface WallFinishState {
  readonly dividers: readonly WallDivider[];
  readonly regions: readonly WallFinishRegion[];
}

export interface WallFinishSurfaceBounds {
  readonly uEndMm: number;
  readonly uStartMm: number;
}

export const EMPTY_WALL_FINISH_STATE: WallFinishState = {
  dividers: [],
  regions: [],
};

const FINISH_ID_SET = new Set<string>(WALL_FINISH_IDS);
const SURFACE_SIDE_SET = new Set<string>(['left', 'right']);
const DIVIDER_ORIENTATION_SET = new Set<string>(['horizontal', 'vertical']);
const MINIMUM_REGION_SIZE_MM = 25;
const MINIMUM_DIVIDER_EDGE_CLEARANCE_MM = 25;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${field} must be a finite number.`);
  }
  return value;
}

function wallLength(wall: Wall): number {
  return Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
}

function nextId(prefix: 'wall-divider' | 'wall-finish', ids: readonly string[]): string {
  const maximum = ids.reduce((highest, id) => {
    const match = /-(\d+)$/.exec(id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `${prefix}-${String(maximum + 1).padStart(3, '0')}`;
}

function assertSurfaceBounds(
  wall: Wall,
  uStartMm: number,
  uEndMm: number,
  vStartMm: number,
  vEndMm: number,
): void {
  const length = wallLength(wall);
  if (
    uStartMm < 0 || uEndMm > length || vStartMm < 0 || vEndMm > wall.height ||
    uEndMm - uStartMm < MINIMUM_REGION_SIZE_MM ||
    vEndMm - vStartMm < MINIMUM_REGION_SIZE_MM
  ) {
    throw new RangeError(`Wall finish region must fit inside wall "${wall.id}" and span at least ${MINIMUM_REGION_SIZE_MM} mm.`);
  }
}

function partitionInterval(
  coordinate: number,
  maximum: number,
  offsets: readonly number[],
): readonly [number, number] {
  const boundaries = [0, ...offsets.filter((offset) => offset > 0 && offset < maximum).sort((a, b) => a - b), maximum];
  const clamped = Math.min(Math.max(coordinate, 0), maximum);
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    if (clamped <= boundaries[index + 1]) return [boundaries[index], boundaries[index + 1]];
  }
  return [boundaries[boundaries.length - 2], maximum];
}

function partitionIntervalWithinBounds(
  coordinate: number,
  minimum: number,
  maximum: number,
  offsets: readonly number[],
): readonly [number, number] {
  const boundaries = [
    minimum,
    ...offsets.filter((offset) => offset > minimum && offset < maximum).sort((a, b) => a - b),
    maximum,
  ];
  const clamped = Math.min(Math.max(coordinate, minimum), maximum);
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    if (clamped <= boundaries[index + 1]) return [boundaries[index], boundaries[index + 1]];
  }
  return [boundaries[boundaries.length - 2], maximum];
}

function upsertRegion(state: WallFinishState, region: WallFinishRegion): WallFinishState {
  const matchingIndex = state.regions.findIndex((candidate) =>
    candidate.wallId === region.wallId &&
    candidate.side === region.side &&
    candidate.uStartMm === region.uStartMm &&
    candidate.uEndMm === region.uEndMm &&
    candidate.vStartMm === region.vStartMm &&
    candidate.vEndMm === region.vEndMm,
  );
  if (matchingIndex < 0) return { ...state, regions: [...state.regions, region] };
  return {
    ...state,
    regions: state.regions.map((candidate, index) =>
      index === matchingIndex ? { ...region, id: candidate.id } : candidate,
    ),
  };
}

function allActionIds(state: WallFinishState): readonly string[] {
  return [...state.regions.map(({ id }) => id), ...state.dividers.map(({ id }) => id)];
}

export function fillWallPartition(
  state: WallFinishState,
  wall: Wall,
  side: WallSurfaceSide,
  uMm: number,
  vMm: number,
  finishId: WallFinishId,
): WallFinishState {
  const relevant = state.dividers.filter((divider) => divider.wallId === wall.id && divider.side === side);
  const [uStartMm, uEndMm] = partitionInterval(
    uMm,
    wallLength(wall),
    relevant.filter((divider) => divider.orientation === 'vertical').map((divider) => divider.offsetMm),
  );
  const [vStartMm, vEndMm] = partitionInterval(
    vMm,
    wall.height,
    relevant.filter((divider) => divider.orientation === 'horizontal').map((divider) => divider.offsetMm),
  );
  assertSurfaceBounds(wall, uStartMm, uEndMm, vStartMm, vEndMm);
  return upsertRegion(state, {
    id: nextId('wall-finish', allActionIds(state)),
    wallId: wall.id,
    side,
    finishId,
    uStartMm,
    uEndMm,
    vStartMm,
    vEndMm,
  });
}

/**
 * Bucket fill for the visible vertical bay that was actually clicked. Unlike a
 * canonical-wall fill, this cannot jump across a door/window edge into a
 * distant solid belonging to the same long schema wall.
 */
export function fillVisibleWallBay(
  state: WallFinishState,
  wall: Wall,
  side: WallSurfaceSide,
  uMm: number,
  vMm: number,
  finishId: WallFinishId,
  bounds: WallFinishSurfaceBounds,
): WallFinishState {
  const length = wallLength(wall);
  const uMinimum = Math.max(0, bounds.uStartMm);
  const uMaximum = Math.min(length, bounds.uEndMm);
  if (!Number.isFinite(uMinimum) || !Number.isFinite(uMaximum) || uMaximum - uMinimum < MINIMUM_REGION_SIZE_MM) {
    throw new RangeError(`Visible wall bay must fit inside wall "${wall.id}" and span at least ${MINIMUM_REGION_SIZE_MM} mm.`);
  }
  const relevant = state.dividers.filter((divider) => divider.wallId === wall.id && divider.side === side);
  const [uStartMm, uEndMm] = partitionIntervalWithinBounds(
    uMm,
    uMinimum,
    uMaximum,
    relevant.filter((divider) => divider.orientation === 'vertical').map((divider) => divider.offsetMm),
  );
  const [vStartMm, vEndMm] = partitionInterval(
    vMm,
    wall.height,
    relevant.filter((divider) => divider.orientation === 'horizontal').map((divider) => divider.offsetMm),
  );
  assertSurfaceBounds(wall, uStartMm, uEndMm, vStartMm, vEndMm);
  return upsertRegion(state, {
    id: nextId('wall-finish', allActionIds(state)),
    wallId: wall.id,
    side,
    finishId,
    uStartMm,
    uEndMm,
    vStartMm,
    vEndMm,
  });
}

export function addWallFinishArea(
  state: WallFinishState,
  wall: Wall,
  side: WallSurfaceSide,
  first: readonly [uMm: number, vMm: number],
  second: readonly [uMm: number, vMm: number],
  finishId: WallFinishId,
): WallFinishState {
  const length = wallLength(wall);
  const uStartMm = Math.max(0, Math.min(first[0], second[0]));
  const uEndMm = Math.min(length, Math.max(first[0], second[0]));
  const vStartMm = Math.max(0, Math.min(first[1], second[1]));
  const vEndMm = Math.min(wall.height, Math.max(first[1], second[1]));
  assertSurfaceBounds(wall, uStartMm, uEndMm, vStartMm, vEndMm);
  return upsertRegion(state, {
    id: nextId('wall-finish', allActionIds(state)),
    wallId: wall.id,
    side,
    finishId,
    uStartMm,
    uEndMm,
    vStartMm,
    vEndMm,
  });
}

export function addWallDivider(
  state: WallFinishState,
  wall: Wall,
  side: WallSurfaceSide,
  orientation: WallDividerOrientation,
  offsetMm: number,
): WallFinishState {
  const maximum = orientation === 'vertical' ? wallLength(wall) : wall.height;
  const clamped = Math.min(maximum - MINIMUM_DIVIDER_EDGE_CLEARANCE_MM, Math.max(MINIMUM_DIVIDER_EDGE_CLEARANCE_MM, offsetMm));
  if (!Number.isFinite(clamped) || maximum <= MINIMUM_DIVIDER_EDGE_CLEARANCE_MM * 2) {
    throw new RangeError(`Wall "${wall.id}" is too small for a movable divider.`);
  }
  if (state.dividers.some((divider) =>
    divider.wallId === wall.id &&
    divider.side === side &&
    divider.orientation === orientation &&
    Math.abs(divider.offsetMm - clamped) < MINIMUM_DIVIDER_EDGE_CLEARANCE_MM,
  )) return state;
  return {
    ...state,
    dividers: [...state.dividers, {
      id: nextId('wall-divider', allActionIds(state)),
      wallId: wall.id,
      side,
      orientation,
      offsetMm: clamped,
    }],
  };
}

export function moveWallDivider(
  state: WallFinishState,
  wall: Wall,
  dividerId: string,
  offsetMm: number,
): WallFinishState {
  const divider = state.dividers.find(({ id }) => id === dividerId);
  if (!divider || divider.wallId !== wall.id) return state;
  const maximum = divider.orientation === 'vertical' ? wallLength(wall) : wall.height;
  const peers = state.dividers
    .filter((candidate) =>
      candidate.id !== divider.id &&
      candidate.wallId === divider.wallId &&
      candidate.side === divider.side &&
      candidate.orientation === divider.orientation,
    )
    .map(({ offsetMm: offset }) => offset);
  const lower = Math.max(0, ...peers.filter((offset) => offset < divider.offsetMm));
  const upper = Math.min(maximum, ...peers.filter((offset) => offset > divider.offsetMm));
  const clamped = Math.min(
    upper - MINIMUM_DIVIDER_EDGE_CLEARANCE_MM,
    Math.max(lower + MINIMUM_DIVIDER_EDGE_CLEARANCE_MM, offsetMm),
  );
  const previousOffset = divider.offsetMm;
  return {
    regions: state.regions.map((region) => {
      if (region.wallId !== wall.id || region.side !== divider.side) return region;
      if (divider.orientation === 'vertical') {
        return {
          ...region,
          uStartMm: region.uStartMm === previousOffset ? clamped : region.uStartMm,
          uEndMm: region.uEndMm === previousOffset ? clamped : region.uEndMm,
        };
      }
      return {
        ...region,
        vStartMm: region.vStartMm === previousOffset ? clamped : region.vStartMm,
        vEndMm: region.vEndMm === previousOffset ? clamped : region.vEndMm,
      };
    }),
    dividers: state.dividers.map((candidate) => candidate.id === dividerId ? { ...candidate, offsetMm: clamped } : candidate),
  };
}

export function undoLastWallFinishAction(state: WallFinishState): WallFinishState {
  const actions = [
    ...state.regions.map((region) => ({ id: region.id, type: 'region' as const })),
    ...state.dividers.map((divider) => ({ id: divider.id, type: 'divider' as const })),
  ].sort((first, second) => {
    const a = Number(first.id.match(/(\d+)$/)?.[1] ?? 0);
    const b = Number(second.id.match(/(\d+)$/)?.[1] ?? 0);
    return b - a;
  });
  const last = actions[0];
  if (!last) return state;
  return last.type === 'region'
    ? { ...state, regions: state.regions.filter(({ id }) => id !== last.id) }
    : { ...state, dividers: state.dividers.filter(({ id }) => id !== last.id) };
}

export function getWallFinishDesign(id: WallFinishId): WallFinishDesign {
  const design = WALL_FINISH_DESIGNS.find((candidate) => candidate.id === id);
  if (!design) throw new RangeError(`Unknown wall finish: ${id}`);
  return design;
}

export function parseWallFinishState(value: unknown): WallFinishState {
  if (value === undefined) return EMPTY_WALL_FINISH_STATE;
  if (!isRecord(value) || !Array.isArray(value.regions) || !Array.isArray(value.dividers)) {
    throw new TypeError('Wall finishes require region and divider arrays.');
  }
  const regions = value.regions.map((candidate, index): WallFinishRegion => {
    if (!isRecord(candidate) || typeof candidate.id !== 'string' || typeof candidate.wallId !== 'string') {
      throw new TypeError(`Wall finish region ${index} is invalid.`);
    }
    if (!SURFACE_SIDE_SET.has(String(candidate.side)) || !FINISH_ID_SET.has(String(candidate.finishId))) {
      throw new TypeError(`Wall finish region ${candidate.id} has an unsupported side or finish.`);
    }
    const region = {
      id: candidate.id,
      wallId: candidate.wallId,
      side: candidate.side as WallSurfaceSide,
      finishId: candidate.finishId as WallFinishId,
      uStartMm: finite(candidate.uStartMm, 'uStartMm'),
      uEndMm: finite(candidate.uEndMm, 'uEndMm'),
      vStartMm: finite(candidate.vStartMm, 'vStartMm'),
      vEndMm: finite(candidate.vEndMm, 'vEndMm'),
    };
    if (region.uStartMm < 0 || region.vStartMm < 0 || region.uEndMm <= region.uStartMm || region.vEndMm <= region.vStartMm) {
      throw new RangeError(`Wall finish region ${candidate.id} has invalid bounds.`);
    }
    return region;
  });
  const dividers = value.dividers.map((candidate, index): WallDivider => {
    if (!isRecord(candidate) || typeof candidate.id !== 'string' || typeof candidate.wallId !== 'string') {
      throw new TypeError(`Wall divider ${index} is invalid.`);
    }
    if (!SURFACE_SIDE_SET.has(String(candidate.side)) || !DIVIDER_ORIENTATION_SET.has(String(candidate.orientation))) {
      throw new TypeError(`Wall divider ${candidate.id} has an unsupported side or orientation.`);
    }
    const offsetMm = finite(candidate.offsetMm, 'offsetMm');
    if (offsetMm <= 0) throw new RangeError(`Wall divider ${candidate.id} offset must be positive.`);
    return {
      id: candidate.id,
      wallId: candidate.wallId,
      side: candidate.side as WallSurfaceSide,
      orientation: candidate.orientation as WallDividerOrientation,
      offsetMm,
    };
  });
  const ids = [...regions.map(({ id }) => id), ...dividers.map(({ id }) => id)];
  if (new Set(ids).size !== ids.length) throw new RangeError('Wall finish identifiers must be unique.');
  return { regions, dividers };
}

export function validateWallFinishStateForWalls(
  state: WallFinishState,
  walls: readonly Wall[],
): WallFinishState {
  const wallsById = new Map(walls.map((wall) => [wall.id, wall]));
  for (const region of state.regions) {
    const wall = wallsById.get(region.wallId);
    if (!wall) throw new RangeError(`Wall finish region ${region.id} references unknown wall "${region.wallId}".`);
    assertSurfaceBounds(wall, region.uStartMm, region.uEndMm, region.vStartMm, region.vEndMm);
  }
  for (const divider of state.dividers) {
    const wall = wallsById.get(divider.wallId);
    if (!wall) throw new RangeError(`Wall divider ${divider.id} references unknown wall "${divider.wallId}".`);
    const maximum = divider.orientation === 'vertical' ? wallLength(wall) : wall.height;
    if (divider.offsetMm < MINIMUM_DIVIDER_EDGE_CLEARANCE_MM || divider.offsetMm > maximum - MINIMUM_DIVIDER_EDGE_CLEARANCE_MM) {
      throw new RangeError(`Wall divider ${divider.id} lies outside wall "${divider.wallId}" bounds.`);
    }
  }
  return state;
}
