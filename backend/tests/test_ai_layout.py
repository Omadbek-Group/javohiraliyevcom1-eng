import copy

from app.ai.layout import concept_issues, indoor_area, snap_concept
from app.ai.ratelimit import TokenBucket
from app.ai.schemas import ArchitectHints, Concept, concept_set_schema
from tests.test_ai_support import concept_dict


def make(mutate=None) -> Concept:
    d = copy.deepcopy(concept_dict())
    if mutate:
        mutate(d)
    return Concept.model_validate(d)


def floor(d):
    return d["floors"][0]


def test_valid_concept_has_no_issues():
    c = make()
    assert concept_issues(c, ArchitectHints(area_m2=80, floors=1)) == []
    assert indoor_area(c) == 80


def test_detects_overlap():
    def m(d):
        floor(d)["rooms"][1]["x"] = 5  # kitchen now overlaps living by 1 x 5 m
    assert any("overlap" in i for i in concept_issues(make(m), ArchitectHints()))


def test_small_overlap_within_tolerance_is_accepted():
    def m(d):
        floor(d)["rooms"][1]["x"] = 5.99  # 0.01 x 5 = 0.05 m² < tolerance
        floor(d)["rooms"][1]["width"] = 4.01
    assert not any("overlap" in i for i in concept_issues(make(m), ArchitectHints()))


def test_detects_room_outside_footprint():
    def m(d):
        floor(d)["rooms"][1]["width"] = 6  # ends at x=12 > 10
    assert any("outside the footprint" in i for i in concept_issues(make(m), ArchitectHints()))


def test_balcony_may_extend_outside():
    def m(d):
        floor(d)["rooms"].append({"name": "Balcony", "kind": "balcony", "x": 2, "y": -1.5, "width": 3, "depth": 1.5})
    assert concept_issues(make(m), ArchitectHints()) == []


def test_area_must_match_request():
    issues = concept_issues(make(), ArchitectHints(area_m2=150))
    assert any("asked for about 150" in i for i in issues)


def test_floor_count_must_match_request():
    assert any("2 floor" in i for i in concept_issues(make(), ArchitectHints(floors=2)))


def test_low_coverage_is_reported():
    def m(d):
        floor(d)["rooms"] = floor(d)["rooms"][:1]
        floor(d)["doors"] = []
    assert any("cover only" in i for i in concept_issues(make(m), ArchitectHints()))


def test_windows_and_doors_reference_real_rooms_and_sides():
    def m(d):
        floor(d)["windows"].append({"room": "Bath", "wall_side": "west", "width": 1, "height": 1})  # bath is at x=6
        floor(d)["windows"].append({"room": "Nope", "wall_side": "north", "width": 1, "height": 1})
        floor(d)["doors"].append({"from_room": "Living", "to_room": "Ghost", "width": 0.9})
    issues = concept_issues(make(m), ArchitectHints())
    assert any("no exterior wall there" in i for i in issues)
    assert any("unknown room 'Nope'" in i for i in issues)
    assert any("Ghost" in i for i in issues)


def test_bad_hex_and_flat_pitch():
    def m(d):
        d["palette"][0]["hex"] = "white"
        d["roof_type"] = "flat"
    issues = concept_issues(make(m), ArchitectHints())
    assert any("hex" in i for i in issues) and any("flat roof" in i for i in issues)


def test_snap_rounds_to_5cm():
    def m(d):
        floor(d)["rooms"][0]["width"] = 6.013
    assert snap_concept(make(m)).floors[0].rooms[0].width == 6.0


def test_schema_is_strict_and_has_no_titles():
    s = concept_set_schema()
    assert s["additionalProperties"] is False
    assert "title" not in s and all("title" not in d for d in s["$defs"].values())
    assert s["$defs"]["Concept"]["properties"]["title"] == {"type": "string"}  # a field named title is kept


def test_token_bucket_refills_over_time():
    now = [0.0]
    b = TokenBucket(capacity=2, per_seconds=10, clock=lambda: now[0])
    assert b.take("ip") == 0 and b.take("ip") == 0
    wait = b.take("ip")
    assert 4.9 < wait <= 5.0
    assert b.take("other") == 0  # buckets are per key
    now[0] = 5.0
    assert b.take("ip") == 0
