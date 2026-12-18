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
})();
