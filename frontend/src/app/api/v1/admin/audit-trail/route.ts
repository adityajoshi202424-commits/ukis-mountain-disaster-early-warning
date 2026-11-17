import { NextRequest, NextResponse } from 'next/server';
import { getOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const adminUser = searchParams.get('admin_user');
  const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '50', 10)));

  let trail = getOpsState().auditTrail;
  if (adminUser) {
    trail = trail.filter((a) => a.admin_user.toLowerCase() === adminUser.toLowerCase());
  }

  const sliced = trail.slice(0, limit);
  return NextResponse.json({
    count: sliced.length,
    audit_trail: sliced,
  });
}
