// Rozgrywka: tury, sterowanie, kamera za kijem, przeciwnik komputerowy, menu i panel fizyki.
(function () {
'use strict';
const $ = id => document.getElementById(id), P = window.Physics, Ru = window.Rules, Bot = window.Bot, S3 = window.Scena;
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const QS = location.search, TEST = /[?&]test/.test(QS), LITE = /[?&]lite/.test(QS);
const fail = t => { $('err').classList.remove('hide'); $('errT').textContent = t; };
if (!window.THREE) return fail('Nie wczytała się biblioteka 3D. Sprawdź połączenie z internetem i odśwież stronę.');

// ---------- ustawienia ----------
const KINDS = ['pool', 'snooker'], KEY = 'bilard-lab-v2', OKEY = 'bilard-gra-v1', UKEY = 'bilard-sala-uklad';
const PAR = [['Sukno'], ['muR', 'Opór toczenia', .003, .03, .0005, 4], ['muS', 'Tarcie poślizgu', .05, .5, .01, 2], ['spin', 'Zanik rotacji bocznej (rad/s²)', 2, 30, .5, 1], ['Banda'], ['eC', 'Sprężystość bandy', .5, 1, .01, 2], ['muC', 'Tarcie bandy', .02, .4, .01, 2], ['soft', 'Mięknięcie przy mocnych uderzeniach', 0, .2, .005, 3], ['Łuzy'], ['eF', 'Sprężystość ścianek wlotu łuzy', .5, 1, .01, 2], ['muF', 'Tarcie ścianek wlotu łuzy', .02, .4, .01, 2], ['Bile'], ['eB', 'Sprężystość zderzenia bil', .8, 1, .01, 2], ['muB', 'Tarcie między bilami (mnożnik)', 0, 3, .1, 1], ['Kij'], ['eT', 'Sprężystość końcówki kija', .5, .95, .01, 2], ['muT', 'Przyczepność kredy (granica kiksu)', .3, 1.2, .01, 2], ['vmax', 'Największa prędkość kija (m/s)', 3, 12, .1, 1]];
const TUNE = PAR.filter(t => t.length > 1), DEF = JSON.parse(JSON.stringify(P.SPECS)), f = (v, d = 2) => v.toFixed(d).replace('.', ',');
const OPT = { kind: 'pool', level: 1, cloth: S3.CLOTHS[0][1], aid: 2, cone: 0, dyn: 1, sound: 1, q: 2, fs: 0, style: '', tryb: 'ai', uk: 'rack', n1: '', n2: '' }, STY = S3.STYLES || [];
const mig = d => { if (d && d.par) { const OLD = { snooker: .98, pool: .95 }; if (!d.v) for (const k of KINDS) if (d.par[k] && d.par[k].eC === OLD[k]) delete d.par[k].eC; if ((d.v || 0) < 3 && d.par.pool && d.par.pool.muR === .01) delete d.par.pool.muR; const q = d.par.snooker; if ((d.v || 0) < 5 && q) { if (q.soft === .057) delete q.soft; if (q.vmax === 6) delete q.vmax; } } return d; };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
function applyPar(par) { for (const k of KINDS) if (par && par[k]) for (const t of TUNE) { const v = par[k][t[0]]; if (typeof v === 'number' && v >= t[2] && v <= t[3]) P.SPECS[k][t[0]] = v; } }
function loadPhys() { for (const k of KINDS) for (const t of TUNE) P.SPECS[k][t[0]] = DEF[k][t[0]]; const d = mig(store.get(KEY)); if (d) applyPar(d.par); }
function savePhys() { const d = mig(store.get(KEY)) || {}; d.v = 5; d.par = Object.fromEntries(KINDS.map(k => [k, Object.fromEntries(TUNE.map(t => [t[0], P.SPECS[k][t[0]]]))])); return store.set(KEY, d); }
{ const o = store.get(OKEY); if (o) for (const k in OPT) if (typeof o[k] === typeof OPT[k]) OPT[k] = o[k]; if (OPT.kind === 'train') { OPT.kind = 'pool'; OPT.tryb = 'train'; } if (!KINDS.includes(OPT.kind)) OPT.kind = 'pool'; if (!['ai', 'duo', 'train'].includes(OPT.tryb)) OPT.tryb = 'ai'; if (!['rack', 'los', 'linia'].includes(OPT.uk)) OPT.uk = 'rack'; OPT.n1 = OPT.n1.trim().slice(0, 14); OPT.n2 = OPT.n2.trim().slice(0, 14); OPT.level = clamp(OPT.level | 0, 0, 3); OPT.cone = OPT.cone === 1 || OPT.cone === 2 ? OPT.cone : OPT.cone === 3 ? 1 : 0; if (OPT.cone) OPT.aid = 2; OPT.dyn = OPT.dyn ? 1 : 0; if (STY.length && !STY.some(s => s.id === OPT.style)) OPT.style = STY[0].id; }
// układ stołów w sali ustawiony na planie (plan-sali.html); brak = domyślny z sala.js
const uklad = () => { const d = store.get(UKEY); return d && Array.isArray(d.stoly) && d.stoly.length && d.stoly.every(s => s && [s.x, s.y, s.kat].every(Number.isFinite)) ? d : null; };
const saveOpt = () => store.set(OKEY, OPT), SKEY = 'bilard-gra-stan'; let saved = null;
loadPhys();

// ---------- scena ----------
const cvs = $('gl'); let G;
try { G = S3.init(cvs, { keep: TEST, hall: !/[?&]nosala/.test(QS), shadow: LITE ? 64 : 0, uklad: uklad() }); } catch (e) { console.error(e); return fail('Ta przeglądarka nie uruchomiła grafiki 3D (WebGL).'); }
let VW = 1, VH = 1;
function fit() { VW = cvs.clientWidth || innerWidth; VH = cvs.clientHeight || innerHeight; S3.resize(G, VW, VH, LITE ? .2 : Math.min(OPT.q === 2 ? 2 : 1.25, devicePixelRatio || 1)); }
addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));

// ---------- stan gry ----------
let w = null, st = null, kind = 'pool', mode = 'game', duo = false, tSer = 0, undoS = 0, lastT = -1, phase = 'menu', shotN = 0, breaker = 0, brk = true, ai = null, wait = 0, undo = null, evI = 0, hintT = 0, MK = null, before = null, specB = null, aiRes = null;
const A = { phi: 0, p: 45, a: 0, b: 0, ex: 0, elev: null };          // celowanie: kąt (rad), siła %, punkt uderzenia, dodatkowe uniesienie (°)
const cam = { az: 0, el: 35, d: 3, tx: 0, ty: 0, zoom: 1, elU: 35, off: 0, top: false, snap: true };
const DEF_EL = 35, NAME = ['Ty', 'Komputer'];
const Vof = p => w.T.spec.vmax * Math.pow(p / 100, 1.5);
const human = () => mode === 'train' || duo || st.turn === 0, COARSE = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
const elev = () => A.elev !== null ? A.elev : P.minElev(w, w.balls[0], A.phi, A.b) + rad(A.ex);
const kiks = () => { const s = w.T.spec, u = s.muT; return u / Math.sqrt(1 + u * u) * (s.R + (s.tipR || 0)) / s.R; };
const canPut = (x, y) => mode === 'train' ? P.free(w, x, y, 0) : st.pro ? Ru.canPlace(w, st, x, y) : Ru.canPlace(w, st, x, y) && (kind !== 'pool' || !brk || x <= -w.T.spec.L / 4 + 1e-6);
const headK = () => st.pro ? !!(st.headString || st.first) : brk, RYW = () => MK ? MK.o.rywal.n : 'Komputer';
const handOn = () => mode === 'train' || (st.hand && phase === 'aim' && human());

