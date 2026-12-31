/* ArenA — dźwięk.
   Dźwięki są syntezowane (bez plików) na podstawie pomiaru widma prawdziwych uderzeń
   z transmisji meczów zawodowych (bilard: finał MŚ 2024, snooker: frejm z brejkiem stupunktowym):
   - zderzenie bil to bardzo krótki stuk (zanika w ok. 5 ms) z energią w paśmie 1,5–3,1 kHz (bilard)
     i 2,5–3,5 kHz (snooker); nie ma w nim żadnego ciągłego tonu,
   - wpadnięcie do łuzy to niski stuk 0,3–0,6 kHz trwający 50–100 ms.
   Kij, banda i tył łuzy są dobrane z czasu kontaktu (skóra, guma, okładzina), bo w transmisji
   zagłusza je komentarz.
   API: Dzwiek.unlock() w geście użytkownika, Dzwiek.set({on, kind, room}), Dzwiek.play(typ, v, opcje).
   Typy: ball, cue, miscue, cushion, wall (tył łuzy), drop (bila w łuzie), bed, off. */
(function (root) {
'use strict';
const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
function rnd(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2147483648) - 1; }

// tłumiona sinusoida: o – bufor, t0 – początek [s], f – częstotliwość, tau – stała zaniku [s]
function ds(o, sr, t0, f, tau, amp, att, ph) {
  att = att || .00012; ph = ph || 0; const i0 = Math.round(t0 * sr), n = Math.min(o.length - i0, Math.ceil((tau * 9 + att * 4) * sr)), w = TAU * f / sr;
  for (let i = 0; i < n; i++) { const t = i / sr; o[i0 + i] += amp * (1 - Math.exp(-t / att)) * Math.exp(-t / tau) * Math.sin(w * i + ph); }
}
function biq(type, f, Q, sr) {
  const w0 = TAU * Math.min(f, sr * .45) / sr, c = Math.cos(w0), al = Math.sin(w0) / (2 * Q), a0 = 1 + al; let b0, b1, b2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
  return [b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - al) / a0];
}
// szum przez filtr z obwiednią (krótki szmer albo dłuższy pomruk); am – opcjonalna modulacja [Hz]
function ns(o, sr, t0, type, f, Q, tau, amp, r, att, len, am) {
  att = att || .0002; const i0 = Math.round(t0 * sr), n = Math.min(o.length - i0, Math.ceil((len || tau * 8 + att * 4) * sr)), k = biq(type, f, Q, sr); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const nor = type === 'bp' ? Math.sqrt(Math.max(1, Q * sr / (f * 6))) : 1.6; // wyrównanie głośności wąskiego pasma
  for (let i = 0; i < n; i++) { const t = i / sr, x = r(), y = k[0] * x + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
    o[i0 + i] += amp * nor * y * (1 - Math.exp(-t / att)) * Math.exp(-t / tau) * (am ? .62 + .38 * Math.sin(TAU * am * t) : 1); }
}
const B = (sr, s) => new Float32Array(Math.ceil(s * sr));

// stuk dwóch bil (h: 0 – muśnięcie, 1 – bardzo mocno)
function click(o, sr, t0, h, kind, amp, r) {
  const P = kind === 'snooker'
    ? [[1320, .001, .6], [2550, .0007, .85], [2950, .0006, 1], [3400, .00046, .2 + .18 * h]]
    : [[1500, .001, .5], [1800, .00085, .85], [2640, .0007, .5 + .5 * h], [3100, .0005, .12 + .33 * h]];
  const k = .93 + .12 * h; // mocniejsze zderzenie = krótszy kontakt = odrobinę jaśniej
  for (const p of P) ds(o, sr, t0, p[0] * k, p[1], amp * p[2], .00009); // wspólna faza: składowe nie znoszą się na początku
  ns(o, sr, t0, 'bp', (kind === 'snooker' ? 2650 : 2300) * k, .9, .0007, amp * (.25 + .25 * h), r, .0001);
}
// głuchy stuk bili o dno łuzy
function thunk(o, sr, t0, kind, amp, r, hard) {
  if (kind === 'snooker') { ds(o, sr, t0, 375, .013, amp * .8, .0012); ds(o, sr, t0, 563, .008, amp * .5, .0009, 1); ns(o, sr, t0, 'lp', 800, .7, .009, amp * .35, r, .001); }
  else { ds(o, sr, t0, 190 + 25 * hard, .02, amp * .9, .002); ds(o, sr, t0, 315, .009, amp * .45, .0012, .8); ds(o, sr, t0, 640, .003, amp * .22 * (.5 + hard), .0004); ns(o, sr, t0, 'lp', 600, .7, .008, amp * .3, r, .001); }
}

