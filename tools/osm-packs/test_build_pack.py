"""Comprehensive unit tests for tools/osm-packs/build_pack.py and regions.json."""

from __future__ import annotations

import gzip
import hashlib
import json
import math
from pathlib import Path

import pytest

import build_pack as bp

REGIONS_JSON = Path(__file__).resolve().parent / "regions.json"


# ---------------------------------------------------------------------------
# 1. Catalog verification
# ---------------------------------------------------------------------------

def test_regions_catalog_has_all_52_us_extracts():
    bp.verify_catalog(REGIONS_JSON)
    cat = bp.load_catalog(REGIONS_JSON)
    regions = cat["regions"]
    assert len(regions) == 52

    ids = {r["id"] for r in regions}
    assert "california-norcal" in ids
    assert "california-socal" in ids
    assert "california" not in ids
    assert "district-of-columbia" in ids
    assert "hawaii" in ids
    assert "alaska" in ids
    assert "delaware" in ids

    states = {r["state"] for r in regions}
    assert len(states) == 51  # 50 states + DC

    west = [r for r in regions if r["region"] == "west"]
    east = [r for r in regions if r["region"] == "east"]
    assert len(west) == 24
    assert len(east) == 28

    # Alaska bbox should not span positive longitudes (avoids matching Europe/Asia)
    ak = next(r for r in regions if r["id"] == "alaska")
    assert ak["bbox"][2] < 0


# ---------------------------------------------------------------------------
# 2. Geometry, cell indexing, simplification, and delta encoding
# ---------------------------------------------------------------------------

def test_cell_key_and_multi_cell_bbox():
    # Negative longitude floor semantics: -122.1 / 0.25 = -488.4 -> floor = -489
    assert bp.cell_key(37.5, -122.1) == "150_-489"
    assert bp.cell_key(37.74999, -122.00001) == "150_-489"
    assert bp.cell_key(37.75, -122.0) == "151_-488"

    cells = bp.cells_for_bbox(37.6, -122.3, 37.9, -121.9)
    assert set(cells) == {"150_-490", "150_-489", "150_-488", "151_-490", "151_-489", "151_-488"}


def test_delta_encode_decode_roundtrip_and_zero_drift():
    coords = [
        (37.123456, -122.987654),
        (37.124001, -122.986002),
        (37.125555, -122.980111),
        (37.200004, -122.850009),
    ]
    enc = bp.encode_delta_coords(coords)
    assert enc[0] == round(37.123456 * 1e5)
    assert enc[1] == round(-122.987654 * 1e5)
    dec = bp.decode_delta_coords(enc)
    assert len(dec) == len(coords)
    for (a_lat, a_lng), (b_lat, b_lng) in zip(coords, dec):
        assert abs(a_lat - b_lat) <= 1e-5
        assert abs(a_lng - b_lng) <= 1e-5


def test_poles_delta_encoding_is_sorted_and_deduplicated():
    pts = [
        (3710010, -12200050),
        (3710000, -12200010),
        (3710010, -12200050),  # duplicate
        (3710000, -12200090),
    ]
    enc = bp.encode_delta_poles(pts)
    dec = bp.decode_delta_coords(enc)
    assert len(dec) == 3
    # Sorted ascending by (lat_i, lng_i)
    assert dec == [
        (37.10000, -122.00090),
        (37.10000, -122.00010),
        (37.10010, -122.00050),
    ]
    # All dLat deltas must be >= 0 because sorted by (lat_i, lng_i)
    for i in range(2, len(enc), 2):
        assert enc[i] >= 0