// nazwy graczy: we dwóch przy jednym urządzeniu (duo) własne albo „Gracz 1 / Gracz 2”, inaczej „Ty” i komputer / rywal z kariery
const PN = i => duo ? ((i ? OPT.n2 : OPT.n1) || 'Gracz ' + (i + 1)) : i ? RYW() : 'Ty';
function names() { $('n0').textContent = PN(0); $('n1').textContent = mode === 'train' ? 'Trening' : duo ? PN(1) : 'Komputer · ' + Bot.LEVELS[OPT.level].name; }
function hintK(t) { if (duo && shotN > 0 && st.turn !== lastT) t = 'Teraz gra: ' + PN(st.turn) + (t ? '. ' + t : ''); lastT = st.turn; hint(t); }
// układ bil do treningu: 'rack' do rozbicia, 'los' rozrzucone po stole, 'linia' czerwone w linii przez środek stołu (ćwiczenie snookerowe); kolory snookera zostają na punktach
function trainSet(uk) {
  const sn = kind === 'snooker'; if (uk === 'linia' && !sn) uk = 'rack'; if (uk !== 'los' && uk !== 'linia') return;
  const { L, W, R } = w.T.spec, s = sn ? P.spots(w.T) : null, cb = w.balls[0], obj = w.balls.filter(b => b.id && (!sn || b.id > 7)); for (const b of obj) b.on = false;
  if (sn) Ru.put(cb, s.baulk - s.D * .55, 0, R);
  if (uk === 'linia') { let x = s[7][0] - 3.4 * R; const d = 2 * R + .04, pts = [6, 5, 4].map(v => s[v][0]);
    for (const b of obj) { while (x > s.baulk + 3.4 * R && (pts.some(p => Math.abs(x - p) < 3.4 * R) || !P.free(w, x, 0, -1))) x -= .004; Ru.put(b, x, 0, R); x -= d; } }
  else for (const b of obj) { let x, y, n = 0; do { x = (Math.random() - .5) * (L - 7 * R); y = (Math.random() - .5) * (W - 7 * R); } while (++n < 500 && !(P.free(w, x, y, -1) && Math.hypot(x - cb.x, y - cb.y) > 6 * R)); Ru.put(b, x, y, R); }
  brk = false;
}
// k: 'pool' | 'snooker'; tryb: 'ai' z komputerem, 'duo' dwóch graczy na zmianę, 'train' trening bez zasad (dawne wywołanie newGame('train') = trening bilardowy do rozbicia)
function newGame(k, keepBreaker, tryb) {
  let uk = OPT.uk; if (k === 'train') { k = 'pool'; tryb = 'train'; uk = 'rack'; }
  kOff(); mode = tryb === 'train' ? 'train' : 'game'; duo = tryb === 'duo'; kind = k === 'snooker' ? 'snooker' : 'pool'; sndSet();
  w = P.rack(P.makeWorld(kind), Math.random); st = Ru.start(kind); if (!keepBreaker) breaker = 0; st.turn = mode === 'train' ? 0 : breaker; shotN = 0; brk = true; undo = null; ai = null; tSer = 0; lastT = -1; if (mode === 'train') trainSet(uk);
  S3.table(G, w.T, OPT.cloth, OPT.style); S3.balls(G, w); hallSync(); stVis(); A.a = A.b = 0; A.ex = 0; A.p = kind === 'pool' ? 90 : 55; A.elev = null;
  names(); $('p1').classList.toggle('hide', false); $('bUndo').classList.toggle('hide', mode !== 'train');
  for (const id of ['menu', 'end', 'opt', 'spin']) $(id).classList.add('hide'); cam.snap = true; turn(); physUI();
}
// początek kolejki
function snapshot() { return { v: 1, kind, mode, duo, ser: tSer, level: OPT.level, st: JSON.parse(JSON.stringify(st)), shotN, breaker, brk, balls: w.balls.map(b => ({ x: b.x, y: b.y, z: b.z, q: b.q.slice(), on: b.on, off: !!b.off, pot: b.pot })) }; }
function resume(d) {
  if (!d || d.v !== 1 || !Array.isArray(d.balls) || !d.st) return false; const k = d.kind === 'snooker' ? 'snooker' : 'pool', nw = P.rack(P.makeWorld(k), Math.random); if (nw.balls.length !== d.balls.length) return false;
  kOff(); mode = d.mode === 'train' ? 'train' : 'game'; duo = mode === 'game' && !!d.duo; tSer = mode === 'train' ? d.ser | 0 : 0; lastT = -1; kind = k; w = nw; sndSet(); const R = w.T.spec.R;
  w.balls.forEach((b, i) => { const s = d.balls[i]; Ru.put(b, +s.x || 0, +s.y || 0, R); if (Array.isArray(s.q) && s.q.length === 4) b.q = s.q.map(Number); if (!s.on) { b.on = false; b.off = !!s.off; b.pot = s.pot; b.z = +s.z || 0; } });
  st = d.st; shotN = d.shotN | 0; breaker = d.breaker ? 1 : 0; brk = !!d.brk; OPT.level = clamp(d.level | 0, 0, 3); OPT.kind = kind; OPT.tryb = mode === 'train' ? 'train' : duo ? 'duo' : 'ai'; undo = null; ai = null;
  S3.table(G, w.T, OPT.cloth, OPT.style); S3.balls(G, w); hallSync(); stVis(); A.a = A.b = 0; A.ex = 0; A.p = brk && kind === 'pool' ? 90 : 45; A.elev = null;
  names(); $('bUndo').classList.toggle('hide', mode !== 'train');
  for (const id of ['menu', 'end', 'opt', 'spin']) $(id).classList.add('hide'); cam.snap = true; turn(); physUI(); return true;
}
function turn() {
  if (MK && MK.next) { MK.next = false; return frameK(); }
  if (mode === 'game' && st.over) { if (MK) return frameEnd(); saved = null; store.set(SKEY, null); return finish(); }
  if (MK) { brk = !!st.first; if (st.pending) return decideK(); MK.x.postep(MK.ja, MK.on, snapshotK()); kSpec(); } else { saved = snapshot(); store.set(SKEY, saved); }
  A.elev = null; pred = null; predKey = ''; A.push = false;
  if (human()) { phase = 'aim'; A.a = A.b = 0; A.ex = 0; if (!brk) A.p = 45; autoAim(); camReset(); hintK(handOn() && mode !== 'train' ? 'Przeciągnij białą, aby ją ustawić' + (kind === 'snooker' ? ' w polu D' : headK() ? ' za linią bazy' : ' w dowolnym miejscu') : shotN === 0 ? (COARSE ? 'Przeciągnij po stole: celowanie. Złap kij i odciągnij: siła i strzał.' : 'Przeciągnij po stole: celowanie. Złap kij i odciągnij: siła i strzał. Prawy przycisk myszy: punkt uderzenia.') : ''); }
  else { phase = 'think'; const t0 = performance.now(); ai = { stage: 'think', t: 0, res: null, gen: null };
    if (MK && kind === 'snooker' && Bot.resign && Bot.resign(w, st, MK.prof)) { ai = null; toast(RYW() + ' poddaje frejma'); Ru.concede(st, 1); phase = 'wait'; wait = 1.6; hud(); return; }
    try { ai.gen = Bot.plan(w, st, MK ? MK.prof : OPT.level, { hand: st.hand, brk, can: canPut, pressure: kPres() }); } catch (e) { console.error(e); } void t0; camReset(); }
  hud();
}
function autoAim() {
  const cb = w.balls[0]; let t = null;
  if (brk) t = kind === 'pool' ? w.balls.find(b => b.id === 1) : { x: w.T.spec.L / 4, y: 0 };
  else { const L = mode === 'train' ? w.balls.filter(b => b.on && b.id) : Bot.legal(w, st); t = L.sort((a, b) => Math.hypot(a.x - cb.x, a.y - cb.y) - Math.hypot(b.x - cb.x, b.y - cb.y))[0]; }
  A.phi = t ? Math.atan2(t.y - cb.y, t.x - cb.x) : 0;
}
function camReset() { cam.zoom = 1; cam.elU = DEF_EL; cam.off = 0; cam.top = false; $('bCam').classList.remove('act'); }

// ---------- uderzenie ----------
let stroke = null;
function shoot(quick) { if (phase !== 'aim' || !w.balls[0].on) return; hint(''); A.elev = elev(); stroke = { t: 0, quick: !!quick, from: pullNow }; phase = 'stroke'; hud(); }
function fire() {
  const cb = w.balls[0]; if (mode === 'train') { undo = JSON.stringify(w.balls); undoS = tSer; }
  let phi = A.phi, V = Vof(A.p), a = A.a, b = A.b;
  if (MK) { before = w.balls.map(q => ({ x: q.x, y: q.y, on: q.on })); const sh = MK.sh = {};
    if (st.turn === 0) { const it = intent(); if (A.push && st.push) sh.push = true; else if ((st.game === '10' || st.game === '8') && !st.first) sh.call = it.pot;
      if (kind === 'snooker' && it.first != null) { const f = it.first, on = st.on === 'red' ? f >= 11 : st.on === 'colour' ? f >= 2 && f <= 7 : st.on === f; if (st.on === 'colour' && on) sh.nominate = f; if (st.free && !on) sh.free = f; }
      if (MK.ef && MK.x.rozrzut && MK.ef.reka.phi > 0) { const r = MK.x.rozrzut(MK.ef.reka, Math.random); phi += r.phi; V *= r.pow; a += r.a; b += r.b; const o = Math.hypot(a, b); if (o > .9) { a *= .9 / o; b *= .9 / o; } } }
    else if (aiRes) { for (const k of ['call', 'push', 'free', 'nominate']) if (aiRes[k] !== undefined) sh[k] = aiRes[k]; } }
  w.events = []; w.t = 0; evI = 0; for (const k in potV) delete potV[k]; P.strike(w, cb, phi, V, a, b, A.elev); phase = 'run'; shotN++; acc = 0; hud();
}
function endShot() {
  flushSnd();
  if (mode === 'train') {             // trening: bez zasad; biała wraca na stół, kolory snookera wracają na punkty, dopóki są czerwone; licznik serii wbić / brejka
    const cb = w.balls[0], sn = kind === 'snooker', b0 = undo ? JSON.parse(undo) : null, pot = b0 ? w.balls.filter((b, i) => b.id && !b.on && !b.off && b0[i].on) : [], scr = !cb.on;
    if (scr) { let x = sn ? P.spots(w.T).baulk - .16 : -w.T.spec.L / 4; while (!P.free(w, x, 0, 0)) x += .003; Ru.put(cb, x, 0, w.T.spec.R); }
    if (sn && w.balls.some(b => b.id > 7 && b.on)) for (const b of w.balls) if (b.id >= 2 && b.id <= 7 && !b.on) Ru.respot(w, b.id);
    tSer = scr || !pot.length ? 0 : tSer + (sn ? pot.reduce((q, b) => q + (b.id > 7 ? 1 : b.id), 0) : pot.length);
    brk = false; return turn(); }
  const me = st.turn; let m;
  if (MK) { const sh = MK.sh || {}, o = { before, rnd: Math.random }; if (sh.push) o.push = true; if ('call' in sh) o.call = sh.call; if (sh.free != null) o.free = sh.free; if (sh.nominate != null) o.nominate = sh.nominate;
    m = Ru.evaluate(w, st, 0, o) || ''; const L = st.last || {}; if (me === 0 && kind === 'snooker' && L.breakEnd) { if (L.breakEnd >= 50) MK.brejki.push(L.breakEnd); if (L.breakEnd > MK.najw) MK.najw = L.breakEnd; } }
  else m = Ru.evaluate(w, st, 0) || '';
  brk = false; say(me, m); phase = 'wait'; wait = st.over ? 1.6 : m ? 1.5 : .7; hud();
}
function say(me, m) {
  if (!m || st.over) return; let t = m, bad = /^Faul/.test(m);
  if (duo) { if (bad) t = 'Faul (' + PN(me) + ')' + m.slice(4) + (st.hand ? '. Białą ustawia ' + PN(st.turn) : ''); else if (/^Gracz/.test(m)) t = PN(0) + ': ' + st.group[0] + ' · ' + PN(1) + ': ' + st.group[1]; else if (/^\+/.test(m)) t = PN(me) + ' ' + m; return toast(t, bad); }
  if (bad && MK) t = (me ? 'Faul rywala' : 'Twój faul') + m.slice(4).replace('dla przeciwnika', me ? 'dla Ciebie' : 'dla rywala') + (st.hand && !st.pending ? (st.turn ? '. Rywal ustawia białą' : '. Ustawiasz białą') : '');
  else if (bad) t = (me ? 'Faul komputera' : 'Twój faul') + m.slice(4).replace('dla przeciwnika', me ? 'dla Ciebie' : 'dla komputera') + (st.hand ? (st.turn ? '. Komputer ustawia białą' : '. Ustawiasz białą') : '');
  else if (/^Gracz/.test(m)) { const g = st.group[0]; t = `Grasz bilami: ${g}. ${MK ? 'Rywal' : 'Komputer'}: ${st.group[1]}`; }
  else if (/^\+/.test(m)) t = `${me ? RYW() : 'Ty'} ${m}`;
  toast(t, bad && !me);
}
function finish() {
  phase = 'over'; let t = 'Remis', s = ''; const m = /gracz (\d)/.exec(st.over || '');
  if (m) { const win = +m[1] - 1; t = win === 0 ? 'Wygrana!' : 'Przegrana'; s = win === 0 ? 'Pokonujesz komputer na poziomie „' + Bot.LEVELS[OPT.level].name + '”.' : 'Tym razem lepszy był komputer.'; }
  if (m && duo) { t = 'Wygrywa ' + PN(+m[1] - 1); s = ''; }
  if (kind === 'snooker') s += ` Wynik ${st.score[0]} : ${st.score[1]}.`;
  $('eT').textContent = t; $('eS').textContent = s.trim(); $('end').classList.remove('hide'); hud();
}

