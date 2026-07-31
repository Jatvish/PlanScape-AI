from app.domain.evidence import (
    AdjacencyCandidate,
    AnnotationEvidence,
    DimensionEvidence,
    DrawingEvidence,
    EvidenceWarning,
    OpeningEvidence,
    PageEvidencePayload,
    RoomEvidence,
    UnitEvidence,
)


def _prefix_id(page_index: int, identifier: str) -> str:
    return f"p{page_index}_{identifier}"


def _namespace_page(payload: PageEvidencePayload, page_index: int) -> PageEvidencePayload:
    room_ids = {room.id: _prefix_id(page_index, room.id) for room in payload.rooms}
    opening_ids = {opening.id: _prefix_id(page_index, opening.id) for opening in payload.openings}
    rooms = [
        room.model_copy(update={"id": room_ids[room.id], "page_index": page_index})
        for room in payload.rooms
    ]
    dimensions = [
        dimension.model_copy(
            update={
                "id": _prefix_id(page_index, dimension.id),
                "page_index": page_index,
                "associated_room_ids": [
                    room_ids.get(identifier, _prefix_id(page_index, identifier))
                    for identifier in dimension.associated_room_ids
                ],
            }
        )
        for dimension in payload.dimensions
    ]
    openings = [
        opening.model_copy(
            update={
                "id": opening_ids[opening.id],
                "page_index": page_index,
                "associated_room_ids": [
                    room_ids.get(identifier, _prefix_id(page_index, identifier))
                    for identifier in opening.associated_room_ids
                ],
                "probable_adjacency_candidates": [
                    (
                        room_ids.get(first, _prefix_id(page_index, first)),
                        room_ids.get(second, _prefix_id(page_index, second)),
                    )
                    for first, second in opening.probable_adjacency_candidates
                ],
            }
        )
        for opening in payload.openings
    ]
    adjacencies = [
        adjacency.model_copy(
            update={
                "id": _prefix_id(page_index, adjacency.id),
                "page_index": page_index,
                "source_room_evidence_id": room_ids[adjacency.source_room_evidence_id],
                "target_room_evidence_id": room_ids[adjacency.target_room_evidence_id],
                "supporting_opening_evidence_id": (
                    opening_ids[adjacency.supporting_opening_evidence_id]
                    if adjacency.supporting_opening_evidence_id is not None
                    else None
                ),
            }
        )
        for adjacency in payload.adjacency_candidates
    ]
    annotations = [
        annotation.model_copy(
            update={"id": _prefix_id(page_index, annotation.id), "page_index": page_index}
        )
        for annotation in payload.annotations
    ]
    warnings = [
        warning.model_copy(update={"page_index": page_index}) for warning in payload.warnings
    ]
    return payload.model_copy(
        update={
            "rooms": rooms,
            "dimensions": dimensions,
            "openings": openings,
            "adjacency_candidates": adjacencies,
            "annotations": annotations,
            "warnings": warnings,
        }
    )


def _room_identity(room: RoomEvidence) -> str:
    label = room.normalized_label or room.raw_label
    return "".join(character for character in label.casefold() if character.isalnum())


def merge_page_payloads(
    payloads: list[PageEvidencePayload],
) -> tuple[
    DrawingEvidence,
    UnitEvidence,
    list[RoomEvidence],
    list[DimensionEvidence],
    list[OpeningEvidence],
    list[AdjacencyCandidate],
    list[AnnotationEvidence],
    list[EvidenceWarning],
]:
    if not payloads:
        raise ValueError("At least one page payload is required.")
    namespaced = [_namespace_page(payload, index) for index, payload in enumerate(payloads)]
    unit_candidates = sorted(
        enumerate(namespaced),
        key=lambda item: (-item[1].units.confidence, item[0]),
    )
    units = unit_candidates[0][1].units
    warnings = [warning for payload in namespaced for warning in payload.warnings]
    if len({payload.units.detected_unit for payload in namespaced}) > 1:
        warnings.append(
            EvidenceWarning(
                code="MULTI_PAGE_UNIT_DISAGREEMENT",
                message=(
                    "Pages disagree on detected units; the highest-confidence candidate "
                    "was retained."
                ),
            )
        )

    rooms: list[RoomEvidence] = []
    first_room_by_identity: dict[str, str] = {}
    for payload in namespaced:
        for room in payload.rooms:
            identity = _room_identity(room)
            possible_duplicate = first_room_by_identity.get(identity)
            if possible_duplicate is not None:
                room = room.model_copy(update={"possible_duplicate_of": [possible_duplicate]})
                warnings.append(
                    EvidenceWarning(
                        code="POSSIBLE_MULTI_PAGE_DUPLICATE",
                        message=(
                            f'Room evidence "{room.id}" may duplicate "{possible_duplicate}"; '
                            "records were not merged automatically."
                        ),
                        page_index=room.page_index,
                    )
                )
            else:
                first_room_by_identity[identity] = room.id
            rooms.append(room)

    best_drawing = sorted(
        enumerate(namespaced),
        key=lambda item: (-item[1].drawing.confidence, item[0]),
    )[0][1].drawing
    scale_annotations = list(
        dict.fromkeys(
            annotation for payload in namespaced for annotation in payload.drawing.scale_annotations
        )
    )
    drawing = best_drawing.model_copy(update={"scale_annotations": scale_annotations})

    return (
        drawing,
        units,
        rooms,
        [dimension for payload in namespaced for dimension in payload.dimensions],
        [opening for payload in namespaced for opening in payload.openings],
        [adjacency for payload in namespaced for adjacency in payload.adjacency_candidates],
        [annotation for payload in namespaced for annotation in payload.annotations],
        warnings,
    )
