# Mosque Info – notes for Claude Code

Mosque directory PWA by zeoez, live at https://mosqueinfo.zeoez.io (Cloudflare Pages, deploys on push to `main`).
Static files, no build step. Backend is its own Supabase project (not the Morfosis ERP one): since mi-6.0 the "mosqueinfo" project `dikzppnpzwzvumekkses` (Mumbai) in the mosqueinfo@zeoez.io Supabase account. The old project `rpvayzpdjfcpnmpsxpbk` ("mosqueinfoold", old account) is kept only as a backup. Cloudflare Pages project `mosqueinfo` (mosqueinfo-3b9.pages.dev) in the new Cloudflare account.

## Rules
- Never touch the Morfosis ERP Supabase project.
- Never put the service_role key in the client; secrets only in Supabase secrets.
- Never overwrite `config.js` (holds the live keys).
- English-only UI copy unless asked (Urdu app language and Arabic duas are fine).
- No popups: every form is a full page.
- Stakeholder docs: tables, brief.

## Release routine
Claude does the whole release itself (the user asked for this): no hand-off of commands.
1. Bump `version.js` (`self.MF_VERSION = 'mi-X.Y'`) – a new value makes every browser fetch the new files. Never skip it: since mi-6.1 phones open the app from the saved release, so a push without a bump (even just `config.js`) does not reach them. Write it without a BOM.
2. Run the tests in `tests/` (Puppeteer; serve a scratch copy of the folder with a blank-keys `config.js` so it runs in demo mode; never edit the real `config.js`).
3. SQL / edge functions, when changed: first `supabase projects list` must show "mosqueinfo" (the CLI login is shared with ERP work; if it shows "erp", stop and ask the user to `supabase login --no-browser` with the Mosque Info account). Run SQL with `supabase db query --linked -f <file>.sql` (this folder is linked to `dikzppnpzwzvumekkses`); deploy with `supabase functions deploy <name> --project-ref dikzppnpzwzvumekkses --no-verify-jwt`. SQL goes before the app code that needs it. Never use the Supabase MCP connector here (it only sees ERP).
4. Commit, then push with the mosqueinfo GitHub login without changing the user's active `gh` account (bash):
   `GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c 'credential.helper=!f(){ echo username=mosqueinfo; echo "password=$(gh auth token --user mosqueinfo)"; }; f' push`
5. Check the live site serves the new `version.js` (Cloudflare Pages deploys in a minute or two).

## Files
| File | What |
|---|---|
| `app.js` | Main app: routes, list, map sheet, masjid page (`viewMosque`, `timesCard`), committee admin |
| `tv.js` | TV screen (`MF_TV`): themes Auto/Light/Dark, arch styles Dome/Arch/Square/Round (`wide/pointed/square/round`), options panel, offline + wake handling |
| `journey.js` | Journey planner (routes, jamat on the way, Leave now / Depart at / Arrive by sheet) |
| `community.js` | Photos, discussion, visitor time updates (photo/OCR or typed, with 2nd jamat and Jumah 3rd) |
| `account.js` | Sign-in, account, super-admin panel |
| `donate.js` | Donations (`MF_DON`): donate page `#give-<slug>`, appeals (simple / area: sqft squares or musalla mats / BOQ materials), basket, UPI QR, `#receipt-<id>`, donations received; committee Donations tab; super admin tab. Live + demo data in the same file |
| `ramadan.js`, `extras.js`, `volunteer.js` | Ramadan/Janazah, Eid/privacy/terms, volunteer survey |
| `moon.js` | Loader (Islamic rosette) for every `.moonld`; kept the old name |
| `pwa.js` | Install, pull-to-refresh (rosette), map refresh button |
| `i18n.js` | English/Urdu strings + `MF_HIJRI` (Hijri date with our own month names) |
| `sw.js` | Service worker: app page and its files open from the saved release (cache first, one complete release per `version.js`), everything else network-first with offline fallback; clean copies of redirected pages |
| `lib/` | `adhan.umd.min.js`, `qrcode.min.js` (served locally so the TV works offline) |
| `admin/index.html` | Admin console (embedded via `#console`, tabs by hash e.g. `#console-approvals`) |
| `functions/[code].js` | Share-link previews for `/CODE` |
| `functions/api/gmaps.js` | `/api/gmaps?u=` follows a Google Maps short link (Google hosts only) and returns lat/lng/name |
| `supabase/functions/` | `notify` (push), `email-code`, `read-timetable` (OCR) |
| `mosqueinfo-phase*.sql` | Database migrations (phase12 must be run before redeploying `read-timetable` and `email-code`; phase13 = donations, off per masjid until a super admin turns them on; phase14 = donation privacy/abuse limits, `donation_quote`, `checked_rev`, demo hiding — live since mi-5.6). `mosqueinfo-demo-masjid.sql` adds "Demo Masjid (test)" (mosques.demo = true: only super admins and its committee see it); remove with `delete from mosques where slug = 'demo-masjid-test'` |

