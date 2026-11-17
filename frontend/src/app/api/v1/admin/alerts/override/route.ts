import crypto from 'crypto';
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
    const sensorId = String(body?.sensor_id || '');
    const district = String(body?.district || 'Chamoli');
    const action = String(body?.action || 'OVERRIDE_FAULTY');
    const reason = String(body?.reason || '').trim();
    const adminUser = String(body?.admin_user || claims.sub || 'dmmc_admin');

    if (!sensorId || !reason) {
      return NextResponse.json({ detail: 'sensor_id and reason are required' }, { status: 400 });
    }

    const overrideId = `OVR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const state = getOpsState();
    state.sensorOverrides.unshift({
      override_id: overrideId,
      station_id: sensorId,
      district,
      override_tier: action,
      reason,
      admin_user: adminUser,
      timestamp: new Date().toISOString(),
    });
    persistOpsState();

    appendAuditEntry(
      'SENSOR_OVERRIDE',
      adminUser,
      district,
      `Sensor ${sensorId} marked ${action}. Reason: ${reason}`
    );

    return NextResponse.json({
      status: 'SENSOR_OVERRIDDEN',
      override_id: overrideId,
      sensor_id: sensorId,
      action,
      admin_user: adminUser,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Sensor override failed' }, { status: 400 });
  }
}
