/* Where each rule is in the books. Generated from rules_data.json: pages are the printed page numbers.
   A = Outgunned Adventure, C = Outgunned (core rulebook). */
(function () {
  const R = {"actions": {"label": "Action and Reaction Rolls", "A": "64-65", "C": "60-61"}, "skills": {"label": "Attributes and Skills", "A": "50-51", "C": "46-47"}, "difficulty": {"label": "Roll difficulty", "A": "66-69", "C": "62-65"}, "dice": {"label": "Success levels (matching dice)", "A": "70", "C": "66"}, "threeone": {"label": "Three = One (3 Basic = 1 Critical)", "A": "71", "C": "67"}, "reroll": {"label": "Re-roll, Free Re-roll and All In", "A": "72-73", "C": "68-69"}, "extra": {"label": "Extra successes buy extra actions", "A": "76", "C": "72"}, "failure": {"label": "Failure", "A": "78-79", "C": "76-77"}, "luck": {"label": "Luck", "A": "80"}, "spotlight": {"label": "Spotlight", "A": "81", "C": "75"}, "help": {"label": "Help and Hindrance", "A": "82-83", "C": "73"}, "dangerous": {"label": "Dangerous Rolls", "A": "86-87", "C": "80-81"}, "damage": {"label": "Damage Control", "A": "88"}, "grit": {"label": "Grit, Bad Box and Hot Box", "A": "87-89", "C": "82-83"}, "recover": {"label": "Recovering Grit", "A": "89"}, "conditions": {"label": "Conditions", "A": "96-99", "C": "88-93"}, "uncommon": {"label": "Uncommon Conditions (Relaxed, Poisoned, Stunned, Frozen, Weak)", "A": "100-101"}, "roulette": {"label": "Death Roulette and Left for Dead", "A": "102-103", "C": "94-95"}, "extended": {"label": "Extended Rolls", "A": "118-121"}, "opposed": {"label": "Opposed Rolls", "A": "122-125"}, "temple": {"label": "The Temple", "A": "146-147"}, "traps": {"label": "Traps", "A": "148-151"}, "run": {"label": "Run!", "A": "164-167"}, "runspecial": {"label": "Run special actions", "A": "168-169"}, "chase": {"label": "Ride chases: Need and Speed", "C": "150-159"}, "chaseloss": {"label": "Losing a chase, Countdown, Minimum Speed", "C": "155"}, "chasereact": {"label": "Chase Reaction Rolls", "C": "153"}, "chasestart": {"label": "Starting Speed, several rides", "C": "158"}, "chasefoot": {"label": "Chases without a ride, Carmageddon", "C": "159"}, "chasefeat": {"label": "Chase Feats (Car Jump, Crazy Stunt, Spinout, Full Throttle!)", "C": "105-106"}, "gamble": {"label": "Gamble (Speed 5 and Top Speed)", "C": "86-87, 154"}, "chasespecial": {"label": "Special Actions during a chase", "C": "160-161"}, "campaign": {"label": "Cinematic Campaign", "A": "198-199"}, "pnr": {"label": "Point of No Return", "A": "200"}, "mot": {"label": "Moment of Truth", "A": "201"}, "journal": {"label": "Travel Journal", "A": "203"}, "rival": {"label": "The Rival (Desire, Strong Spots, Weak Spot)", "A": "212-215"}, "enemygrit": {"label": "Enemy Grit and Defense", "A": "105-107"}, "support": {"label": "Supporting Characters", "C": "176-177"}, "heat": {"label": "Heat", "A": "220-221"}, "heatpoints": {"label": "Heat Points and what they buy", "A": "222"}, "appointments": {"label": "Important Appointments", "A": "223"}, "camp": {"label": "Camp (rests, Camp Actions)", "A": "224-227"}, "combat": {"label": "Enemies and combat (Action Turn, Reaction Turn)", "A": "104-113", "C": "114-117"}, "cover": {"label": "Cover", "A": "77"}, "supernatural": {"label": "Supernatural Enemies", "A": "174-179"}, "brawl": {"label": "Attacks, counters and Brawls", "C": "115-121"}};
  const B = {"A": ["Adventure book", "Outgunned Adventure"], "C": ["Core book", "Outgunned (core rulebook)"]};
  const dash = (p) => String(p).replace(/-/g, '\u2013');
  const pg = (p) => (/[-,]/.test(p) ? 'pp. ' : 'p. ') + dash(p);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function one(k) { const r = R[k]; if (!r) return ''; return ['A', 'C'].filter((b) => r[b]).map((b) => '<span title="' + esc(B[b][1]) + '">' + esc(B[b][0]) + ', ' + pg(r[b]) + '</span>').join(' \u00b7 '); }
  /* ruleRef('camp') or ruleRef(['grit','conditions']): a small "Rule:" line to put under a section. With several rules each gets its own label. */
  window.ruleRef = function (keys) {
    const ks = [].concat(keys).filter((k) => R[k]); if (!ks.length) return '';
    if (ks.length === 1) return '<div class="rref"><b>Rule:</b> ' + one(ks[0]) + '</div>';
    return '<div class="rref"><b>Rules:</b> ' + ks.map((k) => esc(R[k].label) + ' \u2013 ' + one(k)).join('<br>') + '</div>';
  };
  window.ruleRefText = function (k) { const r = R[k]; return r ? ['A', 'C'].filter((b) => r[b]).map((b) => B[b][0] + ', ' + pg(r[b])).join(' \u00b7 ') : ''; };
  window.RULEREFS = R;
})();

/* Chase data shared by the board and the Director screen (Core book pp. 153-161, Adventure book pp. 168-169) */
window.CHASE_RX = [
  ['The enemies shoot at you', 'Nerves + Drive', 'Nerves + Stealth'],
  ['Something blocks the road', 'Nerves + Awareness', 'Nerves + Cool'],
  ['Something slams into the ride', 'Brawn + Drive', 'Brawn + Endure'],
  ['A sudden turn', 'Nerves + Dexterity', 'Brawn + Force'],
  ['A hard stop', 'Nerves + Cool', 'Nerves + Awareness'],
  ['You end up off the road', 'Nerves + Survival', 'Nerves + Endure']
];
window.CHASE_SA = [   // [name, Adrenaline cost, what the players do]
  ['Bump', 1, 'The ride bumps into something. Each of you rolls a die: the lowest result hits their head and loses their next Action Turn.'],
  ['Fiery Rain', 1, 'A volley of bullets or burning debris. Everyone takes \u22121 on their next Reaction Roll.'],
  ['Obstacle', 1, 'A roadblock or rubble ahead. The driver rolls a Critical Reaction, Nerves + Cool. Fail and the ride loses 1 Armor.'],
  ['Rush Hour', 1, 'A traffic jam. The driver rolls a Critical Reaction, Focus + Streetwise, to find another way. Fail and you lose 1 Speed.'],
  ['Faster!', 2, 'Someone faster joins the chase. From now on there is a Minimum Speed of 4: end a Reaction Turn slower than that and the chase is lost.'],
  ['Jay-Walker', 2, 'Someone steps into the road. Unless the driver passes a Critical Reaction, Nerves + Dexterity, they run them over and become Nervous.'],
  ['Scramble', 2, 'The ride spins and rolls over. Anyone who fails a Critical Reaction, Nerves + Endure, becomes Confused (if already Confused, Tired). If the driver fails, the ride also loses 1 Armor.'],
  ['Sudden Malfunction', 2, 'Something is wrong with the ride. One Hero can try a Critical Reaction, Nerves + Fix. Fail and you lose 1 Speed and the ride loses 1 Armor.'],
  ['Explosive Weapons', 3, 'An explosion hits the ride. The driver chooses: hit the brakes (Speed drops to 1) or drive through (the ride loses all its Armor, an armored ride up to 3).'],
  ['Gone in 60 Seconds', 3, 'There is no time to lose. At the end of your next Action Turn you lose the chase.']
];
window.RUN_SA = [   // [name, Adrenaline-style tier (the Turn it can start), what it does]
  ['Bad Call', 1, 'Even if everyone scored a Basic Success, one of them misjudges their move and falls behind.'],
  ['That Hurts!', 1, 'Whoever loses at least 2 Grit on their next Reaction Roll also becomes Hurt or Poisoned.'],
  ['By Surprise', 1, 'On their next Reaction Roll nobody can use Feats or Luck.'],
  ['Detour', 2, 'An obstacle forces a longer or more dangerous path: the run lasts 1 Turn longer.'],
  ['Fire and Brimstone', 2, 'From now on all Action Rolls are Dangerous.'],
  ['Stuck', 2, 'Anyone who fell behind, or went back to help, must leave their bag, backpack or weapon behind, or lose 6 Grit.'],
  ['Trap', 3, 'A trigger trap goes off: everyone makes another Reaction Roll right away.'],
  ['Chain Reaction', 3, 'If someone who found an opening fails their Action Roll, the next Reaction Turn is made at Extreme difficulty.'],
  ['Dead End', 3, 'An impassable obstacle. The Adventurers have one Action Turn to hide or stop the danger, or the run is lost at once.']
];

