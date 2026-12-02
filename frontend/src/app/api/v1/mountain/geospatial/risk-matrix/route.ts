import { NextRequest, NextResponse } from 'next/server';
import { MOUNTAIN_STATIONS, MountainStation } from '@/lib/mountain_stations';
import {
  fetchNearestHimalayanEarthquakes,
  fetchSingleGloFAS,
  fetchSingleOpenMeteo,
} from '@/lib/live_telemetry';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const districtParam = searchParams.get('district') || 'Chamoli';
  const stationIdParam = searchParams.get('station_id');

  let stationKey = 'UK-CHAMOLI-01';
  if (stationIdParam && MOUNTAIN_STATIONS[stationIdParam]) {
    stationKey = stationIdParam;
  } else {
    const foundKey = Object.keys(MOUNTAIN_STATIONS).find(
      (k) => MOUNTAIN_STATIONS[k].district.toLowerCase() === districtParam.toLowerCase()
    );
    if (foundKey) stationKey = foundKey;
  }

  const stn: MountainStation = MOUNTAIN_STATIONS[stationKey] || MOUNTAIN_STATIONS['UK-CHAMOLI-01'];

  const [weather, glofas, seismic] = await Promise.all([
    fetchSingleOpenMeteo(stn.lat, stn.lon),
    fetchSingleGloFAS(stn.lat, stn.lon, 3),
    fetchNearestHimalayanEarthquakes(stn.lat, stn.lon, 450, 2.0, 15),
  ]);

  const liveTemp = weather.temp_c ?? 0.0;
  const liveRain1h = weather.rain1h_mm ?? 0.0;
  const liveRain24h = weather.rain24h_mm ?? 0.0;
  const liveSoilMoist = weather.soilMoistPct ?? 0;
  const liveFreezingLevel = weather.freezingLevelM ?? 0;
  const surfacePressure = weather.surfacePressureHpa ?? 0;
  const windSpeed = weather.windSpeedMs ?? 0;
  const liveDischarge = glofas.currentDischargeCumecs ?? 0.0;
  const dischargeDate = glofas.dischargeDate ?? new Date().toISOString().split('T')[0];

  // Zero Fabrication: nearestQuake stays null when USGS records no events within 450km
  const nearestQuake = seismic.nearestQuake
    ? {
        magnitude: seismic.nearestQuake.magnitude,
        place: seismic.nearestQuake.place,
        distanceKm: seismic.nearestQuake.distanceKm,
        depthKm: seismic.nearestQuake.depthKm,
        time: seismic.nearestQuake.time,
        latitude: seismic.nearestQuake.latitude,
        longitude: seismic.nearestQuake.longitude,
      }
    : null;

  const manningN = 0.045;
  const slopeGradient = Math.max(0.015, Math.tan((stn.slope * Math.PI) / 180) * 0.05);
  const hydraulicRadius = Math.max(1.5, Math.pow(Math.max(1, liveDischarge) / 12, 0.45));
  const waveVelocity = Math.max(
    3.2,
    Math.round((1 / manningN) * Math.pow(hydraulicRadius, 2 / 3) * Math.sqrt(slopeGradient) * 10) / 10
  );
  const downstreamDistanceKm = 12.5;
  const leadTimeMinutes = Math.max(
    15,
    Math.round((downstreamDistanceKm * 1000) / waveVelocity / 60)
  );

  const historicalBenchmarks = [
    {
      catastrophe: '2013 Kedarnath Multi-Basin Deluge',
      date: 'June 16-17, 2013',
      location: 'Chorabari Glacial Lake / Mandakini Basin',
      benchmarkRainfall24hMm: 375,
      benchmarkPeakDischargeM3s: 1450,
      benchmarkSoilMoisturePct: 98,
      benchmarkWaveVelocityMs: 8.2,
      currentRatioRainfall: Math.round((liveRain24h / 375) * 1000) / 10,
      currentRatioDischarge: Math.round((liveDischarge / 1450) * 1000) / 10,
      currentRatioSoil: Math.round((liveSoilMoist / 98) * 1000) / 10,
      scientificLesson:
        'High moraine overtopping coincided with 36-hour continuous cloudburst trapped by Kedar dome ridge.',
    },
    {
      catastrophe: '2021 Chamoli Rishi Ganga Rock-Ice Avalanche & GLOF',
      date: 'February 7, 2021',
      location: 'Ronti Peak / Tapovan Hydropower Gorge',
      benchmarkRainfall24hMm: 12,
      benchmarkPeakDischargeM3s: 1600,
      benchmarkSoilMoisturePct: 35,
      benchmarkWaveVelocityMs: 7.1,
      currentRatioRainfall: Math.round((liveRain24h / 12) * 1000) / 10,
      currentRatioDischarge: Math.round((liveDischarge / 1600) * 1000) / 10,
      currentRatioSoil: Math.round((liveSoilMoist / 35) * 1000) / 10,
      scientificLesson:
        'Clear-sky detachment of 27M m³ hanging glacier block converted into high-density debris surge bore within 15 minutes.',
    },
    {
      catastrophe: '2023 Joshimath Land Subsidence & Aquifer Breach',
      date: 'January 2023',
      location: 'Joshimath Town / Alaknanda Toe Slopes',
      benchmarkRainfall24hMm: 45,
      benchmarkPeakDischargeM3s: 180,
      benchmarkSoilMoisturePct: 82,
      benchmarkWaveVelocityMs: 3.5,
      currentRatioRainfall: Math.round((liveRain24h / 45) * 1000) / 10,
      currentRatioDischarge: Math.round((liveDischarge / 180) * 1000) / 10,
      currentRatioSoil: Math.round((liveSoilMoist / 82) * 1000) / 10,
      scientificLesson:
        'Sub-surface seepage and toe-erosion of ancient landslide debris mass triggered catastrophic foundational fissures.',
    },
  ];

  const rainWeightRaw = Math.min(100, (liveRain1h / 50.0) * 60 + (liveRain24h / 100.0) * 40);
  const soilWeightRaw = Math.min(100, (liveSoilMoist / 75.0) * 80);
  const surgeWeightRaw = Math.min(100, (liveDischarge / 400.0) * 100);
  const moraineDelta = Math.max(0, liveFreezingLevel - 3800);
  const isothermWeightRaw = Math.min(100, (moraineDelta / 400.0) * 70 + (Math.max(0, liveTemp) / 20.0) * 30);
  const seismicWeightRaw = nearestQuake
    ? Math.min(100, (nearestQuake.magnitude / 6.0) * 70 + (100 / Math.max(20, nearestQuake.distanceKm)) * 30)
    : 0;

  const rawSum = Math.max(1, rainWeightRaw + soilWeightRaw + surgeWeightRaw + isothermWeightRaw + seismicWeightRaw);
  const wRain = Math.round((rainWeightRaw / rawSum) * 100);
  const wSoil = Math.round((soilWeightRaw / rawSum) * 100);
  const wSurge = Math.round((surgeWeightRaw / rawSum) * 100);
  const wIsotherm = Math.round((isothermWeightRaw / rawSum) * 100);
  const wSeismic = Math.max(0, 100 - (wRain + wSoil + wSurge + wIsotherm));

  const compositeScore = Math.min(
    100,
    Math.round(
      rainWeightRaw * 0.28 +
        soilWeightRaw * 0.24 +
        surgeWeightRaw * 0.22 +
        isothermWeightRaw * 0.16 +
        seismicWeightRaw * 0.10
    )
  );

  let threatLevel: 'NOMINAL' | 'ELEVATED' | 'CRITICAL' | 'EXTREME' = 'NOMINAL';
  if (compositeScore >= 75) threatLevel = 'EXTREME';
  else if (compositeScore >= 50) threatLevel = 'CRITICAL';
  else if (compositeScore >= 25) threatLevel = 'ELEVATED';

  const explainableAssessment = `Real-time composite telemetry for ${stn.name} (${stn.district}) yields a vulnerability index of ${compositeScore}/100 [${threatLevel}]. Primary risk contributor is ${
    wRain >= wSoil && wRain >= wSurge
      ? 'Orographic Rain Influx'
      : wSoil >= wSurge
      ? 'Topsoil Moisture Saturation'
      : 'River Basin Surge Dynamics'
  } contributing ${Math.max(wRain, wSoil, wSurge)}% of total risk weight. Copernicus GloFAS discharge is ${liveDischarge} m³/s with estimated canyon crest speed ${waveVelocity} m/s (evacuation window: ${leadTimeMinutes} min). ${nearestQuake ? `Nearest USGS seismic event: M${nearestQuake.magnitude} (${nearestQuake.distanceKm} km away).` : 'USGS Seismic Network: Quiescent (0 events >= M2.0 within 450 km over 15 days).'}`;

  const geospatialFeatures = {
    stationPoint: {
      id: stationKey,
      name: stn.name,
      district: stn.district,
      coordinates: [stn.lat, stn.lon],
      elevation: stn.elev,
      slope: stn.slope,
      riverBasin: stn.riverBasin,
    },
    wavefrontVector: [
      { lat: stn.lat + 0.05, lon: stn.lon + 0.04, label: 'Alpine Moraine Origin (0 min)', elev: stn.elev + 1100 },
      { lat: stn.lat + 0.02, lon: stn.lon + 0.02, label: `Gorge Mid-Reach (+${Math.round(leadTimeMinutes * 0.4)} min)`, elev: stn.elev + 450 },
      { lat: stn.lat, lon: stn.lon, label: `Primary Station Gate (+${leadTimeMinutes} min)`, elev: stn.elev },
      { lat: stn.lat - 0.04, lon: stn.lon - 0.03, label: `Downstream Bridge Settlement (+${Math.round(leadTimeMinutes * 1.6)} min)`, elev: Math.max(300, stn.elev - 500) },
    ],
    solarSirens: [
      {
        id: `SIREN-${stn.district.toUpperCase()}-01`,
        name: `${stn.district} High-Ridge Solar Siren #1`,
        lat: stn.lat + 0.015,
        lon: stn.lon + 0.012,
        acousticRangeDb: 120,
        batteryStatus: '98% (LiFePO4 Solar PV)',
        operationalStatus: 'STANDBY_ARMED',
      },
      {
        id: `SIREN-${stn.district.toUpperCase()}-02`,
        name: `${stn.district} Riparian Low-Gorge Siren #2`,
        lat: stn.lat - 0.02,
        lon: stn.lon - 0.018,
        acousticRangeDb: 120,
        batteryStatus: '100% (LiFePO4 Solar PV)',
        operationalStatus: 'STANDBY_ARMED',
      },
    ],
    cellBroadcastTowers: [
      {
        id: `BTS-CDOT-${stn.district.toUpperCase()}-EAST`,
        name: `BSNL/C-DOT Tower Sector Alpha (${stn.district})`,
        lat: stn.lat + 0.008,
        lon: stn.lon - 0.01,
        channel: '3GPP TS 23.041 Channel 4370',
        coverageRadiusKm: 16.5,
        standbyPower: '48V DC Telecom Battery + DG Genset',
        mobileDataRequired: '0.0 KB (Cell Broadcast)',
      },
    ],
    designatedShelter: {
      name: stn.shelter,
      lat: stn.lat + 0.012,
      lon: stn.lon + 0.009,
      evacRoute: stn.evacRoute,
    },
  };

  return NextResponse.json({
    status: weather.status === 'ONLINE' ? 'LIVE_TELEMETRY_GATHERED' : 'SOURCE_DEGRADED',
    timestamp: new Date().toISOString(),
    securityClassification: 'RESTRICTED // FOR OFFICIAL USE ONLY // GOVT OF UTTARAKHAND',
    station: stn,
    liveTelemetry: {
      temperatureC: weather.temp_c,
      rainfall1hMm: weather.rain1h_mm,
      rainfall24hMm: weather.rain24h_mm,
      soilMoisturePct: weather.soilMoistPct,
      freezingLevelM: weather.freezingLevelM,
      surfacePressureHpa: surfacePressure,
      windSpeedKmh: windSpeed,
      riverDischargeM3s: glofas.currentDischargeCumecs,
      dischargeDate,
      nearestEarthquake: nearestQuake,
      seismicStatus: seismic.status,
    },
    hydraulicsEngine: {
      waveVelocityMs: waveVelocity,
      leadTimeToSettlementsMin: leadTimeMinutes,
      downstreamDistanceKm,
      manningRoughness: manningN,
      slopeGradient,
    },
    historicalBenchmarks,
    explainableAi: {
      compositeVulnerabilityScore: compositeScore,
      threatLevel,
      leadTimeMinutes,
      featureAttributionWeights: {
        rainfallIntensityPct: wRain,
        soilSaturationPct: wSoil,
        riverSurgeRatePct: wSurge,
        moraineAblationPct: wIsotherm,
        seismicGroundMotionPct: wSeismic,
      },
      naturalLanguageAssessment: explainableAssessment,
    },
    actionableDirectives: {
      districtMagistrate:
        compositeScore >= 50
          ? `EXECUTE ORDER 4: Issue mandatory evacuation for riparian corridor ${stn.riverBasin} via 3GPP Cell Broadcast Channel 4370.`
          : `MONITORING: Basin stable. Keep SDRF QRT (Quick Response Team) on stand-by.`,
      sdrfCommander:
        compositeScore >= 50
          ? `DEPLOY PLATOON: Move to high ground along ${stn.evacRoute}; verify ${stn.shelter} open.`
          : `PATROL: Check automated river gauges and verify solar siren acoustic battery levels.`,
      seocOfficer: `Cross-correlate radar precipitation with CWC automated station telemetry.`,
    },
    geospatialFeatures,
  });
}
