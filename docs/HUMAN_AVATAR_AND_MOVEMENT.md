# Human appearance and smooth player movement — 11 October 2026

Implemented the user's request to replace the robot-like figure and the subsequent note in `NEXT_TASKS.md`: use an ordinary, less muscular person; improve smoothness in both First person and Third person, especially Third person; reduce character detail when it helps responsiveness. Security and backup/deployment proposals remain set aside. The exact next phase is normal-browser movement and intended-device acceptance, MC-136–139.

## Shared movement

The existing fixed 60 Hz Rapier player remains the physical source of truth. Previously the camera read raw physics translations even though Rapier interpolation was enabled, so display frames between physics steps could show the same position. Both walking views now read the interpolated visual body transform after physics. Explicit frame priorities order physics, player/camera placement, then avatar placement/animation. Floor recovery remains a deliberate teleport rather than an interpolation through walls.

Horizontal movement approaches the requested velocity with a short bounded ramp, using the actual post-collision velocity. Braking is faster than acceleration; diagonal speed normalization, gravity, capsule/CCD, validated starts, wall/ceiling clearance and recovery remain. Cursor release and blur still clear input and stop horizontal travel immediately. Existing speeds and the 300 mm capsule radius are retained.

Third-person heading turns along the shortest angle. The existing sphere-swept camera still pulls in immediately before an obstruction, while unobstructed extension eases out instead of jumping. First-person mouse direction stays responsive. Idle/walk/run weights blend continuously, walking and running share gait phase, and cadence follows measured travel and person height. This avoids clip restarts around speed thresholds; blocked travel settles to idle. Private skeletons/mixers isolate instances and support StrictMode replay.

No plan schema, reconstruction pipeline, backend, furniture data, saved settings format or Multi-storey Beta controls were changed by this phase.

## Human asset and rendering tradeoff

The product now loads `apps/web/public/assets/walkthrough/human.glb` on Third person entry. It has a face, parted hair, a slate-blue shirt, indigo trousers and graphite trainers. Fitted clothes are authored over the licensed rig; covered skin is removed, clothing surfaces/normals are smoothed and proportions are narrowed for an ordinary build. Idle/walk foot placement is adapted to the new rig/shoes; sprint retains its intentional airborne phase. Height remains 1200–2200 mm, with the existing capsule/eye/camera scaling. This is one stylised adult appearance scaled by height, not a character customizer or an anthropometric certification.

The model is 3,423,112 bytes (3.26 MiB), 20,633 triangles, eight material primitives and five embedded reduced textures. There are no remote runtime avatar calls. The earlier `person.glb`, lock/license and `prepare-walkthrough-avatar.py` remain intact.

The character receives existing room lighting and architecture shadows. It uses one small soft ground contact cue instead of casting a full animated light-dependent silhouette. Walking therefore does not refresh every apartment shadow map each frame. Furniture/light/edit/loading changes continue using the existing shadow refresh system. The ground cue is an approximation; lighting direction does not reshape it. This trades shadow detail for the responsiveness the user prioritized.

## Sources, rights and reproducibility

The base body and head-rigged hair derive from Quaternius's free [Universal Base Characters Standard](https://quaternius.com/packs/universalbasecharacters.html). Idle/walk/sprint derive from the free [Universal Animation Library Standard](https://quaternius.com/packs/universalanimationlibrary.html), with animations credited to Gonzalo Furnier. The publisher permits personal/commercial use under CC0. The original license is included as `HUMAN_LICENSE.txt`; no paid package or service was introduced.

`human-asset-lock.json` records input/output hashes, counts and standing bounds. `scripts/prepare-human-avatar.py` rejects changes to its reviewed critical source hashes and deterministically builds/embeds the clothed human and retargeted clips. Run from the repository with the free downloaded packs and Python with NumPy/Pillow:

```powershell
python scripts/prepare-human-avatar.py .tmp/base-pack '.tmp/anim-pack/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
```

