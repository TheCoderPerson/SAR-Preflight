const {
  makeViewshedRecord, viewshedFilenameSlug, uniqueViewshedName, observerKmlDescription,
} = require('../../sar-preflight-raster.js');
const { KML_STYLE_DEFS, kmlStyles } = require('../../sar-preflight-core.js');

describe('makeViewshedRecord', () => {
  it('normalizes a record and defaults missing fields', () => {
    const r = makeViewshedRecord({ id: 'vs_1', observer: { lat: 38.7, lng: -120.9 } });
    expect(r.id).toBe('vs_1');
    expect(r.observer).toEqual({ lat: 38.7, lng: -120.9 });
    expect(r.aglFt).toBe(200);
    expect(r.vlosFt).toBe(2500);
    expect(r.bvlosFt).toBeNull();
    expect(r.grid).toBeNull();
    expect(r.mask).toBeNull();
    expect(r.coverage).toBeNull();
    expect(r.bvlosCoverage).toBeNull();
    expect(r.obsElevFt).toBeNull();
    expect(r.vlosMaxTerrainFt).toBeNull();
    expect(r.vlosMaxAltFt).toBeNull();
    expect(r.bvlosMaxTerrainFt).toBeNull();
    expect(r.bvlosMaxAltFt).toBeNull();
    expect(r.visible).toBe(true); // new observers show immediately
    expect(r.buildingCount).toBeNull(); // buildings not included until a compute stamps them
  });

  it('structuresInCanopy defaults false (records saved before the NAIP-CHM option) and round-trips true', () => {
    expect(makeViewshedRecord({ id: 'x', observer: { lat: 1, lng: 2 } }).structuresInCanopy).toBe(false);
    expect(makeViewshedRecord({ id: 'x', observer: { lat: 1, lng: 2 }, structuresInCanopy: true }).structuresInCanopy).toBe(true);
  });

  it('KML description says buildings are inside the NAIP-CHM surface instead of an OSM count', () => {
    const naip = makeViewshedRecord({ id: 'x', observer: { lat: 38.7, lng: -120.99 }, canopySource: 'NAIP-CHM', structuresInCanopy: true, coverage: 0.5 });
    const d = observerKmlDescription(naip);
    expect(d).toContain('Canopy: NAIP-CHM');
    expect(d).toContain('Buildings: included in the NAIP-CHM height surface');
    expect(d).not.toContain('OSM footprints as obstacles');
    const osm = makeViewshedRecord({ id: 'y', observer: { lat: 38.7, lng: -120.99 }, canopySource: 'Meta CHMv2', buildingCount: 4, coverage: 0.5 });
    expect(observerKmlDescription(osm)).toContain('Buildings: 4 OSM footprints as obstacles');
  });

  it('keeps a persisted buildingCount (including 0)', () => {
    expect(makeViewshedRecord({ id: 'x', observer: { lat: 1, lng: 2 }, buildingCount: 37 }).buildingCount).toBe(37);
    expect(makeViewshedRecord({ id: 'x', observer: { lat: 1, lng: 2 }, buildingCount: 0 }).buildingCount).toBe(0);
  });

  it('keeps a persisted visible:false (toggled-off viewshed)', () => {
    const r = makeViewshedRecord({ id: 'x', observer: { lat: 1, lng: 2 }, visible: false });
    expect(r.visible).toBe(false);
  });

  it('coerces mask to Uint8Array and keeps supplied params', () => {
    const r = makeViewshedRecord({ id: 'x', observer: { lat: 1, lng: 2 }, aglFt: 300, vlosFt: 3000, mask: [0, 1, 1, 0], coverage: 0.5 });
    expect(r.mask).toBeInstanceOf(Uint8Array);
    expect(Array.from(r.mask)).toEqual([0, 1, 1, 0]);
    expect(r.aglFt).toBe(300);
    expect(r.vlosFt).toBe(3000);
    expect(r.coverage).toBe(0.5);
  });

  it('keeps bvlosFt and bvlosCoverage when bvlosFt > vlosFt, and drops bvlosFt <= vlosFt to null', () => {
    const ok = makeViewshedRecord({
      id: 'b1', observer: { lat: 1, lng: 2 }, vlosFt: 2500, bvlosFt: 5000, bvlosCoverage: 0.42,
      obsElevFt: 0, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1700, bvlosMaxTerrainFt: 1950, bvlosMaxAltFt: 2150,
    });
    expect(ok.bvlosFt).toBe(5000);
    expect(ok.bvlosCoverage).toBe(0.42);
    expect(ok.obsElevFt).toBe(0); // sea level preserved, never null
    expect(ok.vlosMaxAltFt).toBe(1700);
    expect(ok.bvlosMaxAltFt).toBe(2150);
    const same = makeViewshedRecord({
      id: 'b2', observer: { lat: 1, lng: 2 }, vlosFt: 2500, bvlosFt: 2500, bvlosCoverage: 0.42,
      vlosMaxAltFt: 1700, bvlosMaxTerrainFt: 1950, bvlosMaxAltFt: 2150,
    });
    expect(same.bvlosFt).toBeNull();
    expect(same.bvlosCoverage).toBeNull();
    expect(same.vlosMaxAltFt).toBe(1700);
    expect(same.bvlosMaxTerrainFt).toBeNull();
    expect(same.bvlosMaxAltFt).toBeNull();
    const smaller = makeViewshedRecord({ id: 'b3', observer: { lat: 1, lng: 2 }, vlosFt: 2500, bvlosFt: 1000 });
    expect(smaller.bvlosFt).toBeNull();
  });

  it('returns null when the observer is invalid', () => {
    expect(makeViewshedRecord({ id: 'x', observer: { lat: NaN, lng: 2 } })).toBeNull();
    expect(makeViewshedRecord({ id: 'x' })).toBeNull();
  });
});

