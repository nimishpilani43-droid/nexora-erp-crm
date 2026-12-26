// Nexora ERP & CRM Service Worker
// Caches app shell, static assets, and provides offline fallback & background sync hook.

const SHELL_CACHE = "nexora-shell-v1";
const RUNTIME_CACHE = "nexora-runtime-v1";

const PRECACHE_URLS = [
  "/",
  "/offline",
  "/manifest.json",
  "/icons/nexora-icon.svg",
  "/crm/contacts",
  "/crm/pipeline",
  "/crm/quotes",
  "/crm/support",
  "/crm/marketing",
  "/erp/finance",
  "/erp/inventory",
  "/erp/procurement",
  "/erp/operations",
  "/erp/hr",
  "/governance/audit",
  "/governance/users",
  "/governance/integrations",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Skip WebSocket and external API mutations (handled by Dexie Outbox)
  if (url.pathname.startsWith("/ws") || url.pathname.startsWith("/api/sync/ping")) return;

  // Network-first for API GET requests with runtime cache fallback
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(RUNTIME_CACHE).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Stale-while-revalidate for Next.js static assets
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((res) => {
            if (res.ok) {
              const clone = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(request, clone));
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // Network-first with cached page / offline route fallback for navigations
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(request, clone));
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || (await caches.match("/offline")) || (await caches.match("/"));
        })
    );
  }
});

// Background Sync listener: notify clients to flush IndexedDB Outbox
self.addEventListener("sync", (event) => {
  if (event.tag === "nexora-outbox-sync") {
    event.waitUntil(
      self.clients.matchAll().then((clients) => {
        clients.forEach((client) => client.postMessage({ type: "TRIGGER_SYNC" }));
      })
    );
  }
});
