/**
 * Shared Serverless Operational State & HMAC-SHA256 Token Authority for UKIS P-011 Next.js APIs.
 *
 * Provides consistent operational state across standalone Next.js API routes (Vercel / local fallback):
 * - HMAC-SHA256 signed session tokens with expiration checks
 * - DPDP Act 2023 SHA-256 blinded phone hashing for citizen safety check-ins
 * - Crowdsourced hazard report moderation queue & state updates
 * - Live shelter occupancy state
 * - Manual CAP alert issuance & sensor threshold overrides
 * - Citizen SOS dispatch logging
 * - SHA-256 chained administrative audit trail
 */

import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { MOUNTAIN_STATIONS } from './mountain_stations';

export interface SignedTokenClaims {
  sub: string;
  role: string;
  clearanceLevel?: number;
  jurisdiction?: string;
  iat: number;
  exp: number;
}

export interface OpsCheckInRecord {
  checkin_id: string;
  phone_hash: string;
  status: string;
  district: string;
  lat?: number;
  lon?: number;
  message: string;
  timestamp: string;
  linked_contacts: string[];
}

export interface OpsHazardReport {
  report_id: string;
  reporter_phone_hash?: string;
  reporter_name?: string;
  reporter_phone?: string;
  district: string;
  hazard_type: string;
  hazardType?: string;
  category?: string;
  description: string;
  latitude: number;
  longitude: number;
  lat?: number;
  lon?: number;
  timestamp: string;
  submitted_at?: string;
  status: string;
  is_unverified: boolean;
  verification_score?: number;
  verification_notes?: string;
  verified_by?: string;
}

export interface OpsShelterRecord {
  shelter_id: string;
  name: string;
  district: string;
  address: string;
  lat: number;
  lon: number;
  capacity: number;
  capacity_total: number;
  current_occupancy: number;
  elevation_m: number;
  is_live: boolean;
  contact_person: string;
  contact_phone: string;
  helpline: string;
  supplies_status: string;
  last_updated: string;
}

export interface OpsAuditEntry {
  id: string;
  audit_id: string;
  action: string;
  action_type: string;
  admin_user: string;
  district: string;
  target_id: string;
  details: string;
  timestamp: string;
  ip_address: string;
  previous_hash: string;
  current_hash: string;
}

export interface OpsAuthorityCallRecord {
  call_id: string;
  officer_name: string;
  recipient_name: string;
  agency: string;
  designation: string;
  district: string;
  target_phone: string;
  phone_number: string;
  call_status: string;
  status: string;
  severity_tier: string;
  call_channel: string;
  spoken_briefing: string;
  dispatched_at: string;
  timestamp: string;
}

export interface OpsAlertItem {
  id: string;
  district: string;
  severity: string;
  hazard_type: string;
  headline: string;
  instruction: string;
  issued_by: string;
  issued_at: string;
  status: string;
}

export interface OpsSosRecord {
  dispatch_id: string;
  phone_hash: string;
  district: string;
  lat: number;
  lon: number;
  nearest_shelter: string;
  created_at: string;
  status: string;
}

export interface OpsSmsSubscriber {
  subscriber_id: string;
  phone_hash: string;
  encrypted_phone: string;
  masked_phone: string;
  district: string;
  locale: string;
  web_push_enabled: boolean;
  registered_at: string;
  retention_expiry_iso: string;
}

export interface OpsSmsDispatchRecord {
  dispatch_id: string;
  district: string;
  language: string;
  recipients_count: number;
  carrier_status: string;
  dispatched_at: string;
}

export interface AutoDetectConfig {
  enabled: boolean;
  autoPushSms: boolean;
  minAutoSmsTier: 'ADVISORY' | 'SEVERE' | 'CRITICAL';
  cooldownMinutes: number;
  lastScanAt: string | null;
  lastTriggeredCount: number;
}

export interface AutoDetectionLogEntry {
  detection_id: string;
  district: string;
  hazard_type: string;
  early_tier: 'NORMAL' | 'EARLY_WATCH' | 'ADVISORY' | 'SEVERE' | 'CRITICAL';
  lead_time_hours: number;
  trigger_reason: string;
  auto_alert_published: boolean;
  auto_sms_sent_count: number;
  carrier_status: string;
  detected_at: string;
  is_drill?: boolean;
}

interface PersistedOpsState {
  checkInsByPhoneHash: Record<string, OpsCheckInRecord[]>;
  reports: OpsHazardReport[];
  shelters: OpsShelterRecord[];
  issuedAlerts: OpsAlertItem[];
  sensorOverrides: Array<{
    override_id: string;
    station_id: string;
    district: string;
    override_tier: string;
    reason: string;
    admin_user: string;
    timestamp: string;
  }>;
  auditTrail: OpsAuditEntry[];
  sosDispatches: OpsSosRecord[];
  userProfiles: Record<string, { locale: string; district: string; phone_hash?: string; updated_at: string }>;
  smsSubscribers: Record<string, OpsSmsSubscriber>;
  smsDispatches: OpsSmsDispatchRecord[];
  authorityCallLogs: OpsAuthorityCallRecord[];
  cellBroadcastCount: number;
  autoDetectConfig: AutoDetectConfig;
  autoDetectionLogs: AutoDetectionLogEntry[];
  autoAlertCooldownByKey: Record<string, number>;
}

