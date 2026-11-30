#!/usr/bin/env python3
"""Build offline OSM Pack v1 files (.json.gz) and manifest.json from Geofabrik PBF extracts.

Implements the SAR Preflight OSM Pack v1 contract:
  - Spatial 0.25-degree grid cells ("<latIdx>_<lngIdx>")
  - Quantized delta coordinate encoding at 1e5 scale ([lat0i, lng0i, dLat1, dLng1, ...])
  - Iterative Douglas-Peucker polyline and closed-ring simplification
  - All 15 SAR-relevant OSM feature categories + explicit exclusions
  - Streaming one-region-at-a-time download -> osmium tags-filter -> build -> cleanup

Data attribution: © OpenStreetMap contributors (ODbL 1.0).
"""

from __future__ import annotations

import argparse
import datetime as dt
import email.utils
import gzip
import hashlib
import html
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from collections import defaultdict
from pathlib import Path
from typing import Any, Iterable, Sequence

SCHEMA_VERSION = 1
CELL_DEG = 0.25
DELTA_SCALE = 100000
ATTRIBUTION = "© OpenStreetMap contributors (ODbL 1.0)"

DP_TOL_FINE = 0.000025   # ~2.5 m: wires, trails, runways, cliffs
DP_TOL_COARSE = 0.00005  # ~5.0 m: unnamed_tracks, railways, sensitive_sites polygons

COUNT_KEYS = (
    "airports",
    "hospitals",
    "wires",
    "towers",
    "poles",
    "trails",
    "unnamed_tracks",
    "substations",
    "aviation_sports",
    "emergency_stations",
    "barriers",
    "staging",
    "landmarks",
    "sensitive_sites",
    "railways",
)

AIRPORT_AEROWAYS = frozenset(("aerodrome", "helipad", "airstrip"))

MAN_MADE_TOWER_TYPES = frozenset((
    "communications_tower",
    "mast",
    "tower",
    "chimney",
    "lighthouse",
    "water_tower",
    "wind_turbine",
    "antenna",
    "silo",
    "storage_tank",
    "crane",
    "flare",
    "beacon",
    "monitoring_station",
))

TRAIL_HIGHWAYS = frozenset(("path", "footway", "track", "bridleway", "cycleway"))
UNNAMED_TRACK_HIGHWAYS = frozenset(("track", "path", "bridleway"))
SKIP_FOOTWAY_SUBTYPES = frozenset(("sidewalk", "crossing"))

SKIP_AERIALWAY_VALUES = frozenset(("no", "station", "pylon"))

EMERGENCY_STATION_AMENITIES = frozenset(("fire_station", "police", "ranger_station"))
BARRIER_TYPES = frozenset(("gate", "lift_gate", "chain", "bollard", "cattle_grid"))
STAGING_TOURISM = frozenset((
    "camp_site",
    "picnic_site",
    "alpine_hut",
    "wilderness_hut",
    "viewpoint",
))
SKIP_PARKING_TYPES = frozenset(("underground", "multi-storey"))
LANDMARK_NATURAL = frozenset(("peak", "saddle", "cliff", "cave_entrance", "waterfall"))
LANDMARK_MAN_MADE = frozenset(("mineshaft", "adit"))
RAILWAY_TYPES = frozenset(("rail", "light_rail", "narrow_gauge"))

OSMIUM_TAGS_FILTER = [
    "nwr/aeroway=aerodrome,helipad,airstrip,runway",
    "nwr/amenity=hospital,fire_station,police,ranger_station,parking,shelter,school,prison",
    "nwr/emergency=landing_site,mountain_rescue",
    "w/power=line,minor_line,cable",
    "w/communication=line",
    "w/telecom=line",
    "w/telephone=line",
    "w/aerialway",
    (
        "nwr/man_made=communications_tower,mast,tower,chimney,lighthouse,water_tower,"
        "wind_turbine,antenna,silo,storage_tank,crane,flare,beacon,monitoring_station,"
        "utility_pole,mineshaft,adit"
    ),
    "nwr/tower:type=communication,observation",
    "nwr/building=fire_lookout",
    "nwr/power=generator,tower,pole,substation,plant",
    "w/highway=path,footway,track,bridleway,cycleway",
    "nwr/highway=trailhead",
    "nwr/sport=free_flying,model_aerodrome,parachuting",
    "nwr/free_flying:site",
    "nw/barrier=gate,lift_gate,chain,bollard,cattle_grid",
    "nw/ford=yes",
    "nw/mountain_pass=yes",
    "nwr/tourism=camp_site,picnic_site,alpine_hut,wilderness_hut,viewpoint",
    "nwr/natural=peak,saddle,cliff,cave_entrance,waterfall",
    "nwr/waterway=waterfall",
    "nwr/leisure=stadium",
    "nwr/landuse=military",
    "w/railway=rail,light_rail,narrow_gauge",
]


def utc_now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def clean_str(val: Any) -> str | None:
    if val is None:
        return None
    s = str(val).strip()
    return s if s else None


def compact_dict(d: dict[str, Any]) -> dict[str, Any]:
    """Return a copy omitting keys whose values are None or empty strings."""
    return {k: v for k, v in d.items() if v is not None and v != ""}


def valid_coord(lat: float, lng: float) -> bool:
    return (
        math.isfinite(lat)
        and math.isfinite(lng)
        and -90.0 <= lat <= 90.0
        and -180.0 <= lng <= 180.0
    )


def round_coord(val: float) -> float:
    return round(float(val), 5)


def cell_key(lat: float, lng: float, cell_deg: float = CELL_DEG) -> str:
    return f"{math.floor(lat / cell_deg)}_{math.floor(lng / cell_deg)}"


def cells_for_bbox(
    min_lat: float,
    min_lng: float,
    max_lat: float,
    max_lng: float,
    cell_deg: float = CELL_DEG,
) -> list[str]:
    la0 = math.floor(min_lat / cell_deg)
    la1 = math.floor(max_lat / cell_deg)
    ln0 = math.floor(min_lng / cell_deg)
    ln1 = math.floor(max_lng / cell_deg)
    return [f"{la}_{ln}" for la in range(la0, la1 + 1) for ln in range(ln0, ln1 + 1)]


def coords_bbox(coords: Sequence[tuple[float, float]]) -> tuple[float, float, float, float]:
    lats = [p[0] for p in coords]
    lngs = [p[1] for p in coords]
    return min(lats), min(lngs), max(lats), max(lngs)


def _point_seg_dist_sq(
    p: tuple[float, float],
    a: tuple[float, float],
    b: tuple[float, float],
) -> float:
    ax, ay = a[1], a[0]
    bx, by = b[1], b[0]
    px, py = p[1], p[0]
    dx = bx - ax
    dy = by - ay
    if dx == 0.0 and dy == 0.0:
        ddx = px - ax
        ddy = py - ay
        return ddx * ddx + ddy * ddy
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    if t < 0.0:
        t = 0.0
    elif t > 1.0:
        t = 1.0
    cx = ax + t * dx
    cy = ay + t * dy
    ddx = px - cx
    ddy = py - cy
    return ddx * ddx + ddy * ddy


