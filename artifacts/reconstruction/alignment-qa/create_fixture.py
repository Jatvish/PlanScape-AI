"""Create a disposable saved review with a room origin distinct from the image origin."""
import json
from pathlib import Path

output = Path(__file__).resolve().parent
previous = output.parent / "drawing-review-qa"
project = json.loads((previous / "synthetic-review.planscape.json").read_text(encoding="utf-8"))
review = project["uploadWorkspace"]["reconstruction"]["review"]
for decision in review["decisions"]:
    if decision.get("targetField") in {"xMm", "yMm"}:
        decision["numericValue"] -= 1000
review["reviewId"] = "synthetic-room-origin-review"
review["reviewedAt"] = "2026-10-06T00:00:00Z"
(output / "room-origin.planscape.json").write_text(json.dumps(project, indent=2) + "\n", encoding="utf-8")
(output / "synthetic-plan.png").write_bytes((previous / "synthetic-plan.png").read_bytes())
