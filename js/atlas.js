/* The Atlas: a map folio lying on the lower bunk. Pages are finished map images (data/atlas.json); the Director can add or unlock pages
   by flipping "unlocked" to true (or preview them with ?unlock=all). */
(() => {
  'use strict';
  const CO = window.CaseOffice;
  if (!CO) return;
  const { $, el, esc, tick, openView } = CO;
  const btn = $('#cabAtlas');
  if (!btn) return;
  const all = new URLSearchParams(location.search).get('unlock') === 'all';
  const dataP = fetch('data/atlas.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  let lastPage = 'egypt';

  async function open(from) {
    const data = await dataP;
    if (!data) return;
    const ok = (o) => all || o.unlocked;
    const pages = data.pages.filter(ok);
    if (!pages.length) return;
    const card = el('div', 'card atlas-card');
    card.innerHTML = `<button class="x" aria-label="Close the atlas">×</button>
      <div class="atl-head"><h2>The Atlas</h2><p class="atl-sub"></p></div>
      <div class="atl-tabs" role="tablist" aria-label="Maps in the atlas"></div>
      <div class="atl-map" tabindex="0" aria-label="Map: drag to move, scroll or pinch to zoom">
        <div class="atl-stage"><img class="atl-img" alt="" draggable="false" decoding="async"><svg class="atl-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
        <div class="atl-ctl">
          <button data-z="in" aria-label="Zoom in" title="Zoom in">+</button><button data-z="out" aria-label="Zoom out" title="Zoom out">−</button><button data-z="fit" aria-label="Show the whole map" title="Whole map">⤢</button>
        </div>
        <p class="atl-load">Turning the page…</p>
      </div>
      <div class="atl-foot"><p class="atl-cap"></p></div>`;
    const tabs = $('.atl-tabs', card), vp = $('.atl-map', card), stage = $('.atl-stage', card), img = $('.atl-img', card), svg = $('.atl-svg', card), sub = $('.atl-sub', card), cap = $('.atl-cap', card), loading = $('.atl-load', card);
    const S = { s: 1, tx: 0, ty: 0, fit: 1, page: null, marks: [], lines: [] };
    const apply = () => { stage.style.transform = `translate(${S.tx}px,${S.ty}px) scale(${S.s})`; S.marks.forEach((m) => m.setAttribute('transform', `translate(${m._x} ${m._y}) scale(${1 / S.s})${m._rot != null ? ` rotate(${m._rot})` : ''}`)); S.lines.forEach((l) => { l.setAttribute('stroke-width', (l._w / S.s).toFixed(3)); if (l._dash) l.setAttribute('stroke-dasharray', l._dash.map((v) => (v / S.s).toFixed(3)).join(' ')); }); };
    function clamp() {
      const p = S.page, vw = vp.clientWidth, vh = vp.clientHeight, w = p.w * S.s, h = p.h * S.s, keep = 80;
      S.tx = Math.min(vw - keep, Math.max(keep - w, S.tx)); S.ty = Math.min(vh - keep, Math.max(keep - h, S.ty));
      if (w < vw) S.tx = (vw - w) / 2; if (h < vh) S.ty = (vh - h) / 2;
    }
    function fit() {
      const p = S.page; if (!p) return;
      const vw = vp.clientWidth, vh = vp.clientHeight; if (!vw || !vh) return;
      S.fit = Math.min(vw / p.w, vh / p.h); S.s = S.fit; S.tx = (vw - p.w * S.s) / 2; S.ty = (vh - p.h * S.s) / 2; apply();
    }
    function zoomAt(f, cx, cy) {
      const ns = Math.min(S.fit * 10, Math.max(S.fit * .9, S.s * f)), r = ns / S.s;
      S.tx = cx - (cx - S.tx) * r; S.ty = cy - (cy - S.ty) * r; S.s = ns; clamp(); apply();
    }
    // ---- the party's route, drawn over a page from its legs (only legs marked unlocked, or all with ?unlock=all)
    const NS = 'http://www.w3.org/2000/svg';
    const svgEl = (n, a, parent) => { const e = document.createElementNS(NS, n); Object.keys(a).forEach((k) => e.setAttribute(k, a[k])); parent.appendChild(e); return e; };
    const myr = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2));
    function drawLegs(p) {
      svg.innerHTML = ''; S.marks = []; S.lines = [];
      const legs = (data.legs || []).filter((l) => l.page === p.id && ok(l));
      svg.style.display = legs.length ? '' : 'none'; if (!legs.length || !p.frame) return;
      const f = p.frame, [x0, y0, x1, y1] = f.neat, mx = (x1 - x0) / ((f.lon[1] - f.lon[0]) * Math.PI / 180), myk = (y1 - y0) / (myr(f.lat[1]) - myr(f.lat[0]));
      const pr = (lo, la) => [x0 + (lo - f.lon[0]) * Math.PI / 180 * mx, y1 - (myr(la) - myr(f.lat[0])) * myk];
      svg.setAttribute('viewBox', `0 0 ${p.w} ${p.h}`); svg.setAttribute('width', p.w); svg.setAttribute('height', p.h);
      const g = svgEl('g', {}, svg), lab = svgEl('g', {}, svg), seen = {};
      const mark = (m, x, y) => { m._x = x; m._y = y; S.marks.push(m); };
      const place = (name, pt, side, dy) => { if (!name || seen[name]) return; seen[name] = 1; const m = svgEl('g', {}, lab); mark(m, pt[0], pt[1]);
        svgEl('circle', { r: 8, fill: 'none', stroke: '#c0261b', 'stroke-width': 3.5 }, m);
        const t = svgEl('text', { x: side === 'l' ? -15 : 15, y: 6 + (dy || 0), 'text-anchor': side === 'l' ? 'end' : 'start', 'font-size': 22, fill: '#1d2f86', 'font-family': 'Hand, "Segoe Script", cursive', 'paint-order': 'stroke', stroke: 'rgba(240,226,180,.85)', 'stroke-width': 4 }, m); t.textContent = name; };
      // a gentle hand-drawn curve through the points: each long hop gets a slight bow, then a Catmull-Rom spline joins them
      const curve = (pts, bow) => {
        const q = [pts[0]];
        for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
          if (len > p.w * .018) q.push([(a[0] + b[0]) / 2 + (dy / len) * len * .045 * bow, (a[1] + b[1]) / 2 - (dx / len) * len * .045 * bow]);
          q.push(b); }
        let d = 'M' + q[0][0].toFixed(1) + ' ' + q[0][1].toFixed(1);
        for (let i = 0; i < q.length - 1; i++) { const p0 = q[i - 1] || q[i], p1 = q[i], p2 = q[i + 1], p3 = q[i + 2] || q[i + 1];
          d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`; }
        return d;
      };
      legs.forEach((l) => {
        const pts = l.pts.map(([lo, la]) => pr(lo, la));
        const line = svgEl('path', { d: curve(pts, l.bow == null ? 1 : l.bow), fill: 'none', stroke: '#c0261b', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .92 }, g);
        line._w = l.kind === 'sea' ? 7 : 6; line._dash = l.kind === 'rail' ? [14, 10] : l.kind === 'air' ? [20, 12] : null; S.lines.push(line);
        if (l.arrow) { const e = pts[pts.length - 1], b = pts[pts.length - 2], m = svgEl('g', {}, lab); mark(m, e[0], e[1]); m._rot = Math.atan2(e[1] - b[1], e[0] - b[0]) * 180 / Math.PI; svgEl('path', { d: 'M-22 -13 L0 0 L-22 13', fill: 'none', stroke: '#c0261b', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, m); }
        if (l.note) { const n = pr(l.note.at[0], l.note.at[1]), m = svgEl('g', {}, lab); mark(m, n[0], n[1]);
          const t = svgEl('text', { x: 0, y: 6, 'text-anchor': l.note.side === 'l' ? 'end' : 'start', 'font-size': 26, fill: '#1d2f86', 'font-family': 'Hand, "Segoe Script", cursive', 'paint-order': 'stroke', stroke: 'rgba(240,226,180,.6)', 'stroke-width': 3 }, m); t.textContent = l.note.text; }
        if (!l.nomarks) { place(l.from, pts[0], l.sideFrom || 'r', l.dyFrom); place(l.to, pts[pts.length - 1], l.side || 'r', l.dy); }
      });
      (data.marks || []).filter((k) => k.page === p.id && ok(k)).forEach((k) => {
        const pt = pr(k.at[0], k.at[1]), m = svgEl('g', {}, lab); mark(m, pt[0], pt[1]);
        if (k.kind === 'x') svgEl('path', { d: 'M-13 -13 L13 13 M13 -13 L-13 13', stroke: '#c0261b', 'stroke-width': 6, 'stroke-linecap': 'round' }, m); else svgEl('circle', { r: 17, fill: 'none', stroke: '#c0261b', 'stroke-width': 5 }, m);
        if (k.text) { const t = svgEl('text', { x: k.side === 'l' ? -24 : 24, y: 8 + (k.dy || 0), 'text-anchor': k.side === 'l' ? 'end' : 'start', 'font-size': 26, fill: '#1d2f86', 'font-family': 'Hand, "Segoe Script", cursive', 'paint-order': 'stroke', stroke: 'rgba(240,226,180,.6)', 'stroke-width': 3 }, m); t.textContent = k.text; }
      });
      apply();
    }
    function showPage(p) {
      S.page = p; lastPage = p.id; loading.hidden = false;
      Array.from(tabs.children).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === p.id)));
      sub.textContent = p.title; cap.textContent = `${p.maker.replace(/\.$/, "")}. ${p.note}.`; const tb = tabs.querySelector(`[data-id="${p.id}"]`); if (tb && tb.scrollIntoView) tb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      img.onload = () => { loading.hidden = true; fit(); drawLegs(p); };
      img.width = p.w; img.height = p.h; svg.style.display = 'none'; stage.style.width = p.w + 'px'; stage.style.height = p.h + 'px';
      if (img.getAttribute('src') === p.image && img.complete) { img.onload(); } else { img.src = p.image; }
    }
    pages.forEach((p) => { const b = el('button', 'atl-tab', esc(p.tab)); b.type = 'button'; b.dataset.id = p.id; b.setAttribute('role', 'tab'); b.addEventListener('click', () => { tick(true); showPage(p); }); tabs.appendChild(b); });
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
    showPage(pages.find((p) => p.id === lastPage) || pages[0]);
  }
  btn.addEventListener('click', (e) => { tick(true); open(e.currentTarget); });
})();
