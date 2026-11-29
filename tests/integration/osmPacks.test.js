// Integration & DOM tests for Offline OSM Data Packs (US):
// 1. Overpass regression when no pack is installed or area straddles outside coverage.
// 2. Zero-Overpass local pack querying for airports, hospitals, wires/towers, and trails
//    with honest `OSM pack` freshness metadata and expanded tower subtypes.
// 3. All 10 extra toggleable OSM map layers (polygons, peak labels/elevations, poles cap,
//    default-off behavior, XSS escaping + ODbL attribution, toggleLayer, click aggregation,
//    clearArea/_dropAreaData, KML + GeoJSON export + safety disclaimers).
// 4. Config -> Offline & Map Tiles UI flows: manifest fetch/merge, search/filter, gzip pack
//    download, update detection + update install, local .json.gz import, clearAllCaches
//    preservation, and pack deletion.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const core = require('../../sar-preflight-core.js');
Object.assign(globalThis, core);
const offline = require('../../sar-preflight-offline.js');
const { formatAge, decompressGzipJson } = offline;

// ---- Real-class Leaflet mock supporting instanceof, popups, tooltips, and hit-testing ----
class MockGroup {
  constructor(layers) { this._layers = (layers || []).slice(); }
  getLayers() { return this._layers.slice(); }
  addLayer(l) { this._layers.push(l); return this; }
  removeLayer(l) { const i = this._layers.indexOf(l); if (i >= 0) this._layers.splice(i, 1); return this; }
  clearLayers() { this._layers.length = 0; return this; }
  eachLayer(cb) { this._layers.forEach(cb); }
  hasLayer(l) { return this._layers.includes(l); }
  addTo(map) { if (map && map.addLayer) map.addLayer(this); return this; }
}
class MPolyline {
  constructor(latlngs, opts) {
    this._ll = (latlngs || []).map(p => Array.isArray(p) ? { lat: p[0], lng: p[1] } : p);
    this.options = opts || {};
    this._p = null;
    this._t = null;
  }
  getLatLngs() { return this._ll; }
  bindPopup(html) { this._p = { getContent: () => html }; return this; }
  getPopup() { return this._p; }
  bindTooltip(html, opts) { this._t = { content: html, options: opts || {} }; return this; }
  getTooltip() { return this._t; }
  addTo(g) { if (g && g.addLayer) g.addLayer(this); return this; }
  on() { return this; }
  off() { return this; }
}
class MPolygon extends MPolyline {
  constructor(latlngs, opts) {
    super([], opts);
    // Support ring [[lat,lng], ...]
    const ring = (latlngs || []).map(p => Array.isArray(p) ? { lat: p[0], lng: p[1] } : p);
    this._ll = [ring];
  }
  getBounds() {
    const pts = this._ll[0] || [];
    const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
    const s = Math.min(...lats), n = Math.max(...lats), w = Math.min(...lngs), e = Math.max(...lngs);
    return { contains: ll => ll.lat >= s && ll.lat <= n && ll.lng >= w && ll.lng <= e };
  }
}
class MMarker {
  constructor(ll, opts) {
    this._ll = Array.isArray(ll) ? { lat: ll[0], lng: ll[1] } : ll;
    this.options = opts || {};
    this._p = null;
    this._t = null;
  }
  getLatLng() { return this._ll; }
  bindPopup(html) { this._p = { getContent: () => html }; return this; }
  getPopup() { return this._p; }
  bindTooltip(html, opts) { this._t = { content: html, options: opts || {} }; return this; }
  getTooltip() { return this._t; }
  addTo(g) { if (g && g.addLayer) g.addLayer(this); return this; }
  on() { return this; }
  off() { return this; }
}
class MCircleMarker extends MMarker {
  getRadius() { return this.options.radius || 5; }
}
class MCircle extends MMarker {
  getRadius() { return this.options.radius || 100; }
}

globalThis.L = {
  Polygon: MPolygon,
  Polyline: MPolyline,
  Marker: MMarker,
  CircleMarker: MCircleMarker,
  Circle: MCircle,
  FeatureGroup: MockGroup,
  layerGroup: init => new MockGroup(init),
  polyline: (ll, opts) => new MPolyline(ll, opts),
  polygon: (ll, opts) => new MPolygon(ll, opts),
  marker: (ll, opts) => new MMarker(ll, opts),
  circleMarker: (ll, opts) => new MCircleMarker(ll, opts),
  circle: (ll, opts) => new MCircle(ll, opts),
  divIcon: opts => ({ options: opts || {} }),
  point: (x, y) => ({ x, y, distanceTo(o) { return Math.hypot(x - o.x, y - o.y); } }),
  DomEvent: { disableClickPropagation() {}, on() {}, stopPropagation() {} },
};