def douglas_peucker(
    coords: Sequence[tuple[float, float]],
    tolerance: float,
) -> list[tuple[float, float]]:
    """Iterative Douglas-Peucker polyline simplification (safe for very long ways)."""
    n = len(coords)
    if n <= 2 or tolerance <= 0.0:
        return list(coords)

    tol_sq = tolerance * tolerance
    keep = bytearray(n)
    keep[0] = 1
    keep[n - 1] = 1
    stack = [(0, n - 1)]

    while stack:
        start, end = stack.pop()
        if end - start <= 1:
            continue
        a = coords[start]
        b = coords[end]
        max_dist_sq = -1.0
        max_idx = -1
        for i in range(start + 1, end):
            d_sq = _point_seg_dist_sq(coords[i], a, b)
            if d_sq > max_dist_sq:
                max_dist_sq = d_sq
                max_idx = i
        if max_dist_sq > tol_sq and max_idx != -1:
            keep[max_idx] = 1
            stack.append((start, max_idx))
            stack.append((max_idx, end))

    return [coords[i] for i in range(n) if keep[i]]


def simplify_closed_ring(
    coords: Sequence[tuple[float, float]],
    tolerance: float,
) -> list[tuple[float, float]]:
    """Simplify a closed polygon ring while preserving closure and >= 3 unique vertices."""
    ring = list(coords)
    if len(ring) < 3:
        return []
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    if len(ring) < 4:
        return []

    p0 = ring[0]
    farthest_idx = 1
    max_d_sq = -1.0
    for i in range(1, len(ring) - 1):
        dlat = ring[i][0] - p0[0]
        dlng = ring[i][1] - p0[1]
        d_sq = dlat * dlat + dlng * dlng
        if d_sq > max_d_sq:
            max_d_sq = d_sq
            farthest_idx = i

    left = douglas_peucker(ring[: farthest_idx + 1], tolerance)
    right = douglas_peucker(ring[farthest_idx:], tolerance)
    simplified = left[:-1] + right
    if len(simplified) < 4:
        return ring
    if simplified[0] != simplified[-1]:
        simplified.append(simplified[0])
    return simplified


def encode_delta_coords(
    coords: Sequence[tuple[float, float]],
    scale: int = DELTA_SCALE,
    is_polygon: bool = False,
) -> list[int]:
    """Quantize [(lat, lng), ...] at `scale` and delta-encode to [lat0i, lng0i, dLat1, dLng1, ...]."""
    q_pts: list[tuple[int, int]] = []
    for lat, lng in coords:
        pt = (round(lat * scale), round(lng * scale))
        if not q_pts or pt != q_pts[-1]:
            q_pts.append(pt)

    if is_polygon:
        unique_count = len(set(q_pts))
        if unique_count < 3:
            return []
        if q_pts[0] != q_pts[-1]:
            q_pts.append(q_pts[0])
    else:
        if len(q_pts) < 2:
            return []

    out: list[int] = [q_pts[0][0], q_pts[0][1]]
    prev_lat, prev_lng = q_pts[0]
    for lat_i, lng_i in q_pts[1:]:
        out.append(lat_i - prev_lat)
        out.append(lng_i - prev_lng)
        prev_lat, prev_lng = lat_i, lng_i
    return out


def decode_delta_coords(arr: Sequence[int], scale: int = DELTA_SCALE) -> list[tuple[float, float]]:
    """Inverse of encode_delta_coords (also useful for testing/verification)."""
    if not arr or len(arr) < 2:
        return []
    lat_i = int(arr[0])
    lng_i = int(arr[1])
    out = [(lat_i / scale, lng_i / scale)]
    n = len(arr) - (len(arr) % 2)
    for i in range(2, n, 2):
        lat_i += int(arr[i])
        lng_i += int(arr[i + 1])
        out.append((lat_i / scale, lng_i / scale))
    return out


def encode_delta_poles(points_quantized: Iterable[tuple[int, int]]) -> list[int]:
    """Sort quantized pole points by (lat_i, lng_i) and delta-encode."""
    pts = sorted(set(points_quantized))
    if not pts:
        return []
    out: list[int] = [pts[0][0], pts[0][1]]
    prev_lat, prev_lng = pts[0]
    for lat_i, lng_i in pts[1:]:
        out.append(lat_i - prev_lat)
        out.append(lng_i - prev_lng)
        prev_lat, prev_lng = lat_i, lng_i
    return out


def _shoelace_area2(ring: Sequence[tuple[float, float]]) -> float:
    n = len(ring)
    if n < 3:
        return 0.0
    area2 = 0.0
    for i in range(n - 1):
        y0, x0 = ring[i]
        y1, x1 = ring[i + 1]
        area2 += x0 * y1 - x1 * y0
    if ring[0] != ring[-1]:
        y0, x0 = ring[-1]
        y1, x1 = ring[0]
        area2 += x0 * y1 - x1 * y0
    return area2


def polygon_centroid(coords: Sequence[tuple[float, float]]) -> tuple[float, float]:
    """Compute 2D shoelace centroid of a polygon ring, falling back to vertex mean."""
    if not coords:
        return (0.0, 0.0)
    ring = list(coords)
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    area2 = 0.0
    cx = 0.0
    cy = 0.0
    for i in range(len(ring) - 1):
        y0, x0 = ring[i]
        y1, x1 = ring[i + 1]
        cross = x0 * y1 - x1 * y0
        area2 += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    if abs(area2) > 1e-12:
        return (cy / (3.0 * area2), cx / (3.0 * area2))
    verts = ring[:-1] if len(ring) > 1 else ring
    return (
        sum(p[0] for p in verts) / len(verts),
        sum(p[1] for p in verts) / len(verts),
    )


def line_midpoint(coords: Sequence[tuple[float, float]]) -> tuple[float, float]:
    """Return point halfway by polyline length along coords."""
    if not coords:
        return (0.0, 0.0)
    if len(coords) == 1:
        return coords[0]
    seg_lens: list[float] = []
    total = 0.0
    for i in range(len(coords) - 1):
        dlat = coords[i + 1][0] - coords[i][0]
        dlng = coords[i + 1][1] - coords[i][1]
        seg = math.hypot(dlat, dlng)
        seg_lens.append(seg)
        total += seg
    if total <= 0.0:
        return coords[len(coords) // 2]
    half = total * 0.5
    acc = 0.0
    for i, seg in enumerate(seg_lens):
        if acc + seg >= half and seg > 0.0:
            t = (half - acc) / seg
            a, b = coords[i], coords[i + 1]
            return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))
        acc += seg
    return coords[-1]


def assemble_outer_rings(
    ways_coords: Sequence[Sequence[tuple[float, float]]],
) -> list[list[tuple[float, float]]]:
    """Stitch open/closed OSM outer member ways into closed rings."""
    rings: list[list[tuple[float, float]]] = []
    open_chains: list[list[tuple[float, float]]] = []

    for way in ways_coords:
        pts = list(way)
        if len(pts) < 2:
            continue
        if len(pts) >= 4 and pts[0] == pts[-1]:
            rings.append(pts)
        else:
            open_chains.append(pts)

    while open_chains:
        chain = open_chains.pop(0)
        progressed = True
        while progressed and not (len(chain) >= 4 and chain[0] == chain[-1]):
            progressed = False
            head = chain[0]
            tail = chain[-1]
            for idx, other in enumerate(open_chains):
                if other[0] == tail:
                    chain.extend(other[1:])
                elif other[-1] == tail:
                    chain.extend(reversed(other[:-1]))
                elif other[-1] == head:
                    chain = other[:-1] + chain
                elif other[0] == head:
                    chain = list(reversed(other[1:])) + chain
                else:
                    continue
                open_chains.pop(idx)
                progressed = True
                break
        if len(chain) >= 4 and chain[0] == chain[-1]:
            rings.append(chain)

    return rings


