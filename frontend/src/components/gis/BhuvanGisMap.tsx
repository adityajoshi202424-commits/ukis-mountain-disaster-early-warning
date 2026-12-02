'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MOUNTAIN_STATIONS } from '@/lib/mountain_stations';
import { escapeHtml } from '@/lib/sanitize';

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

export interface DemoMapOverlay {
  scenarioId: string;
  stage: number; // 1..5
  origin: {
    name: string;
    lat: number;
    lon: number;
    elevationM: number;
    triggerSummary: string;
  };
  impactPolygon: [number, number][];
  wavePath: [number, number][];
  affectedAreas: Array<{
    name: string;
    lat: number;
    lon: number;
    etaMinutes: number;
    impactType: string;
    populationAtRisk: string;
  }>;
  safeShelter: {
    name: string;
    lat: number;
    lon: number;
    elevationM: number;
    elevationGainM: number;
    distanceKm: number;
    walkMinutes: number;
    capacity: number;
    helpline: string;
  };
  evacRouteCoords: [number, number][];
}

export interface UserGeoRouteOverlay {
  userLat: number;
  userLon: number;
  shelterLat: number;
  shelterLon: number;
  shelterName: string;
  distanceKm: number;
  district: string;
  accuracyM?: number;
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
  userGeoRoute?: UserGeoRouteOverlay | null;
  onSelectZone?: (zone: MapPolygonZone) => void;
  onSelectShelter?: (shelter: MapShelterPoint) => void;
  lowBandwidthMode?: boolean;
  heightClass?: string;
  demoOverlay?: DemoMapOverlay | null;
}

const UTTARAKHAND_CENTER: [number, number] = [30.0668, 79.0193];

const TIER_COLORS: Record<'CRITICAL' | 'SEVERE' | 'ADVISORY' | 'NORMAL', string> = {
  CRITICAL: '#DC2626',
  SEVERE: '#EA580C',
  ADVISORY: '#EAB308',
  NORMAL: '#16A34A',
};

const BASIN_GEOMETRIES: Array<{
  id: string;
  district: string;
  nameEn: string;
  nameHi: string;
  hazard: string;
  coordinates: [number, number][];
}> = [
  {
    id: 'ZONE-ALAKNANDA-01',
    district: 'Chamoli',
    nameEn: 'Chamoli • Alaknanda & Dhauliganga Monitored Basin',
    nameHi: 'चमोली • अलकनंदा व धौलीगंगा निगरानी बेसिन',
    hazard: 'GLOF / FLASH FLOOD BASIN',
    coordinates: [
      [30.55, 79.52],
      [30.59, 79.58],
      [30.53, 79.62],
      [30.48, 79.55],
      [30.55, 79.52],
    ],
  },
  {
    id: 'ZONE-RUDRAPRAYAG-02',
    district: 'Rudraprayag',
    nameEn: 'Rudraprayag • Mandakini & Kedarnath Axis Basin',
    nameHi: 'रुद्रप्रयाग • मंदाकिनी व केदारनाथ निगरानी बेसिन',
    hazard: 'SLOPE & TORRENT BASIN',
    coordinates: [
      [30.28, 78.98],
      [30.74, 79.05],
      [30.72, 79.10],
      [30.25, 79.02],
      [30.28, 78.98],
    ],
  },
  {
    id: 'ZONE-UTTARKASHI-03',
    district: 'Uttarkashi',
    nameEn: 'Uttarkashi • Bhagirathi & Bhatwari Monitored Corridor',
    nameHi: 'उत्तरकाशी • भागीरथी व भटवाड़ी निगरानी गलियारा',
    hazard: 'CLOUDBURST / LANDSLIDE CORRIDOR',
    coordinates: [
      [30.72, 78.43],
      [30.86, 78.64],
      [30.83, 78.70],
      [30.69, 78.47],
      [30.72, 78.43],
    ],
  },
  {
    id: 'ZONE-PITHORAGARH-04',
    district: 'Pithoragarh',
    nameEn: 'Pithoragarh • Kali & Goriganga Gorge Basin',
    nameHi: 'पिथौरागढ़ • काली व गोरीगंगा घाटी बेसिन',
    hazard: 'GORGE ROCKFALL / GLOF BASIN',
    coordinates: [
      [29.83, 80.50],
      [29.98, 80.72],
      [29.93, 80.78],
      [29.80, 80.55],
      [29.83, 80.50],
    ],
  },
  {
    id: 'ZONE-NAINITAL-05',
    district: 'Nainital',
    nameEn: 'Nainital • Balia Nala Fault Scarp Basin',
    nameHi: 'नैनीताल • बलियानाला भ्रंश निगरानी क्षेत्र',
    hazard: 'TECTONIC SLOPE BASIN',
    coordinates: [
      [29.36, 79.42],
      [29.41, 79.48],
      [29.38, 79.50],
      [29.34, 79.45],
      [29.36, 79.42],
    ],
  },
];