const app = require('../../sar-preflight.js');
const {
  S, AREA_DATA_LAYERS, OSM_EXTRA_LAYER_IDS, EXPORT_DISCLAIMER,
  fetchNearbyAirports, fetchHospitals, fetchWireHazards, fetchTrails,
  fetchOsmExtraLayers, _renderOsmExtraLayers, _queryInstalledOsmPacks,
  _invalidateOsmPacksCache, _dropAreaData, clearArea,
  buildLayerControl, toggleLayer, setLayerVisible,
  collectFeaturesAt, gatherVisibleLayerFolders,
  collectExportFolderGroups, folderGroupsToGeoJsonFeatures, _uuid,
  _exportStyleForLayer, _exportNeedsDisclaimer,
  renderOsmPackUI, renderOsmPackSelect, refreshOsmPackManifests,
  downloadOsmPack, downloadSelectedOsmPack, removeOsmPack, importOsmPackFile,
  clearAllCaches,
} = app;

const APP_BODY = (() => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'sar-preflight.html'), 'utf8');
  return html.match(/<body[^>]*>([\s\S]*)<\/body>/i)[1].replace(/<script[\s\S]*?<\/script>/gi, '');
})();

// ---- Pack builder helpers (matching exact OSM Pack v1 contract) ----
function encodeDelta(coords) {
  const out = [];
  let pLat = 0, pLng = 0;
  for (const [lat, lng] of coords) {
    const li = Math.round(lat * 1e5);
    const gi = Math.round(lng * 1e5);
    out.push(out.length === 0 ? li : li - pLat);
    out.push(out.length === 1 ? gi : gi - pLng);
    pLat = li;
    pLng = gi;
  }
  return out;
}

function makeBounds(west, south, east, north) {
  return {
    getSouthWest: () => ({ lat: south, lng: west }),
    getNorthEast: () => ({ lat: north, lng: east }),
    getCenter: () => ({ lat: (south + north) / 2, lng: (west + east) / 2 }),
    getSouth: () => south,
    getNorth: () => north,
    getWest: () => west,
    getEast: () => east,
  };
}

function makeMockMap() {
  const attached = new Set();
  return {
    _attached: attached,
    addLayer(l) { attached.add(l); },
    removeLayer(l) { attached.delete(l); },
    hasLayer(l) { return attached.has(l); },
    // Simple planar projection: 1 deg = 10000 px so 8 px ~ 0.0008 deg
    latLngToLayerPoint(ll) {
      const x = (ll.lng + 121) * 10000;
      const y = (39 - ll.lat) * 10000;
      return { x, y, distanceTo(o) { return Math.hypot(x - o.x, y - o.y); } };
    },
    distance(a, b) { return core.haversine(a.lat, a.lng, b.lat, b.lng) * 1000; },
  };
}

// In-memory store replicating sar-preflight-offline.js OSM pack API verbatim
function createMockPackStore() {
  const packs = new Map();
  const cells = new Map();
  return {
    packs,
    cells,
    saveOsmPack: vi.fn(async (packObj, metaExtra) => {
      const extra = metaExtra || {};
      const cellMap = packObj.cells || {};
      const cellKeys = Object.keys(cellMap);
      for (const k of [...cells.keys()]) {
        if (k.startsWith(packObj.id + ':')) cells.delete(k);
      }
      cellKeys.forEach((ck, i) => {
        cells.set(packObj.id + ':' + ck, { id: packObj.id + ':' + ck, packId: packObj.id, cellKey: ck, data: cellMap[ck] });
        if (typeof extra.onProgress === 'function') extra.onProgress(i + 1, cellKeys.length);
      });
      const meta = {
        id: packObj.id,
        name: packObj.name || extra.name || packObj.id,
        state: packObj.state || extra.state || null,
        region: packObj.region || extra.region || null,
        bbox: packObj.bbox || extra.bbox || null,
        cellDeg: packObj.cellDeg || extra.cellDeg || 0.25,
        osmTimestamp: packObj.osmTimestamp || extra.osmTimestamp || null,
        builtAt: packObj.builtAt || extra.builtAt || null,
        sizeBytes: extra.sizeBytes != null ? extra.sizeBytes : (packObj.sizeBytes || 0),
        sha256: extra.sha256 != null ? extra.sha256 : (packObj.sha256 || null),
        attribution: packObj.attribution || '© OpenStreetMap contributors (ODbL 1.0)',
        counts: extra.counts || packObj.counts || null,
        airports: Array.isArray(packObj.airports) ? packObj.airports : [],
        hospitals: Array.isArray(packObj.hospitals) ? packObj.hospitals : [],
        cellKeys,
        installedAt: Date.now(),
      };
      packs.set(packObj.id, meta);
      return meta;
    }),
    getOsmPacks: vi.fn(async () => [...packs.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)))),
    getOsmPack: vi.fn(async id => packs.get(id) || null),
    deleteOsmPack: vi.fn(async id => {
      packs.delete(id);
      for (const k of [...cells.keys()]) {
        if (k.startsWith(id + ':')) cells.delete(k);
      }
    }),
    getOsmPackCells: vi.fn(async (packId, cellKeys) =>
      [...new Set(cellKeys)].map(ck => cells.get(packId + ':' + ck)).filter(Boolean)),
  };
}

