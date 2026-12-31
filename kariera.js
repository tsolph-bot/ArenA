// Kariera: silnik trybu kariery (czysta logika, bez ekranu). Dane tourów: kariera-dane-*.js (KarieraDane.snooker, KarieraDane.bilard).
//
// DANE TOURU:
//   { id, nazwa, waluta, sezon0, sezonRok, start: { kasa }, dlug, rangi: [{ id, n, dyst }], koszty: { REGION: kwota, inne },
//     listy: [{ id, n, typ: 'kasa'|'pkt', okno: 1|2, flaga: 'rank', am }],      pierwsza lista jest główna; am = lista amatorów
//     praca: { am, pro }  stały dochód tygodniowy poza stołem;  premie: [{ n, ev: [id...], kw }]  premia dla najlepszego w serii turniejów
//     karty: { top, rok, lata, inne, rozmiar } | null,       zasady utrzymania w tourze; inne = karty z dróg, których nie gramy (mistrzostwa kontynentów itp.)
//     turnieje: [{ id, n, ranga, tydz, miasto, kraj, reg, rank, gra, lam, pula, zw, zwPkt, hb, bezRank1, mistrz, awans: { od }, pole: {...}, etapy: [...] }],
//     gracze: [{ n, k, ur, m, m1, pkt, f, s: {...} | o }], amatorzy: [{ n, k, ur, o | s, f }] }
//   pole:  { typ: 'tour' | 'amatorzy' | 'open' | 'top' | 'mistrzowie', n, lista, rok, wpisowe, udzial, swiat, dopelnij, zapros: { lista, n, rok }, limit, zawod }
//          limit = najwięcej zgłoszeń (reszta drabinki to wolne losy); zawod = zawodowcy touru mają miejsce bez wpisowego
//   status: { lista, n, nazwa }  tour bez kart: zawodowcem jest czołowa „n” listy (liczone na starcie i po każdym sezonie)
//   wybor: true  gracz sam wybiera starty w turniejach otwartych (domyślnie nie jest zgłoszony); kolizje: true  jeden turniej w tygodniu
//   turniej.awansLista: { lista, n, od }  karta dla czołówki listy po tym turnieju;  runda.bezRank: nagroda przegranego nie liczy się do rankingu
//   etapy: { typ: 'ko', n, tydz, miasto, kraj, reg, rundy: [{ n, bo | do, w, k, pkt }] }       w = ilu graczy dochodzi w tej rundzie, k = nagroda przegranego
//          { typ: 'de', n, gracze, zostaje, do, nagrody: [[miejsceDo, kwota, pkt]] }            do dwóch porażek, aż zostanie „zostaje” graczy
//          { typ: 'grupy', n, po, bo, remis, awans, nagrody: [..wg miejsca w grupie], pkt }     każdy z każdym; remis = gra się wszystkie frejmy
//          { typ: 'so', n, rundy: [{ n, k, pkt, do }] }                                         nowe losowanie co rundę (jednofrejmowe)
//   Kolejne etapy 'ko' tworzą jedną drabinkę (kwalifikacje + faza główna); między etapami kalendarz biegnie dalej.
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports;
let DANE = null;
const VER = 1, LKEY = 'bilard-kariera-v1', SKEY = 'bilard-kariera-s-';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sum = a => a.reduce((x, y) => x + y, 0), p2 = n => n > 0 && (n & (n - 1)) === 0;
const dane = () => DANE || (!node && root.KarieraDane) || {};