def test_douglas_peucker_iterative_long_polyline_and_closed_ring():
    # Straight line with collinear interior points reduces to 2 endpoints
    line = [(37.0 + i * 0.001, -122.0) for i in range(5000)]
    simp = bp.douglas_peucker(line, bp.DP_TOL_FINE)
    assert simp == [line[0], line[-1]]

    # Line with significant kink preserves the kink vertex
    kink = [(37.0, -122.0), (37.01, -122.0), (37.01, -121.99), (37.02, -121.99)]
    simp_kink = bp.douglas_peucker(kink, bp.DP_TOL_FINE)
    assert len(simp_kink) == 4

    # Closed ring simplification preserves closure and corners
    rect = [
        (37.0, -122.0),
        (37.0, -121.995),  # collinear mid-edge
        (37.0, -121.99),
        (37.01, -121.99),
        (37.01, -122.0),
        (37.0, -122.0),
    ]
    simp_ring = bp.simplify_closed_ring(rect, bp.DP_TOL_COARSE)
    assert simp_ring[0] == simp_ring[-1]
    assert len(simp_ring) == 5  # 4 unique corners + closing point


def test_assemble_outer_rings_from_unordered_open_ways():
    # 4 separate segments forming a square, with reversed segments
    w1 = [(37.0, -122.0), (37.0, -121.9)]
    w2 = [(37.1, -121.9), (37.0, -121.9)]  # reversed
    w3 = [(37.1, -122.0), (37.1, -121.9)]  # reversed
    w4 = [(37.1, -122.0), (37.0, -122.0)]
    rings = bp.assemble_outer_rings([w1, w3, w2, w4])
    assert len(rings) == 1
    assert rings[0][0] == rings[0][-1]
    assert len(rings[0]) == 5


# ---------------------------------------------------------------------------
# 3. All 15 OSM feature categories + exclusions
# ---------------------------------------------------------------------------

