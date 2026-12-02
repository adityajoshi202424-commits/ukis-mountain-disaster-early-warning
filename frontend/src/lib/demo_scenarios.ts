import type { DemoMapOverlay } from '@/components/gis/BhuvanGisMap';
import type { DmmcLocale } from '@/lib/dmmc_localization';
import type { UttarakhandDistrict } from '@/types/shared_cap';

export interface DemoScenario {
  id: string;
  shortLabel: string;
  title: string;
  historicalReference: string;
  district: UttarakhandDistrict;
  hazardType: 'GLOF_FLASH_FLOOD' | 'CLOUDBURST_FLASH_FLOOD' | 'LANDSLIDE_DAM_SURGE';
  peakDischargeM3s: number;
  waveVelocityMs: number;
  rainfallPeakMmHr: number;
  leadTimeMinutes: number;
  origin: DemoMapOverlay['origin'];
  impactPolygon: [number, number][];
  wavePath: [number, number][];
  affectedAreas: DemoMapOverlay['affectedAreas'];
  safeShelter: DemoMapOverlay['safeShelter'] & {
    routeSummary: string;
    avoidRoad: string;
    facilities: string[];
  };
  evacRouteCoords: [number, number][];
  smsByLocale: Record<DmmcLocale, string>;
  voiceByLocale: Record<DmmcLocale, string>;
}

