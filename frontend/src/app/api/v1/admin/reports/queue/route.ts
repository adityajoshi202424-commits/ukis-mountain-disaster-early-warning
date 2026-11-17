import { NextRequest, NextResponse } from 'next/server';
import { getOpsState } from '@/lib/ops_store';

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

  return NextResponse.json({
    count: reports.length,
    reports,
  });
}