def _build_comprehensive_pack() -> tuple[bp.PackBuilder, dict]:
    b = bp.PackBuilder(
        pack_id="test-region",
        name="Test Region",
        bbox=[-122.5, 37.0, -121.5, 38.0],
        osm_timestamp="2026-11-28T21:00:00Z",
        built_at="2026-11-29T00:00:00Z",
    )

    # 1. Airports (node aerodrome, way helipad, node airstrip)
    b.add_node(101, 37.3626, -121.9290, {
        "aeroway": "aerodrome", "name": "San Jose Intl", "icao": "KSJC", "iata": "SJC",
        "faa:lid": "SJC", "ele": "19",
    })
    b.add_way(102, [
        (37.30, -121.90), (37.30, -121.899), (37.301, -121.899), (37.301, -121.90), (37.30, -121.90)
    ], {"aeroway": "helipad", "name": "Valley Med Helipad"})
    b.add_node(103, 37.35, -121.85, {"aeroway": "airstrip", "name": "Backcountry Strip"})

    # 2. Hospitals (hospital way centroid, emergency=landing_site node; helipad above also lands here!)
    b.add_way(201, [
        (37.31, -121.91), (37.31, -121.905), (37.315, -121.905), (37.315, -121.91), (37.31, -121.91)
    ], {"amenity": "hospital", "name": "Valley Medical Center", "emergency": "yes", "addr:city": "San Jose", "building": "yes"})
    b.add_node(202, 37.32, -121.92, {"emergency": "landing_site", "name": "SAR LZ Alpha"})

    # 3. Wires (multi-cell power_line, minor_line, cable, telecom_line, aerialway; skip aerialway=station)
    b.add_way(301, [(37.20, -122.10), (37.30, -121.90)], {
        "power": "line", "voltage": "230000", "operator": "PG&E", "ref": "TX-1"
    })
    b.add_way(302, [(37.31, -121.90), (37.32, -121.89)], {"power": "minor_line", "voltage": "12000"})
    b.add_way(303, [(37.31, -121.90), (37.315, -121.895)], {"power": "cable", "location": "overhead"})
    b.add_way(304, [(37.31, -121.90), (37.312, -121.89)], {"telecom": "line", "operator": "AT&T"})
    b.add_way(305, [(37.33, -121.88), (37.34, -121.87)], {"aerialway": "gondola", "name": "Summit Tram"})
    b.add_way(306, [(37.33, -121.88), (37.331, -121.88)], {"aerialway": "station", "name": "Lower Station"})

    # 4. Towers (man_made, tower:type, building=fire_lookout, wind generator, power=tower; exclude solar generator)
    b.add_node(401, 37.31, -121.91, {"man_made": "communications_tower", "name": "Peak Comm", "height": "45", "operator": "Crown"})
    b.add_node(402, 37.31, -121.91, {"building": "fire_lookout", "name": "Mt Umunhum Lookout", "est_height": "30 ft"})
    b.add_node(403, 37.31, -121.91, {"power": "generator", "generator:source": "wind", "height": "80"})
    b.add_node(404, 37.31, -121.91, {"power": "generator", "generator:source": "solar"})  # EXCLUDED
    b.add_node(405, 37.31, -121.91, {"power": "tower", "height": "35"})
    b.add_node(406, 37.31, -121.91, {"man_made": "silo", "tower:height": "25"})
    b.add_node(407, 37.31, -121.91, {"tower:type": "observation", "name": "Ridge Watch"})

    # 5. Poles (power=pole, man_made=utility_pole, including out-of-order & duplicate coords)
    b.add_node(501, 37.312, -121.911, {"power": "pole"})
    b.add_node(502, 37.310, -121.915, {"man_made": "utility_pole"})
    b.add_node(503, 37.312, -121.911, {"power": "pole"})  # duplicate quantized coord

    # 6. Trails (named path/footway; skip named sidewalk!)
    b.add_way(601, [(37.31, -121.91), (37.32, -121.90)], {
        "highway": "path", "name": "Skyline Trail", "surface": "dirt", "sac_scale": "mountain_hiking"
    })
    b.add_way(602, [(37.31, -121.91), (37.315, -121.90)], {
        "highway": "footway", "footway": "sidewalk", "name": "Main St Sidewalk"
    })  # EXCLUDED sidewalk

    # 7. Unnamed tracks (unnamed track; exclude unnamed footway & crossing)
    b.add_way(701, [(37.31, -121.91), (37.32, -121.905)], {
        "highway": "track", "surface": "gravel", "tracktype": "grade3"
    })
    b.add_way(702, [(37.31, -121.91), (37.312, -121.905)], {"highway": "footway"})  # EXCLUDED unnamed footway
    b.add_way(703, [(37.31, -121.91), (37.312, -121.905)], {"highway": "path", "footway": "crossing"})  # EXCLUDED crossing

    # 8. Substations
    b.add_node(801, 37.31, -121.91, {"power": "substation", "name": "Metcalf Sub", "voltage": "500000", "operator": "PG&E"})

    # 9. Aviation sports (paragliding node + runway way with `g`!)
    b.add_node(901, 37.31, -121.91, {"sport": "free_flying", "free_flying:site": "takeoff", "name": "Ed Levin Launch"})
    b.add_way(902, [(37.36, -121.93), (37.37, -121.92)], {"aeroway": "runway", "ref": "30L/12R"})

    # 10. Emergency stations
    b.add_node(1001, 37.31, -121.91, {"amenity": "fire_station", "name": "Station 1", "operator": "CalFire"})
    b.add_node(1002, 37.31, -121.91, {"emergency": "mountain_rescue", "name": "County SAR Base"})

    # 11. Barriers
    b.add_node(1101, 37.31, -121.91, {"barrier": "gate", "access": "private", "name": "Fire Road Gate"})
    b.add_node(1102, 37.31, -121.91, {"ford": "yes", "name": "Creek Crossing"})
    b.add_node(1103, 37.31, -121.91, {"mountain_pass": "yes", "name": "Hecker Pass"})
    b.add_node(1104, 37.31, -121.91, {"barrier": "lift_gate", "locked": "yes"})

    # 12. Staging (trailhead, public parking, camp_site; skip underground/multi-storey/private parking!)
    b.add_node(1201, 37.31, -121.91, {"highway": "trailhead", "name": "Creek Trailhead"})
    b.add_node(1202, 37.31, -121.91, {"amenity": "parking", "name": "Trail Lot", "access": "yes"})
    b.add_node(1203, 37.31, -121.91, {"amenity": "parking", "parking": "underground"})  # EXCLUDED
    b.add_node(1204, 37.31, -121.91, {"amenity": "parking", "parking": "multi-storey"})  # EXCLUDED
    b.add_node(1205, 37.31, -121.91, {"amenity": "parking", "access": "private"})  # EXCLUDED
    b.add_node(1206, 37.31, -121.91, {"tourism": "camp_site", "name": "Pine Camp"})

    # 13. Landmarks (peak with name+ele, cliff way with `g`, waterfall, mineshaft)
    b.add_node(1301, 37.31, -121.91, {"natural": "peak", "name": "Mt Hamilton", "ele": "1284"})
    b.add_way(1302, [(37.31, -121.91), (37.315, -121.905)], {"natural": "cliff", "name": "North Face"})
    b.add_node(1303, 37.31, -121.91, {"waterway": "waterfall", "name": "Berry Creek Falls"})
    b.add_node(1304, 37.31, -121.91, {"man_made": "mineshaft", "name": "Old Quicksilver"})

    # 14. Sensitive sites (closed way school + multipolygon relation military spanning 2 cells!)
    b.add_way(1401, [
        (37.31, -121.91), (37.31, -121.90), (37.32, -121.90), (37.32, -121.91), (37.31, -121.91)
    ], {"amenity": "school", "name": "Oak Grove High"})
    b.add_relation(
        1402,
        outer_ways_coords=[
            [(37.24, -121.95), (37.24, -121.85)],
            [(37.24, -121.85), (37.27, -121.85)],
            [(37.27, -121.85), (37.27, -121.95)],
            [(37.27, -121.95), (37.24, -121.95)],
        ],
        fallback_coords=[],
        tags={"landuse": "military", "name": "Test Range"},
    )

    # 15. Railways
    b.add_way(1501, [(37.31, -121.91), (37.34, -121.89)], {
        "railway": "rail", "name": "Coast Line", "operator": "Union Pacific"
    })

    # EXPLICIT EXCLUSIONS (must produce ZERO features!)
    b.add_node(9001, 37.31, -121.91, {"emergency": "fire_hydrant"})
    b.add_node(9002, 37.31, -121.91, {"emergency": "water_tank"})
    b.add_node(9003, 37.31, -121.91, {"emergency": "suction_point"})
    b.add_node(9004, 37.31, -121.91, {"tourism": "zoo", "name": "Happy Hollow Zoo"})
    b.add_way(9005, [
        (37.31, -121.91), (37.31, -121.909), (37.311, -121.909), (37.311, -121.91), (37.31, -121.91)
    ], {"building": "house"})
    b.add_way(9006, [
        (37.31, -121.91), (37.31, -121.909), (37.311, -121.909), (37.311, -121.91), (37.31, -121.91)
    ], {"landuse": "residential"})
    b.add_node(9007, 37.31, -121.91, {"natural": "tree"})
    b.add_way(9008, [
        (37.31, -121.91), (37.31, -121.909), (37.311, -121.909), (37.311, -121.91), (37.31, -121.91)
    ], {"natural": "wood"})

    return b, b.build_dict()


