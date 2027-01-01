const CACHE_NAME = 'nw-offline-fallback-v6';
const OFFLINE_URL = '/offline.html';
const OFFLINE_ICON_URL = '/images/brand/nusawache-icon-256.png';
const PRECACHE_URLS = [OFFLINE_URL, OFFLINE_ICON_URL];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then((cache) => cache.addAll(PRECACHE_URLS))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k.startsWith('nw-offline-fallback-') && k !== CACHE_NAME)
                        .map((k) => caches.delete(k)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') {
        return;
    }

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) {
        return;
    }

    // Serve the precached logo icon from cache so offline.html can display it while the server is down.
    if (url.pathname === OFFLINE_ICON_URL) {
        event.respondWith(
            caches
                .open(CACHE_NAME)
                .then((cache) => cache.match(OFFLINE_ICON_URL))
                .then((cached) => cached || fetch(req)),
        );
        return;
    }

    if (req.mode !== 'navigate') {
        return;
    }

    // Never intercept OAuth redirects, health probes, or API endpoints.
    if (
        url.pathname.startsWith('/auth/') ||
        url.pathname.startsWith('/api/') ||
        url.pathname === '/up' ||
        url.pathname === OFFLINE_URL
    ) {
        return;
    }

    event.respondWith(
        fetch(req).catch(async () => {
            const cache = await caches.open(CACHE_NAME);
            const fallback = await cache.match(OFFLINE_URL);
            if (fallback) {
                const body = await fallback.text();
                return new Response(body, {
                    status: 503,
                    statusText: 'Service Unavailable',
                    headers: {
                        'Content-Type': 'text/html; charset=utf-8',
                        'Cache-Control': 'no-store, no-cache, must-revalidate',
                    },
                });
            }
            return new Response('Nusawache sedang tidak dapat dijangkau.', {
                status: 503,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            });
        }),
    );
});