/* A catalogue of rides for 1934 and thereabouts. [name (30 letters at most), types, start Speed 0-3, top Speed 2-6, note]
   Types: b bike, c car (anything on wheels or rails), n nautical, f flying, a armored (adds 3 Armor). Start Speed follows the Core book (p. 106):
   0 a junker, 1 common, 2 really fast, 3 unreal acceleration and rare. The top Speed is a house guide, not a book rule: how far a chase can push it. */
window.RIDES = [
  ['Muscle power', [
    ['Handcart pulled by a man', '', 0, 2, 'Plodding, but it fits down any alley'],
    ['Rickshaw (pulled by a runner)', '', 0, 3, 'Two passengers, one very fit runner'],
    ['Raleigh roadster bicycle', 'b', 0, 3, 'One rider, maybe one on the crossbar'],
    ['Tandem bicycle', 'b', 0, 3, 'Two riders'],
    ['Road racing bicycle', 'b', 1, 4, 'Light and fast, no passengers']]],
  ['Animals', [
    ['Donkey', '', 0, 3, 'Stubborn but sure-footed'],
    ['Mule', '', 0, 3, 'Carries a lot, will not be hurried'],
    ['Camel (riding dromedary)', '', 1, 3, 'Desert and soft sand: a bonus there'],
    ['Riding horse', '', 1, 4, ''],
    ['Arab horse', '', 1, 4, 'Quick, and good in the desert'],
    ['Cavalry charger', '', 1, 4, 'Trained not to panic at gunfire'],
    ['Thoroughbred racehorse', '', 2, 5, 'Fast, but it needs a good rider']]],
  ['Carts and carriages', [
    ['Ox cart', 'c', 0, 1, 'Slow as can be'],
    ['Donkey cart', 'c', 0, 2, ''],
    ['Horse and cart', 'c', 0, 3, ''],
    ['Cairo gharry (horse cab)', 'c', 0, 3, 'Four passengers and a talkative driver'],
    ['Hansom cab', 'c', 1, 4, 'Two passengers, driver up behind'],
    ['Farm wagon (two horses)', 'c', 0, 3, 'Carries a great deal'],
    ['Stagecoach (six horses)', 'c', 1, 4, 'Many passengers, hard to turn']]],
  ['Motorcycles', [
    ['Raleigh autocycle', 'b', 0, 2, 'A bicycle with a small engine'],
    ['BSA Blue Star 250', 'b', 1, 4, ''],
    ['Triumph Tiger 80', 'b', 1, 4, ''],
    ['Royal Enfield Bullet', 'b', 1, 4, 'Dependable'],
    ['Norton ES2', 'b', 1, 4, ''],
    ['Harley-Davidson VL', 'b', 1, 4, 'Heavy, and loud'],
    ['Indian Scout', 'b', 1, 4, ''],
    ['Indian Chief', 'b', 1, 5, ''],
    ['BSA with a sidecar', 'b', 1, 3, 'Carries a second passenger'],
    ['Brough Superior SS100', 'b', 2, 5, 'The Rolls-Royce of motorbikes'],
    ['Norton International', 'b', 2, 5, 'A road-going racer'],
    ['Velocette KTT', 'b', 2, 5, ''],
    ['Moto Guzzi Sport 15', 'b', 2, 5, ''],
    ['Norton Manx racing bike', 'b', 3, 6, 'A competition machine, rare']]],
  ['Cars: small and old', [
    ['Battered Ford Model T', 'c', 0, 3, 'A real junker'],
    ['Old Morris Cowley', 'c', 0, 3, 'A real junker'],
    ['Austin 7', 'c', 1, 3, 'Small and cheap'],
    ['Morris Minor', 'c', 1, 3, ''],
    ['Morris Eight', 'c', 1, 4, ''],
    ['Ford Model Y', 'c', 1, 4, ''],
    ['Hillman Minx', 'c', 1, 4, '']]],
  ['Cars: family and taxi', [
    ['Ford Model A', 'c', 1, 4, ''],
    ['Chevrolet Master', 'c', 1, 4, 'Common in Cairo as a taxi'],
    ['Plymouth PE', 'c', 1, 4, ''],
    ['Chrysler Airflow', 'c', 1, 4, 'Strange and modern'],
    ['Citroen Traction Avant', 'c', 1, 4, 'Front-wheel drive, grips the road'],
    ['Humber Snipe', 'c', 1, 4, ''],
    ['Vauxhall Light Six', 'c', 1, 4, ''],
    ['Austin taxi (London cab)', 'c', 1, 3, 'Turns on a sixpence']]],
  ['Cars: fast and fancy', [
    ['Ford V8 (1934)', 'c', 2, 5, 'The getaway car of choice'],
    ['Hudson Terraplane', 'c', 2, 5, ''],
    ['Riley Brooklands', 'c', 2, 5, ''],
    ['MG PA Midget', 'c', 2, 4, 'Small, nimble, open-topped'],
    ['MG Magnette K3', 'c', 2, 5, ''],
    ['Aston Martin Ulster', 'c', 2, 5, ''],
    ['Frazer Nash TT Replica', 'c', 2, 5, ''],
    ['Bentley 3.5 Litre', 'c', 2, 5, 'Silent and quick'],
    ['Rolls-Royce 20/25', 'c', 1, 4, 'Grand, heavy and dignified'],
    ['Rolls-Royce Phantom II', 'c', 2, 5, ''],
    ['Packard Twelve', 'c', 2, 5, ''],
    ['Cadillac V-16', 'c', 2, 5, ''],
    ['Lincoln KA', 'c', 2, 5, '']]],
  ['Cars: rare and unreal', [
    ['Alfa Romeo 8C 2300', 'c', 3, 6, 'Rare and noticeable'],
    ['Bugatti Type 57', 'c', 3, 6, 'Rare, expensive and noticeable'],
    ['Mercedes-Benz 500K', 'c', 3, 6, 'Supercharged, unmistakable'],
    ['Duesenberg Model J', 'c', 3, 6, 'Rare, expensive and noticeable'],
    ['Duesenberg SJ', 'c', 3, 6, 'The fastest road car there is']]],
  ['Racing cars', [
    ['Austin 7 Ulster', 'c', 2, 5, 'A little racing car'],
    ['MG K3 racer', 'c', 2, 5, ''],
    ['Bentley Blower (Birkin)', 'c', 3, 6, 'Supercharged monster'],
    ['Napier-Railton', 'c', 3, 6, 'Built for Brooklands'],
    ['Bugatti Type 35', 'c', 3, 6, 'Grand Prix legend'],
    ['Maserati 8CM', 'c', 3, 6, ''],
    ['Alfa Romeo P3', 'c', 3, 6, ''],
    ['Mercedes-Benz W25', 'c', 3, 6, ''],
    ['Auto Union Type A', 'c', 3, 6, 'Rear engined, hard to drive'],
    ['Blue Bird (record car)', 'c', 3, 6, 'Very fast, and very hard to turn']]],
  ['Lorries and trucks', [
    ['Ford BB truck', 'c', 1, 3, ''],
    ['Chevrolet 1.5 ton truck', 'c', 1, 3, ''],
    ['Bedford WHG lorry', 'c', 1, 3, ''],
    ['Morris Commercial lorry', 'c', 0, 3, ''],
    ['Leyland Terrier lorry', 'c', 0, 2, 'Slow and heavy'],
    ['Citroen Type 23 truck', 'c', 1, 3, ''],
    ['Sentinel steam lorry', 'c', 0, 2, 'Burns coal, and takes a while to start'],
    ['Fordson tractor', 'c', 0, 1, '']]],
  ['Vans, buses and ambulances', [
    ['Austin 7 van', 'c', 1, 3, ''],
    ['Morris Commercial Z van', 'c', 1, 3, ''],
    ['Ford BB delivery van', 'c', 1, 3, ''],
    ['Austin ambulance', 'c', 1, 3, 'Everybody gets out of its way'],
    ['Dennis fire engine', 'c', 1, 3, 'Everybody gets out of its way'],
    ['Charabanc (tourist coach)', 'c', 0, 3, 'Seats a crowd'],
    ['Leyland Tiger bus', 'c', 0, 3, ''],
    ['AEC Regent double-decker', 'c', 0, 3, 'Too tall for some bridges']]],
  ['Armored', [
    ['Armoured bank van', 'ca', 0, 3, 'Thick plates, no guns'],
    ['Rolls-Royce armoured car', 'ca', 1, 3, 'Turret with a machine gun'],
    ['Lanchester armoured car', 'ca', 1, 3, 'Turret with a machine gun'],
    ['Carden-Loyd tankette', 'a', 1, 3, 'Tiny tracked machine-gun carrier'],
    ['Renault FT tank', 'a', 0, 1, 'An old war veteran'],
    ['Vickers Medium Mk II tank', 'a', 0, 2, 'Cannon and machine guns'],
    ['Vickers 6-ton light tank', 'a', 1, 3, ''],
    ['Armoured train', 'ca', 1, 3, 'Stays on its rails']]],
  ['Rail', [
    ['Railway handcar', 'c', 0, 2, 'Pumped by hand. The Director decides where the line goes'],
    ['Petrol railway trolley', 'c', 1, 3, ''],
    ['Steam locomotive', 'c', 1, 5, 'A train needs a line, and a stoker'],
    ['Express loco (Flying Scotsman)', 'c', 2, 5, 'Fast on a clear line']]],
  ['Boats and ships', [
    ['Rowing boat', 'n', 0, 2, ''],
    ['Canoe', 'n', 0, 2, ''],
    ['Inflatable raft', 'n', 0, 1, ''],
    ['Felucca (Nile sailing boat)', 'n', 1, 3, 'Fast with the wind behind it'],
    ['Dhow', 'n', 1, 3, ''],
    ['Dahabeah (Nile houseboat)', 'n', 0, 2, 'Slow and roomy'],
    ['Nile steamer', 'n', 0, 3, 'Many passengers'],
    ['Motor launch', 'n', 1, 4, ''],
    ['Fishing trawler', 'n', 0, 2, ''],
    ['Tugboat', 'n', 0, 2, 'Strong, not fast'],
    ['Steam yacht', 'n', 1, 3, ''],
    ['Motor torpedo boat', 'n', 2, 5, 'Navy patrol craft with a mounted gun'],
    ['J-Class racing yacht', 'n', 1, 4, ''],
    ['Chris-Craft runabout', 'n', 2, 5, 'A fast and beautiful speedboat'],
    ['Riva Ariston', 'n', 2, 5, 'A fast and beautiful speedboat'],
    ['Gar Wood Miss America', 'n', 3, 6, 'A record-breaking speedboat'],
    ['Miss England II', 'n', 3, 6, 'A record-breaking speedboat'],
    ['River gunboat (Nile)', 'na', 1, 3, 'Armored, with guns']]],
  ['Aircraft', [
    ['Hot-air balloon', 'f', 0, 1, 'Goes where the wind goes'],
    ['Grunau Baby glider', 'f', 0, 2, 'No engine'],
    ['Zeppelin airship', 'f', 0, 3, 'Huge, and full of hydrogen'],
    ['Cierva C.30 autogiro', 'f', 1, 3, 'Almost a helicopter'],
    ['de Havilland Gipsy Moth', 'f', 1, 4, 'Open cockpit, two seats'],
    ['de Havilland Tiger Moth', 'f', 1, 4, 'Open cockpit, two seats'],
    ['de Havilland Puss Moth', 'f', 1, 4, ''],
    ['de Havilland Dragon Rapide', 'f', 1, 4, 'Eight passengers'],
    ['Ford Trimotor', 'f', 1, 4, 'Three engines, a dozen passengers'],
    ['Junkers Ju 52', 'f', 1, 4, ''],
    ['Short Singapore flying boat', 'fn', 1, 4, 'Lands on water'],
    ['Lockheed Vega', 'f', 2, 5, ''],
    ['de Havilland DH.88 Comet', 'f', 3, 6, 'A racing aeroplane'],
    ['Supermarine S.6B', 'fn', 3, 6, 'A racing seaplane'],
    ['Hawker Hart bomber', 'f', 2, 5, 'Pilot and a rear gunner'],
    ['Bristol Bulldog fighter', 'f', 3, 6, 'Guns, and little room for anything else'],
    ['Hawker Fury fighter', 'f', 3, 6, 'Guns, and little room for anything else']]]
];
window.rideByName = function (n) {
  n = String(n || '').trim().toLowerCase(); if (!n) return null;
  for (var i = 0; i < window.RIDES.length; i++) for (var j = 0; j < window.RIDES[i][1].length; j++) if (window.RIDES[i][1][j][0].toLowerCase() === n) return window.RIDES[i][1][j];
  return null;
};