def test_all_15_categories_and_exclusions():
    builder, pack = _build_comprehensive_pack()
    counts = builder.counts

    # Top-level contract fields
    assert pack["v"] == 1
    assert pack["id"] == "test-region"
    assert pack["cellDeg"] == 0.25
    assert pack["attribution"] == "© OpenStreetMap contributors (ODbL 1.0)"
    assert pack["osmTimestamp"] == "2026-11-28T21:00:00Z"

    # 1. Airports
    assert counts["airports"] == 3
    assert len(pack["airports"]) == 3
    sjc = next(a for a in pack["airports"] if a["id"] == "n101")
    assert sjc["t"] == "aerodrome"
    assert sjc["icao"] == "KSJC"
    assert sjc["iata"] == "SJC"
    assert sjc["loc"] == "SJC"
    assert sjc["ele"] == "19"

    # 2. Hospitals (hospital + helipad + landing_site)
    assert counts["hospitals"] == 3
    hosp_kinds = {h["id"]: h["k"] for h in pack["hospitals"]}
    assert hosp_kinds == {"w102": "helipad", "w201": "hospital", "n202": "landing_site"}
    vmc = next(h for h in pack["hospitals"] if h["id"] == "w201")
    assert vmc["em"] == "yes"
    assert vmc["city"] == "San Jose"

    # 3. Wires (5 valid wires; aerialway=station excluded; wire 301 spans multiple cells!)
    assert counts["wires"] == 5
    wire301_cells = [
        ck for ck, cell in pack["cells"].items()
        if any(w["id"] == 301 for w in cell.get("wires", []))
    ]
    # (37.20, -122.10) -> 148_-489 to (37.30, -121.90) -> 149_-488 = 4 cells!
    assert set(wire301_cells) == {"148_-489", "148_-488", "149_-489", "149_-488"}

    # 4. Towers (6 valid; solar generator excluded)
    assert counts["towers"] == 6
    cell_main = pack["cells"]["149_-488"]
    towers_by_id = {t["id"]: t for t in cell_main["towers"]}
    assert towers_by_id["n401"]["k"] == "communications_tower"
    assert towers_by_id["n401"]["h"] == "45"
    assert towers_by_id["n402"]["k"] == "lookout"
    assert towers_by_id["n402"]["h"] == "30 ft"
    assert towers_by_id["n403"]["k"] == "wind_turbine"
    assert "n404" not in towers_by_id
    assert towers_by_id["n405"]["k"] == "power_tower"
    assert towers_by_id["n406"]["k"] == "silo"
    assert towers_by_id["n406"]["h"] == "25"
    assert towers_by_id["n407"]["k"] == "tower"

    # 5. Poles (2 unique sorted points in flat delta array)
    assert counts["poles"] == 2
    assert len(cell_main["poles"]) == 4
    pole_pts = bp.decode_delta_coords(cell_main["poles"])
    assert pole_pts == [(37.31, -121.915), (37.312, -121.911)]

    # 6. Trails (sidewalk excluded!)
    assert counts["trails"] == 1
    assert cell_main["trails"][0]["n"] == "Skyline Trail"
    assert cell_main["trails"][0]["sc"] == "mountain_hiking"

    # 7. Unnamed tracks (unnamed footway & crossing excluded!)
    assert counts["unnamed_tracks"] == 1
    assert cell_main["unnamed_tracks"][0]["tt"] == "grade3"

    # 8. Substations
    assert counts["substations"] == 1
    assert cell_main["substations"][0]["v"] == "500000"

    # 9. Aviation sports (airstrip + free_flying + runway with `g`!)
    assert counts["aviation_sports"] == 3
    av_by_id = {a["id"]: a for a in cell_main["aviation_sports"]}
    assert av_by_id["n901"]["site"] == "takeoff"
    assert av_by_id["w902"]["k"] == "runway"
    assert len(av_by_id["w902"]["g"]) >= 4

    # 10. Emergency stations
    assert counts["emergency_stations"] == 2
    assert {e["k"] for e in cell_main["emergency_stations"]} == {"fire_station", "mountain_rescue"}

    # 11. Barriers
    assert counts["barriers"] == 4
    bar_by_id = {x["id"]: x for x in cell_main["barriers"]}
    assert bar_by_id["n1101"]["acc"] == "private"
    assert bar_by_id["n1102"]["k"] == "ford"
    assert bar_by_id["n1103"]["k"] == "mountain_pass"
    assert bar_by_id["n1104"]["acc"] == "locked"

    # 12. Staging (underground/multi-storey/private parking excluded!)
    assert counts["staging"] == 3
    assert {s["k"] for s in cell_main["staging"]} == {"trailhead", "parking", "camp_site"}

    # 13. Landmarks (peak with ele, cliff with g, waterfall, mineshaft)
    assert counts["landmarks"] == 4
    lm_by_id = {x["id"]: x for x in cell_main["landmarks"]}
    assert lm_by_id["n1301"]["n"] == "Mt Hamilton"
    assert lm_by_id["n1301"]["ele"] == "1284"
    assert lm_by_id["w1302"]["k"] == "cliff"
    assert len(lm_by_id["w1302"]["g"]) >= 4
    assert lm_by_id["n1303"]["k"] == "waterfall"
    assert lm_by_id["n1304"]["k"] == "mineshaft"

    # 14. Sensitive sites (school polygon + military multipolygon spanning 148_-488 & 149_-488)
    assert counts["sensitive_sites"] == 2
    ss_by_id = {x["id"]: x for x in cell_main["sensitive_sites"]}
    assert ss_by_id["w1401"]["k"] == "school"
    assert len(bp.decode_delta_coords(ss_by_id["w1401"]["p"])) >= 4
    assert ss_by_id["r1402"]["k"] == "military"
    assert len(bp.decode_delta_coords(ss_by_id["r1402"]["p"])) >= 4
    # Multi-cell check for relation r1402 crossing 37.25 latitude boundary
    assert any(x["id"] == "r1402" for x in pack["cells"]["148_-488"]["sensitive_sites"])
    assert any(x["id"] == "r1402" for x in pack["cells"]["149_-488"]["sensitive_sites"])

    # 15. Railways
    assert counts["railways"] == 1
    assert cell_main["railways"][0]["op"] == "Union Pacific"

    # Ensure NO empty optional string properties exist anywhere in serialized features
    serialized = json.dumps(pack)
    assert '""' not in serialized
    assert ": null" not in serialized

    # Verify excluded IDs never appear anywhere in the pack
    for bad_id in ("n9001", "n9002", "n9003", "n9004", "w9005", "w9006", "n9007", "w9008", "w602", "w702", "w703", "w306"):
        assert bad_id not in serialized


