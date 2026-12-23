/* The Director's screen. Locked with the Director code (AES-GCM, key from PBKDF2), like the cabinet.
   Scenes, the Heat, the chase counter, the party and a soundboard. Heat, chase and party are shared to the
   players' "board" button through a small Apps Script (see "GM Notes/Table board/SETUP.txt").
   The scene notes, the write token and the diary audio exist on this site only in encrypted form. */
(() => {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const toB64 = (u8) => { let s = ''; u8.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
  const store = {
    get(k, d, area) { try { const v = (area || localStorage).getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v, area) { try { (area || localStorage).setItem(k, JSON.stringify(v)); } catch {} },
    del(k, area) { try { (area || localStorage).removeItem(k); } catch {} },
  };
  const LS = 'directorBoard', SS = 'directorKey';
  const EMBED = /[?&]embed=1/.test(location.search);
  if (EMBED) document.documentElement.classList.add('embed');
  const CONDITIONS = ['Tired', 'Hurt', 'Nervous', 'Like a Fool', 'Distracted', 'Scared', 'Broken', 'Relaxed', 'Poisoned', 'Stunned', 'Frozen', 'Weak'];
  const KINDS = { run: 'A Run (on foot)', speed: 'A ride chase (Need and Speed)', dash: 'A short dash', extended: 'Slip away', timed: 'Escape against the clock' };

  /* What the players may see for each scene: places only, nothing that gives the next scene away. Editable on the Table tab. */
  const LABELS = { 1: 'Dinner at the Ritz, Cairo', 2: 'Up the Nile', 3: 'The far bank', 4: 'The ridge', 5: 'The plateau', 6: 'The great doors', 7: 'A hidden passage', 8: 'The Outer Hall', 9: 'The twisted passage', 10: 'The river tunnel', 11: 'Deep underground', 12: 'The priest\u2019s rooms', 13: 'The underground river', 14: 'The Inner Hall', 15: 'The plinth', 16: 'The inner sanctum', 17: 'The way out', 18: 'On the river', 19: 'On the run', 20: 'The Ritz, Cairo', 21: 'The streets of Cairo', 22: 'The aerodrome' };
  const QUICK = ['Session starts in 10 minutes', 'Taking a short break. Back in 10 minutes.', 'Back at the table now.', 'Please post your Grit, Luck and Conditions in the party chat before we start.', 'That is all for tonight. Thank you for playing.'];
  const MAX_NOTICES = 8, NOTICE_LEN = 200;
  let M = null;            // decrypted manifest
  let KEY = null;          // CryptoKey
  let cfg = {};            // config.table
  let dcfg = {};           // config.discord (the server id for the widget)
  let chars = [];          // characters.json
  let S, DIR;              // S = shared state, DIR = Director-only local state
  let tab = 'scenes';
  const saved = store.get(LS, null);
  S = (saved && saved.state) || { heat: { n: 4, points: 0, earned: [] }, party: [], chase: null, scene: null, notices: [], playerEdit: false, msgOn: false };
  DIR = (saved && saved.dir) || { scene: 1, done: [], specials: 0, spTurn: -1 };

  /* ---------- crypto ---------- */
  async function deriveRaw(code, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 256));
  }
  const keyFromRaw = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  async function openManifest(raw) {
    const r = await fetch('data/table-key.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('missing');
    const j = await r.json();
    const key = await keyFromRaw(raw);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(j.iv) }, key, b64(j.ct));
    return { key, manifest: JSON.parse(new TextDecoder().decode(pt)), meta: j };
  }
  async function unlock(code) {
    const r = await fetch('data/table-key.json', { cache: 'no-cache' });
    const j = await r.json();
    const raw = await deriveRaw(code, b64(j.salt), j.iter);
    const o = await openManifest(raw);
    store.set(SS, toB64(raw), sessionStorage);
    return o;
  }

  /* ---------- sync ---------- */
  let pushT = 0, pushing = false, dirty = false, retryT = 0;
  const syncEl = () => $('#sync');
  function say(msg, cls) { const e = syncEl(); if (!e) return; e.textContent = msg; e.className = 'sync ' + (cls || ''); }
  function persist() { store.set(LS, { state: S, dir: DIR }); }
  function changed() {
    persist(); render(true);
    if (!cfg.url) { say('Local only: the board is not connected yet.', ''); return; }
    dirty = true; say('Saving\u2026', ''); clearTimeout(pushT); pushT = setTimeout(push, 500);
  }
  async function push() {
    if (!cfg.url) return;
    if (pushing) { pushT = setTimeout(push, 400); return; }
    pushing = true; dirty = false;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', token: M.token, state: S }), signal: ctl.signal });
      const j = await r.json();
      if (!j || !j.ok) throw new Error((j && j.error) || 'refused');
      S.rev = j.rev; persist();
      if (!dirty) say('Shared with the table at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 'good');
    } catch (e) {
      say('Not shared yet (' + (e && e.name === 'AbortError' ? 'timed out' : (e && e.message) || 'offline') + '). Retrying\u2026', 'bad');
      clearTimeout(retryT); retryT = setTimeout(push, 5000);
    } finally { clearTimeout(t); pushing = false; }
  }
  async function pull() {
    if (!cfg.url) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&token=' + encodeURIComponent(M.token) + '&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (j && j.ok && j.state) {
        const s = j.state;
        if ((s.rev || 0) > 0) { S = { heat: s.heat || S.heat, party: s.party || [], chase: s.chase || null, scene: s.scene || null, notices: Array.isArray(s.notices) ? s.notices : [], playerEdit: !!s.playerEdit, msgOn: !!s.msgOn, rev: s.rev }; persist(); say('Connected. Board loaded.', 'good'); }
        else { say('Connected. The board was empty, so yours is being sent.', ''); push(); }
      } else say('The board did not answer properly. Check the set-up.', 'bad');
    } catch { say('The board could not be reached. Working locally.', 'bad'); }
  }

  // players' own edits come in while the Director's screen is open; take them in unless a save is waiting
  async function takePlayerEdits() {
    if (!cfg.url || !M || dirty || pushing || document.hidden) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&token=' + encodeURIComponent(M.token) + '&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (!j || !j.ok || !j.state || dirty || pushing) return;
      let hit = false;
      (j.state.party || []).forEach((sm) => {
        const m = S.party.find((x) => x.slug === sm.slug);
        if (!m || (Number(sm.mr) || 0) <= (Number(m.mr) || 0)) return;
        const before = m.grit;
        m.grit = sm.grit; m.luck = sm.luck; const newRoll = sm.dr && (!m.dr || m.dr.t !== sm.dr.t); m.bul = sm.bul; m.dr = sm.dr; m.cond = Array.isArray(sm.cond) ? sm.cond : []; m.mr = sm.mr; hit = true;
        if (newRoll) toast(m.name + ' spun the Death Roulette: chamber ' + sm.dr.r + (sm.dr.f ? (sm.dr.s ? ' was loaded, but a friend\u2019s Spotlight saved them.' : ' was loaded. Left for Dead unless a friend spends a Spotlight.') : ' was empty. Survived.'));
        if (before < 8 && m.grit >= 8) toast(m.name + ' marked the Bad Box: a Condition.');
        else if (before < 12 && m.grit >= 12) toast(m.name + ' marked the Hot Box: 2 Luck.');
      });
      if (hit) { S.rev = j.state.rev; persist(); const ae = document.activeElement; if (!(ae && ae.tagName === 'INPUT' && ae.type === 'text')) render(true); }
    } catch {}
  }
  setInterval(takePlayerEdits, 5000);


  /* ---------- messages: one thread per character, kept on the board's server ---------- */
  let INBOX = {}, msgBusy = false, msgNote = '';
  const MSGSEEN = 'dirMsgSeen';
  const seenMap = () => store.get(MSGSEEN) || {};
  const lastFrom = (arr) => { const a = (arr || []).filter((x) => x.f === 'p'); return a.length ? a[a.length - 1].id : ''; };
  const isNew = (slug) => lastFrom(INBOX[slug]) && lastFrom(INBOX[slug]) !== seenMap()[slug];
  const newCount = () => (S.party || []).filter((m) => isNew(m.slug)).length;
  function tabBadge() { const b = document.querySelector('[data-tab="messages"]'); if (b) { const n = newCount(); b.textContent = n ? 'Messages (' + n + ')' : 'Messages'; } }
  function markSeen(slug) { const m = seenMap(); m[slug] = lastFrom(INBOX[slug]); store.set(MSGSEEN, m); tabBadge(); }
  const wire = (t) => esc(telegramize(String(t || '')));
  function telegramize(text) {
    let t = String(text == null ? '' : text).replace(/\r/g, '');
    t = t.replace(/\b(Mr|Mrs|Ms|Dr|St|Capt|Col|Lt|Prof|Messrs|No)\./gi, '$1\u0001').replace(/\b([ei])\.([ge])\./gi, '$1\u0001$2\u0001').replace(/\.{2,}/g, '.');
    t = t.replace(/\.(?=\s|$)/g, ' STOP').replace(/\u0001/g, '').toUpperCase().replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
    if (t && !/STOP$/.test(t) && !/[?!]$/.test(t)) t += ' STOP';
    return t;
  }
  const hm = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const threadCard = (title, arr, slug) => `<div class="card ${slug && isNew(slug) ? 'new' : ''}"><div class="row"><b class="grow">${esc(title)}${slug && isNew(slug) ? ' \u2709 new' : ''}</b>${slug ? `<button type="button" data-a="ms-reply" data-s="${esc(slug)}">Reply</button>` : ''}</div>
      ${(arr && arr.length) ? '<ul class="thread">' + arr.slice(-12).map((x) => `<li class="${x.f === 'd' ? 'd' : 'p'}"><span class="t">${esc(hm(x.t))}</span><span><b>${x.f === 'd' ? 'YOU' : esc(String(title).toUpperCase())}</b><br>${wire(x.x)}</span></li>`).join('') + '</ul>' : '<p class="note">Nothing yet.</p>'}</div>`;
  function viewMessages() {
    const to = DIR.mto && (DIR.mto === 'party' || S.party.some((m) => m.slug === DIR.mto)) ? DIR.mto : 'party';
    const order = (S.party || []).slice().sort((a, b) => (isNew(b.slug) ? 1 : 0) - (isNew(a.slug) ? 1 : 0));
    return `<h2>Messages</h2><div class="card">
      <div class="row"><label><input type="checkbox" data-a="ms-on" ${S.msgOn ? 'checked' : ''}> Let players write to me on the board</label></div>
      <p class="note">Players write from their character\u2019s tab, as that character, and read your replies there (and in the extension). Messages are kept on the board\u2019s own server, tucked away rather than secret. Switch this off between sessions.</p></div>
      <h2>Write a message</h2><div class="card">
      <div class="row"><span class="lab">To</span><select id="msTo" data-a="ms-to" aria-label="Who the message is for"><option value="party" ${to === 'party' ? 'selected' : ''}>The whole party</option>${S.party.map((m) => `<option value="${esc(m.slug)}" ${to === m.slug ? 'selected' : ''}>${esc(m.name)} only</option>`).join('')}</select></div>
      <div class="row"><textarea id="msText" class="grow" rows="3" maxlength="500" placeholder="A telegram for the players\u2026" aria-label="Message"></textarea></div>
      <div class="row"><button type="button" class="go" data-a="ms-send" ${msgBusy ? 'disabled' : ''}>${msgBusy ? 'Sending\u2026' : 'Send telegram'}</button><span class="note" id="msNote">${esc(msgNote)}</span></div></div>
      <h2>Threads</h2>${order.map((m) => threadCard(m.name, INBOX[m.slug], m.slug)).join('')}${threadCard('To the whole party', INBOX.party, '')}
      <div class="card"><div class="row"><span class="grow note">Clear every message and start fresh (for example, after a session).</span><button type="button" class="warn" data-a="ms-clear">Clear all messages</button></div></div>`;
  }
  async function takeInbox() {
    if (!cfg.url || !M || document.hidden) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&token=' + encodeURIComponent(M.token) + '&inbox=1&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (!j || !j.ok || !j.threads) return;
      const before = JSON.stringify(INBOX), hadNew = newCount();
      INBOX = j.threads;
      if (tab === 'messages') (S.party || []).forEach((m) => { if (isNew(m.slug)) markSeen(m.slug); });
      if (JSON.stringify(INBOX) === before) return;
      if (newCount() > hadNew) { const m = S.party.find((x) => isNew(x.slug)); toast('\u2709 A message from ' + (m ? m.name : 'a player') + '.'); }
      tabBadge();
      const ae = document.activeElement;
      if (tab === 'messages' && !(ae && /^(TEXTAREA|SELECT)$/.test(ae.tagName))) render(true);
    } catch {}
  }
  setInterval(takeInbox, 5000); setTimeout(takeInbox, 1200);
  async function msAction(btn) {
    const a = btn.dataset.a;
    if (a === 'ms-reply') { DIR.mto = btn.dataset.s; persist(); render(true); const t = $('#msText'); if (t) t.focus(); return; }
    if (a === 'ms-clear') {
      if (!confirm('Clear every message, for the Director and the players?')) return;
      try { await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', token: M.token, clearMsgs: true }) }); INBOX = {}; store.set(MSGSEEN, {}); toast('Messages cleared.'); tabBadge(); render(true); } catch { toast('Could not clear them. Try again.'); }
      return;
    }
    if (a === 'ms-send') {
      const text = ($('#msText').value || '').trim(), to = ($('#msTo') || {}).value || 'party';
      if (!text || msgBusy) { msgNote = text ? '' : 'Write something first.'; const n = $('#msNote'); if (n) n.textContent = msgNote; return; }
      msgBusy = true; msgNote = ''; render(true);
      try {
        const j = await (await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', token: M.token, send: { to, text } }) })).json();
        if (!j || !j.ok) throw new Error((j && j.error) || 'It would not send.');
        msgNote = 'Sent.'; await takeInbox();
      } catch (e) { msgNote = (e && e.message) || 'It would not send. Try again.'; }
      msgBusy = false; render(true);
    }
  }

  /* ---------- ready check (automatic) and the Discord widget ---------- */
  let READY = null, DW = null, dwT = 0, readyT = 0;
  const CHECKS = ['Everyone is in the Discord server and in the voice channel', 'Everyone is signed in to Alchemy and has joined the game', 'Recording consent is confirmed', 'The scene, Heat and chase on the board are set for tonight'];
  const EXT_NOW = '1.4.0';
  const ago = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const vOld = (v) => { const a = String(v || '0').split('.').map(Number), b = EXT_NOW.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) < b[i]; } return false; };
  const isDirMe = () => { try { return localStorage.getItem('tbMe') === 'director'; } catch { return false; } };
  function dirHello() {
    if (!cfg || !cfg.url || !isDirMe() || window.parent !== window) return;      // inside the board, the board itself says hello
    let iid = ''; try { iid = localStorage.getItem('tbIid') || ''; if (iid.length < 8) { iid = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('tbIid', iid); } } catch { return; }
    fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', hello: { iid, slug: 'director', ext: false, v: '', strip: false } }) }).catch(() => {});
  }
  setInterval(dirHello, 120000); setTimeout(dirHello, 1500);
  function readyRows() {
    const now = READY ? READY.now : Date.now(), inst = READY ? READY.installs : [];
    const rows = (S.party || []).map((m) => {
      const mine = inst.filter((x) => x.slug === m.slug).sort((a, b) => b.t - a.t), best = mine[0], ext = mine.find((x) => x.ext), strip = mine.find((x) => x.strip && now - x.t < 180000);
      const live = best && now - best.t < 180000;
      const cell = (ok, text, warn) => `<td class="${ok ? 'ok' : warn ? 'warn' : 'no'}">${ok ? '\u2713' : '\u2013'}${text ? ' <small>' + esc(text) + '</small>' : ''}</td>`;
      return `<tr><th>${esc(m.name)}</th>${cell(!!best, best ? (ext ? 'extension' : 'in a browser') : '')}${cell(!!ext, ext ? 'v' + ext.v + (vOld(ext.v) ? ' (old)' : '') : '', ext && vOld(ext.v))}${cell(!!strip, '')}<td>${best ? (live ? '<b class="ok">now</b>' : esc(ago(now - best.t))) : 'not seen yet'}</td></tr>`;
    }).join('');
    const dm = inst.filter((x) => x.slug === 'director').sort((a, b) => b.t - a.t), db = dm[0], dext = dm.find((x) => x.ext), dstrip = dm.find((x) => x.strip && now - x.t < 180000);
    const dcell = (ok, text, warn) => `<td class="${ok ? 'ok' : warn ? 'warn' : 'no'}">${ok ? '\u2713' : '\u2013'}${text ? ' <small>' + esc(text) + '</small>' : ''}</td>`;
    const drow = isDirMe() ? `<tr><th>Director (you)</th>${dcell(!!db, db ? (dext ? 'extension' : 'in a browser') : '')}${dcell(!!dext, dext ? 'v' + dext.v + (vOld(dext.v) ? ' (old)' : '') : '', dext && vOld(dext.v))}${dcell(!!dstrip, '')}<td>${db ? (now - db.t < 180000 ? '<b class="ok">now</b>' : esc(ago(now - db.t))) : 'not seen yet'}</td></tr>` : '';
    const unmatched = inst.filter((x) => !x.slug && now - x.t < 86400000).length;
    return { rows: drow + rows, unmatched };
  }
  function viewReady() {
    const { rows, unmatched } = readyRows(), done = DIR.checks || [];
    const dw = DW;
    let dh;
    if (!dcfg.guildId) dh = '<p class="note">The Discord server is not set in data/config.json yet.</p>';
    else if (!dw) dh = '<p class="note">Loading\u2026</p>';
    else if (dw.off) dh = '<p class="note">The server widget is switched off. In Discord, open <b>Server Settings</b>, find the <b>Widget</b> page (in newer versions it sits under <b>Engagement</b>; scroll the left-hand list) and turn on <b>Enable server widget</b>. The invite channel can stay on \u201cno invite\u201d. Then press Refresh.</p>';
    else if (!dw.ok) dh = `<p class="note">${esc(dw.error || 'Discord did not answer.')}</p>`;
    else {
      const by = {}; dw.members.forEach((m) => { const k = m.c || ''; (by[k] = by[k] || []).push(m); });
      const dot = (s) => `<i class="dot ${esc(s)}"></i>`;
      const voice = Object.keys(by).filter(Boolean).map((c) => `<div class="vc"><b>\u{1F50A} ${esc(c)}</b> <small>(${by[c].length})</small><div>${by[c].map((m) => `<span class="pill">${dot(m.s)}${esc(m.n)}</span>`).join('')}</div></div>`).join('');
      const rest = (by[''] || []).map((m) => `<span class="pill">${dot(m.s)}${esc(m.n)}${m.g ? ' <small>' + esc(m.g) + '</small>' : ''}</span>`).join('');
      dh = `<div class="row"><b class="grow">${esc(dw.name)}</b><span>${dw.online} online</span></div>${voice || '<p class="note">Nobody is in a voice channel.</p>'}<div class="vc"><b>Online, not in voice</b><div>${rest || '<small>nobody</small>'}</div></div><p class="note">The widget shows up to 100 members who are online and have not hidden themselves. It updates about every minute.</p>`;
    }
    return `<h2>Set up, checked automatically</h2><div class="card"><div class="row"><label><input type="checkbox" data-a="rd-dirme" ${isDirMe() ? 'checked' : ''}> I am playing as the Director on this device</label></div><p class="note">${isDirMe() ? 'You are listed below and no character is chosen on this device.' : 'Tick this if you are running the game from this device. It clears any character chosen on this device and adds you to the list below.'}</p><table class="rdy"><thead><tr><th>Player</th><th>Board</th><th>Extension</th><th>Strip on Alchemy</th><th>Last seen</th></tr></thead><tbody>${rows || '<tr><td colspan="5">The party is not set yet.</td></tr>'}</tbody></table>
      <p class="note">${unmatched ? unmatched + (unmatched === 1 ? ' install has' : ' installs have') + ' not picked a character yet. ' : ''}Players show here once they open the board with their character chosen. Each install only reports its character, the extension version and whether the strip is on an Alchemy page. \u201cnow\u201d means seen in the last three minutes.</p></div>
      <h2>Your checklist</h2><div class="card">${CHECKS.map((c, i) => `<div class="row"><label><input type="checkbox" data-a="rd-chk" data-i="${i}" ${done.includes(i) ? 'checked' : ''}> ${esc(c)}</label></div>`).join('')}<div class="row"><button type="button" data-a="rd-reset">Clear the checklist</button></div></div>
      <h2>Discord</h2><div class="card">${dh}<div class="row"><button type="button" data-a="rd-refresh">Refresh</button></div></div>`;
  }
  async function takeReady() {
    if (tab !== 'ready' || !cfg.url || !M || document.hidden) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&token=' + encodeURIComponent(M.token) + '&ready=1&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (j && j.ok) { const before = JSON.stringify(READY); READY = j; if (JSON.stringify(j) !== before) { const ae = document.activeElement; if (!(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render(true); } }
    } catch {}
  }
  async function takeDiscord(force) {
    if (tab !== 'ready' || !dcfg.guildId || document.hidden) return;
    if (!force && Date.now() - dwT < 30000) return;
    dwT = Date.now();
    try {
      const r = await fetch('https://discord.com/api/guilds/' + encodeURIComponent(dcfg.guildId) + '/widget.json', { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j && j.id) {
        const ch = {}; (j.channels || []).forEach((c) => { ch[c.id] = c.name; });
        DW = { ok: true, name: String(j.name || ''), online: Number(j.presence_count) || (j.members || []).length, members: (j.members || []).slice(0, 100).map((m) => ({ n: String(m.username || '').slice(0, 40), s: String(m.status || ''), c: m.channel_id ? String(ch[m.channel_id] || '') : '', g: m.game && m.game.name ? String(m.game.name).slice(0, 40) : '' })) };
      } else if (j && Number(j.code) === 50004) DW = { ok: false, off: true };
      else DW = { ok: false, error: 'Discord did not answer (' + r.status + ').' };
    } catch { DW = { ok: false, error: 'Could not reach Discord from this page.' }; }
    const ae = document.activeElement; if (tab === 'ready' && !(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render(true);
  }
  setInterval(() => { takeReady(); takeDiscord(false); }, 10000);
  function rdAction(btn) {
    const a = btn.dataset.a;
    if (a === 'rd-chk') { const i = Number(btn.dataset.i), c = DIR.checks || []; DIR.checks = btn.checked ? c.concat(i) : c.filter((x) => x !== i); persist(); }
    else if (a === 'rd-reset') { DIR.checks = []; persist(); render(true); }
    else if (a === 'rd-refresh') { takeReady(); takeDiscord(true); }
    else if (a === 'rd-dirme') {
      const on = !!btn.checked;
      try { if (on) localStorage.setItem('tbMe', 'director'); else if (isDirMe()) localStorage.removeItem('tbMe'); } catch {}
      try { if (window.parent !== window) window.parent.postMessage({ type: 'tb-dirme', on }, location.origin); } catch {}
      dirHello(); setTimeout(takeReady, 1500); render(true);
    }
  }

  /* ---------- helpers ---------- */
  let toastT = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4200); }
  const nameOf = (slug) => { const c = chars.find((x) => x.slug === slug); return c ? (c.short || c.name) : slug; };

  function bumpHeat(d) {
    const h = S.heat; const before = h.n;
    h.n = clamp(before + d, 0, 30);
    if (h.n === before) return;
    if (d > 0) {
      const alert = M.alerts && M.alerts[String(h.n)];
      const el = $('#alert');
      if (alert) { el.textContent = 'Director only: ' + alert + ' (tap to dismiss)'; el.hidden = false; } else el.hidden = true;
      [6, 9, 12].forEach((th) => {
        if (before < th && h.n >= th && !h.earned.includes(th)) { h.earned.push(th); h.points = clamp(h.points + 1, 0, 9); toast('Heat ' + th + ': you earn a Heat Point.'); }
      });
    }
  }
  const outcomeOf = (c) => {
    if (!c) return null;
    if (c.kind === 'dash') return c.ok >= 2 ? 'clear' : c.bad >= 2 ? 'caught' : null;
    if (c.kind === 'extended') return c.got >= c.need ? 'clear' : c.fails >= c.limit ? 'caught' : null;
    if (c.kind === 'timed') return c.got >= c.need ? 'clear' : c.turn > c.turns ? 'caught' : null;
    return null;
  };
  function newChase(kind, name) {
    const base = { kind, name: name || (kind === 'run' ? 'The chase' : 'The escape'), outcome: null };
    if (kind === 'run') Object.assign(base, { turn: 1, total: 5, showTotal: false, fallen: [] });
    if (kind === 'speed') Object.assign(base, { need: 10, filled: 0, speed: 1, secret: false, hot: true, armor: 0, driver: '', countdown: 0, left: 0, phase: 'action', turn: 1 });
    if (kind === 'dash') Object.assign(base, { ok: 0, bad: 0 });
    if (kind === 'extended') Object.assign(base, { need: 3, got: 0, limit: 3, fails: 0 });
    if (kind === 'timed') Object.assign(base, { need: 3, got: 0, turns: 5, turn: 0 });
    DIR.specials = 0; DIR.spTurn = -1;
    return base;
  }
  const stepper = (a, v, lab) => `<div class="step"><button type="button" data-a="${a}" data-d="-1" aria-label="${esc(lab)} down">&minus;</button><output aria-label="${esc(lab)}">${esc(v)}</output><button type="button" data-a="${a}" data-d="1" aria-label="${esc(lab)} up">+</button></div>`;

  /* ---------- views ---------- */
  function viewScenes() {
    const sc = M.scenes, cur = sc.find((s) => s.n === DIR.scene) || sc[0];
    return `<h2>Now at</h2><div class="card"><div class="row"><b>${cur.n}. ${esc(cur.title)}</b></div>
      <div class="heat-line"><span class="lab">Heat in this scene</span><br>${esc(cur.heat)}</div>
      <div class="row"><button type="button" data-a="scene-" ${cur.n <= 1 ? 'disabled' : ''}>Previous</button>
      <button type="button" class="go" data-a="scene+" ${cur.n >= sc.length ? 'disabled' : ''}>Next scene</button>
      <button type="button" data-a="scene-done">${DIR.done.includes(cur.n) ? 'Mark not done' : 'Mark done'}</button></div></div>
      <h2>All scenes</h2><div class="scenes">${sc.map((s) => `<button type="button" class="scene ${s.n === DIR.scene ? 'cur' : ''} ${DIR.done.includes(s.n) ? 'done' : ''}" data-a="scene-go" data-n="${s.n}"><span class="n">${s.n}</span><span class="t">${esc(s.title)}</span>${DIR.done.includes(s.n) ? '<span class="tick">\u2713</span>' : ''}</button>`).join('')}</div>
      <p class="note">Scene progress is kept on this device only. The players never see it.</p>`;
  }
  const labelFor = (n) => LABELS[n] || ((M.scenes.find((x) => x.n === n) || {}).title) || '';
  function viewTable() {
    const sc = S.scene, on = !!(sc && sc.on), n = DIR.scene;
    const list = Array.isArray(S.notices) ? S.notices : [];
    return `<h2>Where we are</h2><div class="card">
      <div class="row"><label><input type="checkbox" data-a="sc-on" ${on ? 'checked' : ''}> Show this on the players\u2019 board</label></div>
      <div class="row"><input type="text" id="scText" class="grow" maxlength="60" value="${esc(sc && sc.text != null ? sc.text : labelFor(n))}" aria-label="What the players see">
        <button type="button" data-a="sc-save">Save wording</button><button type="button" data-a="sc-reset">Use scene ${n}\u2019s</button></div>
      <p class="note">Scene ${n} (${esc((M.scenes.find((x) => x.n === n) || {}).title || '')}) is where you are. The wording above is what players read, and it follows you when you move scenes. Keep it to a place, never a hint of what is coming.</p></div>
      <h2>Players\u2019 own sheets</h2><div class="card">
      <div class="row"><label><input type="checkbox" data-a="pe-on" ${S.playerEdit ? 'checked' : ''}> Let players tick their own Grit, Luck and Conditions on the board</label></div>
      <p class="note">When this is on, each player picks their character on the board and can change only that character\u2019s Grit, Luck and Conditions. You still see everything, and your own changes work as before. Heat, chases and notices stay yours. Switch it off at any time.</p></div>
      <h2>Notices to the table</h2><div class="card">
      <div class="row"><input type="text" id="ntText" class="grow" maxlength="${NOTICE_LEN}" placeholder="A short note for the players\u2026" aria-label="New notice"><button type="button" class="go" data-a="nt-send">Send</button></div>
      <div class="chips">${QUICK.map((q, i) => `<button type="button" class="chip" data-a="nt-quick" data-i="${i}">${esc(q.length > 34 ? q.slice(0, 32) + '\u2026' : q)}</button>`).join('')}</div>
      <p class="note">Notices show at the top of every player\u2019s board, and the bookshelf glows when a new one arrives. To write to one player or reply to their telegram, use the Messages tab.</p></div>
      <h2>On the board now</h2>${list.length ? list.map((x) => `<div class="card"><div class="row"><span class="grow">${esc(x.text)}</span><button type="button" class="warn" data-a="nt-del" data-id="${esc(x.id)}">Remove</button></div><div class="note">${esc(new Date(x.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</div></div>`).join('') + '<div class="row"><button type="button" class="warn" data-a="nt-clear">Clear all notices</button></div>' : '<p class="note">No notices.</p>'}`;
  }
  function viewHeat() {
    const h = S.heat;
    let g = '';
    for (let i = 1; i <= Math.max(12, h.n); i++) { const pt = i === 6 || i === 9 || i === 12; g += `<button type="button" class="pip ${i <= h.n ? 'on' : ''} ${pt ? 'pt' : ''}" data-a="heat-set" data-n="${i}" aria-label="Set Heat to ${i}">${pt ? '\u2605' : ''}</button>`; }
    return `<h2>Heat</h2><div class="card"><div class="row"><span class="big">${h.n}</span>${stepper('heat', h.n, 'Heat')}</div>
      <div class="pips">${g}</div>
      <p class="note">Tap a square to jump to that Heat. Stars are the rungs (6, 9, 12) where you earn a Heat Point. Earned so far: ${h.earned.length ? h.earned.join(', ') : 'none'}.</p></div>
      <h2>Your Heat Points</h2><div class="card"><div class="row">${stepper('points', h.points, 'Heat Points')}<span class="note">These are yours, the Director\u2019s. Players do not see how many you hold. Spend one with the minus button.</span></div></div>
      <h2>Start of the game</h2><div class="card"><div class="row"><button type="button" data-a="heat-party" ${S.party.length ? '' : 'disabled'}>Set Heat to the party size (${S.party.length || 0})</button>
      <button type="button" class="warn" data-a="heat-reset">Reset Heat to 4</button></div></div>`;
  }
  function viewChase() {
    const c = S.chase;
    const pick = `<div class="card"><div class="lab">Start a chase</div><div class="row"><input type="text" id="chName" class="grow" maxlength="40" placeholder="Name (e.g. The river chase)">
      <select id="chKind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button type="button" class="go" data-a="chase-start">Start</button></div></div>`;
    if (!c) return '<h2>Chase</h2>' + pick + '<p class="note">A chase appears on the players\u2019 board as soon as you start it, and disappears when you end it.</p>';
    let ctl = '';
    if (c.kind === 'run') {
      const sp = DIR.specials, spUsed = DIR.spTurn === c.turn;
      ctl = `<div class="row"><span class="lab">Turn</span>${stepper('c-turn', c.turn, 'Turn')}<span class="lab">Total</span>${stepper('c-total', c.total, 'Total turns')}</div>
        <div class="row"><label><input type="checkbox" data-a="c-show" ${c.showTotal ? 'checked' : ''}> Show the total to the players</label></div>
        <div class="lab">Fallen behind (tap to toggle)</div><div class="chips">${(S.party.length ? S.party : []).map((p) => `<button type="button" class="chip ${c.fallen.includes(p.name) ? 'on' : ''}" data-a="c-fall" data-n="${esc(p.name)}">${esc(p.name)}</button>`).join('') || '<span class="note">Add the party first.</span>'}</div>
        <div class="heat-line"><span class="lab">Special Actions (Director only)</span><br>Used ${sp} of 3. ${spUsed ? 'One already used this turn.' : 'None used this turn.'}
        <div class="row"><button type="button" data-a="c-special" ${sp >= 3 || spUsed ? 'disabled' : ''}>Log a Special Action</button><button type="button" data-a="c-special-undo" ${sp ? '' : 'disabled'}>Undo</button></div></div>`;
    } else if (c.kind === 'speed') {
      const done = c.filled >= c.need;
      ctl = `<div class="heat-line"><span class="lab">${c.phase === 'action' ? 'Action Turn' : 'Reaction Turn'} ${c.turn}</span><br>${c.phase === 'action' ? 'The party rolls to push the ride (Basic to start). Then tap the result below, and end the turn: Need fills by Speed.' : 'Cairo (or the pursuit) hits back: Reaction, Dangerous, Critical. Each failure costs 1 Speed. Then end the Reaction Turn.'}</div>
        <div class="row"><span class="lab">Speed</span>${stepper('s-speed', c.speed, 'Speed')}<span class="note">${c.speed >= 6 ? 'Top Speed: the driver takes -1.' : c.speed === 5 ? 'Speed 5: the driver\u2019s Action Rolls are Gambles.' : 'Speed runs 0 to 6.'}</span></div>
        <div class="lab">Action roll result</div>
        <div class="row"><button type="button" data-a="s-roll" data-r="fail">Failure: Speed -1</button><button type="button" data-a="s-roll" data-r="0">Basic: no change</button><button type="button" data-a="s-roll" data-r="1">Critical +1</button><button type="button" data-a="s-roll" data-r="2">Extreme +2</button><button type="button" data-a="s-roll" data-r="3">Impossible +3</button></div>
        <p class="note">A failure at Speed 0 wipes one filled Need box instead.</p>
        <div class="row">${c.phase === 'action' ? `<button type="button" class="go" data-a="s-endaction">End Action Turn: fill Need by ${c.speed}</button>` : `<button type="button" data-a="s-reactfail">Reaction failure: Speed -1</button><button type="button" class="go" data-a="s-endreact">End Reaction Turn</button>`}</div>
        <div class="row"><span class="lab">Need</span>${stepper('s-need', c.need, 'Need boxes')}<span class="lab">Filled</span>${stepper('s-filled', c.filled, 'Need filled')}</div>
        <div class="row"><span class="lab">Countdown (0 = none)</span>${stepper('s-cd', c.countdown, 'Countdown turns')}<span class="lab">Left</span>${stepper('s-cdleft', c.left, 'Turns left')}</div>
        <div class="lab">Driver (tap a name; tap again to clear)</div>
        <div class="chips">${S.party.length ? S.party.map((p) => `<button type="button" class="chip ${c.driver === p.name ? 'on' : ''}" data-a="s-driver" data-n="${esc(p.name)}">${esc(p.name)}</button>`).join('') : '<span class="note">Add the party first.</span>'}</div>
        <div class="row"><span class="lab">Vehicle Armor (0 = hide)</span>${stepper('s-armor', c.armor, 'Armor')}</div>
        <div class="row"><label><input type="checkbox" data-a="s-secret" ${c.secret ? 'checked' : ''}> Keep the Need total secret</label><label><input type="checkbox" data-a="s-hot" ${c.hot ? 'checked' : ''}> Mark the 3rd and 6th Need boxes as Hot Boxes</label></div>
        ${done ? '<p class="note">Need is full: they have made it. The Countdown left decides what they see next.</p>' : ''}`;
    } else if (c.kind === 'dash') {
      ctl = `<div class="row"><span class="lab">Clean rolls in a row</span>${stepper('c-ok', c.ok, 'Clean rolls')}</div><div class="row"><span class="lab">Slips in a row</span>${stepper('c-bad', c.bad, 'Slips')}</div>
        <p class="note">Consecutive Successes: two clean rolls in a row gets them clear; two slips in a row and they are caught. A roll of the other kind resets the run, so use the minus buttons.</p>`;
    } else if (c.kind === 'extended') {
      ctl = `<div class="row"><span class="lab">Successes needed</span>${stepper('c-need', c.need, 'Successes needed')}<span class="lab">Got</span>${stepper('c-got', c.got, 'Successes got')}</div>
        <div class="row"><span class="lab">Failure threshold</span>${stepper('c-limit', c.limit, 'Failure threshold')}<span class="lab">Failures</span>${stepper('c-fails', c.fails, 'Failures')}</div>`;
    } else {
      ctl = `<div class="row"><span class="lab">Successes needed</span>${stepper('c-need', c.need, 'Successes needed')}<span class="lab">Got</span>${stepper('c-got', c.got, 'Successes got')}</div>
        <div class="row"><span class="lab">Turns allowed</span>${stepper('c-turns', c.turns, 'Turns allowed')}<span class="lab">Turn</span>${stepper('c-tturn', c.turn, 'Turn')}</div>`;
    }
    const out = c.outcome ? `<div class="out ${c.outcome}">${c.outcome === 'clear' ? 'Clear' : 'Caught'}</div>` : '';
    return `<h2>${esc(KINDS[c.kind])}: ${esc(c.name)}</h2><div class="card">${ctl}${out}
      <div class="row"><button type="button" data-a="c-out" data-o="clear">They get clear</button><button type="button" data-a="c-out" data-o="caught">They are caught</button><button type="button" data-a="c-out" data-o="">Clear the result</button></div>
      <div class="row"><button type="button" class="warn" data-a="chase-end">End the chase (hide it)</button></div></div>`;
  }
  function viewParty() {
    const inP = (slug) => S.party.some((p) => p.slug === slug);
    let h = `<h2>Who is at the table</h2><div class="chips">${chars.map((c) => `<button type="button" class="chip ${inP(c.slug) ? 'on' : ''}" data-a="p-toggle" data-s="${esc(c.slug)}">${esc(c.short || c.name)}</button>`).join('')}</div>`;
    h += '<p class="note">Tap a name to add or remove them. Only these appear on the players\u2019 board.</p>';
    h += `<div class="card"><div class="row"><b>Heat effect: Unrelenting</b><span class="note">You hold ${S.heat.points} Heat Point${S.heat.points === 1 ? '' : 's'}</span></div><p class="note">Spend 1 Heat Point to add a Lethal Bullet to every Adventurer\u2019s Death Roulette. Players cannot take one back; only you can lower a count here.</p><button type="button" data-a="p-unrel" ${S.heat.points < 1 ? 'disabled' : ''}>Spend 1 Heat Point: add a Lethal Bullet to everyone</button></div>`;
    h += S.party.map((p, i) => {
      let g = ''; for (let n = 1; n <= 12; n++) g += `<button type="button" class="pip ${n <= p.grit ? 'on' : ''} ${n === 8 ? 'bad' : ''} ${n === 12 ? 'hotbox' : ''}" data-a="p-grit" data-i="${i}" data-n="${n}" aria-label="Grit box ${n}"></button>`;
      return `<div class="card"><div class="row"><b>${esc(p.name)}</b><span class="note">Grit marked: ${p.grit} of 12</span></div><div class="pips">${g}</div>
        <div class="row"><span class="lab">Luck</span>${stepper('p-luck:' + i, p.luck, 'Luck')}</div>
        <div class="row"><span class="lab">Lethal Bullets (Death Roulette)</span>${stepper('p-bul:' + i, clamp(Number(p.bul) || 1, 1, 6), 'Lethal Bullets')}</div>
        ${p.dr ? `<p class="note">Last Death Roulette: chamber ${p.dr.r}, ${p.dr.f ? (p.dr.s ? 'loaded, saved by a friend\u2019s Spotlight.' : 'loaded. Left for Dead unless a friend spends a Spotlight.') : 'empty. Survived.'}</p>` : ''}
        <div class="lab">Conditions</div><div class="chips">${CONDITIONS.map((x) => `<button type="button" class="chip ${p.cond.includes(x) ? 'on' : ''}" data-a="p-cond" data-i="${i}" data-c="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>`;
    }).join('');
    return h;
  }

  function render(keep) {
    $('#hN').textContent = S.heat.n;
    const v = $('#view');
    if (tab === 'sounds') { v.hidden = true; $('#soundsHost').hidden = false; return; }
    $('#soundsHost').hidden = true; v.hidden = false;
    const y = keep ? window.scrollY : 0;
    v.innerHTML = tab === 'scenes' ? viewScenes() : tab === 'table' ? viewTable() : tab === 'messages' ? viewMessages() : tab === 'ready' ? viewReady() : tab === 'heat' ? viewHeat() : tab === 'chase' ? viewChase() : viewParty();
    if (keep) window.scrollTo(0, y);
  }

  /* ---------- actions ---------- */
  // while sharing is on, moving scenes carries the players' wording along to the new scene's
  function followScene() { if (S.scene && S.scene.on) S.scene = { on: true, text: labelFor(DIR.scene) }; }
  // Need and Speed helpers: a full Need means they have made it; every Turn counts off any Countdown
  function speedOut(c) { if (c.filled >= c.need) c.outcome = 'clear'; else if (c.outcome === 'clear') c.outcome = null; }
  function tick(c) { if (c.countdown > 0 && c.left > 0) c.left -= 1; }
  function onAction(btn) {
    const a = btn.dataset.a, d = Number(btn.dataset.d || 0), c = S.chase;
    switch (a) {
      case 'heat-': bumpHeat(-1); break;
      case 'heat+': bumpHeat(1); break;
      case 'heat': bumpHeat(d); break;
      case 'heat-set': bumpHeat(Number(btn.dataset.n) - S.heat.n); break;
      case 'heat-party': S.heat.n = clamp(S.party.length, 0, 30); break;
      case 'heat-reset': if (!confirm('Reset Heat to 4, bank to 0 and forget the earned Heat Points?')) return; S.heat = { n: 4, points: 0, earned: [] }; $('#alert').hidden = true; break;
      case 'points': S.heat.points = clamp(S.heat.points + d, 0, 9); break;
      case 'scene-': DIR.scene = Math.max(1, DIR.scene - 1); followScene(); break;
      case 'scene+': if (!DIR.done.includes(DIR.scene)) DIR.done.push(DIR.scene); DIR.scene = Math.min(M.scenes.length, DIR.scene + 1); followScene(); break;
      case 'scene-go': DIR.scene = Number(btn.dataset.n); followScene(); break;
      case 'sc-on': S.scene = { on: btn.checked, text: (S.scene && S.scene.text != null) ? S.scene.text : labelFor(DIR.scene) }; break;
      case 'ms-on': S.msgOn = btn.checked; toast(btn.checked ? 'Players can now write to you on the board.' : 'Messages from players are off.'); break;
      case 'pe-on': S.playerEdit = btn.checked; toast(btn.checked ? 'Players can now tick their own Grit, Luck and Conditions.' : 'Player edits are off.'); break;
      case 'sc-save': { const v = ($('#scText').value || '').trim().slice(0, 60); S.scene = { on: !!(S.scene && S.scene.on), text: v || labelFor(DIR.scene), custom: true }; toast('Wording saved.'); break; }
      case 'sc-reset': S.scene = { on: !!(S.scene && S.scene.on), text: labelFor(DIR.scene) }; break;
      case 'nt-send': case 'nt-quick': {
        const raw = a === 'nt-send' ? ($('#ntText').value || '') : QUICK[Number(btn.dataset.i)];
        const text = raw.trim().slice(0, NOTICE_LEN); if (!text) return;
        const list = Array.isArray(S.notices) ? S.notices : [];
        S.notices = [{ id: Date.now().toString(36), t: new Date().toISOString(), text }].concat(list).slice(0, MAX_NOTICES);
        toast('Notice sent to the board.'); break;
      }
      case 'nt-del': S.notices = (S.notices || []).filter((x) => x.id !== btn.dataset.id); break;
      case 'nt-clear': if (!confirm('Remove every notice from the board?')) return; S.notices = []; break;
      case 'scene-done': DIR.done = DIR.done.includes(DIR.scene) ? DIR.done.filter((x) => x !== DIR.scene) : DIR.done.concat(DIR.scene); break;
      case 'chase-start': { const k = $('#chKind').value; S.chase = newChase(k, $('#chName').value.trim()); break; }
      case 'chase-end': if (!confirm('End the chase and hide it from the players?')) return; S.chase = null; break;
      case 'c-out': c.outcome = btn.dataset.o || null; break;
      case 'c-turn': c.turn = clamp(c.turn + d, 1, 20); break;
      case 'c-total': c.total = clamp(c.total + d, 1, 20); break;
      case 'c-fall': c.fallen = c.fallen.includes(btn.dataset.n) ? c.fallen.filter((x) => x !== btn.dataset.n) : c.fallen.concat(btn.dataset.n); break;
      case 'c-special': DIR.specials = Math.min(3, DIR.specials + 1); DIR.spTurn = c.turn; break;
      case 'c-special-undo': DIR.specials = Math.max(0, DIR.specials - 1); DIR.spTurn = -1; break;
      case 's-need': c.need = clamp(c.need + d, 4, 16); c.filled = Math.min(c.filled, c.need); speedOut(c); break;
      case 's-filled': c.filled = clamp(c.filled + d, 0, c.need); speedOut(c); break;
      case 's-speed': c.speed = clamp(c.speed + d, 0, 6); break;
      case 's-roll': {
        const r = btn.dataset.r;
        if (r === 'fail') { if (c.speed > 0) c.speed -= 1; else if (c.filled > 0) c.filled -= 1; }
        else c.speed = clamp(c.speed + Number(r), 0, 6);
        speedOut(c); break;
      }
      case 's-endaction': c.filled = Math.min(c.need, c.filled + c.speed); c.phase = 'reaction'; tick(c); speedOut(c); toast('Need fills by ' + c.speed + '.'); break;
      case 's-endreact': c.phase = 'action'; c.turn += 1; tick(c); break;
      case 's-reactfail': c.speed = Math.max(0, c.speed - 1); break;
      case 's-cd': c.countdown = clamp(c.countdown + d, 0, 20); c.left = d > 0 ? c.countdown : Math.min(c.left, c.countdown); break;
      case 's-cdleft': c.left = clamp(c.left + d, 0, c.countdown || 0); break;
      case 's-driver': c.driver = c.driver === btn.dataset.n ? '' : btn.dataset.n; break;
      case 's-armor': c.armor = clamp(c.armor + d, 0, 9); break;
      case 's-secret': c.secret = btn.checked; break;
      case 's-hot': c.hot = btn.checked; break;
      case 'c-ok': c.ok = clamp(c.ok + d, 0, 2); c.outcome = outcomeOf(c); break;
      case 'c-bad': c.bad = clamp(c.bad + d, 0, 2); c.outcome = outcomeOf(c); break;
      case 'c-need': c.need = clamp(c.need + d, 1, 12); c.outcome = outcomeOf(c); break;
      case 'c-got': c.got = clamp(c.got + d, 0, 12); c.outcome = outcomeOf(c); break;
      case 'c-limit': c.limit = clamp(c.limit + d, 1, 12); c.outcome = outcomeOf(c); break;
      case 'c-fails': c.fails = clamp(c.fails + d, 0, 12); c.outcome = outcomeOf(c); break;
      case 'c-turns': c.turns = clamp(c.turns + d, 1, 20); c.outcome = outcomeOf(c); break;
      case 'c-tturn': c.turn = clamp(c.turn + d, 0, 21); c.outcome = outcomeOf(c); break;
      case 'p-toggle': {
        const s = btn.dataset.s, at = S.party.findIndex((p) => p.slug === s);
        if (at >= 0) S.party.splice(at, 1); else S.party.push({ slug: s, name: nameOf(s), grit: 0, luck: 1, bul: 1, cond: [], mr: 0 });
        break;
      }
      case 'p-grit': { const p = S.party[Number(btn.dataset.i)], n = Number(btn.dataset.n); p.grit = p.grit === n ? n - 1 : n;
        if (p.grit === 8 && n === 8) toast(p.name + ' marks the Bad Box: a Condition.'); if (p.grit === 12) toast(p.name + ' marks the Hot Box: 2 Luck.'); break; }
      case 'p-unrel': if (S.heat.points < 1) { toast('You have no Heat Points to spend.'); return; } S.heat.points = clamp(S.heat.points - 1, 0, 9); S.party.forEach((p) => { p.bul = clamp((Number(p.bul) || 1) + 1, 1, 6); }); toast('Unrelenting: you spend a Heat Point and everyone adds a Lethal Bullet.'); break;
      case 'p-cond': { const p = S.party[Number(btn.dataset.i)], x = btn.dataset.c; p.cond = p.cond.includes(x) ? p.cond.filter((y) => y !== x) : p.cond.concat(x); break; }
      default:
        if (a && a.startsWith('p-luck:')) { const p = S.party[Number(a.split(':')[1])]; p.luck = clamp(p.luck + d, 0, 9); }
        else if (a && a.startsWith('p-bul:')) { const p = S.party[Number(a.split(':')[1])]; p.bul = clamp((Number(p.bul) || 1) + d, 1, 6); }
        else return;
    }
    changed();
  }

  /* ---------- sounds ---------- */
  const players = new Map();   // key -> {audio, item, btn}
  let master = 0.8, ducked = false;
  async function srcFor(item) {
    if (!item.enc) return item.src;
    const r = await fetch(item.src); if (!r.ok) throw new Error('missing');
    const buf = new Uint8Array(await r.arrayBuffer());
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, KEY, buf.slice(12));
    return URL.createObjectURL(new Blob([pt], { type: 'audio/mpeg' }));
  }
  function applyVolumes() {
    players.forEach((p) => { try { p.audio.volume = Math.min(1, master * (p.item.kind === 'bed' && ducked ? 0.3 : 1)); } catch {} });
  }
  function refreshDuck() {
    ducked = [...players.values()].some((p) => p.item.kind === 'voice' && !p.audio.paused && !p.audio.ended);
    applyVolumes();
  }
  async function toggleSound(key, item, btn) {
    let p = players.get(key);
    if (p && !p.audio.paused) { p.audio.pause(); btn.textContent = '\u25b6'; btn.closest('.sound').classList.remove('playing'); refreshDuck(); return; }
    try {
      if (!p) {
        btn.textContent = '\u2026';
        const audio = new Audio(await srcFor(item));
        audio.loop = !!item.loop;
        audio.addEventListener('ended', () => { btn.textContent = '\u25b6'; btn.closest('.sound').classList.remove('playing'); refreshDuck(); });
        p = { audio, item, btn }; players.set(key, p);
      }
      applyVolumes();
      await p.audio.play();
      btn.textContent = '\u275a\u275a'; btn.closest('.sound').classList.add('playing'); refreshDuck();
    } catch (e) { btn.textContent = '\u25b6'; toast('That sound would not play: ' + ((e && e.message) || 'unknown error')); }
  }
  function buildSounds() {
    const host = $('#soundsHost');
    const groups = {};
    M.sounds.forEach((s, i) => { (groups[s.group] = groups[s.group] || []).push([i, s]); });
    host.innerHTML = '<div style="padding:12px;max-width:760px;margin:0 auto 80px"><h2>Volume</h2><div class="card"><input type="range" id="mvol" min="0" max="100" value="80" aria-label="Master volume"><div class="row"><button type="button" id="stopAll">Stop everything</button></div><p class="note">Plays on this device. To let the table hear it on a voice call, share this tab\u2019s audio. On some phones the volume slider is ignored.</p></div>'
      + Object.entries(groups).map(([g, list]) => `<h2>${esc(g)}</h2>${list.map(([i, s]) => `<div class="sound"><button type="button" data-snd="${i}" aria-label="Play ${esc(s.title)}">\u25b6</button><span class="t">${esc(s.title)}</span>${s.kind === 'bed' ? `<label><input type="checkbox" data-loop="${i}" checked> loop</label>` : ''}</div>`).join('')}`).join('')
      + '<h2>From this device</h2><div class="card"><input type="file" id="localSnd" accept="audio/*" multiple><div id="localList"></div></div></div>';
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-snd]');
      if (b) { const i = Number(b.dataset.snd); toggleSound('m' + i, M.sounds[i], b); return; }
      if (e.target.id === 'stopAll') { players.forEach((p) => { p.audio.pause(); p.btn.textContent = '\u25b6'; p.btn.closest('.sound').classList.remove('playing'); }); refreshDuck(); }
    });
    host.addEventListener('change', (e) => {
      if (e.target.id === 'mvol') { master = Number(e.target.value) / 100; applyVolumes(); }
      else if (e.target.dataset.loop != null) { const p = players.get('m' + e.target.dataset.loop); M.sounds[Number(e.target.dataset.loop)].loop = e.target.checked; if (p) p.audio.loop = e.target.checked; }
      else if (e.target.id === 'localSnd') {
        [...e.target.files].forEach((f, n) => {
          const key = 'f' + Date.now() + n, item = { title: f.name, kind: 'voice', loop: false, src: URL.createObjectURL(f) };
          const row = document.createElement('div'); row.className = 'sound';
          row.innerHTML = `<button type="button" aria-label="Play">\u25b6</button><span class="t">${esc(f.name)}</span><label><input type="checkbox"> loop</label>`;
          $('#localList').appendChild(row);
          const btn = row.querySelector('button'), lp = row.querySelector('input');
          btn.addEventListener('click', () => toggleSound(key, item, btn));
          lp.addEventListener('change', () => { item.loop = lp.checked; const p = players.get(key); if (p) p.audio.loop = lp.checked; });
        });
        e.target.value = '';
      }
    });
    host.addEventListener('input', (e) => { if (e.target.id === 'mvol') { master = Number(e.target.value) / 100; applyVolumes(); } });
  }

  /* ---------- start ---------- */
  async function enter(o) {
    KEY = o.key; M = o.manifest;
    try { chars = (await (await fetch('data/characters.json')).json()).characters || []; } catch { chars = []; }
    try { const cj = await (await fetch('data/config.json', { cache: 'no-cache' })).json(); cfg = cj.table || {}; dcfg = cj.discord || {}; } catch { cfg = {}; }
    cfg.url = String(cfg.url || '').trim();
    S.party.forEach((p) => { if (!p.name) p.name = nameOf(p.slug); });
    $('#lock').hidden = true; $('#app').hidden = false;
    buildSounds(); render();
    if (cfg.url) { say('Connecting to the board\u2026', ''); await pull(); render(); } else say('Local only: the board is not connected yet (see the set-up notes).', '');
  }
  $('#app').addEventListener('click', (e) => {
    const t = e.target.closest('[role=tab]');
    if (t) { tab = t.dataset.tab; document.querySelectorAll('[role=tab]').forEach((x) => x.setAttribute('aria-selected', String(x === t))); render(); if (tab === 'ready') { takeReady(); takeDiscord(true); } return; }
    if (e.target.closest('#alert')) { $('#alert').hidden = true; return; }
    if (e.target.closest('#lockBtn')) { store.del(SS, sessionStorage); players.forEach((p) => p.audio.pause()); if (EMBED && window.parent !== window) { window.parent.postMessage('director-lock', location.origin); return; } location.reload(); return; }
    const b = e.target.closest('[data-a]'); if (b && b.type !== 'checkbox' && b.tagName !== 'SELECT') { if (/^ms-/.test(b.dataset.a)) msAction(b); else if (/^rd-/.test(b.dataset.a)) rdAction(b); else onAction(b); }
  });
  $('#app').addEventListener('change', (e) => {
    const a = e.target.dataset && e.target.dataset.a;
    if (a === 'c-show') { S.chase.showTotal = e.target.checked; changed(); }
    else if (a === 'ms-to') { DIR.mto = e.target.value; persist(); }
    else if (a === 'rd-chk' || a === 'rd-dirme') rdAction(e.target);
    else if (a === 'sc-on' || a === 's-secret' || a === 's-hot' || a === 'pe-on' || a === 'ms-on') onAction(e.target);
  });
  $('#lockForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const msg = $('#lockMsg'); msg.textContent = 'Checking\u2026';
    try { const o = await unlock($('#code').value); $('#code').value = ''; await enter(o); }
    catch { msg.textContent = 'That is not the Director code.'; }
  });
  (async () => {
    const raw = store.get(SS, null, sessionStorage);
    if (!raw) return;
    try { await enter(await openManifest(b64(raw))); } catch { store.del(SS, sessionStorage); }
  })();
  window.addEventListener('online', () => { if (dirty || cfg.url) push(); });
})();
