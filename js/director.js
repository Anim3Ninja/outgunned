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
  const RR = (k) => (window.ruleRef ? window.ruleRef(k) : '');      // where a rule is in the books (js/rules.js)
  const KINDS = { run: 'A Run (on foot)', speed: 'A ride chase (Need and Speed)', dash: 'A short dash', extended: 'Slip away', timed: 'Escape against the clock', cumul: 'Keep rolling until you slip', best: 'Best of 3 or 5', foot: 'A chase on foot (no ride)', pool: 'A sneak away (pooled roll)', battle: 'An air battle' };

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
  /* Wide mode: on a big window the tabs are laid out side by side in columns, so everything is in view at once.
     'dirWide' keeps the Director's choice ('narrow' = one tab at a time); ?wide=0 forces narrow for that visit. */
  const WQ = (location.search.match(/[?&]wide=(\d)/) || [])[1];
  let WPREF = WQ === '0' ? 'narrow' : (store.get('dirWide', null) === 'narrow' ? 'narrow' : 'auto');
  const wideCols = () => (WPREF === 'narrow' ? 0 : window.innerWidth >= 1000 ? 3 : 0);
  let wtab = store.get('dirWTab', 'run');   // which wide page is open: run | players | story
  if (!['run', 'players', 'story'].includes(wtab)) wtab = 'run';
  const wideOK = () => window.innerWidth >= 1000;
  const shows = (t) => (wideCols() ? WGROUPS[wtab].some((g) => g[1].some((k) => k.split(':')[0] === t)) : tab === t);   // is this tab's content on screen right now?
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
        if ((s.rev || 0) > 0) { S = { heat: s.heat || S.heat, party: s.party || [], chase: s.chase || null, chase2: s.chase2 || null, scene: s.scene || null, notices: Array.isArray(s.notices) ? s.notices : [], playerEdit: !!s.playerEdit, msgOn: !!s.msgOn, key: String(s.key || ''), kv: Number(s.kv) || 0, ph: s.ph === 'pnr' || s.ph === 'mot' ? s.ph : '', jr: Array.isArray(s.jr) ? s.jr : [], vehicles: Array.isArray(s.vehicles) ? s.vehicles : [], npcs: Array.isArray(s.npcs) ? s.npcs : [], rv: s.rv && typeof s.rv === 'object' ? s.rv : null, rev: s.rev }; persist(); say('Connected. Board loaded.', 'good'); }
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
        m.grit = sm.grit; m.luck = sm.luck; const newRoll = sm.dr && (!m.dr || m.dr.t !== sm.dr.t); m.bul = sm.bul; m.dr = sm.dr; m.cond = Array.isArray(sm.cond) ? sm.cond : []; m.mr = sm.mr; if (sm.spot != null) m.spot = sm.spot; m.rn = sm.rn; m.rt = sm.rt; if (sm.st) m.st = sm.st; else delete m.st; hit = true;
        if (newRoll) toast(m.name + ' spun the Death Roulette: chamber ' + sm.dr.r + (sm.dr.f ? (sm.dr.s ? ' was loaded, but a friend\u2019s Spotlight saved them.' : ' was loaded. Left for Dead unless a friend spends a Spotlight.') : ' was empty. Survived.'));
        if (before < 8 && m.grit >= 8) toast(m.name + ' marked the Bad Box: a Condition.');
        else if (before < 12 && m.grit >= 12) toast(m.name + ' marked the Hot Box: 2 Luck.');
      });
      if ((Number(j.state.kv) || 0) > (Number(S.kv) || 0)) { S.key = String(j.state.key || ''); S.kv = Number(j.state.kv) || 0; hit = true; const kh = S.party.find((x) => x.slug === S.key); toast(S.key ? (kh ? kh.name : S.key) + ' now holds the Key.' : 'The Key has been put down.'); }
      if (hit) { S.rev = j.state.rev; persist(); const ae = document.activeElement; if (!(ae && ae.tagName === 'INPUT' && ae.type === 'text')) render(true); }
    } catch {}
  }
  setInterval(takePlayerEdits, 5000);

  // the players' extra sheets (Experiences, Advancement...), read from the board's server for the overview card
  let SHEETS = {}, sheetsNote = '';
  async function takeSheets() {
    if (!cfg.url || !M || document.hidden) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&sheets=1&token=' + encodeURIComponent(M.token) + '&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (!j || !j.ok || !j.sheets) { sheetsNote = 'The board\u2019s server has not been updated to keep character sheets yet.'; return; }
      sheetsNote = '';
      if (JSON.stringify(j.sheets) !== JSON.stringify(SHEETS)) { SHEETS = j.sheets; const ae = document.activeElement; if ((shows('table') || shows('chase')) && !(ae && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName))) render(true); }
    } catch {}
  }
  setInterval(takeSheets, 12000); setTimeout(takeSheets, 2500);
  /* Crew positions: who sits where in each ride. A player picks their seat on their own tab; here you see everyone and can move anyone. */
  const dirRide = (slug) => { const vv = (S.vehicles || []).find((x) => x && x.id === slug); if (vv) return { n: vv.r || '', t: vv.t || '' }; const sh = SHEETS[slug], r = sh && sh.rd, m = S.party.find((x) => x.slug === slug) || {}; return r && (r.n || r.t) ? { n: r.n, t: r.t } : (m.rn || m.rt ? { n: m.rn || '', t: m.rt || '' } : null); };
  const hasRide = (p) => { const r = dirRide(p.slug); return !!(r && (r.n || r.t)); };
  function seatDrivers() {
    const d = S.party.filter((p) => { if (!p.st) return false; const r = dirRide(p.st.o) || {}; return window.rideSeats(r.n, r.t)[0] === p.st.s; });
    const dn = (S.npcs || []).filter((n) => n && n.st && (() => { const r = dirRide(n.st.o) || {}; return window.rideSeats(r.n, r.t)[0] === n.st.s; })());
    const all = d.map((p) => esc(p.name) + ' (' + esc((dirRide(p.st.o) || {}).n || 'a ride') + ')').concat(dn.map((n) => esc(n.name) + ' (NPC, ' + esc((dirRide(n.st.o) || {}).n || 'a ride') + ')'));
    return all.length ? `<p class="note">In a steering seat: ${all.join(', ')}.</p>` : '';
  }
  const VEH_MAX = 8;
  const seatPick = { v: '', s: '' };
  let STATS = {};
  const dirPool = (slug, a, k) => { const st = STATS[slug]; return st ? Math.max(2, Math.min(9, (st.a[a] || 0) + (st.s[k] || 0))) : null; };
  const vehs = () => window.vehList(S.party, S.vehicles, dirRide);
  const NPC_MAX = 12;
  const npcTxt = (nm) => { const t = String(nm || 'N').trim(), d = t.match(/\d+$/); return (t.charAt(0) || 'N').toUpperCase() + (d ? d[0] : ''); };
  const npcsIn = (id, lb) => (S.npcs || []).filter((n) => n && n.st && n.st.o === id && n.st.s === lb);
  const dirWho = (id, lb) => S.party.filter((x) => x.st && x.st.o === id && x.st.s === lb).map((x) => { const c = chars.find((y) => y.slug === x.slug) || {}; return { name: x.name || x.slug, first: String(x.name || x.slug).split(' ')[0], img: c.portrait || '', slug: x.slug }; })
    .concat(npcsIn(id, lb).map((n) => ({ name: n.name, first: n.name, img: '', slug: '', txt: npcTxt(n.name) })));
  /* NPCs: people the Director puts in a seat who are not at the table. S.npcs = [{id, name, st: {o: ride, s: seat}}]. The name bar sits under the ride's picture. */
  const npcRows = (list) => {
    const rows = (S.npcs || []).filter((n) => n && (list === null ? !(n.st && vehsOk(n.st.o)) : n.st && n.st.o === list)).map((n) => `<div class="row npcrow"><span class="vp-tok npc on" aria-hidden="true"><span>${esc(npcTxt(n.name))}</span></span><input class="grow" type="text" maxlength="24" value="${esc(n.name)}" data-n="npc-name" data-id="${esc(n.id)}" aria-label="Name of this NPC"><span class="note">${n.st && vehsOk(n.st.o) ? esc(n.st.s) : 'not in a seat'}</span>${n.st && vehsOk(n.st.o) ? `<button type="button" data-a="npc-out" data-id="${esc(n.id)}">Out of seat</button>` : ''}<button type="button" data-a="npc-del" data-id="${esc(n.id)}" aria-label="Remove ${esc(n.name)}">Remove</button></div>`).join('');
    return rows;
  };
  const vehsOk = (id) => vehs().some((x) => x.id === id);
  function vehPicker() {
    const rc = clamp(DIR.rc, 0, window.RIDES.length - 1), cat = window.RIDES[rc], n = (S.vehicles || []).length;
    return `<div class="lab">Add a vehicle (for a party that needs more than one)</div><div class="row"><select data-a="s-rcat" aria-label="Kind of ride">${window.RIDES.map((x, i) => `<option value="${i}" ${i === rc ? 'selected' : ''}>${esc(x[0])}</option>`).join('')}</select>
      <select id="vehPick" aria-label="Make and model">${cat[1].map((x, i) => `<option value="${i}">${esc(x[0])}</option>`).join('')}</select><button type="button" class="go" data-a="veh-add" ${n >= VEH_MAX ? 'disabled' : ''}>Add</button></div>`;
  }
  function seatsCard() {
    if (!S.party.length) return '';
    const list = vehs();
    const rows = S.party.map((p, i) => {
      const cur = p.st && list.some((x) => x.id === p.st.o) ? p.st.o + '|' + p.st.s : '';
      let known = false;
      const groups = list.map((o) => {
        const seats = window.rideSeats(o.n, o.t);
        return `<optgroup label="${esc(o.label)}">${seats.map((lb) => { const v = o.id + '|' + lb; if (v === cur) known = true; return `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(lb)}</option>`; }).join('')}</optgroup>`;
      }).join('');
      const odd = cur && !known ? `<option value="${esc(cur)}" selected>${esc(p.st.s)}</option>` : '';
      return `<div class="row"><span class="lab">${esc(p.name)}</span><select class="grow" data-a="seat-set" data-i="${i}" aria-label="Seat for ${esc(p.name)}"><option value="">Not in a ride</option>${odd}${groups}</select></div>`;
    }).join('');
    const pics = list.map((v) => {
      const full = S.party.filter((x) => x.st && x.st.o === v.id).length;
      return `<div class="vrow"><div class="row"><b class="grow">${esc(v.label)}</b><span class="note">${full} aboard</span>${v.own ? '' : `<button type="button" data-a="veh-del" data-id="${esc(v.id)}" aria-label="Remove ${esc(v.label)}">Remove</button>`}</div>${window.vehPic({ vid: v.id, name: v.n, types: v.t, who: (lb) => dirWho(v.id, lb), info: 'seat-info', sel: seatPick.v === v.id ? seatPick.s : '', panel: (lb, i, who) => window.seatPanel({ vid: v.id, label: lb, i, types: v.t, who, pool: (a, k) => (who[0] && who[0].slug ? dirPool(who[0].slug, a, k) : null), close: 'seat-info' }) })}${npcRows(v.id)}</div>`;
    }).join('');
    const tray = window.vehTray(S.party.map((p) => ({ id: p.slug, name: p.name || p.slug, img: (chars.find((y) => y.slug === p.slug) || {}).portrait || '', on: !!p.st })).concat((S.npcs || []).length >= NPC_MAX ? [] : [{ id: 'npc:new', name: 'NPC', txt: 'NPC', cls: 'npc new' }]).concat((S.npcs || []).filter((n) => n && !(n.st && vehsOk(n.st.o))).map((n) => ({ id: 'npc:' + n.id, name: n.name, txt: npcTxt(n.name), cls: 'npc' }))));
    const spare = npcRows(null);
    return `<h2>Who is in which ride</h2><div class="card">${list.length ? tray : ''}${list.length && spare ? `<div class="lab">NPCs not in a seat</div>${spare}` : ''}${list.length ? pics : '<p class="note">Nobody has named a ride yet. Players name theirs in the Ride section of their tab, and it shows up here.</p>'}${vehPicker()}${list.length ? rows : ''}
      <p class="note">Players pick their own seat on their tab by tapping the picture. Use the lists above to move anyone yourself. Each player\u2019s own ride appears here by itself; add more vehicles when the party outgrows its rides (four Heroes on bicycles need two tandems, say). Seat 1 of each ride steers; gunner seats come with the ride\u2019s guns.</p></div>`;
  }
  const EXPN = { a: 'Achievement', s: 'Scar', b: 'Bond', r: 'Reputation' };
  function sheetsCard() {
    if (!S.party.length) return '';
    const rows = S.party.map((p) => {
      const sh = SHEETS[p.slug] || {}, ex = Array.isArray(sh.exp) ? sh.exp : [], ad = Array.isArray(sh.adv) ? sh.adv : [], done = ad.filter((b) => b === 7).length, started = ad.filter((b) => b > 0 && b < 7).length;
      const cnt = ['a', 's', 'b', 'r'].map((k) => ex.filter((e) => e.t === k).length ? `${EXPN[k][0]}${ex.filter((e) => e.t === k).length}` : '').filter(Boolean).join(' ');
      const lfd = p.dr && p.dr.f && !p.dr.s;
      const rd = sh.rd && (sh.rd.n || sh.rd.t) ? `${esc(sh.rd.n || 'ride')} ${sh.rd.ex ? '(wrecked)' : (sh.rd.fl || 0) + ' hit'}` : '';
      return `<tr><td>${esc(p.name)}</td><td>${ex.length ? `<span title="Achievement, Scar, Bond, Reputation">${esc(cnt)}</span>` : '<b class="bad">none yet</b>'}${lfd ? ' <b class="bad">Left for Dead: a Scar is due when they return</b>' : ''}</td><td>${done} of 3${started ? ' (one under way)' : ''}</td><td>${sh.cash != null ? sh.cash + '$' : '\u2013'}</td><td>${rd || '\u2013'}</td></tr>`;
    }).join('');
    const none = S.party.filter((p) => !(SHEETS[p.slug] && (SHEETS[p.slug].exp || []).length)).map((p) => p.name);
    return `<h2>Experiences and Advancement</h2><div class="card"><table class="rdy"><thead><tr><th>Who</th><th>Experiences</th><th>Advanced</th><th>Cash</th><th>Ride</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">${sheetsNote ? esc(sheetsNote) : none.length ? 'No Experience yet: ' + esc(none.join(', ')) + '. Give them room to shine before the Point of No Return.' : 'Everyone has at least one Experience.'} An Adventurer should earn at least one during a Cinematic Campaign. Advance after each Point of No Return and before the Moment of Truth, up to 3 times (2 Skill Points, 1 Feat and 1 Luck each). Anyone who comes back after being Left for Dead always gets a Scar.</p>
      <div class="row"><button type="button" data-a="sheets-refresh">Refresh</button></div></div>`;
  }


  /* ---------- messages: one thread per character, kept on the board's server ---------- */
  let INBOX = {}, msgBusy = false, msgNote = '';
  const MSGSEEN = 'dirMsgSeen';
  const seenMap = () => store.get(MSGSEEN) || {};
  const lastFrom = (arr) => { const a = (arr || []).filter((x) => x.f === 'p'); return a.length ? a[a.length - 1].id : ''; };
  const isNew = (slug) => lastFrom(INBOX[slug]) && lastFrom(INBOX[slug]) !== seenMap()[slug];
  const newCount = () => (S.party || []).filter((m) => isNew(m.slug)).length;
  function tabBadge() { const n = newCount(), b = document.querySelector('[data-tab="messages"]'); if (b) b.textContent = n ? 'Messages (' + n + ')' : 'Messages'; const w = document.querySelector('[data-wt="players"]'); if (w) w.textContent = n ? 'Players (' + n + ')' : 'Players'; }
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
      if (!wideCols() && tab === 'messages') (S.party || []).forEach((m) => { if (isNew(m.slug)) markSeen(m.slug); });
      if (JSON.stringify(INBOX) === before) return;
      if (newCount() > hadNew) { const m = S.party.find((x) => isNew(x.slug)); toast('\u2709 A message from ' + (m ? m.name : 'a player') + '.'); }
      tabBadge();
      const ae = document.activeElement;
      if (shows('messages') && !(ae && /^(TEXTAREA|SELECT)$/.test(ae.tagName))) render(true);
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
  let READY = null, READY_AT = 0, DW = null, dwT = 0, readyT = 0;
  const LIVE = 180000;   // an install counts only if it said hello in the last three minutes
  const CHECKS = ['Everyone is in the Discord server and in the voice channel', 'Everyone is signed in to Alchemy and has joined the game', 'Recording consent is confirmed', 'The scene, Heat and chase on the board are set for tonight'];
  const EXT_NOW = '1.7.0';
  const ago = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const vOld = (v) => { const a = String(v || '0').split('.').map(Number), b = EXT_NOW.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) < b[i]; } return false; };
  const isDirMe = () => { try { return localStorage.getItem('tbMe') === 'director'; } catch { return false; } };
  function dirHello() {
    if (!cfg || !cfg.url || !isDirMe() || window.parent !== window) return;      // inside the board, the board itself says hello
    let iid = ''; try { iid = localStorage.getItem('tbIid') || ''; if (iid.length < 8) { iid = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('tbIid', iid); } } catch { return; }
    fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', hello: { iid, slug: 'director', ext: false, v: '', strip: false } }) }).catch(() => {});
  }
  setInterval(dirHello, 120000); setTimeout(dirHello, 1500);
  /* where the install says it is on Alchemy (an install older than 1.6.0 can only say that an Alchemy page is open) */
  const AL = { game: ['ok', 'in the game'], join: ['warn', 'at the join screen'], app: ['warn', 'on Alchemy, not in a game'], login: ['warn', 'at the sign-in page'] };
  function alCell(mine) {
    const a = mine.find((x) => x.al), old = !a && mine.find((x) => x.strip);
    if (a) { const [c, t] = AL[a.al]; return `<td class="${c}">${c === 'ok' ? '\u2713' : '\u2013'} <small>${t}</small></td>`; }
    if (old) return '<td class="warn">\u2013 <small>on Alchemy (update the extension to see more)</small></td>';
    return '<td class="no">\u2013</td>';
  }
  /* the live picture: who is online, where they are on Alchemy, whether they have opened the Director's last message and ticked "happy to be recorded" */
  function readyInfo() {
    const now = READY ? READY.now + (Date.now() - READY_AT) : Date.now(), inst = READY && Date.now() - READY_AT < 60000 ? READY.installs.filter((x) => now - x.t < LIVE) : [];   // live installs only
    const mk = (READY && READY.marks) || {}, ld = (READY && READY.lastd) || {}, ask = (READY && READY.ask && READY.ask.id) || '';
    const mkP = (slug, name) => {
      const mine = inst.filter((x) => x.slug === slug).sort((a, b) => b.t - a.t), a = mine.find((x) => x.al), ans = ask && mk[slug] && mk[slug].aq === ask ? mk[slug].a : '';
      return { slug, name, mine, best: mine[0], ext: mine.find((x) => x.ext), al: a ? a.al : '', msg: !ld[slug] ? 'none' : (mk[slug] && mk[slug].rd === ld[slug]) ? 'read' : 'unread', rec: ans === 'y', no: ans === 'n', ask: !!ask };
    };
    const party = (S.party || []).map((m) => mkP(m.slug, m.name));
    const others = [...new Set(inst.filter((x) => x.slug && x.slug !== 'director' && !(S.party || []).some((m) => m.slug === x.slug)).map((x) => x.slug))].map((sl) => mkP(sl, nameOf(sl)));
    return { party, others, ask: !!ask, dir: mkP('director', 'Director (you)'), unmatched: inst.filter((x) => !x.slug).length };
  }
  const tdc = (cls, ok, text) => `<td class="${cls}">${ok ? '\u2713' : '\u2013'}${text ? ' <small>' + esc(text) + '</small>' : ''}</td>`;
  function readyRow(p, o) {   // o.dir: the Director's own row; o.extra: online but not in tonight's party
    const ext = p.ext, board = tdc(p.best ? 'ok' : 'no', !!p.best, p.best ? (ext ? 'extension' : 'in a browser') : '');
    const exC = tdc(ext ? (vOld(ext.v) ? 'warn' : 'ok') : 'no', !!ext, ext ? 'v' + ext.v + (vOld(ext.v) ? ' (old)' : '') : '');
    const msg = o.dir || o.extra ? '<td class="no">\u2013</td>' : p.msg === 'none' ? '<td class="no"><small>none sent</small></td>' : tdc(p.msg === 'read' ? 'ok' : 'warn', p.msg === 'read', p.msg === 'read' ? 'read' : 'not read');
    const rec = o.dir || o.extra ? '<td class="no">\u2013</td>' : !p.ask ? '<td class="no"><small>not asked</small></td>' : p.rec ? '<td class="ok">\u2713 <small>yes</small></td>' : p.no ? '<td class="bad">\u2717 <small>no</small></td>' : '<td class="warn">\u2013 <small>waiting</small></td>';
    return `<tr class="${o.extra ? 'xtra' : ''}"><th>${esc(p.name)}${o.extra ? ' <small>(not in tonight\u2019s party)</small>' : ''}</th>${board}${exC}${alCell(p.mine)}${msg}${rec}<td>${p.best ? '<b class="ok">online</b>' : '<span class="off">offline</span>'}</td></tr>`;
  }
  function readyRows() {
    const I = readyInfo();
    return { rows: (isDirMe() ? readyRow(I.dir, { dir: true }) : '') + I.party.map((p) => readyRow(p, {})).join('') + I.others.map((p) => readyRow(p, { extra: true })).join(''), unmatched: I.unmatched, I };
  }
  /* the headline numbers, and the four checklist items that can be worked out by themselves */
  function readySummary(I) {
    const n = I.party.length, on = I.party.filter((p) => p.best), ing = I.party.filter((p) => p.al === 'game'), rec = I.party.filter((p) => p.rec), recNo = I.party.filter((p) => p.no), recWait = I.party.filter((p) => I.ask && !p.rec && !p.no);
    const sent = I.party.filter((p) => p.msg !== 'none'), unread = I.party.filter((p) => p.msg === 'unread');
    const voice = DW && DW.ok ? DW.members.filter((m) => m.c).length : null;
    const missing = I.party.filter((p) => p.al !== 'game').map((p) => p.name + (p.best ? (p.al === 'join' ? ' (at the join screen)' : p.al ? ' (not in the game)' : ' (online, Alchemy not seen)') : ' (offline)'));
    const sc = S.scene, heatN = Number(S.heat && S.heat.n), probs = [];
    if (!(sc && sc.on)) probs.push('the scene is not shown on the board');
    if ((S.chase && !S.chase.outcome) || (S.chase2 && !S.chase2.outcome)) probs.push('a chase is still running');
    const checks = [
      { ok: n > 0 && voice != null && voice >= n + 1, text: voice == null ? 'The Discord widget is not available.' : voice + ' in voice; ' + (n + 1) + ' expected (the players plus you).' },
      { ok: n > 0 && ing.length === n, text: ing.length + ' of ' + n + ' in the game.' },
      { ok: n > 0 && rec.length === n, text: !I.ask ? 'You have not asked yet. Press \u201cAsk the players now\u201d under the table.' : rec.length + ' of ' + n + ' said yes' + (recNo.length ? '; ' + recNo.map((p) => p.name).join(', ') + ' said no' : '') + (recWait.length ? '; waiting for ' + recWait.map((p) => p.name).join(', ') : '') + '.' },
      { ok: n > 0 && !probs.length, text: probs.length ? 'Check: ' + probs.join('; ') + '.' : 'Scene shown, no chase running. Heat is ' + heatN + '.' }
    ];
    return { n, on, ing, rec, recNo, recWait, asked: I.ask, sent, unread, voice, missing, checks };
  }
  /* a short note on your screen when someone comes or goes while you are watching this tab */
  let PREVR = null;
  function readyAlerts() {
    const I = readyInfo(), cur = {}, out = [];
    I.party.concat(I.others).forEach((p) => { cur[p.slug] = { name: p.name, on: !!p.best, game: p.al === 'game', rec: p.rec, no: p.no, read: p.msg === 'read' }; });
    if (PREVR) {
      Object.keys(cur).forEach((k) => {
        const a = PREVR[k], b = cur[k];
        if (!a) { if (b.on) out.push(b.name + ' is online'); return; }
        if (!a.on && b.on) out.push(b.name + ' is online'); else if (a.on && !b.on) out.push(b.name + ' has dropped off');
        if (!a.game && b.game) out.push(b.name + ' is in the game');
        if (!a.rec && b.rec) out.push(b.name + ' said yes to recording'); if (!a.no && b.no) out.push(b.name + ' said NO to recording');
        if (!a.read && b.read) out.push(b.name + ' has read your message');
      });
      Object.keys(PREVR).forEach((k) => { if (!cur[k] && PREVR[k].on) out.push(PREVR[k].name + ' has dropped off'); });
    }
    PREVR = cur; if (out.length) toast(out.slice(0, 3).join(' \u00b7 ') + (out.length > 3 ? ' \u00b7 and ' + (out.length - 3) + ' more' : '') + '.');
  }
  function viewReady() {
    const { rows, unmatched, I } = readyRows(), done = DIR.checks || [], sm = readySummary(I), allIn = sm.n > 0 && sm.ing.length === sm.n;
    const banner = sm.n === 0 ? '<div class="rsum warn"><b>No characters are in tonight\u2019s party yet.</b><br><small>Pick who is playing on the Party tab and they will appear here.</small></div>' : `<div class="rsum ${allIn ? 'ok' : 'warn'}"><b>${allIn ? 'Everyone is in the game.' : sm.ing.length + ' of ' + sm.n + ' are in the game.'}</b>${allIn ? '' : '<br><small>Waiting for ' + esc(sm.missing.join(', ')) + '.</small>'}<div class="rchips"><span>Online ${sm.on.length}/${sm.n}</span><span>Discord voice ${sm.voice == null ? '?' : sm.voice}/${sm.n + 1}</span><span>${sm.asked ? 'Recording ' + sm.rec.length + '/' + sm.n + ' yes' + (sm.recNo.length ? ', ' + sm.recNo.length + ' no' : '') : 'Recording not asked'}</span><span>${sm.sent.length ? (sm.unread.length ? sm.unread.length + ' not read your message' : 'Message read by all') : 'No message sent'}</span></div></div>`;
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
    return `<h2>Set up, checked automatically</h2><div class="card">${banner}<div class="row"><label><input type="checkbox" data-a="rd-dirme" ${isDirMe() ? 'checked' : ''}> I am playing as the Director on this device</label></div><p class="note">${isDirMe() ? 'You are listed below and no character is chosen on this device.' : 'Tick this if you are running the game from this device. It clears any character chosen on this device and adds you to the list below.'}</p><table class="rdy"><thead><tr><th>Player</th><th>Board</th><th>Extension</th><th>Alchemy</th><th>Message</th><th>Recording</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="7">The party is not set yet.</td></tr>'}</tbody></table>
      <div class="row"><button type="button" data-a="rd-ask">${sm.asked ? 'Ask again (new question)' : 'Ask the players now'}</button> ${sm.asked ? '<button type="button" data-a="rd-askstop">Close the question</button>' : ''}</div><p class="note">${sm.asked ? 'The question is open: it shows as a pop-up on each player\u2019s board and on their Alchemy page (extension 1.7 or newer). ' : 'This pops a question up for each player: \u201cAre you happy for tonight\u2019s session to be recorded?\u201d with Yes and No. '}Asking again starts afresh, so earlier answers stop counting. You see only Yes or No.</p><p class="note">${unmatched ? unmatched + (unmatched === 1 ? ' install has' : ' installs have') + ' not picked a character yet. ' : ''}This table is live: a player shows as online only while their board or extension has been heard from in the last three minutes. When they close it or log off, their ticks clear within a few minutes and they show as offline. Message shows whether that player has opened your latest message. Recording shows each player\u2019s answer to your recording question. Message and Recording stay on after a player goes offline, since they are about tonight rather than this minute. Each install only reports its character, the extension version and where the player is on Alchemy (in the game, at the join screen, elsewhere on the site or at the sign-in page). It cannot see anything else on their screen, and it cannot tell whether a player is signed in to the right account.</p><div class="row"><button type="button" data-a="rd-clrrec">Clear everyone\u2019s recording ticks</button></div></div>
      <h2>Your checklist</h2><div class="card">${CHECKS.map((c, i) => { const au = sm.checks[i]; return `<div class="row"><label><input type="checkbox" data-a="rd-chk" data-i="${i}" ${au.ok || done.includes(i) ? 'checked' : ''} ${au.ok ? 'disabled' : ''}> ${esc(c)}</label></div><p class="note chk ${au.ok ? 'ok' : ''}">${au.ok ? 'Checked automatically. ' : 'Not yet. '}${esc(au.text)}</p>`; }).join('')}<div class="row"><button type="button" data-a="rd-reset">Clear the checklist</button></div></div>
      <h2>Discord</h2><div class="card">${dh}<div class="row"><button type="button" data-a="rd-refresh">Refresh</button></div></div>`;
  }
  async function takeReady() {
    if (!shows('ready')) PREVR = null;
    if (!shows('ready') || !cfg.url || !M || document.hidden) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&token=' + encodeURIComponent(M.token) + '&ready=1&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (j && j.ok) { const before = JSON.stringify(READY); READY = j; READY_AT = Date.now(); try { readyAlerts(); } catch {} if (JSON.stringify(j) !== before) { const ae = document.activeElement; if (!(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render(true); } }
    } catch {}
  }
  async function takeDiscord(force) {
    if (!shows('ready') || !dcfg.guildId || document.hidden) return;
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
    const ae = document.activeElement; if (shows('ready') && !(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render(true);
  }
  setInterval(() => { takeReady(); takeDiscord(false); }, 10000);
  function rdAction(btn) {
    const a = btn.dataset.a;
    if (a === 'rd-chk') { const i = Number(btn.dataset.i), c = DIR.checks || []; DIR.checks = btn.checked ? c.concat(i) : c.filter((x) => x !== i); persist(); }
    else if (a === 'rd-reset') { DIR.checks = []; persist(); render(true); }
    else if (a === 'rd-ask' || a === 'rd-askstop') {
      const stop = a === 'rd-askstop', I = readyInfo();
      if (!stop && I.ask && I.party.some((p) => p.rec || p.no) && !confirm('Ask again? Everyone will be asked afresh and the answers already given will stop counting.')) return;
      fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', token: M.token, askRecord: !stop }) })
        .then((r) => r.json()).then((j) => { if (!j || !j.ok) throw new Error('no'); toast(stop ? 'The recording question is closed.' : 'The question is on its way to the players\u2019 screens.'); takeReady(); })
        .catch(() => toast('Could not send it. Try again.'));
    }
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
    if (d > 0 && S.ph === 'mot') { toast('Moment of Truth: the Heat has stopped rising.'); return; }
    h.n = clamp(before + d, 0, 30);
    if (h.n === before) return;
    if (d > 0) {
      const alert = M.alerts && M.alerts[String(h.n)];
      const el = $('#alert');
      const apps = (DIR.ap || []).filter((x) => !x.s && x.h > before && x.h <= h.n).map((x) => 'Important Appointment at Heat ' + x.h + ': ' + x.t);
      const msgs = (alert ? [alert] : []).concat(apps);
      if (msgs.length) { el.textContent = 'Director only: ' + msgs.join(' | ') + ' (tap to dismiss)'; el.hidden = false; } else el.hidden = true;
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
    if (c.kind === 'pool') return c.got >= c.target ? 'clear' : null;
    if (c.kind === 'best') return c.ok > c.of / 2 ? 'clear' : c.bad > c.of / 2 ? 'caught' : null;
    if (c.kind === 'battle') {
      if (c.armor < 0) return 'caught';
      if (c.fightersOn === false) return c.round > 3 ? 'clear' : null;
      return (c.fg || []).every((g) => g <= 0) ? 'clear' : null;
    }
    return null;
  };
  function battleSources(c) {      // who fires on the airship this round: guns 1 to 3, tank 1 and 2, fighters from 2
    const out = [], r = c.round;
    if (c.gunsOn !== false && r <= 3) out.push('the guns');
    if (r <= 2) out.push('the tank (double)');
    if (c.fightersOn !== false && r >= 2) c.fg.forEach((g, i) => { if (g > 0) out.push('fighter ' + 'AB'[i]); });
    return out;
  }
  function newChase(kind, name) {
    const base = { kind, name: name || (kind === 'run' ? 'The chase' : 'The escape'), outcome: null };
    if (kind === 'run') Object.assign(base, { turn: 1, total: 5, showTotal: false, fallen: [] });
    if (kind === 'foot') { kind = 'speed'; base.kind = 'speed'; base.name = name || 'The chase on foot'; Object.assign(base, { noride: 1, fallen: [] }); }
    if (kind === 'speed') Object.assign(base, { need: 10, filled: 0, speed: base.noride ? 0 : 1, secret: false, hot: 2, armor: 0, amax: 0, adr: 0, driver: '', countdown: 0, left: 0, phase: 'action', turn: 1 });
    if (kind === 'cumul') Object.assign(base, { got: 0, stop: 0 });
    if (kind === 'best') Object.assign(base, { of: 3, ok: 0, bad: 0 });
    if (kind === 'dash') Object.assign(base, { ok: 0, bad: 0 });
    if (kind === 'extended') Object.assign(base, { need: 3, got: 0, limit: 3, fails: 0 });
    if (kind === 'timed') Object.assign(base, { need: 3, got: 0, turns: 5, turn: 0 });
    if (kind === 'pool') Object.assign(base, { target: 15, got: 0, min: 1, hits: 0, round: 1, last: null });
    if (kind === 'battle') Object.assign(base, { max: 10, armor: 10, round: 1, phase: 'action', fmax: 6, fg: [6, 6], gunsOn: true, fightersOn: true, steer: '' });
    DIR.plTotal = 0;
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
      <h2>The Key</h2><div class="card">
      <div class="chips">${S.party.map((p) => `<button type="button" class="chip ${S.key === p.slug ? 'on' : ''}" data-a="key-set" data-s="${esc(p.slug)}">${esc(p.name)}</button>`).join('') || '<span class="note">Set the party first.</span>'}<button type="button" class="chip ${!S.key ? 'on' : ''}" data-a="key-set" data-s="">Nobody</button></div>
      <p class="note">${S.key ? esc((S.party.find((p) => p.slug === S.key) || {}).name || S.key) + ' holds the Key. Players see it on the table page and on their own tab.' : 'Nobody holds the Key yet. Pick who does, or a player can take it on their own tab.'} A player may hand it on (costing them 1 Grit outside Camp). You can take it from anyone for the four reasons in the book: captured or Left for Dead, the Rival or their right hand takes it, you spend a Heat Point, or at the Point of No Return or Moment of Truth.</p></div>
      ${sheetsCard()}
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
      <p class="note">Tap a square to jump to that Heat. Stars are the rungs (6, 9, 12) where you earn a Heat Point. Earned so far: ${h.earned.length ? h.earned.join(', ') : 'none'}.</p>${RR(['heat', 'heatpoints', 'appointments', 'pnr'])}</div>
      <h2>Your Heat Points</h2><div class="card"><div class="row">${stepper('points', h.points, 'Heat Points')}<span class="note">These are yours, the Director\u2019s. Players do not see how many you hold. Spend one with the minus button.</span></div>${RR('heatpoints')}</div>
      <h2>Start of the game</h2><div class="card"><div class="row"><button type="button" data-a="heat-party" ${S.party.length ? '' : 'disabled'}>Set Heat to the party size (${S.party.length || 0})</button>
      <button type="button" class="warn" data-a="heat-reset">Reset Heat to 4</button></div></div>`;
  }
  /* ====================================================================
     STORY tab (Run 3): Point of No Return / Moment of Truth, Important Appointments, Heat Point spends,
     the Rival, enemies, Contacts (Supporting Characters) and the party's Travel Journal.
     Nearly all of this is the Director's own and stays on this device (DIR). Only the phase (S.ph),
     the journal notes the Director chooses to show (S.jr) and the Rival details revealed (S.rv) go to the board.
     ==================================================================== */
  const STRONG = ['Private army', 'Unlimited funding', 'Extraordinary individual', 'Luminary', 'Survivor', 'Occult knowledge', 'Control of the territory', 'Leverage on the Adventurers'];
  const STRONG_HINT = { 'Private army': 'soldiers or mercenaries who obey', 'Unlimited funding': 'can buy anything, even the island', 'Extraordinary individual': 'mighty, a fighter, or supernatural', 'Luminary': 'a genius who knows the Treasure\u2019s history', 'Survivor': 'survives anywhere without rations or gear', 'Occult knowledge': 'paranormal knowledge', 'Control of the territory': 'law and locals are on their side there', 'Leverage on the Adventurers': 'a hostage, or a secret about their past' };
  const ENEMIES = [['Angry citizens', 'Basic', 'Basic'], ['Drunken bruisers', '2 Basic', 'Basic'], ['Beat cops', '2 Basic', 'Basic'], ['Guard dogs', 'Critical', 'Basic'], ['Poachers', 'Critical', 'Basic'], ['Security guards', 'Critical', 'Critical'], ['Big intimidating goon', 'Critical', 'Critical'], ['Team of mercs', 'Critical', 'Critical'], ['Formidable hunters', '2 Critical', 'Critical'], ['Treasure guardians', '2 Critical', 'Critical'], ['Military squad', '2 Critical', 'Critical'], ['Field howitzer', '2 Critical', 'Extreme'], ['Pack of predators', 'Extreme', 'Critical'], ['Tank', 'Extreme', 'Extreme']];
  const ATTACKS = ['Basic', '2 Basic', '3 Basic', 'Critical', '2 Critical', 'Extreme'];
  const DEFENSES = ['Basic', 'Critical', 'Extreme'];
  const HEATFX = [['Unrelenting', 'Every Adventurer adds a Lethal Bullet to their Death Roulette.'], ['Tripping Hazard', 'An obstacle or Hindrance, a trap goes off, or a success turns into a failure.'], ['I\u2019ll Take That', 'The Rival steals the Key (in a Scene against them or at Camp), another key item, or removes a Spotlight.'], ['Ambush', 'Taken by surprise: no Feats for the whole combat.']];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const OG = window.OG;
  /* Supernatural Enemies (Adventure book pp. 174-179). An Enemy has 6 Feat Points (a Minion 2), up to 3 Bad Boxes and up to 4 Special Actions. */
  const SN_FEATS = [['Beast', 1, '-1 to strike it bare-handed.'], ['Blind Devotion', 2, 'Cannot be scared, persuaded or bribed; -1 to deceive it.'], ['Cursed Touch', 2, 'No Basic Success on a Reaction Turn: Weak (already Weak: lose 1 more Grit).'], ['Dark Senses', 2, 'It cannot be hidden from; -1 to surprise it; Partial Cover is no help.'], ['Deadly Poison', 2, 'No Basic Success on a Reaction Turn: Poisoned (already Poisoned: lose 1 more Grit).'], ['Elemental Fury', 1, 'Controls an element and attacks at range without weapons.'], ['Force of Nature', 3, '-1 to Brawn rolls against it and to Opposed Rolls of brute strength.'], ['Immortal', 3, 'Immune to bullets, explosions and fire; needs no air.'], ['Surge', 2, 'Uses a Special Action as soon as combat begins.'], ['Swarm', 1, 'Fits through bars. Once per Turn, when it loses Grit the next attacker has -1.'], ['Tail', 2, '+1 Basic to its Attack. A blade can cut the tail off (roll against its Defense).'], ['Walking Corpse', 1, '-1 to hit it with guns. Not dismembered within 3 Turns of defeat, it rises with half its Grit.']];
  const SN_ACTS = [['Bitter End', 'One Adventurer spins the Death Roulette.'], ['Burst of Magic', '2 Critical Reaction Roll, Crime+Awareness, or Weak (already Weak: Broken).'], ['Frenzy', 'Nothing makes it lose Grit until the end of the Turn.'], ['Furious Charge', '2 Critical Reaction Roll, Brawn+Endure, or Hurt (already Hurt: Broken).'], ['Mind Control', 'Opposed Roll, Focus+Endure, the Director rolls 6 dice. If they lose, you play their Sheet until they are brought round or run out of Grit.'], ['Monstrous Cry', 'Basic Reaction Roll, Nerves+Endure, or Stunned.'], ['Power Unleashed', 'It gains a new Supernatural Feat of your choice.'], ['Preempt', 'The next Assist or Luck spend costs that Adventurer 1 Grit.'], ['Restrain', 'Basic Reaction Roll, Brawn+Force, or restrained (a Hindrance). A Critical Action Roll, or a friend\u2019s Turn, frees them.'], ['Shatter', 'An Adventurer\u2019s weapon is destroyed.'], ['To Me!', 'It calls its Minions, then flees. The Adventurers fight the Minions.'], ['You Dare?!', 'The Adventurer it struck can only use their free Quick Action in the next Action Turn.']];
  /* Traps (Adventure book pp. 148-163): [name, kind, who rolls, the roll, what a failure costs, a Run or timed Extended Roll to start, if they lose] */
  const TRAPS = [
    ['Wall Darts', 'Trigger', 'everyone in the room or hallway', 'Critical Reaction Roll, Crime+Awareness', 'They lose Grit. If the darts are poisoned, no Basic Success means Poisoned.', null, ''],
    ['Cleaver', 'Trigger', 'whoever set it off, and everyone close', 'Critical Reaction Roll, Nerves+Stealth', 'They lose Grit, and the worst roll loses their Bag or Backpack.', null, ''],
    ['Trapdoor', 'Trigger', 'everyone standing on it', '2 Critical Reaction Roll, Brawn+Stunt', 'They lose Grit. No Critical Success: they lose one item from their hands.', null, ''],
    ['Mechanical Statue', 'Trigger', 'everyone within range', 'Critical Reaction Roll, Brawn+Fight', 'They lose Grit. No Basic Success: they drop their weapon.', null, ''],
    ['Snakes', 'Trigger', 'whoever set it off', 'Critical Reaction Roll, Nerves+Cool', 'They lose Grit. No Basic Success: Scared.', null, ''],
    ['Shock!', 'Trigger', 'everyone touching it', '2 Basic Reaction Roll, Brawn+Endure', 'They lose Grit, and anyone who lost any is also Stunned.', null, ''],
    ['Blade Tunnel', 'Deterrent', 'whoever crosses', '1 to 3 Critical Dangerous Rolls, by the length of the tunnel', 'They lose Grit. Two failures in a row: Scared, Nervous or Hurt. The first one across can switch it off for the rest.', null, ''],
    ['Closing Door', 'Deterrent', 'everyone', 'Critical Action Roll to reach the door in time', 'Too late: a Critical Reaction Roll, Crime+Stunt, to squeeze through at the last second.', null, ''],
    ['Slipway', 'Deterrent', 'everyone', 'no roll: they slide a hundred feet or more from the goal', 'They lose Grit and may be Scared, Distracted or Stunned. You can add Reaction Rolls on the way down.', null, ''],
    ['Rotating Bridge', 'Deterrent', 'whoever crosses', 'Basic Action Roll (e.g. Brawn+Stunt) to jump on, then a Critical Reaction Roll, Nerves+Endure', 'Fail the jump: Weak. Fail the second: they grab on at the last second and lose Grit.', null, ''],
    ['Scorpions', 'Deterrent', 'everyone in the room', 'every Action Roll in the room is Dangerous', 'They lose Grit. No Basic Success: Scared or Poisoned.', null, ''],
    ['Revolving Walls', 'Deterrent', 'those dragged away', 'Critical Action Roll (e.g. Focus+Detect) at -1 to find the mechanism', 'They get back, but set off a second trap that drags the others away.', null, ''],
    ['Flooded Room', 'Deadly', 'everyone', 'each Turn a Critical Reaction Roll: Brawn+Endure, Brawn+Survival or Nerves+Detect (from Turn 3 it is full, with a Hindrance). Action Rolls need 5 Critical Successes in 4 Turns', 'They lose Grit and may be Frozen, Stunned or Hurt.', { kind: 'timed', need: 5, turns: 4 }, 'At the start of Turn 5 they have no air: Broken or captured, and Heat +1.'],
    ['Rolling Boulder', 'Deadly', 'everyone', 'a Run of 3 Turns, a Critical Reaction Roll each Turn (Brawn+Stunt, Brawn+Survival, Nerves+Awareness, Brawn+Fight, Brawn+Endure, Nerves+Dexterity). Special Actions: By Surprise, Stuck, Trap', 'They lose Grit and may be Distracted, Hurt or Tired.', { kind: 'run', total: 3 }, 'The boulder leaps over them, lands, and seals them in the tunnel.'],
    ['Sea of Fire', 'Deadly', 'everyone', 'a Run of 5 Turns, a Critical Reaction Roll each Turn (Brawn+Force, Nerves+Cool, Crime+Stealth, Brawn+Endure, Focus+Cool, Nerves+Detect). Special Actions: That Hurts!, Fire and Brimstone, Chain Reaction', 'They lose Grit, and may lose their bag, backpack or Gear.', { kind: 'run', total: 5 }, 'They huddle on the last rock; the Rival or other unfriendly people capture them.'],
    ['Collapsing Floor', 'Deadly', 'everyone', 'a Run of 3 Turns: Reaction Rolls at Critical, then 2 Critical, then Extreme (Brawn+Stunt, Crime+Stealth, Brawn+Endure, Nerves+Awareness, Crime+Dexterity, Focus+Detect). Special Actions: Bad Call, Detour, Dead End', 'They lose Grit and may be Nervous, Scared or Tired.', { kind: 'run', total: 3 }, 'They fall into an underground lake: lose their bag or backpack, look Frozen, and Heat +1.']
  ];
  const TRAPN = ['Wall Darts! Everyone in the room: Critical Reaction Roll, Crime+Awareness.', 'Cleaver! Whoever set it off and everyone close: Critical Reaction Roll, Nerves+Stealth.', 'Trapdoor! Anyone standing on it: 2 Critical Reaction Roll, Brawn+Stunt.', 'The statues attack! Everyone in range: Critical Reaction Roll, Brawn+Fight.', 'Snakes! Whoever set it off: Critical Reaction Roll, Nerves+Cool.', 'Shock! Everyone touching it: 2 Basic Reaction Roll, Brawn+Endure.', 'Blades swing across the tunnel! Each crossing is a Critical Dangerous Roll.', 'The door is closing! Everyone: Critical Action Roll to reach it in time.', 'The floor tilts into a slipway! You are sliding away from your goal.', 'The bridge spins! Basic Action Roll to jump on (e.g. Brawn+Stunt).', 'Scorpions! Every Action Roll in this room is now Dangerous.', 'The wall spins and drags someone away!', 'The room is flooding! Critical Reaction Roll each Turn: Brawn+Endure, Brawn+Survival or Nerves+Detect.', 'A boulder is rolling after you! RUN! A Critical Reaction Roll each Turn.', 'The floor is lava! RUN! A Critical Reaction Roll each Turn.', 'The floor collapses! RUN! A Reaction Roll each Turn: Critical, then 2 Critical, then Extreme.'];
  const rsCounts = () => { const r = DIR.rs || { b: 1, c: 0, e: 0 }; return [0, r.b | 0, r.c | 0, r.e | 0, 0, 0]; };
  function postNotice(text) {
    text = String(text || '').trim().slice(0, NOTICE_LEN); if (!text) return;
    const list = Array.isArray(S.notices) ? S.notices : [];
    S.notices = [{ id: Date.now().toString(36), t: new Date().toISOString(), text }].concat(list).slice(0, MAX_NOTICES);
  }
  /* take Grit off an Enemy, and say when it fills a Bad Box */
  function gritOff(e, d) {
    const before = e.f; e.f = clamp(e.f + d, 0, e.g);
    const hit = e.sn ? (e.bb || []).filter((x) => x > before && x <= e.f) : [];
    if (!hit.length) return '';
    const sa = e.sa || [], s = ` ${e.nm} fills ${hit.length > 1 ? hit.length + ' Bad Boxes' : 'a Bad Box'}: ${sa.length ? 'use ' + (hit.length > 1 ? hit.length + ' Special Actions' : 'one Special Action') + ' (' + sa.join(', ') + ').' : 'choose a Special Action.'}`;
    toast(s.trim()); return s;
  }
  function sd() {   // make sure the Director's own story records exist
    DIR.ap = Array.isArray(DIR.ap) ? DIR.ap : []; DIR.hp = Array.isArray(DIR.hp) ? DIR.hp : [];
    DIR.en = Array.isArray(DIR.en) ? DIR.en : []; DIR.ct = Array.isArray(DIR.ct) ? DIR.ct : []; DIR.jr = Array.isArray(DIR.jr) ? DIR.jr : [];
    DIR.sf = DIR.sf && typeof DIR.sf === 'object' ? DIR.sf : {};
    const wr = DIR.wr = DIR.wr && typeof DIR.wr === 'object' ? DIR.wr : {}; wr.notes = wr.notes || ''; wr.stop = wr.stop || ''; wr.recap = wr.recap || '';
    const r = DIR.rv = DIR.rv && typeof DIR.rv === 'object' ? DIR.rv : {};
    r.n = r.n || ''; r.d = r.d || ''; r.ss = Array.isArray(r.ss) ? r.ss : []; r.sh = r.sh && typeof r.sh === 'object' ? r.sh : {};
    r.ws = Array.isArray(r.ws) && r.ws.length === 2 ? r.ws : [{ t: '', f: 0 }, { t: '', f: 0 }];
    return DIR;
  }
  /* what goes to the board: the phase is set elsewhere; this rebuilds the revealed Rival details and journal notes */
  function syncShared() {
    sd(); const rv = DIR.rv, o = {};
    if (rv.sh.n && rv.n) o.n = rv.n.slice(0, 40);
    if (rv.sh.d && rv.d) o.d = rv.d.slice(0, 80);
    if (rv.sh.s && rv.ss.length) o.s = rv.ss.slice(0, 3);
    const w = rv.ws.filter((x) => x.f && x.t).map((x) => x.t.slice(0, 60)); if (w.length) o.w = w;
    S.rv = Object.keys(o).length ? o : null;
    S.jr = DIR.jr.filter((e) => e.sh && e.t).slice(0, 8).map((e) => e.t.slice(0, 110));
    const n = JSON.stringify(S).length;
    if (n > 7600) toast('The board is nearly full (' + n + ' of 8000 characters). Hide a journal note or trim a notice.');
  }
  const sig = () => JSON.stringify([S.ph || '', S.rv || null, S.jr || []]);
  const tipS = (k, html) => `<details class="tip" data-k="i_${k}" ${DIR.sf['i_' + k] ? 'open' : ''}><summary aria-label="What is this?">?</summary><div class="tipb">${html}</div></details>`;
  const foldS = (k, title, right, body, def) => `<details class="fold" data-k="${k}" ${DIR.sf[k] == null ? (def ? 'open' : '') : (DIR.sf[k] ? 'open' : '')}><summary><span>${title}</span><span class="fr">${right || ''}</span></summary><div class="fb">${body}</div></details>`;
  const pipsS = (k, id, g, f, lab, bad) => { let h = ''; for (let i = 1; i <= g; i++) h += `<button type="button" class="pip ${i <= f ? 'on' : ''} ${bad && bad.includes(i) ? 'bad' : ''}" data-a="st-pip" data-k="${k}" data-id="${id}" data-n="${i}" aria-label="${lab} ${i}">${i <= f ? '\u00d7' : ''}</button>`; return `<div class="pips">${h}</div>`; };

  function storyPhase() {
    const ph = S.ph || '';
    const chip = (v, t) => `<button type="button" class="chip ${ph === v ? 'on' : ''}" data-a="st-phase" data-v="${v}">${t}</button>`;
    const now = ph === 'pnr' ? 'The Point of No Return is on. At its end the Heat rises by 1 and everyone Advances.' : ph === 'mot' ? 'The Moment of Truth is on: the Heat is locked, Spotlights cannot be won back with a coin, and the Rival is no longer a Hindrance.' : 'Neither special Shot is running.';
    return `<h2>The special Shots</h2><div class="card"><div class="chips">${chip('', 'Ordinary play')}${chip('pnr', 'Point of No Return')}${chip('mot', 'Moment of Truth')}</div>
      <p class="note">${esc(now)} Players see a short banner on the board.</p>
      ${ph === 'pnr' ? '<div class="row"><button type="button" class="go" data-a="st-pnr-end">End it: Heat +1, everyone Advances</button></div>' : ''}
      ${tipS('phase', '<p><b>Point of No Return</b> (one in a shorter Campaign, midway between the Pilot Shot and the Moment of Truth; up to two in a longer one): the Adventurers are left with no way back. Afterwards no long-term plans and no calls for help to the authorities succeed. It ends with Heat +1, and all Adventurers Advance. A good moment to let them learn one of the Rival\u2019s Weak Spots, or to bring back someone who was Left for Dead.</p><p><b>Moment of Truth</b> (the final Shot, 1 or 2 Sessions): the Adventurers make their last Advancement at its start. The Heat stops rising until the end. A Spotlight cannot be kept with a coin flip. The Rival stops being a Hindrance, meets their bitter end, and a Supernatural Rival takes full power. The Treasure is never taken home.</p>')}${RR(['pnr', 'mot'])}</div>`;
  }
  function storyAppointments() {
    const h = S.heat.n, list = DIR.ap.slice().sort((a, b) => a.h - b.h);
    const rows = list.map((a) => {
      const hit = h >= a.h && !a.s;
      return `<div class="srow ${hit ? 'hit' : ''}"><span class="sh">Heat ${a.h}</span><span class="grow">${esc(a.t)}</span>${a.s ? `<span class="pill">${a.s === 1 ? 'stopped' : 'went off'}</span>` : (hit ? '<span class="pill warn">Heat is here</span>' : '')}
        <span class="srow-b">${a.s === 1 ? '' : `<button type="button" data-a="st-ap" data-id="${a.id}" data-v="1">Stopped</button>`}${a.s === 2 ? '' : `<button type="button" data-a="st-ap" data-id="${a.id}" data-v="2">Went off</button>`}${a.s ? `<button type="button" data-a="st-ap" data-id="${a.id}" data-v="0">Undo</button>` : ''}<button type="button" class="warn" data-a="st-ap-del" data-id="${a.id}" aria-label="Delete">\u00d7</button></span></div>`;
    }).join('');
    let opts = ''; for (let i = 1; i <= 12; i++) opts += `<option value="${i}" ${i === (Number(DIR.apH) || Math.min(12, h + 1)) ? 'selected' : ''}>Heat ${i}</option>`;
    return `<div class="row"><select id="apH" aria-label="Heat level">${opts}</select><input type="text" id="apT" class="grow" maxlength="90" placeholder="What goes off if they are too late\u2026" aria-label="Appointment"><button type="button" class="go" data-a="st-ap-add">Add</button></div>
      ${rows || '<p class="note">None yet. These are secret, and they are yours alone.</p>'}
      ${tipS('ap', '<p>Mark up to a few of the 12 Heat boxes with something secret that happens if the Adventurers are too late: the Heat reaches that box before they have stopped it. When the Heat reaches one on the Heat tab or the chips above, a warning shows at the top of your screen.</p>')}${RR('appointments')}`;
  }
  function storyHeatPoints() {
    const pts = S.heat.points, log = DIR.hp.slice(0, 8);
    return `<div class="row"><span>You hold <b>${pts}</b> Heat Point${pts === 1 ? '' : 's'}.</span><span class="note">Earned at Heat 6, 9 and 12. Pick what you spend one on:</span></div>
      <div class="chips">${HEATFX.map((f, i) => `<button type="button" class="chip" data-a="st-hp" data-i="${i}" ${pts < 1 ? 'disabled' : ''} title="${esc(f[1])}">${esc(f[0])}</button>`).join('')}</div>
      ${log.length ? `<div class="srow-l">${log.map((x) => `<div class="srow"><span class="sh">Heat ${x.h}</span><span class="grow">${esc(x.t)}</span></div>`).join('')}<div class="row"><button type="button" data-a="st-hp-undo">Undo the last spend (give the point back)</button></div></div>` : ''}
      ${tipS('hp', HEATFX.map((f) => `<p><b>${esc(f[0])}.</b> ${esc(f[1])}</p>`).join(''))}${RR('heatpoints')}`;
  }
  function storyRival() {
    const r = DIR.rv, mot = S.ph === 'mot';
    const sh = (k, on) => `<label class="shr"><input type="checkbox" data-st="rv" data-f="sh-${k}" ${on ? 'checked' : ''}> show players</label>`;
    return `<div class="row"><input type="text" class="grow" data-st="rv" data-f="n" maxlength="40" value="${esc(r.n)}" placeholder="Name" aria-label="Rival name">${sh('n', r.sh.n)}</div>
      <div class="row"><input type="text" class="grow" data-st="rv" data-f="d" maxlength="80" value="${esc(r.d)}" placeholder="Desire: why they want the Treasure" aria-label="Rival Desire">${sh('d', r.sh.d)}</div>
      <div class="lab">Strong Spots (2 or 3) ${sh('s', r.sh.s)}</div>
      <div class="chips">${STRONG.map((x) => `<button type="button" class="chip ${r.ss.includes(x) ? 'on' : ''}" data-a="st-ss" data-v="${esc(x)}" title="${esc(STRONG_HINT[x])}">${esc(x)}</button>`).join('')}</div>
      <div class="lab">Weak Spots (1 or 2). Tick when the players find one: it then shows in their journal.</div>
      ${r.ws.map((w, i) => `<div class="row"><input type="text" class="grow" data-st="rv" data-f="w${i}" maxlength="60" value="${esc(w.t)}" placeholder="${i ? 'A second Weak Spot (optional)' : 'e.g. Afraid to disappoint his son'}" aria-label="Weak Spot ${i + 1}"><label class="shr"><input type="checkbox" data-st="rv" data-f="wf${i}" ${w.f ? 'checked' : ''}> found</label></div>`).join('')}
      <div class="heat-line">${mot ? 'The Moment of Truth is on: the Rival is <b>no longer a Hindrance</b>, and Spotlights may now be spent against them. A Supernatural Rival takes full power and may be immune to its weaknesses.' : 'Until the Moment of Truth the Rival is a <b>Hindrance</b> whenever they are dealt with (cunning, strength or goons), and nobody can spend a Spotlight to hurt, capture or swindle them.'}</div>
      ${tipS('rv', '<p>The Rival is cunning (always one step ahead, whatever the Adventurers destroy) but also stupid, so they make mistakes. Using a known Weak Spot against them in a fitting action gives a Help. Give the Rival their reckoning at the Moment of Truth: their Desire turns on them, with a touch of irony.</p><p>The Rival is also the one a Heat Point can send after the Key (\u201cI\u2019ll Take That\u201d).</p>')}${RR('rival')}`;
  }
  function snBlock(e) {
    const bb = Array.isArray(e.bb) ? e.bb : [0, 0, 0], fe = Array.isArray(e.fe) ? e.fe : [], sa = Array.isArray(e.sa) ? e.sa : [];
    const max = e.mn ? 2 : 6, spent = fe.reduce((n, x) => n + ((SN_FEATS.find((f) => f[0] === x) || [0, 0])[1]), 0);
    const bsel = [0, 1, 2].map((i) => `<label class="shr">Bad Box ${i + 1} <select data-st="en" data-id="${e.id}" data-f="bb${i}"><option value="0">none</option>${Array.from({ length: e.g }, (_, k) => `<option value="${k + 1}" ${bb[i] === k + 1 ? 'selected' : ''}>box ${k + 1}</option>`).join('')}</select></label>`).join('');
    const chk = (f, nm, label, on, dis) => `<label class="shr chk"><input type="checkbox" data-st="en" data-id="${e.id}" data-f="${f}" data-nm="${esc(nm)}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${esc(label)}</label>`;
    return `<details class="snb" data-k="sn_${e.id}" ${DIR.sf['sn_' + e.id] ? 'open' : ''}><summary>Supernatural: ${fe.length} Feats, ${sa.length} Special Actions</summary>
      <div class="row">${bsel}</div><p class="note">A Bad Box is one of its Grit boxes. When you fill it, the Enemy uses a Special Action at once. Up to 3 Bad Boxes.</p>${RR('supernatural')}
      <div class="lab">Supernatural Feats <span class="${spent > max ? 'pill warn' : 'pill'}">${spent} of ${max} Feat Points</span></div>
      <div class="chks">${SN_FEATS.map((f) => chk('fe', f[0], `${f[0]} (${f[1]})`, fe.includes(f[0]), false)).join('')}</div>
      ${fe.length ? `<ul class="tipl">${fe.map((x) => { const f = SN_FEATS.find((y) => y[0] === x); return f ? `<li><b>${esc(f[0])}.</b> ${esc(f[2])}</li>` : ''; }).join('')}</ul>` : ''}
      <div class="lab">Special Actions (it knows up to 4)</div>
      <div class="chks">${SN_ACTS.map((a) => chk('sa', a[0], a[0], sa.includes(a[0]), !sa.includes(a[0]) && sa.length >= 4)).join('')}</div>
      ${sa.length ? `<ul class="tipl">${sa.map((x) => { const a = SN_ACTS.find((y) => y[0] === x); return a ? `<li><b>${esc(a[0])}.</b> ${esc(a[1])}</li>` : ''; }).join('')}</ul>` : ''}</details>`;
  }
  function storyTraps() {
    const KIND = { Trigger: 'one Reaction Roll settles it', Deterrent: 'a complication they can face, bypass or disarm', Deadly: 'a chain reaction: an Extended Roll or a Run, until they stop or outrun it' };
    return `<p class="note">If they spot the mechanism they can try to disarm it, usually with Crime+Fix. A trap should go off once it is set, but reward a clever ploy.</p>${RR('traps')}` + TRAPS.map((x, i) => `<details class="snb" data-k="tp_${i}" ${DIR.sf['tp_' + i] ? 'open' : ''}><summary>${esc(x[0])} <span class="pill">${esc(x[1])}</span></summary>
      <p class="note">${esc(x[1])} trap: ${esc(KIND[x[1]])}.</p>
      <p class="note"><b>Who rolls:</b> ${esc(x[2])}.</p><p class="note"><b>The roll:</b> ${esc(x[3])}.</p><p class="note"><b>Failure:</b> ${esc(x[4])}</p>${x[6] ? `<p class="note"><b>If they lose:</b> ${esc(x[6])}</p>` : ''}
      <div class="row"><button type="button" data-a="st-trap-tell" data-i="${i}">Tell the board</button>${x[5] ? `<button type="button" class="go" data-a="st-trap-run" data-i="${i}">Start the ${x[5].kind === 'run' ? 'Run' : 'Extended Roll'}</button>` : ''}</div></details>`).join('');
  }
  /* ---- the end-of-session wrap-up: gathers the table's state into a recap you can copy, and prompts for the next opening diary entry. Director-only. ---- */
  const wrTier = (n) => (n < 6 ? 'Building' : n === 6 ? 'first Heat Point' : n < 9 ? 'Climbing' : n === 9 ? 'second Heat Point' : n < 12 ? 'Boiling' : 'third Heat Point');
  /* ---------- Pause: a player asks to stop the scene (Lines and Veils). The board's server keeps the time of each ask; the Director's screen polls for it and shows a popup that stays until it is acknowledged. ---------- */
  const STOPSEEN = 'dirStopSeen';
  let STOPS = {}, stopFirst = true, stopBeepT = 0, stopTitle = document.title;
  const stopName = (slug) => { const m = (S.party || []).find((x) => x.slug === slug); const c = chars.find((x) => x.slug === slug); return (m && m.name) || (c && (c.short || c.name)) || slug; };
  function stopActive() {
    const seen = store.get(STOPSEEN, {}) || {};
    return Object.keys(STOPS).map((k) => ({ slug: k, t: Number(STOPS[k].t) || 0, ok: Number(STOPS[k].ok) || 0 })).filter((x) => x.t && x.t > (Number(seen[x.slug]) || 0)).sort((a, b) => a.t - b.t);
  }
  function stopBeep() {
    try {
      if (Date.now() - stopBeepT < 3000) return; stopBeepT = Date.now();
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ac = new AC(), g = ac.createGain(); g.connect(ac.destination); g.gain.value = 0.0001;
      [0, 0.28].forEach((d) => { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = d ? 660 : 880; o.connect(g); g.gain.setValueAtTime(0.18, ac.currentTime + d); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d + 0.25); o.start(ac.currentTime + d); o.stop(ac.currentTime + d + 0.26); });
      setTimeout(() => { try { ac.close(); } catch {} }, 1200);
    } catch {}
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch {}
  }
  function stopShow() {
    const act = stopActive(); let el = $('#stopPop');
    if (!act.length) { if (el) el.remove(); document.title = stopTitle; return; }
    if (!el) { el = document.createElement('div'); el.id = 'stopPop'; el.className = 'stoppop'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'stopHd'); document.body.appendChild(el); }
    const when = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    el.innerHTML = `<div class="stopbox"><h2 id="stopHd">\u23f8 Stop the scene</h2>
      ${act.map((x) => `<p class="stopwho"><b>${esc(stopName(x.slug))}</b> wishes to stop the current scene.<span class="note"> Asked at ${when(x.t)}.</span>${x.ok > x.t ? `<br><span class="note">Since then they have said they are okay to carry on. Check in with them before you do.</span>` : ''}</p>`).join('')}
      <p class="note">Stop now. They do not have to say why. When you are ready, check in with them privately if they would like that, then agree how to go on: skip it, fade to black, or take another route.</p>
      <div class="row"><button type="button" class="go" data-a="stop-ack">Noted: the scene is paused</button></div></div>`;
    document.title = '\u23f8 STOP: ' + act.map((x) => stopName(x.slug)).join(', ');
    const b = el.querySelector('[data-a="stop-ack"]'); if (b && !el.contains(document.activeElement)) b.focus();
  }
  function stopAck() {
    const seen = store.get(STOPSEEN, {}) || {}; sd(); DIR.sp = Array.isArray(DIR.sp) ? DIR.sp : [];
    stopActive().forEach((x) => { seen[x.slug] = x.t; DIR.sp.unshift({ n: stopName(x.slug), t: x.t }); });
    DIR.sp = DIR.sp.slice(0, 20); store.set(STOPSEEN, seen); persist(); stopShow();
  }
  async function takeStops() {
    if (!cfg.url || !M) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&token=' + encodeURIComponent(M.token) + '&stops=1&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (!j || !j.ok || !j.stops || typeof j.stops !== 'object') return;
      if (stopFirst) {      // asks from before this screen opened (over half an hour old) are old news
        stopFirst = false; const seen = store.get(STOPSEEN, {}) || {};
        Object.keys(j.stops).forEach((k) => { const t = Number(j.stops[k] && j.stops[k].t) || 0; if (t && Date.now() - t > 1800000 && t > (Number(seen[k]) || 0)) seen[k] = t; });
        store.set(STOPSEEN, seen);
      }
      const before = stopActive().map((x) => x.slug + x.t).join(',');
      STOPS = j.stops; const now = stopActive();
      if (now.map((x) => x.slug + x.t).join(',') !== before) { if (now.some((x) => !before.includes(x.slug + x.t))) stopBeep(); }
      stopShow();
    } catch {}
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-a="stop-ack"]')) stopAck(); });
  setInterval(takeStops, 4000); setTimeout(takeStops, 1500);

  function wrBuild() {
    sd(); const w = DIR.wr, L = [], n = S.heat.n;
    L.push('SESSION RECAP, ' + new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    L.push(`Heat ${n} (${wrTier(n)}). Heat Points held: ${S.heat.points}.` + (S.ph === 'pnr' ? ' A Point of No Return is on.' : S.ph === 'mot' ? ' The Moment of Truth is on.' : ''));
    const hs = DIR.hp.slice(0, 3); if (hs.length) L.push('Recent Heat Points spent: ' + hs.map((x) => `${x.t} (at Heat ${x.h})`).join('; ') + '.');
    L.push('', 'THE PARTY');
    if (!S.party.length) L.push('Nobody is on the board yet.');
    S.party.forEach((p) => { const k = S.key === p.slug ? ', holds the Key' : ''; L.push(`${p.name || p.slug}: Grit ${p.grit || 0} of 12, Luck ${p.luck || 0}, Spotlights ${p.spot == null ? '?' : p.spot}, Lethal Bullets ${p.bul || 1}, Conditions: ${(p.cond || []).length ? p.cond.join(', ') : 'none'}${k}.`); });
    const ch = [S.chase, S.chase2].filter((c) => c && c.kind);
    if (ch.length) { L.push('', 'CHASES'); ch.forEach((c) => L.push(`${c.name || c.kind}: ${c.outcome ? 'ended, ' + c.outcome : 'still running'}.`)); }
    const en = DIR.en.filter((e) => e.f < e.g);
    if (en.length) { L.push('', 'ENEMIES STILL STANDING'); en.forEach((e) => L.push(`${e.nm}: ${e.g - e.f} of ${e.g} Grit left.`)); }
    const ap = DIR.ap.filter((a) => !a.s);
    if (ap.length) { L.push('', 'APPOINTMENTS STILL WAITING'); ap.slice().sort((a, b) => a.h - b.h).forEach((a) => L.push(`Heat ${a.h}: ${a.t}${n >= a.h ? ' (the Heat has reached it)' : ''}`)); }
    const nt = (Array.isArray(S.notices) ? S.notices : []).slice(0, 5);
    if (nt.length) { L.push('', 'LAST NOTICES SENT'); nt.forEach((x) => L.push('- ' + x.text)); }
    const sp = (DIR.sp || []).filter((x) => x && Date.now() - x.t < 86400000); if (sp.length) { L.push('', 'SCENES PAUSED AT A PLAYER\u2019S REQUEST (last 24 hours)'); sp.slice().reverse().forEach((x) => L.push('- ' + x.n + ' at ' + new Date(x.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))); L.push('Remember to check how it was handled, and note any new Line or Veil.'); }
    if (w.notes.trim()) L.push('', 'WHAT HAPPENED', w.notes.trim());
    if (w.stop.trim()) L.push('', 'WHERE WE STOPPED', w.stop.trim());
    w.recap = L.join('\n');
  }
  function storyWrap() {
    sd(); const w = DIR.wr;
    return `<p class="note">At the end of a night: jot down what happened, press Build, and copy the recap into your notes. It gathers the Heat, the party, chases, enemies and appointments from this screen. It stays on your device and never goes to the board.</p>
      <div class="lab">What happened tonight</div><div class="row"><textarea class="grow" rows="4" maxlength="1200" data-st="wr" data-f="notes" placeholder="The big moments, who did what, what was said\u2026" aria-label="What happened tonight">${esc(w.notes)}</textarea></div>
      <div class="lab">Where we stopped</div><div class="row"><textarea class="grow" rows="2" maxlength="600" data-st="wr" data-f="stop" placeholder="The scene, and the cliffhanger\u2026" aria-label="Where we stopped">${esc(w.stop)}</textarea></div>
      <div class="row"><button type="button" class="go" data-a="st-wr-build">Build the recap</button>${w.recap ? '<button type="button" data-a="st-wr-copy">Copy it</button><button type="button" data-a="st-wr-clear">Clear for next time</button>' : ''}<button type="button" data-a="bk-export">Back up this device</button></div>
      ${w.recap ? `<div class="row"><textarea id="wrRecap" class="grow wrrecap" rows="14" maxlength="4000" data-st="wr" data-f="recap" aria-label="The recap">${esc(w.recap)}</textarea></div>` : ''}
      <div class="lab">Dr Vogel\u2019s next opening entry</div>
      <ul class="tipl"><li>Written the same night, leading with the most important point. Short.</li><li>Private writing: he does not explain his situation to a reader.</li><li>No lists and no counting. \u201cBerlin\u201d, never \u201cthe Party\u201d.</li><li>Read to the party in English, in a very German accent.</li></ul>
      <p class="note">Questions to ask: what did Vogel notice tonight (noise, tracks, something missing)? How alarmed would he be at Heat ${S.heat.n}? What does he want to do about it by morning?</p>`;
  }
  function storyEnemies() {
    const sel = `<select id="enP" aria-label="Enemy to add">${ENEMIES.map((e, i) => `<option value="${i}">${esc(e[0])} (${esc(e[1])} / ${esc(e[2])})</option>`).join('')}<option value="-1">My own\u2026</option></select>`;
    const list = DIR.en.map((e) => {
      const out = e.f >= e.g;
      const opt = (arr, v) => arr.map((x) => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
      return `<div class="card inner ${out ? 'out-card' : ''}"><div class="row"><input type="text" class="grow" data-st="en" data-id="${e.id}" data-f="nm" maxlength="40" value="${esc(e.nm)}" aria-label="Enemy name"><button type="button" class="warn" data-a="st-en-del" data-id="${e.id}" aria-label="Remove enemy">\u00d7</button></div>
        <div class="row"><label class="shr">Attack <select data-st="en" data-id="${e.id}" data-f="a">${opt(ATTACKS, e.a)}</select></label><label class="shr">Defense <select data-st="en" data-id="${e.id}" data-f="df">${opt(DEFENSES, e.df)}</select></label>
        <span class="step"><button type="button" data-a="st-en-g" data-id="${e.id}" data-d="-1" aria-label="Fewer Grit boxes">\u2212</button><output>${e.g}</output><button type="button" data-a="st-en-g" data-id="${e.id}" data-d="1" aria-label="More Grit boxes">+</button></span><span class="note">Grit boxes</span></div>
        ${pipsS('en', e.id, e.g, e.f, 'Grit box', e.sn ? (e.bb || []).filter(Boolean) : null)}
        <div class="row"><button type="button" data-a="st-en-hit" data-id="${e.id}" data-d="1">Hit: \u22121 Grit</button><button type="button" data-a="st-en-hit" data-id="${e.id}" data-d="3">Higher success: \u22123</button><button type="button" data-a="st-en-hit" data-id="${e.id}" data-d="-1">Undo</button>${out ? '<span class="pill ok">Beaten or fled</span>' : `<span class="note">${e.g - e.f} left. Hits on ${esc(e.df)} need a success of ${esc(e.df)}.</span>`}</div>
        ${OG ? `<div class="row"><button type="button" data-a="st-en-act" data-id="${e.id}">Hero hits (Action Turn)</button><button type="button" data-a="st-en-ctr" data-id="${e.id}">Hero reacts (counter)</button><button type="button" data-a="st-en-brawl" data-id="${e.id}">Brawl</button><button type="button" data-a="st-en-react" data-id="${e.id}">Tell the players to react</button></div>` : ''}
        ${(DIR.rm || {})[e.id] ? `<p class="note rsmsg"><b>${esc(DIR.rm[e.id])}</b></p>` : ''}
        <div class="row"><input type="text" class="grow" data-st="en" data-id="${e.id}" data-f="wk" maxlength="70" value="${esc(e.wk || '')}" placeholder="Weakness (supernatural enemies)" aria-label="Weakness"><label class="shr"><input type="checkbox" data-st="en" data-id="${e.id}" data-f="wf" ${e.wf ? 'checked' : ''}> found</label></div>
        <div class="row"><label class="shr"><input type="checkbox" data-st="en" data-id="${e.id}" data-f="sn" ${e.sn ? 'checked' : ''}> Supernatural</label>${e.sn ? `<label class="shr"><input type="checkbox" data-st="en" data-id="${e.id}" data-f="mn" ${e.mn ? 'checked' : ''}> Minion (2 Feat Points)</label>` : ''}</div>
        ${e.sn ? snBlock(e) : ''}</div>`;
    }).join('');
    const rs = DIR.rs || { b: 1, c: 0, e: 0 }, rsStep = (k, nm) => `<span class="step"><button type="button" data-a="st-rs" data-k="${k}" data-d="-1" aria-label="Fewer ${nm}">&minus;</button><output aria-label="${nm}">${rs[k]} ${nm}</output><button type="button" data-a="st-rs" data-k="${k}" data-d="1" aria-label="More ${nm}">+</button></span>`;
    const roll = OG && DIR.en.length ? `<div class="lab">The hero\u2019s roll</div><div class="row">${rsStep('b', 'Basic')}${rsStep('c', 'Critical')}${rsStep('e', 'Extreme')}</div><p class="note">Enter the successes the player rolled, then use the buttons on an Enemy. Hits take Grit by the Enemy\u2019s Defense (Core book p. 115); a counter is an extra success on a Reaction Roll (p. 117); a Brawl is one roll against its Attack (pp. 120-121).</p>${RR('brawl')}` : '';
    return `<div class="row">${sel}<button type="button" class="go" data-a="st-en-add">Add</button></div>${roll}${list || '<p class="note">No enemy on the table. An Enemy is one abstract opponent: a giant or twenty soldiers are each a single Enemy, and a group fighting together is one stronger Enemy.</p>'}
      ${tipS('en', '<p>An Enemy has three stats: Grit, Attack and Defense. Grit is 3 to 12 boxes: usually 3 to 6 with Basic or Critical Defense, more when they are especially strong or many; Extreme Defense usually 3 and never above 6.</p><p>An attack whose success equals the Defense takes 1 Grit; a higher success takes 3. Basic Defense: very easy to hit. Critical: a tough nut, the usual. Extreme: almost perfect. For a Basic Defense Enemy, each Basic Success is 1 Grit.</p><p>For a group, each lost Grit can be one soldier knocked out. Supernatural enemies can have a Weakness the Adventurers learn through clues.</p><p>With 6 or more Adventurers, split them into two teams for a fight or chase, each with its own Enemy or Need (Core book p. 196).</p>')}${RR('enemygrit')}`;
  }
  function storyContacts() {
    const list = DIR.ct.map((c) => {
      const gone = !!c.gone;
      return `<div class="card inner ${gone ? 'out-card' : ''}"><div class="row"><input type="text" class="grow" data-st="ct" data-id="${c.id}" data-f="nm" maxlength="40" value="${esc(c.nm)}" placeholder="Name" aria-label="Contact name"><button type="button" class="warn" data-a="st-ct-del" data-id="${c.id}" aria-label="Remove">\u00d7</button></div>
        <div class="row"><input type="text" class="grow" data-st="ct" data-id="${c.id}" data-f="h" maxlength="70" value="${esc(c.h || '')}" placeholder="Help: what they can do for the party" aria-label="Help"></div>
        <div class="row"><input type="text" class="grow" data-st="ct" data-id="${c.id}" data-f="fl" maxlength="70" value="${esc(c.fl || '')}" placeholder="Flaw: how they get in the way" aria-label="Flaw"><label class="shr"><input type="checkbox" data-st="ct" data-id="${c.id}" data-f="sh" ${c.sh ? 'checked' : ''}> players know</label></div>
        <div class="row"><span class="lab">Grit</span>${pipsS('ct', c.id, 3, c.f || 0, 'Grit box')}${gone ? '<span class="pill">met their bitter end</span>' : '<button type="button" data-a="st-ct-end">Bitter end</button>'.replace('data-a="st-ct-end"', `data-a="st-ct-end" data-id="${c.id}"`)}</div></div>`;
    }).join('');
    return `<div class="row"><button type="button" class="go" data-a="st-ct-add">Add a Contact</button></div>${list || '<p class="note">None yet. Supporting Characters are more than extras and less than Adventurers.</p>'}
      ${tipS('ct', '<p>A Supporting Character has a Name, a Help (what they can do for the party in particular circumstances), a Flaw (it works against the Help, at the worst moment), 3 Grit (they always lose exactly 1 at a time) and 5 Attributes of 3 to 5 dice for your rolls. You decide whether to tell the players the Flaw.</p><p>When one meets their bitter end, the Heat rises by 1 (a Sad Goodbye).</p>')}${RR('support')}`;
  }
  function storyJournal() {
    const rows = DIR.jr.map((e) => `<div class="srow"><label class="shr"><input type="checkbox" data-st="jr" data-id="${e.id}" data-f="sh" ${e.sh ? 'checked' : ''}> shown</label><span class="grow">${esc(e.t)}</span><button type="button" class="warn" data-a="st-jr-del" data-id="${e.id}" aria-label="Delete note">\u00d7</button></div>`).join('');
    const shown = DIR.jr.filter((e) => e.sh).length;
    return `<div class="row"><input type="text" id="jrT" class="grow" maxlength="110" placeholder="A clue, a promise, a summary of the Shot\u2026" aria-label="New journal note"><button type="button" class="go" data-a="st-jr-add">Add</button></div>
      ${rows || '<p class="note">Nothing yet.</p>'}<p class="note">${shown} of ${DIR.jr.length} notes shown on the board (at most 8). The Rival details you chose to show appear there too.</p>
      ${tipS('jr', '<p>The Travel Journal is the party\u2019s shared sheet. It logs the Heat, clues about the Rival and the Treasure, a short summary of each Shot, Contacts and Notes, the Rival (Name, Desire, Strong Spots, Weak Spot), the Ride and the Advancement diamonds. You keep your own notes here and choose which ones the players can read.</p><p>Keep it spoiler-free: write only what the players have actually learned.</p>')}${RR('journal')}`;
  }
  function viewStory() {
    sd();
    return `${storyPhase()}
      <h2>Story notes</h2>
      ${foldS('ap', 'Important Appointments', `${DIR.ap.filter((a) => !a.s).length} waiting`, storyAppointments(), true)}
      ${foldS('hp', 'Heat Points: what you spend', `${S.heat.points} held`, storyHeatPoints(), false)}
      ${foldS('rv', 'The Rival', esc(DIR.rv.n || 'not set'), storyRival(), false)}
      ${foldS('en', 'Enemies', DIR.en.length ? `${DIR.en.filter((e) => e.f < e.g).length} standing` : 'none', storyEnemies(), false)}
      ${foldS('tp', 'Traps', '16 ready-made', storyTraps(), false)}
      ${foldS('ct', 'Contacts (Supporting Characters)', `${DIR.ct.length}`, storyContacts(), false)}
      ${foldS('jr', 'Travel Journal', `${(S.jr || []).length} shown`, storyJournal(), false)}
      ${foldS('wr', 'End of session wrap-up', DIR.wr && DIR.wr.recap ? 'recap ready' : '', storyWrap(), false)}`;
  }

  function stDone(shared) { if (shared) { syncShared(); changed(); } else { persist(); render(true); } }
  function storyAction(b) {
    sd(); const a = b.dataset.a, id = b.dataset.id, find = (arr) => arr.find((x) => x.id === id);
    switch (a) {
      case 'st-phase': {
        const v = b.dataset.v || '';
        if (v === 'mot' && S.ph !== 'mot' && !confirm('Start the Moment of Truth? The Heat locks where it is, and players can no longer win a Spotlight back with a coin.')) return;
        S.ph = v;
        if (v === 'mot') toast('Moment of Truth: the Heat is locked. The Adventurers make their last Advancement now.');
        else if (v === 'pnr') toast('Point of No Return. No way back, and no help from the authorities.');
        changed(); return;
      }
      case 'st-pnr-end': { bumpHeat(1); S.ph = ''; DIR.pnrDone = (DIR.pnrDone || 0) + 1; toast('Point of No Return over: Heat +1. Everyone Advances (see the Table tab).'); changed(); return; }
      case 'st-ap-add': { const t = ($('#apT').value || '').trim().slice(0, 90); if (!t) return; const hh = clamp(Number($('#apH').value) || 1, 1, 12); DIR.apH = hh; DIR.ap.push({ id: uid(), h: hh, t, s: 0 }); stDone(false); return; }
      case 'st-ap': { const x = find(DIR.ap); if (x) x.s = Number(b.dataset.v) || 0; stDone(false); return; }
      case 'st-ap-del': DIR.ap = DIR.ap.filter((x) => x.id !== id); stDone(false); return;
      case 'st-hp': { const f = HEATFX[Number(b.dataset.i)]; if (!f || S.heat.points < 1) return; S.heat.points -= 1; DIR.hp.unshift({ t: f[0], h: S.heat.n }); DIR.hp = DIR.hp.slice(0, 30); toast(f[0] + ': ' + f[1]); changed(); return; }
      case 'st-hp-undo': { if (!DIR.hp.length) return; DIR.hp.shift(); S.heat.points = clamp(S.heat.points + 1, 0, 9); changed(); return; }
      case 'st-ss': { const r = DIR.rv, v = b.dataset.v; if (r.ss.includes(v)) r.ss = r.ss.filter((x) => x !== v); else if (r.ss.length < 3) r.ss.push(v); else { toast('A Rival has 2 or 3 Strong Spots. Remove one first.'); return; } stDone(true); return; }
      case 'st-en-add': {
        const i = Number($('#enP').value), p = ENEMIES[i];
        const df = p ? p[2] : 'Critical', g = df === 'Extreme' ? 3 : 4;
        DIR.en.push({ id: uid(), nm: p ? p[0] : 'New enemy', a: p ? p[1] : 'Critical', df, g, f: 0, wk: '', wf: 0, sn: 0, mn: 0, bb: [0, 0, 0], fe: [], sa: [] }); stDone(false); return;
      }
      case 'st-en-del': DIR.en = DIR.en.filter((x) => x.id !== id); stDone(false); return;
      case 'st-en-g': { const e = find(DIR.en); if (!e) return; const cap = e.df === 'Extreme' ? 6 : 12; e.g = clamp(e.g + Number(b.dataset.d), 3, cap); e.f = Math.min(e.f, e.g); if (e.bb) e.bb = e.bb.map((x) => (x > e.g ? 0 : x)); stDone(false); return; }
      case 'st-en-hit': { const e = find(DIR.en); if (!e) return; const m = gritOff(e, Number(b.dataset.d)); DIR.rm = DIR.rm || {}; if (m) DIR.rm[e.id] = m.trim(); else if (DIR.rm[e.id]) delete DIR.rm[e.id]; stDone(false); return; }
      case 'st-pip': {
        const k = b.dataset.k, n = Number(b.dataset.n), o = find(k === 'en' ? DIR.en : DIR.ct); if (!o) return;
        const was = o.f || 0; o.f = was === n ? n - 1 : n;
        if (k === 'en' && o.f > was) { const q = { ...o, f: was }; const m = gritOff(q, o.f - was); if (m) { DIR.rm = DIR.rm || {}; DIR.rm[o.id] = m.trim(); } }
        stDone(false); return;
      }
      case 'st-wr-build': { wrBuild(); toast('Recap built. Copy it into your notes.'); stDone(false); return; }
      case 'st-wr-copy': {
        const ta = $('#wrRecap'), txt = (DIR.wr && DIR.wr.recap) || '';
        const done = () => toast('Recap copied.'), fail = () => { if (ta) { ta.focus(); ta.select(); } toast('Press Ctrl+C to copy the selected text.'); };
        try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fail); else fail(); } catch (x) { fail(); }
        return;
      }
      case 'st-wr-clear': { if (!confirm('Clear the notes and the recap for the next session?')) return; DIR.wr = { notes: '', stop: '', recap: '' }; stDone(false); return; }
      case 'st-rs': { DIR.rs = DIR.rs || { b: 1, c: 0, e: 0 }; const k = b.dataset.k; if (k in DIR.rs) DIR.rs[k] = clamp(DIR.rs[k] + Number(b.dataset.d), 0, 6); stDone(false); return; }
      case 'st-en-act': case 'st-en-ctr': case 'st-en-brawl': {
        const e = find(DIR.en); if (!e || !OG) return; DIR.rm = DIR.rm || {}; const c = rsCounts();
        if (!c.some((x) => x)) { DIR.rm[e.id] = 'Enter the hero\u2019s successes first.'; stDone(false); return; }
        if (a === 'st-en-act') {
          const g = OG.attackGrit(c, e.df);
          DIR.rm[e.id] = g ? `The hero takes ${g} Grit off ${e.nm}.` + gritOff(e, g) : `No hit: against ${e.df} Defense they need a ${e.df} success.`;
        } else if (a === 'st-en-ctr') {
          const A = OG.parseKey(e.a), left = OG.pay(c, A.L, A.need);
          if (!left) DIR.rm[e.id] = `The Reaction Roll fails: the hero takes the attack (${e.a}). Ask for the Grit loss as a Dangerous Roll.`;
          else { const g = OG.counters(c, e.a, e.df); DIR.rm[e.id] = g ? `The hero avoids the attack and counters for ${g} Grit.` + gritOff(e, g) : 'The hero avoids the attack, with no spare success to counter.'; }
        } else {
          const r = OG.brawl(c, e.a);
          DIR.rm[e.id] = `${e.nm} loses ${r.enemyLoses} Grit` + gritOff(e, r.enemyLoses) + `. The hero loses ${r.youLose} Grit` + (r.dc ? ` (Damage Control saved ${r.dc})` : '') + (r.missing ? `, ${r.missing} short of the Attack` : '') + '.';
        }
        stDone(false); return;
      }
      case 'st-en-react': {
        const e = find(DIR.en); if (!e) return;
        postNotice(`${e.nm} attacks! Make a Dangerous Reaction Roll against ${e.a}: Brawn+Fight, Stunt or Endure, or Nerves+Stealth or Awareness.`);
        toast('Reaction Roll sent to the board.'); changed(); return;
      }
      case 'st-trap-tell': {
        const x = TRAPS[Number(b.dataset.i)]; if (!x) return;
        postNotice(TRAPN[Number(b.dataset.i)]);
        toast('Notice sent to the board.'); changed(); return;
      }
      case 'st-trap-run': {
        const x = TRAPS[Number(b.dataset.i)]; if (!x || !x[5]) return;
        const cur = curChase(); if (cur && !cur.outcome && !confirm('A chase is already running. Replace it with ' + x[0] + '?')) return;
        const nc = newChase(x[5].kind, x[0]);
        if (x[5].kind === 'run') nc.total = x[5].total; else { nc.need = x[5].need; nc.turns = x[5].turns; }
        if (DIR.slot === 1) S.chase2 = nc; else S.chase = nc;
        toast(x[0] + ' started on the Chase tab.'); changed(); return;
      }
      case 'st-ct-add': DIR.ct.push({ id: uid(), nm: '', h: '', fl: '', sh: 0, f: 0, gone: 0 }); stDone(false); return;
      case 'st-ct-del': DIR.ct = DIR.ct.filter((x) => x.id !== id); stDone(false); return;
      case 'st-ct-end': {
        const c = find(DIR.ct); if (!c || c.gone) return; c.gone = 1; c.f = 3;
        if (S.ph === 'mot') { toast((c.nm || 'They') + ' meets their bitter end. The Heat is locked, so it does not rise.'); stDone(false); return; }
        bumpHeat(1); toast((c.nm || 'A Contact') + ' meets their bitter end: Heat +1 (a Sad Goodbye).'); changed(); return;
      }
      case 'st-jr-add': { const t = ($('#jrT').value || '').trim().slice(0, 110); if (!t) return; DIR.jr.unshift({ id: uid(), t, sh: 0 }); DIR.jr = DIR.jr.slice(0, 30); stDone(false); return; }
      case 'st-jr-del': { DIR.jr = DIR.jr.filter((x) => x.id !== id); stDone(true); return; }
    }
  }
  function storyChange(e) {
    const t = e.target, st = t.dataset && t.dataset.st; if (!st) return;
    sd(); const f = t.dataset.f, id = t.dataset.id, val = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value;
    const before = sig();
    if (st === 'rv') {
      const r = DIR.rv;
      if (f === 'n' || f === 'd') r[f] = String(val).slice(0, f === 'n' ? 40 : 80);
      else if (/^sh-/.test(f)) r.sh[f.slice(3)] = val;
      else if (/^w\d$/.test(f)) r.ws[Number(f[1])].t = String(val).slice(0, 60);
      else if (/^wf\d$/.test(f)) r.ws[Number(f[2])].f = val;
    } else if (st === 'en') {
      const o = DIR.en.find((x) => x.id === id); if (!o) return;
      if (f === 'nm' || f === 'wk') o[f] = String(val).slice(0, 70);
      else if (f === 'a') o.a = val;
      else if (f === 'df') { o.df = val; if (val === 'Extreme' && o.g > 6) { o.g = 6; o.f = Math.min(o.f, 6); } stDone(false); return; }
      else if (f === 'wf') o.wf = val;
      else if (f === 'sn' || f === 'mn') { o[f] = val; stDone(false); return; }
      else if (/^bb[012]$/.test(f)) { o.bb = Array.isArray(o.bb) ? o.bb : [0, 0, 0]; o.bb[Number(f[2])] = clamp(val, 0, o.g); stDone(false); return; }
      else if (f === 'fe' || f === 'sa') {
        const nm = t.dataset.nm, arr = Array.isArray(o[f]) ? o[f] : (o[f] = []), at = arr.indexOf(nm);
        if (at >= 0) arr.splice(at, 1); else if (f === 'sa' && arr.length >= 4) { toast('It knows up to 4 Special Actions.'); } else arr.push(nm);
        stDone(false); return;
      }
    } else if (st === 'ct') {
      const o = DIR.ct.find((x) => x.id === id); if (!o) return;
      if (f === 'sh') o.sh = val; else o[f] = String(val).slice(0, 70);
    } else if (st === 'jr') {
      const o = DIR.jr.find((x) => x.id === id); if (o && f === 'sh') o.sh = val;
    } else if (st === 'wr') { if (f in DIR.wr) DIR.wr[f] = String(val).slice(0, f === 'recap' ? 4000 : 1200); persist(); return; }
    syncShared();
    if (sig() !== before) { persist(); if (cfg.url) { dirty = true; say('Saving\u2026', ''); clearTimeout(pushT); pushT = setTimeout(push, 500); } if (t.type === 'checkbox') render(true); }
    else persist();
  }

  function ridePick(c) {
    const rc = clamp(DIR.rc, 0, window.RIDES.length - 1), cat = window.RIDES[rc];
    return `<div class="lab">Drop in a ride</div><div class="row"><select data-a="s-rcat" aria-label="Kind of ride">${window.RIDES.map((x, i) => `<option value="${i}" ${i === rc ? 'selected' : ''}>${esc(x[0])}</option>`).join('')}</select>
      <select data-a="s-rpick" aria-label="Make and model"><option value="">Make and model\u2026</option>${cat[1].map((x, i) => `<option value="${i}">${esc(x[0])}: Speed ${x[2]}, top ${x[3]}</option>`).join('')}</select></div>
      ${c.ride ? window.rideGuns(c.ride).map((g) => `<p class="note"><b>${esc(g[0])}</b> (built in${g[2] === 'house' ? ', house stats' : ''}): ${esc(g[1])}.</p>`).join('') : ''}<p class="note">${c.ride ? '<b>' + esc(c.ride) + '</b>: starts at the Speed on the list and cannot go past its top Speed' + (c.smax ? ' (' + c.smax + ')' : '') + '. ' : ''}Start Speed follows the Core book; the top Speed is a house guide for how far a chase can push the ride.</p>`;
  }
  const curChase = () => (DIR.slot === 1 ? S.chase2 : S.chase) || null;
  function viewChase() {
    sd(); const c = curChase();
    const slots = `<div class="chips">${[S.chase, S.chase2].map((x, i) => `<button type="button" class="chip ${(DIR.slot === 1 ? 1 : 0) === i ? 'on' : ''}" data-a="c-slot" data-i="${i}">${i ? 'Parallel chase' : 'Chase'}: ${x ? esc(x.name || 'running') : 'empty'}</button>`).join('')}</div>`;
    const pick = `<div class="card"><div class="lab">Start a chase</div><div class="row"><input type="text" id="chName" class="grow" maxlength="40" placeholder="Name (e.g. The river chase)">
      <select id="chKind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button type="button" class="go" data-a="chase-start">Start</button></div></div>`;
    if (!c) return '<h2>Chase</h2>' + slots + pick + '<p class="note">A chase appears on the players\u2019 board as soon as you start it, and disappears when you end it. Two groups of Heroes on separate rides with different objectives run as <b>parallel chases</b>: start the second in the Parallel slot, each with its own Need and Speed.' + RR(['chasestart']) + '</p><p class="note"><b>Carmageddon:</b> if the chase is mostly about wrecking each other\u2019s rides, ignore Need and Speed and run it as a fight, with the enemy rides as full Enemies (use the Story tab\u2019s enemy tracker).' + RR(['chasefoot']) + '</p>' + seatsCard();
    let ctl = '';
    if (c.kind === 'run') {
      const sp = DIR.specials, spUsed = DIR.spTurn === c.turn;
      ctl = `<div class="row"><span class="lab">Turn</span>${stepper('c-turn', c.turn, 'Turn')}<span class="lab">Total</span>${stepper('c-total', c.total, 'Total turns')}</div>
        <div class="row"><label><input type="checkbox" data-a="c-show" ${c.showTotal ? 'checked' : ''}> Show the total to the players</label></div>
        <div class="lab">Fallen behind (tap to toggle)</div><div class="chips">${(S.party.length ? S.party : []).map((p) => `<button type="button" class="chip ${c.fallen.includes(p.name) ? 'on' : ''}" data-a="c-fall" data-n="${esc(p.name)}">${esc(p.name)}</button>`).join('') || '<span class="note">Add the party first.</span>'}</div>
        <div class="heat-line"><span class="lab">Special Actions (Director only)</span><br>Used ${sp} of 3. ${spUsed ? 'One already used this turn.' : 'None used this turn.'}${RR(['run', 'runspecial'])}
        <div class="row"><button type="button" data-a="c-special" ${sp >= 3 || spUsed ? 'disabled' : ''}>Log a Special Action</button><button type="button" data-a="c-special-undo" ${sp ? '' : 'disabled'}>Undo</button></div></div
        ${foldS('rsa', 'Run Special Actions, Falling Behind', '', `<p class="note">Use at most 3 per Run and 1 per Turn: the first group from Turn 1, the second from Turn 2, the third from Turn 3.</p><ul class="tipl">${window.RUN_SA.map((x) => `<li><b>${esc(x[0])}</b> (Turn ${x[1]}): ${esc(x[2])}</li>`).join('')}</ul><p class="note">From Turn 2, whoever fails to score a Basic Success falls behind: a Hindrance on their next roll, and Broken if nobody helps (a helper takes a Hindrance too, and neither is Broken). Whoever loses no Grit finds an Opening: a free Action Roll after everyone has rolled. A lost Run can raise the Heat in a Campaign.${RR(['run', 'runspecial'])}</p>`)}`;
    } else if (c.kind === 'speed') {
      const done = c.filled >= c.need, react = c.phase === 'reaction', ride = !c.noride, adr = c.adr || 0, hn = hotN(c);
      const early = !react && !done && c.speed > c.need - c.filled;
      const chips = (act, cur) => (S.party.length ? S.party.map((p) => `<button type="button" class="chip ${cur === p.name ? 'on' : ''}" data-a="${act}" data-n="${esc(p.name)}">${esc(p.name)}</button>`).join('') : '<span class="note">Add the party first.</span>');
      const saList = window.CHASE_SA.map((x, i) => `<button type="button" class="chip ${c.sa === i ? 'on' : ''}" data-a="s-sa" data-i="${i}" ${adr < x[1] ? 'disabled' : ''} title="${esc(x[2])}">${esc(x[0])} (${x[1]})</button>`).join('');
      const rxList = window.CHASE_RX.map((x, i) => `<button type="button" class="chip ${c.rx === i ? 'on' : ''}" data-a="s-rx" data-i="${i}">${esc(x[0])}</button>`).join('');
      const hand = `<div class="row"><span class="lab">Adrenaline</span>${stepper('s-adr', adr, 'Adrenaline')}<span class="lab">Hot Boxes</span>${stepper('s-hotn', hn, 'Hot Boxes')}</div>`;
      ctl = `<div class="heat-line"><span class="lab">${react ? 'Reaction Turn' : 'Action Turn'} ${c.turn}</span><br>${!react ? (ride ? 'The party rolls to push the ride (Basic to start). Then tap the result below, and end the turn: Need fills by Speed.' : 'Everyone rolls an Action Roll to keep up. Tap the result, then end the turn: Need fills by Speed.') : 'The pursuit hits back: Reaction, Dangerous, Critical. Each failure costs 1 Speed' + (ride ? ', and the driver\u2019s failure also costs the ride 1 Armor.' : '.')}${RR(['chase', 'gamble'])}</div>
        <div class="row"><span class="lab">Speed</span>${stepper('s-speed', c.speed, 'Speed')}<span class="note">${c.speed >= 6 ? (c.ft ? 'Top Speed (Full Throttle!: no penalty).' : 'Top Speed: the driver takes -1.') : c.speed === 5 ? 'Speed 5: the driver\u2019s Action Rolls are Gambles.' : 'Speed runs 0 to 6.'}</span></div>
        <div class="lab">Action roll result</div>
        <div class="row"><button type="button" data-a="s-roll" data-r="fail">Failure: Speed -1</button><button type="button" data-a="s-roll" data-r="0">Basic: no change</button><button type="button" data-a="s-roll" data-r="1">Critical +1</button><button type="button" data-a="s-roll" data-r="2">Extreme +2</button><button type="button" data-a="s-roll" data-r="3">Impossible +3</button><button type="button" data-a="s-jackpot">Jackpot: they win</button></div>
        <p class="note">A failure at Speed 0 wipes one filled Need box instead.${early ? ' <b>Speed ' + c.speed + ' beats the ' + (c.need - c.filled) + ' empty boxes left: you may end the chase in their favour without rolling.</b>' : ''}</p>
        ${early ? '<div class="row"><button type="button" class="go" data-a="s-early">End it now: they make it</button></div>' : ''}
        <div class="row">${!react ? `<button type="button" class="go" data-a="s-endaction">End Action Turn: fill Need by ${c.speed}</button>` : `${ride ? '<button type="button" data-a="s-reactfail" data-w="d">Driver failed: Speed -1, ride -1 Armor</button><button type="button" data-a="s-reactfail" data-w="p">Passenger failed: Speed -1</button>' : '<button type="button" data-a="s-reactfail" data-w="p">Reaction failed: Speed -1</button>'}<button type="button" class="go" data-a="s-endreact">End Reaction Turn</button>`}</div>
        <div class="row"><span class="lab">Need</span>${stepper('s-need', c.need, 'Need boxes')}<span class="lab">Filled</span>${stepper('s-filled', c.filled, 'Need filled')}</div>
        ${hand}
        ${foldS('sa', 'Special Actions', adr + ' Adrenaline', `<p class="note">Filling a Hot Box (the 3rd, 6th, 9th Need box) gives you 1 Adrenaline. Spend it on a Special Action in an Action or Reaction Turn; the players see it on their board. The cost is in brackets.${RR(['chasespecial'])}</p><div class="chips">${saList}</div>${c.sa >= 0 && window.CHASE_SA[c.sa] ? `<p class="note"><b>${esc(window.CHASE_SA[c.sa][0])}:</b> ${esc(window.CHASE_SA[c.sa][2])}</p><div class="row"><button type="button" data-a="s-sa-clear">Done with it</button></div>` : '<p class="note">Tap one to see what it does.</p>'}${c.minf ? '<p class="note">Faster! is on: Minimum Speed 4.</p>' : ''}${c.g60 ? '<p class="note">Gone in 60 Seconds: they lose at the end of their next Action Turn.</p>' : ''}`)}
        ${foldS('rx', 'Reaction Rolls', c.rx >= 0 ? esc(window.CHASE_RX[c.rx][0]) : '', `<p class="note">Pick the one you call; the players see which rolls to make. Always Dangerous and Critical.${RR(['chasereact'])}</p><div class="chips">${rxList}</div>`)}
        ${ride ? foldS('rd', 'The ride, Armor and starting Speed', 'Armor ' + (c.amax > 0 ? c.armor + ' of ' + c.amax : 'not tracked'), `${ridePick(c)}<div class="lab">Driver (tap a name; tap again to clear)</div><div class="chips">${chips('s-driver', c.driver)}</div>${seatDrivers()}
          <div class="row"><button type="button" data-a="s-load" ${c.driver ? '' : 'disabled'}>Load the driver\u2019s ride</button><span class="note">Takes Speed and Armor from their Ride sheet.</span></div>
          <div class="row"><span class="lab">Armor left</span>${stepper('s-armor', c.armor, 'Armor')}<span class="lab">of</span>${stepper('s-amax', c.amax, 'Armor maximum')}</div>
          <p class="note">Maximum 0 hides Armor from the board. Armor gone and the ride hit again: it explodes, everyone loses 6 Grit and the chase is lost.${RR(['chaseloss'])}</p>
          <div class="lab">Starting Speed change (at the start only)</div><div class="row"><button type="button" data-a="s-start" data-m="1">+1</button><button type="button" data-a="s-start" data-m="-1">-1</button><button type="button" data-a="s-start" data-m="-2">-2</button><button type="button" data-a="s-start" data-m="-3">-3</button></div>
          <p class="note">Speed cannot start below 0: Need rises instead.${RR(['chasestart'])}</p>
          <div class="row"><input type="text" id="sMulti" class="grow" maxlength="20" placeholder="Several rides: Speeds like 2 1 3"><button type="button" data-a="s-multi">Average</button></div>`) : foldS('rd', 'On foot', 'no ride', `<p class="note">No ride, no driver, Speed starts at 0. Everyone makes Action Rolls (Attribute + Skill). Anyone who loses all their Grit is left behind: tap their name.${RR(['chasefoot'])}</p><div class="chips">${S.party.length ? S.party.map((p) => `<button type="button" class="chip ${(c.fallen || []).includes(p.name) ? 'on' : ''}" data-a="c-fall" data-n="${esc(p.name)}">${esc(p.name)}</button>`).join('') : ''}</div>`)}
        ${ride ? foldS('rgl', 'What the Armor and gun words mean', '', `<div class="gloss">${window.rideGlossHtml(esc)}</div>`) : ''}
        ${ride ? foldS('ft', 'Feats the players may use', '', `<p class="note">Tap when a player uses one. The ones that flip a coin do it for you.${RR(['chasefeat'])}</p><div class="row"><button type="button" data-a="s-feat" data-f="jump">Car Jump</button><button type="button" data-a="s-feat" data-f="stunt">Crazy Stunt</button><button type="button" data-a="s-feat" data-f="spin">Spinout</button></div>
          <div class="row"><label><input type="checkbox" data-a="s-ft" ${c.ft ? 'checked' : ''}> Full Throttle! (no Top Speed or Nervous penalty)</label><button type="button" data-a="s-ftadr" ${c.ftg ? 'disabled' : ''}>Reached Top Speed: +1 Adrenaline</button></div>
          <p class="note">Car Jump: Full Turn, +2 Speed, the ride loses 1 Armor. Crazy Stunt: Full Turn, destroys the ride, heads fills 1 Need box and tails 5. Spinout: Full Turn, nobody makes a Reaction Roll, heads Speed -1, tails +1.</p>`) : ''}
        ${foldS('lo', 'Losing, Countdown and Minimum Speed', c.why ? 'lost' : '', `<p class="note">The chase is lost if the ride explodes, everyone runs out of Grit, the Countdown ends (it counts down each Action Turn, and ending the Action Turn with none left loses it for you), the optional Minimum Speed catches them, or they give up.${RR(['chaseloss'])}</p>
          <div class="row"><button type="button" data-a="s-lose" data-w="boom">The ride exploded</button><button type="button" data-a="s-lose" data-w="grit">Everyone out of Grit</button><button type="button" data-a="s-lose" data-w="time">Out of time</button><button type="button" data-a="s-lose" data-w="out">They withdrew</button></div>
          <div class="row"><span class="lab">Countdown (0 = none)</span>${stepper('s-cd', c.countdown, 'Countdown turns')}<span class="lab">Left</span>${stepper('s-cdleft', c.left, 'Turns left')}</div>
          <div class="row"><label><input type="checkbox" data-a="s-mins" ${c.mins ? 'checked' : ''}> Minimum Speed: after the 3rd Action Turn, each Reaction Turn I roll a die</label></div>
          <p class="note">${c.mdie ? 'Last Minimum Speed die: ' + c.mdie + '. ' : ''}With this on, ending a Reaction Turn rolls the die for you: higher than Speed and the chase is lost.</p>`)}
        <div class="row"><label><input type="checkbox" data-a="s-secret" ${c.secret ? 'checked' : ''}> Keep the Need total secret</label></div>
        ${done ? '<p class="note">Need is full: they have made it.</p>' : ''}`;
    } else if (c.kind === 'cumul') {
      ctl = `<div class="row"><span class="lab">Successes so far</span>${stepper('cu-got', c.got, 'Successes so far')}<button type="button" data-a="cu-stop">${c.stop ? 'Rolling again' : 'A failure: stop here'}</button></div>
        <p class="note">Cumulative Successes: they keep rolling until a failure, or until you say that is the best they can get or time is up. Count the successes; what they earn depends on the total.${RR(['extended'])}</p>`;
    } else if (c.kind === 'best') {
      ctl = `<div class="row"><span class="lab">Best of</span><button type="button" data-a="bo-of">${c.of}</button><span class="lab">Wins</span>${stepper('bo-ok', c.ok, 'Wins')}<span class="lab">Losses</span>${stepper('bo-bad', c.bad, 'Losses')}</div>
        <p class="note">Best of ${c.of}: the first side to ${Math.floor(c.of / 2) + 1} wins the contest.${RR(['extended'])}</p>`;
    } else if (c.kind === 'pool') {
      const tot = DIR.plTotal || 0, sunk = c.hits >= 4;
      ctl = `<div class="heat-line"><span class="lab">Round ${c.round}</span><br>Everyone rolls an unused Attribute + Skill. Add up all the successes (Basic 1, Critical 3, Extreme 9, Impossible 27), enter the total and score the round.${RR(['threeone', 'extended'])}</div>
        <div class="row"><span class="lab">Round total</span>${stepper('pl-total', tot, 'Round total')}<button type="button" class="go" data-a="pl-score">Score the round</button></div>
        <p class="note">${tot < c.min ? 'Below the minimum of ' + c.min + ': this round is spotted. The boat takes a hit and the minimum rises by 1' + (sunk ? ' (it has stopped rising: they are swimming, so everyone makes a Dangerous Reaction at Basic and loses 1 Grit on a failure).' : '.') : 'At or above the minimum of ' + c.min + ': they stay unseen.'}</p>
        <div class="row"><span class="lab">Pool</span>${stepper('pl-got', c.got, 'Pool')}<span class="lab">Target</span>${stepper('pl-target', c.target, 'Target')}</div>
        <div class="row"><span class="lab">Minimum</span>${stepper('pl-min', c.min, 'Minimum')}<span class="lab">Hits on the boat</span>${stepper('pl-hits', c.hits, 'Hits')}<span class="lab">Round</span>${stepper('pl-round', c.round, 'Round')}</div>
        <p class="note">Each combination only once per player in the scene. Hits 0 to 3 give a minimum of 1 to 4; the 4th hit sinks the boat. ${sunk ? 'The boat has sunk.' : ''}</p>`;
    } else if (c.kind === 'battle') {
      const fo = c.fightersOn !== false, go = c.gunsOn !== false, react = c.phase === 'reaction', fm = c.fmax;
      const fire = battleSources(c);
      ctl = `<div class="heat-line"><span class="lab">Round ${c.round}: ${react ? 'Reaction Turn' : 'Action Turn'}</span><br>${react ? 'Each source that fires: everyone rolls a Dangerous Reaction at Basic (Nerves+Stunt, steersman Nerves+Drive). A failure loses 1 Grit (2 against the tank); the steersman\u2019s failure also costs the ship Armor, 1 (2 against the tank).' + (c.round === 1 ? ' Round 1 is a surprise: -1 die.' : '') : 'Two gunners at most fire (Nerves+Shoot, Basic 1 Grit, higher 3), or jink, help a gunner or patch her.'}${RR(['combat', 'dangerous', 'damage'])}
        <br><b>${react ? 'Firing now: ' : 'Will fire on the Reaction Turn: '}${fire.length ? fire.join(', ') : 'nothing'}.</b></div>
        <div class="row"><button type="button" class="go" data-a="b-end">${react ? 'End Reaction Turn: next round' : 'End Action Turn'}</button></div>
        <div class="row"><span class="lab">Armor</span>${stepper('b-armor', c.armor, 'Armor')}<span class="lab">of</span>${stepper('b-max', c.max, 'Armor maximum')}<span class="note">${c.armor < 0 ? 'Armor gone and hit again: she comes down.' : 'At 0 she can take one more hit.'}</span></div>
        <div class="row"><span class="lab">Fighter A Grit</span>${stepper('b-fg:0', c.fg[0], 'Fighter A Grit')}<span class="lab">Fighter B Grit</span>${stepper('b-fg:1', c.fg[1], 'Fighter B Grit')}<span class="lab">Each starts at</span>${stepper('b-fmax', fm, 'Fighter Grit')}</div>
        <div class="row"><label><input type="checkbox" data-a="b-guns" ${go ? 'checked' : ''}> The anti-aircraft guns are working</label><label><input type="checkbox" data-a="b-fight" ${fo ? 'checked' : ''}> The fighters are flying</label></div>
        <div class="lab">Steersman (tap a name; tap again to clear)</div>
        <div class="chips">${S.party.length ? S.party.map((p) => `<button type="button" class="chip ${c.steer === p.name ? 'on' : ''}" data-a="b-steer" data-n="${esc(p.name)}">${esc(p.name)}</button>`).join('') : '<span class="note">Add the party first.</span>'}</div>
        <p class="note">Guns fire Reaction Turns 1 to 3, the tank 1 and 2, fighters from 2. If the fighters are grounded, she is clear after Reaction Turn 3. Taking her Armor below 0 brings her down.</p>`;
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
    const WHY = { boom: ' (the ride exploded: everyone loses 6 Grit)', grit: ' (everyone is out of Grit)', time: ' (out of time)', slow: ' (too slow)', out: ' (they withdrew)', gone: ' (gone in 60 seconds)' };
    const out = c.outcome ? `<div class="out ${c.outcome}">${c.outcome === 'clear' ? 'Clear' : 'Caught'}${c.outcome === 'caught' ? (WHY[c.why] || '') : ''}</div>` : '';
    return slots + `<h2>${esc(c.noride ? KINDS.foot : KINDS[c.kind])}: ${esc(c.name)}</h2><div class="card">${ctl}${out}
      <div class="row"><button type="button" data-a="c-out" data-o="clear">They get clear</button><button type="button" data-a="c-out" data-o="caught">They are caught</button><button type="button" data-a="c-out" data-o="">Clear the result</button></div>
      <div class="row"><button type="button" class="warn" data-a="chase-end">End the chase (hide it)</button></div></div>` + seatsCard();
  }
  /* ---------- backup: the Director's own records live only in this browser, so they can be saved to a file and put back ---------- */
  const BK_AT = 'dirBackupAt', BK_PREV = 'directorBoardBefore';
  function bkAgo() {
    const t = Number(store.get(BK_AT, 0)) || 0; if (!t) return 'never backed up from this browser';
    const d = Math.floor((Date.now() - t) / 86400000);
    return 'last backed up ' + (d < 1 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago');
  }
  function bkCard() {
    sd();
    const n = DIR.en.length, a = DIR.ap.length, c = DIR.ct.length, j = DIR.jr.length;
    return `<div class="card"><div class="row"><b class="grow">Back up this device</b><span class="note">${bkAgo()}</span></div>
      <p class="note">Your enemies, contacts, appointments, notes, recap and journal drafts live only in this browser (now ${n} enem${n === 1 ? 'y' : 'ies'}, ${c} contact${c === 1 ? '' : 's'}, ${a} appointment${a === 1 ? '' : 's'}, ${j} journal entr${j === 1 ? 'y' : 'ies'}). Clearing the browser data or changing computer would lose them. Save a copy to a file now and then, and keep it somewhere private, not in the website folder.</p>
      <div class="row"><button type="button" class="go" data-a="bk-export">Save a backup file</button>
      <label class="bkpick"><span class="btnlike">Restore from a file</span><input type="file" id="bkFile" accept=".json,application/json" data-a="bk-import" hidden></label></div>
      ${store.get(BK_PREV, null) ? '<div class="row"><button type="button" data-a="bk-undo">Undo the last restore</button><span class="note">Brings back what was here before you restored.</span></div>' : ''}
      <label class="chk"><input type="checkbox" id="bkShared"> Also put back the shared board (Heat, party, chase, notices). Leave this off unless the board itself was lost.</label></div>`;
  }
  function bkExport() {
    sd();
    const o = { app: 'outgunned-director', v: 1, saved: new Date().toISOString(), dir: DIR, state: S };
    const blob = new Blob([JSON.stringify(o)], { type: 'application/json' });
    const d = new Date(), pad = (x) => String(x).padStart(2, '0');
    const name = 'outgunned-director-backup-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.json';
    const u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    store.set(BK_AT, Date.now()); toast('Backup saved as ' + name + '. Keep it somewhere private.'); render(true);
  }
  function bkUndo() {
    const p = store.get(BK_PREV, null); if (!p || !p.dir) { toast('There is nothing to undo.'); return; }
    if (!confirm('Put back what was on this device before the last restore?' + (p.sh ? ' The shared board goes back too.' : ''))) return;
    DIR = p.dir; sd(); store.del(BK_PREV);
    if (p.sh && p.state && p.state.heat) { S = p.state; S.party = Array.isArray(S.party) ? S.party : []; S.notices = Array.isArray(S.notices) ? S.notices : []; syncShared(); toast('Undone, including the shared board.'); changed(); return; }
    persist(); toast('Undone.'); render(true);
  }
  function bkImport(file, withShared) {
    if (!file) return;
    if (file.size > 2500000) { toast('That file is too big to be a backup of this board.'); return; }
    const r = new FileReader();
    r.onerror = () => toast('Could not read that file.');
    r.onload = () => {
      let o; try { o = JSON.parse(String(r.result)); } catch { toast('That file is not a backup: it could not be read.'); return; }
      if (!o || o.app !== 'outgunned-director' || !o.dir || typeof o.dir !== 'object' || Array.isArray(o.dir)) { toast('That file is not a Director backup.'); return; }
      const dd = o.dir, cnt = (x) => (Array.isArray(x) ? x.length : 0);
      const when = o.saved ? new Date(o.saved).toLocaleString('en-GB') : 'an unknown time';
      const shared = withShared && o.state && typeof o.state === 'object' && o.state.heat && typeof o.state.heat === 'object';
      if (withShared && !shared) { toast('That backup has no shared board in it. Nothing was changed.'); return; }
      const msg = 'Put back the backup saved ' + when + '?\n\nIt holds ' + cnt(dd.en) + ' enemies, ' + cnt(dd.ct) + ' contacts, ' + cnt(dd.ap) + ' appointments and ' + cnt(dd.jr) + ' journal entries.\n\nThis replaces what is on this device now' + (shared ? ', and also replaces the shared board that the players see' : '') + '. A copy of what is here now is kept in case you want it back.';
      if (!confirm(msg)) return;
      try { localStorage.setItem(BK_PREV, JSON.stringify({ saved: new Date().toISOString(), sh: !!shared, state: S, dir: DIR })); } catch {}
      DIR = dd; sd();
      if (shared) { S = o.state; S.party = Array.isArray(S.party) ? S.party : []; S.notices = Array.isArray(S.notices) ? S.notices : []; syncShared(); toast('Backup restored, including the shared board.'); changed(); return; }
      persist(); toast('Backup restored on this device.'); render(true);
    };
    r.readAsText(file);
  }

  function viewParty() {
    const inP = (slug) => S.party.some((p) => p.slug === slug);
    let h = `<h2>Who is at the table</h2><div class="chips">${chars.map((c) => `<button type="button" class="chip ${inP(c.slug) ? 'on' : ''}" data-a="p-toggle" data-s="${esc(c.slug)}">${esc(c.short || c.name)}</button>`).join('')}</div>`;
    h += '<p class="note">Tap a name to add or remove them. Only these appear on the players\u2019 board.</p>';
    h += `<div class="card"><div class="row"><b>Heat effect: Unrelenting</b><span class="note">You hold ${S.heat.points} Heat Point${S.heat.points === 1 ? '' : 's'}</span></div><p class="note">Spend 1 Heat Point to add a Lethal Bullet to every Adventurer\u2019s Death Roulette. Players cannot take one back; only you can lower a count here.</p>${RR(['heatpoints', 'roulette'])}<button type="button" data-a="p-unrel" ${S.heat.points < 1 ? 'disabled' : ''}>Spend 1 Heat Point: add a Lethal Bullet to everyone</button></div>`;
    h += S.party.map((p, i) => {
      let g = ''; for (let n = 1; n <= 12; n++) g += `<button type="button" class="pip ${n <= p.grit ? 'on' : ''} ${n === 8 ? 'bad' : ''} ${n === 12 ? 'hotbox' : ''}" data-a="p-grit" data-i="${i}" data-n="${n}" aria-label="Grit box ${n}"></button>`;
      return `<div class="card"><div class="row"><b>${esc(p.name)}</b><span class="note">Grit marked: ${p.grit} of 12</span></div><div class="pips">${g}</div>
        <div class="row"><span class="lab">Luck</span>${stepper('p-luck:' + i, p.luck, 'Luck')}</div>
        <div class="row"><span class="lab">Spotlight (0 to 3)</span>${stepper('p-spot:' + i, clamp(p.spot == null ? 1 : Number(p.spot) || 0, 0, 3), 'Spotlight')}</div>
        <div class="row"><span class="lab">Lethal Bullets (Death Roulette)</span>${stepper('p-bul:' + i, clamp(Number(p.bul) || 1, 1, 6), 'Lethal Bullets')}</div>
        ${p.dr ? `<p class="note">Last Death Roulette: chamber ${p.dr.r}, ${p.dr.f ? (p.dr.s ? 'loaded, saved by a friend\u2019s Spotlight.' : 'loaded. Left for Dead unless a friend spends a Spotlight.') : 'empty. Survived.'}</p>` : ''}${RR('roulette')}
        <div class="lab">Conditions</div><div class="chips">${CONDITIONS.map((x) => `<button type="button" class="chip ${p.cond.includes(x) ? 'on' : ''}" data-a="p-cond" data-i="${i}" data-c="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>`;
    }).join('');
    h += '<h2>Back up</h2>' + bkCard();
    return h;
  }

  function render(keep) {
    if (!M || !KEY) return;   // nothing is drawn until the Director code has opened the manifest
    $('#hN').textContent = S.heat.n;
    const v = $('#view'), host = $('#soundsHost'), app = $('#app'), nc = wideCols();
    wideBtn(); document.body.classList.toggle('desk-bg', nc > 0);
    if (nc) { renderWide(nc); return; }
    app.classList.remove('wide'); v.classList.remove('dwide'); v.style.removeProperty('--cols');
    if (host.parentNode !== app) app.appendChild(host);   // sounds go back under the single view
    if (tab === 'sounds') { v.hidden = true; host.hidden = false; return; }
    host.hidden = true; v.hidden = false;
    const y = keep ? window.scrollY : 0;
    v.innerHTML = tab === 'scenes' ? viewScenes() : tab === 'table' ? viewTable() : tab === 'messages' ? viewMessages() : tab === 'ready' ? viewReady() : tab === 'heat' ? viewHeat() : tab === 'story' ? viewStory() : tab === 'chase' ? viewChase() : viewParty();
    if (keep) window.scrollTo(0, y);
  }
  /* Wide layout: the tabs grouped into columns that each scroll on their own; Sounds sit under the last column. */
  /* Wide mode is split into three pages, each with its related panels side by side. */
  const WGROUPS = {   // 'view' is the whole tab; 'view:Heading|Heading' is just those headed sections of it
    run: [['Scenes', ['scenes']], ['Where we are and Heat', ['table:Where we are|Notices to the table|On the board now', 'heat']], ['Chase', ['chase']]],
    players: [['Party and sheets', ['party:Who is at the table', 'table:Players\u2019 own sheets|The Key|Experiences and Advancement']], ['Messages', ['messages']], ['Ready check', ['ready']]],
    story: [['Story notes', ['story']], ['Sounds and back-up', ['sounds', 'party:Back up']]],
  };
  const sect = (html, names) => html.split(/(?=<h2[ >])/).filter((c) => names.includes((c.match(/^<h2[^>]*>([^<]*)/) || [])[1])).join('');
  function renderWide(nc) {
    const v = $('#view'), host = $('#soundsHost'), app = $('#app');
    const G = WGROUPS[wtab];
    const was = {}; v.querySelectorAll('.dwc').forEach((c) => { was[c.dataset.k] = c.scrollTop; });
    const fns = { scenes: viewScenes, table: viewTable, messages: viewMessages, ready: viewReady, heat: viewHeat, story: viewStory, chase: viewChase, party: viewParty };
    const safe = (k) => { try { const [n, only] = k.split(':'); const h = fns[n](); return only ? sect(h, only.split('|')) : h; } catch (err) { return '<p class="note">This panel could not be drawn just now.</p>'; } };   // one broken panel must not blank the others
    app.appendChild(host); host.hidden = true;   // keep the sounds panel safe while the columns are rebuilt
    app.classList.add('wide'); v.hidden = false; v.classList.add('dwide'); v.dataset.w = wtab; v.style.setProperty('--cols', G.length);
    v.innerHTML = G.map((g, i) => `<section class="dwc" data-k="${wtab}-${i}"><h1 class="dwh">${g[0]}</h1>${g[1].map((k) => (k === 'sounds' ? '<div class="dws" data-v="sounds"><div id="dwSounds"></div></div>' : `<div class="dws" data-v="${k.split(':')[0]}">${safe(k)}</div>`)).join('')}</section>`).join('');
    const slot = $('#dwSounds'); if (slot) { slot.appendChild(host); host.hidden = false; }
    v.querySelectorAll('.dwc').forEach((c) => { if (was[c.dataset.k]) c.scrollTop = was[c.dataset.k]; });
  }
  function wideBtn() {
    const b = $('#wideBtn'); if (!b) return;
    b.hidden = !wideOK();
    b.textContent = wideCols() ? 'Narrow view' : 'Wide view';
    b.title = wideCols() ? 'One tab at a time, like the side panel' : 'All the tabs side by side across the window';
    document.querySelectorAll('[data-wt]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.wt === wtab)));
  }
  let wideT = 0, wideLast = -1;
  window.addEventListener('resize', () => { clearTimeout(wideT); wideT = setTimeout(() => { const n = wideCols(); if (n !== wideLast && M && KEY) { wideLast = n; render(true); } else wideBtn(); }, 150); });

  /* ---------- actions ---------- */
  // while sharing is on, moving scenes carries the players' wording along to the new scene's
  function followScene() { if (S.scene && S.scene.on) S.scene = { on: true, text: labelFor(DIR.scene) }; }
  // Need and Speed helpers: a full Need means they have made it; every Turn counts off any Countdown
  function speedOut(c) { if (c.filled >= c.need) c.outcome = 'clear'; else if (c.outcome === 'clear') c.outcome = null; }
  function tick(c) { if (c.countdown > 0 && c.left > 0) c.left -= 1; }
  /* Chase rules helpers (Core book pp. 150-161) */
  const smaxOf = (c) => clamp(Number(c.smax) || 6, 1, 6);
  const hotN = (c) => (c.hot === true ? 2 : clamp(Number(c.hot) || 0, 0, 3));
  const lose = (c, why) => { c.outcome = 'caught'; c.why = why; };
  function spdDown(c) { if (c.speed > 0) c.speed -= 1; else if (c.filled > 0) c.filled -= 1; }   // below 0, the Director may erase a Need box
  function armorHit(c, n) {
    if (!(c.amax > 0)) return false;
    if (c.armor > 0) { c.armor = Math.max(0, c.armor - n); return false; }
    c.boom = 1; lose(c, 'boom'); return true;   // Armor already gone: the ride explodes
  }
  function fillNeed(c, n) {   // fills boxes, and pays out 1 Adrenaline for each Hot Box crossed
    const before = c.filled; c.filled = Math.min(c.need, c.filled + n); let gain = 0;
    for (let k = 1; k <= hotN(c); k++) if (before < k * 3 && c.filled >= k * 3) gain++;
    c.adr = Math.min(9, (c.adr || 0) + gain); speedOut(c); return gain;
  }
  const coin = () => (crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'heads' : 'tails');
  const d6 = () => 1 + (crypto.getRandomValues(new Uint8Array(1))[0] % 6 + 6) % 6;
  function onAction(btn) {
    if (!M || !KEY) return;
    const a = btn.dataset.a, d = Number(btn.dataset.d || 0), c = curChase();
    switch (a) {
      case 'bk-export': bkExport(); return;
      case 'bk-undo': bkUndo(); return;
      case 'heat-': bumpHeat(-1); break;
      case 'heat+': bumpHeat(1); break;
      case 'heat': bumpHeat(d); break;
      case 'heat-set': bumpHeat(Number(btn.dataset.n) - S.heat.n); break;
      case 'sheets-refresh': takeSheets(); toast('Reading the character sheets\u2026'); return;
      case 'key-set': S.key = btn.dataset.s || ''; S.kv = (Number(S.kv) || 0) + 1; break;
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
      case 'c-slot': DIR.slot = Number(btn.dataset.i) === 1 ? 1 : 0; persist(); render(); return;
      case 'chase-start': { const k = $('#chKind').value, nc = newChase(k, $('#chName').value.trim()); if (DIR.slot === 1) S.chase2 = nc; else S.chase = nc; break; }
      case 'chase-end': if (!confirm('End the chase and hide it from the players?')) return; if (DIR.slot === 1) S.chase2 = null; else S.chase = null; break;
      case 'c-out': c.outcome = btn.dataset.o || null; if (c.outcome !== 'caught') { c.why = ''; c.boom = 0; } else if (!c.why) c.why = 'caught'; break;
      case 'c-turn': c.turn = clamp(c.turn + d, 1, 20); break;
      case 'c-total': c.total = clamp(c.total + d, 1, 20); break;
      case 'c-fall': c.fallen = c.fallen.includes(btn.dataset.n) ? c.fallen.filter((x) => x !== btn.dataset.n) : c.fallen.concat(btn.dataset.n); break;
      case 'c-special': DIR.specials = Math.min(3, DIR.specials + 1); DIR.spTurn = c.turn; break;
      case 'c-special-undo': DIR.specials = Math.max(0, DIR.specials - 1); DIR.spTurn = -1; break;
      case 's-need': c.need = clamp(c.need + d, 6, 18); c.filled = Math.min(c.filled, c.need); speedOut(c); break;
      case 's-filled': c.filled = clamp(c.filled + d, 0, c.need); speedOut(c); break;
      case 's-speed': c.speed = clamp(c.speed + d, 0, smaxOf(c)); break;
      case 's-roll': {
        const r = btn.dataset.r;
        if (r === 'fail') spdDown(c);
        else c.speed = clamp(c.speed + Number(r), 0, smaxOf(c));
        speedOut(c); break;
      }
      case 's-endaction': {
        const g = fillNeed(c, c.speed); c.phase = 'reaction'; tick(c);
        if (c.g60 && !c.outcome) lose(c, 'gone');
        else if (!c.outcome && c.countdown > 0 && c.left === 0) { lose(c, 'time'); toast('The Countdown has run out: the chase is lost.'); }
        toast('Need fills by ' + c.speed + '.' + (g ? ' A Hot Box was filled: the Director gains ' + g + ' Adrenaline.' : '')); break;
      }
      case 's-endreact': {
        let msg = '';
        if (!c.outcome && c.minf && c.speed < 4) { lose(c, 'slow'); msg = 'Faster! Minimum Speed 4: they are too slow.'; }
        else if (!c.outcome && c.mins && c.turn >= 3) { c.mdie = d6(); if (c.mdie > c.speed) { lose(c, 'slow'); msg = 'Minimum Speed die ' + c.mdie + ' beats Speed ' + c.speed + ': too slow, the chase is lost.'; } else msg = 'Minimum Speed die ' + c.mdie + ' against Speed ' + c.speed + ': the chase goes on.'; }
        c.phase = 'action'; c.turn += 1; c.rx = -1; c.sk = 0; if (msg) toast(msg); break;
      }
      case 's-reactfail': {
        const drv = btn.dataset.w === 'd'; spdDown(c);
        if (drv && !c.noride && armorHit(c, 1)) toast('The ride explodes: everyone loses 6 Grit and the chase is lost.');
        speedOut(c); break;
      }
      case 's-jackpot': c.filled = c.need; c.outcome = 'clear'; c.why = ''; toast('Jackpot: they win the chase outright.'); break;
      case 's-early': c.filled = c.need; c.outcome = 'clear'; c.why = ''; toast('They are so fast that the chase ends in their favour.'); break;
      case 's-lose': lose(c, btn.dataset.w); if (btn.dataset.w === 'boom') c.boom = 1; break;
      case 's-load': {
        const m = S.party.find((x) => x.name === c.driver), sh = m && SHEETS[m.slug], rd = sh && sh.rd;
        if (!rd || !(rd.n || rd.t)) { toast('Name a driver whose Ride sheet is filled in.'); return; }
        c.amax = String(rd.t || '').includes('a') ? 6 : 3; c.armor = rd.ex ? 0 : Math.max(0, c.amax - clamp(Number(rd.fl) || 0, 0, c.amax));
        if (c.turn === 1 && c.filled === 0 && c.phase === 'action') c.speed = clamp(Number(rd.sp) || 0, 0, 3);
        const ri = window.rideByName(rd.n); c.smax = ri ? ri[3] : 6; c.ride = String(rd.n || '').slice(0, 30); c.speed = Math.min(c.speed, c.smax);
        toast('Loaded ' + (rd.n || 'the ride') + ': Speed ' + c.speed + ', Armor ' + c.armor + ' of ' + c.amax + '.'); break;
      }
      case 'veh-add': {
        const pk = $('#vehPick'), ri = pk && window.RIDES[clamp(DIR.rc, 0, window.RIDES.length - 1)][1][Number(pk.value)];
        if (!ri) return; if (!Array.isArray(S.vehicles)) S.vehicles = []; if (S.vehicles.length >= VEH_MAX) { toast('That is plenty of vehicles. Remove one first.'); return; }
        let n = 1; while (S.vehicles.some((x) => x.id === 'v' + n)) n++;
        S.vehicles.push({ id: 'v' + n, r: ri[0].slice(0, 30), t: ri[1] }); toast(ri[0] + ' added.'); break;
      }
      case 'veh-del': { const id = btn.dataset.id; S.vehicles = (S.vehicles || []).filter((x) => x.id !== id); S.party.forEach((p) => { if (p.st && p.st.o === id) delete p.st; }); (S.npcs || []).forEach((n) => { if (n.st && n.st.o === id) delete n.st; }); break; }
      case 'npc-out': { const n = (S.npcs || []).find((x) => x.id === btn.dataset.id); if (n) delete n.st; break; }
      case 'npc-del': { S.npcs = (S.npcs || []).filter((x) => x.id !== btn.dataset.id); break; }
      case 's-rcat': DIR.rc = clamp(btn.value, 0, window.RIDES.length - 1); break;
      case 's-rpick': {
        const ri = window.RIDES[clamp(DIR.rc, 0, window.RIDES.length - 1)][1][Number(btn.value)]; if (!ri) return;
        c.ride = ri[0]; c.smax = ri[3]; c.amax = ri[1].includes('a') ? 6 : 3; c.armor = c.amax; c.wreck = 0; c.boom = 0;
        if (c.turn === 1 && c.filled === 0 && c.phase === 'action') c.speed = ri[2]; c.speed = Math.min(c.speed, c.smax);
        toast(ri[0] + ': Speed ' + c.speed + ' (top ' + c.smax + '), Armor ' + c.armor + '.'); break;
      }
      case 's-amax': c.amax = clamp((c.amax || 0) + d, 0, 6); c.armor = Math.min(c.armor, c.amax); break;
      case 's-start': {
        const m = Number(btn.dataset.m), v = c.speed + m;
        if (v < 0) { c.need = clamp(c.need - v, 6, 18); c.speed = 0; toast('Speed cannot start below 0: Need rises by ' + (-v) + '.'); } else c.speed = clamp(v, 0, smaxOf(c));
        break;
      }
      case 's-multi': {
        const nums = ($('#sMulti').value.match(/\d+/g) || []).map(Number).filter((x) => x <= 3);
        if (!nums.length) { toast('Type each ride\u2019s Speed (0 to 3), like 2 1 3.'); return; }
        c.speed = Math.min(smaxOf(c), Math.round(nums.reduce((a, b) => a + b, 0) / nums.length)); toast('Start Speed ' + c.speed + ' (the average of ' + nums.join(', ') + ').'); break;
      }
      case 's-adr': c.adr = clamp((c.adr || 0) + d, 0, 9); break;
      case 's-hotn': c.hot = clamp(hotN(c) + d, 0, 3); break;
      case 's-mins': c.mins = btn.checked ? 1 : 0; break;
      case 's-ft': c.ft = btn.checked ? 1 : 0; break;
      case 's-ftadr': if (c.ftg) return; c.ftg = 1; c.adr = Math.min(9, (c.adr || 0) + 1); toast('Full Throttle!: 1 Adrenaline.'); break;
      case 's-rx': c.rx = Number(btn.dataset.i) === c.rx ? -1 : Number(btn.dataset.i); break;
      case 's-sa': {
        const i = Number(btn.dataset.i), sa = window.CHASE_SA[i]; if (!sa || (c.adr || 0) < sa[1]) return;
        c.adr -= sa[1]; c.sa = i; if (i === 4) c.minf = 1; if (i === 9) c.g60 = 1; break;
      }
      case 's-sa-clear': c.sa = -1; break;
      case 's-feat': {
        const f = btn.dataset.f;
        if (f === 'jump') { c.speed = clamp(c.speed + 2, 0, smaxOf(c)); if (armorHit(c, 1)) toast('The landing wrecks the ride: it explodes.'); else toast('Car Jump: Speed +2, the ride lost 1 Armor on landing.'); }
        else if (f === 'stunt') { const h = coin(); const n = h === 'heads' ? 1 : 5; fillNeed(c, n); c.armor = 0; c.wreck = 1; toast('Crazy Stunt: ' + h + ', so ' + n + ' Need ' + (n === 1 ? 'box' : 'boxes') + ' filled. The ride is destroyed.'); }
        else if (f === 'spin') { const h = coin(); if (h === 'heads') spdDown(c); else c.speed = clamp(c.speed + 1, 0, smaxOf(c)); c.sk = 1; toast('Spinout: ' + h + ', Speed ' + (h === 'heads' ? '-1' : '+1') + '. Everyone on the ride skips their Reaction Turn.'); }
        speedOut(c); break;
      }
      case 's-cd': c.countdown = clamp(c.countdown + d, 0, 20); c.left = d > 0 ? c.countdown : Math.min(c.left, c.countdown); break;
      case 's-cdleft': c.left = clamp(c.left + d, 0, c.countdown || 0); break;
      case 's-driver': c.driver = c.driver === btn.dataset.n ? '' : btn.dataset.n; break;
      case 's-armor': c.armor = clamp(c.armor + d, 0, c.amax > 0 ? c.amax : 9); break;
      case 's-secret': c.secret = btn.checked; break;
      case 'pl-total': DIR.plTotal = clamp((DIR.plTotal || 0) + d, 0, 99); break;
      case 'pl-got': c.got = clamp(c.got + d, 0, 99); c.outcome = outcomeOf(c); break;
      case 'pl-target': c.target = clamp(c.target + d, 5, 40); c.outcome = outcomeOf(c); break;
      case 'pl-min': c.min = clamp(c.min + d, 1, 9); break;
      case 'pl-hits': c.hits = clamp(c.hits + d, 0, 4); break;
      case 'pl-round': c.round = clamp(c.round + d, 1, 99); break;
      case 'pl-score': {
        const tot = DIR.plTotal || 0, spotted = tot < c.min;
        c.got = clamp(c.got + tot, 0, 99); c.round = clamp(c.round + 1, 1, 99); c.last = spotted ? 'spotted' : 'unseen';
        if (spotted) { c.hits = clamp(c.hits + 1, 0, 4); c.min = clamp(c.min + 1, 1, 4); }
        DIR.plTotal = 0; c.outcome = outcomeOf(c);
        toast(c.outcome === 'clear' ? 'The pool is full: they are away.' : spotted ? (c.hits >= 4 ? 'Spotted: they are swimming. Everyone rolls a Dangerous Reaction at Basic.' : 'Spotted: a hit on the boat. The minimum is now ' + c.min + '.') : 'Unseen.'); break;
      }
      case 'b-end': if (c.phase === 'action') c.phase = 'reaction'; else { c.phase = 'action'; c.round = clamp(c.round + 1, 1, 99); } c.outcome = outcomeOf(c); break;
      case 'b-armor': c.armor = clamp(c.armor + d, -1, c.max); c.outcome = outcomeOf(c); break;
      case 'b-max': c.max = clamp(c.max + d, 4, 16); c.armor = Math.min(c.armor, c.max); break;
      case 'b-fmax': c.fmax = clamp(c.fmax + d, 1, 12); c.fg = c.fg.map((g) => Math.min(g, c.fmax)); c.outcome = outcomeOf(c); break;
      case 'b-guns': c.gunsOn = btn.checked; break;
      case 'b-fight': c.fightersOn = btn.checked; c.outcome = outcomeOf(c); break;
      case 'b-steer': c.steer = c.steer === btn.dataset.n ? '' : btn.dataset.n; break;
      case 'c-ok': c.ok = clamp(c.ok + d, 0, 2); c.outcome = outcomeOf(c); break;
      case 'c-bad': c.bad = clamp(c.bad + d, 0, 2); c.outcome = outcomeOf(c); break;
      case 'c-need': c.need = clamp(c.need + d, 1, 12); c.outcome = outcomeOf(c); break;
      case 'cu-got': c.got = clamp(c.got + d, 0, 20); break;
      case 'cu-stop': c.stop = c.stop ? 0 : 1; break;
      case 'bo-of': c.of = c.of === 3 ? 5 : 3; c.ok = Math.min(c.ok, c.of); c.bad = Math.min(c.bad, c.of); c.outcome = outcomeOf(c); break;
      case 'bo-ok': c.ok = clamp(c.ok + d, 0, c.of); c.outcome = outcomeOf(c); break;
      case 'bo-bad': c.bad = clamp(c.bad + d, 0, c.of); c.outcome = outcomeOf(c); break;
      case 'c-got': c.got = clamp(c.got + d, 0, 12); c.outcome = outcomeOf(c); break;
      case 'c-limit': c.limit = clamp(c.limit + d, 1, 12); c.outcome = outcomeOf(c); break;
      case 'c-fails': c.fails = clamp(c.fails + d, 0, 12); c.outcome = outcomeOf(c); break;
      case 'c-turns': c.turns = clamp(c.turns + d, 1, 20); c.outcome = outcomeOf(c); break;
      case 'c-tturn': c.turn = clamp(c.turn + d, 0, 21); c.outcome = outcomeOf(c); break;
      case 'p-toggle': {
        const s = btn.dataset.s, at = S.party.findIndex((p) => p.slug === s);
        if (at >= 0) S.party.splice(at, 1); else S.party.push({ slug: s, name: nameOf(s), grit: 0, luck: 1, spot: 1, bul: 1, cond: [], mr: 0 });
        break;
      }
      case 'p-grit': { const p = S.party[Number(btn.dataset.i)], n = Number(btn.dataset.n); p.grit = p.grit === n ? n - 1 : n;
        if (p.grit === 8 && n === 8) toast(p.name + ' marks the Bad Box: a Condition.'); if (p.grit === 12) toast(p.name + ' marks the Hot Box: 2 Luck.'); break; }
      case 'p-unrel': if (S.heat.points < 1) { toast('You have no Heat Points to spend.'); return; } S.heat.points = clamp(S.heat.points - 1, 0, 9); S.party.forEach((p) => { p.bul = clamp((Number(p.bul) || 1) + 1, 1, 6); }); toast('Unrelenting: you spend a Heat Point and everyone adds a Lethal Bullet.'); break;
      case 'p-cond': { const p = S.party[Number(btn.dataset.i)], x = btn.dataset.c; p.cond = p.cond.includes(x) ? p.cond.filter((y) => y !== x) : p.cond.concat(x); break; }
      default:
        if (a && a.startsWith('b-fg:')) { const i = Number(a.split(':')[1]); c.fg[i] = clamp(c.fg[i] + d, 0, c.fmax); c.outcome = outcomeOf(c); }
        else if (a && a.startsWith('p-luck:')) { const p = S.party[Number(a.split(':')[1])]; p.luck = clamp(p.luck + d, 0, 6); }
        else if (a && a.startsWith('p-spot:')) { const p = S.party[Number(a.split(':')[1])]; p.spot = clamp((p.spot == null ? 1 : Number(p.spot) || 0) + d, 0, 3); }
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
    try { STATS = await (await fetch('data/stats.json')).json(); } catch { STATS = {}; }
    try { const cj = await (await fetch('data/config.json', { cache: 'no-cache' })).json(); cfg = cj.table || {}; dcfg = cj.discord || {}; } catch { cfg = {}; }
    cfg.url = String(cfg.url || '').trim();
    S.party.forEach((p) => { if (!p.name) p.name = nameOf(p.slug); });
    $('#lock').hidden = true; $('#app').hidden = false;
    buildSounds(); render();
    if (cfg.url) { say('Connecting to the board\u2026', ''); await pull(); render(); } else say('Local only: the board is not connected yet (see the set-up notes).', '');
  }
  $('#app').addEventListener('click', (e) => {
    const t = e.target.closest('[role=tab]');
    const wt = e.target.closest('[data-wt]');
    if (wt) { wtab = wt.dataset.wt; store.set('dirWTab', wtab); render(); if (shows('ready')) { takeReady(); takeDiscord(true); } return; }
    if (e.target.closest('#wideBtn')) { WPREF = wideCols() ? 'narrow' : 'auto'; store.set('dirWide', WPREF); wideLast = wideCols(); render(); if (shows('ready')) { takeReady(); takeDiscord(true); } return; }
    if (wideCols() && e.target.closest('[data-v="messages"]')) (S.party || []).forEach((m) => { if (isNew(m.slug)) markSeen(m.slug); });   // looked at in the Players column
    if (t) { tab = t.dataset.tab; document.querySelectorAll('[role=tab]').forEach((x) => x.setAttribute('aria-selected', String(x === t))); render(); if (tab === 'ready') { takeReady(); takeDiscord(true); } return; }
    if (e.target.closest('#alert')) { $('#alert').hidden = true; return; }
    if (e.target.closest('#lockBtn')) { store.del(SS, sessionStorage); players.forEach((p) => p.audio.pause()); if (EMBED && window.parent !== window) { window.parent.postMessage('director-lock', location.origin); return; } location.reload(); return; }
    const b = e.target.closest('[data-a]'); if (b && b.dataset.a === 'seat-info') { const v = b.dataset.v || '', sd = b.dataset.s || ''; if (!sd || (seatPick.v === v && seatPick.s === sd)) { seatPick.v = ''; seatPick.s = ''; } else { seatPick.v = v; seatPick.s = sd; } render(true); } else if (b && b.type !== 'checkbox' && b.type !== 'file' && b.tagName !== 'SELECT') { if (/^ms-/.test(b.dataset.a)) msAction(b); else if (/^rd-/.test(b.dataset.a)) rdAction(b); else if (/^st-/.test(b.dataset.a)) storyAction(b); else onAction(b); }
  });
  $('#app').addEventListener('change', storyChange);
  $('#app').addEventListener('toggle', (e) => { const d = e.target; if (d && d.tagName === 'DETAILS' && d.dataset.k && (d.classList.contains('fold') || d.classList.contains('tip') || d.classList.contains('snb'))) { sd(); const v = d.open ? 1 : 0; if (DIR.sf[d.dataset.k] !== v) { DIR.sf[d.dataset.k] = v; persist(); } } }, true);
  $('#app').addEventListener('change', (e) => {
    const a = e.target.dataset && e.target.dataset.a;
    if (a === 'c-show') { curChase().showTotal = e.target.checked; changed(); }
    else if (a === 'ms-to') { DIR.mto = e.target.value; persist(); }
    else if (a === 'bk-import') { const f = e.target.files && e.target.files[0]; const sh = !!($('#bkShared') && $('#bkShared').checked); e.target.value = ''; bkImport(f, sh); }
    else if (a === 'rd-chk' || a === 'rd-dirme') rdAction(e.target);
    else if (e.target.dataset && e.target.dataset.n === 'npc-name') { const n = (S.npcs || []).find((x) => x.id === e.target.dataset.id); if (!n) return; const v = String(e.target.value || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 24); if (v && v !== n.name) { n.name = v; changed(); } else { e.target.value = n.name; } }
    else if (a === 'seat-set') { const p = S.party[Number(e.target.dataset.i)]; if (!p) return; const v = String(e.target.value || ''), k = v.indexOf('|'); if (k > 0) p.st = { o: v.slice(0, k), s: v.slice(k + 1).slice(0, 24) }; else delete p.st; changed(); }
    else if (a === 'sc-on' || a === 's-secret' || a === 's-mins' || a === 's-ft' || a === 's-rcat' || a === 's-rpick' || a === 'pe-on' || a === 'ms-on' || a === 'b-guns' || a === 'b-fight') onAction(e.target);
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
  window.vehDrag($('#view'), (who, vid, lb) => {
    const seat = { o: vid, s: String(lb).slice(0, 24) };
    if (who === 'npc:new') {
      if (!Array.isArray(S.npcs)) S.npcs = [];
      if (S.npcs.length >= NPC_MAX) { toast('That is plenty of NPCs. Remove one first.'); return; }
      let k = 1; while (S.npcs.some((n) => n.name === 'NPC' + k)) k++;
      let j = 1; while (S.npcs.some((n) => n.id === 'n' + j)) j++;
      S.npcs.push({ id: 'n' + j, name: 'NPC' + k, st: seat }); changed(); return;
    }
    if (/^npc:/.test(who)) { const n = (S.npcs || []).find((x) => x.id === who.slice(4)); if (!n || (n.st && n.st.o === vid && n.st.s === lb)) return; n.st = seat; changed(); return; }
    const p = S.party.find((x) => x.slug === who); if (!p || (p.st && p.st.o === vid && p.st.s === lb)) return;
    p.st = seat; changed();
  });
})();