# ---------------------------------------------------------------------------
# 4. Gzip, SHA-256, Manifest, and Index HTML generation
# ---------------------------------------------------------------------------

def test_gzip_sha256_manifest_and_html(tmp_path: Path):
    builder, pack = _build_comprehensive_pack()
    pack_path = tmp_path / "packs" / "hawaii.json.gz"
    size_bytes, sha_hex = bp.write_pack_gzip(pack, pack_path)

    raw_gz = pack_path.read_bytes()
    assert size_bytes == len(raw_gz)
    assert sha_hex == hashlib.sha256(raw_gz).hexdigest()
    assert len(sha_hex) == 64

    # Decompress and check exact JSON roundtrip
    decoded = json.loads(gzip.decompress(raw_gz).decode("utf-8"))
    assert decoded["v"] == 1
    assert decoded["id"] == "test-region"
    assert len(decoded["airports"]) == 3

    # Deterministic gzip output (mtime=0)
    pack_path2 = tmp_path / "packs" / "hawaii2.json.gz"
    size2, sha2 = bp.write_pack_gzip(pack, pack_path2)
    assert (size_bytes, sha_hex) == (size2, sha2)

    manifest = bp.build_manifest(
        repo_key="west",
        base_url="https://thecoderperson.github.io/SAR-Preflight-OSM-West/",
        pack_entries=[{
            "id": "hawaii",
            "name": "Hawaii <Test>",
            "state": "HI",
            "region": "west",
            "file": "packs/hawaii.json.gz",
            "bbox": [-179.5994, 15.921, -142.6511, 29.0211],
            "osmTimestamp": "2026-11-28T21:00:00Z",
            "builtAt": "2026-11-29T00:00:00Z",
            "sizeBytes": size_bytes,
            "sha256": sha_hex,
            "counts": builder.counts,
        }],
        generated_at="2026-11-29T00:00:00Z",
    )
    assert manifest["schemaVersion"] == 1
    assert manifest["repo"] == "west"
    assert manifest["baseUrl"] == "https://thecoderperson.github.io/SAR-Preflight-OSM-West/"
    assert manifest["attribution"] == "© OpenStreetMap contributors (ODbL 1.0)"
    assert len(manifest["packs"]) == 1

    html_doc = bp.render_index_html(manifest)
    assert "Hawaii &lt;Test&gt;" in html_doc  # HTML-escaped
    assert "OpenStreetMap contributors" in html_doc
    assert "packs/hawaii.json.gz" in html_doc


