import { NextRequest, NextResponse } from 'next/server';
import {
  appendAuditEntry,
  checkRateLimit,
  decryptPhoneForSms,
  getOpsState,
  persistOpsState,
  requireAdminClaims,
} from '@/lib/ops_store';
import { buildVernacularSmsText, dispatchCarrierSms } from '@/lib/sms_carrier';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const claims = requireAdminClaims(req.headers.get('authorization'));
  if (!claims) {
    return NextResponse.json({ detail: 'Valid DMMC Admin Bearer token required' }, { status: 401 });
  }
  if (!checkRateLimit(`mass-sms:${claims.sub}`, 10, 60_000)) {
    return NextResponse.json({ detail: 'Mass SMS broadcast rate limit reached. Try again shortly.' }, { status: 429 });
  }

  try {
    const body = await req.json();
    const district = String(body?.district || 'Chamoli').trim();
    const hazardLevel = String(body?.hazard_level || 'CRITICAL');
    const surge = Number(body?.river_surge_m_hr || 1.65);
    const customNotes = String(body?.custom_notes || '');

    const state = getOpsState();
    const matched = Object.values(state.smsSubscribers).filter(
      (s) => district === 'ALL' || s.district.toLowerCase() === district.toLowerCase()
    );

    const deliveries = await Promise.all(
      matched.map(async (sub) => {
        const plainPhone = decryptPhoneForSms(sub.encrypted_phone);
        const text = buildVernacularSmsText({
          district: sub.district,
          language: sub.locale,
          hazardLevel,
          surgeRateMhr: surge,
          customNotes,
        });
        const res = await dispatchCarrierSms(plainPhone, text);
        return {
          subscriber_id: sub.subscriber_id,
          masked_phone: sub.masked_phone,
          locale: sub.locale,
          district: sub.district,
          dispatched: res.dispatched,
          carrier_status: res.carrierStatus,
        };
      })
    );

    const dispatchId = `MASS-SMS-${Date.now()}`;
    const liveCount = deliveries.filter((d) => d.dispatched).length;
    const summaryStatus =
      matched.length === 0
        ? 'NO_SUBSCRIBERS_IN_SECTOR'
        : liveCount === matched.length
        ? 'ALL_LIVE_DISPATCHED'
        : liveCount > 0
        ? 'PARTIAL_LIVE_DISPATCHED'
        : 'QUEUED_NO_CARRIER_KEYS';

    state.smsDispatches.unshift({
      dispatch_id: dispatchId,
      district,
      language: 'MULTILINGUAL_SUBSCRIBER_PREF',
      recipients_count: matched.length,
      carrier_status: summaryStatus,
      dispatched_at: new Date().toISOString(),
    });
    persistOpsState();

    appendAuditEntry(
      'MASS_SMS_DISTRICT_FANOUT',
      claims.sub,
      district,
      `SMS fan-out across ${matched.length} subscriber(s) (${liveCount} carrier-delivered, status=${summaryStatus}).`
    );

    return NextResponse.json({
      status: summaryStatus,
      dispatch_id: dispatchId,
      district,
      total_matched: matched.length,
      live_dispatched: liveCount,
      deliveries,
      sample_previews: {
        en: buildVernacularSmsText({ district, language: 'en', hazardLevel, surgeRateMhr: surge, customNotes }),
        hi: buildVernacularSmsText({ district, language: 'hi', hazardLevel, surgeRateMhr: surge, customNotes }),
        gar: buildVernacularSmsText({ district, language: 'gar', hazardLevel, surgeRateMhr: surge, customNotes }),
        kum: buildVernacularSmsText({ district, language: 'kum', hazardLevel, surgeRateMhr: surge, customNotes }),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Mass SMS broadcast failed' }, { status: 400 });
  }
}
