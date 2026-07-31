# Phase 3A Frozen Baseline

Recorded before Phase 3A implementation on 2026-07-16.

- Normalized Golden rooms/spaces: **27** (25 dimensioned rooms plus 2 circulation spaces)
- Canonical Golden walls: **54**
- Normalized Golden door openings: **25**, plus **1** documented open boundary in the topology inventory
- Architectural traversal-support polygons: **7**
- Environment ground: one finite, continuous, non-authoritative fixed box covering the architectural inventory bounds plus a **10,000 mm** margin; top surface is **5 mm** below floor elevation and `spawnAllowed` is false
- Automated baseline: **107 tests in 23 files**
- Last accepted verification state: typecheck passed; all 107 tests passed; lint passed; high-severity audit reported 0 vulnerabilities; production build passed; HTTP smoke check returned 200
- Manual state: the Golden structural/traversal baseline was accepted by the user before this phase

Phase 3A must not change the room/space count, exact room dimensions, canonical wall count, existing door topology, support geometry, or environment-ground descriptor.
