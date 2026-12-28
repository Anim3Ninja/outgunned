/* Small pieces of rules arithmetic shared by the players' board and the Director's screen.
   Levels: 1 Basic, 2 Critical, 3 Extreme, 4 Impossible, 5 Jackpot. A set is two or more dice alike (two = Basic ... six = Jackpot).
   Everything here is pure: it takes numbers and returns numbers, so it can be tested on its own. */
(function () {
  'use strict';
  const lvlOf = (size) => Math.min(size, 6) - 1;
  const COST = [0, 1, 3, 9, 9, 9];                       // Grit lost for failing a Dangerous Roll of that level
  const NAMES = ['', 'Basic', 'Critical', 'Extreme', 'Impossible', 'Jackpot'];

  /* the dice on the table (without the dead ones) as groups of a kind, biggest first */
  function setsOf(dice, dead) {
    const by = {};
    dice.forEach((v, i) => { if (dead && dead.has(i)) return; (by[v] = by[v] || []).push(i); });
    return Object.entries(by).filter(([, a]) => a.length >= 2).map(([f, a]) => ({ face: +f, size: a.length, idx: a })).sort((a, b) => b.size - a.size || b.face - a.face);
  }
  const countsOf = (sets) => { const c = [0, 0, 0, 0, 0, 0]; sets.forEach((s) => { c[lvlOf(s.size)]++; }); return c; };

  /* three of a lower success make one of the next level up (Adventure book p. 71, Core book p. 67); the lower ones are used up */
  function merge(c) {
    c = c.slice();
    for (let l = 1; l < 5; l++) { const k = Math.floor(c[l] / 3); if (k) { c[l] -= 3 * k; c[l + 1] += k; } }
    return c;
  }

  /* 'Basic', '2 Basic', '3 Basic', 'Critical', '2 Critical', 'Extreme' ... to a level and a number of successes needed */
  function parseKey(k) {
    const sh = /^([bcei])\1*$/.exec(String(k || ''));      // the roller's own short keys: b, c, e, i, bb, cc, ee
    if (sh) return { L: 'bcei'.indexOf(sh[1]) + 1, need: String(k).length };
    const m = /^(\d)?\s*(Basic|Critical|Extreme|Impossible)$/i.exec(String(k || '').trim());
    if (!m) return { L: 1, need: 1 };
    return { L: ['', 'basic', 'critical', 'extreme', 'impossible'].indexOf(m[2].toLowerCase()), need: m[1] ? Number(m[1]) : 1 };
  }

  /* pay `need` successes of level L out of the counts; what is left over (including the smaller ones) is the spare. null if you cannot pay. */
  function pay(c, L, need) {
    function once(cc) {
      cc = cc.slice(); let rem = need;
      for (let l = L; l <= 5 && rem > 0; l++) {
        while (cc[l] > 0 && rem > 0) {
          cc[l]--; const u = Math.pow(3, l - L);
          if (u >= rem) rem = 0; else rem -= u;      // a higher success than needed is a better outcome, not spare actions (Adventure book p. 70)
        }
      }
      return rem > 0 ? null : cc;
    }
    let r = once(c);
    if (r) return r;
    const low = c.slice();          // not enough as they are: let three smaller ones make one bigger
    for (let l = 1; l < L; l++) { const k = Math.floor(low[l] / 3); if (k) { low[l] -= 3 * k; low[l + 1] += k; } }
    return once(low);
  }
  /* what the spare successes of a passed roll can buy: Quick (extra Basic), Full (extra Critical), Cool (extra Extreme or better) */
  function spare(sets, key) {
    const k = parseKey(key), left = pay(countsOf(sets), k.L, k.need);
    if (!left) return null;
    const n = merge(left);
    return { q: n[1], f: n[2], c: n[3] + n[4] + n[5] };
  }

  /* A normal attack (Core book p. 115): the roll is against the Enemy's Defense, and every success of that kind takes 1 Grit.
     A higher success counts as three, so a Critical against Basic Defense takes 3. */
  function attackGrit(counts, defense) {
    const D = parseKey(defense).L, cc = counts.slice();
    for (let l = 1; l < D; l++) cc[l + 1] += Math.floor(cc[l] / 3);
    let g = 0; for (let l = D; l <= 5; l++) g += cc[l] * Math.pow(3, l - D);
    return g;
  }
  /* How many counters the spare successes of a Reaction Roll buy (Core book p. 117): each extra success at least equal to the Defense takes 1 Grit. */
  function counters(counts, attack, defense) {
    const A = parseKey(attack), D = parseKey(defense).L, left = pay(counts, A.L, A.need);
    if (!left) return 0;
    const cc = left.slice();
    for (let l = 1; l < D; l++) cc[l + 1] += Math.floor(cc[l] / 3);
    let g = 0; for (let l = D; l <= 5; l++) g += cc[l] * Math.pow(3, l - D);
    return g;
  }
  /* A Brawl (Core book pp. 120-121): one roll against the Enemy's Attack. Every success of that kind hurts the Enemy for 1 Grit.
     What you fall short of costs you Grit as a Dangerous Roll would, and smaller successes do Damage Control. */
  function brawl(counts, attack) {
    const A = parseKey(attack), cc = counts.slice();
    for (let l = 1; l < A.L; l++) cc[l + 1] += Math.floor(cc[l] / 3);
    let hits = 0; for (let l = A.L; l <= 5; l++) hits += cc[l];
    const missing = Math.max(0, A.need - hits);
    let dc = 0; if (missing) for (let l = 1; l < A.L; l++) dc += counts[l] * COST[l];
    const raw = missing * COST[A.L], lose = Math.max(0, raw - dc);
    return { enemyLoses: hits, youLose: lose, missing, dc, raw };
  }

  /* an Opposed Roll (Adventure book pp. 122-125): who scored worse? Compare from the top success down. */
  function score(dice, dead) { return merge(countsOf(setsOf(dice, dead))); }
  function compare(a, b) {
    for (let l = 5; l >= 1; l--) { if (a[l] !== b[l]) return a[l] > b[l] ? 1 : -1; }
    return 0;
  }

  window.OG = { lvlOf, COST, NAMES, setsOf, countsOf, merge, parseKey, pay, spare, attackGrit, counters, brawl, score, compare };
})();