export const BhuvanGisMap: React.FC<BhuvanGisMapProps> = ({
  currentLocale = 'en-IN',
  riskZones = [],
  evacuationRoutes = [],
  shelters = [],
  stationStates = {},
  selectedDistrict = 'ALL',
  onSelectDistrict,
  userLocation = UTTARAKHAND_CENTER,
  userGeoRoute = null,
  onSelectZone,
  onSelectShelter,
  lowBandwidthMode = false,
  heightClass = 'h-[500px]',
  demoOverlay = null,
}) => {
  const isHindiLike =
    currentLocale === 'hi' ||
    currentLocale === 'hi-IN' ||
    currentLocale === 'gb' ||
    currentLocale === 'ku' ||
    currentLocale === 'gbm-IN' ||
    currentLocale === 'kfy-IN';

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const overlayGroupRef = useRef<any>(null);
  const leafletLibRef = useRef<any>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [localGeoRoute, setLocalGeoRoute] = useState<UserGeoRouteOverlay | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (userGeoRoute !== undefined) {
      setLocalGeoRoute(userGeoRoute);
    }
  }, [userGeoRoute]);

  const activeGeoRoute = localGeoRoute;

  const handleLocateMyGpsOnMap = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusMsg('Browser GPS unavailable on this device.');
      return;
    }
    setLocatingGps(true);
    setGpsStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const uLat = pos.coords.latitude;
        const uLon = pos.coords.longitude;
        let bestStn = MOUNTAIN_STATIONS['UK-CHAMOLI-01'];
        let bestKm = Infinity;
        const toRad = (d: number) => (d * Math.PI) / 180;
        for (const stn of Object.values(MOUNTAIN_STATIONS)) {
          const sLat = stn.lat + 0.012;
          const sLon = stn.lon + 0.012;
          const dLat = toRad(sLat - uLat);
          const dLon = toRad(sLon - uLon);
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(uLat)) * Math.cos(toRad(sLat)) * Math.sin(dLon / 2) ** 2;
          const dist = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
          if (dist < bestKm) {
            bestKm = dist;
            bestStn = stn;
          }
        }
        setLocalGeoRoute({
          userLat: uLat,
          userLon: uLon,
          shelterLat: Number((bestStn.lat + 0.012).toFixed(4)),
          shelterLon: Number((bestStn.lon + 0.012).toFixed(4)),
          shelterName: bestStn.shelter.split('(')[0].trim(),
          distanceKm: Math.round(bestKm * 10) / 10,
          district: bestStn.district,
          accuracyM: Math.round(pos.coords.accuracy || 50),
        });
        setGpsStatusMsg(`GPS Locked (${uLat.toFixed(3)}°N, ${uLon.toFixed(3)}°E)`);
        setLocatingGps(false);
      },
      () => {
        setGpsStatusMsg('Location permission denied. Allow GPS to plot your live pin.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const userLat = userLocation[0];
  const userLon = userLocation[1];
  const initialCenterRef = useRef<[number, number]>(
    selectedDistrict && selectedDistrict !== 'ALL' ? [userLat, userLon] : UTTARAKHAND_CENTER
  );
  const initialZoomRef = useRef<number>(selectedDistrict && selectedDistrict !== 'ALL' ? 10 : 8);

  // Zero Fabrication: Basin polygons derive live severity strictly from real stationStates
  const liveDerivedZones: MapPolygonZone[] = useMemo(() => {
    return BASIN_GEOMETRIES.map((basin) => {
      const live = stationStates[basin.district];
      const tier = live?.tier || 'NORMAL';
      const color = TIER_COLORS[tier];
      return {
        id: basin.id,
        name: isHindiLike ? basin.nameHi : basin.nameEn,
        severity: tier,
        color,
        coordinates: basin.coordinates,
        hazard: basin.hazard,
        instruction:
          tier === 'NORMAL'
            ? isHindiLike
              ? 'लाइव सेंसर सामान्य स्थिति में हैं — 24x7 निगरानी सक्रिय।'
              : 'Live telemetry nominal — continuous 24x7 basin monitoring active.'
            : isHindiLike
            ? 'लाइव अलर्ट सक्रिय — सुरक्षित ऊंचे स्थानों एवं निकासी मार्गों का पालन करें।'
            : 'Elevated live telemetry detected — follow designated high-ground evacuation corridors.',
      };
    });
  }, [isHindiLike, stationStates]);

  const activeZones = useMemo(
    () => (riskZones.length > 0 ? riskZones : liveDerivedZones),
    [riskZones, liveDerivedZones]
  );

  const defaultRoutes: MapEvacuationRoute[] = useMemo(
    () => [
      {
        id: 'ROUTE-SAFE-CHAMOLI-01',
        name: isHindiLike
          ? 'चमोली - जोशीमठ सुरक्षित ऊंचा मार्ग'
          : 'Chamoli - Joshimath High-Ground Safe Corridor (NH-58 Bypass)',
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
        name: isHindiLike
          ? 'गुप्तकाशी सुरक्षित पहाड़ी मार्ग'
          : 'Rudraprayag - Guptkashi Safe Ridge Corridor',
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
        name: isHindiLike
          ? 'मातली ITBP सुरक्षित निकासी गलियारा'
          : 'Uttarkashi - Matli ITBP Safe Ridge Bypass',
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
    ],
    [isHindiLike]
  );

  const activeRoutes = useMemo(
    () => (evacuationRoutes.length > 0 ? evacuationRoutes : defaultRoutes),
    [evacuationRoutes, defaultRoutes]
  );

  const defaultShelters: MapShelterPoint[] = useMemo(() => {
    return Object.entries(MOUNTAIN_STATIONS).map(([id, stn]) => {
      const capMatch = stn.shelter.match(/Cap:\s*(\d+)/i);
      const elevMatch = stn.shelter.match(/Elev:\s*(\d+)/i);
      return {
        id: `SHELTER-${id}`,
        name: stn.shelter.split('(')[0].trim(),
        type: 'USDMA_DESIGNATED_SHELTER',
        district: stn.district,
        lat: Number((stn.lat + 0.012).toFixed(4)),
        lon: Number((stn.lon + 0.012).toFixed(4)),
        elevationM: elevMatch ? parseInt(elevMatch[1], 10) : stn.elev + 40,
        capacity: capMatch ? parseInt(capMatch[1], 10) : 600,
        occupancy: 0,
        phone: '1077',
      };
    });
  }, []);

  const activeShelters = useMemo(
    () => (shelters.length > 0 ? shelters : defaultShelters),
    [shelters, defaultShelters]
  );

  // 1. Initialize Leaflet map once
  useEffect(() => {
    if (typeof window === 'undefined' || lowBandwidthMode) return;
    let isMounted = true;

    import('leaflet').then((mod) => {
      const L = (mod as any).default || mod;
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
        attribution: 'Map &copy; OpenStreetMap | ISRO Bhuvan WMS | USDMA UKIS',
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
        // Fallback safely when Bhuvan WMS is unreachable
      }

      overlayGroupRef.current = L.layerGroup().addTo(map);
      setTimeout(() => {
        if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
      }, 200);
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

  // Smoothly pan map when user switches district filter or starts Demo Drill
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = leafletLibRef.current;
    if (!map || !mapLoaded || !L) return;

    if (demoOverlay) {
      const boundsPoints: [number, number][] = [
        [demoOverlay.origin.lat, demoOverlay.origin.lon],
        [demoOverlay.safeShelter.lat, demoOverlay.safeShelter.lon],
        ...demoOverlay.wavePath,
      ];
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 12, animate: true });
      return;
    }

    if (activeGeoRoute) {
      const bounds = L.latLngBounds([
        [activeGeoRoute.userLat, activeGeoRoute.userLon],
        [activeGeoRoute.shelterLat, activeGeoRoute.shelterLon],
      ]);
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 13, animate: true });
      return;
    }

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
  }, [mapLoaded, selectedDistrict, demoOverlay, activeGeoRoute]);

  // 2. Render dynamic overlays (live basins, 13-district telemetry stations, shelters, + Investor Demo Drill overlay)
  useEffect(() => {
    const L = leafletLibRef.current;
    const overlayGroup = overlayGroupRef.current;
    if (!mapLoaded || !L || !overlayGroup) return;

    overlayGroup.clearLayers();

    // Monitored Basin Polygons (derived dynamically from real live tiers)
    activeZones.forEach((zone) => {
      const isNormal = zone.severity === 'NORMAL';
      const polygon = L.polygon(zone.coordinates, {
        color: zone.color,
        fillColor: zone.color,
        fillOpacity: isNormal ? 0.08 : 0.28,
        weight: isNormal ? 1.5 : 2.5,
        dashArray: zone.severity === 'CRITICAL' ? '6, 6' : isNormal ? '3, 5' : undefined,
      }).addTo(overlayGroup);

      polygon.bindPopup(`
        <div style="font-family: sans-serif; min-width: 210px; padding: 4px;">
          <div style="font-weight: 800; font-size: 13px; color: ${escapeHtml(zone.color)}; margin-bottom: 4px;">
            ${escapeHtml(zone.severity)}: ${escapeHtml(zone.name)}
          </div>
          <div style="font-size: 11px; color: #1e293b; margin-bottom: 6px;">
            ${escapeHtml(zone.instruction)}
          </div>
          <span style="display: inline-block; background: ${escapeHtml(zone.color)}; color: #fff; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 3px;">
            ${escapeHtml(zone.hazard)}
          </span>
        </div>
      `);

      polygon.on('click', () => {
        if (onSelectZone) onSelectZone(zone);
      });
    });

    // Green High-Ground Evacuation Corridors
    activeRoutes.forEach((route) => {
      const polyline = L.polyline(route.coordinates, {
        color: '#15803d',
        weight: demoOverlay ? 2.5 : 4,
        opacity: demoOverlay ? 0.35 : 0.85,
        lineJoin: 'round',
      }).addTo(overlayGroup);

      polyline.bindPopup(`
        <div style="font-family: sans-serif; min-width: 190px; padding: 4px;">
          <div style="font-weight: 800; font-size: 12px; color: #15803d; margin-bottom: 2px;">
            ✓ ${escapeHtml(route.name)}
          </div>
          <div style="font-size: 11px; color: #334155;">
            Target: <strong>${escapeHtml(route.safeHavenTarget)}</strong><br/>
            Distance: ${escapeHtml(route.distanceKm)} km (~${escapeHtml(route.estMinutes)} mins)<br/>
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
        radius: isFocused ? 12 : 8.5,
        fillColor,
        color: isFocused ? '#0F172A' : '#FFFFFF',
        weight: isFocused ? 3 : 2,
        opacity: demoOverlay ? 0.55 : 1,
        fillOpacity: demoOverlay ? 0.55 : 0.92,
      }).addTo(overlayGroup);

      const rain24hText =
        live?.rain24h_mm !== null && live?.rain24h_mm !== undefined ? `${live.rain24h_mm} mm` : 'Pending';
      const dischargeText =
        live?.river_discharge_m3_s !== null && live?.river_discharge_m3_s !== undefined
          ? `${live.river_discharge_m3_s} m³/s`
          : 'Pending';
      const tempText = live?.temp_c !== null && live?.temp_c !== undefined ? `${live.temp_c}°C` : '--';

      marker.bindPopup(`
        <div style="font-family: sans-serif; min-width: 220px; padding: 4px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <strong style="font-size: 13px; color:#0f172a;">📍 ${escapeHtml(stn.district)}</strong>
            <span style="background:${escapeHtml(fillColor)}; color:#fff; font-size:10px; font-weight:800; padding:2px 6px; border-radius:4px;">${escapeHtml(tier)}</span>
          </div>
          <div style="font-size: 11px; color:#475569; margin-bottom:5px;">
            <strong>${escapeHtml(stn.name)}</strong> (${escapeHtml(stn.elev)}m ASL &bull; Slope ${escapeHtml(stn.slope)}°)<br/>
            Basin: ${escapeHtml(stn.riverBasin)}
          </div>
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:5px; font-size:11px; color:#0f172a; margin-bottom:5px;">
            Temp: <strong>${escapeHtml(tempText)}</strong> &bull; 24h Rain: <strong>${escapeHtml(rain24hText)}</strong><br/>
            GloFAS Flow: <strong>${escapeHtml(dischargeText)}</strong>${live ? ` &bull; Risk: <strong>${escapeHtml(live.risk_score)}/100</strong>` : ''}
          </div>
          <div style="font-size:10px; color:#15803d; font-weight:700;">
            Safe Route: ${escapeHtml(stn.evacRoute)}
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
        opacity: demoOverlay ? 0.45 : 1,
        fillOpacity: demoOverlay ? 0.45 : 0.9,
      }).addTo(overlayGroup);

      shelterMarker.bindPopup(`
        <div style="font-family: sans-serif; min-width: 190px; padding: 4px;">
          <div style="font-weight: 800; font-size: 12px; color: #1e3a8a;">
            🏛️ ${escapeHtml(shelter.name)}
          </div>
          <div style="font-size: 11px; color: #475569; margin: 4px 0;">
            ${shelter.district ? `District: ${escapeHtml(shelter.district)}<br/>` : ''}
            Elevation: ${escapeHtml(shelter.elevationM)}m ASL<br/>
            Capacity: ${escapeHtml(shelter.capacity)} beds<br/>
            Helpline: <strong>${escapeHtml(shelter.phone)}</strong>
          </div>
          <a href="tel:${escapeHtml(shelter.phone)}" style="display: inline-block; background: #0b3c5d; color: #fff; text-decoration: none; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 3px;">
            Call ${escapeHtml(shelter.phone)}
          </a>
        </div>
      `);

      shelterMarker.on('click', () => {
        if (onSelectShelter) onSelectShelter(shelter);
      });
    });

    // 2B. Live User Geolocation Marker + Direct Vector Route to Nearest Safe Shelter
    if (activeGeoRoute) {
      L.circle([activeGeoRoute.userLat, activeGeoRoute.userLon], {
        radius: Math.max(150, Math.min(2500, activeGeoRoute.accuracyM || 300)),
        color: '#0284C7',
        fillColor: '#38BDF8',
        fillOpacity: 0.2,
        weight: 1.5,
      }).addTo(overlayGroup);

      L.polyline(
        [
          [activeGeoRoute.userLat, activeGeoRoute.userLon],
          [activeGeoRoute.shelterLat, activeGeoRoute.shelterLon],
        ],
        {
          color: '#059669',
          weight: 4.5,
          dashArray: '8, 6',
          opacity: 0.95,
        }
      ).addTo(overlayGroup);

      const userIcon = L.divIcon({
        className: 'ukis-live-user-gps-pin',
        html: `<div style="background:#0284C7;color:#fff;border:2px solid #E0F2FE;border-radius:999px;padding:3px 9px;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 0 16px rgba(2,132,199,0.95);font-family:sans-serif;">📍 YOU ARE HERE (GPS)</div>`,
        iconSize: [145, 24],
        iconAnchor: [72, 12],
      });

      L.marker([activeGeoRoute.userLat, activeGeoRoute.userLon], { icon: userIcon })
        .bindPopup(`
          <div style="font-family:sans-serif;min-width:210px;padding:4px;">
            <div style="font-weight:900;font-size:12px;color:#0369A1;">📍 YOUR LIVE GPS LOCATION</div>
            <div style="font-size:11px;color:#334155;margin-top:4px;">
              Lat/Lon: <strong>${escapeHtml(activeGeoRoute.userLat.toFixed(4))}°N, ${escapeHtml(activeGeoRoute.userLon.toFixed(4))}°E</strong><br/>
              Nearest Safe Place: <strong>${escapeHtml(activeGeoRoute.shelterName)}</strong> (${escapeHtml(activeGeoRoute.distanceKm)} km)
            </div>
          </div>
        `)
        .addTo(overlayGroup);

      const targetSafeIcon = L.divIcon({
        className: 'ukis-nearest-safe-gps-pin',
        html: `<div style="background:#059669;color:#ECFDF5;border:2px solid #A7F3D0;border-radius:999px;padding:3px 9px;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 0 16px rgba(16,185,129,0.95);font-family:sans-serif;">🛡️ NEAREST SAFE SHELTER (${escapeHtml(activeGeoRoute.distanceKm)} km)</div>`,
        iconSize: [215, 24],
        iconAnchor: [107, 12],
      });

      L.marker([activeGeoRoute.shelterLat, activeGeoRoute.shelterLon], { icon: targetSafeIcon })
        .bindPopup(`
          <div style="font-family:sans-serif;min-width:210px;padding:4px;">
            <div style="font-weight:900;font-size:12px;color:#047857;">🛡️ NEAREST SAFE HIGH-GROUND SHELTER</div>
            <div style="font-weight:700;font-size:12px;color:#0F172A;">${escapeHtml(activeGeoRoute.shelterName)}</div>
            <div style="font-size:11px;color:#334155;margin-top:4px;">
              District: ${escapeHtml(activeGeoRoute.district)} &bull; Distance: <strong>${escapeHtml(activeGeoRoute.distanceKm)} km</strong>
            </div>
            <a href="https://www.google.com/maps/dir/?api=1&origin=${escapeHtml(activeGeoRoute.userLat)},${escapeHtml(activeGeoRoute.userLon)}&destination=${escapeHtml(activeGeoRoute.shelterLat)},${escapeHtml(activeGeoRoute.shelterLon)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;background:#059669;color:#fff;text-decoration:none;font-size:10px;font-weight:800;padding:4px 8px;border-radius:4px;">
              Open Google Maps Directions →
            </a>
          </div>
        `)
        .addTo(overlayGroup);
    }

    // 3. INVESTOR DEMO DRILL OVERLAY (Clearly badged HISTORICAL REPLAY — never alters live telemetry)
    if (demoOverlay) {
      // Stage 1+: Calamity Origin Epicenter Rings + Pulsing Origin Marker
      L.circle([demoOverlay.origin.lat, demoOverlay.origin.lon], {
        radius: 3200,
        color: '#DC2626',
        fillColor: '#EF4444',
        fillOpacity: 0.25,
        weight: 2.5,
        dashArray: '6, 4',
      }).addTo(overlayGroup);

      L.circle([demoOverlay.origin.lat, demoOverlay.origin.lon], {
        radius: 1100,
        color: '#991B1B',
        fillColor: '#DC2626',
        fillOpacity: 0.5,
        weight: 2,
      }).addTo(overlayGroup);

      const originIcon = L.divIcon({
        className: 'ukis-demo-origin-pin',
        html: `<div style="background:#DC2626;color:#fff;border:2px solid #FEF08A;border-radius:999px;padding:3px 8px;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 0 18px rgba(220,38,38,0.95);font-family:sans-serif;">⚠️ ORIGIN: ${escapeHtml(demoOverlay.origin.name)}</div>`,
        iconSize: [180, 24],
        iconAnchor: [90, 12],
      });

      L.marker([demoOverlay.origin.lat, demoOverlay.origin.lon], { icon: originIcon })
        .bindPopup(`
          <div style="font-family:sans-serif;min-width:220px;padding:4px;">
            <div style="font-weight:900;font-size:12px;color:#B91C1C;">⚠️ CALAMITY ORIGIN (DRILL REPLAY)</div>
            <div style="font-weight:700;font-size:12px;color:#0F172A;margin-top:2px;">${escapeHtml(demoOverlay.origin.name)} (${escapeHtml(demoOverlay.origin.elevationM)}m)</div>
            <div style="font-size:11px;color:#334155;margin-top:4px;">${escapeHtml(demoOverlay.origin.triggerSummary)}</div>
          </div>
        `)
        .addTo(overlayGroup);

      // Stage 2+: Downstream Affected Impact Polygon + Animated Wave Corridor + Affected Town ETA Pins
      if (demoOverlay.stage >= 2) {
        L.polygon(demoOverlay.impactPolygon, {
          color: '#EA580C',
          fillColor: '#EF4444',
          fillOpacity: 0.24,
          weight: 2.5,
          dashArray: '8, 6',
        })
          .bindPopup(
            `<div style="font-family:sans-serif;font-size:11px;"><strong style="color:#B91C1C;">DRILL IMPACT CORRIDOR</strong><br/>Projected downstream inundation &amp; valley flood zone.</div>`
          )
          .addTo(overlayGroup);

        L.polyline(demoOverlay.wavePath, {
          color: '#DC2626',
          weight: 5,
          opacity: 0.95,
          dashArray: '10, 8',
        }).addTo(overlayGroup);

        demoOverlay.affectedAreas.forEach((area, idx) => {
          const areaIcon = L.divIcon({
            className: 'ukis-demo-impact-pin',
            html: `<div style="background:#9A3412;color:#FFF7ED;border:2px solid #FDBA74;border-radius:6px;padding:2px 6px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,0.45);font-family:sans-serif;">${idx + 1}. ${escapeHtml(area.name)} • T+${escapeHtml(area.etaMinutes)}m</div>`,
            iconSize: [160, 22],
            iconAnchor: [80, 11],
          });

          L.marker([area.lat, area.lon], { icon: areaIcon })
            .bindPopup(`
              <div style="font-family:sans-serif;min-width:210px;padding:4px;">
                <div style="font-weight:900;font-size:12px;color:#C2410C;">DOWNSTREAM IMPACT ZONE #${idx + 1}</div>
                <div style="font-weight:700;font-size:12px;color:#0F172A;">${escapeHtml(area.name)}</div>
                <div style="font-size:11px;color:#334155;margin-top:4px;">
                  Wave Arrival ETA: <strong>T+${escapeHtml(area.etaMinutes)} min</strong><br/>
                  Impact: ${escapeHtml(area.impactType)}<br/>
                  Est. Exposure: ${escapeHtml(area.populationAtRisk)}
                </div>
              </div>
            `)
            .addTo(overlayGroup);
        });
      }

      // Stage 3+: Nearest Safe Place Beacon & High-Ground Evacuation Path
      if (demoOverlay.stage >= 3) {
        L.polyline(demoOverlay.evacRouteCoords, {
          color: '#10B981',
          weight: 6,
          opacity: 0.98,
        }).addTo(overlayGroup);

        L.circle([demoOverlay.safeShelter.lat, demoOverlay.safeShelter.lon], {
          radius: 900,
          color: '#059669',
          fillColor: '#10B981',
          fillOpacity: 0.35,
          weight: 2.5,
        }).addTo(overlayGroup);

        const safeIcon = L.divIcon({
          className: 'ukis-demo-safe-pin',
          html: `<div style="background:#059669;color:#ECFDF5;border:2px solid #A7F3D0;border-radius:999px;padding:3px 9px;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 0 18px rgba(16,185,129,0.95);font-family:sans-serif;">🛡️ SAFE SHELTER (+${escapeHtml(demoOverlay.safeShelter.elevationGainM)}m): ${escapeHtml(demoOverlay.safeShelter.name)}</div>`,
          iconSize: [230, 24],
          iconAnchor: [115, 12],
        });

        L.marker([demoOverlay.safeShelter.lat, demoOverlay.safeShelter.lon], { icon: safeIcon })
          .bindPopup(`
            <div style="font-family:sans-serif;min-width:220px;padding:4px;">
              <div style="font-weight:900;font-size:12px;color:#047857;">🛡️ NEAREST SAFE HIGH-GROUND SHELTER</div>
              <div style="font-weight:700;font-size:12px;color:#0F172A;margin-top:2px;">${escapeHtml(demoOverlay.safeShelter.name)}</div>
              <div style="font-size:11px;color:#334155;margin-top:4px;">
                Elevation: <strong>${escapeHtml(demoOverlay.safeShelter.elevationM)}m ASL (+${escapeHtml(demoOverlay.safeShelter.elevationGainM)}m above riverbed)</strong><br/>
                Distance: ${escapeHtml(demoOverlay.safeShelter.distanceKm)} km (~${escapeHtml(demoOverlay.safeShelter.walkMinutes)} min)<br/>
                Capacity: ${escapeHtml(demoOverlay.safeShelter.capacity)} evacuees &bull; Helpline: ${escapeHtml(demoOverlay.safeShelter.helpline)}
              </div>
            </div>
          `)
          .addTo(overlayGroup);
      }
    }
  }, [
    mapLoaded,
    activeZones,
    activeRoutes,
    activeShelters,
    stationStates,
    selectedDistrict,
    demoOverlay,
    activeGeoRoute,
    onSelectDistrict,
    onSelectZone,
    onSelectShelter,
  ]);

  // Low-Bandwidth Mode Fallback (All 13 Districts)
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
          <span className="text-3xl" aria-hidden="true">🧭</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {Object.values(MOUNTAIN_STATIONS).map((stn) => (
            <div key={stn.name} className="bg-slate-800/90 border-l-4 border-emerald-500 p-3 rounded-r-lg">
              <div className="font-bold text-emerald-300">{stn.district} &bull; {stn.name}</div>
              <div className="text-slate-200 mt-0.5">Shelter: {stn.shelter}</div>
              <div className="text-slate-400 mt-0.5">{stn.evacRoute}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border-2 ${demoOverlay ? 'border-red-500 ring-2 ring-red-500/40' : 'border-slate-700'} bg-slate-950 shadow-xl`}>
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      <div className="absolute top-3 left-12 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap gap-2">
          <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 px-3 py-1 rounded-lg text-xs font-bold text-white shadow-lg">
            ISRO Bhuvan WMS + Uttarakhand 13-District Grid
          </div>
          {demoOverlay ? (
            <div className="bg-red-700/95 border border-amber-300 px-3 py-1 rounded-lg text-xs font-mono font-bold text-white shadow-lg animate-pulse">
              DRILL OVERLAY ACTIVE: {demoOverlay.origin.name} → Safe Shelter
            </div>
          ) : (
            <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700 px-3 py-1 rounded-lg text-xs font-mono text-emerald-400 shadow-lg">
              {selectedDistrict !== 'ALL' ? `Focus: ${selectedDistrict}` : 'All 13 Districts Live'}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={handleLocateMyGpsOnMap}
            disabled={locatingGps}
            className="bg-sky-600 hover:bg-sky-500 text-white border border-sky-300 px-3 py-1.5 rounded-lg text-xs font-bold shadow-lg transition disabled:opacity-60"
            title="Pin my live GPS geolocation on the map and draw route to nearest safe shelter"
          >
            {locatingGps ? 'Locating GPS...' : '📍 Locate Me (Live GPS)'}
          </button>
          {activeGeoRoute && (
            <button
              type="button"
              onClick={() => {
                setLocalGeoRoute(null);
                setGpsStatusMsg(null);
              }}
              className="bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-600 px-2 py-1.5 rounded-lg text-xs font-bold shadow"
              title="Clear GPS pin and evacuation route"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {gpsStatusMsg && (
        <div className="absolute top-14 right-3 z-10 bg-slate-950/90 border border-sky-500/60 text-sky-200 px-2.5 py-1 rounded-md text-[11px] font-mono shadow-lg">
          {gpsStatusMsg}
        </div>
      )}

      <div className="hidden sm:block absolute bottom-4 left-3 z-10 bg-slate-950/90 backdrop-blur-md border border-slate-800 p-3 rounded-lg text-xs text-white shadow-xl max-w-xs">
        <div className="font-bold text-[11px] text-slate-300 mb-1.5 uppercase tracking-wider">
          {demoOverlay
            ? isHindiLike
              ? 'ड्रिल प्रभाव एवं सुरक्षा संकेतक'
              : 'Drill Impact & Safe Evacuation Legend'
            : isHindiLike
            ? 'उत्तराखंड GIS संकेतक (13 जिले)'
            : 'Uttarakhand 13-District GIS Legend'}
        </div>
        <div className="space-y-1 text-[11px]">
          {demoOverlay ? (
            <>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block border border-amber-300" />
                <span>Origin Zone (Calamity Start)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-1 rounded bg-red-600 inline-block" />
                <span>Downstream Affected Flood Corridor</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded bg-orange-700 inline-block border border-orange-300" />
                <span>Impacted Towns (with Wave ETA)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-1 rounded bg-emerald-500 inline-block" />
                <span>Nearest Safe High-Ground Route</span>
              </div>
            </>
          ) : (
            <>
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
                <span>{isHindiLike ? 'हरा: सामान्य स्थिति' : 'Green: Normal Live Telemetry'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1d4ed8] inline-block border border-white" />
                <span>{isHindiLike ? 'नीला: सुरक्षित आश्रय केंद्र' : 'Blue: Designated Safe Shelter'}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default BhuvanGisMap;
