/* Keeps the scene at full size on a narrow screen and adds a slider along the bottom to look left and right.
   Load it after app.js (it re-lays the stage after app.js has fitted it). Used by index.html and cabin.html. */
(() => {
  'use strict';
  const vp = document.getElementById('viewport'), st = document.getElementById('stage'), bar = document.getElementById('slideBar');
  if (!vp || !st || !bar) return;
  const W = 1600, H = 900; let placed = false, range = 0, busy = false;
  const sync = () => { if (!busy) bar.value = range ? Math.round(vp.scrollLeft / range * 1000) : 500; };
  const lay = () => {
    const vw = innerWidth, vh = innerHeight;
    if (vw / vh < W / H - 0.02) {                        /* narrower than the picture: full height, slide to look around */
      const s = vh / H, was = +vp.dataset.range || 0; range = Math.max(0, Math.round(W * s - vw));
      const prop = placed && was ? vp.scrollLeft / was : 0.5;
      vp.classList.add('slide'); vp.dataset.range = range;
      st.style.left = '0'; st.style.top = '0'; st.style.transformOrigin = '0 0'; st.style.transform = `scale(${s})`;
      vp.scrollLeft = Math.round(range * prop); placed = true;
    } else {                                             /* picture shape or wider: the usual centred fit from app.js */
      range = 0; vp.classList.remove('slide'); st.style.left = ''; vp.scrollLeft = 0; placed = false; delete vp.dataset.range;
    }
    document.body.classList.toggle('sliding', range > 2);
    sync();
  };
  bar.addEventListener('input', () => { busy = true; vp.scrollLeft = bar.value / 1000 * range; busy = false; });
  vp.addEventListener('scroll', sync, { passive: true });
  /* the first view is the middle of the scene; if the page is still settling when it loads, centre again once, unless the player has already moved it */
  let moved = false; ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach((e) => addEventListener(e, () => { moved = true; }, { passive: true, once: true }));
  addEventListener('load', () => { if (!moved && range) { vp.scrollLeft = Math.round(range / 2); sync(); } });
  addEventListener('resize', lay); addEventListener('orientationchange', () => setTimeout(lay, 250)); lay();
})();
