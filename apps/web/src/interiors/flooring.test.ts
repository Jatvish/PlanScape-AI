import { describe, expect, it } from "vitest";
import {
  FLOOR_FINISH_DESIGNS,
  LEGACY_FLOOR_DESIGNS,
  assignFloorFinish,
  defaultFlooringConfig,
  parseFloorFinishState,
  parseFlooringConfig,
  readFlooringDimension,
  rotateFlooring,
  validateFloorFinishState,
} from "./floorFinishTypes";
import { formatInteriorMeasurement } from "./interiorMeasurements";
import { sampleFloorPattern } from "./floorPattern";
import {
  createCatalogPlanProject,
  parsePlanScapeProject,
} from "../app/projectFile";
import { PLAN_CATALOG } from "../fixtures/planCatalog";
describe("Flooring Studio configuration", () => {
  it("retains precise millimetres through rounded feet/inches displays", () => {
    for (const mm of [120, 600, 914.4, 1828.8])
      expect(
        readFlooringDimension(
          formatInteriorMeasurement(mm, "ft_in"),
          mm,
          "ft_in",
        ),
      ).toBe(mm);
    expect(readFlooringDimension(`3'6"`, 600, "ft_in")).toBe(1066.8);
    expect(readFlooringDimension("invalid", 600, "mm")).toBeNull();
  });
  it("offers 25 curated designs, hides legacy IDs and validates every default", () => {
    expect(FLOOR_FINISH_DESIGNS).toHaveLength(25);
    expect(new Set(FLOOR_FINISH_DESIGNS.map((d) => d.id)).size).toBe(25);
    for (const d of FLOOR_FINISH_DESIGNS)
      expect(parseFlooringConfig(defaultFlooringConfig(d.id), d.id)).toEqual(
        defaultFlooringConfig(d.id),
      );
    for (const d of LEGACY_FLOOR_DESIGNS)
      expect(FLOOR_FINISH_DESIGNS.find((n) => n.id === d.id)).toBeUndefined();
  });
  it.each([0, -1, NaN, Infinity, 49, 6001])(
    "rejects invalid physical dimension %s",
    (widthMm) => {
      expect(() =>
        parseFlooringConfig(
          { ...defaultFlooringConfig("tile-white"), widthMm },
          "tile-white",
        ),
      ).toThrow();
    },
  );
  it("validates rotation, grout, colour, units, finish and layout at the boundary", () => {
    for (const patch of [
      { rotation: 45 },
      { groutMm: -1 },
      { groutMm: 21 },
      { groutColor: "red" },
      { units: "metres" },
      { finish: "glass" },
      { layout: "herringbone" },
    ])
      expect(() =>
        parseFlooringConfig(
          { ...defaultFlooringConfig("tile-white"), ...patch },
          "tile-white",
        ),
      ).toThrow();
    expect(() =>
      parseFlooringConfig(
        { ...defaultFlooringConfig("wood-herringbone"), lengthMm: 601 },
        "wood-herringbone",
      ),
    ).toThrow(/whole widths/);
  });
  it("rotates four times without mutating or swapping dimensions", () => {
    const c = {
      ...defaultFlooringConfig("tile-large"),
      widthMm: 914.4,
      lengthMm: 1828.8,
    };
    let r = c;
    for (const turn of [90, 180, 270, 0]) {
      r = rotateFlooring(r);
      expect(r.rotation).toBe(turn);
      expect([r.widthMm, r.lengthMm]).toEqual([914.4, 1828.8]);
    }
    expect(r).toEqual(c);
    expect(c.rotation).toBe(0);
  });
  it("replaces only the selected room and restores original by removing the override", () => {
    let state = assignFloorFinish(
      { assignments: [] },
      "r1",
      "tile-large",
      defaultFlooringConfig("tile-large"),
    );
    state = assignFloorFinish(
      state,
      "r2",
      "wood-natural-oak",
      defaultFlooringConfig("wood-natural-oak"),
    );
    const other = state.assignments[1];
    state = assignFloorFinish(state, "r1", "default");
    expect(state.assignments).toEqual([other]);
  });
  it("preserves legacy saves, absent floors, and rejects corrupt new settings", () => {
    const legacy = {
      assignments: LEGACY_FLOOR_DESIGNS.map((d, i) => ({
        roomId: `r${i}`,
        finishId: d.id,
      })),
    };
    expect(parseFloorFinishState(legacy)).toEqual(legacy);
    expect(parseFloorFinishState(undefined)).toEqual({ assignments: [] });
    expect(() =>
      parseFloorFinishState({
        assignments: [{ roomId: "r", finishId: "tile-white", config: {} }],
      }),
    ).toThrow();
    expect(() =>
      parseFloorFinishState({
        assignments: [{ roomId: "r", finishId: "not-a-floor" }],
      }),
    ).toThrow();
  });
  it("round trips every setting without changing architectural or furniture data", () => {
    const room = PLAN_CATALOG.golden.floorPlan.rooms[0],
      before = JSON.stringify(PLAN_CATALOG.golden.floorPlan);
    const config = {
      ...defaultFlooringConfig("tile-large"),
      units: "ft_in" as const,
      rotation: 270 as const,
      groutMm: 3,
      groutColor: "#112233",
      finish: "matte" as const,
      layout: "offset" as const,
    };
    const state = assignFloorFinish(
      { assignments: [] },
      room.id,
      "tile-large",
      config,
    );
    const project = createCatalogPlanProject(
      "golden",
      [],
      undefined,
      undefined,
      undefined,
      state,
    );
    expect(
      parsePlanScapeProject(JSON.parse(JSON.stringify(project))).floorFinishes,
    ).toEqual(state);
    expect(validateFloorFinishState(state, [room])).toEqual(state);
    expect(validateFloorFinishState(state, []).assignments).toEqual([]);
    expect(JSON.stringify(PLAN_CATALOG.golden.floorPlan)).toBe(before);
    expect(project.interiors).toEqual([]);
  });
});
describe("physical floor layout reference", () => {
  it("places 3 × 6 ft joints at 914.4 × 1828.8 mm, including negative coordinates", () => {
    const c = defaultFlooringConfig("tile-large");
    expect(sampleFloorPattern(914.4, 500, c).edgeMm).toBeCloseTo(0);
    expect(sampleFloorPattern(500, 1828.8, c).edgeMm).toBeCloseTo(0);
    expect(sampleFloorPattern(-914.4, 500, c).edgeMm).toBeCloseTo(0);
    expect(sampleFloorPattern(500, 500, c).id).toEqual([0, 0]);
    expect(sampleFloorPattern(1000, 500, c).id).toEqual([1, 0]);
  });
  it.each([
    "tile-large",
    "wood-natural-oak",
    "wood-herringbone",
    "wood-chevron",
  ])("rotates the entire %s pattern and grain together", (id) => {
    const c = defaultFlooringConfig(id),
      r = rotateFlooring(c),
      a = sampleFloorPattern(237, 813, c, id.startsWith("wood")),
      b = sampleFloorPattern(-813, 237, r, id.startsWith("wood"));
    expect(b.id).toEqual(a.id);
    expect(b.edgeMm).toBeCloseTo(a.edgeMm);
    expect(b.grain[0]).toBeCloseTo(a.grain[0]);
    expect(b.grain[1]).toBeCloseTo(a.grain[1]);
  });
  it("uses unit length for grain and half-width offset for alternating tile rows", () => {
    const c = {
      ...defaultFlooringConfig("tile-large"),
      layout: "offset" as const,
    };
    expect(sampleFloorPattern(10, 50, c).grain).toEqual([50, 10]);
    expect(sampleFloorPattern(10, 50 + c.lengthMm, c).grain).toEqual([
      50,
      10 + c.widthMm / 2,
    ]);
  });
  it.each(["wood-herringbone", "wood-chevron"])(
    "%s covers every sampled point with valid seam distance",
    (id) => {
      const c = defaultFlooringConfig(id);
      for (let x = -1500; x < 1500; x += 43)
        for (let y = -1500; y < 1500; y += 67) {
          const p = sampleFloorPattern(x, y, c, true);
          expect(p.edgeMm).toBeGreaterThanOrEqual(-1e-9);
          expect(p.edgeMm).toBeLessThanOrEqual(c.widthMm / 2 + 1e-9);
          expect(Number.isFinite(p.grain[0])).toBe(true);
        }
    },
  );
});
