// Kariera: sprzęt, akcesoria i własny klub. Nazwy sprzętu są zmyślone (bez prawdziwych marek).
// Wpływ kija na stół idzie trzema drogami naraz, w umiarkowanych granicach:
//   1) fizyka uderzenia: masa kija (cueM), twardość końcówki (eT), przyczepność kredy (muT), promień końcówki (tipR), masa końca kija (endR: większe = mniejsze zbaczanie białej przy rotacji bocznej)
//   2) pewność ręki: mały losowy rozrzut kierunku, punktu uderzenia i siły; lepszy sprzęt go zmniejsza
//   3) wygląd kija na stole
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports;
// f: mnożniki i przesunięcia względem ustawień fizyki gracza; reka: mnożnik rozrzutu (1 = kij klubowy)
const W = (butt, ring, wrap, shaft) => ({ butt, ring, wrap, shaft });
const KIJE = {
  snooker: [
    { id: 'k0', n: 'Klubowy', c: 0, o: 'Kij z klubowego stojaka. Wystarczy, żeby zacząć.', f: {}, reka: 1, w: W('#3a2416', '#b8964a', '#3a2416', '#d9b877') },
    { id: 's1', n: 'Jesion Standard', c: 120, o: 'Prosty jesionowy kij z porządną końcówką.', f: { endR: 32, muT: .01 }, reka: .93, w: W('#2a1810', '#c9a24c', '#2a1810', '#e0c184') },
    { id: 's2', n: 'Jesion Selekcja', c: 280, o: 'Wyselekcjonowane drewno o gęstych słojach. Równiejsze prowadzenie.', f: { endR: 33, muT: .015, eT: .005 }, reka: .85, w: W('#1c1210', '#d4af37', '#1c1210', '#e6c88e') },
    { id: 's3', n: 'Klon Precyzja', c: 450, o: 'Sztywny klon. Biała mniej zbacza przy rotacji bocznej.', f: { endR: 38, muT: .01, eT: .01 }, reka: .82, w: W('#4a1f14', '#e8e2d2', '#4a1f14', '#efd9a6') },
    { id: 's4', n: 'Heban Klasyk', c: 700, o: 'Hebanowa rękojeść, wyważenie w stronę dłoni. Pewna ręka w długich podejściach.', f: { endR: 34, muT: .02, eT: .01, cueM: 1.03 }, reka: .72, w: W('#0e0c0c', '#d4af37', '#0e0c0c', '#e6c88e') },
    { id: 's5', n: 'Mistrz Brejków', c: 1100, o: 'Miękkie czucie wokół czarnej: pełna kontrola krótkich zagrań z rotacją.', f: { endR: 35, muT: .04, tipR: .93, eT: -.005 }, reka: .66, w: W('#101820', '#c0c6cc', '#16324a', '#e9d2a0') },
    { id: 's6', n: 'Daleki Strzał', c: 1400, o: 'Najmniejsze zbaczanie białej. Stworzony do długich wbić.', f: { endR: 46, muT: .015, eT: .02 }, reka: .7, w: W('#2b0d0d', '#e8e2d2', '#5a1414', '#f1dcae') },
    { id: 's7', n: 'Rotacja Pro', c: 1800, o: 'Cienka końcówka i mocny chwyt kredy: najwięcej rotacji z tego samego ruchu.', f: { endR: 38, muT: .06, tipR: .86, eT: .01 }, reka: .68, w: W('#0d1f14', '#d4af37', '#123524', '#ead6a4') },
    { id: 's8', n: 'Arcydzieło', c: 3500, o: 'Ręczna robota na zamówienie. Wszystko po trochu i nic nie przeszkadza.', f: { endR: 44, muT: .05, tipR: .9, eT: .025, cueM: 1.02 }, reka: .55, w: W('#150c08', '#f0d77a', '#3a0f0f', '#f3e0b4') }],
  bilard: [
    { id: 'k0', n: 'Klubowy', c: 0, o: 'Kij z klubowego stojaka. Wystarczy, żeby zacząć.', f: {}, reka: 1, w: W('#3a2416', '#b8964a', '#3a2416', '#e3cf9c') },
    { id: 'b1', n: 'Klon Sport', c: 150, o: 'Prosty klonowy kij z owijką. Pierwszy własny.', f: { endR: 32, muT: .01 }, reka: .93, w: W('#1d2d44', '#c0c6cc', '#11161d', '#e9d7a8') },
    { id: 'b2', n: 'Klon Turniejowy', c: 350, o: 'Lepsze wyważenie i twardsza końcówka.', f: { endR: 33, muT: .015, eT: .01 }, reka: .85, w: W('#40160f', '#d4af37', '#141414', '#ecdcb0') },
    { id: 'b3', n: 'Grafit LD', c: 600, o: 'Lekki koniec szczytówki. Wyraźnie mniejsze zbaczanie białej.', f: { endR: 41, muT: .01, eT: .01 }, reka: .82, w: W('#1a1a1c', '#8fd0ff', '#1a1a1c', '#2a2a2e') },
    { id: 'b4', n: 'Siłacz', c: 800, o: 'Cięższy, z twardą końcówką. Mocniejsze uderzenie tym samym ruchem.', f: { endR: 30, muT: -.01, eT: .04, cueM: 1.08 }, reka: .86, w: W('#5a0f0f', '#e8e2d2', '#1b1b1b', '#ead9aa') },
    { id: 'b5', n: 'Karbon Pro', c: 950, o: 'Szczytówka z włókna węglowego: sztywna i powtarzalna.', f: { endR: 45, muT: .02, eT: .015 }, reka: .74, w: W('#0f1113', '#d4af37', '#0f1113', '#17181b') },
    { id: 'b6', n: 'Artysta Rotacji', c: 1300, o: 'Miękka końcówka o małej średnicy. Najwięcej rotacji.', f: { endR: 39, muT: .06, tipR: .86, eT: -.01 }, reka: .72, w: W('#27124a', '#c0c6cc', '#3b1b6e', '#eadbb2') },
    { id: 'b7', n: 'Karbon Mistrz', c: 1900, o: 'Turniejowy karbon: najmniejsze zbaczanie i pewna ręka.', f: { endR: 50, muT: .03, eT: .02 }, reka: .64, w: W('#0b0b0d', '#ff5a36', '#0b0b0d', '#131316') },
    { id: 'b8', n: 'Legenda', c: 4000, o: 'Inkrustowany kij kolekcjonerski, który gra tak, jak wygląda.', f: { endR: 47, muT: .05, tipR: .92, eT: .025, cueM: 1.02 }, reka: .55, w: W('#120a06', '#f0d77a', '#2a1a10', '#f0e2bb') }]
};
// kije do rozbicia (tylko bilard): używane automatycznie przy rozbiciu
const ROZB = [
  { id: 'r1', n: 'Łamacz', c: 250, o: 'Twarda końcówka. Bile rozchodzą się żwawiej.', f: { eT: .06, cueM: 1.04, muT: -.03 }, reka: .95 },
  { id: 'r2', n: 'Taran', c: 600, o: 'Cięższy, z końcówką z żywicy. Mocne, powtarzalne rozbicie.', f: { eT: .09, cueM: 1.08, muT: -.04 }, reka: .88 },
  { id: 'r3', n: 'Piorun', c: 1200, o: 'Karbonowy kij do rozbić. Najwięcej energii w bilach.', f: { eT: .12, cueM: 1.1, muT: -.04, endR: 45 }, reka: .8 }];
