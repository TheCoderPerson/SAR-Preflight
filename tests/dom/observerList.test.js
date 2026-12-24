const core = require('../../sar-preflight-core.js');
Object.assign(globalThis, core);
const raster = require('../../sar-preflight-raster.js');
Object.assign(globalThis, raster);

globalThis.L = {
  marker: () => ({ on() { return this; }, addTo() { return this; }, bindPopup() { return this; }, getLatLng() { return { lat: 0, lng: 0 }; } }),
  layerGroup: () => ({ _l: [], addLayer(x) { this._l.push(x); }, removeLayer(x) { this._l = this._l.filter(y => y !== x); }, clearLayers() { this._l = []; }, getLayers() { return this._l; }, addTo() { return this; } }),
  DomEvent: { stopPropagation() {} },
};

const { S, renderObserverList } = require('../../sar-preflight.js');

describe('renderObserverList', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="vsObserverList"></div>';
    S.viewsheds = [];
    S.activeViewshedId = null;
  });

  it('shows an empty hint when there are no observers', () => {
    renderObserverList();
    expect(document.getElementById('vsObserverList').textContent).toMatch(/No observers/i);
  });

  it('renders one row per record with shown rows flagged and coverage variants', () => {
    S.viewsheds = [
      { id: 'a', name: 'Ridge', observer: { lat: 1, lng: 2 }, aglFt: 200, vlosFt: 2500, grid: {}, mask: new Uint8Array(1), coverage: 0.6, computedAt: 1 },
      { id: 'b', name: 'Pending', observer: { lat: 1, lng: 2 }, aglFt: 200, vlosFt: 2500, grid: null, mask: null, coverage: null, computedAt: 0, visible: false },
      { id: 'c', name: 'NoDem', observer: { lat: 1, lng: 2 }, aglFt: 200, vlosFt: 2500, grid: null, mask: null, coverage: null, computedAt: 5 },
    ];
    S.activeViewshedId = 'a';
    renderObserverList();
    const rows = document.querySelectorAll('#vsObserverList .vs-obs-row');
    expect(rows.length).toBe(3);
    expect(rows[0].classList.contains('active')).toBe(true);  // visible (default)
    expect(rows[1].classList.contains('active')).toBe(false); // toggled off
    expect(rows[2].classList.contains('active')).toBe(true);  // visible — several rows flag at once
    expect(rows[0].querySelector('.vs-obs-name').textContent).toBe('Ridge');
    expect(rows[0].querySelector('.vs-obs-cov').textContent).toBe('60%');
    expect(rows[1].querySelector('.vs-obs-cov').textContent).toMatch(/pending/i);
    expect(rows[2].querySelector('.vs-obs-cov').textContent).toBe('no DEM');
    // Each row has Show/Hide toggle / Recompute / Delete controls.
    expect(rows[0].querySelectorAll('.vs-obs-actions button').length).toBe(3);
    expect(rows[0].querySelector('.vs-obs-actions button').getAttribute('onclick')).toContain("toggleViewshedVisible('a')");
    expect(rows[0].querySelector('.vs-obs-actions button').title).toBe('Hide');
    expect(rows[1].querySelector('.vs-obs-actions button').title).toBe('Show');
  });

  it('shows a BVLOS badge and both VLOS/BVLOS percentages for BVLOS observers', () => {
    S.viewsheds = [
      { id: 'a', name: 'Ridge', observer: { lat: 1, lng: 2 }, aglFt: 200, vlosFt: 2500, bvlosFt: 5000, grid: {}, mask: new Uint8Array(1), coverage: 0.8, bvlosCoverage: 0.45, computedAt: 1 },
    ];
    renderObserverList();
    const row = document.querySelector('#vsObserverList .vs-obs-row');
    expect(row.querySelector('.vs-obs-name').textContent).toBe('Ridge');
    expect(row.textContent).toContain('BVLOS');
    expect(row.querySelector('.vs-obs-cov').textContent).toBe('80% / 45%');
  });

  it('displays compact max altitude setting with breakdown tooltip for VLOS and BVLOS observers', () => {
    S.viewsheds = [
      {
        id: 'v', name: 'Valley', observer: { lat: 1, lng: 2 }, aglFt: 400, vlosFt: 2500,
        grid: {}, mask: new Uint8Array(1), coverage: 0.75, computedAt: 1,
        obsElevFt: 250, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1650,
      },
      {
        id: 'b', name: 'Ridge BVLOS', observer: { lat: 1, lng: 2 }, aglFt: 400, vlosFt: 2500, bvlosFt: 5000,
        grid: {}, mask: new Uint8Array(1), coverage: 0.8, bvlosCoverage: 0.5, computedAt: 2,
        obsElevFt: 250, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1650,
        bvlosMaxTerrainFt: 1950, bvlosMaxAltFt: 2100,
      },
      {
        id: 'legacy', name: 'Legacy', observer: { lat: 1, lng: 2 }, aglFt: 200, vlosFt: 2500,
        grid: {}, mask: new Uint8Array(1), coverage: 0.6, computedAt: 3,
      },
    ];
    renderObserverList();
    const rows = document.querySelectorAll('#vsObserverList .vs-obs-row');
    const vMax = rows[0].querySelector('.vs-obs-maxalt');
    expect(vMax).toBeTruthy();
    expect(vMax.textContent).toBe('Max 1,650 ft');
    expect(vMax.title).toContain('takeoff 250 ft → peak 1,500 ft MSL + 400 ft AGL');
    expect(vMax.title).toContain('legal ceiling remains AGL above local terrain');

    const bMax = rows[1].querySelector('.vs-obs-maxalt');
    expect(bMax).toBeTruthy();
    expect(bMax.textContent).toBe('Max 1,650 / 2,100 ft');
    expect(bMax.title).toContain('BVLOS 2,100 ft (peak 1,950 ft MSL)');

    expect(rows[2].querySelector('.vs-obs-maxalt')).toBeNull();
  });
});
