'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Layers, MapPin, ShieldCheck, X } from 'lucide-react';

export interface GovDistrictCoord {
  stationId: string;
  district: string;
  name: string;
  lat: number;
  lon: number;
  elev: number;
  riverBasin: string;
}

export const UTTARAKHAND_COORDS: GovDistrictCoord[] = [
  { stationId: 'UK-CHAMOLI-01', district: 'Chamoli', name: 'Joshimath - Tapovan Grid', lat: 30.55, lon: 79.56, elev: 1890, riverBasin: 'Alaknanda / Dhauliganga' },
  { stationId: 'UK-RUDRAPRAYAG-02', district: 'Rudraprayag', name: 'Kedarnath - Mandakini Grid', lat: 30.73, lon: 79.06, elev: 3584, riverBasin: 'Mandakini' },
  { stationId: 'UK-UTTARKASHI-03', district: 'Uttarkashi', name: 'Bhagirathi - Gangotri Axis', lat: 30.72, lon: 78.44, elev: 1158, riverBasin: 'Bhagirathi' },
  { stationId: 'UK-PAURI-04', district: 'Pauri Garhwal', name: 'Alaknanda - Srinagar Grid', lat: 30.22, lon: 78.78, elev: 560, riverBasin: 'Alaknanda' },
  { stationId: 'UK-PITHORAGARH-05', district: 'Pithoragarh', name: 'Dharchula - Kali Basin', lat: 29.85, lon: 80.53, elev: 940, riverBasin: 'Kali River' },
  { stationId: 'UK-TEHRI-06', district: 'Tehri Garhwal', name: 'Tehri Reservoir Rim Grid', lat: 30.38, lon: 78.48, elev: 770, riverBasin: 'Bhagirathi / Bhilangna' },
  { stationId: 'UK-NAINITAL-07', district: 'Nainital', name: 'Balia Nala - Krol Thrust', lat: 29.38, lon: 79.45, elev: 1938, riverBasin: 'Gaula River' },
  { stationId: 'UK-DEHRADUN-08', district: 'Dehradun', name: 'Mussoorie Scarp - Rispana', lat: 30.32, lon: 78.03, elev: 650, riverBasin: 'Rispana / Bindal' },
  { stationId: 'UK-BAGESHWAR-09', district: 'Bageshwar', name: 'Sunderdhunga - Pindari Grid', lat: 29.83, lon: 79.77, elev: 1004, riverBasin: 'Saryu River' },
  { stationId: 'UK-ALMORA-10', district: 'Almora', name: 'Kosi Catchment Hub', lat: 29.60, lon: 79.67, elev: 1642, riverBasin: 'Kosi River' },
  { stationId: 'UK-CHAMPAWAT-11', district: 'Champawat', name: 'Sharda River Gorge', lat: 29.33, lon: 80.10, elev: 1610, riverBasin: 'Lodh / Sharda' },
  { stationId: 'UK-HARIDWAR-12', district: 'Haridwar', name: 'Ganga Barrage Control Basin', lat: 29.95, lon: 78.16, elev: 289, riverBasin: 'Ganga' },
  { stationId: 'UK-USNAGAR-13', district: 'Udham Singh Nagar', name: 'Tarai Hydrologic Belt', lat: 28.98, lon: 79.40, elev: 210, riverBasin: 'Kalyani / Kosi Plains' },
];

const BASIN_POLYGONS: Array<{ district: string; name: string; coords: [number, number][] }> = [
  {
    district: 'Chamoli',
    name: 'Alaknanda & Dhauliganga GLOF Corridor',
    coords: [[30.55, 79.52], [30.59, 79.58], [30.53, 79.62], [30.48, 79.55], [30.55, 79.52]],
  },
  {
    district: 'Rudraprayag',
    name: 'Mandakini & Kedarnath Corridor',
    coords: [[30.28, 78.98], [30.74, 79.05], [30.72, 79.10], [30.25, 79.02], [30.28, 78.98]],
  },
  {
    district: 'Uttarkashi',
    name: 'Bhagirathi & Bhatwari Slide Belt',
    coords: [[30.72, 78.43], [30.86, 78.64], [30.83, 78.70], [30.69, 78.47], [30.72, 78.43]],
  },
  {
    district: 'Pithoragarh',
    name: 'Kali & Goriganga Gorge Belt',
    coords: [[29.83, 80.50], [29.98, 80.72], [29.93, 80.78], [29.80, 80.55], [29.83, 80.50]],
  },
  {
    district: 'Nainital',
    name: 'Balia Nala Fault Scarp (MBT)',
    coords: [[29.36, 79.42], [29.41, 79.48], [29.38, 79.50], [29.34, 79.45], [29.36, 79.42]],
  },
];

