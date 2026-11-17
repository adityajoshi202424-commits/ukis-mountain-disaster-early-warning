import { NextResponse } from 'next/server';
import { MOUNTAIN_STATIONS } from '@/lib/mountain_stations';
import { fetchBatchOpenMeteo } from '@/lib/live_telemetry';

export const dynamic = 'force-dynamic';

const CRITICAL_CORRIDORS = ['NH-58', 'Upper Bypass', 'Kedarnath', 'Dharchula', 'Matli', 'Tehri'];

export async function GET() {
  const entries = Object.entries(MOUNTAIN_STATIONS);
  const weatherBatch = await fetchBatchOpenMeteo(
    entries.map(([id, s]) => ({ id, lat: s.lat, lon: s.lon }))
  );

  const zones = entries.map(([id, stn]) => {
    const w = weatherBatch[id];
    const rain24h = w?.rain24h_mm ?? 0;
    const rain1h = w?.rain1h_mm ?? 0;
    const soilPct = w?.soilMoistPct ?? 25;
    const online = w?.status === 'ONLINE';

    const hazardScore = Math.min(
      100,
      Math.round((Math.min(1, rain24h / 110) * 35 + Math.min(1, rain1h / 45) * 25 + Math.min(1, stn.slope / 45) * 25 + Math.min(1, soilPct / 100) * 15) * 10) / 10
    );

    // Physical CWC gauge blind spot score when running on remote-sensing proxy
    const obsGapScore = Math.min(
      100,
      Math.round((55 + (online ? 0 : 15) + (stn.elev >= 2000 ? 20 : 5)) * 10) / 10
    );

    const isCorridor = CRITICAL_CORRIDORS.some((tag) => stn.evacRoute.includes(tag) || stn.name.includes(tag));
    const exposureScore = Math.min(
      100,
      Math.round(((isCorridor ? 45 : 25) + (stn.elev >= 1800 ? 30 : 15)) * 10) / 10
    );

    const priorityScore = Math.round((0.45 * hazardScore + 0.30 * obsGapScore + 0.25 * exposureScore) * 10) / 10;
    const priorityTier =
      priorityScore >= 65
        ? 'P1_IMMEDIATE_FIELD_DEPLOY'
        : priorityScore >= 48
        ? 'P2_HIGH_SURVEILLANCE'
        : 'P3_BASELINE_MONITORING';

    const recommendation =
      stn.elev >= 2000
        ? `Deploy portable AWLR gauge + InSAR corner reflector along ${stn.evacRoute}`
        : rain24h >= 50
        ? `Pre-position SDRF quick-response platoon along ${stn.riverBasin}`
        : `Maintain 15-min satellite polling and verify automatic rain gauge health in ${stn.district}`;

    return {
      station_id: id,
      station_name: stn.name,
      district: stn.district,
      river_basin: stn.riverBasin,
      char_dham_route: stn.evacRoute,
      elevation_m: stn.elev,
      slope_angle_deg: stn.slope,
      priority_score: priorityScore,
      priority_tier: priorityTier,
      hazard_pressure_score: hazardScore,
      observational_gap_score: obsGapScore,
      corridor_exposure_score: exposureScore,
      physical_gauge_online: false,
      weather_feed_status: w?.status ?? 'UNAVAILABLE',
      recommended_field_action: recommendation,
    };
  });

  zones.sort((a, b) => b.priority_score - a.priority_score);

  return NextResponse.json({
    status: 'SUCCESS',
    generated_at: new Date().toISOString(),
    total_zones: zones.length,
    p1_count: zones.filter((z) => z.priority_tier === 'P1_IMMEDIATE_FIELD_DEPLOY').length,
    methodology: 'Weighted Priority = 0.45 * Hazard Pressure + 0.30 * Observational Gap + 0.25 * Char Dham Exposure',
    zones,
  });
}