// ---------- losowość z zapisywanym ziarnem ----------
function rnd(c) { let t = c.rng = (c.rng + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const gauss = c => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(c); return (u - 3) * Math.SQRT2; };
function shuffle(c, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(c) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// kolejność rozstawienia w drabince: 1 i 2 w przeciwnych połówkach
function rozstaw(n) { let o = [1]; while (o.length < n) { const m = o.length * 2 + 1; o = o.flatMap(x => [x, m - x]); } return o; }

// ---------- dane ----------
const D = c => dane()[c.dysc];
const T = (c, id) => D(c).turnieje.find(t => t.id === id);
const G = (c, id) => c.gracze[id];
const listy = d => d.listy || [{ id: 'gl', n: 'Ranking', typ: 'kasa', okno: 2, flaga: 'rank' }];
const lista = (c, id) => listy(D(c)).find(l => l.id === id) || listy(D(c))[0];
const BL = new WeakMap();
function bloki(t) { let B = BL.get(t); if (B) return B; B = []; t.etapy.forEach((e, i) => { const l = B[B.length - 1], R = e.typ === 'ko' ? e.rundy.map(r => Object.assign({ etap: i }, r)) : null; if (R && l && l.typ === 'ko') { l.et.push(i); l.R.push(...R); } else B.push(R ? { typ: 'ko', et: [i], R } : { typ: e.typ, et: [i], e }); }); BL.set(t, B); return B; }
// oś sezonu: etapy wszystkich turniejów po kolei
function os(c) { const o = []; D(c).turnieje.forEach((t, ti) => t.etapy.forEach((e, i) => o.push({ ev: t.id, etap: i, tydz: e.tydz != null ? e.tydz : t.tydz, ti }))); return o.sort((a, b) => a.tydz - b.tydz || a.ti - b.ti || a.etap - b.etap); }
const ixm = new WeakMap();
const ix = c => { const d = D(c); let m = ixm.get(d); if (!m) { m = Object.fromEntries(d.turnieje.map((t, i) => [t.id, i])); ixm.set(d, m); } return m; };

// ---------- umiejętności ----------
const SK = ['pot', 'long', 'pos', 'safe', 'brk', 'kick', 'press', 'power'];
const SKN = { pot: 'Wbijanie', long: 'Długie bile', pos: 'Pozycja', safe: 'Gra obronna', brk: 'Rozbicie', kick: 'Wyjścia ze snookera', press: 'Gra pod presją', power: 'Kontrola siły' };
const WAGI = { snooker: { pot: .24, long: .12, pos: .24, safe: .18, brk: .02, kick: .04, press: .1, power: .06 }, bilard: { pot: .22, long: .1, pos: .22, safe: .12, brk: .14, kick: .06, press: .08, power: .06 } };
const ogolna = (s, dysc) => { const w = WAGI[dysc] || WAGI.snooker; return sum(SK.map(k => (s[k] == null ? 60 : s[k]) * w[k])); };
// umiejętności z samej oceny ogólnej; profil gracza wynika z nazwiska, więc zawsze jest ten sam
function zOceny(o, n, dysc) { const h = hash(n), s = {}; SK.forEach((k, i) => { s[k] = o + ((((h >>> (i * 4)) & 15) - 7.5) / 7.5) * 5; }); const d = o - ogolna(s, dysc); for (const q of SK) s[q] = clamp(Math.round(s[q] + d), 25, 99); return s; }
// szansa wygrania jednej partii: bilard wg wzoru FargoRate, snooker z różnicy ocen
function szansa(c, a, b, fa, fb) { if (a.f && b.f) return 1 / (1 + Math.pow(2, -((a.f + (fa || 0) * 5) - (b.f + (fb || 0) * 5)) / 100)); return 1 / (1 + Math.exp(-((a.o + (fa || 0)) - (b.o + (fb || 0))) / 28)); }

// ---------- ranking ----------
function punkty(c, p, L, rok) {
  const src = L.typ === 'pkt' ? p.p : p.h; if (!src) return 0; const TT = D(c).turnieje, fl = L.flaga || 'rank'; let s = 0;
  for (let i = 0; i < TT.length; i++) { if (!TT[i][fl]) continue; s += src[0][i] || 0; if (rok) continue;
    if ((L.okno || 2) >= 2) { s += src[1][i] || 0; if (!c.byl[i]) s += src[2][i] || 0; } else if (!c.byl[i]) s += src[1][i] || 0; }
  return s;
}
// lista rankingowa: krocząca (dwa lata albo rok) albo tylko bieżący sezon (rok = true)
function ranking(c, lid, rok) {
  const L = lista(c, lid), kto = L.am ? c.gracze.filter(p => !p.pro) : D(c).karty ? c.gracze.filter(p => p.pro || p.ja) : c.gracze;
  let R = kto.map(p => ({ id: p.id, n: p.n, k: p.k, ja: !!p.ja, pro: !!p.pro, m: punkty(c, p, L, rok), o: p.o })); if (L.am) R = R.filter(r => r.m > 0 || r.ja);
  R.sort((a, b) => b.m - a.m || b.o - a.o || a.id - b.id); R.forEach((r, i) => { r.poz = i + 1; }); return R;
}
const pozycja = (c, id, lid, rok) => { const r = ranking(c, lid, rok).find(q => q.id === id); return r ? r.poz : null; };

// ---------- nowa kariera ----------
function nowa(o) {
  const d = dane()[o.dysc]; if (!d) throw new Error('Brak danych touru: ' + o.dysc);
  const c = { v: VER, id: o.id || (Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36)), utw: Date.now(), nazwa: String(o.nazwa || 'Gracz').slice(0, 24), kraj: o.kraj || 'POL', dysc: o.dysc, rng: (o.ziarno != null ? o.ziarno : Math.floor(Math.random() * 2 ** 31)) | 0,
    sezon: 0, poz: 0, tydz: 0, kasa: d.start.kasa, pro: 0, ust: { reka: o.reka == null ? 1 : o.reka, dyst: Object.assign(Object.fromEntries(d.rangi.map(r => [r.id, r.dyst == null ? 1 : r.dyst])), o.dyst || {}) },
    gracze: [], byl: [], ev: {}, cur: null, zgl: {}, mistrz: [], wyniki: [], ksiega: [], wiad: [], trofea: [], ekw: { kije: ['k0'], kij: 'k0', rzeczy: [] }, klub: { rzeczy: [] }, stat: { mecze: 0, wygrane: 0, frejmy: 0, wf: 0, brejk: 0, setki: 0, p50: 0, zarobek: 0, wydatki: 0, tytuly: 0 } };
  const pusty = () => [{}, {}, {}];
  c.gracze.push({ id: 0, ja: 1, n: c.nazwa, k: c.kraj, o: 0, s: null, pro: 0, karta: 0, h: pusty() });
  const add = (g, pro) => { const s0 = g.s ? Object.assign({}, g.s) : zOceny(g.o != null ? g.o : 60, g.n, c.dysc), p = { id: c.gracze.length, n: g.n, k: g.k, s: s0, o: Math.round(ogolna(s0, c.dysc) * 10) / 10, pro: pro ? 1 : 0, karta: 0, h: pusty() }; if (g.f) p.f = g.f; if (g.ur) p.ur = g.ur; if (g.r) p.r = g.r; c.gracze.push(p); return p; };
  // dorobek z prawdziwych list rozkładamy na poprzednie sezony proporcjonalnie do pul turniejów
  const LL = listy(d), K = d.karty;
  d.gracze.forEach(g => { const p = add(g, !!K); p.karta = K ? g.karta || 1 + (hash(g.n) & 1) : 0;
    for (const L of LL) { const tot = L.typ === 'pkt' ? g.pkt || 0 : g.m || 0; if (!tot) continue; const fl = L.flaga || 'rank', w0 = d.turnieje.map(t => t[fl] ? (t.pula || t.zw || 1) : 0), dwa = (L.okno || 2) >= 2;
      const m1 = !dwa ? tot : g.m1 != null && L.typ !== 'pkt' ? Math.min(g.m1, tot) : tot * (.42 + .16 * rnd(c));
      for (const [si, ile] of dwa ? [[1, m1], [2, tot - m1]] : [[1, tot]]) { const w = w0.map(x => x * (.35 + 1.3 * rnd(c))), ws = sum(w) || 1, src = L.typ === 'pkt' ? (p.p || (p.p = pusty())) : p.h; let rest = Math.round(ile), mx = -1; d.turnieje.forEach((t, i) => { if (!w0[i]) return; src[si][i] = Math.round(ile * w[i] / ws); rest -= src[si][i]; if (mx < 0 || src[si][i] > src[si][mx]) mx = i; }); if (mx >= 0) src[si][mx] += rest; } } });
  for (const g of d.amatorzy || []) add(g, false);
  if (d.status) { const top = new Set(ranking(c, d.status.lista).filter(r => r.m > 0).slice(0, d.status.n).map(r => r.id)); for (const p of c.gracze) p.pro = top.has(p.id) ? 1 : 0; }
  wiad(c, 'Początek kariery', d.karty ? `${c.nazwa} zaczyna jako amator. Pierwszy cel: karta zawodowca.` : `${c.nazwa} zaczyna bez rankingu. Pierwszy cel: punkty w turniejach otwartych.`);
  return c;
}
function wiad(c, t, s) { c.wiad.unshift({ t, s, sz: c.sezon, tydz: c.tydz || 0 }); if (c.wiad.length > 60) c.wiad.length = 60; }
function ksieguj(c, opis, kw) { if (!kw) return; c.kasa += kw; c.ksiega.unshift({ o: opis, k: kw, sz: c.sezon, tydz: c.tydz || 0 }); if (c.ksiega.length > 250) c.ksiega.length = 250; if (kw > 0 && /^Nagroda/.test(opis)) c.stat.zarobek += kw; if (kw < 0) c.stat.wydatki -= kw; }

// ---------- dystans meczu ----------
// pełny dystans z danych; mecze gracza skracane wg ustawień kariery dla rangi turnieju
function dystans(c, t, spec, pelny) {
  const f = pelny ? 1 : (c.ust.dyst[t.ranga] == null ? 1 : c.ust.dyst[t.ranga]);
  if (spec.stala) { let n = Math.max(2, Math.round(spec.stala * f)); if (spec.stala % 2 === 0 && n % 2) n++; return { do: 0, stala: n, pelny: spec.stala }; }
  const need = spec.do || (spec.bo ? (spec.bo + 1) / 2 : 1); return { do: Math.max(1, Math.round(need * f)), stala: 0, pelny: need };
}

// ---------- kto startuje ----------
function koszt(c, t, ei) { const e = t.etapy[ei || 0] || {}, reg = e.reg || t.reg || 'inne', K = D(c).koszty || {}, P = t.pole || {}; return { wpisowe: !ei && P.wpisowe && !(P.zawod && G(c, 0).pro) ? P.wpisowe : 0, podroz: K[reg] != null ? K[reg] : (K.inne || 0) }; }
const stac = (c, t) => { const k = koszt(c, t, 0); return c.kasa - k.wpisowe - k.podroz >= -(D(c).dlug || 0) || k.wpisowe + k.podroz === 0; };
function uprawnieni(c, t) {
  const P = t.pole || { typ: 'tour' }, S = new Set();
  if (P.typ === 'tour') { for (const p of c.gracze) if (p.pro) S.add(p.id); }
  else if (P.typ === 'amatorzy') { for (const p of c.gracze) if (!p.pro) S.add(p.id); }
  else if (P.typ === 'open') { for (const p of c.gracze) S.add(p.id); }
  else if (P.typ === 'top') { const am = !!lista(c, P.lista).am; for (const r of ranking(c, P.lista, !!P.rok).filter(q => am ? q.m > 0 && !G(c, q.id).nast : !D(c).karty || q.pro).slice(0, P.n)) S.add(r.id); }
  else if (P.typ === 'mistrzowie') { const i0 = ix(c)[t.id]; for (const m of c.mistrz) if (S.size < P.n && (m.sz === c.sezon || (m.sz === c.sezon - 1 && m.i >= i0)) && (!D(c).karty || G(c, m.id).pro)) S.add(m.id); for (const r of ranking(c, P.lista)) { if (S.size >= P.n) break; if (!D(c).karty || r.pro) S.add(r.id); } }
  if (P.zapros) for (const r of ranking(c, P.zapros.lista, P.zapros.rok !== false).filter(q => q.m > 0).slice(0, P.zapros.n)) S.add(r.id);
  return S;
}
function pojemnosc(t) { const B = bloki(t)[0], P = t.pole || {}, x = B.typ === 'ko' ? (sum(B.R.map(r => r.w || 0)) || P.n || 0) : B.typ === 'de' ? B.e.gracze : P.n || B.e.gracze || 0; return P.limit ? Math.min(x || P.limit, P.limit) : x; }
// czy gracz jest zgłoszony: jego decyzja, a bez niej domyślnie tak (w tourze z wyborem startów: tylko turnieje bez wpisowego i z zaproszeniem)
const otwarty = t => { const P = t.pole || {}; return P.typ === 'open' || P.typ === 'amatorzy'; };
const zgloszony = (c, t) => c.zgl[t.id] != null ? !!c.zgl[t.id] : !(D(c).wybor && otwarty(t));
function pole(c, t) {
  const P = t.pole || { typ: 'tour' }, S = uprawnieni(c, t), rk = ranking(c, P.lista, !!P.rok), poz = {}, cap = pojemnosc(t) || 1e9; rk.forEach(r => { poz[r.id] = r.poz; });
  const ja = S.has(0) && zgloszony(c, t) && stac(c, t), otw = otwarty(t);
  let L = c.gracze.filter(p => !p.ja && S.has(p.id));
  if (otw) { const u = P.udzial == null ? 1 : P.udzial; L = L.filter(p => { let pr = u; if (!P.swiat && p.r && t.reg && p.r !== t.reg) pr *= .45; if (pr < 1 && (p.pro || (poz[p.id] && poz[p.id] <= 32))) pr = Math.min(1, pr * 1.5); if (P.zawod && p.pro) pr = Math.max(pr, .9); return pr >= 1 || rnd(c) < pr; }); }
  const key = p => (p.pro || !D(c).karty) && poz[p.id] ? poz[p.id] : 1e6 - p.o;
  L.sort((a, b) => key(a) - key(b) || a.id - b.id);
  if (L.length > cap - (ja ? 1 : 0)) L.length = cap - (ja ? 1 : 0);
  if (L.length + (ja ? 1 : 0) < cap && P.dopelnij !== false && !otw) { const am = c.gracze.filter(p => !p.pro && !p.ja && !S.has(p.id)).sort((a, b) => b.o - a.o); for (const p of am) { if (L.length + (ja ? 1 : 0) >= cap) break; L.push(p); } }
  const ids = L.map(p => p.id);
  if (ja) { const me = G(c, 0), k = (me.pro || !D(c).karty) && poz[0] ? poz[0] : 1e7; let at = L.findIndex(p => key(p) > k); if (at < 0) at = ids.length; ids.splice(at, 0, 0); }
  return ids;
}

// ---------- symulacja meczu ----------
function brejk(c, p, dysc) { if (dysc !== 'snooker') return 0; const b = (p.s.pos + p.s.pot) / 2, x = rnd(c), pc = clamp(.19 * Math.pow(Math.max(0, b - 58) / 38, 2), .003, .2), p50 = clamp((b - 45) / 95, .05, .55); return x < pc ? (rnd(c) < .008 * Math.pow(b / 95, 3) ? 147 : 100 + Math.floor(Math.pow(rnd(c), 2.2) * 46)) : x < p50 ? 50 + Math.floor(rnd(c) * 50) : 8 + Math.floor(rnd(c) * 42); }
function symMecz(c, A, B, d) {
  const fa = gauss(c) * 3.5, fb = gauss(c) * 3.5, m = { wa: 0, wb: 0, hb: 0, hbKto: null }, pa0 = szansa(c, A, B, fa, fb);
  for (let i = 0; d.stala ? i < d.stala : m.wa < d.do && m.wb < d.do; i++) {
    const ost = !d.stala && m.wa === d.do - 1 && m.wb === d.do - 1, pa = clamp(pa0 + (ost ? (A.s.press - B.s.press) / 350 : 0), .02, .98), w = rnd(c) < pa ? A : B; if (w === A) m.wa++; else m.wb++;
    const br = brejk(c, w, c.dysc); if (br > m.hb) { m.hb = br; m.hbKto = w.id; }
  }
  return m;
}

// ---------- przebieg turnieju ----------
const para = (a, b) => ({ a: a == null ? null : a, b: b == null ? null : b, wa: 0, wb: 0, ok: 0 });
function losuj(c, t) {
  const ids = pole(c, t), B = bloki(t), E = { id: t.id, pole: ids, ja: ids.includes(0) ? 1 : 0, kr: [], blok: 0, b: null, wy: null, kasa: {}, zw: null, hb: 0, hbKto: null, zyje: {}, gr: {}, st: {} };
  for (const id of ids) E.zyje[id] = 1;
  if (B[0].typ === 'ko') { const R = B[0].R; let k = 0; E.wej = R.map(() => []); for (let r = R.length - 1; r >= 0; r--) { const w = R[r].w || 0; E.wej[r] = ids.slice(k, k + w); for (const id of E.wej[r]) E.st[id] = r; k += w; } }
  return E;
}
const zywi = E => Object.keys(E.zyje).length;
const krokT = (E, B, bi, rodz, n, m, x) => Object.assign({ n, etap: B.et[0], blok: bi, rodz, spec: {}, m, k: 0, miejsce: zywi(E) }, x);
function genKO(c, t, E, B, bi, ostB) {
  const R = B.R, b = E.b || (E.b = { r: 0 }), last = E.kr[E.kr.length - 1];
  if (b.r >= R.length) { E.wy = last.m.map(m => m.w); return null; }
  const r = b.r++, spec = R[r], prev = r ? last.m.map(m => m.w) : (E.wy || []), w = (bi === 0 && E.wej && E.wej[r]) || [], ost = !R.slice(r + 1).some(q => q.w), M = [];
  if (!prev.length) { const h = spec.w ? Math.ceil(spec.w / 2) : Math.ceil(w.length / 2), top = w.slice(0, h), bot = shuffle(c, w.slice(h)); while (top.length < h) top.push(null); const tp = ost && p2(h) ? rozstaw(h).map(o => top[o - 1]) : shuffle(c, top); for (let j = 0; j < h; j++) M.push(para(tp[j], bot[j])); }
  else if (w.length) { const n = prev.length; let se = w.slice(0, n); while (se.length < n) se.push(null); se = ost && p2(n) ? rozstaw(n).map(o => se[o - 1]) : shuffle(c, se); for (let j = 0; j < n; j++) M.push(para(se[j], prev[j])); }
  else for (let j = 0; j < prev.length; j += 2) M.push(para(prev[j], prev[j + 1]));
  return krokT(E, B, bi, 'ko', spec.n, M, { etap: spec.etap, spec, k: spec.k || 0, pkt: spec.pkt, bezRank: !!spec.bezRank, final: ostB && r === R.length - 1 && M.length === 1, konc: ostB && r === R.length - 1 });
}
function genDE(c, t, E, B, bi) {
  const e = B.e, cel = e.zostaje / 2, last = E.kr[E.kr.length - 1], spec = { do: e.do }; let b = E.b;
  if (!b) { const W = (bi ? E.wy : E.pole).filter(x => x != null).slice(0, e.gracze || 1e9); let n = 1; while (n < W.length) n *= 2; const h = n / 2, top = W.slice(0, h), bot = shuffle(c, W.slice(h)); b = E.b = { W: [], L: [], drop: [], n: 1 }; return krokT(E, B, bi, 'W', 'Strona wygranych, runda 1', top.map((x, j) => para(x, bot[j])), { spec }); }
  if (last && last.blok === bi && !last.roz) { last.roz = 1; const win = last.m.map(m => m.w), los = last.m.map(m => m.l); if (last.rodz === 'W') { b.W = win; b.drop = los; } else { b.L = win; if (last.rodz === 'LD') b.drop = []; } }
  if (!b.L.length && b.drop.length) { b.L = b.drop; b.drop = []; }
  const LLr = () => { const M = []; for (let j = 0; j < b.L.length; j += 2) M.push(para(b.L[j], b.L[j + 1])); return krokT(E, B, bi, 'LL', 'Strona przegranych', M, { spec }); };
  if (b.drop.length) { if (b.L.length > b.drop.length) return LLr(); const d = shuffle(c, b.drop); return krokT(E, B, bi, 'LD', 'Strona przegranych: ostatnia szansa', b.L.map((x, j) => para(x, d[j])), { spec }); }
  if (b.W.length > cel) { const M = []; for (let j = 0; j < b.W.length; j += 2) M.push(para(b.W[j], b.W[j + 1])); return krokT(E, B, bi, 'W', `Strona wygranych, runda ${++b.n}`, M, { spec }); }
  if (b.L.length > cel) return LLr();
  const a = shuffle(c, b.W), z = shuffle(c, b.L); E.wy = a.flatMap((x, j) => [x, z[j]]); return null;
}
const cmpTab = (x, y) => y[0] - x[0] || (y[1] - y[2]) - (x[1] - x[2]) || y[1] - x[1] || y[3] - x[3];
function genGR(c, t, E, B, bi) {
  const e = B.e, last = E.kr[E.kr.length - 1], n = e.po + (e.po & 1), spec = e.remis ? { stala: e.bo } : e.do ? { do: e.do } : { bo: e.bo }; let b = E.b;
  if (!b) { const P = (bi ? E.wy : E.pole).filter(x => x != null), ng = Math.ceil(P.length / e.po), g = Array.from({ length: ng }, () => []); P.forEach((id, i) => { const row = Math.floor(i / ng), col = i % ng; g[row % 2 ? ng - 1 - col : col].push(id); }); b = E.b = { g, r: 0, tab: {} }; for (const id of P) b.tab[id] = [0, 0, 0, 0]; }
  else if (last && last.blok === bi && !last.roz) { last.roz = 1; for (const m of last.m) { const A = b.tab[m.a], Z = b.tab[m.b]; A[1] += m.wa; A[2] += m.wb; Z[1] += m.wb; Z[2] += m.wa; if (m.wa > m.wb) A[0] += 3; else if (m.wb > m.wa) Z[0] += 3; else { A[0]++; Z[0]++; } if (m.hb && b.tab[m.hbKto] && m.hb > b.tab[m.hbKto][3]) b.tab[m.hbKto][3] = m.hb; } }
  if (b.r < n - 1) { const r = b.r++, M = []; b.g.forEach((gr, gi) => { const a = gr.slice(); while (a.length < n) a.push(null); const rot = [a[0]].concat(a.slice(1).map((_, i) => a[1 + (i + r) % (n - 1)])); for (let j = 0; j < n / 2; j++) { const x = rot[j], y = rot[n - 1 - j]; if (x != null && y != null) M.push(Object.assign(para(x, y), { g: gi })); } }); return krokT(E, B, bi, 'gr', `${e.n}: kolejka ${r + 1}`, M, { spec }); }
  const rk = b.g.map(gr => gr.slice().sort((x, y) => cmpTab(b.tab[x], b.tab[y]) || x - y)), nb = bloki(t)[bi + 1], ng = rk.length;
  rk.forEach(gr => gr.forEach((id, pos) => { placa(c, t, E, id, (e.nagrody || [])[pos] || 0, (e.pkt || [])[pos], true); if (pos >= e.awans) delete E.zyje[id]; }));
  E.tabele = (E.tabele || []).concat([{ n: e.n, g: rk.map(gr => gr.map(id => [id].concat(b.tab[id]))) }]);
  if (nb && nb.typ === 'ko' && e.awans === 2) { E.wy = []; for (let i = 0; i < ng; i++) E.wy.push(rk[i][0], rk[i ^ 1] ? rk[i ^ 1][1] : null); }
  else if (nb && nb.typ === 'ko' && ng === 1 && p2(e.awans) && e.awans > 2) E.wy = rozstaw(e.awans).map(o => rk[0][o - 1]);
  else { E.wy = []; for (let p = 0; p < e.awans; p++) for (let i = 0; i < ng; i++) if (rk[i][p] != null) E.wy.push(rk[i][p]); }
  if (!nb && E.wy.length === 1) { E.zw = E.wy[0]; placa(c, t, E, E.zw, t.zw || 0, t.zwPkt, true); }
  return null;
}
function genSO(c, t, E, B, bi, ostB) {
  const e = B.e, last = E.kr[E.kr.length - 1]; let b = E.b;
  if (!b) b = E.b = { z: (bi ? E.wy : E.pole).filter(x => x != null), r: 0 }; else if (last && last.blok === bi && !last.roz) { last.roz = 1; b.z = last.m.map(m => m.w).filter(x => x != null); }
  if (b.r >= e.rundy.length || b.z.length < 2) { E.wy = b.z; return null; }
  const a = shuffle(c, b.z), M = [], s = e.rundy[b.r++]; for (let j = 0; j < a.length; j += 2) M.push(para(a[j], a[j + 1]));
  return krokT(E, B, bi, 'so', s.n, M, { spec: { do: s.do || 1 }, k: s.k || 0, pkt: s.pkt, bezRank: !!s.bezRank, final: ostB && M.length === 1, konc: ostB && b.r === e.rundy.length });
}
const GEN = { ko: genKO, de: genDE, grupy: genGR, so: genSO };
// następny krok turnieju (grupa meczów) albo null po zakończeniu
function krokTurnieju(c, t, E) {
  const BB = bloki(t);
  for (;;) { const B = BB[E.blok]; if (!B) return null; const k = GEN[B.typ](c, t, E, B, E.blok, E.blok === BB.length - 1); if (k) { E.kr.push(k); return k; } E.blok++; E.b = null; }
}
function placa(c, t, E, id, kw, pkt, liczy) {
  if (id == null || (!kw && pkt == null)) return; E.kasa[id] = (E.kasa[id] || 0) + (kw || 0); const p = G(c, id), i = ix(c)[t.id];
  if (liczy) { if (kw) p.h[0][i] = (p.h[0][i] || 0) + kw; if (pkt != null) { const q = p.p || (p.p = [{}, {}, {}]); q[0][i] = Math.max(q[0][i] || 0, pkt); } }
  if (p.ja && kw) ksieguj(c, 'Nagroda: ' + t.n, kw);
}
function zamknij(c, t, E, k, m) {
  m.ok = 1; const real = m.a != null && m.b != null;
  if (k.rodz === 'gr') { m.w = m.wa > m.wb ? m.a : m.wb > m.wa ? m.b : null; m.l = m.w == null ? null : m.w === m.a ? m.b : m.a; }
  else { m.w = m.b == null ? m.a : m.a == null ? m.b : m.wa > m.wb ? m.a : m.b; m.l = !real ? null : m.w === m.a ? m.b : m.a; }
  if (real) { E.gr[m.a] = (E.gr[m.a] || 0) + 1; E.gr[m.b] = (E.gr[m.b] || 0) + 1; if (m.hb > E.hb) { E.hb = m.hb; E.hbKto = m.hbKto; } }
  if (m.l != null && (k.rodz === 'ko' || k.rodz === 'so')) { delete E.zyje[m.l]; placa(c, t, E, m.l, k.k || 0, k.pkt, !(k.bezRank || (t.bezRank1 && E.gr[m.l] <= 1 && (E.st[m.l] || 0) > 0))); }
  else if (m.l != null && (k.rodz === 'LL' || k.rodz === 'LD')) { delete E.zyje[m.l]; const n = (t.etapy[k.etap].nagrody || []).find(q => k.miejsce <= q[0]) || [0, 0]; placa(c, t, E, m.l, n[1] || 0, n[2], true); }
  if (k.final && m.w != null) { E.zw = m.w; placa(c, t, E, m.w, t.zw || 0, t.zwPkt, true); }
}

// dochód z własnego klubu za tygodnie, które minęły
function tygodnie(c, tydz) { const dt = tydz - (c.tydzK || 0); c.tydz = tydz; if (dt <= 0) return; c.tydzK = tydz; const d = api.dochod ? api.dochod(c) : 0; if (d > 0) ksieguj(c, `Dochód z klubu (${dt} tyg.)`, d * dt); const pr = (D(c).praca || {})[c.pro ? 'pro' : 'am'] || 0; if (pr > 0) ksieguj(c, `${c.pro ? 'Umowy sponsorskie' : 'Praca poza stołem'} (${dt} tyg.)`, pr * dt); }

// ---------- pętla kariery ----------
// Zwraca zdarzenie dla ekranu: { typ: 'mecz' } czeka mecz gracza, { typ: 'etap' } gracz przeszedł etap, { typ: 'turniej' } koniec turnieju z jego udziałem, { typ: 'sezon' } koniec sezonu.
function krok(c) {
  for (let guard = 0; guard < 1e6; guard++) {
    if (c.cur) { const t = T(c, c.cur.ev), E = c.ev[t.id]; let fin = false;
      for (;;) { let k = E.kr[E.kr.length - 1];
        if (!k || k.m.every(m => m.ok)) { k = krokTurnieju(c, t, E); if (!k) { fin = true; break; } }
        if (k.etap > c.cur.etap) break;
        for (const m of k.m) { if (m.ok) continue;
          if (m.a == null || m.b == null) { zamknij(c, t, E, k, m); continue; }
          if (m.a === 0 || m.b === 0) { if (!c.cur.bral) { c.cur.bral = 1; const et = t.etapy[c.cur.etap] || {}, wyj = (et.tydz != null ? et.tydz : t.tydz) + '|' + (et.miasto || t.miasto || ''); E.pod = E.pod || []; if (!E.pod.includes(wyj)) { E.pod.push(wyj); const ko = koszt(c, t, c.cur.etap); ksieguj(c, `Podróż i hotel: ${t.n}`, -ko.podroz); } } return opisMeczu(c, t, E, k, m); }
          const r = symMecz(c, G(c, m.a), G(c, m.b), dystans(c, t, k.spec, true)); m.wa = r.wa; m.wb = r.wb; if (r.hb >= 50) { m.hb = r.hb; m.hbKto = r.hbKto; } zamknij(c, t, E, k, m); }
      }
      const cur = c.cur; c.cur = null;
      if (fin) { const w = koniecTurnieju(c, t, E); if (E.ja) return w; }
      else if (cur.bral) return { typ: 'etap', ev: t.id, turniej: t.n, etap: (t.etapy[cur.etap] || {}).n || '', awans: !!E.zyje[0], nast: (t.etapy[cur.etap + 1] || {}).n || '' };
      continue; }
    const O = os(c); if (c.poz >= O.length) return koniecSezonu(c);
    const o = O[c.poz++], t = T(c, o.ev); tygodnie(c, o.tydz);
    if (o.etap === 0) { const E = c.ev[t.id] = losuj(c, t); if (E.ja) { const k = koszt(c, t, 0); ksieguj(c, `Wpisowe: ${t.n}`, -k.wpisowe); } }
    else if (!c.ev[t.id] || c.ev[t.id].kon) continue;
    c.cur = { ev: t.id, etap: o.etap, bral: 0 };
  }
  throw new Error('Kariera: pętla nie kończy się');
}
function opisMeczu(c, t, E, k, m) {
  const rid = m.a === 0 ? m.b : m.a, r = G(c, rid), d = dystans(c, t, k.spec), e = t.etapy[k.etap] || {}, pz = pozycja(c, rid);
  return { typ: 'mecz', ev: t.id, turniej: t.n, ranga: t.ranga, runda: k.n, gra: t.gra || (c.dysc === 'snooker' ? 'snooker' : '9'), lam: t.lam || (c.dysc === 'snooker' ? 'alt' : 'win'), do: d.do, stala: d.stala, pelny: d.pelny, final: !!k.final, zasady: k.zasady || t.zasady || null,
    rywal: { id: rid, n: r.n, k: r.k, o: r.o, s: r.s, f: r.f || 0, poz: pz }, stawka: { przegrany: k.k || 0, zwyciezca: k.final ? t.zw || 0 : null }, miasto: e.miasto || t.miasto || '', kraj: e.kraj || t.kraj || '', ja: m.a === 0 ? m.wa : m.wb, on: m.a === 0 ? m.wb : m.wa, stan: m.stan || null };
}
// bieżący mecz gracza (albo null)
function mecz(c) { if (!c.cur) return null; const E = c.ev[c.cur.ev], k = E.kr[E.kr.length - 1]; if (!k) return null; const m = k.m.find(q => !q.ok && (q.a === 0 || q.b === 0) && q.a != null && q.b != null); return m ? { t: T(c, c.cur.ev), E, k, m } : null; }
const opis = c => { const q = mecz(c); return q ? opisMeczu(c, q.t, q.E, q.k, q.m) : null; };
// zapis w trakcie meczu (wynik w partiach i stan stołu), żeby dało się wrócić
function postep(c, ja, on, stan) { const q = mecz(c); if (!q) return false; const a = q.m.a === 0; q.m.wa = a ? ja : on; q.m.wb = a ? on : ja; q.m.stan = stan || null; return true; }
// wynik meczu gracza: { ja, rywal (wygrane partie), brejki: [..], najwyzszy }
function wynik(c, res) {
  const q = mecz(c); if (!q) return null; const { t, E, k, m } = q, a = m.a === 0;
  m.wa = a ? res.ja : res.rywal; m.wb = a ? res.rywal : res.ja; delete m.stan; const hb = res.najwyzszy || 0; if (hb >= 50) { m.hb = hb; m.hbKto = 0; }
  const S = c.stat; S.mecze++; if (res.ja > res.rywal) S.wygrane++; S.frejmy += res.ja + res.rywal; S.wf += res.ja; if (hb > S.brejk) S.brejk = hb; for (const b of res.brejki || []) { if (b >= 100) S.setki++; else if (b >= 50) S.p50++; }
  zamknij(c, t, E, k, m); return { wygrana: res.ja > res.rywal, remis: res.ja === res.rywal, runda: k.n, turniej: t.n };
}
// rozegranie meczu gracza automatycznie, przy podanej ocenie gry (0–100)
function symuluj(c, ocena) {
  const q = mecz(c); if (!q) return null; const { t, k, m } = q, R = G(c, m.a === 0 ? m.b : m.a), o = ocena == null ? 70 : ocena, JA = { id: 0, o, f: R.f ? Math.round(420 + 4.4 * o) : 0, s: zOceny(o, 'ja', c.dysc) };
  const r = symMecz(c, JA, R, dystans(c, t, k.spec)); return wynik(c, { ja: r.wa, rywal: r.wb, najwyzszy: r.hbKto === 0 ? r.hb : 0, brejki: r.hbKto === 0 && r.hb >= 50 ? [r.hb] : [] });
}
function karta(c, p, skad, od) {
  if (p.pro) return; if (od) { p.nast = 1; if (p.ja) wiad(c, 'Karta zawodowca od nowego sezonu', `Awans wywalczony: ${skad}.`); return; }
  p.pro = 1; p.karta = (D(c).karty || {}).lata || 2; p.h = [{}, {}, {}]; if (p.p) p.p = [{}, {}, {}]; if (p.ja) { c.pro = 1; wiad(c, 'Karta zawodowca!', `Awans do touru: ${skad}. Karta ważna ${p.karta} sezony.`); }
}
function koniecTurnieju(c, t, E) {
  const i = ix(c)[t.id], last = E.kr[E.kr.length - 1]; c.byl[i] = 1; E.kon = 1;
  if (E.zw != null && t.mistrz !== false) { c.mistrz = c.mistrz.filter(x => !(x.id === E.zw && x.i === i)); c.mistrz.unshift({ id: E.zw, sz: c.sezon, i }); if (c.mistrz.length > 60) c.mistrz.length = 60; }
  if (t.hb && E.hbKto != null && E.hb >= 50) { E.kasa[E.hbKto] = (E.kasa[E.hbKto] || 0) + t.hb; if (E.hbKto === 0) ksieguj(c, 'Nagroda za najwyższego brejka: ' + t.n, t.hb); }
  if (t.awans && last) { const kto = E.zw != null ? [E.zw] : last.m.map(m => m.w); for (const id of kto) if (id != null) karta(c, G(c, id), t.n, t.awans.od); }
  if (t.awansLista) for (const r of ranking(c, t.awansLista.lista, true).slice(0, t.awansLista.n || 1)) karta(c, G(c, r.id), 'pierwsze miejsce na liście: ' + lista(c, t.awansLista.lista).n, t.awansLista.od);
  for (const pr of D(c).premie || []) { if (pr.ev[pr.ev.length - 1] !== t.id) continue; const ii = pr.ev.map(e => ix(c)[e]); let best = null, bm = 0; for (const p of c.gracze) { const m = sum(ii.map(q => p.h[0][q] || 0)); if (m > bm) { bm = m; best = p; } }
    if (best) { if (best.ja) ksieguj(c, 'Nagroda: ' + pr.n, pr.kw); wiad(c, pr.n, (best.ja ? 'Premia trafia do Ciebie' : 'Premię zdobywa ' + best.n) + ': ' + pr.kw + '.'); } }
  let gdzie = null; if (E.ja) { for (const k of E.kr) for (const m of k.m) if (m.a === 0 || m.b === 0) gdzie = k.n; const wygr = E.zw === 0; if (wygr) { c.trofea.unshift({ ev: t.id, n: t.n, sz: c.sezon, ranga: t.ranga }); c.stat.tytuly++; gdzie = 'Zwycięstwo'; } else if (E.zyje[0]) gdzie = 'Awans'; c.wyniki.unshift({ ev: t.id, n: t.n, sz: c.sezon, runda: gdzie, kasa: E.kasa[0] || 0, ranga: t.ranga }); if (c.wyniki.length > 300) c.wyniki.length = 300; }
  const z = E.zw != null ? G(c, E.zw) : null; if (z) wiad(c, t.n, z.ja ? 'Wygrywasz turniej!' : `Zwycięzca: ${z.n}` + (E.hb >= 100 ? `, najwyższy brejk ${E.hb}` : '') + '.');
  const wyn = { typ: 'turniej', ev: t.id, turniej: t.n, ranga: t.ranga, zw: z ? z.n : null, zwJa: E.zw === 0, runda: gdzie, kasa: E.kasa[0] || 0, hb: E.hb, poz: pozycja(c, 0), karta: !!(t.awans && (G(c, 0).pro || G(c, 0).nast)) };
  if (api._.po) api._.po(c, t, E, wyn);
  // odchudzenie zapisu: z dużych rund zostają tylko mecze gracza
  E.n = E.pole.length; for (const k of E.kr) { if (k.m.length > 16) { k.ile = k.m.length; k.m = k.m.filter(m => m.a === 0 || m.b === 0); } k.m = k.m.map(m => ({ a: m.a, b: m.b, wa: m.wa, wb: m.wb, w: m.w, ok: 1 })); delete k.spec; }
  delete E.pole; delete E.zyje; delete E.gr; delete E.st; delete E.wej; delete E.b; delete E.wy;
  return wyn;
}
function koniecSezonu(c) {
  const d = D(c), K = d.karty, rap = { typ: 'sezon', sezon: c.sezon, etykieta: etykieta(c, c.sezon), poz: pozycja(c, 0), spadli: [], awans: [], kasa: c.kasa, spadek: false };
  if (K) { const top = new Set(ranking(c).filter(r => r.pro).slice(0, K.top).map(r => r.id)), out = [];
    for (const p of c.gracze) { if (!p.pro) continue; p.karta = Math.max(0, (p.karta || 0) - 1); if (top.has(p.id)) p.karta = Math.max(p.karta, 1); if (p.karta <= 0) out.push(p); }
    const rok = ranking(c, null, true), oset = new Set(out.map(p => p.id)), ratuje = new Set(rok.filter(r => oset.has(r.id)).slice(0, K.rok || 0).map(r => r.id));
    for (const p of out) { if (ratuje.has(p.id)) { p.karta = K.lata || 2; continue; } p.pro = 0; p.h = [{}, {}, {}]; if (p.p) p.p = [{}, {}, {}]; rap.spadli.push(p.n); if (p.ja) { c.pro = 0; rap.spadek = true; wiad(c, 'Utrata karty zawodowca', 'Poza czołówką listy po dwóch sezonach. Powrót prowadzi przez kwalifikacje.'); } } }
  for (const p of c.gracze) { if (p.nast) { delete p.nast; if (!p.pro) { p.pro = 1; p.karta = (K || {}).lata || 2; p.h = [{}, {}, {}]; rap.awans.push(p.n); if (p.ja) c.pro = 1; } } }
  const inne = K ? (K.rozmiar ? Math.max(0, K.rozmiar - c.gracze.filter(p => p.pro).length) : K.inne || 0) : 0;
  if (inne) { const am = c.gracze.filter(p => !p.pro && !p.ja).map(p => [p, p.o + gauss(c) * 4 - Math.max(0, (p.ur ? d.sezon0 + c.sezon - p.ur : 30) - 38) * .5]).sort((a, b) => b[1] - a[1]).slice(0, inne); for (const q of am) { q[0].pro = 1; q[0].karta = K.lata || 2; q[0].h = [{}, {}, {}]; rap.awans.push(q[0].n); } }
  if (d.status) { const top = new Set(ranking(c, d.status.lista).filter(r => r.m > 0).slice(0, d.status.n).map(r => r.id)), me = G(c, 0), byl = !!me.pro; for (const p of c.gracze) p.pro = top.has(p.id) ? 1 : 0; c.pro = me.pro;
    if (me.pro && !byl) { rap.status = 1; wiad(c, d.status.nazwa + '!', `Kończysz sezon w czołowej ${d.status.n} listy. Od nowego sezonu masz status ${d.status.nazwa}.`); } else if (!me.pro && byl) { rap.status = -1; rap.spadek = true; wiad(c, 'Utrata statusu ' + d.status.nazwa, `Sezon zakończony poza czołową ${d.status.n} listy.`); } }
  const rok0 = d.sezon0 + c.sezon;
  const p3 = listy(d).some(l => l.typ === 'pkt' && (l.okno || 2) >= 2);
  for (const p of c.gracze) { p.h = [{}, p.h[0], p.h[1]]; if (p.p) p.p = [{}, p.p[0], p3 ? p.p[1] : {}]; if (p.ja) continue;
    const wiek = p.ur ? rok0 - p.ur : 32, trend = wiek < 24 ? .7 : wiek < 34 ? .1 : wiek < 42 ? -.3 : -.8, dz = gauss(c) * .9 + trend + (p.pro ? 0 : .2);
    for (const k of SK) p.s[k] = clamp(Math.round((p.s[k] + dz) * 10) / 10, 25, 99); p.o = Math.round(ogolna(p.s, c.dysc) * 10) / 10; if (p.f) p.f = Math.round(p.f + dz * 4); }
  wiad(c, `Koniec sezonu ${rap.etykieta}`, rap.poz ? `Sezon zakończony na ${rap.poz}. miejscu listy.` : 'Sezon zakończony.');
  tygodnie(c, 52); c.tydzK = 0;
  c.sezon++; c.poz = 0; c.tydz = 0; c.byl = []; c.ev = {}; if (D(c).wybor) c.zglPop = c.zgl; c.zgl = {}; c.cur = null;
  return rap;
}
const etykieta = (c, s) => { const y = D(c).sezon0 + s; return D(c).sezonRok ? String(y) : `${y}/${String((y + 1) % 100).padStart(2, '0')}`; };

// ---------- widoki dla ekranów ----------
function kalendarz(c) {
  const me = G(c, 0);
  return os(c).map((o, i) => { const t = T(c, o.ev), e = t.etapy[o.etap], E = c.ev[t.id], ko = koszt(c, t, o.etap), moj = o.etap === t.etapy.length - 1 ? c.wyniki.find(w => w.ev === t.id && w.sz === c.sezon) || null : null;
    const stan = c.cur && c.cur.ev === t.id && c.cur.etap === o.etap ? 'teraz' : i < c.poz ? 'po' : 'przed', moge = stan === 'przed' && o.etap === 0 ? uprawnieni(c, t).has(0) : !!(E && E.ja);
    return { i, ev: t.id, etap: o.etap, etapy: t.etapy.length, tydz: o.tydz, n: t.n, etapN: t.etapy.length > 1 ? e.n : '', ranga: t.ranga, rangaN: (D(c).rangi.find(r => r.id === t.ranga) || {}).n || t.ranga, miasto: e.miasto || t.miasto || '', kraj: e.kraj || t.kraj || '', pula: t.pula || 0, zw: t.zw || 0, rank: !!t.rank, gra: t.gra || '',
      stan, moj, moge, zgl: zgloszony(c, t), otw: otwarty(t), stac: stac(c, t), koszt: ko.wpisowe + ko.podroz, wpisowe: ko.wpisowe, gram: !!(E && E.ja), zyje: !!(E && E.zyje && E.zyje[0]), pro: !!me.pro }; });
}
function drabinka(c, ev) { const E = c.ev[ev]; if (!E) return null; const nm = id => id == null ? null : { id, n: G(c, id).n, k: G(c, id).k, ja: !!G(c, id).ja }; return { zw: nm(E.zw), hb: E.hb, hbKto: E.hbKto != null ? G(c, E.hbKto).n : null, kon: !!E.kon, tabele: (E.tabele || []).map(tb => ({ n: tb.n, g: tb.g.map(gr => gr.map(r => ({ g: nm(r[0]), pkt: r[1], fw: r[2], fp: r[3] }))) })), kroki: E.kr.map(k => ({ n: k.n, final: !!k.final, ile: k.ile || k.m.length, rodz: k.rodz, m: k.m.map(m => ({ a: nm(m.a), b: nm(m.b), wa: m.wa, wb: m.wb, ok: m.ok, w: m.w })) })) }; }
// statystyki do karty zawodnika bierzemy z danych touru (po nazwisku), nie z zapisu
const STM = new WeakMap();
function statZ(c, n) { const d = D(c); let m = STM.get(d); if (!m) { m = {}; for (const g of d.gracze || []) if (g.st) m[g.n] = g.st; STM.set(d, m); } return m[n] || null; }
function gracz(c, id) { const p = G(c, id), L = lista(c), r = ranking(c).find(q => q.id === id); return { id, n: p.n, k: p.k, o: p.o, s: p.s, f: p.f || 0, ur: p.ur || 0, st: p.st || statZ(c, p.n), karta: p.karta || 0, pro: !!p.pro, ja: !!p.ja, poz: r ? r.poz : null, m: r ? r.m : 0, rok: punkty(c, p, L, true) }; }
// tygodnie, w których gra się turniej (wszystkie etapy)
const tygT = t => t.etapy.map(e => e.tydz != null ? e.tydz : t.tydz);
const kolizje = (c, ev) => { const t = T(c, ev), W = new Set(tygT(t)); return D(c).turnieje.filter(q => q.id !== ev && !c.ev[q.id] && zgloszony(c, q) && uprawnieni(c, q).has(0) && tygT(q).some(x => W.has(x))).map(q => q.id); };
// zgłoszenie albo rezygnacja; w tourze z kolizjami zgłoszenie wycofuje z innych turniejów w tym samym tygodniu (zwraca ich listę)
function zglos(c, ev, tak) { let out = []; if (tak && D(c).kolizje) { out = kolizje(c, ev); for (const id of out) c.zgl[id] = 0; } c.zgl[ev] = tak ? 1 : 0; return out; }

// ---------- kontrola danych touru ----------
function sprawdz(d) {
  const E = [], ids = new Set(), rg = new Set((d.rangi || []).map(r => r.id)), imiona = new Set();
  for (const g of (d.gracze || []).concat(d.amatorzy || [])) { if (!g.n || !g.k) E.push('gracz bez nazwiska lub kraju: ' + JSON.stringify(g).slice(0, 60)); if (imiona.has(g.n)) E.push('powtórzony gracz: ' + g.n); imiona.add(g.n); if (g.s) for (const k of SK) if (!(g.s[k] >= 25 && g.s[k] <= 99)) E.push(`${g.n}: umiejętność ${k} poza zakresem`); if (!g.s && g.o == null) E.push(g.n + ': brak oceny'); }
  for (const t of d.turnieje || []) { const P = 'turniej ' + t.id + ': '; if (ids.has(t.id)) E.push(P + 'powtórzony identyfikator'); ids.add(t.id); if (!rg.has(t.ranga)) E.push(P + 'nieznana ranga ' + t.ranga); if (t.tydz == null) E.push(P + 'brak tygodnia');
    const B = bloki(t); let n = 0, wyp = 0;
    B.forEach((b, bi) => { if (b.typ === 'ko') { b.R.forEach(r => { const w = bi === 0 ? r.w || 0 : 0; if (!(r.bo || r.do)) E.push(P + `runda ${r.n}: brak dystansu`); if (r.bo && r.bo % 2 === 0) E.push(P + `runda ${r.n}: parzyste „bo”`);
        if (!n) { if (!w || w % 2) E.push(P + `runda ${r.n}: pierwsza runda musi mieć parzystą liczbę graczy (jest ${w})`); n = w / 2; }
        else if (w) { if (w !== n) E.push(P + `runda ${r.n}: dochodzi ${w} graczy, a czeka ${n} zwycięzców`); }
        else { if (n % 2) E.push(P + `runda ${r.n}: nieparzysta liczba graczy (${n})`); n /= 2; }
        wyp += n * (r.k || 0); }); }
      else if (b.typ === 'de') { const e = b.e; if (!p2(e.gracze) || !p2(e.zostaje) || e.zostaje >= e.gracze) E.push(P + 'gra do dwóch porażek: liczby graczy muszą być potęgami dwójki'); n = e.zostaje; let pop = e.zostaje; for (const q of e.nagrody || []) { wyp += (q[0] - pop) * (q[1] || 0); pop = q[0]; } }
      else if (b.typ === 'grupy') { const e = b.e, wej = n || (t.pole || {}).n || 0, ng = Math.ceil(wej / e.po); if (!wej) E.push(P + 'grupy: nieznana liczba graczy'); n = ng * e.awans; wyp += ng * sum((e.nagrody || []).slice(0, e.po)); }
      else if (b.typ === 'so') { let z = n || (t.pole || {}).n || 0; for (const r of b.e.rundy) { z = Math.ceil(z / 2); wyp += z * (r.k || 0); } n = z; }
      else E.push(P + 'nieznany typ etapu ' + b.typ); });
    if (!t.awans && n !== 1) E.push(P + `na końcu zostaje ${n} graczy zamiast jednego`); if (n === 1) wyp += t.zw || 0; wyp += t.hb || 0;
    if (t.pula && Math.abs(wyp - t.pula) > t.pula * .02) E.push(P + `suma nagród ${wyp} różni się od puli ${t.pula}`); }
  return E;
}

// ---------- zapis ----------
const LS = () => { try { return root.localStorage || null; } catch (e) { return null; } };
function spis() { const s = LS(); if (!s) return []; try { return JSON.parse(s.getItem(LKEY) || '[]'); } catch (e) { return []; } }
function zapisz(c) { const s = LS(); if (!s) return false; try { s.setItem(SKEY + c.id, JSON.stringify(c)); const L = spis().filter(x => x.id !== c.id); L.unshift({ id: c.id, nazwa: c.nazwa, dysc: c.dysc, sezon: c.sezon, etykieta: etykieta(c, c.sezon), kasa: c.kasa, pro: c.pro, t: Date.now(), poz: pozycja(c, 0), tytuly: c.stat.tytuly }); s.setItem(LKEY, JSON.stringify(L)); return true; } catch (e) { return false; } }
function wczytaj(id) { const s = LS(); if (!s) return null; try { const c = JSON.parse(s.getItem(SKEY + id) || 'null'); return c && c.v === VER && dane()[c.dysc] ? c : null; } catch (e) { return null; } }
function usun(id) { const s = LS(); if (!s) return; try { s.removeItem(SKEY + id); s.setItem(LKEY, JSON.stringify(spis().filter(x => x.id !== id))); } catch (e) { } }

const api = { VER, SK, SKN, dochod: null, use(d) { DANE = d; }, nowa, krok, mecz, opis, postep, wynik, symuluj, ranking, pozycja, punkty, kalendarz, drabinka, gracz, zglos, kolizje, zgloszony, koszt, stac, dystans, ogolna, zOceny, szansa, symMecz, rozstaw, etykieta, os, ksieguj, wiad, sprawdz, spis, zapisz, wczytaj, usun, listy: c => listy(D(c)), tour: c => D(c), _: { losuj, krokTurnieju, zamknij, pole, uprawnieni, rnd, shuffle, bloki } };
if (node) module.exports = api; else root.Kariera = api;
})(this);
