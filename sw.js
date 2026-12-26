// Hace que las rodadas descargadas se abran sin cobertura: la web y el mapa que ya están guardados.
// Se instala al descargar la primera (src/offline-map.ts).
const SHELL = 'web';
const MAP_HOST = 'tiles.openfreemap.org';
const ICONS = ['', '@2x'].flatMap((size) => [`/mapa/iconos${size}.json`, `/mapa/iconos${size}.png`]);
// Con mala cobertura la red puede tardar minutos en decir que no.
const PATIENCE_MS = 4000;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(saveShell());
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.host === MAP_HOST) return event.respondWith(mapFile(request, url));
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page(event));
  else if (/^\/(assets|mapa)\//.test(url.pathname) || url.pathname === '/icon.svg')
    event.respondWith(savedFirst(request, request));
});

/** Todas las pantallas son la misma página, y assets.json dice qué archivos usa. En desarrollo no existe. */
async function saveShell() {
  try {
    const manifest = await (await fetch('/assets.json', { cache: 'no-cache' })).json();
    const files = new Set(
      Object.values(manifest).flatMap(({ file, css = [], assets = [] }) => [file, ...css, ...assets]),
    );
    const cache = await caches.open(SHELL);
    const kept = await cache.keys();
    await cache.addAll(['/', '/icon.svg', ...ICONS, ...[...files].map((file) => `/${file}`)]);
    for (const request of kept) {
      const { pathname } = new URL(request.url);
      if (pathname.startsWith('/assets/') && !files.has(pathname.slice(1))) await cache.delete(request);
    }
  } catch {
    // Se queda lo que hubiera.
  }
}

async function page(event) {
  const saved = await caches.match('/');
  try {
    const response = await patient(event.request, saved);
    // GitHub Pages contesta 404 en todas las direcciones menos la portada, aunque da la página buena.
    if (saved && (response.ok || response.status === 404)) {
      const copy = response.clone();
      const before = saved.clone();
      event.waitUntil(
        Promise.all([copy.text(), before.text()]).then(([now, then]) => now !== then && saveShell()),
      );
    }
    return response;
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

/** Las direcciones de las teselas llevan la fecha del mapa. Se guardan sin ella, igual que en src/offline-map.ts. */
const keyOf = (url) => url.href.replace(/\/planet\/[^/]+\//, '/planet/');

async function mapFile(request, url) {
  const dated = !/\.(pbf|png)$/.test(url.pathname);
  if (!dated) return savedFirst(request, keyOf(url));
  const saved = await caches.match(keyOf(url));
  try {
    return await patient(request, saved);
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
}

// Sin mirar Vary: hay servidores que ponen Origin, y el navegador lo manda al pedir un módulo y no al guardarlo.
async function savedFirst(request, key) {
  return (await caches.match(key, { ignoreVary: true })) ?? fetch(request);
}

/** Si hay algo guardado, no se espera más de la cuenta. */
function patient(request, saved) {
  return fetch(request, saved ? { signal: AbortSignal.timeout(PATIENCE_MS) } : undefined);
}
