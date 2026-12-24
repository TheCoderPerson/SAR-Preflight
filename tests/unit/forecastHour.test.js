const core = require('../../sar-preflight-core.js');
const {
  viewedTimeInfo, aqiEntryAt, alertPhaseAt, precipKindText,
  hrrrMetaUrl, hrrrTileUrl, parseHrrrMeta, hrrrMinuteFor, hrrrCovers, dataSourceSummary, assessRisk, DEFAULT_THRESHOLDS,
} = core;

const T0 = Date.UTC(2026, 11, 24, 16, 0); // Thu 8 AM PST
const H = 3600e3;
const times = Array.from({ length: 24 }, (_, i) => new Date(T0 + i * H).toISOString());

describe('viewedTimeInfo', () => {
  it('NOW is never a forecast', () => {
    expect(viewedTimeInfo(times, 0)).toMatchObject({ forecast: false, offset: 'NOW', ms: null });
  });
  it('names the hour in the area zone, with the offset', () => {
    const v = viewedTimeInfo(times, 5, { tz: 'America/Los_Angeles', nowMs: T0 });
    expect(v).toMatchObject({ forecast: true, offset: '+5h', clock: 'Thu 1:00 PM', zoned: 'Thu 1:00 PM PST', ms: T0 + 5 * H, past: false });
  });
  it('flags an hour that is already over', () => {
    expect(viewedTimeInfo(times, 2, { nowMs: T0 + 4 * H }).past).toBe(true);
  });
  it('an hour with no timestamp stays a forecast, time unknown', () => {
    expect(viewedTimeInfo([], 3)).toMatchObject({ forecast: true, ms: null, clock: 'time unknown' });
  });
});

describe('forecast-hour lookups', () => {
  it('aqiEntryAt: the matching hour, null beyond the forecast', () => {
    const hourly = { time: [T0 / 1000, T0 / 1000 + 3600], us_aqi: [40, 160], pm2_5: [5, null] };
    expect(aqiEntryAt(hourly, T0 + H)).toMatchObject({ us_aqi: 160, pm2_5: null });
    expect(aqiEntryAt(hourly, T0 + 5 * H)).toBeNull();
    expect(aqiEntryAt(null, T0)).toBeNull();
  });
  it('alertPhaseAt: only a stated end can end an alert', () => {
    const a = { onset: new Date(T0 + 2 * H).toISOString(), ends: new Date(T0 + 6 * H).toISOString() };
    expect(alertPhaseAt(a, T0)).toBe('upcoming');
    expect(alertPhaseAt(a, T0 + 3 * H)).toBe('active');
    expect(alertPhaseAt(a, T0 + 6 * H)).toBe('ended');
    expect(alertPhaseAt({ onset: a.onset, ends: null }, T0 + 90 * H)).toBe('active');
  });
  it('precipKindText names the type', () => {
    expect([73, 63, 66, 95, 3, null].map(precipKindText)).toEqual(['snow', 'rain', 'freezing rain', 'thunderstorm', '', '']);
  });
  it('a forecast hour without a precipitation value is an advisory, not dry', () => {
    const wx = { visibility: 16000, temperature_2m: 65, weather_code: 0, precipitation_probability: null };
    const run = isNow => assessRisk({ ...wx, _isNow: isNow }, { maxWind: 5, maxGust: 5 }, { center: 500 }, DEFAULT_THRESHOLDS);
    expect(run(false).cautions.join()).toMatch(/Precipitation forecast unavailable/);
    expect(run(true).cautions.join()).not.toMatch(/Precipitation forecast unavailable/);
  });
});

describe('HRRR forecast radar addressing', () => {
  it('pins the run in the tile URL', () => {
    expect(hrrrTileUrl(Date.UTC(2026, 11, 24, 15), 240)).toMatch(/REFP-F0240-202612241500\/\{z\}\/\{x\}\/\{y\}\.png$/);
    expect(hrrrMetaUrl(60)).toMatch(/refp_0060\.json$/);
  });
  it('a target past the run has no frame', () => {
    const run = Date.UTC(2026, 11, 24, 15);
    expect(hrrrMinuteFor(run, run + 18 * H)).toBe(1080);
    expect(hrrrMinuteFor(run, run + 19 * H)).toBeNull();
    expect(hrrrMinuteFor(run, run - H)).toBeNull();
  });
  it('covers the lower 48, not Alaska or Hawaii', () => {
    expect([[38.7, -121], [47.6, -122.3], [25.8, -80.2], [44.8, -68.8]].every(p => hrrrCovers(...p))).toBe(true);
    expect([[21.3, -157.8], [61.2, -149.9], [18.4, -66.1]].some(p => hrrrCovers(...p))).toBe(false);
  });
  it('rejects malformed frame details', () => {
    expect(parseHrrrMeta({ model_init_utc: 'x', forecast_minute: 60 })).toBeNull();
    expect(parseHrrrMeta({ model_init_utc: '2026-12-24T15:00:00Z', forecast_minute: 60 }).validMs).toBe(Date.UTC(2026, 11, 24, 16));
  });
});

describe('dataSourceSummary', () => {
  const rows = (...s) => s.map((state, i) => ({ name: 'S' + i, state }));
  it('counts down while loading, including sources not started yet', () => {
    expect(dataSourceSummary(rows('ok', 'updating', 'waiting'), { loading: true })).toMatchObject({ left: 2, text: '2 OF 3 SOURCES LEFT', tone: 'loading' });
  });
  it('shows a failure before loading ends', () => {
    expect(dataSourceSummary(rows('error', 'updating', 'ok'), { loading: true }).text).toBe('1 OF 3 LEFT \u00B7 1 FAILED');
  });
  it('is only green when every source answered live', () => {
    expect(dataSourceSummary(rows('ok', 'ok'))).toMatchObject({ tone: 'ok', text: '\u2713 ALL 2 SOURCES LOADED' });
    expect(dataSourceSummary(rows('ok', 'cached')).tone).toBe('warn');
    expect(dataSourceSummary(rows('ok', 'waiting'))).toMatchObject({ tone: 'warn', left: 0 });
    expect(dataSourceSummary(rows('ok', 'cached', 'error')).tone).toBe('error');
  });
});
