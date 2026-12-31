// Zasady gry. Dwa tryby:
//  1) uproszczone (jak dotąd): Rules.start(kind) bez opcji – 8 bil i snooker, nic się nie zmienia;
//  2) zawodowe (opt.pro): przepisy WPA dla 8, 9 i 10 bil oraz przepisy WPBSA dla snookera.
//
// ======================= API =======================
// Rules.start(kind, opt) -> st
//    kind: 'pool' | 'snooker';  opt = { game: '8'|'9'|'10' (tylko pool), pro: true, breaker: 0|1, rules: {...flagi}, warned: [bool, bool] }
//    Bez opt zwraca dokładnie stary stan. Z opt: st.game ('8'|'9'|'10'|'snooker'), st.breaker, st.turn = breaker.
//    game '9'/'10' bez pro = wersja towarzyska (bez deklaracji, wypchnięcia, trzech fauli i decyzji; st.pending zawsze null).
// Rules.rack(w, st, rnd)        ustawia bile dla dyscypliny na świecie z P.rack(P.makeWorld(kind), rnd); bile spoza dyscypliny
//                               są poza grą tak jak wbite: on=false, mov=false, off=false, pot=-1 (nie liczone i nie rysowane).
// Rules.evaluate(w, st, from, o) -> komunikat (po polsku, '' gdy nic do powiedzenia)
//    o = { call: { ball, pocket } | null     deklaracja (10 bil, 8 bil); null = odstawna (8 bil) / nic nie zadeklarowano;
//                                             brak pola = „oczywiste uderzenie” (liczy się bila grana, w dowolnej łuzie);
//          push: true                         wypchnięcie (9/10 bil, tylko gdy st.push);
//          nominate: id                       snooker: kolor wybrany po czerwonej (brak = pierwsza trafiona bila);
//          free: id | null                    snooker: bila nominowana jako wolna (brak = pierwsza trafiona, jeśli nie jest „on”);
//          before: [{x, y, on}, ...]          układ bil sprzed uderzenia (w kolejności w.balls) – do oceny missa i do „replace”;
//          rnd }                              losowanie przy dogrywce na czarnej
// Rules.decide(w, st, option, extra) -> komunikat   stosuje wybór z st.pending (extra: { before, rnd })
// Rules.concede(st, player) -> komunikat            poddanie partii / frejma
// Rules.timeFoul(w, st) -> komunikat                faul bez uderzenia (przekroczony czas)
// Rules.remaining(w, st) -> punkty pozostałe na stole (snooker);  Rules.snookersNeeded(w, st, player) -> ile snookerów potrzeba (0 = żadnego)
// Rules.snookered(w, st) -> czy grający nie widzi w pełni żadnej bili „on” (snooker)
// Rules.lowest(w, st) -> najniższa bila na stole (9/10 bil);  Rules.inGame(st, id);  Rules.ids(st) -> numery bil dyscypliny
// Rules.target, Rules.canPlace, Rules.put, Rules.summary – jak dotąd (canPlace zna linię bazy, pole rozbicia i pole D).
//
// Pola stanu (tryb zawodowy): st.pro, st.game, st.rules, st.breaker, st.first (uderzenie otwierające), st.hand (biała z ręki),
//    st.headString (biała z ręki tylko zza linii bazy), st.push (wolno teraz zagrać wypchnięcie), st.fouls[gracz] (faule z rzędu),
//    st.group (8 bil), st.over (tekst) + st.winner (0|1|null) + st.reason, st.pending, st.innings[gracz] (podejścia do stołu),
//    st.breakAndRun (rozbijający jeszcze nie oddał stołu), st.racks (ile razy ustawiano bile), snooker: st.score, st.on, st.brk,
//    st.free (wolno nominować wolną bilę), st.miss (missy z rzędu z pełnym widokiem), st.respot (dogrywka na czarnej), st.best[gracz].
// st.last po każdym evaluate: { potted: [id...], points, foul, why, kept, breakNow, breakEnd, penalty (snooker: punkty kary), miss, push,
//    wrong, illegalBreak, warning ('softBreak'), breakAndRun, runOut (po końcu partii w pool), decision (ostatni wybór z decide) }.
//    Po poddaniu: st.conceded = gracz, st.reason = 'Poddanie'. Także stare zasady dostają po evaluate st.last { potted, points, foul, kept,
//    breakNow }, st.innings i st.winner – reszta ich stanu i komunikaty są bez zmian.
//
// Decyzje: st.pending = { who, type, options, by, ... }; st.turn === who do czasu Rules.decide. Typy:
//    'afterPush'      (9/10 bil)  ['accept', 'pass']            po wypchnięciu: gram / oddaję
//    'illegalBreak'   (9 bil)     ['accept', 'pass']            rozbicie bez trzech bil za linią bazy (po 'accept' bez wypchnięcia)
//    'wrongBall10'    (10 bil)    ['take', 'pass']              bila wbita niezgodnie z deklaracją
//    'eightOnBreak'   (8 bil)     ['spot', 'rebreak']           ósemka z rozbicia; pole foul: true = wybiera przeciwnik (po 'spot' biała zza linii bazy)
//    'breakFoul8'     (8 bil)     ['accept', 'hand'] (+ 'rerack', 'rerackOpp')   faul przy rozbiciu
//    'illegalBreak8'  (8 bil)     ['accept', 'rerack', 'rerackOpp']              mniej niż cztery bile przy bandach
//    'afterFoul'      (snooker)   ['play', 'playAgain'] (+ 'replace' gdy miss)   pola: freeBall, miss, points, warn
//    'respotBlack'    (snooker)   ['first', 'second']           remis: czarna wraca na punkt, losowanie wybrało „who”
//
// Flagi st.rules (domyślnie przepisy WPA z 21.10.2026 / WPBSA):
//    9 bil:  nineOnSpot: true (dziewiątka na punkcie; false = jedynka na punkcie, jak przed 2026), threePoint: true (reguła trzech bil,
//            regulamin WPA nr 16), goldenBreak: true (dziewiątka z prawidłowego rozbicia wygrywa), breakBox: false (pole rozbicia),
//            breakBoxHalf: 0.2286 (połowa szerokości pola, m), twoWing: false (dwójka z tyłu albo na skrzydle), forceBreak: 0
//            (najmniejsza prędkość kija przy rozbiciu jako ułamek vmax; pierwsze słabe rozbicie = ostrzeżenie, drugie = faul).
//            World Nineball Tour 2026: { breakBox: true, nineOnSpot: true, threePoint: false, forceBreak: 0.6 }.
//    10 bil: tenLast: true (dziesiątka wygrywa tylko jako ostatnia bila; false = każda zadeklarowana), tenTwoThree: false (2 i 3 w tylnych rogach).
//    snooker: reds: 15 (6 albo 10 = krótsze odmiany), shootOut: false (Shoot Out: po faulu biała z ręki w dowolnym miejscu, bez
//            „play again” i missa, każde uderzenie musi dojść do bandy albo wbić bilę, faul czasowy co najmniej 5 pkt).
//
// Uproszczenia: nie ma bili stykającej się (touching ball), podwójnego trafienia, pchnięcia, niedozwolonego skoku w snookerze
//    ani jednoczesnego trafienia dwóch bil – silnik ich nie rozróżnia. Pat (stalemate) i limit czasu zostają po stronie gry
//    (Rules.timeFoul nalicza faul za czas). Miss w snookerze: ogłaszany zawsze, gdy bila „on” nie została trafiona jako pierwsza, o ile
//    nikt nie potrzebował snookerów (nie ma oceny „czy dało się trafić”); trzy missy z pełnym widokiem oddają frejma.
//    Snooker: gdy zostaje sama czarna, a różnica przekracza 7 pkt, frejm kończy się od razu. Kolor po czerwonej: bez o.nominate liczy się
//    pierwszy trafiony kolor; faul bez nominacji i bez trafionego koloru kosztuje 7 pkt (przepis o faulu przed nominacją).
//    Bez o.call (8 i 10 bil) przyjmuje się „oczywiste uderzenie”: zamiar zgodny z tym, co wpadło prawidłowo. Pole rozbicia sprawdza tylko
//    canPlace. Reguła trzech bil liczy bile wbite i te, które dotknęły czegoś za linią bazy albo tam się zatrzymały. Prośby o inne
//    ustawienie bil (WPA 1.6) i punkt „bila najbliżej punktu” nie są modelowane.
(function (root) {
'use strict';
const P = typeof module !== 'undefined' ? require('./physics.js') : root.Physics;
const NAMES = { 2: 'żółta', 3: 'zielona', 4: 'brązowa', 5: 'niebieska', 6: 'różowa', 7: 'czarna' };
const isRed = id => id >= 11, val = id => isRed(id) ? 1 : id;

// ================= zasady uproszczone (bez zmian) =================
function start0(kind) {
  return kind === 'snooker' ? { kind, turn: 0, score: [0, 0], on: 'red', brk: 0, hand: true, over: null }
    : { kind, turn: 0, group: [null, null], first: true, hand: true, over: null };
}
function summary(w, from) {
  const ev = w.events.slice(from || 0), f = ev.find(e => e.type === 'ball' && (e.a === 0 || e.b === 0)), i = ev.indexOf(f);
  return { first: f ? (f.a === 0 ? f.b : f.a) : null, pots: ev.filter(e => e.type === 'pot').map(e => e.a), off: ev.filter(e => e.type === 'off').map(e => e.a), rail: !!f && ev.slice(i).some(e => e.type === 'cushion') };
}
function respot(w, id) {
  const b = w.balls.find(q => q.id === id), s = P.spots(w.T), R = w.T.spec.R; let pos = null;
  for (const v of [id, 7, 6, 5, 4, 3, 2]) if (P.free(w, s[v][0], s[v][1], id)) { pos = s[v]; break; }
  if (!pos) { let x = s[id][0]; while (x < w.T.spec.L / 2 - R && !P.free(w, x, s[id][1], id)) x += 0.002; pos = [x, s[id][1]]; }
  put(b, pos[0], pos[1], R);
}
function put(b, x, y, R) { Object.assign(b, { x, y, z: R, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: true, off: false, mov: false, pk: null, sunk: false, pot: -1 }); }
function placeCue(w, st) {
  const cb = w.balls[0], R = w.T.spec.R, s = P.spots(w.T), L = w.T.spec.L;
  const bx = st.kind === 'snooker' ? s.baulk : -L / 4;
  for (let i = 0; i < 400; i++) { const y = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.004 - (st.kind === 'snooker' ? 0.15 : 0); if (P.free(w, bx, y, 0) && (st.kind !== 'snooker' || Math.abs(y) < s.D)) { put(cb, bx, y, R); return; } }
}
const canPlace0 = (w, st, x, y) => { const s = P.spots(w.T); return P.free(w, x, y, 0) && (st.kind !== 'snooker' || (x <= s.baulk && Math.hypot(x - s.baulk, y) <= s.D)); };

function snooker(w, st, r) {
  const cue = r.pots.includes(0) || r.off.includes(0), balls = r.pots.filter(i => i), off = r.off.filter(i => i);
  const redsLeft = () => w.balls.filter(b => isRed(b.id) && b.on).length, on = st.on;
  const okId = id => on === 'red' ? isRed(id) : on === 'colour' ? !isRed(id) : id === on;
  let foul = 0; const pen = id => { foul = Math.max(foul, 4, id ? val(id) : 0, typeof on === 'number' ? on : 0); };
  if (cue) pen(r.first); if (r.first === null) pen(); else if (!okId(r.first)) pen(r.first);
  const nominated = on === 'colour' ? r.first : on;
  for (const id of balls) if (on === 'red' ? !isRed(id) : id !== nominated) pen(id);
  for (const id of off) pen(id);
  const colours = balls.concat(off).filter(i => !isRed(i));
  let msg = '';
  if (foul) {
    st.score[1 - st.turn] += foul; colours.sort((a, b) => b - a).forEach(i => respot(w, i));
    msg = `Faul, ${foul} pkt dla przeciwnika`;
    if (on === 7 && !redsLeft()) { st.over = st.score[0] === st.score[1] ? 'Remis' : `Wygrywa gracz ${st.score[0] > st.score[1] ? 1 : 2}`; }
    st.on = redsLeft() ? 'red' : typeof on === 'number' ? on : 2; st.turn = 1 - st.turn; st.brk = 0; st.hand = cue;
  } else if (balls.length) {
    const pts = balls.reduce((a, i) => a + val(i), 0); st.score[st.turn] += pts; st.brk += pts; st.hand = false;
    msg = `+${pts}, brejk ${st.brk}`;
    if (on === 'red') st.on = 'colour';
    else if (on === 'colour') { colours.forEach(i => respot(w, i)); st.on = redsLeft() ? 'red' : 2; }
    else if (on === 7) st.over = st.score[0] === st.score[1] ? 'Remis' : `Wygrywa gracz ${st.score[0] > st.score[1] ? 1 : 2}`;
    else st.on = on + 1;
  } else { st.on = redsLeft() ? 'red' : typeof on === 'number' ? on : 2; st.turn = 1 - st.turn; st.brk = 0; st.hand = false; msg = ''; }
  if (cue) placeCue(w, st);
  return msg;
}
function eight(w, st, r) {
  const me = st.turn, cue = r.pots.includes(0) || r.off.includes(0), G = id => id === 0 || id === 8 ? null : id < 8 ? 'pełne' : 'połówki';
  const mine = st.group[me], left = g => w.balls.filter(b => b.on && G(b.id) === g).length;
  const potsMine = r.pots.filter(i => mine && G(i) === mine).length, had8 = mine && left(mine) + potsMine === 0;
  const eightGone = r.pots.includes(8) || r.off.includes(8);
  let why = '';
  if (cue) why = 'biała w łuzie'; else if (r.first === null) why = 'brak trafienia';
  else if (r.off.length) why = 'bila poza stołem';
  else if (!st.first && mine && !had8 && G(r.first) !== mine) why = 'zła bila pierwsza';
  else if (!st.first && mine && had8 && r.first !== 8) why = 'najpierw czarna';
  else if (!st.first && !mine && r.first === 8) why = 'czarna trafiona pierwsza';
  else if (!r.rail && !r.pots.length) why = 'żadna bila nie doszła do bandy';
  if (eightGone) {
    if (st.first) { const b = w.balls.find(q => q.id === 8), R = w.T.spec.R; let x = w.T.spec.L / 4; while (!P.free(w, x, 0, 8)) x += 0.002; put(b, x, 0, R); }
    else { st.over = `Wygrywa gracz ${(had8 && !why ? me : 1 - me) + 1}`; if (cue) placeCue(w, st); return st.over; }
  }
  const obj = r.pots.filter(i => G(i)); let keep = false, msg = '';
  if (!why && obj.length) {
    if (st.first) keep = true;
    else if (!mine) { const g = G(obj[0]); st.group[me] = g; st.group[1 - me] = g === 'pełne' ? 'połówki' : 'pełne'; keep = true; msg = `Gracz ${me + 1}: ${g}`; }
    else keep = potsMine > 0;
  }
  st.first = false; st.hand = !!why; if (!keep) st.turn = 1 - me; if (why) msg = `Faul: ${why}`;
  if (cue) placeCue(w, st);
  return msg;
}

// ================= tryb zawodowy: wspólne =================
const DEF = {
  '8': {},
  '9': { nineOnSpot: true, threePoint: true, goldenBreak: true, breakBox: false, breakBoxHalf: 0.2286, twoWing: false, forceBreak: 0 },
  '10': { tenLast: true, tenTwoThree: false },
  snooker: { reds: 15, shootOut: false }
};
const GRP = id => id === 0 || id === 8 ? null : id < 8 ? 'pełne' : 'połówki';
const ballOf = (w, id) => w.balls.find(b => b.id === id);
const modern = st => !!st.pro || st.game === '9' || st.game === '10';
const ids = st => st.kind === 'snooker' ? [2, 3, 4, 5, 6, 7].concat(Array.from({ length: Math.max(1, Math.min(15, (st.rules && st.rules.reds) || 15)) }, (_, i) => 11 + i))
  : Array.from({ length: st.game === '9' ? 9 : st.game === '10' ? 10 : 15 }, (_, i) => i + 1);
const inGame = (st, id) => id === 0 || ids(st).includes(id);
const lowest = (w, st) => { let m = null; for (const b of w.balls) if (b.on && b.id && inGame(st, b.id) && (m === null || b.id < m)) m = b.id; return m; };

function start(kind, opt) {
  if (!opt) return start0(kind);
  const pro = !!opt.pro, br = opt.breaker ? 1 : 0, st = start0(kind === 'snooker' ? 'snooker' : 'pool');
  st.game = st.kind === 'snooker' ? 'snooker' : ['8', '9', '10'].includes(String(opt.game)) ? String(opt.game) : '8';
  st.turn = st.breaker = br;
  if (!pro && st.game !== '9' && st.game !== '10') return st;          // stare zasady, tylko z nazwą dyscypliny i rozbijającym
  Object.assign(st, { pro, rules: Object.assign({}, DEF[st.game], opt.rules || {}), winner: null, reason: null, pending: null, last: null, innings: br ? [0, 1] : [1, 0], at: br, racks: 1 });
  if (st.kind === 'snooker') Object.assign(st, { first: true, free: false, miss: 0, respot: false, best: [0, 0], sight: { full: true } });
  else Object.assign(st, { fouls: [0, 0], push: false, headString: false, breakAndRun: true, warned: [!!(opt.warned && opt.warned[0]), !!(opt.warned && opt.warned[1])] });
  return st;
}

// ustawienie bil dla dyscypliny (ten sam odstęp co w P.rack)
function rack(w, st, rnd) {
  rnd = rnd || Math.random; const T = w.T, R = T.spec.R, L = T.spec.L, e = 0.00008, d = 2 * R + e * 1.6, dx = d * 0.8660254, jit = () => (rnd() - .5) * e * .5;
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const away = b => Object.assign(b, { x: 0, y: 0, z: -1, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, on: false, mov: false, off: false, pk: null, sunk: false, pot: -1 });
  const lay = (x0, rows, order) => { let k = 0; rows.forEach((n, r) => { for (let i = 0; i < n; i++) { const b = ballOf(w, order[k++]); if (b) put(b, x0 + r * dx + jit(), (i - (n - 1) / 2) * d + jit(), R); } }); };
  const rules = st.rules || {}, game = st.game || (st.kind === 'snooker' ? 'snooker' : '8'), used = ids(st);
  for (const b of w.balls) if (b.id && !used.includes(b.id)) away(b);
  if (st.kind === 'snooker') {
    const s = P.spots(T), reds = used.filter(isRed), rows = []; let n = reds.length;
    for (let r = 1; n > 0; r++) { rows.push(Math.min(r, n)); n -= r; }
    put(w.balls[0], s.baulk, -0.15, R); for (let v = 2; v <= 7; v++) put(ballOf(w, v), s[v][0], s[v][1], R);
    lay(s[6][0] + 2 * R + 0.001, rows, reds); return w;
  }
  put(w.balls[0], -L / 4, 0, R);
  if (game === '9') {
    const slots = new Array(9).fill(0), rest = mix([3, 4, 5, 6, 7, 8]); slots[0] = 1; slots[4] = 9;
    const two = rules.twoWing ? [8, 3, 5][Math.floor(rnd() * 3)] : null; if (two !== null) slots[two] = 2; else rest.splice(Math.floor(rnd() * 7), 0, 2);
    for (let i = 0; i < 9; i++) if (!slots[i]) slots[i] = rest.shift();
    lay(rules.nineOnSpot === false ? L / 4 : L / 4 - 2 * dx, [1, 2, 3, 2, 1], slots);
  } else if (game === '10') {
    const slots = new Array(10).fill(0); let rest = mix([2, 3, 4, 5, 6, 7, 8, 9]); slots[0] = 1; slots[4] = 10;
    if (rules.tenTwoThree) { const s = rnd() < .5; slots[6] = s ? 2 : 3; slots[9] = s ? 3 : 2; rest = rest.filter(i => i > 3); }
    for (let i = 0; i < 10; i++) if (!slots[i]) slots[i] = rest.shift();
    lay(L / 4, [1, 2, 3, 4], slots);
  } else {
    const slots = new Array(15).fill(0), sol = mix([1, 2, 3, 4, 5, 6, 7]), str = mix([9, 10, 11, 12, 13, 14, 15]), s = rnd() < .5;
    slots[4] = 8; slots[10] = s ? sol.pop() : str.pop(); slots[14] = s ? str.pop() : sol.pop();
    const rest = mix(sol.concat(str)); for (let i = 0; i < 15; i++) if (!slots[i]) slots[i] = rest.shift();
    lay(L / 4, [1, 2, 3, 4, 5], slots);
  }
  return w;
}

// fakty z uderzenia potrzebne przepisom
function facts(w, from) {
  const ev = w.events.slice(from || 0), R = w.T.spec.R, HS = -w.T.spec.L / 4;
  const f = { first: null, firstX: null, pots: [], off: [], potAt: {}, rail: false, anyRail: false, railed: [], cross: [], cueCross: false, V: 0, struck: false };
  const add = (a, id) => { if (id && !a.includes(id)) a.push(id); };
  for (const e of ev) {
    if (e.type === 'cue') { f.V = e.v || 0; f.struck = true; }
    else if (e.type === 'ball') {
      if (f.first === null && (e.a === 0 || e.b === 0)) { f.first = e.a === 0 ? e.b : e.a; if (e.x != null) f.firstX = e.a === 0 ? e.x + e.nx * R : e.x - e.nx * R; }
      if (e.x != null) { if (e.x - e.nx * R < HS) add(f.cross, e.a); if (e.x + e.nx * R < HS) add(f.cross, e.b); }
    } else if (e.type === 'cushion') { f.anyRail = true; if (f.first !== null) f.rail = true; else if (e.a === 0 && e.x > HS) f.cueCross = true; add(f.railed, e.a); if (e.x < HS) add(f.cross, e.a); }
    else if (e.type === 'pot') { f.pots.push(e.a); f.potAt[e.a] = e.p; add(f.railed, e.a); }
    else if (e.type === 'off') { f.off.push(e.a); add(f.railed, e.a); }
  }
  for (const b of w.balls) if (b.on && b.id && b.x < HS) add(f.cross, b.id);
  f.cueGone = f.pots.includes(0) || f.off.includes(0); f.cueOff = f.off.includes(0); f.offObj = f.off.filter(i => i); f.potted = f.pots.filter(i => i);
  return f;
}
const win = (st, who, why) => { st.winner = who; st.reason = why || null; st.pending = null; st.over = (why ? why + '. ' : '') + (who === null ? 'Remis' : `Wygrywa gracz ${who + 1}`); return st.over; };
// podejścia do stołu, seria od rozbicia, koniec partii
function settle(st) {
  const l = st.last || (st.last = {});
  if (st.over) { st.pending = null; if (st.kind === 'pool' && st.winner !== null && st.innings) { l.breakAndRun = !!st.breakAndRun && st.winner === st.breaker; l.runOut = st.innings[st.winner] === 1; } return; }
  if (st.kind === 'pool' && st.turn !== st.breaker) st.breakAndRun = false;
  if (!st.pending && st.innings && st.at !== st.turn) { st.innings[st.turn]++; st.at = st.turn; }
}
// bila wraca na stół (WPA 1.5): na osi stołu, jak najbliżej punktu, w stronę dolnej bandy; gdy tam nie ma miejsca – powyżej punktu
function spotPool(w, id) {
  const b = ballOf(w, id), R = w.T.spec.R, L = w.T.spec.L; let x = L / 4;
  while (x <= L / 2 - R && !P.free(w, x, 0, id)) x += 0.0005;
  if (x > L / 2 - R) { x = L / 4; while (x >= -L / 2 + R && !P.free(w, x, 0, id)) x -= 0.0005; }
  put(b, x, 0, R);
}
const cueIn = (w, st) => { placeCue(w, st); };

// ================= 9 i 10 bil (WPA 5 i 6) =================
function rotation(w, st, f, o) {
  const me = st.turn, opp = 1 - me, pro = !!st.pro, money = st.game === '9' ? 9 : 10, ru = st.rules || {};
  const potted = f.potted.filter(i => inGame(st, i)), gone = potted.concat(f.offObj), last = st.last;
  const before = w.balls.filter(b => b.id && inGame(st, b.id) && (b.on || gone.includes(b.id))).map(b => b.id), low = Math.min.apply(null, before);
  const moneyGone = gone.includes(money), isBreak = !!st.first, push = !!(o.push && st.push && pro && !isBreak);
  let why = null;
  if (o.timeFoul) why = 'przekroczony czas';
  else if (f.cueGone) why = f.cueOff ? 'biała poza stołem' : 'biała w łuzie';
  else if (f.offObj.length) why = 'bila poza stołem';
  else if (!push && f.first === null) why = 'brak trafienia';
  else if (!push && f.first !== low) why = 'zła bila pierwsza';
  else if (!push && !potted.length && (isBreak && pro ? f.railed.length < 4 : !f.rail)) why = isBreak && pro ? 'mniej niż cztery bile przy bandach' : 'żadna bila nie doszła do bandy';
  else if (isBreak && pro && ru.forceBreak > 0 && f.V < ru.forceBreak * w.T.spec.vmax) { if (st.warned[me]) why = 'za słabe rozbicie'; else { st.warned[me] = true; last.warning = 'softBreak'; } }
  st.push = false; if (!o.timeFoul) st.first = false; st.headString = false;
  if (why) {
    last.foul = true; last.why = why; if (moneyGone) spotPool(w, money);
    if (pro && ++st.fouls[me] >= 3) return win(st, opp, 'Trzy faule z rzędu');
    st.turn = opp; st.hand = true; if (f.cueGone) cueIn(w, st);
    return `Faul: ${why}`;
  }
  if (pro) st.fouls[me] = 0; st.hand = false;
  if (push) { if (moneyGone) spotPool(w, money); last.push = true; st.pending = { who: opp, type: 'afterPush', options: ['accept', 'pass'], by: me }; st.turn = opp; return 'Wypchnięcie'; }
  let keep = false;
  if (isBreak) {
    if (pro && st.game === '9' && ru.threePoint && potted.length + f.cross.filter(i => !potted.includes(i) && inGame(st, i)).length < 3) {
      if (moneyGone) spotPool(w, money); last.illegalBreak = true;
      st.pending = { who: opp, type: 'illegalBreak', options: ['accept', 'pass'], by: me }; st.turn = opp; return 'Nieprawidłowe rozbicie: mniej niż trzy bile za linią bazy';
    }
    if (moneyGone) { if (st.game === '9' && (!pro || ru.goldenBreak !== false)) return win(st, me, pro ? 'Dziewiątka z rozbicia' : null); spotPool(w, money); }
    keep = potted.length > 0; st.push = pro;
  } else if (st.game === '9' || !pro) {
    if (moneyGone) return win(st, me);
    keep = potted.length > 0;
  } else {
    const c = o.call === undefined ? { ball: low } : o.call, ok = !!c && potted.includes(c.ball) && (c.pocket == null || f.potAt[c.ball] === c.pocket);
    if (ok) { if (c.ball === money && (before.length === 1 || ru.tenLast === false)) return win(st, me); if (moneyGone) spotPool(w, money); keep = true; }
    else if (potted.length) {
      if (moneyGone) spotPool(w, money); last.wrong = true;
      st.pending = { who: opp, type: 'wrongBall10', options: ['take', 'pass'], by: me }; st.turn = opp; return 'Bila wbita niezgodnie z deklaracją';
    }
  }
  if (!keep) st.turn = opp;
  return '';
}

// ================= 8 bil (WPA 4) =================
function eightPro(w, st, f, o) {
  const me = st.turn, opp = 1 - me, last = st.last, HS = -w.T.spec.L / 4;
  const potted = f.potted, gone = potted.concat(f.offObj), eightPot = potted.includes(8), eightGone = gone.includes(8);
  const leftBefore = g => w.balls.filter(b => GRP(b.id) === g && (b.on || gone.includes(b.id))).length;
  if (st.first) {
    st.first = false; st.headString = false;
    const why = o.timeFoul ? 'przekroczony czas' : f.cueGone ? (f.cueOff ? 'biała poza stołem' : 'biała w łuzie') : f.offObj.length ? 'bila poza stołem' : f.first === null ? 'brak trafienia' : null;
    const weak = !potted.length && f.railed.length < 4;
    if (eightGone) spotPool(w, 8);
    if (eightPot) {
      if (why) { last.foul = true; last.why = why; if (f.cueGone) cueIn(w, st); }
      st.pending = { who: why ? opp : me, type: 'eightOnBreak', foul: !!why, options: ['spot', 'rebreak'], by: me }; st.turn = st.pending.who;
      return why ? `Faul: ${why}` : 'Ósemka wbita z rozbicia';
    }
    if (why) {
      last.foul = true; last.why = why; st.turn = opp;
      const opts = (f.cueGone ? ['hand'] : ['accept', 'hand']).concat(weak ? ['rerack', 'rerackOpp'] : []);
      if (opts.length === 1) { st.hand = true; st.headString = true; cueIn(w, st); } else { if (f.cueGone) cueIn(w, st); st.pending = { who: opp, type: 'breakFoul8', options: opts, by: me }; }
      return `Faul: ${why}`;
    }
    st.hand = false;
    if (weak) { last.illegalBreak = true; st.turn = opp; st.pending = { who: opp, type: 'illegalBreak8', options: ['accept', 'rerack', 'rerackOpp'], by: me }; return 'Nieprawidłowe rozbicie: mniej niż cztery bile przy bandach'; }
    if (!potted.length) st.turn = opp;
    return '';
  }
  const mine = st.group[me], open = !mine, cleared = !!mine && leftBefore(mine) === 0, on8 = cleared || (open && (leftBefore('pełne') === 0 || leftBefore('połówki') === 0));
  let why = null;
  if (o.timeFoul) why = 'przekroczony czas';
  else if (f.cueGone) why = f.cueOff ? 'biała poza stołem' : 'biała w łuzie';
  else if (f.offObj.length) why = 'bila poza stołem';
  else if (f.first === null) why = 'brak trafienia';
  else if (open ? f.first === 8 && !on8 : cleared ? f.first !== 8 : GRP(f.first) !== mine) why = open ? 'czarna trafiona pierwsza' : cleared ? 'najpierw czarna' : 'zła bila pierwsza';
  else if (st.headString && f.firstX !== null && f.firstX < HS - 1e-6 && !f.cueCross) why = 'bila za linią bazy';
  else if (!potted.length && !f.rail) why = 'żadna bila nie doszła do bandy';
  st.headString = false;
  const c = o.call, pocketOk = id => !c || c.pocket == null || f.potAt[id] === c.pocket;
  if (eightGone) {
    if (!why && on8 && eightPot && (c === undefined || (!!c && c.ball === 8 && pocketOk(8)))) return win(st, me);
    if (why) { last.foul = true; last.why = why; }
    return win(st, opp, !eightPot ? 'Ósemka poza stołem' : why ? 'Ósemka wbita z faulem' : !on8 ? 'Ósemka wbita za wcześnie' : 'Ósemka w niezadeklarowanej łuzie');
  }
  if (why) { last.foul = true; last.why = why; st.turn = opp; st.hand = true; if (f.cueGone) cueIn(w, st); return `Faul: ${why}`; }
  st.hand = false; let keep = false, msg = '';
  if (c !== null) {
    if (open) {
      const cand = potted.filter(i => GRP(i)), cb = c ? c.ball : cand.includes(f.first) ? f.first : cand[0];
      if (cb != null && GRP(cb) && potted.includes(cb) && pocketOk(cb)) { const g = GRP(cb); st.group[me] = g; st.group[opp] = g === 'pełne' ? 'połówki' : 'pełne'; keep = true; msg = `Gracz ${me + 1}: ${g}`; }
    } else if (!cleared) keep = c ? GRP(c.ball) === mine && potted.includes(c.ball) && pocketOk(c.ball) : potted.some(i => GRP(i) === mine);
  }
  if (!keep) st.turn = opp;
  return msg;
}

// ================= snooker (WPBSA) =================
// czy odcinek, po którym jedzie środek białej, jest wolny od bil z listy
function blockersOn(list, ax, ay, bx, by, lim) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-12, out = [];
  for (const b of list) { const t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / l2)); if (Math.hypot(b.x - ax - dx * t, b.y - ay - dy * t) < lim) out.push(b); }
  return out;
}
// widok białej na bile „on”: snookered = żadnej nie da się trafić w obie skrajne krawędzie; near = bila zasłaniająca najbliżej białej
function sightInfo(balls, cx, cy, onIds, R) {
  const lim = 2 * R - 1e-4, per = []; let snookered = true;
  const live = balls.filter(b => b.on && b.id), notOn = live.filter(b => !onIds.includes(b.id));
  for (const t of live) {
    if (!onIds.includes(t.id)) continue;
    const d = Math.hypot(t.x - cx, t.y - cy); let free = true, near = null, nd = Infinity;
    if (d > 2 * R + 1e-6) {
      const th = Math.atan2(t.y - cy, t.x - cx), al = Math.asin(Math.min(1, 2 * R / d)), len = Math.sqrt(Math.max(0, d * d - 4 * R * R));
      for (const s of [-1, 1]) for (const b of blockersOn(notOn, cx, cy, cx + len * Math.cos(th + s * al), cy + len * Math.sin(th + s * al), lim)) { free = false; const q = Math.hypot(b.x - cx, b.y - cy); if (q < nd) { nd = q; near = b.id; } }
    }
    if (free) snookered = false; per.push({ id: t.id, free, near });
  }
  return { snookered: snookered && per.length > 0, per };
}
const onList = (balls, on) => { const live = balls.filter(b => b.on && b.id); return on === 'red' ? live.filter(b => isRed(b.id)).map(b => b.id) : on === 'colour' ? live.filter(b => !isRed(b.id)).map(b => b.id) : live.filter(b => b.id === on).map(b => b.id); };
const dPoints = T => { const s = P.spots(T), out = []; for (let i = -3; i <= 3; i++) for (let j = 0; j <= 3; j++) { const x = s.baulk - j * s.D / 3.2, y = i * s.D / 3.2; if (Math.hypot(x - s.baulk, y) <= s.D - 0.004) out.push([x, y]); } return out; };
// czy następny gracz jest w snookerze (z ręki: z każdego miejsca w polu D)
function snookeredAt(w, balls, on, hand) {
  const R = w.T.spec.R, ids2 = onList(balls, on), cb = balls[0]; if (!ids2.length) return false;
  if (!hand) return sightInfo(balls, cb.x, cb.y, ids2, R).snookered;
  return dPoints(w.T).every(p => sightInfo(balls, p[0], p[1], ids2, R).snookered);
}
// pełny widok (przepis 14(d)): czerwone – cała średnica którejś czerwonej nie zasłonięta kolorem; kolor – wolna droga do trafienia centralnie
function fullSight(w, balls, on, hand, free) {
  if (hand) return true; const R = w.T.spec.R, cb = balls[0], live = balls.filter(b => b.on && b.id);
  const centre = t => { const d = Math.hypot(t.x - cb.x, t.y - cb.y); if (d <= 2 * R + 1e-6) return true; const k = (d - 2 * R) / d; return !blockersOn(live.filter(b => b !== t), cb.x, cb.y, cb.x + (t.x - cb.x) * k, cb.y + (t.y - cb.y) * k, 2 * R - 1e-4).length; };
  if (free) return live.some(centre);
  if (on === 'red') return !sightInfo(balls, cb.x, cb.y, onList(balls, on), R).snookered;
  return live.filter(b => on === 'colour' ? !isRed(b.id) : b.id === on).some(centre);
}
const remCalc = (reds, on) => on === 'colour' ? reds * 8 + 34 : typeof on === 'number' ? (7 + on) * (8 - on) / 2 : reds * 8 + 27;
function remaining(w, st) { return st.kind !== 'snooker' ? 0 : st.respot ? 7 : remCalc(w.balls.filter(b => b.on && isRed(b.id)).length, st.on); }
function snookersNeeded(w, st, player) {
  if (st.kind !== 'snooker' || st.over) return 0; const gap = st.score[1 - player] - st.score[player] - remaining(w, st); if (gap <= 0) return 0;
  const reds = w.balls.some(b => b.on && isRed(b.id)); return Math.ceil(gap / Math.max(4, !reds && typeof st.on === 'number' ? st.on : 0));
}
function snookered(w, st) { return st.kind === 'snooker' && snookeredAt(w, w.balls, st.on === 'colour' ? 'colour' : st.on, st.hand); }
// powrót koloru na stół (przepis 7): własny punkt, potem najwyższy wolny punkt, potem jak najbliżej własnego w stronę górnej bandy
function respotPro(w, id) {
  const b = ballOf(w, id), s = P.spots(w.T), R = w.T.spec.R, X = w.T.spec.L / 2 - R; let pos = null;
  for (const v of [id, 7, 6, 5, 4, 3, 2]) if (P.free(w, s[v][0], s[v][1], id)) { pos = s[v]; break; }
  if (!pos) { let x = s[id][0]; while (x <= X && !P.free(w, x, s[id][1], id)) x += 0.0005; if (x <= X) pos = [x, s[id][1]]; }
  if (!pos) { let x = s[id][0]; while (x >= -X && !P.free(w, x, s[id][1], id)) x -= 0.0005; pos = [Math.max(x, -X), s[id][1]]; }
  put(b, pos[0], pos[1], R);
}
const frameEnd = st => st.score[0] === st.score[1] ? null : win(st, st.score[0] > st.score[1] ? 0 : 1);

