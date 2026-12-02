/**
 * Resilient Live Telemetry Fetcher & Single-Flight Coalescing Cache for Next.js API Routes.
 *
 * Optimizations:
 * - Single-flight request coalescing (prevents thundering herds on hot endpoints)
 * - Two-tier bounded cache: 60s fresh TTL, 15m stale recovery on upstream outage
 * - Batch Open-Meteo / GloFAS coordinate fetching (reduces N downstream HTTP round-trips to 1)
 * - Strict 6.5s AbortSignal timeout
 * - ZERO FABRICATION: never synthesizes missing earthquakes, gauge readings, or weather values
 */

export type FeedStatus = 'ONLINE' | 'DEGRADED' | 'UNAVAILABLE';

export interface LiveWeatherSnapshot {
  status: FeedStatus;
  temp_c: number | null;
  rain1h_mm: number | null;
  rain24h_mm: number | null;
  rain48h_mm: number | null;
  peakRain_mm_hr: number | null;
  forecastRainNext6h_mm: number | null;
  forecastPeakRainNext6h_mm_hr: number | null;
  forecastRainNext24h_mm: number | null;
  forecastMaxFreezingLevelNext24h_m: number | null;
  soilMoistPct: number | null;
  freezingLevelM: number | null;
  surfacePressureHpa: number | null;
  windSpeedMs: number | null;
  snowDepthM: number | null;
  retrievedAt: string;
  error?: string;
}

export interface LiveGloFASSnapshot {
  status: FeedStatus;
  currentDischargeCumecs: number | null;
  peakForecastCumecs: number | null;
  dischargeDate: string | null;
  dailySeries: Array<{ date: string; dischargeCumecs: number | null }>;
  retrievedAt: string;
  error?: string;
}

export interface QuakeSummary {
  eventId: string;
  magnitude: number;
  place: string;
  distanceKm: number;
  depthKm: number;
  time: string;
  latitude: number;
  longitude: number;
}

export interface LiveSeismicSnapshot {
  status: FeedStatus;
  count: number;
  maxMagnitude: number;
  nearestQuake: QuakeSummary | null;
  events: QuakeSummary[];
  retrievedAt: string;
  error?: string;
}

interface CacheEntry<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}

const MAX_CACHE_ENTRIES = 256;
const UPSTREAM_TIMEOUT_MS = 6500;

const g = globalThis as unknown as {
  __ukisTelemetryCache?: Map<string, CacheEntry<unknown>>;
  __ukisTelemetryInFlight?: Map<string, Promise<unknown>>;
};

const cacheStore: Map<string, CacheEntry<unknown>> =
  g.__ukisTelemetryCache ?? (g.__ukisTelemetryCache = new Map());
const inFlightStore: Map<string, Promise<unknown>> =
  g.__ukisTelemetryInFlight ?? (g.__ukisTelemetryInFlight = new Map());

function setBounded<T>(key: string, value: T, freshTtlMs: number, staleTtlMs: number): void {
  if (cacheStore.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey !== undefined) cacheStore.delete(oldestKey);
  }
  const now = Date.now();
  cacheStore.set(key, {
    value,
    freshUntil: now + freshTtlMs,
    staleUntil: now + staleTtlMs,
  });
}

async function cachedSingleFlight<T>(
  key: string,
  freshTtlMs: number,
  staleTtlMs: number,
  fetcher: () => Promise<{ ok: boolean; value: T }>
): Promise<T> {
  const now = Date.now();
  const hit = cacheStore.get(key) as CacheEntry<T> | undefined;
  if (hit && now < hit.freshUntil) {
    return hit.value;
  }

  const existing = inFlightStore.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const task = (async (): Promise<T> => {
    try {
      const res = await fetcher();
      if (res.ok) {
        setBounded(key, res.value, freshTtlMs, staleTtlMs);
        return res.value;
      }
      if (hit && Date.now() < hit.staleUntil) {
        return hit.value;
      }
      return res.value;
    } catch (err) {
      if (hit && Date.now() < hit.staleUntil) {
        return hit.value;
      }
      throw err;
    } finally {
      inFlightStore.delete(key);
    }
  })();

  inFlightStore.set(key, task);
  return task;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))));
}

