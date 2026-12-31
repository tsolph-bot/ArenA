// Silnik fizyki bilarda. Jednostki SI, oś z w górę, środek stołu w (0,0), sukno na z=0.
// Ruch: poślizg -> toczenie -> stop, osobny zanik rotacji bocznej, lot (skoki), łuzy z krawędzią.
// Zderzenia: bila-bila z tarciem zależnym od prędkości (rzut), banda metodą impulsową wg Mathavana (2010).
(function (root) {
'use strict';
const g = 9.81, H = 0.0005;

const SPECS = {
  pool: { name: 'Bilard 9 ft', L: 2.54, W: 1.27, R: 0.028575, m: 0.170, nose: 1.27, muS: 0.20, muR: 0.0080, spin: 11,
    eB: 0.95, eC: 0.85, muC: 0.17, vmax: 8.5, soft: 0.057, muB: 1, eT: 0.75, muT: 0.65, tipR: 0.0095, cueM: 0.54, sink: 0.0025, cw: 0.048, eF: 0.93, muF: 0.12, corner: { c: 0.0815, ang: 38, r: 0.070, shelf: 0.044, lr: 0.057 }, side: { c: 0.0645, ang: 76, r: 0.076, shelf: 0.005, lr: 0.057 } },
  snooker: { name: 'Snooker 12 ft', L: 3.569, W: 1.778, R: 0.02625, m: 0.142, nose: 1.4, muS: 0.21, muR: 0.0080, spin: 10,
    eB: 0.95, eC: 0.87, muC: 0.14, vmax: 7, soft: 0.015, muB: 1, eT: 0.75, muT: 0.65, tipR: 0.006, cueM: 0.5, sink: 0.0025, eF: 0.87, muF: 0.14, corner: { c: 0.0896, rj: 0.07, r: 0.0889, shelf: 0.0434, lr: 0.052 }, side: { c: 0.105, rj: 0.065, r: 0.0535, shelf: 0.002, lr: 0.050 } }
};

function makeTable(kind) {
  const s = SPECS[kind], D = s.cw || 0.045, segs = [], circs = [], outlines = [], pockets = [], tips = [];
  const X = s.L / 2, Y = s.W / 2;
  // Łuza: (ax, ay) = środek wlotu, czyli linii łączącej końce nosa obu band; (ox, oy) = oś łuzy na zewnątrz stołu.
  // Otwór w płycie ma promień r, a jego krawędź leży o „shelf” (półkę) za linią wlotu, więc środek otworu jest shelf + r za nią.
  const pk = (type, cx, cy, ox, oy, c) => { const m = type === 'corner' ? c.c * Math.SQRT1_2 : 0, ax = cx - ox * m, ay = cy - oy * m, u = c.shelf + c.r;
    pockets.push({ x: ax + ox * u, y: ay + oy * u, r: c.r, ox, oy, type, ax, ay, shelf: c.shelf, mouth: type === 'corner' ? c.c * Math.SQRT2 : 2 * c.c }); };
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) pk('corner', sx * X, sy * Y, sx * Math.SQRT1_2, sy * Math.SQRT1_2, s.corner);
  for (const sy of [-1, 1]) pk('side', 0, sy * Y, 0, sy, s.side);
  // banda: O = początek, t = wzdłuż, n = do środka stołu
  function rail(ox, oy, tx, ty, nx, ny, len, p0, p1) {
    const P = (a, d) => [ox + tx * a - nx * d, oy + ty * a - ny * d];
    const seg = (a, b, mx, my) => segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], nx: mx, ny: my, len: Math.hypot(b[0] - a[0], b[1] - a[1]) });
    const pts = [];
    const end = (p, a, dir) => { // dir = -1 przy początku, +1 przy końcu
      const out = [];
      if (p.rj) {
        const c = P(a, p.rj); circs.push({ x: c[0], y: c[1], r: p.rj });
        for (let i = 0; i <= 10; i++) { const q = Math.min(1.45, Math.acos(Math.max(-1, 1 - D / p.rj))) * i / 10; out.push(P(a + dir * p.rj * Math.sin(q), p.rj * (1 - Math.cos(q)))); }
      } else {
        const q = p.ang * Math.PI / 180, l = D / Math.sin(q), A = P(a, 0), B = P(a + dir * Math.cos(q) * l, D);
        const mx = dir * Math.sin(q) * tx + Math.cos(q) * nx, my = dir * Math.sin(q) * ty + Math.cos(q) * ny;
        seg(A, B, mx, my); out.push(A, B);
      }
      tips.push(out[out.length - 1]);
      return out;
    };
    const a0 = p0.c, a1 = len - p1.c;
    seg(P(a0, 0), P(a1, 0), nx, ny);
    pts.push(...end(p0, a0, -1).reverse(), ...end(p1, a1, 1));
    outlines.push({ pts, nx, ny, base: P(0, D) });
  }
  const c = s.corner, m = s.side;
  rail(-X, -Y, 1, 0, 0, 1, X, c, m); rail(0, -Y, 1, 0, 0, 1, X, m, c);
  rail(-X, Y, 1, 0, 0, -1, X, c, m); rail(0, Y, 1, 0, 0, -1, X, m, c);
  rail(-X, -Y, 0, 1, 1, 0, 2 * Y, c, c); rail(X, -Y, 0, 1, -1, 0, 2 * Y, c, c);
  // Wykładzina łuzy (tylna ścianka): okrąg o promieniu lr przechodzący przez końce ścianek wlotu obu band, otwarty od strony stołu.
  for (const p of pockets) { const e = tips.map(t => [Math.hypot(t[0] - p.ax, t[1] - p.ay), t]).sort((a, b) => a[0] - b[0]), t0 = e[0][1], t1 = e[1][1];
    const ht = Math.hypot(t0[0] - t1[0], t0[1] - t1[1]) / 2, ut = ((t0[0] + t1[0]) / 2 - p.ax) * p.ox + ((t0[1] + t1[1]) / 2 - p.ay) * p.oy;
    const lr = Math.max(s[p.type].lr || 0, ht * 1.002), ul = ut + Math.sqrt(lr * lr - ht * ht);
    p.lr = lr; p.lx = p.ax + p.ox * ul; p.ly = p.ay + p.oy * ul; p.lcos = (ut - ul) / lr; p.throat = 2 * ht; p.tips = [t0, t1];
    // obrys wycięcia w płycie do rysowania: okrąg otworu, a pod listwą (za wykładziną) trochę szerzej niż wykładzina, żeby za nią nie było widać sukna
    const rr = lr + 0.012, ex = p.lx - p.x, ey = p.ly - p.y; p.cut = [];
    for (let i = 0; i < 180; i++) { const a = 2 * Math.PI * i / 180, cx = Math.cos(a), cy = Math.sin(a), b = cx * ex + cy * ey, q = b * b - (ex * ex + ey * ey - rr * rr); let r = p.r;
      if (q > 0) { const r2 = b + Math.sqrt(q); if (r2 > r && ((cx * r2 - ex) * p.ox + (cy * r2 - ey) * p.oy) / rr > p.lcos + 0.05) r = r2; }
      p.cut.push([p.x + r * cx, p.y + r * cy]); } }
  return { kind, spec: s, segs, circs, pockets, outlines, D, h: s.nose * s.R };
}

