import { NextRequest, NextResponse } from 'next/server';
import {
  buildVernacularSmsText,
  dispatchCarrierSms,
  normalizeIndianPhone,
} from '@/lib/sms_carrier';
import { appendAuditEntry, getOpsState, persistOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawPhone = String(body.recipient_phone || '');
    const phone = normalizeIndianPhone(rawPhone);
    const district = String(body.district || 'Chamoli');
    const lang = String(body.language || 'hi');
    const hazardLevel = String(body.hazard_level || 'CRITICAL');
    const surge = Number(body.river_surge_m_hr || 1.65);
    const customNote = String(body.custom_notes || '');

    const alertText = buildVernacularSmsText({
      district,
      language: lang,
      hazardLevel,
      surgeRateMhr: surge,
      customNotes: customNote,
    });

    const result = await dispatchCarrierSms(phone, alertText);
    const nativeUri = phone ? `sms:${phone}?body=${encodeURIComponent(alertText)}` : '';
    const dispatchId = `SMS-${Date.now()}`;

    const state = getOpsState();
    state.smsDispatches.unshift({
      dispatch_id: dispatchId,
      district,
      language: lang,
      recipients_count: 1,
      carrier_status: result.carrierStatus,
      dispatched_at: new Date().toISOString(),
    });
    persistOpsState();

    appendAuditEntry(
      'SINGLE_SMS_DISPATCH',
      'dmmc_sms_router',
      district,
      `SMS dispatch (${lang}) -> ${result.carrierStatus}`
    );

    return NextResponse.json({
      status: result.dispatched ? 'LIVE_DISPATCHED' : 'QUEUED_CARRIER_UNCONFIGURED',
      dispatch_id: dispatchId,
      phone,
      district,
      language: lang,
      alert_text: alertText,
      carrier_dispatch_status: result.carrierStatus,
      provider: result.provider,
      detail: result.detail,
      sms_native_uri: nativeUri,
      execution_time_ms: result.executionMs,
      dispatched_at: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: 'ERROR', message: err.message || 'Invalid request' },
      { status: 400 }
    );
  }
}
