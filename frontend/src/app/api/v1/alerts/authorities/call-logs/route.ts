import { NextResponse } from 'next/server';
import { getOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = getOpsState();
  return NextResponse.json(state.authorityCallLogs);
}
