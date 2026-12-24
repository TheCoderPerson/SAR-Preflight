# Changelog

All notable changes to UAS Preflight Demo, newest first.

> Generated from `CHANGELOG_ENTRIES` in `sar-preflight-core.js` by `build.js` — edit there, not here.

## v2026.12.24-a — 2026-12-24

- Status strip: with an area drawn, the overall mission status (red / amber / green), the first limits and advisories, and a countdown of the data sources still loading stay on screen when the data panel is closed. The countdown ends in "all sources loaded", or says how many failed or came from saved data. Tap the strip to open or close the panel. On phones it is always shown; on wide screens it appears while the panel is closed.
- The assessment now follows the time bar. At a later hour the status, the limits and the advisories are judged for that hour: wind, precipitation (with its type), visibility, icing, Kp, solar flares and air quality from their forecasts, and NWS alerts, TFRs and NOTAMs by their published times. Fire, smoke, avalanche and any reading held only for the present are marked "(as of now)". Live aircraft are left out, and an observed low ceiling is listed as "Observed now" with a reminder to check the TAF, because cloud ceiling is not forecast here.
- A forecast hour cannot be mistaken for now: the strip, time bar, assessment, radar and every forecast section show a blue FORECAST label with the offset and the clock time, and a BACK TO NOW button is always in reach. Briefings, PDF, print and the mission log state the hour too.
- Forecast radar: move the time bar ahead and the map shows that hour from NOAA's HRRR model in place of the current radar (lower 48 states, up to about 16 hours ahead). It is a model forecast, not an observation. Past the end of the model run, or outside its area, no radar is shown and the panel says why.
- Solar flares: new section in the GNSS tab with NOAA's current radio blackout and radiation storm levels and the daily chance of flares. A blackout in progress, or a notable chance on a daylight forecast hour, adds an advisory.
- Phone data panel: everything now scrolls as one page, so a long limits list can no longer hide its own collapse button or block the sections below it. The tab row stays on screen, and the collapse button is larger and sits beside the status.
- Time bar: step buttons move one hour at a time, and the track is easier to drag on a phone. The map zoom buttons no longer cover it, or the open data panel.

## v2026.12.04-a — 2026-12-04

- Viewshed max altitude setting (Terrain tab): each computed observer viewshed now lists the drone controller max-altitude setting (relative to takeoff) needed to maintain that point's Drone AGL height over the highest visible bare-earth terrain in the viewshed — computed as ceil((highest visible terrain − takeoff elevation) + Drone AGL), with both VLOS and cumulative VLOS+BVLOS values when BVLOS is enabled. Shown compactly in the observer list (with takeoff/peak breakdown on hover) and in full across the viewshed summary line, observer map popup, briefings (Copy / PDF / Email), and KML/GeoJSON exports, along with a reminder that the legal ceiling remains AGL above local terrain.

## v2026.12.03-a — 2026-12-03

- Viewshed BVLOS mode (Terrain tab): check the new BVLOS option to enter a BVLOS max distance (ft). Placing an observer shows both the green VLOS ring and an orange BVLOS ring, and computes line-of-sight out to the BVLOS distance using the same Drone AGL height — rendering VLOS in green and the BVLOS portion beyond VLOS in orange across 2D, 3D, GeoTIFF/KMZ, and split KML/GeoJSON polygon exports.

## v2026.11.29-a — 2026-11-29

- Offline US OpenStreetMap Data Packs (Config → Offline & Map Tiles): download one-time regional OSM packs for all 50 US states and DC (rebuilt weekly from Geofabrik extracts), check for updates, or import a local .json.gz pack for air-gapped field use. When installed pack(s) cover your operational area, airports, hospitals/LZs, wire hazards/towers, and named trails load immediately on-device with zero Overpass calls and show the pack's OSM snapshot date; areas outside installed packs continue using Overpass automatically.
- Ten new toggleable OSM map layers (available when an offline OSM pack covers the area), each with click-inspection popups and KML/CalTopo GeoJSON export: Utility Poles (default off) and Substations & Plants under Wire Hazards; Airstrips / Paragliding / RC sites, Fire / Police / SAR Stations, and Part 107 Sensitive Sites (boundary polygons for schools, prisons, stadiums, and military areas) under Facilities; Unnamed Forest Tracks & Trails (default off), Road Gates / Fords / Passes, Trailheads / Campgrounds / Parking (default off), and Railways under Ground Access; plus a new Landmarks & Peaks section showing named peaks with elevations, saddles, cliffs, waterfalls, caves, and mine shafts.
- Removed the PG&E GRIP/ICA primary-distribution circuit layer (and its test fixture) to avoid conflicts with PG&E's GRIP click-through terms; CA Transmission (CEC) and OpenStreetMap wire layers remain active.

## v2026.11.21-a — 2026-11-21

- Observed ceiling/visibility (METAR) no longer fails with "No nearby station reported a usable ceiling/visibility observation" in mountain areas. The weather service lists fire-weather stations first, and they never report sky or visibility, so the app asked only those and never reached the airport a few miles further down the list. It now asks the 4 nearest stations, then the nearest airports (up to 4) until it has both readings.
- Ceiling and visibility each come from the closest station that reports them, and each shows that station and its distance, for example "Unlimited (KAUN, 12 nm)". A new Observed Visibility cell sits next to Flight Category, and the banner advisories name the station(s) and distance too.
- When the METAR check still finds nothing, the error lists each station with its distance and why it was skipped (for example "BENC1 (3.1 nm): no sky condition or visibility reported"), instead of one generic message.

## v2026.11.20-f — 2026-11-20

- The disclaimer comes back 30 minutes after it was last accepted: when you return to the app (switching back from another app on a phone, or to the tab or window on a desktop), or within a minute on a page left open. It needs the acknowledgment box ticked again. Accepting in another tab of the app counts.
- The advisories now start with "Demonstration only — not for flight-safety decisions — use authorized sources". It is not counted as an advisory, and tapping it opens the full disclaimer. When the advisories are collapsed, the same line stays in the footer.
- The app is now called UAS Preflight Demo: header, browser tab, installed-app name, briefings, KML exports and notifications. The web address is unchanged, and an app already on your home screen may keep its old name until you reinstall it.

## v2026.11.20-e — 2026-11-20

- The panel under the advisories is now DATA SOURCES: every source the app queries, with its status at all times. Green OK with how long ago it answered, cyan UPDATING… while a request is out, amber CACHED with the age of the copy shown, red ERROR with RETRY. Collapse it with [hide list]; the choice is remembered.
- Errors are explained in plain words: "HTTP 503" now reads "Service unavailable", "HTTP 429" reads "Rate limited", and a request with no answer reads "Timed out". Every server code in the detail line is annotated the same way.
- The first advisories in the banner are now "Data source errors: …" (each failed source with a short cause) and "Data sources updating: …", so a glance shows which checks have not spoken for this area. Background ADS-B and radar refreshes do not flash as updating, and the response-time estimate never feeds the banner.
- Sources that failed without being listed before (water, trails, hospitals, ground access, land ownership, Kp, the response estimate) now show as errors with RETRY. METAR, smoke and avalanche checks now show while they are running.
- The disclaimer now appears every time the app is opened, and Accept & Continue stays disabled until you check the box confirming you have read, understood and accepted it. The wording now says plainly that the app is a demonstration, not for flight-safety decisions, and that actual flights must use authorized sources. Briefings and the footer say the same.

## v2026.11.20-d — 2026-11-20

