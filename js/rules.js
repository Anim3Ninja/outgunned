/* Where each rule is in the books. Generated from rules_data.json: pages are the printed page numbers.
   A = Outgunned Adventure, C = Outgunned (core rulebook). */
(function () {
  const R = {"actions": {"label": "Action and Reaction Rolls", "A": "64-65", "C": "60-61"}, "skills": {"label": "Attributes and Skills", "A": "50-51", "C": "46-47"}, "difficulty": {"label": "Roll difficulty", "A": "66-69", "C": "62-65"}, "dice": {"label": "Success levels (matching dice)", "A": "70", "C": "66"}, "threeone": {"label": "Three = One (3 Basic = 1 Critical)", "A": "71", "C": "67"}, "reroll": {"label": "Re-roll, Free Re-roll and All In", "A": "72-73", "C": "68-69"}, "extra": {"label": "Extra successes buy extra actions", "A": "76", "C": "72"}, "failure": {"label": "Failure", "A": "78-79", "C": "76-77"}, "luck": {"label": "Luck", "A": "80"}, "spotlight": {"label": "Spotlight", "A": "81", "C": "75"}, "help": {"label": "Help and Hindrance", "A": "82-83", "C": "73"}, "dangerous": {"label": "Dangerous Rolls", "A": "86-87", "C": "80-81"}, "damage": {"label": "Damage Control", "A": "88"}, "grit": {"label": "Grit, Bad Box and Hot Box", "A": "87-89", "C": "82-83"}, "recover": {"label": "Recovering Grit", "A": "89"}, "conditions": {"label": "Conditions", "A": "96-99", "C": "88-93"}, "uncommon": {"label": "Uncommon Conditions (Relaxed, Poisoned, Stunned, Frozen, Weak)", "A": "100-101"}, "roulette": {"label": "Death Roulette and Left for Dead", "A": "102-103", "C": "94-95"}, "extended": {"label": "Extended Rolls", "A": "118-121"}, "opposed": {"label": "Opposed Rolls", "A": "122-125"}, "temple": {"label": "The Temple", "A": "146-147"}, "traps": {"label": "Traps", "A": "148-151"}, "run": {"label": "Run!", "A": "164-167"}, "runspecial": {"label": "Run special actions", "A": "168-169"}, "chase": {"label": "Ride chases: Need and Speed", "C": "150-159"}, "chaseloss": {"label": "Losing a chase, Countdown, Minimum Speed", "C": "155"}, "chasereact": {"label": "Chase Reaction Rolls", "C": "153"}, "chasestart": {"label": "Starting Speed, several rides", "C": "158"}, "chasefoot": {"label": "Chases without a ride, Carmageddon", "C": "159"}, "chasefeat": {"label": "Chase Feats (Car Jump, Crazy Stunt, Spinout, Full Throttle!)", "C": "105-106"}, "gamble": {"label": "Gamble (Speed 5 and Top Speed)", "C": "86-87, 154"}, "chasespecial": {"label": "Special Actions during a chase", "C": "160-161"}, "campaign": {"label": "Cinematic Campaign", "A": "198-199"}, "pnr": {"label": "Point of No Return", "A": "200"}, "mot": {"label": "Moment of Truth", "A": "201"}, "journal": {"label": "Travel Journal", "A": "203"}, "rival": {"label": "The Rival (Desire, Strong Spots, Weak Spot)", "A": "212-215"}, "enemygrit": {"label": "Enemy Grit and Defense", "A": "105-107"}, "support": {"label": "Supporting Characters", "C": "176-177"}, "heat": {"label": "Heat", "A": "220-221"}, "heatpoints": {"label": "Heat Points and what they buy", "A": "222"}, "appointments": {"label": "Important Appointments", "A": "223"}, "camp": {"label": "Camp (rests, Camp Actions)", "A": "224-227"}, "combat": {"label": "Enemies and combat (Action Turn, Reaction Turn)", "A": "104-113", "C": "114-117"}, "cover": {"label": "Cover", "A": "77"}};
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
  g = e && window.RIDE_GUNS[e[0]];
  (g || []).forEach(function (x) { if (window.SEAT_GUN[x]) out.push(window.SEAT_GUN[x]); });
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
