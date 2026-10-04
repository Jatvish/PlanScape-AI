# Flooring Studio

## Delivered workflow

Open a saved Golden/candidate project → Edit interiors → Flooring. Choose the target room, select a material, configure the repeating unit and press **Apply to [room]**. Preview changes are drafts until applied. **View apartment / apply flooring** closes the large catalogue into a compact editor and focuses the selected room. Orbit the apartment to inspect its floor; **Back to Flooring catalogue** retains the draft. Selecting another room loads that room's installed settings. The existing room-focus target is used when opening Flooring.

Flooring is no longer inside Wall Finishes. Door finishes have their own Doors tab, leaving Wall Finishes exclusively for walls. Room labels no longer intercept menu clicks.

## Catalogue

25 selectable finishes:

- Essentials: unchanged original floor and plain white.
- Wood (8): natural oak, light oak, dark walnut, warm teak, natural brown, oak herringbone, oak chevron, wide oak boards.
- Marble and stone (7): white Italian-style, Calacatta-style, Carrara-style, beige marble, honed travertine, dark marble, premium neutral stone.
- Porcelain (6): white, beige, grey, large-format, stone-look, concrete-look.
- Other (2): fine terrazzo and seamless concrete.

Names describe virtual finish styles, not certified stone origins or wood species. Related styles share scans with authored tint, roughness and layout treatment. Plain glazed porcelain is intentionally untextured albedo with shader joints and physically based finish response; textured stone/concrete-look porcelain uses the source maps.

## Physical layout and rendering

`floorFinishTypes.ts` stores millimetres, with display units recorded independently. Width and length must be 50–6000 mm, grout/seams 0–20 mm and no more than one fifth of the narrower unit dimension. The presets are exactly 914.4 × 914.4, 914.4 × 1828.8 and 609.6 × 1219.2 mm. Untouched feet/inches fields retain their exact mm value despite display rounding to eighth inches.

The shader samples actual room-plane coordinates in metres, anchored at the room's minimum plan X/Y. Quarter turns inverse-rotate those coordinates before evaluating joints and grain: 0 → 90 → 180 → 270 → 0. They never swap stored width/length or transform any architectural geometry. Square grid joints may look unchanged at 90 degrees, although directional texture rotates.

Grid, half-offset tile rows, staggered wood boards, herringbone and mitred chevron layouts are deterministic. Herringbone requires an integer length/width ratio from 2 to 12 for a closed repeating tessellation. Chevron uses the nominal long-axis span and perpendicular plank width; mitred end corners extend beyond the centreline span. These are visual layouts, not manufacturing/cutting schedules.

One room surface mesh renders the complete pattern, rather than a mesh per tile. Grain follows the length axis of each plank. Texture sampling uses a fixed authored physical scale, independent of room dimensions; changing plank size changes boundaries/crops instead of stretching a single image over the whole room. Deterministic per-unit texture offsets and subtle tonal variation reduce obvious repetition. Normal maps follow the same tangent direction; small derivative-based seam bevels affect lighting without changing collision geometry.

`FloorFinishLayer` is used by both the real apartment and live preview. The latter uses the selected room's actual footprint but studio lighting, so brightness/reflections need not be identical. Texture maps are lazy-loaded and cached by URL, use mipmaps and anisotropy, and share GPU shader programs. Materials have room-local uniforms. All materials are non-metallic; matte/satin/polished controls target roughness while retaining source roughness variation. A local HDR environment supplies indirect response when Material lighting is enabled.

## Persistence and compatibility

The existing version 1.0 project envelope now validates optional `floorFinishes.assignments[].config`:

```json
{
  "roomId": "example-room",
  "finishId": "tile-large",
  "config": {
    "widthMm": 914.4,
    "lengthMm": 1828.8,
    "units": "ft_in",
    "rotation": 90,
    "groutMm": 3,
    "groutColor": "#b5b0a7",
    "layout": "grid",
    "finish": "satin"
  }
}
```

Legacy `oak-plank`, `travertine-tile`, `charcoal-stone`, `warm-carpet`, and `terrazzo` assignments remain readable and retain their old flat-colour rendering. They are not offered in the new catalogue. Missing flooring data means no overrides. Choosing Original floor removes the room override. Unknown IDs or malformed new configurations produce a project validation error; invalid room references are filtered against the loaded plan.

Save project exports every flooring setting in JSON. A complete working project (including candidate geometry and upload-review state) is also saved in IndexedDB and restored on refresh. This is one browser/origin-local recovery slot, not a multi-project database, cloud sync or collaboration system. Clearing site data, switching browser/origin, private browsing limits or quota failures can remove/prevent recovery. A visible status reports local save failure. Keep downloaded project files for durable portable backups. Unapplied preview drafts are not autosaved. Concurrent tabs use last-writer-wins behaviour.

