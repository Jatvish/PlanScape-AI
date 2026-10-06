"""Deterministic synthetic drawing/evidence for local UI QA, not a customer plan."""
import json
from pathlib import Path
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.config import Settings
from app.domain.evidence import ArchitecturalEvidence, OpeningEvidence, RoomEvidence
from app.main import create_app
from app.services.vision_provider import MockVisionProvider
from app.services.reconstruction import create_reconstruction_proposal
from app.domain.reconstruction import ReconstructionReview

output = Path(__file__).resolve().parent
fixture_date = datetime(2026, 10, 6, tzinfo=UTC)
image = Image.new("RGB", (1000, 700), "#fffdf5")
draw = ImageDraw.Draw(image)
draw.text((40, 25), "SYNTHETIC QA PLAN - authored measurements, not a customer blueprint", fill="black")
draw.rectangle((100, 100, 900, 500), outline="black", width=6)
draw.line((500, 100, 500, 250), fill="black", width=6)
draw.line((500, 340, 500, 500), fill="black", width=6)
draw.line((500, 250, 590, 250), fill="black", width=2)
draw.arc((410, 160, 590, 340), 0, 90, fill="black", width=2)
draw.text((520, 285), "D1", fill="black")
draw.line((250, 100, 370, 100), fill="#fffdf5", width=10)
draw.line((250, 98, 370, 98), fill="black", width=2)
draw.line((250, 102, 370, 102), fill="black", width=2)
draw.text((290, 70), "W1", fill="black")
draw.text((240, 350), "Living QA - 4000 x 4000 mm", fill="black")
draw.text((620, 350), "Bedroom QA - 4000 x 4000 mm", fill="black")
draw.line((100, 600, 500, 600), fill="black", width=2)
draw.line((100, 590, 100, 610), fill="black", width=2)
draw.line((500, 590, 500, 610), fill="black", width=2)
draw.text((245, 620), "4000 mm calibration", fill="black")
image.save(output / "synthetic-plan.png")
with TestClient(create_app(settings=Settings(vision_provider="mock"), provider=MockVisionProvider())) as client:
    result = client.post("/api/plans/evidence", files={"file": ("vue_exact_measurements.png", (output / "synthetic-plan.png").read_bytes(), "image/png")})
    result.raise_for_status()
    evidence = ArchitecturalEvidence.model_validate(result.json()["evidence"])
rooms = [RoomEvidence.model_validate({
    "id": room_id, "pageIndex": 0, "confidence": 1, "evidenceBasis": ["VISIBLE_TEXT"],
    "rawLabel": label, "normalizedLabel": label,
    "printedDimensions": {"raw": "4000 x 4000 mm", "width": 4000, "depth": 4000, "units": "mm", "parseConfidence": 1},
}) for room_id, label in [("qa-living", "Living QA"), ("qa-bedroom", "Bedroom QA")]]
openings = [OpeningEvidence.model_validate({
    "id": "qa-door", "pageIndex": 0, "confidence": 1, "evidenceBasis": ["VISIBLE_SYMBOL"],
    "kind": "door", "rawArchitecturalCode": "D1", "normalizedCode": "D1",
    "associatedRoomIds": ["qa-living", "qa-bedroom"],
    "approximateRegion": {"x": .47, "y": 250/700, "width": .13, "height": 90/700},
}), OpeningEvidence.model_validate({
    "id": "qa-window", "pageIndex": 0, "confidence": 1, "evidenceBasis": ["VISIBLE_SYMBOL"],
    "kind": "window", "rawArchitecturalCode": "W1", "normalizedCode": "W1",
    "associatedRoomIds": ["qa-living"],
    "approximateRegion": {"x": .25, "y": .12, "width": .12, "height": .05},
})]
evidence = evidence.model_copy(update={
    "rooms": rooms, "openings": openings, "dimensions": [], "adjacency_candidates": [], "annotations": [], "warnings": [],
    "source": evidence.source.model_copy(update={"filename": "synthetic-plan.png"}),
    "drawing": evidence.drawing.model_copy(update={"title": "Synthetic drawing QA", "scale_annotations": ["Authored synthetic measurements"]}),
    "extraction_metadata": evidence.extraction_metadata.model_copy(update={"provider": "manual_json", "model_identifier": "authored-synthetic-qa", "extraction_timestamp": fixture_date}),
}, deep=True)
evidence = ArchitecturalEvidence.model_validate_json(evidence.model_dump_json(by_alias=True))
(output / "synthetic-evidence.json").write_text(json.dumps(evidence.model_dump(mode="json", by_alias=True), indent=2), encoding="utf-8")
proposal = create_reconstruction_proposal(evidence)
decisions = []
for room in proposal.rooms:
    x = 1000 if "Living" in room.raw_labels[0] else 5000
    for field, value in [("xMm", x), ("yMm", 1000), ("widthMm", 4000), ("depthMm", 4000), ("rotationDegrees", 0)]:
        decisions.append({"id": f"override-{room.id}-{field}", "kind": "OVERRIDE_NUMERIC", "targetEntityId": room.id, "targetField": field, "numericValue": value, "note": "Authored synthetic QA placement"})
review = ReconstructionReview.model_validate({
    "version": "1.0", "reviewId": "synthetic-review", "proposalId": proposal.metadata.proposal_id,
    "status": "DRAFT", "reviewer": "synthetic-qa", "reviewedAt": fixture_date, "decisions": decisions,
})
project = {
    "format": "PlanScapeProject", "version": "1.0", "catalogPlanId": "golden", "savedAt": fixture_date.isoformat(),
    "interiors": [], "wallFinishes": {"dividers": [], "regions": []}, "floorFinishes": {"assignments": []}, "ceilings": {"features": []}, "doorDesigns": {"assignments": []},
    "scenePresentation": {"wallAndCeilingHeightMm": None, "materialLighting": True},
    "uploadWorkspace": {"evidenceResponse": {"evidence": evidence.model_dump(mode="json", by_alias=True), "evaluation": None, "warnings": [], "savedOutputPath": None}, "reconstruction": {"proposal": proposal.model_dump(mode="json", by_alias=True), "review": review.model_dump(mode="json", by_alias=True)}},
}
(output / "synthetic-review.planscape.json").write_text(json.dumps(project, indent=2), encoding="utf-8")
print("Wrote synthetic drawing, validated evidence and a room-review restoration fixture.")