function ball(id, x, y, R) {
  return { id, x, y, z: R, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, q: [0, 0, 0, 1], on: true, mov: false, pk: null, pot: -1, off: false };
}
function makeWorld(kind, opt) {
  const T = makeTable(kind);
  return { T, balls: [], t: 0, events: [] };
}
function clone(w) {
  return { T: w.T, t: 0, events: [], balls: w.balls.map(b => Object.assign({}, b, { q: b.q.slice() })) };
}

const under = (T, b) => { for (const p of T.pockets) { const dx = b.x - p.x, dy = b.y - p.y; if (dx * dx + dy * dy < p.r * p.r) return p; } return null; };

// uderzenie kijem: phi kierunek, V prędkość kija, a = bok (+prawo), b = góra(+)/dół(-), elev = uniesienie kija
function strike(w, cb, phi, V, a, b, elev) {
  const { R, m, cueM: M, eT } = w.T.spec, I = 0.4 * m * R * R, mEnd = m / (w.T.spec.endR || 30);   // endR: stosunek masy bili do masy końca kija (kije o małym zbaczaniu mają większy)
  // a, b to miejsce, w które celuje oś kija (ułamek promienia bili). Końcówka jest zaokrąglona, więc dotyka bili bliżej środka: R/(R+tipR)
  const kt = R / (R + (w.T.spec.tipR || 0)); a *= kt; b *= kt;
  const c = Math.sqrt(Math.max(0, 1 - a * a - b * b));
  const squirt = Math.atan(2.5 * a * c / (1 + m / mEnd + 2.5 * (1 - a * a)));
  const vec = (ph) => { const f = [Math.cos(ph), Math.sin(ph)], ce = Math.cos(elev), se = Math.sin(elev); return { f, d: [f[0] * ce, f[1] * ce, -se], u: [f[0] * se, f[1] * se, ce], r: [f[1], -f[0], 0] }; };
  const k = vec(phi), p = [0, 1, 2].map(i => R * (a * k.r[i] + b * k.u[i] - c * k.d[i]));
  const L = cross(p, k.d), J = (1 + eT) * V / (1 / M + 1 / m + (L[0] ** 2 + L[1] ** 2 + L[2] ** 2) / I);
  // kiks: punkt uderzenia poza granicą przyczepności kredy (tg kąta > muT), końcówka ślizga się po bili
  const mu = w.T.spec.muT == null ? 0.65 : w.T.spec.muT, s2 = Math.sqrt(a * a + b * b);
  if (s2 > mu / Math.sqrt(1 + mu * mu) + 1e-9) {
    const n = p.map(v => -v / R), t = [0, 1, 2].map(i => (k.d[i] - c * n[i]) / s2), F = [0, 1, 2].map(i => J * c * (n[i] + mu * t[i])), Lm = cross(p, F), cs = Math.cos(squirt), sn = Math.sin(squirt);
    cb.vx = (F[0] * cs - F[1] * sn) / m; cb.vy = (F[0] * sn + F[1] * cs) / m; cb.vz = F[2] / m; cb.wx = Lm[0] / I; cb.wy = Lm[1] / I; cb.wz = Lm[2] / I; cb.mov = true;
    w.events.push({ t: w.t, type: 'cue', a: cb.id, v: V, miscue: true }); return;
  }
  const d = vec(phi + squirt).d;
  cb.vx = J * d[0] / m; cb.vy = J * d[1] / m; cb.vz = J * d[2] / m; if (Math.abs(cb.vz) < 1e-9) cb.vz = 0;
  cb.wx = J * L[0] / I; cb.wy = J * L[1] / I; cb.wz = J * L[2] / I; cb.mov = true;
  w.events.push({ t: w.t, type: 'cue', a: cb.id, v: V });
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function forces(w, b, h) {
  const s = w.T.spec, R = s.R, p = b.pk || under(w.T, b);
  if (b.z <= R + 1e-7 && b.vz === 0 && !p) {
    const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.hypot(ux, uy);
    if (u > 3.5 * s.muS * g * h) { // poślizg
      b.sl = 1;
      const k = s.muS * g * h / u, ax = -k * ux, ay = -k * uy;
      b.vx += ax; b.vy += ay; b.wx += 2.5 / R * ay; b.wy -= 2.5 / R * ax;
    } else {
      if (u > 0) { b.vx -= 2 / 7 * ux; b.vy -= 2 / 7 * uy; }
      const v = Math.hypot(b.vx, b.vy), dv = s.muR * g * h;
      if (v <= dv) { b.vx = b.vy = 0; } else { b.vx -= dv * b.vx / v; b.vy -= dv * b.vy / v; }
      if (b.sl) { b.sl = 0; w.events.push({ t: w.t, type: 'roll', a: b.id, v: Math.hypot(b.vx, b.vy), vx: b.vx, vy: b.vy }); }
      b.wx = -b.vy / R; b.wy = b.vx / R;
    }
    const dz = s.spin * h; b.wz = Math.abs(b.wz) <= dz ? 0 : b.wz - Math.sign(b.wz) * dz;
    if (!b.vx && !b.vy && !b.wz) b.mov = false;
  } else b.vz -= g * h;
}

function rotate(b, h) {
  const wx = b.wx * h / 2, wy = b.wy * h / 2, wz = b.wz * h / 2, q = b.q, [x, y, z, w] = q;
  q[0] = x + wx * w + wy * z - wz * y; q[1] = y + wy * w + wz * x - wx * z; q[2] = z + wz * w + wx * y - wy * x; q[3] = w - wx * x - wy * y - wz * z;
  const n = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= n; q[1] *= n; q[2] *= n; q[3] *= n;
}

// kontakt ze stołem po locie (też wciśnięcie bili w stół przy uniesionym kiju)
function bed(w, b) {
  const s = w.T.spec, R = s.R; if (b.z > R || b.pk) return;
  if (under(w.T, b)) return;
  b.z = R; if (b.vz >= 0) return;
  const vn = -b.vz, e = vn > 0.15 ? 0.5 : 0, ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.hypot(ux, uy);
  if (u > 1e-9) { const k = Math.min(s.muS * (1 + e) * vn, 2 / 7 * u) / u, ax = -k * ux, ay = -k * uy; b.vx += ax; b.vy += ay; b.wx += 2.5 / R * ay; b.wy -= 2.5 / R * ax; }
  b.vz = e * vn < 0.05 ? 0 : e * vn;
  if (vn > 0.3) w.events.push({ t: w.t, type: 'bed', a: b.id, v: vn });
}

function pocket(w, b) {
  const R = w.T.spec.R, p = b.pk || under(w.T, b); if (!p) return;
  let dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1e-9; dx /= d; dy /= d;
  if (b.z < R - 1e-4) b.pk = p;
  if (b.pk && b.z < R - (w.T.spec.sink || 0.0025)) b.sunk = true; // opadła głębiej niż „sink”: już nie wyjdzie
  if (b.pk && !b.sunk && b.z >= R && d > p.r) { b.pk = null; return; }
  // tylna ścianka łuzy: wykładzina, czyli łuk o promieniu lr wokół (lx, ly); bila nie wchodzi w nią głębiej niż na swój promień
  let ex = b.x - p.lx, ey = b.y - p.ly; const e = Math.hypot(ex, ey) || 1e-9; ex /= e; ey /= e;
  const lim = p.lr - R, vl = b.vx * ex + b.vy * ey, vr = b.vx * dx + b.vy * dy;
  if (ex * p.ox + ey * p.oy > p.lcos && e > lim && b.z < 3 * R) {
    if (vl > 0) { const tx = b.vx - vl * ex, ty = b.vy - vl * ey; b.vx = 0.5 * tx - 0.08 * vl * ex; b.vy = 0.5 * ty - 0.08 * vl * ey; b.wx *= 0.5; b.wy *= 0.5; b.wz *= 0.5; // wykładzina łuzy gasi bilę, która potem spada
      w.events.push({ t: w.t, type: 'pocketwall', a: b.id, v: vl }); }
    b.pk = p; b.sunk = true; const push = Math.min(e - lim, 0.002); b.x -= ex * push; b.y -= ey * push;
  }
  // bila, która już wpadła, nie wytacza się z powrotem przez krawędź
  if (b.sunk) { const out = d - (p.r - 0.25 * R); if (out > 0) { const v2 = b.vx * dx + b.vy * dy; if (v2 > 0) { b.vx -= v2 * dx; b.vy -= v2 * dy; } const push = Math.min(out, 0.0006); b.x -= dx * push; b.y -= dy * push; } if (b.vz > 0) b.vz = 0; }
  // krawędź blatu
  else if (b.z < R) {
    const z = Math.max(0, b.z), need = Math.sqrt(R * R - z * z), gap = p.r - d;
    if (gap < need) {
      const l = Math.hypot(need, z) || 1, nx = -dx * need / l, ny = -dy * need / l, nz = z / l, vn = b.vx * nx + b.vy * ny + b.vz * nz;
      if (vn < 0) { b.vx -= vn * nx; b.vy -= vn * ny; b.vz -= vn * nz; }
      const push = Math.min(need - gap, 0.0004); b.x -= dx * push; b.y -= dy * push;
    }
  }
  if (b.z < -1.5 * R) { b.on = false; b.mov = false; b.pot = w.T.pockets.indexOf(p); b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; w.events.push({ t: w.t, type: 'pot', a: b.id, p: b.pot, v: 1 }); }
}

function hitBalls(w, a, b) {
  const s = w.T.spec, R = s.R, m = s.m;
  let nx = b.x - a.x, ny = b.y - a.y, nz = b.z - a.z; const d = Math.hypot(nx, ny, nz); nx /= d; ny /= d; nz /= d;
  const rx = a.vx - b.vx, ry = a.vy - b.vy, rz = a.vz - b.vz, vn = rx * nx + ry * ny + rz * nz; if (vn <= 0) return;
  const pa = [a.vx, a.vy], pb = [b.vx, b.vy], Jn = (1 + s.eB) / 2 * m * vn, W = cross([a.wx + b.wx, a.wy + b.wy, a.wz + b.wz], [nx, ny, nz]);
  let tx = rx - vn * nx + R * W[0], ty = ry - vn * ny + R * W[1], tz = rz - vn * nz + R * W[2]; const vt = Math.hypot(tx, ty, tz);
  let Jt = 0;
  if (vt > 1e-9) { tx /= vt; ty /= vt; tz /= vt; const mu = s.muB * (0.00995 + 0.108 * Math.exp(-1.088 * vt)); Jt = Math.min(mu * Jn, m * vt / 7); }
  const jx = (Jn * nx + Jt * tx) / m, jy = (Jn * ny + Jt * ty) / m, jz = (Jn * nz + Jt * tz) / m;
  a.vx -= jx; a.vy -= jy; a.vz -= jz; b.vx += jx; b.vy += jy; b.vz += jz;
  const k = -Jt / (0.4 * m * R), c = cross([nx, ny, nz], [tx, ty, tz]);
  a.wx += k * c[0]; a.wy += k * c[1]; a.wz += k * c[2]; b.wx += k * c[0]; b.wy += k * c[1]; b.wz += k * c[2];
  for (const q of [a, b]) if (Math.abs(q.vz) < 1e-6) q.vz = 0;
  a.mov = b.mov = true; w.events.push({ t: w.t, type: 'ball', a: a.id, b: b.id, v: vn, nx, ny, pa, pb, va: [a.vx, a.vy], vb: [b.vx, b.vy], wa: a.wz, wb: b.wz, x: a.x + nx * R, y: a.y + ny * R });
}

// Kilka stykających się bil naraz (rozbicie, bile sklejone): krótka symulacja sprężystego styku Hertza.
// Zderzenia liczone parami po kolei dają w ciasnym trójkącie efekt kołyski Newtona; tu siły działają jednocześnie.
const KB = 4.9e8; // N/m^1.5, żywica fenolowa (E ok. 5,4 GPa), czas styku 0,2-0,4 ms
function cluster(w, a, b) {
  const s = w.T.spec, R = s.R, m = s.m, S2 = 2 * R, ms = m / 2, ok = q => q.on && !q.pk, D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  if (!ok(a) || !ok(b)) return -1;
  const d0 = D(a, b), n0 = [(b.x - a.x) / d0, (b.y - a.y) / d0, (b.z - a.z) / d0], vn = (a.vx - b.vx) * n0[0] + (a.vy - b.vy) * n0[1] + (a.vz - b.vz) * n0[2]; if (vn < 0.02) return -1;
  const tol = Math.pow(5 * ms * vn * vn / (4 * KB), 0.4) + 2e-5, B = w.balls.filter(ok);
  if (!B.some(q => q !== a && q !== b && (D(q, a) < S2 + tol || D(q, b) < S2 + tol))) return -1;
  let pairs; const near = () => { pairs = []; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (D(B[i], B[j]) < S2 + 0.03) pairs.push([B[i], B[j]]); }; near();
  const tau = 2.94 * Math.pow(ms * ms / (KB * KB * vn), 0.2), dt = Math.max(5e-7, Math.min(4e-6, tau / 120)), TM = 0.012, tmin = 1.5 * tau;
  const le = Math.log(s.eB), cd = 2 * Math.sqrt(5 / 6) * (-le / Math.sqrt(le * le + Math.PI * Math.PI)) * Math.sqrt(1.5 * KB * ms);
  const pa = [a.vx, a.vy], pb = [b.vx, b.vy], hit = new Set();
  const X = s.L / 2 - R, Y = s.W / 2 - R, wall = B.map(q => Math.abs(q.x) <= X && Math.abs(q.y) <= Y), st = B.map(() => [0, 0, 0, 0]);
  let t = 0, it = 0;
  while (t < TM) {
    let act = false; if (++it % 150 === 0) near();
    for (const p of pairs) {
      const A = p[0], C = p[1]; let nx = C.x - A.x, ny = C.y - A.y, nz = C.z - A.z; const d2 = nx * nx + ny * ny + nz * nz; if (d2 >= S2 * S2) continue;
      const d = Math.sqrt(d2), del = S2 - d, sq = Math.sqrt(del); nx /= d; ny /= d; nz /= d;
      const rx = A.vx - C.vx, ry = A.vy - C.vy, rz = A.vz - C.vz, vr = rx * nx + ry * ny + rz * nz, F = KB * del * sq + cd * Math.sqrt(sq) * vr; if (F <= 0) continue;
      act = true; hit.add(A); hit.add(C);
      const wx = A.wx + C.wx, wy = A.wy + C.wy, wz = A.wz + C.wz;
      let tx = rx - vr * nx + R * (wy * nz - wz * ny), ty = ry - vr * ny + R * (wz * nx - wx * nz), tz = rz - vr * nz + R * (wx * ny - wy * nx), Ft = 0; const vt = Math.hypot(tx, ty, tz);
      if (vt > 1e-7) { Ft = s.muB * (0.00995 + 0.108 * Math.exp(-1.088 * vt)) * F * Math.min(1, vt / 0.02); tx /= vt; ty /= vt; tz /= vt; }
      const ax = (F * nx + Ft * tx) / m * dt, ay = (F * ny + Ft * ty) / m * dt, az = (F * nz + Ft * tz) / m * dt; A.vx -= ax; A.vy -= ay; A.vz -= az; C.vx += ax; C.vy += ay; C.vz += az;
      const k = -Ft * dt / (0.4 * m * R), c0 = ny * tz - nz * ty, c1 = nz * tx - nx * tz, c2 = nx * ty - ny * tx;
      A.wx += k * c0; A.wy += k * c1; A.wz += k * c2; C.wx += k * c0; C.wy += k * c1; C.wz += k * c2;
    }
    for (let i = 0; i < B.length; i++) { const q = B[i]; if (!q.vx && !q.vy && !q.vz) continue; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.z < R) { q.z = R; if (q.vz < 0 && !st[i][4]) { st[i][4] = 1; st[i][5] = q.vz; q.vz = 0; } else if (q.vz < 0) q.vz = 0; } // sukno: odbicie od stołu policzy zwykły krok
      // bila dochodząca do linii bandy czeka na niej do końca zderzenia; prędkość, z jaką doszła, jest oddawana na końcu, a późniejsze dopchnięcia przejmuje banda
      if (wall[i] && (Math.abs(q.x) > X || Math.abs(q.y) > Y) && !w.T.pockets.some(p => Math.hypot(q.x - p.x, q.y - p.y) < p.r + 0.05)) {
        if (Math.abs(q.x) > X) { const g = Math.sign(q.x); q.x = g * X; if (q.vx * g > 0) { if (!st[i][2]) { st[i][0] = q.vx; st[i][2] = 1; } q.vx = 0; } }
        if (Math.abs(q.y) > Y) { const g = Math.sign(q.y); q.y = g * Y; if (q.vy * g > 0) { if (!st[i][3]) { st[i][1] = q.vy; st[i][3] = 1; } q.vy = 0; } }
      } }
    t += dt; if (!act && t > tmin) break; // nikt się już nie styka: resztę policzy zwykły krok
  }
  B.forEach((q, i) => { q.vx += st[i][0]; q.vy += st[i][1]; if (st[i][4]) q.vz += st[i][5]; if (Math.abs(q.vz) < 1e-6) q.vz = 0; if (q.vx || q.vy || q.vz) q.mov = true; });
  w.events.push({ t: w.t, type: 'ball', a: a.id, b: b.id, v: vn, nx: n0[0], ny: n0[1], pa, pb, va: [a.vx, a.vy], vb: [b.vx, b.vy], wa: a.wz, wb: b.wz, x: a.x + n0[0] * R, y: a.y + n0[1] * R, multi: hit.size });
  return t;
}