/* Weapons built into rides. They follow the Adventure book (pp. 134-135): a Fixed weapon is bolted to the ride, cannot be carried, uses no Mags and
   keeps shooting until it is destroyed. 'book' stats are straight from the Adventure book (a Fixed Machine Gun, the Gatling Gun, the Rocket Launcher);
   'house' stats are my own, because the book has no cannon, deck gun or aircraft guns. */
window.RIDE_WEAPONS = {
  mg:   ['Mounted Machine Gun', 'Fixed, Rapid Fire. Shoots with +1', 'book'],
  twin: ['Twin Machine Guns', 'Fixed, Rapid Fire. Shoots with +2', 'house'],
  gat:  ['Gatling Gun', 'Fixed, Rapid Fire, Uncommon. Shoots with +2', 'book'],
  rl:   ['Mounted Rocket Launcher', 'Fixed, Boom!, Single Shot, Slow Reload, Uncommon. Shoots with +1. Count the rockets', 'book'],
  cn:   ['Cannon', 'Fixed, Boom!, Slow Reload, Uncommon. Shoots with +2', 'house'],
  deck: ['Deck Gun', 'Fixed, Boom!, Slow Reload, Uncommon. Shoots with +1', 'house'],
  fmg:  ['Forward Machine Guns', 'Fixed, Rapid Fire. Shoots with +1, only at what is ahead of the ride', 'house'],
  rear: ['Rear Gunner\u2019s Machine Gun', 'Fixed, Rapid Fire. Shoots with +1, only at what is behind the ride. A passenger fires it', 'house']
};
window.RIDE_GUNS = {
  'Rolls-Royce armoured car': ['mg'], 'Lanchester armoured car': ['mg'], 'Carden-Loyd tankette': ['mg'], 'Vickers 6-ton light tank': ['twin'],
  'Renault FT tank': ['cn'], 'Vickers Medium Mk II tank': ['cn', 'mg'], 'Armoured train': ['cn', 'mg'],
  'River gunboat (Nile)': ['deck', 'mg'], 'Motor torpedo boat': ['mg'], 'Short Singapore flying boat': ['rear'],
  'Hawker Hart bomber': ['fmg', 'rear'], 'Bristol Bulldog fighter': ['fmg'], 'Hawker Fury fighter': ['fmg']
};
window.rideGuns = function (n) {
  var e = window.rideByName(n), k = e && window.RIDE_GUNS[e[0]];
  return k ? k.map(function (x) { return window.RIDE_WEAPONS[x]; }) : [];
};