- Observed ceiling: fog, snow or smoke reported as an obscured sky (vertical visibility) is now a ceiling and can trip the cloud-clearance limit. It used to read "Unlimited / VFR". A station that does not report sky condition or visibility now reads "Not reported" / "UNKNOWN (incomplete obs)" with an advisory, never "Unlimited" or VFR, and an invalid future-dated report can no longer replace a valid one.
- Moon phase and illumination were about 13 days off (a new moon showed as nearly full). Density altitude read 600 to 1,800 ft low at mountain elevations. Both are now correct.
- Avalanche zones no longer raise a false "Avalanche warning in effect" in the banner and popups: the forecast service marks every zone with an empty warning field, which the app read as a warning.
- KML and CalTopo exports now contain the GeoJSON-based layers (class airspace, SUA, TFR areas, LAANC, fire perimeters, NWS alerts, wilderness, USFS/BLM roads, water, smoke, avalanche). They exported 0 features even though the export list showed counts.
- More honest data labels: an offline copy of wildfire perimeters is shown dated and amber, a fire list too long to load is marked INCOMPLETE, a capped NOTAM search or a malformed TFR answer is a failed check, going offline mid-check is reported as a failure, cached airspace reads "(cached)", and a failed LAANC or airport lookup reads UNKNOWN. None of these show as "none" or LIVE any more.
- Refreshing the same area no longer blanks good values to UNKNOWN when one source fails: they stay, marked "(stale: Verify)". Cached TFRs/NOTAMs can no longer land on another area, and airspace cells no longer flash green "Class G" while loading.
- Class E surface areas now say LAANC authorization is required. NSFR restrictions are named by facility, "DATA STALE" counts as an advisory, and an area inside a TFR that touches its border is now detected as overlapping it.
- Land ownership now counts private inholdings inside public land; no ownership data reads "verify ownership" instead of "No private land detected". Bird-risk water reads Unknown when the data is missing.
- ADS-B: a refusing provider no longer shows "0 aircraft · LIVE", the lists say waiting / UNKNOWN instead of an all-clear, a hung provider no longer stalls updates, and PLANS mode keeps traffic hidden.
- Viewshed: a drone flying inside taller trees or a building is no longer shown as visible, exported polygons no longer form figure-8 rings, and "Clear all observers" no longer erases other areas' saved viewsheds or comes back on zoom.
- PDF and email briefings: the map now includes vector overlays, canopy/viewshed/shadow rasters and markers, works in 3D, is captured fresh each time (never the previous area's map), and multi-page PDFs no longer repeat content at page breaks.
- Offline: basemap, topo, sectional, hillshade and street tiles are now cached as you browse, pre-downloaded topo tiles match what the map asks for, and the download includes the current sectional edition and the light basemap.
- Re-importing an FAA chart no longer leaves it blank, and imported charts are placed more accurately. Threshold notifications now fire once on entering limits. The default 10-minute auto-refresh now runs on first launch, and the ADS-B on/off setting survives a reload.
- Response Time Estimate: an aborted or failed refresh no longer erases chain controls and closures from the estimate on screen, a destination whose route failed reads UNKNOWN, condition checks give up after 25 s instead of hanging, active chain controls are never shown green, and missing elevation samples no longer add phantom climb.
- Sun shadow no longer darkens sunlit ridge crests, the map wind arrow points downwind like the KML export, opacity sliders can be set to 0 %, the 3D view no longer leaks GPU memory on every refresh, and text from outside feeds is escaped everywhere it is displayed.

## v2026.11.20-c — 2026-11-20

- The red DATA SOURCE ERRORS list under the banner now updates as each source answers. It used to wait until every check for the area had finished, so a failed weather check could show UNKNOWN on the Weather tab for minutes before the list named it, while the slowest source (often an overloaded OpenStreetMap server) was still trying. An opened [details] list now stays open while the list updates.
- Fields now read UPDATING… while their source is still being checked, including while it works through backup servers or a second source, and switch to UNKNOWN: NEEDS UPDATE only once the last one has failed. A newly drawn area used to show "--", and UPDATE or RETRY left the red UNKNOWN on screen until the answer came back. Fields that already show this area's values keep them while a refresh runs.
- Wire hazards and the nearest airport no longer read "None mapped" or "None found" while their OpenStreetMap lookup is still running, or after it failed. Those fields were redrawn whenever another source answered first (the utility circuits, FAA airspace) and showed "none" before their own lookup had replied.

## v2026.11.20-b — 2026-11-20

- Weather radar in the US now comes from the National Weather Service: NOAA's MRMS radar mosaic, the data behind radar.weather.gov. A new image arrives about every 2 minutes (RainViewer: every 10), and rain vs. snow now comes from NOAA's own precipitation-type analysis. The animation still steps through the last 2 hours, 10 minutes apart, and the radar checks for a newer image every 5 minutes while you are on the latest frame.
- RainViewer remains the radar outside NWS coverage (the lower 48, Alaska, Hawaii, Puerto Rico/Caribbean and Guam) and takes over automatically when NWS radar can't be reached, is more than 30 minutes old, or its images stop loading. A tag next to the radar time says which source is showing. It turns amber when RainViewer is standing in for NWS, and its tooltip says why.
- New Config → Weather radar source setting: Auto (the default) or RainViewer only. The "RainViewer Universal Blue" colors option is now "As served by the radar source", which shows NWS's or RainViewer's own colors.

## v2026.11.20-a — 2026-11-20

- Weather radar now shows light rain in green and snow in blue, so the rain/snow line stands out. Since January 2026 RainViewer has served its radar in a single color scheme ("Universal Blue") that draws light rain and snow in near-identical blues. The traditional color scale set up in June never took effect, because RainViewer ignored the request. The app now repaints each radar tile on your device: rain green → yellow → orange → red → magenta, snow light → dark blue. This works in both the 2D and 3D views.
- New Config → Weather radar colors setting: Classic (green rain, blue snow, the default) or RainViewer Universal Blue as served.
- A small RAIN / SNOW color key now sits under the radar playback buttons. The rain/snow split is RainViewer's estimate and can be off near the snow line; sleet and freezing rain are not shown separately.

## v2026.11.19-a — 2026-11-19

- A newly drawn area now starts completely clean. Everything fetched for the previous area is dropped as soon as a different area is drawn: weather alerts, FAA airspace, airports, obstacles, protected areas, wildfire data, smoke, avalanche danger, land ownership, wire hazards, the observed ceiling, live TFRs and NOTAMs, and live traffic. Before, each of these stayed until its own check for the new area answered, so a slow check left the previous area's warnings in the banner and its layers on the map.
- The banner reads LOADING until the weather for the new area has answered, then lists every check that has not answered yet ("Still loading, not yet checked for this area: ..."). It updates as each check arrives instead of waiting for the slowest one.
- The weather-alert and wildfire cards say they are checking while that check is on its way. They no longer show "no active alerts" or "no fire perimeters" before the answer.
- Weather and terrain requests now give up after 20 and 15 seconds. A stalled connection used to leave "Fetching" on screen for good; it now ends as a failed check, and terrain falls back to its second source.
- Resizing an area around the same centre reloads it like a new area, because half the sources are queried by the area's bounds.
- Live traffic for a new area starts as soon as its terrain elevation arrives.

## v2026.11.18-c — 2026-11-18

- Weather: forecast visibility and the freezing level were shown about 3.3 times too high. The forecast service answers both in feet and the app read them as metres, so a freezing level of 6,200 ft showed as 20,344 ft and 0.2 mi of visibility showed as 0.6 mi. Both are now correct on the Weather tab, for every hour on the time bar, and in the assessment. Before this fix the freezing-level advisory and the visibility limit could be missed.
- A newly drawn area no longer shows the previous area's weather or terrain while its own data loads. Every value on the panel used to stay as it was for the previous area until its own answer arrived, under only a small "Fetching" label, so a slow connection could show a foothill temperature and elevation for a mountain area while the banner kept listing the previous area's limits. A new area now starts with empty values and a LOADING banner, and the previous area's weather and terrain are dropped as soon as the new request starts.
- Ops tab and banner: battery and service-ceiling figures update as soon as the terrain elevation arrives. They could read "Elevation missing, assuming 9,000 ft" for minutes after the Terrain tab had the elevation, until the slowest lookup for the area finished.
- Mission log: visibility saved from this version on is in metres. Entries saved earlier hold the number in feet.
- Response Time Estimate: new Set Start Point button. Tap it, then tap the map, to start the drive from that point instead of this device's location or the saved base. It applies to the current area only and does not move the operational area, so weather and terrain stay with the area you drew. Clear Start Point goes back to the device location or the saved base.
- Response Time Estimate: starting a draw tool now cancels a staging-point or start-point tap that was still armed. Before, the first click of the new shape also set that point.

## v2026.11.18-b — 2026-11-18

- Response Time Estimate: where two numbered highways share one road (US 50 and Highway 89 near Meyers), the drive is no longer treated as being on the second highway for its whole length. A chain control on that highway could be listed as "may apply" for a drive that never reaches it.

## v2026.11.18-a — 2026-11-18

- New Response Time Estimate at the top of the Ops tab: how long it takes to reach each observer, shown as equipment loading + road drive + forest-road drive + chain-control delay + hike-in, with an ETA. It routes from this device's location (or a base location saved in Config) to every observer placed for the area, or to the road nearest the area centre when none is placed. Nothing is sent until you press "Estimate Response Time" once: the start point and the destinations go to a public routing service (FOSSGIS Valhalla, built on OpenStreetMap).
- Drive times follow the weather along the route at the hour you would reach each part of it: rain cuts speed by 25 %, falling snow caps it at 15 mph everywhere, and snow on the ground caps forest and minor roads at 15 mph. Unpaved roads and tracks are driven at 15 mph; paved Forest Service roads keep their normal speed. A Caltrans chain control on the route adds 45 minutes, a control that only may apply is shown beside the total instead of in it, and a full closure reads "CLOSED — verify" with the time as "if open". Equipment loading adds 30 minutes. Every one of these numbers is a setting in Config → Response Time, with hiking speeds and a drive-time adjustment for calibrating against a drive you know. Scrub the time bar to see the estimate for a later departure.
- Where an observer is away from the road, a hike-in leg is added from the road end: along trails, then off trail, plus 30 minutes for every 1,000 ft climbed. "Set Staging Point" lets you choose where the vehicle parks; the drive then goes there and each observer gets a hike leg from it.
- The section also lists NWS weather warnings in force along the route, flags forest roads that need high clearance or are closed for the season (USFS Motor Vehicle Use Map), draws the route on the map (Map Layers → Ground Access → Response Route) and is added to the copied briefing. The route can be included in the KML / GeoJSON export with its own checkbox, which is off by default because the line shows your start location.
- When a source fails the section says so instead of guessing: "Chain controls UNVERIFIED", "route weather UNKNOWN — drive time not adjusted", warnings "INCOMPLETE", or UNKNOWN when routing itself fails. Chain controls and closures come from Caltrans QuickMap through the data proxy; self-hosted proxies need the updated Worker code (new /caltrans/ route). The estimate assumes free-flowing traffic and does not cover construction or county-road closures, and it never changes the advisories banner.

## v2026.10.09-c — 2026-10-09

- The advisories banner can now be collapsed with the arrow button at its right. Collapsed, it keeps the count badge and the first item on one line and hides the operational-area details (center, area, type, perimeter, max dimension), leaving much more room for the tabs on a phone. The choice is remembered on this device.
- The advisories banner now names the Config aircraft profile its limits come from (for example "Limits from Config profile: DJI Matrice 4T"), says "Default (no aircraft selected)" when none is chosen, and adds "(edited values)" when a threshold field has been changed from that profile. Tap the name to open the profile in Config.

## v2026.10.09-b — 2026-10-09

- In the 3D view, live aircraft now show the same plane icon as the 2D map, pointed along their direction of travel and kept a readable size at any zoom, and leave a trail at their altitude while Position Trails is on, colored by height above ground. Aircraft that report no heading keep the X marker.

## v2026.10.09-a — 2026-10-09

- The FAA sectional chart edition check works again. The FAA changed how its chart service writes the edition date, so the check had failed every time: the Config tab wrongly said "cached edition 2026-05-13 (offline)" and the map could keep showing chart tiles from that older edition.
- Live ADS-B traffic: the data proxy now asks FlyItalyADSB first (a free keyed service), no longer asks airplanes.live (it now refuses unregistered apps), identifies itself to adsb.lol as that service now requires, pauses a provider that refuses it instead of asking again every few seconds, and gives up on a stalled provider after 8 seconds. An answer without an aircraft list now counts as a failure, never as "no traffic". When every provider fails, the traffic error now names each one and why. Self-hosted proxies need the updated Worker code.
- OpenStreetMap lookups (wires, cell towers, hospitals, trails, buildings) now send at most two queries at a time. The main OpenStreetMap server had been refusing the extra requests from a single area load, which pushed them onto slower backup servers and could drop buildings from the viewshed. When every server answers "busy", the app now tries them once more after a short pause. The viewshed's building lookup now waits up to 25 seconds instead of 12 (a busy server often needs longer, and without buildings the viewshed overstates visibility) and frees its place when it gives up.
- OpenStreetMap answers built on out-of-date map data are no longer shown as live. One backup server was serving map data three months old, so recently mapped power lines, towers or helipads could be missing. The app now asks the other servers for current data, and if none has it, labels the section in amber "OSM data from <date>".
- Water, roads and trails, land status, smoke and parcel lookups now give up after 40 seconds and report the source as unavailable (or show the cached copy) instead of staying on "Fetching..." when a government server stalls.

## v2026.09.22-c — 2026-09-22

- Nearby-fire distance is now measured to the fire perimeter itself (zero when the launch point is inside it). It had been measured to one arbitrary corner of the outline, which could put a launch inside a large fire more than 30 nm away and miss the nearby-fire limit. The "active fire within 30 nm" advisory now appears only for a fire that is actually within 30 nm.
- Weather alerts and fire data can no longer cross between areas, and a failed or offline check no longer reads as clear: the banner shows "NWS weather alerts UNVERIFIED" or "Wildfire data UNVERIFIED" until a live check succeeds, and an older cached copy can no longer replace a newer warning.
- Turning ADS-B traffic off now stops it completely: a poll already in flight can no longer bring aircraft back, traffic advisories leave the banner, and the traffic panel reads "disabled" instead of "No aircraft detected".
- GPS terrain masking now uses real distances and compass directions (it had compared feet with grid cells and swapped north and south), so distant low terrain no longer reads as 0 % sky visibility. It also refreshes as soon as terrain loads. Slope aspect north/south is corrected too.
- Magnetic declination now comes from the World Magnetic Model (WMM2025) instead of a rough fit that read California as about 10° W instead of about 13° E.
- Further data-honesty fixes: every area-bound source now discards late answers for a previous area; partial or truncated results are labeled as incomplete instead of complete; the dedicated prohibited-area layer now reaches the readout and the assessment; an old or failed METAR check no longer removes observed limits; slope uses true north/south spacing; polygon areas are computed correctly; solar times use the local day; briefings state the forecast time they describe.

## v2026.09.22-b — 2026-09-22

- Launch elevation now comes from the centre of the area. It had been read from the south-west corner of the terrain grid, which in steep terrain could be thousands of feet off and skewed battery estimates, the service-ceiling check and aircraft height-above-ground.
- FAA airspace can no longer cross between areas: a late answer for a previously drawn area is discarded instead of replacing the current area (an empty late answer had erased a prohibited area).
- If no FAA airspace data could be loaded for the area, the assessment now says "FAA airspace UNVERIFIED" instead of reading nominal.
- Live traffic now updates the assessment as it arrives: an emergency squawk or a low, close aircraft appears in the banner without a manual refresh.

## v2026.09.22-a — 2026-09-22

- Data served from the offline cache (weather, air quality, Kp, NWS alerts, sun times, obstacles, protected areas, utility circuits) is now labeled CACHED with its original age instead of LIVE. Failed weather requests (rate limits, server errors) are reported as errors instead of leaving the panel on "Fetching...".
- Drawing a new area while the previous one is still loading can no longer mix the two: late answers for the old area are discarded, and in-flight map-data requests for it are cancelled.
- Missing wind, gust, temperature or launch elevation is now called out instead of being assumed silently. The assessment lists "Wind unavailable", "Temp missing, assuming 20 °F (worst case)" or "Elevation missing, assuming 9,000 ft (worst case)", and the Ops tab shows the same assumption in each affected cell. Unknown wind, temperature or elevation now takes its worst battery band, so flight-time and battery-swap estimates err short, and such an estimate is never shown green.
- One exceeded limit no longer hides other advisories (for example emergency or low traffic), and a failed NOTAM re-check keeps its advisory in the banner.
- A failed dams / wilderness / national park or FAA obstacle lookup is now shown as unverified, with an advisory, instead of "none found".
- Terrain elevation now comes from USGS 3DEP (Open-Meteo elevation outside 3DEP coverage). The previous Open-Elevation service stopped working when its security certificate expired.
- OpenStreetMap lookups (airports, hospitals, trails, wires) now give up on a stalled server after a time limit and try the next one, and an overloaded server reply is no longer read as "none found".
- Wind direction interpolation across north no longer produces false wind shear, and the Kp index reads the current NOAA feed format (it had been showing a fixed value of 2).
- Single-file field build: every feature loads again (a code comment was cutting the script short), and the build now includes the files the update check and the NAIP-CHM canopy lookup need.

## v2026.09.20-a — 2026-09-20

- New Config option "Canopy / structure height source": keep Meta/WRI CHMv2 (default, vegetation only — the viewshed adds buildings from OSM footprints) or switch to NAIP-CHM, a 0.6 m model of everything standing above ground (trees, buildings, towers, power lines) from 2022–23 NAIP aerial imagery (Univ. of Montana, Morford et al. 2026). With NAIP-CHM the viewshed uses that surface directly and does not stamp OSM buildings on top; the observer line reads "structures in NAIP-CHM" and KML exports say so.
- NAIP-CHM covers the contiguous US only. Where it has no coverage or fails to load, the app falls back to CHMv2 plus OSM buildings and labels the canopy pill "CHMv2 · NO NAIP-CHM" so the surface in use is never ambiguous. Previously computed viewsheds keep their labeled source until recomputed.
- In the 3D view, "Auto" buildings switch to flat footprints while a NAIP-CHM canopy is shown, so OSM prisms do not rise through a mesh that already contains the buildings. "Always 3D buildings" still forces prisms.
- The data proxy gained a /naipchm/ route for the NAIP-CHM tiles (the dataset sends no CORS headers). Self-hosted proxies need the updated Worker code; until then NAIP-CHM reports no data and the CHMv2 fallback applies.

## v2026.09.19-a — 2026-09-19

- Canopy height now comes from Meta/WRI Canopy Height Maps v2 (CHMv2): a markedly more accurate global model (R² 0.86 vs 0.53 against lidar) on the same ~1 m grid, so the vegetation overlay, the viewshed and the 3D canopy all use it. Saved canopy edits still line up. The Canopy status pill now names the dataset (LIVE · CHMv2).
- CHMv2 flags pixels where its satellite imagery was cloud-covered. Those cells are shown as no data (transparent) instead of being drawn as bare ground, and the status pill reports the share (e.g. "LIVE · CHMv2 · 12% CLOUD") when it is 1% or more. The California areas checked had no cloud-masked pixels.
- The data proxy keeps serving the previous canopy tiles at the old route, so an app copy that has not updated yet keeps working. Previously cached canopy grids are not reused for CHMv2; a viewed area reloads once online.

## v2026.09.08-e — 2026-09-08

- Fire perimeters are back: NIFC made the service the app queried private ("Token Required"); the app now uses NIFC's public WFIGS current-perimeters service instead.
- Special Use Airspace is back: the FAA layer dropped a field the query still asked for, so ArcGIS rejected the whole request. MOA / Restricted / Prohibited load again.
- NOTAMs need manual update. The FAA NOTAM Search site the live check relied on now blocks automated access (it loads in a browser but rejects the data proxy), and no free keyless public NOTAM endpoint exists. The assessment now lists "NOTAMs NEED MANUAL UPDATE", the NOTAMs tab shows a red notice with the copy-and-paste steps, and the live check keeps retrying automatically in case access is restored. TFRs are unaffected and still update live. Next step: the app is being moved to the official FAA NOTAM Management Service API (credentialed access has been granted for the test environment).

## v2026.09.08-d — 2026-09-08

- Airspace tab: the Special Use Airspace row "TFRs" is now "National Defense TFR Areas" — it only ever reflected the FAA's standing national-defense areas (a handful of military installations nationwide), not the live TFR list. Live TFRs over your area are in the NOTAMs tab, drawn on the map, and drive the assessment. "NS UAS Restrictions" is now "NS UAS Restrictions (part-time only)": permanent §99.7 security areas such as Bureau of Reclamation dams are published only as FDC NOTAMs and appear in no FAA GIS layer.

## v2026.09.08-c — 2026-09-08

- When an UPDATE fails but this area's earlier data is still on screen, every value that source feeds now turns amber with "(stale: Verify)" after it — the numbers are real but not current and may have changed. The marker survives timeline scrubbing. The fire card gets the same amber stale line.

## v2026.09.08-b — 2026-09-08

- A data source that fails now says so in the data itself. Every value that source feeds reads "UNKNOWN: NEEDS UPDATE" in red instead of a reassuring "None", "--" or the previous area's numbers — e.g. when the FAA Special Use Airspace query fails, MOA / Restricted / Prohibited show UNKNOWN rather than a green "None"; the same applies to TFR areas, NS restrictions, class airspace, weather, air quality, Kp, elevation, obstacles, sun/moon, traffic, fire danger, ground access, land ownership, water, hospitals and trails. Values filled from a cached copy are marked "(cached)" in amber. Freshness is now tracked per drawn area, so a failure on a new area can no longer be mistaken for "still showing this area's earlier data".

## v2026.09.08-a — 2026-09-08

- NOTAM check: a failed FAA NOTAM Search (outage, rejected session, or a page that never arrived) is now reported as an ERROR with the reason. Previously the data proxy answered with an empty list and the app showed "0 NOTAMs · LIVE".
- FAA airspace: an outage no longer renders as "LIVE — no restrictions". If every layer fails you get the last cached copy, explicitly labeled CACHED with its age, or ERROR; if some layers fail the status reads PARTIAL, the missing layers come from the cached copy where one exists, and any layer that is simply unavailable drops the assessment to CAUTION as unverified. Failed results are never written to the cache.
- The assessment banner no longer shows a GO / CAUTION / NO-GO verdict. It now names what was found — "NOMINAL", "N ADVISORIES" or "N LIMITS EXCEEDED" — and lists every item (limits exceeded first, then advisories, both shown at once instead of advisories being hidden behind a limit). The colour coding is unchanged. Briefings, the PDF/email export, the mission log and the Config threshold labels ("Wind limit", "Wind advisory", …) use the same wording. The decision stays with the Remote Pilot in Command.
- Assessment: a reported visibility of ZERO is now flagged as a limit exceeded (it was previously treated as "no data" and assumed clear), and missing visibility is an advisory ("verify 3 SM minimum at launch") instead of contributing to a clean result.
- Fire danger: areas outside California no longer fail with an error before their fire perimeters load — the national (RAWS) fire-danger fallback now runs as intended. A failed perimeter request is reported as an ERROR rather than "no fires".
- Offline cache: live-changing data queried directly by the browser (wildfire perimeters, fire danger, FAA airspace and every other ArcGIS query, lightning and snow overlays, avalanche, RAWS) now always goes to the server when online instead of reusing the first response the app ever saw for that area. When offline, the cached copy is labeled CACHED with its stored time rather than stamped as a fresh update. Direct ADS-B providers are never cached.

## v2026.08.30-b — 2026-08-30

- Replaced the base map: CARTO began stamping "API KEY REQUIRED" across its free basemap tiles, so the dark and light base maps now use Esri's keyless Dark/Light Gray Canvas (base + place-label layers) instead. Same aviation-HUD look; place names now come from a separate label layer that stays beneath your data overlays. Offline tile downloads and the 3D view use the new tiles too.
- Old CARTO tiles (including any pre-downloaded offline areas) are cleaned out of the tile cache automatically. If you had downloaded base-map tiles for offline areas, re-download them once to restore the offline base map.

## v2026.08.30-a — 2026-08-30

- TFR and NOTAM checks are now fail-safe. The app can no longer silently reuse an old offline-cache answer for the live FAA check — "Re-check now" truly re-fetches every time.
- Every FAA-derived item now shows exactly when it was fetched ("TFRs fetched Aug 30, 02:15 PM (2m ago)"), and the age keeps counting up while the tab is open.
- If the TFR/NOTAM check fails, the app now shows a loud red notice directing you to an official briefing (1800wxbrief.com) instead of a green CHECKED badge — and the GO assessment drops to CAUTION because airspace is unverified. Empty lists after a failed check now say "status UNKNOWN, not none".
- Cached TFR/NOTAM data older than 4 hours is no longer shown at all (a red CACHE EXPIRED notice appears instead), and anything cached is clearly labeled with its age.
- The TFR and NOTAM RETRY buttons in the data-source error banner now actually re-run the check.
- Live air traffic can no longer be served from a stale cache either.
- The license changed from PolyForm Noncommercial to Apache 2.0 — free for any use, including commercial, with the same "no warranty" terms. A persistent "Advisory only" footer was added, the first-run disclaimer was rewritten (it will show once after this update), and PDF/email/clipboard briefings now carry the advisory note.

## v2026.08.21-c — 2026-08-21

- When every live-traffic source is refusing service (the public ADS-B providers have been tightening access), the app now backs off politely — retrying every 5 s, then 30 s, then once a minute — instead of hammering them every 5 seconds, and logs one clear summary instead of a wall of errors. The Traffic status line shows the retry cadence, and everything snaps back to normal 5 s polling on the first successful poll.
- Fixed live traffic potentially showing zero aircraft even on a successful fetch: one provider serves its aircraft list under a different field name than the others, and only one name was being read.
- The aircraft info card's "data age" line now shows the true age of the position report (provider delay plus time since the last successful poll) and keeps counting up during an outage, so a stale card is obvious at a glance.

## v2026.08.21-b — 2026-08-21

- Tapping an aircraft now opens an info panel that stays open and keeps updating, instead of vanishing a few seconds later. It follows the plane as it moves, shows how fresh the data is, and warns SIGNAL LOST if the plane drops off the feed (auto-closing after 30 seconds). Close it with the X or by tapping anywhere else on the map. Tapping a row in the Traffic tab opens it too.
- With several observer viewsheds shown, the selected observer's viewshed now draws in RED (darker red where it overlaps others), so you can tell at a glance which coverage belongs to the observer you're working with. Tapping a visible observer's pin now selects it; tapping the already-selected pin hides its viewshed as before. Exported viewshed files are unchanged (still green).
- On phones, the OPS toolbar and the Map Layers panel now start collapsed so more of the map is visible — tap their headers to expand them.

## v2026.08.21-a — 2026-08-21

- New FEEDBACK button in the header (and in the Config tab): send bug reports or feature ideas to the developer from inside the app. No email involved — nothing identifies you unless you choose to fill in the optional contact field.

## v2026.08.12-a — 2026-08-12

- The "Building 3D Canopy" progress dialog now appears in the center of the screen instead of tucked along the bottom edge, so it's obvious the 3D vegetation surface is still being built (and where to cancel it).

## v2026.08.02-a — 2026-08-02

- The "Reload & Update" button now responds the moment you press it: the buttons lock, and a status line walks through Checking → Downloading → Verifying → Reloading instead of the screen sitting frozen for up to half a minute.
- Fixed updates on desktop needing several reload-and-update rounds before the new version actually arrived. The update check and the update download went through different caching paths, so the app could detect a new version that the download then couldn't fetch — it re-downloaded the old files and the same update prompt came straight back. Both now bypass every cache the same way.
- The app now verifies an update actually landed BEFORE reloading. If the server is still handing out the old version (a deploy still propagating), it says so and lets you retry, instead of reloading into the same version and re-prompting.
- When a new service worker is being installed, the reload now waits for it to take over completely instead of racing it — another way a reload could land back on the old version.
- The update prompt no longer appears when you are already on the newest version (it previously could after a service-worker reinstall).
- Fixed the charts module being left out of the offline bundle: it was not refreshed by updates and a fresh install could not chart offline until it had been viewed online once.

## v2026.08.01-d — 2026-08-01

- Fixed vegetation data failing with "NO DATA" over some areas even though the data was there. Reproduced over a Contra Costa search area: the tile existed, the server was healthy, every byte of it downloaded correctly — but the reader we use was configured with a block size too small for how these files are laid out, and it gave up part-way through. That area now loads normally.
- When vegetation tiles do fail, the app now tells you WHY instead of just "no data". The underlying error was being discarded, so a missing tile, a blocked request and a decoder fault all looked identical — which is exactly what made this one hard to pin down.

## v2026.08.01-c — 2026-08-01

- Fixed a hang when the vegetation layer was switched on while zoomed well out. The app would sit on "Fetching..." forever and the tab could stop responding. It now says ZOOM IN straight away, the same as it already did on phones — the wide view was asking for tens of billions of pixels across a dozen source tiles.
- Vegetation data now loads in bounded chunks on desktop as well as on phones, so the map stays usable while it works instead of locking up for seconds at a time. Peak memory during a load is capped at about 27 MB.
- Long operations no longer waste time waiting when the app is in a background tab, which could add a second per step for no benefit.
- Fixed a test that quietly depended on the calendar month and had gone red for August; it now covers nesting season, autumn migration and winter explicitly.

## v2026.08.01-b — 2026-08-01

- VEG ADD now fills dense forest. It was doing the opposite of what it should: painting sunlit grass and road verges while leaving thick canopy — the very places missing canopy data — untouched. On a dense stand it now covers 99% of the area instead of 50%.
- The reason: a cell had to be bright enough to judge by colour, and dense conifer canopy is mostly deep shadow. Measurement showed 84% of those rejected cells had no lit pixel at all, so no colour rule could ever rescue them. A dark area ringed by treetops is that canopy’s own shadow, and is now treated as trees. Dark ground out in the open, with no canopy around it, is still left alone.
- Turning the slider to maximum used to paint dry grass, because the bottom of its range sat just below grass’s score. The range now stops above grass, bare dirt and asphalt, so the top of the slider reaches for marginal vegetation rather than bare ground.
- Added a colour key under the preview. The amber checkerboard means "too dark to judge, left alone" — it is easily misread as "trees found", which is nearly its opposite.
- Cells reclaimed as canopy shadow no longer count in the "skipped" total, so that number now reflects what the tool genuinely could not judge.

## v2026.08.01-a — 2026-08-01

- VEG CUT now actually clears open ground. Field testing over a scattered-conifer meadow showed it clearing well under a tenth of the ground that was obviously treeless; on the same area it now clears about 98% of it. Dense forest still barely cuts at all, which is correct.
- The cause was a 6 m protective margin drawn around every tree AND every tree shadow. Where trees stand 15-20 m apart those margins merged and covered the whole meadow, throwing away roughly 80% of valid clearing. Shadows are already protected in their own right, so that margin is now off by default.
- Clearing also required every last sub-cell under a map cell to look bare before it would touch it, so the ground actually cleared was much smaller than the area you reviewed and approved. It now goes by majority, which tracks what you saw in the preview.
- The SENSITIVITY slider was working backwards when cutting — dragging it to maximum protected more and cut less. Higher now always means "do more of this", and the centre of the slider is the tuned default for both adding and cutting.
- Edits you already saved keep the behaviour they were saved with; these changes only affect new ones.

## v2026.07.31-a — 2026-07-31

- Canopy EDIT has a new VEG tool: draw an area and the app reads the satellite imagery underneath it, works out which pixels are trees, and shows you the result before anything is changed. ADD paints canopy at a height you enter wherever the imagery is green; CUT clears canopy wherever it is not. Meant for fixing a stale canopy map — a clearcut, a burn scar, a new subdivision, trees that have grown in — without brushing it by hand.
- Nothing is applied until you approve it. The candidate cells are drawn over the map (cyan to add, red to cut) and a SENSITIVITY slider re-classifies instantly, with no further downloads, so you can tune it against what you can see. CUT also asks for confirmation, because removing trees makes the viewshed predict MORE visibility than really exists.
- Cells the tool could not judge — deep shadow, or a gap in the imagery — are shown as an amber checkerboard and are never painted and never cleared. Tree shadows in particular are dark, not green, so treating them as "no trees" would have eaten the shaded edges of real stands.
- ADD only fills gaps: a cell that already carries a measured height from the vegetation data keeps it, and no edit ever makes a stand shorter than it was.
- Read the caveat on the toolbar before trusting a result. The imagery is a mosaic of unknown date and may be OLDER than the canopy data; lawns, brush and crops all score green; and tall trees on slopes lean away from their trunks in the imagery. Treat VEG as a fast first pass, then correct it with BRUSH and POLY.
- VEG edits save, persist and replay onto viewsheds like every other canopy edit — recompute a viewshed to see the effect.
- Fixed: switching away from the app while a viewshed was computing could leave it stuck at a frozen percentage forever, needing a reload. Long computations now keep running in the background.

## v2026.07.30-a — 2026-07-30

- The Enter Coordinates button is now Go To: the same box still takes coordinates (DD / DDM / DMS / UTM), but you can also type a place name ("Jenkinson Lake", "Pyramid Peak", "Desolation Wilderness") or a street address and the map goes there. It opens a proper dialog instead of the old browser prompt.
- When a name matches more than one place — there are several Mount Baldys in California and Nevada — every match is listed with its type, county and state, and how far it is from you, closest first. Distances are measured from your device GPS when the app already has a fix, otherwise from the map center; searching never triggers a location permission prompt of its own.
- Places with a real extent (a lake, a wilderness area) zoom to fit that area rather than a fixed zoom. Selecting a result only moves the map — tick "Create op area" in the dialog if you want it to build the operational area and run the full pre-flight instead.
- Coordinates are still resolved entirely on-device: typing a coordinate makes no network request and works offline exactly as before. Searches are cached for 30 days, so a place you looked up at base can be found again in the field with no signal (flagged as cached, with its age).
- Search results always show the full matched name, and if you type a street number that could not be matched exactly the app says so rather than silently dropping a pin on the nearest road. Place search is powered by OpenStreetMap / Nominatim.

## v2026.07.29-a — 2026-07-29

- Vegetation Height and Sun Shadow now switch on and off from the Map Layers panel (under Analysis) like every other overlay — their Terrain-tab checkboxes are gone. Both rows are always listed, so an overlay you turned off can be turned back on from the same place. The Terrain tab keeps the opacity sliders, Refresh-for-view and the canopy EDIT link, and the two opacity sliders for each overlay now stay in step.
- Map Layers categories collapse: tap a heading (FACILITIES, TRAFFIC, WIRE HAZARDS, …) to fold that category away. Collapsed sections are remembered between sessions — useful on a phone now that the panel runs to 22 categories.
- New PLANS button in the header: a pre-mission declutter that switches off and collapses Radar, Traffic, Operations and Smoke. It stays on until you press it again, so a background data refresh will not quietly put the radar back — but re-checking any layer by hand still sticks.
- Placing a viewshed observer now draws a dashed VLOS range ring that follows the cursor, so you can see how far the range actually reaches before committing to a spot. Every placed observer keeps a ring at its own stored VLOS range (visible on touch devices too), and the rings hide with the Observers layer.
- Fixed: clearing the operational area left the sun shadow overlay stranded on the map, where scrubbing the time bar no longer updated it.

## v2026.07.23-b — 2026-07-23

- Two new California wire-hazard layers from authoritative utility GIS: PG&E Distribution Circuits (yellow) — real primary-distribution feeder routing from PG&E's GRIP/ICA public portal, the rural pole lines OpenStreetMap rarely has — and CA Transmission (CEC, red) — the California Energy Commission's transmission layer (voltage, owner, overhead/underground), far fresher than the retired federal HIFLD data. Both load automatically for op areas in their coverage; outside it (Tahoe basin, Roseville, out of state) nothing changes and the existing OSM wire layers remain the source everywhere.
- Limits, stated in every popup: PG&E feeders carry no overhead-vs-underground flag and never include service drops to individual buildings, so treat every mapped line as an overhead hazard — and never treat the absence of lines as the absence of wires. Utility circuits cache for offline reuse (30 days) and count toward the wire totals in the briefing and mission log.

## v2026.07.23-a — 2026-07-23

- The app now opens offline: the service worker previously refused to answer page-load (navigation) requests, so launching the installed PWA without connectivity failed with "not connected to the internet" even though everything was cached. Navigations are now served cache-first with an offline fallback to the cached app shell.
- Install is more resilient: a single failed CDN download no longer aborts the entire first-visit precache (which previously left NOTHING cached), and the app fonts are now precached for offline use.
- Enter Coordinates has a new map-waypoint (pin) icon; its old crosshair icon now lives on a new toolbar button that centers the map on the device's current GPS location.

## v2026.07.20-f — 2026-07-20

- Land Ownership works again: BLM's upgraded server began rejecting the app's surface-management query outright (every fetch errored with "no data"). The query now requests server-side generalized polygons (~110 m simplification — the advisory public/private percentage and map shading are unaffected), which the server accepts.
- The Parcels layer is now real parcel DATA, not just boundary lines: the ReGrid tile overlay is replaced by a live vector layer that taps El Dorado County GIS where available (APN, situs address, acreage, land use, year built, jurisdiction, fire district) and falls back to the CA statewide assessor layer (LightBox via DWR — APN + address only, quarterly) everywhere else in California. Tap any parcel for its details in the aggregated popup.
- Parcels are planning intelligence, NOT survey data: a one-time disclaimer on first enable, a permanent "not survey accurate" line in every parcel popup, and a persistent provenance chip over the map showing which source is live, cache age when offline, and truncation when a view is too big. If parcel data cannot be loaded at all the chip says so explicitly — never interpret an empty parcel layer as public land.
- Parcels load for the current view at zoom 15+ (the chip says "zoom in" below that), refetch as you pan, cache to IndexedDB for 90 days for offline reuse, and stay out of KML/GeoJSON exports. Neither source publishes owner names. Owner notification workflows, offline area staging, and more Tier-1 counties are future work.

## v2026.07.20-e — 2026-07-20

- Viewsheds now export as vector polygons inside the KML/GeoJSON file itself (new "Viewshed Polygons" folder, on by default in the export dialog) — real geometry CalTopo and Google Earth treat like any drawn shape, alongside the existing GeoTIFF/KMZ rasters. Each computed observer contributes simplified low-poly outlines of its visible regions (holes included); tiny fragments and holes are dropped and parts are capped, so the raster export remains the authoritative representation.

## v2026.07.20-d — 2026-07-20

- Observer popups now carry two visual-observation advisories: today's sun-glare windows (with a bearing range, e.g. "06:10–08:40 brg 050°–115°" — looking that way then means tracking the drone in/near the sun's glare), and terrain-backdrop sectors (compass directions where the drone would appear below the terrain/canopy skyline instead of against open sky). The glare sun-elevation cutoff is derived from each observer's AGL + VLOS (the band the drone actually occupies over ~90% of the flight area, plus a 15° glare cone) instead of a fixed angle; near-overhead passes can glare any time the sun is up, and the popup says so.
- Glare windows are terrain-aware: a bare-earth horizon profile out to ~10 km around each observer masks times when a ridge actually hides the sun (a mountain on the sunrise bearing delays the morning window until the sun clears it). When terrain shields the low sun entirely — a deep canyon or cirque — the popup says so explicitly instead of staying silent. Trees are not in the horizon, so glare can be over-reported near cover — never silently under-reported.
- Terrain-backdrop sectors count only drone positions the observer can actually SEE (hidden positions are a coverage problem, not a backdrop problem), and the skyline behind them now extends past the VLOS grid using the same ~10 km horizon — a mountainside rising beyond VLOS backdrops the drone correctly.
- Both advisories also ride along in the KML/GeoJSON (CalTopo) observer placemark descriptions, with glare computed for the export day. Backdrop sectors use the same terrain+canopy+buildings surface as the viewshed and are computed per observer — recompute existing observers to add them; backdrop skyline is only assessed out to the VLOS range.
- The briefing (Copy / PDF / Email) gains an OBSERVERS section: each observer's position, AGL/VLOS profile, viewshed coverage, and the sun-glare + terrain-backdrop advisories.