// Banda: całkowanie impulsu w punkcie styku z gumą i jednocześnie z suknem
function hitCushion(w, b, hx, hy) {
  const s = w.T.spec, R = s.R, m = s.m, I = 0.4 * m * R * R, dz = Math.max(-R, Math.min(R, b.z - w.T.h)), rho = Math.sqrt(R * R - dz * dz);
  const n = [hx * rho / R, hy * rho / R, dz / R], rI = [-R * n[0], -R * n[1], -R * n[2]];
  const vn0 = b.vx * n[0] + b.vy * n[1] + b.vz * n[2]; if (vn0 >= 0) return;
  const jaw = s.eF != null && Math.abs(hx) > 0.02 && Math.abs(hy) > 0.02, muC = jaw && s.muF != null ? s.muF : s.muC;   // skośna normalna = ścianka wlotu łuzy albo jej czubek
  const grounded = b.z <= R + 1e-4 && !under(w.T, b), dP = m * -vn0 / 120, e = jaw ? Math.max(0.5, s.eF - 0.012 * -vn0) : Math.max(0.5, s.eC - 0.012 * -vn0 - s.soft * Math.max(0, -vn0 - 2)), pre = [b.vx, b.vy, b.wz];
  let Wc = 0, Wr = 0;
  for (let i = 0; i < 2000; i++) {
    const vn = b.vx * n[0] + b.vy * n[1] + b.vz * n[2];
    if (vn < 0 && !Wr) Wc -= vn * dP; else { Wr += Math.max(vn, 0) * dP; if (Wr >= e * e * Wc) break; }
    const sp = cross([b.wx, b.wy, b.wz], rI); let sx = b.vx + sp[0] - vn * n[0], sy = b.vy + sp[1] - vn * n[1], sz = b.vz + sp[2] - vn * n[2];
    const sl = Math.hypot(sx, sy, sz), f = sl > 1e-9 ? Math.min(muC * dP, m * sl * 2 / 7) / sl : 0;
    const J = [n[0] * dP - f * sx, n[1] * dP - f * sy, n[2] * dP - f * sz], tq = cross(rI, J);
    if (grounded && J[2] < 0) {
      const N = -J[2], ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.hypot(ux, uy), k = u > 1e-9 ? Math.min(s.muS * N, m * u * 2 / 7) / u : 0;
      const cx = -k * ux, cy = -k * uy; J[0] += cx; J[1] += cy; J[2] = 0; tq[0] += R * cy; tq[1] -= R * cx;
    }
    b.vx += J[0] / m; b.vy += J[1] / m; b.vz += J[2] / m; b.wx += tq[0] / I; b.wy += tq[1] / I; b.wz += tq[2] / I;
  }
  if (Math.abs(b.vz) < 0.03 && b.z <= R + 1e-4) b.vz = 0;
  b.mov = true; w.events.push({ t: w.t, type: 'cushion', a: b.id, v: -vn0, x: b.x, y: b.y, nx: hx, ny: hy, vi: pre, vo: [b.vx, b.vy, b.wz] });
}