function parseOpenMeteoBlock(d: any): LiveWeatherSnapshot {
  const current = d?.current ?? {};
  const hourly = d?.hourly ?? {};
  const timeArr: string[] = Array.isArray(hourly.time) ? hourly.time : [];
  const precipArr: Array<number | null> = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
  const freezingArr: Array<number | null> = Array.isArray(hourly.freezing_level_height) ? hourly.freezing_level_height : [];
  const soilArr: Array<number | null> = Array.isArray(hourly.soil_moisture_0_to_7cm) ? hourly.soil_moisture_0_to_7cm : [];
  const snowArr: Array<number | null> = Array.isArray(hourly.snow_depth) ? hourly.snow_depth : [];

  // Locate the hourly index matching current.time (fixes past_days=1 index-0 staleness)
  let currentIdx = timeArr.length > 0 ? timeArr.length - 1 : -1;
  if (typeof current.time === 'string' && timeArr.length > 0) {
    const currentHourPrefix = current.time.slice(0, 13); // YYYY-MM-DDTHH
    const exact = timeArr.findIndex((t) => typeof t === 'string' && t.startsWith(currentHourPrefix));
    if (exact >= 0) {
      currentIdx = exact;
    } else {
      const targetMs = Date.parse(current.time);
      if (Number.isFinite(targetMs)) {
        let best = 0;
        for (let i = 0; i < timeArr.length; i++) {
          const ts = Date.parse(timeArr[i]);
          if (Number.isFinite(ts) && ts <= targetMs) best = i;
        }
        currentIdx = best;
      }
    }
  }

  const endExclusive = currentIdx >= 0 ? currentIdx + 1 : precipArr.length;
  const start24 = Math.max(0, endExclusive - 24);
  const start48 = Math.max(0, endExclusive - 48);

  const past24 = precipArr.slice(start24, endExclusive).filter((v): v is number => typeof v === 'number');
  const past48 = precipArr.slice(start48, endExclusive).filter((v): v is number => typeof v === 'number');
  const next6 = precipArr.slice(endExclusive, endExclusive + 6).filter((v): v is number => typeof v === 'number');
  const next24 = precipArr.slice(endExclusive, endExclusive + 24).filter((v): v is number => typeof v === 'number');
  const next24Freezing = freezingArr
    .slice(endExclusive, endExclusive + 24)
    .filter((v): v is number => typeof v === 'number');

  const rain24h = past24.length ? Math.round(past24.reduce((a, b) => a + b, 0) * 10) / 10 : null;
  const rain48h = past48.length ? Math.round(past48.reduce((a, b) => a + b, 0) * 10) / 10 : null;
  const peakRain = past24.length ? Math.round(Math.max(...past24) * 10) / 10 : null;
  const forecastRainNext6h = next6.length ? Math.round(next6.reduce((a, b) => a + b, 0) * 10) / 10 : null;
  const forecastPeakNext6h = next6.length ? Math.round(Math.max(...next6) * 10) / 10 : null;
  const forecastRainNext24h = next24.length ? Math.round(next24.reduce((a, b) => a + b, 0) * 10) / 10 : null;
  const forecastMaxFreezing24h = next24Freezing.length ? Math.round(Math.max(...next24Freezing)) : null;

  const pickAtOrBefore = (arr: Array<number | null>): number | null => {
    if (arr.length === 0) return null;
    const from = currentIdx >= 0 && currentIdx < arr.length ? currentIdx : arr.length - 1;
    for (let i = from; i >= 0; i--) {
      if (typeof arr[i] === 'number') return arr[i] as number;
    }
    const fallback = arr.find((v): v is number => typeof v === 'number');
    return typeof fallback === 'number' ? fallback : null;
  };

  const soilRaw = pickAtOrBefore(soilArr);
  const freezingRaw = pickAtOrBefore(freezingArr);
  const snowRaw = pickAtOrBefore(snowArr);

  return {
    status: 'ONLINE',
    temp_c: typeof current.temperature_2m === 'number' ? current.temperature_2m : null,
    rain1h_mm: typeof current.precipitation === 'number' ? current.precipitation : null,
    rain24h_mm: rain24h,
    rain48h_mm: rain48h,
    peakRain_mm_hr: peakRain,
    forecastRainNext6h_mm: forecastRainNext6h,
    forecastPeakRainNext6h_mm_hr: forecastPeakNext6h,
    forecastRainNext24h_mm: forecastRainNext24h,
    forecastMaxFreezingLevelNext24h_m: forecastMaxFreezing24h,
    soilMoistPct: typeof soilRaw === 'number' ? Math.min(100, Math.round(soilRaw * 200)) : null,
    freezingLevelM: typeof freezingRaw === 'number' ? freezingRaw : null,
    surfacePressureHpa: typeof current.surface_pressure === 'number' ? current.surface_pressure : null,
    windSpeedMs: typeof current.wind_speed_10m === 'number' ? current.wind_speed_10m : null,
    snowDepthM: typeof snowRaw === 'number' ? snowRaw : null,
    retrievedAt: new Date().toISOString(),
  };
}

