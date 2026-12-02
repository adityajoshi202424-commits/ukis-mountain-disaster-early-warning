import { NextRequest, NextResponse } from 'next/server';
import { getOpsState, maskPhoneNumber } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get('status');
  const districtFilter = searchParams.get('district');

  let reports = getOpsState().reports;
  if (statusFilter) {
    reports = reports.filter((r) => r.status.toUpperCase() === statusFilter.toUpperCase());
  }
  if (districtFilter && districtFilter !== 'ALL') {
    reports = reports.filter((r) => r.district.toLowerCase() === districtFilter.toLowerCase());
  }

  const sanitized = reports.map((r) => ({
    ...r,
    reporter_phone: r.reporter_phone ? maskPhoneNumber(r.reporter_phone) : undefined,
  }));

  return NextResponse.json({
    count: sanitized.length,
    reports: sanitized,
  });
}
