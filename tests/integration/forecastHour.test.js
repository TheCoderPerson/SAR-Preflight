// The time bar on a future hour: the assessment, status strip, exports and
// radar all describe THAT hour and say so; at NOW they describe the present.
const core = require('../../sar-preflight-core.js');
Object.assign(globalThis, core);

let onMap;
const mkLayer = (url, opts) => {
  const h = {};
  return {
    url, options: { opacity: (opts && opts.opacity) || 0 },
    setOpacity(v) { this.options.opacity = v; return this; },
    addTo() { onMap.add(this); return this; },
    on(e, f) { h[e] = f; return this; }, fire(e) { h[e] && h[e](); },
  };
};
globalThis.L = { map: vi.fn(), tileLayer: vi.fn((u, o) => mkLayer(u, o)), control: { zoom: vi.fn() }, Draw: { Event: {} }, FeatureGroup: vi.fn() };

globalThis.formatAge = () => '1m ago'; // lives in sar-preflight-offline.js
const app = require('../../sar-preflight.js');
const { S } = app;

const H = 3600e3;
const A = { lat: 38.8, lng: -120.27 };
const fc = f => ({ type: 'FeatureCollection', features: f });
const text = id => document.getElementById(id).textContent;
const json = b => ({ ok: true, status: 200, json: async () => b, headers: { get: () => null } });
let T0;
const iso = h => new Date(T0 + h * H).toISOString();
const fill = v => Array(24).fill(v);

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 17, 5) }); // 9:05 AM PST
  T0 = Date.UTC(2026, 11, 24, 17);
  document.body.innerHTML = `
    <button id="statusStrip"><span id="ssBadge"></span><span id="ssSources"></span><span id="ssTime"></span><span id="ssText"></span><span id="ssOpen"></span><span id="ssProgress"><i></i></span></button>
    <div id="assessmentBanner"><span id="assessBadge" class="assessment-badge"></span><span id="assessTime"></span><span id="assessText"></span></div>
    <div id="panelTimeContext"></div><span id="tbTime"></span>
    <span id="wxCondTitle">Current Conditions</span><span class="fcst-chip"></span>
    <div id="radarControls"><button id="radarPlayBtn"></button><span id="radarTime"></span><span id="radarSource"></span></div>
    <div id="radarLegend"><span data-label="rain"></span><span data-kind="rain"></span><span data-label="snow"></span><span data-kind="snow"></span><span data-label="ice"></span><span data-kind="ice"></span></div>`;
  onMap = new Set();
  S.map = { hasLayer: l => onMap.has(l), removeLayer: l => onMap.delete(l), addLayer: l => onMap.add(l), invalidateSize() {}, getCenter: () => A };
  S.mapLayers = {}; S.sectionMeta = {}; S.dataSourceErrors = {}; S.lzs = [];
  S.wx = { temperature_2m: 65, visibility: 16000, surface_pressure: 1013, precipitation_probability: 0, weather_code: 0, wind_speed_10m: 5, wind_gusts_10m: 6, missionTz: 'America/Los_Angeles' };
  S.wx.hourly = {
    time: Array.from({ length: 24 }, (_, i) => iso(i)), temperature_2m: fill(65), visibility: fill(16000), surface_pressure: fill(1013),
    precipitation_probability: fill(0).map((v, i) => i === 3 ? 90 : v), weather_code: fill(0).map((v, i) => i === 3 ? 73 : v),
    wind_speed_10m: fill(5), wind_gusts_10m: fill(6),
  };
  S.wind = { maxWind: 5, maxGust: 6 }; S.elev = { center: 2000 };
  S.areaCenter = A; S.currentArea = {}; S.areaBounds = null; S.panelOpen = false; S.timeIdx = 0;
  S.nwsAlerts = []; S.tfrs = []; S.importedNotams = []; S.activeFires = []; S.adsbAircraft = []; S.metar = null; S.metarUnverified = false;
  S.faaAirspace = { classAirspace: fc([]), sua: fc([]), tfrs: fc([]), laanc: fc([]), nsRestrictions: fc([]), prohibited: fc([]) };
  S.fireDataUnverified = false; S.fireDanger = null; S.kp = null; S.kpForecast = null; S.aqi = null; S.aqiHourly = null; S.autoCheck = null;
  S.radarAnim = null; S.radarFcst = null; S.is3D = false;
  app._clearHrrrMetaCache();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { S.timeIdx = 0; S.radarFcst = null; S.currentArea = null; S.areaCenter = null; delete globalThis.fetch; document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks(); });

