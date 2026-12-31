// Przeciwnik komputerowy: wybiera uderzenie, sprawdzając kandydatów tym samym silnikiem fizyki, którym toczy się gra.
// Poziom trudności zmienia dokładność ręki (błąd kąta i siły) oraz to, ile wariantów komputer zdąży przeliczyć.
//
// Dwa planery:
//  - stary: Bot.plan(w, st, numerPoziomu, o) na zasadach uproszczonych (8 bil, snooker) działa dokładnie jak dotąd;
//  - zawodowy: Bot.plan z profilem albo na stanie zasad zawodowych / 9 i 10 bil (wtedy numer poziomu zamienia się na profil).
// ======================= API (nowe) =======================
// Bot.profile(skills) -> profil     skills 0–100: { pot, long, pos, safe, brk, kick, press, power, name } (brak pola = 50)
//    profil = { aim (błąd celowania, stopnie), aimLong (przyrost błędu na metr powyżej 0,6 m), pow (błąd siły, ułamek), tries (ile pełnych
//    symulacji), look (0–1: gra na pozycję), safe, safeBias (0–1: skłonność do odstawnych), brkPow, brkAim, kick (0–1: wyjścia przez bandę),
//    press (0–1: odporność na presję), giveUp (przy ilu potrzebnych snookerach poddaje frejma) }. Pola można nadpisywać ręcznie.
//    Błąd kąta przy uderzeniu = aim · (1 + aimLong · max(0, d − 0,6)) · (1 + presja · (1 − press) · 1,5), d = droga białej do bili [m];
//    na stole snookerowym dodatkowo · 0,65 (ta sama liczba umiejętności daje porównywalny poziom gry w obu grach). Presja mnoży też błąd siły.
// Bot.plan(w, st, profil | numer, o) -> generator; o = { hand, can(x, y), rnd, brk, pressure: 0–1, debug }
//    wynik: { place, phi, V, p, a, b, elev, kind, sims, expect } jak dotąd (expect >= 100 = planowane wbicie) oraz
//    target (numer bili), pocket (numer łuzy), prob (szacowana szansa powodzenia 0–1),
//    call: { ball, pocket } | null (8 i 10 bil), push: true (wypchnięcie), nominate (kolor w snookerze), free (wolna bila | null)
//    – pola call, push, nominate, free podaje się bez zmian do Rules.evaluate. kind: 'rozbicie' | 'wbicie' | 'odstawna' | 'ratunek' | 'wypchnięcie'.
// Bot.choose(w, st, profil | numer) -> opcja dla st.pending (zawsze jedna z pending.options) albo null, gdy nie ma decyzji
// Bot.resign(w, st, profil | numer) -> true, gdy grający powinien poddać frejma (tylko snooker na zasadach zawodowych)
// Bot.potsPro(w, st, x, y), Bot.potProb(w, wbicie, błądStopnie), Bot.chance(w, st, d => błąd, x, y) – geometria wbić i szansa wbicia
//    (celowanie w zmierzony środek okna łuzy; bile przy bandzie idą wzdłuż bandy; bila wisząca w łuzie).
// Jak liczy planer zawodowy: kandydaci na wbicie -> dla każdego warianty siły i rotacji (poprawka celowania krótką symulacją, pełna symulacja
//    krokiem 2 ms, ocena prawdziwymi zasadami) -> wartość = szansa wbicia × (punkty + pozycja na następną bilę) − koszt pudła; gdy to za mało,
//    odstawne, wyjścia przez bandę i wypchnięcie. Wybrane uderzenie jest na końcu sprawdzane krokiem gry i dwiema symulacjami z rozrzutem.
// Uproszczenia: komputer nie planuje kombinacji ani karamboli, nie rozbija celowo grup bil, patrzy jedno uderzenie naprzód.
(function (root) {
'use strict';
const node = typeof module !== 'undefined';
const P = node ? require('./physics.js') : root.Physics, Ru = node ? require('./rules.js') : root.Rules;
const DEG = Math.PI / 180;
const LEVELS = [
  { name: 'Początkujący', aim: 1.1, pow: 0.16, tries: 4, look: 0, safe: 0 },
  { name: 'Amator', aim: 0.5, pow: 0.11, tries: 8, look: 0, safe: 0 },
  { name: 'Zawodnik', aim: 0.2, pow: 0.07, tries: 14, look: 1, safe: 1 },
  { name: 'Mistrz', aim: 0.06, pow: 0.035, tries: 24, look: 1, safe: 1 }
];
const Vof = (w, p) => w.T.spec.vmax * Math.pow(p / 100, 1.5);
const gauss = rnd => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) / Math.SQRT1_2 / 1; };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// bile, w które wolno teraz trafić jako pierwsze
function legal(w, st) {
  const B = w.balls.filter(b => b.on && b.id !== 0);
  if (st.kind === 'snooker') return st.free ? B : st.on === 'red' ? B.filter(b => b.id >= 11) : st.on === 'colour' ? B.filter(b => b.id >= 2 && b.id <= 7) : B.filter(b => b.id === st.on);
  if (st.game === '9' || st.game === '10') { const low = B.reduce((m, b) => m === null || b.id < m ? b.id : m, null); return B.filter(b => b.id === low); }
  if (st.first) return B;
  const g = st.group[st.turn], G = id => id < 8 ? 'pełne' : 'połówki';
  if (!g) return B.filter(b => b.id !== 8);
  const mine = B.filter(b => b.id !== 8 && G(b.id) === g); return mine.length ? mine : B.filter(b => b.id === 8);
}
// czy korytarz o szerokości bili między dwoma punktami jest wolny
function clear(w, ax, ay, bx, by, skip, rad) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-12, r = rad || 2 * w.T.spec.R - 0.001;
  for (const b of w.balls) {
    if (!b.on || skip.includes(b.id)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / l2));
    if (Math.hypot(b.x - ax - dx * t, b.y - ay - dy * t) < r) return false;
  }
  return true;
}
// punkt celowania w łuzie: 2 cm za środkiem wlotu (między końcami band), na osi łuzy
const aimX = p => p.ax != null ? p.ax + p.ox * 0.02 : p.x, aimY = p => p.ax != null ? p.ay + p.oy * 0.02 : p.y;
// geometryczne wbicia: bila, łuza, punkt bili-ducha, kąt cięcia, łatwość 0..1
function pots(w, st, cx, cy) {
  const R = w.T.spec.R, out = [];
  for (const t of legal(w, st)) for (const p of w.T.pockets) {
    let dx = aimX(p) - t.x, dy = aimY(p) - t.y; const d2 = Math.hypot(dx, dy); dx /= d2; dy /= d2;
    const into = dx * p.ox + dy * p.oy; if (into < (p.type === 'side' ? 0.5 : 0.35)) continue; // za ostro względem wlotu łuzy
    const gx = t.x - dx * 2 * R, gy = t.y - dy * 2 * R; let ex = gx - cx, ey = gy - cy; const d1 = Math.hypot(ex, ey); if (d1 < 1e-4) continue; ex /= d1; ey /= d1;
    const cos = ex * dx + ey * dy; if (cos < 0.25) continue; // cięcie powyżej ok. 75°
    if (!clear(w, cx, cy, gx, gy, [0, t.id]) || !clear(w, t.x, t.y, aimX(p), aimY(p), [0, t.id])) continue;
    out.push({ t, p, gx, gy, dx, dy, d1, d2, cos, phi: Math.atan2(ey, ex), ease: cos * cos * into / (1 + 1.4 * d1 * d2 + 0.25 * (d1 + d2)) });
  }
  return out.sort((a, b) => b.ease - a.ease);
}
const ease = (w, st) => { const cb = w.balls[0]; if (!cb.on) return 0; const c = pots(w, st, cb.x, cb.y); return c.length ? c[0].ease : 0; };

