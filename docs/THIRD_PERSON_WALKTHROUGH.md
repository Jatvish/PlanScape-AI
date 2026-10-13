# Third-person walkthrough — 10 October 2026

**11 October update:** the mannequin is replaced in the product by a slimmer clothed human, movement/camera/animation are smoothed, and the character uses a soft ground cue with cached apartment shadows. See [`HUMAN_AVATAR_AND_MOVEMENT.md`](HUMAN_AVATAR_AND_MOVEMENT.md) and pending MC-136–139. The model/cost details below document the original 10 October implementation; its asset/importer are retained. Security and backup/deployment proposals are set aside; the next phase is normal-browser movement/device acceptance.

The apartment viewer now offers Overview, First person and Third person. The walking views use the existing Rapier body and WASD/sprint controls; changing between them retains the current position. Third person displays an articulated human mannequin with idle, walk and sprint motion and a mouse-controlled follow camera. Esc releases the cursor for the existing editing workflow.

Person height is editable in Overview, from 1200 to 2200 mm, in mm or feet/inches. The default remains 1778 mm. It scales the avatar, capsule length, eye level and camera distances together, preserving the existing 300 mm capsule radius. Changing height returns to Overview and clears the pending start so a new Golden/candidate point is checked. Sample entry also checks its safe default. The camera and avatar are presentation/player settings, not architectural evidence.

The start check uses the effective displayed room heights and edited opening geometry, including room ceiling and overhead header clearance. Room-polygon ceiling colliders also stop a tall person entering a lower room and keep the camera below its ceiling, even when ceiling meshes are hidden. Existing walls, door thresholds, floors and exterior barriers remain deterministic. The follow camera sweeps a 140 mm sphere against architecture, excludes its own body, and pulls in before an obstruction. When closer than 650 mm the avatar hides to avoid filling the view. Furniture and decorative fixtures/stairs/lifts retain their existing non-colliding behaviour. Closed door leaves remain visual-only until the next planned door-interaction phase.

`scenePresentation.walkthrough` stores the chosen view and height in portable files/local autosave. Legacy projects omit it and retain the default; invalid view/height values are rejected at parsing. Current player position, animation, movement keys and pointer capture are session-only. The optional Multi-storey Beta retains its existing First person controls/default size and remains set aside.

## Local model and rights

`apps/web/public/assets/walkthrough/person.glb` derives from Quaternius's free Universal Animation Library Standard, with the original articulated mannequin rig and non-root-motion Idle_Loop, Walk_Loop and Sprint_Loop clips. Quaternius and animator Gonzalo Furnier are credited. The publisher explicitly permits personal, educational and commercial use under [CC0](https://quaternius.com/packs/universalanimationlibrary.html); the included `LICENSE.txt` is retained. No payment, service account or third-party avatar API was introduced.

Only those three clips are packaged, renamed Idle/Walk/Run; unused buffer views are removed and the orange/purple materials become neutral sage/charcoal. Meshes, rig and motion remain the publisher's work. It is a stylised reference human mannequin, not a photorealistic clothed character or an anthropometric certification. The source/rest standing bounds establish scale; idle/walk poses naturally bend the knees.

The package is 1,104,652 bytes (about 1.05 MiB), 13,744 triangles and two material primitives. `asset-lock.json` records source/output hashes and standing bounds. `scripts/prepare-walkthrough-avatar.py SOURCE/UAL1_Standard.glb` reproduces the exact output and rejects an unreviewed source hash. Obtain the Standard download from [the publisher](https://quaternius.itch.io/universal-animation-library); paid variants are not required. No furniture packages were rebuilt.

## Rendering and checks

The avatar component and GLB load only for Third person. Physics remains deferred until a walking mode or Beta is requested. The production loading report still fits the prior 1.8 MB raw / 500 kB gzip initial JavaScript budget; see `artifacts/walkthrough/loading-report.json`. Animated avatar shadows explicitly refresh the apartment shadow cache; Overview and First person retain static-map reuse. Consequently Third person can cost more GPU time with four shadowed fixtures. No device frame-rate claim is made.

Travel is sampled over 100 ms from actual body displacement, so blocked movement stops walking and 144 Hz display frames do not alternate idle/walk between 60 Hz physics steps. Skeletons are cloned per avatar, and their private bone textures are disposed on exit without disposing shared GLTF geometry/materials. Effect replay restores idle; a regression covers the earlier StrictMode T-pose failure.

Validation: all 1,208 frontend tests across 94 files, including 27 new focused regressions; frontend typecheck/lint/production build; six Node loading-audit tests and production static-import audit; backend Ruff, mypy over 56 files and all 417 pytest tests. Known existing warnings: large deferred production chunks and the FastAPI test-client deprecation. The model subset regenerated with the same output hash.

The actual Codex browser checked the 1600 mm figure, visible mode/height controls, retained mm selection, 2400 mm rejection, camera switching retaining X 3.00 / Y 0.80 / Z 3.50 m, and 2200 mm entry rejection under a displayed 2100 mm ceiling. Screenshot: `artifacts/walkthrough/third-person-1600.png`. CPU tests exercise the actual Rapier version for camera sphere sweeps, player exclusion, 1200/1778 mm traversal versus 2200 mm doorway blocking, and tall-person blocking at a lower ceiling edge. Asset tests load the actual GLB, measure three configured heights, verify licensed hashes and animate independent skeletons.

Codex's embedded browser rejects pointer lock with WrongDocumentError. Full normal-browser walking/mouse orbit, movement appearance, lighting on the intended device and portable download/reopen remain the user's pending MC-121–125. No manual check was marked passed. Temporary preview stopped after checking; no commit/push.

On 10 October the user declined the proposed individual door interaction, animation and physical blocking phase; it is removed from planned development. The user also declined presentation/image export on 10 October. The user also declined further reconstruction-accuracy expansion on 10 October; existing evaluation cases and manual checks remain. Exact next recommended development: production hardening, starting with UI accessibility and responsive controls; see `NEXT_TASKS.md`. Existing door editing remains; keep Beta separate.

## Files changed in this phase

- Viewer/UI: `apps/web/src/app/App.tsx`, `styles.css`, and new `controls/WalkthroughControls.tsx`.
- Shared player/camera/animation: `controls/FirstPersonPlayer.tsx`, `playerFallRecovery.ts`, and new `WalkingAvatar.tsx`, `thirdPersonCamera.ts`, `walkthroughSettings.ts`.
- Scene and physics: `scene/PlanScene.tsx`, `scene/scenePresentation.ts`, `scene/StaticShadowCache.tsx` (comment), `physics/PlanWalkthrough.tsx`, `geometry/physicsGeometry.ts`, `geometry/playerSpawnCatalog.ts`, `geometry/spatialSpawn.ts`.
- Coverage and loading audit: new `controls/walkthroughSettings.test.ts`, `walkthroughPhysics.test.ts`, `walkingAvatarAsset.test.ts`; `apps/web/scripts/build-load-report.mjs` adds the avatar to the deferred-feature guard.
- New local package/importer: `apps/web/public/assets/walkthrough/person.glb`, `asset-lock.json`, `LICENSE.txt`; `scripts/prepare-walkthrough-avatar.py`.
- Notes/evidence: this feature note, `docs/MANUAL_CHECKS.md`, `NEXT_TASKS.md`, `NEW_CHAT_HANDOFF.md`, `README.md`, `TESTING_STRATEGY.md` and `artifacts/walkthrough/`.

All existing unrelated modified/untracked files were retained. No backend or reconstruction source was changed by this phase.
