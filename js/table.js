/* The Table Board: shows the shared Heat, any chase and the party's Grit, Luck and Conditions.
   Players can only READ it. The Director's screen writes it. Set data/config.json -> table.url to switch it on
   (see "GM Notes/Table board/SETUP.txt"). With no url, the button never appears. */
(() => {
  'use strict';
  const CO = window.CaseOffice || {};
  const esc = CO.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const PAGE = document.body.classList.contains('board-page');   // board.html: the board on its own page (also used in the Chrome extension)
  const WIDE = PAGE && document.body.classList.contains('board-wide');   // wide.html: the whole board spread across a big screen, or across several windows
  const VIEWS = (() => { try { const v = (new URLSearchParams(location.search).get('view') || 'all').toLowerCase().split(',').map((x) => x.trim()); return new Set(v.filter((x) => ['all', 'table', 'me', 'dossier'].includes(x)).length ? v : ['all']); } catch (e) { return new Set(['all']); } })();
  const showCol = (k) => VIEWS.has('all') || VIEWS.has(k);
  const bar = document.querySelector('.toolbar');
  if (!bar && !PAGE) return;

  const FAST = 6000, SLOW = 20000;
  let pz = { st: '', t: 0, why: '' };   // the Pause button: '', sending, sent, okd, fail, who
  let tgDraft = '', tgMsg = '', tgBusy = false, thread = { msgs: [], msgOn: false }, threadFor = '';
  let tabSel = 'table', me = '', chars = [], lastSave = 0, sendT = 0, pend = {}, saveMsg = '';
  try { me = localStorage.getItem('tbMe') || ''; } catch (e) {}
  let cfg = null, state = null, seenRev = -1, lastHeat = null, panelOpen = false, timer = 0, busy = false, failed = false, mode = 'board', codeMsg = '';
  const shelf = document.getElementById('nvBoard');   // the top bookshelf on the desk opens the board; the toolbar button is for pages without it

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'sound tb-btn'; btn.hidden = true;
  btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'tablePanel');
  btn.title = 'The table board: the Heat, any chase, and the party';
  btn.innerHTML = '\u2696 <span>board</span><i class="tb-dot"></i>';
  const anchor = document.getElementById('notesBtn');
  if (bar) bar.insertBefore(btn, anchor || null);
  const label = btn.querySelector('span');

  const panel = document.createElement('div');
  panel.className = 'tb-panel'; panel.id = 'tablePanel'; panel.hidden = true;
  panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'The table board');
  if (shelf) panel.classList.add('tb-center');
  if (PAGE) panel.classList.add('tb-page');
  if (WIDE) panel.classList.add('tb-wide');
  document.body.appendChild(panel);
  /* What counts as news for the bookshelf glow: a new notice, a chase starting or ending, the Key moving. Ticking Grit or taking a seat does not. */
  let lastNews = null;
  const newsSig = (s) => JSON.stringify([(Array.isArray(s.notices) ? s.notices : []).filter((x) => x && x.text).map((x) => x.id || x.t || x.text).slice(-4), !!s.chase, s.chase && s.chase.name, !!s.chase2, s.chase2 && s.chase2.name, s.key || '', s.ph || '']);
  const mark = (on) => { btn.classList.toggle('fresh', on); if (shelf) shelf.classList.toggle('fresh', on); };

  const pips = (n, total, extra) => {
    let h = '';
    for (let i = 1; i <= total; i++) h += `<span class="tb-pip ${i <= n ? 'on' : ''} ${extra ? extra(i) : ''}"></span>`;
    return `<div class="tb-pips">${h}</div>`;
  };
  const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };

  /* ---- plain-English help, kept short, with nothing that gives away what is coming ---- */
  const HELP = {
    heat: ['What does the Heat mean?', `<p><b>Heat is the pressure closing in on you</b>: pursuers, the clock, suspicion, bad luck. It starts at the number of Adventurers at the table, and in a story like this it mostly climbs.</p>
      <p><b>It goes up when:</b> a Point of No Return ends, someone is left behind (a Sad Goodbye), you dawdle or stretch out a Camp (It\u2019s Late), you are Caught, or you lose a Run. The Director can also raise it for a mistake that deserves some weight.</p>
      <p><b>What it does:</b> nothing at all until it reaches a star. At 6, 9 and 12 the Director earns a <b>Heat Point</b>, to spend at once or save. A Heat Point buys a complication: an enemy who was ready for you, a fight where nobody can use Feats, a trap that catches up with you, or one more Lethal Bullet in everyone\u2019s Death Roulette. The Director does not say how many they are holding.</p>
      <p><b>The ladder:</b></p>
      <ul class="tb-ladder">%LADDER%</ul>`],
    grit: ['What do Grit, Luck and Conditions mean?', `<p><b>Grit</b> is how much punishment you can take. When you lose Grit, boxes are marked from the left. It is only lost on <i>Dangerous</i> rolls (running, fighting, being shot at, dodging traps).</p>
      <ul><li><b>Bad Box (the 8th, gold edge):</b> marking it gives you a Condition.</li>
      <li><b>Hot Box (the 12th, red edge):</b> marking it gives you 2 Luck on the spot. Your Grit is then full, so the next failed Dangerous Roll sends you to the Death Roulette.</li></ul>
      <p>Grit comes back at Camp, after a good night\u2019s sleep, or when the Director calls a breather.</p>
      <p><b>Luck</b> is a small pool you can spend, most often for an extra die on a roll that matters. Everyone starts with one, and nobody holds more than 6 (Adventure book, p. 80).</p>
      <p><b>Conditions</b> are lasting effects, each costing you a die until you recover:</p>
      <ul><li><b>Tired:</b> no penalty, but one step nearer Broken.</li><li><b>Hurt:</b> Brawn rolls.</li><li><b>Nervous:</b> Nerves rolls.</li><li><b>Like a Fool:</b> Smooth rolls.</li><li><b>Distracted:</b> Focus rolls.</li><li><b>Scared:</b> Crime rolls.</li><li><b>Broken:</b> every roll, on top of the others.</li></ul>
      <p>Less common: <b>Relaxed</b> (good: it soaks up the next Condition), <b>Poisoned</b> (a coin flip each turn, heads loses 1 Grit), <b>Stunned</b> (no Luck for +1 or Feats), <b>Frozen</b> (a worse touch on steady-hand rolls) and <b>Weak</b> (no Free Re-rolls). You can hold three Conditions; a fourth makes you Broken.</p>`]
  };
  HELP.speed = ['How does a ride chase work?', `<p>A ride chase, played with Need and Speed. <b>Need</b> is how far you have to go; <b>Speed</b> is how fast you are going. Each <b>Action Turn</b> you roll to push the ride: a Basic holds your Speed, a Critical adds 1, an Extreme adds 2, an Impossible adds 3, and a failure takes 1 away. At the end of the turn your Need fills by your Speed. Then comes a <b>Reaction Turn</b>, when the road or the pursuit hits back, and each failure costs 1 Speed. Fill Need before any countdown ends. At Speed 5 the driver\u2019s Action Rolls become Gambles, and at Speed 6 (Top Speed) the driver takes -1. Red-edged Need boxes are Hot Boxes: something happens when you reach them.</p>`];
  HELP.roulette = ['What is the Death Roulette?', `<p>If you have no Grit left and fail a Dangerous Roll, you play the <b>Death Roulette</b>: roll one die. If the result is <b>higher than your Lethal Bullets</b>, you survive, somehow, and you add one more Lethal Bullet. If it is not higher, you are Left for Dead, unless a friend spends a <b>Spotlight</b> to save you at the last second (you then add a Lethal Bullet instead).</p>
      <p>Everyone starts with <b>1 Lethal Bullet</b>, so every close shave makes the next one riskier. The cylinder below is a six-shooter seen from behind: a round sits in one chamber for each Lethal Bullet, filling from chamber 1. When you roll, the cylinder spins and the chamber that stops at the top is the number you rolled. A loaded chamber is a fail; an empty one is a success, and another chamber is loaded. Lethal Bullets never come out during the story; the cylinder goes back to 1 only when a new campaign starts. When the pressure is on, the Director can also add a Lethal Bullet for everyone at once.</p>`];
  HELP.dice = ['How do the dice work?', `<p>Tap the little die next to a skill. The pool is your <b>Attribute + the Skill</b> (2 to 9 dice). Help from a friend adds a die; a Hindrance takes one off. <b>Spend Luck</b> for +1 die each (up to a pool of 9). Two or more matching dice are a success: two is Basic, three Critical, four Extreme, five Impossible, six Jackpot. Three of one level make one of the next level up.</p>
      <p><button type="button" class="tb-link" data-a="tour-start">Walk me through a roll</button></p>
      <p>After the roll you may <b>Re-roll</b> every die that is not part of a success. If it is no better, you lose one success of your choice. A <b>Free Re-roll</b> (from a Feat) costs nothing. After a better Re-roll you can go <b>All In</b>: roll the loose dice once more, and lose every success if it is no better.</p>
      <p>Instead of rolling you can spend a <b>Spotlight</b> for an automatic Extreme Success. Then flip a coin: <b>tails</b> and the Spotlight comes back to you. In an Opposed Roll you can spend only 1 Luck and cannot use a Spotlight.</p>
      <p><b>A Gamble</b> (core book pp. 86\u201387): tick it, roll and re-roll as normal, then every Snake Eye (a 1) left on the table costs 1 Grit, whether it is part of a success or not.</p>
      <p><b>Dangerous Rolls:</b> tick \u201cA Dangerous Roll\u201d and set the difficulty. If you fail, you lose Grit: 1 for Basic, 3 for Critical, 9 for Extreme, all of it for Impossible. Each Basic success you scored saves 1 Grit and each Critical saves 3 (Damage Control, never on an Impossible roll).</p>`];
  HELP.rail = ['What do the circles and corners mean?', `<p>Each circle is a member of the party. Tap one to open their page; tap the first circle to come back to the table.</p><ul><li><b>Top left, gold:</b> Grit marked.</li><li><b>Top right, blue:</b> Luck left.</li><li><b>Bottom left, red:</b> how many Conditions they have.</li><li><b>Bottom right:</b> <b>D</b> is the driver in a ride chase, and \u2709 is a new message from the Director for you.</li></ul><p>A gold ring marks the character you are playing.</p>`];
  HELP.ride = ['How can each of us help on a ride chase?', `<p><b>The driver</b> rolls <b>Nerves + Drive</b> to steer, swerve and floor it. Spend Luck for +1 die on the roll that matters.</p>
      <p><b>Everyone else is not just luggage.</b> Say what you do, then let the roll follow:</p>
      <ul><li><b>Help the driver:</b> say who you are helping and how. Help gives a friend +1 die, an automatic success, or the right to try at all.</li>
      <li><b>Navigate:</b> <i>Focus + Detect</i> to read the traffic or find another way when the road is blocked; <i>Crime + Streetwise</i> for shortcuts and back lanes; <i>Nerves + Awareness</i> to find a way out.</li>
      <li><b>Gun:</b> <i>Nerves + Shoot</i> at whatever is behind you.</li>
      <li><b>Mechanic:</b> <i>Focus + Fix</i> to keep an engine alive or patch it up.</li>
      <li><b>Stunt:</b> <i>Brawn + Stunt</i> to jump aboard, leap clear, haul something out of the way or ride the running board.</li>
      <li><b>Watch and hold:</b> watch the road behind, hold the door, pass the tool, steady the driver.</li>
      <li><b>Keep your head down:</b> on a Reaction Turn the Director may ask everyone for a roll to stay low or stay aboard.</li></ul>
      <p>Use any Feat that fits, and remember a Spotlight can save a ride that is about to be destroyed.</p>`];
  HELP.pool = ['How does a sneak away work?', `<p>When the whole party is trying to slip away unseen, you roll together, round after round, and every success goes into <b>one pool</b>. A Basic counts <b>1</b>, a Critical <b>3</b>, an Extreme <b>9</b> and an Impossible <b>27</b> (three Basics make a Critical). When the pool reaches the target, you are away. There is no limit on the number of rounds.</p>
      <ul><li><b>Everyone rolls, once each round.</b> Pick an Attribute and a Skill, and say how it helps you slip away. You may not use a combination you have already used in this scene, but a friend may use the same one in the same round.</li>
      <li><b>The minimum.</b> A round that scores less than the minimum is <b>spotted</b>: somebody fires, the boat takes a hit and the minimum goes up by 1.</li>
      <li><b>A fourth hit sinks the boat.</b> You swim on, the pool keeps what it holds, and each spotted round costs everyone a Dangerous Reaction Roll at Basic, losing 1 Grit on a failure.</li>
      <li><b>Friends on the river</b> (the reeds, the dark, other boats) can each give a Help (+1 die) once, if you use them sensibly.</li></ul>`];
  HELP.battle = ['How does the air battle work?', `<p>A fight in rounds. Each round has an <b>Action Turn</b>, when you act, and a <b>Reaction Turn</b>, when the enemy fires. You win by shooting down the fighters.</p>
      <ul><li><b>Action Turn:</b> each of you does one thing. <b>Fire</b> a gondola gun (two at most): Nerves + Shoot at a fighter. <b>Jink</b> the ship: Nerves + Drive, and a Critical gives everyone +1 die this round. <b>Help</b> a gunner. <b>Patch</b> her: Focus + Fix, and a Critical gives her back 1 Armor.</li>
      <li><b>Reaction Turn:</b> for each gun, tank or fighter that fires, everyone makes a Dangerous Reaction Roll at Basic: Nerves + Stunt, or Nerves + Drive for the <b>steersman</b>. A failure loses 1 Grit (2 against the tank).</li>
      <li><b>The steersman\u2019s failure also costs the ship Armor:</b> 1, or 2 against the tank. When her Armor is gone and she is hit again, she comes down.</li>
      <li>The first Reaction Turn is a surprise: everyone rolls with one die fewer.</li></ul>`];
  const CHASE_HELP = {
    run: 'A Run: every turn each of you makes a Dangerous Reaction Roll. Fail to score at least a Basic after the first turn and you fall behind unless a friend helps. If you lose no Grit you have found an opening: use it to help a friend or to make the next turn easier. Lose all your Grit before it ends and you are caught, not killed.',
    dash: 'A short dash: two successes in a row and you are clear. Two failures in a row and they have you.',
    extended: 'Slipping away: the group needs enough successes before too many failures. One slip can spoil it for everybody, so help each other.',
    timed: 'An escape against the clock: collect enough successes before the turns run out.',
    cumul: 'Keep rolling and collecting successes. The first failure stops it, and what you scored until then counts.',
    best: 'A short contest: whoever wins the most rolls out of three or five takes it.'
  };
  const openHelp = new Set();
  try { if (!localStorage.getItem('tbHelpSeen')) openHelp.add('heat'); } catch (e) {}
  /* where each rule is in the books (js/rules.js): shown under every explanation that comes from a rulebook */
  const RR = (k) => (window.ruleRef ? window.ruleRef(k) : '');
  const OG = window.OG || { spare: () => null, score: () => [0, 0, 0, 0, 0, 0], compare: () => 0, NAMES: [] };      // js/combat.js; the board still works without it
  const HELP_RULES = { heat: ['heat', 'heatpoints', 'pnr', 'camp'], grit: ['grit', 'recover', 'conditions', 'uncommon', 'luck'], speed: ['chase', 'gamble'], roulette: ['roulette', 'spotlight'], dice: ['dice', 'threeone', 'reroll', 'luck', 'spotlight', 'skills'], ride: ['chase', 'help', 'skills'], pool: ['threeone', 'extended', 'help'], battle: ['combat', 'dangerous', 'damage', 'help'] };
  function help(key, html) {
    const h = HELP[key];
    return `<details class="tb-help" data-k="${key}" ${openHelp.has(key) ? 'open' : ''}><summary>${h[0]}</summary><div class="tb-helpbody">${html || h[1]}${RR(HELP_RULES[key] || [])}</div></details>`;
  }
  /* ---- a quieter layout: explanations hide behind a small "?", and long sections fold away. Both choices are remembered on this device. ---- */
  const loadSet = (k) => { try { const a = JSON.parse(localStorage.getItem(k) || '[]'); return new Set(Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []); } catch (e) { return new Set(); } };
  const tipOpen = loadSet('tbTips');
  let foldState = {};
  try { const f = JSON.parse(localStorage.getItem('tbFold') || '{}'); if (f && typeof f === 'object') foldState = f; } catch (e) {}
  const tipBtn = (k) => `<button type="button" class="tb-q" data-a="tip" data-k="${k}" aria-expanded="${tipOpen.has(k)}" aria-label="What is this?" title="What is this?">?</button>`;
  const tipBody = (k, html) => (tipOpen.has(k) ? `<div class="tb-tipbody">${html}</div>` : '');
  const tipRow = (k, label, html) => `<div class="tb-tiprow">${tipBtn(k)}<span>${label}</span></div>${tipBody(k, html)}`;
  const helpRow = (k) => tipRow(k, HELP[k][0], HELP[k][1] + RR(HELP_RULES[k] || []));
  const lab = (title, right, k) => `<div class="tb-lab"><span>${title}${k ? ' ' + tipBtn(k) : ''}</span><span>${right || ''}</span></div>`;
  const foldOpen = (k, def) => (foldState[k] == null ? !!def : !!foldState[k]);
  const fold = (k, title, right, body, def, force) => `<details class="tb-fold tb-sec" data-k="${k}" ${force || foldOpen(k, def) ? 'open' : ''} ${force ? 'data-force="1"' : ''}><summary><span class="tb-ft">${title}</span><span class="tb-fr">${right || ''}</span></summary><div class="tb-fb">${body}</div></details>`;
  const bookRef = (t) => `<div class="rref"><b>Rule:</b> ${t}</div>`;
  const CHASE_RULES = { run: 'run', dash: 'extended', extended: 'extended', timed: 'extended', cumul: 'extended', best: 'extended' };
  const LADDER = [
    ['Building', 'Below 6', (n) => n < 6, 'No Heat Points yet, but every rise is a warning.'],
    ['\u2605 First Heat Point', '6', (n) => n === 6, 'The Director has earned a Heat Point.'],
    ['Climbing', '7 and 8', (n) => n === 7 || n === 8, 'Heat Points can be spent at once or saved for later.'],
    ['\u2605 Second Heat Point', '9', (n) => n === 9, 'Another Heat Point for the Director.'],
    ['Boiling', '10 and 11', (n) => n === 10 || n === 11, 'Very little room left.'],
    ['\u2605 Third Heat Point', '12', (n) => n >= 12, 'The top of the clock. The pressure is at its worst.']
  ];
  const tierOf = (n) => LADDER.find((t) => t[2](n)) || LADDER[0];

  /* ---- the Director's story switch: Point of No Return and Moment of Truth (Adventure book pp.200-201) ---- */
  const lastTruth = () => !!(state && state.ph === 'mot');
  function phaseBanner(s) {
    if (!s || (s.ph !== 'pnr' && s.ph !== 'mot')) return '';
    return s.ph === 'pnr'
      ? `<div class="tb-sec tb-phase"><div class="tb-lab"><span>Point of No Return</span></div><div class="tb-note">There is no way back. From now on no long-term plan and no call for help to the authorities will work. When it ends, everyone Advances.${RR('pnr')}</div></div>`
      : `<div class="tb-sec tb-phase"><div class="tb-lab"><span>Moment of Truth</span></div><div class="tb-note">The final Shot. The Heat has stopped rising, so it stays where it is. A Spotlight can no longer be won back with a coin flip. Nobody is a Hindrance by their cunning any more.${RR('mot')}</div></div>`;
  }
  /* the party's Travel Journal: only what the Director has chosen to show */
  function journalBlock(s) {
    const rv = s.rv && typeof s.rv === 'object' ? s.rv : null, jr = Array.isArray(s.jr) ? s.jr.filter((x) => typeof x === 'string' && x) : [];
    const rows = [];
    if (rv) {
      if (rv.n) rows.push(`<div class="tb-jrow"><b>The Rival</b> ${esc(String(rv.n).slice(0, 40))}</div>`);
      if (rv.d) rows.push(`<div class="tb-jrow"><b>Their Desire</b> ${esc(String(rv.d).slice(0, 80))}</div>`);
      if (Array.isArray(rv.s) && rv.s.length) rows.push(`<div class="tb-jrow"><b>Strong Spots</b> ${rv.s.map((x) => esc(String(x).slice(0, 40))).join(', ')}</div>`);
      if (Array.isArray(rv.w) && rv.w.length) rows.push(`<div class="tb-jrow"><b>Weak Spot found</b> ${rv.w.map((x) => esc(String(x).slice(0, 60))).join('; ')}</div>`);
    }
    jr.slice(0, 8).forEach((t) => rows.push(`<div class="tb-jrow tb-jnote">${esc(t.slice(0, 110))}</div>`));
    if (!rows.length) return '';
    return fold('journal', 'Travel Journal', `${rows.length} ${rows.length === 1 ? 'note' : 'notes'}`, `${rows.join('')}<div class="tb-note">A Weak Spot you know of can give you a Help when you use it against the Rival.${RR('journal')}</div>`, false);
  }

  function heatBlock(s) {
    const h = s.heat || {}, n = num(h.n, 0, 30, 4);
    const total = Math.max(12, n);
    let g = '';
    for (let i = 1; i <= total; i++) {
      const pt = i === 6 || i === 9 || i === 12;
      g += `<span class="tb-pip ${i <= n ? 'on' : ''} ${pt ? 'pt' : ''}">${pt ? '\u2605' : ''}</span>`;
    }
    const t = tierOf(n);
    const ladder = LADDER.map((r) => `<li class="${r[2](n) ? 'now' : ''}"><b>${r[1]}: ${r[0]}.</b> ${r[3]}</li>`).join('');
    return `<div class="tb-sec"><div class="tb-lab"><span>Heat</span><span>${esc(t[0].replace('\u2605 ', ''))}</span></div>
      <div class="tb-big">${n}<small>${esc(t[3])}</small></div>
      <div class="tb-pips" style="margin-top:7px">${g}</div>
      <div class="tb-note">At each star (6, 9, 12) the Director earns a Heat Point to spend on a complication.${RR('heatpoints')}</div>
      ${help('heat', HELP.heat[1].replace('%LADDER%', ladder))}</div>`;
  }

  function noticeBlock(s, mineOnly) {
    const inParty = partyOf(s).some((x) => x.slug === me);
    const who = inParty ? me : '';
    const all = (Array.isArray(s.notices) ? s.notices : []).filter((x) => x && x.text);
    const list = all.filter((x) => mineOnly ? (x.to && x.to === who) : (!x.to || x.to === who)).slice(0, 5);
    const hidden = (who || mineOnly) ? 0 : all.filter((x) => x.to).length;
    if (!list.length && !hidden) return '';
    const nm = (slug) => { const m = partyOf(s).find((x) => x.slug === slug); return (m && m.name) || slug; };
    const rows = list.map((x) => {
      const d = new Date(x.t), tm = isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const txt = String(x.text).slice(0, 200);
      if (x.to) return `<li class="tb-tg"><span class="tb-nt-t">${esc(tm)}</span><span><b>TELEGRAM FOR ${esc(String(nm(x.to)).toUpperCase())}</b><br>${esc(telegramize(txt))}</span></li>`;
      return `<li><span class="tb-nt-t">${esc(tm)}</span><span>${esc(txt)}</span></li>`;
    }).join('');
    const hint = hidden ? `<div class="tb-note">There ${hidden === 1 ? 'is a telegram' : 'are telegrams'} waiting for one of you. Open your character\u2019s tab and press \u201cI am playing\u2026\u201d to read yours.</div>` : '';
    return `<div class="tb-sec tb-notices"><div class="tb-lab"><span>${mineOnly ? '\u2709 Telegrams for you' : '\u2709 From the Director'}</span></div><ul>${rows}</ul>${hint}</div>`;
  }
  function whereBlock(s) {
    const w = s.scene;
    if (!w || !w.on || !String(w.text || '').trim()) return '';
    return `<div class="tb-sec tb-where"><div class="tb-lab"><span>Where we are</span></div><div class="tb-where-t">${esc(String(w.text).slice(0, 60))}</div></div>`;
  }

  // who fires on the airship in this round's Reaction Turn (guns 1 to 3, tank 1 and 2, fighters from 2)
  function battleSources(c) {
    const out = [], r = c.round;
    if (c.gunsOn !== false && r <= 3) out.push('the guns');
    if (r <= 2) out.push('the tank (double)');
    if (c.fightersOn !== false && r >= 2) (c.fg || []).forEach((g, i) => { if (g > 0) out.push('fighter ' + 'AB'[i]); });
    return out;
  }
  function chaseBlock(c) {
    if (!c || !c.kind) return '';
    const nm = esc(c.name || 'The chase');
    let body = '';
    if (c.kind === 'run') {
      const t = num(c.turn, 1, 20, 1), tot = num(c.total, 1, 20, 5);
      body = `<div class="row"><span>${c.showTotal ? 'Turn ' + t + ' of ' + tot : 'Turn ' + t}</span>${c.showTotal ? pips(t, tot, () => 'lg') : ''}</div>`;
      const f = (c.fallen || []).filter(Boolean);
      body += f.length ? `<div class="tb-note">Fallen behind: ${f.map(esc).join(', ')}</div>` : '';
    } else if (c.kind === 'speed') {
      const tot = num(c.need, 6, 18, 10), fill = num(c.filled, 0, tot, 0), sp = num(c.speed, 0, 6, 0), amax = num(c.amax, 0, 6, 0), arm = num(c.armor, 0, amax || 9, 0), hotn = c.hot === true ? 2 : num(c.hot, 0, 3, 0), noride = !!c.noride;
      const cd = num(c.countdown, 0, 20, 0), left = num(c.left, 0, cd, 0), turn = num(c.turn, 1, 99, 1), react = c.phase === 'reaction';
      let sg = '';
      const smx = num(c.smax, 1, 6, 6);
      for (let i = 1; i <= 6; i++) sg += `<span class="tb-pip lg ${i <= sp ? 'good on' : ''} ${i >= 5 ? 'pt' : ''} ${i > smx ? 'cap' : ''}">${i}</span>`;
      let ng = '';
      if (c.secret) { for (let i = 1; i <= fill; i++) ng += '<span class="tb-pip lg good on"></span>'; ng += '<span class="tb-pip lg">?</span>'; }
      else for (let i = 1; i <= tot; i++) ng += `<span class="tb-pip lg ${i <= fill ? 'good on' : ''} ${i % 3 === 0 && i / 3 <= hotn ? 'hotbox' : ''}"></span>`;
      body = `<div class="row"><span>${react ? 'Reaction Turn' : 'Action Turn'} ${turn}: ${react ? 'the pursuit hits back' : 'push the ride'}</span></div>
        <div class="row"><span>Speed ${sp}${sp >= smx ? ' (Top Speed)' : ''}</span><div class="tb-pips">${sg}</div></div>
        <div class="row"><span>${c.secret ? 'Need: ' + fill + ' filled (the total is secret)' : 'Need ' + fill + ' of ' + tot}</span><div class="tb-pips">${ng}</div></div>`;
      if (cd) body += `<div class="row"><span>Turns left ${left} of ${cd}</span>${pips(left, cd, () => 'lg')}</div>`;
      if (amax) body += `<div class="row"><span>The ride\u2019s Armor ${arm} of ${amax}</span>${pips(arm, amax, () => 'good lg')}</div>` + (arm === 0 && !c.boom ? '<div class="tb-note tb-warn">The Armor is gone. The next hit blows the ride up.</div>' : '');
      else if (arm) body += `<div class="row"><span>The ride\u2019s Armor ${arm}</span>${pips(arm, arm, () => 'lg')}</div>`;
      if (c.ride) body += `<div class="tb-note">The ride: <b>${esc(String(c.ride).slice(0, 30))}</b>${smx < 6 ? ', top Speed ' + smx : ''}.</div>` + gunsHtml(c.ride);
      if (c.wreck) body += '<div class="tb-note tb-warn">The ride is wrecked.</div>';
      if (c.boom) body += '<div class="tb-note tb-err">The ride explodes. Everyone loses 6 Grit.</div>';
      if (react && num(c.rx, -1, 5, -1) >= 0 && window.CHASE_RX && window.CHASE_RX[c.rx]) { const x = window.CHASE_RX[c.rx]; body += `<div class="tb-note"><b>${esc(x[0])}.</b> A Dangerous Reaction Roll at Critical: ${noride ? 'everyone rolls ' + esc(x[2]) : 'the driver rolls ' + esc(x[1]) + ', everyone else ' + esc(x[2])}.</div>`; }
      if (num(c.sa, -1, 9, -1) >= 0 && window.CHASE_SA && window.CHASE_SA[c.sa]) body += `<div class="tb-note tb-warn"><b>${esc(window.CHASE_SA[c.sa][0])}!</b> ${esc(window.CHASE_SA[c.sa][2])}</div>`;
      if (c.sk) body += '<div class="tb-note">Spinout: nobody on the ride makes a Reaction Roll this turn.</div>';
      if (c.minf) body += '<div class="tb-note tb-warn">Minimum Speed 4: end a Reaction Turn slower than that and the chase is lost.</div>';
      else if (c.mins && turn > 3) body += `<div class="tb-note tb-warn">Minimum Speed: after every Reaction Turn the Director rolls a die. If it is higher than your Speed, you lose.${c.mdie ? ' Last die: ' + num(c.mdie, 1, 9, 1) + '.' : ''}</div>`;
      if (c.g60) body += '<div class="tb-note tb-err">Gone in 60 Seconds: you lose at the end of your next Action Turn.</div>';
      if (sp >= 6) body += `<div class="tb-note">${c.ft ? 'Top Speed: Full Throttle! means no penalty.' : 'Top Speed: the driver takes -1 on Action Rolls.'}</div>`;
      else if (sp === 5) body += '<div class="tb-note">Speed 5: the driver\u2019s Action Rolls are Gambles.</div>';
      if (cd && left === 0 && !c.outcome) body += '<div class="tb-note tb-err">The countdown has run out.</div>';
      const crew = (Array.isArray(state && state.party) ? state.party : []).map((m) => m.name).filter(Boolean);
      const drv = noride ? '' : String(c.driver || '').slice(0, 40);
      if (noride) {
        const lb = (Array.isArray(c.fallen) ? c.fallen : []).filter(Boolean);
        body += '<div class="tb-note">On foot: everyone rolls an Action Roll. Run out of Grit and you are left behind.</div>' + (lb.length ? `<div class="tb-note tb-err">Left behind: ${lb.map(esc).join(', ')}</div>` : '');
      } else if (drv) body += `<div class="tb-driver"><b>\u2638 Driver: ${esc(drv)}</b><span>${crew.filter((n) => n !== drv).length ? 'Helping: ' + crew.filter((n) => n !== drv).map(esc).join(', ') : ''}</span></div>`;
      else body += '<div class="tb-note">No driver has been named yet.</div>';
      body += help('speed') + (noride ? '' : help('ride'));
    } else if (c.kind === 'dash') {
      body = `<div class="row"><span>Two clean rolls in a row to get clear</span>${pips(num(c.ok, 0, 2, 0), 2, () => 'good lg')}</div>
        <div class="row"><span>Two slips in a row and they have you</span>${pips(num(c.bad, 0, 2, 0), 2, () => 'lg')}</div>`;
    } else if (c.kind === 'extended') {
      const need = num(c.need, 1, 12, 3), lim = num(c.limit, 1, 12, 3);
      body = `<div class="row"><span>Successes ${num(c.got, 0, 12, 0)} of ${need}</span>${pips(num(c.got, 0, need, 0), need, () => 'good lg')}</div>
        <div class="row"><span>Failures ${num(c.fails, 0, 12, 0)} of ${lim}</span>${pips(num(c.fails, 0, lim, 0), lim, () => 'lg')}</div>`;
    } else if (c.kind === 'timed') {
      const need = num(c.need, 1, 12, 3), tot = num(c.turns, 1, 20, 5), t = num(c.turn, 0, tot, 0);
      body = `<div class="row"><span>Successes ${num(c.got, 0, 12, 0)} of ${need}</span>${pips(num(c.got, 0, need, 0), need, () => 'good lg')}</div>
        <div class="row"><span>Turn ${t} of ${tot}</span>${pips(t, tot, () => 'lg')}</div>`;
    } else if (c.kind === 'cumul') {
      const got = num(c.got, 0, 20, 0);
      body = `<div class="row"><span>Successes so far ${got}</span>${pips(Math.min(got, 12), Math.max(6, Math.min(got, 12)), () => 'good lg')}</div>
        <div class="tb-note">${c.stop ? 'A failure. The rolling stops here and the ' + got + ' success' + (got === 1 ? '' : 'es') + ' count.' : 'Keep rolling. The first failure stops it, and everything you scored until then counts.'}</div>`;
    } else if (c.kind === 'best') {
      const of = num(c.of, 3, 5, 3), win = Math.floor(of / 2) + 1;
      body = `<div class="row"><span>Best of ${of}: first to ${win}</span></div>
        <div class="row"><span>Won ${num(c.ok, 0, of, 0)}</span>${pips(num(c.ok, 0, of, 0), win, () => 'good lg')}</div>
        <div class="row"><span>Lost ${num(c.bad, 0, of, 0)}</span>${pips(num(c.bad, 0, of, 0), win, () => 'lg')}</div>`;
    } else if (c.kind === 'pool') {
      const tg = num(c.target, 5, 40, 15), got = num(c.got, 0, 99, 0), mn = num(c.min, 1, 9, 1), hits = num(c.hits, 0, 4, 0), rd = num(c.round, 1, 99, 1), sunk = hits >= 4;
      body = `<div class="row"><span>Round ${rd}: everyone rolls, and the successes go into one pool</span></div>
        <div class="row"><span>The pool ${Math.min(got, tg)} of ${tg}</span>${pips(Math.min(got, tg), tg, () => 'good lg')}</div>
        <div class="row"><span>To stay unseen, a round must score at least ${mn} Basic${mn === 1 ? '' : 's'}</span></div>
        <div class="row"><span>Hits on the boat ${hits} of 4${sunk ? ' (sunk: you are swimming)' : ''}</span>${pips(hits, 4, (i) => i === 4 ? 'hotbox lg' : 'lg')}</div>`;
      if (c.last === 'spotted') body += '<div class="tb-note tb-err">Last round: spotted.</div>';
      else if (c.last === 'unseen') body += '<div class="tb-note">Last round: unseen.</div>';
      if (sunk) body += '<div class="tb-note tb-err">The boat is gone. Each spotted round, everyone makes a Dangerous Reaction Roll at Basic (Brawn + Stunt or Nerves + Stealth) and loses 1 Grit on a failure.</div>';
      body += help('pool');
    } else if (c.kind === 'battle') {
      const mx = num(c.max, 4, 16, 10), ar = num(c.armor, -1, mx, mx), rd = num(c.round, 1, 99, 1), react = c.phase === 'reaction', fm = num(c.fmax, 1, 12, 6);
      const fo = c.fightersOn !== false, go = c.gunsOn !== false, fg = (Array.isArray(c.fg) ? c.fg : [fm, fm]).slice(0, 2).map((v) => num(v, 0, fm, fm));
      const fire = battleSources({ round: rd, gunsOn: go, fightersOn: fo, fg });
      body = `<div class="row"><span>Round ${rd}, ${react ? 'Reaction Turn: they fire on her' : 'Action Turn: fire, jink, help or patch'}</span></div>
        <div class="row"><span>The airship\u2019s Armor ${Math.max(ar, 0)} of ${mx}${ar < 0 ? ' (gone: the next hit brings her down)' : ''}</span>${pips(Math.max(ar, 0), mx, () => 'good lg')}</div>`;
      if (fo) body += ['A', 'B'].map((n, i) => `<div class="row"><span>Fighter ${n}: ${rd === 1 ? 'taking off' : fg[i] > 0 ? fg[i] + ' of ' + fm + ' Grit' : 'shot down'}</span>${pips(fg[i], fm, () => 'lg')}</div>`).join('');
      else body += '<div class="tb-note">The fighters are grounded.</div>';
      if (react) body += `<div class="tb-note">${fire.length ? 'Firing now: ' + fire.join(', ') + '.' : 'Nothing is in range this turn.'}${rd === 1 ? ' A surprise: one die fewer for everyone.' : ''}</div>`;
      const sm = String(c.steer || '').slice(0, 40);
      body += sm ? `<div class="tb-driver"><b>\u2638 Steersman: ${esc(sm)}</b></div>` : '<div class="tb-note">No steersman has been named yet.</div>';
      body += help('battle');
    }
    let out = '';
    if (c.outcome === 'clear') out = `<div class="tb-out clear">${c.kind === 'speed' ? 'Need is full: you made it' : c.kind === 'battle' ? 'She is clear' : 'You are clear'}</div>`;
    else if (c.outcome === 'caught') out = `<div class="tb-out caught">${c.kind === 'battle' ? 'She is going down' : c.kind === 'speed' && ({ boom: 'The ride explodes: the chase is lost', grit: 'Nobody has any Grit left: the chase is lost', time: 'Out of time: the chase is lost', slow: 'Too slow: the chase is lost', out: 'You gave up the chase', gone: 'Out of time: the chase is lost' })[c.why] || (c.kind === 'best' ? 'You lost the contest' : 'They have you')}</div>`;
    const how = CHASE_HELP[c.kind] ? `<div class="tb-note">${CHASE_HELP[c.kind]}${RR(CHASE_RULES[c.kind])}</div>` : '';
    return `<div class="tb-sec"><div class="tb-chase"><h4>\u2756 ${nm}</h4>${body}${out}${how}</div></div>`;
  }

  function partyBlock(s) {
    const p = Array.isArray(s.party) ? s.party : [];
    if (!p.length) return '<div class="tb-sec"><div class="tb-note">The Director has not set the party yet.</div></div>';
    const rows = p.map((c) => {
      const grit = num(c.grit, 0, 12, 0), luck = num(c.luck, 0, 6, 1), bul = num(c.bul, 1, 6, 1);
      const cond = (c.cond || []).map((x) => `<span class="tb-chip">${esc(x)}</span>`).join('');
      let g = '';
      for (let i = 1; i <= 12; i++) g += `<span class="tb-pip ${i <= grit ? 'on' : ''} ${i === 8 ? 'bad' : ''} ${i === 12 ? 'hotbox' : ''}" ${i === 8 ? 'title="Bad Box"' : i === 12 ? 'title="Hot Box"' : ''}></span>`;
      return `<div class="tb-pc"><div class="nm"><span>${esc(c.name || c.slug)}${s.key && s.key === c.slug ? ' <i class="tb-keyg" title="Holds the Key" aria-label="holds the Key">\ud83d\udddd</i>' : ''}</span><em>Luck ${'\u2726'.repeat(luck) || '0'} \u00b7 Bullets ${bul}</em></div>
        <div class="tb-pips">${g}</div>${cond ? `<div class="tb-chips">${cond}</div>` : ''}</div>`;
    }).join('');
    return `<div class="tb-sec">${lab('The party', 'Grit boxes marked', 'party')}${tipBody('party', '<p>Red boxes are marked. The gold-edged 8th is the Bad Box and the red-edged 12th is the Hot Box. A key marks whoever holds the Key.</p>')}${rows}${help('rail')}${help('grit')}</div>`;
  }

  /* telegram style: capitals, and every full stop becomes STOP (the same function as the site's telegram form) */
  function telegramize(text) {
    let t = String(text == null ? '' : text).replace(/\r/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
    t = t.replace(/\b(Mr|Mrs|Ms|Dr|St|Capt|Col|Lt|Prof|Messrs|No)\./gi, '$1\u0001').replace(/\b([ei])\.([ge])\./gi, '$1\u0001$2\u0001');
    t = t.replace(/\.{2,}/g, '.');
    t = t.replace(/\.(?=\s|$)/g, ' STOP').replace(/\u0001/g, '');
    t = t.toUpperCase().replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (t && !/STOP$/.test(t) && !/[?!]$/.test(t)) t += ' STOP';
    return t;
  }
  const DIRME = 'director';      // `me` is this when the Director is also playing at the table (no character chosen)
  let wantDir = false;
  function setMe(v) {
    me = v; try { if (v) localStorage.setItem('tbMe', v); else localStorage.removeItem('tbMe'); } catch (x) {}
    if (v === DIRME || !v) { thread = { msgs: [], msgOn: false }; threadFor = ''; }
    askId = ''; askMine = ''; showAsk();      // a different character answers for themselves: ask the server again
    announceMe(); lastHello = 0; sayHello(); if (cfg && cfg.url) setTimeout(poll, 0);
  }
  const announceMe = () => { try { if (window.parent !== window) window.parent.postMessage({ type: 'tb-me', slug: me }, '*'); } catch (e) {} };
  const typing = () => { const a = document.activeElement; return !!(a && panel.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName)); };
  const CONDS = ['Tired', 'Hurt', 'Nervous', 'Like a Fool', 'Distracted', 'Scared', 'Broken', 'Relaxed', 'Poisoned', 'Stunned', 'Frozen', 'Weak'];
  const partyOf = (s) => (Array.isArray(s && s.party) ? s.party : []);

  function tabsBar(s, noTable) {
    const p = partyOf(s); if (!p.length) return '';
    const drvs = [s.chase, s.chase2].filter((x) => x && x.kind === 'speed' && !x.outcome && !x.noride).map((x) => String(x.driver || '')).filter(Boolean), drvOf = (n) => drvs.includes(n);
    const items = p.map((m) => {
      const ch = chars.find((x) => x.slug === m.slug) || {};
      const grit = num(m.grit, 0, 12, 0), luck = num(m.luck, 0, 6, 1), nc = Array.isArray(m.cond) ? m.cond.length : 0;
      const mine = me === m.slug, msg = mine && unread();
      const br = msg ? '\u2709' : (drvOf(m.name) ? 'D' : '');
      const tip = `${m.name || m.slug}: Grit ${grit} of 12, Luck ${luck}${nc ? ', ' + nc + (nc === 1 ? ' Condition' : ' Conditions') : ''}${mine ? ' (you)' : ''}`;
      const face = ch.portrait ? `<img src="${esc(ch.portrait)}" alt="">` : `<span class="ini">${esc(String(m.name || m.slug).slice(0, 1))}</span>`;
      return `<div class="tb-avw"><button type="button" role="tab" data-tab="${esc(m.slug)}" aria-selected="${tabSel === m.slug}" aria-label="${esc(tip)}" title="${esc(tip)}" class="tb-av ${mine ? 'me' : ''}">${face}<i class="c tl">${grit}</i><i class="c tr">${luck}</i>${nc ? `<i class="c bl">${nc}</i>` : ''}${br ? `<i class="c br ${msg ? 'msg' : ''}">${br}</i>` : ''}</button><span class="tb-avn">${esc(ch.short || m.name || m.slug)}</span></div>`;
    }).join('');
    return `<nav class="tb-rail" role="tablist" aria-label="The party">${noTable ? '' : `<div class="tb-avw"><button type="button" role="tab" data-tab="table" aria-selected="${tabSel === 'table'}" aria-label="The table" title="The table" class="tb-av tbl"><span class="ini">\u2756</span></button><span class="tb-avn">Table</span></div>`}${items}<div class="tb-avw"><button type="button" class="tb-av dir ${me === DIRME ? 'me' : ''}" data-a="director" aria-label="${me === DIRME ? 'Director (you are playing as the Director)' : 'Director (asks for the Director code)'}" title="${me === DIRME ? 'Director (you are playing as the Director)' : 'Director (asks for the Director code)'}"><img alt="" src="assets/extension/director-icon.jpg"></button><span class="tb-avn">Director</span></div></nav>`;
  }


  /* ===== the Death Roulette: the back of a six-shooter. Rounds fill chambers 1..N. A roll of r brings chamber r to the top:
     a loaded chamber (r is not above the Lethal Bullets) is a fail; an empty one survives and another chamber is filled. ===== */
  const rl = { busy: false, dirty: false };
  const restDeg = (r) => (360 - ((num(r, 1, 6, 1) - 1) * 60)) % 360;
  function cylinder(bul, last) {
    const cx = 110, cy = 128, R = 94, ring = 55, f = (n) => n.toFixed(1);
    let ch = '', rim = '';
    // a ratchet star for the hub: six teeth
    let star = ''; for (let i = 0; i < 6; i++) { const a = i * 60; star += `<path d="M-4.5 -21.5 L4.5 -21.5 L6 -15.5 L-6 -15.5 Z" transform="rotate(${a})" fill="#23262b" stroke="#0d0e10" stroke-width="1"/>`; }
    for (let k = 1; k <= 6; k++) {
      const a = (k - 1) * Math.PI / 3, x = cx + ring * Math.sin(a), y = cy - ring * Math.cos(a);
      const nx = cx + 85 * Math.sin(a), ny = cy - 85 * Math.cos(a);
      ch += `<g><circle cx="${f(x)}" cy="${f(y)}" r="27" fill="url(#tbRim)" stroke="#6f7478" stroke-width="1.2"/>`;
      if (k <= bul) {
        ch += `<circle cx="${f(x)}" cy="${f(y)}" r="23.5" fill="url(#tbBrass)" stroke="#7d5413" stroke-width="1.6"/><circle cx="${f(x)}" cy="${f(y)}" r="19" fill="none" stroke="rgba(110,72,12,.55)" stroke-width="1.4"/><circle cx="${f(x)}" cy="${f(y)}" r="9.5" fill="url(#tbPrimer)" stroke="#5d646b" stroke-width="1.4"/><ellipse cx="${f(x - 3)}" cy="${f(y - 3.5)}" rx="3.2" ry="2" fill="rgba(255,255,255,.85)"/><path d="M${f(x - 17)} ${f(y - 7)}a19 19 0 0 1 12 -11" fill="none" stroke="rgba(255,246,205,.75)" stroke-width="2.4" stroke-linecap="round"/>`;
      } else {
        ch += `<circle cx="${f(x)}" cy="${f(y)}" r="23" fill="url(#tbBore)" stroke="#2b2d30" stroke-width="1.6"/><ellipse cx="${f(x + 2.5)}" cy="${f(y + 3.5)}" rx="13.5" ry="13" fill="#0b0b0c" stroke="#4a4e52" stroke-width="1.6"/><ellipse cx="${f(x - 6)}" cy="${f(y - 9)}" rx="9" ry="3.4" fill="rgba(255,255,255,.12)" transform="rotate(-35 ${f(x - 6)} ${f(y - 9)})"/>`;
      }
      ch += `<text x="${f(nx)}" y="${f(ny + 3)}" text-anchor="middle" font-size="9" font-weight="700" font-family="system-ui,sans-serif" fill="#5b5f63" transform="rotate(${(k - 1) * 60} ${f(nx)} ${f(ny)})">${k}</text></g>`;
    }
    return `<svg class="tb-cyl" viewBox="0 0 220 236" role="img" aria-label="A revolver cylinder from behind with ${bul} of 6 chambers loaded">
      <defs>
        <radialGradient id="tbNickel" cx=".38" cy=".3" r=".95"><stop offset="0" stop-color="#f3f3f1"/><stop offset=".45" stop-color="#c3c5c6"/><stop offset="1" stop-color="#7d8285"/></radialGradient>
        <radialGradient id="tbRim" cx=".4" cy=".35" r=".9"><stop offset="0" stop-color="#fafaf8"/><stop offset="1" stop-color="#9b9fa2"/></radialGradient>
        <radialGradient id="tbBore" cx=".4" cy=".35" r=".9"><stop offset="0" stop-color="#4a4d51"/><stop offset="1" stop-color="#17181a"/></radialGradient>
        <radialGradient id="tbBrass" cx=".35" cy=".28" r=".9"><stop offset="0" stop-color="#ffe9a0"/><stop offset=".5" stop-color="#e0a82e"/><stop offset="1" stop-color="#9a6612"/></radialGradient>
        <radialGradient id="tbPrimer" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#c9d0d6"/><stop offset="1" stop-color="#7d868e"/></radialGradient>
        <radialGradient id="tbHub" cx=".4" cy=".35" r=".9"><stop offset="0" stop-color="#6d7479"/><stop offset="1" stop-color="#1f2225"/></radialGradient>
        <radialGradient id="tbPin" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff2b0"/><stop offset="1" stop-color="#b9831d"/></radialGradient>
      </defs>
      <ellipse cx="${cx}" cy="${cy + 10}" rx="${R + 8}" ry="${R + 4}" fill="rgba(0,0,0,.35)"/>
      <g id="tbCyl" style="transform-origin:${cx}px ${cy}px;transform:rotate(${restDeg(last ? last.r : 1)}deg)">
        <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#tbNickel)" stroke="#5d6165" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${R - 5}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.2"/>
        ${ch}
        <circle cx="${cx}" cy="${cy}" r="29" fill="url(#tbRim)" stroke="#6f7478" stroke-width="1.2" opacity=".9"/>
        <g transform="translate(${cx} ${cy})"><circle r="26.5" fill="url(#tbHub)" stroke="#0d0e10" stroke-width="1.5"/>${star}<circle r="14" fill="#3a3f44" stroke="#0d0e10" stroke-width="1.5"/><circle r="10.5" fill="url(#tbHub)"/><circle r="4.2" fill="url(#tbPin)" stroke="#6b470c" stroke-width="1"/></g>
      </g>
      <path d="M110 33l-9 -17h18z" fill="#e6c46a" stroke="#6b470c" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  }
  const QUIPS = [
    'Lady Luck gave you a wink and a nod.', 'Not today, Mr. Reaper. The picture isn\u2019t finished with you yet.', 'Close as a coat of paint, pal, but still standing.',
    'The Reaper tipped his hat and walked on.', 'Somebody up there likes you, and he\u2019s got a good arm.', 'A near thing, old sport. A very near thing.',
    'Swell luck! Don\u2019t spend it all in one place.', 'More lives than an alley cat in a fish market.', 'Holy smoke, you dodged the undertaker again.',
    'Gee whiz, even the bullet blinked.', 'By the skin of your teeth, brother!', 'The undertaker will have to wait. He\u2019s got other fish to fry.',
    'Hot dog! Still ticking.', 'Fortune smiles upon the foolhardy.', 'You cheated the Grim Reaper out of a good evening\u2019s work.',
    'Cripes, that was close, but the show goes on!', 'The cylinder clicked, the crowd gasped, and the hero lived to fight another day.',
    'Well, stop the presses: the Adventurer lives!'
  ];
  const BAD_QUIPS = [
    'The cylinder stops, and the room goes very quiet.', 'Lady Luck looked the other way.', 'The Reaper tips his hat, and this time he means it.',
    'Curtains, pal. The final reel has run out.', 'The undertaker gets his evening after all.', 'The click you were hoping for turned into a bang.',
    'Hold the front page: the Adventurer takes a bow.', 'The wheel of fortune has no more good news for you.', 'A cruel turn of the cylinder, friend.',
    'The lights dim, the orchestra swells, and the hero is gone.', 'Fate dealt from the bottom of the deck.', 'Luck ran dry, old sport.',
    'The final curtain falls with a thunderclap.', 'The Reaper collects at last.', 'Not even a four-leaf clover could help now.',
    'Gee whiz, that one had your name engraved on it.', 'The newsreel fades to black.'
  ];
  const quipOf = (d, pool) => { pool = pool || QUIPS; const q = Number(d.q); if (Number.isFinite(q) && q >= 0) return pool[q % pool.length]; let h = 0; String(d.t || d.r).split('').forEach((c) => { h = (h * 31 + c.charCodeAt(0)) % 9973; }); return pool[h % pool.length]; };
  function rouletteNote(m) {
    const d = m && m.dr; if (!d) return '';
    if (d.f && d.s) return `<div class="tb-note tb-roul good">Chamber ${d.r} came up <b>loaded</b>, but a friend spent a Spotlight to save you. Another round goes in.</div>`;
    return d.f ? `<div class="tb-note tb-roul bad">Chamber ${d.r} came up <b>loaded</b>. ${esc(quipOf(d, BAD_QUIPS))} <span class="tb-quiet">(Left for Dead, unless a friend spends a Spotlight to save you.)</span></div>`
      : `<div class="tb-note tb-roul good">Chamber ${d.r} came up <b>empty</b>. ${esc(quipOf(d))} <span class="tb-quiet">(+1 Lethal Bullet)</span></div>`;
  }
  function saveMe() {
    const m = partyOf(state).find((x) => x.slug === me); if (!m || !state.playerEdit || rl.busy || !(m.dr && m.dr.f && !m.dr.s)) return;
    editMine({ bul: Math.min(6, num(m.bul, 1, 6, 1) + 1), dr: { r: m.dr.r, f: 1, s: 1, q: m.dr.q } });
  }
  function spinTo(r) {
    const m = partyOf(state).find((x) => x.slug === me); if (!m || !state.playerEdit || rl.busy) return;
    const bul = num(m.bul, 1, 6, 1), el = panel.querySelector('#tbCyl'); if (!el) return;
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, ms = calm ? 300 : 3600;
    rl.busy = true; rl.dirty = false;
    panel.querySelectorAll('[data-a="roll"],[data-a="rolled"],[data-a="spot"]').forEach((b) => { b.disabled = true; });
    el.getBoundingClientRect();
    el.style.transition = `transform ${ms}ms cubic-bezier(.12,.62,.16,1)`;
    el.style.transform = `rotate(${1800 + restDeg(r)}deg)`;
    setTimeout(() => {
      rl.busy = false;
      const fail = r <= bul;
      editMine({ bul: fail ? bul : Math.min(6, bul + 1), dr: { r, f: fail ? 1 : 0, q: Math.floor(Math.random() * 100) } });
    }, ms + 250);
  }
  const rollD6 = () => { const a = new Uint32Array(1); let v; do { crypto.getRandomValues(a); v = a[0]; } while (v >= 4294967292); return (v % 6) + 1; };

  /* ===== the stats, the dice, the Spotlight and the coin (Outgunned Adventure: Attribute + Skill dice, matching faces) ===== */
  let stats = {};      // data/stats.json: each character's Attributes, Skills and Feats, read from their sheets
  const ATTRS = [['brawn', 'Brawn', ['endure', 'fight', 'force', 'stunt']], ['nerves', 'Nerves', ['cool', 'drive', 'shoot', 'survival']], ['smooth', 'Smooth', ['flirt', 'leadership', 'speech', 'style']], ['focus', 'Focus', ['detect', 'fix', 'heal', 'know']], ['crime', 'Crime', ['awareness', 'dexterity', 'stealth', 'streetwise']]];
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const ATTR_NAME = {}; ATTRS.forEach((a) => { ATTR_NAME[a[0]] = a[1]; });
  const COND_HIT = { 'Hurt': 'brawn', 'Nervous': 'nerves', 'Like a Fool': 'smooth', 'Distracted': 'focus', 'Scared': 'crime' };
  const FACE = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const TIERS = [null, ['Basic Success', 'basic'], ['Critical Success', 'crit'], ['Extreme Success', 'extreme'], ['Impossible Success', 'impossible'], ['Jackpot!', 'jackpot']];
  const NUMW = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const DIFFS = [['', 'Not set'], ['b', 'Basic'], ['c', 'Critical'], ['e', 'Extreme'], ['i', 'Impossible'], ['bb', 'Double Basic'], ['cc', 'Double Critical'], ['ee', 'Double Extreme']];
  const lvl = (size) => Math.min(size, 6) - 1;      // two alike = Basic (1) ... five = Impossible (4), six or more = Jackpot (5)
  const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function setsOf(dice, dead) {
    const by = {};
    dice.forEach((v, i) => { if (dead && dead.has(i)) return; (by[v] = by[v] || []).push(i); });
    return Object.entries(by).filter(([, a]) => a.length >= 2).map(([f, a]) => ({ face: +f, size: a.length, idx: a })).sort((a, b) => b.size - a.size || b.face - a.face);
  }
  const sigOf = (sets) => sets.map((s) => s.size).sort((a, b) => a - b).join(',');
  function evaluate(sets, key) {      // three of a lower success make one of the next level up
    const L = { b: 1, c: 2, e: 3, i: 4 }[key[0]], need = key.length;
    const c = [0, 0, 0, 0, 0, 0]; sets.forEach((s) => { c[lvl(s.size)]++; });
    let combined = false;
    for (let l = 1; l < L; l++) { const k = Math.floor(c[l] / 3); if (k) { c[l + 1] += k; combined = true; } }
    let units = 0; for (let l = L; l <= 5; l++) units += c[l] * Math.pow(3, l - L);
    return { ok: units >= need, units, need, combined, L };
  }
  const DIE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="8.5" cy="8.5" r="1.7" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.7" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.7" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.7" fill="currentColor"/></svg>';
  const diamonds = (v) => '\u25c6'.repeat(v) + '\u25c7'.repeat(Math.max(0, 3 - v));
  const meChar = () => partyOf(state || {}).find((x) => x.slug === me);

  /* Spotlight: kept on the board's server (the Director sees it). Until the server script is updated it is kept on this device only. */
  let serverSpot = false;
  const localSpot = () => { try { return JSON.parse(localStorage.getItem('tbSpot') || '{}') || {}; } catch (e) { return {}; } };
  const spotOf = (m) => {
    if (m && m.spot != null && Number.isFinite(Number(m.spot))) return num(m.spot, 0, 3, 1);
    const L = localSpot(); return m && L[m.slug] != null ? num(L[m.slug], 0, 3, 1) : 1;
  };
  const keepLocalSpot = (slug, v) => { try { const L = localSpot(); L[slug] = v; localStorage.setItem('tbSpot', JSON.stringify(L)); } catch (e) {} };

  /* ---- each character's extra sheet: Cash and gear. Kept on the board's server so the Director can see it; until the server script is
     updated it stays on this device only. The starting contents come from each character's sheet (data/gear.json). ---- */
  let serverSheet = false, gearSeed = {}, sheets = {}, sheetPend = {}, sheetT = 0, sheetLast = 0, sheetMsg = '';
  let gearUi = { nm: '', d: '', k: 'g', where: 'bag', shop: 0 }, keyUi = { to: '', camp: false, msg: '' }, pendKey = {}, pendX = {};
  const SHEET_MAX = 5800;
  const SHOP = [      // Adventure book, pp. 132 and 133 (printed numbers): name, price in $, kind, what it does
    ['Pistol/Revolver', 1, 'f', 'Allows you to shoot'], ['Old Rifle', 1, 'f', 'Slow Reload. Shoots with +1'], ['Hunting Rifle', 2, 'f', 'Accurate, Slow Reload. Shoots with +1'],
    ['Shotgun', 2, 'f', 'Impact, Slow Reload. Shoots with +1'], ['Machine Gun', 3, 'f', 'Rapid Fire. Shoots with +1'],
    ['Bow', 2, 's', 'Silent, Single Shot'], ['Hunting Bow', 3, 's', 'Accurate, Silent, Single Shot. Shoots with +1'], ['Dynamite', 2, 's', 'Boom!, Single Shot'],
    ['Knife', 1, 'm', 'Sharp'], ['Machete/Axe', 1, 'm', 'Melee Weapon, Sharp'], ['Club/Hammer', 1, 'm', 'Impact, Melee Weapon'], ['Boomerang', 2, 'm', 'Comes back when thrown'], ['Whip', 1, 'm', 'Melee Weapon. Grabs distant items'],
    ['Compass', 1, 'g', 'Help to find your bearings or magnetic North'], ['Rope', 1, 'g', 'A long rope, very sturdy'], ['Tool-bag', 1, 'g', 'Help to repair objects or rides'], ['Lighter', 1, 'g', 'Help to light a fire'],
    ['Lantern', 1, 'g', 'Help to see in the dark; Hindrance when hiding'], ['Winter Clothes', 1, 'g', 'Help to withstand cold or bad weather'], ['Grappling Hook', 1, 'g', 'Help to climb and swing'],
    ['Camping Cookware', 1, 'g', 'Help to cook in a Camp'], ['First-aid Kit', 2, 'g', 'Help to treat wounds'], ['Lockpicking Set', 2, 'g', 'Help to pick locks and disarm traps'], ['Climbing Gear', 2, 'g', 'Help when climbing rock or ice'],
    ['Musical Instrument', 2, 'g', 'Allows you to play and perform'], ['Elegant Clothes', 3, 'g', 'Help for stylish occasions; Hindrance to movement'], ['Radio', 3, 'g', 'Talk at a distance. Bulky'], ['Old Ride', 3, 'r', 'An old plane, ship or jeep']
  ];
  const KIND = { f: 'Firearm', m: 'Melee weapon', s: 'Single-shot weapon', g: 'Gear', r: 'Ride' };
  const isWeapon = (it) => it.k === 'f' || it.k === 'm' || it.k === 's';
  const isBulky = (it) => /bulky/i.test(`${it.n} ${it.d || ''}`);
  const normItems = (a, max) => (Array.isArray(a) ? a : []).slice(0, max).filter((x) => x && typeof x === 'object' && String(x.n || '').trim()).map((x) => {
    const k = 'fmsgr'.includes(x.k) && x.k ? x.k : 'g', it = { n: String(x.n).slice(0, 44), d: String(x.d || '').slice(0, 90), k };
    if (k === 'f') { it.sp = num(x.sp, 0, 3, 0); it.ld = x.ld ? 1 : 0; }
    if (k === 's') it.q = num(x.q, 0, 20, 1);
    return it;
  });
  const normExp = (a) => (Array.isArray(a) ? a : []).slice(0, 8).filter((e) => e && String(e.x || '').trim()).map((e) => ({ t: e.t && 'asbr'.includes(e.t) ? e.t : 'a', x: String(e.x).slice(0, 80), u: e.u ? 1 : 0 }));
  const normSheet = (x) => {
    x = x && typeof x === 'object' ? x : {};
    const c = x.camp && typeof x.camp === 'object' ? x.camp : {}, ad = Array.isArray(x.adv) ? x.adv : [], r = x.rd && typeof x.rd === 'object' ? x.rd : {};
    return {
      cash: num(x.cash, 0, 5, 1), on: normItems(x.on, 12), bag: normItems(x.bag, 12), pack: normItems(x.pack, 14),
      exp: normExp(x.exp), camp: { a: num(c.a, 0, 3, 0), x: c.x ? 1 : 0, rm: num(c.rm, 0, 2, 0), fl: (Array.isArray(c.fl) ? c.fl : []).map((n) => String(n).slice(0, 14)).filter(Boolean).slice(0, 6) },
      adv: [0, 1, 2].map((i) => num(ad[i], 0, 7, 0)),
      rd: { n: String(r.n || '').slice(0, 30), t: 'bcnfa'.split('').filter((k) => String(r.t || '').includes(k)).join(''), sp: num(r.sp, 0, 3, 1), am: String(r.t || '').includes('a') ? 1 : 0, fl: num(r.fl, 0, 6, 0), ex: r.ex ? 1 : 0 },
      sv: Number(x.sv) || 0
    };
  };
  const sheetLocal = (slug) => { try { const o = JSON.parse(localStorage.getItem('tbSheet_' + slug) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };
  const keepSheet = (slug, sh) => { try { localStorage.setItem('tbSheet_' + slug, JSON.stringify(sh)); } catch (e) {} };
  const sheetOf = (slug) => { if (sheets[slug]) return sheets[slug]; const src = sheetLocal(slug) || gearSeed[slug], sh = normSheet(src || {}); if (src) sheets[slug] = sh; return sh; };
  const sheetSlug = () => { const t = partyOf(state || {}).find((x) => x.slug === tabSel); return t ? t.slug : (me && me !== DIRME ? me : ''); };
  const canSheet = (slug) => !!(state && state.playerEdit && me && me === slug);
  function editSheet(slug, fn) {
    if (!canSheet(slug)) return false;
    const sh = sheetOf(slug), before = JSON.stringify(sh);
    sheets[slug] = sh; sheetMsg = '';
    fn(sh);
    const after = JSON.stringify(sh);
    if (after.length > SHEET_MAX && after.length > before.length) { sheets[slug] = normSheet(JSON.parse(before)); sheetMsg = 'Your sheet is full. Drop something before you add more.'; render(); return false; }
    keepSheet(slug, sh); sheetPend[slug] = 1; sheetLast = Date.now();
    render(); clearTimeout(sheetT); sheetT = setTimeout(flushSheets, 600);
    return true;
  }
  async function flushSheets() {
    sheetT = 0;
    const jobs = sheetPend; sheetPend = {};
    if (!serverSheet) return;      // an older server script: the sheet stays on this device
    for (const slug of Object.keys(jobs)) {
      try {
        const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', sheetw: { slug, sheet: normSheet(sheetOf(slug)) } }) });
        const j = await r.json();
        if (!j || !j.ok) throw new Error((j && j.error) || 'refused');
        sheetMsg = ''; if (sheets[slug]) sheets[slug].sv = j.sv;
      } catch (e) { sheetMsg = 'That did not reach the board (' + ((e && e.message) || 'offline') + '). It is kept on this device. Change something to try again.'; sheetPend[slug] = 1; }
      render();
    }
  }
  const addItem = (sh, sec, it) => { const a = sh[sec]; if (a.length < (sec === 'pack' ? 14 : 12)) a.push(it); };
  const newItem = (n, d, k) => { const it = { n: String(n).slice(0, 44), d: String(d || '').slice(0, 90), k }; if (k === 'f') { it.sp = 0; it.ld = 1; } if (k === 's') it.q = 1; return it; };

  /* the roll in hand, and the last plain coin toss */
  const rr = { open: false, slug: '', att: '', sk: '', raw: 4, label: '', other: 0, luck: 0, free: false, diff: '', fx: {}, snap: null, freeNow: false, danger: false, gamble: false, gritDone: false, gritMsg: '', phase: 'idle', dice: [], dead: new Set(), canAllIn: false, msg: '', busy: false, spent: 0, coin: null, rescue: null, cover: '', gun: -1, auto: false, magDone: false, magMsg: '', cfire: '', sp: { q: 0, f: 0, c: 0 }, opp: false, ovs: 'dir', odn: 5, ofs: '', ofa: 'brawn', ofk: 'stunt' };
  let op = null;      // the other side of an Opposed Roll while one is going on
  let cn = { busy: false, side: '' }, flipping = false;
  let cb = { name: '', att: 'brawn', sk: 'stunt', m: 0, free: false, raw: false, n: 4 };      // the custom roll being built
  const rrReset = () => { rr.gritDone = false; rr.gritMsg = ''; rr.phase = 'idle'; rr.dice = []; rr.dead = new Set(); rr.canAllIn = false; rr.msg = ''; rr.spent = 0; rr.coin = null; rr.magDone = false; rr.magMsg = ''; rr.cfire = ''; rr.sp = { q: 0, f: 0, c: 0 }; op = null; };
  const customKey = (slug) => 'tbRolls_' + slug;
  const getCustom = (slug) => { try { const a = JSON.parse(localStorage.getItem(customKey(slug)) || '[]'); return Array.isArray(a) ? a.filter((x) => x && typeof x.name === 'string').slice(0, 12) : []; } catch (e) { return []; } };
  const putCustom = (slug, list) => { try { localStorage.setItem(customKey(slug), JSON.stringify(list.slice(0, 12))); } catch (e) {} };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const flip = () => { const a = new Uint8Array(1); crypto.getRandomValues(a); return a[0] & 1 ? 'heads' : 'tails'; };

  /* Conditions that cost a die: the one tied to the Attribute (Hurt on Brawn, and so on) and Broken on everything */
  function condPenalty(m, att) {
    const held = Array.isArray(m.cond) ? m.cond : [], why = [], items = []; let n = 0;
    if (held.includes('Broken')) { n++; why.push('Broken: \u22121 die on every roll'); items.push(['Broken Condition (\u22121 on every roll)', -1]); }
    Object.keys(COND_HIT).forEach((c) => { if (att && COND_HIT[c] === att && held.includes(c)) { n++; why.push(c + ': \u22121 die on ' + ATTR_NAME[att] + ' rolls'); items.push([c + ' Condition (\u22121 on ' + ATTR_NAME[att] + ' rolls)', -1]); } });
    const notes = [];
    if (held.includes('Stunned')) notes.push('Stunned: you cannot spend Luck for +1 or for Feats.');
    if (held.includes('Weak')) notes.push('Weak: no Free Re-rolls.');
    return { n, why, items, notes, noLuck: held.includes('Stunned'), weak: held.includes('Weak'), frozen: held.includes('Frozen') };
  }
  /* Feats that change the dice on a roll, matched to the Skill rolled. [feat name, kind, dice, {skill: 1 (ticked for you) or 0 (offered, unticked)}, what it does]
     kind 'free' is a Free Re-roll and 'dice' adds or takes away dice. The player can untick any that does not fit the moment. */
  const FEATFX = [
    [/^Specialist: Document/, 'free', 0, { know: 1, detect: 1 }, 'Specialist: Document Examination: Free Re-roll when examining documents'],
    [/^Subterfuge/, 'free', 0, { speech: 1, dexterity: 0 }, 'Subterfuge: Free Re-roll when lying, deceiving or cheating'],
    [/^Quick Fingers/, 'free', 0, { dexterity: 1 }, 'Quick Fingers: Free Re-roll for sleight of hand'],
    [/^Lockpick/, 'free', 0, { dexterity: 1 }, 'Lockpicking: Free Re-roll when picking a lock'],
    [/^Pickpocket/, 'free', 0, { dexterity: 1 }, 'Pickpocket: Free Re-roll when stealing from somebody'],
    [/^Archeology/, 'free', 0, { know: 1 }, 'Archeology: Free Re-roll for archaeology, dead languages or ancient lore'],
    [/^Favored Weapon/, 'free', 0, { fight: 0 }, 'Favored Weapon: Free Re-roll when using or handling it'],
    [/^Silver Tongue/, 'free', 0, { speech: 1 }, 'Silver Tongue: Free Re-roll to lie, persuade, compromise or bargain'],
    [/^Thrill Seeker/, 'free', 0, { stunt: 1, awareness: 0 }, 'Thrill Seeker: Free Re-roll to dodge shots or traps, get clear or find cover'],
    [/^Fix-it/, 'free', 0, { fix: 1 }, 'Fix-it: Free Re-roll to repair rides or disarm traps'],
    [/^Guide/, 'free', 0, { survival: 1, detect: 0 }, 'Guide: Free Re-roll to navigate, track, find food or search for friends'],
    [/^Heartbreaker/, 'free', 0, { flirt: 1, style: 0 }, 'Heartbreaker: Free Re-roll to seduce or make a good impression'],
    [/^Hardened/, 'free', 0, { cool: 1, force: 0, leadership: 0 }, 'Hardened: Free Re-roll to intimidate or resist fear'],
    [/^Specialist: Manuscript/, 'free', 0, { know: 0, fix: 0 }, 'Specialist: Manuscript Conservation: Free Re-roll'],
    [/^Pilot/, 'free', 0, { drive: 1, fix: 0, know: 0 }, 'Pilot: Free Re-roll to fly, repair or evaluate aircraft'],
    [/^Physician/, 'free', 0, { heal: 1 }, 'Physician: Free Re-roll to diagnose, operate or remove physical Conditions'],
    [/^Specialist: Demolition/, 'free', 0, { fix: 0, force: 0 }, 'Specialist: Demolition: Free Re-roll on explosives, fuses and blasting'],
    [/^Quick and Nimble/, 'dice', 1, { stealth: 1, stunt: 0 }, 'Quick and Nimble: Help (+1 die) to hide, sneak or balance'],
    [/^Quick and Nimble/, 'dice', -1, { force: 1 }, 'Quick and Nimble: Hindrance (\u22121 die) to lift or break objects'],
    [/^Big and Strong/, 'dice', 1, { force: 1 }, 'Big and Strong: Help (+1 die) to lift or break things'],
    [/^Big and Strong/, 'dice', -1, { stealth: 0, stunt: 0 }, 'Big and Strong: Hindrance (\u22121 die) to hide in small spaces or balance']
  ];
  const FROZEN_SK = { dexterity: 1, shoot: 1, fix: 1, heal: 1 };
  /* what the Feats, a friend and the Conditions add to this roll; each has a tick the player can undo */
  function fxList(m) {
    const out = [], feats = (stats[m.slug] && stats[m.slug].f) || [];
    if (rr.sk) FEATFX.forEach((e, i) => {
      if (e[3][rr.sk] === undefined || !feats.some((f) => e[0].test(f.n))) return;
      const id = 'f' + i;
      out.push({ id, kind: e[1], n: e[2], label: e[4], on: rr.fx[id] != null ? !!rr.fx[id] : !!e[3][rr.sk] });
    });
    const ch = [state && state.chase, state && state.chase2].find((x) => x && x.kind === 'speed' && !x.outcome && !x.noride && x.driver && x.driver === m.name);
    if (ch && num(ch.speed, 0, 6, 0) >= 6 && !ch.ft) out.push({ id: 'topspeed', kind: 'dice', n: -1, label: 'Top Speed (chase): \u22121 die for the driver', on: rr.fx.topspeed != null ? !!rr.fx.topspeed : true });
    const held = Array.isArray(m.cond) ? m.cond : [];
    if (held.includes('Frozen')) out.push({ id: 'frozen', kind: 'dice', n: -1, label: 'Frozen Condition: \u22121 die on rolls that need precision and steady hands', on: rr.fx.frozen != null ? !!rr.fx.frozen : !!FROZEN_SK[rr.sk] });
    const st = stats[m.slug] || { a: {}, s: {} }, plain = rr.att ? (st.a[rr.att] || 0) + (rr.sk ? st.s[rr.sk] || 0 : 0) : rr.raw;
    if (plain <= 4 && partyOf(state).some((x) => x.slug !== m.slug && ((stats[x.slug] && stats[x.slug].f) || []).some((f) => /^Reassure/.test(f.n)))) out.push({ id: 'reassure', kind: 'dice', n: 1, label: 'A friend uses their Reassure Feat on you: +1 die (pools of 4 or fewer)', on: !!rr.fx.reassure });
    return out;
  }
  /* Cover (Adventure book p. 77, Core book p. 123) and Full Auto (Core book p. 124) */
  const COVERS = [['', 'No cover'], ['pa', 'Partial Cover, Action (\u22121 die)'], ['pr', 'Partial Cover, Reaction (+1 die)'], ['ta', 'Total Cover, Action (\u22123 dice)'], ['tr', 'Total Cover, Reaction (auto success)']];
  const coverDice = (c) => (c === 'pa' ? -1 : c === 'pr' ? 1 : c === 'ta' ? -3 : 0);
  const firearmsOf = (slug) => (sheetOf(slug).on || []).map((it, i) => [i, it]).filter(([, it]) => it.k === 'f');
  function rollInfo(m) {
    const st = stats[m.slug] || { a: {}, s: {} };
    const A = rr.att ? (st.a[rr.att] || 0) : 0, S = rr.sk ? (st.s[rr.sk] || 0) : 0;
    const base = rr.att ? A + S : rr.raw, pen = condPenalty(m, rr.att), fx = fxList(m);
    const lines = [];
    if (rr.att) { lines.push([`${ATTR_NAME[rr.att]} (your Attribute)`, A]); if (rr.sk) lines.push([`${cap1(rr.sk)} (your Skill)`, S]); } else lines.push([rr.label || 'The dice in this pool', rr.raw]);
    let fxDice = 0;
    fx.forEach((f) => { if (f.kind === 'dice' && f.on) { fxDice += f.n; lines.push([f.label, f.n]); } });
    if (rr.other) lines.push([rr.other > 0 ? 'Help you set' : 'Hindrance you set', rr.other]);
    pen.items.forEach((x) => lines.push(x));
    const cd = coverDice(rr.cover); if (cd) lines.push([COVERS.find((c) => c[0] === rr.cover)[1].replace(/ \(.*\)$/, ''), cd]);
    const gn = rr.gun >= 0 ? firearmsOf(m.slug).find(([i]) => i === rr.gun) : null, ad = gn && rr.auto && gn[1].ld ? 1 : 0;
    if (ad) lines.push(['Full Auto (the Mag is empty afterwards)', 1]);
    const pre = base + fxDice + rr.other - pen.n + cd + ad, held = num(m.luck, 0, 6, 1);
    const luckMax = pen.noLuck ? 0 : Math.max(0, Math.min(held, rr.opp ? 1 : 9, 9 - clampN(pre, 0, 9)));
    const luck = Math.min(rr.luck, luckMax);
    if (luck) lines.push([`${luck} Luck spent (+1 die each)`, luck]);
    const raw = pre + luck, n = clampN(raw, 2, 9);
    const free = (rr.free || fx.some((f) => f.kind === 'free' && f.on)) && !pen.weak;
    return { A, S, base, pen, fx, fxDice, pre, held, luckMax, luck, n, raw, lines, free, spotLeft: spotOf(m) };
  }
  function whyHtml(snap) {
    if (!snap) return '';
    const sign = (n) => (n > 0 ? '+' : '\u2212') + Math.abs(n);
    return `<details class="tb-help tb-why" data-k="dicewhy" ${openHelp.has('dicewhy') ? 'open' : ''}><summary>How many dice, and where they come from</summary><div class="tb-helpbody"><ul class="tb-whyl">${snap.lines.map((l) => `<li><span>${esc(l[0])}</span><b>${sign(l[1])}</b></li>`).join('')}</ul>
      ${snap.raw !== snap.n ? `<p class="tb-note">That adds up to ${snap.raw}, but a pool is never fewer than 2 dice or more than 9, so you roll <b>${snap.n}</b>.</p>` : `<p class="tb-note">Total: <b>${snap.n}</b> dice.</p>`}
      ${snap.free ? '<p class="tb-note">You also have a <b>Free Re-roll</b> on this roll.</p>' : (snap.weakNoFree ? '<p class="tb-note">The Weak Condition means no Free Re-rolls on this roll.</p>' : '')}</div></details>`;
  }
  const rollTitle = () => rr.label || (rr.att ? `${ATTR_NAME[rr.att]}${rr.sk ? ' + ' + cap1(rr.sk) : ''}` : 'A plain pool');

  function openRoll(o) {
    const m = meChar(); if (!m) return;
    Object.assign(rr, { open: true, slug: m.slug, att: o.att || '', sk: o.sk || '', raw: o.raw || 4, label: o.label || '', other: o.m || 0, luck: 0, free: !!o.free, fx: {}, diff: rr.diff || '', gun: -1, auto: false, opp: false });
    rrReset(); render();
    const el = panel.querySelector('#tbRoller'); if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); } catch (e) { el.scrollIntoView(); } }
  }

  async function tumble(indices) {
    render(); rr.busy = true;
    const els = indices.map((i) => panel.querySelector(`.tb-die[data-i="${i}"]`)).filter(Boolean);
    els.forEach((d) => d.classList.add('tumble'));
    const rounds = calm() ? 0 : 9;
    for (let r = 0; r < rounds; r++) { els.forEach((d) => { const v = 1 + Math.floor(Math.random() * 6); d.dataset.v = v; [...d.children].forEach((p, k) => p.classList.toggle('on', FACE[v].includes(k + 1))); }); await sleep(75); }
    indices.forEach((i) => { rr.dice[i] = rollD6(); });
    rr.busy = false;
  }
  async function rrRoll() {
    const m = meChar(); if (!m || rr.busy) return;
    const info = rollInfo(m);
    let spent = 0;
    if (info.luck > 0 && state.playerEdit && me === m.slug) { spent = info.luck; editMine({ luck: info.held - spent }); }
    rrReset(); rr.spent = spent; rr.luck = 0;
    rr.dice = Array.from({ length: info.n }, () => 1); rr.phase = 'rolled';
    rr.freeNow = info.free; rr.snap = { lines: info.lines, n: info.n, raw: info.raw, free: info.free, weakNoFree: info.pen.weak && (rr.free || info.fx.some((f) => f.kind === 'free' && f.on)) };
    await tumble(rr.dice.map((_, i) => i));
    if (rr.opp) await opStart(m, info);
    render();
  }
  async function rrReroll(allIn) {
    if (rr.busy) return;
    const before = setsOf(rr.dice, rr.dead), keep = new Set(before.flatMap((s) => s.idx));
    const idx = rr.dice.map((_, i) => i).filter((i) => !keep.has(i)); if (!idx.length) return;
    await tumble(idx);
    const after = setsOf(rr.dice, rr.dead), better = sigOf(after) !== sigOf(before);
    if (allIn) {
      if (better) { rr.phase = 'done'; rr.msg = 'All in, and it paid off: a better result.'; }
      else { before.forEach((s) => s.idx.forEach((k) => rr.dead.add(k))); rr.phase = 'done'; rr.msg = 'All in\u2026 and no better. You lose every success.'; }
    } else if (better) { rr.phase = 'rerolled'; rr.canAllIn = true; rr.msg = 'A better result.'; }
    else if (rr.freeNow) { rr.phase = 'rerolled'; rr.canAllIn = false; rr.msg = 'No improvement, but a Free Re-roll costs you nothing.'; }
    else if (after.length >= 2) { rr.phase = 'choose'; rr.msg = ''; }
    else { after.forEach((s) => s.idx.forEach((k) => rr.dead.add(k))); rr.phase = 'done'; rr.msg = after.length ? 'No improvement, so you lose your only success.' : 'No success, nothing to lose.'; }
    settle();
    render();
  }

  /* a coin: heads is a success, tails a failure. For a Spotlight the book works the other way round: tails brings it back. */
  async function doFlip(kind) {
    if (flipping || cn.busy) return;
    if ((kind === 'spot' || kind === 'rescue') && lastTruth()) return;
    const side = flip(), ms = calm() ? 200 : 1500;
    const loose = kind === 'plain' || kind === 'poison';      // a coin on its own, not part of a roll
    if (loose) { cn = { busy: true, side: '', kind }; } else { rr.coin = { kind, spinning: true, side: '' }; }
    render(); flipping = true;
    const el = panel.querySelector('#tbCoin');
    if (el && !calm()) {      // spin like the roulette, slow down, and come to rest on the side that was flipped
      el.style.transition = `transform ${ms}ms cubic-bezier(.12,.62,.16,1)`; el.getBoundingClientRect();
      el.style.transform = `rotateY(${1800 + (side === 'tails' ? 180 : 0)}deg)`;
    }
    await sleep(ms + 150);
    flipping = false;
    if (loose) {
      cn = { busy: false, side, kind, msg: '', at: Date.now() };
      if (kind === 'poison') cn.msg = poisonHit(side);
    } else {
      rr.coin = { kind, spinning: false, side };
      const m = meChar();
      if (kind === 'spot' && m && side === 'tails') editMine({ spot: Math.min(3, spotOf(m) + 1) });
      if (kind === 'rescue' && rr.rescue) { const f = partyOf(state).find((x) => x.slug === rr.rescue.slug); if (f && side === 'tails') editChar(f.slug, { spot: Math.min(3, spotOf(f) + 1) }); }
    }
    render();
  }
  /* Poisoned (Adventure book p. 100): at the start of each Turn flip a coin; heads loses 1 Grit. With no Grit left you become Broken instead of rolling the Death Roulette. */
  function poisonHit(side) {
    const m = meChar(); if (!m) return '';
    if (side !== 'tails' && side !== 'heads') return '';
    if (side === 'tails') return 'Tails: the poison does nothing this Turn.';
    if (!state.playerEdit || me !== m.slug) return 'Heads: you lose 1 Grit. Ask the Director to mark it.';
    if (num(m.grit, 0, 12, 0) >= 12) {
      const held = Array.isArray(m.cond) ? m.cond : [];
      if (held.includes('Broken')) return 'Heads: you have no Grit left, and you are already Broken.';
      editMine({ cond: held.concat('Broken') });
      return 'Heads: you have no Grit left, so you become Broken instead of rolling the Death Roulette.';
    }
    const g = markGrit(m, 1); editMine(g.patch); return 'Heads: ' + g.msg;
  }
  function useSpot() {
    const m = meChar(); if (!m || !state.playerEdit || me !== m.slug || rr.busy) return;
    const s = spotOf(m); if (s < 1) return;
    editMine({ spot: s - 1 }); rrReset(); rr.phase = 'spot'; render();
  }
  function rescueFriend(slug) {
    const m = meChar(), f = partyOf(state).find((x) => x.slug === slug);
    if (!m || !f || !state.playerEdit || me !== m.slug || !(f.dr && f.dr.f && !f.dr.s) || spotOf(m) < 1) return;
    editMine({ spot: spotOf(m) - 1 });
    editChar(f.slug, { bul: Math.min(6, num(f.bul, 1, 6, 1) + 1), dr: { r: f.dr.r, f: 1, s: 1, q: f.dr.q } });
    rr.rescue = { slug: f.slug, name: f.name || f.slug }; rr.coin = null; render();
  }

  const dieHtml = (v, i, cls) => `<span class="tb-die ${cls || ''}" data-v="${v}" data-i="${i}" role="img" aria-label="die showing ${v}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<i class="${FACE[v].includes(k) ? 'on' : ''}"></i>`).join('')}</span>`;
  const coinHtml = (c) => {
    if (!c || (!c.spinning && !c.side)) return '';
    const side = c.spinning ? 'heads' : c.side;
    const ooze = !c.spinning && c.ooze != null && c.ooze < 3.6;      // the poison coat, only for the first few seconds
    return `<div class="tb-coinwrap ${c.spinning && !calm() ? 'toss' : ''} ${ooze ? 'poisoned' : ''}" ${ooze ? `style="--d:-${c.ooze.toFixed(2)}s"` : ''}><div class="tb-coin3d ${side}" ${c.spinning ? 'id="tbCoin"' : ''} role="img" aria-label="${c.spinning ? 'The coin is in the air' : side}"><span class="cf h"><i>Heads</i></span><span class="cf t"><i>Tails</i></span></div></div>`;
  };

  function verdictHtml(ss) {
    if (!rr.diff || rr.phase === 'idle') return '';
    const ev = evaluate(ss, rr.diff), name = DIFFS.find((d) => d[0] === rr.diff)[1];
    if (ev.ok) {
      let extra = '';
      const best = ss.length ? lvl(ss[0].size) : 0;
      if (rr.diff.length === 1 && best > ev.L) extra += ' You beat the difficulty: the Director can grant a better outcome, or an important advantage.';
      if (ev.units > ev.need) extra += ' Spare successes can buy extra actions (Basic = Quick, Critical = Full, Extreme = Cool) or be passed to a friend failing the same task.';
      if (ev.combined) extra += ' (Three lower successes were combined into one.)';
      return `<p class="tb-verdict"><b class="pass">PASSED</b> a ${esc(name)} roll.${esc(extra)}</p>`;
    }
    return `<p class="tb-verdict"><b class="fail">FAILED</b> a ${esc(name)} roll.${ss.length ? ' You scored a lower success, so you can try to mitigate the consequences.' : ''}</p>`;
  }
  /* A failed Dangerous Roll costs Grit by its difficulty (Basic 1, Critical 3, Extreme 9, Impossible all). Smaller successes do Damage Control:
     each Basic saves 1 Grit, each Critical 3. Never on an Impossible Roll. (Adventure book pp. 86-88) */
  function gritCalc(ss) {
    const m = meChar(); if (!m) return null;
    const grit = num(m.grit, 0, 12, 0), open = 12 - grit; let h = '', total = 0, parts = 0;
    if (rr.danger) {
      if (!rr.diff) h += '<p class="tb-note">Pick a difficulty above to work out the Dangerous Roll Grit.</p>';
      else {
        const ev = evaluate(ss, rr.diff);
        if (ev.ok) h += '<p class="tb-verdict"><b class="pass">Dangerous Roll passed:</b> no Grit lost.</p>';
        else {
          const L = ev.L, name = DIFFS.find((d) => d[0] === rr.diff)[1];
          const base = L >= 4 ? open : [0, 1, 3, 9][L];
          let dc = 0;
          if (L < 4) ss.forEach((x) => { const l = lvl(x.size); if (l < L || rr.diff.length > 1) dc += [0, 1, 3, 9, 9, 9][Math.min(l, 5)]; });
          const loss = Math.max(0, base - dc); total += loss; parts++;
          h += `<p class="tb-verdict"><b class="fail">Dangerous Roll failed:</b> you lose <b>${loss}</b> Grit${L >= 4 ? ' (an Impossible failure takes all of it, and no Damage Control)' : ` (${base} for a ${esc(name)}${dc ? `, less ${dc} from Damage Control` : ''})`}.${rr.diff.length > 1 ? ' A Double roll is the Director\u2019s call, so check the amount.' : ''}</p>`;
        }
      }
    }
    if (rr.gamble) {      // Core book pp. 86-87: after every re-roll, each Snake Eye (1) left on the table costs 1 Grit, in a success or not
      const ones = rr.dice.filter((v) => v === 1).length; total += ones; parts++;
      h += `<p class="tb-verdict"><b class="${ones ? 'fail' : 'pass'}">Gamble:</b> ${ones ? `you have <b>${ones}</b> Snake Eye${ones > 1 ? 's' : ''} (1s) on the table, so you lose <b>${ones}</b> Grit.` : 'no Snake Eyes (1s) on the table, so no extra Grit lost.'}${rr.phase !== 'done' ? ' <span class="tb-quiet">(Counted after you finish re-rolling.)</span>' : ''}</p>`;
    }
    if (parts > 1 && total) h += `<p class="tb-verdict">Total: <b>${total}</b> Grit.</p>`;
    return { m, grit, open, total, h };
  }
  function gritHtml(ss) {
    if ((!rr.danger && !rr.gamble) || rr.phase === 'idle' || rr.phase === 'spot') return '';
    const c = gritCalc(ss); if (!c) return '';
    if (rr.gritDone) return c.h + `<p class="tb-note"><b>${esc(rr.gritMsg)}</b></p>`;
    return c.h + (rr.phase !== 'done' && c.total ? '<p class="tb-note">The Grit is marked for you when you keep this result.</p>' : '');
  }
  /* once the roll is final, any Grit lost (Dangerous Roll, Gamble) is marked on the character automatically */
  function settleMag() {      // a failed shot, or Full Auto, empties the Mag in the weapon (Core book p. 124)
    if (rr.phase !== 'done' || rr.magDone || rr.gun < 0) return;
    const m = meChar(); if (!m) return;
    const g = firearmsOf(m.slug).find(([i]) => i === rr.gun); if (!g || !g[1].ld) return;
    const ss = setsOf(rr.dice, rr.dead), passed = rr.diff ? evaluate(ss, rr.diff).ok : ss.length > 0;
    const why = rr.auto ? 'Full Auto' : !passed ? 'the shot failed' : '';
    rr.magDone = true; if (!why) return;
    if (!canSheet(m.slug)) { rr.magMsg = `${g[1].n}: ${why}, so the Mag is empty. Mark it on your gear card.`; return; }
    const ok = editSheet(me, (sh) => { const it = sh.on[g[0]]; if (it && it.k === 'f') it.ld = 0; });
    rr.magMsg = ok ? `${g[1].n}: ${why}, so the Mag is empty. Reload is a Quick Action (a spare Mag, from your gear card).` : `${g[1].n}: ${why}. Mark the Mag emptied on your gear card.`;
  }
  function settle() {
    settleMag();
    if (rr.phase !== 'done' || rr.gritDone || (!rr.danger && !rr.gamble)) return;
    const c = gritCalc(setsOf(rr.dice, rr.dead)); if (!c || c.total <= 0) return;
    rr.gritDone = true;
    if (c.open <= 0) { rr.gritMsg = 'You have no Grit left. Losing Grit now sends you to the Death Roulette: roll it below, under your stats.'; return; }
    if (!state.playerEdit || me !== c.m.slug) { rr.gritMsg = `Ask the Director to mark ${Math.min(c.total, c.open)} Grit for you.`; return; }
    const g = markGrit(c.m, c.total); rr.gritMsg = g.msg; editMine(g.patch);
  }
  function markGrit(m, n) {      // fills the boxes, and adds the Bad Box and Hot Box effects
    const grit = num(m.grit, 0, 12, 0), ng = Math.min(12, grit + n), patch = { grit: ng };
    let msg = `${ng - grit} Grit marked for you (now ${ng} of 12).`;
    if (grit < 8 && ng >= 8) msg += ' You filled the Bad Box: the Director chooses a Condition for you.';
    if (grit < 12 && ng === 12) { patch.luck = Math.min(6, num(m.luck, 0, 6, 1) + 2); msg += ' You filled the Hot Box: +2 Luck.'; }
    if (n > 12 - grit) msg += ' That was more than you had left, so all your Grit is gone.';
    return { patch, msg };
  }
  function resultHtml() {
    const ss = setsOf(rr.dice, rr.dead);
    let h = '';
    if (!ss.length) h += '<p class="tb-tier none">No success</p><p class="tb-note">No two dice match. \u201cA straight is just a beautiful failure.\u201d</p>';
    else {
      const top = ss[0], t = TIERS[lvl(top.size)];
      h += `<p class="tb-tier ${t[1]}">${esc(t[0])}</p><p class="tb-note">${cap1(NUMW[top.size])} ${top.face}s${top.size >= 6 ? '. You become the Director for a turn: describe how your sensational action takes care of the situation.' : '.'}</p>`;
      ss.slice(1).forEach((s) => { h += `<p class="tb-note">Also a ${TIERS[lvl(s.size)][0]}: ${NUMW[s.size]} ${s.face}s.</p>`; });
      const c = [0, 0, 0, 0, 0, 0]; ss.forEach((s) => { c[lvl(s.size)]++; });
      for (let l = 1; l <= 3; l++) if (c[l] >= 3) h += `<p class="tb-note">Three ${TIERS[l][0].replace(/Success$/, 'Successes')} are worth one ${TIERS[l + 1][0]}.</p>`;
    }
    if (rr.msg) h += `<p class="tb-note">${esc(rr.msg)}</p>`;
    return h + verdictHtml(ss) + spareHtml(ss) + (rr.magMsg ? `<p class="tb-note"><b>${esc(rr.magMsg)}</b></p>` : '') + gritHtml(ss);
  }
  /* Extra successes buy extra actions (Adventure book pp. 76-77, Core book p. 72) */
  function spareHtml(ss) {
    if (!rr.diff || rr.phase === 'idle' || rr.phase === 'spot' || rr.phase === 'opp') return '';
    const sp = OG.spare(ss, rr.diff); if (!sp || !(sp.q + sp.f + sp.c)) return '';
    const left = { q: sp.q - rr.sp.q, f: sp.f - rr.sp.f, c: sp.c - rr.sp.c };
    const m = meChar(), g = m && rr.gun >= 0 ? firearmsOf(m.slug).find(([i]) => i === rr.gun) : null;
    const row = (k, name, what) => (sp[k] ? `<div class="tb-rrrow"><span><b>${sp[k]}</b> ${name}: ${what}</span><button type="button" class="tb-mini" data-a="rr-spend" data-k="${k}" ${left[k] > 0 ? '' : 'disabled'}>${left[k] > 0 ? 'Spend one' : 'all spent'}</button></div>` : '');
    return `<div class="tb-spare"><div class="tb-lab"><span>Spare successes</span><span>${left.q + left.f + left.c} left</span></div>
      ${row('q', 'Quick Action' + (sp.q > 1 ? 's' : ''), 'grab or throw something, reload, reach Partial Cover')}${row('f', 'Full Action' + (sp.f > 1 ? 's' : ''), 'break a door, get behind Total Cover, find a clue')}${row('c', 'Cool Action' + (sp.c > 1 ? 's' : ''), 'something unbelievably difficult')}
      ${g && !g[1].ld && g[1].sp > 0 && left.q > 0 ? '<div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="rr-spreload">Spend a Quick Action to reload</button></div>' : ''}
      <div class="tb-note">You can also give a spare success to a friend who failed the same kind of roll. Three smaller successes are worth one bigger one.${RR(['extra', 'cover'])}</div></div>`;
  }

  /* ===== the Opposed Roll (Adventure book pp. 122-125): both sides roll, the worse result re-rolls first, then the other, then All In ===== */
  const otherOf = (w) => (w === 'me' ? 'them' : 'me');
  const opDice = (w) => (w === 'me' ? rr.dice : op.dice), opDead = (w) => (w === 'me' ? rr.dead : op.dead);
  const opScore = (w) => OG.score(opDice(w), opDead(w));
  function opWorse() { const c = OG.compare(opScore('me'), opScore('them')); return c < 0 ? 'me' : c > 0 ? 'them' : ''; }
  function opLoose(w) {
    const d = opDice(w), dd = opDead(w), keep = new Set(setsOf(d, dd).flatMap((s) => s.idx));
    return d.map((_, i) => i).filter((i) => !keep.has(i) && !dd.has(i));
  }
  function opPool(info) {
    if (rr.ovs === 'fort') return { n: info.n, name: 'Fortune', free: info.free };
    if (rr.ovs === 'fr') {
      const f = partyOf(state).find((x) => x.slug === rr.ofs), st = stats[rr.ofs] || { a: {}, s: {} };
      const n = clampN((st.a[rr.ofa] || 0) + (st.s[rr.ofk] || 0) - (f ? condPenalty(f, rr.ofa).n : 0), 2, 9);
      return { n, name: (f && (f.name || f.slug)) || 'Your friend', free: false };
    }
    return { n: clampN(rr.odn, 5, 7), name: 'The Director', free: false };
  }
  async function opStart(m, info) {
    const pool = opPool(info);
    op = { name: pool.name, free: pool.free, dice: Array.from({ length: pool.n }, () => rollD6()), dead: new Set(), better: { me: false, them: false }, step: null, log: [], result: '', coin: '' };
    rr.phase = 'opp';
    op.step = { kind: 'reroll', who: opWorse() || 'me', second: false };
    await opRun();
  }
  /* one side re-rolls (or goes All In) every die that is not part of a success */
  async function opDo(w, kind) {
    const dice = opDice(w), dead = opDead(w), before = setsOf(dice, dead), idx = opLoose(w); if (!idx.length) return false;
    const who = w === 'me' ? 'You' : op.name;
    if (w === 'me') await tumble(idx); else idx.forEach((i) => { dice[i] = rollD6(); });
    const after = setsOf(dice, dead), better = sigOf(after) !== sigOf(before), free = w === 'me' ? rr.freeNow : op.free;
    if (kind === 'allin') {
      if (better) op.log.push(`${who} went All In and it paid off.`);
      else { before.forEach((s) => s.idx.forEach((k) => dead.add(k))); op.log.push(`${who} went All In and lost every success.`); }
    } else if (better) { op.better[w] = true; op.log.push(`${who} re-rolled and improved.`); }
    else if (free) op.log.push(`${who} used a Free Re-roll: no better, but nothing lost.`);
    else { const worst = after[after.length - 1]; if (worst) worst.idx.forEach((k) => dead.add(k)); op.log.push(`${who} re-rolled with no improvement and lost a success.`); }
    return true;
  }
  const opCan = (w, kind) => {
    if (!opLoose(w).length) return false;
    if (kind === 'allin') return !!op.better[w];
    return setsOf(opDice(w), opDead(w)).length > 0 || (w === 'me' ? rr.freeNow : op.free);
  };
  function opAfter(acted) {      // who is next: the worse side first; if it overtakes, the other side answers; then All In the same way
    const s = op.step, w = opWorse(), over = acted && !s.second && w !== '' && w !== s.who;
    if (s.kind === 'reroll') op.step = over ? { kind: 'reroll', who: otherOf(s.who), second: true } : { kind: 'allin', who: w || 'me', second: false };
    else op.step = over ? { kind: 'allin', who: otherOf(s.who), second: true } : { kind: 'end' };
  }
  async function opRun() {      // the other side acts by itself; stop when it is your turn or it is over
    for (let g = 0; g < 10 && op && op.step; g++) {
      const s = op.step;
      if (s.kind === 'end') { opFinish(); break; }
      if (!opCan(s.who, s.kind)) { opAfter(false); continue; }
      if (s.who === 'me') break;
      if (s.kind === 'allin' && opWorse() !== 'them') { opAfter(false); continue; }      // the Director only gambles when it is losing
      await sleep(calm() ? 0 : 700); const acted = await opDo('them', s.kind); render(); opAfter(acted);
    }
    render();
  }
  function opFinish() {
    const c = OG.compare(opScore('me'), opScore('them'));
    if (c === 0) { op.coin = flip(); op.result = op.coin === 'heads' ? 'win' : 'lose'; } else op.result = c > 0 ? 'win' : 'lose';
  }
  async function opMine(kind) {      // the player's own button: re-roll, All In, or pass
    if (!op || !op.step || op.step.who !== 'me' || rr.busy) return;
    const s = op.step;
    if (kind === 'pass') opAfter(false);
    else { const acted = await opDo('me', s.kind); opAfter(acted); }
    await opRun();
  }
  function opBody() {
    const mine = OG.score(rr.dice, rr.dead), theirs = OG.score(op.dice, op.dead);
    const sumOf = (c) => { const bits = []; for (let l = 5; l >= 1; l--) if (c[l]) bits.push(`${c[l]} ${OG.NAMES[l]}`); return bits.join(' + ') || 'no success'; };
    const ss = setsOf(rr.dice, rr.dead), os = setsOf(op.dice, op.dead);
    const trayOf = (dice, dead, sets, mineSide) => '<div class="tb-tray">' + dice.map((v, i) => {
      let cls = ''; const g = sets.findIndex((s) => s.idx.includes(i));
      if (dead.has(i)) cls = 'dead'; else if (g >= 0) cls = 'g' + Math.min(g, 3); else if (sets.length) cls = 'loose';
      const h = dieHtml(v, i, cls); return mineSide ? h : h.replace('data-i=', 'data-o=');
    }).join('') + '</div>';
    let h = `<div class="tb-pool">You: ${esc(sumOf(mine))}</div>${trayOf(rr.dice, rr.dead, ss, true)}<div class="tb-pool">${esc(op.name)}: ${esc(sumOf(theirs))}</div>${trayOf(op.dice, op.dead, os, false)}`;
    if (op.log.length) h += `<ul class="tb-whyl">${op.log.slice(-4).map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</ul>`;
    const s = op.step;
    if (s && s.kind === 'end') {
      const win = op.result === 'win';
      h += `<p class="tb-tier ${win ? 'extreme' : 'none'}">${win ? 'You win the contest' : esc(op.name) + ' wins the contest'}</p>`;
      if (op.coin) h += `<p class="tb-note">The two of you were evenly matched, so it came down to a coin: <b>${op.coin}</b> (heads you win, tails you lose).</p>`;
      if (!win) h += '<p class="tb-note">The loser can be given a fitting Condition by the Director.</p>';
    } else if (s) {
      const who = s.who === 'me' ? 'You are' : op.name + ' is', what = s.kind === 'allin' ? 'go All In' : 'Re-roll';
      h += `<p class="tb-note">${s.who === 'me' ? `<b>Your move.</b> ${s.second ? 'They overtook you, so you may answer.' : 'You scored worse, so you re-roll first.'}` : `${esc(who)} thinking\u2026`} You may ${what}${s.kind === 'allin' ? ': every die not in a success is rolled once more, and if it is no better you lose all your successes' : ': the dice not in a success are rolled again, and if it is no better you lose a success'}.</p>`;
    }
    return h;
  }
  function opActs() {
    const s = op && op.step; if (!s || s.kind === 'end' || s.who !== 'me') return '';
    const n = opLoose('me').length;
    return `<button type="button" class="tb-dirbtn" data-a="rr-opdo" ${rr.busy ? 'disabled' : ''}>${s.kind === 'allin' ? `Go ALL IN (${n} ${n === 1 ? 'die' : 'dice'})` : (rr.freeNow ? `Free Re-roll (${n} ${n === 1 ? 'die' : 'dice'})` : `Re-roll the ${n} loose ${n === 1 ? 'die' : 'dice'}`)}</button><button type="button" data-a="rr-oppass">Pass</button>`;
  }
  function shootHtml(m) {
    const guns = firearmsOf(m.slug), g = rr.gun >= 0 ? guns.find(([i]) => i === rr.gun) : null, opt = (v, l, sel) => `<option value="${v}" ${sel ? 'selected' : ''}>${esc(l)}</option>`;
    let h = `<div class="tb-rrrow sel"><label>Cover <select data-a="rr-cover">${COVERS.map(([v, l]) => opt(v, l, rr.cover === v)).join('')}</select></label></div>`;
    if (rr.cover === 'tr') h += '<div class="tb-note">Total Cover: against anything the cover can stop, a Reaction Roll is an automatic success. You do not need to roll.</div>';
    if (guns.length) h += `<div class="tb-rrrow sel stack"><label>Shooting with <select data-a="rr-gun">${opt(-1, 'Not shooting', rr.gun < 0)}${guns.map(([i, it]) => opt(i, `${it.n} (${it.ld ? 'loaded' : 'EMPTY'}, ${it.sp} spare)`, rr.gun === i)).join('')}</select></label></div>`;
    if (g) h += g[1].ld ? `<div class="tb-rrrow"><label><input type="checkbox" data-a="rr-auto" ${rr.auto ? 'checked' : ''}> Full Auto: +1 die, and the Mag is empty afterwards</label></div>
      <div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="rr-cfire">Covering Fire instead (no roll)</button></div><div class="tb-note">A shot that fails also empties the Mag, and the board marks it for you. Covering Fire uses your whole turn: your friends (not you) get +1 on their next Reaction Roll.</div>` : '<div class="tb-note tb-warn">That weapon is empty. Reload it first (a Quick Action) on your gear card.</div>';
    if (rr.cfire) h += `<div class="tb-note"><b>${esc(rr.cfire)}</b></div>`;
    return h;
  }
  function oppHtml(m) {
    const fr = partyOf(state).filter((x) => x.slug !== m.slug && stats[x.slug]);
    const opt = (v, l, sel) => `<option value="${v}" ${sel ? 'selected' : ''}>${esc(l)}</option>`;
    let h = `<div class="tb-rrrow"><label><input type="checkbox" data-a="rr-opp" ${rr.opp ? 'checked' : ''}> An Opposed Roll (a contest, not a test)</label></div>`;
    if (!rr.opp) return h;
    if (!rr.ofs && fr.length) rr.ofs = fr[0].slug;
    const sks = [].concat(...ATTRS.map((a) => a[2]));
    h += `<div class="tb-rrrow sel"><label>Against <select data-a="rr-ovs">${opt('dir', 'The Director', rr.ovs === 'dir')}${opt('fort', 'Fortune (a coin-flip of luck)', rr.ovs === 'fort')}${fr.length ? opt('fr', 'A friend', rr.ovs === 'fr') : ''}</select></label></div>`;
    if (rr.ovs === 'dir') h += `<div class="tb-rrrow"><span>The Director rolls 5 to 7 dice</span><span class="tb-stepper"><button type="button" class="tb-step" data-a="rr-odn" data-d="-1" aria-label="Fewer dice">\u2212</button><b>${rr.odn}</b><button type="button" class="tb-step" data-a="rr-odn" data-d="1" aria-label="More dice">+</button></span></div>`;
    if (rr.ovs === 'fr') h += `<div class="tb-rrrow sel"><label>Friend <select data-a="rr-ofs">${fr.map((x) => opt(x.slug, x.name || x.slug, rr.ofs === x.slug)).join('')}</select></label><label>Attribute <select data-a="rr-ofa">${ATTRS.map((a) => opt(a[0], a[1], rr.ofa === a[0])).join('')}</select></label><label>Skill <select data-a="rr-ofk">${sks.map((k) => opt(k, cap1(k), rr.ofk === k)).join('')}</select></label></div>`;
    h += `<div class="tb-note">${rr.ovs === 'fort' ? 'Fortune rolls the same number of dice as you and has the same Free Re-roll. ' : rr.ovs === 'fr' ? 'Your friend\u2019s own Luck and Feats are not counted here. ' : ''}The side that scored worse re-rolls first, then the other, then All In. A tie is settled by a coin.${RR(['opposed'])}</div>`;
    return h;
  }
  function rollerBlock(m, mine) {
    if (!rr.open || rr.slug !== m.slug || me !== m.slug) return '';
    const info = rollInfo(m), ss = setsOf(rr.dice, rr.dead), loose = rr.dice.length - ss.reduce((n, s) => n + s.size, 0);
    const idle = rr.phase === 'idle', pen = info.pen;
    const parts = rr.att ? `${ATTR_NAME[rr.att]} ${info.A}${rr.sk ? ` + ${cap1(rr.sk)} ${info.S}` : ''}` : `${info.base} dice`;
    const mods = [];
    if (info.fxDice) mods.push(`${info.fxDice > 0 ? '+' : '\u2212'}${Math.abs(info.fxDice)} Feats and Conditions`);
    if (rr.other) mods.push(`${rr.other > 0 ? '+' : '\u2212'}${Math.abs(rr.other)} Help / Hindrance`);
    if (pen.n) mods.push(`\u2212${pen.n} Conditions`);
    if (info.luck) mods.push(`+${info.luck} Luck`);
    const step = (a, v, lab, dis) => `<span class="tb-stepper"><button type="button" class="tb-step" data-a="${a}" data-d="-1" aria-label="${lab} down" ${dis === 'lo' ? 'disabled' : ''}>\u2212</button><b>${v}</b><button type="button" class="tb-step" data-a="${a}" data-d="1" aria-label="${lab} up" ${dis === 'hi' ? 'disabled' : ''}>+</button></span>`;
    let tray = '';
    if (rr.dice.length) {
      tray = '<div class="tb-tray" aria-live="polite">' + rr.dice.map((v, i) => {
        let cls = ''; const g = ss.findIndex((s) => s.idx.includes(i));
        if (rr.dead.has(i)) cls = 'dead'; else if (g >= 0) cls = 'g' + Math.min(g, 3); else if (ss.length) cls = 'loose';
        return dieHtml(v, i, cls);
      }).join('') + '</div>';
    }
    let body = '', acts = '';
    if (idle) {
      body = `<div class="tb-pool">${esc(parts)}${mods.length ? ' ' + esc(mods.join(', ')) : ''} = <b>${info.n}</b> dice</div>${whyHtml({ lines: info.lines, n: info.n, raw: info.raw, free: info.free, weakNoFree: pen.weak && (rr.free || info.fx.some((f) => f.kind === 'free' && f.on)) })}
        ${pen.why.length ? `<div class="tb-note tb-warn">${pen.why.map(esc).join('. ')}.</div>` : ''}${pen.notes.length ? `<div class="tb-note">${pen.notes.map(esc).join(' ')}</div>` : ''}
        <div class="tb-rrrow"><span>Help (+1) or Hindrance (\u22121)</span>${step('rr-other', (rr.other > 0 ? '+' : '') + rr.other, 'Help or Hindrance', rr.other <= -3 ? 'lo' : rr.other >= 3 ? 'hi' : '')}</div>
        <div class="tb-rrrow"><span>Spend Luck for +1 die each (you have ${info.held})</span>${mine ? step('rr-luck', info.luck, 'Luck spent', info.luck <= 0 ? 'lo' : info.luck >= info.luckMax ? 'hi' : '') : '<em class="tb-quiet">needs your own tab with edits on</em>'}</div>
        ${info.fx.length ? `<div class="tb-lab tb-fxlab"><span>Feats and Conditions that apply here</span><span>untick any that do not fit</span></div>${info.fx.map((f) => `<div class="tb-rrrow tb-fx"><label><input type="checkbox" data-a="rr-fx" data-id="${f.id}" ${f.on ? 'checked' : ''} ${f.kind === 'free' && pen.weak ? 'disabled' : ''}> ${esc(f.label)}${f.kind === 'free' ? ' (a Free Re-roll)' : ''}</label></div>`).join('')}` : ''}
        <div class="tb-rrrow"><label><input type="checkbox" data-a="rr-free" ${rr.free && !pen.weak ? 'checked' : ''} ${pen.weak ? 'disabled' : ''}> Another Free Re-roll applies</label></div>
        <div class="tb-rrrow"><label><input type="checkbox" data-a="rr-danger" ${rr.danger ? 'checked' : ''}> A Dangerous Roll (a failure costs Grit)</label></div>
        ${(() => { const ch = [state && state.chase, state && state.chase2].find((x) => x && x.kind === 'speed' && !x.outcome && !x.noride && x.driver && m && x.driver === m.name); return ch && num(ch.speed, 0, 6, 0) === 5 && !rr.gamble ? '<div class="tb-note tb-warn">The chase is at Speed 5: the driver\u2019s Action Rolls are Gambles. Tick it below.</div>' : ''; })()}
        <div class="tb-rrrow"><label><input type="checkbox" data-a="rr-gamble" ${rr.gamble ? 'checked' : ''}> A Gamble (each 1 on the table costs 1 Grit)</label></div>
        ${rr.gamble ? `<div class="tb-note">Going all out for +1? Use the Help button above for the extra die. A Gamble can be Dangerous or normal.${RR('gamble')}</div>` : ''}
        ${shootHtml(m)}${oppHtml(m)}
        <div class="tb-rrrow sel"><label>Difficulty <select data-a="rr-diff">${DIFFS.map((d) => `<option value="${d[0]}" ${rr.diff === d[0] ? 'selected' : ''}>${d[1]}</option>`).join('')}</select></label></div>`;
      acts = `<button type="button" class="tb-dirbtn" data-a="rr-roll">Roll ${info.n} dice</button>${mine && info.spotLeft > 0 && !rr.opp ? `<button type="button" class="tb-dirbtn tb-alt" data-a="rr-spot">Use a Spotlight instead</button>` : ''}`;
      body += `<div class="tb-note">In an Opposed Roll you can spend only 1 Luck and cannot use a Spotlight.</div>`;
    } else if (rr.phase === 'spot') {
      body = `<p class="tb-tier extreme">Extreme Success</p><p class="tb-note">You spent a Spotlight: an Extreme Success, automatically. No dice are rolled. Describe what you do.</p>
        ${rr.coin && !rr.coin.spinning ? (`<div class="tb-coinrow">${coinHtml(rr.coin)}<span>${rr.coin.side === 'tails' ? '<b>Tails.</b> The Spotlight comes back to you.' : '<b>Heads.</b> The Spotlight is spent.'}</span></div>`) : (rr.coin ? `<div class="tb-coinrow">${coinHtml(rr.coin)}<span>Flipping\u2026</span></div>` : (lastTruth() ? '<p class="tb-note">It is the Moment of Truth, so there is no coin flip. This Spotlight is spent.</p>' : '<p class="tb-note">Now flip a coin. Tails and you get the Spotlight back; heads and it is gone.</p>'))}`;
      acts = rr.coin ? '' : (lastTruth() ? '<div class="tb-note">Moment of Truth: no coin flip. This Spotlight is spent.</div>' : '<button type="button" class="tb-dirbtn" data-a="rr-coin" data-k="spot">Flip the coin</button>');
    } else {
      body = `<div class="tb-pool">${esc(rollTitle())}: ${rr.dice.length} dice${rr.spent ? ` (${rr.spent} Luck spent)` : ''}</div>${whyHtml(rr.snap)}${tray}${rr.phase === 'choose' ? `<p class="tb-note">That was no improvement, so you lose one of your successes. Which one do you give up?</p><div class="tb-rrrow wrap">${ss.map((s) => `<button type="button" class="tb-dirbtn tb-alt" data-a="rr-lose" data-i="${s.idx[0]}">Give up the ${esc(TIERS[lvl(s.size)][0])} (${NUMW[s.size]} ${s.face}s)</button>`).join('')}</div>` : resultHtml()}`;
      if (rr.phase === 'rolled') {
        const canRe = ss.length > 0 || rr.freeNow, dw = loose === 1 ? 'die' : 'dice';
        acts = `<button type="button" class="tb-dirbtn" data-a="rr-reroll" ${!canRe || loose < 1 || rr.busy ? 'disabled' : ''}>${rr.freeNow ? `Free Re-roll (${loose} ${dw})` : `Re-roll the ${loose} loose ${dw}`}</button><button type="button" data-a="rr-keep">Keep this result</button>`;
        body += `<div class="tb-note">${!canRe ? 'You need at least one success to Re-roll (a Free Re-roll works even with none).' : rr.freeNow ? 'A <b>Free Re-roll</b> never costs you a success.' : 'A Re-roll rolls again every die that is <b>not</b> part of a success. If the result is not better, you lose one success of your choice.'}</div>`;
      } else if (rr.phase === 'opp' && op) {
        body = `<div class="tb-pool">${esc(rollTitle())}: an Opposed Roll</div>${opBody()}`; acts = opActs();
      } else if (rr.phase === 'rerolled') {
        acts = `${rr.canAllIn && loose > 0 ? `<button type="button" class="tb-dirbtn tb-alt" data-a="rr-allin" ${rr.busy ? 'disabled' : ''}>Go ALL IN (${loose} ${loose === 1 ? 'die' : 'dice'})</button>` : ''}<button type="button" data-a="rr-keep">Keep this result</button>`;
        if (rr.canAllIn) body += '<div class="tb-note"><b>All In</b> rolls every die not in a success once more. Better result: great. Otherwise you lose <b>all</b> your successes.</div>';
      }
    }
    return `<div class="tb-sec tb-roller" id="tbRoller"><div class="tb-lab"><span>\u2684 The dice: ${esc(rollTitle())}</span><button type="button" class="tb-link" data-a="rr-close">close</button></div>${body}
      <div class="tb-rrrow wrap tb-acts">${acts}${!idle && rr.phase !== 'spot' ? '<button type="button" data-a="rr-new">New roll</button>' : ''}</div>${RR(['dice', 'threeone', 'reroll', 'luck', 'spotlight', 'extra', 'cover', 'opposed'])}</div>`;
  }

  /* ===== the first-roll walkthrough: a short, skippable lesson for players, kept on this device only ===== */
  const tourGet = () => { try { return localStorage.getItem('tbTour') || ''; } catch (e) { return ''; } };
  const tourSet = (v) => { try { if (v) localStorage.setItem('tbTour', v); else localStorage.removeItem('tbTour'); } catch (e) {} };
  let tour = null;      // { step, dice, dead, tried, rerolled, msg } while the walkthrough is open
  const TOUR_N = 8;
  function tourDemo(m) {      // the biggest pool this character has, so the lesson uses their own numbers
    const st = stats[m.slug]; let best = { n: 4, text: 'an Attribute of 2 and a Skill of 2' };
    if (st) ATTRS.forEach(([ak, al, sks]) => sks.forEach((k) => { const a = st.a[ak] || 0, s = (st.s || {})[k] || 0; if (a + s > best.n || best.text.startsWith('an Attribute')) best = { n: clampN(a + s, 2, 9), text: `${al} ${a} + ${cap1(k)} ${s}` }; }));
    return best;
  }
  const tourFixed = (vals, cls) => '<div class="tb-tray tb-tourtray" aria-hidden="true">' + vals.map((v, i) => dieHtml(v, i, cls && cls[i] ? cls[i] : '').replace('data-i=', 'data-t=')).join('') + '</div>';
  function tourTray(tr) {
    const ss = setsOf(tr.dice, tr.dead);
    return '<div class="tb-tray tb-tourtray" aria-live="polite">' + tr.dice.map((v, i) => {
      let cls = ''; const g = ss.findIndex((s) => s.idx.includes(i));
      if (tr.dead.has(i)) cls = 'dead'; else if (g >= 0) cls = 'g' + Math.min(g, 3); else if (ss.length) cls = 'loose';
      return dieHtml(v, i, cls).replace('data-i=', 'data-t=');
    }).join('') + '</div>';
  }
  function tourResult(tr) {
    const ss = setsOf(tr.dice, tr.dead);
    if (!ss.length) return '<p class="tb-tier none">No match</p><p class="tb-note">Nothing matches, so this roll fails.</p>';
    const top = TIERS[lvl(ss[0].size)];
    return `<p class="tb-tier ${top[1]}">${top[0]}</p><p class="tb-note">${ss.map((s) => `${cap1(NUMW[s.size])} ${s.face}s: a ${TIERS[lvl(s.size)][0]}`).join('. ')}.</p>`;
  }
  function tourRoll(n) { tour.dice = Array.from({ length: n }, () => rollD6()); tour.dead = new Set(); tour.tried++; tour.rerolled = false; tour.msg = ''; }
  function tourReroll() {
    const tr = tour, before = setsOf(tr.dice, tr.dead), keep = new Set(before.flatMap((s) => s.idx));
    const idx = tr.dice.map((_, i) => i).filter((i) => !keep.has(i) && !tr.dead.has(i)); if (!idx.length) return;
    idx.forEach((i) => { tr.dice[i] = rollD6(); });
    const after = setsOf(tr.dice, tr.dead), better = sigOf(after) !== sigOf(before); tr.rerolled = true;
    if (better) tr.msg = 'Better! The re-roll found a new match, and you keep everything.';
    else if (after.length) { after[after.length - 1].idx.forEach((k) => tr.dead.add(k)); tr.msg = 'No better, so you lose one success (the faded dice). That is the risk.'; }
    else tr.msg = 'No better. You had no success to lose this time, but with one on the table it would have cost you one.';
  }
  function tourBlock(m, isMe) {
    if (!isMe || !stats[m.slug]) return '';
    if (!tour) {
      if (tourGet()) return '';
      return `<div class="tb-sec tb-tourinv"><b>New to Outgunned?</b><p class="tb-note">A two-minute walkthrough shows how a roll works, using your own character\u2019s numbers. Nothing in it touches the real game.</p><div class="tb-tourbtns"><button type="button" class="tb-dirbtn" data-a="tour-start">Show me how to roll</button><button type="button" data-a="tour-skip">Not now</button></div></div>`;
    }
    const m0 = tourDemo(m), n = tour.step, have = tour.dice.length > 0;
    const luck = num(m.luck, 0, 6, 1), spot = spotOf(m);
    const prog = `<div class="tb-tourprog" role="progressbar" aria-valuemin="1" aria-valuemax="${TOUR_N}" aria-valuenow="${n + 1}" aria-label="Step ${n + 1} of ${TOUR_N}"><i style="width:${Math.round(((n + 1) / TOUR_N) * 100)}%"></i></div>`;
    let h = '';
    if (n === 0) h = `<h3>How many dice?</h3><p>Every roll starts with an <b>Attribute</b> plus a <b>Skill</b>. Add the two together and that is how many six-sided dice you roll, from 2 to 9.</p><p>Your biggest pool is <b>${esc(m0.text)}</b>: <b>${m0.n} dice</b>. Beside every skill on your page is a little die button. Tap it and the roller opens with that pool ready.</p>`;
    else if (n === 1) h = `<h3>Matching dice</h3><p>You are looking for <b>matches</b>. Two or more dice showing the same number are a <b>success</b>. Try it: roll your ${m0.n} practice dice.</p>${have ? tourTray(tour) + tourResult(tour) : ''}<div class="tb-tourbtns"><button type="button" class="tb-dirbtn" data-a="tour-roll">${have ? 'Roll again' : `Roll ${m0.n} dice`}</button></div>`;
    else if (n === 2) h = `<h3>Bigger matches</h3>${tourFixed([4, 4], ['g0', 'g0'])}<p><b>Two</b> alike is a Basic Success.</p>${tourFixed([5, 5, 5], ['g0', 'g0', 'g0'])}<p><b>Three</b> is a Critical, <b>four</b> an Extreme, <b>five</b> an Impossible, <b>six</b> a Jackpot.</p>${tourFixed([2, 2, 6, 6, 3, 3], ['g0', 'g0', 'g1', 'g1', 'g2', 'g2'])}<p><b>Three = One:</b> three smaller successes make one of the next level up. These three Basic successes are worth one Critical.</p>`;
    else if (n === 3) h = `<h3>What the Director asks for</h3><p>The Director sets a <b>difficulty</b>: Basic, Critical, Extreme or higher. You pass when your matches reach it. A bigger match always counts for a smaller need, and it can earn a better outcome.</p><p>More successes than you needed are not wasted. Each spare one buys an <b>extra action</b>: a Basic is a Quick Action, a Critical a Full Action, an Extreme a Cool Action. The roller keeps a ledger of them. Choose the difficulty in the roller before you roll.</p>`;
    else if (n === 4) {
      const loose = have && tour.dice.some((_, i) => !tour.dead.has(i) && !setsOf(tour.dice, tour.dead).some((s) => s.idx.includes(i)));
      h = `<h3>Re-rolling</h3><p>After a roll you may <b>Re-roll</b> every die that is not part of a match. If it comes out no better, you <b>lose one success</b>. So re-roll when you have little to lose.</p>${have ? tourTray(tour) + tourResult(tour) + (tour.msg ? `<p class="tb-note"><b>${esc(tour.msg)}</b></p>` : '') : ''}<div class="tb-tourbtns">${have && !tour.rerolled && loose ? '<button type="button" class="tb-dirbtn" data-a="tour-reroll">Re-roll the loose dice</button>' : ''}<button type="button" ${have && !tour.rerolled && loose ? '' : 'class="tb-dirbtn"'} data-a="tour-roll">${have ? 'Start over' : `Roll ${m0.n} dice`}</button></div><p class="tb-note">A Feat can give a <b>Free Re-roll</b> that costs nothing. After a better re-roll you may go <b>All In</b>: roll the loose dice once more, and lose every success if it is no better.</p>`;
    } else if (n === 5) h = `<h3>Help, Luck and the Spotlight</h3><ul class="tb-tourl"><li><b>Help</b> from a friend adds a die. A <b>Hindrance</b> takes one off. Tick them in the roller.</li><li><b>Luck</b> buys an extra die each, up to a pool of 9. You hold ${luck}, and nobody can hold more than 6.</li><li>A <b>Spotlight</b> skips the roll for an automatic Extreme Success, then a coin flip decides whether it comes back. You have ${spot}.</li></ul>`;
    else if (n === 6) h = `<h3>Danger and Grit</h3><p>Tick <b>A Dangerous Roll</b> when you run, fight, are shot at or dodge a trap. If you fail, you lose <b>Grit</b>, and your matches can soak some of the loss. At full Grit, a failed Dangerous Roll sends you to the Death Roulette, so watch the boxes.</p><p class="tb-note">Everything else you need is behind the small <b>?</b> buttons on your page.</p>`;
    else h = `<h3>You are ready</h3><p>To roll for real: open your page, tap the little die beside a skill, set the difficulty the Director gives you, and press Roll.</p><p class="tb-note">You can replay this any time from \u201cHow do the dice work?\u201d.</p>`;
    const last = n === TOUR_N - 1;
    return `<div class="tb-sec tb-tour"><div class="tb-tourhd"><span>Learn to roll \u00b7 step ${n + 1} of ${TOUR_N}</span><button type="button" class="tb-link" data-a="tour-skip">Skip</button></div>${prog}${h}<div class="tb-tournav"><button type="button" data-a="tour-back" ${n === 0 ? 'disabled' : ''}>Back</button>${last ? '<button type="button" class="tb-dirbtn" data-a="tour-done">Finish</button>' : `<button type="button" class="tb-dirbtn" data-a="tour-next" ${n === 1 && !have ? 'disabled' : ''}>Next</button>`}</div></div>`;
  }
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a^="tour-"]'); if (!b) return;
    const a = b.dataset.a, m = meChar();
    if (a === 'tour-start') { if (!m || !stats[m.slug]) return; tabSel = m.slug; tour = { step: 0, dice: [], dead: new Set(), tried: 0, rerolled: false, msg: '' }; render(); return; }
    if (a === 'tour-skip') { tourSet('skip'); tour = null; render(); return; }
    if (a === 'tour-done') { tourSet('done'); tour = null; render(); return; }
    if (!tour || !m) return;
    const demo = tourDemo(m);
    if (a === 'tour-roll') tourRoll(demo.n);
    else if (a === 'tour-reroll') tourReroll();
    else if (a === 'tour-next' || a === 'tour-back') { tour.step = clampN(tour.step + (a === 'tour-next' ? 1 : -1), 0, TOUR_N - 1); tour.dice = []; tour.dead = new Set(); tour.rerolled = false; tour.msg = ''; }
    render();
  });
  function statsBlock(m, mine) {
    const st = stats[m.slug]; if (!st) return '';
    let h = mine ? '' : `<div class="tb-note tb-hint">To roll, tap \u201cI am playing ${esc(m.name || m.slug)}\u201d at the top of this page first. Then a die button works beside every skill.</div>`;
    ATTRS.forEach(([ak, al, sks]) => {
      const av = st.a[ak] || 0, pen = condPenalty(m, ak).n;
      h += `<div class="tb-attr"><div class="tb-ah"><b>${al}</b><span class="tb-dots">${diamonds(av)}</span>${pen ? `<em class="tb-pen">\u2212${pen} die${pen > 1 ? 's' : ''} from Conditions</em>` : ''}</div>`;
      sks.forEach((k) => {
        const sv = st.s[k] || 0, pool = clampN(av + sv - pen, 2, 9);
        h += `<div class="tb-sk"><span class="tb-skn">${cap1(k)}</span><span class="tb-dots">${diamonds(sv)}</span><b class="tb-skv" title="${al} ${av} + ${cap1(k)} ${sv}">${pool}</b><button type="button" class="tb-dicebtn" data-a="rollsk" data-at="${ak}" data-k="${k}" ${mine ? '' : 'disabled aria-disabled="true"'} aria-label="Roll ${al} + ${cap1(k)}: ${pool} dice" title="${mine ? `Roll ${al} + ${cap1(k)}` : 'Choose your character first'}">${DIE_ICON}</button></div>`;
      });
      h += '</div>';
    });
    return fold('stats', 'Attributes and skills', mine ? 'tap a die to roll' : 'pool = Attribute + Skill', h + helpRow('dice'), true);
  }
  function featsBlock(m) {
    const st = stats[m.slug]; if (!st || !(st.f || []).length) return '';
    return fold('feats', 'Feats', String(st.f.length), `<ul class="tb-feats">${st.f.map((f) => `<li><b>${esc(f.n)}</b><br>${esc(f.t)}</li>`).join('')}</ul>${tipRow('freerr', 'A Feat with a Free Re-roll?', 'Tick \u201cI have a Free Re-roll\u201d before you roll.')}`, false);
  }
  function customBlock(m, mine) {
    if (!mine || !stats[m.slug]) return '';
    const list = getCustom(m.slug), st = stats[m.slug];
    const rows = list.map((r) => {
      const n = r.att ? clampN((st.a[r.att] || 0) + (st.s[r.sk] || 0) + (r.m || 0), 2, 9) : clampN(r.n || 4, 2, 9);
      const nm = r.att ? `${ATTR_NAME[r.att]} + ${cap1(r.sk)}${r.m ? ` ${r.m > 0 ? '+' : '\u2212'}${Math.abs(r.m)}` : ''}${r.free ? ', Free Re-roll' : ''}` : `${n} dice`;
      return `<div class="tb-cust"><button type="button" class="tb-dicebtn" data-a="rollcust" data-id="${esc(r.id)}" aria-label="Roll ${esc(r.name)}">${DIE_ICON}</button><span><b>${esc(r.name)}</b><br><em>${esc(nm)} = ${n}</em></span><button type="button" class="tb-link" data-a="cust-del" data-id="${esc(r.id)}" aria-label="Delete ${esc(r.name)}">delete</button></div>`;
    }).join('');
    const opt = (arr, cur) => arr.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
    const skills = [].concat(...ATTRS.map((a) => a[2])).map((k) => [k, cap1(k)]);
    return fold('rolls', 'My own rolls', `${list.length} of 12`, `${rows || '<div class="tb-note">Make a roll you use a lot, such as Smooth + Speech with a Free Re-roll, and it will sit here on one button.</div>'}
      <details class="tb-help" ${cb.open ? 'open' : ''} data-k="cb"><summary>Make a new roll</summary><div class="tb-helpbody">
      <input class="tb-in" id="cbName" maxlength="30" placeholder="Name it (for example: Talk my way in)" value="${esc(cb.name)}">
      <div class="tb-rrrow"><label><input type="checkbox" data-a="cb-raw" ${cb.raw ? 'checked' : ''}> Just a number of dice</label></div>
      ${cb.raw ? `<div class="tb-rrrow"><span>Dice</span><span class="tb-stepper"><button type="button" class="tb-step" data-a="cb-n" data-d="-1" aria-label="Fewer dice">\u2212</button><b>${cb.n}</b><button type="button" class="tb-step" data-a="cb-n" data-d="1" aria-label="More dice">+</button></span></div>`
        : `<div class="tb-rrrow wrap"><label>Attribute <select data-a="cb-att">${opt(ATTRS.map((a) => [a[0], a[1]]), cb.att)}</select></label><label>Skill <select data-a="cb-sk">${opt(skills, cb.sk)}</select></label></div>
      <div class="tb-rrrow"><span>Standing Help (+1) or Hindrance (\u22121)</span><span class="tb-stepper"><button type="button" class="tb-step" data-a="cb-m" data-d="-1" aria-label="Down">\u2212</button><b>${cb.m > 0 ? '+' : ''}${cb.m}</b><button type="button" class="tb-step" data-a="cb-m" data-d="1" aria-label="Up">+</button></span></div>`}
      <div class="tb-rrrow"><label><input type="checkbox" data-a="cb-free" ${cb.free ? 'checked' : ''}> Has a Free Re-roll</label></div>
      <div class="tb-rrrow"><button type="button" class="tb-dirbtn" data-a="cust-save" ${list.length >= 12 ? 'disabled' : ''}>Save this roll</button></div>
      <div class="tb-note">Saved on this device only. Any Attribute can go with any Skill.</div></div></details>`, false);
  }
  function spotBlock(m, mine) {
    const s = spotOf(m), isMe = me === m.slug;
    let pips = ''; for (let i = 1; i <= 3; i++) pips += `<span class="tb-star ${i <= s ? 'on' : ''}" aria-hidden="true">\u2605</span>`;
    const friends = !mine ? [] : partyOf(state).filter((f) => f.slug !== m.slug && f.dr && f.dr.f && !f.dr.s);
    const res = rr.rescue && isMe ? rr.rescue : null;
    const tip = `<p>Up to 3. Spend one for an automatic Extreme Success, to save a friend at the Death Roulette, to avoid or remove any Condition (even Broken), to save a ride, or to do something epic. ${lastTruth() ? 'In the Moment of Truth there is no coin flip: it is spent for good.' : 'Then flip a coin: tails and it comes back.'}</p>${isMe && !serverSpot ? '<p>Your Spotlight count is kept on this device until the board\u2019s server is updated.</p>' : ''}${RR('spotlight')}`;
    return `${lab(`Spotlight <span class="tb-stars">${pips}</span>`, mine ? `<span class="tb-stepper"><button type="button" class="tb-step" data-a="spot-d" data-d="-1" aria-label="Spotlight down">\u2212</button><b>${s}</b><button type="button" class="tb-step" data-a="spot-d" data-d="1" aria-label="Spotlight up">+</button></span>` : s + ' of 3', 'spot')}${tipBody('spot', tip)}
      ${mine && num(m.luck, 0, 6, 1) >= 6 && s < 3 ? '<div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="spot-swap">Swap 6 Luck for a Spotlight</button></div>' : ''}
      ${friends.map((f) => `<div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="rescue" data-s="${esc(f.slug)}" ${s < 1 ? 'disabled' : ''}>Spend a Spotlight to save ${esc(f.name || f.slug)}</button></div>`).join('')}
      ${res ? `<div class="tb-note">You saved ${esc(res.name)}. They add a Lethal Bullet but they live.${lastTruth() ? '' : ` Flip the coin: <b>tails</b> and ${esc(res.name)} gains a Spotlight.`}</div>${rr.coin && rr.coin.kind === 'rescue' ? `<div class="tb-coinrow">${coinHtml(rr.coin)}<span>${rr.coin.spinning ? 'Flipping\u2026' : rr.coin.side === 'tails' ? `<b>Tails.</b> ${esc(res.name)} gains a Spotlight.` : '<b>Heads.</b> Nothing more.'}</span></div>` : (lastTruth() ? '<div class="tb-note">Moment of Truth: no coin flip for this Spotlight.</div>' : '<div class="tb-rrrow"><button type="button" class="tb-dirbtn" data-a="rr-coin" data-k="rescue">Flip the coin</button></div>')}` : ''}`;
  }
  function coinBlock(isMe) {
    if (!isMe) return '';
    const m = meChar(), poisoned = !!(m && Array.isArray(m.cond) && m.cond.includes('Poisoned'));
    const result = cn.busy ? `${coinHtml({ spinning: true })}<span>Flipping\u2026</span>`
      : (cn.side ? `${coinHtml({ side: cn.side, ooze: cn.kind === 'poison' && cn.side === 'heads' ? (Date.now() - (cn.at || 0)) / 1000 : null })}<span>${cn.kind === 'poison' ? esc(cn.msg || '') : (cn.side === 'heads' ? '<b>Heads.</b> Success.' : '<b>Tails.</b> Failure.')}</span>` : '');
    const tip = `<p>Heads: success. Tails: failure. Use it for any coin toss the Director asks for.</p>${poisoned ? '<p>You are Poisoned: at the start of each Turn, flip. <b>Heads</b> and you lose 1 Grit, marked for you.</p>' : ''}`;
    return `${lab('Coin', `<button type="button" class="tb-mini" data-a="coin" ${cn.busy ? 'disabled' : ''}>Flip a coin</button>${poisoned ? ` <button type="button" class="tb-mini" data-a="coin" data-k="poison" ${cn.busy ? 'disabled' : ''}>Poisoned: flip for this Turn</button>` : ''}`, 'coin')}${tipBody('coin', tip)}${result ? `<div class="tb-coinrow">${result}</div>` : ''}`;
  }

  /* ---- the Key: one per adventure, shown with a marker. Its holder can hand it on; losing it by a failed roll costs Grit instead ---- */
  const KEYG = '\ud83d\udddd';
  function keyBlock(m, isMe, mine) {
    const holder = state.key ? partyOf(state).find((x) => x.slug === state.key) : null;
    const tip = `<p>There is one Key in the adventure, and it is shown here with a marker. Failing a roll can never make you lose it: you lose 1 Grit instead, and if you are out of Grit the Director picks a Condition for you.</p><p>You can pass it to a friend for free at a Camp. Anywhere else, passing it costs 1 Grit. The Director can take it only when you are captured or Left for Dead, when a Rival or their right hand takes it (for 1 Heat Point), or at the Point of No Return and the Moment of Truth.</p>${bookRef('Adventure book, pp. 138\u2013139')}`;
    if (!mine) return holder && holder.slug === m.slug ? `<div class="tb-keyrow"><span class="tb-keyg" aria-hidden="true">${KEYG}</span> <b>${esc(m.name || m.slug)} holds the Key.</b></div>` : '';
    const others = partyOf(state).filter((x) => x.slug !== m.slug);
    const note = keyUi.msg ? `<div class="tb-note">${esc(keyUi.msg)}</div>` : '';
    if (holder && holder.slug === m.slug) {
      if (!others.some((x) => x.slug === keyUi.to)) keyUi.to = others[0] ? others[0].slug : '';
      return `${lab(`${KEYG} The Key`, 'you hold it', 'key')}${tipBody('key', tip)}
        <div class="tb-rrrow"><select data-a="key-to" aria-label="Hand the Key to">${others.map((x) => `<option value="${esc(x.slug)}" ${x.slug === keyUi.to ? 'selected' : ''}>${esc(x.name || x.slug)}</option>`).join('')}</select>
        <label><input type="checkbox" data-a="key-camp" ${keyUi.camp ? 'checked' : ''}> at Camp (free)</label></div>
        <div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="key-give" ${others.length ? '' : 'disabled'}>Hand it over${keyUi.camp ? '' : ' (\u22121 Grit)'}</button><button type="button" class="tb-dirbtn tb-alt" data-a="key-risk">A roll put it at risk (\u22121 Grit)</button></div>${note}`;
    }
    if (holder) return `${lab(`${KEYG} The Key`, `${esc(holder.name || holder.slug)} holds it`, 'key')}${tipBody('key', tip)}${note}`;
    return `${lab(`${KEYG} The Key`, 'nobody holds it', 'key')}${tipBody('key', tip)}<div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="key-take">Pick it up</button></div>${note}`;
  }
  function keyAct(act) {
    const m = meChar(); if (!m || !state.playerEdit) return;
    const grit = num(m.grit, 0, 12, 0);
    const cost = (why) => {
      if (grit >= 12) return { patch: {}, msg: `${why} You are out of Grit, so the Director picks a Condition for you instead.` };
      const g = markGrit(m, 1); return { patch: g.patch, msg: `${why} ${g.msg}` };
    };
    if (act === 'take') { keyUi.msg = 'You picked up the Key.'; editMine({ keyTo: me }); return; }
    if (act === 'risk') { const c = cost('A roll put the Key at risk, so you lose 1 Grit instead of the Key.'); keyUi.msg = c.msg; editMine(c.patch); return; }
    if (act === 'give') {
      const to = partyOf(state).find((x) => x.slug === keyUi.to); if (!to) return;
      if (keyUi.camp) { keyUi.msg = `You passed the Key to ${to.name || to.slug} at Camp. It is free.`; editMine({ keyTo: to.slug }); }
      else { const c = cost(`You passed the Key to ${to.name || to.slug} outside Camp, which costs 1 Grit.`); keyUi.msg = c.msg; editMine(Object.assign({ keyTo: to.slug }, c.patch)); }
    }
  }

  /* ---- Cash and gear ---- */
  function magPips(it) {
    let h = `<span class="tb-mag ld ${it.ld ? 'on' : ''}"></span><span class="tb-mgsep"></span>`;
    for (let i = 1; i <= 3; i++) h += `<span class="tb-mag ${i <= it.sp ? 'on' : ''}"></span>`;
    return h;
  }
  function gearRow(sec, i, it, can, cash) {
    const ds = `data-sec="${sec}" data-i="${i}"`;
    const mini = (a, label, extra, dis) => `<button type="button" class="tb-mini" data-a="${a}" ${ds} ${extra || ''} ${dis ? 'disabled' : ''}>${label}</button>`;
    let ex = '';
    if (it.k === 'f') {
      ex = `<div class="tb-mags"><span class="tb-magpips" role="img" aria-label="${it.ld ? 'A mag in the weapon' : 'Weapon empty'}, ${it.sp} spare mag${it.sp === 1 ? '' : 's'}">${magPips(it)}</span><span class="tb-magtxt">${it.ld ? 'loaded' : 'empty'} + ${it.sp} spare</span></div>`;
      if (can) ex += `<div class="tb-gbtns">${it.ld ? mini('g-empty', 'Mag emptied') : mini('g-reload', 'Reload', '', it.sp < 1)}${mini('g-sp', '\u2212 spare', 'data-d="-1"', it.sp < 1)}${mini('g-sp', '+ spare', 'data-d="1"', it.sp > 2)}${mini('g-mags', '+2 mags (1$)', '', cash < 1 || it.sp > 2)}</div>`;
    } else if (it.k === 's') {
      ex = `<div class="tb-mags"><span class="tb-magtxt">Shots left</span>${can ? `<span class="tb-stepper"><button type="button" class="tb-step" data-a="g-q" data-d="-1" ${ds} aria-label="One fewer">\u2212</button><b>${it.q}</b><button type="button" class="tb-step" data-a="g-q" data-d="1" ${ds} aria-label="One more">+</button></span>` : ` <b>${it.q}</b>`}</div>`;
    }
    const where = can ? (it.k === 'r' ? `<button type="button" class="tb-link" data-a="g-del" ${ds}>drop</button>`
      : `<select data-a="g-move" ${ds} aria-label="Move ${esc(it.n)}">${[['on', 'On you'], ['bag', 'In the bag'], ['pack', 'In the backpack'], ['del', 'Drop it']].map(([v, l]) => `<option value="${v}" ${v === sec ? 'selected' : ''}>${l}</option>`).join('')}</select>`) : '';
    return `<div class="tb-gi"><div class="tb-gtop"><span class="tb-gn"><b>${esc(it.n)}</b>${it.d ? `<em>${esc(it.d)}</em>` : ''}</span>${where}</div>${ex}</div>`;
  }
  function gearBlock(m, isMe) {
    const sh = sheetOf(m.slug), can = canSheet(m.slug);
    const list = (sec, title, items, hint) => `<div class="tb-gh"><span>${title}</span><span>${hint || ''}</span></div>${items.length ? items.map(([i, it]) => gearRow(sec, i, it, can, sh.cash)).join('') : '<div class="tb-dim">Nothing.</div>'}`;
    const idx = (a, f) => a.map((it, i) => [i, it]).filter(([, it]) => f(it));
    const onWep = sh.on.filter(isWeapon), packWep = sh.pack.filter(isWeapon);
    const warn = [];
    if (onWep.length > 3) warn.push('You carry more than 3 weapons on you. Move one to the backpack.');
    if (onWep.filter(isBulky).length > 1) warn.push('Only one Bulky weapon can be on you.');
    if (packWep.length > 3) warn.push('The backpack holds up to 3 more weapons.');
    if (packWep.filter(isBulky).length > 1) warn.push('Only one Bulky weapon fits in the backpack.');
    let coins = ''; for (let i = 1; i <= 5; i++) coins += can ? `<button type="button" class="tb-cash ${i <= sh.cash ? 'on' : ''}" data-a="cash-set" data-n="${i}" aria-label="Cash ${i}$">$</button>` : `<span class="tb-cash ${i <= sh.cash ? 'on' : ''}">$</span>`;
    const cashTip = `<p>You can hold between 0$ and 5$, and you start with 1$. Most things cost 1$ to 3$. Selling something gets you a third of its price. On the Black Market everything costs 1$ more (never under 1$). Whenever you buy a gun you get 1 Mag for free.</p>${bookRef('Adventure book, pp. 131\u2013133 \u00b7 Core book, pp. 108\u2013111')}`;
    const magTip = `<p>Each weapon holds 1 Mag and you can carry up to 3 spare. Only four things empty a Mag: <b>a failed roll to shoot</b>, <b>Full Auto</b> (+1 to the roll), <b>Covering Fire</b>, and <b>Bad Luck</b> (the Director says one is lost or ruined). Reloading is a Quick Action; a Slow Reload weapon needs a Full Action. Single Shot weapons count shots, not Mags.</p><p>You can carry 3 weapons on you (only one Bulky). The bag takes a Quick Action to reach into; the backpack takes a full Turn, and a full backpack can be a Hindrance.</p>${bookRef('Adventure book, pp. 128\u2013137')}`;
    const stepper = can ? `<span class="tb-stepper"><button type="button" class="tb-step" data-a="cash-d" data-d="-1" aria-label="Cash down">\u2212</button><b>${sh.cash}$</b><button type="button" class="tb-step" data-a="cash-d" data-d="1" aria-label="Cash up">+</button></span>` : `${sh.cash}$`;
    const shop = can ? `<details class="tb-help" data-k="gadd" ${openHelp.has('gadd') ? 'open' : ''}><summary>Buy or add something</summary><div class="tb-helpbody">
        <div class="tb-rrrow"><select data-a="g-shop" aria-label="Something to buy">${SHOP.map((x, i) => `<option value="${i}" ${i === gearUi.shop ? 'selected' : ''}>${esc(x[0])} \u2013 ${x[1]}$</option>`).join('')}</select><button type="button" class="tb-dirbtn tb-alt" data-a="g-buyitem" ${(SHOP[gearUi.shop] || [0, 9])[1] > sh.cash ? 'disabled' : ''}>Buy</button></div>
        <div class="tb-note">Costs Cash. A gun comes with 1 free Mag. For anything the Director gives you or you find, add it below.</div>
        <input class="tb-in" id="gNm" maxlength="44" placeholder="Name" value="${esc(gearUi.nm)}"><input class="tb-in" id="gDesc" maxlength="90" placeholder="What it does (optional)" value="${esc(gearUi.d)}">
        <div class="tb-rrrow wrap"><select data-a="g-k" aria-label="What kind of thing">${['g', 'f', 'm', 's', 'r'].map((k) => `<option value="${k}" ${k === gearUi.k ? 'selected' : ''}>${KIND[k]}</option>`).join('')}</select><select data-a="g-where" aria-label="Where to put it">${[['on', 'On you'], ['bag', 'In the bag'], ['pack', 'In the backpack']].map(([v, l]) => `<option value="${v}" ${v === gearUi.where ? 'selected' : ''}>${l}</option>`).join('')}</select><button type="button" class="tb-dirbtn tb-alt" data-a="g-add">Add</button></div></div></details>` : '';
    const body = `${lab('Cash', stepper, 'cash')}${tipBody('cash', cashTip)}<div class="tb-cashrow">${coins}</div>
      ${tipRow('mags', 'How Mags and carrying work', magTip)}
      ${warn.map((w) => `<div class="tb-warn">${esc(w)}</div>`).join('')}
      ${list('on', 'On you', idx(sh.on, (it) => it.k !== 'r'), `${onWep.length} of 3 weapons`)}
      ${idx(sh.on, (it) => it.k === 'r').length ? list('on', 'Ride', idx(sh.on, (it) => it.k === 'r')) : ''}
      ${list('bag', 'In the bag', idx(sh.bag, () => true), 'a Quick Action')}
      ${list('pack', 'In the backpack', idx(sh.pack, () => true), 'a full Turn')}
      ${shop}${sheetMsg ? `<div class="tb-note tb-err">${esc(sheetMsg)}</div>` : ''}${!serverSheet ? `<div class="tb-note">${isMe ? 'Kept on this device until the board\u2019s server is updated.' : 'Shown as on their sheet at the start. Live changes appear once the board\u2019s server is updated.'}</div>` : ''}`;
    return fold('gear', 'Cash and gear', `${sh.cash}$ \u00b7 ${onWep.length} weapon${onWep.length === 1 ? '' : 's'}`, body, true);
  }

  /* clicks and changes inside the roller, the custom rolls and the Spotlight */
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, d = Number(b.dataset.d), m = meChar();
    if (a === 'rollsk') openRoll({ att: b.dataset.at, sk: b.dataset.k });
    else if (a === 'rollcust') { const r = getCustom(me).find((x) => x.id === b.dataset.id); if (r) openRoll({ att: r.att, sk: r.sk, raw: r.n, m: r.m, free: r.free, label: r.name }); }
    else if (a === 'cust-del') { putCustom(me, getCustom(me).filter((x) => x.id !== b.dataset.id)); render(); }
    else if (a === 'cust-save') {
      const list = getCustom(me); if (list.length >= 12) return;
      const nm = (cb.name || '').trim() || (cb.raw ? `${cb.n} dice` : `${ATTR_NAME[cb.att]} + ${cap1(cb.sk)}`);
      list.push({ id: Math.random().toString(36).slice(2, 9), name: nm.slice(0, 30), att: cb.raw ? '' : cb.att, sk: cb.raw ? '' : cb.sk, m: cb.raw ? 0 : cb.m, free: !!cb.free, n: cb.n });
      putCustom(me, list); cb = { name: '', att: cb.att, sk: cb.sk, m: 0, free: false, raw: cb.raw, n: cb.n, open: false }; render();
    }
    else if (a === 'cb-n') { cb.n = clampN(cb.n + d, 2, 9); render(); }
    else if (a === 'cb-m') { cb.m = clampN(cb.m + d, -3, 3); cb.open = true; render(); }
    else if (a === 'rr-close') { rr.open = false; rrReset(); render(); }
    else if (a === 'rr-other') { rr.other = clampN(rr.other + d, -3, 3); render(); }
    else if (a === 'rr-luck') { if (m) { const i = rollInfo(m); rr.luck = clampN(i.luck + d, 0, i.luckMax); render(); } }
    else if (a === 'rr-roll') rrRoll();
    else if (a === 'rr-reroll') rrReroll(false);
    else if (a === 'rr-allin') rrReroll(true);
    else if (a === 'rr-keep') { rr.phase = 'done'; settle(); render(); }
    else if (a === 'rr-new') { rrReset(); rr.luck = 0; render(); }
    else if (a === 'rr-odn') { rr.odn = clampN(rr.odn + d, 5, 7); render(); }
    else if (a === 'rr-opdo') opMine('do');
    else if (a === 'rr-oppass') opMine('pass');
    else if (a === 'rr-spend') { const k = b.dataset.k; if (rr.sp[k] != null) rr.sp[k] += 1; render(); }
    else if (a === 'rr-spreload') { if (m && rr.gun >= 0) { editSheet(me, (sh) => { const it = sh.on[rr.gun]; if (it && it.k === 'f' && it.sp > 0 && !it.ld) { it.sp -= 1; it.ld = 1; } }); rr.sp.q += 1; rr.magMsg = ''; render(); } }
    else if (a === 'rr-cfire') {
      if (m && rr.gun >= 0) { const nm = (sheetOf(m.slug).on[rr.gun] || {}).n || 'the weapon'; const ok = editSheet(me, (sh) => { const it = sh.on[rr.gun]; if (it && it.k === 'f') it.ld = 0; }); rr.cfire = ok ? `Covering Fire: ${nm} is empty, you make no roll, and each friend gets +1 on their next Reaction Roll. Tell them.` : 'Covering Fire: mark the Mag emptied on your gear card. Your friends get +1 on their next Reaction Roll.'; rr.gun = -1; rr.auto = false; render(); }
    }
    else if (a === 'rr-lose') { const s = setsOf(rr.dice, rr.dead).find((x) => x.idx.includes(Number(b.dataset.i))); if (s) { s.idx.forEach((k) => rr.dead.add(k)); rr.phase = 'done'; rr.msg = `You gave up the ${TIERS[lvl(s.size)][0]}.`; settle(); render(); } }
    else if (a === 'rr-spot') useSpot();
    else if (a === 'rr-coin') doFlip(b.dataset.k);
    else if (a === 'coin') doFlip(b.dataset.k || 'plain');
    else if (a === 'spot-d') { if (m && state.playerEdit && me === m.slug) editMine({ spot: clampN(spotOf(m) + d, 0, 3) }); }
    else if (a === 'spot-swap') { if (m && state.playerEdit && me === m.slug && num(m.luck, 0, 6, 1) >= 6 && spotOf(m) < 3) editMine({ luck: num(m.luck, 0, 6, 1) - 6, spot: spotOf(m) + 1 }); }
    else if (a === 'rescue') rescueFriend(b.dataset.s);
  });
  panel.addEventListener('change', (e) => {
    const t = e.target, a = t && t.dataset && t.dataset.a; if (!a) return;
    if (a === 'rr-free') { rr.free = t.checked; }
    else if (a === 'rr-fx') { rr.fx[t.dataset.id] = t.checked; render(); }
    else if (a === 'rr-diff') { rr.diff = t.value; render(); }
    else if (a === 'rr-danger') { rr.danger = t.checked; render(); }
    else if (a === 'rr-gamble') { rr.gamble = t.checked; render(); }
    else if (a === 'rr-cover') { rr.cover = t.value; render(); }
    else if (a === 'rr-gun') { rr.gun = Number(t.value); if (rr.gun < 0) rr.auto = false; render(); }
    else if (a === 'rr-auto') { rr.auto = t.checked; render(); }
    else if (a === 'rr-opp') { rr.opp = t.checked; if (rr.opp) rr.luck = Math.min(rr.luck, 1); render(); }
    else if (a === 'rr-ovs') { rr.ovs = t.value; render(); }
    else if (a === 'rr-ofs') { rr.ofs = t.value; render(); }
    else if (a === 'rr-ofa') { rr.ofa = t.value; render(); }
    else if (a === 'rr-ofk') { rr.ofk = t.value; render(); }
    else if (a === 'cb-att') { cb.att = t.value; cb.open = true; }
    else if (a === 'cb-sk') { cb.sk = t.value; cb.open = true; }
    else if (a === 'cb-free') { cb.free = t.checked; cb.open = true; }
    else if (a === 'cb-raw') { cb.raw = t.checked; cb.open = true; render(); }
  });
  panel.addEventListener('input', (e) => { if (e.target && e.target.id === 'cbName') { cb.name = e.target.value; cb.open = true; } });

  /* clicks and changes for the "?" tips, Cash and gear, and the Key */
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, d = Number(b.dataset.d), sec = b.dataset.sec, i = Number(b.dataset.i);
    if (a === 'tip') {
      const k = b.dataset.k; if (tipOpen.has(k)) tipOpen.delete(k); else tipOpen.add(k);
      try { localStorage.setItem('tbTips', JSON.stringify([...tipOpen])); } catch (x) {}
      render(); return;
    }
    if (a === 'key-take' || a === 'key-give' || a === 'key-risk') { keyAct(a.slice(4)); return; }
    const at = (sh) => sh[sec] && sh[sec][i];
    if (a === 'cash-d') editSheet(me, (sh) => { sh.cash = clampN(sh.cash + d, 0, 5); });
    else if (a === 'cash-set') editSheet(me, (sh) => { const n = Number(b.dataset.n); sh.cash = sh.cash === n ? n - 1 : n; });
    else if (a === 'g-empty') editSheet(me, (sh) => { const it = at(sh); if (it) it.ld = 0; });
    else if (a === 'g-reload') editSheet(me, (sh) => { const it = at(sh); if (it && it.sp > 0) { it.sp -= 1; it.ld = 1; } });
    else if (a === 'g-sp') editSheet(me, (sh) => { const it = at(sh); if (it) it.sp = clampN((it.sp || 0) + d, 0, 3); });
    else if (a === 'g-mags') editSheet(me, (sh) => { const it = at(sh); if (it && sh.cash >= 1 && it.sp < 3) { sh.cash -= 1; it.sp = Math.min(3, it.sp + 2); } });
    else if (a === 'g-q') editSheet(me, (sh) => { const it = at(sh); if (it) it.q = clampN((it.q || 0) + d, 0, 20); });
    else if (a === 'g-del') editSheet(me, (sh) => { if (sh[sec] && sh[sec][i]) sh[sec].splice(i, 1); });
    else if (a === 'g-buyitem') {
      const x = SHOP[gearUi.shop];
      editSheet(me, (sh) => {
        if (!x || sh.cash < x[1]) return;
        const it = newItem(x[0], x[3], x[2]), to = x[2] === 'r' ? 'on' : (isWeapon(it) && sh.on.filter(isWeapon).length < 3 ? 'on' : 'bag');
        if (sh[to].length >= 12) { sheetMsg = 'That place is full. Drop something first.'; return; }
        sh.cash -= x[1]; sh[to].push(it);
      });
    }
    else if (a === 'g-add') {
      const nm = (gearUi.nm || '').trim(); if (!nm) { sheetMsg = 'Give it a name first.'; render(); return; }
      const ok = editSheet(me, (sh) => {
        const to = sh[gearUi.where] ? gearUi.where : 'bag';
        if (sh[to].length >= (to === 'pack' ? 14 : 12)) { sheetMsg = 'That place is full. Drop something first.'; return; }
        sh[to].push(newItem(nm, gearUi.d, gearUi.k));
      });
      if (ok && !sheetMsg) { gearUi.nm = ''; gearUi.d = ''; render(); }
    }
  });
  panel.addEventListener('change', (e) => {
    const t = e.target, a = t && t.dataset && t.dataset.a; if (!a) return;
    if (a === 'g-move') {
      editSheet(me, (sh) => {
        const from = sh[t.dataset.sec], n = Number(t.dataset.i), it = from && from[n]; if (!it) return;
        if (t.value === 'del') { from.splice(n, 1); return; }
        const to = sh[t.value]; if (!to || to === from) return;
        if (to.length >= (t.value === 'pack' ? 14 : 12)) { sheetMsg = 'That place is full.'; return; }
        from.splice(n, 1); to.push(it);
      });
    }
    else if (a === 'g-shop') { gearUi.shop = Number(t.value) || 0; render(); }
    else if (a === 'g-k') { gearUi.k = t.value; }
    else if (a === 'g-where') { gearUi.where = t.value; }
    else if (a === 'key-to') { keyUi.to = t.value; }
    else if (a === 'key-camp') { keyUi.camp = t.checked; render(); }
  });
  panel.addEventListener('input', (e) => {
    const t = e.target; if (!t) return;
    if (t.id === 'gNm') gearUi.nm = t.value; else if (t.id === 'gDesc') gearUi.d = t.value;
  });

  /* clicks and changes for Experiences, Camp, Advancement and the ride */
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, i = Number(b.dataset.i), d = Number(b.dataset.d), n = Number(b.dataset.n), cn2 = b.dataset.c, m = meChar();
    const clearCond = (name) => condsOf(m).filter((x) => x !== name);
    if (a === 'x-add') {
      const x = (expUi.x || '').trim(); if (!x) { sheetMsg = 'Write the Experience first.'; render(); return; }
      if (editSheet(me, (sh) => { if (sh.exp.length < 8) sh.exp.push({ t: expUi.t, x: x.slice(0, 80), u: 0 }); })) { expUi.x = ''; render(); }
    }
    else if (a === 'x-del') editSheet(me, (sh) => { sh.exp.splice(i, 1); });
    else if (a === 'x-use') editSheet(me, (sh) => { if (sh.exp[i]) sh.exp[i].u = sh.exp[i].u ? 0 : 1; });
    else if (a === 'x-new') editSheet(me, (sh) => { sh.exp.forEach((x) => { x.u = 0; }); });
    else if (a === 'x-scar') { expUi.t = 's'; render(); const f = panel.querySelector('#xTxt'); if (f) f.focus(); }
    else if (a === 'camp-a') editSheet(me, (sh) => { sh.camp.a = sh.camp.a === n ? n - 1 : n; });
    else if (a === 'camp-new') {
      campMsg = 'A new Camp: everyone recovers their Grit, and Relaxed from the last Camp ends.';
      editSheet(me, (sh) => { sh.camp.a = 0; sh.camp.x = 0; });
      if (m && condsOf(m).includes('Relaxed')) editMine({ cond: clearCond('Relaxed') });
    }
    else if (a === 'camp-day') { campMsg = 'A new day: you can try again, and you can remove 2 more Conditions.'; editSheet(me, (sh) => { sh.camp.rm = 0; sh.camp.fl = []; }); }
    else if (a === 'cd-free') { if (m) editMine({ cond: clearCond(cn2) }); }
    else if (a === 'cd-done') { if (m) { campMsg = `${cn2} removed.`; editSheet(me, (sh) => { if (sh.camp.rm < 2) sh.camp.rm += 1; }); editMine({ cond: clearCond(cn2) }); } }
    else if (a === 'cd-fail') { campMsg = `${cn2}: it did not work. Try again tomorrow.`; editSheet(me, (sh) => { if (!sh.camp.fl.includes(cn2)) sh.camp.fl.push(cn2); }); }
    else if (a === 'cd-luck') { if (m && num(m.luck, 0, 6, 1) >= 2) { campMsg = `${cn2} removed for 2 Luck.`; editSheet(me, (sh) => { if (sh.camp.rm < 2) sh.camp.rm += 1; }); editMine({ cond: clearCond(cn2), luck: num(m.luck, 0, 6, 1) - 2 }); } }
    else if (a === 'cd-spot') { if (m && spotOf(m) >= 1) { campMsg = `${cn2} removed with a Spotlight. Flip a coin: tails and the Spotlight comes back.`; editMine({ cond: clearCond(cn2), spot: spotOf(m) - 1 }); } }
    else if (a === 'rd-t') { editSheet(me, (sh) => { const k = b.dataset.k; sh.rd.t = sh.rd.t.includes(k) ? sh.rd.t.replace(k, '') : sh.rd.t + k; const max = sh.rd.t.includes('a') ? 6 : 3; sh.rd.fl = Math.min(sh.rd.fl, max); }); pubRide(); }
    else if (a === 'rd-sp') editSheet(me, (sh) => { sh.rd.sp = clampN(sh.rd.sp + d, 0, 3); });
    else if (a === 'rd-fl') editSheet(me, (sh) => { sh.rd.fl = sh.rd.fl === n ? n - 1 : n; sh.rd.ex = 0; });
    else if (a === 'rd-hit') editSheet(me, (sh) => { const max = sh.rd.t.includes('a') ? 6 : 3; if (sh.rd.fl >= max) sh.rd.ex = 1; else sh.rd.fl += 1; });
    else if (a === 'rd-fix') editSheet(me, (sh) => { sh.rd.fl = n >= 9 ? 0 : Math.max(0, sh.rd.fl - n); });
    else if (a === 'rd-new') { editSheet(me, (sh) => { sh.rd = { n: '', t: '', sp: 1, am: 0, fl: 0, ex: 0 }; }); pubRide(); }
    else if (a === 'seat-take') { const mm = meChar(); if (mm && seatUi.o) editMine({ st: mm.st && mm.st.o === seatUi.o && mm.st.s === b.dataset.s ? null : { o: seatUi.o, s: b.dataset.s } }); }
    else if (a === 'seat-info') { const v = b.dataset.v || '', sd = b.dataset.s || ''; if (!sd || (seatPick.v === v && seatPick.s === sd)) { seatPick.v = ''; seatPick.s = ''; } else { seatPick.v = v; seatPick.s = sd; } render(); }
    else if (a === 'seat-roll') { const mm = meChar(); if (mm) openRoll({ att: b.dataset.at, sk: b.dataset.k, label: b.dataset.l || '' }); }
    else if (a === 'seat-mine') { const mm = meChar(); if (mm) { seatPick.v = b.dataset.v || ''; seatPick.s = b.dataset.s || ''; seatUi.o = seatPick.v; tabSel = mm.slug; foldState.seat = true; try { localStorage.setItem('tbFold', JSON.stringify(foldState)); } catch (x) {} render(); } }
    else if (a === 'seat-out') { seatUi.o = ''; editMine({ st: null }); }
  });
  panel.addEventListener('change', (e) => {
    const t = e.target, a = t && t.dataset && t.dataset.a; if (!a) return;
    if (a === 'x-t') { expUi.t = t.value; render(); }
    else if (a === 'camp-x') editSheet(me, (sh) => { sh.camp.x = t.checked ? 1 : 0; if (!sh.camp.x && sh.camp.a > 2) sh.camp.a = 2; });
    else if (a === 'adv-bit') editSheet(me, (sh) => { const i = Number(t.dataset.i), bit = Number(t.dataset.b); sh.adv[i] = t.checked ? (sh.adv[i] | bit) : (sh.adv[i] & ~bit); });
    else if (a === 'adv-luck') {
      const m = meChar(), i = Number(t.dataset.i); if (!m || !t.checked) { render(); return; }
      if (editSheet(me, (sh) => { sh.adv[i] |= 4; })) editMine({ luck: Math.min(6, num(m.luck, 0, 6, 1) + 1) });
    }
    else if (a === 'rd-cat') { rideUi.c = Number(t.value) || 0; render(); }
    else if (a === 'rd-pick') { const ri = t.value === '' ? null : window.RIDES[clampN(rideUi.c, 0, window.RIDES.length - 1)][1][Number(t.value)]; if (ri) { editSheet(me, (sh) => { sh.rd = { n: ri[0], t: ri[1], sp: ri[2], am: 0, fl: 0, ex: 0 }; }); pubRide(); } }
    else if (a === 'rd-name') { editSheet(me, (sh) => { sh.rd.n = t.value.trim().slice(0, 30); }); pubRide(); }
    else if (a === 'seat-ride') { seatUi.o = t.value; const mm = meChar(); if (!t.value) editMine({ st: null }); else if (mm && mm.st && mm.st.o !== t.value) editMine({ st: null }); else render(); }
  });
  panel.addEventListener('input', (e) => { if (e.target && e.target.id === 'xTxt') expUi.x = e.target.value; });


  /* ===== Experiences, Camp and Conditions, Advancement, and the ride (Adventure book pp. 224-233, Core book pp. 104-107) ===== */
  let expUi = { t: 'a', x: '' }, campMsg = '';
  const EXPT = { a: ['Achievement', 'I survived the sandstorm'], s: ['Scar', 'I could not save him'], b: ['Bond', 'I can rely on Raymond'], r: ['Reputation', 'They know I never cooperate'] };
  const condsOf = (m) => (Array.isArray(m.cond) ? m.cond : []);
  function expBlock(m) {
    const sh = sheetOf(m.slug), can = canSheet(m.slug), due = !!(m.dr && m.dr.f && !m.dr.s);
    const rows = sh.exp.map((e, i) => `<div class="tb-xp"><span class="tb-xt tb-xt-${e.t}">${EXPT[e.t][0]}</span><span class="tb-xx ${e.u ? 'used' : ''}">${esc(e.x)}</span>${can ? `<button type="button" class="tb-mini" data-a="x-use" data-i="${i}" title="Each Experience can be called into play once per Session">${e.u ? 'used' : 'use'}</button><button type="button" class="tb-link" data-a="x-del" data-i="${i}" aria-label="Delete this Experience">\u2715</button>` : (e.u ? '<em class="tb-dim">used</em>' : '')}</div>`).join('');
    const tip = `<p>An Experience is a short sentence about something that changed you. There are four kinds: an <b>Achievement</b> (a lesson learned, something great done), a <b>Scar</b> (you suffered or were let down), a <b>Bond</b> (a friend, lover or rival) and a <b>Reputation</b> (people have heard about you).</p><p>An Experience works like a small custom Feat: you or the Director can call it into play for Help or Hindrance, but only once per Session, when it fits well. Usually Achievements help and Scars hinder, but not always. At the end of a Shot the Director can ask you to erase or change one that no longer fits.</p><p>Ask yourself at the end of a Shot: did I face a fear, get close to someone, learn something, risk not making it, deal with my past, or spark anger or gratitude? If yes, talk to the Director. Anyone who is Left for Dead and comes back always gets a Scar connected to it.</p>${bookRef('Adventure book, pp. 230\u2013233')}`;
    const add = can && sh.exp.length < 8 ? `<div class="tb-rrrow wrap"><select data-a="x-t" aria-label="What kind of Experience">${['a', 's', 'b', 'r'].map((k) => `<option value="${k}" ${k === expUi.t ? 'selected' : ''}>${EXPT[k][0]}</option>`).join('')}</select></div><input class="tb-in" id="xTxt" maxlength="80" placeholder="${esc(EXPT[expUi.t][1])}" value="${esc(expUi.x)}"><div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="x-add">Add</button>${sh.exp.some((e) => e.u) ? '<button type="button" class="tb-link" data-a="x-new">A new Session starts</button>' : ''}</div>` : '';
    const body = `${due ? `<div class="tb-warn">You were Left for Dead. If you come back into the action you always suffer a Scar connected to your demise.${can ? ' <button type="button" class="tb-link" data-a="x-scar">Write the Scar</button>' : ''}</div>` : ''}${rows || '<div class="tb-dim">None yet. Your first one is usually earned in the first Shot or two.</div>'}${add}${tipRow('exp', 'What are Experiences?', tip)}${sheetMsg && can ? `<div class="tb-note tb-err">${esc(sheetMsg)}</div>` : ''}`;
    return fold('exp', 'Experiences', sh.exp.length ? `${sh.exp.length} noted` : 'none yet', body, false, due && can);
  }

  const CONDREM = {
    Tired: ['Eat a hot meal and get some good sleep.'],
    Hurt: ['Medical care, or at Camp a friend uses an action: Focus + Heal, Critical Success. Treating yourself is at \u22121.', 1],
    Nervous: ['At Camp, use an action to relax, enjoy a hobby or indulge a bit.'],
    'Like a Fool': ['Prove your worth or earn someone\u2019s respect, or at Camp a friend uses an action: Smooth + Heal, Critical Success.', 1],
    Distracted: ['Spend 2 Luck on any Focus roll, or at Camp use an action to do absolutely nothing and clear your mind.', 0, 'luck'],
    Scared: ['Face the subject of your fear and win, or at Camp use an action to confide in a friend, who uses an action to listen.'],
    Broken: ['A couple of days in hospital, or at Camp a friend uses an action: Focus + Heal, Extreme Success.', 1],
    Relaxed: ['Lost when you would next suffer a Condition, or at the start of your next Camp.', 0, 'free'],
    Poisoned: ['The right antidote: at Camp you or a friend uses an action: Focus + Heal, Critical Success, with the tools.', 1],
    Stunned: ['At Camp, use an action to do nothing at all and let your senses settle.'],
    Frozen: ['At Camp, use an action to get warm by a fire or under heavy blankets.'],
    Weak: ['A day of complete rest and a warm meal, or at Camp a friend cooks for you: Smooth + Heal, Critical Success. Cooking for yourself is at \u22121.', 1]
  };
  function campBlock(m) {
    const sh = sheetOf(m.slug), can = canSheet(m.slug), c = sh.camp, held = condsOf(m), allowed = 2 + (c.x ? 1 : 0), luck = num(m.luck, 0, 6, 1), spot = spotOf(m);
    let pips = ''; for (let i = 1; i <= allowed; i++) pips += can ? `<button type="button" class="tb-pip lg ${i <= c.a ? 'on' : ''}" data-a="camp-a" data-n="${i}" aria-label="Camp action ${i}"></button>` : `<span class="tb-pip lg ${i <= c.a ? 'on' : ''}"></span>`;
    const rows = held.map((n) => {
      const r = CONDREM[n] || ['Ask the Director how this one is removed.'], failed = c.fl.includes(n), full = c.rm >= 2;
      const note = r[2] === 'free' ? '' : failed ? '<em class="tb-dim">Tried and failed today: try again tomorrow.</em>' : full ? '<em class="tb-dim">Two Conditions already removed today.</em>' : '';
      const btns = can ? `<div class="tb-gbtns">${r[2] === 'free' ? `<button type="button" class="tb-mini" data-a="cd-free" data-c="${esc(n)}">Remove ${esc(n)}</button>`
        : `<button type="button" class="tb-mini" data-a="cd-done" data-c="${esc(n)}" ${failed || full ? 'disabled' : ''}>It worked: remove it</button><button type="button" class="tb-mini" data-a="cd-fail" data-c="${esc(n)}" ${failed || full ? 'disabled' : ''}>It failed</button>${r[2] === 'luck' ? `<button type="button" class="tb-mini" data-a="cd-luck" data-c="${esc(n)}" ${luck < 2 || full ? 'disabled' : ''}>Spend 2 Luck</button>` : ''}<button type="button" class="tb-mini" data-a="cd-spot" data-c="${esc(n)}" ${spot < 1 ? 'disabled' : ''}>Use a Spotlight</button>`}</div>` : '';
      return `<div class="tb-gi"><div class="tb-gn"><b>${esc(n)}</b><em>${esc(r[0])}</em></div>${note}${btns}</div>`;
    }).join('');
    const tip = `<p>You can set up Camp once per Session, somewhere safe. Everyone recovers all lost Grit. Each Adventurer then takes <b>2 actions</b> from: Investigate, Heal, Fix, Comfort, Resources, Explore, Advice or Job. The group can agree to extend Camp: everyone gains one more action, but <b>the Heat rises by 1</b>, so tell the Director.</p><p>You can remove up to <b>2 Conditions each day</b>. If an attempt fails, you cannot try that same Condition again until another day has passed. A Spotlight removes a Condition of any kind, even Broken (then flip a coin: tails and it comes back). Relaxed ends at your next Camp or the next time you would suffer a Condition.</p>${bookRef('Adventure book, pp. 97\u2013101 and 224\u2013227')}`;
    const body = `${lab('Camp actions', can ? `<span class="tb-pips">${pips}</span>` : `${c.a} of ${allowed}`)}
      ${can ? `<div class="tb-rrrow"><label><input type="checkbox" data-a="camp-x" ${c.x ? 'checked' : ''}> Camp extended (+1 action, Heat +1: tell the Director)</label></div><div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="camp-new">A new Camp</button><button type="button" class="tb-dirbtn tb-alt" data-a="camp-day">A new day</button></div>` : ''}
      ${lab('Conditions removed today', `${c.rm} of 2`)}
      ${rows || '<div class="tb-dim">You have no Conditions.</div>'}${campMsg ? `<div class="tb-note">${esc(campMsg)}</div>` : ''}${tipRow('camp', 'How Camp and healing work', tip)}`;
    return fold('camp', 'Camp and healing', `${c.rm} of 2 removed today`, body, false);
  }

  function advBlock(m) {
    const sh = sheetOf(m.slug), can = canSheet(m.slug), done = sh.adv.filter((b) => b === 7).length;
    const bits = [[1, '2 Skill Points placed'], [2, '1 Feat chosen'], [4, '+1 Luck taken']];
    const rows = sh.adv.map((b, i) => `<div class="tb-adv"><b>Advancement ${i + 1}</b>${bits.map(([bit, l]) => can ? `<label><input type="checkbox" data-a="adv-${bit === 4 ? 'luck' : 'bit'}" data-i="${i}" data-b="${bit}" ${b & bit ? 'checked' : ''}${bit === 4 && b & bit ? ' disabled' : ''}> ${l}</label>` : `<span class="tb-advs ${b & bit ? 'on' : ''}">${b & bit ? '\u2713' : '\u25cb'} ${l}</span>`).join('')}</div>`).join('');
    const tip = `<p>When you Advance you gain <b>2 Skill Points</b> to place freely, <b>1 Feat</b> of your choice from any Role or Trope, and <b>1 Luck</b>. You Advance after a Point of No Return and before the Moment of Truth, up to <b>3 times</b> in all (6 Skill Points and 3 Feats).</p><p>Once you have Advanced 3 times, at the next Point of No Return or Moment of Truth you can reassign 2 Skill Points and/or swap one Feat. If you do neither, you gain 1 more Luck.</p>${bookRef('Adventure book, pp. 228\u2013229')}`;
    return fold('adv', 'Advancement', `${done} of 3`, `${rows}${can ? '<div class="tb-note">Ticking \u201c+1 Luck taken\u201d adds the Luck to you now.</div>' : ''}${tipRow('adv', 'When and how do I Advance?', tip)}`, false);
  }

  const RIDET = [['b', 'Bike'], ['c', 'Car'], ['n', 'Nautical'], ['f', 'Flying'], ['a', 'Armored']];
  const rideUi = { c: 0 };
  const gunsHtml = (n) => window.rideGuns(n).map((g) => `<div class="tb-note"><b>${esc(g[0])}</b> (built in): ${esc(g[1])}.</div>`).join('');
  function ridePickHtml(r) {
    const rc = clampN(rideUi.c, 0, window.RIDES.length - 1), cat = window.RIDES[rc], cur = window.rideByName(r.n);
    return `<div class="tb-lab"><span>Pick a ride from the list</span></div><div class="tb-rrrow"><select class="tb-in" data-a="rd-cat" aria-label="Kind of ride">${window.RIDES.map((x, i) => `<option value="${i}" ${i === rc ? 'selected' : ''}>${esc(x[0])}</option>`).join('')}</select>
      <select class="tb-in" data-a="rd-pick" aria-label="Make and model"><option value="">Make and model\u2026</option>${cat[1].map((x, i) => `<option value="${i}">${esc(x[0])} (Speed ${x[2]}, top ${x[3]})</option>`).join('')}</select></div>`;
  }
  /* Crew positions: which ride you are in and the seat you hold. The ride's name and type are shared on the board (m.rn, m.rt), and your seat is m.st = {o: whose ride, s: seat}. */
  const seatUi = { o: '' }, seatPick = { v: '', s: '' };
  const firstName = (m) => String((m && m.name) || '').split(' ')[0] || 'someone';
  function rideOfSlug(slug) {
    const v = (Array.isArray(state && state.vehicles) ? state.vehicles : []).find((x) => x && x.id === slug); if (v) return { n: v.r || '', t: v.t || '' };
    const m = partyOf(state).find((x) => x.slug === slug); if (!m) return null;
    if (slug === me && sheets[slug]) { const r = sheetOf(slug).rd; if (r.n || r.t) return { n: r.n, t: r.t }; }
    return m.rn || m.rt ? { n: m.rn || '', t: m.rt || '' } : null;
  }
  const vehicles = () => window.vehList(partyOf(state), state && state.vehicles, rideOfSlug);
  const npcTxt = (nm) => { const t = String(nm || 'N').trim(), d = t.match(/\d+$/); return (t.charAt(0) || 'N').toUpperCase() + (d ? d[0] : ''); };
  const vehWho = (id, lb) => partyOf(state).filter((x) => x.st && x.st.o === id && x.st.s === lb).map((x) => { const c = chars.find((y) => y.slug === x.slug) || {}; return { name: x.name || x.slug, first: firstName(x), img: c.portrait || '', slug: x.slug }; })
    .concat((Array.isArray(state && state.npcs) ? state.npcs : []).filter((n) => n && n.st && n.st.o === id && n.st.s === lb).map((n) => ({ name: String(n.name || 'NPC'), first: String(n.name || 'NPC'), img: '', slug: '', txt: npcTxt(n.name) })));
  /* The dice an occupant would roll for Attribute + Skill (with their Conditions), or null when their sheet is not known */
  function seatPool(slug, att, sk) {
    const st = stats[slug], m = partyOf(state).find((x) => x.slug === slug); if (!st || !m) return null;
    return clampN((st.a[att] || 0) + (st.s[sk] || 0) - condPenalty(m, att).n, 2, 9);
  }
  function vehPicFor(id, mineSeat, tap) {
    const r = rideOfSlug(id) || {};
    const picked = seatPick.v === id ? seatPick.s : '';
    const sel = picked || (tap ? mineSeat : '');
    const seats = window.rideSeats(r.n, r.t);
    return window.vehPic({
      vid: id, name: r.n, types: r.t, who: (lb) => vehWho(id, lb), mine: mineSeat, tap: tap ? 'seat-take' : '', info: 'seat-info', sel,
      panel: (lb, i, who) => {
        const mineHere = !!who.length && who[0].slug === me && tabSel === me && tap;
        return window.seatPanel({ vid: id, label: lb, i, types: r.t, who, pool: (a, k) => seatPool(who[0].slug, a, k), roll: mineHere ? 'seat-roll' : '', mine: who.length && who[0].slug === me && !mineHere ? 'seat-mine' : '', close: picked ? 'seat-info' : '' });
      }
    });
  }
  function pubRide() {
    const m = meChar(); if (!m || !state || !state.playerEdit || !sheets[me]) return;
    const r = sheetOf(me).rd;
    if ((m.rn || '') !== r.n || (m.rt || '') !== r.t) editMine({ rn: r.n, rt: r.t });
  }
  function seatBlock(m) {
    const mine = canSheet(m.slug), party = partyOf(state);
    if (mine) setTimeout(pubRide, 0);
    const list = vehicles(), byId = (id) => list.find((x) => x.id === id);
    const st = m.st && byId(m.st.o) ? m.st : null;
    if (mine && st && !seatUi.o) seatUi.o = st.o;
    const where = (o) => (byId(o) || { label: 'a ride' }).label;
    const sum = st ? `${esc(st.s)}, ${esc(where(st.o))}` : 'not in a ride';
    let body = '';
    const sel = mine ? (byId(seatUi.o) ? seatUi.o : '') : (st ? st.o : '');
    if (mine) {
      body += `<div class="tb-lab"><span>Which ride are you in?</span></div><select class="tb-in" data-a="seat-ride" aria-label="Which ride are you in?"><option value="">Not in a ride</option>${list.map((x) => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.id === me ? (x.n || 'A ride') + ' (yours)' : x.label)}</option>`).join('')}</select>`;
      if (!list.length) body += '<div class="tb-note">Nobody has named a ride yet. Name yours in the Ride section above and it shows up here for everyone.</div>';
    }
    if (sel) {
      const r = rideOfSlug(sel) || {}, seats = window.rideSeats(r.n, r.t);
      const mineHere = st && st.o === sel ? st.s : '';
      const myCh = chars.find((y) => y.slug === m.slug) || {};
      body += `<div class="tb-lab"><span>${esc(where(sel))}</span><span>${seats.length} seat${seats.length === 1 ? '' : 's'}</span></div>${mine ? window.vehTray([{ id: m.slug, name: m.name || m.slug, img: myCh.portrait || '', on: !!mineHere }]) : ''}${vehPicFor(sel, mineHere, mine)}`;
      if (mineHere) body += '<div class="tb-note">Tap any seat or its name to see what that seat can do.</div>';
      else if (mine) body += '<div class="tb-note">Drag your portrait onto a free seat, or tap the seat. Tap your own portrait on the picture to leave it. The Director sees where everyone is.</div>';
      if (mine && mineHere) body += '<div class="tb-gbtns"><button type="button" class="tb-mini" data-a="seat-out">I have got out of the ride</button></div>';
    } else if (!mine) body += '<div class="tb-note">Not in a ride at the moment.</div>';
    body += tipRow('seats', 'Who sits where?', `<p>Each ride has seats, and seat 1 is the seat that steers. Say where you want to be before the chase starts, then tap a seat on the picture so everyone sees your portrait there. A ride with more people than seats needs a second ride: ask the Director to add one. Gunner seats come with the ride\u2019s guns. Every other seat is a passenger who can still Help the driver, Navigate, Fix or Stunt, as the Help card says.</p><p>This is a planning aid. The books have no seating rules, so the Director may ask you to swap seats mid-chase.</p>`);
    return fold('seat', 'Seat in a ride', sum, body, false);
  }
  function vehiclesBlock(s) {
    const list = vehicles().filter((v) => partyOf(s).some((x) => x.st && x.st.o === v.id) || !v.own);
    if (!list.length) return '';
    return `<div class="tb-sec">${lab('Who is riding in what', list.length + (list.length === 1 ? ' ride' : ' rides'))}${list.map((v) => `<div class="tb-lab"><span>${esc(v.label)}</span></div>${vehPicFor(v.id, '', false)}`).join('')}</div>`;
  }
  function rideBlock(m) {
    const sh = sheetOf(m.slug), can = canSheet(m.slug), r = sh.rd, armored = r.t.includes('a'), max = armored ? 6 : 3;
    const old = (sh.on.find((x) => x.k === 'r') || {}).n || '', name = r.n || old;
    let sh6 = ''; for (let i = 1; i <= max; i++) sh6 += can ? `<button type="button" class="tb-shield ${i <= r.fl ? 'on' : ''} ${i > 3 ? 'plate' : ''}" data-a="rd-fl" data-n="${i}" aria-label="Armor shield ${i}"></button>` : `<span class="tb-shield ${i <= r.fl ? 'on' : ''} ${i > 3 ? 'plate' : ''}"></span>`;
    const hasRide = !!(name || r.t || r.fl || r.ex);
    const uncommon = /[nfa]/.test(r.t) ? '<div class="tb-note">Nautical, flying and armored rides are uncommon: driving one is at \u22121 unless you have the right Feat (Proven Driver, or Military Background for armored). Aces ignore it.</div>' : '';
    const state2 = r.ex ? '<div class="tb-warn">The ride exploded spectacularly. Everyone still on board loses 6 Grit.</div>' : (r.fl >= max ? '<div class="tb-warn">The ride is smoking and acting up. The next time it would lose Armor, it explodes and everyone aboard loses 6 Grit.</div>' : '');
    const tip = `<p>Speed is 1, 2 or 3 (0 for a real junker) and is the Speed you start a Chase with. A ride has <b>3 Armor</b> shields (6 if armored). Fill one whenever it loses Armor, from the left. With all shields full it starts to smoke; the next time it would lose Armor it <b>explodes</b>, and everyone still on board loses <b>6 Grit</b>.</p><p>To repair it you need peace and quiet, for example a Focus + Fix roll at Camp: a Critical Success recovers 1 Armor, an Extreme 2, an Impossible all of it. Common rides (bikes, cars, Speed 1 boats) cost 3$; faster or rarer ones you have to steal or earn.</p>${bookRef('Core book, pp. 104\u2013107')}`;
    const ri = window.rideByName(r.n);
    const body = `${can ? ridePickHtml(r) : ''}${can ? `<input class="tb-in" data-a="rd-name" maxlength="30" placeholder="Name your ride" value="${esc(r.n)}" aria-label="Ride name">` : `<div class="tb-gn"><b>${esc(name || 'No ride')}</b></div>`}
      <div class="tb-chips">${RIDET.map(([k, l]) => can ? `<button type="button" class="tb-chip ${r.t.includes(k) ? 'on' : ''}" data-a="rd-t" data-k="${k}" aria-pressed="${r.t.includes(k)}">${l}</button>` : (r.t.includes(k) ? `<span class="tb-chip on">${l}</span>` : '')).join('')}</div>
      ${lab('Speed', can ? `<span class="tb-stepper"><button type="button" class="tb-step" data-a="rd-sp" data-d="-1" aria-label="Speed down">\u2212</button><b>${r.sp}</b><button type="button" class="tb-step" data-a="rd-sp" data-d="1" aria-label="Speed up">+</button></span>` : String(r.sp))}
      ${ri ? `<div class="tb-note">Top Speed in a chase: ${ri[3]}.${ri[4] ? ' ' + esc(ri[4]) + '.' : ''}</div>` : ''}${gunsHtml(r.n)}
      ${lab('Armor', `${max - r.fl} of ${max} left`)}<div class="tb-shields">${sh6}</div>${state2}
      ${can ? `<div class="tb-gbtns"><button type="button" class="tb-mini" data-a="rd-hit" ${r.ex ? 'disabled' : ''}>Ride loses 1 Armor</button><button type="button" class="tb-mini" data-a="rd-fix" data-n="1" ${r.ex || !r.fl ? 'disabled' : ''}>Repaired: Critical (+1)</button><button type="button" class="tb-mini" data-a="rd-fix" data-n="2" ${r.ex || !r.fl ? 'disabled' : ''}>Extreme (+2)</button><button type="button" class="tb-mini" data-a="rd-fix" data-n="9" ${r.ex || !r.fl ? 'disabled' : ''}>Impossible (all)</button>${r.ex || r.fl ? '<button type="button" class="tb-mini" data-a="rd-new">A new ride</button>' : ''}</div>` : ''}
      ${uncommon}${tipRow('ride', 'How rides work', tip)}${tipRow('rideglos', 'What the Armor and gun words mean', window.rideGlossHtml(esc))}`;
    return fold('ride', 'Ride', hasRide ? `${esc(name || 'ride')} \u00b7 Speed ${r.sp}${r.ex ? ' \u00b7 wrecked' : ''}` : 'none', body, false);
  }

  function characterBlock(s, m) {
    const ch = chars.find((c) => c.slug === m.slug) || {};
    const mine = !!s.playerEdit && me === m.slug;
    const grit = num(m.grit, 0, 12, 0), luck = num(m.luck, 0, 6, 1), bul = num(m.bul, 1, 6, 1), held = Array.isArray(m.cond) ? m.cond : [];
    let g = '';
    for (let i = 1; i <= 12; i++) {
      const cls = `tb-pip lg ${i <= grit ? 'on' : ''} ${i === 8 ? 'bad' : ''} ${i === 12 ? 'hotbox' : ''}`;
      g += mine ? `<button type="button" class="${cls}" data-a="grit" data-n="${i}" aria-label="Grit box ${i}${i === 8 ? ' (Bad Box)' : i === 12 ? ' (Hot Box)' : ''}"></button>` : `<span class="${cls}"></span>`;
    }
    const chips = mine
      ? CONDS.map((x) => `<button type="button" class="tb-chip ${held.includes(x) ? 'on' : ''}" data-a="cond" data-c="${esc(x)}" aria-pressed="${held.includes(x)}">${esc(x)}</button>`).join('')
      : (held.length ? held.map((x) => `<span class="tb-chip on">${esc(x)}</span>`).join('') : '<span class="tb-dim">No Conditions.</span>');
    const head = `<div class="tb-char">${ch.portrait ? `<img src="${esc(ch.portrait)}" alt="${esc(ch.name || m.name)}">` : ''}<div><div class="tb-cname">${esc(ch.name || m.name || m.slug)}</div><div class="tb-crole">${esc([ch.role, ch.tagline].filter(Boolean).join(' \u00b7 '))}</div></div></div>`;
    const isMe = me === m.slug;
    const whoTip = s.playerEdit ? 'Tap a Grit box to set how many are marked; tap it again to take one back. Luck, the Spotlight, Conditions, Cash and gear are yours to change too.' : 'The Director marks Grit, Luck and Conditions for now. They may let you tick your own later.';
    const who = isMe
      ? `<div class="tb-note">You are playing ${esc(m.name || ch.name)}. ${tipBtn('who')} <button type="button" class="tb-link" data-a="notme">Not me</button></div>${tipBody('who', whoTip)}`
      : `<div class="tb-me"><button type="button" class="tb-dirbtn" data-a="me" data-s="${esc(m.slug)}">I am playing ${esc(m.name || ch.name)}</button>${s.playerEdit ? '' : ' ' + tipBtn('who')}</div>${s.playerEdit ? '' : tipBody('who', 'The Director marks Grit, Luck and Conditions for now. Choosing your character lets you read your telegrams and send your own.')}`;
    const sheet = ch.sheet ? `<div class="tb-note"><a href="${esc(ch.sheet)}" target="_blank" rel="noopener">Open ${esc(m.name || ch.name)}\u2019s character sheet (PDF)</a></div>` : '';
    const gritTip = `<p>Gold edge: the Bad Box (a Condition). Red edge: the Hot Box (2 Luck, and the next failed Dangerous Roll sends you to the Death Roulette).</p>${HELP.grit[1]}${RR(HELP_RULES.grit)}`;
    const urgent = !!(m.dr && m.dr.f && !m.dr.s);
    const roulette = fold('roulette', 'Death Roulette', `${bul} of 6 Lethal Bullets`, `${cylinderBlock(m, mine, bul)}${helpRow('roulette')}`, false, urgent);
    const vitals = `<div class="tb-sec">${head}${who}
      ${lab('Grit', `${grit} of 12 marked`, 'gritbox')}${tipBody('gritbox', gritTip)}<div class="tb-pips">${g}</div>
      ${lab('Luck', mine ? `<span class="tb-stepper"><button type="button" class="tb-step" data-a="luck" data-d="-1" aria-label="Luck down">\u2212</button><b>${luck}</b><button type="button" class="tb-step" data-a="luck" data-d="1" aria-label="Luck up">+</button></span>` : '\u2726'.repeat(luck) || '0')}
      ${spotBlock(m, mine)}${coinBlock(isMe)}
      ${lab('Conditions', '')}<div class="tb-chips">${chips}</div>${saveMsg ? `<div class="tb-note tb-err">${esc(saveMsg)}</div>` : ''}
      ${keyBlock(m, isMe, mine)}${sheet}</div>`;
    const tb = tourBlock(m, isMe);
    if (tour && isMe && tb) return `${head}${tb}`;
    return `${vitals}${tb}${rollerBlock(m, mine)}${gearBlock(m, isMe)}${statsBlock(m, isMe)}${customBlock(m, isMe)}${featsBlock(m)}${expBlock(m)}${isMe ? campBlock(m) : ''}${advBlock(m)}${rideBlock(m)}${seatBlock(m)}${roulette}${isMe ? noticeBlock(s, true) : ''}${isMe ? recBlock() : ''}${telegramBlock(m, ch, isMe)}`;
  }
  function cylinderBlock(m, mine, bul) {
    return `<div class="tb-cylwrap">${cylinder(bul, m.dr)}</div>${rouletteNote(m)}${mine ? `<div class="tb-rollrow"><button type="button" class="tb-dirbtn" data-a="roll">Roll the Death Roulette</button><span class="tb-note">or tap the number you rolled on your own die:</span>${m.dr && m.dr.f && !m.dr.s ? '<button type="button" class="tb-dirbtn" data-a="spot">A friend spends a Spotlight to save me</button>' : ''}<span class="tb-nums">${[1,2,3,4,5,6].map((n) => `<button type="button" class="tb-step" data-a="rolled" data-n="${n}" aria-label="I rolled a ${n}">${n}</button>`).join('')}</span></div>` : ''}`;
  }

  /* ===== messages with the Director: one thread per character, kept on the board's own server ===== */
  const seenKey = () => 'tbSeenMsg_' + me;
  const lastMsgId = () => { const a = thread.msgs.filter((x) => x.f === 'd'); return a.length ? a[a.length - 1].id : ''; };
  const unread = () => !!(me && threadFor === me && lastMsgId() && lastMsgId() !== (function () { try { return localStorage.getItem(seenKey()) || ''; } catch (e) { return ''; } })());
  const markRead = () => { if (me && threadFor === me && lastMsgId()) { try { localStorage.setItem(seenKey(), lastMsgId()); } catch (e) {} } };
  /* quiet receipts for the Director's ready check: the last Director message this player opened, and whether they ticked "happy to be recorded" tonight (a tick lasts one session) */
  let sentMark = '';
  function sendMark(extra) {
    if (!cfg || !cfg.url || !me || me === DIRME) return;
    fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', mark: Object.assign({ slug: me }, extra) }) }).catch(() => {});
  }
  function syncMark() {      // once per change
    if (!me || me === DIRME) return;
    let seen = ''; try { seen = localStorage.getItem(seenKey()) || ''; } catch (e) {}
    const sig = me + '|' + seen; if (sig === sentMark) return; sentMark = sig;
    if (seen) sendMark({ rd: seen });
  }
  /* the Director's recording question: ask is its id (empty when none is open), mine is this player's own answer to it: y, n or empty */
  let askId = '', askMine = '', askLater = '';
  const askOpen = () => !!askId && !!me && me !== DIRME;
  const askWords = { y: 'Yes, I am happy for it to be recorded.', n: 'No, I would rather it was not recorded.' };
  const recBlock = () => !askOpen() ? '' : `<div class="tb-sec"><div class="tb-lab"><span>Recording tonight</span></div><div class="tb-note">${askMine ? 'You answered: <b>' + esc(askMine === 'y' ? 'Yes' : 'No') + '</b>. You can change it while the question is open.' : 'The Director would like to record tonight\u2019s session. Are you happy for that?'}</div><div class="tb-codebtns"><button type="button" class="tb-dirbtn" data-a="rec" data-v="y" ${askMine === 'y' ? 'aria-pressed="true"' : ''}>Yes</button><button type="button" data-a="rec" data-v="n" ${askMine === 'n' ? 'aria-pressed="true"' : ''}>No</button></div></div>`;
  function answerAsk(v) {
    if (!askOpen() || (v !== 'y' && v !== 'n')) return;
    askMine = v; sendMark({ aq: askId, a: v }); showAsk(); if (panelOpen && !typing()) render();
  }
  function showAsk() {      // the pop-up: shown while a question is open and this player has not answered it
    let d = document.getElementById('tbAsk');
    const want = askOpen() && !askMine && askLater !== askId;
    if (!want) { if (d) d.remove(); return; }
    if (d) return;
    d = document.createElement('div'); d.id = 'tbAsk'; d.className = 'tb-ask'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'tbAskT');
    d.innerHTML = `<div class="tb-ask-box"><div class="tb-ask-k">A question from the Director</div><div id="tbAskT" class="tb-ask-q">Are you happy for tonight\u2019s session to be recorded?</div><div class="tb-ask-b"><button type="button" class="tb-dirbtn" data-v="y">Yes</button><button type="button" class="tb-dirbtn tb-no" data-v="n">No</button></div><button type="button" class="tb-ask-l" data-v="later">Answer in a moment</button><div class="tb-note">Only the Director sees your answer, and only as Yes or No.</div></div>`;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v === 'later') { askLater = askId; showAsk(); } else answerAsk(b.dataset.v);
    });
    document.body.appendChild(d);
    const f = d.querySelector('button'); if (f) try { f.focus(); } catch (x) {}
  }
  const hm = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  function threadHtml() {
    if (!thread.msgs.length) return '<div class="tb-note">Nothing on the wire yet.</div>';
    return `<ul class="tb-thread" id="tbThread">${thread.msgs.map((x) => `<li class="${x.f === 'd' ? 'd' : 'p'}"><span class="tb-nt-t">${esc(hm(x.t))}</span><span><b>${x.f === 'd' ? (x.party ? 'FROM THE DIRECTOR, TO ALL' : 'FROM THE DIRECTOR') : 'YOU'}</b><br>${esc(telegramize(String(x.x || '').slice(0, 500)))}</span></li>`).join('')}</ul>`;
  }
  function telegramBlock(m, ch, isMe) {
    const nm = ch.name || m.name || m.slug;
    if (!isMe) return `<div class="tb-sec"><div class="tb-note">\u2709 Press \u201cI am playing ${esc(m.name || nm)}\u201d above to write to the Director as ${esc(m.name || nm)} and read the replies.</div></div>`;
    const on = !!thread.msgOn;
    return `<div class="tb-sec tb-tgform"><div class="tb-lab"><span>\u2709 Messages with the Director</span></div>
      <div class="tb-note">Writing as <b>${esc(String(m.name || nm).toUpperCase())}</b>. ${tipBtn('tg')}</div>${tipBody('tg', 'Only the Director replies here. Messages sit on the table board\u2019s own server, tucked away rather than secret.')}
      ${threadHtml()}
      ${on ? `<textarea id="tgText" class="tb-in" rows="3" maxlength="500" placeholder="Write your message. Every full stop will be sent as STOP.">${esc(tgDraft)}</textarea>
      <div class="tb-tgpre"><span class="tb-lab"><span>As wired</span></span><pre id="tgPre">${esc(telegramize(tgDraft) || '\u2026')}</pre></div>
      <div class="tb-tgrow"><button type="button" class="tb-dirbtn" data-a="tg-send" ${tgBusy ? 'disabled' : ''}>${tgBusy ? 'SENDING\u2026' : 'SEND TELEGRAM'}</button></div>` : '<div class="tb-note">The Director has not switched messages on yet. They will tell you when.</div>'}
      <div class="tb-note ${/^SENT/.test(tgMsg) ? '' : 'tb-err'}" role="status" id="tgMsg">${esc(tgMsg)}</div></div>`;
  }
  /* a board open in an ordinary browser tab says hello too (the extension does its own), so the Director can see who is set up */
  let lastHello = 0;
  function sayHello() {
    if (!me || !cfg || window.parent !== window || Date.now() - lastHello < 120000) return;
    lastHello = Date.now();
    let iid = ''; try { iid = localStorage.getItem('tbIid') || ''; if (iid.length < 8) { iid = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('tbIid', iid); } } catch (e) { return; }
    fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', hello: { iid, slug: me, ext: false, v: '', strip: false } }) }).catch(() => {});
  }
  async function loadThread() {
    sayHello();
    if (!me || me === DIRME || !cfg) return false;
    try {
      const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + '&thread=' + encodeURIComponent(me) + '&_=' + Date.now();
      const j = await (await fetch(u)).json();
      if (!j || !j.ok) return false;
      const before = JSON.stringify(thread.msgs.map((x) => x.id)) + thread.msgOn + threadFor;
      thread = { msgs: Array.isArray(j.msgs) ? j.msgs : [], msgOn: !!j.msgOn }; threadFor = me;
      return before !== JSON.stringify(thread.msgs.map((x) => x.id)) + thread.msgOn + threadFor;
    } catch (e) { return false; }
  }
  async function sendTelegram() {
    const m = partyOf(state).find((x) => x.slug === me); if (!m || !cfg) return;
    const text = String(tgDraft || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, 500);
    if (!text) { tgMsg = 'The form is empty. Write your message first.'; render(); return; }
    tgBusy = true; tgMsg = ''; render();
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal, body: JSON.stringify({ key: cfg.tableWord || '', msg: { slug: me, text } }) });
      const j = await r.json();
      if (!j || !j.ok) throw new Error((j && j.error) || 'The wire would not take it.');
      tgDraft = ''; tgMsg = 'SENT.'; await loadThread();
    } catch (e) { tgMsg = e && e.name === 'AbortError' ? 'The wire went quiet. It may not have been sent; try once more.' : ((e && e.message && e.message !== 'Failed to fetch') ? e.message : 'Could not confirm it was sent. Try once more.'); }
    finally { clearTimeout(t); tgBusy = false; render(); const th = panel.querySelector('#tbThread'); if (th) th.scrollTop = th.scrollHeight; }
  }

  /* a player ticking their own character: shown at once, then sent to the board a moment later */
  async function flushEdits() {
    sendT = 0;
    const jobs = pend; pend = {};
    for (const slug of Object.keys(jobs)) {
      const m = partyOf(state).find((x) => x.slug === slug); if (!m) continue;
      try {
        const pk = pendKey[slug], px = pendX[slug] || {}; delete pendKey[slug]; delete pendX[slug];
        const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', player: { slug, grit: m.grit, luck: m.luck, bul: num(m.bul, 1, 6, 1), dr: m.dr ? { r: m.dr.r, f: m.dr.f, s: m.dr.s ? 1 : 0, q: m.dr.q } : undefined, cond: m.cond || [], spot: spotOf(m), keyTo: pk, rn: px.rn, rt: px.rt, st: px.st } }) });
        const j = await r.json();
        if (!j || !j.ok) throw new Error((j && j.error) || 'refused');
        saveMsg = ''; m.mr = j.mr; seenRev = j.rev; if (j.spot != null) serverSpot = true;
        if (j.key != null) { state.key = String(j.key); state.kv = Number(j.kv) || 0; }
      } catch (e) { saveMsg = 'That did not reach the board (' + ((e && e.message) || 'offline') + '). Try again.'; lastSave = 0; }
      render();
    }
  }
  function editChar(slug, patch) {
    const m = partyOf(state).find((x) => x.slug === slug); if (!m || !state.playerEdit) return;
    if (Object.prototype.hasOwnProperty.call(patch, 'keyTo')) { patch = Object.assign({}, patch); state.key = String(patch.keyTo || ''); state.kv = (Number(state.kv) || 0) + 1; pendKey[slug] = state.key; delete patch.keyTo; }
    ['rn', 'rt', 'st'].forEach((k) => { if (Object.prototype.hasOwnProperty.call(patch, k)) { pendX[slug] = pendX[slug] || {}; pendX[slug][k] = patch[k] === undefined ? null : patch[k]; } });
    if (Object.prototype.hasOwnProperty.call(patch, 'st') && !patch.st) { patch = Object.assign({}, patch); delete patch.st; delete m.st; }
    Object.assign(m, patch); if (patch.spot != null) keepLocalSpot(slug, patch.spot);
    pend[slug] = true; lastSave = Date.now(); saveMsg = '';
    render(); clearTimeout(sendT); sendT = setTimeout(flushEdits, 450);
    if (patch.grit != null && patch.grit >= 8) { /* the board shows the Bad and Hot Box notes under the boxes */ }
  }
  const editMine = (patch) => editChar(me, patch);

  function when(s) {
    if (!s || !s.t) return '';
    const d = new Date(s.t); if (isNaN(d)) return '';
    return 'Updated ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  let tabPosted = '';
  /* ---------- Pause: any player can ask the Director to stop the scene (Lines and Veils). One tap; the Director's screen shows a popup. ---------- */
  const pauseBtn = () => (!cfg || !cfg.url || me === DIRME ? '' : '<button type="button" class="tb-pause" data-a="pause" title="Ask the Director to stop the scene" aria-label="Stop the scene: tell the Director you would like to pause">\u23f8 Pause</button>');
  function pauseBlock() {
    const b = (a, t, c) => `<button type="button" data-a="${a}"${c ? ' class="' + c + '"' : ''}>${t}</button>`;
    let h = '';
    if (pz.st === 'sending') h = '<b>Telling the Director\u2026</b>';
    else if (pz.st === 'sent') h = `<b>The Director has been told.</b> They will stop the scene. You do not have to explain why.<div class="tb-pausebtns">${b('pause-ok', 'I am okay to carry on')}${b('pause', 'Tell them again')}${b('pause-hide', 'Close')}</div>`;
    else if (pz.st === 'okd') h = `<b>The Director knows you are okay to carry on.</b><div class="tb-pausebtns">${b('pause-hide', 'Close')}</div>`;
    else if (pz.st === 'who') h = `<b>Choose your character first.</b> Open your character\u2019s tab and say who you are, so the Director knows who is asking. Until then, just say \u201cstop\u201d out loud or in the voice call.<div class="tb-pausebtns">${b('pause-hide', 'Close')}</div>`;
    else if (pz.st === 'fail') h = `<b>That did not get through.</b> ${esc(pz.why || '')} Say \u201cstop\u201d out loud or in the voice call.<div class="tb-pausebtns">${b('pause', 'Try again')}${b('pause-hide', 'Close')}</div>`;
    return h ? `<div class="tb-sec tb-pausenote" role="status">${h}</div>` : '';
  }
  async function sendPause(kind) {
    if (!cfg || !cfg.url) return;
    if (!me || me === DIRME) { pz = { st: 'who', t: Date.now(), why: '' }; render(); return; }
    pz = { st: 'sending', t: Date.now(), why: '' }; render();
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctl.signal, body: JSON.stringify({ key: cfg.tableWord || '', mark: { slug: me, stop: kind === 'ok' ? 'ok' : 1 } }) });
      const j = await r.json();
      if (!j || !j.ok) throw new Error((j && j.error) || 'The board would not take it.');
      if (!j.stopped) throw new Error('The board\u2019s server has not been updated for this yet.');
      pz = { st: kind === 'ok' ? 'okd' : 'sent', t: Date.now(), why: '' };
    } catch (e) { pz = { st: 'fail', t: Date.now(), why: e && e.name === 'AbortError' ? 'The board went quiet.' : ((e && e.message && e.message !== 'Failed to fetch') ? e.message : 'The board could not be reached.') }; }
    finally { clearTimeout(tm); render(); }
  }
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a^="pause"]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'pause') sendPause('stop'); else if (a === 'pause-ok') sendPause('ok'); else if (a === 'pause-hide') { pz = { st: '', t: 0, why: '' }; render(); }
  });

  function render() {
    if (mode === 'code') return;
    if (rl.busy || rr.busy || flipping) { rl.dirty = true; return; }
    if (tabSel !== tabPosted) { tabPosted = tabSel; try { if (window.parent !== window) window.parent.postMessage({ type: 'tb-tab', slug: tabSel }, '*'); } catch (e) {} }
    if (!state) { panel.innerHTML = `<div class="tb-head"><span>The table board</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div><div class="tb-note ${failed ? 'tb-err' : ''}">${failed ? 'The board could not be reached. Trying again.' : 'Reading the board\u2026'}</div>`; return; }
    const mem = partyOf(state).find((x) => x.slug === tabSel);
    if (tabSel !== 'table' && !mem) tabSel = 'table';
    if (mem && mem.slug === me && panelOpen) markRead();
    syncMark();
    if (WIDE) { renderWide(); return; }
    const strip = (!mem && unread()) ? `<div class="tb-sec tb-msgstrip"><button type="button" class="tb-dirbtn" data-tab="${esc(me)}" data-a="gomsg">\u2709 A message from the Director</button></div>` : '';
    const content = phaseBanner(state) + (mem ? characterBlock(state, mem) : `${strip}${noticeBlock(state)}${whereBlock(state)}${heatBlock(state)}${chaseBlock(state.chase)}${chaseBlock(state.chase2)}${journalBlock(state)}${partyBlock(state)}${vehiclesBlock(state)}`);
    panel.innerHTML = `<div class="tb-head"><span>The table board</span><span class="tb-headr"><span class="tb-pops"><a class="tb-widebtn" href="wide.html" target="tbw-all" title="Open the whole board spread across a big screen, or across several windows">Wide view \u2922</a></span>${pauseBtn()}<button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></span></div>${pauseBlock()}
      <div class="tb-split">${tabsBar(state)}<div class="tb-main">${content}</div></div>
      <div class="tb-foot"><span class="${failed ? 'tb-err' : ''}">${failed ? 'Connection lost. Showing the last news.' : esc(when(state))}</span><button type="button" data-a="refresh">refresh</button></div>
      <div class="tb-dirbar"><button type="button" class="tb-dirbtn" data-a="director">Director</button></div>`;
  }

  /* ===== wide.html: the same board, spread out. Three columns: the table (Heat, chase, notices, party), the player's own page, and the player's dossier.
     ?view=table, ?view=me or ?view=dossier (or a mix, like ?view=table,me) shows only those, so each can sit in its own window on its own screen.
     The chosen character is kept in this browser, so every window shows the same player. ===== */
  const dossier = {};      // slug -> { b: backstory text, a: assessment text } once read
  const dossierBusy = {};
  function loadDossier(ch) {
    if (!ch || !ch.slug || dossier[ch.slug] || dossierBusy[ch.slug]) return;
    dossierBusy[ch.slug] = true;
    const get = (u) => u ? fetch(u, { cache: 'no-cache' }).then((r) => r.ok ? r.text() : '').then((x) => /^\s*<(!doctype|html)/i.test(x) ? '' : x.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')).catch(() => '') : Promise.resolve('');
    Promise.all([get(ch.backstory), get(ch.assessment)]).then(([b, a]) => { dossier[ch.slug] = { b, a }; delete dossierBusy[ch.slug]; if (!typing()) render(); else setTimeout(render, 4000); });
  }
  const inlineMd = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\n]+)\*/g, '<i>$1</i>');
  function textHtml(raw) {
    const lines = String(raw || '').split('\n'); let h = '', para = [], list = [];
    const flushP = () => { if (para.length) { h += `<p>${para.map(inlineMd).join('<br>')}</p>`; para = []; } };
    const flushL = () => { if (list.length) { h += `<ul class="tb-dl">${list.join('')}</ul>`; list = []; } };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], tl = l.trim();
      if (!tl) { flushP(); flushL(); continue; }
      let m;
      if ((m = /^#{1,4}\s+(.*)$/.exec(tl))) { flushP(); flushL(); h += `<h4>${inlineMd(m[1])}</h4>`; }
      else if ((m = /^-\s+\[(X|x|~| )\]\s*(.*)$/.exec(tl))) { flushP(); list.push(`<li class="${m[1] === ' ' ? 'no' : m[1] === '~' ? 'part' : 'yes'}">${inlineMd(m[2])}</li>`); }
      else if ((m = /^-\s+(.*)$/.exec(tl))) { flushP(); list.push(`<li>${inlineMd(m[1])}</li>`); }
      else if (/^\*Handwritten[^*]*\*$/i.test(tl) && lines[i + 1] && lines[i + 1].trim()) { flushP(); flushL(); h += `<p class="tb-hand">${inlineMd(lines[i + 1].trim())}</p>`; i++; }
      else if ((m = /^>\s?(.*)$/.exec(tl))) { flushP(); flushL(); h += `<p class="tb-hand">${inlineMd(m[1])}</p>`; }
      else { flushL(); para.push(tl); }
    }
    flushP(); flushL(); return h;
  }
  function dossierBlock(m) {
    const ch = chars.find((c) => c.slug === m.slug) || {};
    const name = esc(ch.name || m.name || m.slug), d = dossier[m.slug];
    if (!d) { loadDossier(ch); return `<div class="tb-sec"><div class="tb-note">Opening ${name}\u2019s file\u2026</div></div>`; }
    const pics = (arr, kind) => Array.isArray(arr) && arr.length ? `<div class="tb-sec"><div class="tb-lab"><span>${kind}</span></div><div class="tb-gal">${arr.map((x) => `<a href="${esc(x.src)}" target="_blank" rel="noopener" title="${esc(x.title)}"><img loading="lazy" src="${esc(x.src)}" alt="${esc(x.title)}"><span>${esc(x.title)}</span></a>`).join('')}</div></div>` : '';
    return `<div class="tb-sec tb-file"><div class="tb-lab"><span>Personnel file: ${name}</span></div>${d.b ? textHtml(d.b) : '<div class="tb-note">This part of the file is still being typed up.</div>'}</div>
      ${d.a ? `<div class="tb-sec tb-file tb-assess"><div class="tb-lab"><span>Recruitment assessment</span></div>${textHtml(d.a)}</div>` : ''}
      ${pics(ch.photos, 'Photographs')}${pics(ch.documents, 'Documents')}
      ${ch.sheet ? `<div class="tb-sec"><div class="tb-note"><a href="${esc(ch.sheet)}" target="_blank" rel="noopener">Open ${name}\u2019s character sheet (PDF)</a></div></div>` : ''}`;
  }
  function pickerBlock(s) {
    const party = partyOf(s);
    if (me === DIRME) return `<div class="tb-sec"><div class="tb-note">This device is set as <b>the Director playing at the table</b>, so no character is chosen. Choose a face above to read that player\u2019s page.</div></div>`;
    if (!party.length) return `<div class="tb-sec"><div class="tb-note">No one has taken a seat yet.</div></div>`;
    const cards = party.map((m) => {
      const ch = chars.find((c) => c.slug === m.slug) || {};
      return `<div class="tb-pick"><button type="button" class="tb-pickface" data-tab="${esc(m.slug)}" role="tab" aria-label="Look at ${esc(m.name || ch.name || m.slug)}">${ch.portrait ? `<img src="${esc(ch.portrait)}" alt="">` : ''}</button><div class="tb-pickn">${esc(ch.name || m.name || m.slug)}</div><div class="tb-pickr">${esc(ch.role || '')}</div><button type="button" class="tb-dirbtn" data-a="me" data-s="${esc(m.slug)}">I am playing ${esc(ch.short || m.name || m.slug)}</button></div>`;
    }).join('');
    return `<div class="tb-sec"><div class="tb-lab"><span>Who are you?</span></div><div class="tb-note">Pick your character and every window of this page will show your own page and your file. Your choice is kept on this device.</div><div class="tb-picks">${cards}</div></div>`;
  }
  function renderWide() {
    const party = partyOf(state);
    const who = party.find((x) => x.slug === tabSel) || party.find((x) => x.slug === me) || null;
    const keep = {}; panel.querySelectorAll('[data-col]').forEach((n) => { keep[n.dataset.col] = n.scrollTop; });
    const strip = unread() ? `<div class="tb-sec tb-msgstrip"><button type="button" class="tb-dirbtn" data-tab="${esc(me)}" data-a="gomsg">\u2709 A message from the Director</button></div>` : '';
    const cols = [];
    if (showCol('table')) cols.push(`<section class="tb-wc" data-col="table" aria-label="The table"><div class="tb-wh">The table</div>${phaseBanner(state)}${strip}${noticeBlock(state)}${whereBlock(state)}${heatBlock(state)}${chaseBlock(state.chase)}${chaseBlock(state.chase2)}${journalBlock(state)}${partyBlock(state)}${vehiclesBlock(state)}</section>`);
    if (showCol('me')) cols.push(`<section class="tb-wc" data-col="me" aria-label="Your page"><div class="tb-wh">${who && who.slug === me ? 'Your page' : (who ? esc((chars.find((c) => c.slug === who.slug) || {}).short || who.name || 'Character') : 'Your page')}</div>${who ? characterBlock(state, who) : pickerBlock(state)}</section>`);
    if (showCol('dossier')) cols.push(`<section class="tb-wc" data-col="dossier" aria-label="The file"><div class="tb-wh">The file</div>${who ? dossierBlock(who) : '<div class="tb-sec"><div class="tb-note">Choose a character to open their file.</div></div>'}</section>`);
    const all = VIEWS.has('all');
    const pops = all ? `<span class="tb-pops">Own window: <a href="wide.html?view=table" target="tbw-table">the table</a> \u00b7 <a href="wide.html?view=me" target="tbw-me">my page</a> \u00b7 <a href="wide.html?view=dossier" target="tbw-dossier">my file</a> \u00b7 <a href="board.html">narrow view</a></span>` : `<span class="tb-pops"><a href="wide.html" target="tbw-all">all columns</a></span>`;
    panel.innerHTML = `<div class="tb-head"><span>The table board</span><span class="tb-headr">${pops}${pauseBtn()}</span></div>${pauseBlock()}
      ${showCol('me') || showCol('dossier') ? tabsBar(state, true) : ''}
      <div class="tb-wgrid c${cols.length}">${cols.join('')}</div>
      <div class="tb-foot"><span class="${failed ? 'tb-err' : ''}">${failed ? 'Connection lost. Showing the last news.' : esc(when(state))}</span><button type="button" data-a="refresh">refresh</button></div>
      <div class="tb-dirbar"><button type="button" class="tb-dirbtn" data-a="director">Director</button></div>`;
    panel.querySelectorAll('[data-col]').forEach((n) => { if (keep[n.dataset.col]) n.scrollTop = keep[n.dataset.col]; });
  }

  function renderCode() {
    panel.innerHTML = `<div class="tb-head"><span>Director</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div>
      <form class="tb-code" autocomplete="off"><label for="tbCode" class="tb-note">Enter the Director code to open the Director\u2019s screen.</label>
        <input id="tbCode" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Director code">
        ${me === DIRME ? '<div class="tb-note tb-dirme">This device is set as <b>the Director playing at the table</b>. No character is chosen here.</div>' : ''}
        <label class="tb-check"><input type="checkbox" id="tbDirMe" ${wantDir || me === DIRME ? 'checked' : ''}> I am playing as the Director</label>
        <div class="tb-note">Tick this if you are running the game from this device. It clears any character chosen here and shows the Director as ready. It takes effect when you open the Director\u2019s screen with the code.</div>
        <div class="tb-codebtns"><button type="submit" class="tb-dirbtn">Open</button><button type="button" data-a="back">Back to the board</button>${me === DIRME ? '<button type="button" data-a="notdir">Stop playing as the Director</button>' : ''}</div>
        <div class="tb-note tb-err" role="status" id="tbCodeMsg">${esc(codeMsg)}</div></form>`;
    const i = panel.querySelector('#tbCode'); if (i) setTimeout(() => i.focus(), 30);
  }

  function summary() {
    const n = num(state && state.heat && state.heat.n, 0, 30, 4);
    const chase = state && [state.chase, state.chase2].some((x) => x && x.kind && !x.outcome);
    label.textContent = 'heat ' + n + (chase ? ' \u00b7 chase' : '');
    btn.classList.toggle('hot', !!chase);
  }

  async function poll() {
    clearTimeout(timer);
    if (busy) return; busy = true;
    try {
      if (!document.hidden) {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
        try {
          const wantSheet = sheetSlug();
          const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + (me && me !== DIRME ? '&slug=' + encodeURIComponent(me) : '') + (wantSheet ? '&sheet=' + encodeURIComponent(wantSheet) : '') + '&_=' + Date.now();
          const r = await fetch(u, { signal: ctl.signal });
          const j = await r.json();
          if (!j || !j.ok || !j.state) throw new Error('bad');
          failed = false;
          if ('sheet' in j) {      // the server script knows about sheets
            serverSheet = true;
            if (wantSheet && j.sheet && typeof j.sheet === 'object') { if (!sheetPend[wantSheet] && !sheetT && Date.now() - sheetLast > 3500) { sheets[wantSheet] = normSheet(j.sheet); keepSheet(wantSheet, sheets[wantSheet]); } }
            else if (wantSheet && wantSheet === me && sheetLocal(me) && state && state.playerEdit && !sheetPend[me] && !sheetT) { sheetPend[me] = 1; sheetT = setTimeout(flushSheets, 300); }      // a copy kept on this device goes up to the server once
          }
          askId = String(j.ask || ''); askMine = j.mine === 'y' || j.mine === 'n' ? j.mine : ''; showAsk();
          if (sendT || Date.now() - lastSave < 3500) { /* the player is ticking their own sheet: do not overwrite it with an older picture */ }
          else {
            const s = j.state, heat = num(s.heat && s.heat.n, 0, 30, 4);
            const changed = s.rev !== seenRev, sig = newsSig(s), news = sig !== lastNews;
            state = s; summary();
            if (news && lastNews !== null && !panelOpen && me !== DIRME) mark(true);
            lastNews = sig;
            if (lastHeat != null && heat > lastHeat && !panelOpen && me !== DIRME) mark(true);
            lastHeat = heat; seenRev = s.rev;
            if ((changed || panelOpen) && !typing()) render();
          }
          const tc = await loadThread();
          if (tc && !panelOpen && me !== DIRME && unread()) mark(true);
          if (tc && !typing()) render();
        } finally { clearTimeout(t); }
      }
    } catch (e) { failed = true; if (panelOpen) render(); }
    busy = false;
    timer = setTimeout(poll, panelOpen ? FAST : SLOW);
  }

  function setOpen(on) {
    panelOpen = on; panel.hidden = !on; btn.setAttribute('aria-expanded', String(on));
    if (!on) { mode = 'board'; codeMsg = ''; }
    if (on) { mark(false); render(); poll(); }
  }
  panel.addEventListener('toggle', (e) => {
    const d = e.target; if (!d || !d.classList) return;
    if (d.classList.contains('tb-fold')) {
      if (!d.dataset.force && foldState[d.dataset.k] !== d.open) { foldState[d.dataset.k] = d.open; try { localStorage.setItem('tbFold', JSON.stringify(foldState)); } catch (x) {} }
      return;
    }
    if (!d.classList.contains('tb-help')) return;
    if (d.open) openHelp.add(d.dataset.k); else openHelp.delete(d.dataset.k);
    try { localStorage.setItem('tbHelpSeen', '1'); } catch (x) {}
  }, true);
  panel.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'tbDirMe') wantDir = e.target.checked;
  });
  panel.addEventListener('input', (e) => {
    if (e.target.id === 'tgText') { tgDraft = e.target.value; const pr = panel.querySelector('#tgPre'); if (pr) pr.textContent = telegramize(tgDraft) || '\u2026'; }
  });
  window.addEventListener('message', (e) => {      // the extension's strip on the Alchemy page asks for a character's page
    const d = e.data; if (e.source !== window.parent || !d || d.type !== 'tb-goto' || typeof d.slug !== 'string') return;
    if (d.slug === 'director') { mode = 'code'; codeMsg = ''; renderCode(); return; }
    if (d.slug === 'table' || partyOf(state || {}).some((x) => x.slug === d.slug)) { tabSel = d.slug; render(); }
  });
  btn.addEventListener('click', () => setOpen(!panelOpen));
  if (shelf) shelf.addEventListener('click', () => setOpen(!panelOpen));
  panel.addEventListener('click', (e) => {
    if (e.target.closest('.tb-x')) setOpen(false);
    else if (e.target.closest('[data-a="rec"]')) answerAsk(e.target.closest('[data-a="rec"]').dataset.v);
    else if (e.target.closest('[data-a="refresh"]')) poll();
    else if (e.target.closest('[data-a="director"]')) { mode = 'code'; codeMsg = ''; renderCode(); }
    else if (e.target.closest('[data-a="back"]')) { mode = 'board'; codeMsg = ''; wantDir = false; render(); }
    else if (e.target.closest('[data-a="notdir"]')) { wantDir = false; setMe(''); renderCode(); }
    else if (e.target.closest('[role=tab]')) { tabSel = e.target.closest('[role=tab]').dataset.tab; seatPick.v = ''; seatPick.s = ''; render(); poll(); }
    else if (e.target.closest('[data-a="me"]')) { setMe(e.target.closest('[data-a="me"]').dataset.s); loadThread().then(() => render()); render(); }
    else if (e.target.closest('[data-a="notme"]')) { me = ''; try { localStorage.removeItem('tbMe'); } catch (x) {} thread = { msgs: [], msgOn: false }; threadFor = ''; announceMe(); render(); }
    else if (e.target.closest('[data-a="tg-send"]')) sendTelegram();
    else if (e.target.closest('[data-a="gomsg"]')) { tabSel = me; render(); }
    else if (e.target.closest('[data-a="grit"]')) { const n = Number(e.target.closest('[data-a="grit"]').dataset.n), m = partyOf(state).find((x) => x.slug === me); if (m) editMine({ grit: num(m.grit, 0, 12, 0) === n ? n - 1 : n }); }
    else if (e.target.closest('[data-a="luck"]')) { const d = Number(e.target.closest('[data-a="luck"]').dataset.d), m = partyOf(state).find((x) => x.slug === me); if (m) editMine({ luck: num(num(m.luck, 0, 6, 1) + d, 0, 6, 1) }); }
    else if (e.target.closest('[data-a="roll"]')) spinTo(rollD6());
    else if (e.target.closest('[data-a="rolled"]')) spinTo(Number(e.target.closest('[data-a="rolled"]').dataset.n));
    else if (e.target.closest('[data-a="spot"]')) saveMe();
    else if (e.target.closest('[data-a="bul"]')) { const d = Number(e.target.closest('[data-a="bul"]').dataset.d), m = partyOf(state).find((x) => x.slug === me); if (m) editMine({ bul: num(num(m.bul, 1, 6, 1) + d, 1, 6, 1) }); }
    else if (e.target.closest('[data-a="cond"]')) { const c = e.target.closest('[data-a="cond"]').dataset.c, m = partyOf(state).find((x) => x.slug === me); if (m) { const h = Array.isArray(m.cond) ? m.cond : []; editMine({ cond: h.includes(c) ? h.filter((y) => y !== c) : h.concat(c) }); } }
  });

  /* ---- the Director button: checks the code by decrypting the Director data, exactly as the Director's screen does.
     A wrong code opens nothing. The code is never stored; only the derived key is kept for this browser tab. ---- */
  const unb64 = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
  async function codeOk(code) {
    if (!(window.crypto && crypto.subtle)) throw new Error('nocrypto');
    const j = await (await fetch('data/table-key.json', { cache: 'no-cache' })).json();
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    const raw = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(j.salt), iterations: j.iter }, base, 256));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, key, unb64(j.ct));   // throws if the code is wrong
    let s = ''; raw.forEach((b) => { s += String.fromCharCode(b); });
    try { sessionStorage.setItem('directorKey', JSON.stringify(btoa(s))); } catch {}
  }
  let dirWrap = null, tries = 0;
  function dirVisible() { return dirWrap && !dirWrap.hidden; }
  function openDirector() {
    if (!dirWrap) {
      dirWrap = document.createElement('div'); dirWrap.className = 'tb-dir';
      dirWrap.innerHTML = '<button type="button" class="tb-dir-x" aria-label="Hide the Director\u2019s screen">\u00d7</button><iframe title="The Director\u2019s screen" src="director.html?embed=1"></iframe>';
      dirWrap.querySelector('.tb-dir-x').addEventListener('click', () => { dirWrap.hidden = true; if (PAGE) setOpen(true); });
      document.body.appendChild(dirWrap);
    }
    dirWrap.hidden = false; setOpen(false);
  }
  panel.addEventListener('submit', async (e) => {
    const f = e.target.closest('.tb-code'); if (!f) return;
    e.preventDefault();
    const inp = f.querySelector('#tbCode'), msg = f.querySelector('#tbCodeMsg'), code = inp.value;
    if (!code) return;
    msg.textContent = 'Checking\u2026'; inp.disabled = true;
    try {
      if (tries >= 3) await new Promise((r) => setTimeout(r, Math.min(4000, 800 * (tries - 2))));
      await codeOk(code);
      tries = 0; inp.value = '';
      const box = f.querySelector('#tbDirMe');
      if (box && box.checked && me !== DIRME) setMe(DIRME);
      else if (box && !box.checked && me === DIRME) setMe('');
      wantDir = false; openDirector();
    } catch (err) {
      tries++; inp.disabled = false; inp.value = '';
      codeMsg = err && err.message === 'nocrypto' ? 'This browser cannot check the code here. Try the secure (https) address.' : 'That is not the Director code.';
      msg.textContent = codeMsg; inp.focus();
    }
  });
  window.addEventListener('message', (e) => {
    if (e.origin === location.origin && e.data === 'director-lock' && dirWrap) { dirWrap.remove(); dirWrap = null; if (PAGE) setOpen(true); }
    else if (e.origin === location.origin && dirWrap && e.source === dirWrap.querySelector('iframe').contentWindow && e.data && e.data.type === 'tb-dirme') {
      if (e.data.on && me !== DIRME) setMe(DIRME); else if (!e.data.on && me === DIRME) setMe('');
      render();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (dirVisible()) { dirWrap.hidden = true; if (PAGE) setOpen(true); } else if (panelOpen && !PAGE) setOpen(false);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg) poll(); });

  fetch('data/gear.json').then((r) => (r.ok ? r.json() : {})).then((c) => { gearSeed = c || {}; if (state && panelOpen) render(); }).catch(() => {});
  fetch('data/stats.json').then((r) => (r.ok ? r.json() : {})).then((c) => { stats = c || {}; if (state && panelOpen) render(); }).catch(() => {});
  window.vehDrag(panel, (who, vid, lb) => {
    if (who !== me) return; const mm = meChar(); if (!mm) return;
    if (mm.st && mm.st.o === vid && mm.st.s === lb) return;
    seatUi.o = vid; editMine({ st: { o: vid, s: lb } });
  });
  fetch('data/characters.json').then((r) => (r.ok ? r.json() : {})).then((c) => { chars = (c && c.characters) || []; if (state && panelOpen) render(); }).catch(() => {});
  fetch('data/config.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((c) => {
    const t = (c && c.table) || {};
    if (!String(t.url || '').trim()) return;
    cfg = { url: String(t.url).trim(), tableWord: t.tableWord || '' };
    announceMe();
    btn.hidden = !!shelf; label.textContent = 'board';
    if (shelf) shelf.hidden = false;
    if (PAGE) setOpen(true); else poll();
  }).then(() => { if (PAGE && !cfg) { panel.hidden = false; panel.innerHTML = '<div class="tb-head"><span>The table board</span></div><div class="tb-note">The board has not been switched on yet.</div>'; } });
})();