const g = globalThis as unknown as {
  __ukisHmacSecret?: string;
  __ukisOpsState?: PersistedOpsState;
  __ukisRateLimits?: Map<string, number[]>;
};

const rateLimitStore: Map<string, number[]> =
  g.__ukisRateLimits ?? (g.__ukisRateLimits = new Map());

export function checkRateLimit(key: string, maxRequests = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  if (rateLimitStore.size > 4000) {
    rateLimitStore.forEach((stamps, k) => {
      if (!stamps.length || stamps[stamps.length - 1] <= cutoff) {
        rateLimitStore.delete(k);
      }
    });
  }
  const recent = (rateLimitStore.get(key) || []).filter((t) => t > cutoff);
  if (recent.length >= maxRequests) {
    rateLimitStore.set(key, recent);
    return false;
  }
  recent.push(now);
  rateLimitStore.set(key, recent);
  return true;
}

function getAuthSecret(): string {
  if (process.env.DMMC_AUTH_SECRET) return process.env.DMMC_AUTH_SECRET;
  if (process.env.JWT_SECRET_KEY) return process.env.JWT_SECRET_KEY;
  if (process.env.VERCEL_PROJECT_ID) {
    return crypto
      .createHash('sha256')
      .update(`ukis-p011-ephemeral:${process.env.VERCEL_PROJECT_ID}:${process.env.VERCEL_ORG_ID || 'local'}`)
      .digest('hex');
  }
  if (!g.__ukisHmacSecret) {
    g.__ukisHmacSecret = crypto.randomBytes(32).toString('hex');
  }
  return g.__ukisHmacSecret;
}

export function requireAdminClaims(authHeader: string | null): SignedTokenClaims | null {
  const token = extractBearerToken(authHeader);
  const claims = verifyAuthToken(token);
  if (!claims || claims.role !== 'ADMIN') return null;
  return claims;
}

