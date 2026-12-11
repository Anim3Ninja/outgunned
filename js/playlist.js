/* Spotify playlist panel: a "♫ playlist" button in the toolbar opens a docked player.
   The panel is hidden, not removed, so the music keeps playing while it is closed. */
(() => {
  const btn = document.getElementById('playlistBtn');
  const panel = document.getElementById('playlistPanel');
  if (!btn || !panel) return;
  const frame = panel.querySelector('iframe');
  const closeBtn = panel.querySelector('.pl-x');
  let loaded = false;

  function setOpen(open) {
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('span').textContent = open ? 'hide playlist' : 'playlist';
    if (open && !loaded) { frame.src = frame.dataset.src; loaded = true; }
  }
  btn.addEventListener('click', () => setOpen(panel.hidden));
  closeBtn.addEventListener('click', () => { setOpen(false); btn.focus(); });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.focus(); } });
})();