function cushionTOI(w, b, best) {
  const T = w.T, R = T.spec.R, dz = b.z - T.h; if (Math.abs(dz) >= R) return best;
  const X = T.spec.L / 2 - 0.12, Y = T.spec.W / 2 - 0.12; if (Math.abs(b.x) < X && Math.abs(b.y) < Y) return best;
  const rho = Math.sqrt(R * R - dz * dz), k = rho / R, kz = dz / R;
  const test = (d, nx, ny) => {
    const vh = b.vx * nx + b.vy * ny; if (vh * k + b.vz * kz >= -1e-7) return;
    const t = d <= 0 ? 0 : vh < 0 ? d / -vh : Infinity; if (t < best.t) { best.t = t; best.a = b; best.b = null; best.nx = nx; best.ny = ny; }
  };
  const point = (px, py, r) => { // zderzenie z okręgiem r+rho
    const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy), S = r + rho; if (d > S + 0.02) return;
    if (d <= S) { if (d > 1e-6) test(0, dx / d, dy / d); return; }
    const A = b.vx * b.vx + b.vy * b.vy, B = dx * b.vx + dy * b.vy, q = B * B - A * (d * d - S * S); if (B >= 0 || q < 0) return;
    const t = (-B - Math.sqrt(q)) / A; if (t < best.t) { const nx = (dx + b.vx * t) / S, ny = (dy + b.vy * t) / S; if ((b.vx * nx + b.vy * ny) * k + b.vz * kz < -1e-7) { best.t = t; best.a = b; best.b = null; best.nx = nx; best.ny = ny; } }
  };
  for (const s of T.segs) {
    const dx = b.x - s.ax, dy = b.y - s.ay, d = dx * s.nx + dy * s.ny - rho; if (d > 0.02 || d < -0.9 * rho) continue;
    const u = (dx * (s.bx - s.ax) + dy * (s.by - s.ay)) / s.len;
    if (u >= 0 && u <= s.len) test(d, s.nx, s.ny); else if (u < 0) point(s.ax, s.ay, 0); else point(s.bx, s.by, 0);
  }
  for (const c of T.circs) point(c.x, c.y, c.r);
  return best;
}

