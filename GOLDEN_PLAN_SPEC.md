# Vue 3735 Golden Apartment Reconstruction Specification

## Authority and scope

The authoritative source is `docs/references/vue_exact_measurements.pdf`. It is the authority for printed dimensions, labels, visible wall topology, and opening symbols. This fixture is a manual deterministic reconstruction; it does not include AI, OCR, PDF parsing, or an upload flow.

Millimetres remain canonical. The PDF confirms unit scale through explicit millimetre annotations, but it does not provide a complete global dimension chain, wall schedule, door schedule, ceiling height, or survey coordinates. The normalized `FloorPlan` in `apps/web/src/fixtures/goldenApartment.ts` remains the sole renderer and physics source of truth.

## Coordinate and confidence model

- Origin: north-west interior corner of `BED ROOM-1`.
- Plan `x`: right on the PDF, mapped to Three.js world `X`.
- Plan `y`: down on the PDF, mapped to Three.js world `Z`.
- Elevation and height: Three.js world `Y`.
- Scale: `1000 mm = 1 Three.js world unit = 1 metre`.
- `EXACT`: printed or explicitly dimensioned source value.
- `DERIVED`: deterministic result from exact extents and unambiguous shared alignments.
- `ESTIMATED`: deterministic choice where the source lacks a closed chain or schedule.

Exact room dimensions are never stretched to close estimated global gaps. Wall thickness, height, opening offset, opening width, opening sill, and opening height remain estimated unless explicitly stated otherwise.

## Dimensioned room inventory

All 25 width/depth pairs below are exact PDF transcriptions. Placement confidence applies only to the reconstructed global origin.

| ID | PDF label | Exact size (mm) | Origin (mm) | Placement |
|---|---|---:|---:|---|
| `room_bed_1` | BED ROOM-1 | 4270 x 3485 | 0, 0 | EXACT |
| `room_toilet_1` | TOILET-1 | 2740 x 1675 | 0, 3635 | DERIVED |
| `room_bed_2` | BED ROOM-2 | 4270 x 3350 | 0, 5460 | DERIVED |
| `room_balcony_west` | 1530 WIDE BALCONY | 1530 x 3350 | -1680, 5460 | DERIVED |
| `room_toilet_2` | TOILET-2 | 2740 x 1530 | 0, 8960 | DERIVED |
| `room_dress_bed_2` | DRESS | 1430 x 1530 | 2890, 8960 | DERIVED |
| `room_master_toilet` | M.TOILET | 2740 x 1980 | 0, 10640 | DERIVED |
| `room_master_dress` | M.DRESS | 2500 x 1980 | 2890, 10640 | DERIVED |
| `room_master_bed` | M.BED ROOM | 5340 x 3960 | 0, 12770 | DERIVED |
| `room_balcony_master` | 1530 WIDE BALCONY | 5340 x 1530 | 0, 16880 | DERIVED |
| `room_toilet_3` | TOILET-3 | 1525 x 2590 | 4420, 0 | DERIVED |
| `room_dress_bed_3` | DRESS | 1525 x 1270 | 4420, 2690 | DERIVED |
| `room_bed_3` | BED ROOM-3 | 3395 x 3960 | 6145, 0 | DERIVED |
| `room_living` | LIVING | 5120 x 6480 | 4420, 4110 | DERIVED |
| `room_drawing` | DRAWING / Foyer | 3960 x 5490 | 9690, 0 | DERIVED |
| `room_powder` | P.ROOM | 1530 x 2130 | 9690, 6920 | ESTIMATED |
| `room_maid` | M.ROOM | 2230 x 2130 | 11370, 5700 | ESTIMATED |
| `room_maid_toilet` | M.TOI | 2230 x 1070 | 11370, 7980 | ESTIMATED |
| `room_study` | STUDY ROOM | 3960 x 2230 | 9690, 9200 | DERIVED |
| `room_pooja` | POOJA | 1620 x 1500 | 9540, 11580 | ESTIMATED |
| `room_store` | STORE | 2440 x 1500 | 11310, 11580 | ESTIMATED |
| `room_dining` | DINING | 4050 x 5265 | 5490, 10590 | DERIVED |
| `room_master_sitout` | 2605 WIDE SIT-OUT | 4050 x 2605 | 5490, 16005 | DERIVED |
| `room_kitchen` | KITCHEN | 3960 x 3660 | 9690, 13230 | DERIVED |
| `room_utility` | 1330 WIDE UTILITY | 3960 x 1330 | 9690, 17040 | DERIVED |

## Circulation-space inventory and floor coverage

The original fixture generated floors only for printed room rectangles. The PDF also contains unlabeled interior passage floor, so those regions rendered as black voids. The correction adds only visibly supported circulation polygons; it does not add a universal slab.

| ID | Purpose | Polygon bounds (mm) | Confidence | Source reasoning |
|---|---|---:|---|---|
| `room_passage_bedroom_west` | Bed Room 1, Toilet 1, Bed Room 2, and Living approach | x 2740..4420, y 3485..5460 | DERIVED | Bounded by exact adjacent room faces and visibly continuous in the PDF. |
| `room_passage_powder` | Short Living-to-Powder approach | x 9690..11220, y 5490..6920 | ESTIMATED | The floor and Powder door are visible; the estimated lower edge makes Powder share the PDF-supported Study/service boundary. |

Nine deterministic traversal waypoints cover Drawing/Foyer, Living, both western bedroom approaches, Dining, Master Bedroom approach, Kitchen approach, Study/service circulation, and Powder approach. Validation fails if any waypoint is outside all room/circulation polygons.

Apparent gaps around shafts, the common lobby, façade returns, and wall bands remain empty because they are not apartment walkable floor.

### Walkability seams and traversal supports

