// ============================================================
// SAR Preflight — Offline & PWA Module
// IndexedDB caching, staleness tracking, connectivity, notifications
// ============================================================

const SAR_DB_NAME = 'sar-preflight-db';
const SAR_DB_VERSION = 4;

// TTL per endpoint in milliseconds
const ENDPOINT_TTL = {
  weather:    30 * 60 * 1000,       // 30 min
  aqi:        30 * 60 * 1000,       // 30 min
  kp:         60 * 60 * 1000,       // 1 hr
  swpc_scales: 60 * 60 * 1000,      // 1 hr — NOAA solar-flare levels and daily chances
  elevation:  7 * 24 * 60 * 60000,  // 7 days
  sunrise:    24 * 60 * 60 * 1000,  // 24 hr
  overpass:   7 * 24 * 60 * 60000,  // 7 days
  airports:   7 * 24 * 60 * 60000,  // 7 days
  nws:        15 * 60 * 1000,       // 15 min
  radar_meta: 5 * 60 * 1000,        // 5 min
  tfr_import: 60 * 60 * 1000,       // 1 hr — matches "verify <=1hr before launch"
  canopytile: 90 * 24 * 60 * 60000, // 90 days — Meta canopy COG byte-range blocks (offline tile cache)
  canopy:     90 * 24 * 60 * 60000, // 90 days — resampled canopy grids per AOI
  dem:        90 * 24 * 60 * 60000, // 90 days — 3DEP DEM rasters per AOI
  canopyedit: 365 * 24 * 60 * 60000, // 1 yr — user canopy-edit op log (kept until cache clear)
  naipidx:    365 * 24 * 60 * 60000, // 1 yr — NAIP-CHM per-block lookup files (static dataset; offline mirror)
  // Ground access / land / water / hospitals — slow-changing infrastructure (30 days)
  usfs_roads:  30 * 24 * 60 * 60000,
  usfs_trails: 30 * 24 * 60 * 60000,
  mvum_roads:  30 * 24 * 60 * 60000,
  mvum_trails: 30 * 24 * 60 * 60000,
  blm_gtlf:    30 * 24 * 60 * 60000,
  public_lands: 30 * 24 * 60 * 60000,
  nhd_water:   30 * 24 * 60 * 60000,
  hospitals:   30 * 24 * 60 * 60000,
  trails:      30 * 24 * 60 * 60000,
  cell_coverage: 180 * 24 * 60 * 60000, // 180 days — bundled FCC LTE, refreshed ~2×/yr
  parcels:     90 * 24 * 60 * 60000, // 90 days — parcel fabric changes slowly; DWR refresh is quarterly
  utility_wires: 30 * 24 * 60 * 60000, // 30 days — CA transmission lines (CEC) change slowly
  geocode:     30 * 24 * 60 * 60000, // 30 days — place names and street addresses change on a scale of years
  response_route: 7 * 24 * 60 * 60000, // 7 days — routed drive legs, used ONLY as a labelled fallback when routing fails
};

// --- Raster cache (ArrayBuffers / typed arrays — structured-cloneable) ---
// Thin wrappers over the apiCache store so fetched DEM/canopy rasters survive
// offline. `kind` is one of the raster ENDPOINT_TTL keys above.
async function cacheRaster(kind, key, payload) {
  return cacheApiResponse(kind, key, payload);
}

async function getCachedRaster(kind, key) {
  return getCachedApiResponse(kind, key);
}

