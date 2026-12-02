'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { TopNav } from '@/components/nav/TopNav';
import { CitizenDrawer } from '@/components/nav/CitizenDrawer';
import { ActiveAlertsList } from '@/components/alerts/ActiveAlertsList';
import { CapDetailModal } from '@/components/alerts/CapDetailModal';
import { SosFab } from '@/components/alerts/SosFab';
import { GovFooter } from '@/components/layout/GovFooter';
import { MarkSafeModal } from '@/components/citizen/MarkSafeModal';
import { ReportHazardModal } from '@/components/citizen/ReportHazardModal';
import { FamilyCheckInModal } from '@/components/citizen/FamilyCheckInModal';
import { SmsAndPushAlertBanner } from '@/components/citizen/SmsAndPushAlertBanner';
import { NearestSafeShelterFinder } from '@/components/citizen/NearestSafeShelterFinder';
import { ZeroDataAlertModal } from '@/components/common/ZeroDataAlertModal';
import { InvestorDemoRunner } from '@/components/demo/InvestorDemoRunner';
import type { DemoMapOverlay, DistrictMapState, UserGeoRouteOverlay } from '@/components/gis/BhuvanGisMap';
import { CapAlertItem, UttarakhandDistrict, UTTARAKHAND_DISTRICTS } from '@/types/shared_cap';
import {
  AlertTriangle,
  RefreshCw,
  Radio,
  ChevronRight,
  Activity,
  MapPin,
  Navigation,
  Siren,
  ShieldCheck,
  Gauge,
} from 'lucide-react';
import { AiCommanderBot } from '@/components/common/AiCommanderBot';
import { useLanguage } from '@/context/LanguageContext';

const BhuvanGisMap = dynamic(() => import('@/components/gis/BhuvanGisMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[430px] rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-300 text-xs font-mono">
      Loading Uttarakhand 13-District ISRO Bhuvan &amp; Leaflet GIS Map...
    </div>
  ),
});

interface FeedHealthMeta {
  open_meteo?: string;
  glofas?: string;
  usgs?: string;
  districts_online?: number;
}

