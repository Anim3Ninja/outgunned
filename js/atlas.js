/* The Atlas: a map folio lying on the lower bunk.
   Pages are base map images; the route is drawn over them from data/atlas.json, so the Director can unlock more legs and pages later
   by flipping "unlocked" to true (or preview them with ?unlock=all). Positions are longitude/latitude and are projected here with the
   same Mercator frame each map was drawn in. */
(() => {
  'use strict';
  const CO = window.CaseOffice;
  if (!CO) return;
  const { $, el, esc, tick, openView, reduced } = CO;
  const btn = $('#cabAtlas');
  if (!btn) return;
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (n, a = {}, parent) => { const e = document.createElementNS(NS, n); Object.keys(a).forEach((k) => e.setAttribute(k, a[k])); if (parent) parent.appendChild(e); return e; };
  const all = new URLSearchParams(location.search).get('unlock') === 'all';
  const dataP = fetch('data/atlas.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const my = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2));
  const PAGE_MARKS = { egypt: ['cairo', 'site', 'aero'], nile: ['cairo', 'site', 'aero'], cairo: ['cairo', 'aero'], air: ['cairo', 'site', 'aero'], world: ['cairo'] };
  const SIDE = { cairo: 'l', harun: 'l', site: 'r', aero: 'r' };
  const DASH = { steamer: null, airship: '16 9', road: '4 8' };
  let lastPage = 'egypt', showRoute = true;

  function projector(f) {
    const [x0, y0, x1, y1] = f.neat, mx = (x1 - x0) / ((f.lon[1] - f.lon[0]) * Math.PI / 180), myk = (y1 - y0) / (my(f.lat[1]) - my(f.lat[0]));
    return (lon, lat) => [x0 + (lon - f.lon[0]) * Math.PI / 180 * mx, y1 - (my(lat) - my(f.lat[0])) * myk];
  }

  async function open(from) {
    const data = await dataP;
    if (!data) return;
    const ok = (o) => all || o.unlocked;
    const pages = data.pages.filter(ok), legs = data.legs.filter(ok), marks = data.marks.filter(ok);
    if (!pages.length) return;
    const card = el('div', 'card atlas-card');
    card.innerHTML = `<button class="x" aria-label="Close the atlas">×</button>
      <div class="atl-head"><h2>The Atlas</h2><p class="atl-sub"></p></div>
      <div class="atl-tabs" role="tablist" aria-label="Maps in the atlas"></div>
      <div class="atl-map" tabindex="0" aria-label="Map: drag to move, scroll or pinch to zoom">
        <div class="atl-stage"><img class="atl-img" alt="" draggable="false" decoding="async"><svg class="atl-svg" xmlns="${NS}"></svg></div>
        <div class="atl-ctl">
          <button data-z="in" aria-label="Zoom in" title="Zoom in">+</button><button data-z="out" aria-label="Zoom out" title="Zoom out">−</button><button data-z="fit" aria-label="Show the whole map" title="Whole map">⤢</button>
          <button data-r class="atl-route" aria-pressed="true" title="Show or hide the route our party took">Route</button>
        </div>
        <p class="atl-load">Turning the page…</p>
      </div>
      <div class="atl-foot"><p class="atl-cap"></p><div class="atl-key"></div></div>`;
    const tabs = $('.atl-tabs', card), vp = $('.atl-map', card), stage = $('.atl-stage', card), img = $('.atl-img', card), svg = $('.atl-svg', card), sub = $('.atl-sub', card), cap = $('.atl-cap', card), keyBox = $('.atl-key', card), loading = $('.atl-load', card), routeBtn = $('[data-r]', card);
    const S = { s: 1, tx: 0, ty: 0, fit: 1, page: null, k: 1, marks: [] };
    const apply = () => { stage.style.transform = `translate(${S.tx}px,${S.ty}px) scale(${S.s})`; S.marks.forEach((m) => m.setAttribute('transform', `translate(${m._x} ${m._y}) scale(${1 / S.s})`)); };
    function clamp() {
      const p = S.page, vw = vp.clientWidth, vh = vp.clientHeight, w = p.frame.w * S.s, h = p.frame.h * S.s, keep = 80;
      S.tx = Math.min(vw - keep, Math.max(keep - w, S.tx)); S.ty = Math.min(vh - keep, Math.max(keep - h, S.ty));
      if (w < vw) S.tx = (vw - w) / 2; if (h < vh) S.ty = (vh - h) / 2;
    }
    function fit() {
      const p = S.page; if (!p) return;
      const vw = vp.clientWidth, vh = vp.clientHeight; if (!vw || !vh) return;
      S.fit = Math.min(vw / p.frame.w, vh / p.frame.h); S.s = S.fit; S.tx = (vw - p.frame.w * S.s) / 2; S.ty = (vh - p.frame.h * S.s) / 2; apply();
    }
    function zoomAt(f, cx, cy) {
      const ns = Math.min(S.fit * 10, Math.max(S.fit * .9, S.s * f)), r = ns / S.s;
      S.tx = cx - (cx - S.tx) * r; S.ty = cy - (cy - S.ty) * r; S.s = ns; clamp(); apply();
    }
    // ---- drawing the route over the page
    function drawRoute(p, animate) {
      svg.innerHTML = ''; S.marks = [];
      const f = p.frame, pr = projector(f), k = f.w / 1700;
      svg.setAttribute('viewBox', `0 0 ${f.w} ${f.h}`); svg.setAttribute('width', f.w); svg.setAttribute('height', f.h);
      const defs = svgEl('defs', {}, svg);
      const clip = svgEl('clipPath', { id: 'atlClip' }, defs); svgEl('rect', { x: f.neat[0], y: f.neat[1], width: f.neat[2] - f.neat[0], height: f.neat[3] - f.neat[1] }, clip);
      const g = svgEl('g', { 'clip-path': 'url(#atlClip)', class: 'atl-leggroup' }, svg);
      const lab = svgEl('g', { class: 'atl-labels' }, svg);
      let t = 0;
      const drawn = [];
      legs.forEach((leg, i) => {
        const pts = leg.pts.map(([lo, la]) => pr(lo, la));
        if (Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 40 * k) return;
        const inside = pts.some(([x, y]) => x > f.neat[0] - 40 && x < f.neat[2] + 40 && y > f.neat[1] - 40 && y < f.neat[3] + 40);
        if (!inside) return;
        const d = 'M' + pts.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
        const mask = svgEl('mask', { id: 'atlm' + i, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: f.w, height: f.h }, defs);
        const mp = svgEl('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': 120 * k, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, mask);
        const lg = svgEl('g', { mask: `url(#atlm${i})` }, g);
        svgEl('path', { d, fill: 'none', stroke: '#fff8e0', 'stroke-opacity': .85, 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }, lg);
        const line = svgEl('path', { d, fill: 'none', stroke: '#c0261b', 'stroke-width': leg.kind === 'road' ? 4 : 5, 'stroke-linecap': leg.kind === 'road' ? 'round' : 'butt', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }, lg);
        if (DASH[leg.kind]) line.setAttribute('stroke-dasharray', DASH[leg.kind]);
        const len = mp.getTotalLength();
        if (animate && !reduced) { mp.style.strokeDasharray = len; mp.style.strokeDashoffset = len; mp.getBoundingClientRect(); mp.style.transition = `stroke-dashoffset ${Math.max(.9, Math.min(2.6, len / (f.w * .35)))}s ease-in-out ${t}s`; requestAnimationFrame(() => { mp.style.strokeDashoffset = 0; }); t += .9; }
        const mid = mp.getPointAtLength(len / 2);
        drawn.push({ leg, i, x: mid.x, y: mid.y, len });
      });
      drawn.forEach(({ leg, i, x, y }) => {
        const m = svgEl('g', { class: 'atl-badge' }, lab); m._x = x; m._y = y; S.marks.push(m);
        svgEl('circle', { r: 10, fill: '#c0261b', stroke: '#fff8e0', 'stroke-width': 2 }, m); const tx = svgEl('text', { y: 4.5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#fff8e0', 'font-family': 'Georgia,serif' }, m); tx.textContent = String(legs.indexOf(leg) + 1);
      });
      (PAGE_MARKS[p.id] || []).forEach((id) => {
        const mk = marks.find((m) => m.id === id); if (!mk) return;
        const [x, y] = pr(mk.at[0], mk.at[1]); if (x < f.neat[0] || x > f.neat[2] || y < f.neat[1] || y > f.neat[3]) return;
        const m = svgEl('g', { class: 'atl-mark' }, lab); m._x = x; m._y = y; S.marks.push(m);
        if (mk.kind === 'site') { svgEl('path', { d: 'M-7 -7 L7 7 M7 -7 L-7 7', stroke: '#c0261b', 'stroke-width': 4, 'stroke-linecap': 'round' }, m); }
        else if (mk.kind === 'start') { svgEl('circle', { r: 7, fill: '#c0261b', stroke: '#fff8e0', 'stroke-width': 2.5 }, m); }
        else if (mk.kind === 'aero') { svgEl('circle', { r: 8, fill: '#fff8e0', stroke: '#1b2a5c', 'stroke-width': 2.5 }, m); svgEl('path', { d: 'M-5 0 H5 M0 -5 V5', stroke: '#1b2a5c', 'stroke-width': 2 }, m); }
        else { svgEl('rect', { x: -4.5, y: -4.5, width: 9, height: 9, fill: '#fff8e0', stroke: '#1b2a5c', 'stroke-width': 2 }, m); }
        let side = SIDE[id] || 'r'; if (side === 'r' && x > f.neat[2] - 330 * k) side = 'l'; const tx = side === 'l' ? -13 : 13, text = svgEl('text', { x: tx, y: 5, 'text-anchor': side === 'l' ? 'end' : 'start', 'font-size': 15, 'font-style': 'italic', 'font-weight': 700, fill: '#1b1208', 'font-family': 'Georgia,"Times New Roman",serif', 'paint-order': 'stroke', stroke: 'rgba(255,250,232,.92)', 'stroke-width': 4, 'stroke-linejoin': 'round' }, m);
        text.textContent = mk.label;
      });
      svg.classList.toggle('off', !showRoute); keyBox.hidden = !showRoute || !drawn.length;
      keyBox.innerHTML = drawn.map(({ leg }) => `<span><b>${legs.indexOf(leg) + 1}</b>${esc(leg.label)}</span>`).join('');
      apply();
    }
    function showPage(p, animate) {
      S.page = p; lastPage = p.id; loading.hidden = false;
      Array.from(tabs.children).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === p.id)));
      sub.textContent = p.title; cap.textContent = `${p.maker.replace(/\.$/, '')}. ${p.note}.`; const tb = tabs.querySelector(`[data-id="${p.id}"]`); if (tb && tb.scrollIntoView) tb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      img.onload = () => { loading.hidden = true; fit(); drawRoute(p, animate); };
      img.width = p.frame.w; img.height = p.frame.h; stage.style.width = p.frame.w + 'px'; stage.style.height = p.frame.h + 'px';
      if (img.getAttribute('src') === p.image && img.complete) { img.onload(); } else { img.src = p.image; }
    }
    pages.forEach((p) => { const b = el('button', 'atl-tab', esc(p.tab)); b.type = 'button'; b.dataset.id = p.id; b.setAttribute('role', 'tab'); b.addEventListener('click', () => { tick(true); showPage(p, showRoute); }); tabs.appendChild(b); });
    routeBtn.addEventListener('click', () => { tick(true); showRoute = !showRoute; routeBtn.setAttribute('aria-pressed', String(showRoute)); if (showRoute) drawRoute(S.page, true); else { svg.classList.add('off'); keyBox.hidden = true; } });
    card.addEventListener('click', (e) => {
      const z = e.target.closest('[data-z]'); if (!z) return; const cx = vp.clientWidth / 2, cy = vp.clientHeight / 2;
      if (z.dataset.z === 'in') zoomAt(1.5, cx, cy); else if (z.dataset.z === 'out') zoomAt(1 / 1.5, cx, cy); else fit();
    });
    // ---- pan and zoom (mouse, touch, pinch, wheel, keys)
    const ptrs = new Map(); let pinch = null, moved = 0;
    vp.addEventListener('pointerdown', (e) => { if (e.target.closest('.atl-ctl')) return; vp.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); vp.classList.add('grab'); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    vp.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return; const old = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) { S.tx += e.clientX - old[0]; S.ty += e.clientY - old[1]; clamp(); apply(); }
      else if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = vp.getBoundingClientRect(); zoomAt(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pinch = d; }
    });
    const up = (e) => { ptrs.delete(e.pointerId); pinch = null; if (!ptrs.size) vp.classList.remove('grab'); };
    vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', (e) => { e.preventDefault(); const r = vp.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    vp.addEventListener('dblclick', (e) => { const r = vp.getBoundingClientRect(); zoomAt(1.8, e.clientX - r.left, e.clientY - r.top); });
    vp.addEventListener('keydown', (e) => {
      const st = 60, cx = vp.clientWidth / 2, cy = vp.clientHeight / 2; let h = true;
      if (e.key === 'ArrowLeft') S.tx += st; else if (e.key === 'ArrowRight') S.tx -= st; else if (e.key === 'ArrowUp') S.ty += st; else if (e.key === 'ArrowDown') S.ty -= st;
      else if (e.key === '+' || e.key === '=') zoomAt(1.4, cx, cy); else if (e.key === '-') zoomAt(1 / 1.4, cx, cy); else if (e.key === '0') fit(); else h = false;
      if (h) { e.preventDefault(); clamp(); apply(); }
    });
    if (window.ResizeObserver) new ResizeObserver(() => { if (S.page && img.complete && S.s <= S.fit * 1.001) fit(); else if (S.page) { clamp(); apply(); } }).observe(vp);
    openView({ from, card, rot: -1.5 });
    showPage(pages.find((p) => p.id === lastPage) || pages[0], true);
  }
  btn.addEventListener('click', (e) => { tick(true); open(e.currentTarget); });
})();
