// Grafika gry: stół w kilku wariantach wyglądu, bandy, łuzy, bile, kij, światła i cienie. Rysuje stan z silnika fizyki, sama niczego nie liczy.
(function (root) {
'use strict';
const T3 = root.THREE, P = root.Physics, PI = Math.PI;
const SN = { 0: '#f6efdd', 2: '#f0c20c', 3: '#0f8f4f', 4: '#74401a', 5: '#1b50c0', 6: '#f08aa2', 7: '#0d0d0d' };
const PL = ['#f6efdd', '#f2b807', '#1546b0', '#cf1b22', '#4b2482', '#ee6a12', '#0c6b3c', '#7c1420', '#0d0d0d'];
const col = (kind, id) => kind === 'snooker' ? (SN[id] || '#b40f1c') : PL[id > 8 ? id - 8 : id];
const CLOTHS = [['Niebieskie', '#1668a8'], ['Zielone', '#0d7040'], ['Turniejowe', '#1e86c4'], ['Bordowe', '#7c1626'], ['Grafitowe', '#3a4048'], ['Fioletowe', '#4a2a78'], ['Camel', '#9a7340']];
// warianty wyglądu stołu (pierwszy jest domyślny)
const STYLES = [
  { id: 'arena', name: 'Klubowy ArenA', sub: 'Stół ze środka klubu: palisandrowe listwy, aluminiowe naroża, ciemny fartuch ze skrzynką na bile, zwężane nogi na talerzach.' },
  { id: 'mahon', name: 'Klasyczny mahoń', sub: 'Ciemny mahoń, mosiężne odlewy przy łuzach i cokoły.' },
  { id: 'apex', name: 'Turniejowy grafit', sub: 'Matowy grafit, czarne naroża, cztery stożkowe nogi i światło pod stołem – wzorowany na Predator Apex.' },
  { id: 'ox', name: 'Łuk', sub: 'Czarny stół na łukowej podstawie z aluminiowymi okuciami – wzorowany na Rasson OX.' },
  { id: 'victory', name: 'Turniejowy V', sub: 'Czerń, aluminiowe naroża i podstawa w kształcie litery V – wzorowany na Rasson Victory II Plus.' },
  { id: 'proam', name: 'Palisander', sub: 'Palisandrowe listwy, skośna skrzynia i zwężane nogi – wzorowany na Diamond Pro-Am.' }
];
// ra – promień narożnika ramy, rail – materiał listew, hard – wykończenie łuz, sight – znaczniki, deep – listwa schodzi niżej (ślepa deska)
const CFG = {
  arena: { ra: .08, rail: 'wood', wood: ['#74301f', '#2c0e08', '#a8563a'], streak: 26, hard: 'cast', metal: 'silver', sight: 'dot', mark: 'white', cm: .034 },
  mahon: { ra: .085, rail: 'wood', wood: ['#431a11', '#140403', '#74301b'], hard: 'cast', metal: 'brass', sight: 'dot' },
  apex: { ra: .075, rail: 'matte', hard: 'cast', metal: 'black', sight: 'pin', mark: 'gloss' },
  ox: { ra: .05, rail: 'wood', wood: ['#2b2c2f', '#0c0d0e', '#585b60'], satin: 1, hard: 'cast', metal: 'alu', sight: 'diamond', band: 1, mark: 'white' },
  victory: { ra: .05, rail: 'wood', wood: ['#1b1c1e', '#060607', '#45474b'], satin: 1, hard: 'cast', metal: 'alu', sight: 'diamond', band: 1, mark: 'white' },
  proam: { ra: .05, rail: 'wood', wood: ['#5a1f14', '#1a0504', '#8c3a22'], streak: 26, hard: 'cast', metal: 'black', sight: 'diamond', deep: 1 },
  // stół do snookera (nie ma go na liście wyboru): F – szerokość listwy, zb – dół listwy, ra – łuk narożnika współśrodkowy z łuzą
  star: { ra: .122, F: .1, zb: -.09, rail: 'wood', wood: ['#4a1711', '#170504', '#7c2e1d'], hard: 'cast', metal: 'leather', sight: 'none', mark: 'gloss' }
};
const BQ = T3 && new T3.Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2);
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
let ANISO = 8;
// ---------- skany CC0 (słoje drewna, sukno) ----------
// Plik scena-dane.js leży obok tego pliku i jest doczytywany w tle; bez niego (albo z ?skany=0 w adresie) zostają tekstury rysowane kodem.
const SKAN = { v: 0, lista: [], czeka: true };
(function () { try { const cs = document.currentScript, src = cs && cs.src; if (!src || /[?&]skany=0/.test(location.search)) { SKAN.czeka = false; return; }
  const sc = document.createElement('script'); sc.src = src.replace(/[^\/]*$/, '') + 'scena-dane.js';
  sc.onerror = () => { SKAN.czeka = false; SKAN.lista.length = 0; };
  sc.onload = () => { const D = root.ScenaDane, ks = D && D.obrazy ? Object.keys(D.obrazy) : []; let n = 0; const koniec = () => { if (++n >= ks.length) { SKAN.czeka = false; SKAN.v++; } }; if (!ks.length) { SKAN.czeka = false; SKAN.lista.length = 0; return; }
    for (const k of ks) { const im = new Image(); im.onerror = koniec; im.onload = () => { try { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const q = c.getContext('2d'); q.drawImage(im, 0, 0); const d = q.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4]; SKAN[k] = { w: c.width, h: c.height, a }; } catch (e) { console.warn('skany – obraz ' + k + ':', e); } koniec(); }; im.src = D.obrazy[k]; } };
  document.head.appendChild(sc); } catch (e) { SKAN.czeka = false; } })();
// tekstura, którą trzeba narysować od nowa, gdy skany dojdą po zbudowaniu stołu
const poSkanie = (t, fn) => { if (SKAN.czeka) SKAN.lista.push({ t, fn }); return t; };
const hex3 = (q, c) => { q.fillStyle = c; const h = q.fillStyle; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
function skanOdswiez(G) { if (!SKAN.lista.length) return; const zm = new Set();
  for (const e of SKAN.lista.splice(0)) { const k = e.t.image; if (!k || !k.getContext) continue; try { e.fn(k.getContext('2d'), k.width, k.height); zm.add(k); } catch (er) { console.warn('skany – rysowanie tekstury:', er); } }
  if (!zm.size) return; const tk = t => { if (t && zm.has(t.image)) t.needsUpdate = true; };
  G.sc.traverse(m => { const a = m.material; if (!a) return; for (const x of Array.isArray(a) ? a : [a]) for (const k of TEXK) tk(x[k]); }); tk(G.felt); }
const cv = (W, H, fn, srgb) => { const c = document.createElement('canvas'); c.width = W; c.height = H; fn(c.getContext('2d'), W, H); const t = new T3.CanvasTexture(c); if (srgb !== false) t.colorSpace = T3.SRGBColorSpace; t.anisotropy = ANISO; return t; };
const std = o => new T3.MeshStandardMaterial(o), phy = o => new T3.MeshPhysicalMaterial(o);
const TEXK = ['map', 'bumpMap', 'roughnessMap', 'alphaMap', 'normalMap'];
const kill = o => { if (!o) return; o.traverse(m => { if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); const a = m.material; if (a && !a.userData.keep) { for (const k of TEXK) if (a[k] && !a[k].userData.keep) a[k].dispose(); a.dispose(); } }); if (o.parent) o.parent.remove(o); };
const rep = (t, u, v, rot) => { t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(u, v); if (rot) t.rotation = rot; return t; };

// ---------- tekstury ----------
// sukno: jasny filc z drobnym włosem; kolor nadaje materiał, więc zmiana sukna nie wymaga nowej tekstury
const feltDraw = (q, W, H) => { const sk = SKAN.sukno;
  if (sk && sk.w === W && sk.h === H) { const im = q.createImageData(W, H), d = im.data; for (let i = 0; i < sk.a.length; i++) { const v = Math.min(255, 233 * sk.a[i] / 127.5), j = i * 4; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; } q.putImageData(im, 0, 0); return; }
  q.fillStyle = '#e9e9e9'; q.fillRect(0, 0, W, H); for (let i = 0; i < 52000; i++) { const v = rnd(); q.fillStyle = v > .5 ? `rgba(255,255,255,${.05 + rnd() * .09})` : `rgba(0,0,0,${.05 + rnd() * .1})`; q.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.6, 1); } };
const feltTex = () => poSkanie(cv(512, 512, feltDraw), feltDraw);
// mapa nierówności z funkcji wysokości (kafel powtarzalny)
function normTex(N, hf, k) {
  const c = document.createElement('canvas'); c.width = c.height = N; const q = c.getContext('2d'), im = q.createImageData(N, N), h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = hf(x, y, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const nx = (h[y * N + (x + N - 1) % N] - h[y * N + (x + 1) % N]) * k, ny = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k, m = Math.hypot(nx, ny, 1), i = (y * N + x) * 4; im.data[i] = (nx / m * .5 + .5) * 255; im.data[i + 1] = (ny / m * .5 + .5) * 255; im.data[i + 2] = (1 / m * .5 + .5) * 255; im.data[i + 3] = 255; }
  q.putImageData(im, 0, 0); const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = ANISO; return t;
}
// splot sukna: skośne prążki przędzy z drobną nieregularnością
const weaveTex = () => normTex(256, (x, y, N) => { const a = 2 * PI * 16 / N; return Math.sin((x + y) * a) * .55 + Math.sin((x - y) * a) * .3 + (rnd() - .5) * .9; }, .9);
// drewno: szerokie pasma barwy, długie falujące słoje, ciemne smugi (palisander) i pory; kafel powtarza się wzdłuż słojów bez szwu
const woodDraw = (c, d, hi, streak) => (q, W, H) => { const sk = SKAN.mahon;
  const line = (y, amp, ph, lw, al, cl) => { q.strokeStyle = cl; q.globalAlpha = al; q.lineWidth = lw; q.beginPath(); for (let x = -8; x <= W + 8; x += 8) q.lineTo(x, y + Math.sin(x / W * PI * 2 + ph) * amp + Math.sin(x / W * PI * 6 + ph * 1.7) * amp * .25); q.stroke(); };
  if (sk && sk.w === W && sk.h === H) {                                   // słoje ze skanu, barwy z wariantu stołu: ciemniejsze włókna → d, jaśniejsze → hi
    q.globalAlpha = 1; const C0 = hex3(q, c), D0 = hex3(q, d), H0 = hex3(q, hi), im = q.createImageData(W, H), o = im.data;
    for (let i = 0; i < sk.a.length; i++) { const r = sk.a[i] / 127.5, t = r < 1 ? Math.min(1, (1 - r) * 1.2) : Math.min(1, (r - 1) * .62), E = r < 1 ? D0 : H0, j = i * 4; o[j] = C0[0] + (E[0] - C0[0]) * t; o[j + 1] = C0[1] + (E[1] - C0[1]) * t; o[j + 2] = C0[2] + (E[2] - C0[2]) * t; o[j + 3] = 255; }
    q.putImageData(im, 0, 0);
    for (let i = 0; i < (streak || 0); i++) line(rnd() * H, 3 + rnd() * 11, rnd() * 7, 1.5 + rnd() * 6, .22 + rnd() * .32, d);
    q.globalAlpha = 1; return; }
  q.globalAlpha = 1; q.fillStyle = c; q.fillRect(0, 0, W, H);
  for (let i = 0; i < 30; i++) { q.fillStyle = rnd() > .5 ? hi : d; q.globalAlpha = .04 + rnd() * .1; q.fillRect(0, rnd() * H, W, 6 + rnd() * 44); }
  for (let i = 0; i < 460; i++) line(rnd() * H, 2 + rnd() * 9, rnd() * 7, .4 + rnd() * 1.8, .04 + rnd() * .15, rnd() > .8 ? hi : d);
  for (let i = 0; i < (streak || 0); i++) line(rnd() * H, 3 + rnd() * 11, rnd() * 7, 1.5 + rnd() * 6, .22 + rnd() * .32, d);
  q.fillStyle = d; for (let i = 0; i < 9000; i++) { q.globalAlpha = .05 + rnd() * .13; q.fillRect(rnd() * W, rnd() * H, 3 + rnd() * 9, .8); }
  q.globalAlpha = 1; };
