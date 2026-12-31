/* ============================================================================
 * sala.js — sala klubu bilardowego jako tło gry ArenA (wersja 3: sala z planu)
 * Zwykły skrypt (bez modułów), wymaga tylko globalnego THREE r160.
 *
 *   const sala = Sala.build(THREE, { floorZ:-0.79, tableL:2.54, tableW:1.27, maxAniso:8, uklad:{...} });
 *   scene.add(sala.group);          // cała sala razem z własnym oświetleniem
 *   sala.update(camera);            // co klatkę (ukrywa lampę nad stołem do gry i sufit przy widoku z góry)
 *   sala.dispose();                 // zwalnia geometrie, materiały i tekstury
 *
 * Układ: oś Z w górę, metry. Stół do gry stoi w (0,0), dłuższą osią wzdłuż X,
 * sukno na z=0, podłoga na z=floorZ. Stołu do gry sala NIE buduje.
 *
 * Cała sala powstaje z planu narysowanego w edytorze (uklad-sali.json). Plan jest
 * wpisany niżej jako dane domyślne; zmieniony plan wymaga tylko nowych danych.
 *
 * Sala.UKLAD — domyślny układ sali:
 *   { v, sala:{x0,x1,y0,y1}, stoly:[{nr,x,y,kat}], obiekty:[{typ,nazwa,x,y,kat,sx,sy,okr?}],
 *     filary:[{x,y,sx,sy,typ}], stale:[{id,typ,nazwa,x,y,sx,sy,kat}] }
 *   stoly   – stoły w tle (bez stołu do gry); kat = kąt dłuższej osi w stopniach od +X w stronę +Y
 *   obiekty – wszystko poza stołami, dokładnie jak w planie: sx to wymiar wzdłuż własnej osi obiektu,
 *             sy w poprzek, kat w stopniach przeciwnie do ruchu wskazówek zegara, okr = okrągły
 *   sala    – wnętrze sali (lica wewnętrzne ścian zewnętrznych), liczone z obiektów
 *   filary, stale – wyliczone z obiektów uproszczone listy dla strony z planem (plan-sali.html)
 * Każdy obiekt trafia do budowniczego wg typu i słów w nazwie (funkcja rodzaj()).
 * Okna, drzwi i tablica z logo są wstawiane w najbliższą ścianę zewnętrzną.
 *
 * opts.uklad – zapisany układ { v, stoly:[…] } (albo cały plan { v, stoly, obiekty });
 * układ o innym numerze wersji niż Sala.UKLAD.v jest pomijany. Lampy, cienie, plamy światła
 * na podłodze i suficie oraz bile liczone są z układu przy budowie, razem z obrotem stołu.
 * Wszystkie tekstury są rysowane proceduralnie na canvasie.
 * ==========================================================================*/
