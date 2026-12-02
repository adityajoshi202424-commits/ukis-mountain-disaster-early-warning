'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Volume2, VolumeX, Play, Square } from 'lucide-react';

interface EmergencySirenAudioProps {
  isTriggered: boolean;
  alertLevel?: string;
  locationName?: string;
}

export default function EmergencySirenAudio({
  isTriggered,
}: EmergencySirenAudioProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [manualTesting, setManualTesting] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const osc1Ref = useRef<OscillatorNode | null>(null);
  const osc2Ref = useRef<OscillatorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const sweepIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopOscillatorsOnly = useCallback(() => {
    if (sweepIntervalRef.current) {
      clearInterval(sweepIntervalRef.current);
      sweepIntervalRef.current = null;
    }
    if (osc1Ref.current) {
      try {
        osc1Ref.current.stop();
        osc1Ref.current.disconnect();
      } catch {}
      osc1Ref.current = null;
    }
    if (osc2Ref.current) {
      try {
        osc2Ref.current.stop();
        osc2Ref.current.disconnect();
      } catch {}
      osc2Ref.current = null;
    }
    if (gainNodeRef.current) {
      try {
        gainNodeRef.current.disconnect();
      } catch {}
      gainNodeRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  const getAudioContext = useCallback(async () => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  const startSiren = useCallback(async () => {
    try {
      const ctx = await getAudioContext();
      if (!ctx) return;

      stopOscillatorsOnly();

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(853, ctx.currentTime);
      osc2.frequency.setValueAtTime(960, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start();
      osc2.start();

      osc1Ref.current = osc1;
      osc2Ref.current = osc2;
      gainNodeRef.current = gain;
      setIsPlaying(true);

      let sweepHigh = true;
      sweepIntervalRef.current = setInterval(() => {
        if (!osc1Ref.current || !osc2Ref.current || !audioCtxRef.current) return;
        const now = audioCtxRef.current.currentTime;
        const target = sweepHigh ? 1150 : 760;
        osc1Ref.current.frequency.exponentialRampToValueAtTime(target, now + 0.4);
        osc2Ref.current.frequency.exponentialRampToValueAtTime(target + 107, now + 0.4);
        sweepHigh = !sweepHigh;
      }, 450);
    } catch (err) {
      console.warn('Audio playback error:', err);
    }
  }, [getAudioContext, stopOscillatorsOnly]);

  useEffect(() => {
    if ((isTriggered || manualTesting) && !isMuted) {
      void startSiren();
    } else {
      stopOscillatorsOnly();
    }
    return () => {
      stopOscillatorsOnly();
    };
  }, [isTriggered, manualTesting, isMuted, startSiren, stopOscillatorsOnly]);

  useEffect(() => {
    return () => {
      stopOscillatorsOnly();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
    };
  }, [stopOscillatorsOnly]);

  const toggleManualTest = () => {
    if (isPlaying || manualTesting) {
      setManualTesting(false);
      stopOscillatorsOnly();
    } else {
      setIsMuted(false);
      setManualTesting(true);
    }
  };

  return (
    <div className="fixed bottom-12 right-6 z-50 flex items-center gap-3 bg-slate-900/95 border border-sky-500/30 px-3.5 py-2.5 rounded-xl shadow-2xl backdrop-blur-2xl">
      <div className="flex items-center gap-2">
        <span className="relative flex h-3 w-3">
          {isPlaying && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
          )}
          <span
            className={`relative inline-flex rounded-full h-3 w-3 ${
              isPlaying ? 'bg-red-500 shadow-[0_0_10px_#ef4444]' : 'bg-emerald-500'
            }`}
          ></span>
        </span>
        <div className="flex flex-col">
          <span className="text-[10px] font-mono font-bold text-slate-200 uppercase tracking-wide">
            {isPlaying ? 'SIREN TRANSMITTING' : 'EMERGENCY AUDIO'}
          </span>
          <span className="text-[9px] font-mono text-slate-400">
            {isPlaying ? 'Civil Defence Audio Alarm' : 'Auto-triggers on flood breach'}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={toggleManualTest}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold transition-all ${
          isPlaying
            ? 'bg-red-600 hover:bg-red-700 text-white shadow-[0_0_16px_rgba(239,68,68,0.5)] animate-pulse'
            : 'bg-sky-600 hover:bg-sky-500 text-white shadow-[0_0_12px_rgba(14,165,233,0.3)]'
        }`}
        title={isPlaying ? 'Stop Siren Test' : 'Test Emergency Siren Audio'}
      >
        {isPlaying ? (
          <>
            <Square className="w-3 h-3 fill-white" />
            <span>STOP SIREN</span>
          </>
        ) : (
          <>
            <Play className="w-3 h-3 fill-white" />
            <span>TEST SIREN</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => setIsMuted((prev) => !prev)}
        className={`p-1.5 rounded-lg border transition-colors ${
          isMuted
            ? 'bg-slate-800 border-slate-700 text-slate-500'
            : 'bg-slate-800/80 border-sky-500/30 text-sky-400 hover:text-sky-200'
        }`}
        title={isMuted ? 'Unmute Emergency Siren' : 'Mute Emergency Siren'}
        aria-label={isMuted ? 'Unmute Emergency Siren' : 'Mute Emergency Siren'}
      >
        {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>
    </div>
  );
}
