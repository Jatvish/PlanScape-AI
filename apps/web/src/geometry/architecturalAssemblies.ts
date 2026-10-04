import { mmToWorld } from './scale';
import type { StructuralOpeningTransform } from './wallSegmentation';
import type { WallTransform } from './wallTransform';

export type AssemblyMaterialKind =
  | 'door'
  | 'frame'
  | 'glass'
  | 'grille'
  | 'mainDoor'
  | 'safety';

export type ArchitecturalAssemblyKind =
  | 'doorFrame'
  | 'doorLeaf'
  | 'slidingFrame'
  | 'slidingPanel'
  | 'ventFrame'
  | 'ventSlat'
  | 'windowFrame'
  | 'windowGlazing';

export interface ArchitecturalAssemblyBox extends WallTransform {
  readonly assemblyKind: ArchitecturalAssemblyKind;
  readonly id: string;
  readonly materialKind: AssemblyMaterialKind;
  readonly sourceOpeningId: string;
}

export interface SlidingClearInterval {
  readonly endLocalX: number;
  readonly openingId: string;
  readonly startLocalX: number;
}

export interface ArchitecturalAssemblyLayout {
  readonly boxes: readonly ArchitecturalAssemblyBox[];
  readonly slidingClearIntervals: readonly SlidingClearInterval[];
}

export const PHASE_3B_FRAME_PROFILE_MM = 50;
export const PHASE_3B_FRAME_DEPTH_MM = 60;
export const PHASE_3B_GLAZING_DEPTH_MM = 12;
export const PHASE_3B_DOOR_LEAF_THICKNESS_MM = 40;
export const PHASE_3B_DOOR_OPEN_ANGLE_DEGREES = 85;
export const PHASE_3B_VENT_SLAT_COUNT = 4;

interface BoxParameters {
  readonly assemblyKind: ArchitecturalAssemblyKind;
  readonly dimensions: [number, number, number];
  readonly id: string;
  readonly localPosition: [number, number, number];
  readonly materialKind: AssemblyMaterialKind;
  readonly rotationOffset?: number;
}

function transformLocalPoint(
  opening: StructuralOpeningTransform,
  localPosition: readonly [number, number, number],
): [number, number, number] {
  const cosine = Math.cos(opening.rotationY);
  const sine = Math.sin(opening.rotationY);
  return [
    opening.position[0] + localPosition[0] * cosine + localPosition[2] * sine,
    opening.position[1] + localPosition[1],
    opening.position[2] - localPosition[0] * sine + localPosition[2] * cosine,
  ];
}

function createBox(
  opening: StructuralOpeningTransform,
  parameters: BoxParameters,
): ArchitecturalAssemblyBox {
  return {
    assemblyKind: parameters.assemblyKind,
    dimensions: parameters.dimensions,
    id: `${opening.openingId}:${parameters.id}`,
    materialKind: parameters.materialKind,
    position: transformLocalPoint(opening, parameters.localPosition),
    rotationY: opening.rotationY + (parameters.rotationOffset ?? 0),
    sourceOpeningId: opening.openingId,
  };
}

function createFourPartFrame(
  opening: StructuralOpeningTransform,
  kind: 'slidingFrame' | 'ventFrame' | 'windowFrame',
  profile: number,
  depth: number,
): readonly ArchitecturalAssemblyBox[] {
  const width = opening.dimensions[0];
  const height = opening.dimensions[1];
  return [
    createBox(opening, {
      assemblyKind: kind,
      dimensions: [profile, height, depth],
      id: `${kind}:left`,
      localPosition: [-(width - profile) / 2, 0, 0],
      materialKind: kind === 'ventFrame' ? 'grille' : 'frame',
    }),
    createBox(opening, {
      assemblyKind: kind,
      dimensions: [profile, height, depth],
      id: `${kind}:right`,
      localPosition: [(width - profile) / 2, 0, 0],
      materialKind: kind === 'ventFrame' ? 'grille' : 'frame',
    }),
    createBox(opening, {
      assemblyKind: kind,
      dimensions: [Math.max(width - 2 * profile, profile), profile, depth],
      id: `${kind}:top`,
      localPosition: [0, (height - profile) / 2, 0],
      materialKind: kind === 'ventFrame' ? 'grille' : 'frame',
    }),
    createBox(opening, {
      assemblyKind: kind,
      dimensions: [Math.max(width - 2 * profile, profile), profile, depth],
      id: `${kind}:bottom`,
      localPosition: [0, -(height - profile) / 2, 0],
      materialKind: kind === 'ventFrame' ? 'grille' : 'frame',
    }),
  ];
}