## v2026.07.20-c — 2026-07-20

- The "Enter Coordinates" tool now accepts DD (38.78673, -120.61770), DDM (38°47.204', -120°37.062'), DMS (38°47'12", -120°37'04"), and UTM (10S 0706918E 4295806N). Degree/minute/second symbols and UTM E/N letters are optional — "38 47 12, -120 37 04" works too, as do N/S/E/W hemisphere letters.
- The radius is now optional in coordinate entry: with a radius (meters) an operational area is created as before; without one the map simply moves to that coordinate.

## v2026.07.20-b — 2026-07-20

- Viewsheds now treat OSM buildings as sight-line obstacles, using the same footprints and heights as the 3D building prisms (measured heights where OSM has them, estimates otherwise). The result line and observer export note how many buildings were included; if OSM is unreachable the viewshed still computes from terrain + canopy only. Recompute existing observers to pick up buildings. Coverage is only as complete as OSM building data for the area.

## v2026.07.20-a — 2026-07-20

- Multiple observer viewsheds can now be shown at the same time: tapping an observer marker (or the ◉/○ button in the Terrain-tab observer list) toggles that viewshed on/off instead of switching, and every shown viewshed drapes together on the map, in 3D, and behind the opacity slider. Previously only one viewshed could display at a time.
- The observer info popup now opens above the marker pin instead of covering it, so the pin stays visible and tappable for the next toggle.
- Where shown viewsheds overlap, the overlay shades darker green — mid green where 2 observers can see the drone, deep green for 3 or more.
- Fixed: adding several observers in quick succession could silently skip computing the later ones — queued viewshed computes now always run when the current one finishes.

## v2026.07.18-d — 2026-07-18

- Canopy editing (Terrain tab → EDIT next to the vegetation overlay): correct the canopy data where it is wrong — draw a polygon (drag its corners to refine, then DELETE) to remove phantom trees, or paint missing trees in with a brush (S/M/L sizes, painted at the average tree height of the current view). UNDO reverts the last 20 paints/deletes. Edit mode pins the satellite basemap under the canopy so you can trace what is actually on the ground, and works with touch.
- Saved canopy edits persist offline and apply everywhere the canopy is used — the map overlay, NEW viewshed computations (recompute existing observers to pick them up), the 3D vegetation surface, and GeoTIFF/KMZ exports — and survive re-downloads of the source data. "Clear Canopy Edits" in Config → Cache Status restores the original data.

## v2026.07.18-c — 2026-07-18

- Observer perspective view (3D): tap an observer dot in the 3D view to stand at that observer — the camera drops to the observer's position at eye height (ground + 5.5 ft, the same eye the viewshed uses) so you can preview exactly what a visual observer would see. Drag or scroll to look around in any direction from the fixed position; terrain, canopy, and buildings render right up close (the render clip plane is pulled to arm's length while in this view). Tap the ground (or the EXIT VIEW button) to return to the normal 3D view; tap a different observer dot to jump to that perspective. Entering also switches the draped viewshed overlay to that observer.
- 2D map: tapping an observer marker now switches the displayed viewshed to that observer instantly (previously only the Terrain-tab list could switch).

