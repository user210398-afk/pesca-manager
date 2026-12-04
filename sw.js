'use strict';
// A release is a complete, verified shell. Never mix assets across releases.
const RELEASE = '1.5.1';
const CACHE = 'pesca-web-' + RELEASE;
const ROOT = new URL('./', self.location.href);
const SHELL = /* BEGIN GENERATED SHELL */ {
  "index.html": "sha256-QjJp1rNpaf3zxVNXMKn6Ic4hfOqSWTGcpeGwzJ8RfPU=",
  "styles.css": "sha256-cd0klU81l1nC/oJZi8WImaJqcNSImWXsVnleWFVB9NQ=",
  "app.js": "sha256-KihbcVEOxuJ/9ghmZdb2u39enmyz6ix+C7C9oeuV7Z8=",
  "manifest.webmanifest": "sha256-cWhdTuL7feiu79XSxyYD92rF8oZR+/GDvR7vL//qMKA=",
  "icon.svg": "sha256-qVeqn4PpMN7kG1sqQGJ5+ha9+sI9McRT4C4Yc4A6/3g=",
  "icon-192.png": "sha256-XFjekK4ZY9r1ISUKhGUATc/PCcptceN7D6Tl0c5bAOs=",
  "icon-512.png": "sha256-MhKhD/5wi15A2dfS6/qTFO1+kRSVTavVpD5bux7GyU8="
} /* END GENERATED SHELL */;
const urls = new Map(Object.entries(SHELL).map(([file, integrity]) => [
  new URL(file + '?v=' + RELEASE, ROOT).href, integrity
]));
const indexURL = new URL('index.html?v=' + RELEASE, ROOT).href;

async function verifiedFetch(url, integrity) {
  const response = await fetch(new Request(url, {cache:'no-store', integrity, redirect:'error'}));
  if (!response.ok) throw new Error('PWA: arquivo indisponível: ' + url);
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Fetch and verify every response before writing the release cache.
    const entries = await Promise.all([...urls].map(async ([url, integrity]) =>
      [url, await verifiedFetch(url, integrity)]));
    const cache = await caches.open(CACHE);
    await Promise.all(entries.map(([url, response]) => cache.put(url, response)));
    // No skipWaiting: existing tabs retain their original worker until closed.
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Only this app's old shell caches; never touch IndexedDB or localStorage.
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => /^pesca-web-\d+\.\d+\.\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k)));
    // No clients.claim: never take over a document loaded under another release.
  })());
});

async function shellResponse(url) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(url);
  if (cached) return cached;
  // Recovery after cache eviction: only restore a file matching this release.
  const response = await verifiedFetch(url, urls.get(url));
  await cache.put(url, response.clone());
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const relative = url.pathname.slice(ROOT.pathname.length);
  if (request.mode === 'navigate' && (relative === '' || relative === 'index.html')) {
    // Tracking parameters must not bypass the release's HTML.
    event.respondWith(shellResponse(indexURL).catch(() => new Response(
      'Não foi possível carregar a versão local do Pesca Manager. Conecte-se à internet, feche todas as abas do aplicativo e abra novamente. Não limpe os dados do site.',
      {status:503, headers:{'Content-Type':'text/plain; charset=utf-8'}})));
    return;
  }
  if (urls.has(url.href)) {
    event.respondWith(shellResponse(url.href).catch(() => Response.error()));
    return;
  }
  if (!url.search && ['icon.svg','icon-192.png','icon-512.png'].includes(relative)) {
    // The unchanged manifest references unversioned icons only.
    const iconURL = new URL(relative + '?v=' + RELEASE, ROOT).href;
    event.respondWith(shellResponse(iconURL).catch(() => Response.error()));
    return;
  }
  // Old, unversioned or different-version shell requests must never be mapped
  // to the current version's bytes. Network and HTML SRI enforce the caller's version.
  // All other requests (including maps) keep normal browser behavior.
});