function snookerPro(w, st, f, o) {
  const me = st.turn, opp = 1 - me, on = st.on, last = st.last, SO = !!(st.rules && st.rules.shootOut), wasHand = st.hand, wasFree = st.free;
  const redsNow = () => w.balls.filter(b => b.on && isRed(b.id)).length, potted = f.potted, gone = potted.concat(f.offObj), redsBefore = redsNow() + gone.filter(isRed).length;
  const isOn = id => on === 'red' ? isRed(id) : on === 'colour' ? !isRed(id) : id === on;
  const blackOnly = on === 7 && redsBefore === 0, remBefore = st.respot ? 7 : remCalc(redsBefore, on), gapBefore = Math.abs(st.score[0] - st.score[1]);
  let free = null; if (wasFree && !o.timeFoul) { if (o.free !== undefined) free = o.free == null || o.free === false ? null : o.free; else if (f.first !== null && !isOn(f.first)) free = f.first; }
  const nominated = on === 'colour' ? (o.nominate != null ? o.nominate : f.first !== null && !isRed(f.first) ? f.first : null) : null;
  const onVal = on === 'red' ? 1 : on === 'colour' ? (nominated != null ? nominated : 7) : on;
  const firstOk = f.first !== null && (free != null ? f.first === free : on === 'colour' ? f.first === nominated : isOn(f.first));
  const potOk = id => on === 'red' ? isRed(id) || id === free : on === 'colour' ? id === nominated : id === on || id === free;
  let pen = 0; const P4 = v => { pen = Math.max(pen, 4, v || 0); };
  if (o.timeFoul) pen = Math.max(SO ? 5 : 4, onVal);
  else {
    if (f.cueGone) P4(onVal);
    if (f.first === null) P4(onVal); else if (!firstOk) P4(Math.max(onVal, val(f.first)));
    for (const id of potted) if (!potOk(id)) P4(Math.max(onVal, val(id)));
    for (const id of f.offObj) P4(Math.max(onVal, val(id)));
    if (SO && !pen && !f.anyRail && !potted.length) pen = Math.max(5, onVal);
  }
  let pts = 0;
  if (!pen) pts = on === 'red' ? potted.filter(isRed).length + (free != null && potted.includes(free) ? 1 : 0) : on === 'colour' ? (potted.includes(nominated) ? val(nominated) : 0) : potted.includes(on) || (free != null && potted.includes(free)) ? on : 0;
  const cols = gone.filter(i => !isRed(i)).sort((a, b) => b - a);
  // wolna bila nie może po uderzeniu bez punktów zasłaniać wszystkich bil „on” (12(b)(ii)); wyjątek: na stole zostały tylko dwie bile
  if (!pen && !pts && free != null && ballOf(w, free).on && w.balls[0].on && w.balls.filter(b => b.on && b.id).length > 2) {
    const info = sightInfo(w.balls, w.balls[0].x, w.balls[0].y, onList(w.balls, redsNow() ? 'red' : on), w.T.spec.R);
    if (info.snookered && info.per.every(q => q.near === free)) P4(onVal);
  }
  st.first = false; st.free = false; last.points = pts;
  if (pen) {
    const miss = !firstOk && !o.timeFoul;
    st.score[opp] += pen; cols.forEach(i => respotPro(w, i));
    last.foul = true; last.points = 0; last.penalty = pen; last.breakEnd = st.brk; st.brk = 0;
    if (blackOnly || st.respot) { st.hand = f.cueGone; if (f.cueGone) cueIn(w, st); const r = frameEnd(st); if (r) return r; return respotBlack(w, st, o); }
    st.on = redsNow() ? 'red' : typeof on === 'number' ? on : 2; st.turn = opp; st.hand = f.cueGone; if (f.cueGone) cueIn(w, st);
    if (SO) { st.hand = true; st.miss = 0; return `Faul, ${pen} pkt dla przeciwnika`; }
    // miss: bila „on” nie trafiona jako pierwsza, chyba że ktoś potrzebował punktów karnych przed uderzeniem albo po nim
    const need = gapBefore > remBefore || Math.abs(st.score[0] - st.score[1]) > remCalc(redsNow(), st.on);
    const called = miss && (!need || st.miss > 0);
    const full = called && (o.before ? fullSight(w, beforeBalls(w, o.before), on, wasHand, wasFree) : wasHand || !!(st.sight && st.sight.full));
    const n = called && full ? st.miss + 1 : 0; last.miss = called;
    if (n >= 3) return win(st, opp, 'Trzy missy z rzędu');
    st.pending = { who: opp, type: 'afterFoul', options: called ? ['play', 'playAgain', 'replace'] : ['play', 'playAgain'], by: me, points: pen, miss: called, missN: n, warn: n === 2,
      freeBall: snookeredAt(w, w.balls, st.on, st.hand), prev: { on, free: wasFree, hand: wasHand }, before: o.before || null };
    return called ? `Faul i miss, ${pen} pkt dla przeciwnika` : `Faul, ${pen} pkt dla przeciwnika`;
  }
  st.miss = 0; st.hand = false;
  if (!pts) { last.breakEnd = st.brk; st.brk = 0; st.on = redsNow() ? 'red' : typeof on === 'number' ? on : 2; st.turn = opp; return ''; }
  st.score[me] += pts; st.brk += pts; last.breakNow = st.brk; if (st.brk > st.best[me]) st.best[me] = st.brk;
  const msg = `+${pts}, brejk ${st.brk}`;
  if (on === 'red') { cols.forEach(i => respotPro(w, i)); st.on = 'colour'; }
  else if (on === 'colour') { cols.forEach(i => respotPro(w, i)); st.on = redsNow() ? 'red' : 2; }
  else {
    cols.filter(i => i !== on || !potted.includes(on)).forEach(i => respotPro(w, i));
    if (potted.includes(on)) { if (on === 7 || st.respot) { last.breakEnd = st.brk; const r = frameEnd(st); return r || respotBlack(w, st, o); } st.on = on + 1; }
  }
  // została tylko czarna, a różnica przekracza siedem punktów: frejm rozstrzygnięty
  if (st.on === 7 && !redsNow() && Math.abs(st.score[0] - st.score[1]) > 7) { last.breakEnd = st.brk; return frameEnd(st); }
  return msg;
}
// remis po ostatniej czarnej: czarna na punkt, biała z ręki, losowanie, kto wybiera
function respotBlack(w, st, o) {
  const who = ((o && o.rnd) || Math.random)() < .5 ? 0 : 1; respotPro(w, 7); cueIn(w, st);
  Object.assign(st, { respot: true, on: 7, hand: true, brk: 0, free: false, miss: 0, turn: who, pending: { who, type: 'respotBlack', options: ['first', 'second'], by: st.turn } });
  return 'Remis: dogrywka na czarnej';
}
const beforeBalls = (w, before) => w.balls.map((b, i) => { const s = before[i] || b; return { id: b.id, x: +s.x, y: +s.y, on: !!s.on }; });
function restore(w, before) {
  const R = w.T.spec.R; w.balls.forEach((b, i) => { const s = before[i]; if (!s) return; if (s.on) { put(b, +s.x, +s.y, R); if (Array.isArray(s.q) && s.q.length === 4) b.q = s.q.slice(); } else if (b.on) Object.assign(b, { on: false, mov: false, off: !!s.off, pot: s.pot == null ? -1 : s.pot, z: s.z == null ? -1 : +s.z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }); });
}