## v2026.07.18-b — 2026-07-18

- New Sun Shadow overlay (Terrain tab): shows which terrain is in shade vs. direct sun at the selected hour. Shadows are cast from real 3DEP terrain using the computed sun position, and scrubbing the forecast time bar re-casts them instantly, so you can preview how shade moves across the search area through the day. Toggleable with its own opacity slider (layer list → Analysis → "Sun Shadow"), works in both the 2D map and the 3D view, and shows the % of the view in shade. Shadow edges render as a soft graded penumbra (marginal cells fade instead of flickering), so low-sun shade over rough terrain looks natural rather than speckled. After sunset the whole area reads as shaded (night). Bare-earth terrain only — tree and building shade are not modeled.

## v2026.07.18-a — 2026-07-18

- 3D buildings: OSM building footprints for the operational area now render in 3D as extruded, sun-shaded buildings (fetched automatically on first 3D entry; heights from OSM tags where mapped, estimated otherwise — treat as approximate). In 2D they appear as a shaded footprint layer under Facilities. A new Config option ("Buildings in 3D view") can force flat draped footprints instead of 3D — chosen automatically on phones/tablets.
- 3D vegetation surface: the canopy overlay now renders in 3D as a solid green canopy-height surface hugging the terrain at treetop height (full resolution on desktop), replacing the flat draped image. First build shows a progress bar with a Cancel button; the built surface is cached, so toggling the layer or switching 2D/3D is instant afterwards.
- Sun & moon lighting in 3D: terrain, buildings, and the canopy surface are shaded by the real sun position (or the moon at night, dimmed by phase — flat ambient when neither is up). Scrubbing the time bar swings the lighting across the day instantly.
- Fixed 3D rendering stability: buildings no longer shimmer or change appearance when rotating the camera (vertex precision fix), and the canopy surface no longer flickers against the ground (near-ground scrub below 2 m is culled and the surface floats slightly above terrain).
- Tower heights: OSM height tags with unit suffixes (e.g. "150 ft") are now parsed correctly instead of being misread as meters, and towers with no height in OSM say "Height not in OSM" in their popup instead of omitting the line.
- Vegetation overlay toggle no longer re-downloads canopy data when re-enabled for the same area.