export const INVESTOR_DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'chamoli-rishiganga-glof',
    shortLabel: 'Chamoli GLOF (2021 Ref)',
    title: 'Chamoli • Rishiganga / Tapovan Glacial Flash Flood Drill',
    historicalReference: 'Modeled on documented Feb 7, 2021 Rishiganga–Dhauliganga rock-ice avalanche & GLOF',
    district: 'Chamoli',
    hazardType: 'GLOF_FLASH_FLOOD',
    peakDischargeM3s: 1580,
    waveVelocityMs: 7.4,
    rainfallPeakMmHr: 46,
    leadTimeMinutes: 14,
    origin: {
      name: 'Rishiganga / Ronti Glacier Catchment',
      lat: 30.468,
      lon: 79.728,
      elevationM: 3850,
      triggerSummary: 'Hanging rock-ice wedge detachment + supraglacial breach surge detected by upstream hydrological & seismic fusion.',
    },
    impactPolygon: [
      [30.48, 79.74],
      [30.51, 79.68],
      [30.56, 79.59],
      [30.52, 79.48],
      [30.28, 79.22],
      [30.24, 79.25],
      [30.48, 79.52],
      [30.45, 79.72],
      [30.48, 79.74],
    ],
    wavePath: [
      [30.468, 79.728],
      [30.491, 79.692],
      [30.518, 79.631],
      [30.556, 79.566],
      [30.522, 79.506],
      [30.261, 79.218],
    ],
    affectedAreas: [
      {
        name: 'Raini Village (Confluence)',
        lat: 30.491,
        lon: 79.692,
        etaMinutes: 6,
        impactType: 'Direct Debris-Laden Surge Wall (+12m)',
        populationAtRisk: '~420 residents & workers',
      },
      {
        name: 'Tapovan Barrage & Tunnel Axis',
        lat: 30.518,
        lon: 79.631,
        etaMinutes: 14,
        impactType: 'Extreme Flash Flood & Silting Surge',
        populationAtRisk: '~1,100 site staff & villagers',
      },
      {
        name: 'Joshimath Marwari / Vishnuprayag',
        lat: 30.556,
        lon: 79.566,
        etaMinutes: 22,
        impactType: 'Alaknanda Valley Floodplain Inundation',
        populationAtRisk: '~4,800 residents & pilgrims',
      },
      {
        name: 'Helang & Pipalkoti Corridor (NH-58)',
        lat: 30.522,
        lon: 79.506,
        etaMinutes: 34,
        impactType: 'Riparian Road Submersion & Toe Erosion',
        populationAtRisk: '~2,600 highway transit commuters',
      },
      {
        name: 'Karnaprayag Confluence Ghats',
        lat: 30.261,
        lon: 79.218,
        etaMinutes: 58,
        impactType: 'Rapid Riverbank Rise (+3.8m)',
        populationAtRisk: '~6,200 town & market occupants',
      },
    ],
    safeShelter: {
      name: 'Joshimath Cantonment High-Ground Shelter',
      lat: 30.568,
      lon: 79.562,
      elevationM: 1980,
      elevationGainM: 190,
      distanceKm: 2.4,
      walkMinutes: 18,
      capacity: 450,
      helpline: '1077 / 1070',
      routeSummary: 'Ascend via NH-58 Upper Bypass Ridge away from Vishnuprayag riverbed',
      avoidRoad: 'Tapovan–Vishnuprayag valley-floor riparian road',
      facilities: ['Solar Backup & Sat-Com', 'SDRF Medical Aid', 'Drinking Water & Dry Rations'],
    },
    evacRouteCoords: [
      [30.556, 79.566],
      [30.561, 79.563],
      [30.568, 79.562],
    ],
    smsByLocale: {
      'en-IN':
        '[UKIS DRILL] RED FLASH FLOOD ALERT — CHAMOLI: Rishiganga surge moving toward Raini (6m), Tapovan (14m), Joshimath Valley (22m). EVACUATE riverbanks NOW to Joshimath Cantonment High-Ground Shelter (+190m, 2.4 km via NH-58 Upper Bypass). Helpline: 112 / 1070.',
      'hi-IN':
        '[UKIS ड्रिल] गंभीर बाढ़ चेतावनी — चमोली: ऋषिगंगा से भारी जलप्रवाह रैणी (6 मि.), तपोवन (14 मि.), जोशीमठ घाटी (22 मि.) की ओर बढ़ रहा है। तुरंत नदी तट छोड़ें और जोशीमठ कैंटोनमेंट उच्च आश्रय (+190m, 2.4 किमी, NH-58 अपर बाईपास) पर जाएं। सहायता: 112 / 1070।',
      'gbm-IN':
        '[UKIS ड्रिल] भारी बाढ़ी चेताउनी — चमोली: ऋषिगंगा बाटा भारी पाणि रैणी (6 मि.), तपोवन (14 मि.), जोशीमठ घाटी तरफ आणु च। फौरन गाड़ किनार छोड़ा अर जोशीमठ कैंटोनमेंट ऊंचा डांडा (+190m, 2.4 किमी) पर जांवा। मदद: 112 / 1070।',
      'kfy-IN':
        '[UKIS ड्रिल] भारी बाड़ि चेताउनी — चमोली: ऋषिगंगा बाटी भारी पाणि रैणी (6 मि.), तपोवन (14 मि.), जोशीमठ तरफ आंणौ छ। झटपट गाड़ किनार छोड़ो अर जोशीमठ कैंटोनमेंट ऊंचा ठौर (+190m, 2.4 किमी) म जाया। मदद: 112 / 1070।',
    },
    voiceByLocale: {
      'en-IN':
        'Attention. This is a U K I S Uttarakhand disaster early warning drill. Flash flood wave originating at Rishiganga glacier catchment is heading toward Raini, Tapovan, and Joshimath valley within fourteen minutes. Move immediately to high ground at Joshimath Cantonment Shelter, one hundred ninety meters above riverbed, via N H 58 upper bypass.',
      'hi-IN':
        'ध्यान दें। यह उत्तराखंड आपदा पूर्व चेतावनी ड्रिल है। ऋषिगंगा से आकस्मिक बाढ़ की लहर रैणी, तपोवन और जोशीमठ घाटी की ओर बढ़ रही है। कृपया तुरंत नदी किनारों से दूर जोशीमठ कैंटोनमेंट उच्च सुरक्षित आश्रय स्थल पर जाएं। आपात सहायता के लिए 112 या 1070 पर कॉल करें।',
      'gbm-IN':
        'ध्यान द्या। ऋषिगंगा मा भारी बाढ़ी कु अलर्ट ड्रिल च। सब लोग तुरंत गाड़-गदेरा छोड़ी जोशीमठ कैंटोनमेंट ऊंचा सुरक्षित डांडा पर जांवा।',
      'kfy-IN':
        'ध्यान दिया। ऋषिगंगा म भारी बाढ़िक अलर्ट ड्रिल छ। सब लोग झटपट गाड़ किनार छोड़ी जोशीमठ कैंटोनमेंट ऊंचा सुरक्षित ठौर म जाया।',
    },
  },
  {
    id: 'rudraprayag-kedarnath-cloudburst',
    shortLabel: 'Kedarnath Flood (2013 Ref)',
    title: 'Rudraprayag • Mandakini / Kedarnath Cloudburst & Surge Drill',
    historicalReference: 'Modeled on documented June 16–17, 2013 Chorabari Tal & Mandakini Valley deluge',
    district: 'Rudraprayag',
    hazardType: 'CLOUDBURST_FLASH_FLOOD',
    peakDischargeM3s: 1450,
    waveVelocityMs: 8.2,
    rainfallPeakMmHr: 112,
    leadTimeMinutes: 15,
    origin: {
      name: 'Chorabari Tal & Kedarnath Headwaters',
      lat: 30.748,
      lon: 79.064,
      elevationM: 3895,
      triggerSummary: 'Extreme cloudburst (>100 mm/hr) + glacial moraine overtopping triggering high-velocity Mandakini torrent.',
    },
    impactPolygon: [
      [30.76, 79.05],
      [30.75, 79.09],
      [30.65, 79.07],
      [30.52, 79.08],
      [30.39, 79.02],
      [30.38, 78.98],
      [30.63, 78.98],
      [30.76, 79.05],
    ],
    wavePath: [
      [30.748, 79.064],
      [30.71, 79.058],
      [30.653, 79.026],
      [30.631, 78.996],
      [30.578, 79.042],
      [30.402, 79.022],
    ],
    affectedAreas: [
      {
        name: 'Rambara Valley Gorge',
        lat: 30.71,
        lon: 79.058,
        etaMinutes: 7,
        impactType: 'Extreme Boulder & Debris Torrent',
        populationAtRisk: '~1,400 pilgrims on trek route',
      },
      {
        name: 'Gaurikund Pilgrim Base',
        lat: 30.653,
        lon: 79.026,
        etaMinutes: 15,
        impactType: 'Severe Flash Flood & Bridge Scour',
        populationAtRisk: '~3,200 pilgrims & shopkeepers',
      },
      {
        name: 'Sonprayag Confluence & Parking',
        lat: 30.631,
        lon: 78.996,
        etaMinutes: 21,
        impactType: 'Valley Floor Inundation & Road Cut',
        populationAtRisk: '~5,500 pilgrims & vehicles',
      },
      {
        name: 'Phata / Sitapur Valley Strip',
        lat: 30.578,
        lon: 79.042,
        etaMinutes: 35,
        impactType: 'Rapid Mandakini Surge & Bank Slump',
        populationAtRisk: '~2,900 residents & lodge guests',
      },
      {
        name: 'Agastyamuni Riverside Belt',
        lat: 30.402,
        lon: 79.022,
        etaMinutes: 62,
        impactType: 'Low-Lying Floodplain Flooding',
        populationAtRisk: '~4,800 residents & market',
      },
    ],
    safeShelter: {
      name: 'Guptkashi GIC High-Ridge Safe Hub',
      lat: 30.528,
      lon: 79.078,
      elevationM: 1319,
      elevationGainM: 260,
      distanceKm: 3.1,
      walkMinutes: 22,
      capacity: 600,
      helpline: '1077 / 1070',
      routeSummary: 'Climb Kund–Guptkashi Upper Ridge Highway; avoid Sonprayag riverbed',
      avoidRoad: 'Sonprayag–Gaurikund lower gorge road (NH-107 valley floor)',
      facilities: ['Helipad Staging Nearby', 'Medical Triage & Blankets', 'SDRF Comms Relay'],
    },
    evacRouteCoords: [
      [30.578, 79.042],
      [30.551, 79.064],
      [30.528, 79.078],
    ],
    smsByLocale: {
      'en-IN':
        '[UKIS DRILL] RED CLOUDBURST FLOOD ALERT — RUDRAPRAYAG: Mandakini flash flood moving toward Gaurikund (15m), Sonprayag (21m), Phata (35m). MOVE UPHILL NOW to Guptkashi GIC Safe Ridge Hub (+260m, 3.1 km via Kund–Guptkashi Hill Hwy). Dial 112 / 1070.',
      'hi-IN':
        '[UKIS ड्रिल] गंभीर बादल फटने व बाढ़ चेतावनी — रुद्रप्रयाग: मंदाकिनी में तेज बाढ़ गौरीकुंड (15 मि.), सोनप्रयाग (21 मि.), फाटा (35 मि.) की ओर आ रही है। तुरंत गुप्तकाशी जीआईसी सुरक्षित उच्च केंद्र (+260m, 3.1 किमी) पर जाएं। सहायता: 112 / 1070।',
      'gbm-IN':
        '[UKIS ड्रिल] भारी बाढ़ी अलर्ट — रुद्रप्रयाग: मंदाकिनी मा भारी पाणि गौरीकुंड (15 मि.), सोनप्रयाग (21 मि.) तरफ आणु च। फौरन गुप्तकाशी जीआईसी ऊंचा डांडा (+260m) पर जांवा। मदद: 112 / 1070।',
      'kfy-IN':
        '[UKIS ड्रिल] भारी बाड़ि अलर्ट — रुद्रप्रयाग: मंदाकिनी म भारी पाणि गौरीकुंड (15 मि.), सोनप्रयाग (21 मि.) तरफ आंणौ छ। झटपट गुप्तकाशी जीआईसी ऊंचा ठौर (+260m) म जाया। मदद: 112 / 1070।',
    },
    voiceByLocale: {
      'en-IN':
        'Attention. U K I S early warning drill for Rudraprayag. Severe cloudburst and Mandakini surge detected near Chorabari headwaters. Impact expected at Gaurikund in fifteen minutes and Sonprayag in twenty one minutes. Evacuate uphill immediately to Guptkashi G I C Safe Ridge Hub.',
      'hi-IN':
        'ध्यान दें। रुद्रप्रयाग के लिए आपदा पूर्व चेतावनी ड्रिल। मंदाकिनी घाटी में बादल फटने के कारण गौरीकुंड और सोनप्रयाग में 15 मिनट में तेज बाढ़ आने की संभावना है। तुरंत गुप्तकाशी उच्च सुरक्षित आश्रय पर जाएं।',
      'gbm-IN':
        'ध्यान द्या। रुद्रप्रयाग मंदाकिनी मा भारी बाढ़ी कु अलर्ट ड्रिल च। तुरंत गौरीकुंड अर सोनप्रयाग घाटी छोड़ी गुप्तकाशी ऊंचा सुरक्षित डांडा पर जांवा।',
      'kfy-IN':
        'ध्यान दिया। रुद्रप्रयाग मंदाकिनी म भारी बाढ़िक अलर्ट ड्रिल छ। झटपट नदी किनार छोड़ी गुप्तकाशी ऊंचा सुरक्षित ठौर म जाया।',
    },
  },
  {
    id: 'uttarkashi-bhagirathi-landslide',
    shortLabel: 'Uttarkashi Surge (2012 Ref)',
    title: 'Uttarkashi • Bhagirathi / Bhatwari Cloudburst & Landslide Dam Drill',
    historicalReference: 'Modeled on documented Aug 2012 Assi Ganga / Bhagirathi cloudburst & corridor surge',
    district: 'Uttarkashi',
    hazardType: 'LANDSLIDE_DAM_SURGE',
    peakDischargeM3s: 1120,
    waveVelocityMs: 6.5,
    rainfallPeakMmHr: 96,
    leadTimeMinutes: 14,
    origin: {
      name: 'Bhatwari Cut-Slope & Assi Ganga Headwaters',
      lat: 30.818,
      lon: 78.618,
      elevationM: 1620,
      triggerSummary: 'Soil saturation >88% + Caine threshold breach causing slope blockade and rapid Bhagirathi surge.',
    },
    impactPolygon: [
      [30.83, 78.64],
      [30.82, 78.59],
      [30.76, 78.51],
      [30.71, 78.42],
      [30.74, 78.41],
      [30.79, 78.52],
      [30.84, 78.61],
      [30.83, 78.64],
    ],
    wavePath: [
      [30.818, 78.618],
      [30.779, 78.562],
      [30.744, 78.472],
      [30.728, 78.442],
    ],
    affectedAreas: [
      {
        name: 'Bhatwari Highway Slope Sector',
        lat: 30.812,
        lon: 78.612,
        etaMinutes: 5,
        impactType: 'Active Debris Slide & NH-108 Blockade',
        populationAtRisk: '~950 residents & transit vehicles',
      },
      {
        name: 'Maneri Dam Intake & Valley',
        lat: 30.779,
        lon: 78.562,
        etaMinutes: 14,
        impactType: 'High Inflow Surge & Spillway Release',
        populationAtRisk: '~1,400 valley residents',
      },
      {
        name: 'Gangori Bridge & Assi Ganga Mouth',
        lat: 30.744,
        lon: 78.472,
        etaMinutes: 24,
        impactType: 'Bridge Approach Washout Risk',
        populationAtRisk: '~2,200 residents & commuters',
      },
      {
        name: 'Joshiyara & Uttarkashi Riverfront',
        lat: 30.728,
        lon: 78.442,
        etaMinutes: 31,
        impactType: 'Bhagirathi Floodplain Inundation',
        populationAtRisk: '~7,100 urban riverfront residents',
      },
    ],
    safeShelter: {
      name: 'Matli ITBP High-Ground Relief Complex',
      lat: 30.736,
      lon: 78.418,
      elevationM: 1150,
      elevationGainM: 145,
      distanceKm: 2.8,
      walkMinutes: 19,
      capacity: 500,
      helpline: '1077 / 1070',
      routeSummary: 'Take Higher Ridge Bypass Road west toward Matli ITBP Complex away from Joshiyara ghats',
      avoidRoad: 'Gangori–Joshiyara low riverbank bridge crossing',
      facilities: ['ITBP Rescue & First Aid', 'Generator Power & Radio', 'High-Ground Assembly'],
    },
    evacRouteCoords: [
      [30.728, 78.442],
      [30.733, 78.431],
      [30.736, 78.418],
    ],
    smsByLocale: {
      'en-IN':
        '[UKIS DRILL] RED FLASH FLOOD & SLIDE ALERT — UTTARKASHI: Bhagirathi surge moving toward Maneri (14m), Gangori (24m), Joshiyara (31m). EVACUATE to Matli ITBP High-Ground Relief Complex (+145m, 2.8 km via Higher Ridge Bypass). Helpline: 112 / 1070.',
      'hi-IN':
        '[UKIS ड्रिल] गंभीर बाढ़ एवं भूस्खलन चेतावनी — उत्तरकाशी: भागीरथी में तेज बहाव मनेरी (14 मि.), गंगोरी (24 मि.), जोशियाड़ा (31 मि.) की ओर बढ़ रहा है। तुरंत मातली ITBP उच्च राहत केंद्र (+145m, 2.8 किमी) पर जाएं। सहायता: 112 / 1070।',
      'gbm-IN':
        '[UKIS ड्रिल] भारी बाढ़ी अर पैणा चेताउनी — उत्तरकाशी: भागीरथी मा भारी पाणि मनेरी (14 मि.), गंगोरी (24 मि.) तरफ आणु च। फौरन मातली ITBP ऊंचा केंद्र (+145m) पर जांवा। मदद: 112 / 1070।',
      'kfy-IN':
        '[UKIS ड्रिल] भारी बाड़ि चेताउनी — उत्तरकाशी: भागीरथी म भारी पाणि मनेरी (14 मि.), गंगोरी (24 मि.) तरफ आंणौ छ। झटपट मातली ITBP ऊंचा ठौर (+145m) म जाया। मदद: 112 / 1070।',
    },
    voiceByLocale: {
      'en-IN':
        'Attention. U K I S early warning drill for Uttarkashi. Bhagirathi flash flood and Bhatwari slope failure detected. Surge reaching Maneri in fourteen minutes and Uttarkashi riverfront in thirty one minutes. Move immediately to Matli I T B P High Ground Relief Complex.',
      'hi-IN':
        'ध्यान दें। उत्तरकाशी के लिए आपदा पूर्व चेतावनी ड्रिल। भटवाड़ी भूस्खलन व भागीरथी में तेज जलप्रवाह के कारण मनेरी और जोशियाड़ा में खतरा है। तुरंत मातली आईटीबीपी उच्च सुरक्षित केंद्र पर जाएं।',
      'gbm-IN':
        'ध्यान द्या। उत्तरकाशी भागीरथी मा भारी बाढ़ी कु अलर्ट ड्रिल च। तुरंत नदी किनार छोड़ी मातली आईटीबीपी ऊंचा केंद्र पर जांवा।',
      'kfy-IN':
        'ध्यान दिया। उत्तरकाशी भागीरथी म भारी बाढ़िक अलर्ट ड्रिल छ। झटपट नदी किनार छोड़ी मातली आईटीबीपी ऊंचा ठौर म जाया।',
    },
  },
];
