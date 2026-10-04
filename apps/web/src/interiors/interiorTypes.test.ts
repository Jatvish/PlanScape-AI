import { describe, expect, it } from 'vitest';

import {
  FURNITURE_CATALOG,
  createFurnitureItem,
  INTERIOR_DESIGNS,
  getFurnitureCatalogEntry,
  getTelevisionBounds,
  isTelevisionKind,
  nextFurnitureId,
  parseFurnitureItems,
} from './interiorTypes';

describe('interior furniture domain', () => {
  it('uses deterministic millimetre catalogue bounds', () => {
    expect(getFurnitureCatalogEntry('double_bed').defaultBounds).toEqual({
      width: 1600,
      depth: 2000,
      height: 650,
    });
    expect(getFurnitureCatalogEntry('sectional_sofa').defaultBounds).toEqual({
      width: 3048,
      depth: 3048,
      height: 950,
    });
  });

  it('provides furniture design variants and a separate decor catalogue', () => {
    const furnitureKinds = FURNITURE_CATALOG
      .filter((entry) => entry.category === 'furniture')
      .map((entry) => entry.kind);
    const decorKinds = FURNITURE_CATALOG
      .filter((entry) => entry.category === 'decor')
      .map((entry) => entry.kind);

    expect(furnitureKinds).toEqual(expect.arrayContaining([
      'single_bed',
      'platform_bed',
      'bunk_bed',
      'chair',
      'armchair',
      'dining_table',
      'television',
      'refrigerator',
      'cupboard',
    ]));
    expect(decorKinds).toEqual(expect.arrayContaining([
      'flower_pot',
      'indoor_plant',
      'miniature_statue',
      'floor_lamp',
      'rug',
    ]));
  });

  it('offers at least five genuinely selectable shapes in every furniture family', () => {
    const furniture = FURNITURE_CATALOG.filter((entry) => entry.category === 'furniture');
    for (const family of ['Beds', 'Sofas', 'Chairs', 'Tables', 'Storage', 'Appliances', 'Bathroom fixtures']) {
      expect(furniture.filter((entry) => entry.family === family).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('adds eight authored fixed-finish premium models to every furniture family', () => {
    const furniture = FURNITURE_CATALOG.filter((entry) => entry.category === 'furniture');
    for (const family of ['Beds', 'Sofas', 'Chairs', 'Tables', 'Storage']) {
      expect(furniture.filter((entry) => entry.family === family && entry.finishMode === 'fixed').length).toBeGreaterThanOrEqual(8);
    }
  });

  it('provides authored premium wardrobes, bathroom fixtures, and frameless wall TVs', () => {
    const fixedStorage = FURNITURE_CATALOG.filter((entry) => entry.family === 'Storage' && entry.finishMode === 'fixed');
    const bathroomFixtures = FURNITURE_CATALOG.filter((entry) => entry.family === 'Bathroom fixtures');
    const premiumWallTelevision = getFurnitureCatalogEntry('premium_wall_tv');

    expect(fixedStorage.map((entry) => entry.kind)).toEqual(expect.arrayContaining([
      'sliding_panel_wardrobe',
      'cane_credenza',
      'leather_bar_cabinet',
      'sculptural_sideboard',
      'shoe_storage_bench',
      'corner_display_cabinet',
      'fluted_oak_wardrobe',
      'reeded_glass_wardrobe',
      'walnut_panel_wardrobe',
      'carved_heritage_wardrobe',
      'lacquer_pocket_wardrobe',
      'open_dressing_wardrobe',
    ]));
    expect(bathroomFixtures).toHaveLength(13);
    expect(bathroomFixtures.every((entry) => entry.finishMode === 'fixed')).toBe(true);
    expect(bathroomFixtures.map((entry) => entry.kind)).toEqual(expect.arrayContaining([
      'smart_wc',
      'wall_hung_wc',
      'pedestal_basin',
      'vanity_basin',
      'rainfall_shower',
      'glass_shower_enclosure',
      'freestanding_bathtub',
    ]));
    expect(premiumWallTelevision.finishMode).toBe('fixed');
    expect(getFurnitureCatalogEntry('frameless_wall_tv').finishMode).toBe('fixed');
  });

  it('offers premium recliners in both sofa and chair families', () => {
    const sofas = FURNITURE_CATALOG.filter((entry) => entry.family === 'Sofas').map((entry) => entry.kind);
    const chairs = FURNITURE_CATALOG.filter((entry) => entry.family === 'Chairs').map((entry) => entry.kind);
    expect(sofas).toEqual(expect.arrayContaining(['dual_power_recliner_sofa', 'theatre_recliner_sofa']));
    expect(chairs).toEqual(expect.arrayContaining([
      'recliner',
      'leather_power_recliner',
      'zero_gravity_recliner',
      'swivel_recliner_chair',
    ]));
  });

  it('includes the requested detailed appliance set with fixed authored finishes', () => {
    const fixedAppliances = FURNITURE_CATALOG
      .filter((entry) => entry.family === 'Appliances' && entry.finishMode === 'fixed')
      .map((entry) => entry.kind);

    expect(fixedAppliances).toEqual(expect.arrayContaining([
      'microwave',
      'oven',
      'dishwasher',
      'kitchen_sink',
      'washing_machine',
      'tumble_dryer',
      'cooktop',
      'range_hood',
      'espresso_machine',
      'toaster',
      'air_fryer',
      'water_purifier',
      'kitchen_chimney',
      'gas_range',
      'electric_kettle',
      'blender',
      'stand_mixer',
      'rice_cooker',
      'vacuum_cleaner',
      'robot_vacuum',
      'dehumidifier',
      'water_heater',
      'steam_iron',
      'wine_cooler',
    ]));
  });

  it('keeps every decor model on its authored fixed finish', () => {
    const decor = FURNITURE_CATALOG.filter((entry) => entry.category === 'decor');
    expect(decor.length).toBeGreaterThanOrEqual(14);
    expect(decor.every((entry) => entry.finishMode === 'fixed')).toBe(true);
  });

  it('generates stable monotonic IDs and non-colliding items', () => {
    const first = createFurnitureItem('chair', [1200, 900], []);
    const second = createFurnitureItem('table', [2000, 900], [first]);
    expect(first).toMatchObject({
      id: 'furniture-001',
      playerCollision: false,
      position: [1200, 900],
      rotationDegrees: 0,
      designId: 'walnut-ribbed',
      elevation: 0,
    });
    expect(nextFurnitureId([second])).toBe('furniture-003');
  });

  it('defaults television variants to a 65-inch 16:9 display envelope', () => {
    const wallTelevision = createFurnitureItem('wall_tv', [1200, 900], []);
    expect(wallTelevision.screenSizeInches).toBe(65);
    expect(wallTelevision.bounds).toEqual(getTelevisionBounds('wall_tv', 65));
    expect(wallTelevision.bounds).toEqual({ width: 1439, depth: 90, height: 809 });
    expect(isTelevisionKind(wallTelevision.kind)).toBe(true);
    expect(isTelevisionKind('chair')).toBe(false);
    const premiumWallTelevision = createFurnitureItem('premium_wall_tv', [1200, 900], []);
    expect(premiumWallTelevision.screenSizeInches).toBe(65);
    expect(premiumWallTelevision.bounds).toEqual(getTelevisionBounds('premium_wall_tv', 65));
    const framelessWallTelevision = createFurnitureItem('frameless_wall_tv', [1200, 900], []);
    expect(framelessWallTelevision.bounds).toEqual(getTelevisionBounds('frameless_wall_tv', 65));
  });

  it('preserves a selected luxury design and accepts legacy saved furniture', () => {
    const item = createFurnitureItem('sofa', [100, 200], [], 'emerald-velvet');
    expect(item.designId).toBe('emerald-velvet');
    expect(INTERIOR_DESIGNS).toHaveLength(20);
    const legacy = { ...item } as Record<string, unknown>;
    delete legacy.designId;
    expect(parseFurnitureItems([legacy])[0].designId).toBe('walnut-ribbed');
  });

  it('uses symmetric three-part finish palettes', () => {
    for (const design of INTERIOR_DESIGNS) {
      expect(design.accent).toBe(design.primary);
      expect(design.secondary).not.toBe(design.primary);
    }
  });

  it('round-trips valid furniture and rejects unsafe dimensions', () => {
    const chair = createFurnitureItem('chair', [1200, 900], []);
    expect(parseFurnitureItems(JSON.parse(JSON.stringify([chair])))).toEqual([chair]);
    expect(() => parseFurnitureItems([
      { ...chair, bounds: { ...chair.bounds, width: 0 } },
    ])).toThrow(/greater than zero/);
  });

  it('defaults legacy furniture to floor elevation and validates positive elevation', () => {
    const chair = createFurnitureItem('chair', [1200, 900], []);
    const legacy = { ...chair } as Record<string, unknown>;
    delete legacy.elevation;
    expect(parseFurnitureItems([legacy])[0].elevation).toBe(0);
    expect(parseFurnitureItems([{ ...chair, elevation: 1450 }])[0].elevation).toBe(1450);
    expect(() => parseFurnitureItems([{ ...chair, elevation: -1 }])).toThrow(/elevation/);
  });

  it('rejects duplicate IDs and future collision modes at the file boundary', () => {
    const chair = createFurnitureItem('chair', [0, 0], []);
    expect(() => parseFurnitureItems([chair, chair])).toThrow(/unique ID/);
    expect(() => parseFurnitureItems([{ ...chair, playerCollision: true }])).toThrow(/non-colliding/);
  });
});