/* What the Armor and weapon words mean, and where each rule comes from: [term, meaning, source] */
window.RIDE_GLOSS = [
  ['Armor shields', 'Every ride has 3 Armor shields (6 if it is armored). Fill one each time the ride loses 1 Armor, from the left. A ride loses Armor when its driver fails a Reaction Roll in a chase, when it takes a big hit, or when a Feat such as Car Jump says so.', 'Core book, p. 106'],
  ['Smoking and exploding', 'When every shield is full, the ride smokes and acts up. The next time it would lose Armor it explodes, and everyone still aboard loses 6 Grit.', 'Core book, p. 106'],
  ['Armored', 'Armored rides (armored cars, tanks, gunboats) have 3 more shields, 6 in all. Adding a bulletproof body to an ordinary ride gives the same 3.', 'Core book, pp. 106\u2013107'],
  ['Repairs', 'In a Time-Out, roll Focus + Fix. A Critical Success gives back 1 Armor, an Extreme 2, an Impossible all of it.', 'Core book, p. 106'],
  ['Uncommon rides', 'Nautical, flying and armored rides are uncommon: driving one is at \u22121 unless the driver has the right Feat (Proven Driver, or Military Background for armored). Aces ignore it.', 'Core book, p. 105'],
  ['Start Speed', 'The Speed you start a chase with: 0 a junker, 1 common, 2 really fast, 3 rare and unreal.', 'Core book, p. 106'],
  ['Top Speed', 'The highest Speed a chase can push this ride to. A donkey tops out at 3, a racing car at 6.', 'House guide'],
  ['Fixed', 'The weapon is bolted to the ride. It cannot be moved or carried, uses no Mags and keeps shooting until it is destroyed.', 'Adventure book, p. 135'],
  ['Shoots with +1 or +2', 'The bonus you add to every roll to hit with that weapon. A Machine Gun gives +1, a Gatling Gun +2.', 'Adventure book, p. 133'],
  ['Rapid Fire', 'When you lay down Covering Fire you also gain +1 to your next Reaction Roll.', 'Adventure book, p. 134'],
  ['Boom!', 'An explosive blast. It helps you crash through obstacles, gates, rides and walls. An Enemy it hits always loses 1 extra Grit, and Adventurers nearby risk becoming Hurt.', 'Adventure book, p. 135'],
  ['Single Shot', 'The weapon uses single rounds, not Mags. Ignore Mags and count the rounds you carry.', 'Adventure book, p. 134'],
  ['Slow Reload', 'Reloading takes a Full Action instead of a Quick Action. On a Fixed gun, read it as: after every shot someone must spend a Full Action loading it, though it never runs out of ammunition.', 'Adventure book, p. 134. The Fixed reading is a house call'],
  ['Uncommon weapons', 'Hard to come by. The Director decides whether and how you can find one, and what it costs.', 'Adventure book, p. 134'],
  ['Cannon, Deck Gun, Twin Machine Guns', 'The books have no cannon, deck gun or twin guns, so these use the Fixed, Boom! and Rapid Fire rules with the bonus in their name. Forward and rear guns can only shoot ahead of or behind the ride.', 'House stats']
];
window.rideGlossHtml = function (esc) {
  return window.RIDE_GLOSS.map(function (g) { return '<p><b>' + esc(g[0]) + '.</b> ' + esc(g[1]) + ' <i>(' + esc(g[2]) + ')</i></p>'; }).join('');
};

/* Crew positions. Each ride has seats a player can take. The first seat is always the one that steers (driver, rider, pilot, helmsman).
   Gunner seats are added by rideSeats() from the ride's built-in guns, so a gun and its gunner can never get out of step.
   Only the first seat, the gunners and the roles named in seatHint() have a job of their own: every other seat is a passenger who can Help, Navigate,
   Fix or Stunt, as the Help card says. All of this is a house guide for planning who goes where; the books have no seating rules. */
window.SEAT_DEF = [
  ['Puller|Pusher|Passenger on the cart', ['Handcart pulled by a man']],
  ['Runner (in the shafts)|Passenger', ['Rickshaw (pulled by a runner)']],
  ['Rider', ['Raleigh roadster bicycle', 'Road racing bicycle', 'Donkey', 'Mule', 'Cavalry charger', 'Thoroughbred racehorse', 'Raleigh autocycle', 'Velocette KTT', 'Moto Guzzi Sport 15', 'Norton Manx racing bike']],
  ['Front rider (steers)|Rear rider', ['Tandem bicycle']],
  ['Rider|Second rider behind', ['Camel (riding dromedary)', 'Riding horse', 'Arab horse']],
  ['Driver (holds the reins)|Passenger beside|Passenger in the back', ['Ox cart', 'Donkey cart', 'Horse and cart']],
  ['Driver (holds the reins)|Passenger seat 1|Passenger seat 2', ['Cairo gharry (horse cab)']],
  ['Cabman (up behind)|Passenger 1|Passenger 2', ['Hansom cab']],
  ['Driver (holds the reins)|Passenger on the bench|Passenger on the load', ['Farm wagon (two horses)']],
  ['Coachman|Guard on the box|Passenger inside 1|Passenger inside 2|Passenger on the roof', ['Stagecoach (six horses)']],
  ['Rider|Pillion passenger', ['BSA Blue Star 250', 'Triumph Tiger 80', 'Royal Enfield Bullet', 'Norton ES2', 'Harley-Davidson VL', 'Indian Scout', 'Indian Chief', 'Brough Superior SS100', 'Norton International']],
  ['Rider|Sidecar passenger|Pillion passenger', ['BSA with a sidecar']],
  ['Driver|Passenger', ['MG PA Midget', 'MG Magnette K3', 'Aston Martin Ulster', 'Frazer Nash TT Replica', 'Riley Brooklands', 'Alfa Romeo 8C 2300']],
  ['Driver|Front passenger|Rear passenger 1|Rear passenger 2|On the running board', ['Battered Ford Model T', 'Old Morris Cowley', 'Austin 7', 'Morris Minor', 'Morris Eight', 'Ford Model Y', 'Hillman Minx', 'Ford Model A', 'Chevrolet Master', 'Plymouth PE', 'Chrysler Airflow', 'Citroen Traction Avant', 'Humber Snipe', 'Vauxhall Light Six', 'Ford V8 (1934)', 'Hudson Terraplane', 'Bentley 3.5 Litre', 'Rolls-Royce 20/25', 'Rolls-Royce Phantom II', 'Packard Twelve', 'Cadillac V-16', 'Lincoln KA', 'Bugatti Type 57', 'Mercedes-Benz 500K', 'Duesenberg Model J', 'Duesenberg SJ']],
  ['Driver|Front passenger|Passenger in the back|On the running board', ['Austin taxi (London cab)']],
  ['Driver', ['Austin 7 Ulster', 'MG K3 racer', 'Napier-Railton', 'Bugatti Type 35', 'Maserati 8CM', 'Alfa Romeo P3', 'Mercedes-Benz W25', 'Auto Union Type A', 'Blue Bird (record car)']],
  ['Driver|Riding mechanic', ['Bentley Blower (Birkin)']],
  ['Driver|Cab passenger|On the back 1|On the back 2|On the running board', ['Ford BB truck', 'Chevrolet 1.5 ton truck', 'Bedford WHG lorry', 'Morris Commercial lorry', 'Leyland Terrier lorry', 'Citroen Type 23 truck']],
  ['Driver|Stoker|Cab passenger|On the back', ['Sentinel steam lorry']],
  ['Driver|Standing on the mudguard', ['Fordson tractor']],
  ['Driver|Passenger|In the load space', ['Austin 7 van']],
  ['Driver|Passenger|In the back 1|In the back 2', ['Morris Commercial Z van', 'Ford BB delivery van']],
  ['Driver|Cab passenger|Attendant in the back|Patient in the back', ['Austin ambulance']],
  ['Driver|Officer beside|Crew seat 1|Crew seat 2|On the running board', ['Dennis fire engine']],
  ['Driver|Passenger up front|Passenger in the middle|Passenger at the back|On the running board', ['Charabanc (tourist coach)', 'Leyland Tiger bus']],
  ['Driver|Conductor (platform)|Passenger downstairs|Passenger upstairs front|Passenger upstairs back', ['AEC Regent double-decker']],
  ['Driver|Front guard|Rear guard', ['Armoured bank van']],
  ['Driver|Commander|Passenger', ['Rolls-Royce armoured car', 'Lanchester armoured car']],
  ['Driver', ['Carden-Loyd tankette', 'Renault FT tank']],
  ['Driver|Commander', ['Vickers Medium Mk II tank', 'Vickers 6-ton light tank']],
  ['Driver (engine)|Stoker|Commander|Passenger', ['Armoured train']],
  ['Pumper 1|Pumper 2|Passenger', ['Railway handcar']],
  ['Driver|Passenger 1|Passenger 2', ['Petrol railway trolley']],
  ['Driver (engineer)|Fireman (stoker)|Passenger on footplate', ['Steam locomotive', 'Express loco (Flying Scotsman)']],
  ['Rower (steers)|Passenger aft|Passenger forward', ['Rowing boat']],
  ['Paddler (stern, steers)|Paddler (bow)', ['Canoe']],
  ['Paddler (steers)|Paddler 2|Passenger', ['Inflatable raft']],
  ['Helmsman|Sail hand|Passenger 1|Passenger 2', ['Felucca (Nile sailing boat)']],
  ['Helmsman|Sail hand|Lookout (bow)|Passenger', ['Dhow']],
  ['Helmsman|Sail hand|Lookout (bow)|Passenger in the cabin|Passenger on deck', ['Dahabeah (Nile houseboat)']],
  ['Helmsman (wheelhouse)|Engineer|Lookout (bow)|Deck passenger 1|Deck passenger 2', ['Nile steamer']],
  ['Helmsman|Passenger 1|Passenger 2|Passenger aft', ['Motor launch', 'Chris-Craft runabout', 'Riva Ariston']],
  ['Helmsman|Engineer|Deckhand 1|Deckhand 2', ['Fishing trawler', 'Tugboat']],
  ['Helmsman|Navigator|Engineer|Deckhand|Passenger', ['Steam yacht']],
  ['Helmsman|Navigator|Engineer', ['Motor torpedo boat']],
  ['Helmsman|Navigator (tactician)|Sail hand 1|Sail hand 2|Passenger', ['J-Class racing yacht']],
  ['Helmsman|Riding mechanic', ['Gar Wood Miss America', 'Miss England II']],
  ['Helmsman|Commander|Engineer', ['River gunboat (Nile)']],
  ['Aeronaut (the burner)|Basket passenger 1|Basket passenger 2', ['Hot-air balloon']],
  ['Pilot', ['Grunau Baby glider', 'Supermarine S.6B', 'Bristol Bulldog fighter', 'Hawker Fury fighter']],
  ['Pilot (helm)|Navigator|Engineer|Radio operator|Passenger 1|Passenger 2', ['Zeppelin airship']],
  ['Pilot|Passenger', ['Cierva C.30 autogiro', 'de Havilland Gipsy Moth', 'de Havilland Tiger Moth']],
  ['Pilot|Passenger 1|Passenger 2', ['de Havilland Puss Moth', 'Lockheed Vega']],
  ['Pilot|Navigator|Passenger 1|Passenger 2|Passenger 3', ['de Havilland Dragon Rapide']],
  ['Pilot|Co-pilot|Passenger 1|Passenger 2|Passenger 3', ['Ford Trimotor']],
  ['Pilot|Co-pilot|Radio operator|Passenger 1|Passenger 2|Passenger 3', ['Junkers Ju 52']],
  ['Pilot|Co-pilot|Navigator|Engineer|Passenger', ['Short Singapore flying boat']],
  ['Pilot|Navigator', ['de Havilland DH.88 Comet']],
  ['Pilot', ['Hawker Hart bomber']]
];
window.SEAT_GUN = { mg: 'Gunner (machine gun)', twin: 'Gunner (twin guns)', gat: 'Gunner (Gatling gun)', rl: 'Gunner (rocket launcher)', cn: 'Gunner (cannon)', deck: 'Gunner (deck gun)', rear: 'Rear gunner' };
/* Generic seats for a ride that is not in the list, chosen from its type letters */
window.SEAT_BY_TYPE = { f: ['Pilot', 'Passenger 1', 'Passenger 2'], n: ['Helmsman', 'Crew hand', 'Passenger 1', 'Passenger 2'], b: ['Rider', 'Pillion passenger'], c: ['Driver', 'Front passenger', 'Rear passenger 1', 'Rear passenger 2'] };
window.rideSeats = function (name, types) {
  var e = window.rideByName(name), out = null, i, k, g;
  if (e) { for (i = 0; i < window.SEAT_DEF.length && !out; i++) if (window.SEAT_DEF[i][1].indexOf(e[0]) >= 0) out = window.SEAT_DEF[i][0].split('|'); }
  if (!out) { var t = String(types || (e && e[1]) || ''); k = t.indexOf('f') >= 0 ? 'f' : t.indexOf('n') >= 0 ? 'n' : t.indexOf('b') >= 0 ? 'b' : 'c'; out = window.SEAT_BY_TYPE[k].slice(); }
  var nb = out.length;
  g = e && window.RIDE_GUNS[e[0]];
  (g || []).forEach(function (x) { if (window.SEAT_GUN[x]) out.push(window.SEAT_GUN[x]); });
  out.nb = nb;
  return out;
};
/* What a seat does: [what it is, what the player can do from it]. i is the seat's place in the list (0 steers). */
window.seatHint = function (label, i) {
  var l = String(label || '').toLowerCase();
  if (i === 0) return 'Steers. Rolls Nerves + Drive in a chase. The Director names the driver of each chase.';
  if (/gunner/.test(l)) return 'Fires the ride\u2019s gun: Nerves + Shoot. The gun\u2019s stats are in the Ride section.';
  if (/navigator|co-pilot|lookout|commander|officer|guard|tactician|conductor/.test(l)) return 'Navigates and watches: Focus + Detect, or Help the driver.';
  if (/engineer|stoker|fireman|mechanic|sail hand|pumper|pusher|deckhand|paddler|rower|crew hand|radio|aeronaut|attendant/.test(l)) return 'Keeps it going: Focus + Fix, or Brawn to haul, row and pump.';
  return 'Holds on. Can Help the driver, or Stunt (Brawn + Stunt) to climb about.';
};

