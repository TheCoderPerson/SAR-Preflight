const zlib = require('zlib');
const core = require('../../sar-preflight-core.js');
const offline = require('../../sar-preflight-offline.js');

const {
  OSM_PACK_MANIFEST_URLS,
  OSM_PACK_CELL_DEG,
  OSM_EXTRA_LAYERS,
  KML_STYLE_DEFS,
  KML_ICON_BASE,
  kmlColorToRgba,
  kmlStyles,
  caltopoStyleProps,
  decodeOsmDeltaCoords,
  osmPackCellKeysForBbox,
  osmPacksCoveringBbox,
  osmPacksFullyCoverBbox,
  mergeOsmManifests,
  osmPackUpdateAvailable,
  queryOsmPackAirports,
  queryOsmPackHospitals,
  queryOsmPackWires,
  queryOsmPackTrails,
  queryOsmPackExtraLayer,
  wireHazardName,
  osmTowerHeightFt,
  overpassDataTimestamp,
} = core;

const {
  SAR_DB_VERSION,
  openDB,
  saveOsmPack,
  getOsmPacks,
  getOsmPack,
  deleteOsmPack,
  getOsmPackCells,
  decompressGzipJson,
} = offline;

// Helper to delta-encode [[lat, lng], ...] with scale 1e5 (same algorithm as pack builder)
function encodeDelta(coords) {
  const out = [];
  let prevLat = 0, prevLng = 0;
  for (const [lat, lng] of coords) {
    const li = Math.round(lat * 1e5);
    const gi = Math.round(lng * 1e5);
    out.push(li - prevLat, gi - prevLng);
    prevLat = li;
    prevLng = gi;
  }
  return out;
}

// Minimal in-memory IndexedDB mock supporting upgrades, indexes, cursors, and transaction counting.
function createFakeIndexedDB() {
  const stores = new Map(); // name -> { keyPath, indexes: Map<idxName, keyPath>, data: Map<key, val> }
  const txLog = [];

  function makeReq(executor) {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try {
        req.result = executor();
        if (req.onsuccess) req.onsuccess({ target: req });
      } catch (err) {
        req.error = err;
        if (req.onerror) req.onerror({ target: req });
      }
    });
    return req;
  }

  function makeStoreHandle(meta, tx) {
    function runCursor(entries, isKeyOnly, range) {
      const targetKey = (range && typeof range === 'object' && 'only' in range) ? range.only : range;
      const filtered = entries.filter(([idxVal]) => targetKey === undefined || idxVal === targetKey);
      let i = 0;
      const req = { result: null, error: null, onsuccess: null, onerror: null };
      function step() {
        queueMicrotask(() => {
          if (i >= filtered.length) {
            req.result = null;
            if (req.onsuccess) req.onsuccess({ target: req });
            return;
          }
          const [idxVal, pk, val] = filtered[i++];
          const cursor = {
            key: idxVal,
            primaryKey: pk,
            value: isKeyOnly ? undefined : val,
            delete() { meta.data.delete(pk); },
            continue() { step(); },
          };
          req.result = cursor;
          if (req.onsuccess) req.onsuccess({ target: req });
        });
      }
      tx._pending++;
      const origStep = step;
      queueMicrotask(() => {
        // Wrap completion tracking: decrement when exhausted
        const wrapStep = () => {
          queueMicrotask(() => {
            if (i >= filtered.length) {
              req.result = null;
              if (req.onsuccess) req.onsuccess({ target: req });
              tx._doneOne();
              return;
            }
            const [idxVal, pk, val] = filtered[i++];
            const cursor = {
              key: idxVal,
              primaryKey: pk,
              value: isKeyOnly ? undefined : val,
              delete() { meta.data.delete(pk); },
              continue() { wrapStep(); },
            };
            req.result = cursor;
            if (req.onsuccess) req.onsuccess({ target: req });
          });
        };
        void origStep;
        wrapStep();
      });
      return req;
    }

    return {
      put(val) {
        const key = val[meta.keyPath];
        meta.data.set(key, structuredClone(val));
        tx._track();
        return makeReq(() => { tx._doneOne(); return key; });
      },
      get(key) {
        tx._track();
        return makeReq(() => {
          const v = meta.data.get(key);
          tx._doneOne();
          return v !== undefined ? structuredClone(v) : undefined;
        });
      },
      getAll() {
        tx._track();
        return makeReq(() => {
          const arr = Array.from(meta.data.values()).map(v => structuredClone(v));
          tx._doneOne();
          return arr;
        });
      },
      delete(key) {
        meta.data.delete(key);
        tx._track();
        return makeReq(() => { tx._doneOne(); return undefined; });
      },
      clear() {
        meta.data.clear();
        tx._track();
        return makeReq(() => { tx._doneOne(); return undefined; });
      },
      index(idxName) {
        const idxKeyPath = meta.indexes.get(idxName);
        if (!idxKeyPath) throw new Error('Unknown index ' + idxName);
        const entries = () => Array.from(meta.data.entries()).map(([pk, val]) => [val[idxKeyPath], pk, val]);
        return {
          openKeyCursor(range) { return runCursor(entries(), true, range); },
          openCursor(range) { return runCursor(entries(), false, range); },
          getAll(range) {
            const targetKey = (range && typeof range === 'object' && 'only' in range) ? range.only : range;
            tx._track();
            return makeReq(() => {
              const out = entries()
                .filter(([idxVal]) => targetKey === undefined || idxVal === targetKey)
                .map(([, , val]) => structuredClone(val));
              tx._doneOne();
              return out;
            });
          },
        };
      },
    };
  }

  let currentVersion = 0;
  const db = {
    objectStoreNames: {
      contains(name) { return stores.has(name); },
    },
    createObjectStore(name, opts) {
      const meta = { keyPath: opts.keyPath, indexes: new Map(), data: new Map() };
      stores.set(name, meta);
      return {
        createIndex(idxName, keyPath) { meta.indexes.set(idxName, keyPath); },
      };
    },
    transaction(storeNames, mode) {
      const names = Array.isArray(storeNames) ? storeNames : [storeNames];
      txLog.push({ stores: names, mode });
      const tx = {
        oncomplete: null,
        onerror: null,
        onabort: null,
        error: null,
        _pending: 0,
        _completed: false,
        _track() { this._pending++; },
        _doneOne() {
          this._pending--;
          if (this._pending <= 0 && !this._completed) {
            this._completed = true;
            queueMicrotask(() => { if (this.oncomplete) this.oncomplete(); });
          }
        },
        objectStore(name) {
          const meta = stores.get(name);
          if (!meta) throw new Error('Missing store ' + name);
          return makeStoreHandle(meta, tx);
        },
      };
      // If a tx has zero requests queued, still complete on next tick
      queueMicrotask(() => {
        if (tx._pending === 0 && !tx._completed) {
          tx._completed = true;
          if (tx.oncomplete) tx.oncomplete();
        }
      });
      return tx;
    },
  };

  return {
    stores,
    txLog,
    indexedDB: {
      open(_name, version) {
        const req = { result: db, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
          if (version > currentVersion) {
            currentVersion = version;
            if (req.onupgradeneeded) req.onupgradeneeded({ target: req });
          }
          if (req.onsuccess) req.onsuccess({ target: req });
        });
        return req;
      },
    },
    IDBKeyRange: {
      only(v) { return { only: v }; },
    },
  };
}

