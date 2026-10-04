# PlanScape Next Tasks

This is the shared, version-controlled working backlog. It is intentionally ordered: structural correctness and safe traversal come before visual decoration. Completed tasks move to the history section; this file is reviewed and shown after each completed task.

## Next up

- [ ] **Manual structural-review cross-check** - the user has confirmed the small wall-junction/ceiling gaps are fixed in the saved Golden project. Broader checks remain: revisit candidate wall authoring and balcony/exterior-edge classification against several uploaded plans before relying on it for production use. Verify the reviewed curb, railing, access-opening, and collider result visually and against source measurements. Larger/diagonal gaps still need explicit review; see `SURFACE_SEAMS.md`.

- [ ] **Room geometry beyond rectangles (deferred by user)** - support reviewed simple room polygons and non-rectangular exterior footprints when requested. Continue to reject self-intersections and ambiguous geometry; do not invent measurements or placement from AI observations.

- [ ] **Interior realism visual acceptance** - original sofa options are restored; only twelve rejected authored sofas are hidden. Review the latest Serene ivory and Mayfair grey five-seat L sofas plus the matching Mayfair two-/three-seater set; approved sofas and sourced replacements remain. The four new beds have broad oak, rounded storage, low open-slat and low curved styles; bedding holes/intersections are repaired across all eight source-linen beds. Check these in the actual 3D preview, then placement, lighting, save/reopen and GPU performance. See `INTERIOR_REALISM.md`; photographic-interior quality is not complete.

- [ ] **Door editor visual acceptance and future interaction** - the focused editor pass is implemented and live-checked: shared preview/placement, main-entry finishes, true default reset, decorative jambs/hardware, saved open/closed state and validated mm/feet width/height editing. Room labels follow the checkbox inside the studio. Approve appearance/alignment and resized-door traversal in the user's normal browser. Closed doors remain visual-only; per-door interaction, animation and physical blocking are future work. Keep this separate from ceiling fans; see `DOOR_STUDIO.md`.

- [ ] **Ceiling fan acceptance and placement** - focused QA on 2026-10-05 checked all four designs in a furnished synthetic room, actual downloaded save/reopen, overview and stationary first-person rendering at edited height/drop. Repaired elevated-room mounting and disconnected downrods, blade screws and fandelier prism/ring joins. Human appearance approval and normal Chrome/Edge mouse-look/traversal remain pending, along with fandelier GPU profiling and false-ceiling clearance. Fans remain stationary. Keep this separate from Doors; see `CEILING_FAN_QA.md`.

- [ ] **Free ceiling-fixture placement from top view and first person** - allow individually positioned fans and chandeliers within a reviewed room's ceiling footprint, including multiple fixtures per room, instead of always centring one fixture of each family. Keep this workflow inside the existing Ceiling tab: choose a design, explicitly start placement, temporarily hide the ceiling in a room top view so furniture remains visible, then click to place and drag/rotate/duplicate/delete. Store each mounting position, rotation and drop in the decorative project layer; retain old centred saves and keep false-ceiling fitting separate. Drop remains an independent mm/feet-and-inches control; show relevant fan/wall/false-ceiling clearance warnings. In first person, release the cursor with Esc to select/edit a fixture, or use Place from above and Return to walkthrough with the exact player position and viewing direction restored. Preserve canonical floor-plan geometry and the reconstruction pipeline.

- [ ] **False-ceiling and chandelier acceptance** - approve the four new layered-cove, moulded-coffer, walnut-slat and oval designs plus Beaumont crystal, Veneto glass, Atelier alabaster and Camellia blossom chandeliers in rooms of different sizes. Check fan/ceiling clearance, save/reopen and first-person placement. Legacy choices are retained; emissive lenses are not room-illuminating light fixtures or baked global illumination.

- [ ] **Room lighting acceptance and fixture illumination** - physically scaled PBR wall surfaces, artistic sun/exposure controls, bounded window daylight, soft shadows, optional skirting and saved Editing/Presentation settings are implemented. Approve the furnished synthetic benchmark in overview and first person, then add controlled ceiling-fixture illumination and improve reflection/occlusion quality. Test ordinary laptops and full apartments before production promises. See `ROOM_REALISM.md`.

- [ ] **Move existing objects without starting a new placement — user-reported bug** - after furnishing a project, in overview or first person, opening Edit interiors and clicking an existing object does not let the user move it. The reported workaround is to enter the catalogue and start placing another object; once the main viewport returns, other existing objects become movable. Provide a direct Edit objects / View 3D route from the studio so existing items can be selected and dragged without choosing or placing a new item. Investigate catalogue/viewport transitions and selection/drag gating; ensure released-cursor first-person editing works, selection does not accidentally create an object, and movement/elevation persist through save/reopen. Keep this focused repair ahead of broader editing usability work; the workaround is recorded, not an accepted final workflow.

- [ ] **Interior editing usability pass** - save/reopen all interior, wall-finish, and ceiling decisions reliably; add undo/redo where useful; improve selection feedback and placement controls without changing the canonical floor-plan schema.