// --- IndexedDB Helpers ---

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SAR_DB_NAME, SAR_DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('apiCache')) {
        const store = db.createObjectStore('apiCache', { keyPath: 'id' });
        store.createIndex('endpoint', 'endpoint', { unique: false });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains('tileRegions')) {
        db.createObjectStore('tileRegions', { keyPath: 'regionId' });
      }
      if (!db.objectStoreNames.contains('appState')) {
        db.createObjectStore('appState', { keyPath: 'key' });
      }
      // Version 2 stores
      if (!db.objectStoreNames.contains('sopProfiles')) {
        db.createObjectStore('sopProfiles', { keyPath: 'name' });
      }
      if (!db.objectStoreNames.contains('missionLogs')) {
        const ml = db.createObjectStore('missionLogs', { keyPath: 'id', autoIncrement: true });
        ml.createIndex('timestamp', 'timestamp', { unique: false });
        ml.createIndex('areaKey', 'areaKey', { unique: false });
      }
      // Version 3 store: saved observer viewsheds (mask + grid), scoped per area.
      if (!db.objectStoreNames.contains('viewsheds')) {
        const vs = db.createObjectStore('viewsheds', { keyPath: 'id' });
        vs.createIndex('areaKey', 'areaKey', { unique: false });
        vs.createIndex('computedAt', 'computedAt', { unique: false });
      }
      // Version 4 stores: offline US OSM data packs (metadata + 0.25° spatial cells).
      if (!db.objectStoreNames.contains('osmPacks')) {
        db.createObjectStore('osmPacks', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('osmPackCells')) {
        const cells = db.createObjectStore('osmPackCells', { keyPath: 'id' });
        cells.createIndex('packId', 'packId', { unique: false });
      }
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = e => reject(e.target.error);
  });
}

// Settle a write/delete transaction: resolve on complete, REJECT on error or
// abort (a quota abort fires only onabort). A promise waiting on oncomplete
// alone never settled when the transaction failed.
function _txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

function areaKey(lat, lng) {
  return `${lat.toFixed(3)}_${lng.toFixed(3)}`;
}

async function cacheApiResponse(endpoint, key, data) {
  try {
    const db = await openDB();
    const tx = db.transaction('apiCache', 'readwrite');
    tx.objectStore('apiCache').put({
      id: `${endpoint}_${key}`,
      endpoint,
      areaKey: key,
      data,
      timestamp: Date.now(),
    });
    return _txDone(tx);
  } catch (e) {
    console.warn('IndexedDB cache write failed:', e);
  }
}

