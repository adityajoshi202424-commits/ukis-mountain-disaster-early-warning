import { NextRequest, NextResponse } from 'next/server';
import { getOpsState, hashPhone, persistOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const deviceToken = String(body?.device_token || 'anon_device').trim();
    const locale = String(body?.locale || 'hi-IN').trim();
    const district = String(body?.district || 'Chamoli').trim();
    const phone = body?.phone ? String(body.phone).trim() : null;

    const state = getOpsState();
    state.userProfiles[deviceToken] = {
      locale,
      district,
      phone_hash: phone ? hashPhone(phone) : undefined,
      updated_at: new Date().toISOString(),
    };
    persistOpsState();

    return NextResponse.json({
      status: 'LOCALE_UPDATED',
      device_token: deviceToken,
      locale,
      district,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Locale update failed' }, { status: 400 });
  }
}
