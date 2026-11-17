import { NextRequest, NextResponse } from 'next/server';
import {
  appendAuditEntry,
  encryptPhoneForSms,
  getOpsState,
  hashPhone,
  OpsSmsSubscriber,
  persistOpsState,
} from '@/lib/ops_store';
import { normalizeIndianPhone } from '@/lib/sms_carrier';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const district = searchParams.get('district');
  const subs = Object.values(getOpsState().smsSubscribers);

  const byDistrict: Record<string, number> = {};
  for (const s of subs) {
    byDistrict[s.district] = (byDistrict[s.district] || 0) + 1;
  }

  return NextResponse.json({
    total_subscribers: subs.length,
    district_subscribers: district ? byDistrict[district] || 0 : subs.length,
    by_district: byDistrict,
    dpdp_compliance: 'AES-256-GCM Encrypted at Rest + SHA-256 Blind Index',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const phone = normalizeIndianPhone(String(body?.phone || ''));
    const district = String(body?.district || 'Chamoli').trim();
    const locale = String(body?.locale || 'hi-IN').trim();
    const webPushEnabled = Boolean(body?.web_push_enabled);

    if (!phone || phone.length < 10) {
      return NextResponse.json(
        { detail: 'Please enter a valid 10-digit Indian mobile number (+91).' },
        { status: 400 }
      );
    }

    const phoneHash = hashPhone(phone);
    const subId = `sub_${phoneHash.slice(0, 16)}`;
    const now = new Date();
    const expiry = new Date(now.getTime() + 365 * 86400 * 1000);
    const digitsOnly = phone.replace(/\D/g, '');
    const maskedPhone = `******${digitsOnly.slice(-4)}`;

    const record: OpsSmsSubscriber = {
      subscriber_id: subId,
      phone_hash: phoneHash,
      encrypted_phone: encryptPhoneForSms(phone),
      masked_phone: maskedPhone,
      district,
      locale,
      web_push_enabled: webPushEnabled,
      registered_at: now.toISOString(),
      retention_expiry_iso: expiry.toISOString(),
    };

    const state = getOpsState();
    state.smsSubscribers[subId] = record;
    persistOpsState();

    appendAuditEntry(
      'CITIZEN_SMS_SUBSCRIBE',
      `CITIZEN_${phoneHash.slice(0, 8)}`,
      district,
      `Subscribed ${maskedPhone} in ${district} (${locale}, webPush=${webPushEnabled}).`
    );

    return NextResponse.json({
      status: 'SUBSCRIBED_DPDP',
      subscriber_id: subId,
      masked_phone: maskedPhone,
      district,
      locale,
      web_push_enabled: webPushEnabled,
      total_subscribers: Object.keys(state.smsSubscribers).length,
      dpdp_notice: 'Number encrypted with AES-256-GCM; erasable anytime under DPDP Act 2023.',
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Subscription failed' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawPhone = searchParams.get('phone') || '';
    const phone = normalizeIndianPhone(rawPhone);
    if (!phone) {
      return NextResponse.json({ detail: 'phone query parameter required' }, { status: 400 });
    }
    const phoneHash = hashPhone(phone);
    const subId = `sub_${phoneHash.slice(0, 16)}`;
    const state = getOpsState();
    const existed = Boolean(state.smsSubscribers[subId]);
    delete state.smsSubscribers[subId];
    persistOpsState();

    if (existed) {
      appendAuditEntry(
        'CITIZEN_SMS_ERASURE_DPDP',
        `CITIZEN_${phoneHash.slice(0, 8)}`,
        'Statewide',
        'Citizen subscriber permanently erased per DPDP Right to Erasure.'
      );
    }

    return NextResponse.json({
      status: existed ? 'ERASED_PER_DPDP' : 'NOT_FOUND',
      erased: existed,
      total_subscribers: Object.keys(state.smsSubscribers).length,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Erasure failed' }, { status: 400 });
  }
}
