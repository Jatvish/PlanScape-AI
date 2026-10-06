# PlanScape AI Agent Instructions

## Mission
Build a production-oriented floor-plan-to-3D walkthrough system. Read `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `FLOOR_PLAN_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, and `TESTING_STRATEGY.md` before architectural changes.

## Critical Rules
1. Never fake blueprint measurements or imply accuracy unsupported by the source plan.
2. Never ask an LLM to directly generate Three.js geometry as the source of truth.
3. The normalized floor-plan schema is the source of truth between interpretation and rendering.
4. Geometry generation must be deterministic and reproducible.
5. Millimetres are the canonical physical unit. In the renderer, 1000 mm = 1 Three.js world unit = 1 metre.
6. Separate plan ingestion, interpretation, validation, geometry generation, rendering, and interior design.
7. Spatial correctness is more important than visual realism.
8. Do not prioritize furniture, interior generation, auth, billing, or databases until the structural MVP works.
9. Preserve working systems and make focused changes instead of unnecessary rewrites.
10. Surface uncertainty explicitly. Unsupported dimensions must remain unknown or require user correction.

## Repository and Engineering Behavior
- Inspect the repository before editing.
- Read the relevant project docs before changing architecture.
- Prefer TypeScript strict mode and explicit domain types.
- Keep the geometry engine independent from React UI where practical.
- Keep backend computer-vision/AI code separate from schema validation.
- Validate external and model-produced data at boundaries.
- Add tests for geometry math, scale conversion, schema parsing, wall placement, and opening placement.
- Keep sample fixtures deterministic and version-controlled.
- Do not silently introduce paid third-party services.
- Do not commit secrets. Use `.env.example` for required environment variables.

## After Implementing
Run all applicable checks, including type checking, linting, unit tests, frontend build, and backend tests. Fix failures caused by the change.

For every user-facing change, append dated manual acceptance steps to `docs/MANUAL_CHECKS.md` and keep `docs/NEXT_TASKS.md` current. Only strike off a manual check after the user explicitly confirms it passed; automated or agent browser checks do not count as that confirmation. Preserve stable checklist IDs and record the user's confirmation date.

Report:
- files changed
- major decisions
- commands/tests run and results
- known limitations
- exact next recommended phase
