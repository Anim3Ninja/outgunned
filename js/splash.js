(function () {
  'use strict';
  var box = document.getElementById('acts'), note = document.getElementById('note');
  var LOCK = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3"/><rect x="5" y="10" width="14" height="10" rx="1.5"/><circle cx="12" cy="15" r="1.3"/></svg>';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sealedClick(e) {
    var b = e.currentTarget; b.classList.remove('wobble'); void b.offsetWidth; b.classList.add('wobble');
    if (note) note.textContent = 'This act has not been opened yet.';
  }
  function wire() { Array.prototype.forEach.call(box.querySelectorAll('.sealed'), function (b) { b.addEventListener('click', sealedClick); }); }
  wire();
  // The act list comes from data/acts.json, so an act is opened by editing that file (no code change).
  fetch('data/acts.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !Array.isArray(d.acts) || !d.acts.length) return;
    box.innerHTML = d.acts.map(function (a) {
      var n = esc(a.n || '');
      if (a.open && a.href) {
        return '<a class="act open" href="' + esc(a.href) + '"><span class="num">Act ' + n + '</span><span class="name">' + esc(a.title || '') + '</span><span class="go">Enter</span></a>';
      }
      return '<button class="act sealed" type="button" aria-disabled="true" aria-label="Act ' + n + ', sealed"><span class="num">Act ' + n + '</span>' + LOCK + '<span class="name">Sealed</span></button>';
    }).join('');
    wire();
  }).catch(function () { /* keep the built-in markup */ });

  // Outside links (Alchemy, Archivist) come from data/links.json; an entry with an empty url is not shown.
  var lbox = document.getElementById('links');
  if (lbox) fetch('data/links.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !Array.isArray(d.links)) return;
    var items = d.links.filter(function (l) { return l && l.url && l.label; });
    lbox.innerHTML = items.map(function (l) { return '<a href="' + esc(l.url) + '"' + (l.internal ? '' : ' target="_blank" rel="noopener"') + '><span class="lt">' + esc(l.label) + (l.internal ? '' : ' <span aria-hidden="true">\u2197</span>') + '</span>' + [].concat(l.desc || []).map(function (t) { return '<span class="ld">' + esc(t) + '</span>'; }).join('') + '</a>'; }).join('');
  }).catch(function () {});

  // Teaser trailer: the button appears only if assets/video/teaser.mp4 is really there; it opens a pop-up player and stops it on close.
  (function () {
    var btn = document.getElementById('teaserBtn');
    if (!btn) return;
    var SRC = 'assets/video/teaser.mp4', POSTER = 'assets/video/teaser-poster.jpg', modal = null, vid = null, back = null;
    var probe = document.createElement('video'); probe.preload = 'metadata';
    probe.addEventListener('loadedmetadata', function () { btn.hidden = false; });
    probe.src = SRC;
    function close() {
      if (!modal) return;
      try { vid.pause(); } catch (e) {}
      modal.hidden = true; document.removeEventListener('keydown', onKey);
      if (back && back.focus) back.focus();
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    btn.addEventListener('click', function () {
      back = btn;
      if (!modal) {
        modal = document.createElement('div'); modal.className = 'teaser-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-label', 'The Last Bequest: teaser trailer');
        modal.innerHTML = '<div class="teaser-box"><button class="teaser-x" type="button" aria-label="Close the teaser">\u00d7</button><video controls playsinline preload="auto" poster="' + POSTER + '"></video></div>';
        document.body.appendChild(modal);
        vid = modal.querySelector('video'); vid.src = SRC;
        modal.querySelector('.teaser-x').addEventListener('click', close);
        modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
      }
      modal.hidden = false; document.addEventListener('keydown', onKey);
      try { vid.currentTime = 0; } catch (e) {}
      var p = vid.play(); if (p && p.catch) p.catch(function () {});
      modal.querySelector('.teaser-x').focus();
    });
  })();

  // overarching background: one of these is picked at random each visit; whichever file exists is used (none = blurred office)
  var pics = [['bg-a', 'assets/scene/splash-bg.jpg'], ['bg-b', 'assets/scene/splash-bg-b.jpg']];
  (function pick(list) {
    if (!list.length) return;
    var i = Math.floor(Math.random() * list.length), p = list[i], img = new Image();
    img.onload = function () { document.documentElement.classList.add('has-bg', p[0]); };
    img.onerror = function () { list.splice(i, 1); pick(list); };
    img.src = p[1];
  })(pics.slice());
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) return;
  // a lantern glow that follows the pointer
  var glow = document.getElementById('glow');
  window.addEventListener('pointermove', function (e) { glow.style.setProperty('--gx', e.clientX + 'px'); glow.style.setProperty('--gy', e.clientY + 'px'); }, { passive: true });
  // drifting dust in the light
  var cv = document.getElementById('dust'), cx = cv.getContext('2d'), W = 0, H = 0, P = [], dpr = Math.min(window.devicePixelRatio || 1, 2);
  function size() { W = cv.width = Math.floor(innerWidth * dpr); H = cv.height = Math.floor(innerHeight * dpr); }
  function mote() { return { x: Math.random() * W, y: Math.random() * H, r: (Math.random() * 1.6 + .5) * dpr, vx: (Math.random() - .5) * .18 * dpr, vy: (-Math.random() * .22 - .04) * dpr, a: Math.random() * .5 + .15, t: Math.random() * 6.28 }; }
  size(); for (var i = 0; i < 70; i++) P.push(mote());
  window.addEventListener('resize', size);
  (function tick() {
    cx.clearRect(0, 0, W, H);
    for (var i = 0; i < P.length; i++) {
      var m = P[i]; m.t += .012; m.x += m.vx + Math.sin(m.t) * .15 * dpr; m.y += m.vy;
      if (m.y < -10 || m.x < -10 || m.x > W + 10) { m.x = Math.random() * W; m.y = H + 10; }
      var tw = .6 + .4 * Math.sin(m.t * 2.3);
      cx.beginPath(); cx.fillStyle = 'rgba(255,214,140,' + (m.a * tw).toFixed(3) + ')'; cx.arc(m.x, m.y, m.r, 0, 6.2832); cx.fill();
    }
    if (!document.hidden) requestAnimationFrame(tick); else setTimeout(tick, 500);
  })();
})();
