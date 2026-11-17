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
  capacity: number;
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
  action: string;
  admin_user: string;
  district: string;
  details: string;
  timestamp: string;
  ip_address: string;
  previous_hash: string;
  current_hash: string;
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
}

const g = globalThis as unknown as {
  __ukisHmacSecret?: string;
  __ukisOpsState?: PersistedOpsState;
};

function getAuthSecret(): string {
  if (process.env.DMMC_AUTH_SECRET) return process.env.DMMC_AUTH_SECRET;
  if (process.env.JWT_SECRET_KEY) return process.env.JWT_SECRET_KEY;
  if (!g.__ukisHmacSecret) {
    g.__ukisHmacSecret = crypto.randomBytes(32).toString('hex');
  }
  return g.__ukisHmacSecret;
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

export function hashPhone(phone: string): string {
  const clean = phone.trim().replace(/[\s-]/g, '');
  return crypto.createHash('sha256').update(clean).digest('hex');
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

function createInitialState(): PersistedOpsState {
  const nowIso = new Date().toISOString();
  const h0 = sha256Chain('GENESIS_UKIS_P011_AUDIT_CHAIN', 'ISSUED_CAP_ALERT|dmmc_admin|Chamoli');
  const h1 = sha256Chain(h0, 'TRIGGER_CELL_BROADCAST|dmmc_admin|Rudraprayag');
  const h2 = sha256Chain(h1, 'CHAR_DHAM_HALT_DIRECTIVE|dmmc_admin|Pauri Garhwal');

  return {
    checkInsByPhoneHash: {},
    reports: [
      {
        report_id: 'REP-UK-2026-081',
        district: 'Chamoli',
        hazard_type: 'LANDSLIDE_SLOPE_FAILURE',
        hazardType: 'LANDSLIDE_SLOPE_FAILURE',
        category: 'ROAD_BLOCKED',
        description: 'Boulders falling near Sirobagad bypass on NH-58. Road partially blocked on right lane.',
        reporter_name: 'Gram Pradhan Kaleshwar',
        reporter_phone: '+91 98765 43210',
        latitude: 30.252,
        longitude: 78.892,
        lat: 30.252,
        lon: 78.892,
        timestamp: new Date(Date.now() - 1800_000).toISOString(),
        submitted_at: new Date(Date.now() - 1800_000).toISOString(),
        status: 'UNVERIFIED',
        is_unverified: true,
        verification_score: 0.92,
      },
      {
        report_id: 'REP-UK-2026-082',
        district: 'Rudraprayag',
        hazard_type: 'FLASH_FLOOD_GLOF',
        hazardType: 'FLASH_FLOOD_GLOF',
        category: 'RIVER_SURGE',
        description: 'Mandakini water level touching lower bathing ghat steps at Sonprayag. Siren audible.',
        reporter_name: 'Apda Mitra Volunteer',
        reporter_phone: '+91 98765 88214',
        latitude: 30.635,
        longitude: 78.995,
        lat: 30.635,
        lon: 78.995,
        timestamp: new Date(Date.now() - 900_000).toISOString(),
        submitted_at: new Date(Date.now() - 900_000).toISOString(),
        status: 'UNVERIFIED',
        is_unverified: true,
        verification_score: 0.95,
      },
    ],
    shelters: [
      {
        shelter_id: 'UK-SH-CHAM-01',
        name: 'Joshimath GMVN High-Ground Complex',
        district: 'Chamoli',
        capacity: 1200,
        current_occupancy: 340,
        elevation_m: 1950,
        is_live: true,
        contact_person: 'GMVN Manager Joshimath',
        contact_phone: '+91 94120 12345',
        helpline: '01372-252107',
        supplies_status: 'ADEQUATE',
        last_updated: nowIso,
      },
      {
        shelter_id: 'UK-SH-RUDR-01',
        name: 'Guptkashi GIC Inter College Safe Ground',
        district: 'Rudraprayag',
        capacity: 800,
        current_occupancy: 180,
        elevation_m: 1480,
        is_live: true,
        contact_person: 'Principal GIC Guptkashi',
        contact_phone: '+91 94120 54321',
        helpline: '01364-233727',
        supplies_status: 'ADEQUATE',
        last_updated: nowIso,
      },
      {
        shelter_id: 'UK-SH-UTTR-01',
        name: 'Bhatwari Emergency Relief Camp',
        district: 'Uttarkashi',
        capacity: 650,
        current_occupancy: 95,
        elevation_m: 1250,
        is_live: true,
        contact_person: 'Tehsildar Bhatwari',
        contact_phone: '+91 94120 67890',
        helpline: '01374-222722',
        supplies_status: 'ADEQUATE',
        last_updated: nowIso,
      },
      {
        shelter_id: 'UK-SH-PAUR-01',
        name: 'HNB Garhwal University Srinagar Auditorium',
        district: 'Pauri Garhwal',
        capacity: 1500,
        current_occupancy: 220,
        elevation_m: 560,
        is_live: true,
        contact_person: 'Camp Commander SDRF Srinagar',
        contact_phone: '+91 94120 98765',
        helpline: '01368-221840',
        supplies_status: 'ADEQUATE',
        last_updated: nowIso,
      },
      {
        shelter_id: 'UK-SH-NAIN-01',
        name: 'Nainital Club High-Ridge Pavilion',
        district: 'Nainital',
        capacity: 500,
        current_occupancy: 60,
        elevation_m: 2080,
        is_live: true,
        contact_person: 'SDM Nainital Control Room',
        contact_phone: '+91 94120 11223',
        helpline: '05942-231178',
        supplies_status: 'ADEQUATE',
        last_updated: nowIso,
      },
      {
        shelter_id: 'UK-SH-DEHR-01',
        name: 'State Disaster Response Training Camp Shelter',
        district: 'Dehradun',
        capacity: 1200,
        current_occupancy: 145,
        elevation_m: 640,
        is_live: true,
        contact_person: 'SEOC Logistics Wing Dehradun',
        contact_phone: '0135-2710334',
        helpline: '0135-2710334',
        supplies_status: 'ADEQUATE',
        last_updated: nowIso,
      },
    ],
    issuedAlerts: [],
    sensorOverrides: [],
    auditTrail: [
      {
        id: 'AUDIT-LOG-101',
        action: 'ISSUED_CAP_ALERT',
        admin_user: 'dmmc_admin',
        district: 'Chamoli',
        details: 'Issued Flash Flood & GLOF Red Warning identifier IN-UK-DMMC-CHAMOLI-01 to state SEOC.',
        timestamp: new Date(Date.now() - 3600_000).toISOString(),
        ip_address: '10.244.18.2 (State Secretariat VPN)',
        previous_hash: 'GENESIS_UKIS_P011_AUDIT_CHAIN',
        current_hash: h0,
      },
      {
        id: 'AUDIT-LOG-102',
        action: 'TRIGGER_CELL_BROADCAST',
        admin_user: 'dmmc_admin',
        district: 'Rudraprayag',
        details: 'Broadcast 3GPP TS 23.041 Channel 4370 alert to Sonprayag and Gaurikund cells.',
        timestamp: new Date(Date.now() - 7200_000).toISOString(),
        ip_address: '10.244.18.2 (State Secretariat VPN)',
        previous_hash: h0,
        current_hash: h1,
      },
      {
        id: 'AUDIT-LOG-103',
        action: 'CHAR_DHAM_HALT_DIRECTIVE',
        admin_user: 'dmmc_admin',
        district: 'Pauri Garhwal',
        details: 'Issued traffic diversion order at Srinagar barrier for NH-58 Sirobagad sector.',
        timestamp: new Date(Date.now() - 14400_000).toISOString(),
        ip_address: '10.244.18.2 (State Secretariat VPN)',
        previous_hash: h1,
        current_hash: h2,
      },
    ],
    sosDispatches: [],
    userProfiles: {},
    smsSubscribers: {},
    smsDispatches: [],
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
    fs.writeFileSync(storeFile, JSON.stringify(state), 'utf8');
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
  const entry: OpsAuditEntry = {
    id: `AUDIT-LOG-${100 + state.auditTrail.length + 1}`,
    action,
    admin_user: adminUser,
    district,
    details,
    timestamp: new Date().toISOString(),
    ip_address: ipAddress,
    previous_hash: prevHash,
    current_hash: sha256Chain(prevHash, `${action}|${adminUser}|${district}|${details}`),
  };
  state.auditTrail.unshift(entry);
  persistOpsState();
  return entry;
}