// symulacja uderzenia na kopii stołu; generator oddaje sterowanie co kilkaset kroków, żeby nie blokować ekranu
function* simulate(w, s, untilHit) {
  const c = P.clone(w), cb = c.balls[0];
  if (s.place) { cb.x = s.place[0]; cb.y = s.place[1]; cb.z = c.T.spec.R; cb.on = true; cb.off = false; cb.pk = null; cb.sunk = false; cb.pot = -1; }
  P.strike(c, cb, s.phi, s.V, s.a || 0, s.b || 0, s.elev);
  let n = 0;
  while (c.t < 30) {
    if (!P.step(c)) break;
    if (untilHit && c.events.length > 1 && c.events.some(e => e.type === 'ball' || e.type === 'cushion')) break;
    if (++n % 250 === 0) yield;
  }
  return c;
}
// wynik symulacji oceniony prawdziwymi zasadami gry
function judge(c, st, lv) {
  const me = st.turn, s2 = JSON.parse(JSON.stringify(st)), msg = Ru.evaluate(c, s2, 0) || '';
  const r = { foul: /^Faul/.test(msg) || (s2.hand && !st.hand && s2.turn !== me), keep: s2.turn === me && !s2.over, over: s2.over, st: s2, score: 0 };
  if (s2.over) { const win = s2.over === 'Remis' ? null : +s2.over.slice(-1) - 1; r.score = win === me ? 1000 : win === null ? 0 : -1000; return r; }
  if (r.foul) r.score = -120 - (st.kind === 'snooker' ? 4 : 0);
  else if (r.keep) r.score = 100 + (st.kind === 'snooker' ? s2.score[me] - st.score[me] : 0) + (lv.look ? 40 * ease(c, s2) : 0);
  else r.score = lv.safe ? -45 * ease(c, s2) : 0;
  return r;
}
const elevFor = (w, x, y, phi, b) => P.minElev(w, { x, y }, phi, b || 0);

// Główny plan (stary). can(x, y) mówi, gdzie wolno położyć białą (gdy jest „z ręki”), brk = uderzenie otwierające.
function* plan0(w, st, level, o) {
  o = o || {}; const lv = LEVELS[level] || LEVELS[1], rnd = o.rnd || Math.random, R = w.T.spec.R, { L, W } = w.T.spec, cb = w.balls[0];
  const can = o.can || (() => true), hand = !!o.hand;
  let best = null, sims = 0;
  const consider = (s, r, kind) => { if (!best || r.score > best.r.score) best = { s, r, kind }; };
  const full = function* (s, kind) { const c = yield* simulate(w, s); sims++; const r = judge(c, st, lv); consider(s, r, kind); return r; };
  const shot = (pos, phi, p, a, b) => ({ place: hand ? [pos[0], pos[1]] : null, phi, V: Vof(w, p), p, a: a || 0, b: b || 0, elev: elevFor(w, pos[0], pos[1], phi, b) });

  // --- rozbicie ---
  if (o.brk) {
    if (st.kind === 'snooker') {
      const s = P.spots(w.T), reds = w.balls.filter(q => q.on && q.id >= 11), far = reds.reduce((a, q) => q.x > a.x || (q.x === a.x && q.y > a.y) ? q : a, reds[0]);
      const pos = [s.baulk, -s.D * 0.55]; let k = 0;
      for (const off of [1.0, 0.85, 1.15, 0.7]) for (const p of [46, 52]) {
        const ty = far.y + 2 * R * off * 0.9, phi = Math.atan2(ty - pos[1], far.x - pos[0]), sh = shot(pos, phi, p, 0.18, 0); sh.place = pos;
        const c = yield* simulate(w, sh); sims++; const r = judge(c, st, lv); r.score += r.foul ? 0 : -c.balls[0].x * 30; consider(sh, r, 'rozbicie'); if (++k >= lv.tries) break;
      }
    } else {
      const apex = w.balls.find(q => q.id === 1) || legal(w, st)[0], pos = [-L / 4, (rnd() - 0.5) * 0.2];
      const sh = shot(pos, Math.atan2(apex.y - pos[1], apex.x - pos[0]), 88 + 10 * rnd(), 0, 0.12); sh.place = pos;
      best = { s: sh, r: { score: 0 }, kind: 'rozbicie' };
    }
  }
  // --- wbicia ---
  if (!best) {
    // biała z ręki: najpierw próbujemy stanąć na linii najłatwiejszych wbić
    let spots = [[cb.x, cb.y]];
    if (hand) {
      spots = []; const tmp = pots(w, st, 0, 0), seen = new Set();
      for (const t of legal(w, st)) for (const p of w.T.pockets) {
        let dx = aimX(p) - t.x, dy = aimY(p) - t.y; const d = Math.hypot(dx, dy); dx /= d; dy /= d;
        for (const back of [0.35, 0.55, 0.22, 0.8]) { const x = t.x - dx * (2 * R + back), y = t.y - dy * (2 * R + back), key = (x * 40 | 0) + ':' + (y * 40 | 0); if (!seen.has(key) && can(x, y) && P.free(w, x, y, 0)) { seen.add(key); spots.push([x, y]); } }
      }
      if (st.kind === 'snooker' || spots.length < 3) { const s = P.spots(w.T); for (let i = 0; i < 40; i++) { const x = st.kind === 'snooker' ? s.baulk - rnd() * s.D : (rnd() - 0.5) * (L - 6 * R), y = (rnd() - 0.5) * (st.kind === 'snooker' ? 2 * s.D : W - 6 * R); if (can(x, y) && P.free(w, x, y, 0)) spots.push([x, y]); } }
      void tmp;
    }
    let cands = [];
    for (const pos of spots) for (const c of pots(w, st, pos[0], pos[1]).slice(0, 4)) cands.push({ pos, c });
    cands.sort((a, b) => b.c.ease - a.c.ease); cands = cands.slice(0, hand ? 10 : 8);
    for (const { pos, c } of cands) {
      if (sims >= lv.tries) break;
      // siła: tyle, żeby bila pewnie doszła do łuzy; im większe cięcie i dalej, tym mocniej
      const base = Math.min(78, 22 + 15 * (c.d1 + c.d2) / (st.kind === 'snooker' ? 1.3 : 1) + 22 * (1 - c.cos));
      let done = false;
      for (const p of [base, Math.min(90, base + 14), Math.max(16, base - 9)]) {
        if (sims >= lv.tries || done) break;
        // korekta kąta na „rzut” bili: krótka symulacja do zderzenia i poprawka celowania
        let phi = c.phi, okHit = true;
        for (let it = 0; it < 3; it++) {
          const cs = yield* simulate(w, shot(pos, phi, p), true), e = cs.events.find(q => q.type === 'ball');
          if (!e || (e.a !== c.t.id && e.b !== c.t.id) || (e.a !== 0 && e.b !== 0)) { okHit = false; break; }
          const v = e.a === c.t.id ? e.va : e.vb, err = wrap(Math.atan2(c.dy, c.dx) - Math.atan2(v[1], v[0]));
          if (Math.abs(err) < 0.0012) break;
          phi += Math.max(-0.05, Math.min(0.05, err / (1 - c.d1 / (2 * R * Math.max(0.3, c.cos)))));
        }
        if (!okHit) break;
        const r = yield* full(shot(pos, phi, p), 'wbicie');
        if (r.keep || r.over) { done = true; if (!lv.look || r.score > 125) break; }
      }
      if (best && best.r.score >= (lv.look ? 128 : 100)) break;
    }
  }
  // --- odstawna albo wyjście z trudnej pozycji ---
  if (!best || best.r.score < 100) {
    const pos = hand ? (best && best.s.place) || (function () { for (let i = 0; i < 200; i++) { const x = (rnd() - 0.5) * (L - 6 * R), y = (rnd() - 0.5) * (W - 6 * R); if (can(x, y) && P.free(w, x, y, 0)) return [x, y]; } return [cb.x, cb.y]; })() : [cb.x, cb.y];
    const tg = legal(w, st).slice().sort((a, b) => Math.hypot(a.x - pos[0], a.y - pos[1]) - Math.hypot(b.x - pos[0], b.y - pos[1]));
    let k = 0; const lim = Math.max(4, lv.tries >> 1);
    for (const t of tg) {
      if (k >= lim) break; if (!clear(w, pos[0], pos[1], t.x, t.y, [0, t.id])) continue;
      const d = Math.hypot(t.x - pos[0], t.y - pos[1]), phi0 = Math.atan2(t.y - pos[1], t.x - pos[0]);
      for (const [thin, p] of [[0.55, 30 + 12 * d], [-0.55, 30 + 12 * d], [0, 26 + 12 * d]]) {
        if (k++ >= lim) break; const r = yield* full(shot(pos, phi0 + Math.asin(Math.min(0.95, 2 * R * thin / d)), Math.min(70, p)), 'odstawna');
        if (!r.foul && !lv.safe) break;
      }
    }
    // nic nie widać: szukamy kierunku (także przez bandę), który trafia w dozwoloną bilę
    if (!best || best.r.foul) for (let i = 0; i < 36 && (!best || best.r.foul); i++) yield* full(shot(pos, i * 10 * DEG + rnd() * 0.1, 42), 'ratunek');
  }
  // ręka: błąd kąta i siły zależny od poziomu
  const s = best.s, out = Object.assign({}, s, { kind: best.kind, sims, expect: best.r.score });
  out.phi = s.phi + gauss(rnd) * lv.aim * DEG * (best.kind === 'rozbicie' ? 0.4 : 1);
  out.p = Math.max(5, Math.min(100, s.p * (1 + gauss(rnd) * lv.pow))); out.V = Vof(w, out.p);
  return out;
}

