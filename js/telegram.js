/* The Telegram: a form on the desk that wires a private message to the Director.
   The message is emailed by a small Google Apps Script (see "GM Notes/Telegram/SETUP.txt").
   Nothing here contains an email address. Set data/config.json -> telegram.url to switch the line on. */
(() => {
  'use strict';
  const CO = window.CaseOffice;
  if (!CO) return;
  const { $, el, esc, tick, openView, reduced } = CO;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const MINE = 'caseOfficeTelegram';
  const LIMITS = { message: 1500, lines: 700, veils: 700, answer: 500, name: 40 };
  const SUBJECT = 'outgunned: adventure telegram';

  /* ---- telegram style: capitals, and every full stop becomes STOP ----
     (This same function is in the Apps Script, which does the real formatting.
      Keep the two identical.) */
  function telegramize(text) {
    let t = String(text == null ? '' : text).replace(/\r/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
    t = t.replace(/\b(Mr|Mrs|Ms|Dr|St|Capt|Col|Lt|Prof|Messrs|No)\./gi, '$1\u0001').replace(/\b([ei])\.([ge])\./gi, '$1\u0001$2\u0001');
    t = t.replace(/\.{2,}/g, '.');
    t = t.replace(/\.(?=\s|$)/g, ' STOP').replace(/\u0001/g, '');
    t = t.toUpperCase().replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (t && !/STOP$/.test(t) && !/[?!]$/.test(t)) t += ' STOP';
    return t;
  }
  function compose(kind, from, player, f) {
    const head = ['TELEGRAM FROM ' + (String(from || 'A TRAVELLER').trim().toUpperCase() || 'A TRAVELLER')];
    if (player && String(player).trim()) head.push('PLAYER: ' + String(player).trim().toUpperCase());
    const parts = [];
    if (kind === 'lines') {
      parts.push('LINES AND VEILS');
      parts.push('LINES: ' + (telegramize(f.lines) || 'NONE STOP'));
      parts.push('VEILS: ' + (telegramize(f.veils) || 'NONE STOP'));
    } else if (kind === 'questions') {
      parts.push('QUESTIONNAIRE');
      (f.answers || []).forEach((a, i) => { const t = telegramize(a); if (t) parts.push('ANSWER ' + (i + 1) + ': ' + t); });
    } else {
      parts.push(telegramize(f.message));
    }
    return head.join('\n') + '\n\n' + parts.join('\n\n');
  }

  const QUESTIONS = [
    '1. What would your character never willingly sacrifice?',
    '2. What would make them walk away from Harcourt’s offer?',
    '3. What does it take for them to trust a stranger?',
    '4. What weakness, fear or belief might they struggle with?',
    '5. (Optional) What memorable moment would you most enjoy?',
    '6. (Optional) What from their backstory would you like explored?',
  ];

  const cfgP = fetch('data/config.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const clean = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);

  async function openTelegram(from, startKind) {
    const cfg = (await cfgP).telegram || {};
    const url = String(cfg.url || '').trim();
    const chars = CO.chars();
    const mine = store.get(MINE, { who: '', other: '', player: '' });
    let kind = startKind || 'message', lastSend = 0;

    const opts = '<option value="">Choose your character…</option>' + chars.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('') + '<option value="__other">Someone else…</option>';
    const card = el('div', 'card tg-card');
    card.innerHTML = `<button class="x" aria-label="Close the telegram">×</button>
      <div class="tg-form">
        <div class="tg-band"><span class="tg-word">TELEGRAM</span><span class="tg-co">THE CASE OFFICE TELEGRAPH</span></div>
        <div class="tg-tabs" role="tablist">
          <button type="button" role="tab" data-k="message">A message</button>
          <button type="button" role="tab" data-k="lines">My lines and veils</button>
          <button type="button" role="tab" data-k="questions">My questionnaire</button>
        </div>
        <p class="tg-priv">Only the Director receives this. Nobody else at the table sees it.</p>
        <div class="tg-row"><span class="tg-k">TO</span><span class="tg-v">THE DIRECTOR</span></div>
        <form class="tg-fields" autocomplete="off">
          <label class="tg-row"><span class="tg-k">FROM</span><select name="who" required>${opts}</select></label>
          <label class="tg-row tg-otherrow" hidden><span class="tg-k">NAME</span><input name="other" maxlength="${LIMITS.name}" placeholder="Name to sign"></label>
          <label class="tg-row"><span class="tg-k">PLAYER</span><input name="player" maxlength="${LIMITS.name}" placeholder="Your own name (optional)"></label>
          <div class="tg-body"></div>
          <input class="tg-hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
          <div class="tg-preview"><span class="tg-k">AS WIRED</span><pre aria-live="polite"></pre></div>
          <div class="tg-actions"><button class="cbtn tg-send" type="submit">SEND TELEGRAM</button><button class="cbtn ghost" type="button" data-a="copy">Copy instead</button></div>
          <p class="tg-msg" role="status">&nbsp;</p>
        </form>
      </div>`;
    const form = $('form', card), body = $('.tg-body', card), pre = $('pre', card), msg = $('.tg-msg', card), sendBtn = $('.tg-send', card);
    const say = (t, cls) => { msg.textContent = t || ' '; msg.className = 'tg-msg' + (cls ? ' ' + cls : ''); };
    form.who.value = mine.who || ''; form.other.value = mine.other || ''; form.player.value = mine.player || '';
    const syncOther = () => { $('.tg-otherrow', card).hidden = form.who.value !== '__other'; };

    const bodies = {
      message: `<label class="tg-text"><span class="tg-k">MESSAGE</span><textarea name="message" rows="6" maxlength="${LIMITS.message}" placeholder="Write your message. Every full stop will be sent as STOP."></textarea></label>`,
      lines: `<p class="tg-help">Lines are subjects we will not include. Veils are subjects that may exist but happen off-screen or without detail. You do not need to give reasons, and you can wire a new telegram any time to change them.</p>
        <label class="tg-text"><span class="tg-k">LINES</span><textarea name="lines" rows="3" maxlength="${LIMITS.lines}" placeholder="Subjects to leave out of the game entirely"></textarea></label>
        <label class="tg-text"><span class="tg-k">VEILS</span><textarea name="veils" rows="3" maxlength="${LIMITS.veils}" placeholder="Subjects to handle off-screen or with care"></textarea></label>
        <p class="tg-help">Nothing to list? Leave both blank and send: it will say NONE.</p>`,
      questions: QUESTIONS.map((q, i) => `<label class="tg-text"><span class="tg-k">${esc(q)}</span><textarea name="q${i}" rows="2" maxlength="${LIMITS.answer}" placeholder="A sentence or two is plenty"></textarea></label>`).join(''),
    };
    const saved = {};
    const values = () => {
      const f = {};
      if (kind === 'message') f.message = clean(form.message && form.message.value, LIMITS.message);
      if (kind === 'lines') { f.lines = clean(form.lines && form.lines.value, LIMITS.lines); f.veils = clean(form.veils && form.veils.value, LIMITS.veils); }
      if (kind === 'questions') f.answers = QUESTIONS.map((_, i) => clean(form['q' + i] && form['q' + i].value, LIMITS.answer));
      return f;
    };
    const who = () => (form.who.value === '__other' ? clean(form.other.value, LIMITS.name).trim() : form.who.value);
    const text = () => compose(kind, who() || '…', clean(form.player.value, LIMITS.name), values());
    const repaint = () => { pre.textContent = text(); };
    function setKind(k) {
      if (form.message || form.lines || form.q0) saved[kind] = Array.from(form.elements).filter((x) => x.tagName === 'TEXTAREA').map((x) => [x.name, x.value]);
      kind = k; body.innerHTML = bodies[k];
      (saved[k] || []).forEach(([n, v]) => { if (form[n]) form[n].value = v; });
      $$tabs().forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === k)));
      repaint(); say('');
    }
    const $$tabs = () => Array.from(card.querySelectorAll('.tg-tabs button'));
    $$tabs().forEach((b) => b.addEventListener('click', () => { tick(true); setKind(b.dataset.k); }));
    form.addEventListener('input', () => { syncOther(); repaint(); });
    form.addEventListener('change', () => { syncOther(); repaint(); });
    syncOther();
    setKind(kind);

    function problem() {
      if (!who()) return 'Please say who the telegram is from.';
      const f = values();
      if (kind === 'message' && !f.message.trim()) return 'The form is empty. Write your message first.';
      if (kind === 'questions' && !f.answers.slice(0, 4).every((a) => a.trim())) return 'Questions 1 to 4 need an answer. Questions 5 and 6 are optional.';
      return '';
    }
    const remember = () => { mine.who = form.who.value; mine.other = form.other.value; mine.player = form.player.value; store.set(MINE, mine); };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.website.value) return; // honeypot
      const bad = problem(); if (bad) return say(bad, 'bad');
      if (!url) return say('The telegraph line is not connected yet. Use “Copy instead” and send it to the Director another way.', 'bad');
      if (Date.now() - lastSend < 15000) return say('Give the wire a moment before the next one.', 'bad');
      remember(); sendBtn.disabled = true; say('Sending…');
      if (!reduced) for (let i = 0; i < 7; i++) setTimeout(() => tick(true), i * 120 + Math.random() * 60);
      const payload = { key: cfg.tableWord || '', kind, from: who(), player: clean(form.player.value, LIMITS.name), fields: values() };
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctl.signal });
        const j = await r.json();
        if (!j || !j.ok) throw new Error((j && j.error) || 'The wire would not take it.');
        lastSend = Date.now(); card.classList.add('sent'); say('SENT. The Director will have your telegram shortly.', 'good');
        if (kind === 'message') { form.message.value = ''; } else if (kind === 'lines') { form.lines.value = ''; form.veils.value = ''; } else { QUESTIONS.forEach((_, i) => { form['q' + i].value = ''; }); }
        repaint(); setTimeout(() => card.classList.remove('sent'), 2600);
      } catch (err) {
        say(err && err.name === 'AbortError' ? 'The wire went quiet. It may not have been sent: use “Copy instead” to be safe.' : (err && err.message && err.message !== 'Failed to fetch' ? err.message : 'Could not confirm it was sent. Use “Copy instead” to be safe.'), 'bad');
      } finally { clearTimeout(t); sendBtn.disabled = false; }
    });
    card.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a="copy"]'); if (!b) return;
      const bad = problem(); if (bad) return say(bad, 'bad');
      const t = SUBJECT + '\n\n' + text();
      let ok = false;
      try { await navigator.clipboard.writeText(t); ok = true; } catch {}
      say(ok ? 'Copied. Paste it into a message to the Director.' : 'Could not copy. Your browser blocked it.', ok ? 'good' : 'bad');
    });
    openView({ from, card, rot: -2 });
  }

  CO.openTelegram = openTelegram;
  CO.telegramText = compose; // for testing
  const btn = $('#nvTelegram');
  if (btn) btn.addEventListener('click', (e) => { tick(true); openTelegram(e.currentTarget); });
})();
