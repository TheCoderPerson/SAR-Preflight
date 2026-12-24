// ============================================================
// SAR Preflight — Pure Computation Functions
// Zero DOM / Leaflet / fetch dependencies — fully testable
// ============================================================

// --- Wire Hazard Categories ---
// `src` partitions the categories between the two wire fetches: fetchWireHazards
// (OSM Overpass) and fetchUtilityWires (CA utility GIS). Each fetch clears and
// repopulates ONLY its own categories so the two can run/refresh independently.
const WIRE_CATEGORIES = {
  power_line:       { label: 'Power Transmission',  color: '#FF0000', weight: 3, src: 'osm' },
  power_minor_line: { label: 'Power Distribution',  color: '#FF8000', weight: 2, src: 'osm' },
  power_cable:      { label: 'Power Cables',        color: '#AA0000', weight: 2, src: 'osm' },
  telecom_line:     { label: 'Telecom Lines',       color: '#0088FF', weight: 2, src: 'osm' },
  aerialway:        { label: 'Aerialways',           color: '#AA00AA', weight: 3, src: 'osm' },
  utility_transmission: { label: 'CA Transmission (CEC)',      color: '#FF4444', weight: 3, src: 'utility' },
};

// --- Changelog (single source of truth) ---
// Newest first. The app renders the latest entry in a "What's New" dialog after an
// update, and build.js regenerates CHANGELOG.md from this list for the GitHub page.
// Keep CHANGELOG_ENTRIES[0].version in sync with SAR_VERSION in version.js.
const CHANGELOG_URL = 'https://github.com/TheCoderPerson/SAR-Preflight/blob/master/CHANGELOG.md';
const CHANGELOG_ENTRIES = [
  {
    version: '2026.12.24-a',
    date: '2026-12-24',
    changes: [
      'Status strip: with an area drawn, the overall mission status (red / amber / green), the first limits and advisories, and a countdown of the data sources still loading stay on screen when the data panel is closed. The countdown ends in "all sources loaded", or says how many failed or came from saved data. Tap the strip to open or close the panel. On phones it is always shown; on wide screens it appears while the panel is closed.',
      'The assessment now follows the time bar. At a later hour the status, the limits and the advisories are judged for that hour: wind, precipitation (with its type), visibility, icing, Kp, solar flares and air quality from their forecasts, and NWS alerts, TFRs and NOTAMs by their published times. Fire, smoke, avalanche and any reading held only for the present are marked "(as of now)". Live aircraft are left out, and an observed low ceiling is listed as "Observed now" with a reminder to check the TAF, because cloud ceiling is not forecast here.',
      'A forecast hour cannot be mistaken for now: the strip, time bar, assessment, radar and every forecast section show a blue FORECAST label with the offset and the clock time, and a BACK TO NOW button is always in reach. Briefings, PDF, print and the mission log state the hour too.',
      'Forecast radar: move the time bar ahead and the map shows that hour from NOAA\'s HRRR model in place of the current radar (lower 48 states, up to about 16 hours ahead). It is a model forecast, not an observation. Past the end of the model run, or outside its area, no radar is shown and the panel says why.',
      'Solar flares: new section in the GNSS tab with NOAA\'s current radio blackout and radiation storm levels and the daily chance of flares. A blackout in progress, or a notable chance on a daylight forecast hour, adds an advisory.',
      'Phone data panel: everything now scrolls as one page, so a long limits list can no longer hide its own collapse button or block the sections below it. The tab row stays on screen, and the collapse button is larger and sits beside the status.',
      'Time bar: step buttons move one hour at a time, and the track is easier to drag on a phone. The map zoom buttons no longer cover it, or the open data panel.',
    ],
  },
  {
    version: '2026.12.04-a',
    date: '2026-12-04',
    changes: [
      'Viewshed max altitude setting (Terrain tab): each computed observer viewshed now lists the drone controller max-altitude setting (relative to takeoff) needed to maintain that point\'s Drone AGL height over the highest visible bare-earth terrain in the viewshed — computed as ceil((highest visible terrain − takeoff elevation) + Drone AGL), with both VLOS and cumulative VLOS+BVLOS values when BVLOS is enabled. Shown compactly in the observer list (with takeoff/peak breakdown on hover) and in full across the viewshed summary line, observer map popup, briefings (Copy / PDF / Email), and KML/GeoJSON exports, along with a reminder that the legal ceiling remains AGL above local terrain.',
    ],
  },
  {
    version: '2026.12.03-a',
    date: '2026-12-03',
    changes: [
      'Viewshed BVLOS mode (Terrain tab): check the new BVLOS option to enter a BVLOS max distance (ft). Placing an observer shows both the green VLOS ring and an orange BVLOS ring, and computes line-of-sight out to the BVLOS distance using the same Drone AGL height — rendering VLOS in green and the BVLOS portion beyond VLOS in orange across 2D, 3D, GeoTIFF/KMZ, and split KML/GeoJSON polygon exports.',
    ],
  },
  {
    version: '2026.11.29-a',
    date: '2026-11-29',
    changes: [
      'Offline US OpenStreetMap Data Packs (Config → Offline & Map Tiles): download one-time regional OSM packs for all 50 US states and DC (rebuilt weekly from Geofabrik extracts), check for updates, or import a local .json.gz pack for air-gapped field use. When installed pack(s) cover your operational area, airports, hospitals/LZs, wire hazards/towers, and named trails load immediately on-device with zero Overpass calls and show the pack\'s OSM snapshot date; areas outside installed packs continue using Overpass automatically.',
      'Ten new toggleable OSM map layers (available when an offline OSM pack covers the area), each with click-inspection popups and KML/CalTopo GeoJSON export: Utility Poles (default off) and Substations & Plants under Wire Hazards; Airstrips / Paragliding / RC sites, Fire / Police / SAR Stations, and Part 107 Sensitive Sites (boundary polygons for schools, prisons, stadiums, and military areas) under Facilities; Unnamed Forest Tracks & Trails (default off), Road Gates / Fords / Passes, Trailheads / Campgrounds / Parking (default off), and Railways under Ground Access; plus a new Landmarks & Peaks section showing named peaks with elevations, saddles, cliffs, waterfalls, caves, and mine shafts.',
      'Removed the PG&E GRIP/ICA primary-distribution circuit layer (and its test fixture) to avoid conflicts with PG&E\'s GRIP click-through terms; CA Transmission (CEC) and OpenStreetMap wire layers remain active.',
    ],
  },
  {
    version: '2026.11.21-a',
    date: '2026-11-21',
    changes: [
      'Observed ceiling/visibility (METAR) no longer fails with "No nearby station reported a usable ceiling/visibility observation" in mountain areas. The weather service lists fire-weather stations first, and they never report sky or visibility, so the app asked only those and never reached the airport a few miles further down the list. It now asks the 4 nearest stations, then the nearest airports (up to 4) until it has both readings.',
      'Ceiling and visibility each come from the closest station that reports them, and each shows that station and its distance, for example "Unlimited (KAUN, 12 nm)". A new Observed Visibility cell sits next to Flight Category, and the banner advisories name the station(s) and distance too.',
      'When the METAR check still finds nothing, the error lists each station with its distance and why it was skipped (for example "BENC1 (3.1 nm): no sky condition or visibility reported"), instead of one generic message.',
    ],
  },
  {
    version: '2026.11.20-f',
    date: '2026-11-20',
    changes: [
      'The disclaimer comes back 30 minutes after it was last accepted: when you return to the app (switching back from another app on a phone, or to the tab or window on a desktop), or within a minute on a page left open. It needs the acknowledgment box ticked again. Accepting in another tab of the app counts.',
      'The advisories now start with "Demonstration only — not for flight-safety decisions — use authorized sources". It is not counted as an advisory, and tapping it opens the full disclaimer. When the advisories are collapsed, the same line stays in the footer.',
      'The app is now called UAS Preflight Demo: header, browser tab, installed-app name, briefings, KML exports and notifications. The web address is unchanged, and an app already on your home screen may keep its old name until you reinstall it.',
    ],
  },
  {
    version: '2026.11.20-e',
    date: '2026-11-20',
    changes: [
      'The panel under the advisories is now DATA SOURCES: every source the app queries, with its status at all times. Green OK with how long ago it answered, cyan UPDATING… while a request is out, amber CACHED with the age of the copy shown, red ERROR with RETRY. Collapse it with [hide list]; the choice is remembered.',
      'Errors are explained in plain words: "HTTP 503" now reads "Service unavailable", "HTTP 429" reads "Rate limited", and a request with no answer reads "Timed out". Every server code in the detail line is annotated the same way.',
      'The first advisories in the banner are now "Data source errors: …" (each failed source with a short cause) and "Data sources updating: …", so a glance shows which checks have not spoken for this area. Background ADS-B and radar refreshes do not flash as updating, and the response-time estimate never feeds the banner.',
      'Sources that failed without being listed before (water, trails, hospitals, ground access, land ownership, Kp, the response estimate) now show as errors with RETRY. METAR, smoke and avalanche checks now show while they are running.',
      'The disclaimer now appears every time the app is opened, and Accept & Continue stays disabled until you check the box confirming you have read, understood and accepted it. The wording now says plainly that the app is a demonstration, not for flight-safety decisions, and that actual flights must use authorized sources. Briefings and the footer say the same.',
    ],
  },
  {
    version: '2026.11.20-d',
    date: '2026-11-20',
    changes: [
      'Observed ceiling: fog, snow or smoke reported as an obscured sky (vertical visibility) is now a ceiling and can trip the cloud-clearance limit. It used to read "Unlimited / VFR". A station that does not report sky condition or visibility now reads "Not reported" / "UNKNOWN (incomplete obs)" with an advisory, never "Unlimited" or VFR, and an invalid future-dated report can no longer replace a valid one.',
      'Moon phase and illumination were about 13 days off (a new moon showed as nearly full). Density altitude read 600 to 1,800 ft low at mountain elevations. Both are now correct.',
      'Avalanche zones no longer raise a false "Avalanche warning in effect" in the banner and popups: the forecast service marks every zone with an empty warning field, which the app read as a warning.',
      'KML and CalTopo exports now contain the GeoJSON-based layers (class airspace, SUA, TFR areas, LAANC, fire perimeters, NWS alerts, wilderness, USFS/BLM roads, water, smoke, avalanche). They exported 0 features even though the export list showed counts.',
      'More honest data labels: an offline copy of wildfire perimeters is shown dated and amber, a fire list too long to load is marked INCOMPLETE, a capped NOTAM search or a malformed TFR answer is a failed check, going offline mid-check is reported as a failure, cached airspace reads "(cached)", and a failed LAANC or airport lookup reads UNKNOWN. None of these show as "none" or LIVE any more.',
      'Refreshing the same area no longer blanks good values to UNKNOWN when one source fails: they stay, marked "(stale: Verify)". Cached TFRs/NOTAMs can no longer land on another area, and airspace cells no longer flash green "Class G" while loading.',
      'Class E surface areas now say LAANC authorization is required. NSFR restrictions are named by facility, "DATA STALE" counts as an advisory, and an area inside a TFR that touches its border is now detected as overlapping it.',
      'Land ownership now counts private inholdings inside public land; no ownership data reads "verify ownership" instead of "No private land detected". Bird-risk water reads Unknown when the data is missing.',
      'ADS-B: a refusing provider no longer shows "0 aircraft · LIVE", the lists say waiting / UNKNOWN instead of an all-clear, a hung provider no longer stalls updates, and PLANS mode keeps traffic hidden.',
      'Viewshed: a drone flying inside taller trees or a building is no longer shown as visible, exported polygons no longer form figure-8 rings, and "Clear all observers" no longer erases other areas\' saved viewsheds or comes back on zoom.',
      'PDF and email briefings: the map now includes vector overlays, canopy/viewshed/shadow rasters and markers, works in 3D, is captured fresh each time (never the previous area\'s map), and multi-page PDFs no longer repeat content at page breaks.',
      'Offline: basemap, topo, sectional, hillshade and street tiles are now cached as you browse, pre-downloaded topo tiles match what the map asks for, and the download includes the current sectional edition and the light basemap.',
      'Re-importing an FAA chart no longer leaves it blank, and imported charts are placed more accurately. Threshold notifications now fire once on entering limits. The default 10-minute auto-refresh now runs on first launch, and the ADS-B on/off setting survives a reload.',
      'Response Time Estimate: an aborted or failed refresh no longer erases chain controls and closures from the estimate on screen, a destination whose route failed reads UNKNOWN, condition checks give up after 25 s instead of hanging, active chain controls are never shown green, and missing elevation samples no longer add phantom climb.',
      'Sun shadow no longer darkens sunlit ridge crests, the map wind arrow points downwind like the KML export, opacity sliders can be set to 0 %, the 3D view no longer leaks GPU memory on every refresh, and text from outside feeds is escaped everywhere it is displayed.',
    ],
  },
  {
    version: '2026.11.20-c',
    date: '2026-11-20',
    changes: [
      'The red DATA SOURCE ERRORS list under the banner now updates as each source answers. It used to wait until every check for the area had finished, so a failed weather check could show UNKNOWN on the Weather tab for minutes before the list named it, while the slowest source (often an overloaded OpenStreetMap server) was still trying. An opened [details] list now stays open while the list updates.',
      'Fields now read UPDATING… while their source is still being checked, including while it works through backup servers or a second source, and switch to UNKNOWN: NEEDS UPDATE only once the last one has failed. A newly drawn area used to show "--", and UPDATE or RETRY left the red UNKNOWN on screen until the answer came back. Fields that already show this area\'s values keep them while a refresh runs.',
      'Wire hazards and the nearest airport no longer read "None mapped" or "None found" while their OpenStreetMap lookup is still running, or after it failed. Those fields were redrawn whenever another source answered first (the utility circuits, FAA airspace) and showed "none" before their own lookup had replied.',
    ],
  },
  {
    version: '2026.11.20-b',
    date: '2026-11-20',
    changes: [
      'Weather radar in the US now comes from the National Weather Service: NOAA\'s MRMS radar mosaic, the data behind radar.weather.gov. A new image arrives about every 2 minutes (RainViewer: every 10), and rain vs. snow now comes from NOAA\'s own precipitation-type analysis. The animation still steps through the last 2 hours, 10 minutes apart, and the radar checks for a newer image every 5 minutes while you are on the latest frame.',
      'RainViewer remains the radar outside NWS coverage (the lower 48, Alaska, Hawaii, Puerto Rico/Caribbean and Guam) and takes over automatically when NWS radar can\'t be reached, is more than 30 minutes old, or its images stop loading. A tag next to the radar time says which source is showing. It turns amber when RainViewer is standing in for NWS, and its tooltip says why.',
      'New Config → Weather radar source setting: Auto (the default) or RainViewer only. The "RainViewer Universal Blue" colors option is now "As served by the radar source", which shows NWS\'s or RainViewer\'s own colors.',
    ],
  },
  {
    version: '2026.11.20-a',
    date: '2026-11-20',
    changes: [
      'Weather radar now shows light rain in green and snow in blue, so the rain/snow line stands out. Since January 2026 RainViewer has served its radar in a single color scheme ("Universal Blue") that draws light rain and snow in near-identical blues. The traditional color scale set up in June never took effect, because RainViewer ignored the request. The app now repaints each radar tile on your device: rain green → yellow → orange → red → magenta, snow light → dark blue. This works in both the 2D and 3D views.',
      'New Config → Weather radar colors setting: Classic (green rain, blue snow, the default) or RainViewer Universal Blue as served.',
      'A small RAIN / SNOW color key now sits under the radar playback buttons. The rain/snow split is RainViewer\'s estimate and can be off near the snow line; sleet and freezing rain are not shown separately.',
    ],
  },
  {
    version: '2026.11.19-a',
    date: '2026-11-19',
    changes: [
      'A newly drawn area now starts completely clean. Everything fetched for the previous area is dropped as soon as a different area is drawn: weather alerts, FAA airspace, airports, obstacles, protected areas, wildfire data, smoke, avalanche danger, land ownership, wire hazards, the observed ceiling, live TFRs and NOTAMs, and live traffic. Before, each of these stayed until its own check for the new area answered, so a slow check left the previous area\'s warnings in the banner and its layers on the map.',
      'The banner reads LOADING until the weather for the new area has answered, then lists every check that has not answered yet ("Still loading, not yet checked for this area: ..."). It updates as each check arrives instead of waiting for the slowest one.',
      'The weather-alert and wildfire cards say they are checking while that check is on its way. They no longer show "no active alerts" or "no fire perimeters" before the answer.',
      'Weather and terrain requests now give up after 20 and 15 seconds. A stalled connection used to leave "Fetching" on screen for good; it now ends as a failed check, and terrain falls back to its second source.',
      'Resizing an area around the same centre reloads it like a new area, because half the sources are queried by the area\'s bounds.',
      'Live traffic for a new area starts as soon as its terrain elevation arrives.',
    ],
  },
  {
    version: '2026.11.18-c',
    date: '2026-11-18',
    changes: [
      'Weather: forecast visibility and the freezing level were shown about 3.3 times too high. The forecast service answers both in feet and the app read them as metres, so a freezing level of 6,200 ft showed as 20,344 ft and 0.2 mi of visibility showed as 0.6 mi. Both are now correct on the Weather tab, for every hour on the time bar, and in the assessment. Before this fix the freezing-level advisory and the visibility limit could be missed.',
      'A newly drawn area no longer shows the previous area\'s weather or terrain while its own data loads. Every value on the panel used to stay as it was for the previous area until its own answer arrived, under only a small "Fetching" label, so a slow connection could show a foothill temperature and elevation for a mountain area while the banner kept listing the previous area\'s limits. A new area now starts with empty values and a LOADING banner, and the previous area\'s weather and terrain are dropped as soon as the new request starts.',
      'Ops tab and banner: battery and service-ceiling figures update as soon as the terrain elevation arrives. They could read "Elevation missing, assuming 9,000 ft" for minutes after the Terrain tab had the elevation, until the slowest lookup for the area finished.',
      'Mission log: visibility saved from this version on is in metres. Entries saved earlier hold the number in feet.',
      'Response Time Estimate: new Set Start Point button. Tap it, then tap the map, to start the drive from that point instead of this device\'s location or the saved base. It applies to the current area only and does not move the operational area, so weather and terrain stay with the area you drew. Clear Start Point goes back to the device location or the saved base.',
      'Response Time Estimate: starting a draw tool now cancels a staging-point or start-point tap that was still armed. Before, the first click of the new shape also set that point.',
    ],
  },
  {
    version: '2026.11.18-b',
    date: '2026-11-18',
    changes: [
      'Response Time Estimate: where two numbered highways share one road (US 50 and Highway 89 near Meyers), the drive is no longer treated as being on the second highway for its whole length. A chain control on that highway could be listed as "may apply" for a drive that never reaches it.',
    ],
  },
  {
    version: '2026.11.18-a',
    date: '2026-11-18',
    changes: [
      'New Response Time Estimate at the top of the Ops tab: how long it takes to reach each observer, shown as equipment loading + road drive + forest-road drive + chain-control delay + hike-in, with an ETA. It routes from this device\'s location (or a base location saved in Config) to every observer placed for the area, or to the road nearest the area centre when none is placed. Nothing is sent until you press "Estimate Response Time" once: the start point and the destinations go to a public routing service (FOSSGIS Valhalla, built on OpenStreetMap).',
      'Drive times follow the weather along the route at the hour you would reach each part of it: rain cuts speed by 25 %, falling snow caps it at 15 mph everywhere, and snow on the ground caps forest and minor roads at 15 mph. Unpaved roads and tracks are driven at 15 mph; paved Forest Service roads keep their normal speed. A Caltrans chain control on the route adds 45 minutes, a control that only may apply is shown beside the total instead of in it, and a full closure reads "CLOSED — verify" with the time as "if open". Equipment loading adds 30 minutes. Every one of these numbers is a setting in Config → Response Time, with hiking speeds and a drive-time adjustment for calibrating against a drive you know. Scrub the time bar to see the estimate for a later departure.',
      'Where an observer is away from the road, a hike-in leg is added from the road end: along trails, then off trail, plus 30 minutes for every 1,000 ft climbed. "Set Staging Point" lets you choose where the vehicle parks; the drive then goes there and each observer gets a hike leg from it.',
      'The section also lists NWS weather warnings in force along the route, flags forest roads that need high clearance or are closed for the season (USFS Motor Vehicle Use Map), draws the route on the map (Map Layers → Ground Access → Response Route) and is added to the copied briefing. The route can be included in the KML / GeoJSON export with its own checkbox, which is off by default because the line shows your start location.',
      'When a source fails the section says so instead of guessing: "Chain controls UNVERIFIED", "route weather UNKNOWN — drive time not adjusted", warnings "INCOMPLETE", or UNKNOWN when routing itself fails. Chain controls and closures come from Caltrans QuickMap through the data proxy; self-hosted proxies need the updated Worker code (new /caltrans/ route). The estimate assumes free-flowing traffic and does not cover construction or county-road closures, and it never changes the advisories banner.',
    ],
  },
  {
    version: '2026.10.09-c',
    date: '2026-10-09',
    changes: [
      'The advisories banner can now be collapsed with the arrow button at its right. Collapsed, it keeps the count badge and the first item on one line and hides the operational-area details (center, area, type, perimeter, max dimension), leaving much more room for the tabs on a phone. The choice is remembered on this device.',
      'The advisories banner now names the Config aircraft profile its limits come from (for example "Limits from Config profile: DJI Matrice 4T"), says "Default (no aircraft selected)" when none is chosen, and adds "(edited values)" when a threshold field has been changed from that profile. Tap the name to open the profile in Config.',
    ],
  },
  {
    version: '2026.10.09-b',
    date: '2026-10-09',
    changes: [
      'In the 3D view, live aircraft now show the same plane icon as the 2D map, pointed along their direction of travel and kept a readable size at any zoom, and leave a trail at their altitude while Position Trails is on, colored by height above ground. Aircraft that report no heading keep the X marker.',
    ],
  },
  {
    version: '2026.10.09-a',
    date: '2026-10-09',
    changes: [
      'The FAA sectional chart edition check works again. The FAA changed how its chart service writes the edition date, so the check had failed every time: the Config tab wrongly said "cached edition 2026-05-13 (offline)" and the map could keep showing chart tiles from that older edition.',
      'Live ADS-B traffic: the data proxy now asks FlyItalyADSB first (a free keyed service), no longer asks airplanes.live (it now refuses unregistered apps), identifies itself to adsb.lol as that service now requires, pauses a provider that refuses it instead of asking again every few seconds, and gives up on a stalled provider after 8 seconds. An answer without an aircraft list now counts as a failure, never as "no traffic". When every provider fails, the traffic error now names each one and why. Self-hosted proxies need the updated Worker code.',
      'OpenStreetMap lookups (wires, cell towers, hospitals, trails, buildings) now send at most two queries at a time. The main OpenStreetMap server had been refusing the extra requests from a single area load, which pushed them onto slower backup servers and could drop buildings from the viewshed. When every server answers "busy", the app now tries them once more after a short pause. The viewshed\'s building lookup now waits up to 25 seconds instead of 12 (a busy server often needs longer, and without buildings the viewshed overstates visibility) and frees its place when it gives up.',
      'OpenStreetMap answers built on out-of-date map data are no longer shown as live. One backup server was serving map data three months old, so recently mapped power lines, towers or helipads could be missing. The app now asks the other servers for current data, and if none has it, labels the section in amber "OSM data from <date>".',
      'Water, roads and trails, land status, smoke and parcel lookups now give up after 40 seconds and report the source as unavailable (or show the cached copy) instead of staying on "Fetching..." when a government server stalls.',
    ],
  },
  {
    version: '2026.09.22-c',
    date: '2026-09-22',
    changes: [
      'Nearby-fire distance is now measured to the fire perimeter itself (zero when the launch point is inside it). It had been measured to one arbitrary corner of the outline, which could put a launch inside a large fire more than 30 nm away and miss the nearby-fire limit. The "active fire within 30 nm" advisory now appears only for a fire that is actually within 30 nm.',
      'Weather alerts and fire data can no longer cross between areas, and a failed or offline check no longer reads as clear: the banner shows "NWS weather alerts UNVERIFIED" or "Wildfire data UNVERIFIED" until a live check succeeds, and an older cached copy can no longer replace a newer warning.',
      'Turning ADS-B traffic off now stops it completely: a poll already in flight can no longer bring aircraft back, traffic advisories leave the banner, and the traffic panel reads "disabled" instead of "No aircraft detected".',
      'GPS terrain masking now uses real distances and compass directions (it had compared feet with grid cells and swapped north and south), so distant low terrain no longer reads as 0 % sky visibility. It also refreshes as soon as terrain loads. Slope aspect north/south is corrected too.',
      'Magnetic declination now comes from the World Magnetic Model (WMM2025) instead of a rough fit that read California as about 10° W instead of about 13° E.',
      'Further data-honesty fixes: every area-bound source now discards late answers for a previous area; partial or truncated results are labeled as incomplete instead of complete; the dedicated prohibited-area layer now reaches the readout and the assessment; an old or failed METAR check no longer removes observed limits; slope uses true north/south spacing; polygon areas are computed correctly; solar times use the local day; briefings state the forecast time they describe.',
    ],
  },
  {
    version: '2026.09.22-b',
    date: '2026-09-22',
    changes: [
      'Launch elevation now comes from the centre of the area. It had been read from the south-west corner of the terrain grid, which in steep terrain could be thousands of feet off and skewed battery estimates, the service-ceiling check and aircraft height-above-ground.',
      'FAA airspace can no longer cross between areas: a late answer for a previously drawn area is discarded instead of replacing the current area (an empty late answer had erased a prohibited area).',
      'If no FAA airspace data could be loaded for the area, the assessment now says "FAA airspace UNVERIFIED" instead of reading nominal.',
      'Live traffic now updates the assessment as it arrives: an emergency squawk or a low, close aircraft appears in the banner without a manual refresh.',
    ],
  },
  {
    version: '2026.09.22-a',
    date: '2026-09-22',
    changes: [
      'Data served from the offline cache (weather, air quality, Kp, NWS alerts, sun times, obstacles, protected areas, utility circuits) is now labeled CACHED with its original age instead of LIVE. Failed weather requests (rate limits, server errors) are reported as errors instead of leaving the panel on "Fetching...".',
      'Drawing a new area while the previous one is still loading can no longer mix the two: late answers for the old area are discarded, and in-flight map-data requests for it are cancelled.',
      'Missing wind, gust, temperature or launch elevation is now called out instead of being assumed silently. The assessment lists "Wind unavailable", "Temp missing, assuming 20 °F (worst case)" or "Elevation missing, assuming 9,000 ft (worst case)", and the Ops tab shows the same assumption in each affected cell. Unknown wind, temperature or elevation now takes its worst battery band, so flight-time and battery-swap estimates err short, and such an estimate is never shown green.',
      'One exceeded limit no longer hides other advisories (for example emergency or low traffic), and a failed NOTAM re-check keeps its advisory in the banner.',
      'A failed dams / wilderness / national park or FAA obstacle lookup is now shown as unverified, with an advisory, instead of "none found".',
      'Terrain elevation now comes from USGS 3DEP (Open-Meteo elevation outside 3DEP coverage). The previous Open-Elevation service stopped working when its security certificate expired.',
      'OpenStreetMap lookups (airports, hospitals, trails, wires) now give up on a stalled server after a time limit and try the next one, and an overloaded server reply is no longer read as "none found".',
      'Wind direction interpolation across north no longer produces false wind shear, and the Kp index reads the current NOAA feed format (it had been showing a fixed value of 2).',
      'Single-file field build: every feature loads again (a code comment was cutting the script short), and the build now includes the files the update check and the NAIP-CHM canopy lookup need.',
    ],
  },
  {
    version: '2026.09.20-a',
    date: '2026-09-20',
    changes: [
      'New Config option "Canopy / structure height source": keep Meta/WRI CHMv2 (default, vegetation only — the viewshed adds buildings from OSM footprints) or switch to NAIP-CHM, a 0.6 m model of everything standing above ground (trees, buildings, towers, power lines) from 2022–23 NAIP aerial imagery (Univ. of Montana, Morford et al. 2026). With NAIP-CHM the viewshed uses that surface directly and does not stamp OSM buildings on top; the observer line reads "structures in NAIP-CHM" and KML exports say so.',
      'NAIP-CHM covers the contiguous US only. Where it has no coverage or fails to load, the app falls back to CHMv2 plus OSM buildings and labels the canopy pill "CHMv2 · NO NAIP-CHM" so the surface in use is never ambiguous. Previously computed viewsheds keep their labeled source until recomputed.',
      'In the 3D view, "Auto" buildings switch to flat footprints while a NAIP-CHM canopy is shown, so OSM prisms do not rise through a mesh that already contains the buildings. "Always 3D buildings" still forces prisms.',
      'The data proxy gained a /naipchm/ route for the NAIP-CHM tiles (the dataset sends no CORS headers). Self-hosted proxies need the updated Worker code; until then NAIP-CHM reports no data and the CHMv2 fallback applies.',
    ],
  },
  {
    version: '2026.09.19-a',
    date: '2026-09-19',
    changes: [
      'Canopy height now comes from Meta/WRI Canopy Height Maps v2 (CHMv2): a markedly more accurate global model (R² 0.86 vs 0.53 against lidar) on the same ~1 m grid, so the vegetation overlay, the viewshed and the 3D canopy all use it. Saved canopy edits still line up. The Canopy status pill now names the dataset (LIVE · CHMv2).',
      'CHMv2 flags pixels where its satellite imagery was cloud-covered. Those cells are shown as no data (transparent) instead of being drawn as bare ground, and the status pill reports the share (e.g. "LIVE · CHMv2 · 12% CLOUD") when it is 1% or more. The California areas checked had no cloud-masked pixels.',
      'The data proxy keeps serving the previous canopy tiles at the old route, so an app copy that has not updated yet keeps working. Previously cached canopy grids are not reused for CHMv2; a viewed area reloads once online.',
    ],
  },
  {
    version: '2026.09.08-e',
    date: '2026-09-08',
    changes: [
      'Fire perimeters are back: NIFC made the service the app queried private ("Token Required"); the app now uses NIFC\'s public WFIGS current-perimeters service instead.',
      'Special Use Airspace is back: the FAA layer dropped a field the query still asked for, so ArcGIS rejected the whole request. MOA / Restricted / Prohibited load again.',
      'NOTAMs need manual update. The FAA NOTAM Search site the live check relied on now blocks automated access (it loads in a browser but rejects the data proxy), and no free keyless public NOTAM endpoint exists. The assessment now lists "NOTAMs NEED MANUAL UPDATE", the NOTAMs tab shows a red notice with the copy-and-paste steps, and the live check keeps retrying automatically in case access is restored. TFRs are unaffected and still update live. Next step: the app is being moved to the official FAA NOTAM Management Service API (credentialed access has been granted for the test environment).',
    ],
  },
  {
    version: '2026.09.08-d',
    date: '2026-09-08',
    changes: [
      'Airspace tab: the Special Use Airspace row "TFRs" is now "National Defense TFR Areas" — it only ever reflected the FAA\'s standing national-defense areas (a handful of military installations nationwide), not the live TFR list. Live TFRs over your area are in the NOTAMs tab, drawn on the map, and drive the assessment. "NS UAS Restrictions" is now "NS UAS Restrictions (part-time only)": permanent §99.7 security areas such as Bureau of Reclamation dams are published only as FDC NOTAMs and appear in no FAA GIS layer.',
    ],
  },
  {
    version: '2026.09.08-c',
    date: '2026-09-08',
    changes: [
      'When an UPDATE fails but this area\'s earlier data is still on screen, every value that source feeds now turns amber with "(stale: Verify)" after it — the numbers are real but not current and may have changed. The marker survives timeline scrubbing. The fire card gets the same amber stale line.',
    ],
  },
  {
    version: '2026.09.08-b',
    date: '2026-09-08',
    changes: [
      'A data source that fails now says so in the data itself. Every value that source feeds reads "UNKNOWN: NEEDS UPDATE" in red instead of a reassuring "None", "--" or the previous area\'s numbers — e.g. when the FAA Special Use Airspace query fails, MOA / Restricted / Prohibited show UNKNOWN rather than a green "None"; the same applies to TFR areas, NS restrictions, class airspace, weather, air quality, Kp, elevation, obstacles, sun/moon, traffic, fire danger, ground access, land ownership, water, hospitals and trails. Values filled from a cached copy are marked "(cached)" in amber. Freshness is now tracked per drawn area, so a failure on a new area can no longer be mistaken for "still showing this area\'s earlier data".',
    ],
  },
  {
    version: '2026.09.08-a',
    date: '2026-09-08',
    changes: [
      'NOTAM check: a failed FAA NOTAM Search (outage, rejected session, or a page that never arrived) is now reported as an ERROR with the reason. Previously the data proxy answered with an empty list and the app showed "0 NOTAMs · LIVE".',
      'FAA airspace: an outage no longer renders as "LIVE — no restrictions". If every layer fails you get the last cached copy, explicitly labeled CACHED with its age, or ERROR; if some layers fail the status reads PARTIAL, the missing layers come from the cached copy where one exists, and any layer that is simply unavailable drops the assessment to CAUTION as unverified. Failed results are never written to the cache.',
      'The assessment banner no longer shows a GO / CAUTION / NO-GO verdict. It now names what was found — "NOMINAL", "N ADVISORIES" or "N LIMITS EXCEEDED" — and lists every item (limits exceeded first, then advisories, both shown at once instead of advisories being hidden behind a limit). The colour coding is unchanged. Briefings, the PDF/email export, the mission log and the Config threshold labels ("Wind limit", "Wind advisory", …) use the same wording. The decision stays with the Remote Pilot in Command.',
      'Assessment: a reported visibility of ZERO is now flagged as a limit exceeded (it was previously treated as "no data" and assumed clear), and missing visibility is an advisory ("verify 3 SM minimum at launch") instead of contributing to a clean result.',
      'Fire danger: areas outside California no longer fail with an error before their fire perimeters load — the national (RAWS) fire-danger fallback now runs as intended. A failed perimeter request is reported as an ERROR rather than "no fires".',
      'Offline cache: live-changing data queried directly by the browser (wildfire perimeters, fire danger, FAA airspace and every other ArcGIS query, lightning and snow overlays, avalanche, RAWS) now always goes to the server when online instead of reusing the first response the app ever saw for that area. When offline, the cached copy is labeled CACHED with its stored time rather than stamped as a fresh update. Direct ADS-B providers are never cached.',
    ],
  },
  {
    version: '2026.08.30-b',
    date: '2026-08-30',
    changes: [
      'Replaced the base map: CARTO began stamping "API KEY REQUIRED" across its free basemap tiles, so the dark and light base maps now use Esri\'s keyless Dark/Light Gray Canvas (base + place-label layers) instead. Same aviation-HUD look; place names now come from a separate label layer that stays beneath your data overlays. Offline tile downloads and the 3D view use the new tiles too.',
      'Old CARTO tiles (including any pre-downloaded offline areas) are cleaned out of the tile cache automatically. If you had downloaded base-map tiles for offline areas, re-download them once to restore the offline base map.',
    ],
  },
  {
    version: '2026.08.30-a',
    date: '2026-08-30',
    changes: [
      'TFR and NOTAM checks are now fail-safe. The app can no longer silently reuse an old offline-cache answer for the live FAA check — "Re-check now" truly re-fetches every time.',
      'Every FAA-derived item now shows exactly when it was fetched ("TFRs fetched Aug 30, 02:15 PM (2m ago)"), and the age keeps counting up while the tab is open.',
      'If the TFR/NOTAM check fails, the app now shows a loud red notice directing you to an official briefing (1800wxbrief.com) instead of a green CHECKED badge — and the GO assessment drops to CAUTION because airspace is unverified. Empty lists after a failed check now say "status UNKNOWN, not none".',
      'Cached TFR/NOTAM data older than 4 hours is no longer shown at all (a red CACHE EXPIRED notice appears instead), and anything cached is clearly labeled with its age.',
      'The TFR and NOTAM RETRY buttons in the data-source error banner now actually re-run the check.',
      'Live air traffic can no longer be served from a stale cache either.',
      'The license changed from PolyForm Noncommercial to Apache 2.0 — free for any use, including commercial, with the same "no warranty" terms. A persistent "Advisory only" footer was added, the first-run disclaimer was rewritten (it will show once after this update), and PDF/email/clipboard briefings now carry the advisory note.',
    ],
  },
  {
    version: '2026.08.21-c',
    date: '2026-08-21',
    changes: [
      'When every live-traffic source is refusing service (the public ADS-B providers have been tightening access), the app now backs off politely — retrying every 5 s, then 30 s, then once a minute — instead of hammering them every 5 seconds, and logs one clear summary instead of a wall of errors. The Traffic status line shows the retry cadence, and everything snaps back to normal 5 s polling on the first successful poll.',
      'Fixed live traffic potentially showing zero aircraft even on a successful fetch: one provider serves its aircraft list under a different field name than the others, and only one name was being read.',
      'The aircraft info card\'s "data age" line now shows the true age of the position report (provider delay plus time since the last successful poll) and keeps counting up during an outage, so a stale card is obvious at a glance.',
    ],
  },
  {
    version: '2026.08.21-b',
    date: '2026-08-21',
    changes: [
      'Tapping an aircraft now opens an info panel that stays open and keeps updating, instead of vanishing a few seconds later. It follows the plane as it moves, shows how fresh the data is, and warns SIGNAL LOST if the plane drops off the feed (auto-closing after 30 seconds). Close it with the X or by tapping anywhere else on the map. Tapping a row in the Traffic tab opens it too.',
      'With several observer viewsheds shown, the selected observer\'s viewshed now draws in RED (darker red where it overlaps others), so you can tell at a glance which coverage belongs to the observer you\'re working with. Tapping a visible observer\'s pin now selects it; tapping the already-selected pin hides its viewshed as before. Exported viewshed files are unchanged (still green).',
      'On phones, the OPS toolbar and the Map Layers panel now start collapsed so more of the map is visible — tap their headers to expand them.',
    ],
  },
  {
    version: '2026.08.21-a',
    date: '2026-08-21',
    changes: [
      'New FEEDBACK button in the header (and in the Config tab): send bug reports or feature ideas to the developer from inside the app. No email involved — nothing identifies you unless you choose to fill in the optional contact field.',
    ],
  },
  {
    version: '2026.08.12-a',
    date: '2026-08-12',
    changes: [
      'The "Building 3D Canopy" progress dialog now appears in the center of the screen instead of tucked along the bottom edge, so it\'s obvious the 3D vegetation surface is still being built (and where to cancel it).',
    ],
  },
  {
    version: '2026.08.02-a',
    date: '2026-08-02',
    changes: [
      'The "Reload & Update" button now responds the moment you press it: the buttons lock, and a status line walks through Checking → Downloading → Verifying → Reloading instead of the screen sitting frozen for up to half a minute.',
      'Fixed updates on desktop needing several reload-and-update rounds before the new version actually arrived. The update check and the update download went through different caching paths, so the app could detect a new version that the download then couldn\'t fetch — it re-downloaded the old files and the same update prompt came straight back. Both now bypass every cache the same way.',
      'The app now verifies an update actually landed BEFORE reloading. If the server is still handing out the old version (a deploy still propagating), it says so and lets you retry, instead of reloading into the same version and re-prompting.',
      'When a new service worker is being installed, the reload now waits for it to take over completely instead of racing it — another way a reload could land back on the old version.',
      'The update prompt no longer appears when you are already on the newest version (it previously could after a service-worker reinstall).',
      'Fixed the charts module being left out of the offline bundle: it was not refreshed by updates and a fresh install could not chart offline until it had been viewed online once.',
    ],
  },
  {
    version: '2026.08.01-d',
    date: '2026-08-01',
    changes: [
      'Fixed vegetation data failing with "NO DATA" over some areas even though the data was there. Reproduced over a Contra Costa search area: the tile existed, the server was healthy, every byte of it downloaded correctly — but the reader we use was configured with a block size too small for how these files are laid out, and it gave up part-way through. That area now loads normally.',
      'When vegetation tiles do fail, the app now tells you WHY instead of just "no data". The underlying error was being discarded, so a missing tile, a blocked request and a decoder fault all looked identical — which is exactly what made this one hard to pin down.',
    ],
  },
  {
    version: '2026.08.01-c',
    date: '2026-08-01',
    changes: [
      'Fixed a hang when the vegetation layer was switched on while zoomed well out. The app would sit on "Fetching..." forever and the tab could stop responding. It now says ZOOM IN straight away, the same as it already did on phones — the wide view was asking for tens of billions of pixels across a dozen source tiles.',
      'Vegetation data now loads in bounded chunks on desktop as well as on phones, so the map stays usable while it works instead of locking up for seconds at a time. Peak memory during a load is capped at about 27 MB.',
      'Long operations no longer waste time waiting when the app is in a background tab, which could add a second per step for no benefit.',
      'Fixed a test that quietly depended on the calendar month and had gone red for August; it now covers nesting season, autumn migration and winter explicitly.',
    ],
  },
  {
    version: '2026.08.01-b',
    date: '2026-08-01',
    changes: [
      'VEG ADD now fills dense forest. It was doing the opposite of what it should: painting sunlit grass and road verges while leaving thick canopy — the very places missing canopy data — untouched. On a dense stand it now covers 99% of the area instead of 50%.',
      'The reason: a cell had to be bright enough to judge by colour, and dense conifer canopy is mostly deep shadow. Measurement showed 84% of those rejected cells had no lit pixel at all, so no colour rule could ever rescue them. A dark area ringed by treetops is that canopy’s own shadow, and is now treated as trees. Dark ground out in the open, with no canopy around it, is still left alone.',
      'Turning the slider to maximum used to paint dry grass, because the bottom of its range sat just below grass’s score. The range now stops above grass, bare dirt and asphalt, so the top of the slider reaches for marginal vegetation rather than bare ground.',
      'Added a colour key under the preview. The amber checkerboard means "too dark to judge, left alone" — it is easily misread as "trees found", which is nearly its opposite.',
      'Cells reclaimed as canopy shadow no longer count in the "skipped" total, so that number now reflects what the tool genuinely could not judge.',
    ],
  },
  {
    version: '2026.08.01-a',
    date: '2026-08-01',
    changes: [
      'VEG CUT now actually clears open ground. Field testing over a scattered-conifer meadow showed it clearing well under a tenth of the ground that was obviously treeless; on the same area it now clears about 98% of it. Dense forest still barely cuts at all, which is correct.',
      'The cause was a 6 m protective margin drawn around every tree AND every tree shadow. Where trees stand 15-20 m apart those margins merged and covered the whole meadow, throwing away roughly 80% of valid clearing. Shadows are already protected in their own right, so that margin is now off by default.',
      'Clearing also required every last sub-cell under a map cell to look bare before it would touch it, so the ground actually cleared was much smaller than the area you reviewed and approved. It now goes by majority, which tracks what you saw in the preview.',
      'The SENSITIVITY slider was working backwards when cutting — dragging it to maximum protected more and cut less. Higher now always means "do more of this", and the centre of the slider is the tuned default for both adding and cutting.',
      'Edits you already saved keep the behaviour they were saved with; these changes only affect new ones.',
    ],
  },
  {
    version: '2026.07.31-a',
    date: '2026-07-31',
    changes: [
      'Canopy EDIT has a new VEG tool: draw an area and the app reads the satellite imagery underneath it, works out which pixels are trees, and shows you the result before anything is changed. ADD paints canopy at a height you enter wherever the imagery is green; CUT clears canopy wherever it is not. Meant for fixing a stale canopy map — a clearcut, a burn scar, a new subdivision, trees that have grown in — without brushing it by hand.',
      'Nothing is applied until you approve it. The candidate cells are drawn over the map (cyan to add, red to cut) and a SENSITIVITY slider re-classifies instantly, with no further downloads, so you can tune it against what you can see. CUT also asks for confirmation, because removing trees makes the viewshed predict MORE visibility than really exists.',
      'Cells the tool could not judge — deep shadow, or a gap in the imagery — are shown as an amber checkerboard and are never painted and never cleared. Tree shadows in particular are dark, not green, so treating them as "no trees" would have eaten the shaded edges of real stands.',
      'ADD only fills gaps: a cell that already carries a measured height from the vegetation data keeps it, and no edit ever makes a stand shorter than it was.',
      'Read the caveat on the toolbar before trusting a result. The imagery is a mosaic of unknown date and may be OLDER than the canopy data; lawns, brush and crops all score green; and tall trees on slopes lean away from their trunks in the imagery. Treat VEG as a fast first pass, then correct it with BRUSH and POLY.',
      'VEG edits save, persist and replay onto viewsheds like every other canopy edit — recompute a viewshed to see the effect.',
      'Fixed: switching away from the app while a viewshed was computing could leave it stuck at a frozen percentage forever, needing a reload. Long computations now keep running in the background.',
    ],
  },
  {
    version: '2026.07.30-a',
    date: '2026-07-30',
    changes: [
      'The Enter Coordinates button is now Go To: the same box still takes coordinates (DD / DDM / DMS / UTM), but you can also type a place name ("Jenkinson Lake", "Pyramid Peak", "Desolation Wilderness") or a street address and the map goes there. It opens a proper dialog instead of the old browser prompt.',
      'When a name matches more than one place — there are several Mount Baldys in California and Nevada — every match is listed with its type, county and state, and how far it is from you, closest first. Distances are measured from your device GPS when the app already has a fix, otherwise from the map center; searching never triggers a location permission prompt of its own.',
      'Places with a real extent (a lake, a wilderness area) zoom to fit that area rather than a fixed zoom. Selecting a result only moves the map — tick "Create op area" in the dialog if you want it to build the operational area and run the full pre-flight instead.',
      'Coordinates are still resolved entirely on-device: typing a coordinate makes no network request and works offline exactly as before. Searches are cached for 30 days, so a place you looked up at base can be found again in the field with no signal (flagged as cached, with its age).',
      'Search results always show the full matched name, and if you type a street number that could not be matched exactly the app says so rather than silently dropping a pin on the nearest road. Place search is powered by OpenStreetMap / Nominatim.',
    ],
  },
  {
    version: '2026.07.29-a',
    date: '2026-07-29',
    changes: [
      'Vegetation Height and Sun Shadow now switch on and off from the Map Layers panel (under Analysis) like every other overlay — their Terrain-tab checkboxes are gone. Both rows are always listed, so an overlay you turned off can be turned back on from the same place. The Terrain tab keeps the opacity sliders, Refresh-for-view and the canopy EDIT link, and the two opacity sliders for each overlay now stay in step.',
      'Map Layers categories collapse: tap a heading (FACILITIES, TRAFFIC, WIRE HAZARDS, …) to fold that category away. Collapsed sections are remembered between sessions — useful on a phone now that the panel runs to 22 categories.',
      'New PLANS button in the header: a pre-mission declutter that switches off and collapses Radar, Traffic, Operations and Smoke. It stays on until you press it again, so a background data refresh will not quietly put the radar back — but re-checking any layer by hand still sticks.',
      'Placing a viewshed observer now draws a dashed VLOS range ring that follows the cursor, so you can see how far the range actually reaches before committing to a spot. Every placed observer keeps a ring at its own stored VLOS range (visible on touch devices too), and the rings hide with the Observers layer.',
      'Fixed: clearing the operational area left the sun shadow overlay stranded on the map, where scrubbing the time bar no longer updated it.',
    ],
  },
  {
    version: '2026.07.23-b',
    date: '2026-07-23',
    changes: [
      'Two new California wire-hazard layers from authoritative utility GIS: PG&E Distribution Circuits (yellow) — real primary-distribution feeder routing from PG&E\'s GRIP/ICA public portal, the rural pole lines OpenStreetMap rarely has — and CA Transmission (CEC, red) — the California Energy Commission\'s transmission layer (voltage, owner, overhead/underground), far fresher than the retired federal HIFLD data. Both load automatically for op areas in their coverage; outside it (Tahoe basin, Roseville, out of state) nothing changes and the existing OSM wire layers remain the source everywhere.',
      'Limits, stated in every popup: PG&E feeders carry no overhead-vs-underground flag and never include service drops to individual buildings, so treat every mapped line as an overhead hazard — and never treat the absence of lines as the absence of wires. Utility circuits cache for offline reuse (30 days) and count toward the wire totals in the briefing and mission log.',
    ],
  },
  {
    version: '2026.07.23-a',
    date: '2026-07-23',
    changes: [
      'The app now opens offline: the service worker previously refused to answer page-load (navigation) requests, so launching the installed PWA without connectivity failed with "not connected to the internet" even though everything was cached. Navigations are now served cache-first with an offline fallback to the cached app shell.',
      'Install is more resilient: a single failed CDN download no longer aborts the entire first-visit precache (which previously left NOTHING cached), and the app fonts are now precached for offline use.',
      'Enter Coordinates has a new map-waypoint (pin) icon; its old crosshair icon now lives on a new toolbar button that centers the map on the device\'s current GPS location.',
    ],
  },
  {
    version: '2026.07.20-f',
    date: '2026-07-20',
    changes: [
      'Land Ownership works again: BLM\'s upgraded server began rejecting the app\'s surface-management query outright (every fetch errored with "no data"). The query now requests server-side generalized polygons (~110 m simplification — the advisory public/private percentage and map shading are unaffected), which the server accepts.',
      'The Parcels layer is now real parcel DATA, not just boundary lines: the ReGrid tile overlay is replaced by a live vector layer that taps El Dorado County GIS where available (APN, situs address, acreage, land use, year built, jurisdiction, fire district) and falls back to the CA statewide assessor layer (LightBox via DWR — APN + address only, quarterly) everywhere else in California. Tap any parcel for its details in the aggregated popup.',
      'Parcels are planning intelligence, NOT survey data: a one-time disclaimer on first enable, a permanent "not survey accurate" line in every parcel popup, and a persistent provenance chip over the map showing which source is live, cache age when offline, and truncation when a view is too big. If parcel data cannot be loaded at all the chip says so explicitly — never interpret an empty parcel layer as public land.',
      'Parcels load for the current view at zoom 15+ (the chip says "zoom in" below that), refetch as you pan, cache to IndexedDB for 90 days for offline reuse, and stay out of KML/GeoJSON exports. Neither source publishes owner names. Owner notification workflows, offline area staging, and more Tier-1 counties are future work.',
    ],
  },
  {
    version: '2026.07.20-e',
    date: '2026-07-20',
    changes: [
      'Viewsheds now export as vector polygons inside the KML/GeoJSON file itself (new "Viewshed Polygons" folder, on by default in the export dialog) — real geometry CalTopo and Google Earth treat like any drawn shape, alongside the existing GeoTIFF/KMZ rasters. Each computed observer contributes simplified low-poly outlines of its visible regions (holes included); tiny fragments and holes are dropped and parts are capped, so the raster export remains the authoritative representation.',
    ],
  },
  {
    version: '2026.07.20-d',
    date: '2026-07-20',
    changes: [
      'Observer popups now carry two visual-observation advisories: today\'s sun-glare windows (with a bearing range, e.g. "06:10–08:40 brg 050°–115°" — looking that way then means tracking the drone in/near the sun\'s glare), and terrain-backdrop sectors (compass directions where the drone would appear below the terrain/canopy skyline instead of against open sky). The glare sun-elevation cutoff is derived from each observer\'s AGL + VLOS (the band the drone actually occupies over ~90% of the flight area, plus a 15° glare cone) instead of a fixed angle; near-overhead passes can glare any time the sun is up, and the popup says so.',
      'Glare windows are terrain-aware: a bare-earth horizon profile out to ~10 km around each observer masks times when a ridge actually hides the sun (a mountain on the sunrise bearing delays the morning window until the sun clears it). When terrain shields the low sun entirely — a deep canyon or cirque — the popup says so explicitly instead of staying silent. Trees are not in the horizon, so glare can be over-reported near cover — never silently under-reported.',
      'Terrain-backdrop sectors count only drone positions the observer can actually SEE (hidden positions are a coverage problem, not a backdrop problem), and the skyline behind them now extends past the VLOS grid using the same ~10 km horizon — a mountainside rising beyond VLOS backdrops the drone correctly.',
      'Both advisories also ride along in the KML/GeoJSON (CalTopo) observer placemark descriptions, with glare computed for the export day. Backdrop sectors use the same terrain+canopy+buildings surface as the viewshed and are computed per observer — recompute existing observers to add them; backdrop skyline is only assessed out to the VLOS range.',
      'The briefing (Copy / PDF / Email) gains an OBSERVERS section: each observer\'s position, AGL/VLOS profile, viewshed coverage, and the sun-glare + terrain-backdrop advisories.',
    ],
  },
  {
    version: '2026.07.20-c',
    date: '2026-07-20',
    changes: [
      'The "Enter Coordinates" tool now accepts DD (38.78673, -120.61770), DDM (38°47.204\', -120°37.062\'), DMS (38°47\'12", -120°37\'04"), and UTM (10S 0706918E 4295806N). Degree/minute/second symbols and UTM E/N letters are optional — "38 47 12, -120 37 04" works too, as do N/S/E/W hemisphere letters.',
      'The radius is now optional in coordinate entry: with a radius (meters) an operational area is created as before; without one the map simply moves to that coordinate.',
    ],
  },
  {
    version: '2026.07.20-b',
    date: '2026-07-20',
    changes: [
      'Viewsheds now treat OSM buildings as sight-line obstacles, using the same footprints and heights as the 3D building prisms (measured heights where OSM has them, estimates otherwise). The result line and observer export note how many buildings were included; if OSM is unreachable the viewshed still computes from terrain + canopy only. Recompute existing observers to pick up buildings. Coverage is only as complete as OSM building data for the area.',
    ],
  },
  {
    version: '2026.07.20-a',
    date: '2026-07-20',
    changes: [
      'Multiple observer viewsheds can now be shown at the same time: tapping an observer marker (or the ◉/○ button in the Terrain-tab observer list) toggles that viewshed on/off instead of switching, and every shown viewshed drapes together on the map, in 3D, and behind the opacity slider. Previously only one viewshed could display at a time.',
      'The observer info popup now opens above the marker pin instead of covering it, so the pin stays visible and tappable for the next toggle.',
      'Where shown viewsheds overlap, the overlay shades darker green — mid green where 2 observers can see the drone, deep green for 3 or more.',
      'Fixed: adding several observers in quick succession could silently skip computing the later ones — queued viewshed computes now always run when the current one finishes.',
    ],
  },
  {
    version: '2026.07.18-d',
    date: '2026-07-18',
    changes: [
      'Canopy editing (Terrain tab → EDIT next to the vegetation overlay): correct the canopy data where it is wrong — draw a polygon (drag its corners to refine, then DELETE) to remove phantom trees, or paint missing trees in with a brush (S/M/L sizes, painted at the average tree height of the current view). UNDO reverts the last 20 paints/deletes. Edit mode pins the satellite basemap under the canopy so you can trace what is actually on the ground, and works with touch.',
      'Saved canopy edits persist offline and apply everywhere the canopy is used — the map overlay, NEW viewshed computations (recompute existing observers to pick them up), the 3D vegetation surface, and GeoTIFF/KMZ exports — and survive re-downloads of the source data. "Clear Canopy Edits" in Config → Cache Status restores the original data.',
    ],
  },
  {
    version: '2026.07.18-c',
    date: '2026-07-18',
    changes: [
      'Observer perspective view (3D): tap an observer dot in the 3D view to stand at that observer — the camera drops to the observer\'s position at eye height (ground + 5.5 ft, the same eye the viewshed uses) so you can preview exactly what a visual observer would see. Drag or scroll to look around in any direction from the fixed position; terrain, canopy, and buildings render right up close (the render clip plane is pulled to arm\'s length while in this view). Tap the ground (or the EXIT VIEW button) to return to the normal 3D view; tap a different observer dot to jump to that perspective. Entering also switches the draped viewshed overlay to that observer.',
      '2D map: tapping an observer marker now switches the displayed viewshed to that observer instantly (previously only the Terrain-tab list could switch).',
    ],
  },
  {
    version: '2026.07.18-b',
    date: '2026-07-18',
    changes: [
      'New Sun Shadow overlay (Terrain tab): shows which terrain is in shade vs. direct sun at the selected hour. Shadows are cast from real 3DEP terrain using the computed sun position, and scrubbing the forecast time bar re-casts them instantly, so you can preview how shade moves across the search area through the day. Toggleable with its own opacity slider (layer list → Analysis → "Sun Shadow"), works in both the 2D map and the 3D view, and shows the % of the view in shade. Shadow edges render as a soft graded penumbra (marginal cells fade instead of flickering), so low-sun shade over rough terrain looks natural rather than speckled. After sunset the whole area reads as shaded (night). Bare-earth terrain only — tree and building shade are not modeled.',
    ],
  },
  {
    version: '2026.07.18-a',
    date: '2026-07-18',
    changes: [
      '3D buildings: OSM building footprints for the operational area now render in 3D as extruded, sun-shaded buildings (fetched automatically on first 3D entry; heights from OSM tags where mapped, estimated otherwise — treat as approximate). In 2D they appear as a shaded footprint layer under Facilities. A new Config option ("Buildings in 3D view") can force flat draped footprints instead of 3D — chosen automatically on phones/tablets.',
      '3D vegetation surface: the canopy overlay now renders in 3D as a solid green canopy-height surface hugging the terrain at treetop height (full resolution on desktop), replacing the flat draped image. First build shows a progress bar with a Cancel button; the built surface is cached, so toggling the layer or switching 2D/3D is instant afterwards.',
      'Sun & moon lighting in 3D: terrain, buildings, and the canopy surface are shaded by the real sun position (or the moon at night, dimmed by phase — flat ambient when neither is up). Scrubbing the time bar swings the lighting across the day instantly.',
      'Fixed 3D rendering stability: buildings no longer shimmer or change appearance when rotating the camera (vertex precision fix), and the canopy surface no longer flickers against the ground (near-ground scrub below 2 m is culled and the surface floats slightly above terrain).',
      'Tower heights: OSM height tags with unit suffixes (e.g. "150 ft") are now parsed correctly instead of being misread as meters, and towers with no height in OSM say "Height not in OSM" in their popup instead of omitting the line.',
      'Vegetation overlay toggle no longer re-downloads canopy data when re-enabled for the same area.',
    ],
  },
  {
    version: '2026.07.17-j',
    date: '2026-07-17',
    changes: [
      'Fixed: the "Update Available" modal could loop — clicking "Reload & Update" reloaded back into the old version (typically within ~10 minutes of a release, when the browser\'s HTTP cache still held the old files). Applying an update now refreshes the offline app cache directly from the network before reloading, instead of dropping it and re-reading the stale HTTP cache.',
    ],
  },
  {
    version: '2026.07.17-i',
    date: '2026-07-17',
    changes: [
      'Wording cleanup: the built-in data proxy and the PDF briefing header are now described generically (no team-specific naming).',
    ],
  },
  {
    version: '2026.07.17-h',
    date: '2026-07-17',
    changes: [
      'Works out of the box — no proxy setup needed: the app now ships with a built-in default data proxy, so the vegetation overlay, viewshed canopy, live TFRs/NOTAMs, ADS-B proxy route, and USFS/BLM layers work immediately without deploying your own Cloudflare Worker. Entering your own Worker URL in Config still overrides the default (needed for forks hosted on other origins); clearing the field returns to the built-in proxy.',
      'If the shared proxy briefly rate-limits heavy use, an amber "⚠ PROXY LIMIT" indicator now appears in the header status bar (hover it for details) and clears automatically after about a minute — affected fetches can be retried with REFRESH.',
    ],
  },
  {
    version: '2026.07.17-g',
    date: '2026-07-17',
    changes: [
      '3D view phase 3 — vertical hazards and live traffic: FAA obstacles, towers, and dams with known heights now rise from the terrain as bold vertical height lines at their true AGL height (colored by the same hazard scale as their 2D markers). Live ADS-B aircraft appear in 3D at their actual altitude above the terrain — each plane is an X marker at its AGL altitude with a thin drop line to the ground so you can judge its height and position at a glance — updating with every 5-second traffic poll, with a clickable ground dot for the full aircraft popup. The weather radar layer now also drapes in 3D (current frame, follows the frame stepper).',
    ],
  },
  {
    version: '2026.07.17-f',
    date: '2026-07-17',
    changes: [
      'Fixed: viewshed and canopy overlays rendered wrong in the 3D view — large chunks were sliced off along straight tile-boundary lines (the 2D view was always correct). Cause was a terrain-draping bug in the 3D engine version the app was loading; upgrading the engine (MapLibre GL 4.7.1 → 5.24.0) fixes it. Overlays now drape completely and match the 2D view exactly.',
    ],
  },
  {
    version: '2026.07.17-e',
    date: '2026-07-17',
    changes: [
      '3D view phase 2 — data overlays now appear in 3D: TFRs, NOTAMs, airspace, LAANC, obstacles, wires, power lines, towers, airports, NWS alerts, fire perimeters, trails, water, hospitals/LZs, land status, observers, and the drawn ops area all drape onto the 3D terrain with their 2D colors. Clicking features in 3D opens the same paginated multi-feature popup as the 2D map. Icon markers (airports, towers, etc.) render as colored dots in 3D for now; live aircraft and radar remain 2D-only until phase 3.',
      'Update reliability fix: installing an app update could silently keep stale copies of the app files if the browser\'s HTTP cache still held them (the update banner would show the new version but old code kept running). The service worker now bypasses the HTTP cache when downloading an update, so "Reload & Update" always installs the code it says it does.',
    ],
  },
  {
    version: '2026.07.17-d',
    date: '2026-07-17',
    changes: [
      'New 3D terrain view: the "⛰ 3D" button (under the theme toggle) switches the map to a tilt-and-rotate 3D view with real terrain relief. Whatever imagery the 2D map is showing — satellite, topo, FAA sectional, hillshade, parcels, streets, and the canopy/viewshed overlays — drapes over the terrain, and the camera position carries over when switching between 2D and 3D. Data overlays (TFRs, wires, airports, etc.) and the drawing tools remain 2D for now; starting a draw or viewshed pick automatically returns to 2D. The 3D engine loads on first use and needs an internet connection.',
    ],
  },
  {
    version: '2026.07.17-c',
    date: '2026-07-17',
    changes: [
      'New "Update Available" modal: when the app discovers a newly deployed version (on load, when returning to the app, or via Config → Check for Updates), a modal now pops up showing exactly what changed in the update, with a "Reload & Update" button and a "Later" option. Dismissing it keeps the small update banner at the top as a reminder, so updates are never missed but never forced.',
    ],
  },
  {
    version: '2026.07.17-b',
    date: '2026-07-17',
    changes: [
      'Streets/Labels overlay: road lines now stay visible when zoomed in close. The Esri street tiles stop drawing road geometry past zoom 15 (labels only), so the app now upscales the zoom-15 tiles at closer zooms — lines and names get slightly softer the further you zoom, but the road vector no longer disappears.',
    ],
  },
  {
    version: '2026.07.17',
    date: '2026-07-17',
    changes: [
      'New "Streets / Labels" map overlay: transparent street lines with road names plus town/place labels (Esri hybrid reference tiles), designed to drape over the Satellite base layer — but it works over any base. Toggle it in the layer list right under the base layers; it can also be pre-downloaded for offline use in Config → Offline Tiles.',
      'New "Named Trails (OSM)" layer: named hiking trails, footpaths, 4WD tracks, bridleways and cycleways from OpenStreetMap for the drawn operational area, shown as pink dashed lines. Tap a trail for its name, type, surface and difficulty (SAC scale). Unlike the NFS/MVUM layers this covers all land ownership, is cached for offline use, and IS included in the CalTopo/KML export (as a "Named Trail (OSM)" folder).',
      'A "Named Trails (OSM)" section on the Terrain tab shows the trail count with the standard freshness row and UPDATE button.',
    ],
  },
  {
    version: '2026.07.13-g',
    date: '2026-07-13',
    changes: [
      'Vegetation Height and Viewshed overlays no longer reappear after zooming when their Map Layers checkbox is off: unchecking them in the layer control now clears the internal “overlay wanted” flag that the zoom handler (which re-attaches overlays after the mobile display-size cap) was still honoring. Re-checking them also goes through that size cap, so the mobile memory protection still applies.',
    ],
  },
  {
    version: '2026.07.13-f',
    date: '2026-07-13',
    changes: [
      'Lightning layer fixed and renamed: the Weather Imagery lightning layer now requests the correct NOAA nowCOAST GeoServer layer (lightning_detection:ldn_lightning_strike_density) — the previous endpoint returned errors, so the layer always rendered blank. Renamed from “Lightning (GOES GLM)” to “Lightning strike density (NOAA)”: the nowCOAST product is 15-minute strike density from ground-based lightning detection networks, not GOES GLM satellite data.',
      'GOES GeoColor cloud layer fixed: the WMS request no longer computes a “now minus 30 minutes” TIME value — GIBS ingest lag regularly exceeds that buffer (2+ hours observed), which made every tile come back blank. TIME is now omitted so GIBS always serves its latest available frame.',
      'NWS alert details: alert cards now show the full hazard description (wind gusts, hail size, flooding, etc.) and safety instructions instead of only the one-line headline, and map polygon popups include the description too — a Special Weather Statement now tells you what the weather actually is.',
      'GOES Clouds layer now shows its frame time and age (e.g. “frame 22:40Z (2h 05m old)”) in the Map Layers control, refreshed each time the layer is enabled, so users know how current the satellite imagery actually is.',
      'Aviation weather source switched to NWS api.weather.gov station observations: aviationweather.gov’s API does not allow cross-origin browser requests, so the METAR fetch always failed with a NetworkError and the Flight Category / cloud-ceiling readout never populated. The app now resolves the nearest reporting stations via api.weather.gov (CORS-enabled, includes the raw METAR) and skips automated stations that report no ceiling or visibility.',
      'SNODAS snow-depth layer fixed: the WMS request asked for sublayer 3 (a boundary outline) instead of sublayer 5 (the snow-depth image), and used EPSG:3857 coordinates the NOHRSC ArcGIS server does not support — both meant the layer never showed snow. Now requests sublayer 5 in EPSG:4326.',
      'Fire danger nationwide: outside California the fire-danger card now pulls NFDRS from the nearest RAWS station via the USDA FEMS API (current ERC/BI and fuel moistures, with percentile colors computed against that station’s own climatological thresholds). Previously the danger indices only populated inside California (CA_NFDRS); active-fire perimeters were already nationwide.',
    ],
  },
  {
    version: '2026.07.03-b',
    date: '2026-07-03',
    changes: [
      'New GOES-East GeoColor cloud layer (Map Layers → Weather Imagery): near-real-time geostationary satellite imagery (true-color by day, IR at night) via NASA GIBS — see cloud decks and storm systems approaching your area, complementing the precipitation radar.',
      'New GOES GLM lightning layer (Map Layers → Weather Imagery): near-real-time lightning strike density from NOAA nowCOAST for at-a-glance thunderstorm situational awareness. Both new imagery layers are off by default.',
    ],
  },
  {
    version: '2026.07.03-a',
    date: '2026-07-03',
    changes: [
      'New Flight Category & cloud ceiling: the Weather tab now shows the observed ceiling and VFR/MVFR/IFR/LIFR flight category from the nearest reporting station (FAA aviationweather.gov METAR), and a Part 107 §107.51(c) cloud-clearance gate flags CAUTION/NO-GO when the ceiling can\'t keep you 500 ft below clouds or visibility is below the 3 sm minimum. The required cloud clearance is an editable threshold (Config → Weather).',
      'New Freezing Level readout (Open-Meteo 0 °C isotherm): flags a CAUTION for icing aloft when the freezing level sits within your flight envelope (launch elevation up to launch + max AGL).',
      'New NOAA HMS wildfire-smoke layer: toggle current-day satellite smoke plumes (Light / Medium / Heavy) under Map Layers → Smoke. A Medium/Heavy plume over your area raises a reduced-visibility/VLOS CAUTION.',
      'New optional Winter Ops layer group: avalanche danger zones (avalanche.org, danger 1–5 with active-warning flags) and NOHRSC SNODAS snow-depth. A Considerable-or-higher danger level or warning over the launch point raises a ground-team-hazard CAUTION. Both layers are off by default.',
    ],
  },
  {
    version: '2026.06.20-j',
    date: '2026-06-20',
    changes: [
      'The 24-hour timeline now drives the entire data panel, not just the sun & wind arrows: drag it and the weather, wind-by-altitude profile, ops/battery estimates, GNSS outlook and the overall GO/CAUTION/NO-GO all update to the selected forecast hour, so you can scrub to find the best launch window. A "FORECAST +Xh" banner makes clear when you are viewing a future hour, and notes that airspace, TFRs, fire and live traffic remain current-time.',
      'Weather radar now uses the traditional NWS color scale (green → yellow → orange → red → magenta, with blue for snow) instead of the previous blue-heavy palette, so heavy rain no longer shows as blue.',
      'CalTopo export now includes the LAANC ceiling grid (even when it is hidden on the map) and disclaimer-flagged emergency-LZ terrain estimates.',
      'CalTopo export no longer includes layers CalTopo already provides natively and that would be stale by the time the file is imported: ADS-B aircraft, MVUM roads & trails, USFS trails, cell coverage & towers, land ownership, dams and parcels. These layers still appear and remain clickable on the map.',
    ],
  },
  {
    version: '2026.06.20-i',
    date: '2026-06-20',
    changes: [
      'Aircraft profiles are now built in: pick your drone (DJI Matrice 300/350 RTK, 30T, 4T, 4TD, Mavic 3T, Skydio X10, Neo, Avata/Avata 2, Mini 3/4/5 Pro and more) in Config → Aircraft & SOP Profile and every threshold — max wind, flight time, service ceiling, and operating-temperature limits — is set from that airframe\'s published specs. Wind NO-GO uses the rated max wind resistance with a CAUTION at ~65% of it.',
      'The old separate "Aircraft Profile" section is merged into the profile picker, so loading a profile sets the aircraft AND all risk thresholds at once. Editing any value recalculates the GO/CAUTION/NO-GO assessment live; "Save Profile" stores your own custom set.',
      'Many more Part 107 / safety thresholds are now editable: gust margin, hot & cold temperature limits, density altitude (caution & NO-GO), the Part 107 400 ft AGL ceiling, service-ceiling proximity, Kp geomagnetic index, air-quality (AQI) caution & NO-GO, and active-fire caution/NO-GO distances.',
      'New automatic flags: out-of-spec heat or cold for the selected aircraft, high density altitude, launching near/above the aircraft\'s service ceiling, elevated Kp (GNSS degradation), and hazardous air quality / wildfire smoke.',
    ],
  },
  {
    version: '2026.06.20-h',
    date: '2026-06-20',
    changes: [
      'Added privacy-first anonymous usage analytics (Cloudflare Web Analytics) so the team can gauge how often the tool is used. It is cookieless and country-level only: nothing from your map (GPS, drawn operational area, observer/viewshed coordinates) is ever sent, no precise location or IP is stored, and analytics never run offline or in the single-file field build. Browser Do-Not-Track / Global Privacy Control is honored, and you can opt out anytime in Config → Privacy.',
    ],
  },
  {
    version: '2026.06.20-g',
    date: '2026-06-20',
    changes: [
      'Each new data source (Ground Access, Land Ownership, Water, Hospitals & LZs) now has its own section in the Terrain tab showing when it was last updated and an UPDATE button to refresh just that source — matching the other data items.',
    ],
  },
  {
    version: '2026.06.20-f',
    date: '2026-06-20',
    changes: [
      'New map overlays for mission planning: forest roads, trails & Motor Vehicle Use Map (MVUM) routes, BLM routes, public-land ownership, water (streams & lakes), hospitals & helicopter landing zones, terrain hillshade, parcel boundaries, and per-carrier cell coverage.',
      'New CAUTION when part of your operating area is on private / non-public land (verify landowner permission) — based on the BLM Surface Management Agency layer.',
      'Per-carrier (AT&T / T-Mobile / Verizon) FCC LTE/5G cell coverage now drives the cell-service readout and a "no coverage" caution. Requires a one-time data build (see tools/cell-coverage) and ships with no data by default.',
      'Added "Cache Data for Current View" to pre-download all data layers (plus optional terrain DEM & vegetation) for offline use; cache status now shows storage used vs. quota, and Hillshade/Parcels were added to the map-tile download.',
      'Removed the unused "Optional API keys" field from Config (live NOTAMs/TFRs use the data proxy).',
      'Forest-service & BLM layers load through the data proxy — redeploy your Cloudflare Worker (tools/canopy-proxy) to enable them.',
    ],
  },
  {
    version: '2026.06.20-e',
    date: '2026-06-20',
    changes: [
      'Added a "setup guide" link in Config → Data Sources → Data proxy URL that opens step-by-step instructions and code on GitHub for deploying your own free Cloudflare Worker data proxy.',
    ],
  },
  {
    version: '2026.06.20-d',
    date: '2026-06-20',
    changes: [
      'Added an in-app changelog: a "What\'s New" dialog now appears the first time you open the app after an update, with a link to the full changelog on GitHub.',
      'Fixed "Check for Updates" so it accurately detects a newer version and prompts you to reload, instead of always reporting "up to date".',
    ],
  },
  {
    version: '2026.06.20-c',
    date: '2026-06-20',
    changes: [
      'Moved the diagnostics report from an automatic popup to a "View Diagnostics Report" button in Config → App Version.',
    ],
  },
  {
    version: '2026.06.20-b',
    date: '2026-06-20',
    changes: [
      'Removed the Flight Plan Suggestion and Other Aircraft sections from the Ops tab.',
      'Removed the Training Mode and Audit Trail sections from the Config tab.',
    ],
  },
];

// --- Math Utilities ---

function lerp(a, b, t) { return a + (b - a) * t; }

// Compass-bearing interpolation along the SHORTER arc, result in [0, 360).
// Plain lerp(350, 10) swings through south (a 340° turn) and fakes a huge
// directional shear. Exactly opposite bearings (Δ = 180°) turn counter-clockwise.
function lerpBearing(a, b, t) {
  a = ((a % 360) + 360) % 360;
  b = ((b % 360) + 360) % 360;
  const delta = ((b - a + 540) % 360) - 180;
  return (((a + t * delta) % 360) + 360) % 360;
}

function degToCompass(d) {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(((d%360)+360)%360/22.5)%16];
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371, dLat = (lat2-lat1)*Math.PI/180, dLon = (lon2-lon1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// --- Weather Code Lookup ---

function wmoCodeToText(code) {
  const codes = {0:'Clear',1:'Mainly Clear',2:'Partly Cloudy',3:'Overcast',45:'Fog',48:'Rime Fog',
    51:'Light Drizzle',53:'Drizzle',55:'Heavy Drizzle',61:'Light Rain',63:'Rain',65:'Heavy Rain',
    71:'Light Snow',73:'Snow',75:'Heavy Snow',77:'Snow Grains',80:'Rain Showers',81:'Mod Rain Showers',
    82:'Heavy Rain Showers',85:'Snow Showers',86:'Heavy Snow Showers',95:'Thunderstorm',96:'T-Storm w/ Hail',99:'Severe T-Storm'};
  return codes[code] || `WMO ${code}`;
}

// --- Astronomical Calculations ---

function calcSunPosition(lat, lng, date) {
  const now = date || new Date();
  const jd = now.getTime()/86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.460 + 0.9856474*n) % 360;
  const g = ((357.528 + 0.9856003*n) % 360) * Math.PI/180;
  const lambda = (L + 1.915*Math.sin(g) + 0.020*Math.sin(2*g)) * Math.PI/180;
  const epsilon = 23.439 * Math.PI/180;
  const ra = Math.atan2(Math.cos(epsilon)*Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(epsilon)*Math.sin(lambda));
  const gmst = (280.46061837 + 360.98564736629*(jd-2451545.0)) % 360;
  const ha = ((gmst + lng) * Math.PI/180 - ra);
  const latR = lat * Math.PI/180;
  const el = Math.asin(Math.sin(latR)*Math.sin(dec) + Math.cos(latR)*Math.cos(dec)*Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.cos(latR)*Math.tan(dec)-Math.sin(latR)*Math.cos(ha));
  return { elevation: el*180/Math.PI, azimuth: ((az*180/Math.PI)+360)%360 };
}

// Truncated Meeus (ch. 47) lunar position → alt/az, ~1° accuracy — plenty
// for lighting and planning. Same return shape as calcSunPosition.
function calcMoonPosition(lat, lng, date) {
  const now = date || new Date();
  const jd = now.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const rad = Math.PI / 180;
  const Lp = (218.3164477 + 481267.88123421 * T) % 360; // mean longitude
  const D = (297.8501921 + 445267.1114034 * T) % 360;   // mean elongation
  const M = (357.5291092 + 35999.0502909 * T) % 360;    // sun mean anomaly
  const Mp = (134.9633964 + 477198.8675055 * T) % 360;  // moon mean anomaly
  const F = (93.2720950 + 483202.0175233 * T) % 360;    // argument of latitude
  const lon = Lp
    + 6.288774 * Math.sin(Mp * rad)
    + 1.274027 * Math.sin((2 * D - Mp) * rad)
    + 0.658314 * Math.sin(2 * D * rad)
    + 0.213618 * Math.sin(2 * Mp * rad)
    - 0.185116 * Math.sin(M * rad)
    - 0.114332 * Math.sin(2 * F * rad);
  const beta =
    5.128122 * Math.sin(F * rad)
    + 0.280602 * Math.sin((Mp + F) * rad)
    + 0.277693 * Math.sin((Mp - F) * rad);
  const eps = 23.439 * rad;
  const lonR = lon * rad, betaR = beta * rad;
  const ra = Math.atan2(Math.sin(lonR) * Math.cos(eps) - Math.tan(betaR) * Math.sin(eps), Math.cos(lonR));
  const dec = Math.asin(Math.sin(betaR) * Math.cos(eps) + Math.cos(betaR) * Math.sin(eps) * Math.sin(lonR));
  const gmst = (280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360;
  const ha = (gmst + lng) * rad - ra;
  const latR = lat * rad;
  const el = Math.asin(Math.sin(latR) * Math.sin(dec) + Math.cos(latR) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.cos(latR) * Math.tan(dec) - Math.sin(latR) * Math.cos(ha));
  return { elevation: el / rad, azimuth: ((az / rad) + 360) % 360 };
}

// Az/el (deg) → unit vector in the local ENU frame (x=east, y=north, z=up),
// pointing FROM the scene TOWARD the light source.
function lightVecENU(azimuthDeg, elevationDeg) {
  const az = azimuthDeg * Math.PI / 180, el = elevationDeg * Math.PI / 180;
  return [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
}

// Scene lighting for the 3D view at a time+place: sun when up, else the
// moon dimmed by its phase illumination (night ops), else a flat overhead
// ambient so nothing goes black. diffuse/ambient are Lambert terms:
// brightness = ambient + diffuse * max(0, N·L), clamped to 1.
function lightForTime(lat, lng, date) {
  const sun = calcSunPosition(lat, lng, date);
  if (sun.elevation > 0) {
    return { source: 'sun', dir: lightVecENU(sun.azimuth, sun.elevation), diffuse: 0.6, ambient: 0.45 };
  }
  const moon = calcMoonPosition(lat, lng, date);
  if (moon.elevation > 0) {
    const illum = calcMoonPhase(date).illumination / 100;
    return { source: 'moon', dir: lightVecENU(moon.azimuth, moon.elevation), diffuse: 0.2 + 0.3 * illum, ambient: 0.35 };
  }
  return { source: 'ambient', dir: [0, 0, 1], diffuse: 0.15, ambient: 0.4 };
}

// Scene light → MapLibre hillshade paint params for the terrain: the
// illumination direction is the light's azimuth, and the shading strength
// grows as the light drops toward the horizon (low sun/moon = long-shadow
// contrast, overhead sun = subtle). Moonlight shades at reduced strength;
// no light up = faint default-direction relief so terrain never goes flat.
function hillshadeParams(light) {
  if (!light || light.source === 'ambient' || !light.dir) {
    return { azimuth: 335, exaggeration: 0.15 };
  }
  const azimuth = (Math.atan2(light.dir[0], light.dir[1]) * 180 / Math.PI + 360) % 360;
  const sinEl = Math.max(0, Math.min(1, light.dir[2]));
  let exaggeration = 0.25 + 0.55 * (1 - sinEl);
  if (light.source === 'moon') exaggeration *= 0.6;
  return { azimuth, exaggeration: Math.round(exaggeration * 100) / 100 };
}

function calcMoonPhase(date) {
  const now = date || new Date();
  // UTC Julian Day straight from the instant (as calcSunPosition does). The old
  // calendar formula lacked the Gregorian correction (+13 days, phase ~inverted)
  // and read the device-local date.
  const SYN = 29.530588853;
  const jd = now.getTime() / 86400000 + 2440587.5;
  // Reference new moon 2000-01-06 18:14 UTC (JD 2451550.26); wrap into [0, SYN).
  const daysSinceNew = (((jd - 2451550.26) % SYN) + SYN) % SYN;
  const phase = daysSinceNew / SYN;
  const illum = Math.round((1 - Math.cos(phase * 2 * Math.PI)) / 2 * 100);
  const names = ['New Moon','Waxing Crescent','First Quarter','Waxing Gibbous','Full Moon','Waning Gibbous','Last Quarter','Waning Crescent'];
  const idx = Math.round(phase * 8) % 8;
  return { name: names[idx], illumination: illum, phase };
}

// --- Wire Hazard Name Builder ---

function wireHazardName(tags, cat) {
  if (cat === 'power_line') {
    const parts = [];
    if (tags.voltage) { const v = parseInt(tags.voltage, 10); parts.push(Number.isFinite(v) ? Math.round(v / 1000) + 'kV' : String(tags.voltage)); }
    if (tags.operator) parts.push(tags.operator);
    if (tags.ref) parts.push('Ref: ' + tags.ref);
    return parts.join(' — ') || 'Transmission Line';
  }
  if (cat === 'power_minor_line') {
    const parts = [];
    if (tags.voltage) parts.push(tags.voltage + 'V');
    if (tags.operator) parts.push(tags.operator);
    return parts.join(' — ') || 'Distribution Line';
  }
  if (cat === 'power_cable') return 'Power Cable (' + (tags.location || 'overhead') + ')';
  if (cat === 'telecom_line') return [tags.operator, tags['telecom:medium']].filter(Boolean).join(' — ') || 'Telecom Line';
  if (cat === 'aerialway') {
    const type = (tags.aerialway || '').replace(/_/g, ' ');
    return tags.name ? `${tags.name} (${type})` : type || 'Aerialway';
  }
  return '';
}

// --- OSM height tag parsing ---
// OSM height values default to meters but may carry a unit suffix
// ("164 ft", "164'", "50 m"). Returns meters, or null for missing/zero/
// negative/unparseable values so callers can distinguish "unknown".
function parseHeightToMeters(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return isFinite(raw) && raw > 0 ? raw : null;
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*(m|meters?|metres?|ft|feet|foot|')?\.?$/);
  if (!m) return null;
  const val = parseFloat(m[1]);
  if (!isFinite(val) || val <= 0) return null;
  const unit = m[2] || 'm';
  if (unit === 'ft' || unit === 'feet' || unit === 'foot' || unit === "'") return val * 0.3048;
  return val;
}

// Tower height from OSM tags: `height` wins over `tower:height` over
// `est_height`. Returns { heightFt, raw } or null when no tag parses.
function osmTowerHeightFt(tags) {
  if (!tags) return null;
  for (const key of ['height', 'tower:height', 'est_height']) {
    const meters = parseHeightToMeters(tags[key]);
    if (meters !== null) return { heightFt: Math.round(meters * 3.28084), raw: String(tags[key]).trim() };
  }
  return null;
}

// --- Changelog markdown parser (update-available modal) ---
// Parses the CHANGELOG.md that build.js generates (`## v<version> — <date>`
// headers with `- <change>` items) back into entry objects. Used to show the
// DEPLOYED version's release notes before reloading — the running app's own
// CHANGELOG_ENTRIES are stale by definition when an update is available.
// Returns entries newer than sinceVersion (stops when it reaches it).
function parseChangelogMd(md, sinceVersion) {
  const entries = [];
  let cur = null;
  for (const raw of String(md || '').split(/\r?\n/)) {
    const h = raw.match(/^##\s+v(\S+)(?:\s+—\s+(\S+))?\s*$/);
    if (h) {
      if (sinceVersion && h[1] === sinceVersion) break;
      cur = { version: h[1], date: h[2] || '', changes: [] };
      entries.push(cur);
      continue;
    }
    const item = raw.match(/^-\s+(.*\S)\s*$/);
    if (item && cur) cur.changes.push(item[1]);
  }
  return entries;
}

// --- OSM Named Trails (Overpass) ---
// Named foot/offroad routes from OpenStreetMap. Ways only (route relations are
// out of scope); `out geom` returns each way's geometry inline, so no node-join
// pass is needed.

const TRAIL_HIGHWAY_TYPES = ['path', 'footway', 'track', 'bridleway', 'cycleway'];

// bbox: "south,west,north,east" string (same shape the app builds elsewhere).
function buildTrailsOverpassQuery(bbox) {
  return `[out:json][timeout:45];(`
    + `way["highway"~"^(${TRAIL_HIGHWAY_TYPES.join('|')})$"]["name"](${bbox});`
    + `);out geom tags;`;
}

// Overpass `out geom` JSON -> neutral trail records:
//   [{ id, name, type, surface, sacScale, coords: [[lat,lng],...] }]
// Drops unnamed ways, non-ways, non-trail highway types, and degenerate
// geometry (< 2 points).
function parseOverpassTrails(data) {
  const out = [];
  ((data && data.elements) || []).forEach(el => {
    if (el.type !== 'way' || !el.tags || !el.tags.name) return;
    if (TRAIL_HIGHWAY_TYPES.indexOf(el.tags.highway) === -1) return;
    const coords = (el.geometry || [])
      .filter(p => p && p.lat != null && p.lon != null)
      .map(p => [p.lat, p.lon]);
    if (coords.length < 2) return;
    out.push({
      id: el.id,
      name: el.tags.name,
      type: el.tags.highway || '',
      surface: el.tags.surface || null,
      sacScale: el.tags.sac_scale || null,
      coords,
    });
  });
  return out;
}

function trailTypeLabel(type) {
  const m = {
    path: 'Trail (path)', footway: 'Footpath', track: 'Track / 4WD',
    bridleway: 'Bridleway', cycleway: 'Cycleway',
  };
  return m[type] || 'Trail';
}

// --- FAA Digital Obstacle File (DOF) helpers ---
// The DOF is the FAA's authoritative man-made obstacle database. Each record
// carries a verified height (AGL/AMSL), a structure type code, lighting and
// marking status, and a verified/unverified flag. CAUTION: the DOF is NOT a
// complete low-altitude inventory — below ~200' AGL away from airports it is
// intentionally sparse, so absence of an obstacle is not proof of clear air.

// DOF lighting codes -> short description (per DOF_README).
const DOF_LIGHTING = {
  R: 'Red', D: 'Med strobe + red', H: 'High strobe + red', M: 'Med strobe',
  S: 'High strobe', F: 'Flood', C: 'Dual med catenary', W: 'Synced red',
  L: 'Lighted (type unknown)', N: 'None', U: 'Unknown',
};
function obstacleLighting(code) {
  const c = (code || '').toString().trim().toUpperCase();
  return DOF_LIGHTING[c] || 'Unknown';
}

// Marker color by height above ground (ft AGL), relative to the drone band:
// tall structures that reach well into the band are red, mid-height amber,
// low yellow, unknown gray.
function obstacleMarkerColor(aglFt) {
  const agl = Number(aglFt);
  if (!isFinite(agl) || agl <= 0) return '#9ca3af';
  if (agl >= 200) return '#ef4444';
  if (agl >= 100) return '#f59e0b';
  return '#facc15';
}

// Title-case the all-caps DOF type code, preserving separators and short
// acronym segments (e.g. "T-L TOWER" -> "T-L Tower", "SOLAR PANELS" ->
// "Solar Panels"). Only alphabetic runs are recased so hyphens/spaces survive.
function obstacleLabel(props) {
  const p = props || {};
  const type = (p.Type_Code || p.TYPE_CODE || 'Obstacle').toString().trim() || 'Obstacle';
  return type.replace(/[A-Za-z]+/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

// Summarize an array of DOF features (GeoJSON Features or raw property objects)
// for the panel + assessment. aglCeiling = drone max AGL (default 400').
function summarizeObstacles(features, aglCeiling) {
  const ceiling = Number(aglCeiling) > 0 ? Number(aglCeiling) : 400;
  const list = (features || [])
    .map(f => (f && f.properties) ? f.properties : f)
    .filter(Boolean);
  let total = 0, maxAgl = 0, maxAmsl = 0, tallCount = 0, unverified = 0, unlit = 0;
  let tallestType = null;
  const byType = {};
  for (const p of list) {
    total++;
    const agl = Number(p.AGL);
    const amsl = Number(p.AMSL);
    if (isFinite(agl)) {
      if (agl > maxAgl) { maxAgl = agl; tallestType = p.Type_Code || p.TYPE_CODE || null; }
      if (agl >= 200) tallCount++;
    }
    if (isFinite(amsl) && amsl > maxAmsl) maxAmsl = amsl;
    if ((p.Verified || p.VERIFIED || '').toString().trim().toUpperCase() === 'U') unverified++;
    const lt = (p.Lighting || p.LIGHTING || '').toString().trim().toUpperCase();
    if (lt === '' || lt === 'N' || lt === 'U') unlit++;
    const type = (p.Type_Code || p.TYPE_CODE || 'UNKNOWN').toString().trim().toUpperCase();
    byType[type] = (byType[type] || 0) + 1;
  }
  return { total, maxAgl, maxAmsl, tallCount, unverified, unlit, byType, tallestType, ceiling };
}

// Panel/assessment hazard level from an obstacle summary. Red when any tall
// (>=200' AGL) structure is present, amber for shorter obstacles, green when
// the DOF returned none (NOT a guarantee of clear airspace — see caveat above).
function obstacleHazardLevel(summary) {
  if (!summary || !summary.total) return 'green';
  if (summary.tallCount > 0) return 'red';
  return 'amber';
}

// --- Default Risk Thresholds ---

// Values assumed when a reading is MISSING, for the Ops battery / swap
// estimates. Each sits inside the WORST band of calcBatteryDerating (below
// freezing → 70%; above 8,000 ft → 75%), like OPS_UNKNOWN_WIND_MPH for wind,
// so an unknown input shortens the flight time and swap radius instead of
// flattering them (65 °F / 1,500 ft used to give 100%). Anything that falls
// back to one must SAY so — an Ops cell note plus an assessment advisory. The
// assessment never runs a cold/heat/elevation gate on an assumed value.
const ASSUMED_TEMP_F = 20;
const ASSUMED_ELEV_FT = 9000;

// A profile is one flat object holding BOTH the aircraft specs and the
// environmental gates, so picking a drone profile sets every threshold at once.
// Existing keys keep their names/defaults (back-compat with saved profiles & tests);
// new keys are additive and default to current behavior when absent.
const DEFAULT_THRESHOLDS = {
  name: 'Default',
  model: 'Default / generic',
  // --- Aircraft (overridden per drone profile) ---
  maxWindTol: 27,        // mph — sustained-wind NO-GO (airframe rated max wind resistance)
  windCaution: 15,       // mph — sustained-wind CAUTION (drone profiles use ~0.65× rated)
  gustMargin: 5,         // mph — gust NO-GO = maxWindTol + this
  flightTime: 38,        // min — nominal endurance (battery-derating baseline)
  serviceCeiling: 16404, // ft MSL — max takeoff altitude (info + approaching-ceiling gate)
  maxSpeed: 47,          // mph — airframe max horizontal speed (info vs Part 107 100 mph)
  // --- Weather (Part 107 / SOP) ---
  visNoGo: 1,            // statute miles — below this = NO-GO
  visCaution: 5,         // statute miles — below this = CAUTION (Part 107 §107.51 min is 3 sm)
  precipNoGo: 60,        // percent — above this = NO-GO
  precipCaution: 30,     // percent — above this = CAUTION
  tempCaution: 35,       // °F — below this = CAUTION (cold-battery margin)
  tempColdNoGo: 14,      // °F — below this = NO-GO (airframe operating minimum)
  tempHotCaution: 95,    // °F — above this = CAUTION (heat stress)
  tempHotNoGo: 104,      // °F — above this = NO-GO (airframe operating maximum)
  weatherCodeNoGo: 95,   // WMO code — at or above = NO-GO (thunderstorm)
  cloudClearanceFt: 500, // ft — required vertical clearance below clouds (Part 107 §107.51(c))
  // --- Terrain / Ops ---
  elevCaution: 6000,     // ft MSL — terrain elevation CAUTION
  densAltCaution: 5000,  // ft — density altitude CAUTION
  densAltNoGo: 9000,     // ft — density altitude NO-GO
  ceilingMarginFt: 1500, // ft — CAUTION when takeoff elev within this of serviceCeiling
  maxAltAGL: 400,        // ft AGL — Part 107 §107.51(b) operating ceiling
  // --- GNSS / Air quality / Fire ---
  kpCaution: 5,          // Kp index — at or above = CAUTION (GNSS degradation)
  aqiCaution: 150,       // US AQI — at or above = CAUTION (unhealthy / wildfire smoke)
  aqiNoGo: 250,          // US AQI — at or above = NO-GO (hazardous)
  fireCautionNm: 30,     // nm — active fire within this = CAUTION
  fireNoGoNm: 10,        // nm — active fire within this = NO-GO
};

// Built-in aircraft profiles for commonly-flown SAR/DJI airframes.
// Wind NO-GO (maxWindTol) = manufacturer rated max wind resistance (mph);
// Wind CAUTION (windCaution) = round(0.65 × rated). tempColdNoGo / tempHotNoGo =
// published operating-temperature range. serviceCeiling = manufacturer max takeoff
// altitude (ft MSL). Environmental gates inherit DEFAULT_THRESHOLDS. Numbers are
// from manufacturer spec pages (researched 2026-06; see CLAUDE.md history) — verify
// against the current spec sheet before relying on them operationally.
const DRONE_PROFILES = [
  { ...DEFAULT_THRESHOLDS, name: 'DJI Matrice 300 RTK', model: 'DJI Matrice 300 RTK', maxWindTol: 27, windCaution: 17, flightTime: 55, serviceCeiling: 22966, maxSpeed: 51, tempColdNoGo: -4, tempHotNoGo: 122 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Matrice 350 RTK', model: 'DJI Matrice 350 RTK', maxWindTol: 27, windCaution: 17, flightTime: 55, serviceCeiling: 22966, maxSpeed: 51, tempColdNoGo: -4, tempHotNoGo: 122 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Matrice 30T', model: 'DJI Matrice 30T', maxWindTol: 27, windCaution: 17, flightTime: 41, serviceCeiling: 22966, maxSpeed: 51, tempColdNoGo: -4, tempHotNoGo: 122 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Matrice 4T', model: 'DJI Matrice 4T', maxWindTol: 27, windCaution: 17, flightTime: 49, serviceCeiling: 19686, maxSpeed: 47, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Matrice 4TD', model: 'DJI Matrice 4TD', maxWindTol: 27, windCaution: 17, flightTime: 54, serviceCeiling: 21326, maxSpeed: 47, tempColdNoGo: -4, tempHotNoGo: 122 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Mavic 3T', model: 'DJI Mavic 3T', maxWindTol: 27, windCaution: 17, flightTime: 45, serviceCeiling: 19685, maxSpeed: 47, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'Skydio X10', model: 'Skydio X10', maxWindTol: 28, windCaution: 18, flightTime: 40, serviceCeiling: 15000, maxSpeed: 45, tempColdNoGo: -4, tempHotNoGo: 113 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Neo', model: 'DJI Neo', maxWindTol: 18, windCaution: 12, flightTime: 18, serviceCeiling: 6562, maxSpeed: 36, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Neo 2 (unreleased — uses DJI Neo specs)', model: 'DJI Neo 2', maxWindTol: 18, windCaution: 12, flightTime: 18, serviceCeiling: 6562, maxSpeed: 36, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Avata', model: 'DJI Avata', maxWindTol: 24, windCaution: 16, flightTime: 18, serviceCeiling: 16404, maxSpeed: 60, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Avata 2', model: 'DJI Avata 2', maxWindTol: 24, windCaution: 16, flightTime: 23, serviceCeiling: 16404, maxSpeed: 60, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Avata 360 (unreleased — uses Avata 2 specs)', model: 'DJI Avata 360', maxWindTol: 24, windCaution: 16, flightTime: 23, serviceCeiling: 16404, maxSpeed: 60, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Mini 3 Pro', model: 'DJI Mini 3 Pro', maxWindTol: 24, windCaution: 16, flightTime: 34, serviceCeiling: 13124, maxSpeed: 36, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Mini 4 Pro', model: 'DJI Mini 4 Pro', maxWindTol: 24, windCaution: 16, flightTime: 34, serviceCeiling: 13123, maxSpeed: 36, tempColdNoGo: 14, tempHotNoGo: 104 },
  { ...DEFAULT_THRESHOLDS, name: 'DJI Mini 5 Pro', model: 'DJI Mini 5 Pro', maxWindTol: 27, windCaution: 17, flightTime: 36, serviceCeiling: 19685, maxSpeed: 40, tempColdNoGo: 14, tempHotNoGo: 104 },
];

// --- Hourly weather snapshot ---
// Build a weather object shaped like the Open-Meteo `current` object but for a
// chosen forecast hour, so the data panel can render any timeline hour with the
// same render/compute functions. Starts from `current` (so non-hourly scalars are
// always present) and overrides every field that has an hourly array at idx.
// Returns the live `current` object when no hourly data is available. idx is
// clamped to [0, min(24, time.length)-1]. Adds _idx / _isNow / _time metadata.
const WX_HOURLY_FIELDS = [
  'temperature_2m', 'dew_point_2m', 'apparent_temperature', 'relative_humidity_2m',
  'surface_pressure', 'visibility', 'uv_index', 'cloud_cover', 'weather_code',
  'freezing_level_height',
  'precipitation_probability', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
  'wind_speed_80m', 'wind_speed_120m', 'wind_speed_180m',
  'wind_direction_80m', 'wind_direction_120m', 'wind_direction_180m', 'is_day',
];
function wxAtHour(hourly, idx, current) {
  current = current || {};
  if (!hourly || !hourly.time || !hourly.time.length) {
    return Object.assign({}, current, { _idx: 0, _isNow: true, _time: null });
  }
  const n = Math.min(24, hourly.time.length);
  const i = Math.max(0, Math.min(n - 1, Math.round(Number(idx) || 0)));
  const snap = Object.assign({}, current);
  WX_HOURLY_FIELDS.forEach(f => {
    const arr = hourly[f];
    if (Array.isArray(arr) && arr[i] != null) snap[f] = arr[i];
    // A FUTURE hour the forecast left null is unavailable — it must not
    // inherit NOW's observed value (fog clearing, calm wind, ...).
    else if (Array.isArray(arr) && i > 0) snap[f] = null;
  });
  snap._idx = i;
  snap._isNow = (i === 0);
  snap._time = hourly.time[i];
  return snap;
}

// Kp index for a given time from the SWPC 3-hourly forecast rows [{t, kp}] (t in
// ms epoch). Returns the kp of the row nearest in time (matching the app's
// "closest to now" selection); null when there are no rows.
function kpAtTime(rows, dateMs) {
  if (!Array.isArray(rows) || !rows.length) return null;
  let best = null, bestDiff = Infinity;
  for (const r of rows) {
    if (!r || r.t == null || r.kp == null) continue;
    const diff = Math.abs(dateMs - r.t);
    if (diff < bestDiff) { bestDiff = diff; best = r; }
  }
  return best ? best.kp : null;
}

// --- The hour being viewed ---
// Everything that names the time-bar hour reads this one description, so the
// status strip, banner, time bar, radar and briefings can never disagree about
// which time they show. times: hourly ISO/ms list; idx: 0 = NOW.
// Returns { forecast, idx, ms, offset ('NOW' | '+5h'), clock ('Thu 1:00 PM'),
// zoned (with the zone), hour ('1 PM'), past (that hour is already over: the
// forecast on screen is old) }.
function viewedTimeInfo(times, idx, opts) {
  const o = opts || {};
  const i = Math.round(Number(idx) || 0);
  if (i <= 0) return { forecast: false, idx: 0, ms: null, offset: 'NOW', clock: '', zoned: '', hour: '', past: false };
  const ms = times && times[i] != null ? new Date(times[i]).getTime() : NaN;
  const ok = Number.isFinite(ms);
  const fmt = f => {
    if (!ok) return 'time unknown';
    const base = Object.assign({ hour12: true }, f);
    try { return new Date(ms).toLocaleString('en-US', Object.assign({ timeZone: o.tz }, base)).replace(/,/g, ''); }
    catch (_) { return new Date(ms).toLocaleString('en-US', base).replace(/,/g, ''); }
  };
  return {
    forecast: true, idx: i, ms: ok ? ms : null, offset: `+${i}h`,
    clock: fmt({ weekday: 'short', hour: 'numeric', minute: '2-digit' }),
    zoned: fmt({ weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
    hour: fmt({ hour: 'numeric' }),
    past: ok && ms + 3600 * 1000 <= (o.nowMs == null ? Date.now() : o.nowMs),
  };
}

// The hourly air-quality forecast entry covering `ms`, or null when the
// forecast does not reach it. hourly: Open-Meteo arrays, time in unix seconds.
function aqiEntryAt(hourly, ms) {
  if (!hourly || !Array.isArray(hourly.time) || !Number.isFinite(ms)) return null;
  let best = -1, bestD = Infinity;
  hourly.time.forEach((t, i) => {
    const tMs = typeof t === 'number' ? t * 1000 : NaN;
    const d = Math.abs(tMs - ms);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best < 0 || bestD > 45 * 60 * 1000) return null;
  const at = k => { const v = Array.isArray(hourly[k]) ? hourly[k][best] : null; return v == null || !Number.isFinite(Number(v)) ? null : Number(v); };
  return { us_aqi: at('us_aqi'), pm2_5: at('pm2_5'), pm10: at('pm10'), ozone: at('ozone') };
}

// Where a weather alert stands at `ms`: 'active', 'upcoming' (onset later) or
// 'ended'. Only a stated event end can end it: with no `ends`, it counts.
function alertPhaseAt(alert, ms) {
  const onset = alert && alert.onset ? Date.parse(alert.onset) : NaN;
  const ends = alert && alert.ends ? Date.parse(alert.ends) : NaN;
  if (Number.isFinite(ends) && ms >= ends) return 'ended';
  if (Number.isFinite(onset) && ms < onset) return 'upcoming';
  return 'active';
}

// --- NOAA space weather scales (SWPC noaa-scales.json) ---
// Keys: "0" = observed now, "-1" = the past 24 h, "1".."3" = one forecast per
// UTC day. Values arrive as strings, null where a field does not apply.
// R = flare radio blackout, S = solar radiation storm, G = geomagnetic storm.
// Returns { observed: {r, s, g}, days: [{ date, rMinor, rMajor, sProb, g }] },
// or null when the body is not usable (never "no flares").
function parseSwpcScales(json) {
  if (!json || typeof json !== 'object' || !json['0'] || !json['0'].R) return null;
  const num = v => (v == null || v === '' || !Number.isFinite(Number(v))) ? null : Number(v);
  const o = json['0'];
  const observed = { r: num(o.R && o.R.Scale), s: num(o.S && o.S.Scale), g: num(o.G && o.G.Scale) };
  if (observed.r == null && observed.s == null) return null;
  const days = ['1', '2', '3'].map(k => json[k]).filter(d => d && /^\d{4}-\d{2}-\d{2}$/.test(d.DateStamp || '')).map(d => ({
    date: d.DateStamp,
    rMinor: num(d.R && d.R.MinorProb), rMajor: num(d.R && d.R.MajorProb),
    sProb: num(d.S && d.S.Prob), g: num(d.G && d.G.Scale),
  }));
  return { observed, days };
}

// SWPC's forecast for the UTC day containing `ms`, or null.
function swpcDayAt(scales, ms) {
  if (!scales || !Array.isArray(scales.days) || !Number.isFinite(ms)) return null;
  const key = new Date(ms).toISOString().slice(0, 10);
  return scales.days.find(d => d.date === key) || null;
}

// When a flare is worth an advisory: any blackout or S2+ radiation storm in
// progress now; for a forecast hour, SWPC's chance for that UTC day at or above
// these. Flares act on the sunlit side of the Earth, so a night hour carries
// no flare-forecast advisory.
const FLARE_MINOR_PROB_PCT = 50; // R1-R2
const FLARE_MAJOR_PROB_PCT = 10; // R3 and up
function solarFlareAdvisories(scales, opts) {
  const o = opts || {};
  const out = [];
  if (!scales) return out;
  if (!o.forecast) {
    const r = scales.observed.r, s = scales.observed.s;
    if (r >= 1) out.push(`Solar flare radio blackout R${r} in progress — HF radio degraded${r >= 4 ? ', GNSS errors likely' : ', watch GNSS'}`);
    if (s >= 2) out.push(`Solar radiation storm S${s} in progress — GNSS and satellite links may degrade`);
    return out;
  }
  const d = swpcDayAt(scales, o.ms);
  if (!d || o.sunlit === false) return out;
  const major = d.rMajor != null && d.rMajor >= FLARE_MAJOR_PROB_PCT;
  const minor = d.rMinor != null && d.rMinor >= FLARE_MINOR_PROB_PCT;
  if (major || minor) {
    out.push(`Solar flares possible (R1-R2 ${d.rMinor == null ? '?' : d.rMinor}%, R3+ ${d.rMajor == null ? '?' : d.rMajor}% that UTC day) — HF radio and GNSS may degrade`);
  }
  return out;
}

// --- HRRR forecast radar (NOAA model, tiles by the Iowa Environmental Mesonet) ---
// Simulated reflectivity with precipitation type, 3 km, lower 48 only: one
// frame every 15 minutes out to 18 hours from the model run. Each minute's
// metadata names the run it came from; the tile URL then pins that run, so a
// frame can never silently change to another time.
const HRRR_META_URL = 'https://mesonet.agron.iastate.edu/data/gis/images/4326/hrrr/refp_';
const HRRR_TILE_URL = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFP-F';
const HRRR_MAX_MINUTE = 1080;
const HRRR_STEP_MIN = 15;
const HRRR_TILE_MAX_ZOOM = 8;
function hrrrMetaUrl(minute) { return `${HRRR_META_URL}${String(minute).padStart(4, '0')}.json`; }
function hrrrTileUrl(initMs, minute) {
  const run = new Date(initMs).toISOString().slice(0, 16).replace(/[-T:]/g, '');
  return `${HRRR_TILE_URL}${String(minute).padStart(4, '0')}-${run}/{z}/{x}/{y}.png`;
}
// Frame metadata → { initMs, minute, validMs }, or null when unusable.
function parseHrrrMeta(json) {
  if (!json) return null;
  const initMs = Date.parse(json.model_init_utc);
  const minute = Number(json.forecast_minute);
  if (!Number.isFinite(initMs) || !Number.isFinite(minute)) return null;
  return { initMs, minute, validMs: initMs + minute * 60000 };
}
// Forecast minute of the frame nearest `targetMs` in a run, or null when the
// run does not reach it.
function hrrrMinuteFor(initMs, targetMs) {
  const m = Math.round((targetMs - initMs) / 60000 / HRRR_STEP_MIN) * HRRR_STEP_MIN;
  return m >= 0 && m <= HRRR_MAX_MINUTE ? m : null;
}
// Inside the model's lower-48 domain? (Its east and west edges lean outward
// going north.)
function hrrrCovers(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 21.5 || lat > 50) return false;
  const lean = (Math.min(lat, 47.8) - 21.1) * 0.427;
  return lng >= -122.7 - lean && lng <= -72.3 + lean;
}
// Legend stops as the tiles are drawn (light → heavy, 5 to 55 dBZ).
const HRRR_LEGEND = {
  rain: ['#d6efd0', '#a0d99b', '#5ab769', '#228a44', '#006c2c', '#00441b', '#ffe81a', '#ffb700', '#ffa000'],
  snow: ['#b4dae6', '#81c0d5', '#3399bb', '#0073a2', '#004d88', '#001a66', '#8d003b', '#d81b6a', '#cd8bc2'],
  ice: ['#ffeee6', '#fc8a6a', '#ef3b2c', '#a50f15', '#67000d'],
};
function hrrrLegendGradient(kind) {
  return `linear-gradient(to right, ${(HRRR_LEGEND[kind] || HRRR_LEGEND.rain).join(', ')})`;
}

// --- Density Altitude ---

// `surfacePressureHPa` is STATION pressure (Open-Meteo `surface_pressure`),
// not sea-level pressure. Density altitude from the air-density ratio
// (NWS formula, dry air): σ = (P/1013.25)·(288.15/T_K), DA = 145442.16·(1−σ^0.234969).
// The old linear "(1013.25 − P) × 30 ft/hPa" sea-level rule understated
// mountain DA by 600–1,800 ft (the hPa-per-foot step shrinks with height).
function calcDensityAltitude(tempF, surfacePressureHPa) {
  const tempK = (tempF - 32) * 5/9 + 273.15;
  const sigma = (surfacePressureHPa / 1013.25) * (288.15 / tempK);
  return Math.round(145442.16 * (1 - Math.pow(sigma, 0.234969)));
}

// --- Battery Derating ---

function calcBatteryDerating(tempF, elevFt, maxWindMph) {
  const tempC = (tempF - 32) * 5/9;
  const tempFactor = tempC < 0 ? 0.70 : tempC < 5 ? 0.82 : tempC < 10 ? 0.90 : tempC > 35 ? 0.92 : 1.0;
  const altFactor = elevFt > 8000 ? 0.75 : elevFt > 6000 ? 0.82 : elevFt > 4000 ? 0.90 : elevFt > 2000 ? 0.95 : 1.0;
  const windFactor = maxWindMph > 25 ? 0.65 : maxWindMph > 20 ? 0.72 : maxWindMph > 15 ? 0.80 : maxWindMph > 10 ? 0.88 : 1.0;
  const combined = tempFactor * altFactor * windFactor;
  return { tempFactor, altFactor, windFactor, combined };
}

// --- Prop Icing Risk ---
// Quadcopter props can accrete ice even above freezing when air is near saturation —
// venturi/evaporative cooling on blade surfaces drops temperatures below ambient.
function assessPropIcing(tempF, dewF) {
  if (tempF == null) return { risk: 'No data', level: 'green', severity: 'none', reason: null };
  const t = Math.round(tempF);
  const hasDew = dewF != null && !Number.isNaN(dewF);
  const spread = hasDew ? Math.round(tempF - dewF) : null;

  if (hasDew && tempF <= 32 && spread <= 5) {
    return { risk: 'Likely', level: 'red', severity: 'nogo', reason: `${t}°F / ${spread}°F spread (freezing + saturated)` };
  }
  if (hasDew && tempF < 41 && spread <= 5) {
    return { risk: 'Possible', level: 'amber', severity: 'caution', reason: `${t}°F / ${spread}°F spread` };
  }
  if (tempF < 32) {
    return { risk: 'Possible', level: 'amber', severity: 'caution', reason: `${t}°F sub-freezing` };
  }
  return { risk: 'None', level: 'green', severity: 'none', reason: null };
}

// Precipitation type named by a WMO weather code ("snow", "freezing rain", …),
// or '' when the code is not precipitation.
function precipKindText(code) {
  const c = Number(code);
  if (code == null || !Number.isFinite(c)) return '';
  if (c === 56 || c === 57) return 'freezing drizzle';
  if (c >= 51 && c <= 55) return 'drizzle';
  if (c === 66 || c === 67) return 'freezing rain';
  if ((c >= 61 && c <= 65) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95 && c <= 99) return 'thunderstorm';
  return '';
}

// --- Risk Assessment ---

function assessRisk(wx, wind, elev, maxWindTol, thresholds) {
  const t = thresholds || DEFAULT_THRESHOLDS;
  // maxWindTol arg kept for back-compat; fall back to the profile value when omitted.
  const windTol = (maxWindTol != null) ? maxWindTol : (t.maxWindTol ?? 27);
  const gustMargin = t.gustMargin ?? 5;
  // Wind, like visibility below: only a real number counts. `?? 0` used to
  // turn missing wind into 0 mph calm, which passes every wind limit.
  const num = v => (v != null && Number.isFinite(Number(v))) ? Number(v) : null;
  const maxWind = num(wind && wind.maxWind);
  const maxGust = num(wind && wind.maxGust);
  const hasWind = maxWind != null, hasGust = maxGust != null;
  // Visibility (m → statute miles). `wx.visibility ? … : 99` used to treat a
  // reported ZERO as "missing" and substitute 99 mi, so fog dense enough to
  // read 0 m produced "All conditions nominal". Only null/undefined/NaN is
  // missing; missing is handled on its own below rather than assumed clear.
  const visRaw = wx.visibility;
  const hasVis = visRaw != null && Number.isFinite(Number(visRaw));
  const vis = hasVis ? Number(visRaw) / 1609.34 : null;
  // Temperature: missing falls back to ASSUMED_TEMP_F (which trips no cold or
  // heat gate), so it is reported below — never assumed silently.
  const hasTemp = num(wx.temperature_2m) != null;
  const temp = hasTemp ? num(wx.temperature_2m) : ASSUMED_TEMP_F;
  const precip = wx.precipitation_probability ?? 0;
  const weatherCode = wx.weather_code ?? 0;
  // Launch elevation: missing is UNAVAILABLE (it gates the service-ceiling
  // limit), not 0 ft — `?? 0` used to pass those checks silently.
  const hasElev = !!elev && num(elev.center) != null;
  const centerElev = hasElev ? num(elev.center) : 0;

  const issues = [];
  if ((hasWind && maxWind > windTol) || (hasGust && maxGust > windTol + gustMargin)) {
    issues.push(`Wind ${hasWind ? maxWind : '?'}/${hasGust ? maxGust : '?'}g exceeds limits`);
  }
  if (hasVis && vis < t.visNoGo) { issues.push(`Visibility ${vis.toFixed(1)} mi`); }
  const precipKind = precipKindText(wx.weather_code);
  const precipTxt = `Precip ${precip}%${precipKind ? ` (${precipKind})` : ''}`;
  if (precip > t.precipNoGo) { issues.push(precipTxt); }
  if (weatherCode >= t.weatherCodeNoGo) { issues.push('Thunderstorm activity'); }
  if (hasTemp && t.tempColdNoGo != null && temp < t.tempColdNoGo) { issues.push(`Temp ${Math.round(temp)}°F below aircraft limit`); }
  if (hasTemp && t.tempHotNoGo != null && temp > t.tempHotNoGo) { issues.push(`Temp ${Math.round(temp)}°F above aircraft limit`); }
  if (hasElev && t.serviceCeiling != null && centerElev > t.serviceCeiling) { issues.push(`Launch elev ${Math.round(centerElev)} ft above aircraft ceiling`); }

  const cautions = [];
  if (hasWind && maxWind > t.windCaution && maxWind <= windTol) { cautions.push('Elevated winds'); }
  if (hasVis && vis >= t.visNoGo && vis < t.visCaution) { cautions.push('Reduced visibility'); }
  // Unavailable weather is not the same as good weather: a Part 107 minimum
  // (3 SM, §107.51) that cannot be checked must not contribute to a GO.
  const unavailable = [];
  if (!hasVis) { unavailable.push('visibility'); cautions.push('Visibility unavailable — verify 3 SM minimum at launch'); }
  if (!hasWind) { unavailable.push('wind'); cautions.push(`Wind unavailable — verify sustained wind at launch is within ${windTol} mph limit`); }
  if (!hasGust) { unavailable.push('gust'); cautions.push(`Gust unavailable — verify gusts at launch are within ${windTol + gustMargin} mph limit`); }
  if (!hasTemp) {
    unavailable.push('temperature');
    cautions.push(`Temp missing, assuming ${ASSUMED_TEMP_F} °F (worst case) for flight-time estimates — cold/heat battery and prop-icing checks not verified`);
  }
  if (!hasElev) {
    unavailable.push('elevation');
    cautions.push(`Elevation missing, assuming ${ASSUMED_ELEV_FT.toLocaleString('en-US')} ft (worst case) for flight-time estimates — verify launch is below the aircraft service ceiling`
      + (t.serviceCeiling != null ? ` (${t.serviceCeiling.toLocaleString('en-US')} ft)` : ''));
  }
  if (precip > t.precipCaution && precip <= t.precipNoGo) { cautions.push(precipTxt); }
  // A forecast hour with no precipitation value was not forecast dry.
  if (wx._isNow === false && num(wx.precipitation_probability) == null) {
    unavailable.push('precipitation');
    cautions.push('Precipitation forecast unavailable for this hour');
  }
  if (hasTemp && temp < t.tempCaution && !(t.tempColdNoGo != null && temp < t.tempColdNoGo)) { cautions.push('Cold — battery impact'); }
  if (hasTemp && t.tempHotCaution != null && temp > t.tempHotCaution && !(t.tempHotNoGo != null && temp > t.tempHotNoGo)) { cautions.push('Heat — battery/motor stress'); }
  if (hasElev && centerElev > t.elevCaution) { cautions.push('High elevation'); }
  // Approaching the airframe's max takeoff altitude (e.g. small drones in high terrain)
  if (hasElev && t.serviceCeiling != null && t.ceilingMarginFt != null &&
      centerElev <= t.serviceCeiling && centerElev > t.serviceCeiling - t.ceilingMarginFt) {
    cautions.push('Near aircraft service ceiling');
  }
  // Density altitude (only when pressure is available so it stays inert in unit tests)
  if (wx.surface_pressure != null && wx.temperature_2m != null && typeof calcDensityAltitude === 'function') {
    const densAlt = calcDensityAltitude(temp, wx.surface_pressure);
    if (t.densAltNoGo != null && densAlt > t.densAltNoGo) { issues.push(`Density altitude ${densAlt} ft`); }
    else if (t.densAltCaution != null && densAlt > t.densAltCaution) { cautions.push(`High density altitude (${densAlt} ft)`); }
  }

  const icing = assessPropIcing(wx.temperature_2m, wx.dew_point_2m);
  if (icing.severity === 'nogo') { issues.push(`Prop icing — ${icing.reason}`); }
  else if (icing.severity === 'caution') { cautions.push(`Prop icing — ${icing.reason}`); }

  // Freezing level (0°C isotherm) within the flight envelope — icing aloft (advisory).
  // Guarded on presence so it stays inert where no freezing-level data is supplied.
  // Like the other elevation gates it needs a real launch elevation: 0 ft used
  // to miss icing aloft at a mountain launch (or invent it near sea level).
  if (wx.freezing_level_height != null && Number.isFinite(Number(wx.freezing_level_height))) {
    if (hasElev) {
      const fz = freezingLevelRisk(wx.freezing_level_height, centerElev, t.maxAltAGL);
      if (fz) cautions.push(`Freezing level — ${fz.reason}`);
    } else {
      const fzFt = Math.round(Number(wx.freezing_level_height) * 3.28084);
      cautions.push(`Freezing level ${fzFt.toLocaleString('en-US')} ft MSL — launch elevation unavailable, icing aloft not checked`);
    }
  }

  let level = 'GO', text = 'All conditions nominal for UAS operations';
  if (issues.length > 0) { level = 'NO-GO'; text = issues.join(' • '); }
  else if (cautions.length > 0) { level = 'CAUTION'; text = cautions.join(' • '); }

  return { level, text, issues, cautions, unavailable };
}

// Which Config → "Aircraft & SOP Profile" entry the assessment limits come
// from, for the line under the advisories. profile: the selected profile
// object (null = no selection, i.e. the generic defaults); defaults:
// DEFAULT_THRESHOLDS; active: the thresholds actually in force (profile +
// any hand-edited Config fields); keys: the threshold keys the Config fields
// set. `edited` is true when any field no longer matches the profile, so the
// line never names an aircraft whose numbers are not the ones being used.
function limitsProfileInfo(profile, defaults, active, keys) {
  const base = Object.assign({}, defaults || {}, profile || {});
  const name = (profile && (profile.name || profile.model)) || 'Default';
  const cur = active || {};
  const edited = (keys || []).some(k => {
    const a = Number(cur[k]), b = Number(base[k]);
    return Number.isFinite(a) && (!Number.isFinite(b) || Math.abs(a - b) > 1e-9);
  });
  return { name, isDefault: !profile, edited };
}

// Operator-facing rendering of an assessment WITHOUT a GO / CAUTION / NO-GO
// verdict. The banner names what was found and lists EVERY item — limits
// exceeded first, then advisories — and the Remote Pilot makes the call.
// `result.level` stays the internal enum for code paths and tests; it is
// never shown. Returns { label, cls, text, limits, advisories }:
//   label — badge text: "NOMINAL" | "N ADVISOR(Y|IES)" | "N LIMIT(S) EXCEEDED"
//   cls   — badge colour class (go / caution / nogo — CSS names, not shown)
//   text  — full listing; limits and advisories separated by " | Advisory: "
function assessmentDisplay(result) {
  // Deduplicated; an item already listed as a limit is not repeated as an advisory.
  const limits = [...new Set((result && result.issues) || [])];
  const advisories = [...new Set((result && result.cautions) || [])].filter(c => !limits.includes(c));
  const n = limits.length, m = advisories.length;
  let label, cls;
  if (n) { label = n + ' LIMIT' + (n > 1 ? 'S' : '') + ' EXCEEDED'; cls = 'nogo'; }
  else if (m) { label = m + ' ADVISOR' + (m > 1 ? 'IES' : 'Y'); cls = 'caution'; }
  else { label = 'NOMINAL'; cls = 'go'; }
  let text;
  if (!n && !m) text = 'All conditions nominal for UAS operations';
  else if (n && m) text = limits.join(' \u2022 ') + ' | Advisory: ' + advisories.join(' \u2022 ');
  else text = (n ? limits : advisories).join(' \u2022 ');
  return { label, cls, text, limits, advisories };
}

// --- Data-source status list (the DATA SOURCES panel under the advisories) ---
// Plain words for an HTTP status, so "HTTP 503" reads as something a pilot can
// act on. Unknown codes fall back to their class ("server error", …).
const HTTP_STATUS_MEANINGS = {
  400: 'bad request — the server rejected the query',
  401: 'not authorized — sign-in or key required',
  403: 'access refused — the server blocked the request',
  404: 'not found — no data at that address',
  405: 'request type not allowed',
  408: 'timed out — the server waited too long',
  409: 'conflict — try again',
  410: 'gone — the data was removed',
  413: 'request too large',
  414: 'request address too long',
  422: 'query not understood',
  429: 'rate limited — too many requests, wait and retry',
  451: 'blocked for legal reasons',
  499: 'request cancelled / token required',
  500: 'server error — the data service failed',
  501: 'not supported by the server',
  502: 'bad gateway — the upstream server failed',
  503: 'service unavailable — server down or overloaded',
  504: 'gateway timeout — the upstream server was too slow',
  520: 'unknown upstream error',
  521: 'upstream server is down',
  522: 'upstream connection timed out',
  524: 'upstream answer timed out',
};
function httpStatusMeaning(code) {
  const n = Number(code);
  if (!Number.isFinite(n)) return null;
  if (HTTP_STATUS_MEANINGS[n]) return HTTP_STATUS_MEANINGS[n];
  if (n >= 500 && n < 600) return 'server error';
  if (n >= 400 && n < 500) return 'request refused';
  if (n >= 300 && n < 400) return 'redirected — no data returned';
  return null;
}

// Short headline + detail for a failed source. `message` is the recorded error
// text (e.g. "3DEP HTTP 504; Open-Meteo elevation HTTP 502"), `status` an
// optional numeric HTTP status. Every "HTTP nnn" in the detail is annotated
// with its meaning; the headline names the FIRST cause found.
// Returns { headline, detail, codes }.
function describeSourceError(message, status) {
  const msg = String(message == null ? '' : message);
  const codes = [];
  const seen = new Set();
  const add = c => { const n = Number(c); if (Number.isFinite(n) && n >= 100 && n < 600 && !seen.has(n)) { seen.add(n); codes.push(n); } };
  if (status != null) add(status);
  const re = /\bHTTP\s*:?\s*(\d{3})\b/gi;
  let m;
  while ((m = re.exec(msg))) add(m[1]);
  const detail = msg.replace(/\bHTTP\s*:?\s*(\d{3})\b(?!\s*\()/gi, (all, c, off, str) => {
    const w = httpStatusMeaning(c);
    if (!w) return all;
    // Already inside parentheses ("…failed (HTTP 504)"): no nested pair.
    return str.charAt(off + all.length) === ')' ? `${all} — ${w.split(' — ')[0]}` : `${all} (${w.split(' — ')[0]})`;
  });
  const low = msg.toLowerCase();
  let headline = null;
  // Stations that answered without the needed fields (a per-station list may
  // mix in an HTTP code from one of them — the overall cause is still this).
  if (/^no nearby (airport )?station reported/i.test(msg)) headline = 'No usable report — nearby stations sent no ceiling/visibility';
  else if (/observation is .* old/i.test(msg)) headline = 'Out of date — no current report';
  else if (codes.length) {
    const w = httpStatusMeaning(codes[0]);
    headline = w ? w.split(' — ')[0] : 'HTTP ' + codes[0];
    headline = headline.charAt(0).toUpperCase() + headline.slice(1);
  } else if (/no answer within|timed? ?out|timeout/.test(low)) headline = 'Timed out — no answer from the server';
  else if (/failed to fetch|networkerror|network error|load failed|err_/.test(low)) headline = 'Network error — no connection, or the request was blocked';
  else if (/offline/.test(low)) headline = 'Offline — no connection';
  else if (/aborterror|aborted|cancel/.test(low)) headline = 'Cancelled before an answer arrived';
  else if (/rate.?limit|too many/.test(low)) headline = 'Rate limited — wait and retry';
  else if (/truncated|incomplete|partial/.test(low)) headline = 'Incomplete — only part of the data loaded';
  else if (/unavailable/.test(low)) headline = 'Unavailable';
  else if (/malformed|unexpected token|json|not kml|invalid|parse|no features|missing/.test(low)) headline = 'Bad answer — the server sent unusable data';
  else if (/no proxy|proxy/.test(low)) headline = 'Data proxy problem';
  else if (/no coverage|outside coverage/.test(low)) headline = 'No coverage here';
  if (!headline) headline = 'Failed';
  return { headline, detail, codes };
}

// The display state of one data source. Inputs (all optional):
//   active — a request for it is in flight now
//   error  — { message, status, timestamp } recorded for it (S.dataSourceErrors)
//   meta   — its section freshness record { status, updatedAt, cachedAt, error, errorAt }
//   okAt   — ms epoch it last answered successfully (sources without a section)
//   poll   — it refreshes itself in the background (ADS-B, radar): a refresh of
//            a source that already has a result keeps that result's state, so
//            the list does not flash cyan every few seconds
// Returns { state: 'error'|'updating'|'ok'|'cached'|'waiting', at, message, status }.
function dataSourceRowState(inp) {
  const o = inp || {};
  const meta = o.meta || null;
  const metaErr = !!(meta && meta.status === 'error');
  const base = (() => {
    if (o.error) return { state: 'error', at: o.error.timestamp || null, message: o.error.message || 'failed', status: o.error.status || null };
    if (metaErr) return { state: 'error', at: meta.errorAt || null, message: meta.error || 'failed', status: null };
    if (meta && meta.status === 'live' && meta.updatedAt != null) return { state: 'ok', at: meta.updatedAt };
    if (meta && meta.status === 'cached') return { state: 'cached', at: meta.cachedAt != null ? meta.cachedAt : null };
    if (o.okAt != null) return { state: 'ok', at: o.okAt };
    return { state: 'waiting', at: null };
  })();
  if (o.active && !(o.poll && base.state !== 'waiting')) return { state: 'updating', at: null };
  return base;
}

// One line for the status strip: how many sources are still to answer, then
// how the check came out. rows: dataSourceRows(). opts.loading: the area's
// first pass is still running, so a source that has not started yet is still to
// come; after it, such a source was simply not checked and is reported as that.
// Returns { total, left, ok, cached, error, waiting, text, tone } with tone
// 'loading' | 'ok' | 'warn' | 'error'.
function dataSourceSummary(rows, opts) {
  const loading = !!(opts && opts.loading);
  const c = { ok: 0, cached: 0, error: 0, updating: 0, waiting: 0 };
  let total = 0;
  (rows || []).forEach(r => { if (r && r.state in c) { c[r.state]++; total++; } });
  const left = c.updating + (loading ? c.waiting : 0);
  let text, tone;
  if (left) {
    tone = 'loading';
    text = c.error ? `${left} OF ${total} LEFT \u00B7 ${c.error} FAILED` : `${left} OF ${total} SOURCES LEFT`;
  } else if (!total) {
    tone = 'loading'; text = loading ? 'CHECKING SOURCES' : '';
  } else if (c.error) {
    tone = 'error'; text = `\u26A0 ${c.error} OF ${total} SOURCES FAILED`;
  } else if (c.waiting) {
    tone = 'warn'; text = `\u26A0 ${c.waiting} OF ${total} NOT CHECKED`;
  } else if (c.cached) {
    tone = 'warn'; text = `\u2713 ${total} SOURCES \u00B7 ${c.cached} CACHED`;
  } else {
    tone = 'ok'; text = `\u2713 ALL ${total} SOURCES LOADED`;
  }
  return { total, left, ok: c.ok, cached: c.cached, error: c.error, waiting: c.waiting, text, tone };
}

// The advisory lines the DATA SOURCES list contributes to the banner — always
// the FIRST advisories. `rows` = [{ name, state, message, status, banner }];
// rows with banner === false (logistics-only sources) are left out.
function dataSourceAdvisories(rows) {
  const list = (rows || []).filter(r => r && r.banner !== false);
  const out = [];
  const errs = list.filter(r => r.state === 'error');
  const upd = list.filter(r => r.state === 'updating');
  if (errs.length) {
    out.push('Data source errors: ' + errs.map(r => {
      const h = describeSourceError(r.message, r.status).headline;
      return `${r.name} (${h.split(' — ')[0].toLowerCase()})`;
    }).join(', '));
  }
  if (upd.length) out.push('Data sources updating: ' + upd.map(r => r.name).join(', '));
  return out;
}

// Badge label for a stored mission-log entry: new entries carry `label`;
// entries written before the verdict words were removed carry only `level`.
function assessmentLabelForLog(assessment) {
  if (!assessment) return '--';
  if (assessment.label) return assessment.label;
  const lv = assessment.level;
  if (lv === 'GO') return 'NOMINAL';
  if (lv === 'CAUTION') return 'ADVISORY';
  if (lv === 'NO-GO') return 'LIMIT EXCEEDED';
  return lv || '--';
}

// --- Freezing level (icing aloft) ---
// `freezingLevelM` is the 0°C isotherm altitude in METERS above sea level — the
// app's forecast commit converts Open-Meteo's value to metres first (the API
// answers in feet for this app's request; see normalizeOpenMeteoLengths).
// Returns an advisory (amber) when that level sits within the flight
// envelope — from launch elevation up to launch + maxAltAGL — else null. Icing aloft
// is a pilot-judgement CAUTION, never an automatic NO-GO.
function freezingLevelRisk(freezingLevelM, launchElevFt, maxAltAGL) {
  if (freezingLevelM == null || Number.isNaN(Number(freezingLevelM))) return null;
  const fzFt = Math.round(Number(freezingLevelM) * 3.28084);
  const baseFt = launchElevFt ?? 0;
  const topFt = baseFt + (maxAltAGL ?? 400);
  if (fzFt <= baseFt) {
    return { level: 'amber', freezingLevelFt: fzFt, reason: `0°C level ${fzFt.toLocaleString()} ft at/below launch elevation` };
  }
  if (fzFt <= topFt) {
    return { level: 'amber', freezingLevelFt: fzFt, reason: `0°C level ${fzFt.toLocaleString()} ft within flight envelope` };
  }
  return null;
}

// --- Aviation weather (METAR-derived) ---
// Ceiling = the lowest cloud base (ft AGL) among BROKEN / OVERCAST / obscured layers.
// `clouds` is the array of { cover, base } from the aviationweather.gov METAR JSON.
// Returns null when there is no broken/overcast layer (sky clear or only few/scattered
// → no ceiling / unlimited).
function metarCeilingFt(clouds) {
  if (!Array.isArray(clouds)) return null;
  let ceil = null;
  for (const c of clouds) {
    if (!c) continue;
    const cover = String(c.cover || '').toUpperCase();
    // 'VV' = vertical visibility into an obscured sky (NWS api.weather.gov
    // amount code; aviationweather.gov uses 'OVX') — a ceiling per FAA rules.
    if (cover === 'BKN' || cover === 'OVC' || cover === 'OVX' || cover === 'VV') {
      if (c.base == null || c.base === '') continue; // unknown base is not 0 ft
      const base = Number(c.base);
      if (Number.isFinite(base) && (ceil === null || base < ceil)) ceil = base;
    }
  }
  return ceil;
}

// Aviation flight category from ceiling (ft AGL; null = unlimited) and visibility
// (statute miles; null = NOT REPORTED). Matches the FAA/AWC thresholds. Returns one
// of 'VFR' | 'MVFR' | 'IFR' | 'LIFR', or null when a missing element (visibility
// not reported, or `ceilingUnknown` — the station reported no sky condition)
// could still lower the category. Only LIFR (already the worst) is provable
// from one element; never VFR from a missing one.
function flightCategory(ceilingFt, visSm, ceilingUnknown) {
  const ceil = (ceilingUnknown || ceilingFt == null) ? Infinity : ceilingFt;
  const vis = (visSm == null) ? Infinity : visSm;
  if (ceil < 500 || vis < 1) return 'LIFR';
  if (visSm == null || ceilingUnknown) return null;
  if (ceil < 1000 || vis < 3) return 'IFR';
  if (ceil <= 3000 || vis <= 5) return 'MVFR';
  return 'VFR';
}

// Part 107 §107.51(c) cloud-clearance + minimum-visibility gate from observed METAR.
// ceilingFt: ft AGL (null = no ceiling). visSm: statute miles. maxAltAGL: planned
// operating ceiling (ft AGL). Returns { issues:[], cautions:[] } to merge into the
// assessment. Below 3 sm visibility is the FAA legal minimum (NO-GO); a ceiling that
// leaves no room for the required clearance is a NO-GO; a ceiling that only trims the
// usable envelope below the planned altitude is a CAUTION.
function assessCloudClearance(ceilingFt, visSm, maxAltAGL, thresholds) {
  const t = thresholds || DEFAULT_THRESHOLDS;
  const clearance = t.cloudClearanceFt ?? 500;
  const planAgl = maxAltAGL ?? t.maxAltAGL ?? 400;
  const issues = [], cautions = [];
  if (visSm != null && visSm < 3) {
    issues.push(`METAR visibility ${visSm} sm below Part 107 3 sm minimum`);
  } else if (visSm != null && visSm < 5) {
    cautions.push(`METAR visibility ${visSm} sm — marginal`);
  }
  if (ceilingFt != null) {
    const usable = ceilingFt - clearance;
    if (usable <= 0) {
      issues.push(`Ceiling ${ceilingFt.toLocaleString()} ft — cannot maintain ${clearance} ft cloud clearance`);
    } else if (usable < planAgl) {
      cautions.push(`Ceiling ${ceilingFt.toLocaleString()} ft limits ops to ~${usable.toLocaleString()} ft AGL (${clearance} ft cloud clearance)`);
    }
  }
  return { issues, cautions };
}

// Prohibited airspace comes from TWO FAA layers: SUA features whose TYPE_CODE
// starts with 'P', and the dedicated Prohibited_Areas layer. Reading only the
// SUA copy let a P-area returned by the dedicated layer render on the map yet
// never reach the readout or the assessment. Both are merged here, deduplicated
// by designator/name, so presence in EITHER is reported. `unknown` is true when
// either layer could not be checked (missing or `_unavailable`) — an empty
// merge is then not proof of absence. `cached` flags a contributing layer that
// was filled from the cached copy (`_cachedAt`).
function combineProhibitedAreas(sua, prohibited) {
  const usable = l => !!(l && Array.isArray(l.features) && !l._unavailable);
  const out = [], seen = new Set();
  const keyOf = f => {
    const p = (f && f.properties) || {};
    const k = p.DESIGNATOR || p.IDENT || p.NAME || p.Name || p.name;
    return k ? String(k).trim().toUpperCase().replace(/\s+/g, ' ') : null;
  };
  const add = f => {
    const k = keyOf(f);
    if (k != null) { if (seen.has(k)) return; seen.add(k); }
    out.push(f);
  };
  if (usable(prohibited)) prohibited.features.forEach(add);
  if (usable(sua)) sua.features.filter(f => String(((f && f.properties) || {}).TYPE_CODE || '').startsWith('P')).forEach(add);
  return {
    features: out,
    unknown: !usable(sua) || !usable(prohibited),
    cached: [sua, prohibited].some(l => usable(l) && l._cachedAt != null),
    // A layer cut off at the server record limit (`_truncated`) is
    // incomplete: an empty merge is then not proof of absence either.
    truncated: [sua, prohibited].some(l => usable(l) && !!l._truncated),
  };
}

// ArcGIS marks a query result cut off at the server's record limit with
// `exceededTransferLimit` — top-level for f=json and most f=geojson servers,
// under `properties` for hosted FeatureServer f=geojson. Either placement
// means the feature list is INCOMPLETE and must not be treated as an inventory.
function arcgisExceededLimit(j) {
  return !!(j && (j.exceededTransferLimit || (j.properties && j.properties.exceededTransferLimit)));
}
// The same query URL asking for the page starting at `offset` (ArcGIS
// `resultOffset`); an existing resultOffset is replaced.
function arcgisPageUrl(url, offset) {
  const u = String(url).replace(/([?&])resultOffset=\d*(&|$)/, (m, a, b) => (b ? a : ''));
  return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'resultOffset=' + offset;
}

// Geodesic area (km²) of one closed ring of {lat, lng} vertices (closing vertex
// optional, either winding order) on a spherical Earth — the spherical-excess
// formula used by geojson-area / Leaflet.GeometryUtil. The drawn-area readout
// used the polygon's bounding box, overstating a triangle 2× and concave
// shapes by more.
function ringAreaKm2(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  const R = 6371.0088; // mean Earth radius, km
  const rad = Math.PI / 180;
  let pts = ring.map(p => [p.lat != null ? p.lat : p[0], p.lng != null ? p.lng : p[1]]);
  const f = pts[0], l = pts[pts.length - 1];
  if (f[0] === l[0] && f[1] === l[1]) pts = pts.slice(0, -1);
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    sum += (b[1] - a[1]) * rad * (2 + Math.sin(a[0] * rad) + Math.sin(b[0] * rad));
  }
  return Math.abs(sum * R * R / 2);
}
// Calendar date (YYYY-MM-DD) of instant `ms` in IANA time zone `tz`. Solar
// events must be requested for the LOCAL day the panel displays —
// toISOString() gives the UTC date, which in the western US flips to
// tomorrow every evening (and in the east lags in the early morning).
function localDateISO(ms, tz) {
  const d = new Date(ms);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || undefined, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(d).reduce((o, p) => { o[p.type] = p.value; return o; }, {});
    if (parts.year && parts.month && parts.day) return `${parts.year}-${parts.month}-${parts.day}`;
  } catch (_) { /* unknown zone → fall through */ }
  return d.toISOString().split('T')[0];
}

// --- Magnetic declination: World Magnetic Model WMM2025 (valid 2025.0–2030.0) ---
// Official NOAA/NCEI + BGS coefficients (WMM2025.COF, 11/13/2024), degree/order
// 12, as flat rows [n, m, g, h, gDot, hDot] (nT, nT/yr). The panel used a
// linear CONUS fit whose sign was backwards for the western US (California read
// 9.7° W; the model gives ~12.6° E). Verified against NCEI's
// WMM2025_TestValues (tests/unit/magDeclination.test.js).
const WMM2025_EPOCH = 2025.0;
const WMM2025_COEF = [
  1,0,-29351.8,0.0,12.0,0.0, 1,1,-1410.8,4545.4,9.7,-21.5, 2,0,-2556.6,0.0,-11.6,0.0,
  2,1,2951.1,-3133.6,-5.2,-27.7, 2,2,1649.3,-815.1,-8.0,-12.1, 3,0,1361.0,0.0,-1.3,0.0,
  3,1,-2404.1,-56.6,-4.2,4.0, 3,2,1243.8,237.5,0.4,-0.3, 3,3,453.6,-549.5,-15.6,-4.1,
  4,0,895.0,0.0,-1.6,0.0, 4,1,799.5,278.6,-2.4,-1.1, 4,2,55.7,-133.9,-6.0,4.1,
  4,3,-281.1,212.0,5.6,1.6, 4,4,12.1,-375.6,-7.0,-4.4, 5,0,-233.2,0.0,0.6,0.0,
  5,1,368.9,45.4,1.4,-0.5, 5,2,187.2,220.2,0.0,2.2, 5,3,-138.7,-122.9,0.6,0.4,
  5,4,-142.0,43.0,2.2,1.7, 5,5,20.9,106.1,0.9,1.9, 6,0,64.4,0.0,-0.2,0.0,
  6,1,63.8,-18.4,-0.4,0.3, 6,2,76.9,16.8,0.9,-1.6, 6,3,-115.7,48.8,1.2,-0.4,
  6,4,-40.9,-59.8,-0.9,0.9, 6,5,14.9,10.9,0.3,0.7, 6,6,-60.7,72.7,0.9,0.9,
  7,0,79.5,0.0,-0.0,0.0, 7,1,-77.0,-48.9,-0.1,0.6, 7,2,-8.8,-14.4,-0.1,0.5,
  7,3,59.3,-1.0,0.5,-0.8, 7,4,15.8,23.4,-0.1,0.0, 7,5,2.5,-7.4,-0.8,-1.0,
  7,6,-11.1,-25.1,-0.8,0.6, 7,7,14.2,-2.3,0.8,-0.2, 8,0,23.2,0.0,-0.1,0.0,
  8,1,10.8,7.1,0.2,-0.2, 8,2,-17.5,-12.6,0.0,0.5, 8,3,2.0,11.4,0.5,-0.4,
  8,4,-21.7,-9.7,-0.1,0.4, 8,5,16.9,12.7,0.3,-0.5, 8,6,15.0,0.7,0.2,-0.6,
  8,7,-16.8,-5.2,-0.0,0.3, 8,8,0.9,3.9,0.2,0.2, 9,0,4.6,0.0,-0.0,0.0,
  9,1,7.8,-24.8,-0.1,-0.3, 9,2,3.0,12.2,0.1,0.3, 9,3,-0.2,8.3,0.3,-0.3,
  9,4,-2.5,-3.3,-0.3,0.3, 9,5,-13.1,-5.2,0.0,0.2, 9,6,2.4,7.2,0.3,-0.1,
  9,7,8.6,-0.6,-0.1,-0.2, 9,8,-8.7,0.8,0.1,0.4, 9,9,-12.9,10.0,-0.1,0.1,
  10,0,-1.3,0.0,0.1,0.0, 10,1,-6.4,3.3,0.0,0.0, 10,2,0.2,0.0,0.1,-0.0,
  10,3,2.0,2.4,0.1,-0.2, 10,4,-1.0,5.3,-0.0,0.1, 10,5,-0.6,-9.1,-0.3,-0.1,
  10,6,-0.9,0.4,0.0,0.1, 10,7,1.5,-4.2,-0.1,0.0, 10,8,0.9,-3.8,-0.1,-0.1,
  10,9,-2.7,0.9,-0.0,0.2, 10,10,-3.9,-9.1,-0.0,-0.0, 11,0,2.9,0.0,0.0,0.0,
  11,1,-1.5,0.0,-0.0,-0.0, 11,2,-2.5,2.9,0.0,0.1, 11,3,2.4,-0.6,0.0,-0.0,
  11,4,-0.6,0.2,0.0,0.1, 11,5,-0.1,0.5,-0.1,-0.0, 11,6,-0.6,-0.3,0.0,-0.0,
  11,7,-0.1,-1.2,-0.0,0.1, 11,8,1.1,-1.7,-0.1,-0.0, 11,9,-1.0,-2.9,-0.1,0.0,
  11,10,-0.2,-1.8,-0.1,0.0, 11,11,2.6,-2.3,-0.1,0.0, 12,0,-2.0,0.0,0.0,0.0,
  12,1,-0.2,-1.3,0.0,-0.0, 12,2,0.3,0.7,-0.0,0.0, 12,3,1.2,1.0,-0.0,-0.1,
  12,4,-1.3,-1.4,-0.0,0.1, 12,5,0.6,-0.0,-0.0,-0.0, 12,6,0.6,0.6,0.1,-0.0,
  12,7,0.5,-0.1,-0.0,-0.0, 12,8,-0.1,0.8,0.0,0.0, 12,9,-0.4,0.1,0.0,-0.0,
  12,10,-0.2,-1.0,-0.1,-0.0, 12,11,-1.3,0.1,-0.0,0.0, 12,12,-0.7,0.2,-0.1,-0.1,];

// Decimal year of an instant (e.g. 2026-07-02 → ~2026.5).
function decimalYear(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
  return y + (ms - start) / (end - start);
}

// Main-field geomagnetic elements at a geodetic position (WGS84 latitude /
// longitude in degrees, height above the ellipsoid in km) and decimal year.
// Returns { declination, inclination (deg), X north, Y east, Z down, H, F (nT),
// outOfRange } — `outOfRange` when the date is outside the model's 5-year span
// (the result is then an extrapolation and must be labeled as such).
function wmmMagneticField(latDeg, lonDeg, altKm, decYear) {
  const A_WGS = 6378.137, F_WGS = 1 / 298.257223563, RE = 6371.2;
  const E2 = F_WGS * (2 - F_WGS);
  const rad = Math.PI / 180;
  const dt = decYear - WMM2025_EPOCH;
  const phi = latDeg * rad, lam = lonDeg * rad, h = altKm || 0;

  // Geodetic → geocentric spherical (radius r, geocentric latitude phiC).
  const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi);
  const Rc = A_WGS / Math.sqrt(1 - E2 * sinPhi * sinPhi);
  const xp = (Rc + h) * cosPhi, zp = (Rc * (1 - E2) + h) * sinPhi;
  const r = Math.hypot(xp, zp);
  const phiC = Math.asin(zp / r);

  // Schmidt semi-normalized associated Legendre functions P[n][m](cos θ) and
  // dP/dθ, θ = geocentric colatitude (cos θ = sin phiC).
  const N = 12;
  const x = Math.sin(phiC), s = Math.cos(phiC);
  const P = [], dP = [];
  for (let n = 0; n <= N; n++) { P.push(new Array(N + 1).fill(0)); dP.push(new Array(N + 1).fill(0)); }
  P[0][0] = 1;
  for (let n = 1; n <= N; n++) {
    P[n][n] = (n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n))) * s * P[n - 1][n - 1];
    for (let m = 0; m < n; m++) {
      const k = Math.sqrt(n * n - m * m);
      P[n][m] = ((2 * n - 1) * x * P[n - 1][m] - (n >= 2 ? Math.sqrt((n - 1) * (n - 1) - m * m) * P[n - 2][m] : 0)) / k;
    }
  }
  // sinθ · dP/dθ = n cosθ P(n,m) − sqrt(n²−m²) P(n−1,m)
  for (let n = 1; n <= N; n++) {
    for (let m = 0; m <= n; m++) {
      dP[n][m] = (n * x * P[n][m] - Math.sqrt(n * n - m * m) * (m <= n - 1 ? P[n - 1][m] : 0)) / s;
    }
  }

  // Field in geocentric spherical components.
  let Br = 0, Bt = 0, Bp = 0;
  for (let i = 0; i < WMM2025_COEF.length; i += 6) {
    const n = WMM2025_COEF[i], m = WMM2025_COEF[i + 1];
    const g = WMM2025_COEF[i + 2] + dt * WMM2025_COEF[i + 4];
    const hh = WMM2025_COEF[i + 3] + dt * WMM2025_COEF[i + 5];
    const ar = Math.pow(RE / r, n + 2);
    const cm = Math.cos(m * lam), sm = Math.sin(m * lam);
    const gh = g * cm + hh * sm;
    Br += (n + 1) * ar * gh * P[n][m];
    Bt -= ar * gh * dP[n][m];
    Bp += ar * m * (g * sm - hh * cm) * P[n][m];
  }
  Bp /= s;
  // Geocentric north / east / down, then rotate into the geodetic frame.
  const Xc = -Bt, Yc = Bp, Zc = -Br;
  const psi = phiC - phi;
  const X = Xc * Math.cos(psi) - Zc * Math.sin(psi);
  const Z = Xc * Math.sin(psi) + Zc * Math.cos(psi);
  const Y = Yc;
  const H = Math.hypot(X, Y);
  return {
    declination: Math.atan2(Y, X) / rad,
    inclination: Math.atan2(Z, H) / rad,
    X, Y, Z, H, F: Math.hypot(H, Z),
    outOfRange: decYear < WMM2025_EPOCH || decYear >= WMM2025_EPOCH + 5,
  };
}

// Declination (degrees, EAST positive) at the surface for an instant.
function magneticDeclination(latDeg, lonDeg, ms, altKm) {
  return wmmMagneticField(latDeg, lonDeg, altKm || 0, decimalYear(ms)).declination;
}

// "12.6° E" / "3.2° W" readout text.
function formatDeclination(deg) {
  if (!Number.isFinite(deg)) return '--';
  return `${Math.abs(deg).toFixed(1)}° ${deg >= 0 ? 'E' : 'W'}`;
}

// Open-Meteo hourly timestamp → absolute ISO-8601 UTC ("…Z"). With
// timezone=auto the API returns MISSION-local wall-clock strings with no
// offset ("2026-09-22T17:00"); new Date() read those in the DEVICE zone, so a
// mission three zones away was three hours off everywhere a forecast hour was
// shown or exported. Handles: unix seconds (timeformat=unixtime — what the app
// requests, exact across DST changes), strings that already carry a zone, and
// naive local strings + the response's utc_offset_seconds (legacy bodies).
// A naive string with no known offset is returned unchanged.
function openMeteoTimeToIso(t, utcOffsetSeconds) {
  if (typeof t === 'number' && Number.isFinite(t)) return new Date(t * 1000).toISOString();
  if (typeof t !== 'string' || !t) return t;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(t)) { const ms = Date.parse(t); return Number.isFinite(ms) ? new Date(ms).toISOString() : t; }
  if (!Number.isFinite(utcOffsetSeconds)) return t;
  const ms = Date.parse(t + (t.length === 16 ? ':00Z' : 'Z'));
  return Number.isFinite(ms) ? new Date(ms - utcOffsetSeconds * 1000).toISOString() : t;
}

// Open-Meteo reports lengths in the unit system the REQUEST selects and names
// the unit in `current_units` / `hourly_units`. The area forecast is requested
// with precipitation_unit=inch, and with that `visibility` and
// `freezing_level_height` come back in FEET, not metres (verified live
// 2026-11-18: 1968.5 ft / 6200.8 ft where the metric request gave 600 m /
// 1890 m). Every consumer reads them as metres, so the freezing level showed
// 3.28× too high (20,344 ft over a 6,956 ft area in heavy snow — the "within
// flight envelope" advisory could never fire) and visibility 3.28× too far
// (0.6 mi shown for 0.19 mi; a true 1 mi read as 3.3 mi, past the 3 SM limit).
const OPEN_METEO_LENGTH_FIELDS = ['visibility', 'freezing_level_height'];

// One value → metres. No unit given = the API's default (metres). A unit that
// is neither metres nor feet is unknown: null, never guessed.
function openMeteoLengthToMeters(value, unit) {
  if (value == null) return null;
  const v = Number(value);
  if (!Number.isFinite(v)) return null;
  const u = unit == null ? 'm' : String(unit).trim().toLowerCase();
  if (u === 'm' || u === 'meter' || u === 'meters' || u === 'metre' || u === 'metres') return v;
  if (u === 'ft' || u === 'foot' || u === 'feet') return v * 0.3048;
  return null;
}

// A copy of an Open-Meteo forecast body with those fields in METRES, in both
// `current` and `hourly`, and the unit blocks saying so (a second pass is a
// no-op). The input is not modified: the raw body is what gets cached, and a
// cached copy is normalized again when it is read.
function normalizeOpenMeteoLengths(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return json;
  const out = Object.assign({}, json);
  [['current', 'current_units'], ['hourly', 'hourly_units']].forEach(([blk, ublk]) => {
    const b = json[blk];
    if (!b || typeof b !== 'object') return;
    const units = (json[ublk] && typeof json[ublk] === 'object') ? json[ublk] : {};
    const nb = Object.assign({}, b), nu = Object.assign({}, units);
    OPEN_METEO_LENGTH_FIELDS.forEach(f => {
      if (!(f in b)) return;
      const u = units[f];
      nb[f] = Array.isArray(b[f]) ? b[f].map(v => openMeteoLengthToMeters(v, u)) : openMeteoLengthToMeters(b[f], u);
      nu[f] = 'm';
    });
    out[blk] = nb;
    out[ublk] = nu;
  });
  return out;
}

// Area (km²) of a Leaflet-style polygon: an array of rings (outer first, then
// holes) or a single ring; a multi-polygon ([[[…]]]) sums its parts. Holes are
// subtracted.
function polygonAreaKm2(latlngs) {
  if (!Array.isArray(latlngs) || !latlngs.length) return 0;
  const isPt = p => p && (p.lat != null || (Array.isArray(p) && typeof p[0] === 'number'));
  if (isPt(latlngs[0])) return ringAreaKm2(latlngs);                 // single ring
  if (isPt(latlngs[0][0])) {                                         // [outer, ...holes]
    const outer = ringAreaKm2(latlngs[0]);
    const holes = latlngs.slice(1).reduce((s, r) => s + ringAreaKm2(r), 0);
    return Math.max(0, outer - holes);
  }
  return latlngs.reduce((s, part) => s + polygonAreaKm2(part), 0);  // multi-polygon
}

// --- Terrain Classification ---

function classifyTerrain(centerElevFt) {
  return centerElevFt > 6000 ? 'Mountainous' : centerElevFt > 3000 ? 'Hilly/Foothill' : centerElevFt > 1000 ? 'Rolling' : 'Flat';
}

function estimateVegetation(centerElevFt) {
  return centerElevFt > 7000 ? 'Subalpine — sparse trees, rock' :
         centerElevFt > 5000 ? 'Mixed conifer — 60-120 ft canopy' :
         centerElevFt > 3000 ? 'Pine/oak — 40-80 ft canopy' :
         centerElevFt > 1500 ? 'Oak woodland — 20-50 ft' : 'Grassland/valley oak — 10-30 ft';
}

function estimateCellCoverage(centerElevFt) {
  if (centerElevFt > 6000) return { label: 'Unlikely — plan for no connectivity', level: 'red' };
  if (centerElevFt > 4000) return { label: 'Marginal — verify on-site', level: 'amber' };
  return { label: 'Likely available', level: 'green' };
}

// --- Airport Distance Filter (haversine-based) ---

function filterAirportsByDistance(airports, lat, lng, maxDistKm) {
  return airports
    .map(a => ({ ...a, distKm: haversine(lat, lng, a.lat, a.lng) }))
    .filter(a => a.distKm <= maxDistKm)
    .sort((a, b) => a.distKm - b.distKm);
}

// --- Airspace Classification Estimator ---

function classifyAirspace(nearestAirport, distKm) {
  if (!nearestAirport) return { class: 'G', label: 'Class G — Uncontrolled', controlled: false };
  const type = nearestAirport.type;
  const distNm = distKm * 0.539957;

  if (type === 'large_airport') {
    if (distNm <= 5)  return { class: 'B', label: `Class B — ${nearestAirport.icao} surface area`, controlled: true };
    if (distNm <= 10) return { class: 'B-shelf', label: `Class B shelf — ${nearestAirport.icao}`, controlled: true };
    if (distNm <= 20) return { class: 'C-outer', label: `Class C outer ring — ${nearestAirport.icao}`, controlled: true };
  }
  if (type === 'medium_airport') {
    if (distNm <= 5)  return { class: 'D', label: `Class D — ${nearestAirport.icao} surface area`, controlled: true };
    if (distNm <= 10) return { class: 'E-transition', label: `Class E transition — near ${nearestAirport.icao}`, controlled: false };
  }
  if (type === 'small_airport') {
    if (distNm <= 5)  return { class: 'E-surface', label: `Class E surface — ${nearestAirport.icao}`, controlled: false };
  }
  if (type === 'heliport') {
    if (distNm <= 2)  return { class: 'G-heliport', label: `Class G — heliport traffic area ${nearestAirport.icao}`, controlled: false };
  }
  return { class: 'G', label: 'Class G — Uncontrolled', controlled: false };
}

// --- Wind Assessment: Gust Factor ---

function calcGustFactor(maxGust, maxSustained) {
  if (!maxSustained || maxSustained === 0) return 0;
  return maxGust / maxSustained;
}

// --- Wind Assessment: Wind Shear ---

function calcWindShear(windProfile) {
  // Calculate max speed change and max direction change between adjacent layers
  let maxSpeedChange = 0, maxDirChange = 0;
  for (let i = 1; i < windProfile.length; i++) {
    const speedDiff = Math.abs(windProfile[i].speed - windProfile[i-1].speed);
    let dirDiff = Math.abs(windProfile[i].dir - windProfile[i-1].dir);
    if (dirDiff > 180) dirDiff = 360 - dirDiff;
    maxSpeedChange = Math.max(maxSpeedChange, speedDiff);
    maxDirChange = Math.max(maxDirChange, dirDiff);
  }
  const level = (maxSpeedChange > 15 || maxDirChange > 45) ? 'red' :
                (maxSpeedChange > 8 || maxDirChange > 25) ? 'amber' : 'green';
  return { maxSpeedChange, maxDirChange, level };
}

// ============================================================
// Phase 4: Advanced Terrain Analysis & Mission Planning
// ============================================================

// --- Elevation Grid Generation ---

// Client-side time limit for ONE Overpass mirror: the server-side [timeout:N]
// the query asks for, plus 10 s of transfer grace (N = 30 when the query names
// none), clamped to 15–90 s. Without it a stuck mirror held a panel on
// "Fetching..." for 3+ minutes (measured Sept 2026, overloaded mirrors).
// Overpass answers carry osm3s.timestamp_osm_base — the moment the server's
// copy of OpenStreetMap was last updated. Mirrors normally lag minutes; one
// was found serving data three months old (kumi.systems, Oct 2026), so a
// newly mapped power line or helipad could silently be missing. An answer
// older than OVERPASS_STALE_MAX_MS is "stale".
const OVERPASS_STALE_MAX_MS = 3 * 86400000;
function overpassDataTimestamp(data) {
  const s = data && data.osm3s && data.osm3s.timestamp_osm_base;
  const t = typeof s === 'string' ? Date.parse(s) : NaN;
  return isFinite(t) ? t : null;
}
// Unknown age (no timestamp) is not called stale: there is nothing to judge.
function overpassDataIsStale(data, nowMs, maxMs) {
  const t = overpassDataTimestamp(data);
  return t != null && (nowMs - t) > (maxMs || OVERPASS_STALE_MAX_MS);
}

function overpassMirrorTimeoutMs(query) {
  const m = /\[timeout:(\d+)\]/.exec(String(query || ''));
  const n = m ? Number(m[1]) : 30;
  return Math.min(90, Math.max(15, n + 10)) * 1000;
}

// --- Point elevation service responses → metres, in request order ---
// Both return null unless EVERY requested point has a finite value: a grid
// with holes would skew min/max/launch elevation, so it is not a result.
// null / '' / 'NoData' are missing — Number(null) and Number('') are 0.
const _elevNum = v => (v == null || (typeof v === 'string' && v.trim() === '')) ? null
  : (Number.isFinite(Number(v)) ? Number(v) : null);

// USGS 3DEP ImageServer getSamples (returnFirstValueOnly). Values are STRINGS
// ("382.135131836"), samples come back in any order (match on locationId),
// and points outside 3DEP coverage (ocean, most non-US land) are simply
// omitted — or read "NoData" — so a missing id means "no coverage".
function parse3depSamples(json, n) {
  if (!json || !Array.isArray(json.samples) || !(n > 0)) return null;
  const out = new Array(n).fill(null);
  for (const s of json.samples) {
    const i = s && Number(s.locationId);
    if (!Number.isInteger(i) || i < 0 || i >= n) continue;
    const v = _elevNum(s.value);
    if (v != null) out[i] = v;
  }
  return out.every(v => v != null) ? out : null;
}

// Open-Meteo elevation API ({ elevation: [m, …] }, Copernicus GLO-90 DEM).
function parseOpenMeteoElevation(json, n) {
  if (!json || !Array.isArray(json.elevation) || json.elevation.length !== n || !(n > 0)) return null;
  const out = json.elevation.map(_elevNum);
  return out.every(v => v != null) ? out : null;
}

function generateElevationGrid(centerLat, centerLng, boundsNE, boundsSW, gridSize) {
  const points = [];
  for (let row = 0; row < gridSize; row++) {
    for (let col = 0; col < gridSize; col++) {
      const t_lat = gridSize > 1 ? row / (gridSize - 1) : 0.5;
      const t_lng = gridSize > 1 ? col / (gridSize - 1) : 0.5;
      const latitude  = boundsSW.lat + t_lat * (boundsNE.lat - boundsSW.lat);
      const longitude = boundsSW.lng + t_lng * (boundsNE.lng - boundsSW.lng);
      points.push({ latitude, longitude });
    }
  }
  return points;
}

// Index of the grid point nearest (lat, lng) — the LAUNCH sample. The grid is
// row-major from the SW corner, so index 0 is a corner, not the centre (the
// old 9-point layout listed the centre first; the 25-point grid kept reading
// [0] and reported the SW corner's elevation as launch elevation).
function gridCenterIndex(points, lat, lng) {
  let best = -1, bestD = Infinity;
  const cosLat = Math.cos(lat * Math.PI / 180);
  (points || []).forEach((p, i) => {
    const pLat = p.latitude != null ? p.latitude : p.lat;
    const pLng = p.longitude != null ? p.longitude : p.lng;
    const d = (pLat - lat) ** 2 + ((pLng - lng) * cosLat) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

// --- Slope Calculation from Grid ---

// Physical sample spacing of a row-major grid (generateElevationGrid order):
// x = east/west between adjacent columns, y = north/south between adjacent
// rows. A rectangular area has DIFFERENT spacings — using the east/west one for
// both axes turned a 31° north-facing slope into 3.5° "flat" terrain on a wide,
// short rectangle. Points are {lat, lng} (or {latitude, longitude}).
function gridCellSpacingKm(points, gridSize) {
  if (!Array.isArray(points) || !(gridSize >= 2) || points.length < gridSize * gridSize) return null;
  const ll = p => [p.lat != null ? p.lat : p.latitude, p.lng != null ? p.lng : p.longitude];
  const [a0, b0] = ll(points[0]), [a1, b1] = ll(points[1]), [a2, b2] = ll(points[gridSize]);
  if (![a0, b0, a1, b1, a2, b2].every(Number.isFinite)) return null;
  const xKm = haversine(a0, b0, a1, b1), yKm = haversine(a0, b0, a2, b2);
  return (xKm > 0 && yKm > 0) ? { xKm, yKm } : null;
}
// Accepts a spacing object {xKm, yKm} or a single number (square cells).
function _cellSpacingFt(cellSize) {
  if (cellSize && typeof cellSize === 'object') return { x: cellSize.xKm * 3280.84, y: cellSize.yKm * 3280.84 };
  return { x: cellSize * 3280.84, y: cellSize * 3280.84 };
}

function calcSlopeFromGrid(elevationsFt, gridSize, cellSizeKm) {
  const sp = _cellSpacingFt(cellSizeKm); // km -> ft, per axis
  const slopeGrid = [];

  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (r === 0 || r === gridSize - 1 || c === 0 || c === gridSize - 1) {
        slopeGrid.push(null); // edge cell — no full neighborhood
        continue;
      }
      const idx = r * gridSize + c;
      const dz_dx = (elevationsFt[idx + 1] - elevationsFt[idx - 1]) / (2 * sp.x);
      const dz_dy = (elevationsFt[(r + 1) * gridSize + c] - elevationsFt[(r - 1) * gridSize + c]) / (2 * sp.y);
      const slopeRad = Math.atan(Math.sqrt(dz_dx * dz_dx + dz_dy * dz_dy));
      slopeGrid.push(slopeRad * 180 / Math.PI);
    }
  }

  const interior = slopeGrid.filter(v => v !== null);
  const avgSlopeDeg = interior.length > 0 ? interior.reduce((s, v) => s + v, 0) / interior.length : 0;
  const maxSlopeDeg = interior.length > 0 ? Math.max(...interior) : 0;

  return { avgSlopeDeg, maxSlopeDeg, slopeGrid };
}

// --- Dominant Aspect ---

function calcAspect(elevationsFt, gridSize) {
  if (gridSize < 2) return 'flat';

  // Compute average elevation of each edge. generateElevationGrid is row-major
  // from the SW corner: row 0 is the SOUTH edge, the last row the NORTH edge.
  let northAvg = 0, southAvg = 0, eastAvg = 0, westAvg = 0;
  for (let c = 0; c < gridSize; c++) {
    southAvg += elevationsFt[c];                           // row 0 (south)
    northAvg += elevationsFt[(gridSize - 1) * gridSize + c]; // last row (north)
  }
  for (let r = 0; r < gridSize; r++) {
    westAvg += elevationsFt[r * gridSize];                 // left col (west)
    eastAvg += elevationsFt[r * gridSize + gridSize - 1];  // right col (east)
  }
  northAvg /= gridSize;
  southAvg /= gridSize;
  eastAvg  /= gridSize;
  westAvg  /= gridSize;

  // Uphill gradient; the slope faces the opposite (downhill) way.
  const dx = eastAvg - westAvg;   // positive = rises to the east (faces west)
  const dy = northAvg - southAvg; // positive = rises to the north (faces south)

  const threshold = 5; // ft — below this consider flat
  if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return 'flat';

  // Aspect angle: compass bearing of the downhill direction (-dx east, -dy north)
  const angleDeg = ((Math.atan2(-dx, -dy) * 180 / Math.PI) + 360) % 360;

  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(angleDeg / 45) % 8;
  return dirs[idx];
}

// --- Terrain Feature Detection ---

function detectTerrainFeatures(elevationsFt, gridSize, rangeFt) {
  const features = [];
  let hasCanyons = false, hasRidges = false, hasFunneling = false;

  if (gridSize < 3) {
    return { hasCanyons, hasRidges, hasFunneling, features };
  }

  // Center row/col averages vs edge averages
  const midRow = Math.floor(gridSize / 2);
  const midCol = Math.floor(gridSize / 2);

  let centerRowAvg = 0, topRowAvg = 0, bottomRowAvg = 0;
  for (let c = 0; c < gridSize; c++) {
    centerRowAvg += elevationsFt[midRow * gridSize + c];
    topRowAvg    += elevationsFt[c];
    bottomRowAvg += elevationsFt[(gridSize - 1) * gridSize + c];
  }
  centerRowAvg /= gridSize;
  topRowAvg    /= gridSize;
  bottomRowAvg /= gridSize;

  let centerColAvg = 0, leftColAvg = 0, rightColAvg = 0;
  for (let r = 0; r < gridSize; r++) {
    centerColAvg += elevationsFt[r * gridSize + midCol];
    leftColAvg   += elevationsFt[r * gridSize];
    rightColAvg  += elevationsFt[r * gridSize + gridSize - 1];
  }
  centerColAvg /= gridSize;
  leftColAvg   /= gridSize;
  rightColAvg  /= gridSize;

  const edgeRowAvg = (topRowAvg + bottomRowAvg) / 2;
  const edgeColAvg = (leftColAvg + rightColAvg) / 2;
  const canyonThreshold = rangeFt * 0.25;

  // Canyon: center significantly lower than edges
  if (edgeRowAvg - centerRowAvg > canyonThreshold || edgeColAvg - centerColAvg > canyonThreshold) {
    hasCanyons = true;
    features.push('Canyon/valley — center lower than edges');
  }

  // Ridge: center significantly higher than edges
  if (centerRowAvg - edgeRowAvg > canyonThreshold || centerColAvg - edgeColAvg > canyonThreshold) {
    hasRidges = true;
    features.push('Ridge/crest — center higher than edges');
  }

  // Funneling: two sides high, two sides low (creates wind funneling)
  const nsHigh = topRowAvg > centerRowAvg && bottomRowAvg > centerRowAvg;
  const ewLow  = leftColAvg < centerColAvg || rightColAvg < centerColAvg;
  const ewHigh = leftColAvg > centerColAvg && rightColAvg > centerColAvg;
  const nsLow  = topRowAvg < centerColAvg || bottomRowAvg < centerColAvg;

  if ((nsHigh && ewLow) || (ewHigh && nsLow)) {
    if (rangeFt > 200) {
      hasFunneling = true;
      features.push('Terrain funneling — aligned slopes may accelerate wind');
    }
  }

  return { hasCanyons, hasRidges, hasFunneling, features };
}

// --- LZ Fitness Scoring ---

function scoreLZFitness(elevFt, slopeDeg, vegetationType) {
  // Slope score
  let slopeScore;
  if (slopeDeg < 5)       slopeScore = 1.0;
  else if (slopeDeg < 10) slopeScore = 0.6;
  else if (slopeDeg < 15) slopeScore = 0.3;
  else                     slopeScore = 0.0;

  // Vegetation score — ordered longest-key-first to avoid substring false matches
  // (e.g. 'subalpine' contains 'pine', so check subalpine before pine)
  const vegEntries = [
    ['mixed conifer', 0.1],
    ['oak woodland', 0.6],
    ['subalpine', 0.5],
    ['grassland', 1.0],
    ['pine', 0.3],
  ];
  const vegLower = (vegetationType || '').toLowerCase();
  let vegScore = 0.5; // default for unknown
  for (const [key, score] of vegEntries) {
    if (vegLower.includes(key)) { vegScore = score; break; }
  }

  // Elevation penalty: >8000 ft thin air
  let elevPenalty = 1.0;
  if (elevFt > 10000) elevPenalty = 0.7;
  else if (elevFt > 8000) elevPenalty = 0.85;

  // Weighted average: slope most important (50%), veg (30%), elevation (20%)
  return slopeScore * 0.5 + vegScore * 0.3 + elevPenalty * 0.2;
}

// --- Find Emergency LZs ---

function findEmergencyLZs(elevPoints, gridSize, cellSizeKm) {
  if (!elevPoints || elevPoints.length === 0) return [];

  const sp = _cellSpacingFt(cellSizeKm); // number (square) or {xKm, yKm}
  const candidates = [];

  for (let i = 0; i < elevPoints.length; i++) {
    const pt = elevPoints[i];
    const r = Math.floor(i / gridSize);
    const c = i % gridSize;

    // Only score interior points where we can calculate slope from neighbors
    if (r === 0 || r === gridSize - 1 || c === 0 || c === gridSize - 1) continue;

    const dz_dx = (elevPoints[i + 1].elevFt - elevPoints[i - 1].elevFt) / (2 * sp.x);
    const dz_dy = (elevPoints[(r + 1) * gridSize + c].elevFt - elevPoints[(r - 1) * gridSize + c].elevFt) / (2 * sp.y);
    const slopeDeg = Math.atan(Math.sqrt(dz_dx * dz_dx + dz_dy * dz_dy)) * 180 / Math.PI;

    // Estimate vegetation from elevation
    const vegType = pt.elevFt > 7000 ? 'subalpine' :
                    pt.elevFt > 5000 ? 'mixed conifer' :
                    pt.elevFt > 3000 ? 'pine' :
                    pt.elevFt > 1500 ? 'oak woodland' : 'grassland';

    const score = scoreLZFitness(pt.elevFt, slopeDeg, vegType);
    if (score > 0.6) {
      let description = `Elev ${Math.round(pt.elevFt)} ft, slope ${slopeDeg.toFixed(1)} deg`;
      if (slopeDeg < 5) description += ', flat terrain';
      else if (slopeDeg < 10) description += ', moderate slope';
      else description += ', steep slope';

      candidates.push({
        lat: pt.lat,
        lng: pt.lng,
        elevFt: pt.elevFt,
        score: Math.round(score * 100) / 100,
        slopeDeg: Math.round(slopeDeg * 10) / 10,
        description,
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 5);
}

// --- Terrain Turbulence Assessment ---

function assessTerrainTurbulence(elevationsFt, gridSize, rangeFt, windDirDeg, windSpeedMph) {
  const factors = [];
  let riskScore = 0;

  if (!windSpeedMph || windSpeedMph === 0) {
    return { risk: 'low', factors: ['Calm winds — minimal turbulence'], level: 'green' };
  }

  const terrain = detectTerrainFeatures(elevationsFt, gridSize, rangeFt);

  // Base terrain contribution
  if (rangeFt > 1000) { riskScore += 2; factors.push(`High terrain relief (${rangeFt} ft range)`); }
  else if (rangeFt > 500) { riskScore += 1; factors.push(`Moderate terrain relief (${rangeFt} ft range)`); }

  // Wind speed contribution
  if (windSpeedMph > 25) { riskScore += 3; factors.push(`Strong winds (${windSpeedMph} mph)`); }
  else if (windSpeedMph > 15) { riskScore += 2; factors.push(`Moderate winds (${windSpeedMph} mph)`); }
  else if (windSpeedMph > 8) { riskScore += 1; factors.push(`Light winds (${windSpeedMph} mph)`); }

  // Ridge + wind interaction
  if (terrain.hasRidges && windSpeedMph > 10) {
    // Determine ridge orientation from aspect
    const aspect = calcAspect(elevationsFt, gridSize);
    const aspectDeg = { 'N': 0, 'NE': 45, 'E': 90, 'SE': 135, 'S': 180, 'SW': 225, 'W': 270, 'NW': 315 }[aspect];
    if (aspectDeg !== undefined) {
      let angleDiff = Math.abs(windDirDeg - aspectDeg);
      if (angleDiff > 180) angleDiff = 360 - angleDiff;
      // Aspect is an axis for this purpose: wind FROM the facing direction
      // (up the windward face, 0°) and wind FROM behind (over the crest, down
      // this lee slope, 180°) are both cross-ridge. Fold into [0, 90].
      angleDiff = Math.min(angleDiff, 180 - angleDiff);
      if (angleDiff < 45) {
        riskScore += 3;
        factors.push('Wind perpendicular to ridge — lee-side turbulence/rotor likely');
      } else if (angleDiff < 90) {
        riskScore += 1;
        factors.push('Wind oblique to ridge — some turbulence expected');
      }
    }
  }

  // Canyon + wind funneling
  if (terrain.hasCanyons && windSpeedMph > 10) {
    riskScore += 2;
    factors.push('Canyon terrain may accelerate/channel winds');
  }
  if (terrain.hasFunneling && windSpeedMph > 10) {
    riskScore += 2;
    factors.push('Terrain funneling likely — expect gusty conditions');
  }

  let risk, level;
  if (riskScore >= 5) { risk = 'high'; level = 'red'; }
  else if (riskScore >= 3) { risk = 'moderate'; level = 'amber'; }
  else { risk = 'low'; level = 'green'; }

  if (factors.length === 0) factors.push('Minimal terrain/wind interaction');

  return { risk, factors, level };
}

// A usable coordinate number. Global isFinite(null) / isFinite('') are TRUE
// (they coerce to 0), which put unlocated features on Null Island (0, 0).
function _isCoordNum(v) {
  return v != null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));
}

// --- GPS Terrain Masking ---

function analyzeGPSMasking(centerElevFt, elevPoints, gridSize, flightAltAGL, observer) {
  if (!elevPoints || elevPoints.length === 0) {
    return { maskedDirections: [], skyVisibilityPct: 100, description: 'No terrain data — assuming clear sky view' };
  }

  const GPS_MASK_ANGLE = 15; // degrees — typical GPS mask angle
  const flightElevFt = centerElevFt + flightAltAGL;
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  // Geometry comes from each sample's own lat/lng, never its row/col: the
  // elevation grid is row-major from the SW corner (row 0 is SOUTH), and an
  // angle needs rise and run in the SAME unit — a count of grid cells is not a
  // distance. The observer is the sample nearest `observer` (the launch
  // point), else nearest the samples' bbox centre.
  const pts = elevPoints.map(p => (p && _isCoordNum(p.lat) && _isCoordNum(p.lng)) ? p : null);
  const usable = pts.filter(Boolean);
  if (!usable.length) {
    return { maskedDirections: [], skyVisibilityPct: 100, description: 'No terrain geometry — assuming clear sky view' };
  }
  let oLat, oLng;
  if (observer && _isCoordNum(observer.lat) && _isCoordNum(observer.lng)) { oLat = observer.lat; oLng = observer.lng; }
  else {
    const lats = usable.map(p => p.lat), lngs = usable.map(p => p.lng);
    oLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    oLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  }
  const obsIdx = gridCenterIndex(pts.map(p => p || { lat: NaN, lng: NaN }), oLat, oLng);
  if (obsIdx >= 0) { oLat = pts[obsIdx].lat; oLng = pts[obsIdx].lng; }
  const cosLat = Math.cos(oLat * Math.PI / 180);

  const maxAngle = {};
  pts.forEach((p, i) => {
    if (!p || i === obsIdx) return;
    const terrainElev = typeof p.elevFt === 'number' ? p.elevFt : null;
    if (terrainElev == null || !isFinite(terrainElev)) return;
    const distFt = haversine(oLat, oLng, p.lat, p.lng) * 3280.84;
    if (!(distFt > 1)) return; // co-located sample: no defined angle
    const bearing = (Math.atan2((p.lng - oLng) * cosLat, p.lat - oLat) * 180 / Math.PI + 360) % 360;
    const dir = DIRS[Math.round(bearing / 45) % 8];
    const angle = Math.atan2(terrainElev - flightElevFt, distFt) * 180 / Math.PI;
    if (!(dir in maxAngle) || angle > maxAngle[dir]) maxAngle[dir] = angle;
  });

  const maskedDirections = DIRS.filter(d => maxAngle[d] > GPS_MASK_ANGLE);
  const skyVisibilityPct = Math.round((8 - maskedDirections.length) / 8 * 100);

  let description;
  if (maskedDirections.length === 0) {
    description = 'Good sky visibility — no significant terrain masking';
  } else if (maskedDirections.length <= 2) {
    description = `Partial GPS masking from ${maskedDirections.join(', ')} — plan for reduced accuracy`;
  } else if (maskedDirections.length <= 4) {
    description = `Significant GPS masking from ${maskedDirections.join(', ')} — reduced satellite count likely`;
  } else {
    description = `Severe GPS masking from ${maskedDirections.join(', ')} — GPS reliability compromised`;
  }

  return { maskedDirections, skyVisibilityPct, description };
}

// --- Battery Swap Recommendation ---

function calcSwapRecommendation(estFlightTimeMin, cruiseSpeedMph, lzs) {
  const swapTimeMin = estFlightTimeMin * 0.70;
  const swapRadiusKm = (cruiseSpeedMph * swapTimeMin / 60) * 1.609 / 2;

  let nearestLZ = null;
  if (lzs && lzs.length > 0) {
    // Find highest-scored LZ (already sorted by score in findEmergencyLZs)
    nearestLZ = { lat: lzs[0].lat, lng: lzs[0].lng, score: lzs[0].score };
  }

  let recommendation;
  if (swapTimeMin < 5) {
    recommendation = `Very short endurance (${swapTimeMin.toFixed(0)} min to swap) — limited operational range`;
  } else if (nearestLZ) {
    recommendation = `Swap at ${swapTimeMin.toFixed(0)} min (${swapRadiusKm.toFixed(1)} km radius). LZ available (score: ${nearestLZ.score})`;
  } else {
    recommendation = `Swap at ${swapTimeMin.toFixed(0)} min (${swapRadiusKm.toFixed(1)} km radius). No suitable LZ found — plan manual recovery`;
  }

  return { swapTimeMin, swapRadiusKm, nearestLZ, recommendation };
}

// ============================================================
// ADS-B HELPERS
// ============================================================

/**
 * Compute search radius (NM) from operational area bounds + 10 NM buffer.
 * Uses point+radius API format — finds farthest corner from center.
 */
function computeAdsbSearchRadius(centerLat, centerLng, ne, sw) {
  const corners = [
    [ne.lat, ne.lng],           // NE
    [ne.lat, sw.lng],           // NW
    [sw.lat, ne.lng],           // SE
    [sw.lat, sw.lng],           // SW
  ];
  let maxKm = 0;
  for (const [lat, lng] of corners) {
    const d = haversine(centerLat, centerLng, lat, lng);
    if (d > maxKm) maxKm = d;
  }
  const nm = maxKm / 1.852;
  const buffered = nm + 10;   // 10 NM buffer for approaching aircraft
  return Math.ceil(Math.min(Math.max(buffered, 15), 50));
}

/**
 * Parse raw ADS-B API response into normalized, sorted aircraft array.
 * Filters stale positions, computes distance and AGL.
 */
// groundElev may be either a fixed elevation in feet (legacy single-point AGL,
// the AOI-centre elevation) OR a function (lat, lng) => elevationFt that returns
// the terrain elevation directly under each aircraft. The function form lets AGL
// reflect the ground beneath the plane rather than the operating site; it should
// return null/NaN when it has no data for that point so we can fall back to 0.
function parseAdsbAircraft(acArray, centerLat, centerLng, groundElev) {
  if (!Array.isArray(acArray)) return [];
  const groundFn = typeof groundElev === 'function'
    ? groundElev
    : () => (typeof groundElev === 'number' ? groundElev : 0);
  return acArray
    .filter(ac => ac.lat != null && ac.lon != null && (ac.seen_pos == null || ac.seen_pos <= 60))
    .map(ac => {
      const altBaro = ac.alt_baro === 'ground' ? 0 : (typeof ac.alt_baro === 'number' ? ac.alt_baro : null);
      const altGeom = typeof ac.alt_geom === 'number' ? ac.alt_geom : null;
      const alt = altBaro != null ? altBaro : (altGeom != null ? altGeom : 0);
      let groundElevFt = groundFn(ac.lat, ac.lon);
      if (groundElevFt == null || !isFinite(groundElevFt)) groundElevFt = 0;
      const agl = Math.max(0, alt - groundElevFt);
      const distKm = haversine(centerLat, centerLng, ac.lat, ac.lon);
      return {
        hex: ac.hex || '',
        flight: (ac.flight || '').trim(),
        reg: ac.r || '',
        type: ac.t || '',
        lat: ac.lat,
        lon: ac.lon,
        alt_baro: altBaro,
        alt_geom: altGeom,
        groundElevFt: Math.round(groundElevFt),
        agl: Math.round(agl),
        gs: ac.gs != null ? ac.gs : null,
        track: ac.track != null ? ac.track : null,
        baro_rate: ac.baro_rate != null ? ac.baro_rate : null,
        squawk: ac.squawk || '',
        emergency: ac.emergency || 'none',
        seen: ac.seen != null ? ac.seen : null,
        seen_pos: ac.seen_pos != null ? ac.seen_pos : null,
        distNm: +(distKm / 1.852).toFixed(1),
      };
    })
    .sort((a, b) => a.distNm - b.distNm);
}

/**
 * Extract the aircraft array from an ADS-B API response. Providers disagree
 * on the field name: readsb-style APIs (adsb.lol, formerly airplanes.live) use `ac`,
 * adsb.fi has been observed serving `aircraft` — and the data proxy passes
 * whichever body through untouched, so both must be accepted or a successful
 * fetch can silently render zero traffic.
 */
function adsbAircraftList(json) {
  if (!json) return [];
  if (Array.isArray(json.ac)) return json.ac;
  if (Array.isArray(json.aircraft)) return json.aircraft;
  return [];
}

/**
 * One-line reason from the data proxy's /adsb 502 body
 * ({ error, providers: [{ name, status, detail }] }), e.g.
 * "adsb.fi HTTP 403, adsb.lol timeout". '' when the body names no providers
 * (an older Worker that only says "all ADS-B providers failed").
 */
function adsbProxyFailureSummary(body) {
  const list = body && Array.isArray(body.providers) ? body.providers : [];
  return list.filter(p => p && p.name)
    .map(p => p.status ? `${p.name} HTTP ${p.status}` : `${p.name} ${p.detail || 'unreachable'}`)
    .join(', ');
}

/**
 * Poll delay with backoff after consecutive total ADS-B failures (every
 * source refused, including the proxy). One blip retries at the normal
 * cadence; sustained outages step 30 s → 60 s so the app stops hammering
 * providers that are already refusing service (aggressive polling is how
 * IPs end up on their blocklists).
 */
function adsbPollDelay(failStreak, baseMs) {
  const base = baseMs || 5000;
  if (!failStreak || failStreak <= 1) return base;
  if (failStreak === 2) return 30000;
  return 60000;
}

/**
 * Decide what the selected-aircraft panel should do this render pass.
 * Time-based (not miss-count) because the map re-renders more than once per
 * poll cycle. lostAtMs is when the hex first went missing (null = seen on the
 * previous pass); maxLostMs is how long to keep showing stale data before
 * closing.
 * Returns one of:
 *   { action: 'none' }                 — nothing selected
 *   { action: 'update', ac }           — hex present: refresh position + data
 *   { action: 'lost', lostSecs }       — hex absent, under threshold (0 on first miss)
 *   { action: 'close' }                — hex absent for >= maxLostMs
 */
function resolveAdsbSelection(selHex, aircraft, lostAtMs, nowMs, maxLostMs) {
  if (!selHex) return { action: 'none' };
  const ac = (aircraft || []).find(a => a && a.hex === selHex);
  if (ac) return { action: 'update', ac };
  if (lostAtMs == null) return { action: 'lost', lostSecs: 0 };
  const lostMs = nowMs - lostAtMs;
  if (lostMs >= maxLostMs) return { action: 'close' };
  return { action: 'lost', lostSecs: Math.round(lostMs / 1000) };
}

/**
 * Format AGL altitude for compact icon labels.
 */
function formatAltitudeAgl(aglFt) {
  if (aglFt <= 0) return 'GND';
  if (aglFt < 1000) return String(Math.round(aglFt));
  return (aglFt / 1000).toFixed(1) + 'k';
}

// ============================================================
// TFR / NOTAM IMPORT — pure helpers (no DOM/Leaflet except DOMParser-guarded)
// Polygons use [lat, lng] vertex order to match the KML parser convention.
// ============================================================

// --- Geometry ---

function pointInPolygon(lat, lng, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const yi = poly[i][0], xi = poly[i][1];
    const yj = poly[j][0], xj = poly[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) &&
      (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonBBox(poly) {
  let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
  for (const p of poly) {
    if (p[0] < minLat) minLat = p[0];
    if (p[0] > maxLat) maxLat = p[0];
    if (p[1] < minLng) minLng = p[1];
    if (p[1] > maxLng) maxLng = p[1];
  }
  return { minLat, minLng, maxLat, maxLng };
}

function bboxesOverlap(a, b) {
  return a.minLat <= b.maxLat && a.maxLat >= b.minLat &&
         a.minLng <= b.maxLng && a.maxLng >= b.minLng;
}

// Segment intersection via orientation tests. Points are [lat, lng] = [y, x].
function segmentsIntersect(p1, p2, p3, p4) {
  function ccw(a, b, c) {
    return (c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1]);
  }
  const d1 = ccw(p3, p4, p1), d2 = ccw(p3, p4, p2);
  const d3 = ccw(p1, p2, p3), d4 = ccw(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
         ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

// Closed-segment test: crossing, touching (an endpoint on the other segment)
// and collinear overlap all count. Points are [lat, lng].
function _segmentsTouchOrCross(p1, p2, p3, p4) {
  const o = (a, b, c) => {
    const v = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    const eps = 1e-12 * (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) + Math.abs(c[0] - a[0]) + Math.abs(c[1] - a[1]) + 1);
    return Math.abs(v) <= eps ? 0 : (v > 0 ? 1 : -1);
  };
  const onSeg = (a, b, c) => Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) &&
                             Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]);
  const d1 = o(p3, p4, p1), d2 = o(p3, p4, p2), d3 = o(p1, p2, p3), d4 = o(p1, p2, p4);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  return (d1 === 0 && onSeg(p3, p4, p1)) || (d2 === 0 && onSeg(p3, p4, p2)) ||
         (d3 === 0 && onSeg(p1, p2, p3)) || (d4 === 0 && onSeg(p1, p2, p4));
}

// True if two rings overlap: bbox prefilter, then vertex-containment (both
// directions, catches full containment), then edge contact. Contact includes
// touching and collinear edges: a polygon drawn inside a TFR along its border
// has every vertex ON the boundary (pointInPolygon is ambiguous there) and no
// strictly crossing edge, and was reported as not intersecting. Touching
// rings therefore count as intersecting — the conservative call for airspace.
function polygonsIntersect(a, b) {
  if (!a || !b || a.length < 3 || b.length < 3) return false;
  if (!bboxesOverlap(polygonBBox(a), polygonBBox(b))) return false;
  for (const p of a) if (pointInPolygon(p[0], p[1], b)) return true;
  for (const p of b) if (pointInPolygon(p[0], p[1], a)) return true;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i], a2 = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const b1 = b[j], b2 = b[(j + 1) % b.length];
      if (_segmentsTouchOrCross(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

// Approximate a circle (meters) as a closed ring of [lat,lng] vertices.
function circleToPolygon(lat, lng, radiusM, segments) {
  segments = segments || 24;
  const R = 6371000;
  const latR = lat * Math.PI / 180, lngR = lng * Math.PI / 180;
  const dByR = radiusM / R;
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const brng = 2 * Math.PI * i / segments;
    const lat2 = Math.asin(Math.sin(latR) * Math.cos(dByR) +
      Math.cos(latR) * Math.sin(dByR) * Math.cos(brng));
    const lng2 = lngR + Math.atan2(
      Math.sin(brng) * Math.sin(dByR) * Math.cos(latR),
      Math.cos(dByR) - Math.sin(latR) * Math.sin(lat2));
    pts.push([lat2 * 180 / Math.PI, lng2 * 180 / Math.PI]);
  }
  pts.push(pts[0]);
  return pts;
}

// Even-odd point-in-rings test — handles polygons with holes and multipolygons.
// `rings` is an array of rings, each ring an array of [lat, lng] points. A point
// inside an odd number of rings is inside the polygon (so holes subtract).
function pointInRings(lat, lng, rings) {
  if (!rings || !rings.length) return false;
  let count = 0;
  for (const ring of rings) {
    if (pointInPolygon(lat, lng, ring)) count++;
  }
  return (count % 2) === 1;
}

// Shortest distance from point P to segment AB in a flat (e.g. pixel) plane.
// Used for hit-testing clicks against polylines.
function distPointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Distance (km) from (lat, lng) to a GeoJSON footprint: 0 when the point is
// inside it (holes subtract), else the shortest distance to any ring edge.
// Polygon and MultiPolygon; other geometries measure to their vertices.
// Returns null for a missing/empty geometry. Edges are measured in a local
// equirectangular plane centred on the point — ample for the tens of nm a fire
// query spans, and independent of vertex order (a vertex or "first-point
// centroid" is not proximity: a launch INSIDE a large perimeter read 38 nm).
function distanceToGeoJsonKm(lat, lng, geometry) {
  if (!geometry || !geometry.type) return null;
  const R = 6371.0088;
  const kx = Math.cos(lat * Math.PI / 180) * Math.PI / 180 * R;
  const ky = Math.PI / 180 * R;
  const proj = c => [(c[0] - lng) * kx, (c[1] - lat) * ky];
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates : null;
  let best = Infinity;
  if (polys) {
    for (const poly of polys) {
      if (!Array.isArray(poly) || !poly.length) continue;
      const rings = poly.filter(r => Array.isArray(r) && r.length >= 2).map(r => r.map(proj));
      if (!rings.length) continue;
      // Even-odd over the outer ring + holes of THIS polygon (origin = the point).
      let crossings = 0;
      for (const ring of rings) {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i], [xj, yj] = ring[j];
          if (((yi > 0) !== (yj > 0)) && (0 < (xj - xi) * (0 - yi) / (yj - yi) + xi)) inside = !inside;
          const d = distPointToSegment(0, 0, xj, yj, xi, yi);
          if (d < best) best = d;
        }
        if (inside) crossings++;
      }
      if (crossings % 2 === 1) return 0;
    }
  } else {
    const walk = c => {
      if (!Array.isArray(c)) return;
      if (typeof c[0] === 'number') { const [x, y] = proj(c); best = Math.min(best, Math.hypot(x, y)); }
      else c.forEach(walk);
    };
    if (geometry.type === 'GeometryCollection') {
      for (const g of geometry.geometries || []) {
        const d = distanceToGeoJsonKm(lat, lng, g);
        if (d != null && d < best) best = d;
      }
    } else walk(geometry.coordinates);
  }
  return isFinite(best) ? best : null;
}

// ============================================================
// PUBLIC vs PRIVATE LAND (BLM Surface Management Agency classification)
// The BLM National SMA layer assigns every surface a managing-agency code.
// PVT (private) and UND (undetermined) are the only non-public codes; everything
// else (BLM/USFS/NPS/FWS, state, local, tribal, military, other federal) is
// public/managed land. Used to flag when an operating area is partly on private
// land (advisory — "verify landowner permission", never an auto NO-GO).
// ============================================================

const SMA_NONPUBLIC_CODES = new Set(['PVT', 'UND', '']);

// Map an SMA ADMIN_AGENCY_CODE to a display label, map color, and public flag.
function smaAgencyInfo(code) {
  const c = String(code == null ? '' : code).toUpperCase().trim();
  const PUB = {
    BLM: ['Bureau of Land Management', '#f4a460'], USFS: ['US Forest Service', '#2e8b3d'],
    USDA: ['USDA', '#2e8b3d'], NPS: ['National Park Service', '#5b8c3e'],
    FWS: ['US Fish & Wildlife', '#3aa17e'], USBR: ['Bureau of Reclamation', '#4682b4'],
    USACE: ['Army Corps of Engineers', '#4f7fb5'], DOE: ['Dept. of Energy', '#5f9ea0'],
    DOD: ['Dept. of Defense', '#6b8e9e'], ARMY: ['US Army', '#6b8e9e'],
    NAVY: ['US Navy', '#6b8e9e'], USAF: ['US Air Force', '#6b8e9e'],
    USMC: ['US Marine Corps', '#6b8e9e'], USCG: ['US Coast Guard', '#6b8e9e'],
    BIA: ['Bureau of Indian Affairs', '#cd853f'], NTVALL: ['Tribal Land', '#cd853f'],
    NTVPIC: ['Tribal Land', '#cd853f'], ST: ['State', '#9370db'],
    LG: ['Local Government', '#7b68ee'], VA: ['Veterans Affairs', '#5f9ea0'],
    DOI: ['Dept. of Interior', '#5f9ea0'], DOT: ['Dept. of Transportation', '#5f9ea0'],
    FAA: ['FAA', '#5f9ea0'], GSA: ['General Services Admin', '#5f9ea0'],
    BPA: ['Bonneville Power', '#5f9ea0'], BOP: ['Bureau of Prisons', '#5f9ea0'],
    NOAA: ['NOAA', '#5f9ea0'], USPS: ['US Postal Service', '#5f9ea0'],
    HHS: ['Health & Human Svcs', '#5f9ea0'], OTHFE: ['Other Federal', '#5f9ea0'],
    FHA: ['Federal Highway', '#5f9ea0'],
  };
  if (PUB[c]) return { code: c, label: PUB[c][0], color: PUB[c][1], isPublic: true };
  if (c === 'PVT') return { code: 'PVT', label: 'Private', color: '#b04a4a', isPublic: false };
  if (c === 'UND' || c === '') return { code: 'UND', label: 'Undetermined', color: '#8a8a8a', isPublic: false };
  // Unknown future code: treat as managed unless it's an explicit non-public code.
  return { code: c, label: c, color: '#6b9e8e', isPublic: !SMA_NONPUBLIC_CODES.has(c) };
}

function smaIsPublic(code) { return smaAgencyInfo(code).isPublic; }

// An entry is either one ring ([[lat,lng], …]) or one polygon WITH holes
// ([outerRing, hole, …]); a polygon is tested even-odd so a hole (e.g. a
// private inholding in a National Forest) is outside it.
function _ringOrPolyContains(lat, lng, entry) {
  if (!entry || !entry.length) return false;
  return Array.isArray(entry[0] && entry[0][0]) ? pointInRings(lat, lng, entry) : pointInPolygon(lat, lng, entry);
}

// What fraction of an operating area falls on non-public land.
// aoiRing: closed ring of [lat,lng]; publicRings: flat array of public-land rings
// ([lat,lng] each). Lays an n×n lattice over the AOI bbox, keeps the points inside
// the AOI, and counts a point private when it is inside ZERO public rings. Callers
// should suppress the caution when there was no public data at all (no coverage ≠
// private) — check `anyPublic`/the feature count before trusting privateFrac.
function classifyAreaPublicPrivate(aoiRing, publicRings, n) {
  n = n || 11;
  const res = { sampled: 0, privateCount: 0, privateFrac: 0, anyPublic: !!(publicRings && publicRings.length) };
  if (!aoiRing || aoiRing.length < 3) return res;
  const bb = polygonBBox(aoiRing);
  const span = (n > 1) ? (n - 1) : 1;
  const latStep = (bb.maxLat - bb.minLat) / span;
  const lngStep = (bb.maxLng - bb.minLng) / span;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const lat = bb.minLat + i * latStep;
      const lng = bb.minLng + j * lngStep;
      if (!pointInPolygon(lat, lng, aoiRing)) continue;
      res.sampled++;
      let isPublic = false;
      for (const ring of (publicRings || [])) {
        if (_ringOrPolyContains(lat, lng, ring)) { isPublic = true; break; }
      }
      if (!isPublic) res.privateCount++;
    }
  }
  res.privateFrac = res.sampled ? res.privateCount / res.sampled : 0;
  return res;
}

// Per-carrier LTE coverage at a point. `carriers` is { att, tmobile, verizon },
// each a flat array of coverage rings ([lat,lng]). Returns booleans + a count.
function cellCoverageAt(lat, lng, carriers) {
  const out = { att: false, tmobile: false, verizon: false, count: 0, anyCovered: false };
  if (!carriers) return out;
  ['att', 'tmobile', 'verizon'].forEach(k => {
    const rings = carriers[k];
    if (rings && rings.length) {
      for (const ring of rings) { if (_ringOrPolyContains(lat, lng, ring)) { out[k] = true; break; } }
    }
    if (out[k]) out.count++;
  });
  out.anyCovered = out.count > 0;
  return out;
}

// --- Coordinate parsing ---

// Parse an FAA coordinate. Handles two FAA encodings:
//  - decimal degrees with trailing hemisphere: "120.01666667W" -> -120.0166...
//  - packed DMS with trailing hemisphere:      "1200100W" (DDDMMSS) -> -120.0166...
// A leading "-" is also honored. Returns NaN on failure.
function parseFaaCoord(raw) {
  if (raw == null) return NaN;
  let s = String(raw).trim();
  if (!s) return NaN;
  let sign = 1;
  const last = s.charAt(s.length - 1).toUpperCase();
  if (last === 'N' || last === 'S' || last === 'E' || last === 'W') {
    if (last === 'S' || last === 'W') sign = -1;
    s = s.slice(0, -1).trim();
  } else if (s.charAt(0) === '-') {
    sign = -1; s = s.slice(1);
  }
  s = s.replace(/[^0-9.]/g, '');
  if (!s) return NaN;
  const dotIdx = s.indexOf('.');
  const intLen = (dotIdx === -1 ? s.length : dotIdx);
  // Decimal degrees: 2-3 integer digits (lat <=90, lon <=180)
  if (dotIdx !== -1 && intLen <= 3) {
    const v = parseFloat(s);
    return isNaN(v) ? NaN : sign * v;
  }
  if (dotIdx === -1 && intLen <= 3) {
    const v = parseFloat(s);
    return isNaN(v) ? NaN : sign * v;
  }
  // Packed DMS: trailing 2 digits = seconds, next 2 = minutes, rest = degrees
  const intPart = dotIdx === -1 ? s : s.slice(0, dotIdx);
  const fracPart = dotIdx === -1 ? '' : s.slice(dotIdx);
  let deg, min, sec;
  if (intPart.length >= 5) {
    sec = parseInt(intPart.slice(-2), 10) + (fracPart ? parseFloat('0' + fracPart) : 0);
    min = parseInt(intPart.slice(-4, -2), 10);
    deg = parseInt(intPart.slice(0, -4), 10);
  } else {
    sec = 0;
    min = parseInt(intPart.slice(-2), 10);
    deg = parseInt(intPart.slice(0, -2), 10);
  }
  if (isNaN(deg) || isNaN(min) || isNaN(sec)) return NaN;
  return sign * (deg + min / 60 + sec / 3600);
}

// Normalize an FAA date string to an ISO-8601 instant. Detail-XML times are
// emitted without an offset but flagged UTC, so assume Z when none is present.
function normalizeFaaDate(s) {
  if (!s) return null;
  s = String(s).trim();
  if (!s) return null;
  if (/[Zz]$|[+\-]\d{2}:?\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return s + 'Z';
  return s;
}

// --- TFR ingest ---

// Outer rings of a GeoJSON geometry, as [lat,lng] (GeoJSON stores [lng,lat]).
function geoJsonOuterRings(geom) {
  if (!geom) return [];
  const swap = ring => ring.map(c => [c[1], c[0]]);
  if (geom.type === 'Polygon') {
    return (geom.coordinates && geom.coordinates[0]) ? [swap(geom.coordinates[0])] : [];
  }
  if (geom.type === 'MultiPolygon') {
    return (geom.coordinates || [])
      .map(poly => (poly && poly[0]) ? swap(poly[0]) : null)
      .filter(Boolean);
  }
  return [];
}

// Normalized TFR shape produced by every parser:
// { id, name, type, artcc, state, lowerAlt, upperAlt, altUom,
//   effectiveStart, effectiveEnd, reason, source, polygons:[[ [lat,lng], ... ]] }

// Parse the GeoServer GeoJSON (TFR:V_TFR_LOC) — primary, geometry-bearing path.
// Also accepts the exportTfrList array shape (delegates to parseTfrList).
function parseTfrGeoJson(input) {
  const errors = [], tfrs = [];
  let obj;
  try { obj = (typeof input === 'string') ? JSON.parse(input) : input; }
  catch (e) { return { tfrs, errors: ['Invalid JSON: ' + (e.message || e)] }; }
  if (!obj) return { tfrs, errors: ['Empty input'] };
  if (Array.isArray(obj)) return parseTfrList(obj);
  let features = null;
  if (obj.type === 'FeatureCollection') features = obj.features || [];
  else if (obj.type === 'Feature') features = [obj];
  else if (Array.isArray(obj.features)) features = obj.features;
  if (!features) return { tfrs, errors: ['Not a GeoJSON FeatureCollection or TFR list'] };
  features.forEach((f, idx) => {
    try {
      const p = f.properties || {};
      const polygons = geoJsonOuterRings(f.geometry);
      if (!polygons.length) return;
      const key = p.NOTAM_KEY || p.notam_id || p.NOTAM || '';
      const id = key ? String(key).split('-')[0] : ('TFR-' + (idx + 1));
      tfrs.push({
        id,
        name: p.TITLE || p.NAME || p.description || id,
        type: p.LEGAL || p.type || p.TYPE_CODE || '',
        artcc: p.CNS_LOCATION_ID || p.facility || '',
        state: p.STATE || p.state || '',
        lowerAlt: null, upperAlt: null, altUom: null,
        effectiveStart: null, effectiveEnd: null,
        reason: p.TITLE || '',
        source: 'geojson',
        polygons,
      });
    } catch (e) { errors.push('Feature ' + idx + ': ' + (e.message || e)); }
  });
  return { tfrs, errors };
}

// Parse the exportTfrList JSON (no geometry — informational list only).
function parseTfrList(input) {
  const errors = [], tfrs = [];
  let arr;
  try { arr = (typeof input === 'string') ? JSON.parse(input) : input; }
  catch (e) { return { tfrs, errors: ['Invalid JSON: ' + (e.message || e)] }; }
  if (!Array.isArray(arr)) return { tfrs, errors: ['Expected a TFR list array'] };
  arr.forEach((e, idx) => {
    const id = e.notam_id || e.NOTAM_ID || ('TFR-' + (idx + 1));
    tfrs.push({
      id: String(id),
      name: e.description || e.TITLE || String(id),
      type: e.type || e.TYPE || '',
      artcc: e.facility || e.FACILITY || '',
      state: e.state || e.STATE || '',
      lowerAlt: null, upperAlt: null, altUom: null,
      effectiveStart: null, effectiveEnd: null,
      reason: e.description || '',
      source: 'list',
      polygons: [],
    });
  });
  return { tfrs, errors };
}

function _tagText(el, tag) {
  if (!el) return null;
  const n = el.getElementsByTagName(tag);
  return n.length ? (n[0].textContent || '').trim() : null;
}

function _avxRing(parent) {
  const ring = [];
  const avxs = parent.getElementsByTagName('Avx');
  for (let v = 0; v < avxs.length; v++) {
    const lat = parseFaaCoord(_tagText(avxs[v], 'geoLat'));
    const lng = parseFaaCoord(_tagText(avxs[v], 'geoLong'));
    if (!isNaN(lat) && !isNaN(lng)) ring.push([lat, lng]);
  }
  return ring;
}

function _extractDetailPolygons(not) {
  const polys = [];
  const areas = not.getElementsByTagName('abdMergedArea');
  for (let a = 0; a < areas.length; a++) {
    const ring = _avxRing(areas[a]);
    if (ring.length >= 3) polys.push(ring);
  }
  const abds = not.getElementsByTagName('Abd');
  for (let a = 0; a < abds.length; a++) {
    const avxs = abds[a].getElementsByTagName('Avx');
    for (let v = 0; v < avxs.length; v++) {
      const ctNode = avxs[v].getElementsByTagName('codeType')[0];
      const ct = ctNode ? (ctNode.textContent || '').trim() : '';
      if (ct === 'CIR') {
        const lat = parseFaaCoord(_tagText(avxs[v], 'geoLat'));
        const lng = parseFaaCoord(_tagText(avxs[v], 'geoLong'));
        const rad = parseFloat(_tagText(avxs[v], 'valRadiusArc'));
        const uom = (_tagText(avxs[v], 'uomRadiusArc') || 'NM').toUpperCase();
        if (!isNaN(lat) && !isNaN(lng) && !isNaN(rad)) {
          const radM = uom === 'KM' ? rad * 1000 : rad * 1852;
          polys.push(circleToPolygon(lat, lng, radM, 36));
        }
      }
    }
  }
  if (polys.length === 0) {
    for (let a = 0; a < abds.length; a++) {
      const ring = _avxRing(abds[a]);
      if (ring.length >= 3) polys.push(ring);
    }
  }
  return polys;
}

function _tfrAltValue(v) {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : s.toUpperCase();
}

// Normalize a parsed FAA "XNOTAM-Update" detail document (altitudes + times).
function normalizeTfrDetailDoc(doc) {
  const errors = [], tfrs = [];
  if (!doc) return { tfrs, errors: ['No document'] };
  const nots = doc.getElementsByTagName('Not');
  for (let i = 0; i < nots.length; i++) {
    try {
      const not = nots[i];
      const id = _tagText(not, 'txtLocalName') || _tagText(not, 'noSeqNo') || ('TFR-' + (i + 1));
      const upper = _tagText(not, 'valDistVerUpper');
      const lower = _tagText(not, 'valDistVerLower');
      const uom = _tagText(not, 'uomDistVerUpper') || _tagText(not, 'uomDistVerLower');
      const reason = _tagText(not, 'txtDescrPurpose') || _tagText(not, 'codeType') || '';
      tfrs.push({
        id: String(id),
        name: _tagText(not, 'txtNameTitle') || _tagText(not, 'txtNameCity') || reason || String(id),
        type: _tagText(not, 'codeType') || '',
        artcc: _tagText(not, 'codeFacility') || '',
        state: _tagText(not, 'txtNameUSState') || '',
        // Empty tag → unknown (not 0 ft); a word such as "UNL" stays as written
        // (Number('UNL') is NaN and printed "NaN").
        lowerAlt: _tfrAltValue(lower),
        upperAlt: _tfrAltValue(upper),
        altUom: uom || null,
        effectiveStart: normalizeFaaDate(_tagText(not, 'dateEffective')),
        effectiveEnd: normalizeFaaDate(_tagText(not, 'dateExpire')),
        reason,
        source: 'detail-xml',
        polygons: _extractDetailPolygons(not),
      });
    } catch (e) { errors.push('Not ' + i + ': ' + (e.message || e)); }
  }
  return { tfrs, errors };
}

// DOMParser-guarded wrapper around normalizeTfrDetailDoc.
function parseTfrDetailXml(str) {
  if (typeof str !== 'string') return { tfrs: [], errors: ['Expected XML string'] };
  if (typeof DOMParser === 'undefined') return { tfrs: [], errors: ['DOMParser unavailable'] };
  let doc;
  try { doc = new DOMParser().parseFromString(str, 'text/xml'); }
  catch (e) { return { tfrs: [], errors: ['XML parse error: ' + (e.message || e)] }; }
  if (doc.getElementsByTagName('parsererror').length) return { tfrs: [], errors: ['Malformed XML'] };
  return normalizeTfrDetailDoc(doc);
}

// TFRs whose geometry intersects the drawn area polygon.
function filterTfrsIntersectingArea(tfrs, areaPoly) {
  if (!Array.isArray(tfrs) || !areaPoly || areaPoly.length < 3) return [];
  return tfrs.filter(t => Array.isArray(t.polygons) &&
    t.polygons.some(ring => polygonsIntersect(ring, areaPoly)));
}

// Whether a TFR is active at the given instant. Null times => treat active
// (a missing window must never silently suppress a NO-GO).
function isTfrActiveNow(tfr, nowMs) {
  const now = (nowMs == null) ? Date.now() : nowMs;
  const start = tfr.effectiveStart ? Date.parse(tfr.effectiveStart) : NaN;
  const end = tfr.effectiveEnd ? Date.parse(tfr.effectiveEnd) : NaN;
  if (!isNaN(start) && now < start) return false;
  if (!isNaN(end) && now > end) return false;
  return true;
}

// --- NOTAM ingest (best-effort) ---

function _icaoDate(s) {
  if (!/^\d{10}$/.test(s)) return null;
  return `${2000 + +s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}T${s.slice(6, 8)}:${s.slice(8, 10)}:00Z`;
}

function _parseOneNotam(block) {
  const obj = {
    id: '', location: '', type: '', body: block.trim(),
    effectiveStart: null, effectiveEnd: null,
    lowerAlt: null, upperAlt: null, lat: null, lng: null, polygons: [], source: 'text',
  };
  let m = block.match(/!\s*([A-Z]{3,4})\s+([A-Z0-9]+\/[A-Z0-9]+)/);
  if (m) { obj.location = m[1]; obj.id = m[2]; obj.type = 'FDC/domestic'; }
  const paren = block.match(/\(([A-Z]\d{4}\/\d{2})\b/); if (paren && !obj.id) obj.id = paren[1];
  const ntype = block.match(/\bNOTAM([NRC])\b/); if (ntype && !obj.type) obj.type = 'NOTAM' + ntype[1];
  const a = block.match(/\bA\)\s*([A-Z]{4})/); if (a) obj.location = obj.location || a[1];
  const q = block.match(/\bQ\)\s*([A-Z]{4})/); if (q && !obj.location) obj.location = q[1];
  const b1 = block.match(/\bB\)\s*(\d{10})/); if (b1) obj.effectiveStart = _icaoDate(b1[1]);
  const c1 = block.match(/\bC\)\s*(\d{10})/); if (c1) obj.effectiveEnd = _icaoDate(c1[1]);
  const idm = block.match(/\b([A-Z]\d{4}\/\d{2})\b/); if (idm && !obj.id) obj.id = idm[1];
  // ICAO F)/G) altitude fields
  const f1 = block.match(/\bF\)\s*([^\n]*?)(?=\s+[A-GQ]\)|$)/m); if (f1) obj.lowerAlt = f1[1].trim();
  const g1 = block.match(/\bG\)\s*([^\n]*?)(?=\s+[A-GQ]\)|$)/m); if (g1) obj.upperAlt = g1[1].trim();
  // Domestic altitude band, e.g. "SFC-2000FT AGL", "1000FT-FL180 MSL"
  if (obj.lowerAlt == null && obj.upperAlt == null) {
    const alt = block.match(/\b(SFC|GND|UNL|FL\d{2,3}|\d{3,5}\s?FT)\s?-\s?(SFC|GND|UNL|FL\d{2,3}|\d{3,5}\s?FT)(?:\s*(AGL|MSL))?/i);
    if (alt) {
      const ref = alt[3] ? ' ' + alt[3].toUpperCase() : '';
      obj.lowerAlt = alt[1].toUpperCase().replace(/\s+/g, '') + ref;
      obj.upperAlt = alt[2].toUpperCase().replace(/\s+/g, '') + ref;
    }
  }
  // Coordinates. Domestic NOTAMs express areas as a list of DMS vertices OR a
  // radius around a center point. DMS may carry decimal seconds (e.g. 382948.90N).
  const coordRe = /(\d{6}(?:\.\d+)?)([NS])\s*(\d{7}(?:\.\d+)?)([EW])/g;
  const verts = [];
  let cm;
  while ((cm = coordRe.exec(block)) !== null) {
    const lat = parseFaaCoord(cm[1] + cm[2]);
    const lng = parseFaaCoord(cm[3] + cm[4]);
    if (!isNaN(lat) && !isNaN(lng)) verts.push([lat, lng]);
  }
  // Circle: "5NM RADIUS OF <coord>" or "WI 5NM OF <coord>". The radius pattern is
  // \d*\.?\d+ so a leading-decimal radius like ".25NM" is captured as 0.25, not 25.
  const circ = block.match(/(\d*\.?\d+)\s*NM\s+RADIUS\s+OF\s+(\d{6}(?:\.\d+)?)([NS])\s*(\d{7}(?:\.\d+)?)([EW])/i)
            || block.match(/\bWI\s+(\d*\.?\d+)\s*NM\s+OF\s+(\d{6}(?:\.\d+)?)([NS])\s*(\d{7}(?:\.\d+)?)([EW])/i);
  if (circ) {
    const radNm = parseFloat(circ[1]);
    const clat = parseFaaCoord(circ[2] + circ[3]);
    const clng = parseFaaCoord(circ[4] + circ[5]);
    if (!isNaN(radNm) && !isNaN(clat) && !isNaN(clng)) {
      obj.polygons = [circleToPolygon(clat, clng, radNm * 1852, 32)];
      obj.lat = clat; obj.lng = clng;
    }
  }
  if (!obj.polygons.length && verts.length >= 3) {
    const ring = verts.slice();
    const first = ring[0], last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
    obj.polygons = [ring];
    obj.lat = verts.reduce((s, v) => s + v[0], 0) / verts.length;
    obj.lng = verts.reduce((s, v) => s + v[1], 0) / verts.length;
  } else if (!obj.polygons.length && verts.length >= 1) {
    obj.lat = verts[0][0];
    obj.lng = verts[0][1];
  }
  // Domestic time window, e.g. "2601121600-2608220400" (YYMMDDHHMM-YYMMDDHHMM, UTC)
  if (!obj.effectiveStart && !obj.effectiveEnd) {
    const tr = block.match(/\b(\d{10})-(\d{10})\b/);
    if (tr) { obj.effectiveStart = _icaoDate(tr[1]); obj.effectiveEnd = _icaoDate(tr[2]); }
  }
  if (!obj.id) obj.id = '(unparsed)';
  return obj;
}

// Parse NOTAM text pasted/copied from the FAA NOTAM Search results page, or
// from an opened PDF/Excel, into normalized records. Tolerant of copied-page
// furniture and of records that are not blank-line separated.
// Parse a US "MM/DD/YYYY HHMM" date (optional trailing EST=estimated) to ISO UTC.
function _usDate(s) {
  if (!s) return null;
  s = String(s).trim();
  if (/^PERM/i.test(s)) return null;
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2})(\d{2})/);
  return m ? `${m[3]}-${m[1]}-${m[2]}T${m[4]}:${m[5]}:00Z` : null;
}

function parseNotamText(text) {
  const errors = [], notams = [];
  if (typeof text !== 'string' || !text.trim()) return { notams, errors };
  let raw = text.replace(/\r\n?/g, '\n');
  // Strip common copied-page furniture: page numbers, bare URLs, print timestamps.
  raw = raw.replace(/^[ \t]*Page \d+ of \d+.*$/gim, '')
           .replace(/^[ \t]*https?:\/\/\S+[ \t]*$/gim, '')
           .replace(/^[ \t]*\d{1,2}\/\d{1,2}\/\d{2,4},?[ \t]+\d{1,2}:\d{2}.*$/gim, '');

  // FAA NOTAM Search WEB-DISPLAY format: records delimited by a metadata header
  // like "<FAC>Number: 6/9738 Class: ProcedureStart Date UTC: 04/08/2026 1836End Date UTC: PERM".
  const headerRe = /([A-Z]{2,4})Number:\s*(\S+)\s+Class:\s*([A-Za-z]+?)Start Date UTC:\s*([\d/]+\s+\d{3,4})\s*End Date UTC:\s*([^\n]*)/g;
  const heads = [];
  let hm;
  while ((hm = headerRe.exec(raw)) !== null) {
    heads.push({ start: hm.index, end: headerRe.lastIndex, fac: hm[1], num: hm[2], cls: hm[3], sd: hm[4], ed: hm[5] });
  }
  if (heads.length) {
    // Any text before the first header is the tail of an un-captured NOTAM
    // (minus the "Digital NOTAM"/"Letter to Airmen" prefix that labels the first header).
    const lead = raw.slice(0, heads[0].start)
      .replace(/(?:Digital NOTAM|Letter to Airmen)\s*$/i, '').trim();
    if (lead && /[A-Z]{2,}/.test(lead)) { try { notams.push(_parseOneNotam(lead)); } catch (_) {} }
    heads.forEach((h, i) => {
      try {
        const bodyEnd = (i + 1 < heads.length) ? heads[i + 1].start : raw.length;
        let body = raw.slice(h.end, bodyEnd)
          .replace(/(?:Digital NOTAM|Letter to Airmen)\s*$/i, '').trim();
        const rec = _parseOneNotam(body || h.num);
        rec.id = h.num;
        rec.location = h.fac;
        rec.type = h.cls;
        if (!rec.effectiveStart) rec.effectiveStart = _usDate(h.sd);
        if (!rec.effectiveEnd) rec.effectiveEnd = _usDate(h.ed);
        notams.push(rec);
      } catch (e) { errors.push('Record ' + i + ': ' + (e.message || e)); }
    });
    return { notams, errors };
  }

  // RAW/ICAO format: blank-line separated blocks.
  let blocks = raw.split(/\n[ \t]*\n/).map(b => b.trim()).filter(Boolean);
  // Fallback: if it did not segment, split before NOTAM start markers.
  if (blocks.length <= 1) {
    const parts = raw.split(/\n(?=!\s*[A-Z]{3,4}\b|\([A-Z]\d{4}\/\d{2}\b|FDC\s+\d|[A-Z]{4}\s+[A-Z]\d{4}\/\d{2}\b)/)
      .map(b => b.trim()).filter(Boolean);
    if (parts.length > 1) blocks = parts;
  }
  blocks.forEach((b, idx) => {
    try { notams.push(_parseOneNotam(b)); }
    catch (e) { errors.push('Block ' + idx + ': ' + (e.message || e)); }
  });
  return { notams, errors };
}

// Minimal static identifier->coord fallback for offline NOTAM geolocation.
const ARTCC_REF = {
  KSMF: [38.6954, -121.5908], KSAC: [38.5125, -121.4935], KMCC: [38.6676, -121.4008],
  KPVF: [38.7243, -120.7533], KTRK: [39.3200, -120.1396], KOAK: [37.7213, -122.2207],
  KSFO: [37.6213, -122.3790], KRNO: [39.4991, -119.7681], ZOA: [38.5, -121.5],
};

// Best-effort: set notam.lat/lng from embedded coords, live airports, or fallback.
function geolocateNotam(notam, airports) {
  if (!notam) return notam;
  if (notam.lat != null && notam.lng != null && !isNaN(notam.lat) && !isNaN(notam.lng)) return notam;
  const loc = (notam.location || '').toUpperCase();
  if (loc && Array.isArray(airports)) {
    const hit = airports.find(a => (a.icao || '').toUpperCase() === loc);
    if (hit) { notam.lat = hit.lat; notam.lng = hit.lng; return notam; }
  }
  if (loc && ARTCC_REF[loc]) { notam.lat = ARTCC_REF[loc][0]; notam.lng = ARTCC_REF[loc][1]; }
  return notam;
}

// --- ARTCC scoping for deep-links (approximate; for human-readable labels) ---

const ARTCC_BOUNDS = [
  { id: 'ZOA', name: 'Oakland Center',     bbox: { minLat: 36.4, maxLat: 42.1, minLng: -124.6, maxLng: -119.4 } },
  { id: 'ZLA', name: 'Los Angeles Center', bbox: { minLat: 32.0, maxLat: 37.2, minLng: -121.6, maxLng: -114.0 } },
  { id: 'ZSE', name: 'Seattle Center',     bbox: { minLat: 42.0, maxLat: 49.1, minLng: -125.0, maxLng: -116.0 } },
  { id: 'ZLC', name: 'Salt Lake Center',   bbox: { minLat: 37.0, maxLat: 44.5, minLng: -119.3, maxLng: -109.0 } },
  { id: 'ZDV', name: 'Denver Center',      bbox: { minLat: 36.9, maxLat: 45.2, minLng: -111.1, maxLng: -102.0 } },
];

function artccForPoint(lat, lng) {
  for (const a of ARTCC_BOUNDS) {
    const b = a.bbox;
    if (lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng) {
      return { id: a.id, name: a.name };
    }
  }
  return null;
}

function artccsForArea(areaPoly) {
  if (!Array.isArray(areaPoly) || !areaPoly.length) return [];
  const bb = polygonBBox(areaPoly);
  const probes = [
    [bb.minLat, bb.minLng], [bb.minLat, bb.maxLng],
    [bb.maxLat, bb.minLng], [bb.maxLat, bb.maxLng],
    [(bb.minLat + bb.maxLat) / 2, (bb.minLng + bb.maxLng) / 2],
  ];
  const found = {};
  for (const p of probes) {
    const a = artccForPoint(p[0], p[1]);
    if (a) found[a.id] = a;
  }
  return Object.values(found);
}

// --- FAA VFR Sectional chart edition helpers ---
// The FAA VFR Sectional tile service publishes a new edition every 56 days.
// parseSectionalEdition() extracts the edition stamp from the ArcGIS MapServer
// metadata text and normalizes it to YYYY-MM-DD. The service has used both
// formats (documentInfo.subject switched to US order by Oct 2026):
//   "Updated with the latest charts on 2026-05-13 16:18:39.073216"
//   "Updated with the latest charts on 07-09-2026."
// Returns the first valid date in the text, or null if none is present.
function parseSectionalEdition(description) {
  if (typeof description !== 'string') return null;
  const re = /(\d{4})-(\d{2})-(\d{2})|\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/g;
  let m;
  while ((m = re.exec(description)) !== null) {
    const y = +(m[1] || m[6]), mo = +(m[2] || m[4]), d = +(m[3] || m[5]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

// Deterministic 56-day cycle used ONLY as a cold-start fallback edition when
// the device has never reached the service. Anchored to the verified
// 2026-05-13 edition; the live `?f=json` description is authoritative whenever
// the device is online. Returns the latest cycle date <= todayISO.
const SECTIONAL_CYCLE_ANCHOR = '2026-05-13';
const SECTIONAL_CYCLE_DAYS = 56;
function currentSectionalCycle(todayISO) {
  const MS_DAY = 86400000;
  const anchor = Date.parse(SECTIONAL_CYCLE_ANCHOR + 'T00:00:00Z');
  const t = todayISO
    ? Date.parse(/T/.test(todayISO) ? todayISO : todayISO + 'T00:00:00Z')
    : anchor;
  if (isNaN(t)) return SECTIONAL_CYCLE_ANCHOR;
  const cycleMs = SECTIONAL_CYCLE_DAYS * MS_DAY;
  const k = Math.floor((t - anchor) / cycleMs);
  return new Date(anchor + k * cycleMs).toISOString().slice(0, 10);
}

// --- FAA NOTAM Search backend (notamSearch/search) JSON → app NOTAM objects ---
// The Worker proxies the public FAA NOTAM Search backend; this turns its JSON
// into the same NOTAM shape used by the file/paste importer. Undocumented source
// — treated as advisory; safety-critical NOTAMs must still be verified officially.
function _notamSearchDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') { const d = new Date(v); return isNaN(d.getTime()) ? null : d.toISOString(); }
  const s = String(v).trim();
  if (/^perm/i.test(s)) return 'PERM'; // permanent — keep for display; no expiry
  // FAA NOTAM Search format: MM/DD/YYYY HHMM (24h, no colon), optional glued TZ
  // (e.g. "1953EST"). Treat as UTC (most NOTAM times are; a rare TZ-tagged one is
  // off by its offset — acceptable for an advisory display).
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2})(\d{2})/);
  if (m) {
    const iso = `${m[3]}-${m[1]}-${m[2]}T${m[4]}:${m[5]}:00Z`;
    return isNaN(Date.parse(iso)) ? s : iso;
  }
  if (/^\d{12,}$/.test(s)) { const d = new Date(Number(s)); return isNaN(d.getTime()) ? s : d.toISOString(); }
  const t = Date.parse(s);
  return isNaN(t) ? s : new Date(t).toISOString();
}

function parseNotamSearchItem(item) {
  if (!item || typeof item !== 'object') return null;
  if (item.cancelledOrExpired === true) return null;
  let lat = null, lng = null;
  if (item.mapPointer) {
    const m = String(item.mapPointer).match(/POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)/i);
    if (m) { lng = parseFloat(m[1]); lat = parseFloat(m[2]); } // WKT is POINT(lon lat)
  }
  const location = item.facilityDesignator || item.icaoId || item.airportName || '';
  const body = item.traditionalMessage || item.icaoMessage || item.plainLanguageMessage || '';
  const id = item.notamNumber || item.id || (location + ' ' + (item.featureName || '')).trim() || 'NOTAM';
  const n = {
    id: String(id),
    location: String(location),
    type: String(item.keyword || item.featureName || ''),
    body: String(body).trim(),
    effectiveStart: _notamSearchDate(item.startDate),
    effectiveEnd: _notamSearchDate(item.endDate),
    lowerAlt: null, upperAlt: null,
    lat, lng, polygons: [],
    source: 'notamSearch',
  };
  // Enrich from the message text: the FAA backend gives only a point, but the
  // body often defines the real area ("3NM RADIUS OF <dms>"), altitude band, and
  // schedule. Reuse the existing NOTAM-text parser to recover those.
  try {
    const ext = _parseOneNotam(n.body);
    if (ext) {
      if (ext.polygons && ext.polygons.length) {
        n.polygons = ext.polygons;
        if (ext.lat != null && ext.lng != null) { n.lat = ext.lat; n.lng = ext.lng; } // real-area center beats the point
      }
      if (n.lowerAlt == null && ext.lowerAlt != null) n.lowerAlt = ext.lowerAlt;
      if (n.upperAlt == null && ext.upperAlt != null) n.upperAlt = ext.upperAlt;
      if (n.effectiveStart == null && ext.effectiveStart != null) n.effectiveStart = ext.effectiveStart;
      if (n.effectiveEnd == null && ext.effectiveEnd != null) n.effectiveEnd = ext.effectiveEnd;
    }
  } catch (_) { /* keep base fields */ }
  return n;
}

function parseNotamSearchResponse(data) {
  const out = [];
  let obj = data;
  if (typeof data === 'string') { try { obj = JSON.parse(data); } catch (_) { return out; } }
  if (!obj || !Array.isArray(obj.notamList)) return out;
  obj.notamList.forEach(item => { const n = parseNotamSearchItem(item); if (n) out.push(n); });
  return out;
}

// ============================================================
// NOTAM readability + UAS relevance (for the live NOTAM feed)
// ============================================================

// FAA/ICAO NOTAM contraction -> plain English (high-frequency domestic + airport
// + airspace + obstacle set). Used by expandNotamText. Single-letter and
// ICAO-field-marker-colliding tokens are intentionally omitted.
const NOTAM_CONTRACTIONS = {
  ACT: 'active', ACTV: 'active', ABN: 'abandoned', AVBL: 'available',
  CLSD: 'closed', CMSND: 'commissioned', DCMSND: 'decommissioned',
  DEACTVT: 'deactivated', DSPLCD: 'displaced', INOP: 'inoperative',
  OTS: 'out of service', UNUSBL: 'unusable', USBL: 'usable', WIP: 'work in progress',
  UNMKD: 'unmarked', UNLGTD: 'unlighted', OPR: 'operate', OPRG: 'operating',
  OPN: 'open', OBSC: 'obscured', RMVD: 'removed', RPLCD: 'replaced',
  REL: 'released', REP: 'report', RSTD: 'restricted', SVC: 'service',
  TEMPO: 'temporary', TEMP: 'temporary', WEF: 'with effect from',
  UFN: 'until further notice', COND: 'condition', EXC: 'except', EXCP: 'except',
  MAINT: 'maintenance', CTC: 'contact', CHG: 'change', CNL: 'cancel', CXL: 'cancel',
  DEP: 'departure', ARR: 'arrival', CTL: 'control', MON: 'monitor', ESTD: 'established',
  ACFT: 'aircraft', UAS: 'unmanned aircraft system', UA: 'unmanned aircraft',
  RPA: 'remotely piloted aircraft', HEL: 'helicopter', GLD: 'glider', BLN: 'balloon',
  PJE: 'parachute jumping exercise', AEROBATIC: 'aerobatic', ARSPC: 'airspace',
  AIRSPACE: 'airspace', FLT: 'flight', OPS: 'operations', TFC: 'traffic', TFFC: 'traffic',
  VEH: 'vehicle', PERS: 'personnel', EQPT: 'equipment', LSR: 'laser', FRNG: 'firing',
  ARPT: 'airport', AD: 'aerodrome', APRX: 'approximately', RWY: 'runway', RY: 'runway',
  TWY: 'taxiway', TXWY: 'taxiway', APRON: 'apron', RAMP: 'ramp', TWR: 'tower',
  TDZ: 'touchdown zone', THR: 'threshold', THLD: 'threshold', SWY: 'stopway',
  CWY: 'clearway', OVRN: 'overrun', HLDG: 'holding', INTXN: 'intersection',
  PRKG: 'parking', DTHR: 'displaced threshold', AGL: 'above ground level',
  AMSL: 'above mean sea level', MSL: 'mean sea level', SFC: 'surface', GND: 'ground',
  ELEV: 'elevation', HGT: 'height', LGT: 'light', LGTD: 'lighted', LGTS: 'lights',
  HIRL: 'high intensity runway lights', MIRL: 'medium intensity runway lights',
  LIRL: 'low intensity runway lights', REIL: 'runway end identifier lights',
  PAPI: 'precision approach path indicator', VASI: 'visual approach slope indicator',
  ALS: 'approach lighting system', MALSR: 'medium approach lighting w/ runway alignment',
  RVR: 'runway visual range', PCL: 'pilot controlled lighting',
  OBST: 'obstacle', OBSTN: 'obstruction', CRANE: 'crane', BLDG: 'building',
  POLE: 'pole', ANT: 'antenna', STACK: 'stack', HAZ: 'hazard', UNL: 'unlimited',
  WLDLF: 'wildlife', NAV: 'navigation', NAVAID: 'navigational aid',
  VORTAC: 'VORTAC', DME: 'distance measuring equipment', TACAN: 'TACAN',
  NDB: 'nondirectional beacon', ILS: 'instrument landing system', LOC: 'localizer',
  GP: 'glide path', GS: 'glide slope', LDA: 'localizer directional aid',
  WAAS: 'wide area augmentation system', GPS: 'GPS', GNSS: 'GNSS', RNAV: 'area navigation',
  RNP: 'required navigation performance', ATIS: 'automatic terminal information service',
  AWOS: 'automated weather observing system', ASOS: 'automated surface observing system',
  COM: 'communications', FREQ: 'frequency', FREQS: 'frequencies',
  CTAF: 'common traffic advisory frequency', RMK: 'remark', RMKS: 'remarks',
  APCH: 'approach', APP: 'approach', IAP: 'instrument approach procedure',
  SID: 'standard instrument departure', STAR: 'standard terminal arrival',
  ODP: 'obstacle departure procedure', IFR: 'IFR', VFR: 'VFR',
  MVA: 'minimum vectoring altitude', MEA: 'minimum enroute altitude',
  FAF: 'final approach fix', MAP: 'missed approach point', IAF: 'initial approach fix',
  MOA: 'military operations area', TFR: 'temporary flight restriction',
  ADIZ: 'air defense identification zone', CTR: 'control zone', FIR: 'flight information region',
  ARTCC: 'air route traffic control center', TRACON: 'terminal radar approach control',
  ATC: 'air traffic control', CLNC: 'clearance',
  FL: 'flight level', FT: 'feet', NM: 'nautical miles', SM: 'statute miles',
  KT: 'knots', KTS: 'knots', DEG: 'degrees', MAG: 'magnetic', RDL: 'radial',
  PSN: 'position', RAD: 'radius', NE: 'northeast', NW: 'northwest', SE: 'southeast',
  SW: 'southwest', NNE: 'north-northeast', ENE: 'east-northeast', ESE: 'east-southeast',
  SSE: 'south-southeast', SSW: 'south-southwest', WSW: 'west-southwest',
  WNW: 'west-northwest', NNW: 'north-northwest', BTN: 'between', WI: 'within',
  VCY: 'vicinity', ADJ: 'adjacent', ABV: 'above', BLW: 'below', BYD: 'beyond',
  OVR: 'over', THRU: 'through', DLY: 'daily', H24: '24 hours', HR: 'hour', HRS: 'hours',
  SR: 'sunrise', SS: 'sunset', UTC: 'UTC', LCL: 'local', PERM: 'permanent',
  EST: 'estimated', DURG: 'during', WX: 'weather', TS: 'thunderstorm', VIS: 'visibility',
  WND: 'wind', AUTH: 'authorized', UNAUTH: 'unauthorized', CONT: 'continuous',
  DIST: 'distance', EFF: 'effective', GA: 'general aviation', MIL: 'military',
  CIV: 'civil', NR: 'number', PPR: 'prior permission required', REQ: 'request',
  TKOF: 'takeoff', LDG: 'landing', PROC: 'procedure',
};

// Expand contractions in a NOTAM body for display, protecting coordinates,
// runway identifiers, frequencies, flight levels, ids and date groups.
function expandNotamText(body) {
  if (typeof body !== 'string' || !body.trim()) return '';
  const masks = [];
  const stash = (re) => { body = body.replace(re, (m) => { const t = '\x00' + masks.length + '\x00'; masks.push(m); return t; }); };
  stash(/\d{6}(?:\.\d+)?[NS]\s*\d{7}(?:\.\d+)?[EW]/g);                 // DMS pair
  stash(/\b(?:RWY|RY|TWY|TXWY)\s*\d{1,2}[LRC]?(?:\/\d{1,2}[LRC]?)?/gi); // RWY 09L/27R
  stash(/\b[A-Z]\d{4}\/\d{2}\b/g);                                     // NOTAM id
  stash(/!\s*[A-Z]{3,4}\b/g);                                          // !OAK header tag
  stash(/\b\d{10}(?:-\d{10})?\b/g);                                    // date groups
  stash(/\bFL\d{2,3}\b/g);                                             // flight levels
  stash(/\b\d{3}\.\d{1,3}\b/g);                                        // frequencies
  stash(/-?\d{1,3}\.\d+[NSEW]?/g);                                     // decimal coords
  const keys = Object.keys(NOTAM_CONTRACTIONS).sort((a, b) => b.length - a.length);
  const re = new RegExp('\\b(' + keys.join('|') + ')\\b', 'g');
  body = body.replace(re, (t) => NOTAM_CONTRACTIONS[t] || t);
  body = body.replace(/\x00(\d+)\x00/g, (_, i) => masks[+i]);
  return body.replace(/[ \t]{2,}/g, ' ').trim();
}

function toDmsDisplay(lat, lng) {
  const d = (v, pos, neg, deg) => {
    const hemi = v < 0 ? neg : pos; v = Math.abs(v);
    // Round once, in whole seconds, so 59.99" carries into minutes AND degrees
    // (38.9999 used to print 38°60'00").
    const tot = Math.round(v * 3600);
    const D = Math.floor(tot / 3600), M = Math.floor((tot % 3600) / 60), S = tot % 60;
    return `${String(D).padStart(deg, '0')}°${String(M).padStart(2, '0')}'${String(S).padStart(2, '0')}"${hemi}`;
  };
  return `${d(lat, 'N', 'S', 2)} ${d(lng, 'E', 'W', 3)}`;
}

function fmtNotamDate(iso, withYear) {
  if (!iso) return null;
  if (iso === 'PERM') return 'permanent';
  const t = Date.parse(iso); if (isNaN(t)) return null;
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: withYear ? 'numeric' : undefined, timeZone: 'UTC' });
}

function fmtAlt(a) {
  if (a == null) return null;
  const s = String(a).toUpperCase().replace(/\s+/g, '');
  if (/^(SFC|GND)/.test(s)) return 'surface';
  if (/^UNL/.test(s)) return 'unlimited';
  let m = s.match(/^FL(\d{2,3})/); if (m) return `${(+m[1] * 100).toLocaleString()} ft (FL${m[1]})`;
  m = s.match(/^(\d{2,6})FT/) || s.match(/^(\d{2,6})$/);
  if (m) return `${(+m[1]).toLocaleString()} ft`;
  return null;
}

const NOTAM_SUBJECTS = {
  AIRSPACE: 'Airspace activity', OBSTACLE: 'Obstacle', GPS: 'GPS/GNSS or surveillance issue',
  HAZARD_ACTIVITY: 'Low-altitude hazard activity', TFR: 'Flight restriction', UAS: 'UAS operations',
  AERODROME: 'Aerodrome notice', RUNWAY_TWY: 'Runway/taxiway notice', PROCEDURE: 'Instrument procedure notice',
  NAVAID: 'Navaid notice', COM: 'Communications notice', SERVICE: 'Airport service notice',
  OTHER: 'NOTAM', UNKNOWN: 'NOTAM',
};

function ringRadiusNm(center, ring) {
  if (!center || !Array.isArray(ring) || ring.length < 3) return 0;
  let sum = 0;
  for (const v of ring) sum += haversine(center[0], center[1], v[0], v[1]);
  return (sum / ring.length) / 1.852;
}

// A single readable sentence describing a NOTAM, built from parsed fields.
function notamPlainSummary(notam) {
  if (!notam) return '';
  const body = String(notam.body || '');
  const category = (notam._relevance && notam._relevance.category) || classifyNotamForUAS(notam, null).category;
  let subject = NOTAM_SUBJECTS[category] || 'NOTAM';
  // Enrich AIRSPACE/HAZARD subject with the activity phrase from the body.
  if (category === 'AIRSPACE' || category === 'HAZARD_ACTIVITY' || category === 'OBSTACLE') {
    // Strip "!FAC id ARTCC KEYWORD " then grab the 1-2 word activity phrase.
    const lead = body.replace(/^!\s*[A-Z]{3,4}\s+\S+\s+[A-Z]{3,4}\s+[A-Z]+\s+/, '').match(/^([A-Z][A-Z\/]+(?:\s+[A-Z][A-Z\/]+){0,1})/);
    if (lead) { const e = expandNotamText(lead[1]); if (e && e.length <= 42) subject = e.charAt(0).toUpperCase() + e.slice(1); }
  }
  // geometry
  let geo = '';
  if (notam.lat != null && notam.lng != null && !isNaN(notam.lat) && !isNaN(notam.lng)) {
    const dms = toDmsDisplay(notam.lat, notam.lng);
    const r = ringRadiusNm([notam.lat, notam.lng], notam.polygons && notam.polygons[0]);
    const rel = body.match(/\(([\d.]+)\s*NM\s+([NSEW]{1,3})\s+(?:OF\s+)?([A-Z0-9]{3,4})\)/i);
    const relTxt = rel ? ` (${rel[1]} NM ${rel[2].toUpperCase()} of ${rel[3].toUpperCase()})` : '';
    if (r > 0.02) { const rr = r < 1 ? Math.round(r * 100) / 100 : Math.round(r * 10) / 10; geo = `within ${rr} NM of ${dms}${relTxt}`; }
    else if (notam.polygons && notam.polygons.length) geo = `over an area near ${dms}${relTxt}`;
    else geo = `near ${dms}${relTxt}`;
  }
  // altitude
  const lo = fmtAlt(notam.lowerAlt), hi = fmtAlt(notam.upperAlt);
  let alt = '';
  if (lo && hi) alt = lo === hi ? `at ${hi}` : `${lo} to ${hi}`;
  else if (hi) alt = `below ${hi}`;
  else if (lo) alt = `above ${lo}`;
  // schedule (time-of-day)
  let sched = '';
  const sm = body.match(/\bDLY\s+(\d{4})-(\d{4})\b/) || body.match(/\b(\d{4})-(\d{4})\b(?!\d)/);
  if (sm) sched = `${/\bDLY\b/.test(body) ? 'daily ' : ''}${sm[1]}-${sm[2]}Z`;
  // effective window
  const sY = (notam.effectiveStart || '').slice(0, 4), eY = (notam.effectiveEnd || '').slice(0, 4);
  const sameYr = sY && eY && sY === eY;
  const s = fmtNotamDate(notam.effectiveStart, !sameYr || !notam.effectiveEnd);
  const e = notam.effectiveEnd ? fmtNotamDate(notam.effectiveEnd, true) : null;
  let eff = '';
  if (s && e) eff = `${s} – ${e}`;
  else if (s) eff = `from ${s}`;

  const head = [subject, geo].filter(Boolean).join(' ');
  const tail = [alt, sched].filter(Boolean).join(', ');
  let out = head + (tail ? ', ' + tail : '');
  if (eff) out += ` (${eff})`;
  return (out || 'NOTAM').replace(/\s+,/g, ',').trim().replace(/\.*$/, '') + '.';
}

// --- UAS relevance classifier (safety-reviewed: errs toward KEEP) ---
const NOTAM_ALT_FLOOR_THRESH_FT = 1500;
// Category relevance for a SFC-400ft drone. 'launch' = only if at the launch area.
const NOTAM_CATEGORY_RELEVANT = {
  AIRSPACE: true, TFR: true, UAS: true, OBSTACLE: true, GPS: true, HAZARD_ACTIVITY: true,
  AERODROME: 'launch', RUNWAY_TWY: 'launch',
  PROCEDURE: false, NAVAID: false, COM: false, SERVICE: false,
  OTHER: true, UNKNOWN: true,
};

function _notamFloorFt(v) {
  if (v == null) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = String(v).toUpperCase().replace(/\s+/g, '');
  if (!s) return null;
  if (/^(SFC|GND)/.test(s)) return 0;
  if (/^UNL/.test(s)) return null;
  const fl = s.match(/^FL(\d{2,3})/); if (fl) return parseInt(fl[1], 10) * 100;
  const ft = s.match(/^(\d{1,5})FT/) || s.match(/^(\d{1,5})$/); if (ft) return parseInt(ft[1], 10);
  return null;
}

// Categorize a NOTAM. Body-signal detection runs FIRST and is authoritative so a
// mis-keyworded surface hazard can never be filed into a "not relevant" bucket.
function notamCategory(notam) {
  const body = String((notam && (notam.body || notam.icaoMessage)) || '').toUpperCase();
  const kw = String((notam && notam.type) || '').toUpperCase();
  if (/\bTFR\b|TEMPORARY FLIGHT RESTRICT|SECURITY INSTRUCTION|STADIUM|PROHIBITED AREA|NO\s*S?UAS|NO\s*DRONE|UAS\s*PROHIBIT/.test(body)) return 'TFR';
  if (/\bUAS\b|UNMANNED|\bDRONE\b|\bSUAS\b/.test(body)) return 'UAS';
  if (/\bGPS\b|\bGNSS\b|\bRAIM\b|WAAS|JAMMING|INTERFERENCE|ADS-?B|MODE\s?C|TRANSPONDER|TIS-?B|FIS-?B/.test(body)) return 'GPS';
  if (/PARACHUTE|\bPJE\b|\bJUMP|A[EC]ROBATIC|\bLASER\b|AIR\s?SHOW|\bGLIDER\b|BALLOON|FIREWORK|PYROTECHNIC|HANG\s?GLID/.test(body)) return 'HAZARD_ACTIVITY';
  if (/\bCRANE\b|\bOBST\b|OBSTRUCT|ANTENNA|WIND\s?TURBINE|\bTOWER\b(?!\s+CLSD)/.test(body)) return 'OBSTACLE';
  if (/AIRSPACE/.test(kw)) return 'AIRSPACE';
  if (/OBST/.test(kw)) return 'OBSTACLE';
  if (/\bUAS\b|UNMANNED|^U$/.test(kw)) return 'UAS';
  if (/GPS|GNSS/.test(kw)) return 'GPS';
  if (/TFR|SECURITY|VIP/.test(kw)) return 'TFR';
  if (/IAP|SID|STAR|ODP|PROCEDURE|RNAV|AIRWAY|ROUTE/.test(kw)) return 'PROCEDURE';
  if (/ILS|VOR|DME|TACAN|NDB|NAVAID|\bNAV\b|LOC/.test(kw)) return 'NAVAID';
  if (/COM|FREQ|RADIO/.test(kw)) return 'COM';
  if (/RWY|RUNWAY|TWY|TAXIWAY/.test(kw)) return 'RUNWAY_TWY';
  if (/AERODROME|APRON|RAMP|\bAD\b/.test(kw)) return 'AERODROME';
  if (/SVC|SERVICE|FUEL|RVR/.test(kw)) return 'SERVICE';
  return 'UNKNOWN';
}

// Decide whether a NOTAM is relevant to a SFC-400ft UAS operating in the AOI.
// aoi = { center:{lat,lng}, radiusNm, polygon:[[lat,lng]...], searchRadiusNm } or null.
function classifyNotamForUAS(notam, aoi) {
  try {
    const category = notamCategory(notam);
    let kwRel = NOTAM_CATEGORY_RELEVANT[category];
    if (kwRel === undefined) kwRel = true;
    const reasons = [];

    // Distance — only from real coordinates; missing geometry => keep.
    let distanceNm = null, tooFar = false;
    if (notam && notam.lat != null && notam.lng != null && !isNaN(notam.lat) && !isNaN(notam.lng) && aoi && aoi.center) {
      const notamRadNm = (notam.polygons && notam.polygons[0]) ? ringRadiusNm([notam.lat, notam.lng], notam.polygons[0]) : 0;
      let overlap = false;
      if (notam.polygons && notam.polygons.length && aoi.polygon && aoi.polygon.length >= 3) {
        overlap = notam.polygons.some(r => r && r.length >= 3 && polygonsIntersect(r, aoi.polygon));
      }
      if (overlap) distanceNm = 0;
      else {
        const cd = haversine(aoi.center.lat, aoi.center.lng, notam.lat, notam.lng) / 1.852;
        distanceNm = Math.max(0, cd - (aoi.radiusNm || 0) - notamRadNm);
      }
      const buffer = Math.max(aoi.radiusNm || 0, aoi.searchRadiusNm || 0) + notamRadNm + 5;
      if (distanceNm > buffer) { tooFar = true; reasons.push(`${Math.round(distanceNm)} NM from your area`); }
    }

    // Altitude — only ever hides enroute PROCEDURE/NAVAID with a high floor.
    let tooHigh = false;
    if (category === 'PROCEDURE' || category === 'NAVAID') {
      const floor = _notamFloorFt(notam.lowerAlt);
      if (floor != null && floor > NOTAM_ALT_FLOOR_THRESH_FT) tooHigh = true;
    }

    // Conditional categories: keep only if at the launch area (unknown distance => keep).
    if (kwRel === 'launch') {
      const atLaunch = (distanceNm === null) ? true : distanceNm <= Math.max((aoi && aoi.radiusNm) || 0, 1);
      kwRel = atLaunch;
      if (!atLaunch) reasons.push('runway/aerodrome notice away from your area');
    }
    if (kwRel === false) reasons.push(NOTAM_SUBJECTS[category] + ' — not relevant to low-altitude UAS');

    return { relevant: !!kwRel && !tooFar && !tooHigh, category, distanceNm, tooFar, tooHigh, reasons };
  } catch (_) {
    return { relevant: true, category: 'UNKNOWN', distanceNm: null, tooFar: false, tooHigh: false, reasons: [] };
  }
}

// ============================================================
// KML EXPORT BUILDERS (pure — assembled by doExport in sar-preflight.js)
// Coordinate format matches getKMLCoords: "lng,lat,alt".
// ============================================================

function kmlEscape(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// Popup descriptions carry arbitrary HTML — wrap in CDATA, escaping any "]]>".
function kmlCdata(html) {
  return '<![CDATA[' + String(html == null ? '' : html).replace(/\]\]>/g, ']]]]><![CDATA[>') + ']]>';
}

// Flatten HTML (popup markup) to readable plain text — block/break tags become
// newlines, list items get a bullet, remaining tags are stripped and entities
// decoded. Used so KML descriptions read as plain text (e.g. in CalTopo notes)
// instead of raw markup.
function htmlToPlainText(html) {
  if (html == null) return '';
  let s = String(html);
  s = s.replace(/<\s*br\s*\/?>/gi, '\n');
  s = s.replace(/<\s*li[^>]*>/gi, '• ');
  s = s.replace(/<\s*(p|div|tr|h[1-6]|table|section)[^>]*>/gi, '\n');   // opening block tags
  s = s.replace(/<\/\s*(p|div|tr|li|h[1-6]|ul|ol|table|section)\s*>/gi, '\n'); // closing block tags
  s = s.replace(/<[^>]+>/g, '');                       // strip remaining tags
  s = s.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<')
       .replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'");
  s = s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
  return s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function _kmlCoord(lng, lat, alt) {
  return `${(+lng).toFixed(6)},${(+lat).toFixed(6)},${alt || 0}`;
}

// Ring of [lat,lng] pairs -> "lng,lat,0 ..." (auto-closed).
function kmlRingFromLatLng(ring) {
  const pts = (ring || []).filter(p => p && _isCoordNum(p[0]) && _isCoordNum(p[1])).map(p => _kmlCoord(p[1], p[0]));
  if (pts.length && pts[0] !== pts[pts.length - 1]) pts.push(pts[0]);
  return pts.join(' ');
}

// Ring of GeoJSON [lng,lat] pairs -> "lng,lat,0 ..." (auto-closed).
function kmlRingFromGeoJson(ring) {
  const pts = (ring || []).filter(p => p && _isCoordNum(p[0]) && _isCoordNum(p[1])).map(p => _kmlCoord(p[0], p[1]));
  if (pts.length && pts[0] !== pts[pts.length - 1]) pts.push(pts[0]);
  return pts.join(' ');
}

function _kmlHead(name, styleUrl, description, timestamp) {
  return `<Placemark><name>${kmlEscape(name)}</name>` +
    (styleUrl ? `<styleUrl>#${styleUrl}</styleUrl>` : '') +
    (timestamp ? `<TimeStamp><when>${kmlEscape(timestamp)}</when></TimeStamp>` : '') +
    (description ? `<description>${kmlCdata(description)}</description>` : '');
}

// rings: array of coordinate STRINGS (build with kmlRingFrom*). rings[0]=outer, rest=holes.
function kmlPolygonPlacemark(o) {
  const r = (o.rings || []).filter(Boolean);
  if (!r.length) return '';
  const outer = `<outerBoundaryIs><LinearRing><coordinates>${r[0]}</coordinates></LinearRing></outerBoundaryIs>`;
  const inner = r.slice(1).map(h => `<innerBoundaryIs><LinearRing><coordinates>${h}</coordinates></LinearRing></innerBoundaryIs>`).join('');
  return _kmlHead(o.name, o.styleUrl, o.description, o.timestamp) + `<Polygon>${outer}${inner}</Polygon></Placemark>`;
}

function kmlPointPlacemark(o) {
  if (!_isCoordNum(o.lat) || !_isCoordNum(o.lng)) return '';
  return _kmlHead(o.name, o.styleUrl, o.description, o.timestamp) +
    `<Point><coordinates>${_kmlCoord(o.lng, o.lat)}</coordinates></Point></Placemark>`;
}

// coords: array of [lat,lng] pairs.
function kmlLinePlacemark(o) {
  const pts = (o.coords || []).filter(p => p && _isCoordNum(p[0]) && _isCoordNum(p[1])).map(p => _kmlCoord(p[1], p[0]));
  if (pts.length < 2) return '';
  return _kmlHead(o.name, o.styleUrl, o.description, o.timestamp) +
    `<LineString><tessellate>1</tessellate><coordinates>${pts.join(' ')}</coordinates></LineString></Placemark>`;
}

function kmlFolder(name, inner, opts) {
  opts = opts || {};
  if (!inner) return '';
  return `<Folder><name>${kmlEscape(name)}</name>` +
    (opts.description ? `<description>${kmlCdata(opts.description)}</description>` : '') +
    inner + `</Folder>`;
}

function kmlDocument(name, styles, folders, description) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document>` +
    `<name>${kmlEscape(name)}</name>` +
    (description ? `<description>${kmlCdata(description)}</description>` : '') +
    (styles || '') + (folders || '') + `</Document></kml>`;
}

// Shared <Style> blocks. Colors are KML AABBGGRR (app palette). Every style covers
// icon + line + poly so any geometry type renders sensibly under it. `icon` is a
// Google KML shape href applied to point features (plane for airports, circle-H
// for heliports, etc.) — rendered by Google Earth; CalTopo maps it to a marker.
const KML_ICON_BASE = 'https://maps.google.com/mapfiles/kml/shapes/';
const KML_STYLE_DEFS = {
  opsArea:   { color: 'fffd8b3d', fill: '20fd8b3d', width: 2 }, // blue
  restrict:  { color: 'ff4444ef', fill: '404444ef', width: 2, icon: 'caution.png' }, // red — TFR/NOTAM/prohibited/NS/alert
  sua:       { color: 'ff0b9ef5', fill: '300b9ef5', width: 2 }, // amber — special use
  airspace:  { color: 'fffd8b3d', fill: '1afd8b3d', width: 2 }, // blue — class airspace/LAANC
  fire:      { color: 'ff4444ef', fill: '304444ef', width: 2, icon: 'firedept.png' }, // red — fire perimeter
  protected: { color: 'ff5ec522', fill: '205ec522', width: 2 }, // green — wilderness/parks
  wire:      { color: 'ff0b9ef5', width: 3 },                   // amber — wires/cables
  obstacle:  { color: 'ff0b9ef5', width: 2, icon: 'caution.png' },   // amber — obstacles
  airport:   { color: 'fffd8b3d', width: 2, icon: 'airports.png' },  // blue — airports (plane)
  heliport:  { color: 'fffa8ba7', width: 2, icon: 'heliport.png' },  // purple — heliports (circle-H)
  tower:     { color: 'ff0b9ef5', width: 2, icon: 'electronics.png' }, // amber — towers
  dam:       { color: 'ffd4b606', width: 2, icon: 'water.png' },     // cyan — dams
  aircraft:  { color: 'ffd4b606', width: 2, icon: 'airports.png' },  // cyan — ADS-B (plane)
  observer:  { color: 'ff5ec522', width: 2, icon: 'placemark_circle.png' }, // green — viewshed observer
  viewshed:  { color: 'ff5ec522', fill: '305ec522', width: 2 }, // green — viewshed visibility polygon (matches observer)
  viewshedBvlos: { color: 'ff1673f9', fill: '301673f9', width: 2 }, // orange (#f97316) — BVLOS viewshed visibility polygon
  trail:     { color: 'ffb672f4', width: 2 },                   // pink — OSM named trails
  responseRoad:   { color: 'ffeed322', width: 4, icon: 'placemark_circle.png' }, // cyan — response route on road (+ road-end point)
  responseForest: { color: 'ff0b9ef5', width: 4 },              // amber — response route on forest / unpaved road
  responseHike:   { color: 'fff979e8', width: 3 },              // magenta — hike-in leg
  generic:   { color: 'ffffffff', fill: '20ffffff', width: 2 }, // white — fallback
  sunArrow:  { color: 'ff00ccff', width: 3 },                   // gold — sun
  windArrow: { color: 'ffd4b606', width: 3 },                   // cyan — wind
  // Extra layers from offline OSM data packs
  pole:          { color: 'ff47e0fd', width: 2, icon: 'placemark_circle.png' }, // yellow (#fde047) — utility poles
  substation:    { color: 'ff3c92fb', width: 2, icon: 'electronics.png' },      // orange (#fb923c) — substations & power plants
  aviationSport: { color: 'fff8bd38', width: 2, icon: 'airports.png' },         // sky (#38bdf8) — airstrips / paragliding / RC
  station:       { color: 'ff7171f8', width: 2, icon: 'firedept.png' },         // coral (#f87171) — fire / police / SAR stations
  sensitive:     { color: 'fffc84c0', fill: '30fc84c0', width: 2, icon: 'caution.png' }, // purple (#c084fc) — Part 107 sensitive sites
  barrier:       { color: 'ff15ccfa', width: 2, icon: 'caution.png' },          // yellow (#facc15) — road gates / fords / passes
  staging:       { color: 'ff80de4a', width: 2, icon: 'campground.png' },       // green (#4ade80) — trailheads / camps / parking
  railway:       { color: 'ffb8a394', width: 2 },                               // slate (#94a3b8) — railways
  landmark:      { color: 'ffbfd42d', width: 2, icon: 'mountains.png' },        // teal (#2dd4bf) — peaks & landmarks
};

function kmlStyles() {
  let out = '';
  for (const id in KML_STYLE_DEFS) {
    const d = KML_STYLE_DEFS[id];
    out += `<Style id="${id}">` +
      `<IconStyle><color>${d.color}</color><scale>1.1</scale>` +
      (d.icon ? `<Icon><href>${KML_ICON_BASE}${d.icon}</href></Icon>` : '') +
      `</IconStyle>` +
      `<LabelStyle><scale>0.8</scale></LabelStyle>` +
      `<LineStyle><color>${d.color}</color><width>${d.width || 2}</width></LineStyle>` +
      (d.fill ? `<PolyStyle><color>${d.fill}</color></PolyStyle>` : `<PolyStyle><fill>0</fill></PolyStyle>`) +
      `</Style>`;
  }
  return out;
}

// A standalone KML document with a single GroundOverlay — the reliable way to put
// a georeferenced raster into CalTopo (and Google Earth). `href` is the image path
// inside the KMZ; `bounds` is {west,south,east,north} in EPSG:4326.
function groundOverlayKml(name, bounds, href, opts) {
  opts = opts || {};
  const b = bounds;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document>` +
    `<name>${kmlEscape(name)}</name>` +
    `<GroundOverlay><name>${kmlEscape(name)}</name>` +
    (opts.description ? `<description>${kmlCdata(opts.description)}</description>` : '') +
    `<Icon><href>${kmlEscape(href)}</href></Icon>` +
    `<LatLonBox><north>${b.north}</north><south>${b.south}</south><east>${b.east}</east><west>${b.west}</west><rotation>0</rotation></LatLonBox>` +
    `</GroundOverlay></Document></kml>`;
}

// ============================================================
// SUN / WIND HOURLY ARROWS (pure)
// ============================================================

// Equirectangular offset — adequate at the few-km arrow lengths used here.
function destPoint(lat, lng, bearingDeg, distM) {
  const br = bearingDeg * Math.PI / 180;
  const dLat = (distM * Math.cos(br)) / 111320;
  const dLng = (distM * Math.sin(br)) / (111320 * Math.cos(lat * Math.PI / 180));
  return [lat + dLat, lng + dLng];
}

// A plain bearing line from the centre out along `bearingDeg` (no arrowhead —
// KML has no native one, and CalTopo lets the user set a line-arrow pattern
// after import if desired).
function bearingLineGeometry(centerLat, centerLng, bearingDeg, lengthM) {
  const tip = destPoint(centerLat, centerLng, bearingDeg, lengthM);
  return `<LineString><tessellate>1</tessellate><coordinates>${_kmlCoord(centerLng, centerLat)} ${_kmlCoord(tip[1], tip[0])}</coordinates></LineString>`;
}

function _bearingPlacemark(name, centerLat, centerLng, bearingDeg, lengthM, styleUrl, description, timestamp) {
  return _kmlHead(name, styleUrl, description, timestamp) +
    bearingLineGeometry(centerLat, centerLng, bearingDeg, lengthM) + `</Placemark>`;
}

// Hour label for an arrow. Hourly times are ISO UTC instants: label them in
// the mission zone (opts.timeZone, with its abbreviation) when given, else as
// UTC with a 'Z' — a bare "17:00" read as local time is 7 h off in PDT.
function _arrowHourLabel(t, timeZone) {
  const d = new Date(t);
  if (isNaN(d.getTime())) return String(t).slice(11, 16);
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' }).format(d);
    } catch (_) { /* unknown zone: fall through to UTC */ }
  }
  return d.toISOString().slice(11, 16) + 'Z';
}
// Sun arrows for each timestamp where the sun is above the horizon. Arrow points
// TOWARD the sun (azimuth). `opts.calcSunPosition` overridable for tests.
function sunArrowsKml(lat, lng, times, centerLat, centerLng, opts) {
  opts = opts || {};
  const lengthM = opts.lengthM || 1500;
  const calc = opts.calcSunPosition || (typeof calcSunPosition === 'function' ? calcSunPosition : null);
  if (!calc || !Array.isArray(times)) return '';
  let inner = '';
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const d = new Date(t);
    if (isNaN(d.getTime())) continue;
    const sp = calc(lat, lng, d);
    if (!sp || !(sp.elevation > 0)) continue; // sun down — skip
    const az = Math.round(sp.azimuth), el = Math.round(sp.elevation);
    const hhmm = _arrowHourLabel(t, opts.timeZone);
    const name = `Sun ${hhmm} — AZ ${az}° EL ${el}°`;
    const desc = `Sun position at ${t}\nAzimuth: ${az}° (true) — line points toward the sun\nElevation: ${el}° above horizon`;
    inner += _bearingPlacemark(name, centerLat, centerLng, sp.azimuth, lengthM, 'sunArrow', desc, t);
  }
  return inner;
}

// Wind arrows for each timestamp. Arrow points DOWNWIND (where the wind blows
// toward = drift direction); label reports the meteorological "FROM" bearing.
function windArrowsKml(times, dir, speed, gust, centerLat, centerLng, opts) {
  opts = opts || {};
  if (!Array.isArray(times)) return '';
  const lengthM = opts.lengthM || 1500;
  const speedMax = opts.speedMax || 30; // mph reference for length scaling
  let inner = '';
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const from = dir && isFinite(dir[i]) ? dir[i] : null;
    if (from == null) continue;
    const spd = speed && isFinite(speed[i]) ? speed[i] : null;
    const g = gust && isFinite(gust[i]) ? gust[i] : null;
    const toward = (from + 180) % 360;
    const frac = spd != null ? Math.min(spd, speedMax) / speedMax : 0.5;
    const len = lengthM * (0.4 + 0.6 * frac);
    const hhmm = _arrowHourLabel(t, opts.timeZone);
    const name = `Wind ${hhmm} — FROM ${Math.round(from)}°` + (spd != null ? ` ${Math.round(spd)} mph` : '');
    const desc = `Wind at ${t}\nFROM ${Math.round(from)}° (true)\nSpeed: ${spd != null ? Math.round(spd) + ' mph' : '--'}` +
      (g != null ? `\nGust: ${Math.round(g)} mph` : '') + `\nLine points downwind (direction of drift).`;
    inner += _bearingPlacemark(name, centerLat, centerLng, toward, len, 'windArrow', desc, t);
  }
  return inner;
}

// ============================================================
// GEOJSON EXPORT (CalTopo native format) — pure builders
// ============================================================
// CalTopo imports GeoJSON with its folder hierarchy intact (unlike KML, which it
// flattens by geometry type). A folder is a Feature with geometry:null and
// class:"Folder"; every object references its folder via properties.folderId.
// Styling is the simplestyle spec (stroke/fill/marker-symbol), derived here from
// the same KML_STYLE_DEFS so colors live in one place.

// KML AABBGGRR hex -> { hex:'#rrggbb', opacity:0..1 }. (e.g. '20fd8b3d' -> #3d8bfd, 0.1254902)
function kmlColorToRgba(aabbggrr) {
  const s = String(aabbggrr == null ? '' : aabbggrr).replace(/[^0-9a-fA-F]/g, '').padStart(8, 'f').slice(-8);
  const a = parseInt(s.slice(0, 2), 16);
  const b = parseInt(s.slice(2, 4), 16);
  const g = parseInt(s.slice(4, 6), 16);
  const r = parseInt(s.slice(6, 8), 16);
  const h2 = n => (isFinite(n) ? n : 0).toString(16).padStart(2, '0');
  return { hex: '#' + h2(r) + h2(g) + h2(b), opacity: (isFinite(a) ? a : 255) / 255 };
}

// CalTopo simplestyle props for a shared style id. Markers carry stroke (their
// color, per CalTopo's own exports) + marker-symbol; filled styles add fill.
function caltopoStyleProps(styleId) {
  const d = KML_STYLE_DEFS[styleId] || KML_STYLE_DEFS.generic;
  const line = kmlColorToRgba(d.color);
  const props = { stroke: line.hex, 'stroke-width': d.width || 2, 'stroke-opacity': line.opacity };
  if (d.fill) { const f = kmlColorToRgba(d.fill); props.fill = f.hex; props['fill-opacity'] = f.opacity; }
  if (d.icon) props['marker-symbol'] = KML_ICON_BASE + d.icon;
  return props;
}

function geojsonFolderFeature(id, title) {
  return { type: 'Feature', id, geometry: null,
    properties: { title, class: 'Folder', visible: true, labelVisible: true } };
}

// o: { name, description, lat, lng, styleId }
function geojsonMarkerFeature(id, folderId, o) {
  if (!_isCoordNum(o.lat) || !_isCoordNum(o.lng)) return null;
  const props = Object.assign({ title: o.name, class: 'Marker' }, caltopoStyleProps(o.styleId));
  if (o.description) props.description = o.description;
  if (folderId) props.folderId = folderId;
  return { type: 'Feature', id, geometry: { type: 'Point', coordinates: [+o.lng, +o.lat, 0, 0] }, properties: props };
}

// o: { name, description, geometry, styleId } — geometry is a GeoJSON LineString/Polygon.
function geojsonShapeFeature(id, folderId, o) {
  if (!o.geometry || !o.geometry.coordinates || !o.geometry.coordinates.length) return null;
  const props = Object.assign({ title: o.name, class: 'Shape' }, caltopoStyleProps(o.styleId));
  if (o.description) props.description = o.description;
  if (folderId) props.folderId = folderId;
  return { type: 'Feature', id, geometry: o.geometry, properties: props };
}

// coords: array of [lat,lng] -> GeoJSON LineString ([lng,lat]).
function geojsonLineGeometry(coords) {
  const pts = (coords || []).filter(p => p && _isCoordNum(p[0]) && _isCoordNum(p[1])).map(p => [+p[1], +p[0]]);
  return { type: 'LineString', coordinates: pts };
}

// rings: array of [lat,lng] rings (rings[0] outer) -> GeoJSON Polygon (auto-closed, [lng,lat]).
function geojsonPolygonGeometry(rings) {
  const out = (rings || []).map(ring => {
    const c = (ring || []).filter(p => p && _isCoordNum(p[0]) && _isCoordNum(p[1])).map(p => [+p[1], +p[0]]);
    if (c.length && (c[0][0] !== c[c.length - 1][0] || c[0][1] !== c[c.length - 1][1])) c.push(c[0]);
    return c;
  }).filter(r => r.length >= 4);
  return { type: 'Polygon', coordinates: out };
}

function geojsonFeatureCollection(features) {
  return { type: 'FeatureCollection', features: (features || []).filter(Boolean) };
}

// ============================================================
// SECTION FRESHNESS — pure helpers for the per-section
// "last updated / cached / error" line + UPDATE button state.
// All DOM-free and time-injected (nowMs / tz) so they unit-test
// deterministically. Consumed by renderSectionMeta() in the app.
// ============================================================

// Absolute local time, e.g. "Jun 20, 10:45 AM". Returns an em-dash for
// missing/invalid input. `tz` is an IANA zone (e.g. "America/Los_Angeles").
function formatStamp(ms, nowMs, tz) {
  if (ms == null || isNaN(ms)) return '—';
  const opts = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
  if (tz) opts.timeZone = tz;
  try {
    return new Date(ms).toLocaleString('en-US', opts);
  } catch (e) {
    // Bad/unknown tz — fall back to the host zone rather than throwing.
    delete opts.timeZone;
    return new Date(ms).toLocaleString('en-US', opts);
  }
}

// Relative age bucket ("<1m" / "5m" / "2h" / "3d"). Mirrors offline.js
// formatAge but takes explicit (ms, nowMs) so it stays pure. Empty string
// for missing/future timestamps.
function relAge(ms, nowMs) {
  if (ms == null) return '';
  const d = (nowMs == null ? 0 : nowMs) - ms;
  if (!isFinite(d) || d < 0) return '';
  if (d < 60000) return '<1m';
  if (d < 3600000) return Math.round(d / 60000) + 'm';
  if (d < 86400000) return Math.round(d / 3600000) + 'h';
  return Math.round(d / 86400000) + 'd';
}

// Build the freshness line for one section.
// meta: { status:'never'|'live'|'cached'|'error', updatedAt, cachedAt, error, errorAt, loading }
// Returns { state, tone, text, ageText, title, canUpdate }.
// Precedence: loading -> error -> cached -> live -> never.
function buildSectionMetaLine(meta, nowMs, tz) {
  meta = meta || {};
  if (meta.loading) {
    return { state: 'loading', tone: 'muted', text: 'Updating…', ageText: '', title: '', canUpdate: false };
  }
  const status = meta.status || 'never';
  const upd = meta.updatedAt, cab = meta.cachedAt;
  if (status === 'error') {
    const at = meta.errorAt != null ? meta.errorAt : (upd != null ? upd : cab);
    const failAge = relAge(at, nowMs);
    const failFrag = failAge ? ' (' + failAge + ' ago)' : '';
    const prior = upd != null ? upd : cab;
    const text = prior != null
      ? '⚠ Update failed' + failFrag + ' — showing ' + formatStamp(prior, nowMs, tz) + ' data'
      : '⚠ Update failed' + failFrag + ' — no data';
    return { state: 'error', tone: 'error', text, ageText: '', title: meta.error || '', canUpdate: true };
  }
  if (status === 'cached' && cab != null) {
    const age = relAge(cab, nowMs);
    const ageText = age ? '(' + age + ' ago)' : '';
    // cachedLabel names what the date is when it is not a cache copy, e.g.
    // "OSM data from" for an Overpass answer built on old map data.
    const text = (meta.cachedLabel || 'Cached') + ' ' + formatStamp(cab, nowMs, tz) + (ageText ? ' ' + ageText : '');
    return { state: 'cached', tone: 'cached', text, ageText, title: meta.error || '', canUpdate: true };
  }
  if (status === 'cached') {
    // Served from a cache that carried no timestamp (X-SAR-SW-Cache: unknown):
    // still cached, never "Not loaded" and never a fresh "Updated".
    return { state: 'cached', tone: 'cached', text: 'Cached (age unknown)', ageText: '', title: meta.error || '', canUpdate: true };
  }
  if (upd != null && status === 'partial') {
    // A rollup with a sub-source that has not reported is not a complete
    // live check: amber, never the green "Updated".
    const age = relAge(upd, nowMs);
    const ageText = age ? '(' + age + ' ago)' : '';
    const text = 'Incomplete — updated ' + formatStamp(upd, nowMs, tz) + (ageText ? ' ' + ageText : '') + '; some sources not loaded';
    return { state: 'partial', tone: 'cached', text, ageText,
      title: meta.missing && meta.missing.length ? 'Not loaded: ' + meta.missing.join(', ') : '', canUpdate: true };
  }
  if (upd != null) {
    const age = relAge(upd, nowMs);
    const ageText = age ? '(' + age + ' ago)' : '';
    const text = 'Updated ' + formatStamp(upd, nowMs, tz) + (ageText ? ' ' + ageText : '');
    return { state: 'live', tone: 'live', text, ageText, title: '', canUpdate: true };
  }
  return { state: 'never', tone: 'muted', text: 'Not loaded', ageText: '', title: '', canUpdate: false };
}

// Roll up several sub-source metas (e.g. Obstacles = wire+DOF+protected,
// Airspace = FAA+airports) into one meta-shaped object that
// buildSectionMetaLine can consume. Worst-of tone (error > cached > live),
// oldest timestamp so the header reflects its stalest piece. Adds `.detail`.
function rollupSources(sources, nowMs) {
  const names = Object.keys(sources || {});
  if (!names.length) return { status: 'never' };
  let anyError = false, anyCached = false, allLive = true;
  let oldestUpdated = null, oldestCached = null, latestError = null, errMsg = null;
  let cachedLabel, cachedNote = null;
  const detail = [], missing = [];
  for (const name of names) {
    const s = sources[name] || {};
    const st = s.status || 'never';
    if (st === 'error') {
      anyError = true; allLive = false;
      if (s.errorAt != null && (latestError == null || s.errorAt > latestError)) latestError = s.errorAt;
      errMsg = errMsg || s.error;
      // A failed refresh that kept this piece's earlier data: that data's
      // time is what "showing … data" must name (oldest piece wins).
      if (s.updatedAt != null && (oldestUpdated == null || s.updatedAt < oldestUpdated)) oldestUpdated = s.updatedAt;
      if (s.cachedAt != null && (oldestCached == null || s.cachedAt < oldestCached)) oldestCached = s.cachedAt;
    } else if (st === 'cached') {
      anyCached = true; allLive = false;
      if (s.cachedAt != null && (oldestCached == null || s.cachedAt < oldestCached)) {
        oldestCached = s.cachedAt;
        cachedLabel = s.cachedLabel;   // the header shows the oldest piece, so its label
        cachedNote = s.error || null;
      }
    } else if (st === 'live') {
      if (s.updatedAt != null && (oldestUpdated == null || s.updatedAt < oldestUpdated)) oldestUpdated = s.updatedAt;
    } else {
      allLive = false;
      missing.push(name);
    }
    detail.push(name + ' ' + st);
  }
  let status = 'never';
  if (anyError) status = 'error';
  else if (anyCached) status = 'cached';
  else if (allLive) status = 'live';
  else if (oldestUpdated != null) status = 'partial'; // some live, some never reported
  return {
    status,
    missing,
    updatedAt: oldestUpdated,
    cachedAt: oldestCached,
    cachedLabel: status === 'cached' ? cachedLabel : undefined,
    error: status === 'cached' ? (errMsg || cachedNote) : errMsg,
    errorAt: latestError,
    detail: detail.join(' · '),
  };
}

// Tone -> CSS class for the freshness line.
function metaToneClass(tone) {
  if (tone === 'live') return 'section-meta-live';
  if (tone === 'cached') return 'section-meta-cached';
  if (tone === 'error') return 'section-meta-error';
  return 'section-meta-muted';
}

// ============================================================
// TFR/NOTAM AUTO-CHECK DISPLAY — pure resolvers for the combined
// freshness/failure state of the live FAA restriction check.
// Fail-safe invariants (unit-tested):
//   - CHECKED/green appears ONLY when state === 'ok' (both legs succeeded
//     in THIS pass) — stale survivors or cached data never earn it.
//   - Every error-state detail names 1800wxbrief.com.
//   - A failed check never produces reassuring "no active …" text.
// ============================================================

// One source's freshness fragment for the FAILED detail line.
// label: 'TFR' | 'NOTAM'; m: sectionMeta-shaped { status, updatedAt, cachedAt }.
function _restrictionSourceFrag(label, m, nowMs, tz) {
  m = m || {};
  const prior = m.updatedAt != null ? m.updatedAt : m.cachedAt;
  if (m.status === 'live' && m.updatedAt != null) {
    return label + 's fetched ' + formatStamp(m.updatedAt, nowMs, tz) + ' (' + (relAge(m.updatedAt, nowMs) || '<1m') + ' ago)';
  }
  if (m.status === 'cached' && m.cachedAt != null) {
    return label + 's cached ' + formatStamp(m.cachedAt, nowMs, tz) + ' (' + (relAge(m.cachedAt, nowMs) || '<1m') + ' ago)';
  }
  if (prior != null) {
    return label + ' check FAILED — showing ' + formatStamp(prior, nowMs, tz) + ' data (' + (relAge(prior, nowMs) || '<1m') + ' old), treat as STALE';
  }
  return label + ' check FAILED — no data';
}

// Combined auto-check panel state.
// inp: { proxySet, hasArea, online, state:'idle'|'checking'|'ok'|'error',
//        tfr:   null|{status,updatedAt,cachedAt},   // S.sectionMeta.tfr shape
//        notam: null|{status,updatedAt,cachedAt},
//        tfrCount, notamCount,
//        manualImport: null|{fileName,importedAtMs} }
// -> { badge, badgeCls, colorToken:'muted'|'cyan'|'amber'|'green'|'red', detail, showBtn }
function buildAutoCheckDisplay(inp, nowMs, tz) {
  inp = inp || {};
  if (!inp.proxySet) {
    return {
      badge: 'OFF', badgeCls: 'fetch-status', colorToken: 'muted', showBtn: false,
      detail: 'Automatic FAA check is off. Add a Data proxy URL in Config to auto-fetch live TFRs & NOTAMs per area. Until then, use the manual import below. Always verify against an official briefing (1800wxbrief.com).',
    };
  }
  if (!inp.hasArea) {
    return {
      badge: 'READY', badgeCls: 'fetch-status', colorToken: 'cyan', showBtn: false,
      detail: 'Draw an operational area — TFRs and NOTAMs are then checked automatically for it.',
    };
  }
  if (inp.state === 'checking') {
    return {
      badge: 'CHECKING…', badgeCls: 'fetch-status loading', colorToken: 'amber', showBtn: false,
      detail: 'Fetching live TFRs and NOTAMs for this area…',
    };
  }
  if (inp.state === 'ok') {
    const tUpd = inp.tfr && inp.tfr.updatedAt, nUpd = inp.notam && inp.notam.updatedAt;
    const stamps = [];
    if (tUpd != null) stamps.push('TFRs fetched ' + formatStamp(tUpd, nowMs, tz) + ' (' + (relAge(tUpd, nowMs) || '<1m') + ' ago)');
    if (nUpd != null) stamps.push('NOTAMs fetched ' + formatStamp(nUpd, nowMs, tz) + ' (' + (relAge(nUpd, nowMs) || '<1m') + ' ago)');
    const parts = [];
    if (inp.tfrCount) parts.push(inp.tfrCount + ' TFR' + (inp.tfrCount > 1 ? 's' : ''));
    if (inp.notamCount) parts.push(inp.notamCount + ' NOTAM' + (inp.notamCount > 1 ? 's' : ''));
    const counts = parts.length ? parts.join(' • ') + ' in/near this area.' : 'no active TFRs or NOTAMs in this area.';
    const lead = stamps.length ? stamps.join(' • ') + ' — ' : '';
    return {
      badge: 'CHECKED', badgeCls: 'fetch-status live', colorToken: 'green', showBtn: true,
      detail: lead + counts + ' Advisory — verify against an official briefing before flight.',
    };
  }
  if (inp.state === 'error') {
    const t = inp.tfr || {}, n = inp.notam || {};
    const anyData = (inp.tfrCount || 0) > 0 || (inp.notamCount || 0) > 0 || inp.manualImport != null ||
      t.updatedAt != null || t.cachedAt != null || n.updatedAt != null || n.cachedAt != null;
    let detail;
    if (!anyData) {
      detail = 'TFR/NOTAM data UNAVAILABLE — airspace restrictions cannot be verified. Obtain an official briefing at 1800wxbrief.com (1-800-WX-BRIEF) before flight, or import data manually below.';
    } else if (n.status === 'error' && t.status !== 'error') {
      // The NOTAM leg is the one with no working automatic source: say what to do.
      detail = 'NOTAMs NEED MANUAL UPDATE — the automatic NOTAM check is unavailable. ' + _restrictionSourceFrag('TFR', t, nowMs, tz) +
        ' Open FAA NOTAM Search via the links below, copy the results and paste them into the NOTAMs section, or obtain an official briefing at 1800wxbrief.com.';
    } else {
      detail = _restrictionSourceFrag('TFR', t, nowMs, tz) + ' • ' + _restrictionSourceFrag('NOTAM', n, nowMs, tz) +
        ' Do not treat missing items as "none" — obtain an official briefing at 1800wxbrief.com before flight.';
    }
    if (inp.online === false) detail = 'Offline. ' + detail + ' Re-check when back online.';
    return { badge: 'FAILED', badgeCls: 'fetch-status error', colorToken: 'red', showBtn: true, detail };
  }
  return {
    badge: 'READY', badgeCls: 'fetch-status', colorToken: 'cyan', showBtn: true,
    detail: 'Ready — redraw or re-check to fetch live TFRs and NOTAMs for this area.',
  };
}

// Empty-state line for the TFR/NOTAM card lists — must never read as
// reassuring clearance when the check that would have found items did not
// succeed. inp: { kind:'TFRs'|'NOTAMs', proxySet, hasArea, state,
//                 srcStatus:'never'|'live'|'cached'|'error', atMs }
function buildRestrictionEmptyMsg(inp, nowMs, tz) {
  inp = inp || {};
  const kind = inp.kind || 'TFRs';
  const manualMsg = kind === 'TFRs'
    ? 'No TFR file imported. Download via the links above, then import.'
    : 'No NOTAMs parsed yet.';
  if (!inp.proxySet || !inp.hasArea || inp.state === 'idle' || !inp.state) return manualMsg;
  if (inp.state === 'checking') return 'Checking for ' + kind + '…';
  if (inp.srcStatus === 'live' && inp.atMs != null) {
    return 'Auto-checked ' + formatStamp(inp.atMs, nowMs, tz) + ' (' + (relAge(inp.atMs, nowMs) || '<1m') + ' ago) — no active ' + kind + ' in this area.';
  }
  if (inp.srcStatus === 'cached' && inp.atMs != null) {
    return 'Cached data from ' + formatStamp(inp.atMs, nowMs, tz) + ' shows no ' + kind + ' — re-check before flight.';
  }
  if (kind === 'NOTAMs') {
    return 'NOTAMs NEED MANUAL UPDATE — automatic NOTAM check unavailable; status UNKNOWN, not "none". Open FAA NOTAM Search via the links above, copy the results and paste them below, or obtain an official briefing at 1800wxbrief.com.';
  }
  return 'TFR check FAILED — status UNKNOWN, not "none". Obtain an official briefing at 1800wxbrief.com, or import below.';
}

// ============================================================
// 3D TERRAIN VIEW — pure style + camera helpers (MapLibre)
// The 3D toggle drapes the raster layers the 2D map is showing over real
// terrain. These builders are pure (no DOM/MapLibre) so they are testable
// in Node; sar-preflight.js snapshots the live 2D layer state and feeds it
// to build3dStyle().
// ============================================================
// AWS Open Data terrain tiles (Mapzen/Terrarium encoding — global, free, no key).
const TERRAIN_DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

// Leaflet zoom is defined against 256 px tiles, MapLibre style zoom against
// 512 px — the same view scale is one zoom level apart.
function leafletToMaplibreCamera(lat, lng, zoom) {
  return { center: [lng, lat], zoom: Math.max(0, (zoom || 0) - 1) };
}
function maplibreToLeafletCamera(lng, lat, zoom) {
  return { lat, lng, zoom: (zoom || 0) + 1 };
}

// --- Observer perspective view (first-person free-look) math ---
// Pitch here is MapLibre camera pitch: 0 = straight down, 90 = horizon.
// >90 looks above the horizon (MapLibre >=4.2 allows maxPitch up to 180).
const OBSERVER_PITCH_MIN = 5;
const OBSERVER_PITCH_MAX = 110;
const OBSERVER_MAX_PITCH = 110;   // map maxPitch while in observer mode
const OBSERVER_START_PITCH = 88;  // just below the horizon

// Normalize a bearing to [-180, 180).
function wrapBearing(deg) {
  const d = Number(deg) || 0;
  return ((d + 180) % 360 + 360) % 360 - 180;
}

function clampObserverPitch(pitch) {
  if (!Number.isFinite(pitch)) return OBSERVER_START_PITCH;
  return Math.min(OBSERVER_PITCH_MAX, Math.max(OBSERVER_PITCH_MIN, pitch));
}

// "Drag the world" convention (Street View feel): drag right -> look left,
// drag down -> look up. Sign constants live only here.
function applyLookDrag(pitch, bearing, dxPx, dyPx, degPerPx) {
  const k = degPerPx == null ? 0.25 : degPerPx;
  return {
    pitch: clampObserverPitch(pitch + (dyPx || 0) * k),
    bearing: wrapBearing(bearing - (dxPx || 0) * k),
  };
}

// Wheel/trackpad look: scroll up -> look up, horizontal scroll -> turn.
function wheelLook(pitch, bearing, deltaX, deltaY, degPerDelta) {
  const k = degPerDelta == null ? 0.12 : degPerDelta;
  return {
    pitch: clampObserverPitch(pitch - (deltaY || 0) * k),
    bearing: wrapBearing(bearing + (deltaX || 0) * k),
  };
}

// Camera altitude for an eye standing on (exaggerated) rendered ground.
// groundM comes from queryTerrainElevation (already exaggerated), so only
// the eye offset itself gets scaled by the exaggeration factor.
function observerEyeAltitudeM(groundM, eyeM, exaggeration) {
  const g = Number.isFinite(groundM) ? groundM : 0;
  return g + (eyeM || 0) * (exaggeration || 1);
}

function _raster3dSource(urls, maxzoom) {
  return { type: 'raster', tiles: Array.isArray(urls) ? urls : [urls], tileSize: 256, maxzoom };
}

// Build a complete MapLibre style document from a snapshot of 2D layer state.
// opts: {
//   theme: 'dark'|'light',
//   base: null|'satellite'|'topo'|'sectional',
//   sectionalUrl: FAA sectional XYZ template (used only when base==='sectional'),
//   overlays: { slope, parcels, streets } booleans,
//   rasters: [{ id, url, bounds:{west,south,east,north}, opacity }],  // canopy/viewshed data-URL images
//   exaggeration: vertical terrain exaggeration (default 1),
// }
function build3dStyle(opts) {
  const o = opts || {};
  const theme = o.theme === 'light' ? 'light' : 'dark';
  // Esri Canvas (see initMap — CARTO watermarks keyless tiles). Base and place
  // labels are separate services; native z16, MapLibre overzooms past it.
  const canvasKind = theme === 'light' ? 'Light' : 'Dark';
  const sources = {
    dem: {
      type: 'raster-dem', tiles: [TERRAIN_DEM_URL], encoding: 'terrarium',
      tileSize: 256, maxzoom: 15, attribution: 'Terrain: Mapzen/AWS, USGS 3DEP',
    },
    basemap: _raster3dSource(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${canvasKind}_Gray_Base/MapServer/tile/{z}/{y}/{x}`, 16),
    basemap_ref: _raster3dSource(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${canvasKind}_Gray_Reference/MapServer/tile/{z}/{y}/{x}`, 16),
  };
  const layers = [
    { id: 'bg', type: 'background', paint: { 'background-color': theme === 'light' ? '#dfe8f0' : '#0a0e14' } },
    { id: 'basemap', type: 'raster', source: 'basemap' },
    { id: 'basemap_ref', type: 'raster', source: 'basemap_ref' },
  ];
  // Mutually exclusive base overlay (same trio as the 2D layer control).
  if (o.base === 'satellite') {
    sources.satellite = _raster3dSource('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', 19);
    layers.push({ id: 'satellite', type: 'raster', source: 'satellite' });
  } else if (o.base === 'topo') {
    sources.topo = _raster3dSource(['a', 'b', 'c'].map(s => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`), 17);
    layers.push({ id: 'topo', type: 'raster', source: 'topo' });
  } else if (o.base === 'sectional' && o.sectionalUrl) {
    sources.sectional = _raster3dSource(o.sectionalUrl, 12); // native z12 — MapLibre overzooms past it
    layers.push({ id: 'sectional', type: 'raster', source: 'sectional' });
  }
  const ov = o.overlays || {};
  if (ov.slope) {
    sources.slope = _raster3dSource('https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', 19);
    layers.push({ id: 'slope', type: 'raster', source: 'slope', paint: { 'raster-opacity': 0.6 } });
  }
  if (ov.streets) {
    sources.streets_roads = _raster3dSource('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', 15);
    sources.streets_places = _raster3dSource('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', 15);
    layers.push({ id: 'streets_roads', type: 'raster', source: 'streets_roads' });
    layers.push({ id: 'streets_places', type: 'raster', source: 'streets_places' });
  }
  // Sun/moon terrain shading: a native hillshade layer whose illumination
  // direction tracks the scene light (hillshadeParams), draped over the base
  // imagery. Needs its own raster-dem source — sharing the terrain source
  // with a hillshade layer is unsupported.
  sources.demShade = {
    type: 'raster-dem', tiles: [TERRAIN_DEM_URL], encoding: 'terrarium',
    tileSize: 256, maxzoom: 15,
  };
  layers.push({
    id: 'sunshade', type: 'hillshade', source: 'demShade',
    paint: {
      'hillshade-illumination-direction': o.lightAzimuth == null ? 335 : Math.round(o.lightAzimuth) % 360,
      'hillshade-illumination-anchor': 'map',
      'hillshade-exaggeration': o.lightShade == null ? 0.4 : o.lightShade,
      'hillshade-shadow-color': '#000810',
      'hillshade-highlight-color': '#ffffff',
    },
  });
  // Canopy / viewshed data-URL rasters draped as georeferenced images.
  (o.rasters || []).forEach(r => {
    if (!r || !r.url || !r.bounds) return;
    const b = r.bounds;
    sources['img_' + r.id] = {
      type: 'image', url: r.url,
      coordinates: [[b.west, b.north], [b.east, b.north], [b.east, b.south], [b.west, b.south]],
    };
    layers.push({
      id: 'img_' + r.id, type: 'raster', source: 'img_' + r.id,
      paint: { 'raster-opacity': r.opacity == null ? 0.7 : r.opacity },
    });
  });
  // Live weather radar (current frame only) drapes above imagery, below the
  // analysis rasters and vectors.
  if (o.radarUrl) {
    sources.radar = _raster3dSource(o.radarUrl, o.radarMaxZoom || 7); // RainViewer z7, NWS z9
    layers.push({ id: 'radar', type: 'raster', source: 'radar', paint: { 'raster-opacity': 0.5 } });
  }
  // Vector overlay groups (Phase 2) draw on top of every raster. Less-important
  // groups (higher pri) first, so safety-critical ones (TFRs etc.) paint on top.
  (o.vectors || [])
    .slice()
    .sort((a, b) => (b.pri == null ? 7 : b.pri) - (a.pri == null ? 7 : a.pri))
    .forEach(g => {
      const built = vector3dSourceAndLayers(g);
      if (!built) return;
      sources[built.srcId] = built.source;
      built.layers.forEach(l => layers.push(l));
    });
  return {
    version: 8,
    name: 'sar-3d',
    sources,
    layers,
    terrain: { source: 'dem', exaggeration: o.exaggeration == null ? 1 : o.exaggeration },
  };
}

// --- 3D vector overlays -------------------------------------------------
// Leaflet path options → the flat style props stored on each GeoJSON feature
// for data-driven paint (Leaflet's own defaults where unset).
function leafletStyleTo3d(opts) {
  const o = opts || {};
  const stroke = o.color || '#3388ff';
  return {
    stroke,
    strokeWidth: o.weight == null ? 3 : o.weight,
    strokeOpacity: o.opacity == null ? 1 : o.opacity,
    fill: o.fillColor || stroke,
    fillOpacity: o.fillOpacity == null ? 0.2 : o.fillOpacity,
  };
}

function _isLatLngLike(p) { return !!p && typeof p.lat === 'number' && typeof p.lng === 'number'; }

function _ring3dCoords(ring) {
  const out = ring.map(p => [p.lng, p.lat]);
  if (out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) {
    out.push([out[0][0], out[0][1]]);
  }
  return out;
}

// Normalize Leaflet Polygon.getLatLngs() nesting ({lat,lng} objects — a bare
// ring, a [ring,holes...] polygon, or a multi-polygon) into closed GeoJSON
// MultiPolygon coordinates ([[[ [lng,lat], ... ]]]).
function latlngsToMultiPolygon(latlngs) {
  if (!Array.isArray(latlngs) || !latlngs.length) return [];
  if (_isLatLngLike(latlngs[0])) return [[_ring3dCoords(latlngs)]];
  if (Array.isArray(latlngs[0]) && _isLatLngLike(latlngs[0][0])) return [latlngs.map(_ring3dCoords)];
  return latlngs.map(poly => (Array.isArray(poly) ? poly.map(_ring3dCoords) : [])).filter(p => p.length);
}

// Normalize Polyline.getLatLngs() (flat or nested) into MultiLineString coords.
function latlngsToMultiLine(latlngs) {
  const segs = [];
  const collect = a => {
    if (!Array.isArray(a) || !a.length) return;
    if (_isLatLngLike(a[0])) segs.push(a.map(p => [p.lng, p.lat]));
    else a.forEach(collect);
  };
  collect(latlngs);
  return segs;
}

// Leaflet dashArray ("6,4", px) → MapLibre line-dasharray (multiples of line width).
function dashArrayTo3d(dashArray, strokeWidth) {
  if (!dashArray) return null;
  const w = strokeWidth > 0 ? strokeWidth : 3;
  const parts = String(dashArray).split(/[\s,]+/).map(Number).filter(n => Number.isFinite(n) && n >= 0);
  if (parts.length < 2) return null;
  return parts.map(n => n / w);
}

// Cylinder footprint radius for an extruded obstacle/tower of height hM —
// wide enough to see at VLOS-planning zooms, never absurd for tall towers.
function cylRadiusForHeightM(hM) {
  const h = Number(hM);
  if (!Number.isFinite(h) || h <= 0) return 8;
  return Math.min(40, Math.max(8, h * 0.15));
}

function hexToRgb01(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return [0.24, 0.55, 0.99]; // accent blue fallback
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Pull the vertical (cylinder) records out of harvested vector groups into
// renderable segments for the custom 3D layer: narrow records (obstacle/tower
// heights, aircraft drop lines) become vertical lines; wide records (the
// heading-less aircraft slab) become an X marker at that altitude.
// 'aircraft3d' records become a 'plane' (heading icon) and 'path3d' records
// a 'path' (trail polyline at altitude, per-point color). Heights are metres
// above the terrain surface at the feature.
function collectVerticalSegments(groups) {
  const out = [];
  (groups || []).forEach(g => ((g && g.features) || []).forEach(f => {
    if (!f) return;
    const styleColor = f.style && (f.style.fill || f.style.stroke);
    if (f.kind === 'aircraft3d') {
      if (f.aglM > 0) out.push({ type: 'plane', lat: f.lat, lng: f.lng, atM: f.aglM, trackDeg: f.trackDeg, color: hexToRgb01(styleColor) });
      return;
    }
    if (f.kind === 'path3d') {
      const pts = (f.points || []).map(p => ({ lat: p.lat, lng: p.lng, atM: Math.max(0, p.aglM), color: hexToRgb01(p.color || styleColor) }));
      if (pts.length >= 2) out.push({ type: 'path', points: pts });
      return;
    }
    if (f.kind !== 'cylinder' || !(f.topM > 0)) return;
    const color = hexToRgb01(styleColor);
    if (f.radiusM >= 20) {
      out.push({ type: 'cross', lat: f.lat, lng: f.lng, atM: Math.max(0, f.baseM || 0), armM: f.radiusM, color, thin: !!f.thin });
    } else {
      out.push({ type: 'line', lat: f.lat, lng: f.lng, fromM: Math.max(0, f.baseM || 0), toM: f.topM, color, thin: !!f.thin });
    }
  }));
  return out;
}

// --- Airspace palettes (shared by the 2D airspace layers) ----------------
const AIRSPACE_CLASS_COLORS = { B: '#3d8bfd', C: '#a78bfa', D: '#06b6d4', E: '#888888' };
const SUA_COLORS = { M: '#f59e0b', R: '#ef4444', P: '#991b1b', A: '#f59e0b', W: '#f59e0b' };
const LAANC_COLORS = { 0: '#ef4444', 100: '#f97316', 200: '#f59e0b', 300: '#86efac', 400: '#22c55e' };

function laancCeilingColor(ceil) {
  if (ceil == null || !Number.isFinite(Number(ceil)) || Number(ceil) < 0) return '#888888';
  const c = Number(ceil);
  if (c === 0) return LAANC_COLORS[0];
  if (c <= 100) return LAANC_COLORS[100];
  if (c <= 200) return LAANC_COLORS[200];
  if (c <= 300) return LAANC_COLORS[300];
  return LAANC_COLORS[400];
}

// --- 3D buildings (OSM footprints → terrain-anchored prisms) -------------

// Clamp a geographic bbox to a maximum span in degrees about its center.
// Guards Overpass building fetches against accidentally huge bboxes (a
// zoomed-out map view would otherwise request an entire region and get an
// arbitrary server-capped subset).
function clampBBoxSpan(south, west, north, east, maxSpanDeg) {
  const max = maxSpanDeg || 0.15;
  const cLat = (south + north) / 2, cLng = (west + east) / 2;
  const halfLat = Math.min(Math.abs(north - south) / 2, max / 2);
  const halfLng = Math.min(Math.abs(east - west) / 2, max / 2);
  return { south: cLat - halfLat, west: cLng - halfLng, north: cLat + halfLat, east: cLng + halfLng };
}

// Buildings-in-3D display mode: 'prisms' (extruded) or 'flat' (draped 2D
// footprints only — cheaper). 'auto' (or anything unrecognized) picks flat
// on resource-constrained devices, prisms otherwise — and flat whenever the
// displayed canopy surface already carries structure heights (NAIP-CHM), so
// OSM prisms don't rise through a mesh that already shows the buildings.
// An explicit 'prisms' still wins.
function resolveBuildings3dMode(setting, constrained, structuresInCanopy) {
  if (setting === 'prisms' || setting === 'flat') return setting;
  return (constrained || structuresInCanopy) ? 'flat' : 'prisms';
}

// Building height in meters from OSM tags: explicit height tag (any unit)
// wins, then building:levels × 3 m/story, else a 5 m one-story default.
// Rural OSM rarely tags heights, so the default carries most buildings.
function buildingHeightM(tags) {
  const t = tags || {};
  const h = parseHeightToMeters(t.height);
  if (h !== null) return h;
  const levels = parseFloat(t['building:levels']);
  if (isFinite(levels) && levels >= 1) return levels * 3;
  return 5;
}

// Overpass `way["building"]` response → [{ id, footprint:[[lng,lat]...],
// heightM, name }]. Footprints are open rings (no repeated closing point)
// with degenerate (<3 distinct points) ways dropped. cap bounds the output.
function parseOverpassBuildings(data, cap) {
  const elements = (data && data.elements) || [];
  const nodes = {};
  elements.forEach(el => { if (el.type === 'node') nodes[el.id] = [el.lon, el.lat]; });
  const out = [];
  const max = cap || 4000;
  for (const el of elements) {
    if (out.length >= max) break;
    if (el.type !== 'way' || !el.tags || !el.tags.building) continue;
    let pts = (el.nodes || []).map(nid => nodes[nid]).filter(Boolean);
    if (pts.length >= 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
      pts = pts.slice(0, -1);
    }
    // Drop consecutive duplicates, then require a real polygon.
    const fp = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (fp.length < 3) continue;
    out.push({
      id: el.id,
      footprint: fp,
      heightM: buildingHeightM(el.tags),
      est: parseHeightToMeters(el.tags.height) === null, // true = levels-derived or default
      name: el.tags.name || null,
      type: el.tags.building !== 'yes' ? el.tags.building : null,
    });
  }
  return out;
}

// Minimal ear-clipping triangulation of a simple polygon (open ring of
// [x,y]-likes, no holes — Overpass ways can't carry holes). Returns index
// triples into the ring. Falls back to a triangle fan if clipping stalls
// (self-intersecting footprint) so every building still renders something.
function earClipTriangulate(ring) {
  const n = ring.length;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  // Signed area doubles as winding: ensure CCW index order for the ear test.
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(area >= 0 ? i : n - 1 - i);
  const inTri = (p, a, b, c) =>
    cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const tris = [];
  let guard = n * n; // bounded: a simple polygon clips one ear per O(n) scan
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const a = ring[ia], b = ring[ib], c = ring[ic];
      if (cross(a, b, c) <= 0) continue; // reflex vertex — not an ear
      let contains = false;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        if (inTri(ring[j], a, b, c)) { contains = true; break; }
      }
      if (contains) continue;
      tris.push([ia, ib, ic]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break; // degenerate/self-intersecting — bail to fan
  }
  if (idx.length === 3) {
    tris.push([idx[0], idx[1], idx[2]]);
    return tris;
  }
  // Fallback fan from vertex 0 (imperfect for concave shapes but never fails).
  const fan = [];
  for (let i = 1; i < n - 1; i++) fan.push([0, i, i + 1]);
  return fan;
}

// Footprint + height → prism mesh in geographic terms: triangle vertices as
// { lng, lat, top, normal } where top=true means the vertex sits at roof
// height and normal is the outward unit surface normal in the local ENU
// frame (x=east, y=north, z=up) — the 3D shader lights it by sun/moon
// position. Walls get their edge's outward horizontal normal (winding-aware
// via the shoelace sign), roofs point straight up.
function buildingMeshLocal(footprint, heightM) {
  const n = footprint.length;
  const verts = [];
  if (n < 3 || !(heightM > 0)) return verts;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = footprint[i], b = footprint[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const sign = area >= 0 ? 1 : -1; // CCW in lng/lat: outward = (d_north, -d_east)
  const cosLat = Math.cos((footprint[0][1] || 0) * Math.PI / 180);
  const push = (p, top, normal) => verts.push({ lng: p[0], lat: p[1], top, normal });
  for (let i = 0; i < n; i++) {
    const a = footprint[i], b = footprint[(i + 1) % n];
    const de = (b[0] - a[0]) * cosLat, dn = b[1] - a[1];
    const len = Math.hypot(de, dn) || 1;
    const normal = [sign * dn / len, sign * -de / len, 0];
    push(a, false, normal); push(b, false, normal); push(b, true, normal);
    push(a, false, normal); push(b, true, normal); push(a, true, normal);
  }
  const up = [0, 0, 1];
  earClipTriangulate(footprint).forEach(t => {
    push(footprint[t[0]], true, up);
    push(footprint[t[1]], true, up);
    push(footprint[t[2]], true, up);
  });
  return verts;
}

// ADS-B aircraft → records for the 3D view: a thin full-height "how high is
// it" drop line plus a marker at the aircraft's AGL altitude. With a known
// track the marker is an 'aircraft3d' record (the 2D plane silhouette, nose
// on the track — see aircraftIconMesh); without one it stays the heading-less
// slab that renders as an X. An optional trail (oldest first,
// [{ lat, lng, aglM, color }]) becomes a 'path3d' record drawn at altitude.
// MapLibre renders fill-extrusions relative to the terrain surface when
// terrain is enabled, so base 0 = the ground beneath the aircraft; aglM
// should already carry the terrain exaggeration for a matched vertical scale.
// aircraft: [{ lat, lng, aglM, color, popupHtml, track?, trail? }]
function aircraft3dRecords(aircraft) {
  const out = [];
  (aircraft || []).forEach(ac => {
    if (!ac || !Number.isFinite(ac.lat) || !Number.isFinite(ac.lng)) return;
    const aglM = Number(ac.aglM);
    if (!Number.isFinite(aglM) || aglM <= 0) return;
    const style = { stroke: ac.color || '#06b6d4', fill: ac.color || '#06b6d4' };
    const common = { popupHtml: ac.popupHtml || '', label: 'Aircraft', pri: 2, style };
    const trail = (ac.trail || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Number.isFinite(p.aglM));
    if (trail.length >= 2) out.push(Object.assign({ kind: 'path3d', points: trail }, common));
    // thin: aircraft verticals stay 1px; obstacle/tower lines render as thick quads
    out.push(Object.assign({ kind: 'cylinder', lat: ac.lat, lng: ac.lng, radiusM: 3, baseM: 0, topM: aglM, thin: true }, common));
    const track = ac.track == null ? NaN : Number(ac.track);
    if (Number.isFinite(track)) {
      out.push(Object.assign({ kind: 'aircraft3d', lat: ac.lat, lng: ac.lng, aglM, trackDeg: ((track % 360) + 360) % 360 }, common));
    } else {
      out.push(Object.assign({ kind: 'cylinder', lat: ac.lat, lng: ac.lng, radiusM: 50, baseM: aglM, topM: aglM + 25, thin: true }, common));
    }
  });
  return out;
}

// The 2D ADS-B marker's plane silhouette (the 24-unit SVG path in
// renderAdsbMap, nose arc approximated) as an open ring in a unit frame:
// x = right wing, y = nose, origin mid-fuselage, nose-to-tail length 1.
const AIRCRAFT_ICON_RING = [
  [21, 16], [21, 14], [13, 9], [13, 3.5], [12.56, 2.44], [11.5, 2], [10.44, 2.44], [10, 3.5],
  [10, 9], [2, 14], [2, 16], [10, 13.5], [10, 19], [8, 20.5], [8, 22], [11.5, 21],
  [15, 22], [15, 20.5], [13, 19], [13, 13.5],
].map(p => [(p[0] - 11.5) / 20, (12 - p[1]) / 20]);
const AIRCRAFT_ICON_TRIS = earClipTriangulate(AIRCRAFT_ICON_RING);
// Vertical tail fin (unit frame, z up) so the plane still reads edge-on.
const AIRCRAFT_ICON_FIN = [[0, -0.3, 0], [0, -0.5, 0], [0, -0.5, 0.2]];

// Plane icon for one aircraft rotated to its track (degrees clockwise from
// true north), as local ENU unit offsets (x east, y north, z up; nose-to-tail
// length 1 — the caller scales). Returns triangle vertices (silhouette with
// an up normal, tail fin with a sideways one) and the silhouette outline as
// edge pairs for a contrasting stroke.
function aircraftIconMesh(trackDeg) {
  const t = (Number(trackDeg) || 0) * Math.PI / 180;
  const c = Math.cos(t), s = Math.sin(t);
  const rot = p => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c, p[2] || 0];
  const tris = [];
  AIRCRAFT_ICON_TRIS.forEach(tri => tri.forEach(i => tris.push({ p: rot(AIRCRAFT_ICON_RING[i]), normal: [0, 0, 1] })));
  const finNormal = rot([1, 0, 0]);
  AIRCRAFT_ICON_FIN.forEach(p => tris.push({ p: rot(p), normal: finNormal, fin: true }));
  const edges = [];
  const n = AIRCRAFT_ICON_RING.length;
  for (let i = 0; i < n; i++) edges.push([rot(AIRCRAFT_ICON_RING[i]), rot(AIRCRAFT_ICON_RING[(i + 1) % n])]);
  return { tris, edges };
}

// Per-frame vertex buffers for the 3D aircraft icons at a constant on-screen
// size. planes: [{ x, y, z (mercator, relative to the matrix's anchor), mpu
// (mercator units per metre there), color: [r,g,b], mesh: aircraftIconMesh }];
// matrix: column-major 4×4 (the custom layer's anchor-folded matrix);
// halfW/halfH: half the drawing buffer in pixels. The icon's nose-to-tail
// length is targetPx on screen — measured along whichever axis projects
// largest, so a plane seen edge-on is not blown up — but never under minM
// metres, so a close-up plane keeps a plausible size. Planes behind the
// camera are skipped. Returns { tris: pos3+rgba4+normal3 per vertex,
// lines: pos3+rgb3 per vertex (black outline) } as Float32Arrays.
function aircraftIconVerts(planes, matrix, halfW, halfH, targetPx, minM) {
  const m = matrix;
  const proj = (x, y, z) => {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * halfW, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * halfH, w];
  };
  const tris = [], lines = [];
  (planes || []).forEach(pl => {
    if (!pl || !pl.mesh || !(pl.mpu > 0)) return;
    const a = proj(pl.x, pl.y, pl.z);
    if (!(a[2] > 0)) return;
    const d = 10 * pl.mpu; // probe 10 m along each axis
    let pxPerM = 0;
    [[d, 0, 0], [0, d, 0], [0, 0, d]].forEach(o => {
      const b = proj(pl.x + o[0], pl.y + o[1], pl.z + o[2]);
      if (b[2] > 0) pxPerM = Math.max(pxPerM, Math.hypot(b[0] - a[0], b[1] - a[1]) / 10);
    });
    if (!(pxPerM > 0)) return;
    const k = Math.max(targetPx / pxPerM, minM || 0) * pl.mpu;
    // ENU → mercator offset: mercator y grows southward.
    const pos = p => [pl.x + p[0] * k, pl.y - p[1] * k, pl.z + p[2] * k];
    const col = pl.color || [0.24, 0.55, 0.99];
    pl.mesh.tris.forEach(v => {
      const q = pos(v.p);
      tris.push(q[0], q[1], q[2], col[0], col[1], col[2], 1, v.normal[0], v.normal[1], v.normal[2]);
    });
    pl.mesh.edges.forEach(e => {
      const q0 = pos(e[0]), q1 = pos(e[1]);
      lines.push(q0[0], q0[1], q0[2], 0, 0, 0, q1[0], q1[1], q1[2], 0, 0, 0);
    });
  });
  return { tris: new Float32Array(tris), lines: new Float32Array(lines) };
}

// ADS-B trail ([{ lat, lon, time, ... }], oldest first) thinned for the 3D
// view: a point closer than minGapMs to the next kept (newer) one is dropped,
// then the oldest are trimmed to maxPts. The newest point is always kept so
// the path reaches the aircraft's current position.
function decimateAdsbTrail(trail, minGapMs, maxPts) {
  const pts = (trail || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (pts.length <= 2) return pts;
  const gap = minGapMs > 0 ? minGapMs : 0;
  const kept = [pts[pts.length - 1]];
  for (let i = pts.length - 2; i >= 0; i--) {
    const last = kept[kept.length - 1];
    const timed = Number.isFinite(pts[i].time) && Number.isFinite(last.time);
    if (!timed || last.time - pts[i].time >= gap) kept.push(pts[i]);
  }
  kept.reverse();
  return (maxPts > 1 && kept.length > maxPts) ? kept.slice(kept.length - maxPts) : kept;
}

// One harvested overlay group → a MapLibre geojson source + fill/line/circle
// style layers with data-driven paint. Returns null when the group has no
// flat geometry. 'cylinder' records (vertical extents) are NOT styled here —
// MapLibre's fill-extrusion misplaces GeoJSON extrusions over high terrain
// (elevation sampling bug, maplibre-gl-js#2560 family), so verticals render
// via the custom WebGL layer instead (collectVerticalSegments + _vert3dLayer).
// group: { id, features: [{ kind:'polygon'|'line'|'point'|'cylinder',
//   multiPolygon?|multiLine?|point:[lng,lat]|lat+lng+radiusM+baseM+topM,
//   radius?, dashArray?, style:{stroke,strokeWidth,strokeOpacity,fill,fillOpacity},
//   popupHtml, label, pri }] }
function vector3dSourceAndLayers(group) {
  const g = group || {};
  const feats = [];
  let hasPoly = false, hasLine = false, hasPoint = false, dash = null;
  (g.features || []).forEach(f => {
    if (!f) return;
    let geometry = null;
    if (f.kind === 'polygon' && f.multiPolygon && f.multiPolygon.length) {
      geometry = { type: 'MultiPolygon', coordinates: f.multiPolygon };
      hasPoly = true; hasLine = true;
    } else if (f.kind === 'line' && f.multiLine && f.multiLine.length) {
      geometry = { type: 'MultiLineString', coordinates: f.multiLine };
      hasLine = true;
    } else if (f.kind === 'point' && f.point) {
      geometry = { type: 'Point', coordinates: f.point };
      hasPoint = true;
    }
    if (!geometry) return;
    const s = f.style || {};
    if (!dash && f.dashArray) dash = dashArrayTo3d(f.dashArray, s.strokeWidth);
    feats.push({
      type: 'Feature',
      geometry,
      properties: {
        stroke: s.stroke || '#3388ff',
        strokeWidth: s.strokeWidth == null ? 3 : s.strokeWidth,
        strokeOpacity: s.strokeOpacity == null ? 1 : s.strokeOpacity,
        fill: s.fill || s.stroke || '#3388ff',
        fillOpacity: s.fillOpacity == null ? 0.2 : s.fillOpacity,
        radius: f.radius == null ? 6 : f.radius,
        popupHtml: f.popupHtml || '',
        label: f.label || '',
        pri: f.pri == null ? 7 : f.pri,
        ...(f.featId != null ? { featId: f.featId } : {}),
      },
    });
  });
  if (!feats.length) return null;
  const srcId = 'vec_' + g.id;
  const layers = [];
  if (hasPoly) {
    layers.push({
      id: srcId + '_fill', type: 'fill', source: srcId,
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': ['get', 'fillOpacity'] },
    });
  }
  if (hasLine) {
    const paint = {
      'line-color': ['get', 'stroke'],
      'line-width': ['get', 'strokeWidth'],
      'line-opacity': ['get', 'strokeOpacity'],
    };
    if (dash) paint['line-dasharray'] = dash;
    layers.push({
      id: srcId + '_line', type: 'line', source: srcId,
      filter: ['!=', ['geometry-type'], 'Point'],
      paint,
    });
  }
  if (hasPoint) {
    layers.push({
      id: srcId + '_pt', type: 'circle', source: srcId,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': ['get', 'radius'],
        'circle-color': ['get', 'fill'],
        'circle-opacity': ['get', 'fillOpacity'],
        'circle-stroke-color': ['get', 'stroke'],
        'circle-stroke-width': 1.5,
        'circle-stroke-opacity': ['get', 'strokeOpacity'],
      },
    });
  }
  return { srcId, source: { type: 'geojson', data: { type: 'FeatureCollection', features: feats } }, layers };
}

// ============================================================
// OBSERVER VISIBILITY ADVISORIES — sun glare windows + sector-range text.
// ============================================================

// Veiling-glare half-angle: looking within ~this many degrees of the sun
// disc washes out a small airframe (human-factors ballpark for discomfort
// glare). Used both as the vertical margin in glareMaxElevation and the
// horizontal widening of the reported bearing range.
const GLARE_CONE_DEG = 15;

// Sun-elevation ceiling for the glare advisory, derived from the flight
// profile instead of a fixed number. The drone's apparent elevation is
// atan(AGL/distance) — hyperbolic: tiny at range, rising steeply only close
// in. atan(AGL / 0.316·VLOS) is its apparent elevation at the radius that
// encloses the inner ~10% of the VLOS disc — outside that small circle the
// drone never appears above this angle — plus the glare cone on top.
// Clamped 20–60°. (Sun higher than this can still glare, but only during
// close/overhead passes — the advisory covers the bulk of the flight area.)
function glareMaxElevation(aglM, vlosM, coneDeg) {
  const cone = coneDeg != null ? coneDeg : GLARE_CONE_DEG;
  if (!(aglM > 0) || !(vlosM > 0)) return 30;
  const r90 = Math.sqrt(0.1) * vlosM; // radius enclosing 10% of the disc area
  const el = Math.atan2(aglM, r90) * 180 / Math.PI;
  return Math.min(60, Math.max(20, el + cone));
}

// Windows during the 24 h starting at `dayStart` when the sun is up but low
// (0° < elevation <= maxElDeg, default 30° — pass glareMaxElevation(...) to
// match a flight profile). A drone flown toward the sun's azimuth in these
// windows sits in/near the glare disc and is very hard for the observer to
// keep in sight. opts.horizon ({ stepDeg, angles } from computeHorizonProfile)
// masks samples where terrain hides the actual sun — a ridge on the sunrise
// bearing delays the morning window until the sun clears it. Returns
// [{ start, end, azStart, azEnd }] (Dates + sun azimuth in degrees at each
// end) — typically one morning and one evening window at mid latitudes.
function sunGlareWindows(lat, lng, dayStart, opts) {
  opts = opts || {};
  const maxEl = opts.maxElDeg != null ? opts.maxElDeg : 30;
  const stepMin = opts.stepMin != null ? opts.stepMin : 10;
  const hor = (opts.horizon && Array.isArray(opts.horizon.angles) && opts.horizon.angles.length) ? opts.horizon : null;
  let t0;
  if (dayStart != null) t0 = new Date(dayStart).getTime();
  else { const d = new Date(); d.setHours(0, 0, 0, 0); t0 = d.getTime(); }
  if (!Number.isFinite(t0)) return [];
  const out = [];
  let cur = null;
  for (let m = 0; m <= 24 * 60; m += stepMin) {
    const t = new Date(t0 + m * 60000);
    const sp = calcSunPosition(lat, lng, t);
    let minEl = 0; // sun must be above the horizon...
    if (hor) {     // ...the TERRAIN horizon on its bearing, when known
      const bin = Math.round((((sp.azimuth % 360) + 360) % 360) / hor.stepDeg) % hor.angles.length;
      const h = hor.angles[bin];
      if (Number.isFinite(h) && h > 0) minEl = h;
    }
    if (sp.elevation > minEl && sp.elevation <= maxEl) {
      if (!cur) cur = { start: t, end: t, azStart: sp.azimuth, azEnd: sp.azimuth };
      else { cur.end = t; cur.azEnd = sp.azimuth; }
    } else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out;
}

// Compass-sector flags (sector 0 = N, clockwise) → compact wraparound-aware
// text: [NE,ENE,E] → "NE–E"; disjoint runs comma-joined; all set →
// "all directions"; none → ''.
function formatSectorRanges(flags) {
  const n = (flags && flags.length) || 0;
  if (!n || !flags.some(Boolean)) return '';
  if (flags.every(Boolean)) return 'all directions';
  const name = i => degToCompass(i * 360 / n);
  const runs = [];
  for (let i = 0; i < n; i++) {
    if (flags[i] && !flags[(i + n - 1) % n]) {
      let len = 1;
      while (flags[(i + len) % n] && len < n) len++;
      runs.push([i, len]);
    }
  }
  return runs.map(([s, len]) => (len === 1 ? name(s) : `${name(s)}–${name((s + len - 1) % n)}`)).join(', ');
}

// ============================================================
// FLEXIBLE COORDINATE ENTRY — the "Enter Coordinates" tool accepts DD, DDM,
// DMS (degree/minute/second symbols optional) and UTM (zone+band easting
// northing), each with an optional trailing radius in meters.
// ============================================================

// Inverse Transverse Mercator (WGS84, Snyder series) — UTM grid → lat/lng.
// `band` is the MGRS latitude band letter (C–X, no I/O); C–M = southern
// hemisphere, N–X = northern. Returns { lat, lng } degrees or null.
function utmToLatLng(zone, band, easting, northing) {
  zone = +zone;
  const B = String(band || '').toUpperCase();
  const e = +easting, n = +northing;
  if (!Number.isFinite(zone) || zone < 1 || zone > 60) return null;
  if (!/^[C-HJ-NP-X]$/.test(B)) return null;
  if (!Number.isFinite(e) || e < 100000 || e > 900000) return null;
  if (!Number.isFinite(n) || n < 0 || n > 10000000) return null;
  const a = 6378137, f = 1 / 298.257223563;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996;
  const x = e - 500000;
  const y = B >= 'N' ? n : n - 10000000; // southern rows carry the 10,000 km false northing
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 * e2 * e2 / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const phi1 = mu
    + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu)
    + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu)
    + (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu)
    + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);
  const sin1 = Math.sin(phi1), cos1 = Math.cos(phi1), tan1 = Math.tan(phi1);
  const C1 = ep2 * cos1 * cos1;
  const T1 = tan1 * tan1;
  const N1 = a / Math.sqrt(1 - e2 * sin1 * sin1);
  const R1 = a * (1 - e2) / Math.pow(1 - e2 * sin1 * sin1, 1.5);
  const D = x / (N1 * k0);
  const lat = phi1 - (N1 * tan1 / R1) * (
    D * D / 2
    - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4) / 24
    + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6) / 720);
  const lng0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const lng = lng0 + (
    D - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6
    + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5) / 120) / cos1;
  const latDeg = lat * 180 / Math.PI, lngDeg = lng * 180 / Math.PI;
  if (!Number.isFinite(latDeg) || !Number.isFinite(lngDeg)) return null;
  return { lat: latDeg, lng: lngDeg };
}

// One angle in DD ("38.78673"), DDM ("38°47.204'" / "38 47.204") or DMS
// ("38°47'12\"" / "38 47 12"). Symbols optional; sign or a hemisphere letter
// (N/S/E/W, leading or trailing) sets the direction. Returns
// { value, parts } (parts = token count → 1 DD, 2 DDM, 3 DMS) or null.
function parseAngleFlexible(str) {
  let s = String(str == null ? '' : str).trim();
  if (!s) return null;
  let hemi = 0, axis = null;
  const first = s[0].toUpperCase(), last = s[s.length - 1].toUpperCase();
  const letter = 'NSEW'.indexOf(last) >= 0 ? last : ('NSEW'.indexOf(first) >= 0 ? first : null);
  if ('NSEW'.indexOf(last) >= 0) { hemi = (last === 'S' || last === 'W') ? -1 : 1; s = s.slice(0, -1); }
  else if ('NSEW'.indexOf(first) >= 0) { hemi = (first === 'S' || first === 'W') ? -1 : 1; s = s.slice(1); }
  if (letter) axis = (letter === 'N' || letter === 'S') ? 'lat' : 'lng';
  s = s.trim();
  let neg = false;
  if (s[0] === '-') { neg = true; s = s.slice(1); }
  else if (s[0] === '+') s = s.slice(1);
  // Degree/minute/second marks (incl. unicode variants) become separators.
  s = s.replace(/[°º′’'″”"]/g, ' ').trim();
  if (!s) return null;
  const toks = s.split(/\s+/);
  if (toks.length > 3) return null;
  const nums = toks.map(Number);
  if (nums.some(v => !Number.isFinite(v) || v < 0)) return null;
  const d = nums[0], m = nums[1] || 0, sec = nums[2] || 0;
  if (toks.length >= 2 && (m >= 60 || d !== Math.trunc(d))) return null;
  if (toks.length === 3 && (sec >= 60 || m !== Math.trunc(m))) return null;
  let value = d + m / 60 + sec / 3600;
  if (neg) value = -value;
  if (hemi) value = Math.abs(value) * hemi;
  return axis ? { value, parts: toks.length, axis } : { value, parts: toks.length };
}

// Full "Enter Coordinates" input: a coordinate in any supported format,
// optionally followed by a radius in meters ("m" suffix allowed). Returns
// { lat, lng, radiusM: number|null, format: 'UTM'|'DD'|'DDM'|'DMS' } or null.
function parseCoordinateInput(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return null;
  // UTM first: "10S 0706918E 4295806N[, 2000]" — E/N letters and commas optional.
  const utm = s.match(/^(\d{1,2})\s*([C-HJ-NP-X])\s+(\d+(?:\.\d+)?)[E]?[\s,]+(\d+(?:\.\d+)?)[N]?(?:[\s,]+(\d+(?:\.\d+)?)\s*[M]?)?$/i);
  if (utm) {
    const ll = utmToLatLng(+utm[1], utm[2], +utm[3], +utm[4]);
    if (!ll) return null;
    return { lat: ll.lat, lng: ll.lng, radiusM: utm[5] != null ? +utm[5] : null, format: 'UTM' };
  }
  // Everything else needs a comma between latitude and longitude (spaces
  // separate DDM/DMS components inside each half).
  const segs = s.split(',').map(x => x.trim()).filter(Boolean);
  if (segs.length < 2 || segs.length > 3) return null;
  let latA = parseAngleFlexible(segs[0]);
  let lngA = parseAngleFlexible(segs[1]);
  if (!latA || !lngA) return null;
  // Hemisphere letters name the AXIS: "74.0° W, 40.7° N" is lng-first.
  if (latA.axis && latA.axis === lngA.axis) return null; // "38 N, 120 N": contradictory
  if (latA.axis === 'lng' || lngA.axis === 'lat') { const t = latA; latA = lngA; lngA = t; }
  if (Math.abs(latA.value) > 90 || Math.abs(lngA.value) > 180) return null;
  let radiusM = null;
  if (segs.length === 3) {
    const r = segs[2].match(/^(\d+(?:\.\d+)?)\s*[Mm]?$/);
    if (!r) return null;
    radiusM = +r[1];
  }
  const format = latA.parts === 1 ? 'DD' : latA.parts === 2 ? 'DDM' : 'DMS';
  return { lat: latA.value, lng: lngA.value, radiusM, format };
}

// ============================================================
// PLACE / ADDRESS SEARCH (pure) — query builder, response normalizer,
// proximity ranker and display formatters for the "Go To" tool.
//
// ONE provider: Nominatim (OpenStreetMap). It is CORS-open from a browser,
// handles BOTH place names and US street addresses, and — critically for a
// SAR tool — degrades HONESTLY: when it cannot match a house number it
// returns the road and SAYS SO via addresstype, instead of silently
// substituting a different address. (Photon was evaluated and rejected: for
// "1360 Johnson Blvd, South Lake Tahoe" it returned "3489 Lake Tahoe
// Boulevard" — a confidently wrong address ~2 mi away. The US Census
// geocoder is authoritative for addresses but is CORS-blocked.)
//
// Everything provider-specific is confined to GEOCODE_PROVIDER and
// normalizeNominatimResult; the rest of the pipeline is provider-agnostic so
// a second rung can be added later without touching the UI.
//
// USAGE POLICY (nominatim.openstreetmap.org, non-negotiable):
//   - max 1 request/second -> GEOCODE_MIN_INTERVAL_MS, enforced app-side
//   - NO autocomplete / per-keystroke querying -> search fires on submit ONLY.
//     Never bind this to keyup/input. There is no debounce that makes it legal.
//   - the app must identify itself -> browsers send Referer automatically.
//     Do NOT try to set User-Agent: it is a forbidden header name in browsers
//     and is silently dropped, so a client-side attempt is a no-op that just
//     looks like compliance.
// If we are ever blocked, the escalation is a one-const change: point
// GEOCODE_PROVIDER.base at a /nominatim/ route on the data-proxy Worker,
// where a real User-Agent and a shared server-side cache CAN be set.
// ============================================================

const GEOCODE_PROVIDER = {
  id: 'nominatim',
  label: 'OpenStreetMap / Nominatim',
  base: 'https://nominatim.openstreetmap.org/search',
  attribution: 'Search: OpenStreetMap / Nominatim',
};

const GEOCODE_MIN_INTERVAL_MS = 1100;  // 1 req/s policy + margin
const GEOCODE_LIMIT = 10;              // enough that the local match survives importance ordering
const GEOCODE_VIEWBOX_DEG = 1.5;       // half-span of the soft proximity bias box
const GEOCODE_FIT_MIN_SPAN_M = 300;    // below this an extent is a building, not a place
const GEOCODE_CACHE_DECIMALS = 1;      // anchor rounding for the cache key (~11 km cells)

// category/type -> human label. Missing entries fall back to the raw type.
const GEOCODE_KIND_LABELS = {
  'natural/peak': 'Peak', 'natural/water': 'Lake', 'natural/wood': 'Forest',
  'natural/glacier': 'Glacier', 'natural/valley': 'Valley', 'natural/ridge': 'Ridge',
  'natural/saddle': 'Saddle', 'natural/spring': 'Spring', 'natural/cliff': 'Cliff',
  'natural/bay': 'Bay', 'natural/beach': 'Beach',
  'waterway/river': 'River', 'waterway/stream': 'Stream', 'waterway/waterfall': 'Waterfall',
  'waterway/dam': 'Dam',
  'boundary/protected_area': 'Protected Area', 'boundary/national_park': 'National Park',
  'boundary/administrative': 'Boundary',
  'leisure/nature_reserve': 'Nature Reserve', 'leisure/park': 'Park',
  'landuse/reservoir': 'Reservoir', 'landuse/forest': 'Forest',
  'place/city': 'City', 'place/town': 'Town', 'place/village': 'Village',
  'place/hamlet': 'Hamlet', 'place/locality': 'Locality', 'place/house': 'Address',
  'place/neighbourhood': 'Neighborhood', 'place/suburb': 'Suburb', 'place/county': 'County',
  'place/state': 'State', 'place/isolated_dwelling': 'Dwelling',
  'highway/trailhead': 'Trailhead', 'highway/path': 'Trail', 'highway/footway': 'Trail',
  'highway/track': 'Track', 'highway/residential': 'Road', 'highway/unclassified': 'Road',
  'highway/service': 'Road', 'highway/primary': 'Road', 'highway/secondary': 'Road',
  'highway/tertiary': 'Road', 'highway/motorway': 'Highway', 'highway/trunk': 'Highway',
  'tourism/camp_site': 'Campground', 'tourism/viewpoint': 'Viewpoint',
  'tourism/wilderness_hut': 'Hut', 'tourism/attraction': 'Attraction',
  'amenity/hospital': 'Hospital', 'amenity/fire_station': 'Fire Station',
  'amenity/police': 'Police', 'amenity/ranger_station': 'Ranger Station',
  'amenity/school': 'School', 'amenity/parking': 'Parking',
  'aeroway/aerodrome': 'Airport', 'aeroway/helipad': 'Helipad',
  'man_made/tower': 'Tower',
};

// Soft proximity bias box around an anchor. Longitude half-span is widened by
// 1/cos(lat) so the box stays roughly square on the ground. Returns
// { west, north, east, south } (Nominatim's viewbox order) or null.
function geocodeViewbox(anchor, halfSpanDeg) {
  if (!anchor || !Number.isFinite(anchor.lat) || !Number.isFinite(anchor.lng)) return null;
  const half = Number.isFinite(halfSpanDeg) && halfSpanDeg > 0 ? halfSpanDeg : GEOCODE_VIEWBOX_DEG;
  const cos = Math.max(0.05, Math.cos(anchor.lat * Math.PI / 180));
  const dLng = Math.min(180, half / cos);
  return {
    west: anchor.lng - dLng,
    north: Math.min(90, anchor.lat + half),
    east: anchor.lng + dLng,
    south: Math.max(-90, anchor.lat - half),
  };
}

// Build the search URL. opts: { limit, viewbox }. The viewbox is a BIAS, not a
// filter — `bounded` is deliberately NOT set, so a query for somewhere far away
// still resolves. Returns null for an empty query.
function geocodeQueryUrl(query, opts) {
  const q = String(query == null ? '' : query).trim();
  if (!q) return null;
  opts = opts || {};
  const limit = Number.isFinite(opts.limit) && opts.limit > 0 ? Math.floor(opts.limit) : GEOCODE_LIMIT;
  const parts = [
    'q=' + encodeURIComponent(q),
    'format=jsonv2',
    'addressdetails=1',
    'dedupe=1',
    'limit=' + limit,
  ];
  const vb = opts.viewbox;
  if (vb && Number.isFinite(vb.west) && Number.isFinite(vb.north)
      && Number.isFinite(vb.east) && Number.isFinite(vb.south)) {
    parts.push('viewbox=' + [vb.west, vb.north, vb.east, vb.south].map(v => v.toFixed(5)).join(','));
  }
  return GEOCODE_PROVIDER.base + '?' + parts.join('&');
}

function geocodeKindLabel(category, type) {
  const cat = String(category == null ? '' : category).trim();
  const t = String(type == null ? '' : type).trim();
  const key = cat + '/' + t;
  if (GEOCODE_KIND_LABELS[key]) return GEOCODE_KIND_LABELS[key];
  const raw = t || cat;
  if (!raw) return '';
  // "camp_site" -> "Camp Site"
  return raw.split(/[_\s]+/).filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// Short admin line, coarse-to-fine dropped: "El Dorado County, California".
function _geocodeAdmin(addr) {
  if (!addr || typeof addr !== 'object') return '';
  const city = addr.city || addr.town || addr.village || addr.hamlet || addr.municipality || '';
  const county = addr.county || '';
  const state = addr.state || addr.province || '';
  const country = addr.country_code ? String(addr.country_code).toUpperCase() : '';
  const out = [];
  if (city) out.push(city);
  if (county && county !== city) out.push(county);
  if (state) out.push(state);
  if (!out.length && country) out.push(country);
  else if (country && country !== 'US') out.push(country);
  return out.join(', ');
}

// One Nominatim jsonv2 row -> canonical record, or null if unusable.
function normalizeNominatimResult(r) {
  if (!r || typeof r !== 'object') return null;
  const lat = Number(r.lat), lng = Number(r.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;

  const category = r.category || r.class || '';
  const type = r.type || '';
  const addr = r.address || null;
  const displayName = String(r.display_name || r.name || '').trim();
  if (!displayName) return null;
  // jsonv2's `name` is often '' for addresses — fall back to the leading
  // component of display_name so a row is never blank in the list.
  const name = String(r.name || '').trim() || displayName.split(',')[0].trim();

  let bbox = null;
  const bb = r.boundingbox;
  if (Array.isArray(bb) && bb.length === 4) {
    const south = Number(bb[0]), north = Number(bb[1]), west = Number(bb[2]), east = Number(bb[3]);
    if ([south, north, west, east].every(Number.isFinite) && north > south && east > west) {
      bbox = { south, west, north, east };
    }
  }

  const osmType = String(r.osm_type || '').charAt(0).toUpperCase();
  const id = (osmType && r.osm_id != null)
    ? 'osm:' + osmType + ':' + r.osm_id
    : (r.place_id != null ? 'place:' + r.place_id : 'll:' + lat.toFixed(6) + ',' + lng.toFixed(6));

  const addressType = String(r.addresstype || '').trim();
  return {
    id,
    provider: GEOCODE_PROVIDER.id,
    name,
    displayName,                                  // FULL, verbatim, never truncated by the UI
    kind: (category || '') + '/' + (type || ''),
    kindLabel: geocodeKindLabel(category, type),
    admin: _geocodeAdmin(addr),
    lat, lng,
    bbox,
    addressType,
    // A house-number-level hit. Nominatim reports these as addresstype 'house'
    // (or 'building'), or carries an address.house_number.
    isExactAddress: addressType === 'house' || addressType === 'building'
      || !!(addr && addr.house_number),
    rank: Number.isFinite(Number(r.place_rank)) ? Number(r.place_rank) : null,
    importance: Number.isFinite(Number(r.importance)) ? Number(r.importance) : null,
    distanceKm: null,
  };
}

// Full response -> canonical records. Non-array input yields []. Duplicates
// (the same place returned as both a node and a way) collapse on name +
// 3-decimal lat/lng, keeping whichever row carries a bbox.
function normalizeGeocodeResults(json) {
  if (!Array.isArray(json)) return [];
  const out = [];
  const seen = new Map();
  for (const row of json) {
    const rec = normalizeNominatimResult(row);
    if (!rec) continue;
    const key = rec.name.toLowerCase() + '|' + rec.lat.toFixed(3) + ',' + rec.lng.toFixed(3);
    const prevIdx = seen.get(key);
    if (prevIdx == null) { seen.set(key, out.length); out.push(rec); continue; }
    // Keep the richer row: prefer one with a bbox.
    if (!out[prevIdx].bbox && rec.bbox) out[prevIdx] = rec;
  }
  return out;
}

// Sort by true distance from the anchor, nearest first, filling distanceKm.
// Nominatim orders by `importance`, which is why this exists: "Mount Baldy"
// comes back with the far ones first. A null anchor leaves provider order
// intact and distanceKm null. Returns a NEW array; inputs are not mutated.
function rankGeocodeResults(records, anchor) {
  if (!Array.isArray(records)) return [];
  const recs = records.map(r => Object.assign({}, r));
  if (!anchor || !Number.isFinite(anchor.lat) || !Number.isFinite(anchor.lng)) return recs;
  for (const r of recs) {
    r.distanceKm = (Number.isFinite(r.lat) && Number.isFinite(r.lng))
      ? haversine(anchor.lat, anchor.lng, r.lat, r.lng)
      : null;
  }
  return recs.sort((a, b) => {
    const da = Number.isFinite(a.distanceKm) ? a.distanceKm : Infinity;
    const db = Number.isFinite(b.distanceKm) ? b.distanceKm : Infinity;
    if (da !== db) return da - db;
    return (b.importance || 0) - (a.importance || 0);
  });
}

// Map bounds to fit for a result, or null when the caller should just setView.
// A bbox smaller than GEOCODE_FIT_MIN_SPAN_M is a building/node footprint —
// fitting it would zoom to street level on a 15 m box.
function geocodeFitBounds(rec, opts) {
  if (!rec || !rec.bbox) return null;
  const b = rec.bbox;
  if (![b.south, b.west, b.north, b.east].every(Number.isFinite)) return null;
  if (b.north <= b.south || b.east <= b.west) return null;
  const minSpan = (opts && Number.isFinite(opts.minSpanM)) ? opts.minSpanM : GEOCODE_FIT_MIN_SPAN_M;
  const latSpanM = (b.north - b.south) * 111320;
  const lngSpanM = (b.east - b.west) * 111320 * Math.max(0.05, Math.cos(((b.north + b.south) / 2) * Math.PI / 180));
  if (Math.max(latSpanM, lngSpanM) < minSpan) return null;
  return { south: b.south, west: b.west, north: b.north, east: b.east };
}

// km -> display string. Imperial by default (this is a US SAR tool).
function formatGeocodeDistance(km, opts) {
  if (!Number.isFinite(km)) return '';
  const metric = !!(opts && opts.metric);
  if (metric) return km < 1 ? (km * 1000).toFixed(0) + ' m' : (km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString()) + ' km';
  const mi = km * 0.621371;
  if (mi < 0.1) return (mi * 5280).toFixed(0) + ' ft';
  if (mi < 10) return mi.toFixed(1) + ' mi';
  return Math.round(mi).toLocaleString() + ' mi';
}

// Display strings for one result row. `subtitle` is the provider's FULL
// matched string — never truncated or ellipsized, because an operator must be
// able to read exactly what the search actually matched before acting on it.
function formatGeocodeResult(rec, opts) {
  if (!rec) return null;
  const metaBits = [];
  if (rec.kindLabel) metaBits.push(rec.kindLabel);
  if (rec.admin) metaBits.push(rec.admin);
  return {
    title: rec.name || rec.displayName,
    meta: metaBits.join(' · '),
    subtitle: rec.displayName,
    distance: formatGeocodeDistance(rec.distanceKm, opts),
  };
}

// Did the operator type a street number? Leading digits followed by a word.
// "38.78" and "38 47 12" are coordinates and must not count.
function geocodeQueryHasHouseNumber(query) {
  const s = String(query == null ? '' : query).trim();
  if (!s) return false;
  return /^\d{1,6}[a-z]?\s+[a-z]/i.test(s);
}

// Honest-degradation notice: the operator asked for a street number but the
// best match is a whole road, so the pin is somewhere on that road — not at
// the address. Returns a string, or null when there is nothing to warn about.
function geocodeMatchWarning(query, records) {
  if (!geocodeQueryHasHouseNumber(query)) return null;
  if (!Array.isArray(records) || !records.length) return null;
  if (records.some(r => r && r.isExactAddress)) return null;
  return 'No exact street-number match. These are the closest roads/places — '
    + 'the pin is somewhere along the road, not at the address. Verify before use.';
}

// Status line under the search box. Returns { text, tone } where tone is one of
// 'loading' | 'ok' | 'warn' | 'error'.
function geocodeStatusText(st) {
  st = st || {};
  if (st.loading) return { text: 'Searching…', tone: 'loading' };
  if (st.error === 'rate-limited') {
    return { text: 'Search service is busy. Wait a moment, or enter coordinates.', tone: 'error' };
  }
  if (st.error === 'offline') {
    return { text: 'Offline — no cached result for this search. Coordinates still work.', tone: 'warn' };
  }
  if (st.error) return { text: 'Search failed: ' + st.error, tone: 'error' };
  const n = Number.isFinite(st.count) ? st.count : 0;
  if (!n) return { text: 'No matches.', tone: 'warn' };
  const base = n === 1 ? '1 match' : n + ' matches';
  if (st.fromCache) {
    const age = relAge(st.cachedAt, st.nowMs);
    return { text: base + ' · cached' + (age ? ' ' + age + ' ago' : '') + ' — may be out of date', tone: 'warn' };
  }
  return { text: base + ' · nearest first', tone: 'ok' };
}

// "from GPS fix (4m ago)" / "from map center" / ''.
function geocodeAnchorLabel(anchor, nowMs) {
  if (!anchor) return '';
  if (anchor.source === 'gps') {
    const age = relAge(anchor.at, nowMs);
    return 'distances from GPS fix' + (age ? ' (' + age + ' ago)' : '');
  }
  if (anchor.source === 'map') return 'distances from map center';
  return '';
}

// Cache key: normalized query + anchor quantized to ~11 km. The anchor is part
// of the key because the viewbox is part of the request and changes what comes
// back — a Colorado-biased result set must not be served to a California user.
function geocodeCacheKey(query, anchor) {
  const q = String(query == null ? '' : query).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return null;
  let a = 'none';
  if (anchor && Number.isFinite(anchor.lat) && Number.isFinite(anchor.lng)) {
    a = anchor.lat.toFixed(GEOCODE_CACHE_DECIMALS) + ',' + anchor.lng.toFixed(GEOCODE_CACHE_DECIMALS);
  }
  return encodeURIComponent(q) + '|' + a;
}

// ms to wait before the next request may go out. Never negative; a backwards
// clock jump (elapsed < 0) is treated as "wait the full interval" rather than
// letting a bogus timestamp open the throttle.
function geocodeRateLimitDelay(lastAtMs, nowMs, minIntervalMs) {
  const interval = Number.isFinite(minIntervalMs) && minIntervalMs > 0 ? minIntervalMs : GEOCODE_MIN_INTERVAL_MS;
  if (!Number.isFinite(lastAtMs) || lastAtMs <= 0) return 0;
  if (!Number.isFinite(nowMs)) return 0;
  const elapsed = nowMs - lastAtMs;
  if (elapsed < 0) return interval;
  if (elapsed >= interval) return 0;
  return interval - elapsed;
}

// ============================================================
// PARCEL DATA (pure) — two-tier assessor-parcel source registry + resolver +
// normalizer + provenance-chip state machine. Planning intelligence, NOT
// authoritative boundary data: both sources are CORS-open ArcGIS REST services
// queried directly (no proxy), verified live 2026-07-20. Neither source
// publishes owner names/addresses, so the canonical schema carries none.
// ============================================================

const PARCEL_MIN_ZOOM = 15; // below this a view-sized query would blow past the servers' record caps

const PARCEL_REGISTRY = {
  // Tier 2 fallback — CA DWR statewide assessor parcels (LightBox), all 58
  // counties, quarterly refresh. APN + situs address only.
  fallback: {
    id: 'ca-dwr-lightbox', tier: 2, label: 'CA statewide (DWR/LightBox)',
    url: 'https://gis.water.ca.gov/arcgis/rest/services/Planning/i15_Parcels_Assessor_Lightbox/MapServer/0',
    maxRecordCount: 1500, refresh: 'quarterly',
    fields: {
      apn: 'PARCEL_APN', situsAddress: 'SITE_ADDR', city: 'SITE_CITY', zip: 'SITE_ZIP',
      countyFips: 'FIPS_CODE', countyName: 'COUNTYNAME',
    },
    attribution: 'LightBox via CA Dept. of Water Resources',
  },
  // Tier 1 county endpoints, keyed by FIPS. Only counties whose field map has
  // been hand-checked against a live response belong here; everything else
  // rides the fallback. `bbox` drives view→source resolution (no TIGER data).
  counties: {
    '06017': {
      id: 'edc-parcels', tier: 1, fips: '06017', name: 'El Dorado', label: 'El Dorado County GIS',
      url: 'https://gis.eldoradocounty.ca.gov/mapping/rest/services/Property/Parcels/MapServer/0',
      maxRecordCount: 2000, refresh: 'unknown',
      bbox: { west: -121.15, south: 38.50, east: -119.88, north: 39.07 },
      fields: {
        apn: 'PRCL_ID', situsAddress: 'PRCL_ADDR', acreage: 'ACREAGE', landUseDesc: 'USE_CD_LITPRI',
        yearBuilt: 'YR_BUILT', jurisdiction: 'JURS_LIT', fireDistrict: 'FIRE_DIST',
      },
      verified: '2026-07-20', verifiedLevel: 'schema_confirmed',
      attribution: "El Dorado County Surveyor's Office, GIS Division",
    },
  },
};

// Ordered source configs for a view bbox ({west,south,east,north}): every Tier 1
// county whose bbox intersects the view, then ALWAYS the statewide fallback last
// (the degradation ladder walks this list until one source yields data).
function parcelSourcesForBounds(registry, bbox) {
  const out = [];
  if (registry && registry.counties && bbox) {
    for (const fips of Object.keys(registry.counties)) {
      const c = registry.counties[fips];
      const b = c && c.bbox;
      if (b && b.west <= bbox.east && b.east >= bbox.west && b.south <= bbox.north && b.north >= bbox.south) {
        out.push(c);
      }
    }
  }
  if (registry && registry.fallback) out.push(registry.fallback);
  return out;
}

// Direct ArcGIS GeoJSON query URL for a parcel source + view bbox. No
// maxAllowableOffset — parcel boundary fidelity is the point of the layer.
function parcelQueryUrl(cfg, bbox) {
  const fields = Object.keys(cfg.fields).map(k => cfg.fields[k]).join(',');
  return `${cfg.url}/query?where=1%3D1&geometry=${bbox.west},${bbox.south},${bbox.east},${bbox.north}`
    + `&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects`
    + `&outFields=${encodeURIComponent(fields)}&returnGeometry=true&outSR=4326&f=geojson`
    + `&resultRecordCount=${cfg.maxRecordCount}`;
}

// Normalize raw GeoJSON features from either tier into the canonical parcel
// shape. Fields the source lacks are null, NEVER '' — the UI must distinguish
// "source doesn't publish acreage" from "parcel has no acreage".
function normalizeParcels(features, cfg, fetchedAt) {
  const f = cfg.fields || {};
  const read = (props, key) => {
    const name = f[key];
    if (!name || !props) return null;
    const v = props[name];
    if (v == null) return null;
    if (typeof v === 'string') { const t = v.trim(); return t === '' ? null : t; }
    return v;
  };
  const out = [];
  (features || []).forEach(feat => {
    if (!feat || !feat.geometry) return; // geometry-less rows are useless on a map
    const props = feat.properties || {};
    const apn = read(props, 'apn');
    const countyFips = cfg.fips || read(props, 'countyFips');
    out.push({
      id: `${countyFips || cfg.id}:${apn || 'unknown'}`,
      countyFips: countyFips || null,
      countyName: cfg.name || read(props, 'countyName'),
      apn,
      situsAddress: read(props, 'situsAddress'),
      city: read(props, 'city'),
      zip: read(props, 'zip'),
      acreage: read(props, 'acreage'),
      landUseDesc: read(props, 'landUseDesc'),
      yearBuilt: read(props, 'yearBuilt'),
      jurisdiction: read(props, 'jurisdiction'),
      fireDistrict: read(props, 'fireDistrict'),
      geometry: feat.geometry,
      sourceTier: cfg.tier, sourceId: cfg.id, sourceLabel: cfg.label,
      attribution: cfg.attribution || null,
      fetchedAt: fetchedAt != null ? fetchedAt : null,
      sourceRefresh: cfg.refresh || 'unknown',
    });
  });
  return out;
}

// Provenance-chip state machine (design §9 + degradation ladder §12), pure so
// every rung is unit-testable. st: { zoom, gateZoom, loading, cfg, count,
// truncated, fromCache, cachedAt, failedTier1, unavailable, nowMs }.
// Returns { text, tone: 'ok'|'warn'|'error'|'muted' }.
// The 'unavailable' state is a safety requirement: an empty parcel layer must
// never be visually indistinguishable from "this area is all public land".
function parcelChipState(st) {
  st = st || {};
  if (st.unavailable) {
    return { text: '⚠ Parcel data unavailable — do not interpret as public land', tone: 'error' };
  }
  if (st.gateZoom != null && st.zoom != null && st.zoom < st.gateZoom) {
    return { text: `Parcels: zoom in to load (z≥${st.gateZoom})`, tone: 'muted' };
  }
  if (st.loading) return { text: 'Parcels: loading…', tone: 'muted' };
  const cfg = st.cfg || {};
  if (st.fromCache) {
    const age = relAge(st.cachedAt, st.nowMs);
    return { text: `⚠ Parcels: offline — ${cfg.label || 'cached'} · cached ${age || '?'} ago`, tone: 'warn' };
  }
  let text, tone;
  if (cfg.tier === 1) {
    text = `Parcels: ${cfg.label} · ${st.count} in view`;
    tone = 'ok';
  } else if (st.failedTier1) {
    text = `⚠ County source unavailable — ${cfg.label || 'CA statewide (DWR/LightBox)'} · APN+address only`;
    tone = 'warn';
  } else {
    text = `Parcels: ${cfg.label || 'CA statewide (DWR/LightBox)'} · ${cfg.refresh || 'quarterly'} · APN+address only`;
    tone = 'ok';
  }
  // Zero parcels must not hide that the county source failed (fallback in use).
  if (st.count === 0) text = (cfg.tier !== 1 && st.failedTier1)
    ? `⚠ County source unavailable — ${cfg.label || 'CA statewide (DWR/LightBox)'} · 0 parcels in view`
    : `Parcels: ${cfg.label || 'source'} · 0 parcels in view`;
  if (st.truncated) {
    text += ` · first ${st.count} only — zoom in`;
    if (tone === 'ok') tone = 'warn';
  }
  return { text, tone };
}

// ============================================================
// UTILITY WIRE SOURCES (California) — authoritative circuit GIS
// ============================================================
// California supplement to the OSM wire layers. The CEC maintains a fresher,
// richer CA transmission layer than the retired HIFLD program. Queried DIRECT
// as a CORS-open ArcGIS service (no key, no proxy) — verified live 2026-07-23.
//
// Coverage gating: each source carries an approximate coverage bbox; an op
// area intersecting none of them (outside California) simply gets no utility
// layers and the OSM Overpass fetch — which always runs everywhere — remains
// the sole wire source, exactly as before this feature.
//
// Known limits: CEC is transmission only (no primary distribution or service
// drops). Absence of utility lines must never be read as absence of wires.

const UTILITY_WIRE_SOURCES = [
  {
    id: 'cec-transmission', category: 'utility_transmission', label: 'CA Transmission (CEC)',
    url: 'https://services3.arcgis.com/bWPjFyq029ChCGur/arcgis/rest/services/Transmission_Line/FeatureServer/2',
    maxRecordCount: 2000,
    // California
    bbox: { west: -124.6, south: 32.4, east: -113.9, north: 42.1 },
    fields: {
      name: 'Name', voltageKv: 'kV', owner: 'Owner', status: 'Status',
      circuit: 'Circuit', ohUg: 'Type', lineName: 'TLine_Name',
    },
    simplifyDeg: 0.00003,
    attribution: 'California Energy Commission',
    caveat: null,
    verified: '2026-07-23', verifiedLevel: 'schema_confirmed',
  },
];

// Sources whose coverage bbox intersects the op-area bbox ({west,south,east,north}).
// Empty result = out of coverage = the OSM layers are the only wire data (by design).
function utilityWireSourcesForBounds(sources, bbox) {
  if (!sources || !bbox) return [];
  return sources.filter(cfg => {
    const b = cfg && cfg.bbox;
    return b && b.west <= bbox.east && b.east >= bbox.west && b.south <= bbox.north && b.north >= bbox.south;
  });
}

// Direct ArcGIS GeoJSON query URL for a utility source + op-area bbox. Unlike
// parcels, display simplification IS wanted here (maxAllowableOffset): these are
// hazard corridors, not survey boundaries, and feeder geometries are enormous.
function utilityWireQueryUrl(cfg, bbox) {
  const fields = Object.keys(cfg.fields).map(k => cfg.fields[k]).join(',');
  return `${cfg.url}/query?where=1%3D1&geometry=${bbox.west},${bbox.south},${bbox.east},${bbox.north}`
    + `&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects`
    + `&outFields=${encodeURIComponent(fields)}&returnGeometry=true&outSR=4326&f=geojson`
    + `&resultRecordCount=${cfg.maxRecordCount}`
    + (cfg.simplifyDeg ? `&maxAllowableOffset=${cfg.simplifyDeg}&geometryPrecision=5` : '');
}

// Liang-Barsky clip of one segment (lng/lat order) to a bbox. Returns the
// clipped [[x,y],[x,y]] or null when the segment lies entirely outside.
function _clipSegment(x1, y1, x2, y2, b) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - b.west, b.east - x1, y1 - b.south, b.north - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return null; continue; }
    const r = q[i] / p[i];
    if (p[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
    else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [[x1 + t0 * dx, y1 + t0 * dy], [x1 + t1 * dx, y1 + t1 * dy]];
}

// Clip a GeoJSON (Multi)LineString to a bbox → MultiLineString (or null when
// nothing remains inside). ArcGIS envelope queries return WHOLE intersecting
// features — a single PG&E feeder is a multi-km branch network (measured:
// ~48k vertices for 11 feeders), so without clipping the op-area fetch drags
// in, renders, and caches an entire distribution grid. Consecutive clipped
// segments that share an endpoint are merged into one part.
function clipLineGeometryToBbox(geometry, bbox) {
  if (!geometry || !geometry.coordinates) return null;
  if (!bbox) return geometry;
  const lines = geometry.type === 'LineString' ? [geometry.coordinates]
    : geometry.type === 'MultiLineString' ? geometry.coordinates : null;
  if (!lines) return null;
  const out = [];
  lines.forEach(line => {
    let run = null;
    for (let i = 0; i + 1 < (line || []).length; i++) {
      const a = line[i], c = line[i + 1];
      const seg = _clipSegment(a[0], a[1], c[0], c[1], bbox);
      if (!seg) { run = null; continue; }
      const s = seg[0], e = seg[1];
      if (run && run[run.length - 1][0] === s[0] && run[run.length - 1][1] === s[1]) {
        run.push(e);
      } else {
        run = [s, e];
        out.push(run);
      }
    }
  });
  return out.length ? { type: 'MultiLineString', coordinates: out } : null;
}

// Normalize raw GeoJSON features into canonical wire records. Missing fields are
// null, never ''. CEC rows with Status "Proposed" are dropped — a line that has
// not been built is not a hazard (Closed/Unknown stay, conservatively: retired
// corridors often still carry conductors). When clipBbox is given, geometry is
// clipped to it and features left with no in-bbox geometry are dropped.
function normalizeUtilityWires(features, cfg, fetchedAt, clipBbox) {
  const f = cfg.fields || {};
  const read = (props, key) => {
    const name = f[key];
    if (!name || !props) return null;
    const v = props[name];
    if (v == null) return null;
    if (typeof v === 'string') { const t = v.trim(); return t === '' ? null : t; }
    return v;
  };
  const out = [];
  (features || []).forEach((feat, i) => {
    if (!feat || !feat.geometry) return;
    const props = feat.properties || {};
    const status = read(props, 'status');
    if (status && /^proposed/i.test(status)) return;
    let geometry = feat.geometry;
    if (clipBbox) {
      geometry = clipLineGeometryToBbox(geometry, clipBbox);
      if (!geometry) return;
    }
    const rawKv = read(props, 'voltageKv');
    const kv = rawKv == null ? NaN : parseFloat(rawKv);
    const featureId = read(props, 'featureId');
    out.push({
      id: `${cfg.id}:${featureId || i}`,
      category: cfg.category,
      name: read(props, 'name'),
      lineName: read(props, 'lineName'),
      voltageKv: isNaN(kv) ? null : kv,
      substation: read(props, 'substation'),
      division: read(props, 'division'),
      owner: read(props, 'owner'),
      status,
      circuit: read(props, 'circuit'),
      ohUg: read(props, 'ohUg'),
      geometry,
      sourceId: cfg.id, sourceLabel: cfg.label,
      attribution: cfg.attribution || null,
      caveat: cfg.caveat || null,
      fetchedAt: fetchedAt != null ? fetchedAt : null,
    });
  });
  return out;
}

// GeoJSON (Multi)LineString → Leaflet latlngs ([lat,lng] pairs; nested arrays
// for multi-part lines — L.polyline accepts both shapes natively).
function geojsonLineLatLngs(geometry) {
  if (!geometry || !geometry.coordinates) return null;
  const flip = line => (line || []).map(pt => [pt[1], pt[0]]);
  if (geometry.type === 'LineString') return flip(geometry.coordinates);
  if (geometry.type === 'MultiLineString') return geometry.coordinates.map(flip);
  return null;
}

// ============================================================
// RESPONSE TIME ESTIMATE — pure helpers
// ============================================================
// How long it takes to reach each observer: equipment loading + road drive +
// forest/OHV-road drive + chain-control delay + hike-in. A logistics estimate
// only: it never feeds assessRisk / the advisories banner.
//
// Route geometry and per-edge surface come from Valhalla (/route +
// /trace_attributes); the road is cut into SEGMENTS of one KIND:
//   highway — motorway/trunk/primary/secondary (plowed, chain-controlled)
//   local   — every other paved road
//   forest  — unpaved, or a track
// The kind comes from the routing engine's surface + road class ONLY. MVUM
// membership never changes it (it only adds access flags), so a failed MVUM
// fetch cannot make the estimate faster and a paved Forest Service road is
// not slowed.

const RESPONSE_KM_PER_MI = 1.609344;
const RESPONSE_MAX_DESTS = 6;            // observers routed per run (1 request/s policy)
const RESPONSE_AT_ROAD_M = 100;          // observer this close to the road end: no hike leg
const RESPONSE_HAZARD_ON_ROUTE_M = 300;  // Caltrans point this close to the route is ON it
const RESPONSE_HAZARD_NEAR_KM = 15;      // same highway + this close: "may apply"
const RESPONSE_RAIN_MIN_MM_H = 0.2;
const RESPONSE_SNOWFALL_MIN_CM_H = 0.1;
const RESPONSE_SNOW_DEPTH_MIN_M = 0.05;
const RESPONSE_ASCENT_MIN_PER_1000FT = 30;
const RESPONSE_WX_STEP_KM = 10;          // route-weather sample spacing
const RESPONSE_WX_MAX_POINTS = 12;       // per route
const RESPONSE_WX_MAX_TOTAL = 30;        // per request, all routes together
const RESPONSE_WX_MERGE_KM = 3;          // sample points closer than this share one forecast
const RESPONSE_WX_HOURS = 48;
const RESPONSE_ALERT_STEP_KM = 15;
const RESPONSE_ALERT_MAX_POINTS = 8;
const RESPONSE_FIX_FRESH_MS = 5 * 60 * 1000;         // a device fix this recent is used as-is
const RESPONSE_CALTRANS_STALE_MS = 24 * 3600 * 1000; // newest "Last updated" older than this: feed may be stale
const RESPONSE_MVUM_TOL_M = 40;
const VALHALLA_BASE_URL = 'https://valhalla1.openstreetmap.de';
const VALHALLA_MIN_INTERVAL_MS = 1100;   // FOSSGIS policy: at most 1 request per second

const DEFAULT_RESPONSE_SETTINGS = {
  loadMin: 30,          // equipment loading, minutes
  rainPct: 25,          // rain: speed reduced by this percent
  snowMaxMph: 15,       // snow: speed capped at this
  chainDelayMin: 45,    // chain control on route: fixed delay
  forestMph: 15,        // forest / OHV road speed
  trailMph: 2,          // hiking on a trail
  offTrailMph: 1,       // hiking off trail
  driveAdjustPct: 0,    // calibration of the routing engine's road times
  auto: true,           // estimate automatically when an area is drawn
  consent: false,       // user agreed to send start + destinations to the router
  base: null,           // { label, lat, lng } saved start, used when there is no device fix
};
const RESPONSE_SETTING_LIMITS = {
  loadMin: [0, 480], rainPct: [0, 90], snowMaxMph: [1, 70], chainDelayMin: [0, 480],
  forestMph: [1, 45], trailMph: [0.5, 6], offTrailMph: [0.25, 4], driveAdjustPct: [-50, 200],
};

// Clamp + default every setting. Anything unreadable falls back to the default.
function normalizeResponseSettings(raw) {
  const r = (raw && typeof raw === 'object') ? raw : {};
  const out = {};
  Object.keys(RESPONSE_SETTING_LIMITS).forEach(k => {
    const lim = RESPONSE_SETTING_LIMITS[k];
    const v = (r[k] === '' || r[k] == null) ? NaN : Number(r[k]);
    out[k] = Number.isFinite(v) ? Math.min(lim[1], Math.max(lim[0], v)) : DEFAULT_RESPONSE_SETTINGS[k];
  });
  out.auto = r.auto == null ? DEFAULT_RESPONSE_SETTINGS.auto : !!r.auto;
  out.consent = !!r.consent;
  const b = r.base;
  const num = v => (v == null || v === '') ? NaN : Number(v); // Number(null) is 0 = Null Island
  const blat = b ? num(b.lat) : NaN, blng = b ? num(b.lng) : NaN;
  out.base = (b && Number.isFinite(blat) && Number.isFinite(blng) && Math.abs(blat) <= 90 && Math.abs(blng) <= 180)
    ? { label: String(b.label || '').trim() || 'Saved base', lat: blat, lng: blng } : null;
  return out;
}

// --- Polyline geometry ([lat, lng] pairs) ---

// Google encoded polyline, precision 6 (Valhalla's shape format).
function decodePolyline6(str) {
  const out = [];
  if (typeof str !== 'string') return out;
  let i = 0, lat = 0, lng = 0;
  const next = () => {
    let b, shift = 0, result = 0;
    do {
      if (i >= str.length) return null;
      b = str.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return (result & 1) ? ~(result >> 1) : (result >> 1);
  };
  while (i < str.length) {
    const dLat = next(); if (dLat === null) break;
    const dLng = next(); if (dLng === null) break;
    lat += dLat; lng += dLng;
    out.push([lat / 1e6, lng / 1e6]);
  }
  return out;
}

// Cumulative distance (km) at every vertex; [0] for a single point, [] for none.
function polylineCumKm(coords) {
  const cum = [];
  (coords || []).forEach((p, i) => {
    cum.push(i === 0 ? 0 : cum[i - 1] + haversine(coords[i - 1][0], coords[i - 1][1], p[0], p[1]));
  });
  return cum;
}

function polylineLengthKm(coords) {
  const cum = polylineCumKm(coords);
  return cum.length ? cum[cum.length - 1] : 0;
}

// [lat, lng] at a distance along the line (clamped to its ends).
function pointAtKm(coords, cum, km) {
  if (!coords || !coords.length) return null;
  cum = cum || polylineCumKm(coords);
  if (km <= 0) return coords[0];
  const total = cum[cum.length - 1];
  if (km >= total) return coords[coords.length - 1];
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= km) lo = mid; else hi = mid; }
  const span = cum[hi] - cum[lo];
  const t = span > 0 ? (km - cum[lo]) / span : 0;
  return [coords[lo][0] + t * (coords[hi][0] - coords[lo][0]), coords[lo][1] + t * (coords[hi][1] - coords[lo][1])];
}

// Evenly spaced points along the line, always including both ends:
// [{ lat, lng, alongKm }]. Spacing widens when maxPts would be exceeded.
function samplePolyline(coords, stepKm, maxPts) {
  if (!coords || !coords.length) return [];
  const cum = polylineCumKm(coords);
  const total = cum[cum.length - 1];
  const mk = km => { const p = pointAtKm(coords, cum, km); return { lat: p[0], lng: p[1], alongKm: km }; };
  maxPts = Math.max(2, maxPts || 2);
  if (!(total > 0)) return [mk(0)];
  const n = Math.max(2, Math.min(maxPts, Math.ceil(total / Math.max(0.01, stepKm || total)) + 1));
  const out = [];
  for (let i = 0; i < n; i++) out.push(mk(total * i / (n - 1)));
  return out;
}

// Closest point of the line to (lat, lng): { distM, alongKm, index }.
function nearestOnPolyline(coords, lat, lng, cum) {
  if (!coords || !coords.length) return null;
  cum = cum || polylineCumKm(coords);
  const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.574;
  const X = p => (p[1] - lng) * kx, Y = p => (p[0] - lat) * ky;
  let best = { distM: Infinity, alongKm: 0, index: 0 };
  if (coords.length === 1) return { distM: Math.hypot(X(coords[0]), Y(coords[0])) * 1000, alongKm: 0, index: 0 };
  for (let i = 0; i + 1 < coords.length; i++) {
    const ax = X(coords[i]), ay = Y(coords[i]), bx = X(coords[i + 1]), by = Y(coords[i + 1]);
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? (-(ax * dx) - (ay * dy)) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d * 1000 < best.distM) best = { distM: d * 1000, alongKm: cum[i] + t * (cum[i + 1] - cum[i]), index: i };
  }
  return best;
}

function _respBearingDeg(a, b) {
  const y = (b[1] - a[1]) * Math.cos((a[0] + b[0]) / 2 * Math.PI / 180), x = b[0] - a[0];
  return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
}

// Fold several sample lists into one set of request points: a point within
// mergeKm of an earlier one reuses it (routes to neighbouring observers share
// most of their length). Returns { points:[{lat,lng}], maps:[[pointIndex…]…] }.
// At maxTotal the nearest existing point is reused instead of adding one.
function mergeSamplePoints(lists, mergeKm, maxTotal) {
  const points = [], maps = [];
  (lists || []).forEach(list => {
    const map = [];
    (list || []).forEach(s => {
      let bi = -1, bd = Infinity;
      points.forEach((p, i) => { const d = haversine(p.lat, p.lng, s.lat, s.lng); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0 && (bd <= mergeKm || points.length >= maxTotal)) map.push(bi);
      else { points.push({ lat: s.lat, lng: s.lng }); map.push(points.length - 1); }
    });
    maps.push(map);
  });
  return { points, maps };
}

// --- Valhalla adapters ---

const VALHALLA_UNPAVED_SURFACES = ['compacted', 'dirt', 'gravel', 'path', 'impassable'];

function classifyRoadKind(e) {
  e = e || {};
  const surface = String(e.surface || '').toLowerCase();
  if (e.unpaved === true || String(e.use || '').toLowerCase() === 'track' || VALHALLA_UNPAVED_SURFACES.indexOf(surface) >= 0) return 'forest';
  const rc = String(e.road_class || e.roadClass || '').toLowerCase();
  if (rc === 'motorway' || rc === 'trunk' || rc === 'primary' || rc === 'secondary') return 'highway';
  return 'local';
}

// Numbered-highway numbers named by a street-name list: "US 50", "CA 89",
// "I 80", "Highway 180", "Route 50", "SR-49" → [50, 89, 80, 180, 49]. Forest
// and county routes ("Forest Route 3", "County Road 12") do not match.
function highwayNumbersFromNames(names) {
  const out = [];
  (Array.isArray(names) ? names : [names]).forEach(n => {
    const m = String(n == null ? '' : n).trim().match(/^(?:I|US|CA|SR|State Route|State Highway|Highway|Hwy|Route|Interstate)[\s-]*(\d{1,3})\b/i);
    if (m && out.indexOf(Number(m[1])) < 0) out.push(Number(m[1]));
  });
  return out;
}

// Order-independent key for the highway numbers in a name list ("50,89").
function _hwyNumsKey(names) {
  return highwayNumbersFromNames(names).sort((a, b) => a - b).join(',');
}

// A Valhalla error body ({ error_code, error }) → { code, message, noRoad, noRoute }.
function valhallaError(json, status) {
  const code = json && json.error_code != null ? Number(json.error_code) : null;
  const text = (json && (json.error || json.status_message)) || '';
  return {
    code,
    noRoad: code === 171,                          // no suitable edges near location
    noRoute: code === 170 || code === 442,         // unreachable / no path found
    message: text ? String(text) : ('routing HTTP ' + (status || 'error')),
  };
}

// First leg of a /route answer → { shape, coords, km, sec, maneuvers[] }, or
// null when the body is not a usable route.
function valhallaRouteLeg(json) {
  const trip = json && json.trip;
  if (!trip || (trip.status != null && trip.status !== 0) || !Array.isArray(trip.legs) || !trip.legs.length) return null;
  const leg = trip.legs[0];
  if (!leg || typeof leg.shape !== 'string') return null;
  const coords = decodePolyline6(leg.shape);
  if (coords.length < 2) return null;
  const toKm = String(trip.units || '').toLowerCase().indexOf('mi') === 0 ? RESPONSE_KM_PER_MI : 1;
  const maneuvers = (leg.maneuvers || []).map(m => ({
    names: Array.isArray(m.street_names) ? m.street_names : [],
    km: (Number(m.length) || 0) * toKm, sec: Number(m.time) || 0,
    rough: m.rough === true, highway: m.highway === true,
    i0: Number(m.begin_shape_index) || 0, i1: Number(m.end_shape_index) || 0,
  })).filter(m => m.km > 0);
  const sum = leg.summary || trip.summary || {};
  const km = Number(sum.length) * toKm, sec = Number(sum.time);
  return {
    shape: leg.shape, coords,
    km: Number.isFinite(km) && km > 0 ? km : polylineLengthKm(coords),
    sec: Number.isFinite(sec) && sec > 0 ? sec : maneuvers.reduce((a, m) => a + m.sec, 0),
    maneuvers,
  };
}

// /trace_attributes answer → { coords, segments, km }. Consecutive edges of
// the same kind and name are merged. Free-flow time is length / edge speed
// (the sum is within seconds of the route's own time). Null when any edge
// cannot be timed — the caller then falls back to the maneuver list.
function valhallaEdgesToSegments(traceJson) {
  const edges = traceJson && Array.isArray(traceJson.edges) ? traceJson.edges : null;
  if (!edges || !edges.length || typeof traceJson.shape !== 'string') return null;
  const coords = decodePolyline6(traceJson.shape);
  if (coords.length < 2) return null;
  const toKm = String(traceJson.units || '').toLowerCase().indexOf('mi') === 0 ? RESPONSE_KM_PER_MI : 1;
  const segments = [];
  let km = 0;
  for (const e of edges) {
    const len = Number(e.length) * toKm, spd = Number(e.speed) * toKm;
    if (!Number.isFinite(len) || len < 0) return null;
    if (len === 0) continue;
    if (!(spd > 0)) return null;
    const kind = classifyRoadKind(e);
    const names = Array.isArray(e.names) ? e.names : [];
    const name = names[0] || '';
    const sec = len / spd * 3600;
    const last = segments[segments.length - 1];
    // Edges merge only when they carry the same highway NUMBERS. A merged
    // segment keeps the union of its edges' names, so merging "US 50" with
    // the short "US 50 / CA 89" concurrency put Highway 89 on the whole
    // 84 km of US 50 (measured, Placerville → Meyers) and every Highway 89
    // control near that drive then read as "may apply".
    if (last && last.kind === kind && last.name === name && _hwyNumsKey(last.names) === _hwyNumsKey(names)) {
      last.km += len; last.baseSec += sec; last.i1 = Number(e.end_shape_index) || last.i1;
      names.forEach(n => { if (last.names.indexOf(n) < 0) last.names.push(n); });
    } else {
      segments.push({ kind, km: len, baseSec: sec, name, names: names.slice(),
        i0: Number(e.begin_shape_index) || 0, i1: Number(e.end_shape_index) || 0,
        roadClass: e.road_class || null, surface: e.surface || null });
    }
    km += len;
  }
  return segments.length ? { coords, segments, km } : null;
}

// Fallback when per-edge surface is unavailable: one segment per maneuver.
// Valhalla flags a maneuver `rough` when ANY of its edges is unpaved, so the
// whole maneuver is treated as forest road — slower, never faster.
function valhallaManeuversToSegments(leg) {
  return ((leg && leg.maneuvers) || []).map(m => ({
    kind: m.rough ? 'forest' : ((m.highway || highwayNumbersFromNames(m.names).length) ? 'highway' : 'local'),
    km: m.km, baseSec: m.sec, name: m.names[0] || '', names: m.names.slice(),
    i0: m.i0, i1: m.i1, roadClass: null, surface: null,
  }));
}

function routeHighwayNumbers(segments) {
  const out = [];
  (segments || []).forEach(s => highwayNumbersFromNames(s.names || [s.name]).forEach(n => { if (out.indexOf(n) < 0) out.push(n); }));
  return out;
}

// --- Route weather ---

// Open-Meteo answers one location with an object and several with an array.
// → [{ timesMs, rain, showers, snowfall, snowDepth, code }] (n entries) or null.
function parseRouteWeather(json, n) {
  const arr = Array.isArray(json) ? json : ((json && typeof json === 'object' && !json.error) ? [json] : null);
  if (!arr || arr.length !== n) return null;
  const out = [];
  for (const o of arr) {
    const h = o && o.hourly;
    if (!h || !Array.isArray(h.time) || !h.time.length) return null;
    const timesMs = h.time.map(t => typeof t === 'number' ? t * 1000
      : Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(String(t)) ? t : t + 'Z'));
    if (timesMs.some(t => !Number.isFinite(t))) return null;
    out.push({ timesMs, rain: h.rain || [], showers: h.showers || [], snowfall: h.snowfall || [],
      snowDepth: h.snow_depth || [], code: h.weather_code || [] });
  }
  return out;
}

const _RESP_FREEZING_CODES = [56, 57, 66, 67];
const _RESP_SNOW_CODES = [71, 73, 75, 77, 85, 86];

// Conditions at one sample point at a time. { known:false } when the time is
// outside the forecast or the hour has no values — never assumed dry.
function routeConditionsAt(sample, atMs) {
  const t = sample && sample.timesMs;
  if (!t || !t.length || !Number.isFinite(atMs)) return { known: false };
  let bi = -1, bd = Infinity;
  for (let i = 0; i < t.length; i++) { const d = Math.abs(t[i] - atMs); if (d < bd) { bd = d; bi = i; } }
  if (bd > 90 * 60000) return { known: false };
  const num = a => { const v = a ? a[bi] : null; return (v == null || !Number.isFinite(Number(v))) ? null : Number(v); };
  const rain = num(sample.rain), showers = num(sample.showers), snowfall = num(sample.snowfall);
  const depth = num(sample.snowDepth), code = num(sample.code);
  if (rain == null && showers == null && snowfall == null && code == null) return { known: false };
  const snowing = (snowfall != null && snowfall >= RESPONSE_SNOWFALL_MIN_CM_H)
    || (code != null && (_RESP_FREEZING_CODES.indexOf(code) >= 0 || _RESP_SNOW_CODES.indexOf(code) >= 0));
  return {
    known: true,
    rain: ((rain || 0) + (showers || 0)) >= RESPONSE_RAIN_MIN_MM_H,
    snowing,
    snowOnGround: depth != null && depth >= RESPONSE_SNOW_DEPTH_MIN_M,
    depthKnown: depth != null,
  };
}

// Rain cuts the speed by a percent; falling snow caps it everywhere; snow on
// the ground caps it off the numbered highways. Rain first, then the cap.
function adjustSegmentMph(baseMph, cond, kind, settings) {
  let v = baseMph;
  if (!cond || !cond.known) return v;
  if (cond.rain) v *= (1 - settings.rainPct / 100);
  if (cond.snowing || (cond.snowOnGround && kind !== 'highway')) v = Math.min(v, settings.snowMaxMph);
  return Math.max(v, 0.5);
}

// Walk the segments in order from startMs (departure + loading), splitting
// each at the weather-sample boundaries and timing every piece at the speed
// its conditions allow AT THE HOUR THE VEHICLE REACHES IT.
function computeDriveEstimate(segments, wxSamples, startMs, settings) {
  const s = settings;
  const out = { roadMin: 0, forestMin: 0, roadMi: 0, forestMi: 0, baseRoadMin: 0, baseForestMin: 0,
    rainMi: 0, snowMi: 0, groundSnowMi: 0, unknownMi: 0, totalMi: 0, driveMin: 0,
    depthUnknown: false, wxKnown: false, endMs: startMs };
  const samples = (wxSamples || []).filter(x => x && Number.isFinite(x.alongKm)).slice().sort((a, b) => a.alongKm - b.alongKm);
  const bounds = [];
  for (let i = 0; i + 1 < samples.length; i++) bounds.push((samples[i].alongKm + samples[i + 1].alongKm) / 2);
  const zoneAt = km => { let z = 0; while (z < bounds.length && km >= bounds[z]) z++; return samples[z] || null; };
  const adj = 1 + (s.driveAdjustPct || 0) / 100;
  let along = 0, t = startMs;
  (segments || []).forEach(seg => {
    if (!seg || !(seg.km > 0)) return;
    const forest = seg.kind === 'forest';
    const engineMph = seg.baseSec > 0 ? (seg.km / RESPONSE_KM_PER_MI) / (seg.baseSec / 3600) : 25;
    const baseMph = forest ? s.forestMph : Math.max(1, engineMph / adj);
    const end = along + seg.km;
    const cuts = bounds.filter(b => b > along && b < end).concat([end]);
    let a = along;
    cuts.forEach(c => {
      const pieceKm = c - a;
      if (pieceKm <= 0) { a = c; return; }
      const cond = samples.length ? routeConditionsAt(zoneAt(a + pieceKm / 2), t) : { known: false };
      const mph = adjustSegmentMph(baseMph, cond, seg.kind, s);
      const mi = pieceKm / RESPONSE_KM_PER_MI;
      const min = mi / mph * 60, baseMin = mi / baseMph * 60;
      if (forest) { out.forestMin += min; out.forestMi += mi; out.baseForestMin += baseMin; }
      else { out.roadMin += min; out.roadMi += mi; out.baseRoadMin += baseMin; }
      if (!cond.known) out.unknownMi += mi;
      else {
        if (cond.rain) out.rainMi += mi;
        if (cond.snowing) out.snowMi += mi;
        else if (cond.snowOnGround && seg.kind !== 'highway') out.groundSnowMi += mi;
        if (cond.depthKnown === false) out.depthUnknown = true;
      }
      t += min * 60000;
      a = c;
    });
    along = end;
  });
  out.totalMi = out.roadMi + out.forestMi;
  out.driveMin = out.roadMin + out.forestMin;
  out.wxKnown = out.totalMi > 0 && out.unknownMi < 0.05;
  out.endMs = t;
  return out;
}

// --- Caltrans QuickMap (chain controls + closures) ---

function _qmText(s) {
  return String(s == null ? '' : s).replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'").replace(/\s+/g, ' ').trim();
}

// "11/18/2026 2:09pm" or "11/16/2026 17:06" → ms, read as Pacific Standard
// Time (the feed carries no zone; an hour of DST error is irrelevant to the
// day-scale staleness check this feeds).
function _qmTimeMs(s) {
  const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*([ap]m)?/i);
  if (!m) return null;
  let h = Number(m[4]);
  if (m[6]) { const pm = /p/i.test(m[6]); h = (h % 12) + (pm ? 12 : 0); }
  const ms = Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), h + 8, Number(m[5]));
  return Number.isFinite(ms) ? ms : null;
}

// QuickMap v2_cc.kml / v2_chin.kml → records, or NULL when the text is not a
// KML document at all (an undeployed proxy route answers with something else,
// and "zero placemarks" must only ever mean "none active").
//   kind: 'chain'   — R-1 / R-2 / R-3 chain control (passenger vehicles)
//         'truck'   — truck-only requirement (MIN / MAX / TTA …): listed, no delay
//         'closure' — full closure
//         'info'    — Caltrans highway information (closureLikely when its
//                     wording says a road or pass is closed)
function parseQuickmapKml(text) {
  if (typeof text !== 'string' || !/<kml[\s>]/i.test(text)) return null;
  const out = [];
  const re = /<Placemark[\s>][\s\S]*?<\/Placemark>/gi;
  let m;
  while ((m = re.exec(text))) {
    const pm = m[0];
    const cm = pm.match(/<coordinates>\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)/i);
    if (!cm) continue;
    const lng = Number(cm[1]), lat = Number(cm[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const style = ((pm.match(/<styleUrl>\s*#?([^<\s]+)/i) || [])[1] || '').toLowerCase();
    const title = _qmText((pm.match(/class="iw-title"[^>]*>([\s\S]*?)<\/h2>/i) || [])[1]);
    const rawLevel = ((pm.match(/Chain Control level\s*([A-Za-z0-9-]+)/i) || [])[1] || '').toUpperCase();
    const location = _qmText((pm.match(/<strong>\s*Location:\s*<\/strong>([^<]*)/i) || [])[1]);
    const effective = _qmText((pm.match(/<strong>\s*Effective from:\s*<\/strong>([^<]*)/i) || [])[1]);
    const up = pm.match(/Last updated:\s*<strong>([^<]*)<\/strong>\s*([^<]*)/i);
    const updated = up ? _qmText(up[1] + ' ' + up[2]) : '';
    const paras = [];
    const pre = /<p class="iw-text">([\s\S]*?)<\/p>/gi;
    let p;
    while ((p = pre.exec(pm))) { if (/<strong>/i.test(p[1])) continue; const t = _qmText(p[1]); if (t) paras.push(t); }
    const body = paras.join(' ');
    const isChain = /^R-?[123]\b/.test(rawLevel);
    let kind;
    if (style === 'full-closure') kind = 'closure';
    else if (style === 'chin') kind = 'info';
    else if (isChain) kind = 'chain';
    else if (rawLevel) kind = 'truck';
    else kind = 'info';
    const dir = (title.match(/^(North|South|East|West)bound\b/i) || [])[1] || null;
    const hn = title.match(/\b(?:Highway|Interstate|US|SR|State Route|Route|Hwy)\s*-?\s*(\d{1,3})\b/i);
    const closureWord = /\bclos(?:ed|ure)\b/i.test(title + ' ' + body);
    out.push({
      kind,
      level: isChain ? rawLevel.replace(/^R-?(\d).*/, 'R-$1') : (rawLevel || null),
      title, direction: dir ? dir.charAt(0).toUpperCase() : null,
      hwyNum: hn ? Number(hn[1]) : null,
      location, text: body, effective, updated, updatedMs: _qmTimeMs(updated),
      closureLikely: kind === 'info' && closureWord && !/\bramps?\b|rest areas?|\btrucks?\b|big rigs?/i.test(body),
      lat, lng,
    });
  }
  return out;
}

const _RESP_DIR_BEARING = { N: 0, E: 90, S: 180, W: 270 };

// The stretches of a route that run on a numbered highway:
// [{ num, fromKm, toKm }] in route order (consecutive segments of one number
// are one stretch; a highway with two numbers yields one stretch per number).
function routeHighwayStretches(segments) {
  const out = [];
  let along = 0, lastNumEnd = null;
  (segments || []).forEach(s => {
    const km = (s && s.km) || 0;
    const nums = highwayNumbersFromNames((s && (s.names || [s.name])) || []);
    nums.forEach(num => {
      const last = out.filter(x => x.num === num).pop();
      const gap = last ? along - last.toKm : Infinity;
      // A short UNNUMBERED piece (e.g. a bridge mapped without the highway
      // ref) between two pieces of the same highway does not end the
      // stretch — splitting there made mayApply read the bridge as the exit
      // and drop controls before it. Only when nothing numbered intervened.
      if (last && (Math.abs(gap) < 0.05 || (gap > 0 && gap <= 0.5 && last.toKm === lastNumEnd))) last.toKm = along + km;
      else out.push({ num, fromKm: along, toKm: along + km });
    });
    if (nums.length) lastNumEnd = along + km;
    along += km;
  });
  return out;
}

function _angleDiff(a, b) { let d = Math.abs(a - b) % 360; if (d > 180) d = 360 - d; return d; }

// Which Caltrans records concern a route. rel:
//   'onRoute'  — within RESPONSE_HAZARD_ON_ROUTE_M of the line (a directional
//                control facing the other way is dropped);
//   'mayApply' — on a highway the route uses, within RESPONSE_HAZARD_NEAR_KM,
//                and not beyond the point where the route LEAVES that highway.
//                A control point marks where the control STARTS, so a route
//                that joins the highway inside the controlled stretch is never
//                within 300 m of the point; one that has already turned off
//                before reaching it is not affected by it at all.
// `stretches` comes from routeHighwayStretches(segments).
function matchRouteHazards(records, coords, cum, stretches) {
  const out = [];
  if (!coords || coords.length < 2) return out;
  cum = cum || polylineCumKm(coords);
  const total = cum[cum.length - 1];
  const sts = stretches || [];
  const EDGE_KM = 0.3;
  // 'mayApply' test for a record whose nearest route point is at `along`.
  const mayApply = (r, along) => {
    if (r.hwyNum == null) return false;
    const mine = sts.filter(s => s.num === r.hwyNum);
    if (!mine.length) return false;
    // The stretch the nearest point belongs to (or the closest one).
    let st = mine[0], bd = Infinity;
    mine.forEach(s => { const d = along < s.fromKm ? s.fromKm - along : (along > s.toKm ? along - s.toKm : 0); if (d < bd) { bd = d; st = s; } });
    // Nearest point is where the route EXITS the highway: the record lies
    // beyond the exit, on a part of the highway this route never drives.
    if (along >= st.toKm - EDGE_KM && along > st.fromKm + EDGE_KM) return false;
    if (r.direction && (r.kind === 'chain' || r.kind === 'truck')) {
      const a = pointAtKm(coords, cum, st.fromKm), b = pointAtKm(coords, cum, st.toKm);
      if (_angleDiff(_respBearingDeg(a, b), _RESP_DIR_BEARING[r.direction]) > 120) return false;
    }
    return true;
  };
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  coords.forEach(p => { if (p[0] < minLat) minLat = p[0]; if (p[0] > maxLat) maxLat = p[0]; if (p[1] < minLng) minLng = p[1]; if (p[1] > maxLng) maxLng = p[1]; });
  const padLat = RESPONSE_HAZARD_NEAR_KM / 110.574;
  const padLng = RESPONSE_HAZARD_NEAR_KM / (111.32 * Math.max(0.2, Math.cos((minLat + maxLat) / 2 * Math.PI / 180)));
  (records || []).forEach(r => {
    if (!r || r.lat < minLat - padLat || r.lat > maxLat + padLat || r.lng < minLng - padLng || r.lng > maxLng + padLng) return;
    const n = nearestOnPolyline(coords, r.lat, r.lng, cum);
    if (!n) return;
    let rel = null;
    if (n.distM <= RESPONSE_HAZARD_ON_ROUTE_M) rel = 'onRoute';
    else if (n.distM <= RESPONSE_HAZARD_NEAR_KM * 1000 && mayApply(r, n.alongKm)) rel = 'mayApply';
    if (!rel) return;
    if (rel === 'onRoute' && r.direction && (r.kind === 'chain' || r.kind === 'truck')) {
      const a = pointAtKm(coords, cum, Math.max(0, n.alongKm - 0.5)), b = pointAtKm(coords, cum, Math.min(total, n.alongKm + 0.5));
      if (_angleDiff(_respBearingDeg(a, b), _RESP_DIR_BEARING[r.direction]) > 120) return; // faces the opposite direction of travel
    }
    out.push(Object.assign({}, r, { rel, distM: n.distM, alongKm: n.alongKm }));
  });
  out.sort((x, y) => x.alongKm - y.alongKm);
  return out;
}

// Group matches for the readout and the time model.
function summarizeRouteHazards(matches) {
  const pick = (test, rel) => (matches || []).filter(m => test(m) && m.rel === rel);
  const isClosure = m => m.kind === 'closure' || (m.kind === 'info' && m.closureLikely);
  const isChain = m => m.kind === 'chain';
  return {
    chainOn: pick(isChain, 'onRoute'), chainMay: pick(isChain, 'mayApply'),
    closedOn: pick(isClosure, 'onRoute'), closedMay: pick(isClosure, 'mayApply'),
    info: (matches || []).filter(m => m.kind === 'info' && !m.closureLikely),
    truck: (matches || []).filter(m => m.kind === 'truck'),
  };
}

// Newest "Last updated" stamp in a record set (null when none carries one).
function quickmapNewestUpdateMs(records) {
  let best = null;
  (records || []).forEach(r => { if (r && r.updatedMs != null && (best == null || r.updatedMs > best)) best = r.updatedMs; });
  return best;
}

// Coarse California outline ([lat, lng], generous offshore) — only to decide
// whether Caltrans data is applicable to a route at all.
const CA_OUTLINE_COARSE = [
  [42.01, -124.7], [42.01, -119.99], [38.99, -119.99], [34.95, -114.55], [34.2, -114.05], [32.6, -114.4],
  [32.45, -117.4], [33.3, -118.8], [34.3, -120.9], [36.2, -122.3], [37.9, -123.4], [40.3, -124.8],
];
function routeTouchesCalifornia(coords) {
  if (!coords || !coords.length) return false;
  const step = Math.max(1, Math.floor(coords.length / 200));
  for (let i = 0; i < coords.length; i += step) if (pointInPolygon(coords[i][0], coords[i][1], CA_OUTLINE_COARSE)) return true;
  const last = coords[coords.length - 1];
  return pointInPolygon(last[0], last[1], CA_OUTLINE_COARSE);
}

// --- USFS MVUM access flags ---

// "04/01-12/31" (one or several ranges; a range may wrap the new year) →
// 'open' | 'closed' on the given date, 'unknown' when nothing is parseable.
// `date`: a Date, or an ISO date-only 'YYYY-MM-DD' (read as that calendar
// day — `new Date('2026-04-01')` is UTC midnight, i.e. March 31 in the US).
// `timeZone` (IANA, the mission zone) picks the calendar day of a Date in
// that zone; without it the device's local day is used.
function mvumSeasonState(datesOpen, date, timeZone) {
  const s = String(datesOpen == null ? '' : datesOpen).trim();
  const iso = typeof date === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const d = iso ? null : (date instanceof Date ? date : new Date(date));
  if (!s || (!iso && isNaN(d.getTime()))) return 'unknown';
  let md = iso ? Number(iso[2]) * 100 + Number(iso[3]) : (d.getMonth() + 1) * 100 + d.getDate();
  if (!iso && timeZone) {
    try {
      const p = new Intl.DateTimeFormat('en-US', { timeZone, month: 'numeric', day: 'numeric' }).formatToParts(d);
      const g = t => Number((p.find(x => x.type === t) || {}).value);
      if (Number.isFinite(g('month')) && Number.isFinite(g('day'))) md = g('month') * 100 + g('day');
    } catch (_) { /* unknown zone: device-local day */ }
  }
  const re = /(\d{1,2})\/(\d{1,2})\s*-\s*(\d{1,2})\/(\d{1,2})/g;
  let m, any = false, open = false;
  while ((m = re.exec(s))) {
    any = true;
    const a = Number(m[1]) * 100 + Number(m[2]), b = Number(m[3]) * 100 + Number(m[4]);
    if (a <= b ? (md >= a && md <= b) : (md >= a || md <= b)) open = true;
  }
  return any ? (open ? 'open' : 'closed') : 'unknown';
}

// MVUM road / motorized-trail attributes → access flags. MVUM is a LEGAL
// designation, not road condition: "open" means motor vehicles are allowed,
// not that it is passable. opts.trail marks a feature of the MVUM TRAILS layer
// (a designated 4WD / OHV route — it carries no maintenance level).
//   closedNow       — at least one full-size vehicle class is designated and
//                     NONE of them is open on the date;
//   partlyRestricted — some class is closed while another is open (the data
//                     often lists passenger cars year-long and high-clearance
//                     vehicles seasonally on the same road).
function mvumAccessFlags(props, date, opts) {
  const lower = {};
  Object.keys(props || {}).forEach(k => { lower[k.toLowerCase()] = props[k]; });
  const get = k => { const v = lower[k]; return (v == null || String(v).trim() === '') ? null : v; };
  const cls = (key, datesKey) => {
    if (get(key) == null) return { designated: false, dates: null, state: 'not designated' };
    const dates = get(datesKey || (key + '_datesopen'));
    return { designated: true, dates: dates ? String(dates) : null, state: mvumSeasonState(dates, date, opts && opts.timeZone) };
  };
  const passenger = cls('passengervehicle'), highClear = cls('highclearancevehicle');
  const fourwd = cls('fourwd_gt50inches', 'fourwd_gt50_datesopen');
  const classes = [passenger, highClear, fourwd].filter(c => c.designated);
  const anyOpen = classes.some(c => c.state === 'open'), anyClosed = classes.some(c => c.state === 'closed');
  const ml = get('operationalmaintlevel') || get('oper_maint_level');
  const mlNum = ml != null ? parseInt(String(ml), 10) : NaN;
  const id = get('id'), name = get('name');
  const trail = !!(opts && opts.trail);
  return {
    id: id != null ? String(id) : null, name: name != null ? String(name) : null,
    label: [id, name].filter(v => v != null).join(' ') || (trail ? 'MVUM trail' : 'MVUM road'),
    trail,
    maintLevel: ml != null ? String(ml) : null,
    surface: get('surfacetype') || get('surface_type') || null,
    seasonal: /seasonal/i.test(String(get('seasonal') || '')),
    highClearance: trail || mlNum === 1 || mlNum === 2 || (!passenger.designated && (highClear.designated || fourwd.designated)),
    passenger, highClear, fourwd,
    closedNow: anyClosed && !anyOpen,
    partlyRestricted: anyClosed && anyOpen,
    datesOpen: (classes.find(c => c.state === 'closed') || highClear.designated && highClear || fourwd.designated && fourwd || passenger).dates || null,
  };
}

function _geojsonLines(geometry) {
  if (!geometry || !geometry.coordinates) return [];
  if (geometry.type === 'LineString') return [geometry.coordinates];
  if (geometry.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

// Which MVUM roads the forest part of a route runs along. Every shape vertex
// of the forest segments (thinned to 300) is matched to the nearest MVUM line
// within RESPONSE_MVUM_TOL_M. A feature flagged `__mvumTrail` comes from the
// MVUM trails layer. Returns { roads:[{ flags, hits }], sampled, matched } —
// `matched` counts the vertices on the listed roads, so `matched < sampled`
// means part of the forest leg is not an MVUM route (county, private, or
// outside a National Forest).
function matchMvumRoads(features, coords, segments, date, timeZone) {
  const pts = [];
  (segments || []).forEach(s => {
    if (!s || s.kind !== 'forest') return;
    for (let i = Math.max(0, s.i0 | 0); i <= Math.min((coords || []).length - 1, s.i1 | 0); i++) pts.push(coords[i]);
  });
  const step = Math.max(1, Math.ceil(pts.length / 300));
  const sample = pts.filter((_, i) => i % step === 0);
  const feats = (features || []).map(f => {
    const lines = _geojsonLines(f && f.geometry).map(l => l.map(c => [c[1], c[0]]));
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    lines.forEach(l => l.forEach(p => { if (p[0] < minLat) minLat = p[0]; if (p[0] > maxLat) maxLat = p[0]; if (p[1] < minLng) minLng = p[1]; if (p[1] > maxLng) maxLng = p[1]; }));
    return { f, lines, minLat, maxLat, minLng, maxLng, hits: 0 };
  }).filter(x => x.lines.length);
  const pad = RESPONSE_MVUM_TOL_M / 111000 * 1.5;
  let matched = 0;
  sample.forEach(p => {
    let best = null, bd = RESPONSE_MVUM_TOL_M;
    feats.forEach(x => {
      if (p[0] < x.minLat - pad || p[0] > x.maxLat + pad || p[1] < x.minLng - pad * 1.4 || p[1] > x.maxLng + pad * 1.4) return;
      x.lines.forEach(l => { const n = nearestOnPolyline(l, p[0], p[1], l.map(() => 0)); if (n && n.distM <= bd) { bd = n.distM; best = x; } });
    });
    if (best) { best.hits++; matched++; }
  });
  // A road counts only when the route runs ALONG it — a few vertices at a
  // junction (measured: 3 of 94 at the Wrights Lake road end) do not.
  const need = Math.max(sample.length >= 4 ? 2 : 1, Math.ceil(sample.length * 0.05));
  const roads = feats.filter(x => x.hits >= need).sort((a, b) => b.hits - a.hits)
    .map(x => ({ flags: mvumAccessFlags(x.f.properties || {}, date, { trail: !!x.f.__mvumTrail, timeZone }), hits: x.hits }));
  const onRoads = roads.reduce((a, r) => a + r.hits, 0);
  return { roads, sampled: sample.length, matched: onRoads };
}

// --- Hike-in ---

// Total climb (m) along an elevation profile: the sum of the rises.
function ascentFromElevations(elevsM) {
  // A missing sample (null / '' / NaN) is skipped — Number(null) is 0, which
  // turned one gap at 2,000 m into a 2,000 m phantom climb. Rises are measured
  // between consecutive VALID samples.
  let up = 0, prev = null;
  for (const v of (elevsM || [])) {
    if (v == null || v === '' || !Number.isFinite(Number(v))) continue;
    const b = Number(v);
    if (prev != null && b > prev) up += b - prev;
    prev = b;
  }
  return up;
}

// h: { trailKm, offTrailKm, ascentM (null = unknown → flat) } → minutes.
function hikeTimeMin(h, settings) {
  if (!h) return null;
  const trailMin = (h.trailKm || 0) / RESPONSE_KM_PER_MI / settings.trailMph * 60;
  const offMin = (h.offTrailKm || 0) / RESPONSE_KM_PER_MI / settings.offTrailMph * 60;
  const ascentMin = h.ascentM != null ? (h.ascentM * 3.28084 / 1000) * RESPONSE_ASCENT_MIN_PER_1000FT : 0;
  return trailMin + offMin + ascentMin;
}

// A routed trail leg is only used when it is faster than walking straight
// from the road end (the router can return a long detour whose far end is
// still nowhere near the observer). gapKm = straight line road end → observer.
function chooseHikePlan(gapKm, routed, settings) {
  const direct = { mode: 'direct', trailKm: 0, offTrailKm: gapKm };
  if (!routed || !(routed.trailKm > 0)) return direct;
  const viaTrail = { mode: 'trail', trailKm: routed.trailKm, offTrailKm: routed.offTrailKm || 0 };
  return hikeTimeMin(viaTrail, settings) <= hikeTimeMin(direct, settings) ? viaTrail : direct;
}

// --- Readout ---

function formatDurationMin(min) {
  if (min == null || !Number.isFinite(min)) return '--';
  const m = Math.max(0, Math.round(min));
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

function formatMilesKm(km) {
  if (km == null || !Number.isFinite(km)) return '--';
  const mi = km / RESPONSE_KM_PER_MI;
  return (mi < 10 ? mi.toFixed(1) : String(Math.round(mi))) + ' mi';
}

// Roll one destination's parts into a total.
// d: { routeStatus:'ok'|'cached'|'error'|'noroad', est (computeDriveEstimate
//      result or null), hikeMin (null = no hike leg), hikeDegraded,
//      chain: { status:'ok'|'unverified'|'na', on, may, closedOn, closedMay },
//      surfaceDetail, accessClosed }
// A chain control ON the route adds the delay to the total; one that only MAY
// apply is reported beside it (chainMayMin), never folded in. A closure adds
// no time: `closed` is set and the total reads as "if open".
function summarizeResponseDest(d, settings) {
  d = d || {};
  const chain = d.chain || { status: 'unverified', on: 0, may: 0, closedOn: 0, closedMay: 0 };
  const out = { ok: false, loadMin: settings.loadMin, roadMin: null, forestMin: null, hikeMin: d.hikeMin != null ? d.hikeMin : null,
    chainMin: 0, chainMayMin: 0, totalMin: null, closed: false, closedMay: false, level: 'red' };
  if (!d.est || d.routeStatus === 'error' || d.routeStatus === 'noroad') return out;
  out.ok = true;
  out.roadMin = d.est.roadMin; out.forestMin = d.est.forestMin;
  if (chain.on > 0) out.chainMin = settings.chainDelayMin;
  else if (chain.may > 0) out.chainMayMin = settings.chainDelayMin;
  out.closed = chain.closedOn > 0;
  out.closedMay = !out.closed && chain.closedMay > 0;
  out.totalMin = out.loadMin + out.roadMin + out.forestMin + out.chainMin + (out.hikeMin || 0);
  const weatherHit = (d.est.rainMi + d.est.snowMi + d.est.groundSnowMi) > 0.05;
  if (out.closed) out.level = 'red';
  else if (d.routeStatus === 'cached' || !d.est.wxKnown || chain.status === 'unverified' || out.chainMin > 0 || out.chainMayMin > 0
    || chain.on > 0 || chain.may > 0 // an active control is never green, even with a 0-min delay setting
    || out.closedMay || weatherHit || d.hikeDegraded || d.surfaceDetail === false || d.accessClosed) out.level = 'amber';
  else out.level = 'green';
  return out;
}

// "load 30 + road 52 + forest road 18 + chain control 45 + hike 12 min"
function responseBreakdownText(sum) {
  if (!sum || !sum.ok) return '';
  const parts = [];
  const r = v => Math.round(v);
  if (sum.loadMin > 0) parts.push('load ' + r(sum.loadMin));
  parts.push('road ' + r(sum.roadMin));
  if (sum.forestMin > 0.5) parts.push('forest road ' + r(sum.forestMin));
  if (sum.chainMin > 0) parts.push('chain control ' + r(sum.chainMin));
  if (sum.hikeMin != null && sum.hikeMin > 0.5) parts.push('hike ' + r(sum.hikeMin));
  return parts.join(' + ') + ' min';
}

// Memo / cache key for one routed leg. The start is rounded to ~110 m so a
// parked responder's GPS jitter does not re-route; the destination to ~1 m.
function responseRouteKey(mode, from, to) {
  return `${mode}|${(+from.lat).toFixed(3)},${(+from.lng).toFixed(3)}|${(+to.lat).toFixed(5)},${(+to.lng).toFixed(5)}`;
}

// ============================================================
// WEATHER RADAR PALETTE (RainViewer tile recolor)
// ============================================================
// Since 2026-01-01 the public RainViewer API serves ONE color scheme,
// "Universal Blue" (ID 2): the {color} field of the tile URL is ignored and
// every request comes back in scheme 2. That scheme draws light rain in blue
// (#88ddee at 15 dBZ) and light snow in near-identical pale blue (#9fdfff), so
// the rain/snow line is hard to see. Every pixel of a tile is an exact entry of
// RainViewer's published table (rainviewer.com/files/rainviewer_api_colors_table.csv),
// smoothing included, so a tile decodes back to (rain|snow, dBZ) without loss
// and can be repainted in any palette. The tables below are that CSV's
// Universal Blue rain and snow columns for -10..95 dBZ (all lower values are
// transparent), as RRGGBBAA hex.
const RV_UB_RAIN = (
  '63615914 66635a19 69665c1e 6c685d24 6f6b5f29 726e612e 75706234 78736439 7c75653e 7f786744 ' +
  '827b6949 857d6a4e 88806c54 8b826d59 8e856f5e 92887164 9e93756e aa9e7978 b6a97e82 c2b4828c ' +
  'cec08796 d2c48ba0 d6c88faa dacc93b4 ded097be 88ddeeff 6cd1ebff 51c5e8ff 36bae5ff 1baee2ff ' +
  '00a3e0ff 009ad5ff 0091caff 0088bfff 007fb4ff 0077aaff 0070a3ff 00699cff 006295ff 005b8eff ' +
  '005588ff 005180ff 004e78ff 004a70ff 004768ff ffee00ff ffe000ff ffd200ff ffc500ff ffb700ff ' +
  'ffaa00ff ff9f00ff ff9500ff ff8b00ff ff8100ff ff4400ff f23600ff e62800ff d91b00ff cd0d00ff ' +
  'c10000ff a80000ff 8f0000ff 760000ff 5d0000ff ffaaffff ff9fffff ff95ffff ff8bffff ff81ffff ' +
  'ff77ffff ff6cffff ff62ffff ff58ffff ff4effff ffffffff ffffffff ffffffff ffffffff ffffffff ' +
  'ffffffff ffffffff ffffffff ffffffff ffffffff 00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff ' +
  '00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff ' +
  '00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff 00ff00ff'
).split(' ');
const RV_UB_SNOW = (
  'cfffff00 ceffff0c cdffff19 ccffff26 cbffff33 cbffff3f caffff4c c9ffff59 c8ffff66 c7ffff72 ' +
  'c7ffff7f c6ffff8c c5ffff99 c4ffffa5 c3ffffb2 c3ffffbf c2ffffcc c1ffffd8 c0ffffe5 bffffff2 ' +
  'bfffffff b8f8ffff b2f2ffff abebffff a5e5ffff 9fdfffff 98d8ffff 92d2ffff 8bcbffff 85c5ffff ' +
  '7fbfffff 78b8ffff 72b2ffff 6babffff 65a5ffff 5f9fffff 5b9bffff 5898ffff 5595ffff 5292ffff ' +
  '4f8fffff 4b8bffff 4888ffff 4585ffff 4282ffff 3f7fffff 3b7bffff 3878ffff 3575ffff 3272ffff ' +
  '2f6fffff 2b6bffff 2868ffff 2565ffff 2262ffff 1f5fffff 1b5bffff 1858ffff 1555ffff 1252ffff ' +
  '0f4fffff 0c4bffff 0948ffff 0645ffff 0242ffff 003fffff 003bffff 0038ffff 0035ffff 0032ffff ' +
  '002fffff 002bffff 0028ffff 0025ffff 0022ffff 001fffff 001bffff 0018ffff 0015ffff 0012ffff ' +
  '000fffff 000cffff 0009ffff 0006ffff 0002ffff 0000ffff 0000ffff 0000ffff 0000ffff 0000ffff ' +
  '0000ffff 0000ffff 0000ffff 0000ffff 0000ffff 0000ffff 0000ffff 0000ffff 0000ffff 0000ffff ' +
  '0000ffff 0000ffff 0000ffff 0000ffff 0000ffff 0000ffff'
).split(' ');
const RV_UB_MIN_DBZ = -10;

// Tile URL template for one RainViewer frame path ("/v2/radar/<id>"). 256 px
// tiles, color scheme 2 (the only one served), smoothing on, snow on (the
// rain/snow split is what the recolor keys off).
function rainViewerTileUrl(path) {
  return `https://tilecache.rainviewer.com${path}/256/{z}/{x}/{y}/2/1_1.png`;
}

// Classic palette, rain: green for light rain (as on most TV and consumer
// radar), NWS reflectivity colors from yellow up. Stops are [dBZ, RRGGBB],
// interpolated linearly; adjacent dBZ stops make a hard step. Below 15 dBZ the
// returns (drizzle, virga, clutter) keep RainViewer's fade-in transparency.
const RADAR_CLASSIC_RAIN = [
  [-10, '9be89b'], [14, '9be89b'],
  [15, '8fef8f'], [20, '00e000'], [25, '00c000'], [30, '009000'], [34, '007000'],
  [35, 'ffff00'], [40, 'e7c000'], [45, 'ff9000'],
  [50, 'ff0000'], [55, 'd60000'], [60, 'c00000'],
  [65, 'ff00ff'], [70, '9955c9'], [75, 'ffffff'], [95, 'ffffff'],
];

// Palettes offered in Config. rain/snow: stop list, or null to keep
// RainViewer's own color for that kind. A palette with both null is drawn as
// served by the source (no pixel work): RainViewer's Universal Blue, or NWS's
// standard reflectivity colors.
const RADAR_PALETTES = {
  classic: { label: 'Classic: green rain, blue snow', rain: RADAR_CLASSIC_RAIN, snow: null },
  served: { label: 'As served by the radar source', rain: null, snow: null },
};
const RADAR_PALETTE_DEFAULT = 'classic';

function normalizeRadarPalette(name) {
  if (name === 'universal') return 'served'; // saved by 2026.11.20-a
  return Object.prototype.hasOwnProperty.call(RADAR_PALETTES, name) ? name : RADAR_PALETTE_DEFAULT;
}

function radarPaletteIsIdentity(name) {
  const p = RADAR_PALETTES[normalizeRadarPalette(name)];
  return !p.rain && !p.snow;
}

function _rvHexRgba(h) {
  const n = parseInt(h, 16);
  return h.length === 8
    ? [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
    : [(n >>> 16) & 255, (n >>> 8) & 255, n & 255, 255];
}

function _rvPack(c) { return ((c[0] << 24) | (c[1] << 16) | (c[2] << 8) | c[3]) >>> 0; }

// RainViewer's own Universal Blue color for (kind, dBZ) as [r,g,b,a];
// transparent outside -10..95.
function rainViewerSourceRgba(kind, dbz) {
  const t = kind === 'snow' ? RV_UB_SNOW : RV_UB_RAIN;
  const i = Math.round(dbz) - RV_UB_MIN_DBZ;
  return (i >= 0 && i < t.length) ? _rvHexRgba(t[i]) : [0, 0, 0, 0];
}

// Every table color → { kind, dbz }. Colors repeat across dBZ (white 65-74,
// etc.): the lowest dBZ wins. No color appears in both the rain and snow
// columns (checked by the unit tests).
let _rvDecodeMap = null;
let _rvEntries = null;
function _rvDecodeTable() {
  if (_rvDecodeMap) return _rvDecodeMap;
  const map = new Map();
  const entries = [];
  [['rain', RV_UB_RAIN], ['snow', RV_UB_SNOW]].forEach(([kind, t]) => {
    t.forEach((h, i) => {
      const c = _rvHexRgba(h);
      if (c[3] === 0) return;
      const key = _rvPack(c);
      if (!map.has(key)) map.set(key, { kind, dbz: i + RV_UB_MIN_DBZ });
      entries.push({ c, kind, dbz: i + RV_UB_MIN_DBZ });
    });
  });
  _rvDecodeMap = map;
  _rvEntries = entries;
  return map;
}

// Decode one tile pixel to { kind: 'rain'|'snow', dbz } or null (transparent,
// or not a RainViewer color). Opaque pixels must match exactly. A canvas stores
// colors premultiplied by alpha, so the color channels of a translucent pixel
// read back through getImageData can be off by about 255/alpha; alpha itself
// is exact. Translucent pixels therefore match the nearest table color with the
// same alpha, within that rounding error.
function decodeRainViewerColor(r, g, b, a) {
  if (!a) return null;
  const map = _rvDecodeTable();
  const exact = map.get(_rvPack([r, g, b, a]));
  if (exact) return exact;
  if (a === 255) return null;
  const tol = Math.max(2, Math.ceil(255 / a));
  let best = null, bestD = Infinity;
  for (const e of _rvEntries) {
    if (Math.abs(e.c[3] - a) > 1) continue;
    const dr = Math.abs(e.c[0] - r), dg = Math.abs(e.c[1] - g), db = Math.abs(e.c[2] - b);
    if (dr > tol || dg > tol || db > tol) continue;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestD) { bestD = d; best = e; }
  }
  return best ? { kind: best.kind, dbz: best.dbz } : null;
}

// Palette color for (kind, dBZ) as [r,g,b,a].
function radarPaletteRgba(name, kind, dbz) {
  const p = RADAR_PALETTES[normalizeRadarPalette(name)];
  const stops = kind === 'snow' ? p.snow : p.rain;
  const src = rainViewerSourceRgba(kind, dbz);
  if (!stops) return src;
  if (src[3] === 0) return src;
  let rgb;
  if (dbz <= stops[0][0]) rgb = _rvHexRgba(stops[0][1]);
  else if (dbz >= stops[stops.length - 1][0]) rgb = _rvHexRgba(stops[stops.length - 1][1]);
  else {
    let k = 0;
    while (stops[k + 1][0] < dbz) k++;
    const [d0, h0] = stops[k], [d1, h1] = stops[k + 1];
    const t = (dbz - d0) / (d1 - d0);
    const c0 = _rvHexRgba(h0), c1 = _rvHexRgba(h1);
    rgb = [0, 1, 2].map(j => Math.round(c0[j] + (c1[j] - c0[j]) * t));
  }
  // Faint returns keep RainViewer's fade-in alpha; everything else is opaque.
  return [rgb[0], rgb[1], rgb[2], dbz < 15 ? src[3] : 255];
}

// Lookup table that repaints RainViewer pixels in palette `name`, or null when
// the palette is drawn as served. Built from the exact table colors; the
// translucent near-misses (see decodeRainViewerColor) are resolved on first
// sight and memoized in `map`.
function buildRadarRecolorLut(name) {
  const pal = normalizeRadarPalette(name);
  if (radarPaletteIsIdentity(pal)) return null;
  const map = new Map();
  _rvDecodeTable().forEach((v, key) => map.set(key, _rvPack(radarPaletteRgba(pal, v.kind, v.dbz))));
  return { palette: pal, map };
}

const RADAR_LUT_MEMO_MAX = 20000;
// A tile with more unknown (non-RainViewer) colored pixels than this share is
// left exactly as served: RainViewer has changed its palette and a part-recolored
// tile would mislead more than an unrecolored one.
const RADAR_UNKNOWN_MAX_FRAC = 0.02;

// Repaint RGBA pixel data (a getImageData buffer) in place with `lut`.
// Returns { colored, unknown, recolored } — colored = non-transparent pixels,
// unknown = those that are not RainViewer colors, recolored = whether the
// buffer was changed.
function recolorRadarPixels(data, lut) {
  const out = { colored: 0, unknown: 0, recolored: false };
  if (!data || !lut) return out;
  const map = lut.map;
  const len = data.length;
  const resolved = new Uint32Array(len >> 2);
  const isSet = new Uint8Array(len >> 2);
  let lastKey = -1, lastVal;
  for (let i = 0, p = 0; i < len; i += 4, p++) {
    const a = data[i + 3];
    if (a === 0) continue;
    out.colored++;
    const key = ((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | a) >>> 0;
    let val;
    if (key === lastKey) val = lastVal;
    else {
      val = map.get(key);
      if (val === undefined) {
        const dec = decodeRainViewerColor(data[i], data[i + 1], data[i + 2], a);
        val = dec ? _rvPack(radarPaletteRgba(lut.palette, dec.kind, dec.dbz)) : null;
        if (map.size < RADAR_LUT_MEMO_MAX) map.set(key, val);
      }
      lastKey = key; lastVal = val;
    }
    if (val == null) { out.unknown++; continue; }
    resolved[p] = val; isSet[p] = 1;
  }
  if (out.colored === 0 || out.unknown > out.colored * RADAR_UNKNOWN_MAX_FRAC) return out;
  for (let i = 0, p = 0; i < len; i += 4, p++) {
    if (!isSet[p]) continue;
    const v = resolved[p];
    data[i] = v >>> 24; data[i + 1] = (v >>> 16) & 255; data[i + 2] = (v >>> 8) & 255; data[i + 3] = v & 255;
  }
  out.recolored = true;
  return out;
}

// CSS linear-gradient for the radar legend: kind 'rain' runs 15-75 dBZ, 'snow'
// 10-50 dBZ (light → heavy, left to right). source 'nws' with the as-served
// palette shows NWS's reflectivity colors (it has no separate snow colors).
function radarLegendGradient(name, kind, source) {
  const [lo, hi] = kind === 'snow' ? [10, 50] : [15, 75];
  const nwsServed = source === 'nws' && radarPaletteIsIdentity(name);
  const steps = 12;
  const parts = [];
  for (let s = 0; s <= steps; s++) {
    const dbz = Math.round(lo + (hi - lo) * s / steps);
    const c = nwsServed ? nwsReflectivityRgb(dbz) : radarPaletteRgba(name, kind, dbz);
    parts.push(`rgb(${c[0]},${c[1]},${c[2]}) ${Math.round(100 * s / steps)}%`);
  }
  return `linear-gradient(to right, ${parts.join(', ')})`;
}

// ============================================================
// NWS RADAR (NOAA MRMS, via the NWS GeoServer behind radar.weather.gov)
// ============================================================
// US radar comes from NOAA's Multi-Radar/Multi-Sensor (MRMS) mosaic, served
// as time-enabled WMS layers per region: <region>_bref_qcd (quality-controlled
// base reflectivity, 1 km, new image every ~2 min) and <region>_pcpn_typ
// (MRMS surface precipitation type). Public domain, no key, CORS open.
// RainViewer stays the source outside these regions and whenever NWS fails.
//
// Both layers are served as pre-colored RGB images (no raw dBZ). The
// reflectivity colors up to ~37 dBZ follow NWS's published legend exactly, so
// they decode back to dBZ; above that (yellow → red → magenta) the legend is
// only approximate, and those pixels are recognised by hue and kept as served.
const NWS_RADAR_WMS = 'https://opengeo.ncep.noaa.gov/geoserver';

// Each region's layer extent (EX_GeographicBoundingBox from GetCapabilities).
// CONUS is listed first: it overlaps the Caribbean box over Florida/the Gulf.
const NWS_RADAR_REGIONS = [
  { id: 'conus', west: -130, east: -60, south: 20, north: 55 },
  { id: 'alaska', west: -176, east: -126, south: 50, north: 72 },
  { id: 'hawaii', west: -164, east: -151, south: 15, north: 26 },
  { id: 'carib', west: -90, east: -60, south: 10, north: 25 },
  { id: 'guam', west: 140, east: 150, south: 9, north: 18 },
];

// NWS region whose radar covers (lat, lng), or null (→ RainViewer).
function nwsRadarRegionFor(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const r = NWS_RADAR_REGIONS.find(g => lng >= g.west && lng <= g.east && lat >= g.south && lat <= g.north);
  return r ? r.id : null;
}

function nwsRadarCapabilitiesUrl(region) {
  return `${NWS_RADAR_WMS}/${region}/ows?service=WMS&version=1.3.0&request=GetCapabilities`;
}

// WMS GetMap for one layer ('bref_qcd' | 'pcpn_typ') at one time, EPSG:3857.
// bbox: [minX, minY, maxX, maxY], or a template token such as MapLibre's
// '{bbox-epsg-3857}'.
function nwsRadarGetMapUrl(region, layer, timeIso, bbox, width, height) {
  const name = `${region}_${layer}`;
  const bb = typeof bbox === 'string' ? bbox : bbox.map(v => v.toFixed(1)).join(',');
  return `${NWS_RADAR_WMS}/${region}/${name}/ows?service=WMS&version=1.1.1&request=GetMap` +
    `&layers=${name}&styles=&format=image/png&transparent=true&srs=EPSG:3857` +
    `&bbox=${bb}&width=${width}&height=${height}` +
    `&time=${encodeURIComponent(timeIso)}`;
}

// The time values a WMS GetCapabilities document lists for one layer (ISO
// strings, as served). Regex-based so it runs the same in the browser and Node.
function parseWmsTimeDimension(xml, layerName) {
  if (typeof xml !== 'string') return [];
  const at = xml.indexOf(`<Name>${layerName}</Name>`);
  if (at < 0) return [];
  const rest = xml.slice(at);
  const next = rest.indexOf('<Layer', 1);
  const scope = next > 0 ? rest.slice(0, next) : rest;
  const m = /<Dimension[^>]*name="time"[^>]*>([^<]*)<\/Dimension>/.exec(scope);
  if (!m) return [];
  return m[1].split(',').map(s => s.trim()).filter(s => Number.isFinite(Date.parse(s)));
}

const NWS_RADAR_FRAME_STEP_MIN = 10;   // animation spacing (RainViewer's cadence)
const NWS_RADAR_FRAME_COUNT = 13;      // → the last 2 hours
const NWS_RADAR_PAIR_TOL_S = 180;      // reflectivity ↔ precip type / step target
const NWS_RADAR_MAX_AGE_MIN = 30;      // newer than this or it's treated as down

// Pick animation frames from the reflectivity times: the newest image, then
// one per NWS_RADAR_FRAME_STEP_MIN back, each paired with the precip-type
// image nearest in time (typeTime null when none is within tolerance).
// Returns oldest → newest: [{ time (unix s), brefTime, typeTime }].
function selectNwsRadarFrames(brefTimes, typeTimes, opts) {
  const o = Object.assign({ step: NWS_RADAR_FRAME_STEP_MIN, count: NWS_RADAR_FRAME_COUNT, tol: NWS_RADAR_PAIR_TOL_S }, opts || {});
  const sec = s => Date.parse(s) / 1000;
  const bref = (brefTimes || []).map(s => ({ s, t: sec(s) })).filter(x => Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
  const types = (typeTimes || []).map(s => ({ s, t: sec(s) })).filter(x => Number.isFinite(x.t));
  if (!bref.length) return [];
  const nearest = (list, t) => {
    let best = null;
    for (const x of list) if (!best || Math.abs(x.t - t) < Math.abs(best.t - t)) best = x;
    return best && Math.abs(best.t - t) <= o.tol ? best : null;
  };
  const newest = bref[bref.length - 1].t;
  const out = [], used = new Set();
  for (let k = 0; k < o.count; k++) {
    const b = k === 0 ? bref[bref.length - 1] : nearest(bref, newest - k * o.step * 60);
    if (!b || used.has(b.s)) continue;
    used.add(b.s);
    const ty = nearest(types, b.t);
    out.push({ time: Math.round(b.t), brefTime: b.s, typeTime: ty ? ty.s : null });
  }
  return out.reverse();
}

// Web-Mercator (EPSG:3857) bounds of XYZ tile z/x/y: [minX, minY, maxX, maxY].
function tileBbox3857(z, x, y) {
  const R = 20037508.342789244, size = 2 * R / Math.pow(2, z);
  return [-R + x * size, R - (y + 1) * size, -R + (x + 1) * size, R - y * size];
}

// Pixels of precip-type context to fetch around a tile so type can be filled
// in from up to NWS_TYPE_FILL_M away (see recolorNwsPixels), across tile edges.
const NWS_TYPE_FILL_M = 5000;
function nwsTypeBufferPx(z, y, tileSize) {
  const R = 20037508.342789244;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / Math.pow(2, z)))) * 180 / Math.PI;
  const groundPx = (2 * R / Math.pow(2, z) / (tileSize || 256)) * Math.cos(lat * Math.PI / 180);
  return Math.max(1, Math.min(32, Math.ceil(NWS_TYPE_FILL_M / groundPx)));
}

// NWS precip-type legend colors (MRMS PrecipFlag classes). S is snow; every
// other class is liquid (WS warm stratiform, CS cool stratiform, C convective,
// H hail, ST/CT tropical mixes). No class for sleet or freezing rain.
const NWS_PTYPE_COLORS = {
  '0450a4': 'WS', 'c8c8c8': 'S', 'ff3232': 'C', '960096': 'H', '6effff': 'CS', '00f900': 'ST', '009700': 'CT',
};
const _nwsPtypeByKey = new Map(Object.entries(NWS_PTYPE_COLORS).map(([h, c]) => [parseInt(h, 16), c]));

function decodeNwsPrecipType(r, g, b, a) {
  if (!a) return null;
  return _nwsPtypeByKey.get((r << 16) | (g << 8) | b) || null;
}

// NWS reflectivity legend, one color per 0.2 dBZ from -27.4 to 36.6 dBZ
// (sampled from the layer's GetLegendGraphic; dBZ = i * 0.2 - 27.4).
const NWS_BREF_RAMP = (
  '8d817f 8d827d 8e827b 8e837a 8e8478 8f8476 8f8574 908672 908670 90876f 91876d 91886b 918969 928a68 ' +
  '928a66 938b64 938b62 938c60 938d5e 948d5d 948e5b 958f59 958f57 959056 959054 969254 979356 999458 ' +
  '9a9559 9b975c 9c985d 9d9a5f 9e9b61 9f9c63 a09d65 a29f67 a3a069 a4a16b a5a36d a6a46f a7a570 a8a773 ' +
  'a9a874 aba976 acaa78 adac7a aead7c afaf7e b0b080 b1b182 b2b284 b4b486 b5b588 b6b78a b7b88c b9b98e ' +
  'babb8f bcbc92 bdbd93 bebf96 bfc097 c1c299 c2c39b c3c49d c4c59f c6c7a1 c7c8a3 c8caa5 c9cba7 cbcca9 ' +
  'ccceab cecfad ced0af d0d2b1 d1d3b3 d1d3b4 d0d2b4 cfd1b4 cdd0b4 cccfb4 cacdb4 c9ccb4 c8cbb4 c6cab4 ' +
  'c5c8b4 c4c7b4 c2c6b4 c1c5b4 bfc3b4 bec3b4 bdc1b4 bcc0b4 babfb4 b9beb4 b7bcb4 b6bbb4 b4bab4 b3b9b4 ' +
  'b2b8b4 b1b7b4 afb5b4 aeb4b4 adb3b4 acb2b4 abb1b4 aab0b4 a8afb4 a8aeb4 a6acb4 a5acb4 a4aab4 a3aab4 ' +
  'a2a8b4 a1a7b4 9fa6b4 9fa5b5 9da4b4 9ca3b5 9ba2b4 9aa1b5 99a0b4 989fb5 979db5 969db5 949bb5 939ab5 ' +
  '9199b4 8f97b4 8d95b3 8b94b3 8993b2 8791b2 8590b1 838eb1 818db0 7f8bb0 7d8aaf 7b88ae 7987ae 7886ad ' +
  '7584ad 7483ac 7181ac 7080ab 6d7eab 6c7daa 6a7baa 687aa9 6678a8 6477a8 6275a8 6175a7 5f73a7 5e73a7 ' +
  '5d71a6 5c71a6 5a6fa5 596fa5 586ea5 576da5 556ca4 546ba4 536aa3 5269a3 5068a2 4f67a2 4e66a2 4d65a2 ' +
  '4b64a1 4a63a1 4862a0 4761a0 4660a0 455f9f 435e9f 4460a0 4462a2 4666a4 4769a5 486ca8 496fa9 4a72ab ' +
  '4b75ad 4c79af 4d7cb1 4e7fb3 4f82b5 5085b7 5188b9 538cbb 538fbd 5592bf 5695c0 5798c2 589bc4 599fc6 ' +
  '5aa2c8 5ba5ca 5ca8cc 5dabce 5dadce 5dafcc 5db1ca 5cb3c9 5cb4c7 5bb6c5 5bb7c3 5ab9c1 5abbbf 59bcbe ' +
  '59bebc 58c0ba 58c1b8 57c3b7 57c5b5 57c6b3 56c8b1 56caaf 55cbad 55cdac 54ceaa 54d0a8 53d2a6 53d4a5 ' +
  '52d5a3 51d69f 4ed699 4bd694 48d68e 46d688 43d682 40d67d 3dd677 3bd672 38d66c 35d666 32d660 30d65b ' +
  '2dd655 2bd650 28d64a 25d644 22d63e 20d639 1dd633 1ad62d 17d628 15d622 12d61c 0fd617 0ed414 0ed114 ' +
  '0dce13 0ecb13 0dc813 0dc513 0dc112 0dbf12 0dbb12 0db812 0cb512 0db212 0caf11 0cac11 0ca811 0ca611 ' +
  '0ca210 0c9f10 0b9c10 0c9910 0b9610 0b9310 0b8f0f 0b8d0f 0b890f 0b870f 0b850e 0b840e 0a820e 0b800e ' +
  '0a7e0d 0a7d0d 0a7b0d 0a7a0d 0a780c 0a760c 0a740c 0a730c 0a710b 0a700b 096e0b 0a6c0b 096a0a 09690a ' +
  '09670a 09660a 09640a 09620a 096009 095f09 0e6008 186608 216b08 2b7008 357507 3f7b07 498006 538606 ' +
  '5c8b06 669006 709505 7a9b05 84a004 8ea504 97aa04 a1b003 abb503 b5ba03 bfbf02 c9c502 d2ca01'
).split(' ');
const NWS_BREF_RAMP_MIN = -27.4, NWS_BREF_RAMP_STEP = 0.2;
const NWS_DBZ_HIGH = Infinity;   // ≥ ~37 dBZ: yellow/orange/red/magenta, kept as served

let _nwsRampRgb = null;
const _nwsBrefCache = new Map();
// Decode an NWS reflectivity pixel: dBZ (number) for the gray→blue→green part
// of the scale, NWS_DBZ_HIGH for the warm/magenta part, NaN for a color that
// is not on NWS's scale, null when transparent.
function decodeNwsReflectivity(r, g, b, a) {
  if (!a) return null;
  const key = (r << 16) | (g << 8) | b;
  const hit = _nwsBrefCache.get(key);
  if (hit !== undefined) return hit;
  if (!_nwsRampRgb) _nwsRampRgb = NWS_BREF_RAMP.map(h => _rvHexRgba(h));
  let best = -1, bestD = Infinity;
  for (let i = 0; i < _nwsRampRgb.length; i++) {
    const c = _nwsRampRgb[i];
    const d = (c[0] - r) * (c[0] - r) + (c[1] - g) * (c[1] - g) + (c[2] - b) * (c[2] - b);
    if (d < bestD) { bestD = d; best = i; }
  }
  let v;
  if (bestD <= 36) v = Math.round((NWS_BREF_RAMP_MIN + best * NWS_BREF_RAMP_STEP) * 10) / 10;
  else if ((r >= 0xa0 && b <= 0x40 && g <= 0xe5) ||          // yellow → orange → red
           (b >= 0xc0 && g <= 0x80 && r >= 0x50) ||          // magenta → purple
           (r >= 0xe0 && b >= 0xf0)) v = NWS_DBZ_HIGH;      // pale pink
  else v = NaN;
  if (_nwsBrefCache.size < 4096) _nwsBrefCache.set(key, v);
  return v;
}

// Nearest precip type for every pixel of a (pw × ph) RGBA type image:
// chessboard-distance transform carrying the label (0 none, 1 liquid, 2 snow).
// Returns { lab, dist, unknown, colored }.
function _nwsTypeField(ptype, pw, ph) {
  const n = pw * ph, lab = new Uint8Array(n), dist = new Uint16Array(n).fill(65535);
  let unknown = 0, colored = 0;
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    if (!ptype[i + 3]) continue;
    colored++;
    const c = decodeNwsPrecipType(ptype[i], ptype[i + 1], ptype[i + 2], ptype[i + 3]);
    if (!c) { unknown++; continue; }
    lab[p] = c === 'S' ? 2 : 1; dist[p] = 0;
  }
  const relax = (p, q) => { if (dist[q] + 1 < dist[p]) { dist[p] = dist[q] + 1; lab[p] = lab[q]; } };
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const p = y * pw + x;
    if (!dist[p]) continue;
    if (x > 0) relax(p, p - 1);
    if (y > 0) { relax(p, p - pw); if (x > 0) relax(p, p - pw - 1); if (x < pw - 1) relax(p, p - pw + 1); }
  }
  for (let y = ph - 1; y >= 0; y--) for (let x = pw - 1; x >= 0; x--) {
    const p = y * pw + x;
    if (!dist[p]) continue;
    if (x < pw - 1) relax(p, p + 1);
    if (y < ph - 1) { relax(p, p + pw); if (x < pw - 1) relax(p, p + pw + 1); if (x > 0) relax(p, p + pw - 1); }
  }
  return { lab, dist, unknown, colored };
}

// Repaint an NWS reflectivity tile (w × h RGBA, in place) in palette `name`,
// taking rain/snow from the precip-type image `ptype` ((w+2·buf)² RGBA, the
// same area plus `buf` pixels on every side). Echoes MRMS left untyped take
// the nearest type within `buf` pixels; weak (<15 dBZ) echoes with no type
// nearby are dropped (MRMS doesn't treat them as precipitation), stronger ones
// are drawn as rain. Above ~37 dBZ rain keeps NWS's own warm colors.
// Returns { colored, unknown, recolored, typeUnknown }; the tile is left as
// served when either image is not in NWS's colors.
function recolorNwsPixels(bref, w, h, ptype, buf, name) {
  const out = { colored: 0, unknown: 0, recolored: false, typeUnknown: 0 };
  const pal = normalizeRadarPalette(name);
  if (!bref || !ptype || radarPaletteIsIdentity(pal)) return out;
  const pw = w + 2 * buf, ph = h + 2 * buf;
  if (ptype.length !== pw * ph * 4 || bref.length !== w * h * 4) return out;
  const field = _nwsTypeField(ptype, pw, ph);
  out.typeUnknown = field.unknown;
  if (field.colored && field.unknown > field.colored * RADAR_UNKNOWN_MAX_FRAC) return out;
  const res = new Uint8ClampedArray(bref.length);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const a = bref[i + 3];
      if (!a) continue;
      out.colored++;
      const v = decodeNwsReflectivity(bref[i], bref[i + 1], bref[i + 2], a);
      if (Number.isNaN(v)) { out.unknown++; continue; }
      const p = (y + buf) * pw + (x + buf);
      const kind = field.dist[p] <= buf ? field.lab[p] : 0;
      let c;
      if (kind === 0 && v < 15) continue;                       // untyped weak echo: not drawn
      if (v === NWS_DBZ_HIGH) {
        c = kind === 2 ? radarPaletteRgba(pal, 'snow', 45) : [bref[i], bref[i + 1], bref[i + 2], 255];
      } else {
        c = radarPaletteRgba(pal, kind === 2 ? 'snow' : 'rain', Math.round(v));
      }
      res[i] = c[0]; res[i + 1] = c[1]; res[i + 2] = c[2]; res[i + 3] = c[3];
    }
  }
  if (out.colored && out.unknown > out.colored * RADAR_UNKNOWN_MAX_FRAC) return out;
  bref.set(res);
  out.recolored = true;
  return out;
}

// NWS's own colors at the warm end of the scale, for the legend only (the
// map keeps whatever NWS draws there). From the layer's legend graphic.
const NWS_BREF_LEGEND_HIGH = [
  [40, 'f3c819'], [45, 'f4b217'], [48, 'f90101'], [52, 'a70f10'], [57, 'af0101'],
  [58, 'fdf6ff'], [62, 'e47cfc'], [67, 'fc75fe'], [68, 'a700f9'], [72, '5e00d4'],
];

// NWS reflectivity color at dBZ as drawn by NWS (legend only).
function nwsReflectivityRgb(dbz) {
  if (dbz <= 36.6) {
    const i = Math.max(0, Math.min(NWS_BREF_RAMP.length - 1, Math.round((dbz - NWS_BREF_RAMP_MIN) / NWS_BREF_RAMP_STEP)));
    return _rvHexRgba(NWS_BREF_RAMP[i]).slice(0, 3);
  }
  let s = NWS_BREF_LEGEND_HIGH[0];
  for (const st of NWS_BREF_LEGEND_HIGH) if (st[0] <= dbz) s = st;
  return _rvHexRgba(s[1]).slice(0, 3);
}

// ============================================================
// OFFLINE OSM DATA PACKS (US state / region packs)
// ============================================================
const OSM_PACK_MANIFEST_URLS = [
  'https://thecoderperson.github.io/SAR-Preflight-OSM-West/manifest.json',
  'https://thecoderperson.github.io/SAR-Preflight-OSM-East/manifest.json',
];
const OSM_PACK_CELL_DEG = 0.25;

// Extra map layers populated from installed offline OSM packs.
const OSM_EXTRA_LAYERS = {
  osm_poles:              { packKey: 'poles',              label: 'Utility Poles (OSM)',           color: '#fde047', section: 'wires',         defaultOn: false, kmlStyle: 'pole',          caveat: 'OSM utility poles are crowd-mapped and incomplete; verify wire clearances visually.' },
  osm_substations:        { packKey: 'substations',        label: 'Substations & Plants (OSM)',    color: '#fb923c', section: 'wires',         defaultOn: true,  kmlStyle: 'substation',    caveat: 'Substations and power plants have dense overhead lines and strong EMI; maintain separation.' },
  osm_aviation_sports:    { packKey: 'aviation_sports',    label: 'Airstrips / Paragliding / RC',  color: '#38bdf8', section: 'facilities',    defaultOn: true,  kmlStyle: 'aviationSport', caveat: 'Low-altitude manned/RC traffic hazard; monitor local launch and strip activity.' },
  osm_emergency_stations: { packKey: 'emergency_stations', label: 'Fire / Police / SAR Stations',  color: '#f87171', section: 'facilities',    defaultOn: true,  kmlStyle: 'station' },
  osm_sensitive_sites:    { packKey: 'sensitive_sites',    label: 'Sensitive Sites (Part 107)',    color: '#c084fc', section: 'facilities',    defaultOn: true,  kmlStyle: 'sensitive',     caveat: 'Schools, prisons, stadiums, and military sites carry Part 107 / TFR / privacy restrictions; verify before flying.' },
  osm_unnamed_tracks:     { packKey: 'unnamed_tracks',     label: 'Unnamed Tracks / Trails (OSM)', color: '#f9a8d4', section: 'ground_access', defaultOn: false, kmlStyle: 'trail' },
  osm_barriers:           { packKey: 'barriers',           label: 'Road Gates / Fords / Passes',   color: '#facc15', section: 'ground_access', defaultOn: true,  kmlStyle: 'barrier',       caveat: 'OSM access tags may be outdated; verify road gates and water crossings on site.' },
  osm_staging:            { packKey: 'staging',            label: 'Trailheads / Camps / Parking',  color: '#4ade80', section: 'ground_access', defaultOn: false, kmlStyle: 'staging' },
  osm_railways:           { packKey: 'railways',           label: 'Railways (OSM)',                color: '#94a3b8', section: 'ground_access', defaultOn: true,  kmlStyle: 'railway' },
  osm_landmarks:          { packKey: 'landmarks',          label: 'Peaks & Landmarks (OSM)',       color: '#2dd4bf', section: 'landmarks',     defaultOn: true,  kmlStyle: 'landmark' },
};

function _normOsmBbox(bbox) {
  if (!bbox) return null;
  if (Array.isArray(bbox) && bbox.length >= 4) {
    const west = +bbox[0], south = +bbox[1], east = +bbox[2], north = +bbox[3];
    if (!Number.isFinite(west) || !Number.isFinite(south) || !Number.isFinite(east) || !Number.isFinite(north)) return null;
    return { west, south, east, north };
  }
  if (typeof bbox.getSouthWest === 'function' && typeof bbox.getNorthEast === 'function') {
    const sw = bbox.getSouthWest(), ne = bbox.getNorthEast();
    return _normOsmBbox({ west: sw.lng, south: sw.lat, east: ne.lng, north: ne.lat });
  }
  const west = +(bbox.west != null ? bbox.west : bbox.minLng);
  const south = +(bbox.south != null ? bbox.south : bbox.minLat);
  const east = +(bbox.east != null ? bbox.east : bbox.maxLng);
  const north = +(bbox.north != null ? bbox.north : bbox.maxLat);
  if (!Number.isFinite(west) || !Number.isFinite(south) || !Number.isFinite(east) || !Number.isFinite(north)) return null;
  return { west, south, east, north };
}

function _osmBboxesIntersect(a, b) {
  return a.south <= b.north && a.north >= b.south &&
         a.west <= b.east && a.east >= b.west;
}

function _pointInOsmBbox(lat, lng, b) {
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

function _coordsBboxIntersects(coords, b) {
  let south = Infinity, north = -Infinity, west = Infinity, east = -Infinity;
  for (let i = 0; i < coords.length; i++) {
    const p = coords[i];
    if (p[0] < south) south = p[0];
    if (p[0] > north) north = p[0];
    if (p[1] < west) west = p[1];
    if (p[1] > east) east = p[1];
  }
  return south <= b.north && north >= b.south && west <= b.east && east >= b.west;
}

function _lineIntersectsOsmBbox(coords, b) {
  if (!b) return true;
  if (!coords || coords.length < 2) return false;
  if (!_coordsBboxIntersects(coords, b)) return false;
  for (let i = 0; i < coords.length; i++) {
    if (_pointInOsmBbox(coords[i][0], coords[i][1], b)) return true;
  }
  for (let i = 0; i + 1 < coords.length; i++) {
    const a = coords[i], c = coords[i + 1];
    if (_clipSegment(a[1], a[0], c[1], c[0], b) !== null) return true;
  }
  return false;
}

function _clipLatLngLineToBbox(coords, b) {
  if (!coords || coords.length < 2) return [];
  if (!b) return [coords];
  if (!_coordsBboxIntersects(coords, b)) return [];
  const runs = [];
  let run = null;
  for (let i = 0; i + 1 < coords.length; i++) {
    const a = coords[i], c = coords[i + 1];
    const seg = _clipSegment(a[1], a[0], c[1], c[0], b);
    if (!seg) { run = null; continue; }
    const s = [seg[0][1], seg[0][0]];
    const e = [seg[1][1], seg[1][0]];
    if (s[0] === e[0] && s[1] === e[1]) continue;
    if (run && run[run.length - 1][0] === s[0] && run[run.length - 1][1] === s[1]) {
      run.push(e);
    } else {
      run = [s, e];
      runs.push(run);
    }
  }
  return runs;
}

function _osmCellData(rec) {
  if (!rec || typeof rec !== 'object') return null;
  return (rec.data && typeof rec.data === 'object') ? rec.data : rec;
}

function _oldestOsmTimestamp(packs) {
  let bestStr = null, bestMs = Infinity;
  for (const p of (packs || [])) {
    const s = p && p.osmTimestamp;
    if (!s) continue;
    const ms = Date.parse(s);
    if (Number.isFinite(ms) && ms < bestMs) { bestMs = ms; bestStr = s; }
    else if (!bestStr) bestStr = s;
  }
  return bestStr;
}

function _relevantOsmPacks(packs, b) {
  return (Array.isArray(packs) ? packs : []).filter(p => {
    if (!p) return false;
    const pb = _normOsmBbox(p.bbox);
    return !pb || !b || _osmBboxesIntersect(pb, b);
  });
}

// Decode quantized delta-encoded coordinate array [lat0i, lng0i, dLat1, dLng1, ...]
// (scale 1e5) into [[lat, lng], ...]. Safe on null, empty, or odd-length inputs.
function decodeOsmDeltaCoords(arr) {
  if (!Array.isArray(arr) || arr.length < 2) return [];
  const out = [];
  let latI = 0, lngI = 0;
  const len = arr.length - (arr.length % 2);
  for (let i = 0; i < len; i += 2) {
    const dLat = arr[i], dLng = arr[i + 1];
    if (typeof dLat !== 'number' || typeof dLng !== 'number' || !Number.isFinite(dLat) || !Number.isFinite(dLng)) break;
    latI += dLat;
    lngI += dLng;
    out.push([latI / 1e5, lngI / 1e5]);
  }
  return out;
}

// Cell keys ("latIdx_lngIdx") covering all cells intersecting bbox.
function osmPackCellKeysForBbox(bbox, cellDeg) {
  const b = _normOsmBbox(bbox);
  const deg = (typeof cellDeg === 'number' && Number.isFinite(cellDeg) && cellDeg > 0) ? cellDeg : OSM_PACK_CELL_DEG;
  if (!b) return [];
  const s = Math.min(b.south, b.north), n = Math.max(b.south, b.north);
  const w = Math.min(b.west, b.east), e = Math.max(b.west, b.east);
  const latMin = Math.floor(s / deg);
  const latMax = Math.floor(n / deg);
  const lngMin = Math.floor(w / deg);
  const lngMax = Math.floor(e / deg);
  const keys = [];
  for (let li = latMin; li <= latMax; li++) {
    for (let gi = lngMin; gi <= lngMax; gi++) {
      keys.push(`${li}_${gi}`);
    }
  }
  return keys;
}

// Installed packs whose bbox intersects the target bbox.
function osmPacksCoveringBbox(packs, bbox) {
  const b = _normOsmBbox(bbox);
  if (!b || !Array.isArray(packs)) return [];
  return packs.filter(p => {
    const pb = _normOsmBbox(p && p.bbox);
    return !!(pb && _osmBboxesIntersect(pb, b));
  });
}

// True iff all 4 corners + center of bbox fall inside the union of installed
// packs' bboxes (areas straddling an uninstalled state fall back to Overpass).
function osmPacksFullyCoverBbox(packs, bbox) {
  const b = _normOsmBbox(bbox);
  if (!b || !Array.isArray(packs) || !packs.length) return false;
  const pBoxes = packs.map(p => _normOsmBbox(p && p.bbox)).filter(Boolean);
  if (!pBoxes.length) return false;
  const pts = [
    [b.south, b.west],
    [b.south, b.east],
    [b.north, b.west],
    [b.north, b.east],
    [(b.south + b.north) / 2, (b.west + b.east) / 2],
  ];
  return pts.every(([lat, lng]) => pBoxes.some(pb => _pointInOsmBbox(lat, lng, pb)));
}

function _resolveOsmPackUrl(baseUrl, file, fallbackUrl) {
  if (file && /^https?:\/\//i.test(file)) return file;
  if (baseUrl && file) {
    const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
    const rel = String(file).replace(/^\/+/, '');
    return base + rel;
  }
  return fallbackUrl || file || '';
}

// Merge multiple manifest JSON documents, resolving pack URLs, deduplicating
// by pack id (keeping newest osmTimestamp), and sorting by name.
function mergeOsmManifests(manifests) {
  if (!Array.isArray(manifests)) return [];
  const byId = new Map();
  for (const m of manifests) {
    if (!m || !Array.isArray(m.packs)) continue;
    const baseUrl = typeof m.baseUrl === 'string' ? m.baseUrl : '';
    for (const raw of m.packs) {
      if (!raw || !raw.id) continue;
      const entry = Object.assign({}, raw, {
        url: _resolveOsmPackUrl(baseUrl, raw.file, raw.url),
      });
      if (!entry.region && m.repo) entry.region = m.repo;
      if (!entry.attribution && m.attribution) entry.attribution = m.attribution;
      const prev = byId.get(entry.id);
      if (!prev) {
        byId.set(entry.id, entry);
      } else {
        const curTs = Date.parse(entry.osmTimestamp);
        const prevTs = Date.parse(prev.osmTimestamp);
        if (Number.isFinite(curTs) && (!Number.isFinite(prevTs) || curTs > prevTs)) {
          byId.set(entry.id, entry);
        } else if (curTs === prevTs || (!Number.isFinite(curTs) && !Number.isFinite(prevTs))) {
          const curBuilt = Date.parse(entry.builtAt);
          const prevBuilt = Date.parse(prev.builtAt);
          if (Number.isFinite(curBuilt) && (!Number.isFinite(prevBuilt) || curBuilt > prevBuilt)) {
            byId.set(entry.id, entry);
          }
        }
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    String(a.name || a.id).localeCompare(String(b.name || b.id))
  );
}

// True when manifestPack is newer than installedPack (by sha256 or osmTimestamp).
function osmPackUpdateAvailable(installedPack, manifestPack) {
  if (!installedPack || !manifestPack) return false;
  if (manifestPack.sha256 && installedPack.sha256 && manifestPack.sha256 !== installedPack.sha256) {
    return true;
  }
  const mTs = Date.parse(manifestPack.osmTimestamp);
  const iTs = Date.parse(installedPack.osmTimestamp);
  if (Number.isFinite(mTs) && Number.isFinite(iTs) && mTs > iTs) {
    return true;
  }
  return false;
}

// Query pack-level airports within bbox -> Overpass-compatible payload for _parseOverpassAirports.
function queryOsmPackAirports(packs, bbox) {
  const b = _normOsmBbox(bbox);
  const rel = _relevantOsmPacks(packs, b);
  const seen = new Set();
  const elements = [];
  for (const pack of rel) {
    for (const a of (pack.airports || [])) {
      if (!a || !Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
      if (b && !_pointInOsmBbox(a.lat, a.lng, b)) continue;
      const key = a.id != null ? String(a.id) : `${a.lat}_${a.lng}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const tags = { aeroway: a.t || 'aerodrome' };
      if (a.n) tags.name = a.n;
      if (a.icao) tags.icao = a.icao;
      if (a.iata) tags.iata = a.iata;
      if (a.loc) {
        tags['faa:lid'] = a.loc;
        tags.faa = a.loc;
      }
      if (a.ele != null && a.ele !== '') tags.ele = String(a.ele);
      elements.push({ type: 'node', id: a.id, lat: a.lat, lon: a.lng, tags });
    }
  }
  const ts = _oldestOsmTimestamp(rel);
  return {
    elements,
    osm3s: ts ? { timestamp_osm_base: ts } : {},
    _osmPack: true,
    _packIds: rel.map(p => p.id).filter(Boolean),
  };
}

// Query pack-level hospitals & helipads within bbox -> Overpass-compatible payload for _renderHospitals.
function queryOsmPackHospitals(packs, bbox) {
  const b = _normOsmBbox(bbox);
  const rel = _relevantOsmPacks(packs, b);
  const seen = new Set();
  const elements = [];
  for (const pack of rel) {
    for (const h of (pack.hospitals || [])) {
      if (!h || !Number.isFinite(h.lat) || !Number.isFinite(h.lng)) continue;
      if (b && !_pointInOsmBbox(h.lat, h.lng, b)) continue;
      const key = h.id != null ? String(h.id) : `${h.lat}_${h.lng}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const tags = {};
      if (h.k === 'helipad') {
        tags.aeroway = 'helipad';
      } else if (h.k === 'landing_site') {
        tags.emergency = 'landing_site';
      } else {
        tags.amenity = 'hospital';
        if (h.em) tags.emergency = h.em === true ? 'yes' : String(h.em);
      }
      if (h.n) tags.name = h.n;
      if (h.city) tags['addr:city'] = h.city;
      elements.push({ type: 'node', id: h.id, lat: h.lat, lon: h.lng, tags });
    }
  }
  const ts = _oldestOsmTimestamp(rel);
  return {
    elements,
    osm3s: ts ? { timestamp_osm_base: ts } : {},
    _osmPack: true,
    _packIds: rel.map(p => p.id).filter(Boolean),
  };
}

// Query wires + towers from cell records -> Overpass-compatible payload for _renderOsmWireElements.
function queryOsmPackWires(cellRecords, bbox, osmTimestamp) {
  const b = _normOsmBbox(bbox);
  const seenWires = new Set();
  const seenTowers = new Set();
  const elements = [];
  let nextSynthNodeId = -1;

  for (const rec of (cellRecords || [])) {
    const cell = _osmCellData(rec);
    if (!cell) continue;

    for (const w of (cell.wires || [])) {
      if (!w) continue;
      const key = w.id != null ? String(w.id) : null;
      if (key !== null) {
        if (seenWires.has(key)) continue;
        seenWires.add(key);
      }
      const coords = decodeOsmDeltaCoords(w.g);
      if (coords.length < 2) continue;
      const runs = _clipLatLngLineToBbox(coords, b);
      if (!runs.length) continue;

      const tags = {};
      if (w.c === 'power_line') tags.power = 'line';
      else if (w.c === 'power_minor_line') tags.power = 'minor_line';
      else if (w.c === 'power_cable') tags.power = 'cable';
      else if (w.c === 'telecom_line') tags.telecom = 'line';
      else if (w.c === 'aerialway') tags.aerialway = w.aw || 'yes';
      else continue;

      if (w.v != null && w.v !== '') tags.voltage = String(w.v);
      if (w.op) tags.operator = w.op;
      if (w.ref) tags.ref = w.ref;
      if (w.n) tags.name = w.n;
      if (w.loc) tags.location = w.loc;
      if (w.aw && !tags.aerialway) tags.aerialway = w.aw;

      for (const run of runs) {
        const nodeIds = [];
        for (let i = 0; i < run.length; i++) {
          const nid = nextSynthNodeId--;
          nodeIds.push(nid);
          elements.push({ type: 'node', id: nid, lat: run[i][0], lon: run[i][1] });
        }
        elements.push({ type: 'way', id: w.id, nodes: nodeIds, tags });
      }
    }

    for (const t of (cell.towers || [])) {
      if (!t || !Number.isFinite(t.lat) || !Number.isFinite(t.lng)) continue;
      if (b && !_pointInOsmBbox(t.lat, t.lng, b)) continue;
      const key = t.id != null ? String(t.id) : `${t.lat}_${t.lng}`;
      if (seenTowers.has(key)) continue;
      seenTowers.add(key);

      const tags = {};
      const k = t.k || 'tower';
      if (k === 'wind_turbine') {
        tags.man_made = 'wind_turbine';
        tags.power = 'generator';
        tags['generator:source'] = 'wind';
      } else if (k === 'power_tower') {
        tags.power = 'tower';
        tags.man_made = 'power_tower';
      } else if (k === 'fire_lookout' || k === 'lookout') {
        tags.man_made = 'lookout';
        tags.building = 'fire_lookout';
        tags['tower:type'] = 'observation';
      } else if (k === 'observation') {
        tags.man_made = 'lookout';
        tags['tower:type'] = 'observation';
      } else if (k === 'communications_tower' || k === 'communication') {
        tags.man_made = 'communications_tower';
        tags['tower:type'] = 'communication';
      } else {
        tags.man_made = k;
      }
      if (t.n) tags.name = t.n;
      if (t.h != null && t.h !== '') tags.height = String(t.h);
      if (t.op) tags.operator = t.op;
      elements.push({ type: 'node', id: t.id, lat: t.lat, lon: t.lng, tags });
    }
  }

  return {
    elements,
    osm3s: osmTimestamp ? { timestamp_osm_base: osmTimestamp } : {},
    _osmPack: true,
  };
}

// Query named trails from cell records -> parseOverpassTrails-compatible array.
function queryOsmPackTrails(cellRecords, bbox) {
  const b = _normOsmBbox(bbox);
  const seen = new Set();
  const out = [];
  for (const rec of (cellRecords || [])) {
    const cell = _osmCellData(rec);
    if (!cell) continue;
    for (const tr of (cell.trails || [])) {
      if (!tr || !tr.n) continue;
      const key = tr.id != null ? String(tr.id) : null;
      if (key !== null) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      const coords = decodeOsmDeltaCoords(tr.g);
      if (coords.length < 2) continue;
      if (b && !_lineIntersectsOsmBbox(coords, b)) continue;
      out.push({
        id: tr.id,
        name: tr.n,
        type: tr.t || '',
        surface: tr.sf || null,
        sacScale: tr.sc || null,
        coords,
      });
    }
  }
  return out;
}

// Query any extra layer from cell records.
// For packKey === 'poles': returns { points: [[lat,lng], ...], total, truncated }.
// For all other packKeys: returns { items: [...], total } with g/p decoded to [[lat,lng], ...]
// (and aliased to coords/polygon for convenience).
function queryOsmPackExtraLayer(cellRecords, packKey, bbox, opts) {
  const b = _normOsmBbox(bbox);
  const o = opts || {};

  if (packKey === 'poles') {
    const maxPoints = (typeof o.maxPoints === 'number' && Number.isFinite(o.maxPoints) && o.maxPoints >= 0)
      ? Math.floor(o.maxPoints) : 2500;
    const seen = new Set();
    const points = [];
    let total = 0;
    for (const rec of (cellRecords || [])) {
      const cell = _osmCellData(rec);
      const arr = cell && cell.poles;
      if (!Array.isArray(arr) || arr.length < 2) continue;
      let latI = 0, lngI = 0;
      const len = arr.length - (arr.length % 2);
      for (let i = 0; i < len; i += 2) {
        const dLat = arr[i], dLng = arr[i + 1];
        if (typeof dLat !== 'number' || typeof dLng !== 'number' || !Number.isFinite(dLat) || !Number.isFinite(dLng)) break;
        latI += dLat;
        lngI += dLng;
        const lat = latI / 1e5, lng = lngI / 1e5;
        if (b && !_pointInOsmBbox(lat, lng, b)) continue;
        const qKey = `${latI}_${lngI}`;
        if (seen.has(qKey)) continue;
        seen.add(qKey);
        total++;
        if (points.length < maxPoints) points.push([lat, lng]);
      }
    }
    return { points, total, truncated: total > points.length };
  }

  const seen = new Set();
  const items = [];
  for (const rec of (cellRecords || [])) {
    const cell = _osmCellData(rec);
    const list = cell && cell[packKey];
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const key = raw.id != null ? String(raw.id) : null;
      if (key !== null) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      const item = Object.assign({}, raw);
      if (Array.isArray(raw.g)) {
        const decodedG = (raw.g.length && Array.isArray(raw.g[0])) ? raw.g : decodeOsmDeltaCoords(raw.g);
        if (decodedG.length >= 2) {
          item.g = decodedG;
          item.coords = decodedG;
        } else {
          delete item.g;
        }
      }
      if (Array.isArray(raw.p)) {
        const decodedP = (raw.p.length && Array.isArray(raw.p[0])) ? raw.p : decodeOsmDeltaCoords(raw.p);
        if (decodedP.length >= 3) {
          item.p = decodedP;
          item.polygon = decodedP;
        } else {
          delete item.p;
        }
      }
      const hasPt = Number.isFinite(item.lat) && Number.isFinite(item.lng);
      const hasG = Array.isArray(item.g) && item.g.length >= 2;
      const hasP = Array.isArray(item.p) && item.p.length >= 3;
      if (!hasPt && !hasG && !hasP) continue;
      if (b) {
        const hitPt = hasPt && _pointInOsmBbox(item.lat, item.lng, b);
        const hitG = hasG && _coordsBboxIntersects(item.g, b);
        const hitP = hasP && _coordsBboxIntersects(item.p, b);
        if (!hitPt && !hitG && !hitP) continue;
      }
      items.push(item);
    }
  }
  return { items, total: items.length };
}

// --- CJS export for Node/Vitest ---
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RESPONSE_KM_PER_MI, RESPONSE_MAX_DESTS, RESPONSE_AT_ROAD_M, RESPONSE_HAZARD_ON_ROUTE_M, RESPONSE_HAZARD_NEAR_KM,
    RESPONSE_WX_STEP_KM, RESPONSE_WX_MAX_POINTS, RESPONSE_WX_MAX_TOTAL, RESPONSE_WX_MERGE_KM, RESPONSE_WX_HOURS,
    RESPONSE_ALERT_STEP_KM, RESPONSE_ALERT_MAX_POINTS, RESPONSE_FIX_FRESH_MS, RESPONSE_CALTRANS_STALE_MS,
    VALHALLA_BASE_URL, VALHALLA_MIN_INTERVAL_MS,
    DEFAULT_RESPONSE_SETTINGS, RESPONSE_SETTING_LIMITS, normalizeResponseSettings,
    decodePolyline6, polylineCumKm, polylineLengthKm, pointAtKm, samplePolyline, nearestOnPolyline, mergeSamplePoints,
    classifyRoadKind, highwayNumbersFromNames, valhallaError, valhallaRouteLeg, valhallaEdgesToSegments,
    valhallaManeuversToSegments, routeHighwayNumbers, routeHighwayStretches,
    parseRouteWeather, routeConditionsAt, adjustSegmentMph, computeDriveEstimate,
    parseQuickmapKml, matchRouteHazards, summarizeRouteHazards, quickmapNewestUpdateMs,
    CA_OUTLINE_COARSE, routeTouchesCalifornia,
    mvumSeasonState, mvumAccessFlags, matchMvumRoads,
    ascentFromElevations, hikeTimeMin, chooseHikePlan,
    formatDurationMin, formatMilesKm, summarizeResponseDest, responseBreakdownText, responseRouteKey,
    assessmentDisplay, assessmentLabelForLog, limitsProfileInfo,
    HTTP_STATUS_MEANINGS, httpStatusMeaning, describeSourceError, dataSourceRowState, dataSourceAdvisories, dataSourceSummary,
    viewedTimeInfo, aqiEntryAt, alertPhaseAt, precipKindText,
    parseSwpcScales, swpcDayAt, solarFlareAdvisories, FLARE_MINOR_PROB_PCT, FLARE_MAJOR_PROB_PCT,
    HRRR_MAX_MINUTE, HRRR_TILE_MAX_ZOOM, hrrrMetaUrl, hrrrTileUrl, parseHrrrMeta, hrrrMinuteFor, hrrrCovers, hrrrLegendGradient,
    WIRE_CATEGORIES, CHANGELOG_ENTRIES, CHANGELOG_URL, lerp, lerpBearing, degToCompass, haversine, wmoCodeToText,
    parseSectionalEdition, currentSectionalCycle,
    RV_UB_RAIN, RV_UB_SNOW, RADAR_PALETTES, RADAR_PALETTE_DEFAULT, rainViewerTileUrl, normalizeRadarPalette,
    radarPaletteIsIdentity, rainViewerSourceRgba, decodeRainViewerColor, radarPaletteRgba, buildRadarRecolorLut,
    recolorRadarPixels, radarLegendGradient,
    NWS_RADAR_WMS, NWS_RADAR_REGIONS, nwsRadarRegionFor, nwsRadarCapabilitiesUrl, nwsRadarGetMapUrl, parseWmsTimeDimension,
    NWS_RADAR_MAX_AGE_MIN, selectNwsRadarFrames, tileBbox3857, nwsTypeBufferPx, NWS_PTYPE_COLORS, decodeNwsPrecipType,
    NWS_BREF_RAMP, NWS_DBZ_HIGH, decodeNwsReflectivity, recolorNwsPixels, nwsReflectivityRgb,
    calcSunPosition, calcMoonPhase, calcMoonPosition, lightVecENU, lightForTime, hillshadeParams,
    wireHazardName, parseHeightToMeters, osmTowerHeightFt,
    parseChangelogMd,
    TRAIL_HIGHWAY_TYPES, buildTrailsOverpassQuery, parseOverpassTrails, trailTypeLabel,
    DOF_LIGHTING, obstacleLighting, obstacleMarkerColor, obstacleLabel,
    summarizeObstacles, obstacleHazardLevel,
    wxAtHour, kpAtTime, calcDensityAltitude, calcBatteryDerating, ASSUMED_TEMP_F, ASSUMED_ELEV_FT, assessPropIcing, assessRisk,
    freezingLevelRisk, metarCeilingFt, flightCategory, assessCloudClearance, combineProhibitedAreas,
    arcgisExceededLimit, arcgisPageUrl, ringAreaKm2, polygonAreaKm2, localDateISO,
    WMM2025_EPOCH, WMM2025_COEF, decimalYear, wmmMagneticField, magneticDeclination, formatDeclination, openMeteoTimeToIso,
    OPEN_METEO_LENGTH_FIELDS, openMeteoLengthToMeters, normalizeOpenMeteoLengths,
    DEFAULT_THRESHOLDS, DRONE_PROFILES,
    classifyTerrain, estimateVegetation, estimateCellCoverage,
    SMA_NONPUBLIC_CODES, smaAgencyInfo, smaIsPublic, classifyAreaPublicPrivate, cellCoverageAt,
    filterAirportsByDistance, classifyAirspace,
    calcGustFactor, calcWindShear,
    generateElevationGrid, gridCenterIndex, parse3depSamples, parseOpenMeteoElevation, overpassMirrorTimeoutMs, OVERPASS_STALE_MAX_MS, overpassDataTimestamp, overpassDataIsStale, calcSlopeFromGrid, gridCellSpacingKm, calcAspect,
    detectTerrainFeatures, scoreLZFitness, findEmergencyLZs,
    assessTerrainTurbulence, analyzeGPSMasking,
    calcSwapRecommendation,
    computeAdsbSearchRadius, parseAdsbAircraft, formatAltitudeAgl, resolveAdsbSelection,
    adsbAircraftList, adsbProxyFailureSummary, adsbPollDelay,
    pointInPolygon, pointInRings, distPointToSegment, distanceToGeoJsonKm, polygonBBox, bboxesOverlap, segmentsIntersect, polygonsIntersect,
    circleToPolygon, parseFaaCoord, normalizeFaaDate, geoJsonOuterRings,
    utmToLatLng, parseAngleFlexible, parseCoordinateInput,
    GEOCODE_PROVIDER, GEOCODE_MIN_INTERVAL_MS, GEOCODE_LIMIT, GEOCODE_VIEWBOX_DEG,
    GEOCODE_FIT_MIN_SPAN_M, GEOCODE_KIND_LABELS,
    geocodeViewbox, geocodeQueryUrl, geocodeKindLabel,
    normalizeNominatimResult, normalizeGeocodeResults, rankGeocodeResults, geocodeFitBounds,
    formatGeocodeDistance, formatGeocodeResult,
    geocodeQueryHasHouseNumber, geocodeMatchWarning,
    geocodeStatusText, geocodeAnchorLabel, geocodeCacheKey, geocodeRateLimitDelay,
    sunGlareWindows, formatSectorRanges, glareMaxElevation, GLARE_CONE_DEG,
    parseTfrGeoJson, parseTfrList, normalizeTfrDetailDoc, parseTfrDetailXml,
    filterTfrsIntersectingArea, isTfrActiveNow, parseNotamText, geolocateNotam,
    parseNotamSearchResponse, parseNotamSearchItem,
    NOTAM_CONTRACTIONS, expandNotamText, toDmsDisplay, fmtNotamDate, fmtAlt,
    NOTAM_SUBJECTS, ringRadiusNm, notamPlainSummary,
    notamCategory, classifyNotamForUAS, NOTAM_CATEGORY_RELEVANT,
    ARTCC_REF, ARTCC_BOUNDS, artccForPoint, artccsForArea,
    kmlEscape, kmlCdata, htmlToPlainText, kmlRingFromLatLng, kmlRingFromGeoJson,
    kmlPolygonPlacemark, kmlPointPlacemark, kmlLinePlacemark, kmlFolder, kmlDocument,
    KML_STYLE_DEFS, kmlStyles, groundOverlayKml, destPoint, bearingLineGeometry,
    sunArrowsKml, windArrowsKml,
    KML_ICON_BASE, kmlColorToRgba, caltopoStyleProps, geojsonFolderFeature, geojsonMarkerFeature,
    geojsonShapeFeature, geojsonLineGeometry, geojsonPolygonGeometry, geojsonFeatureCollection,
    formatStamp, relAge, buildSectionMetaLine, rollupSources, metaToneClass,
    buildAutoCheckDisplay, buildRestrictionEmptyMsg, _restrictionSourceFrag,
    TERRAIN_DEM_URL, leafletToMaplibreCamera, maplibreToLeafletCamera, build3dStyle,
    OBSERVER_PITCH_MIN, OBSERVER_PITCH_MAX, OBSERVER_MAX_PITCH, OBSERVER_START_PITCH,
    wrapBearing, clampObserverPitch, applyLookDrag, wheelLook, observerEyeAltitudeM,
    leafletStyleTo3d, latlngsToMultiPolygon, latlngsToMultiLine, dashArrayTo3d, vector3dSourceAndLayers,
    cylRadiusForHeightM, aircraft3dRecords, aircraftIconMesh, aircraftIconVerts, AIRCRAFT_ICON_RING, AIRCRAFT_ICON_TRIS, decimateAdsbTrail,
    hexToRgb01, collectVerticalSegments,
    AIRSPACE_CLASS_COLORS, SUA_COLORS, LAANC_COLORS, laancCeilingColor,
    buildingHeightM, parseOverpassBuildings, earClipTriangulate, buildingMeshLocal, clampBBoxSpan,
    resolveBuildings3dMode,
    PARCEL_REGISTRY, PARCEL_MIN_ZOOM, parcelSourcesForBounds, parcelQueryUrl, normalizeParcels, parcelChipState,
    UTILITY_WIRE_SOURCES, utilityWireSourcesForBounds, utilityWireQueryUrl, normalizeUtilityWires, geojsonLineLatLngs,
    clipLineGeometryToBbox,
    OSM_PACK_MANIFEST_URLS, OSM_PACK_CELL_DEG, OSM_EXTRA_LAYERS,
    decodeOsmDeltaCoords, osmPackCellKeysForBbox, osmPacksCoveringBbox, osmPacksFullyCoverBbox,
    mergeOsmManifests, osmPackUpdateAvailable,
    queryOsmPackAirports, queryOsmPackHospitals, queryOsmPackWires, queryOsmPackTrails, queryOsmPackExtraLayer,
  };
}