Two independent diagnostics are required. The opening-adjacency audit measures continuous floor across every implemented connection and retains its explicit 50 mm reconstruction-seam tolerance. The floor-edge-to-wall-face audit measures architectural floor termination against solid wall faces and uses a separate 5 mm flush tolerance. Five millimetres is below the 25-30 mm visible defect scale and far below the 40 mm wall-continuation tolerance; it allows only insignificant reconstruction rounding and is not borrowed from doorway-gap logic.

The first audit originally found a 200 mm Toilet 3/Bed 3 room separation around a 150 mm wall band. The opening connector is now restricted to the canonical wall faces x 5970..6120 mm over doorway y 900..1700 mm. Two separate 25 mm wall-face supports cover x 5945..5970 and x 6120..6145 over y 0..3960. This removes both the doorway gap and the solid-wall floor-edge gaps without overlapping coplanar support meshes or changing any exact room rectangle.

Manual acceptance then exposed the second defect class. `room_drawing` has a derived south floor edge at y 5490 mm. Canonical `wall_h_5595_9690_13650` is horizontal at y 5595 mm with estimated 150 mm thickness, so its Drawing-facing face is y 5520 mm: a measured 30 mm separation. The same estimated consolidation leaves the Maid Room north edge at y 5700 mm 30 mm from the opposite face at y 5670 mm. The earlier diagnostic missed both because neither lies inside a room-to-room opening corridor.

Changing Drawing's exact 3960 x 5490 dimensions is prohibited, and moving the shared estimated wall to one room would enlarge the defect on the other side. The smallest evidence-safe correction is therefore two documented non-room supports: `floor_wall_seam_drawing_service` at x 11220..13650, y 5490..5520, and `floor_wall_seam_maid_service` at x 11370..13600, y 5670..5700. The Powder approach already covers x 9690..11220 on the Drawing side. All five supports use the same deterministic polygon for their visible floor and Rapier trimesh collider.

The complete axis-aligned audit covers all 27 represented room/circulation polygons and reports room ID, edge, wall ID/orientation, centerline, thickness, both wall faces, selected room-facing face, separation, longitudinal overlap, source confidences, support coverage, and classification. Before correction it found seven relationships: five 25 mm relationships along the Toilet 3/Dress 3/Bed 3 partition and two 30 mm Drawing/Maid-side relationships. After correction it reports zero `FLOOR_TO_WALL_SEAM_DEFECT` results. Shafts, exterior voids, openings, and unsupported topology are not filled by this audit.

### Final connected uncovered-region audit

The edge and opening audits could not enumerate an uncovered cell formed at a perpendicular wall junction. The final pure diagnostic therefore creates one exact breakpoint grid from every Golden room/support polygon, doorway threshold, and floor-level segmented wall-solid bound inside the room-inventory envelope. It marks floor or structural cells occupied, joins the remaining cells by shared four-way edges, sums their exact area, and reports bounds, enclosure, nearest spaces, nearest canonical walls, source interpretation, and classification. Stable coordinate ordering makes repeated fixture output deterministic; the calculation has no React dependency.

Before correction, the user-visible remaining strip was x 11220..11370 mm and y 5670..5700 mm, area 4500 mm2 (0.0045 m2), enclosed between `room_passage_powder`, `room_drawing`, and `room_maid`, nearest `wall_h_5595_9690_13650` and `wall_v_11295_5700_9050`. Its classification was `MISSING_INTERSTITIAL_FLOOR`. The Powder approach stopped at x 11220, the Maid north-face support began at x 11370, and the perpendicular partition began at y 5700, leaving a 150 x 30 mm cell below the horizontal wall face that neither the parallel-edge audit nor the opening audit could see.

The exhaustive pass also found a secondary enclosed 22500 mm2 (0.0225 m2) cell at x 2740..2890 and y 10490..10640. It lies beneath the source-supported Toilet 2 / Dress 2 / Master Toilet / Master Dress cross-junction, nearest canonical walls `wall_h_10565_0_2740`, `wall_h_10565_2890_5490`, `wall_v_2815_8960_10490`, and `wall_v_2815_10640_12620`. The orthogonal wall spans stopped at adjacent room faces, leaving the under-partition slab cell absent. It was also classified `MISSING_INTERSTITIAL_FLOOR`.

Exact printed room polygons and all 54 canonical walls remain unchanged. The correction adds only `floor_interstitial_service_junction` over x 11220..11370, y 5670..5700 and `floor_interstitial_wet_core_junction` over x 2740..2890, y 10490..10640. Both are non-spawnable estimated architectural support polygons and enter the existing floor ShapeGeometry and Rapier trimesh paths from the same polygon. They add two ESTIMATED support evidence entries and no environment evidence.

The post-correction audit reports these nine intentionally uncovered connected components. Component area can be smaller than its bounding rectangle where a wall occupies part of that rectangle.