## Assets and licence

Eight ambientCG sets: Wood049, Wood048, Marble012, Marble021, Marble006, Travertine001, Terrazzo001, Concrete034. Each contains locally bundled 2K JPEG colour, OpenGL normal and roughness maps (24 files; 75,487,810 bytes total). ambientCG releases these assets as CC0: https://docs.ambientcg.com/license/ . Per-set source links, archive hashes and individual file SHA-256 hashes are recorded in `apps/web/public/assets/flooring/asset-lock.json`.

Reproduce/verify imports with `node scripts/import-flooring-assets.mjs` from `apps/web`. Existing verified files are reused. No runtime third-party service, paid API or credentials are needed.

## Changed files for this task

- `apps/web/src/interiors/FlooringStudio.tsx`: dedicated catalogue, room selection, shared preview, controls and compact view.
- `apps/web/src/interiors/floorCatalogue.ts`: current catalogue and retired compatibility entries.
- `apps/web/src/interiors/floorFinishTypes.ts`: defaults, typed configurations, input/assignment validation and rotation.
- `apps/web/src/interiors/floorPattern.ts`: CPU reference and GLSL physical layout math.
- `apps/web/src/interiors/FlooringMaterial.tsx`: PBR shader, physical sampling and texture cache integration.
- `apps/web/src/interiors/FloorFinishLayer.tsx`: legacy/default handling and room-local textured materials.
- `apps/web/src/interiors/InteriorsPanel.tsx`, `apps/web/src/app/App.tsx`, `apps/web/src/styles.css`: navigation, room focus, responsive controls and autosave integration.
- `apps/web/src/app/projectFile.ts`, `projectAutosave.ts`: validated file persistence and browser recovery.
- `apps/web/src/scene/RoomLabels.tsx`: prevent room labels covering/intercepting menu controls.
- `apps/web/src/interiors/flooring.test.ts`, `flooringAssets.test.ts`, `apps/web/src/app/projectFile.test.ts`: regression coverage.
- `apps/web/src/fixtures/flooring-qa.planscape.json`: empty Golden overlay for non-destructive manual QA.
- `apps/web/scripts/import-flooring-assets.mjs`, `apps/web/public/assets/flooring/`: reproducible licensed textures.
- This document and `docs/NEXT_TASKS.md`.

Prior uncommitted furniture/realism work was preserved. No normalized architectural schema, wall/opening reconstruction, furniture positions, colliders or backend implementation changed.

## Verification and limitations

Automated coverage includes defaults, invalid dimensions/configuration, exact imperial conversion, quarter-turn cycles, physical joint positions (including negative coordinates), grain/layout rotation, herringbone/chevron coverage, per-room isolation, default reset, legacy parsing, candidate and Golden JSON round-trips, and licence/hash/asset-size integrity.

Final check results: `npm run typecheck`, `npm run lint`, `npm run test` (376 tests in 53 files), and `npm run build` passed in `apps/web`. In `apps/api`, `.venv/Scripts/python -m pytest` passed 199 tests, `.venv/Scripts/ruff check app tests` passed, and `.venv/Scripts/mypy app tests` passed across 45 source files. `git diff --check` passed (Windows line-ending notices only).

Manual local browser QA checked wood and herringbone previews, grain direction, herringbone installed on the Golden bedroom, 3 × 6 ft porcelain with 3 mm grout and 90-degree rotation, and polished marble veining in the actual bedroom. Refresh restored the porcelain material, dimensions, unit, grout, finish and orientation. No flooring shader errors were reported. Screenshots are in `artifacts/flooring/`.

The result is a real-time PBR upgrade, not a claim of photographic/path-traced interior quality. Room-aware GI, furniture reflections and baked occlusion are not implemented here. Lighting, camera angle and display size affect perceived seam/vein contrast. Threshold/support surfaces keep their structural finish; flooring only covers the existing room polygon. No trim, floor thickness, edge cut schedules or doorway material blending was added.

All 2K sets loaded together can consume substantial GPU memory (roughly 64 MiB per three-map set with RGBA mipmaps, hardware-dependent). Lazy loading, mipmaps and shared texture/program caches limit ordinary usage; lower-end/mobile GPU profiling and KTX2/LOD remain production follow-ups. Asset failures show a plain fallback plus an editor warning. The existing large frontend bundle warning and upstream Three.js/FastAPI deprecation warnings remain.

Next recommended phase: the deferred manual structural/balcony review cross-check, then wall PBR and room-aware lighting/performance work. Non-rectangular room authoring remains deferred at the user's request.