const woodTex = (c, d, hi, streak) => { const fn = woodDraw(c, d, hi, streak); return poSkanie(cv(1024, 512, fn), fn); };
// szczotkowany metal: cienkie rysy wzdłuż
const brushTex = () => cv(256, 256, (q, W, H) => { q.fillStyle = '#dcdcdc'; q.fillRect(0, 0, W, H); for (let i = 0; i < 900; i++) { q.fillStyle = rnd() > .5 ? '#ffffff' : '#8f8f8f'; q.globalAlpha = .05 + rnd() * .13; q.fillRect(0, rnd() * H, W, .6 + rnd()); } q.globalAlpha = 1; });
// bile snookerowe są jednobarwne, więc ich tekstura ma kilka pikseli; numerowane bile bilardowe mają pełną rozdzielczość
const ballTex = (kind, id) => cv(kind === 'snooker' ? 8 : 2048, kind === 'snooker' ? 4 : 1024, (q, W, H) => { const sn = kind === 'snooker';
  // koło na kuli: w odwzorowaniu walcowym poszerzane z szerokością geograficzną, żeby na bili było okrągłe
  const dot = (u, r, c) => { q.fillStyle = c; for (const x of [u, u + 1]) { q.beginPath(); for (let i = 0; i <= 72; i++) { const t = i / 72 * 2 * PI, dy = r * Math.sin(t); q.lineTo(W * x + r * Math.cos(t) / Math.cos(dy / H * PI), H / 2 + dy); } q.fill(); } };
  q.fillStyle = sn || id < 9 ? col(kind, id) : PL[0]; q.fillRect(0, 0, W, H);
  if (!id) { if (!sn) { for (const u of [0, .25, .5, .75]) dot(u, 46, '#c2132b'); q.fillRect(0, 0, W, 46); q.fillRect(0, H - 46, W, 46); } }
  else if (!sn) { if (id > 8) { q.fillStyle = col(kind, id); q.fillRect(0, H * .29, W, H * .42); }
    for (const u of [0, .5]) { dot(u, 138, '#f8f2e2'); q.fillStyle = '#0c0c0c'; q.font = '700 178px "Arial Narrow","Helvetica Neue",Arial,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; for (const x of [u, u + 1]) { q.fillText(id, W * x, H / 2 + 8); if (id === 6 || id === 9) q.fillRect(W * x - 46, H / 2 + 78, 92, 12); } } } });
const blobTex = () => cv(128, 128, (q, W) => { const g = q.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(0,0,0,.96)'); g.addColorStop(.2, 'rgba(0,0,0,.86)'); g.addColorStop(.42, 'rgba(0,0,0,.42)'); g.addColorStop(.7, 'rgba(0,0,0,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = g; q.fillRect(0, 0, W, W); });
const glowTex = () => cv(256, 256, (q, W) => { const g = q.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.55)'); g.addColorStop(.8, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, W, W); });
// napis na fartuchu stołu: biały na przezroczystym tle (używany jako mapa przezroczystości)
const markTex = () => cv(1024, 256, (q, W, H) => { q.fillStyle = '#000'; q.fillRect(0, 0, W, H); q.fillStyle = '#fff'; q.font = 'italic 800 170px "Arial Narrow","Helvetica Neue",Arial,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('ArenA', W / 2, H / 2 + 8); }, false);
// siatka łuzy snookerowej: białe sznurki w romby na przezroczystym tle
const netTex = () => cv(128, 128, (q, W, H) => { q.strokeStyle = '#fff'; q.lineWidth = 11; q.lineCap = 'square'; for (let k = -2; k <= 4; k++) { q.beginPath(); q.moveTo(k * 64, 0); q.lineTo(k * 64 + W, H); q.stroke(); q.beginPath(); q.moveTo(k * 64, 0); q.lineTo(k * 64 - W, H); q.stroke(); } });
// pionowe półwałki (kanelowanie słupków nad nogami)
const reedTex = () => normTex(64, (x, y, N) => Math.abs(Math.sin(x / N * PI)) * 5, 1.4);
// kij: klon na szczycie, przód z ostrzami (intarsja), owijka z lnu, stopka z pierścieniami
const mapleTex = () => cv(64, 512, (q, W, H) => { q.fillStyle = '#e4c38d'; q.fillRect(0, 0, W, H); for (let i = 0; i < 90; i++) { q.fillStyle = rnd() > .5 ? '#f1d9aa' : '#c9a468'; q.globalAlpha = .08 + rnd() * .16; q.fillRect(rnd() * W, 0, .6 + rnd() * 1.6, H); } q.globalAlpha = 1; });
const pointsTex = () => cv(512, 512, (q, W, H) => { q.fillStyle = '#8a3d1c'; q.fillRect(0, 0, W, H); for (let i = 0; i < 120; i++) { q.fillStyle = rnd() > .5 ? '#a85126' : '#5e2410'; q.globalAlpha = .1 + rnd() * .2; q.fillRect(rnd() * W, 0, 1 + rnd() * 3, H); } q.globalAlpha = 1;
  const tri = (cx, hw, y0, c) => { q.fillStyle = c; q.beginPath(); q.moveTo(cx - hw, H); q.lineTo(cx, y0); q.lineTo(cx + hw, H); q.fill(); };
  for (let k = 0; k < 4; k++) for (const dx of [-W, 0, W]) { const cx = (k + .5) * W / 4 + dx; tri(cx, 58, 34, '#efe3c2'); tri(cx, 51, 62, '#1c6a4c'); tri(cx, 44, 90, '#efe3c2'); tri(cx, 38, 116, '#0d0908'); } });
const linenTex = () => cv(256, 256, (q, W, H) => { q.fillStyle = '#141414'; q.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 3) { q.fillStyle = 'rgba(0,0,0,.55)'; q.fillRect(0, y + 2, W, 1); for (let x = 0; x < W;) { const l = 2 + rnd() * 7; if (rnd() > .52) { q.fillStyle = `rgba(232,228,214,${.35 + rnd() * .5})`; q.fillRect(x, y, l, 2); } x += l + rnd() * 3; } } });
const buttTex = () => cv(64, 256, (q, W, H) => { q.fillStyle = '#0f0a09'; q.fillRect(0, 0, W, H); for (const [y, h, c] of [[18, 5, '#c9a24e'], [28, 12, '#efe3c2'], [45, 5, '#c9a24e'], [150, 4, '#c9a24e'], [158, 22, '#8a3d1c'], [184, 4, '#c9a24e']]) { q.fillStyle = c; q.fillRect(0, y, W, h); } });

// ---------- drobna geometria ----------
// pionowa ścianka po łuku (wnętrza łuz, wykładziny)
function wallArc(cx, cy, r0, r1, a0, a1, z0, z1, n, inward) {
  const v = [], ix = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), s = Math.sin(a); v.push(cx + r0 * c, cy + r0 * s, z0, cx + r1 * c, cy + r1 * s, z1); if (i) { const k = (i - 1) * 2; if (inward) ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); else ix.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); } }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// ścianka w dół od obrysu (lista punktów), zwężana ku środkowi (cx, cy) w skali k
function wallPoly(pts, cx, cy, k, z0, z1) {
  const v = [], ix = [], n = pts.length;
  for (let i = 0; i <= n; i++) { const p = pts[i % n]; v.push(p[0], p[1], z0, cx + (p[0] - cx) * k, cy + (p[1] - cy) * k, z1); if (i) { const j = (i - 1) * 2; ix.push(j, j + 1, j + 2, j + 2, j + 1, j + 3); } }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function seg(v, o, ax, ay, bx, by, hw, z) { const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l * hw, ny = dx / l * hw, q = [ax + nx, ay + ny, ax - nx, ay - ny, bx + nx, by + ny, bx + nx, by + ny, ax - nx, ay - ny, bx - nx, by - ny]; for (let i = 0; i < 6; i++) { v[o++] = q[2 * i]; v[o++] = q[2 * i + 1]; v[o++] = z; } }
// materiały i stałe geometrie linii celowania żyją przez całą grę: przy ruchu kija powstaje tylko nowa wstęga, a program cieniujący nie jest budowany od nowa
const AIMM = {}, AIMG = {};
const aimMat = (c, op, side) => { const k = c + '|' + op + '|' + side; let m = AIMM[k]; if (!m) { m = AIMM[k] = new T3.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, side }); m.userData.keep = true; } return m; };
const aimGeo = (k, mk) => { let g = AIMG[k]; if (!g) { g = AIMG[k] = mk(); g.userData.keep = true; } return g; };
const ribbon = (p, hw, z) => { const v = []; for (let i = 1; i < p.length; i++) seg(v, v.length, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], hw, z); return v; };
const flat = (v, c, op) => { const ge = new T3.BufferGeometry(); ge.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); const m = new T3.Mesh(ge, aimMat(c, op, 2)); m.frustumCulled = false; m.renderOrder = 3; return m; };
const rrect = (a, b, r) => { const s = new T3.Shape(); s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, PI / 2); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, PI / 2, PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, PI, PI * 1.5); return s; };
// obrys zaokrąglonego prostokąta jako punkty (przeciwnie do zegara, początek na środku boku +x), opcjonalnie przesunięty
const rr = (a, b, r, n, ox, oy) => { r = Math.max(.003, Math.min(r, a - .001, b - .001)); n = n || 8; ox = ox || 0; oy = oy || 0; const o = [[ox + a, oy]]; for (const [cx, cy, a0] of [[a - r, b - r, 0], [-a + r, b - r, PI / 2], [-a + r, -b + r, PI], [a - r, -b + r, 1.5 * PI]]) for (let i = 0; i <= n; i++) { const t = a0 + PI / 2 * i / n; o.push([ox + cx + r * Math.cos(t), oy + cy + r * Math.sin(t)]); } return o; };
// bryła rozpięta między poziomymi obrysami [[punkty, z], …] od góry do dołu; gładka po obwodzie, ostra na załamaniach
function loft(rings, capB, capT) {
  const v = [], uv = [], ix = [], n = rings[0][0].length;
  for (let r = 0; r + 1 < rings.length; r++) { const [pa, za] = rings[r], [pb, zb] = rings[r + 1], base = v.length / 3; let la = 0;
    for (let i = 0; i <= n; i++) { const a = pa[i % n], b = pb[i % n]; if (i) { const q = pa[i - 1]; la += Math.hypot(a[0] - q[0], a[1] - q[1]); } v.push(a[0], a[1], za, b[0], b[1], zb); uv.push(la, za, la, zb); if (i) { const k = base + (i - 1) * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } }
  const cap = (rg, up) => { const base = v.length / 3; let cx = 0, cy = 0; for (const p of rg[0]) { cx += p[0]; cy += p[1]; } cx /= n; cy /= n; v.push(cx, cy, rg[1]); uv.push(cx, cy); for (const p of rg[0]) { v.push(p[0], p[1], rg[1]); uv.push(p[0], p[1]); } for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + (i + 1) % n; if (up) ix.push(base, a, b); else ix.push(base, b, a); } };
  if (capB) cap(rings[rings.length - 1], false); if (capT) cap(rings[0], true);
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// jak loft, ale z ostrymi krawędziami także po obwodzie (obrysy z prostych odcinków)
function loftFlat(rings) {
  const v = [], uv = [], n = rings[0][0].length;
  for (let r = 0; r + 1 < rings.length; r++) { const [pa, za] = rings[r], [pb, zb] = rings[r + 1]; let la = 0;
    for (let i = 0; i < n; i++) { const a0 = pa[i], a1 = pa[(i + 1) % n], b0 = pb[i], b1 = pb[(i + 1) % n], l = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
      v.push(a0[0], a0[1], za, b0[0], b0[1], zb, a1[0], a1[1], za, a1[0], a1[1], za, b0[0], b0[1], zb, b1[0], b1[1], zb); uv.push(la, za, la, zb, la + l, za, la + l, za, la, zb, la + l, zb); la += l; } }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
// toczony trzon z wypukłymi półwałkami: wiersze [promień, wysokość, głębokość rowka] od góry, nf półwałków po m odcinków
function fluted(rows, nf, m) {
  const n = nf * m, v = [], ix = [];
  rows.forEach(([R, z, d], j) => { for (let i = 0; i <= n; i++) { const t = i / n * 2 * PI, r = R - d * (1 - Math.abs(Math.sin(t * nf / 2))); v.push(r * Math.cos(t), r * Math.sin(t), z); }
    if (j) for (let i = 0; i < n; i++) { const a = (j - 1) * (n + 1) + i, b = a + n + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } });
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const shp = pts => { const s = new T3.Shape(); pts.forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](p[0], p[1])); s.closePath(); return s; };
// profil w płaszczyźnie (x, z) wyciągnięty w poprzek stołu na szerokość wy
const prof = (shape, wy, bev) => { const g = new T3.ExtrudeGeometry(shape, { depth: wy, bevelEnabled: !!bev, bevelSize: bev || 0, bevelThickness: bev || 0, bevelSegments: 3, curveSegments: 30 }); g.translate(0, 0, -wy / 2); g.rotateX(PI / 2); return g; };
// słoje na krótkich listwach ramy biegną wzdłuż listwy, tak jak na długich
function railUV(ge, A, B) { const p = ge.attributes.position, uv = ge.attributes.uv, a = new T3.Vector3(), b = new T3.Vector3(), c = new T3.Vector3();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3; b.sub(a); c.sub(a); b.cross(c); if (Math.abs(b.z) < .7 * b.length()) continue;
    if (Math.abs(mx) - A > Math.abs(my) - B) for (let k = i; k < i + 3; k++) uv.setXY(k, p.getY(k), p.getX(k)); } }