// Build a rich California-NorCal mock pack covering [-123, 37, -119, 41]
// Cell for lat 38.70, lng -120.80 at 0.25 deg: floor(38.70/0.25)=154, floor(-120.80/0.25)=-484
const PACK_OSM_TS = '2026-11-20T00:00:00Z';
function makeRichTestPack({ poleCount = 3, xssInject = false } = {}) {
  const poles = [];
  for (let i = 0; i < poleCount; i++) {
    poles.push([38.68 + (i % 100) * 0.0002, -120.82 + Math.floor(i / 100) * 0.0002]);
  }
  const safeOrXss = s => xssInject ? `${s} <img src=x onerror=alert(1)>` : s;
  const cellData = {
    wires: [
      { id: 5001, c: 'power_line', v: '115000', op: 'PG&E', ref: 'T-1', g: encodeDelta([[38.69, -120.82], [38.71, -120.78]]) },
    ],
    towers: [
      { id: 9001, k: 'silo', n: 'Valley Grain Silo', h: '28 m', lat: 38.701, lng: -120.801 },
      { id: 9002, k: 'lookout', n: 'Robbs Peak Lookout', h: '15 m', lat: 38.702, lng: -120.802 },
      { id: 9003, k: 'power_tower', h: '40 m', lat: 38.703, lng: -120.803 },
      { id: 9004, k: 'wind_turbine', h: '80 m', lat: 38.704, lng: -120.804 },
    ],
    poles: encodeDelta(poles),
    trails: [
      { id: 7001, n: 'Caples Creek Trail', t: 'path', sf: 'dirt', sc: 'hiking', g: encodeDelta([[38.695, -120.81], [38.705, -120.79]]) },
    ],
    unnamed_tracks: [
      { id: 7101, t: 'track', sf: 'gravel', tt: 'grade3', g: encodeDelta([[38.692, -120.815], [38.698, -120.795]]) },
    ],
    substations: [
      { id: 7201, k: 'substation', n: safeOrXss('El Dorado Sub'), v: '115000', op: safeOrXss('PG&E'), lat: 38.705, lng: -120.805 },
    ],
    aviation_sports: [
      { id: 7301, k: 'free_flying', site: 'takeoff', n: safeOrXss('Ridge Launch'), lat: 38.706, lng: -120.806 },
      { id: 7302, k: 'runway', n: 'Backcountry Strip 09/27', lat: 38.707, lng: -120.807, g: encodeDelta([[38.707, -120.812], [38.707, -120.802]]) },
    ],
    emergency_stations: [
      { id: 7401, k: 'fire_station', n: safeOrXss('Station 25'), op: 'CalFire', lat: 38.708, lng: -120.808 },
    ],
    sensitive_sites: [
      {
        id: 7501, k: 'school', n: safeOrXss('Sierra Elementary'), lat: 38.709, lng: -120.809,
        p: encodeDelta([[38.708, -120.810], [38.708, -120.808], [38.710, -120.808], [38.710, -120.810], [38.708, -120.810]]),
      },
      { id: 7502, k: 'military', n: 'Radar Site Alpha', lat: 38.711, lng: -120.811 },
    ],
    barriers: [
      { id: 7601, k: 'gate', acc: safeOrXss('private'), n: safeOrXss('Timber Gate'), lat: 38.712, lng: -120.812 },
    ],
    staging: [
      { id: 7701, k: 'trailhead', n: safeOrXss('Pine Creek TH'), acc: 'yes', lat: 38.713, lng: -120.813 },
    ],
    railways: [
      { id: 7801, k: 'rail', n: safeOrXss('Placerville Branch'), op: 'UP', g: encodeDelta([[38.688, -120.82], [38.688, -120.78]]) },
    ],
    landmarks: [
      { id: 7901, k: 'peak', n: safeOrXss('Mount Tallac'), ele: '2967', lat: 38.714, lng: -120.814 },
      { id: 7902, k: 'cliff', n: 'Lovers Leap Cliff', ele: '1850', lat: 38.715, lng: -120.815, g: encodeDelta([[38.715, -120.818], [38.716, -120.812]]) },
    ],
  };

  return {
    v: 1,
    id: 'california-norcal',
    name: 'California — NorCal',
    state: 'CA',
    region: 'west',
    bbox: [-123.0, 37.0, -119.0, 41.0],
    cellDeg: 0.25,
    osmTimestamp: PACK_OSM_TS,
    builtAt: '2026-11-21T02:00:00Z',
    attribution: '© OpenStreetMap contributors (ODbL 1.0)',
    airports: [
      { id: 101, t: 'aerodrome', n: 'Placerville Airport', icao: 'KPVF', loc: 'PVF', ele: '788', lat: 38.724, lng: -120.753 },
      { id: 102, t: 'airstrip', n: 'Swansboro Airstrip', loc: '01CL', ele: '800', lat: 38.79, lng: -120.74 },
    ],
    hospitals: [
      { id: 201, k: 'hospital', n: 'Marshall Medical Center', em: 'yes', city: 'Placerville', lat: 38.726, lng: -120.805 },
      { id: 202, k: 'helipad', n: 'Marshall Helipad', lat: 38.725, lng: -120.804 },
    ],
    cells: {
      '154_-484': cellData,
    },
  };
}

