# SAR Preflight — Offline OSM Data Pack Pipeline

Builds compact, spatially indexed **OSM Pack v1** (`.json.gz`) files covering all 50 US states + District of Columbia (52 Geofabrik extracts, with California split into Northern and Southern California) for offline use in [SAR Preflight](https://github.com/TheCoderPerson/SAR-Preflight).

Data **© OpenStreetMap contributors (ODbL 1.0)** · Extracted weekly from [Geofabrik](https://download.geofabrik.de/north-america/us.html).

## Hosting Architecture

To stay comfortably below GitHub Pages' 1 GB per-site limit and avoid GitHub Actions' 500 MB artifact cap and git history bloat, packs are split across two public GitHub Pages repositories:

| Repository | Regions | Live Manifest |
|---|---:|---|
| [`TheCoderPerson/SAR-Preflight-OSM-West`](https://github.com/TheCoderPerson/SAR-Preflight-OSM-West) | 24 Western/Central US extracts | `https://thecoderperson.github.io/SAR-Preflight-OSM-West/manifest.json` |
| [`TheCoderPerson/SAR-Preflight-OSM-East`](https://github.com/TheCoderPerson/SAR-Preflight-OSM-East) | 28 Eastern/Midwestern US extracts | `https://thecoderperson.github.io/SAR-Preflight-OSM-East/manifest.json` |

Each repository runs a weekly scheduled GitHub Actions workflow (plus manual `workflow_dispatch` with an optional `regions` comma-separated subset input):
1. Processes **one extract at a time** (`download -> osmium tags-filter -> rm raw .pbf -> build_pack.py -> rm filtered .pbf`) so runner disk usage stays under 2 GB.
2. Publishes `manifest.json`, `packs/<id>.json.gz`, `index.html`, and `.nojekyll` to a **single-commit orphan `gh-pages` branch** (`git push --force`) — no Actions artifacts uploaded, no accumulated git history.

## OSM Pack v1 Format

### Manifest (`manifest.json`)
```json
{
  "schemaVersion": 1,
  "repo": "west",
  "baseUrl": "https://thecoderperson.github.io/SAR-Preflight-OSM-West/",
  "generatedAt": "2026-11-29T06:00:00Z",
  "attribution": "© OpenStreetMap contributors (ODbL 1.0)",
  "packs": [
    {
      "id": "california-norcal",
      "name": "California (Northern)",
      "state": "CA",
      "region": "west",
      "file": "packs/california-norcal.json.gz",
      "bbox": [-125.8935, 35.7853, -115.6468, 42.0162],
      "osmTimestamp": "2026-11-28T21:21:00Z",
      "builtAt": "2026-11-29T06:05:00Z",
      "sizeBytes": 12345678,
      "sha256": "...",
      "counts": { "...": 0 }
    }
  ]
}
```

### Pack (`packs/<id>.json.gz`)
Gzipped UTF-8 JSON with:
- Top-level `airports` and `hospitals` arrays (centroids for ways/relations).
- Spatial grid `cells` keyed by `f"{math.floor(lat / 0.25)}_{math.floor(lng / 0.25)}"`.
- Multi-cell lines and polygons placed into every intersecting 0.25° cell (deduplicated by `id` at query time).
- Quantized delta encoding at `1e5` scale (`[lat0i, lng0i, dLat1, dLng1, ...]`) for `g` polylines, `p` polygon outer rings, and cell-sorted `poles`.
- Douglas-Peucker simplification: `0.000025°` (~2.5 m) for wires/trails/runways/cliffs; `0.00005°` (~5 m) for unnamed tracks, railways, and sensitive-site boundary polygons.

### Included Categories (15)
`airports`, `hospitals`, `wires`, `towers`, `poles`, `trails`, `unnamed_tracks`, `substations`, `aviation_sports`, `emergency_stations`, `barriers`, `staging`, `landmarks`, `sensitive_sites`, `railways`.

### Explicitly Excluded
Emergency water sources (`fire_hydrant`, `water_tank`, `suction_point`), `tourism=zoo`, generic `building=*` (except `building=fire_lookout`), general `landuse=*` (except `landuse=military`), `natural=tree|wood`, urban sidewalks/crossings (`footway=sidewalk|crossing`), and underground/multi-storey/private parking.

## Local Usage & Testing

Validate the 52-region catalog:
```bash
python tools/osm-packs/build_pack.py verify-catalog --regions tools/osm-packs/regions.json
```

Run unit tests (zero external dependencies beyond Python stdlib + `pytest`):
```bash
pytest tools/osm-packs/test_build_pack.py -v
```

Build a single pack locally (requires `pip install osmium` and optionally `osmium-tool`):
```bash
python tools/osm-packs/build_pack.py build-pbf \
  --pbf hawaii-latest.osm.pbf \
  --region-id hawaii \
  --regions tools/osm-packs/regions.json \
  --out-dir /tmp/osm-site \
  --use-osmium-filter
```
