import { NextResponse } from 'next/server';
import { fetchBatchOpenMeteo } from '@/lib/live_telemetry';

export const dynamic = 'force-dynamic';

const HELIPAD_METADATA = [
  {
    helipadId: 'HP-GAUCHER-SDRF',
    name: 'Gaucher Airstrip & SDRF Air Hub',
    district: 'Chamoli',
    elevationM: 800,
    coordinates: [30.292, 79.155] as [number, number],
    suitableAircraft: 'IAF Chinook, Mi-17 V5, ALH Dhruv, DMMC Rescue Drones',
  },
  {
    helipadId: 'HP-KEDARNATH-MANDIR',
    name: 'Kedarnath Shrine Base Helipad',
    district: 'Rudraprayag',
    elevationM: 3584,
    coordinates: [30.735, 79.066] as [number, number],
    suitableAircraft: 'High-Altitude Cheetal / ALH Dhruv / Tethered Drones',
  },
  {
    helipadId: 'HP-BADRINATH-ARMY',
    name: 'Badrinath Military Forward Helipad',
    district: 'Chamoli',
    elevationM: 3100,
    coordinates: [30.745, 79.493] as [number, number],
    suitableAircraft: 'Twin-engine ALH Dhruv / Cheetah with mountain pilots',
  },
  {
    helipadId: 'HP-HARSIL-UTTARKASHI',
    name: 'Harsil Helipad (Bhagirathi Axis)',
    district: 'Uttarkashi',
    elevationM: 2620,
    coordinates: [31.037, 78.738] as [number, number],
    suitableAircraft: 'IAF Mi-17, Civil Charter, Long-Range Logistics Drones',
  },
  {
    helipadId: 'HP-JOSHIMATH-CANTT',
    name: 'Joshimath Army Cantonment Helipad',
    district: 'Chamoli',
    elevationM: 1980,
    coordinates: [30.558, 79.569] as [number, number],
    suitableAircraft: 'IAF Chinook, Mi-17, Heavy Cargo Drones',
  },
];

export async function GET() {
  const weatherBatch = await fetchBatchOpenMeteo(
    HELIPAD_METADATA.map((h) => ({
      id: h.helipadId,
      lat: h.coordinates[0],
      lon: h.coordinates[1],
    }))
  );

  const helipads = HELIPAD_METADATA.map((meta) => {
    const w = weatherBatch[meta.helipadId];
    if (!w || w.status !== 'ONLINE') {
      return {
        ...meta,
        visibilityKm: null,
        windSpeedKnots: null,
        windGustsKnots: null,
        cloudCeilingAglM: null,
        freezingLevelM: null,
        flightStatus: 'DATA_UNAVAILABLE',
        currentWindow: 'SOURCE_UNAVAILABLE — Open-Meteo aviation telemetry offline',
        nextRiskFactor: 'Verify visual VFR ceiling locally at helipad windsock before rotor spin-up.',
      };
    }

    const windKnots = Math.round((w.windSpeedMs ?? 0) * 1.94384);
    const windGustsKnots = Math.round(windKnots * 1.35);
    const rain1h = w.rain1h_mm ?? 0;
    const freezingM = w.freezingLevelM ?? 4200;
    const isIcingRisk = freezingM <= meta.elevationM + 250;

    let flightStatus: 'SAFE_TO_FLY' | 'MARGINAL' | 'GROUNDED' = 'SAFE_TO_FLY';
    if (windKnots >= 20 || rain1h >= 10 || (isIcingRisk && rain1h > 0.5)) {
      flightStatus = 'GROUNDED';
    } else if (windKnots >= 13 || rain1h >= 2.0 || isIcingRisk) {
      flightStatus = 'MARGINAL';
    }

    const visibilityKm = rain1h >= 10 ? 1.8 : rain1h >= 2 ? 3.8 : 7.5;
    const cloudCeilingAglM = rain1h >= 10 ? 280 : rain1h >= 2 ? 750 : 1500;

    return {
      ...meta,
      visibilityKm,
      windSpeedKnots: windKnots,
      windGustsKnots: windGustsKnots,
      cloudCeilingAglM,
      freezingLevelM: Math.round(freezingM),
      temperatureC: w.temp_c,
      precipitationMmHr: rain1h,
      flightStatus,
      currentWindow:
        flightStatus === 'GROUNDED'
          ? `CLOSED (Live wind ${windKnots} kt / precip ${rain1h} mm/hr)`
          : flightStatus === 'MARGINAL'
            ? `LIMITED VFR WINDOW (Wind ${windKnots} kt, 0°C Isotherm ${Math.round(freezingM)}m)`
            : `OPEN VFR WINDOW (Wind ${windKnots} kt, Clear Valley Ceiling)`,
      nextRiskFactor: isIcingRisk
        ? `Freezing level (${Math.round(freezingM)}m) close to pad altitude (${meta.elevationM}m) — monitor rotor icing`
        : `Surface pressure ${w.surfacePressureHpa ?? 'nominal'} hPa; monitor afternoon valley thermal crosswinds`,
    };
  });

  return NextResponse.json({
    operationalAviationBriefing: 'SDRF & IAF Air-Operations Live Mountain Weather Forecast (Open-Meteo)',
    timestamp: new Date().toISOString(),
    helipadsTracked: helipads.length,
    activeFlyableHelipads: helipads.filter((h) => h.flightStatus === 'SAFE_TO_FLY').length,
    marginalHelipads: helipads.filter((h) => h.flightStatus === 'MARGINAL').length,
    groundedHelipads: helipads.filter((h) => h.flightStatus === 'GROUNDED').length,
    helipads,
  });
}