let store;
const AREA_CENTER = { lat: 38.70, lng: -120.80 };
const AREA_BOUNDS = makeBounds(-120.83, 38.68, -120.77, 38.73);

beforeEach(() => {
  document.body.innerHTML = APP_BODY;
  S.map = makeMockMap();
  S.drawnItems = new MockGroup();
  S.mapLayers = {};
  S.sectionMeta = {};
  S.dataSourceErrors = {};
  S.dataSourceOkAt = {};
  S._dataArea = {};
  S.nearbyAirports = [];
  S.wireHazardCounts = {};
  S.utilityWireCounts = {};
  S.towerCount = 0;
  S.nwsAlerts = [];
  S.faaCharts = {};
  S.viewsheds = [];
  S.layerSections = new Set();
  S.plansMode = false;
  S.areaCenter = AREA_CENTER;
  S.areaBounds = AREA_BOUNDS;
  S.currentArea = { getBounds: () => AREA_BOUNDS };
  S._osmPacks = null;
  S._osmManifestPacks = [];
  S._osmManifestLoaded = false;
  S._osmManifestUrls = null;
  S._osmPackBusy = false;
  S._osmExtraMeta = {};

  store = createMockPackStore();
  globalThis.saveOsmPack = store.saveOsmPack;
  globalThis.getOsmPacks = store.getOsmPacks;
  globalThis.getOsmPack = store.getOsmPack;
  globalThis.deleteOsmPack = store.deleteOsmPack;
  globalThis.getOsmPackCells = store.getOsmPackCells;
  globalThis.decompressGzipJson = decompressGzipJson;
  globalThis.formatAge = formatAge;
  globalThis.areaKey = (lat, lng) => `${lat.toFixed(3)}_${lng.toFixed(3)}`;
  globalThis.cacheApiResponse = vi.fn(async () => {});
  globalThis.getCachedApiResponse = vi.fn(async () => null);
  globalThis.clearApiCache = vi.fn(async () => {});
  globalThis.setLastDataTimestamp = vi.fn();
  globalThis.isOnline = () => true;
});

afterEach(() => {
  [
    'saveOsmPack', 'getOsmPacks', 'getOsmPack', 'deleteOsmPack', 'getOsmPackCells',
    'decompressGzipJson', 'formatAge', 'areaKey', 'cacheApiResponse', 'getCachedApiResponse',
    'clearApiCache', 'setLastDataTimestamp', 'isOnline', 'fetch',
  ].forEach(k => delete globalThis[k]);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

// ============================================================
// 1. OVERPASS REGRESSION CHECK (NO PACK INSTALLED)
// ============================================================
describe('Overpass fallback regression when no OSM pack is installed', () => {
  it('calls Overpass as before for airports, hospitals, wires, and trails, and extra layers is a silent no-op', async () => {
    const overpassResp = { elements: [], osm3s: { timestamp_osm_base: new Date().toISOString() } };
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => overpassResp,
    }));

    await fetchNearbyAirports(AREA_CENTER, AREA_BOUNDS);
    await fetchHospitals(AREA_BOUNDS);
    await fetchWireHazards(AREA_BOUNDS);
    await fetchTrails(AREA_BOUNDS);
    const extraRan = await fetchOsmExtraLayers(AREA_BOUNDS);

    // All 4 existing fetchers hit Overpass; extra layers silently skipped
    expect(globalThis.fetch).toHaveBeenCalledTimes(4);
    expect(globalThis.fetch.mock.calls.every(c => String(c[0]).includes('overpass'))).toBe(true);
    expect(extraRan).toBe(false);
    OSM_EXTRA_LAYER_IDS.forEach(id => expect(S.mapLayers[id]).toBeUndefined());
  });
});