// ---------- otoczenie do odbić ----------
// półciemny klub: ciemnozielone ściany, czerwone okna, pomarańczowy bar, krata jasnych paneli nad stołem i plamy światła pod sąsiednimi lampami
// widok sali ze środka stołu (sześć kierunków) jako tło odbić; stół, bile i kij są na ten czas ukryte
function hallCube(G) {
  const h = G.hall; if (!h || !h.group) return null; if (G.hcFor === h && G.hc) return G.hc.texture;
  if (G.hc) G.hc.dispose(); G.hcFor = h;
  const rt = G.hc = new T3.WebGLCubeRenderTarget(256, { type: T3.HalfFloatType }), cc = new T3.CubeCamera(.25, 70, rt), off = [G.tg, G.bg, G.cue, G.pg, G.zg].filter(o => o && o.visible);
  cc.position.set(0, 0, .4); G.sc.add(cc); for (const o of off) o.visible = false; if (h.update) h.update(cc);
  const tm = G.gl.toneMapping; G.gl.toneMapping = T3.NoToneMapping; G.gl.shadowMap.needsUpdate = true; cc.update(G.gl, G.sc); G.gl.toneMapping = tm; G.cienN = 2;   // ujęcie otoczenia jest bez stołu i bil: cienie liczone dla niego osobno, a potem od nowa dla obrazu gry
  G.sc.remove(cc); for (const o of off) o.visible = true;
  return rt.texture;
}
function envMake(G, cloth) {
  const E = new T3.Scene(), pm = new T3.PMREMGenerator(G.gl), bm = c => new T3.MeshBasicMaterial({ color: c, side: 1 }), hd = (r, g, b) => new T3.MeshBasicMaterial({ color: new T3.Color(r, g, b), side: 2 });
  const eb = (w, d, h, m, x, y, z, rot) => { const q = new T3.Mesh(new T3.BoxGeometry(w, d, h), m); q.position.set(x, y, z); if (rot) q.rotation.z = rot; E.add(q); };
  const hi = G.hall && G.hall.info, club = !!(hi && hi.tables), bg = hallCube(G), k = cloth ? 1 : .42, nb = cloth ? .6 : 1, lz = club && hi.lampZ || 1.16;
  if (bg) E.background = bg;
  else { const room = new T3.Mesh(new T3.BoxGeometry(22, 16, 2.75), [bm('#2a1c14'), bm('#221810'), bm('#14241d'), bm('#14241d'), bm('#2b2924'), bm('#1a1617')]); room.position.z = 2.75 / 2 - .79; E.add(room); }
  if (club) {                                                                                         // lampa jak w sali: dwie oprawy w linii, od spodu świecący raster
    for (const s of [-.77, .77]) { eb(1.47, .272, .016, hd(24 * k, 23 * k, 20 * k), s, 0, lz + .004); eb(1.52, .31, .09, hd(.3, .3, .27), s, 0, lz + .06); }
    for (const t of hi.tables) { if (Math.hypot(t.x, t.y) < .6) continue; const a = (t.kat || 0) * PI / 180, c = Math.cos(a), s = Math.sin(a); for (const u of [-.77, .77]) eb(1.47, .272, .016, hd(6 * nb, 5.6 * nb, 4.6 * nb), t.x + c * u, t.y + s * u, lz + .004, a); }
  } else {                                                                                            // arena albo brak sali: krata jasnych paneli na ciemnej ramie
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) eb(.6, .5, .02, hd(8.6 * k, 8.3 * k, 7.5 * k), (i - 1.5) * .67, (j - .5) * .57, 1.25);
    eb(2.86, 1.26, .02, hd(.015, .015, .015), 0, 0, 1.28);
  }
  if (!bg) {
    eb(5.6, 3.6, .01, hd(.8 * k, .76 * k, .62 * k), 0, 0, 1.94);                                                // sufit rozjaśniony nad stołem
    for (const [x, y] of [[-3.7, 3.2], [3.5, 2.8], [-3.7, -3.2], [3.4, -2.6], [7, 2.2], [7.2, -2.8], [-1, 7], [-8, -3]]) { for (const s of [-.75, .75]) eb(1.42, .24, .03, hd(6 * nb, 5.6 * nb, 4.4 * nb), x + s, y, 1.25); eb(2.6, 1.35, .02, hd(.1, .62, .28), x, y, 0); }
    eb(.05, 2.4, 1.1, hd(2.2, 1.3, .5), -10.9, 3.5, .9);                                               // bar
    for (const x of [-6, -2.5, 1, 4.5]) eb(2.2, .05, 1.2, hd(.42, .09, .08), x, -7.9, 1);              // okna z czerwonymi roletami
    eb(1.2, .05, 1.2, hd(2.6, 2.4, 1.2), 8, -7.9, 1);
  }
  if (cloth) { const c = new T3.Color(cloth); eb(2.54, 1.27, .01, hd(c.r * 1.25, c.g * 1.25, c.b * 1.25), 0, 0, -.022); eb(3.1, 1.83, .01, hd(.09, .045, .03), 0, 0, -.03); }
  else if (!bg) eb(6, 4.4, .01, hd(.1, .085, .08), 0, 0, -.785);                                       // wykładzina w świetle lamp
  const rt = pm.fromScene(E, .006); pm.dispose(); E.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) [].concat(m.material).forEach(q => q.dispose()); });
  return rt;
}
// otoczenie bil zawiera sukno pod spodem, dlatego liczy się od nowa przy zmianie koloru
const ballIBL = sh => { const c = T3.ShaderChunk.lights_fragment_maps; if (c) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', c.replace(/iblIrradiance \+= getIBLIrradiance\( ([\w.]+) \);/, 'iblIrradiance += getIBLIrradiance( $1 ) * 0.5;')); };
function ballEnv(G) { const c = (G.cloth || '#1668a8') + (G.hall ? G.hall.group.uuid : ''); if (G.envB && G.envBc === c) return; const old = G.envBrt; G.envBc = c; G.envBrt = envMake(G, G.cloth || '#1668a8'); G.envB = G.envBrt.texture; for (const m of G.bm) m.material.envMap = G.envB; if (old) old.dispose(); }

// po zmianie sali (klub ↔ arena) odbicia na stole i bilach liczone są od nowa
function envSync(G) { const h = G.hall || null; if (G.envH === h) return; G.envH = h; const old = G.env, ort = G.envRt; G.envRt = envMake(G, null); G.env = G.envRt.texture; G.sc.traverse(m => { const a = m.material; if (a && a.envMap === old) a.envMap = G.env; }); if (ort) ort.dispose(); ballEnv(G); }
function init(canvas, o) {
  o = o || {};
  const gl = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.keep });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T3.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false; gl.toneMapping = T3.ACESFilmicToneMapping; gl.toneMappingExposure = 1.0; gl.outputColorSpace = T3.SRGBColorSpace;
  ANISO = Math.min(16, gl.capabilities.getMaxAnisotropy());
  const sc = new T3.Scene(); sc.background = new T3.Color('#0c0a09');
  const cam = new T3.PerspectiveCamera(40, 1, .03, 60); cam.up.set(0, 0, 1);
  const hemi = new T3.HemisphereLight('#fff1dc', '#4c4541', .34); hemi.position.set(0, 0, 1); sc.add(hemi);
  // dwa reflektory nad stołem: jasna wyspa światła z miękkim brzegiem, cienie bil
  const lt = [-1, 1].map(s => { const l = new T3.SpotLight('#fff0d8', 6, 7.5, .86, .75, 2); l.castShadow = true; const sm = Math.min(o.shadow || 1024, 1024); l.shadow.mapSize.set(sm, sm); l.shadow.camera.near = .4; l.shadow.camera.far = 3.9; l.shadow.bias = -.00035; l.shadow.normalBias = .0018; l.userData.s = s; sc.add(l, l.target); return l; });
  const G = { gl, sc, cam, env: null, envB: null, envBrt: null, lt, hemi, tg: null, bg: null, bm: [], sh: [], pg: null, cue: null, kind: null, cloth: null, style: null, led: [], w: null, hall: null, felt: feltTex(), weave: weaveTex(), blob: blobTex(), v: new T3.Vector3(), v2: new T3.Vector3() };
  const env = G.env = (G.envRt = envMake(G, null)).texture; G.envH = null;
  G.felt.wrapS = G.felt.wrapT = T3.RepeatWrapping; for (const t of [G.felt, G.weave, G.blob]) t.userData.keep = true;
  // po powrocie na kartę i po odzyskaniu obrazu przez kartę graficzną klatka jest rysowana od nowa
  try { const odswiez = () => { G.rysN = 3; G.cienN = 3; }; document.addEventListener('visibilitychange', odswiez); addEventListener('pageshow', odswiez); canvas.addEventListener('webglcontextrestored', odswiez); } catch (e) {}
  // kij: kreda na kopułce, skórzana końcówka, tulejka, klonowy szczyt, łącznik, przód z ostrzami, owijka, stopka, odbojnik
  const cue = G.cue = new T3.Group(), TR = .0048, RC = .0075, th = Math.asin(TR / RC); let s = RC * (1 - Math.cos(th));
  { const m = new T3.Mesh(new T3.SphereGeometry(RC, 24, 8, 0, 2 * PI, 0, th), std({ color: '#3f78b4', roughness: 1 })); m.position.y = -RC; m.castShadow = true; cue.add(m); }
  const lacq = (map, extra) => phy(Object.assign({ map, roughness: .32, clearcoat: 1, clearcoatRoughness: .08, envMap: env, envMapIntensity: .7 }, extra));
  const metal = c => std({ color: c, roughness: .22, metalness: 1, envMap: env, envMapIntensity: 1.1 });
  for (const [r0, r1, l, m] of [
    [TR, .005, .006, std({ color: '#5b3a24', roughness: .9 })],
    [.005, .0053, .022, phy({ color: '#f4eee0', roughness: .3, clearcoat: .6, clearcoatRoughness: .2, envMap: env, envMapIntensity: .5 })],
    [.0053, .0098, .70, std({ map: rep(mapleTex(), 1, 3), roughness: .38, envMap: env, envMapIntensity: .45 })],
    [.0099, .0101, .014, metal('#d6d8dc')],
    [.0101, .0122, .29, lacq(pointsTex())],
    [.0123, .0124, .006, metal('#c9a24e')],
    [.0122, .0136, .29, std({ map: rep(linenTex(), 3, 26), roughness: .85 })],
    [.0137, .0138, .006, metal('#c9a24e')],
    [.0137, .0148, .085, lacq(buttTex())],
    [.015, .0144, .022, std({ color: '#0b0908', roughness: .75 })]]) {
    const q = new T3.Mesh(new T3.CylinderGeometry(r0, r1, l, 32), m); q.position.y = -s - l / 2; q.castShadow = true; cue.add(q); s += l; }
  sc.add(cue);
  // sala w tle
  if (root.Sala && o.hall !== false) { try { G.hall = root.Sala.build(T3, { floorZ: -.79, tableL: 2.54, tableW: 1.27, maxAniso: ANISO, uklad: o.uklad }); sc.add(G.hall.group); } catch (e) { console.error('Sala:', e); G.hall = null; } }
  if (!G.hall) { const f = new T3.Mesh(new T3.PlaneGeometry(40, 40), std({ color: '#4a2024', roughness: .95 })); f.position.z = -.79; f.receiveShadow = true; sc.add(f); sc.fog = new T3.Fog('#0c0a09', 6, 20); }
  return G;
}
function resize(G, W, H, pr) { const k = W + 'x' + H + 'x' + pr; if (G.sz === k) return; G.sz = k; G.gl.setPixelRatio(pr); G.gl.setSize(W, H, false); G.cam.aspect = W / H; G.cam.updateProjectionMatrix(); }

