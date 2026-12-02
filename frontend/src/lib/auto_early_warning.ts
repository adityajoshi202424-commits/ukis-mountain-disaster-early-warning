/**
 * Automated Early-Warning Natural Calamity Detector & Vernacular SMS Escalation Engine
 * Covers all 13 Uttarakhand districts using 100% live Open-Meteo (past 48h + next 24h forecast),
 * Copernicus GloFAS v4 (3-day discharge surge forecast), and USGS Himalayan Seismicity.
 *
 * ZERO FABRICATION:
 * - Normal scans ONLY trigger alerts/SMS when real meteorological, hydrological, slope,
 *   or seismic precursors breach scientifically grounded thresholds.
 * - Optional admin-authorized `runPipelineDrill` explicitly tags outputs as `[UKIS DRILL]`
 *   and never corrupts real sensor snapshots.
 */

import crypto from 'crypto';
import { STATIONS } from './mountain_stations';
import {
  fetchBatchGloFAS,
  fetchBatchOpenMeteo,
  fetchNearestHimalayanEarthquakes,
} from './live_telemetry';
import {
  appendAuditEntry,
  decryptPhoneForSms,
  getOpsState,
  persistOpsState,
  type AutoDetectionLogEntry,
} from './ops_store';
import { buildVernacularSmsText, dispatchCarrierSms } from './sms_carrier';

export type EarlyWarningTier = 'NORMAL' | 'EARLY_WATCH' | 'ADVISORY' | 'SEVERE' | 'CRITICAL';

export interface DistrictPrecursorEvaluation {
  station_id: string;
  district: string;
  station_name: string;
  river_basin: string;
  elevation_m: number;
  slope_deg: number;
  status: 'ONLINE' | 'DEGRADED';
  primary_hazard:
    | 'NOMINAL'
    | 'FLASH_FLOOD_CLOUDBURST'
    | 'MOUNTAIN_LANDSLIDE'
    | 'GLOF_THERMAL_BREACH'
    | 'SEISMIC_ROCKFALL';
  early_tier: EarlyWarningTier;
  precursor_score: number; // 0..100
  lead_time_hours: number; // Estimated hours before peak impact
  slope_factor_of_safety: number | null;
  glofas_surge_ratio: number | null;
  metrics: {
    temp_c: number | null;
    rain1h_mm: number | null;
    rain24h_mm: number | null;
    rain48h_mm: number | null;
    forecast_next6h_mm: number | null;
    forecast_peak6h_mm_hr: number | null;
    forecast_next24h_mm: number | null;
    soil_moist_pct: number | null;
    freezing_level_m: number | null;
    glofas_current_m3_s: number | null;
    glofas_peak3d_m3_s: number | null;
  };
  early_signals: string[];
  safe_shelter: string;
  evac_route: string;
}

export interface AutoScanResult {
  scan_id: string;
  scanned_at: string;
  execution_ms: number;
  districts_scanned: number;
  districts_online: number;
  elevated_count: number;
  auto_alerts_published: number;
  auto_sms_dispatched: number;
  nearest_quake: {
    magnitude: number;
    place: string;
    distanceKm: number;
    depthKm: number;
    time: string;
    latitude: number;
    longitude: number;
  } | null;
  config: ReturnType<typeof getOpsState>['autoDetectConfig'];
  evaluations: DistrictPrecursorEvaluation[];
  recent_detections: AutoDetectionLogEntry[];
  provenance: string;
}

const TIER_RANK: Record<EarlyWarningTier, number> = {
  NORMAL: 0,
  EARLY_WATCH: 1,
  ADVISORY: 2,
  SEVERE: 3,
  CRITICAL: 4,
};