// ============================================================
// 2. ZERO-OVERPASS LOCAL PACK QUERYING FOR EXISTING 4 LAYERS
// ============================================================
describe('Zero-Overpass local pack querying for airports, hospitals, wires/towers, and trails', () => {
  it('serves all 4 layers from installed pack with ZERO fetch calls and honest OSM pack freshness', async () => {
    await store.saveOsmPack(makeRichTestPack(), { sizeBytes: 1200000 });
    _invalidateOsmPacksCache();

    globalThis.fetch = vi.fn(() => { throw new Error('Overpass must NOT be called when pack covers area'); });

    await fetchNearbyAirports(AREA_CENTER, AREA_BOUNDS);
    await fetchHospitals(AREA_BOUNDS);
    await fetchWireHazards(AREA_BOUNDS);
    await fetchTrails(AREA_BOUNDS);

    expect(globalThis.fetch).not.toHaveBeenCalled();

    // Airports: aerodrome + airstrip both parsed (with FAA LID support)
    expect(S.nearbyAirports.length).toBe(2);
    expect(S.nearbyAirports.map(a => a.icao).sort()).toEqual(['01CL', 'KPVF']);
    expect(S.sectionMeta.airspace.sources.airports).toMatchObject({
      status: 'cached',
      cachedAt: Date.parse(PACK_OSM_TS),
      cachedLabel: 'OSM pack',
      error: null,
    });

    // Hospitals & helipads
    expect(S.mapLayers.hospitals.getLayers()).toHaveLength(2);
    expect(document.getElementById('terrHospitals').textContent).toContain('1 hospitals');
    expect(document.getElementById('terrHospitals').textContent).toContain('1 helipads');
    expect(S.sectionMeta.hospitals).toMatchObject({
      status: 'cached',
      cachedAt: Date.parse(PACK_OSM_TS),
      cachedLabel: 'OSM pack',
      error: null,
    });
    expect(document.getElementById('hospitalsStatus').textContent).toMatch(/OSM PACK/);
    expect(document.getElementById('hospitalsStatus').textContent).not.toMatch(/LIVE/);

    // Wires + expanded TOWER_TYPES (silo, lookout, power_tower, wind_turbine)
    expect(S.wireHazardCounts.power_line).toBe(1);
    expect(S.towerCount).toBe(4);
    const towerPopups = S.mapLayers.cell_towers.getLayers().map(l => l.getPopup().getContent());
    expect(towerPopups.some(p => p.includes('Silo'))).toBe(true);
    expect(towerPopups.some(p => p.includes('Fire Lookout'))).toBe(true);
    expect(towerPopups.some(p => p.includes('Power Tower'))).toBe(true);
    expect(towerPopups.some(p => p.includes('Wind Turbine'))).toBe(true);
    expect(S.sectionMeta.obstacles.sources.wire).toMatchObject({
      status: 'cached',
      cachedAt: Date.parse(PACK_OSM_TS),
      cachedLabel: 'OSM pack',
      error: null,
    });
    expect(document.getElementById('wireStatus').textContent).toContain('OSM PACK 2026-11-20');

    // Trails
    expect(S.mapLayers.trails.getLayers()).toHaveLength(1);
    expect(document.getElementById('terrTrails').textContent).toContain('1 named trail');
    expect(S.sectionMeta.trails).toMatchObject({
      status: 'cached',
      cachedAt: Date.parse(PACK_OSM_TS),
      cachedLabel: 'OSM pack',
      error: null,
    });
    expect(document.getElementById('trailsStatus').textContent).toMatch(/OSM PACK/);

    // Data honesty: zero data-source errors and freshness line uses "OSM pack" label
    expect(Object.keys(S.dataSourceErrors)).toHaveLength(0);
    const trailMetaLine = core.buildSectionMetaLine(S.sectionMeta.trails, Date.now());
    expect(trailMetaLine.text).toMatch(/^OSM pack /);
  });

  it('falls back to Overpass when area straddles outside an installed pack bbox', async () => {
    await store.saveOsmPack(makeRichTestPack(), { sizeBytes: 1200000 });
    _invalidateOsmPacksCache();

    // Near eastern border (-119.0): padded bounds cross into Nevada (not installed)
    const borderBounds = makeBounds(-119.05, 38.9, -118.95, 39.0);
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ elements: [], osm3s: { timestamp_osm_base: new Date().toISOString() } }),
    }));

    await fetchHospitals(borderBounds);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});

