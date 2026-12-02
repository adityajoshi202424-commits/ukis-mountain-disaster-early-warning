'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import type { GovDrillFocus } from '@/components/GovOperationsMap';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  Lock,
  LogOut,
  MessageSquare,
  Navigation,
  PhoneCall,
  Radar,
  Radio,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Waves,
  Wind,
  XCircle,
} from 'lucide-react';

const GovOperationsMap = dynamic(() => import('@/components/GovOperationsMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[450px] rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 font-mono text-xs">
      Loading Uttarakhand 13-District Government Tactical GIS Map...
    </div>
  ),
});

const UTTARAKHAND_DISTRICTS = [
  'Chamoli',
  'Rudraprayag',
  'Uttarkashi',
  'Pithoragarh',
  'Bageshwar',
  'Tehri Garhwal',
  'Pauri Garhwal',
  'Nainital',
  'Dehradun',
  'Almora',
  'Champawat',
  'Haridwar',
  'Udham Singh Nagar',
] as const;

const STATION_BY_DISTRICT: Record<string, string> = {
  Chamoli: 'UK-CHAMOLI-01',
  Rudraprayag: 'UK-RUDRAPRAYAG-02',
  Uttarkashi: 'UK-UTTARKASHI-03',
  'Pauri Garhwal': 'UK-PAURI-04',
  Pithoragarh: 'UK-PITHORAGARH-05',
  'Tehri Garhwal': 'UK-TEHRI-06',
  Nainital: 'UK-NAINITAL-07',
  Dehradun: 'UK-DEHRADUN-08',
  Bageshwar: 'UK-BAGESHWAR-09',
  Almora: 'UK-ALMORA-10',
  Champawat: 'UK-CHAMPAWAT-11',
  Haridwar: 'UK-HARIDWAR-12',
  'Udham Singh Nagar': 'UK-USNAGAR-13',
};

type AdminTab =
  | 'autodetect'
  | 'alerts'
  | 'sms'
  | 'authorities'
  | 'reports'
  | 'shelters'
  | 'infra'
  | 'audit';

