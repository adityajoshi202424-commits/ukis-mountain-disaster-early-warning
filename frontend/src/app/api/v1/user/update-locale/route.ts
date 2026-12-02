import { NextRequest, NextResponse } from 'next/server';
import { getOpsState, hashPhone, persistOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawToken = String(body?.device_token || 'anon_device').trim().slice(0, 128);
    const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype']);
    const deviceToken = !rawToken || forbiddenKeys.has(rawToken) ? 'anon_device' : rawToken;
    const locale = String(body?.locale || 'hi-IN').trim().slice(0, 16);
    const district = String(body?.district || 'Chamoli').trim().slice(0, 48);
    const phone = body?.phone ? String(body.phone).trim() : null;

    const state = getOpsState();
    const keys = Object.keys(state.userProfiles);
    if (keys.length >= 2000 && !Object.prototype.hasOwnProperty.call(state.userProfiles, deviceToken)) {
      delete state.userProfiles[keys[0]];
    }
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