// ============================================================
// 3. ALL 10 EXTRA LAYERS, POPUPS, XSS, TOGGLE, CLEAR, EXPORT
// ============================================================
describe('10 new toggleable OSM extra layers, popups, aggregation, and exports', () => {
  it('renders all 10 extra layers with polygons, peak tooltips, runway lines, poles cap, and default-off isolation', async () => {
    await store.saveOsmPack(makeRichTestPack({ poleCount: 2600 }), { sizeBytes: 2500000 });
    _invalidateOsmPacksCache();

    const loaded = await fetchOsmExtraLayers(AREA_BOUNDS);
    expect(loaded).toBe(true);

    // Every one of the 10 layers has rendered features
    for (const id of OSM_EXTRA_LAYER_IDS) {
      expect(S.mapLayers[id], id).toBeTruthy();
      expect(S.mapLayers[id].getLayers().length, id).toBeGreaterThan(0);
    }

    // Default-OFF layers must NOT be attached to S.map until toggled on
    for (const offId of ['osm_poles', 'osm_unnamed_tracks', 'osm_staging']) {
      expect(S.map.hasLayer(S.mapLayers[offId]), `${offId} defaultOff`).toBe(false);
    }
    // Default-ON layers ARE attached to S.map
    for (const onId of [
      'osm_substations', 'osm_aviation_sports', 'osm_emergency_stations',
      'osm_sensitive_sites', 'osm_barriers', 'osm_railways', 'osm_landmarks',
    ]) {
      expect(S.map.hasLayer(S.mapLayers[onId]), `${onId} defaultOn`).toBe(true);
    }

    // osm_poles: capped at 2500 circleMarkers + truncation note in popup & layer control
    const poleLayers = S.mapLayers.osm_poles.getLayers();
    expect(poleLayers).toHaveLength(2500);
    expect(poleLayers[0]).toBeInstanceOf(L.CircleMarker);
    expect(poleLayers[0].options.radius).toBe(2.5);
    expect(poleLayers[0].getPopup().getContent()).toContain('2,500');
    expect(poleLayers[0].getPopup().getContent()).toContain('2,600');
    const layerHtml = document.getElementById('layerList').innerHTML;
    expect(layerHtml).toContain('2500/2600 cap');

    // osm_sensitive_sites: L.Polygon for polygon item, L.Marker fallback for centroid-only item, Part 107 label
    const sensLayers = S.mapLayers.osm_sensitive_sites.getLayers();
    expect(sensLayers.some(l => l instanceof L.Polygon)).toBe(true);
    expect(sensLayers.some(l => l instanceof L.Marker)).toBe(true);
    expect(sensLayers[0].getPopup().getContent()).toContain('Part 107 / Sensitive Site');

    // osm_aviation_sports: polyline + marker for runway
    const avLayers = S.mapLayers.osm_aviation_sports.getLayers();
    expect(avLayers.some(l => l instanceof L.Polyline && !(l instanceof L.Polygon))).toBe(true);
    expect(avLayers.some(l => l instanceof L.Marker)).toBe(true);

    // osm_barriers: highlights private/restricted access
    const barrierPopup = S.mapLayers.osm_barriers.getLayers()[0].getPopup().getContent();
    expect(barrierPopup).toContain('private');
    expect(barrierPopup).toContain('Restricted/Locked');

    // osm_landmarks: peak has permanent name + elevation ft tooltip, cliff renders as polyline
    const lmLayers = S.mapLayers.osm_landmarks.getLayers();
    const peakMarker = lmLayers.find(l => l instanceof L.Marker);
    const cliffLine = lmLayers.find(l => l instanceof L.Polyline && !(l instanceof L.Polygon));
    expect(peakMarker).toBeTruthy();
    expect(cliffLine).toBeTruthy();
    expect(peakMarker.getTooltip()).toBeTruthy();
    expect(peakMarker.getTooltip().options.permanent).toBe(true);
    expect(peakMarker.getTooltip().content).toContain('Mount Tallac');
    expect(peakMarker.getTooltip().content).toContain('9,734 ft');
    expect(peakMarker.getPopup().getContent()).toContain('9,734 ft');

    // Layer control sections: Wire Hazards, Facilities, Ground Access, and new Landmarks & Peaks
    const list = document.getElementById('layerList');
    expect(list.querySelector('[data-section="wires"]')).toBeTruthy();
    expect(list.querySelector('[data-section="facilities"]')).toBeTruthy();
    expect(list.querySelector('[data-section="ground_access"]')).toBeTruthy();
    expect(list.querySelector('[data-section="landmarks"]')).toBeTruthy();
    expect(list.querySelectorAll('h4[data-section]').length)
      .toBe(list.querySelectorAll('div[data-section-body]').length);

    // Toggling default-off layer ON attaches it to S.map; toggling OFF removes it
    const polesRow = list.querySelector('[data-layer="osm_poles"]');
    expect(polesRow.classList.contains('active')).toBe(false);
    toggleLayer('osm_poles', polesRow);
    expect(S.map.hasLayer(S.mapLayers.osm_poles)).toBe(true);
    expect(polesRow.classList.contains('active')).toBe(true);
    toggleLayer('osm_poles', polesRow);
    expect(S.map.hasLayer(S.mapLayers.osm_poles)).toBe(false);
  });

  it('escapes all OSM strings against XSS and includes OpenStreetMap attribution in every popup', async () => {
    await store.saveOsmPack(makeRichTestPack({ poleCount: 2, xssInject: true }), { sizeBytes: 1000 });
    _invalidateOsmPacksCache();

    await fetchOsmExtraLayers(AREA_BOUNDS);

    for (const id of OSM_EXTRA_LAYER_IDS) {
      const layers = S.mapLayers[id].getLayers();
      expect(layers.length, id).toBeGreaterThan(0);
      for (const lyr of layers) {
        const html = lyr.getPopup().getContent();
        expect(html, `${id} attribution`).toContain('© OpenStreetMap contributors');
        expect(html, `${id} no raw XSS tag`).not.toContain('<img src=x');
        if (lyr.getTooltip && lyr.getTooltip()) {
          expect(lyr.getTooltip().content, `${id} tooltip XSS`).not.toContain('<img src=x');
        }
      }
    }
  });

  it('supports aggregated click popups, clearArea/_dropAreaData, and KML + GeoJSON exports with styles & disclaimers', async () => {
    await store.saveOsmPack(makeRichTestPack({ poleCount: 2 }), { sizeBytes: 1000 });
    _invalidateOsmPacksCache();

    await fetchOsmExtraLayers(AREA_BOUNDS);

    // Aggregated click hit-test on peak landmark and inside sensitive site polygon
    const peakHits = collectFeaturesAt({ lat: 38.714, lng: -120.814 });
    expect(peakHits.some(h => h.label === 'Peaks & Landmarks (OSM)' && h.content.includes('Mount Tallac'))).toBe(true);

    const sensHits = collectFeaturesAt({ lat: 38.709, lng: -120.809 });
    expect(sensHits.some(h => h.label === 'Sensitive Sites (Part 107)' && h.content.includes('Sierra Elementary'))).toBe(true);

    // Turn on default-off layers so all 10 export
    setLayerVisible('osm_poles', true);
    setLayerVisible('osm_unnamed_tracks', true);
    setLayerVisible('osm_staging', true);

    // Verify _exportStyleForLayer maps every extra layer to OSM_EXTRA_LAYERS[id].kmlStyle
    for (const id of OSM_EXTRA_LAYER_IDS) {
      expect(_exportStyleForLayer(id)).toBe(core.OSM_EXTRA_LAYERS[id].kmlStyle);
    }
    // Verify safety-relevant layers carry EXPORT_DISCLAIMER
    for (const safeId of ['osm_poles', 'osm_substations', 'osm_aviation_sports', 'osm_sensitive_sites', 'osm_barriers']) {
      expect(_exportNeedsDisclaimer(safeId), safeId).toBe(true);
    }

    // KML export includes all 10 folders, styles, polygon, and disclaimer
    const kml = gatherVisibleLayerFolders(null);
    expect(kml).toContain('<Folder><name>Peaks &amp; Landmarks (OSM)</name>');
    expect(kml).toContain('<styleUrl>#landmark</styleUrl>');
    expect(kml).toContain('<styleUrl>#sensitive</styleUrl>');
    expect(kml).toContain('<styleUrl>#pole</styleUrl>');
    expect(kml).toContain('<styleUrl>#substation</styleUrl>');
    expect(kml).toContain('<styleUrl>#aviationSport</styleUrl>');
    expect(kml).toContain('<styleUrl>#station</styleUrl>');
    expect(kml).toContain('<styleUrl>#barrier</styleUrl>');
    expect(kml).toContain('<styleUrl>#staging</styleUrl>');
    expect(kml).toContain('<styleUrl>#railway</styleUrl>');
    expect(kml).toContain('<Polygon>');
    expect(kml).toContain(EXPORT_DISCLAIMER);

    // GeoJSON export preserves folder integrity for all 10 OSM extra layers
    const groups = collectExportFolderGroups(null);
    const feats = folderGroupsToGeoJsonFeatures(groups, _uuid);
    const folders = feats.filter(f => f.properties.class === 'Folder');
    const titles = folders.map(f => f.properties.title);
    expect(titles).toContain('Peaks & Landmarks (OSM)');
    expect(titles).toContain('Sensitive Sites (Part 107)');
    expect(titles).toContain('Utility Poles (OSM)');
    expect(feats.some(f => f.geometry && f.geometry.type === 'Polygon')).toBe(true);

    // clearArea / _dropAreaData clears all 10 extra layers
    OSM_EXTRA_LAYER_IDS.forEach(id => expect(AREA_DATA_LAYERS).toContain(id));
    _dropAreaData();
    OSM_EXTRA_LAYER_IDS.forEach(id => expect(S.mapLayers[id].getLayers().length, id).toBe(0));
  });
});

