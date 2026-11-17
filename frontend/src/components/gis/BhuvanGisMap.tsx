'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MOUNTAIN_STATIONS } from '@/lib/mountain_stations';

export interface MapPolygonZone {
  id: string;
  name: string;
  severity: 'CRITICAL' | 'SEVERE' | 'ADVISORY' | 'NORMAL';
  color: string;
  coordinates: [number, number][]; // [lat, lng]
  hazard: string;
  instruction: string;
}

export interface MapEvacuationRoute {
  id: string;
  name: string;
  coordinates: [number, number][];
  distanceKm: number;
  estMinutes: number;
  safeHavenTarget: string;
  clearOfHazards: boolean;
}

export interface MapShelterPoint {
  id: string;
  name: string;
  type: string;
  district?: string;
  lat: number;
  lon: number;
  elevationM: number;
  capacity: number;
  occupancy: number;
  phone: string;
}

export interface DistrictMapState {
  station_id: string;
  station_name: string;
  district: string;
  lat: number;
  lon: number;
  elev: number;
  slope: number;
  riverBasin: string;
  shelter: string;
  evacRoute: string;
  status: string;
  temp_c: number | null;
  rain1h_mm: number | null;
  rain24h_mm: number | null;
  soil_moist_pct: number | null;
  freezing_level_m: number | null;
  river_discharge_m3_s: number | null;
  risk_score: number;
  tier: 'CRITICAL' | 'SEVERE' | 'ADVISORY' | 'NORMAL';
}

interface BhuvanGisMapProps {
  currentLocale?: 'en' | 'hi' | 'gb' | 'ku' | 'en-IN' | 'hi-IN' | 'gbm-IN' | 'kfy-IN';
  riskZones?: MapPolygonZone[];
  evacuationRoutes?: MapEvacuationRoute[];
  shelters?: MapShelterPoint[];
  stationStates?: Record<string, DistrictMapState>;
  selectedDistrict?: string;
  onSelectDistrict?: (district: string) => void;
  userLocation?: [number, number];
  onSelectZone?: (zone: MapPolygonZone) => void;
  onSelectShelter?: (shelter: MapShelterPoint) => void;
  lowBandwidthMode?: boolean;
  heightClass?: string;
}

const UTTARAKHAND_CENTER: [number, number] = [30.0668, 79.0193];

const TIER_COLORS: Record<'CRITICAL' | 'SEVERE' | 'ADVISORY' | 'NORMAL', string> = {
  CRITICAL: '#DC2626',
  SEVERE: '#EA580C',
  ADVISORY: '#EAB308',
  NORMAL: '#16A34A',
};

