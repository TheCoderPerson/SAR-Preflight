const {
  curvatureDrop, isVisible, computeViewshed, viewshedCoverage, viewshedMaxAltitude, formatViewshedMaxAlt, compositeViewsheds,
  buildDSM, sanitizeForKernel, stampBuildingsOnDSM, makeGrid, latLngToCell,
  M_PER_FT, PILOT_EYE_M, KERNEL_SENTINEL, VIEWSHED_ACTIVE_BIT, VIEWSHED_BVLOS_BIT,
} = require('../../sar-preflight-raster.js');

// ============================================================
// curvatureDrop
// ============================================================

describe('curvatureDrop(rangeM, t)', () => {
  it('is zero at the endpoints', () => {
    expect(curvatureDrop(1000, 0)).toBe(0);
    expect(curvatureDrop(1000, 1)).toBe(0);
  });
  it('is symmetric about the midpoint', () => {
    expect(curvatureDrop(1000, 0.3)).toBeCloseTo(curvatureDrop(1000, 0.7), 9);
  });
  it('matches d*(range-d)/(2R)', () => {
    const range = 2000, t = 0.4, d = t * range;
    expect(curvatureDrop(range, t)).toBeCloseTo(d * (range - d) / (2 * 6371008.8), 9);
  });
  it('is positive in the interior (drop below the chord)', () => {
    expect(curvatureDrop(5000, 0.5)).toBeGreaterThan(0);
  });
});

// ============================================================
// isVisible — synthetic 1-D DSMs (cols x 1 row)
// ============================================================

describe('isVisible', () => {
  const flat = (n) => new Float32Array(n); // all zeros

  it('flat terrain → target is visible', () => {
    const dsm = flat(5);
    expect(isVisible(0, 0, 2, 4, 0, 2, dsm, 5, 1, 1)).toBe(true);
  });

  it('a wall between observer and target blocks LOS', () => {
    const dsm = new Float32Array([0, 0, 10, 0, 0]); // wall at col 2
    expect(isVisible(0, 0, 2, 4, 0, 2, dsm, 5, 1, 1)).toBe(false);
  });

  it('a wall does NOT block a target in front of it', () => {
    const dsm = new Float32Array([0, 0, 10, 0, 0]);
    // target at col 1, before the wall — no intermediate cells
    expect(isVisible(0, 0, 2, 1, 0, 2, dsm, 5, 1, 1)).toBe(true);
  });

  it('a ridge hides a far target, and raising the target (AGL) reveals it', () => {
    const dsm = new Float32Array([0, 5, 0, 0, 0]); // 5 m ridge at col 1
    // low target just above ground → blocked by the ridge
    expect(isVisible(0, 0, PILOT_EYE_M, 4, 0, 2, dsm, 5, 1, 1)).toBe(false);
    // raise the target to 20 m → clears the ridge
    expect(isVisible(0, 0, PILOT_EYE_M, 4, 0, 20, dsm, 5, 1, 1)).toBe(true);
  });

  it('off-grid intermediate cells are treated as blocked', () => {
    const dsm = flat(5);
    // ty out of the single row → the line leaves the grid
    expect(isVisible(0, 0, 2, 4, 5, 2, dsm, 5, 1, 1)).toBe(false);
  });
});

// ============================================================
// DSM / canopy interaction
// ============================================================

describe('buildDSM + isVisible (vegetation blocks via the surface model)', () => {
  it('a tree taller than the terrain blocks LOS where bare earth would not', () => {
    const dem = new Float32Array([0, 0, 0, 0, 0]);
    const canopy = new Float32Array([0, 8, 0, 0, 0]); // 8 m tree at col 1
    const bare = buildDSM(dem, null, 5);
    const withVeg = buildDSM(dem, canopy, 5);
    // bare earth → visible; with the tree → blocked
    expect(isVisible(0, 0, PILOT_EYE_M, 4, 0, 2, bare, 5, 1, 1)).toBe(true);
    expect(isVisible(0, 0, PILOT_EYE_M, 4, 0, 2, withVeg, 5, 1, 1)).toBe(false);
  });
});