def largest_ring(
    rings: Sequence[Sequence[tuple[float, float]]],
) -> list[tuple[float, float]] | None:
    if not rings:
        return None
    best = max(rings, key=lambda r: (abs(_shoelace_area2(r)), len(r)))
    return list(best)


def classify_tower_kind(tags: dict[str, str]) -> str | None:
    if tags.get("building") == "fire_lookout":
        return "lookout"
    if tags.get("power") == "generator" and tags.get("generator:source") == "wind":
        return "wind_turbine"
    mm = tags.get("man_made")
    ttype = tags.get("tower:type")
    if mm in MAN_MADE_TOWER_TYPES:
        if mm == "tower" and ttype == "communication":
            return "communications_tower"
        return mm
    if ttype == "communication":
        return "communications_tower"
    if ttype == "observation":
        return "tower"
    if tags.get("power") == "tower":
        return "power_tower"
    return None


def classify_wire_category(tags: dict[str, str]) -> str | None:
    pw = tags.get("power")
    if pw == "line":
        return "power_line"
    if pw == "minor_line":
        return "power_minor_line"
    if pw == "cable":
        return "power_cable"
    if (
        tags.get("communication") == "line"
        or tags.get("telecom") == "line"
        or tags.get("telephone") == "line"
    ):
        return "telecom_line"
    aw = clean_str(tags.get("aerialway"))
    if aw and aw not in SKIP_AERIALWAY_VALUES:
        return "aerialway"
    return None


def classify_aviation_sport(tags: dict[str, str]) -> str | None:
    aw = tags.get("aeroway")
    if aw == "runway":
        return "runway"
    if aw == "airstrip":
        return "airstrip"
    sp = tags.get("sport")
    if sp == "free_flying" or clean_str(tags.get("free_flying:site")):
        return "free_flying"
    if sp == "model_aerodrome":
        return "model_aerodrome"
    if sp == "parachuting":
        return "parachuting"
    return None


def classify_staging(tags: dict[str, str]) -> str | None:
    if tags.get("highway") == "trailhead":
        return "trailhead"
    am = tags.get("amenity")
    if am == "parking":
        if tags.get("parking") in SKIP_PARKING_TYPES:
            return None
        if tags.get("access") == "private":
            return None
        return "parking"
    if am == "shelter":
        return "shelter"
    tm = tags.get("tourism")
    if tm in STAGING_TOURISM:
        return tm
    return None


def classify_landmark(tags: dict[str, str]) -> str | None:
    nat = tags.get("natural")
    if nat in LANDMARK_NATURAL:
        return nat
    if tags.get("waterway") == "waterfall":
        return "waterfall"
    mm = tags.get("man_made")
    if mm in LANDMARK_MAN_MADE:
        return mm
    return None


def classify_sensitive_site(tags: dict[str, str]) -> str | None:
    am = tags.get("amenity")
    if am in ("school", "prison"):
        return am
    if tags.get("leisure") == "stadium":
        return "stadium"
    if tags.get("landuse") == "military":
        return "military"
    return None


def relation_is_relevant(tags: dict[str, str]) -> bool:
    """Return True if a relation's tags match any area/centroid category."""
    if not tags:
        return False
    if tags.get("aeroway") in AIRPORT_AEROWAYS:
        return True
    if (
        tags.get("amenity") == "hospital"
        or tags.get("emergency") == "landing_site"
    ):
        return True
    if classify_tower_kind(tags):
        return True
    if tags.get("power") in ("substation", "plant"):
        return True
    if classify_aviation_sport(tags):
        return True
    if (
        tags.get("amenity") in EMERGENCY_STATION_AMENITIES
        or tags.get("emergency") == "mountain_rescue"
    ):
        return True
    if classify_staging(tags):
        return True
    if classify_landmark(tags):
        return True
    if classify_sensitive_site(tags):
        return True
    return False