// ---------- mecz kariery ----------
// window.Gra.mecz({ opis, efekty, naSpec, rozrzut, postep(ja, on, stan), koniec(wynik | null) }) uruchamia mecz z kariery i oddaje wynik.
const DEC = { accept: 'Gram z tego miejsca', pass: 'Oddaję uderzenie', take: 'Gram dalej', spot: 'Ósemka wraca na punkt', rebreak: 'Rozbijam ponownie', hand: 'Biała z ręki', rerack: 'Ustawiam bile i rozbijam', rerackOpp: 'Rywal rozbija jeszcze raz', play: 'Gram', playAgain: 'Rywal gra jeszcze raz', replace: 'Bile wracają, rywal powtarza', first: 'Zaczynam', second: 'Zaczyna rywal' };
const DECT = { afterPush: 'Rywal zagrał wypchnięcie', illegalBreak: 'Nieprawidłowe rozbicie', wrongBall10: 'Bila wbita niezgodnie z deklaracją', eightOnBreak: 'Ósemka wpadła z rozbicia', breakFoul8: 'Faul przy rozbiciu', illegalBreak8: 'Nieprawidłowe rozbicie', afterFoul: 'Faul rywala', respotBlack: 'Remis: dogrywka na czarnej' };
const hsh = t => { let q = 0; for (let i = 0; i < t.length; i++) q = (q * 31 + t.charCodeAt(i)) | 0; return Math.abs(q); };
const kPres = () => { if (!MK) return 0; const o = MK.o; return o.stala ? 0 : MK.ja === o.do - 1 && MK.on === o.do - 1 ? 1 : o.final ? .4 : 0; };
const partia = () => kind === 'snooker' ? 'Frejm' : 'Partia';
function kOff() { if ($('n0')) $('n0').textContent = 'Ty'; if (MK) cueLook(null); if (MK && w && specB) w.T.spec = specB; MK = null; specB = null; aiRes = null; before = null; for (const id of ['dec', 'kp', 'msc', 'bPush']) if ($(id)) $(id).classList.add('hide'); if ($('eAgain')) { $('eAgain').classList.remove('hide'); $('eMenu').textContent = 'Menu'; } }
function kHud() { const e = $('msc'); if (!e) return; if (!MK) return e.classList.add('hide'); const o = MK.o; e.textContent = MK.ja + ' : ' + MK.on + ' · ' + (o.stala ? 'gramy ' + o.stala : 'do ' + o.do); e.title = o.turniej + ', ' + o.runda; e.classList.remove('hide'); }
// wygląd kupionego kija: barwienie części modelu kija (szczyt, łączniki, przód, owijka, tył); null przywraca zwykły kij
function cueLook(wg) { const ch = G.cue && G.cue.children; if (!ch || ch.length < 10) return; const set = (i, c) => { const m = ch[i].material; if (!m || !m.color) return; if (!m.userData.c0) m.userData.c0 = m.color.getHex(); m.color.set(c == null ? m.userData.c0 : c); };
  const W = wg || {}; set(3, wg ? W.shaft : null); for (const i of [5, 9]) set(i, wg ? W.butt : null); for (const i of [4, 6, 8]) set(i, wg ? W.ring : null); set(7, wg ? W.wrap : null); G.rysN = 3; }
// parametry kija gracza obowiązują tylko przy jego uderzeniach; rywal gra na ustawieniach stołu
function kSpec() { if (!MK || !w) return; if (!specB) specB = w.T.spec; MK.ef = null; if (st.turn !== 0 || !MK.x.efekty || !MK.x.naSpec) { w.T.spec = specB; cueLook(null); return; } const ef = MK.x.efekty({ rozbicie: brk && kind === 'pool', presja: kPres() > .9 }); MK.ef = ef; w.T.spec = ef ? MK.x.naSpec(specB, ef.f) : specB; cueLook(ef && ef.kij !== 'Klubowy' ? ef.wyglad : null); }
function snapshotK() { return { v: 1, k: 1, st: JSON.parse(JSON.stringify(st)), shotN, br0: MK.br0, lastW: MK.lastW, brejki: MK.brejki, najw: MK.najw, balls: w.balls.map(b => ({ x: b.x, y: b.y, z: b.z, q: b.q.slice(), on: b.on, off: !!b.off, pot: b.pot })) }; }
function frameK(d) {
  const o = MK.o; mode = 'game'; duo = false; kind = o.gra === 'snooker' ? 'snooker' : 'pool'; sndSet(); saved = null;
  w = P.rack(P.makeWorld(kind), Math.random); specB = w.T.spec; const R = w.T.spec.R;
  if (d) { st = d.st; w.balls.forEach((b, i) => { const q = d.balls[i]; if (!q) return; Ru.put(b, +q.x || 0, +q.y || 0, R); if (Array.isArray(q.q) && q.q.length === 4) b.q = q.q.map(Number); if (!q.on) { b.on = false; b.mov = false; b.off = !!q.off; b.pot = q.pot; b.z = +q.z || 0; } }); shotN = d.shotN | 0; brk = !!st.first; }
  else { breaker = o.lam === 'win' && MK.lastW != null ? MK.lastW : (MK.br0 + MK.ja + MK.on) % 2; st = Ru.start(kind, { game: kind === 'pool' ? String(o.gra) : undefined, pro: true, breaker, rules: o.zasady || undefined }); Ru.rack(w, st, Math.random); shotN = 0; brk = true; }
  undo = null; ai = null; aiRes = null; before = null; const L = STY.filter(q => q.id !== 'arena'), sty = kind === 'pool' && L.length ? L[hsh(o.ev) % L.length].id : OPT.style;
  S3.table(G, w.T, OPT.cloth, sty); S3.balls(G, w); hallSync(); A.a = A.b = 0; A.ex = 0; A.p = kind === 'pool' ? 90 : 55; A.elev = null; A.push = false;
  $('n1').textContent = o.rywal.n; $('n0').textContent = MK.x.nazwa || 'Ty'; $('bUndo').classList.add('hide'); for (const id of ['menu', 'end', 'opt', 'spin', 'dec', 'kp']) $(id).classList.add('hide'); cam.snap = true; kHud(); turn(); physUI();
}
function frameEnd() {
  const win = st.winner, o = MK.o; if (win === 0) MK.ja++; else if (win === 1) MK.on++; MK.lastW = win == null ? MK.lastW : win; kHud();
  if (kind === 'snooker' && st.best && st.best[0] > MK.najw) MK.najw = st.best[0];
  const done = o.stala ? MK.ja + MK.on >= o.stala : MK.ja >= o.do || MK.on >= o.do;
  if (done) { phase = 'over'; $('eT').textContent = MK.ja === MK.on ? 'Remis' : MK.ja > MK.on ? 'Wygrywasz mecz!' : 'Porażka'; $('eS').textContent = o.turniej + ', ' + o.runda + '. Wynik ' + MK.ja + ' : ' + MK.on + ', rywal: ' + o.rywal.n + '.'; $('eAgain').classList.add('hide'); $('eMenu').textContent = 'Wróć do kariery'; $('end').classList.remove('hide'); hud(); return; }
  MK.x.postep(MK.ja, MK.on, null); toast(win == null ? partia() + ' bez rozstrzygnięcia: powtórka' : partia() + (win === 0 ? ' dla Ciebie' : ' dla rywala') + ' · ' + MK.ja + ' : ' + MK.on, win === 1); MK.next = true; phase = 'wait'; wait = 2.4; hud();
}
function kExit(done) { const x = MK.x, res = done ? { ja: MK.ja, rywal: MK.on, brejki: MK.brejki, najwyzszy: MK.najw } : null; kOff(); $('end').classList.add('hide'); phase = 'menu'; cam.off = 28; cam.elU = 24; $('mBack').classList.add('hide'); $('menu').classList.remove('hide'); hud(); x.koniec(res); }
function decideK() {
  const p = st.pending; if (p.who === 0) { phase = 'decide'; const e = $('dec'); e.innerHTML = '<b>' + (DECT[p.type] || 'Decyzja') + (p.freeBall ? ' · masz wolną bilę' : '') + '</b><div>' + p.options.map(q => '<button class="btn" data-dec="' + q + '">' + (DEC[q] || q) + '</button>').join('') + '</div>'; e.classList.remove('hide'); hud(); return; }
  let q = p.options[0]; try { q = Bot.choose(w, st, MK.prof) || q; } catch (e) { console.error(e); } applyDec(q);
}
function applyDec(q) { const who = st.pending.who; let m = ''; try { m = Ru.decide(w, st, q, { before, rnd: Math.random }) || ''; } catch (e) { console.error(e); st.pending = null; } $('dec').classList.add('hide'); if (who === 1) toast(RYW() + ': ' + (DEC[q] || q).toLowerCase()); else if (m) toast(m); predKey = ''; phase = 'wait'; wait = who === 1 ? 1.4 : .35; hud(); }
// zamiar gracza z dokładnego przebiegu uderzenia (bez rozrzutu ręki): pierwsza trafiona bila oraz bila i łuza wbicia (brak wbicia = zagranie odstawne)
function intent() { const c = P.clone(w), k = c.balls[0]; P.strike(c, k, A.phi, Vof(A.p), A.a, A.b, A.elev); let i = 0; while (c.t < 25 && P.step(c) && ++i < 400000) { } const h = c.events.find(q => q.type === 'ball' && (q.a === 0 || q.b === 0)), e = c.events.find(q => q.type === 'pot' && q.a !== 0); return { first: h ? (h.a === 0 ? h.b : h.a) : null, pot: e ? { ball: e.a, pocket: e.p } : null }; }
window.Gra = { mecz(x) { audio(); kOff(); const o = x.opis, d = o.stan; MK = { x, o, ja: o.ja || 0, on: o.on || 0, prof: Bot.profile(o.rywal.s), brejki: [], najw: 0, br0: Math.random() < .5 ? 0 : 1, lastW: null, sh: null, ef: null, next: false };
  if (d && d.k === 1 && d.st && Array.isArray(d.balls)) { MK.br0 = d.br0 | 0; MK.lastW = d.lastW == null ? null : d.lastW; MK.brejki = d.brejki || []; MK.najw = d.najw || 0; frameK(d); } else frameK(); }, get wMeczu() { return !!MK; } };

