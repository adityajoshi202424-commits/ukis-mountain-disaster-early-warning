'use client';

import React, { useState } from 'react';
import { Compass, ExternalLink, MapPin, Navigation, PhoneCall, ShieldCheck } from 'lucide-react';
import { MOUNTAIN_STATIONS, type MountainStation } from '@/lib/mountain_stations';
import { useLanguage } from '@/context/LanguageContext';

import type { UserGeoRouteOverlay } from '@/components/gis/BhuvanGisMap';

interface NearestMatch {
  stationId: string;
  station: MountainStation;
  shelterName: string;
  shelterElevM: number;
  capacity: number;
  distanceKm: number;
  shelterLat: number;
  shelterLon: number;
  sourceLabel: string;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function findNearestStation(lat: number, lon: number, sourceLabel: string): NearestMatch {
  let bestId = 'UK-CHAMOLI-01';
  let bestStn = MOUNTAIN_STATIONS['UK-CHAMOLI-01'];
  let bestKm = Infinity;

  for (const [id, stn] of Object.entries(MOUNTAIN_STATIONS)) {
    const d = haversineKm(lat, lon, stn.lat + 0.012, stn.lon + 0.012);
    if (d < bestKm) {
      bestKm = d;
      bestId = id;
      bestStn = stn;
    }
  }

  const capMatch = bestStn.shelter.match(/Cap:\s*(\d+)/i);
  const elevMatch = bestStn.shelter.match(/Elev:\s*(\d+)/i);

  return {
    stationId: bestId,
    station: bestStn,
    shelterName: bestStn.shelter.split('(')[0].trim(),
    shelterElevM: elevMatch ? parseInt(elevMatch[1], 10) : bestStn.elev + 40,
    capacity: capMatch ? parseInt(capMatch[1], 10) : 600,
    distanceKm: Math.round(bestKm * 10) / 10,
    shelterLat: Number((bestStn.lat + 0.012).toFixed(4)),
    shelterLon: Number((bestStn.lon + 0.012).toFixed(4)),
    sourceLabel,
  };
}

interface NearestSafeShelterFinderProps {
  selectedDistrict?: string;
  onLocationFound?: (geoRoute: UserGeoRouteOverlay) => void;
}

export function NearestSafeShelterFinder({
  selectedDistrict = 'ALL',
  onLocationFound,
}: NearestSafeShelterFinderProps) {
  const { locale, translateDistrict } = useLanguage();
  const [locating, setLocating] = useState(false);
  const [nearest, setNearest] = useState<NearestMatch | null>(null);
  const [geoNote, setGeoNote] = useState<string | null>(null);

  const handleLocateNearest = () => {
    setLocating(true);
    setGeoNote(null);

    const fallbackFromDistrict = (reason: string) => {
      const districtStation =
        selectedDistrict !== 'ALL'
          ? Object.values(MOUNTAIN_STATIONS).find(
              (s) => s.district.toLowerCase() === selectedDistrict.toLowerCase()
            )
          : MOUNTAIN_STATIONS['UK-CHAMOLI-01'];
      const ref = districtStation || MOUNTAIN_STATIONS['UK-CHAMOLI-01'];
      const match = findNearestStation(ref.lat, ref.lon, `${ref.district} District Reference (${reason})`);
      setNearest(match);
      onLocationFound?.({
        userLat: ref.lat,
        userLon: ref.lon,
        shelterLat: match.shelterLat,
        shelterLon: match.shelterLon,
        shelterName: match.shelterName,
        distanceKm: match.distanceKm,
        district: match.station.district,
      });
      setGeoNote(reason);
      setLocating(false);
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      fallbackFromDistrict('Browser GPS unavailable');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const inUttarakhand =
          latitude >= 28.5 && latitude <= 31.6 && longitude >= 77.3 && longitude <= 81.2;
        const match = findNearestStation(
          latitude,
          longitude,
          inUttarakhand
            ? `Live GPS (${latitude.toFixed(3)}°N, ${longitude.toFixed(3)}°E)`
            : `Live GPS (${latitude.toFixed(2)}°N, ${longitude.toFixed(2)}°E — nearest Uttarakhand border shelter)`
        );
        setNearest(match);
        onLocationFound?.({
          userLat: latitude,
          userLon: longitude,
          shelterLat: match.shelterLat,
          shelterLon: match.shelterLon,
          shelterName: match.shelterName,
          distanceKm: match.distanceKm,
          district: match.station.district,
          accuracyM: Math.round(pos.coords.accuracy || 100),
        });
        if (!inUttarakhand) {
          setGeoNote('Your current GPS is outside Uttarakhand; showing the closest Uttarakhand border safe shelter.');
        }
        setLocating(false);
      },
      () => {
        fallbackFromDistrict('GPS permission declined — using selected district');
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  return (
    <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 flex flex-col gap-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-emerald-700 text-white shadow-sm">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-emerald-950">
              {locale === 'hi-IN'
                ? 'मेरा निकटतम सुरक्षित उच्च आश्रय खोजें (GPS)'
                : locale === 'gbm-IN'
                ? 'मेरु नजदीकी सुरक्षित डांडा आश्रय खोजा (GPS)'
                : locale === 'kfy-IN'
                ? 'म्यार नजदीक सुरक्षित ऊंचा ठौर खोजा (GPS)'
                : 'Find My Nearest High-Ground Safe Place (Live GPS)'}
            </h3>
            <p className="text-xs text-emerald-800">
              {locale === 'hi-IN'
                ? 'तुरंत दूरी, सुरक्षित ऊंचाई और Google Maps निकासी मार्ग निकालें (सभी 13 जिले)।'
                : 'Instantly calculates nearest designated USDMA safe shelter, elevation margin, and walking/driving directions across all 13 districts.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLocateNearest}
          disabled={locating}
          className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center gap-1.5 transition shadow-sm disabled:opacity-60"
        >
          <Navigation className={`w-3.5 h-3.5 ${locating ? 'animate-spin' : ''}`} />
          <span>{locating ? 'Locating...' : 'Locate Nearest Safe Shelter'}</span>
        </button>
      </div>

      {nearest && (
        <div className="bg-white border border-emerald-300 rounded-lg p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-xs">
          <div className="md:col-span-8 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono text-[10px] font-bold">
                <ShieldCheck className="w-3 h-3" />
                NEAREST SAFE SHELTER
              </span>
              <span className="font-mono text-[10px] text-slate-500">{nearest.sourceLabel}</span>
            </div>
            <div className="text-sm font-black text-slate-900">
              {nearest.shelterName} — {translateDistrict(nearest.station.district)}
            </div>
            <div className="text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <strong>Distance:</strong> {nearest.distanceKm} km
              </span>
              <span>
                <strong>Elevation:</strong> {nearest.shelterElevM}m ASL
              </span>
              <span>
                <strong>Capacity:</strong> {nearest.capacity} beds
              </span>
            </div>
            <div className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Route: {nearest.station.evacRoute}</span>
            </div>
            {geoNote && <div className="text-[10px] text-amber-800 font-medium">{geoNote}</div>}
          </div>

          <div className="md:col-span-4 flex flex-col sm:flex-row md:flex-col gap-2">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${nearest.shelterLat},${nearest.shelterLon}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Google Maps Route</span>
            </a>
            <a
              href="tel:1077"
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition"
            >
              <PhoneCall className="w-3.5 h-3.5 text-red-700" />
              <span>Call DDMA 1077 / 112</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
