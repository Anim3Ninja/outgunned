/* The Table Board: shows the shared Heat, any chase and the party's Grit, Luck and Conditions.
   Players can only READ it. The Director's screen writes it. Set data/config.json -> table.url to switch it on
   (see "GM Notes/Table board/SETUP.txt"). With no url, the button never appears. */
(() => {
  'use strict';
  const CO = window.CaseOffice || {};
  const esc = CO.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const PAGE = document.body.classList.contains('board-page');   // board.html: the board on its own page (also used in the Chrome extension)
  const bar = document.querySelector('.toolbar');
  if (!bar && !PAGE) return;

  const FAST = 6000, SLOW = 20000;
  let cfg = null, state = null, seenRev = -1, lastHeat = null, panelOpen = false, timer = 0, busy = false, failed = false, mode = 'board', codeMsg = '';
  const shelf = document.getElementById('nvBoard');   // the top bookshelf on the desk opens the board; the toolbar button is for pages without it

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'sound tb-btn'; btn.hidden = true;
  btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'tablePanel');
  btn.title = 'The table board: the Heat, any chase, and the party';
  btn.innerHTML = '\u2696 <span>board</span><i class="tb-dot"></i>';
  const anchor = document.getElementById('notesBtn');
  if (bar) bar.insertBefore(btn, anchor || null);
  const label = btn.querySelector('span');

  const panel = document.createElement('div');
  panel.className = 'tb-panel'; panel.id = 'tablePanel'; panel.hidden = true;
  panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'The table board');
  if (shelf) panel.classList.add('tb-center');
  if (PAGE) panel.classList.add('tb-page');
  document.body.appendChild(panel);
  const mark = (on) => { btn.classList.toggle('fresh', on); if (shelf) shelf.classList.toggle('fresh', on); };

  const pips = (n, total, extra) => {
    let h = '';
    for (let i = 1; i <= total; i++) h += `<span class="tb-pip ${i <= n ? 'on' : ''} ${extra ? extra(i) : ''}"></span>`;
    return `<div class="tb-pips">${h}</div>`;
  };
  const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };

  /* ---- plain-English help, kept short, with nothing that gives away what is coming ---- */
  const HELP = {
    heat: ['What does the Heat mean?', `<p><b>Heat is the pressure closing in on you</b>: pursuers, the clock, suspicion, bad luck. It starts at the number of Adventurers at the table, and in a story like this it mostly climbs.</p>
      <p><b>It goes up when:</b> a Point of No Return ends, someone is left behind (a Sad Goodbye), you dawdle or stretch out a Camp (It\u2019s Late), you are Caught, or you lose a Run. The Director can also raise it for a mistake that deserves some weight.</p>
      <p><b>What it does:</b> nothing at all until it reaches a star. At 6, 9 and 12 the Director earns a <b>Heat Point</b>, to spend at once or save. A Heat Point buys a complication: an enemy who was ready for you, a fight where nobody can use Feats, a trap that catches up with you, or a deadlier Death Roulette. The Director does not say how many they are holding.</p>
      <p><b>The ladder:</b></p>
      <ul class="tb-ladder">%LADDER%</ul>`],
    grit: ['What do Grit, Luck and Conditions mean?', `<p><b>Grit</b> is how much punishment you can take. When you lose Grit, boxes are marked from the left. It is only lost on <i>Dangerous</i> rolls (running, fighting, being shot at, dodging traps).</p>
      <ul><li><b>Bad Box (the 8th, gold edge):</b> marking it gives you a Condition.</li>
      <li><b>Hot Box (the 12th, red edge):</b> marking it gives you 2 Luck on the spot. Your Grit is then full, so the next failed Dangerous Roll sends you to the Death Roulette.</li></ul>
      <p>Grit comes back at Camp, after a good night\u2019s sleep, or when the Director calls a breather.</p>
      <p><b>Luck</b> is a small pool you can spend, most often for an extra die on a roll that matters. Everyone starts with one.</p>
      <p><b>Conditions</b> are lasting effects, each costing you a die until you recover:</p>
      <ul><li><b>Tired:</b> no penalty, but one step nearer Broken.</li><li><b>Hurt:</b> Brawn rolls.</li><li><b>Nervous:</b> Nerves rolls.</li><li><b>Like a Fool:</b> Smooth rolls.</li><li><b>Distracted:</b> Focus rolls.</li><li><b>Scared:</b> Crime rolls.</li><li><b>Broken:</b> every roll, on top of the others.</li></ul>
      <p>Less common: <b>Relaxed</b> (good: it soaks up the next Condition), <b>Poisoned</b> (a coin flip each turn, heads loses 1 Grit), <b>Stunned</b> (no Luck for +1 or Feats), <b>Frozen</b> (a worse touch on steady-hand rolls) and <b>Weak</b> (no Free Re-rolls). You can hold three Conditions; a fourth makes you Broken.</p>`]
  };
  const CHASE_HELP = {
    run: 'A Run: every turn each of you makes a Dangerous Reaction Roll. Fail to score at least a Basic after the first turn and you fall behind unless a friend helps. If you lose no Grit you have found an opening: use it to help a friend or to make the next turn easier. Lose all your Grit before it ends and you are caught, not killed.',
    dash: 'A short dash: two successes in a row and you are clear. Two failures in a row and they have you.',
    extended: 'Slipping away: the group needs enough successes before too many failures. One slip can spoil it for everybody, so help each other.',
    timed: 'An escape against the clock: collect enough successes before the turns run out.'
  };
  const openHelp = new Set();
  try { if (!localStorage.getItem('tbHelpSeen')) openHelp.add('heat'); } catch (e) {}
  function help(key, html) {
    const h = HELP[key];
    return `<details class="tb-help" data-k="${key}" ${openHelp.has(key) ? 'open' : ''}><summary>${h[0]}</summary><div class="tb-helpbody">${html || h[1]}</div></details>`;
  }
  const LADDER = [
    ['Building', 'Below 6', (n) => n < 6, 'No Heat Points yet, but every rise is a warning.'],
    ['\u2605 First Heat Point', '6', (n) => n === 6, 'The Director has earned a Heat Point.'],
    ['Climbing', '7 and 8', (n) => n === 7 || n === 8, 'Heat Points can be spent at once or saved for later.'],
    ['\u2605 Second Heat Point', '9', (n) => n === 9, 'Another Heat Point for the Director.'],
    ['Boiling', '10 and 11', (n) => n === 10 || n === 11, 'Very little room left.'],
    ['\u2605 Third Heat Point', '12', (n) => n >= 12, 'The top of the clock. The pressure is at its worst.']
  ];
  const tierOf = (n) => LADDER.find((t) => t[2](n)) || LADDER[0];

  function heatBlock(s) {
    const h = s.heat || {}, n = num(h.n, 0, 30, 4);
    const total = Math.max(12, n);
    let g = '';
    for (let i = 1; i <= total; i++) {
      const pt = i === 6 || i === 9 || i === 12;
      g += `<span class="tb-pip ${i <= n ? 'on' : ''} ${pt ? 'pt' : ''}">${pt ? '\u2605' : ''}</span>`;
    }
    const t = tierOf(n);
    const ladder = LADDER.map((r) => `<li class="${r[2](n) ? 'now' : ''}"><b>${r[1]}: ${r[0]}.</b> ${r[3]}</li>`).join('');
    return `<div class="tb-sec"><div class="tb-lab"><span>Heat</span><span>${esc(t[0].replace('\u2605 ', ''))}</span></div>
      <div class="tb-big">${n}<small>${esc(t[3])}</small></div>
      <div class="tb-pips" style="margin-top:7px">${g}</div>
      <div class="tb-note">At each star (6, 9, 12) the Director earns a Heat Point to spend on a complication.</div>
      ${help('heat', HELP.heat[1].replace('%LADDER%', ladder))}</div>`;
  }

  function noticeBlock(s) {
    const list = (Array.isArray(s.notices) ? s.notices : []).filter((x) => x && x.text).slice(0, 5);
    if (!list.length) return '';
    const rows = list.map((x) => {
      const d = new Date(x.t), tm = isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `<li><span class="tb-nt-t">${esc(tm)}</span><span>${esc(String(x.text).slice(0, 200))}</span></li>`;
    }).join('');
    return `<div class="tb-sec tb-notices"><div class="tb-lab"><span>\u2709 From the Director</span></div><ul>${rows}</ul></div>`;
  }
  function whereBlock(s) {
    const w = s.scene;
    if (!w || !w.on || !String(w.text || '').trim()) return '';
    return `<div class="tb-sec tb-where"><div class="tb-lab"><span>Where we are</span></div><div class="tb-where-t">${esc(String(w.text).slice(0, 60))}</div></div>`;
  }

  function chaseBlock(c) {
    if (!c || !c.kind) return '';
    const nm = esc(c.name || 'The chase');
    let body = '';
    if (c.kind === 'run') {
      const t = num(c.turn, 1, 20, 1), tot = num(c.total, 1, 20, 5);
      body = `<div class="row"><span>${c.showTotal ? 'Turn ' + t + ' of ' + tot : 'Turn ' + t}</span>${c.showTotal ? pips(t, tot, () => 'lg') : ''}</div>`;
      const f = (c.fallen || []).filter(Boolean);
      body += f.length ? `<div class="tb-note">Fallen behind: ${f.map(esc).join(', ')}</div>` : '';
    } else if (c.kind === 'dash') {
      body = `<div class="row"><span>Two clean rolls in a row to get clear</span>${pips(num(c.ok, 0, 2, 0), 2, () => 'good lg')}</div>
        <div class="row"><span>Two slips in a row and they have you</span>${pips(num(c.bad, 0, 2, 0), 2, () => 'lg')}</div>`;
    } else if (c.kind === 'extended') {
      const need = num(c.need, 1, 12, 3), lim = num(c.limit, 1, 12, 3);
      body = `<div class="row"><span>Successes ${num(c.got, 0, 12, 0)} of ${need}</span>${pips(num(c.got, 0, need, 0), need, () => 'good lg')}</div>
        <div class="row"><span>Failures ${num(c.fails, 0, 12, 0)} of ${lim}</span>${pips(num(c.fails, 0, lim, 0), lim, () => 'lg')}</div>`;
    } else if (c.kind === 'timed') {
      const need = num(c.need, 1, 12, 3), tot = num(c.turns, 1, 20, 5), t = num(c.turn, 0, tot, 0);
      body = `<div class="row"><span>Successes ${num(c.got, 0, 12, 0)} of ${need}</span>${pips(num(c.got, 0, need, 0), need, () => 'good lg')}</div>
        <div class="row"><span>Turn ${t} of ${tot}</span>${pips(t, tot, () => 'lg')}</div>`;
    }
    let out = '';
    if (c.outcome === 'clear') out = '<div class="tb-out clear">You are clear</div>';
    else if (c.outcome === 'caught') out = '<div class="tb-out caught">They have you</div>';
    const how = CHASE_HELP[c.kind] ? `<div class="tb-note">${CHASE_HELP[c.kind]}</div>` : '';
    return `<div class="tb-sec"><div class="tb-chase"><h4>\u2756 ${nm}</h4>${body}${out}${how}</div></div>`;
  }

  function partyBlock(s) {
    const p = Array.isArray(s.party) ? s.party : [];
    if (!p.length) return '<div class="tb-sec"><div class="tb-note">The Director has not set the party yet.</div></div>';
    const rows = p.map((c) => {
      const grit = num(c.grit, 0, 12, 0), luck = num(c.luck, 0, 9, 1);
      const cond = (c.cond || []).map((x) => `<span class="tb-chip">${esc(x)}</span>`).join('');
      let g = '';
      for (let i = 1; i <= 12; i++) g += `<span class="tb-pip ${i <= grit ? 'on' : ''} ${i === 8 ? 'bad' : ''} ${i === 12 ? 'hotbox' : ''}" ${i === 8 ? 'title="Bad Box"' : i === 12 ? 'title="Hot Box"' : ''}></span>`;
      return `<div class="tb-pc"><div class="nm"><span>${esc(c.name || c.slug)}</span><em>Luck ${'\u2726'.repeat(luck) || '0'}</em></div>
        <div class="tb-pips">${g}</div>${cond ? `<div class="tb-chips">${cond}</div>` : ''}</div>`;
    }).join('');
    return `<div class="tb-sec"><div class="tb-lab"><span>The party</span><span>Grit boxes marked</span></div>${rows}<div class="tb-note">Red boxes are marked. The gold-edged 8th is the Bad Box and the red-edged 12th is the Hot Box.</div>${help('grit')}</div>`;
  }

  function when(s) {
    if (!s || !s.t) return '';
    const d = new Date(s.t); if (isNaN(d)) return '';
    return 'Updated ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function render() {
    if (mode === 'code') return;
    if (!state) { panel.innerHTML = `<div class="tb-head"><span>The table board</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div><div class="tb-note ${failed ? 'tb-err' : ''}">${failed ? 'The board could not be reached. Trying again.' : 'Reading the board\u2026'}</div>`; return; }
    panel.innerHTML = `<div class="tb-head"><span>The table board</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div>
      ${noticeBlock(state)}${whereBlock(state)}${heatBlock(state)}${chaseBlock(state.chase)}${partyBlock(state)}
      <div class="tb-foot"><span class="${failed ? 'tb-err' : ''}">${failed ? 'Connection lost. Showing the last news.' : esc(when(state))}</span><button type="button" data-a="refresh">refresh</button></div>
      <div class="tb-dirbar"><button type="button" class="tb-dirbtn" data-a="director">Director</button></div>`;
  }

  function renderCode() {
    panel.innerHTML = `<div class="tb-head"><span>Director</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div>
      <form class="tb-code" autocomplete="off"><label for="tbCode" class="tb-note">Enter the Director code to open the Director\u2019s screen.</label>
        <input id="tbCode" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Director code">
        <div class="tb-codebtns"><button type="submit" class="tb-dirbtn">Open</button><button type="button" data-a="back">Back to the board</button></div>
        <div class="tb-note tb-err" role="status" id="tbCodeMsg">${esc(codeMsg)}</div></form>`;
    const i = panel.querySelector('#tbCode'); if (i) setTimeout(() => i.focus(), 30);
  }

  function summary() {
    const n = num(state && state.heat && state.heat.n, 0, 30, 4);
    const chase = state && state.chase && state.chase.kind && !state.chase.outcome;
    label.textContent = 'heat ' + n + (chase ? ' \u00b7 chase' : '');
    btn.classList.toggle('hot', !!chase);
  }

  async function poll() {
    clearTimeout(timer);
    if (busy) return; busy = true;
    try {
      if (!document.hidden) {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
        try {
          const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&_=' + Date.now();
          const r = await fetch(u, { signal: ctl.signal });
          const j = await r.json();
          if (!j || !j.ok || !j.state) throw new Error('bad');
          failed = false;
          const s = j.state, heat = num(s.heat && s.heat.n, 0, 30, 4);
          const changed = s.rev !== seenRev;
          state = s; summary();
          if (changed && seenRev !== -1 && !panelOpen) mark(true);
          if (lastHeat != null && heat > lastHeat && !panelOpen) mark(true);
          lastHeat = heat; seenRev = s.rev;
          if (changed || panelOpen) render();
        } finally { clearTimeout(t); }
      }
    } catch (e) { failed = true; if (panelOpen) render(); }
    busy = false;
    timer = setTimeout(poll, panelOpen ? FAST : SLOW);
  }

  function setOpen(on) {
    panelOpen = on; panel.hidden = !on; btn.setAttribute('aria-expanded', String(on));
    if (!on) { mode = 'board'; codeMsg = ''; }
    if (on) { mark(false); render(); poll(); }
  }
  panel.addEventListener('toggle', (e) => {
    const d = e.target; if (!d || !d.classList || !d.classList.contains('tb-help')) return;
    if (d.open) openHelp.add(d.dataset.k); else openHelp.delete(d.dataset.k);
    try { localStorage.setItem('tbHelpSeen', '1'); } catch (x) {}
  }, true);
  btn.addEventListener('click', () => setOpen(!panelOpen));
  if (shelf) shelf.addEventListener('click', () => setOpen(!panelOpen));
  panel.addEventListener('click', (e) => {
    if (e.target.closest('.tb-x')) setOpen(false);
    else if (e.target.closest('[data-a="refresh"]')) poll();
    else if (e.target.closest('[data-a="director"]')) { mode = 'code'; codeMsg = ''; renderCode(); }
    else if (e.target.closest('[data-a="back"]')) { mode = 'board'; codeMsg = ''; render(); }
  });

  /* ---- the Director button: checks the code by decrypting the Director data, exactly as the Director's screen does.
     A wrong code opens nothing. The code is never stored; only the derived key is kept for this browser tab. ---- */
  const unb64 = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
  async function codeOk(code) {
    if (!(window.crypto && crypto.subtle)) throw new Error('nocrypto');
    const j = await (await fetch('data/table-key.json', { cache: 'no-cache' })).json();
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const raw = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(j.salt), iterations: j.iter }, base, 256));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, key, unb64(j.ct));   // throws if the code is wrong
    let s = ''; raw.forEach((b) => { s += String.fromCharCode(b); });
    try { sessionStorage.setItem('directorKey', JSON.stringify(btoa(s))); } catch {}
  }
  let dirWrap = null, tries = 0;
  function dirVisible() { return dirWrap && !dirWrap.hidden; }
  function openDirector() {
    if (!dirWrap) {
      dirWrap = document.createElement('div'); dirWrap.className = 'tb-dir';
      dirWrap.innerHTML = '<button type="button" class="tb-dir-x" aria-label="Hide the Director\u2019s screen">\u00d7</button><iframe title="The Director\u2019s screen" src="director.html?embed=1"></iframe>';
      dirWrap.querySelector('.tb-dir-x').addEventListener('click', () => { dirWrap.hidden = true; });
      document.body.appendChild(dirWrap);
    }
    dirWrap.hidden = false; setOpen(false);
  }
  panel.addEventListener('submit', async (e) => {
    const f = e.target.closest('.tb-code'); if (!f) return;
    e.preventDefault();
    const inp = f.querySelector('#tbCode'), msg = f.querySelector('#tbCodeMsg'), code = inp.value;
    if (!code) return;
    msg.textContent = 'Checking\u2026'; inp.disabled = true;
    try {
      if (tries >= 3) await new Promise((r) => setTimeout(r, Math.min(4000, 800 * (tries - 2))));
      await codeOk(code);
      tries = 0; inp.value = ''; openDirector();
    } catch (err) {
      tries++; inp.disabled = false; inp.value = '';
      codeMsg = err && err.message === 'nocrypto' ? 'This browser cannot check the code here. Try the secure (https) address.' : 'That is not the Director code.';
      msg.textContent = codeMsg; inp.focus();
    }
  });
  window.addEventListener('message', (e) => {
    if (e.origin === location.origin && e.data === 'director-lock' && dirWrap) { dirWrap.remove(); dirWrap = null; }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (dirVisible()) dirWrap.hidden = true; else if (panelOpen) setOpen(false);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg) poll(); });

  fetch('data/config.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((c) => {
    const t = (c && c.table) || {};
    if (!String(t.url || '').trim()) return;
    cfg = { url: String(t.url).trim(), tableWord: t.tableWord || '' };
    btn.hidden = !!shelf; label.textContent = 'board';
    if (shelf) shelf.hidden = false;
    if (PAGE) setOpen(true); else poll();
  }).then(() => { if (PAGE && !cfg) { panel.hidden = false; panel.innerHTML = '<div class="tb-head"><span>The table board</span></div><div class="tb-note">The board has not been switched on yet.</div>'; } });
})();
