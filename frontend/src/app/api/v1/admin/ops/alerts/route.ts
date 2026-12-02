import { NextResponse } from 'next/server';
import { getOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = getOpsState();
  const alerts: Array<{
    id: string;
    level: string;
    severity: string;
    title: string;
    message: string;
    sector: string;
    details: string;
    timestamp: string;
    created_at: string;
  }> = [];

  for (const sos of state.sosDispatches.slice(0, 5)) {
    alerts.push({
      id: sos.dispatch_id,
      level: 'CRITICAL',
      severity: 'CRITICAL',
      title: `Citizen SOS Beacon Logged — ${sos.district}`,
      message: `SOS GPS (${sos.lat.toFixed(4)}, ${sos.lon.toFixed(4)}) routed to nearest shelter: ${sos.nearest_shelter}`,
      sector: sos.district,
      details: `Citizen SOS dispatch ${sos.dispatch_id}`,
      timestamp: sos.created_at,
      created_at: sos.created_at,
    });
  }

  for (const ovr of state.sensorOverrides.slice(0, 5)) {
    alerts.push({
      id: ovr.override_id,
      level: 'WARNING',
      severity: 'MEDIUM',
      title: `Sensor Override Active — ${ovr.station_id}`,
      message: `${ovr.override_tier} by ${ovr.admin_user}: ${ovr.reason}`,
      sector: ovr.district,
      details: ovr.reason,
      timestamp: ovr.timestamp,
      created_at: ovr.timestamp,
    });
  }

  if (!process.env.FAST2SMS_API_KEY && !process.env.TWILIO_ACCOUNT_SID) {
    const nowIso = new Date().toISOString();
    alerts.push({
      id: 'OPS-INFO-SMS-GATEWAY',
      level: 'INFO',
      severity: 'LOW',
      title: 'SMS Carrier Gateway in Honest Standby Mode',
      message: 'Provision FAST2SMS_API_KEY or TWILIO_* env vars to enable automatic carrier SMS transmission (native sms: mobile deep-link active).',
      sector: 'Statewide SEOC',
      details: 'No carrier API keys configured in runtime environment.',
      timestamp: nowIso,
      created_at: nowIso,
    });
  }

  return NextResponse.json({
    internal_ops_alerts: alerts,
    count: alerts.length,
  });
}