(function (root) {
'use strict';

const DEG = Math.PI / 180;

// ============================================================================
//  PLAN SALI — dane z edytora (uklad-sali.json), jednostka: metr
// ============================================================================
const PLAN_STOLY = [
  { nr: 1, x: -1.6, y: 6.7, kat: 0 },
  { nr: 2, x: 12, y: -2.9, kat: 90 },
  { nr: 3, x: 11.4, y: 0.45, kat: 0 },
  { nr: 4, x: 7.1, y: 2.4, kat: 90 },
  { nr: 5, x: 7.1, y: -2.65, kat: 90 },
  { nr: 6, x: 3.1, y: -2.3, kat: 72 },
  { nr: 7, x: -2.35, y: -2.45, kat: -55 },
  { nr: 8, x: -2.55, y: 2.9, kat: 55 },
  { nr: 9, x: 3.15, y: 2.6, kat: 106 },
  { nr: 10, x: 4.9, y: 6.6, kat: 0 },
  { nr: 11, x: 11.35, y: 6, kat: -90 }
];
const PLAN_OBIEKTY = [
  { typ: 'sciana', nazwa: 'Ściana zewnętrzna: dół planu', x: 1.15, y: -7.05, kat: 0, sx: 27.3, sy: 0.3 },
  { typ: 'sciana', nazwa: 'Ściana zewnętrzna: góra planu', x: 1, y: 9, kat: 0, sx: 27.3, sy: 0.3 },
  { typ: 'sciana', nazwa: 'Ściana zewnętrzna: lewa', x: -15.8, y: 1.6, kat: 0, sx: 0.3, sy: 15.5 },
  { typ: 'sciana', nazwa: 'Ściana zewnętrzna: prawa', x: 14.5, y: 1.4, kat: 0, sx: 0.3, sy: 15.5 },
  { typ: 'okna', nazwa: 'Okna z roletami', x: 0.45, y: -6.45, kat: 0, sx: 24.2, sy: 0.25 },
  { typ: 'okna', nazwa: 'Okna z napisem ARENA', x: 7.67, y: -6.2, kat: 0, sx: 4.65, sy: 0.25 },
  { typ: 'okna', nazwa: 'Okna (ściana +Y)', x: -1.6, y: 9, kat: 0, sx: 15.6, sy: 0.25 },
  { typ: 'okna', nazwa: 'Okna przy piłkarzykach', x: 11.87, y: 9, kat: 0, sx: 4.65, sy: 0.25 },
  { typ: 'drzwi', nazwa: 'Drzwi wejściowe', x: -15.5, y: -2.35, kat: 0, sx: 0.25, sy: 1.7 },
  { typ: 'bar', nazwa: 'Bar', x: -13.1, y: 1.9, kat: 90, sx: 4, sy: 4.6 },
  { typ: 'mebel', nazwa: 'Hokery', x: -12.15, y: -0.35, kat: 90, sx: 0.4, sy: 2.53 },
  { typ: 'mebel', nazwa: 'Stół z ławkami', x: -8.75, y: -1.5, kat: 0, sx: 1.9, sy: 1.9 },
  { typ: 'mebel', nazwa: 'Stół z ławkami', x: -6.65, y: -1.5, kat: 0, sx: 1.9, sy: 1.9 },
  { typ: 'sciana', nazwa: 'Zaplecze (ściana z tablicami i zdjęciami)', x: -11.65, y: 5.825, kat: 0, sx: 1.7, sy: 3.85 },
  { typ: 'filar', nazwa: 'Stół pokerowy okrągły', x: -8.55, y: 6.7, kat: 0, sx: 2.5, sy: 2.5, okr: true },
  { typ: 'mebel', nazwa: 'Stolik przy filarze', x: 0.6, y: 3.9, kat: 0, sx: 0.75, sy: 0.75 },
  { typ: 'mebel', nazwa: 'Sofa pod oknami', x: 0.3, y: -5.75, kat: 180, sx: 1.9, sy: 0.95 },
  { typ: 'mebel', nazwa: 'Fotel zielony', x: 3.5, y: -5.4, kat: 80, sx: 0.9, sy: 0.9 },
  { typ: 'mebel', nazwa: 'Stolik pod oknami', x: 4.8, y: -5.5, kat: 0, sx: 0.8, sy: 0.8 },
  { typ: 'filar', nazwa: 'Czerwona kolumna', x: 13.55, y: -2.9, kat: 0, sx: 0.44, sy: 0.44, okr: true },
  { typ: 'drzwi', nazwa: 'Drzwi zaplecza', x: 14.5, y: -1.1, kat: 0, sx: 0.25, sy: 1 },
  { typ: 'sciana', nazwa: 'Logo ARENA (podświetlone)', x: 14.5, y: 2, kat: 0, sx: 0.25, sy: 2.8 },
  { typ: 'mebel', nazwa: 'Sofa pod logo', x: 13.9, y: 0.5, kat: 180, sx: 0.95, sy: 1.9 },
  { typ: 'pilkarzyki', nazwa: 'Piłkarzyki', x: -13, y: -5.5, kat: 180, sx: 1.45, sy: 0.75 },
  { typ: 'pilkarzyki', nazwa: 'Piłkarzyki', x: -11.1, y: -5.45, kat: 180, sx: 1.45, sy: 0.75 },
  { typ: 'podloga', nazwa: 'Posadzka z płytek', x: -10.025, y: 0.65, kat: 0, sx: 11.25, sy: 7.9 },
  { typ: 'podloga', nazwa: 'Posadzka z płytek przy piłkarzykach', x: -12.725, y: -5.1, kat: 0, sx: 5.85, sy: 3.6 },
  { typ: 'baner', nazwa: 'Baner pod sufitem', x: 10, y: -2.45, kat: 0, sx: 0.08, sy: 1.55 },
  { typ: 'filar', nazwa: 'Filar z boazerią', x: -9.45, y: -5.4, kat: 0, sx: 0.73, sy: 0.73 },
  { typ: 'filar', nazwa: 'Filar z boazerią', x: -2.5, y: -5.2, kat: 0, sx: 0.73, sy: 0.73 },
  { typ: 'filar', nazwa: 'Filar z boazerią', x: 10.4, y: -5.2, kat: 0, sx: 0.73, sy: 0.73 },
  { typ: 'filar', nazwa: 'Filar z boazerią', x: -5.2, y: 4.85, kat: 0, sx: 0.73, sy: 0.73 },
  { typ: 'filar', nazwa: 'Ścianka ze stojakiem na kije', x: 1.6, y: 6.75, kat: 0, sx: 0.8, sy: 4.5 },
  { typ: 'filar', nazwa: 'Filar zielony', x: 8.7, y: 4.85, kat: 0, sx: 0.73, sy: 0.73 },
  { typ: 'mebel', nazwa: 'Stół z ławkami', x: -6.65, y: 3.25, kat: 0, sx: 1.9, sy: 1.9 },
  { typ: 'mebel', nazwa: 'Stół z ławkami', x: -8.7, y: 3.25, kat: 0, sx: 1.9, sy: 1.9 },
  { typ: 'dart', nazwa: 'Dart', x: -8.3, y: -5.65, kat: 0, sx: 0.62, sy: 0.5 },
  { typ: 'dart', nazwa: 'Dart', x: -7.4, y: -5.65, kat: 0, sx: 0.62, sy: 0.5 },
  { typ: 'drzwi', nazwa: 'Drzwi', x: 14.3, y: 2.55, kat: 90, sx: 1.3, sy: 0.05 },
  { typ: 'mebel', nazwa: 'Sofa', x: -4.85, y: 3.3, kat: 90, sx: 1.9, sy: 0.95 },
  { typ: 'mebel', nazwa: 'Sofa', x: -4.8, y: -1.6, kat: 90, sx: 1.9, sy: 0.95 },
  { typ: 'filar', nazwa: 'Stół pokerowy hexagonalny', x: -5.3, y: 6.75, kat: 0, sx: 2.5, sy: 2.5, okr: true },
  { typ: 'inne', nazwa: 'mały stolik kwadratowy', x: -3.75, y: 3.95, kat: 0, sx: 1, sy: 1 },
  { typ: 'inne', nazwa: 'mały stolik kwadratowy', x: -4.5, y: -3.05, kat: 0, sx: 1, sy: 1 },
  { typ: 'drzwi', nazwa: 'Drzwi', x: -15.45, y: -5.25, kat: 90, sx: 1.8, sy: 0.25 },
  { typ: 'inne', nazwa: 'Stół pokerowy elipsa duża z krzesłami dookoła', x: -4.5, y: -5.45, kat: 0, sx: 1.85, sy: 1 },
  { typ: 'filar', nazwa: 'Filar z boazerią', x: -6.45, y: -5.45, kat: 0, sx: 0.73, sy: 0.73 }
];
const GRUBOSC = 0.3;                       // grubość ścian zewnętrznych na planie

// nazwa bez wielkich liter i polskich znaków – do rozpoznawania słów
function czysty(s) { return String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

// rodzaj obiektu = który budowniczy go stawia; najpierw słowa w nazwie, potem typ
function rodzaj(o) {
  const n = czysty(o && o.nazwa), t = czysty(o && o.typ);
  if (/poker/.test(n)) return /hex|szescio/.test(n) ? 'poker-hex' : /elips|owal/.test(n) ? 'poker-owal' : 'poker-okragly';
  if (/hoker/.test(n)) return 'hokery';
  if (/stolik z krzes|stol z lawk|lawk|boks/.test(n)) return 'stolik-krzesla';   // stół z ławkami (dawniej stolik z krzesłami)
  if (/maly stolik|stolik kawow|lawa/.test(n)) return 'stolik-niski';
  if (/stolik/.test(n)) return 'stolik';
  if (/sofa|kanapa/.test(n)) return 'sofa';
  if (/fotel/.test(n)) return 'fotel';
  if (t === 'okna' || /^okn/.test(n)) return 'okna';
  if (t === 'drzwi') return 'drzwi';
  if (t === 'bar') return 'bar';
  if (t === 'dart') return 'dart';
  if (t === 'pilkarzyki') return 'pilkarzyki';
  if (t === 'podloga') return 'podloga';
  if (t === 'baner') return 'baner';
  if (t === 'sciana') return /zewnetrzn/.test(n) ? 'mur' : /logo/.test(n) ? 'logo' : 'blok';
  if (t === 'filar') return (o.okr || /kolumn/.test(n)) ? 'kolumna' : /kij|stojak/.test(n) ? 'filar-kije' : 'filar';
  return 'inne';
}

// Rozkłada plan: granice sali ze ścian zewnętrznych, obiekty z wyliczonym rodzajem i obrysem,
// okna / drzwi / logo przypisane do najbliższej ściany (sc: 'N' góra planu, 'S' dół, 'W' lewa, 'E' prawa).
function rozklad(obiekty) {
  const L = [], r3 = v => Math.round(v * 1000) / 1000;
  (Array.isArray(obiekty) ? obiekty : []).forEach((o, i) => {
    if (!o || !isFinite(+o.x) || !isFinite(+o.y)) return;
    const sx = Math.max(0.02, +o.sx || 0.5), sy = Math.max(0.02, +o.sy || 0.5), kat = +o.kat || 0;
    const c = Math.abs(Math.cos(kat * DEG)), s = Math.abs(Math.sin(kat * DEG));
    L.push({ i: i, typ: String(o.typ || 'inne'), nazwa: String(o.nazwa || ''), n: czysty(o.nazwa), x: +o.x, y: +o.y, kat: kat, sx: sx, sy: sy, okr: !!o.okr,
      ex: sx * c + sy * s, ey: sx * s + sy * c, rodzaj: rodzaj(o), sc: null, u: 0, w: 0 });
  });
  // --- granice: lica wewnętrzne ścian zewnętrznych; sala jest zamkniętym prostokątem ---
  const inne = L.filter(p => p.rodzaj !== 'mur'), mury = L.filter(p => p.rodzaj === 'mur');
  const pion = mury.filter(m => m.ey > m.ex).sort((a, b) => a.x - b.x), poz = mury.filter(m => m.ex >= m.ey).sort((a, b) => a.y - b.y);
  let bx0 = -6, bx1 = 6, by0 = -4, by1 = 4;
  for (const p of inne) { bx0 = Math.min(bx0, p.x - p.ex / 2); bx1 = Math.max(bx1, p.x + p.ex / 2); by0 = Math.min(by0, p.y - p.ey / 2); by1 = Math.max(by1, p.y + p.ey / 2); }
  // która ściana zewnętrzna z planu odpowiada której stronie sali
  const mur = { W: null, E: null, S: null, N: null };
  if (pion.length > 1) { mur.W = pion[0]; mur.E = pion[pion.length - 1]; } else if (pion.length) mur[pion[0].x < (bx0 + bx1) / 2 ? 'W' : 'E'] = pion[0];
  if (poz.length > 1) { mur.S = poz[0]; mur.N = poz[poz.length - 1]; } else if (poz.length) mur[poz[0].y < (by0 + by1) / 2 ? 'S' : 'N'] = poz[0];
  for (const k in mur) if (mur[k]) mur[k].sc = k;
  // brakującą ścianę zastępuje obrys pozostałych obiektów
  let x0 = mur.W ? mur.W.x + mur.W.ex / 2 : bx0 - 0.4, x1 = mur.E ? mur.E.x - mur.E.ex / 2 : bx1 + 0.4;
  let y0 = mur.S ? mur.S.y + mur.S.ey / 2 : by0 - 0.4, y1 = mur.N ? mur.N.y - mur.N.ey / 2 : by1 + 0.4;
  x0 = r3(Math.min(x0, -3.6)); x1 = r3(Math.max(x1, 3.6)); y0 = r3(Math.min(y0, -3.0)); y1 = r3(Math.max(y1, 3.0));
  // --- okna, drzwi i logo: w najbliższą ścianę, na odcinku wynikającym z położenia i szerokości ---
  for (const p of L) if (p.rodzaj === 'okna' || p.rodzaj === 'drzwi' || p.rodzaj === 'logo') {
    const d = { W: Math.abs(p.x - x0), E: Math.abs(p.x - x1), S: Math.abs(p.y - y0), N: Math.abs(p.y - y1) };
    let kand = Math.abs(p.ex - p.ey) < 0.05 ? ['W', 'E', 'S', 'N'] : p.ex > p.ey ? ['S', 'N'] : ['W', 'E'];
    kand.sort((a, b) => d[a] - d[b]);
    p.sc = kand[0];
    const wzdluzX = p.sc === 'S' || p.sc === 'N', lo = wzdluzX ? x0 : y0, hi = wzdluzX ? x1 : y1;
    let a = (wzdluzX ? p.x - p.ex / 2 : p.y - p.ey / 2), b = (wzdluzX ? p.x + p.ex / 2 : p.y + p.ey / 2);
    a = Math.max(lo, a); b = Math.min(hi, b); if (b - a < 0.3) { a = Math.max(lo, Math.min(hi - 0.3, a)); b = a + 0.3; }
    p.u = (a + b) / 2; p.w = b - a;
  }
  // --- uproszczone listy dla strony z planem ---
  const filary = [], stale = [];
  for (const p of L) {
    if (p.rodzaj === 'mur') continue;
    if (p.rodzaj === 'filar' || p.rodzaj === 'filar-kije' || p.rodzaj === 'kolumna') {
      filary.push({ x: p.x, y: p.y, sx: r3(p.ex), sy: r3(p.ey), typ: p.rodzaj === 'kolumna' ? 'kolumna' : p.rodzaj === 'filar-kije' ? 'kije' : /boazer/.test(p.n) ? 'boazeria' : 'zielony' });
      continue;
    }
    // typ w słowniku strony z planem (od niego zależy kolor), nazwa bez dopisków w nawiasie
    const r = p.rodzaj, typ = r === 'okna' ? (/napis/.test(p.n) ? 'okno-napis' : 'okno') : r === 'sofa' ? 'kanapa' : r === 'podloga' ? 'podest' : r === 'blok' ? 'sciana'
      : (r === 'hokery' || r.indexOf('stolik') === 0 || r.indexOf('poker') === 0) ? 'stolik' : r;
    const s = { id: r + p.i, typ: typ, nazwa: r.indexOf('poker') === 0 ? 'Poker' : p.nazwa.replace(/\s*\(.*$/, ''), x: p.x, y: p.y, sx: p.sx, sy: p.sy, kat: p.kat };
    if (Math.abs(p.kat / 90 - Math.round(p.kat / 90)) < 1e-6) { s.sx = r3(p.ex); s.sy = r3(p.ey); s.kat = 0; }   // obrót o wielokrotność 90°: od razu obrys w osiach sali
    if (p.sc) {            // obiekt w ścianie: rysowany na jej osi
      const g = GRUBOSC / 2;
      if (p.sc === 'S' || p.sc === 'N') { s.x = r3(p.u); s.y = r3(p.sc === 'S' ? y0 - g : y1 + g); s.sx = r3(p.w); s.sy = 0.25; }
      else { s.y = r3(p.u); s.x = r3(p.sc === 'W' ? x0 - g : x1 + g); s.sx = 0.25; s.sy = r3(p.w); }
      s.kat = 0;
    }
    stale.push(s);
  }
  return { sala: { x0: x0, x1: x1, y0: y0, y1: y1 }, lista: L, filary: filary, stale: stale };
}

const ROZ0 = rozklad(PLAN_OBIEKTY);
const UKLAD = { v: 2, sala: ROZ0.sala, stoly: PLAN_STOLY, obiekty: PLAN_OBIEKTY, filary: ROZ0.filary, stale: ROZ0.stale };

function build(THREE, opts) {
  opts = opts || {};
  const F = (typeof opts.floorZ === 'number') ? opts.floorZ : -0.79;   // poziom podłogi
  const TL = opts.tableL || 2.54, TW = opts.tableW || 1.27;            // pole gry stołu do gry
  const ANISO = Math.max(1, opts.maxAniso || 8);
  const PI = Math.PI;
  const H = 2.75, C = F + H;                 // wysokość sali i poziom sufitu
  const LAMP_Z = 1.16;                       // dół lamp nad suknem
  const V3 = THREE.Vector3;
  const Z = h => F + h;                      // wysokość liczona od podłogi

  const trash = [];
  const track = o => { trash.push(o); return o; };

  // ==========================================================================
  //  UKŁAD: domyślny albo zapisany (opts.uklad) – tylko w tej samej wersji co domyślny
  // ==========================================================================
  const uk = (opts.uklad && opts.uklad.v === UKLAD.v) ? opts.uklad : {};
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
  const STOLY = (Array.isArray(uk.stoly) && uk.stoly.length ? uk.stoly : UKLAD.stoly).slice(0, 24).map((s, i) => ({
    nr: (s && s.nr != null) ? (s.nr | 0) : i + 1, x: num(s && s.x, 0), y: num(s && s.y, 0), r: num(s && s.kat, 0) * DEG
  }));
  const RZ = Array.isArray(uk.obiekty) ? rozklad(uk.obiekty) : (UKLAD.obiekty === PLAN_OBIEKTY ? ROZ0 : rozklad(UKLAD.obiekty));
  const OB = RZ.lista;
  const X0 = RZ.sala.x0, X1 = RZ.sala.x1, Y0 = RZ.sala.y0, Y1 = RZ.sala.y1;
  let REC = null;                            // obiekt planu, którego geometria jest właśnie budowana (patrz „plan”)

  // ==========================================================================
  //  POMOCNICZE: losowość, canvas, tekstury
  // ==========================================================================
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function mkTex(cv, o) {
    o = o || {};
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.anisotropy = o.aniso || ANISO;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
    t.needsUpdate = true;
    return track(t);
  }
  function grain(ctx, w, h, amp, seed) {       // delikatny szum na gotowym rysunku
    const img = ctx.getImageData(0, 0, w, h), d = img.data, R = rng(seed);
    for (let i = 0; i < d.length; i += 4) {
      const k = (R() - 0.5) * 2 * amp;
      d[i] = Math.max(0, Math.min(255, d[i] + k));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + k));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + k));
    }
    ctx.putImageData(img, 0, 0);
  }
  // --- drewno (mahoń) ---
  function texWood() {
    const S = 512, cv = canvas(S, S), ctx = cv.getContext('2d'), R = rng(5);
    ctx.fillStyle = '#7e3120'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) {
      const y = R() * S, hh = 12 + R() * 60;
      ctx.fillStyle = 'rgba(30,8,6,' + (0.03 + R() * 0.05) + ')';
      ctx.fillRect(0, y, S, hh); ctx.fillRect(0, y - S, S, hh);
    }
    for (let i = 0; i < 1100; i++) {
      const y = R() * S, len = 80 + R() * 420, x = R() * S, a = 0.05 + R() * 0.15, dark = R() < 0.62;
      const d1 = (R() - 0.5) * 6, d2 = (R() - 0.5) * 6, d3 = (R() - 0.5) * 4;
      ctx.strokeStyle = dark ? 'rgba(42,10,8,' + a + ')' : 'rgba(205,104,62,' + (a * 0.8) + ')';
      ctx.lineWidth = 0.6 + R() * 1.8;
      for (let k = 0; k < 2; k++) {
        const ox = k ? -S : 0;
        ctx.beginPath(); ctx.moveTo(x + ox, y);
        ctx.bezierCurveTo(x + ox + len / 3, y + d1, x + ox + 2 * len / 3, y + d2, x + ox + len, y + d3);
        ctx.stroke();
      }
    }
    return cv;
  }
  // --- panel klimatyzatora kasetonowego ---
  function texCassette() {
    const S = 256, cv = canvas(S, S), ctx = cv.getContext('2d');
    ctx.fillStyle = '#e7e6df'; ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = '#bdbbb2'; ctx.lineWidth = 3; ctx.strokeRect(3, 3, S - 6, S - 6);
    ctx.fillStyle = '#35383a';
    const rr4 = (x, y, w, h) => { ctx.beginPath(); ctx.moveTo(x + 5, y); ctx.arcTo(x + w, y, x + w, y + h, 5); ctx.arcTo(x + w, y + h, x, y + h, 5); ctx.arcTo(x, y + h, x, y, 5); ctx.arcTo(x, y, x + w, y, 5); ctx.fill(); };
    rr4(48, 20, 160, 15); rr4(48, 221, 160, 15); rr4(20, 48, 15, 160); rr4(221, 48, 15, 160);
    ctx.fillStyle = '#d3d2ca'; ctx.fillRect(72, 72, 112, 112);
    ctx.strokeStyle = '#8f8f88'; ctx.lineWidth = 2;
    for (let i = 0; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(72, 72 + i * 8); ctx.lineTo(184, 72 + i * 8); ctx.stroke(); }
    ctx.strokeRect(72, 72, 112, 112);
    ctx.fillStyle = '#3ad06a'; ctx.fillRect(196, 196, 6, 3);
    return cv;
  }
  // --- kaseton sufitu podwieszanego (jedna płyta 60 × 60 cm z listwą) ---
  function texCeil() {
    const S = 256, cv = canvas(S, S), ctx = cv.getContext('2d'), R = rng(41);
    ctx.fillStyle = '#d9d4c4'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = 'rgba(90,85,70,' + (0.05 + R() * 0.12) + ')';
      const x = R() * S, y = R() * S;
      if (R() < 0.6) ctx.fillRect(x, y, 1.2 + R() * 1.5, 1.2 + R() * 1.5); else ctx.fillRect(x, y, 3 + R() * 5, 1.1);
    }
    ctx.fillStyle = '#f1efe6'; ctx.fillRect(0, 0, S, 5); ctx.fillRect(0, S - 5, S, 5); ctx.fillRect(0, 0, 5, S); ctx.fillRect(S - 5, 0, 5, S);
    ctx.fillStyle = 'rgba(70,66,56,0.55)'; ctx.fillRect(5, 5, S - 10, 1.6); ctx.fillRect(5, S - 6.6, S - 10, 1.6); ctx.fillRect(5, 5, 1.6, S - 10); ctx.fillRect(S - 6.6, 5, 1.6, S - 10);
    return cv;
  }
  // --- mapa otoczenia do odbić w mosiądzu i lakierze (równoodległościowa, liczona dla osi Z w górę) ---
  function texEnv() {
    const w = 256, h = 128, cv = canvas(w, h), ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
    const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const walls = [[0, [70, 36, 22]], [PI / 2, [18, 62, 40]], [PI, [150, 90, 30]], [-PI / 2, [170, 40, 30]]];
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w, v = 1 - (py + 0.5) / h, lat = (v - 0.5) * PI, lon = (u - 0.5) * 2 * PI;
      // three.js: kierunek świata (x, y, z) -> u = atan2(z, x), v = asin(y); u nas „góra” to oś Z
      const hx = Math.cos(lat) * Math.cos(lon), hy = Math.sin(lat), up = Math.cos(lat) * Math.sin(lon);
      const az = Math.atan2(hy, hx);
      let wr = 0, wg = 0, wb = 0, ws = 0;
      for (let k = 0; k < 4; k++) { const c = Math.max(0, Math.cos(az - walls[k][0])); const q = c * c * c; wr += walls[k][1][0] * q; wg += walls[k][1][1] * q; wb += walls[k][1][2] * q; ws += q; }
      wr /= ws; wg /= ws; wb /= ws;
      let r, g, b;
      if (up > 0) {
        const qx = hx / Math.max(up, 0.02), qy = hy / Math.max(up, 0.02), k = 1 / (1 + 0.04 * (qx * qx + qy * qy));
        let cr = 62 + 70 * k, cg = 62 + 66 * k, cb = 40 + 44 * k;
        const lamp = (Math.abs(qx) < 1.5 && Math.abs(qy) < 0.17) || (Math.abs(Math.abs(qx) - 4.6) < 0.2 && Math.abs(qy) < 1.5) || (Math.abs(Math.abs(qy) - 4.3) < 0.2 && Math.abs(qx) < 1.5);
        if (lamp) { cr = 255; cg = 252; cb = 240; }
        const t = sm(0.03, 0.16, up);
        r = wr + (cr - wr) * t; g = wg + (cg - wg) * t; b = wb + (cb - wb) * t;
      } else {
        const t = sm(0.03, 0.16, -up);
        r = wr + (70 - wr) * t; g = wg + (30 - wg) * t; b = wb + (30 - wb) * t;
      }
      const i = (py * w + px) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true;
    return track(t);
  }
  // --- wykładzina: drobny melanż w odcieniach szarości (kolor pola nadają wierzchołki) ---
  function texCarpet() {
    const S = 256, cv = canvas(S, S), ctx = cv.getContext('2d'), img = ctx.createImageData(S, S), d = img.data, R = rng(11);
    for (let i = 0; i < S * S; i++) {
      const r = R();
      let a = 200, b = 196, c = 196;
      if (r < 0.17) { a = 146; b = 138; c = 154; }
      else if (r < 0.28) { a = 230; b = 220; c = 222; }
      else if (r < 0.34) { a = 222; b = 176; c = 160; }
      const g = 0.88 + 0.24 * R();
      d[i * 4] = Math.min(255, a * g); d[i * 4 + 1] = Math.min(255, b * g); d[i * 4 + 2] = Math.min(255, c * g); d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.globalAlpha = 0.4; ctx.drawImage(cv, 0, 0, S / 2, S / 2, 0, 0, S, S); ctx.globalAlpha = 1;
    return cv;
  }
  // --- sukno oświetlone lampą (jaśniejszy środek) ---
  function texCloth() {
    const w = 256, h = 128, cv = canvas(w, h), ctx = cv.getContext('2d');
    ctx.fillStyle = '#2a9c4a'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(1, 0.62);
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, w * 0.6);
    g.addColorStop(0, 'rgba(150,240,120,0.60)'); g.addColorStop(0.55, 'rgba(96,214,104,0.28)'); g.addColorStop(1, 'rgba(8,64,26,0.46)');
    ctx.fillStyle = g; ctx.fillRect(-w, -h * 2, w * 2, h * 4); ctx.restore();
    grain(ctx, w, h, 3, 9);
    return cv;
  }
  // --- raster lampy: skośna kratka w romby na ciepłej bieli ---
  function texLouvre() {
    const w = 256, h = 64, cv = canvas(w, h), ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#dfe9f4'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#dfe9f4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // lamele ułożone w zygzak: jasne trójkąty między ciemniejszymi żeberkami
    const st = 16;
    ctx.fillStyle = 'rgba(0,0,0,0)';
    for (let x = -st; x < w + st; x += st) { ctx.beginPath(); ctx.moveTo(x, 5); ctx.lineTo(x + st / 2, h - 5); ctx.lineTo(x + st, 5); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = 'rgba(118,130,146,0.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); for (let x = 0; x <= w; x += 8) { ctx.moveTo(x, 4); ctx.lineTo(x, h - 4); } for (let y = 8; y < h; y += 8) { ctx.moveTo(0, y); ctx.lineTo(w, y); } ctx.stroke(); ctx.strokeStyle = 'rgba(0,0,0,0)'; ctx.beginPath();
    for (let x = -st; x < w + st; x += st) { ctx.moveTo(x, 5); ctx.lineTo(x + st / 2, h - 5); ctx.lineTo(x + st, 5); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,238,0.95)'; ctx.lineWidth = 6; ctx.strokeRect(0, 0, w, h);
    return cv;
  }
  // --- płytki posadzki przy piłkarzykach (2 × 2 płytki) ---
  function texTiles() {
    const S = 128, cv = canvas(S, S), ctx = cv.getContext('2d'), R = rng(63);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const k = 0.92 + R() * 0.12;
      const cc = (i + j) % 2 ? [232, 218, 188] : [204, 132, 84];          // szachownica: krem i terakota
      ctx.fillStyle = 'rgb(' + Math.round(cc[0] * k) + ',' + Math.round(cc[1] * k) + ',' + Math.round(cc[2] * k) + ')';
      ctx.fillRect(i * 64, j * 64, 64, 64);
    }
    grain(ctx, S, S, 5, 4);
    ctx.fillStyle = '#8c7c6a';
    for (let k = 0; k < 2; k++) { ctx.fillRect(k * 64 - 1.5, 0, 3, S); ctx.fillRect(0, k * 64 - 1.5, S, 3); }
    ctx.fillRect(S - 1.5, 0, 1.5, S); ctx.fillRect(0, S - 1.5, S, 1.5);
    return cv;
  }

  // --- atlas grafik: logo, rolety, bar, dart, plakaty, zdjęcia, numery stołów ---
  const ATLAS = {
    LOGO: [0, 0, 704, 256], BANNER: [704, 0, 320, 128], DART1: [704, 128, 128, 320], DART2: [832, 128, 128, 320],
    EXIT: [960, 128, 64, 32], SIGN: [960, 164, 64, 60], BAR: [0, 256, 640, 192], FOOS: [640, 256, 64, 192],
    RED: [0, 448, 64, 192], GRN: [64, 448, 64, 192], DAY: [528, 448, 96, 192], DOOR: [624, 448, 96, 192],
    BOARD2: [720, 448, 144, 192], PRICE: [864, 448, 160, 192], EMBL: [896, 832, 112, 112]
  };
  for (let i = 0; i < 5; i++) ATLAS['AR' + i] = [128 + 80 * i, 448, 80, 192];
  for (let i = 0; i < 7; i++) ATLAS['P' + i] = [144 * i, 640, 144, 192];
  for (let i = 0; i < 8; i++) ATLAS['PH' + i] = [112 * i, 832, 112, 112];
  for (let i = 1; i <= 12; i++) ATLAS['N' + i] = [80 * (i - 1), 944, 80, 80];
  function uvOf(name) {
    const a = ATLAS[name], S = 1024, e = 0.75;
    return [(a[0] + e) / S, 1 - (a[1] + a[3] - e) / S, (a[0] + a[2] - e) / S, 1 - (a[1] + e) / S];
  }
  function texAtlas() {
    const S = 1024, cv = canvas(S, S), ctx = cv.getContext('2d'), R = rng(2024);
    const FONT = 'Arial, Helvetica, sans-serif', THIN = '"Segoe UI Light", "Helvetica Neue", "Avenir Next", Arial, sans-serif';
    ctx.fillStyle = '#101010'; ctx.fillRect(0, 0, S, S);
    const reg = (name, fn) => {
      const a = ATLAS[name];
      ctx.save(); ctx.beginPath(); ctx.rect(a[0], a[1], a[2], a[3]); ctx.clip(); ctx.translate(a[0], a[1]);
      fn(a[2], a[3]); ctx.restore();
    };
    const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); };
    const disc = (x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * PI); ctx.fill(); };
    // duże „A” z logo: gruba lewa noga, cienka prawa, bez poprzeczki (rolę poprzeczki gra kij)
    const bigA = (x0, wA, top, base, col) => {
      poly([[x0, base], [x0 + wA * 0.46, top], [x0 + wA * 0.57, top], [x0 + wA * 0.17, base]], col);
      poly([[x0 + wA * 0.50, top], [x0 + wA * 0.57, top], [x0 + wA, base], [x0 + wA * 0.945, base]], col);
    };
    const cue = (xa, xb, y, t) => {
      const g = ctx.createLinearGradient(xa, 0, xb, 0);
      g.addColorStop(0, '#5a2c12'); g.addColorStop(0.3, '#b8642a'); g.addColorStop(1, '#e0a45a');
      poly([[xa, y - t], [xb, y - t * 0.35], [xb, y + t * 0.35], [xa, y + t]], g);
    };

    // ---- logo klubu: biała tablica, napis, kij i czerwona bila ----
    reg('LOGO', (w, h) => {
      ctx.fillStyle = '#fbfaf5'; ctx.fillRect(0, 0, w, h);
      const top = h * 0.13, base = h * 0.84, wA = w * 0.20, xA = w * 0.085, xB = w - xA - wA;
      bigA(xA, wA, top, base, '#121212'); bigA(xB, wA, top, base, '#121212');
      ctx.fillStyle = '#121212'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = '300 ' + Math.round(h * 0.40) + 'px ' + THIN;
      const mid = w / 2 + w * 0.012, sp = w * 0.125;
      ['R', 'E', 'N'].forEach((c, i) => ctx.fillText(c, mid + (i - 1) * sp, h * 0.71));
      cue(w * 0.045, w * 0.905, h * 0.385, h * 0.022);
      disc(w * 0.905, h * 0.385, h * 0.052, '#c8161a'); disc(w * 0.898, h * 0.372, h * 0.017, '#ffffff');
      ctx.font = '600 ' + Math.round(h * 0.078) + 'px ' + FONT; ctx.fillStyle = '#2a2a2a';
      const txt = 'KLUB BILARDOWY', step = w * 0.0235;
      for (let i = 0; i < txt.length; i++) ctx.fillText(txt[i], mid + (i - (txt.length - 1) / 2) * step, h * 0.865);
    });

    // ---- rolety i szyby ----
    reg('RED', (w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#c40c08'); g.addColorStop(0.35, '#f41c10'); g.addColorStop(0.75, '#ee160e'); g.addColorStop(1, '#c80c08');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const s = ctx.createLinearGradient(0, 0, w, 0);
      s.addColorStop(0, 'rgba(90,0,0,0.30)'); s.addColorStop(0.2, 'rgba(90,0,0,0)'); s.addColorStop(0.8, 'rgba(90,0,0,0)'); s.addColorStop(1, 'rgba(90,0,0,0.30)');
      ctx.fillStyle = s; ctx.fillRect(0, 0, w, h);
    });
    reg('GRN', (w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#16281c'); g.addColorStop(0.45, '#2c4c34'); g.addColorStop(1, '#1a2e20');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // roleta: delikatne poziome fałdy i ciemniejsze brzegi
      for (let y = 10; y < h; y += 12) { ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(0, y, w, 1); ctx.fillStyle = 'rgba(150,200,150,0.05)'; ctx.fillRect(0, y + 1, w, 1); }
      const s = ctx.createLinearGradient(0, 0, w, 0);
      s.addColorStop(0, 'rgba(0,0,0,0.35)'); s.addColorStop(0.18, 'rgba(0,0,0,0)'); s.addColorStop(0.82, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = s; ctx.fillRect(0, 0, w, h);
    });
    ['A', 'R', 'E', 'N', 'A'].forEach((ch, i) => reg('AR' + i, (w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#dfe88a'); g.addColorStop(0.45, '#fffbe2'); g.addColorStop(1, '#e6ec98');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(176,186,104,0.85)'; ctx.fillRect(0, h * 0.27, w, 3);
      // widok od środka sali: napis w lustrzanym odbiciu
      ctx.save(); ctx.translate(w / 2, 0); ctx.scale(-1, 1);
      const col = '#1c1a14';
      if (ch === 'A') bigA(-w * 0.40, w * 0.80, h * 0.33, h * 0.74, col);
      else { ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 1.1; ctx.font = '400 ' + Math.round(h * 0.27) + 'px ' + THIN; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(ch, 0, h * 0.70); ctx.strokeText(ch, 0, h * 0.70); }
      ctx.fillStyle = '#4a2c14'; ctx.fillRect(-w / 2, h * 0.485, w, 2.2);
      if (i === 4) { disc(w * 0.30, h * 0.49, 5.5, '#c8161a'); disc(w * 0.29, h * 0.482, 1.8, '#fff'); }
      ctx.restore();
    }));
    reg('DAY', (w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#c2c9cc'); g.addColorStop(1, '#a9b0ae');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(60,54,50,0.55)';
      for (let i = 0; i < 26; i++) {
        let x = R() * w, y = h; ctx.lineWidth = 0.6 + R() * 1.6; ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 22; y -= 16 + R() * 26; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    });
    reg('DOOR', (w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f6d27a'); g.addColorStop(0.6, '#e9a94c'); g.addColorStop(1, '#b8742c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(120,60,20,0.35)'; ctx.fillRect(w * 0.1, h * 0.30, w * 0.34, h * 0.26); ctx.fillRect(w * 0.60, h * 0.12, w * 0.26, h * 0.20);
      ctx.fillStyle = '#ece8dc'; ctx.fillRect(0, h * 0.60, w, 6); ctx.fillRect(w * 0.5 - 2, 0, 4, h);
    });

    // ---- półki z butelkami za barem ----
    reg('BAR', (w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffc45a'); g.addColorStop(1, '#e07a1a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const pal = ['#2f6b3a', '#7a3b12', '#efe9cf', '#9b1c1c', '#243a7a', '#d9a441', '#201612', '#4f8a57'];
      for (let s = 0; s < 3; s++) {
        const base = 60 + s * 63;
        let x = 6 + R() * 6;
        while (x < w - 16) {
          const bw = 8 + R() * 6, bh = 26 + R() * 20;
          ctx.globalAlpha = 0.92; ctx.fillStyle = pal[(R() * pal.length) | 0];
          ctx.fillRect(x, base - bh, bw, bh); ctx.fillRect(x + bw * 0.32, base - bh - 10, bw * 0.36, 11);
          ctx.globalAlpha = 0.8; ctx.fillStyle = '#f3ead0'; ctx.fillRect(x + 1, base - bh * 0.55, bw - 2, bh * 0.22);
          ctx.globalAlpha = 1; x += bw + 3 + R() * 6;
        }
        ctx.fillStyle = '#3a1c0c'; ctx.fillRect(0, base, w, 5);
      }
    });

    // ---- automaty do darta ----
    const dart = (name, tint) => reg(name, (w, h) => {
      ctx.fillStyle = '#0a0a0b'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#180606'; ctx.fillRect(6, 6, w - 12, 44);
      for (let y = 12; y < 46; y += 4) for (let x = 10; x < w - 10; x += 4) {
        if (R() < 0.45) { ctx.fillStyle = x < w * 0.52 ? 'rgba(255,60,40,0.9)' : 'rgba(110,230,90,0.85)'; ctx.fillRect(x, y, 2, 2); }
      }
      const cx = w / 2, cy = 128, r0 = 50;
      disc(cx, cy, r0 + 8, '#1c1c1e'); disc(cx, cy, r0 + 2, '#d8d2bc');
      for (let k = 0; k < 20; k++) {
        const a0 = k * PI / 10 - PI / 20, a1 = a0 + PI / 10;
        const seg = (ra, rb, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, rb, a0, a1); ctx.arc(cx, cy, ra, a1, a0, true); ctx.closePath(); ctx.fill(); };
        seg(8, r0, k % 2 ? '#c8463c' : '#3a5fc0'); seg(r0 * 0.56, r0 * 0.64, k % 2 ? '#e8e2cc' : '#c8463c'); seg(r0 * 0.92, r0, k % 2 ? '#e8e2cc' : '#c8463c');
      }
      disc(cx, cy, 8, '#c8463c'); disc(cx, cy, 3.5, '#101010');
      ctx.strokeStyle = tint; ctx.lineWidth = 3; ctx.globalAlpha = 0.8;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(w - 8 - k * 7, 70); ctx.bezierCurveTo(w + 6 - k * 9, 150, w - 34 - k * 4, 200, w - 10 - k * 8, 262); ctx.stroke(); }
      ctx.globalAlpha = 1;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) { ctx.fillStyle = (i + j) % 4 === 3 ? '#e8e0c8' : '#c22a22'; ctx.fillRect(10 + i * 12.4, 270 + j * 14, 8, 8); }
      ctx.fillStyle = '#8a1a14'; ctx.fillRect(34, 218, 60, 4); ctx.fillStyle = '#6a120e'; ctx.fillRect(44, 228, 40, 3);
      disc(22, 205, 6, '#bdb8a8'); disc(w - 24, 208, 5, '#bdb8a8');
    });
    dart('DART1', '#3fbf5a'); dart('DART2', '#39a8c8');

    // ---- baner pod sufitem: czarny, z czerwono-zieloną abstrakcyjną grafiką ----
    reg('BANNER', (w, h) => {
      ctx.fillStyle = '#080808'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        const x = w * 0.30 + R() * w * 0.45, y = h * 0.78, hh = 30 + R() * 60, ww = 10 + R() * 22;
        ctx.fillStyle = ['rgba(226,40,28,0.85)', 'rgba(255,120,30,0.7)', 'rgba(60,190,80,0.75)', 'rgba(170,20,20,0.8)'][i % 4];
        ctx.beginPath(); ctx.moveTo(x - ww, y); ctx.bezierCurveTo(x - ww, y - hh * 0.5, x - 3, y - hh * 0.7, x + (R() - 0.5) * 14, y - hh);
        ctx.bezierCurveTo(x + 3, y - hh * 0.6, x + ww, y - hh * 0.4, x + ww, y); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(40,150,70,0.9)'; ctx.fillRect(w * 0.06, h * 0.20, w * 0.14, h * 0.5);
      ctx.fillStyle = '#e9e4d4';
      let x = w * 0.30; for (let i = 0; i < 9; i++) { const ww = 10 + R() * 26; ctx.fillRect(x, h * 0.84, ww, 7); x += ww + 6; }
    });
    reg('EXIT', (w, h) => { ctx.fillStyle = '#18a44a'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#f4fff4'; ctx.fillRect(8, 7, 14, 18); poly([[30, 16], [46, 16], [46, 10], [58, 16], [46, 22], [46, 16]], '#f4fff4'); ctx.fillRect(30, 14, 18, 4); });
    reg('SIGN', (w, h) => { ctx.fillStyle = '#0c0c0c'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#cfc8b4'; for (let i = 0; i < 4; i++) ctx.fillRect(8 + (i % 2) * 4, 10 + i * 11, 40 - i * 5, 4); });
    reg('FOOS', (w, h) => {
      ctx.fillStyle = '#2f9a52'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#eef6ea'; ctx.lineWidth = 2; ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.beginPath(); ctx.moveTo(4, h / 2); ctx.lineTo(w - 4, h / 2); ctx.stroke(); ctx.beginPath(); ctx.arc(w / 2, h / 2, 12, 0, 2 * PI); ctx.stroke();
      ctx.strokeRect(w * 0.25, 4, w * 0.5, 18); ctx.strokeRect(w * 0.25, h - 22, w * 0.5, 18);
    });

    // ---- tablice z ogłoszeniami i cennik ----
    reg('BOARD2', (w, h) => {
      ctx.fillStyle = '#2c6a48'; ctx.fillRect(0, 0, w, h);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) {
        const x = 10 + i * 66 + R() * 5, y = 8 + j * 61 + R() * 4;
        ctx.fillStyle = '#ecebe2'; ctx.fillRect(x, y, 56, 52);
        ctx.fillStyle = 'rgba(50,50,60,0.55)'; for (let k = 0; k < 6; k++) ctx.fillRect(x + 5, y + 7 + k * 7, 26 + R() * 20, 2);
      }
    });
    reg('PRICE', (w, h) => {
      ctx.fillStyle = '#1a1412'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#d0a03a'; ctx.fillRect(18, 14, w - 36, 12);
      for (let k = 0; k < 9; k++) { ctx.fillStyle = '#d8d0bc'; ctx.fillRect(14, 42 + k * 16, 60 + R() * 30, 4); ctx.fillStyle = '#e8b84a'; ctx.fillRect(w - 44, 42 + k * 16, 30, 4); }
    });

    // ---- plakaty (własne, abstrakcyjne kompozycje) ----
    const PAL = [['#b01c1c', '#f0e2c0', '#161616'], ['#1b3f86', '#e8eef6', '#f0b030'], ['#d9731c', '#2a1a12', '#f6e6c4'], ['#1d7a4a', '#f2efe0', '#101010'], ['#e2b62a', '#1c1c1c', '#b02020'], ['#5a2a6a', '#f0e6d2', '#e0a030'], ['#141414', '#e8e2d2', '#c8161a']];
    for (let i = 0; i < 7; i++) reg('P' + i, (w, h) => {
      const p = PAL[i];
      ctx.fillStyle = p[0]; ctx.fillRect(0, 0, w, h);
      if (i % 3 === 0) { disc(w / 2, h * 0.40, w * 0.30, p[1]); disc(w / 2 + 8, h * 0.37, w * 0.11, p[2]); }
      else if (i % 3 === 1) { for (let k = 0; k < 5; k++) for (let j = 0; j <= k; j++) disc(w / 2 + (j - k / 2) * 19, h * 0.20 + k * 17, 8, (k + j) % 2 ? p[1] : p[2]); }
      else { poly([[0, h * 0.62], [w, h * 0.30], [w, h * 0.48], [0, h * 0.80]], p[1]); disc(w * 0.30, h * 0.30, w * 0.14, p[2]); }
      ctx.fillStyle = p[1]; ctx.fillRect(w * 0.12, h * 0.80, w * 0.76, 7); ctx.fillRect(w * 0.22, h * 0.87, w * 0.56, 4);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    });
    // ---- czarno-białe zdjęcia w ramkach ----
    for (let i = 0; i < 8; i++) reg('PH' + i, (w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h), a = 120 + ((R() * 80) | 0), b = 40 + ((R() * 50) | 0);
      g.addColorStop(0, 'rgb(' + a + ',' + a + ',' + (a - 8) + ')'); g.addColorStop(1, 'rgb(' + b + ',' + b + ',' + b + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(20,20,20,0.75)';
      ctx.beginPath(); ctx.ellipse(w * (0.35 + R() * 0.3), h * 0.42, w * 0.13, h * 0.16, 0, 0, 2 * PI); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * (0.35 + R() * 0.3), h * 0.95, w * 0.30, h * 0.34, 0, 0, 2 * PI); ctx.fill();
      ctx.fillStyle = 'rgba(236,236,228,0.55)'; ctx.fillRect(w * (0.05 + R() * 0.5), h * 0.70, w * 0.4, 3);
      ctx.strokeStyle = '#efece0'; ctx.lineWidth = 9; ctx.strokeRect(4.5, 4.5, w - 9, h - 9);
    });
    reg('EMBL', (w, h) => {
      ctx.fillStyle = '#0f5a3a'; ctx.fillRect(0, 0, w, h);
      disc(w / 2, h / 2, w * 0.48, '#efeada'); disc(w / 2, h / 2, w * 0.40, '#1d7a4a'); disc(w / 2, h / 2, w * 0.30, '#efeada');
      const pts = []; for (let k = 0; k < 10; k++) { const r = k % 2 ? w * 0.11 : w * 0.26, a = k * PI / 5 - PI / 2; pts.push([w / 2 + r * Math.cos(a), h / 2 + r * Math.sin(a)]); }
      poly(pts, '#c89a2e');
    });
    // ---- numery stołów: czarne koło, biała obwódka, biała cyfra ----
    for (let n = 1; n <= 12; n++) reg('N' + n, (w, h) => {
      ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f4f2ea'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.40, 0, 2 * PI); ctx.stroke();
      ctx.fillStyle = '#f7f5ee'; ctx.font = 'bold ' + (n > 9 ? 36 : 44) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(n), w / 2, h / 2 + 3);
    });
    return cv;
  }

  // płótno mapy światła podłogi – liczone na końcu z układu stołów i lamp
  const FLW = 576, FLH = Math.round(FLW * (Y1 - Y0) / (X1 - X0));
  const cvFL = canvas(FLW, FLH);

  const T = {
    carpet: mkTex(texCarpet(), { repeat: [(X1 - X0) / 0.8, (Y1 - Y0) / 0.8] }),
    tiles: mkTex(texTiles(), { repeat: [(X1 - X0) / 0.66, (Y1 - Y0) / 0.66] }),
    wood: mkTex(texWood(), { repeat: [1 / 1.4, 1 / 0.7] }),
    cloth: mkTex(texCloth(), { clamp: true }),
    louvre: mkTex(texLouvre(), { clamp: true }),
    cassette: mkTex(texCassette(), { clamp: true }),
    ceil: mkTex(texCeil(), { repeat: [(X1 - X0) / 0.6, (Y1 - Y0) / 0.6] }),
    atlas: mkTex(texAtlas(), { clamp: true }),
    env: texEnv(),
    floorLight: mkTex(cvFL, { clamp: true, aniso: 2 })
  };

  // ==========================================================================
  //  ŚWIATŁO WYPALANE: lista źródeł liczona z układu (lampy nad stołami, odbicie
  //  od sukna, okna, bar, kinkiety). Ściany, filary i sufit dostają je w kolorach
  //  wierzchołków, podłoga – w mapie światła z cieniami stołów.
  //  rodzaj: 0 = dookólne, 1 = lampa (świeci w dół), 2 = odbicie od sukna (w górę)
  // ==========================================================================
  const LIGHTS = [];
  function addLight(kind, x, y, z, hex, power, range) {
    const c = new THREE.Color(hex);
    LIGHTS.push({ k: kind, x: x, y: y, z: z, r: c.r * power, g: c.g * power, b: c.b * power, R2: range * range });
  }
  const AMB = [0.012, 0.013, 0.009];
  function lightAt(px, py, pz, nx, ny, nz, o) {
    let r = AMB[0], g = AMB[1], b = AMB[2];
    for (let i = 0; i < LIGHTS.length; i++) {
      const L = LIGHTS[i], dx = L.x - px, dy = L.y - py, dz = L.z - pz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= L.R2) continue;
      const d = Math.sqrt(d2) + 1e-4;
      const ndl = (nx * dx + ny * dy + nz * dz) / d * 0.85 + 0.15;
      if (ndl <= 0) continue;
      let e = 1;
      if (L.k === 1) { e = Math.min(1, Math.max(0, (dz / d - 0.30) / 0.45)); e = 0.03 + 0.55 * e * e * (3 - 2 * e); }   // raster lampy kieruje światło w dół
      else if (L.k === 2) { e = -dz / d; if (e <= 0) continue; e *= 0.35 + 0.65 * e; }
      const f = 1 - d2 / L.R2, w = ndl * e * f * f / (d2 + 0.4);
      r += L.r * w; g += L.g * w; b += L.b * w;
    }
    o[0] = r; o[1] = g; o[2] = b;
  }
  function bakeGeo(g) {
    const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), o = [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      lightAt(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), o);
      col[i * 3] = o[0]; col[i * 3 + 1] = o[1]; col[i * 3 + 2] = o[2];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }

  // ==========================================================================
  //  MATERIAŁY
  // ==========================================================================
  const lam = o => track(new THREE.MeshLambertMaterial(Object.assign({ fog: false }, o)));
  const std = o => track(new THREE.MeshStandardMaterial(Object.assign({ fog: false, envMap: T.env }, o)));
  const bas = o => track(new THREE.MeshBasicMaterial(Object.assign({ fog: false }, o)));
  const bak = o => { const m = bas(Object.assign({ vertexColors: true }, o)); m.userData.bake = true; return m; };   // światło wypalone w wierzchołkach
  const FL_MAX = 1.3, FL_ALB = 0.45;                                  // irradiancja odpowiadająca bieli mapy światła podłogi
  // podłoga: przyciemnione albedo (światła gry rozjaśniają ją słabiej), za to mocniejsza mapa światła
  const flo = o => { const m = lam(Object.assign({ vertexColors: true, lightMap: T.floorLight, lightMapIntensity: PI * FL_MAX / FL_ALB }, o)); m.color.setRGB(FL_ALB, FL_ALB, FL_ALB); return m; };
  const top = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
  const MAT = {
    floor: flo({ map: T.carpet }),
    floorTop: flo(Object.assign({ map: T.carpet }, top)),
    tiles: flo(Object.assign({ map: T.tiles }, top)),
    ceiling: bak({ map: T.ceil }),
    green: bak({ color: 0x46963c }),
    greenBeam: bak({ color: 0x3c8434 }),
    wallBrown: bak({ color: 0x9a5028 }),
    wallRed: bak({ color: 0xc2241c }),
    wallOrange: bak({ color: 0xf0a030 }),
    wallCream: bak({ color: 0xe6d6a6 }),
    wallDark: bak({ color: 0x4a2a22 }),
    panel: bak({ map: T.wood, color: 0xb89888 }),
    woodBake: bak({ map: T.wood, color: 0xd8b8a8 }),
    frameWhite: lam({ color: 0xd8d2c0, emissive: 0x6a5850, emissiveIntensity: 0.55 }),
    print: bak({ map: T.atlas }),
    glow: bas({ map: T.atlas }),
    glowHi: bas({ map: T.atlas }),
    glowDim: bas({ map: T.atlas, color: 0x2c3442 }),
    curtain: bak({ color: 0xc8482c }),
    glowBar: bas({ map: T.atlas, color: 0xc8b8a0 }),
    numbers: bas({ map: T.atlas, color: 0xc8c8c8 }),
    woodFurn: lam({ map: T.wood, color: 0xc4a490 }),
    railWood: std({ map: T.wood, color: 0xe8b8a0, emissive: 0xffe0c0, emissiveMap: T.wood, emissiveIntensity: 0.70, roughness: 0.26, metalness: 0, envMapIntensity: 0.9 }),
    apronWood: std({ map: T.wood, color: 0x6a5048, emissive: 0xffffff, emissiveMap: T.wood, emissiveIntensity: 0.06, roughness: 0.36, metalness: 0, envMapIntensity: 0.95 }),
    casting: std({ color: 0x6e4a30, emissive: 0x2a180c, roughness: 0.34, metalness: 0.6, envMapIntensity: 1.0 }),
    brass: std({ color: 0xd6a548, roughness: 0.26, metalness: 1, envMapIntensity: 1.2 }),
    chrome: std({ color: 0xd4d6da, roughness: 0.22, metalness: 1, envMapIntensity: 1.2 }),
    cloth: lam({ color: 0x000000, emissive: 0xffffff, emissiveMap: T.cloth, emissiveIntensity: 0.80 }),
    cushion: lam({ color: 0x000000, emissive: 0x178a50, emissiveIntensity: 0.62 }),
    hole: bas({ color: 0x030303, side: THREE.DoubleSide }),
    dark: lam({ color: 0x15110f }),
    black: bas({ color: 0x060606 }),
    pearl: lam({ color: 0xf4eedc, emissive: 0x6a6456 }),
    lampBody: lam({ color: 0xf0f0ec, emissive: 0xc8ccd0, emissiveIntensity: 0.35 }),
    louvre: bas({ map: T.louvre }),
    frameDark: lam({ color: 0x2c1b14, emissive: 0x0a0604 }),
    frameRed: lam({ color: 0x9a1c1c, emissive: 0x1c0404 }),
    frameGold: lam({ color: 0xc79a3c, emissive: 0x2a1c06 }),
    leather: std({ color: 0x6e3a20, roughness: 0.50, metalness: 0, envMapIntensity: 0.8 }),
    leatherTan: std({ color: 0xc9a377, roughness: 0.62, metalness: 0, envMapIntensity: 0.6 }),
    leatherBlack: std({ color: 0x1c1816, roughness: 0.42, metalness: 0, envMapIntensity: 1.0 }),
    leatherGreen: std({ color: 0x1e5a3c, roughness: 0.48, metalness: 0, envMapIntensity: 0.9 }),
    acWhite: lam({ color: 0xe9e8e2, emissive: 0x2a2924 }),
    acTex: lam({ map: T.cassette, emissive: 0x2a2924 }),
    radiator: lam({ color: 0xcdbb98, emissive: 0x1c1810 }),
    sconce: bas({ color: 0xffd58a }),
    tray: bas({ color: 0xf2d28a }),
    barTop: std({ color: 0x241a16, roughness: 0.3, metalness: 0, envMapIntensity: 0.9 }),
    foos: lam({ color: 0x6a6458, emissive: 0x0c0b09 }),
    cueLight: lam({ color: 0xdcbd8c, emissive: 0x2a2012 }),
    cueDark: lam({ color: 0x2c1712 }),
    metalGrey: lam({ color: 0x8c8c88 }),
    ball: std({ color: 0xffffff, roughness: 0.12, metalness: 0, envMapIntensity: 1.0, emissive: 0x2a2a2a }),
    ballShadow: bas({ color: 0x06381f }),
    chalk: lam({ color: 0x2a6fc0, emissive: 0x0a2040 })
  };
  MAT.glowHi.color.setRGB(1.7, 1.7, 1.7);
  MAT.louvre.color.setRGB(1.45, 1.38, 1.12);
  MAT.sconce.color.setRGB(2.2, 1.6, 0.8);

  // ==========================================================================
  //  POMOCNICZE: geometria
  // ==========================================================================
  // zbiornik geometrii grupowanych wg materiału -> jedna siatka na materiał
  function Batch() { this.b = {}; }
  Batch.prototype.add = function (mat, g) {
    if (!MAT[mat]) throw new Error('sala.js: brak materiału ' + mat);
    (this.b[mat] || (this.b[mat] = [])).push(g);
    if (this.rec && REC) recGeo(g);          // obrys obiektu planu (patrz „plan”)
    return g;
  };
  function merge(list) {
    let nv = 0, ni = 0;
    for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const col = list.some(g => g.attributes.color) ? new Float32Array(nv * 3).fill(1) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const g of list) {
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = p.count;
      pos.set(p.array.subarray(0, c * 3), vo * 3);
      if (n) nor.set(n.array.subarray(0, c * 3), vo * 3);
      if (u) uv.set(u.array.subarray(0, c * 2), vo * 2);
      if (col && g.attributes.color) col.set(g.attributes.color.array.subarray(0, c * 3), vo * 3);
      if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io++] = a[i] + vo; }
      else for (let i = 0; i < c; i++) idx[io++] = vo + i;
      vo += c;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return track(out);
  }
  Batch.prototype.geoms = function () { const o = {}; for (const k in this.b) o[k] = merge(this.b[k]); return o; };
  Batch.prototype.meshes = function (parent, name, shadow) {
    const gs = this.geoms();
    for (const k in gs) {
      if (MAT[k].userData.bake) bakeGeo(gs[k]);
      const m = new THREE.Mesh(gs[k], MAT[k]);
      m.name = (name || 'sala') + ':' + k; m.matrixAutoUpdate = false; m.receiveShadow = !!shadow;
      parent.add(m);
    }
  };
  Batch.prototype.instanced = function (parent, name, mats) {
    const gs = this.geoms();
    for (const k in gs) {
      const m = track(new THREE.InstancedMesh(gs[k], MAT[k], mats.length));
      for (let i = 0; i < mats.length; i++) m.setMatrixAt(i, mats[i]);
      m.instanceMatrix.needsUpdate = true;
      m.name = name + ':' + k; m.frustumCulled = false; m.matrixAutoUpdate = false;
      parent.add(m);
    }
  };
  const mTmp = new THREE.Matrix4(), mRot = new THREE.Matrix4();
  function place(x, y, z, rz) { return new THREE.Matrix4().makeTranslation(x, y, z).multiply(mRot.makeRotationZ(rz || 0)); }
  function xf(g, m) { g.applyMatrix4(m); return g; }

  function box(w, d, h, x, y, zc) { const g = new THREE.BoxGeometry(w, d, h); g.translate(x || 0, y || 0, zc || 0); return g; }
  function boxB(w, d, h, x, y, z0) { return box(w, d, h, x, y, z0 + h / 2); }
  function cyl(rt, rb, h, seg, x, y, z0, open) { const g = new THREE.CylinderGeometry(rt, rb, h, seg || 12, 1, !!open); g.rotateX(PI / 2); g.translate(x || 0, y || 0, (z0 || 0) + h / 2); return g; }
  function quadGeo(p0, p1, p2, p3, uv) {      // wierzchołki przeciwnie do ruchu wskazówek zegara, patrząc od przodu
    const g = new THREE.BufferGeometry();
    const n = new V3().subVectors(p1, p0).cross(new V3().subVectors(p3, p0)).normalize();
    uv = uv || [0, 0, 1, 1];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z]), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]]), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    return g;
  }
  // pionowy prostokąt o normalnej (cos phi, sin phi, 0)
  function vquad(cx, cy, z0, z1, phi, w, uv) {
    const rx = -Math.sin(phi) * w / 2, ry = Math.cos(phi) * w / 2;
    return quadGeo(new V3(cx - rx, cy - ry, z0), new V3(cx + rx, cy + ry, z0), new V3(cx + rx, cy + ry, z1), new V3(cx - rx, cy - ry, z1), uv);
  }
  // poziomy prostokąt zwrócony w górę lub w dół
  function hquad(cx, cy, z, w, d, up, uv) {
    const a = w / 2, b = d / 2;
    return up
      ? quadGeo(new V3(cx - a, cy - b, z), new V3(cx + a, cy - b, z), new V3(cx + a, cy + b, z), new V3(cx - a, cy + b, z), uv)
      : quadGeo(new V3(cx - a, cy + b, z), new V3(cx + a, cy + b, z), new V3(cx + a, cy - b, z), new V3(cx - a, cy - b, z), uv);
  }
  // bryła wypukła z listy ścian; normalne płaskie, orientacja na zewnątrz
  function convex(pts, faces) {
    const c = [0, 0, 0];
    pts.forEach(p => { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; });
    const pos = [], nor = [], uv = [];
    for (const f of faces) {
      const a = pts[f[0]], b = pts[f[1]], d = pts[f[2]];
      let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]);
      let ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
      let nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const flip = (nx * (a[0] - c[0]) + ny * (a[1] - c[1]) + nz * (a[2] - c[2])) < 0;
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      for (let i = 1; i < f.length - 1; i++) {
        const tri = flip ? [f[0], f[i + 1], f[i]] : [f[0], f[i], f[i + 1]];
        for (const k of tri) { pos.push(pts[k][0], pts[k][1], pts[k][2]); nor.push(nx, ny, nz); uv.push(0, 0); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    return g;
  }
  const FACES6 = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  // ostrosłup ścięty: prostokąt dolny (z0) i górny (z1)
  function taper(x0, x1, y0, y1, z0, X0t, X1t, Y0t, Y1t, z1) {
    return convex([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [X0t, Y0t, z1], [X1t, Y0t, z1], [X1t, Y1t, z1], [X0t, Y1t, z1]], FACES6);
  }
  // współrzędne tekstury z wymiarów w metrach (rzut wg dominującej osi normalnej)
  function worldUV(g, s) {
    s = s || 1;
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (az >= ax && az >= ay) uv.setXY(i, p.getX(i) * s, p.getY(i) * s);
      else if (ax >= ay) uv.setXY(i, p.getY(i) * s, p.getZ(i) * s);
      else uv.setXY(i, p.getX(i) * s, p.getZ(i) * s);
    }
    return g;
  }
  // współrzędne dla tynku: v = wysokość w sali (gradient), u = wzdłuż ściany
  function plasterUV(g) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getY(i)) / 2.5, (p.getZ(i) - F) / H);
    return g;
  }
  // wygładzanie normalnych z progiem kąta (dla brył wytłaczanych)
  function smooth(g, deg) {
    if (g.index) { const t = g.toNonIndexed(); g.dispose(); g = t; }
    g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, cosT = Math.cos((deg || 40) * PI / 180);
    const map = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 2e4) + '_' + Math.round(p.getY(i) * 2e4) + '_' + Math.round(p.getZ(i) * 2e4);
      const a = map.get(k); if (a) a.push(i); else map.set(k, [i]);
    }
    const src = n.array.slice(), out = n.array;
    map.forEach(list => {
      if (list.length < 2) return;
      for (const i of list) {
        let sx = 0, sy = 0, sz = 0;
        const ix = src[i * 3], iy = src[i * 3 + 1], iz = src[i * 3 + 2];
        for (const j of list) {
          const jx = src[j * 3], jy = src[j * 3 + 1], jz = src[j * 3 + 2];
          if (ix * jx + iy * jy + iz * jz >= cosT) { sx += jx; sy += jy; sz += jz; }
        }
        const l = Math.hypot(sx, sy, sz) || 1;
        out[i * 3] = sx / l; out[i * 3 + 1] = sy / l; out[i * 3 + 2] = sz / l;
      }
    });
    return g;
  }
  // odwraca trójkąty, jeśli nawinięcie nie zgadza się z normalnymi wierzchołków
  function orient(g) {
    const p = g.attributes.position, n = g.attributes.normal, ix = g.index;
    if (!ix) return g;
    const a = new V3(), b = new V3(), c = new V3(), fn = new V3(), vn = new V3();
    let s = 0;
    for (let i = 0; i < ix.count; i += 3) {
      a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2));
      fn.subVectors(b, a).cross(c.sub(a));
      vn.fromBufferAttribute(n, ix.getX(i));
      s += fn.dot(vn);
    }
    if (s < 0) { const arr = ix.array; for (let i = 0; i < arr.length; i += 3) { const t = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = t; } }
    return g;
  }
  // zaokrąglony prostokąt (Shape albo Path)
  function rr(s, A, B, r) {
    s.moveTo(-A + r, -B); s.lineTo(A - r, -B); s.absarc(A - r, -B + r, r, -PI / 2, 0, false);
    s.lineTo(A, B - r); s.absarc(A - r, B - r, r, 0, PI / 2, false);
    s.lineTo(-A + r, B); s.absarc(-A + r, B - r, r, PI / 2, PI, false);
    s.lineTo(-A, -B + r); s.absarc(-A + r, -B + r, r, PI, 1.5 * PI, false);
    return s;
  }
  // wytłoczenie kształtu w osi Z z opcjonalną fazą
  function extrudeZ(shape, z0, z1, bev, cs) {
    const o = { depth: z1 - z0 - 2 * (bev || 0), bevelEnabled: !!bev, curveSegments: cs || 5, steps: 1 };
    if (bev) { o.bevelThickness = bev; o.bevelSize = bev; o.bevelOffset = -bev; o.bevelSegments = 1; }
    const g = new THREE.ExtrudeGeometry(shape, o);
    g.translate(0, 0, z0 + (bev || 0));
    return g;
  }
  // bryła obrotowa wokół osi Z z profilu [promień, wysokość]
  function lathe(profile, seg, phi0, phiLen) {
    const pts = profile.map(p => new THREE.Vector2(p[0], p[1]));
    const g = new THREE.LatheGeometry(pts, seg || 16, phi0 || 0, phiLen === undefined ? 2 * PI : phiLen);
    g.rotateX(PI / 2);
    return orient(g);
  }
  // prostopadłościan z zaokrąglonymi narożami w rzucie i fazą (poduchy, blaty)
  function rbox(w, d, h, r, bev, x, y, z0) {
    const g = smooth(extrudeZ(rr(new THREE.Shape(), w / 2, d / 2, r), 0, h, bev, 3), 40);
    g.translate(x || 0, y || 0, z0 || 0);
    return g;
  }

  // --- „ściana” jako płaszczyzna odniesienia: at(u, off) -> punkt odsunięty o off od lica ---
  function mkFace(axis, coord, sign) {
    return {
      phi: axis === 'x' ? (sign > 0 ? 0 : PI) : (sign > 0 ? PI / 2 : -PI / 2),
      at: (u, off) => axis === 'x' ? [coord + sign * (off || 0), u] : [u, coord + sign * (off || 0)]
    };
  }
  function fQuad(B, mat, f, u, z0, z1, w, off, uv) { const p = f.at(u, off); return B.add(mat, vquad(p[0], p[1], z0, z1, f.phi, w, uv)); }
  function fBox(B, mat, f, u, z0, z1, w, depth, off, wood) {
    const p = f.at(u, (off || 0) + depth / 2), g = new THREE.BoxGeometry(w, depth, z1 - z0);
    g.rotateZ(f.phi - PI / 2); g.translate(p[0], p[1], (z0 + z1) / 2);
    if (wood) worldUV(g);
    return B.add(mat, g);
  }
  function fFrame(B, mat, f, u, z0, z1, w, t, depth, off) {
    fBox(B, mat, f, u, z1 - t, z1, w, depth, off); fBox(B, mat, f, u, z0, z0 + t, w, depth, off);
    fBox(B, mat, f, u - (w - t) / 2, z0 + t, z1 - t, t, depth, off); fBox(B, mat, f, u + (w - t) / 2, z0 + t, z1 - t, t, depth, off);
  }
  function poster(B, f, u, zc, w, h, name, frameMat, lit) {
    fFrame(B, frameMat || 'frameDark', f, u, zc - h / 2 - 0.022, zc + h / 2 + 0.022, w + 0.044, 0.03, 0.022, 0.003);
    fQuad(B, lit ? 'glow' : 'print', f, u, zc - h / 2, zc + h / 2, w, 0.011, uvOf(name));
  }
  // pofałdowana zasłona wzdłuż ściany
  function fCurtain(B, mat, f, u0, u1, z0, z1, off, amp) {
    const n = Math.max(8, Math.round((u1 - u0) / 0.06)), pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const u = u0 + (u1 - u0) * i / n, o = off + amp * (0.5 + 0.5 * Math.sin(i * 1.75)) + amp * 0.35 * Math.sin(i * 0.63 + 1);
      const p = f.at(u, o);
      pos.push(p[0], p[1], z0, p[0], p[1], z1);
      uv.push(i / n * (u1 - u0) / 0.55, 0, i / n * (u1 - u0) / 0.55, 1);
      if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // normalne mają patrzeć do wnętrza sali
    const nx = Math.cos(f.phi), ny = Math.sin(f.phi), na = g.attributes.normal;
    if (na.getX(0) * nx + na.getY(0) * ny < 0) {
      const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
      g.computeVertexNormals();
    }
    return B.add(mat, g);
  }
  // ==========================================================================
  //  MODEL STOŁU (9 stóp) – jeden model, powielany instancjami
  // ==========================================================================
  const TB = (function () {
    const L = 2.54, W = 1.27, cw = 0.05, rw = 0.13;
    const a = L / 2 + cw, b = W / 2 + cw;          // wewnętrzna krawędź ramy
    const A = a + rw, Bo = b + rw;                 // zewnętrzny obrys
    return { L, W, cw, rw, a, b, A, Bo, rc: 0.11, zr: 0.040, rn: 0.078, rs: 0.068, so: 0.022, AP: 0.30, INS: 0.05 };
  })();

  function tableBatch() {
    const B = new Batch();
    const { L, W, a, b, A, Bo, rc, zr, rn, rs, so, AP, INS } = TB;
    const tau = Math.atan(INS / AP);

    // obrys wewnętrzny ramy z wycięciami łuz
    function innerPath(rN, rS) {
      const xs = Math.sqrt(rS * rS - so * so), ph = Math.asin(so / rS), h = new THREE.Path();
      h.moveTo(-a + rN, -b);
      h.lineTo(-xs, -b); h.absarc(0, -b - so, rS, PI - ph, 2 * PI + ph, false);
      h.lineTo(a - rN, -b); h.absarc(a, -b, rN, PI, 2.5 * PI, false);
      h.lineTo(a, b - rN); h.absarc(a, b, rN, -PI / 2, PI, false);
      h.lineTo(xs, b); h.absarc(0, b + so, rS, -ph, PI + ph, false);
      h.lineTo(-a + rN, b); h.absarc(-a, b, rN, 0, 1.5 * PI, false);
      h.lineTo(-a, -b + rN); h.absarc(-a, -b, rN, PI / 2, 2 * PI, false);
      return h;
    }
    // rama drewniana
    const sh = rr(new THREE.Shape(), A - 0.004, Bo - 0.004, rc - 0.004);
    sh.holes.push(innerPath(rn + 0.004, rs + 0.004));
    B.add('railWood', smooth(extrudeZ(sh, 0, zr, 0.003, 5), 40));
    // mosiężne narożniki przy łuzach
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const e = 0.235, o = 0.003, pts = [];
      const P = (x, y) => pts.push(new THREE.Vector2(sx * x, sy * y));
      P(a - e, Bo + o); P(A - rc, Bo + o);
      for (let i = 1; i <= 8; i++) { const t = PI / 2 * (1 - i / 8); P(A - rc + (rc + o) * Math.cos(t), Bo - rc + (rc + o) * Math.sin(t)); }
      P(A + o, b - e); P(a - 0.0015, b - e);
      for (let i = 0; i <= 14; i++) {
        const t = -PI / 2 + 1.5 * PI * i / 14;
        let x = a + rn * Math.cos(t), y = b + rn * Math.sin(t);
        if (i === 0) x = a - 0.0015; if (i === 14) y = b - 0.0015;
        P(x, y);
      }
      P(a - e, b - 0.0015);
      B.add('casting', smooth(extrudeZ(new THREE.Shape(pts), -0.016, zr + 0.006, 0.002, 4), 40));
      // czarna wkładka łuzy narożnej
      B.add('hole', xf(new THREE.CircleGeometry(rn + 0.003, 20), mTmp.makeTranslation(sx * a, sy * b, 0.002)));
      B.add('hole', arcWall(sx * a, sy * b, rn - 0.004, -PI / 2, PI, sx, sy));
    }
    // mosiężne okucia łuz środkowych
    for (const sy of [-1, 1]) {
      const e = 0.17, o = 0.003, ph = Math.asin(so / rs), pts = [];
      const P = (x, y) => pts.push(new THREE.Vector2(x, sy * y));
      P(-e, Bo + o); P(e, Bo + o); P(e, b - 0.0015);
      for (let i = 0; i <= 12; i++) {
        const t = -ph + (PI + 2 * ph) * i / 12;
        let y = b + so + rs * Math.sin(t);
        if (i === 0 || i === 12) y = b - 0.0015;
        P(rs * Math.cos(t), y);
      }
      P(-e, b - 0.0015);
      B.add('casting', smooth(extrudeZ(new THREE.Shape(pts), -0.016, zr + 0.006, 0.002, 4), 40));
      B.add('hole', xf(new THREE.CircleGeometry(rs + 0.003, 20), mTmp.makeTranslation(0, sy * (b + so), 0.002)));
      B.add('hole', arcWall(0, sy * (b + so), rs - 0.004, -ph, PI + ph, 1, sy));
    }
    function arcWall(cx, cy, r, a0, a1, sx, sy) {
      const n = 14, pos = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const t = a0 + (a1 - a0) * i / n, x = cx + sx * r * Math.cos(t), y = cy + sy * r * Math.sin(t);
        pos.push(x, y, 0.002, x, y, zr + 0.0078);
        if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    // bandy (sukno)
    function cushion(n0, n1, b0, b1) {
      const dx = b0[0] + b1[0] - n0[0] - n1[0], dy = b0[1] + b1[1] - n0[1] - n1[1], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, k = 0.018;
      const pts = [[n0[0], n0[1], 0.037], [n1[0], n1[1], 0.037], [b1[0], b1[1], zr], [b0[0], b0[1], zr],
        [n0[0] + ux * k, n0[1] + uy * k, 0], [n1[0] + ux * k, n1[1] + uy * k, 0], [b1[0], b1[1], 0], [b0[0], b0[1], 0]];
      return convex(pts, [[0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [3, 0, 4, 7]]);
    }
    const xsB = Math.sqrt(rs * rs - so * so);
    for (const sy of [-1, 1]) for (const sx of [-1, 1]) {
      B.add('cushion', cushion([sx * (L / 2 - 0.085), sy * W / 2], [sx * 0.074, sy * W / 2], [sx * (a - rn - 0.014), sy * b], [sx * (xsB + 0.006), sy * b]));
    }
    for (const sx of [-1, 1]) {
      B.add('cushion', cushion([sx * L / 2, -(W / 2 - 0.085)], [sx * L / 2, W / 2 - 0.085], [sx * a, -(b - rn - 0.014)], [sx * a, b - rn - 0.014]));
    }
    // sukno
    B.add('cloth', hquad(0, 0, 0, 2 * a, 2 * b, true));
    // znaczniki na ramie
    const dia = (x, y) => B.add('pearl', xf(new THREE.CircleGeometry(0.0075, 8), mTmp.makeTranslation(x, y, zr + 0.0012)));
    for (const sy of [-1, 1]) for (const k of [1, 2, 3]) for (const sx of [-1, 1]) dia(sx * k * L / 8, sy * (b + 0.072));
    for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) dia(sx * (a + 0.072), k * W / 4);

    // skrzynia stołu – ściany pochylone do środka
    let ap = extrudeZ(rr(new THREE.Shape(), A - 0.010, Bo - 0.010, rc - 0.008), -AP, -0.006, 0, 5);
    const pp = ap.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const t = Math.min(1, Math.max(0, -pp.getZ(i) / AP)), ins = INS * t, x = pp.getX(i), y = pp.getY(i);
      pp.setXY(i, x - Math.sign(x) * Math.min(Math.abs(x), ins), y - Math.sign(y) * Math.min(Math.abs(y), ins));
    }
    B.add('apronWood', smooth(ap, 40));
    B.add('dark', smooth(extrudeZ(rr(new THREE.Shape(), A - 0.09, Bo - 0.09, 0.06), -AP - 0.035, -AP + 0.002, 0, 3), 40));
    // panele na szczytach skrzyni (zwrot bil i tabliczka)
    function endPanel(mat, sx, w, h, t, zc, push, yc) {
      const g = new THREE.BoxGeometry(t, w, h);
      g.rotateY(sx * tau);
      const xfce = (A - 0.010) - INS * (-zc / AP);
      g.translate(sx * (xfce + Math.cos(tau) * push), yc || 0, zc - Math.sin(tau) * push);
      return B.add(mat, g);
    }
    endPanel('casting', 1, 0.86, 0.165, 0.008, -0.165, 0.0005);
    endPanel('dark', 1, 0.82, 0.125, 0.008, -0.165, 0.003);
    endPanel('casting', 1, 0.014, 0.125, 0.008, -0.165, 0.005, 0.137);
    endPanel('casting', 1, 0.014, 0.125, 0.008, -0.165, 0.005, -0.137);
    endPanel('casting', -1, 0.24, 0.06, 0.006, -0.13, 0.001);
    // podstawa: ciemne panele z łukowym wycięciem na czterech bokach i stopki w narożach
    const arch = (half, leg, thick) => {
      const zT = -AP + 0.004, zB = F + 0.085, zA = -AP - 0.075, a2 = half - leg, s = new THREE.Shape();
      s.moveTo(-half, zT); s.lineTo(-half, zB); s.lineTo(-a2, zB);
      for (let i = 1; i < 12; i++) { const t = PI * i / 12; s.lineTo(-a2 * Math.cos(t), zB + (zA - zB) * Math.pow(Math.sin(t), 0.7)); }
      s.lineTo(a2, zB); s.lineTo(half, zB); s.lineTo(half, zT); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 1, steps: 1 });
      g.rotateX(PI / 2); g.translate(0, thick / 2, 0);
      return g;
    };
    for (const sy of [-1, 1]) { const g = arch(1.13, 0.17, 0.05); g.translate(0, sy * 0.63, 0); B.add('apronWood', worldUV(smooth(g, 40))); }
    for (const sx of [-1, 1]) { const g = arch(0.655, 0.15, 0.05); g.rotateZ(PI / 2); g.translate(sx * 1.105, 0, 0); B.add('apronWood', worldUV(smooth(g, 40))); }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      B.add('dark', cyl(0.013, 0.013, 0.075, 8, sx * 1.04, sy * 0.56, F + 0.012));
      B.add('dark', cyl(0.045, 0.060, 0.016, 16, sx * 1.04, sy * 0.56, F));
    }
    // trójkąt zawieszony pod stołem od strony zwrotu bil
    {
      const s = 0.31, hg = s * Math.sqrt(3) / 2, x = A - 0.20, yc = 0.28, zA = -AP - 0.045;
      B.add('dark', box(0.014, s, 0.028, x, yc, zA - hg + 0.014));
      for (const sg of [-1, 1]) {
        const g = new THREE.BoxGeometry(0.014, s, 0.028);
        g.rotateX(-sg * PI / 3); g.translate(x, yc + sg * s / 4, zA - hg / 2);
        B.add('dark', g);
      }
      B.add('dark', box(0.014, 0.014, 0.03, x, yc, zA + 0.012));
    }
    return B;
  }
  // krążek z numerem na pochylonym boku stołu, przy narożniku (czarne koło z białą obwódką)
  function numberDisc(n, side) {
    const { A, Bo, AP, INS } = TB, tau = Math.atan(INS / AP), zc = -0.150, r = 0.085;
    const g = new THREE.CircleGeometry(r, 26), uv = g.attributes.uv, a = uvOf('N' + ((((n - 1) % 12) + 12) % 12 + 1));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, a[0] + uv.getX(i) * (a[2] - a[0]), a[1] + uv.getY(i) * (a[3] - a[1]));
    g.rotateX(PI / 2 + tau);                         // przód w stronę −Y, pochylony w dół
    if (side > 0) g.rotateZ(PI);                     // druga strona stołu: przód w stronę +Y
    const yf = (Bo - 0.010) - INS * (-zc / AP);
    g.translate(-side * (A - 0.27), side * (yf + Math.cos(tau) * 0.004), zc - Math.sin(tau) * 0.004);
    return g;
  }

  // ==========================================================================
  //  LAMPY NAD STOŁAMI: n opraw w jednej linii (oś X), dół lampy na z=0.
  //  Oprawa o przekroju trapezu, kremowo-zielonkawa, od spodu świecący raster.
  // ==========================================================================
  function lampBatch(n, wires) {
    const B = new Batch(), Lf = 1.52, step = Lf + 0.02, x0 = -(n - 1) * step / 2, hC = C - LAMP_Z;
    for (let i = 0; i < n; i++) {
      const cx = x0 + i * step;
      B.add('lampBody', box(Lf, 0.31, 0.020, cx, 0, 0.010));
      B.add('lampBody', taper(cx - Lf / 2, cx + Lf / 2, -0.155, 0.155, 0.020, cx - Lf / 2 + 0.02, cx + Lf / 2 - 0.02, -0.07, 0.07, 0.082));
      B.add('louvre', hquad(cx, 0, -0.003, Lf - 0.05, 0.272, false));
      if (wires) for (const s of [-1, 1]) wires.add('metalGrey', cyl(0.004, 0.004, hC - 0.082, 5, cx + s * 0.52, 0, 0.082, true));
    }
    return B;
  }


  // ==========================================================================
  //  MEBLE – modele w układzie własnym: podstawa na z=0, przód w stronę +X
  // ==========================================================================
  Object.assign(MAT, {
    leatherBake: bak({ color: 0x8a4630 }),                 // skóra krzeseł przy stołach pokerowych (światło wypalone)
    feltPoker: lam({ color: 0x000000, emissive: 0xffffff, emissiveMap: T.cloth, emissiveIntensity: 0.60 }),
    shade: lam({ color: 0x2a2420, emissive: 0x0c0a08 }),   // klosze lamp wiszących
    czapa: bas({ vertexColors: true }),                       // wierzchy brył sięgających sufitu (widać je tylko na rzucie z góry)
    drzwi: bak({ color: 0xe6e2d8 }),                       // gładkie białe skrzydło drzwi
    drzwiRama: bak({ color: 0xf2efe8 }),
    wallWhite: bak({ color: 0xece8de }),                   // białe ściany przy barze
    barRed: bak({ color: 0xb02a22 }),                      // karmazynowa „brama” baru
    barFront: bak({ map: T.wood, color: 0x6a4a3c }),       // ciemne deski frontu lady
    barBlat: std({ color: 0x5a3520, roughness: 0.25, metalness: 0, envMapIntensity: 1.0 }),
    barGlow: bas({ color: 0xff3326 }),                     // świecący czerwony pas lady
    barTrim: bas({ color: 0xd9d2c4 }),
    barOczko: bas({ color: 0xffe6b8 }),
    pine: bak({ color: 0xe2b160 }),           // miodowa sosna blatów
    lawka: bak({ map: T.wood, color: 0xc4a48c }),          // ciemnobrązowe bejcowane drewno ławek
    poduszka: bak({ color: 0xb0a48a }),
    leatherCream: std({ color: 0xd9caa6, roughness: 0.5, metalness: 0, envMapIntensity: 0.6 }),                          // skrzydło zwykłych drzwi
    floorTop2: flo({ map: T.carpet, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })   // druga warstwa pól wykładziny
  });

  // sofa / fotel skórzany: szerokość wd wzdłuż Y
  function seatBatch(wd, mat) {
    const B = new Batch(), n = wd > 1.3 ? 2 : 1, cw = (wd - 0.36) / n;
    B.add('dark', boxB(0.78, wd - 0.06, 0.09, 0, 0, 0.0));
    B.add(mat, rbox(0.86, wd, 0.30, 0.08, 0.02, 0, 0, 0.09));
    for (let i = 0; i < n; i++) B.add(mat, rbox(0.60, cw - 0.02, 0.14, 0.07, 0.03, 0.11, (i - (n - 1) / 2) * cw, 0.37));
    B.add(mat, rbox(0.24, wd - 0.30, 0.50, 0.09, 0.03, -0.30, 0, 0.36));
    for (const s of [-1, 1]) B.add(mat, rbox(0.82, 0.18, 0.28, 0.08, 0.03, 0, s * (wd / 2 - 0.09), 0.36));
    return B;
  }
  // żeberkowy grzejnik: długość wzdłuż X
  function radiatorBatch() {
    const B = new Batch(), n = 13, L = 1.15;
    B.add('radiator', boxB(L, 0.06, 0.50, 0, 0, 0.04));
    for (let i = 0; i < n; i++) B.add('radiator', boxB(0.032, 0.13, 0.58, -L / 2 + (i + 0.5) * L / n, 0, 0));
    return B;
  }
  // drewniany stolik na czterech nogach: blat a × b, wysokość h
  // --- ławka z wysokim szczebelkowym oparciem (przód +X, długość wzdłuż Y) ---
  function lawkaBatch(dl) {
    const B = new Batch(), hy = dl / 2 - 0.035, n = 11;
    for (const s of [-1, 1]) {
      B.add('lawka', worldUV(boxB(0.46, 0.04, 0.62, 0, s * hy, 0)));
      B.add('lawka', worldUV(boxB(0.50, 0.07, 0.03, 0, s * hy, 0.62)));
      B.add('lawka', worldUV(boxB(0.05, 0.05, 0.36, -0.205, s * hy, 0.62)));
    }
    B.add('lawka', worldUV(boxB(0.42, dl - 0.1, 0.04, 0, 0, 0.41)));
    B.add('poduszka', boxB(0.40, dl - 0.14, 0.05, 0.01, 0, 0.45));
    B.add('lawka', worldUV(boxB(0.03, dl - 0.1, 0.09, 0.19, 0, 0.32)));
    B.add('lawka', worldUV(boxB(0.04, dl - 0.1, 0.09, -0.205, 0, 0.89)));
    B.add('lawka', worldUV(boxB(0.04, dl - 0.1, 0.07, -0.205, 0, 0.50)));
    for (let i = 0; i < n; i++) B.add('lawka', boxB(0.022, 0.065, 0.32, -0.205, -(dl - 0.3) / 2 + i * (dl - 0.3) / (n - 1), 0.57));
    return B;
  }
  // --- długi stół: sosnowy blat, ciemna rama i nogi (długość wzdłuż Y) ---
  function stolDlugiBatch(a, b) {
    const B = new Batch();
    B.add('pine', worldUV(boxB(a, b, 0.04, 0, 0, 0.71)));
    B.add('lawka', worldUV(boxB(a - 0.18, b - 0.24, 0.09, 0, 0, 0.62)));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) B.add('lawka', worldUV(boxB(0.07, 0.07, 0.71, sx * (a / 2 - 0.10), sy * (b / 2 - 0.13), 0)));
    return B;
  }
  function stolikBatch(a, b, h) {
    const B = new Batch();
    B.add('woodBake', worldUV(rbox(a, b, 0.04, 0.03, 0.006, 0, 0, h - 0.04)));
    B.add('woodBake', worldUV(boxB(a - 0.12, b - 0.12, 0.07, 0, 0, h - 0.11)));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) B.add('woodBake', worldUV(boxB(0.055, 0.055, h - 0.11, sx * (a / 2 - 0.07), sy * (b / 2 - 0.07), 0)));
    return B;
  }
  // stolik kawiarniany: kwadratowy blat na jednej nodze
  function kawiarnianyBatch(s) {
    const B = new Batch();
    B.add('woodBake', worldUV(rbox(s, s, 0.04, 0.05, 0.006, 0, 0, 0.72)));
    B.add('dark', cyl(0.035, 0.035, 0.70, 10, 0, 0, 0.02, true));
    B.add('dark', cyl(0.21, 0.24, 0.022, 18, 0, 0, 0));
    return B;
  }
  // automat do darta: szerokość 0,62 wzdłuż Y, głębokość 0,45
  function dartBatch(name) {
    const B = new Batch();
    B.add('dark', boxB(0.44, 0.62, 0.86, 0, 0, 0));
    B.add('tray', hquad(0.03, 0, 0.866, 0.38, 0.56, true));
    B.add('dark', boxB(0.30, 0.62, 1.30, -0.07, 0, 0.90));
    B.add('glow', vquad(0.083, 0, 0.92, 2.17, 0, 0.60, uvOf(name)));
    B.add('metalGrey', boxB(0.012, 0.16, 0.36, 0.222, 0, 0.30));
    return B;
  }
  // stół do piłkarzyków, dłuższą osią wzdłuż X; drazki = true: same drążki z rączkami (wystają poza obrys stołu)
  function foosBatch(drazki) {
    const B = new Batch();
    if (drazki) {
      for (let i = 0; i < 8; i++) {
        const xr = -0.56 + 0.16 * i, e = i % 2 ? 1 : -1;
        const rod = new THREE.CylinderGeometry(0.008, 0.008, 1.16, 6); rod.translate(xr, 0, 0.86); B.add('chrome', rod);
        const hnd = new THREE.CylinderGeometry(0.017, 0.017, 0.11, 8); hnd.translate(xr, e * 0.615, 0.86); B.add('dark', hnd);
      }
      return B;
    }
    B.add('foos', boxB(1.42, 0.76, 0.30, 0, 0, 0.60));
    B.add('cushion', hquad(0, 0, 0.903, 1.22, 0.66, true));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      B.add('dark', boxB(0.09, 0.09, 0.60, sx * 0.60, sy * 0.30, 0.03));
      B.add('dark', cyl(0.05, 0.06, 0.03, 10, sx * 0.60, sy * 0.30, 0));
    }
    for (const sx of [-1, 1]) B.add('dark', boxB(0.05, 0.60, 0.05, sx * 0.60, 0, 0.26));
    return B;
  }
  function stoolBatch() {                      // hoker barowy
    const B = new Batch();
    B.add('chrome', cyl(0.20, 0.215, 0.018, 20, 0, 0, 0));
    B.add('chrome', cyl(0.024, 0.024, 0.70, 10, 0, 0, 0.018, true));
    const ring = new THREE.TorusGeometry(0.15, 0.011, 6, 20); ring.translate(0, 0, 0.30); B.add('chrome', ring);
    for (let i = 0; i < 3; i++) { const g = box(0.14, 0.012, 0.012, 0.085, 0, 0.30); g.rotateZ(i * 2 * PI / 3); B.add('chrome', g); }
    B.add('leather', lathe([[0.165, 0.715], [0.178, 0.74], [0.176, 0.765], [0.16, 0.785], [0.12, 0.797], [0, 0.80]], 24));
    B.add('dark', cyl(0.15, 0.15, 0.012, 16, 0, 0, 0.706));
    return B;
  }
  function chairBatch() {                      // proste krzesło drewniane; obrys ±0,20
    const B = new Batch(), w = b => worldUV(b);
    B.add('woodBake', w(box(0.40, 0.40, 0.035, 0, 0, 0.455)));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) B.add('woodBake', w(boxB(0.035, 0.035, sx < 0 ? 0.90 : 0.44, sx * 0.18, sy * 0.18, 0)));
    B.add('woodBake', w(box(0.025, 0.36, 0.20, -0.18, 0, 0.78)));
    B.add('woodBake', w(box(0.022, 0.36, 0.05, -0.18, 0, 0.58)));
    return B;
  }
  const KRZ = { przod: 0.22, tyl: 0.23, bok: 0.22 };   // obrys krzesła tapicerowanego względem jego środka
  function pokerChairBatch() {                 // krzesło tapicerowane do stołów pokerowych
    const B = new Batch();
    B.add('leatherBake', rbox(0.44, 0.44, 0.09, 0.06, 0.02, 0, 0, 0.40));
    B.add('leatherBake', rbox(0.08, 0.42, 0.48, 0.035, 0.02, -0.19, 0, 0.47));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) B.add('woodBake', worldUV(boxB(0.04, 0.04, 0.40, sx * 0.17, sy * 0.17, 0)));
    return B;
  }
  // żetony i talia kart na suknie (z = poziom sukna)
  function pokerDrobiazgi(B, pts, z) {
    const kol = ['frameRed', 'pearl', 'chalk', 'dark', 'frameGold'];
    pts.forEach((p, i) => {
      if (p[2] === 'k') { const g = box(0.063, 0.088, 0.014, p[0], p[1], z + 0.007); B.add('pearl', g); return; }
      for (let k = 0; k < 3; k++) { const h = 0.012 + 0.008 * ((i + k * 2) % 4); B.add(kol[(i + k) % kol.length], cyl(0.02, 0.02, h, 8, p[0] + (k - 1) * 0.045, p[1] + (k % 2) * 0.03, z)); }
    });
  }
  // noga kolumnowa stołu pokerowego
  function pokerNoga(B, x, y) {
    const g = lathe([[0.30, 0], [0.30, 0.03], [0.13, 0.075], [0.085, 0.14], [0.085, 0.58], [0.15, 0.655]], 18); g.translate(x, y, 0);
    B.add('woodBake', worldUV(g));
  }
  // stół pokerowy okrągły (seg = 32) albo sześciokątny (seg = 6); r = promień blatu (dla sześciokąta: do naroża)
  function pokerRoundBatch(r, seg) {
    const B = new Batch(), zf = 0.757;
    let rim = lathe([[r - 0.13, zf - 0.004], [r - 0.112, zf + 0.022], [r - 0.06, zf + 0.034], [r - 0.014, zf + 0.020], [r, zf - 0.006], [r - 0.012, zf - 0.040], [r - 0.06, zf - 0.052]], seg);
    if (seg < 12) rim = smooth(rim, 40);
    B.add('leatherBlack', rim);
    const felt = new THREE.CircleGeometry(r - 0.118, seg), uv = felt.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * 0.52, uv.getY(i));   // środek tekstury sukna: jaśniej pośrodku
    if (seg < 12) felt.rotateZ(-PI / 2);       // naroża sześciokąta jak w obręczy
    felt.translate(0, 0, zf); B.add('feltPoker', felt);
    let body = new THREE.CylinderGeometry(r - 0.055, r - 0.10, 0.065, seg, 1, false); body.rotateX(PI / 2); body.translate(0, 0, zf - 0.085);
    if (seg < 12) body = smooth(body, 40);
    B.add('dark', body);
    pokerNoga(B, 0, 0);
    const q = r - 0.30;
    pokerDrobiazgi(B, [[q * 0.9, 0.05], [-q * 0.45, q * 0.78], [-q * 0.5, -q * 0.74], [q * 0.42, -q * 0.75], [0.02, 0.0, 'k']], zf);
    return B;
  }
  // stół pokerowy owalny: blat a × b z półokrągłymi końcami
  function pokerOvalBatch(a, b) {
    const B = new Batch(), zf = 0.757, A = a / 2, Bh = b / 2, e = 0.12;
    // obrys „stadionu”: dwa półokręgi połączone prostymi (punkty bez powtórzeń, żeby faza wytłoczenia była równa)
    const st = (a2, b2) => { const o = [], n = 12, cx = a2 - b2; for (let i = 0; i <= n; i++) { const t = -PI / 2 + PI * i / n; o.push(new THREE.Vector2(cx + b2 * Math.cos(t), b2 * Math.sin(t))); } for (let i = 0; i <= n; i++) { const t = PI / 2 + PI * i / n; o.push(new THREE.Vector2(-cx + b2 * Math.cos(t), b2 * Math.sin(t))); } return o; };
    const sh = new THREE.Shape(st(A, Bh)); sh.holes.push(new THREE.Path(st(A - e, Bh - e)));
    B.add('leatherBlack', smooth(extrudeZ(sh, zf - 0.05, zf + 0.034, 0.022, 7), 50));
    const felt = new THREE.ShapeGeometry(new THREE.Shape(st(A - e + 0.006, Bh - e + 0.006))), p = felt.attributes.position, uv = felt.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / a, 0.5 + p.getY(i) / b);
    felt.translate(0, 0, zf); B.add('feltPoker', felt);
    B.add('dark', smooth(extrudeZ(new THREE.Shape(st(A - 0.06, Bh - 0.06)), zf - 0.115, zf - 0.05, 0, 6), 50));
    for (const s of [-1, 1]) pokerNoga(B, s * (A - Bh) * 0.95, 0);
    pokerDrobiazgi(B, [[A * 0.55, Bh * 0.28], [-A * 0.5, -Bh * 0.25], [0.12, Bh * 0.42], [-0.15, -Bh * 0.42], [0, 0, 'k']], zf);
    return B;
  }
  // lampa wisząca z kloszem (r = promień klosza); dół klosza na z=0, linka do wysokości hw
  function pendantBatch(r, hw) {
    const B = new Batch();
    B.add('shade', cyl(r * 0.34, r, r * 0.62, 20, 0, 0, 0, true));
    { const t = new THREE.CircleGeometry(r * 0.34, 20); t.translate(0, 0, r * 0.62); B.add('shade', t); }
    const d = new THREE.CircleGeometry(r * 0.93, 20); d.rotateX(PI); d.translate(0, 0, 0.012); B.add('sconce', d);
    B.add('metalGrey', cyl(0.005, 0.005, hw - r * 0.62, 5, 0, 0, r * 0.62, true));
    return B;
  }

  // ==========================================================================
  //  BUDOWA SALI Z PLANU
  // ==========================================================================
  const group = new THREE.Group(); group.name = 'Sala';
  const ceilGroup = new THREE.Group(); ceilGroup.name = 'Sala:sufit'; group.add(ceilGroup);
  const lampGroup = new THREE.Group(); lampGroup.name = 'Sala:lampa-stolu-do-gry'; group.add(lampGroup);
  const R = new Batch();        // elementy stałe
  const FL = new Batch();       // podłoga (przyjmuje cienie)
  const CB = new Batch();       // sufit i wszystko, co na nim wisi
  R.rec = FL.rec = CB.rec = true;
  const shadows = [];           // miękkie cienie mebli na podłodze: [x, y, w, d, obrót, siła, rozmycie]
  const BLATY = [];             // blaty mebli zasłaniające światło lamp: {x, y, c, s, a, b, h}
  const BRYLY = [];             // bryły pełnej wysokości (filary, ścianki): {x, y, c, s, a, b}
  const LAMPY = [];             // co wisi pod sufitem: [x, y, promień] – klimatyzatory mają to omijać
  const PKT = {};               // miejsca świateł rzeczywistych
  const WZORY = {};             // wzorce modeli wklejanych wprost do siatki sali (jedna siatka na materiał = mało wywołań rysowania)

  const WN = mkFace('y', Y1, -1), WS = mkFace('y', Y0, 1), WE = mkFace('x', X1, -1), WW = mkFace('x', X0, 1);
  const SC = { N: WN, S: WS, E: WE, W: WW }, NORM = { N: [0, -1], S: [0, 1], E: [-1, 0], W: [1, 0] };
  const lim = sc => (sc === 'N' || sc === 'S') ? [X0, X1] : [Y0, Y1];
  const SRX = (X0 + X1) / 2, SRY = (Y0 + Y1) / 2;
  const WARM = 0xffdfa6;
  const WYSOKIE = { bar: 1, blok: 1, filar: 1, 'filar-kije': 1, kolumna: 1, dart: 1 };   // rodzaje zasłaniające ścianę

  // ---------- zapis tego, co zbudowano dla każdego obiektu planu ----------
  // Obrys geometrii jest mierzony we własnych osiach obiektu (środek i kąt z planu);
  // info.plan pozwala sprawdzić, czy sala zgadza się z planem.
  const ZB = [];
  const vRec = new V3();
  function recPt(x, y, z) {
    const r = REC, dx = x - r.x, dy = y - r.y, lx = dx * r.c + dy * r.s, ly = dy * r.c - dx * r.s, b = r.dod ? r.e : r.b;
    if (lx < b[0]) b[0] = lx; if (lx > b[1]) b[1] = lx; if (ly < b[2]) b[2] = ly; if (ly > b[3]) b[3] = ly; if (z < b[4]) b[4] = z; if (z > b[5]) b[5] = z;
    if (!r.dod) { const q = lx * lx + ly * ly; if (q > r.r2) r.r2 = q; r.n++; } else r.ne++;
  }
  function recGeo(g, m) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { vRec.fromBufferAttribute(a, i); if (m) vRec.applyMatrix4(m); recPt(vRec.x, vRec.y, vRec.z); } }
  // buduje obiekt planu „p” funkcją fn; (ox, oy, kat) – układ pomiaru, domyślnie z planu
  function plan(p, fn, ox, oy, kat) {
    const k = (kat === undefined ? p.kat : kat) * DEG, E = () => [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    const r = REC = { x: ox === undefined ? p.x : ox, y: oy === undefined ? p.y : oy, c: Math.cos(k), s: Math.sin(k), b: E(), e: E(), r2: 0, n: 0, ne: 0, dod: false };
    fn(p);
    REC = null;
    const rd = a => a.map(v => Math.round(v * 1000) / 1000);
    ZB.push({ i: p.i, typ: p.typ, nazwa: p.nazwa, rodzaj: p.rodzaj, sciana: p.sc || null, x: r.x, y: r.y, kat: kat === undefined ? p.kat : kat,
      obrys: r.n ? rd(r.b) : null, promien: Math.round(Math.sqrt(r.r2) * 1000) / 1000, dodatki: r.ne ? rd(r.e) : null });
  }
  // elementy dodane od siebie, poza obrysem z planu (lampa nad stołem, kinkiet, parapet…)
  function dodatek(fn) { if (!REC) return fn(); const o = REC.dod; REC.dod = true; fn(); REC.dod = o; }

  // ---------- modele: wzorzec budowany raz, wklejany w siatkę sali (albo sufitu) tyle razy, ile trzeba ----------
  function wzor(key, make) { return WZORY[key] || (WZORY[key] = make()); }
  function stamp(dst, src, m) { for (const k in src.b) for (const g of src.b[k]) dst.add(k, xf(g.clone(), m)); }
  const wklej = (key, make, m, dst) => stamp(dst || R, wzor(key, make), m);
  const placeS = (x, y, z, rz, sx, sy) => place(x, y, z, rz).multiply(new THREE.Matrix4().makeScale(sx, sy, 1));

  // ---------- pomocnicze: odcinki, lica obróconych brył ----------
  function odejmij(parts, a, b) {
    const o = [];
    for (const q of parts) { if (b <= q[0] || a >= q[1]) { o.push(q); continue; } if (a > q[0]) o.push([q[0], a]); if (b < q[1]) o.push([b, q[1]]); }
    return o;
  }
  const odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const doSciany = (q, sc) => sc === 'N' ? Y1 - (q.y + q.ey / 2) : sc === 'S' ? (q.y - q.ey / 2) - Y0 : sc === 'E' ? X1 - (q.x + q.ex / 2) : (q.x - q.ex / 2) - X0;
  const wzdluz = (q, sc) => (sc === 'N' || sc === 'S') ? [q.x - q.ex / 2, q.x + q.ex / 2] : [q.y - q.ey / 2, q.y + q.ey / 2];
  const jest = r => OB.filter(p => p.rodzaj === r);
  // lico pionowe przez punkt (ox, oy) o normalnej pod kątem phi; u liczone od tego punktu w prawo patrzącego
  function gFace(ox, oy, phi) {
    const c = Math.cos(phi), s = Math.sin(phi);
    return { phi: phi, ox: ox, oy: oy, at: (u, off) => [ox - s * u + c * (off || 0), oy + c * u + s * (off || 0)], uOf: (x, y) => -(x - ox) * s + (y - oy) * c };
  }
  // cztery lica prostopadłościanu w × d obróconego o rot: E i W mają długość d, N i S długość w
  function lica(x, y, w, d, rot) {
    const c = Math.cos(rot), s = Math.sin(rot);
    return { E: gFace(x + c * w / 2, y + s * w / 2, rot), N: gFace(x - s * d / 2, y + c * d / 2, rot + PI / 2), W: gFace(x - c * w / 2, y - s * w / 2, rot + PI), S: gFace(x + s * d / 2, y - c * d / 2, rot - PI / 2) };
  }
  // prostopadłościan obrócony wokół osi Z; seg = podział na pola (dla światła wypalanego w wierzchołkach)
  function obox(x, y, w, d, rot, z0, z1, seg) {
    const h = z1 - z0, n = (v, k) => Math.max(1, Math.round(v / k));
    const g = seg ? new THREE.BoxGeometry(w, d, h, n(w, seg), n(d, seg), n(h, seg)) : new THREE.BoxGeometry(w, d, h);
    if (rot) g.rotateZ(rot);
    g.translate(x, y, (z0 + z1) / 2);
    return g;
  }
  // wierzch bryły sięgającej sufitu: w grze zasłania go sufit, widać go dopiero na rzucie z góry
  function czapa(x, y, w, d, rot, hex, okr) {
    const g = okr ? new THREE.CircleGeometry(w / 2, 20) : new THREE.PlaneGeometry(w, d), c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (rot) g.rotateZ(rot);
    g.translate(x, y, C + 0.004);
    R.add('czapa', g);
  }
  const bryla = (x, y, rot, a, b) => ({ x: x, y: y, c: Math.cos(rot), s: Math.sin(rot), a: a, b: b });
  const blat = (x, y, rot, a, b, h) => ({ x: x, y: y, c: Math.cos(rot), s: Math.sin(rot), a: a, b: b, h: h });
  // odległość od punktu w kierunku (nx, ny) do ściany sali
  function doMuru(x, y, nx, ny) {
    let t = 1e9;
    if (nx > 1e-6) t = Math.min(t, (X1 - x) / nx); else if (nx < -1e-6) t = Math.min(t, (X0 - x) / nx);
    if (ny > 1e-6) t = Math.min(t, (Y1 - y) / ny); else if (ny < -1e-6) t = Math.min(t, (Y0 - y) / ny);
    return t;
  }

  // ---------- źródła światła z układu: lampy nad stołami i odbicie od sukna ----------
  const ALL = [{ nr: 0, x: 0, y: 0, r: 0, game: true }].concat(STOLY);
  const IL = 2.8, IB = 0.30;
  for (const t of ALL) {
    const c = Math.cos(t.r), s = Math.sin(t.r), k = 1;
    [-1.33, -0.95, -0.57, -0.19, 0.19, 0.57, 0.95, 1.33].forEach((u, i) => { const v = (i % 2 ? 0.09 : -0.09); addLight(1, t.x + c * u - s * v, t.y + s * u + c * v, LAMP_Z, WARM, IL * k / 2, 6.0); });
    for (const u of [-0.75, 0, 0.75]) addLight(2, t.x + c * u, t.y + s * u, 0.03, t.game ? 0xe6e6cc : 0xe7e47b, IB * (t.game ? 0.6 : 1), 6);
  }
  // lampa wisząca z własnym światłem (wypalanym)
  function lampka(x, y, r, z0, hex, moc, zasieg) {
    wklej('lampa-' + r + '-' + z0.toFixed(2), () => pendantBatch(r, C - z0), place(x, y, z0, 0), CB);
    addLight(0, x, y, z0 - 0.06, hex, moc, zasieg);
    LAMPY.push([x, y, r + 0.35]);
  }

  // ---------- podłoga: wykładzina łososiowa z oliwkowymi polami ----------
  const fcol = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const fuv = g => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - X0) / (X1 - X0), (p.getY(i) - Y0) / (Y1 - Y0)); return g; };
  const SALMON = [0.20, 0.255, 0.37], OLIVE = SALMON, EDGE = SALMON, GREY = SALMON, WHITE = [1, 1, 1];   // jednolita grafitowa wykładzina na całej sali
  const v2 = p => new THREE.Vector2(p[0], p[1]);
  function floorPoly(mat, pts, col, dz, hole) {
    if (pts.length < 3) return null;
    const sh = new THREE.Shape(pts.map(v2));
    if (hole && hole.length > 2) sh.holes.push(new THREE.Path(hole.map(v2)));
    const g = new THREE.ShapeGeometry(sh);
    g.translate(0, 0, F + (dz || 0));
    return FL.add(mat, fcol(fuv(g), col));
  }
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // wielokąt wypukły przycięty do wnętrza sali
  function przytnij(pts) {
    const ciecie = (P, ins, cut) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = ins(a), ib = ins(b); if (ia) o.push(a); if (ia !== ib) o.push(cut(a, b)); } return o; };
    const cx = v => (a, b) => { const t = (v - a[0]) / (b[0] - a[0]); return [v, a[1] + (b[1] - a[1]) * t]; }, cy = v => (a, b) => { const t = (v - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, v]; };
    let P = pts;
    P = ciecie(P, p => p[0] >= X0, cx(X0)); P = ciecie(P, p => p[0] <= X1, cx(X1)); P = ciecie(P, p => p[1] >= Y0, cy(Y0)); P = ciecie(P, p => p[1] <= Y1, cy(Y1));
    return P;
  }
  const obroc = (pts, x, y, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return pts.map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c]); };
  // ośmiokątne oliwkowe pole z jaśniejszym brzegiem (pod stołami pokerowymi)
  function pole(x, y, a, b, rot) {
    const osm = (a, b) => { const k = 0.44; return [[a, b * k], [a * k, b], [-a * k, b], [-a, b * k], [-a, -b * k], [-a * k, -b], [a * k, -b], [a, -b * k]]; };
    const zew = przytnij(obroc(osm(a, b), x, y, rot)), wew = przytnij(obroc(osm(a - 0.09, b - 0.09), x, y, rot));
    floorPoly('floorTop2', zew, EDGE, 0.002, wew.slice().reverse());
    floorPoly('floorTop2', wew, OLIVE, 0.002);
  }
  floorPoly('floor', rect(X0, Y0, X1, Y1), SALMON, 0);
  {
    // oliwkowe pole wokół stołu do gry: „strzała” – płaski koniec od strony −X, szpic w stronę +X
    const k = Math.max(1, TL / 2.54), ky = Math.max(1, TW / 1.27);
    const arrow = [[-1.95, -1.1], [-0.4, -2.35], [1.3, -2.35], [3.5, 0], [1.3, 2.35], [-0.4, 2.35], [-1.95, 1.1]].map(p => [p[0] * k, p[1] * ky]);
    floorPoly('floorTop', arrow.map(p => [0.35 + (p[0] - 0.35) * 1.035, p[1] * 1.035]), EDGE, 0.001);
    floorPoly('floorTop2', arrow, OLIVE, 0.002);
  }
  // posadzka z płytek z planu: jasny róg sali, gdy sięga do ściany
  const KF = (function () {
    const p = jest('podloga')[0];
    if (!p) return null;
    const x0 = Math.max(X0, p.x - p.ex / 2), x1 = Math.min(X1, p.x + p.ex / 2), y0 = Math.max(Y0, p.y - p.ey / 2), y1 = Math.min(Y1, p.y + p.ey / 2);
    return { x0: x0, x1: x1, y0: y0, y1: y1, rogE: X1 - x1 < 0.6, rogW: x0 - X0 < 0.6, blN: Y1 - y1 < 3, blS: y0 - Y0 < 3 };
  })();

  // ---------- sufit kasetonowy (widoczny tylko od dołu), światło wypalone w wierzchołkach ----------
  {
    const g = new THREE.PlaneGeometry(X1 - X0, Y1 - Y0, Math.round((X1 - X0) / 0.75), Math.round((Y1 - Y0) / 0.75));
    g.rotateX(PI); g.translate((X0 + X1) / 2, (Y0 + Y1) / 2, C);
    CB.add('ceiling', g);
  }
  const segBox = (w, d, h, x, y, zc) => { const g = new THREE.BoxGeometry(w, d, h, Math.max(1, Math.round(w / 0.8)), Math.max(1, Math.round(d / 0.8)), Math.max(1, Math.round(h / 0.6))); g.translate(x, y, zc); return g; };
  const PODCIAGI = [];          // osie podciągów: [x0, y0, x1, y1]
  {
    // zielone podciągi wzdłuż rzędów filarów i od filarów do ścian
    const fil = OB.filter(p => p.rodzaj === 'filar' || p.rodzaj === 'filar-kije');
    const med = a => { a.sort((p, q) => p - q); return a.length ? a[a.length >> 1] : null; };
    const yKon = p => p.ey > 1.5 && p.ey > p.ex ? p.y - Math.sign(p.y || 1) * (p.ey - 0.73) / 2 : p.y;   // długa ścianka: liczy się jej wolny koniec
    const yS = med(fil.filter(p => p.y < 0).map(yKon)), yN = med(fil.filter(p => p.y >= 0).map(yKon));
    for (const y of [yS, yN]) if (y !== null) { CB.add('greenBeam', segBox(X1 - X0, 0.44, 0.26, (X0 + X1) / 2, y, C - 0.13)); PODCIAGI.push([X0, y, X1, y]); }
    for (const p of fil) {
      if (Math.max(p.ex, p.ey) > 1.5) continue;
      if (p.y - Y0 < 3.2) { CB.add('greenBeam', segBox(0.44, p.y - Y0, 0.24, p.x, (p.y + Y0) / 2, C - 0.12)); PODCIAGI.push([p.x, Y0, p.x, p.y]); }
      else if (Y1 - p.y < 5) { CB.add('greenBeam', segBox(0.44, Y1 - p.y, 0.24, p.x, (p.y + Y1) / 2, C - 0.12)); PODCIAGI.push([p.x, p.y, p.x, Y1]); }
    }
  }

  // ---------- ściany (dzielone na pola, żeby wypalone światło układało się w plamy) ----------
  function wall(f, u0, u1, z0, z1, mat, off) {
    if (Math.abs(u1 - u0) < 0.01) return null;
    const g = new THREE.PlaneGeometry(Math.abs(u1 - u0), z1 - z0, Math.max(1, Math.ceil(Math.abs(u1 - u0) / 0.7)), Math.max(1, Math.ceil((z1 - z0) / 0.55)));
    g.rotateX(PI / 2); g.rotateZ(f.phi + PI / 2);
    const p = f.at((u0 + u1) / 2, off || 0); g.translate(p[0], p[1], (z0 + z1) / 2);
    if (mat === 'panel' || mat === 'woodBake') worldUV(g);
    return R.add(mat, g);
  }
  // drewno o pionowym usłojeniu (boazeria)
  const vwood = g => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i), p.getX(i) + p.getY(i)); return g; };
  const ZS = Z(0.86), ZT = Z(2.52);                 // parapet i nadproże okien
  const PITCH = 0.93;                               // szerokość jednej kwatery okna
  // pas okien: szyby z atlasu, białe ramy, poświata rolet
  function windows(f, u0, types, pitch) {
    const n = types.length, len = n * pitch, uc = u0 + len / 2;
    for (let k = 0; k < n; k++) {
      const u = u0 + (k + 0.5) * pitch;
      fQuad(R, types[k] === 'DAY' ? 'glowDim' : 'glow', f, u, ZS + 0.05, ZT - 0.05, pitch - 0.07, 0.02, uvOf(types[k]));
      const p = f.at(u, 0.45);
      if (types[k] === 'RED') addLight(0, p[0], p[1], Z(1.7), 0xff2410, 0.42, 3.8);
      else if (types[k].charAt(0) === 'A') addLight(0, p[0], p[1], Z(1.7), 0xf6f08c, 1.1, 6);
      else if (types[k] === 'DAY') addLight(0, p[0], p[1], Z(1.7), 0x8a9ab4, 0.16, 4.5);
    }
    // słupki: skrajne mieszczą się w obrysie okna z planu
    for (let k = 0; k <= n; k++) {
      const w = (k % 3 === 0 && k > 0 && k < n) ? 0.14 : 0.08, u = k === 0 ? u0 + w / 2 : k === n ? u0 + len - w / 2 : u0 + k * pitch;
      fBox(R, 'frameWhite', f, u, ZS, ZT, w, 0.06, 0);
    }
    fBox(R, 'frameWhite', f, uc, ZT - 0.05, ZT, len, 0.06, 0); fBox(R, 'frameWhite', f, uc, ZS, ZS + 0.05, len, 0.06, 0);
  }
  const radiators = [];
  const NA = { N: [], S: [], E: [], W: [] };        // okna, drzwi i logo wg ściany
  for (const p of OB) if (p.sc && p.rodzaj !== 'mur') NA[p.sc].push(p);
  const MUR = {}; for (const p of OB) if (p.rodzaj === 'mur' && p.sc) MUR[p.sc] = p;
  const rodzajOkna = p => /arena|napis/.test(p.n) ? 'napis' : /pilkarzyk|dzien/.test(p.n) ? 'dzien' : /rolet/.test(p.n) ? 'rolety' : 'grupy';
  // odcinki okien na ścianie: okna z napisem i dzienne dokładnie jak w planie, pasy rolet omijają je i drzwi
  const SEG = {};
  for (const sc of ['N', 'S', 'E', 'W']) {
    const segs = SEG[sc] = [], wins = NA[sc].filter(p => p.rodzaj === 'okna'), odwr = sc === 'N' || sc === 'W';
    const kwatery = (a, b) => { const n = Math.max(1, Math.round((b - a) / PITCH)); return { n: n, pitch: (b - a) / n }; };
    for (const p of wins) {
      const rd = rodzajOkna(p), a = p.u - p.w / 2, b = p.u + p.w / 2;
      if (rd === 'napis' || rd === 'dzien') {
        const q = kwatery(a, b), types = [];
        for (let k = 0; k < q.n; k++) types.push(rd === 'dzien' ? 'DAY' : 'AR' + ((odwr ? q.n - 1 - k : k) % 5));
        segs.push({ u0: a, u1: b, rd: rd, p: p, types: types, pitch: q.pitch });
        continue;
      }
      let parts = [[a, b]];
      for (const o of NA[sc]) if (o !== p && (o.rodzaj === 'drzwi' || (o.rodzaj === 'okna' && /napis|dzien/.test(rodzajOkna(o))))) parts = odejmij(parts, o.u - o.w / 2, o.u + o.w / 2);
      parts = parts.filter(q => q[1] - q[0] > 0.45);
      if (rd === 'grupy') {          // grupy po trzy okna z przerwami
        const g3 = 3 * PITCH, grp = [];
        for (const q of parts) {
          const len = q[1] - q[0];
          if (len < g3 + 0.6) { grp.push(q); continue; }
          const n = Math.max(2, Math.round(len / 5.2));
          for (let k = 0; k < n; k++) { const s = k === n - 1 ? q[1] - g3 : q[0] + k * len / n; grp.push([s, s + g3]); }
        }
        for (const q of grp) { const w = kwatery(q[0], q[1]), types = []; for (let k = 0; k < w.n; k++) types.push(k % 3 === 0 ? 'GRN' : 'RED'); segs.push({ u0: q[0], u1: q[1], rd: rd, p: p, types: types, pitch: w.pitch }); }
      } else {
        let nr = 0;
        for (const q of parts) { const w = kwatery(q[0], q[1]), types = []; for (let k = 0; k < w.n; k++) types.push((nr++) % 3 === 2 ? 'GRN' : 'RED'); segs.push({ u0: q[0], u1: q[1], rd: rd, p: p, types: types, pitch: w.pitch }); }
      }
    }
    segs.sort((a, b) => a.u0 - b.u0);
  }
  // kolory ściany wzdłuż jej długości: [od, do, materiał]
  function kolory(sc) {
    const a = lim(sc)[0], b = lim(sc)[1], segs = SEG[sc];
    if (sc === 'S') return segs.length ? [[a, segs[0].u0, 'wallOrange'], [segs[0].u0, segs[segs.length - 1].u1, 'green'], [segs[segs.length - 1].u1, b, 'wallRed']] : [[a, b, 'green']];
    if (sc === 'N') { const xc = KF && KF.rogE && KF.blN ? KF.x0 : b; return [[a, xc, 'green'], [xc, b, 'wallCream']]; }
    if (sc === 'E') {
      const kol = jest('kolumna').filter(k => X1 - k.x < 2.5)[0], yd = kol ? kol.y - 0.4 : a + 3.6, yf = KF && KF.rogE && KF.blN ? KF.y0 + 0.25 : b;
      return [[a, Math.min(yd, yf), 'wallRed'], [Math.min(yd, yf), yf, 'wallBrown'], [yf, b, 'wallCream']];
    }
    const bar = jest('bar').filter(q => doSciany(q, 'W') < 1.2)[0], dw = NA.W.filter(q => q.rodzaj === 'drzwi').sort((p, q) => q.u - p.u)[0];
    const yb = bar ? bar.y + bar.ey / 2 : dw ? dw.u + dw.w / 2 + 3 : a + (b - a) * 0.6;
    return [[a, Math.min(b, yb), 'wallWhite'], [Math.min(b, yb), b, 'green']];
  }
  // powierzchnie czterech ścian zewnętrznych (sala jest zamkniętym prostokątem)
  for (const sc of ['S', 'N', 'E', 'W']) {
    const f = SC[sc], a = lim(sc)[0], b = lim(sc)[1], segs = SEG[sc], pas = segs.some(s => s.rd === 'rolety'), zones = kolory(sc);
    const buduj = () => {
      if (pas) {                    // ściana z pasem okien: boazeria pod parapetem, zielony pas nad oknami
        wall(f, a, b, F, ZS, 'panel'); wall(f, a, b, ZT, C, 'green');
        for (const z of zones) { let pr = [[z[0], z[1]]]; for (const s of segs) pr = odejmij(pr, s.u0, s.u1); pr.forEach(q => wall(f, q[0], q[1], ZS, ZT, z[2])); }
      } else {
        for (const z of zones) wall(f, z[0], z[1], F, C, z[2]);
        let pr = [[a, b]]; for (const o of NA[sc]) if (o.rodzaj === 'drzwi') pr = odejmij(pr, o.u - o.w / 2, o.u + o.w / 2);
        pr.forEach(q => { if (q[1] - q[0] > 0.05) fBox(R, 'dark', f, (q[0] + q[1]) / 2, F, Z(0.09), q[1] - q[0], 0.014, 0); });
      }
    };
    const pm = f.at((a + b) / 2, 0);
    if (MUR[sc]) plan(MUR[sc], buduj, pm[0], pm[1], 0); else buduj();
  }
  // punkt obiektu wstawionego w ścianę (środek na licu)
  const naLicu = p => SC[p.sc].at(p.u, 0);
  // czy odcinek ściany jest wolny: bez okien, drzwi, logo i bez mebli stojących przy samej ścianie
  function wolnyOdcinek(sc, u0, u1, pomin) {
    for (const q of NA[sc]) if (q !== pomin && q.u + q.w / 2 > u0 && q.u - q.w / 2 < u1) return false;
    for (const q of OB) if (!q.sc && q.rodzaj !== 'podloga' && q.rodzaj !== 'baner' && doSciany(q, sc) < 0.5) { const w = wzdluz(q, sc); if (w[1] > u0 && w[0] < u1) return false; }
    return u0 >= lim(sc)[0] + 0.05 && u1 <= lim(sc)[1] - 0.05;
  }
  const DOD = { N: [], S: [], E: [], W: [] };       // odcinki ścian zajęte przez dodatki (pilaster, ławka…)
  function znakWyjscia(f, u, z) { fQuad(R, 'glow', f, u, z, z + 0.16, 0.32, 0.03, uvOf('EXIT')); fBox(R, 'dark', f, u, z - 0.015, z + 0.175, 0.35, 0.025, 0); }

  // --- okna ---
  for (const sc of ['S', 'N', 'E', 'W']) for (const p of NA[sc]) if (p.rodzaj === 'okna') {
    const f = SC[sc], pt = naLicu(p), n = NORM[sc], poz = sc === 'S' || sc === 'N';
    plan(p, () => {
      for (const s of SEG[sc]) if (s.p === p) {
        windows(f, s.u0, s.types, s.pitch);
        dodatek(() => {
          const uc = (s.u0 + s.u1) / 2, len = s.u1 - s.u0;
          if (s.rd !== 'grupy') fBox(R, 'woodBake', f, uc, ZS - 0.055, ZS, len + (s.rd === 'dzien' ? 0.3 : 0.02), s.rd === 'dzien' ? 0.2 : 0.25, 0, true);
          if (s.rd === 'rolety' || s.rd === 'dzien') {      // grzejniki pod oknami
            const ile = Math.max(1, Math.round(len / (3 * PITCH)));
            for (let k = 0; k < ile; k++) { const q = f.at(s.u0 + (k + 0.5) * len / ile, 0.13); radiators.push(place(q[0], q[1], Z(0.12), poz ? 0 : PI / 2)); }
          }
          if (s.rd === 'napis' && !PKT.okna) { const q = f.at(uc, 1.3); PKT.okna = [q[0], q[1]]; }
        });
      }
      // oliwkowy pas wykładziny pod oknami z roletami
      if (rodzajOkna(p) === 'rolety' || rodzajOkna(p) === 'grupy') dodatek(() => {
        const a = p.u - p.w / 2, b = Math.min(p.u + p.w / 2, KF && sc === 'N' && KF.rogE ? KF.x0 : 1e9);
        const q0 = f.at(a, 0), q1 = f.at(b, 0.95);
        floorPoly('floorTop', rect(Math.min(q0[0], q1[0]), Math.min(q0[1], q1[1]), Math.max(q0[0], q1[0]), Math.max(q0[1], q1[1])), OLIVE, 0.001);
      });
    }, pt[0], pt[1], 0);
  }
  // --- drzwi ---
  for (const sc of ['S', 'N', 'E', 'W']) for (const p of NA[sc]) if (p.rodzaj === 'drzwi') {
    const f = SC[sc], pt = naLicu(p), n = NORM[sc], u = p.u, w = p.w;
    plan(p, () => {
      if (/wejsc/.test(p.n)) {
        // drzwi wejściowe: białe ramy, przeszklenie rozświetlone z korytarza
        fFrame(R, 'frameWhite', f, u, F, Z(2.22), w, 0.08, 0.06, 0.002);
        fQuad(R, 'glowBar', f, u, Z(0.04), Z(2.14), w - 0.15, 0.02, uvOf('DOOR'));
        fBox(R, 'frameWhite', f, u, F, Z(2.14), 0.07, 0.05, 0.002);
        addLight(0, pt[0] + n[0] * 0.7, pt[1] + n[1] * 0.7, Z(1.4), 0xffc878, 1.3, 4.6);
        dodatek(() => znakWyjscia(f, u, Z(2.30)));
        PKT.wejscie = [pt[0] + n[0] * 1.6, pt[1] + n[1] * 1.6];
      } else if (/zaplecz/.test(p.n)) {
        // drzwi zaplecza z tabliczką, znakiem wyjścia i kremowym pilastrem z kinkietem
        fFrame(R, 'frameWhite', f, u, F, Z(2.13), w, 0.075, 0.05, 0.002);
        fBox(R, 'dark', f, u, F, Z(2.055), w - 0.15, 0.03, 0.002);
        dodatek(() => {
          fQuad(R, 'print', f, u, Z(2.22), Z(2.60), 0.42, 0.02, uvOf('SIGN'));
          const d = w / 2 + 0.35, s = wolnyOdcinek(sc, u + d - 0.3, u + d + 0.3, p) ? 1 : wolnyOdcinek(sc, u - d - 0.3, u - d + 0.3, p) ? -1 : 0;
          if (s) {
            const up = u + s * d, q = f.at(up, 0.16);
            fBox(R, 'wallCream', f, up, Z(0.09), Z(2.2), 0.42, 0.12, 0);
            R.add('sconce', box(0.09, 0.09, 0.2, q[0], q[1], Z(1.95))); addLight(0, q[0] + n[0] * 0.25, q[1] + n[1] * 0.25, Z(1.95), 0xffc070, 1.1, 3.4);
            znakWyjscia(f, up, Z(2.30));
            DOD[sc].push([up - 0.4, up + 0.4]);
          }
        });
      } else {
        // zwykłe drzwi: drewniana futryna, ciemne skrzydło (szerokie – dwa skrzydła), mosiężne klamki
        fFrame(R, 'drzwiRama', f, u, F, Z(2.06), w, 0.07, 0.05, 0.002);
        const dwa = w >= 1.25, ws = w - 0.14;
        fBox(R, 'drzwi', f, u, F, Z(1.99), ws, 0.028, 0.002);
        addLight(0, pt[0] + n[0] * 1.0, pt[1] + n[1] * 1.0, Z(1.5), 0xffc890, 0.45, 3.2);
        for (let k = 0; k < (dwa ? 2 : 1); k++) {
          const uc = dwa ? u + (k ? 1 : -1) * ws / 4 : u, wk = dwa ? ws / 2 : ws;
          fBox(R, 'chrome', f, dwa ? u + (k ? 1 : -1) * 0.07 : u + ws / 2 - 0.09, Z(1.02), Z(1.05), 0.12, 0.05, 0.030);
        }
        if (dwa) fBox(R, 'dark', f, u, F, Z(1.99), 0.012, 0.031, 0.002);
      }
    }, pt[0], pt[1], 0);
  }
  // --- tablica z logo: duża i podświetlona; nad drzwiami, gdy plan stawia pod nią drzwi ---
  for (const sc of ['S', 'N', 'E', 'W']) for (const p of NA[sc]) if (p.rodzaj === 'logo') {
    const f = SC[sc], pt = naLicu(p), n = NORM[sc];
    const kolizja = NA[sc].some(q => q !== p && (q.rodzaj === 'drzwi' || q.rodzaj === 'okna') && Math.abs(q.u - p.u) < (q.w + p.w) / 2);
    plan(p, () => {
      const a = uvOf('LOGO');
      if (kolizja) {
        const zb0 = Z(2.08), zb1 = C - 0.02, hb = zb1 - zb0 - 0.04, wl = Math.min(p.w - 0.08, hb * 2.75), ws = (p.w - 0.08 - wl) / 2;
        fBox(R, 'dark', f, p.u, zb0, zb1, p.w, 0.04, 0.002);
        fQuad(R, 'glowHi', f, p.u, zb0 + 0.02, zb1 - 0.02, wl, 0.046, a);
        // białe pola tablicy po bokach znaku
        const bia = [a[0] + 0.01 * (a[2] - a[0]), a[3] - 0.08 * (a[3] - a[1]), a[0] + 0.04 * (a[2] - a[0]), a[3] - 0.02 * (a[3] - a[1])];
        if (ws > 0.02) for (const s of [-1, 1]) fQuad(R, 'glowHi', f, p.u + s * (wl + ws) / 2, zb0 + 0.02, zb1 - 0.02, ws + 0.002, 0.046, bia);
        addLight(0, pt[0] + n[0] * 0.9, pt[1] + n[1] * 0.9, Z(2.3), 0xfff2dc, 1.9, 5.5);
      } else {
        const hl = Math.min(p.w / 2.75, 1.1), wl = hl * 2.75;
        fBox(R, 'dark', f, p.u, Z(1.46), Z(1.54) + hl, p.w, 0.04, 0.002);
        fQuad(R, 'glowHi', f, p.u, Z(1.50), Z(1.50) + hl, Math.min(wl, p.w - 0.08), 0.046, a);
        addLight(0, pt[0] + n[0] * 0.9, pt[1] + n[1] * 0.9, Z(2.0), 0xfff2dc, 2.4, 5.5);
      }
      PKT.logo = [pt[0] + n[0] * 1.6, pt[1] + n[1] * 1.6];
    }, pt[0], pt[1], 0);
  }
  // --- ławki pod ścianą z grupami okien ---
  for (const sc of ['S', 'N', 'E', 'W']) for (const p of NA[sc]) if (p.rodzaj === 'okna' && rodzajOkna(p) === 'grupy') {
    const f = SC[sc], kon = sc === 'N' && KF && KF.rogE ? KF.x0 - 0.6 : p.u + p.w / 2;
    let pr = [[p.u - p.w / 2 + 0.1, Math.max(p.u + p.w / 2, Math.min(kon, p.u + p.w / 2 + 2.6))]];
    for (const q of OB) if (!q.sc && q.rodzaj !== 'podloga' && q.rodzaj !== 'baner' && doSciany(q, sc) < 0.62) { const w = wzdluz(q, sc); pr = odejmij(pr, w[0] - 0.15, w[1] + 0.15); }
    for (const q of NA[sc]) if (q.rodzaj === 'drzwi') pr = odejmij(pr, q.u - q.w / 2 - 0.2, q.u + q.w / 2 + 0.2);
    for (const b of pr) if (b[1] - b[0] > 1.6) {
      fBox(R, 'woodBake', f, (b[0] + b[1]) / 2, Z(0.41), Z(0.46), b[1] - b[0], 0.40, 0.02, true);
      const nn = Math.max(2, Math.round((b[1] - b[0] - 0.3) / 1.8) + 1);
      for (let k = 0; k < nn; k++) fBox(R, 'woodBake', f, b[0] + 0.15 + k * (b[1] - b[0] - 0.3) / (nn - 1), F, Z(0.41), 0.06, 0.36, 0.03, true);
      const q0 = f.at(b[0], 0), q1 = f.at(b[1], 0.42);
      shadows.push([(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2, Math.abs(q1[0] - q0[0]) + 0.1, Math.abs(q1[1] - q0[1]) + 0.1, 0, 0.5, 7]);
    }
  }

  // stojak z kijami na ścianie
  function cueRack(B, f, u, n) {
    const w = 0.115 * n + 0.1;
    fBox(B, 'frameDark', f, u, Z(1.52), Z(1.58), w, 0.055, 0.002);
    fBox(B, 'frameDark', f, u, Z(0.30), Z(0.345), w, 0.10, 0.002);
    for (let i = 0; i < n; i++) {
      const p = f.at(u + (i - (n - 1) / 2) * 0.115, 0.05);
      B.add('cueDark', cyl(0.0125, 0.0148, 0.56, 7, p[0], p[1], Z(0.345), true));
      B.add('cueLight', cyl(0.0064, 0.0125, 0.90, 7, p[0], p[1], Z(0.905), true));
    }
  }
  // kinkiet na licu
  function kinkiet(f, u, z, moc) {
    const q = f.at(u, 0.045), c = Math.cos(f.phi), s = Math.sin(f.phi);
    R.add('sconce', box(0.09, 0.09, 0.22, q[0], q[1], z));
    addLight(0, q[0] + c * 0.3, q[1] + s * 0.3, z, 0xffc070, moc || 0.8, 3.0);
  }
  // wolne miejsce przed licem (do ściany sali)
  const przedLicem = f => doMuru(f.ox, f.oy, Math.cos(f.phi), Math.sin(f.phi));
  let NRF = 0;                  // kolejny numer filaru (różnicuje dekoracje)

  // ==========================================================================
  //  BUDOWNICZOWIE OBIEKTÓW PLANU (wg rodzaju)
  // ==========================================================================
  const BUD = {
    // --- filar: zielony albo z boazerią do 1,40 m; zdjęcia, kinkiet, emblemat ---
    filar(p) {
      const rot = p.kat * DEG, pan = /boazer/.test(p.n) ? 1.40 : 0, i = NRF++;
      if (pan) {
        R.add('panel', vwood(obox(p.x, p.y, p.sx + 0.03, p.sy + 0.03, rot, F, Z(pan), 0.4)));
        R.add('woodBake', obox(p.x, p.y, p.sx + 0.044, p.sy + 0.044, rot, Z(pan), Z(pan + 0.04)));
      }
      R.add('green', obox(p.x, p.y, p.sx, p.sy, rot, Z(pan), C, 0.4));
      czapa(p.x, p.y, p.sx, p.sy, rot, 0x2f6a2a);
      R.add('dark', obox(p.x, p.y, p.sx + 0.044, p.sy + 0.044, rot, F, Z(0.09)));
      shadows.push([p.x, p.y, p.sx + 0.3, p.sy + 0.3, rot, 0.65, 9]);
      BRYLY.push(bryla(p.x, p.y, rot, p.sx / 2, p.sy / 2));
      const f = lica(p.x, p.y, p.sx, p.sy, rot);
      dodatek(() => ['E', 'N', 'W', 'S'].forEach((k, j) => {
        const q = (i * 3 + j) % 8, len = (k === 'E' || k === 'W') ? p.sy : p.sx;
        if (len < 0.5 || przedLicem(f[k]) < 0.5) return;
        if ((i + j) % 4 === 1) {
          kinkiet(f[k], 0, Z(2.24));
          poster(R, f[k], 0, Z(1.86), 0.30, 0.38, 'PH' + q, 'frameRed');
        } else if ((i + j) % 4 === 3) {
          const e = new THREE.CircleGeometry(0.15, 22), uv = e.attributes.uv, a = uvOf('EMBL');
          for (let m = 0; m < uv.count; m++) uv.setXY(m, a[0] + uv.getX(m) * (a[2] - a[0]), a[1] + uv.getY(m) * (a[3] - a[1]));
          e.rotateX(PI / 2); e.rotateZ(f[k].phi + PI / 2);
          const pp = f[k].at(0, 0.012); e.translate(pp[0], pp[1], Z(2.02)); R.add('print', e);
          poster(R, f[k], 0, Z(2.42), 0.30, 0.24, 'PH' + q, 'frameDark');
        } else {
          poster(R, f[k], 0, Z(2.30), 0.32, 0.40, 'PH' + q, j % 2 ? 'frameDark' : 'frameRed');
          poster(R, f[k], 0, Z(1.84), 0.32, 0.32, 'PH' + ((q + 3) % 8), 'frameDark');
        }
      }));
    },
    // --- długa ścianka ze stojakami na kije i plakatami ---
    'filar-kije'(p) {
      const rot = p.kat * DEG, i = NRF++;
      R.add('green', obox(p.x, p.y, p.sx, p.sy, rot, F, C, 0.4));
      czapa(p.x, p.y, p.sx, p.sy, rot, 0x2f6a2a);
      R.add('dark', obox(p.x, p.y, p.sx + 0.044, p.sy + 0.044, rot, F, Z(0.09)));
      shadows.push([p.x, p.y, p.sx + 0.3, p.sy + 0.3, rot, 0.65, 9]);
      BRYLY.push(bryla(p.x, p.y, rot, p.sx / 2, p.sy / 2));
      const f = lica(p.x, p.y, p.sx, p.sy, rot), dl = p.sy >= p.sx, len = Math.max(p.sx, p.sy), wsk = Math.min(p.sx, p.sy);
      // oś długa i jej wolny koniec (bliższy stołu do gry)
      const ax = dl ? [-Math.sin(rot), Math.cos(rot)] : [Math.cos(rot), Math.sin(rot)];
      const k1 = [p.x + ax[0] * len / 2, p.y + ax[1] * len / 2], k0 = [p.x - ax[0] * len / 2, p.y - ax[1] * len / 2];
      const wolny = Math.hypot(k1[0], k1[1]) < Math.hypot(k0[0], k0[1]) ? 1 : -1, kon = wolny > 0 ? k1 : k0;
      const boki = dl ? ['E', 'W'] : ['N', 'S'], czolo = dl ? (wolny > 0 ? 'N' : 'S') : (wolny > 0 ? 'E' : 'W');
      // szeroki bok „główny” patrzy w stronę stołu do gry
      const doGry = k => { const ff = f[k]; return -(ff.ox * Math.cos(ff.phi) + ff.oy * Math.sin(ff.phi)); };
      const glowny = doGry(boki[0]) >= doGry(boki[1]) ? boki[0] : boki[1], tylny = glowny === boki[0] ? boki[1] : boki[0];
      const U = (k, t) => { const tt = Math.min(t, len - 0.35); return f[k].uOf(kon[0] - wolny * ax[0] * tt, kon[1] - wolny * ax[1] * tt); };
      dodatek(() => {
        cueRack(R, f[glowny], U(glowny, 0.72), 6);
        poster(R, f[glowny], U(glowny, 0.72), Z(2.16), 0.46, 0.62, 'P1', 'frameDark');
        if (len > 2.4) { poster(R, f[glowny], U(glowny, 1.9), Z(1.75), 0.62, 0.83, 'P6', 'frameDark'); poster(R, f[glowny], U(glowny, 3.0), Z(1.95), 0.5, 0.67, 'P0', 'frameRed'); poster(R, f[glowny], U(glowny, 3.75), Z(1.95), 0.5, 0.67, 'P4', 'frameRed'); }
        poster(R, f[tylny], U(tylny, 1.8), Z(1.7), 0.5, 0.67, 'P2', 'frameGold'); cueRack(R, f[tylny], U(tylny, 0.72), 5);
        if (wsk > 0.5) {
          poster(R, f[czolo], 0, Z(1.62), wsk - 0.22, 0.95, 'BOARD2', 'frameGold');
          fQuad(R, 'print', f[czolo], 0, Z(2.25), Z(2.62), 0.30, 0.012, uvOf('PH' + (i % 8)));
        }
      });
    },
    // --- okrągła kolumna ---
    kolumna(p) {
      const r = Math.min(p.sx, p.sy) / 2, g = new THREE.CylinderGeometry(r, r, H, 20, 5, true);
      g.rotateX(PI / 2); g.translate(p.x, p.y, F + H / 2);
      R.add(/czerwon/.test(p.n) ? 'wallRed' : 'wallBrown', g);
      czapa(p.x, p.y, 2 * r, 2 * r, 0, /czerwon/.test(p.n) ? 0x8c1c16 : 0x6a3a1e, true);
      R.add('dark', cyl(r + 0.012, r + 0.012, 0.09, 20, p.x, p.y, F));
      shadows.push([p.x, p.y, r * 3.2, r * 3.2, 0, 0.6, 9]);
      BRYLY.push(bryla(p.x, p.y, 0, r * 0.8, r * 0.8));
    },
    // --- wydzielony blok ścian do sufitu (zaplecze): tablice, zdjęcia, przejście z zasłoną ---
    blok(p) {
      const rot = p.kat * DEG, f = lica(p.x, p.y, p.sx, p.sy, rot);
      R.add('green', obox(p.x, p.y, p.sx, p.sy, rot, F, C, 0.7));
      czapa(p.x, p.y, p.sx, p.sy, rot, 0x2f6a2a);
      for (const k of ['E', 'N', 'W', 'S']) fBox(R, 'dark', f[k], 0, F, Z(0.09), (k === 'E' || k === 'W') ? p.sy : p.sx, 0.014, 0);
      shadows.push([p.x, p.y, p.sx + 0.5, p.sy + 0.5, rot, 0.55, 14]);
      BRYLY.push(bryla(p.x, p.y, rot, p.sx / 2, p.sy / 2));
      const dlugie = p.sy >= p.sx ? ['E', 'W'] : ['N', 'S'], krotkie = p.sy >= p.sx ? ['S', 'N'] : ['E', 'W'];
      const L1 = Math.max(p.sx, p.sy), L2 = Math.min(p.sx, p.sy);
      dlugie.sort((a, b) => przedLicem(f[b]) - przedLicem(f[a])); krotkie.sort((a, b) => przedLicem(f[b]) - przedLicem(f[a]));
      dodatek(() => {
        // lico główne: tablica ogłoszeń, cennik, kinkiet i czarno-białe zdjęcia – tyle, ile się zmieści
        const fg = f[dlugie[0]], rzeczy = [];
        if (/tablic|cennik|zaplecz/.test(p.n)) { rzeczy.push([0.94, u => poster(R, fg, u, Z(1.62), 0.86, 1.14, 'BOARD2', 'frameDark')]); rzeczy.push([0.74, u => poster(R, fg, u, Z(1.66), 0.66, 0.80, 'PRICE', 'frameDark')]); }
        rzeczy.push([0.30, u => kinkiet(fg, u, Z(2.05), 0.9)]);
        rzeczy.push([0.50, u => { poster(R, fg, u, Z(2.10), 0.40, 0.40, 'PH6', 'frameDark'); poster(R, fg, u, Z(1.60), 0.40, 0.40, 'PH4', 'frameDark'); }]);
        rzeczy.push([0.50, u => { poster(R, fg, u, Z(1.86), 0.44, 0.44, 'PH1', 'frameDark'); }]);
        rzeczy.push([0.50, u => { poster(R, fg, u, Z(2.12), 0.40, 0.40, 'PH7', 'frameDark'); poster(R, fg, u, Z(1.62), 0.40, 0.40, 'PH3', 'frameDark'); }]);
        while (rzeczy.length && rzeczy.reduce((s, q) => s + q[0], 0) + 0.12 * (rzeczy.length - 1) > L1 - 0.3) rzeczy.pop();
        if (przedLicem(fg) > 0.8) { let u = -(rzeczy.reduce((s, q) => s + q[0], 0) + 0.12 * (rzeczy.length - 1)) / 2; for (const q of rzeczy) { q[1](u + q[0] / 2); u += q[0] + 0.12; } }
        // drugi długi bok: plakaty, jeśli jest przed nim miejsce
        const fd = f[dlugie[1]];
        if (przedLicem(fd) > 1.2) { poster(R, fd, -L1 / 4, Z(1.75), 0.5, 0.67, 'P5', 'frameGold'); poster(R, fd, L1 / 4, Z(1.75), 0.5, 0.67, 'P2', 'frameDark'); }
        // czoło z większym przedpolem: przejście z czerwoną zasłoną i pomarańczowym światłem
        const fc = f[krotkie[0]];
        if (L2 >= 1.3 && przedLicem(fc) > 0.8) {
          const zw = 0.95;
          fFrame(R, 'woodBake', fc, 0, F, Z(2.14), zw + 0.14, 0.07, 0.05, 0.002);
          for (let k = 0; k < 8; k++) fQuad(R, k % 2 ? 'curtain' : 'wallRed', fc, (k - 3.5) * zw / 8, Z(0.02), Z(2.07), zw / 8 + 0.002, 0.012 + (k % 2) * 0.012, uvOf('RED'));
          const q = fc.at(0, 0.45); addLight(0, q[0], q[1], Z(1.75), 0xff7a28, 0.8, 3.6);
          znakWyjscia(fc, 0, Z(2.24));
        } else if (L2 >= 0.8 && przedLicem(fc) > 0.8) poster(R, fc, 0, Z(1.80), 0.5, 0.67, 'P4', 'frameRed');
      });
    },
    // --- bar: ściana z podświetlonymi półkami, lada w kształcie litery L, okap z logo, lampki ---
    bar(p) {
      // przód lady: od strony hokerów, a gdy ich nie ma – w stronę stołu do gry
      const hk = jest('hokery').sort((a, b) => odl(a, p) - odl(b, p))[0];
      const cel = hk && odl(hk, p) < Math.max(p.ex, p.ey) + 1.5 ? hk : { x: 0, y: 0 };
      const rot = p.kat * DEG;
      let best = null;
      for (let k = 0; k < 4; k++) {
        const a = rot + k * PI / 2, half = (k % 2 ? p.sy : p.sx) / 2, d = (cel.x - p.x) * Math.cos(a) + (cel.y - p.y) * Math.sin(a) - half;
        if (!best || d > best.d) best = { a: a, d: d, D: k % 2 ? p.sy : p.sx, L: k % 2 ? p.sx : p.sy };
      }
      const a = best.a, D = best.D, L = best.L, hl = L / 2, hd = D / 2, wt = 0.22, sk = Math.max(0.8, L / 3.7);   // sk: skala wymiarów wzdłuż lady
      // układ własny baru: +y = przód lady, x wzdłuż lady
      const M = place(p.x, p.y, 0, a - PI / 2), add = (B, mat, g) => B.add(mat, xf(g, M));
      const W = (x, y) => { const v = new V3(x, y, 0).applyMatrix4(M); return [v.x, v.y]; };
      const tx = W(1, 0), sal = (tx[0] - p.x) * (SRX - p.x) + (tx[1] - p.y) * (SRY - p.y) > 0 ? 1 : -1;   // koniec baru od strony sali
      const lb = (w, d, h, x, y, z0) => { const g = new THREE.BoxGeometry(w, d, h, Math.max(1, Math.round(w / 0.7)), Math.max(1, Math.round(d / 0.7)), Math.max(1, Math.round(h / 0.6))); g.translate(x, y, z0 + h / 2); return g; };
      // s > 0: w stronę sali, s < 0: w stronę ściany (lodówki, przejście na zaplecze)
      const sx = s => sal * s, yb = -hd + wt, zb = Z(2.28);
      // biała ściana tylna, dwa pasy półek z butelkami, szafka pod półkami
      add(R, 'wallWhite', lb(L, wt, H, 0, -hd + wt / 2, F));
      const pw = 2.0 * sk, pc = sx(0.30 * sk), ubar = uvOf('BAR');
      for (const z of [1.16, 1.80]) {
        let x1 = pc + pw / 2, zost = pw;
        while (zost > 0.02) {
          const w = Math.min(2.0, zost);
          add(R, 'glowBar', vquad(x1 - w / 2, yb + 0.03, Z(z), Z(z) + 0.6, PI / 2, w, w > 1.99 ? ubar : [ubar[0], ubar[1], ubar[0] + (ubar[2] - ubar[0]) * w / 2.0, ubar[3]]));
          x1 -= w; zost -= w;
        }
      }
      for (const z of [1.14, 1.78, 2.42]) add(R, 'wallWhite', boxB(pw + 0.06, 0.16, 0.025, pc, yb + 0.08, Z(z)));
      R.add('woodBake', worldUV(xf(lb(pw, 0.42, 1.0, pc, yb + 0.21, F), M)));
      add(R, 'dark', boxB(pw + 0.02, 0.44, 0.04, pc, yb + 0.22, Z(1.0)));
      // dwie lodówki z przeszklonymi drzwiami, nad nimi tablica z nazwą klubu
      const ub = uvOf('BAR'), fw = 0.52 * sk, uf = ub && ub.length === 4 ? [ub[0], ub[1], ub[0] + (ub[2] - ub[0]) * 0.22 * sk, ub[3]] : ub;
      for (const s of [-1.57 * sk, -1.03 * sk]) {
        add(R, 'dark', lb(fw, 0.52, 1.96, sx(s), yb + 0.26, F));
        for (let k = 0; k < 3; k++) add(R, 'glowHi', vquad(sx(s), yb + 0.525, Z(0.28 + k * 0.52), Z(0.78 + k * 0.52), PI / 2, fw - 0.10, uf));
        add(R, 'wallWhite', boxB(fw - 0.02, 0.012, 0.14, sx(s), yb + 0.522, Z(1.81)));
      }
      add(R, 'dark', boxB(1.10 * sk, 0.03, 0.44 * sk, sx(-1.30 * sk), yb + 0.02, Z(2.02)));
      add(R, 'glowHi', vquad(sx(-1.30 * sk), yb + 0.04, Z(2.05), Z(2.05) + 1.04 * sk / 2.75, PI / 2, 1.04 * sk, uvOf('LOGO')));
      // karmazynowa „brama”: filar przy przejściu, filar w głębi od strony sali i podwieszany pas nad ladą
      const fil = (s, y) => { add(R, 'barRed', lb(0.5, 0.5, H, sx(s), y, F)); const q = W(sx(s), y); BRYLY.push(bryla(q[0], q[1], a - PI / 2, 0.25, 0.25)); };
      fil(-0.50 * sk, hd - 0.25); fil(hl - 0.25, yb + 0.25);
      const ls = hl + 0.5 * sk + 0.25, cs = (hl - 0.5 * sk - 0.25) / 2;     // pas nad ladą: od lewego filara do końca od strony sali
      add(R, 'barRed', lb(ls, 0.72, C - zb, sx(cs), hd - 0.36, zb));
      add(R, 'barRed', lb(0.72, D - wt - 0.72, C - zb, sx(hl - 0.36), (yb + hd - 0.72) / 2, zb));
      { const n = Math.max(3, Math.round(ls / 0.6)); for (let i = 0; i < n; i++) add(R, 'barOczko', cyl(0.06, 0.06, 0.035, 12, sx(cs + 0.1 + (i - (n - 1) / 2) * 0.5), hd - 0.36, zb - 0.035)); }
      { const lb2 = D - wt - 0.72, n = Math.max(2, Math.round(lb2 / 1.0)), yc = (yb + hd - 0.72) / 2 + 0.15; for (let i = 0; i < n; i++) add(R, 'barOczko', cyl(0.06, 0.06, 0.035, 12, sx(hl - 0.36), yc + (i - (n - 1) / 2) * 0.7, zb - 0.035)); }
      { const q = W(sx(cs), hd - 0.36), q2 = W(0, -hd + wt / 2); czapa(q[0], q[1], ls, 0.72, a - PI / 2, 0xa5221c); czapa(q2[0], q2[1], L, wt, a - PI / 2, 0xd8d4cc); }
      // lada w kształcie L: front i powrót od strony sali – ciemne deski, świecący czerwony pas, brązowy blat
      const y1 = hd - 0.08, y0 = y1 - 0.55, s0 = -0.5 * sk + 0.25, s1 = hl - 0.04, lf = s1 - s0, sc = (s0 + s1) / 2, yr0 = yb + 0.50, lr = y0 - yr0;
      R.add('barFront', worldUV(xf(lb(lf, 0.55, 1.06, sx(sc), (y0 + y1) / 2, F), M)));
      add(R, 'barBlat', boxB(lf + 0.06, 0.70, 0.05, sx(sc), (y0 + y1) / 2 - 0.02, Z(1.06)));
      R.add('barFront', worldUV(xf(lb(0.55, lr, 1.06, sx(s1 - 0.275), (yr0 + y0) / 2, F), M)));
      add(R, 'barBlat', boxB(0.70, lr, 0.05, sx(s1 - 0.31), (yr0 + y0) / 2, Z(1.06)));
      add(R, 'barGlow', boxB(lf, 0.012, 0.17, sx(sc), y1 + 0.004, Z(0.44)));
      add(R, 'barGlow', boxB(0.012, 0.55 + lr, 0.17, sx(s1 + 0.004), (yr0 + y1) / 2, Z(0.44)));
      for (const z of [0.425, 0.61]) { add(R, 'barTrim', boxB(lf, 0.014, 0.015, sx(sc), y1 + 0.005, Z(z))); add(R, 'barTrim', boxB(0.014, 0.55 + lr, 0.015, sx(s1 + 0.005), (yr0 + y1) / 2, Z(z))); }
      // podnóżek z rurki, nalewak, monitor kasy
      { const g = new THREE.CylinderGeometry(0.016, 0.016, lf - 0.2, 8); g.rotateZ(PI / 2); g.translate(sx(sc), hd - 0.035, Z(0.2)); add(R, 'chrome', g); }
      add(R, 'chrome', cyl(0.03, 0.04, 0.36, 10, sx(0.45 * sk), (y0 + y1) / 2 - 0.1, Z(1.11)));
      add(R, 'chrome', box(0.26, 0.06, 0.06, sx(0.45 * sk), (y0 + y1) / 2 - 0.1, Z(1.48)));
      add(R, 'dark', boxB(0.10, 0.10, 0.07, sx(1.2 * sk), (y0 + y1) / 2 - 0.14, Z(1.11)));
      add(R, 'dark', boxB(0.34, 0.04, 0.24, sx(1.2 * sk), (y0 + y1) / 2 - 0.14, Z(1.17)));
      // światło: jasne wnętrze baru, lodówki, oczka w pasie, czerwona poświata pasa lady na płytkach
      { const q = W(sx(0.3 * sk), yb + 0.7); addLight(0, q[0], q[1], Z(2.0), 0xffe2c0, 1.6, 4.4); }
      { const q = W(sx(-1.3 * sk), yb + 0.9); addLight(0, q[0], q[1], Z(1.6), 0xe8f0ff, 0.8, 3.0); }
      { const q = W(sx(0.6 * sk), hd - 0.36); addLight(0, q[0], q[1], zb - 0.15, 0xffc890, 1.3, 4.2); }
      { const q = W(sx(0.8 * sk), hd + 0.5); addLight(0, q[0], q[1], Z(0.5), 0xff3a28, 0.5, 2.2); }
      { const q = W(sx(hl + 0.5), 0); addLight(0, q[0], q[1], Z(0.5), 0xff3a28, 0.35, 2.0); }
      { const q = W(0, hd + 1.25); addLight(0, q[0], q[1], Z(1.35), 0xffc48a, 0.85, 4.4); }
      { const q = W(sal * (hl + 1.25), 0.3); addLight(0, q[0], q[1], Z(1.35), 0xffc48a, 0.6, 4.0); }
      { const q = W(0, hd - 1.0); PKT.bar = [q[0], q[1]]; }
      shadows.push([p.x, p.y, L + 0.2, D + 0.2, a - PI / 2, 0.5, 9]);
      { const q = W(0, -hd + wt / 2); BRYLY.push(bryla(q[0], q[1], a - PI / 2, hl, wt / 2)); }
      LAMPY.push([p.x, p.y, Math.max(L, D) / 2 + 0.3]);
      // tył ściany baru: boazeria i plakaty (widać je od strony sali za barem)
      dodatek(() => {
        const q = W(0, -hd), ft = gFace(q[0], q[1], a + PI);
        if (przedLicem(ft) > 0.8) { poster(R, ft, -L / 4, Z(1.72), 0.5, 0.67, 'P2', 'frameGold'); poster(R, ft, L / 4, Z(1.72), 0.5, 0.67, 'P5', 'frameDark'); fBox(R, 'dark', ft, 0, F, Z(0.09), L, 0.014, 0); }
      });
    },
    // --- hokery: rząd stołków wzdłuż dłuższej osi pasa ---
    hokery(p) {
      const rot = p.kat * DEG + (p.sx >= p.sy ? 0 : PI / 2), len = Math.max(p.sx, p.sy), n = Math.max(1, Math.round((len - 0.4) / 0.7) + 1);
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? -(len - 0.43) / 2 + i * (len - 0.43) / (n - 1) : 0, x = p.x + Math.cos(rot) * t, y = p.y + Math.sin(rot) * t;
        wklej('hokery', stoolBatch, place(x, y, F, 0)); shadows.push([x, y, 0.38, 0.38, 0, 0.6, 6]);
      }
    },
    // --- stół z ławkami: długi stół i dwie ławki naprzeciw siebie (patrzą na siebie wzdłuż własnej osi X) ---
    'stolik-krzesla'(p) {
      const rot = p.kat * DEG, c = Math.cos(rot), s = Math.sin(rot), dl = Math.min(1.84, p.sy - 0.06), bx = p.sx / 2 - 0.25;
      stamp(R, wzor('stol-dlugi', () => stolDlugiBatch(0.8, Math.min(1.7, dl))), place(p.x, p.y, F, rot));
      for (const k of [-1, 1]) {
        const x = p.x + c * k * bx, y = p.y + s * k * bx;
        stamp(R, wzor('lawka' + dl, () => lawkaBatch(dl)), place(x, y, F, rot + (k > 0 ? PI : 0)));
        shadows.push([x, y, 0.56, dl + 0.08, rot, 0.6, 7]);
      }
      shadows.push([p.x, p.y, 0.9, 1.8, rot, 0.45, 9]);
      BLATY.push(blat(p.x, p.y, rot, 0.4, 0.85, 0.75));
      addLight(0, p.x, p.y, Z(2.2), 0xffd0a0, 1.9, 4.2);          // ciepła plama światła nad zestawem
    },
    // --- drewniany stolik na czterech nogach ---
    stolik(p) {
      stamp(R, wzor('stolik' + p.sx + 'x' + p.sy, () => stolikBatch(p.sx, p.sy, 0.74)), place(p.x, p.y, F, p.kat * DEG));
      shadows.push([p.x, p.y, p.sx + 0.1, p.sy + 0.1, p.kat * DEG, 0.55, 8]);
      BLATY.push(blat(p.x, p.y, p.kat * DEG, p.sx / 2, p.sy / 2, 0.74));
    },
    // --- niski stolik kwadratowy (ława) ---
    'stolik-niski'(p) {
      stamp(R, wzor('lawa' + p.sx + 'x' + p.sy, () => stolikBatch(p.sx, p.sy, 0.45)), place(p.x, p.y, F, p.kat * DEG));
      shadows.push([p.x, p.y, p.sx + 0.1, p.sy + 0.1, p.kat * DEG, 0.6, 7]);
      BLATY.push(blat(p.x, p.y, p.kat * DEG, p.sx / 2, p.sy / 2, 0.45));
    },
    // --- sofa: oparciem do ściany lub filara, a gdy ich nie ma – przodem do stołu do gry ---
    sofa(p) {
      const rot = p.kat * DEG, dl = Math.max(p.sx, p.sy), gl = Math.min(p.sx, p.sy);
      let a = rot;                              // sx < sy: własna oś to głębokość, przód wzdłuż niej
      if (p.sx > p.sy + 0.05) {
        let best = null;
        for (const k of [rot + PI / 2, rot - PI / 2]) {
          const nx = Math.cos(k), ny = Math.sin(k), bx = p.x - nx * gl / 2, by = p.y - ny * gl / 2;   // środek krawędzi z oparciem
          let d = doMuru(bx, by, -nx, -ny);
          for (const q of OB) if (q !== p && WYSOKIE[q.rodzaj]) {
            const za = (q.x - bx) * -nx + (q.y - by) * -ny - Math.max(q.ex, q.ey) / 2, bok = Math.abs((q.x - bx) * -ny - (q.y - by) * -nx) - Math.max(q.ex, q.ey) / 2;
            if (bok < dl / 2 && za > -0.3) d = Math.min(d, Math.max(0, za));
          }
          const o = { a: k, d: d, gra: -(p.x * nx + p.y * ny) };
          if (!best || (o.d <= 1.0 ? o.d : 1e3 - o.gra) < (best.d <= 1.0 ? best.d : 1e3 - best.gra)) best = o;
        }
        a = best.a;
      }
      // wolno stojąca sofa przy strefie ławek: kremowa, przodem do stołów bilardowych, oparciem do ławek
      let krem = false;
      {
        const lw = jest('stolik-krzesla').map(q => ({ q: q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((u, v) => u.d - v.d)[0];
        if (lw && lw.d < 4.5 && !/pod /.test(p.n)) {
          krem = true;
          const kand = p.sx > p.sy + 0.05 ? [rot + PI / 2, rot - PI / 2] : [rot, rot + PI], ile = k => Math.cos(k) * (lw.q.x - p.x) + Math.sin(k) * (lw.q.y - p.y);
          a = ile(kand[0]) <= ile(kand[1]) ? kand[0] : kand[1];
        }
      }
      if (dl > 1.3) wklej(krem ? 'sofa-krem' : 'sofa', () => seatBatch(1.9, krem ? 'leatherCream' : 'leatherBlack'), placeS(p.x, p.y, F, a, gl / 0.86, dl / 1.9));
      else wklej('fotel', () => seatBatch(0.94, 'leatherBlack'), placeS(p.x, p.y, F, a, gl / 0.86, dl / 0.94));
      shadows.push([p.x, p.y, gl + 0.15, dl + 0.15, a, 0.75, 8]);
    },
    // --- fotel: przód jak w planie (wzdłuż własnej osi) ---
    fotel(p) {
      const ziel = /zielon/.test(p.n);
      wklej(ziel ? 'fotel-zielony' : 'fotel', () => seatBatch(0.94, ziel ? 'leatherGreen' : 'leatherBlack'), placeS(p.x, p.y, F, p.kat * DEG, p.sx / 0.86, p.sy / 0.94));
      shadows.push([p.x, p.y, p.sx + 0.1, p.sy + 0.1, p.kat * DEG, 0.7, 8]);
    },
    // --- automat do darta: tyłem do najbliższej ściany ---
    dart(p) {
      const d = { N: Y1 - p.y, S: p.y - Y0, E: X1 - p.x, W: p.x - X0 }, sc = Object.keys(d).sort((a, b) => d[a] - d[b])[0], n = NORM[sc], phi = Math.atan2(n[1], n[0]);
      const nr = jest('dart').indexOf(p) % 2, gl = Math.abs(n[0]) > 0.5 ? p.ex : p.ey, sz = Math.abs(n[0]) > 0.5 ? p.ey : p.ex;
      wklej('dart' + nr, () => dartBatch(nr ? 'DART2' : 'DART1'), placeS(p.x - n[0] * 0.004, p.y - n[1] * 0.004, F, phi, gl / 0.452, sz / 0.62));
      addLight(0, p.x + n[0] * 0.65, p.y + n[1] * 0.65, Z(1.05), 0xffd890, 0.55, 2.6);
      shadows.push([p.x, p.y, gl + 0.12, sz + 0.12, phi, 0.6, 7]);
    },
    // --- piłkarzyki ---
    pilkarzyki(p) {
      const rot = p.kat * DEG, dluga = p.sx >= p.sy, r2 = rot + (dluga ? 0 : PI / 2), a = Math.max(p.sx, p.sy), b = Math.min(p.sx, p.sy);
      wklej('pilkarzyki', () => foosBatch(false), placeS(p.x, p.y, F, r2, a / 1.42, b / 0.76));
      dodatek(() => wklej('pilkarzyki-drazki', () => foosBatch(true), placeS(p.x, p.y, F, r2, a / 1.42, b / 0.76)));
      shadows.push([p.x, p.y, a + 0.05, b + 0.1, r2, 0.8, 8]);
      BLATY.push(blat(p.x, p.y, r2, a / 2, b / 2, 0.90));
    },
    // --- posadzka z płytek ---
    podloga(p) {
      const pts = przytnij(obroc(rect(-p.sx / 2, -p.sy / 2, p.sx / 2, p.sy / 2), p.x, p.y, p.kat * DEG));
      const pl = /plyt|kafl|posadz/.test(p.n);
      floorPoly(pl ? 'tiles' : 'floorTop', pts, pl ? WHITE : OLIVE, 0.002);
      // szara wykładzina między płytkami a ścianą w jasnym rogu sali
      if (pl && KF && jest('podloga')[0] === p && KF.blN && Y1 - KF.y1 > 0.05) dodatek(() => floorPoly('floorTop', rect(KF.x0, KF.y1, KF.x1, Y1), GREY, 0.002));
    },
    // --- czarny baner podwieszony pod sufitem ---
    baner(p) {
      const cienki = p.sx <= p.sy, phi = p.kat * DEG + (cienki ? 0 : PI / 2), w = cienki ? p.sy : p.sx, th = Math.max(0.02, Math.min(0.10, cienki ? p.sx : p.sy));
      const z0 = C - 0.66, z1 = C - 0.10, c = Math.cos(phi), s = Math.sin(phi);
      CB.add('black', obox(p.x, p.y, th, w, phi, z0 - 0.02, z1 + 0.02));
      for (const k of [1, -1]) CB.add('glow', vquad(p.x + k * c * (th / 2 + 0.002), p.y + k * s * (th / 2 + 0.002), z0, z1, phi + (k > 0 ? 0 : PI), w - 0.04, uvOf('BANNER')));
      for (const k of [-0.4, 0.4]) CB.add('metalGrey', cyl(0.004, 0.004, 0.10, 5, p.x - s * k * w, p.y + c * k * w, z1, true));
      LAMPY.push([p.x, p.y, w / 2 + 0.2]);
    },
    'poker-okragly'(p) { poker(p, 32); },
    'poker-hex'(p) { poker(p, 6); },
    'poker-owal'(p) { poker(p, 0); },
    // --- nieznany obiekt: prosta skrzynia w obrysie z planu, żeby nic nie znikało bez śladu ---
    inne(p) {
      R.add('woodBake', worldUV(obox(p.x, p.y, p.sx, p.sy, p.kat * DEG, F, Z(0.75))));
      shadows.push([p.x, p.y, p.sx + 0.1, p.sy + 0.1, p.kat * DEG, 0.6, 8]);
    }
  };
  // stoły pokerowe: seg = 32 okrągły, 6 sześciokątny, 0 owalny
  function poker(p, seg) {
    const rot = p.kat * DEG, M = place(p.x, p.y, F, rot), sr = Math.min(p.sx, p.sy), krz = [];
    const W = (x, y) => [p.x + x * Math.cos(rot) - y * Math.sin(rot), p.y + x * Math.sin(rot) + y * Math.cos(rot)];
    if (seg) {
      // obrys z planu obejmuje krzesła: blat ok. 1,5 m przy obrysie 2,5 m
      const rb = Math.max(0.45, sr / 2 - 0.50) + (seg < 12 ? 0.05 : 0), rc = Math.sqrt(sr * sr / 4 - KRZ.bok * KRZ.bok) - KRZ.tyl;
      stamp(R, wzor('poker' + seg + '-' + rb.toFixed(3), () => pokerRoundBatch(rb, seg)), M);
      for (let k = 0; k < 6; k++) { const an = k * PI / 3; krz.push([rc * Math.cos(an), rc * Math.sin(an), an + PI]); }
      BLATY.push(blat(p.x, p.y, rot, rb * 0.85, rb * 0.85, 0.76));
      dodatek(() => pole(p.x, p.y, sr / 2 + 0.42, sr / 2 + 0.42, rot + PI / 8));
    } else {
      // owal: obrys z planu to sam blat, krzesła stoją dookoła niego
      stamp(R, wzor('poker-owal' + p.sx + 'x' + p.sy, () => pokerOvalBatch(p.sx, p.sy)), M);
      const dy = p.sy / 2 + 0.08 + KRZ.przod, dx = p.sx / 2 + 0.08 + KRZ.przod, xs = Math.max(0.3, (p.sx - p.sy) / 2);
      krz.push([-xs, dy, -PI / 2], [xs, dy, -PI / 2], [-xs, -dy, PI / 2], [xs, -dy, PI / 2], [dx, 0, PI], [-dx, 0, 0]);
      BLATY.push(blat(p.x, p.y, rot, p.sx / 2 - 0.08, p.sy / 2 - 0.05, 0.76));
      dodatek(() => pole(p.x, p.y, p.sx / 2 + 0.95, p.sy / 2 + 0.95, rot));
    }
    const stawKrzesla = () => krz.forEach(k => { const q = W(k[0], k[1]); stamp(R, wzor('krzeslo-pokerowe', pokerChairBatch), place(q[0], q[1], F, rot + k[2])); shadows.push([q[0], q[1], 0.5, 0.5, rot + k[2], 0.5, 6]); });
    if (seg) stawKrzesla(); else dodatek(stawKrzesla);
    shadows.push([p.x, p.y, (seg ? sr - 1.0 : p.sx) + 0.15, (seg ? sr - 1.0 : p.sy) + 0.15, rot, 0.6, 9]);
    dodatek(() => lampka(p.x, p.y, 0.30, Z(1.74), WARM, 1.7, 4.8));
    (PKT.poker || (PKT.poker = [])).push([p.x, p.y]);
  }

  // ---------- obiekty planu po kolei ----------
  for (const p of OB) {
    if (p.sc || p.rodzaj === 'mur') continue;          // ściany, okna, drzwi i logo są już zbudowane
    plan(p, BUD[p.rodzaj] || BUD.inne);
  }
  // lampa nad piłkarzykami: jedna na parę stojącą obok siebie
  {
    const pk = jest('pilkarzyki'), uzyte = [];
    pk.forEach((p, i) => {
      if (uzyte[i]) return;
      let x = p.x, y = p.y, rot = p.kat * DEG + (p.sx >= p.sy ? 0 : PI / 2);
      const j = pk.findIndex((q, k) => k > i && !uzyte[k] && odl(p, q) < 2.6);
      if (j > 0) { uzyte[j] = true; x = (p.x + pk[j].x) / 2; y = (p.y + pk[j].y) / 2; rot = Math.atan2(pk[j].y - p.y, pk[j].x - p.x); }
      wklej('lampa-pilkarzyki', () => { const w = new Batch(), lb = lampBatch(1, w); for (const k in w.b) lb.b[k] = (lb.b[k] || []).concat(w.b[k]); return lb; }, place(x, y, LAMP_Z + 0.25, rot), CB);
      for (const u of [-0.4, 0.4]) addLight(1, x + Math.cos(rot) * u, y + Math.sin(rot) * u, LAMP_Z + 0.25, WARM, IL, 7);
      LAMPY.push([x, y, 1.0]);
    });
  }

  // ---------- plakaty i zdjęcia na wolnych odcinkach ścian ----------
  {
    const PL = ['P6', 'P1', 'P3', 'P0', 'P4', 'P2', 'P5'], RAM = ['frameDark', 'frameGold', 'frameRed'];
    let nrP = 0, nrF = 0, nr = 0;
    for (const sc of ['N', 'E', 'S', 'W']) {
      const f = SC[sc], a = lim(sc)[0], b = lim(sc)[1];
      let wolne = [[a + 0.35, b - 0.35]];
      for (const q of NA[sc]) wolne = odejmij(wolne, q.u - q.w / 2 - 0.25, q.u + q.w / 2 + 0.25);
      for (const q of OB) if (!q.sc && WYSOKIE[q.rodzaj] && doSciany(q, sc) < 0.6) { const w = wzdluz(q, sc); wolne = odejmij(wolne, w[0] - 0.2, w[1] + 0.2); }
      for (const q of DOD[sc]) wolne = odejmij(wolne, q[0], q[1]);
      for (const g of wolne) {
        const len = g[1] - g[0]; if (len < 1.0) continue;
        const n = Math.max(1, Math.round(len / 4.4));
        for (let k = 0; k < n; k++, nr++) {
          const uc = g[0] + (k + 0.5) * len / n;
          if (len / n >= 2.3 && nr % 2 === 0) for (let j = -1; j <= 1; j++, nrF++) poster(R, f, uc + j * 0.7, Z(1.55 + ((j + 1) % 2) * 0.42), 0.38, 0.38, 'PH' + (nrF % 8), nrF % 3 ? 'frameDark' : 'frameRed');
          else { poster(R, f, uc, Z(1.72), 0.5, 0.67, PL[nrP % 7], RAM[nrP % 3]); nrP++; }
        }
      }
    }
  }

  // ---------- klimatyzatory kasetonowe i czujki na suficie (omijają lampy, podciągi i bryły) ----------
  {
    const wRect = (o, x, y, m) => { const ux = x - o.x, uy = y - o.y; return Math.abs(ux * o.c + uy * o.s) < o.a + m && Math.abs(uy * o.c - ux * o.s) < o.b + m; };
    const stoly = ALL.map(t => ({ x: t.x, y: t.y, c: Math.cos(t.r), s: Math.sin(t.r), a: 1.6, b: 0.2 }));
    const wolne = (x, y, m) => {
      if (x < X0 + 0.8 || x > X1 - 0.8 || y < Y0 + 0.8 || y > Y1 - 0.8) return false;
      for (const o of stoly) if (wRect(o, x, y, m)) return false;
      for (const o of BRYLY) if (wRect(o, x, y, m)) return false;
      for (const l of LAMPY) if (Math.hypot(x - l[0], y - l[1]) < l[2] + m) return false;
      for (const b of PODCIAGI) if (x > Math.min(b[0], b[2]) - 0.22 - m && x < Math.max(b[0], b[2]) + 0.22 + m && y > Math.min(b[1], b[3]) - 0.22 - m && y < Math.max(b[1], b[3]) + 0.22 + m) return false;
      return true;
    };
    const szukaj = (x, y, m) => { for (let r = 0; r <= 3.01; r += 0.3) for (let k = 0; k < (r ? 12 : 1); k++) { const an = k * PI / 6, qx = x + r * Math.cos(an), qy = y + r * Math.sin(an); if (wolne(qx, qy, m)) return [qx, qy]; } return null; };
    const nx = Math.max(2, Math.round((X1 - X0) / 7.5)), ny = Math.max(1, Math.round((Y1 - Y0) / 7));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const q = szukaj(X0 + (i + 0.5) * (X1 - X0) / nx + (j % 2 ? 0.9 : -0.9), Y0 + (j + 0.5) * (Y1 - Y0) / ny + (i % 2 ? 0.7 : -0.5), 0.5);
      if (!q) continue;
      CB.add('acWhite', box(0.92, 0.92, 0.04, q[0], q[1], C - 0.02));
      CB.add('acTex', hquad(q[0], q[1], C - 0.043, 0.90, 0.90, false));
      LAMPY.push([q[0], q[1], 0.7]);
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const q = szukaj(X0 + (i + 0.5) * (X1 - X0) / nx + (j % 2 ? -2.2 : 2.4), Y0 + (j + 0.5) * (Y1 - Y0) / ny + (i % 2 ? -2.0 : 2.2), 0.1);
      if (q) CB.add('acWhite', cyl(0.05, 0.062, 0.028, 14, q[0], q[1], C - 0.028));
    }
  }

  // ---------- stoły w tle: instancje modelu, numery, lampy ----------
  {
    const mats = STOLY.map(t => place(t.x, t.y, 0, t.r));
    if (mats.length) {
      tableBatch().instanced(group, 'stoly', mats);
      const NB = new Batch();
      STOLY.forEach((t, i) => { for (const s of [-1, 1]) NB.add('numbers', xf(numberDisc(t.nr, s), mats[i])); });
      NB.meshes(group, 'numery');
      const wires = new Batch(), lb = lampBatch(2, wires);
      for (const k in wires.b) lb.b[k] = (lb.b[k] || []).concat(wires.b[k]);
      lb.instanced(ceilGroup, 'lampy', STOLY.map(t => place(t.x, t.y, LAMP_Z, t.r)));
    }
  }
  // ---------- bile, kreda i odłożony kij na kilku stołach ----------
  if (STOLY.length) {
    const BR = 0.0286, COL = [0xf2c318, 0x1c4fb0, 0xc8202c, 0x5a2a8a, 0xf07a1c, 0x1f8a4a, 0x7a1c22, 0x141414];
    const balls = [], Rb = rng(321), N = STOLY.length;
    const put = (ti, x, y, col) => { const t = STOLY[ti], c = Math.cos(t.r), s = Math.sin(t.r); balls.push([t.x + c * x - s * y, t.y + s * x + c * y, col]); };
    const rack = ti => {
      let k = 0;
      for (let i = 0; i < 5; i++) for (let j = 0; j <= i; j++) put(ti, TB.L / 4 + i * BR * 1.74, (j - i / 2) * BR * 2.02, i === 2 && j === 1 ? COL[7] : COL[(k++) % 7]);
      put(ti, -TB.L / 4 - 0.12, 0.06, 0xf4f1e6);
    };
    const spread = (ti, n) => {
      const got = [];
      for (let i = 0; i < n; i++) {
        let x, y, ok, tries = 0;
        do { x = (Rb() - 0.5) * (TB.L - 0.3); y = (Rb() - 0.5) * (TB.W - 0.3); ok = got.every(g => Math.hypot(g[0] - x, g[1] - y) > 0.09); } while (!ok && ++tries < 30);
        got.push([x, y]); put(ti, x, y, i === 0 ? 0xf4f1e6 : i === 1 ? COL[7] : COL[i % 7]);
      }
    };
    rack(0); if (N > 4) rack(4); if (N > 9) rack(9); if (N > 2) spread(2, 7); if (N > 6) spread(6, 9);
    const sph = track(new THREE.SphereGeometry(BR, 14, 9)); sph.rotateX(PI / 2);
    const im = track(new THREE.InstancedMesh(sph, MAT.ball, balls.length));
    const dsc = track(new THREE.CircleGeometry(BR * 1.05, 12));
    const sh = track(new THREE.InstancedMesh(dsc, MAT.ballShadow, balls.length));
    const col = new THREE.Color();
    balls.forEach((b, i) => {
      im.setMatrixAt(i, mTmp.makeTranslation(b[0], b[1], BR)); im.setColorAt(i, col.setHex(b[2]));
      sh.setMatrixAt(i, mTmp.makeTranslation(b[0] + 0.003, b[1] + 0.003, 0.002));
    });
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; sh.instanceMatrix.needsUpdate = true;
    im.frustumCulled = sh.frustumCulled = false; im.name = 'bile'; sh.name = 'bile-cien';
    group.add(im, sh);
    STOLY.forEach((t, i) => {
      const m = place(t.x, t.y, 0, t.r);
      R.add('chalk', xf(box(0.022, 0.022, 0.022, (i % 2 ? -0.55 : 0.62), (i % 3 ? 1 : -1) * (TB.Bo - 0.062), TB.zr + 0.011), m));
    });
    for (const ti of [1, 7]) if (ti < N) {
      const m = place(STOLY[ti].x, STOLY[ti].y, 0, STOLY[ti].r), zc = TB.zr + 0.0125;
      const butt = new THREE.CylinderGeometry(0.0125, 0.0148, 0.56, 8); butt.translate(0, -0.455, 0);
      const shaft = new THREE.CylinderGeometry(0.0064, 0.0125, 0.91, 8); shaft.translate(0, 0.28, 0);
      for (const g of [butt, shaft]) { g.rotateZ(ti === 1 ? -0.5 : 0.42); g.translate(ti === 1 ? 0.5 : -0.45, 0, zc); g.applyMatrix4(m); }
      R.add('cueDark', butt); R.add('cueLight', shaft);
    }
  }
  // ---------- lampa nad stołem do gry (osobny obiekt, ukrywany w update) ----------
  {
    const n = Math.max(2, Math.round(TL * 1.2 / 1.55));
    const wires = new Batch(), lb = lampBatch(n, wires);
    for (const k in wires.b) lb.b[k] = (lb.b[k] || []).concat(wires.b[k]);
    const gs = lb.geoms();
    for (const k in gs) { const m = new THREE.Mesh(gs[k], MAT[k]); m.position.z = LAMP_Z; m.name = 'lampa-gry:' + k; lampGroup.add(m); }
  }
  // ---------- grzejniki (instancje) i sprzątanie wzorców ----------
  if (radiators.length) radiatorBatch().instanced(group, 'grzejniki', radiators);
  for (const k in WZORY) { const b = WZORY[k].b; for (const m in b) for (const g of b[m]) g.dispose(); }

  // ==========================================================================
  //  MAPA ŚWIATŁA PODŁOGI: plamy pod lampami z cieniami stołów, mebli i filarów
  // ==========================================================================
  (function bakeFloor() {
    const W = FLW, Hh = FLH, ctx = cvFL.getContext('2d'), img = ctx.createImageData(W, Hh), d = img.data;
    const HT = TB.zr - F;                        // wysokość ram stołów nad podłogą
    // przesłony poziome: blaty stołów bilardowych i mebli (każda na swojej wysokości)
    const OCC = ALL.map(t => ({ x: t.x, y: t.y, c: Math.cos(t.r), s: Math.sin(t.r), a: t.game ? TL / 2 + 0.18 : TB.A, b: t.game ? TW / 2 + 0.18 : TB.Bo, h: HT })).concat(BLATY);
    // przesłona pełnej wysokości: czy odcinek światło–punkt przecina prostokąt bryły
    const tnie = (o, x0, y0, x1, y1) => {
      const ax = (x0 - o.x) * o.c + (y0 - o.y) * o.s, ay = (y0 - o.y) * o.c - (x0 - o.x) * o.s;
      const dx = (x1 - o.x) * o.c + (y1 - o.y) * o.s - ax, dy = (y1 - o.y) * o.c - (x1 - o.x) * o.s - ay;
      let t0 = 0, t1 = 1;
      if (Math.abs(dx) < 1e-9) { if (Math.abs(ax) > o.a) return false; }
      else { let u0 = (-o.a - ax) / dx, u1 = (o.a - ax) / dx; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) return false; }
      if (Math.abs(dy) < 1e-9) { if (Math.abs(ay) > o.b) return false; }
      else { let u0 = (-o.b - ay) / dy, u1 = (o.b - ay) / dy; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) return false; }
      return true;
    };
    // odbicie od sukna (rodzaj 2) wraca z sufitu jako szeroka, słaba poświata bez cieni
    const LS = LIGHTS.map(L => {
      const R1 = Math.sqrt(L.R2) + 2, up = L.k === 2, blisko = o => Math.hypot(o.x - L.x, o.y - L.y) < R1;
      return { x: L.x, y: L.y, h: up ? H : L.z - F, k: L.k, r: L.r, g: L.g, b: L.b, R2: up ? 49 : L.R2, occ: up ? [] : OCC.filter(blisko), blk: up ? [] : BRYLY.filter(blisko) };
    });
    const buf = new Float32Array(W * Hh * 3);
    for (let j = 0; j < Hh; j++) {
      const y = Y1 - (j + 0.5) / Hh * (Y1 - Y0);
      const row = LS.filter(L => (y - L.y) * (y - L.y) < L.R2);
      for (let i = 0; i < W; i++) {
        const x = X0 + (i + 0.5) / W * (X1 - X0);
        let r = 0.014, g = 0.011, b = 0.012;
        for (let q = 0; q < row.length; q++) {
          const L = row[q], dx = x - L.x, dy = y - L.y, h = L.h, d2 = dx * dx + dy * dy + h * h;
          if (d2 >= L.R2) continue;
          const cs = h / Math.sqrt(d2), f = 1 - d2 / L.R2;
          let e = 1;
          if (L.k === 1) { e = Math.min(1, Math.max(0, (cs - 0.50) / 0.32)); e = e * e * (3 - 2 * e); if (e <= 0) continue; }
          if (L.k !== 2) {
            const oc = L.occ, bl = L.blk;
            let hit = false;
            for (let m = 0; m < oc.length; m++) {          // cień blatu: gdzie promień przecina płaszczyznę blatu
              const o = oc[m]; if (h <= o.h) continue;
              const t = (h - o.h) / h, ux = L.x + dx * t - o.x, uy = L.y + dy * t - o.y;
              if (Math.abs(ux * o.c + uy * o.s) < o.a && Math.abs(uy * o.c - ux * o.s) < o.b) { hit = true; break; }
            }
            if (!hit) for (let m = 0; m < bl.length; m++) if (tnie(bl[m], L.x, L.y, x, y)) { hit = true; break; }
            if (hit) continue;
          }
          const w = (cs * 0.85 + 0.15) * e * f * f / (d2 + 0.4);
          r += L.r * w; g += L.g * w; b += L.b * w;
        }
        const p = (j * W + i) * 3;
        buf[p] = r; buf[p + 1] = g; buf[p + 2] = b;
      }
    }
    // rozmycie (półcień lamp): dwa przebiegi uśredniania w poziomie i w pionie
    const tmp = new Float32Array(buf.length), RB = 2, NB = 2 * RB + 1;
    const blur = (src, dst, n, m, sn, sm) => {       // n linii po m próbek; sn, sm – kroki w tablicy
      for (let a = 0; a < n; a++) for (let c = 0; c < 3; c++) {
        const o = a * sn + c;
        let acc = 0;
        for (let k = -RB; k <= RB; k++) acc += src[o + Math.min(m - 1, Math.max(0, k)) * sm];
        for (let k = 0; k < m; k++) {
          dst[o + k * sm] = acc / NB;
          acc += src[o + Math.min(m - 1, k + RB + 1) * sm] - src[o + Math.max(0, k - RB) * sm];
        }
      }
    };
    for (let pass = 0; pass < 2; pass++) { blur(buf, tmp, Hh, W, W * 3, 3); blur(tmp, buf, W, Hh, 3, W * 3); }
    const enc = v => 255 * Math.pow(Math.min(1, v / FL_MAX), 1 / 2.2);
    for (let p = 0, q = 0; q < W * Hh; q++, p += 3) { d[q * 4] = enc(buf[p]); d[q * 4 + 1] = enc(buf[p + 1]); d[q * 4 + 2] = enc(buf[p + 2]); d[q * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    // miękkie cienie przy ścianach, filarach i meblach – mnożone przez mapę światła
    const ao = canvas(W, Hh), c2 = ao.getContext('2d'), sx = W / (X1 - X0), sy = Hh / (Y1 - Y0), BIG = 4000;
    c2.fillStyle = '#fff'; c2.fillRect(0, 0, W, Hh);
    const soft = (x, y, w, dd, rot, alpha, blur) => {
      c2.save();
      c2.shadowColor = 'rgba(0,0,0,' + alpha + ')'; c2.shadowBlur = blur; c2.shadowOffsetX = BIG; c2.shadowOffsetY = 0;
      c2.setTransform(sx, 0, 0, -sy, -X0 * sx - BIG, Y1 * sy);
      c2.translate(x, y); c2.rotate(rot);
      c2.fillStyle = '#000'; c2.fillRect(-w / 2, -dd / 2, w, dd);
      c2.restore();
    };
    const WX = X1 - X0, WY = Y1 - Y0, xm = (X0 + X1) / 2, ym = (Y0 + Y1) / 2;
    soft(xm, Y1 + 0.35, WX + 2, 1.0, 0, 0.5, 16); soft(xm, Y0 - 0.35, WX + 2, 1.0, 0, 0.5, 16);
    soft(X1 + 0.35, ym, 1.0, WY + 2, 0, 0.5, 16); soft(X0 - 0.35, ym, 1.0, WY + 2, 0, 0.5, 16);
    for (const s of shadows) soft(s[0], s[1], s[2], s[3], s[4], s[5], s[6]);
    ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(ao, 0, 0); ctx.globalCompositeOperation = 'source-over';
    T.floorLight.needsUpdate = true;
  })();

  // ==========================================================================
  //  SIATKI I ŚWIATŁA
  // ==========================================================================
  FL.meshes(group, 'podloga', true);
  R.meshes(group, 'sala');
  CB.meshes(ceilGroup, 'sufit');

  // światła rzeczywiste: słabe rozproszone i najwyżej cztery punktowe bez cieni (reszta nastroju jest wypalona)
  const hemi = new THREE.HemisphereLight(0xffe6c0, 0x5a2a26, 0.07);
  hemi.position.set(0, 0, 1);                 // „niebo” wzdłuż osi Z
  const mkPoint = (col, int, dist, x, y, z) => { const l = new THREE.PointLight(col, int, dist, 2); l.position.set(x, y, z); l.castShadow = false; return l; };
  const lights = [hemi];
  if (PKT.bar) lights.push(mkPoint(0xffa040, 5, 7, PKT.bar[0], PKT.bar[1], Z(1.9)));                 // bar
  if (PKT.okna) lights.push(mkPoint(0xfff0a0, 4, 6.5, PKT.okna[0], PKT.okna[1], Z(1.7)));            // okna z napisem
  if (PKT.logo) lights.push(mkPoint(0xffe8c8, 4, 6.5, PKT.logo[0], PKT.logo[1], Z(1.9)));            // tablica z logo
  if (PKT.poker) {                                                                                    // stoły pokerowe: światło między dwoma najbliższymi sobie
    let a = PKT.poker[0], b = a, dm = 1e9;
    for (let i = 0; i < PKT.poker.length; i++) for (let j = i + 1; j < PKT.poker.length; j++) { const q = Math.hypot(PKT.poker[i][0] - PKT.poker[j][0], PKT.poker[i][1] - PKT.poker[j][1]); if (q < dm) { dm = q; a = PKT.poker[i]; b = PKT.poker[j]; } }
    if (dm > 6) b = a;
    lights.push(mkPoint(0xffd9a0, 4.5, 7, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Z(2.0)));
  } else if (PKT.wejscie) lights.push(mkPoint(0xffc878, 3.5, 6, PKT.wejscie[0], PKT.wejscie[1], Z(1.9)));
  lights.forEach(l => { l.name = 'Sala:swiatlo'; group.add(l); });

  group.traverse(o => { if (o.isMesh && !o.matrixAutoUpdate) o.updateMatrix(); });

  // ==========================================================================
  //  INTERFEJS
  // ==========================================================================
  const camPos = new V3();
  function update(camera) {
    if (!camera) return;
    camera.getWorldPosition(camPos);
    group.updateWorldMatrix(true, false);
    group.worldToLocal(camPos);
    lampGroup.visible = camPos.z <= LAMP_Z - 0.1;        // lampa nad stołem do gry nie może zasłaniać widoku
    ceilGroup.visible = camPos.z < C - 0.02;             // z góry sufit, podciągi i lampy znikają
  }
  function dispose() {
    if (group.parent) group.parent.remove(group);
    for (const o of trash) { if (o && o.dispose) o.dispose(); }
    trash.length = 0;
  }
  function triangles() {
    let n = 0;
    group.traverse(o => { if (o.isMesh) { const g = o.geometry, c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += c * (o.isInstancedMesh ? o.count : 1); } });
    return Math.round(n);
  }

  return {
    group: group, update: update, dispose: dispose,
    info: {
      triangles: triangles, textures: Object.keys(T).length, ceilingZ: C, lampZ: LAMP_Z,
      tables: STOLY.map(t => ({ nr: t.nr, x: t.x, y: t.y, kat: t.r / DEG })),
      pillars: OB.filter(p => p.rodzaj === 'filar' || p.rodzaj === 'filar-kije' || p.rodzaj === 'kolumna').length, lights: lights.length,
      bounds: { x0: X0, x1: X1, y0: Y0, y1: Y1 },
      plan: ZB                                // co zbudowano dla każdego obiektu planu (obrys we własnych osiach)
    }
  };
}

root.SalaProc = { build: build, UKLAD: UKLAD, rodzaj: rodzaj };
})(typeof window !== 'undefined' ? window : this);

