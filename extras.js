// Eid prayers, privacy and terms pages, account deletion, and the super admin's quick-add tools
// (add a mosque where you stand, then photograph its board; or import a spreadsheet).
(function () {
  'use strict';
  var A = window.MF_APP, API = window.MF_API, C = window.MF_CONFIG || {}, U = window.MF_UTIL;
  if (!A) return;
  var S = A.state, t = A.t, esc = A.esc, L = A.L;
  function $(id) { return document.getElementById(id); }
  var SOON_DAYS = 10, PAGE_DAYS = 30;
  function daysFrom(iso) { var a = new Date(U.today() + 'T00:00:00'), b = new Date(iso + 'T00:00:00'); return Math.round((b - a) / 864e5); }
  function kindName(k) { return t(k === 'eid_fitr' ? 'eid_fitr' : 'eid_adha'); }
  function when(iso) { var n = daysFrom(iso); return n === 0 ? t('eid_today') : n === 1 ? t('eid_tomorrow') : t('eid_in_days', { n: '<bdi>' + n + '</bdi>' }); }
  function chips(e) { return '<div class="ejs">' + e.jamats.map(function (j) { return '<span class="ej">' + A.T12(j) + '</span>'; }).join('') + '</div>'; }

  /* ---------------- Eid: public ---------------- */
  function upcoming(m, days) { return (m.eid || []).filter(function (e) { var n = daysFrom(e.date); return n >= 0 && n <= days; })[0]; }
  function eidSoon() { // the next Eid within 10 days, with every mosque that has times for it
    var best = null;
    S.list.forEach(function (m) { var e = upcoming(m, SOON_DAYS); if (e && (!best || e.date < best.date)) best = { date: e.date, kind: e.kind }; });
    if (!best) return null;
    best.items = [];
    S.list.forEach(function (m) { (m.eid || []).forEach(function (e) { if (e.date === best.date && e.kind === best.kind) best.items.push({ m: m, e: e }); }); });
    return best;
  }
  function hasSoonEid(m) { var s = eidSoon(); return !!(s && (m.eid || []).some(function (e) { return e.date === s.date && e.kind === s.kind; })); }
  function homeBanner() {
    var s = eidSoon(); if (!s) return '';
    return '<button type="button" class="eidban" data-act="eidopen"><span class="eidmoon">☾</span><span><b>' + t('eid_banner_t', { kind: kindName(s.kind), date: esc(A.fdate(s.date)) }) + '</b><span class="sub">' + when(s.date) + ' · ' + t('eid_banner_b', { n: '<bdi>' + s.items.length + '</bdi>' }) + '</span></span><span class="eidgo">' + t('eid_see') + '</span></button>';
  }
  function mosqueEid(m) {
    var e = upcoming(m, PAGE_DAYS); if (!e) return '';
    return '<div class="eidcard"><div class="eidh"><span class="eidmoon">☾</span><div><b>' + t('eid_title', { kind: kindName(e.kind) }) + '</b><div class="sub">' + esc(A.fdate(e.date, { weekday: 'long', day: 'numeric', month: 'long' })) + ' · ' + when(e.date) + '</div></div></div>' +
      chips(e) + (e.place ? '<div class="eidp">' + A.icon.pin + '<span dir="auto">' + esc(e.place) + '</span></div>' : '') + (e.note ? '<p class="sub" dir="auto">' + esc(e.note) + '</p>' : '') + '</div>';
  }
  function sheetLine(m) {
    var e = upcoming(m, SOON_DAYS); if (!e) return '';
    return '<div class="eidline">☾ ' + kindName(e.kind) + ' · ' + esc(A.fdate(e.date)) + ': ' + e.jamats.map(function (j) { return A.T12(j); }).join(', ') + '</div>';
  }
  function viewEid() {
    var s = eidSoon();
    var h = '<div class="hhead"><div><button type="button" class="link back" data-act="xback">‹ ' + t('back') + '</button><h1>' + (s ? t('eid_title', { kind: kindName(s.kind) }) : t('eid_chip')) + '</h1>' +
      (s ? '<div class="sub">' + esc(A.fdate(s.date, { weekday: 'long', day: 'numeric', month: 'long' })) + ' · ' + when(s.date) + '</div>' : '') + '</div></div>';
    if (!s) return h + '<div class="empty">' + t('eid_none_public') + '</div>';
    var items = s.items.slice().sort(function (a, b) { return a.e.jamats[0] < b.e.jamats[0] ? -1 : a.e.jamats[0] > b.e.jamats[0] ? 1 : (S.loc ? A.dist(a.m) - A.dist(b.m) : 0); });
    h += '<div class="notice"><div>' + t('eid_moon') + '</div></div><div class="eidlist">';
    items.forEach(function (x) {
      var m = x.m, e = x.e;
      h += '<div class="eidrow"><button type="button" class="eidrb" data-act="open" data-id="' + m.id + '"><b>' + esc(L(m.name)) + '</b><span class="sub">' + esc(L(m.area)) + (S.loc ? ' · ' + A.kmTxt(m) : '') + '</span>' + chips(e) +
        (e.place ? '<span class="sub" dir="auto">' + esc(e.place) + '</span>' : '') + '</button>' +
        '<a class="pill pri sm" href="' + A.dirUrl(m.lat, m.lng, m.place_id) + '" target="_blank" rel="noopener">' + A.icon.dir + t('directions') + '</a></div>';
    });
    return h + '</div>';
  }

  /* ---------------- Eid: committee editor ---------------- */
  var editing = null; // entry being edited
  function eidEditor(m) {
    var list = m.eid || [], e = editing && editing.mosque_id === m.id ? editing : null;
    var js = (e && e.jamats) || [];
    var h = '<div class="sec"><h3 class="h3">☾ ' + t('eid_editor') + '</h3><p class="hint" style="margin-top:0">' + t('eid_editor_hint') + '</p>';
    h += list.length ? list.map(function (x) {
      return '<div class="eidadm"><div><b>' + kindName(x.kind) + ' · ' + esc(A.fdate(x.date)) + '</b><div class="sub">' + x.jamats.map(function (j) { return A.T12(j); }).join(', ') + (x.place ? ' · <span dir="auto">' + esc(x.place) + '</span>' : '') + '</div></div>' +
        '<div class="row"><button type="button" class="btn s o" data-act="eidedit" data-id="' + esc(x.id) + '">' + t('eid_edit') + '</button><button type="button" class="btn s r" data-act="eiddel" data-id="' + esc(x.id) + '">' + t('eid_delete') + '</button></div></div>';
    }).join('') : '<p class="sub">' + t('eid_none') + '</p>';
    h += '<form class="f eidform" data-xform="eid" data-id="' + m.id + '">' + (e ? '<input type="hidden" name="id" value="' + esc(e.id) + '">' : '') +
      '<div class="two"><label>' + t('eid_kind') + '<select name="kind"><option value="eid_fitr"' + (e && e.kind === 'eid_fitr' ? ' selected' : '') + '>' + t('eid_fitr') + '</option><option value="eid_adha"' + (e && e.kind === 'eid_adha' ? ' selected' : '') + '>' + t('eid_adha') + '</option></select></label>' +
      '<label>' + t('eid_date') + '<input type="date" name="date" required min="' + U.today() + '" value="' + esc((e && e.date) || '') + '"></label></div>' +
      '<div class="ejgrid">' + [0, 1, 2, 3].map(function (i) { return '<label>' + t('eid_jamat_n', { n: i + 1 }) + '<input type="time" name="j' + i + '"' + (i === 0 ? ' required' : '') + ' value="' + (js[i] || '') + '"></label>'; }).join('') + '</div>' +
      '<label>' + t('eid_place') + '<input name="place" maxlength="120" placeholder="' + esc(t('eid_place_ph')) + '" value="' + esc((e && e.place) || '') + '"></label>' +
      '<label>' + t('eid_note') + '<input name="note" maxlength="300" value="' + esc((e && e.note) || '') + '"></label>' +
      '<div class="row"><button class="btn g">' + t(e ? 'eid_update' : 'eid_save') + '</button>' + (e ? '<button type="button" class="btn o" data-act="eidnew">' + t('cancel') + '</button>' : '') + '</div></form></div>';
    return h;
  }
  async function afterAdminChange(msg) { await A.refreshMine(); await A.reloadList(); A.toast(msg); A.render(); }

  /* ---------------- Privacy and terms ---------------- */
  // The text lives in privacy.html and terms.html (also public pages at /privacy and /terms); the app shows the same copy.
  var LEGAL = {};
  function legal(kind) {
    var d = LEGAL[kind];
    if (!d || d.err) {
      if (!d) LEGAL[kind] = d = { wait: true };
      if (d.err) LEGAL[kind] = null; // tried again next time the page is opened
      else fetch(kind + '.html').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (x) {
        var p = new DOMParser().parseFromString(x, 'text/html'); LEGAL[kind] = { h: p.getElementById('legal').innerHTML, sub: p.querySelector('.sub').textContent };
      }).catch(function () { LEGAL[kind] = { err: true }; }).then(function () { if (S.view === kind) A.render(); });
    }
    var h = '<div class="hhead"><div><button type="button" class="link back" data-act="xback">‹ ' + t('back') + '</button><h1>' + t(kind === 'privacy' ? 'x_privacy' : 'x_terms') + '</h1>' + (d.sub ? '<div class="sub">' + esc(d.sub) + '</div>' : '') + '</div></div>';
    if (d.err) return h + '<div class="empty">' + t('err_generic') + '</div>';
    if (!d.h) return h + '<div class="mload" role="status" aria-label="' + t('loading') + '"><span class="moonld"></span></div>';
    return h + '<div class="legal" dir="ltr" lang="en">' + (S.lang === 'ur' ? '<p class="notice">' + t('x_legal_en') + '</p>' : '') + d.h + '</div>';
  }
  function footer(signedIn) {
    return '<div class="lfoot"><a href="#privacy">' + t('x_privacy') + '</a> · <a href="#terms">' + t('x_terms') + '</a>' + (signedIn ? ' · <button type="button" class="link r" data-act="xdelete">' + t('x_delete') + '</button>' : '') + '</div>' + '<div class="ldev"><span>' + t('au_dev') + '</span><img src="icons/zeoez.svg" alt="zeoez"></div>';
  }

  /* ---------------- Super admin: quick add ---------------- */
  function surveyBanner(m) {
    if (S.survey !== m.id) return '';
    return '<div class="notice ok survey"><div><b>' + t('x_survey_t') + '</b><br>' + t('x_survey_b') + '<div class="row" style="margin-top:8px"><button type="button" class="btn s g" data-act="xnext">+ ' + t('x_next') + '</button><button type="button" class="btn s o" data-act="xsurveydone">' + t('x_done') + '</button></div></div></div>';
  }
  var CSV_COLS = ['name_en', 'name_ur', 'area_en', 'lat', 'lng', 'google_place_id', 'fajr_azan', 'fajr_jamat', 'dhuhr_azan', 'dhuhr_jamat', 'asr_azan', 'asr_jamat', 'maghrib_azan', 'maghrib_jamat', 'isha_azan', 'isha_jamat', 'jumuah_azan', 'jumuah_jamat', 'jumuah_jamat2'];
  var PR = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'];
  function parseCSV(text) {
    var rows = [], row = [], f = '', q = false;
    text = String(text).replace(/^﻿/, '');
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
  }
  function toHM(v, prayer) { // "17:45", "5:45", "5:45 PM", "5.45" -> "17:45"; bare morning/evening hours guessed from the prayer
    v = String(v || '').trim().toUpperCase().replace('.', ':'); if (!v) return '';
    var m = v.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/); if (!m) return null;
    var h = +m[1], mi = +m[2]; if (h > 23 || mi > 59) return null;
    if (m[3] === 'PM' && h < 12) h += 12; if (m[3] === 'AM' && h === 12) h = 0;
    if (!m[3] && h < 12 && h >= 1 && ['asr', 'maghrib', 'isha'].indexOf(prayer) >= 0) h += 12;
    if (!m[3] && h >= 1 && h <= 4 && (prayer === 'dhuhr' || prayer === 'jumuah')) h += 12;
    return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
  }
  var CSVSTATE = null;
  function readCSV(text) {
    var rows = parseCSV(text); if (!rows.length) return { ok: [], bad: [] };
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); }), out = { ok: [], bad: [] };
    rows.slice(1).forEach(function (r, i) {
      var o = {}; head.forEach(function (h, j) { o[h] = String(r[j] == null ? '' : r[j]).trim(); });
      var why = [];
      if (!o.name_en) why.push(t('x_csv_noname'));
      var lat = parseFloat(o.lat), lng = parseFloat(o.lng);
      if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) why.push(t('x_csv_nolatlng'));
      var times = [];
      PR.forEach(function (p) {
        var az = toHM(o[p + '_azan'], p), jm = toHM(o[p + '_jamat'], p), j2 = p === 'jumuah' ? toHM(o.jumuah_jamat2, p) : '';
        if (az === null) why.push(t('x_csv_badtime', { c: p + '_azan' })); if (jm === null) why.push(t('x_csv_badtime', { c: p + '_jamat' })); if (j2 === null) why.push(t('x_csv_badtime', { c: 'jumuah_jamat2' }));
        if (az && jm) times.push({ prayer: p, azan: az, jamat: jm, jamat2: j2 || null });
        else if (az || jm) why.push(t('x_csv_half', { p: p })); // azan and jamat go together
        else if (j2) why.push(t('x_csv_half', { p: p }));
      });
      if (why.length) out.bad.push({ r: i + 2, why: why.join(', ') });
      else out.ok.push({ r: i + 2, m: { name_en: o.name_en, name_ur: o.name_ur || null, area_en: o.area_en || null, lat: lat, lng: lng, google_place_id: o.google_place_id || null }, times: times });
    });
    return out;
  }
  function csvModal() {
    var tpl = CSV_COLS.join(',') + '\nMasjid-e-Example,,Electronic City Phase 2,12.8399,77.6770,,05:10,05:30,12:15,13:00,16:20,16:45,17:50,17:55,19:10,19:30,12:45,13:30,14:15\n';
    A.modal('<h2>' + t('x_csv_t') + '</h2><p class="sub">' + t('x_csv_b') + '</p><p><a class="link" download="mosqueinfo-mosques.csv" href="data:text/csv;charset=utf-8,' + encodeURIComponent(tpl) + '">' + t('x_csv_tpl') + '</a></p>' +
      '<label class="fl">' + t('x_csv_file') + '<input type="file" accept=".csv,text/csv" data-xfile="csv"></label><div id="csvout"></div>' +
      '<div class="row"><button type="button" class="btn o" data-act="closemodal">' + t('cancel') + '</button></div>');
  }
  function drawCSV() {
    var o = $('csvout'); if (!o || !CSVSTATE) return;
    var r = CSVSTATE;
    o.innerHTML = '<p><b>' + (r.result ? t('x_csv_failed', { n: r.bad.length }) : t('x_csv_preview', { n: r.ok.length, b: r.bad.length })) + '</b></p>' +
      (r.bad.length ? '<div class="csvbad">' + r.bad.slice(0, r.result ? 200 : 12).map(function (b) { return '<div>' + t('x_csv_row', { r: b.r, why: esc(b.why) }) + '</div>'; }).join('') + '</div>' : '') +
      (r.ok.length ? '<button type="button" class="btn g wide" data-act="xcsvgo">' + t('x_csv_go', { n: r.ok.length }) + '</button>' : '');
  }
  async function importCSV(btn) {
    var r = CSVSTATE; if (!r || !r.ok.length) return; btn.disabled = true;
    var done = 0, fails = [], seen = {};
    function key(n, a) { return String(n || '').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + String(a || '').trim().toLowerCase().replace(/\s+/g, ' '); }
    ((S.sup && S.sup.mosques) || []).forEach(function (m) { seen[key(m.name, m.area)] = 1; });
    (S.list || []).forEach(function (m) { seen[key(m.name && m.name.en, m.area && m.area.en)] = 1; if (m.place_id) seen['g:' + m.place_id] = 1; });
    for (var i = 0; i < r.ok.length; i++) {
      var x = r.ok[i], k = key(x.m.name_en, x.m.area_en), g = x.m.google_place_id ? 'g:' + x.m.google_place_id : '';
      if (seen[k] || (g && seen[g])) { fails.push({ r: x.r, why: t('x_csv_dup') }); continue; }
      var id = null;
      try {
        id = await API.addMosque(Object.assign({}, x.m, { status: 'pending' })); // published only once its times are saved
        if (x.times.length) await API.saveTimes(id, x.times, U.today());
        await API.setMosqueStatus(id, 'verified');
        seen[k] = 1; if (g) seen[g] = 1; done++; btn.textContent = done + ' / ' + r.ok.length;
      } catch (e) {
        console.error(e);
        fails.push({ r: x.r, why: (id ? t('x_csv_pending') + ' ' : '') + ((e && e.message) || t('err_generic')) });
        if (id) { seen[k] = 1; if (g) seen[g] = 1; }
      }
    }
    CSVSTATE = { ok: [], bad: fails, result: true };
    A.toast(t('x_csv_done', { n: done }) + (fails.length ? ' · ' + t('x_csv_failed', { n: fails.length }) : ''));
    await A.reloadList(); A.reloadSuper();
    if (fails.length) drawCSV(); else { CSVSTATE = null; A.closeModal(); }
  }

  /* ---------------- events ---------------- */
  function act(a, b) {
    var id = b.getAttribute('data-id');
    switch (a) {
      case 'eidopen': A.go('eid'); return true;
      case 'xback': if (history.length > 1) history.back(); else A.go('map'); return true;
      case 'eidedit': { var m = A.byId(S.amid); editing = m && (m.eid || []).filter(function (x) { return x.id === id; })[0]; if (editing) editing = Object.assign({ mosque_id: m.id }, editing); A.render(); var f = document.querySelector('[data-xform="eid"]'); if (f) f.scrollIntoView({ block: 'center' }); return true; }
      case 'eidnew': editing = null; A.render(); return true;
      case 'eiddel': API.deleteEid(id).then(function () { editing = null; return afterAdminChange(t('eid_deleted')); }, function (e) { A.toast(esc(e.message)); }); return true;
      case 'xdelete':
        A.modal('<h2>' + t('x_delete_t') + '</h2><p>' + t('x_delete_b') + '</p><div class="row"><button type="button" class="btn r" data-act="xdeleteyes">' + t('x_delete_yes') + '</button><button type="button" class="btn o" data-act="closemodal">' + t('cancel') + '</button></div>');
        return true;
      case 'xdeleteyes':
        b.disabled = true;
        API.deleteAccount().then(async function () {
          if (window.MF_ACC && window.MF_ACC.signOutCleanup) await window.MF_ACC.signOutCleanup(false); // the server rows went with the account
          A.closeModal(); S.user = null; S.my = []; S.amid = null; S.adata = null; S.super = false; S.follows = {};
          if (window.MF_ACC) await window.MF_ACC.load(); A.go('account'); A.render(); A.toast(t('x_deleted'));
        }, function (e) { b.disabled = false; A.toast(esc(e.message)); });
        return true;
      case 'xloc':
        if (!navigator.geolocation) { A.toast(t('loc_fail')); return true; }
        b.disabled = true;
        navigator.geolocation.getCurrentPosition(function (p) {
          b.disabled = false; var f = b.closest('form'); if (!f) return;
          f.querySelector('[name=lat]').value = p.coords.latitude.toFixed(6); f.querySelector('[name=lng]').value = p.coords.longitude.toFixed(6);
          A.toast(t('x_loc_ok', { m: Math.round(p.coords.accuracy) }));
        }, function () { b.disabled = false; A.toast(t('loc_fail')); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
        return true;
      case 'xnext': S.survey = null; A.go('super'); setTimeout(function () { if (window.MF_ACC) window.MF_ACC.act('saddmosque', document.createElement('button')); }, 300); return true;
      case 'xsurveydone': S.survey = null; A.go('super'); return true;
      case 'xcsv': CSVSTATE = null; csvModal(); return true;
      case 'xcsvgo': importCSV(b); return true;
    }
    return false;
  }
  document.addEventListener('change', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-xfile') === 'csv') {
      var file = e.target.files && e.target.files[0]; if (!file) return;
      var rd = new FileReader(); rd.onload = function () { CSVSTATE = readCSV(rd.result); drawCSV(); }; rd.readAsText(file);
    }
  });
  document.addEventListener('submit', async function (e) {
    var f = e.target.closest('[data-xform]'); if (!f) return; e.preventDefault();
    var d = new FormData(f), btn = f.querySelector('button:not([type=button])');
    function val(n) { return String(d.get(n) || '').trim(); }
    if (f.getAttribute('data-xform') === 'eid') {
      var js = [0, 1, 2, 3].map(function (i) { return val('j' + i); }).filter(Boolean);
      if (!js.length) { A.toast(t('eid_need_time')); return; }
      for (var i = 1; i < js.length; i++) if (A.toMin(js[i]) <= A.toMin(js[i - 1])) { A.toast(t('eid_order')); return; }
      if (btn) btn.disabled = true;
      try {
        await API.saveEid(f.getAttribute('data-id'), { id: val('id') || null, kind: val('kind'), date: val('date'), jamats: js, place: val('place'), note: val('note') });
        editing = null; await afterAdminChange(t('eid_saved'));
      } catch (x) { A.toast(esc(x.message)); if (btn) btn.disabled = false; }
    }
  });

  window.MF_EXTRA = { view: function (v) { return v === 'eid' ? viewEid() : legal(v); }, homeBanner: homeBanner, mosqueEid: mosqueEid, sheetLine: sheetLine, eidSoon: eidSoon, hasSoonEid: hasSoonEid, eidEditor: eidEditor, surveyBanner: surveyBanner, footer: footer, act: act, _readCSV: readCSV };
})();