function step(w, h) {
  h = h || H; const B = w.balls, R = w.T.spec.R, S = 2 * R; let any = false;
  for (const b of B) if (b.on && b.mov) { forces(w, b, h); any = any || b.mov; }
  if (!any) { w.t += h; return false; }
  let left = h;
  for (let k = 0; k < 400 && left > 0; k++) {
    const best = { t: Infinity };
    for (let i = 0; i < B.length; i++) {
      const a = B[i]; if (!a.on || !a.mov) continue;
      cushionTOI(w, a, best);
      for (let j = 0; j < B.length; j++) {
        const b = B[j]; if (i === j || !b.on || (b.mov && j < i)) continue;
        const dx = b.x - a.x; if (dx > S + 0.02 || dx < -S - 0.02) continue; const dy = b.y - a.y; if (dy > S + 0.02 || dy < -S - 0.02) continue;
        const dz = b.z - a.z, vx = b.vx - a.vx, vy = b.vy - a.vy, vz = b.vz - a.vz, q = dx * vx + dy * vy + dz * vz; if (q >= -1e-9) continue;
        const C = dx * dx + dy * dy + dz * dz - S * S; let t = 0;
        if (C > 0) { const A = vx * vx + vy * vy + vz * vz, D = q * q - A * C; if (D < 0) continue; t = (-q - Math.sqrt(D)) / A; }
        if (t < best.t) { best.t = t; best.a = a; best.b = b; }
      }
    }
    const dt = Math.min(left, best.t);
    if (dt > 0) for (const b of B) if (b.on && b.mov) { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; rotate(b, dt); }
    left -= dt; w.t += dt;
    if (best.t > dt || (best.t === dt && left <= 0)) { if (left <= 0) break; }
    if (best.b) { const tc = cluster(w, best.a, best.b); if (tc < 0) hitBalls(w, best.a, best.b); else { left -= tc; w.t += tc; } } else if (best.a) hitCushion(w, best.a, best.nx, best.ny);
  }
  if (left > 0) w.t += left;
  const sp = w.T.spec;
  for (const b of B) if (b.on && b.mov) {
    pocket(w, b); if (!b.on) continue; bed(w, b);
    if (Math.max(Math.abs(b.x) - sp.L / 2, Math.abs(b.y) - sp.W / 2) > 1.2 * R && !b.pk && !w.T.pockets.some(p => Math.hypot(b.x - p.x, b.y - p.y) < p.r + 0.05)) {
      b.on = b.mov = false; b.off = true; w.events.push({ t: w.t, type: 'off', a: b.id, v: 1 });
    }
  }
  return true;
}
function run(w, tmax) { const T = w.t + (tmax || 60); while (w.t < T && step(w)); return w; }

