# Apartment rendering performance — 10 October 2026

Lighting functionality was already delivered and user-confirmed. This change reduces repeated rendering work while keeping the same furniture meshes, textures, light settings, shadow resolution, canonical geometry and project format.

## Behaviour and decisions

- Apartment Overview and the furniture, ceiling, door and flooring previews render on demand. Edits, async asset completion, resize and OrbitControls movement/damping request frames. First person remains continuous for the existing Rapier/player loop.
- Apartment shadow maps are reused while the camera/player moves. Plan/interior/surface/door/ceiling/visibility/light/focus changes refresh the maps and request a frame. Detailed furniture and premium ceiling mounts, replacements and removals also refresh, including late Suspense completion.
- Fixture light targets retain their Object3D while target coordinates are unchanged. A value signature of the bounded light set avoids shadow rebuilds from the player's periodic position reports or a harmless priority reorder; selecting a different light set still refreshes. Existing Editing two / Presentation four budgets and priority rules remain.
- Presentation feedback reads draw/triangle counters after rendering, including shadow/transmission passes. Static Overview says **renders on change**, rather than presenting intentionally idle time as low FPS. Updating the small DOM label does not itself request WebGL frames.
- No automatic quality reduction, deleted furniture, new runtime service, geometry/reconstruction rewrite or multi-storey redesign. The separate Beta is still set aside.

The shadow cache is scoped and restores the renderer's previous policy when unmounted. It applies to the current static casters. Future animated people, fans or doors must request shadow refreshes while animating; this is relevant to the newly queued third-person avatar task.

## Reproducible local benchmark

Run `npm run dev -- --host 127.0.0.1` in `apps/web` and open `/scripts/render-benchmark.html`. This separate development entry is not imported by the product build. It uses the actual PlanScene and furniture/ceiling/lighting components over the unchanged Golden fixture, with **54 synthetic dining pieces, six decorative fixtures and four active fixture lights**, Presentation plus sun/window shadows, DPR 1. Its arrangement is a rendering stress fixture, not a furnished-client design or a source-accuracy assessment.

The Baseline checkbox restores continuous rendering and per-frame shadow updates. Unchecking it applies the new static policy. Compare the stationary view before moving the camera. The five-second measurement starts after a one-second settling interval so its own button update is excluded. Moving camera exercises reuse during continuous frames. Browser/device frame rates vary; draw counts and actual idle frame counts are the useful comparison.

| Same stationary camera and content | Previous policy | Cached shadows |
| --- | ---: | ---: |
| Submitted draws per frame | 3,633 | 1,712 |
| Submitted triangles per frame | 3,430,656 | 1,406,244 |

This removes **52.9% of submitted draws** and **59.0% of repeatedly submitted triangles** in this fixture. The meshes themselves are unchanged. The active-camera sample reuses maps with zero shadow refreshes; ordinary interaction/edit frames still refresh when needed. See `artifacts/performance/rendering/measurements.json` for exact sampled frame counts and durations, screenshots for the actual scenes, and the development entry for reproduction. This is not a universal FPS/ordinary-laptop guarantee or a benchmark of every furniture family.

## Validation and remaining acceptance

Files changed in this phase: `App.tsx`; `InteriorsPanel.tsx`, `DoorStudio.tsx`, `FlooringStudio.tsx`, `DetailedFurnitureModel.tsx`, `PremiumCeilingModel.tsx`; `PlanScene.tsx`, `RoomLighting.tsx`, `FixtureLights.tsx`, `RoomRenderStats.tsx`. New scene files: `StaticShadowCache.tsx`, `useShadowRefresh.ts`, `staticShadows.ts`, `renderStatistics.ts` and the two corresponding test files. The two `scripts/render-benchmark` development entries and rendering artifacts provide reproduction/evidence. `README.md`, `TESTING_STRATEGY.md`, this note and the backlog/handoff/manual checklist were updated. Pre-existing working-tree changes remain intact.

Fourteen regressions cover initial cache/dirty/teardown behaviour, async-style refresh, actual light-value/set changes versus reorders, renderer callback ordering/restoration and idle-stat formatting. Full frontend tests, type checking, lint and production build pass; backend Ruff/mypy/tests also pass. The initial-load audit remains within its startup budget (about 1.65 MB raw / 455 kB gzip); optional studios and Rapier remain deferred.

Browser checks cover the furnished benchmark, saved mixed furniture, position edit/undo, changed sun direction and First person entry. A real ten-item download matches every original project field except savedAt after restoring the edited position/lighting. The late download check stalled in the browser tool; this is not an application performance measurement. The inspected browser console had no errors; the heavy fixture did report the existing Three texture-unit warning at its 16-unit GPU limit, so lower-spec device acceptance remains open. The user-facing manual steps are **MC-117–120**, all pending. Keep earlier checks open. Animated/dynamic casters, photographic lighting/reflections, per-device acceptance and broader export controls remain future work.

Exact next recommended development: **third-person walking human avatar with adjustable height**, retaining First person, consistent collision/headroom/camera scale and recorded asset rights. Optional multi-storey remains set aside.
