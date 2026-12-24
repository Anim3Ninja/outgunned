/* The Table Board: shows the shared Heat, any chase and the party's Grit, Luck and Conditions.
   Players can only READ it. The Director's screen writes it. Set data/config.json -> table.url to switch it on
   (see "GM Notes/Table board/SETUP.txt"). With no url, the button never appears. */
(() => {
  'use strict';
  const CO = window.CaseOffice || {};
  const esc = CO.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const PAGE = document.body.classList.contains('board-page');   // board.html: the board on its own page (also used in the Chrome extension)
  const bar = document.querySelector('.toolbar');
  if (!bar && !PAGE) return;

  const FAST = 6000, SLOW = 20000;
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
  document.body.appendChild(panel);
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
      <p><b>Luck</b> is a small pool you can spend, most often for an extra die on a roll that matters. Everyone starts with one.</p>
      <p><b>Conditions</b> are lasting effects, each costing you a die until you recover:</p>
      <ul><li><b>Tired:</b> no penalty, but one step nearer Broken.</li><li><b>Hurt:</b> Brawn rolls.</li><li><b>Nervous:</b> Nerves rolls.</li><li><b>Like a Fool:</b> Smooth rolls.</li><li><b>Distracted:</b> Focus rolls.</li><li><b>Scared:</b> Crime rolls.</li><li><b>Broken:</b> every roll, on top of the others.</li></ul>
      <p>Less common: <b>Relaxed</b> (good: it soaks up the next Condition), <b>Poisoned</b> (a coin flip each turn, heads loses 1 Grit), <b>Stunned</b> (no Luck for +1 or Feats), <b>Frozen</b> (a worse touch on steady-hand rolls) and <b>Weak</b> (no Free Re-rolls). You can hold three Conditions; a fourth makes you Broken.</p>`]
  };
  HELP.speed = ['How does a ride chase work?', `<p>A ride chase, played with Need and Speed. <b>Need</b> is how far you have to go; <b>Speed</b> is how fast you are going. Each <b>Action Turn</b> you roll to push the ride: a Basic holds your Speed, a Critical adds 1, an Extreme adds 2, an Impossible adds 3, and a failure takes 1 away. At the end of the turn your Need fills by your Speed. Then comes a <b>Reaction Turn</b>, when the road or the pursuit hits back, and each failure costs 1 Speed. Fill Need before any countdown ends. At Speed 5 the driver\u2019s Action Rolls become Gambles, and at Speed 6 (Top Speed) the driver takes -1. Red-edged Need boxes are Hot Boxes: something happens when you reach them.</p>`];
  HELP.roulette = ['What is the Death Roulette?', `<p>If you have no Grit left and fail a Dangerous Roll, you play the <b>Death Roulette</b>: roll one die. If the result is <b>higher than your Lethal Bullets</b>, you survive, somehow, and you add one more Lethal Bullet. If it is not higher, you are Left for Dead, unless a friend spends a <b>Spotlight</b> to save you at the last second (you then add a Lethal Bullet instead).</p>
      <p>Everyone starts with <b>1 Lethal Bullet</b>, so every close shave makes the next one riskier. The cylinder below is a six-shooter seen from behind: a round sits in one chamber for each Lethal Bullet, filling from chamber 1. When you roll, the cylinder spins and the chamber that stops at the top is the number you rolled. A loaded chamber is a fail; an empty one is a success, and another chamber is loaded. Lethal Bullets never come out during the story; the cylinder goes back to 1 only when a new campaign starts. When the pressure is on, the Director can also add a Lethal Bullet for everyone at once.</p>`];
  HELP.dice = ['How do the dice work?', `<p>Tap the little die next to a skill. The pool is your <b>Attribute + the Skill</b> (2 to 9 dice). Help from a friend adds a die; a Hindrance takes one off. <b>Spend Luck</b> for +1 die each (up to a pool of 9). Two or more matching dice are a success: two is Basic, three Critical, four Extreme, five Impossible, six Jackpot. Three of one level make one of the next level up.</p>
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
    timed: 'An escape against the clock: collect enough successes before the turns run out.'
  };
  const openHelp = new Set();
  try { if (!localStorage.getItem('tbHelpSeen')) openHelp.add('heat'); } catch (e) {}
  /* where each rule is in the books (js/rules.js): shown under every explanation that comes from a rulebook */
  const RR = (k) => (window.ruleRef ? window.ruleRef(k) : '');
  const HELP_RULES = { heat: ['heat', 'heatpoints', 'pnr', 'camp'], grit: ['grit', 'recover', 'conditions', 'uncommon', 'luck'], speed: ['chase', 'gamble'], roulette: ['roulette', 'spotlight'], dice: ['dice', 'threeone', 'reroll', 'luck', 'spotlight', 'skills'], ride: ['chase', 'help', 'skills'], pool: ['threeone', 'extended', 'help'], battle: ['combat', 'dangerous', 'damage', 'help'] };
  function help(key, html) {
    const h = HELP[key];
    return `<details class="tb-help" data-k="${key}" ${openHelp.has(key) ? 'open' : ''}><summary>${h[0]}</summary><div class="tb-helpbody">${html || h[1]}${RR(HELP_RULES[key] || [])}</div></details>`;
  }
  const CHASE_RULES = { run: 'run', dash: 'extended', extended: 'extended', timed: 'extended' };
  const LADDER = [
    ['Building', 'Below 6', (n) => n < 6, 'No Heat Points yet, but every rise is a warning.'],
    ['\u2605 First Heat Point', '6', (n) => n === 6, 'The Director has earned a Heat Point.'],
    ['Climbing', '7 and 8', (n) => n === 7 || n === 8, 'Heat Points can be spent at once or saved for later.'],
    ['\u2605 Second Heat Point', '9', (n) => n === 9, 'Another Heat Point for the Director.'],
    ['Boiling', '10 and 11', (n) => n === 10 || n === 11, 'Very little room left.'],
    ['\u2605 Third Heat Point', '12', (n) => n >= 12, 'The top of the clock. The pressure is at its worst.']
  ];
  const tierOf = (n) => LADDER.find((t) => t[2](n)) || LADDER[0];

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
      const tot = num(c.need, 4, 16, 10), fill = num(c.filled, 0, tot, 0), sp = num(c.speed, 0, 6, 0), arm = num(c.armor, 0, 9, 0);
      const cd = num(c.countdown, 0, 20, 0), left = num(c.left, 0, cd, 0), turn = num(c.turn, 1, 99, 1), react = c.phase === 'reaction';
      let sg = '';
      for (let i = 1; i <= 6; i++) sg += `<span class="tb-pip lg ${i <= sp ? 'good on' : ''} ${i >= 5 ? 'pt' : ''}">${i}</span>`;
      let ng = '';
      if (c.secret) { for (let i = 1; i <= fill; i++) ng += '<span class="tb-pip lg good on"></span>'; ng += '<span class="tb-pip lg">?</span>'; }
      else for (let i = 1; i <= tot; i++) ng += `<span class="tb-pip lg ${i <= fill ? 'good on' : ''} ${c.hot && (i === 3 || i === 6) ? 'hotbox' : ''}"></span>`;
      body = `<div class="row"><span>${react ? 'Reaction Turn' : 'Action Turn'} ${turn}: ${react ? 'the pursuit hits back' : 'push the ride'}</span></div>
        <div class="row"><span>Speed ${sp}${sp >= 6 ? ' (Top Speed)' : ''}</span><div class="tb-pips">${sg}</div></div>
        <div class="row"><span>${c.secret ? 'Need: ' + fill + ' filled (the total is secret)' : 'Need ' + fill + ' of ' + tot}</span><div class="tb-pips">${ng}</div></div>`;
      if (cd) body += `<div class="row"><span>Turns left ${left} of ${cd}</span>${pips(left, cd, () => 'lg')}</div>`;
      if (arm) body += `<div class="row"><span>The ride\u2019s Armor ${arm}</span>${pips(arm, arm, () => 'lg')}</div>`;
      if (sp >= 6) body += '<div class="tb-note">Top Speed: the driver takes -1 on Action Rolls.</div>';
      else if (sp === 5) body += '<div class="tb-note">Speed 5: the driver\u2019s Action Rolls are Gambles.</div>';
      if (cd && left === 0 && !c.outcome) body += '<div class="tb-note tb-err">The countdown has run out.</div>';
      const crew = (Array.isArray(state && state.party) ? state.party : []).map((m) => m.name).filter(Boolean);
      const drv = String(c.driver || '').slice(0, 40);
      if (drv) body += `<div class="tb-driver"><b>\u2638 Driver: ${esc(drv)}</b><span>${crew.filter((n) => n !== drv).length ? 'Helping: ' + crew.filter((n) => n !== drv).map(esc).join(', ') : ''}</span></div>`;
      else body += '<div class="tb-note">No driver has been named yet.</div>';
      body += help('speed') + help('ride');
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
    else if (c.outcome === 'caught') out = `<div class="tb-out caught">${c.kind === 'battle' ? 'She is going down' : 'They have you'}</div>`;
    const how = CHASE_HELP[c.kind] ? `<div class="tb-note">${CHASE_HELP[c.kind]}${RR(CHASE_RULES[c.kind])}</div>` : '';
    return `<div class="tb-sec"><div class="tb-chase"><h4>\u2756 ${nm}</h4>${body}${out}${how}</div></div>`;
  }

  function partyBlock(s) {
    const p = Array.isArray(s.party) ? s.party : [];
    if (!p.length) return '<div class="tb-sec"><div class="tb-note">The Director has not set the party yet.</div></div>';
    const rows = p.map((c) => {
      const grit = num(c.grit, 0, 12, 0), luck = num(c.luck, 0, 9, 1), bul = num(c.bul, 1, 6, 1);
      const cond = (c.cond || []).map((x) => `<span class="tb-chip">${esc(x)}</span>`).join('');
      let g = '';
      for (let i = 1; i <= 12; i++) g += `<span class="tb-pip ${i <= grit ? 'on' : ''} ${i === 8 ? 'bad' : ''} ${i === 12 ? 'hotbox' : ''}" ${i === 8 ? 'title="Bad Box"' : i === 12 ? 'title="Hot Box"' : ''}></span>`;
      return `<div class="tb-pc"><div class="nm"><span>${esc(c.name || c.slug)}</span><em>Luck ${'\u2726'.repeat(luck) || '0'} \u00b7 Bullets ${bul}</em></div>
        <div class="tb-pips">${g}</div>${cond ? `<div class="tb-chips">${cond}</div>` : ''}</div>`;
    }).join('');
    return `<div class="tb-sec"><div class="tb-lab"><span>The party</span><span>Grit boxes marked</span></div>${rows}${help('rail')}<div class="tb-note">Red boxes are marked. The gold-edged 8th is the Bad Box and the red-edged 12th is the Hot Box.</div>${help('grit')}</div>`;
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

  function tabsBar(s) {
    const p = partyOf(s); if (!p.length) return '';
    const c = s.chase, drv = (c && c.kind === 'speed' && !c.outcome) ? String(c.driver || '') : '';
    const items = p.map((m) => {
      const ch = chars.find((x) => x.slug === m.slug) || {};
      const grit = num(m.grit, 0, 12, 0), luck = num(m.luck, 0, 9, 1), nc = Array.isArray(m.cond) ? m.cond.length : 0;
      const mine = me === m.slug, msg = mine && unread();
      const br = msg ? '\u2709' : (drv && drv === m.name ? 'D' : '');
      const tip = `${m.name || m.slug}: Grit ${grit} of 12, Luck ${luck}${nc ? ', ' + nc + (nc === 1 ? ' Condition' : ' Conditions') : ''}${mine ? ' (you)' : ''}`;
      const face = ch.portrait ? `<img src="${esc(ch.portrait)}" alt="">` : `<span class="ini">${esc(String(m.name || m.slug).slice(0, 1))}</span>`;
      return `<div class="tb-avw"><button type="button" role="tab" data-tab="${esc(m.slug)}" aria-selected="${tabSel === m.slug}" aria-label="${esc(tip)}" title="${esc(tip)}" class="tb-av ${mine ? 'me' : ''}">${face}<i class="c tl">${grit}</i><i class="c tr">${luck}</i>${nc ? `<i class="c bl">${nc}</i>` : ''}${br ? `<i class="c br ${msg ? 'msg' : ''}">${br}</i>` : ''}</button><span class="tb-avn">${esc(ch.short || m.name || m.slug)}</span></div>`;
    }).join('');
    return `<nav class="tb-rail" role="tablist" aria-label="The party"><div class="tb-avw"><button type="button" role="tab" data-tab="table" aria-selected="${tabSel === 'table'}" aria-label="The table" title="The table" class="tb-av tbl"><span class="ini">\u2756</span></button><span class="tb-avn">Table</span></div>${items}<div class="tb-avw"><button type="button" class="tb-av dir ${me === DIRME ? 'me' : ''}" data-a="director" aria-label="${me === DIRME ? 'Director (you are playing as the Director)' : 'Director (asks for the Director code)'}" title="${me === DIRME ? 'Director (you are playing as the Director)' : 'Director (asks for the Director code)'}"><img alt="" src="assets/extension/director-icon.jpg"></button><span class="tb-avn">Director</span></div></nav>`;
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

  /* the roll in hand, and the last plain coin toss */
  const rr = { open: false, slug: '', att: '', sk: '', raw: 4, label: '', other: 0, luck: 0, free: false, diff: '', fx: {}, snap: null, freeNow: false, danger: false, gamble: false, gritDone: false, gritMsg: '', phase: 'idle', dice: [], dead: new Set(), canAllIn: false, msg: '', busy: false, spent: 0, coin: null, rescue: null };
  let cn = { busy: false, side: '' }, flipping = false;
  let cb = { name: '', att: 'brawn', sk: 'stunt', m: 0, free: false, raw: false, n: 4 };      // the custom roll being built
  const rrReset = () => { rr.gritDone = false; rr.gritMsg = ''; rr.phase = 'idle'; rr.dice = []; rr.dead = new Set(); rr.canAllIn = false; rr.msg = ''; rr.spent = 0; rr.coin = null; };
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
    const held = Array.isArray(m.cond) ? m.cond : [];
    if (held.includes('Frozen')) out.push({ id: 'frozen', kind: 'dice', n: -1, label: 'Frozen Condition: \u22121 die on rolls that need precision and steady hands', on: rr.fx.frozen != null ? !!rr.fx.frozen : !!FROZEN_SK[rr.sk] });
    const st = stats[m.slug] || { a: {}, s: {} }, plain = rr.att ? (st.a[rr.att] || 0) + (rr.sk ? st.s[rr.sk] || 0 : 0) : rr.raw;
    if (plain <= 4 && partyOf(state).some((x) => x.slug !== m.slug && ((stats[x.slug] && stats[x.slug].f) || []).some((f) => /^Reassure/.test(f.n)))) out.push({ id: 'reassure', kind: 'dice', n: 1, label: 'A friend uses their Reassure Feat on you: +1 die (pools of 4 or fewer)', on: !!rr.fx.reassure });
    return out;
  }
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
    const pre = base + fxDice + rr.other - pen.n, held = num(m.luck, 0, 9, 1);
    const luckMax = pen.noLuck ? 0 : Math.max(0, Math.min(held, 9 - clampN(pre, 0, 9)));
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
    Object.assign(rr, { open: true, slug: m.slug, att: o.att || '', sk: o.sk || '', raw: o.raw || 4, label: o.label || '', other: o.m || 0, luck: 0, free: !!o.free, fx: {}, diff: rr.diff || '' });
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
  function settle() {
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
    if (grit < 12 && ng === 12) { patch.luck = Math.min(9, num(m.luck, 0, 9, 1) + 2); msg += ' You filled the Hot Box: +2 Luck.'; }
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
    return h + verdictHtml(ss) + gritHtml(ss);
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
        <div class="tb-rrrow"><label><input type="checkbox" data-a="rr-gamble" ${rr.gamble ? 'checked' : ''}> A Gamble (each 1 on the table costs 1 Grit)</label></div>
        ${rr.gamble ? `<div class="tb-note">Going all out for +1? Use the Help button above for the extra die. A Gamble can be Dangerous or normal.${RR('gamble')}</div>` : ''}
        <div class="tb-rrrow"><label>Difficulty <select data-a="rr-diff">${DIFFS.map((d) => `<option value="${d[0]}" ${rr.diff === d[0] ? 'selected' : ''}>${d[1]}</option>`).join('')}</select></label></div>`;
      acts = `<button type="button" class="tb-dirbtn" data-a="rr-roll">Roll ${info.n} dice</button>${mine && info.spotLeft > 0 ? `<button type="button" class="tb-dirbtn tb-alt" data-a="rr-spot">Use a Spotlight instead</button>` : ''}`;
      body += `<div class="tb-note">In an Opposed Roll you can spend only 1 Luck and cannot use a Spotlight.</div>`;
    } else if (rr.phase === 'spot') {
      body = `<p class="tb-tier extreme">Extreme Success</p><p class="tb-note">You spent a Spotlight: an Extreme Success, automatically. No dice are rolled. Describe what you do.</p>
        ${rr.coin && !rr.coin.spinning ? (`<div class="tb-coinrow">${coinHtml(rr.coin)}<span>${rr.coin.side === 'tails' ? '<b>Tails.</b> The Spotlight comes back to you.' : '<b>Heads.</b> The Spotlight is spent.'}</span></div>`) : (rr.coin ? `<div class="tb-coinrow">${coinHtml(rr.coin)}<span>Flipping\u2026</span></div>` : '<p class="tb-note">Now flip a coin. Tails and you get the Spotlight back; heads and it is gone.</p>')}`;
      acts = rr.coin ? '' : '<button type="button" class="tb-dirbtn" data-a="rr-coin" data-k="spot">Flip the coin</button>';
    } else {
      body = `<div class="tb-pool">${esc(rollTitle())}: ${rr.dice.length} dice${rr.spent ? ` (${rr.spent} Luck spent)` : ''}</div>${whyHtml(rr.snap)}${tray}${rr.phase === 'choose' ? `<p class="tb-note">That was no improvement, so you lose one of your successes. Which one do you give up?</p><div class="tb-rrrow wrap">${ss.map((s) => `<button type="button" class="tb-dirbtn tb-alt" data-a="rr-lose" data-i="${s.idx[0]}">Give up the ${esc(TIERS[lvl(s.size)][0])} (${NUMW[s.size]} ${s.face}s)</button>`).join('')}</div>` : resultHtml()}`;
      if (rr.phase === 'rolled') {
        const canRe = ss.length > 0 || rr.freeNow, dw = loose === 1 ? 'die' : 'dice';
        acts = `<button type="button" class="tb-dirbtn" data-a="rr-reroll" ${!canRe || loose < 1 || rr.busy ? 'disabled' : ''}>${rr.freeNow ? `Free Re-roll (${loose} ${dw})` : `Re-roll the ${loose} loose ${dw}`}</button><button type="button" data-a="rr-keep">Keep this result</button>`;
        body += `<div class="tb-note">${!canRe ? 'You need at least one success to Re-roll (a Free Re-roll works even with none).' : rr.freeNow ? 'A <b>Free Re-roll</b> never costs you a success.' : 'A Re-roll rolls again every die that is <b>not</b> part of a success. If the result is not better, you lose one success of your choice.'}</div>`;
      } else if (rr.phase === 'rerolled') {
        acts = `${rr.canAllIn && loose > 0 ? `<button type="button" class="tb-dirbtn tb-alt" data-a="rr-allin" ${rr.busy ? 'disabled' : ''}>Go ALL IN (${loose} ${loose === 1 ? 'die' : 'dice'})</button>` : ''}<button type="button" data-a="rr-keep">Keep this result</button>`;
        if (rr.canAllIn) body += '<div class="tb-note"><b>All In</b> rolls every die not in a success once more. Better result: great. Otherwise you lose <b>all</b> your successes.</div>';
      }
    }
    return `<div class="tb-sec tb-roller" id="tbRoller"><div class="tb-lab"><span>\u2684 The dice: ${esc(rollTitle())}</span><button type="button" class="tb-link" data-a="rr-close">close</button></div>${body}
      <div class="tb-rrrow wrap tb-acts">${acts}${!idle && rr.phase !== 'spot' ? '<button type="button" data-a="rr-new">New roll</button>' : ''}</div>${RR(['dice', 'threeone', 'reroll', 'luck', 'spotlight'])}</div>`;
  }

  function statsBlock(m, mine) {
    const st = stats[m.slug]; if (!st) return '';
    let h = `<div class="tb-sec"><div class="tb-lab"><span>Attributes and skills</span><span>${mine ? 'tap a die to roll' : 'pool = Attribute + Skill'}</span></div>${mine ? '' : `<div class="tb-note tb-hint">To roll, tap \u201cI am playing ${esc(m.name || m.slug)}\u201d at the top of this page first. Then a die button works beside every skill.</div>`}`;
    ATTRS.forEach(([ak, al, sks]) => {
      const av = st.a[ak] || 0, pen = condPenalty(m, ak).n;
      h += `<div class="tb-attr"><div class="tb-ah"><b>${al}</b><span class="tb-dots">${diamonds(av)}</span>${pen ? `<em class="tb-pen">\u2212${pen} die${pen > 1 ? 's' : ''} from Conditions</em>` : ''}</div>`;
      sks.forEach((k) => {
        const sv = st.s[k] || 0, pool = clampN(av + sv - pen, 2, 9);
        h += `<div class="tb-sk"><span class="tb-skn">${cap1(k)}</span><span class="tb-dots">${diamonds(sv)}</span><b class="tb-skv" title="${al} ${av} + ${cap1(k)} ${sv}">${pool}</b><button type="button" class="tb-dicebtn" data-a="rollsk" data-at="${ak}" data-k="${k}" ${mine ? '' : 'disabled aria-disabled="true"'} aria-label="Roll ${al} + ${cap1(k)}: ${pool} dice" title="${mine ? `Roll ${al} + ${cap1(k)}` : 'Choose your character first'}">${DIE_ICON}</button></div>`;
      });
      h += '</div>';
    });
    return h + `${help('dice')}</div>`;
  }
  function featsBlock(m) {
    const st = stats[m.slug]; if (!st || !(st.f || []).length) return '';
    return `<div class="tb-sec"><div class="tb-lab"><span>Feats</span></div><ul class="tb-feats">${st.f.map((f) => `<li><b>${esc(f.n)}</b><br>${esc(f.t)}</li>`).join('')}</ul><div class="tb-note">A Feat that gives a Free Re-roll? Tick \u201cI have a Free Re-roll\u201d before you roll.</div></div>`;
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
    return `<div class="tb-sec"><div class="tb-lab"><span>My own rolls</span><span>${list.length} of 12</span></div>${rows || '<div class="tb-note">Make a roll you use a lot, such as Smooth + Speech with a Free Re-roll, and it will sit here on one button.</div>'}
      <details class="tb-help" ${cb.open ? 'open' : ''} data-k="cb"><summary>Make a new roll</summary><div class="tb-helpbody">
      <input class="tb-in" id="cbName" maxlength="30" placeholder="Name it (for example: Talk my way in)" value="${esc(cb.name)}">
      <div class="tb-rrrow"><label><input type="checkbox" data-a="cb-raw" ${cb.raw ? 'checked' : ''}> Just a number of dice</label></div>
      ${cb.raw ? `<div class="tb-rrrow"><span>Dice</span><span class="tb-stepper"><button type="button" class="tb-step" data-a="cb-n" data-d="-1" aria-label="Fewer dice">\u2212</button><b>${cb.n}</b><button type="button" class="tb-step" data-a="cb-n" data-d="1" aria-label="More dice">+</button></span></div>`
        : `<div class="tb-rrrow wrap"><label>Attribute <select data-a="cb-att">${opt(ATTRS.map((a) => [a[0], a[1]]), cb.att)}</select></label><label>Skill <select data-a="cb-sk">${opt(skills, cb.sk)}</select></label></div>
      <div class="tb-rrrow"><span>Standing Help (+1) or Hindrance (\u22121)</span><span class="tb-stepper"><button type="button" class="tb-step" data-a="cb-m" data-d="-1" aria-label="Down">\u2212</button><b>${cb.m > 0 ? '+' : ''}${cb.m}</b><button type="button" class="tb-step" data-a="cb-m" data-d="1" aria-label="Up">+</button></span></div>`}
      <div class="tb-rrrow"><label><input type="checkbox" data-a="cb-free" ${cb.free ? 'checked' : ''}> Has a Free Re-roll</label></div>
      <div class="tb-rrrow"><button type="button" class="tb-dirbtn" data-a="cust-save" ${list.length >= 12 ? 'disabled' : ''}>Save this roll</button></div>
      <div class="tb-note">Saved on this device only. Any Attribute can go with any Skill.</div></div></details></div>`;
  }
  function spotBlock(m, mine) {
    const s = spotOf(m), isMe = me === m.slug;
    let pips = ''; for (let i = 1; i <= 3; i++) pips += `<span class="tb-star ${i <= s ? 'on' : ''}" aria-hidden="true">\u2605</span>`;
    const friends = !mine ? [] : partyOf(state).filter((f) => f.slug !== m.slug && f.dr && f.dr.f && !f.dr.s);
    const res = rr.rescue && isMe ? rr.rescue : null;
    return `<div class="tb-lab" style="margin-top:8px"><span>Spotlight</span><span>${mine ? `<button type="button" class="tb-step" data-a="spot-d" data-d="-1" aria-label="Spotlight down">\u2212</button> <b>${s}</b> <button type="button" class="tb-step" data-a="spot-d" data-d="1" aria-label="Spotlight up">+</button>` : s + ' of 3'}</span></div>
      <div class="tb-pips">${pips}</div>
      <div class="tb-note">Up to 3. Spend one for an automatic Extreme Success, to save a friend at the Death Roulette, to avoid or remove any Condition (even Broken), to save a ride, or to do something epic. Then flip a coin: tails and it comes back.${RR('spotlight')}</div>
      ${mine && num(m.luck, 0, 9, 1) >= 6 && s < 3 ? '<div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="spot-swap">Swap 6 Luck for a Spotlight</button></div>' : ''}
      ${friends.map((f) => `<div class="tb-rrrow"><button type="button" class="tb-dirbtn tb-alt" data-a="rescue" data-s="${esc(f.slug)}" ${s < 1 ? 'disabled' : ''}>Spend a Spotlight to save ${esc(f.name || f.slug)}</button></div>`).join('')}
      ${res ? `<div class="tb-note">You saved ${esc(res.name)}. They add a Lethal Bullet but they live. Flip the coin: <b>tails</b> and ${esc(res.name)} gains a Spotlight.</div>${rr.coin && rr.coin.kind === 'rescue' ? `<div class="tb-coinrow">${coinHtml(rr.coin)}<span>${rr.coin.spinning ? 'Flipping\u2026' : rr.coin.side === 'tails' ? `<b>Tails.</b> ${esc(res.name)} gains a Spotlight.` : '<b>Heads.</b> Nothing more.'}</span></div>` : '<div class="tb-rrrow"><button type="button" class="tb-dirbtn" data-a="rr-coin" data-k="rescue">Flip the coin</button></div>'}` : ''}
      ${isMe && !serverSpot ? '<div class="tb-note">The Spotlight count is kept on this device until the board\u2019s server is updated.</div>' : ''}`;
  }
  function coinBlock(isMe) {
    if (!isMe) return '';
    const m = meChar(), poisoned = !!(m && Array.isArray(m.cond) && m.cond.includes('Poisoned'));
    const result = cn.busy ? `${coinHtml({ spinning: true })}<span>Flipping\u2026</span>`
      : (cn.side ? `${coinHtml({ side: cn.side, ooze: cn.kind === 'poison' && cn.side === 'heads' ? (Date.now() - (cn.at || 0)) / 1000 : null })}<span>${cn.kind === 'poison' ? esc(cn.msg || '') : (cn.side === 'heads' ? '<b>Heads.</b> Success.' : '<b>Tails.</b> Failure.')}</span>` : '');
    return `<div class="tb-lab" style="margin-top:8px"><span>Flip a coin</span><span>heads: success, tails: failure</span></div>
      <div class="tb-coinrow">${result}<button type="button" class="tb-dirbtn" data-a="coin" ${cn.busy ? 'disabled' : ''}>Flip a coin</button>${poisoned ? `<button type="button" class="tb-dirbtn tb-alt" data-a="coin" data-k="poison" ${cn.busy ? 'disabled' : ''}>Poisoned: flip for this Turn</button>` : ''}</div>
      <div class="tb-note">${poisoned ? 'You are Poisoned: at the start of each Turn, flip. <b>Heads</b> and you lose 1 Grit, marked for you. ' : ''}For any other coin toss the Director asks for.</div>`;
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
    else if (a === 'rr-lose') { const s = setsOf(rr.dice, rr.dead).find((x) => x.idx.includes(Number(b.dataset.i))); if (s) { s.idx.forEach((k) => rr.dead.add(k)); rr.phase = 'done'; rr.msg = `You gave up the ${TIERS[lvl(s.size)][0]}.`; settle(); render(); } }
    else if (a === 'rr-spot') useSpot();
    else if (a === 'rr-coin') doFlip(b.dataset.k);
    else if (a === 'coin') doFlip(b.dataset.k || 'plain');
    else if (a === 'spot-d') { if (m && state.playerEdit && me === m.slug) editMine({ spot: clampN(spotOf(m) + d, 0, 3) }); }
    else if (a === 'spot-swap') { if (m && state.playerEdit && me === m.slug && num(m.luck, 0, 9, 1) >= 6 && spotOf(m) < 3) editMine({ luck: num(m.luck, 0, 9, 1) - 6, spot: spotOf(m) + 1 }); }
    else if (a === 'rescue') rescueFriend(b.dataset.s);
  });
  panel.addEventListener('change', (e) => {
    const t = e.target, a = t && t.dataset && t.dataset.a; if (!a) return;
    if (a === 'rr-free') { rr.free = t.checked; }
    else if (a === 'rr-fx') { rr.fx[t.dataset.id] = t.checked; render(); }
    else if (a === 'rr-diff') { rr.diff = t.value; render(); }
    else if (a === 'rr-danger') { rr.danger = t.checked; render(); }
    else if (a === 'rr-gamble') { rr.gamble = t.checked; render(); }
    else if (a === 'cb-att') { cb.att = t.value; cb.open = true; }
    else if (a === 'cb-sk') { cb.sk = t.value; cb.open = true; }
    else if (a === 'cb-free') { cb.free = t.checked; cb.open = true; }
    else if (a === 'cb-raw') { cb.raw = t.checked; cb.open = true; render(); }
  });
  panel.addEventListener('input', (e) => { if (e.target && e.target.id === 'cbName') { cb.name = e.target.value; cb.open = true; } });

  function characterBlock(s, m) {
    const ch = chars.find((c) => c.slug === m.slug) || {};
    const mine = !!s.playerEdit && me === m.slug;
    const grit = num(m.grit, 0, 12, 0), luck = num(m.luck, 0, 9, 1), bul = num(m.bul, 1, 6, 1), held = Array.isArray(m.cond) ? m.cond : [];
    let g = '';
    for (let i = 1; i <= 12; i++) {
      const cls = `tb-pip lg ${i <= grit ? 'on' : ''} ${i === 8 ? 'bad' : ''} ${i === 12 ? 'hotbox' : ''}`;
      g += mine ? `<button type="button" class="${cls}" data-a="grit" data-n="${i}" aria-label="Grit box ${i}${i === 8 ? ' (Bad Box)' : i === 12 ? ' (Hot Box)' : ''}"></button>` : `<span class="${cls}"></span>`;
    }
    const chips = mine
      ? CONDS.map((x) => `<button type="button" class="tb-chip ${held.includes(x) ? 'on' : ''}" data-a="cond" data-c="${esc(x)}" aria-pressed="${held.includes(x)}">${esc(x)}</button>`).join('')
      : (held.length ? held.map((x) => `<span class="tb-chip on">${esc(x)}</span>`).join('') : '<span class="tb-note">No Conditions.</span>');
    const head = `<div class="tb-char">${ch.portrait ? `<img src="${esc(ch.portrait)}" alt="${esc(ch.name || m.name)}">` : ''}<div><div class="tb-cname">${esc(ch.name || m.name || m.slug)}</div><div class="tb-crole">${esc([ch.role, ch.tagline].filter(Boolean).join(' \u00b7 '))}</div></div></div>`;
    const isMe = me === m.slug;
    const who = isMe
      ? `<div class="tb-note">You are playing ${esc(m.name || ch.name)}. ${s.playerEdit ? 'Tap a Grit box to set how many are marked; tap it again to take one back. Luck and Conditions are yours to change too.' : 'The Director marks Grit, Luck and Conditions for now. They may let you tick your own later.'} <button type="button" class="tb-link" data-a="notme">Not me</button></div>`
      : `<div class="tb-me"><button type="button" class="tb-dirbtn" data-a="me" data-s="${esc(m.slug)}">I am playing ${esc(m.name || ch.name)}</button></div>${s.playerEdit ? '' : '<div class="tb-note">The Director marks Grit, Luck and Conditions for now. Choosing your character lets you read your telegrams and send your own.</div>'}`;
    const sheet = ch.sheet ? `<div class="tb-note"><a href="${esc(ch.sheet)}" target="_blank" rel="noopener">Open ${esc(m.name || ch.name)}\u2019s character sheet (PDF)</a></div>` : '';
    const roulette = `<div class="tb-sec">
      <div class="tb-lab" style="margin-top:8px"><span>Death Roulette: Lethal Bullets</span><span>${bul} of 6</span></div><div class="tb-cylwrap">${cylinder(bul, m.dr)}</div>${rouletteNote(m)}${mine ? `<div class="tb-rollrow"><button type="button" class="tb-dirbtn" data-a="roll">Roll the Death Roulette</button><span class="tb-note">or tap the number you rolled on your own die:</span>${m.dr && m.dr.f && !m.dr.s ? '<button type="button" class="tb-dirbtn" data-a="spot">A friend spends a Spotlight to save me</button>' : ''}<span class="tb-nums">${[1,2,3,4,5,6].map((n) => `<button type="button" class="tb-step" data-a="rolled" data-n="${n}" aria-label="I rolled a ${n}">${n}</button>`).join('')}</span></div>` : ''}${help('roulette')}</div>`;
    return `<div class="tb-sec">${head}${who}
      <div class="tb-lab" style="margin-top:8px"><span>Grit</span><span>${grit} of 12 marked</span></div><div class="tb-pips">${g}</div>
      <div class="tb-note">Gold edge: the Bad Box (a Condition). Red edge: the Hot Box (2 Luck, and the next failed Dangerous Roll sends you to the Death Roulette).</div>
      <div class="tb-lab" style="margin-top:8px"><span>Luck</span><span>${mine ? `<button type="button" class="tb-step" data-a="luck" data-d="-1" aria-label="Luck down">\u2212</button> <b>${luck}</b> <button type="button" class="tb-step" data-a="luck" data-d="1" aria-label="Luck up">+</button>` : '\u2726'.repeat(luck) || '0'}</span></div>
      ${spotBlock(m, mine)}${coinBlock(isMe)}
      <div class="tb-lab" style="margin-top:8px"><span>Conditions</span></div><div class="tb-chips">${chips}</div>${saveMsg ? `<div class="tb-note tb-err">${esc(saveMsg)}</div>` : ''}${sheet}${help('grit')}</div>${rollerBlock(m, mine)}${statsBlock(m, isMe)}${customBlock(m, isMe)}${featsBlock(m)}${roulette}${isMe ? noticeBlock(s, true) : ''}${isMe ? recBlock() : ''}${telegramBlock(m, ch, isMe)}`;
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
      <div class="tb-note">You are writing as <b>${esc(String(m.name || nm).toUpperCase())}</b>. Only the Director replies here. Messages sit on the table board\u2019s own server, tucked away rather than secret.</div>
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
        const r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: cfg.tableWord || '', player: { slug, grit: m.grit, luck: m.luck, bul: num(m.bul, 1, 6, 1), dr: m.dr ? { r: m.dr.r, f: m.dr.f, s: m.dr.s ? 1 : 0, q: m.dr.q } : undefined, cond: m.cond || [], spot: spotOf(m) } }) });
        const j = await r.json();
        if (!j || !j.ok) throw new Error((j && j.error) || 'refused');
        saveMsg = ''; m.mr = j.mr; seenRev = j.rev; if (j.spot != null) serverSpot = true;
      } catch (e) { saveMsg = 'That did not reach the board (' + ((e && e.message) || 'offline') + '). Try again.'; lastSave = 0; }
      render();
    }
  }
  function editChar(slug, patch) {
    const m = partyOf(state).find((x) => x.slug === slug); if (!m || !state.playerEdit) return;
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
  function render() {
    if (mode === 'code') return;
    if (rl.busy || rr.busy || flipping) { rl.dirty = true; return; }
    if (tabSel !== tabPosted) { tabPosted = tabSel; try { if (window.parent !== window) window.parent.postMessage({ type: 'tb-tab', slug: tabSel }, '*'); } catch (e) {} }
    if (!state) { panel.innerHTML = `<div class="tb-head"><span>The table board</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div><div class="tb-note ${failed ? 'tb-err' : ''}">${failed ? 'The board could not be reached. Trying again.' : 'Reading the board\u2026'}</div>`; return; }
    const mem = partyOf(state).find((x) => x.slug === tabSel);
    if (tabSel !== 'table' && !mem) tabSel = 'table';
    if (mem && mem.slug === me && panelOpen) markRead();
    syncMark();
    const strip = (!mem && unread()) ? `<div class="tb-sec tb-msgstrip"><button type="button" class="tb-dirbtn" data-tab="${esc(me)}" data-a="gomsg">\u2709 A message from the Director</button></div>` : '';
    const content = mem ? characterBlock(state, mem) : `${strip}${noticeBlock(state)}${whereBlock(state)}${heatBlock(state)}${chaseBlock(state.chase)}${partyBlock(state)}`;
    panel.innerHTML = `<div class="tb-head"><span>The table board</span><button class="tb-x" type="button" aria-label="Close the board">\u00d7</button></div>
      <div class="tb-split">${tabsBar(state)}<div class="tb-main">${content}</div></div>
      <div class="tb-foot"><span class="${failed ? 'tb-err' : ''}">${failed ? 'Connection lost. Showing the last news.' : esc(when(state))}</span><button type="button" data-a="refresh">refresh</button></div>
      <div class="tb-dirbar"><button type="button" class="tb-dirbtn" data-a="director">Director</button></div>`;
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
    const chase = state && state.chase && state.chase.kind && !state.chase.outcome;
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
          const u = cfg.url + (cfg.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(cfg.tableWord || '') + (me && me !== DIRME ? '&slug=' + encodeURIComponent(me) : '') + '&_=' + Date.now();
          const r = await fetch(u, { signal: ctl.signal });
          const j = await r.json();
          if (!j || !j.ok || !j.state) throw new Error('bad');
          failed = false;
          askId = String(j.ask || ''); askMine = j.mine === 'y' || j.mine === 'n' ? j.mine : ''; showAsk();
          if (sendT || Date.now() - lastSave < 3500) { /* the player is ticking their own sheet: do not overwrite it with an older picture */ }
          else {
            const s = j.state, heat = num(s.heat && s.heat.n, 0, 30, 4);
            const changed = s.rev !== seenRev;
            state = s; summary();
            if (changed && seenRev !== -1 && !panelOpen) mark(true);
            if (lastHeat != null && heat > lastHeat && !panelOpen) mark(true);
            lastHeat = heat; seenRev = s.rev;
            if ((changed || panelOpen) && !typing()) render();
          }
          const tc = await loadThread();
          if (tc && !panelOpen && unread()) mark(true);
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
    const d = e.target; if (!d || !d.classList || !d.classList.contains('tb-help')) return;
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
    else if (e.target.closest('[role=tab]')) { tabSel = e.target.closest('[role=tab]').dataset.tab; render(); }
    else if (e.target.closest('[data-a="me"]')) { setMe(e.target.closest('[data-a="me"]').dataset.s); loadThread().then(() => render()); render(); }
    else if (e.target.closest('[data-a="notme"]')) { me = ''; try { localStorage.removeItem('tbMe'); } catch (x) {} thread = { msgs: [], msgOn: false }; threadFor = ''; announceMe(); render(); }
    else if (e.target.closest('[data-a="tg-send"]')) sendTelegram();
    else if (e.target.closest('[data-a="gomsg"]')) { tabSel = me; render(); }
    else if (e.target.closest('[data-a="grit"]')) { const n = Number(e.target.closest('[data-a="grit"]').dataset.n), m = partyOf(state).find((x) => x.slug === me); if (m) editMine({ grit: num(m.grit, 0, 12, 0) === n ? n - 1 : n }); }
    else if (e.target.closest('[data-a="luck"]')) { const d = Number(e.target.closest('[data-a="luck"]').dataset.d), m = partyOf(state).find((x) => x.slug === me); if (m) editMine({ luck: num(num(m.luck, 0, 9, 1) + d, 0, 9, 1) }); }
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
      dirWrap.querySelector('.tb-dir-x').addEventListener('click', () => { dirWrap.hidden = true; });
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
    if (e.origin === location.origin && e.data === 'director-lock' && dirWrap) { dirWrap.remove(); dirWrap = null; }
    else if (e.origin === location.origin && dirWrap && e.source === dirWrap.querySelector('iframe').contentWindow && e.data && e.data.type === 'tb-dirme') {
      if (e.data.on && me !== DIRME) setMe(DIRME); else if (!e.data.on && me === DIRME) setMe('');
      render();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (dirVisible()) dirWrap.hidden = true; else if (panelOpen) setOpen(false);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cfg) poll(); });

  fetch('data/stats.json').then((r) => (r.ok ? r.json() : {})).then((c) => { stats = c || {}; if (state && panelOpen) render(); }).catch(() => {});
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
