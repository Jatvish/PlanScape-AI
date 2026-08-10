import type { Point2D } from '../domain/floorPlan';

export const FURNITURE_KINDS = [
  'single_bed',
  'double_bed',
  'sofa',
  'chair',
  'table',
  'wardrobe',
  'cabinet',
] as const;

export type FurnitureKind = (typeof FURNITURE_KINDS)[number];
export type FurnitureRotation = 0 | 90 | 180 | 270;

export interface FurnitureBoundsMm {
  readonly depth: number;
  readonly height: number;
  readonly width: number;
}

export interface FurnitureItem {
  readonly bounds: FurnitureBoundsMm;
  readonly id: string;
  readonly kind: FurnitureKind;
  readonly playerCollision: false;
  readonly position: Point2D;
  readonly rotationDegrees: FurnitureRotation;
}

export interface FurnitureCatalogEntry {
  readonly defaultBounds: FurnitureBoundsMm;
  readonly kind: FurnitureKind;
  readonly label: string;
}

export const FURNITURE_CATALOG: readonly FurnitureCatalogEntry[] = [
  {
    kind: 'single_bed',
    label: 'Single bed',
    defaultBounds: { width: 1000, depth: 2000, height: 650 },
  },
  {
    kind: 'double_bed',
    label: 'Double bed',
    defaultBounds: { width: 1600, depth: 2000, height: 650 },
  },
  {
    kind: 'sofa',
    label: 'Sofa',
    defaultBounds: { width: 2100, depth: 900, height: 850 },
  },
  {
    kind: 'chair',
    label: 'Chair',
    defaultBounds: { width: 500, depth: 550, height: 900 },
  },
  {
    kind: 'table',
    label: 'Table',
    defaultBounds: { width: 1400, depth: 800, height: 750 },
  },
  {
    kind: 'wardrobe',
    label: 'Wardrobe',
    defaultBounds: { width: 1800, depth: 600, height: 2100 },
  },
  {
    kind: 'cabinet',
    label: 'Cabinet',
    defaultBounds: { width: 1200, depth: 450, height: 900 },
  },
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

export function getFurnitureCatalogEntry(
  kind: FurnitureKind,
): FurnitureCatalogEntry {
  const entry = FURNITURE_CATALOG.find((candidate) => candidate.kind === kind);
  if (!entry) throw new RangeError(`Unknown furniture kind: ${kind}`);
  return entry;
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
): FurnitureItem {
  const entry = getFurnitureCatalogEntry(kind);
  const x = requireFinite(position[0], 'position x');
  const y = requireFinite(position[1], 'position y');
  return {
    id: nextFurnitureId(existingItems),
    kind,
    bounds: { ...entry.defaultBounds },
    position: [x, y],
    rotationDegrees: 0,
    playerCollision: false,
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
    if (!ROTATIONS.has(rotation)) {
      throw new RangeError(`Furniture item ${item.id} must use a quarter-turn rotation.`);
    }
    if (item.playerCollision !== false) {
      throw new TypeError(`Furniture item ${item.id} must use non-colliding MVP mode.`);
    }
    ids.add(item.id);
    return {
      id: item.id,
      kind: item.kind as FurnitureKind,
      bounds: {
        width: requirePositive(item.bounds.width, 'width'),
        depth: requirePositive(item.bounds.depth, 'depth'),
        height: requirePositive(item.bounds.height, 'height'),
      },
      position: [
        requireFinite(item.position[0], 'position x'),
        requireFinite(item.position[1], 'position y'),
      ],
      rotationDegrees: rotation as FurnitureRotation,
      playerCollision: false,
    };
  });
}