class PackBuilder:
    """Accumulates OSM nodes, ways, and relations into an OSM Pack v1 dictionary."""

    def __init__(
        self,
        pack_id: str,
        name: str,
        bbox: Sequence[float],
        osm_timestamp: str,
        built_at: str | None = None,
        cell_deg: float = CELL_DEG,
    ) -> None:
        self.pack_id = pack_id
        self.name = name
        self.bbox = [round(float(x), 4) for x in bbox]
        self.osm_timestamp = osm_timestamp
        self.built_at = built_at or utc_now_iso()
        self.cell_deg = float(cell_deg)

        self.airports: list[dict[str, Any]] = []
        self.hospitals: list[dict[str, Any]] = []
        self._cells: dict[str, dict[str, list[dict[str, Any]]]] = defaultdict(
            lambda: defaultdict(list)
        )
        self._poles_by_cell: dict[str, set[tuple[int, int]]] = defaultdict(set)
        self._counts: dict[str, int] = {k: 0 for k in COUNT_KEYS}

    def _add_point_to_cell(
        self,
        category: str,
        lat: float,
        lng: float,
        item: dict[str, Any],
    ) -> None:
        ck = cell_key(lat, lng, self.cell_deg)
        self._cells[ck][category].append(item)
        self._counts[category] += 1

    def _add_geom_to_cells(
        self,
        category: str,
        coords: Sequence[tuple[float, float]],
        item: dict[str, Any],
        extra_point: tuple[float, float] | None = None,
    ) -> None:
        min_lat, min_lng, max_lat, max_lng = coords_bbox(coords)
        if extra_point is not None:
            min_lat = min(min_lat, extra_point[0])
            max_lat = max(max_lat, extra_point[0])
            min_lng = min(min_lng, extra_point[1])
            max_lng = max(max_lng, extra_point[1])
        for ck in cells_for_bbox(min_lat, min_lng, max_lat, max_lng, self.cell_deg):
            self._cells[ck][category].append(item)
        self._counts[category] += 1

    def _classify_point_categories(
        self,
        eid: str,
        lat: float,
        lng: float,
        tags: dict[str, str],
        include_barriers: bool = True,
        include_poles: bool = True,
        include_aviation: bool = True,
        include_landmarks: bool = True,
        include_sensitive: bool = True,
    ) -> None:
        rlat = round_coord(lat)
        rlng = round_coord(lng)

        # 1. Airports (top-level)
        aw = tags.get("aeroway")
        if aw in AIRPORT_AEROWAYS:
            item = compact_dict({
                "id": eid,
                "t": aw,
                "n": clean_str(tags.get("name") or tags.get("name:en")),
                "icao": clean_str(tags.get("icao") or tags.get("ref:ICAO")),
                "iata": clean_str(tags.get("iata")),
                "loc": clean_str(tags.get("faa:lid") or tags.get("faa") or tags.get("ref")),
                "ele": clean_str(tags.get("ele")),
                "lat": rlat,
                "lng": rlng,
            })
            self.airports.append(item)
            self._counts["airports"] += 1

        # 2. Hospitals & helipads / emergency landing sites (top-level)
        am = tags.get("amenity")
        em_tag = tags.get("emergency")
        hosp_k: str | None = None
        if am == "hospital":
            hosp_k = "hospital"
        elif aw == "helipad":
            hosp_k = "helipad"
        elif em_tag == "landing_site":
            hosp_k = "landing_site"
        if hosp_k:
            item = compact_dict({
                "id": eid,
                "k": hosp_k,
                "n": clean_str(tags.get("name") or tags.get("name:en")),
                "em": clean_str(em_tag),
                "city": clean_str(tags.get("addr:city") or tags.get("addr:municipality")),
                "lat": rlat,
                "lng": rlng,
            })
            self.hospitals.append(item)
            self._counts["hospitals"] += 1

        # 4. Towers & vertical obstacles
        tower_k = classify_tower_kind(tags)
        if tower_k:
            h_raw = clean_str(
                tags.get("height") or tags.get("tower:height") or tags.get("est_height")
            )
            item = compact_dict({
                "id": eid,
                "k": tower_k,
                "n": clean_str(tags.get("name")),
                "h": h_raw,
                "op": clean_str(tags.get("operator")),
                "lat": rlat,
                "lng": rlng,
            })
            self._add_point_to_cell("towers", lat, lng, item)

        # 5. Poles (flat quantized delta array per cell)
        if include_poles and (
            tags.get("power") == "pole" or tags.get("man_made") == "utility_pole"
        ):
            ck = cell_key(lat, lng, self.cell_deg)
            q = (round(lat * DELTA_SCALE), round(lng * DELTA_SCALE))
            if q not in self._poles_by_cell[ck]:
                self._poles_by_cell[ck].add(q)
                self._counts["poles"] += 1

        # 8. Substations & power plants
        pw = tags.get("power")
        if pw in ("substation", "plant"):
            item = compact_dict({
                "id": eid,
                "k": pw,
                "n": clean_str(tags.get("name")),
                "v": clean_str(tags.get("voltage")),
                "op": clean_str(tags.get("operator")),
                "lat": rlat,
                "lng": rlng,
            })
            self._add_point_to_cell("substations", lat, lng, item)

        # 9. Aviation sports (point/centroid form)
        if include_aviation:
            av_k = classify_aviation_sport(tags)
            if av_k:
                item = compact_dict({
                    "id": eid,
                    "k": av_k,
                    "site": clean_str(tags.get("free_flying:site")),
                    "n": clean_str(tags.get("name") or tags.get("ref")),
                    "lat": rlat,
                    "lng": rlng,
                })
                self._add_point_to_cell("aviation_sports", lat, lng, item)

        # 10. Emergency stations
        est_k: str | None = None
        if em_tag == "mountain_rescue":
            est_k = "mountain_rescue"
        elif am in EMERGENCY_STATION_AMENITIES:
            est_k = am
        if est_k:
            item = compact_dict({
                "id": eid,
                "k": est_k,
                "n": clean_str(tags.get("name")),
                "op": clean_str(tags.get("operator")),
                "lat": rlat,
                "lng": rlng,
            })
            self._add_point_to_cell("emergency_stations", lat, lng, item)

        # 11. Barriers, fords, mountain passes
        if include_barriers:
            bar_k: str | None = None
            b_tag = tags.get("barrier")
            if b_tag in BARRIER_TYPES:
                bar_k = b_tag
            elif tags.get("ford") == "yes":
                bar_k = "ford"
            elif tags.get("mountain_pass") == "yes":
                bar_k = "mountain_pass"
            if bar_k:
                acc = clean_str(tags.get("access"))
                if not acc and tags.get("locked") == "yes":
                    acc = "locked"
                item = compact_dict({
                    "id": eid,
                    "k": bar_k,
                    "acc": acc,
                    "n": clean_str(tags.get("name")),
                    "lat": rlat,
                    "lng": rlng,
                })
                self._add_point_to_cell("barriers", lat, lng, item)

        # 12. Staging (trailheads, open parking, camps, shelters, huts, viewpoints)
        stg_k = classify_staging(tags)
        if stg_k:
            item = compact_dict({
                "id": eid,
                "k": stg_k,
                "n": clean_str(tags.get("name")),
                "acc": clean_str(tags.get("access")),
                "lat": rlat,
                "lng": rlng,
            })
            self._add_point_to_cell("staging", lat, lng, item)

        # 13. Landmarks (point/centroid form)
        if include_landmarks:
            lm_k = classify_landmark(tags)
            if lm_k:
                item = compact_dict({
                    "id": eid,
                    "k": lm_k,
                    "n": clean_str(tags.get("name")),
                    "ele": clean_str(tags.get("ele")),
                    "lat": rlat,
                    "lng": rlng,
                })
                self._add_point_to_cell("landmarks", lat, lng, item)

        # 14. Sensitive sites (point form when no polygon ring)
        if include_sensitive:
            ss_k = classify_sensitive_site(tags)
            if ss_k:
                item = compact_dict({
                    "id": eid,
                    "k": ss_k,
                    "n": clean_str(tags.get("name")),
                    "lat": rlat,
                    "lng": rlng,
                })
                self._add_point_to_cell("sensitive_sites", lat, lng, item)

    def add_node(
        self,
        osm_id: int,
        lat: float,
        lng: float,
        tags: dict[str, str],
    ) -> None:
        if not tags or not valid_coord(lat, lng):
            return
        self._classify_point_categories(f"n{osm_id}", lat, lng, tags)

    def add_way(
        self,
        osm_id: int,
        coords: Sequence[tuple[float, float]],
        tags: dict[str, str],
    ) -> None:
        if not tags:
            return
        pts = [(lat, lng) for lat, lng in coords if valid_coord(lat, lng)]
        if len(pts) < 2:
            return

        is_closed = len(pts) >= 4 and pts[0] == pts[-1]
        c_lat, c_lng = polygon_centroid(pts) if is_closed else line_midpoint(pts)
        rlat, rlng = round_coord(c_lat), round_coord(c_lng)
        wid_str = f"w{osm_id}"

        # 3. Wires (lines)
        wire_cat = classify_wire_category(tags)
        if wire_cat:
            simp = douglas_peucker(pts, DP_TOL_FINE)
            g = encode_delta_coords(simp)
            if g:
                item = compact_dict({
                    "id": int(osm_id),
                    "c": wire_cat,
                    "v": clean_str(tags.get("voltage")),
                    "op": clean_str(tags.get("operator")),
                    "ref": clean_str(tags.get("ref")),
                    "n": clean_str(tags.get("name")),
                    "aw": clean_str(tags.get("aerialway")) if wire_cat == "aerialway" else None,
                    "loc": clean_str(tags.get("location")),
                    "g": g,
                })
                self._add_geom_to_cells("wires", simp, item)

        # 6 & 7. Trails (named) and unnamed_tracks (backcountry unnamed, no sidewalks)
        hw = tags.get("highway")
        if (
            hw in TRAIL_HIGHWAYS
            and tags.get("area") != "yes"
            and tags.get("footway") not in SKIP_FOOTWAY_SUBTYPES
        ):
            name = clean_str(tags.get("name"))
            if name:
                simp = douglas_peucker(pts, DP_TOL_FINE)
                g = encode_delta_coords(simp)
                if g:
                    item = compact_dict({
                        "id": int(osm_id),
                        "n": name,
                        "t": hw,
                        "sf": clean_str(tags.get("surface")),
                        "sc": clean_str(tags.get("sac_scale")),
                        "g": g,
                    })
                    self._add_geom_to_cells("trails", simp, item)
            elif hw in UNNAMED_TRACK_HIGHWAYS:
                simp = douglas_peucker(pts, DP_TOL_COARSE)
                g = encode_delta_coords(simp)
                if g:
                    item = compact_dict({
                        "id": int(osm_id),
                        "t": hw,
                        "sf": clean_str(tags.get("surface")),
                        "tt": clean_str(tags.get("tracktype")),
                        "g": g,
                    })
                    self._add_geom_to_cells("unnamed_tracks", simp, item)

        # 15. Railways (lines)
        rw = tags.get("railway")
        if rw in RAILWAY_TYPES and tags.get("area") != "yes":
            simp = douglas_peucker(pts, DP_TOL_COARSE)
            g = encode_delta_coords(simp)
            if g:
                item = compact_dict({
                    "id": int(osm_id),
                    "k": rw,
                    "n": clean_str(tags.get("name")),
                    "op": clean_str(tags.get("operator")),
                    "g": g,
                })
                self._add_geom_to_cells("railways", simp, item)

        # 9. Aviation sports (include optional `g` polyline for aeroway=runway ways)
        av_k = classify_aviation_sport(tags)
        handled_av = False
        if av_k == "runway":
            simp = douglas_peucker(pts, DP_TOL_FINE)
            g = encode_delta_coords(simp)
            if g:
                item = compact_dict({
                    "id": wid_str,
                    "k": "runway",
                    "site": clean_str(tags.get("free_flying:site")),
                    "n": clean_str(tags.get("name") or tags.get("ref")),
                    "lat": rlat,
                    "lng": rlng,
                    "g": g,
                })
                self._add_geom_to_cells("aviation_sports", simp, item, extra_point=(c_lat, c_lng))
                handled_av = True

        # 13. Landmarks (include optional `g` polyline for natural=cliff ways)
        lm_k = classify_landmark(tags)
        handled_lm = False
        if lm_k == "cliff":
            simp = douglas_peucker(pts, DP_TOL_FINE)
            g = encode_delta_coords(simp)
            if g:
                item = compact_dict({
                    "id": wid_str,
                    "k": "cliff",
                    "n": clean_str(tags.get("name")),
                    "ele": clean_str(tags.get("ele")),
                    "lat": rlat,
                    "lng": rlng,
                    "g": g,
                })
                self._add_geom_to_cells("landmarks", simp, item, extra_point=(c_lat, c_lng))
                handled_lm = True

        # 14. Sensitive sites (preserve outer boundary polygon `p` + centroid)
        ss_k = classify_sensitive_site(tags)
        handled_ss = False
        if ss_k and is_closed:
            simp_ring = simplify_closed_ring(pts, DP_TOL_COARSE)
            p = encode_delta_coords(simp_ring, is_polygon=True) if simp_ring else []
            if p:
                item = compact_dict({
                    "id": wid_str,
                    "k": ss_k,
                    "n": clean_str(tags.get("name")),
                    "lat": rlat,
                    "lng": rlng,
                    "p": p,
                })
                self._add_geom_to_cells(
                    "sensitive_sites", simp_ring, item, extra_point=(c_lat, c_lng)
                )
                handled_ss = True

        # Remaining point/centroid categories on ways
        self._classify_point_categories(
            wid_str,
            c_lat,
            c_lng,
            tags,
            include_barriers=True,
            include_poles=True,
            include_aviation=not handled_av,
            include_landmarks=not handled_lm,
            include_sensitive=not handled_ss,
        )

    def add_relation(
        self,
        osm_id: int,
        outer_ways_coords: Sequence[Sequence[tuple[float, float]]],
        fallback_coords: Sequence[tuple[float, float]],
        tags: dict[str, str],
    ) -> None:
        if not tags or not relation_is_relevant(tags):
            return

        cleaned_ways = [
            [(lat, lng) for lat, lng in w if valid_coord(lat, lng)]
            for w in outer_ways_coords
        ]
        cleaned_ways = [w for w in cleaned_ways if len(w) >= 2]
        rings = assemble_outer_rings(cleaned_ways)
        main_ring = largest_ring(rings)

        if main_ring:
            c_lat, c_lng = polygon_centroid(main_ring)
        else:
            valid_fb = [(lat, lng) for lat, lng in fallback_coords if valid_coord(lat, lng)]
            if not valid_fb:
                valid_fb = [pt for w in cleaned_ways for pt in w]
            if not valid_fb:
                return
            c_lat = sum(p[0] for p in valid_fb) / len(valid_fb)
            c_lng = sum(p[1] for p in valid_fb) / len(valid_fb)

        rid_str = f"r{osm_id}"
        ss_k = classify_sensitive_site(tags)
        handled_ss = False
        if ss_k and main_ring:
            simp_ring = simplify_closed_ring(main_ring, DP_TOL_COARSE)
            p = encode_delta_coords(simp_ring, is_polygon=True) if simp_ring else []
            if p:
                item = compact_dict({
                    "id": rid_str,
                    "k": ss_k,
                    "n": clean_str(tags.get("name")),
                    "lat": round_coord(c_lat),
                    "lng": round_coord(c_lng),
                    "p": p,
                })
                self._add_geom_to_cells(
                    "sensitive_sites", simp_ring, item, extra_point=(c_lat, c_lng)
                )
                handled_ss = True

        self._classify_point_categories(
            rid_str,
            c_lat,
            c_lng,
            tags,
            include_barriers=False,
            include_poles=False,
            include_aviation=True,
            include_landmarks=True,
            include_sensitive=not handled_ss,
        )

    def build_dict(self) -> dict[str, Any]:
        all_cell_keys = sorted(set(self._cells.keys()) | set(self._poles_by_cell.keys()))
        cells_out: dict[str, dict[str, Any]] = {}
        for ck in all_cell_keys:
            cell_obj: dict[str, Any] = {}
            cats = self._cells.get(ck)
            if cats:
                for cat_key in sorted(cats.keys()):
                    if cats[cat_key]:
                        cell_obj[cat_key] = cats[cat_key]
            poles = self._poles_by_cell.get(ck)
            if poles:
                encoded_poles = encode_delta_poles(poles)
                if encoded_poles:
                    cell_obj["poles"] = encoded_poles
            if cell_obj:
                cells_out[ck] = cell_obj

        return {
            "v": SCHEMA_VERSION,
            "id": self.pack_id,
            "name": self.name,
            "bbox": self.bbox,
            "cellDeg": self.cell_deg,
            "osmTimestamp": self.osm_timestamp,
            "builtAt": self.built_at,
            "attribution": ATTRIBUTION,
            "airports": self.airports,
            "hospitals": self.hospitals,
            "cells": cells_out,
        }

    @property
    def counts(self) -> dict[str, int]:
        return dict(self._counts)