// ---------- stół ----------
const sheenOf = c => new T3.Color(c).lerp(new T3.Color('#ffffff'), .25), ledOf = c => new T3.Color(c).lerp(new T3.Color('#3aa0ff'), .35).multiplyScalar(1.5);
function table(G, T, clothColor, styleId) {
  kill(G.tg); const tg = G.tg = new T3.Group(); G.sc.add(tg); const kind = G.kind = T.kind; G.cloth = clothColor; G.led = [];
  const pick = G.style = (STYLES.find(q => q.id === styleId) || STYLES[0]).id, sid = T.kind === 'snooker' ? 'star' : pick, C = CFG[sid];
  const { L, W } = T.spec, hx = L / 2, hy = W / 2, D = T.D, sn = kind === 'snooker', env = G.env, floorZ = -.79;
  const add = (geo, mat, x = 0, y = 0, z = 0, sh = 3) => { const m = new T3.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !!(sh & 1); m.receiveShadow = !!(sh & 2); tg.add(m); return m; };
  // ---- materiały ----
  G.felt.repeat.set(12.5, 12.5); G.weave.repeat.set(55, 55);
  const clM = side => phy({ map: G.felt, color: clothColor, roughness: .97, normalMap: G.weave, normalScale: new T3.Vector2(.5, .5), sheen: .3, sheenRoughness: .5, sheenColor: sheenOf(clothColor), envMap: env, envMapIntensity: .08, side: side || 0 });
  const clothM = clM(), cushM = clM(2); G.clothM = [clothM, cushM];
  const black = std({ color: '#0b0a0a', roughness: .85, side: 2 }), dark = new T3.MeshBasicMaterial({ color: '#020202' });
  const chrome = std({ color: '#e9edf3', metalness: 1, roughness: .07, envMap: env, envMapIntensity: 1.35 });
  const silver = sid === 'arena' ? std({ color: '#bbb9b2', metalness: 1, roughness: .3, envMap: env, envMapIntensity: 1.3 }) : std({ map: rep(brushTex(), 6, 6), color: '#b9bdc3', metalness: 1, roughness: .34, envMap: env, envMapIntensity: 1.2 });
  const plast = std({ color: '#0d0d0e', roughness: .42, envMap: env, envMapIntensity: .7 }), alu = C.metal === 'alu' ? std({ map: rep(brushTex(), 6, 6), color: '#d6d9dd', metalness: .55, roughness: .36, envMap: env, envMapIntensity: 1.5 }) : silver;
  const leather = std({ color: '#bd8350', roughness: .62, envMap: env, envMapIntensity: .35 });
  const polished = C.metal === 'black' || sid === 'arena' ? plast : C.metal === 'leather' ? leather : std({ color: C.metal === 'brass' ? '#d8b05c' : '#dfe2e7', metalness: 1, roughness: .12, envMap: env, envMapIntensity: 1.3 });
  const brass = std({ map: rep(brushTex(), 6, 6), color: sn ? '#c0914a' : '#d0a652', metalness: 1, roughness: .26, envMap: env, envMapIntensity: 1.3 });
  const rubber = std({ color: '#0d0d0e', roughness: .55, envMap: env, envMapIntensity: .25 });
  const matte = std({ color: '#141518', roughness: .5, metalness: .1, envMap: env, envMapIntensity: .5 }), matteB = std({ color: '#141518', roughness: .5, metalness: .1, envMap: env, envMapIntensity: 1.3 });
  const satin = std({ color: '#0e0f11', roughness: .4, metalness: .1, envMap: env, envMapIntensity: 1.1 });
  const gloss = (c, e) => phy({ color: c, roughness: .34, clearcoat: 1, clearcoatRoughness: .035, envMap: env, envMapIntensity: e });
  const gblack = gloss('#060607', .45), gblackB = gloss('#060607', 1.4), gwhite = gloss('#eceef0', .5), gwhiteB = gloss('#eceef0', 1.5);
  const lac = (tex, o) => phy(Object.assign({ map: tex, roughness: .4, clearcoat: 1, clearcoatRoughness: .06, envMap: env, envMapIntensity: .45 }, o));
  const wd = C.wood || ['#3b1710', '#120403', '#6a2a18'], wt = woodTex(wd[0], wd[1], wd[2], C.streak);
  const woodM = lac(rep(wt, 1.1, 4.2), C.satin ? { roughness: .55, clearcoat: .25, clearcoatRoughness: .3, envMapIntensity: .4 } : undefined), woodV = lac(rep(wt.clone(), 1.1, 4.2, PI / 2), { envMapIntensity: 1.3 }), woodB = lac(wt, { envMapIntensity: 1.5 });          // woodV: słoje pionowo (nogi)
  woodV.map.userData.keep = false; woodV.map.needsUpdate = true;
  const railM = { wood: woodM, matte, gblack, gwhite }[C.rail], metalM = C.metal === 'brass' ? brass : C.metal === 'black' ? plast : C.metal === 'leather' ? leather : alu;
  const mk = C.mark ? markTex() : null, markM = !mk ? null : C.mark === 'gloss' ? std({ color: '#0a0a0b', roughness: .1, metalness: .35, envMap: env, envMapIntensity: 1.8, alphaMap: mk, transparent: true, depthWrite: false }) : std({ color: '#e9ebee', roughness: .55, alphaMap: mk, transparent: true, depthWrite: false, emissive: sid === 'arena' ? '#ffffff' : '#000000', emissiveIntensity: .16 });
  // ---- płyta z otworami łuz ----
  const bed = C.F ? rrect(hx + D + C.F + .002, hy + D + C.F + .002, C.ra + .002) : rrect(hx + .15, hy + .15, .01);                 // płyta sięga pod listwy dalej niż wycięcia łuz
  for (const p of T.pockets) { const h = new T3.Path(); p.cut.forEach((q, i) => h[i ? 'lineTo' : 'moveTo'](q[0], q[1])); h.closePath(); bed.holes.push(h);
    add(wallPoly(p.cut, p.x, p.y, .8, 0, -.13), black, 0, 0, 0, 0);
    { const ax = Math.atan2(p.oy, p.ox), f = Math.acos(Math.max(-1, Math.min(1, p.lcos + .05)));                       // sukno zawinięte na krawędź płyty od strony stołu
      add(wallArc(p.x, p.y, p.r - .0003, p.r - .0003, ax + f, ax + 2 * PI - f, .0002, -.024, 40, true), clothM, 0, 0, 0, 2); }
    add(new T3.CircleGeometry(p.lr + .02, 40), dark, p.lx, p.ly, -.129, 0); }
  add(new T3.ShapeGeometry(bed, 48), clothM, 0, 0, 0, 2);
  // ---- gumy band (profil: podcięcie, nos, skos do ramy) ----
  const top = T.h + .007;
  for (const o of T.outlines) { const v = [], ix = [], uv = []; o.pts.forEach((p, i) => { const hor = o.nx === 0, bx = hor ? p[0] : o.base[0], by = hor ? o.base[1] : p[1];
      for (const q of [[p[0] - o.nx * .012, p[1] - o.ny * .012, 0], [p[0], p[1], T.h], [p[0], p[1], T.h], [bx, by, top]]) { v.push(...q); uv.push(q[0] * 12.5, q[1] * 12.5); }
      if (i) { const a = (i - 1) * 4, b = i * 4; for (const k of [0, 2]) ix.push(a + k, b + k, a + k + 1, b + k, b + k + 1, a + k + 1); } });
    const ge = new T3.BufferGeometry(); ge.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); ge.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); ge.setIndex(ix); ge.computeVertexNormals();
    if (ge.attributes.normal.getZ(6) < 0) { ge.setIndex(ix.reverse()); ge.computeVertexNormals(); } add(ge, cushM); }
  cushM.map = G.felt.clone(); cushM.map.repeat.set(1, 1); cushM.normalMap = G.weave.clone(); cushM.normalMap.repeat.set(4.4, 4.4); cushM.normalScale.set(.25, .25); for (const t of [cushM.map, cushM.normalMap]) { t.userData.keep = false; t.needsUpdate = true; }
  { const v = [], cl = [], ix = [], rows = [[-.014, .5], [.004, .4], [.02, .16], [.05, 0]];
    for (const o of T.outlines) { let mx = 0, my = 0; for (const p of o.pts) { mx += p[0]; my += p[1]; } const sg = mx * o.nx + my * o.ny > 0 ? -1 : 1, nx = o.nx * sg, ny = o.ny * sg, b0 = v.length / 3;
      o.pts.forEach((p, i) => { for (const [d, a] of rows) { v.push(p[0] + nx * d, p[1] + ny * d, .0004); cl.push(0, 0, 0, a); }
        if (i) for (let r = 0; r + 1 < rows.length; r++) { const a = b0 + (i - 1) * rows.length + r, b = a + rows.length; ix.push(a, b, a + 1, b, b + 1, a + 1); } }); }
    const ge = new T3.BufferGeometry(); ge.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); ge.setAttribute('color', new T3.Float32BufferAttribute(cl, 4)); ge.setIndex(ix);
    const m = add(ge, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: 2 }), 0, 0, 0, 0); m.renderOrder = 1; G.cstrip = m; }
  // ---- rama z wycięciami na łuzy ----
  const cast = C.hard === 'cast' && (!sn || sid === 'star'), hard = cast ? 'cast' : C.hard === 'cast' ? 'plate' : C.hard, lt = cast ? .0086 : .0068;
  // K: łuzy opisane okręgiem wykładziny (tylnej ścianki z fizyki); wokół niego wycinana jest rama i układane są okucia
  const A = hx + D, B = hy + D, F = C.F || (sn ? .13 : .12), ra = C.ra, a2 = A + F, b2 = B + F, K = T.pockets.map(p => Object.assign({}, p, { x: p.lx, y: p.ly })), rp = p => p.lr + lt, cm = C.cm || .016, zb = C.zb || (C.deep ? -.115 : -.05);
  // łuk wokół łuzy w obrębie ramy: od jednej linii podstawy band do drugiej
  const half = (p, r) => (p.type === 'corner' ? .75 * PI : .5 * PI) - Math.asin(Math.min(1, (p.type === 'corner' ? A - Math.abs(p.x) : B - Math.abs(p.y)) / r));
  const arcP = (p, r, n) => { const a = Math.atan2(p.oy, p.ox), h = half(p, r), o = []; for (let i = 0; i <= n; i++) { const t = a - h + 2 * h * i / n; o.push([p.x + r * Math.cos(t), p.y + r * Math.sin(t)]); } return o; };
  const fr = rrect(a2, b2, ra), inn = new T3.Path(); let first = true;
  for (const i of [2, 3, 5, 1, 0, 4]) for (const q of arcP(K[i], rp(K[i]), 28)) { inn[first ? 'moveTo' : 'lineTo'](q[0], q[1]); first = false; }
  fr.holes.push(inn);
  const BEV = { bevelEnabled: true, bevelSize: .006, bevelThickness: .004, bevelSegments: 4 };
  { const ge = new T3.ExtrudeGeometry(fr, Object.assign({ depth: top - .004 - zb, curveSegments: 20 }, BEV)); railUV(ge, A, B); add(ge, railM, 0, 0, zb); }
  // ---- wykładziny wycięć i wykończenie łuz ----
  for (const p of K) { const a = Math.atan2(p.oy, p.ox), cor = p.type === 'corner', lr = rp(p) - (cast ? .0086 : .0068), wl = half(p, rp(p));
    add(wallArc(p.x, p.y, lr, lr, a - wl, a + wl, -.002, top + .001, 40, true), C.metal === 'leather' ? leather : black, 0, 0, 0, 2);
    if (hard === 'cast') {                                                                          // odlew obejmujący narożnik albo środek listwy
      const g = .0015, rc = rp(p) - .0012, ar = arcP(p, rc, 36), sx = Math.sign(p.x), sy = Math.sign(p.y), R = ra + g, pts = [];
      if (cor) { const onS = q => Math.abs(Math.abs(q[0]) - A) < 1e-5, as = onS(ar[0]) ? ar : ar.slice().reverse(), pS = as[0], pL = as[as.length - 1], xc = pL[0] - sx * cm, yc = pS[1] - sy * cm;
        pts.push([xc, sy * B], [xc, sy * (b2 + g)]); for (let i = 0; i <= 12; i++) { const u = PI / 2 * i / 12; pts.push([sx * (a2 + g - R + R * Math.sin(u)), sy * (b2 + g - R + R * Math.cos(u))]); }
        pts.push([sx * (a2 + g), yc], [sx * A, yc], ...as); }
      else { const xe = Math.abs(ar[0][0]), xc = xe + (C.cm ? .013 : .016), as = ar[0][0] > 0 ? ar : ar.slice().reverse(); pts.push([-xc, sy * B], [-xc, sy * (b2 + g)], [xc, sy * (b2 + g)], [xc, sy * B], ...as); }
      { const lth = C.metal === 'leather', bt = lth ? .009 : .004; add(new T3.ExtrudeGeometry(shp(pts), Object.assign({ depth: top + .0012 - bt - (zb - .002), curveSegments: 8 }, BEV, lth ? { bevelThickness: bt, bevelSegments: 6 } : null)), !cor && sid === 'arena' ? plast : metalM, 0, 0, zb - .002); }
      add(new T3.ExtrudeGeometry(shp(arcP(p, rp(p) + .011, 40).concat(arcP(p, rp(p) - .0076, 40).reverse())), { depth: .0014, bevelEnabled: true, bevelSize: .0008, bevelThickness: .0008, bevelSegments: 2 }), polished, 0, 0, top + .0022, 2);
    } else {                                                                                        // obręcz na listwie wokół wycięcia
      const ro = rp(p) + (hard === 'plate' ? .02 : hard === 'ring' ? .0036 : .0045), ri = rp(p) - .0062, hh = hard === 'plate' ? .002 : .0013;
      add(new T3.ExtrudeGeometry(shp(arcP(p, ro, 40).concat(arcP(p, ri, 40).reverse())), { depth: hh, bevelEnabled: true, bevelSize: .0006, bevelThickness: .0006, bevelSegments: 2 }), hard === 'plate' ? metalM : hard === 'ring' ? silver : rubber, 0, 0, top + .0008, 2);
    } }
  // chromowana listwa wzdłuż górnej krawędzi ramy
  const ringS = (ao, bo, ro, ai, bi, ri) => { const s = rrect(ao, bo, ro), h = new T3.Path(); rrect(ai, bi, ri).getPoints(12).reverse().forEach((q, i) => h[i ? 'lineTo' : 'moveTo'](q.x, q.y)); h.closePath(); s.holes.push(h); return s; };
  if (C.band) add(new T3.ExtrudeGeometry(ringS(a2 + .0082, b2 + .0082, ra + .0082, a2 - .007, b2 - .007, Math.max(.01, ra - .007)), { depth: .02, bevelEnabled: true, bevelSize: .0012, bevelThickness: .0012, bevelSegments: 2, curveSegments: 16 }), C.metal === 'alu' ? alu : chrome, 0, 0, top - .0196);
  // ---- korpus i nogi wg wariantu ----
  const zf = zb - .002, lf = (rings, mat, capB, sh, capT) => add(loft(rings, capB, capT), mat, 0, 0, 0, sh === undefined ? 3 : sh), kx = a2 / 1.435;
  const cyl = (r0, r1, h, x, y, zc, mat, n) => { const m = add(new T3.CylinderGeometry(r0, r1, h, n || 24), mat, x, y, zc); m.rotation.x = PI / 2; return m; };
  const rod = (a, b, r0, r1, mat) => { const d = new T3.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), m = add(new T3.CylinderGeometry(r1, r0, l, 24), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), d.normalize()); return m; };
  // ramka okienka zwrotu bil na ścianie czołowej (dir: +1 koniec +x, -1 koniec -x)
  const win = (x, dir, yc, zc, wy, hz, fm, t) => { const o = new T3.Shape(); o.moveTo(-wy / 2, -hz / 2); o.lineTo(wy / 2, -hz / 2); o.lineTo(wy / 2, hz / 2); o.lineTo(-wy / 2, hz / 2); o.closePath(); const h = new T3.Path(); h.moveTo(-wy / 2 + t, -hz / 2 + t); h.lineTo(-wy / 2 + t, hz / 2 - t); h.lineTo(wy / 2 - t, hz / 2 - t); h.lineTo(wy / 2 - t, -hz / 2 + t); h.closePath(); o.holes.push(h);
    const turn = g => { g.rotateX(PI / 2); g.rotateZ(dir * PI / 2); return g; };
    add(turn(new T3.ExtrudeGeometry(o, { depth: .007, bevelEnabled: false })), fm, x, dir * yc, zc); add(turn(new T3.PlaneGeometry(wy - t, hz - t)), dark, x + dir * .0012, dir * yc, zc, 0); };
  const foot = (x, y, r) => { cyl(r, r, .012, x, y, floorZ + .016, chrome); cyl(r * .86, r * .86, .01, x, y, floorZ + .005, rubber); };
  const sidePl = (w, h, mat, ax, s, d, c, z) => { const m = add(new T3.PlaneGeometry(w, h), mat, ax ? s * d : c, ax ? c : s * d, z, 2); if (ax) m.rotation.set(0, s * PI / 2, s * PI / 2); else m.rotation.set(s > 0 ? -PI / 2 : PI / 2, 0, s > 0 ? PI : 0); return m; };
  if (sid === 'arena') {
    // stół klubowy ze zdjęć sali (opis: zdjecia-sali/spis-elementow.md, rozdz. 2): cienka srebrna listewka pod bandą, ciemny fartuch zwężany ku dołowi
    // z satynowymi osłonami na narożach, skrzynka na bile z trzema okienkami na jednym końcu, cofnięty cokół, cztery ciemne zwężane nogi
    // ze srebrną listewką na krawędzi, trzpienie na płaskich okrągłych talerzach, biały napis na fartuchu
    const zt = -.067, za = -.335, ia = .014, sl = .07, r1 = .06, e = .0035, zk = k => zt + (za - zt) * k, ap = (k, d) => rr(a2 - ia - sl * k + (d || 0), b2 - ia - sl * k + (d || 0), r1, 10);
    const apM = phy({ color: '#110b0a', roughness: .36, clearcoat: .55, clearcoatRoughness: .22, envMap: env, envMapIntensity: .9 }), legM = std({ color: '#aaa291', metalness: 1, roughness: .28, envMap: env, envMapIntensity: 1.05 }), legD = legM.clone(); legD.side = 2;
    lf([[rr(a2 - .006, b2 - .006, ra, 10), zf + .002], [rr(a2 - .003, b2 - .003, ra, 10), zf - .006], [rr(a2 - .003, b2 - .003, ra, 10), zt + .004], [rr(a2 - .009, b2 - .009, ra, 10), zt]], alu);   // listewka pod bandą
    lf([[ap(0), zt + .006], [ap(1), za + .006], [ap(1, -.003), za]], apM, true);                                      // fartuch
    lf([[ap(1, -.032), za + .004], [ap(1, -.032), za - .052], [ap(1, -.038), za - .058]], matte, true);              // cofnięty cokół
    // osłony na narożach fartucha: jedna bryła z odlewem na listwie, niżej węższe (ok. 12 cm u góry, 8 cm u dołu na każdą ściankę)
    { const cp = K.find(p => p.type === 'corner'), ca = arcP(cp, rp(cp) - .0012, 8), e0 = ca[0], e1 = ca[ca.length - 1], sh = Math.abs(Math.abs(e0[0]) - A) < 1e-5, pS = sh ? e0 : e1, pL = sh ? e1 : e0, xe = Math.abs(pL[0]) - cm, ye = Math.abs(pS[1]) - cm;
      // wiersze od góry: [połowa długości, połowa szerokości, promień naroża, jaka część ramion, wysokość]; trzy pierwsze leżą w licu odlewu na listwie
      const RW = [[a2 + .0068, b2 + .0068, ra + .0068, 1, zf + .008], [a2 + .0068, b2 + .0068, ra + .0068, 1, zf - .006], [a2 + .0035, b2 + .0035, ra + .0035, 1, zt + .001]];
      for (const k of [.08, .3, .55, .8, .97, 1]) RW.push([a2 - ia - sl * k + e, b2 - ia - sl * k + e, r1 + e, .64 - .2 * k, zk(k)]);
      RW.push([a2 - ia - sl - .004, b2 - ia - sl - .004, r1, .44, za + .0015]);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const v = [], ix = []; let nc = 0;
        RW.forEach(([ax, by, r, f, z], j) => { const wl = Math.max(.02, (ax - r - xe) * f), ws = Math.max(.02, (by - r - ye) * f), row = [];
          row.push([ax - r - wl, by - .006], [ax - r - wl, by], [ax - r - wl + .005, by]);
          for (let i = 0; i <= 12; i++) { const t = PI / 2 * i / 12; row.push([ax - r + r * Math.sin(t), by - r + r * Math.cos(t)]); }
          row.push([ax, by - r - ws + .005], [ax, by - r - ws], [ax - .006, by - r - ws]); nc = row.length;
          for (const q of row) v.push(sx * q[0], sy * q[1], z);
          if (j) for (let i = 0; i + 1 < nc; i++) { const a = (j - 1) * nc + i, b = j * nc + i; ix.push(a, b, a + 1, b, b + 1, a + 1); } });
        const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals();
        { const nm = g.attributes.normal, mid = 3 * nc + 9; if (nm.getX(mid) * sx + nm.getY(mid) * sy < 0) { g.setIndex(ix.reverse()); g.computeVertexNormals(); } } add(g, alu, 0, 0, 0, 1); } }
    // skrzynka na bile na końcu +x: dwa krótsze okienka u góry, jedno długie pod nimi, srebrne ramki, między górnymi tabliczka
    { const th = Math.atan(sl / (zt - za)), ct = Math.cos(th), st = Math.sin(th), bs = new T3.Matrix4().makeBasis(new T3.Vector3(0, 1, 0), new T3.Vector3(st, 0, ct), new T3.Vector3(ct, 0, -st));
      const put = (g, m, yc, k, o, sh) => { const q = add(g, m, 0, 0, 0, sh); bs.clone().setPosition(a2 - ia - sl * k + o * ct, yc, zk(k) - o * st).decompose(q.position, q.quaternion, q.scale); return q; };
      const frame = (yc, k, wy, hz) => { const o = new T3.Shape(), t = .01; o.moveTo(-wy / 2, -hz / 2); o.lineTo(wy / 2, -hz / 2); o.lineTo(wy / 2, hz / 2); o.lineTo(-wy / 2, hz / 2); o.closePath(); const h = new T3.Path(); h.moveTo(-wy / 2 + t, -hz / 2 + t); h.lineTo(-wy / 2 + t, hz / 2 - t); h.lineTo(wy / 2 - t, hz / 2 - t); h.lineTo(wy / 2 - t, -hz / 2 + t); h.closePath(); o.holes.push(h);
        put(new T3.ExtrudeGeometry(o, { depth: .004, bevelEnabled: true, bevelSize: .001, bevelThickness: .001, bevelSegments: 2 }), alu, yc, k, .0012, 1); put(new T3.PlaneGeometry(wy - t, hz - t), dark, yc, k, .0016, 0); };
      frame(-.2, .25, .33, .085); frame(.2, .25, .33, .085); frame(0, .61, .71, .09); put(new T3.PlaneGeometry(.06, .02), alu, 0, .25, .0016, 0); }
    // nogi: ciemne, zwężane ku dołowi i lekko rozchylone, ze srebrną listewką przy zewnętrznej krawędzi; trzpień na płaskim okrągłym talerzu
    { const lx = a2 - .44, ly = .46, zl = za - .05, zn = floorZ + .085, sp = .028, ht = .105, hb = .056, fp = [[.094, 0], [.0965, .004], [.094, .0105], [.084, .0135], [.03, .0155], [.0225, .02], [.021, .07], [.021, .09]].map(q => new T3.Vector2(q[0], q[1]));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const x = sx * lx, y = sy * ly, fx = x + sx * sp, fy = y + sy * sp;
        lf([[rr(ht, ht, .02, 6, x, y), zl + .02], [rr(ht, ht, .02, 6, x, y), zl], [rr(hb, hb, .014, 6, fx, fy), zn]], apM, true);
        rod([x + sx * (ht + .001), y + sy * (ht - .034), zl - .004], [fx + sx * (hb + .001), fy + sy * (hb - .02), zn + .004], .0036, .0036, legM);
        rod([x + sx * (ht - .034), y + sy * (ht + .001), zl - .004], [fx + sx * (hb - .02), fy + sy * (hb + .001), zn + .004], .0036, .0036, legM);
        const ft = new T3.LatheGeometry(fp, 48); ft.rotateX(PI / 2); add(ft, legD, fx, fy, floorZ + .003); cyl(.088, .088, .003, fx, fy, floorZ + .0015, rubber); } }
    // biały napis na fartuchu przy prawym końcu każdego długiego boku
    if (markM) { const th = Math.atan(sl / (zt - za)); for (const s of [-1, 1]) { const m = sidePl(.34, .085, markM, 0, s, b2 - ia - sl * .45 + .0014, -s * (a2 - .52), zk(.45)); m.rotation.x += (s > 0 ? -1 : 1) * th; } }
  } else if (sid === 'mahon') {
    const dz = sn ? .2 : .27, z1 = zf - dz, ai = a2 - .035, bi = b2 - .035;
    add(new T3.ExtrudeGeometry(ringS(a2 + .004, b2 + .004, ra + .004, a2 - .004, b2 - .004, ra - .004), { depth: .014, bevelEnabled: false, curveSegments: 16 }), brass, 0, 0, -.058);
    lf([[rr(ai, bi, ra), zf], [rr(ai, bi, ra), z1 + .02], [rr(ai - .012, bi - .012, ra), z1]], woodB, true);
    lf([[rr(ai + .003, bi + .003, ra), z1 + .034], [rr(ai + .003, bi + .003, ra), z1 + .022]], brass);
    if (sn) { const pr = [[0, 0], [.085, 0], [.085, -.07], [.068, -.085], [.092, -.12], [.078, -.17], [.052, -.36], [.058, -.42], [.078, -.455], [.06, -.49], [.072, -.5], [.072, floorZ - z1], [0, floorZ - z1]].map(q => new T3.Vector2(q[0], q[1])).reverse();
      for (const x of [-.86, -.3, .3, .86]) for (const y of [-.78, .78]) add(new T3.LatheGeometry(pr, 28), woodV, x * hx, y * hy, z1).rotation.x = PI / 2; }
    else for (const x of [-.62, .62]) { const cx = x * hx, by = b2 - .19;
      lf([[rr(.235, by + .03, .05, 8, cx), z1], [rr(.2, by, .05, 8, cx), z1 - .05], [rr(.2, by, .05, 8, cx), -.71], [rr(.25, by + .045, .05, 8, cx), -.745], [rr(.25, by + .045, .05, 8, cx), floorZ]], woodB);
      lf([[rr(.203, by + .003, .05, 8, cx), z1 - .06], [rr(.203, by + .003, .05, 8, cx), z1 - .072]], brass); }
  } else if (sid === 'apex') {
    // wysoka skrzynia w matowym graficie, od czoła lekko zwężana ku dołowi; błyszczące czarne naroża, cztery stożkowe nogi z talerzykami, światło pod stołem
    const ai = a2 - .012, bi = b2 - .012, zA = -.455, sl = .05, cw = .105, hp = zf - zA - .03, zc = (zf + zA) / 2;
    const panel = std({ color: '#5f6269', roughness: .62, metalness: .15, envMap: env, envMapIntensity: 1.3 }), led = new T3.MeshBasicMaterial({ color: ledOf(clothColor) });
    lf([[rr(ai, bi, ra), zf], [rr(ai - sl, bi, ra), zA]], panel, true);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) lf([[rr(cw, cw, .07, 8, sx * (ai - cw + .004), sy * (bi - cw + .004)), zf + .001], [rr(cw, cw, .07, 8, sx * (ai - sl - cw + .004), sy * (bi - cw + .004)), zA - .004]], gblackB, true);
    lf([[rr(ai + .002, bi + .002, ra), zf + .001], [rr(ai + .002, bi + .002, ra), zf - .016]], gblackB);
    for (const s of [-1, 1]) sidePl(.8, .2, markM, 0, s, bi + .0012, 0, zc).renderOrder = 1;
    lf([[rr(ai - sl - .05, bi - .05, ra), zA + .0005], [rr(ai - sl - .05, bi - .05, ra), zA - .008]], led, false, 0); G.led.push(led);
    const glow = new T3.MeshBasicMaterial({ map: glowTex(), color: ledOf(clothColor), transparent: true, opacity: .5, blending: T3.AdditiveBlending, depthWrite: false }); G.led.push(glow);
    const gm = add(new T3.PlaneGeometry(2 * a2 + 1.3, 2 * b2 + 1.3), glow, 0, 0, floorZ + .006, 0); gm.renderOrder = 1;
    for (const x of sn ? [-1, 0, 1] : [-1, 1]) for (const sy of [-1, 1]) { const cx = x * (ai - sl - .2), cy = sy * (bi - .2);
      lf([[rr(.108, .108, .075, 8, cx, cy), zA + .002], [rr(.066, .066, .05, 8, cx, cy), floorZ + .032]], gblackB);
      cyl(.05, .05, .014, cx, cy, floorZ + .027, satin); cyl(.074, .086, .02, cx, cy, floorZ + .01, gblackB, 32); }
  } else if (sid === 'ox') {
    // smukły czarny fartuch; podstawa jak sklepienie na czterech stopach: łuk od strony długiej i od czoła, stopy z aluminium
    const ai = a2 - .016, bi = b2 - .016, r1 = Math.max(.02, ra - .008), zA = -.178, zl = floorZ + .036, hb = zA - zl, satin2 = satin.clone(); satin2.side = 2;
    lf([[rr(ai, bi, r1), zf], [rr(ai, bi, r1), zA + .012], [rr(ai - .012, bi - .012, r1), zA]], satin, true);
    for (const s of [-1, 1]) sidePl(.5, .125, markM, 0, s, bi + .001, 0, (zf + zA) / 2).renderOrder = 1;
    const x0 = .8 * kx, x1 = 1.13 * kx, x2 = .955 * kx, wyh = b2 - .17, tS = .2, yo = wyh - tS, zT = zA + .004, zAp = zA - .075, cxo = x1 - .1, czo = zT - .03;
    const sh = new T3.Shape(); sh.moveTo(-x0, zT); sh.lineTo(x0, zT); sh.quadraticCurveTo(cxo, czo, x1, zl); sh.lineTo(x2, zl); sh.quadraticCurveTo(0, 2 * zAp - zl, -x2, zl); sh.lineTo(-x1, zl); sh.quadraticCurveTo(-cxo, czo, -x0, zT);
    for (const sy of [-1, 1]) add(prof(sh, tS, .004), satin, 0, sy * (wyh - tS / 2), 0);
    // ściany czołowe: powierzchnia po zewnętrznym łuku, wycięta od dołu łukiem między stopami
    const qb = t => [(1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cxo + t * t * x1, (1 - t) * (1 - t) * zT + 2 * t * (1 - t) * czo + t * t * zl], hc = hb * .56, ny = 20, nt = 12, th = .075;
    for (const sx of [-1, 1]) { const v = [], ix = [], id = (j, i, k) => (j * (nt + 1) + i) * 2 + k;
      for (let j = 0; j <= ny; j++) { const y = -yo + 2 * yo * j / ny, zc = zl + hc * (1 - (y / yo) * (y / yo)); let lo = 0, hi = 1; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (qb(m)[1] > zc) lo = m; else hi = m; }
        for (let i = 0; i <= nt; i++) { const p = qb(lo * i / nt); v.push(sx * p[0], y, p[1], sx * (p[0] - th), y, p[1]); } }
      for (let j = 0; j < ny; j++) { for (let i = 0; i < nt; i++) for (const k of [0, 1]) ix.push(id(j, i, k), id(j + 1, i, k), id(j, i + 1, k), id(j + 1, i, k), id(j + 1, i + 1, k), id(j, i + 1, k));
        ix.push(id(j, nt, 0), id(j + 1, nt, 0), id(j, nt, 1), id(j + 1, nt, 0), id(j + 1, nt, 1), id(j, nt, 1)); }
      const ge = new T3.BufferGeometry(); ge.setAttribute('position', new T3.Float32BufferAttribute(v, 3)); ge.setIndex(ix); ge.computeVertexNormals(); add(ge, satin2); }
    lf([[rr(x0 - .03, wyh, .03), zT], [rr(x0 - .03, wyh, .03), zAp + .004]], satin, true);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(new T3.BoxGeometry(x1 - x2 + .03, tS + .016, .036), alu, sx * (x1 + x2) / 2, sy * (wyh - tS / 2), floorZ + .018);
  } else if (sid === 'star') {
    // turniejowy stół do snookera: mahoniowe listwy, złoty pas z napisem, cofnięta mahoniowa płycina, złota żłobkowana listwa u dołu,
    // osiem toczonych złotych nóg na kanelowanych słupkach, skórzane okucia łuz z siatkami i drucianymi prowadnicami bil
    const gold = std({ color: '#d2ac58', metalness: .62, roughness: .32, envMap: env, envMapIntensity: 1.3 }), goldF = std({ color: '#c9a454', metalness: .3, roughness: .42, envMap: env, envMapIntensity: .9 }), bead = gloss('#6a1a12', .7);
    const wire = std({ color: '#0c0c0d', roughness: .45, metalness: .6, envMap: env, envMapIntensity: .6 });
    const reedM = std({ color: '#4c1611', roughness: .3, normalMap: rep(reedTex(), 9, 1), normalScale: new T3.Vector2(1.2, 1.2), envMap: env, envMapIntensity: 1.2 });
    const netM = std({ map: rep(netTex(), 12, 6), color: '#f2f0e8', alphaTest: .3, side: 2, roughness: .9 });
    const zG = -.014, hG = zG - zb, zP = -.205, zM = zP - .048, z1 = -.292, bv = .0075;
    const pc = K.find(p => p.type === 'corner'), pm = K.find(p => p.type !== 'corner'), px = Math.abs(pc.x), py = Math.abs(pc.y), my = Math.abs(pm.y), rcs = p => arcP(p, rp(p) - .0012, 36);
    const xC = Math.min(...rcs(pc).map(q => Math.abs(q[0]))) - .016 - bv, yC = Math.min(...rcs(pc).map(q => Math.abs(q[1]))) - .016 - bv, xM = Math.abs(rcs(pm)[0][0]) + .016 + bv;
    const box = (wx, wy, h, mat, x, y, zc) => add(new T3.BoxGeometry(wx, wy, h), mat, x, y, zc);
    // złoty pas pod listwą i mahoniowy wałek nad nim: odcinki między skórzanymi okuciami łuz
    for (const s of [-1, 1]) { for (const e of [-1, 1]) { const xm = e * (xC + xM) / 2, lx = xC - xM;
        box(lx, .01, hG, goldF, xm, s * (b2 + .0045), zb + hG / 2); box(lx, .014, .011, bead, xm, s * (b2 + .0055), zG + .0055);
        sidePl(.27, .066, markM, 0, s, b2 + .0098, e * (xC - .36), zb + hG / 2).renderOrder = 1; }
      box(.01, 2 * yC, hG, goldF, s * (a2 + .0045), 0, zb + hG / 2); box(.014, 2 * yC, .011, bead, s * (a2 + .0055), 0, zG + .0055);
      sidePl(.27, .066, markM, 1, s, a2 + .0098, -s * .42, zb + hG / 2).renderOrder = 1; }
    // fartuch: obrys ze ściętymi narożnikami (za siatkami łuz narożnych) i wnękami przy łuzach środkowych
    const ring = off => { const a = a2 - off, b = b2 - off, S = px + py - .004 - 1.414 * (off - .03), ya = S - a, xb = S - b, wn = .052 + off, yn = my - .01 - off;
      return [[a, ya], [xb, b], [wn, b], [wn, yn], [-wn, yn], [-wn, b], [-xb, b], [-a, ya], [-a, -ya], [-xb, -b], [-wn, -b], [-wn, -yn], [wn, -yn], [wn, -b], [xb, -b], [a, -ya]]; };
    add(loftFlat([[ring(.03), zf], [ring(.03), zP]]), woodB);
    { const rg = [[ring(.03), zP]]; for (let i = 0; i <= 8; i++) rg.push([ring(i % 2 ? .016 : .022), zP - .003 - i * .0052]); rg.push([ring(.03), zM]); add(loftFlat(rg), gold); }
    add(new T3.ShapeGeometry(shp(ring(.03))), black, 0, 0, zM, 0);
    // nogi: toczona głowica, trzon z półwałkami, pierścień i spłaszczona kula u dołu
    const lath = (pr, n) => { const g = new T3.LatheGeometry(pr.map(q => new T3.Vector2(q[0], q[1])).reverse(), n); g.rotateX(PI / 2); return g; };
    const gA = lath([[.066, 0], [.066, -.01], [.058, -.014], [.058, -.022], [.074, -.03], [.092, -.048], [.1, -.072], [.097, -.094], [.084, -.114], [.068, -.13], [.06, -.138], [.058, -.146], [.066, -.152], [.078, -.158]], 28);
    const gB = fluted([[.078, -.158, 0], [.097, -.172, .0055], [.095, -.2, .0065], [.067, -.384, .0048], [.066, -.39, 0]], 18, 6);
    const gC = lath([[.066, -.39], [.073, -.396], [.075, -.403], [.07, -.41], [.057, -.416], [.054, -.424], [.064, -.432], [.082, -.444], [.089, -.458], [.086, -.47], [.074, -.481], [.062, -.487], [.06, floorZ - z1]], 28);
    const post = (x, y, rot) => { const m = add(new T3.BoxGeometry(.19, zf - z1, .19), reedM, x, y, (zf + z1) / 2); m.rotation.set(PI / 2, rot, 0);
      const p = add(new T3.BoxGeometry(.206, .014, .206), gold, x, y, z1 + .007); p.rotation.set(PI / 2, rot, 0); for (const g of [gA, gB, gC]) add(g, gold, x, y, z1); };
    for (const s of [-1, 1]) for (const e of [-1, 1]) { post(e * .6, s * (b2 - .109), 0); post(e * (px - .0636), s * (py - .0636), PI / 4); }
    // siatki łuz (zawieszone pod skórzanym okuciem) i druciane prowadnice bil wzdłuż długich boków
    const gN = lath([[.05, -.003], [.054, -.02], [.055, -.06], [.051, -.1], [.04, -.135], [.022, -.152], [.004, -.158]], 20);
    const wr = (a, b, r) => { const d = new T3.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), m = add(new T3.CylinderGeometry(r, r, l, 7), wire, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 1); m.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), d.normalize()); };
    const cage = (x0, dir, s) => { const x1 = x0 + dir * .36, yc = s * (b2 + .008), zr = zP - .008, ze = zr - .012;
      for (const o of [-1, 1]) { wr([x0, yc + o * .02, zr], [x1, yc + o * .02, ze], .0032); wr([x1, yc + o * .02, ze], [x1 + dir * .012, yc + o * .02, ze + .034], .0032); }
      wr([x1 + dir * .012, yc - .02, ze + .034], [x1 + dir * .012, yc + .02, ze + .034], .0032);
      for (const u of [.06, .3]) wr([x0 + dir * u, s * (b2 - .02), zr - u * .0333 - .004], [x0 + dir * u, yc + s * .024, zr - u * .0333 - .004], .0032); };
    for (const s of [-1, 1]) { add(gN, netM, 0, s * (my + .02), zf, 0); cage(s * .05, s, s);
      for (const e of [-1, 1]) { add(gN, netM, e * (px + .042), s * (py + .042), zf, 0); cage(e * (px - .01), -e, s); } }
    // falisty wieszak na podpórki pod czołem stołu
    for (const s of [-1, 1]) { const x = s * (a2 - .024), zt = zM + .004, pts = [[-.25, zt], [-.25, zt - .1]]; for (let k = 0; k <= 8; k++) pts.push([-.2 + k * .05, zt - .12 + (k % 2 ? .05 : 0)]); pts.push([.25, zt - .1], [.25, zt]);
      add(new T3.TubeGeometry(new T3.CatmullRomCurve3(pts.map(q => new T3.Vector3(x, q[0], q[1])), false, 'catmullrom', .35), 90, .0034, 6), wire, 0, 0, 0, 1); }
  } else if (sid === 'victory') {
    // czarny fartuch z dużymi aluminiowymi narożnikami; podstawa: płyta z aluminiowym obrzeżem, dwa ramiona w kształcie litery V i klin między nimi
    const ai = a2 - .016, bi = b2 - .016, r1 = Math.max(.03, ra - .008), zA = -.215, zp = floorZ + .052, ext = .05, hA = zf - zA + .002, zm = (zf + zA) / 2 - .001;
    lf([[rr(ai, bi, r1), zf], [rr(ai, bi, r1), zA]], satin, true);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const cx = sx * (ai - r1), cy = sy * (bi - r1), am = Math.atan2(sy, sx);
      add(wallArc(cx, cy, r1 + .0025, r1 + .0025, am - PI / 4, am + PI / 4, zA - .002, zf, 10, false), alu);
      sidePl(ext, hA, alu, 0, sy, bi + .0025, sx * (ai - r1 - ext / 2), zm); sidePl(ext, hA, alu, 1, sx, ai + .0025, sy * (bi - r1 - ext / 2), zm); }
    for (const s of [-1, 1]) sidePl(.46, .115, markM, 0, s, bi + .001, s * .55 * a2, zm).renderOrder = 1;
    const pl = .76 * kx, pw = b2 - .3;
    lf([[rr(pl, pw, .012, 3), zp], [rr(pl, pw, .012, 3), floorZ + .014]], std({ color: '#0d0e10', roughness: .62, metalness: .05, envMap: env, envMapIntensity: .5 }), false, 3, true);
    lf([[rr(pl + .004, pw + .004, .014, 3), floorZ + .018], [rr(pl + .004, pw + .004, .014, 3), floorZ]], alu);
    for (const sx of [-1, 1]) lf([[rr(.2 * kx, b2 - .19, .012, 2, sx * .84 * kx, 0), zA + .002], [rr(.17 * kx, .3, .012, 2, sx * .21 * kx, 0), zp - .002]], satin);
    lf([[rr(.2 * kx, .25, .012, 2), floorZ + .27], [rr(.36 * kx, .31, .012, 2), zp - .002]], satin, false, 3, true);
  } else {                                                                                          // proam
    // skośna skrzynia z palisandru z czarną listwą u dołu, okienko zwrotu bil, cztery zwężane nogi
    const ai = a2 - .014, bi = b2 - .014, rc = Math.max(.02, ra * .7), ins = .085, z1 = -.375, zs = z1 + .028, lx = sn ? [-1, 0, 1] : [-1, 1];
    lf([[rr(ai, bi, rc), zf], [rr(ai - ins, bi - ins, rc), zs]], woodB);
    lf([[rr(ai - ins + .004, bi - ins + .004, rc), zs], [rr(ai - ins + .004, bi - ins + .004, rc), z1]], plast, true);
    { const xs = z => ai - ins * (zf - z) / (zf - zs) + .0015, qd = (wy, zt, zd, mat, e) => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute([xs(zd) + e, -wy / 2, zd, xs(zd) + e, wy / 2, zd, xs(zt) + e, wy / 2, zt, xs(zt) + e, -wy / 2, zt], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(g, mat, 0, 0, 0, 0); };
      qd(.46, -.165, -.305, plast, 0); qd(.4, -.18, -.29, dark, .001); }
    for (const kx2 of lx) for (const sy of [-1, 1]) { const cx = kx2 * (ai - ins - .115), cy = sy * (bi - ins - .115);
      lf([[rr(.088, .088, .012, 3, cx, cy), z1 + .004], [rr(.058, .058, .009, 3, cx, cy), floorZ + .03]], woodV);
      cyl(.034, .04, .03, cx, cy, floorZ + .015, plast); }
  }
  // ---- znaczniki na ramie ----
  if (!sn) { const st = C.sight, dm = st === 'pin' || st === 'pinD' ? std({ color: st === 'pinD' ? '#2a2c30' : '#e6e8ec', metalness: 1, roughness: .2, envMap: env, envMapIntensity: 1.2 }) : phy({ color: '#f7f1e2', roughness: .22, clearcoat: 1, clearcoatRoughness: .1, envMap: env, envMapIntensity: .9 });
    const dg = st === 'diamond' ? new T3.CylinderGeometry(.0088, .0088, .0016, 4) : new T3.CylinderGeometry(st === 'dot' ? .0056 : .0042, st === 'dot' ? .0056 : .0042, .0016, 20);
    const d = (x, y, along) => { const m = add(dg, dm, x, y, top + .001, 0); m.rotation.x = PI / 2; if (st === 'diamond') m.scale.set(along ? .58 : 1, 1, along ? 1 : .58); };
    for (let i = 1; i < 8; i++) if (i !== 4) for (const s of [-1, 1]) d(-hx + L * i / 8, s * (B + F * .5), true); for (let i = 1; i < 4; i++) for (const s of [-1, 1]) d(s * (A + F * .5), -hy + W * i / 4, false); }
  // ---- linie i punkty na suknie ----
  const lm = new T3.MeshBasicMaterial({ color: '#f1f6ee', transparent: true, opacity: .55, depthWrite: false }), ln = (ge, x, y) => { const m = add(ge, lm, x, y, .0005, 0); m.renderOrder = 1; return m; };
  if (sn) { const s = P.spots(T); ln(new T3.PlaneGeometry(.003, W), s.baulk, 0); ln(new T3.RingGeometry(s.D - .0015, s.D + .0015, 96, 1, PI / 2, PI), s.baulk, 0); for (let i = 2; i < 8; i++) ln(new T3.CircleGeometry(.005, 20), s[i][0], s[i][1]); }
  else { ln(new T3.CircleGeometry(.006, 20), L / 4, 0); ln(new T3.PlaneGeometry(.0018, W), -L / 4, 0); }
  for (const l of G.lt) { const x = l.userData.s * hx * .5; l.position.set(x, 0, sn ? 1.95 : 1.75); l.target.position.set(x * .9, 0, 0); l.intensity = sn ? 12 : 9.5; l.angle = sn ? .88 : .78; l.penumbra = sn ? .75 : .85; l.shadow.camera.far = 3.9; }
  kill(G.pg); G.pg = null; G.pk = null;
  ballEnv(G);
}
function clothColor(G, c) { G.cloth = c; if (G.clothM) for (const m of G.clothM) { m.color.set(c); if (m.sheenColor) m.sheenColor.copy(sheenOf(c)); } for (const m of G.led || []) m.color.copy(ledOf(c)); ballEnv(G); }

