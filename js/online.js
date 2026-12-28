/* How many people have the site open right now. A small badge in the top-left corner.
   Each browser is counted once (a random id kept in this browser, no names, no pages, nothing else) and only while a page is showing.
   The count comes back from the same board server the table board uses. If that cannot be reached, the badge simply stays hidden. */
(function () {
  'use strict';
  if (window.__ogOnline) return; window.__ogOnline = 1;
  var framed = false; try { framed = window.parent !== window; } catch (e) { framed = true; }
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var show = !framed && page !== 'board.html' && page !== 'director.html';   // the board and Director screens count but keep their own header
  var EVERY = 25000, STALE = 150000;
  var cfg = null, badge = null, lastOk = 0, timer = 0, busy = false;
  function rand() { var a = ''; try { var u = new Uint8Array(9); crypto.getRandomValues(u); for (var i = 0; i < u.length; i++) a += (u[i] % 36).toString(36); } catch (e) { a = Math.random().toString(36).slice(2, 11); } return a + Date.now().toString(36).slice(-4); }
  var id = ''; try { id = localStorage.getItem('ogOid') || ''; if (!/^[a-z0-9]{10,24}$/.test(id)) { id = rand(); localStorage.setItem('ogOid', id); } } catch (e) { id = id || rand(); }

  function mount() {
    if (!show || badge) return;
    var st = document.createElement('style');
    st.textContent = '.og-online{position:fixed;top:8px;left:8px;z-index:40;display:flex;align-items:center;gap:6px;padding:4px 9px;border:1px solid rgba(201,163,74,.55);border-radius:3px;background:rgba(20,10,4,.78);color:#e9d9ae;font:12px/1.2 "Special Elite","Courier New",monospace;letter-spacing:.04em;pointer-events:none;max-width:60vw;white-space:nowrap}'
      + '.og-online i{width:8px;height:8px;border-radius:50%;background:#7fcf86;box-shadow:0 0 6px #7fcf86;flex:none}'
      + '.og-online b{font-weight:400}@media (max-width:600px){.og-online .w{display:none}}'
      + '.og-online[hidden]{display:none}@media print{.og-online{display:none}}';
    document.head.appendChild(st);
    badge = document.createElement('div'); badge.className = 'og-online'; badge.hidden = true;
    badge.title = 'People with this site open right now. Counted by browser, with no names.';
    badge.innerHTML = '<i aria-hidden="true"></i><b></b><span class="w"></span>';
    document.body.appendChild(badge);
  }
  function paint(n) {
    if (!badge) return;
    if (!n || Date.now() - lastOk > STALE) { badge.hidden = true; return; }
    badge.querySelector('b').textContent = String(n); badge.querySelector('.w').textContent = n === 1 ? ' (just you)' : ' here now';
    badge.setAttribute('role', 'status'); badge.setAttribute('aria-live', 'off'); badge.hidden = false;
  }
  function ping() {
    if (!cfg || !cfg.url || busy || document.visibilityState === 'hidden') return;
    busy = true;
    var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
    fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl ? ctl.signal : undefined, body: JSON.stringify({ key: cfg.tableWord || '', ping: { id: id } }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.ok && Number(j.n) > 0) { lastOk = Date.now(); paint(Number(j.n)); } else paint(0); })
      .catch(function () { paint(0); })
      .then(function () { clearTimeout(t); busy = false; });
  }
  function start() {
    fetch('data/config.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (c) {
      cfg = (c && c.table) || null; if (!cfg || !cfg.url) return;
      mount(); ping(); timer = setInterval(ping, EVERY);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') ping(); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