def write_pack_gzip(pack_dict: dict[str, Any], out_path: Path) -> tuple[int, str]:
    """Serialize pack_dict to deterministic gzipped UTF-8 JSON; return (sizeBytes, sha256Hex)."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(pack_dict, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    tmp_path = out_path.with_suffix(out_path.suffix + ".tmp")
    with open(tmp_path, "wb") as raw_fp:
        with gzip.GzipFile(
            filename="",
            mode="wb",
            fileobj=raw_fp,
            compresslevel=9,
            mtime=0,
        ) as gz:
            gz.write(raw)
    os.replace(tmp_path, out_path)
    data = out_path.read_bytes()
    return len(data), hashlib.sha256(data).hexdigest()


def build_manifest(
    repo_key: str,
    base_url: str,
    pack_entries: Sequence[dict[str, Any]],
    generated_at: str | None = None,
) -> dict[str, Any]:
    if not base_url.endswith("/"):
        base_url += "/"
    sorted_packs = sorted(pack_entries, key=lambda p: p["id"])
    return {
        "schemaVersion": SCHEMA_VERSION,
        "repo": repo_key,
        "baseUrl": base_url,
        "generatedAt": generated_at or utc_now_iso(),
        "attribution": ATTRIBUTION,
        "packs": sorted_packs,
    }


def render_index_html(manifest: dict[str, Any]) -> str:
    repo_label = "West" if manifest["repo"] == "west" else "East"
    packs = manifest.get("packs", [])
    total_mb = sum(p.get("sizeBytes", 0) for p in packs) / (1024 * 1024)
    rows = []
    for p in sorted(packs, key=lambda x: x.get("name", x["id"])):
        mb = p.get("sizeBytes", 0) / (1024 * 1024)
        c = p.get("counts", {})
        total_feat = sum(c.values()) if isinstance(c, dict) else 0
        rows.append(
            f"<tr>"
            f"<td>{html.escape(p['name'])}</td>"
            f"<td><code>{html.escape(p['id'])}</code></td>"
            f"<td>{mb:.2f} MB</td>"
            f"<td>{total_feat:,}</td>"
            f"<td>{html.escape(p.get('osmTimestamp', ''))}</td>"
            f"<td><a href=\"{html.escape(p['file'])}\">Download .json.gz</a></td>"
            f"</tr>"
        )
    table_body = "\n".join(rows) if rows else "<tr><td colspan=\"6\">No packs built yet.</td></tr>"
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SAR Preflight Offline OSM Packs — US {repo_label}</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; max-width: 980px; margin: 2rem auto; padding: 0 1rem; background: #0f172a; color: #e2e8f0; }}
    a {{ color: #38bdf8; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.92rem; }}
    th, td {{ text-align: left; padding: 0.5rem 0.6rem; border-bottom: 1px solid #334155; }}
    th {{ color: #94a3b8; font-weight: 600; }}
    code {{ background: #1e293b; padding: 0.1rem 0.35rem; border-radius: 4px; }}
    .meta {{ color: #94a3b8; font-size: 0.9rem; }}
  </style>
</head>
<body>
  <h1>SAR Preflight — Offline OSM Data Packs (US {repo_label})</h1>
  <p class="meta">
    Manifest: <a href="manifest.json"><code>manifest.json</code></a> &middot;
    Packs: <strong>{len(packs)}</strong> &middot;
    Total size: <strong>{total_mb:.1f} MB</strong> &middot;
    Generated: <code>{html.escape(manifest.get('generatedAt', ''))}</code>
  </p>
  <p class="meta">
    Data {html.escape(manifest.get('attribution', ATTRIBUTION))} &middot;
    Built weekly from Geofabrik extracts for <a href="https://github.com/TheCoderPerson/SAR-Preflight">SAR Preflight</a>.
  </p>
  <table>
    <thead>
      <tr><th>Region</th><th>ID</th><th>Size</th><th>Features</th><th>OSM Timestamp</th><th>File</th></tr>
    </thead>
    <tbody>
{table_body}
    </tbody>
  </table>
</body>
</html>
"""