function createWindowAssembly(
  opening: StructuralOpeningTransform,
): readonly ArchitecturalAssemblyBox[] {
  const profile = mmToWorld(PHASE_3B_FRAME_PROFILE_MM);
  const depth = mmToWorld(PHASE_3B_FRAME_DEPTH_MM);
  const glazingDepth = mmToWorld(PHASE_3B_GLAZING_DEPTH_MM);
  const width = opening.dimensions[0];
  const height = opening.dimensions[1];
  const boxes = [...createFourPartFrame(opening, 'windowFrame', profile, depth)];

  if (width >= mmToWorld(1200)) {
    boxes.push(
      createBox(opening, {
        assemblyKind: 'windowFrame',
        dimensions: [profile, height - 2 * profile, depth],
        id: 'windowFrame:mullion',
        localPosition: [0, 0, 0],
        materialKind: 'frame',
      }),
    );
  }

  boxes.push(
    createBox(opening, {
      assemblyKind: 'windowGlazing',
      dimensions: [width - 2 * profile, height - 2 * profile, glazingDepth],
      id: 'windowGlazing:pane',
      localPosition: [0, 0, mmToWorld(8)],
      materialKind: 'glass',
    }),
  );
  return boxes;
}

function createVentAssembly(
  opening: StructuralOpeningTransform,
): readonly ArchitecturalAssemblyBox[] {
  const profile = mmToWorld(30);
  const depth = mmToWorld(35);
  const width = opening.dimensions[0];
  const height = opening.dimensions[1];
  const boxes = [...createFourPartFrame(opening, 'ventFrame', profile, depth)];
  const availableHeight = height - 2 * profile;
  const slatHeight = mmToWorld(20);

  for (let index = 0; index < PHASE_3B_VENT_SLAT_COUNT; index += 1) {
    const fraction = (index + 1) / (PHASE_3B_VENT_SLAT_COUNT + 1);
    boxes.push(
      createBox(opening, {
        assemblyKind: 'ventSlat',
        dimensions: [width - 2 * profile, slatHeight, depth],
        id: `ventSlat:${index}`,
        localPosition: [0, availableHeight / 2 - fraction * availableHeight, mmToWorld(8)],
        materialKind: 'grille',
      }),
    );
  }
  return boxes;
}

function createHingedDoorLeaf(
  opening: StructuralOpeningTransform,
  doorsOpen: boolean,
): ArchitecturalAssemblyBox {
  const edgeClearance = Math.min(mmToWorld(35), opening.dimensions[0] * 0.1);
  const topClearance = Math.min(mmToWorld(50), opening.dimensions[1] * 0.05);
  const leafWidth = opening.dimensions[0] - 2 * edgeClearance;
  const leafHeight = opening.dimensions[1] - topClearance;
  const swingRadians = doorsOpen
    ? -(PHASE_3B_DOOR_OPEN_ANGLE_DEGREES * Math.PI) / 180
    : 0;
  const hingeX = -opening.dimensions[0] / 2 + edgeClearance;
  const centreDistance = leafWidth / 2;

  return createBox(opening, {
    assemblyKind: 'doorLeaf',
    dimensions: [leafWidth, leafHeight, mmToWorld(PHASE_3B_DOOR_LEAF_THICKNESS_MM)],
    id: 'doorLeaf',
    localPosition: [
      hingeX + centreDistance * Math.cos(swingRadians),
      -topClearance / 2,
      -centreDistance * Math.sin(swingRadians),
    ],
    materialKind: opening.code === 'MDG' ? 'mainDoor' : 'door',
    rotationOffset: swingRadians,
  });
}