/* ============================================================================
 * Sala ArenA, wersja 4 — sala zbudowana w Blenderze z wypalonym światłem.
 * Geometria i tekstury leżą w plikach sala-dane-N.js (tworzy je blender/sala.py + blender/pakuj.js),
 * doczytywanych w tle. Interfejs bez zmian:
 *   const sala = Sala.build(THREE, { floorZ, tableL, tableW, maxAniso, uklad });
 *   scene.add(sala.group); sala.update(camera); sala.dispose(); sala.info...
 * Nowe pole sala.wersja rośnie, gdy zawartość sali się zmienia (po doczytaniu danych) –
 * scena liczy wtedy odbicia od nowa.
 * Sala z planu (SalaProc, wersja 3) zostaje jako zapas: gdy stoły w planie zapisanym w przeglądarce
 * stoją inaczej niż w sali wypalonej, gdy brakuje plików danych, albo na życzenie (?sala=stara).
 * Przełączniki: ?sala=stara | ?sala=nowa, ?salak=1.0 (jasność sali), ?salatex=male | pelne (wielkość tekstur);
 * to samo w localStorage: bilard-sala-tryb, bilard-sala-jasnosc, bilard-sala-tekstury.
 * Na telefonach (ekran dotykowy o krótszym boku do 500 punktów) tekstury sali są zmniejszane o połowę – cztery razy mniej pamięci.
 * ========================================================================== */
