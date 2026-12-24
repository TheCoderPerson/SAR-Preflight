// End-to-end BVLOS viewshed integration tests: placement -> dual rings ->
// runViewshed (flat + ridge with shared VLOS AGL) -> green/orange RGBA render ->
// persistence -> vector polygon export -> briefing -> recompute toggle.
const core = require('../../sar-preflight-core.js');
Object.assign(globalThis, core);
const raster = require('../../sar-preflight-raster.js');
Object.assign(globalThis, raster);

function makeCircle(latlng, opts) {
  return {
    __kind: 'circle', _latlng: latlng, _radius: opts.radius, options: opts,
    getRadius() { return this._radius; }, setRadius(r) { this._radius = r; },
    getLatLng() { return this._latlng; }, setLatLng(ll) { this._latlng = ll; },
    addTo(map) { map.addLayer(this); return this; },
  };
}
const markerStub = (ll) => ({
  _ll: ll, _popup: null,
  on() { return this; }, addTo() { return this; },
  bindPopup(h) { this._popup = h; return this; },
  setPopupContent(h) { this._popup = h; return this; },
  getLatLng() { return this._ll; },
});
globalThis.L = {
  marker: (ll) => markerStub(ll),
  circle: (ll, opts) => makeCircle(ll, opts),
  latLngBounds: (sw, ne) => ({
    getSouthWest: () => ({ lat: sw[0], lng: sw[1] }),
    getNorthEast: () => ({ lat: ne[0], lng: ne[1] }),
  }),
  imageOverlay: (url, bounds, opts) => ({
    url, bounds, options: opts,
    addTo(m) { m.addLayer(this); return this; },
    setUrl(u) { this.url = u; },
    setBounds(b) { this.bounds = b; },
    getBounds() { return this.bounds; },
    setOpacity() {},
  }),
  layerGroup: () => {
    const layers = [];
    return {
      addLayer(l) { layers.push(l); },
      removeLayer(l) { const i = layers.indexOf(l); if (i >= 0) layers.splice(i, 1); },
      clearLayers() { layers.length = 0; },
      getLayers() { return layers; },
      addTo(m) { m.addLayer(this); return this; },
    };
  },
  DomEvent: { stopPropagation() {} },
};

const app = require('../../sar-preflight.js');
const {
  S, onViewshedMapClick, runViewshed, recomputeViewshed, _toPersistable,
  _exportViewshedPolygonRecords, _briefingObserverLines,
  VLOS_RING_STYLE, BVLOS_RING_STYLE,
} = app;

function makeMap() {
  const on = new Set();
  return {
    addLayer(l) { on.add(l); },
    removeLayer(l) { on.delete(l); },
    hasLayer(l) { return on.has(l); },
    on() {}, off() {},
    getContainer: () => ({ style: {} }),
    getZoom: () => 14,
    getPixelBounds: () => ({ min: { x: 0, y: 0 }, max: { x: 800, y: 800 } }),
    latLngToLayerPoint: () => ({ x: 0, y: 0 }),
  };
}

