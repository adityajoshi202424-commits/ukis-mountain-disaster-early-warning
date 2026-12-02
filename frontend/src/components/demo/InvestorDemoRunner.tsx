'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageSquare,
  Navigation,
  PhoneCall,
  Play,
  Radio,
  RotateCcw,
  Send,
  ShieldCheck,
  Siren,
  Square,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { INVESTOR_DEMO_SCENARIOS, type DemoScenario } from '@/lib/demo_scenarios';
import type { DemoMapOverlay } from '@/components/gis/BhuvanGisMap';
import { useLanguage } from '@/context/LanguageContext';

interface InvestorDemoRunnerProps {
  isActive: boolean;
  onStopDemo: () => void;
  onMapOverlayChange: (overlay: DemoMapOverlay | null) => void;
  onOpenMarkSafe: () => void;
}

const STAGES = [
  { num: 1, label: 'Origin Detected', short: 'Calamity Origin' },
  { num: 2, label: 'Affected Zones', short: 'Impact Corridor' },
  { num: 3, label: 'Alert & Siren', short: 'CAP + Audio Siren' },
  { num: 4, label: 'SMS & Cell Push', short: 'Vernacular SMS' },
  { num: 5, label: 'Safe Shelter', short: 'Nearest Safe Place' },
];