describe('buildDSM', () => {
  it('adds positive canopy to the DEM', () => {
    expect(Array.from(buildDSM(new Float32Array([100, 100, 100]), new Float32Array([0, 5, 12]), 3)))
      .toEqual([100, 105, 112]);
  });
  it('clips negative and NaN canopy to zero', () => {
    expect(Array.from(buildDSM(new Float32Array([100, 100, 100]), new Float32Array([-3, NaN, 0]), 3)))
      .toEqual([100, 100, 100]);
  });
  it('null canopy yields a bare-earth copy of the DEM', () => {
    expect(Array.from(buildDSM(new Float32Array([1, 2, 3]), null, 3))).toEqual([1, 2, 3]);
  });
});

describe('sanitizeForKernel', () => {
  it('replaces NaN with the sentinel and preserves finite values', () => {
    expect(Array.from(sanitizeForKernel([1, NaN, 3], 3))).toEqual([1, KERNEL_SENTINEL, 3]);
  });
});

// ============================================================
// computeViewshed
// ============================================================

describe('computeViewshed', () => {
  it('on flat terrain marks every in-range cell visible and out-of-range cell hidden', () => {
    const grid = { rows: 9, cols: 9, resM: 1 };
    const dem = new Float32Array(81);
    const dsm = new Float32Array(81);
    const mask = computeViewshed({ grid, dem, dsm, obsCol: 4, obsRow: 4, aglM: 2, vlosRangeM: 3 });
    expect(mask[4 * 9 + 4]).toBe(1);          // observer cell
    expect(mask[4 * 9 + 7]).toBe(1);          // dc=3, in range, flat → visible
    expect(mask[4 * 9 + 8]).toBe(0);          // dc=4, out of VLOS radius
    expect(mask[0]).toBe(0);                  // far corner, out of range
  });

  it('a ridge occludes far cells; increasing AGL reveals them (monotonic)', () => {
    const grid = { rows: 1, cols: 9, resM: 1 };
    const dem = new Float32Array(9);
    const dsm = new Float32Array(9); dsm[3] = 5; // ridge at col 3
    const low = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 2, vlosRangeM: 9 });
    const high = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 30, vlosRangeM: 9 });
    expect(low[5]).toBe(0);   // hidden behind the ridge at low AGL
    expect(high[5]).toBe(1);  // visible once the drone climbs
  });

  it('returns an all-zero mask when the observer ground is unknown', () => {
    const grid = { rows: 5, cols: 5, resM: 1 };
    const dem = new Float32Array(25).fill(0); dem[2 * 5 + 2] = NaN;
    const dsm = new Float32Array(25);
    const mask = computeViewshed({ grid, dem, dsm, obsCol: 2, obsRow: 2, aglM: 2, vlosRangeM: 3 });
    expect(Array.from(mask).every(v => v === 0)).toBe(true);
  });

  it('skips cells with unknown terrain', () => {
    const grid = { rows: 1, cols: 5, resM: 1 };
    const dem = new Float32Array([0, 0, NaN, 0, 0]);
    const dsm = sanitizeForKernel(dem, 5);
    const mask = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 2, vlosRangeM: 5 });
    expect(mask[2]).toBe(0); // NaN-terrain target not assessed
  });

  it('marks VLOS cells as 1, BVLOS cells (beyond vlosRangeM up to bvlosRangeM) with VIEWSHED_BVLOS_BIT, and beyond bvlosRangeM as 0', () => {
    const grid = { rows: 1, cols: 10, resM: 1 };
    const dem = new Float32Array(10);
    const dsm = new Float32Array(10);
    const mask = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 2, vlosRangeM: 3, bvlosRangeM: 6 });
    expect(mask[0]).toBe(1);                       // observer
    expect(mask[3]).toBe(1);                       // dc=3, on VLOS boundary -> VLOS (green)
    expect(mask[4]).toBe(VIEWSHED_BVLOS_BIT | 1);  // dc=4, in BVLOS -> orange
    expect(mask[6]).toBe(VIEWSHED_BVLOS_BIT | 1);  // dc=6, on BVLOS boundary -> orange
    expect(mask[7]).toBe(0);                       // dc=7, out of BVLOS range
  });

  it('BVLOS uses the same VLOS AGL height for line-of-sight over a ridge', () => {
    const grid = { rows: 1, cols: 10, resM: 1 };
    const dem = new Float32Array(10);
    const dsm = new Float32Array(10); dsm[4] = 8; // ridge at col 4
    const low = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 2, vlosRangeM: 3, bvlosRangeM: 9 });
    const high = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 30, vlosRangeM: 3, bvlosRangeM: 9 });
    expect(low[7]).toBe(0);                         // BVLOS cell hidden behind ridge at low AGL
    expect(high[7]).toBe(VIEWSHED_BVLOS_BIT | 1);   // revealed as BVLOS when VLOS AGL increases
  });

  it('ignores bvlosRangeM when it is not greater than vlosRangeM', () => {
    const grid = { rows: 1, cols: 8, resM: 1 };
    const dem = new Float32Array(8);
    const dsm = new Float32Array(8);
    const mask = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 2, vlosRangeM: 4, bvlosRangeM: 3 });
    expect(mask[4]).toBe(1);
    expect(mask[5]).toBe(0);
    expect(Array.from(mask).some(v => (v & VIEWSHED_BVLOS_BIT) !== 0)).toBe(false);
  });
});