const AKC = [
  { id: 'kr1', gr: 'kreda', n: 'Kreda turniejowa', c: 60, o: 'Lepiej trzyma końcówkę na bili: mniej kiksów przy mocnej rotacji.', f: { muT: .02 } },
  { id: 'kr2', gr: 'kreda', n: 'Kreda mistrzowska', c: 180, o: 'Najwyższa przyczepność. Punkt uderzenia można przesunąć dalej od środka.', f: { muT: .04 } },
  { id: 'ko1', gr: 'koncowka', n: 'Końcówka miękka', c: 40, o: 'Więcej rotacji, trochę mniej mocy.', f: { muT: .02, eT: -.015 } },
  { id: 'ko2', gr: 'koncowka', n: 'Końcówka twarda', c: 40, o: 'Więcej mocy, trochę mniej rotacji.', f: { muT: -.015, eT: .02 } },
  { id: 'rk1', gr: 'rekawiczka', n: 'Rękawiczka', c: 50, o: 'Kij sunie po dłoni równo niezależnie od wilgoci.', reka: .93 },
  { id: 'rk2', gr: 'rekawiczka', n: 'Rękawiczka zawodnicza', c: 140, o: 'Cienka, dopasowana. Najrówniejsze prowadzenie kija.', reka: .86 },
  { id: 'fu1', gr: 'futeral', n: 'Futerał twardy', c: 200, o: 'Kij nie cierpi w podróży.', prestiz: 1 },
  { id: 'fu2', gr: 'futeral', n: 'Futerał skórzany', c: 900, o: 'Ręcznie szyty. Nic nie zmienia na stole, ale robi wrażenie.', prestiz: 3 }];
