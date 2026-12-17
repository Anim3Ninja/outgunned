/* The Cabin: lamp, porthole, cork boards, handout drawers and a few things to poke.
   Uses the small API that app.js exposes as window.CaseOffice. The Director's files (desk drawers) and the
   trunk (Strong Room papers) are wired by app.js and extras.js; this file handles everything else. */
(() => {
  'use strict';
  const CO = window.CaseOffice;
  if (!CO) return;
  const { $, $$, el, esc, pick, pt, tick, toast, actx, openView, openDrawer, lightbox, reduced } = CO;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const params = new URLSearchParams(location.search);

  /* ================= the porthole view ================= */
  const ORDINARY = ['sea-day', 'sea-night', 'sea-sunrise', 'sea-sunset', 'sea-storm'];
  const RARE = ['rare-periscope', 'rare-lights', 'rare-wake'];
  function chooseView() {
    const want = params.get('view'); // for the Director to preview: ?view=storm, ?view=periscope ...
    if (want) { const hit = ORDINARY.concat(RARE).find((n) => n === want || n.endsWith('-' + want)); if (hit) return hit; }
    const lastWasRare = store.get('cabinLastRare', false), lastView = store.get('cabinLastView', '');
    const rare = !lastWasRare && Math.random() < 0.1; // about one load in ten, never twice running
    let v = pick(rare ? RARE : ORDINARY);
    if (!rare && v === lastView && ORDINARY.length > 1) v = pick(ORDINARY.filter((n) => n !== lastView));
    store.set('cabinLastRare', rare); store.set('cabinLastView', v);
    return v;
  }
  $('#cabSeaImg').src = `assets/cabin/${chooseView()}.webp`;

  /* ================= the lamp ================= */
  const lampBtn = $('#cabLamp');
  function setLamp(off) {
    document.body.classList.toggle('lamp-off', off);
    lampBtn.setAttribute('aria-pressed', String(off));
  }
  lampBtn.addEventListener('click', () => { tick(true); setLamp(!document.body.classList.contains('lamp-off')); });
  if (params.get('lamp') === 'off') setLamp(true);

  /* ================= the handout drawers under the bunk ================= */
  let handouts = null;
  /* Drawer A holds the player's pack and the rulebooks (built from data/site.json, the same lists the Office uses);
     B holds Letters, Maps, Newspapers and Official Documents; C holds Props and Player Aids. */
  const GROUPS = [['@pack', '@books'], [0, 1, 2, 3], [4, 5]];
  let site = null;
  $$('[data-pair]').forEach((b) => b.addEventListener('click', async () => {
    tick(true);
    if (!handouts) handouts = await fetch('data/handouts.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({ drawers: [] }));
    if (!site) site = await fetch('data/site.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({}));
    const all = handouts.drawers || [];
    const make = (k) => {
      if (k === '@pack') return { title: 'Player’s Pack', items: (site.pack || []).filter((p) => p.pdf).map((p) => ({ title: p.title, src: p.pdf, kind: 'pdf' })) };
      if (k === '@books') return { title: 'Rulebooks', items: (site.books || []).filter((p) => p.pdf).map((p) => ({ title: p.title, src: p.pdf, kind: 'pdf' })) };
      return all[k];
    };
    const list = GROUPS[+b.dataset.pair].map(make).filter(Boolean);
    if (!list.length) return;
    const first = list.findIndex((d) => (d.items || []).length);
    openDrawer(first < 0 ? 0 : first, b, list);
  }));

  /* ================= the two cork boards ================= */
  const thumb = (p) => String(p || '').replace(/portrait\.jpg$/, 'thumb.jpg');
  const imgTag = (src, fb, alt) => `<img src="${esc(src)}" alt="${esc(alt || '')}" loading="lazy" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${esc(fb || src)}'}">`;
  let npcs = [];

  function pinWall(host, items, big) {
    host.className = 'pinwall ' + (big ? 'big' : 'small');
    host.innerHTML = items.map((it) => imgTag(it.thumb, it.img, '')).join('');
  }

  function openPortfolio(n, from) {
    const notes = (n.notes || []).length ? `<ul class="pf-notes">${n.notes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
    const photos = (n.photos || []).length ? `<div class="pf-photos">${n.photos.map((p, i) => `<figure data-i="${i}" tabindex="0" role="button" aria-label="View: ${esc(p.title || 'photograph')}"><img loading="lazy" src="${esc(p.src)}" alt="${esc(p.title || '')}"><figcaption>${esc(p.title || '')}</figcaption></figure>`).join('')}</div>` : '';
    const card = el('div', 'card portfolio-card', `<button class="x" aria-label="Close the portfolio">×</button><div class="pf-in"><figure class="pf-photo"><img src="${esc(n.portrait)}" alt="Portrait of ${esc(n.name)}"></figure><div class="pf-text"><p class="pf-tab">PORTFOLIO</p><h2>${esc(n.name)}</h2><p class="pf-role">${esc(n.role || '')}</p><p class="pf-blurb">${esc(n.blurb || '')}</p>${notes}${photos}</div></div>`);
    $$('.pf-photos figure', card).forEach((f) => {
      const open = () => lightbox(n.photos[+f.dataset.i], $('img', f), true);
      f.addEventListener('click', open); f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    });
    openView({ from, card, rot: -2 });
  }

  function openBoard(kind, from) {
    tick(true);
    const pcs = kind === 'pc';
    const items = pcs
      ? CO.chars().map((c, i) => ({ i, name: c.short || c.name, role: c.role, thumb: thumb(c.portrait), img: c.portrait }))
      : npcs.map((n, i) => ({ i, name: n.name, role: n.role, thumb: n.portrait, img: n.portrait }));
    const card = el('div', 'card cork-card', `<button class="x" aria-label="Close the board">×</button><h2>${pcs ? 'The Party' : 'People You Have Met'}</h2><p class="cork-sub">${pcs ? 'Click a portrait to open that character’s file.' : 'Click a portrait to open their portfolio.'}</p><div class="cork-grid"></div>`);
    const grid = $('.cork-grid', card);
    if (!items.length) grid.innerHTML = '<p class="cork-empty">Nobody has been pinned up yet.</p>';
    items.forEach((it) => {
      const b = el('button', 'pin', `${imgTag(it.thumb, it.img, it.name)}<b>${esc(it.name)}</b>${it.role ? `<small>${esc(it.role)}</small>` : ''}`);
      b.type = 'button'; b.setAttribute('aria-label', (pcs ? 'Open the file: ' : 'Open the portfolio: ') + it.name);
      b.addEventListener('click', () => { tick(true); if (pcs) CO.openDossierFor(it.i, b); else openPortfolio(npcs[it.i], b); });
      grid.appendChild(b);
    });
    openView({ from, card, rot: -2 });
  }
  $('#cabBoardL').addEventListener('click', (e) => openBoard('pc', e.currentTarget));
  $('#cabBoardR').addEventListener('click', (e) => openBoard('npc', e.currentTarget));

  Promise.all([
    CO.ready,
    fetch('data/cabin.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]).then(([, cfg]) => {
    npcs = (cfg && cfg.npcs) || [];
    pinWall($('#wallL'), CO.chars().map((c) => ({ thumb: thumb(c.portrait), img: c.portrait })), false);
    pinWall($('#wallR'), npcs.map((n) => ({ thumb: n.portrait, img: n.portrait })), npcs.length <= 6);
  });

  /* ================= things to poke (nothing here matters) ================= */
  const say = (id, lines, ms = 4000) => $(id).addEventListener('click', (e) => { const [x, y] = pt(e, e.currentTarget); tick(true); toast(esc(pick(lines)), x, y, ms); });
  say('#cabBlanket', [
    'You lift the kicked-down blanket. A single sock, a hairpin and a smell of damp wool.',
    'Under the blanket: a crumpled railway timetable and a boiled sweet, fused to the sheet.',
    'The blanket is rough as a doormat. Whoever slept here slept badly.',
  ], 4400);
  say('#cabBasin', ['Cold water that tastes of tin, and a cake of soap the size of a biscuit.', 'You wash your hands. The towel is no help.', 'The enamel is chipped in the shape of a small continent.']);
  say('#cabTowel', ['The towel is damp, and has been since before you boarded.', 'Threadbare. It has dried a great many strangers.', 'It sways, as though someone has only just let go of it.']);
  say('#cabCoat', [
    'You check the pockets… a comb with three teeth missing.',
    'You check the pockets… a theatre ticket stub and a boiled sweet.',
    'You check the pockets… an unsent postcard: “Weather fine. Wish you were here. Wish I were, too.”',
    'You check the pockets… a pencil stub and a folded timetable for a railway that does not run.',
    'You check the pockets… a hat-check ticket, number 41, and a sixpence.',
    'You check the pockets… nothing but lint, and a faint smell of pipe smoke.',
  ], 4600);

  // the tap: a drip, and a drop of sound
  $('#cabTap').addEventListener('click', (e) => {
    const [x, y] = pt(e, e.currentTarget); tick(true);
    if (CO.soundOn()) {
      const a = actx();
      if (a) { const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(380, t + .09); g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + .18); }
    }
    toast(esc(pick(['Drip. …Drip. …Drip.', 'The tap coughs, then lets fall a single brown drop.', 'You tighten it. It drips anyway. A rust stain says it always has.'])), x, y, 3600);
  });

  // the pillow on the neat bunk hides a note
  $('#cabPillow').addEventListener('click', (e) => {
    tick(true);
    const card = el('div', 'card prop-card note', '<button class="x" aria-label="Put it back">×</button><p class="hand">To whoever has the upper bunk:<br>please stop kicking your blankets off.<br>They land on my feet.</p><small>— the lower bunk</small>');
    openView({ from: e.currentTarget, card, rot: (Math.random() * 8 - 4) });
  });

  /* ================= the line at the top ================= */
  (() => {
    const hint = $('#hint'); if (!hint) return;
    const LINES = ['HAVE YOU TRIED THE LAMP?', 'THE DESK DRAWERS ARE LOCKED. NATURALLY.', 'THE TRUNK OPENS FOR THE RIGHT NUMBER', 'SOMEONE HAS KICKED THEIR BLANKETS OFF. AGAIN.', 'THE TAP DRIPS. IT HAS ALWAYS DRIPPED.', 'THE UPPER BUNK IS NOT THE BETTER BUNK', 'CHECK UNDER THE PILLOW', 'THE SEA IS OUT THERE, SOMEWHERE', 'NEED TO ROLL? THE DICE ARE IN THE TOOLBAR', 'THE COAT HAS POCKETS. THE POCKETS HAVE SECRETS. MOSTLY LINT.'];
    let i = 0;
    setInterval(() => {
      if (hint.classList.contains('gone') || document.hidden) return;
      hint.style.opacity = 0;
      setTimeout(() => { hint.textContent = LINES[i++ % LINES.length]; hint.style.opacity = ''; }, 600);
    }, 11000);
  })();
})();