describe('viewshedCoverage', () => {
  it('reports the visible fraction of in-range cells', () => {
    const grid = { rows: 9, cols: 9, resM: 1 };
    const dem = new Float32Array(81);
    const dsm = new Float32Array(81);
    const mask = computeViewshed({ grid, dem, dsm, obsCol: 4, obsRow: 4, aglM: 2, vlosRangeM: 3 });
    // flat terrain → everything in range is visible → coverage 1.0
    expect(viewshedCoverage(grid, mask, 4, 4, 3)).toBeCloseTo(1, 5);
  });

  it('measures the BVLOS annulus (minRangeM, maxRangeM] independently of VLOS', () => {
    const grid = { rows: 1, cols: 10, resM: 1 };
    const dem = new Float32Array(10);
    const dsm = new Float32Array(10); dsm[4] = 50; // tall wall blocks cols 5..6 but leaves cols 0..3 visible
    const mask = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 2, vlosRangeM: 3, bvlosRangeM: 6 });
    expect(viewshedCoverage(grid, mask, 0, 0, 3)).toBeCloseTo(1, 5);     // VLOS 100% visible
    expect(viewshedCoverage(grid, mask, 0, 0, 6, 3)).toBeCloseTo(0, 5);  // BVLOS annulus 0% visible
    // Remove wall -> BVLOS annulus becomes 100% visible
    dsm[4] = 0;
    const clear = computeViewshed({ grid, dem, dsm, obsCol: 0, obsRow: 0, aglM: 2, vlosRangeM: 3, bvlosRangeM: 6 });
    expect(viewshedCoverage(grid, clear, 0, 0, 6, 3)).toBeCloseTo(1, 5);
  });
});

// ============================================================
// viewshedMaxAltitude + formatViewshedMaxAlt
// ============================================================