Repeated generation produced SHA-256 `a587a92648cb6c3086b0851d5f59d1f5b86483d1a6e7b509c9b73b6de0aad8a2`. Source packs are preparation inputs; the product needs only the packaged local asset. No furniture packages were regenerated.

## Evidence and validation

`scripts/walkthrough-preview.html` is a local-only review entry using the actual `WalkingAvatar` component. Browser inspection covered idle/walk/run clothing/feet, height scaling and the actual Sample Third person scene. Screenshots: `artifacts/human-avatar/human-front.jpg` and `apartment-third-person.jpg`. No rendering errors occurred; existing Three.js deprecation notices remain.

`scripts/walkthrough-benchmark.html` compares the same continuously animated human and Golden scene with 54 furniture items, six fixtures and four active lights. It emulates the previous full-map refresh policy versus current reuse. Recorded draw calls fell **3,706 → 1,729 (53.3%)**, submitted triangles **3,616,355 → 1,447,512 (60.0%)**, and repeated shadow refresh frames **94 → 0** during the samples. Results/screenshot are in `artifacts/human-avatar/`. Development-browser frame counts are recorded for context, not a device FPS guarantee or a substitute for cursor-captured walking. The comparison isolates shadow policy, not the older mannequin versus the new human.

All applicable checks passed:

- Frontend: `npm run typecheck`, `npm run lint`, `npm test -- --run` (1,259 tests / 100 files), `npm run build`.
- Focused coverage: velocity/heading/boom weights, actual Rapier diagonal wall sliding/braking and camera sweeps, actual GLB/hash/rig/skin/height/foot placement, private animation/phase/replay and contact texture (24 tests / four files).
- Loading: `node --test scripts/build-load-report.test.mjs` (six tests), `node scripts/build-load-report.mjs --output ../../artifacts/human-avatar/loading-report.json`. Initial JavaScript is 1,663,306 bytes / 462,524 gzip, within existing budgets; physics/avatar remain deferred. The GLB is a separate deferred asset, excluded from JavaScript byte counts.
- Backend: `.venv\Scripts\python.exe -m pytest -q` (420 tests), `-m ruff check .`, `-m mypy app tests` (57 source files). No backend source was changed.
- Deterministic regeneration retained the same human asset hash; `git diff --check` passed. Existing warnings are large deferred chunks, Three.js deprecations and FastAPI's test-client deprecation.

Codex's embedded browser cannot capture the cursor for normal walking/mouse-look. Collision math/animation/browser presentation checks therefore leave **MC-136–139 pending** for the user, alongside prior pending checks. Test normal-browser starts/stops/turns/sprint, busy furnished rooms, camera-wall behavior, editing, and actual portable save/reopen. No manual acceptance was marked passed, and no commit/push was requested.

## Files in this focused change

- Movement/rendering: `apps/web/src/controls/FirstPersonPlayer.tsx`, `WalkingAvatar.tsx`, new `playerMotion.ts`, `avatarAnimation.ts`, `avatarContactShadow.ts`; `physics/PlanWalkthrough.tsx` frame priority; `scene/StaticShadowCache.tsx` explanatory comment.
- Coverage: new `playerMotion.test.ts`, `humanAvatarAsset.test.ts`, `avatarContactShadow.test.ts`; additional cases in `walkthroughPhysics.test.ts`.
- Asset preparation/package: `scripts/prepare-human-avatar.py`, `apps/web/public/assets/walkthrough/human.glb`, `human-asset-lock.json`, `HUMAN_LICENSE.txt`.
- Local QA: `apps/web/scripts/walkthrough-preview.html` / `.tsx`, `walkthrough-benchmark.html` / `.tsx`, `artifacts/human-avatar/`.
- Notes: this file, `MANUAL_CHECKS.md`, `NEXT_TASKS.md`, `NEW_CHAT_HANDOFF.md`, and the superseding note in `THIRD_PERSON_WALKTHROUGH.md`.

All existing unrelated modified/untracked work was preserved. Temporary preview is stopped after inspection; no architecture rewrite, commit or push.