// ================= planer zawodowy =================
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HS = 0.001, SNK = 0.65, HP = 0.002;   // krok symulacji przy planowaniu (gra liczy krokiem P.H; wybrane uderzenie jest na końcu sprawdzane dokładnie)
// umiejętności 0–100 -> parametry ręki i głowy
function profile(sk) {
  sk = sk || {}; const s = k => clamp((sk[k] == null ? 50 : +sk[k]) / 100, 0, 1);
  return { name: sk.name || 'Zawodnik',
    aim: 0.81 * Math.exp(-3.04 * s('pot')), aimLong: 0.12 + 0.9 * (1 - s('long')), pow: 0.015 + 0.17 * Math.pow(1 - s('power'), 1.3),
    tries: Math.round(6 + 22 * s('pos')), look: clamp((s('pos') - 0.15) / 0.75, 0, 1), safe: s('safe'), safeBias: Math.pow(s('safe'), 1.5),
    brkPow: 78 + 20 * s('brk'), brkAim: 1.3 - s('brk'), kick: s('kick'), press: s('press'), giveUp: 2 + Math.round(2 * s('safe')) };
}
const LV_SK = [{ pos: 5, safe: 0, kick: 10, brk: 30, press: 30, long: 20 }, { pos: 20, safe: 10, kick: 25, brk: 45, press: 45, long: 35 }, { pos: 60, safe: 60, kick: 55, brk: 70, press: 65, long: 60 }, { pos: 92, safe: 88, kick: 85, brk: 90, press: 90, long: 88 }];
function toProfile(level) {
  if (level && typeof level === 'object') return Object.assign(profile({}), level);
  const i = LEVELS[level] ? level : 1, p = profile(LV_SK[i]), l = LEVELS[i];
  return Object.assign(p, { name: l.name, aim: l.aim, pow: l.pow, tries: l.tries, look: l.look ? p.look : 0, safe: l.safe ? p.safe : 0, safeBias: l.safe ? p.safeBias : 0 });
}
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
// szerokość „okna” łuzy (m) w zależności od kąta dojścia bili; liczby z pomiaru silnika (testy/luzy.js, bila 2,5 m/s)
function mouth(T, p, into) {
  const psi = Math.acos(clamp(into, -1, 1)) / DEG, sn = T.kind === 'snooker';
  if (p.type === 'side') return sn ? 0.072 * Math.max(0, 1 - Math.pow(psi / 70, 1.9)) : 0.080 * Math.max(0, 1 - Math.pow(psi / 62, 2.2));
  return sn ? 0.064 * (1 - 0.5 * Math.min(1, Math.pow(psi / 35, 1.3))) : 0.064 * (1 - 0.27 * Math.pow(Math.min(psi, 50) / 45, 1.5));
}
// środek okna łuzy względem środka wlotu (m, w lewo od kierunku bili), psi = kąt kierunku bili od osi łuzy ze znakiem (rad)
function shift(T, p, psi) {
  const a = Math.abs(psi) / DEG, sg = psi > 0 ? -1 : 1;
  if (T.kind === 'snooker') return sg * (p.type === 'side' ? 0.010 * Math.min(1, a / 25) : 0.012 * Math.pow(Math.min(a, 46) / 35, 1.4));
  return p.type === 'side' ? 0 : sg * 0.008 * clamp((a - 35) / 8, 0, 1.2);
}
// wbicia jak w pots(), ale celowane w środek okna łuzy (ważne przy ostrych kątach wejścia)
function potsPro(w, st, cx, cy) {
  const T = w.T, R = T.spec.R, HL = T.spec.L / 2, HW = T.spec.W / 2, out = [];
  for (const t of legal(w, st)) for (const p of T.pockets) {
    const mx = p.ax != null ? p.ax : p.x, my = p.ay != null ? p.ay : p.y;
    let dx = mx - t.x, dy = my - t.y, d2 = Math.hypot(dx, dy); const hang = d2 < 0.075 || (dx * p.ox + dy * p.oy < 0.02 && d2 < 0.12);
    if (hang) { dx = p.x - t.x; dy = p.y - t.y; d2 = Math.hypot(dx, dy); }
    if (d2 < 1e-4) continue; dx /= d2; dy /= d2;
    let into = dx * p.ox + dy * p.oy; if (!hang && into < (p.type === 'side' ? 0.5 : 0.35)) continue;
    // bila przy samej bandzie idzie do narożnej łuzy wzdłuż bandy
    let rail = false;
    if (!hang && p.type !== 'side') {
      if (HW - Math.abs(t.y) < R + 0.006 && p.y * t.y > 0 && Math.abs(mx - t.x) > 0.06) { dx = mx > t.x ? 1 : -1; dy = 0; d2 = Math.abs(mx - t.x); rail = true; }
      else if (HL - Math.abs(t.x) < R + 0.006 && p.x * t.x > 0 && Math.abs(my - t.y) > 0.06) { dx = 0; dy = my > t.y ? 1 : -1; d2 = Math.abs(my - t.y); rail = true; }
      if (rail) into = dx * p.ox + dy * p.oy;
    }
    const c = hang || rail ? 0 : shift(T, p, Math.atan2(p.ox * dy - p.oy * dx, into));
    if (c) { const ax = mx - dy * c, ay = my + dx * c; dx = ax - t.x; dy = ay - t.y; d2 = Math.hypot(dx, dy); dx /= d2; dy /= d2; into = dx * p.ox + dy * p.oy; }
    const gx = t.x - dx * 2 * R, gy = t.y - dy * 2 * R; let ex = gx - cx, ey = gy - cy; const d1 = Math.hypot(ex, ey); if (d1 < 1e-4) continue; ex /= d1; ey /= d1;
    const cos = ex * dx + ey * dy; if (cos < 0.25) continue;
    if (!hang && (Math.abs(gx) > HL - R + 0.003 || Math.abs(gy) > HW - R + 0.003)) continue;   // biała nie zmieści się między bilą a bandą
    if (!clear(w, cx, cy, gx, gy, [0, t.id]) || (!hang && !clear(w, t.x, t.y, t.x + dx * d2, t.y + dy * d2, [0, t.id]))) continue;
    out.push({ t, p, gx, gy, dx, dy, d1, d2, cos, into, hang, phi: Math.atan2(ey, ex), ease: cos * cos * Math.max(into, 0.5) / (1 + 1.4 * d1 * d2 + 0.25 * (d1 + d2)) });
  }
  return out.sort((a, b) => b.ease - a.ease);
}
// szansa wbicia przy błędzie celowania sig (stopnie): dopuszczalny błąd kierunku białej wynika z okna łuzy, cięcia i obu odległości
function potProb(w, c, sig) {
  const R = w.T.spec.R, win = c.hang ? 0.09 : mouth(w.T, c.p, c.dx * c.p.ox + c.dy * c.p.oy); if (win <= 0) return 0;
  return erf(Math.atan(win / 2 / c.d2) * 2 * R * Math.max(0.05, c.cos) / Math.max(c.d1, 0.02) / (sig * DEG * Math.SQRT2));
}
// błąd celowania w stopniach; na stole snookerowym ta sama umiejętność oznacza pewniejszą rękę (SNK), inaczej łuzy snookerowe nie dałyby grać
const sigma = (lv, pm, snk) => d => lv.aim * (snk ? SNK : 1) * (1 + lv.aimLong * Math.max(0, d - 0.6)) * (pm || 1);
// najlepsza szansa wbicia dla gracza, który w stanie st podchodzi do stołu (p – najlepsza, p2 – druga)
function chance(w, st, sig, x, y) {
  const cb = w.balls[0]; if (x == null) { if (!cb.on) return { p: 0, p2: 0 }; x = cb.x; y = cb.y; }
  let p = 0, p2 = 0; const col = st.kind === 'snooker' && st.on === 'colour';
  for (const c of potsPro(w, st, x, y).slice(0, 8)) { let q = potProb(w, c, sig(c.d1)); if (col) q *= 0.75 + 0.25 * c.t.id / 7; if (q > p) { p2 = p; p = q; } else if (q > p2) p2 = q; }
  return { p, p2 };
}
// czy z (x, y) da się trafić bilę t wprost (choćby cienko)
function sees(w, x, y, t) {
  const R = w.T.spec.R, d = Math.hypot(t.x - x, t.y - y); if (d < 2 * R + 1e-4) return true; const ux = (t.x - x) / d, uy = (t.y - y) / d;
  for (const k of [0, 0.8, -0.8, 1.6, -1.6]) { const off = k * R, back = Math.sqrt(4 * R * R - off * off); if (clear(w, x, y, t.x - ux * back - uy * off, t.y - uy * back + ux * off, [0, t.id])) return true; }
  return false;
}
const seesAny = (w, st) => { const cb = w.balls[0]; return !cb.on || legal(w, st).some(t => sees(w, cb.x, cb.y, t)); };
function* simulate2(w, s, h, stop) {
  const c = P.clone(w), cb = c.balls[0];
  if (s.place) { cb.x = s.place[0]; cb.y = s.place[1]; cb.z = c.T.spec.R; cb.on = true; cb.off = false; cb.pk = null; cb.sunk = false; cb.pot = -1; }
  P.strike(c, cb, s.phi, s.V, s.a || 0, s.b || 0, s.elev);
  let n = 0, k = 1, hit = false; const pk = stop ? null : c.T.pockets; c.nearHole = 9;
  while (c.t < 30) {
    if (!P.step(c, h)) break;
    // jak blisko krawędzi otworu łuzy przeszła biała po trafieniu bili (do oceny ryzyka, że wpadnie)
    if (pk && cb.on) { if (!hit) { for (; k < c.events.length; k++) if (c.events[k].type === 'ball') { hit = true; break; } } else for (const q of pk) { const d = Math.hypot(cb.x - q.x, cb.y - q.y) - q.r; if (d < c.nearHole) c.nearHole = d; } }
    if (stop) { for (; k < c.events.length; k++) { const e = c.events[k]; if (e.type === 'ball' || (stop !== 'ball' && e.type === 'cushion' && !(stop.near && Math.hypot(e.x - stop.near[0], e.y - stop.near[1]) < stop.rad))) return c; } if (c.t > 5) break; }
    if (++n % 200 === 0) yield;
  }
  return c;
}
const FIX = () => 0.3;
function judge2(c, st, opt) {
  const s2 = JSON.parse(JSON.stringify(st)); Ru.evaluate(c, s2, 0, Object.assign({ rnd: FIX }, opt)); const l = s2.last || {};
  return { st: s2, foul: !!l.foul, keep: !!l.kept, over: s2.over, winner: s2.winner == null ? null : s2.winner, pts: l.points || 0, pen: l.penalty || 0, pend: s2.pending ? s2.pending.type : null };
}
const squirtOf = (w, a, b) => { const sp = w.T.spec, kt = sp.R / (sp.R + (sp.tipR || 0)), x = a * kt, y = (b || 0) * kt, c = Math.sqrt(Math.max(0, 1 - x * x - y * y)); return Math.atan(2.5 * x * c / (31 + 2.5 * (1 - x * x))); };
const dSpots = T => { const s = P.spots(T), out = []; for (const [i, j] of [[0, .55], [0, -.55], [.3, 0], [.5, .4], [.5, -.4], [.05, .2], [.05, -.2], [.8, 0], [.3, .75], [.3, -.75]]) out.push([s.baulk - i * s.D, j * s.D]); return out; };