| ID | Bounds (plan mm); area | Nearest spaces | Nearest canonical walls | Enclosure | Classification and source interpretation |
|---|---|---|---|---|---|
| `golden_uncovered_region_01` | x -1680..0, y 0..5210; 7.4878 m2 | Bed 1, Toilet 1, west balcony | `wall_h_3560_0_4270`, `wall_h_5335_n1680_n150`, `wall_v_n125_0_3485`, `wall_v_n125_3635_5310`, `wall_h_n125_0_4270`, `wall_v_n1805_5460_8810` | Exterior | `DOCUMENTED_EXTERIOR_VOID`: open west-facade space outside the irregular apartment; no apartment slab is inferred. |
| `golden_uncovered_region_02` | x -150..0, y 5310..5460; 0.0225 m2 | west balcony, Bed 2, Toilet 1 | `wall_h_5335_n1680_n150`, `wall_h_5385_0_4270`, `wall_v_n125_3635_5310`, `wall_v_n75_5460_8810` | Enclosed | `DOCUMENTED_SHAFT`: source-visible west-facade wet-stack/ventilation recess at Toilet 1; intentionally open. |
| `golden_uncovered_region_03` | x 13600..13750, y 5490..5700; 0.0225 m2 | Drawing/Foyer, Maid Room | `wall_h_5595_9690_13650`, `wall_v_13725_5700_7830`, `wall_v_13775_0_5490` | Exterior | `DOCUMENTED_EXTERIOR_VOID`: common/service-lobby facade return outside reconstructed apartment floor. |
| `golden_uncovered_region_04` | x 13600..13750, y 7830..7980; 0.0225 m2 | Maid Room, Maid Toilet | `wall_h_7905_11370_13600`, `wall_v_13725_5700_7830`, `wall_v_13725_7980_9050` | Exterior | `DOCUMENTED_EXTERIOR_VOID`: service-facade recess; no internal Maid circulation is invented. |
| `golden_uncovered_region_05` | x -150..0, y 8810..8960; 0.0225 m2 | west balcony, Bed 2, Toilet 2 | `wall_h_8885_0_4320`, `wall_h_8935_n1680_n150`, `wall_v_n125_8960_10490`, `wall_v_n75_5460_8810` | Enclosed | `DOCUMENTED_SHAFT`: source-visible west-facade wet-stack/ventilation recess at Toilet 2; intentionally open. |
| `golden_uncovered_region_06` | x 13650..13750, y 9050..9200; 0.0150 m2 | Study, Maid Toilet | `wall_h_9125_9690_13650`, `wall_v_13725_7980_9050`, `wall_v_13775_9200_11430` | Exterior | `DOCUMENTED_EXTERIOR_VOID`: source facade step outside the room polygons. |
| `golden_uncovered_region_07` | x -1680..0, y 9060..18610; 13.8190 m2 | master balcony, Master Bedroom, Master Toilet, Toilet 2, west balcony | `wall_h_10565_0_2740`, `wall_h_12695_0_5390`, `wall_h_16805_0_5340`, `wall_h_18535_0_5340`, `wall_h_8935_n1680_n150`, west facade verticals | Exterior | `DOCUMENTED_EXTERIOR_VOID`: open west exterior beside the irregular apartment and balconies. |
| `golden_uncovered_region_08` | x 13650..13750, y 16890..17040; 0.0150 m2 | Kitchen, Utility | `wall_h_16965_9690_13650`, `wall_v_13775_13230_16890`, `wall_v_13775_17040_18370` | Exterior | `DOCUMENTED_EXTERIOR_VOID`: east-facade step between Kitchen and Utility. |
| `golden_uncovered_region_09` | x 13650..13750, y 18370..18610; 0.0240 m2 | Utility | `wall_h_18495_9690_13650`, `wall_v_13775_17040_18370` | Exterior | `DOCUMENTED_EXTERIOR_VOID`: utility facade termination beyond the room floor. |

Final result: 2 `DOCUMENTED_SHAFT`, 7 `DOCUMENTED_EXTERIOR_VOID`, 0 `AMBIGUOUS`, 0 `MISSING_CIRCULATION_FLOOR`, and 0 `MISSING_INTERSTITIAL_FLOOR` regions. Non-authoritative environment ground remains excluded from this architectural audit. Its physical world-support box now continues beneath these locations, but that does not change their source-plan classifications or create architectural floor.

## Canonical wall reconstruction

The invariant is one physical wall = one centerline + one thickness. Room faces first produce candidate centerlines. Each elementary longitudinal span then consolidates only candidates whose physical wall boxes touch or overlap; merely nearby walls remain separate and are reported for review. Candidate consolidation uses a deterministic midpoint and the maximum supported thickness. Sub-300 mm coordinate-transition slivers are absorbed only when the adjacent centerline is within the 40 mm hardening tolerance.

The hardening audit found that span-wise consolidation could leave two end-to-end fragments on centerlines reconstructed independently from adjacent room rectangles. Although those fragments did not overlap longitudinally, their 12.5-30 mm lateral offsets exposed adjacent box faces as layered strips or narrow seams. Deterministic continuation snapping now forms components only from same-orientation lines whose endpoints meet exactly and whose centerlines are no more than 40 mm apart. Each component resolves to the coordinate of its longest member, with coordinate/start/end tie-breaks. Lines coalesce before and after snapping, so output is independent of source candidate order. The 40 mm limit is below one-third of the 150 mm internal-wall estimate and below the known 75 mm Pooja jog, so it closes reconstruction noise without flattening that supported architectural return.

| Setting | Value | Confidence |
|---|---:|---|
| Internal thickness | 150 mm | ESTIMATED |
| External thickness | 250 mm | ESTIMATED |
| Wall/ceiling height | 3000 mm | ESTIMATED |
| Suspicious parallel tolerance | 200 mm | Diagnostic threshold |
| Substantial overlap | 500 mm | Diagnostic threshold |
| Junction endpoint tolerance | 100 mm | Diagnostic threshold |
| End-to-end continuation snap | at most 40 mm | Hardening rule |
| Suspicious short wall | less than 300 mm | Diagnostic threshold |
| Tiny segmented solid | less than 100 mm | Diagnostic threshold |

### Pre-correction diagnostic

The pure audit found eight confirmed `POSSIBLE_WALL_FACE_DOUBLE_ENCODING` pairs and one ambiguous pair:

| Candidate pair | Separation / overlap (mm) | Resolution |
|---|---:|---|
| `h10565` / `h10590` western Living return | 25 / 970 | Canonical span at y 10577.5 |
| `h2615` / `h2665` Toilet 3/Dress boundary | 50 / 1525 | Canonical span at y 2640 |
| `h5565` / `h5625` Foyer/service boundary | 60 / 2230 | Canonical overlap at y 5595 |
| `v4345` / `v4395` Bed 2 dress/Living junction | 50 / 1530 | Canonical overlap at x 4370 |
| `v5415` / `v5465` Master Dress/Dining junction | 50 / 1980 | Canonical overlap at x 5440 |
| `v5415` / `v5465` balcony/sit-out return | 50 / 1530 | Canonical exterior overlap at x 5440 |
| `v6020` / `v6070` Toilet 3/Bed 3 | 50 / 2590 | Canonical span at x 6045 |
| `v6020` / `v6070` Dress 3/Bed 3 | 50 / 1270 | Canonical span at x 6045 |
| `v9465` / `v9615` Pooja/Dining boundary | 150 / 1500 | Source-supported open edge represented on canonical x 9540 span |

