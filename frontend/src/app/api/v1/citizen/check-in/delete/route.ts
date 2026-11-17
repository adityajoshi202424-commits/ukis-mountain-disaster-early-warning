import { NextRequest, NextResponse } from 'next/server';
import { getOpsState, hashPhone, persistOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const phone = String(body?.phone || body?.phone_number || '').trim();
    if (!phone) {
      return NextResponse.json({ detail: 'Phone number required for DPDP erasure' }, { status: 400 });
    }
    const pHash = hashPhone(phone);
    const state = getOpsState();
    const existed = Boolean(state.checkInsByPhoneHash[pHash]?.length);
    delete state.checkInsByPhoneHash[pHash];
    persistOpsState();

    return NextResponse.json({
      status: existed ? 'ERASED_PER_DPDP' : 'NO_RECORDS_FOUND',
      erased: existed,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Erasure failed' }, { status: 400 });
  }
}