// ================= wspólne wejścia =================
function evaluate(w, st, from, o) {
  const me = st.turn;
  if (!modern(st)) {
    const r = summary(w, from), s0 = st.score ? st.score[me] : 0, msg = (st.kind === 'snooker' ? snooker : eight)(w, st, r);
    const foul = /^Faul/.test(msg) || (!!st.over && st.kind !== 'snooker' && (r.pots.includes(0) || r.off.includes(0)));
    if (st.over) { const m = /gracz (\d)/.exec(st.over); st.winner = m ? +m[1] - 1 : null; }
    if (!st.innings) { st.innings = [0, 0]; st.innings[me] = 1; st.at = me; }
    if (!st.over && st.at !== st.turn) { st.innings[st.turn]++; st.at = st.turn; }
    st.last = { potted: r.pots.filter(i => i), points: st.score ? st.score[me] - s0 : 0, foul, kept: st.turn === me && !st.over, breakNow: st.kind === 'snooker' && st.turn === me ? st.brk : 0 };
    return msg;
  }
  o = o || {}; const f = facts(w, from);
  st.last = { potted: f.potted.slice(), points: 0, foul: false, why: null, kept: false, breakNow: 0, breakEnd: 0 };
  if (st.over || st.pending) return st.over || '';
  const msg = st.kind === 'snooker' ? snookerPro(w, st, f, o) : st.game === '8' ? eightPro(w, st, f, o) : rotation(w, st, f, o);
  st.last.kept = st.turn === me && !st.over && !st.last.foul;
  settle(st); look(w, st);
  return msg;
}
// widok na następne uderzenie (potrzebny do oceny missa, gdy gra nie poda układu sprzed uderzenia)
function look(w, st) { if (st.kind === 'snooker' && st.pro && !st.over) st.sight = { full: fullSight(w, w.balls, st.on, st.hand, st.free) }; }
function reracked(w, st, breaker, rnd) {
  rack(w, st, rnd); Object.assign(st, { first: true, hand: true, headString: false, push: false, group: [null, null], fouls: [0, 0], turn: breaker, breaker, breakAndRun: true, racks: (st.racks || 1) + 1 });
}
function decide(w, st, option, extra) {
  const p = st.pending; if (!p || p.options.indexOf(option) < 0) return null;
  extra = extra || {}; st.pending = null; let msg = '';
  if (p.type === 'afterPush' || p.type === 'illegalBreak' || p.type === 'wrongBall10') {
    const mine = option === 'accept' || option === 'take'; st.turn = mine ? p.who : p.by; st.hand = false; st.push = p.type === 'illegalBreak' && !mine;
  } else if (p.type === 'eightOnBreak') {
    if (option === 'rebreak') reracked(w, st, p.who, extra.rnd);
    else { st.turn = p.who; st.hand = p.foul; st.headString = p.foul; if (p.foul) cueIn(w, st); }
  } else if (p.type === 'breakFoul8' || p.type === 'illegalBreak8') {
    if (option === 'rerack') reracked(w, st, p.who, extra.rnd);
    else if (option === 'rerackOpp') reracked(w, st, p.by, extra.rnd);
    else { st.turn = p.who; st.hand = option === 'hand'; st.headString = option === 'hand'; if (option === 'hand') cueIn(w, st); }
  } else if (p.type === 'afterFoul') {
    if (option === 'play') { st.turn = p.who; st.free = !!p.freeBall; st.miss = 0; }
    else if (option === 'playAgain') { st.turn = p.by; st.free = false; st.miss = 0; }
    else { const b = extra.before || p.before; if (b) restore(w, b); st.turn = p.by; st.on = p.prev.on; st.free = !!p.prev.free; st.hand = !!p.prev.hand; st.miss = p.missN; if (p.warn) msg = 'Ostrzeżenie: kolejny miss oddaje frejma'; }
  } else if (p.type === 'respotBlack') { st.turn = option === 'first' ? p.who : 1 - p.who; st.hand = true; }
  if (st.last) st.last.decision = option;
  settle(st); if (!(p.type === 'afterFoul' && option === 'replace')) look(w, st); else st.sight = { full: p.missN > 0 };
  return msg;
}
function concede(st, player) { if (st.over) return st.over; const r = win(st, 1 - player, 'Poddanie'); st.conceded = player; if (st.last) settle(st); return r; }
function timeFoul(w, st) {
  if (!modern(st) || st.over || st.pending) return null; const me = st.turn, f = facts({ events: [], balls: w.balls, T: w.T }, 0);
  st.last = { potted: [], points: 0, foul: false, why: null, kept: false, breakNow: 0, breakEnd: 0 };
  const msg = (st.kind === 'snooker' ? snookerPro : st.game === '8' ? eightPro : rotation)(w, st, f, { timeFoul: true });
  st.last.kept = st.turn === me && !st.over && !st.last.foul; settle(st); look(w, st); return msg;
}
function canPlace(w, st, x, y) {
  if (!modern(st)) return canPlace0(w, st, x, y);
  if (!P.free(w, x, y, 0)) return false;
  if (st.kind === 'snooker') { if (st.rules.shootOut && !st.first && !st.respot) return true; const s = P.spots(w.T); return x <= s.baulk + 1e-9 && Math.hypot(x - s.baulk, y) <= s.D + 1e-9; }
  if ((st.first || st.headString) && x > -w.T.spec.L / 4 + 1e-6) return false;
  if (st.first && st.rules && st.rules.breakBox && Math.abs(y) > (st.rules.breakBoxHalf || 0.2286) + 1e-9) return false;
  return true;
}
function target(w, st) {
  if (st.over) return st.over;
  if (st.kind === 'snooker') return (st.on === 'red' ? 'czerwona' : st.on === 'colour' ? 'dowolny kolor' : NAMES[st.on]) + (st.free ? ' albo wolna bila' : '');
  if (st.game === '9' || st.game === '10') return st.first ? 'rozbicie' : 'bila ' + lowest(w, st);
  const g = st.group[st.turn]; if (!g) return st.first ? 'rozbicie' : 'stół otwarty';
  return w.balls.some(b => b.on && b.id && b.id !== 8 && (b.id < 8 ? 'pełne' : 'połówki') === g) ? g : 'czarna 8';
}
const api = { start, evaluate, summary, target, canPlace, put, respot, rack, decide, concede, timeFoul, remaining, snookersNeeded, snookered, lowest, inGame, ids, facts, DEFAULTS: DEF };
if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(this);