The earlier correction removed the overlapping wall-face pairs. The hardening audit then found five end-to-end `JUNCTION_FRAGMENT` clusters that the overlap-only audit could not see:

| Walls before hardening | Orientation | Separation; endpoint distance (mm) | Lengths (mm) | Thicknesses (mm) | Segmented solids | Confidence | Resolution |
|---|---|---:|---:|---:|---:|---|---|
| `wall_h_10565_2890_4420` / `wall_h_10577_5_4420_5490` | horizontal | 12.5; 12.5 | 1530 / 1070 | 150 / 150 | 2 | ESTIMATED / ESTIMATED | snapped to y 10565 and coalesced |
| `wall_h_5565_9690_11370` / `wall_h_5595_11370_13650` | horizontal | 30; 30 | 1680 / 2280 | 150 / 150 | 2 | ESTIMATED / ESTIMATED | snapped to y 5595 and coalesced |
| `wall_v_4345_4110_8960` / `wall_v_4370_8960_10590` | vertical | 25; 25 | 4850 / 1630 | 150 / 150 | 3 | ESTIMATED / ESTIMATED | snapped to x 4345 and coalesced |
| `wall_v_5415_12620_16880` / `wall_v_5440_10590_12620` | vertical | 25; 25 | 4260 / 2030 | 150 / 150 | 4 | ESTIMATED / ESTIMATED | snapped to x 5415 and coalesced |
| `wall_v_5415_12620_16880` / `wall_v_5440_16880_18610` | vertical | 25; 25 | 4260 / 1730 | 150 / 250 | 4 | ESTIMATED / ESTIMATED | snapped to x 5415; thickness transition retained |

After hardening there are zero duplicate, near-duplicate, wall-face-double, junction-fragment, sub-tolerance wall-box gap, or tiny-solid findings. The remaining structural report contains three `VALID_ARCHITECTURAL_STRUCTURE` pairs: the exact x 5415 internal/external thickness transition and the two documented 75 mm Pooja-jog relationships. Diagnostic gap math measures wall-box-to-wall-box distance, including both end caps; the earlier centerline-to-box calculation produced false 12.5-30 mm perpendicular-gap reports even where physical boxes already met.

### Wall join model

No CSG or apartment-wide custom mesh is used. Exact same-centerline, same-thickness continuations coalesce into one canonical wall. A same-centerline thickness transition remains two end-to-end boxes. Perpendicular L/T/cross joins retain the existing deterministic rectangular end caps, whose half-thickness extents meet or overlap at the canonical junction. This is the minimum butt/overlap model needed here; it does not add giant boxes or render offsets. Segmentation remains the sole wall-solid source for both meshes and colliders.

## Exterior wall audit

The exterior subset was audited separately and has no duplicate or wall-face-double pair after canonicalization. The irregular footprint is retained:

- west balcony outer wall at x -1805 and its separate inner partition at x -75;
- master balcony and sit-out southern edges at different y coordinates;
- utility southern edge and right-side service façade returns;
- discontinuous right façade centerlines around Drawing, M. Room/M. Toilet, Study, Store, Kitchen, and Utility;
- balcony columns, shafts, and common-building edges are not flattened into a rectangle.

These lines represent supported balcony/service boundaries or façade returns. Phase 3A cuts only PDF-coded openings into an existing canonical wall; tiny façade ornament and unmodeled shaft faces remain outside normalized structural scope.

## Non-authoritative environment ground

`non_authoritative_environment_ground` is explicitly classified `NON_AUTHORITATIVE_ENVIRONMENT_GROUND`. It is a developer walkthrough surface, not a normalized room, PDF-derived geometry, a reconstructed lobby, or an architectural evidence entry. It is excluded from room counts, exact/derived/estimated confidence counts, architectural floor diagnostics, and spatial start selection.

The failed environment model used four non-overlapping rectangles around the room-inventory bounding cutout x -1680..13750 mm and y 0..18610 mm. That subtraction assumed everything inside the rectangular cutout belonged to apartment floor. The actual apartment is irregular, so west-facade recesses, service-side facade steps, balcony-perimeter space, and the common/Maid entrance recesses inside the cutout had no environment mesh or Rapier collider. The black exterior pockets were therefore real missing world-support geometry, not render ordering, clipping, material, wall, support-polygon, or architectural-floor defects.

The corrected descriptor retains architectural plan bounds x -1805..13875 mm and y -125..18735 mm, then applies the existing 10000 mm margin on all four sides. The continuous environment bounds are x -11805..23875 mm and y -10125..28735 mm, width 35680 mm and depth 38860 mm. One 100 mm-thick box has world dimensions `[35.68, 0.1, 38.86]`, center `[6.035, -0.055, 9.305]`, and a top surface at plan elevation -5 mm / world Y -0.005. The 5 mm separation keeps grass below accepted architectural floors at Y 0 without moving the apartment or producing coplanar flicker.

The box deliberately continues beneath apartment floors, room polygons, walls, supports, balconies, shaft locations, and source-classified exterior voids. This is correct because it is game-world support, not an apartment slab. `PlanScene` derives one immutable transform and supplies that same dimensions/position/rotation descriptor to the visible grass box and the fixed Rapier cuboid collider. No footprint, shaft, void, or polygon hole is subtracted.

Both external thresholds occupy world Y -0.04..0 while the environment support top is Y -0.005, creating 35 mm of vertical overlap. This preserves Drawing/Foyer -> MDG -> environment ground and environment ground -> Maid external D2 -> Maid Room without a step or collider break. The former `main_entrance_safety_landing` remains unnecessary. The environment is still absent from normalized room inventory, architectural floor colliders and diagnostics, evidence counts, and spatial spawn selection. The player can walk onto it after an architectural start. Fall recovery remains a last resort only beyond the finite environment bounds or at other unsupported elevated edges.

