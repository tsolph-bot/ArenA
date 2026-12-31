// Kariera: ekrany (lista karier, kreator, centrum ze ścieżką sezonu, ranking, drabinka, sklep, klub, finanse).
// Rozmawia z silnikiem (Kariera), sklepem (KarieraSklep) i grą (window.Gra.mecz).
(function () {
'use strict';
const K = window.Kariera, S = window.KarieraSklep; if (!K || !document.getElementById('app')) return;
const $ = id => document.getElementById(id), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const CSS = `
#kar{position:absolute;inset:0;z-index:25;background:radial-gradient(ellipse 120% 90% at 50% 0%,#1b1612 0%,#0c0a09 70%);display:flex;flex-direction:column;touch-action:pan-y;-webkit-user-select:none;user-select:none}
#kar *{box-sizing:border-box}
.kh{display:flex;align-items:center;gap:10px;padding:calc(8px + var(--st)) calc(12px + var(--sr)) 8px calc(12px + var(--sl));border-bottom:1px solid var(--line);flex-wrap:wrap}
.kh .kt{font:800 20px/1 Georgia,serif;color:var(--gold2);letter-spacing:.02em;margin-right:auto;white-space:nowrap}
.kh .kv{display:flex;flex-direction:column;align-items:flex-end;line-height:1.15}.kh .kv small{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--mut)}.kh .kv b{font-size:15px;font-variant-numeric:tabular-nums;color:var(--ink)}
.kn{display:flex;gap:4px;padding:6px calc(10px + var(--sr)) 6px calc(10px + var(--sl));overflow-x:auto;border-bottom:1px solid rgba(255,255,255,.06);scrollbar-width:none}.kn::-webkit-scrollbar{display:none}
.kn button{padding:8px 13px;border-radius:9px;font-weight:700;color:var(--mut);white-space:nowrap}.kn button.sel{background:rgba(214,178,94,.16);color:var(--gold2)}
.kb{flex:1;overflow:auto;padding:12px calc(12px + var(--sr)) calc(14px + var(--sb)) calc(12px + var(--sl));-webkit-overflow-scrolling:touch}
.kc{background:var(--pan);border:1px solid var(--line);border-radius:14px;padding:13px 15px;margin-bottom:10px}
.kc h3{margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--mut)}
.kg{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}
.kbtn{display:inline-block;padding:11px 16px;border-radius:11px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);font-weight:700;text-align:center;color:var(--ink)}
.kbtn.pri{background:linear-gradient(180deg,#ecd187,#b88d34);color:#1b1205;border-color:transparent}.kbtn.sm{padding:7px 11px;font-size:13px}.kbtn:disabled{opacity:.4}.kbtn:active{transform:scale(.97)}
.krow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.kfl{display:inline-block;min-width:34px;padding:1px 5px;border-radius:5px;background:rgba(255,255,255,.1);font:700 10px/1.5 ui-monospace,Consolas,monospace;text-align:center;color:var(--mut);letter-spacing:.04em}
.kvs{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;text-align:center;margin:6px 0 10px}.kvs .who{font-weight:800;font-size:18px}.kvs .vs{font:800 14px Georgia,serif;color:var(--gold)}.kvs small{display:block;color:var(--mut);font-weight:500;font-size:12px}
.kbar{display:grid;grid-template-columns:118px 1fr 30px;gap:8px;align-items:center;font-size:12.5px;margin:4px 0}.kbar i{display:block;height:7px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden}.kbar i b{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#b88d34,#f0d691)}.kbar span:last-child{text-align:right;font-variant-numeric:tabular-nums;color:var(--gold2);font-weight:700}
.ktab{width:100%;border-collapse:collapse;font-size:13.5px}.ktab td,.ktab th{padding:7px 6px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left;white-space:nowrap}.ktab th{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);font-weight:700}.ktab td.r,.ktab th.r{text-align:right;font-variant-numeric:tabular-nums}.ktab tr.me td{background:rgba(214,178,94,.14);color:var(--gold2);font-weight:700}.ktab tr[data-g]{cursor:pointer}.ktab.wrap td{white-space:normal;vertical-align:top}.ktab.wrap td:first-child{white-space:nowrap;font-weight:700;color:var(--ink)}
#kar,#kar *{scrollbar-width:thin;scrollbar-color:rgba(214,178,94,.35) transparent}#kar .kn{scrollbar-width:none}
.kpath{position:relative;overflow:hidden;border-radius:14px;border:1px solid var(--line);background:linear-gradient(180deg,rgba(255,255,255,.03),rgba(0,0,0,.25))}.kpath svg{display:block;width:100%}.kpath .nd{cursor:pointer}
.kleg{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--mut);margin:8px 2px 0}.kleg i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}
.kbr{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px}.kbr .col{min-width:178px;flex:0 0 auto}.kbr .col h4{margin:0 0 6px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--gold)}
.km{border:1px solid rgba(255,255,255,.1);border-radius:8px;margin-bottom:6px;overflow:hidden;font-size:12.5px}.km div{display:flex;justify-content:space-between;gap:8px;padding:4px 7px}.km div+div{border-top:1px solid rgba(255,255,255,.06)}.km .w{color:var(--gold2);font-weight:700}.km .me{background:rgba(214,178,94,.14)}.km span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kit{display:grid;grid-template-columns:1fr auto;gap:6px 12px;align-items:start}.kit .nm{font-weight:800;font-size:15px}.kit .pr{font-weight:800;color:var(--gold2);font-variant-numeric:tabular-nums;white-space:nowrap}.kit p{margin:2px 0 6px;font-size:12.5px;color:var(--mut);grid-column:1/3}.kit .act{grid-column:1/3;display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.kcue{height:10px;border-radius:5px;margin:2px 0 8px;grid-column:1/3;box-shadow:0 2px 6px rgba(0,0,0,.5)}
.ktag{display:inline-block;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:700;background:rgba(99,197,138,.16);color:var(--ok)}.ktag.g{background:rgba(214,178,94,.16);color:var(--gold2)}.ktag.r{background:rgba(224,82,74,.16);color:#ffb3ad}
.kin{width:100%;padding:11px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.35);color:var(--ink);font:inherit;-webkit-user-select:text;user-select:text}
.kmod{position:absolute;inset:0;z-index:3;background:rgba(6,5,4,.8);display:grid;place-items:center;padding:calc(10px + var(--st)) 12px calc(10px + var(--sb))}.kmod>div{width:min(560px,100%);max-height:100%;overflow:auto;background:#17120e;box-shadow:0 18px 60px rgba(0,0,0,.65)}
.kbig{font:800 30px/1.1 Georgia,serif;color:var(--gold2);margin:0 0 4px}.kmut{color:var(--mut)}.knum{font-variant-numeric:tabular-nums}
.kpos{color:var(--ok)}.kneg{color:#ff9d95}
@media (max-width:640px){.kh .kt{font-size:17px}.kbar{grid-template-columns:96px 1fr 28px}.kbig{font-size:24px}}
`;
const st0 = document.createElement('style'); st0.textContent = CSS; document.head.appendChild(st0);
const root = document.createElement('div'); root.id = 'kar'; root.className = 'hide'; $('app').appendChild(root);
let c = null, tab = 'hub', modal = null, zd = null, rlist = null, rrok = false, det = null, wiz = null, msg = '';
const wal = () => (c ? K.tour(c).waluta : '') || '', kw = v => (v < 0 ? '−' : '') + wal() + Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const fl = k => `<span class="kfl">${esc(k || '')}</span>`;
const save = () => { if (c) K.zapisz(c); };
const TABS = [['hub', 'Centrum'], ['path', 'Sezon'], ['rank', 'Ranking'], ['shop', 'Sklep'], ['club', 'Klub'], ['fin', 'Finanse'], ['set', 'Ustawienia']];
const RCOL = ['#8f8a80', '#5aa6e8', '#63c58a', '#e0524a', '#f0d691', '#c58af0'];
const rcol = id => { const R = K.tour(c).rangi, i = R.findIndex(r => r.id === id); return R[i] && R[i].kolor || RCOL[Math.max(0, i) % RCOL.length]; };
const DYST = [[.25, 'Bardzo krótkie'], [.5, 'Połowa'], [.75, 'Trzy czwarte'], [1, 'Pełny dystans']];
const SKB = { kick: 'Gra od band', safe: 'Gra obronna', brk: 'Rozbicie' };
const bars = s => K.SK.map(k => `<div class="kbar"><span>${c && c.dysc === 'bilard' && SKB[k] || K.SKN[k]}</span><i><b style="width:${Math.round(s[k])}%"></b></i><span>${Math.round(s[k])}</span></div>`).join('');
const kiedy = t => { const T = K.tour(c); if (!T.tydz0) return 'tydz. ' + t; const d = new Date(Date.parse(T.tydz0 + 'T00:00:00Z') + ((t - 1) * 7 + c.sezon * 364) * 864e5); return String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
// turnieje sezonu: jeden wpis na turniej, termin fazy głównej, prawo startu z pierwszego etapu
function turnieje() { const all = K.kalendarz(c), M = new Map(); for (const x of all) { const q = M.get(x.ev); if (!q) M.set(x.ev, Object.assign({}, x, { tydzQ: x.tydz, teraz: x.stan === 'teraz', po: x.stan === 'po' })); else { q.tydz = x.tydz; q.miasto = x.miasto || q.miasto; q.kraj = x.kraj || q.kraj; q.moj = x.moj; q.teraz = q.teraz || x.stan === 'teraz'; q.po = q.po && x.stan === 'po'; q.wToku = true; } } return [...M.values()].sort((a, b) => a.tydz - b.tydz || a.i - b.i); }
const graN = g => ({ snooker: 'snooker', 8: 'ósemka', 9: 'dziewiątka', 10: 'dziesiątka' }[g] || g);

// ---------- rysowanie ----------
const lst = id => K.listy(c).find(l => l.id === id) || K.listy(c)[0], lkr = id => { const l = lst(id); return l.kr || l.n; };
const moja = id => { const r = K.ranking(c, id).find(q => q.ja); return r && r.m > 0 ? r : null; };
const nazwaT = id => (K.tour(c).turnieje.find(t => t.id === id) || {}).n || id;
function hdRank() { const T = K.tour(c), LL = K.listy(c).filter(l => l.kr); if (LL.length > 1) return LL.map(l => { const r = moja(l.id); return `<div class="kv"><small>${esc(l.kr)}${c.pro && T.status && T.status.lista === l.id ? ' Pro' : ''}</small><b>${r ? r.poz + '.' : '–'}</b></div>`; }).join('');
  const poz = K.pozycja(c, 0); return `<div class="kv"><small>${T.karty ? (c.pro ? 'Zawodowiec' : 'Amator') : 'Ranking'}</small><b>${poz && (c.pro || !T.karty) ? poz + '.' : '–'}</b></div>`; }
function draw() {
  if (!c) { root.innerHTML = wiz ? wizard() : slots(); return; }
  const T = K.tour(c), sb = $('karB'), keep = sb && sb.dataset.tab === tab ? sb.scrollTop : 0;
  root.innerHTML = `<div class="kh"><div class="kt">${esc(c.nazwa)} ${fl(c.kraj)}</div>
    <div class="kv"><small>Sezon</small><b>${K.etykieta(c, c.sezon)}</b></div>${hdRank()}<div class="kv"><small>Konto</small><b class="${c.kasa < 0 ? 'kneg' : ''}">${kw(c.kasa)}</b></div>
    <button class="kbtn sm" data-a="exit">Wyjdź</button></div>
   <div class="kn">${TABS.map(t => `<button data-tab="${t[0]}" class="${tab === t[0] ? 'sel' : ''}">${t[1]}</button>`).join('')}</div>
   <div class="kb" id="karB" data-tab="${tab}">${({ hub, path, rank, shop, club, fin, set })[tab]()}</div>${modal ? `<div class="kmod"><div class="kc">${modal}</div></div>` : ''}`;
  if (tab === 'path' || tab === 'hub') pathDraw(); if (keep) $('karB').scrollTop = keep;
}
function slots() {
  const L = K.spis(), D = window.KarieraDane || {};
  return `<div class="kh"><div class="kt">Kariera</div><button class="kbtn sm" data-a="close">Wróć do menu</button></div><div class="kb">
   <div class="kc"><p class="kbig">Tour</p><p class="kmut">Zacznij od zera i przejdź drogę zawodowca: kwalifikacje, ranking, wielkie turnieje. Możesz prowadzić kilka karier naraz; każda zapisuje się sama.</p>
    <div class="krow" style="margin-top:12px">${Object.keys(D).map(d => `<button class="kbtn pri" data-a="new" data-d="${d}">Nowa kariera: ${esc(D[d].nazwa)}</button>`).join('')}</div></div>
   ${L.length ? `<div class="kg">${L.map(s => `<div class="kc"><h3>${esc((D[s.dysc] || {}).nazwa || s.dysc)}</h3><div class="krow" style="justify-content:space-between"><b style="font-size:17px">${esc(s.nazwa)}</b><span class="ktag g">sezon ${esc(s.etykieta || s.sezon + 1)}</span></div>
     <p class="kmut" style="margin:6px 0 10px">${s.poz ? s.poz + '. miejsce w rankingu · ' : ''}${s.tytuly ? 'tytuły: ' + s.tytuly + ' · ' : ''}konto ${esc((D[s.dysc] || {}).waluta || '')}${Math.round(s.kasa)}</p>
     <div class="krow"><button class="kbtn pri sm" data-a="load" data-id="${s.id}">Wczytaj</button><button class="kbtn sm" data-a="del" data-id="${s.id}">Usuń</button></div></div>`).join('')}</div>` : '<p class="kmut">Nie masz jeszcze żadnej kariery.</p>'}${msg ? `<p class="kneg">${esc(msg)}</p>` : ''}</div>`;
}
function wizard() {
  const T = (window.KarieraDane || {})[wiz.dysc];
  return `<div class="kh"><div class="kt">Nowa kariera: ${esc(T.nazwa)}</div><button class="kbtn sm" data-a="wizx">Anuluj</button></div><div class="kb"><div class="kc">
    ${T.stan ? `<p class="kmut" style="font-size:12.5px;margin-bottom:10px">Ranking, zawodnicy i kalendarz: stan prawdziwego touru z ${esc(T.stan.split('-').reverse().join('.'))}.</p>` : ''}${T.wybor ? '<p class="kmut" style="font-size:12.5px;margin-bottom:10px">W bilardzie nie ma kart zawodowca: do turniejów otwartych zgłaszasz się sam i sam płacisz za wpisowe i podróż. Zaproszenia na największe turnieje dają miejsca w rankingach.</p>' : ''}<h3>Zawodnik</h3><input class="kin" id="kwN" maxlength="24" placeholder="Imię i nazwisko" value="${esc(wiz.nazwa)}" aria-label="Imię i nazwisko zawodnika">
    <h3 style="margin-top:14px">Długość meczów według rangi turnieju</h3><p class="kmut" style="font-size:12.5px">Prawdziwe dystanse bywają bardzo długie. Tu ustawiasz, jaką ich część grasz na każdym szczeblu; można to zmienić w trakcie kariery.</p>
    ${T.rangi.map(r => `<div style="margin:10px 0 4px;font-weight:700">${esc(r.n)}</div><div class="seg" data-dy="${r.id}">${DYST.map(d => `<button data-v="${d[0]}" class="${wiz.dyst[r.id] === d[0] ? 'sel' : ''}">${d[1]}</button>`).join('')}</div>`).join('')}
    <h3 style="margin-top:14px">Pewność ręki</h3><p class="kmut" style="font-size:12.5px">Mały losowy rozrzut uderzenia, który maleje z lepszym sprzętem.</p><div class="seg" data-rk="1">${[[0, 'Wyłączona'], [.6, 'Lekka'], [1, 'Pełna']].map(d => `<button data-v="${d[0]}" class="${wiz.reka === d[0] ? 'sel' : ''}">${d[1]}</button>`).join('')}</div>
    <div class="krow" style="margin-top:16px"><button class="kbtn pri" data-a="wizgo">Zacznij karierę</button></div></div></div>`;
}
function matchCard(o) {
  const me = K.gracz(c, 0), ef = S ? S.efekty(c) : null;
  return `<div class="kc"><h3>${esc(o.turniej)} · ${esc(o.runda)}${o.miasto ? ' · ' + esc(o.miasto) : ''}</h3>
    <div class="kvs"><div><div class="who">${esc(c.nazwa)}</div><small>${me.poz && me.m > 0 && (c.pro || !K.tour(c).karty) ? me.poz + '. w rankingu' : 'bez rankingu'}</small></div><div class="vs">${o.ja || o.on ? o.ja + ' : ' + o.on : 'vs'}</div><div><div class="who">${esc(o.rywal.n)} ${fl(o.rywal.k)}</div><small>${o.rywal.poz ? o.rywal.poz + '. w rankingu' : 'bez rankingu'} · ocena ${Math.round(o.rywal.o)}</small></div></div>
    <div class="krow" style="justify-content:center;margin-bottom:10px"><span class="ktag g">${graN(o.gra)}</span><span class="ktag g">${o.stala ? o.stala + ' partie' : 'do ' + o.do + ' wygranych'}${o.pelny !== (o.stala || o.do) ? ' (naprawdę: ' + (o.stala ? o.pelny : 'do ' + o.pelny) + ')' : ''}</span>${o.stawka.przegrany ? `<span class="ktag">przegrany: ${kw(o.stawka.przegrany)}</span>` : ''}${o.stawka.zwyciezca ? `<span class="ktag">zwycięzca: ${kw(o.stawka.zwyciezca)}</span>` : ''}${ef ? `<span class="ktag g">kij: ${esc(ef.kij)}</span>` : ''}</div>
    <details style="margin-bottom:10px"><summary class="kmut" style="cursor:pointer">Umiejętności rywala</summary><div style="margin-top:6px">${bars(o.rywal.s)}</div></details>
    <div class="krow"><button class="kbtn pri" data-a="play" style="flex:2 1 160px">${o.ja || o.on || o.stan ? 'Wróć do meczu' : 'Graj mecz'}</button><button class="kbtn" data-a="sim" style="flex:1 1 120px">Rozegraj automatycznie</button></div></div>`;
}
function hub() {
  const o = K.opis(c), wy = c.wyniki.slice(0, 5), kal = K.kalendarz(c), T = K.tour(c), moje = kal.filter(x => x.stan === 'przed' && (x.etap === 0 ? x.moge && x.zgl && x.stac : x.zyje)), nx = moje.slice(0, 1).concat(kal.filter(x => x.stan === 'przed' && x.etap === 0 && (!T.wybor || x.moge))).concat(kal.filter(x => x.stan === 'przed' && x.etap === 0)).slice(0, 1), brakZgl = T.wybor && !moje.length && nx.length;
  let top = o ? matchCard(o) : `<div class="kc"><h3>Co dalej</h3>${nx.length ? `<p style="color:var(--ink);font-size:16px;font-weight:700;margin-bottom:2px">${esc(nx[0].n)}${nx[0].etapN ? ': ' + esc(nx[0].etapN.toLowerCase()) : ''}</p><p class="kmut">${esc(nx[0].rangaN)} · ${kiedy(nx[0].tydz)}${nx[0].miasto ? ' · ' + esc(nx[0].miasto) : ''} · ${nx[0].etap ? 'grasz dalej' : nx[0].moge ? (nx[0].zgl ? (nx[0].stac ? 'jesteś zgłoszony' : 'brak pieniędzy na start') : T.wybor && nx[0].otw ? 'turniej otwarty, koszt startu ' + kw(nx[0].koszt) : 'rezygnujesz') : 'najbliższy turniej touru, bez Twojego udziału'}</p>${brakZgl ? '<p style="margin-top:8px;color:var(--gold2)">Nie jesteś zgłoszony do żadnego turnieju. Ułóż plan startów na sezon.</p>' : ''}` : '<p class="kmut">Kalendarz sezonu jest wyczerpany.</p>'}
     <div class="krow" style="margin-top:10px">${T.wybor && nx.length ? `<button class="kbtn ${brakZgl ? 'pri' : ''}" data-tab="path">Plan startów</button>` : ''}<button class="kbtn ${brakZgl ? '' : 'pri'}" data-a="${brakZgl ? 'nextq' : 'next'}">${nx.length ? 'Dalej' : 'Zakończ sezon'}</button></div></div>`;
  top += status();
  return top + `<div class="kc" style="padding:10px"><h3 style="margin:2px 4px 8px">Ścieżka sezonu ${K.etykieta(c, c.sezon)}</h3><div class="kpath" id="karP"></div>${legend()}</div>
   <div class="kg"><div class="kc"><h3>Ostatnie starty</h3>${wy.length ? `<table class="ktab">${wy.map(w => `<tr><td>${esc(w.n)}</td><td>${esc(w.runda || '')}</td><td class="r">${w.kasa ? kw(w.kasa) : ''}</td></tr>`).join('')}</table>` : '<p class="kmut">Jeszcze nic.</p>'}</div>
   <div class="kc"><h3>Wiadomości</h3>${c.wiad.slice(0, 6).map(w => `<p style="margin-bottom:7px"><b style="color:var(--ink)">${esc(w.t)}</b><br>${esc(w.s)}</p>`).join('')}</div></div>`;
}
// progi zaproszeń: turnieje, do których wchodzi czołówka którejś listy
function progi() { const M = new Map(); for (const t of K.tour(c).turnieje) { const P = t.pole || {}; if (P.typ !== 'top') continue; const k = P.lista + '|' + P.n + '|' + (P.rok ? 1 : 0); if (!M.has(k)) M.set(k, { lista: P.lista, n: P.n, rok: !!P.rok, t: [] }); M.get(k).t.push(t.n); } return [...M.values()].sort((a, b) => a.lista < b.lista ? -1 : a.lista > b.lista ? 1 : b.n - a.n); }
function statusR() {
  const T = K.tour(c), S0 = T.status, LL = K.listy(c), cut = K.ranking(c, S0.lista)[S0.n - 1];
  const tags = LL.map(l => { const r = moja(l.id); return `<span class="ktag ${r ? 'g' : ''}">${esc(l.kr || l.n)}: ${r ? r.poz + '. · ' + (l.typ === 'pkt' ? Math.round(r.m) + ' pkt' : kw(r.m)) : 'bez dorobku'}</span>`; }).join('');
  const wiersze = progi().map(p => { const r = K.ranking(c, p.lista, p.rok).find(q => q.ja), ok = r && r.m > 0 && r.poz <= p.n; return `<tr><td>${ok ? '<b class="kpos">✓</b> ' : ''}czołowa ${p.n} · ${esc(lkr(p.lista))}${p.rok ? ' (lista roczna)' : ''}</td><td class="kmut">${p.t.map(esc).join(', ')}</td></tr>`; }).join('');
  return `<div class="kc"><h3>Twój status</h3><div class="krow"><span class="ktag ${c.pro ? 'g' : 'r'}">${c.pro ? esc(S0.nazwa) : 'bez statusu ' + esc(S0.nazwa)}</span>${tags}${cut ? `<span class="ktag">${S0.n}. miejsce: ${kw(cut.m)}</span>` : ''}</div>
    <p class="kmut" style="margin:8px 0;font-size:12.5px">Status ${esc(S0.nazwa)} ma czołowa ${S0.n} rankingu ${esc(lkr(S0.lista))} po sezonie: miejsce w turniejach Major bez wpisowego i umowy sponsorskie. Zaproszenia na największe turnieje:</p><table class="ktab wrap">${wiersze}</table></div>`;
}
function status() {
  const T = K.tour(c); if (T.status) return statusR(); if (!T.karty) return ''; const me = K.gracz(c, 0), R = K.ranking(c), cut = R[T.karty.top - 1], rok = K.ranking(c, null, true).findIndex(r => r.ja) + 1;
  if (!c.pro) { const q = K.listy(c).find(l => l.am), qp = q ? K.pozycja(c, q.id) : null; return `<div class="kc"><h3>Twój status</h3><p><b style="color:var(--ink)">Amator.</b> Karta zawodowca: cztery najlepsze miejsca w każdym turnieju Q School, pierwsze miejsce w rankingu Q Tour, zwycięstwo w Global Play-Offs albo w WSF Championship.${qp ? ' Ranking Q Tour: <b style="color:var(--gold2)">' + qp + '.</b>' : ''}</p></div>`; }
  const bezp = me.poz && me.poz <= T.karty.top; return `<div class="kc"><h3>Twój status</h3><div class="krow"><span class="ktag g">karta ważna jeszcze ${me.karta > 1 ? me.karta + ' sezony' : 'do końca sezonu'}</span><span class="ktag ${bezp ? '' : 'r'}">ranking: ${me.poz || '–'}. · ${kw(me.m)}</span><span class="ktag g">lista roczna: ${rok || '–'}.</span>${cut ? `<span class="ktag ${bezp ? '' : 'r'}">${T.karty.top}. miejsce ma ${kw(cut.m)}</span>` : ''}</div>
    <p class="kmut" style="margin-top:8px;font-size:12.5px">Po mistrzostwach świata w tourze zostaje czołowa ${T.karty.top} rankingu oraz ${T.karty.rok} najlepszych z listy rocznej spoza niej.</p></div>`;
}
const legend = () => `<div class="kleg">${K.tour(c).rangi.map(r => `<span><i style="background:${rcol(r.id)}"></i>${esc(r.n)}</span>`).join('')}</div>`;
function planCard() {
  const T = K.tour(c); if (!T.wybor) return ''; const k = turnieje().filter(x => x.stan === 'przed'), z = k.filter(x => x.moge && x.zgl), koszt = z.reduce((a, x) => a + x.koszt, 0);
  return `<div class="kc"><h3>Plan startów</h3><p class="kmut">Sam układasz sezon: do turniejów otwartych trzeba się zgłosić, a każdy start to wpisowe i podróż. W jednym tygodniu grasz jeden turniej. Koszt pobierany jest w tygodniu turnieju.</p>
   <div class="krow" style="margin:10px 0"><span class="ktag g">zgłoszenia: ${z.length}</span><span class="ktag">koszt startów: ${kw(koszt)}</span><span class="ktag ${c.kasa < 0 ? 'r' : 'g'}">konto: ${kw(c.kasa)}</span></div>
   <div class="krow">${[['eu', 'Tylko Europa'], ['maj', 'Europa i wielkie turnieje'], ['all', 'Wszystkie']].concat(c.zglPop && Object.values(c.zglPop).some(v => v === 1) ? [['pop', 'Jak w poprzednim sezonie']] : [], [['zero', 'Wyczyść']]).map(p => `<button class="kbtn sm" data-a="plan" data-p="${p[0]}">${p[1]}</button>`).join('')}</div>${msg ? `<p style="margin-top:8px;color:var(--gold2)">${esc(msg)}</p>` : ''}</div>`;
}
function path() { return planCard() + `<div class="kc" style="padding:10px"><h3 style="margin:2px 4px 8px">Sezon ${K.etykieta(c, c.sezon)}: dotknij turnieju, aby zobaczyć szczegóły</h3><div class="kpath" id="karP" data-full="1"></div>${legend()}</div>` + calTable(); }
function calTable() {
  const k = turnieje(), T = K.tour(c);
  if (T.wybor) return `<div class="kc" style="overflow:auto"><h3>Kalendarz</h3><table class="ktab"><tr><th>Termin</th><th>Turniej</th><th class="r">Zwycięzca</th><th class="r">Koszt</th><th>Twój start</th></tr>${k.map(x => `<tr data-ev="${x.ev}" style="cursor:pointer"><td>${kiedy(x.tydz)}</td><td style="white-space:normal;min-width:150px"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${rcol(x.ranga)};margin-right:6px"></i>${esc(x.n)}<br><small class="kmut">${esc([x.miasto, x.kraj].filter(Boolean).join(', '))}${x.gra ? ' · ' + graN(x.gra) : ''}</small></td><td class="r">${x.zw ? kw(x.zw) : ''}</td><td class="r">${x.stan === 'przed' && x.moge ? kw(x.koszt) : ''}</td><td>${x.stan === 'przed' && x.moge && !x.moj ? `<button class="kbtn sm ${x.zgl ? 'pri' : ''}" data-a="zglq" data-ev="${x.ev}" data-v="${x.zgl ? 0 : 1}" ${!x.zgl && !x.stac ? 'disabled' : ''}>${x.zgl ? '✓ zgłoszony' : x.stac ? 'Zgłoś' : 'Brak pieniędzy'}</button>` : startTxt(x)}</td></tr>`).join('')}</table></div>`;
  return `<div class="kc" style="overflow:auto"><h3>Kalendarz</h3><table class="ktab"><tr><th>Termin</th><th>Turniej</th><th>Ranga</th><th class="r">Zwycięzca</th><th>Twój start</th></tr>${k.map(x => `<tr data-ev="${x.ev}" style="cursor:pointer"><td>${kiedy(x.tydz)}${x.tydzQ !== x.tydz ? `<br><small class="kmut">kwal. ${kiedy(x.tydzQ)}</small>` : ''}</td><td><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${rcol(x.ranga)};margin-right:6px"></i>${esc(x.n)}</td><td class="kmut">${esc(x.rangaN)}</td><td class="r">${x.zw ? kw(x.zw) : ''}</td><td>${startTxt(x)}</td></tr>`).join('')}</table></div>`;
}
const startTxt = x => x.moj ? `<span class="ktag g">${esc(x.moj.runda || '')}</span>` : x.stan !== 'przed' ? (x.gram && x.zyje ? '<span class="ktag g">w grze</span>' : '<span class="kmut">–</span>') : !x.moge ? '<span class="kmut">bez prawa startu</span>' : !x.zgl ? '<span class="ktag r">rezygnacja</span>' : !x.stac ? '<span class="ktag r">brak pieniędzy</span>' : '<span class="ktag">zgłoszony</span>';
// ścieżka: wężyk z turniejami sezonu
function pathDraw() {
  const el = $('karP'); if (!el) return; const ev = turnieje(), full = !!el.dataset.full, W = Math.max(300, el.clientWidth || 600);
  let list = ev; if (!full) { const i = Math.max(0, ev.findIndex(x => !x.po)); const per0 = Math.max(3, Math.floor(W / 118)); list = ev.slice(Math.max(0, Math.min(i - 1, ev.length - per0 * 2)), Math.max(0, Math.min(i - 1, ev.length - per0 * 2)) + per0 * 2); }
  const per = Math.max(3, Math.floor(W / 118)), rows = Math.ceil(list.length / per), dx = W / per, dy = 112, H = rows * dy + 14, P = list.map((x, i) => { const r = Math.floor(i / per), q = i % per; return [dx / 2 + (r % 2 ? per - 1 - q : q) * dx, 46 + r * dy]; });
  let d = ''; P.forEach((p, i) => { if (!i) d += `M${p[0]},${p[1]}`; else { const a = P[i - 1]; d += a[1] === p[1] ? `L${p[0]},${p[1]}` : `C${a[0] + (a[0] > W / 2 ? 60 : -60)},${a[1]} ${p[0] + (p[0] > W / 2 ? 60 : -60)},${p[1]} ${p[0]},${p[1]}`; } });
  const cur = list.findIndex(x => x.teraz), done = list.map(x => x.po), wyb = !!K.tour(c).wybor;
  const wrap = (t, n) => { const w = t.split(' '), L = ['']; for (const q of w) { if ((L[L.length - 1] + ' ' + q).trim().length > n && L[L.length - 1]) L.push(q); else L[L.length - 1] = (L[L.length - 1] + ' ' + q).trim(); } if (L.length > 2) { L[1] = L[1].slice(0, n - 1) + '…'; L.length = 2; } return L; };
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Ścieżka turniejów sezonu"><path d="${d}" fill="none" stroke="rgba(214,178,94,.22)" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11"/>
   ${list.map((x, i) => { const p = P[i], col = rcol(x.ranga), on = i === cur, dn = done[i], zg = wyb && x.stan === 'przed' && x.moge && x.zgl && x.stac, mine = x.moj || x.gram || zg, lock = !dn && !on && !x.moge && !x.gram, win = x.moj && x.moj.runda === 'Zwycięstwo', L = wrap(x.n, 15);
     return `<g class="nd" data-ev="${x.ev}" opacity="${dn && !mine ? .5 : lock ? .42 : 1}"><title>${esc(x.n)}</title>
      ${on ? `<circle cx="${p[0]}" cy="${p[1]}" r="27" fill="none" stroke="${col}" stroke-width="2" opacity=".7"><animate attributeName="r" values="24;31;24" dur="2.2s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;.1;.8" dur="2.2s" repeatCount="indefinite"/></circle>` : ''}
      <circle cx="${p[0]}" cy="${p[1]}" r="21" fill="${win ? col : '#14110e'}" stroke="${col}" stroke-width="${mine || on ? 3.5 : 2}"/>
      <text x="${p[0]}" y="${p[1] + 5}" text-anchor="middle" font-size="${lock ? 15 : win || x.moj ? 14 : 10.5}" font-weight="800" fill="${win ? '#1b1205' : col}">${lock ? '🔒' : win ? '★' : x.moj ? '✓' : kiedy(x.tydz).replace('tydz. ', '')}</text>
      ${L.map((t, j) => `<text x="${p[0]}" y="${p[1] + 37 + j * 13}" text-anchor="middle" font-size="11" font-weight="${on ? 800 : 600}" fill="${on ? '#f4efe4' : '#b9b0a0'}">${esc(t)}</text>`).join('')}
      ${x.moj ? `<text x="${p[0]}" y="${p[1] - 27}" text-anchor="middle" font-size="10" font-weight="700" fill="#f0d691">${esc((x.moj.runda || '').slice(0, 18))}</text>` : zg ? `<circle cx="${p[0] + 17}" cy="${p[1] - 17}" r="7" fill="#d6b25e"/><text x="${p[0] + 17}" y="${p[1] - 13.5}" text-anchor="middle" font-size="10" font-weight="900" fill="#1b1205">✓</text>` : ''}</g>`; }).join('')}</svg>`;
}
function rank() {
  const LL = K.listy(c), lid = rlist || LL[0].id, L = LL.find(l => l.id === lid) || LL[0], R = K.ranking(c, lid, rrok), me = R.find(r => r.ja), show = R.slice(0, 100); if (me && me.poz > 100) show.push(me);
  return `<div class="kc"><div class="krow" style="margin-bottom:10px">${LL.map(l => `<button class="kbtn sm ${lid === l.id && !rrok ? 'pri' : ''}" data-a="rl" data-id="${l.id}">${esc(l.n)}</button>`).join('')}<button class="kbtn sm ${rrok ? 'pri' : ''}" data-a="rr">Tylko ten sezon</button></div>
   <div style="overflow:auto"><table class="ktab"><tr><th>Poz.</th><th>Zawodnik</th><th></th><th class="r">${L.typ === 'pkt' ? 'Punkty' : 'Zarobki'}</th><th class="r">Ocena</th></tr>${show.map(r => `<tr data-g="${r.id}" class="${r.ja ? 'me' : ''}"><td>${r.poz}</td><td>${esc(r.n)}</td><td>${fl(r.k)}</td><td class="r">${L.typ === 'pkt' ? Math.round(r.m) : kw(r.m)}</td><td class="r">${r.ja ? '' : Math.round(r.o)}</td></tr>`).join('')}</table></div></div>`;
}
function playerCard(id) { const g = K.gracz(c, id), wiek = g.ur ? K.tour(c).sezon0 + c.sezon - g.ur : 0; return `<h3>Zawodnik</h3><p class="kbig" style="font-size:24px">${esc(g.n)} ${fl(g.k)}</p><p class="kmut">${g.poz ? g.poz + '. miejsce w rankingu' : 'bez rankingu'}${wiek ? ' · ' + wiek + ' lat' : ''} · ocena ogólna <b style="color:var(--gold2)">${Math.round(g.o)}</b></p>${g.st ? `<div class="krow" style="margin:8px 0">${(g.st.lista || [[g.st.tyt, 'tytuły rankingowe'], [g.st.tc, 'Potrójna Korona'], [g.st.max, 'brejki 147'], [g.st.s100, 'setki w sezonie'], [g.st.hb, 'najwyższy brejk sezonu'], [g.st.win == null ? 0 : g.st.win + '%', 'wygranych meczów'], [g.st.ast ? g.st.ast + ' s' : 0, 'na uderzenie'], [g.st.pro, 'zawodowiec od']]).filter(q => q[0]).map(q => `<span class="ktag g">${q[0]} · ${q[1]}</span>`).join('')}</div>` : ''}<div style="margin:10px 0">${bars(g.s)}</div><div class="krow"><button class="kbtn pri" data-a="mx">Zamknij</button></div>`; }
function rankTags(t) { const LL = K.listy(c).filter(l => l.kr); if (LL.length < 2) return t.rank ? '<span class="ktag">rankingowy</span>' : '<span class="ktag r">poza rankingiem</span>'; const m = LL.filter(l => t[l.flaga || 'rank']); return m.length ? m.map(l => `<span class="ktag">${l.typ === 'pkt' ? 'punkty ' + esc(l.kr) + (t.zwPkt ? ': ' + t.zwPkt + ' za zwycięstwo' : '') : 'ranking ' + esc(l.kr)}</span>`).join('') : '<span class="ktag r">poza rankingami</span>'; }
function ktoGra(t) { const T = K.tour(c), P = t.pole || { typ: 'tour' }, e0 = t.etapy[0], cap = e0.typ === 'de' ? e0.gracze : e0.typ === 'ko' ? e0.rundy.reduce((a, r) => a + (r.w || 0), 0) : 0;
  let s = P.typ === 'open' ? 'Turniej otwarty' + (P.limit ? ` (do ${P.limit} graczy)` : '') + (P.wpisowe ? ', wpisowe ' + kw(P.wpisowe) : '') + (P.zawod && T.status ? `; zawodnicy ze statusem ${T.status.nazwa} mają miejsce bez wpisowego` : '') : P.typ === 'top' ? `Czołowa ${P.n} ${P.rok ? 'listy rocznej' : 'rankingu'} ${lkr(P.lista)}` + (P.wpisowe ? ', wpisowe ' + kw(P.wpisowe) : '') : P.typ === 'mistrzowie' ? 'Zwycięzcy turniejów i czołówka rankingu' : P.typ === 'amatorzy' ? 'Turniej dla amatorów' + (P.wpisowe ? ', wpisowe ' + kw(P.wpisowe) : '') : 'Zawodowcy touru';
  if (P.zapros) s += `, do tego ${P.zapros.n} najlepszych z listy ${lkr(P.zapros.lista)}`; if (P.typ === 'top' && cap > P.n + ((P.zapros || {}).n || 0)) s += ' i dzikie karty'; return s + '.'; }
function evCard(evid) {
  const k = K.kalendarz(c).filter(x => x.ev === evid), x = Object.assign({}, k[0], { tydz: k[k.length - 1].tydz, miasto: k[k.length - 1].miasto || k[0].miasto }), t = K.tour(c).turnieje.find(q => q.id === evid), dr = K.drabinka(c, evid), fut = x.stan === 'przed';
  const fmt = t.etapy.map((e, ei) => `<tr><td>${esc(e.n)}${t.etapy.length > 1 && k.some(q => q.tydz !== k[0].tydz) ? `<br><small class="kmut" style="font-weight:500">${kiedy(k[ei].tydz)}${k[ei].miasto ? ', ' + esc(k[ei].miasto) : ''}</small>` : ''}</td><td class="kmut">${e.typ === 'ko' ? e.rundy.map(r => esc(r.n) + ' (' + (r.do ? 'do ' + r.do : 'do ' + (r.bo + 1) / 2) + ')').join(', ') : e.typ === 'de' ? `do dwóch porażek, ${(t.pole || {}).limit || e.gracze} graczy, zostaje ${e.zostaje}, mecze do ${e.do}` : e.typ === 'grupy' ? (e.do ? `każdy z każdym (${e.po} graczy), mecze do ${e.do}, dalej gra ${e.awans}` : `grupy po ${e.po}, awansuje ${e.awans}`) : e.rundy.map(r => esc(r.n) + ' (' + ((r.do || 1) > 1 ? 'do ' + r.do : 'jeden frejm') + ')').join(', ') + '; losowanie przed każdą rundą'}</td></tr>`).join('');
  return `<h3>${esc(x.rangaN)} · ${kiedy(x.tydz)}${x.miasto ? ' · ' + esc(x.miasto) : ''}</h3><p class="kbig" style="font-size:24px">${esc(x.n)}</p>
   <div class="krow" style="margin:8px 0">${x.zw ? `<span class="ktag g">zwycięzca ${kw(x.zw)}</span>` : ''}${x.pula ? `<span class="ktag g">pula ${kw(x.pula)}</span>` : ''}${rankTags(t)}${c.dysc === 'bilard' ? `<span class="ktag">${t.lam === 'alt' ? 'rozbicie na zmianę' : 'rozbija zwycięzca partii'}</span>` : ''}${x.gra ? `<span class="ktag g">${graN(x.gra)}</span>` : ''}${t.awans ? '<span class="ktag">nagrodą jest karta zawodowca</span>' : ''}</div>
   <p class="kmut" style="margin-bottom:6px">${esc(ktoGra(t))}</p><table class="ktab wrap">${fmt}</table>
   ${fut ? `<p class="kmut" style="margin-top:10px">${x.moge ? `Koszt startu: ${kw(x.koszt)}${x.wpisowe ? ' (w tym wpisowe ' + kw(x.wpisowe) + ')' : ''}.` : 'Nie masz prawa startu w tym turnieju.'}</p>${x.moge ? `<div class="krow"><button class="kbtn ${x.zgl ? '' : 'pri'}" data-a="zgl" data-ev="${evid}" data-v="${x.zgl ? 0 : 1}">${x.zgl ? 'Zrezygnuj ze startu' : 'Zgłoś się'}</button></div>` : ''}` : ''}
   ${dr ? bracket(dr) : ''}<div class="krow" style="margin-top:12px"><button class="kbtn pri" data-a="mx">Zamknij</button></div>`;
}
function bracket(dr) {
  const nm = (g, w, s) => `<div class="${g && g.ja ? 'me' : ''} ${g && w === g.id ? 'w' : ''}"><span>${g ? esc(g.n) : 'wolny los'}</span><b>${s}</b></div>`;
  return `<h3 style="margin-top:14px">Wyniki${dr.zw ? ' · zwycięzca: ' + esc(dr.zw.n) : ''}${dr.hb >= 100 ? ' · najwyższy brejk ' + dr.hb + (dr.hbKto ? ' (' + esc(dr.hbKto) + ')' : '') : ''}</h3>
   ${dr.tabele.map(tb => `<div style="overflow:auto;margin-bottom:8px"><b>${esc(tb.n)}</b><div class="kbr" style="margin-top:6px">${tb.g.map((g, i) => `<div class="col"><h4>Grupa ${i + 1}</h4><table class="ktab">${g.map(r => `<tr class="${r.g.ja ? 'me' : ''}"><td>${esc(r.g.n)}</td><td class="r">${r.pkt} pkt</td><td class="r">${r.fw}:${r.fp}</td></tr>`).join('')}</table></div>`).join('')}</div></div>`).join('')}
   <div class="kbr">${dr.kroki.map(k => `<div class="col"><h4>${esc(k.n)}</h4>${k.m.map(m => `<div class="km">${nm(m.a, m.w, m.ok ? m.wa : '')}${nm(m.b, m.w, m.ok ? m.wb : '')}</div>`).join('')}${k.ile > k.m.length ? `<p class="kmut" style="font-size:12px">i ${k.ile - k.m.length} innych meczów</p>` : ''}</div>`).join('')}</div>`;
}
const cueBar = w => `<div class="kcue" style="background:linear-gradient(90deg,${w.butt} 0 22%,${w.ring} 22% 24%,${w.wrap} 24% 42%,${w.ring} 42% 44%,${w.shaft} 44% 97%,#e9e2d0 97% 98.5%,#3a5f9a 98.5%)"></div>`;
function shop() {
  const kat = S.katalog(c), CN = { kontrola: 'Pewność ręki', rotacja: 'Rotacja', celnosc: 'Celność z rotacją boczną', moc: 'Moc' };
  const item = (x, typ) => `<div class="kc kit"><div class="nm">${esc(x.n)} ${x.wybrany ? '<span class="ktag g">w użyciu</span>' : x.mam ? '<span class="ktag">masz</span>' : ''}</div><div class="pr">${x.c ? kw(x.c) : ''}</div>${x.w ? cueBar(x.w) : ''}<p>${esc(x.o)}</p>
    ${x.cechy ? `<div style="grid-column:1/3">${Object.keys(CN).map(k => `<div class="kbar"><span>${CN[k]}</span><i><b style="width:${x.cechy[k]}%"></b></i><span>${x.cechy[k]}</span></div>`).join('')}</div>` : ''}
    <div class="act"><span></span>${x.mam ? (x.wybrany ? (typ === 'kij' ? '' : `<button class="kbtn sm" data-a="use" data-t="${typ === 'akc' ? x.gr : typ}" data-id="">Zdejmij</button>`) : `<button class="kbtn sm pri" data-a="use" data-t="${typ === 'akc' ? x.gr : typ}" data-id="${x.id}">Użyj</button>`) : `<button class="kbtn sm ${x.stac ? 'pri' : ''}" data-a="buy" data-id="${x.id}" ${x.stac ? '' : 'disabled'}>${x.stac ? 'Kup' : 'Za drogie'}</button>`}</div></div>`;
  return `<div class="kc"><h3>Kije do gry</h3><p class="kmut">Każdy kij inaczej zachowuje się na stole: pewność ręki zmniejsza losowy rozrzut, celność zmniejsza zbaczanie białej przy rotacji bocznej, rotacja pozwala uderzać dalej od środka bili, moc dodaje prędkości.</p></div><div class="kg">${kat.kije.map(x => item(x, 'kij')).join('')}</div>
   ${kat.rozb.length ? `<div class="kc"><h3>Kije do rozbicia</h3><p class="kmut">Używane same przy rozbiciu.</p></div><div class="kg">${kat.rozb.map(x => item(x, 'rozb')).join('')}</div>` : ''}
   <div class="kc"><h3>Akcesoria</h3></div><div class="kg">${kat.akc.map(x => item(x, 'akc')).join('')}</div>`;
}
function club() {
  const k = S.klub(c), has = id => k.rzeczy.includes(id), n = k.stoly;
  const tb = []; for (let i = 0; i < 12; i++) { const x = 40 + (i % 4) * 92, y = 46 + Math.floor(i / 4) * 62, on = i < n; tb.push(`<g opacity="${on ? 1 : .14}"><rect x="${x}" y="${y}" width="64" height="34" rx="5" fill="#3a2416"/><rect x="${x + 5}" y="${y + 5}" width="54" height="24" rx="2" fill="${on ? (i === 0 ? '#1f6fc0' : '#1d7a4c') : '#444'}"/></g>`); }
  const plan = `<svg viewBox="0 0 520 250" style="width:100%;max-width:640px;margin:0 auto;display:block;border-radius:12px;background:#17120f" role="img" aria-label="Plan twojego klubu"><rect x="8" y="8" width="504" height="234" rx="10" fill="${k.jest ? '#241b15' : '#15110e'}" stroke="rgba(214,178,94,.35)" stroke-width="2"/>
    ${k.jest ? tb.join('') : '<text x="260" y="130" text-anchor="middle" fill="#8f8a80" font-size="15">Tu stanie twój klub</text>'}
    ${has('bar') ? '<rect x="418" y="40" width="34" height="150" rx="6" fill="#5a3a22"/><text x="435" y="120" text-anchor="middle" fill="#f0d691" font-size="11" font-weight="700" transform="rotate(90 435 120)">BAR</text>' : ''}
    ${has('vip') ? '<rect x="462" y="40" width="40" height="70" rx="6" fill="#33203f" stroke="#c58af0"/><text x="482" y="79" text-anchor="middle" fill="#e2c9f5" font-size="10" font-weight="700">VIP</text>' : ''}
    ${has('akademia') ? '<rect x="462" y="120" width="40" height="70" rx="6" fill="#1d3a2c" stroke="#63c58a"/><text x="482" y="159" text-anchor="middle" fill="#bfe8d0" font-size="8" font-weight="700">JUNIORZY</text>' : ''}
    ${has('lampy') && k.jest ? tb.map((_, i) => i < n ? `<ellipse cx="${72 + (i % 4) * 92}" cy="${63 + Math.floor(i / 4) * 62}" rx="44" ry="26" fill="rgba(255,240,200,.09)"/>` : '').join('') : ''}
    ${has('arena') ? '<rect x="40" y="200" width="340" height="30" rx="6" fill="#3a1414" stroke="#e0524a"/><text x="210" y="220" text-anchor="middle" fill="#ffd0cb" font-size="11" font-weight="700">ARENA POKAZOWA</text>' : ''}
    ${has('neon') ? `<text x="260" y="32" text-anchor="middle" fill="#ff9d5a" font-size="15" font-weight="800" style="filter:drop-shadow(0 0 5px #ff7a2a)">${esc(k.nazwa || 'Klub ' + c.nazwa)}</text>` : ''}</svg>`;
  return `<div class="kc"><h3>Twój klub</h3>${plan}<div class="krow" style="margin-top:10px;justify-content:space-between"><span>${k.jest ? `Stoły: <b>${n}</b> · dochód <b class="kpos">${kw(k.dochod)}</b> na tydzień` : 'Klub to wydatek, który wraca: co tydzień przynosi dochód, większy, gdy wygrywasz turnieje.'}</span></div>
    ${k.jest ? `<div class="krow" style="margin-top:10px"><input class="kin" id="kkN" maxlength="28" placeholder="Nazwa klubu" value="${esc(k.nazwa)}" style="flex:1 1 180px" aria-label="Nazwa klubu"><button class="kbtn sm" data-a="kname">Zapisz nazwę</button></div>` : ''}</div>
   <div class="kg">${k.lista.map(x => `<div class="kc kit"><div class="nm">${esc(x.n)} ${x.mam ? `<span class="ktag">${x.max > 1 ? x.mam + ' z ' + x.max : 'masz'}</span>` : ''}</div><div class="pr">${kw(x.c)}</div><p>${esc(x.o)} Dochód: +${kw(x.d)} na tydzień.</p><div class="act"><span class="kmut" style="font-size:12px">${x.brak ? 'Najpierw: ' + esc(x.brak) : ''}</span>${x.wolne ? `<button class="kbtn sm ${x.stac ? 'pri' : ''}" data-a="kbuy" data-id="${x.id}" ${x.stac ? '' : 'disabled'}>${x.stac ? 'Kup' : 'Za drogie'}</button>` : ''}</div></div>`).join('')}</div>`;
}
function fin() {
  const s = c.stat, T = c.trofea;
  return `<div class="kg"><div class="kc"><h3>Bilans kariery</h3><table class="ktab"><tr><td>Konto</td><td class="r"><b>${kw(c.kasa)}</b></td></tr><tr><td>Nagrody</td><td class="r kpos">${kw(s.zarobek)}</td></tr><tr><td>Wydatki</td><td class="r kneg">${kw(-s.wydatki)}</td></tr></table></div>
   <div class="kc"><h3>Statystyki</h3><table class="ktab"><tr><td>Mecze</td><td class="r">${s.wygrane} wygranych z ${s.mecze}</td></tr><tr><td>Partie</td><td class="r">${s.wf} wygranych z ${s.frejmy}</td></tr>${c.dysc === 'snooker' ? `<tr><td>Najwyższy brejk</td><td class="r">${s.brejk || '–'}</td></tr><tr><td>Brejki 100+ / 50+</td><td class="r">${s.setki} / ${s.p50}</td></tr>` : ''}<tr><td>Tytuły</td><td class="r">${s.tytuly}</td></tr></table></div></div>
   <div class="kc"><h3>Gablota</h3>${T.length ? T.map(t => `<span class="ktag g" style="margin:0 6px 6px 0">★ ${esc(t.n)} ${K.etykieta(c, t.sz)}</span>`).join('') : '<p class="kmut">Pierwsze trofeum jeszcze przed tobą.</p>'}</div>
   <div class="kc" style="overflow:auto"><h3>Ostatnie operacje</h3><table class="ktab">${c.ksiega.slice(0, 40).map(k => `<tr><td class="kmut">${K.etykieta(c, k.sz)} · tydz. ${k.tydz}</td><td style="white-space:normal">${esc(k.o)}</td><td class="r ${k.k < 0 ? 'kneg' : 'kpos'}">${kw(k.k)}</td></tr>`).join('') || '<tr><td class="kmut">Brak operacji.</td></tr>'}</table></div>`;
}
function set() {
  const T = K.tour(c);
  return `<div class="kc"><h3>Długość meczów według rangi turnieju</h3>${T.rangi.map(r => `<div style="margin:10px 0 4px;font-weight:700">${esc(r.n)}</div><div class="seg" data-dy="${r.id}">${DYST.map(d => `<button data-v="${d[0]}" class="${c.ust.dyst[r.id] === d[0] ? 'sel' : ''}">${d[1]}</button>`).join('')}</div>`).join('')}
    <h3 style="margin-top:14px">Pewność ręki</h3><div class="seg" data-rk="1">${[[0, 'Wyłączona'], [.6, 'Lekka'], [1, 'Pełna']].map(d => `<button data-v="${d[0]}" class="${c.ust.reka === d[0] ? 'sel' : ''}">${d[1]}</button>`).join('')}</div>
    <p class="kmut" style="margin-top:12px;font-size:12.5px">Zmiana dystansu działa od następnego meczu. Mecze pozostałych zawodników zawsze liczą się na pełnym dystansie.</p></div>`;
}

// ---------- zdarzenia kariery ----------
function show(e) {
  if (!e) return; zd = e;
  if (e.typ === 'turniej') modal = `<h3>${esc(e.turniej)}</h3><p class="kbig">${e.zwJa ? 'Zwycięstwo!' : e.karta ? 'Karta zawodowca!' : 'Koniec turnieju'}</p><p class="kmut">${e.zwJa ? 'Trofeum trafia do gabloty.' : (e.runda && e.runda !== 'Awans' && !e.karta ? 'Twój turniej kończy się na etapie: <b style="color:var(--ink)">' + esc(e.runda.toLowerCase()) + '</b>. ' : '') + (e.zw ? 'Turniej wygrywa ' + esc(e.zw) + '.' : '')}${e.karta ? ' Od teraz grasz w tourze zawodowym.' : ''}</p><div class="krow" style="margin:10px 0">${e.kasa ? `<span class="ktag">nagroda ${kw(e.kasa)}</span>` : ''}${K.listy(c).filter(l => l.kr).length > 1 ? K.listy(c).filter(l => l.kr && moja(l.id)).map(l => `<span class="ktag g">${esc(l.kr)}: ${moja(l.id).poz}.</span>`).join('') : e.poz && (c.pro || !K.tour(c).karty) ? `<span class="ktag g">ranking: ${e.poz}.</span>` : ''}</div><div class="krow"><button class="kbtn" data-a="evd" data-ev="${e.ev}">Wyniki turnieju</button><button class="kbtn pri" data-a="mx">Dalej</button></div>`;
  else if (e.typ === 'etap') modal = `<h3>${esc(e.turniej)}</h3><p class="kbig">${e.awans ? 'Awans' : 'Koniec etapu'}</p><p class="kmut">${esc(e.etap)} za tobą.${e.awans && e.nast ? ' Przed tobą: ' + esc(e.nast) + '. Do tego czasu kalendarz biegnie dalej.' : ''}</p><div class="krow" style="margin-top:10px"><button class="kbtn pri" data-a="mx">Dalej</button></div>`;
  else if (e.typ === 'sezon') modal = `<h3>Koniec sezonu ${esc(e.etykieta)}</h3><p class="kbig">${e.poz && moja(K.listy(c)[0].id) ? e.poz + '. miejsce' : 'Sezon zakończony'}</p><div class="krow" style="margin:8px 0">${K.listy(c).filter(l => l.kr).map(l => { const r = moja(l.id); return `<span class="ktag g">${esc(l.kr)}: ${r ? r.poz + '.' : 'bez dorobku'}</span>`; }).join('')}<span class="ktag">starty: ${c.wyniki.filter(w => w.sz === e.sezon).length}</span><span class="ktag">nagrody: ${kw(c.wyniki.filter(w => w.sz === e.sezon).reduce((a, w) => a + (w.kasa || 0), 0))}</span><span class="ktag ${c.kasa < 0 ? 'r' : 'g'}">konto: ${kw(c.kasa)}</span></div><p class="kmut">${e.status === 1 ? 'Zdobywasz status ' + esc(K.tour(c).status.nazwa) + '.' : e.spadek ? (K.tour(c).status ? 'Tracisz status ' + esc(K.tour(c).status.nazwa) + '.' : 'Tracisz kartę zawodowca. Wracasz przez kwalifikacje.') : ''}${e.awans.length ? ' Nowi zawodowcy: ' + e.awans.slice(0, 8).map(esc).join(', ') + '.' : ''}${e.spadli.length ? ' Z touru odpadają: ' + e.spadli.slice(0, 8).map(esc).join(', ') + (e.spadli.length > 8 ? ' i inni.' : '.') : ''}</p><div class="krow" style="margin-top:10px"><button class="kbtn pri" data-a="mx">Nowy sezon</button></div>`;
  else modal = null;
}
function advance() { let e; try { e = K.krok(c); } catch (x) { console.error(x); msg = 'Błąd kariery: ' + x.message; return; } save(); tab = 'hub'; show(e); draw(); }
function play() {
  const o = K.opis(c); if (!o) return; if (!window.Gra || !window.Gra.mecz) { modal = '<h3>Mecz</h3><p>Ta wersja gry nie ma jeszcze trybu meczowego.</p><div class="krow"><button class="kbtn pri" data-a="mx">Zamknij</button></div>'; return draw(); }
  root.classList.add('hide');
  window.Gra.mecz({ opis: o, efekty: x => S ? S.efekty(c, x) : null, naSpec: S ? S.naSpec : null, rozrzut: S ? S.rozrzut : null, nazwa: c.nazwa,
    postep(ja, on, stan) { K.postep(c, ja, on, stan); save(); },
    koniec(res) { root.classList.remove('hide'); if (res) { K.wynik(c, res); advance(); } else { save(); draw(); } } });
}
root.addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-tab],[data-g],[data-ev],.seg button'); if (!b) return; const a = b.dataset.a; msg = '';
  if (wiz && $('kwN')) wiz.nazwa = $('kwN').value; // wpisane imię nie może zniknąć przy zmianie ustawień w kreatorze
  if (b.dataset.tab) { tab = b.dataset.tab; modal = null; return draw(); }
  if (b.parentElement && b.parentElement.classList.contains('seg')) { const p = b.parentElement, v = +b.dataset.v, tgt = wiz || c.ust; if (p.dataset.dy) (wiz ? wiz.dyst : c.ust.dyst)[p.dataset.dy] = v; else if (p.dataset.rk) tgt.reka = v; save(); return draw(); }
  if (a === 'close') { root.classList.add('hide'); return; }
  if (a === 'exit') { save(); c = null; modal = null; return draw(); }
  if (a === 'new') { const T = window.KarieraDane[b.dataset.d]; wiz = { dysc: b.dataset.d, nazwa: '', reka: .6, dyst: Object.fromEntries(T.rangi.map(r => [r.id, r.dyst == null ? .5 : r.dyst])) }; return draw(); }
  if (a === 'wizx') { wiz = null; return draw(); }
  if (a === 'wizgo') { const n = ($('kwN').value || '').trim() || 'Gracz'; c = K.nowa({ dysc: wiz.dysc, nazwa: n, dyst: wiz.dyst, reka: wiz.reka }); wiz = null; tab = 'hub'; save(); return draw(); }
  if (a === 'load') { c = K.wczytaj(b.dataset.id); if (!c) msg = 'Nie udało się wczytać tej kariery.'; tab = 'hub'; modal = null; return draw(); }
  if (a === 'del') { if (b.dataset.sure) { K.usun(b.dataset.id); return draw(); } b.dataset.sure = 1; b.textContent = 'Na pewno usunąć?'; b.classList.add('pri'); return; }
  if (a === 'mx') { modal = null; return draw(); }
  if (a === 'next') return advance();
  if (a === 'nextq') { modal = '<h3>Brak zgłoszeń</h3><p>Nie jesteś zgłoszony do żadnego turnieju. Bez zgłoszeń kalendarz przejdzie do końca sezonu bez Twojego udziału.</p><div class="krow" style="margin-top:12px"><button class="kbtn pri" data-tab="path">Plan startów</button><button class="kbtn" data-a="next">Przejdź dalej mimo to</button></div>'; return draw(); }
  if (a === 'zglq') { const out = K.zglos(c, b.dataset.ev, b.dataset.v === '1'); if (out.length) msg = 'Ten sam tydzień: wycofano zgłoszenie z turnieju ' + out.map(nazwaT).join(', ') + '.'; save(); return draw(); }
  if (a === 'plan') { const p = b.dataset.p, T = K.tour(c), k = turnieje().filter(x => x.stan === 'przed' && x.moge), reg = id => (T.turnieje.find(t => t.id === id) || {}).reg, dom = Object.entries(T.koszty || {}).sort((x, y) => x[1] - y[1])[0][0], niska = T.rangi[0].id;
    for (const x of k) if (x.otw) K.zglos(c, x.ev, false);
    if (p !== 'zero') for (const x of k.filter(x => p === 'pop' ? (c.zglPop || {})[x.ev] === 1 : p === 'all' || reg(x.ev) === dom || (p === 'maj' && x.ranga !== niska)).sort((x, y) => x.pula - y.pula)) K.zglos(c, x.ev, true);
    const z = turnieje().filter(x => x.stan === 'przed' && x.moge && x.zgl); msg = p === 'zero' ? 'Zgłoszenia do turniejów otwartych wycofane.' : `Zgłoszenia: ${z.length}. Tam, gdzie terminy się pokrywały, został turniej z większą pulą.`; save(); return draw(); }
  if (a === 'play') return play();
  if (a === 'sim') { K.symuluj(c, ocenaGracza()); return advance(); }
  if (a === 'rl') { rlist = b.dataset.id; rrok = false; return draw(); }
  if (a === 'rr') { rrok = !rrok; return draw(); }
  if (a === 'zgl') { const out = K.zglos(c, b.dataset.ev, b.dataset.v === '1'); save(); modal = evCard(b.dataset.ev) + (out.length ? `<p style="margin-top:8px;color:var(--gold2)">Ten sam tydzień: wycofano zgłoszenie z turnieju ${out.map(nazwaT).map(esc).join(', ')}.</p>` : ''); return draw(); }
  if (a === 'evd') { modal = evCard(b.dataset.ev); return draw(); }
  if (a === 'buy') { const r = S.kup(c, b.dataset.id); if (!r.ok) msg = r.powod; save(); return draw(); }
  if (a === 'use') { S.wybierz(c, b.dataset.t, b.dataset.id || null); save(); return draw(); }
  if (a === 'kbuy') { S.kupKlub(c, b.dataset.id); save(); return draw(); }
  if (a === 'kname') { S.nazwijKlub(c, $('kkN').value); save(); return draw(); }
  if (b.dataset.g) { modal = playerCard(+b.dataset.g); return draw(); }
  if (b.dataset.ev) { modal = evCard(b.dataset.ev); return draw(); }
});
// ocena do automatycznego rozgrywania: z dotychczasowych wyników gracza przy stole
function ocenaGracza() { const s = c.stat; return s.frejmy < 6 ? 68 : Math.max(45, Math.min(92, 50 + (s.wf / s.frejmy) * 40)); }
addEventListener('resize', () => { if (c && !root.classList.contains('hide')) pathDraw(); });
window.KarieraUI = { open() { root.classList.remove('hide'); draw(); }, close() { root.classList.add('hide'); }, get kariera() { return c; }, draw, _: { advance, show } };
const mb = $('mKar'); if (mb) mb.onclick = () => window.KarieraUI.open();
})();