async function getCachedApiResponse(endpoint, key) {
  try {
    const db = await openDB();
    const tx = db.transaction('apiCache', 'readonly');
    const req = tx.objectStore('apiCache').get(`${endpoint}_${key}`);
    return new Promise((resolve, reject) => {
      req.onsuccess = () => {
        const record = req.result;
        if (!record) return resolve(null);
        const age = Date.now() - record.timestamp;
        const ttl = ENDPOINT_TTL[endpoint] || 30 * 60 * 1000;
        record.status = classifyStaleness(age, ttl);
        resolve(record);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('IndexedDB cache read failed:', e);
    return null;
  }
}

// All cached records for one endpoint whose key starts with `prefix`, newest
// first. Used where a cache key embeds context that may legitimately differ on
// a later lookup (e.g. the geocode key embeds the map anchor, so the same
// search from a different map position would otherwise miss offline).
async function getCachedApiResponsesByPrefix(endpoint, prefix) {
  try {
    const db = await openDB();
    const tx = db.transaction('apiCache', 'readonly');
    const idx = tx.objectStore('apiCache').index('endpoint');
    const req = idx.getAll(IDBKeyRange.only(endpoint));
    return new Promise((resolve, reject) => {
      req.onsuccess = () => {
        const ttl = ENDPOINT_TTL[endpoint] || 30 * 60 * 1000;
        const now = Date.now();
        const out = (req.result || [])
          .filter(r => r && typeof r.areaKey === 'string' && r.areaKey.indexOf(prefix) === 0)
          .sort((a, b) => b.timestamp - a.timestamp);
        out.forEach(r => { r.status = classifyStaleness(now - r.timestamp, ttl); });
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('IndexedDB cache prefix read failed:', e);
    return [];
  }
}

async function clearApiCache(endpoint) {
  try {
    const db = await openDB();
    const tx = db.transaction('apiCache', 'readwrite');
    const store = tx.objectStore('apiCache');
    if (endpoint) {
      const idx = store.index('endpoint');
      const req = idx.openCursor(IDBKeyRange.only(endpoint));
      req.onsuccess = e => {
        const cursor = e.target.result;
        if (cursor) { cursor.delete(); cursor.continue(); }
      };
    } else {
      store.clear();
    }
    return _txDone(tx);
  } catch (e) {
    console.warn('IndexedDB cache clear failed:', e);
  }
}

// --- App State Persistence ---

async function saveAppState(key, value) {
  try {
    const db = await openDB();
    const tx = db.transaction('appState', 'readwrite');
    tx.objectStore('appState').put({ key, value, timestamp: Date.now() });
    return _txDone(tx);
  } catch (e) {
    console.warn('AppState save failed:', e);
  }
}

async function getAppState(key) {
  try {
    const db = await openDB();
    const tx = db.transaction('appState', 'readonly');
    const req = tx.objectStore('appState').get(key);
    return new Promise(resolve => {
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

// --- Tile Region Tracking ---

async function saveTileRegion(regionId, metadata) {
  try {
    const db = await openDB();
    const tx = db.transaction('tileRegions', 'readwrite');
    tx.objectStore('tileRegions').put({ regionId, ...metadata, timestamp: Date.now() });
    return _txDone(tx);
  } catch (e) {
    console.warn('Tile region save failed:', e);
  }
}

async function getTileRegions() {
  try {
    const db = await openDB();
    const tx = db.transaction('tileRegions', 'readonly');
    const req = tx.objectStore('tileRegions').getAll();
    return new Promise(resolve => {
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch (e) {
    return [];
  }
}

async function deleteTileRegion(regionId) {
  try {
    const db = await openDB();
    const tx = db.transaction('tileRegions', 'readwrite');
    tx.objectStore('tileRegions').delete(regionId);
    return _txDone(tx);
  } catch (e) {
    console.warn('Tile region delete failed:', e);
  }
}

// --- Staleness Classification ---

function classifyStaleness(ageMs, ttlMs) {
  if (ageMs <= ttlMs) return 'fresh';
  if (ageMs <= ttlMs * 4) return 'stale';
  return 'expired';
}

function formatAge(ms) {
  if (ms < 60000) return '<1m';
  if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
  if (ms < 86400000) return `${Math.round(ms / 3600000)}h`;
  return `${Math.round(ms / 86400000)}d`;
}

// --- Connectivity Monitoring ---

let _isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
let _lastDataTimestamp = null;

function initConnectivity() {
  if (typeof window === 'undefined') return;
  window.addEventListener('online', _onConnectivityChange);
  window.addEventListener('offline', _onConnectivityChange);
}

function _onConnectivityChange() {
  _isOnline = navigator.onLine;
  updateConnectivityUI();
  // Re-check the FAA sectional edition (refreshes the chart if a newer one exists)
  if (typeof resolveSectionalEdition === 'function') resolveSectionalEdition();
  // On reconnect, offer to refresh stale data
  if (_isOnline && typeof S !== 'undefined' && S.currentArea && _lastDataTimestamp) {
    const age = Date.now() - _lastDataTimestamp;
    if (age > 5 * 60 * 1000) { // stale > 5 min
      showReconnectPrompt();
    }
  }
}

function isOnline() { return _isOnline; }

function setLastDataTimestamp(ts) { _lastDataTimestamp = ts; }

function updateConnectivityUI() {
  if (typeof document === 'undefined') return;
  const dot = document.getElementById('statusDot');
  const clockEl = document.getElementById('clockDisplay');
  if (!dot) return;

  if (!_isOnline) {
    dot.style.background = 'var(--accent-red)';
    dot.style.animation = 'none';
    if (_lastDataTimestamp) {
      const age = formatAge(Date.now() - _lastDataTimestamp);
      if (clockEl) clockEl.setAttribute('data-offline', `OFFLINE \u2014 CACHED ${age}`);
    }
  } else {
    dot.style.background = '';
    dot.style.animation = '';
    if (clockEl) clockEl.removeAttribute('data-offline');
  }
}

function showReconnectPrompt() {
  if (typeof document === 'undefined') return;
  const banner = document.getElementById('assessmentBanner');
  if (!banner) return;
  const age = _lastDataTimestamp ? formatAge(Date.now() - _lastDataTimestamp) : '?';
  const existing = document.getElementById('reconnectPrompt');
  if (existing) existing.remove();
  const div = document.createElement('div');
  div.id = 'reconnectPrompt';
  div.style.cssText = 'padding:8px 16px;background:var(--bg-tertiary);border-bottom:1px solid var(--border);font-family:var(--font-mono);font-size:11px;color:var(--accent-cyan);display:flex;align-items:center;gap:8px;';
  div.innerHTML = `Connection restored \u2014 data is ${age} old. <button class="btn btn-primary" style="padding:3px 10px;font-size:10px;" onclick="refreshData();this.parentElement.remove();">Refresh</button>`;
  banner.parentElement.insertBefore(div, banner.nextSibling);
}

// --- Notification Manager ---

let _lastNotifyTime = 0;
const NOTIFY_COOLDOWN = 5 * 60 * 1000; // 5 min between notifications
const _notifiedConditions = {};

async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.requestPermission();
}

// Called at the end of every computeAssessment with S.assessment
// ({ limits, advisories, label, ... } — the assessmentDisplay shape; legacy
// `issues` is read too). Notifies only on a TRANSITION into "limits exceeded"
// (recomputes run on every fetch and time-bar scrub, so a standing limit must
// not re-notify), only when the user enabled notifications, and only while the
// app is backgrounded. Never shows a GO / CAUTION / NO-GO verdict word.
let _notifyHadLimits = false;
function checkAndNotify(assessResult) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;
  const a = assessResult || {};
  const limits = [...new Set(Array.isArray(a.limits) ? a.limits : (Array.isArray(a.issues) ? a.issues : []))];
  const had = _notifyHadLimits;
  _notifyHadLimits = limits.length > 0;
  if (!limits.length || had) return;                     // not a transition into limits
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return; // only when backgrounded
  if (Date.now() - _lastNotifyTime < NOTIFY_COOLDOWN) return;

  const conditions = limits.filter(issue =>
    !_notifiedConditions[issue] || Date.now() - _notifiedConditions[issue] > 15 * 60 * 1000);
  if (!conditions.length) return;
  conditions.forEach(issue => { _notifiedConditions[issue] = Date.now(); });
  _lastNotifyTime = Date.now();
  const n = limits.length;
  new Notification(`UAS Preflight Demo: ${n} LIMIT${n > 1 ? 'S' : ''} EXCEEDED`, {
    body: conditions.join(', '),
    icon: './icons/icon-192.svg',
    tag: 'sar-threshold',
  });
}

// --- SOP Profile CRUD ---

async function saveSopProfile(profile) {
  try {
    const db = await openDB();
    const tx = db.transaction('sopProfiles', 'readwrite');
    tx.objectStore('sopProfiles').put(profile);
    return _txDone(tx);
  } catch (e) {
    console.warn('SOP profile save failed:', e);
  }
}

async function getSopProfile(name) {
  try {
    const db = await openDB();
    const tx = db.transaction('sopProfiles', 'readonly');
    const req = tx.objectStore('sopProfiles').get(name);
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('SOP profile get failed:', e);
    return null;
  }
}

async function getAllSopProfiles() {
  try {
    const db = await openDB();
    const tx = db.transaction('sopProfiles', 'readonly');
    const req = tx.objectStore('sopProfiles').getAll();
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('SOP profiles getAll failed:', e);
    return [];
  }
}

async function deleteSopProfile(name) {
  try {
    const db = await openDB();
    const tx = db.transaction('sopProfiles', 'readwrite');
    tx.objectStore('sopProfiles').delete(name);
    return _txDone(tx);
  } catch (e) {
    console.warn('SOP profile delete failed:', e);
  }
}

// --- Mission Log CRUD ---

async function saveMissionLog(entry) {
  try {
    const db = await openDB();
    const tx = db.transaction('missionLogs', 'readwrite');
    const req = tx.objectStore('missionLogs').add(entry);
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('Mission log save failed:', e);
    return null;
  }
}

async function getMissionLogs(limit) {
  try {
    const db = await openDB();
    const tx = db.transaction('missionLogs', 'readonly');
    const req = tx.objectStore('missionLogs').getAll();
    return new Promise((resolve, reject) => {
      req.onsuccess = () => {
        const results = (req.result || []).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        resolve(limit ? results.slice(0, limit) : results);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('Mission logs get failed:', e);
    return [];
  }
}

async function getMissionLog(id) {
  try {
    const db = await openDB();
    const tx = db.transaction('missionLogs', 'readonly');
    const req = tx.objectStore('missionLogs').get(id);
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('Mission log get failed:', e);
    return null;
  }
}

async function deleteMissionLog(id) {
  try {
    const db = await openDB();
    const tx = db.transaction('missionLogs', 'readwrite');
    tx.objectStore('missionLogs').delete(id);
    return _txDone(tx);
  } catch (e) {
    console.warn('Mission log delete failed:', e);
  }
}

// --- Viewshed CRUD (saved observer viewsheds, keyPath 'id', area-scoped) ---

async function saveViewshed(record) {
  try {
    const db = await openDB();
    const tx = db.transaction('viewsheds', 'readwrite');
    tx.objectStore('viewsheds').put(record);
    return _txDone(tx);
  } catch (e) {
    console.warn('Viewshed save failed:', e);
  }
}

async function getViewshed(id) {
  try {
    const db = await openDB();
    const tx = db.transaction('viewsheds', 'readonly');
    const req = tx.objectStore('viewsheds').get(id);
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('Viewshed get failed:', e);
    return null;
  }
}

async function getAllViewsheds(areaKeyFilter) {
  try {
    const db = await openDB();
    const tx = db.transaction('viewsheds', 'readonly');
    const store = tx.objectStore('viewsheds');
    const req = (areaKeyFilter != null)
      ? store.index('areaKey').getAll(areaKeyFilter)
      : store.getAll();
    return new Promise((resolve, reject) => {
      req.onsuccess = () => {
        const out = (req.result || []).sort((a, b) => (a.computedAt || 0) - (b.computedAt || 0));
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('Viewsheds getAll failed:', e);
    return [];
  }
}

async function deleteViewshed(id) {
  try {
    const db = await openDB();
    const tx = db.transaction('viewsheds', 'readwrite');
    tx.objectStore('viewsheds').delete(id);
    return _txDone(tx);
  } catch (e) {
    console.warn('Viewshed delete failed:', e);
  }
}

// Deletes ONE area's records. A null/undefined key is a no-op — it used to
// clear the whole store, so "Clear all" with no area drawn erased every other
// area's saved viewsheds. Wiping everything takes an explicit { all: true }.
async function clearViewsheds(areaKeyFilter, opts) {
  const all = !!(opts && opts.all === true);
  if (areaKeyFilter == null && !all) return;
  try {
    const db = await openDB();
    const tx = db.transaction('viewsheds', 'readwrite');
    const store = tx.objectStore('viewsheds');
    if (areaKeyFilter == null) {   // only reachable with { all: true }
      store.clear();
    } else {
      const cur = store.index('areaKey').openKeyCursor(IDBKeyRange.only(areaKeyFilter));
      cur.onsuccess = e => { const c = e.target.result; if (c) { store.delete(c.primaryKey); c.continue(); } };
    }
    return _txDone(tx);
  } catch (e) {
    console.warn('Viewsheds clear failed:', e);
  }
}

// --- Offline OSM Data Packs CRUD (DB v4: osmPacks + osmPackCells) ---

const OSM_PACK_CELL_BATCH = 200;

function _deleteOsmPackCellsInStore(store, packId) {
  const idx = store.index('packId');
  const range = typeof IDBKeyRange !== 'undefined' ? IDBKeyRange.only(packId) : packId;
  if (typeof idx.openKeyCursor === 'function') {
    const cur = idx.openKeyCursor(range);
    cur.onsuccess = e => {
      const c = e.target.result;
      if (c) { store.delete(c.primaryKey); c.continue(); }
    };
  } else {
    const cur = idx.openCursor(range);
    cur.onsuccess = e => {
      const c = e.target.result;
      if (c) { c.delete(); c.continue(); }
    };
  }
}

async function saveOsmPack(packObj, metaExtra) {
  if (!packObj || !packObj.id) throw new Error('Invalid OSM pack: missing id');
  const extra = metaExtra || {};
  const cellsObj = (packObj.cells && typeof packObj.cells === 'object') ? packObj.cells : {};
  const cellKeys = Object.keys(cellsObj);
  const packId = String(packObj.id);
  const db = await openDB();

  // Clear any previously installed cells for this pack before writing fresh ones.
  const clearTx = db.transaction('osmPackCells', 'readwrite');
  _deleteOsmPackCellsInStore(clearTx.objectStore('osmPackCells'), packId);
  await _txDone(clearTx);

  // Write cells in batches so large states (TX, AK, CA) stay safe on mobile IDB.
  for (let i = 0; i < cellKeys.length; i += OSM_PACK_CELL_BATCH) {
    const slice = cellKeys.slice(i, i + OSM_PACK_CELL_BATCH);
    const tx = db.transaction('osmPackCells', 'readwrite');
    const store = tx.objectStore('osmPackCells');
    for (let j = 0; j < slice.length; j++) {
      const ck = slice[j];
      store.put({ id: packId + ':' + ck, packId, cellKey: ck, data: cellsObj[ck] });
    }
    await _txDone(tx);
    if (typeof extra.onProgress === 'function') {
      extra.onProgress(Math.min(i + slice.length, cellKeys.length), cellKeys.length);
    }
  }

  const meta = {
    id: packId,
    name: packObj.name || extra.name || packId,
    state: packObj.state != null ? packObj.state : (extra.state != null ? extra.state : null),
    region: packObj.region != null ? packObj.region : (extra.region != null ? extra.region : null),
    bbox: packObj.bbox || extra.bbox || null,
    cellDeg: packObj.cellDeg || extra.cellDeg || 0.25,
    osmTimestamp: packObj.osmTimestamp || extra.osmTimestamp || null,
    builtAt: packObj.builtAt || extra.builtAt || null,
    sizeBytes: extra.sizeBytes != null ? extra.sizeBytes : (packObj.sizeBytes != null ? packObj.sizeBytes : null),
    sha256: extra.sha256 != null ? extra.sha256 : (packObj.sha256 != null ? packObj.sha256 : null),
    attribution: packObj.attribution || extra.attribution || '© OpenStreetMap contributors (ODbL 1.0)',
    counts: extra.counts || packObj.counts || null,
    airports: Array.isArray(packObj.airports) ? packObj.airports : [],
    hospitals: Array.isArray(packObj.hospitals) ? packObj.hospitals : [],
    cellKeys,
    installedAt: extra.installedAt != null ? extra.installedAt : Date.now(),
  };

  // Commit metadata last so a partial/aborted cell write never appears installed.
  const metaTx = db.transaction('osmPacks', 'readwrite');
  metaTx.objectStore('osmPacks').put(meta);
  await _txDone(metaTx);
  return meta;
}

async function getOsmPacks() {
  try {
    const db = await openDB();
    const tx = db.transaction('osmPacks', 'readonly');
    const req = tx.objectStore('osmPacks').getAll();
    return new Promise((resolve, reject) => {
      req.onsuccess = () => {
        const out = (req.result || []).sort((a, b) =>
          String(a.name || a.id).localeCompare(String(b.name || b.id))
        );
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('OSM packs getAll failed:', e);
    return [];
  }
}

async function getOsmPack(packId) {
  if (!packId) return null;
  try {
    const db = await openDB();
    const tx = db.transaction('osmPacks', 'readonly');
    const req = tx.objectStore('osmPacks').get(packId);
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('OSM pack get failed:', e);
    return null;
  }
}

async function deleteOsmPack(packId) {
  if (!packId) return;
  try {
    const db = await openDB();
    const tx = db.transaction(['osmPacks', 'osmPackCells'], 'readwrite');
    tx.objectStore('osmPacks').delete(packId);
    _deleteOsmPackCellsInStore(tx.objectStore('osmPackCells'), packId);
    return _txDone(tx);
  } catch (e) {
    console.warn('OSM pack delete failed:', e);
    throw e;
  }
}

async function getOsmPackCells(packId, cellKeys) {
  if (!packId || !Array.isArray(cellKeys) || !cellKeys.length) return [];
  const uniqueKeys = [...new Set(cellKeys)];
  try {
    const db = await openDB();
    const tx = db.transaction('osmPackCells', 'readonly');
    const store = tx.objectStore('osmPackCells');
    const results = await Promise.all(uniqueKeys.map(ck => new Promise((resolve, reject) => {
      const req = store.get(packId + ':' + ck);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    })));
    return results.filter(Boolean);
  } catch (e) {
    console.warn('OSM pack cells read failed:', e);
    return [];
  }
}

function _decodeUtf8Bytes(bytes) {
  let text;
  if (typeof TextDecoder === 'function') {
    text = new TextDecoder('utf-8').decode(bytes);
  } else if (typeof Buffer !== 'undefined') {
    text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('utf8');
  } else {
    throw new Error('UTF-8 decoding not supported in this environment');
  }
  return text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
}

async function _gunzipWithStream(bytes) {
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  const writeDone = (async () => {
    await writer.write(bytes);
    await writer.close();
  })();
  const readDone = (async () => {
    const reader = ds.readable.getReader();
    const chunks = [];
    let totalLen = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      totalLen += value.byteLength;
    }
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  })();
  const [, out] = await Promise.all([writeDone, readDone]);
  return out;
}

async function decompressGzipJson(bufOrResp) {
  if (typeof bufOrResp === 'string') {
    const trimmed = bufOrResp.charCodeAt(0) === 0xFEFF ? bufOrResp.slice(1) : bufOrResp;
    return JSON.parse(trimmed);
  }
  let bytes;
  if (bufOrResp && typeof bufOrResp.arrayBuffer === 'function') {
    bytes = new Uint8Array(await bufOrResp.arrayBuffer());
  } else if (bufOrResp instanceof ArrayBuffer || Object.prototype.toString.call(bufOrResp) === '[object ArrayBuffer]') {
    bytes = new Uint8Array(bufOrResp);
  } else if (ArrayBuffer.isView(bufOrResp)) {
    bytes = new Uint8Array(bufOrResp.buffer, bufOrResp.byteOffset, bufOrResp.byteLength);
  } else {
    throw new Error('Unsupported input for decompressGzipJson');
  }

  // Detect gzip magic bytes (0x1f 0x8b); otherwise treat as already-decompressed UTF-8 JSON
  // (e.g. if CDN/server auto-decompressed Content-Encoding: gzip or user imported .json).
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) {
    return JSON.parse(_decodeUtf8Bytes(bytes));
  }

  let outBytes;
  if (typeof DecompressionStream === 'function') {
    outBytes = await _gunzipWithStream(bytes);
  } else if (typeof require === 'function') {
    const zlib = require('zlib');
    const buf = zlib.gunzipSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    outBytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } else {
    throw new Error('Gzip decompression is not supported in this environment');
  }
  return JSON.parse(_decodeUtf8Bytes(outBytes));
}

// --- CJS export for Node/Vitest ---
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SAR_DB_NAME, SAR_DB_VERSION, ENDPOINT_TTL,
    openDB, _txDone, areaKey, cacheApiResponse, getCachedApiResponse, clearApiCache,
    getCachedApiResponsesByPrefix,
    cacheRaster, getCachedRaster,
    saveAppState, getAppState,
    saveTileRegion, getTileRegions, deleteTileRegion,
    classifyStaleness, formatAge,
    initConnectivity, isOnline, setLastDataTimestamp, updateConnectivityUI,
    requestNotificationPermission, checkAndNotify,
    saveSopProfile, getSopProfile, getAllSopProfiles, deleteSopProfile,
    saveMissionLog, getMissionLogs, getMissionLog, deleteMissionLog,
    saveViewshed, getViewshed, getAllViewsheds, deleteViewshed, clearViewsheds,
    saveOsmPack, getOsmPacks, getOsmPack, deleteOsmPack, getOsmPackCells, decompressGzipJson,
  };
}