## Complete door and open-boundary inventory

Door/open-boundary existence is taken from visible PDF symbols/topology. Because no schedule is supplied, every implemented offset, width, and height is ESTIMATED. Normalized doors use sill 0; `OPEN` entries use a full-height 3000 mm rectangular structural gap. Sliding codes remain zero-sill rectangular traversal approximations, not sliding-door meshes.

Before correction the audit classified 9 inventory connections as implemented, 15 as missing, 1 as ambiguous, and 2 as unsupported. The old `door_bed_2_to_living` cut was on the wrong wall and is replaced by the PDF-supported Bed 2-to-passage D1 plus passage-to-Living connection.

After hardening: 26 implemented connections (25 normalized schema openings plus the open Living/Dining boundary), 1 ambiguous, and 0 unsupported supported connections.

| ID | Spaces | Code | Canonical parent | Offset / width / height (mm) | Confidence | Status |
|---|---|---|---|---:|---|---|
| `door_foyer_to_living` | Drawing/Foyer - Living | D1 | `wall_v_9615_0_11580` | 4300 / 900 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_bed_3_to_living` | Bed 3 - Living | D1 | `wall_h_4035_4420_9540` | 3480 / 900 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_bed_1_to_passage` | Bed 1 - west passage | D1 | `wall_h_3560_0_4270` | 3300 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_toilet_1_to_passage` | Toilet 1 - west passage | D2 | `wall_v_2815_3635_5310` | 215 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_bed_2_to_passage` | Bed 2 - west passage | D1 | `wall_h_5385_0_4270` | 3350 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `opening_passage_to_living` | west passage - Living | OPEN | `wall_v_4345_4110_10590` | 340 / 850 / 3000 | DERIVED existence; ESTIMATED geometry | IMPLEMENTED |
| `opening_bed_2_to_dress` | Bed 2 - Dress 2 | OPEN | `wall_h_8885_0_4320` | 3420 / 800 / 3000 | DERIVED existence; ESTIMATED geometry | IMPLEMENTED |
| `door_dress_bed_2_to_toilet_2` | Dress 2 - Toilet 2 | D2 | `wall_v_2815_8960_10490` | 140 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_toilet_3_to_bed_3` | Bed 3 - Toilet 3 | D2 | `wall_v_6045_0_3960` | 900 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_study_to_living` | Living - Study | D1 | `wall_v_9615_0_11580` | 9650 / 900 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `opening_living_to_powder_passage` | Living - Powder passage | OPEN | `wall_v_9615_0_11580` | 5600 / 800 / 3000 | DERIVED existence; ESTIMATED geometry | IMPLEMENTED |
| `door_powder_to_passage` | Powder passage - Powder | D2 | `wall_h_6845_9690_11220` | 110 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `opening_living_to_dining` | Living - Dining | OPEN | no wall; open boundary | n/a | DERIVED visible continuity | IMPLEMENTED |
| `door_master_bed_to_dining` | Dining - Master Bed | D1 | `wall_v_5415_10590_16880` | 2660 / 900 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `opening_master_bed_to_dress` | Master Bed - Master Dress | OPEN | `wall_h_12695_0_5390` | 4300 / 900 / 3000 | DERIVED existence; ESTIMATED geometry | IMPLEMENTED |
| `door_master_dress_to_toilet` | Master Dress - Master Toilet | D2 | `wall_v_2815_10640_12620` | 460 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `opening_dining_to_pooja` | Dining - Pooja | OPEN | `wall_v_9540_11580_13080` | 0 / 1500 / 3000 | DERIVED existence; ESTIMATED geometry | IMPLEMENTED |
| `opening_dining_to_kitchen` | Dining - Kitchen | OPEN | `wall_v_9615_13080_18610` | 920 / 1200 / 3000 | DERIVED existence; ESTIMATED geometry | IMPLEMENTED |
| `door_store_to_kitchen` | Kitchen - Store | D2 | `wall_h_13155_9540_13750` | 2460 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_maid_to_toilet` | M. Room - M. Toilet | D3 | `wall_h_7905_11370_13600` | 830 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_bed_2_to_balcony` | Bed 2 - west balcony | SLD1 | `wall_v_n75_5460_8810` | 840 / 1600 / 2400 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_dining_to_sitout` | Dining - Sit-out | SLD1 | `wall_h_15930_5490_9540` | 825 / 2400 / 2400 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_master_bed_to_balcony` | Master Bed - balcony | SLD2 | `wall_h_16805_0_5340` | 1470 / 2400 / 2400 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_kitchen_to_utility` | Kitchen - Utility | D2 | `wall_h_16965_9690_13650` | 1410 / 900 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_main_entry_external` | external common lobby - Drawing/Foyer | MDG | `wall_v_13775_0_5490` | 4200 / 1000 / 2400 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `door_maid_service_entry_external` | external service lobby - M. Room | D2 | `wall_v_13725_5700_7830` | 0 / 800 / 2100 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |

The MDG and Maid D2 existence is `EXACT` from visible symbols. Their offset, width, and height are `ESTIMATED`; neither real external lobby is modeled. Both thresholds meet the non-authoritative environment ground for developer traversal. The Maid Toilet remains connected only to M. Room through the visible D3; no internal apartment-to-Maid opening was invented. The exterior/semi-exterior audit confirms exactly four apartment-to-balcony/service-space access routes: Bed 2-West Balcony (`SLD1`), Master Bed-Master Balcony (`SLD2`), Dining-Sit-out (`SLD1`), and Kitchen-Utility (`D2`). No additional balcony opening was inferred, and sliding entries remain static rectangular structural gaps.

Remaining inventory:

- `opening_bed_3_to_dress_ambiguous`: the PDF does not resolve a distinct Dress 3 opening; status `AMBIGUOUS`, not invented.
- There are no remaining `UNSUPPORTED` clearly visible hinged/sliding openings in the audited door scope. Window and vent findings are tracked separately below.