// ---------- przewidywany tor (linie celowania) ----------
let pred = null, predKey = '', predN = 0;
const cut = (pts, max) => { let l = 0; const o = [pts[0]]; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (l + d > max) { const k = (max - l) / d; o.push([lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]); break; } l += d; o.push(pts[i]); } return o; };
function predict() {
  const cb = w.balls[0]; if (!cb.on || !(OPT.aid || OPT.cone)) return null; const CE = window.Celownik, trzeba = !!CE && (OPT.cone || (OPT.aid === 2 && OPT.dyn)), dlg = trzeba && !OPT.cone;
  const c = P.clone(w), k = c.balls[0], t0 = performance.now(), R = w.T.spec.R; P.strike(c, k, A.phi, Vof(A.p), A.a, A.b, elev());
  const pr = { cue: [[k.x, k.y]], obj: [], after: [], id: null, hit: null, cone: null }; let n = 0, o = null, tHit = 0, rails = 0, lx = k.x, ly = k.y, ei = 0, cn = null, brak = false;
  while (c.t < 14 && P.step(c)) {
    if (!o) { const e = c.events.find(q => q.type === 'ball' && (q.a === 0 || q.b === 0)); if (e) { pr.id = e.a === 0 ? e.b : e.a; o = c.balls.find(b => b.id === pr.id); const sg = e.a === 0 ? 1 : -1; pr.hit = { x: e.x - e.nx * sg * R, y: e.y - e.ny * sg * R }; pr.cue.push([pr.hit.x, pr.hit.y]); pr.after.push([pr.hit.x, pr.hit.y]); pr.obj.push([e.x + e.nx * sg * R, e.y + e.ny * sg * R]); tHit = c.t;
        if (trzeba) { const v = e.a === pr.id ? e.va : e.vb, O = pr.obj[0], dl = Math.hypot(pr.hit.x - lx, pr.hit.y - ly), din = dl > 1e-5 ? Math.atan2(pr.hit.y - ly, pr.hit.x - lx) : A.phi; let dc = din - Math.atan2(O[1] - pr.hit.y, O[0] - pr.hit.x); while (dc > Math.PI) dc -= 2 * Math.PI; while (dc < -Math.PI) dc += 2 * Math.PI;
          let d1 = 0; for (let i = 1; i < pr.cue.length; i++) d1 += Math.hypot(pr.cue[i][0] - pr.cue[i - 1][0], pr.cue[i][1] - pr.cue[i - 1][1]);
          cn = pr.cone = { O, dir: Math.atan2(v[1], v[0]), cut: Math.abs(dc), d1, d2: 0, pot: false, ref: .28 * w.T.spec.L, dyn: !!OPT.dyn, R, done: false }; ei = c.events.length; } } }
    if (!o) { lx = k.x; ly = k.y; }
    else if (cn && !cn.done) { if (!cn.kOk) { const dx = o.x - cn.O[0], dy = o.y - cn.O[1]; if (dx * dx + dy * dy > 2.25e-4) { cn.dir = Math.atan2(dy, dx); cn.kOk = true; } }
      for (; ei < c.events.length; ei++) { const q = c.events[ei]; if (((q.type === 'cushion' || q.type === 'pot') && q.a === pr.id) || (q.type === 'ball' && (q.a === pr.id || q.b === pr.id))) { cn.done = true; cn.pot = q.type === 'pot'; break; } } cn.d2 = Math.hypot(o.x - cn.O[0], o.y - cn.O[1]) + (cn.done ? R : 0); if (!cn.done && !o.mov) cn.done = true; }
    if (++n % 10) continue;
    if (!o) { pr.cue.push([k.x, k.y]); rails = c.events.filter(q => q.type === 'cushion').length; if (OPT.aid === 1 && rails) break; if (rails > 3) break; }
    else { const wcz = c.t - tHit <= .9; if (wcz) pr.after.push([k.x, k.y]); if (wcz || (dlg && cn && !cn.done)) pr.obj.push([o.x, o.y]); if (!wcz && (!cn || cn.done || c.t - tHit > 4)) break; }
    if (n % 200 === 0 && performance.now() - t0 > 9) { brak = true; break; }
  }
  if (cn) { const hx = w.T.spec.L / 2 - R, hy = w.T.spec.W / 2 - R, cx = Math.cos(cn.dir), cy = Math.sin(cn.dir), tx = Math.abs(cx) > 1e-6 ? ((cx > 0 ? hx : -hx) - cn.O[0]) / cx : 1e9, ty = Math.abs(cy) > 1e-6 ? ((cy > 0 ? hy : -hy) - cn.O[1]) / cy : 1e9;
    cn.dg = Math.max(.05, Math.min(tx, ty)); if (!cn.done) cn.d2 = brak ? Math.max(cn.d2, cn.dg) : Math.max(cn.d2, Math.min(.9, cn.dg)); }   // dg: droga do bandy albo łuzy w linii prostej
  pr.cue = cut(pr.cue, OPT.aid === 2 ? 5 : 2.4);
  if (OPT.aid === 2) { pr.after = pr.after.length > 1 ? cut(pr.after, .32) : [];
    if (OPT.cone && CE) pr.obj = [];                                                   // klin albo dymek zastępuje linię biegu trafianej bili
    else if (dlg && cn) pr.obj = pr.obj.length > 1 ? cut(pr.obj, CE.params(cn).line) : [];          // długość linii z trudności wbicia
    else pr.obj = pr.obj.length > 1 ? cut(pr.obj, .5) : []; } else { pr.obj = []; pr.after = []; }
  return pr;
}

// ---------- dźwięk ----------
const DZ = window.Dzwiek || null, potV = {};
const hallWant = () => kind === 'snooker' && window.Arena ? 'arena' : 'klub';
function sndSet() { if (DZ) DZ.set({ on: !!OPT.sound, kind, room: hallWant() }); }
function audio() { if (DZ && OPT.sound) DZ.unlock(); } // w geście użytkownika: iPhone pozwala włączyć dźwięk tylko wtedy
for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, () => { if (DZ && OPT.sound) DZ.unlock(); }, { capture: true, passive: true });
// zdarzenia fizyki z ostatniej klatki -> dźwięki. Tył łuzy (pocketwall) słychać tylko przy mocnym wbiciu; jego prędkość decyduje też o tym, jak bila obija się w łuzie.
function flushSnd() {
  if (!w) return; const q = []; let t0 = -1;
  for (; evI < w.events.length; evI++) { const e = w.events[evI]; let s = null;
    if (e.type === 'ball') s = { ty: 'ball', v: e.v }; else if (e.type === 'cushion') s = { ty: 'cushion', v: Math.abs(e.v) }; else if (e.type === 'cue') s = { ty: e.miscue ? 'miscue' : 'cue', v: e.v || 3, key: 1 };
    else if (e.type === 'pocketwall') { if (e.v > .25) { potV[e.a] = Math.max(potV[e.a] || 0, e.v); s = { ty: 'wall', v: e.v, key: 1 }; } }
    else if (e.type === 'pot') { s = { ty: 'drop', v: potV[e.a] || 0, key: 1, more: w.balls.some(o => o.id !== e.a && !o.on && o.pot === e.p) }; delete potV[e.a]; }
    else if (e.type === 'bed') s = { ty: 'bed', v: e.v }; else if (e.type === 'off') s = { ty: 'off', v: 1, key: 1 };
    if (s) { if (t0 < 0) t0 = e.t; s.dt = clamp(e.t - t0, 0, .06); q.push(s); } }
  if (!q.length || !DZ || !OPT.sound || SPEED > 1) return;
  const top = q.filter(s => !s.key).sort((x, y) => y.v - x.v).slice(0, 9), roll = !/^(apex|ox|victory)$/.test(OPT.style || ''); // przy rozbiciu grają najgłośniejsze zderzenia
  for (const s of q) if (s.key || top.includes(s)) DZ.play(s.ty, s.v, { delay: s.dt, more: s.more, roll });
}

// ---------- kamera ----------
function camGoal() {
  const s = w.T.spec, cb = w.balls[0], asp = VW / VH, fx = Math.cos(A.phi), fy = Math.sin(A.phi);
  if (phase === 'menu') return { az: deg(A.phi) + 180 + cam.off, el: 26, d: s.L * 1.1, tx: 0, ty: 0 };   // ekran startowy: wokół środka stołu
  if (cam.top) { const vf = rad(G.cam.fov) / 2, hf = Math.atan(Math.tan(vf) * asp), land = asp >= 1, a = (s.L + .62) / 2, b = (s.W + .62) / 2; const d = Math.max((land ? a : b) / Math.tan(hf), (land ? b : a) / Math.tan(vf)); return { az: land ? -90 : 180, el: 89.5, d: d * cam.zoom, tx: 0, ty: 0 }; }
  const d0 = s.L * (1.18 + .6 * Math.max(0, 1.25 - asp)), run = phase === 'run' || phase === 'wait', z = run ? Math.max(cam.zoom, 1) : cam.zoom, d = d0 * z, lead = .1 * d * Math.max(0, 1 - z);
  let tx = cb.on ? cb.x + fx * lead : 0, ty = cb.on ? cb.y + fy * lead : 0; if (run) { tx = cam.tx; ty = cam.ty; }
  return { az: deg(A.phi) + 180 + cam.off, el: run ? Math.max(cam.elU, 26) : cam.elU, d, tx, ty, hold: run };
}
function camStep(dt) {
  const g = camGoal(), k = cam.snap ? 1 : 1 - Math.exp(-dt * (phase === 'aim' && drag && drag.type === 'aim' ? 26 : 7)); cam.snap = false;
  cam.az += (((g.az - cam.az) % 360 + 540) % 360 - 180) * k; cam.el += (g.el - cam.el) * k; cam.d += (g.d - cam.d) * k;
  if (!(drag && drag.type === 'ball')) { cam.tx += (g.tx - cam.tx) * k; cam.ty += (g.ty - cam.ty) * k; }
  const a = rad(cam.az), e = rad(cam.el), h = cam.d * Math.cos(e), c = G.cam; c.position.set(cam.tx + h * Math.cos(a), cam.ty + h * Math.sin(a), Math.max(.06, cam.d * Math.sin(e))); c.lookAt(cam.tx, cam.ty, 0);
}

