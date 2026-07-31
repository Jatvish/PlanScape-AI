# Phase 3B Structural Baseline

This baseline was frozen after the Objective A PDF/access audit and before non-structural Phase 3B assembly generation.

## Frozen normalized and structural counts

- 27 room/space polygons (25 dimensioned spaces and 2 circulation polygons)
- 54 canonical walls
- 25 doors
- 8 windows
- 5 vents
- 38 total normalized structural openings
- 7 traversal-support polygons
- 1 `NON_AUTHORITATIVE_ENVIRONMENT_GROUND` descriptor producing one continuous ground box
- 25 Vitest files / 130 tests passing at the Objective A gate

Assembly generation does not change these counts. Four exposed perimeter wall descriptors retain their canonical IDs and footprints but intentionally use a 150 mm estimated curb height instead of the former unsupported 3000 mm enclosure.

## PDF-supported exterior-space access inventory

| exterior space | adjacent interior | PDF code | normalized opening | canonical wall | result |
| --- | --- | --- | --- | --- | --- |
| West Balcony | Bed Room 2 | SLD1 | `door_bed_2_to_balcony` | `wall_v_n75_5460_8810` | correctly implemented; no wall-solid obstruction |
| Master Balcony | Master Bedroom | SLD2 | `door_master_bed_to_balcony` | `wall_h_16805_0_5340` | correctly implemented; no wall-solid obstruction |
| Sit-out | Dining | SLD1 | `door_dining_to_sitout` | `wall_h_15930_5490_9540` | correctly implemented; no wall-solid obstruction |
| Utility | Kitchen | D2 | `door_kitchen_to_utility` | `wall_h_16965_9690_13650` | correctly implemented; no wall-solid obstruction |

The audit found no additional clearly supported modeled balcony connection. A pure oriented-box test checks each complete opening volume against every generated canonical wall solid, not just its parent wall. Jamb/header contact is permitted; positive-volume overlap is rejected.

## Closed-access appearance root cause

The four access openings were not structurally closed. Their parent walls segmented correctly, and no second wall overlapped them. The enclosed appearance came from full-height 3000 mm walls on four true exterior perimeter edges:

- West Balcony west: `wall_v_n1805_5460_8810`
- Master Balcony south: `wall_h_18535_0_5340`
- Sit-out south: `wall_h_18735_5490_9540`
- Utility south: `wall_h_18495_9690_13650`

Those walls now form 150 mm low curbs. The access walls and opening geometry were not changed.

## Phase 3B estimate schedules

All values below are `PHASE_3B_VISUAL_ESTIMATE` or safety-development values, not PDF measurements:

- frame profile 50 mm; frame depth 60 mm; glazing depth 12 mm
- vent frame profile 30 mm; four 20 mm horizontal slats
- door leaf thickness 40 mm; static 85 degree open state to preserve the narrowest traversal corridor; deterministic left hinge where swing evidence remains ambiguous
- SLD panels are paired transparent panels stacked toward one jamb, leaving a deterministic positive clear interval; panels are non-colliding
- exposed-edge curb 150 mm; safety height 1100 mm; rail profile 50 mm; post profile 40 mm; maximum post spacing 1200 mm

The exposed-edge descriptor is the common source for visual rails/posts and one fixed Rapier boundary collider. Only safety boundaries receive new colliders. Opening assemblies are visual-only and never redefine wall segmentation.
