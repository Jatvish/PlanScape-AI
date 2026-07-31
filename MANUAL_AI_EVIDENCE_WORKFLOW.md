# Manual AI Evidence Workflow

## Purpose

This concierge workflow lets an operator use ChatGPT or another consumer AI to observe a floor plan without exposing PlanScape's internal canonical schema. It is an evidence-ingestion path, not a geometry generator or an accuracy guarantee.

The external AI returns `SimpleArchitecturalEvidence`. PlanScape validates it, maps it deterministically into unchanged `ArchitecturalEvidence 1.0`, validates the canonical result, and only then enters the existing review and reconstruction proposal flow.

## Operator workflow

1. Obtain permission to process the plan and agree on source/chat retention.
2. Render every PDF page to a high-resolution PNG or JPEG when the selected AI does not reliably read PDFs. Preserve page order, orientation, labels, dimensions, legends, and schedules.
3. In **Upload Plan**, choose **Copy ChatGPT Prompt** or **Download ChatGPT Prompt**.
4. Attach all plan images to the consumer AI and paste the prompt.
5. Wait for one `SimpleArchitecturalEvidence` JSON object. Architectural dimensions should use Unicode prime symbols (`′` for feet and `″` for inches), never a raw ASCII double quote inside a JSON string. It must contain observations only; it does not need PlanScape IDs or metadata.
6. Paste the response into **Paste ChatGPT JSON** or choose its `.json` file.
7. Select **Validate and import**.
8. If simple validation fails, inspect the safe field errors and use **Copy repair prompt** for one correction pass.
9. Review every mapped room, dimension, opening, adjacency, warning, and uncertainty against the original plan.
10. Use the existing reconstruction proposal, review, preview, and guarded promotion workflow.

## External SimpleArchitecturalEvidence contract

The compact external object contains:

- `source`: filename, `pdf`/`png`/`jpeg` type, and optional visible title;
- `units`: the primary observed unit plus optional supporting visible text;
- `rooms`: raw labels, optional printed dimension pairs, and optional notes;
- `dimensions`: raw text, optional parsed positive value, unit, orientation, label references, and notes;
- `doors`, `slidingDoors`, `windows`, and `vents`: optional visible code, room-label references, and notes;
- `adjacencies`: two room labels, a simple relationship, and notes;
- `annotations` and `warnings`: visible text strings.

It deliberately excludes page indices, confidence, IDs, evidence basis, normalized labels, regions, duplicate tracking, merge strategy, provider metadata, and timestamps. Unknown fields are rejected rather than silently ignored.

## Deterministic canonical mapping

PlanScape maps a valid simple object as follows:

- input order produces stable IDs such as `simple_room_001` and `simple_door_001`;
- raw labels, codes, dimension text, numeric observations, notes, annotations, and warnings are preserved;
- when numeric values are absent, unambiguous printed feet/inches pairs and labelled lengths are parsed deterministically while their raw display text is preserved;
- exact room-label references are linked only when the label resolves to one room;
- missing or repeated-label references remain unresolved and produce explicit warnings;
- no scale, connection, normalized label, image region, wall, coordinate, or unsupported dimension syntax is inferred;
- canonical confidence uses a documented `0.5` mapper default (`0` for unknown/unparsed values), with uncertainty explaining that it is not an AI confidence claim;
- canonical provenance is `manual_json`, with a mapper-owned timestamp, prompt version, and merge description;
- the required canonical page record is a marked `1 × 1` placeholder with `manual_simple_evidence_source_geometry_unavailable`; it is metadata compatibility, not a claim about source dimensions;
- empty and optional canonical collections/fields are populated deterministically;
- the completed object is revalidated as strict `ArchitecturalEvidence 1.0`.

The mapping timestamp is the only time-dependent value. Structural observations and generated IDs are deterministic for identical ordered input.

## Validation and safe syntax repair

`POST /api/plans/evidence/import-simple` validates the simple contract before mapping. The boundary rejects malformed JSON, unknown fields, invalid enums, incomplete dimension pairs, non-positive/non-finite measurements, and unsafe ambiguity. A small deterministic syntax normalizer may remove one JSON fence, brief surrounding commentary, trailing commas, smart syntax delimiters, and convert only unambiguous patterns such as `17'6" x 13'0"`, `8'-4"`, or `5' WIDE` to Unicode primes. It never performs unrestricted quote replacement, renames fields, fills missing evidence, or interprets prose/YAML. The exact submitted text remains available as raw provenance and the applied prime-normalization rule is recorded in import metadata.

Safe failures contain a path, code, message, bounded invalid-value summary, and repair prompt. They exclude secrets, full requests, tracebacks, and large invalid values.

## Advanced canonical import

**Import Internal ArchitecturalEvidence (Advanced)** preserves the previous `POST /api/plans/evidence/import` path. It accepts strict canonical `ArchitecturalEvidence 1.0` for PlanScape integrations and technical operators. It still requires `extractionMetadata.provider = manual_json` and does not weaken any canonical validation.

## Provenance and exports

Successful simple and advanced imports keep separate:

- exact original JSON;
- syntax-normalized JSON hash when normalization occurred;
- mapped/validated canonical `ArchitecturalEvidence` and canonical hash;
- import filename, source-plan filename, operator note, UTC timestamp, and normalization metadata;
- later reconstruction proposal, review overlay, candidate, and promotion manifest.

No provider is invoked by either manual route, and no database or cloud storage is added.

## Privacy and responsibility

Consumer AI tools may retain uploaded plans under their own terms. Obtain permission, use an appropriate account/data-control configuration, remove unnecessary personal information, and never place credentials in prompts or notes.

Schema-valid output can still be architecturally wrong. The operator must compare it with the source, preserve uncertainty, reject invented measurements, and review every reconstruction assumption before promotion.

## Limitations

- The simple contract has no image coordinates or page-specific associations; all observations map to one explicitly marked placeholder canonical page.
- Repeated identical room labels cannot be safely referenced from dimensions/openings/adjacencies without a future operator disambiguation step.
- Default confidence is mapper provenance, not measured model confidence.
- Consumer-model quality varies with image quality and model capability.
- The workflow does not automate external websites or change the Golden-only limitations of the current reconstruction vertical slice.