/* Who sits where. party: the table's members (m.st = {o: whose ride, s: seat}). rideOf(slug) gives {n, t} for a member's ride. */
window.crewGroups = function (party, rideOf) {
  var owners = [], by = {};
  party.forEach(function (m) { if (m.st && m.st.o) { if (!by[m.st.o]) { by[m.st.o] = []; owners.push(m.st.o); } by[m.st.o].push(m); } });
  return owners.map(function (o) {
    var ow = party.filter(function (x) { return x.slug === o; })[0], r = rideOf(o) || {}, seats = window.rideSeats(r.n, r.t), crew = by[o];
    var rows = seats.map(function (s, i) { return { s: s, i: i, who: crew.filter(function (m) { return m.st.s === s; }).map(function (m) { return m.name; }) }; });
    crew.forEach(function (m) { if (seats.indexOf(m.st.s) < 0) rows.push({ s: m.st.s, i: 99, who: [m.name] }); });
    return { o: o, owner: ow ? ow.name : o, ride: r.n || 'a ride', rows: rows };
  });
};
window.crewHtml = function (party, rideOf, esc) {
  var g = window.crewGroups(party, rideOf), loose = party.filter(function (m) { return !(m.st && m.st.o); }).map(function (m) { return m.name; });
  var h = g.map(function (x) {
    return '<div class="crew"><div><b>' + esc(x.ride) + '</b> <span class="note">(' + esc(x.owner) + '\u2019s ride)</span></div><ul>' +
      x.rows.map(function (r) { return '<li><span>' + esc(r.s) + '</span> ' + (r.who.length ? '<b>' + r.who.map(esc).join(', ') + '</b>' : '<i>empty</i>') + '</li>'; }).join('') + '</ul></div>';
  }).join('');
  if (!g.length) h = '<div class="note">Nobody has taken a seat yet.</div>';
  return h + (loose.length && g.length ? '<div class="note">Not in a ride: ' + loose.map(esc).join(', ') + '.</div>' : '');
};

/* ---- Vehicle pictures: 1930s top-down illustrations (assets/vehicles/<family>.jpg), front to the right.
   slots: where each of the ride's own seats sits on the picture, as [x, y] in per cent of the picture.
   gun: where its gun seats sit, in order. A seat with no place on the picture goes in a row underneath. ---- */
