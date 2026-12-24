/* Extras for the Case Office: dice, casting book, strong room door, basket, coat stand, case files, notebook, session date.
   Uses the small API that app.js exposes as window.CaseOffice. */
(() => {
  'use strict';
  const CO = window.CaseOffice;
  if (!CO) return;
  const { $, $$, el, esc, pick, pt, tick, toast, actx, fetchText, openView, closeTop, openDrawer, reduced } = CO;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const loadJson = (u) => fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cfgP = loadJson('data/config.json').then((c) => c || {});
  let sessionInfo = null;
  loadJson('data/session.json').then((s) => { sessionInfo = s; });

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch {}
    try { const ta = el('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; }
  }

  /* ====================================================================
     DICE  (Outgunned Adventure: pool of 2 to 9 d6, look for matching faces)
     ==================================================================== */
  const FACE = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const TIER = [null, { n: 'Basic Success', c: 'basic' }, { n: 'Critical Success', c: 'crit' }, { n: 'Extreme Success', c: 'extreme' }, { n: 'Impossible Success', c: 'impossible' }, { n: 'Jackpot!', c: 'jackpot' }];
  const NUMW = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const lvl = (size) => Math.min(size, 6) - 1; // 2 = Basic(1) ... 5 = Impossible(4), 6+ = Jackpot(5)
  const DIFFS = [['', 'Not set'], ['b', 'Basic'], ['c', 'Critical'], ['e', 'Extreme'], ['i', 'Impossible'], ['bb', 'Double Basic'], ['cc', 'Double Critical'], ['ee', 'Double Extreme']];

  function setsOf(dice, dead) {
    const by = {};
    dice.forEach((v, i) => { if (dead && dead.has(i)) return; (by[v] = by[v] || []).push(i); });
    return Object.entries(by).filter(([, a]) => a.length >= 2)
      .map(([f, a]) => ({ face: +f, size: a.length, idx: a }))
      .sort((a, b) => b.size - a.size || b.face - a.face);
  }
  const sig = (sets) => sets.map((s) => s.size).sort((a, b) => a - b).join(',');
  const plural = (n) => n.replace(/Success$/, 'Successes');

  // Does this roll beat the difficulty? Three of a lower success can be combined into one of the next level up.
  function evaluate(sets, key) {
    const L = { b: 1, c: 2, e: 3, i: 4 }[key[0]], need = key.length;
    const c = [0, 0, 0, 0, 0, 0]; sets.forEach((s) => { c[lvl(s.size)]++; });
    let combined = false;
    for (let l = 1; l < L; l++) { const k = Math.floor(c[l] / 3); if (k) { c[l + 1] += k; combined = true; } }
    let units = 0; for (let l = L; l <= 5; l++) units += c[l] * Math.pow(3, l - L);
    return { ok: units >= need, units, need, combined, L };
  }

  function dieEl(v) {
    const d = el('span', 'die'); d.dataset.v = v; d.setAttribute('role', 'img'); d.setAttribute('aria-label', 'die showing ' + v);
    for (let i = 1; i <= 9; i++) d.appendChild(el('i', FACE[v].includes(i) ? 'on' : ''));
    return d;
  }
  function setFace(d, v) { d.dataset.v = v; d.setAttribute('aria-label', 'die showing ' + v); $$('i', d).forEach((p, i) => p.classList.toggle('on', FACE[v].includes(i + 1))); }
  const d6 = () => 1 + Math.floor(Math.random() * 6);

  function openDice(from) {
    const saved = store.get('caseOfficeDice', {});
    const S = { n: clamp(+saved.n || 6, 2, 9), free: !!saved.free, diff: saved.diff || '', a: +saved.a || 2, s: saved.s == null ? 1 : +saved.s, m: +saved.m || 0, phase: 'idle', dice: [], dead: new Set(), canAllIn: false, msg: '', busy: false, lastSets: [] };
    const save = () => store.set('caseOfficeDice', { n: S.n, free: S.free, diff: S.diff, a: S.a, s: S.s, m: S.m });
    const card = el('div', 'card dice-card');
    card.innerHTML = `<button class="x" aria-label="Close the dice">×</button><div class="dice-in">
      <h2>The Dice</h2>
      <p class="dsub">Roll a pool of six-sided dice and look for matching faces. Two alike is a Basic Success, three Critical, four Extreme, five Impossible, six or more a Jackpot.</p>
      <div class="dpool"><div class="stepper"><button class="dbtn sq" data-d="-1" aria-label="One fewer die">−</button><b aria-live="polite"></b><button class="dbtn sq" data-d="1" aria-label="One more die">+</button><span class="lbl">dice (2 to 9)</span></div></div>
      <details class="dbuild"><summary>Work it out from Attribute + Skill</summary><div class="build">
        <label>Attribute <select data-k="a"><option>1</option><option>2</option><option>3</option></select></label>
        <label>Skill <select data-k="s"><option>0</option><option>1</option><option>2</option><option>3</option></select></label>
        <label>Bonus or penalty <select data-k="m">${[-2, -1, 0, 1, 2, 3].map((v) => `<option value="${v}">${v > 0 ? '+' + v : v}</option>`).join('')}</select></label>
        <span class="bsum"></span></div></details>
      <div class="opts"><label><input type="checkbox" class="free"> I have a Free Re-roll (from a Feat)</label>
        <label>Difficulty (if the Director tells you) <select class="diff">${DIFFS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label></div>
      <div class="dice-tray" aria-live="polite"></div>
      <div class="dresult" aria-live="polite"></div>
      <div class="dactions"></div>
      <p class="dnote"></p>${window.ruleRef ? window.ruleRef(['dice', 'threeone', 'reroll', 'extra', 'difficulty', 'skills']) : ''}</div>`;
    const cnt = $('.stepper b', card), tray = $('.dice-tray', card), res = $('.dresult', card), act = $('.dactions', card), note = $('.dnote', card);
    const free = $('.free', card), diff = $('.diff', card), bsum = $('.bsum', card);
    free.checked = S.free; diff.value = S.diff;
    $$('.build select', card).forEach((sel) => { sel.value = String(S[sel.dataset.k]); });

    const reset = () => { S.phase = 'idle'; S.dice = []; S.dead = new Set(); S.canAllIn = false; S.msg = ''; S.lastSets = []; };
    const sets = () => setsOf(S.dice, S.dead);

    function trayHtml() {
      tray.innerHTML = '';
      if (!S.dice.length) { tray.appendChild(el('span', 'ph', `${S.n} dice, ready when you are.`)); return; }
      const ss = sets();
      S.dice.forEach((v, i) => {
        const d = dieEl(v); d.dataset.i = i;
        const g = ss.findIndex((s) => s.idx.includes(i));
        if (S.dead.has(i)) d.classList.add('dead'); else if (g >= 0) d.classList.add('g' + Math.min(g, 3)); else if (ss.length) d.classList.add('loose');
        tray.appendChild(d);
      });
    }

    function verdictHtml(ss) {
      if (!S.diff) return '';
      const ev = evaluate(ss, S.diff), name = DIFFS.find((d) => d[0] === S.diff)[1];
      if (S.phase === 'idle') return '';
      if (ev.ok) {
        let extra = '';
        const best = ss.length ? lvl(ss[0].size) : 0;
        if (S.diff.length === 1 && best > ev.L) extra += ' You beat the difficulty: the Director can grant a better outcome than you asked for, or an important advantage.';
        if (ev.units > ev.need) extra += ' Spare successes can buy extra actions (Basic = Quick, Critical = Full, Extreme = Cool) or be passed to a friend who is failing the same task.';
        if (ev.combined) extra += ' (Three lower successes were combined into one.)';
        return `<p class="verdict"><b class="pass">PASSED</b> a ${esc(name)} roll.${esc(extra)}</p>`;
      }
      return `<p class="verdict"><b class="fail">FAILED</b> a ${esc(name)} roll.${ss.length ? ' You scored a lower success, so you can try to mitigate the consequences.' : ''}</p>`;
    }

    function resultHtml() {
      if (S.phase === 'idle') return `<p class="more dim">Roll the dice to see what you get. The pool is ${S.n} dice.</p>`;
      const ss = sets();
      let h = '';
      if (!ss.length) {
        h += `<p class="tier none">No success</p><p class="more">No two dice match. “A straight is just a beautiful failure.”</p>`;
      } else {
        const top = ss[0], t = TIER[lvl(top.size)];
        h += `<p class="tier ${t.c}">${esc(t.n)}</p><p class="more">${cap(NUMW[top.size])} ${top.face}s${top.size >= 6 ? '. You become the Director for a turn: describe how your sensational action takes care of the situation.' : '.'}</p>`;
        ss.slice(1).forEach((s) => { h += `<p class="more">Also a ${TIER[lvl(s.size)].n}: ${NUMW[s.size]} ${s.face}s.</p>`; });
        const c = [0, 0, 0, 0, 0, 0]; ss.forEach((s) => { c[lvl(s.size)]++; });
        for (let l = 1; l <= 3; l++) if (c[l] >= 3) h += `<p class="more dim">Three ${plural(TIER[l].n)} are worth one ${TIER[l + 1].n}.</p>`;
      }
      if (S.msg) h += `<p class="more dim">${esc(S.msg)}</p>`;
      h += verdictHtml(ss);
      return h;
    }

    function actionsHtml() {
      act.innerHTML = '';
      const add = (txt, cls, fn, dis) => { const b = el('button', 'dbtn ' + (cls || ''), esc(txt)); b.type = 'button'; if (dis || S.busy) b.disabled = true; b.addEventListener('click', fn); act.appendChild(b); return b; };
      const ss = sets();
      const loose = S.dice.length - ss.reduce((n, s) => n + s.size, 0);
      if (S.phase === 'idle') { add('Roll', 'big', () => doRoll()); note.innerHTML = ''; return; }
      if (S.phase === 'choose') {
        res.insertAdjacentHTML('beforeend', '<p class="more">That was no improvement, so you lose one of your successes. Which one do you give up?</p>');
        const box = el('div', 'losepick');
        ss.forEach((s, i) => { const b = el('button', 'dbtn red', `Give up the ${TIER[lvl(s.size)].n} (${NUMW[s.size]} ${s.face}s)`); b.type = 'button'; b.addEventListener('click', () => { s.idx.forEach((k) => S.dead.add(k)); S.phase = 'done'; S.msg = `You gave up the ${TIER[lvl(s.size)].n}.`; paint(); }); box.appendChild(b); });
        act.appendChild(box); note.innerHTML = ''; return;
      }
      if (S.phase === 'rolled') {
        const canRe = ss.length > 0 || S.free;
        const dw = loose === 1 ? 'die' : 'dice';
        add(S.free ? `Free Re-roll (${loose} ${dw})` : `Re-roll the ${loose} loose ${dw}`, '', () => doReroll(false), !canRe || loose < 1);
        add('Keep this result', 'ghost', () => { S.phase = 'done'; paint(); });
        note.innerHTML = !canRe ? 'You need at least one success to Re-roll (a Free Re-roll works even with none).'
          : S.free ? 'A <b>Free Re-roll</b> never costs you a success.'
          : 'A Re-roll rolls again every die that is <b>not</b> part of a success. If the result is not better, you lose one success of your choice.';
      } else if (S.phase === 'rerolled') {
        if (S.canAllIn && loose > 0) add(`Go ALL IN (${loose} ${loose === 1 ? 'die' : 'dice'})`, 'red', () => doReroll(true));
        add('Keep this result', 'ghost', () => { S.phase = 'done'; paint(); });
        note.innerHTML = S.canAllIn ? '<b>All In</b> rolls every die not in a success once more. Better result: great. Otherwise you lose <b>all</b> your successes.' : '';
      } else { note.innerHTML = ''; }
      if (S.phase !== 'idle') add('New roll', 'ghost', () => { reset(); paint(); });
    }

    function paint() {
      cnt.textContent = S.n; $('[data-d="-1"]', card).disabled = S.n <= 2; $('[data-d="1"]', card).disabled = S.n >= 9;
      const tot = S.a + S.s + S.m; bsum.textContent = `= ${tot} → ${clamp(tot, 2, 9)} dice` + (tot !== clamp(tot, 2, 9) ? ' (you can never roll fewer than 2 or more than 9)' : '');
      free.disabled = S.phase !== 'idle';
      trayHtml(); res.innerHTML = resultHtml(); actionsHtml();
    }

    async function tumble(indices) {
      S.busy = true; actionsHtml();
      const els = indices.map((i) => $(`.die[data-i="${i}"]`, tray)).filter(Boolean);
      els.forEach((d) => { d.classList.remove('g0', 'g1', 'g2', 'g3', 'loose'); d.classList.add('tumble'); });
      const rounds = reduced ? 0 : 9;
      for (let r = 0; r < rounds; r++) { els.forEach((d) => setFace(d, d6())); if (r % 2 === 0) tick(Math.random() < .3); await sleep(75); }
      indices.forEach((i, k) => { S.dice[i] = d6(); });
      els.forEach((d) => d.classList.remove('tumble'));
      S.busy = false;
    }

    async function doRoll() {
      if (S.busy) return;
      reset(); S.dice = Array.from({ length: S.n }, () => 1); S.phase = 'rolled'; S.free = free.checked; save();
      trayHtml(); res.innerHTML = '<p class="more dim">Rolling…</p>';
      await tumble(S.dice.map((_, i) => i));
      paint();
    }

    async function doReroll(allIn) {
      if (S.busy) return;
      const before = sets(), keep = new Set(before.flatMap((s) => s.idx));
      const idx = S.dice.map((_, i) => i).filter((i) => !keep.has(i));
      if (!idx.length) return;
      res.innerHTML = '<p class="more dim">Rolling…</p>';
      await tumble(idx);
      const after = sets(), better = sig(after) !== sig(before);
      if (allIn) {
        if (better) { S.phase = 'done'; S.msg = 'All in, and it paid off: a better result.'; }
        else { before.forEach((s) => s.idx.forEach((k) => S.dead.add(k))); S.phase = 'done'; S.msg = 'All in… and no better. You lose every success.'; }
      } else if (better) {
        S.phase = 'rerolled'; S.canAllIn = true; S.msg = 'A better result.';
      } else if (S.free) {
        S.phase = 'rerolled'; S.canAllIn = false; S.msg = 'No improvement, but a Free Re-roll costs you nothing.';
      } else if (after.length >= 2) {
        S.phase = 'choose'; S.msg = '';
      } else {
        after.forEach((s) => s.idx.forEach((k) => S.dead.add(k))); S.phase = 'done'; S.msg = after.length ? 'No improvement, so you lose your only success.' : 'No success, nothing to lose.';
      }
      paint();
    }

    card.addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]'); if (!b || S.busy) return;
      S.n = clamp(S.n + +b.dataset.d, 2, 9); reset(); save(); paint();
    });
    $$('.build select', card).forEach((sel) => sel.addEventListener('change', () => {
      S[sel.dataset.k] = +sel.value; S.n = clamp(S.a + S.s + S.m, 2, 9); reset(); save(); paint();
    }));
    free.addEventListener('change', () => { S.free = free.checked; save(); });
    diff.addEventListener('change', () => { S.diff = diff.value; save(); res.innerHTML = resultHtml(); actionsHtml(); });
    reset(); paint();
    openView({ from, card, rot: -3 });
  }
  $('#dicePen').addEventListener('click', (e) => { tick(true); openDice(e.currentTarget); });

  /* ====================================================================
     THE CASTING BOOK
     ==================================================================== */
  const MINE = 'caseOfficeCasting';
  const castApi = async (cfg, params) => {
    const u = String((cfg.casting && cfg.casting.url) || '').trim();
    const q = new URLSearchParams(params); if (cfg.casting && cfg.casting.tableWord) q.set('key', cfg.casting.tableWord);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try { const r = await fetch(u + (u.includes('?') ? '&' : '?') + q.toString(), { signal: ctl.signal }); return await r.json(); }
    finally { clearTimeout(t); }
  };

  /* When a player signs the book, a telegram goes to the Director through the telegraph line (data/config.json -> telegram).
     It is sent quietly in the background: if it fails the signing still stands and the player sees nothing different. */
  async function wireTheDirector(cfg, v, again) {
    try {
      const t = (cfg && cfg.telegram) || {}, url = String(t.url || '').trim(); if (!url) return;
      const nameOf = (slug) => { const c = CO.chars().find((x) => x.slug === slug); return c ? c.name : ''; };
      const parts = [`${v.name} has selected ${nameOf(v.picks[0])} for option 1.`];
      [1, 2].forEach((i) => { const n = nameOf(v.picks[i]); parts.push(n ? `${n} for option ${i + 1}.` : `Nobody for option ${i + 1}.`); });
      if (v.note) parts.push(`Note: ${v.note}`);
      const message = (again ? 'Changed choices. ' : '') + parts.join(' ');
      const payload = { key: t.tableWord || '', kind: 'message', from: 'The Casting Book', player: v.name, fields: { message } };
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 20000);
      try { await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctl.signal }); }
      finally { clearTimeout(tm); }
    } catch (e) { /* the signing has already worked; say nothing */ }
  }

  async function openCasting(from) {
    const cfg = await cfgP, chars = CO.chars();
    const shared = !!String((cfg.casting && cfg.casting.url) || '').trim();
    let mine = store.get(MINE, null) || { name: '', picks: ['', '', ''], note: '', token: '' };
    if (!mine.token) mine.token = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 24);
    let entries = [], castList = [], loadedAt = null, loadErr = '';
    const opts = '<option value="">—</option>' + chars.map((c) => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join('');
    const card = el('div', 'card cast-card');
    card.innerHTML = `<button class="x" aria-label="Close the casting book">×</button>
      <div class="cast-paper"><h2>The Casting Book</h2>
      <p class="csub">Who would you like to play? Sign the book with up to three choices, in order. The Director makes the final call, so name a second and third choice in case someone else wants the same one.</p>
      <span class="cast-mode ${shared ? 'shared' : 'local'}">${shared ? 'Shared: everyone at the table sees this book' : 'Private copy on this device: use “Copy for the Director” to send your picks'}</span>
      <form class="cast-form" autocomplete="off">
        <label class="wide">Your name (as the table knows you)<input name="name" maxlength="24" required></label>
        <label>1st choice<select name="p1" required>${opts}</select></label>
        <label>2nd choice<select name="p2">${opts}</select></label>
        <label>3rd choice<select name="p3">${opts}</select></label>
        <label>A word for the Director (optional)<input name="note" maxlength="140" placeholder="e.g. happy to take whoever is left"></label>
        <div class="cast-actions"><button class="cbtn" type="submit">Sign the book</button><button class="cbtn ghost" type="button" data-a="copy">Copy for the Director</button>${shared ? '<button class="cbtn ghost" type="button" data-a="refresh">Refresh</button>' : ''}<button class="cbtn ghost" type="button" data-a="remove">Remove my entry</button></div>
      </form>
      <p class="cast-msg" role="status">&nbsp;</p>
      <table class="cast-ledger"><thead><tr><th>Character</th><th>Wanted by</th><th>Status</th></tr></thead><tbody></tbody></table>
      <div class="cast-notes"></div><p class="cast-foot"></p></div>`;
    const form = $('form', card), msg = $('.cast-msg', card), body = $('tbody', card), notes = $('.cast-notes', card), foot = $('.cast-foot', card);
    const say = (t, cls) => { msg.textContent = t || ' '; msg.className = 'cast-msg' + (cls ? ' ' + cls : ''); };
    const fill = () => { form.name.value = mine.name || ''; form.p1.value = mine.picks[0] || ''; form.p2.value = mine.picks[1] || ''; form.p3.value = mine.picks[2] || ''; form.note.value = mine.note || ''; };
    fill();

    function myEntries() { return shared ? entries : (mine.name && mine.picks[0] ? [{ name: mine.name, picks: mine.picks, note: mine.note }] : []); }
    function paintLedger() {
      const list = myEntries(), myName = norm(mine.name);
      const castBySlug = {};
      castList.forEach((c) => { const ch = chars.find((x) => [x.slug, x.name, x.short].some((v) => v && norm(v) === norm(c.character))); if (ch && c.player) castBySlug[ch.slug] = c.player; });
      body.innerHTML = '';
      chars.forEach((c) => {
        const wants = []; list.forEach((en) => { const r = en.picks.indexOf(c.slug); if (r >= 0) wants.push({ name: en.name, rank: r + 1, me: norm(en.name) === myName }); });
        wants.sort((a, b) => a.rank - b.rank);
        const firsts = wants.filter((w) => w.rank === 1).length;
        let stamp = ['open', 'Unclaimed'];
        if (castBySlug[c.slug]) stamp = ['cast', 'Cast: ' + castBySlug[c.slug]];
        else if (firsts >= 2) stamp = ['contested', 'Contested'];
        else if (wants.length) stamp = ['wanted', 'Requested'];
        const tr = el('tr');
        tr.innerHTML = `<td><div class="who"><img src="${esc(c.portrait.replace(/portrait\.jpg$/, 'thumb.jpg'))}" alt="" loading="lazy" width="34" height="34" onerror="this.onerror=null;this.src='${esc(c.portrait)}'"><span><b>${esc(c.name)}</b><small>${esc(c.role || '')}</small></span></div></td>
          <td class="names">${wants.length ? wants.map((w) => `<span class="${w.me ? 'me' : ''}">${esc(w.name)}<sup>${w.rank === 1 ? '1st' : w.rank === 2 ? '2nd' : '3rd'}</sup></span>`).join('') : '<span class="nobody">nobody yet</span>'}</td>
          <td><span class="cast-stamp ${stamp[0]}">${esc(stamp[1])}</span></td>`;
        body.appendChild(tr);
      });
      const withNotes = list.filter((e) => e.note);
      notes.innerHTML = withNotes.length ? withNotes.map((e) => `<p><b>${esc(e.name)}:</b> ${esc(e.note)}</p>`).join('') : '';
      foot.textContent = shared ? (loadErr || (loadedAt ? `${list.length} ${list.length === 1 ? 'player has' : 'players have'} signed. Updated ${loadedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.` : 'Reading the book…')) : (list.length ? 'Only you can see this copy.' : '');
      $('[data-a="remove"]', card).hidden = !(mine.name && mine.picks[0] && (shared ? entries.some((e) => norm(e.name) === myName) : true));
    }
    async function refresh(quiet) {
      if (!shared) { paintLedger(); return; }
      if (!quiet) { foot.textContent = 'Reading the book…'; }
      try {
        const j = await castApi(cfg, { action: 'list' });
        if (!j || !j.ok) throw new Error((j && j.error) || 'The book would not open.');
        entries = (j.entries || []).map((e) => ({ name: e.name, picks: [e.p1, e.p2, e.p3].map((x) => x || ''), note: e.note || '' }));
        castList = j.cast || []; loadedAt = new Date(); loadErr = '';
      } catch (err) { loadErr = 'Could not reach the shared book just now. ' + (err && err.name === 'AbortError' ? 'It took too long.' : 'Try Refresh in a moment.'); }
      paintLedger();
    }
    function readForm() {
      const name = form.name.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 24);
      const picks = [form.p1.value, form.p2.value, form.p3.value];
      return { name, picks, note: form.note.value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 140) };
    }
    function validate(v) {
      if (!v.name) return 'Please put your name in.';
      if (!v.picks[0]) return 'Pick at least a first choice.';
      const used = v.picks.filter(Boolean); if (new Set(used).size !== used.length) return 'Each choice has to be a different character.';
      return '';
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = readForm(), bad = validate(v); if (bad) return say(bad, 'bad');
      const btn = $('button[type=submit]', form); btn.disabled = true; say('Signing…');
      const hadSigned = !!(mine.name && mine.picks && mine.picks[0] && mine.signedOnce);
      mine = Object.assign(mine, v); store.set(MINE, mine);
      if (!shared) { say('Signed on this device. Use “Copy for the Director” to send it on.', 'good'); paintLedger(); btn.disabled = false; tick(true); return; }
      try {
        const j = await castApi(cfg, { action: 'sign', name: v.name, p1: v.picks[0], p2: v.picks[1], p3: v.picks[2], note: v.note, token: mine.token });
        if (!j || !j.ok) throw new Error((j && j.error) || 'The book would not take it.');
        say('Signed. Good luck!', 'good'); tick(true);
        mine.signedOnce = true; store.set(MINE, mine);
        wireTheDirector(cfg, v, hadSigned);
        await refresh(true);
      } catch (err) { say(err && err.message ? err.message : 'Could not reach the shared book. Try again.', 'bad'); }
      btn.disabled = false;
    });
    card.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'refresh') { await refresh(); say(''); }
      else if (b.dataset.a === 'copy') {
        const v = readForm(), bad = validate(v); if (bad) return say(bad, 'bad');
        const nm = (s) => { const c = chars.find((x) => x.slug === s); return c ? `${c.name} (${c.role || ''})` : '-'; };
        const t = `CASTING BOOK: ${v.name}\n1st choice: ${nm(v.picks[0])}\n2nd choice: ${v.picks[1] ? nm(v.picks[1]) : '-'}\n3rd choice: ${v.picks[2] ? nm(v.picks[2]) : '-'}${v.note ? '\nNote: ' + v.note : ''}`;
        const ok = await copyText(t);
        say(ok ? 'Copied. Paste it into your message to the Director.' : 'Could not copy. Your browser blocked it.', ok ? 'good' : 'bad');
      } else if (b.dataset.a === 'remove') {
        if (!mine.name) return;
        say('Removing…');
        if (shared) {
          try { const j = await castApi(cfg, { action: 'remove', name: mine.name, token: mine.token }); if (!j || !j.ok) throw new Error((j && j.error) || 'Could not remove it.'); }
          catch (err) { return say(err && err.message ? err.message : 'Could not reach the shared book.', 'bad'); }
        }
        mine = { name: mine.name, picks: ['', '', ''], note: '', token: mine.token }; store.set(MINE, mine); fill(); say('Your entry has been taken out of the book.', 'good'); await refresh(true);
      }
    });
    paintLedger(); say('');
    openView({ from, card, rot: -2 });
    refresh();
  }
  $('#castBook').addEventListener('click', (e) => { tick(true); openCasting(e.currentTarget); });

  /* ====================================================================
     THE STRONG ROOM DOOR (act-by-act handouts, unlocked with codes)
     ==================================================================== */
  const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  let doorMeta = null; const doorOpen = []; // unlocked bundles
  async function tryBundle(code, b) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(b.salt), iterations: b.iter || 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let manifest;
    try { manifest = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(b.iv) }, key, unb64(b.ct)))); } catch { return null; }
    const drawers = [];
    for (const d of manifest.drawers) {
      const items = [];
      for (const it of d.items) {
        const buf = new Uint8Array(await (await fetch(it.f)).arrayBuffer());
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
        let cover = '';
        if (it.cf) { const cb = new Uint8Array(await (await fetch(it.cf)).arrayBuffer()); cover = URL.createObjectURL(new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: cb.slice(0, 12) }, key, cb.slice(12))], { type: 'image/jpeg' })); }
        items.push({ title: it.title, kind: it.kind, cover, src: URL.createObjectURL(new Blob([plain], { type: it.mime })) });
      }
      drawers.push({ title: d.title, items });
    }
    return { id: b.salt, title: manifest.title || 'Unlocked papers', drawers };
  }
  async function tryDoorCode(code) {
    if (!(window.crypto && crypto.subtle)) return 'nosecure';
    if (!doorMeta) doorMeta = (await loadJson('data/door.json')) || { bundles: [] };
    for (const b of doorMeta.bundles || []) {
      if (doorOpen.some((o) => o.id === b.salt)) continue;
      const r = await tryBundle(code, b);
      if (r) { doorOpen.push(r); return r; }
    }
    return false;
  }
  function lockDoor() {
    doorOpen.forEach((o) => o.drawers.forEach((d) => d.items.forEach((it) => { try { URL.revokeObjectURL(it.src); } catch {} })));
    doorOpen.length = 0;
    try { store.set('caseOfficeDoor', []); } catch {}
  }
  let doorBusy = false;
  async function openDoor(from) {
    // the door never remembers a code: every visit starts locked, and any code saved by an older version is wiped
    lockDoor();
    let code = '', fails = 0;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'ENTER'].map((k) => `<button type="button" data-k="${k}" class="${k.length > 1 ? 'fn' : ''}" aria-label="${k.length > 1 ? k.toLowerCase() : 'digit ' + k}">${k}</button>`).join('');
    const DD = ($('#nvDoor') && $('#nvDoor').dataset) || {}, DT = (k, d) => DD[k] || d; /* the cabin's trunk reuses this keypad with its own words (data-* on #nvDoor) */
    const card = el('div', 'card door-card', `<button class="x" aria-label="Close the door">×</button><span class="kp-stamp">LOCKED</span><h2>${esc(DT('title', 'The Strong Room'))}</h2><p class="dsub">${esc(DT('sub', 'A heavy door, a brass wheel and a keypad. The Director will give you a number when the time comes.'))}</p><ul class="door-open"></ul><div class="kp-window" aria-live="polite"><span></span><span></span><span></span><span></span><span></span><span></span></div><p class="kp-msg" role="status">&nbsp;</p><div class="kp-keys">${keys}</div>`);
    const win = $$('.kp-window span', card), msg = $('.kp-msg', card), list = $('.door-open', card);
    const paint = () => win.forEach((w, i) => { w.textContent = code[i] ? '•' : ''; });
    const say = (t, cls) => { msg.textContent = t || ' '; msg.className = 'kp-msg' + (cls ? ' ' + cls : ''); };
    const paintList = () => {
      list.innerHTML = '';
      doorOpen.forEach((o) => { const li = el('li'); const b = el('button', '', `<small>UNLOCKED</small>${esc(o.title)}`); b.type = 'button'; b.addEventListener('click', () => openDrawer(0, b, o.drawers)); li.appendChild(b); list.appendChild(li); });
      $('.kp-stamp', card).textContent = doorOpen.length ? 'PART OPEN' : 'LOCKED';
    };
    async function submit() {
      if (doorBusy || code.length < 3) return;
      doorBusy = true; say(DT('turning', 'TURNING THE WHEEL…'));
      let r = false; try { r = await tryDoorCode(code); } catch { r = 'error'; }
      if (r && r !== 'nosecure' && r !== 'error') {
        say(DT('ok', 'THE LOCK TURNS'), 'good'); paintList(); code = ''; paint(); tick(true);
        setTimeout(() => { doorBusy = false; openDrawer(0, $('#nvDoor'), r.drawers); say(''); }, reduced ? 100 : 700); return;
      }
      if (r === 'nosecure') say('NEEDS A SECURE (https) PAGE', 'bad');
      else if (r === 'error') say('COULD NOT READ THE FILES', 'bad');
      else { fails++; say(fails >= 3 ? DT('jam', 'JAMMED. WAIT A MOMENT') : DT('fail', 'THE WHEEL WON’T TURN'), 'bad'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
      code = ''; paint();
      setTimeout(() => { doorBusy = false; say(''); }, fails >= 3 ? 3000 : 900);
    }
    const press = (k) => {
      if (doorBusy) return; tick(true);
      if (k === 'CLEAR') code = ''; else if (k === 'ENTER') return submit(); else if (code.length < 6) code += k;
      paint(); say('');
    };
    $$('.kp-keys button', card).forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
    card.tabIndex = -1;
    card.addEventListener('keydown', (e) => {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); if (!doorBusy) { code = code.slice(0, -1); paint(); } }
      else if (e.key === 'Enter' && !e.target.closest('.kp-keys')) { e.preventDefault(); submit(); }
    });
    paintList();
    openView({ from, card, rot: -3, onClose: lockDoor });
  }
  $('#nvDoor').addEventListener('click', (e) => { tick(true); openDoor(e.currentTarget); });

  // knocking on the porthole
  const KNOCKS = ['“Telegram, sir!” …Footsteps retreat down the corridor.', '“Is Mr Whelk in?” …“No? Never mind.”', 'Three knocks. Nobody there.', 'A muffled voice: “Do you have the key?” (You do not.)', '“Room service?” …“Wrong floor.”', 'The porthole fogs over, from the other side.', 'Knock, knock. “Who’s there?” …Nothing. …“Hello?”', 'Somebody sneezes behind the door. Then shuffles away.', '“Two teas, as ordered.” (Nobody ordered tea.)'];
  function knockSound() {
    if (!CO.soundOn()) return; const a = actx(); if (!a) return;
    [0, .24, .5].forEach((dt) => {
      const t = a.currentTime + dt, len = Math.floor(a.sampleRate * .09), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
      const s = a.createBufferSource(); s.buffer = buf; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g = a.createGain(); g.gain.value = 1.4; s.connect(f); f.connect(g); g.connect(a.destination); s.start(t);
    });
  }
  $('#nvKnock').addEventListener('click', (e) => { const [x, y] = pt(e, e.currentTarget); knockSound(); toast(esc(pick(KNOCKS)), x, y, 4200); });

  /* ====================================================================
     WASTE PAPER BASKET: toss a paper ball, or have a rummage
     ==================================================================== */
  let tossN = 0, rummageBag = [];
  const RUMMAGE = [
    'A bus ticket, Cairo to Heliopolis. Used.', 'Half a sandwich. A crime, in its way.', 'A rejected draft of an invitation: “Dear Sir, Do come. Do not ask why.”',
    'A betting slip for a horse named Pharaoh’s Folly. It lost.', 'Three pencil stubs and a button.', 'A receipt from Shepheard’s for one boiled egg. Eleven piastres.',
    'A very cross letter from the landlord, torn in quarters.', 'A crossword with one answer filled in: RIVER.', 'A page torn from a rulebook: “When in doubt, roll again. —The Management.”',
    'A tea leaf, a paper clip and a lingering sense of defeat.', 'An empty tin of boot polish.', 'A telegram, torn in half. The half you need is, of course, missing.',
    'A cufflink. Only the one. Look for its partner.', 'A grocer’s bill, underlined twice in red.', 'A letter beginning “Dear Sir, With regret…” and nothing else.',
    'A single dice, a four, with a chip out of one corner.', 'Seventeen pins and a thimble.', 'A postcard of the Sphinx: “Wish you were here. We aren’t.”',
  ];
  function stageToClient(x, y) { const r = CO.stage.getBoundingClientRect(), k = r.width / 1600; return [r.left + x * k, r.top + y * k]; }
  function throwBall() {
    const layer = $('.novel-layer'); if (!layer) return;
    const sx = 985, sy = 540, tx = 50, ty = 604, hit = Math.random() < 0.7;
    const ball = el('span', 'paperball'); ball.style.left = sx + 'px'; ball.style.top = sy + 'px'; layer.appendChild(ball);
    const dx = tx - sx, dy = ty - sy, done = () => ball.remove();
    const [cx, cy] = stageToClient(60, 590);
    const verdict = () => {
      if (hit) { tossN++; const extra = tossN === 5 ? ' Five! There is a future for you in the basket-ball leagues.' : tossN === 10 ? ' Ten. The office cat is impressed.' : tossN === 25 ? ' Twenty-five. Please, get back to work.' : ''; toast(`Two points! <small>${tossN} so far.${extra}</small>`, cx, cy, 3200); }
      else toast(esc(pick(['Wide.', 'Off the rim.', 'Nowhere near.', 'The basket moved. I swear it moved.', 'A heroic miss.'])), cx, cy, 2600);
    };
    if (reduced) { verdict(); done(); return; }
    const a1 = ball.animate([
      { transform: 'translate(0,0) rotate(0deg)', offset: 0, easing: 'cubic-bezier(.3,.7,.5,1)' },
      { transform: `translate(${dx * .55}px,${dy * .55 - 230}px) rotate(220deg)`, offset: .5, easing: 'cubic-bezier(.5,0,.7,.4)' },
      { transform: `translate(${hit ? dx : dx + 14}px,${hit ? dy : dy - 20}px) rotate(470deg)`, offset: 1 },
    ], { duration: 780, fill: 'forwards' });
    a1.onfinish = () => {
      verdict();
      const end = hit ? { transform: `translate(${dx}px,${dy + 46}px) rotate(500deg) scale(.7)`, opacity: 0 } : { transform: `translate(${dx + 80}px,${dy + 90}px) rotate(700deg)`, opacity: 0 };
      const a2 = ball.animate([{ transform: `translate(${hit ? dx : dx + 14}px,${hit ? dy : dy - 20}px) rotate(470deg)`, opacity: 1 }, end], { duration: hit ? 380 : 700, fill: 'forwards', easing: 'ease-in' });
      a2.onfinish = done;
    };
    tick(false);
  }
  $('#nvBasketRim').addEventListener('click', () => { throwBall(); });
  $('#nvBasketBody').addEventListener('click', (e) => {
    if (!rummageBag.length) rummageBag = RUMMAGE.map((_, i) => i).sort(() => Math.random() - 0.5);
    const [x, y] = pt(e, e.currentTarget); tick(true);
    toast('You rummage in the basket…<small>' + esc(RUMMAGE[rummageBag.pop()]) + '</small>', x, y, 4600);
  });

  /* ====================================================================
     COAT STAND: check the pockets
     ==================================================================== */
  const POCKETS = ['A pipe cleaner, a bus ticket and half a packet of Woodbines.', 'Nothing but a sixpence and a stern letter from the landlord.', 'A single glove. The other is, presumably, elsewhere.', 'A sprig of something that was once mint.', 'A dog-eared racing form. Every horse circled has lost.', 'Lint, shillings and a smell of cloves.', 'A tailor’s receipt: “Alterations, one waistcoat (let out).”', 'A pocket watch, stopped at ten past four.', 'A boiled sweet, fused to the lining.', 'A key. It fits nothing in this office.'];
  const PROPS = [
    { cls: 'calling', html: '<h3>Mr Eustace P. Whelk</h3><p>Consulting Gentleman</p><p class="hand">No case too small.<br>No fee too large.</p><small>Enquire within</small>' },
    { cls: 'matches', html: '<h3>The Sphinx Bar &amp; Grill</h3><p>Cairo · Finest Spirits</p><p>MATCHES: 3 OF 20 REMAIN</p><small>Strike on the box</small>' },
    { cls: 'ticket', html: '<h3>Cloakroom</h3><p>Shepheard’s Hotel</p><p style="font-size:34px;margin:4px 0">No. 217</p><small>Not transferable · No liability for loss</small>' },
    { cls: 'note', html: '<p class="hand">Do NOT forget:<br>the lift is out of order.<br>Again.</p><small>— D.</small>' },
    { cls: 'ticket', html: '<h3>A. Pledge &amp; Sons</h3><p>Pawnbrokers</p><p>1 watch, silver, stopped at 4.10</p><p>Advanced: £2 10s</p><small>Unredeemed after 3 months</small>' },
    { cls: 'slip', html: '<h3>Betting Slip</h3><p>Pharaoh’s Folly</p><p>33 to 1 · 2s each way</p><small>Lost</small>' },
  ];
  function coat(e) {
    const btn = e.currentTarget, [x, y] = pt(e, btn); tick(true);
    if (Math.random() < 0.3) { const p = pick(PROPS); openView({ from: btn, card: el('div', 'card prop-card ' + p.cls, `<button class="x" aria-label="Put it back">×</button>${p.html}`), rot: (Math.random() * 8 - 4) }); return; }
    toast('You check the pockets…<small>' + esc(pick(POCKETS)) + '</small>', x, y, 4200);
  }
  $('#nvCoat1').addEventListener('click', coat); $('#nvCoat2').addEventListener('click', coat);

  /* ====================================================================
     CASE FILES (green cabinets): recaps and who's who, filled in as the game goes
     ==================================================================== */
  $('#cabGreen').addEventListener('click', async (e) => {
    const btn = e.currentTarget; tick(true);
    const d = (await loadJson('data/casefiles.json')) || {};
    const drawers = (d.drawers && d.drawers.length) ? d.drawers : [{ title: 'Session Recaps', items: [] }];
    openDrawer(0, btn, drawers);
  });

  /* ====================================================================
     NEXT SESSION (on the hourglass)
     ==================================================================== */
  CO.sessionHtml = () => {
    if (!sessionInfo || !sessionInfo.next) return '';
    const t = new Date(sessionInfo.next); if (isNaN(t)) return '';
    const ms = t - Date.now(); if (ms < -3 * 3600e3) return '';
    const when = t.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    let away;
    if (ms <= 0) away = 'happening now'; else if (ms < 3600e3) away = `in ${Math.max(1, Math.round(ms / 60000))} minutes`;
    else if (ms < 36 * 3600e3) away = `in about ${Math.round(ms / 3600e3)} hours`; else { const d = Math.round(ms / 86400e3); away = `in ${d} days`; }
    return `<small style="margin-top:6px;color:#8a2e26;font-weight:700">NEXT SESSION: ${esc(when)} (${esc(away)})${sessionInfo.note ? '<br>' + esc(sessionInfo.note) : ''}</small>`;
  };

  /* ====================================================================
     NOTEBOOK (toolbar): private notes kept in this browser
     ==================================================================== */
  $('#notesBtn').addEventListener('click', (e) => {
    tick(true);
    const card = el('div', 'card note-card', `<button class="x" aria-label="Close the notebook">×</button><h2>Your Notebook</h2><p class="dsub">Private. Saved on this device only, so nobody else can read it (and it won’t follow you to another device).</p><textarea aria-label="Your notes" spellcheck="true" placeholder="Names, places, hunches, things you must not forget…"></textarea><div class="nrow"><button class="cbtn" data-a="copy" type="button">Copy</button><button class="cbtn" data-a="save" type="button">Download .txt</button><button class="cbtn ghost" data-a="clear" type="button">Clear</button><span class="nsaved"></span></div>`);
    const ta = $('textarea', card), saved = $('.nsaved', card); ta.value = store.get('caseOfficeNotes', '');
    let t = 0; ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { store.set('caseOfficeNotes', ta.value); saved.textContent = 'saved'; }, 350); saved.textContent = ''; });
    let arm = false;
    card.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'copy') { saved.textContent = (await copyText(ta.value)) ? 'copied' : 'could not copy'; }
      else if (b.dataset.a === 'save') { const a = el('a'); a.href = URL.createObjectURL(new Blob([ta.value], { type: 'text/plain' })); a.download = 'my-notes.txt'; document.body.appendChild(a); a.click(); a.remove(); }
      else if (b.dataset.a === 'clear') { if (!arm) { arm = true; b.textContent = 'Really clear it?'; setTimeout(() => { arm = false; b.textContent = 'Clear'; }, 3000); return; } ta.value = ''; store.set('caseOfficeNotes', ''); saved.textContent = 'cleared'; arm = false; b.textContent = 'Clear'; }
    });
    openView({ from: e.currentTarget, card, rot: -2 });
    setTimeout(() => ta.focus({ preventScroll: true }), reduced ? 0 : 700);
  });
})();