// ---------- wskaźniki na ekranie ----------
let tT = 0;
function toast(t, bad) { const e = $('toast'); e.textContent = t; e.className = 'pan show' + (bad ? ' bad' : ''); tT = 2.6; }
function hint(t) { const e = $('hint'); if (t) { e.textContent = t; e.classList.remove('off'); hintT = 7; } else e.classList.add('off'); }
const chip = id => `<i class="${id > 8 ? 's' : ''}" style="background-color:${S3.col(kind, id)}"></i>`;
function hud() {
  if (!w) return; const game = mode === 'game', my = human() && phase === 'aim';
  $('p0').classList.toggle('on', game && st.turn === 0 && phase !== 'over'); $('p1').classList.toggle('on', game && st.turn === 1 && phase !== 'over');
  for (const i of [0, 1]) {
    let sc = '', sub = '', bl = '';
    if (!game) { if (i === 0) sub = 'Wolny stół, bez zasad'; else sub = 'Przeciągaj dowolne bile'; }
    else if (kind === 'snooker') { sc = st.score[i]; sub = st.turn === i && !st.over ? (st.brk ? `brejk ${st.brk} · ` : '') + 'gra: ' + Ru.target(w, Object.assign({}, st, { turn: i })) : ''; }
    else if (st.game === '9' || st.game === '10') { sub = st.turn === i && !st.over ? (st.first ? 'rozbicie' : 'gra: ' + Ru.target(w, st)) : ''; if (st.turn === i) bl = w.balls.filter(b => b.on && b.id).map(b => b.id).sort((x, y) => x - y).map(chip).join(''); if (MK) sc = i ? MK.on : MK.ja; }
    else { if (MK) sc = i ? MK.on : MK.ja; const g = st.group[i]; sub = g ? g : st.first ? 'rozbicie' : 'stół otwarty'; if (g) { const ids = w.balls.filter(b => b.on && b.id && b.id !== 8 && (b.id < 8 ? 'pełne' : 'połówki') === g).map(b => b.id); bl = (ids.length ? ids : [8]).map(chip).join(''); } }
    $('s' + i).textContent = sc; $('g' + i).textContent = sub; $('b' + i).innerHTML = bl;
  }
  let s = ''; if (!game) s = phase === 'run' || phase === 'stroke' ? 'Bile w ruchu' : 'Trening' + (tSer ? (kind === 'snooker' ? ' · brejk ' + tSer : ' · wbite z rzędu: ' + tSer) : ''); else if (phase === 'think') s = ai && ai.stage !== 'think' ? (MK ? 'Rywal uderza' : 'Komputer uderza') : (MK ? RYW() + ' myśli…' : 'Komputer myśli…'); else if (phase === 'run' || phase === 'stroke') s = 'Bile w ruchu'; else if (phase === 'decide') s = 'Twoja decyzja'; else if (phase === 'aim') s = (duo ? PN(st.turn) : 'Twoja kolej') + ' · ' + (brk ? 'rozbicie' : 'cel: ' + Ru.target(w, st)) + (MK && st.free ? ' · wolna bila' : '') + (MK && A.push ? ' · wypchnięcie' : ''); else if (phase === 'over') s = MK ? 'Koniec meczu' : 'Koniec partii';
  $('stat').textContent = s; $('stat').classList.toggle('hide', !s);
  for (const id of ['rgt', 'spinB', 'fine']) $(id).classList.toggle('off', !my); $('go').disabled = !my;
  if ($('bPush')) { $('bPush').classList.toggle('hide', !(MK && st.push && my)); $('bPush').classList.toggle('act', !!A.push); }
  pwUI(); spinDraw($('spM'), 152, false);
}
function pwUI() { $('pwF').style.height = A.p + '%'; $('pwT').textContent = Math.round(A.p) + '%'; }
function spinDraw(c, W, big) {
  const q = c.getContext('2d'), r = W / 2 - (big ? 12 : 6), cx = W / 2, cy = W / 2; q.clearRect(0, 0, W, W);
  const g = q.createRadialGradient(cx - r * .3, cy - r * .35, r * .1, cx, cy, r); g.addColorStop(0, '#fffdf4'); g.addColorStop(.7, '#ece3cd'); g.addColorStop(1, '#b9ae95'); q.fillStyle = g; q.beginPath(); q.arc(cx, cy, r, 0, 2 * Math.PI); q.fill();
  if (w) { const k = kiks(); if (k < 1) { q.setLineDash([big ? 8 : 4, big ? 7 : 4]); q.strokeStyle = 'rgba(190,40,40,.75)'; q.lineWidth = big ? 2.5 : 1.5; q.beginPath(); q.arc(cx, cy, r * k, 0, 2 * Math.PI); q.stroke(); q.setLineDash([]); } }
  q.strokeStyle = 'rgba(0,0,0,.16)'; q.lineWidth = 1; q.beginPath(); q.moveTo(cx - r, cy); q.lineTo(cx + r, cy); q.moveTo(cx, cy - r); q.lineTo(cx, cy + r); q.stroke();
  q.fillStyle = '#1f6fc0'; q.strokeStyle = '#0c2f58'; q.lineWidth = big ? 3 : 2; q.beginPath(); q.arc(cx + A.a * r, cy - A.b * r, big ? 15 : 8, 0, 2 * Math.PI); q.fill(); q.stroke();
}
function spinLabel() { const o = Math.hypot(A.a, A.b), k = w ? kiks() : 1, n = []; if (A.b > .02) n.push('górna'); if (A.b < -.02) n.push('dolna'); if (A.a > .02) n.push('prawa'); if (A.a < -.02) n.push('lewa'); return o < .02 ? 'Środek bili, bez rotacji' : `${n.join(' + ')} · ${Math.round(o * 100)}% promienia bili` + (o > k + 1e-9 ? ' · za granicą kredy: kiks!' : ''); }
function spinTxt() { $('spT').textContent = spinLabel(); $('elT').textContent = A.ex + '°'; }
// przesuwanie punktu uderzenia ruchem myszy lub palca (względnie, ok. 95 px na promień bili) z powiększonym podglądem
let spHt = 0;
function spinHud(on) { const e = $('spH'); clearTimeout(spHt); if (on) { e.classList.remove('off'); spinDraw($('spHC'), 340, true); $('spHT').textContent = spinLabel(); } else spHt = setTimeout(() => e.classList.add('off'), 500); }
function spinBy(d, dx, dy, slow) { const k = (slow ? .25 : 1) / 105; let a = d.ra + dx * k, b = d.rb - dy * k; const o = Math.hypot(a, b); if (o > .9) { a *= .9 / o; b *= .9 / o; } d.ra = a; d.rb = b; A.a = Math.abs(a) < .035 ? 0 : a; A.b = Math.abs(b) < .035 ? 0 : b; spinHud(true); spinDraw($('spM'), 152, false); }

