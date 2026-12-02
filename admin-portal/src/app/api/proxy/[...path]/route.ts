import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function getUpstreamBaseUrl(): string {
  const configured = (
    process.env.UKIS_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_PUBLIC_APP_URL ||
    (process.env.NODE_ENV === 'development'
      ? 'http://localhost:3000'
      : 'https://frontend-rosy-phi-23.vercel.app')
  ).trim();
  return configured.replace(/\/+$/, '');
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> | { path: string[] } }
) {
  const resolved = 'then' in context.params ? await context.params : context.params;
  const segments = resolved.path || [];

  // Special bridge health probe for Admin header telemetry badge
  if (segments.length === 1 && segments[0] === 'bridge-status') {
    const base = getUpstreamBaseUrl();
    const t0 = Date.now();
    try {
      const res = await fetch(`${base}/api/v1/alerts/feed`, {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      return NextResponse.json({
        connected: res.ok,
        status_code: res.status,
        public_app_url: base,
        latency_ms: Date.now() - t0,
        checked_at: new Date().toISOString(),
      });
    } catch (err: any) {
      return NextResponse.json(
        {
          connected: false,
          public_app_url: base,
          latency_ms: Date.now() - t0,
          error: err?.message || 'Public UKIS API unreachable',
        },
        { status: 502 }
      );
    }
  }

  // Strict SSRF allowlist: ONLY allow /v1/... API paths with safe path segments
  if (
    segments.length < 2 ||
    segments[0] !== 'v1' ||
    segments.some((seg) => !seg || seg.includes('..') || seg.includes('\\') || seg.includes('@'))
  ) {
    return NextResponse.json(
      { detail: 'Blocked proxy path: only /api/v1/* endpoints are permitted.' },
      { status: 400 }
    );
  }

  const upstreamBase = getUpstreamBaseUrl();
  const incomingUrl = new URL(req.url);
  const targetUrl = `${upstreamBase}/api/${segments.join('/')}${incomingUrl.search}`;

  const forwardHeaders = new Headers();
  const contentType = req.headers.get('content-type');
  if (contentType) forwardHeaders.set('content-type', contentType);
  const authHeader = req.headers.get('authorization');
  if (authHeader) forwardHeaders.set('authorization', authHeader);
  forwardHeaders.set('x-ukis-admin-bridge', 'uttarakhand-gov-seoc-portal');

  const t0 = Date.now();
  try {
    const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
    const bodyText = hasBody ? await req.text() : undefined;

    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: bodyText,
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    const respText = await upstreamRes.text();
    const outHeaders = new Headers();
    outHeaders.set(
      'content-type',
      upstreamRes.headers.get('content-type') || 'application/json'
    );
    outHeaders.set('cache-control', 'no-store, must-revalidate');
    outHeaders.set('x-ukis-bridge-latency-ms', String(Date.now() - t0));
    outHeaders.set('x-ukis-upstream-origin', upstreamBase);

    return new NextResponse(respText, {
      status: upstreamRes.status,
      headers: outHeaders,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        detail: `Unable to reach linked Public UKIS API (${upstreamBase}): ${err?.message || 'Network timeout'}`,
        upstream_url: upstreamBase,
      },
      { status: 502 }
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