const GEN = {
  ball(h, kind, sr, seed) { const o = B(sr, .028), r = rnd(seed); click(o, sr, 0, h, kind, 1, r); ds(o, sr, 0, 430, .002, .05 * h, .0004); return o; },

  // końcówka kija o białą: lekko – głuche „puk”, mocno – dochodzi krótki trzask
  cue(h, kind, sr, seed) {
    const o = B(sr, .07), r = rnd(seed), x = Math.max(0, h - .45) / .55;
    ds(o, sr, 0, 520 + 160 * h, .002, .8, .0004); ds(o, sr, 0, 980 + 260 * h, .0013, .7, .0003, .8);
    ns(o, sr, 0, 'bp', 1100 + 500 * h, .6, .0012, .5, r, .0003);
    ds(o, sr, .0002, 1420, .0026, .14 + .1 * h, .0003, 1.3); ds(o, sr, .0002, 2050, .0012, .05 + .12 * h, .0002); // drewno kija
    if (x > 0) { ns(o, sr, 0, 'bp', 2300, .8, .0006, x, r, .0001); ds(o, sr, 0, 2500, .0005, .7 * x, .0001); }
    return o;
  },
  // kiks: ferrula ześlizguje się po bili – suchy stuk i krótkie szurnięcie, bez pisku
  miscue(h, kind, sr, seed) {
    const o = B(sr, .09), r = rnd(seed);
    ds(o, sr, 0, 1650, .0008, .6); ds(o, sr, 0, 2350, .0005, .28, .0001, 1); ds(o, sr, 0, 390, .003, .5, .0004);
    ns(o, sr, .0006, 'bp', 700, 1, .0045, .42, r, .0012, .024); ds(o, sr, .001, 1180, .004, .2, .0004);
    return o;
  },
  // banda: guma pod suknem – niski, miękki odgłos; mocno – dochodzi stuk listwy
  cushion(h, kind, sr, seed) {
    const o = B(sr, .17), r = rnd(seed);
    ds(o, sr, 0, 105 + 35 * h, .016, 1, .0022); ds(o, sr, 0, 215 + 40 * h, .008, .5, .0015, .9);
    ns(o, sr, 0, 'lp', 420 + 260 * h, .7, .011, .4, r, .0015);
    ds(o, sr, .001, 390, .005, .28 * h, .0006); ns(o, sr, .0005, 'bp', 820, .8, .003, .2 * h, r, .0004);
    return o;
  },
  // bila uderza w tył łuzy (dzieje się tylko przy mocnym wbiciu)
  wall(h, kind, sr, seed) {
    const o = B(sr, .22), r = rnd(seed);
    if (kind === 'snooker') { // skórzana kieszeń z siatką
      ns(o, sr, 0, 'bp', 680 + 200 * h, .6, .0055, .8, r, .0005); ds(o, sr, 0, 410, .007, .6, .0006); ds(o, sr, 0, 255, .012, .55, .001, .7); ds(o, sr, 0, 1250, .0015, .2 * h);
    } else { // twarda okładzina łuzy na odlewie
      ds(o, sr, 0, 640, .0042, .8, .0003); ds(o, sr, 0, 985, .0026, .5, .0003, 1); ds(o, sr, 0, 1520, .0012, .15 + .3 * h); ns(o, sr, 0, 'bp', 1100, .7, .0022, .45, r, .0003);
      ds(o, sr, 0, 150, .02, .75, .002); ds(o, sr, 0, 96, .028, .4 * h, .003);
    }
    return o;
  },
  // bila spada do łuzy. h = 0: wtoczyła się lekko; h = .5: wpadła po uderzeniu w tył łuzy; h = 1: wpadła mocno i obija się w kieszeni. more: w łuzie leży już inna bila
  drop(h, kind, sr, seed, more, roll) {
    const hard = h >= .75 ? 1 : 0, sn = kind === 'snooker', o = B(sr, sn ? .42 : .86), r = rnd(seed);
    thunk(o, sr, 0, kind, hard ? 1 : h >= .25 ? .9 : .8, r, hard);
    if (sn) {
      if (hard) { thunk(o, sr, .055, kind, .4, r, 1); ns(o, sr, .02, 'lp', 620, .7, .02, .2, r, .004); }
      ds(o, sr, .11 + .03 * hard, 1650, .0012, .06); ds(o, sr, .11 + .03 * hard, 2400, .0008, .035, .0001, 1); // prowadnica pod kieszenią
      if (more) click(o, sr, .2 + .04 * hard, .12, kind, .26, r);
    } else {
      if (hard) { thunk(o, sr, .048, kind, .5, r, 1); thunk(o, sr, .105, kind, .24, r, 1); ds(o, sr, .048, 900, .002, .16, .0003); }
      if (roll) { ns(o, sr, .06 + .08 * hard, 'bp', 235, 1.1, .2, .17, r, .03, .56, 11); ns(o, sr, .06 + .08 * hard, 'lp', 140, .7, .22, .1, r, .04, .56); } // bila toczy się rynną do zasobnika
      if (more) click(o, sr, roll ? .66 + .06 * hard : .17 + .09 * hard, .15, kind, .24, r);
    }
    return o;
  },
  // bila ląduje na płycie po skoku
  bed(h, kind, sr, seed) { const o = B(sr, .12), r = rnd(seed); ds(o, sr, 0, 170, .011, 1, .001); ds(o, sr, 0, 470, .003, .4 + .2 * h, .0004, 1); ns(o, sr, 0, 'lp', 650, .7, .006, .35, r, .0008); return o; },
  // bila wypada ze stołu na wykładzinę
  off(h, kind, sr, seed) {
    const o = B(sr, 1), r = rnd(seed);
    for (const [t, a] of [[.3, 1], [.63, .4], [.82, .16]]) { ds(o, sr, t, 92, .03, a, .003); ds(o, sr, t, 160, .014, a * .5, .002, 1); ns(o, sr, t, 'lp', 300, .7, .02, a * .35, r, .002); }
    return o;
  }
};
function norm(o, peak) { let m = 0; for (let i = 0; i < o.length; i++) m = Math.max(m, Math.abs(o[i])); if (m > 0) { const k = (peak || .9) / m; for (let i = 0; i < o.length; i++) o[i] *= k; } return o; }