const assessAt = i => { S.timeIdx = i; app.computeAssessment(); return S.assessment; };
const all = a => a.limits.concat(a.advisories).join(' | ');

describe('assessment at the selected hour', () => {
  it('snow forecast at +3h is a limit for that hour only, and the strip says which hour', () => {
    expect(all(assessAt(0))).not.toMatch(/Precip/);
    expect(text('ssTime')).toBe('NOW');
    const a = assessAt(3);
    expect(a.limits.join()).toMatch(/Precip 90% \(snow\)/);
    expect(a.forecast).toMatchObject({ offset: '+3h', when: 'Thu 12:00 PM PST' });
    expect(text('ssTime')).toBe('FORECAST +3h \u00B7 Thu 12:00 PM');
    expect(text('ssBadge')).toMatch(/LIMIT/);
    expect(document.getElementById('statusStrip').className).toMatch(/forecast/);
  });

  it('never displays verdict words', () => {
    assessAt(3);
    expect(document.getElementById('statusStrip').textContent).not.toMatch(/\bGO\b|NO-GO|CAUTION/);
  });

  it('an observed low ceiling limits NOW, and is only an advisory at a forecast hour', () => {
    S.metar = { ok: true, ceilingFt: 300, visSm: 1, station: 'KAAA', obsTime: Date.now() - 10 * 60000 };
    expect(assessAt(0).limits.length).toBeGreaterThan(0);
    const a = assessAt(4);
    expect(a.limits).toEqual([]);
    expect(a.advisories.join()).toMatch(/Observed now: .*check the TAF for Thu 1:00 PM/);
  });

  it('alerts follow their own period: later start is named, ended drops to an advisory', () => {
    S.nwsAlerts = [{ event: 'Red Flag Warning', severity: 'Severe', onset: iso(2), ends: iso(6) }];
    expect(assessAt(1).limits.join()).toMatch(/Red Flag Warning \(starts Thu 11:00 AM\)/);
    expect(assessAt(4).limits.join()).toBe('NWS: Red Flag Warning');
    const later = assessAt(8);
    expect(later.limits).toEqual([]);
    expect(later.advisories.join()).toMatch(/Red Flag Warning ends Thu 3:00 PM.*may be extended/);
  });

  it('Kp and air quality come from their forecasts; a value held only for now says so', () => {
    S.kp = 2; S.kpForecast = [{ t: T0, kp: 2 }, { t: T0 + 3 * H, kp: 7 }];
    S.aqi = 200;
    S.aqiHourly = { time: [T0 / 1000 + 4 * 3600], us_aqi: [20] };
    const a = assessAt(4);
    expect(all(a)).toMatch(/Kp 7/);
    expect(all(a)).not.toMatch(/AQI/);
    expect(all(assessAt(9))).toMatch(/AQI 200\) \(as of now\)/);
  });

  it('a high forecast Kp is an advisory at its own hour only, from the default threshold of 5', () => {
    S.kp = 3; S.kpForecast = [{ t: T0, kp: 3 }, { t: T0 + 3 * H, kp: 5 }, { t: T0 + 6 * H, kp: 4 }];
    expect(all(assessAt(0))).not.toMatch(/Kp/);
    const a = assessAt(3);
    expect(a.advisories.join()).toMatch(/Geomagnetic Kp 5 — GNSS accuracy may degrade/);
    expect(a.limits.join()).not.toMatch(/Kp/);
    expect(all(assessAt(6))).not.toMatch(/Kp/);
  });

  it('live aircraft never judge a later hour, and scrubbing never notifies', () => {
    globalThis.checkAndNotify = vi.fn();
    assessAt(5);
    expect(globalThis.checkAndNotify).not.toHaveBeenCalled();
    assessAt(0);
    expect(globalThis.checkAndNotify).toHaveBeenCalledTimes(1);
    delete globalThis.checkAndNotify;
  });

  it('exports carry the hour the assessment is for', () => {
    assessAt(3);
    expect(app._assessTextForExport()).toMatch(/^\[FORECAST FOR Thu 12:00 PM PST \(\+3h\), NOT CURRENT\]/);
    assessAt(0);
    expect(app._assessmentTimeNote()).toBe('');
  });

  it('section titles and chips are marked at a forecast hour and cleared at NOW', () => {
    S.timeIdx = 3; app._markViewedTime();
    expect(text('wxCondTitle')).toBe('Forecast Conditions');
    expect(document.querySelector('.fcst-chip').textContent).toBe('FORECAST Thu 12:00 PM');
    S.timeIdx = 0; app._markViewedTime();
    expect(text('wxCondTitle')).toBe('Current Conditions');
    expect(document.querySelector('.fcst-chip').textContent).toBe('');
  });
});

