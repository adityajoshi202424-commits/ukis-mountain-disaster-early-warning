import { NextRequest, NextResponse } from 'next/server';
import { getOpsState, hashPhone } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const phone = String(searchParams.get('phone') || '').trim();
  if (!phone || phone.length < 6) {
    return NextResponse.json({ queried_phone: phone, family_status: [], records: [] });
  }

  const qHash = hashPhone(phone);
  const state = getOpsState();
  const matches: Array<{
    checkin_id: string;
    status: string;
    district: string;
    timestamp: string;
    message: string;
  }> = [];

  for (const list of Object.values(state.checkInsByPhoneHash)) {
    for (const rec of list) {
      if (rec.linked_contacts.includes(qHash) || rec.phone_hash === qHash) {
        matches.push({
          checkin_id: rec.checkin_id,
          status: rec.status,
          district: rec.district,
          timestamp: rec.timestamp,
          message: rec.message,
        });
      }
    }
  }

  matches.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return NextResponse.json({
    queried_phone: phone,
    family_status: matches,
    records: matches,
  });
}