// ---------- sterowanie ----------
const pts = new Map(); let drag = null, pinch = null;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hitV = new THREE.Vector3();
function onTable(e, z) { const r = cvs.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, G.cam); pl.constant = -z; return ray.ray.intersectPlane(pl, hitV) ? { x: hitV.x, y: hitV.y } : null; }
function scr(x, y, z) { hitV.set(x, y, z).project(G.cam); return { x: (hitV.x + 1) / 2 * VW, y: (1 - hitV.y) / 2 * VH }; }
const CUE_LEN = 1.42; let pullNow = .06, pullK = .0011;
function cuePts() {
  const cb = w.balls[0], R = w.T.spec.R, el = elev(), fx = Math.cos(A.phi), fy = Math.sin(A.phi), ce = Math.cos(el), se = Math.sin(el), d = [fx * ce, fy * ce, -se], u = [fx * se, fy * se, ce], r = [fy, -fx, 0], c = Math.sqrt(Math.max(0, 1 - A.a * A.a - A.b * A.b));
  const tip = [cb.x, cb.y, cb.z].map((q, i) => q + R * (A.a * r[i] + A.b * u[i] - c * d[i]) - d[i] * pullNow), o = [], tf = Math.tan(rad(G.cam.fov) / 2);
  for (let i = 0; i <= 20; i++) { const t = CUE_LEN * i / 20; hitV.set(tip[0] - d[0] * t, tip[1] - d[1] * t, tip[2] - d[2] * t).applyMatrix4(G.cam.matrixWorldInverse); const zc = hitV.z; if (zc > -.08) continue; hitV.applyMatrix4(G.cam.projectionMatrix); o.push({ x: (hitV.x + 1) / 2 * VW, y: (1 - hitV.y) / 2 * VH, s: VH / (2 * tf * -zc), t }); }
  return o;
}
function cueHit(e) {
  if (!w.balls[0].on) return null; const rc = cvs.getBoundingClientRect(), mx = e.clientX - rc.left, my = e.clientY - rc.top, p = cuePts(); if (p.length < 2) return null;
  const base = e.pointerType === 'touch' ? 26 : 13; let hit = false;
  for (let i = 1; i < p.length && !hit; i++) { const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, k = clamp(((mx - a.x) * dx + (my - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); if (Math.hypot(mx - a.x - dx * k, my - a.y - dy * k) < base + .014 * lerp(a.s, b.s, k)) hit = true; }
  if (!hit) return null; const a = p[0], b = p[p.length - 1], q = p.find(v => v.t >= .28) || b; let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy); if (l < 24) { dx = 0; dy = 1; } else { dx /= l; dy /= l; }
  return { dx, dy, full: clamp(Math.hypot(q.x - a.x, q.y - a.y) * 1.6, 220, 360) };
}
function cueRelease(d, cancel) { cvs.style.cursor = ''; if (d.type !== 'cue') return; if (cancel || !d.moved || A.p < 2) { A.p = d.p0; hint(d.moved ? 'Uderzenie anulowane' : ''); pwUI(); return; } shoot(true); }
cvs.addEventListener('pointerdown', e => {
  audio(); cvs.focus({ preventScroll: true }); try { cvs.setPointerCapture(e.pointerId); } catch (x) { } pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: cam.zoom }; if (drag && drag.type === 'cue') { A.p = drag.p0; pwUI(); cvs.style.cursor = ''; } if (drag && drag.type === 'spin') spinHud(false); drag = null; return; }
  if (!w || pts.size > 2) return; const R = w.T.spec.R, aim = phase === 'aim' && human(), h = onTable(e, R);
  if (aim && h) { const grab = R * (e.pointerType === 'touch' ? 2.6 : 1.5); let b = null;
    if (handOn() && w.balls[0].on && Math.hypot(h.x - w.balls[0].x, h.y - w.balls[0].y) < grab) b = w.balls[0];
    else if (mode === 'train') b = w.balls.find(q => q.on && q.id && Math.hypot(h.x - q.x, h.y - q.y) < grab * .8);
    if (b) { drag = { type: 'ball', b, ox: h.x - b.x, oy: h.y - b.y }; hint(''); return; } }
  if (aim && e.button === 2) { drag = { type: 'spin', ra: A.a, rb: A.b }; spinHud(true); hint(''); return; }
  const cs = aim && cam.top ? scr(w.balls[0].x, w.balls[0].y, R) : null, ang = cs ? Math.atan2(e.clientY - cs.y, e.clientX - cs.x) : 0;
  if (aim && e.button === 0) { const c = cueHit(e); if (c) { drag = { type: 'cue', pend: true, x: e.clientX, y: e.clientY, dx: c.dx, dy: c.dy, full: c.full, p0: A.p, moved: false, cs, ang, slow: e.shiftKey }; cvs.style.cursor = 'grabbing'; return; } }
  drag = { type: aim && e.button !== 2 ? 'aim' : 'orbit', x: e.clientX, y: e.clientY, cs, ang, slow: e.shiftKey };
});
cvs.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse' && w && !drag) cvs.style.cursor = phase === 'aim' && human() && cueHit(e) ? 'grab' : ''; return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; cam.zoom = clamp(pinch.z * pinch.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1), .22, 2.2); return; }
  if (!drag || !w) return;
  if (drag.type === 'spin') { spinBy(drag, dx, dy, e.shiftKey); return; }
  if (drag.type === 'cue') { const ox = e.clientX - drag.x, oy = e.clientY - drag.y, al = ox * drag.dx + oy * drag.dy;
    if (drag.pend) { if (Math.hypot(ox, oy) < 7) return; if (Math.abs(al) < Math.abs(ox * drag.dy - oy * drag.dx)) { drag.type = 'aim'; cvs.style.cursor = ''; } else { drag.pend = false; hint('Odciągnij kij, aby dodać siły. Puść, aby uderzyć.'); } }
    if (drag.type === 'cue') { const s = al / drag.full * 100; if (Math.abs(s) > 1.5) drag.moved = true; A.p = clamp(drag.p0 + s, 0, 100); pwUI(); return; } }
  if (drag.type === 'ball') { const R = w.T.spec.R, h = onTable(e, R); if (!h) return; const b = drag.b, sp = w.T.spec; let x = clamp(h.x - drag.ox, -sp.L / 2 + R + 1e-6, sp.L / 2 - R - 1e-6), y = clamp(h.y - drag.oy, -sp.W / 2 + R + 1e-6, sp.W / 2 - R - 1e-6);
    if (b.id === 0 && mode !== 'train') { if (kind === 'snooker' && !(st.pro && st.rules && st.rules.shootOut && !st.first)) { const q = P.spots(w.T); x = Math.min(x, q.baulk - 1e-6); const dx = x - q.baulk, d = Math.hypot(dx, y); if (d > q.D - 1e-4) { const k = (q.D - 1e-4) / d; x = q.baulk + dx * k; y *= k; } } else if (kind !== 'snooker' && headK()) x = Math.min(x, -sp.L / 4); }
    if (b.id === 0 ? canPut(x, y) : P.free(w, x, y, b.id)) { b.x = x; b.y = y; if (b.id === 0 && mode !== 'train') autoAim(); predKey = ''; } return; }
  const slow = drag.slow || e.shiftKey ? .1 : 1;
  if (drag.type === 'aim') {
    if (drag.cs) { const a = Math.atan2(e.clientY - drag.cs.y, e.clientX - drag.cs.x); let d = a - drag.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; drag.ang = a; A.phi += (VW / VH >= 1 ? -d : -d) * slow; }
    else { const hf = 2 * Math.atan(Math.tan(rad(G.cam.fov) / 2) * VW / VH); const fast = slow < 1 ? 1 : clamp(Math.abs(dx) / 9, 1, 3.2); A.phi -= dx * hf / VW * .8 * Math.min(1, .3 + cam.zoom * .7) * fast * slow; cam.elU = clamp(cam.elU + dy * .16, 5, 82); }
  } else if (drag.type === 'orbit') { cam.off -= dx * .25; cam.elU = clamp(cam.elU + dy * .2, 5, 82); }
});
const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { const d = drag; drag = null; if (d && d.type === 'spin') spinHud(false); if (d) cueRelease(d, e.type === 'pointercancel'); } };
cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up);
cvs.addEventListener('wheel', e => { e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * .0012), .22, 2.2); }, { passive: false });
cvs.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (!w || phase !== 'aim' || !human() || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key;
  if (k === 'Escape' && drag && drag.type === 'cue') { A.p = drag.p0; drag = { type: 'none' }; cvs.style.cursor = ''; hint('Uderzenie anulowane'); pwUI(); return; }
  if (k === 'ArrowLeft' || k === 'ArrowRight') { A.phi += rad((k === 'ArrowLeft' ? 1 : -1) * (e.shiftKey ? 2 : e.altKey || e.ctrlKey ? .01 : .2)); e.preventDefault(); }
  else if (k === 'ArrowUp' || k === 'ArrowDown') { A.p = clamp(A.p + (k === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1), 2, 100); hud(); e.preventDefault(); }
  else if (k === ' ' || k === 'Enter') { if (e.target.tagName !== 'BUTTON') { shoot(); e.preventDefault(); } }
});
// suwak siły, precyzyjne celowanie
function slide(el, fn) { let on = false, lx = 0; el.addEventListener('pointerdown', e => { on = true; lx = e.clientX; try { el.setPointerCapture(e.pointerId); } catch (x) { } fn(e, 0, true); e.preventDefault(); }); el.addEventListener('pointermove', e => { if (!on) return; fn(e, e.clientX - lx, false); lx = e.clientX; }); const off = () => { on = false; }; el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); }
slide($('pw'), e => { const r = $('pwB').getBoundingClientRect(); A.p = clamp(Math.round((r.bottom - e.clientY) / r.height * 100), 2, 100); hud(); });
slide($('fine'), (e, dx) => { if (phase === 'aim' && human()) A.phi -= rad(dx * (e.pointerType === 'touch' ? .02 : .01)); });
slide($('spC'), e => { const r = $('spC').getBoundingClientRect(), R = r.width / 2 - 12 * r.width / 440; let a = (e.clientX - r.left - r.width / 2) / R, b = -(e.clientY - r.top - r.height / 2) / R; const o = Math.hypot(a, b); if (o > .9) { a *= .9 / o; b *= .9 / o; } A.a = Math.abs(a) < .03 ? 0 : a; A.b = Math.abs(b) < .03 ? 0 : b; spinDraw($('spC'), 440, true); spinTxt(); });
$('elR').oninput = e => { A.ex = +e.target.value; spinTxt(); };
$('spZ').onclick = () => { A.a = A.b = 0; A.ex = 0; $('elR').value = 0; spinDraw($('spC'), 440, true); spinTxt(); };
const openSpin = () => { if (phase !== 'aim' || !human()) return; $('spin').classList.remove('hide'); $('elR').value = A.ex; spinDraw($('spC'), 440, true); spinTxt(); };
// ikona białej: przeciągnięcie przesuwa punkt uderzenia, samo kliknięcie otwiera duże okno z uniesieniem kija
{ const el = $('spinB'); let s = null;
  el.addEventListener('pointerdown', e => { if (phase !== 'aim' || !human()) return; s = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, ra: A.a, rb: A.b, mv: false }; try { el.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); });
  el.addEventListener('pointermove', e => { if (!s) return; if (!s.mv && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 5) return; s.mv = true; spinBy(s, e.clientX - s.lx, e.clientY - s.ly, e.shiftKey); s.lx = e.clientX; s.ly = e.clientY; });
  const end = e => { if (!s) return; const mv = s.mv; s = null; if (mv) spinHud(false); else if (e.type === 'pointerup') openSpin(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('click', e => { if (e.detail === 0) openSpin(); }); }
$('go').onclick = () => { audio(); shoot(); };
$('bCam').onclick = () => { cam.top = !cam.top; cam.zoom = 1; cam.off = 0; $('bCam').classList.toggle('act', cam.top); };
$('bZi').onclick = () => { cam.zoom = clamp(cam.zoom / 1.3, .22, 2.2); }; $('bZo').onclick = () => { cam.zoom = clamp(cam.zoom * 1.3, .22, 2.2); };
$('bUndo').onclick = () => { if (mode !== 'train' || !undo || phase !== 'aim') return; const s = JSON.parse(undo); w.balls.forEach((b, i) => Object.assign(b, s[i])); tSer = undoS; predKey = ''; hud(); };

// ---------- menu, opcje, fizyka ----------
const seg = (id, get, set) => { const el = $(id), paint = () => { for (const b of el.children) b.classList.toggle('sel', b.dataset.v === String(get())); }; el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); saveOpt(); paint(); }); paint(); return paint; };
$('mLv').innerHTML = Bot.LEVELS.map((l, i) => `<button data-v="${i}">${l.name}</button>`).join('');
const pKind = seg('mKind', () => OPT.kind, v => { OPT.kind = v; mmVis(); });
seg('mLv', () => OPT.level, v => { OPT.level = +v; });
// system celowania: linie pełne / linie krótkie / klin / dymek / wyłączony; osobno długość zależna od trudności wbicia albo stała
const AIM = { l2: [2, 0], l1: [1, 0], k: [2, 1], d: [2, 2], x: [0, 0] };
seg('oAim', () => !OPT.aid ? 'x' : OPT.cone === 1 ? 'k' : OPT.cone === 2 ? 'd' : OPT.aid === 1 ? 'l1' : 'l2', v => { const a = AIM[v] || AIM.l2; OPT.aid = a[0]; OPT.cone = a[1]; predKey = ''; }); seg('oDyn', () => OPT.dyn ? 1 : 0, v => { OPT.dyn = +v ? 1 : 0; predKey = ''; }); seg('oSnd', () => OPT.sound, v => { OPT.sound = +v; sndSet(); if (OPT.sound && DZ) DZ.unlock(); }); // efekty obrazu (poziom obróbki w gra-scena.js: localStorage 'bilard-obraz' = 2 pełne, 1 lekkie, 0 wyłączone) i jasność sali (sala.js: 'bilard-sala-jasnosc')
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const fxSet = v => { lsSet('bilard-obraz', String(v)); G.pN = 0; G.pMax = 2; }, fxPaint = $('oFx') ? seg('oFx', () => { const t = lsGet('bilard-obraz'); return t !== null && t !== '' ? clamp(+t || 0, 0, 2) : OPT.q === 1 ? 0 : 2; }, v => fxSet(+v)) : () => {};
seg('oQ', () => OPT.q, v => { OPT.q = +v; fxSet(OPT.q === 1 ? 0 : 2); fxPaint(); fit(); });
if ($('oHj')) seg('oHj', () => { const v = parseFloat(lsGet('bilard-sala-jasnosc')); return String(v > 0 ? v : 1); }, v => { lsSet('bilard-sala-jasnosc', v); hallBuild(); });
// pełny ekran: przycisk przy stole, w stopce menu i w Opcjach, klawisz F. Przeglądarka wpuszcza na pełny ekran tylko po kliknięciu,
// więc zapamiętany wybór wraca przy pierwszym kliknięciu po otwarciu gry. iPhone nie daje stronie pełnego ekranu (tylko filmom):
// tam gra zajmuje cały ekran po dodaniu do ekranu początkowego.
const fsRoot = document.documentElement, fsReq = fsRoot.requestFullscreen || fsRoot.webkitRequestFullscreen, fsOut = document.exitFullscreen || document.webkitExitFullscreen;
const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement), fsApp = !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches));
const fsCan = !!fsReq && !!fsOut && document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false && !fsApp; let fsBye = false, fsPaint = () => {};
const fsNote = t => { $('oFsN').textContent = t || ''; }, fsShow = () => { const on = fsOn(); $('bFs').classList.toggle('act', on); $('bFs').title = on ? 'Zamknij pełny ekran (klawisz F)' : 'Pełny ekran (klawisz F)'; $('mFs').textContent = on ? 'Zamknij pełny ekran' : 'Pełny ekran'; fsPaint(); };
function fsSet(on, cicho) {
  if (!fsCan || on === fsOn()) return; const no = () => { OPT.fs = 0; saveOpt(); fsShow(); if (!cicho) { fsNote('Przeglądarka nie pozwoliła włączyć pełnego ekranu w tym oknie.'); hint('Pełny ekran jest tu niedostępny'); } };
  try { const p = on ? fsReq.call(fsRoot, { navigationUI: 'hide' }) : fsOut.call(document); if (p && p.catch) p.catch(on ? no : () => {}); } catch (e) { if (on) no(); }
}
const fsUser = on => { OPT.fs = on ? 1 : 0; saveOpt(); fsNote(''); fsSet(on); };
if (fsCan) {
  fsPaint = seg('oFs', () => fsOn() ? 1 : 0, v => fsUser(!!+v)); $('bFs').onclick = $('mFs').onclick = () => fsUser(!fsOn());
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (!fsBye) { OPT.fs = fsOn() ? 1 : 0; saveOpt(); } fsShow(); fit(); });
  for (const ev of ['fullscreenerror', 'webkitfullscreenerror']) document.addEventListener(ev, () => { OPT.fs = 0; saveOpt(); fsShow(); });
  addEventListener('pagehide', () => { fsBye = true; }); addEventListener('pageshow', () => { fsBye = false; });
  addEventListener('keydown', e => { if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { fsUser(!fsOn()); e.preventDefault(); } });
  if (OPT.fs) { const raz = e => { if (e.type === 'keydown' && /^(f|F|Escape|Tab|Shift|Control|Alt|Meta)$/.test(e.key)) return; removeEventListener('click', raz, true); removeEventListener('keydown', raz, true); if (OPT.fs) fsSet(true, true); }; addEventListener('click', raz, true); addEventListener('keydown', raz, true); }
  fsShow();
} else {
  $('bFs').classList.add('hide'); $('mFs').classList.add('hide'); $('oFs').classList.add('hide'); OPT.fs = 0;
  fsNote(fsApp ? 'Gra uruchomiona z ikony na ekranie początkowym zajmuje już cały ekran.' : /iPhone|iPod/.test(navigator.userAgent) ? 'iPhone nie pozwala stronie włączyć pełnego ekranu. W Safari dotknij „Udostępnij”, potem „Do ekranu początkowego” i uruchamiaj grę z ikony: wtedy zajmuje cały ekran.' : 'W tym oknie przeglądarka nie udostępnia pełnego ekranu.');
}
const sw = id => { const el = $(id); el.innerHTML = S3.CLOTHS.map(c => `<button data-v="${c[1]}" title="${c[0]}" aria-label="Sukno: ${c[0]}" style="background:${c[1]}"></button>`).join(''); return seg(id, () => OPT.cloth, v => { OPT.cloth = v; S3.clothColor(G, v); swAll(); }); }; let swP = []; const swAll = () => swP.forEach(p => p()); swP = [sw('mCloth'), sw('oCloth')];
// wybór wyglądu dotyczy stołu bilardowego; do snookera jest jeden stół turniejowy
function stVis() { const h = !STY.length; $('mStW').classList.toggle('hide', h || OPT.kind === 'snooker'); $('oStW').classList.toggle('hide', h || kind === 'snooker'); }
{ const stP = [], stSub = () => { const s = STY.find(q => q.id === OPT.style); $('oStS').textContent = s ? s.sub || '' : ''; };
  stVis();
  if (STY.length) for (const id of ['mStyle', 'oStyle']) { $(id).innerHTML = STY.map(s => `<button data-v="${s.id}" title="${s.sub || ''}">${s.name}</button>`).join(''); stP.push(seg(id, () => OPT.style, v => { OPT.style = v; if (w) S3.table(G, w.T, OPT.cloth, OPT.style); predKey = ''; stP.forEach(p => p()); stSub(); })); }
  stSub(); }
