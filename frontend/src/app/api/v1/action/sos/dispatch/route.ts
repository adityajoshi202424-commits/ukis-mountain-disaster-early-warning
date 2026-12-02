import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { MOUNTAIN_STATIONS } from '@/lib/mountain_stations';
import { appendAuditEntry, checkRateLimit, getOpsState, hashPhone, persistOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

function distKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export async function POST(req: NextRequest) {
  const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'sos';
  if (!checkRateLimit(`sos:${clientIp}`, 15, 60_000)) {
    return NextResponse.json({ detail: 'SOS endpoint throttled. Call 112 directly for urgent rescue.' }, { status: 429 });
  }
  try {
    const body = await req.json();
    const phone = String(body?.phone || '112-SOS-BEACON').trim();
    const district = String(body?.district || 'Chamoli').trim();
    const rawLat = Number(body?.lat);
    const rawLon = Number(body?.lon);
    const lat = Number.isFinite(rawLat) && rawLat >= 27.5 && rawLat <= 32.5 ? rawLat : 30.55;
    const lon = Number.isFinite(rawLon) && rawLon >= 77.0 && rawLon <= 82.0 ? rawLon : 79.56;

    let bestStation = MOUNTAIN_STATIONS['UK-CHAMOLI-01'];
    let bestKm = Infinity;
    for (const stn of Object.values(MOUNTAIN_STATIONS)) {
      const d = distKm(lat, lon, stn.lat, stn.lon);
      if (d < bestKm) {
        bestKm = d;
        bestStation = stn;
      }
    }

    const phoneHash = hashPhone(phone);
    const dispatchId = `SOS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    const state = getOpsState();
    state.sosDispatches.unshift({
      dispatch_id: dispatchId,
      phone_hash: phoneHash,
      district,
      lat,
      lon,
      nearest_shelter: bestStation.shelter,
      created_at: createdAt,
      status: 'SOS_BEACON_LOGGED',
    });
    persistOpsState();

    appendAuditEntry(
      'SOS_BEACON_DISPATCHED',
      `CITIZEN_${phoneHash.slice(0, 8)}`,
      district,
      `SOS beacon logged at (${lat.toFixed(4)}, ${lon.toFixed(4)}). Nearest shelter: ${bestStation.shelter}`
    );

    return NextResponse.json({
      status: 'SOS_BEACON_LOGGED',
      dispatch_id: dispatchId,
      district,
      nearest_shelter: bestStation.shelter,
      distance_km: Math.round(bestKm * 10) / 10,
      emergency_helplines: ['1070 (USDMA SEOC)', '112 (ERSS)', '0135-2710334'],
      created_at: createdAt,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'SOS dispatch failed' }, { status: 400 });
  }
}