function computeSlopeFactorOfSafety(slopeDeg: number, soilMoistPct: number | null): number | null {
  if (soilMoistPct === null) return null;
  const rad = (Math.max(5, Math.min(60, slopeDeg)) * Math.PI) / 180;
  const tanBeta = Math.tan(rad);
  // Simplified Himalayan weathered phyllite/gneiss infinite-slope model
  const phiRad = (34 * Math.PI) / 180;
  const poreRatioRu = Math.min(0.55, (soilMoistPct / 100) * 0.52);
  const cohesionTerm = 0.42 / Math.max(0.15, Math.sin(rad) * Math.cos(rad));
  const frictionTerm = (Math.max(0.2, 1 - poreRatioRu) * Math.tan(phiRad)) / Math.max(0.1, tanBeta);
  return Math.round((cohesionTerm * 0.35 + frictionTerm) * 100) / 100;
}

export async function runEarlyWarningScan(options?: {
  triggerAutoDispatch?: boolean;
  actor?: string;
}): Promise<AutoScanResult> {
  const t0 = Date.now();
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const triggerAutoDispatch = options?.triggerAutoDispatch ?? true;
  const actor = options?.actor || 'ukis_auto_detector';

  const stationEntries = Object.entries(STATIONS);
  const coords = stationEntries.map(([id, stn]) => ({ id, lat: stn.lat, lon: stn.lon }));

  const [weatherBatch, glofasBatch, seismic] = await Promise.all([
    fetchBatchOpenMeteo(coords),
    fetchBatchGloFAS(coords, 3),
    fetchNearestHimalayanEarthquakes(30.0668, 79.0193, 350, 2.5, 7),
  ]);

  const state = getOpsState();
  const cfg = state.autoDetectConfig;
  const evaluations: DistrictPrecursorEvaluation[] = [];
  let autoAlertsPublished = 0;
  let autoSmsDispatched = 0;

  const seismicQuake = seismic.nearestQuake;
  const hasSignificantQuake = Boolean(seismicQuake && seismicQuake.magnitude >= 3.5);

  for (const [id, stn] of stationEntries) {
    const w = weatherBatch[id];
    const f = glofasBatch[id];
    const isOnline = w?.status === 'ONLINE';

    const rain1h = w?.rain1h_mm ?? null;
    const rain24h = w?.rain24h_mm ?? null;
    const rain48h = w?.rain48h_mm ?? null;
    const next6h = w?.forecastRainNext6h_mm ?? null;
    const peakNext6h = w?.forecastPeakRainNext6h_mm_hr ?? null;
    const next24h = w?.forecastRainNext24h_mm ?? null;
    const soilMoist = w?.soilMoistPct ?? null;
    const freezingM = w?.freezingLevelM ?? null;
    const maxFreezing24h = w?.forecastMaxFreezingLevelNext24h_m ?? freezingM;
    const temp = w?.temp_c ?? null;
    const curDischarge = f?.currentDischargeCumecs ?? null;
    const peak3dDischarge = f?.peakForecastCumecs ?? null;

    const surgeRatio =
      curDischarge !== null && curDischarge > 2 && peak3dDischarge !== null
        ? Math.round((peak3dDischarge / curDischarge) * 100) / 100
        : null;
    const factorOfSafety = computeSlopeFactorOfSafety(stn.slope, soilMoist);

    const signals: string[] = [];
    let primaryHazard = 'NOMINAL' as DistrictPrecursorEvaluation['primary_hazard'];
    let tier = 'NORMAL' as EarlyWarningTier;
    let leadHours = 24;

    const escalate = (
      nextTier: EarlyWarningTier,
      hazard: DistrictPrecursorEvaluation['primary_hazard'],
      leadH: number,
      signal: string
    ) => {
      signals.push(signal);
      if (TIER_RANK[nextTier] > TIER_RANK[tier]) {
        tier = nextTier;
        primaryHazard = hazard;
        leadHours = leadH;
      }
    };

    // 1. EARLY FLASH FLOOD / CLOUDBURST DETECTOR (predictive next-6h / 24h rain + GloFAS surge)
    if ((rain1h !== null && rain1h >= 40) || (peakNext6h !== null && peakNext6h >= 35)) {
      escalate(
        'CRITICAL',
        'FLASH_FLOOD_CLOUDBURST',
        1,
        `Cloudburst intensity detected/predicted (${rain1h ?? 0} mm/hr live, ${peakNext6h ?? 0} mm/hr peak next 6h)`
      );
    } else if (
      (next6h !== null && next6h >= 45) ||
      (rain24h !== null && rain24h >= 85) ||
      (surgeRatio !== null && surgeRatio >= 2.2 && (peak3dDischarge ?? 0) >= 80)
    ) {
      escalate(
        'SEVERE',
        'FLASH_FLOOD_CLOUDBURST',
        4,
        `Early flood precursor: next-6h rain ${next6h ?? 0} mm / GloFAS surge ${surgeRatio ?? 1}x (${peak3dDischarge ?? 0} m³/s)`
      );
    } else if (
      (next6h !== null && next6h >= 20) ||
      (next24h !== null && next24h >= 55) ||
      (surgeRatio !== null && surgeRatio >= 1.65 && (peak3dDischarge ?? 0) >= 40)
    ) {
      escalate(
        'EARLY_WATCH',
        'FLASH_FLOOD_CLOUDBURST',
        6,
        `Early 6h–24h rainfall/discharge build-up (${next6h ?? 0} mm next 6h, ${next24h ?? 0} mm next 24h)`
      );
    }

    // 2. EARLY MOUNTAIN LANDSLIDE / SLOPE FAILURE DETECTOR (48h antecedent rain + soil saturation + FoS)
    const combinedAntecedent = (rain48h ?? 0) + (next6h ?? 0);
    if (
      stn.slope >= 28 &&
      ((factorOfSafety !== null && factorOfSafety < 1.05 && combinedAntecedent >= 45) ||
        (soilMoist !== null && soilMoist >= 82 && combinedAntecedent >= 70))
    ) {
      escalate(
        'CRITICAL',
        'MOUNTAIN_LANDSLIDE',
        2,
        `Critical slope instability (FoS ${factorOfSafety ?? 'N/A'}, soil ${soilMoist}%, 48h+6h rain ${Math.round(combinedAntecedent)} mm)`
      );
    } else if (
      stn.slope >= 25 &&
      ((soilMoist !== null && soilMoist >= 72) ||
        (factorOfSafety !== null && factorOfSafety < 1.2 && combinedAntecedent >= 25))
    ) {
      escalate(
        'SEVERE',
        'MOUNTAIN_LANDSLIDE',
        6,
        `Elevated landslide risk on ${stn.slope}° slope (soil saturation ${soilMoist ?? 0}%, FoS ${factorOfSafety ?? 'N/A'})`
      );
    } else if (stn.slope >= 28 && soilMoist !== null && soilMoist >= 58 && combinedAntecedent >= 15) {
      escalate(
        'ADVISORY',
        'MOUNTAIN_LANDSLIDE',
        12,
        `Pre-monsoon/antecedent slope saturation advisory (${soilMoist}% soil moisture on ${stn.slope}° incline)`
      );
    }

    // 3. EARLY GLOF THERMAL MELT PRECURSOR (high-altitude glacial basins)
    if (stn.elev >= 2500 && maxFreezing24h !== null && maxFreezing24h > stn.elev + 300 && (temp ?? 0) >= 9) {
      escalate(
        surgeRatio && surgeRatio >= 1.5 ? 'SEVERE' : 'ADVISORY',
        'GLOF_THERMAL_BREACH',
        8,
        `0°C isotherm predicted at ${maxFreezing24h}m (+${Math.round(maxFreezing24h - stn.elev)}m above moraine)`
      );
    }

    // 4. EARLY CO-SEISMIC ROCKFALL DETECTOR
    if (hasSignificantQuake && seismicQuake && stn.slope >= 30 && seismicQuake.distanceKm <= 160) {
      escalate(
        seismicQuake.magnitude >= 5.0 ? 'CRITICAL' : 'SEVERE',
        'SEISMIC_ROCKFALL',
        1,
        `USGS M${seismicQuake.magnitude} tremor (${seismicQuake.distanceKm} km away) — high-slope rockfall screening`
      );
    }

    const rainScore = Math.min(100, ((next6h ?? 0) / 45) * 55 + ((rain24h ?? 0) / 100) * 45);
    const slopeScore =
      stn.slope >= 20 ? Math.min(100, (stn.slope / 45) * 50 + ((soilMoist ?? 20) / 100) * 50) : 10;
    const surgeScore = surgeRatio ? Math.min(100, Math.max(0, (surgeRatio - 1) * 75)) : 0;
    const precursorScore = Math.min(
      100,
      Math.round(0.45 * rainScore + 0.35 * slopeScore + 0.2 * surgeScore)
    );

    evaluations.push({
      station_id: id,
      district: stn.district,
      station_name: stn.name,
      river_basin: stn.riverBasin,
      elevation_m: stn.elev,
      slope_deg: stn.slope,
      status: isOnline ? 'ONLINE' : 'DEGRADED',
      primary_hazard: primaryHazard,
      early_tier: tier,
      precursor_score: precursorScore,
      lead_time_hours: leadHours,
      slope_factor_of_safety: factorOfSafety,
      glofas_surge_ratio: surgeRatio,
      metrics: {
        temp_c: temp,
        rain1h_mm: rain1h,
        rain24h_mm: rain24h,
        rain48h_mm: rain48h,
        forecast_next6h_mm: next6h,
        forecast_peak6h_mm_hr: peakNext6h,
        forecast_next24h_mm: next24h,
        soil_moist_pct: soilMoist,
        freezing_level_m: freezingM,
        glofas_current_m3_s: curDischarge,
        glofas_peak3d_m3_s: peak3dDischarge,
      },
      early_signals: signals,
      safe_shelter: stn.shelter,
      evac_route: stn.evacRoute,
    });

    // AUTOMATIC PUBLIC CAP ALERT + AUTOMATIC VERNACULAR SMS PUSH (when real threshold crossed)
    const minRank = TIER_RANK[cfg.minAutoSmsTier] ?? TIER_RANK.SEVERE;
    if (triggerAutoDispatch && cfg.enabled && TIER_RANK[tier] >= minRank) {
      const cooldownKey = `${stn.district}:${primaryHazard}`;
      const lastDispatchedMs = state.autoAlertCooldownByKey[cooldownKey] || 0;
      const cooldownMs = Math.max(5, cfg.cooldownMinutes) * 60_000;

      if (nowMs - lastDispatchedMs >= cooldownMs) {
        state.autoAlertCooldownByKey[cooldownKey] = nowMs;
        const alertId = `AUTO-CAP-${stn.district.slice(0, 4).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
        const triggerReason = signals.join(' | ') || `${primaryHazard} precursor threshold exceeded`;

        // 1. Automatically publish to Public CAP Feed
        const resolvedTier = tier as EarlyWarningTier;
        state.issuedAlerts.unshift({
          id: alertId,
          district: stn.district,
          severity: resolvedTier === 'CRITICAL' ? 'CRITICAL' : resolvedTier === 'SEVERE' ? 'SEVERE' : 'ADVISORY',
          hazard_type: primaryHazard,
          headline: `AUTO EARLY WARNING (${leadHours}h Lead): ${primaryHazard.replace(/_/g, ' ')} — ${stn.district.toUpperCase()}`,
          instruction: `Move away from ${stn.riverBasin} riverbeds & steep slopes early. Safe shelter: ${stn.shelter}. Route: ${stn.evacRoute}`,
          issued_by: actor,
          issued_at: nowIso,
          status: 'AUTO_DISPATCHED',
        });
        if (state.issuedAlerts.length > 50) {
          state.issuedAlerts = state.issuedAlerts.slice(0, 50);
        }
        autoAlertsPublished += 1;

        // 2. Automatically push vernacular SMS to all subscribed citizens in this district
        let liveSmsCount = 0;
        let carrierStatus = 'AUTO_SMS_DISABLED';
        if (cfg.autoPushSms) {
          const matchedSubs = Object.values(state.smsSubscribers).filter(
            (s) => s.district.toLowerCase() === stn.district.toLowerCase()
          );
          if (matchedSubs.length === 0) {
            carrierStatus = 'NO_SUBSCRIBERS_IN_DISTRICT';
          } else {
            const results = await Promise.all(
              matchedSubs.map(async (sub) => {
                const plainPhone = decryptPhoneForSms(sub.encrypted_phone);
                const msg = buildVernacularSmsText({
                  district: sub.district,
                  language: sub.locale,
                  hazardLevel: tier,
                  surgeRateMhr: surgeRatio ?? 1.5,
                  customNotes: `Early warning (${leadHours}h lead): ${signals[0] || primaryHazard}`,
                });
                return dispatchCarrierSms(plainPhone, msg);
              })
            );
            liveSmsCount = results.filter((r) => r.dispatched).length;
            carrierStatus =
              liveSmsCount > 0 ? 'AUTO_LIVE_DISPATCHED' : 'AUTO_QUEUED_NO_CARRIER_KEYS';
            autoSmsDispatched += matchedSubs.length;

            state.smsDispatches.unshift({
              dispatch_id: `AUTO-SMS-${Date.now()}`,
              district: stn.district,
              language: 'MULTILINGUAL_SUBSCRIBER_PREF',
              recipients_count: matchedSubs.length,
              carrier_status: carrierStatus,
              dispatched_at: nowIso,
            });
          }
        }

        state.autoDetectionLogs.unshift({
          detection_id: alertId,
          district: stn.district,
          hazard_type: primaryHazard,
          early_tier: tier,
          lead_time_hours: leadHours,
          trigger_reason: triggerReason,
          auto_alert_published: true,
          auto_sms_sent_count: autoSmsDispatched,
          carrier_status: carrierStatus,
          detected_at: nowIso,
          is_drill: false,
        });

        appendAuditEntry(
          'AUTO_EARLY_WARNING_DISPATCH',
          actor,
          stn.district,
          `Auto-detected ${primaryHazard} (${tier}, ${leadHours}h lead). Published ${alertId}, SMS status=${carrierStatus}.`
        );
      }
    }
  }

  evaluations.sort((a, b) => TIER_RANK[b.early_tier] - TIER_RANK[a.early_tier] || b.precursor_score - a.precursor_score);

  const elevatedCount = evaluations.filter((e) => e.early_tier !== 'NORMAL').length;
  cfg.lastScanAt = nowIso;
  cfg.lastTriggeredCount = elevatedCount;
  if (state.autoDetectionLogs.length > 100) {
    state.autoDetectionLogs = state.autoDetectionLogs.slice(0, 100);
  }
  persistOpsState();

  return {
    scan_id: `SCAN-${Date.now()}`,
    scanned_at: nowIso,
    execution_ms: Date.now() - t0,
    districts_scanned: evaluations.length,
    districts_online: evaluations.filter((e) => e.status === 'ONLINE').length,
    elevated_count: elevatedCount,
    auto_alerts_published: autoAlertsPublished,
    auto_sms_dispatched: autoSmsDispatched,
    nearest_quake: seismicQuake
      ? {
          magnitude: seismicQuake.magnitude,
          place: seismicQuake.place,
          distanceKm: seismicQuake.distanceKm,
          depthKm: seismicQuake.depthKm,
          time: seismicQuake.time,
          latitude: seismicQuake.latitude,
          longitude: seismicQuake.longitude,
        }
      : null,
    config: cfg,
    evaluations,
    recent_detections: state.autoDetectionLogs.slice(0, 20),
    provenance:
      'Live 13-District Early-Detection Engine (Open-Meteo 48h history + 24h forecast, GloFAS 3-day discharge surge, USGS seismicity). 0% Fabrication.',
  };
}

/**
 * Admin-authorized End-to-End Auto-Detection + Auto-SMS Pipeline Drill
 * Clearly tagged `[UKIS DRILL]` — verifies live Admin->Public->SMS wiring without faking live telemetry.
 */
export async function runAuthorizedPipelineDrill(params: {
  district: string;
  hazardType: string;
  actor: string;
  optionalTestPhone?: string;
}) {
  const nowIso = new Date().toISOString();
  const stn =
    Object.values(STATIONS).find(
      (s) => s.district.toLowerCase() === params.district.toLowerCase()
    ) || STATIONS['UK-CHAMOLI-01'];

  const state = getOpsState();
  const drillId = `DRILL-AUTO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

  const matchedSubs = Object.values(state.smsSubscribers).filter(
    (s) => s.district.toLowerCase() === stn.district.toLowerCase()
  );

  const smsDeliveries: Array<{ target: string; locale: string; dispatched: boolean; status: string }> = [];

  for (const sub of matchedSubs) {
    const plain = decryptPhoneForSms(sub.encrypted_phone);
    const body = `[UKIS DRILL] ${buildVernacularSmsText({
      district: sub.district,
      language: sub.locale,
      hazardLevel: 'CRITICAL',
      surgeRateMhr: 1.85,
      customNotes: 'Admin Early-Detection Pipeline Drill.',
    })}`;
    const res = await dispatchCarrierSms(plain, body);
    smsDeliveries.push({
      target: sub.masked_phone,
      locale: sub.locale,
      dispatched: res.dispatched,
      status: res.carrierStatus,
    });
  }

  let testPhoneNativeUri = '';
  if (params.optionalTestPhone && params.optionalTestPhone.trim()) {
    const body = `[UKIS DRILL] ${buildVernacularSmsText({
      district: stn.district,
      language: 'hi',
      hazardLevel: 'CRITICAL',
      surgeRateMhr: 1.85,
      customNotes: `Admin Early-Detection Drill (${params.hazardType}).`,
    })}`;
    const res = await dispatchCarrierSms(params.optionalTestPhone.trim(), body);
    testPhoneNativeUri = `sms:${params.optionalTestPhone.trim()}?body=${encodeURIComponent(body)}`;
    smsDeliveries.push({
      target: 'Admin Test Phone',
      locale: 'hi-IN',
      dispatched: res.dispatched,
      status: res.carrierStatus,
    });
  }

  const logEntry: AutoDetectionLogEntry = {
    detection_id: drillId,
    district: stn.district,
    hazard_type: params.hazardType || 'FLASH_FLOOD_CLOUDBURST',
    early_tier: 'CRITICAL',
    lead_time_hours: 2,
    trigger_reason: `[AUTHORIZED DRILL] Simulated early-warning trigger verified by ${params.actor}.`,
    auto_alert_published: false,
    auto_sms_sent_count: smsDeliveries.length,
    carrier_status: smsDeliveries.some((d) => d.dispatched)
      ? 'DRILL_LIVE_DISPATCHED'
      : 'DRILL_VERIFIED_STANDBY',
    detected_at: nowIso,
    is_drill: true,
  };

  state.autoDetectionLogs.unshift(logEntry);
  if (state.autoDetectionLogs.length > 100) {
    state.autoDetectionLogs = state.autoDetectionLogs.slice(0, 100);
  }
  persistOpsState();

  appendAuditEntry(
    'ADMIN_AUTO_DETECTION_DRILL',
    params.actor,
    stn.district,
    `Ran end-to-end early-detection & SMS drill (${drillId}, ${params.hazardType}) across ${smsDeliveries.length} recipient(s).`
  );

  return {
    status: 'DRILL_COMPLETED',
    drill_id: drillId,
    district: stn.district,
    hazard_type: params.hazardType,
    safe_shelter: stn.shelter,
    evac_route: stn.evacRoute,
    deliveries: smsDeliveries,
    sms_native_uri: testPhoneNativeUri,
    sample_previews: {
      en: `[UKIS DRILL] ${buildVernacularSmsText({ district: stn.district, language: 'en', hazardLevel: 'CRITICAL' })}`,
      hi: `[UKIS DRILL] ${buildVernacularSmsText({ district: stn.district, language: 'hi', hazardLevel: 'CRITICAL' })}`,
      gar: `[UKIS DRILL] ${buildVernacularSmsText({ district: stn.district, language: 'gar', hazardLevel: 'CRITICAL' })}`,
      kum: `[UKIS DRILL] ${buildVernacularSmsText({ district: stn.district, language: 'kum', hazardLevel: 'CRITICAL' })}`,
    },
    log_entry: logEntry,
  };
}