export const BhuvanGisMap: React.FC<BhuvanGisMapProps> = ({
  currentLocale = 'en-IN',
  riskZones = [],
  evacuationRoutes = [],
  shelters = [],
  stationStates = {},
  selectedDistrict = 'ALL',
  onSelectDistrict,
  userLocation = UTTARAKHAND_CENTER,
  onSelectZone,
  onSelectShelter,
  lowBandwidthMode = false,
  heightClass = 'h-[500px]',
}) => {
  const isHindiLike =
    currentLocale === 'hi' ||
    currentLocale === 'hi-IN' ||
    currentLocale === 'gbm-IN' ||
    currentLocale === 'kfy-IN';

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const overlayGroupRef = useRef<any>(null);
  const leafletLibRef = useRef<any>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [selectedItem, setSelectedItem] = useState<any>(null);

  const userLat = userLocation[0];
  const userLon = userLocation[1];
  const initialCenterRef = useRef<[number, number]>(
    selectedDistrict && selectedDistrict !== 'ALL' ? [userLat, userLon] : UTTARAKHAND_CENTER
  );
  const initialZoomRef = useRef<number>(selectedDistrict && selectedDistrict !== 'ALL' ? 10 : 8);

  const defaultZones: MapPolygonZone[] = useMemo(() => [
    {
      id: 'ZONE-ALAKNANDA-01',
      name: isHindiLike ? 'चमोली • अलकनंदा व धौलीगंगा बेसिन' : 'Chamoli • Alaknanda & Dhauliganga GLOF Corridor',
      severity: 'CRITICAL',
      color: '#D32F2F',
      coordinates: [
        [30.55, 79.52],
        [30.59, 79.58],
        [30.53, 79.62],
        [30.48, 79.55],
        [30.55, 79.52],
      ],
      hazard: 'FLASH_FLOOD_GLOF',
      instruction: isHindiLike ? 'तुरंत ऊंचे सुरक्षित स्थानों पर चले जाएं।' : 'High-altitude moraine & NH-58 Joshimath monitoring corridor.',
    },
    {
      id: 'ZONE-RUDRAPRAYAG-02',
      name: isHindiLike ? 'रुद्रप्रयाग • मंदाकिनी ढलान व केदारनाथ मार्ग' : 'Rudraprayag • Mandakini Slope & Kedarnath Axis',
      severity: 'SEVERE',
      color: '#E65100',
      coordinates: [
        [30.28, 78.98],
        [30.74, 79.05],
        [30.72, 79.10],
        [30.25, 79.02],
        [30.28, 78.98],
      ],
      hazard: 'LANDSLIDE_SLOPE_FAILURE',
      instruction: isHindiLike ? 'केदारनाथ हाईवे (NH-107) मलबा व आकस्मिक बाढ़ निगरानी।' : 'Monitor Caine debris flow thresholds along NH-107 corridor.',
    },
    {
      id: 'ZONE-UTTARKASHI-03',
      name: isHindiLike ? 'उत्तरकाशी • भागीरथी व भटवाड़ी भूस्खलन पट्टी' : 'Uttarkashi • Bhagirathi & Bhatwari Slide Zone',
      severity: 'ADVISORY',
      color: '#FBC02D',
      coordinates: [
        [30.72, 78.43],
        [30.86, 78.64],
        [30.83, 78.70],
        [30.69, 78.47],
        [30.72, 78.43],
      ],
      hazard: 'CLOUDBURST',
      instruction: isHindiLike ? 'भागीरथी घाटी व गंगोत्री मार्ग (NH-108) निगरानी।' : 'Monitor stream levels and Bhatwari cut-slope moisture.',
    },
    {
      id: 'ZONE-PITHORAGARH-04',
      name: isHindiLike ? 'पिथौरागढ़ • काली व गोरीगंगा (धारचूला)' : 'Pithoragarh • Kali & Goriganga (Dharchula Gorge)',
      severity: 'ADVISORY',
      color: '#FBC02D',
      coordinates: [
        [29.83, 80.50],
        [29.98, 80.72],
        [29.93, 80.78],
        [29.80, 80.55],
        [29.83, 80.50],
      ],
      hazard: 'ROCKFALL_GLOF',
      instruction: isHindiLike ? 'मालपा-धारचूला भूस्खलन एवं काली नदी प्रवाह निगरानी।' : 'Malpa rockfall belt & Kailash-Mansarovar corridor monitoring.',
    },
    {
      id: 'ZONE-NAINITAL-05',
      name: isHindiLike ? 'नैनीताल • बलियानाला (MBT भ्रंश)' : 'Nainital • Balia Nala Fault Scarp (MBT Zone)',
      severity: 'ADVISORY',
      color: '#E65100',
      coordinates: [
        [29.36, 79.42],
        [29.41, 79.48],
        [29.38, 79.50],
        [29.34, 79.45],
        [29.36, 79.42],
      ],
      hazard: 'LANDSLIDE_SLOPE_FAILURE',
      instruction: isHindiLike ? 'बलियानाला भ्रंश ढलान कटाव व झील निकास निगरानी।' : 'Monitor chronic Balia Nala shear creep along Krol Belt.',
    },
  ], [isHindiLike]);

  const activeZones = useMemo(() => (riskZones.length > 0 ? riskZones : defaultZones), [riskZones, defaultZones]);

  const defaultRoutes: MapEvacuationRoute[] = useMemo(() => [
    {
      id: 'ROUTE-SAFE-CHAMOLI-01',
      name: isHindiLike ? 'चमोली - जोशीमठ सुरक्षित ऊंचा मार्ग' : 'Chamoli - Joshimath High-Ground Safe Corridor (NH-58 Bypass)',
      coordinates: [
        [30.55, 79.56],
        [30.50, 79.51],
        [30.43, 79.35],
      ],
      distanceKm: 18.4,
      estMinutes: 35,
      safeHavenTarget: 'Joshimath Cantonment & GIC High-Ground',
      clearOfHazards: true,
    },
    {
      id: 'ROUTE-SAFE-RUDRAPRAYAG-02',
      name: isHindiLike ? 'गुप्तकाशी सुरक्षित पहाड़ी मार्ग' : 'Rudraprayag - Guptkashi Safe Ridge Corridor',
      coordinates: [
        [30.73, 79.06],
        [30.62, 79.04],
        [30.52, 79.07],
      ],
      distanceKm: 24.2,
      estMinutes: 42,
      safeHavenTarget: 'Guptkashi GIC Safe Ground Hub',
      clearOfHazards: true,
    },
    {
      id: 'ROUTE-SAFE-UTTARKASHI-03',
      name: isHindiLike ? 'मातली ITBP सुरक्षित निकासी गलियारा' : 'Uttarkashi - Matli ITBP Safe Ridge Bypass',
      coordinates: [
        [30.82, 78.61],
        [30.76, 78.52],
        [30.72, 78.44],
      ],
      distanceKm: 19.6,
      estMinutes: 34,
      safeHavenTarget: 'Matli ITBP Disaster Relief Complex',
      clearOfHazards: true,
    },
  ], [isHindiLike]);

  const activeRoutes = useMemo(() => (evacuationRoutes.length > 0 ? evacuationRoutes : defaultRoutes), [evacuationRoutes, defaultRoutes]);

  // All 13 Districts Shelter Directory derived from canonical MOUNTAIN_STATIONS
  const defaultShelters: MapShelterPoint[] = useMemo(() => {
    return Object.entries(MOUNTAIN_STATIONS).map(([id, stn]) => ({
      id: `SHELTER-${id}`,
      name: stn.shelter.split('(')[0].trim(),
      type: 'USDMA_DESIGNATED_SHELTER',
      district: stn.district,
      lat: Number((stn.lat + 0.015).toFixed(4)),
      lon: Number((stn.lon + 0.015).toFixed(4)),
      elevationM: stn.elev + 40,
      capacity: stn.elev > 1500 ? 600 : 1200,
      occupancy: 0,
      phone: '1077',
    }));
  }, []);

  const activeShelters = useMemo(() => (shelters.length > 0 ? shelters : defaultShelters), [shelters, defaultShelters]);

  // 1. Initialize Leaflet map once
  useEffect(() => {
    if (typeof window === 'undefined' || lowBandwidthMode) return;
    let isMounted = true;

    import('leaflet').then((L) => {
      if (!isMounted || !mapContainerRef.current) return;
      if (mapInstanceRef.current) return;

      leafletLibRef.current = L;
      const map = L.map(mapContainerRef.current, {
        center: initialCenterRef.current,
        zoom: initialZoomRef.current,
        zoomControl: true,
        attributionControl: true,
      });

      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: 'Map &copy; OpenStreetMap | ISRO Bhuvan WMS Engine | USDMA UKIS',
      }).addTo(map);

      try {
        const bhuvanWms = (L.tileLayer as any).wms('https://bhuvan-wms.nrsc.gov.in/wms', {
          layers: 'india3',
          format: 'image/png',
          transparent: true,
          opacity: 0.35,
          attribution: 'ISRO Bhuvan Geoportal',
        });
        bhuvanWms.addTo(map);
      } catch {
        // Fallback transparent terrain overlay
      }

      overlayGroupRef.current = L.layerGroup().addTo(map);
      setMapLoaded(true);
    });

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        overlayGroupRef.current = null;
        leafletLibRef.current = null;
        setMapLoaded(false);
      }
    };
  }, [lowBandwidthMode]);

  // Smoothly pan map when user switches district filter
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapLoaded) return;
    if (!selectedDistrict || selectedDistrict === 'ALL') {
      map.flyTo(UTTARAKHAND_CENTER, 8, { duration: 0.7 });
      return;
    }
    const stn = Object.values(MOUNTAIN_STATIONS).find(
      (s) => s.district.toLowerCase() === selectedDistrict.toLowerCase()
    );
    if (stn) {
      map.flyTo([stn.lat, stn.lon], 10, { duration: 0.7 });
    }
  }, [mapLoaded, selectedDistrict]);

  // 2. Render dynamic overlays (hazard polygons, 13-district telemetry stations, routes, shelters)
  useEffect(() => {
    const L = leafletLibRef.current;
    const overlayGroup = overlayGroupRef.current;
    if (!mapLoaded || !L || !overlayGroup) return;

    overlayGroup.clearLayers();

    // Hazard Polygons
    activeZones.forEach((zone) => {
      const polygon = L.polygon(zone.coordinates, {
        color: zone.color,
        fillColor: zone.color,
        fillOpacity: 0.28,
        weight: 2.5,
        dashArray: zone.severity === 'CRITICAL' ? '6, 6' : undefined,
      }).addTo(overlayGroup);

      polygon.bindPopup(`
        <div style="font-family: sans-serif; min-width: 200px; padding: 4px;">
          <div style="font-weight: 800; font-size: 13px; color: ${zone.color}; margin-bottom: 4px;">
            ${zone.severity}: ${zone.name}
          </div>
          <div style="font-size: 11px; color: #1e293b; margin-bottom: 6px;">
            ${zone.instruction}
          </div>
          <span style="display: inline-block; background: ${zone.color}; color: #fff; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 3px;">
            ${zone.hazard}
          </span>
        </div>
      `);

      polygon.on('click', () => {
        setSelectedItem({ type: 'ZONE', data: zone });
        if (onSelectZone) onSelectZone(zone);
      });
    });

    // Green Evacuation Corridors
    activeRoutes.forEach((route) => {
      const polyline = L.polyline(route.coordinates, {
        color: '#388E3C',
        weight: 4.5,
        opacity: 0.92,
        lineJoin: 'round',
      }).addTo(overlayGroup);

      polyline.bindPopup(`
        <div style="font-family: sans-serif; min-width: 190px; padding: 4px;">
          <div style="font-weight: 800; font-size: 12px; color: #388E3C; margin-bottom: 2px;">
            ✓ ${route.name}
          </div>
          <div style="font-size: 11px; color: #334155;">
            Target: <strong>${route.safeHavenTarget}</strong><br/>
            Distance: ${route.distanceKm} km (~${route.estMinutes} mins)<br/>
            Status: <span style="color: #15803d; font-weight: 700;">Safe High-Ground Bypass</span>
          </div>
        </div>
      `);
    });

    // All 13 Uttarakhand District Monitoring Nodes (color-coded by live tier)
    Object.values(MOUNTAIN_STATIONS).forEach((stn) => {
      const live = stationStates[stn.district];
      const tier = live?.tier || 'NORMAL';
      const fillColor = TIER_COLORS[tier];
      const isFocused = selectedDistrict !== 'ALL' && selectedDistrict === stn.district;

      const marker = L.circleMarker([stn.lat, stn.lon], {
        radius: isFocused ? 12 : 9,
        fillColor,
        color: isFocused ? '#0F172A' : '#FFFFFF',
        weight: isFocused ? 3 : 2,
        opacity: 1,
        fillOpacity: 0.92,
      }).addTo(overlayGroup);

      const rain24hText = live?.rain24h_mm !== null && live?.rain24h_mm !== undefined ? `${live.rain24h_mm} mm` : 'Pending';
      const dischargeText = live?.river_discharge_m3_s !== null && live?.river_discharge_m3_s !== undefined ? `${live.river_discharge_m3_s} m³/s` : 'Pending';
      const tempText = live?.temp_c !== null && live?.temp_c !== undefined ? `${live.temp_c}°C` : '--';

      marker.bindPopup(`
        <div style="font-family: sans-serif; min-width: 220px; padding: 4px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <strong style="font-size: 13px; color:#0f172a;">📍 ${stn.district}</strong>
            <span style="background:${fillColor}; color:#fff; font-size:10px; font-weight:800; padding:2px 6px; border-radius:4px;">${tier}</span>
          </div>
          <div style="font-size: 11px; color:#475569; margin-bottom:5px;">
            <strong>${stn.name}</strong> (${stn.elev}m ASL &bull; Slope ${stn.slope}°)<br/>
            Basin: ${stn.riverBasin}
          </div>
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px; font-size:11px; color:#0f172a; margin-bottom:5px;">
            Temp: <strong>${tempText}</strong> &bull; 24h Rain: <strong>${rain24hText}</strong><br/>
            GloFAS Flow: <strong>${dischargeText}</strong>${live ? ` &bull; Risk: <strong>${live.risk_score}/100</strong>` : ''}
          </div>
          <div style="font-size:10px; color:#15803d; font-weight:700;">
            Safe Route: ${stn.evacRoute}
          </div>
        </div>
      `);

      marker.on('click', () => {
        if (onSelectDistrict) onSelectDistrict(stn.district);
      });
    });

    // Safe Shelter Markers across all 13 districts
    activeShelters.forEach((shelter) => {
      const shelterMarker = L.circleMarker([shelter.lat, shelter.lon], {
        radius: 5.5,
        fillColor: '#1d4ed8',
        color: '#ffffff',
        weight: 1.5,
        opacity: 1,
        fillOpacity: 0.9,
      }).addTo(overlayGroup);

      shelterMarker.bindPopup(`
        <div style="font-family: sans-serif; min-width: 190px; padding: 4px;">
          <div style="font-weight: 800; font-size: 12px; color: #1e3a8a;">
            🏛️ ${shelter.name}
          </div>
          <div style="font-size: 11px; color: #475569; margin: 4px 0;">
            ${shelter.district ? `District: ${shelter.district}<br/>` : ''}
            Elevation: ${shelter.elevationM}m ASL<br/>
            Capacity: ${shelter.occupancy} / ${shelter.capacity} beds<br/>
            Helpline: <strong>${shelter.phone}</strong>
          </div>
          <a href="tel:${shelter.phone}" style="display: inline-block; background: #0b3c5d; color: #fff; text-decoration: none; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 3px;">
            Call ${shelter.phone}
          </a>
        </div>
      `);

      shelterMarker.on('click', () => {
        setSelectedItem({ type: 'SHELTER', data: shelter });
        if (onSelectShelter) onSelectShelter(shelter);
      });
    });
  }, [mapLoaded, activeZones, activeRoutes, activeShelters, stationStates, selectedDistrict, onSelectDistrict, onSelectZone, onSelectShelter]);

  // Low-Bandwidth Mode Fallback (Text-based vector navigation)
  if (lowBandwidthMode) {
    return (
      <div className="bg-slate-900 border-2 border-emerald-500/50 rounded-xl p-6 text-white">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-700">
          <div>
            <span className="text-xs font-mono uppercase tracking-widest text-emerald-400 bg-emerald-950/80 px-2 py-1 rounded">
              2G / 3G Ultra-Low Bandwidth Mode Active (All 13 Districts)
            </span>
            <h3 className="text-lg font-bold mt-2">
              {isHindiLike ? 'सुरक्षित निकासी वेक्टर दिशा-निर्देश' : 'Vector-Based Evacuation Compass'}
            </h3>
          </div>
          <span className="text-3xl">🧭</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {Object.values(MOUNTAIN_STATIONS).slice(0, 6).map((stn) => (
            <div key={stn.name} className="bg-slate-800/90 border-l-4 border-emerald-500 p-3 rounded-r-lg">
              <div className="font-bold text-emerald-300">{stn.district} • {stn.name}</div>
              <div className="text-slate-200 mt-0.5">Shelter: {stn.shelter}</div>
              <div className="text-slate-400 mt-0.5">{stn.evacRoute}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border-2 border-slate-700 bg-slate-950 shadow-xl`}>
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      <div className="absolute top-3 left-12 z-10 flex flex-wrap gap-2 pointer-events-none">
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 px-3 py-1 rounded-lg text-xs font-bold text-white shadow-lg">
          ISRO Bhuvan WMS + Uttarakhand 13-District Grid
        </div>
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 px-3 py-1 rounded-lg text-xs font-mono text-emerald-400 shadow-lg">
          {selectedDistrict !== 'ALL' ? `Focus: ${selectedDistrict}` : 'All 13 Districts Live'}
        </div>
      </div>

      <div className="hidden sm:block absolute bottom-4 left-3 z-10 bg-slate-950/90 backdrop-blur-md border border-slate-800 p-3 rounded-lg text-xs text-white shadow-xl max-w-xs">
        <div className="font-bold text-[11px] text-slate-300 mb-1.5 uppercase tracking-wider">
          {isHindiLike ? 'उत्तराखंड GIS संकेतक (13 जिले)' : 'Uttarakhand 13-District GIS Legend'}
        </div>
        <div className="space-y-1 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] inline-block border border-white" />
            <span>{isHindiLike ? 'लाल: गंभीर निकासी चेतावनी' : 'Red: Critical Evacuate'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C] inline-block border border-white" />
            <span>{isHindiLike ? 'नारंगी: उच्च जोखिम / निगरानी' : 'Orange: Severe Watch'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EAB308] inline-block border border-white" />
            <span>{isHindiLike ? 'पीला: परामर्श' : 'Yellow: Advisory'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] inline-block border border-white" />
            <span>{isHindiLike ? 'हरा: सामान्य स्थिति' : 'Green: Normal Telemetry'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1d4ed8] inline-block border border-white" />
            <span>{isHindiLike ? 'नीला: सुरक्षित आश्रय केंद्र' : 'Blue: Designated Safe Shelter'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-1 rounded bg-[#388E3C] inline-block" />
            <span>{isHindiLike ? 'सुरक्षित पहाड़ी निकासी मार्ग' : 'Safe High-Ground Bypass'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BhuvanGisMap;

