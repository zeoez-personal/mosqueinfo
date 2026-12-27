require('fs').mkdirSync(process.argv[3] || 'out', { recursive: true });
// Policy pages, reporting comments/photos, the phone's back button on the map, list order and where the map opens (demo mode).
// Usage: node policy.js <baseUrl> <outDir>
const puppeteer = require('puppeteer-core');
const base = process.argv[2], out = process.argv[3] || 'out', wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (n, ok, x) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (x == null ? '' : ': ' + (typeof x === 'string' ? x : JSON.stringify(x)))); if (!ok) bad++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: (process.env.CHROME || '/usr/bin/google-chrome'), args: ['--no-sandbox', '--disable-gpu'] }), errs = [];
  async function run(name, hash, fn, before) {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.setViewport({ width: 360, height: 740, isMobile: true, hasTouch: true }); await p.emulateTimezone('Asia/Kolkata');
    if (before) await before(ctx, p);
    if (name === 'terms tick (photo)') await p.evaluateOnNewDocument(() => { let c; Object.defineProperty(window, 'MF_CONFIG', { get: () => c, set: v => { v.OCR = true; c = v; } }); }); // reading times from a photo is off in config.js
    await p.goto(base + '/index.html' + hash, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.MF_APP && MF_APP.state.booting === false && !MF_APP.state.starting); await wait(300);
    p.shot = n => p.screenshot({ path: `${out}/policy-${n}.png` });
    p.tap1 = async (sel, txt) => { await p.evaluate((s, t) => { const e = [...document.querySelectorAll(s)].filter(x => x.getClientRects().length && (!t || x.textContent.includes(t)))[0]; if (!e) throw new Error('missing ' + s + ' ' + (t || '')); e.click(); }, sel, txt); await wait(450); };
    p.back1 = async () => { await p.evaluate(() => { history.back(); }); await wait(450); };
    p.mode = () => p.evaluate(() => location.hash + '|' + MF_APP.state.view + '|' + (MF_APP.state.mode || '-'));
    try { await fn(p, ctx); } catch (e) { check(name, false, e.message); } await ctx.close();
  }
  await Promise.all([
    run('pages', '#privacy', async p => {
      await wait(400);
      check('privacy in the app covers donations', await p.evaluate(() => /UPI reference/.test(document.querySelector('.legal').textContent))); await p.shot('privacy');
      await p.evaluate(() => MF_APP.go('terms')); await wait(500); check('terms in the app', await p.evaluate(() => /Donations/.test(document.querySelector('.legal').textContent)));
      check('email address in the app', await p.evaluate(() => /support@zeoez\.io/.test(document.querySelector('.legal').textContent)));
    { const fs = require('fs'); check('pages switch off Cloudflare email hiding', ['privacy', 'terms', 'delete-account'].every(f => /<!--email_off-->[\s\S]*<!--\/email_off-->/.test(fs.readFileSync(__dirname + '/../' + f + '.html', 'utf8')))); }
    for (const f of ['privacy', 'terms', 'delete-account']) { await p.goto(base + '/' + f + '.html', { waitUntil: 'domcontentloaded' }); check('page ' + f, await p.evaluate(() => document.querySelectorAll('#legal h3').length > 4 && document.documentElement.scrollWidth <= innerWidth)); await p.shot('page-' + f); }
    }),
    run('comment', '#m-x', async p => {
      await p.evaluate(() => MF_APP.go('m-' + MF_APP.state.list.find(m => m.id === 'm1').slug)); await wait(900);
      const n = await p.$$eval('.cm', l => l.length); await p.tap1('.cm-rp'); await p.shot('report');
      await p.tap1('input[value=abuse]'); await p.tap1('input[name=hide]'); await p.type('#mbox textarea', 'Bad words'); await p.tap1('#mbox button', 'Send');
      const left = await p.$$eval('.cm', l => l.length); check('reported comment is hidden here', left < n, n + ' -> ' + left);
      check('kept in the masjid reports', await p.evaluate(async () => { MF_API.signIn && 1; return Object.keys(localStorage).some(k => /\[comment:[\w-]+\] Abusive or hateful: Bad words/.test(localStorage.getItem(k))); }));
      check('still on the masjid page', (await p.mode()).includes('|mosque|'), await p.mode());
      await p.tap1('[data-act=rpshow]'); check('show again', (await p.$$eval('.cm', l => l.length)) === n);
      const ph = await p.$$eval('.pth:not(.add)', l => l.length); await p.tap1('.pth:not(.add)'); await p.tap1('.rp-ph'); await p.tap1('input[value=person]'); await p.tap1('#mbox button', 'Send');
      check('reported photo is hidden here', (await p.$$eval('.pth:not(.add)', l => l.length)) === ph - 1);
    }),
    run('back: journey', '#map', async p => {
      const len = await p.evaluate(() => history.length); await p.tap1('#jbtn'); check('journey open', (await p.mode()).endsWith('|journey'), await p.mode());
      await p.back1(); check('back closes the journey', (await p.mode()) === '#map|home|-', await p.mode());
      await p.tap1('#jbtn'); await p.evaluate(() => MF_JOURNEY.act('jexit', { getAttribute() {} })); await wait(500); check('closing with the button drops the extra step', await p.evaluate(() => !history.state) && (await p.mode()) === '#map|home|-', await p.mode());
    }),
    run('back: search', '#map', async p => {
      await p.type('#mq', 'masjid'); await p.keyboard.press('Enter'); await wait(600); check('results open', (await p.mode()).endsWith('|results'), await p.mode());
      await p.tap1('.res'); check('masjid page', (await p.mode()).includes('|mosque|'), await p.mode());
      await p.back1(); check('back to the results', (await p.mode()) === '#map|home|results', await p.mode());
      await p.back1(); check('back closes the results', (await p.mode()) === '#map|home|-', await p.mode());
      await p.tap1('.mchip[data-v=parking]'); await p.tap1('#mback'); await wait(300); await p.tap1('.mchip[data-v=parking]'); check('filter reopened', (await p.mode()).endsWith('|results')); await p.back1(); check('back closes the filter', (await p.mode()) === '#map|home|-', await p.mode());
      await p.tap1('#jbtn'); await p.evaluate(() => MF_APP.go('list')); await wait(400); check('leaving by a tab', (await p.mode()).startsWith('#list|home'), await p.mode());
    }),
    run('back: form over results', '#map', async p => {
      await p.type('#mq', 'masjid'); await p.keyboard.press('Enter'); await wait(500); await p.evaluate(() => { MF_APP.modal('<p>x</p>'); MF_APP.renderMapUI(); }); await wait(200);
      await p.back1(); check('back closes only the form', await p.evaluate(() => !document.querySelector('#modal.on')) && (await p.mode()).endsWith('|results'), await p.mode()); await p.back1(); check('then the results', (await p.mode()) === '#map|home|-', await p.mode());
    }),
    run('list', '#list', async p => {
      const y = await p.evaluate(() => document.querySelector('.mrow').getBoundingClientRect().top); check('first mosque in the top 60% of the screen (px)', y < 740 * .6, Math.round(y)); await p.shot('list');
      check('one banner above the list', await p.evaluate(() => { const t = document.getElementById('tbl'); return [...document.querySelectorAll('.eidban,.jzban,.rmban,.pw-ban,.jpromo')].filter(e => e.compareDocumentPosition(t) & 4).length <= 1; }));
    }),
    ...['terms tick', 'terms tick (photo)'].map(nm => run(nm, '#list', async p => {
      await p.evaluate(() => MF_APP.go('m-masjid-e-noor')); await wait(900);
      const F = 'form[data-form=comment]', pend = () => p.evaluate(() => Object.keys(localStorage).some(k => /Tick test/.test(localStorage.getItem(k))));
      await p.type(F + ' input[name=name]', 'Sam'); await p.type(F + ' textarea', 'Tick test'); await p.tap1(F + ' button');
      check('no comment without the tick', !(await pend()) && await p.evaluate(() => /tick the box/.test(document.getElementById('toast').textContent))); await p.shot('tick');
      check('typed text is kept', await p.$eval(F + ' textarea', e => e.value === 'Tick test'));
      await p.evaluate(() => document.querySelector('[data-act=ocr]').click()); await wait(500); await p.shot('tick-times');
      if (await p.$('.ocrpick')) { check('timetable photo waits for the tick', await p.$eval('.ocrpick', e => !e.getClientRects().length)); await p.shot('tick-ocr'); }
      else { await p.tap1('[data-cform=ocr] .btn.g'); check('no times without the tick', !!(await p.$('[data-cform=ocr]'))); await p.shot('tick-times'); }
      await p.tap1('#ocrbox .agree input'); if (await p.$('.ocrpick')) check('then it opens', await p.$eval('.ocrpick', e => !!e.getClientRects().length));
      await p.back1();
      await p.evaluate(() => MF_APP.render()); check('asked only once', !(await p.$('.agree')));
      await p.type(F + ' input[name=name]', 'Sam'); await p.type(F + ' textarea', 'Tick test'); await p.tap1(F + ' button'); check('comment sent after the tick', await pend());
      await p.evaluate(() => { localStorage.setItem('mf_terms', 'old'); localStorage.setItem('mf_lang', 'ur'); }); await p.reload({ waitUntil: 'domcontentloaded' }); await wait(1500);
      check('asked again when the terms change', !!(await p.$('.agree'))); await p.evaluate(() => document.querySelector('.agree').scrollIntoView({ block: 'center' })); await p.shot('tick-ur');
    })),
    run('android app', '?app=android#list', async (p, ctx) => {
      const n = async () => [await p.evaluate(() => !!window.MF_DON), await p.evaluate(() => [...document.querySelectorAll('button,a')].filter(e => /donat/i.test(e.textContent)).length)];
      await p.evaluate(() => MF_APP.go('m-masjid-e-quba')); await wait(900); check('Android app: no donations on the masjid page', String(await n()) === 'false,0', await n());
      await p.reload({ waitUntil: 'domcontentloaded' }); await wait(1200); check('Android app: still none after a reload', String(await n()) === 'false,0');
      await p.evaluate(() => MF_APP.go('give-masjid-e-quba')); await wait(500); check('Android app: a donation link opens the home page', await p.evaluate(() => MF_APP.state.view === 'home'));
      const q = await ctx.newPage(); await q.goto(base + '/index.html#m-masjid-e-quba', { waitUntil: 'domcontentloaded' }); await wait(1800);
      check('website on the same phone: donations stay', await q.evaluate(() => !!window.MF_DON && [...document.querySelectorAll('button,a')].some(e => /donat/i.test(e.textContent))));
    }),
    run('map start', '', async (p) => {
      await wait(900); const c = await p.evaluate(() => { const r = document.querySelector('[data-me]').getBoundingClientRect(), m = document.getElementById('map').getBoundingClientRect(); return [Math.round(r.x + r.width / 2 - m.x - m.width / 2), Math.round(r.y + r.height / 2 - m.y - m.height / 2)]; });
      check('map opens on the person (px from centre)', Math.abs(c[0]) < 40 && Math.abs(c[1]) < 40, c); await p.shot('mapstart');
    }, async (ctx, p) => { await ctx.overridePermissions(base, ['geolocation']); await p.setGeolocation({ latitude: 12.852, longitude: 77.668, accuracy: 20 }); })
  ]);
  console.log('ERRORS:', errs.length ? errs : 'none'); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.error('TEST FAILED', e); process.exit(1); });
