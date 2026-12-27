(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let site = { title: 'The Case Office', year: '', books: [] };
  let chars = [];
  let cur = 0;
  let tab = 'backstory';

  const CLIP = `<svg class="clip" viewBox="0 0 40 96" xmlns="http://www.w3.org/2000/svg"><path d="M13 66V22a8 8 0 0 1 16 0v50a13 13 0 0 1-26 0V30" fill="none" stroke="#7d8890" stroke-width="3.4" stroke-linecap="round"/><path d="M13 66V22a8 8 0 0 1 16 0v50a13 13 0 0 1-26 0V30" fill="none" stroke="#dfe6ea" stroke-width="1.3" stroke-linecap="round"/></svg>`;

  /* ================= helpers ================= */
  async function fetchText(u) {
    if (!u) return null;
    try {
      const r = await fetch(u, { cache: 'no-cache' });
      if (!r.ok) return null;
      const t = await r.text();
      if (/^\s*<(!doctype|html)/i.test(t)) return null;
      return t.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    } catch { return null; }
  }
  const isPdf = (p) => /\.pdf($|[?#])/i.test(p || '');

  /* ================= sound ================= */
  let ac = null, soundOn = false;
  try { soundOn = localStorage.getItem('caseOfficeSound') === '1'; } catch {}
  function paintSound() {
    const b = $('#soundBtn');
    b.setAttribute('aria-pressed', soundOn);
    b.setAttribute('aria-label', soundOn ? 'Typewriter sound on' : 'Typewriter sound off');
    $('span', b).textContent = soundOn ? 'sound on' : 'sound off';
  }
  function tick(big) {
    if (!soundOn) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const len = Math.floor(ac.sampleRate * (big ? 0.07 : 0.028));
      const buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const s = ac.createBufferSource(); s.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = (big ? 900 : 1700) + Math.random() * 900;
      const g = ac.createGain(); g.gain.value = big ? 0.35 : 0.22;
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
    } catch {}
  }
  $('#soundBtn').addEventListener('click', () => {
    soundOn = !soundOn; paintSound();
    try { localStorage.setItem('caseOfficeSound', soundOn ? '1' : '0'); } catch {}
    if (soundOn) tick(true);
  });
  paintSound();

  /* ================= background music ================= */
  /* "Pathfinder" by Scott Buckley (CC BY 4.0) - credited on credits.html. File: assets/audio/pathfinder.mp3 */
  (() => {
    const a = $('#bgMusic'), b = $('#musicBtn');
    if (!a || !b) return;
    let want = false;
    try { want = localStorage.getItem('caseOfficeMusic') === '1'; } catch {}
    a.volume = 0.3;
    /* while a voice-over is playing (Miss Marsh reading the letter) the music drops to a murmur, then comes back */
    const LOUD = 0.3, QUIET = 0.06; let fade = null;
    /* some devices (iPhone, iPad) ignore volume changes on an audio element: there the music is paused for the voice instead */
    a.volume = 0.5; const canFade = Math.abs(a.volume - 0.5) < 0.001; a.volume = LOUD;
    let pausedForVoice = false;
    const fadeTo = (to) => {
      if (!canFade) {
        if (to === QUIET && !a.paused) { pausedForVoice = true; a.pause(); }
        else if (to === LOUD && pausedForVoice) { pausedForVoice = false; a.play().catch(() => {}); }
        return;
      }
      clearInterval(fade);
      fade = setInterval(() => {
        const d = to - a.volume;
        if (Math.abs(d) < 0.01) { a.volume = to; clearInterval(fade); return; }
        a.volume = Math.max(0, Math.min(1, a.volume + d * 0.2));
      }, 40);
    };
    document.addEventListener('office:voice', (e) => fadeTo(e.detail && e.detail.on ? QUIET : LOUD));
    const paint = () => {
      const playing = !a.paused;
      b.setAttribute('aria-pressed', playing);
      b.setAttribute('aria-label', playing ? 'Background music on' : 'Background music off');
      $('span', b).textContent = playing ? 'music on' : 'music off';
    };
    const save = (v) => { try { localStorage.setItem('caseOfficeMusic', v ? '1' : '0'); } catch {} };
    const start = () => a.play().then(paint, paint);
    /* show the button only if the track is actually there */
    a.addEventListener('error', () => { b.hidden = true; });
    a.addEventListener('loadedmetadata', () => { b.hidden = false; });
    a.addEventListener('pause', paint); a.addEventListener('play', paint);
    a.load();
    b.addEventListener('click', () => {
      if (a.paused) { want = true; save(true); start(); } else { want = false; save(false); a.pause(); }
    });
    /* browsers block autoplay: if music was on last visit, resume on the first click or key press */
    if (want) {
      const go = () => { removeEventListener('pointerdown', go); removeEventListener('keydown', go); if (want && a.paused) start(); };
      addEventListener('pointerdown', go); addEventListener('keydown', go);
    }
    paint();
  })();

  /* ================= scene decoration ================= */
  function buildScene() {
    // dust motes drifting in the lamp light
    const dust = $('#dust2');
    for (let i = 0; i < 22; i++) {
      const p = el('i');
      p.style.left = Math.random() * 100 + '%'; p.style.top = 20 + Math.random() * 80 + '%';
      p.style.setProperty('--t', 8 + Math.random() * 10 + 's');
      p.style.setProperty('--x', (Math.random() * 70 - 20) + 'px');
      p.style.setProperty('--y', -(30 + Math.random() * 110) + 'px');
      p.style.animationDelay = -Math.random() * 12 + 's';
      dust.appendChild(p);
    }
  }


  /* ================= lay props flat on the desk (perspective) ================= */
  function homog(w, h, q) { // maps the rectangle (0,0),(w,0),(w,h),(0,h) onto quad q
    const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], B = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [X, Y] = q[i];
      A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); B.push(X);
      A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); B.push(Y);
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]]; [B[i], B[p]] = [B[p], B[i]];
      for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; B[r] -= f * B[i]; }
    }
    const k = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = B[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * k[c]; k[i] = s / A[i][i]; }
    return `matrix3d(${k[0]},${k[3]},0,${k[6]},${k[1]},${k[4]},0,${k[7]},0,0,1,0,${k[2]},${k[5]},0,1)`;
  }
  // corners (stage units 1600x900) of the desk plane where each prop lies: top-left, top-right, bottom-right, bottom-left
  const FOLDER_QUAD = [[384, 578], [704, 512], [836, 584], [440, 690]];
  const LETTER_QUAD = [[440, 700], [648, 656], [758, 736], [534, 792]];

  /* ================= stage fit + parallax ================= */
  const stage = $('#stage'), viewport = $('#viewport');
  function fit() {
    const vw = innerWidth, vh = innerHeight, W = 1600, H = 900;
    stage.dataset.mode = 'wide'; stage.dataset.scene = 'photo';
    const portrait = vw / vh < 0.9;
    const hint = $('#hint');
    if (hint && !hint.classList.contains('gone') && !hint.dataset.rot) hint.textContent = portrait ? 'Slide the bar at the bottom to look around the office.' : 'Click the newspaper, the letter, the files, the books, the shelf and the cabinet drawers.';
    const s = Math.min(Math.max(vw / W, vh / H), vw / (0.84 * W));
    viewport.style.height = vh + 'px';
    stage.style.width = W + 'px'; stage.style.height = H + 'px';
    stage.style.transformOrigin = 'center'; stage.style.top = '50%';
    stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  }
  addEventListener('resize', fit); fit();

  /* ================= floating views ================= */
  const floatEl = $('#float');
  const views = [];
  let hintHidden = false;

  function openView({ from, card, rot = -4, onClose, onClosing, key }) {
    if (!hintHidden) { $('#hint').classList.add('gone'); hintHidden = true; }
    const wrap = el('div', 'float-wrap');
    wrap.appendChild(card);
    floatEl.hidden = false; floatEl.appendChild(wrap);
    document.body.classList.add('viewing');
    const view = { wrap, card, from, rot, onClose, onClosing, key, opener: document.activeElement };
    views.push(view);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) closeTop(); });
    const x = $('.x', card);
    if (x) x.addEventListener('click', () => closeTop());
    requestAnimationFrame(() => {
      flyIn(view);
      const focusTarget = x || card; if (focusTarget.focus) focusTarget.focus({ preventScroll: true });
    });
    return view;
  }
  function deltas(view) {
    const f = view.card.getBoundingClientRect();
    const s = view.from ? view.from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight + 40, width: f.width * .3, height: f.height * .3 };
    return {
      dx: s.left + s.width / 2 - (f.left + f.width / 2),
      dy: s.top + s.height / 2 - (f.top + f.height / 2),
      k: Math.max(0.1, Math.min(1, s.width / Math.max(1, f.width))),
    };
  }
  function flyIn(view) {
    if (reduced) return;
    const { dx, dy, k } = deltas(view), r = view.rot;
    view.wrap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
    view.card.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${k}) rotate(${r}deg)`, opacity: 0.1, offset: 0 },
      { opacity: 1, offset: 0.18 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 80}px) scale(${(1 + k) / 2.3}) rotate(${r / 2}deg)`, offset: 0.5 },
      { transform: 'none', opacity: 1, offset: 1 },
    ], { duration: 720, easing: 'cubic-bezier(.22,.78,.24,1)' });
  }
  function closeTop() {
    const view = views.pop();
    if (!view) return;
    if (view.onClosing) view.onClosing();
    const done = () => {
      view.wrap.remove();
      if (view.onClose) view.onClose();
      if (!views.length) {
        floatEl.hidden = true; document.body.classList.remove('viewing');
        if (view.opener && view.opener.focus) view.opener.focus({ preventScroll: true });
      }
    };
    if (reduced) return done();
    const { dx, dy, k } = deltas(view), r = view.rot;
    view.wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards', easing: 'ease-in' });
    const a = view.card.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) scale(${k}) rotate(${r}deg)`, opacity: 0.1 },
    ], { duration: 460, fill: 'forwards', easing: 'cubic-bezier(.5,0,.75,.4)' });
    a.onfinish = done;
  }
  document.addEventListener('keydown', (e) => {
    if (!views.length) return;
    const top = views[views.length - 1];
    if (e.key === 'Escape') { closeTop(); return; }
    if (top && top.key === 'dossier' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.target.closest('iframe')) go(e.key === 'ArrowRight' ? 1 : -1);
  });

  /* ================= typed text engine ================= */
  const typedSeen = new Set();
  let activeTyping = null;
  // Turns the author's plain/markdown text into typed segments. Margin notes and
  // "> quoted" annotations become handwritten segments; everything else is typed.
  function toSegments(raw) {
    const lines = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n').map((l) =>
      l.replace(/\*\*/g, '').replace(/☑/g, '[X]').replace(/◩/g, '[~]').replace(/☐/g, '[ ]')
        .replace(/^(Candidate|Age and nationality|Present occupation|Proposed appointment)[\s ]+(?!:)/, '$1:  ')
        .replace(/[ \t]+$/, ''));
    const segs = []; let pend = false;
    const push = (hand, t) => { const last = segs[segs.length - 1]; if (last && last.hand === hand) last.lines.push(t); else segs.push({ hand, lines: [t] }); };
    const unwrap = (t) => t.replace(/^\s*[\[*]+\s*/, '').replace(/\s*[\]*]+\s*$/, '');
    lines.forEach((l) => {
      if (/^[\s*\[]*handwritten\b[^\n]*$/i.test(l) && l.trim().length < 48) { pend = true; return; }
      if (pend && l.trim()) { pend = false; push(true, unwrap(l)); return; }
      const q = l.match(/^>\s?(.*)$/);
      if (q) { push(true, q[1]); return; }
      const m = l.match(/^#+\s+(.*)$/);
      if (m) { push(false, m[1].toUpperCase()); push(false, '='.repeat(Math.min(m[1].length, 42))); return; }
      if (pend) return;
      push(false, l);
    });
    return segs.map((g) => ({ hand: g.hand, text: g.lines.join('\n').replace(/^\n+|\n+$/g, '') })).filter((g) => g.text);
  }
  function typeInto(host, raw, key) {
    if (activeTyping) activeTyping.stop();
    const segs = toSegments(raw);
    const box = el('div', 'typed'), cur = el('span', 'cur');
    let off = 0;
    segs.forEach((g) => {
      g.off = off; off += g.text.length;
      g.box = el('div', 'seg' + (g.hand ? ' hand' : ''));
      g.vis = el('span'); g.rest = el('span', 'rest'); g.rest.textContent = g.text;
      g.box.append(g.vis, g.rest); box.appendChild(g.box);
    });
    host.appendChild(box);
    const total = off;
    const paint = (n) => segs.forEach((g) => {
      const k = Math.max(0, Math.min(g.text.length, n - g.off));
      g.vis.textContent = g.text.slice(0, k); g.rest.textContent = g.text.slice(k);
      if (n > g.off && n <= g.off + g.text.length) g.vis.after(cur);
    });
    const allText = segs.map((g) => g.text).join('');
    let i = 0, raf = 0, last = performance.now(), acc = 0, over = false;
    const ctl = {
      stop() { over = true; cancelAnimationFrame(raf); box.removeEventListener('click', ctl.skip); document.removeEventListener('keydown', onKey); if (activeTyping === ctl) activeTyping = null; },
      skip() { if (over) return; paint(total + 1); box.classList.add('done'); typedSeen.add(key); ctl.stop(); },
    };
    const onKey = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); ctl.skip(); } };
    paint(0); if (segs[0]) segs[0].vis.after(cur);
    if (typedSeen.has(key) || reduced) { ctl.skip(); return ctl; }
    activeTyping = ctl;
    box.addEventListener('click', ctl.skip); document.addEventListener('keydown', onKey);
    const handSpeed = (n) => { const g = segs.find((x) => n > x.off && n <= x.off + x.text.length); return g && g.hand ? 0.55 : 1; };
    const cps = Math.max(55, total / 16);
    (function step(now) {
      if (over) return;
      acc += ((now - last) * cps * handSpeed(i + 1)) / 1000; last = now;
      const n = Math.floor(acc);
      if (n > 0) {
        acc -= n;
        const nx = Math.min(total, i + n);
        paint(nx);
        i = nx;
        if (cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
        if (i >= total) { ctl.skip(); return; }
      }
      raf = requestAnimationFrame(step);
    })(performance.now());
    return ctl;
  }

  /* ================= LETTER ================= */
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^\w*])\*([^*\n]+)\*(?![\w*])/g, '$1<i>$2</i>');
  function renderLetter(txt) {
    const blocks = txt.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((b) => b.trim().replace(/[ \t]+\n/g, '\n')).filter(Boolean);
    let head = '';
    if (/^\*\*[^*]+\*\*/.test(blocks[0] || '') && !/[a-z]/.test((blocks[0].match(/^\*\*([^*]+)\*\*/) || [, ''])[1])) {
      const [l1, ...rest] = blocks.shift().split('\n');
      head = `<div class="lh"><b>${esc(l1.replace(/\*\*/g, ''))}</b>${rest.length ? `<i>${esc(rest.join(' ').replace(/\*/g, ''))}</i>` : ''}</div>`;
    }
    const body = blocks.map((b, k) => {
      if (b.startsWith('# ')) return `<h2>${esc(b.slice(2))}</h2>`;
      if (b.startsWith('>')) return `<p class="r">${inline(b.replace(/^>\s?/gm, '')).replace(/\n/g, '<br>')}</p>`;
      const sig = b.match(/^\*([^*\n]+)\*$/);
      if (sig && blocks[k + 1] && blocks[k + 1].startsWith(sig[1])) return `<p class="sig">${esc(sig[1])}</p>`;
      return `<p>${inline(b).replace(/\n/g, '<br>')}</p>`;
    }).join('');
    return { head, body };
  }
  /* ---- voice-overs: Miss Marsh reading a document aloud ----
     A voice-over starts when its document is shown and stops the moment the document is closed. While it plays the
     background music drops low and the Spotify playlist is stopped (both listen for the 'office:voice' event).
     The button lets the players pause it or hear it again. */
  function voiceOver(src, idleLabel = 'hear it read') {
    const audio = new Audio(src);
    let said = false;
    const say = (on) => { said = on; document.dispatchEvent(new CustomEvent('office:voice', { detail: { on } })); };
    /* safety net: whatever order the browser delivers play/pause events in, the music follows what the audio is really doing */
    const watch = setInterval(() => { const live = !audio.paused && !audio.ended; if (live !== said) say(live); }, 300);
    const btn = el('button', 'voice-btn'); btn.type = 'button';
    const paint = () => {
      const playing = !audio.paused, ended = audio.ended;
      btn.textContent = playing ? '❚❚ pause' : ended ? '↺ hear again' : `▶ ${idleLabel}`;
      btn.setAttribute('aria-label', playing ? 'Pause the reading' : ended ? 'Hear the reading again' : 'Hear it read aloud');
    };
    audio.addEventListener('play', () => { say(true); paint(); });
    audio.addEventListener('pause', () => { say(false); paint(); });
    audio.addEventListener('ended', () => { say(false); paint(); });
    audio.addEventListener('error', () => { btn.hidden = true; }); /* no recording filed for this one: no button */
    btn.addEventListener('click', () => {
      if (!audio.paused) audio.pause();
      else { if (audio.ended) audio.currentTime = 0; audio.play().catch(() => {}); }
    });
    paint();
    return { audio, btn, start() { audio.play().catch(() => {}); }, stop() { clearInterval(watch); audio.pause(); say(false); } };
  }
  /* The invitation letter: assets/audio/letter-eleanor-marsh.mp3 */
  const LETTER_VOICE = 'assets/audio/letter-eleanor-marsh.mp3';
  let letterVoice = null;
  async function openLetter() {
    if (letterVoice) letterVoice.stop();
    const voice = letterVoice = voiceOver(LETTER_VOICE);
    voice.start(); /* straight from the click, so the browser allows it */
    const txt = (await fetchText(site.letter)) || '# Dear Friend,\n\nThe letter has not been written yet. Edit data/letter.txt.';
    const L = renderLetter(txt);
    const head = L.head || `<div class="head">${esc((site.title || '').toUpperCase())}</div>`;
    const card = el('div', 'card letter-card', `<button class="x" aria-label="Close the letter">×</button><article class="letter-paper">${head}${L.body}</article>`);
    $('article', card).before(voice.btn);
    const o = $('.o-letter'); o.classList.add('lifted');
    openView({
      from: $('.env'), card, rot: -5,
      onClosing: () => { voice.stop(); if (letterVoice === voice) letterVoice = null; },
      onClose: () => o.classList.remove('lifted'),
    });
  }

  /* ================= NEWSPAPER: notice + player's pack ================= */
  async function openNotice() {
    const txt = ((await fetchText(site.messages)) || '').trim();
    const pack = site.pack || [];
    const card = el('div', 'card news-card', `<button class="x" aria-label="Close the newspaper">×</button><div class="sheet-paper"><div class="host"></div>${pack.length ? `<div class="pack"><div class="pack-title">Player’s pack</div></div>` : ''}</div>${txt ? '<span class="hint-skip">click or press space to skip the typing</span>' : ''}`);
    const pk = $('.pack', card);
    pack.forEach((p) => {
      const b = el('button', 'pack-item', `<span><b>${esc(p.title)}</b><small>${esc(p.subtitle || '')}</small></span><em>${p.action === 'telegram' ? 'WRITE' : 'OPEN PDF'}</em>`);
      if (p.action === 'telegram') b.addEventListener('click', () => { tick(true); window.CaseOffice && window.CaseOffice.openTelegram && window.CaseOffice.openTelegram(b, 'questions'); });
      else b.addEventListener('click', () => openPdf(p.title, p.pdf, b));
      pk.appendChild(b);
    });
    const v = openView({ from: $('#newsBtn'), card, rot: 3, onClosing: () => { if (activeTyping) activeTyping.stop(); }, onClose: () => { if (activeTyping) activeTyping.stop(); } });
    if (txt) setTimeout(() => { if (views.includes(v)) typeInto($('.host', card), txt, 'notice'); }, reduced ? 0 : 650);
    else $('.host', card).remove();
  }

  /* ================= HANDOUT DRAWERS ================= */
  let handouts = null;
  async function openDrawer(i, from, list) {
    if (!list && !handouts) handouts = await fetch('data/handouts.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({ drawers: [] }));
    const dr = list || (handouts.drawers || []); if (!dr[i]) return;
    let at = i;
    const card = el('div', 'card drawer-card', `<button class="x" aria-label="Close the drawer">×</button><h2></h2><div class="dtabs"></div><div class="dbody"></div>`);
    const draw = () => {
      const d = dr[at];
      $('h2', card).textContent = d.title;
      const tabs = $('.dtabs', card); tabs.innerHTML = '';
      dr.forEach((x, k) => { const b = el('button', k === at ? 'on' : '', esc(x.title)); b.addEventListener('click', () => { at = k; draw(); }); tabs.appendChild(b); });
      const body = $('.dbody', card); body.innerHTML = ''; body.scrollTop = 0;
      const items = d.items || [];
      if (!items.length) { body.innerHTML = '<p class="empty"><b>THIS DRAWER IS EMPTY</b><br>Nothing has been filed here yet.</p>'; return; }
      const g = el('div', 'gallery docs');
      items.forEach((it) => {
        const kind = it.kind === 'pdf' || isPdf(it.src) ? 'PDF' : it.kind === 'img' ? '' : /\.txt$/i.test(it.src) || it.kind === 'txt' ? 'TXT' : '';
        const f = el('figure'); f.tabIndex = 0; f.setAttribute('role', 'button'); f.setAttribute('aria-label', `View: ${it.title}`);
        const cover = kind && it.cover ? it.cover : '';
        f.innerHTML = `<div class="pic${kind && !cover ? ' kind' : ''}${cover ? ' hascover' : ''}">${kind && !cover ? kind : `<img loading="lazy" src="${esc(cover || it.src)}" alt="${esc(it.title)}">${cover ? `<span class="ptag">${kind}</span>` : ''}`}</div><figcaption>${esc(it.title)}</figcaption>`;
        const open = async () => {
          if (kind === 'PDF') openPdf(it.title, it.src, f);
          else if (kind === 'TXT') { const t = await fetchText(it.src); const L = renderLetter(t || ''); openView({ from: f, card: el('div', 'card letter-card', `<button class="x" aria-label="Close">×</button><article class="letter-paper">${L.head}${L.body}</article>`), rot: -3 }); }
          else lightbox(it, $('img', f), true);
        };
        f.addEventListener('click', open); f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
        g.appendChild(f);
      });
      body.appendChild(g);
    };
    draw();
    openView({ from, card, rot: -2 });
  }

  /* ================= DOSSIERS ================= */
  function renderStack() {
    const n = chars.length, s = $('#stack'); if (!n) return;
    s.innerHTML = '';
    for (let k = Math.min(3, n - 1); k >= 0; k--) {
      const c = chars[(cur + k) % n];
      const f = el('span', `folder f${k}`);
      f.innerHTML = `<span class="ftab">${k === 0 ? 'Confidential' : esc(c.short || c.name)}</span>` +
        (k === 0 ? `<span class="photo"><img src="${esc(c.portrait)}" alt=""></span>${CLIP}<span class="slabel">${esc(c.name.toUpperCase())}</span>` : '');
      s.appendChild(f);
    }
    const c0 = chars[cur], ff = el('span', 'flat-folder');
    ff.innerHTML = `<span class="ff-under u2"></span><span class="ff-under u1"></span><span class="ff-top"><span class="ff-tab">CONFIDENTIAL</span><span class="ff-photo"><img src="${esc(c0.portrait)}" alt="">${CLIP}</span><span class="ff-label"><b>${esc(c0.name.toUpperCase())}</b><i>${esc(c0.role || '')}</i></span></span>`;
    ff.style.setProperty('--mf', homog(340, 250, FOLDER_QUAD));
    s.appendChild(ff);
    $('#stackBtn').setAttribute('aria-label', `Open the character files. Top file: ${chars[cur].name}`);
  }

  let fileCard = null, coverOpen = false, pageToken = 0;
  /* Miss Marsh hands over each folder with a short spoken summary: assets/characters/<slug>/recruitment.mp3
     (or the "assessmentAudio" path in characters.json). It starts when the Recruitment Assessment page is shown. No recording filed = no button. */
  let assessVoice = null;
  const stopAssess = () => { if (assessVoice) { assessVoice.stop(); assessVoice = null; } };
  const TABS = [['backstory', 'Backstory'], ['assessment', 'Recruitment Assessment'], ['photos', 'Photographs'], ['docs', 'Documents'], ['sheet', 'Character Sheet']];

  function openDossier(fromEl) {
    const card = el('div', 'card file-card');
    card.innerHTML = `<button class="x" aria-label="Close the file">×</button>
      <div class="file-in">
        <div class="file-head"><h3></h3><span></span><button class="linkbtn close-cover" style="margin-left:auto;font-family:var(--type);font-size:13px;background:none;border:0;text-decoration:underline;cursor:pointer;color:var(--red)">↩ close the file</button></div>
        <div class="tabs" role="tablist"></div><div class="pages"></div>
      </div>
      <div class="cover"><div class="face front"></div><div class="face back"><p style="position:absolute;left:0;right:0;top:46%;text-align:center;font-family:var(--type);letter-spacing:.3em;color:rgba(70,45,15,.5);font-size:13px">PROPERTY OF THE CASE OFFICE</p></div></div>
      <div class="chips" role="group" aria-label="Choose a file"></div>`;
    fileCard = card; coverOpen = false;
    const prev = el('button', 'nav prev', '‹'), next = el('button', 'nav next', '›');
    prev.setAttribute('aria-label', 'Previous file'); next.setAttribute('aria-label', 'Next file');
    prev.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
    $('.close-cover', card).addEventListener('click', () => setCover(false));
    const stack = $('#stack'); stack.classList.add('lifted');
    const v = openView({
      from: fromEl || $(stage.dataset.scene === 'photo' ? '#stack .flat-folder' : '#stack .f0'), card, rot: -3, key: 'dossier',
      onClosing: () => { if (activeTyping) activeTyping.stop(); stopAssess(); },
      onClose: () => { renderStack(); stack.classList.remove('lifted'); prev.remove(); next.remove(); fileCard = null; },
    });
    v.wrap.append(prev, next);
    renderFile();
  }

  function setCover(open) {
    coverOpen = open;
    if (!fileCard) return;
    $('.cover', fileCard).classList.toggle('open', open);
    $('.close-cover', fileCard).style.visibility = open ? 'visible' : 'hidden';
    if (!open) { if (activeTyping) activeTyping.stop(); stopAssess(); }
  }

  function renderFile() {
    const c = chars[cur], card = fileCard; if (!card) return;
    const num = String(c.number || cur + 1).padStart(2, '0');
    // cover
    $('.face.front', card).innerHTML = `
      <div class="cover-tab">CONFIDENTIAL</div>
      <figure class="cover-photo"><img src="${esc(c.portrait)}" alt="Portrait of ${esc(c.name)}">${CLIP}</figure>
      <div class="cover-label">
        <p class="no">FILE No. ${num} · ${esc(site.year || '')}</p>
        <h2>${esc(c.name)}</h2>
        <p class="role">${esc(c.role || 'Role to be assigned')}</p>
        ${c.tagline ? `<p class="tagline">“${esc(c.tagline)}”</p>` : ''}
        <p class="blurb${c.blurb ? '' : ' blank'}">${esc(c.blurb || '[ Description to be filed. ]')}</p>
      </div>
      <div class="cover-stamp">CONFIDENTIAL</div>
      <button class="open-btn">Open the file</button>`;
    $('.open-btn', card).addEventListener('click', () => { setCover(true); tick(true); renderPage(); });
    // header
    $('.file-head h3', card).textContent = c.name;
    $('.file-head span', card).textContent = c.role || '';
    // tabs
    const tabs = $('.tabs', card); tabs.innerHTML = '';
    TABS.forEach(([id, label]) => {
      const b = el('button', id === tab ? 'on' : '', esc(label)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === tab);
      b.addEventListener('click', () => { tab = id; renderFile(); });
      tabs.appendChild(b);
    });
    // chips
    const chips = $('.chips', card); chips.innerHTML = '';
    chars.forEach((ch, i) => {
      const b = el('button', i === cur ? 'on' : '', String(i + 1)); b.title = ch.name; b.setAttribute('aria-label', ch.name);
      b.addEventListener('click', () => { if (i !== cur) go(i - cur, i); });
      chips.appendChild(b);
    });
    setCover(coverOpen);
    renderPage();
  }

  async function renderPage() {
    const c = chars[cur], host = $('.pages', fileCard), my = ++pageToken;
    if (activeTyping) activeTyping.stop();
    stopAssess();
    host.scrollTop = 0; host.innerHTML = '';
    const page = el('div', 'page'); host.appendChild(page);
    const empty = (h, m) => { page.innerHTML = `<p class="empty"><b>${h}</b><br>${m}</p>`; };

    if (tab === 'backstory' || tab === 'assessment') {
      const isB = tab === 'backstory';
      if (!coverOpen) return; /* the file is shut: nothing is typed or read until it is opened */
      const txt = await fetchText(isB ? c.backstory : c.assessment);
      if (my !== pageToken || !coverOpen) return;
      if (!txt) return empty('NOT YET FILED', `This part of ${esc(c.short || c.name)}’s file is still being typed up.`);
      const sheet = el('div', 'sheet-paper');
      sheet.innerHTML = `<div class="page-head"><span>${isB ? 'Personnel file — Background' : 'Recruitment assessment'}</span><span>Subject: ${esc(c.name)}</span></div><div class="stampmark">CONFIDENTIAL</div><div class="host"></div>`;
      page.appendChild(sheet);
      if (!isB) {
        const v = voiceOver(c.assessmentAudio || `assets/characters/${c.slug}/recruitment.mp3`, 'hear a summary');
        const row = el('div', 'voice-row'); row.appendChild(v.btn);
        $('.host', sheet).before(row);
        assessVoice = v; v.start(); /* reads as soon as the assessment is shown; the button pauses or replays it */
      }
      typeInto($('.host', sheet), txt, `${c.slug}:${tab}`);
    } else if (tab === 'photos' || tab === 'docs') {
      const items = tab === 'photos' ? c.photos : c.documents;
      if (!items || !items.length) return empty('NOTHING FILED', 'No items have been placed in this folder.');
      const g = el('div', 'gallery' + (tab === 'docs' ? ' docs' : ''));
      items.forEach((it) => {
        const f = el('figure'); f.tabIndex = 0; f.setAttribute('role', 'button'); f.setAttribute('aria-label', `View: ${it.title}`);
        f.innerHTML = `<div class="pic"><img loading="lazy" src="${esc(it.src)}" alt="${esc(it.title)}"></div><figcaption>${esc(it.title)}</figcaption>`;
        const open = () => lightbox(it, $('img', f), tab === 'docs');
        f.addEventListener('click', open); f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
        g.appendChild(f);
      });
      page.appendChild(g);
    } else {
      if (!c.sheet) return empty('CHARACTER SHEET', 'To be issued.');
      const wrap = el('div', 'sheet-view');
      if (isPdf(c.sheet)) { wrap.innerHTML = `<div class="sheet-bar"><span>${esc(c.name)} — Adventurer Sheet</span><a target="_blank" rel="noopener" href="${esc(c.sheet)}">Open in new tab ↗</a><a download href="${esc(c.sheet)}">Download</a></div><iframe title="${esc(c.name)} character sheet" src="${esc(c.sheet)}"></iframe>`; page.style.padding = '0'; page.style.height = '100%'; wrap.style.height = '100%'; }
      else { wrap.innerHTML = `<img src="${esc(c.sheet)}" alt="Character sheet for ${esc(c.name)}" style="cursor:zoom-in">`; $('img', wrap).addEventListener('click', (e) => lightbox({ src: c.sheet, title: `${c.name} — Character Sheet` }, e.target, true)); }
      page.appendChild(wrap);
    }
  }

  function go(delta, absolute) {
    const n = chars.length; if (!fileCard || !n) return;
    cur = absolute != null ? absolute : (cur + delta + n) % n;
    renderFile();
    if (!reduced) fileCard.animate([{ opacity: 0, transform: `translateX(${delta > 0 ? 60 : -60}px) rotate(${delta > 0 ? 1.5 : -1.5}deg)` }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'ease-out' });
  }

  function lightbox(it, fromEl, isDoc) {
    const card = el('div', 'card lightbox' + (isDoc ? ' doc' : ''), `<button class="x" aria-label="Close the picture">×</button><img class="lb-img" src="${esc(it.src)}" alt="${esc(it.title)}"><p class="lb-cap">${esc(it.title)}</p>`);
    openView({ from: fromEl, card, rot: 2 });
  }

  /* ================= BOOKS ================= */
  function renderBooks() {
    const wrap = $('#books'); wrap.innerHTML = '';
    (site.books || []).forEach((bk) => {
      const b = el('button', 'book', `<span>${esc(bk.title)}${bk.subtitle ? `<small>${esc(bk.subtitle)}</small>` : ''}</span><i></i>`);
      b.style.setProperty('--bc', bk.color || '#444'); b.setAttribute('aria-label', `Open ${bk.title}`);
      b.addEventListener('click', () => openBook(bk, b));
      wrap.appendChild(b);
      wrap.appendChild(el('span', 'bk-label l' + wrap.querySelectorAll('.book').length, esc(bk.title)));
    });
    wrap.appendChild(el('span', 'books-tag', 'Rulebooks'));
  }
  function openBook(bk, from) { return openPdf(bk.title, bk.pdf, from); }
  async function openPdf(title, pdf, from) {
    const card = el('div', 'card pdf-card');
    card.innerHTML = `<button class="x" aria-label="Close">×</button><div class="pdf-head"><h2>${esc(title)}</h2><a target="_blank" rel="noopener" href="${esc(pdf)}">Open in new tab ↗</a><a download${pdf.startsWith('blob:') ? `="${esc(title)}.pdf"` : ''} href="${esc(pdf)}">Download</a></div><div class="pdf-body" style="flex:1;display:flex;min-height:0"></div><p class="pdf-note">If it doesn’t show (some phones can’t display PDFs here), use “Open in new tab”.</p>`;
    const body = $('.pdf-body', card);
    let ok = true;
    if (!pdf.startsWith('blob:')) { try { const r = await fetch(pdf, { method: 'HEAD' }); ok = r.ok; } catch { ok = true; } }
    if (ok) body.innerHTML = `<iframe title="${esc(title)}" src="${esc(pdf)}" style="flex:1"></iframe>`;
    else body.innerHTML = `<p class="empty"><b>NOT YET SHELVED</b><br>This hasn’t been added to the office yet.</p>`;
    openView({ from, card, rot: 3 });
  }

  /* ================= boot ================= */
  $('#letterBtn').addEventListener('click', openLetter);
  $('#newsBtn').addEventListener('click', openNotice);
  /* ================= LITTLE NOVELTIES (nothing here matters) ================= */
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const pt = (e, b) => { if (e && e.clientX) return [e.clientX, e.clientY]; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const actx = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch { return null; } };
  let toastEl = null, toastT = 0;
  function toast(html, x, y, ms = 3600) {
    if (!toastEl) { toastEl = el('div', 'nv-toast'); toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.innerHTML = html; toastEl.classList.remove('on'); toastEl.style.left = '0px'; toastEl.style.top = '0px';
    const w = toastEl.offsetWidth, h = toastEl.offsetHeight;
    toastEl.style.left = Math.min(Math.max(x - w / 2, 8), innerWidth - w - 8) + 'px';
    toastEl.style.top = (y - h - 20 < 8 ? y + 24 : y - h - 20) + 'px';
    void toastEl.offsetWidth; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms);
  }
  const sayAt = (btn, lines, ms) => btn.addEventListener('click', (e) => { const [x, y] = pt(e, btn); tick(true); toast(esc(pick(lines)), x, y, ms); });
  const stageXY = (cx, cy) => { const r = stage.getBoundingClientRect(), k = r.width / 1600; return [(cx - r.left) / k, (cy - r.top) / k]; };

  // lamp
  const lampdim = $('#lampdim');
  $('#nvLamp').addEventListener('click', () => { tick(true); lampdim.classList.toggle('on'); });

  // bottles, paintings
  sayAt($('#nvBottles'), ['Empty. It has been for some time.', 'A cork, a label and a lingering regret.', 'Not that one. The other one. Also empty.', 'Two fingers’ worth of something. Not for you.'], 3400);
  sayAt($('#nvArtS'), ['“The Director”, oil on canvas. He swears it was painted from life. The cigar was not in the commission.', '“Portrait of a Gentleman at Leisure”. The eyes follow you round the room, and that is no accident.'], 4200);
  sayAt($('#nvArtL'), ['“Parkland with a Distant Hall”, oil on canvas, unsigned. It came with the lease.', '“A Country Seat”. Nobody in the office has ever been there.'], 4200);

  // telephone: rings now and then; click to answer
  const phone = $('#nvPhone');
  const OPERATOR = ['“Number, please?”', '“Hold the line, please. Hold the line.”', '“I’m sorry, caller. That line is engaged.”', '“Cairo exchange. One moment.”', '“Trunk call for you. No, wait. Not for you.”', '“There’s a gentleman here who says you’ll know him. He won’t say who.”', '“I’m putting you through. …I’m sorry. I’ve put you through to the sea.”', '“You’re through. …Hello? …Hello?”'];
  let ringing = false, ringTimers = [];
  function ringBell() {
    if (!soundOn) return; const a = actx(); if (!a) return; const t0 = a.currentTime;
    const out = a.createGain(); out.gain.value = 0; out.connect(a.destination);
    [400, 450].forEach((f) => { const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(out); o.start(t0); o.stop(t0 + 1.2); });
    const lfo = a.createOscillator(), depth = a.createGain(); lfo.frequency.value = 22; depth.gain.value = 0.05; lfo.connect(depth); depth.connect(out.gain); lfo.start(t0); lfo.stop(t0 + 1.2);
    [[0, .4], [.6, 1]].forEach(([s0, e0]) => { out.gain.setValueAtTime(.07, t0 + s0); out.gain.setValueAtTime(0, t0 + e0); });
  }
  function stopRinging() { ringing = false; ringTimers.forEach(clearTimeout); ringTimers = []; phone.classList.remove('ringing'); }
  function startRinging() {
    if (document.documentElement.dataset.page === 'cabin') return; /* no telephone in the cabin */
    if (document.hidden || document.body.classList.contains('viewing') || ringing) return;
    ringing = true; phone.classList.add('ringing');
    for (let i = 0; i < 3; i++) ringTimers.push(setTimeout(ringBell, i * 2600));
    ringTimers.push(setTimeout(stopRinging, 3 * 2600 + 600));
  }
  const scheduleRing = (min, max) => setTimeout(() => { startRinging(); scheduleRing(90000, 210000); }, min + Math.random() * (max - min));
  scheduleRing(40000, 90000);
  phone.addEventListener('click', (e) => {
    const was = ringing; stopRinging(); tick(true); const [x, y] = pt(e, phone);
    toast(esc(was ? pick(OPERATOR) : pick(['The line is dead. Perhaps it only rings when it wants to.', 'No one is calling. Yet.', ...OPERATOR])), x, y, 4200);
  });

  // pipe smoke
  $('#nvPipe').addEventListener('click', () => {
    tick(true); if (reduced) return;
    const layer = $('.novel-layer');
    for (let i = 0; i < 7; i++) setTimeout(() => {
      const sm = el('span', 'smoke'); sm.style.left = (252 + Math.random() * 14) + 'px'; sm.style.top = (462 + Math.random() * 6) + 'px'; sm.style.setProperty('--dx', (Math.random() * 60 - 20) + 'px');
      layer.appendChild(sm); setTimeout(() => sm.remove(), 3500);
    }, i * 320);
  });

  // hourglass
  $('#nvHour').addEventListener('click', (e) => {
    const [x, y] = pt(e, $('#nvHour')); tick(true);
    const svg = '<span class="hg-wrap" style="display:block"><svg class="hg" viewBox="0 0 40 58" aria-hidden="true"><defs><clipPath id="hgt"><path d="M7 5 H33 L21 25 H19 Z"/></clipPath><clipPath id="hgb"><path d="M19 33 H21 L33 53 H7 Z"/></clipPath></defs><g clip-path="url(#hgt)"><rect class="sand top" x="5" y="5" width="30" height="20"/></g><g clip-path="url(#hgb)"><rect class="sand bot" x="5" y="33" width="30" height="20"/></g><line class="stream" x1="20" y1="25" x2="20" y2="52"/><path class="frame" d="M7 5 H33 M7 53 H33 M7 5 L19 25 L19 33 L7 53 M33 5 L21 25 L21 33 L33 53"/></svg></span>';
    const sl = (window.CaseOffice && window.CaseOffice.sessionHtml && window.CaseOffice.sessionHtml()) || '';
    toast(svg + '<small>Time is running.</small>' + sl, x, y, sl ? 9000 : 7600);
  });

  // plate: stamp it
  const plate = $('.plate');
  if (plate) {
    plate.removeAttribute('aria-hidden'); plate.setAttribute('role', 'button'); plate.tabIndex = 0; plate.setAttribute('aria-label', 'Stamp the paper');
    const STAMPS = ['CONFIDENTIAL', 'RECEIVED', 'URGENT', 'DESTROY AFTER READING', 'APPROVED', 'NOT FOR CIRCULATION'];
    const stamps = [];
    const press = (e) => {
      const [cx, cy] = pt(e, plate); const [sx, sy] = stageXY(cx, cy);
      const st = el('div', 'stamp', pick(STAMPS)); st.style.left = (sx + Math.random() * 60 + 20) + 'px'; st.style.top = (sy + 70 + Math.random() * 40) + 'px'; st.style.setProperty('--r', (Math.random() * 24 - 12).toFixed(1) + 'deg');
      stage.appendChild(st); stamps.push(st);
      const a = actx(); if (soundOn && a) { const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + .12); g.gain.setValueAtTime(.45, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + .22); }
      setTimeout(() => st.classList.add('gone'), 5200); setTimeout(() => st.remove(), 6500);
      while (stamps.length > 5) stamps.shift().remove();
    };
    plate.addEventListener('click', press);
    plate.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(e); } });
  }

  // tear-off calendar (starts on 4 October 1934, the date of Harcourt's contract)
  const cal = $('#nvCal'); let calN = 0;
  const SAYINGS = ['Mind the step.', 'Tea at four.', 'Post early.', 'Keep your powder dry.', 'Look before you leap.', 'A stitch in time.', 'Pack a spare.', 'Trust, but verify.', 'Never wire in anger.', 'Carry a torch.', 'Fine at Cairo.', 'Hat. Coat. Go.'];
  function paintCal() {
    const d = new Date(1934, 9, 4 + calN);
    $('.cal-month', cal).textContent = d.toLocaleString('en-GB', { month: 'long' }).toUpperCase() + ' ' + d.getFullYear();
    $('.cal-day', cal).textContent = d.getDate();
    $('.cal-dow', cal).textContent = d.toLocaleString('en-GB', { weekday: 'long' });
    $('.cal-note', cal).textContent = SAYINGS[(calN * 5 + d.getDate()) % SAYINGS.length];
  }
  paintCal();
  cal.addEventListener('click', () => {
    tick(true);
    if (!reduced) { const old = $('.cal-sheet', cal).cloneNode(true); old.classList.add('torn'); cal.appendChild(old); setTimeout(() => old.remove(), 800); }
    calN++; paintCal();
  });

  // crumpled telegrams: a random vague one each click
  let telegrams = null, bag = [];
  const PLACES = ['LUXOR', 'ALEXANDRIA', 'PORT SAID', 'KHARTOUM', 'MANAUS', 'BELIZE', 'MÉRIDA', 'CADIZ', 'VALLETTA', 'ISTANBUL', 'LISBON', 'ASWAN'];
  $('#nvPaper').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (!telegrams) {
      const t = await fetchText('data/telegrams.txt');
      telegrams = (t || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
      if (!telegrams.length) telegrams = ['Nothing to report stop the paper is blank stop'];
    }
    if (!bag.length) { bag = telegrams.map((_, i) => i).sort(() => Math.random() - 0.5); }
    const body = telegrams[bag.pop()];
    const html = esc(body.toUpperCase()).replace(/\[SMUDGED\]|▒+/g, '<span class="blot"></span>');
    const h = 1 + Math.floor(Math.random() * 12), m = String(Math.floor(Math.random() * 60)).padStart(2, '0');
    const card = el('div', 'card telegram-card', `<button class="x" aria-label="Close the telegram">×</button><div class="tg-head"><span>POST OFFICE TELEGRAMS</span><i>★</i></div><div class="tg-meta"><span>Handed in at <b>${esc(pick(PLACES))}</b></span><span>${h}.${m} ${Math.random() < .5 ? 'A.M.' : 'P.M.'}</span><span>No. ${100 + Math.floor(Math.random() * 900)}</span></div><p class="tg-body">${html}</p><div class="tg-foot">found screwed up, smoothed out</div>`);
    openView({ from: btn, card, rot: (Math.random() * 6 - 3) });
  });

  // the line at the top changes now and then
  (() => {
    const hint = $('#hint'); if (!hint || document.documentElement.dataset.page === 'cabin') return; /* the cabin has its own lines (js/cabin.js) */
    const LINES = ['PLEASE DO NOT DISTURB THE PAPER BALLS', 'THE TELEPHONE IS SAID TO RING FOR THE RIGHT CALLER', 'WEATHER: FINE AT CAIRO. ELSEWHERE, UNCERTAIN.', 'HAVE YOU TRIED THE LAMP?', 'SPOTTED: A PIPE, SUSPICIOUSLY WARM', 'TEA STOCKS HOLD STEADY. NERVES DO NOT.', 'THE DRAWERS ARE NOT ALL FOR YOU', 'LOCAL MAN FINDS DESK; DESK FINDS HIM', 'AIRSHIPS A PASSING FANCY, SAYS MAN IN AIRSHIP', 'NEED TO ROLL? THE PENS KNOW THE ODDS', 'THE LEDGER ON THE SHELF WANTS YOUR NAME', 'THE STRONG ROOM OPENS FOR THE RIGHT NUMBER', 'THE BASKET IS NOT AS EMPTY AS IT LOOKS', 'SOMEONE HAS LEFT THEIR COAT. AGAIN.'];
    let i = 0;
    setInterval(() => {
      if (hint.classList.contains('gone') || innerWidth / innerHeight < 0.9 || document.hidden) return;
      hint.style.opacity = 0;
      setTimeout(() => { hint.dataset.rot = '1'; hint.textContent = LINES[i++ % LINES.length]; hint.style.opacity = ''; }, 600);
    }, 11000);
  })();

  /* ================= DIRECTOR'S CABINET: coded drawers ================= */
  /* The files are encrypted (AES-GCM, key from the code) so the code and the contents are not in the page source. */
  let dirData = null;
  const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  async function unlockDirector(code) {
    if (!(window.crypto && crypto.subtle)) return 'nosecure';
    const meta = await fetch('data/director.json', { cache: 'no-cache' }).then((r) => r.json());
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(meta.salt), iterations: meta.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let manifest;
    try { manifest = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(meta.iv) }, key, unb64(meta.ct)))); }
    catch { return false; }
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
    dirData = { drawers };
    return true;
  }
  function openKeypad(from, idx) {
    let code = '', busy = false, fails = 0;
    const keys = ['1','2','3','4','5','6','7','8','9','CLEAR','0','ENTER'].map((k) => `<button type="button" data-k="${k}" class="${k.length > 1 ? 'fn' : ''}" aria-label="${k.length > 1 ? k.toLowerCase() : 'digit ' + k}">${k}</button>`).join('');
    const card = el('div', 'card keypad-card', `<button class="x" aria-label="Close the keypad">×</button><span class="kp-stamp">RESTRICTED</span><h2>Director’s Files</h2><p class="kp-sub">Enter the three-figure code</p><div class="kp-window" aria-live="polite"><span></span><span></span><span></span></div><p class="kp-msg" role="status">&nbsp;</p><div class="kp-keys">${keys}</div>`);
    const win = $$('.kp-window span', card), msg = $('.kp-msg', card);
    const paint = () => win.forEach((w, i) => { w.textContent = code[i] || ''; });
    const say = (t, cls) => { msg.textContent = t || '\u00a0'; msg.className = 'kp-msg' + (cls ? ' ' + cls : ''); };
    async function submit() {
      if (busy || code.length < 3) return;
      busy = true; say('CHECKING…');
      let ok = false;
      try { ok = await unlockDirector(code); } catch { ok = 'error'; }
      if (ok === true) {
        say('ACCESS GRANTED', 'good');
        setTimeout(() => { closeTop(); setTimeout(() => openDrawer(idx, from, dirData.drawers), reduced ? 0 : 520); }, reduced ? 200 : 650);
        return;
      }
      if (ok === 'nosecure') say('NEEDS A SECURE (https) PAGE', 'bad');
      else if (ok === 'error') say('COULD NOT READ THE FILES', 'bad');
      else {
        fails++; say(fails >= 3 ? 'LOCKED OUT — WAIT A MOMENT' : 'ACCESS DENIED', 'bad');
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      }
      code = ''; paint();
      setTimeout(() => { busy = false; if (ok !== true) say(''); }, fails >= 3 ? 3000 : 900);
    }
    const press = (k) => {
      if (busy) return; tick(true);
      if (k === 'CLEAR') code = '';
      else if (k === 'ENTER') return submit();
      else if (code.length < 3) code += k;
      paint(); say('');
      if (code.length === 3) setTimeout(submit, 220);
    };
    $$('.kp-keys button', card).forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
    card.addEventListener('keydown', (e) => {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); if (!busy) { code = code.slice(0, -1); paint(); } }
    });
    openView({ from, card, rot: -3 });
  }
  $$('.o-cab2 .drawer').forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.i; return dirData ? openDrawer(i, b, dirData.drawers) : openKeypad(b, i); }));
  $$('.o-cab .drawer').forEach((b) => b.addEventListener('click', () => openDrawer(+b.dataset.i, b)));
  $('.env').style.setProperty('--me', homog(300, 190, LETTER_QUAD));
  $('#stackBtn').addEventListener('click', () => { if (chars.length) openDossier(); });
  buildScene();

  const CO = window.CaseOffice = Object.assign(window.CaseOffice || {}, {
    $, $$, el, esc, pick, pt, tick, toast, actx, fetchText, openView, closeTop, openDrawer, lightbox, stageXY, reduced,
    soundOn: () => soundOn, chars: () => chars, stage,
    openDossierFor: (i, from) => { if (!chars.length) return; if (i != null && i >= 0 && i < chars.length) cur = i; openDossier(from); },
  });
  CO.ready = Promise.all([
    fetch('data/site.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({})),
    fetch('data/characters.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({ characters: [] })),
  ]).then(([s, d]) => {
    site = Object.assign(site, s); chars = d.characters || [];
    $('#plateTitle').textContent = (site.title || 'The Case Office').toUpperCase();
    $('#plateYear').textContent = site.year || '';
    document.title = `${site.title} — Outgunned Adventure`;
    renderStack(); renderBooks();
  }).catch((e) => { console.error(e); $('#hint').textContent = 'Could not load the data files. If testing locally, serve the folder (python -m http.server) rather than opening index.html directly.'; });
})();
