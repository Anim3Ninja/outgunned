/* The Table Board: shows the shared Heat, any chase and the party's Grit, Luck and Conditions.
   Players can only READ it. The Director's screen writes it. Set data/config.json -> table.url to switch it on
   (see "GM Notes/Table board/SETUP.txt"). With no url, the button never appears. */
(() => {
  'use strict';
  const CO = window.CaseOffice;
  if (!CO) return;
  const { esc } = CO;
  const bar = document.querySelector('.toolbar');
  if (!bar) return;

  const FAST = 6000, SLOW = 20000;
  let cfg = null, state = null, seenRev = -1, lastHeat = null, panelOpen = false, timer = 0, busy = false, failed = false;

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'sound tb-btn'; btn.hidden = true;
  btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'tablePanel');
  btn.title = 'The table board: the Heat, any chase, and the party';
  btn.innerHTML = '\u2696 <span>board</span><i class="tb-dot"></i>';
  const anchor = document.getElementById('notesBtn');
  bar.insertBefore(btn, anchor || null);
  const label = btn.querySelector('span');

  const panel = document.createElement('div');
  panel.className = 'tb-panel'; panel.id = 'tablePanel'; panel.hidden = true;
  panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'The table board');
  document.body.appendChild(panel);

  const pips = (n, total, extra) => {
    let h = '';
    for (let i = 1; i <= total; i++) h += `<span class="tb-pip ${i <= n ? 'on' : ''} ${extra ? extra(i) : ''}"></span>`;
    return `<div class="tb-pips">${h}</div>`;
  };
  const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };

  function heatBlock(s) {
    const h = s.heat || {}, n = num(h.n, 0, 30, 4), pts = num(h.points, 0, 9, 0);
    const total = Math.max(12, n);
    let g = '';
    for (let i = 1; i <= total; i++) {
      const pt = i === 6 || i === 9 || i === 12;
      g += `<span class="tb-pip ${i <= n ? 'on' : ''} ${pt ? 'pt' : ''}">${pt ? '\u2605' : ''}</span>`;
    }
    return `<div class="tb-sec"><div class="tb-lab"><span>Heat</span><span>Heat Points banked: ${pts}</span></div>
      <div class="tb-big">${n}<small>on the Heat track</small></div>
      <div class="tb-pips" style="margin-top:7px">${g}</div>
      <div class="tb-note">A star marks a rung where the party earns a Heat Point.</div></div>`;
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
    return `<div class="tb-sec"><div class="tb-chase"><h4>\u2756 ${nm}</h4>${body}${out}</div></div>`;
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
    return `<div class="tb-sec"><div class="tb-lab"><span>The party</span><span>Grit marked</span></div>${rows}</div>`;
  }

  function when(s) {
    if (!s || !s.t) return '';
    const d = new Date(s.t); if (isNaN(d)) return '';
    return 'Updated ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function render() {
    if (!state) { panel.innerHTML = `<div class="tb-head"><span>The table board</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div><div class="tb-note ${failed ? 'tb-err' : ''}">${failed ? 'The board could not be reached. Trying again.' : 'Reading the board\u2026'}</div>`; return; }
    panel.innerHTML = `<div class="tb-head"><span>The table board</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div>
      ${heatBlock(state)}${chaseBlock(state.chase)}${partyBlock(state)}
      <div class="tb-foot"><span class="${failed ? 'tb-err' : ''}">${failed ? 'Connection lost. Showing the last news.' : esc(when(state))}</span><button type="button" data-a="refresh">refresh</button></div>`;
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
          if (changed && seenRev !== -1 && !panelOpen) btn.classList.add('fresh');
          if (lastHeat != null && heat > lastHeat && !panelOpen) btn.classList.add('fresh');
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
    if (on) { btn.classList.remove('fresh'); render(); poll(); }
  }
  btn.addEventListener('click', () => setOpen(!panelOpen));
  panel.addEventListener('click', (e) => {
    if (e.target.closest('.tb-x')) setOpen(false);
    else if (e.target.closest('[data-a="refresh"]')) poll();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panelOpen) setOpen(false); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg) poll(); });

  fetch('data/config.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((c) => {
    const t = (c && c.table) || {};
    if (!String(t.url || '').trim()) return;
    cfg = { url: String(t.url).trim(), tableWord: t.tableWord || '' };
    btn.hidden = false; label.textContent = 'board';
    poll();
  });
})();
