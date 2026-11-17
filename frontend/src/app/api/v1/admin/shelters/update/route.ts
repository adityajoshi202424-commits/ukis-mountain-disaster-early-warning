import { NextRequest, NextResponse } from 'next/server';
import {
  appendAuditEntry,
  extractBearerToken,
  getOpsState,
  persistOpsState,
  verifyAuthToken,
} from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const token = extractBearerToken(req.headers.get('authorization'));
  const claims = verifyAuthToken(token);
  if (!claims) {
    return NextResponse.json({ detail: 'Valid DMMC Bearer token required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const shelterId = String(body?.shelter_id || '');
    const currentOccupancy = Number(body?.current_occupancy ?? 0);
    const isLive = Boolean(body?.is_live);
    const adminUser = String(body?.admin_user || claims.sub || 'dmmc_admin');

    const state = getOpsState();
    const shelter = state.shelters.find((s) => s.shelter_id === shelterId);
    if (!shelter) {
      return NextResponse.json({ detail: `Shelter ${shelterId} not found` }, { status: 404 });
    }

    const prevOcc = shelter.current_occupancy;
    shelter.current_occupancy = Math.max(0, Math.min(shelter.capacity, Math.round(currentOccupancy)));
    shelter.is_live = isLive;
    shelter.last_updated = new Date().toISOString();
    persistOpsState();

    appendAuditEntry(
      'SHELTER_OCCUPANCY_UPDATE',
      adminUser,
      shelter.district,
      `Updated ${shelter.name} occupancy: ${prevOcc} -> ${shelter.current_occupancy} (live=${isLive}).`
    );

    return NextResponse.json({ status: 'OCCUPANCY_UPDATED', shelter });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Shelter update failed' }, { status: 400 });
  }
}