// twardość (0–1), głośność i liczba poziomów dla prędkości v [m/s]
const MAP = {
  ball:    { lv: 6, h: v => Math.log(v / .08) / Math.log(7 / .08),  g: v => .95 * clamp(Math.pow(v / 4.5, .85), .015, 1.15), jit: .035 },
  cue:     { lv: 6, h: v => Math.log(v / .3) / Math.log(11 / .3),   g: v => clamp(Math.pow(v / 8, .75), .07, 1.15), jit: .02 },
  cushion: { lv: 4, h: v => Math.log(v / .1) / Math.log(5 / .1),    g: v => .85 * clamp(Math.pow(v / 4, .9), .03, 1), jit: .04 },
  wall:    { lv: 4, h: v => Math.log(v / .3) / Math.log(5 / .3),    g: v => clamp(Math.pow(v / 4, .85), .08, 1.1), jit: .03 },
  drop:    { lv: 3, h: v => v > 2.4 ? 1 : v > .9 ? .5 : 0,                        g: v => .5 + .32 * clamp(v / 3, 0, 1), jit: .03 },
  miscue:  { lv: 1, h: () => 0, g: () => .5, jit: .03 },
  bed:     { lv: 3, h: v => v / 2.5, g: v => .7 * clamp(v / 2, .1, 1), jit: .03 },
  off:     { lv: 1, h: () => 0, g: () => .8, jit: .02 }
};
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// gotowa próbka (Float32Array) – także dla testów i strony odsłuchu
function gen(type, v, kind, sr, more, variant, roll) {
  const m = MAP[type]; if (!m) return null; const lv = m.lv > 1 ? Math.round(clamp(m.h(v), 0, 1) * (m.lv - 1)) : 0, h = m.lv > 1 ? lv / (m.lv - 1) : 0;
  return norm(GEN[type](h, kind === 'snooker' ? 'snooker' : 'pool', sr || 48000, hash(type + lv + kind + (variant || 0)), !!more, roll !== false));
}
// pogłos sali: klub (niski sufit, wykładzina) albo arena (duża hala)
function impulse(sr, room, ch) {
  const A = room === 'arena' ? { s: 1.25, tau: .21, lp: 5200, er: [[.011, .34], [.019, .27], [.031, .3], [.047, .22], [.068, .18]] } : { s: .55, tau: .075, lp: 3800, er: [[.006, .38], [.011, .3], [.017, .24], [.026, .16]] };
  const o = B(sr, A.s), r = rnd(977 + ch * 131); let y = 0;
  for (let i = Math.round(.004 * sr); i < o.length; i++) { const t = i / sr, fc = 600 + A.lp * Math.exp(-t / (A.s * .45)), a = Math.exp(-TAU * fc / sr); y = (1 - a) * r() * Math.exp(-t / A.tau) + a * y; o[i] = y; }
  let e = 0; for (let i = 0; i < o.length; i++) e += o[i] * o[i]; e = Math.sqrt(e) || 1; for (let i = 0; i < o.length; i++) o[i] /= e; // ogon o energii 1
  for (const [t, a] of A.er) { const i = Math.round((t * (1 + .13 * ch)) * sr); if (i < o.length) o[i] += a * (ch ? -1 : 1) * (t > .02 ? -1 : 1); } // wczesne odbicia
  return o;
}