/** Three-part visual jamb; no threshold across a traversable doorway. */
function createHingedDoorFrame(opening: StructuralOpeningTransform): readonly ArchitecturalAssemblyBox[] {
  const [width, height, wallDepth] = opening.dimensions;
  const side = Math.min(mmToWorld(35), width * 0.1);
  const top = Math.min(mmToWorld(50), height * 0.05);
  const depth = wallDepth + mmToWorld(10);
  const materialKind = opening.code === 'MDG' ? 'mainDoor' : 'door';
  return [
    ...([-1, 1] as const).map(sign => createBox(opening, { assemblyKind: 'doorFrame', id: `doorFrame:${sign}`,
      dimensions: [side, height, depth], localPosition: [sign * (width - side) / 2, 0, 0], materialKind })),
    createBox(opening, { assemblyKind: 'doorFrame', id: 'doorFrame:top', dimensions: [width - 2 * side, top, depth],
      localPosition: [0, (height - top) / 2, 0], materialKind }),
  ];
}

function createSlidingAssembly(
  opening: StructuralOpeningTransform,
  doorsOpen: boolean,
): ArchitecturalAssemblyLayout {
  const profile = mmToWorld(PHASE_3B_FRAME_PROFILE_MM);
  const depth = mmToWorld(PHASE_3B_FRAME_DEPTH_MM);
  const width = opening.dimensions[0];
  const height = opening.dimensions[1];
  const panelWidth = (width - 2 * profile) * 0.46;
  const panelHeight = height - 2 * profile;
  const panelCentre = -width / 2 + profile + panelWidth / 2;
  const boxes = [...createFourPartFrame(opening, 'slidingFrame', profile, depth)];

  for (let index = 0; index < 2; index += 1) {
    boxes.push(
      createBox(opening, {
        assemblyKind: 'slidingPanel',
        dimensions: [panelWidth, panelHeight, mmToWorld(PHASE_3B_GLAZING_DEPTH_MM)],
        id: `slidingPanel:${index}`,
        localPosition: [
          doorsOpen
            ? panelCentre + index * mmToWorld(35)
            : index === 0 ? panelCentre : -panelCentre,
          0,
          mmToWorld(index * 22 - 11),
        ],
        materialKind: 'glass',
      }),
    );
  }

  return {
    boxes,
    slidingClearIntervals: doorsOpen ? [
      {
        openingId: opening.openingId,
        startLocalX: -width / 2 + profile + panelWidth + mmToWorld(35),
        endLocalX: width / 2 - profile,
      },
    ] : [],
  };
}

interface ArchitecturalAssemblyOptions {
  /** Visual leaf/panel state only; structural openings and physics are unchanged. */
  readonly doorsOpen?: boolean;
}

/** Pure visual derivation; structural openings and wall solids are never mutated. */
export function createArchitecturalAssemblyLayout(
  openings: readonly StructuralOpeningTransform[],
  { doorsOpen = true }: ArchitecturalAssemblyOptions = {},
): ArchitecturalAssemblyLayout {
  const boxes: ArchitecturalAssemblyBox[] = [];
  const slidingClearIntervals: SlidingClearInterval[] = [];

  for (const opening of openings) {
    if (opening.kind === 'wall_opening') {
      // A wall opening is intentionally empty. It has structural segmentation
      // but no door leaf, frame, or other visual assembly.
      continue;
    }
    if (opening.kind === 'window') {
      boxes.push(...createWindowAssembly(opening));
    } else if (opening.kind === 'vent') {
      boxes.push(...createVentAssembly(opening));
    } else if (opening.code?.startsWith('SLD')) {
      const sliding = createSlidingAssembly(opening, doorsOpen);
      boxes.push(...sliding.boxes);
      slidingClearIntervals.push(...sliding.slidingClearIntervals);
    } else if (opening.code !== 'OPEN') {
      boxes.push(...createHingedDoorFrame(opening));
      boxes.push(createHingedDoorLeaf(opening, doorsOpen));
    }
  }

  return { boxes, slidingClearIntervals };
}