const GRN = { kreda: 'Kreda', koncowka: 'Końcówka', rekawiczka: 'Rękawiczka', futeral: 'Futerał' };
// własny klub: wydatki, które wracają jako tygodniowy dochód
const KLUB = [
  { id: 'lokal', n: 'Lokal na klub', c: 40000, d: 220, o: 'Własna sala z pierwszym stołem. Od tego zaczyna się klub.' },
  { id: 'stol', n: 'Kolejny stół', c: 8000, d: 90, max: 11, o: 'Każdy stół to więcej gości.', wym: 'lokal' },
  { id: 'lampy', n: 'Oświetlenie turniejowe', c: 12000, d: 90, o: 'Lampy jak na turniejach.', wym: 'lokal' },
  { id: 'neon', n: 'Neon z twoim nazwiskiem', c: 6000, d: 60, o: 'Widać z ulicy, kto tu trenuje.', wym: 'lokal' },
  { id: 'bar', n: 'Bar', c: 25000, d: 320, o: 'Goście zostają dłużej.', wym: 'lokal' },
  { id: 'akademia', n: 'Akademia juniorów', c: 60000, d: 520, o: 'Zajęcia dla młodzieży pod twoim nazwiskiem.', wym: 'lokal' },
  { id: 'vip', n: 'Sala VIP', c: 90000, d: 760, o: 'Zamknięta sala ze stołem turniejowym.', wym: 'bar' },
  { id: 'arena', n: 'Arena pokazowa z trybunami', c: 250000, d: 2100, o: 'Miejsce na mecze pokazowe i turnieje.', wym: 'vip' }];
// rozrzut ręki przy kiju klubowym (odchylenie standardowe): kierunek w stopniach, punkt uderzenia jako ułamek promienia, siła jako ułamek
const REKA = { snooker: { phi: .016, off: .018, pow: .022 }, bilard: { phi: .034, off: .02, pow: .025 } };

const kije = dysc => KIJE[dysc] || KIJE.bilard;
const rzecz = (dysc, id) => kije(dysc).find(x => x.id === id) || (dysc === 'bilard' && ROZB.find(x => x.id === id)) || AKC.find(x => x.id === id) || null;
function katalog(c) {
  const E = c.ekw, ma = id => E.kije.includes(id) || E.rzeczy.includes(id), opis = (x, typ) => Object.assign({}, x, { typ, mam: ma(x.id) || x.c === 0, wybrany: E.kij === x.id || E.rozb === x.id || (E.wyb || {})[x.gr] === x.id, stac: c.kasa >= x.c, cechy: typ === 'akc' ? null : cechy(c.dysc, x) });
  return { kije: kije(c.dysc).map(x => opis(x, 'kij')), rozb: c.dysc === 'bilard' ? ROZB.map(x => opis(x, 'rozb')) : [], akc: AKC.map(x => Object.assign(opis(x, 'akc'), { grN: GRN[x.gr] })), klub: klubStan(c).lista };
}
// paski cech do sklepu (0–100)
function cechy(dysc, x) { const f = x.f || {}, kl = v => Math.round(Math.max(4, Math.min(100, v))); return { kontrola: kl(100 - (x.reka - .5) * 180), rotacja: kl(40 + (f.muT || 0) * 700 + (1 - (f.tipR || 1)) * 220), celnosc: kl(20 + ((f.endR || 30) - 30) * 4), moc: kl(40 + (f.eT || 0) * 500 + ((f.cueM || 1) - 1) * 500) }; }
function kup(c, id) {
  const x = rzecz(c.dysc, id); if (!x) return { ok: false, powod: 'Nie ma takiej rzeczy.' }; const E = c.ekw;
  if (E.kije.includes(id) || E.rzeczy.includes(id)) return { ok: false, powod: 'Już to masz.' }; if (c.kasa < x.c) return { ok: false, powod: 'Za mało pieniędzy.' };
  ksieguj(c, 'Zakup: ' + x.n, -x.c); if (kije(c.dysc).includes(x)) { E.kije.push(id); E.kij = id; } else { E.rzeczy.push(id); if (ROZB.includes(x)) E.rozb = id; else (E.wyb || (E.wyb = {}))[x.gr] = id; }
  return { ok: true };
}
// wybór spośród posiadanych: kij, kij do rozbicia albo akcesorium z grupy (id = null zdejmuje)
function wybierz(c, typ, id) {
  const E = c.ekw; if (typ === 'kij') { if (id !== 'k0' && !E.kije.includes(id)) return false; E.kij = id; return true; }
  if (typ === 'rozb') { if (id && !E.rzeczy.includes(id)) return false; E.rozb = id || null; return true; }
  if (id && !E.rzeczy.includes(id)) return false; (E.wyb || (E.wyb = {}))[typ] = id || null; return true;
}
// parametry uderzenia dla gry: spec = zmiany fizyki, reka = rozrzut, wyglad = kolory kija
function efekty(c, o) {
  const E = c.ekw, dysc = c.dysc, rozb = o && o.rozbicie && dysc === 'bilard' && E.rozb ? ROZB.find(x => x.id === E.rozb) : null, kij = rozb || kije(dysc).find(x => x.id === E.kij) || kije(dysc)[0];
  const f = { cueM: 1, tipR: 1, eT: 0, muT: 0, endR: 30 }; let reka = kij.reka || 1, prestiz = 0;
  const dodaj = x => { for (const k of ['eT', 'muT']) f[k] += x[k] || 0; for (const k of ['cueM', 'tipR']) f[k] *= x[k] || 1; if (x.endR) f.endR = x.endR; };
  dodaj(kij.f || {}); for (const gr of Object.keys(GRN)) { const a = AKC.find(x => x.id === (E.wyb || {})[gr]); if (!a) continue; if (a.f && !(rozb && gr === 'koncowka')) dodaj(a.f); if (a.reka) reka *= a.reka; if (a.prestiz) prestiz += a.prestiz; }
  const b = REKA[dysc] || REKA.bilard, m = reka * (o && o.presja ? 1.2 : 1) * (c.ust && c.ust.reka != null ? c.ust.reka : 1);
  return { kij: kij.n, f, reka: { phi: b.phi * m, off: b.off * m, pow: b.pow * m }, wyglad: (kije(dysc).find(x => x.id === E.kij) || kije(dysc)[0]).w, prestiz };
}
// nałożenie zmian kija na parametry stołu (kopię spec z silnika fizyki)
function naSpec(spec, f) { const s = Object.assign({}, spec); s.cueM = (spec.cueM || .5) * f.cueM; s.tipR = (spec.tipR || 0) * f.tipR; s.eT = Math.min(.95, (spec.eT == null ? .75 : spec.eT) + f.eT); s.muT = Math.max(.3, (spec.muT == null ? .65 : spec.muT) + f.muT); s.endR = f.endR; return s; }
// losowy rozrzut ręki: zwraca poprawki do kierunku (rad), punktu uderzenia i siły
function rozrzut(reka, rnd) { const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) * Math.SQRT2; }; return { phi: g() * reka.phi * Math.PI / 180, a: g() * reka.off, b: g() * reka.off, pow: 1 + g() * reka.pow }; }

