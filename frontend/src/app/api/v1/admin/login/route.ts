import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { appendAuditEntry, signAuthToken } from '@/lib/ops_store';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    const expectedUser = process.env.DMMC_ADMIN_USERNAME || 'dmmc_admin';
    const expectedPass = process.env.DMMC_ADMIN_PASSWORD || 'DMMC_Uk_Gov_2026!';

    const userBuf = Buffer.from(username);
    const expUserBuf = Buffer.from(expectedUser);
    const passBuf = Buffer.from(password);
    const expPassBuf = Buffer.from(expectedPass);

    const userMatch = userBuf.length === expUserBuf.length && crypto.timingSafeEqual(userBuf, expUserBuf);
    const passMatch = passBuf.length === expPassBuf.length && crypto.timingSafeEqual(passBuf, expPassBuf);

    if (userMatch && passMatch) {
      const token = signAuthToken({
        sub: username,
        role: 'ADMIN',
        jurisdiction: 'Uttarakhand State Disaster Mitigation & Management Centre (USDMA)',
      });
      appendAuditEntry(
        'ADMIN_SESSION_LOGIN',
        username,
        'Dehradun SEOC',
        'HMAC-SHA256 signed control room session established.'
      );
      return NextResponse.json({
        success: true,
        access_token: token,
        token_type: 'bearer',
        username,
        role: 'STATE_CONTROL_OFFICER',
        jurisdiction: 'Uttarakhand State Disaster Mitigation & Management Centre',
        issued_at: new Date().toISOString(),
        expires_in: 86400,
      });
    }

    return NextResponse.json(
      { error: 'Invalid administrative credentials for DMMC control room' },
      { status: 401 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Authentication processing error' },
      { status: 500 }
    );
  }
}