## Current state (mi-6.6)
- Terms tick box (mi-6.6): `agreeBox()` in app.js goes in every form where the public posts (comment, photos, visitor times, add a mosque); it is asked once per phone (`mf_terms`) and again when `TERMS_V` changes. Required by Google Play: put it in any new public form too.
- Google Play app (mi-6.4): `android/` builds a Trusted Web Activity, package `io.zeoez.mosqueinfo` (see `android/README.md`). Personal Play account. Donations are hidden in it for now (user's choice): `MF_ANDROID` is set in index.html and donate.js then does not start, so any new donation entry point must check `window.MF_DON`. After the first upload, add Play's app signing SHA-256 to `.well-known/assetlinks.json`, or the app shows a browser bar. The upload key is with the user, never in the repo. Store listing text, images and data safety answers: `android/store/` (keep the answers true when the app starts storing something new).
- Policy pages (mi-6.2): `privacy.html`, `terms.html`, `delete-account.html` are public pages at `/privacy`, `/terms`, `/delete-account` (Play Store needs them) and the only copy of the text: `legal()` in extras.js shows what is inside `#legal` for `#privacy` / `#terms`. Change the date when the text changes, and keep it true to what the app stores. Keep the `email_off` comments (mi-6.3): without them Cloudflare hides the email address and the app shows "[email protected]".
- Reporting (mi-6.2): Report on each comment and photo (`reportItem` in app.js) saves to `time_reports` as `[comment:<id>] reason` / `[photo:<id>] reason` (no new table). The committee's Inbox and admin console > Approvals show the item with Remove / Keep it. The reporter's phone hides it, and optionally everyone with that name (`mf_hidden`).
- Back button on the map (mi-6.2): while a journey, results or a place is open there is one extra history entry marked `mfsheet` (`markBack`, `sheetBack` in app.js; `MF_JOURNEY.back`). Tests for all of mi-6.2: `tests/policy.js`.
- The map opens on the person when location is already allowed (`MAP.startAt`), unless they have moved it. List: at most one banner above the mosques, the rest and the "Choose your masjid" card below.
- Start-up (mi-6.1): a returning visitor sees the list saved on the phone (`mf_cache`) at once, and fresh data replaces it (`init`, `softRender` in app.js); server calls run together, and pages in `EARLY` don't wait for the sign-in. The supabase-js address is in both `index.html` (preload) and `loadSB` in data.js: change both. Location (`findMe`) shows the quick network fix first, then GPS corrects it; if already allowed it is found in the background at start (`warmLoc`). Test: `tests/startup.js`.
- TV Sehri/Iftar card: ivory with a gold frame (light) / gold frame on the dark background (dark), chosen by the user over the old green; portrait layout kept as is (3 + 2 arches). Colours are the `--ram-*` variables on `.tva-light` / `.tva-dark` in styles.css. The masjid page Today card matches it (ivory, gold frame: `.gc .fx-box` in styles.css, mi-5.8), and so do the map-sheet Sehri line `.fx-line` and the home-card strip `.hc-fx` (mi-5.9).
- Notices: committee Events tab has a Notices editor (message, optional Urdu, show-until date, pin, delete) writing `announcements`; super admins reach it via admin console > Mosques > Manage. API: `addNotice/deleteNotice/pinNotice`, `adminData().notices`.
- Donation sharing: Share button on each appeal (`#give-<slug>/<appealId>`) and each BOQ item (`#give-<slug>/<appealId>/<itemId>`, opens on its category, highlighted). `#give-<slug>/share` = tick-box picker; it builds `#give-<slug>/pick-<tokens>` (tokens `a<id prefix>` whole appeal, `i<id prefix>` single item, joined by `.`), a page showing only those with the cart. All ticked = plain `#give-<slug>`. Test: `tests/share.js`.
- Donation safety (phase 14): receipts need the giving phone's device id (or committee/super/the donor's account), else a short version without UTR or hidden names; the pay page asks `donation_quote` for the price before showing a QR; over ₹1,00,000 is paid in parts (one donation, UTRs in `utr` + `utr_more`); "Turn on" sends `checked_rev` and fails with `details_changed` if the committee edited the UPI/bank details since; editing an approved appeal sends it back for review.
- Donations (phase 13, `donate.js`): committee asks with the trust's UPI/bank details, super admin turns on (admin console > Donations, or the in-app super panel). UPI QR straight to the trust; committee confirms payments and records offline/materials. Unchecked UPI donations hold quantities for 3 days. Test: `tests/donate.js`.
- Google Maps place to Mosque Info: Android share sheet (manifest `share_target`, installed app), pasting a Maps link in the map search (or the "Paste a Google Maps link" suggestion), or `/?maps=<link>`. Opens the masjid page if already listed, else the "Add this mosque" sheet. Test: `tests/gmaps.js`.
- Masjid page (Google Maps style cards): header (see below); Namaz times table (Prayer, Starts, Azan, Jamat, Ends); Notices; Today; Facilities; Photos; Events; Discussion. No ratings/reviews tab.
- Spelling is "Jumah" everywhere (internal key stays `jumuah`).
- App opens on the map; while starting it shows only the loader (`S.booting`).
- Masjid header: Directions/Follow/Share/Call(or On TV)/More; More opens a row in place (Map, On TV, Update times, Report); a sticky jump strip (Namaz times, Photos, Discussion) sits under it.
- Google mosques not on Mosque Info show as red drops with a white "+" and an "Add mosque" label (the user wants red: it tells people the mosque is on Google and needs adding).
- Volunteer programme UI is switched off (`MF_VOL.accountCard` returns ''); `tests/volunteer.js` skips itself until it is back.
- Demo artifact of the app: https://claude.ai/artifact/CHzRKAX88eHowFHeyPoCRc