- [ ] **Plan import/reconstruction accuracy QA** - expand deterministic validation and review diagnostics for scale, room placement, walls, openings, exterior edges, and floor coverage. Add representative plan fixtures before enabling broader production use.

- [ ] **Multi-storey and stairs model** - add explicit storeys, vertical connections, stairs, and level-aware navigation. This requires a schema extension and should follow the single-level structural review work.

- [ ] **Project persistence for hosting** - retain the current local project-file workflow as an export/import format, then add a backend database and object storage only when authentication, collaboration, or hosted persistence is required.

- [ ] **Production hardening** - performance budgets, asset loading/code splitting, error reporting, security review, accessibility, backups, and deployment configuration.

## Recently completed

- [x] Focused ceiling-fan construction/placement check: preserved the four models and IDs; aligned mounting with room-surface elevation and repaired suspension, screw and glass-retaining joins. All four actual downloaded QA projects reopened with unchanged source/furnishings, 762 mm drop and 3000 mm height. Four furnished stationary first-person views and reopened overview screenshots recorded. Added 14 regressions; 471 frontend and 199 backend tests pass with type/lint/build checks. User appearance approval, normal-browser traversal and controlled performance/clearance checks remain pending above.

- [x] Door-size and room-label follow-up: studio labels now honor the checkbox. Added width/height controls in mm or feet/inches, source-size reset, wall bounds/height and aperture-overlap validation, separate saved user edits and legacy project compatibility. Aperture, fitted assembly and structural colliders use the same validated effective plan; source review/fixtures stay untouched. Eight regression tests added; 457 frontend and 199 backend tests pass with lint/type checks/build.

- [x] Door editor correctness and preview pass: selected-door 3D preview and compact apartment editing, four existing styles with bilateral detail/hardware, aperture-contained three-piece jambs, main-entry finish support, true default reset and saved global open/closed state. Sliding glazing and empty pass-throughs retain their original semantics. Canonical plan/reconstruction and collision behavior are unchanged. Ten regression tests added; 449 frontend tests and 199 backend tests pass with lint, type checks and build. Live main-menu export/import and cursor-released first-person editing checked. User visual acceptance and physical door interaction remain separate above.

- [x] Bounded surface-seam repair: identified a 30 mm Drawing / Foyer wall-end/ceiling mismatch in the supplied saved Golden project. Added shared renderer/collider junction seals up to 40 mm, aperture-clearance guards, continuous-wall fitting for rectangular ceilings and false ceilings, and endpoint paint continuation. Canonical measurements and floor-coverage audits remain unchanged. Eleven regression tests added; all 439 frontend tests, lint, type checking and build pass. Live project import/rendering checked; user confirmed the reported gaps are fixed on 2026-10-04. Broader structural acceptance remains separate above.

- [x] First room-realism pass: existing wall finishes now share physically scaled colour/normal/roughness maps; base paint has subtle deterministic microtexture. Added main-menu exposure/sun controls, Editing/Presentation quality, up to two window-anchored daylight approximations and optional room-facing skirting clipped to the existing wall solids. Closed ceilings cast shadows; both wall faces have correct outward normals. Project JSON and refresh recovery retain settings. A furnished synthetic benchmark, geometry/save/UV tests and live overview/first-person QA are included. No reconstruction, collider or canonical schema rewrite. User visual approval and production-device testing remain pending above.

- [x] Four premium chandelier additions: tiered cut crystal, eight-arm fluted glass, six-lantern alabaster dining rail and layered glass blossom. Separate detailed construction/materials, shared preview/placement, ceiling-anchored adjustable suspension and saved-ID validation. Added mm / feet-and-inches ceiling drop controls (live checked 2′6″ = 762 mm). Reused ceiling preview renderer slots to prevent eight-to-eight group switches from evicting the apartment's WebGL context. Existing chandeliers retained; furnished-room acceptance remains pending above.

- [x] Detailed ceiling release: upgraded each existing fan type (three-, four-, five-blade and fandelier) with attached shaped blades, mounting screws, motor vents/seams, canopies and fixed PBR finishes. Added four distinct room-sized false ceilings with moulding, actual slats, curved relief and exposed light lenses. Shared preview/placement models, ceiling-plane anchoring, drop/footprint tests and saved-ID compatibility; existing false ceilings and chandeliers retained. No reconstruction/schema rewrite or new asset download. Visual acceptance remains pending above.

- [x] Rectangular marble table revision and recliner: Grigio and Crema now have rectangular marble tops and four corner legs, preserving saved IDs/dimensions. Added the fixed-finish Espresso leather lounge recliner under Sofas with raised footrest, upholstery seams, mechanism detail and side controls. Fixed pose; animated reclining is not implemented. Asset, catalogue and save/reopen regression checks pass; user visual acceptance remains pending.

- [x] Premium dining and bedside tables: added grey marble, cream marble/walnut, and clear glass dining tables plus two distinct bedside designs (walnut drawer cabinet and sculpted grey stone pedestal) in Furniture → Tables. Fixed PBR materials, bevelled tops, carved supports, glass fittings, shared preview/placement geometry and editable physical bounds. User visual acceptance remains part of the interior realism task above.