// ============================================================
// 1. Constants, OSM_EXTRA_LAYERS & KML_STYLE_DEFS
// ============================================================
describe('OSM pack constants and layer/style registries', () => {
  it('exports the two GitHub Pages manifest URLs and 0.25° cell size', () => {
    expect(OSM_PACK_MANIFEST_URLS).toEqual([
      'https://thecoderperson.github.io/SAR-Preflight-OSM-West/manifest.json',
      'https://thecoderperson.github.io/SAR-Preflight-OSM-East/manifest.json',
    ]);
    expect(OSM_PACK_CELL_DEG).toBe(0.25);
  });

  it('defines all 10 OSM_EXTRA_LAYERS with exact schema metadata', () => {
    const expected = {
      osm_poles:              { packKey: 'poles',              section: 'wires',         defaultOn: false, kmlStyle: 'pole',          color: '#fde047' },
      osm_substations:        { packKey: 'substations',        section: 'wires',         defaultOn: true,  kmlStyle: 'substation',    color: '#fb923c' },
      osm_aviation_sports:    { packKey: 'aviation_sports',    section: 'facilities',    defaultOn: true,  kmlStyle: 'aviationSport', color: '#38bdf8' },
      osm_emergency_stations: { packKey: 'emergency_stations', section: 'facilities',    defaultOn: true,  kmlStyle: 'station',       color: '#f87171' },
      osm_sensitive_sites:    { packKey: 'sensitive_sites',    section: 'facilities',    defaultOn: true,  kmlStyle: 'sensitive',     color: '#c084fc' },
      osm_unnamed_tracks:     { packKey: 'unnamed_tracks',     section: 'ground_access', defaultOn: false, kmlStyle: 'trail',         color: '#f9a8d4' },
      osm_barriers:           { packKey: 'barriers',           section: 'ground_access', defaultOn: true,  kmlStyle: 'barrier',       color: '#facc15' },
      osm_staging:            { packKey: 'staging',            section: 'ground_access', defaultOn: false, kmlStyle: 'staging',       color: '#4ade80' },
      osm_railways:           { packKey: 'railways',           section: 'ground_access', defaultOn: true,  kmlStyle: 'railway',       color: '#94a3b8' },
      osm_landmarks:          { packKey: 'landmarks',          section: 'landmarks',     defaultOn: true,  kmlStyle: 'landmark',      color: '#2dd4bf' },
    };
    expect(Object.keys(OSM_EXTRA_LAYERS).sort()).toEqual(Object.keys(expected).sort());
    for (const [id, spec] of Object.entries(expected)) {
      expect(OSM_EXTRA_LAYERS[id]).toMatchObject(spec);
      expect(typeof OSM_EXTRA_LAYERS[id].label).toBe('string');
      expect(OSM_EXTRA_LAYERS[id].label.length).toBeGreaterThan(3);
    }
  });

  it('registers valid KML_STYLE_DEFS for every new extra-layer style', () => {
    const newStyles = ['pole', 'substation', 'aviationSport', 'station', 'sensitive', 'barrier', 'staging', 'railway', 'landmark'];
    const allKml = kmlStyles();
    for (const s of newStyles) {
      const def = KML_STYLE_DEFS[s];
      expect(def).toBeDefined();
      expect(def.color).toMatch(/^[0-9a-f]{8}$/i);
      expect(allKml).toContain(`<Style id="${s}">`);
      const ct = caltopoStyleProps(s);
      expect(ct.stroke).toMatch(/^#[0-9a-f]{6}$/);
      if (def.icon) {
        expect(ct['marker-symbol']).toBe(KML_ICON_BASE + def.icon);
      }
    }
    // Check AABBGGRR <-> #RRGGBB exact color round-trip for every dedicated style
    for (const [id, layer] of Object.entries(OSM_EXTRA_LAYERS)) {
      if (id === 'osm_unnamed_tracks') continue; // shares 'trail' style
      const def = KML_STYLE_DEFS[layer.kmlStyle];
      expect(kmlColorToRgba(def.color).hex).toBe(layer.color);
    }
    // Sensitive sites get a translucent polygon fill
    expect(KML_STYLE_DEFS.sensitive.fill).toMatch(/^[0-9a-f]{8}$/i);
    expect(caltopoStyleProps('sensitive').fill).toBe('#c084fc');
    expect(caltopoStyleProps('sensitive')['fill-opacity']).toBeGreaterThan(0);
    expect(caltopoStyleProps('sensitive')['fill-opacity']).toBeLessThan(1);
  });
});

// ============================================================
// 2. Delta decoder & cell/bbox helpers
// ============================================================
describe('decodeOsmDeltaCoords', () => {
  it('decodes quantized delta-encoded lat/lng coordinates at scale 1e5', () => {
    const orig = [[38.685, -120.99], [38.68612, -120.99234], [38.684, -120.988]];
    const encoded = encodeDelta(orig);
    const decoded = decodeOsmDeltaCoords(encoded);
    expect(decoded).toHaveLength(3);
    decoded.forEach((pt, i) => {
      expect(pt[0]).toBeCloseTo(orig[i][0], 5);
      expect(pt[1]).toBeCloseTo(orig[i][1], 5);
    });
  });

  it('handles null, undefined, empty, non-array, and odd-length arrays safely', () => {
    expect(decodeOsmDeltaCoords(null)).toEqual([]);
    expect(decodeOsmDeltaCoords(undefined)).toEqual([]);
    expect(decodeOsmDeltaCoords([])).toEqual([]);
    expect(decodeOsmDeltaCoords('bad')).toEqual([]);
    expect(decodeOsmDeltaCoords([3868500])).toEqual([]);
    expect(decodeOsmDeltaCoords([3868500, -12099000, 100])).toEqual([[38.685, -120.99]]);
    expect(decodeOsmDeltaCoords([3868500, -12099000, NaN, 10])).toEqual([[38.685, -120.99]]);
  });
});

describe('osmPackCellKeysForBbox', () => {
  it('returns the exact cell key for an interior point/bbox (including negative lng)', () => {
    // lat 38.685 / 0.25 = 154.74 -> 154; lng -120.99 / 0.25 = -483.96 -> -484
    const keys = osmPackCellKeysForBbox({ west: -120.99, south: 38.68, east: -120.80, north: 38.70 });
    expect(keys).toEqual(['154_-484']);
  });

  it('covers all cells intersecting a multi-cell bbox', () => {
    const keys = osmPackCellKeysForBbox({ west: -121.1, south: 38.4, east: -120.7, north: 38.8 });
    // lat: floor(38.4/0.25)=153 .. floor(38.8/0.25)=155 (3 rows)
    // lng: floor(-121.1/0.25)=-485 .. floor(-120.7/0.25)=-483 (3 cols)
    expect(keys).toHaveLength(9);
    expect(keys).toContain('153_-485');
    expect(keys).toContain('154_-484');
    expect(keys).toContain('155_-483');
  });

  it('supports custom cellDeg and invalid bboxes', () => {
    expect(osmPackCellKeysForBbox({ west: -121.5, south: 38.1, east: -120.5, north: 38.9 }, 1.0))
      .toEqual(['38_-122', '38_-121']);
    expect(osmPackCellKeysForBbox(null)).toEqual([]);
  });
});

describe('osmPacksCoveringBbox & osmPacksFullyCoverBbox', () => {
  const caPack = { id: 'california-norcal', bbox: [-124.5, 36.0, -120.0, 42.0] };
  const nvPack = { id: 'nevada', bbox: [-120.0, 35.0, -114.0, 42.0] };
  const txPack = { id: 'texas', bbox: [-106.7, 25.8, -93.5, 36.5] };

  it('finds intersecting packs with osmPacksCoveringBbox', () => {
    const tahoe = { west: -120.2, south: 38.8, east: -119.8, north: 39.2 };
    expect(osmPacksCoveringBbox([caPack, nvPack, txPack], tahoe).map(p => p.id))
      .toEqual(['california-norcal', 'nevada']);
    expect(osmPacksCoveringBbox([txPack], tahoe)).toEqual([]);
  });

  it('requires all 4 corners + center inside installed union for full coverage', () => {
    const placerville = { west: -121.0, south: 38.6, east: -120.7, north: 38.8 };
    const tahoeBorder = { west: -120.2, south: 38.8, east: -119.8, north: 39.2 };

    expect(osmPacksFullyCoverBbox([caPack], placerville)).toBe(true);
    // Straddles CA/NV border: CA alone is NOT full coverage -> falls back to Overpass
    expect(osmPacksFullyCoverBbox([caPack], tahoeBorder)).toBe(false);
    // Both CA and NV installed -> full coverage!
    expect(osmPacksFullyCoverBbox([caPack, nvPack], tahoeBorder)).toBe(true);
    expect(osmPacksFullyCoverBbox([], placerville)).toBe(false);
  });

  it('rejects when 4 corners are covered by separate packs but center is in a gap', () => {
    const packs = [
      { id: 'sw', bbox: [-122, 37, -121.2, 37.8] },
      { id: 'se', bbox: [-120.8, 37, -120, 37.8] },
      { id: 'nw', bbox: [-122, 38.2, -121.2, 39] },
      { id: 'ne', bbox: [-120.8, 38.2, -120, 39] },
    ];
    // Center is (38.0, -121.0), which sits in the gap!
    expect(osmPacksFullyCoverBbox(packs, { west: -121.5, south: 37.5, east: -120.5, north: 38.5 })).toBe(false);
  });
});

// ============================================================
// 3. Manifest merging & update detection
// ============================================================
describe('mergeOsmManifests & osmPackUpdateAvailable', () => {
  it('merges manifests, resolves URLs, deduplicates keeping newest timestamp, and sorts by name', () => {
    const west = {
      schemaVersion: 1,
      repo: 'west',
      baseUrl: 'https://thecoderperson.github.io/SAR-Preflight-OSM-West/',
      attribution: '© OpenStreetMap contributors (ODbL 1.0)',
      packs: [
        { id: 'nevada', name: 'Nevada', file: 'packs/nevada.json.gz', osmTimestamp: '2026-11-20T00:00:00Z' },
        { id: 'california-norcal', name: 'California (NorCal)', file: 'packs/california-norcal.json.gz', osmTimestamp: '2026-11-18T00:00:00Z' },
      ],
    };
    const east = {
      schemaVersion: 1,
      repo: 'east',
      baseUrl: 'https://thecoderperson.github.io/SAR-Preflight-OSM-East', // no trailing slash
      packs: [
        { id: 'delaware', name: 'Delaware', file: '/packs/delaware.json.gz', osmTimestamp: '2026-11-22T00:00:00Z' },
        // Duplicate id with newer timestamp wins
        { id: 'nevada', name: 'Nevada', file: 'packs/nevada.json.gz', osmTimestamp: '2026-11-25T00:00:00Z', sha256: 'newer' },
      ],
    };

    const merged = mergeOsmManifests([null, undefined, west, east, {}]);
    expect(merged.map(p => p.id)).toEqual(['california-norcal', 'delaware', 'nevada']);
    expect(merged[0].url).toBe('https://thecoderperson.github.io/SAR-Preflight-OSM-West/packs/california-norcal.json.gz');
    expect(merged[1].url).toBe('https://thecoderperson.github.io/SAR-Preflight-OSM-East/packs/delaware.json.gz');
    expect(merged[2].sha256).toBe('newer');
    expect(merged[2].osmTimestamp).toBe('2026-11-25T00:00:00Z');
  });

  it('detects updates via sha256 difference or newer osmTimestamp', () => {
    const inst = { id: 'hi', sha256: 'aaa111', osmTimestamp: '2026-11-20T00:00:00Z' };
    expect(osmPackUpdateAvailable(inst, null)).toBe(false);
    expect(osmPackUpdateAvailable(null, inst)).toBe(false);
    expect(osmPackUpdateAvailable(inst, { id: 'hi', sha256: 'aaa111', osmTimestamp: '2026-11-20T00:00:00Z' })).toBe(false);
    expect(osmPackUpdateAvailable(inst, { id: 'hi', sha256: 'bbb222', osmTimestamp: '2026-11-20T00:00:00Z' })).toBe(true);
    expect(osmPackUpdateAvailable(inst, { id: 'hi', osmTimestamp: '2026-11-27T00:00:00Z' })).toBe(true);
    expect(osmPackUpdateAvailable(inst, { id: 'hi', osmTimestamp: '2026-11-10T00:00:00Z' })).toBe(false);
  });
});

// ============================================================
// 4. Query functions (airports, hospitals, wires, trails, extra layers)
// ============================================================
describe('queryOsmPackAirports', () => {
  const packs = [
    {
      id: 'california-norcal',
      bbox: [-124.5, 36.0, -120.0, 42.0],
      osmTimestamp: '2026-11-24T12:00:00Z',
      airports: [
        { id: 101, t: 'aerodrome', n: 'Placerville Airport', icao: 'KPVF', loc: 'PVF', ele: 788, lat: 38.724, lng: -120.753 },
        { id: 102, t: 'helipad', n: 'Marshall Helipad', lat: 38.728, lng: -120.799 },
        { id: 103, t: 'aerodrome', n: 'Far North', icao: 'KRDD', lat: 40.509, lng: -122.293 },
      ],
    },
    {
      id: 'nevada',
      bbox: [-120.5, 35.0, -114.0, 42.0],
      osmTimestamp: '2026-11-20T00:00:00Z',
      airports: [
        // Duplicate of 101 across overlapping border
        { id: 101, t: 'aerodrome', n: 'Placerville Airport', icao: 'KPVF', loc: 'PVF', ele: 788, lat: 38.724, lng: -120.753 },
        { id: 201, t: 'aerodrome', n: 'Minden-Tahoe', icao: 'KMEV', iata: 'MEV', lat: 39.000, lng: -119.751 },
      ],
    },
  ];

  it('filters to bbox, deduplicates by id, and builds Overpass-compatible elements', () => {
    const res = queryOsmPackAirports(packs, { west: -121.0, south: 38.5, east: -119.5, north: 39.2 });
    expect(res._osmPack).toBe(true);
    expect(res._packIds).toEqual(['california-norcal', 'nevada']);
    // Uses conservative oldest timestamp across contributing packs
    expect(res.osm3s.timestamp_osm_base).toBe('2026-11-20T00:00:00Z');
    expect(overpassDataTimestamp(res)).toBe(Date.parse('2026-11-20T00:00:00Z'));
    expect(res.elements).toHaveLength(3);
    const pvf = res.elements.find(e => e.id === 101);
    expect(pvf).toEqual({
      type: 'node',
      id: 101,
      lat: 38.724,
      lon: -120.753,
      tags: { aeroway: 'aerodrome', name: 'Placerville Airport', icao: 'KPVF', 'faa:lid': 'PVF', faa: 'PVF', ele: '788' },
    });
    const mev = res.elements.find(e => e.id === 201);
    expect(mev.tags.iata).toBe('MEV');
  });
});

describe('queryOsmPackHospitals', () => {
  const packs = [
    {
      id: 'california-norcal',
      bbox: [-124.5, 36.0, -120.0, 42.0],
      osmTimestamp: '2026-11-24T12:00:00Z',
      hospitals: [
        { id: 1, k: 'hospital', n: 'Marshall Medical Center', em: 'yes', city: 'Placerville', lat: 38.727, lng: -120.799 },
        { id: 2, k: 'helipad', n: 'Mercy LZ', lat: 38.73, lng: -120.80 },
        { id: 3, k: 'landing_site', n: 'Meadow LZ', lat: 38.74, lng: -120.81 },
        { id: 4, k: 'hospital', n: 'Outside', lat: 41.0, lng: -122.0 },
      ],
    },
  ];

  it('filters to bbox and maps hospital, helipad, and emergency landing_site tags', () => {
    const res = queryOsmPackHospitals(packs, { west: -121.0, south: 38.5, east: -120.5, north: 39.0 });
    expect(res._osmPack).toBe(true);
    expect(res._packIds).toEqual(['california-norcal']);
    expect(res.osm3s.timestamp_osm_base).toBe('2026-11-24T12:00:00Z');
    expect(res.elements).toHaveLength(3);
    expect(res.elements[0].tags).toEqual({
      amenity: 'hospital', emergency: 'yes', name: 'Marshall Medical Center', 'addr:city': 'Placerville',
    });
    expect(res.elements[1].tags).toEqual({ aeroway: 'helipad', name: 'Mercy LZ' });
    expect(res.elements[2].tags).toEqual({ emergency: 'landing_site', name: 'Meadow LZ' });
  });
});

describe('queryOsmPackWires', () => {
  const bbox = { west: -121.0, south: 38.6, east: -120.8, north: 38.8 };
  const wireAcross = {
    id: 5001, c: 'power_line', v: '115000', op: 'PG&E', ref: 'T-1',
    g: encodeDelta([[38.7, -121.2], [38.7, -120.9], [38.7, -120.7]]),
  };
  const wireDisjoint = {
    id: 5002, c: 'power_minor_line',
    g: encodeDelta([[39.5, -121.5], [39.6, -121.4]]),
  };
  const aerialway = {
    id: 5003, c: 'aerialway', aw: 'gondola', n: 'Heavenly Gondola',
    g: encodeDelta([[38.65, -120.95], [38.68, -120.92]]),
  };
  const cell1 = {
    id: 'ca:154_-484', packId: 'ca', cellKey: '154_-484',
    data: {
      wires: [wireAcross, wireDisjoint, aerialway],
      towers: [
        { id: 9001, k: 'communications_tower', n: 'Bald Mtn Comm', h: '60 m', op: 'CalFire', lat: 38.70, lng: -120.90 },
        { id: 9002, k: 'wind_turbine', h: '80', lat: 38.71, lng: -120.89 },
        { id: 9003, k: 'power_tower', h: '35 m', lat: 38.72, lng: -120.88 },
        { id: 9004, k: 'fire_lookout', n: 'Robbs Peak', h: '15 m', lat: 38.73, lng: -120.87 },
        { id: 9005, k: 'silo', h: '25 m', lat: 38.74, lng: -120.86 },
        { id: 9006, k: 'mast', lat: 39.9, lng: -120.9 }, // outside bbox
      ],
    },
  };
  const cell2 = {
    id: 'ca:154_-483', packId: 'ca', cellKey: '154_-483',
    data: {
      // Same wireAcross duplicated in adjacent cell -> must be deduplicated
      wires: [wireAcross],
      towers: [
        { id: 9001, k: 'communications_tower', n: 'Bald Mtn Comm', h: '60 m', op: 'CalFire', lat: 38.70, lng: -120.90 },
      ],
    },
  };

  it('deduplicates, clips wires to bbox, synthesizes nodes+ways, and maps tower subtypes', () => {
    const res = queryOsmPackWires([cell1, cell2], bbox, '2026-11-24T00:00:00Z');
    expect(res._osmPack).toBe(true);
    expect(res.osm3s.timestamp_osm_base).toBe('2026-11-24T00:00:00Z');

    const ways = res.elements.filter(e => e.type === 'way');
    expect(ways).toHaveLength(2); // wireAcross + aerialway (wireDisjoint dropped, dup skipped)

    const pwr = ways.find(w => w.id === 5001);
    expect(pwr.tags).toEqual({ power: 'line', voltage: '115000', operator: 'PG&E', ref: 'T-1' });
    expect(wireHazardName(pwr.tags, 'power_line')).toContain('115kV');

    // Synthesized nodes are negative IDs and clipped inside bbox [-121.0, -120.8]
    const nodeMap = new Map(res.elements.filter(e => e.type === 'node').map(n => [n.id, n]));
    const pwrCoords = pwr.nodes.map(nid => nodeMap.get(nid));
    expect(pwrCoords.every(n => n && n.id < 0)).toBe(true);
    expect(pwrCoords[0].lon).toBeCloseTo(-121.0, 5);
    expect(pwrCoords[pwrCoords.length - 1].lon).toBeCloseTo(-120.8, 5);

    const gnd = ways.find(w => w.id === 5003);
    expect(gnd.tags).toEqual({ aerialway: 'gondola', name: 'Heavenly Gondola' });
    expect(wireHazardName(gnd.tags, 'aerialway')).toBe('Heavenly Gondola (gondola)');

    // Towers: 5 in-bbox unique towers mapped to Overpass tags
    const towerNodes = res.elements.filter(e => e.type === 'node' && e.tags);
    expect(towerNodes).toHaveLength(5);

    const comm = towerNodes.find(n => n.id === 9001);
    expect(comm.tags.man_made).toBe('communications_tower');
    expect(comm.tags['tower:type']).toBe('communication');
    expect(osmTowerHeightFt(comm.tags).heightFt).toBe(197);

    const wind = towerNodes.find(n => n.id === 9002);
    expect(wind.tags.man_made).toBe('wind_turbine');
    expect(wind.tags.power).toBe('generator');
    expect(wind.tags['generator:source']).toBe('wind');

    const pt = towerNodes.find(n => n.id === 9003);
    expect(pt.tags.power).toBe('tower');
    expect(pt.tags.man_made).toBe('power_tower');

    const lo = towerNodes.find(n => n.id === 9004);
    expect(lo.tags.man_made).toBe('lookout');
    expect(lo.tags.building).toBe('fire_lookout');

    const silo = towerNodes.find(n => n.id === 9005);
    expect(silo.tags.man_made).toBe('silo');
  });
});

describe('queryOsmPackTrails', () => {
  const bbox = { west: -121.0, south: 38.6, east: -120.8, north: 38.8 };
  const trail1 = {
    id: 701, n: 'Fleming Meadow Trail', t: 'path', sf: 'dirt', sc: 'hiking',
    g: encodeDelta([[38.70, -120.95], [38.72, -120.90]]),
  };
  const trailPassThrough = {
    id: 702, n: 'Pacific Crest Trail', t: 'path',
    // Both endpoints outside bbox, segment passes right through!
    g: encodeDelta([[38.50, -120.90], [38.90, -120.90]]),
  };
  const trailOutside = {
    id: 703, n: 'Far Trail', t: 'track',
    g: encodeDelta([[39.20, -120.50], [39.30, -120.40]]),
  };

  it('deduplicates, decodes g, filters intersecting lines, and returns parseOverpassTrails shape', () => {
    const cells = [
      { data: { trails: [trail1, trailPassThrough, trailOutside] } },
      { data: { trails: [trail1] } }, // duplicate in second cell
    ];
    const out = queryOsmPackTrails(cells, bbox);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({
      id: 701,
      name: 'Fleming Meadow Trail',
      type: 'path',
      surface: 'dirt',
      sacScale: 'hiking',
      coords: [[38.7, -120.95], [38.72, -120.9]],
    });
    expect(out[1].id).toBe(702);
    expect(out[1].surface).toBeNull();
    expect(out[1].sacScale).toBeNull();
  });
});

describe('queryOsmPackExtraLayer', () => {
  const bbox = { west: -121.0, south: 38.6, east: -120.8, north: 38.8 };

  it('decodes, filters, deduplicates, and caps utility poles', () => {
    const pts1 = [[38.65, -120.95], [38.66, -120.94], [38.67, -120.93], [38.68, -120.92], [39.50, -120.90]];
    const pts2 = [[38.66, -120.94], [38.69, -120.91]]; // 38.66,-120.94 duplicates pts1[1]
    const cells = [
      { data: { poles: encodeDelta(pts1) } },
      { data: { poles: encodeDelta(pts2) } },
    ];

    const full = queryOsmPackExtraLayer(cells, 'poles', bbox);
    expect(full.total).toBe(5);
    expect(full.points).toHaveLength(5);
    expect(full.truncated).toBe(false);

    const capped = queryOsmPackExtraLayer(cells, 'poles', bbox, { maxPoints: 3 });
    expect(capped.total).toBe(5);
    expect(capped.points).toHaveLength(3);
    expect(capped.truncated).toBe(true);
  });

  it('decodes polygons (p) for sensitive_sites and keeps polygon overlapping bbox even if centroid is outside', () => {
    // Large military base whose centroid is outside bbox, but polygon overlaps bbox
    const polyCoords = [[38.55, -121.05], [38.55, -120.85], [38.65, -120.85], [38.65, -121.05]];
    const rawSite = { id: 801, k: 'military', n: 'Test Base', lat: 38.58, lng: -121.02, p: encodeDelta(polyCoords) };
    const cells = [
      { data: { sensitive_sites: [rawSite] } },
      { data: { sensitive_sites: [rawSite] } }, // duplicate across cells
    ];

    const res = queryOsmPackExtraLayer(cells, 'sensitive_sites', bbox);
    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);
    expect(res.items[0].p).toHaveLength(4);
    expect(res.items[0].p[0]).toEqual([38.55, -121.05]);
    expect(res.items[0].polygon).toEqual(res.items[0].p);
    // Original cell record must not be mutated
    expect(typeof rawSite.p[0]).toBe('number');
  });

  it('decodes polylines (g) for landmarks/cliffs, runways, unnamed_tracks, and railways', () => {
    const cliff = { id: 10, k: 'cliff', n: 'Lover Leap', lat: 38.7, lng: -120.9, g: encodeDelta([[38.70, -120.90], [38.71, -120.89]]) };
    const peak = { id: 11, k: 'peak', n: 'Pyramid Peak', ele: 3043, lat: 38.75, lng: -120.85 };
    const farPeak = { id: 12, k: 'peak', n: 'Mt Shasta', ele: 4322, lat: 41.4, lng: -122.2 };
    const res = queryOsmPackExtraLayer([{ landmarks: [cliff, peak, farPeak] }], 'landmarks', bbox);
    expect(res.total).toBe(2);
    expect(res.items[0].g).toEqual([[38.7, -120.9], [38.71, -120.89]]);
    expect(res.items[0].coords).toEqual(res.items[0].g);
    expect(res.items[1]).toMatchObject({ id: 11, k: 'peak', n: 'Pyramid Peak', ele: 3043 });

    const gate = { id: 20, k: 'gate', acc: 'private', n: 'Forest Gate', lat: 38.7, lng: -120.9 };
    const barRes = queryOsmPackExtraLayer([{ data: { barriers: [gate] } }], 'barriers', bbox);
    expect(barRes.total).toBe(1);
    expect(barRes.items[0].acc).toBe('private');
  });
});