// ---------- klub ----------
function klubStan(c) {
  const K = c.klub, ile = id => K.rzeczy.filter(x => x === id).length, S = c.stat || {}, slawa = 1 + Math.min(1.5, (S.tytuly || 0) * .08) + (c.pro ? .15 : 0);
  let d = 0; for (const x of KLUB) d += ile(x.id) * x.d;
  const lista = KLUB.map(x => { const n = ile(x.id), max = x.max || 1; return Object.assign({}, x, { mam: n, max, wolne: n < max && (!x.wym || ile(x.wym) > 0), stac: c.kasa >= x.c, brak: x.wym && !ile(x.wym) ? KLUB.find(q => q.id === x.wym).n : '' }); });
  return { jest: ile('lokal') > 0, stoly: ile('lokal') + ile('stol'), dochod: Math.round(d * slawa), slawa, lista, nazwa: K.nazwa || '', rzeczy: K.rzeczy.slice() };
}
function kupKlub(c, id) {
  const st = klubStan(c), x = st.lista.find(q => q.id === id); if (!x) return { ok: false, powod: 'Nie ma takiej inwestycji.' }; if (!x.wolne) return { ok: false, powod: x.brak ? 'Najpierw: ' + x.brak + '.' : 'Już to masz.' }; if (c.kasa < x.c) return { ok: false, powod: 'Za mało pieniędzy.' };
  ksieguj(c, 'Klub: ' + x.n, -x.c); c.klub.rzeczy.push(id); c.dochod = klubStan(c).dochod; return { ok: true };
}
const nazwijKlub = (c, n) => { c.klub.nazwa = String(n || '').slice(0, 28); };
function ksieguj(c, opis, kw) { const K = node ? require('./kariera.js') : root.Kariera; K.ksieguj(c, opis, kw); }

const api = { katalog, kup, wybierz, efekty, naSpec, rozrzut, cechy, klub: klubStan, kupKlub, nazwijKlub, REKA, _: { KIJE, ROZB, AKC, KLUB } };
if (node) { module.exports = api; require('./kariera.js').dochod = c => klubStan(c).dochod; } else { root.KarieraSklep = api; if (root.Kariera) root.Kariera.dochod = c => klubStan(c).dochod; }
})(this);