- [x] Flooring Studio redesign: separate Flooring navigation, 25 curated options with local CC0 PBR maps, physical mm/feet tile and plank sizes, 90-degree pattern rotation, grout/layout/finish controls, actual-room preview and room focus, legacy finish compatibility, project JSON persistence and IndexedDB refresh recovery. Door finishes moved to their own tab; walls and reconstruction remain unchanged. Browser QA verified applied herringbone/marble and restored rotated porcelain settings. See `FLOORING_STUDIO.md` for validation, asset credits and real-time rendering limitations.

- [x] Mayfair L finish variants: added dark beige/taupe with lighter beige pillows and deep navy-grey with slate pillows. Both keep the original grey L shape, five seats, fabric relief/sheen, dimensions and feet; the grey original stays. Shared geometry avoids duplicate mesh downloads. Catalogue, unchanged mesh, fixed finish, dimensions, save/reopen and asset-hash tests pass; live visual acceptance remains pending.

- [x] Reference-inspired sofa release: two new fixed-finish five-seat L sofas (rounded ivory Serene and tailored grey Mayfair) and one matching Mayfair two-/three-seater pair. Added sculpted loose cushions, piping, cloth relief/sheen, continuous L bases and front-left L previews; retained all previously offered sofas and saved IDs. Actual mesh/bounds, pairing, material, floor anchoring and project round-trip checks pass. User visual acceptance remains pending above.

- [x] Sofa-scope correction and bedding repair: restored the fifteen original sofas, retaining approved/source replacements and hiding only twelve recent authored additions. Replaced per-face linen masking with five complete connected components, corrected mattress/duvet intersections, differentiated all four latest bed frames/bedding and revised model-cache URLs. Added regression tests for original-sofa availability and duvet surface coverage. In-app visual approval remains pending above.

- [x] Sofa curation and headboard-free/low-bed release: retained Heritage jacquard and Tufted leather salon unchanged. Added a detailed carved linen sofa and licensed product-authored champagne velvet sofa. Added two headboard-free and two low-headboard beds; the over-broad sofa filtering and defective bedding in that initial release are corrected above.

- [x] Bed revision and seating/office expansion: retained the first Cloud bed and original carved oak bed; replaced the other four new bed geometries with distinct detailed frames and CC0 source folded linen while preserving saved IDs. Added three L sofas, two two-seaters, two three-seaters, one mesh office chair and a white lacquer study desk with metal stand. Automated mesh, material, dimension and save/open checks cover all additions; user visual approval remains pending.

- [x] Luxury collection expansion: 45 distinct fixed-finish additions (five each in Beds, Sofas, Chairs, Tables, Storage, Appliances, Bathroom fixtures, Miscellaneous, and five Decor). Includes 16 further CC0 source meshes and 29 original authored meshes with shared PBR surface maps/materials. Existing catalogues and reconstruction remain intact. Preview/placement share geometry, default dimensions preserve shape, and all new IDs round-trip in project files. In-app visual acceptance remains pending above.

- [x] First curated interior-realism implementation: nine locally bundled CC0 meshes with authored PBR textures, fixed finishes, Furniture → Miscellaneous, shared model/preview adapter, physical-bounds normalization, isolated loading, material-lighting toggle and regression tests. In-app visual acceptance remains pending above.

- [x] Candidate save/open project workflow, including separately stored furniture/interior state.
- [x] Candidate room placement and room-size editing in millimetres and feet/inches.
- [x] Human-reviewed opening placement from the calibrated blueprint, including deterministic wall-relative offsets and renderer/collider parity.
- [x] Candidate balcony, terrace, and exterior-edge review, including explicit exposed-edge curbs, descriptor-driven rails, and matching safety colliders.
- [x] Candidate structural-wall authoring with human-reviewed millimetre endpoints, thickness, height, role, and conflict validation.
- [x] Ceiling editor vertical slice: room-targeted false-ceiling features, fans, and chandeliers as decorative layers.
- [x] Premium ceiling catalogue parity pass: four distinct false ceilings, four fans, and four chandeliers share the exact same 3D model between catalogue preview and placed scene output.
- [x] Interior door design editor: visual finish selection for validated doors only.
- [x] Floor finishes editor: room-scoped decorative floor material overlays with project save/open support.
- [x] Basic furniture, decor, wall-finish, and room-focus editing workflows.
- [x] Adjustable global wall/ceiling height, with 3000 mm (about 10 ft) as the current default.
- [x] Initial premium furniture, appliance, bathroom-fixture, recliner, wardrobe, television, and relief wood-finish catalogues.
- [x] Golden-only exposed-edge railing/collider baseline (Phase 3B).

## Notes

- Canonical dimensions remain millimetres; the renderer uses 1000 mm = 1 world unit = 1 metre.
- AI evidence remains observations only. Geometry, walls, openings, balconies, railings, colliders, and placement remain deterministic code plus explicit human review.
- A future balcony task must not automatically remove walls or add a railing merely because the AI labelled a space as a balcony.