## Phase 3A window inventory

The PDF visibly establishes the existence, room association, façade side, and architectural code of each listed aperture. It contains no window schedule. Therefore every implemented window offset, width, sill, and height is `ESTIMATED`; none is claimed as an exact measurement. Exact room polygons and all 54 canonical walls remain unchanged.

The deterministic estimated code schedule is:

| Code | estimated width | estimated sill | estimated opening height |
| --- | ---: | ---: | ---: |
| W1 | 1600 | 900 | 1200 |
| W4 | 900 | 1100 | 1000 |
| W6 | 600 | 1200 | 900 |
| KW | 1200 | 1200 | 900 |

All values are millimetres. W7 is visible on common/service-lobby architecture outside the canonical apartment inventory, so no W7 geometry is instantiated and no lobby wall is invented.

| ID | associated space / side | code | canonical parent wall | offset / width / sill / height (mm) | confidence | status |
| --- | --- | --- | --- | --- | --- | --- |
| `window_bed_1_north_w1` | Bed Room 1 / north | W1 | `wall_h_n125_0_4270` | 1335 / 1600 / 900 / 1200 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_bed_1_west_w4` | Bed Room 1 / west | W4 | `wall_v_n125_0_3485` | 2250 / 900 / 1100 / 1000 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_bed_3_north_w1` | Bed Room 3 / north | W1 | `wall_h_n125_6145_9540` | 897.5 / 1600 / 900 / 1200 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_drawing_north_w1` | Drawing / north | W1 | `wall_h_n125_9690_13650` | 1180 / 1600 / 900 / 1200 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_master_bed_west_w1` | Master Bedroom / west | W1 | `wall_v_n125_12770_16730` | 1180 / 1600 / 900 / 1200 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_study_east_w4` | Study / east | W4 | `wall_v_13775_9200_11430` | 665 / 900 / 1100 / 1000 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_store_east_w6` | Store / east | W6 | `wall_v_13875_11580_13080` | 450 / 600 / 1200 / 900 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_kitchen_east_kw` | Kitchen / east | KW | `wall_v_13775_13230_16890` | 450 / 1200 / 1200 / 900 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `window_common_lobby_w7` | external common/service lobby | W7 | no canonical apartment wall | n/a | EXACT existence; geometry unresolved | UNSUPPORTED |

Window inventory result: 9 source-visible entries, 8 `IMPLEMENTED`, 0 `MISSING`, 0 `AMBIGUOUS`, and 1 `UNSUPPORTED`.

## Phase 3A vent inventory

Codes V and V1 use one deterministic estimated structural-aperture schedule: 450 mm width, 2100 mm sill, and 450 mm opening height. The representation is a wall hole only; it does not add grilles, exhaust fans, louvers, ducts, or equipment. The Toilet 3 V1 lies in a source-visible façade projection that the accepted rectangular room reconstruction does not separately model, so it is responsibly attached to the existing canonical Toilet 3 north wall and documented as an approximation.

| ID | associated space / side | code | canonical parent wall | offset / width / sill / height (mm) | confidence | status |
| --- | --- | --- | --- | --- | --- | --- |
| `vent_toilet_3_north_v1` | Toilet 3 / north | V1 | `wall_h_n125_4420_5945` | 537.5 / 450 / 2100 / 450 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `vent_toilet_1_west_v` | Toilet 1 / west | V | `wall_v_n125_3635_5310` | 612.5 / 450 / 2100 / 450 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `vent_toilet_2_west_v` | Toilet 2 / west | V | `wall_v_n125_8960_10490` | 540 / 450 / 2100 / 450 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `vent_master_toilet_west_v` | Master Toilet / west | V | `wall_v_n125_10640_12620` | 765 / 450 / 2100 / 450 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `vent_maid_toilet_east_v` | Maid Toilet / east | V | `wall_v_13725_7980_9050` | 320 / 450 / 2100 / 450 | EXACT existence; ESTIMATED geometry | IMPLEMENTED |
| `vent_utility_exhaust_above` | Utility wet area | EXHAUST ABOVE | façade/ceiling condition unresolved | n/a | EXACT note existence; aperture geometry unresolved | AMBIGUOUS |

Vent inventory result: 6 source-visible findings, 5 `IMPLEMENTED`, 0 `MISSING`, 1 `AMBIGUOUS`, and 0 `UNSUPPORTED`.

## Generalized structural opening geometry

The normalized schema retains separate `doors`, `windows`, and `vents` collections and optional source `code`. At the pure geometry boundary they become one `WallOpeningDescriptor` stream with kind `door`, `window`, or `vent`. For wall height H, sill S, and opening height O, the aperture occupies vertical interval `[S, S + O]`. The segmenter produces full-height side boxes, a lower sill box when S is positive, and an upper header box when `S + O < H`; zero-size boxes are omitted. Openings sort by offset then ID. All horizontal opening overlap is intentionally rejected in Phase 3A, even if vertical intervals do not meet.

Validation rejects missing/invalid parent walls, globally duplicate structural-opening IDs, non-finite values, negative offset/sill, non-positive width/height, horizontal overflow past Euclidean wall length, sill at/above wall height, and vertical overflow above wall height. Existing doors remain zero-sill compatible and continue to be the only openings that produce floor thresholds.

Overview adds one `Openings` debug toggle, off by default. When enabled, `OpeningLabels` consumes the already-derived opening transforms and displays the source code plus `DOOR`, `WINDOW`, or `VENT` at the aperture centre. It does not create, edit, or alter geometry and is not rendered in normal Overview or First person.

## Connectivity and exclusions

The pure graph uses represented spaces as nodes and implemented schema openings/open boundaries as edges. From the Drawing/Foyer spawn, all required apartment traversal spaces are reachable. Representative preserved chains include:

- Drawing/Foyer -> Living;
- Living -> west bedroom passage -> Bed 1 / Toilet 1 / Bed 2;
- Bed 2 -> Dress 2 -> Toilet 2;
- Living -> Dining -> Master Bed -> Master Dress -> Master Toilet;
- Dining -> Kitchen -> Store / Utility;
- Living -> Study;
- Living -> Powder passage -> Powder;
- all three represented sliding balcony/sit-out connections.

Three represented spaces are intentionally outside the internal-apartment component:

- `room_dress_bed_3`: source opening remains ambiguous.
- `room_maid`: its source-supported entrance is external through the service side.
- `room_maid_toilet`: connected internally to M. Room by implemented D3, but that service component begins outside the apartment.

The connectivity report now keeps `INTERNAL_APARTMENT_CONNECTIVITY` and `EXTERNAL_ENVIRONMENT_CONNECTIVITY` separate. The special `non_authoritative_environment_ground` node connects only the implemented MDG to Drawing/Foyer and the implemented service D2 to Maid Room. The combined graph proves Drawing/Foyer -> environment -> Maid Room -> Maid Toilet, while the internal adjacency still correctly reports no direct Drawing/Living-to-Maid route. The required internal-unreachable report remains empty and no route is invented through a shaft or reconstructed lobby.

## Validated spawn catalog and spatial selection

The reusable spawn catalog adds stable IDs and labels to the existing room/point/heading model. Catalog validation checks unique IDs, non-empty labels, finite coordinates/headings, room existence, supported polygon and floor collider, 350 mm room-boundary clearance, clearance from every floor-level segmented wall solid, and no doorway-threshold footprint overlap. Selection resolves by ID with the first entry as the deterministic fallback. SAMPLE uses the same abstraction with its single existing Living Room spawn.

| ID | Label | Room | Plan point (mm) | Heading (rad) |
|---|---|---|---:|---:|
| `drawing_foyer` | Drawing / Foyer | `room_drawing` | 11800, 4500 | pi/2 |
| `living` | Living | `room_living` | 7000, 7000 | pi |
| `dining` | Dining | `room_dining` | 7500, 13000 | 0 |
| `master_bedroom` | Master Bedroom | `room_master_bed` | 2670, 14750 | -pi/2 |
| `bedroom_1` | Bed Room 1 | `room_bed_1` | 2135, 1742.5 | pi |
| `bedroom_2` | Bed Room 2 | `room_bed_2` | 2135, 7135 | 0 |
| `bedroom_3` | Bed Room 3 | `room_bed_3` | 7842.5, 1980 | pi |
| `kitchen` | Kitchen | `room_kitchen` | 11670, 15060 | 0 |
| `study` | Study | `room_study` | 11670, 10315 | pi/2 |
| `maid_room` | Maid Room | `room_maid` | 12485, 6765 | -pi/2 |

The failed runtime implementation split viewer mode and selection activity between independent `mode` and `spawnSelectionActive` states while always resolving a truthy Golden catalog fallback spawn. It therefore had no single state representing an uncommitted Golden candidate; any premature `firstPerson` mode transition already had a valid spawn and could mount the player. Pure point-validation tests did not exercise that integration path.

Golden now uses one explicit state: `OVERVIEW`, `SELECTING_START`, or `FIRST_PERSON`, with separate `candidateSpawn` and `committedSpawn` fields. `FIRST_PERSON_REQUEST` changes only `OVERVIEW -> SELECTING_START`. Floor clicks and heading changes update only the candidate. `Start here` is the only transition that commits the candidate and activates `FIRST_PERSON`; Cancel, Overview, and plan switching clear both fields. `PlanScene` receives `null` rather than a catalog fallback until a Golden spawn is committed, so `FirstPersonPlayer`, its camera effect, physics body, and pointer-lock controls cannot mount during selection. SAMPLE retains direct entry using its single validated catalog spawn.

A raycastable overview plane covers the full environment bounds while selection is active. Clicks with more than four pixels of pointer movement are treated as orbit drags. A click converts Three.js world `X/Z` back to plan `x/y` millimetres, then pure validation requires a finite point strictly inside a normalized architectural room, at least 350 mm from boundaries, outside segmented wall solids, and outside doorway-threshold footprints. Traversal supports, environment ground, shafts, and voids are ineligible because they are absent from normalized room inventory. An invalid click preserves the prior candidate and displays a reason.

A non-physical ring, stem, and directional arrow marks the valid candidate. It moves only for another valid click and is rendered only in Overview/selection. Four deterministic heading choices map North, East, South, and West to controller yaw values 0, -pi/2, pi, and pi/2. Heading changes do not enter first person. Pointer lock is requested only after `Start here` has committed the candidate and the first-person viewport is clicked.

The start-selection controls retain the established dark/mint UI but now use explicit state classes. The previous positional `.spawn-actions button:first-child` active rule also matched disabled Start, after which `opacity: 0.45` faded the whole button and its text. Unselected headings and Cancel now use `#edf4f0` on `#172622` (approximately 14.06:1), selected headings and enabled Start use `#102019` on `#70bc9a` (approximately 7.52:1), and disabled Start uses `#bfcac5` on `#2b3934` at full element opacity (approximately 7.18:1). Borders and cursors remain state-specific; no global typography or panel redesign was made.