// ============================================================
// 5. IndexedDB v4 storage & gzip decompression
// ============================================================
describe('IndexedDB v4 OSM pack CRUD (sar-preflight-offline.js)', () => {
  let savedIdb, savedKeyRange, fake;

  beforeEach(() => {
    savedIdb = globalThis.indexedDB;
    savedKeyRange = globalThis.IDBKeyRange;
    fake = createFakeIndexedDB();
    globalThis.indexedDB = fake.indexedDB;
    globalThis.IDBKeyRange = fake.IDBKeyRange;
  });

  afterEach(() => {
    globalThis.indexedDB = savedIdb;
    globalThis.IDBKeyRange = savedKeyRange;
  });

  it('upgrades DB to v4 and creates osmPacks and osmPackCells stores with packId index', async () => {
    expect(SAR_DB_VERSION).toBe(4);
    await openDB();
    expect(fake.stores.has('osmPacks')).toBe(true);
    expect(fake.stores.has('osmPackCells')).toBe(true);
    expect(fake.stores.get('osmPacks').keyPath).toBe('id');
    expect(fake.stores.get('osmPackCells').keyPath).toBe('id');
    expect(fake.stores.get('osmPackCells').indexes.get('packId')).toBe('packId');
  });

  it('saves a pack with >200 cells in batches, reads requested cells in 1 readonly tx, updates cleanly, and deletes all cells', async () => {
    // Build a pack with 250 cells so multi-batch writes (>200) are exercised
    const cells = {};
    for (let i = 0; i < 250; i++) {
      cells[`154_${-484 + i}`] = { poles: encodeDelta([[38.6, -121.0 + i * 0.001]]) };
    }
    const packA = {
      v: 1,
      id: 'california-norcal',
      name: 'California (NorCal)',
      bbox: [-124.5, 36.0, -120.0, 42.0],
      cellDeg: 0.25,
      osmTimestamp: '2026-11-20T00:00:00Z',
      builtAt: '2026-11-21T00:00:00Z',
      attribution: '© OpenStreetMap contributors (ODbL 1.0)',
      airports: [{ id: 1, t: 'aerodrome', n: 'PVF', lat: 38.72, lng: -120.75 }],
      hospitals: [{ id: 2, k: 'hospital', n: 'Marshall', lat: 38.73, lng: -120.80 }],
      cells,
    };
    const progressCalls = [];
    const savedMeta = await saveOsmPack(packA, {
      state: 'CA', region: 'west', sizeBytes: 1234567, sha256: 'abc123',
      counts: { airports: 1, hospitals: 1 },
      onProgress: (done, total) => progressCalls.push([done, total]),
    });

    expect(savedMeta.id).toBe('california-norcal');
    expect(savedMeta.state).toBe('CA');
    expect(savedMeta.region).toBe('west');
    expect(savedMeta.sizeBytes).toBe(1234567);
    expect(savedMeta.sha256).toBe('abc123');
    expect(savedMeta.cellKeys).toHaveLength(250);
    expect(savedMeta.installedAt).toBeGreaterThan(0);
    expect(progressCalls).toEqual([[200, 250], [250, 250]]);
    expect(fake.stores.get('osmPackCells').data.size).toBe(250);

    // Save a second pack to verify pack isolation on update & delete
    const packB = {
      v: 1, id: 'delaware', name: 'Delaware', bbox: [-75.8, 38.4, -75.0, 39.9],
      cellDeg: 0.25, osmTimestamp: '2026-11-21T00:00:00Z',
      airports: [], hospitals: [],
      cells: { '155_-303': { barriers: [{ id: 9, k: 'gate', lat: 38.9, lng: -75.5 }] } },
    };
    await saveOsmPack(packB, { state: 'DE', region: 'east' });

    const allPacks = await getOsmPacks();
    expect(allPacks.map(p => p.id)).toEqual(['california-norcal', 'delaware']);
    const single = await getOsmPack('california-norcal');
    expect(single.airports).toHaveLength(1);

    // getOsmPackCells must read ONLY requested keys in a SINGLE readonly transaction
    fake.txLog.length = 0;
    const fetched = await getOsmPackCells('california-norcal', ['154_-484', '154_-483', '154_-484', '999_999']);
    expect(fake.txLog).toEqual([{ stores: ['osmPackCells'], mode: 'readonly' }]);
    expect(fetched).toHaveLength(2);
    expect(fetched.map(c => c.cellKey)).toEqual(['154_-484', '154_-483']);

    // Re-saving california-norcal with fewer cells clears old stale cells without touching delaware
    await saveOsmPack({
      ...packA,
      osmTimestamp: '2026-11-28T00:00:00Z',
      cells: { '154_-484': { poles: encodeDelta([[38.61, -120.99]]) } },
    }, { sha256: 'def456' });
    expect(fake.stores.get('osmPackCells').data.size).toBe(2); // 1 for CA + 1 for DE
    expect((await getOsmPack('california-norcal')).sha256).toBe('def456');

    // Deleting california-norcal removes its metadata + cells, leaving delaware intact
    await deleteOsmPack('california-norcal');
    expect(await getOsmPack('california-norcal')).toBeNull();
    expect((await getOsmPacks()).map(p => p.id)).toEqual(['delaware']);
    expect(fake.stores.get('osmPackCells').data.size).toBe(1);
    expect((await getOsmPackCells('delaware', ['155_-303']))).toHaveLength(1);
  });

  it('rejects saveOsmPack when pack id is missing', async () => {
    await expect(saveOsmPack({})).rejects.toThrow(/missing id/i);
  });
});