function emptyWeatherSnapshot(error: string): LiveWeatherSnapshot {
  return {
    status: 'UNAVAILABLE',
    temp_c: null,
    rain1h_mm: null,
    rain24h_mm: null,
    rain48h_mm: null,
    peakRain_mm_hr: null,
    forecastRainNext6h_mm: null,
    forecastPeakRainNext6h_mm_hr: null,
    forecastRainNext24h_mm: null,
    forecastMaxFreezingLevelNext24h_m: null,
    soilMoistPct: null,
    freezingLevelM: null,
    surfacePressureHpa: null,
    windSpeedMs: null,
    snowDepthM: null,
    retrievedAt: new Date().toISOString(),
    error,
  };
}

export async function fetchSingleOpenMeteo(lat: number, lon: number): Promise<LiveWeatherSnapshot> {
  const key = `om_single:${lat.toFixed(3)}:${lon.toFixed(3)}`;
  return cachedSingleFlight<LiveWeatherSnapshot>(key, 60_000, 15 * 60_000, async () => {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,precipitation,surface_pressure,wind_speed_10m` +
      `&hourly=precipitation,temperature_2m,freezing_level_height,soil_moisture_0_to_7cm,snow_depth` +
      `&wind_speed_unit=ms&forecast_days=2&past_days=2&timezone=Asia/Kolkata`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: 'no-store' });
      if (!res.ok) {
        return { ok: false, value: emptyWeatherSnapshot(`Open-Meteo HTTP ${res.status}`) };
      }
      const json = await res.json();
      return { ok: true, value: parseOpenMeteoBlock(json) };
    } catch (err: any) {
      return { ok: false, value: emptyWeatherSnapshot(err?.message || 'Open-Meteo unreachable') };
    }
  });
}

export async function fetchBatchOpenMeteo(
  coords: Array<{ id: string; lat: number; lon: number }>
): Promise<Record<string, LiveWeatherSnapshot>> {
  if (!coords.length) return {};
  const key = `om_batch:${coords.map((c) => `${c.id}@${c.lat.toFixed(2)},${c.lon.toFixed(2)}`).join('|')}`;
  return cachedSingleFlight<Record<string, LiveWeatherSnapshot>>(key, 60_000, 15 * 60_000, async () => {
    const lats = coords.map((c) => c.lat).join(',');
    const lons = coords.map((c) => c.lon).join(',');
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
      `&current=temperature_2m,precipitation,surface_pressure,wind_speed_10m` +
      `&hourly=precipitation,freezing_level_height,soil_moisture_0_to_7cm,snow_depth` +
      `&wind_speed_unit=ms&forecast_days=2&past_days=2&timezone=Asia/Kolkata`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: 'no-store' });
      if (!res.ok) {
        const fail: Record<string, LiveWeatherSnapshot> = {};
        coords.forEach((c) => (fail[c.id] = emptyWeatherSnapshot(`Open-Meteo HTTP ${res.status}`)));
        return { ok: false, value: fail };
      }
      const data = await res.json();
      const blocks = Array.isArray(data) ? data : [data];
      const out: Record<string, LiveWeatherSnapshot> = {};
      coords.forEach((c, idx) => {
        out[c.id] = blocks[idx] ? parseOpenMeteoBlock(blocks[idx]) : emptyWeatherSnapshot('Missing coordinate slice');
      });
      return { ok: true, value: out };
    } catch (err: any) {
      const fail: Record<string, LiveWeatherSnapshot> = {};
      coords.forEach((c) => (fail[c.id] = emptyWeatherSnapshot(err?.message || 'Open-Meteo batch unreachable')));
      return { ok: false, value: fail };
    }
  });
}

function parseGloFASBlock(d: any): LiveGloFASSnapshot {
  const times: string[] = Array.isArray(d?.daily?.time) ? d.daily.time : [];
  const discharges: Array<number | null> = Array.isArray(d?.daily?.river_discharge) ? d.daily.river_discharge : [];
  const series = times.map((date, idx) => ({
    date,
    dischargeCumecs: typeof discharges[idx] === 'number' ? discharges[idx] : null,
  }));
  const validVals = series
    .map((s) => s.dischargeCumecs)
    .filter((v): v is number => typeof v === 'number');
  return {
    status: 'ONLINE',
    currentDischargeCumecs: series[0]?.dischargeCumecs ?? null,
    peakForecastCumecs: validVals.length ? Math.max(...validVals) : null,
    dischargeDate: series[0]?.date ?? null,
    dailySeries: series,
    retrievedAt: new Date().toISOString(),
  };
}

function emptyGloFASSnapshot(error: string): LiveGloFASSnapshot {
  return {
    status: 'UNAVAILABLE',
    currentDischargeCumecs: null,
    peakForecastCumecs: null,
    dischargeDate: null,
    dailySeries: [],
    retrievedAt: new Date().toISOString(),
    error,
  };
}

export async function fetchSingleGloFAS(
  lat: number,
  lon: number,
  forecastDays = 3
): Promise<LiveGloFASSnapshot> {
  const key = `glofas_single:${lat.toFixed(3)}:${lon.toFixed(3)}:${forecastDays}`;
  return cachedSingleFlight<LiveGloFASSnapshot>(key, 5 * 60_000, 15 * 60_000, async () => {
    const url = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=${forecastDays}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: 'no-store' });
      if (!res.ok) {
        return { ok: false, value: emptyGloFASSnapshot(`GloFAS HTTP ${res.status}`) };
      }
      return { ok: true, value: parseGloFASBlock(await res.json()) };
    } catch (err: any) {
      return { ok: false, value: emptyGloFASSnapshot(err?.message || 'GloFAS unreachable') };
    }
  });
}

export async function fetchBatchGloFAS(
  coords: Array<{ id: string; lat: number; lon: number }>,
  forecastDays = 1
): Promise<Record<string, LiveGloFASSnapshot>> {
  if (!coords.length) return {};
  const key = `glofas_batch:${forecastDays}:${coords.map((c) => `${c.id}@${c.lat.toFixed(2)},${c.lon.toFixed(2)}`).join('|')}`;
  return cachedSingleFlight<Record<string, LiveGloFASSnapshot>>(key, 5 * 60_000, 15 * 60_000, async () => {
    const lats = coords.map((c) => c.lat).join(',');
    const lons = coords.map((c) => c.lon).join(',');
    const url = `https://flood-api.open-meteo.com/v1/flood?latitude=${lats}&longitude=${lons}&daily=river_discharge&forecast_days=${forecastDays}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: 'no-store' });
      if (!res.ok) {
        const fail: Record<string, LiveGloFASSnapshot> = {};
        coords.forEach((c) => (fail[c.id] = emptyGloFASSnapshot(`GloFAS HTTP ${res.status}`)));
        return { ok: false, value: fail };
      }
      const data = await res.json();
      const blocks = Array.isArray(data) ? data : [data];
      const out: Record<string, LiveGloFASSnapshot> = {};
      coords.forEach((c, idx) => {
        out[c.id] = blocks[idx] ? parseGloFASBlock(blocks[idx]) : emptyGloFASSnapshot('Missing coordinate slice');
      });
      return { ok: true, value: out };
    } catch (err: any) {
      const fail: Record<string, LiveGloFASSnapshot> = {};
      coords.forEach((c) => (fail[c.id] = emptyGloFASSnapshot(err?.message || 'GloFAS batch unreachable')));
      return { ok: false, value: fail };
    }
  });
}