As a final guard, if the capsule centre falls below world Y -5, the controller resets translation to the committed valid spawn, zeroes linear and angular velocity, and restores its heading. It remains a last-resort response to leaving finite modeled support; it does not replace floor, threshold, environment, or safety-collider corrections.

## Renderer/collider parity

All walls and structural openings retain the accepted pipeline:

`normalized plan -> doors + windows + vents -> deterministic segmentation -> wallLayout.solids -> visible meshes + fixed Rapier colliders`

The renderer and physics consume the same `wallLayout.solids`. WallMesh never cuts a separate visual aperture, and BuildingColliders never retains a full-wall collider behind one. Circulation rooms and traversal-support polygons enter the existing room-floor triangulation and fixed trimesh-collider path. Door thresholds bridge narrow inter-polygon wall bands; when a traversal support replaces a threshold, that threshold is deterministically removed from both rendering-derived layout and collision input. The environment mesh and fixed collider consume the same single continuous box transform from one descriptor.

The complete traversal audit evaluates all 26 implemented connections rather than a curated gap list: 24 internal connections report `CONTINUOUS`, and MDG plus Maid D2 report `EXTERIOR_TRANSITION`. Every result has zero uncovered extent and identical visual/collider surface identifiers. Therefore no corrected opening is visual-only, no invisible wall collider remains in a represented doorway, and no added visible floor lacks collision.

