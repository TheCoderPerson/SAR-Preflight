const core = require('../../sar-preflight-core.js');
Object.assign(globalThis, core);
const raster = require('../../sar-preflight-raster.js');
Object.assign(globalThis, raster);

globalThis.L = {
  marker: () => ({ on() { return this; }, addTo() { return this; }, bindPopup() { return this; }, getLatLng() { return { lat: 0, lng: 0 }; } }),
  layerGroup: () => ({ _l: [], addLayer(x) { this._l.push(x); }, removeLayer() {}, clearLayers() { this._l = []; }, getLayers() { return this._l; }, addTo() { return this; } }),
  DomEvent: { stopPropagation() {} },
};

const { _observerPopupHtml } = require('../../sar-preflight.js');

// Mid-latitude observer: the sun crosses the 0–30° glare band every day of
// the year, so the glare advisory is always present for this location.
const baseRec = () => ({
  name: 'Ridge', observer: { lat: 38.7, lng: -120.9 }, aglFt: 200, vlosFt: 2500,
  coverage: 0.8, computedAt: 1, grid: {}, mask: new Uint8Array(1), backdrop: null,
});

describe('_observerPopupHtml advisories', () => {
  it('includes today\'s sun-glare windows with times and bearing ranges', () => {
    const html = _observerPopupHtml(baseRec());
    expect(html).toContain('Glare risk today');
    expect(html).toMatch(/\d{2}:\d{2}–\d{2}:\d{2} brg \d{3}°–\d{3}°/);
    expect(html).toContain('near-overhead passes can glare any time');
  });

  it('flags terrain-backdrop sectors above the threshold as a compass range', () => {
    const rec = baseRec();
    rec.backdrop = new Array(16).fill(0);
    rec.backdrop[4] = 0.9; rec.backdrop[5] = 0.7; // E, ESE mostly below the skyline
    const html = _observerPopupHtml(rec);
    expect(html).toContain('Terrain backdrop toward E–ESE');
    expect(html).toContain('drone below skyline');
  });

  it('omits the backdrop line when no sector crosses the threshold', () => {
    const rec = baseRec();
    rec.backdrop = new Array(16).fill(0.2); // some low-angle terrain but mostly sky
    expect(_observerPopupHtml(rec)).not.toContain('Terrain backdrop');
  });

  it('omits the backdrop line when the analysis was not computed', () => {
    expect(_observerPopupHtml(baseRec())).not.toContain('Terrain backdrop');
  });

  it('says so explicitly when terrain shields all low sun (deep canyon)', () => {
    const rec = baseRec();
    rec.horizon = { stepDeg: 3, angles: new Array(120).fill(45) }; // 45° walls all around
    const html = _observerPopupHtml(rec);
    expect(html).toContain('No low-sun glare today — surrounding terrain hides the sun');
    expect(html).not.toContain('Glare risk today');
  });

  it('includes BVLOS max distance and BVLOS coverage when enabled', () => {
    const rec = { ...baseRec(), bvlosFt: 6000, bvlosCoverage: 0.45 };
    const html = _observerPopupHtml(rec);
    expect(html).toContain('VLOS 2500 ft · BVLOS 6000 ft');
    expect(html).toContain('80% of VLOS visible · 45% of BVLOS visible');
  });

  it('includes max altitude setting breakdown and local-terrain AGL reminder when computed', () => {
    const vlosRec = { ...baseRec(), aglFt: 400, obsElevFt: 250, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1650 };
    const vlosHtml = _observerPopupHtml(vlosRec);
    expect(vlosHtml).toContain('Max alt setting: 1,650 ft above takeoff (takeoff 250 ft → peak 1,500 ft MSL + 400 ft AGL)');
    expect(vlosHtml).toContain('legal ceiling remains AGL above local terrain');

    const bvlosRec = { ...vlosRec, bvlosFt: 6000, bvlosCoverage: 0.45, bvlosMaxTerrainFt: 1950, bvlosMaxAltFt: 2100 };
    const bvlosHtml = _observerPopupHtml(bvlosRec);
    expect(bvlosHtml).toContain('VLOS 1,650 ft (peak 1,500 ft MSL) · BVLOS 2,100 ft (peak 1,950 ft MSL) above takeoff');

    expect(_observerPopupHtml(baseRec())).not.toContain('Max alt setting');
  });
});
