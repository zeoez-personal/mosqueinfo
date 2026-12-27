// Builds the Google Play app. See README.md. Run from a folder where @bubblewrap/core is installed, or set NODE_PATH.
const VERSION_CODE = 1, VERSION_NAME = '1.0.0'; // raise the code for every upload to Google Play
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const { TwaManifest, TwaGenerator, ConsoleLog } = require('@bubblewrap/core');
const root = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || 'out'), HOST = 'mosqueinfo.zeoez.io';
(async () => {
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error(out + ' is not empty');
  fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, r) => { r.setHeader('content-type', 'image/png'); fs.createReadStream(path.join(root, 'icons', path.basename(q.url))).pipe(r); }); // icons come from this repo
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const ic = n => 'http://127.0.0.1:' + srv.address().port + '/' + n;
  const cut = (name, short, hash) => ({ name, shortName: short, url: 'https://' + HOST + '/?app=android#' + hash, chosenIconUrl: ic('icon-192.png') });
  const m = new TwaManifest({
    packageId: 'io.zeoez.mosqueinfo', host: HOST, name: 'Mosque Info', launcherName: 'Mosque Info', display: 'standalone', orientation: 'default',
    startUrl: '/?app=android', webManifestUrl: 'https://' + HOST + '/manifest.webmanifest', fullScopeUrl: 'https://' + HOST + '/',
    themeColor: '#FFFFFF', themeColorDark: '#FFFFFF', navigationColor: '#FFFFFF', navigationColorDark: '#FFFFFF', // the app has no dark mode
    navigationDividerColor: '#D5DED8', navigationDividerColorDark: '#D5DED8', backgroundColor: '#FFFFFF',
    iconUrl: ic('icon-512.png'), maskableIconUrl: ic('maskable-512.png'), monochromeIconUrl: ic('badge-96.png'), splashScreenFadeOutDuration: 300,
    enableNotifications: true, features: { locationDelegation: { enabled: true } }, enableSiteSettingsShortcut: true, fallbackType: 'customtabs',
    shortcuts: [cut('Map', 'Map', 'map'), cut('Following', 'Following', 'saved'), cut('My masjid on screen', 'My masjid', 'mytv')],
    shareTarget: { action: '/', method: 'GET', enctype: 'application/x-www-form-urlencoded', params: { title: 'title', text: 'text', url: 'url' } },
    launchHandlerClientMode: 'focus-existing', minSdkVersion: 24, appVersion: VERSION_NAME, appVersionCode: VERSION_CODE,
    signingKey: { path: 'none', alias: 'upload' }, generatorApp: 'bubblewrap-core'
  });
  const bad = m.validate(); if (bad) throw new Error(bad);
  await new TwaGenerator().createTwaProject(out, m, new ConsoleLog('twa')); srv.close();
  // Only mosque links (/m/name and /CODE) open the app. Links to / (among them donation links, #give-…) stay in the browser.
  const mf = path.join(out, 'app/src/main/AndroidManifest.xml'); let x = fs.readFileSync(mf, 'utf8'), n = 0;
  x = x.replace(/<data android:scheme="https"\s+android:host="@string\/hostName"\s*\/>/, () => { n++; return '<data android:scheme="https" android:host="@string/hostName" />\n                <data android:pathPrefix="/m/" />\n                <data android:pathPattern="/......" />'; });
  if (n !== 1) throw new Error('link filter not found in the template'); fs.writeFileSync(mf, x);
  // jcenter has closed; use Google's mirror of Maven Central in its place
  const bg = path.join(out, 'build.gradle'); fs.writeFileSync(bg, fs.readFileSync(bg, 'utf8').replace(/jcenter\(\)/g, "maven { url 'https://maven-central.storage-download.googleapis.com/maven2/' }"));
  if (process.env.PROJECT_ONLY) return;
  const run = (c, a) => cp.execFileSync(c, a, { cwd: out, stdio: 'inherit' }), bt = process.env.ANDROID_HOME + '/build-tools/36.0.0/', ks = process.env.KEYSTORE, pw = process.env.KEYPASS_FILE;
  run(process.env.GRADLE || './gradlew', ['--no-daemon', '-q', 'bundleRelease', 'assembleRelease']);
  const o = path.join(out, 'app/build/outputs'), apk = path.join(out, 'app-release.apk'), aab = path.join(out, 'app-release.aab');
  run(bt + 'zipalign', ['-p', '-f', '4', o + '/apk/release/app-release-unsigned.apk', apk]);
  run(bt + 'apksigner', ['sign', '--ks', ks, '--ks-key-alias', 'upload', '--ks-pass', 'file:' + pw, apk]);
  fs.copyFileSync(o + '/bundle/release/app-release.aab', aab);
  run('jarsigner', ['-keystore', ks, '-storepass:file', pw, '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', aab, 'upload']);
  console.log('built', apk, aab);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
