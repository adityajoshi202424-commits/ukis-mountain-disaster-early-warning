import { NextResponse } from 'next/server';
import { STATIONS } from '@/lib/mountain_stations';
import {
  fetchBatchGloFAS,
  fetchBatchOpenMeteo,
  fetchNearestHimalayanEarthquakes,
} from '@/lib/live_telemetry';

export const dynamic = 'force-dynamic';

export async function GET() {
  const t0 = Date.now();
  const coords = Object.entries(STATIONS).map(([id, stn]) => ({
    id,
    lat: stn.lat,
    lon: stn.lon,
  }));

  const [weatherBatch, glofasBatch, seismic] = await Promise.all([
    fetchBatchOpenMeteo(coords),
    fetchBatchGloFAS(coords, 1),
    fetchNearestHimalayanEarthquakes(30.0668, 79.0193, 350, 2.5, 7),
  ]);

  const elapsedMs = Date.now() - t0;
  const nowIso = new Date().toISOString();
  const weatherOnline = Object.values(weatherBatch).filter((w) => w.status === 'ONLINE').length;
  const glofasOnline = Object.values(glofasBatch).filter((f) => f.status === 'ONLINE').length;
  const smsConfigured = Boolean(
    process.env.FAST2SMS_API_KEY ||
      (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER)
  );
  const imdConfigured = Boolean(process.env.IMD_API_KEY);
  const cwcConfigured = Boolean(process.env.CWC_API_KEY);

  const adapters = [
    {
      id: 'ADAPTER-OPEN-METEO-WEATHER',
      adapter_id: 'ADAPTER-OPEN-METEO-WEATHER',
      name: 'Open-Meteo Himalayan Weather & DEM Feed',
      display_name: 'Open-Meteo Himalayan Weather & DEM Feed',
      agency: 'Open-Meteo / ECMWF IFS',
      category: 'METEOROLOGY',
      coverage: `${weatherOnline}/${coords.length} Uttarakhand Districts Live`,
      status: weatherOnline === coords.length ? 'HEALTHY' : weatherOnline > 0 ? 'DEGRADED' : 'OFFLINE',
      is_configured: true,
      latency_ms: elapsedMs,
      last_sync: nowIso,
      last_success: weatherOnline > 0 ? nowIso : null,
      staleness_threshold_sec: 300,
    },
    {
      id: 'ADAPTER-GLOFAS-COPERNICUS',
      adapter_id: 'ADAPTER-GLOFAS-COPERNICUS',
      name: 'Copernicus GloFAS v4 Alpine Runoff & Discharge',
      display_name: 'Copernicus GloFAS v4 Alpine Runoff & Discharge',
      agency: 'ECMWF Copernicus Emergency Management',
      category: 'HYDROLOGY',
      coverage: `${glofasOnline}/${coords.length} River Catchments Live`,
      status: glofasOnline === coords.length ? 'HEALTHY' : glofasOnline > 0 ? 'DEGRADED' : 'OFFLINE',
      is_configured: true,
      latency_ms: elapsedMs,
      last_sync: nowIso,
      last_success: glofasOnline > 0 ? nowIso : null,
      staleness_threshold_sec: 3600,
    },
    {
      id: 'ADAPTER-USGS-SEISMIC',
      adapter_id: 'ADAPTER-USGS-SEISMIC',
      name: 'USGS Himalayan Seismicity & Earthquake Feed',
      display_name: 'USGS Himalayan Seismicity & Earthquake Feed',
      agency: 'USGS National Earthquake Information Center',
      category: 'SEISMIC',
      coverage: `M>=2.5 within 350km (${seismic.count} events in 7d)`,
      status: seismic.status === 'ONLINE' ? 'HEALTHY' : 'OFFLINE',
      is_configured: true,
      latency_ms: elapsedMs,
      last_sync: nowIso,
      last_success: seismic.status === 'ONLINE' ? nowIso : null,
      staleness_threshold_sec: 600,
    },
    {
      id: 'ADAPTER-CARRIER-SMS-GATEWAY',
      adapter_id: 'ADAPTER-CARRIER-SMS-GATEWAY',
      name: 'Carrier SMS Gateway (Fast2SMS / Twilio)',
      display_name: 'Carrier SMS Gateway (Fast2SMS / Twilio)',
      agency: 'Telecom Carrier DLT Gateway',
      category: 'DISPATCH',
      coverage: smsConfigured ? 'Live Carrier Credentials Active' : 'Standby (Native sms: URI Fallback)',
      status: smsConfigured ? 'HEALTHY' : 'UNCONFIGURED',
      is_configured: smsConfigured,
      latency_ms: 0,
      last_sync: smsConfigured ? nowIso : null,
      last_success: smsConfigured ? nowIso : null,
      staleness_threshold_sec: 300,
    },
    {
      id: 'ADAPTER-IMD-CWC-GOV',
      adapter_id: 'ADAPTER-IMD-CWC-GOV',
      name: 'IMD / CWC Direct Government Telemetry Keys',
      display_name: 'IMD / CWC Direct Government Telemetry Keys',
      agency: 'IMD & Central Water Commission',
      category: 'GOV_SENSOR',
      coverage: imdConfigured || cwcConfigured ? 'Configured' : 'Awaiting MoU / API Credentials',
      status: imdConfigured || cwcConfigured ? 'HEALTHY' : 'UNCONFIGURED',
      is_configured: imdConfigured || cwcConfigured,
      latency_ms: 0,
      last_sync: null,
      last_success: null,
      staleness_threshold_sec: 300,
    },
  ];

  const healthyCount = adapters.filter((a) => a.status === 'HEALTHY').length;

  return NextResponse.json({
    status: weatherOnline > 0 && glofasOnline > 0 ? 'HEALTHY' : 'DEGRADED',
    system: 'DMMC Himalayan Telemetry Gateway',
    timestamp: nowIso,
    healthy_count: healthyCount,
    total_adapters: adapters.length,
    adapters,
  });
}
