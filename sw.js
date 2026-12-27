// Offline support: keeps the app shell so the last viewed times still open without network.
importScripts('version.js');
var CACHE = 'mf-shell-' + self.MF_VERSION, EXT = 'mf-ext-1';
// third-party files the app needs offline: Google Fonts (Figtree, Outfit, Noto Naskh Arabic) and the pinned supabase-js
function extOk(u) { return u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com' || (u.hostname === 'cdn.jsdelivr.net' && /\/@supabase\/supabase-js@\d+\.\d+\.\d+/.test(u.pathname)); }
var SHELL = ['./', 'index.html', 'version.js', 'styles.css', 'config.js', 'i18n.js', 'data.js', 'map.js', 'app.js', 'journey.js', 'community.js', 'account.js', 'extras.js', 'volunteer.js', 'donate.js', 'tv.js', 'onboard.js', 'icon.svg', 'fonts/google-sans-400.woff2', 'fonts/google-sans-500.woff2', 'fonts/google-sans-700.woff2', 'manifest.webmanifest', 'moon.js', 'lib/adhan.umd.min.js', 'lib/qrcode.min.js', 'pwa.js', 'ramadan.js', 'privacy.html', 'terms.html', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/badge-96.png', 'icons/zeoez.svg'];
// a page reached through a redirect (e.g. /index.html -> /) can't be handed to the browser as is: it refuses it
// and shows a broken page (this broke the TV preview). Hand over a clean copy instead.
function clean(r) { return r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r; }
// The whole shell is fetched first and saved only if every file arrived, so it is always one complete release.
// cache:'reload' skips the browser's cache and ?v= skips any CDN copy, so no file from the last release slips in.
self.addEventListener('install', function (e) {
  e.waitUntil(Promise.all(SHELL.map(function (u) {
    return fetch(new Request(u + '?v=' + self.MF_VERSION, { cache: 'reload' })).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return clean(r); });
  })).then(function (rs) { return caches.open(CACHE).then(function (c) { return Promise.all(rs.map(function (r, i) { return c.put(SHELL[i], r); })); }); }).then(function () { return self.skipWaiting(); }));
});
// The app page and its files open from the saved release, with no wait for the network. A new version.js installs a new
// worker with the new files, and the open app then reloads itself onto them (app.js, controllerchange).
var PAGE = /^\/(|index\.html|m\/.*|tv|tv\/.*|[A-Za-z0-9]{6})$/, FILE = /\.(js|css|woff2|png|svg|webmanifest)$/;
function saved(req, u) {
  if (req.mode === 'navigate') return PAGE.test(u.pathname) ? caches.open(CACHE).then(function (c) { return c.match('./'); }) : Promise.resolve(null);
  if (u.search || !FILE.test(u.pathname) || /^\/(admin|guide)\//.test(u.pathname)) return Promise.resolve(null);
  return caches.open(CACHE).then(function (c) { return c.match(req); });
}
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== EXT; }).map(function (k) { return caches.delete(k); })); }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method === 'GET' && extOk(u)) { // cache first (these URLs don't change), refreshed in the background
    e.respondWith(caches.open(EXT).then(function (c) { return c.match(e.request).then(function (hit) {
      var net = fetch(e.request).then(function (r) { if (r && (r.ok || r.type === 'opaque')) c.put(e.request, r.clone()); return r; });
      if (hit) { net.catch(function () {}); return hit; } return net;
    }); }));
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // never cache Supabase API or Google Maps calls
  if (u.pathname.indexOf('/api/') === 0) return; // our server lookups (Google Maps links) go straight to the network
  e.respondWith(saved(e.request, u).then(function (hit) { return hit || net(e, u); }));
});
function net(e, u) {
  // Not in the saved release (admin console, guide, first visit): network first, cache fallback.
  // cache:'no-cache' asks the server every time, so a browser cache (e.g. a 4-hour CDN setting) can't hold back an update.
  return fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' }).then(function (r) {
    if (!r || !r.ok) return r;
    if (e.request.mode === 'navigate') r = clean(r);
    // a page is stored once per path, without its query (shared links like /?maps=… would otherwise pile up, and keep the shared text)
    var key = e.request; if (e.request.mode === 'navigate' && u.search) key = u.origin + u.pathname;
    var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(key, copy); }); return r;
  }).catch(function () {
    // offline: the saved copy of this file; for any page, the saved app page (works for /tv/CODE too).
    // A missing script, image or data file fails as a network error rather than getting the app page.
    var nav = e.request.mode === 'navigate';
    return caches.match(e.request, { ignoreSearch: nav }).then(function (r) { return r || (nav ? caches.match('./') : null); }).then(function (r) {
      if (r && r.redirected) r = new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
      return r || Response.error();
    });
  });
}

// Push notifications via Firebase Cloud Messaging (jamat reminders, time changes, events from followed mosques)
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'Mosque Info', body: e.data ? e.data.text() : '' }; }
  if (d.data && !d.title) d = d.data; // Firebase Cloud Messaging data message
  e.waitUntil(self.registration.showNotification(d.title || 'Mosque Info', { body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: d.tag, data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  url = url.replace(/#super$/, '#console-approvals'); // approval alerts open the admin console on Approvals
  var abs = new URL(url, self.location.href).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    var c = cs.filter(function (x) { return x.url.indexOf(self.location.origin) === 0 && 'focus' in x; })[0];
    // an open app is moved to the page in place (navigate() fails for a page this worker does not control)
    if (c) return c.focus().then(function (w) { (w || c).postMessage({ mfnav: abs }); });
    return self.clients.openWindow(abs);
  }));
});
