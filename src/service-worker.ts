/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

declare const self: ServiceWorkerGlobalScope;

import { build, files, version } from '$service-worker';

const CACHE_NAME = `wafflelist-${version}`;
// Every route renders the same client-side shell (ssr = false), so one cached
// copy can answer any navigation.
const SHELL_KEY = '/__app_shell__';

// Pre-cache all build assets (JS/CSS) and static files on install
// Full-size theme images are large, so they're cached on first use instead
const PRECACHE = [...build, ...files.filter((f) => !/^\/themes\/(?!.*-thumb\.)/.test(f))];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then(async (cache) => {
			await cache.addAll(PRECACHE);
			// The shell is tied to this build's hashed assets, so it's fetched once per
			// service worker version. If it can't be fetched, fail the install rather
			// than activate a worker that can't launch the app offline.
			const shell = await fetch('/inbox', { cache: 'reload' });
			if (!shell.ok) throw new Error(`App shell fetch failed: ${shell.status}`);
			await cache.put(SHELL_KEY, shell);
		})
	);
	// No skipWaiting() here: an update waits until the user accepts it from the
	// in-app prompt (see UpdatePrompt.svelte), which sends SKIP_WAITING.
});

self.addEventListener('message', (event) => {
	if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then((keys) =>
			Promise.all(
				keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
			)
		).then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);

	// Only handle same-origin GET requests
	if (url.origin !== self.location.origin || event.request.method !== 'GET') return;

	// Don't cache API calls or SSE
	if (url.pathname.startsWith('/api/')) return;

	// Navigations: serve the cached shell immediately and let the client router
	// render the route. Never wait on the network here — on a weak connection
	// that's what caused the long white screen + loading bar at launch.
	if (event.request.mode === 'navigate') {
		event.respondWith(
			caches.open(CACHE_NAME).then(async (cache) => {
				const shell = await cache.match(SHELL_KEY);
				return shell ?? fetch(event.request);
			})
		);
		return;
	}

	// Static assets (hashed build files, icons, theme images): cache-first.
	// The cache is per-version, so a new deploy naturally refreshes them.
	event.respondWith(
		caches.open(CACHE_NAME).then(async (cache) => {
			const cached = await cache.match(event.request);
			if (cached) return cached;
			try {
				const response = await fetch(event.request);
				if (response.ok) cache.put(event.request, response.clone());
				return response;
			} catch {
				return new Response('', { status: 503, statusText: 'Offline' });
			}
		})
	);
});