describe('viewshedMaxAltitude', () => {
  it('computes (highest visible terrain - takeoff) + AGL relative to takeoff', () => {
    // User example: takeoff 250 ft, highest visible point 1500 ft, 400 ft AGL -> 1650 ft above takeoff
    const grid = { rows: 1, cols: 5, resM: 10 };
    const dem = new Float32Array([250, 600, 1500, 900, 3000].map(ft => ft * M_PER_FT));
    // col 4 (3000 ft) is occluded (mask 0) and must NOT affect max altitude
    const mask = new Uint8Array([1, 1, 1, 1, 0]);
    const out = viewshedMaxAltitude(grid, dem, mask, 0, 0, 400, false);
    expect(out).toEqual({
      obsElevFt: 250,
      vlosMaxTerrainFt: 1500,
      vlosMaxAltFt: 1650,
      bvlosMaxTerrainFt: null,
      bvlosMaxAltFt: null,
    });
  });

  it('on flat or downhill terrain equals AGL without floating-point ceil overshoot', () => {
    const grid = { rows: 1, cols: 4, resM: 10 };
    const dem = new Float32Array([1000, 800, 500, 1000].map(ft => ft * M_PER_FT));
    const mask = new Uint8Array([1, 1, 1, 1]);
    const out = viewshedMaxAltitude(grid, dem, mask, 0, 0, 200, false);
    expect(out.obsElevFt).toBe(1000);
    expect(out.vlosMaxTerrainFt).toBe(1000);
    expect(out.vlosMaxAltFt).toBe(200);
  });

  it('rounds fractional elevation gain UP (Math.ceil) to the nearest foot', () => {
    const grid = { rows: 1, cols: 2, resM: 10 };
    const dem = new Float32Array([100 * M_PER_FT, 110.2 * M_PER_FT]);
    const mask = new Uint8Array([1, 1]);
    const out = viewshedMaxAltitude(grid, dem, mask, 0, 0, 200, false);
    expect(out.vlosMaxAltFt).toBe(211);
  });

  it('computes separate VLOS and cumulative BVLOS max alt when BVLOS is enabled', () => {
    const grid = { rows: 1, cols: 5, resM: 10 };
    // Takeoff 250 ft, VLOS peak 1500 ft, BVLOS peak 1950 ft, occluded peak 4000 ft
    const dem = new Float32Array([250, 1500, 1200, 1950, 4000].map(ft => ft * M_PER_FT));
    const mask = new Uint8Array([1, 1, VIEWSHED_BVLOS_BIT | 1, VIEWSHED_BVLOS_BIT | 1, 0]);
    const out = viewshedMaxAltitude(grid, dem, mask, 0, 0, 400, true);
    expect(out).toEqual({
      obsElevFt: 250,
      vlosMaxTerrainFt: 1500,
      vlosMaxAltFt: 1650,
      bvlosMaxTerrainFt: 1950,
      bvlosMaxAltFt: 2100,
    });
  });

  it('BVLOS max alt is cumulative (>= VLOS max alt) when the highest terrain is inside VLOS or BVLOS sees nothing', () => {
    const grid = { rows: 1, cols: 4, resM: 10 };
    const dem = new Float32Array([250, 1500, 900, 700].map(ft => ft * M_PER_FT));
    const mask = new Uint8Array([1, 1, VIEWSHED_BVLOS_BIT | 1, 0]);
    const out = viewshedMaxAltitude(grid, dem, mask, 0, 0, 400, true);
    expect(out.vlosMaxAltFt).toBe(1650);
    expect(out.bvlosMaxAltFt).toBe(1650);
    expect(out.bvlosMaxTerrainFt).toBe(1500);

    // Zero visible cells in BVLOS annulus still yields cumulative BVLOS == VLOS
    const vlosOnlyMask = new Uint8Array([1, 1, 0, 0]);
    const out2 = viewshedMaxAltitude(grid, dem, vlosOnlyMask, 0, 0, 400, true);
    expect(out2.bvlosMaxAltFt).toBe(1650);
    expect(out2.bvlosMaxTerrainFt).toBe(1500);
  });

  it('handles negative (below-sea-level) takeoff elevations accurately', () => {
    const grid = { rows: 1, cols: 2, resM: 10 };
    const dem = new Float32Array([-100 * M_PER_FT, 200 * M_PER_FT]);
    const mask = new Uint8Array([1, 1]);
    const out = viewshedMaxAltitude(grid, dem, mask, 0, 0, 400, false);
    expect(out.obsElevFt).toBe(-100);
    expect(out.vlosMaxTerrainFt).toBe(200);
    expect(out.vlosMaxAltFt).toBe(700);
  });

  it('returns null when observer ground is NaN, mask has no visible VLOS cells, or inputs are invalid', () => {
    const grid = { rows: 1, cols: 2, resM: 10 };
    expect(viewshedMaxAltitude(grid, new Float32Array([NaN, 100]), new Uint8Array([1, 1]), 0, 0, 200, false)).toBeNull();
    expect(viewshedMaxAltitude(grid, new Float32Array([100, 200]), new Uint8Array([0, 0]), 0, 0, 200, false)).toBeNull();
    expect(viewshedMaxAltitude(grid, new Float32Array([100, 200]), new Uint8Array([1, 1]), 5, 0, 200, false)).toBeNull();
    expect(viewshedMaxAltitude(grid, new Float32Array([100, 200]), new Uint8Array([1, 1]), 0, 0, NaN, false)).toBeNull();
    expect(viewshedMaxAltitude(null, null, null, 0, 0, 200, false)).toBeNull();
  });
});

