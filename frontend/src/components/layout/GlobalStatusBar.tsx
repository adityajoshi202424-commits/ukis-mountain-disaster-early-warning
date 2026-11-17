'use client';

import React, { useState, useEffect } from 'react';
import { Activity, ShieldCheck, Wifi, WifiOff } from 'lucide-react';

export function GlobalStatusBar() {
  const [isOnline, setIsOnline] = useState(true);
  const [currentTime, setCurrentTime] = useState('');

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }
    const updateClock = () => {
      const d = new Date();
      setCurrentTime(d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC');
    };
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    updateClock();
    const timer = setInterval(updateClock, 1000);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <footer className="w-full bg-white border-t border-slate-200 py-3 px-4 lg:px-8 text-xs text-slate-600 font-sans mt-auto">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
        {/* Left: Honest Network & Telemetry Status */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            {isOnline ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                </span>
                <Wifi className="w-3.5 h-3.5 text-emerald-700" />
                <span className="text-emerald-800 font-bold uppercase text-[11px]">
                  DMMC TELEMETRY GRID ONLINE
                </span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-700" />
                <span className="text-amber-800 font-bold uppercase text-[11px]">
                  OFFLINE SW CACHE MODE
                </span>
              </>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-slate-500 border-l border-slate-200 pl-3">
            <Activity className="w-3.5 h-3.5 text-slate-400" />
            <span>3GPP TS 23.041 &amp; CAP v1.2 Ready</span>
          </div>
        </div>

        {/* Center: Standards */}
        <div className="text-center text-[11px] text-slate-500">
          State Emergency Operations Centre (SEOC) &bull; Secretariat, Dehradun, Uttarakhand
        </div>

        {/* Right: Security & Standards */}
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <div className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>DPDP Act 2023 Compliant</span>
          </div>
          <span className="font-mono text-slate-400 hidden md:inline">
            {currentTime || 'UTC'}
          </span>
        </div>
      </div>
    </footer>
  );
}