describe('viewshedFilenameSlug', () => {
  it('makes a filesystem-safe slug', () => {
    expect(viewshedFilenameSlug('Ridge Top #2')).toBe('Ridge_Top_2');
    expect(viewshedFilenameSlug('  a / b  ')).toBe('a_b');
    expect(viewshedFilenameSlug('')).toBe('observer');
    expect(viewshedFilenameSlug(null)).toBe('observer');
    expect(viewshedFilenameSlug('x'.repeat(60)).length).toBe(40);
  });
});

describe('uniqueViewshedName', () => {
  it('returns the base when free and suffixes on collision', () => {
    expect(uniqueViewshedName('Ridge', [])).toBe('Ridge');
    expect(uniqueViewshedName('Ridge', ['Ridge'])).toBe('Ridge (2)');
    expect(uniqueViewshedName('Ridge', new Set(['Ridge', 'Ridge (2)']))).toBe('Ridge (3)');
    expect(uniqueViewshedName('', [])).toBe('Observer');
  });
});

describe('observerKmlDescription', () => {
  it('renders plain-text fields with coverage', () => {
    const desc = observerKmlDescription({
      name: 'LZ-1', observer: { lat: 38.7, lng: -120.9 }, aglFt: 200, vlosFt: 2500,
      grid: {}, mask: new Uint8Array(1), coverage: 0.73, demSource: '3DEP ~3 m', canopySource: 'Meta 1 m', computedAt: 0,
    });
    expect(desc).toContain('Observer: LZ-1');
    expect(desc).toContain('Location: 38.70000, -120.90000');
    expect(desc).toContain('Drone AGL: 200 ft');
    expect(desc).toContain('VLOS range: 2500 ft');
    expect(desc).toContain('73% of VLOS visible');
    expect(desc).not.toMatch(/[<>]/); // plain text
  });

  it('marks not-yet-computed observers', () => {
    const desc = observerKmlDescription({ name: 'X', observer: { lat: 1, lng: 2 }, aglFt: 200, vlosFt: 2500 });
    expect(desc).toContain('Viewshed: not computed');
  });

  it('includes BVLOS max distance and coverage when BVLOS is enabled', () => {
    const desc = observerKmlDescription({
      name: 'LZ-2', observer: { lat: 38.7, lng: -120.9 }, aglFt: 200, vlosFt: 2500, bvlosFt: 6000,
      grid: {}, mask: new Uint8Array(1), coverage: 0.8, bvlosCoverage: 0.45,
    });
    expect(desc).toContain('VLOS range: 2500 ft');
    expect(desc).toContain('BVLOS max distance: 6000 ft');
    expect(desc).toContain('80% of VLOS visible / 45% of BVLOS visible');
  });

  it('includes max altitude setting breakdown and local-AGL reminder when computed (plain text)', () => {
    const vlosDesc = observerKmlDescription({
      name: 'Peak', observer: { lat: 38.7, lng: -120.9 }, aglFt: 400, vlosFt: 2500,
      grid: {}, mask: new Uint8Array(1), coverage: 0.7,
      obsElevFt: 250, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1650,
    });
    expect(vlosDesc).toContain('Max alt setting: 1,650 ft above takeoff (takeoff 250 ft → peak 1,500 ft MSL + 400 ft AGL)');
    expect(vlosDesc).toContain('legal ceiling remains AGL above local terrain');
    expect(vlosDesc).not.toMatch(/[<>]/);

    const bvlosDesc = observerKmlDescription({
      name: 'Peak BVLOS', observer: { lat: 38.7, lng: -120.9 }, aglFt: 400, vlosFt: 2500, bvlosFt: 5000,
      grid: {}, mask: new Uint8Array(1), coverage: 0.7, bvlosCoverage: 0.5,
      obsElevFt: 250, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1650,
      bvlosMaxTerrainFt: 1950, bvlosMaxAltFt: 2100,
    });
    expect(bvlosDesc).toContain('VLOS 1,650 ft (peak 1,500 ft MSL)');
    expect(bvlosDesc).toContain('BVLOS 2,100 ft (peak 1,950 ft MSL)');
    expect(bvlosDesc).not.toMatch(/[<>]/);
  });
});

describe('observer KML style', () => {
  it('defines an observer style that kmlStyles() emits', () => {
    expect(KML_STYLE_DEFS.observer).toBeTruthy();
    expect(kmlStyles()).toContain('<Style id="observer">');
  });

  it('defines a filled viewshed polygon style that kmlStyles() emits', () => {
    expect(KML_STYLE_DEFS.viewshed).toBeTruthy();
    expect(KML_STYLE_DEFS.viewshed.fill).toBeTruthy();
    expect(kmlStyles()).toContain('<Style id="viewshed">');
  });

  it('defines a filled orange BVLOS viewshed polygon style that kmlStyles() emits', () => {
    expect(KML_STYLE_DEFS.viewshedBvlos).toBeTruthy();
    expect(KML_STYLE_DEFS.viewshedBvlos.fill).toBeTruthy();
    expect(kmlStyles()).toContain('<Style id="viewshedBvlos">');
  });
});
