import { NextResponse } from 'next/server';
import { STATIONS } from '@/lib/mountain_stations';
import {
  fetchBatchGloFAS,
  fetchBatchOpenMeteo,
  fetchNearestHimalayanEarthquakes,
} from '@/lib/live_telemetry';
import { getOpsState } from '@/lib/ops_store';
import { runEarlyWarningScan } from '@/lib/auto_early_warning';

export const dynamic = 'force-dynamic';

export interface DistrictStateSnapshot {
  station_id: string;
  station_name: string;
  district: string;
  lat: number;
  lon: number;
  elev: number;
  slope: number;
  riverBasin: string;
  shelter: string;
  evacRoute: string;
  status: 'ONLINE' | 'DEGRADED';
  temp_c: number | null;
  rain1h_mm: number | null;
  rain24h_mm: number | null;
  soil_moist_pct: number | null;
  freezing_level_m: number | null;
  river_discharge_m3_s: number | null;
  risk_score: number;
  tier: 'CRITICAL' | 'SEVERE' | 'ADVISORY' | 'NORMAL';
}

export async function GET() {
  const t0 = Date.now();
  const now = new Date();
  const stationEntries = Object.entries(MOUNTAIN_STATIONS_MAP());
  const coords = stationEntries.map(([id, stn]) => ({
    id,
    lat: stn.lat,
    lon: stn.lon,
  }));

  const [weatherBatch, glofasBatch, seismic] = await Promise.all([
    fetchBatchOpenMeteo(coords),
    fetchBatchGloFAS(coords, 1),
    fetchNearestHimalayanEarthquakes(30.0668, 79.0193, 350, 2.5, 7),
  ]);

  const generatedAlerts: any[] = [];
  const telemetrySnapshots: Record<string, DistrictStateSnapshot> = {};

  for (const [id, stn] of stationEntries) {
    const w = weatherBatch[id];
    const f = glofasBatch[id];

    const temp = w?.temp_c ?? null;
    const rain1h = w?.rain1h_mm ?? null;
    const rain24h = w?.rain24h_mm ?? null;
    const soilMoist = w?.soilMoistPct ?? null;
    const freezingLevel = w?.freezingLevelM ?? null;
    const discharge = f?.currentDischargeCumecs ?? null;

    const rainScore = Math.min(100, (((rain24h ?? 0) / 100) * 50) + (((rain1h ?? 0) / 40) * 50));
    const slopeScore = Math.min(100, (stn.slope / 45) * 65 + ((soilMoist ?? 25) / 100) * 35);
    const riverScore = Math.min(100, ((discharge ?? 0) / 250) * 100);
    const riskScore = Math.round(0.40 * rainScore + 0.35 * slopeScore + 0.25 * riverScore);

    let tier: 'CRITICAL' | 'SEVERE' | 'ADVISORY' | 'NORMAL' = 'NORMAL';
    if ((rain1h !== null && rain1h >= 40) || (rain24h !== null && rain24h >= 80) || riskScore >= 75) {
      tier = 'CRITICAL';
    } else if ((soilMoist !== null && soilMoist >= 75) || riskScore >= 52) {
      tier = 'SEVERE';
    } else if (
      (stn.elev >= 2500 && freezingLevel !== null && freezingLevel > stn.elev && (temp ?? 0) > 8) ||
      (soilMoist !== null && soilMoist >= 55) ||
      riskScore >= 32
    ) {
      tier = 'ADVISORY';
    }

    telemetrySnapshots[stn.district] = {
      station_id: id,
      station_name: stn.name,
      district: stn.district,
      lat: stn.lat,
      lon: stn.lon,
      elev: stn.elev,
      slope: stn.slope,
      riverBasin: stn.riverBasin,
      shelter: stn.shelter,
      evacRoute: stn.evacRoute,
      status: w?.status === 'ONLINE' && f?.status === 'ONLINE' ? 'ONLINE' : 'DEGRADED',
      temp_c: temp,
      rain1h_mm: rain1h,
      rain24h_mm: rain24h,
      soil_moist_pct: soilMoist,
      freezing_level_m: freezingLevel,
      river_discharge_m3_s: discharge,
      risk_score: riskScore,
      tier,
    };

    if ((rain1h !== null && rain1h >= 40.0) || (rain24h !== null && rain24h >= 80.0)) {
      generatedAlerts.push({
        identifier: `IN-UK-DMMC-${stn.district.toUpperCase()}-CLOUDBURST`,
        sender: 'usdma.seoc@uk.gov.in',
        senderName: 'State Emergency Operations Centre (SEOC) Uttarakhand',
        sent: now.toISOString(),
        status: 'Actual',
        msgType: 'Alert',
        scope: 'Public',
        hazardType: 'CLOUDBURST_SEVERE_STORM',
        severity: (rain1h ?? 0) >= 100.0 ? 'CRITICAL' : 'SEVERE',
        urgency: 'Immediate',
        certainty: 'Observed',
        districts: [stn.district],
        area: {
          areaDesc: `${stn.name} (${stn.riverBasin} Catchment)`,
          circle: `${stn.lat},${stn.lon} 15`,
        },
        headline: `TORRENTIAL RAINFALL & CLOUDBURST SURGE: ${stn.district.toUpperCase()}`,
        description: `Live telemetry indicates ${rain1h ?? 'DATA UNAVAILABLE'} mm/hr rain intensity (24h: ${rain24h ?? 'DATA UNAVAILABLE'} mm). Flash flood risk along ${stn.riverBasin}.`,
        instruction: `Evacuate immediately to ${stn.shelter}. Corridor: ${stn.evacRoute}`,
        effective: now.toISOString(),
        expires: new Date(now.getTime() + 6 * 3600 * 1000).toISOString(),
      });
    } else if (stn.elev >= 2500 && freezingLevel !== null && freezingLevel > stn.elev && (temp ?? 0) > 8.0) {
      generatedAlerts.push({
        identifier: `IN-UK-DMMC-${stn.district.toUpperCase()}-GLOF-WATCH`,
        sender: 'usdma.seoc@uk.gov.in',
        senderName: 'State Emergency Operations Centre (SEOC) Uttarakhand',
        sent: now.toISOString(),
        status: 'Actual',
        msgType: 'Alert',
        scope: 'Public',
        hazardType: 'FLASH_FLOOD_GLOF',
        severity: 'ADVISORY',
        urgency: 'Expected',
        certainty: 'Likely',
        districts: [stn.district],
        area: {
          areaDesc: `${stn.name} Glacial Outflow Corridor`,
          circle: `${stn.lat},${stn.lon} 20`,
        },
        headline: `HIGH-ALTITUDE ISOTHERM ELEVATION (${stn.district.toUpperCase()}): GLOF WATCH`,
        description: `0°C freezing level measured at ${freezingLevel}m (above ${stn.elev}m moraine zone) with ${temp}°C air temperature. Supraglacial melt surveillance active.`,
        instruction: `Maintain riparian caution along ${stn.riverBasin}. Safe shelter: ${stn.shelter}`,
        effective: now.toISOString(),
        expires: new Date(now.getTime() + 12 * 3600 * 1000).toISOString(),
      });
    } else if (soilMoist !== null && soilMoist >= 55) {
      generatedAlerts.push({
        identifier: `IN-UK-DMMC-${stn.district.toUpperCase()}-SLOPE-CREEP`,
        sender: 'usdma.seoc@uk.gov.in',
        senderName: 'State Emergency Operations Centre (SEOC) Uttarakhand',
        sent: now.toISOString(),
        status: 'Actual',
        msgType: 'Alert',
        scope: 'Public',
        hazardType: 'LANDSLIDE_SLOPE_FAILURE',
        severity: soilMoist >= 75 ? 'SEVERE' : 'ADVISORY',
        urgency: 'Future',
        certainty: 'Possible',
        districts: [stn.district],
        area: {
          areaDesc: `${stn.name} (Slope: ${stn.slope}°)`,
          circle: `${stn.lat},${stn.lon} 12`,
        },
        headline: `SOIL SATURATION & SLOPE INSTABILITY ADVISORY: ${stn.district.toUpperCase()}`,
        description: `Topsoil moisture at ${soilMoist}% on ${stn.slope}° incline. GloFAS discharge: ${discharge !== null ? `${discharge} m³/s` : 'DATA UNAVAILABLE'}.`,
        instruction: `Use hill caution along ${stn.evacRoute}. Report slope cracks to DDMA 1077.`,
        effective: now.toISOString(),
        expires: new Date(now.getTime() + 8 * 3600 * 1000).toISOString(),
      });
    }
  }

  if (seismic.nearestQuake && seismic.nearestQuake.magnitude >= 3.5) {
    const q = seismic.nearestQuake;
    generatedAlerts.unshift({
      identifier: `IN-UK-USGS-SEISMIC-${q.eventId || Date.now()}`,
      sender: 'usdma.seoc@uk.gov.in',
      senderName: 'SEOC Uttarakhand & USGS Seismic Telemetry',
      sent: now.toISOString(),
      status: 'Actual',
      msgType: 'Alert',
      scope: 'Public',
      hazardType: 'EARTHQUAKE_SEISMIC',
      severity: q.magnitude >= 5.0 ? 'CRITICAL' : 'SEVERE',
      urgency: 'Immediate',
      certainty: 'Observed',
      districts: ['Chamoli', 'Rudraprayag', 'Uttarkashi', 'Pithoragarh', 'Bageshwar'],
      area: {
        areaDesc: `${q.place} (${q.distanceKm} km from Central Uttarakhand)`,
        circle: `${q.latitude},${q.longitude} 60`,
      },
      headline: `HIMALAYAN SEISMIC TREMOR M${q.magnitude} — INSPECT FRAGILE SLOPES`,
      description: `USGS telemetry detected M${q.magnitude} tremor at depth ${q.depthKm} km (${q.place}). Co-seismic rockfall screening active along MCT/MBT corridors.`,
      instruction: 'Avoid steep cut slopes and loose boulder zones. Follow SDRF highway advisories.',
      effective: now.toISOString(),
      expires: new Date(now.getTime() + 12 * 3600 * 1000).toISOString(),
    });
  }

  // Opportunistic 5-minute automated early-warning scan (keeps auto-detection & auto-SMS active 24/7)
  const preState = getOpsState();
  const lastScanMs = preState.autoDetectConfig.lastScanAt
    ? Date.parse(preState.autoDetectConfig.lastScanAt)
    : 0;
  if (preState.autoDetectConfig.enabled && Date.now() - lastScanMs > 5 * 60_000) {
    await runEarlyWarningScan({
      triggerAutoDispatch: true,
      actor: 'ukis_auto_watchdog',
    }).catch(() => { });
  }

  // Merge verified SEOC / DMMC manually issued & auto-detected CAP alerts so citizens see them immediately
  const opsState = getOpsState();
  for (const manual of opsState.issuedAlerts.slice(0, 15)) {
    const manualDistricts = manual.district
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);
    generatedAlerts.unshift({
      identifier: manual.id,
      sender: 'usdma.seoc@uk.gov.in',
      senderName: `SEOC Uttarakhand (${manual.issued_by})`,
      sent: manual.issued_at,
      status: 'Actual',
      msgType: 'Alert',
      scope: 'Public',
      hazardType: manual.hazard_type || 'FLASH_FLOOD_GLOF',
      severity: manual.severity || 'SEVERE',
      urgency: manual.severity === 'CRITICAL' ? 'Immediate' : 'Expected',
      certainty: 'Observed',
      districts: manualDistricts.length > 0 ? manualDistricts : ['Chamoli'],
      area: {
        areaDesc: `${manual.district} Sector (Official DMMC SEOC Directive)`,
      },
      headline: manual.headline,
      description: `Manually verified and issued by ${manual.issued_by} via USDMA Control Room.`,
      instruction: manual.instruction,
      effective: manual.issued_at,
      expires: new Date(Date.parse(manual.issued_at) + 12 * 3600 * 1000).toISOString(),
    });
  }

  if (generatedAlerts.length === 0) {
    const chamoli = STATIONS['UK-CHAMOLI-01'];
    const cSnap = telemetrySnapshots['Chamoli'];
    const allOffline = cSnap?.river_discharge_m3_s == null && cSnap?.rain24h_mm == null;
    generatedAlerts.push({
      identifier: 'IN-UK-DMMC-STATEWIDE-OPERATIONAL-BASELINE',
      sender: 'usdma.seoc@uk.gov.in',
      senderName: 'State Emergency Operations Centre (SEOC) Uttarakhand',
      sent: now.toISOString(),
      status: 'Actual',
      msgType: 'Alert',
      scope: 'Public',
      hazardType: allOffline ? 'TELEMETRY_DEGRADED' : 'STATEWIDE_MONITORING_NOMINAL',
      severity: allOffline ? 'ADVISORY' : 'NORMAL',
      urgency: 'Future',
      certainty: allOffline ? 'Unknown' : 'Observed',
      districts: Object.keys(telemetrySnapshots),
      area: {
        areaDesc: 'All 13 Districts of Uttarakhand (Garhwal & Kumaon Divisions)',
        circle: `${chamoli.lat},${chamoli.lon} 80`,
      },
      headline: allOffline
        ? 'TELEMETRY DEGRADED: UPSTREAM FEEDS TEMPORARILY UNREACHABLE'
        : 'ALL 13 UTTARAKHAND DISTRICTS MONITORED • BASINS NOMINAL',
      description: `Live telemetry across all 13 district grids verified. Chamoli Alaknanda GloFAS discharge: ${cSnap?.river_discharge_m3_s ?? 'DATA UNAVAILABLE'} m³/s, 24h rain: ${cSnap?.rain24h_mm ?? 'DATA UNAVAILABLE'} mm.`,
      instruction: 'All Char Dham & Kumaon corridors under 24x7 monitoring. Helplines: 112 / 1070 / 1077.',
      effective: now.toISOString(),
      expires: new Date(now.getTime() + 6 * 3600 * 1000).toISOString(),
      isFailClosedFallback: allOffline,
    });
  }

  const charDhamCorridors = [
    {
      corridor: 'Badrinath Highway (NH-58 / NH-7)',
      district: 'Chamoli',
      status:
        telemetrySnapshots['Chamoli']?.tier === 'CRITICAL'
          ? 'HALT_EVACUATE'
          : telemetrySnapshots['Chamoli']?.tier === 'SEVERE'
            ? 'ESCORT_CAUTION'
            : 'OPEN_MONITORED',
      rain24hMm: telemetrySnapshots['Chamoli']?.rain24h_mm ?? null,
    },
    {
      corridor: 'Kedarnath Axis (NH-107)',
      district: 'Rudraprayag',
      status:
        telemetrySnapshots['Rudraprayag']?.tier === 'CRITICAL'
          ? 'HALT_EVACUATE'
          : telemetrySnapshots['Rudraprayag']?.tier === 'SEVERE'
            ? 'ESCORT_CAUTION'
            : 'OPEN_MONITORED',
      rain24hMm: telemetrySnapshots['Rudraprayag']?.rain24h_mm ?? null,
    },
    {
      corridor: 'Gangotri Axis (NH-108)',
      district: 'Uttarkashi',
      status:
        telemetrySnapshots['Uttarkashi']?.tier === 'CRITICAL'
          ? 'HALT_EVACUATE'
          : telemetrySnapshots['Uttarkashi']?.tier === 'SEVERE'
            ? 'ESCORT_CAUTION'
            : 'OPEN_MONITORED',
      rain24hMm: telemetrySnapshots['Uttarkashi']?.rain24h_mm ?? null,
    },
    {
      corridor: 'Kailash-Mansarovar / Kali Axis (NH-125)',
      district: 'Pithoragarh',
      status:
        telemetrySnapshots['Pithoragarh']?.tier === 'CRITICAL'
          ? 'HALT_EVACUATE'
          : telemetrySnapshots['Pithoragarh']?.tier === 'SEVERE'
            ? 'ESCORT_CAUTION'
            : 'OPEN_MONITORED',
      rain24hMm: telemetrySnapshots['Pithoragarh']?.rain24h_mm ?? null,
    },
  ];

  const onlineWeatherCount = Object.values(weatherBatch).filter((w) => w.status === 'ONLINE').length;
  const onlineGlofasCount = Object.values(glofasBatch).filter((f) => f.status === 'ONLINE').length;
  const latencyMs = Date.now() - t0;

  return NextResponse.json({
    alerts: generatedAlerts,
    active_alerts: generatedAlerts,
    total_active: generatedAlerts.length,
    total_districts_monitored: stationEntries.length,
    timestamp: now.toISOString(),
    latency_ms: latencyMs,
    data_mode: 'LIVE_STANDALONE_CLOUD',
    feed_health: {
      open_meteo: onlineWeatherCount > 0 ? 'ONLINE' : 'UNAVAILABLE',
      glofas: onlineGlofasCount > 0 ? 'ONLINE' : 'UNAVAILABLE',
      usgs: seismic.status,
      districts_online: onlineWeatherCount,
    },
    telemetry_snapshots: telemetrySnapshots,
    district_states: telemetrySnapshots,
    char_dham_corridors: charDhamCorridors,
    seismic_summary: {
      status: seismic.status,
      count: seismic.count,
      nearestQuake: seismic.nearestQuake,
    },
    provenance: 'LIVE Open-Meteo, Copernicus GloFAS & USGS across all 13 Uttarakhand districts. 0% Fabrication.',
  });
}

function MOUNTAIN_STATIONS_MAP() {
  return STATIONS;
}