describe('formatViewshedMaxAlt', () => {
  it('returns null when max alt has not been computed', () => {
    expect(formatViewshedMaxAlt(null)).toBeNull();
    expect(formatViewshedMaxAlt({ aglFt: 200, vlosFt: 2500 })).toBeNull();
  });

  it('formats VLOS-only max alt with compact label, takeoff/peak breakdown, and local-AGL reminder', () => {
    const f = formatViewshedMaxAlt({
      aglFt: 400, vlosFt: 2500, obsElevFt: 250, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1650,
    });
    expect(f.short).toBe('Max 1,650 ft');
    expect(f.detail).toBe('1,650 ft above takeoff (takeoff 250 ft → peak 1,500 ft MSL + 400 ft AGL)');
    expect(f.vlosDetail).toBe(f.detail);
    expect(f.bvlosDetail).toBeNull();
    expect(f.reminder).toContain('legal ceiling remains AGL above local terrain');
  });

  it('formats VLOS + BVLOS max alt with both values', () => {
    const f = formatViewshedMaxAlt({
      aglFt: 400, vlosFt: 2500, bvlosFt: 5000,
      obsElevFt: 250, vlosMaxTerrainFt: 1500, vlosMaxAltFt: 1650,
      bvlosMaxTerrainFt: 1950, bvlosMaxAltFt: 2100,
    });
    expect(f.short).toBe('Max 1,650 / 2,100 ft');
    expect(f.detail).toContain('VLOS 1,650 ft (peak 1,500 ft MSL)');
    expect(f.detail).toContain('BVLOS 2,100 ft (peak 1,950 ft MSL)');
    expect(f.detail).toContain('takeoff 250 ft MSL, + 400 ft AGL');
    expect(f.bvlosDetail).toContain('2,100 ft above takeoff');
    expect(f.bvlosDetail).toContain('VLOS+BVLOS');
  });
});

// ============================================================
// compositeViewsheds — union of several observers' masks for the single overlay
// ============================================================