## Phase 3B architectural assemblies and exterior-edge safety

The authoritative PDF was re-audited before assembly work. All four supported modeled exterior-space connections were already attached to the correct canonical wall and produce an empty structural opening volume:

| space | interior connection | code | opening | parent wall | offset / width / sill / height (mm) |
| --- | --- | --- | --- | --- | --- |
| West Balcony | Bed Room 2 | SLD1 | `door_bed_2_to_balcony` | `wall_v_n75_5460_8810` | 840 / 1600 / 0 / 2400 |
| Master Balcony | Master Bedroom | SLD2 | `door_master_bed_to_balcony` | `wall_h_16805_0_5340` | 1470 / 2400 / 0 / 2400 |
| Sit-out | Dining | SLD1 | `door_dining_to_sitout` | `wall_h_15930_5490_9540` | 825 / 2400 / 0 / 2400 |
| Utility | Kitchen | D2 | `door_kitchen_to_utility` | `wall_h_16965_9690_13650` | 1410 / 900 / 0 / 2100 |

A pure oriented-box validator checks each aperture against every segmented wall solid and permits boundary-only jamb/header contact. All four return zero obstructions, including from second canonical walls. No opening geometry or exact room dimension was corrected. The reported closed appearance was caused by full-height walls on true exterior edges, not by defective access segmentation.

Every perimeter edge of the four exterior/semi-exterior polygons is explicitly classified. West west, Master Balcony south, Sit-out south, and Utility south are the only `EXPOSED_EDGE` entries. Their canonical footprints and IDs remain stable, but their unsupported 3000 mm walls become 150 mm estimated curbs:

- `wall_v_n1805_5460_8810`
- `wall_h_18535_0_5340`
- `wall_h_18735_5490_9540`
- `wall_h_18495_9690_13650`

Access-bearing edges are `ACCESS_OPENING`; remaining sides are `STRUCTURAL_WALL`. Safety is not inferred merely from facade orientation. Each exposed-edge descriptor generates a neutral estimated 1100 mm railing (50 mm rails, 40 mm posts, maximum 1200 mm post spacing) and one fixed Rapier boundary collider on exactly that canonical edge. Fine rails/posts have no individual colliders. The safety collider remains active when the visual **Assemblies** toggle is off.

Accepted structural opening transforms separately derive Phase 3B visual-only boxes: a 50 mm frame profile, 60 mm frame depth, 12 mm glazing, four-slat vent grilles, 40 mm static door leaves at a deterministic 85 degree open state, and paired SLD glass panels parked toward one jamb with a positive traversal interval. These are `PHASE_3B_VISUAL_ESTIMATE` values, not PDF measurements. Door swing/hinge choices fall back deterministically where source swing evidence is ambiguous. No opening assembly has collision, changes segmentation, or contributes architectural evidence counts.

## Current evidence summary

- 27 room/space polygons: 25 exact-dimension rooms plus 2 circulation polygons.
- 54 canonical wall centerlines.
- 25 normalized schema door openings plus 1 wall-free open boundary.
- 8 normalized structural windows from 9 PDF inventory entries.
- 5 normalized structural vents from 6 PDF inventory findings.
- 39 EXACT evidence entries.
- 20 DERIVED evidence entries.
- 189 ESTIMATED evidence entries, including the window/vent geometry confidences and 2 final interstitial support entries.
- Door topology: 1 ambiguous opening and 0 unsupported supported hinged/sliding openings.
- Window/vent topology: 1 unsupported common-lobby W7 and 1 ambiguous `EXHAUST ABOVE` condition; neither is attached to invented geometry.
- 10 validated Golden spawn locations.
- 3 documented unreachable represented spaces; 0 required unreachable spaces.
- 7 non-room traversal supports: 1 doorway wall-band connector, 4 floor-to-wall-face connectors, and 2 interstitial slab supports.
- 0 suspected opening-adjacency seams and 0 audited floor-to-wall seam defects.
- 9 intentionally uncovered connected regions: 2 documented shafts and 7 exterior voids; 0 ambiguous or missing floor findings.
- 24 continuous internal traversal connections and 2 supported external-environment transitions.
- 1 non-authoritative environment descriptor with 1 continuous ground box; it contributes no architectural confidence entry.

## Remaining limitations

- Global placements outside closed dimension chains remain derived or estimated.
- Internal/external thickness, ceiling height, and all opening geometry remain estimated.
- Dress 3 access remains ambiguous in the source.
- Common lobby, service lobby, staircase, shafts, and real exterior site geometry remain excluded. The simple grass-coloured ground is a developer surface, not reconstructed architecture.
- Environment ground is one finite continuous rectangle beneath and around the apartment; it is not terrain and does not model roads, landscaping, levels, or lobby boundaries.
- Structural apertures are rectangular and may not overlap horizontally on one wall; vertically stacked apertures are deliberately rejected.
- Phase 3B frames, glazing, grilles, leaves, sliding panels, curb heights, and railings are basic static estimates; operability, animation, hardware detail, advanced materials, curtains, blinds, fans, louvers, ducts, and equipment remain excluded.
- Door leaves and SLD panels intentionally have no collision. Only descriptor-driven exposed-edge safety barriers add Phase 3B collision.
- General CSG, furniture, interior design, and textures remain excluded.
- The 75 mm Pooja centerline jog and all globally unclosed wall placements remain estimated/source-supported reconstruction choices, not survey-grade coordinates.
