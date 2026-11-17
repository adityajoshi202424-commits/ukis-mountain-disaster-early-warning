import { NextRequest, NextResponse } from 'next/server';
import { getOpsState, hashPhone, OpsHazardReport, persistOpsState } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

const UK_BBOX = { minLat: 28.5, maxLat: 31.6, minLon: 77.4, maxLon: 81.2 };

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const district = String(body?.district || 'Chamoli').trim();
    const phone = String(body?.reporter_phone || '+910000000000').trim();
    const hazardType = String(body?.hazardType || body?.hazard_type || 'LANDSLIDE_SLOPE_FAILURE');
    const category = String(body?.category || 'LANDSLIDE_OBSERVED');
    const description = String(body?.description || body?.landmark || '').trim();
    const lat = Number(body?.lat ?? body?.latitude ?? 30.5526);
    const lon = Number(body?.lon ?? body?.longitude ?? 79.5632);

    if (!description || description.length < 5) {
      return NextResponse.json({ detail: 'Please provide a clear hazard description (min 5 chars).' }, { status: 400 });
    }

    if (
      Number.isNaN(lat) ||
      Number.isNaN(lon) ||
      lat < UK_BBOX.minLat ||
      lat > UK_BBOX.maxLat ||
      lon < UK_BBOX.minLon ||
      lon > UK_BBOX.maxLon
    ) {
      return NextResponse.json(
        { detail: `Report coordinates (${lat}, ${lon}) fall outside Uttarakhand bounding box.` },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const reportId = `RPT-${Date.now()}-${district.slice(0, 3).toUpperCase()}`;
    const report: OpsHazardReport = {
      report_id: reportId,
      reporter_phone_hash: hashPhone(phone),
      district,
      hazard_type: hazardType,
      hazardType,
      category,
      description,
      latitude: lat,
      longitude: lon,
      lat,
      lon,
      timestamp: nowIso,
      submitted_at: nowIso,
      status: 'UNVERIFIED',
      is_unverified: true,
      verification_score: 0.78,
    };

    const state = getOpsState();
    state.reports.unshift(report);
    persistOpsState();

    return NextResponse.json({
      status: 'REPORT_SUBMITTED',
      disclaimer: 'All citizen reports remain flagged UNVERIFIED until approved by DMMC staff.',
      report,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message || 'Report submission failed' }, { status: 400 });
  }
}