const TIER_COLORS: Record<string, string> = {
  CRITICAL: '#DC2626',
  SEVERE: '#EA580C',
  ADVISORY: '#EAB308',
  EARLY_WATCH: '#0EA5E9',
  NORMAL: '#10B981',
};

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface GovDrillFocus {
  district: string;
  hazardType: string;
  drillId: string;
  safeShelter: string;
}

interface GovOperationsMapProps {
  evaluations: any[];
  shelters: any[];
  nearestQuake?: {
    magnitude: number;
    place: string;
    distanceKm: number;
    depthKm: number;
    latitude?: number;
    longitude?: number;
  } | null;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  drillFocus?: GovDrillFocus | null;
  onClearDrillFocus?: () => void;
  heightClass?: string;
}

export function GovOperationsMap({
  evaluations = [],
  shelters = [],
  nearestQuake = null,
  selectedDistrict = 'ALL',
  onSelectDistrict,
  drillFocus = null,
  onClearDrillFocus,
  heightClass = 'h-[450px]',
}: GovOperationsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const baseTileRef = useRef<any>(null);
  const overlayRef = useRef<any>(null);
  const leafletRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState(false);

  const [baseStyle, setBaseStyle] = useState<'dark' | 'street'>('dark');
  const [showBasins, setShowBasins] = useState(true);
  const [showShelters, setShowShelters] = useState(true);
  const [showSeismic, setShowSeismic] = useState(true);

  // 1. Mount Leaflet map once
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let mounted = true;

    import('leaflet').then((mod) => {
      const L = (mod as any).default || mod;
      if (!mounted || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: [30.0668, 79.0193],
        zoom: 8,
        zoomControl: true,
        attributionControl: true,
      });

      mapRef.current = map;
      baseTileRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          maxZoom: 18,
          attribution: '&copy; CartoDB &copy; OpenStreetMap | ISRO Bhuvan WMS | USDMA SEOC',
        }
      ).addTo(map);

      try {
        (L.tileLayer as any)
          .wms('https://bhuvan-wms.nrsc.gov.in/wms', {
            layers: 'india3',
            format: 'image/png',
            transparent: true,
            opacity: 0.28,
            attribution: 'ISRO Bhuvan',
          })
          .addTo(map);
      } catch {}

      overlayRef.current = L.layerGroup().addTo(map);
      setTimeout(() => {
        if (mapRef.current) mapRef.current.invalidateSize();
      }, 200);
      setMapReady(true);
    });

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        baseTileRef.current = null;
        overlayRef.current = null;
        leafletRef.current = null;
        setMapReady(false);
      }
    };
  }, []);

  // 2. Switch base map style cleanly
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!mapReady || !map || !L) return;

    if (baseTileRef.current) {
      map.removeLayer(baseTileRef.current);
    }
    const tileUrl =
      baseStyle === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    baseTileRef.current = L.tileLayer(tileUrl, {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap | ISRO Bhuvan WMS | USDMA SEOC',
    }).addTo(map);
    baseTileRef.current.bringToBack();
  }, [mapReady, baseStyle]);

  // 3. Smooth pan when district filter or drill changes
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const targetDistrict = drillFocus?.district || (selectedDistrict !== 'ALL' ? selectedDistrict : null);
    if (!targetDistrict) {
      map.flyTo([30.0668, 79.0193], 8, { duration: 0.7 });
      return;
    }
    const found = UTTARAKHAND_COORDS.find(
      (c) => c.district.toLowerCase() === targetDistrict.toLowerCase()
    );
    if (found) {
      map.flyTo([found.lat, found.lon], drillFocus ? 11 : 10, { duration: 0.7 });
    }
  }, [mapReady, selectedDistrict, drillFocus]);

  // 4. Render all live overlays + drill focus corridor
  useEffect(() => {
    const L = leafletRef.current;
    const group = overlayRef.current;
    if (!mapReady || !L || !group) return;

    group.clearLayers();

    const evalByDistrict: Record<string, any> = {};
    for (const ev of evaluations) {
      if (ev?.district) evalByDistrict[String(ev.district).toLowerCase()] = ev;
    }

    // Basin Polygons (color strictly derived from live district tier)
    if (showBasins) {
      BASIN_POLYGONS.forEach((b) => {
        const ev = evalByDistrict[b.district.toLowerCase()];
        const tier = ev?.early_tier || 'NORMAL';
        const color = TIER_COLORS[tier] || TIER_COLORS.NORMAL;
        const isNormal = tier === 'NORMAL';

        L.polygon(b.coords, {
          color,
          fillColor: color,
          fillOpacity: isNormal ? 0.08 : 0.28,
          weight: isNormal ? 1.5 : 2.5,
          dashArray: tier === 'CRITICAL' ? '6, 5' : isNormal ? '3, 5' : undefined,
        })
          .bindPopup(
            `<div style="font-family:sans-serif;font-size:11px;min-width:190px;">
              <strong style="color:${esc(color)};">${esc(tier)}: ${esc(b.name)}</strong><br/>
              District: <strong>${esc(b.district)}</strong><br/>
              Hazard: ${esc(ev?.primary_hazard || 'NOMINAL')}
            </div>`
          )
          .addTo(group);
      });
    }

    // All 13 Uttarakhand District Monitoring Nodes
    UTTARAKHAND_COORDS.forEach((coord) => {
      const ev = evalByDistrict[coord.district.toLowerCase()];
      const tier = ev?.early_tier || 'NORMAL';
      const fillColor = TIER_COLORS[tier] || TIER_COLORS.NORMAL;
      const isSelected = selectedDistrict !== 'ALL' && selectedDistrict.toLowerCase() === coord.district.toLowerCase();

      const marker = L.circleMarker([coord.lat, coord.lon], {
        radius: isSelected ? 12 : 8.5,
        fillColor,
        color: isSelected ? '#FBBF24' : '#FFFFFF',
        weight: isSelected ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.94,
      }).addTo(group);

      const m = ev?.metrics || {};
      marker.bindPopup(`
        <div style="font-family:sans-serif;min-width:225px;font-size:11px;color:#0f172a;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <strong style="font-size:13px;">📍 ${esc(coord.district)}</strong>
            <span style="background:${esc(fillColor)};color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:800;">${esc(tier)}</span>
          </div>
          <div style="color:#475569;margin-bottom:5px;">
            <strong>${esc(coord.name)}</strong> (${esc(coord.elev)}m)<br/>
            Basin: ${esc(coord.riverBasin)}
          </div>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;padding:5px;margin-bottom:5px;">
            Next 6h / 24h Rain: <strong>${esc(m.forecast_next6h_mm ?? '--')}mm / ${esc(m.forecast_next24h_mm ?? '--')}mm</strong><br/>
            Soil Saturation: <strong>${esc(m.soil_moist_pct ?? '--')}%</strong> &bull; Slope FoS: <strong>${esc(ev?.slope_factor_of_safety ?? '--')}</strong><br/>
            GloFAS Flow: <strong>${esc(m.glofas_current_m3_s ?? '--')} → ${esc(m.glofas_peak3d_m3_s ?? '--')} m³/s</strong>
          </div>
          <div style="color:#047857;font-weight:700;font-size:10px;">
            Safe Shelter: ${esc(ev?.safe_shelter || 'USDMA District Hub')}
          </div>
        </div>
      `);

      marker.on('click', () => {
        onSelectDistrict(coord.district);
      });
    });

    // Safe Shelters Layer (live occupancy synced from public backend)
    if (showShelters) {
      const shelterList =
        shelters.length > 0
          ? shelters
          : UTTARAKHAND_COORDS.map((c) => ({
              shelter_id: `UK-SH-${c.stationId}`,
              name: `${c.district} Designated High-Ground Shelter`,
              district: c.district,
              lat: Number((c.lat + 0.015).toFixed(4)),
              lon: Number((c.lon + 0.015).toFixed(4)),
              elevation_m: c.elev + 40,
              capacity: 600,
              current_occupancy: 0,
              is_live: false,
            }));

      shelterList.forEach((sh: any) => {
        if (typeof sh.lat !== 'number' || typeof sh.lon !== 'number') return;
        L.circleMarker([sh.lat, sh.lon], {
          radius: 5.5,
          fillColor: '#2563EB',
          color: '#FFFFFF',
          weight: 1.5,
          opacity: 1,
          fillOpacity: 0.92,
        })
          .bindPopup(`
            <div style="font-family:sans-serif;font-size:11px;min-width:190px;color:#0f172a;">
              <strong style="color:#1e3a8a;">🏛️ ${esc(sh.name)}</strong><br/>
              District: ${esc(sh.district)} &bull; Elev: ${esc(sh.elevation_m)}m<br/>
              Occupancy: <strong>${esc(sh.current_occupancy ?? 0)} / ${esc(sh.capacity ?? 600)}</strong><br/>
              Status: <strong>${sh.is_live ? 'LIVE ACTIVE' : 'STANDBY READY'}</strong>
            </div>
          `)
          .addTo(group);
      });
    }

    // Real USGS Earthquake Epicenter Pin
    if (showSeismic && nearestQuake && typeof nearestQuake.latitude === 'number' && typeof nearestQuake.longitude === 'number') {
      const quakeIcon = L.divIcon({
        className: 'gov-quake-pin',
        html: `<div style="background:#7C3AED;color:#fff;border:2px solid #EDE9FE;border-radius:999px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;box-shadow:0 0 12px rgba(124,58,237,0.85);">M${esc(nearestQuake.magnitude)}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker([nearestQuake.latitude, nearestQuake.longitude], { icon: quakeIcon })
        .bindPopup(`
          <div style="font-family:sans-serif;font-size:11px;min-width:190px;color:#0f172a;">
            <strong style="color:#6D28D9;">Live USGS Seismic Event</strong><br/>
            Magnitude: <strong>M${esc(nearestQuake.magnitude)}</strong> (Depth ${esc(nearestQuake.depthKm)} km)<br/>
            Location: ${esc(nearestQuake.place)} (${esc(nearestQuake.distanceKm)} km)
          </div>
        `)
        .addTo(group);
    }

    // Authorized Admin Drill Overlay (Origin -> Impact Corridor -> Nearest Safe Shelter)
    if (drillFocus) {
      const origin = UTTARAKHAND_COORDS.find(
        (c) => c.district.toLowerCase() === drillFocus.district.toLowerCase()
      );
      if (origin) {
        const upstreamOrigin: [number, number] = [origin.lat + 0.045, origin.lon + 0.045];
        const downstreamMid: [number, number] = [origin.lat, origin.lon];
        const downstreamLow: [number, number] = [origin.lat - 0.055, origin.lon - 0.045];
        const safePt: [number, number] = [origin.lat + 0.018, origin.lon - 0.028];

        L.circle(upstreamOrigin, {
          radius: 3000,
          color: '#DC2626',
          fillColor: '#EF4444',
          fillOpacity: 0.3,
          weight: 2.5,
          dashArray: '6, 4',
        }).addTo(group);

        L.polyline([upstreamOrigin, downstreamMid, downstreamLow], {
          color: '#DC2626',
          weight: 5,
          dashArray: '8, 6',
        }).addTo(group);

        L.polyline([downstreamMid, safePt], {
          color: '#10B981',
          weight: 5.5,
        }).addTo(group);

        const drillOriginIcon = L.divIcon({
          className: 'gov-drill-origin',
          html: `<div style="background:#DC2626;color:#fff;border:2px solid #FEF08A;border-radius:999px;padding:2px 8px;font-size:10px;font-weight:900;white-space:nowrap;font-family:sans-serif;">⚠️ DRILL ORIGIN: ${esc(origin.district)}</div>`,
          iconSize: [155, 22],
          iconAnchor: [77, 11],
        });
        L.marker(upstreamOrigin, { icon: drillOriginIcon }).addTo(group);

        const drillSafeIcon = L.divIcon({
          className: 'gov-drill-safe',
          html: `<div style="background:#059669;color:#fff;border:2px solid #A7F3D0;border-radius:999px;padding:2px 8px;font-size:10px;font-weight:900;white-space:nowrap;font-family:sans-serif;">🛡️ SAFE SHELTER: ${esc(drillFocus.safeShelter.split('(')[0].trim())}</div>`,
          iconSize: [210, 22],
          iconAnchor: [105, 11],
        });
        L.marker(safePt, { icon: drillSafeIcon }).addTo(group);
      }
    }
  }, [mapReady, evaluations, shelters, nearestQuake, selectedDistrict, showBasins, showShelters, showSeismic, drillFocus, onSelectDistrict]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
      {/* Map Control Strip */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-emerald-400" />
          <span className="font-black uppercase tracking-wider text-white">
            Uttarakhand 13-District Government Tactical GIS Map
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950 border border-emerald-700 text-emerald-300 font-mono text-[10px]">
            <ShieldCheck className="w-3 h-3" /> LIVE TELEMETRY
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setBaseStyle((s) => (s === 'dark' ? 'street' : 'dark'))}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 inline-flex items-center gap-1"
          >
            <Layers className="w-3 h-3 text-sky-400" />
            <span>{baseStyle === 'dark' ? 'Dark Tactical' : 'Terrain/OSM'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBasins((v) => !v)}
            className={`px-2 py-1 rounded border ${showBasins ? 'bg-emerald-950 text-emerald-300 border-emerald-700' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
          >
            Basins
          </button>
          <button
            type="button"
            onClick={() => setShowShelters((v) => !v)}
            className={`px-2 py-1 rounded border ${showShelters ? 'bg-blue-950 text-blue-300 border-blue-700' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
          >
            Shelters
          </button>
          <button
            type="button"
            onClick={() => setShowSeismic((v) => !v)}
            className={`px-2 py-1 rounded border ${showSeismic ? 'bg-purple-950 text-purple-300 border-purple-700' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
          >
            USGS Quakes
          </button>

          {selectedDistrict !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectDistrict('ALL')}
              className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-bold"
            >
              Reset All 13
            </button>
          )}
          {drillFocus && onClearDrillFocus && (
            <button
              type="button"
              onClick={onClearDrillFocus}
              className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-bold inline-flex items-center gap-1"
            >
              <X className="w-3 h-3" /> Clear Drill Overlay
            </button>
          )}
        </div>
      </div>

      {/* Interactive Leaflet Map Canvas */}
      <div className={`relative w-full ${heightClass} bg-slate-950`}>
        <div ref={containerRef} className="w-full h-full z-0" />

        {/* Live Legend */}
        <div className="hidden sm:block absolute bottom-3 left-3 z-10 bg-slate-950/90 backdrop-blur border border-slate-700 rounded-lg p-2.5 text-[10px] font-mono text-slate-200 space-y-1 shadow-lg">
          <div className="font-bold text-slate-400 uppercase mb-1">Early-Warning Tiers</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-600 border border-white inline-block" /> CRITICAL (Immediate SMS + Evac)</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-600 border border-white inline-block" /> SEVERE (Auto Pre-Warning)</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-yellow-500 border border-white inline-block" /> ADVISORY / EARLY WATCH</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-white inline-block" /> NORMAL (Live Nominal)</div>
          <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-600 border border-white inline-block" /> High-Ground Safe Shelter</div>
        </div>
      </div>
    </div>
  );
}

export default GovOperationsMap;