def read_pbf_timestamp(pbf_path: Path) -> str | None:
    """Read osmosis_replication_timestamp from a PBF file header using pyosmium or osmium CLI."""
    try:
        import osmium  # type: ignore

        reader = osmium.io.Reader(str(pbf_path), osmium.osm.osm_entity_bits.NOTHING)
        try:
            header = reader.header()
            ts = header.get("osmosis_replication_timestamp") or header.get("timestamp")
            if ts:
                return str(ts).strip()
        finally:
            reader.close()
    except Exception:
        pass

    osmium_bin = shutil.which("osmium")
    if osmium_bin:
        try:
            res = subprocess.run(
                [osmium_bin, "fileinfo", "-g", "header.option.osmosis_replication_timestamp", str(pbf_path)],
                capture_output=True,
                text=True,
                check=False,
            )
            ts = res.stdout.strip()
            if ts:
                return ts
        except Exception:
            pass
    return None


def filter_pbf_with_osmium(src_pbf: Path, dst_pbf: Path) -> bool:
    """Pre-filter PBF using osmium tags-filter CLI for speed and low memory."""
    osmium_bin = shutil.which("osmium")
    if not osmium_bin:
        return False
    cmd = [osmium_bin, "tags-filter", "--overwrite", str(src_pbf), *OSMIUM_TAGS_FILTER, "-o", str(dst_pbf)]
    subprocess.run(cmd, check=True)
    return True


def ingest_pbf_with_pyosmium(pbf_path: Path, builder: PackBuilder) -> None:
    """2-pass streaming ingestion of a (pre-filtered) .osm.pbf into PackBuilder."""
    import osmium  # type: ignore

    # Pass 1: collect relevant relations & their member way/node IDs
    needed_ways: set[int] = set()
    needed_nodes: set[int] = set()
    rel_records: list[tuple[int, dict[str, str], list[int], list[int]]] = []

    class RelPass(osmium.SimpleHandler):
        def relation(self, r: Any) -> None:
            if not r.tags:
                return
            tags = {t.k: t.v for t in r.tags}
            if not relation_is_relevant(tags):
                return
            outer_wids: list[int] = []
            member_nids: list[int] = []
            for m in r.members:
                if m.type == "w" and m.role in ("outer", ""):
                    outer_wids.append(m.ref)
                    needed_ways.add(m.ref)
                elif m.type == "n":
                    member_nids.append(m.ref)
                    needed_nodes.add(m.ref)
            if outer_wids or member_nids:
                rel_records.append((int(r.id), tags, outer_wids, member_nids))

    RelPass().apply_file(str(pbf_path), locations=False)

    # Pass 2: stream nodes & ways with locations, caching only relation member geometries
    member_ways: dict[int, list[tuple[float, float]]] = {}
    member_nodes: dict[int, tuple[float, float]] = {}

    class MainPass(osmium.SimpleHandler):
        def node(self, n: Any) -> None:
            if not n.location.valid():
                return
            lat = n.location.lat
            lng = n.location.lon
            nid = int(n.id)
            if nid in needed_nodes:
                member_nodes[nid] = (lat, lng)
            if n.tags:
                builder.add_node(nid, lat, lng, {t.k: t.v for t in n.tags})

        def way(self, w: Any) -> None:
            wid = int(w.id)
            is_member = wid in needed_ways
            has_tags = bool(w.tags)
            if not is_member and not has_tags:
                return
            coords = [
                (nd.lat, nd.lon) for nd in w.nodes if nd.location.valid()
            ]
            if len(coords) < 2:
                return
            if is_member:
                member_ways[wid] = coords
            if has_tags:
                builder.add_way(wid, coords, {t.k: t.v for t in w.tags})

    MainPass().apply_file(str(pbf_path), locations=True, idx="flex_mem")

    for rid, tags, outer_wids, member_nids in rel_records:
        outer_coords = [member_ways[wid] for wid in outer_wids if wid in member_ways]
        fb_coords = [member_nodes[nid] for nid in member_nids if nid in member_nodes]
        if outer_coords or fb_coords:
            builder.add_relation(rid, outer_coords, fb_coords, tags)


