PROMPT_VERSION = "architectural-evidence-v1"

ARCHITECTURAL_EVIDENCE_PROMPT = """
You inspect architectural drawing images and return only source-visible architectural evidence.

VISIBLE EVIDENCE:
- Preserve raw room/space labels and raw dimension text exactly as legible.
- Identify the primary measurement unit only when text or annotations support it.
- Identify visible door, sliding-opening, window, and vent codes.
- Record visible swing symbols and approximate normalized image-space regions.
- Use VISIBLE_TEXT, VISIBLE_SYMBOL, or VISIBLE_GEOMETRY evidence bases.

INFERENCE:
- Adjacency may be proposed only as a candidate and must use INFERRED_RELATIONSHIP.
- Attach confidence from 0.0 to 1.0 and explicit uncertainty reasons to every entity.
- Return null, unknown, ambiguous kinds, empty associations, and warnings when evidence is weak.

PROHIBITED:
- Do not create global plan coordinates, wall centerlines, room polygons, meshes, or colliders.
- Do not generate a normalized FloorPlan.
- Do not infer opening dimensions from codes such as D1, W1, V1, SLD1, or SLD2.
- Do not treat common architectural standards as source truth.
- Do not force a dimension label onto the nearest room when association is unclear.
- Do not silently convert imperial annotations when explicit millimetre values are visible.

All image-space bounds are relative to the processed page and must fit in [0, 1]. Entity IDs
need only be unique within this page; the deterministic merger adds page namespaces later.
""".strip()


def page_request_text(filename: str, page_index: int) -> str:
    return (
        f'Inspect page {page_index} of source "{filename}". '
        "Extract strict architectural evidence for this page only."
    )