(function () {
  var F = {};
  function fam(k, w, h, sz, slots, gun) { F[k] = { w: w, h: h, sz: sz, slots: slots, gun: gun || [] }; }
  fam('cart', 410, 159, 7.5, [[36, 36], [36, 64], [14, 36], [14, 64], [25, 50], [14, 50]]);
  fam('horse', 410, 159, 7.5, [[48, 48], [31, 48]]);
  fam('bike', 410, 168, 7.5, [[33, 46], [62, 50]]);
  fam('moto', 410, 121, 7.5, [[41, 52], [26, 52]], [[58, 52]]);
  fam('side', 410, 168, 7.5, [[41, 24], [27, 24], [43, 72]], [[56, 72]]);
  fam('car2', 410, 170, 7.5, [[45, 36], [45, 64], [32, 36], [32, 64]], [[32, 50]]);
  fam('racer', 410, 170, 7.5, [[37, 50]]);
  fam('car4', 410, 172, 7.5, [[46, 36], [46, 64], [25, 36], [25, 64], [47, 11]], [[36, 50], [47, 89]]);
  fam('tractor', 410, 172, 7.5, [[30, 48], [32, 22]]);
  fam('truck', 410, 169, 7.5, [[61, 34], [61, 66], [30, 35], [30, 65], [63, 14], [49, 50]], [[30, 50], [63, 87]]);
  fam('bus', 410, 169, 7.5, [[75, 34], [75, 66], [52, 50], [30, 50], [45, 11], [19, 50], [64, 50], [41, 50]], [[64, 50]]);
  fam('armcar', 410, 164, 7.5, [[72, 36], [41, 44], [22, 50], [72, 64]], [[52, 58], [86, 50]]);
  fam('tank', 410, 164, 7.5, [[74, 62], [49, 36]], [[58, 54], [76, 38]]);
  fam('rail', 450, 112, 6, [[38, 30], [38, 62], [22, 50], [60, 50]], [[72, 50], [48, 28]]);
  fam('trolley', 310, 119, 8.5, [[66, 30], [34, 62], [74, 56]]);
  fam('boatS', 410, 131, 7.5, [[53, 50], [28, 50], [69, 50]]);
  fam('boatSail', 460, 100, 6.5, [[13, 42], [56, 26], [84, 42], [31, 42], [68, 42], [22, 38], [44, 44]], [[78, 42]]);
  fam('boatFast', 410, 117, 7.5, [[50, 33], [50, 65], [33, 33], [33, 65]], [[78, 50], [20, 50]]);
  fam('boatBig', 410, 117, 7.5, [[60, 60], [46, 60], [86, 50], [20, 50], [32, 50], [69, 41], [80, 36]], [[78, 64], [90, 36]]);
  fam('balloon', 410, 125, 6.5, [[62, 50], [73, 43], [79, 57]]);
  fam('plane', 410, 125, 7.5, [[52, 49], [39, 50], [27, 52]], [[39, 50], [66, 50]]);
  fam('planeBig', 410, 116, 7.5, [[76, 38], [86, 44], [66, 45], [54, 45], [42, 45], [30, 45]], [[58, 18], [58, 80]]);
  fam('airship', 410, 116, 7, [[62, 88], [52, 88], [38, 62], [50, 62], [62, 62], [74, 62]], [[30, 70], [86, 45]]);
  window.VEH_FAMS = F;
  /* Which picture each of the 59 seat layouts uses: 'family', or ['family', [slot each seat takes]] */
  window.SEAT_FAM = [['cart', [0, 1, 5]], ['cart', [0, 5]], 'bike', ['bike', [1, 0]], 'horse', ['cart', [0, 1, 5]], ['cart', [0, 1, 5]], ['cart', [0, 1, 5]], ['cart', [0, 1, 5]], 'cart', 'moto', ['side', [0, 2, 1]], 'car2', 'car4', ['car4', [0, 1, 2, 4]], 'racer', 'car2', 'truck', ['truck', [0, 5, 1, 2]], 'tractor', ['car4', [0, 1, 2]], 'truck', 'truck', 'truck', 'bus', ['bus', [0, 5, 2, 6, 7]], ['armcar', [0, 3, 2]], 'armcar', 'tank', 'tank', ['rail', [0, 1, 3, 2]], 'trolley', 'trolley', 'rail', 'boatS', ['boatS', [1, 2]], 'boatS', ['boatSail', [0, 1, 3, 4]], ['boatSail', [0, 1, 2, 3]], 'boatSail', 'boatBig', 'boatFast', ['boatBig', [0, 1, 3, 4]], ['boatBig', [0, 5, 1, 3, 4]], 'boatFast', ['boatSail', [0, 5, 1, 6, 4]], 'boatFast', ['boatBig', [0, 5, 1]], 'balloon', 'plane', 'airship', 'plane', 'plane', ['planeBig', [0, 1, 3, 4, 5]], ['planeBig', [0, 1, 3, 4, 5]], 'planeBig', ['planeBig', [0, 1, 2, 3, 4]], 'plane', 'plane'];
  /* The picture for a ride: { fam, map, seats } (seats come from rideSeats). Animals get the horse and bikes with engines the motorbike; a ride not in the list gets one by its type letters. */
  window.rideFamily = function (name, types) {
    var e = window.rideByName(name), i, f = null, map = null, t = String(types || (e && e[1]) || '');
    if (e) for (i = 0; i < window.SEAT_DEF.length && !f; i++) if (window.SEAT_DEF[i][1].indexOf(e[0]) >= 0) {
      f = window.SEAT_FAM[i]; if (typeof f !== 'string') { map = f[1]; f = f[0]; }
      if (i === 2 && /donkey|mule|charger|thoroughbred/i.test(e[0])) f = 'horse';
      else if (i === 2 && /autocycle|velocette|guzzi|manx/i.test(e[0])) f = 'moto';
    }
    if (!f) f = t.indexOf('f') >= 0 ? 'plane' : t.indexOf('n') >= 0 ? 'boatBig' : t.indexOf('b') >= 0 ? 'moto' : 'car4';
    return { fam: f, map: map, seats: window.rideSeats(name, types) };
  };
  /* A short caption for a seat, to write beside it on the picture */
  var PQ = [[/up front/i, 'front'], [/in the middle/i, 'middle'], [/at the back/i, 'rear'], [/in the back/i, 'back'], [/beside/i, 'beside'], [/upstairs front/i, 'up front'], [/upstairs back/i, 'up back'], [/downstairs/i, 'down'], [/on the roof/i, 'roof'], [/on the (cart|bench|load)/i, '$1'], [/inside ?(\d)?/i, 'inside $1'], [/on footplate/i, 'footplate'], [/\baft\b/i, 'aft'], [/forward/i, 'fwd'], [/in the cabin/i, 'cabin'], [/on deck/i, 'deck']];
  window.seatShort = function (lb) {
    var t = String(lb || '').replace(/\s*\([^)]*\)/g, '').trim(), m, i;
    if (/gunner/i.test(t)) return /rear/i.test(t) ? 'Rear gunner' : 'Gunner';
    if (/running board/i.test(t)) return 'Running board';
    if (/mudguard/i.test(t)) return 'Mudguard';
    if (/second rider/i.test(t)) return 'Rider 2';
    t = t.replace(/^Passenger seat /i, 'Passenger ');
    m = /^Passenger (\D.*)$/i.exec(t);
    if (m) for (i = 0; i < PQ.length; i++) if (PQ[i][0].test(m[1])) return ('Pass. ' + m[1].replace(PQ[i][0], PQ[i][1])).replace(/\s+$/, '');
    if (t.length > 15) t = t.replace(/ (on|in|at) the /i, ' ').replace(/^In the /i, '');
    if (t.length > 15) t = t.replace(/passenger/i, 'pass.');
    return t.length > 17 ? t.slice(0, 16) + '\u2026' : t;
  };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  /* Draw a vehicle. o = { name, types, who(seatLabel) -> [ { name, first, img } ], mine (seat label the viewer sits in), tap (action name: seats become buttons) } */

  /* What a seat can do. Each action is [title, attribute, skill, what it is, kind]: kind 'r' is in the chase rules or the books, 'g' is a table suggestion (the Director has the last word). No attribute means no roll. */
  var SEAT_ROLES = {
    driver: { blurb: 'You steer. Only the driver pushes the ride. The Director names the driver of each chase.', acts: [
      ['Push the ride', 'nerves', 'drive', 'Your Action Roll each Action Turn. A Basic holds the Speed, a Critical adds 1, an Extreme 2, an Impossible 3. A failure takes 1 away.', 'r'],
      ['Find another way', 'focus', 'streetwise', 'Jammed streets or a blocked road in town: dive down the back alleys. In open country try Nerves + Survival.', 'r'],
      ['Ram or sideswipe', 'brawn', 'drive', 'Shove another ride off the road or into a wall. The bigger and faster you are, the better it goes.', 'g'],
      ['Stunt manoeuvre', 'nerves', 'stunt', 'A jump, a skid round a corner, a dash through a market. The Director names the price of failing.', 'g']
    ] },
    gunner: { blurb: 'You work the ride\u2019s gun. Its stats are in the Ride section.', acts: [
      ['Fire the gun', 'nerves', 'shoot', 'Pick a target: another ride, its driver, or people on foot.', 'r'],
      ['Lay down Covering Fire', 'nerves', 'shoot', 'A suppressing burst so the enemy cannot aim at your friends (see the Combat rules).', 'r'],
      ['Shoot out a tyre or the engine', 'nerves', 'shoot', 'A called shot at the other ride. Expect a harder roll.', 'g'],
      ['Help the driver', '', '', 'Say who you are helping and how. Help gives a friend +1 die, an automatic success, or the right to try at all.', 'r']
    ] },
    lookout: { blurb: 'You watch the road and help whoever needs it.', acts: [
      ['Help the driver', '', '', 'Say how you are helping, for example calling out the next turn. Help gives +1 die, an automatic success, or the right to try at all.', 'r'],
      ['Spot trouble ahead', 'focus', 'detect', 'A roadblock, an ambush, a bridge that is out.', 'g'],
      ['Read the map or the stars', 'focus', 'know', 'Find the way, work out where the road goes. In the wild try Nerves + Survival.', 'g'],
      ['Find another way', 'focus', 'streetwise', 'Jammed streets: the Rush Hour roll, if the Director calls it.', 'r']
    ] },
    crew: { blurb: 'You keep the ride going.', acts: [
      ['Fix the ride', 'focus', 'fix', 'A Critical Success repairs 1 Armor. Tell the Director, then tick it on the Ride section.', 'r'],
      ['Sudden Malfunction', 'nerves', 'fix', 'When the Director calls it: one Hero tries to put it right. Fail and the ride loses 1 Speed and 1 Armor.', 'r'],
      ['Haul, row, pump or shovel', 'brawn', 'endure', 'Muscle for the ride: rowing, pumping, stoking, hauling. Brawn + Force for one big heave.', 'g'],
      ['Help the driver', '', '', 'Help gives a friend +1 die, an automatic success, or the right to try at all.', 'r']
    ] },
    exposed: { blurb: 'You are outside the ride. It is exciting, and the road does its best to throw you off.', acts: [
      ['Hold on', 'brawn', 'endure', 'When the ride slams or lurches. For a sudden turn use Brawn + Force.', 'r'],
      ['Climb or leap to another ride', 'brawn', 'stunt', 'Climb to another seat, or jump across to the ride alongside.', 'g'],
      ['Fight someone alongside', 'brawn', 'fight', 'Punch, kick or grapple whoever is next to you on the other ride.', 'g'],
      ['Shoot from outside', 'nerves', 'shoot', 'Fire your own weapon. Expect a harder roll when the ride is moving fast.', 'g'],
      ['Help the driver', '', '', 'Shout the turns. Help gives +1 die, an automatic success, or the right to try at all.', 'r']
    ] },
    passenger: { blurb: 'You ride along, and you can still do plenty.', acts: [
      ['Help the driver', '', '', 'Say how you are helping. Help gives a friend +1 die, an automatic success, or the right to try at all.', 'r'],
      ['Shoot from the ride', 'nerves', 'shoot', 'Fire your own weapon over the side. Expect a harder roll when the ride is moving fast.', 'g'],
      ['Stay aboard', 'nerves', 'endure', 'When the ride spins or rolls (the Scramble roll). In a slam use Brawn + Endure.', 'r'],
      ['Climb about', 'brawn', 'stunt', 'Move to another seat, or onto the roof or the running board.', 'g'],
      ['Patch up a friend', 'focus', 'heal', 'First aid in the bumps. It is not easy while moving.', 'g'],
      ['Keep your head down', 'nerves', 'cool', 'Stay calm when the ride stops hard or the road is blocked.', 'r']
    ] }
  };
  window.seatRole = function (label, i) {
    var l = String(label || '').toLowerCase();
    if (i === 0) return 'driver';
    if (/gunner/.test(l)) return 'gunner';
    if (/navigator|co-pilot|lookout|commander|officer|guard|tactician|conductor/.test(l)) return 'lookout';
    if (/engineer|stoker|fireman|mechanic|sail hand|pumper|pusher|deckhand|paddler|rower|crew hand|radio|aeronaut|attendant/.test(l)) return 'crew';
    if (/running board|mudguard|roof|up behind/.test(l)) return 'exposed';
    return 'passenger';
  };
  /* The panel under a ride's picture for one seat.
     o = { label, i, types, who: [{name, slug}], pool(att, sk) -> dice or null, roll: 'action' (a die button on each roll), mine: action for "roll from my own tab", close: action name or '' } */
  window.seatPanel = function (o) {
    var role = window.seatRole(o.label, o.i), R = SEAT_ROLES[role], who = o.who || [];
    var title = o.label + (who.length ? ' \u00b7 ' + who.map(function (x) { return x.name; }).join(', ') : ' \u00b7 free seat');
    var uncommon = /[nfa]/.test(String(o.types || '')) || /pilot|aeronaut|helmsman/i.test(o.label);
    var AN = { brawn: 'Brawn', nerves: 'Nerves', smooth: 'Smooth', focus: 'Focus', crime: 'Crime' };
    var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
    var mix = function (a, k, lab) {
      if (!a) return '<span class="vp-mix">no roll</span>';
      var n = o.pool && who.length ? o.pool(a, k) : null;
      return '<span class="vp-mix">' + AN[a] + ' + ' + cap(k) + '</span>' + (n != null ? '<b class="vp-pool" title="Their dice: Attribute + Skill">' + n + '</b>' : '') +
        (o.roll && who.length && n != null ? '<button type="button" class="tb-dicebtn vp-roll" data-a="' + esc(o.roll) + '" data-at="' + a + '" data-k="' + k + '" data-l="' + esc(lab) + '" aria-label="Roll ' + esc(AN[a] + ' + ' + cap(k) + ': ' + n + ' dice') + '">\u2684</button>' : '');
    };
    var h = '<div class="vp-act" role="region" aria-label="' + esc(title) + '"><div class="vp-ah"><b>' + esc(title) + '</b>' + (o.close ? '<button type="button" class="vp-x" data-a="' + esc(o.close) + '" data-v="' + esc(o.vid || '') + '" data-s="" aria-label="Close">\u2715</button>' : '') + '</div>';
    h += '<p class="vp-bl">' + esc(R.blurb) + (uncommon && role === 'driver' ? ' Nautical, flying and armored rides are uncommon: driving one is at \u22121 unless you have the right Feat (Proven Driver, or Military Background for armored).' : '') + '</p><ul class="vp-al">';
    R.acts.forEach(function (a) {
      h += '<li><div class="vp-an"><b>' + esc(a[0]) + '</b>' + mix(a[1], a[2], a[0]) + (a[4] === 'g' ? '<em class="vp-g" title="Not a printed rule: a suggestion for the table">suggestion</em>' : '') + '</div><p>' + esc(a[3]) + '</p></li>';
    });
    h += '</ul>';
    if (o.mine && who.length && o.pool) h += '<button type="button" class="tb-mini vp-go" data-a="' + esc(o.mine) + '" data-v="' + esc(o.vid || '') + '" data-s="' + esc(o.label) + '">Open my tab to roll</button>';
    var rx = window.CHASE_RX || [];
    h += '<details class="vp-rxd"><summary>When the road hits back (Reaction Turn)</summary><p class="vp-fn">The Director calls a Dangerous Reaction. ' + (role === 'driver' ? 'The driver rolls the first mix, everyone else the second.' : 'You roll the second mix; the driver rolls the first.') + '</p><ul class="vp-al">';
    rx.forEach(function (x) {
      var m = String(x[role === 'driver' ? 1 : 2]).split(' + '), a = m[0].toLowerCase(), k = (m[1] || '').toLowerCase();
      h += '<li><div class="vp-an"><b>' + esc(x[0]) + '</b>' + mix(a, k, x[0]) + '</div></li>';
    });
    h += '</ul></details><p class="vp-fn">Any Attribute can be paired with any Skill. These are the usual mixes; the Director has the last word.</p>' + (window.ruleRef ? window.ruleRef(['chase', 'help', 'skills']) : '') + '</div>';
    return h;
  };
  /* Seat circles are drawn 50% bigger than the base size so portraits can be recognised, but never so big that two seats touch */
  window.seatSize = function (f, pts) {
    var min = 1e9, i, j, W = 100, H = 100 * f.h / f.w;
    for (i = 0; i < pts.length; i++) for (j = i + 1; j < pts.length; j++) {
      var d = Math.sqrt(Math.pow((pts[i][0] - pts[j][0]) * W / 100, 2) + Math.pow((pts[i][1] - pts[j][1]) * H / 100, 2));
      if (d > 0.5 && d < min) min = d;
    }
    return Math.max(f.sz, Math.min(f.sz * 1.5, min * 1.0));
  };
  window.vehPic = function (o) {
    var rf = window.rideFamily(o.name, o.types), f = F[rf.fam], seats = rf.seats, nb = seats.nb == null ? seats.length : seats.nb, art = '', extra = '', key = '', panel = '';
    var usedPts = [];
    seats.forEach(function (lb, i) { var q = i < nb ? f.slots[rf.map ? rf.map[i] : i] : f.gun[i - nb]; if (q) usedPts.push(q); });
    var szE = window.seatSize(f, usedPts);
    var Wp = 400, Hp = Wp * f.h / f.w, rad = Math.max(12, szE / 100 * Wp / 2), boxes = [], lpos = {};
    var slotOf = function (i) { return i < nb ? f.slots[rf.map ? rf.map[i] : i] : f.gun[i - nb]; };
    seats.forEach(function (lb, i) { var q = slotOf(i); if (q) boxes.push({ x0: q[0] / 100 * Wp - rad, x1: q[0] / 100 * Wp + rad, y0: q[1] / 100 * Hp - rad, y1: q[1] / 100 * Hp + rad }); });
    var hit = function (a, b) { var w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return w > 0 && h > 0 ? w * h : 0; };
    seats.forEach(function (lb, i) {
      var q = slotOf(i); if (!q) return;
      var cx = q[0] / 100 * Wp, cy = q[1] / 100 * Hp, lw = 5.4 * window.seatShort(lb).length + 8, lh = 13, best = null;
      [['b', cx - lw / 2, cy + rad + 2], ['t', cx - lw / 2, cy - rad - 2 - lh], ['r', cx + rad + 3, cy - lh / 2], ['l', cx - rad - 3 - lw, cy - lh / 2]].forEach(function (c) {
        var r = { x0: c[1], x1: c[1] + lw, y0: c[2], y1: c[2] + lh }, pen = 0;
        boxes.forEach(function (b) { pen += hit(r, b) * 3; });
        Object.keys(lpos).forEach(function (k) { pen += hit(r, lpos[k].r) * 6; });
        if (r.x0 < 0) pen += -r.x0 * 40; if (r.x1 > Wp) pen += (r.x1 - Wp) * 40; if (r.y0 < -4) pen += (-4 - r.y0) * 30; if (r.y1 > Hp + 6) pen += (r.y1 - Hp - 6) * 30;
        if (!best || pen < best.pen - 0.001) best = { pen: pen, d: c[0], r: r };
      });
      lpos[i] = best;
    });
    seats.forEach(function (lb, i) {
      var p = slotOf(i);
      var who = o.who ? o.who(lb) : [], w = who[0], tappable = o.tap && (!w || o.mine === lb), info = !tappable && o.info;
      var face = w ? (w.img ? '<img src="' + esc(w.img) + '" alt="">' : '<span>' + esc(w.txt || String(w.name || '?').slice(0, 1)) + '</span>') : '';
      var cls = 'vp-s' + (w ? ' on' : '') + (o.mine === lb ? ' me' : '') + (who.length > 1 ? ' two' : '') + (o.sel === lb ? ' sel' : '') + (info ? ' inf' : '');
      var tip = lb + (who.length ? ': ' + who.map(function (x) { return x.name; }).join(', ') : ': free');
      var pos = p ? ' style="left:' + p[0] + '%;top:' + p[1] + '%;width:' + f.sz + '%"' : '';
      var el = (tappable ? '<button type="button" data-a="' + esc(o.tap) + '" aria-pressed="' + (o.mine === lb) + '"' : info ? '<button type="button" data-a="' + esc(o.info) + '" data-v="' + esc(o.vid || '') + '" aria-pressed="' + (o.sel === lb) + '"' : '<span') + ' data-s="' + esc(lb) + '" class="' + cls + '"' + pos + ' title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + face + (who.length > 1 ? '<i>' + who.length + '</i>' : '') + '<em class="vp-l ' + (lpos[i] ? lpos[i].d : 'b') + '">' + esc(window.seatShort(lb)) + '</em>' + (tappable || info ? '</button>' : '</span>');
      if (p) art += el; else extra += el;
      var kt = esc(lb) + (who.length ? ' \u00b7 ' + esc(who.map(function (x) { return x.first || x.name; }).join(', ')) : '');
      key += '<li class="' + (w ? 'on' : '') + (o.sel === lb ? ' sel' : '') + '">' + (o.info ? '<button type="button" class="vp-kb" data-a="' + esc(o.info) + '" data-v="' + esc(o.vid || '') + '" data-s="' + esc(lb) + '" aria-pressed="' + (o.sel === lb) + '">' + kt + '</button>' : kt) + '</li>';
      if (o.sel === lb && o.panel) panel = o.panel(lb, i, who);
    });
    return '<div class="vp" data-v="' + esc(o.vid || '') + '"><div class="vp-art" style="aspect-ratio:' + f.w + ' / ' + f.h + '"><img src="assets/vehicles/' + rf.fam + '.jpg" alt="" draggable="false">' + art + '</div>' + (extra ? '<div class="vp-ex">' + extra + '</div>' : '') + '<ol class="vp-key">' + key + '</ol>' + panel + '</div>';
  };
  /* Portraits to drag onto a seat. toks = [ { id, name, img, on } ] */
  window.vehTray = function (toks) {
    if (!toks || !toks.length) return '';
    return '<div class="vp-tray" aria-label="Drag a portrait onto a seat">' + toks.map(function (t) {
      return '<span class="vp-tok' + (t.on ? ' on' : '') + (t.cls ? ' ' + t.cls : '') + '" data-who="' + esc(t.id) + '" title="' + esc(t.name) + ': drag onto a seat">' + (t.img ? '<img src="' + esc(t.img) + '" alt="" draggable="false">' : '<span>' + esc(t.txt || String(t.name || '?').slice(0, 1)) + '</span>') + '</span>';
    }).join('') + '<span class="vp-hint">' + (toks.some(function (t) { return t.cls && /npc/.test(t.cls); }) ? 'Drag a portrait onto a seat, or the NPC token to add someone who is not in the party.' : 'Drag a portrait onto a seat, or tap a seat.') + '</span></div>';
  };
  /* Pointer drag (mouse and touch) from a .vp-tok onto a seat of a .vp picture. drop(who, vehicleId, seatLabel) */
  window.vehDrag = function (root, drop) {
    var ghost = null, who = '', src = null;
    function at(x, y) { var el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.vp-s[data-s]') : null; }
    function clear() { var o = root.querySelectorAll ? root.querySelectorAll('.vp-s.hot') : []; for (var i = 0; i < o.length; i++) o[i].classList.remove('hot'); }
    function move(e) {
      if (!ghost) return; ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; clear();
      var s = at(e.clientX, e.clientY); if (s && (!s.classList.contains('on') || s.classList.contains('me'))) s.classList.add('hot');
    }
    function end(e, ok) {
      if (!ghost) return; var s = ok ? at(e.clientX, e.clientY) : null;
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', cancel);
      ghost.remove(); ghost = null; clear(); if (src) src.classList.remove('lift'); src = null;
      if (s && (!s.classList.contains('on') || s.classList.contains('me'))) { var v = s.closest('.vp'); if (v) drop(who, v.dataset.v, s.dataset.s); }
      who = '';
    }
    function up(e) { end(e, true); }
    function cancel(e) { end(e, false); }
    root.addEventListener('pointerdown', function (e) {
      var t = e.target.closest ? e.target.closest('.vp-tok') : null; if (!t || (e.button != null && e.button > 0) || ghost) return;
      who = t.dataset.who; src = t; e.preventDefault();
      ghost = t.cloneNode(true); ghost.className = 'vp-tok vp-ghost'; ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; document.body.appendChild(ghost);
      src.classList.add('lift');
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', cancel);
    });
  };
  /* Everything that carries people: each member's own ride, plus the Director's extra vehicles. rideOf(slug) -> {n,t}|null */
  window.vehList = function (party, vehicles, rideOf) {
    var out = [], cnt = {};
    (party || []).forEach(function (m) { var r = rideOf(m.slug); if (r && (r.n || r.t)) out.push({ id: m.slug, n: r.n || '', t: r.t || '', own: m.slug, nm: m.name }); });
    (vehicles || []).forEach(function (v) { if (v && v.id) out.push({ id: v.id, n: v.r || '', t: v.t || '', own: '' }); });
    out.forEach(function (v) { var k = v.n || 'A ride'; cnt[k] = (cnt[k] || 0) + 1; });
    var seen = {};
    out.forEach(function (v) { var k = v.n || 'A ride'; seen[k] = (seen[k] || 0) + 1; v.label = k + (v.own ? ' (' + String(v.nm || '').split(' ')[0] + '\u2019s)' : (cnt[k] > 1 ? ' #' + seen[k] : '')); });
    return out;
  };
})();