(function (root) {
'use strict';
const Proc = root.SalaProc, DOC = typeof document !== 'undefined' ? document : null;
const BASE = (function () { const s = DOC && DOC.currentScript && DOC.currentScript.src || ''; return s.replace(/[^\/]*$/, ''); })();
const QS = typeof location !== 'undefined' ? location.search : '';
const ls = k => { try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (e) { return null; } };
const par = (re, k) => { const m = re.exec(QS); return m ? m[1] : ls(k); };
const MALE = (function () { const t = par(/[?&]salatex=(\w+)/, 'bilard-sala-tekstury'); if (t === 'male') return true; if (t === 'pelne') return false;
  try { return (root.navigator && root.navigator.maxTouchPoints > 1) && Math.min(root.screen.width, root.screen.height) <= 500; } catch (e) { return false; } })();
const JASNOSC = 1.0;                              // domyślna jasność sali względem stołu do gry
let stan = 0, czekaja = [], BUF = null;          // stan: 0 nic, 1 ładuje, 2 gotowe, -1 brak danych

function skrypt(n, ok, err) { const e = DOC.createElement('script'); e.src = BASE + 'sala-dane-' + n + '.js'; e.async = true; e.onload = ok; e.onerror = err; DOC.head.appendChild(e); }
function laduj(cb) {
  if (stan === 2) return cb(root.SalaDane); if (stan === -1 || !DOC) return cb(null);
  czekaja.push(cb); if (stan === 1) return; stan = 1;
  const koniec = ok => { if (stan !== 1) return; stan = ok ? 2 : -1; const c = czekaja; czekaja = []; c.forEach(f => f(ok ? root.SalaDane : null)); };
  skrypt(1, () => {
    const d = root.SalaDane; if (!d || !d.meta) return koniec(false);
    let left = d.meta.pliki - 1; if (left <= 0) return koniec(true);
    for (let i = 2; i <= d.meta.pliki; i++) skrypt(i, () => { if (--left === 0) koniec(true); }, () => koniec(false));
  }, () => koniec(false));
}
function bufor(d) {
  if (BUF) return BUF;
  const s = atob(d.geo), n = s.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = s.charCodeAt(i);
  d.geo = null; return (BUF = u.buffer);
}

// stoły zapisanego planu muszą stać tak jak w sali wypalonej (z dokładnością do 15 cm i 3°)
function zgodny(u) {
  if (!u || !Array.isArray(u.stoly)) return true;
  const w = (Proc.UKLAD && Proc.UKLAD.stoly) || []; if (u.stoly.length !== w.length) return false;
  const kat = (a, b) => { let d = Math.abs(((a - b) % 180 + 180) % 180); return Math.min(d, 180 - d); };
  return u.stoly.every(s => w.some(t => Math.hypot(s.x - t.x, s.y - t.y) < .15 && kat(s.kat || 0, t.kat || 0) < 3));
}

function build(THREE, opts) {
  opts = opts || {};
  const tryb = par(/[?&]sala=(\w+)/, 'bilard-sala-tryb');
  if (!DOC || tryb === 'stara' || (tryb !== 'nowa' && !zgodny(opts.uklad))) return Proc.build(THREE, opts);
  const FZ = opts.floorZ === undefined ? -.79 : opts.floorZ, C = FZ + 2.75, LAMP_Z = FZ + 1.95;
  const K = Math.max(.2, Math.min(4, parseFloat(par(/[?&]salak=([\d.]+)/, 'bilard-sala-jasnosc')) || JASNOSC));
  const group = new THREE.Group(); group.name = 'sala'; group.visible = false;
  const U = Proc.UKLAD || {}, sl = U.sala || { x0: -15.65, x1: 14.35, y0: -6.9, y1: 8.85 };
  const zasoby = { g: [], m: [], t: [] }, ukryj = { lampa0: [], sufit: [] };
  let zapas = null, zwolniona = false, ntex = 0, t0 = (root.performance || Date).now();
  const info = {
    triangles: () => { let n = 0; group.traverse(o => { if (o.isMesh) { const g = o.geometry, c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += c * (o.isInstancedMesh ? o.count : 1); } }); return Math.round(n); },
    textures: 0, ceilingZ: C, lampZ: LAMP_Z, lights: 0, pillars: 0, czasy: {}, plan: [], wypalona: true, gotowa: false, maleTekstury: MALE,
    tables: (U.stoly || []).map(t => ({ nr: t.nr, x: t.x, y: t.y, kat: t.kat || 0 })),
    bounds: { x0: sl.x0, x1: sl.x1, y0: sl.y0, y1: sl.y1 }
  };
  const S = { group: group, info: info, wersja: 0, update: update, dispose: dispose };

  function update(camera) {
    if (zapas) return zapas.update && zapas.update(camera);
    const z = camera.position.z, l = z <= LAMP_Z - .1, s = z < C - .02;
    for (const o of ukryj.lampa0) o.visible = l;
    for (const o of ukryj.sufit) o.visible = s;
  }
  function dispose() {
    zwolniona = true; if (zapas && zapas.dispose) zapas.dispose();
    zasoby.g.forEach(x => x.dispose()); zasoby.m.forEach(x => x.dispose()); zasoby.t.forEach(x => x.dispose());
    zasoby.g = []; zasoby.m = []; zasoby.t = []; group.clear();
  }
  function stara() {                                           // brak danych: sala z planu w tej samej grupie
    if (zwolniona) return;
    zapas = Proc.build(THREE, opts); group.add(zapas.group); group.visible = true;
    Object.assign(info, zapas.info, { wypalona: false, gotowa: true }); S.wersja++;
  }
  function zloz(d) {
    if (zwolniona) return; if (!d) return stara();
    const t1 = (root.performance || Date).now();
    const M = d.meta, buf = bufor(d), T = {}, MAT = {}, aniso = Math.max(1, Math.min(opts.maxAniso || 4, 8));
    let czeka = 0, start = false;
    const gotowe = () => { if (zwolniona || !start || czeka > 0) return; group.visible = true; info.gotowa = true; info.textures = ntex; info.czasy.razem = Math.round((root.performance || Date).now() - t0); S.wersja++; };
    const tex = (nazwa, rodz) => {                             // rodz: 'atlas' | 'lm' | 'det'
      const k = nazwa + '|' + rodz; if (T[k]) return T[k];
      const img = new Image(), t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; ntex++; czeka++;
      if (rodz === 'det') { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; }
      else if (rodz === 'lm') { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.channel = 1; }
      else t.anisotropy = Math.min(aniso, 4);
      img.onload = () => {
        if (MALE && rodz !== 'det' && img.width > 1024) { try { const c = DOC.createElement('canvas'); c.width = img.width >> 1; c.height = img.height >> 1; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); t.image = c; } catch (e) {} }
        t.needsUpdate = true; czeka--; gotowe(); };
      img.onerror = () => { czeka--; gotowe(); };
      img.src = d.tex[nazwa]; zasoby.t.push(t); return (T[k] = t);
    };
    const mat = key => {
      if (MAT[key]) return MAT[key];
      const m = M.materialy[key], sk = (m.skala || M.skala || 2) * K; let o;
      if (m.typ === 'lm') o = new THREE.MeshBasicMaterial({ map: tex('det_' + m.detal, 'det'), lightMap: tex(m.lm, 'lm'), lightMapIntensity: Math.PI * sk, color: new THREE.Color().setRGB(m.kolor[0], m.kolor[1], m.kolor[2]) });
      else o = new THREE.MeshBasicMaterial({ map: tex(m.tex, 'atlas'), color: new THREE.Color().setRGB(sk, sk, sk) });
      zasoby.m.push(o); return (MAT[key] = o);
    };
    const mx = new THREE.Matrix4(), col = new THREE.Color();
    // miękki cień pod każdą bilą na stołach w tle: jeden wspólny płatek z przezroczystą plamą
    const cienie = (s, c) => {
      const cv = DOC.createElement('canvas'); cv.width = cv.height = 64; const q = cv.getContext('2d'), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(.45, 'rgba(0,0,0,.75)'); gr.addColorStop(.75, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64);
      const t = new THREE.CanvasTexture(cv), g = new THREE.PlaneGeometry(c.r * 2, c.r * 2), m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const im = new Float32Array(buf, s.inst[0], s.ile * 16), b = new THREE.InstancedMesh(g, m, s.ile), tz = new THREE.Matrix4().makeTranslation(0, 0, c.z);
      for (let i = 0; i < s.ile; i++) { mx.fromArray(im, i * 16); mx.multiply(tz); b.setMatrixAt(i, mx); }
      b.instanceMatrix.needsUpdate = true; b.computeBoundingSphere(); b.name = 'cienie bil'; b.renderOrder = 1; b.matrixAutoUpdate = false; group.add(b);
      zasoby.g.push(g); zasoby.m.push(m); zasoby.t.push(t);
    };
    for (const s of M.siatki) {
      const g = new THREE.BufferGeometry(), q = new Uint16Array(buf, s.pos[0], s.n * 3), p = new Float32Array(s.n * 3);
      const a = s.min, r = [(s.max[0] - a[0]) / 65535, (s.max[1] - a[1]) / 65535, (s.max[2] - a[2]) / 65535];
      for (let i = 0, j = 0; i < s.n; i++, j += 3) { p[j] = a[0] + q[j] * r[0]; p[j + 1] = a[1] + q[j + 1] * r[1]; p[j + 2] = a[2] + q[j + 2] * r[2]; }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      if (s.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, s.uv[0], s.n * 2), 2));
      if (s.uv1) g.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(buf, s.uv1[0], s.n * 2), 2, true));
      g.setIndex(new THREE.BufferAttribute(s.i32 ? new Uint32Array(buf, s.idx[0], s.tr * 3) : new Uint16Array(buf, s.idx[0], s.tr * 3), 1));
      zasoby.g.push(g);
      let me;
      if (s.inst) {
        const im = new Float32Array(buf, s.inst[0], s.ile * 16), kc = s.kol ? new Float32Array(buf, s.kol[0], s.ile * 3) : null;
        me = new THREE.InstancedMesh(g, mat(s.mat), s.ile);
        for (let i = 0; i < s.ile; i++) { mx.fromArray(im, i * 16); me.setMatrixAt(i, mx); if (kc) me.setColorAt(i, col.setRGB(kc[i * 3], kc[i * 3 + 1], kc[i * 3 + 2])); }
        me.instanceMatrix.needsUpdate = true; if (me.instanceColor) me.instanceColor.needsUpdate = true;
        me.computeBoundingSphere();
      } else me = new THREE.Mesh(g, mat(s.mat));
      me.name = s.nazwa; me.matrixAutoUpdate = false; group.add(me);
      if (s.inst && /\|bila\*?$/.test(s.nazwa) && M.info && M.info.cienBil) cienie(s, M.info.cienBil);
      if (ukryj[s.grupa]) ukryj[s.grupa].push(me);
    }
    if (FZ !== -.79) group.position.z = FZ + .79;
    if (M.info) { info.pillars = M.info.pillars || 0; info.plan = M.info.plan || []; }
    info.czasy.geometria = Math.round((root.performance || Date).now() - t0); info.czasy.skladanie = Math.round((root.performance || Date).now() - t1);
    start = true; gotowe();
  }
  laduj(zloz);
  return S;
}

root.Sala = { build: build, UKLAD: Proc.UKLAD, rodzaj: Proc.rodzaj, proc: Proc, wypalona: true };
})(typeof window !== 'undefined' ? window : this);
