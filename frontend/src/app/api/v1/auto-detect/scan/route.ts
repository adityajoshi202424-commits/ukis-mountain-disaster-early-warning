import { NextRequest, NextResponse } from 'next/server';
import {
  runAuthorizedPipelineDrill,
  runEarlyWarningScan,
} from '@/lib/auto_early_warning';
import {
  appendAuditEntry,
  getOpsState,
  persistOpsState,
  requireAdminClaims,
} from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/auto-detect/scan
 * Returns live 13-district early-detection precursor scan + auto-SMS rules + recent auto dispatches.
 * Also invoked by Vercel Cron (`x-vercel-cron: 1`) for scheduled unattended detection & auto-SMS push.
 */
export async function GET(req: NextRequest) {
  const isCron =
    req.headers.get('x-vercel-cron') === '1' ||
    (process.env.CRON_SECRET &&
      req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`);

  const result = await runEarlyWarningScan({
    triggerAutoDispatch: true,
    actor: isCron ? 'vercel_cron_watchdog' : 'ukis_live_early_detector',
  });

  return NextResponse.json(result);
}

/**
 * POST /api/v1/auto-detect/scan
 * Admin-authenticated endpoint to:
 * - action="SCAN_NOW": run immediate live early-detection + auto-SMS push
 * - action="UPDATE_CONFIG": update auto-detection / auto-SMS threshold & cooldown settings
 * - action="DRILL": run an explicit `[UKIS DRILL]` end-to-end early-detection + SMS pipeline verification
 */
export async function POST(req: NextRequest) {
  const claims = requireAdminClaims(req.headers.get('authorization'));
  if (!claims) {
    return NextResponse.json(
      { detail: 'Valid USDMA Government Admin Bearer token required' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'SCAN_NOW').toUpperCase();

    if (action === 'UPDATE_CONFIG') {
      const state = getOpsState();
      if (typeof body.enabled === 'boolean') {
        state.autoDetectConfig.enabled = body.enabled;
      }
      if (typeof body.autoPushSms === 'boolean') {
        state.autoDetectConfig.autoPushSms = body.autoPushSms;
      }
      if (['ADVISORY', 'SEVERE', 'CRITICAL'].includes(String(body.minAutoSmsTier || ''))) {
        state.autoDetectConfig.minAutoSmsTier = body.minAutoSmsTier;
      }
      const cooldown = Number(body.cooldownMinutes);
      if (Number.isFinite(cooldown) && cooldown >= 5 && cooldown <= 720) {
        state.autoDetectConfig.cooldownMinutes = Math.round(cooldown);
      }
      persistOpsState();

      appendAuditEntry(
        'AUTO_DETECT_POLICY_UPDATED',
        claims.sub,
        'Uttarakhand (All 13 Districts)',
        `enabled=${state.autoDetectConfig.enabled}, autoPushSms=${state.autoDetectConfig.autoPushSms}, minTier=${state.autoDetectConfig.minAutoSmsTier}, cooldown=${state.autoDetectConfig.cooldownMinutes}m`
      );

      return NextResponse.json({
        status: 'CONFIG_UPDATED',
        config: state.autoDetectConfig,
      });
    }

    if (action === 'DRILL') {
      const drillRes = await runAuthorizedPipelineDrill({
        district: String(body?.district || 'Chamoli'),
        hazardType: String(body?.hazard_type || 'FLASH_FLOOD_CLOUDBURST'),
        actor: claims.sub,
        optionalTestPhone: body?.test_phone ? String(body.test_phone) : undefined,
      });
      return NextResponse.json(drillRes);
    }

    const scanRes = await runEarlyWarningScan({
      triggerAutoDispatch: true,
      actor: claims.sub,
    });
    return NextResponse.json(scanRes);
  } catch (err: any) {
    return NextResponse.json(
      { detail: err?.message || 'Early-detection action failed' },
      { status: 400 }
    );
  }
}
