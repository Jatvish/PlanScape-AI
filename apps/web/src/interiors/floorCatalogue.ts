export type FlooringLayout =
  | "grid"
  | "offset"
  | "herringbone"
  | "chevron"
  | "continuous";
export type FlooringFinish = "matte" | "satin" | "polished";
export type FlooringCategory =
  | "Essentials"
  | "Wood"
  | "Marble & stone"
  | "Porcelain"
  | "Terrazzo & concrete";
export interface FlooringDesign {
  readonly id: string;
  readonly label: string;
  readonly category: FlooringCategory;
  readonly texture: string | null;
  readonly color: string;
  readonly wood: boolean;
  readonly widthMm: number;
  readonly lengthMm: number;
  readonly layout: FlooringLayout;
  readonly finish: FlooringFinish;
  readonly roughness: number;
  readonly normalStrength: number;
  readonly textureScaleMm: readonly [number, number];
  readonly groutMm: number;
  readonly groutColor: string;
}
const d = (
  id: string,
  label: string,
  category: FlooringCategory,
  texture: string | null,
  color: string,
  widthMm: number,
  lengthMm: number,
  layout: FlooringLayout,
  finish: FlooringFinish,
): FlooringDesign => ({
  id,
  label,
  category,
  texture,
  color,
  widthMm,
  lengthMm,
  layout,
  finish,
  wood: category === "Wood",
  roughness: category === "Wood" ? 0.64 : 0.75,
  normalStrength:
    category === "Wood" ? 0.25 : category === "Porcelain" ? 0.035 : 0.1,
  textureScaleMm: category === "Wood" ? [1600, 550] : [1800, 1800],
  groutMm: category === "Wood" ? 1 : 2,
  groutColor: category === "Wood" ? "#665644" : "#b5b0a7",
});
export const FLOOR_FINISH_DESIGNS: readonly FlooringDesign[] = [
  d(
    "default",
    "Original floor",
    "Essentials",
    null,
    "#c8b79c",
    600,
    600,
    "continuous",
    "matte",
  ),
  d(
    "plain-white",
    "Plain white",
    "Essentials",
    null,
    "#f5f4ef",
    600,
    600,
    "continuous",
    "matte",
  ),
  d(
    "wood-natural-oak",
    "Natural oak planks",
    "Wood",
    "Wood049",
    "#ffffff",
    180,
    1200,
    "offset",
    "satin",
  ),
  d(
    "wood-light-oak",
    "Light oak planks",
    "Wood",
    "Wood049",
    "#f5edda",
    160,
    1120,
    "offset",
    "matte",
  ),
  d(
    "wood-walnut",
    "Dark walnut planks",
    "Wood",
    "Wood048",
    "#9d7963",
    180,
    1440,
    "offset",
    "satin",
  ),
  d(
    "wood-teak",
    "Warm teak planks",
    "Wood",
    "Wood048",
    "#d7a76c",
    150,
    1200,
    "offset",
    "satin",
  ),
  d(
    "wood-brown",
    "Natural brown planks",
    "Wood",
    "Wood048",
    "#e2c3a2",
    180,
    1260,
    "offset",
    "matte",
  ),
  d(
    "wood-herringbone",
    "Oak herringbone",
    "Wood",
    "Wood049",
    "#ffffff",
    120,
    600,
    "herringbone",
    "satin",
  ),
  d(
    "wood-chevron",
    "Oak chevron",
    "Wood",
    "Wood049",
    "#e6ceaa",
    120,
    600,
    "chevron",
    "satin",
  ),
  d(
    "wood-wide",
    "Wide oak boards",
    "Wood",
    "Wood049",
    "#f2e2c9",
    260,
    2080,
    "offset",
    "matte",
  ),
  d(
    "stone-italian",
    "White Italian-style marble",
    "Marble & stone",
    "Marble012",
    "#ffffff",
    900,
    900,
    "grid",
    "polished",
  ),
  d(
    "stone-calacatta",
    "Calacatta-style marble",
    "Marble & stone",
    "Marble021",
    "#fff8eb",
    900,
    1800,
    "grid",
    "polished",
  ),
  d(
    "stone-carrara",
    "Carrara-style marble",
    "Marble & stone",
    "Marble012",
    "#edf0f2",
    600,
    1200,
    "offset",
    "satin",
  ),
  d(
    "stone-beige",
    "Beige marble",
    "Marble & stone",
    "Marble021",
    "#dbc6a5",
    600,
    900,
    "grid",
    "polished",
  ),
  d(
    "stone-travertine",
    "Honed travertine",
    "Marble & stone",
    "Travertine001",
    "#ffffff",
    600,
    1200,
    "offset",
    "matte",
  ),
  d(
    "stone-dark",
    "Dark marble",
    "Marble & stone",
    "Marble006",
    "#ffffff",
    900,
    900,
    "grid",
    "polished",
  ),
  d(
    "stone-neutral",
    "Premium neutral stone",
    "Marble & stone",
    "Travertine001",
    "#d2c7b6",
    800,
    1200,
    "grid",
    "matte",
  ),
  d(
    "tile-white",
    "White porcelain",
    "Porcelain",
    null,
    "#efefea",
    600,
    600,
    "grid",
    "polished",
  ),
  d(
    "tile-beige",
    "Beige porcelain",
    "Porcelain",
    null,
    "#c9bda6",
    600,
    1200,
    "grid",
    "satin",
  ),
  d(
    "tile-grey",
    "Grey porcelain",
    "Porcelain",
    null,
    "#a3a6a5",
    600,
    600,
    "grid",
    "matte",
  ),
  d(
    "tile-large",
    "Large-format porcelain",
    "Porcelain",
    null,
    "#d8d6cd",
    914.4,
    1828.8,
    "grid",
    "satin",
  ),
  d(
    "tile-stone",
    "Stone-look porcelain",
    "Porcelain",
    "Travertine001",
    "#e6e0d6",
    600,
    1200,
    "offset",
    "matte",
  ),
  d(
    "tile-concrete",
    "Concrete-look porcelain",
    "Porcelain",
    "Concrete034",
    "#deddd6",
    600,
    1200,
    "grid",
    "matte",
  ),
  d(
    "floor-terrazzo",
    "Fine terrazzo",
    "Terrazzo & concrete",
    "Terrazzo001",
    "#ffffff",
    600,
    600,
    "grid",
    "satin",
  ),
  d(
    "floor-concrete",
    "Seamless concrete",
    "Terrazzo & concrete",
    "Concrete034",
    "#dad8d2",
    1000,
    1000,
    "continuous",
    "matte",
  ),
];
export const LEGACY_FLOOR_DESIGNS = [
  {
    id: "oak-plank",
    label: "Oak plank (legacy)",
    color: "#9a7655",
    roughness: 0.64,
  },
  {
    id: "travertine-tile",
    label: "Travertine tile (legacy)",
    color: "#b9ad94",
    roughness: 0.8,
  },
  {
    id: "charcoal-stone",
    label: "Charcoal stone (legacy)",
    color: "#48504d",
    roughness: 0.72,
  },
  {
    id: "warm-carpet",
    label: "Warm carpet (legacy)",
    color: "#8a715e",
    roughness: 1,
  },
  {
    id: "terrazzo",
    label: "Terrazzo (legacy)",
    color: "#c9c1b6",
    roughness: 0.75,
  },
] as const;
export function getFloorFinishDesign(id: string): FlooringDesign {
  const modern = FLOOR_FINISH_DESIGNS.find((item) => item.id === id);
  if (modern) return modern;
  const legacy = LEGACY_FLOOR_DESIGNS.find((item) => item.id === id);
  if (legacy) return { ...FLOOR_FINISH_DESIGNS[0], ...legacy };
  throw new RangeError(`Unknown flooring material: ${id}`);
}
