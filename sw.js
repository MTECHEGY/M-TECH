'use strict';

/*
 * M-Tech PWA service worker
 * - Caches only the application shell needed to reopen the app offline.
 * - Uses network-first for HTML navigations so published updates appear promptly.
 * - Never caches API, AI, QR, report, or other dynamic/data requests.
 */
const CACHE_NAME = 'mtech-app-shell-v1';
const SHELL = [
  './',
  './manifest.webmanifest',
  './icons/mtech-app.svg',
  './icons/mtech-192.svg',
  './icons/mtech-512.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('mtech-app-shell-') && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(new Request(new URL('./', self.registration.scope).href), fresh.clone());
      }
      return fresh;
    } catch (error) {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      const appShell = await caches.match(new URL('./', self.registration.scope).href);
      if (appShell) return appShell;
      return new Response(
        '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>M-Tech</title><body style="font-family:Tahoma,Arial;background:#020617;color:#fff;padding:24px;text-align:center"><h2>تطبيق M-Tech</h2><p>لا يوجد اتصال بالإنترنت ولم يتم حفظ نسخة التشغيل على هذا الجهاز بعد. افتح التطبيق مرة واحدة أثناء الاتصال ثم أعد المحاولة.</p></body></html>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 503 }
      );
    }
  })());
});
