/* arena.js — arena turniejowa do snookera (tło 3D gry ArenA)
 *
 *   const arena = Arena.build(THREE, { floorZ: -0.79, tableL: 3.569, tableW: 1.778, maxAniso: 8 });
 *   scene.add(arena.group);
 *   arena.update(camera);   // co klatkę: chowa ramę świateł nad stołem, a przy widoku z góry także kratownice i sufit
 *   arena.dispose();        // zwalnia geometrie, materiały i tekstury
 *
 * Układ: Z w górę, stół w (0,0), dłuższa oś wzdłuż X, sukno na z = 0, podłoga na floorZ.
 * Ściana zawodników stoi od strony +X, widownia z trzech pozostałych stron.
 * Arena nie dodaje żadnych świateł: jej materiały same się doświetlają (poświata od strony patrzącego
 * i chłodne światło z góry), więc stół oświetlają wyłącznie reflektory gry.
 * Tekstury tylko z canvasu: podłoga 1024, atlas band i ekranów 1024, mała poświata 128.
 */
(function (root) {
  'use strict';

  function build(THREE, opts) {
    const o = opts || {};
    const FZ = o.floorZ != null ? o.floorZ : -0.79;
    const TL = o.tableL || 3.569, TW = o.tableW || 1.778;
    const ANISO = Math.max(1, o.maxAniso || 4);
    const PI = Math.PI;

    // ---------- wymiary ----------
    const AX = 6.6, AY = 5.2, CH = 2.0;          // półwymiary podłogi areny (13,2 × 10,4 m) i ścięcie narożników od strony −X
    const WX = AX + 0.6;                         // tylna ściana hali za ścianą zawodników
    const BOARD_H = 0.9;                         // wysokość band
    const BAND = 1.2;                            // szerokość czarnego podestu przy bandach
    const NR = 9, RD = 0.82, RH = 0.42, D0 = 0.24, H0 = 0.34, SEATW = 0.56;   // widownia: rzędy, głębokość, stopień
    const CAN_Z = 2.4;                           // spód ramy świateł nad suknem
    const RIG_Z = 5.4;                           // kratownice
    const CEIL = 9.0;                            // sufit
    const WT = FZ + 3.1;                         // wierzch ściany zawodników
    const ZROW = i => FZ + H0 + i * RH;
    const ZB = ZROW(NR), DB = D0 + NR * RD, DS = DB + 0.55;

    const group = new THREE.Group(); group.name = 'arena';
    const rig = new THREE.Group(); rig.name = 'arena-kratownice';
    const canopy = new THREE.Group(); canopy.name = 'arena-rama-swiatel';
    group.add(rig, canopy);

    const trash = [];
    const track = x => { trash.push(x); return x; };

    // losowość z ziarnem (układ zawsze taki sam)
    let sd = 0x2f6e2b1;
    const rnd = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const rr = (a, b) => a + (b - a) * rnd();
    const pick = a => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
    const C = (hex, k) => { const c = new THREE.Color(hex); return k == null ? c : c.multiplyScalar(k); };

    // ---------- zbieranie geometrii w paczki (jedno wywołanie rysowania na materiał) ----------
    const _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
    const Z1 = new THREE.Vector3(0, 0, 1);
    function Batch() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
    Batch.prototype.add = function (geo, m, col, uvr) {
      const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, idx = geo.index, base = this.p.length / 3;
      _nm.getNormalMatrix(m);
      for (let k = 0; k < pos.count; k++) {
        _v.fromBufferAttribute(pos, k).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
        _v.fromBufferAttribute(nor, k).applyMatrix3(_nm).normalize(); this.n.push(_v.x, _v.y, _v.z);
        this.c.push(col.r, col.g, col.b);
        if (uv && uvr) this.u.push(uvr[0] + (uvr[2] - uvr[0]) * uv.getX(k), uvr[1] + (uvr[3] - uvr[1]) * uv.getY(k)); else this.u.push(0, 0);
      }
      if (idx) for (let k = 0; k < idx.count; k++) this.i.push(base + idx.getX(k)); else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
    };
    // czworokąt a,b,c,d (lico tam, skąd wierzchołki idą przeciwnie do ruchu wskazówek); kolor wspólny albo po jednym na wierzchołek
    Batch.prototype.quad = function (a, b, c, d, cols, uvs) {
      const base = this.p.length / 3, P = [a, b, c, d], arr = Array.isArray(cols);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 4; k++) {
        this.p.push(P[k][0], P[k][1], P[k][2]); this.n.push(nx, ny, nz);
        const cc = arr ? cols[k] : cols; this.c.push(cc.r, cc.g, cc.b);
        if (uvs) this.u.push(uvs[k][0], uvs[k][1]); else this.u.push(0, 0);
      }
      this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    Batch.prototype.geometry = function () {
      const g = track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
      g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
      g.computeBoundingSphere();
      return g;
    };
    Batch.prototype.mesh = function (mat, parent, name) {
      if (!this.i.length) return null;
      const m = new THREE.Mesh(this.geometry(), mat); m.name = name || ''; (parent || group).add(m); return m;
    };

    const gBox = track(new THREE.BoxGeometry(1, 1, 1));
    const gCyl = track(new THREE.CylinderGeometry(1, 1, 1, 10)); gCyl.rotateX(PI / 2);            // oś Z, wysokość 1
    const gSph = track(new THREE.SphereGeometry(1, 8, 6)); gSph.rotateX(PI / 2);
    const gTorso = track(new THREE.LatheGeometry([[0.172, -0.28], [0.2, -0.05], [0.236, 0.17], [0.165, 0.262], [0.058, 0.3]].map(q => new THREE.Vector2(q[0], q[1])), 8)); gTorso.rotateX(PI / 2); gTorso.scale(1, 0.6, 1);   // tułów z barkami, oś Z

    // układ lokalny dla mebli i postaci
    let FR = new THREE.Matrix4();
    function frame(x, y, z, rz, fn) { const old = FR; FR = old.clone().multiply(new THREE.Matrix4().makeRotationZ(rz || 0).setPosition(x, y, z)); fn(); FR = old; }
    function mat(x, y, z, sx, sy, sz, rz, rx, ry) { _e.set(rx || 0, ry || 0, rz || 0, 'ZYX'); _q.setFromEuler(_e); return new THREE.Matrix4().compose(_t.set(x, y, z), _q, _s.set(sx, sy, sz)).premultiply(FR); }
    const box = (b, sx, sy, sz, x, y, z, col, rz, rx, ry) => b.add(gBox, mat(x, y, z, sx, sy, sz, rz, rx, ry), col);
    const cyl = (b, r, h, x, y, z, col) => b.add(gCyl, mat(x, y, z, r, r, h), col);                 // pionowy walec, środek w (x,y,z)
    const ball = (b, r, x, y, z, col, sx, sy, sz) => b.add(gSph, mat(x, y, z, r * (sx || 1), r * (sy || 1), r * (sz || 1)), col);
    function along(b, geo, p0, p1, w, h, col) {                                                   // bryła rozciągnięta między dwoma punktami
      const d = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), L = d.length(); if (L < 1e-6) return;
      _q.setFromUnitVectors(Z1, d.multiplyScalar(1 / L));
      b.add(geo, new THREE.Matrix4().compose(_t.set((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2), _q, _s.set(w, h, L)).premultiply(FR), col);
    }
    const P = (x, y, z) => { _v.set(x, y, z).applyMatrix4(FR); return [_v.x, _v.y, _v.z]; };   // punkt z układu lokalnego
    const beam = (b, p0, p1, w, col, h) => along(b, gBox, p0, p1, w, h || w, col);
    const rod = (b, p0, p1, r, col) => along(b, gCyl, p0, p1, r, r, col);
    // pionowy czworokąt od p0 do p1 (p0→p1 = od lewej do prawej dla patrzącego na lico)
    const vq = (b, p0, p1, z0, z1, cols, uv) => b.quad([p0[0], p0[1], z0], [p1[0], p1[1], z0], [p1[0], p1[1], z1], [p0[0], p0[1], z1],
      Array.isArray(cols) ? [cols[0], cols[0], cols[1], cols[1]] : cols, uv && [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
    // poziomy prostokąt w osiach, lico do góry albo w dół
    const hq = (b, x0, y0, x1, y1, z, col, down) => down ? b.quad([x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z], col) : b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col);

    // ---------- tekstury z canvasu ----------
    const FONT = '"Arial Black", "Helvetica Neue", "Segoe UI", Arial, sans-serif';
    function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    function tex(c, aniso) { const t = track(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; return t; }
    function label(ctx, txt, x, y, maxW, px, italic, weight) {
      const mk = p => (italic ? 'italic ' : '') + (weight || 900) + ' ' + p + 'px ' + FONT;
      ctx.font = mk(px); const w = ctx.measureText(txt).width; if (w > maxW) ctx.font = mk(px * maxW / w);
      ctx.fillText(txt, x, y);
    }

    // podłoga areny: grafitowa wykładzina, czarny podest przy bandach, żółta i czerwona linia, napisy
    const FW = 1024, FH = 1024, fsx = FW / (2 * AX), fsy = FH / (2 * AY);
    const fc = canvas(FW, FH), f = fc.getContext('2d');
    {
      const M = () => f.setTransform(fsx, 0, 0, -fsy, FW / 2, FH / 2), I = () => f.setTransform(1, 0, 0, 1, 0, 0);
      const ring = (d, dw) => { const k = d * (Math.SQRT2 - 1), xw = AX - dw; return [[xw, -AY + d], [-AX + CH + k, -AY + d], [-AX + d, -AY + CH + k], [-AX + d, AY - CH - k], [-AX + CH + k, AY - d], [xw, AY - d]]; };
      const path = (pts, close) => { f.beginPath(); pts.forEach((p, i) => i ? f.lineTo(p[0], p[1]) : f.moveTo(p[0], p[1])); if (close) f.closePath(); };
      f.fillStyle = '#232428'; f.fillRect(0, 0, FW, FH);
      M();
      path(ring(BAND, -0.5), true); f.fillStyle = '#5a5e67'; f.fill();
      f.save(); path(ring(BAND, -0.5), true); f.clip();
      f.scale(1.35, 1);
      const g = f.createRadialGradient(0, 0, 0.8, 0, 0, 3.7); g.addColorStop(0, 'rgba(176,182,194,0.55)'); g.addColorStop(0.55, 'rgba(150,156,168,0.28)'); g.addColorStop(1, 'rgba(120,126,138,0)');
      f.fillStyle = g; f.fillRect(-8, -8, 16, 16);
      f.restore();
      I();
      for (let k = 0; k < 26000; k++) { f.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)'; f.fillRect(rnd() * FW, rnd() * FH, 1, 1); }
      M(); f.lineJoin = 'round';
      for (const w of [1.9, 1.3, 0.8, 0.4]) { path(ring(0, -0.5)); f.strokeStyle = 'rgba(255,48,36,0.10)'; f.lineWidth = w; f.stroke(); }   // łuna od czerwonych band
      path(ring(0.03, -0.5)); f.strokeStyle = 'rgba(205,235,255,0.55)'; f.lineWidth = 0.16; f.stroke();                                   // odblask dolnej listwy band
      path(ring(BAND - 0.065, -0.5)); f.strokeStyle = '#ffd21e'; f.lineWidth = 0.13; f.stroke();
      path(ring(BAND - 0.24, -0.5)); f.strokeStyle = '#ff3222'; f.lineWidth = 0.1; f.stroke();
      // niebieskawa poświata pod stołem (leży w cieniu stołu)
      { const hx = TL / 2 + 0.3, hy = TW / 2 + 0.3; for (let k = 0; k < 16; k++) { const m = k * 0.05; f.fillStyle = 'rgba(70,115,240,0.018)'; f.fillRect(-hx + m, -hy + m, 2 * (hx - m), 2 * (hy - m)); } } // miękka, słaba: bez twardej krawędzi prostokąta
      const ftext = (txt, x, y, rot, cap, maxW) => {
        I(); f.translate((x + AX) * fsx, (AY - y) * fsy); f.scale(fsx / 100, fsy / 100); f.rotate(rot);
        f.fillStyle = '#f4f4f1'; f.textAlign = 'center'; f.textBaseline = 'middle';
        label(f, txt, 0, cap * 4, maxW * 100, cap * 100 / 0.716, true);
      };
      ftext('ArenA', 1.0, AY - 0.53, 0, 0.5, 5.6);
      ftext('ArenA', 1.0, -AY + 0.53, PI, 0.5, 5.6);
      ftext('SNOOKER', -AX + 0.53, 0, -PI / 2, 0.5, 4.4);
      I();
    }
    const tFloor = tex(fc, ANISO);

    // atlas: sześć paneli band, ekran wyniku, baner na ścianę, mały monitor
    const AW = 1024, ac = canvas(AW, AW), a = ac.getContext('2d');
    const UV = (x, y, w, h) => [(x + 1.5) / AW, 1 - (y + h - 1.5) / AW, (x + w - 1.5) / AW, 1 - (y + 1.5) / AW];
    const TILE = [];
    {
      a.fillStyle = '#c2101a'; a.fillRect(0, 0, AW, 520);
      const txts = [['SNOOKER'], ['MISTRZOSTWA'], ['ArenA'], ['FINAŁ', 'MISTRZOSTWA W SNOOKERZE'], ['147', 'BREJK MAKSYMALNY'], ['ArenA', 'MISTRZOSTWA W SNOOKERZE']];
      txts.forEach((t, i) => {
        const x = (i % 2) * 512, y = (i >> 1) * 172, w = 512, h = 168;
        const g = a.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#ff4a40'); g.addColorStop(0.16, '#e8171f'); g.addColorStop(0.84, '#cf1019'); g.addColorStop(1, '#ff3a34');
        a.fillStyle = g; a.fillRect(x, y, w, h);
        const r = a.createRadialGradient(x + w / 2, y + h / 2, 10, x + w / 2, y + h / 2, w * 0.56); r.addColorStop(0, 'rgba(255,120,96,0.34)'); r.addColorStop(1, 'rgba(255,120,96,0)');
        a.fillStyle = r; a.fillRect(x, y, w, h);
        a.fillStyle = 'rgba(70,0,4,0.6)'; a.fillRect(x, y, 3, h); a.fillRect(x + w - 3, y, 3, h);
        a.fillStyle = '#ffffff'; a.textAlign = 'center'; a.textBaseline = 'middle';
        if (t[1]) { label(a, t[0], x + w / 2, y + h * 0.43, w - 70, 96, true); label(a, t[1], x + w / 2, y + h * 0.82, w - 90, 24, false, 700); }
        else label(a, t[0], x + w / 2, y + h * 0.53, w - 60, 100, true);
        TILE.push(UV(x, y, w, h));
      });
    }
    const UV_SCREEN = UV(0, 520, 1024, 300), UV_BANNER = UV(0, 824, 640, 196), UV_MON = UV(644, 824, 300, 196);
    {
      // ekran wyniku
      const x = 0, y = 520, w = 1024, h = 300;
      const g = a.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#0c1c38'); g.addColorStop(1, '#050b18'); a.fillStyle = g; a.fillRect(x, y, w, h);
      a.fillStyle = '#c8121c'; a.fillRect(x, y, w, 54);
      a.fillStyle = '#ffffff'; a.textAlign = 'center'; a.textBaseline = 'middle';
      label(a, 'FINAŁ   ·   MISTRZOSTWA W SNOOKERZE', w / 2, y + 29, w - 120, 30, false, 800);
      label(a, 'GRACZ', 215, y + 150, 300, 66, true); label(a, 'KOMPUTER', 809, y + 150, 300, 66, true);
      a.fillStyle = '#f4f4f1'; a.fillRect(400, y + 96, 92, 108); a.fillRect(532, y + 96, 92, 108);
      a.fillStyle = '#0a1326'; label(a, '0', 446, y + 154, 80, 88, false); label(a, '0', 578, y + 154, 80, 88, false);
      a.fillStyle = '#9fb6e6'; label(a, '(9)', 512, y + 152, 40, 26, false, 700);
      a.fillStyle = '#c8121c'; a.fillRect(60, y + 232, w - 120, 4);
      a.fillStyle = '#cfdcff'; label(a, 'PARTIA 1   ·   GRA DO 9 WYGRANYCH   ·   BREJK 0', w / 2, y + 266, w - 160, 28, false, 700);
      // baner na ścianę zawodników
      const bx = 0, by = 824, bw = 640, bh = 196;
      const gb = a.createLinearGradient(0, by, 0, by + bh); gb.addColorStop(0, '#17181c'); gb.addColorStop(1, '#08080a'); a.fillStyle = gb; a.fillRect(bx, by, bw, bh + 4);
      a.fillStyle = '#e0141d'; a.fillRect(bx, by, bw, 10); a.fillRect(bx, by + bh - 8, bw, 10);
      a.fillStyle = '#ffffff'; label(a, 'MISTRZOSTWA', bw / 2, by + 82, bw - 60, 92, true);
      a.fillStyle = '#e0141d'; a.fillRect(bx + 90, by + 134, bw - 180, 40);
      a.fillStyle = '#ffffff'; label(a, 'W SNOOKERZE   ·   FINAŁ', bw / 2, by + 155, bw - 220, 25, false, 800);
      // mały monitor wyniku
      const mx = 644, my = 824, mw = 300, mh = 196;
      const gm = a.createLinearGradient(0, my, 0, my + mh); gm.addColorStop(0, '#102446'); gm.addColorStop(1, '#060d1c'); a.fillStyle = gm; a.fillRect(mx, my, mw + 4, mh + 4);
      a.fillStyle = '#c8121c'; a.fillRect(mx, my, mw, 36); a.fillStyle = '#ffffff'; label(a, 'PARTIA 1', mx + mw / 2, my + 19, mw - 40, 22, false, 800);
      a.textAlign = 'left'; label(a, 'GRACZ', mx + 22, my + 82, 170, 34, true); label(a, 'KOMPUTER', mx + 22, my + 146, 170, 34, true);
      a.textAlign = 'center'; a.fillStyle = '#f4f4f1'; a.fillRect(mx + 216, my + 54, 62, 56); a.fillRect(mx + 216, my + 118, 62, 56);
      a.fillStyle = '#0a1326'; label(a, '0', mx + 247, my + 84, 50, 44, false); label(a, '0', mx + 247, my + 148, 50, 44, false);
      a.fillStyle = '#000'; a.fillRect(948, 824, 76, 200);
    }
    const tAtlas = tex(ac, ANISO);

    // miękka plamka światła (gwiazdy sufitu, lampy, smugi)
    const gc = canvas(128, 128), g2 = gc.getContext('2d');
    {
      g2.fillStyle = '#000'; g2.fillRect(0, 0, 128, 128);
      const r = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, '#ffffff'); r.addColorStop(0.14, '#f0f0f0'); r.addColorStop(0.3, '#9a9a9a'); r.addColorStop(0.55, '#3c3c3c'); r.addColorStop(0.8, '#101010'); r.addColorStop(1, '#000000');
      g2.fillStyle = r; g2.fillRect(0, 0, 128, 128);
    }
    const tGlow = tex(gc, 1);

    // ---------- materiały ----------
    // własne doświetlenie: stała część, część „od patrzącego” (odbite światło areny) i chłodne światło z góry
    function selfLit(m, A, B, T) {
      const u = { uSelfA: { value: A }, uSelfB: { value: B }, uSelfT: { value: T } };
      m.onBeforeCompile = sh => {
        sh.uniforms.uSelfA = u.uSelfA; sh.uniforms.uSelfB = u.uSelfB; sh.uniforms.uSelfT = u.uSelfT;
        sh.fragmentShader = sh.fragmentShader
          .replace('uniform vec3 emissive;', 'uniform vec3 emissive;\nuniform vec3 uSelfA;\nuniform vec3 uSelfB;\nuniform vec3 uSelfT;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\t{ vec3 wn = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );\n\ttotalEmissiveRadiance += diffuseColor.rgb * ( uSelfA + uSelfB * max( normal.z, 0.0 ) + uSelfT * max( wn.z, 0.0 ) ); }');
      };
      return m;
    }
    const mLit = track(selfLit(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), C('#ffffff', 0.07), C('#fff2e4', 0.32), C('#8fa8ff', 0.26)));
    const mUnlit = track(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    const mAtlas = track(new THREE.MeshBasicMaterial({ map: tAtlas, vertexColors: true, fog: false }));
    const mFloor = track(selfLit(new THREE.MeshLambertMaterial({ map: tFloor, fog: false }), C('#ffffff', 0.17), C('#000000'), C('#000000')));
    const mSeat = track(selfLit(new THREE.MeshLambertMaterial({ fog: false }), C('#ffffff', 0.06), C('#ffe2d2', 0.19), C('#9fb2ff', 0.2)));
    const mBody = track(selfLit(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), C('#dfe6ff', 0.055), C('#e6ebff', 0.26), C('#6f92ff', 0.55)));
    const mHead = track(selfLit(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), C('#ffffff', 0.05), C('#f2ecff', 0.27), C('#7f9cff', 0.42)));
    const mGlow = track(new THREE.MeshBasicMaterial({ map: tGlow, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const mPts = track(new THREE.PointsMaterial({ map: tGlow, size: 1, sizeAttenuation: true, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    mPts.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('uniform float size;', 'uniform float size;\nattribute float psize;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * psize;')
        .replace('#include <logdepthbuf_vertex>', 'gl_PointSize = max( gl_PointSize, 2.0 );\n\t#include <logdepthbuf_vertex>');
    };

    // punkty świetlne
    function PointSet() { this.p = []; this.c = []; this.s = []; }
    PointSet.prototype.add = function (x, y, z, col, size, k) { _v.set(x, y, z).applyMatrix4(FR); k = k == null ? 1 : k; this.p.push(_v.x, _v.y, _v.z); this.c.push(col.r * k, col.g * k, col.b * k); this.s.push(size); return this.s.length - 1; };
    PointSet.prototype.build = function (parent, name) {
      const g = track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      g.setAttribute('psize', new THREE.Float32BufferAttribute(this.s, 1));
      g.computeBoundingSphere();
      const m = new THREE.Points(g, mPts); m.name = name; parent.add(m); return m;
    };

    const bLit = new Batch(), bUn = new Batch(), bAt = new Batch();          // całość stała: oświetlana, świecąca, z atlasu
    const rLit = new Batch(), rUn = new Batch(), rGlow = new Batch();        // kratownice i sufit (chowane przy widoku z góry)
    const cLit = new Batch(), cUn = new Batch();                             // rama świateł nad stołem
    const hallPts = new PointSet(), rigPts = new PointSet();

    const BLACK = C('#0a0a0c'), DARK = C('#141519'), STEEL = C('#4a4e56'), ALU = C('#7c828c'), WHITE = C('#ffffff');
    const FULL = C('#ffffff', 1.12);

    // ---------- podłoga ----------
    {
      const g = track(new THREE.PlaneGeometry(2 * AX, 2 * AY));
      const m = new THREE.Mesh(g, mFloor); m.position.set(0, 0, FZ); m.receiveShadow = true; m.name = 'podloga'; group.add(m);
    }

    // ---------- bandy reklamowe: czerwone podświetlane panele, biała listwa świetlna u góry i u dołu ----------
    {
      const SEQ = [0, 2, 1, 4, 3, 5, 0, 1, 2, 4, 3, 0, 5, 1, 4, 2, 3]; let si = 0;
      const STRIP = C('#f4f8ff', 1.9), STRIP_B = C('#cfe6ff', 1.15);
      const run = (p0, p1) => {                                             // p0→p1 = w prawo dla patrzącego ze środka areny
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, ox = -uy, oy = ux;
        const n = Math.max(1, Math.round(L / 2.3)), w = L / n;
        for (let k = 0; k < n; k++) {
          const A = [p0[0] + ux * w * k, p0[1] + uy * w * k], B = [A[0] + ux * w, A[1] + uy * w];
          vq(bAt, A, B, FZ + 0.075, FZ + 0.825, FULL, TILE[SEQ[si++ % SEQ.length]]);
        }
        vq(bUn, p0, p1, FZ + 0.825, FZ + BOARD_H, STRIP);
        vq(bUn, p0, p1, FZ + 0.003, FZ + 0.075, STRIP_B);
        bUn.quad([p0[0], p0[1], FZ + BOARD_H], [p1[0], p1[1], FZ + BOARD_H], [p1[0] + ox * 0.05, p1[1] + oy * 0.05, FZ + BOARD_H], [p0[0] + ox * 0.05, p0[1] + oy * 0.05, FZ + BOARD_H], STRIP);
        box(bLit, L + 0.1, 0.13, BOARD_H - 0.004, (p0[0] + p1[0]) / 2 + ox * 0.075, (p0[1] + p1[1]) / 2 + oy * 0.075, FZ + BOARD_H / 2 - 0.004, BLACK, Math.atan2(uy, ux));
      };
      run([AX, -AY], [-AX + CH, -AY]);
      run([-AX + CH, -AY], [-AX, -AY + CH]);
      run([-AX, -AY + CH], [-AX, AY - CH]);
      run([-AX, AY - CH], [-AX + CH, AY]);
      run([-AX + CH, AY], [AX, AY]);
    }

    // ---------- widownia: stopnie, krzesełka i widzowie ----------
    const T8 = Math.tan(PI / 8);
    const EP = [[WX, AY], [-AX + CH, AY], [-AX, AY - CH], [-AX, -AY + CH], [-AX + CH, -AY], [WX, -AY]];
    const EDGES = [];
    for (let k = 0; k < 5; k++) {
      const A = EP[k], B = EP[k + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
      EDGES.push({ A: A, B: B, L: L, ux: ux, uy: uy, nx: uy, ny: -ux, mA: k > 0, mB: k < 4, aisles: [], plat: k === 2 });
    }
    EDGES[0].aisles = [3.3, 8.6]; EDGES[4].aisles = [EDGES[4].L - 8.6, EDGES[4].L - 3.3];
    const rowLine = (e, d) => { const sa = e.mA ? d * T8 : 0, sb = e.mB ? d * T8 : 0; return [[e.A[0] + e.nx * d - e.ux * sa, e.A[1] + e.ny * d - e.uy * sa], [e.B[0] + e.nx * d + e.ux * sb, e.B[1] + e.ny * d + e.uy * sb]]; };
    const seatsM = [], seatsC = [], bodyM = [], bodyC = [], headM = [], headC = [], sparks = [];
    {
      const TREAD = C('#22242a'), RISER = C('#15161b'), BACKW = C('#101116');
      const CLOTH = ['#1b2233', '#2a2f3a', '#3a2a2a', '#1a1c22', '#2d3a4a', '#4a3b2e', '#5a1f24', '#22382c', '#3b3f55', '#585c66', '#20242e', '#6c2a2c', '#31445f', '#4b4760', '#1d2a3a', '#2a3550', '#3d4654', '#8d8a84', '#b9b3a8', '#27303c', '#40303a', '#1f3340'];
      const SKIN = ['#d9a98a', '#c99475', '#e2b99c', '#b37f5f', '#8a5a40', '#e6c2a8', '#cfa184'];
      const LED = C('#ffcf8a'), SPK = C('#dfe9ff');
      const M4 = new THREE.Matrix4(), col = new THREE.Color();
      EDGES.forEach(e => {
        const th = Math.atan2(-e.nx, e.ny);                                  // lokalne +Y krzesełka = na zewnątrz
        for (let i = 0; i < NR; i++) {
          const d0 = D0 + i * RD, d1 = d0 + RD, z = ZROW(i);
          const r0 = rowLine(e, d0), r1 = rowLine(e, d1), S0 = r0[0], E0 = r0[1], S1 = r1[0], E1 = r1[1];
          bLit.quad([S0[0], S0[1], z], [S1[0], S1[1], z], [E1[0], E1[1], z], [E0[0], E0[1], z], TREAD);
          vq(bLit, E0, S0, i ? z - RH : FZ, z, RISER);
          const kr = 1 - 0.55 * i / (NR - 1), k2 = kr * kr;                   // dalsze rzędy ciemniejsze
          if (e.mA) hallPts.add(S0[0] + e.ux * 0.1, S0[1] + e.uy * 0.1, z + 0.03, LED, 0.07, 0.75);
          for (const at of e.aisles) for (const sg of [-0.46, 0.46]) hallPts.add(e.A[0] + e.ux * (at + sg) + e.nx * (d0 + 0.02), e.A[1] + e.uy * (at + sg) + e.ny * (d0 + 0.02), z + 0.03, LED, 0.07, 0.75);
          const rs = rowLine(e, d0 + 0.5), S = rs[0], E = rs[1], len = Math.hypot(E[0] - S[0], E[1] - S[1]);
          const m0 = e.mA ? 0.5 : 0.1, m1 = e.mB ? 0.5 : 0.1, n = Math.floor((len - m0 - m1) / SEATW), pad = (len - m0 - m1 - n * SEATW) / 2;
          for (let j = 0; j < n; j++) {
            const s = m0 + pad + (j + 0.5) * SEATW, px = S[0] + e.ux * s, py = S[1] + e.uy * s;
            const t = (px - e.A[0]) * e.ux + (py - e.A[1]) * e.uy;
            if (e.aisles.some(q => Math.abs(t - q) < 0.5)) continue;
            if (e.plat && i >= 3 && i <= 5 && Math.abs(t - e.L / 2) < 1.3) continue;          // podest kamery
            seatsM.push(M4.makeRotationZ(th).setPosition(px, py, z).clone());
            seatsC.push(col.set('#d8481c').multiplyScalar(rr(0.82, 1.08) * (0.45 + 0.55 * k2)).clone());
            if (rnd() < 0.84) {
              const hgt = rr(0.9, 1.06), tw = th + rr(-0.22, 0.22);
              bodyM.push(new THREE.Matrix4().makeRotationZ(tw).scale(_s.set(rr(0.92, 1.08), 1, hgt)).setPosition(px + rr(-0.03, 0.03), py + rr(-0.03, 0.03), z));
              bodyC.push(col.set(pick(CLOTH)).multiplyScalar(k2 * rr(0.85, 1.15)).clone());
              headM.push(new THREE.Matrix4().makeRotationZ(tw + rr(-0.5, 0.5)).setPosition(px - e.nx * 0.03, py - e.ny * 0.03, z + 0.06 + 1.21 * hgt));
              headC.push(col.set(pick(SKIN)).multiplyScalar(k2 * rr(0.9, 1.1)).clone());
              if (rnd() < 0.13) sparks.push(hallPts.add(px - e.nx * 0.28, py - e.ny * 0.28, z + 0.98 * hgt, SPK, rr(0.09, 0.15), rr(0.3, 1.1)));
            }
          }
        }
        const rb = rowLine(e, DB);
        vq(bLit, rb[1], rb[0], ZB, ZB + 1.3, BACKW);
        // rząd okrągłych białych lamp nad ostatnim rzędem
        const rl = rowLine(e, DB + 0.3), Ll = Math.hypot(rl[1][0] - rl[0][0], rl[1][1] - rl[0][1]), nl = Math.max(2, Math.round(Ll / 1.55)), LAMP = C('#fff3e0');
        for (let k = 0; k < nl; k++) {
          const s = (k + 0.5) / nl, x = rl[0][0] + (rl[1][0] - rl[0][0]) * s, y = rl[0][1] + (rl[1][1] - rl[0][1]) * s;
          hallPts.add(x, y, ZB + 1.58, LAMP, 0.36, 1.3); hallPts.add(x, y, ZB + 1.58, LAMP, 1.15, 0.17);
        }
      });

      // geometrie instancji
      const sb = new Batch();
      sb.add(gBox, new THREE.Matrix4().compose(_t.set(0, 0.21, 0.64), _q.setFromEuler(_e.set(-0.12, 0, 0)), _s.set(0.47, 0.07, 0.5)), WHITE);
      sb.add(gBox, new THREE.Matrix4().compose(_t.set(0, -0.01, 0.43), _q.identity(), _s.set(0.47, 0.4, 0.07)), WHITE);
      const gSeat = sb.geometry();
      const pb = new Batch();
      const LEG = C('#ffffff', 0.42);
      pb.add(gBox, new THREE.Matrix4().compose(_t.set(0, -0.1, 0.54), _q.identity(), _s.set(0.36, 0.44, 0.15)), LEG);
      pb.add(gBox, new THREE.Matrix4().compose(_t.set(0, -0.3, 0.25), _q.identity(), _s.set(0.34, 0.13, 0.46)), LEG);
      pb.add(gTorso, new THREE.Matrix4().compose(_t.set(0, 0.05, 0.86), _q.setFromEuler(_e.set(-0.08, 0, 0)), _s.set(1, 1, 1)), WHITE);
      const gBody = pb.geometry();
      const gHead = track(new THREE.SphereGeometry(0.105, 6, 4)); gHead.rotateX(PI / 2); gHead.scale(0.9, 1, 1.1);
      {
        const p = gHead.attributes.position, cc = [];
        for (let k = 0; k < p.count; k++) { const hair = p.getZ(k) > 0.035 || p.getY(k) > 0.035; if (hair) cc.push(0.2, 0.17, 0.15); else cc.push(1, 1, 1); }
        gHead.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
      }
      const inst = (geo, material, mats, cols, name) => {
        const im = track(new THREE.InstancedMesh(geo, material, mats.length));
        for (let k = 0; k < mats.length; k++) { im.setMatrixAt(k, mats[k]); im.setColorAt(k, cols[k]); }
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.name = name; group.add(im); return im;
      };
      inst(gSeat, mSeat, seatsM, seatsC, 'krzeselka');
      inst(gBody, mBody, bodyM, bodyC, 'widzowie');
      inst(gHead, mHead, headM, headC, 'glowy');
    }

    // ---------- ściany i sufit hali ----------
    {
      const LOW = C('#05060b'), GLOW = C('#0c1a42'), MID = C('#060a1c'), TOP = C('#020203'), SPW = C('#f2f5ff');
      EDGES.forEach(e => {
        const r = rowLine(e, DS), S = r[0], E = r[1];
        vq(bUn, E, S, FZ, ZB + 1.3, LOW);
        vq(bUn, E, S, ZB + 1.3, ZB + 2.7, [GLOW, MID]);
        vq(bUn, E, S, ZB + 2.7, CEIL, [MID, TOP]);
        // pole drobnych światełek nad widownią
        const rp = rowLine(e, DS - 0.07), Lp = Math.hypot(rp[1][0] - rp[0][0], rp[1][1] - rp[0][1]), np = Math.floor(Lp / 0.52); let row = 0;
        for (let z = ZB + 2.15; z < CEIL - 0.2; z += 0.5, row++) for (let k = 0; k < np; k++) {
          if (rnd() > 0.86) continue;
          const sp = (k + (row % 2 ? 0.75 : 0.25)) / np;
          hallPts.add(rp[0][0] + (rp[1][0] - rp[0][0]) * sp, rp[0][1] + (rp[1][1] - rp[0][1]) * sp, z, SPW, rr(0.12, 0.19), rr(0.35, 1.05));
        }
      });
      { let row = 0; for (let z = WT + 2.25; z < CEIL - 0.2; z += 0.5, row++) for (let y = -(AY + DS) + (row % 2 ? 0.26 : 0); y < AY + DS; y += 0.52) { if (rnd() > 0.86) continue; hallPts.add(WX - 0.07, y, z, SPW, rr(0.12, 0.19), rr(0.35, 1.05)); } }
      const YM = AY + DS + 0.6, XM = -AX - DS - 0.6;
      const WB = C('#0a0c16'), WR = C('#1c070a');
      vq(bUn, [WX, YM], [WX, AY], FZ, CEIL, [WB, TOP]);
      vq(bUn, [WX, -AY], [WX, -YM], FZ, CEIL, [WB, TOP]);
      vq(bUn, [WX, AY], [WX, -AY], WT, WT + 1.2, [WR, WB]);
      vq(bUn, [WX, AY], [WX, -AY], WT + 1.2, CEIL, [WB, TOP]);
      hq(bUn, XM, -YM, WX, YM, CEIL, TOP, true);
      hq(bUn, XM, -YM, WX, YM, FZ - 0.02, C('#040405'));
    }

    // ---------- ściana zawodników (+X): czerwono-czarne panele, dwa wejścia, baner, ekran wyniku ----------
    const DOORS = [[3.5, 1.9], [-1.9, -3.5]];                                // [lewa, prawa] krawędź widziana ze środka areny
    {
      const X = AX, RED0 = C('#8a0b10', 0.9), RED1 = C('#ff2a2a', 1.15), GLOSS = C('#101116'), GL2 = C('#1b1c22');
      const W = (b, yl, yr, z0, z1, cols, uv, x) => vq(b, [x || X, yl], [x || X, yr], z0, z1, cols, uv);
      // skrajne pola: czerwone podświetlane panele
      for (const s of [1, -1]) {
        const y0 = s > 0 ? AY : -3.5, y1 = s > 0 ? 3.5 : -AY, n = 3, w = (y0 - y1) / n;
        W(bLit, y0, y1, FZ, FZ + 2.5, GLOSS);
        for (let k = 0; k < n; k++) W(bUn, y0 - w * k - 0.05, y0 - w * (k + 1) + 0.05, FZ + 0.14, FZ + 2.42, [RED0, RED1], null, X - 0.012);
      }
      // środek: czarny panel z banerem i czerwonymi listwami
      W(bLit, 1.9, -1.9, FZ, FZ + 2.5, GLOSS);
      W(bAt, 1.5, -1.5, FZ + 0.9, FZ + 1.82, FULL, UV_BANNER, X - 0.012);
      for (const y of [1.84, -1.78]) W(bUn, y, y - 0.06, FZ + 0.1, FZ + 2.44, C('#ff2a2a', 1.3), null, X - 0.012);
      W(bUn, 1.5, -1.5, FZ + 1.87, FZ + 1.9, C('#ffffff', 1.4), null, X - 0.012);
      // nadproże, gzyms i biała listwa na samej górze
      W(bLit, AY, -AY, FZ + 2.5, WT, GL2);
      W(bUn, AY, -AY, FZ + 2.5, FZ + 2.54, C('#ff2a2a', 1.3), null, X - 0.012);
      W(bUn, AY, -AY, WT - 0.07, WT, C('#f4f8ff', 1.8), null, X - 0.012);
      hq(bLit, X, -AY, WX, AY, WT, DARK);
      // wejścia
      DOORS.forEach(d => {
        const yl = d[0], yr = d[1], zt = FZ + 2.3, xb = X + 1.5;
        W(bLit, yl, yr, zt, FZ + 2.5, GLOSS);
        W(bUn, yl, yr, FZ, zt, [C('#0d0806'), C('#6b4526')], null, xb);          // głąb korytarza w ciepłym świetle
        vq(bUn, [X, yl], [xb, yl], FZ, zt, [C('#0a0706'), C('#2c1c10')]);
        vq(bUn, [xb, yr], [X, yr], FZ, zt, [C('#0a0706'), C('#2c1c10')]);
        hq(bUn, X, yr, xb, yl, zt, C('#1a110a'), true);
        hq(bLit, X, yr, xb, yl, FZ + 0.002, C('#3a3c42'));
        // rama z listwy świetlnej i zasłona
        const FRM = C('#ffe9cf', 1.5);
        W(bUn, yl + 0.05, yl, FZ, zt + 0.05, FRM, null, X - 0.014); W(bUn, yr, yr - 0.05, FZ, zt + 0.05, FRM, null, X - 0.014); W(bUn, yl, yr, zt, zt + 0.05, FRM, null, X - 0.014);
        for (let k = 0; k < 4; k++) box(bLit, 0.07, 0.13, 2.26, X + 0.32 + (k % 2) * 0.05, yl - 0.08 - k * 0.12, FZ + 1.14, C(k % 2 ? '#5a0e14' : '#7a141b'));
      });
      // ekran wyniku nad ścianą
      const sz0 = WT + 0.22, sz1 = sz0 + 1.62, sy = 2.76, sx = X + 0.2;
      box(bLit, 0.14, sy * 2 + 0.16, sz1 - sz0 + 0.16, sx + 0.08, 0, (sz0 + sz1) / 2, BLACK);
      W(bAt, sy, -sy, sz0, sz1, C('#ffffff', 1.05), UV_SCREEN, sx);
      for (const y of [sy - 0.5, -sy + 0.5]) rod(bLit, [sx + 0.08, y, sz1], [sx + 0.08, y, CEIL], 0.012, STEEL);
      // kabiny komentatorów w głębi
      for (const s of [1, -1]) {
        const ya = s * 6.6 + 1.3, yb = s * 6.6 - 1.3, z0 = WT + 0.45, z1 = WT + 1.35, x = WX - 0.02;
        W(bUn, ya + 0.08, yb - 0.08, z0 - 0.08, z1 + 0.08, C('#07080c'), null, x);
        W(bUn, ya, yb, z0, z1, [C('#22344f'), C('#3a5682')], null, x - 0.01);
        for (const q of [-0.45, 0.45]) W(bUn, s * 6.6 + q + 0.02, s * 6.6 + q - 0.02, z0, z1, C('#07080c'), null, x - 0.02);
        for (const q of [-0.9, -0.1, 0.8]) { W(bUn, s * 6.6 + q + 0.13, s * 6.6 + q - 0.13, z0, z0 + 0.34, C('#0a0d14'), null, x - 0.02); W(bUn, s * 6.6 + q + 0.08, s * 6.6 + q - 0.08, z0 + 0.34, z0 + 0.52, C('#0a0d14'), null, x - 0.02); }
      }
    }

    // ---------- postacie stojące ----------
    function person(b, x, y, z, rz, coat, legs, skin, hair, armsFwd) {       // przód postaci = lokalne −Y
      frame(x, y, z, rz, () => {
        box(b, 0.15, 0.18, 0.88, -0.1, 0, 0.44, legs); box(b, 0.15, 0.18, 0.88, 0.1, 0, 0.44, legs);
        box(b, 0.16, 0.27, 0.07, -0.1, -0.05, 0.035, BLACK); box(b, 0.16, 0.27, 0.07, 0.1, -0.05, 0.035, BLACK);
        b.add(gTorso, mat(0, 0, 1.16, 1.02, 1.05, 1.04), coat);
        if (armsFwd) { beam(b, [-0.25, 0, 1.38], [-0.2, -0.42, 1.22], 0.1, coat); beam(b, [0.25, 0, 1.38], [0.2, -0.42, 1.22], 0.1, coat); }
        else { box(b, 0.1, 0.13, 0.62, -0.265, 0, 1.1, coat); box(b, 0.1, 0.13, 0.62, 0.265, 0, 1.1, coat); }
        ball(b, 0.105, 0, -0.01, 1.61, skin, 0.9, 1, 1.1);
        ball(b, 0.11, 0, 0.022, 1.635, hair, 0.9, 0.95, 0.95);
        cyl(b, 0.05, 0.1, 0, 0, 1.47, skin);
      });
    }

    // ---------- wyposażenie przy ścianie zawodników i przy bandach ----------
    {
      const WOOD = C('#6a4126'), LEATH = C('#5a1519'), TOWEL = C('#ece9e2'), WATER = C('#a8cbea'), SUIT = C('#2c2e38'), SK = C('#d2a183'), GEAR = C('#34363d');
      const faceTo = (x, y) => Math.atan2(0 - y, 0 - x) + PI / 2;            // obrót, przy którym lokalne −Y patrzy na środek stołu
      // dwa fotele zawodników ze stolikami
      for (const s of [1, -1]) {
        const cx = AX - 0.95, cy = s * 4.35;
        frame(cx, cy, FZ, faceTo(cx, cy), () => {
          for (const lx of [-0.25, 0.25]) for (const ly of [-0.22, 0.24]) box(bLit, 0.055, 0.055, 0.42, lx, ly, 0.21, WOOD);
          box(bLit, 0.6, 0.56, 0.1, 0, 0, 0.47, LEATH);
          box(bLit, 0.6, 0.1, 0.62, 0, 0.27, 0.84, LEATH, 0, -0.12);
          for (const lx of [-0.31, 0.31]) { box(bLit, 0.07, 0.5, 0.05, lx, 0, 0.7, WOOD); box(bLit, 0.05, 0.05, 0.2, lx, -0.2, 0.6, WOOD); }
          box(bLit, 0.22, 0.13, 0.3, 0.12, 0.27, 1.0, TOWEL, 0, -0.12);        // ręcznik przewieszony przez oparcie
        });
        const tx = AX - 0.75, ty = s * 3.78;
        frame(tx, ty, FZ, 0, () => {
          cyl(bLit, 0.18, 0.025, 0, 0, 0.012, LEATH); cyl(bLit, 0.028, 0.64, 0, 0, 0.34, STEEL); cyl(bLit, 0.28, 0.03, 0, 0, 0.675, C('#24252a'));
          cyl(bLit, 0.033, 0.2, -0.08, 0.06, 0.79, WATER); cyl(bLit, 0.018, 0.03, -0.08, 0.06, 0.905, WHITE);
          cyl(bLit, 0.032, 0.1, 0.06, 0.1, 0.74, C('#dfe6ec'));
          box(bLit, 0.2, 0.14, 0.04, 0.04, -0.1, 0.71, TOWEL, 0.4);
          box(bLit, 0.022, 0.022, 0.022, -0.12, -0.1, 0.701, C('#2a5bd0'));
        });
      }
      // stolik sędziego pod banerem
      frame(AX - 0.5, 0, FZ, 0, () => {
        box(bLit, 0.52, 1.3, 0.72, 0, 0, 0.36, C('#0e0e11')); box(bLit, 0.56, 1.34, 0.03, 0, 0, 0.735, C('#1d1d22'));
        box(bLit, 0.2, 0.3, 0.07, -0.05, 0.38, 0.785, WOOD);
        box(bLit, 0.03, 0.34, 0.22, 0.1, -0.32, 0.86, BLACK);
        bUn.quad(P(0.084, -0.17, 0.77), P(0.084, -0.47, 0.77), P(0.084, -0.47, 0.95), P(0.084, -0.17, 0.95), C('#3f6fd0', 0.8));
        box(bLit, 0.12, 0.2, 0.012, -0.1, -0.02, 0.756, TOWEL);
      });
      person(bLit, AX - 0.7, -1.74, FZ, faceTo(AX - 0.7, -1.74), SUIT, C('#1d1e24'), SK, C('#2a1e16'));
      // tablica wyniku na stojaku przy bandzie −X
      frame(-AX + 0.42, 0, FZ, 0, () => {
        for (const y of [-0.5, 0.5]) { box(bLit, 0.05, 0.05, 0.9, 0, y, 0.45, STEEL); box(bLit, 0.42, 0.06, 0.03, 0, y, 0.015, STEEL); }
        box(bLit, 0.07, 1.24, 0.8, 0, 0, 1.27, BLACK);
        bAt.quad(P(0.037, -0.58, 0.91), P(0.037, 0.58, 0.91), P(0.037, 0.58, 1.63), P(0.037, -0.58, 1.63), C('#ffffff', 1.05), [[UV_MON[0], UV_MON[1]], [UV_MON[2], UV_MON[1]], [UV_MON[2], UV_MON[3]], [UV_MON[0], UV_MON[3]]]);
      });
      // kamery telewizyjne na statywach
      const tvcam = (x, y, z, rz, withOp) => {
        frame(x, y, z, rz, () => {
          for (let k = 0; k < 3; k++) { const an = k * 2 * PI / 3 + 0.3; beam(bLit, [0, 0, 1.2], [0.5 * Math.cos(an), 0.5 * Math.sin(an), 0], 0.035, GEAR); }
          cyl(bLit, 0.035, 0.3, 0, 0, 1.3, STEEL); box(bLit, 0.16, 0.16, 0.08, 0, 0, 1.45, DARK);
          box(bLit, 0.26, 0.6, 0.27, 0, 0.04, 1.63, GEAR);
          rod(bLit, [0, -0.26, 1.63], [0, -0.58, 1.63], 0.078, BLACK); box(bLit, 0.2, 0.1, 0.2, 0, -0.62, 1.63, BLACK);
          box(bLit, 0.2, 0.08, 0.14, 0, 0.36, 1.82, BLACK);
          bUn.quad(P(0.08, 0.401, 1.77), P(-0.08, 0.401, 1.77), P(-0.08, 0.401, 1.87), P(0.08, 0.401, 1.87), C('#6f8fd8', 0.8));
          beam(bLit, [0.1, 0.3, 1.52], [0.34, 0.7, 1.3], 0.025, STEEL);
          hallPts.add(0, -0.3, 1.79, C('#ff2a1a'), 0.07, 1.4);
        });
        if (withOp) frame(x, y, z, rz, () => person(bLit, 0, 0.74, 0, 0, C('#2a2d36'), C('#1c1d22'), SK, C('#17110d'), true));
      };
      for (const s of [1, -1]) { const x = -4.62, y = s * 3.36; tvcam(x, y, FZ, faceTo(x, y), true); }
      // główna kamera na podeście w środku trybuny −X
      {
        const dP = D0 + 3 * RD, zP = ZROW(5);
        box(bLit, 3 * RD, 2.5, zP - ZROW(3), -AX - dP - 1.5 * RD, 0, (zP + ZROW(3)) / 2, C('#1a1b21'));
        for (const y of [-1.2, 1.2]) beam(bLit, [-AX - dP - 0.03, y, zP], [-AX - dP - 0.03, y, zP + 0.9], 0.035, STEEL);
        beam(bLit, [-AX - dP - 0.03, -1.2, zP + 0.9], [-AX - dP - 0.03, 1.2, zP + 0.9], 0.035, STEEL);
        tvcam(-AX - dP - 0.8, 0.35, zP, PI / 2, true);
        tvcam(-AX - dP - 0.8, -0.75, zP, PI / 2 - 0.2, false);
      }
    }

    // ---------- kratownice z reflektorami, sufit z gwiazdkami ----------
    {
      const truss = (p0, p1, sz) => {
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, hx = -uy, hy = ux, h = sz / 2;
        for (const sh of [-1, 1]) for (const sv of [-1, 1]) beam(rLit, [p0[0] + hx * sh * h, p0[1] + hy * sh * h, p0[2] + sv * h], [p1[0] + hx * sh * h, p1[1] + hy * sh * h, p1[2] + sv * h], 0.045, ALU);
        const n = Math.max(2, Math.round(L / (sz * 1.5))), sg = L / n;
        for (let k = 0; k < n; k++) {
          const a0 = k * sg, a1 = a0 + sg, v = k % 2 ? 1 : -1;
          for (const sh of [-1, 1]) beam(rLit, [p0[0] + ux * a0 + hx * sh * h, p0[1] + uy * a0 + hy * sh * h, p0[2] + v * h], [p0[0] + ux * a1 + hx * sh * h, p0[1] + uy * a1 + hy * sh * h, p0[2] - v * h], 0.026, STEEL);
          beam(rLit, [p0[0] + ux * a0 - hx * v * h, p0[1] + uy * a0 - hy * v * h, p0[2] - h], [p0[0] + ux * a1 + hx * v * h, p0[1] + uy * a1 + hy * v * h, p0[2] - h], 0.026, STEEL);
        }
      };
      const TXL = 6.0, TYL = 3.15;
      for (const y of [-TYL, TYL]) truss([-TXL, y, RIG_Z], [TXL, y, RIG_Z], 0.32);
      for (const x of [-TXL, -2.0, 2.0, TXL]) truss([x, -TYL, RIG_Z], [x, TYL, RIG_Z], 0.32);
      for (const x of [-TXL, -2.0, 2.0, TXL]) for (const y of [-TYL, TYL]) rod(rLit, [x, y, RIG_Z + 0.16], [x, y, CEIL], 0.012, STEEL);

      const COOL = C('#dfe9ff'), BLUE = C('#4f82ff'), WARM = C('#ffe2b4');
      const fixture = (p, aim, col, k) => {
        const L = Math.hypot(aim[0], aim[1], aim[2]), ax = aim[0] / L, ay = aim[1] / L, az = aim[2] / L;
        const c = [p[0], p[1], p[2] - 0.2], f = [c[0] + ax * 0.17, c[1] + ay * 0.17, c[2] + az * 0.17], bk = [c[0] - ax * 0.17, c[1] - ay * 0.17, c[2] - az * 0.17];
        beam(rLit, p, c, 0.035, DARK);
        rod(rLit, bk, f, 0.105, BLACK);
        rod(rUn, f, [f[0] + ax * 0.012, f[1] + ay * 0.012, f[2] + az * 0.012], 0.088, col.clone().multiplyScalar(1.5 * k));
        rigPts.add(f[0] + ax * 0.04, f[1] + ay * 0.04, f[2] + az * 0.04, col, 0.34, 1.2 * k);
        rigPts.add(f[0] + ax * 0.04, f[1] + ay * 0.04, f[2] + az * 0.04, col, 1.1, 0.13 * k);
        return f;
      };
      const smuga = (p, aim, len, col, k) => {                                // smuga światła w powietrzu
        const d = new THREE.Vector3(aim[0], aim[1], aim[2]).normalize(), s1 = new THREE.Vector3().crossVectors(d, Z1).normalize(), s2 = new THREE.Vector3().crossVectors(d, s1).normalize();
        const q = [p[0] + d.x * len, p[1] + d.y * len, p[2] + d.z * len], c0 = col.clone().multiplyScalar(k), c1 = C('#000000');
        for (const s of [s1, s2]) {
          const w0 = 0.09, w1 = 0.95;
          rGlow.quad([p[0] - s.x * w0, p[1] - s.y * w0, p[2] - s.z * w0], [p[0] + s.x * w0, p[1] + s.y * w0, p[2] + s.z * w0], [q[0] + s.x * w1, q[1] + s.y * w1, q[2] + s.z * w1], [q[0] - s.x * w1, q[1] - s.y * w1, q[2] - s.z * w1],
            [c0, c0, c1, c1], [[0, 0.5], [1, 0.5], [1, 0.5], [0, 0.5]]);
        }
      };
      // długie kratownice: na zewnątrz niebieskie światło na widownię, do środka chłodne białe
      let n = 0;
      for (const sy of [-1, 1]) for (let x = -5.4; x <= 5.41; x += 0.9) {
        const y = sy * TYL, out = (n++ % 2) === 0;
        if (out) { const fp = fixture([x, y + sy * 0.16, RIG_Z - 0.16], [rr(-0.25, 0.25), sy * 1.0, -0.55], BLUE, 1); if (n % 4 === 1) smuga(fp, [rr(-0.2, 0.2), sy * 1.0, -0.5], 6.5, BLUE, 0.17); }
        else fixture([x, y - sy * 0.16, RIG_Z - 0.16], [(0 - x) * 0.12, -sy * 0.75, -1], COOL, 1);
      }
      // poprzeczne kratownice na końcach: na widownię −X i na ścianę zawodników
      for (const sx of [-1, 1]) for (let y = -2.4; y <= 2.41; y += 0.8) {
        const out = Math.round((y + 2.4) / 0.8) % 2 === 0;
        if (out) { const fp = fixture([sx * (TXL + 0.16), y, RIG_Z - 0.16], [sx * 1.0, rr(-0.2, 0.2), -0.55], sx < 0 ? BLUE : WARM, 1); if (sx < 0) smuga(fp, [sx * 1.0, rr(-0.2, 0.2), -0.5], 6.5, BLUE, 0.17); }
        else fixture([sx * (TXL - 0.16), y, RIG_Z - 0.16], [-sx * 0.8, -y * 0.1, -1], COOL, 1);
      }
      // środkowe poprzeczki: ciepłe białe światło na stół
      for (const x of [-2.0, 2.0]) for (const y of [-2.3, -1.4, 1.4, 2.3]) fixture([x - Math.sign(x) * 0.16, y, RIG_Z - 0.16], [-x * 0.25, -y * 0.45, -1], WARM, 0.9);

      // sufit: siatka drobnych punktów jak gwiazdy
      const STC = [C('#cfe0ff'), C('#cfe0ff'), C('#8fb2ff'), C('#6f9bff'), C('#fff1d6'), C('#ffffff')];
      const YM = AY + DS, XM = -AX - DS;
      for (let x = XM; x <= WX - 0.3; x += 0.78) for (let y = -YM; y <= YM; y += 0.78) {
        if (rnd() > 0.8) continue;
        rigPts.add(x + rr(-0.12, 0.12), y + rr(-0.12, 0.12), CEIL - 0.1, pick(STC), rr(0.12, 0.24), rr(0.35, 1.15));
      }
      rLit.mesh(mLit, rig, 'kratownice'); rUn.mesh(mUnlit, rig, 'reflektory'); const sm = rGlow.mesh(mGlow, rig, 'smugi'); if (sm) sm.renderOrder = -2;
      rigPts.build(rig, 'gwiazdy').renderOrder = -1;   // tło: rysowane przed innymi przezroczystymi rzeczami gry
    }

    // ---------- rama świateł nad stołem ----------
    {
      const CW = TL + 0.62, CD = TW + 0.52, z0 = CAN_Z, z1 = CAN_Z + 0.28, FRAME = C('#0c0c0f'), PANEL = C('#fff3da', 1.5);
      box(cLit, CW, 0.06, z1 - z0, 0, CD / 2 - 0.03, (z0 + z1) / 2, FRAME); box(cLit, CW, 0.06, z1 - z0, 0, -CD / 2 + 0.03, (z0 + z1) / 2, FRAME);
      box(cLit, 0.06, CD, z1 - z0, CW / 2 - 0.03, 0, (z0 + z1) / 2, FRAME); box(cLit, 0.06, CD, z1 - z0, -CW / 2 + 0.03, 0, (z0 + z1) / 2, FRAME);
      box(cLit, CW, CD, 0.03, 0, 0, z1 - 0.015, FRAME);
      hq(cUn, -CW / 2 + 0.06, -CD / 2 + 0.06, CW / 2 - 0.06, CD / 2 - 0.06, z0 + 0.07, C('#050506'), true);
      const nx = 4, ny = 2, pw = (CW - 0.12) / nx, pd = (CD - 0.12) / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x0 = -CW / 2 + 0.06 + i * pw + 0.035, y0 = -CD / 2 + 0.06 + j * pd + 0.035;
        hq(cUn, x0, y0, x0 + pw - 0.07, y0 + pd - 0.07, z0 + 0.05, PANEL, true);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) rod(cLit, [sx * (CW / 2 - 0.2), sy * (CD / 2 - 0.12), z1], [sx * 2.0, sy * (CD / 2 - 0.12), RIG_Z - 0.16], 0.011, STEEL);
      cLit.mesh(mLit, canopy, 'rama'); cUn.mesh(mUnlit, canopy, 'panele');
    }

    bLit.mesh(mLit, group, 'bryly'); bUn.mesh(mUnlit, group, 'swiecace'); bAt.mesh(mAtlas, group, 'bandy-ekrany');
    const hallP = hallPts.build(group, 'swiatelka'); hallP.renderOrder = -1;

    // ---------- liczniki ----------
    let triangles = 0, points = 0, calls = 0;
    group.traverse(ob => {
      if (ob.isMesh) { const g = ob.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; triangles += n * (ob.isInstancedMesh ? ob.count : 1); calls++; }
      else if (ob.isPoints) { points += ob.geometry.attributes.position.count; calls++; }
    });

    // ---------- co klatkę ----------
    const _d = new THREE.Vector3();
    let lastTw = 0;
    function update(camera) {
      if (!camera) return;
      const cz = camera.position.z;
      camera.getWorldDirection(_d);
      canopy.visible = !(cz > CAN_Z - 0.3 || _d.z < -0.9);                  // kamera nad ramą albo patrzy z góry: rama znika
      rig.visible = cz < RIG_Z - 0.9;
      // migotanie światełek na widowni
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (sparks.length && now - lastTw > 110) {
        lastTw = now;
        const ca = hallP.geometry.attributes.color;
        for (let k = 0; k < 3; k++) { const j = sparks[Math.floor(Math.random() * sparks.length)], b = Math.pow(Math.random(), 2) * 1.2 + 0.1; ca.setXYZ(j, 0.75 * b, 0.82 * b, b); }
        ca.needsUpdate = true;
      }
    }

    function dispose() {
      if (group.parent) group.parent.remove(group);
      for (const x of trash) { if (x && x.dispose) x.dispose(); }
      trash.length = 0;
    }

    return {
      group: group, update: update, dispose: dispose,
      info: {
        triangles: Math.round(triangles), points: points, drawCalls: calls, textures: 3, lights: 0,
        seats: seatsM.length, spectators: bodyM.length,
        canopyZ: CAN_Z, rigZ: RIG_Z, ceilingZ: CEIL,
        bounds: { x0: -AX, x1: AX, y0: -AY, y1: AY }
      }
    };
  }

  root.Arena = { build: build };
})(typeof window !== 'undefined' ? window : this);