def _parse_last_modified(lm_header: str | None) -> str | None:
    if not lm_header:
        return None
    try:
        parsed = email.utils.parsedate_to_datetime(lm_header.strip())
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    except Exception:
        return None


def download_file(url: str, dst_path: Path, retries: int = 6) -> str | None:
    """Download URL with retries, exponential backoff, and IPv4/dual-stack fallback.

    Alternates `-4` (odd attempts) and dual-stack (even attempts) so transient
    IPv4-only connection refusals or IPv6 blackholes on GitHub runners recover cleanly.
    Returns Last-Modified as ISO-8601 UTC if present.
    """
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    ua = "SAR-Preflight-OSM-Packs/1.0 (+https://github.com/TheCoderPerson/SAR-Preflight)"
    curl_bin = shutil.which("curl")
    last_err: Exception | None = None
    backoff_schedule = (10, 20, 40, 60, 90, 120)

    for attempt in range(1, retries + 1):
        tmp = dst_path.with_suffix(dst_path.suffix + ".part")
        hdr = dst_path.with_suffix(dst_path.suffix + ".hdr")
        try:
            if curl_bin:
                cmd = [curl_bin]
                if attempt % 2 == 1:
                    cmd.append("-4")
                cmd.extend([
                    "-fSL",
                    "--connect-timeout", "25",
                    "--speed-limit", "1024",
                    "--speed-time", "60",
                    "-A", ua,
                    "-D", str(hdr),
                    "-o", str(tmp),
                    url,
                ])
                subprocess.run(cmd, check=True)
                lm_iso = None
                if hdr.exists():
                    for line in hdr.read_text(encoding="latin-1", errors="ignore").splitlines():
                        if line.lower().startswith("last-modified:"):
                            lm_iso = _parse_last_modified(line.split(":", 1)[1])
                    hdr.unlink(missing_ok=True)
                os.replace(tmp, dst_path)
                return lm_iso

            req = urllib.request.Request(url, headers={"User-Agent": ua})
            with urllib.request.urlopen(req, timeout=60) as resp:
                lm_iso = _parse_last_modified(resp.headers.get("Last-Modified"))
                with open(tmp, "wb") as fp:
                    shutil.copyfileobj(resp, fp, length=1024 * 1024)
                os.replace(tmp, dst_path)
                return lm_iso
        except Exception as exc:
            last_err = exc
            tmp.unlink(missing_ok=True)
            hdr.unlink(missing_ok=True)
            print(f"  Download attempt {attempt}/{retries} failed: {exc}", file=sys.stderr, flush=True)
            if attempt < retries:
                delay = backoff_schedule[min(attempt - 1, len(backoff_schedule) - 1)]
                print(f"  Retrying in {delay}s...", file=sys.stderr, flush=True)
                time.sleep(delay)
    raise RuntimeError(f"Failed to download {url}: {last_err}")


def build_single_region(
    region: dict[str, Any],
    pbf_path: Path,
    out_dir: Path,
    work_dir: Path,
    use_osmium_filter: bool = True,
    osm_timestamp_override: str | None = None,
) -> dict[str, Any]:
    t0 = time.monotonic()
    osm_ts = osm_timestamp_override or read_pbf_timestamp(pbf_path) or utc_now_iso()

    input_for_py = pbf_path
    filtered_pbf: Path | None = None
    if use_osmium_filter and shutil.which("osmium"):
        filtered_pbf = work_dir / f"{region['id']}.filtered.osm.pbf"
        filter_pbf_with_osmium(pbf_path, filtered_pbf)
        input_for_py = filtered_pbf

    builder = PackBuilder(
        pack_id=region["id"],
        name=region["name"],
        bbox=region["bbox"],
        osm_timestamp=osm_ts,
    )
    try:
        ingest_pbf_with_pyosmium(input_for_py, builder)
    finally:
        if filtered_pbf and filtered_pbf.exists():
            filtered_pbf.unlink()

    pack_dict = builder.build_dict()
    rel_file = f"packs/{region['id']}.json.gz"
    pack_out = out_dir / rel_file
    size_bytes, sha256_hex = write_pack_gzip(pack_dict, pack_out)
    elapsed = time.monotonic() - t0
    print(
        f"  Built {region['id']}: {size_bytes / (1024 * 1024):.2f} MB "
        f"({len(pack_dict['cells'])} cells, {sum(builder.counts.values()):,} features) in {elapsed:.1f}s",
        flush=True,
    )
    return {
        "id": region["id"],
        "name": region["name"],
        "state": region["state"],
        "region": region["region"],
        "file": rel_file,
        "bbox": region["bbox"],
        "osmTimestamp": osm_ts,
        "builtAt": builder.built_at,
        "sizeBytes": size_bytes,
        "sha256": sha256_hex,
        "counts": builder.counts,
    }


def load_catalog(regions_path: Path) -> dict[str, Any]:
    return json.loads(regions_path.read_text(encoding="utf-8"))


def verify_catalog(regions_path: Path) -> None:
    cat = load_catalog(regions_path)
    regions = cat.get("regions", [])
    if len(regions) != 52:
        raise ValueError(f"Expected 52 regions, found {len(regions)}")
    seen: set[str] = set()
    west = 0
    east = 0
    for r in regions:
        rid = r["id"]
        if rid in seen:
            raise ValueError(f"Duplicate region id: {rid}")
        seen.add(rid)
        w, s, e, n = r["bbox"]
        if not (-180 <= w < e <= 180 and -90 <= s < n <= 90):
            raise ValueError(f"Invalid bbox for {rid}: {r['bbox']}")
        if not r["pbfUrl"].startswith("https://download.geofabrik.de/"):
            raise ValueError(f"Unexpected pbfUrl for {rid}: {r['pbfUrl']}")
        if r["region"] == "west":
            west += 1
        elif r["region"] == "east":
            east += 1
        else:
            raise ValueError(f"Unknown repo region for {rid}: {r['region']}")
    print(f"Catalog OK: {len(regions)} regions ({west} west, {east} east)")