// ---------- bile ----------
// tekstury bil powstają raz i służą kolejnym partiom tego samego rodzaju gry (przy zmianie gry poprzednie są zwalniane)
const BALLTX = { kind: null, t: {} };
function ballTx(kind, k) {
  if (BALLTX.kind !== kind) { for (const i in BALLTX.t) BALLTX.t[i].dispose(); BALLTX.t = {}; BALLTX.kind = kind; }
  let t = BALLTX.t[k]; if (!t) { t = BALLTX.t[k] = ballTex(kind, k); t.userData.keep = true; } return t;
}
function balls(G, w) {
  kill(G.bg); const bg = G.bg = new T3.Group(), R = w.T.spec.R, ge = new T3.SphereGeometry(R, 48, 32), kind = w.T.kind; G.sc.add(bg); G.w = w;
  const bl = new T3.PlaneGeometry(1, 1); G.bm = []; ballEnv(G);
  G.sh = []; G.bm = w.balls.map(b => { const k = kind === 'snooker' && b.id >= 11 ? 11 : b.id;
    // żywica fenolowa: gładka, z ostrym odbiciem opraw w warstwie lakieru
    const mt = phy({ map: ballTx(kind, k), roughness: .08, ior: 1.6, clearcoat: 1, clearcoatRoughness: .02, envMap: G.envB, envMapIntensity: 1.0 }); mt.onBeforeCompile = ballIBL;
    const m = new T3.Mesh(ge, mt); m.castShadow = true; m.receiveShadow = true; bg.add(m);
    const s = new T3.Mesh(bl, new T3.MeshBasicMaterial({ map: G.blob, transparent: true, depthWrite: false, opacity: .6 })); s.renderOrder = 2; bg.add(s); G.sh.push(s); return m; });
}
function sync(G, w) {
  if (G.w !== w || G.bm.length !== w.balls.length) balls(G, w); const R = w.T.spec.R;
  w.balls.forEach((b, i) => { const m = G.bm[i], s = G.sh[i]; m.visible = b.on; s.visible = b.on && b.z > R - .002 && !b.pk;
    if (b.on) { m.position.set(b.x, b.y, b.z); m.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]).multiply(BQ); const h = Math.max(0, b.z - R), k = R * (3.3 + h * 30); s.position.set(b.x, b.y, .0012); s.scale.set(k, k, 1); s.material.opacity = .66 / (1 + h * 40); } });
}
// kij: a, b – punkt uderzenia (ułamek promienia), pull – odsunięcie końcówki od bili
function cue(G, w, show, phi, elev, a, b, pull) {
  G.cue.visible = show; if (!show) return; const cb = w.balls[0], R = w.T.spec.R, fx = Math.cos(phi), fy = Math.sin(phi), ce = Math.cos(elev), se = Math.sin(elev);
  const d = [fx * ce, fy * ce, -se], u = [fx * se, fy * se, ce], r = [fy, -fx, 0], c = Math.sqrt(Math.max(0, 1 - a * a - b * b));
  const p = [cb.x, cb.y, cb.z].map((q, i) => q + R * (a * r[i] + b * u[i] - c * d[i]) - d[i] * pull);
  G.cue.position.set(p[0], p[1], p[2]); G.cue.quaternion.setFromUnitVectors(G.v.set(0, 1, 0), G.v2.set(d[0], d[1], d[2]));
}
// linie celowania: tor białej do pierwszej bili, bila-duch, kierunki po zderzeniu
function aim(G, pk, R, kind) {
  if (G.pk === pk) return; G.pk = pk; kill(G.pg); G.pg = null; if (!pk) return; const pg = G.pg = new T3.Group();
  if (pk.cue.length > 1) pg.add(flat(ribbon(pk.cue, .0028, .0022), '#fffbe8', .8));
  if (pk.hit) { const m = new T3.Mesh(aimGeo('k' + R, () => new T3.SphereGeometry(R, 32, 20)), aimMat('#ffffff', .26, 0)); m.position.set(pk.hit.x, pk.hit.y, R); m.renderOrder = 4; pg.add(m);
    const g = new T3.Mesh(aimGeo('p' + R, () => new T3.RingGeometry(R - .003, R, 48)), aimMat('#fffbe8', .9, 2)); g.position.set(pk.hit.x, pk.hit.y, .0024); g.renderOrder = 3; pg.add(g); }
  else if (pk.cue.length) { const e = pk.cue[pk.cue.length - 1], g = new T3.Mesh(aimGeo('p' + R, () => new T3.RingGeometry(R - .003, R, 48)), aimMat('#fffbe8', .8, 2)); g.position.set(e[0], e[1], .0024); g.renderOrder = 3; pg.add(g); }
  if (pk.after && pk.after.length > 1) pg.add(flat(ribbon(pk.after, .0022, .0022), '#fffbe8', .55));
  if (pk.obj && pk.obj.length > 1) pg.add(flat(ribbon(pk.obj, .0028, .0022), col(kind, pk.id) === '#0d0d0d' ? '#8a8a8a' : col(kind, pk.id), .9));
  G.sc.add(pg);
}
// zaznaczenie obszaru, w którym wolno położyć białą
function zone(G, T, mode) {
  if (G.zk === mode) return; G.zk = mode; kill(G.zg); G.zg = null; if (!mode) return; const { L, W } = T.spec, R = T.spec.R, zg = G.zg = new T3.Group(), m = new T3.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .1, depthWrite: false });
  let ge; if (mode === 'D') { const s = P.spots(T); ge = new T3.CircleGeometry(s.D, 64, PI / 2, PI); ge.translate(s.baulk, 0, 0); } else if (mode === 'head') { ge = new T3.PlaneGeometry(L / 4 - R, W - 2 * R); ge.translate(-L / 2 + R + (L / 4 - R) / 2, 0, 0); } else ge = new T3.PlaneGeometry(L - 2 * R, W - 2 * R);
  const q = new T3.Mesh(ge, m); q.position.z = .0007; q.renderOrder = 1; zg.add(q); G.sc.add(zg);
}
// ---------- obróbka obrazu: cieniowanie szczelin, poświata jasnych świateł, głębia ostrości, odwzorowanie tonów ----------
// poziom 2 = pełna, 1 = sama poświata, 0 = wyłączona (obraz rysowany wprost, jak dawniej)
// wybór poziomu: adres ?obraz=0|1|2, potem localStorage 'bilard-obraz', potem opcja gry „Jakość grafiki” (Wysoka → 2, Oszczędna → 0);
// gdy obraz jest za wolny (średnio ponad 40 ms na klatkę, czyli poniżej 25 klatek na sekundę), poziom sam schodzi o jeden – do końca tej wizyty
const PV = 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const PH = 'precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;\n';
const PZ = 'uniform sampler2D tD; uniform vec2 nf; float lz(vec2 uv){ float d = texture(tD, uv).x; return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }\n';
const PN = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n';
const PF = {
  // pomniejszenie o połowę (jedno pobranie z wygładzaniem)
  kopia: 'uniform sampler2D tC; void main(){ o = vec4(texture(tC, vUv).rgb, 1.); }',
  // cieniowanie szczelin z samej głębi: normalna z sąsiednich punktów, próbki po spirali, promień rośnie z odległością
  ao: PN + `uniform sampler2D tD; uniform mat4 pI; uniform vec2 px, pj;
vec2 sn(vec2 uv){ return (floor(uv / px) + .5) * px; }
vec3 vp(vec2 uv){ uv = sn(uv); float d = texture(tD, uv).x; vec4 c = pI * vec4(uv * 2. - 1., d * 2. - 1., 1.); return c.xyz / c.w; }
void main(){ vec2 c0 = sn(vUv);
  if (texture(tD, c0).x >= .99999) { o = vec4(1.); return; }
  vec3 p = vp(c0), r = vp(c0 + vec2(px.x, 0.)), l = vp(c0 - vec2(px.x, 0.)), u = vp(c0 + vec2(0., px.y)), d = vp(c0 - vec2(0., px.y));
  vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(u.z - p.z) < abs(p.z - d.z) ? u - p : p - d;
  vec3 n = normalize(cross(dx, dy)); float dist = -p.z, R = max(.055, .035 * dist);
  vec2 ruv = pj * R / dist; float cap = min(1., .1 / ruv.y); ruv *= cap; R *= cap;
  float a = ign(gl_FragCoord.xy) * 6.2832, occ = 0.;
  for (int i = 0; i < NS; i++) { float t = (float(i) + .5) / float(NS), an = a + float(i) * 2.39996;
    vec2 uv = c0 + vec2(cos(an), sin(an)) * t * ruv; if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) continue;
    vec3 v = vp(uv) - p; float dd = dot(v, v);
    occ += max(0., dot(n, v) - .0025 * dist - .0008) / sqrt(dd + 1e-6) * max(0., 1. - dd / (R * R)); }
  o = vec4(clamp(1. - occ * (SILA / float(NS)), 0., 1.)); }`,
  // rozmycie cieniowania wzdłuż jednej osi, bez przelewania przez krawędzie (waga wg różnicy głębi)
  rozm: PZ + `uniform sampler2D tA; uniform vec2 dir;
void main(){ float z0 = lz(vUv), s = 0., w = 0.;
  for (int i = -3; i <= 3; i++) { vec2 uv = vUv + dir * float(i); float k = (4. - abs(float(i))) * max(0., 1. - abs(lz(uv) - z0) / (.03 * z0 + .008)); s += texture(tA, uv).r * k; w += k; }
  o = vec4(s / max(w, 1e-4)); }`,
  // poświata: wybór jasnych miejsc, łańcuch pomniejszeń i powiększeń
  prog: `uniform sampler2D tC; uniform vec2 px; uniform vec2 th;
void main(){ vec3 c = (texture(tC, vUv + px * vec2(-1., -1.)).rgb + texture(tC, vUv + px * vec2(1., -1.)).rgb + texture(tC, vUv + px * vec2(-1., 1.)).rgb + texture(tC, vUv + px * vec2(1., 1.)).rgb) * .25;
  float l = max(c.r, max(c.g, c.b)), k = clamp(l - th.x + th.y, 0., 2. * th.y); k = k * k / (4. * th.y + 1e-5);
  o = vec4(min(c * max(k, l - th.x) / max(l, 1e-4), vec3(4.)), 1.); }`,
  mniej: `uniform sampler2D tC; uniform vec2 px;
void main(){ o = vec4((texture(tC, vUv).rgb * 4. + texture(tC, vUv + px * vec2(-1., -1.)).rgb + texture(tC, vUv + px * vec2(1., -1.)).rgb + texture(tC, vUv + px * vec2(-1., 1.)).rgb + texture(tC, vUv + px * vec2(1., 1.)).rgb) * .125, 1.); }`,
  wiecej: `uniform sampler2D tC, tL; uniform vec2 px;
void main(){ vec3 s = texture(tC, vUv).rgb * 4.;
  s += (texture(tC, vUv + px * vec2(1., 0.)).rgb + texture(tC, vUv - px * vec2(1., 0.)).rgb + texture(tC, vUv + px * vec2(0., 1.)).rgb + texture(tC, vUv - px * vec2(0., 1.)).rgb) * 2.;
  s += texture(tC, vUv + px).rgb + texture(tC, vUv - px).rgb + texture(tC, vUv + px * vec2(1., -1.)).rgb + texture(tC, vUv + px * vec2(-1., 1.)).rgb;
  o = vec4(texture(tL, vUv).rgb + s * .0625, 1.); }`,
  // głębia ostrości: rozmycie dalekiego tła krążkiem; ostre punkty z przodu nie rozlewają się na tło
  glebia: PZ + PN + `uniform sampler2D tC; uniform vec4 fo;
float coc(vec2 uv){ return clamp((lz(uv) - fo.x) * fo.y, 0., 1.); }
void main(){ float c0 = coc(vUv); vec3 s = texture(tC, vUv).rgb; if (c0 < .004) { o = vec4(s, 0.); return; }
  float w = 1., a = ign(gl_FragCoord.xy) * 6.2832;
  for (int i = 0; i < 14; i++) { float t = sqrt((float(i) + .5) / 14.), an = a + float(i) * 2.39996; vec2 uv = vUv + vec2(cos(an) * fo.w, sin(an)) * t * c0 * fo.z;
    float k = smoothstep(0., .12, coc(uv)); s += texture(tC, uv).rgb * k; w += k; }
  o = vec4(s / w, c0); }`,
  // złożenie: tło rozmyte głębią, cieniowanie, poświata, odwzorowanie tonów (to samo co w three: ACES), kodowanie sRGB, lekki szum przeciw paskom
  zloz: PZ + PN + `uniform sampler2D tS, tA, tB, tF; uniform vec4 k, fo; uniform float dbg;
vec3 fit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return a / b; }
void main(){ vec3 c = texture(tS, vUv).rgb; float cc = 0.;
  if (k.z > 0.) { cc = clamp((lz(vUv) - fo.x) * fo.y, 0., 1.); if (cc > 0.) c = mix(c, texture(tF, vUv).rgb, smoothstep(0., .5, cc)); }
  float ao = 1.; if (k.x > 0.) { ao = mix(1., texture(tA, vUv).r, k.x); c *= mix(ao, 1., smoothstep(.8, 1.7, max(c.r, max(c.g, c.b)))); }
  vec3 bl = texture(tB, vUv).rgb * k.y; c += bl;
  if (dbg > .5) { o = vec4(dbg < 1.5 ? vec3(ao) : dbg < 2.5 ? sqrt(bl) : vec3(cc), 1.); return; }
  c *= k.w / .6;
  c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = fit(c);
  c = clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(.41666)) - .055, step(.0031308, c));
  o = vec4(c + (ign(gl_FragCoord.xy) - .5) / 255., 1.); }`
};
// ---------- głębia do cieniowania szczelin: osobny przebieg ----------
// Bufor sceny ma wygładzanie krawędzi, a przeniesienie z niego głębi do tekstury jest na komputerach z Windows bardzo drogie
// (ok. 3 ms w Full HD). Dlatego głębię rysujemy drugi raz, bez wygładzania i bez kolorów: każda siatka sceny, która zapisuje głębię,
// ma zastępczą siatkę z tą samą geometrią i tą samą macierzą położenia (wspólny obiekt, więc nic nie trzeba przepisywać).
// Uwaga dla nowych obiektów sceny: siatka z własnym kodem przesuwającym wierzchołki miałaby tu głębię bez tego przesunięcia.
const GLM = {}, GLA = new WeakMap(), GL0 = new T3.MeshBasicMaterial({ visible: false });
function glebiaMat(m, inst) {
  if (m.alphaTest > 0) { let d = GLA.get(m); if (!d) { d = new T3.MeshBasicMaterial({ colorWrite: false }); GLA.set(m, d); }
    if (d.map !== m.map || d.alphaMap !== m.alphaMap || d.alphaTest !== m.alphaTest || d.side !== m.side || d.opacity !== m.opacity) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; d.side = m.side; d.opacity = m.opacity; d.needsUpdate = true; }
    return d; }
  const k = m.side + (inst ? 'i' : ''); return GLM[k] || (GLM[k] = new T3.MeshBasicMaterial({ colorWrite: false, side: m.side }));
}
const glebiaPisze = m => !!m && m.depthWrite && m.depthTest && m.visible && !m.wireframe;
function glebiaRysuj(G, P) {
  const D = P.D, L = D.sc.children, st = ++D.n; L.length = 0;
  G.sc.traverseVisible(o => {
    if (!o.isMesh || o.isSkinnedMesh) return; const m = o.material, inst = !!o.isInstancedMesh; let dm;
    if (Array.isArray(m)) { let jest = false; dm = m.map(x => glebiaPisze(x) ? (jest = true, glebiaMat(x, inst)) : GL0); if (!jest) return; } else { if (!glebiaPisze(m)) return; dm = glebiaMat(m, inst); }
    let e = D.m.get(o.id);
    if (!e || e.o !== o) { const p = inst ? new T3.InstancedMesh(o.geometry, dm, 0) : new T3.Mesh(o.geometry, dm); p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false; D.m.set(o.id, e = { o, p }); }
    const p = e.p; e.n = st; if (p.geometry !== o.geometry) p.geometry = o.geometry; if (Array.isArray(dm) || p.material !== dm) p.material = dm;
    if (p.matrixWorld !== o.matrixWorld) p.matrixWorld = o.matrixWorld; p.frustumCulled = o.frustumCulled; p.layers.mask = o.layers.mask;
    if (inst) { p.instanceMatrix = o.instanceMatrix; p.count = o.count; p.boundingSphere = o.boundingSphere; }
    L.push(p);
  });
  if (!(st % 300)) for (const [id, e] of D.m) if (st - e.n > 300) D.m.delete(id);
  G.gl.setRenderTarget(P.PD); G.gl.render(D.sc, G.cam);
}
const postKl = G => (G.pStare ? 1 : 0) + '|' + (G.pGS || .5) + '|' + (G.pGT === undefined ? (G.pD3D ? 'd' : 'n') : +G.pGT) + '|' + (G.p11 === false ? 0 : 1);
function postMake(G, W, H, q) {
  const P = { W, H, q, sc: new T3.Scene(), cam: new T3.Camera(), rts: [], mats: [] }, V2 = (x, y) => new T3.Vector2(x, y);
  const rt = (w, h, o) => { const r = new T3.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), Object.assign({ type: T3.HalfFloatType, depthBuffer: false, minFilter: T3.LinearFilter, magFilter: T3.LinearFilter }, o)); P.rts.push(r); return r; };
  const mk = (fs, un, def) => { const m = new T3.RawShaderMaterial({ glslVersion: T3.GLSL3, vertexShader: PV, fragmentShader: PH + fs, uniforms: un, defines: def || {}, depthTest: false, depthWrite: false }); P.mats.push(m); return m; };
  const ge = P.ge = new T3.BufferGeometry(); ge.setAttribute('position', new T3.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); P.mesh = new T3.Mesh(ge, null); P.mesh.frustumCulled = false; P.sc.add(P.mesh);
  // głębia jest potrzebna tylko cieniowaniu szczelin (poziom 2): na Windows przy dużym obrazie z osobnego przebiegu, poza tym przenoszona z bufora sceny jak dawniej;
  // na poziomie 1 bufor sceny nie przenosi głębi wcale. Tor dawny w całości: G.pStare (adres ?efekty=stare) – zostawiony do porównań
  P.kl = postKl(G); const stare = !!G.pStare, f11 = P.f11 = !stare && G.p11 !== false && !!G.gl.extensions.get('EXT_color_buffer_float'), osobno = !stare && q >= 2 && (G.pGT === undefined ? !!G.pD3D && W * H >= 1.4e6 : !!G.pGT), gs = G.pGS || .5;
  const fmt = f11 ? { format: 'RGB', internalFormat: 'R11F_G11F_B10F' } : {}; let dt = null;
  if (stare || (q >= 2 && !osobno)) { dt = new T3.DepthTexture(W, H); P.S = rt(W, H, Object.assign({ samples: 4, depthBuffer: true, depthTexture: dt }, fmt)); }
  else { P.S = rt(W, H, Object.assign({ samples: 4, depthBuffer: true }, fmt)); G.gl.properties.get(P.S).__ignoreDepthValues = true;
    if (osobno) { const dw = Math.max(1, Math.round(W * gs)), dh = Math.max(1, Math.round(H * gs)); dt = new T3.DepthTexture(dw, dh); P.PD = rt(dw, dh, { type: T3.UnsignedByteType, depthBuffer: true, depthTexture: dt }); P.D = { sc: new T3.Scene(), m: new Map(), n: 0 }; P.D.sc.matrixWorldAutoUpdate = false; } }
  if (dt) { dt.type = T3.UnsignedIntType; dt.minFilter = dt.magFilter = T3.NearestFilter; } P.dt = dt;
  const w2 = W / 2, h2 = H / 2, nf = { value: V2(.03, 60) }, tD = { value: dt }, fo = { value: new T3.Vector4(4, .14, .005, 1) };
  P.H1 = rt(w2, h2); P.mK = mk(PF.kopia, { tC: { value: P.S.texture } });
  if (q >= 2) {
    P.A1 = rt(w2, h2, { type: T3.UnsignedByteType }); P.A2 = rt(w2, h2, { type: T3.UnsignedByteType }); P.F = rt(w2, h2);
    P.mAO = mk(PF.ao, { tD, pI: { value: new T3.Matrix4() }, px: { value: V2(1 / dt.image.width, 1 / dt.image.height) }, pj: { value: V2(1, 1) } }, { NS: 11, SILA: '3.8' });
    P.mR = mk(PF.rozm, { tD, nf, tA: { value: null }, dir: { value: V2(0, 0) } });
    P.mG = mk(PF.glebia, { tD, nf, tC: { value: P.H1.texture }, fo });
  }
  P.B = []; P.U = []; let w = w2 / 2, h = h2 / 2; for (let i = 0; i < 5 && Math.min(w, h) >= 4; i++, w /= 2, h /= 2) { P.B.push(rt(w, h)); if (i) P.U.push(rt(w * 2, h * 2)); }
  P.mP = mk(PF.prog, { tC: { value: P.H1.texture }, px: { value: V2(.5 / w2, .5 / h2) }, th: { value: V2(.82, .4) } });
  P.mM = mk(PF.mniej, { tC: { value: null }, px: { value: V2(0, 0) } }); P.mW = mk(PF.wiecej, { tC: { value: null }, tL: { value: null }, px: { value: V2(0, 0) } });
  P.mZ = mk(PF.zloz, { tD, nf, fo, tS: { value: P.S.texture }, tA: { value: q >= 2 ? P.A1.texture : null }, tB: { value: null }, tF: { value: q >= 2 ? P.F.texture : null }, k: { value: new T3.Vector4(0, 0, 0, 1) }, dbg: { value: 0 } });
  return P;
}
function postKill(P) { for (const r of P.rts) r.dispose(); for (const m of P.mats) m.dispose(); P.ge.dispose(); if (P.dt) P.dt.dispose(); }
function postLevel(G) {
  if (G.pQ === undefined) { const qs = root.location ? root.location.search : '', m = /[?&]obraz=(\d)/.exec(qs), d = /[?&]obrazdbg=(\d)/.exec(qs); G.pQ = m ? +m[1] : null; G.pDbg = d ? +d[1] : 0; G.pAuto = !m && !/[?&]test/.test(qs); G.pMax = 2; G.pN = 0; G.pDof = /[?&]glebia=1/.test(qs); G.pStare = /[?&]efekty=stare/.test(qs); G.p11 = /[?&]hdr=11/.test(qs) ? undefined : false; { const mp = /[?&]przebieg=([01])/.exec(qs); G.pGT = mp ? mp[1] === '1' : undefined; }
    { const g = G.gl.getContext(); let r = ''; try { r = String(g.getParameter(g.RENDERER)); if (!/Direct3D/i.test(r)) { const x = g.getExtension('WEBGL_debug_renderer_info'); if (x) r += ' ' + g.getParameter(x.UNMASKED_RENDERER_WEBGL); } } catch (e) {} G.pD3D = /Direct3D/i.test(r); }
    const x = G.gl.extensions; G.pOk = !!G.gl.capabilities.isWebGL2 && !!(x.get('EXT_color_buffer_float') || x.get('EXT_color_buffer_half_float')) && !/[?&]lite/.test(qs); }
  if (!G.pOk || G.pErr) return 0; if (G.pQ !== null) return Math.min(2, G.pQ);
  if (!(G.pN++ % 90)) { G.pS = 2; try { const s = localStorage.getItem('bilard-obraz'); if (s !== null && s !== '') G.pS = +s || 0; else { const o = JSON.parse(localStorage.getItem('bilard-gra-v1') || 'null'); if (o && o.q === 1) G.pS = 0; } } catch (e) {} }
  return Math.max(0, Math.min(G.pS, G.pMax));
}
function renderPost(G, q) {
  const gl = G.gl, sz = gl.getDrawingBufferSize(G.pV || (G.pV = new T3.Vector2())), W = sz.x, H = sz.y, cam = G.cam;
  let P = G.post; if (!P || P.W !== W || P.H !== H || P.q !== q || P.kl !== postKl(G)) { if (P) postKill(P); P = G.post = postMake(G, W, H, q); }
  const pass = (m, t) => { P.mesh.material = m; gl.setRenderTarget(t); gl.render(P.sc, P.cam); }, full = q >= 2, dof = full && !!G.pDof, Z = P.mZ.uniforms;
  // oszczędny format HDR jest sprawdzany raz: gdyby karta go nie przyjęła (bufor niekompletny albo błąd rysowania), następna klatka wraca do zwykłego
  const spr = P.f11 && G.p11 === undefined, g = spr ? gl.getContext() : null; if (spr) while (g.getError()) { /* stare błędy nas nie dotyczą */ }
  gl.setRenderTarget(P.S); const kompl = !spr || g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE; gl.render(G.sc, cam);
  Z.nf.value.set(cam.near, cam.far); pass(P.mK, P.H1);
  if (spr) G.p11 = kompl && g.getError() === g.NO_ERROR;
  if (full) {
    if (P.D) glebiaRysuj(G, P);
    const u = P.mAO.uniforms, e = cam.projectionMatrix.elements; u.pI.value.copy(cam.projectionMatrixInverse); u.pj.value.set(e[0] * .5, e[5] * .5); pass(P.mAO, P.A1);
    const r = P.mR.uniforms; r.tA.value = P.A1.texture; r.dir.value.set(1 / P.A1.width, 0); pass(P.mR, P.A2); r.tA.value = P.A2.texture; r.dir.value.set(0, 1 / P.A1.height); pass(P.mR, P.A1);
    // ostrość ustawiona na miejsce, w które patrzy kamera; rozmycie zaczyna się dopiero daleko za stołem
    if (dof) { const d = cam.getWorldDirection(G.v), t = d.z < -.02 ? Math.min(9, Math.max(.6, cam.position.z / -d.z)) : 9, z0 = Math.max(t + 2, 3.4); G.pF = G.pF === undefined ? z0 : G.pF + (z0 - G.pF) * .08;
      Z.fo.value.set(G.pF, 1 / 7, .0045, H / W); pass(P.mG, P.F); }
  }
  const B = P.B, U = P.U, n = B.length; pass(P.mP, B[0]);
  for (let i = 1; i < n; i++) { const m = P.mM.uniforms; m.tC.value = B[i - 1].texture; m.px.value.set(1 / B[i - 1].width, 1 / B[i - 1].height); pass(P.mM, B[i]); }
  let top = B[n - 1]; for (let i = n - 2; i >= 0; i--) { const m = P.mW.uniforms; m.tC.value = top.texture; m.tL.value = B[i].texture; m.px.value.set(1 / top.width, 1 / top.height); pass(P.mW, U[i]); top = U[i]; }
  Z.tB.value = top.texture; Z.k.value.set(full ? 1 : 0, .34 / n, dof ? 1 : 0, gl.toneMappingExposure); Z.dbg.value = G.pDbg || 0;
  pass(P.mZ, null);
}
// sala doczytuje się w tle: gdy jej zawartość się zmieni (pole wersja), odbicia na stole i bilach liczone są od nowa
// ---------- oszczędne rysowanie ----------
// Stan wszystkiego, co widać na obrazie: kamera, bile, kij, obiekty sceny i wersje danych. Zwraca 0, gdy nic się nie zmieniło,
// bit 1 – zmienił się obraz, bit 2 – ruszyło się coś, co rzuca cień (bile, kij, stół).
const ST = { a: new Float64Array(1024), s: '' }, ZAWSZE = /[?&]rysuj=zawsze/.test(root.location ? root.location.search : '');
function stanZm(G, q) {
  const a = ST.a, cam = G.cam, pe = cam.projectionMatrix.elements, cp = cam.position, cq = cam.quaternion, kids = G.sc.children, cv = G.gl.domElement, h = G.hall, c = G.cue; let i = 0, zm = 0;
  const p = v => { if (a[i] !== v) { a[i] = v; zm |= 1; } i++; }, pc = v => { if (a[i] !== v) { a[i] = v; zm |= 3; } i++; };
  pc(G.tg ? G.tg.id : 0); pc(G.bg ? G.bg.id : 0); pc(G.bm.length);
  for (const m of G.bm) { const t = m.position, r = m.quaternion; pc(m.visible ? 1 : 0); pc(t.x); pc(t.y); pc(t.z); p(r.x); p(r.y); p(r.z); p(r.w); }
  if (c) { const t = c.position, r = c.quaternion; pc(c.visible ? 1 : 0); pc(t.x); pc(t.y); pc(t.z); pc(r.x); pc(r.y); pc(r.z); pc(r.w); }
  p(cp.x); p(cp.y); p(cp.z); p(cq.x); p(cq.y); p(cq.z); p(cq.w); for (let k = 0; k < 16; k++) p(pe[k]);
  p(kids.length); for (const o of kids) { p(o.id); p(o.visible ? 1 : 0); }
  p(q); p(cv.width); p(cv.height); p(SKAN.v); p(h ? (h.wersja === undefined ? -1 : h.wersja) : -2); p(h && h.info && h.info.gotowa ? 1 : 0); p(G.env ? G.env.id : 0); p(G.envB ? G.envB.id : 0); p(G.gl.toneMappingExposure); p(G.pDbg || 0);
  const s = (G.cloth || '') + '|' + (G.style || '') + '|' + (G.kind || ''); if (s !== ST.s) { ST.s = s; zm |= 1; }
  return i < a.length ? zm : 3;
}
// programy cieniujące wbudowanych materiałów zostają w pamięci, gdy ich materiały są zwalniane (nowy stół, nowa partia, linie celowania):
// następny materiał o tych samych ustawieniach dostaje gotowy program zamiast budować go od nowa.
// Uwaga: program jest rozpoznawany po ustawieniach materiału i po tekście funkcji onBeforeCompile, więc taka funkcja
// nie może wklejać do kodu cieniowania wartości, które się zmieniają – zmienne wartości mają iść przez uniformy.
function trzymajProgramy(G) { const ps = G.gl.info.programs; if (!ps) return; for (let i = 0; i < ps.length; i++) { const p = ps[i]; if (!p.trzym) { p.trzym = true; if (/^(Mesh|Points|Line|Sprite)/.test(p.type || '')) p.usedTimes++; } } }
// wymus = true: narysuj klatkę bez względu na to, czy coś się zmieniło (pomiary, zrzuty)
function render(G, wymus) {
  if (!SKAN.czeka && G.skV !== SKAN.v) { G.skV = SKAN.v; skanOdswiez(G); }
  const h = G.hall; if (h && h.wersja !== undefined && h.wersja !== G.hallW) { G.hallW = h.wersja; G.hcFor = null; G.envH = undefined; G.envBc = null; } envSync(G); if (h && h.update) h.update(G.cam);
  const q = postLevel(G); if (G.cstrip) G.cstrip.material.opacity = q >= 2 ? .45 : 1;
  // nic się nie zmieniło → klatka zostaje na ekranie; na wszelki wypadek odświeżenie co 1/4 s (na arenie co 1/10 s, bo migoczą tam światełka widowni)
  const zm = stanZm(G, q), tt = performance.now();
  if (!zm && !wymus && !ZAWSZE && !(G.rysN > 0) && tt - (G.rT || 0) < (h && h.wersja === undefined ? 100 : 250)) { G.pT = 0; return false; }
  if (zm) G.rysN = 2; else if (G.rysN > 0) G.rysN--; G.rT = tt;
  if (zm & 2 || G.cienN > 0 || ZAWSZE) { G.gl.shadowMap.needsUpdate = true; if (G.cienN > 0) G.cienN--; }
  if (q > 0) { try { renderPost(G, q); } catch (e) { console.error('obróbka obrazu:', e); G.pErr = true; G.gl.setRenderTarget(null); G.gl.render(G.sc, G.cam); } }
  else { if (G.post) { postKill(G.post); G.post = null; } G.gl.render(G.sc, G.cam); }
  trzymajProgramy(G);
  // za wolno → poziom niżej (tylko gdy poziom nie jest wymuszony w adresie)
  const now = performance.now(), dt = now - (G.pT || now); G.pT = now;
  if (q > 0 && G.pAuto && dt > 0 && dt < 250) { G.pA = G.pA === undefined ? dt : G.pA * .98 + dt * .02; G.pK = (G.pK || 0) + 1; if (G.pK > 240 && G.pA > 40) { G.pMax = q - 1; G.pK = 0; G.pA = undefined; } }
  return true;
}

root.Scena = { init, resize, table, clothColor, balls, sync, cue, aim, zone, render, col, CLOTHS, SN, PL, STYLES, skany: SKAN };
})(this);