// ============================================================
// 4. CONFIG -> OFFLINE OSM PACKS UI FLOWS
// ============================================================
describe('Config UI: download, update detection, search, import, clearAllCaches safety, and deletion', () => {
  const westUrl = 'https://example.test/west/manifest.json';
  const eastUrl = 'https://example.test/east/manifest.json';

  it('lists regions from manifests, downloads a .json.gz pack, detects updates, preserves on clearAllCaches, and deletes cleanly', async () => {
    const packV1 = makeRichTestPack({ poleCount: 5 });
    const packV2 = Object.assign({}, packV1, { osmTimestamp: '2026-11-27T00:00:00Z' });
    const gzV1 = zlib.gzipSync(Buffer.from(JSON.stringify(packV1), 'utf8'));
    const gzV2 = zlib.gzipSync(Buffer.from(JSON.stringify(packV2), 'utf8'));

    let currentVersion = 1;
    const westManifest = () => ({
      schemaVersion: 1,
      repo: 'west',
      baseUrl: 'https://example.test/west/',
      generatedAt: '2026-11-27T00:00:00Z',
      attribution: '© OpenStreetMap contributors (ODbL 1.0)',
      packs: [{
        id: 'california-norcal',
        name: 'California — NorCal',
        state: 'CA',
        region: 'west',
        file: 'packs/california-norcal.json.gz',
        bbox: packV1.bbox,
        osmTimestamp: currentVersion === 1 ? packV1.osmTimestamp : packV2.osmTimestamp,
        builtAt: '2026-11-21T02:00:00Z',
        sizeBytes: currentVersion === 1 ? gzV1.byteLength : gzV2.byteLength,
        sha256: currentVersion === 1 ? 'aaa111' : 'bbb222',
      }],
    });
    const eastManifest = {
      schemaVersion: 1,
      repo: 'east',
      baseUrl: 'https://example.test/east/',
      generatedAt: '2026-11-27T00:00:00Z',
      attribution: '© OpenStreetMap contributors (ODbL 1.0)',
      packs: [{
        id: 'delaware',
        name: 'Delaware',
        state: 'DE',
        region: 'east',
        file: 'packs/delaware.json.gz',
        bbox: [-75.8, 38.4, -75.0, 39.9],
        osmTimestamp: '2026-11-20T00:00:00Z',
        sizeBytes: 500000,
        sha256: 'ccc333',
      }],
    };

    S._osmManifestUrls = [westUrl, eastUrl];
    globalThis.fetch = vi.fn(async url => {
      if (url === westUrl) return { ok: true, status: 200, json: async () => westManifest() };
      if (url === eastUrl) return { ok: true, status: 200, json: async () => eastManifest };
      if (url.endsWith('california-norcal.json.gz')) {
        const buf = currentVersion === 1 ? gzV1 : gzV2;
        const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        return { ok: true, status: 200, headers: { get: () => String(ab.byteLength) }, arrayBuffer: async () => ab };
      }
      return { ok: false, status: 404 };
    });

    // ODbL attribution notice is present in the HTML card
    expect(document.getElementById('osmPacksSection').textContent).toContain('OpenStreetMap contributors (ODbL 1.0)');

    // 1. Check for Updates populates select with merged West + East packs
    await refreshOsmPackManifests(true);
    const sel = document.getElementById('osmPackSelect');
    expect(sel.options.length).toBe(2);

    // Search filter narrows options
    const search = document.getElementById('osmPackSearch');
    search.value = 'norcal';
    renderOsmPackSelect();
    expect(sel.options.length).toBe(1);
    expect(sel.options[0].value).toBe('california-norcal');

    // 2. Download selected pack (gzipped v1)
    sel.value = 'california-norcal';
    const ok1 = await downloadSelectedOsmPack();
    expect(ok1).toBe(true);
    expect(store.packs.has('california-norcal')).toBe(true);
    expect(document.getElementById('osmPackSummary').textContent).toContain('1 pack installed');
    expect(document.getElementById('osmPackSummary').textContent).not.toContain('update available');
    expect(document.getElementById('osmPackInstalledList').textContent).toContain('California — NorCal');
    expect(document.getElementById('osmPackCacheNote').textContent).toContain('preserved by Clear All Caches');

    // 3. clearAllCaches() does NOT delete OSM packs
    clearAllCaches();
    expect(store.deleteOsmPack).not.toHaveBeenCalled();
    expect(store.packs.has('california-norcal')).toBe(true);
    expect(document.getElementById('cacheStatus').textContent).toContain('1 offline OSM pack preserved');

    // 4. Newer manifest triggers update badge + Update button, and Update installs v2
    currentVersion = 2;
    await refreshOsmPackManifests(true);
    expect(document.getElementById('osmPackSummary').textContent).toContain('1 update available');
    const row = document.querySelector('#osmPackInstalledList .osm-pack-row[data-pack-id="california-norcal"]');
    const updBtn = [...row.querySelectorAll('button')].find(b => b.textContent === 'Update');
    expect(updBtn).toBeTruthy();

    await downloadOsmPack('california-norcal');
    expect(store.packs.get('california-norcal').sha256).toBe('bbb222');
    expect(document.getElementById('osmPackSummary').textContent).not.toContain('update available');

    // 5. Delete removes pack from storage & updates UI
    const okDel = await removeOsmPack('california-norcal');
    expect(okDel).toBe(true);
    expect(store.packs.has('california-norcal')).toBe(false);
    expect(document.getElementById('osmPackSummary').textContent).toBe('No packs installed');
    expect(document.getElementById('osmPackInstalledList').children.length).toBe(0);
  });

  it('imports a local .json.gz pack file for air-gapped field use', async () => {
    const pack = makeRichTestPack({ poleCount: 2 });
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify(pack), 'utf8'));
    const ab = gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength);
    const fakeInput = {
      files: [{ name: 'california-norcal.json.gz', size: ab.byteLength, arrayBuffer: async () => ab }],
      value: 'C:\\fakepath\\california-norcal.json.gz',
    };

    const ok = await importOsmPackFile(fakeInput);
    expect(ok).toBe(true);
    expect(store.packs.has('california-norcal')).toBe(true);
    expect(fakeInput.value).toBe('');
    expect(document.getElementById('osmPackSummary').textContent).toContain('1 pack installed');
  });
});