$('mGo').onclick = () => { audio(); newGame(OPT.kind, false, OPT.tryb); };
$('mCont').onclick = () => { audio(); if (!resume(store.get(SKEY))) { store.set(SKEY, null); $('mCont').classList.add('hide'); } };
$('mBack').onclick = () => $('menu').classList.add('hide');
// menu główne: lista / panel szybkiej gry, opis wybranej gry pod „Szybka gra”, przyrządy gry schowane pod menu
// trzy tryby z jednym panelem ustawień: szybka gra z komputerem, dwóch graczy na zmianę, trening
const TRYBY = { ai: ['mNew', 'Szybka gra'], duo: ['mDuo', 'Dwóch graczy'], train: ['mTr', 'Trening'] }; let mmT = '';
const ukP = seg('mUk', () => OPT.uk, v => { OPT.uk = v; });
for (const [id, k] of [['mN1', 'n1'], ['mN2', 'n2']]) { const e = $(id); e.value = OPT[k]; e.addEventListener('input', () => { OPT[k] = e.value.trim().slice(0, 14); saveOpt(); }); }
const mmSum = () => { const g = OPT.kind === 'snooker' ? 'Snooker' : 'Ósemka'; $('mNewS').textContent = g + ' · przeciwnik: ' + Bot.LEVELS[OPT.level].name; $('mDuoS').textContent = g + ' · na zmianę przy jednym urządzeniu'; $('mTrS').textContent = g + ' · sam przy stole, bez zasad'; };
const mmVis = () => { const t = OPT.tryb, sn = OPT.kind === 'snooker'; $('mLvW').classList.toggle('hide', t !== 'ai'); $('mNmW').classList.toggle('hide', t !== 'duo'); $('mUkW').classList.toggle('hide', t !== 'train'); $('mUkL').classList.toggle('hide', !sn); if (!sn && OPT.uk === 'linia') { OPT.uk = 'rack'; saveOpt(); } ukP(); $('mSetT').textContent = TRYBY[t][1]; stVis(); };
const mmView = t => { mmT = TRYBY[t] ? t : ''; $('menu').classList.toggle('v-new', !!mmT); for (const k in TRYBY) $(TRYBY[k][0]).classList.toggle('on', k === mmT); if (mmT) { OPT.tryb = mmT; saveOpt(); mmVis(); } };
for (const k in TRYBY) $(TRYBY[k][0]).onclick = () => mmView(mmT === k ? '' : k);
$('mHome').onclick = () => mmView(''); $('mSetup').addEventListener('click', () => setTimeout(mmSum, 0)); mmVis(); mmSum();
let mmOrb = false, mmShift = null; const mmRM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const mmSync = () => { const open = !$('menu').classList.contains('hide'); $('app').classList.toggle('inmenu', open); $('mNew').classList.toggle('pri', $('mBack').classList.contains('hide')); if (open) mmSum(); else { mmView(false); if (mmOrb) { cam.off = 0; mmOrb = false; } } };
new MutationObserver(mmSync).observe($('menu'), { attributes: true, attributeFilter: ['class'] }); mmSync();
// na ekranie startowym kamera powoli okrąża stół; obraz przesunięty w bok, żeby stół nie chował się pod listą
function menuCam(dt) { const m = $('menu'), open = !m.classList.contains('hide'), wide = VW > 820; if (open && phase === 'menu' && !mmRM && !document.hidden) { cam.off += dt * 1.5; mmOrb = true; }
  const want = open && wide ? (m.classList.contains('v-new') ? -.03 : .13) * VW : 0; mmShift = mmShift === null ? want : mmShift + (want - mmShift) * Math.min(1, dt * 5); const c = G.cam;
  if (Math.abs(mmShift) > .5) c.setViewOffset(VW, VH, -mmShift, 0, VW, VH); else if (c.view && c.view.enabled) c.clearViewOffset(); }
$('bMenu').onclick = () => { if (MK) { $('kpF').textContent = 'Poddaj ' + (kind === 'snooker' ? 'frejma' : 'partię'); $('kp').classList.remove('hide'); return; } $('mBack').classList.toggle('hide', phase === 'over' || phase === 'menu'); $('mCont').classList.add('hide'); pKind(); $('menu').classList.remove('hide'); };
$('eAgain').onclick = () => { breaker = 1 - breaker; newGame(kind, true, mode === 'train' ? 'train' : duo ? 'duo' : 'ai'); }; $('eMenu').onclick = () => { if (MK) return kExit(true); $('end').classList.add('hide'); $('mBack').classList.add('hide'); $('menu').classList.remove('hide'); };
document.addEventListener('click', e => { const o = e.target.closest('[data-open]'), c = e.target.closest('[data-close]'); if (c) $(c.dataset.close).classList.add('hide'), hud(); if (o) openPane(o.dataset.open); });
const PANES = { lab: ['laboratorium.html', 'Laboratorium fizyki', 'Po „Zapisz” ustawienia obowiązują w grze'], plan: ['plan-sali.html', 'Plan sali', 'Po „Zapisz układ” sala w tle przebuduje się sama'], dzw: ['dzwieki.html', 'Dźwięki', 'Posłuchaj każdego dźwięku osobno'] };
function openPane(id) {
  if (id === 'phys') { $('menu').classList.add('hide'); $('phys').classList.remove('hide'); if (phase === 'menu') newGame('train'); physUI(); }
  else if (PANES[id]) { const fr = $('labF'), pn = PANES[id]; if (fr.dataset.k !== id) { fr.dataset.k = id; fr.src = pn[0]; }
    $('labT').textContent = pn[1]; $('labS').textContent = pn[2]; paneU = JSON.stringify(store.get(UKEY)); $('opt').classList.add('hide'); $('lab').classList.remove('hide'); }
  else $(id).classList.remove('hide');
}
let paneU = '', hallK = 'klub';
// tło: bilard gra się w sali klubu (sala.js), snooker na arenie turniejowej (arena.js)
function hallBuild() { if (/[?&]nosala/.test(QS)) return false; const k = hallWant(), M = k === 'arena' ? window.Arena : window.Sala; if (!M) return false;
  try { const old = G.hall, sp = k === 'arena' && w ? w.T.spec : null, h = M.build(THREE, { floorZ: -.79, tableL: sp ? sp.L : 2.54, tableW: sp ? sp.W : 1.27, maxAniso: Math.min(16, G.gl.capabilities.getMaxAnisotropy()), uklad: uklad() }); if (old) { G.sc.remove(old.group); if (old.dispose) old.dispose(); } G.hall = h; G.sc.add(h.group); hallK = k; paneU = JSON.stringify(store.get(UKEY)); sndSet(); return true; } catch (e) { console.error('Sala:', e); return false; } }
