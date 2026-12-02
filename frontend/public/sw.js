/**
 * UKIS Mountain Disaster Early-Warning Service Worker (v4)
 * Offline Resilience & Web Push for iOS & Android
 * Strictly caches same-origin public pages/assets only (never admin APIs or third-party tile bloat).
 */

const CACHE_NAME = 'ukis-emergency-offline-v4';
const CRITICAL_OFFLINE_ASSETS = [
  '/',
  '/guidebook',
  '/shelters',
  '/manifest.json',
];

const OFFLINE_EMERGENCY_STATE = {
  status: 'OFFLINE_SURVIVAL_MODE',
  message: 'Cellular data or grid power unreachable. Serving cached mountain disaster survival protocols.',
  emergency_helplines: {
    police_disaster: '112',
    state_control_seoc: '1070',
    district_eoc: '1077',
    ambulance: '108',
  },
  evacuation_rules: [
    'Move immediately to designated high ground above local riverbed level.',
    'Vacate all riverbed transit corridors (Alaknanda, Bhagirathi, Mandakini, Dhauliganga, Kali).',
    'Do not attempt to cross flooded causeways or swollen mountain torrents.',
    'Conserve mobile battery: switch to 2G plain-text SMS mode.',
  ],
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CRITICAL_OFFLINE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let reqUrl;
  try {
    reqUrl = new URL(event.request.url);
  } catch {
    return;
  }

  // Only intercept same-origin HTTP(S) requests; skip chrome-extension:// and third-party tiles
  if (reqUrl.origin !== self.location.origin) return;

  const isAdminApi = reqUrl.pathname.startsWith('/api/v1/admin/') || reqUrl.pathname.startsWith('/api/v1/mountain/auth/');
  const isApi = reqUrl.pathname.startsWith('/api/');

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        const cacheControl = networkResponse.headers.get('cache-control') || '';
        const shouldCache =
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic' &&
          !isAdminApi &&
          !isApi &&
          !cacheControl.includes('no-store');

        if (shouldCache) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache).catch(() => {});
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        if (isApi) {
          return new Response(JSON.stringify(OFFLINE_EMERGENCY_STATE), {
            headers: { 'Content-Type': 'application/json' },
            status: 503,
            statusText: 'Offline Service Unavailable',
          });
        }

        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) return cachedResponse;

        if (event.request.mode === 'navigate') {
          const offlineGuide = await caches.match('/guidebook');
          if (offlineGuide) return offlineGuide;
        }

        return new Response('Offline — resource not cached.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain' },
        });
      })
  );
});

self.addEventListener('push', (event) => {
  let alertData = {
    title: 'CRITICAL FLASH FLOOD WARNING (USDMA)',
    body: 'Evacuate riverbed settlements immediately to designated high-ground shelters. Dial 112 for rescue.',
    url: '/',
    tag: 'critical-emergency-warning',
  };

  try {
    if (event.data) {
      alertData = Object.assign(alertData, event.data.json());
    }
  } catch {
    if (event.data) alertData.body = event.data.text();
  }

  const notificationOptions = {
    body: alertData.body,
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: alertData.tag || 'disaster-alert',
    renotify: true,
    requireInteraction: true,
    vibrate: [500, 200, 500, 200, 1000],
    data: { url: alertData.url || '/' },
    actions: [
      { action: 'shelter', title: 'Find Safe Shelter' },
      { action: 'home', title: 'Open Live Alerts' },
    ],
  };

  event.waitUntil(self.registration.showNotification(alertData.title, notificationOptions));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    event.action === 'shelter' ? '/shelters' : event.notification.data?.url || '/';
  event.waitUntil(self.clients.openWindow(targetUrl));
});
