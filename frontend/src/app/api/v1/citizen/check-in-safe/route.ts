import { NextRequest, NextResponse } from 'next/server';
import { getOpsState, hashPhone, OpsCheckInRecord, persistOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawPhone = String(body?.phone || body?.phone_number || '').trim();
    const district = String(body?.district || 'Chamoli').trim();
    const status = String(body?.status || 'SAFE').trim();
    const message = String(body?.message || 'Marked safe via DMMC UKIS portal').trim();
    const rawContacts = body?.linked_contacts ?? body?.linked_family_phones ?? [];
    const linkedContactsList: string[] = Array.isArray(rawContacts)
      ? rawContacts.map((c: unknown) => String(c || '').trim()).filter(Boolean)
      : String(rawContacts)
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    if (!rawPhone || rawPhone.length < 6) {
      return NextResponse.json({ detail: 'Valid phone number is required' }, { status: 400 });
    }

    const pHash = hashPhone(rawPhone);
    const contactHashes = linkedContactsList.map(hashPhone);
    const record: OpsCheckInRecord = {
      checkin_id: `chk_${Date.now()}_${pHash.slice(0, 8)}`,
      phone_hash: pHash,
      status,
      district,
      lat: typeof body?.lat === 'number' ? body.lat : undefined,
      lon: typeof body?.lon === 'number' ? body.lon : undefined,
      message,
      timestamp: new Date().toISOString(),
      linked_contacts: contactHashes,
    };

    const state = getOpsState();
    if (!state.checkInsByPhoneHash[pHash]) state.checkInsByPhoneHash[pHash] = [];
    state.checkInsByPhoneHash[pHash].push(record);
    persistOpsState();

    return NextResponse.json({
      status: 'CHECK_IN_RECORDED',
      checkin_id: record.checkin_id,
      privacy_notice: 'Phone numbers hashed locally with SHA-256 per DPDP Act 2023.',
      record,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Check-in failed' }, { status: 400 });
  }
}
