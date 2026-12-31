// Celowanie zależne od trudności wbicia.
// Im łatwiejsze zagranie, tym celownik dłuższy i węższy; im trudniejsze, tym krótszy i szerszy.
// Trudność liczy się z kąta cięcia, z drogi białej do trafianej bili i z drogi tej bili do łuzy albo bandy (nie zależy od siły uderzenia).
// Celownik.params(s)            s = { cut: kąt cięcia (rad), d1: droga białej do trafienia, dg: droga trafianej bili do łuzy albo bandy w linii prostej,
//                                     d2: droga trafianej bili do pierwszej przeszkody (ogranicza długość rysunku),
//                                     ref: długość odniesienia dla stołu, dyn: false = bez zmiany długości (prosty celownik) }
//                               zwraca { al: kąt połówkowy klina, L: długość klina, line: długość linii biegu bili w systemie linii, t: trudność 0..1 }
// Celownik.draw(G, s, wyglad)   s jak wyżej oraz O: [x, y] środek trafianej bili, dir: kierunek jej ruchu, R
//                               wyglad: 1 klin, 2 dymek; s = null albo wyglad = 0 chowa celownik
(function (root) {
'use strict';
const T = root.THREE, DEG = Math.PI / 180, STALA = .5; let grp = null, key = '';
function params(s) {
  const ref = s.ref || .7, d2 = Math.max(.04, s.d2 || 0);
  if (s.dyn === false) return { al: 1.6 * DEG, L: Math.max(.07, Math.min(d2 - .03, .75 * ref / .7)), line: STALA, t: 0 };
  const g = Math.pow(1 - Math.cos(Math.min(s.cut || 0, 85 * DEG)), .85);                                        // kąt cięcia: 0 na wprost, 1 przy cienkim cięciu
  const F = Math.max(.6, Math.min(1.9, Math.pow((Math.max(.05, s.d1 == null ? ref : s.d1) / ref) * (Math.max(.12, s.dg == null ? d2 : s.dg) / ref), .4))); // odległości: 1 dla zagrania wzorcowego
  const al = Math.min(20, (1.6 + 16 * g) * F) * DEG, k = Math.pow(1.6 * DEG / al, .8) * ref / .7;
  return { al, L: Math.max(.07, Math.min(d2 - .03, k)), line: Math.max(.09, Math.min(d2, k)), t: Math.max(0, Math.min(1, (al / DEG - 1) / 17)) };
}
const lin = h => { const k = new T.Color(h); return [k.r, k.g, k.b]; };
function clear(G) { if (!grp) return; grp.traverse(o => { if (o.geometry) o.geometry.dispose(); }); if (grp.userData.mat) grp.userData.mat.dispose(); G.sc.remove(grp); grp = null; }
function draw(G, s, v) {
  v = v === 1 || v === 2 ? v : 0; const p = s && v ? params(s) : null;
  const k = p ? [v, s.O[0].toFixed(4), s.O[1].toFixed(4), s.dir.toFixed(4), p.al.toFixed(4), p.L.toFixed(3)].join() : '';
  if (k === key) return; key = k; clear(G); if (!k || !T) return;
  const mat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  grp = new T.Group(); grp.userData.mat = mat; G.sc.add(grp);
  const al = p.al, L = p.L, r0 = Math.min(s.R * 1.08, L * .6), ox = s.O[0], oy = s.O[1], NA = 24, NR = 14, Z = .0022;
  const mesh = (v, cl, ix, ord) => { const ge = new T.BufferGeometry(); ge.setAttribute('position', new T.Float32BufferAttribute(v, 3)); ge.setAttribute('color', new T.Float32BufferAttribute(cl, 4)); ge.setIndex(ix); const m = new T.Mesh(ge, mat); m.renderOrder = ord; m.frustumCulled = false; grp.add(m); };
  const fan = fn => { const vv = [], cl = [], ix = []; for (let i = 0; i <= NR; i++) { const r = r0 + (L - r0) * i / NR; for (let j = 0; j <= NA; j++) { const t = j / NA * 2 - 1, a = s.dir + t * al; vv.push(ox + Math.cos(a) * r, oy + Math.sin(a) * r, Z); cl.push(...fn(i / NR, t)); } }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } mesh(vv, cl, ix, 2); };
  const ray = (t, r1, r2, hw, col, o1, o2) => { const a = s.dir + t * al, dx = Math.cos(a), dy = Math.sin(a), nx = -dy * hw, ny = dx * hw, z = Z + .0003;
    mesh([ox + dx * r1 + nx, oy + dy * r1 + ny, z, ox + dx * r1 - nx, oy + dy * r1 - ny, z, ox + dx * r2 + nx, oy + dy * r2 + ny, z, ox + dx * r2 - nx, oy + dy * r2 - ny, z], [...col, o1, ...col, o1, ...col, o2, ...col, o2], [0, 1, 2, 1, 3, 2], 3); };
  const arc = (r, hw, col, o) => { const vv = [], cl = [], ix = []; for (let j = 0; j <= NA; j++) { const a = s.dir + (j / NA * 2 - 1) * al; for (const rr of [r - hw, r + hw]) { vv.push(ox + Math.cos(a) * rr, oy + Math.sin(a) * rr, Z + .0003); cl.push(...col, o); } if (j) { const q = (j - 1) * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } mesh(vv, cl, ix, 3); };
  if (v === 1) { const c = lin('#fff4d2'); fan(r => [...c, .42 * (1 - .45 * r)]); ray(-1, r0, L, .0024, c, 1, .85); ray(1, r0, L, .0024, c, 1, .85); arc(L, .0024, c, .9); }
  else { const c = lin('#d9efff'), c2 = lin('#ffffff'); fan((r, t) => [...c, .95 * Math.pow(1 - t * t, 1.25) * Math.pow(1 - r, .7) * Math.min(1, r * 9 + .3)]); ray(0, r0, L * .85, .0016, c2, .7, 0); }
}
const api = { draw, params, STALA, NAZWY: ['Linie', 'Klin', 'Dymek'] };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Celownik = api;
})(typeof window !== 'undefined' ? window : this);