export async function fetchElevation(lat: number, lon: number): Promise<number | null> {
  const key = `elev:${lat.toFixed(4)}:${lon.toFixed(4)}`;
  return cachedSingleFlight<number | null>(key, 24 * 3600_000, 7 * 24 * 3600_000, async () => {
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`,
        { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: 'no-store' }
      );
      if (!res.ok) return { ok: false, value: null };
      const d = await res.json();
      const elev = Array.isArray(d?.elevation) ? d.elevation[0] : d?.elevation;
      return typeof elev === 'number' ? { ok: true, value: elev } : { ok: false, value: null };
    } catch {
      return { ok: false, value: null };
    }
  });
}

export async function fetchNearestHimalayanEarthquakes(
  lat: number,
  lon: number,
  radiusKm = 450,
  minMag = 2.0,
  daysBack = 15
): Promise<LiveSeismicSnapshot> {
  const key = `usgs:${lat.toFixed(2)}:${lon.toFixed(2)}:${radiusKm}:${minMag}:${daysBack}`;
  return cachedSingleFlight<LiveSeismicSnapshot>(key, 3 * 60_000, 15 * 60_000, async () => {
    const start = new Date(Date.now() - daysBack * 86400_000).toISOString().split('T')[0];
    const url =
      `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${start}` +
      `&minmagnitude=${minMag}&minlatitude=27.5&maxlatitude=32.5&minlongitude=76.5&maxlongitude=82.5`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: 'no-store' });
      if (!res.ok) {
        return {
          ok: false,
          value: {
            status: 'UNAVAILABLE',
            count: 0,
            maxMagnitude: 0,
            nearestQuake: null,
            events: [],
            retrievedAt: new Date().toISOString(),
            error: `USGS HTTP ${res.status}`,
          },
        };
      }
      const data = await res.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      const events: QuakeSummary[] = [];

      for (const f of features) {
        const coords = f?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const qLon = Number(coords[0]);
        const qLat = Number(coords[1]);
        const dist = haversineKm(lat, lon, qLat, qLon);
        if (dist <= radiusKm) {
          events.push({
            eventId: String(f.id ?? ''),
            magnitude: Number(f?.properties?.mag ?? 0),
            place: String(f?.properties?.place ?? 'Central Himalayan Belt'),
            distanceKm: dist,
            depthKm: Math.round(Number(coords[2] ?? 10)),
            time: f?.properties?.time ? new Date(f.properties.time).toISOString() : new Date().toISOString(),
            latitude: qLat,
            longitude: qLon,
          });
        }
      }

      events.sort((a, b) => a.distanceKm - b.distanceKm);
      const maxMag = events.reduce((m, e) => Math.max(m, e.magnitude), 0);
      return {
        ok: true,
        value: {
          status: 'ONLINE',
          count: events.length,
          maxMagnitude: maxMag,
          nearestQuake: events[0] ?? null,
          events,
          retrievedAt: new Date().toISOString(),
        },
      };
    } catch (err: any) {
      return {
        ok: false,
        value: {
          status: 'UNAVAILABLE',
          count: 0,
          maxMagnitude: 0,
          nearestQuake: null,
          events: [],
          retrievedAt: new Date().toISOString(),
          error: err?.message || 'USGS feed unreachable',
        },
      };
    }
  });
}