function hallSync() { if (G.hall && hallWant() !== hallK) hallBuild(); }
$('labX').onclick = () => { $('lab').classList.add('hide'); loadPhys(); physUI(); predKey = ''; if (JSON.stringify(store.get(UKEY)) !== paneU && hallK === 'klub') hallBuild(); };
addEventListener('storage', e => { if (e.key === KEY) { loadPhys(); physUI(); predKey = ''; } else if (e.key === UKEY && hallK === 'klub') hallBuild(); });
function physUI() {
  const k = w ? kind : OPT.kind === 'snooker' ? 'snooker' : 'pool'; $('pKind').textContent = k === 'snooker' ? 'snooker' : 'bilard';
  $('pList').innerHTML = PAR.map(t => t.length < 2 ? `<div class="g">${t[0]}</div>` : `<label for="r_${t[0]}"><span>${t[1]}</span><b id="o_${t[0]}">${f(P.SPECS[k][t[0]], t[5])}</b></label><input type="range" id="r_${t[0]}" min="${t[2]}" max="${t[3]}" step="${t[4]}" value="${P.SPECS[k][t[0]]}">`).join('');
}
const pMsg = t => { $('pMsg').textContent = t; };
$('pList').addEventListener('input', e => { const id = e.target.id.slice(2), t = TUNE.find(q => q[0] === id), k = w ? kind : 'pool'; if (!t) return; P.SPECS[k][id] = +e.target.value; $('o_' + id).textContent = f(+e.target.value, t[5]); predKey = ''; pMsg(savePhys() ? 'Zapisano.' : 'Ta przeglądarka nie pozwala tu zapisywać. Użyj „Kopiuj”.'); if (id === 'muT') hud(); });
$('pDef').onclick = () => { const k = w ? kind : 'pool'; for (const t of TUNE) P.SPECS[k][t[0]] = DEF[k][t[0]]; savePhys(); physUI(); predKey = ''; pMsg('Przywrócono wartości domyślne.'); };
const parText = () => { const k = w ? kind : 'pool'; return JSON.stringify({ [k]: Object.fromEntries(TUNE.map(t => [t[0], P.SPECS[k][t[0]]])) }); };
const pBox = (t, m) => { $('pBox').classList.remove('hide'); $('pTxt').value = t; pMsg(m); $('pTxt').focus(); if (t) $('pTxt').select(); };
$('pCopy').onclick = () => { const t = parText(); let p; try { p = navigator.clipboard.writeText(t); } catch (e) { p = Promise.reject(e); } p.then(() => pMsg('Skopiowano ustawienia do schowka.')).catch(() => pBox(t, 'Schowek niedostępny. Zaznaczony tekst skopiuj ręcznie.')); };
$('pPaste').onclick = () => pBox('', 'Wklej tutaj tekst skopiowany przyciskiem „Kopiuj” (z gry albo z laboratorium) i naciśnij „Wczytaj wklejone”.');
$('pLoad').onclick = () => { const t = $('pTxt').value.trim(); if (!t) return; try { const d = JSON.parse(t); if (!d.pool && !d.snooker) throw 0; applyPar(d); savePhys(); physUI(); predKey = ''; $('pBox').classList.add('hide'); pMsg('Wczytano wklejone ustawienia.'); } catch (e) { pMsg('To nie wygląda na skopiowane ustawienia.'); } };

if ($('dec')) $('dec').addEventListener('click', e => { const b = e.target.closest('[data-dec]'); if (b && MK && st.pending && st.pending.who === 0 && phase === 'decide') applyDec(b.dataset.dec); });
if ($('bPush')) $('bPush').onclick = () => { if (MK && st.push && phase === 'aim' && human()) { A.push = !A.push; hint(A.push ? 'Wypchnięcie: wystarczy zagrać białą w dowolne miejsce, rywal zdecyduje, kto gra dalej.' : ''); hud(); } };
if ($('kp')) { $('kpB').onclick = () => $('kp').classList.add('hide'); $('kpS').onclick = () => { if (MK) kExit(false); };
  $('kpF').onclick = () => { if (!MK || phase === 'run' || phase === 'stroke' || st.over) return; $('kp').classList.add('hide'); $('dec').classList.add('hide'); ai = null; Ru.concede(st, 0); phase = 'wait'; wait = .4; hud(); };
  $('kpM').onclick = () => { if (!MK) return; const o = MK.o; if (o.stala) MK.on = Math.max(MK.on, o.stala - MK.ja); else MK.on = o.do; kExit(true); }; }

// ---------- pętla ----------
let last = performance.now(), acc = 0, SPEED = 1;
function frame(now) {
  const dt = Math.max(0, Math.min(.05, (now - last) / 1000)) * SPEED; last = now; requestAnimationFrame(frame); if (!w) { S3.render(G); return; }
  const R = w.T.spec.R; pullK += ((drag && drag.type === 'cue' ? .0028 : .0011) - pullK) * Math.min(1, dt * 14); let pull = .01 + pullK * A.p, showCue = false;
  if (tT > 0 && (tT -= dt) <= 0) $('toast').classList.remove('show'); if (hintT > 0 && (hintT -= dt) <= 0) hint('');
  if (phase === 'aim') showCue = w.balls[0].on && !(drag && drag.type === 'ball');
  else if (phase === 'stroke') { stroke.t += dt; const back = stroke.quick ? 0 : .28, fwd = .05 + .1 * (1 - A.p / 100), far = stroke.quick ? stroke.from : pull + .05 + .1 * A.p / 100; showCue = true;
    if (stroke.t < back) pull = lerp(pull, far, Math.sin(stroke.t / back * Math.PI / 2)); else if (stroke.t < back + fwd) pull = lerp(far, .002, Math.pow((stroke.t - back) / fwd, 2)); else { pull = .002; stroke = null; fire(); } }
  else if (phase === 'run') { acc += dt; let moving = true, n = 0; const t0 = performance.now();
    while (acc > 0) { const t = w.t; if (!P.step(w)) { moving = false; break; } acc -= Math.max(P.H, w.t - t); if (++n % 20 === 0 && performance.now() - t0 > (SPEED > 1 ? 400 : 40)) { acc = 0; break; } }
    flushSnd(); if (!moving) endShot(); }
  else if (phase === 'wait') { if ((wait -= dt) <= 0) turn(); }
  else if (phase === 'think' && ai) { ai.t += dt; showCue = ai.stage !== 'think' && w.balls[0].on;
    if (ai.stage === 'think') { if (!ai.res) { try { ai.res = ai.gen ? Bot.slice(ai.gen, SPEED > 1 ? 150 : 10) : null; } catch (e) { console.error(e); ai.gen = null; } if (!ai.gen && !ai.res) ai.res = { phi: Math.random() * 6.28, p: 40, a: 0, b: 0, elev: .06, place: null }; }
      if (ai.res && ai.t > .9) { const s = ai.res, cb = w.balls[0]; if (s.place) Ru.put(cb, s.place[0], s.place[1], R); else if (!cb.on) Ru.put(cb, 0, 0, R); ai.phi0 = A.phi; let d = s.phi - A.phi; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; ai.dphi = d; ai.p0 = A.p; A.a = s.a || 0; A.b = s.b || 0; A.elev = s.elev; ai.stage = 'aim'; ai.t = 0; hud(); } }
    else if (ai.stage === 'aim') { const k = clamp(ai.t / 1.0, 0, 1), q = k * k * (3 - 2 * k); A.phi = ai.phi0 + ai.dphi * q; A.p = lerp(ai.p0, ai.res.p, q); if (k >= 1 && ai.t > 1.45) { A.phi = ai.res.phi; A.p = ai.res.p; aiRes = ai.res; ai = null; stroke = { t: 0 }; phase = 'stroke'; hud(); } } }
  // linie celowania (tylko dla gracza)
  let pk = null;
  if (phase === 'aim' && human() && (OPT.aid || OPT.cone) && !(drag && drag.type === 'ball')) { const cb = w.balls[0], key = [A.phi.toFixed(5), A.p | 0, A.a.toFixed(2), A.b.toFixed(2), A.ex, cb.x.toFixed(4), cb.y.toFixed(4), OPT.aid, OPT.cone, OPT.dyn].join(); if (key !== predKey && (predN++ & 1 || !pred)) { predKey = key; pred = predict(); } pk = pred; }
  S3.aim(G, OPT.aid ? pk : null, R, kind); if (window.Celownik) Celownik.draw(G, pk && OPT.cone ? pk.cone : null, OPT.cone | 0); S3.zone(G, w.T, handOn() && mode !== 'train' && phase === 'aim' ? (kind === 'snooker' ? 'D' : headK() ? 'head' : 'all') : null);
  pullNow = pull; S3.sync(G, w); S3.cue(G, w, showCue, A.phi, phase === 'aim' ? elev() : A.elev !== null ? A.elev : .05, A.a, A.b, pull);
  menuCam(dt); camStep(dt); S3.render(G);
}
fit(); hud();
// stół widoczny w tle menu
{ kind = OPT.kind === 'snooker' ? 'snooker' : 'pool'; w = P.rack(P.makeWorld(kind), Math.random); st = Ru.start(kind); S3.table(G, w.T, OPT.cloth, OPT.style); S3.balls(G, w); sndSet(); hallSync(); phase = 'menu'; cam.off = 28; cam.elU = 24; A.phi = 0; }
requestAnimationFrame(frame);
document.addEventListener('gesturestart', e => e.preventDefault());
// wznowienie po odświeżeniu: nowa wersja strony oddaje stan od razu, zwykłe ponowne otwarcie proponuje przycisk w menu
{ const hot = window.claude && window.claude.hot, boot = d => { if (d && d.balls) resume(d); else if (store.get(SKEY)) $('mCont').classList.remove('hide'); };
  if (hot && hot.snapshot) hot.snapshot(() => (phase !== 'menu' && phase !== 'over' && saved) || {});
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {}); }
if (TEST) window.__g = { get duo() { return duo; }, get ser() { return tSer; }, get w() { return w; }, get st() { return st; }, get phase() { return phase; }, A, cam, G, OPT, newGame, shoot, turn, get ai() { return ai; }, set(o) { Object.assign(A, o); predKey = ''; }, get pred() { return pred; }, get drag() { return drag; }, cuePts, uklad, hallBuild, STY, hud, fit, speed(v) { SPEED = v; }, Bot, canPut, snapshot, resume, get mode() { return mode; }, get MK() { return MK; }, get kind() { return kind; }, applyDec, kExit, say, endShot };
})();