const energy = w => { const { m, R } = w.T.spec; return w.balls.reduce((E, b) => b.on ? E + m / 2 * (b.vx ** 2 + b.vy ** 2 + b.vz ** 2) + 0.2 * m * R * R * (b.wx ** 2 + b.wy ** 2 + b.wz ** 2) + m * g * (b.z - R) : E, 0); };

// ---------- ustawienia bil ----------
const POOL = { cue: 0 };
const SNK = { y: 2, g: 3, br: 4, bl: 5, p: 6, bk: 7 }; // wartości = id kolorów; czerwone 11..25
function spots(T) {
  const L = T.spec.L; const b = -L / 2 + 0.737;
  return { 2: [b, -0.292], 3: [b, 0.292], 4: [b, 0], 5: [0, 0], 6: [L / 4, 0], 7: [L / 2 - 0.324, 0], baulk: b, D: 0.292 };
}
function rack(w, rnd) {
  rnd = rnd || Math.random; const T = w.T, R = T.spec.R, out = []; w.balls = out;
  const tri = (x0, ids) => { let k = 0; const e = 0.00008, d = 2 * R + e * 1.6;
    for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) out.push(ball(ids[k++], x0 + r * d * 0.8660254 + (rnd() - .5) * e * .5, (i - r / 2) * d + (rnd() - .5) * e * .5, R)); };
  if (T.kind === 'pool') { out.push(ball(0, -T.spec.L / 4, 0, R)); tri(T.spec.L / 4, [1, 10, 2, 3, 8, 11, 12, 4, 13, 5, 6, 14, 7, 15, 9]); }
  else {
    const s = spots(T); out.push(ball(0, s.baulk, -0.15, R));
    for (let v = 2; v <= 7; v++) out.push(ball(v, s[v][0], s[v][1], R));
    tri(s[6][0] + 2 * R + 0.001, Array.from({ length: 15 }, (_, i) => 11 + i));
  }
  // losowa orientacja, żeby numery nie były równo ułożone
  for (const b of out) { const q = [rnd() - .5, rnd() - .5, rnd() - .5, rnd() - .5], n = Math.hypot(...q); b.q = q.map(v => v / n); }
  return w;
}
function free(w, x, y, skip) {
  const { L, W, R } = w.T.spec; if (Math.abs(x) > L / 2 - R || Math.abs(y) > W / 2 - R) return false;
  return !w.balls.some(b => b.on && b.id !== skip && Math.hypot(b.x - x, b.y - y) < 2 * R + 0.0005);
}
// minimalne uniesienie kija, żeby przeszedł nad bandą
function minElev(w, cb, phi, b) {
  const { L, W, R } = w.T.spec, fx = -Math.cos(phi), fy = -Math.sin(phi);
  const tx = fx > 0 ? (L / 2 - cb.x) / fx : fx < 0 ? (-L / 2 - cb.x) / fx : 9, ty = fy > 0 ? (W / 2 - cb.y) / fy : fy < 0 ? (-W / 2 - cb.y) / fy : 9;
  const d = Math.min(tx, ty) + 0.05; return Math.max(0.035, Math.atan((w.T.h + 0.018 - R * (1 + b)) / d));
}

const api = { SPECS, H, makeTable, makeWorld, clone, ball, strike, step, run, energy, rack, spots, free, minElev };
if (typeof module !== 'undefined') module.exports = api; else root.Physics = api;
})(this);
