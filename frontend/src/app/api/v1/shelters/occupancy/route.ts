import { NextRequest, NextResponse } from 'next/server';
import { getOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const district = searchParams.get('district');
  const state = getOpsState();

  let shelters = state.shelters;
  if (district && district !== 'ALL') {
    shelters = shelters.filter((s) => s.district.toLowerCase() === district.toLowerCase());
  }

  const totalCapacity = shelters.reduce((acc, s) => acc + s.capacity, 0);
  const totalOccupancy = shelters.reduce((acc, s) => acc + s.current_occupancy, 0);

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    total_shelters: shelters.length,
    total_capacity: totalCapacity,
    total_occupancy: totalOccupancy,
    occupancy_pct: totalCapacity > 0 ? Math.round((totalOccupancy / totalCapacity) * 1000) / 10 : 0,
    shelters,
  });
}