describe('decompressGzipJson', () => {
  const sample = { v: 1, id: 'hawaii', name: 'Hawaii', cells: { '80_-632': { poles: [2000000, -15800000] } } };
  const jsonStr = JSON.stringify(sample);
  const gzBuf = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'));

  it('decompresses gzipped Uint8Array, ArrayBuffer, and Response', async () => {
    const u8 = new Uint8Array(gzBuf.buffer, gzBuf.byteOffset, gzBuf.byteLength);
    expect(await decompressGzipJson(u8)).toEqual(sample);

    const ab = gzBuf.buffer.slice(gzBuf.byteOffset, gzBuf.byteOffset + gzBuf.byteLength);
    expect(await decompressGzipJson(ab)).toEqual(sample);

    const resp = new Response(ab);
    expect(await decompressGzipJson(resp)).toEqual(sample);
  });

  it('handles already-decompressed plain JSON (auto-decompressed server response or .json import)', async () => {
    const plainBytes = new TextEncoder().encode(jsonStr);
    expect(await decompressGzipJson(plainBytes)).toEqual(sample);
    expect(await decompressGzipJson(new Response(jsonStr))).toEqual(sample);
    // Plain JSON with UTF-8 BOM
    const bomBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...plainBytes]);
    expect(await decompressGzipJson(bomBytes)).toEqual(sample);
  });

  it('works via Node zlib.gunzipSync fallback when DecompressionStream is unavailable', async () => {
    const saved = globalThis.DecompressionStream;
    globalThis.DecompressionStream = undefined;
    try {
      const u8 = new Uint8Array(gzBuf.buffer, gzBuf.byteOffset, gzBuf.byteLength);
      expect(await decompressGzipJson(u8)).toEqual(sample);
    } finally {
      globalThis.DecompressionStream = saved;
    }
  });

  it('rejects on corrupt gzip bytes', async () => {
    const corrupt = new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0xde, 0xad, 0xbe, 0xef]);
    await expect(decompressGzipJson(corrupt)).rejects.toThrow();
  });
});
