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
  /* A voice-over (the letter being read aloud) stops the playlist. The Spotify player lives in a frame we cannot reach into,
     so we stop it by reloading the frame: if the panel is open it comes back idle, ready to press play again. */
  function stopMusic() {
    if (!loaded) return;
    frame.src = 'about:blank';
    if (!panel.hidden) setTimeout(() => { frame.src = frame.dataset.src; }, 80); else loaded = false;
  }
  document.addEventListener('office:voice', (e) => { if (e.detail && e.detail.on) stopMusic(); });
  btn.addEventListener('click', () => setOpen(panel.hidden));
  closeBtn.addEventListener('click', () => { setOpen(false); btn.focus(); });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.focus(); } });
})();