export default function UttarakhandGovAdminPortal() {
  // Authentication state (strict ID + password gate; zero prefilled credentials)
  const [token, setToken] = useState<string | null>(null);
  const [officerName, setOfficerName] = useState<string>('');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Connected Public App Bridge Status
  const [bridgeStatus, setBridgeStatus] = useState<{
    connected: boolean;
    public_app_url: string;
    latency_ms?: number;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('autodetect');

  // Tab 1: Early-Warning Auto-Detection & Auto-SMS State
  const [scanData, setScanData] = useState<any | null>(null);
  const [scanning, setScanning] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [autoPushSms, setAutoPushSms] = useState(true);
  const [minAutoTier, setMinAutoTier] = useState<'ADVISORY' | 'SEVERE' | 'CRITICAL'>('SEVERE');
  const [cooldownMin, setCooldownMin] = useState(60);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyNotice, setPolicyNotice] = useState<string | null>(null);
  const [drillDistrict, setDrillDistrict] = useState('Chamoli');
  const [drillHazard, setDrillHazard] = useState('FLASH_FLOOD_CLOUDBURST');
  const [drillPhone, setDrillPhone] = useState('');
  const [runningDrill, setRunningDrill] = useState(false);
  const [drillResult, setDrillResult] = useState<any | null>(null);
  const [mapSelectedDistrict, setMapSelectedDistrict] = useState<string>('ALL');
  const [drillMapFocus, setDrillMapFocus] = useState<GovDrillFocus | null>(null);

  // Tab 2: Official CAP Issuance & Sensor Overrides
  const [capDistricts, setCapDistricts] = useState<string[]>(['Chamoli']);
  const [capHazard, setCapHazard] = useState('FLASH_FLOOD_GLOF');
  const [capSeverity, setCapSeverity] = useState('CRITICAL');
  const [capTitleEn, setCapTitleEn] = useState('');
  const [capInstrEn, setCapInstrEn] = useState('');
  const [capTitleHi, setCapTitleHi] = useState('');
  const [capInstrHi, setCapInstrHi] = useState('');
  const [issuingCap, setIssuingCap] = useState(false);
  const [capNotice, setCapNotice] = useState<string | null>(null);
  const [ovrSensor, setOvrSensor] = useState('UK-CHAMOLI-01');
  const [ovrDistrict, setOvrDistrict] = useState('Chamoli');
  const [ovrAction, setOvrAction] = useState('OVERRIDE_FAULTY');
  const [ovrReason, setOvrReason] = useState('');
  const [ovrNotice, setOvrNotice] = useState<string | null>(null);

  // Tab 3: SMS & 3GPP Cell Broadcast
  const [subscriberStats, setSubscriberStats] = useState<{ total_subscribers: number; by_district?: Record<string, number> }>({
    total_subscribers: 0,
  });
  const [smsDistrict, setSmsDistrict] = useState('Chamoli');
  const [smsPhone, setSmsPhone] = useState('');
  const [smsLang, setSmsLang] = useState('hi');
  const [smsLevel, setSmsLevel] = useState('CRITICAL');
  const [smsNotes, setSmsNotes] = useState('');
  const [smsBusy, setSmsBusy] = useState(false);
  const [smsResp, setSmsResp] = useState<any | null>(null);
  const [massBusy, setMassBusy] = useState(false);
  const [massResp, setMassResp] = useState<any | null>(null);
  const [cbBusy, setCbBusy] = useState(false);
  const [cbResp, setCbResp] = useState<any | null>(null);

  // Tab 4: Authority Calls
  const [callDistrict, setCallDistrict] = useState('Chamoli');
  const [callSeverity, setCallSeverity] = useState('CRITICAL');
  const [callDirective, setCallDirective] = useState('');
  const [callOverridePhone, setCallOverridePhone] = useState('');
  const [authoritiesDir, setAuthoritiesDir] = useState<any[]>([]);
  const [callLogs, setCallLogs] = useState<any[]>([]);
  const [callBusy, setCallBusy] = useState(false);
  const [callResp, setCallResp] = useState<any | null>(null);

  // Tab 5: Citizen Reports Queue
  const [reports, setReports] = useState<any[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);

  // Tab 6: Shelters
  const [shelters, setShelters] = useState<any[]>([]);
  const [sheltersLoading, setSheltersLoading] = useState(false);
  const [shelterDraft, setShelterDraft] = useState<Record<string, { occ: number; live: boolean }>>({});
  const [shelterNotice, setShelterNotice] = useState<string | null>(null);

  // Tab 7: Dams & Aviation
  const [dams, setDams] = useState<any[]>([]);
  const [helipads, setHelipads] = useState<any[]>([]);
  const [infraLoading, setInfraLoading] = useState(false);

  // Tab 8: Adapter Health, Delivery Metrics & Audit Trail
  const [adapters, setAdapters] = useState<any[]>([]);
  const [opsAlerts, setOpsAlerts] = useState<any[]>([]);
  const [deliveryMetrics, setDeliveryMetrics] = useState<any | null>(null);
  const [auditTrail, setAuditTrail] = useState<any[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Restore session from sessionStorage (auto-clears on browser close for gov security)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedToken = sessionStorage.getItem('ukis_gov_admin_token');
    const savedOfficer = sessionStorage.getItem('ukis_gov_admin_user');
    if (savedToken && savedOfficer) {
      setToken(savedToken);
      setOfficerName(savedOfficer);
    }
    fetch('/api/proxy/bridge-status', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setBridgeStatus(d))
      .catch(() => setBridgeStatus({ connected: false, public_app_url: 'Unreachable' }));
  }, []);

  const handleLogout = useCallback(() => {
    setToken(null);
    setOfficerName('');
    setPasswordInput('');
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('ukis_gov_admin_token');
      sessionStorage.removeItem('ukis_gov_admin_user');
    }
  }, []);

  const authFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers || {});
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const res = await fetch(`/api/proxy/v1/${path.replace(/^\/+/, '')}`, {
        ...init,
        headers,
        cache: 'no-store',
      });
      if (res.status === 401 && token) {
        handleLogout();
      }
      return res;
    },
    [token, handleLogout]
  );

  // Officer Login Submission
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/proxy/v1/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || data.error || `Authentication rejected (HTTP ${res.status})`);
      }
      setToken(data.access_token);
      setOfficerName(data.username || usernameInput.trim());
      setPasswordInput('');
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('ukis_gov_admin_token', data.access_token);
        sessionStorage.setItem('ukis_gov_admin_user', data.username || usernameInput.trim());
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to authenticate with SEOC control server.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Loaders per tab
  const loadEarlyDetection = useCallback(async () => {
    setScanning(true);
    try {
      const res = await authFetch('auto-detect/scan');
      if (res.ok) {
        const d = await res.json();
        setScanData(d);
        if (d.config) {
          setAutoEnabled(Boolean(d.config.enabled));
          setAutoPushSms(Boolean(d.config.autoPushSms));
          setMinAutoTier(d.config.minAutoSmsTier || 'SEVERE');
          setCooldownMin(Number(d.config.cooldownMinutes || 60));
        }
      }
    } finally {
      setScanning(false);
    }
  }, [authFetch]);

  const loadSubscribers = useCallback(async () => {
    const res = await authFetch('citizen/sms-subscribe');
    if (res.ok) {
      setSubscriberStats(await res.json());
    }
  }, [authFetch]);

  const loadAuthorities = useCallback(async () => {
    const [dirRes, logRes] = await Promise.all([
      authFetch(`alerts/authorities/directory?district=${encodeURIComponent(callDistrict)}`),
      authFetch('alerts/authorities/call-logs'),
    ]);
    if (dirRes.ok) {
      const d = await dirRes.json();
      setAuthoritiesDir(Array.isArray(d) ? d : d.authorities || d.directory || []);
    }
    if (logRes.ok) {
      const l = await logRes.json();
      setCallLogs(Array.isArray(l) ? l : l.call_logs || []);
    }
  }, [authFetch, callDistrict]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const res = await authFetch('admin/reports/queue');
      if (res.ok) {
        const d = await res.json();
        setReports(d.reports || []);
      }
    } finally {
      setReportsLoading(false);
    }
  }, [authFetch]);

  const loadShelters = useCallback(async () => {
    setSheltersLoading(true);
    try {
      const res = await authFetch('shelters/occupancy');
      if (res.ok) {
        const d = await res.json();
        const list = d.shelters || [];
        setShelters(list);
        const draft: Record<string, { occ: number; live: boolean }> = {};
        for (const s of list) {
          draft[s.shelter_id] = { occ: Number(s.current_occupancy || 0), live: Boolean(s.is_live) };
        }
        setShelterDraft(draft);
      }
    } finally {
      setSheltersLoading(false);
    }
  }, [authFetch]);

  const loadInfra = useCallback(async () => {
    setInfraLoading(true);
    try {
      const [damRes, avRes] = await Promise.all([
        authFetch('dams/telemetry'),
        authFetch('aviation/weather-windows'),
      ]);
      if (damRes.ok) {
        const d = await damRes.json();
        setDams(d.dams || []);
      }
      if (avRes.ok) {
        const a = await avRes.json();
        setHelipads(a.helipads || []);
      }
    } finally {
      setInfraLoading(false);
    }
  }, [authFetch]);

  const loadAuditAndHealth = useCallback(async () => {
    setAuditLoading(true);
    try {
      const [hRes, oRes, mRes, aRes] = await Promise.all([
        authFetch('admin/adapters/health'),
        authFetch('admin/ops/alerts'),
        authFetch('ops/delivery-audit'),
        authFetch('admin/audit-trail?limit=60'),
      ]);
      if (hRes.ok) setAdapters((await hRes.json()).adapters || []);
      if (oRes.ok) setOpsAlerts((await oRes.json()).internal_ops_alerts || []);
      if (mRes.ok) setDeliveryMetrics(await mRes.json());
      if (aRes.ok) setAuditTrail((await aRes.json()).audit_trail || []);
    } finally {
      setAuditLoading(false);
    }
  }, [authFetch]);

  // Auto-load on tab switch + 60s background early-warning polling
  useEffect(() => {
    if (!token) return;
    if (activeTab === 'autodetect') {
      void loadEarlyDetection();
      void loadShelters();
    }
    if (activeTab === 'sms') void loadSubscribers();
    if (activeTab === 'authorities') void loadAuthorities();
    if (activeTab === 'reports') void loadReports();
    if (activeTab === 'shelters') void loadShelters();
    if (activeTab === 'infra') void loadInfra();
    if (activeTab === 'audit') void loadAuditAndHealth();
  }, [
    token,
    activeTab,
    loadEarlyDetection,
    loadSubscribers,
    loadAuthorities,
    loadReports,
    loadShelters,
    loadInfra,
    loadAuditAndHealth,
  ]);

  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => {
      if (activeTab === 'autodetect') void loadEarlyDetection();
    }, 60_000);
    return () => clearInterval(timer);
  }, [token, activeTab, loadEarlyDetection]);

  // Action handlers
  const handleSaveAutoPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    setPolicyNotice(null);
    try {
      const res = await authFetch('auto-detect/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_CONFIG',
          enabled: autoEnabled,
          autoPushSms,
          minAutoSmsTier: minAutoTier,
          cooldownMinutes: cooldownMin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Policy update failed');
      setPolicyNotice('Auto-Detection & Auto-SMS Escalation Policy saved live on public backend.');
    } catch (err: any) {
      setPolicyNotice(`Error: ${err?.message}`);
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleRunScanNow = async () => {
    setScanning(true);
    setPolicyNotice(null);
    try {
      const res = await authFetch('auto-detect/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SCAN_NOW' }),
      });
      if (res.ok) {
        const d = await res.json();
        setScanData(d);
        setPolicyNotice(
          `Live scan completed in ${d.execution_ms}ms — ${d.districts_online}/13 districts online, ${d.elevated_count} elevated, ${d.auto_alerts_published} auto-alerts published, ${d.auto_sms_dispatched} auto-SMS dispatched.`
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const handleRunPipelineDrill = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunningDrill(true);
    setDrillResult(null);
    try {
      const res = await authFetch('auto-detect/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DRILL',
          district: drillDistrict,
          hazard_type: drillHazard,
          test_phone: drillPhone.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setDrillResult(data);
      if (data?.drill_id) {
        setDrillMapFocus({
          district: data.district || drillDistrict,
          hazardType: data.hazard_type || drillHazard,
          drillId: data.drill_id,
          safeShelter: data.safe_shelter || 'USDMA Designated High-Ground Shelter',
        });
      }
      void loadEarlyDetection();
    } finally {
      setRunningDrill(false);
    }
  };

  const handleIssueCap = async (e: React.FormEvent) => {
    e.preventDefault();
    setIssuingCap(true);
    setCapNotice(null);
    try {
      const res = await authFetch('admin/alerts/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hazardType: capHazard,
          severity: capSeverity,
          districts: capDistricts.length ? capDistricts : ['Chamoli'],
          localized: {
            'en-IN': {
              headline: capTitleEn || `USDMA ${capSeverity}: ${capHazard} — ${capDistricts.join(', ')}`,
              instruction: capInstrEn || 'Move immediately to designated high-ground shelters. Dial 112 / 1070.',
            },
            'hi-IN': {
              headline: capTitleHi || `USDMA आपात चेतावनी: ${capDistricts.join(', ')}`,
              instruction: capInstrHi || 'तुरंत सुरक्षित ऊंचे स्थानों पर प्रस्थान करें। सहायता: 112 / 1070।',
            },
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Failed to issue CAP alert');
      setCapNotice(
        `Published ${data.audit?.alert_id || 'CAP Alert'} live to the Public Citizen Website feed!`
      );
      setCapTitleEn('');
      setCapInstrEn('');
      setCapTitleHi('');
      setCapInstrHi('');
    } catch (err: any) {
      setCapNotice(`Error: ${err?.message}`);
    } finally {
      setIssuingCap(false);
    }
  };

  const handleSensorOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setOvrNotice(null);
    const res = await authFetch('admin/alerts/override', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sensor_id: ovrSensor,
        district: ovrDistrict,
        action: ovrAction,
        reason: ovrReason,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setOvrNotice(
      res.ok ? `Override ${data.override_id} logged to SHA-256 Audit Chain.` : `Error: ${data.detail || 'Failed'}`
    );
    if (res.ok) setOvrReason('');
  };

  const handleSingleSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmsBusy(true);
    setSmsResp(null);
    try {
      const res = await authFetch('alerts/send-live-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient_phone: smsPhone,
          district: smsDistrict,
          language: smsLang,
          hazard_level: smsLevel,
          custom_notes: smsNotes || undefined,
        }),
      });
      setSmsResp(await res.json().catch(() => ({})));
    } finally {
      setSmsBusy(false);
    }
  };

  const handleMassSms = async () => {
    setMassBusy(true);
    setMassResp(null);
    try {
      const res = await authFetch('admin/alerts/broadcast-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          district: smsDistrict,
          hazard_level: smsLevel,
          custom_notes: smsNotes || undefined,
        }),
      });
      setMassResp(await res.json().catch(() => ({})));
    } finally {
      setMassBusy(false);
    }
  };

  const handleCellBroadcast = async () => {
    setCbBusy(true);
    setCbResp(null);
    try {
      const res = await authFetch('alerts/mobile-broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          district: smsDistrict,
          hazardType: 'FLASH_FLOOD_GLOF',
          severity: smsLevel,
        }),
      });
      setCbResp(await res.json().catch(() => ({})));
    } finally {
      setCbBusy(false);
    }
  };

  const handleDispatchCalls = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallBusy(true);
    setCallResp(null);
    try {
      const res = await authFetch('alerts/call-authorities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          station_id: STATION_BY_DISTRICT[callDistrict] || 'UK-CHAMOLI-01',
          district: callDistrict,
          severity: callSeverity,
          custom_directive: callDirective || undefined,
          recipient_override_phone: callOverridePhone.trim() || undefined,
        }),
      });
      setCallResp(await res.json().catch(() => ({})));
      void loadAuthorities();
    } finally {
      setCallBusy(false);
    }
  };

  const handleModerateReport = async (reportId: string, action: 'APPROVE' | 'REJECT' | 'MERGE') => {
    await authFetch(`admin/reports/${encodeURIComponent(reportId)}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, notes: `${action} via Uttarakhand Gov Admin Portal` }),
    });
    void loadReports();
  };

  const handleSaveShelter = async (shelterId: string) => {
    setShelterNotice(null);
    const d = shelterDraft[shelterId];
    if (!d) return;
    const res = await authFetch('admin/shelters/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shelter_id: shelterId,
        current_occupancy: d.occ,
        is_live: d.live,
      }),
    });
    if (res.ok) {
      setShelterNotice(`Shelter ${shelterId} updated live on Public Website (/shelters).`);
      void loadShelters();
    }
  };

  // =========================================================================
  // 1. RESTRICTED GOVERNMENT AUTHENTICATOR GATE (OFFICER ID + PASSWORD)
  // =========================================================================
  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-slate-950 via-red-950/70 to-slate-950 px-6 py-5 border-b border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-red-600/20 border border-red-500/50 text-red-300 text-[10px] font-mono font-bold uppercase">
                  <Shield className="w-3.5 h-3.5" />
                  RESTRICTED GOVT PORTAL
                </span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                    bridgeStatus?.connected
                      ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                      : 'bg-amber-950 text-amber-300 border-amber-700'
                  }`}
                >
                  {bridgeStatus?.connected ? `PUBLIC API LIVE (${bridgeStatus.latency_ms}ms)` : 'CHECKING LINK...'}
                </span>
              </div>
              <h1 className="text-lg font-black text-white tracking-tight">
                उत्तराखंड शासन • USDMA SEOC Command
              </h1>
              <p className="text-xs text-slate-300">
                Government of Uttarakhand — State Emergency Operations Centre Administrative Portal
              </p>
            </div>

            <form onSubmit={handleLogin} className="p-6 space-y-4">
              {authError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-950/80 border border-red-700 text-red-200 text-xs flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="gov-officer-id" className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Officer ID / Staff Username
                </label>
                <input
                  id="gov-officer-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Enter authorized USDMA officer ID"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="gov-officer-pass" className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                  Operations Password
                </label>
                <input
                  id="gov-officer-pass"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter operations password"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-r from-red-700 to-amber-600 hover:from-red-600 hover:to-amber-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-lg disabled:opacity-50"
              >
                <Lock className="w-4 h-4" />
                <span>{authLoading ? 'Verifying HMAC Credentials...' : 'Authenticate SEOC Officer'}</span>
              </button>

              <div className="pt-3 border-t border-slate-800 space-y-1.5 text-[11px] text-slate-400">
                <div className="font-semibold text-slate-300">
                  Authorized Government of Uttarakhand Personnel Only
                </div>
                <p className="leading-relaxed">
                  All commands, CAP warnings, SMS fan-outs, and shelter edits are signed with HMAC-SHA256 tokens and written to the tamper-evident SHA-256 audit ledger under Section 51, Disaster Management Act 2005.
                </p>
                {bridgeStatus?.public_app_url && (
                  <div className="font-mono text-[10px] text-slate-500 truncate">
                    Connected Public App: {bridgeStatus.public_app_url}
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. AUTHENTICATED GOVERNMENT OF UTTARAKHAND COMMAND PORTAL
  // =========================================================================
  const evals = scanData?.evaluations || [];
  const tierColor = (tier: string) => {
    if (tier === 'CRITICAL') return 'bg-red-600 text-white border-red-400';
    if (tier === 'SEVERE') return 'bg-orange-600 text-white border-orange-400';
    if (tier === 'ADVISORY') return 'bg-amber-500 text-slate-950 border-amber-300';
    if (tier === 'EARLY_WATCH') return 'bg-sky-600 text-white border-sky-400';
    return 'bg-emerald-950 text-emerald-300 border-emerald-700';
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ElementType }> = [
    { id: 'autodetect', label: '1. Early-Detect & Auto-SMS', icon: Radar },
    { id: 'alerts', label: '2. CAP Alerts & Overrides', icon: AlertOctagon },
    { id: 'sms', label: '3. SMS & Cell Broadcast', icon: MessageSquare },
    { id: 'authorities', label: '4. Authority Calls', icon: PhoneCall },
    { id: 'reports', label: '5. Citizen Reports', icon: ShieldAlert },
    { id: 'shelters', label: '6. Shelters (13 Districts)', icon: Building2 },
    { id: 'infra', label: '7. Dams & Aviation', icon: Waves },
    { id: 'audit', label: '8. Health & Audit Ledger', icon: FileText },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808]" />

      {/* Sovereign Government Command Header */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 sm:px-6 py-3 shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-red-700 to-amber-600 flex items-center justify-center font-black text-white text-sm border border-amber-300/50 shadow">
              UK
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider">
                  Government of Uttarakhand &bull; USDMA SEOC
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700">
                  ADMIN PORTAL (SEPARATE SITE)
                </span>
              </div>
              <h1 className="text-sm sm:text-base font-black text-white">
                State Disaster Early-Warning, Auto-SMS &amp; Operations Control Center
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {bridgeStatus?.public_app_url && (
              <a
                href={bridgeStatus.public_app_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-mono text-[11px]"
              >
                <span className={`w-2 h-2 rounded-full ${bridgeStatus.connected ? 'bg-emerald-400' : 'bg-red-500'}`} />
                <span>Public Site Synced</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <span className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 font-mono text-[11px] text-amber-300">
              Officer: <strong>{officerName}</strong>
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-900/70 hover:bg-red-800 border border-red-700 text-white font-bold text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 overflow-x-auto">
        <div className="max-w-7xl mx-auto flex items-center gap-1.5 py-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition border ${
                  active
                    ? 'bg-red-700 text-white border-red-500 shadow'
                    : 'bg-slate-950/60 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
        {/* TAB 1: EARLY DETECTION & AUTO-SMS ENGINE */}
        {activeTab === 'autodetect' && (
          <div className="space-y-5">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Radar className="w-5 h-5 text-emerald-400 animate-pulse" />
                  <h2 className="text-base sm:text-lg font-black text-white">
                    Automated Early-Warning Detector &amp; Auto-SMS Engine (All 13 Districts)
                  </h2>
                </div>
                <p className="text-xs text-slate-400 max-w-3xl">
                  Continuously evaluates 48h antecedent rain + next-6h/24h predictive rainfall (Open-Meteo), 3-day river surge ratios (Copernicus GloFAS), Infinite-Slope Factor of Safety (FoS), GLOF 0°C isotherm elevation, and USGS Himalayan seismicity. Automatically publishes CAP alerts to the Public Website and pushes localized vernacular SMS when real thresholds breach.
                </p>
              </div>

              <button
                type="button"
                onClick={handleRunScanNow}
                disabled={scanning}
                className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs inline-flex items-center gap-2 transition shadow disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
                <span>{scanning ? 'Scanning 13 Districts...' : 'Run Live Early-Detection Scan Now'}</span>
              </button>
            </div>

            {policyNotice && (
              <div className="p-3 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-xs font-mono">
                ✓ {policyNotice}
              </div>
            )}

            {/* Live Uttarakhand 13-District Government Tactical GIS Map */}
            <GovOperationsMap
              evaluations={evals}
              shelters={shelters}
              nearestQuake={scanData?.nearest_quake || null}
              selectedDistrict={mapSelectedDistrict}
              onSelectDistrict={(d) => {
                setMapSelectedDistrict(d);
                if (d !== 'ALL') {
                  setDrillDistrict(d);
                  setSmsDistrict(d);
                  setCallDistrict(d);
                }
              }}
              drillFocus={drillMapFocus}
              onClearDrillFocus={() => setDrillMapFocus(null)}
              heightClass="h-[450px]"
            />

            {/* Policy Configuration + Authorized Pipeline Drill Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Auto-SMS Policy Form */}
              <form
                onSubmit={handleSaveAutoPolicy}
                className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                  <Sliders className="w-4 h-4" />
                  <span>Automatic Detection &amp; Auto-SMS Escalation Policy</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer">
                    <span className="font-bold text-slate-200">Auto-Detect Hazards</span>
                    <input
                      type="checkbox"
                      checked={autoEnabled}
                      onChange={(e) => setAutoEnabled(e.target.checked)}
                      className="w-4 h-4"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer">
                    <span className="font-bold text-slate-200">Auto-Push Vernacular SMS</span>
                    <input
                      type="checkbox"
                      checked={autoPushSms}
                      onChange={(e) => setAutoPushSms(e.target.checked)}
                      className="w-4 h-4"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-slate-400 font-semibold">Auto-SMS Trigger Tier</label>
                    <select
                      value={minAutoTier}
                      onChange={(e) => setMinAutoTier(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
                    >
                      <option value="ADVISORY">ADVISORY &amp; above (Earliest Pre-Warning)</option>
                      <option value="SEVERE">SEVERE &amp; CRITICAL (Recommended)</option>
                      <option value="CRITICAL">CRITICAL Only</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-slate-400 font-semibold">Cooldown Window (mins)</label>
                    <input
                      type="number"
                      min={5}
                      max={720}
                      value={cooldownMin}
                      onChange={(e) => setCooldownMin(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingPolicy}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs transition"
                >
                  {savingPolicy ? 'Saving...' : 'Save Live Auto-Escalation Policy'}
                </button>
              </form>

              {/* Authorized Early-Detection & Auto-SMS Pipeline Drill */}
              <form
                onSubmit={handleRunPipelineDrill}
                className="lg:col-span-6 bg-slate-900 border border-amber-600/50 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Radio className="w-4 h-4" />
                    <span>Authorized Early-Detection &amp; Auto-SMS Drill</span>
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700">
                    SAFE DRILL TAG
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Verifies live end-to-end Admin → Public Backend → Vernacular SMS fan-out without faking real sensor telemetry.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <select
                    value={drillDistrict}
                    onChange={(e) => setDrillDistrict(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
                  >
                    {UTTARAKHAND_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={drillHazard}
                    onChange={(e) => setDrillHazard(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
                  >
                    <option value="FLASH_FLOOD_CLOUDBURST">Flash Flood / Cloudburst</option>
                    <option value="MOUNTAIN_LANDSLIDE">Mountain Landslide</option>
                    <option value="GLOF_THERMAL_BREACH">Glacial Lake (GLOF)</option>
                  </select>
                  <input
                    type="tel"
                    value={drillPhone}
                    onChange={(e) => setDrillPhone(e.target.value)}
                    placeholder="Optional +91 test phone"
                    className="px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>

                <button
                  type="submit"
                  disabled={runningDrill}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition"
                >
                  {runningDrill ? 'Executing Pipeline Drill...' : 'Execute Early-Warning SMS Drill'}
                </button>

                {drillResult && (
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-emerald-700 text-[11px] space-y-1 font-mono">
                    <div className="text-emerald-300 font-bold">
                      ✓ Drill {drillResult.drill_id} Complete — {drillResult.district} ({drillResult.deliveries?.length || 0} recipient(s))
                    </div>
                    <div className="text-slate-300">Shelter: {drillResult.safe_shelter}</div>
                    {drillResult.sample_previews?.hi && (
                      <div className="text-amber-200 font-sans text-[11px]">HI SMS: {drillResult.sample_previews.hi}</div>
                    )}
                    {drillResult.sms_native_uri && (
                      <a href={drillResult.sms_native_uri} className="text-sky-400 underline block">
                        Open Native Phone SMS Payload →
                      </a>
                    )}
                  </div>
                )}
              </form>
            </div>

            {/* Live 13-District Early-Detection Precursor Radar Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-white">
                  Live 13-District Predictive Precursor Matrix (0% Fabrication)
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  Last Scan: {scanData?.scanned_at ? new Date(scanData.scanned_at).toLocaleTimeString('en-IN') : 'Pending'} &bull;{' '}
                  {scanData?.districts_online ?? 0}/13 Online
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3">District / Basin</th>
                      <th className="py-2.5 px-3">Early Tier</th>
                      <th className="py-2.5 px-3">Primary Hazard</th>
                      <th className="py-2.5 px-3">Next 6h / 24h Rain</th>
                      <th className="py-2.5 px-3">Soil &amp; Slope FoS</th>
                      <th className="py-2.5 px-3">GloFAS Surge</th>
                      <th className="py-2.5 px-3">Lead</th>
                      <th className="py-2.5 px-3">Early Signals</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {evals.map((ev: any) => (
                      <tr key={ev.station_id} className="hover:bg-slate-800/40">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-white">{ev.district}</div>
                          <div className="text-[10px] text-slate-400">{ev.river_basin} ({ev.elevation_m}m)</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${tierColor(ev.early_tier)}`}>
                            {ev.early_tier}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-200">
                          {String(ev.primary_hazard).replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          <span className="text-sky-300 font-bold">{ev.metrics?.forecast_next6h_mm ?? '--'}mm</span>
                          <span className="text-slate-500"> / </span>
                          <span className="text-slate-300">{ev.metrics?.forecast_next24h_mm ?? '--'}mm</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          <span>{ev.metrics?.soil_moist_pct ?? '--'}%</span>
                          <span className="text-slate-500"> · FoS </span>
                          <span className={ev.slope_factor_of_safety !== null && ev.slope_factor_of_safety < 1.2 ? 'text-amber-300 font-bold' : 'text-emerald-300'}>
                            {ev.slope_factor_of_safety ?? '--'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          {ev.metrics?.glofas_current_m3_s ?? '--'} → {ev.metrics?.glofas_peak3d_m3_s ?? '--'} m³/s
                          {ev.glofas_surge_ratio ? ` (${ev.glofas_surge_ratio}x)` : ''}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-amber-300 font-bold">{ev.lead_time_hours}h</td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-300 max-w-xs">
                          {ev.early_signals?.length ? ev.early_signals.join('; ') : 'Basin sensors nominal'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Auto-Detection & Drill Dispatches */}
            {scanData?.recent_detections?.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                  Recent Automated Early-Warning &amp; Drill Dispatches
                </h3>
                <div className="space-y-1.5 text-xs font-mono">
                  {scanData.recent_detections.slice(0, 8).map((d: any) => (
                    <div
                      key={d.detection_id}
                      className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="text-amber-300 font-bold">{d.detection_id}</span> &bull;{' '}
                        <strong className="text-white">{d.district}</strong> ({d.hazard_type}) —{' '}
                        <span className="text-slate-400 font-sans">{d.trigger_reason}</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                        {d.carrier_status} ({d.auto_sms_sent_count} SMS)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: OFFICIAL CAP ALERT ISSUANCE & SENSOR OVERRIDES */}
        {activeTab === 'alerts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleIssueCap}
              className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-black text-white">
                  Publish Official CAP v1.2 Warning to Public Citizen Website
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Alerts issued here are immediately synced into the Public Application&apos;s live `/api/v1/alerts/feed`.
                </p>
              </div>

              {capNotice && (
                <div className="p-3 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-xs font-mono">
                  {capNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-slate-300 font-bold">Hazard Type</label>
                  <select
                    value={capHazard}
                    onChange={(e) => setCapHazard(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="FLASH_FLOOD_GLOF">Flash Flood / GLOF</option>
                    <option value="LANDSLIDE_SLOPE_FAILURE">Mountain Landslide</option>
                    <option value="CLOUDBURST_SEVERE_STORM">Cloudburst / Severe Storm</option>
                    <option value="EARTHQUAKE_SEISMIC">Seismic / Rockfall</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-slate-300 font-bold">NDMA Severity Tier</label>
                  <select
                    value={capSeverity}
                    onChange={(e) => setCapSeverity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  >
                    <option value="CRITICAL">CRITICAL (Red — Immediate Evacuation)</option>
                    <option value="SEVERE">SEVERE (Orange — Watch &amp; Halt)</option>
                    <option value="ADVISORY">ADVISORY (Yellow — Caution)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Target Districts ({capDistricts.length} selected)</label>
                <div className="flex flex-wrap gap-1.5">
                  {UTTARAKHAND_DISTRICTS.map((d) => {
                    const sel = capDistricts.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setCapDistricts((prev) =>
                            prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                          )
                        }
                        className={`px-2.5 py-1 rounded text-[11px] font-bold border ${
                          sel
                            ? 'bg-red-600 text-white border-red-400'
                            : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  value={capTitleEn}
                  onChange={(e) => setCapTitleEn(e.target.value)}
                  placeholder="English Headline (optional override)"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
                <input
                  type="text"
                  value={capTitleHi}
                  onChange={(e) => setCapTitleHi(e.target.value)}
                  placeholder="हिन्दी शीर्षक (वैकल्पिक)"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
                <textarea
                  rows={2}
                  value={capInstrEn}
                  onChange={(e) => setCapInstrEn(e.target.value)}
                  placeholder="English Evacuation Instruction & Safe Shelter"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
                <textarea
                  rows={2}
                  value={capInstrHi}
                  onChange={(e) => setCapInstrHi(e.target.value)}
                  placeholder="हिन्दी निकासी निर्देश एवं सुरक्षित आश्रय"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <button
                type="submit"
                disabled={issuingCap}
                className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase tracking-wider inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>{issuingCap ? 'Publishing to Public App...' : 'Issue Official CAP Alert Live'}</span>
              </button>
            </form>

            {/* Sensor Fault Override */}
            <form
              onSubmit={handleSensorOverride}
              className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h2 className="text-base font-black text-white">Sensor Override &amp; False-Alarm Quarantine</h2>
              <p className="text-xs text-slate-400">
                Flag malfunctioning mountain river gauges or tiltmeters with mandatory logged justification.
              </p>
              {ovrNotice && (
                <div className="p-2.5 rounded-lg bg-slate-950 border border-amber-700 text-amber-200 text-xs font-mono">
                  {ovrNotice}
                </div>
              )}
              <select
                value={ovrDistrict}
                onChange={(e) => {
                  setOvrDistrict(e.target.value);
                  setOvrSensor(STATION_BY_DISTRICT[e.target.value] || 'UK-CHAMOLI-01');
                }}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              >
                {UTTARAKHAND_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d} ({STATION_BY_DISTRICT[d]})
                  </option>
                ))}
              </select>
              <select
                value={ovrAction}
                onChange={(e) => setOvrAction(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              >
                <option value="OVERRIDE_FAULTY">Mark Sensor Faulty (Suppress False Alarm)</option>
                <option value="CALIBRATION_HOLD">Place Under Field Calibration</option>
                <option value="RESTORE_ACTIVE">Restore Active Telemetry</option>
              </select>
              <textarea
                required
                rows={3}
                value={ovrReason}
                onChange={(e) => setOvrReason(e.target.value)}
                placeholder="Mandatory technical justification for SHA-256 audit ledger..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
              >
                Record Sensor Override
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: VERNACULAR SMS & ZERO-DATA CELL BROADCAST */}
        {activeTab === 'sms' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleSingleSms}
              className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h2 className="text-base font-black text-white">Direct Vernacular SMS Push (6 Languages)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="tel"
                  required
                  value={smsPhone}
                  onChange={(e) => setSmsPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
                <select
                  value={smsDistrict}
                  onChange={(e) => setSmsDistrict(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  {UTTARAKHAND_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={smsLang}
                  onChange={(e) => setSmsLang(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="gar">गढ़वाली (Garhwali)</option>
                  <option value="kum">कुमाऊँनी (Kumaoni)</option>
                  <option value="jau">जौनसारी (Jaunsari)</option>
                  <option value="sa">संस्कृतम् (Sanskrit)</option>
                  <option value="en">English</option>
                </select>
                <select
                  value={smsLevel}
                  onChange={(e) => setSmsLevel(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="SEVERE">SEVERE</option>
                  <option value="ADVISORY">ADVISORY</option>
                </select>
              </div>
              <input
                type="text"
                value={smsNotes}
                onChange={(e) => setSmsNotes(e.target.value)}
                placeholder="Optional officer directive note..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
              <button
                type="submit"
                disabled={smsBusy}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-black text-xs"
              >
                {smsBusy ? 'Dispatching...' : 'Send Vernacular SMS'}
              </button>
              {smsResp && (
                <div className="p-3 rounded-lg bg-slate-950 border border-slate-700 text-xs space-y-1 font-mono">
                  <div className="text-emerald-300 font-bold">{smsResp.carrier_dispatch_status || smsResp.status}</div>
                  <div className="text-slate-200 font-sans">{smsResp.alert_text}</div>
                  {smsResp.sms_native_uri && (
                    <a href={smsResp.sms_native_uri} className="text-amber-300 underline block">
                      Launch Native SMS App →
                    </a>
                  )}
                </div>
              )}
            </form>

            <div className="lg:col-span-6 space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black text-white">Mass District Subscriber SMS Fan-Out</h2>
                  <span className="px-2.5 py-1 rounded bg-emerald-950 border border-emerald-700 text-emerald-300 font-mono text-xs font-bold">
                    {subscriberStats.total_subscribers} Registered Citizens
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Pushes SMS in each citizen&apos;s own registered local language to every DPDP-encrypted subscriber enrolled from the Public Website in <strong>{smsDistrict}</strong>.
                </p>
                <button
                  type="button"
                  onClick={handleMassSms}
                  disabled={massBusy}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black text-xs"
                >
                  {massBusy ? 'Broadcasting...' : `Broadcast SMS to All ${smsDistrict} Subscribers`}
                </button>
                {massResp && (
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono space-y-1">
                    <div className="text-amber-300 font-bold">
                      {massResp.status} — Matched: {massResp.total_matched ?? 0}, Carrier Delivered: {massResp.live_dispatched ?? 0}
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-slate-900 border border-amber-700/50 rounded-xl p-5 space-y-3">
                <h2 className="text-base font-black text-amber-300">
                  3GPP TS 23.041 Zero-Data Cell Broadcast (Channel 4370)
                </h2>
                <p className="text-xs text-slate-400">
                  Broadcasts RF emergency alerts via local BTS towers to iOS/Android handsets even with 0 KB mobile data and grid power blackout.
                </p>
                <button
                  type="button"
                  onClick={handleCellBroadcast}
                  disabled={cbBusy}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
                >
                  {cbBusy ? 'Transmitting...' : `Trigger 3GPP Cell Broadcast (${smsDistrict})`}
                </button>
                {cbResp && (
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-emerald-700 text-xs font-mono text-emerald-300">
                    ✓ {cbResp.broadcast_id} — Channel {cbResp.telecom_spec?.active_channel} ({cbResp.status})
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: AUTHORITY VOICE CALL ESCALATION */}
        {activeTab === 'authorities' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={handleDispatchCalls}
                className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3"
              >
                <h2 className="text-base font-black text-white">Automated Authority Voice Call Escalation</h2>
                <select
                  value={callDistrict}
                  onChange={(e) => setCallDistrict(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {UTTARAKHAND_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={callSeverity}
                  onChange={(e) => setCallSeverity(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="CRITICAL">CRITICAL (Red — Immediate DM/SDRF Call)</option>
                  <option value="SEVERE">SEVERE (Orange — Readiness Call)</option>
                </select>
                <input
                  type="tel"
                  value={callOverridePhone}
                  onChange={(e) => setCallOverridePhone(e.target.value)}
                  placeholder="Optional officer phone override"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                />
                <textarea
                  rows={2}
                  value={callDirective}
                  onChange={(e) => setCallDirective(e.target.value)}
                  placeholder="Spoken bilingual voice directive..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={callBusy}
                  className="w-full py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black text-xs"
                >
                  {callBusy ? 'Initiating Escalation...' : 'Dispatch Automated Voice Calls'}
                </button>
                {callResp && (
                  <div className="p-2.5 rounded-lg bg-slate-950 border border-emerald-700 text-xs font-mono text-emerald-300">
                    {callResp.status}: {callResp.calls_initiated ?? 0} call record(s) logged.
                  </div>
                )}
              </form>

              <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                  Outbound Authority Call Detail Records ({callLogs.length})
                </h3>
                {callLogs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 bg-slate-950 rounded-lg border border-slate-800">
                    No authority calls dispatched yet in this session (zero fabricated CDRs).
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {callLogs.map((c: any) => (
                      <div key={c.call_id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                        <div className="flex justify-between font-mono">
                          <strong className="text-white">{c.officer_name || c.recipient_name} ({c.agency})</strong>
                          <span className="text-amber-300">{c.call_status || c.status}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">{c.target_phone} &bull; {new Date(c.dispatched_at || c.timestamp).toLocaleString('en-IN')}</div>
                      </div>
                    ))}
                  </div>
                )}
                {authoritiesDir.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
                    Loaded {authoritiesDir.length} registered command contacts for {callDistrict}.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: CITIZEN REPORTS MODERATION */}
        {activeTab === 'reports' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-white">
                Crowdsourced Field Hazard Reports Queue (Live from Public Website)
              </h2>
              <button
                type="button"
                onClick={() => void loadReports()}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold"
              >
                {reportsLoading ? 'Loading...' : 'Refresh Queue'}
              </button>
            </div>
            {reports.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 bg-slate-950 rounded-lg border border-slate-800">
                No pending citizen hazard reports submitted yet (zero fabricated field reports). Submit a report on the Public Website to see it appear here live.
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((r: any) => (
                  <div key={r.report_id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-amber-300 font-bold">{r.report_id}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-white font-bold">{r.district}</span>
                        <span className="px-2 py-0.5 rounded bg-blue-950 text-blue-300 font-mono text-[10px]">{r.status}</span>
                      </div>
                      <p className="text-slate-200">{r.description}</p>
                      <div className="text-[11px] text-slate-400 font-mono">
                        Reporter: {r.reporter_name || 'Citizen'} ({r.reporter_phone || 'REDACTED'})
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleModerateReport(r.report_id, 'APPROVE')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateReport(r.report_id, 'REJECT')}
                        className="px-3 py-1.5 rounded-lg bg-red-800 hover:bg-red-700 text-white font-bold text-xs inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: LIVE 13-DISTRICT SHELTER OCCUPANCY MANAGER */}
        {activeTab === 'shelters' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-white">
                  13-District Evacuation Shelter Occupancy Manager (Live Public Sync)
                </h2>
                <p className="text-xs text-slate-400">
                  Any occupancy or live-status change saved here immediately updates the Public Website&apos;s `/shelters` directory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadShelters()}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold"
              >
                {sheltersLoading ? 'Refreshing...' : 'Refresh Shelters'}
              </button>
            </div>
            {shelterNotice && (
              <div className="p-2.5 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-200 text-xs font-mono">
                ✓ {shelterNotice}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {shelters.map((s: any) => {
                const draft = shelterDraft[s.shelter_id] || { occ: s.current_occupancy, live: s.is_live };
                return (
                  <div key={s.shelter_id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="font-bold text-white">{s.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {s.district} &bull; {s.elevation_m}m ASL &bull; Cap {s.capacity}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${draft.live ? 'bg-emerald-900 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                        {draft.live ? 'LIVE' : 'STANDBY'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={s.capacity}
                        value={draft.occ}
                        onChange={(e) =>
                          setShelterDraft((prev) => ({
                            ...prev,
                            [s.shelter_id]: { ...draft, occ: Number(e.target.value) },
                          }))
                        }
                        className="w-24 px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                      />
                      <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.live}
                          onChange={(e) =>
                            setShelterDraft((prev) => ({
                              ...prev,
                              [s.shelter_id]: { ...draft, live: e.target.checked },
                            }))
                          }
                        />
                        <span>Active</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleSaveShelter(s.shelter_id)}
                        className="ml-auto px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 7: DAMS & RESCUE AVIATION WINDOWS */}
        {activeTab === 'infra' && (
          <div className="space-y-5">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Wind className="w-4 h-4 text-sky-400" />
                  <span>Rescue Helicopter VFR Weather Windows (IAF / SDRF — True m/s → Knots)</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void loadInfra()}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                >
                  {infraLoading ? 'Loading...' : 'Refresh'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {helipads.map((h: any) => (
                  <div key={h.helipadId} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1.5">
                    <div className="flex justify-between items-center">
                      <strong className="text-white">{h.name}</strong>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                          h.flightStatus === 'SAFE_TO_FLY'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                            : h.flightStatus === 'MARGINAL'
                            ? 'bg-amber-950 text-amber-300 border border-amber-700'
                            : 'bg-red-950 text-red-300 border border-red-700'
                        }`}
                      >
                        {h.flightStatus}
                      </span>
                    </div>
                    <div className="text-slate-400 font-mono text-[11px]">
                      Wind: {h.windSpeedKnots ?? '--'} kt &bull; 0°C Isotherm: {h.freezingLevelM ?? '--'}m
                    </div>
                    <div className="text-slate-300 text-[11px]">{h.currentWindow}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <Navigation className="w-4 h-4 text-teal-400" />
                <span>Hydroelectric Dam &amp; Barrage Inflow Telemetry (GloFAS Live)</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {dams.map((dam: any) => (
                  <div key={dam.damId} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                    <div className="font-bold text-white">{dam.name}</div>
                    <div className="text-teal-400 font-mono text-[11px]">{dam.river} &bull; {dam.district}</div>
                    <div className="text-slate-300 font-mono text-[11px]">
                      Inflow: <strong>{dam.inflowM3s ?? 'DATA UNAVAILABLE'} m³/s</strong> &bull; FRL: {dam.fullReservoirLevelM}m
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: ADAPTER HEALTH, DELIVERY METRICS & SHA-256 AUDIT LEDGER */}
        {activeTab === 'audit' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center font-mono">
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">TOTAL DISPATCHES</div>
                <div className="text-2xl font-black text-white mt-1">{deliveryMetrics?.total_dispatches ?? 0}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">SMS QUEUED / LIVE</div>
                <div className="text-2xl font-black text-emerald-400 mt-1">
                  {deliveryMetrics?.total_sms_queued ?? 0} / {deliveryMetrics?.total_sms_delivered ?? 0}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">CELL BROADCASTS</div>
                <div className="text-2xl font-black text-amber-400 mt-1">{deliveryMetrics?.cell_broadcasts_count ?? 0}</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
                <div className="text-[10px] text-slate-400">REGISTERED SUBSCRIBERS</div>
                <div className="text-2xl font-black text-sky-400 mt-1">{deliveryMetrics?.registered_subscribers ?? 0}</div>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>Live Telemetry Adapter Health</span>
                </h3>
                <button
                  type="button"
                  onClick={() => void loadAuditAndHealth()}
                  className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                >
                  {auditLoading ? 'Checking...' : 'Re-Probe'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {adapters.map((a: any) => (
                  <div key={a.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
                    <div className="flex justify-between items-center gap-2">
                      <strong className="text-white truncate">{a.name}</strong>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                          a.status === 'HEALTHY'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                            : 'bg-amber-950 text-amber-300 border border-amber-700'
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">{a.coverage}</div>
                  </div>
                ))}
              </div>
              {opsAlerts.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  {opsAlerts.map((oa: any) => (
                    <div key={oa.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
                      <strong className="text-amber-300">[{oa.level}] {oa.title}:</strong> {oa.message}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>SHA-256 Tamper-Evident Administrative Audit Ledger</span>
              </h3>
              <div className="space-y-1.5 max-h-96 overflow-y-auto font-mono text-[11px]">
                {auditTrail.map((entry: any) => (
                  <div key={entry.id || entry.audit_id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-amber-300 font-bold">
                        {entry.action} &bull; {entry.admin_user} ({entry.district})
                      </span>
                      <span className="text-slate-500">{new Date(entry.timestamp).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="text-slate-300 font-sans text-xs">{entry.details}</div>
                    <div className="text-[10px] text-slate-500 truncate">SHA-256: {entry.current_hash}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
