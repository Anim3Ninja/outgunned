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
  const KINDS = { run: 'A Run (on foot)', speed: 'A ride chase (Need and Speed)', dash: 'A short dash', extended: 'Slip away', timed: 'Escape against the clock', pool: 'A sneak away (pooled roll)', battle: 'An air battle' };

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
        m.grit = sm.grit; m.luck = sm.luck; const newRoll = sm.dr && (!m.dr || m.dr.t !== sm.dr.t); m.bul = sm.bul; m.dr = sm.dr; m.cond = Array.isArray(sm.cond) ? sm.cond : []; m.mr = sm.mr; if (sm.spot != null) m.spot = sm.spot; hit = true;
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
    if (S.chase && !S.chase.outcome) probs.push('a chase is still running');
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
    if (tab !== 'ready') PREVR = null;
    if (tab !== 'ready' || !cfg.url || !M || document.hidden) return;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&token=' + encodeURIComponent(M.token) + '&ready=1&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (j && j.ok) { const before = JSON.stringify(READY); READY = j; READY_AT = Date.now(); try { readyAlerts(); } catch {} if (JSON.stringify(j) !== before) { const ae = document.activeElement; if (!(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render(true); } }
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
    if (c.kind === 'pool') return c.got >= c.target ? 'clear' : null;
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
    if (kind === 'speed') Object.assign(base, { need: 10, filled: 0, speed: 1, secret: false, hot: true, armor: 0, driver: '', countdown: 0, left: 0, phase: 'action', turn: 1 });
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
        <div class="heat-line"><span class="lab">Special Actions (Director only)</span><br>Used ${sp} of 3. ${spUsed ? 'One already used this turn.' : 'None used this turn.'}${RR(['run', 'runspecial'])}
        <div class="row"><button type="button" data-a="c-special" ${sp >= 3 || spUsed ? 'disabled' : ''}>Log a Special Action</button><button type="button" data-a="c-special-undo" ${sp ? '' : 'disabled'}>Undo</button></div></div>`;
    } else if (c.kind === 'speed') {
      const done = c.filled >= c.need;
      ctl = `<div class="heat-line"><span class="lab">${c.phase === 'action' ? 'Action Turn' : 'Reaction Turn'} ${c.turn}</span><br>${c.phase === 'action' ? 'The party rolls to push the ride (Basic to start). Then tap the result below, and end the turn: Need fills by Speed.' : 'Cairo (or the pursuit) hits back: Reaction, Dangerous, Critical. Each failure costs 1 Speed. Then end the Reaction Turn.'}${RR(['chase', 'gamble', 'chasespecial'])}</div>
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
    const out = c.outcome ? `<div class="out ${c.outcome}">${c.outcome === 'clear' ? 'Clear' : 'Caught'}</div>` : '';
    return `<h2>${esc(KINDS[c.kind])}: ${esc(c.name)}</h2><div class="card">${ctl}${out}
      <div class="row"><button type="button" data-a="c-out" data-o="clear">They get clear</button><button type="button" data-a="c-out" data-o="caught">They are caught</button><button type="button" data-a="c-out" data-o="">Clear the result</button></div>
      <div class="row"><button type="button" class="warn" data-a="chase-end">End the chase (hide it)</button></div></div>`;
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
        if (at >= 0) S.party.splice(at, 1); else S.party.push({ slug: s, name: nameOf(s), grit: 0, luck: 1, spot: 1, bul: 1, cond: [], mr: 0 });
        break;
      }
      case 'p-grit': { const p = S.party[Number(btn.dataset.i)], n = Number(btn.dataset.n); p.grit = p.grit === n ? n - 1 : n;
        if (p.grit === 8 && n === 8) toast(p.name + ' marks the Bad Box: a Condition.'); if (p.grit === 12) toast(p.name + ' marks the Hot Box: 2 Luck.'); break; }
      case 'p-unrel': if (S.heat.points < 1) { toast('You have no Heat Points to spend.'); return; } S.heat.points = clamp(S.heat.points - 1, 0, 9); S.party.forEach((p) => { p.bul = clamp((Number(p.bul) || 1) + 1, 1, 6); }); toast('Unrelenting: you spend a Heat Point and everyone adds a Lethal Bullet.'); break;
      case 'p-cond': { const p = S.party[Number(btn.dataset.i)], x = btn.dataset.c; p.cond = p.cond.includes(x) ? p.cond.filter((y) => y !== x) : p.cond.concat(x); break; }
      default:
        if (a && a.startsWith('b-fg:')) { const i = Number(a.split(':')[1]); c.fg[i] = clamp(c.fg[i] + d, 0, c.fmax); c.outcome = outcomeOf(c); }
        else if (a && a.startsWith('p-luck:')) { const p = S.party[Number(a.split(':')[1])]; p.luck = clamp(p.luck + d, 0, 9); }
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
    else if (a === 'sc-on' || a === 's-secret' || a === 's-hot' || a === 'pe-on' || a === 'ms-on' || a === 'b-guns' || a === 'b-fight') onAction(e.target);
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