export function InvestorDemoRunner({
  isActive,
  onStopDemo,
  onMapOverlayChange,
  onOpenMarkSafe,
}: InvestorDemoRunnerProps) {
  const { locale, setLocale } = useLanguage();
  const [scenarioId, setScenarioId] = useState<string>(INVESTOR_DEMO_SCENARIOS[0].id);
  const [stage, setStage] = useState<number>(1);
  const [autoPlay, setAutoPlay] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [sirenPlaying, setSirenPlaying] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);

  // Real optional drill SMS tester
  const [testPhone, setTestPhone] = useState<string>('');
  const [sendingSms, setSendingSms] = useState<boolean>(false);
  const [smsDispatchResp, setSmsDispatchResp] = useState<any | null>(null);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sirenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scenario: DemoScenario =
    INVESTOR_DEMO_SCENARIOS.find((s) => s.id === scenarioId) || INVESTOR_DEMO_SCENARIOS[0];

  const stopAudio = useCallback(() => {
    if (sirenTimerRef.current) {
      clearTimeout(sirenTimerRef.current);
      sirenTimerRef.current = null;
    }
    setSirenPlaying(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  // Authentic Web Audio API Indian CAP / Civil Defense Dual-Tone Klaxon (853Hz + 960Hz)
  const playWarningSirenAndVoice = useCallback(
    async (withVoice = true) => {
      if (isMuted || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;

        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sawtooth';
        osc2.type = 'sine';

        // 3 urgent emergency attention pulses (853Hz + 960Hz EAS / CAP dual tone)
        for (let i = 0; i < 3; i++) {
          const t = now + i * 0.65;
          osc1.frequency.setValueAtTime(853, t);
          osc2.frequency.setValueAtTime(960, t);
          osc1.frequency.exponentialRampToValueAtTime(1080, t + 0.25);
          osc2.frequency.exponentialRampToValueAtTime(1180, t + 0.25);
          osc1.frequency.exponentialRampToValueAtTime(853, t + 0.5);
          osc2.frequency.exponentialRampToValueAtTime(960, t + 0.5);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.11, t + 0.04);
          gain.gain.setValueAtTime(0.11, t + 0.48);
          gain.gain.linearRampToValueAtTime(0.001, t + 0.56);
        }

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 2.0);
        osc2.stop(now + 2.0);

        setSirenPlaying(true);
        if (sirenTimerRef.current) clearTimeout(sirenTimerRef.current);
        sirenTimerRef.current = setTimeout(() => {
          setSirenPlaying(false);
          if (withVoice && voiceEnabled && 'speechSynthesis' in window) {
            try {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(
                scenario.voiceByLocale[locale] || scenario.voiceByLocale['en-IN']
              );
              utter.lang = locale === 'en-IN' ? 'en-IN' : 'hi-IN';
              utter.rate = 1.02;
              utter.pitch = 1.0;
              window.speechSynthesis.speak(utter);
            } catch {}
          }
        }, 2050);
      } catch (err) {
        console.warn('Demo audio error:', err);
      }
    },
    [isMuted, voiceEnabled, scenario, locale]
  );

  // Sync map overlay with active stage & scenario
  useEffect(() => {
    if (!isActive) {
      onMapOverlayChange(null);
      stopAudio();
      return;
    }

    onMapOverlayChange({
      scenarioId: scenario.id,
      stage,
      origin: scenario.origin,
      impactPolygon: scenario.impactPolygon,
      wavePath: scenario.wavePath,
      affectedAreas: scenario.affectedAreas,
      safeShelter: scenario.safeShelter,
      evacRouteCoords: scenario.evacRouteCoords,
    });
  }, [isActive, scenario, stage, onMapOverlayChange, stopAudio]);

  // Reset to stage 1 when demo turns on or scenario switches
  useEffect(() => {
    if (isActive) {
      setStage(1);
      setAutoPlay(true);
      setSmsDispatchResp(null);
      setPushStatus(null);
    }
  }, [isActive, scenarioId]);

  // Auto-advance stages 1 -> 5 smoothly every 4.2s
  useEffect(() => {
    if (!isActive || !autoPlay) return;
    if (stage >= 5) {
      setAutoPlay(false);
      return;
    }
    autoTimerRef.current = setInterval(() => {
      setStage((prev) => {
        if (prev >= 5) {
          setAutoPlay(false);
          return 5;
        }
        return prev + 1;
      });
    }, 4200);
    return () => {
      if (autoTimerRef.current) clearInterval(autoTimerRef.current);
    };
  }, [isActive, autoPlay, stage]);

  // Automatically trigger siren + voice when entering Stage 3
  useEffect(() => {
    if (isActive && stage === 3 && !isMuted) {
      void playWarningSirenAndVoice(true);
    }
  }, [isActive, stage, isMuted, playWarningSirenAndVoice]);

  // Automatically fire browser notification (if already granted) on Stage 4
  useEffect(() => {
    if (!isActive || stage !== 4 || typeof window === 'undefined') return;
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(`[UKIS DRILL] ${scenario.title}`, {
          body: scenario.smsByLocale[locale] || scenario.smsByLocale['en-IN'],
          icon: '/icon.svg',
          tag: 'ukis-investor-demo-drill',
        });
        setPushStatus('Live OS Browser Push Notification delivered to this device.');
      } catch {
        setPushStatus('Browser notification simulated onscreen.');
      }
    }
  }, [isActive, stage, scenario, locale]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAudio();
      if (autoTimerRef.current) clearInterval(autoTimerRef.current);
    };
  }, [stopAudio]);

  const handleSendRealDrillSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim()) return;
    setSendingSms(true);
    setSmsDispatchResp(null);
    try {
      const res = await fetch('/api/v1/alerts/send-live-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient_phone: testPhone.trim(),
          district: scenario.district,
          language: locale,
          hazard_level: 'CRITICAL',
          river_surge_m_hr: 1.85,
          is_demo_drill: true,
          custom_notes: `Origin: ${scenario.origin.name}. Safe Shelter: ${scenario.safeShelter.name} (+${scenario.safeShelter.elevationGainM}m).`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setSmsDispatchResp(data);
    } catch (err: any) {
      setSmsDispatchResp({ status: 'ERROR', detail: err?.message || 'SMS request failed' });
    } finally {
      setSendingSms(false);
    }
  };

  if (!isActive) return null;

  const currentSmsText = scenario.smsByLocale[locale] || scenario.smsByLocale['en-IN'];
  const googleMapsDirUrl = `https://www.google.com/maps/dir/?api=1&origin=${scenario.affectedAreas[1]?.lat ?? scenario.origin.lat},${scenario.affectedAreas[1]?.lon ?? scenario.origin.lon}&destination=${scenario.safeShelter.lat},${scenario.safeShelter.lon}&travelmode=walking`;

  return (
    <section
      aria-label="Investor Interactive Disaster Warning Demo Run"
      className="rounded-2xl border-2 border-red-500 bg-slate-950 text-white shadow-2xl overflow-hidden"
    >
      {/* Top Unmistakable Drill Banner */}
      <div className="bg-gradient-to-r from-red-700 via-rose-700 to-amber-700 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Siren className={`w-5 h-5 text-amber-200 ${sirenPlaying || stage >= 3 ? 'animate-bounce' : ''}`} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-amber-300 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                LIVE DRILL • HISTORICAL REPLAY
              </span>
              <span className="text-xs sm:text-sm font-black tracking-tight text-white">
                {scenario.title}
              </span>
            </div>
            <p className="text-[11px] text-red-100 mt-0.5">
              {scenario.historicalReference} &bull; Live 13-district telemetry remains untouched &amp; zero-fabricated.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void playWarningSirenAndVoice(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition shadow"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>{sirenPlaying ? 'Siren Active...' : 'Play Siren + Voice'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isMuted) stopAudio();
              setIsMuted((prev) => !prev);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white border border-white/25 text-xs font-bold"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
            <span>{isMuted ? 'Muted' : 'Audio On'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAudio();
              onStopDemo();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-red-900 font-black text-xs transition shadow"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit Demo &amp; Restore Live View</span>
          </button>
        </div>
      </div>

      {/* Scenario Selector + 5-Stage Interactive Timeline Scrubber */}
      <div className="px-4 sm:px-5 py-3 bg-slate-900 border-b border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono uppercase text-slate-400 mr-1">Scenario:</span>
            {INVESTOR_DEMO_SCENARIOS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  stopAudio();
                  setScenarioId(s.id);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-bold border transition ${
                  scenarioId === s.id
                    ? 'bg-red-600 text-white border-red-400 shadow'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {s.shortLabel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (stage >= 5) {
                  setStage(1);
                  setAutoPlay(true);
                } else {
                  setAutoPlay((p) => !p);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-emerald-300"
            >
              {autoPlay ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{autoPlay ? 'Pause Walkthrough' : stage >= 5 ? 'Replay Full Drill' : 'Resume Auto-Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAudio();
                setStage(1);
                setAutoPlay(true);
              }}
              className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300"
              title="Restart drill from Stage 1"
              aria-label="Restart drill from Stage 1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 5-Stage Progress Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {STAGES.map((st) => {
            const done = stage > st.num;
            const current = stage === st.num;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setStage(st.num);
                }}
                className={`text-left px-2.5 py-2 rounded-lg border transition text-xs ${
                  current
                    ? 'bg-red-600/25 border-red-400 text-white ring-1 ring-red-400'
                    : done
                    ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-200'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                  <span>STEP {st.num}</span>
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  {current && <span className="w-2 h-2 rounded-full bg-red-400 animate-ping" />}
                </div>
                <div className="font-extrabold mt-0.5 truncate">{st.short}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 3-Column Live Demo Grid */}
      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Column 1: Origin + Affected Downstream Areas (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          {/* Origin Card */}
          <div className="rounded-xl bg-red-950/50 border border-red-700/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-black uppercase tracking-wider text-red-300 flex items-center gap-1.5">
                <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
                1. Where Calamity Begins (Origin Zone)
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-red-600 text-white font-bold">
                {scenario.origin.elevationM}m ASL
              </span>
            </div>
            <div className="text-sm font-black text-white">{scenario.origin.name}</div>
            <p className="text-xs text-red-100 leading-relaxed">{scenario.origin.triggerSummary}</p>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono text-[11px]">
              <div className="bg-slate-950/80 rounded p-1.5 border border-red-900">
                <div className="text-[9px] text-slate-400">PEAK FLOW</div>
                <div className="font-black text-amber-300">{scenario.peakDischargeM3s} m³/s</div>
              </div>
              <div className="bg-slate-950/80 rounded p-1.5 border border-red-900">
                <div className="text-[9px] text-slate-400">WAVE SPEED</div>
                <div className="font-black text-red-300">{scenario.waveVelocityMs} m/s</div>
              </div>
              <div className="bg-slate-950/80 rounded p-1.5 border border-red-900">
                <div className="text-[9px] text-slate-400">LEAD TIME</div>
                <div className="font-black text-emerald-300">{scenario.leadTimeMinutes} min</div>
              </div>
            </div>
          </div>

          {/* Downstream Affected Areas List */}
          <div className="rounded-xl bg-slate-900 border border-orange-700/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-black uppercase tracking-wider text-orange-300 flex items-center gap-1.5">
                <Waves className="w-3.5 h-3.5 text-orange-400" />
                2. Areas Going To Be Affected (Downstream ETA)
              </span>
              <span className="text-[10px] font-mono text-orange-200">Plotted Live on Map ↓</span>
            </div>

            <div className="space-y-1.5">
              {scenario.affectedAreas.map((area, idx) => (
                <div
                  key={area.name}
                  className={`p-2 rounded-lg border text-xs transition ${
                    stage >= 2
                      ? 'bg-orange-950/40 border-orange-700/70'
                      : 'bg-slate-950/60 border-slate-800 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-orange-600 text-[10px] font-black flex items-center justify-center">
                        {idx + 1}
                      </span>
                      {area.name}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-red-600/90 text-white font-mono text-[10px] font-black">
                      ETA T+{area.etaMinutes} min
                    </span>
                  </div>
                  <div className="text-[11px] text-orange-200/90 mt-1 flex flex-wrap justify-between gap-1">
                    <span>{area.impactType}</span>
                    <span className="font-mono text-slate-400">{area.populationAtRisk}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Column 2: Live SMS Push + Cell Broadcast Handset Preview + Real SMS Trigger (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="rounded-xl bg-slate-900 border border-amber-500/70 p-3.5 space-y-3 h-full flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                  3. Live SMS &amp; Zero-Data Cell Broadcast
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700">
                  0 KB Data
                </span>
              </div>

              {/* Quick Vernacular Dialect Switcher inside Demo */}
              <div className="flex items-center gap-1 text-[10px]">
                <span className="text-slate-400 mr-1">Alert Language:</span>
                {([
                  { code: 'en-IN', label: 'EN' },
                  { code: 'hi-IN', label: 'हिन्दी' },
                  { code: 'gbm-IN', label: 'गढ़वाली' },
                  { code: 'kfy-IN', label: 'कुमाऊँनी' },
                ] as const).map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLocale(lang.code)}
                    className={`px-2 py-0.5 rounded font-bold border transition ${
                      locale === lang.code
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>

              {/* Realistic Smartphone Emergency SMS & Cell Broadcast Bubble */}
              <div
                className={`rounded-2xl border-2 p-3 transition-all ${
                  stage >= 4
                    ? 'bg-gradient-to-b from-red-950 to-slate-950 border-red-500 shadow-lg shadow-red-900/40'
                    : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-red-200 border-b border-red-800/60 pb-1.5 mb-2">
                  <span className="flex items-center gap-1 font-black">
                    <Radio className="w-3 h-3 text-red-400 animate-pulse" />
                    USDMA SEOC • 3GPP CB 4370 + SMS
                  </span>
                  <span className="text-emerald-300 font-bold">
                    {stage >= 4 ? 'PUSHED ✓' : 'ARMED'}
                  </span>
                </div>
                <p className="text-xs text-white leading-relaxed font-medium">
                  {currentSmsText}
                </p>
                <div className="mt-2 pt-1.5 border-t border-red-900/50 flex items-center justify-between text-[10px] font-mono text-slate-300">
                  <span>Sound: 853/960Hz Klaxon + Voice</span>
                  <label className="inline-flex items-center gap-1 cursor-pointer text-amber-300">
                    <input
                      type="checkbox"
                      checked={voiceEnabled}
                      onChange={(e) => setVoiceEnabled(e.target.checked)}
                      className="rounded"
                    />
                    Voice Readout
                  </label>
                </div>
              </div>

              {pushStatus && (
                <div className="text-[11px] bg-emerald-950/60 border border-emerald-700 text-emerald-200 rounded-lg px-2.5 py-1.5 font-mono">
                  ✓ {pushStatus}
                </div>
              )}
            </div>

            {/* Optional Real Test SMS Dispatcher for Evaluator's Own Phone */}
            <form onSubmit={handleSendRealDrillSms} className="pt-2 border-t border-slate-800 space-y-2">
              <div className="text-[11px] font-bold text-slate-200">
                Test Real Drill SMS Push (Optional — Evaluator Phone):
              </div>
              <div className="flex gap-1.5">
                <input
                  type="tel"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={sendingSms || !testPhone.trim()}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingSms ? '...' : 'Push SMS'}</span>
                </button>
              </div>
              {smsDispatchResp && (
                <div className="rounded-lg bg-slate-950 border border-slate-700 p-2 text-[11px] space-y-1 font-mono">
                  <div className="text-emerald-300 font-bold">
                    Status: {smsDispatchResp.carrier_dispatch_status || smsDispatchResp.status}
                  </div>
                  <div className="text-slate-400 text-[10px]">{smsDispatchResp.detail}</div>
                  {smsDispatchResp.sms_native_uri && (
                    <a
                      href={smsDispatchResp.sms_native_uri}
                      className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 underline text-[10px] font-bold"
                    >
                      Open Pre-Filled Native Phone SMS App →
                    </a>
                  )}
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Column 3: Nearest Safe Place & High-Ground Evacuation Card (3 cols) */}
        <div className="lg:col-span-3 space-y-3">
          <div
            className={`rounded-xl border p-3.5 space-y-3 h-full flex flex-col justify-between transition ${
              stage >= 3
                ? 'bg-emerald-950/50 border-emerald-500 shadow-lg shadow-emerald-950/50'
                : 'bg-slate-900 border-emerald-800/50'
            }`}
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-mono font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  4. Nearest Safe Place
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-600 text-white font-black">
                  +{scenario.safeShelter.elevationGainM}m Safe Margin
                </span>
              </div>

              <div>
                <h3 className="text-sm font-black text-white leading-snug">
                  {scenario.safeShelter.name}
                </h3>
                <div className="text-[11px] text-emerald-200 font-mono mt-0.5">
                  {scenario.safeShelter.elevationM}m ASL &bull; Cap: {scenario.safeShelter.capacity} people
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono text-center">
                <div className="bg-slate-950/80 border border-emerald-800 rounded-lg p-2">
                  <div className="text-[9px] text-slate-400">DISTANCE</div>
                  <div className="text-sm font-black text-emerald-300">{scenario.safeShelter.distanceKm} km</div>
                </div>
                <div className="bg-slate-950/80 border border-emerald-800 rounded-lg p-2">
                  <div className="text-[9px] text-slate-400">UPHILL ETA</div>
                  <div className="text-sm font-black text-emerald-300">~{scenario.safeShelter.walkMinutes} min</div>
                </div>
              </div>

              <div className="bg-slate-950/80 border border-emerald-900 rounded-lg p-2.5 space-y-1.5 text-[11px]">
                <div className="text-emerald-300 font-bold flex items-start gap-1.5">
                  <Navigation className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  <span>TAKE: {scenario.safeShelter.routeSummary}</span>
                </div>
                <div className="text-red-300 font-semibold flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  <span>AVOID: {scenario.safeShelter.avoidRoad}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {scenario.safeShelter.facilities.map((f) => (
                  <span
                    key={f}
                    className="px-2 py-0.5 rounded bg-emerald-900/60 border border-emerald-700/70 text-[10px] text-emerald-100"
                  >
                    ✓ {f}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-emerald-800/60">
              <a
                href={googleMapsDirUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition shadow"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Navigate to Safe Shelter (Maps)</span>
              </a>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onOpenMarkSafe}
                  className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-emerald-600/60 text-emerald-200 font-bold text-[11px] transition"
                >
                  ✓ Mark Myself Safe
                </button>
                <a
                  href="tel:112"
                  className="py-1.5 px-2 rounded-lg bg-red-700 hover:bg-red-600 text-white font-bold text-[11px] flex items-center justify-center gap-1 transition"
                >
                  <PhoneCall className="w-3 h-3" />
                  <span>SOS 112</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
