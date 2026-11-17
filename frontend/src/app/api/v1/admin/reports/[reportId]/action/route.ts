import { NextRequest, NextResponse } from 'next/server';
import {
  appendAuditEntry,
  extractBearerToken,
  getOpsState,
  persistOpsState,
  verifyAuthToken,
} from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ reportId: string }> | { reportId: string } }
) {
  const token = extractBearerToken(req.headers.get('authorization'));
  const claims = verifyAuthToken(token);
  if (!claims) {
    return NextResponse.json({ detail: 'Valid DMMC Bearer token required' }, { status: 401 });
  }

  try {
    const resolvedParams = 'then' in context.params ? await context.params : context.params;
    const { reportId } = resolvedParams;
    const body = await req.json();
    const action = String(body?.action || '').toUpperCase().trim();
    const adminUser = String(body?.admin_user || claims.sub || 'dmmc_admin');
    const notes = String(body?.notes || '').trim();

    if (!['APPROVE', 'REJECT', 'MERGE'].includes(action)) {
      return NextResponse.json({ detail: 'Invalid moderation action' }, { status: 400 });
    }

    const state = getOpsState();
    const target = state.reports.find((r) => r.report_id === reportId);
    if (!target) {
      return NextResponse.json({ detail: `Report ${reportId} not found` }, { status: 404 });
    }

    target.status = action === 'APPROVE' ? 'APPROVED' : action === 'REJECT' ? 'REJECTED' : 'MERGED';
    target.is_unverified = action === 'REJECT';
    target.verification_notes = notes || `Moderated (${action}) by ${adminUser}`;
    target.verified_by = adminUser;
    persistOpsState();

    appendAuditEntry(
      `REPORT_MODERATION_${action}`,
      adminUser,
      target.district,
      `Moderated report ${reportId} -> ${target.status}. Notes: ${target.verification_notes}`
    );

    return NextResponse.json({
      status: 'REPORT_MODERATED',
      report: target,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Moderation failed' }, { status: 400 });
  }
}