describe('BVLOS viewshed end-to-end', () => {
  const obs = { lat: 38.7, lng: -120.99 };
  let demElevationFn;
  let origFetch, origGeoTIFF, origSaveViewshed, origGetCtx, origToDataURL, origImageData;
  let lastOverlayImageData;

  beforeEach(() => {
    demElevationFn = () => 100; // flat 100 m ground by default
    lastOverlayImageData = null;
    origGetCtx = HTMLCanvasElement.prototype.getContext;
    origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    origImageData = globalThis.ImageData;
    globalThis.ImageData = class { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };
    HTMLCanvasElement.prototype.getContext = () => ({ putImageData: (img) => { lastOverlayImageData = img; } });
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,AAAA';
    S.map = makeMap();
    S.mapLayers = {};
    S.viewsheds = [];
    S.activeViewshedId = null;
    S._viewshedRunningId = null;
    S._viewshedPicking = false;
    S._vlosGhost = null;
    S._bvlosGhost = null;
    S._vlosMove = null;
    S._areaGen = 1;
    S._overlayWanted = { canopy: false, viewshed: false, shadow: false };
    S.is3D = false;
    localStorage.removeItem('sar_canopy_source');
    localStorage.removeItem('sar_canopy_proxy');

    document.body.innerHTML = `
      <input id="vsAgl" type="number" value="150">
      <input id="vsVlos" type="number" value="300">
      <input id="vsBvlosEnabled" type="checkbox" checked>
      <div id="vsBvlosRow"><input id="vsBvlos" type="number" value="600"><div id="vsBvlosHint"></div></div>
      <input id="vsOpacity" type="range" value="0.5">
      <span id="viewshedOpacityVal">50%</span>
      <span id="viewshedStatus"></span>
      <div id="vsProgressBar"></div>
      <div id="vsResult"></div>
      <div id="vsObserverList"></div>
      <div id="layerList"></div>`;

    origFetch = globalThis.fetch;
    origGeoTIFF = globalThis.GeoTIFF;
    origSaveViewshed = globalThis.saveViewshed;
    globalThis.isOnline = () => true;
    globalThis.saveViewshed = vi.fn(async () => {});

    // Return a tiny fake TIFF buffer for 3DEP exportImage; GeoTIFF.fromArrayBuffer
    // decodes it using demElevationFn(row, col, w, h) on the requested bbox.
    globalThis.fetch = vi.fn(async (url) => {
      const s = String(url);
      if (s.includes('3DEPElevation/ImageServer/exportImage')) {
        const u = new URL(s);
        const bb = u.searchParams.get('bbox').split(',').map(Number);
        const [w, h] = u.searchParams.get('size').split(',').map(Number);
        const buf = new TextEncoder().encode(JSON.stringify({ bb, w, h })).buffer;
        return { ok: true, status: 200, arrayBuffer: async () => buf };
      }
      // Overpass / canopy: empty / fail cleanly so viewshed runs on DEM
      return { ok: true, status: 200, json: async () => ({ elements: [] }) };
    });

    globalThis.GeoTIFF = {
      fromArrayBuffer: async (buf) => {
        const { bb, w, h } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
        const data = new Float32Array(w * h);
        for (let r = 0; r < h; r++) {
          for (let c = 0; c < w; c++) data[r * w + c] = demElevationFn(r, c, w, h);
        }
        return {
          getImage: async () => ({
            getWidth: () => w,
            getHeight: () => h,
            getBoundingBox: () => bb,
            readRasters: async () => [data],
          }),
        };
      },
      fromUrl: async () => ({
        getImageCount: async () => 1,
        getImage: async () => ({
          getBoundingBox: () => [0, 0, 1, 1], // no overlap -> skips canopy immediately with no retry backoff
          getWidth: () => 1,
          getHeight: () => 1,
        }),
      }),
    };
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    globalThis.GeoTIFF = origGeoTIFF;
    HTMLCanvasElement.prototype.getContext = origGetCtx;
    HTMLCanvasElement.prototype.toDataURL = origToDataURL;
    if (origImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = origImageData;
    if (origSaveViewshed === undefined) delete globalThis.saveViewshed;
    else globalThis.saveViewshed = origSaveViewshed;
    delete globalThis.isOnline;
    document.body.innerHTML = '';
  });

  it('places observer with BVLOS, draws both rings, computes green VLOS + orange BVLOS, persists, exports split polygons, and formats briefing', async () => {
    // Wait for runViewshed triggered by onViewshedMapClick: drive explicitly so we can await it
    S._viewshedPicking = true;
    const origRun = S._viewshedRunningId;
    onViewshedMapClick(obs);
    // Wait for the async runViewshed kicked off by onViewshedMapClick to finish
    await vi.waitFor(() => {
      expect(S._viewshedRunningId).toBeNull();
      expect(S.viewsheds[0].computedAt).toBeTruthy();
    }, { timeout: 5000 });

    const rec = S.viewsheds[0];
    expect(rec.aglFt).toBe(150);
    expect(rec.vlosFt).toBe(300);
    expect(rec.bvlosFt).toBe(600);
    expect(rec.grid).toBeTruthy();
    expect(rec.mask).toBeInstanceOf(Uint8Array);
    expect(rec.coverage).toBeCloseTo(1, 1);
    expect(rec.bvlosCoverage).toBeCloseTo(1, 1);

    // Permanent rings: green VLOS (300 ft) + orange BVLOS (600 ft)
    const rings = S.mapLayers.observer_rings.getLayers();
    expect(rings).toHaveLength(2);
    expect(rings[0].getRadius()).toBeCloseTo(ftToM(300), 5);
    expect(rings[0].options.color).toBe(VLOS_RING_STYLE.color);
    expect(rings[1].getRadius()).toBeCloseTo(ftToM(600), 5);
    expect(rings[1].options.color).toBe(BVLOS_RING_STYLE.color);

    // Mask encoding + RGBA colors: VLOS cell is green, BVLOS cell is orange, outside is transparent
    const { col: oc, row: or } = latLngToCell(rec.grid, obs.lat, obs.lng);
    const vlosStep = Math.floor(ftToM(150) / rec.grid.resM); // well inside VLOS (300 ft)
    const bvlosStep = Math.floor(ftToM(450) / rec.grid.resM); // between 300 ft and 600 ft
    const vlosIdx = or * rec.grid.cols + (oc + vlosStep);
    const bvlosIdx = or * rec.grid.cols + (oc + bvlosStep);
    expect(rec.mask[vlosIdx]).toBe(1);
    expect(rec.mask[bvlosIdx]).toBe(VIEWSHED_BVLOS_BIT | 1);

    const rgba = viewshedMaskToRGBA(rec.grid, rec.mask);
    expect([rgba[vlosIdx * 4], rgba[vlosIdx * 4 + 1], rgba[vlosIdx * 4 + 2], rgba[vlosIdx * 4 + 3]])
      .toEqual([34, 197, 94, 255]);    // green
    expect([rgba[bvlosIdx * 4], rgba[bvlosIdx * 4 + 1], rgba[bvlosIdx * 4 + 2], rgba[bvlosIdx * 4 + 3]])
      .toEqual([249, 115, 22, 255]);   // orange
    // Rendered overlay canvas received the exact same green VLOS and orange BVLOS pixels
    expect(lastOverlayImageData).toBeTruthy();
    expect(Array.from(lastOverlayImageData.data.slice(vlosIdx * 4, vlosIdx * 4 + 4))).toEqual([34, 197, 94, 255]);
    expect(Array.from(lastOverlayImageData.data.slice(bvlosIdx * 4, bvlosIdx * 4 + 4))).toEqual([249, 115, 22, 255]);

    // Result line & persistence
    expect(document.getElementById('vsResult').textContent).toContain('300 ft VLOS');
    expect(document.getElementById('vsResult').textContent).toContain('600 ft BVLOS');
    expect(document.getElementById('vsResult').textContent).toContain('green = VLOS, orange = BVLOS');
    const persisted = _toPersistable(rec);
    expect(persisted.bvlosFt).toBe(600);
    expect(persisted.bvlosCoverage).toBeCloseTo(1, 1);
    expect(globalThis.saveViewshed).toHaveBeenCalled();

    // Vector polygon export separates green VLOS and orange BVLOS polygons
    const polyRecs = _exportViewshedPolygonRecords();
    const vlosPolys = polyRecs.filter(p => p.styleId === 'viewshed');
    const bvlosPolys = polyRecs.filter(p => p.styleId === 'viewshedBvlos');
    expect(vlosPolys.length).toBeGreaterThan(0);
    expect(bvlosPolys.length).toBeGreaterThan(0);
    expect(vlosPolys[0].name).toContain('(VLOS)');
    expect(bvlosPolys[0].name).toContain('(BVLOS)');

    // Briefing lines include BVLOS range and coverage
    const brief = _briefingObserverLines().join('\n');
    expect(brief).toContain('VLOS 300 ft | BVLOS 600 ft');
    expect(brief).toContain('of BVLOS visible');
  });

  it('uses the VLOS AGL height for BVLOS line-of-sight calculations and recomputeViewshed respects checkbox toggling', async () => {
    // Place a 60 m tall east-west ridge ~100 m north of center (inside BVLOS)
    demElevationFn = (r, c, w, h) => {
      const mid = Math.floor(h / 2);
      // Roughly 100 m north of center on a ~233 m half-width grid
      const ridgeRow = Math.floor(mid - (100 / (ftToM(600) + 50)) * (h / 2));
      return Math.abs(r - ridgeRow) <= 1 ? 160 : 100;
    };
    const rec = makeViewshedRecord({ id: 'vs_ridge', observer: obs, aglFt: 50, vlosFt: 300, bvlosFt: 600, name: 'Ridge' });
    S.viewsheds = [rec];
    S.activeViewshedId = rec.id;
    await runViewshed(rec.id);
    const lowBvlosCov = rec.bvlosCoverage;

    // Raise VLOS AGL to 400 ft and recompute: BVLOS coverage increases because BVLOS uses VLOS AGL
    document.getElementById('vsAgl').value = '400';
    recomputeViewshed(rec.id);
    await vi.waitFor(() => {
      expect(S._viewshedRunningId).toBeNull();
      expect(rec.aglFt).toBe(400);
      expect(rec.bvlosCoverage).toBeGreaterThan(lowBvlosCov);
    }, { timeout: 5000 });

    // Uncheck BVLOS and recompute -> observer drops BVLOS and shows only 1 ring
    document.getElementById('vsBvlosEnabled').checked = false;
    recomputeViewshed(rec.id);
    await vi.waitFor(() => {
      expect(S._viewshedRunningId).toBeNull();
      expect(rec.bvlosFt).toBeNull();
      expect(rec.bvlosCoverage).toBeNull();
      expect(rec.bvlosMaxAltFt).toBeNull();
      expect(rec.bvlosMaxTerrainFt).toBeNull();
    }, { timeout: 5000 });
    expect(S.mapLayers.observer_rings.getLayers()).toHaveLength(1);
    expect(Array.from(rec.mask).some(v => (v & VIEWSHED_BVLOS_BIT) !== 0)).toBe(false);
  });

  it('computes, displays, persists, and exports viewshed max altitude above takeoff across VLOS and BVLOS terrain', async () => {
    // Sloped terrain climbing northward from takeoff (250 ft MSL):
    //   - observer & south half: 250 ft MSL
    //   - inside VLOS (north of center, within 300 ft): rises up to 1500 ft MSL (clearly visible upward slope)
    //   - inside BVLOS (between 300 ft and 600 ft north): rises up to 1950 ft MSL (visible)
    //   - far south cell behind a steep drop/wall: occluded 3000 ft peak shouldn't count
    document.getElementById('vsAgl').value = '400';
    document.getElementById('vsVlos').value = '300';
    document.getElementById('vsBvlos').value = '600';
    document.getElementById('vsBvlosEnabled').checked = true;

    const halfWidthM = ftToM(600) + 50;
    demElevationFn = (r, c, w, h) => {
      const midR = Math.floor(h / 2);
      const midC = Math.floor(w / 2);
      const drM = (midR - r) * (2 * halfWidthM / h); // positive = north
      const dcM = (c - midC) * (2 * halfWidthM / w); // positive = east
      const drFt = drM * FT_PER_M;
      const dcFt = dcM * FT_PER_M;
      // North corridor (inside VLOS <= 300 ft): rises cleanly from 250 ft to 1500 ft peak at 250 ft north
      if (drFt > 0 && Math.abs(dcFt) < 40 && drFt <= 250) {
        return (250 + (drFt / 250) * (1500 - 250)) * M_PER_FT;
      }
      // East corridor (reaches into BVLOS 300..600 ft): rises steadily from 250 ft to 1950 ft at 500 ft east
      // (convex-free linear slope so the entire east ramp stays visible from takeoff!)
      if (dcFt > 0 && Math.abs(drFt) < 40 && dcFt <= 500) {
        return (250 + (dcFt / 500) * (1950 - 250)) * M_PER_FT;
      }
      // South corridor: tall 2000 ft cliff at 80..120 ft south occludes a 2200 ft plateau behind it
      // (the cliff itself is inside VLOS only if visible, so place cliff at 40 ft? No — test occlusion
      //  by placing a 1400 ft wall at 100 ft south and a 3000 ft hidden basin? A 3000 ft peak at 450 ft
      //  with 400 ft AGL is at 3400 ft, which clears a 1400 ft wall at 100 ft; instead a 1200 ft wall
      //  at 40 ft south gives ray slope (1200-255.5)/40 = 23.6, so at 200 ft south ray is at 4978 ft,
      //  completely occluding a 3000 ft peak at 200 ft south!)
      if (drFt < 0 && Math.abs(dcFt) < 60) {
        const sFt = -drFt;
        if (sFt >= 30 && sFt <= 50) return 1200 * M_PER_FT;
        if (sFt >= 180 && sFt <= 220) return 3000 * M_PER_FT;
      }
      return 250 * M_PER_FT;
    };

    S._viewshedPicking = true;
    onViewshedMapClick(obs);
    await vi.waitFor(() => {
      expect(S._viewshedRunningId).toBeNull();
      expect(S.viewsheds[0].computedAt).toBeTruthy();
    }, { timeout: 5000 });

    const rec = S.viewsheds[0];
    expect(rec.obsElevFt).toBe(250);
    // Highest visible terrain in VLOS reaches ~1500 ft (occluded 3000 ft south peak ignored) -> max alt ~1650 ft
    expect(rec.vlosMaxTerrainFt).toBeGreaterThanOrEqual(1450);
    expect(rec.vlosMaxTerrainFt).toBeLessThanOrEqual(1520);
    expect(rec.vlosMaxAltFt).toBeGreaterThanOrEqual(1600);
    expect(rec.vlosMaxAltFt).toBeLessThanOrEqual(1670);
    // Cumulative BVLOS reaches ~1950 ft along east ramp -> max alt ~2100 ft above takeoff (strictly > VLOS)
    expect(rec.bvlosMaxTerrainFt).toBeGreaterThanOrEqual(1900);
    expect(rec.bvlosMaxTerrainFt).toBeLessThanOrEqual(1960);
    expect(rec.bvlosMaxAltFt).toBeGreaterThanOrEqual(2050);
    expect(rec.bvlosMaxAltFt).toBeLessThanOrEqual(2110);
    expect(rec.bvlosMaxAltFt).toBeGreaterThan(rec.vlosMaxAltFt);

    // Observer list row shows compact VLOS / BVLOS max alt with full tooltip
    const maxEl = document.querySelector('#vsObserverList .vs-obs-maxalt');
    expect(maxEl).toBeTruthy();
    expect(maxEl.textContent).toBe(`Max ${rec.vlosMaxAltFt.toLocaleString('en-US')} / ${rec.bvlosMaxAltFt.toLocaleString('en-US')} ft`);
    expect(maxEl.title).toContain('takeoff 250 ft MSL, + 400 ft AGL');

    // Result line, marker popup, persistence, polygon export, and briefing all include max alt
    expect(document.getElementById('vsResult').textContent).toContain('Max alt:');
    expect(rec._marker._popup).toContain('Max alt setting:');
    expect(rec._marker._popup).toContain('legal ceiling remains AGL above local terrain');

    const persisted = _toPersistable(rec);
    expect(persisted.obsElevFt).toBe(rec.obsElevFt);
    expect(persisted.vlosMaxTerrainFt).toBe(rec.vlosMaxTerrainFt);
    expect(persisted.vlosMaxAltFt).toBe(rec.vlosMaxAltFt);
    expect(persisted.bvlosMaxTerrainFt).toBe(rec.bvlosMaxTerrainFt);
    expect(persisted.bvlosMaxAltFt).toBe(rec.bvlosMaxAltFt);

    const polyRecs = _exportViewshedPolygonRecords();
    const vlosPoly = polyRecs.find(p => p.styleId === 'viewshed');
    const bvlosPoly = polyRecs.find(p => p.styleId === 'viewshedBvlos');
    expect(vlosPoly.description).toContain('Max alt setting (VLOS):');
    expect(bvlosPoly.description).toContain('Max alt setting (BVLOS):');

    const brief = _briefingObserverLines().join('\n');
    expect(brief).toContain('Max alt setting:');
    expect(brief).toContain('legal ceiling remains AGL above local terrain');
  });
});