describe('compositeViewsheds', () => {
  // A record whose whole grid is visible (mask all 1s).
  const fullRec = (lat, lng, halfM, resM) => {
    const grid = makeGrid(lat, lng, halfM, resM);
    return { grid, mask: new Uint8Array(grid.rows * grid.cols).fill(1) };
  };

  it('returns null with no computed records', () => {
    expect(compositeViewsheds([])).toBeNull();
    expect(compositeViewsheds(null)).toBeNull();
    expect(compositeViewsheds([{ grid: null, mask: null }])).toBeNull();
  });

  it('passes a single record through untouched (no resample)', () => {
    const rec = fullRec(38.7, -120.9, 500, 10);
    const out = compositeViewsheds([rec]);
    expect(out.grid).toBe(rec.grid);
    expect(out.mask).toBe(rec.mask);
  });

  it('unions two disjoint viewsheds into one covering grid', () => {
    const a = fullRec(38.70, -120.90, 500, 10);
    const b = fullRec(38.73, -120.90, 500, 10); // ~3.3 km north — no overlap
    const out = compositeViewsheds([a, b]);
    expect(out.grid.bounds.south).toBeCloseTo(a.grid.bounds.south, 9);
    expect(out.grid.bounds.north).toBeCloseTo(b.grid.bounds.north, 9);
    // Cells inside each source grid are visible…
    const inA = latLngToCell(out.grid, 38.70, -120.90);
    const inB = latLngToCell(out.grid, 38.73, -120.90);
    expect(out.mask[inA.row * out.grid.cols + inA.col]).toBe(1);
    expect(out.mask[inB.row * out.grid.cols + inB.col]).toBe(1);
    // …and the gap between them stays empty.
    const between = latLngToCell(out.grid, 38.715, -120.90);
    expect(out.mask[between.row * out.grid.cols + between.col]).toBe(0);
  });

  it('counts overlapping observers per cell (2 in a pairwise overlap, 3 where all see)', () => {
    const a = fullRec(38.70, -120.90, 500, 10);
    const b = fullRec(38.70, -120.90, 500, 10);   // fully overlaps a
    const c = fullRec(38.703, -120.90, 500, 10);  // offset north — partial overlap
    const out = compositeViewsheds([a, b, c]);
    const center = latLngToCell(out.grid, 38.70, -120.90); // inside a, b, AND c (c spans 38.6985..38.7075)
    expect(out.mask[center.row * out.grid.cols + center.col]).toBe(3);
    const southEdge = latLngToCell(out.grid, 38.6962, -120.90); // inside a+b only, south of c
    expect(out.mask[southEdge.row * out.grid.cols + southEdge.col]).toBe(2);
    const northEdge = latLngToCell(out.grid, 38.707, -120.90);  // inside c only
    expect(out.mask[northEdge.row * out.grid.cols + northEdge.col]).toBe(1);
  });

  it('a hidden cell in one viewshed shows if any other viewshed sees it', () => {
    const a = fullRec(38.70, -120.90, 500, 10);
    const b = fullRec(38.70, -120.90, 500, 10);
    b.mask = new Uint8Array(b.grid.rows * b.grid.cols); // b sees nothing
    const out = compositeViewsheds([b, a]);
    const c = latLngToCell(out.grid, 38.70, -120.90);
    expect(out.mask[c.row * out.grid.cols + c.col]).toBe(1); // a still wins
  });

  it('caps the union grid dimension for far-apart observers', () => {
    const a = fullRec(38.5, -120.9, 500, 5);
    const b = fullRec(39.0, -120.9, 500, 5); // ~55 km apart at 5 m res → way past cap
    const out = compositeViewsheds([a, b], 256);
    expect(Math.max(out.grid.rows, out.grid.cols)).toBeLessThanOrEqual(256);
    const inA = latLngToCell(out.grid, 38.5, -120.9);
    expect(out.mask[inA.row * out.grid.cols + inA.col]).toBe(1);
  });

  it('flags the active observer\'s cells with bit 128, counts in the low 7 bits', () => {
    const a = { ...fullRec(38.70, -120.90, 500, 10), id: 'a' };
    const b = { ...fullRec(38.70, -120.90, 500, 10), id: 'b' };   // fully overlaps a
    const c = { ...fullRec(38.703, -120.90, 500, 10), id: 'c' };  // offset north — partial overlap
    const out = compositeViewsheds([a, b, c], undefined, { activeId: 'c' });
    const northEdge = latLngToCell(out.grid, 38.707, -120.90);  // inside c only
    expect(out.mask[northEdge.row * out.grid.cols + northEdge.col]).toBe(128 | 1); // active only
    const center = latLngToCell(out.grid, 38.70, -120.90);      // inside a, b, AND c
    expect(out.mask[center.row * out.grid.cols + center.col]).toBe(128 | 3);       // active + 2 others
    const southEdge = latLngToCell(out.grid, 38.6962, -120.90); // inside a+b only, south of c
    expect(out.mask[southEdge.row * out.grid.cols + southEdge.col]).toBe(2);       // no bit 128
  });

  it('single record + activeId still passes through by reference (stays green)', () => {
    const rec = { ...fullRec(38.7, -120.9, 500, 10), id: 'only' };
    const out = compositeViewsheds([rec], undefined, { activeId: 'only' });
    expect(out.grid).toBe(rec.grid);
    expect(out.mask).toBe(rec.mask);
    expect(out.mask[0]).toBe(1); // no bit 128 written into the persisted record mask
  });

  it('activeId not among the records → plain counts everywhere', () => {
    const a = { ...fullRec(38.70, -120.90, 500, 10), id: 'a' };
    const b = { ...fullRec(38.70, -120.90, 500, 10), id: 'b' };
    const out = compositeViewsheds([a, b], undefined, { activeId: 'ghost' });
    const c = latLngToCell(out.grid, 38.70, -120.90);
    expect(out.mask[c.row * out.grid.cols + c.col]).toBe(2);
  });

  it('VLOS beats BVLOS in overlap, while BVLOS-only cells keep VIEWSHED_BVLOS_BIT and count overlap', () => {
    const bvlosRec = (lat, lng, id) => {
      const grid = makeGrid(lat, lng, 500, 10);
      return { id, grid, mask: new Uint8Array(grid.rows * grid.cols).fill(VIEWSHED_BVLOS_BIT | 1) };
    };
    const a = { ...fullRec(38.70, -120.90, 500, 10), id: 'a' };      // VLOS everywhere in south box
    const b = bvlosRec(38.703, -120.90, 'b');                         // BVLOS overlapping a + extending north
    const c = bvlosRec(38.703, -120.90, 'c');                         // second BVLOS overlapping b
    const out = compositeViewsheds([a, b, c], undefined, { activeId: 'b' });
    // Inside a (VLOS) + b,c (BVLOS): VLOS wins (no BVLOS bit, count=1 VLOS observer, not active)
    const overlap = latLngToCell(out.grid, 38.70, -120.90);
    expect(out.mask[overlap.row * out.grid.cols + overlap.col]).toBe(1);
    // North of a, inside b+c only: BVLOS bit set, count=2, active bit set (b is active)
    const northBvlos = latLngToCell(out.grid, 38.707, -120.90);
    expect(out.mask[northBvlos.row * out.grid.cols + northBvlos.col])
      .toBe(VIEWSHED_ACTIVE_BIT | VIEWSHED_BVLOS_BIT | 2);
  });
});

// ============================================================
// stampBuildingsOnDSM — OSM footprints as solid viewshed obstacles
// ============================================================