describe('forecast radar', () => {
  const run = Date.UTC(2026, 11, 24, 15);
  const meta = init => vi.fn(async url => json({ model_init_utc: new Date(init).toISOString(), forecast_minute: Number(/refp_(\d+)/.exec(url)[1]), model_forecast_utc: '' }));
  const observed = () => { const l = mkLayer('obs', { opacity: 0.5 }); onMap.add(l); S.radarAnim = { frames: [{ time: T0 / 1000 }], layers: [l], index: 0, playing: false }; return l; };
  const go = async i => { S.timeIdx = i; app._syncRadarToTime(); await vi.advanceTimersByTimeAsync(400); };

  it('replaces the observed frame with the model frame valid at that hour, and NOW restores it', async () => {
    globalThis.fetch = meta(run);
    const obs = observed();
    await go(3);
    expect(obs.options.opacity).toBe(0);
    expect(S.radarFcst).toMatchObject({ state: 'ok', on: true });
    expect(S.radarFcst.frame.validMs).toBe(T0 + 3 * H);
    expect(S.radarFcst.url).toContain('REFP-F0300-202612241500');
    expect(text('radarTime')).toBe('FORECAST Thu 12:00 PM');
    expect(text('radarSource')).toBe('HRRR MODEL 15Z RUN');
    const layer = S.radarFcst.layer;
    await go(0);
    expect(S.radarFcst).toBeNull();
    expect(onMap.has(layer)).toBe(false);
    expect(obs.options.opacity).toBe(0.5);
  });

  it('uses the run the frame details name, not the guessed one', async () => {
    globalThis.fetch = meta(run - H);
    observed();
    await go(3);
    expect(S.radarFcst.url).toContain('REFP-F0360-202612241400');
  });

  it('past the end of the run: no radar on the map, and the panel says why', async () => {
    globalThis.fetch = meta(run);
    observed();
    await go(20);
    expect(S.radarFcst).toMatchObject({ state: 'none', layer: null });
    expect(text('radarSource')).toMatch(/NO FORECAST RADAR: model ends Fri 1 AM/);
  });

  it('a failed request is an error, never an empty map passed off as dry', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 503, headers: { get: () => null } }));
    observed();
    await go(3);
    expect(S.radarFcst.state).toBe('error');
    expect(S.dataSourceErrors['Forecast Radar']).toBeTruthy();
    expect(text('radarSource')).toMatch(/NO FORECAST RADAR/);
  });

  it('tiles that all fail are an error too', async () => {
    globalThis.fetch = meta(run);
    observed();
    await go(3);
    for (let i = 0; i < 4; i++) S.radarFcst.layer.fire('tileerror');
    expect(S.radarFcst.state).toBe('error');
  });

  it('outside the lower 48 nothing is requested', async () => {
    globalThis.fetch = meta(run);
    observed();
    S.areaCenter = { lat: 61.2, lng: -149.9 };
    await go(3);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(text('radarSource')).toMatch(/lower 48/);
  });

  it('dragging past several hours loads only the last; radar switched off loads none', async () => {
    globalThis.fetch = meta(run);
    const obs = observed();
    for (const i of [1, 2, 3, 4]) { S.timeIdx = i; app._syncRadarToTime(); }
    await vi.advanceTimersByTimeAsync(400);
    expect(S.radarFcst.frame.validMs).toBe(T0 + 4 * H);
    expect(globalThis.fetch.mock.calls.every(c => /refp_0360/.test(c[0]))).toBe(true);
    await go(0);
    obs.setOpacity(0);
    globalThis.fetch.mockClear();
    await go(6);
    expect(S.radarFcst.on).toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