## v2026.07.17-j — 2026-07-17

- Fixed: the "Update Available" modal could loop — clicking "Reload & Update" reloaded back into the old version (typically within ~10 minutes of a release, when the browser's HTTP cache still held the old files). Applying an update now refreshes the offline app cache directly from the network before reloading, instead of dropping it and re-reading the stale HTTP cache.

## v2026.07.17-i — 2026-07-17

- Wording cleanup: the built-in data proxy and the PDF briefing header are now described generically (no team-specific naming).

## v2026.07.17-h — 2026-07-17

- Works out of the box — no proxy setup needed: the app now ships with a built-in default data proxy, so the vegetation overlay, viewshed canopy, live TFRs/NOTAMs, ADS-B proxy route, and USFS/BLM layers work immediately without deploying your own Cloudflare Worker. Entering your own Worker URL in Config still overrides the default (needed for forks hosted on other origins); clearing the field returns to the built-in proxy.
- If the shared proxy briefly rate-limits heavy use, an amber "⚠ PROXY LIMIT" indicator now appears in the header status bar (hover it for details) and clears automatically after about a minute — affected fetches can be retried with REFRESH.

## v2026.07.17-g — 2026-07-17

- 3D view phase 3 — vertical hazards and live traffic: FAA obstacles, towers, and dams with known heights now rise from the terrain as bold vertical height lines at their true AGL height (colored by the same hazard scale as their 2D markers). Live ADS-B aircraft appear in 3D at their actual altitude above the terrain — each plane is an X marker at its AGL altitude with a thin drop line to the ground so you can judge its height and position at a glance — updating with every 5-second traffic poll, with a clickable ground dot for the full aircraft popup. The weather radar layer now also drapes in 3D (current frame, follows the frame stepper).

## v2026.07.17-f — 2026-07-17

- Fixed: viewshed and canopy overlays rendered wrong in the 3D view — large chunks were sliced off along straight tile-boundary lines (the 2D view was always correct). Cause was a terrain-draping bug in the 3D engine version the app was loading; upgrading the engine (MapLibre GL 4.7.1 → 5.24.0) fixes it. Overlays now drape completely and match the 2D view exactly.

## v2026.07.17-e — 2026-07-17

- 3D view phase 2 — data overlays now appear in 3D: TFRs, NOTAMs, airspace, LAANC, obstacles, wires, power lines, towers, airports, NWS alerts, fire perimeters, trails, water, hospitals/LZs, land status, observers, and the drawn ops area all drape onto the 3D terrain with their 2D colors. Clicking features in 3D opens the same paginated multi-feature popup as the 2D map. Icon markers (airports, towers, etc.) render as colored dots in 3D for now; live aircraft and radar remain 2D-only until phase 3.
- Update reliability fix: installing an app update could silently keep stale copies of the app files if the browser's HTTP cache still held them (the update banner would show the new version but old code kept running). The service worker now bypasses the HTTP cache when downloading an update, so "Reload & Update" always installs the code it says it does.

## v2026.07.17-d — 2026-07-17

- New 3D terrain view: the "⛰ 3D" button (under the theme toggle) switches the map to a tilt-and-rotate 3D view with real terrain relief. Whatever imagery the 2D map is showing — satellite, topo, FAA sectional, hillshade, parcels, streets, and the canopy/viewshed overlays — drapes over the terrain, and the camera position carries over when switching between 2D and 3D. Data overlays (TFRs, wires, airports, etc.) and the drawing tools remain 2D for now; starting a draw or viewshed pick automatically returns to 2D. The 3D engine loads on first use and needs an internet connection.

## v2026.07.17-c — 2026-07-17

- New "Update Available" modal: when the app discovers a newly deployed version (on load, when returning to the app, or via Config → Check for Updates), a modal now pops up showing exactly what changed in the update, with a "Reload & Update" button and a "Later" option. Dismissing it keeps the small update banner at the top as a reminder, so updates are never missed but never forced.

## v2026.07.17-b — 2026-07-17

- Streets/Labels overlay: road lines now stay visible when zoomed in close. The Esri street tiles stop drawing road geometry past zoom 15 (labels only), so the app now upscales the zoom-15 tiles at closer zooms — lines and names get slightly softer the further you zoom, but the road vector no longer disappears.

## v2026.07.17 — 2026-07-17

- New "Streets / Labels" map overlay: transparent street lines with road names plus town/place labels (Esri hybrid reference tiles), designed to drape over the Satellite base layer — but it works over any base. Toggle it in the layer list right under the base layers; it can also be pre-downloaded for offline use in Config → Offline Tiles.
- New "Named Trails (OSM)" layer: named hiking trails, footpaths, 4WD tracks, bridleways and cycleways from OpenStreetMap for the drawn operational area, shown as pink dashed lines. Tap a trail for its name, type, surface and difficulty (SAC scale). Unlike the NFS/MVUM layers this covers all land ownership, is cached for offline use, and IS included in the CalTopo/KML export (as a "Named Trail (OSM)" folder).
- A "Named Trails (OSM)" section on the Terrain tab shows the trail count with the standard freshness row and UPDATE button.

## v2026.07.13-g — 2026-07-13

- Vegetation Height and Viewshed overlays no longer reappear after zooming when their Map Layers checkbox is off: unchecking them in the layer control now clears the internal “overlay wanted” flag that the zoom handler (which re-attaches overlays after the mobile display-size cap) was still honoring. Re-checking them also goes through that size cap, so the mobile memory protection still applies.

## v2026.07.13-f — 2026-07-13

- Lightning layer fixed and renamed: the Weather Imagery lightning layer now requests the correct NOAA nowCOAST GeoServer layer (lightning_detection:ldn_lightning_strike_density) — the previous endpoint returned errors, so the layer always rendered blank. Renamed from “Lightning (GOES GLM)” to “Lightning strike density (NOAA)”: the nowCOAST product is 15-minute strike density from ground-based lightning detection networks, not GOES GLM satellite data.
- GOES GeoColor cloud layer fixed: the WMS request no longer computes a “now minus 30 minutes” TIME value — GIBS ingest lag regularly exceeds that buffer (2+ hours observed), which made every tile come back blank. TIME is now omitted so GIBS always serves its latest available frame.
- NWS alert details: alert cards now show the full hazard description (wind gusts, hail size, flooding, etc.) and safety instructions instead of only the one-line headline, and map polygon popups include the description too — a Special Weather Statement now tells you what the weather actually is.
- GOES Clouds layer now shows its frame time and age (e.g. “frame 22:40Z (2h 05m old)”) in the Map Layers control, refreshed each time the layer is enabled, so users know how current the satellite imagery actually is.
- Aviation weather source switched to NWS api.weather.gov station observations: aviationweather.gov’s API does not allow cross-origin browser requests, so the METAR fetch always failed with a NetworkError and the Flight Category / cloud-ceiling readout never populated. The app now resolves the nearest reporting stations via api.weather.gov (CORS-enabled, includes the raw METAR) and skips automated stations that report no ceiling or visibility.
- SNODAS snow-depth layer fixed: the WMS request asked for sublayer 3 (a boundary outline) instead of sublayer 5 (the snow-depth image), and used EPSG:3857 coordinates the NOHRSC ArcGIS server does not support — both meant the layer never showed snow. Now requests sublayer 5 in EPSG:4326.
- Fire danger nationwide: outside California the fire-danger card now pulls NFDRS from the nearest RAWS station via the USDA FEMS API (current ERC/BI and fuel moistures, with percentile colors computed against that station’s own climatological thresholds). Previously the danger indices only populated inside California (CA_NFDRS); active-fire perimeters were already nationwide.

## v2026.07.03-b — 2026-07-03

- New GOES-East GeoColor cloud layer (Map Layers → Weather Imagery): near-real-time geostationary satellite imagery (true-color by day, IR at night) via NASA GIBS — see cloud decks and storm systems approaching your area, complementing the precipitation radar.
- New GOES GLM lightning layer (Map Layers → Weather Imagery): near-real-time lightning strike density from NOAA nowCOAST for at-a-glance thunderstorm situational awareness. Both new imagery layers are off by default.

## v2026.07.03-a — 2026-07-03

- New Flight Category & cloud ceiling: the Weather tab now shows the observed ceiling and VFR/MVFR/IFR/LIFR flight category from the nearest reporting station (FAA aviationweather.gov METAR), and a Part 107 §107.51(c) cloud-clearance gate flags CAUTION/NO-GO when the ceiling can't keep you 500 ft below clouds or visibility is below the 3 sm minimum. The required cloud clearance is an editable threshold (Config → Weather).
- New Freezing Level readout (Open-Meteo 0 °C isotherm): flags a CAUTION for icing aloft when the freezing level sits within your flight envelope (launch elevation up to launch + max AGL).
- New NOAA HMS wildfire-smoke layer: toggle current-day satellite smoke plumes (Light / Medium / Heavy) under Map Layers → Smoke. A Medium/Heavy plume over your area raises a reduced-visibility/VLOS CAUTION.
- New optional Winter Ops layer group: avalanche danger zones (avalanche.org, danger 1–5 with active-warning flags) and NOHRSC SNODAS snow-depth. A Considerable-or-higher danger level or warning over the launch point raises a ground-team-hazard CAUTION. Both layers are off by default.

## v2026.06.20-j — 2026-06-20

- The 24-hour timeline now drives the entire data panel, not just the sun & wind arrows: drag it and the weather, wind-by-altitude profile, ops/battery estimates, GNSS outlook and the overall GO/CAUTION/NO-GO all update to the selected forecast hour, so you can scrub to find the best launch window. A "FORECAST +Xh" banner makes clear when you are viewing a future hour, and notes that airspace, TFRs, fire and live traffic remain current-time.
- Weather radar now uses the traditional NWS color scale (green → yellow → orange → red → magenta, with blue for snow) instead of the previous blue-heavy palette, so heavy rain no longer shows as blue.
- CalTopo export now includes the LAANC ceiling grid (even when it is hidden on the map) and disclaimer-flagged emergency-LZ terrain estimates.
- CalTopo export no longer includes layers CalTopo already provides natively and that would be stale by the time the file is imported: ADS-B aircraft, MVUM roads & trails, USFS trails, cell coverage & towers, land ownership, dams and parcels. These layers still appear and remain clickable on the map.

## v2026.06.20-i — 2026-06-20

- Aircraft profiles are now built in: pick your drone (DJI Matrice 300/350 RTK, 30T, 4T, 4TD, Mavic 3T, Skydio X10, Neo, Avata/Avata 2, Mini 3/4/5 Pro and more) in Config → Aircraft & SOP Profile and every threshold — max wind, flight time, service ceiling, and operating-temperature limits — is set from that airframe's published specs. Wind NO-GO uses the rated max wind resistance with a CAUTION at ~65% of it.
- The old separate "Aircraft Profile" section is merged into the profile picker, so loading a profile sets the aircraft AND all risk thresholds at once. Editing any value recalculates the GO/CAUTION/NO-GO assessment live; "Save Profile" stores your own custom set.
- Many more Part 107 / safety thresholds are now editable: gust margin, hot & cold temperature limits, density altitude (caution & NO-GO), the Part 107 400 ft AGL ceiling, service-ceiling proximity, Kp geomagnetic index, air-quality (AQI) caution & NO-GO, and active-fire caution/NO-GO distances.
- New automatic flags: out-of-spec heat or cold for the selected aircraft, high density altitude, launching near/above the aircraft's service ceiling, elevated Kp (GNSS degradation), and hazardous air quality / wildfire smoke.

## v2026.06.20-h — 2026-06-20

- Added privacy-first anonymous usage analytics (Cloudflare Web Analytics) so the team can gauge how often the tool is used. It is cookieless and country-level only: nothing from your map (GPS, drawn operational area, observer/viewshed coordinates) is ever sent, no precise location or IP is stored, and analytics never run offline or in the single-file field build. Browser Do-Not-Track / Global Privacy Control is honored, and you can opt out anytime in Config → Privacy.

## v2026.06.20-g — 2026-06-20

- Each new data source (Ground Access, Land Ownership, Water, Hospitals & LZs) now has its own section in the Terrain tab showing when it was last updated and an UPDATE button to refresh just that source — matching the other data items.

## v2026.06.20-f — 2026-06-20

- New map overlays for mission planning: forest roads, trails & Motor Vehicle Use Map (MVUM) routes, BLM routes, public-land ownership, water (streams & lakes), hospitals & helicopter landing zones, terrain hillshade, parcel boundaries, and per-carrier cell coverage.
- New CAUTION when part of your operating area is on private / non-public land (verify landowner permission) — based on the BLM Surface Management Agency layer.
- Per-carrier (AT&T / T-Mobile / Verizon) FCC LTE/5G cell coverage now drives the cell-service readout and a "no coverage" caution. Requires a one-time data build (see tools/cell-coverage) and ships with no data by default.
- Added "Cache Data for Current View" to pre-download all data layers (plus optional terrain DEM & vegetation) for offline use; cache status now shows storage used vs. quota, and Hillshade/Parcels were added to the map-tile download.
- Removed the unused "Optional API keys" field from Config (live NOTAMs/TFRs use the data proxy).
- Forest-service & BLM layers load through the data proxy — redeploy your Cloudflare Worker (tools/canopy-proxy) to enable them.

## v2026.06.20-e — 2026-06-20

- Added a "setup guide" link in Config → Data Sources → Data proxy URL that opens step-by-step instructions and code on GitHub for deploying your own free Cloudflare Worker data proxy.

## v2026.06.20-d — 2026-06-20

- Added an in-app changelog: a "What's New" dialog now appears the first time you open the app after an update, with a link to the full changelog on GitHub.
- Fixed "Check for Updates" so it accurately detects a newer version and prompts you to reload, instead of always reporting "up to date".

## v2026.06.20-c — 2026-06-20

- Moved the diagnostics report from an automatic popup to a "View Diagnostics Report" button in Config → App Version.

## v2026.06.20-b — 2026-06-20

- Removed the Flight Plan Suggestion and Other Aircraft sections from the Ops tab.
- Removed the Training Mode and Audit Trail sections from the Config tab.
