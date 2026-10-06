# Room realism: first real-time pass

## Scope and controls

Open the main-menu **Room lighting & detail** disclosure in Overview or First
person. Editing uses a lower pixel-ratio cap and omits supplementary window
lights. Presentation enables shadows, a higher pixel-ratio cap and up to two
window-anchored daylight approximations. Exposure, sun direction/height, daylight
and optional 120 mm ivory skirting are editable and saved with the project.
Sun settings are artistic controls, not a geographic sun or energy simulation.
Material lighting must be enabled for supplementary window illumination.

Follow-up, 5 October 2026: placed chandeliers and light-equipped fans now provide
bounded actual direct illumination with saved on/off, brightness and colour
controls in Ceiling. Editing permits two fixture lights, Presentation four;
room focus and the walkthrough room guide selection. Fixture shadows remain
active independently of sun/daylight shadows. See `FIXTURE_LIGHTING.md` for
compatibility, coverage limits, changed files and the latest checks.

Room focus tightens sun-shadow bounds. Presentation suppresses the yellow
focused-floor tint without changing placement or canonical data. A live readout
reports frame rate, draw calls and triangles, including shadow passes; it is not
a hardware benchmark or a guaranteed performance target.

## Surfaces and geometry boundaries

- Existing wood, stone, concrete and marble finish IDs reuse locally bundled
  colour, tangent-normal and roughness maps. Their CC0 attribution remains in
  `apps/web/public/assets/flooring/CREDITS.md`. No additional assets, paid
  services or dependencies were downloaded for this pass.
- Texture repeats use physical millimetre sizes, not each clipped panel's size.
  Wall-local UV offsets keep patterns continuous around openings.
- Paint and unsourced patterns have deterministic generated maps. These are
  microtexture/pattern approximations, not photographs or retail textures.
- Existing wood relief uses the same material system on its relief geometry.
- Skirting clips to room-facing portions of authoritative segmented wall
  solids, respects floor elevation and does not bridge door/pass-through
  apertures. Low curbs are excluded. Its merged mesh is decorative; walls and
  player/object colliders are unchanged.
- Visible room ceilings cast shadows. Right-side finish planes have outward
  normals and unmirrored UVs, avoiding back-face shadow-bias artifacts.

The floor-plan schema, reconstruction, measurements, openings and collider
source of truth remain unchanged. Render settings are optional in the existing
presentation layer; older project files still load.

## Furnished QA fixture

Open `apps/web/src/fixtures/room-realism-qa.planscape.json` using **Open saved
project**. This is an explicitly authored synthetic 6 x 6 m room, not a source
blueprint reconstruction. It contains two windows, one door, six furniture
objects, a wood floor, three wall finishes and Presentation settings.

Live localhost checks covered overview, PBR surfaces, skirting, the lighting
panel, and first person with open and closed ceilings. Paint-wall shadow stripes
were found and corrected. Refresh restored the candidate, six furniture objects
and Presentation settings (exposure 1, sun 220/38 degrees, daylight and skirting).
No browser console errors were captured during these checks.

Save project displayed its success message, but the in-app browser did not
deliver the automation download event. Exported bytes are therefore covered by
automated project round-trip tests, not claimed as a manual downloaded-file check.

Proof images: `artifacts/interiors/room-realism-overview.png` and
`artifacts/interiors/room-realism-first-person.png`.

## Validation

From `apps/web`: `npm run typecheck`, `npm run lint`, `npm test` (428 tests in
55 files) and `npm run build` passed. Tests cover parsing/invalid settings,
old-file compatibility, project round trips, trim clearance, raised floors,
diagonal clipping, low curbs, window anchoring/light limits, deterministic maps,
UV continuity and outward normals. The build retains its existing large-chunk
warning. Backend files were not changed; backend tests were not applicable.

## Changed files

New scene modules: `roomLook.ts`, `RoomLookControls.tsx`, `RoomLighting.tsx`,
`RoomRenderStats.tsx`, `roomRealismGeometry.ts`, `SkirtingLayer.tsx` and
`roomRealism.test.ts`. New wall modules: `WallSurfaceMaterial.tsx` and
`wallSurfaceRecipe.ts`. New fixture: `room-realism-qa.planscape.json`.

Updated: `App.tsx`, `PlanScene.tsx`, `WallMesh.tsx`, `RoomSurfaceMesh.tsx`,
`scenePresentation.ts`, `WallFinishLayer.tsx`, `wallFinishGeometry.ts`,
`InteriorsPanel.tsx`, `styles.css`, `NEXT_TASKS.md`, `INTERIOR_REALISM.md`
and this document. Scene files are under `apps/web/src/scene`, wall/editor files
under `apps/web/src/interiors`, App under `apps/web/src/app`, and the fixture
under `apps/web/src/fixtures`.

## Limits and exact next phase

Real-time raster rendering is not photographic/path-traced output. Window
spots are artistic approximations, not simulated area lights or GI. Only two
windows receive supplementary lights at once; room focus chooses its windows.
Reflections use the shared environment, not room-local ray tracing. Ceiling
chandeliers and two light-equipped fans now have bounded direct illumination;
false-ceiling lenses remain emissive-only. Skirting has
one fixed profile; custom profiles and advanced corner joinery are not implemented.

Full-apartment acceptance, ordinary-laptop GPU testing, asset/code splitting and
texture compression are required before a production launch.

The user deferred manual acceptance. Next implementation: scoped interior
undo/redo and clearer selection feedback. Furnished-room approval, reflections,
client presentation/export controls and ordinary-device performance remain on
the backlog. Keep door and fan acceptance as independent tasks.