function* planPro(w, st, lv, o) {
  const rnd = o.rnd || Math.random, T = w.T, sp = T.spec, R = sp.R, L = sp.L, W = sp.W, cb = w.balls[0], me = st.turn;
  const snk = st.kind === 'snooker', rot = st.game === '9' || st.game === '10', can = o.can || ((x, y) => Ru.canPlace(w, st, x, y)), hand = !!o.hand;
  const pm = 1 + clamp(+o.pressure || 0, 0, 1) * (1 - lv.press) * 1.5, sig = sigma(lv, pm, snk), sigOpp = sigma(Object.assign({}, lv, { aim: Math.max(0.05, lv.aim) }), 1, snk);
  const maxS = Math.max(3, lv.tries | 0), maxShort = 8 * maxS + 60, list = []; let sims = 0, shorts = 0;
  const mk = (pos, phi, p, a, b) => ({ place: hand ? [pos[0], pos[1]] : null, phi, V: Vof(w, p), p, a: a || 0, b: b || 0, elev: elevFor(w, pos[0], pos[1], phi, b) });
  const run = function* (s, stop) { const c = yield* simulate2(w, s, stop ? HS : HP, stop); if (stop) shorts++; else sims++; return c; };
  const need = snk && st.pro ? Ru.snookersNeeded(w, st, me) : 0, onThird = !snk && st.pro && rot && st.fouls && st.fouls[me] >= 2;
  const missCost = 15 + 85 * lv.safeBias, foulU = onThird ? -1000 : snk ? -100 : -150;
  const oppVal = (c, s2) => { if (s2.hand) return snk ? 0.5 : 0.95; const v = chance(c, s2.pending && s2.pending.freeBall ? Object.assign({}, s2, { free: true }) : s2, sigOpp); return Math.min(1, v.p + 0.1 * v.p2); };
  // wartość pozycji: szansa następnego wbicia, uśredniona z okolicą (pozycja ma być pewna także przy drobnym błędzie siły)
  const X = L / 2 - R - 0.002, Y = W / 2 - R - 0.002;
  const myVal = (c, s2) => {
    const q = c.balls[0], v = chance(c, s2, sig), v0 = Math.min(1.1, v.p + 0.12 * v.p2); if (!q.on || lv.look < 0.3) return v0;
    const rho = 0.025 + 2 * lv.pow * Math.min(2, c.t * 0.35);   // im dłużej biała jechała, tym większy rozrzut miejsca zatrzymania
    let sum = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = clamp(q.x + i * rho, -X, X), y = clamp(q.y + j * rho, -Y, Y); if (P.free(c, x, y, 0)) { const u = chance(c, s2, sig, x, y); sum += Math.min(1.1, u.p + 0.12 * u.p2); } }
    return 0.5 * v0 + 0.125 * sum;
  };
  const util = (c, r) => {
    if (r.over) return r.winner === me ? 1000 : r.winner === null ? 0 : -1000;
    if (r.foul) return snk ? -60 - 6 * (r.pen || 4) - 50 * oppVal(c, r.st) : foulU;
    if (r.keep) {
      r.v = myVal(c, r.st);
      // biała, która po wbiciu potrąca jeszcze inną bilę, staje w miejscu trudnym do przewidzenia
      if (lv.look > 0.3) { let hits = 0; for (const e of c.events) if (e.type === 'ball' && (e.a === 0 || e.b === 0)) hits++; if (hits > 1) r.v *= 0.3; }
      return 100 + (snk ? r.pts : 0) + 60 * lv.look * r.v;
    }
    r.hid = !seesAny(c, r.st);
    return -60 * lv.safe * oppVal(c, r.st) + (r.hid ? (need ? 150 : rot ? 60 : 30) * Math.max(lv.safe, 0.2) : 0) - (r.pend === 'wrongBall10' ? 10 : 0) - 40 * (1 - lv.safe);
  };
  const rate = (c, opt) => { const r = judge2(c, st, opt); r.u = util(c, r); return r; };
  // wbicie, które wyszło w symulacji odstawnej, jest przypadkiem: liczymy je tylko w małej części
  const soft = r => (r.keep || (r.over && r.winner === me)) ? 0.25 * Math.min(r.u, 160) - 0.75 * missCost * 0.5 : r.u;
  const isOn = id => !snk || (st.on === 'red' ? id >= 11 : st.on === 'colour' ? id < 11 : id === st.on);
  const optFor = (id, pocket) => { const q = {}; if (snk) { if (st.on === 'colour') q.nominate = id; if (st.free) q.free = isOn(id) ? null : id; } else if (st.pro && (st.game === '8' || st.game === '10')) q.call = pocket == null ? null : { ball: id, pocket }; return q; };
  const isBreak = !!(o.brk || (st.pro && st.first));

  // --- rozbicie ---
  if (isBreak) {
    if (snk) {
      const s = P.spots(T), reds = w.balls.filter(q => q.on && q.id >= 11), far = reds.reduce((a, q) => q.x > a.x || (q.x === a.x && q.y > a.y) ? q : a, reds[0]), pos = [s.baulk, -s.D * 0.55]; let k = 0;
      for (const off of [1.0, 0.85, 1.15, 0.7]) for (const p of [46, 52]) {
        if (k++ >= Math.min(8, maxS)) break; const sh = mk(pos, Math.atan2(far.y + 2 * R * off * 0.9 - pos[1], far.x - pos[0]), p, 0.18, 0); sh.place = pos;
        const c = yield* run(sh), r = rate(c, {}); list.push({ s: sh, r, kind: 'rozbicie', opt: {}, prob: 1, d: 0, ev: r.u + (r.foul ? 0 : -c.balls[0].x * 30) });
      }
    } else {
      const B = w.balls.filter(b => b.on && b.id), apex = rot ? legal(w, st)[0] : B.reduce((a, b) => b.x < a.x ? b : a, B[0]), hs = -L / 4 - 0.02;
      const box = st.rules && st.rules.breakBox ? (st.rules.breakBoxHalf || 0.2286) - 0.005 : W / 2 - 3 * R, side = st.game === '9' ? box : Math.min(box, 0.12 + 0.2 * rnd());
      const ys = [side, -side, side * 0.5, -side * 0.5, 0], n = clamp(1 + Math.round(3 * (1.3 - lv.brkAim)), 1, Math.min(4, maxS)), k0 = Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) {
        let pos = [hs, ys[(i + k0) % ys.length]]; if (!can(pos[0], pos[1]) || !P.free(w, pos[0], pos[1], 0)) pos = [hs, 0]; if (!P.free(w, pos[0], pos[1], 0)) pos = [cb.x, cb.y];
        const sh = mk(pos, Math.atan2(apex.y - pos[1], apex.x - pos[0]), clamp(lv.brkPow - 4 * i, 60, 100), 0, 0.1); sh.place = pos;
        const c = yield* run(sh), r = rate(c, {}), q = c.balls[0];
        list.push({ s: sh, r, kind: 'rozbicie', opt: {}, prob: 1, d: 0, ev: r.u + (q.on ? 12 * (1 - Math.min(1, Math.hypot(q.x, q.y) / 0.8)) : 0) });
      }
    }
  } else {
    // --- wbicia ---
    let spots = [[cb.x, cb.y]];
    if (hand) {
      spots = []; const seen = new Set(), add = (x, y) => { const key = (x * 40 | 0) + ':' + (y * 40 | 0); if (!seen.has(key) && can(x, y) && P.free(w, x, y, 0)) { seen.add(key); spots.push([x, y]); } };
      const lg = legal(w, st), wide = lg.length <= 4;
      for (const t of lg) for (const p of T.pockets) {
        let dx = aimX(p) - t.x, dy = aimY(p) - t.y; const d = Math.hypot(dx, dy); dx /= d; dy /= d;
        for (const back of wide ? [0.35, 0.55, 0.22, 0.14, 0.8] : [0.35, 0.55, 0.22]) for (const ang of wide ? [0, 0.3, -0.3, 0.55, -0.55, 0.85, -0.85] : [0, 0.3, -0.3]) { const cs = Math.cos(ang), sn = Math.sin(ang); add(t.x - (dx * cs - dy * sn) * (2 * R + back), t.y - (dy * cs + dx * sn) * (2 * R + back)); }
      }
      if (snk) for (const q of dSpots(T)) add(q[0], q[1]);
      if (spots.length < 3) for (let i = 0; i < 40; i++) { const s = P.spots(T); add(snk ? s.baulk - rnd() * s.D : (rnd() - 0.5) * (L - 6 * R), (rnd() - 0.5) * (snk ? 2 * s.D : W - 6 * R)); }
      if (!spots.length) spots = [[cb.x, cb.y]];
    }
    let cands = [];
    for (const pos of spots) for (const c of potsPro(w, st, pos[0], pos[1]).slice(0, 6)) { const P0 = potProb(w, c, sig(c.d1)); if (P0 > 0.02) cands.push({ pos, c, P0, key: c.t.id + ':' + T.pockets.indexOf(c.p), w: P0 * (snk && st.on === 'colour' ? 0.8 + 0.2 * c.t.id / 7 : 1) }); }
    cands.sort((a, b) => b.w - a.w);
    { const seen = new Set(); cands = cands.filter(q => { const k = hand ? q.key + ':' + Math.round(Math.atan2(q.pos[1] - q.c.t.y, q.pos[0] - q.c.t.x) * 3) : q.key; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, hand ? 5 : lv.look > 0.5 ? 3 : 2); }
    // jedno wbicie w danym wariancie siły i rotacji: poprawka celowania na „rzut”, pełna symulacja, ocena
    const tryPot = function* (cand, p, a, b) {
      const pos = cand.pos, c = cand.c, near = { near: [c.t.x, c.t.y], rad: 2.6 * R }; let phi = c.phi - squirtOf(w, a, b) + (cand.corr || 0), ok = true;
      for (let it = 0; it < 4 && shorts < maxShort; it++) {
        const cs = yield* run(mk(pos, phi, p, a, b), near), e = cs.events.find(q => q.type === 'ball' || (q.type === 'cushion' && Math.hypot(q.x - c.t.x, q.y - c.t.y) >= near.rad));
        if (!e || e.type !== 'ball' || (e.a !== c.t.id && e.b !== c.t.id) || (e.a !== 0 && e.b !== 0)) { ok = false; break; }
        const v = e.a === c.t.id ? e.va : e.vb, err = wrap(Math.atan2(c.dy, c.dx) - Math.atan2(v[1], v[0]));
        if (Math.abs(err) < 0.0009) break;
        const dphi = clamp(err / (1 - c.d1 / (2 * R * Math.max(0.3, c.cos))), -0.05, 0.05); phi += dphi;
        if (Math.abs(err) < 0.004 && it > 0) break;   // mała poprawka liniowa nie wymaga kolejnego pomiaru
      }
      if (!ok) return null;
      cand.corr = phi - (c.phi - squirtOf(w, a, b));
      const s = mk(pos, phi, p, a, b), pocket = T.pockets.indexOf(c.p), opt = optFor(c.t.id, pocket), cw = yield* run(s), r = rate(cw, opt), good = r.keep || (!!r.over && r.winner === me);
      // wygrana „przy okazji” (bila rozstrzygająca wpadła, choć nie była celem) to traf z symulacji, nie plan
      if (r.over && r.winner === me && !snk && c.t.id !== (st.game === '9' ? 9 : st.game === '10' ? 10 : 8)) r.u = 100 + 60 * lv.look * 0.3;
      const prob = good ? cand.P0 * (1 - 0.3 * Math.pow(Math.max(0, p - 55) / 45, 2)) * (1 - 0.25 * Math.abs(a)) : 0;
      if (good && !r.over && lv.look > 0.6 && !cand.zones) cand.zones = zones(cw, r.st);
      const ps = good && !r.over && cw.balls[0].on ? 0.5 * lv.look * clamp((0.03 - cw.nearHole) / 0.03, 0, 1) : 0;   // biała otarła się o łuzę
      const rec = { s, r, kind: 'wbicie', cand, opt, prob, ps, d: c.d1, t: c.t.id, pocket, ev: good ? prob * (r.u - ps * (r.u - foulU)) - (1 - prob) * missCost : Math.min(r.u, 0) - 300 };
      if (good && cand.zones && cw.balls[0].on) rec.g = (r.v || 0) + 0.3 * nearZone(cw.balls[0], cand.zones);
      list.push(rec); return rec;
    };
    // strefy dobrej pozycji na następne uderzenie (siatka punktów z szansą wbicia) i gładka ocena „jak blisko takiej strefy stanęła biała”
    const zones = (c, s2) => { const out = []; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 6; j++) { const x = -X + 2 * X * i / 12, y = -Y + 2 * Y * j / 6; if (!P.free(c, x, y, 0)) continue; const u = chance(c, s2, sig, x, y).p; if (u > 0.5) out.push([x, y, u]); } return out; };
    const nearZone = (q, z) => { let m = 0; for (const g of z) { const v = g[2] * Math.exp(-((g[0] - q.x) * (g[0] - q.x) + (g[1] - q.y) * (g[1] - q.y)) / 0.05); if (v > m) m = v; } return m; };
    const GRID = [[0, 0], [-12, 0], [0, -0.5], [14, 0.42], [16, 0], [-9, 0.35], [16, -0.5], [32, -0.55], [-18, -0.25], [32, 0], [8, -0.7], [32, 0.45], [8, 0.25], [-9, -0.3]];
    let left = maxS;
    for (let ci = 0; ci < cands.length && left > 0; ci++) {
      const cand = cands[ci], c = cand.c, base = Math.min(78, 22 + 15 * (c.d1 + c.d2) / (snk ? 1.3 : 1) + 22 * (1 - c.cos));
      const quota = lv.look < 0.2 ? Math.min(3, left) : Math.max(2, Math.min(left, Math.round(maxS * (ci === 0 ? 0.55 : 0.3)))), s0 = sims; let top = null;
      const one = function* (dp, b, a) { const rec = yield* tryPot(cand, clamp(base + dp, 14, 96), a || 0, b); if (rec && rec.prob > 0 && (!top || rec.ev > top.ev)) top = rec; return rec; };
      if (lv.look < 0.2) { for (const dp of [0, 14, -9]) { if (sims - s0 >= quota) break; const rec = yield* one(dp, 0); if (rec && rec.prob > 0) break; } }
      else {
        for (const g of GRID) { if (sims - s0 >= quota - (lv.look > 0.6 ? Math.round(quota * 0.45) : 0) || (top && top.r.v >= 0.9 && sims - s0 >= 3)) break; yield* one(g[0], g[1]); if (!top && sims - s0 >= 6) break; }
        if (top && lv.look > 0.6) {
          // dojście do pozycji małymi krokami siły i rotacji od najlepiej rokującego wariantu
          let cur = list.reduce((m, q) => q.cand === cand && q.g != null && (!m || q.g > m.g) ? q : m, null), fails = 0, mi = 0;
          const MOVES = [[6, 0, 0], [-6, 0, 0], [0, 0.16, 0], [0, -0.16, 0], [0, 0, 0.3], [0, 0, -0.3], [13, 0, 0], [-12, 0, 0]];
          while (cur && fails < MOVES.length && sims - s0 < quota && top.r.v < 0.9) {
            const m = MOVES[mi++ % MOVES.length], rec = yield* one(cur.s.p - base + m[0], clamp(cur.s.b + m[1], -0.75, 0.75), clamp(cur.s.a + m[2], -0.6, 0.6));
            if (rec && rec.g != null && rec.g > cur.g + 0.01) { cur = rec; fails = 0; } else fails++;
          }
        }
      }
      left -= sims - s0;
      if (top && top.prob >= 0.9 && top.r.v >= 0.85) break;
    }
    let best = list.reduce((a, q) => !a || q.ev > a.ev ? q : a, null);
    // --- odstawne ---
    if (!best || best.ev < 45 + 30 * lv.safeBias) {
      const lim = clamp(Math.round(maxS * 0.6), 4, 16), s0 = sims, posList = hand ? (snk ? dSpots(T).filter(q => can(q[0], q[1]) && P.free(w, q[0], q[1], 0)).slice(0, 2) : [(best && best.s.place) || spots[0]]) : [[cb.x, cb.y]];
      const sopt = t => snk ? optFor(t.id, null) : st.pro && (st.game === '8' || st.game === '10') ? { call: null } : {};
      for (const pos of posList) {
        const tg = legal(w, st).filter(t => sees(w, pos[0], pos[1], t)).sort((a, b) => Math.hypot(a.x - pos[0], a.y - pos[1]) - Math.hypot(b.x - pos[0], b.y - pos[1])).slice(0, snk ? 3 : 2);
        const vars = snk ? [[0.88, 12], [-0.88, 12], [0.88, 0], [-0.88, 0], [0.6, 4], [-0.6, 4], [0.3, -6], [-0.3, -6], [0, -8]] : [[0.85, 0], [-0.85, 0], [0.5, 8], [-0.5, 8], [0.85, 16], [-0.85, 16], [0.15, -4], [-0.15, -4], [0.5, -8], [-0.5, -8], [0, 0]];
        for (const t of tg) for (const [thin, dp] of vars) {
          if (sims - s0 >= lim) break;
          const d = Math.hypot(t.x - pos[0], t.y - pos[1]), phi = Math.atan2(t.y - pos[1], t.x - pos[0]) + Math.asin(clamp(2 * R * thin / d, -0.95, 0.95));
          const s = mk(pos, phi, clamp((snk ? 32 : 26) + 11 * d + dp, 10, 80)), cw = yield* run(s), opt = sopt(t), r = rate(cw, opt);
          const pc = erf((1 - Math.abs(thin)) * 2 * R / (Math.max(d, 0.05) * sig(d) * DEG * Math.SQRT2)) * 0.5 + 0.5;
          list.push({ s, r, kind: 'odstawna', opt, prob: pc, d, t: t.id, ev: r.foul ? r.u : pc * soft(r) + (1 - pc) * foulU });
          if (!lv.safe && !r.foul) break;
        }
      }
      best = list.reduce((a, q) => !a || q.ev > a.ev ? q : a, null);
    }
    // --- nic nie widać albo każda odstawna to faul: wyjście przez bandę ---
    if (!best || best.r.foul) {
      const pos = hand ? spots[0] : [cb.x, cb.y], n = Math.round(24 + 48 * lv.kick), ids = legal(w, st).map(t => t.id), hit = [], len = [];
      for (let i = 0; i < n; i++) {
        const cs = yield* simulate2(w, mk(pos, 2 * Math.PI * i / n, 50), HP, 'ball'); shorts++;
        const e = cs.events.find(q => q.type === 'ball'), id = e ? (e.a === 0 ? e.b : e.b === 0 ? e.a : -1) : -1; hit.push(ids.includes(id) ? id : 0); len.push(cs.t);
      }
      const wins = []; let i0 = hit.indexOf(0); if (i0 < 0) i0 = 0;
      for (let k = 1; k <= n; k++) { const i = (i0 + k) % n; if (!hit[i]) continue; let j = k; while (j + 1 <= n && hit[(i0 + j + 1) % n] === hit[i]) j++; wins.push({ a: i0 + k, b: i0 + j, id: hit[i] }); k = j; }
      wins.sort((a, b) => (b.b - b.a) - (a.b - a.a)); let k = 0;
      for (const q of wins.slice(0, 3)) for (const p of [50, 62]) {
        if (k++ >= Math.max(2, Math.round(2 + 4 * lv.kick))) break;
        const mid = (q.a + q.b) / 2, half = (q.b - q.a + 1) * Math.PI / n, phi = 2 * Math.PI * mid / n, path = 1 + 1.4 * len[Math.round(mid) % n];
        const s = mk(pos, phi, p), opt = snk ? optFor(q.id, null) : st.pro && (st.game === '8' || st.game === '10') ? { call: null } : {}, cw = yield* run(s), r = rate(cw, opt);
        const ph = erf(half / (sig(path) * (1 + 1.5 * (1 - lv.kick)) * DEG * Math.SQRT2));
        list.push({ s, r, kind: 'ratunek', opt, prob: ph, d: path, t: q.id, kickK: 1 + 1.5 * (1 - lv.kick), ev: r.foul ? r.u - 50 : ph * soft(r) + (1 - ph) * foulU });
      }
      best = list.reduce((a, q) => !a || q.ev > a.ev ? q : a, null);
      for (let i = 0; i < 12 && (!best || best.r.foul); i++) { const s = mk(pos, rnd() * 2 * Math.PI, 44), cw = yield* run(s), r = rate(cw, {}); list.push({ s, r, kind: 'ratunek', opt: {}, prob: 0.5, d: 2, ev: r.u - 60 }); if (!r.foul) best = list[list.length - 1]; }
    }
    // --- wypchnięcie po rozbiciu: gdy nie ma dobrego wbicia ani odstawnej ---
    if (st.pro && rot && st.push && (!best || best.ev < -25)) {
      const pos = [cb.x, cb.y], n = clamp(Math.round(4 + 8 * lv.safe), 4, 12);
      for (let i = 0; i < n; i++) {
        const s = mk(pos, 2 * Math.PI * (i + rnd()) / n, 9 + 16 * rnd()), cw = yield* run(s), r = rate(cw, { push: true }); if (r.foul || r.over) continue;
        const v = chance(cw, r.st, sigOpp).p;
        list.push({ s, r, kind: 'wypchnięcie', opt: { push: true }, prob: 1, d: 0, ev: -12 - 70 * Math.abs(v - 0.35) - (seesAny(cw, r.st) ? 0 : 25) });
      }
    }
  }
  // --- wybór i dokładne sprawdzenie (krokiem gry) ---
  let pick = null;
  if (!list.length) { const t = legal(w, st)[0], s = mk([cb.x, cb.y], t ? Math.atan2(t.y - cb.y, t.x - cb.x) : rnd() * 6.28, 40); list.push({ s, r: { u: 0 }, kind: 'ratunek', opt: {}, prob: 0.5, d: 1, ev: 0 }); pick = list[0]; }
  for (let i = 0; i < 5 && !pick; i++) {
    list.sort((a, b) => b.ev - a.ev); const q = list[0]; if (q.kind === 'rozbicie' || q.ok || q.ev < -400) { pick = q; break; }
    const cw = yield* simulate2(w, q.s, P.H), r2 = rate(cw, q.opt), good = x => x.keep || (!!x.over && x.winner === me);
    if ((good(q.r) && !good(r2)) || (!q.r.foul && r2.foul)) { q.ev = Math.min(q.ev, r2.foul ? r2.u : 0) - 300; q.r = r2; continue; }
    q.ok = true;
    if (q.kind === 'wbicie' && good(r2)) { const ps2 = !r2.over && cw.balls[0].on ? 0.5 * lv.look * clamp((0.03 - cw.nearHole) / 0.03, 0, 1) : 0, ev2 = q.prob * (r2.u - ps2 * (r2.u - foulU)) - (1 - q.prob) * missCost; q.r = r2; if (ev2 < q.ev - 6) { q.ev = ev2; if (list.some(x => x !== q && x.ev > q.ev)) continue; } }
    else if (q.kind !== 'wbicie' && !r2.foul && r2.u < q.r.u - 8 && !good(q.r)) { q.ev -= (q.r.u - r2.u) * q.prob; q.r = r2; if (list.some(x => x !== q && x.ev > q.ev)) continue; }
    if (q.kind === 'wbicie' && lv.look > 0.4 && good(q.r)) {
      let risk = 0, drop = 0;
      for (const sg of [1, -1]) {
        const s2 = Object.assign({}, q.s, { phi: q.s.phi + sg * 0.6 * sig(q.d) * DEG, p: clamp(q.s.p * (1 + sg * 1.3 * lv.pow * pm), 5, 100), b: clamp(q.s.b + sg * 0.6 * lv.pow, -0.85, 0.85) }); s2.V = Vof(w, s2.p);
        const c2 = yield* simulate2(w, s2, HP), r3 = rate(c2, q.opt); sims++;
        if (r3.foul || (r3.over && r3.winner !== me)) risk += 0.5; else if (!good(r3)) risk += 0.1; else if (r3.v != null && q.r.v != null && r3.v < q.r.v) drop += (q.r.v - r3.v) / 3;
      }
      if (risk > 0 || drop > 0) { q.ev -= risk * (Math.min(q.r.u, 200) + 150) * 0.6 + q.prob * 60 * lv.look * drop; if (list.some(x => x !== q && x.ev > q.ev)) continue; }
    }
    pick = q;
  }
  if (!pick) { list.sort((a, b) => b.ev - a.ev); pick = list.find(q => q.ok) || list[0]; }
  // ręka: błąd kąta rośnie z odległością i presją, siła i wysokość uderzenia też się rozjeżdżają
  const s = pick.s, out = Object.assign({}, s, { kind: pick.kind, sims, expect: pick.r.u, prob: pick.prob, target: pick.t == null ? null : pick.t, pocket: pick.pocket == null ? null : pick.pocket }, pick.opt);
  out.phi = s.phi + gauss(rnd) * sig(pick.d || 0) * DEG * (pick.kind === 'rozbicie' ? lv.brkAim : pick.kickK || 1);
  out.p = clamp(s.p * (1 + gauss(rnd) * lv.pow * pm), 5, 100); out.V = Vof(w, out.p);
  out.b = clamp(s.b + gauss(rnd) * lv.pow * 0.5 * pm, -0.85, 0.85);
  if (o.debug) out.nominal = Object.assign({ d: pick.d, sig: sig(pick.d || 0) }, s);
  if (o.debug) out.list = list.map(q => ({ kind: q.kind, t: q.t, pocket: q.pocket, ev: q.ev, prob: q.prob, u: q.r.u, v: q.r.v, p: q.s.p, b: q.s.b, a: q.s.a, foul: q.r.foul, keep: q.r.keep, place: q.s.place }));
  return out;
}
function plan(w, st, level, o) {
  if (typeof level !== 'object' && !st.pro && st.game !== '9' && st.game !== '10') return plan0(w, st, level, o);
  return planPro(w, st, toProfile(level), o || {});
}
// decyzja, gdy przepisy dają wybór (st.pending)
function choose(w, st, level, o) {
  const p = st.pending; if (!p) return null; const lv = toProfile(level), snk = st.kind === 'snooker', sig = sigma(lv, 1, snk), has = x => p.options.indexOf(x) >= 0;
  const val = (turn, extra) => { const s2 = Object.assign({}, st, { turn, pending: null }, extra); if (snk && st.hand) return Math.max.apply(null, dSpots(w.T).map(q => chance(w, s2, sig, q[0], q[1]).p)); return chance(w, s2, sig).p; };
  if (p.type === 'afterPush' || p.type === 'illegalBreak') return val(p.who) >= 0.5 ? 'accept' : 'pass';
  if (p.type === 'wrongBall10') return val(p.who) >= 0.45 ? 'take' : 'pass';
  if (p.type === 'eightOnBreak') return 'spot';
  if (p.type === 'breakFoul8') return has('accept') && val(p.who) >= 0.85 ? 'accept' : 'hand';
  if (p.type === 'illegalBreak8') return val(p.who) >= 0.6 ? 'accept' : 'rerack';
  if (p.type === 'afterFoul') {
    const mine = val(p.who, { free: !!p.freeBall });
    if (mine >= (p.freeBall ? 0.3 : 0.55)) return 'play';
    if (has('replace')) return 'replace';
    return val(p.by, { free: false }) < 0.15 && mine < 0.2 && lv.safe > 0.5 ? 'playAgain' : 'play';
  }
  if (p.type === 'respotBlack') return 'second';
  return p.options[0];
}
// poddanie frejma: gdy potrzeba więcej snookerów, niż gracz o takim profilu próbuje jeszcze wywalczyć
function resign(w, st, level) {
  if (st.kind !== 'snooker' || !st.pro || st.over || st.pending) return false;
  const lv = toProfile(level), need = Ru.snookersNeeded(w, st, st.turn); if (!need) return false;
  const balls = w.balls.filter(b => b.on && b.id).length;
  return need >= (lv.giveUp || 3) || (balls <= 2 && need >= 1) || (balls <= 4 && need >= 2);
}
// uruchomienie generatora do końca (testy) albo kawałkami po kilka milisekund (gra)
function run(gen) { let r = gen.next(); while (!r.done) r = gen.next(); return r.value; }
function slice(gen, ms) { const t0 = Date.now(); let r = gen.next(); while (!r.done && Date.now() - t0 < ms) r = gen.next(); return r.done ? r.value : null; }

const api = { LEVELS, plan, run, slice, legal, pots, clear, Vof, profile, toProfile, choose, resign, potsPro, potProb, chance };
if (node) module.exports = api; else root.Bot = api;
})(this);