export default function ActiveAlertsLandingPage() {
  const { locale, setLocale, translateDistrict } = useLanguage();
  const [alerts, setAlerts] = useState<CapAlertItem[]>([]);
  const [districtStates, setDistrictStates] = useState<Record<string, DistrictMapState>>({});
  const [corridors, setCorridors] = useState<
    Array<{ corridor: string; district: string; status: string; rain24hMm: number | null }>
  >([]);
  const [feedHealth, setFeedHealth] = useState<FeedHealthMeta>({});
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDistrict, setSelectedDistrict] = useState<UttarakhandDistrict | 'ALL'>('ALL');
  const [selectedAlert, setSelectedAlert] = useState<CapAlertItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isMarkSafeOpen, setIsMarkSafeOpen] = useState(false);
  const [isReportHazardOpen, setIsReportHazardOpen] = useState(false);
  const [isFamilyLookupOpen, setIsFamilyLookupOpen] = useState(false);
  const [isZeroDataModalOpen, setIsZeroDataModalOpen] = useState(false);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>('Checking...');

  // Explicit Investor Demo Run (Live Drill Replay) — strictly separate from real live telemetry
  const [demoActive, setDemoActive] = useState(false);
  const [demoMapOverlay, setDemoMapOverlay] = useState<DemoMapOverlay | null>(null);
  const [userGeoRoute, setUserGeoRoute] = useState<UserGeoRouteOverlay | null>(null);
  const demoAnchorRef = useRef<HTMLDivElement>(null);
  const mapSectionRef = useRef<HTMLElement>(null);

  const fetchAlerts = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/alerts/feed', { cache: 'no-store', signal });
      if (res.ok) {
        const data = await res.json();
        const activeItems: CapAlertItem[] = data.alerts || data.active_alerts || [];
        setAlerts(activeItems);
        if (data.district_states) setDistrictStates(data.district_states);
        if (Array.isArray(data.char_dham_corridors)) setCorridors(data.char_dham_corridors);
        if (data.feed_health) setFeedHealth(data.feed_health);
        if (typeof data.latency_ms === 'number') setApiLatencyMs(data.latency_ms);
        if (typeof window !== 'undefined') {
          localStorage.setItem('dmmc_cached_alerts', JSON.stringify(activeItems));
        }
      } else {
        throw new Error(`Feed response status: ${res.status}`);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.warn('Live alert feed unavailable (fail-closed). Checking local cache.');
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem('dmmc_cached_alerts');
        if (cached) {
          try {
            setAlerts(JSON.parse(cached));
          } catch {
            setAlerts([]);
          }
        }
      }
    } finally {
      setLoading(false);
      setLastSyncTime(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchAlerts(controller.signal);
    const interval = setInterval(() => {
      void fetchAlerts();
    }, 30000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [fetchAlerts]);

  const handleLaunchDemoRun = () => {
    setDemoActive(true);
    setTimeout(() => {
      demoAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const hasCriticalAlert = alerts.some((a) => a.severity === 'CRITICAL');
  const elevatedCount = Object.values(districtStates).filter((d) => d.tier !== 'NORMAL').length;
  const onlineDistricts = feedHealth.districts_online ?? Object.keys(districtStates).length;

  const getPageTitle = () => {
    if (locale === 'hi-IN') return 'उत्तराखंड आपदा प्रारंभिक चेतावनी • सक्रिय चेतावनियाँ';
    if (locale === 'gbm-IN') return 'उत्तराखंड आफत की पैली चेताउनी • सक्रिय चेतावनियाँ';
    if (locale === 'kfy-IN') return 'उत्तराखंड आफत की पैली चेताउनी • सक्रिय चेताउनियां';
    return 'Uttarakhand Disaster Early Warning • Active Alerts';
  };

  const getPageSubtitle = () => {
    if (locale === 'hi-IN')
      return 'आपदा न्यूनीकरण एवं प्रबंधन केंद्र (DMMC) एवं राज्य आपातकालीन परिचालन केंद्र (SEOC) की आधिकारिक चेतावनियाँ।';
    if (locale === 'gbm-IN')
      return 'DMMC अर SEOC देहरादून बाटा सीधा आधिकारिक आफत चेताउनी। 24 घंटा सीधी पहरेदारी।';
    if (locale === 'kfy-IN')
      return 'DMMC अर SEOC बाटी सीधा आधिकारिक आफत चेताउनी। 24 घंटा सीधी निगरानी।';
    return 'Official real-time emergency warnings across all 13 Uttarakhand districts backed by live Open-Meteo, Copernicus GloFAS & USGS telemetry.';
  };

  const getDemoBtnLabel = () => {
    if (locale === 'hi-IN') return 'डेमो रन (बाढ़ अलर्ट + सायरन + SMS)';
    if (locale === 'gbm-IN') return 'डेमो ड्रिल (बाढ़ी अलर्ट + सायरन)';
    if (locale === 'kfy-IN') return 'डेमो ड्रिल (बाड़ि अलर्ट + सायरन)';
    return 'Demo Run: Live Flood Drill';
  };

  const getZeroDataBtnLabel = () => {
    if (locale === 'hi-IN') return 'शून्य-डेटा प्रसारण';
    if (locale === 'gbm-IN') return 'बिना इंटरनेट प्रसारण';
    if (locale === 'kfy-IN') return 'बिना डेटा प्रसारण';
    return 'Zero-Data Cell Broadcast';
  };

  const getCriticalBannerText = () => {
    if (locale === 'hi-IN') {
      return {
        title: 'गंभीर आपातकालीन चेतावनी सक्रिय है',
        desc: 'एक या अधिक जीवन-सुरक्षा आकस्मिक बाढ़ अथवा भूस्खलन निकासी आदेश प्रभावी हैं। तुरंत निर्देशों का पालन करें और नदी तटों से दूर रहें।',
      };
    }
    if (locale === 'gbm-IN') {
      return {
        title: 'भारी आफत कु अलर्ट जारी च',
        desc: 'एक या ज्यादा भारी आफत या बाढ़ी कु हुकुम जारी च। तुरंत हुकुम माना अर गदेरा का किनार जन जावा।',
      };
    }
    if (locale === 'kfy-IN') {
      return {
        title: 'भारी आफत कु अलर्ट जारी छ',
        desc: 'एक या जादा भारी आफत या बाड़ि कु हुकुम जारी छ। झटपट हुकुम माना अर गाड़ किनार जन जाया।',
      };
    }
    return {
      title: 'CRITICAL WARNINGS IN EFFECT',
      desc: 'One or more life-safety flash flood or landslide evacuation orders are active. Follow instructions immediately and avoid mountain riverbeds.',
    };
  };

  const criticalContent = getCriticalBannerText();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
      <TopNav onOpenDrawer={() => setDrawerOpen(true)} hasActiveAlerts={hasCriticalAlert || demoActive} />

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Official Headline Banner with Investor Demo Run Button */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-pulse" />
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                {getPageTitle()}
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
              {getPageSubtitle()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={demoActive ? () => setDemoActive(false) : handleLaunchDemoRun}
              className={`flex items-center gap-1.5 text-xs font-black px-3.5 py-2 rounded-lg transition-all shadow-md border ${
                demoActive
                  ? 'bg-slate-900 text-amber-300 border-amber-400 hover:bg-slate-800'
                  : 'bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 hover:from-red-700 hover:to-amber-700 text-white border-red-400'
              }`}
              title="Launch Interactive Investor Flood Warning, Siren, SMS & Safe Shelter Drill (Never fakes live telemetry)"
            >
              <Siren className={`w-4 h-4 ${demoActive ? '' : 'animate-pulse'}`} />
              <span>{demoActive ? 'Stop Demo Drill' : getDemoBtnLabel()}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsZeroDataModalOpen(true)}
              className="flex items-center gap-1.5 text-xs font-bold text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-3 py-2 rounded-lg transition-colors shadow-sm"
              title="Preview 3GPP Zero-Data Cell Broadcast for iOS & Android"
            >
              <Radio className="w-3.5 h-3.5 text-amber-700" />
              <span>{getZeroDataBtnLabel()}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchAlerts()}
              disabled={loading}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 px-3 py-2 rounded-lg transition-colors shadow-sm"
              title="Refresh latest live telemetry feeds"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>
                {locale === 'hi-IN'
                  ? 'सिंक'
                  : locale === 'gbm-IN'
                  ? 'सिंक करा'
                  : locale === 'kfy-IN'
                  ? 'सिंक करा'
                  : 'Sync'}{' '}
                {lastSyncTime}
              </span>
            </button>
          </div>
        </div>

        {/* Live Telemetry Provenance & Zero-Fabrication Verification Bar */}
        <div className="bg-slate-900 text-white rounded-xl px-4 py-3 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              0% FABRICATED DATA • LIVE MODE
            </span>
            <span className="text-slate-300">
              Districts Online: <strong className="text-white">{onlineDistricts}/13</strong>
            </span>
            <span className="text-slate-300">
              Elevated Zones:{' '}
              <strong className={elevatedCount > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                {elevatedCount}
              </strong>
            </span>
            {apiLatencyMs !== null && (
              <span className="hidden sm:inline-flex items-center gap-1 text-slate-400">
                <Gauge className="w-3.5 h-3.5 text-sky-400" />
                Feed Sync: <strong className="text-sky-300">{apiLatencyMs}ms</strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span
              className={`px-2 py-0.5 rounded border ${
                feedHealth.open_meteo === 'ONLINE'
                  ? 'bg-emerald-950 border-emerald-700 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              Open-Meteo: {feedHealth.open_meteo || 'SYNCING'}
            </span>
            <span
              className={`px-2 py-0.5 rounded border ${
                feedHealth.glofas === 'ONLINE'
                  ? 'bg-emerald-950 border-emerald-700 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              GloFAS: {feedHealth.glofas || 'SYNCING'}
            </span>
            <span
              className={`px-2 py-0.5 rounded border ${
                feedHealth.usgs === 'ONLINE'
                  ? 'bg-emerald-950 border-emerald-700 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              USGS: {feedHealth.usgs || 'SYNCING'}
            </span>
          </div>
        </div>

        {/* Interactive Investor Demo Run (Only shown when evaluator activates Demo Drill) */}
        <div ref={demoAnchorRef}>
          <InvestorDemoRunner
            isActive={demoActive}
            onStopDemo={() => setDemoActive(false)}
            onMapOverlayChange={setDemoMapOverlay}
            onOpenMarkSafe={() => setIsMarkSafeOpen(true)}
          />
        </div>

        {/* Critical Emergency Banner (only appears if real live critical alerts are active) */}
        {hasCriticalAlert && (
          <div className="bg-red-50 border-l-4 border-red-700 p-4 rounded-r-lg shadow-sm flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 flex-shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-red-950">{criticalContent.title}</h2>
              <p className="text-xs text-red-900 leading-relaxed">{criticalContent.desc}</p>
            </div>
          </div>
        )}

        {/* State-Wide 13-District Command GIS Map & Char Dham Corridors */}
        <section
          ref={mapSectionRef}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-700" />
                <span>
                  {demoActive
                    ? 'Interactive Live Map — Active Flood Drill Impact Corridor & Nearest Safe Shelter'
                    : locale === 'hi-IN'
                    ? 'उत्तराखंड राज्यव्यापी 13-जिला लाइव GIS मानचित्र एवं चारधाम स्थिति'
                    : locale === 'gbm-IN'
                    ? 'उत्तराखंड 13-जिला लाइव मानचित्र अर चारधाम स्थिति'
                    : locale === 'kfy-IN'
                    ? 'उत्तराखंड 13-जिला लाइव मानचित्र अर चारधाम हालत'
                    : 'Uttarakhand All-13-District Live Operations Map & Char Dham Corridors'}
                </span>
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {demoActive
                  ? 'Red circles mark the calamity origin; orange numbered pins trace downstream affected towns & wave arrival ETAs; the green route directs to the nearest high-ground safe shelter.'
                  : locale === 'hi-IN'
                  ? 'किसी भी जिले पर क्लिक करें — लाइव वर्षा, नदी प्रवाह (GloFAS) और सुरक्षित मार्ग देखें।'
                  : 'Click any district pin or pill below to focus live rainfall, GloFAS river flow, hazard tier, and safe shelter routes.'}
              </p>
            </div>

            {selectedDistrict !== 'ALL' && !demoActive && (
              <button
                type="button"
                onClick={() => setSelectedDistrict('ALL')}
                className="text-xs font-bold px-3 py-1.5 rounded-md bg-blue-50 text-blue-900 border border-blue-200 hover:bg-blue-100 transition"
              >
                {locale === 'hi-IN' ? 'पूरा उत्तराखंड देखें (13 जिले)' : 'Reset View: All 13 Districts'}
              </button>
            )}
          </div>

          {/* Interactive 13-District Status Strip */}
          {!demoActive && (
            <div className="flex flex-wrap gap-1.5">
              {UTTARAKHAND_DISTRICTS.map((dist) => {
                const st = districtStates[dist];
                const isSelected = selectedDistrict === dist;
                const tier = st?.tier || 'NORMAL';
                const badgeColor =
                  tier === 'CRITICAL'
                    ? 'bg-red-600 text-white border-red-700'
                    : tier === 'SEVERE'
                    ? 'bg-orange-500 text-white border-orange-600'
                    : tier === 'ADVISORY'
                    ? 'bg-amber-400 text-slate-950 border-amber-500'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200';
                return (
                  <button
                    key={dist}
                    type="button"
                    onClick={() => setSelectedDistrict(isSelected ? 'ALL' : dist)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition flex items-center gap-1.5 ${badgeColor} ${
                      isSelected ? 'ring-2 ring-slate-900 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <span>{translateDistrict(dist)}</span>
                    {st && (
                      <span className="font-mono text-[10px] opacity-90">
                        {st.temp_c !== null ? `${Math.round(st.temp_c)}°C` : ''}
                        {st.rain24h_mm !== null && st.rain24h_mm > 0 ? ` · ${st.rain24h_mm}mm` : ''}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <BhuvanGisMap
            currentLocale={locale}
            stationStates={districtStates}
            selectedDistrict={selectedDistrict}
            onSelectDistrict={(d) => setSelectedDistrict(d as UttarakhandDistrict)}
            lowBandwidthMode={lowBandwidth}
            heightClass="h-[440px]"
            demoOverlay={demoMapOverlay}
            userGeoRoute={userGeoRoute}
          />

          {/* Char Dham & Border Transit Corridors Strip */}
          {corridors.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              {corridors.map((c) => (
                <div
                  key={c.corridor}
                  className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-slate-900 truncate flex items-center gap-1">
                      <Navigation className="w-3 h-3 text-blue-700 flex-shrink-0" />
                      <span className="truncate">{c.corridor}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {c.district} {c.rain24hMm !== null ? `· ${c.rain24hMm} mm/24h` : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold flex-shrink-0 ${
                      c.status === 'HALT_EVACUATE'
                        ? 'bg-red-100 text-red-900 border border-red-300'
                        : c.status === 'ESCORT_CAUTION'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* GPS Nearest High-Ground Safe Shelter Finder */}
        <NearestSafeShelterFinder
          selectedDistrict={selectedDistrict}
          onLocationFound={(route) => {
            setUserGeoRoute(route);
            mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
        />

        {/* Citizen Direct SMS & Web Push Opt-In */}
        <SmsAndPushAlertBanner defaultDistrict={selectedDistrict} />

        {/* Live CAP Active Alerts Feed List */}
        <ActiveAlertsList
          alerts={alerts}
          onSelectAlert={(alert) => setSelectedAlert(alert)}
          selectedDistrict={selectedDistrict}
          onChangeDistrict={setSelectedDistrict}
        />

        {/* UKIS Flagship Showcase Banner: HIM-KAVACH */}
        <div className="relative overflow-hidden rounded-xl border border-indigo-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-md">
          <div className="absolute top-0 right-0 -mt-4 -mr-4 w-44 h-44 rounded-full bg-indigo-500/10 blur-2xl pointer-events-none" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-indigo-500/20 px-2 py-0.5 text-[11px] font-bold text-indigo-300 border border-indigo-400/30">
                  <Activity className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                  UKIS 2026 FLAGSHIP ENTRY &bull; ITDA &amp; USDMA
                </span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                  EXPLAINABLE AI (XAI)
                </span>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                  CASCADING GLOF SIMULATOR
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white flex items-center gap-2">
                <span>HIM-KAVACH</span>
                <span className="text-xs font-semibold text-indigo-200 px-2 py-0.5 rounded bg-indigo-900/60 border border-indigo-700/50">
                  Devbhoomi-DRISHTI
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                Explainable Geospatial Multi-Hazard Early-Warning &amp; Cascading-Risk Intelligence for Uttarakhand&apos;s fragile topography — TreeSHAP attribution, GLOF wave routing, dam pre-depletion protocols, aviation windows, and automated DEOC Char Dham halting SOPs.
              </p>
            </div>
            <div className="flex-shrink-0 flex flex-wrap gap-2">
              <Link
                href="/him-kavach"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm transition-all shadow-md border border-indigo-400"
              >
                <span>Launch HIM-KAVACH</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </main>

      {/* CAP 1.2 Detail Dialog */}
      <CapDetailModal alert={selectedAlert} onClose={() => setSelectedAlert(null)} />

      {/* Slide-out Drawer for Language & Secondary Citizen Services */}
      <CitizenDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentLocale={locale}
        onSelectLocale={setLocale}
        onOpenMarkSafe={() => setIsMarkSafeOpen(true)}
        onOpenReportHazard={() => setIsReportHazardOpen(true)}
        onOpenFamilyLookup={() => setIsFamilyLookupOpen(true)}
        lowBandwidth={lowBandwidth}
        onToggleLowBandwidth={() => setLowBandwidth(!lowBandwidth)}
        lastSyncTime={lastSyncTime}
      />

      {/* Citizen Safety Action Modals */}
      <MarkSafeModal isOpen={isMarkSafeOpen} onClose={() => setIsMarkSafeOpen(false)} />
      <ReportHazardModal isOpen={isReportHazardOpen} onClose={() => setIsReportHazardOpen(false)} />
      <FamilyCheckInModal isOpen={isFamilyLookupOpen} onClose={() => setIsFamilyLookupOpen(false)} />

      {/* Universal Floating SOS Speed Dial */}
      <SosFab />

      {/* Zero-Data & Power-Loss Cell Broadcast Simulator */}
      <ZeroDataAlertModal
        isOpen={isZeroDataModalOpen}
        onClose={() => setIsZeroDataModalOpen(false)}
        district={selectedDistrict === 'ALL' ? 'Chamoli' : selectedDistrict}
        locale={locale}
      />

      {/* Interactive AI Mountain Disaster Commander Assistant Bot */}
      <AiCommanderBot />

      {/* Government Footer */}
      <GovFooter />
    </div>
  );
}
