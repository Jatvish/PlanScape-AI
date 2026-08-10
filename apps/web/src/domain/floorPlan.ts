export type Millimetres = number;
export type Point2D = readonly [x: Millimetres, y: Millimetres];

export interface Building {
  readonly name: string;
  readonly defaultCeilingHeight: Millimetres;
}

export type SourceKind = 'fixture' | 'image' | 'pdf';
export type ScaleStatus = 'confirmed' | 'calibrated' | 'estimated' | 'unknown';

export interface PlanSource {
  readonly kind: SourceKind;
  readonly scaleStatus: ScaleStatus;
  readonly filename?: string;
  readonly pageIndex?: number;
  readonly scaleEvidence?: string;
}

export interface Wall {
  readonly id: string;
  readonly start: Point2D;
  readonly end: Point2D;
  readonly thickness: Millimetres;
  readonly height: Millimetres;
}

export interface Room {
  readonly id: string;
  readonly name: string;
  readonly polygon: readonly Point2D[];
  readonly floorElevation: Millimetres;
  readonly ceilingHeight?: Millimetres;
}

export interface WallOpening {
  readonly id: string;
  /** Optional architectural schedule code retained as source evidence. */
  readonly code?: string;
  readonly wallId: string;
  readonly offset: Millimetres;
  readonly width: Millimetres;
  readonly height: Millimetres;
  readonly sillHeight: Millimetres;
}

export type Door = WallOpening;
export type WindowOpening = WallOpening;
export type VentOpening = WallOpening;
/** A reviewed pass-through aperture. It is a wall gap, not a door asset. */
export type StructuralWallOpening = WallOpening;

export type DiagnosticSeverity = 'info' | 'warning' | 'error';

export interface Diagnostic {
  readonly severity: DiagnosticSeverity;
  readonly code: string;
  readonly message: string;
  readonly entityId: string | null;
}

export interface FloorPlan {
  readonly version: '1.0';
  readonly units: 'mm';
  readonly building: Building;
  readonly source: PlanSource;
  readonly walls: readonly Wall[];
  readonly rooms: readonly Room[];
  readonly doors: readonly Door[];
  readonly wallOpenings: readonly StructuralWallOpening[];
  readonly windows: readonly WindowOpening[];
  readonly vents: readonly VentOpening[];
  readonly diagnostics: readonly Diagnostic[];
}