def cmd_build_repo(args: argparse.Namespace) -> int:
    catalog = load_catalog(Path(args.regions))
    repo_key = args.repo
    if repo_key not in catalog["repos"]:
        raise ValueError(f"Unknown repo '{repo_key}', expected one of {list(catalog['repos'])}")
    base_url = catalog["repos"][repo_key]["baseUrl"]
    repo_regions = [r for r in catalog["regions"] if r["region"] == repo_key]

    only_ids: list[str] = []
    if args.only:
        only_ids = [s.strip() for s in args.only.split(",") if s.strip()]
        valid_ids = {r["id"] for r in repo_regions}
        unknown = [rid for rid in only_ids if rid not in valid_ids]
        if unknown:
            raise ValueError(f"Unknown region(s) for repo '{repo_key}': {unknown}")
        selected = [r for r in repo_regions if r["id"] in set(only_ids)]
    else:
        selected = repo_regions

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    work_dir = Path(args.work_dir) if args.work_dir else Path(tempfile.mkdtemp(prefix="osm_packs_"))
    work_dir.mkdir(parents=True, exist_ok=True)

    # Optionally merge untouched packs from an existing manifest during partial rebuilds
    entries_by_id: dict[str, dict[str, Any]] = {}
    if args.existing_manifest and only_ids:
        ex_path = Path(args.existing_manifest)
        if ex_path.exists():
            ex_data = json.loads(ex_path.read_text(encoding="utf-8"))
            for p in ex_data.get("packs", []):
                pack_file = out_dir / p.get("file", "")
                if pack_file.exists():
                    entries_by_id[p["id"]] = p

    print(f"Building {len(selected)} pack(s) for repo '{repo_key}' -> {out_dir}", flush=True)
    for idx, region in enumerate(selected, 1):
        if idx > 1:
            time.sleep(1.0)
        print(f"[{idx}/{len(selected)}] {region['id']} ({region['name']})", flush=True)
        pbf_path = work_dir / f"{region['id']}.osm.pbf"
        try:
            lm_iso = download_file(region["pbfUrl"], pbf_path)
            raw_mb = pbf_path.stat().st_size / (1024 * 1024)
            print(f"  Downloaded {raw_mb:.1f} MB from {region['pbfUrl']}", flush=True)
            osm_ts = read_pbf_timestamp(pbf_path) or lm_iso or utc_now_iso()
            filtered_pbf = work_dir / f"{region['id']}.filtered.osm.pbf"
            if shutil.which("osmium"):
                t_f = time.monotonic()
                filter_pbf_with_osmium(pbf_path, filtered_pbf)
                filt_mb = filtered_pbf.stat().st_size / (1024 * 1024)
                print(
                    f"  osmium tags-filter: {raw_mb:.1f} MB -> {filt_mb:.1f} MB in {time.monotonic() - t_f:.1f}s",
                    flush=True,
                )
                pbf_path.unlink()  # Free raw PBF immediately to keep runner disk < 2 GB
                entry = build_single_region(
                    region,
                    filtered_pbf,
                    out_dir,
                    work_dir,
                    use_osmium_filter=False,
                    osm_timestamp_override=osm_ts,
                )
                if filtered_pbf.exists():
                    filtered_pbf.unlink()
            else:
                entry = build_single_region(
                    region,
                    pbf_path,
                    out_dir,
                    work_dir,
                    use_osmium_filter=False,
                    osm_timestamp_override=osm_ts,
                )
        finally:
            for leftover in (
                work_dir / f"{region['id']}.osm.pbf",
                work_dir / f"{region['id']}.filtered.osm.pbf",
            ):
                if leftover.exists():
                    leftover.unlink()
        entries_by_id[entry["id"]] = entry

    manifest = build_manifest(repo_key, base_url, list(entries_by_id.values()))
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")
    (out_dir / "index.html").write_text(render_index_html(manifest), encoding="utf-8")

    total_bytes = sum(p["sizeBytes"] for p in manifest["packs"])
    total_mb = total_bytes / (1024 * 1024)
    print(f"Total site packs size: {total_mb:.2f} MB ({len(manifest['packs'])} packs)", flush=True)

    if args.summary_md:
        lines = [
            f"### SAR Preflight OSM Packs — `{repo_key}`",
            f"- **Packs:** {len(manifest['packs'])}",
            f"- **Total gzipped size:** {total_mb:.2f} MB (GitHub Pages limit: 1,000 MB)",
            f"- **Manifest:** {base_url}manifest.json",
            "",
            "| Region | ID | Size (MB) | Features | Airports | Hospitals | Wires | Towers | Poles | Trails | OSM Timestamp |",
            "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
        ]
        for p in manifest["packs"]:
            c = p["counts"]
            lines.append(
                f"| {p['name']} | `{p['id']}` | {p['sizeBytes'] / (1024 * 1024):.2f} "
                f"| {sum(c.values()):,} | {c['airports']:,} | {c['hospitals']:,} "
                f"| {c['wires']:,} | {c['towers']:,} | {c['poles']:,} | {c['trails']:,} "
                f"| {p['osmTimestamp']} |"
            )
        Path(args.summary_md).write_text("\n".join(lines) + "\n", encoding="utf-8")

    if total_mb > 950.0:
        print(f"ERROR: Total size {total_mb:.1f} MB exceeds 950 MB safety threshold!", file=sys.stderr)
        return 2
    return 0


def cmd_build_pbf(args: argparse.Namespace) -> int:
    catalog = load_catalog(Path(args.regions))
    match = next((r for r in catalog["regions"] if r["id"] == args.region_id), None)
    if not match:
        raise ValueError(f"Region '{args.region_id}' not found in {args.regions}")
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="osm_pack_") as tmp:
        entry = build_single_region(
            match,
            Path(args.pbf),
            out_dir,
            Path(tmp),
            use_osmium_filter=args.use_osmium_filter,
            osm_timestamp_override=args.osm_timestamp,
        )
    print(json.dumps(entry, indent=2))
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="SAR Preflight Offline OSM Pack v1 Builder")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_repo = sub.add_parser("build-repo", help="Download and build packs for a west/east repo")
    p_repo.add_argument("--repo", choices=("west", "east"), required=True)
    p_repo.add_argument("--regions", required=True, help="Path to regions.json")
    p_repo.add_argument("--out-dir", required=True, help="Output static site directory")
    p_repo.add_argument("--only", default="", help="Optional comma-separated subset of region IDs")
    p_repo.add_argument("--work-dir", default="", help="Scratch directory for temporary PBFs")
    p_repo.add_argument("--existing-manifest", default="", help="Existing manifest.json for partial merge")
    p_repo.add_argument("--summary-md", default="", help="Optional path to write Markdown summary")
    p_repo.set_defaults(func=cmd_build_repo)

    p_one = sub.add_parser("build-pbf", help="Build a single pack from a local .osm.pbf file")
    p_one.add_argument("--pbf", required=True)
    p_one.add_argument("--region-id", required=True)
    p_one.add_argument("--regions", required=True)
    p_one.add_argument("--out-dir", required=True)
    p_one.add_argument("--use-osmium-filter", action="store_true")
    p_one.add_argument("--osm-timestamp", default=None)
    p_one.set_defaults(func=cmd_build_pbf)

    p_ver = sub.add_parser("verify-catalog", help="Validate regions.json")
    p_ver.add_argument("--regions", required=True)
    p_ver.set_defaults(func=lambda a: (verify_catalog(Path(a.regions)), 0)[1])

    parsed = parser.parse_args(argv)
    return int(parsed.func(parsed))


if __name__ == "__main__":
    raise SystemExit(main())
