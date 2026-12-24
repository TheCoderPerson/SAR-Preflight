# UAS Preflight Demo

*(formerly "SAR UAS Pre-Flight Intelligence Tool"; the repository keeps the name SAR-Preflight)*

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

A browser-based pre-flight intelligence tool that assists UAS (drone) operators conducting Search and Rescue missions. Consolidates weather, airspace, terrain, fire danger, and operational data into a single map-based interface to support Part 107 compliance. Advisory only — not an official FAA briefing.

## Disclaimer

**This tool is provided for informational and planning purposes only.**

The data displayed in this application may be incomplete, inaccurate, outdated, or incorrect. Data is sourced from third-party APIs and open data services that may experience outages, delays, or errors. Calculated values (density altitude, airspace classification, risk assessments, etc.) are approximations and may not reflect actual conditions.

**Users must independently verify all data before flight operations.** Always cross-check critical information (airspace, TFRs, NOTAMs, weather) against official FAA sources, certified weather briefings, and current aeronautical publications. The assessment banner (limits exceeded / advisories) is advisory only and does not replace the Remote Pilot In Command's responsibility to evaluate flight safety — it deliberately gives no GO / NO-GO verdict.

## Known Limitations

Beyond the per-source caveats in [Data Sources](#data-sources), these limits apply to the tool as a whole:

- **Not an official briefing.** Nothing here substitutes for an official preflight briefing (e.g. [1800wxbrief.com](https://www.1800wxbrief.com/)), the FAA TFR list, or LAANC/B4UFLY. Data shown may be delayed, incomplete, or unavailable.
- **NOTAMs currently require a manual update.** The live NOTAM feed drove the public FAA NOTAM Search backend, an undocumented endpoint. Since September 2026 that site blocks automated access (it loads in a browser but rejects server-side requests such as the data proxy), and no free, keyless public NOTAM endpoint exists. Until automatic access is restored, the app lists **"NOTAMs NEED MANUAL UPDATE"** in the assessment and shows a red notice in the NOTAMs tab: open FAA NOTAM Search from the area-scoped links, copy the results, and paste them into the NOTAMs section. The live check keeps retrying automatically. TFRs are unaffected and still update live. **Planned fix:** migrate the live check to the official, credentialed FAA NOTAM Management Service (NMS) API — test-environment access has been granted; production access follows FAA validation.
- **Proxy dependence.** Live TFRs, NOTAMs, canopy tiles, and several other layers require the Cloudflare Worker data proxy. If it is down or rate-limited, those features degrade to manual import or become unavailable — the app labels this loudly rather than showing stale data as live.
- **No offline TFR/NOTAM updates.** Offline, the app can only show previously fetched restriction data, clearly marked with its age; restrictions issued since then will be missing.
- **Terrain and viewshed are approximations.** The DEM is best-available USGS 3DEP (~3 m effective at best, much coarser in places); viewsheds are modeled line-of-sight and are not a substitute for legal VLOS or on-scene judgment.
- **Canopy data has gaps and unknown vintage.** The Meta/WRI CHMv2 canopy height layer (~1 m) is a global model product built from 2017–2020 satellite imagery — trees grow, burn, and get cut. Pixels the dataset flags as cloud-covered are shown as no data, not as bare ground. The optional NAIP-CHM source (0.6 m, vegetation + structures) is likewise a model (pixel RMSE ≈ 2.3 m) built from 2012–2023 aerial imagery, covers the contiguous US only, and new construction or clearing since the flight is missing; where it has no data the app falls back to CHMv2 + OSM buildings and says so. The imagery-assisted canopy editor uses Esri World Imagery, an RGB mosaic of unknown (possibly older) date.
- **Obstacle and wire data are incomplete by design.** The FAA DOF is not a complete low-altitude inventory, and utility/OSM wire layers miss lines routinely — absence of a plotted hazard is never proof of absence.
- **Parcels are not survey-accurate.** Assessor compilations can be tens of meters off; never used for legal boundary decisions.
- **ADS-B traffic is advisory.** Coverage is incomplete (no coverage of non-transponder aircraft), altitudes are raw barometric, and AGL is only as precise as the terrain cell — not deconfliction-grade.
- **Response times are estimates.** Routing assumes free-flowing traffic on OpenStreetMap roads; two routing engines can differ by 20–30 % on the same drive, so calibrate the drive-time adjustment in Config against a drive you know. Chain controls and closures cover California state highways only, and county-road and construction closures are not included.
- **Calculated values are approximations.** Density altitude, battery derating, bird-strike risk, solar/lunar figures, and the assessment banner's limits/advisories are computed estimates that may not reflect actual conditions.
- **Updates are not guaranteed.** This is a volunteer-maintained project provided as-is, with no uptime, update-cadence, or support commitments.

## Website

https://thecoderperson.github.io/SAR-Preflight/sar-preflight.html

## Changelog

Version history is in [CHANGELOG.md](CHANGELOG.md). In the app, a **What's New** dialog appears after each update, and a **What's New / Changelog** button lives in Config → App Version. Each release is tagged `v<version>` in git, so the exact code, disclaimer text, and behavior that shipped at any point are datable from the tag history.

## How to Use

1. **Open the app** in a browser (desktop or mobile)
2. The map centers on your GPS location (or defaults to central California)
3. **Draw an operational area** on the map using the rectangle, circle, or polygon tools (left toolbar), or enter coordinates manually
4. All data tabs auto-populate with conditions for your area
5. The **assessment banner** appears based on current conditions — it lists every limit exceeded and every advisory (colour-coded green / amber / red) without issuing a GO / NO-GO verdict; that decision stays with the RPIC
6. Use the **Data Panel** tabs (Weather, Wind, Airspace, Traffic, Terrain, Sun/Moon, GNSS, NOTAMs, Ops) to review detailed information
7. **Export** a pre-flight briefing as PDF, email, clipboard text, or KML. The KML export captures **every currently-visible map layer** as real geometry — airspace, TFRs, NOTAMs, obstacles, wires, airports, towers, fires, NWS alerts, ADS-B, etc. — with plain-text descriptions, category icons (plane for airports, circle-H for heliports), and NOTAM/TFR folders that lead with a plain-English summary before the raw text. It also adds **hourly sun & wind bearing lines** (24 h, time-slider animation; sun omitted while below the horizon, wind drawn downwind). Canopy and viewshed overlays export as **georeferenced GeoTIFFs in Web Mercator (EPSG:3857)** — the projection CalTopo's *Map Sheet* import expects — and, optionally, as **KMZ GroundOverlays** for Google Earth. Wire, obstacle, NOTAM and TFR folders carry a *"verify independently — not a complete inventory"* note

### Map Features
- Toggle map layers (satellite, topo, FAA sectional, weather radar, GOES cloud imagery + lightning strike density, airspace, LAANC grid, FAA obstacles, towers, wire hazards, dams, fire perimeters, wildfire smoke plumes, live aircraft traffic, and an optional **Winter Ops** group — avalanche danger zones + SNODAS snow depth) via the **Map Layers** control
- **Click any point to inspect overlapping features.** A single click hit-tests every visible layer and shows all matches in one popup with `← n/N →` pagination, so overlapping airspace, an obstacle, a LAANC cell, and a NOTAM at the same spot can all be read without toggling layers off
- The **FAA Obstacles (DOF)** layer plots verified man-made obstacles color-coded by height (red ≥ 200 ft AGL, amber 100–199, yellow < 100); popups show AGL/AMSL height, lighting, and marking status
- The **FAA Sectional** layer streams the current official FAA VFR sectional (56-day cycle); drawing an operational area auto-caches its tiles for offline use, and the cached edition is shown / refreshed when a newer one is published
- Import FAA sectional chart GeoTIFFs for full-resolution offline chart overlay (backup to the live sectional)
- **Active TFRs & NOTAMs**: TFRs are auto-fetched live for your area on every draw via the built-in data proxy (see below), plot on the map and feed the assessment. NOTAMs **currently need a manual update** (the FAA NOTAM Search backend blocks automated access since September 2026 — see Known Limitations): the NOTAMs tab shows a red notice with the steps, area-scoped deep-links open FAA NOTAM Search, and the in-app file/paste import parses, plots and lists what you paste
- Toggle a **vegetation height overlay** (Meta/WRI CHMv2 canopy, ~1 m — or, from Config, **NAIP-CHM**: 0.6 m vegetation *and* building/structure heights, contiguous US) over the current view with an opacity slider (Terrain tab → *Canopy & Visibility*)
- Run a **viewshed**: tap an observer location and the tool shades every spot where a drone at your entered AGL would be visible to a 5.5 ft-eye observer, factoring terrain *and* vegetation into line-of-sight (Terrain tab, or the eye icon on the draw toolbar)
- **Scout multiple observer locations**: add several observers, each with its own saved viewshed. Only one viewshed is shown at a time — flip between them instantly (no recomputation), recompute, rename, or delete from the observer list. Saved viewsheds persist per operational area in IndexedDB, so they redraw on reload without recomputing. Exporting writes every observer as a KML point plus one georeferenced GeoTIFF per observer's viewshed for CalTopo
- **Live ADS-B traffic with terrain-relative AGL** (Traffic tab): nearby aircraft are polled live, and each aircraft's height-above-ground is computed against the terrain *directly beneath it* (USGS 3DEP) rather than your launch elevation — so AGL stays meaningful across ridges and canyons. Low, close traffic (below 1,500 ft AGL within 5 NM — the deconfliction-relevant set) is sharpened to 3DEP's native resolution; the popup also shows raw barometric MSL and the terrain elevation under the plane
- **Offline OSM Data Packs (US) & 10 Extra SAR Map Layers**: download per-state/region pre-built OpenStreetMap packs in **Config → Offline & Map Tiles** (or import a local `.json.gz` pack for air-gapped field use). When an operational area falls inside installed pack(s), airports, hospitals/helipads, wires/towers (including silos, storage tanks, cranes, flares, beacons, fire lookouts, power towers, and wind turbines), and named trails load locally with **zero Overpass API calls**, and **10 additional toggleable map layers** unlock:
  - **Wire Hazards**: *Utility Poles (OSM)* (default off, capped at 2,500 points), *Substations & Plants (OSM)*
  - **Facilities**: *Airstrips / Paragliding / RC*, *Fire / Police / SAR Stations*, *Sensitive Sites (Part 107)* (schools, prisons, stadiums, military areas — polygon boundaries where mapped)
  - **Ground Access**: *Unnamed Tracks / Trails (OSM)* (default off), *Road Gates / Fords / Passes* (highlights private/locked `access` tags), *Trailheads / Camps / Parking* (default off), *Railways (OSM)*
  - **Landmarks & Peaks**: *Peaks & Landmarks (OSM)* (peaks labeled with name + elevation in ft, plus saddles, cliffs, waterfalls, caves, and mine shafts)
- Use the **timebar** at the bottom to scrub through 24-hour wind and sun direction forecasts
- **Wind arrow** (blue) and **sun arrow** (yellow) on the map update as you scrub

## Data Sources

All data is fetched from free, public APIs. No API keys are required.

| Data | Source | Update Frequency |
|---|---|---|
| Current weather, temperature, humidity, pressure, visibility | [Open-Meteo](https://open-meteo.com/) | ~30 min |
| 24-hour hourly forecast (temp, wind, precip) | [Open-Meteo](https://open-meteo.com/) | ~30 min |
| Upper winds (80m, 120m, 180m) | [Open-Meteo](https://open-meteo.com/) | ~30 min |
| Freezing level (0 °C isotherm, icing-aloft flag) | [Open-Meteo](https://open-meteo.com/) | ~30 min |
| Observed ceiling, visibility & flight category (VFR/MVFR/IFR/LIFR) for the Part 107 cloud-clearance gate | [NWS station observations](https://www.weather.gov/documentation/services-web-api) (`api.weather.gov`, includes the raw METAR — aviationweather.gov blocks browser CORS) | ~hourly |
| Air quality (AQI, PM2.5, PM10, ozone), now and by forecast hour | [Open-Meteo Air Quality](https://open-meteo.com/) | ~30 min |
| Cursor elevation | [Open-Meteo Elevation](https://open-meteo.com/) | Static |
| Terrain elevation grid | [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) (fallback: [Open-Meteo elevation](https://open-meteo.com/en/docs/elevation-api)) | Static |
| Terrain DEM — viewshed (best-available, ~3 m effective) **and** ADS-B traffic AGL (cached area raster + per-aircraft `getSamples` point sampling) | [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) Elevation ImageServer (CORS-enabled) | Static |
| Vegetation (canopy) height — ~1 m, for the overlay & viewshed | [Meta/WRI Canopy Height Maps v2 (CHMv2)](https://registry.opendata.aws/dataforgood-fb-forestsv2/) via a self-hosted Cloudflare Worker proxy (see [`tools/canopy-proxy`](tools/canopy-proxy)) | Static |
| Vegetation **+ structure** height — 0.6 m, optional canopy source (Config); buildings then come from this surface instead of OSM | [NAIP-CHM](https://doi.org/10.1038/s41597-026-07549-w) (Univ. of Montana NTSG, Morford et al. 2026, MIT; contiguous US, 2012–2023 NAIP imagery, 96 % 2022–23) via the same Worker (`/naipchm/` route); quarter-quad lookup index in [`data/naipchm`](data/naipchm), rebuilt with [`tools/naip-chm-index`](tools/naip-chm-index) | Static |
| Sunrise, sunset, civil/nautical twilight | [Sunrise-Sunset.org](https://sunrise-sunset.org/) | Daily |
| Sun azimuth and elevation | Calculated (solar position algorithm) | Computed on demand |
| Moon phase and illumination | Calculated (lunar phase algorithm) | Computed on demand |
| Geomagnetic Kp index (GNSS accuracy) | [NOAA SWPC](https://www.swpc.noaa.gov/) | ~1 hr |
| Solar flares: radio blackout and radiation storm levels now, chance per UTC day | [NOAA SWPC scales](https://www.swpc.noaa.gov/noaa-scales-explanation) | ~1 hr |
| NWS severe weather alerts | [NWS Weather API](https://www.weather.gov/documentation/services-web-api) | ~15 min |
| Weather radar animation, US (lower 48, Alaska, Hawaii, Puerto Rico/Caribbean, Guam): reflectivity + precipitation type, repainted on-device (green rain, blue snow) | [NOAA/NWS MRMS](https://opengeo.ncep.noaa.gov/) via the NWS GeoServer (WMS) | ~2 min (animation frames 10 min apart) |
| Forecast radar for the hour on the time bar, lower 48 states, up to ~16 h ahead (model forecast, not an observation) | [NOAA HRRR](https://rapidrefresh.noaa.gov/hrrr/) tiles by the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) | Hourly model run |
| Weather radar animation elsewhere, and automatic fallback when NWS radar fails (Config → Weather radar source) | [RainViewer](https://www.rainviewer.com/) | ~10 min |
| GOES-East GeoColor cloud imagery (Weather Imagery layer) | [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/) / NOAA GOES-East | ~10 min |
| Lightning strike density (Weather Imagery layer) | [NOAA nowCOAST](https://nowcoast.noaa.gov/) via WMS | ~15 min |
| Class B/C/D/E airspace boundaries | [FAA UDDS](https://udds.faa.gov/) via ArcGIS | Static |
| Special use airspace (MOAs, restricted, prohibited) | [FAA UDDS](https://udds.faa.gov/) via ArcGIS | Static |
| TFR areas (national defense) | [FAA UDDS](https://udds.faa.gov/) via ArcGIS | Static |
| LAANC grid ceilings | [FAA UDDS](https://udds.faa.gov/) via ArcGIS | Static |
| National security UAS restrictions | [FAA UDDS](https://udds.faa.gov/) via ArcGIS | Static |
| Man-made obstacles — verified AGL/AMSL height, lighting, marking, type (towers, antennas, stacks, cranes, met towers, etc.) | [FAA Digital Obstacle File](https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/dof/) via ArcGIS | 56-day cycle |
| Current FAA VFR sectional chart tiles | [FAA Aeronautical Information Services](https://www.faa.gov/air_traffic/flight_info/aeronav/) via ArcGIS | 56-day cycle |
| Active TFRs — live auto-fetch when the data proxy is set, else in-app import / deep-link | [FAA TFR GeoServer](https://tfr.faa.gov/) (live via the [`tools/canopy-proxy`](tools/canopy-proxy) Worker, `/tfr/` route) | Per area draw |
| NOTAMs — **manual file/paste import** (the live auto-fetch via the Worker's `/notam` route is blocked by the FAA NOTAM Search site since Sept 2026; it keeps retrying) | FAA NOTAM Search (open from the app's area-scoped links) | Manual |
| Airports, heliports, seaplane bases | [OpenStreetMap](https://www.openstreetmap.org/) via Overpass API (or local Offline OSM Data Pack when installed) | Cached 7 days / Weekly packs |
| Towers (comm, water, wind turbine, chimney, silo, lookout, crane, power tower, etc.) | [OpenStreetMap](https://www.openstreetmap.org/) via Overpass API (or local Offline OSM Data Pack) | Cached 7 days / Weekly packs |
| Wire/cable hazards & power transmission lines (with voltage where tagged) | [OpenStreetMap](https://www.openstreetmap.org/) via Overpass API (or local Offline OSM Data Pack) | Cached 7 days / Weekly packs |
| Hospitals & helicopter landing sites | [OpenStreetMap](https://www.openstreetmap.org/) via Overpass API (or local Offline OSM Data Pack) | Cached 30 days / Weekly packs |
| Named trails | [OpenStreetMap](https://www.openstreetmap.org/) via Overpass API (or local Offline OSM Data Pack) | Cached 30 days / Weekly packs |
| Offline OSM Data Packs (US) — 10 extra SAR layers (utility poles, substations, aviation sports, fire/police/SAR stations, Part 107 sensitive sites, unnamed backcountry tracks, gates/fords/passes, trailheads/camps/parking, railways, peaks & landmarks) | [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0) built weekly from [Geofabrik](https://download.geofabrik.de/) US state extracts (`SAR-Preflight-OSM-West` / `SAR-Preflight-OSM-East`) | Weekly (on-demand download) |
| Place-name & street-address search (the Go To box) | [OpenStreetMap / Nominatim](https://nominatim.openstreetmap.org/) | On demand (cached 30 days) |
| CA transmission lines (60–500 kV, owner, overhead/underground, status) | [California Energy Commission GIS](https://cecgis-caenergy.opendata.arcgis.com/) via ArcGIS | Cached 30 days |
| Active wildfire perimeters | [NIFC WFIGS current perimeters](https://data-nifc.opendata.arcgis.com/) via ArcGIS (public service; the older `Current_WildlandFire_Perimeters` went token-gated Sept 2026) | ~5 min |
| Wildfire smoke plumes (Light/Medium/Heavy) | [NOAA HMS Smoke](https://www.ospo.noaa.gov/products/land/hms.html) via ArcGIS | Daily |
| Avalanche danger zones (danger 1–5, warnings) — Winter Ops layer | [avalanche.org](https://api.avalanche.org/) public API | ~Daily (season) |
| Snow depth (SNODAS) — Winter Ops layer | [NOAA NOHRSC](https://www.nohrsc.noaa.gov/) via WMS | Daily |
| Fire danger rating (BI, ERC, fuel moisture) | CA: [NIFC CA NFDRS](https://data-nifc.opendata.arcgis.com/) via ArcGIS; elsewhere: nearest NIFC RAWS station + [USFS FEMS](https://fems.fs2c.usda.gov/) climatology (station-specific percentile thresholds) | Daily |
| Dams | [USACE National Inventory of Dams](https://nid.sec.usace.army.mil/) data via an Esri-hosted ArcGIS service | Static |
| Wilderness areas | [USFS](https://services1.arcgis.com/) via ArcGIS | Static |
| National parks | [NPS](https://services1.arcgis.com/) via ArcGIS | Static |
| Land ownership (public/private, surface management agency) + non-public-land advisory in the assessment | [BLM Surface Management Agency](https://gbp-blm-egis.hub.arcgis.com/) via the Worker's `/blm/` route | Cached 30 days |
| Roads & trails — USFS roads/trails + Motor Vehicle Use Map | [USFS](https://data.fs.usda.gov/geodata/) via the Worker's `/usfs/` route | Cached 30 days |
| Roads & trails — BLM ground transportation (GTLF) | [BLM](https://gbp-blm-egis.hub.arcgis.com/) via the Worker's `/blm/` route | Cached 30 days |
| Response time — road + trail routing (drive legs with per-edge surface and road class, pedestrian hike leg) | [FOSSGIS Valhalla](https://valhalla1.openstreetmap.de/) on [OpenStreetMap](https://www.openstreetmap.org/copyright) data, direct (max 1 request/s) | On demand |
| Response time — chain controls and full closures on the route | [Caltrans QuickMap](https://quickmap.dot.ca.gov/) KML (`v2_cc`, `v2_chin`) via the Worker's `/caltrans/` route | On demand (never cached by the app) |
| Response time — rain / snow along the route at the hour you get there | [Open-Meteo](https://open-meteo.com/) multi-point forecast (48 h) | On demand |
| Response time — weather warnings along the route | [NWS alerts API](https://www.weather.gov/documentation/services-web-api), 3–8 points along the route | On demand |
| Water features (streams/rivers + lakes/reservoirs) | [USGS National Hydrography Dataset](https://www.usgs.gov/national-hydrography) via ArcGIS | Cached 30 days |
| Assessor parcels (APN, situs address; acreage/land use where the county publishes them — no owner names, neither source publishes them) | Tier 1: [El Dorado County GIS](https://gis.eldoradocounty.ca.gov/); fallback: [CA DWR statewide parcels](https://gis.water.ca.gov/) (LightBox) | Quarterly (cached 90 days) |
| Cell coverage (per-carrier LTE, optional bundled overlay built by [`tools/cell-coverage`](tools/cell-coverage)) | [FCC Broadband Data Collection](https://broadbandmap.fcc.gov/) (modeled coverage) | ~2×/yr (build-time) |
| 3D-view terrain elevation tiles | [AWS Open Data terrain tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen/Terrarium encoding) | Static |
| Live ADS-B aircraft traffic (with 15-min trails; AGL computed against the terrain beneath each aircraft via USGS 3DEP, MSL shown as raw barometric) | [adsb.fi](https://adsb.fi/), [adsb.lol](https://www.adsb.lol/) (fallback chain; routed through the data proxy's `/adsb` route when configured, since these providers increasingly block browser CORS) | 5 sec polling |
| Magnetic declination | Approximate WMM 2025 model | Static |
| Density altitude | Calculated from station pressure and temperature | Computed on demand |
| Battery derating | Calculated from temperature, altitude, wind | Computed on demand |
| Bird strike risk | Calculated from season, time of day, terrain, altitude | Computed on demand |

**Notes:**
- **FAA TFR:** the FAA TFR GeoServer is CORS-restricted, so direct browser polling is blocked. The app fetches live TFR polygons for your area through the data proxy's `/tfr/` route ([`tools/canopy-proxy`](tools/canopy-proxy); a built-in default proxy ships with the app — proxied server-side with a near-zero cache so they stay current). If the proxy is unreachable, it falls back to area-scoped deep-links + an in-app file/paste importer.
- **FAA NOTAM:** the app's Worker `/notam` route drives the **public FAA NOTAM Search backend** (`notamSearch/search`: session cookie, full form parameters and pagination server-side) — but **since September 2026 that site sits behind Akamai bot protection and answers 403 to anything that is not a real browser, including the Worker.** The route stays in place and the app retries it on every area draw; while it is blocked the app reports "NOTAMs NEED MANUAL UPDATE" and the file/paste importer is the working path. The official, credentialed **FAA NOTAM Management Service (NMS) API** (OAuth2; access is granted per organization by the FAA NOTAM Service Center) is the planned replacement — test-environment access has been granted and the Worker route will move to it. Always confirm NOTAMs against an official briefing source before flight.
  - **UAS relevance filtering + readability:** live NOTAMs are parsed for their real geometry (e.g. `3NM RADIUS OF …` → a plotted circle), altitude band, and schedule; rendered as a plain-language one-liner (contractions expanded); and filtered to those relevant to a SFC–400 ft drone in the drawn area (by distance to the NOTAM's actual coordinates and by type). Filtering errs toward keeping anything surface-affecting (obstacles, GPS/ADS-B outages, parachute/laser/UAS/TFR are never hidden by altitude), and a **"show all (N filtered)"** toggle always reveals the hidden set — nothing is permanently suppressed.
- **CA utility circuits:** inside California the wire-hazard layers add authoritative transmission lines from the California Energy Commission on top of OpenStreetMap (which stays on everywhere as its own source). CEC covers **transmission lines only (no primary distribution or service drops)**, and outside California only OSM runs — so the **absence of plotted lines is never proof of absence of wires**. Verify visually on scene.
- **OpenStreetMap / Overpass & Offline OSM Data Packs:** when no local OSM pack covers the operational area (or an area straddles a state line where only one state is installed), requests go to `overpass-api.de` first and silently fall back to public mirrors (`overpass.kumi.systems`, `maps.mail.ru`). When installed Offline OSM Data Pack(s) fully cover the area, airports, hospitals, wires/towers, and trails read directly from IndexedDB with zero Overpass calls and display the pack's actual OSM extract timestamp (`OSM pack <date>` — never labeled as live). Data © OpenStreetMap contributors ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)).
- **Place/address search:** typing coordinates is resolved entirely on-device — no request is sent, so it works offline. Only a name or address is sent to Nominatim, along with a coarse (~3°) bias box around your position so nearby matches rank first; the cache key is quantized to ~11 km. Searching runs on submit only (never per keystroke) at no more than one request per second, per Nominatim's usage policy. US street-address coverage comes from OpenStreetMap and is **incomplete** — when a house number cannot be matched the app says so and shows the road instead, which is a point *somewhere along* that road, not the address. Always confirm the full matched name shown under each result.
- **Response time estimate:** a logistics estimate (equipment loading + road drive + forest-road drive + chain-control delay + hike-in) that **never changes the assessment banner**. Estimating sends your **start point** (device location, or the base saved in Config) and the destination points to the public FOSSGIS Valhalla routing service, so nothing is sent until you press "Estimate Response Time" once; a saved base given as an address is looked up once through Nominatim. Routing assumes **free-flowing traffic** — there is no live traffic, and construction and county-road closures are not covered. Chain controls and closures are Caltrans **current status** (California only); a control that sits on a highway the route uses but not on the route itself is reported as "may apply" rather than added. Road surface comes from OpenStreetMap: unpaved roads and tracks use the forest-road speed you set, and where per-edge surface is unavailable the estimate falls back to a slower, labelled figure. MVUM flags are a **legal designation**, not road condition. Hike legs follow mapped trails where they exist and a straight off-trail line otherwise. Any source that fails is reported as UNVERIFIED / UNKNOWN / INCOMPLETE, never as clear. The route is left out of the KML / GeoJSON export unless you tick its box, because it shows your start location.
- **FAA Digital Obstacle File:** the DOF catalogs verified obstacles but is **not a complete low-altitude inventory** — below ~200 ft AGL away from airports it is intentionally sparse, so the absence of an obstacle is not proof of clear airspace. It complements (does not replace) the OpenStreetMap wire/tower hazard layers and visual reconnaissance.
- **Vegetation / viewshed:** the USGS 3DEP terrain DEM is read directly in-browser (CORS-enabled), so the viewshed works "bare-earth" with no setup. The Meta CHMv2 canopy tiles, however, are served from an AWS bucket that sends no CORS headers, so the canopy overlay and vegetation-aware viewshed go through a small **Cloudflare Worker** proxy (a built-in default ships with the app; self-host your own for a fork — see [`tools/canopy-proxy/README.md`](tools/canopy-proxy/README.md); an override URL can be set in the Config tab). Viewed areas are cached in IndexedDB for offline use. The viewshed is a **modeled** line-of-sight from terrain + canopy and is not a substitute for legal VLOS or on-scene judgment.
- **ADS-B traffic altitude:** each aircraft's AGL is its reported altitude minus the ground elevation *under the aircraft*, from USGS 3DEP (no proxy needed — 3DEP is CORS-enabled). A single coarse DEM (~110–360 m/cell, sized to the 15–50 NM traffic search radius) is fetched once per area and cached in IndexedDB for offline reuse; aircraft that are both low and close (below 1,500 ft AGL within 5 NM — the deconfliction-relevant set) are additionally refined to 3DEP's native resolution via a batched `getSamples` point query and tagged "(3DEP point)" in the popup. **Caveats:** the displayed **MSL is the raw barometric altitude** reported by the aircraft (referenced to the standard 29.92 inHg datum, *not* local pressure, so it can differ from true MSL on a non-standard-pressure day), and AGL over distant terrain is only as precise as the coarse cell. Treat traffic altitudes as advisory situational awareness, not deconfliction-grade values.

## Data proxy setup (Cloudflare Worker)

A few of the app's data sources can't be read directly from a browser — they either block cross-origin (CORS) requests or have to be driven server-side. A tiny, free **Cloudflare Worker** stands in front of them as a CORS proxy so the app can use them:

- **Vegetation / canopy height** (Meta/WRI CHMv2 tiles, ~1 m) — powers the canopy overlay and the vegetation-aware viewshed
- **Live TFRs** (FAA TFR GeoServer) — auto-fetched per operational area
- **Live NOTAMs** (FAA NOTAM Search backend — *unofficial, advisory*) — auto-fetched per area **when the FAA site allows it; blocked since Sept 2026, so NOTAMs are a manual paste/file import until then**
- **Live ADS-B traffic** — routed through the proxy when configured, since the public providers increasingly block browser CORS
- **USFS roads, trails & MVUM** (`apps.fs.usda.gov` ArcGIS, blocks browser CORS) — ground-access layers, via the `/usfs/` route
- **BLM data** (`gis.blm.gov` ArcGIS, blocks browser CORS) — GTLF roads/trails and the Surface Management Agency land-ownership layer, via the `/blm/` route
- **Caltrans chain controls & closures** (`quickmap.dot.ca.gov` KML, sends no CORS header) — for the Response Time Estimate, via the `/caltrans/` route (only the two files the app reads may pass)

**The app ships with a built-in default proxy** (`https://sar-canopy-proxy.joja15.workers.dev`), so **no setup is needed** — everything above works out of the box on the official app origins. The built-in proxy only serves the app's known deploy origins (other sites get `403`) and rate-limits per IP, so setting up your own is only needed if you **fork and host the app on a different origin** or want to be independent of the shared proxy. Entering your own Worker URL in **Config → Data proxy URL** overrides the default; clearing the field returns to it.

The Worker runs on Cloudflare's **free** Workers plan, which has **no usage-based billing** — if the daily request limit is ever hit it simply returns errors until the next day, so it can never run up a bill. Real SAR usage is a few hundred requests/day, far below the limit.

The Worker source is **[`tools/canopy-proxy/worker.js`](tools/canopy-proxy/worker.js)**. To self-host, set it up one of two ways.

### Option A — Cloudflare dashboard (no tools, ~5 min)

1. Create a free Cloudflare account at [dash.cloudflare.com](https://dash.cloudflare.com).
2. Go to **Workers & Pages → Create application → Create Worker.** Give it a name (e.g. `sar-canopy-proxy`), click **Deploy** to create the starter, then **Edit code**.
3. Open **[`tools/canopy-proxy/worker.js`](tools/canopy-proxy/worker.js)** here on GitHub, click **Raw**, and copy the whole file. Paste it into the Worker editor, replacing the starter code.
4. **Edit the `ALLOWED_ORIGINS` list** near the top so it includes the site you load the app from. The production GitHub Pages origin is already listed; add your own host (or `http://localhost:8000` for local testing) if you self-host. The Worker returns `403` to any other origin, so this step isn't optional when you host the app yourself.
5. Click **Deploy**. Copy the Worker URL it shows — `https://sar-canopy-proxy.<your-subdomain>.workers.dev`.
6. In the app, open **Config → Data Sources → Data proxy URL**, paste that URL, and click **Save**.

### Option B — Wrangler CLI

If you'd rather deploy from a terminal (and have Node installed):

```bash
npm i -g wrangler          # one-time
wrangler login             # one-time, opens a browser
cd tools/canopy-proxy
wrangler deploy
```

`wrangler deploy` prints the Worker URL — paste it into **Config → Data Sources → Data proxy URL** in the app. Edit `ALLOWED_ORIGINS` in `worker.js` first if you host the app somewhere other than the preconfigured origins, then re-run `wrangler deploy`.

### Security & abuse protection

The Worker is locked down so it can't be misused or cost you money:

- **Not an open proxy** — it only ever forwards the specific upstreams listed above (and rejects `..`), so it can't be repurposed to fetch arbitrary URLs.
- **Origin allowlist** — requests whose `Origin`/`Referer` isn't in `ALLOWED_ORIGINS` get a `403`, so other sites can't hot-link it and burn your quota.
- **Per-IP rate limit** — the Origin check only binds real browsers, so the `RATE_LIMITER` binding in `wrangler.toml` additionally caps each IP at 300 requests/min (excess gets `429` + `Retry-After`; the app shows an amber "⚠ PROXY LIMIT" indicator in its header when this happens). Dashboard WAF rate-limiting rules don't apply to `*.workers.dev`, which is why the limit lives in the Worker itself.
- **No overage billing** — the free Workers plan has no usage-based charges (see above).

Full details and a route-by-route breakdown are in **[`tools/canopy-proxy/README.md`](tools/canopy-proxy/README.md)**.

## License

License: Apache-2.0. Licensed under the [Apache License, Version 2.0](LICENSE). You may use, modify, and redistribute this code, provided the [LICENSE](LICENSE) and [NOTICE](NOTICE) files travel with any copy you distribute. The software is provided **"AS IS"**, without warranty of any kind — see sections 7 and 8 of the license.

## Offline Use

The app uses a service worker to cache resources for offline use. You can pre-download map tiles for your area of operations via **Config → Offline & Map Tiles**. Previously fetched API data is cached in IndexedDB with configurable TTLs.

For reliable, zero-Overpass offline vector data across all 50 US states + DC, open **Config → Offline & Map Tiles → Offline OSM Data Packs (US)** to download weekly pre-built regional packs (California split into NorCal/SoCal), check for and install updates, or import a local `.json.gz` pack file for air-gapped field deployment. Downloaded OSM packs are stored in dedicated IndexedDB tables and are **preserved by Clear All Caches** (remove individual packs with **Delete**). Data © OpenStreetMap contributors (ODbL 1.0).

## Privacy & Usage Analytics

When deployed with analytics enabled, the tool counts **anonymous page opens** and your **approximate country** (no finer geography) using [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/) — solely to gauge how often the tool is used and to prioritize features. It is **cookieless** and stores **no** precise location, IP address, mission area, or personal data; **nothing from your map** (GPS, drawn operational area, observer/viewshed points) is ever sent to the analytics service, and analytics **never run offline** or in the single-file field build. Browser Do-Not-Track / Global Privacy Control is honored, and you can opt out anytime in the **Config** tab. Analytics activate when a Cloudflare Web Analytics token is set (`CF_ANALYTICS_TOKEN` in `sar-preflight.js`) and stay disabled on localhost, offline, and in the single-file field build.

---

This software is not certified by the FAA or any aviation authority. Use at your own risk. The developers assume no liability for decisions made based on information provided by this tool.
