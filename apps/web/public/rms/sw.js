// Cormier RMS — service worker du prototype (V15.6).
// Met en cache les fichiers de l'application pour l'installation et l'ouverture sans Internet.
// Données métier : toujours dans le navigateur (prototype) ; en production elles viendront du serveur local NodeDR.
const CACHE = 'cormier-rms-app-v15-7';
const SHELL = ['./', './index.html', './manifest.webmanifest', './logo.png', './logo-mark.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './fonts.css',
  './fonts/geist-latin-400-normal.woff2', './fonts/geist-latin-500-normal.woff2', './fonts/geist-latin-600-normal.woff2',
  './fonts/geist-latin-700-normal.woff2', './fonts/tenor-sans-latin-400-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('cormier-rms-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Réseau d'abord pour la page (nouvelle version dès qu'elle est disponible), cache en secours.
// Cache d'abord pour les images et icônes. Les requêtes externes (polices) ne sont pas interceptées.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