describe('stampBuildingsOnDSM', () => {
  // 50x50 grid, 10 m cells, centered at 38.7,-120.9; flat ground at 0 m.
  const mk = () => {
    const grid = makeGrid(38.7, -120.9, 250, 10);
    const n = grid.rows * grid.cols;
    return { grid, n, dem: new Float32Array(n), dsm: new Float32Array(n) };
  };
  // ~40 m square footprint (open [lon,lat] ring) centered on a point.
  const sq = (lat, lng, hM) => ({
    footprint: [
      [lng - 0.0002, lat - 0.0002], [lng + 0.0002, lat - 0.0002],
      [lng + 0.0002, lat + 0.0002], [lng - 0.0002, lat + 0.0002],
    ],
    heightM: hM,
  });

  it('raises DSM to ground + height inside the footprint, leaves outside alone', () => {
    const { grid, dem, dsm } = mk();
    const count = stampBuildingsOnDSM(grid, dsm, dem, [sq(38.7, -120.9, 12)]);
    expect(count).toBe(1);
    const inC = latLngToCell(grid, 38.7, -120.9);
    expect(dsm[inC.row * grid.cols + inC.col]).toBe(12);
    const outC = latLngToCell(grid, 38.7015, -120.9); // ~165 m north, outside
    expect(dsm[outC.row * grid.cols + outC.col]).toBe(0);
  });

  it('is a max — never lowers taller existing canopy DSM', () => {
    const { grid, dem, dsm } = mk();
    dsm.fill(30); // canopy already 30 m everywhere
    const count = stampBuildingsOnDSM(grid, dsm, dem, [sq(38.7, -120.9, 12)]);
    expect(count).toBe(1); // in-bounds building still counts
    const inC = latLngToCell(grid, 38.7, -120.9);
    expect(dsm[inC.row * grid.cols + inC.col]).toBe(30);
  });

  it('skips buildings outside the grid and invalid heights', () => {
    const { grid, dem, dsm } = mk();
    expect(stampBuildingsOnDSM(grid, dsm, dem, [sq(39.5, -120.9, 12)])).toBe(0);
    expect(stampBuildingsOnDSM(grid, dsm, dem, [sq(38.7, -120.9, 0)])).toBe(0);
    expect(stampBuildingsOnDSM(grid, dsm, dem, [sq(38.7, -120.9, NaN)])).toBe(0);
    expect(dsm.every(v => v === 0)).toBe(true);
    expect(stampBuildingsOnDSM(grid, dsm, dem, null)).toBe(0);
  });

  it('leaves cells with unknown ground (NaN dem) untouched', () => {
    const { grid, dem, dsm } = mk();
    const inC = latLngToCell(grid, 38.7, -120.9);
    dem[inC.row * grid.cols + inC.col] = NaN;
    dsm[inC.row * grid.cols + inC.col] = NaN;
    stampBuildingsOnDSM(grid, dsm, dem, [sq(38.7, -120.9, 12)]);
    expect(Number.isNaN(dsm[inC.row * grid.cols + inC.col])).toBe(true);
  });

  it('a stamped building blocks line of sight behind it in the full kernel', () => {
    const grid = makeGrid(38.7, -120.9, 250, 10);
    const n = grid.rows * grid.cols;
    const dem = new Float32Array(n); // flat ground
    const dsmRaw = buildDSM(dem, null, n);
    // 50 m tall wall spanning the full grid width, ~90-135 m north of center.
    const wall = {
      footprint: [
        [-120.904, 38.7008], [-120.896, 38.7008],
        [-120.896, 38.7012], [-120.904, 38.7012],
      ],
      heightM: 50,
    };
    expect(stampBuildingsOnDSM(grid, dsmRaw, dem, [wall])).toBe(1);
    const dsm = sanitizeForKernel(dsmRaw, n);
    const obs = latLngToCell(grid, 38.7, -120.9);
    const mask = computeViewshed({ grid, dem, dsm, obsCol: obs.col, obsRow: obs.row, aglM: 2, vlosRangeM: 240 });
    const south = latLngToCell(grid, 38.699, -120.9);   // open ground
    const beyond = latLngToCell(grid, 38.7018, -120.9); // behind the wall
    expect(mask[south.row * grid.cols + south.col]).toBe(1);
    expect(mask[beyond.row * grid.cols + beyond.col]).toBe(0);
  });
});