def test_remaining_subtypes_and_edge_cases():
    b = bp.PackBuilder(
        pack_id="edge-test",
        name="Edge Test",
        bbox=[-122.5, 37.0, -121.5, 38.0],
        osm_timestamp="2026-11-28T21:00:00Z",
    )

    # All remaining man_made tower subtypes
    extra_towers = [
        "mast", "tower", "chimney", "lighthouse", "water_tower",
        "wind_turbine", "antenna", "storage_tank", "crane", "flare",
        "beacon", "monitoring_station",
    ]
    for idx, mm in enumerate(extra_towers, 1):
        b.add_node(2000 + idx, 37.31, -121.91, {"man_made": mm})

    # Remaining staging, landmarks, barriers, emergency_stations, sensitive_sites, railways, aviation_sports
    b.add_node(3001, 37.31, -121.91, {"amenity": "shelter"})
    b.add_node(3002, 37.31, -121.91, {"tourism": "picnic_site"})
    b.add_node(3003, 37.31, -121.91, {"tourism": "alpine_hut"})
    b.add_node(3004, 37.31, -121.91, {"tourism": "wilderness_hut"})
    b.add_node(3005, 37.31, -121.91, {"tourism": "viewpoint"})

    b.add_node(3101, 37.31, -121.91, {"natural": "saddle", "name": "Windy Gap", "ele": "950"})
    b.add_node(3102, 37.31, -121.91, {"natural": "cave_entrance"})
    b.add_node(3103, 37.31, -121.91, {"natural": "waterfall"})
    b.add_node(3104, 37.31, -121.91, {"man_made": "adit"})

    b.add_node(3201, 37.31, -121.91, {"barrier": "chain"})
    b.add_node(3202, 37.31, -121.91, {"barrier": "bollard"})
    b.add_node(3203, 37.31, -121.91, {"barrier": "cattle_grid"})

    b.add_node(3301, 37.31, -121.91, {"amenity": "police"})
    b.add_node(3302, 37.31, -121.91, {"amenity": "ranger_station"})

    b.add_node(3401, 37.31, -121.91, {"amenity": "prison", "name": "County Facility"})
    b.add_node(3402, 37.31, -121.91, {"leisure": "stadium", "name": "Arena"})

    b.add_node(3501, 37.31, -121.91, {"sport": "model_aerodrome", "name": "RC Field"})
    b.add_node(3502, 37.31, -121.91, {"sport": "parachuting", "name": "Dropzone"})

    b.add_way(3601, [(37.31, -121.91), (37.32, -121.90)], {"railway": "light_rail"})
    b.add_way(3602, [(37.31, -121.91), (37.32, -121.90)], {"railway": "narrow_gauge"})

    # Invalid coordinates safely ignored
    b.add_node(9999, float("nan"), -121.91, {"natural": "peak", "name": "Bad Peak"})
    b.add_node(9998, 95.0, -121.91, {"natural": "peak", "name": "OutOfBounds"})

    pack = b.build_dict()
    cell = pack["cells"]["149_-488"]
    assert {t["k"] for t in cell["towers"]} == set(extra_towers)
    assert {s["k"] for s in cell["staging"]} == {"shelter", "picnic_site", "alpine_hut", "wilderness_hut", "viewpoint"}
    assert {l["k"] for l in cell["landmarks"]} == {"saddle", "cave_entrance", "waterfall", "adit"}
    assert {x["k"] for x in cell["barriers"]} == {"chain", "bollard", "cattle_grid"}
    assert {e["k"] for e in cell["emergency_stations"]} == {"police", "ranger_station"}
    assert {s["k"] for s in cell["sensitive_sites"]} == {"prison", "stadium"}
    assert all("p" not in s for s in cell["sensitive_sites"])  # point nodes have no polygon
    assert {a["k"] for a in cell["aviation_sports"]} == {"model_aerodrome", "parachuting"}
    assert {r["k"] for r in cell["railways"]} == {"light_rail", "narrow_gauge"}


def test_build_repo_rejects_wrong_repo_region_id(tmp_path: Path):
    args = bp.argparse.Namespace(
        repo="west",
        regions=str(REGIONS_JSON),
        out_dir=str(tmp_path / "site"),
        only="delaware",  # delaware belongs to east!
        work_dir=str(tmp_path / "work"),
        existing_manifest="",
        summary_md="",
    )
    with pytest.raises(ValueError, match="Unknown region"):
        bp.cmd_build_repo(args)