export function signAuthToken(
  claims: Omit<SignedTokenClaims, 'iat' | 'exp'>,
  ttlSeconds = 86400
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullClaims: SignedTokenClaims = {
    ...claims,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(fullClaims)).toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAuthToken(token: string | null | undefined): SignedTokenClaims | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedTokenClaims;
    if (!claims.exp || Math.floor(Date.now() / 1000) > claims.exp) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function normalizePhoneKey(phone: string): string {
  const cleaned = phone.trim().replace(/[\s()-]/g, '');
  if (!cleaned) return '';
  if (!cleaned.startsWith('+') && /^\d{10}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  return cleaned;
}

export function hashPhone(phone: string): string {
  const normalized = normalizePhoneKey(phone);
  return crypto
    .createHmac('sha256', `dpdp-phone-salt:${getAuthSecret()}`)
    .update(normalized)
    .digest('hex');
}

export function maskPhoneNumber(phone?: string): string {
  if (!phone) return 'REDACTED';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '******';
  return `+91 ******${digits.slice(-4)}`;
}

function deriveAesKey(): Buffer {
  return crypto.createHash('sha256').update(getAuthSecret()).digest();
}

export function encryptPhoneForSms(plainPhone: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(), iv);
  const enc = Buffer.concat([cipher.update(plainPhone, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptPhoneForSms(payload: string): string {
  try {
    const [ivStr, tagStr, encStr] = payload.split('.');
    if (!ivStr || !tagStr || !encStr) return '';
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      deriveAesKey(),
      Buffer.from(ivStr, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(tagStr, 'base64url'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(encStr, 'base64url')),
      decipher.final(),
    ]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
}

function getStoreFilePath(): string {
  return process.env.UKIS_OPS_STORE_PATH || path.join(os.tmpdir(), 'ukis_ops_store.json');
}

function sha256Chain(prevHash: string, payload: string): string {
  return crypto.createHash('sha256').update(`${prevHash}|${payload}`).digest('hex');
}

function buildCanonicalShelters(nowIso: string): OpsShelterRecord[] {
  return Object.entries(MOUNTAIN_STATIONS).map(([stationId, stn]) => {
    const capMatch = stn.shelter.match(/Cap:\s*(\d+)/i);
    const elevMatch = stn.shelter.match(/Elev:\s*(\d+)/i);
    const capacity = capMatch ? parseInt(capMatch[1], 10) : 600;
    const elevationM = elevMatch ? parseInt(elevMatch[1], 10) : stn.elev + 40;
    const cleanName = stn.shelter.split('(')[0].trim();

    return {
      shelter_id: `UK-SH-${stationId.replace('UK-', '')}`,
      name: cleanName,
      district: stn.district,
      address: `${stn.name}, ${stn.district} (${stn.evacRoute})`,
      lat: Number((stn.lat + 0.012).toFixed(4)),
      lon: Number((stn.lon + 0.012).toFixed(4)),
      capacity,
      capacity_total: capacity,
      current_occupancy: 0,
      elevation_m: elevationM,
      is_live: false,
      contact_person: `DDMA ${stn.district} Relief Desk`,
      contact_phone: '1077',
      helpline: '1077',
      supplies_status: 'STANDBY_READY',
      last_updated: nowIso,
    };
  });
}

function createInitialState(): PersistedOpsState {
  const nowIso = new Date().toISOString();
  const genesisPayload = 'SYSTEM_GENESIS_BOOT|system|Uttarakhand|UKIS P-011 Zero-Fabrication Operational Store initialized (13 districts)';
  const h0 = sha256Chain('GENESIS_UKIS_P011_AUDIT_CHAIN', genesisPayload);

  return {
    checkInsByPhoneHash: {},
    reports: [],
    shelters: buildCanonicalShelters(nowIso),
    issuedAlerts: [],
    sensorOverrides: [],
    auditTrail: [
      {
        id: 'AUDIT-LOG-100',
        audit_id: 'AUDIT-LOG-100',
        action: 'SYSTEM_GENESIS_BOOT',
        action_type: 'SYSTEM_GENESIS_BOOT',
        admin_user: 'system',
        district: 'Uttarakhand',
        target_id: 'ALL_13_DISTRICTS',
        details: 'UKIS P-011 Zero-Fabrication Operational Store initialized (13 districts).',
        timestamp: nowIso,
        ip_address: 'USDMA SEOC Runtime',
        previous_hash: 'GENESIS_UKIS_P011_AUDIT_CHAIN',
        current_hash: h0,
      },
    ],
    sosDispatches: [],
    userProfiles: {},
    smsSubscribers: {},
    smsDispatches: [],
    authorityCallLogs: [],
    cellBroadcastCount: 0,
    autoDetectConfig: {
      enabled: true,
      autoPushSms: true,
      minAutoSmsTier: 'SEVERE',
      cooldownMinutes: 60,
      lastScanAt: null,
      lastTriggeredCount: 0,
    },
    autoDetectionLogs: [],
    autoAlertCooldownByKey: {},
  };
}

export function getOpsState(): PersistedOpsState {
  if (!g.__ukisOpsState) {
    try {
      const storeFile = getStoreFilePath();
      if (fs.existsSync(storeFile)) {
        const parsed = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
        if (parsed && Array.isArray(parsed.shelters) && Array.isArray(parsed.auditTrail)) {
          parsed.smsSubscribers = parsed.smsSubscribers || {};
          parsed.smsDispatches = parsed.smsDispatches || [];
          parsed.authorityCallLogs = parsed.authorityCallLogs || [];
          parsed.cellBroadcastCount = typeof parsed.cellBroadcastCount === 'number' ? parsed.cellBroadcastCount : 0;
          parsed.autoDetectConfig = parsed.autoDetectConfig || {
            enabled: true,
            autoPushSms: true,
            minAutoSmsTier: 'SEVERE',
            cooldownMinutes: 60,
            lastScanAt: null,
            lastTriggeredCount: 0,
          };
          parsed.autoDetectionLogs = Array.isArray(parsed.autoDetectionLogs) ? parsed.autoDetectionLogs : [];
          parsed.autoAlertCooldownByKey = parsed.autoAlertCooldownByKey || {};
          if (parsed.shelters.length < 13 || typeof parsed.shelters[0]?.lat !== 'number') {
            parsed.shelters = buildCanonicalShelters(new Date().toISOString());
          }
          g.__ukisOpsState = parsed as PersistedOpsState;
          return g.__ukisOpsState;
        }
      }
    } catch {
      // Fallback safely to initialized in-memory state if temp disk unavailable
    }
    g.__ukisOpsState = createInitialState();
  }
  return g.__ukisOpsState;
}

export function persistOpsState(): void {
  const state = getOpsState();
  try {
    const storeFile = getStoreFilePath();
    const tmpFile = `${storeFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state), 'utf8');
    fs.renameSync(tmpFile, storeFile);
  } catch {
    // Non-fatal in read-only edge runtimes
  }
}

export function appendAuditEntry(
  action: string,
  adminUser: string,
  district: string,
  details: string,
  ipAddress = 'USDMA SEOC Portal'
): OpsAuditEntry {
  const state = getOpsState();
  const prevHash = state.auditTrail[0]?.current_hash || 'GENESIS_UKIS_P011_AUDIT_CHAIN';
  const entryId = `AUDIT-LOG-${100 + state.auditTrail.length + 1}`;
  const entry: OpsAuditEntry = {
    id: entryId,
    audit_id: entryId,
    action,
    action_type: action,
    admin_user: adminUser,
    district,
    target_id: district,
    details,
    timestamp: new Date().toISOString(),
    ip_address: ipAddress,
    previous_hash: prevHash,
    current_hash: sha256Chain(prevHash, `${action}|${adminUser}|${district}|${details}`),
  };
  state.auditTrail.unshift(entry);
  if (state.auditTrail.length > 500) {
    state.auditTrail = state.auditTrail.slice(0, 500);
  }
  persistOpsState();
  return entry;
}