// ---------- odtwarzanie w przeglądarce ----------
const S = { on: true, kind: 'pool', room: 'klub', vol: 1 };
let AC = null, master = null, send = null, conv = null, voices = 0; const cache = {};
function ctx() {
  if (AC === null) { try { const C = root.AudioContext || root.webkitAudioContext; AC = C ? new C({ latencyHint: 'interactive' }) : false; } catch (e) { AC = false; }
    if (AC) { const cmp = AC.createDynamicsCompressor(); cmp.threshold.value = -9; cmp.knee.value = 8; cmp.ratio.value = 6; cmp.attack.value = .002; cmp.release.value = .12;
      master = AC.createGain(); master.gain.value = .85 * S.vol; master.connect(cmp); cmp.connect(AC.destination); send = AC.createGain(); conv = AC.createConvolver(); send.connect(conv); conv.connect(master); roomSet(); } }
  return AC || null;
}
function roomSet() { if (!AC) return; const sr = AC.sampleRate, a = impulse(sr, S.room, 0), b = impulse(sr, S.room, 1), buf = AC.createBuffer(2, a.length, sr); buf.getChannelData(0).set(a); buf.getChannelData(1).set(b); conv.buffer = buf; send.gain.value = S.room === 'arena' ? .3 : .2; }
// wołać w geście użytkownika (wymóg iPhone'a); zwraca obietnicę spełnioną, gdy dźwięk może grać
function unlock() { const no = Promise.resolve(false); if (!S.on) return no; const ac = ctx(); if (!ac) return no; if (ac.state === 'running') return Promise.resolve(true);
  try { const p = ac.resume(), s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, ac.sampleRate); s.connect(ac.destination); s.start(0); return p && p.then ? p.then(() => ac.state === 'running', () => false) : no; } catch (e) { return no; } }
function set(o) { if (!o) return; if (o.on !== undefined) S.on = !!o.on; if (o.kind) S.kind = o.kind === 'snooker' ? 'snooker' : 'pool'; if (o.vol !== undefined) { S.vol = clamp(+o.vol || 0, 0, 1.5); if (master) master.gain.value = .85 * S.vol; }
  if (o.room && o.room !== S.room) { S.room = o.room === 'arena' ? 'arena' : 'klub'; roomSet(); } }
function buffer(type, v, kind, more, roll) {
  const m = MAP[type], lv = m.lv > 1 ? Math.round(clamp(m.h(v), 0, 1) * (m.lv - 1)) : 0, vr = type === 'ball' || type === 'cushion' ? (Math.random() * 3 | 0) : 0, key = type + '|' + lv + '|' + kind + '|' + (more ? 1 : 0) + (roll === false ? 0 : 1) + '|' + vr;
  if (!cache[key]) { const d = gen(type, v, kind, AC.sampleRate, more, vr, roll), b = AC.createBuffer(1, d.length, AC.sampleRate); b.getChannelData(0).set(d); cache[key] = b; }
  return cache[key];
}
// v – prędkość [m/s] (ball: względna w osi zderzenia, cue: bili po uderzeniu, cushion i wall: prostopadła do ścianki, drop: z jaką bila uderzyła w tył łuzy, 0 gdy się wtoczyła)
function play(type, v, o) {
  if (!S.on || !MAP[type]) return false; const ac = ctx(); if (!ac || ac.state !== 'running') return false; o = o || {}; v = Math.max(0, +v || 0);
  const m = MAP[type], g0 = m.g(v) * (o.gain === undefined ? 1 : o.gain); if (g0 < .012 || voices > 26 && g0 < .25) return false;
  const kind = o.kind || S.kind, s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime + .003 + Math.max(0, o.delay || 0);
  s.buffer = buffer(type, v, kind, o.more, o.roll); s.playbackRate.value = 1 + (Math.random() * 2 - 1) * m.jit; g.gain.value = g0; s.connect(g); g.connect(master); g.connect(send);
  voices++; s.onended = () => { voices--; try { g.disconnect(); } catch (e) {} }; s.start(t); return true;
}
const api = { unlock, set, play, gen, impulse, MAP, state: S, get running() { return !!(AC && AC.state === 'running'); } };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Dzwiek = api;
})(typeof window !== 'undefined' ? window : globalThis);
