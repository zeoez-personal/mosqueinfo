require('fs').mkdirSync(process.argv[3] || 'out', { recursive: true });
// Start-up speed, quick location and the offline shell, against a pretend slow server (400 ms per call).
// Usage: node startup.js <baseUrl> <outDir>
const puppeteer = require('puppeteer-core');
const base = process.argv[2], out = process.argv[3] || 'out';
const wait = ms => new Promise(r => setTimeout(r, ms));
const LIVE = "window.MF_CONFIG={SUPABASE_URL:'https://x.supabase.co',SUPABASE_ANON_KEY:'k',GOOGLE_MAPS_KEY:'',SITE_URL:'',CITY_CENTER:{lat:12.8452,lng:77.6602},DEFAULT_TZ:'Asia/Kolkata',FIREBASE:{}};";
function mock(signedIn) { // runs in the page
  localStorage.setItem('mf_welcome', '1');
  const DELAY = 400, m = (i, n) => ({ id: 'id' + i, slug: 'masjid-' + i, code: 'ABCDE' + i, status: 'verified', name_en: n, area_en: 'E-City', lat: 12.84 + i / 200, lng: 77.66, times_updated_at: new Date().toISOString() });
  const db = { mosques: [m(1, 'Noor'), m(2, 'Quba')], current_prayer_times: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((p, i) => ({ mosque_id: 'id1', prayer: p, shift: 1, azan: '0' + (i + 4) + ':00', jamat: '0' + (i + 4) + ':20', effective_from: '2025-01-01', created_at: '2025-01-01' })) };
  window.__n = 0;
  const later = v => { window.__n++; return new Promise(r => setTimeout(() => r({ data: v, error: null }), DELAY)); };
  const q = t => { const p = new Proxy({}, { get: (_, k) => k === 'then' ? (a, b) => later(db[t] || []).then(a, b) : () => k === 'maybeSingle' ? later(null) : p }); return p; };
  window.supabase = { createClient: () => ({ from: q, rpc: n => later(n === 'is_super' ? false : []), storage: { from: () => ({ createSignedUrls: () => later([]) }) },
    auth: { getSession: async () => ({ data: { session: signedIn ? { user: { id: 'u1', email: 'a@b.c' } } : null } }), getUser: async () => ({ data: { user: { user_metadata: { profile_done: true } } } }), onAuthStateChange() {} } }) };
  // quick fix after 200 ms (rough), GPS after 3 s
  navigator.geolocation.getCurrentPosition = (ok, no, o) => { (window.__geo = window.__geo || []).push(!!o.enableHighAccuracy); setTimeout(() => ok({ coords: o.enableHighAccuracy ? { latitude: 12.90, longitude: 77.60, accuracy: 8 } : { latitude: 12.905, longitude: 77.60, accuracy: 900 } }), o.enableHighAccuracy ? 3000 : 200); };
}
let bad = 0; const check = (n, ok, x) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (x == null ? '' : ': ' + x)); if (!ok) bad++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: (process.env.CHROME || '/usr/bin/google-chrome'), args: ['--no-sandbox', '--disable-gpu'] });
  const errs = [];
  async function open(ctx, hash, signedIn) {
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await p.setRequestInterception(true);
    p.on('request', r => { const u = r.url(); if (/\/config\.js/.test(u)) r.respond({ contentType: 'text/javascript', body: LIVE }); else if (u.startsWith(base) || u.startsWith('data:')) r.continue(); else r.abort(); });
    await p.evaluateOnNewDocument(mock, signedIn);
    await p.goto(base + '/index.html' + hash, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => { window.__d = performance.now(); });
    return p;
  }
  const until = async (p, f, ms) => { await p.waitForFunction(f, { timeout: ms || 8000, polling: 20 }); return p.evaluate(() => Math.round(performance.now() - window.__d)); };
  const LIST = () => !window.MF_APP.state.booting && document.querySelectorAll('.mrow').length === 2;

  for (const signed of [false, true]) {
    const w = signed ? 'signed in' : 'signed out', ctx = await b.createBrowserContext();
    let p = await open(ctx, '#list', signed), ms = await until(p, LIST);
    check('first visit, ' + w + ': list shown (ms)', ms < 1000, ms);
    await until(p, () => !window.MF_APP.state.starting); await wait(500); await p.close();
    p = await open(ctx, '#list', signed); ms = await until(p, LIST);
    check('second visit, ' + w + ': list shown from the phone (ms)', ms < 250, ms);
    ms = await until(p, () => !window.MF_APP.state.starting); console.log('     everything ready (ms): ' + ms); await p.close();
    p = await open(ctx, '#m-masjid-1', signed); ms = await until(p, () => !!document.querySelector('.gh h1')); check('masjid page from the phone (ms)', ms < 250, ms);
    await until(p, () => { const d = window.MF_APP.state.detail; return d && !d.loading; }); check('masjid details loaded', await p.evaluate(() => !window.MF_APP.state.detail.error)); await p.close();
    p = await open(ctx, '#account', signed); await until(p, () => !window.MF_APP.state.starting); check('account page opens', await p.evaluate(s => !document.querySelector('#view .mload') && !!window.MF_APP.state.user === s, signed)); await p.close();
    p = await open(ctx, '#m-gone', signed); await until(p, () => !window.MF_APP.state.starting); check('unknown masjid falls back to home', await p.evaluate(() => window.MF_APP.state.view === 'home' && !window.MF_APP.state.booting)); await ctx.close();
  }
  { // typing while the fresh list arrives keeps the text and the focus
    const ctx = await b.createBrowserContext(); let p = await open(ctx, '#list'); await until(p, () => !window.MF_APP.state.starting); await p.close();
    p = await open(ctx, '#list'); await until(p, LIST); await p.focus('#q'); await p.keyboard.type('no'); await until(p, () => !window.MF_APP.state.starting); await wait(600);
    check('typing during start-up is kept', await p.evaluate(() => document.activeElement && document.activeElement.id === 'q' && document.activeElement.value === 'no')); await ctx.close();
  }
  { // location, not yet allowed: the button gives the quick answer first, GPS corrects it
    const ctx = await b.createBrowserContext(), p = await open(ctx, '#map'); await until(p, () => !window.MF_APP.state.starting); await wait(200);
    check('no location asked at start', await p.evaluate(() => !window.__geo));
    await p.evaluate(() => { window.__d = performance.now(); document.getElementById('locbtn').click(); });
    const ms = await until(p, () => !!window.MF_APP.state.loc); check('location shown (ms)', ms < 500, ms);
    await until(p, () => window.MF_APP.state.loc.lat === 12.90); check('then corrected by GPS', true);
    await p.screenshot({ path: `${out}/startup-loc.png` }); await ctx.close();
  }
  { // refused: one message, straight away
    const ctx = await b.createBrowserContext(), p = await open(ctx, '#map'); await until(p, () => !window.MF_APP.state.starting);
    await p.evaluate(() => { window.__c = 0; navigator.geolocation.getCurrentPosition = (ok, no) => { window.__c++; setTimeout(() => no({ code: 1 }), 50); }; document.getElementById('locbtn').click(); }); await wait(400);
    check('refused: says so, asks once', await p.evaluate(() => window.__c === 1 && /allow/i.test(document.getElementById('toast').textContent))); await ctx.close();
  }
  { // allowed earlier: found in the background at start
    const ctx = await b.createBrowserContext(); await ctx.overridePermissions(base, ['geolocation']);
    const p = await open(ctx, '#map'); await until(p, () => !!window.MF_APP.state.loc); check('allowed earlier: found without tapping', true); await ctx.close();
  }
  { // service worker: the second open needs no network for the app's own files
    const ctx = await b.createBrowserContext(), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '/', { waitUntil: 'load' });
    await p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)); await wait(800);
    await p.setOfflineMode(true);
    for (const path of ['/', '/index.html', '/tv', '/m/some-masjid', '/ABC234', '/?maps=x']) { await p.goto(base + path, { waitUntil: 'domcontentloaded' }); check('opens offline ' + path, await p.evaluate(() => !!window.MF_APP && getComputedStyle(document.getElementById('nav')).display !== 'inline')); }
    await p.setOfflineMode(false); await p.goto(base + '/admin/', { waitUntil: 'domcontentloaded' }); check('admin is not replaced by the app', await p.evaluate(() => !document.getElementById('mapwrap'))); await ctx.close();
  }
  console.log('ERRORS:', errs.length ? errs : 'none'); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.error('TEST FAILED', e); process.exit(1); });
