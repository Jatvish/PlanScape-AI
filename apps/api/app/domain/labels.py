import re

GOLDEN_ALIAS_MAP = {
    "BED ROOM 1": "bedroom_1",
    "BEDROOM 1": "bedroom_1",
    "BED ROOM 2": "bedroom_2",
    "BEDROOM 2": "bedroom_2",
    "BED ROOM 3": "bedroom_3",
    "BEDROOM 3": "bedroom_3",
    "M BED ROOM": "master_bedroom",
    "MASTER BEDROOM": "master_bedroom",
    "M DRESS": "master_dress",
    "MASTER DRESS": "master_dress",
    "M TOILET": "master_toilet",
    "MASTER TOILET": "master_toilet",
    "M ROOM": "maid_room",
    "MAID ROOM": "maid_room",
    "M TOI": "maid_toilet",
    "MAID TOILET": "maid_toilet",
    "P ROOM": "powder_room",
    "POWDER ROOM": "powder_room",
    "DRAWING FOYER": "drawing_foyer",
    "DRAWING": "drawing_foyer",
    "FOYER": "drawing_foyer",
    "STUDY ROOM": "study",
    "SIT OUT": "sitout",
    "2605 WIDE SIT OUT": "sitout",
    "1530 WIDE BALCONY": "balcony",
    "1330 WIDE UTILITY": "utility",
}


def normalize_label(label: str) -> str:
    """Normalize visible labels without merging repeated evidence entities."""
    cleaned = re.sub(r"[^A-Z0-9]+", " ", label.upper()).strip()
    if cleaned in GOLDEN_ALIAS_MAP:
        return GOLDEN_ALIAS_MAP[cleaned]
    return cleaned.casefold().replace(" ", "_")
