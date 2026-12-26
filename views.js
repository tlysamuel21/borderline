// Map views: ways to color the world, their legends, and rankings of countries.
// A view measures something for every country (f), and some also for every cell (fill). The map, the legend, the ranking and
// the place card all read the same page of numbers, made fresh about twice a second, so they can never disagree.
{
'use strict';
const { $, esc, put, money, num, kay, ppl, pct, sgn, flag, ico } = UI, { Game, GOVS, LANDS, COST, YEAR, MODES, LOG, LAB, clamp } = Sim;
const KEY = 'borderline-view', YOU = '#f8f0db', EMPTY = '#cfcfc4', EVERY = 420, NOTE = 900; // EVERY: ms between fresh numbers, NOTE: between fresh numbers written on the map
let g = null, K = 0, N = 0, who = -1; // who: whose view of the world this is. The player, or the chosen country when only watching

// ---------- colors ----------
// Checked for color-blind eyes: values a quarter of the scale apart always differ clearly, and lightness runs one way or peaks in the middle.
const RAMP = {
  friend: [[0, '#ae2f29'], [.28, '#df6d38'], [.42, '#eda82a'], [.5, '#f9e87a'], [.58, '#bfe092'], [.71, '#67bf93'], [1, '#2f8ccb']],
  danger: [[0, '#e6e8da'], [.25, '#f7dc78'], [.5, '#f0983a'], [.75, '#d9482b'], [1, '#a3152c']],
  gdp: [[0, '#fbf4d9'], [.25, '#f8dc86'], [.5, '#efb33f'], [.75, '#d47f22'], [1, '#a05316']],
  pc: [[0, '#f4f6dc'], [.25, '#cfe5a0'], [.5, '#8fc977'], [.75, '#4aa65f'], [1, '#22804c']],
  growth: [[0, '#9f3392'], [.25, '#e08fcb'], [.45, '#fbe4f2'], [.5, '#f7f5ed'], [.55, '#e9f3ce'], [.75, '#97bd55'], [1, '#3b8433']],
  wealth: [[0, '#f7f2dd'], [.25, '#f9dd7e'], [.5, '#f2a23e'], [.75, '#d8582e'], [1, '#98264a']],
  army: [[0, '#f8ece2'], [.25, '#f4c4a5'], [.5, '#ea8c68'], [.75, '#d25039'], [1, '#a5222b']],
  tech: [[0, '#f0eef8'], [.25, '#cdc6ec'], [.5, '#a596dd'], [.75, '#8067c8'], [1, '#6145ac']],
  stab: [[0, '#ab2a1c'], [.34, '#e97f1e'], [.55, '#f7d98a'], [.68, '#eef0dc'], [.76, '#a9d3e6'], [.84, '#5f9fd0'], [1, '#2c62a0']], // most countries are between 65 and 85, so that part has the finest steps
  people: [[0, '#f6f0e3'], [.25, '#f2cbc8'], [.5, '#e193b2'], [.75, '#b85da6'], [1, '#7d3b9c']],
  loyal: [[0, '#9d1b2b'], [.45, '#e0603a'], [.5, '#f0a040'], [1, '#e3e6d3']],
  supply: [[0, '#a62928'], [.35, '#de7420'], [.6, '#f2e09a'], [1, '#4593d0']],
  fuel: [[0, '#a3271f'], [.25, '#e3884a'], [.5, '#f5ecc9'], [.75, '#8cc3a0'], [1, '#2c7a63']] };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), css = c => `rgb(${c.join()})`;
const table = R => R.t ??= Array.from({ length: 257 }, (_, q) => { const v = q / 256; let n = 1; while (n < R.length - 1 && R[n][0] < v) n++; const [a, x] = R[n - 1], [b, y] = R[n], t = clamp((v - a) / (b - a), 0, 1), p = hex(x), r = hex(y); return p.map((c, i) => Math.round(c + (r[i] - c) * t)); });
const grad = R => `linear-gradient(90deg,${R.map(([v, c]) => `${c} ${Math.round(v * 100)}%`).join()})`, bands = l => `linear-gradient(90deg,${l.map((c, i) => `${c} ${Math.round(i / l.length * 100)}% ${Math.round((i + 1) / l.length * 100)}%`).join()})`;

// ---------- signs for natural resources: one drawing for the map, the legend and the card ----------
const SIGN = {
  oil: ['Oil', '#2c323b', 'M12 2.500c4.200 5.700 6.500 9 6.500 12.300a6.500 6.500 0 01-13 0C5.500 11.500 7.800 8.200 12 2.500z'], gas: ['Gas', '#2f79c4', 'M12.500 2c.6 4 5.700 5.700 5.700 11.500A6.200 6.200 0 0112 20.500a6.200 6.200 0 01-6.200-6.800c.2-2.400 1.700-3.600 2.300-5.400 1.200.8 1.800 1.900 2 3.200C11.700 9.600 13 6.600 12.500 2z'],
  metal: ['Metals', '#8c5a3a', 'M8.300 5.500h7.400l1.800 5.700h-11zM3.600 12.700h7l1.700 5.800H1.800zM13.400 12.700h7l1.800 5.800H11.700z'], rare: ['Rare minerals', '#7b4bb3', 'M12 2l4.200 5.200v9.600L12 22l-4.200-5.200V7.200zM4.400 9.300l2.200 2.300v7.200L2.800 16zM19.600 9.300l-2.200 2.300v7.200l3.800-2.800z'],
  gold: ['Gold and gems', '#c08a12', 'M7.200 4.500h9.600l4.400 5.700L12 20.500 2.800 10.200z'], farm: ['Farmland', '#5b9238', 'M11.200 22v-9h1.600v9zM12 2c2 1.700 2 4.600 0 6.300-2-1.700-2-4.600 0-6.300zM6.200 6.500c2.900-.1 5 1.600 5.300 4.500-2.900.1-5-1.600-5.300-4.500zM17.800 6.500c-2.900-.1-5 1.600-5.300 4.500 2.900.1 5-1.600 5.300-4.500zM6.200 12.200c2.900-.1 5 1.600 5.300 4.500-2.900.1-5-1.600-5.300-4.500zM17.800 12.200c-2.900-.1-5 1.600-5.300 4.500 2.900.1 5-1.600 5.300-4.500z'] };
const svg = d => `<svg class="sg" viewBox="-3 -3 30 30" aria-hidden="true">${d}</svg>`, sign = k => svg(`<circle cx="12" cy="12" r="15" fill="${SIGN[k][1]}"/><path fill="#fff" d="${SIGN[k][2]}"/>`);
UI.sign = sign; const GATE = 'M12 0l12 12-12 12L0 12z';
const ART = new Map(), badge = (k, r, own) => { // the same sign as a small picture for the map. Yours have an ivory ring
  const d = UI.view.d || 1, id = k + r + own + d, [, fill, art] = k[0] === '@' ? [0, ...UI.KIND[k.slice(1)]] : SIGN[k]; /* @tech: the speciality of a city, see plan.js */ let s = ART.get(id); if (s) return s; const m = r + 4; s = document.createElement('canvas'); s.width = s.height = Math.ceil(m * 2 * d); const c = s.getContext('2d'); c.scale(d, d); c.translate(m, m); c.save(); c.shadowColor = 'rgba(0,14,22,.55)'; c.shadowBlur = 3 * d; c.shadowOffsetY = d; c.beginPath(); c.arc(0, 0, r + 1.2, 0, 7); c.fillStyle = own ? YOU : '#fff'; c.fill(); c.restore();
  c.beginPath(); c.arc(0, 0, r - .3, 0, 7); c.fillStyle = fill; c.fill(); c.scale(r / 16, r / 16); c.translate(-12, -12); c.fillStyle = '#fff'; c.fill(new Path2D(art)); s.m = m; ART.set(id, s); return s; };

// ---------- small helpers ----------
const live = c => c.alive && !c.fallen, war = (a, b) => g.war[a * K + b] > 0, ally = (a, b) => g.ally[a * K + b] > 0, rel = k => g.rel[k * K + who], name = k => g.c[k].name, C = k => g.map.C[k];
const cont = k => { const c = C(k); return /America/.test(c.cont) ? 'Americas' : /^Seven/.test(c.cont) ? /Asia/.test(c.reg) ? 'Asia' : 'Africa' : c.cont; };
const you = (a, b) => g.me >= 0 ? a : b; // the player is "you", a watched country goes by its name
const the = k => /^(United|Neth|Phil|Baham|Mald|Comor|Domin|Centr)|Islands$| (Union|League|Federation|Pact)$/.test(name(k)) ? 'the ' + name(k) : name(k); // its name in a sentence
const chosen = () => UI.sel >= 0 ? UI.sel : UI.cur ? g.ctl[UI.cur.i] : -1; // the country that is open or was tapped on the map
const two = v => { const p = 10 ** (Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; }; // two figures are enough on a scale
const usd = v => v >= 1e6 ? '$' + +(v / 1e6).toPrecision(v < 1e7 ? 2 : 3) + 'M' : v >= 1e3 ? '$' + Math.round(v / 1e3) + 'K' : '$' + Math.round(v), few = v => v >= 10 ? Math.round(v).toLocaleString('en-US') : v >= 1 ? v.toFixed(1) : 'under 1';
// Real square km of each cell. map.area serves to share out people and is too small in the far north, so it is put right for the projection.
// City states and small islands are drawn larger than life: here are their real square km, for Singapore, Bahrain, Malta, the Maldives, Andorra, Mauritius and the Comoros. Hong Kong has its own in sim.js
const REAL = { 19345: 745, 15696: 778, 13677: 315, 18933: 100, 19042: 200, 12113: 468, 21711: 2096, 20731: 1148, 20821: 713 };
const size = () => g.map.km2 ??= Float32Array.from(g.map.area, (a, i) => { if (REAL[i]) return REAL[i]; const l = g.map.lat[i] * Math.PI / 180; return a / Math.cos(l) / (1.0148 + 1.15925 * l ** 4 - 1.01493 * l ** 6 + .21654 * l ** 8); });
// The rules thin out people and money towards the north in three steps, at 54, 60 and 66 degrees. On the map these would be straight lines, so for the colors
// the steps become a slope: two factors for each cell, and every country keeps its sums. If the numbers do not follow these steps, nothing is changed.
const slope = () => { const m = UI.view.map; if (m.slope) return m.slope; const { pop, gdp0, home, lat, area, terr, C } = m, step = l => l > 66 ? .01 : l > 60 ? .12 : l > 54 ? .5 : 1, soft = l => clamp((69 - l) / 17, .1, 1) ** 2.2, w = Float64Array.from(area, (a, i) => a * [1, .35, .08][terr[i]]), A = new Float64Array(C.length), B = new Float64Array(C.length), p = new Float32Array(N).fill(1), q = new Float32Array(N).fill(1); let fits = !!terr;
  for (let i = 0; i < N; i++) { A[home[i]] += w[i] * step(lat[i]); B[home[i]] += w[i] * soft(lat[i]); }
  for (let i = 0; i < N && fits; i++) { const h = home[i], a = w[i] * step(lat[i]) / A[h], d = w[i] * soft(lat[i]) / B[h] - a; if (pop[i] < C[h].pop * .45 * a * .99) fits = false; p[i] = 1 + C[h].pop * .45 * d / pop[i]; q[i] = 1 + C[h].gdp * .25 * d / gdp0[i]; } // these shares are spread evenly over the land, the rest is in the cities
  if (!fits) { p.fill(1); q.fill(1); } return m.slope = { p, q }; };
let held = { t: -1 }; const area = k => { // square km each country holds now
  if (held.t !== g.t || held.g !== g) { const a = size(), v = new Float64Array(K); for (let i = 0; i < N; i++) v[g.ctl[i]] += a[i]; held = { t: g.t, g, v }; } return Math.max(1, held.v[k]); };
let coast = { t: -999 }; function shores() { // km over sea from each country to who. Renewed once a year, or when the land of who has changed
  const big = Math.round(Math.log(area(who)) * 20); if (coast.g === g && coast.who === who && coast.big === big && g.t - coast.t < YEAR) return coast.km; const { X, lat, W } = g.map, U = g.map.unit ??= (() => { const u = new Float32Array(3 * N); for (let i = 0; i < N; i++) { const a = lat[i] * Math.PI / 180, b = X[i] / W * 2 * Math.PI, c = Math.cos(a); u[3 * i] = c * Math.cos(b); u[3 * i + 1] = c * Math.sin(b); u[3 * i + 2] = Math.sin(a); } return u; })();
  const thin = (l, n) => { const o = []; for (let i = 0, s = Math.max(1, l.length / n); i < l.length; i += s) o.push(l[Math.floor(i)] * 3); return o; }, mine = thin(g.shore(who), 90), km = new Float32Array(K).fill(1e9);
  for (let k = 0; k < K; k++) if (k !== who) { let m = -1; for (const j of thin(g.shore(k), 50)) for (const i of mine) { const d = U[i] * U[j] + U[i + 1] * U[j + 1] + U[i + 2] * U[j + 2]; if (d > m) m = d; } if (m > -1) km[k] = 6371 * Math.acos(Math.min(1, m)); }
  coast = { g, who, big, t: g.t, km }; return km; }

// ---------- friends: what country k thinks of who, and why ----------
let took = null; function grabs() { took = new Float32Array(K); const { home } = g.map; for (let i = 0; i < N; i++) if (home[i] !== who && g.own[i] === who && g.ctl[i] === who) took[home[i]] += g.pop[i]; } // people on land that who took for good, by old owner
function why(k) { // short reasons, all read from the state of the game, the weightiest first
  if (!took) grabs(); const o = [], A = g.c[who], B = g.c[k], ab = who * K + k, ba = k * K + who, v = g.rel[ba], b = g.base[ba], I = g.me >= 0, foe = A.enemies.find(e => ally(k, e)), pal = A.enemies.find(e => war(k, e)), pact = ally(k, who);
  if (B.lord === who) o.push(you('your puppet state', 'puppet state')); else if (A.lord === k) o.push(you('your ruler', 'their ruler')); else if (pact) o.push('ally'); if (war(k, who)) o.push(you('at war with you', 'at war'));
  if (g.took[ba] > .005) o.push(you('holds your land', 'holds their land')); if (g.took[ab] > .005) o.push(you('you hold their land', 'lost land to them')); else if (took[k] > .05) o.push(you('you took their land', 'lost land to them'));
  if (g.sanc[ba]) o.push(you('sanctions on you', 'sanctions on them')); if (g.sanc[ab]) o.push(you('you sanction them', 'under sanctions')); if (foe != null) o.push(`friend of ${the(foe)}`); if (pal != null) o.push(`fights ${the(pal)} too`);
  const fd = g.feud?.[who < k ? ab : ba]; if (fd && g.t - fd[0] < 4 * YEAR && !war(k, who)) o.push(`quarrel over ${fd[1]}`);
  if (v < b - 3) { const d = (g.deeds || []).findLast(d => d[1] === who && g.t - d[0] < 5 * YEAR && d[2] !== k); if (d) o.push(`${you('you', 'they')} invaded ${g.touch[k * K + d[2]] ? 'a neighbor' : the(d[2])}`); }
  if (A.trade === 'open' && B.trade === 'open' && v > 5 && v * B.gdp / g.world > .3 && !war(k, who)) o.push('trade partner'); if (v > b + 6 && !pact) o.push('warmer lately');
  if (o.length < 2) { if (b < -24) o.push('old rival'); else if (b > 30 && !pact) o.push('old friend'); } if (o.length < 2 && !pact) { if (g.touch[ab]) o.push('neighbor'); else if (C(k).reg === C(who).reg) o.push('same region'); }
  if (!o.length) o.push(v > 12 ? you('likes you', 'likes them') : v < -12 ? you('dislikes you', 'dislikes them') : 'no strong feelings'); return o; }

// ---------- danger: could they win, do they want to, and can they get here? The same questions the computer asks before it attacks ----------
let D = null; function threats() { D = { P: Float32Array.from(g.c, c => live(c) ? g.P(c.i) : 0), km: g.toward ? g.toward(who) : shores(), odds: new Map() }; }
const way = k => g.touch[k * K + who] ? 1 : g.c[k].u[5] >= 1 && D.km[k] <= g.range(k) ? .7 : .1, plans = k => g.c[k].plan?.b === who;
const odds = k => { let o = D.odds.get(k); if (!o) D.odds.set(k, o = way(k) > .1 ? g.odds(k, who) : { r: D.P[k] / (D.P[who] + .3), n: 0 }); return o; }; // their armies against yours, with the friends of both
const sure = c => ({ equal: 1.05, blocs: 1.35 }[g.opt.mode] || 1.55) - .35 * c.bold - .1 * (g.grade.fire - 1); // the odds a country wants before it attacks, as in sim.js
const awed = c => g.c[who].nukes && (!c.nukes || c.bold < .75); // nuclear weapons keep most attackers away
const calm = k => who === g.me && !g.grade.eye && !war(k, who); // on Easy nobody starts a war with you
function danger(k) {
  if (k === who) return NaN; if (ally(k, who) || calm(k)) return 0; const c = g.c[k], v = (4 - rel(k)) / 60, at = war(k, who); if (!at && v <= 0) return 0; const w = way(k), can = clamp(odds(k).r / sure(c), 0, 1);
  if (at) return Math.max(35, 100 * (.4 + .6 * can) * (.4 + .6 * w)); const x = 100 * w * Math.sqrt(Math.min(1, v)) * can ** .6 * (awed(c) ? .3 : 1); return plans(k) ? Math.max(75, x) : x; }
function risks(k) {
  if (!D) threats(); const o = [], r = D.P[k] / Math.max(.05, D.P[who]), w = way(k), v = rel(k), pact = ally(k, who), at = war(k, who); if (pact) o.push('ally'); else if (at) o.push(you('at war with you', 'at war')); else if (calm(k)) o.push('will not attack you first'); else if (plans(k)) o.push(you('moving armies to your border', 'moving armies to the border'));
  o.push(w === 1 ? you('on your border', 'on the border') : w > .1 ? 'can come by sea' : 'out of reach'); o.push(r >= 1.15 ? `army ${r < 9.95 ? r.toFixed(1) : Math.round(r)} times ${you('yours', 'theirs')}` : r > .85 ? 'equal army' : 'weaker army');
  if (!pact && !at && v < -4) { o.push(v < -45 ? you('hates you', 'hates them') : you('dislikes you', 'dislikes them')); if (w > .1 && awed(g.c[k])) o.push(you('fears your nuclear weapons', 'fears their nuclear weapons')); else if (w > .1 && r > 1.3 && odds(k).n && odds(k).r < 1) o.push(you('your allies hold it back', 'allies hold it back')); } return o; }

// ---------- what lies in the ground, and what the land is like ----------
const SIZE = Sim.SIZE || [0, .28, .58, 1], pay = s => Sim.GOODS[s.k].pay * SIZE[s.v] * (g.map.gdpAll ? g.world / g.map.gdpAll : 1); // $B a year, as in geo.js
let ore = null; function dig() { const v = new Float64Array(K), n = Array.from({ length: K }, () => ({})); for (const s of g.map.geo.sites) { const k = g.ctl[s.i]; v[k] += pay(s) * g.share(s); n[k][s.k] = (n[k][s.k] || 0) + 1; } ore = { v, n }; } // half as much from occupied land
const LAY = ['#9bb04c', '#9a9f86', '#d2b77a', '#41744a', '#1c6a2b', '#b7b29a', '#5b9160', '#76964f']; // plains, mountains, desert, forest, jungle, tundra, marsh, hills: as the land picture shows them
let fame1 = null; function crafts0() { const v = new Float64Array(K), n = Array.from({ length: K }, () => ({})); for (const q of g.map.cities) if (q.kind) { const k = g.ctl[q.i]; v[k] += q.rank; n[k][q.kind] = (n[k][q.kind] || 0) + Sim.PTS[q.rank]; } fame1 = { v, n }; } // the stars of the cities each country holds, and in what
const own1 = k => { const M = g.mart; return M && M.use[4 * k] > 0 ? M.make[4 * k] / M.use[4 * k] : NaN; }; // the part of its oil and gas that a country makes itself
let soil = { t: -1 }; const lay = k => { if (soil.t !== g.t || soil.g !== g) { const a = size(), { land } = g.map, v = new Float64Array(K * 8); for (let i = 0; i < N; i++) v[g.ctl[i] * 8 + land[i]] += a[i]; soil = { t: g.t, g, v }; } return soil.v.subarray(k * 8, k * 8 + 8); }; // square km of each kind of land

// ---------- trade by sea ----------
let docks = null; function harbors() { const n = new Uint8Array(K), shut = new Uint8Array(K); for (const p of g.ports) { const k = g.ctl[p.i]; n[k]++; if (p.shut > .3) shut[k]++; } const m = g.shutTo(who); docks = { n, shut, any: shut.some(x => x), pass: g.map.straits.map(s => g.strait(s.id)), bar: g.map.straits.map(s => m >> s.id & 1) }; } // ports and blocked ports of each country, who holds each strait, and which are closed to who

// ---------- sides: who stands where in the wars of who, or if who attacked the chosen country ----------
let S = { foes: [], ask: -1 }; function camps() { const foes = g.c[who].enemies.filter(e => live(g.c[e])), s = chosen(), ask = !foes.length && s >= 0 && s !== who && live(g.c[s]) && !ally(who, s) ? s : -1; S = { foes: ask >= 0 ? [ask] : foes, ask }; }
const side = k => k === who ? 0 : S.foes.includes(k) ? 3 : ally(k, who) ? 1 : S.foes.some(e => war(k, e)) ? 2 : S.foes.some(e => ally(k, e)) ? 4 : 5;

const side3 = k => k === who ? 0 : war(k, who) ? 2 : ally(k, who) ? 1 : -1; // you, ally, at war
const mood = k => { // what weighs most on the stability of a country
  const m = g.c[k].mood, W = { stretch: 'took too much land', weary: 'tired of war', lost: 'lost land', tax: 'high taxes', draft: 'unpopular conscription', nuke: 'nuclear attack', serv: 'poor services', econ: 'weak economy' }; let b = 'calm', v = -3; if (m) for (const q in W) if (m[q] < v) { v = m[q]; b = W[q]; } return b; };
const fed = i => { const c = g.c[g.ctl[i]]; return c.enemies.length ? clamp(1.18 - g.net[i] / (1250 + 380 * c.lv[LOG]), .15, 1) : -1; }; // how well an army of the holder is supplied there

// ---------- the views ----------
// n name, t one plain sentence, f(k) the measure, s(v) as text, e(v) shorter for the legend, scale [low, high] or 'log' or 'span' (from the numbers of the day),
// sub(k) small text in the ranking, cats and cat(k) instead of a scale, fill(out) a number 0..1 or -1 for each cell, spot(i) and tell(v) for one place,
// mute(v): not worth writing on the map, own: your land is ivory and not in the ranking, low: worst first, has(): exists in this game, ok(): can be used now
const VIEWS = [
  { id: 'none', grp: 0, n: 'Normal map', t: () => 'Every country in its own color.', pic: bands(['#d8c08a', '#a9bd8f', '#ff5233', '#b59ab0', '#9db7b0']) },
  { id: 'friend', grp: 0, n: 'Friendliness', t: () => you('How much each country likes you.', `How much each country likes ${the(who)}.`), by: 'country', ramp: RAMP.friend, scale: [-100, 100], own: 1, prep: grabs, f: k => k === who ? NaN : rel(k), s: v => Math.round(v) ? sgn(v) : '0', sub: why, acts: 1,
    key: [[YOU, () => you('You', name(who))], ['#3f57cf', () => 'Ally'], ['#6b0f22', () => 'At war']], mark: side3 },
  { id: 'danger', grp: 0, n: 'Danger', t: () => `Who could attack ${you('you', the(who))}: strong, unfriendly and within reach.`, by: 'country', ramp: RAMP.danger, scale: [0, 100], root: 1, own: 1, acts: 1, prep: threats, f: danger, s: v => String(Math.round(v)), mute: v => v < .5, sub: risks, has: () => g.opt.mode !== 'golden', key: [[YOU, () => you('You', name(who))]], mark: k => k === who ? 0 : -1 },
  { id: 'sides', grp: 0, n: 'Alliances and wars', t: () => S.ask >= 0 ? `Who would help ${the(S.ask)} if ${you('you attack', the(who) + ' attacks')}.` : S.foes.length ? 'Who stands on which side in the war.' : you('Your allies. Tap a country to see who would help it.', `The allies of ${the(who)}.`), by: 'country', prep: camps, cat: side, f: k => g.P(k), s: num,
    cats: [[YOU, () => you('You', name(who))], ['#2f7fd8', () => you('Your side', 'Their side')], ['#8fc0ee', () => 'Same enemy'], ['#cf2f27', () => S.ask >= 0 ? 'Target' : 'Enemy'], ['#f0997c', () => S.ask >= 0 ? 'Would help it' : 'Friend of the enemy'], [EMPTY, () => 'Neutral']] },
  { id: 'gov', grp: 0, n: 'Government', t: () => 'How each country is ruled.', by: 'country', cats: Object.values(GOVS).map((v, i) => [['#4a90dc', '#f0a83c', '#b22c40'][i], () => v.name]), cat: k => Object.keys(GOVS).indexOf(g.c[k].gov), f: k => g.c[k].gdp, s: money },
  { id: 'gdp', grp: 1, n: 'Economy', t: () => 'What each country makes in a year (GDP).', by: 'country', ramp: RAMP.gdp, scale: 'log', f: k => g.c[k].gdp, s: money, e: v => money(v).replace('.0T', 'T'), sub: k => { const v = g.c[k].gdp / g.world * 100; return [`${v >= 9.95 ? Math.round(v) : v >= .1 ? v.toFixed(1) : 'under 0.1'}% of the world`]; } },
  { id: 'pc', grp: 1, n: 'GDP per person', t: () => 'The economy shared out over the people.', by: 'country', ramp: RAMP.pc, scale: 'log', f: k => g.pc(g.c[k]), s: v => '$' + Math.round(v * 1000).toLocaleString('en-US'), e: v => usd(v * 1000), sub: k => [ppl(g.c[k].pop) + ' people'] },
  { id: 'growth', grp: 1, n: 'Growth', t: () => 'How fast each economy grows or shrinks in a year.', by: 'country', ramp: RAMP.growth, scale: [-.07, .07], f: k => g.c[k].growth, s: pct, e: v => v ? (v < 0 ? '−' : '+') + Math.abs(v * 100).toFixed(0) + '%' : '0', sub: k => [money(g.c[k].gdp) + ' economy'] },
  { id: 'wealth', grp: 1, n: 'Wealth of the land', t: () => 'Where money is made, for every square km.', by: 'cell', ramp: RAMP.wealth, scale: [3e3, 1e7], log: 1, e: usd, unit: 'per km²', f: k => g.c[k].gdp * 1e9 / area(k), s: usd, sub: k => [money(g.c[k].gdp) + ' economy'], spot: i => g.gdp[i] * slope().q[i] * 1e9 / size()[i], tell: v => usd(v) + ' per km²',
    fill(o) { const a = size(), { q } = slope(), { gdp } = g, z = Math.log(3e3 / 1e9), w = 1 / Math.log(1e7 / 3e3); for (let i = 0; i < N; i++) { const v = (Math.log(gdp[i] * q[i] / a[i]) - z) * w; o[i] = v < 0 ? 0 : v > 1 ? 1 : v; } } },
  { id: 'sea', grp: 1, n: 'Sea trade', t: () => 'What ports and canals earn in a year. Enemy ships can shut a port, and whoever holds the shores holds the strait.', by: 'country', pic: bands(['#3f86c0', '#fff6dc', '#3f86c0', '#1d4a62', '#3f86c0']), has: () => !!g.ports?.length && !!g.map.lanes && !!g.seaTrade, prep: harbors, f: k => g.seaTrade(k) + g.tolls(k) || (docks.n[k] ? 0 : NaN), s: money, bar: '#4aa58f',
    ramp: [[0, '#f1ead2'], [.3, '#c3dcb9'], [.6, '#5fae97'], [.82, '#227a78'], [1, '#0d4a56']], scale: 'log', signs: () => { const dia = (f, l) => svg(`<path fill="${f}" stroke="${l}" stroke-width="2" d="${GATE}"/>`), a = [[dia('#f2c14e', '#4a3208'), 'Strait or canal']];
      if (docks.bar.includes(1)) a.push([dia('#e2391d', '#fff'), you('Closed to you', 'Closed')]); if (docks.any) a.push([svg('<circle cx="12" cy="12" r="11" fill="#1d4a62" stroke="#ff4a2b" stroke-width="5"/>'), 'Shut port']); return a; }, // anchors and lanes need no key
    sub: k => { const o = [`${docks.n[k]} ${docks.n[k] === 1 ? 'port' : 'ports'}`]; if (g.tolls(k)) o.push(money(g.tolls(k)) + ' of tolls'); if (docks.shut[k]) o.push(`${docks.shut[k]} shut by enemies`); g.map.straits.forEach((s, j) => { if (docks.pass[j] === k) o.push(s.n); }); return o; }, draw: lanes, tap: gate },
  { id: 'army', grp: 2, n: 'Army strength', t: () => 'All troops and weapons. Newer ones count for more.', by: 'country', ramp: RAMP.army, scale: 'log', f: k => g.P(k), s: num, sub: k => [kay(g.c[k].u[0] * 1000) + ' soldiers'] },
  { id: 'tech', grp: 2, n: 'Technology', t: () => 'The average level of research, from 1 to 9.', by: 'country', ramp: RAMP.tech, scale: 'span', f: k => g.c[k].lv.reduce((a, b) => a + b, 0) / g.c[k].lv.length, s: v => v.toFixed(1), e: v => 'Level ' + +v.toFixed(1), sub: k => { const l = g.c[k].lv, n = l.indexOf(Math.max(...l)); return [`best at ${LAB[n].name.toLowerCase()}, level ${Math.floor(l[n])}`]; } },
  { id: 'stab', grp: 2, n: 'Stability', t: () => 'How calm each country is. Below 34, regions rise up.', by: 'country', ramp: RAMP.stab, scale: [0, 100], f: k => g.c[k].stab, s: v => String(Math.round(v)), sub: k => [mood(k)] },
  { id: 'loyal', grp: 2, n: 'Loyalty', t: () => 'Occupied land, and land that is still restless.', by: 'cell', ramp: RAMP.loyal, scale: [0, 1], ends: ['Occupied', 'Restless', 'Loyal'], low: 1, f: k => { const c = g.c[k], n = c.occPop + c.loose; return n > .005 || k === who ? 1 - n / Math.max(1e-6, c.pop + c.occPop) : NaN; }, s: v => Math.floor(v * 100 + 1e-6) + '%', sub: k => { const c = g.c[k]; return [c.occPop > .005 ? ppl(c.occPop) + ' under occupation' : c.loose > .005 ? ppl(c.loose) + ' not loyal yet' : 'all loyal']; }, spot: i => g.own[i] !== g.ctl[i] ? -1 : g.hold[i], tell: (v, i) => v < 0 ? Math.round(g.hold[i] * 100) + '% annexed' : Math.round(v * 100) + '%',
    fill(o) { const { own, ctl, hold } = g; for (let i = 0; i < N; i++) o[i] = own[i] !== ctl[i] ? hold[i] * .45 : hold[i] < .995 ? .5 + .5 * hold[i] : 1; } },
  { id: 'supply', grp: 2, n: 'Supply', t: () => 'How well armies are fed. It runs short far from cities.', by: 'cell', ramp: RAMP.supply, scale: [.15, 1], ends: ['Cut off', '', 'Well fed'], ok: () => !!g.net && g.c[who].enemies.length > 0, no: 'only in a war', prep: camps, f: k => { if (!g.c[k].enemies.length || side(k) > 3) return NaN; let p = 0, s = 0; for (const a of g.host[k]) if (!a.f && !a.gone) { p += a.P; s += a.P * a.sup; } return p ? s / p : NaN; }, s: v => Math.round(v * 100) + '%', sub: k => [[you('your own armies', 'their own armies'), 'on the same side', 'same enemy', 'enemy'][side(k)]], spot: fed, tell: v => v < 0 ? 'no war here' : Math.round(v * 100) + '%',
    fill(o) { const { ctl, net } = g, r = new Float32Array(K).fill(-1); for (const c of g.c) if (live(c) && c.enemies.length && side(c.i) < 4) r[c.i] = 1 / (1250 + 380 * c.lv[LOG]); for (let i = 0; i < N; i++) { const q = r[ctl[i]]; o[i] = q < 0 ? -1 : (clamp(1.18 - net[i] * q, .15, 1) - .15) / .85; } } },
  { id: 'people', grp: 3, n: 'People', t: () => 'Where people live, for every square km.', by: 'cell', ramp: RAMP.people, scale: [1, 1000], log: 1, e: v => Math.round(v).toLocaleString('en-US'), unit: 'per km²', f: k => g.c[k].pop, c: k => g.c[k].pop * 1e6 / area(k), s: ppl, sub: k => [few(g.c[k].pop * 1e6 / area(k)) + ' per km²'], spot: i => g.pop[i] * slope().p[i] * 1e6 / size()[i], tell: v => few(v) + ' per km²',
    fill(o) { const a = size(), { p } = slope(), { pop } = g, z = Math.log(1e-6), w = 1 / Math.log(1000); for (let i = 0; i < N; i++) { const v = (Math.log(pop[i] * p[i] / a[i]) - z) * w; o[i] = v < 0 ? 0 : v > 1 ? 1 : v; } } },
  { id: 'land', grp: 3, n: 'Land', t: () => 'Mountains, jungle, marsh and hills slow armies down and help the defender.', by: 'land', pic: bands(['#9bb04c', '#41744a', '#d2b77a', '#9a9f86', '#eef2f2']), f: area, s: v => (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : kay(v)) + ' km²', key: [[LAY[0], () => 'Plains'], [LAY[3], () => 'Forest'], [LAY[4], () => 'Jungle'], [LAY[2], () => 'Desert'], [LAY[5], () => 'Tundra'], ['#f1f4f4', () => 'Snow and ice']],
    tone: k => { const l = lay(k), a = area(k), c = [0, 0, 0]; LAY.map(hex).forEach((x, i) => x.forEach((q, j) => c[j] += q * l[i] / a)); return c.map(Math.round); }, sub: k => { const l = lay(k), a = area(k); return [...l].map((v, i) => [v / a, i]).sort((x, y) => y[0] - x[0]).slice(0, 2).filter(x => x[0] > .12).map(([v, i]) => `${Math.round(v * 100)}% ${LANDS[i].name.toLowerCase()}`); },
    spot: i => g.map.land[i], tell: v => LANDS[v].name + (LANDS[v].def !== 1 ? ` <small>${LANDS[v].def > 1 ? '+' : '−'}${Math.round(Math.abs(LANDS[v].def - 1) * 100)}% defense</small>` : '') },
  { id: 'sites', grp: 3, n: 'Resources', t: () => 'Oil, gas, metals, gold and rich farmland. Whoever holds a field earns from it.', by: 'country', pic: bands(Object.values(SIGN).map(x => x[1])), has: () => !!g.map.geo?.sites?.length && !!g.share && !!Sim.GOODS, prep: dig, f: k => ore.v[k] || NaN, s: v => money(v), tone: k => hex(k === g.me ? YOU : EMPTY), bar: '#d9a534', signs: () => ['rare', 'oil', 'gold', 'gas', 'farm', 'metal'].map(k => [sign(k), SIGN[k][0]]), sub: k => Object.entries(ore.n[k]).sort((a, b) => b[1] - a[1]).map(([q, n]) => `${n} ${SIGN[q][0].toLowerCase()}`),
    spot: i => { const s = g.site(i); return s ? -1 : g.ctl[i]; }, tell: (v, i) => { const s = v < 0 && g.site(i); return s ? `${SIGN[s.k][0]}, ${money(pay(s) * g.share(s))} a year` : ore.v[v] ? money(ore.v[v]) + ' a year' : 'none'; }, draw: fields, tap: field },
  { id: 'towns', grp: 3, n: 'Cities', t: () => 'What every city is known for. It works for whoever holds the city.', by: 'country', pic: bands(['#3f7be0', '#1f9464', '#c8722a', '#d19a16', '#c9558f']), has: () => !!UI.KIND && !!g.map.cities[0]?.kind, prep: crafts0, f: k => fame1.v[k] || NaN, s: v => v + (v === 1 ? ' star' : ' stars'), tone: k => hex(k === g.me ? YOU : EMPTY), bar: '#e0b23e',
    signs: () => Object.entries({ tech: 'Technology', bank: 'Finance', make: 'Factories', arms: 'Arms', yard: 'Shipyards', air: 'Aircraft', oil: 'Energy', mine: 'Mining', farm: 'Food', port: 'Trade', army: 'Military', sun: 'Culture' }).map(([k, n]) => [UI.mark(k), n]), sub: k => Object.entries(fame1.n[k]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([q]) => Sim.CRAFTS[q].name.toLowerCase()), draw: crafts, tap: craft },
  { id: 'fuel', grp: 2, n: 'Oil and gas', t: () => 'How much of its oil and gas each country makes itself. A blockade hurts those who buy it.', by: 'country', ramp: RAMP.fuel, scale: [0, 2], has: () => !!g.flows && !!Sim.NEEDS, prep: () => g.mart || g.flows(true), f: own1, s: v => v >= 3 ? Math.round(v) + '×' : (v * 100).toFixed(v < .0995 && v ? 1 : 0) + '%', e: v => Math.round(v * 100) + '%',
    sub: k => { const v = own1(k), L = g.c[k].lack, H = g.c[k].hoard; return [L && L[0] > .03 ? 'has run out of it' : v > 1.05 ? 'sells the rest' : v > .97 ? 'needs no imports' : g.mart.sea[k] > 0 ? `${Math.round((1 - v) * (g.mart.land[k] ? .6 : 1) * 100)}% comes by sea` : 'buys it from neighbors', ...(H && v < 1 ? [`${Math.round(H[0])} ${Math.round(H[0]) === 1 ? 'month' : 'months'} in store`] : [])]; } }
];
const V0 = VIEWS[0], has = v => !v.has || v.has(), usable = v => has(v) && (!v.ok || v.ok()), find = id => VIEWS.find(v => v.id === id && has(v));

// ---------- a page of numbers ----------
const pages = {}; let seen = -1, pin = null, stale = 0;
function whose() { // the player, or when only watching the country that was tapped last
  if (g.me >= 0) return g.me; if (pin && pin.c === UI.cur && UI.sel < 0) return pin.k; pin = null; const k = chosen(); if (k >= 0) seen = k; if (!(seen >= 0 && seen < K && live(g.c[seen]))) seen = g.c.reduce((a, b) => live(b) && b.gdp > a.gdp ? b : a).i; return seen; }
function join() { g = UI.g; if (!g) return false; K = g.map.K; N = g.map.N; const w = whose(); if (w !== who) { who = w; took = null; D = null; } return true; }
function read(v) { // the numbers of a view, at most EVERY ms old
  const now = performance.now(), pick = chosen(); let p = pages[v.id]; if (p && p.g === g && p.who === who && p.stale === stale && p.pick === pick && now - p.now < (p.t === g.t ? NOTE : EVERY)) return p;
  if (!p || p.g !== g) p = pages[v.id] = { v: new Float32Array(K), q: new Float32Array(K), rgb: Array(K), n: 0 }; Object.assign(p, { g, who, stale, pick, now, t: g.t }); p.n++; v.prep?.();
  for (let k = 0; k < K; k++) p.v[k] = live(g.c[k]) && v.f ? v.f(k) : NaN;
  if (v.mark) p.kind = new Set(g.c.map(c => live(c) ? v.mark(c.i) : -1)); if (v.cats) { p.cat = g.c.map(c => v.cat(c.i)); for (let k = 0; k < K; k++) p.rgb[k] = hex(v.cats[p.cat[k]][0]); } if (v.tone) for (let k = 0; k < K; k++) p.rgb[k] = v.tone(k); if (!v.ramp) return p;
  let [lo, hi] = v.scale; const all = typeof v.scale === 'string' ? p.v.filter(x => x > 0).sort() : null, L = v.scale === 'log' || v.log;
  if (v.scale === 'log') { lo = two(all[Math.floor(all.length * .05)]); hi = all[all.length - 1]; if (!(hi / lo > 30)) { const m = Math.sqrt(lo * hi); lo = m / 5.5; hi = m * 5.5; } } else if (v.scale === 'span') { lo = Math.floor(all[0]); hi = Math.max(lo + 3, Math.ceil(all[all.length - 1])); }
  const tab = table(v.ramp), f = L ? Math.log : v.root ? Math.sqrt : x => x, z = f(lo), w = 1 / (f(hi) - z), mid = (z + f(hi)) / 2; p.lo = lo; p.hi = hi; p.mid = L ? two(Math.exp(mid)) : v.root ? mid * mid : mid;
  for (let k = 0; k < K; k++) { const x = v.c && p.v[k] === p.v[k] ? v.c(k) : p.v[k], m = v.mark ? v.mark(k) : -1; p.q[k] = x === x ? clamp((f(x) - z) * w, 0, 1) : 0; p.rgb[k] = m >= 0 ? hex(v.key[m][0]) : x === x ? tab[p.q[k] * 256 | 0] : hex(EMPTY); }
  return p; }
const place = (p, k) => { let n = 1; for (let i = 0; i < K; i++) if (p.v[i] > p.v[k]) n++; return n; }; // its number in the world

// ---------- the map ----------
let V = V0, prev = VIEWS.find(v => v.id === 'friend'), M = VIEWS.find(v => v.id === 'gdp'), F = 'all', open = -1, drawn = null, rev = -1, P = null, cells = null, said = '', saidAt = 0, told = ''; // V colors the map, M is the measure of the ranking, F its filter, open its open row
function paint(force) {
  const view = UI.view; if (V === V0) { if (drawn !== V0 || force) { drawn = V0; view.setView?.(null); } return; } const p = read(V); if (drawn === V && P === p && rev === p.n && !force) return; P = p; rev = p.n;
  if (V.fill) { if (cells?.length !== N) cells = new Float32Array(N); V.fill(cells); }
  // on the map the last bit of the ramp is for places without a value
  V.def ??= { id: V.id, by: V.by, color: k => P.rgb[k] || hex(EMPTY), value: i => cells[i] < 0 ? 1 : cells[i] * .94, ramp: V.fill && [...V.ramp.map(([v, c]) => [v * .94, c]), [.97, EMPTY], [1, EMPTY]] };
  if (drawn !== V || force || !view.tint) { drawn = V; view.setView?.(V.def); } else { view.tint(); view.need = true; }
  const now = performance.now(); if (now - saidAt > NOTE && view.names && view.game === g) { const t = words() ? view.names.slice(0, 70).map(n => V.s(p.v[n.k])).join() : ''; if (t !== said) { said = t; saidAt = now; view.needLab = true; } } }
// In winter, snow would lie over the colors. While they stand for numbers the ground is drawn as in July, when little more than Greenland is white
{ const p = MapView.prototype, f = p.ease; if (f) p.ease = function (now) { if (this.season != null) this.winter = this.season; const r = f.call(this, now); this.season = this.winter; if (this.def && this.def.by !== 'land') this.winter = 1; return r; }; }
const FONT = (w, n) => `${w} ${n}px Archivo, Arial, sans-serif`, WIDE = new Map(), wide = (c, t) => { const k = c.font + t; let w = WIDE.get(k); if (w == null) { if (WIDE.size > 900) WIDE.clear(); WIDE.set(k, w = c.measureText(t).width); } return w; };
function word(c, t, x, y, w, h, fill, halo, take) { take(x, y, w + 4, h); c.lineWidth = 2.8; c.strokeStyle = halo; c.fillStyle = fill; c.strokeText(t, x, y); c.fillText(t, x, y); }
const words = () => V.f && !V.cats && !V.tone; // does this view write its numbers under the names?
function marks(view, c, free, take) { // pins.js has drawn the names and noted in view.boxes what is taken (x, y, width, height). Now come the signs of the view and the number of each country
  c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; V.draw?.(view, c, free, take);
  if (words() && P?.g === g) { const B = view.boxes, m = B.length, far = g.map.W * view.z, dots = view._dots();
    const clear = (x, y, w, h) => free(x, y, w, h) && !dots.some(q => Math.abs(q.x - x) < w / 2 + 6 && Math.abs(q.y - y) < h / 2 + 5); // the dots of cities are drawn later, so keep off them
    for (const n of view.names) { const v = P.v[n.k]; if (v !== v || V.mute?.(v)) continue; const x0 = view.sx(n.vx), y = view.sy(n.vy);
    for (const x of [x0, x0 - far, x0 + far]) { let i = 0; while (i < m && (Math.abs(B[i] - x) > .01 || Math.abs(B[i + 1] - y) > .01)) i += 4; if (i >= m) continue; const h = B[i + 3], fs = clamp(Math.round(h / (n.two ? 2.05 : 1.05) * .58), 11, 17), t = V.s(v), I = view.ink(n.k); c.font = FONT(700, fs); const w = wide(c, t); for (const q of [y + h / 2 + fs * .45, y - h / 2 - fs * .45]) if (clear(x, q, w, fs * .8)) { word(c, t, x, q, w, fs, I.word, I.halo, take); break; } } } } c.restore(); }
{ const p = MapView.prototype, f = p.towns; if (f) p.towns = function (c, free, take, shown) { if (this.def && this.def === V.def) marks(this, c, free, take); return f.call(this, c, free, take, shown); }; }
let put1 = []; function fields(view, c, free, take) { // the signs of the resources, the big ones first. Where they crowd, small ones wait until the map is closer
  const { z, vw, vh } = view, S = g.map.geo.order ??= [...g.map.geo.sites].sort((a, b) => b.v - a.v), k = clamp(.8 + z * .16, .86, 1.25); put1 = [];
  for (const s of S) { const x = view.sx(s.x), y = view.sy(s.y); if (x < -14 || x > vw + 14 || y < 30 || y > vh + 14) continue; const r = Math.round([0, 7, 8.500, 10.500][s.v] * k); let ok = true; for (const o of put1) if (Math.hypot(o.x - x, o.y - y) < (o.r + r) * .8) { ok = false; break; } if (ok) put1.push({ x, y, r, s }); }
  for (const { x, y, r, s } of put1) { const b = badge(s.k, r, g.ctl[s.i] === g.me); c.drawImage(b, x - b.m, y - b.m, b.m * 2, b.m * 2); take(x, y, r * 2, r * 2); }
  c.font = FONT(600, 12); if (z > 2.1) for (const { x, y, r, s } of put1) { const w = wide(c, s.n); for (const q of [y + r + 9, y - r - 8]) if (free(x, q, w, 12)) { word(c, s.n, x, q, w, 13, '#152d33', 'rgba(255,253,244,.72)', take); break; } } }
function field(x, y) { let b = null, d = 18; for (const o of put1) { const e = Math.hypot(o.x - x, o.y - y); if (e < d) { d = e; b = o.s; } } return b && { i: b.i }; }
let put3 = []; function crafts(view, c, free, take) { // what cities are known for: a sign over the dot of the city, the best ones first
  const { z, vw, vh } = view, L = g.map.cities, O = g.map.craft ??= L.map((q, n) => n).filter(n => L[n].kind).sort((a, b) => L[b].rank - L[a].rank || L[b].p - L[a].p), k = clamp(.78 + z * .16, .84, 1.2); put3 = [];
  for (const n of O) { const q = L[n], r = Math.round([0, 7, 8.500, 10.500][q.rank] * k), a = view.sx(q.x), b = view.sy(q.y); if (a < -14 || a > vw + 14 || b < 30 || b > vh + 26) continue; let at = null; const e = r + 6; for (const [x, y, up] of [[a, b - e, 1], [a + e, b], [a - e, b], [a, b + e]]) { if (put3.some(o => Math.hypot(o.x - x, o.y - y) < (o.r + r) * .92)) continue; if (free(x, y, r * 2, r * 2)) { at = [x, y, up]; break; } if (up && q.rank > 1) at = [x, y, up]; } if (at) put3.push({ x: at[0], y: at[1], up: at[2], r, n }); } // over the dot, or beside it where a name stands
  for (const { x, y, r, n, up } of put3) { const own = g.ctl[L[n].i] === g.me, b = badge('@' + L[n].kind, r, own); if (up) { c.fillStyle = own ? YOU : '#fff'; c.beginPath(); c.moveTo(x - 4, y + r - 1); c.lineTo(x + 4, y + r - 1); c.lineTo(x, y + r + 4.500); c.fill(); } c.drawImage(b, x - b.m, y - b.m, b.m * 2, b.m * 2); take(x, y, r * 2, r * 2); } }
function craft(x, y) { let b = null, d = 18; for (const o of put3) { const e = Math.hypot(o.x - x, o.y - y); if (e < d) { d = e; b = o.n; } } return b != null && { i: g.map.cities[b].i, n: b }; }
let put2 = []; function lanes(view, c, free, take) { // shipping lanes, straits and, from far away, the biggest ports. Closer in, pins.js draws all ports
  const { z, vw, vh } = view, far = g.map.W * z, X = view.sx(view.x), Y = view.sy(0); c.lineCap = 'round'; put2 = [];
  for (const [wide, col] of [[2.4, 'rgba(18,70,112,.4)'], [0, 'rgba(255,248,224,.92)']]) for (const l of g.map.lanes) { const p = l.p, x0 = (p[0] - view.x) * z + X; c.lineWidth = [0, 1, 1.6, 2.4][l.v] * clamp(.75 + z * .2, .8, 1.3) + wide; c.strokeStyle = col;
    if (!l.lo) { l.lo = l.hi = p[0]; for (let i = 2; i < p.length; i += 2) { l.lo = Math.min(l.lo, p[i]); l.hi = Math.max(l.hi, p[i]); } }
    for (const o of [-far, 0, far]) { if (x0 + o + (l.hi - p[0]) * z < 0 || x0 + o + (l.lo - p[0]) * z > vw) continue; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(x0 + o + (p[i] - p[0]) * z, p[i + 1] * z + Y); c.stroke(); } }
  if (z < 1.3 || !view.docks) for (const p of g.ports) { const v = p.lvl(), x = view.sx(p.x), y = view.sy(p.y); if (v < (z < .7 ? 3 : 2) && p.shut < .3 || x < 0 || x > vw || y < 30 || y > vh) continue; c.beginPath(); c.arc(x, y, v + .6, 0, 7); c.fillStyle = p.shut > .3 ? '#e2391d' : '#1d4a62'; c.fill(); c.lineWidth = 1.3; c.strokeStyle = '#fff8e2'; c.stroke(); }
  g.map.straits.forEach((s, j) => { const x = view.sx(s.x), y = view.sy(s.y); if (x < -9 || x > vw + 9 || y < 30 || y > vh + 9) return; const r = clamp(4.5 + z * .8, 5, 8), red = docks.bar[j]; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fillStyle = red ? '#e2391d' : '#f2c14e'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = red ? '#fff' : '#2b2414'; c.stroke(); take(x, y, r * 2, r * 2); put2.push({ x, y, s }); });
  c.font = FONT(600, 12); if (z > .5) for (const { x, y, s } of put2) { const w = wide(c, s.n); for (const [a, b] of [[x + w / 2 + 12, y], [x - w / 2 - 12, y], [x, y + 15], [x, y - 15]]) if (free(a, b, w, 12)) { word(c, s.n, a, b, w, 13, '#fff6dc', 'rgba(14,52,82,.8)', take); break; } } }
function gate(x, y) { let b = null, d = 18; for (const o of put2) { const e = Math.hypot(o.x - x, o.y - y); if (e < d) { d = e; b = o.s; } } return b && { i: b.cells[0], at: { gate: b.id } }; }
UI.taps.push((x, y) => { if (!V.tap || !UI.playing) return false; const t = V.tap(x, y); if (!t) return false; UI.look(t.i, t.n ?? -1, t.at); return true; }); // a sign that only this view shows
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: V.id, m: M.id, f: F })); } catch {} };
function set(v, say) { // color the map another way
  if (!v || !join()) return; if (v !== V) { prev = v === V0 ? V : V0; V = v; } /* prev: where the button beside it leads. From every colored map back to the normal one, and from there to the last colored one */ if (v.f && M !== v) { M = v; open = -1; } keep(); $('views').hidden = true; stale++; paint(true); UI.unsay(told); if (say && v !== V0) UI.note(told = v.t(), ''); UI.refresh(); }

// ---------- legend and chooser ----------
const LAYERS = 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5', PODIUM = 'M4 20v-7h5M9 20V5h6v15M15 11h5v9M3 20h18', FLIP = 'M4 8h14l-4-4M20 16H6l4 4', DOWN = '<svg class="dn" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
const keys = l => `<span class="mk">${l.map(([c, n]) => `<span><i style="background:${c}"></i>${esc(n())}</span>`).join('')}</span>`;
function legend() {
  const b = $('layers'), p = V === V0 ? null : read(V), e = V.e || V.s; let h = '';
  if (V.ramp) { const m = V.ends || [e(p.lo), e(p.mid) + (V.unit ? ' ' + V.unit : ''), e(V.scale === 'log' ? two(p.hi) : p.hi)]; h = `<span class="lg"><i style="background:${grad(V.ramp)}"></i><u class="a" hidden></u><u class="b" hidden></u></span><span class="en"><i>${m[0]}</i><i>${m[1]}</i><i>${m[2]}</i></span>`; }
  if (V.cats) { const on = new Set(p.cat); h = keys(V.cats.filter((c, i) => on.has(i))); } else if (V.key) h += keys(V.key.filter((c, i) => !i || !V.mark && !V.tone || V.id === 'land' || p.kind.has(i))); if (V.signs) h += `<span class="mk">${V.signs().map(([d, n]) => `<span>${d}${n}</span>`).join('')}</span>`;
  put(b, `${h}<span class="vn">${p ? '' : ico(LAYERS)}<b>${p ? V.n : 'Map views'}</b>${DOWN}</span>`); b.setAttribute('aria-expanded', !$('views').hidden); $('lens').classList.toggle('on', !!p);
  if (V.ramp && !V.fill) { const s = chosen(), dot = (q, k) => { const u = b.querySelector(q), on = k >= 0 && p.v[k] === p.v[k] && !(V.mark && V.mark(k) >= 0); u.hidden = !on; if (on) u.style.left = (p.q[k] * 100).toFixed(1) + '%'; }; dot('.a', who); dot('.b', s === who ? -1 : s); } // small pointers: where you are on the scale, and where the chosen country is
  const f = $('flipv'), r = $('rankb'); f.hidden = V === prev || !usable(prev); if (!f.hidden) { put(f, (prev === V0 ? ico(FLIP) : pic(prev)) + `<span>${prev.n}</span>`); f.setAttribute('aria-label', prev === V0 ? 'Back to the normal map' : `Color the map by ${prev.n.toLowerCase()}`); f.classList.toggle('to', prev !== V0); } r.hidden = !p; r.setAttribute('aria-label', 'Ranking'); put(r, ico(PODIUM) + '<span>Ranking</span>'); r.classList.toggle('on', UI.tab === 'rank'); const w = UI.view, [sl, sr] = UI.edges, room = w.vw - 16 - sl - sr - w.inset.l - ($('card').hidden ? 0 : UI.big() ? 244 : $('card').offsetWidth > 280 ? 308 : 204), wide = !!$('layers').querySelector('.mk>span:nth-child(12)') && V !== V0; $('side').classList.toggle('thin', room < (wide ? 412 : 330)); $('side').classList.toggle('bare', wide && room < 330); } // is there only room for the signs of the buttons? Worked out, because asking the page would make it lay itself out again
const GROUPS = ['Politics', 'Money', 'Strength', 'Land and people'], pic = v => `<i class="pc" style="background:${v.pic || (v.ramp ? grad(v.ramp) : bands(v.cats.map(c => c[0])))}"></i>`;
const FAV = ['none', 'friend', 'gdp', 'army', 'people']; // the ones people want most stand on top
function chooser() { const one = v => `<button data-v="${v.id}" class="${v === V ? 'on' : ''}" aria-pressed="${v === V}" ${usable(v) ? '' : 'disabled'}>${pic(v)}<span>${v.n}${usable(v) ? '' : `<small>${v.no}</small>`}</span></button>`; put($('views'), `<div class="fav">${FAV.map(find).filter(Boolean).map(one).join('')}</div>` + GROUPS.map((n, j) => `<div><h4>${n}</h4>${VIEWS.filter(v => v.grp === j && has(v) && !FAV.includes(v.id)).map(one).join('')}</div>`).join('')); }

// ---------- a year ago ----------
const past = []; // the place of every country in every ranking, one sheet each quarter of a year. The oldest is about a year old
function sheet() { const r = {}; for (const v of VIEWS) if (v.f && !v.cats && !v.low && !v.ok && has(v)) { v.prep?.(); const x = g.c.map(c => live(c) ? v.f(c.i) : NaN), o = r[v.id] = new Uint8Array(K).fill(255); g.c.map(c => c.i).filter(k => x[k] === x[k]).sort((a, b) => x[b] - x[a]).forEach((k, i) => o[k] = Math.min(254, i)); } return { t: g.t, who, r }; }
function remember() { const l = past[past.length - 1]; if (l && g.t - l.t < 30) return; past.push(sheet()); while (past.length > 1 && g.t - past[1].t >= YEAR) past.shift(); }
function moved(v, l) { // places won or lost since the oldest sheet, counted among the countries of this list
  const o = past[0], a = o && g.t - o.t >= 20 && (o.who === who || !v.own) && o.r[v.id]; if (!a) return null; const now = l.filter(k => a[k] < 255), at = new Map([...now].sort((x, y) => a[x] - a[y]).map((k, i) => [k, i])); return new Map(now.map((k, i) => [k, at.get(k) - i])); }
{ const s = Game.prototype.save, l = Game.load; // the oldest sheet goes along in the saved game, about 2 KB
  Game.prototype.save = function () { const o = s.call(this), h = this === g && past[0]; if (h) o.past = [h.t, h.who, Object.entries(h.r).map(([k, a]) => [k, btoa(String.fromCharCode(...a))])]; return o; };
  Game.load = (map, o) => { const x = l.call(Game, map, o); if (x && o.past) x.past = o.past; return x; }; }

// ---------- rankings ----------
const CONTS = ['Europe', 'Asia', 'Africa', 'Americas', 'Oceania'], near = k => g.touch[who * K + k] || shores()[k] < 450;
function order(v, f = F) { // the countries of a ranking, first place first. Your own country is always in it
  const p = read(v), l = [], d = v.low ? 1 : -1; for (let k = 0; k < K; k++) if (p.v[k] === p.v[k] && (f === 'all' || k === who || (f === 'near' ? near(k) : cont(k) === f))) l.push(k); return l.sort((a, b) => (v.cats ? p.cat[a] - p.cat[b] : 0) || (p.v[a] - p.v[b]) * d); }
function rows(box, v, l, all) { // One row for each country of l, numbered by its place in all; -1 leaves a gap. Only what changed is touched, so long lists stay cheap while the game runs
  const p = read(v), R = box._r ??= new Map(), used = new Set(), up = moved(v, all), top = Math.max(...all.map(k => p.v[k])), at = new Map(all.map((k, i) => [k, i + 1])), items = []; let c = -1;
  for (const k of l) { if (k < 0) { items.push(['gap', 'rkg']); continue; } if (v.cats && p.cat[k] !== c) { c = p.cat[k]; const m = all.filter(x => p.cat[x] === c); items.push(['h' + c, 'rkh', `<i style="background:${v.cats[c][0]}"></i>${esc(v.cats[c][1]())}<small>${m.length} ${m.length === 1 ? 'country' : 'countries'}, ${v.s(m.reduce((n, x) => n + p.v[x], 0))}</small>`]); } items.push([k]); if (k === open) items.push(['x' + k, 'rkx', more(v, k)]); }
  items.forEach(([id, cls, html], i) => { let r = R.get(id); used.add(id); if (!r) { r = document.createElement(cls ? 'div' : 'button'); R.set(id, r); if (cls) r.className = cls; else { Object.assign(r.dataset, { vw: 'row', k: id }); r.innerHTML = `<span class="n"><b></b><i></i></span>${flag(id)}<span class="nm"><b></b><small></small><u><i></i></u></span><em></em>`; r._e = ['.n b', '.n i', '.nm b', '.nm small', 'em', 'u i'].map(q => r.querySelector(q)); r._c = []; } }
    if (cls) put(r, html || ''); else row(r, v, p, id, at.get(id), up?.get(id) || 0, top); if (box.children[i] !== r) box.insertBefore(r, box.children[i] || null); });
  for (const [id, r] of R) if (!used.has(id)) { r.remove(); R.delete(id); } }
const short = l => { let s = l[0] || ''; for (let i = 1; i < l.length && s.length + l[i].length < 32; i++) s += ', ' + l[i]; return s; }, cap = s => s && s[0].toUpperCase() + s.slice(1); // reasons, as many as fit in the row
function row(r, v, p, k, n, d, top) { // the length of the bar says how much, its color is the color on the map
  const E = r._e, c = r._c, x = p.v[k], [lo, hi] = Array.isArray(v.scale) && !v.log ? v.scale : [0, top], w = clamp(Math.abs(x) / hi, 0, 1) * (lo < 0 ? 50 : 100), s = v.sub ? short(v.sub(k)) : '';
  const t = [String(n), d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '', name(k), cap(s), v.s(x)]; t.forEach((s, i) => { if (c[i] !== s) E[i].textContent = c[i] = s; });
  const b = `margin-left:${(lo < 0 ? x < 0 ? 50 - w : 50 : 0).toFixed(1)}%;width:${Math.max(1, w).toFixed(1)}%;background:${v.bar || css(p.rgb[k])}`, m = d > 0 ? 'up' : d < 0 ? 'dn' : '', z = `rk${k === g.me ? ' me' : ''}${k === open ? ' open' : ''}${lo < 0 ? ' mid' : ''}`; if (c.b !== b) E[5].style.cssText = c.b = b; if (c.m !== m) E[1].className = c.m = m; if (c.z !== z) r.className = c.z = z; }
function more(v, k) { // the open row: what you can do about this country
  const w = k * K + g.me, m = g.me >= 0 ? g.c[g.me] : null; let h = ''; if (m && v.acts && k !== g.me && !g.war[w]) { const cost = g.aidCost(k), r = g.rel[w], plus = v => '+' + Math.max(0, Math.round(Math.min(100 - r, v)));
    h = (r < 99 ? `<button data-vw="improve" data-k="${k}" ${m.infl < COST.improve ? 'disabled' : ''}>Improve ${plus(18)}<small>${COST.improve} influence</small></button>` : '') + (r < 95 ? `<button data-vw="aid" data-k="${k}">Send money ${plus(22 * clamp(cost / (g.c[k].gdp * .004), .15, 1))}<small>${money(cost)}</small></button>` : ''); }
  const l = v.sub ? v.sub(k) : [], all = l.join(', '); return `${all !== short(l) ? `<p>${esc(cap(all))}</p>` : ''}${UI.slim() ? `<p>${money(g.c[k].gdp)} economy, ${ppl(g.c[k].pop)} people, army ${num(g.P(k))}</p>` : ''}<div class="acts">${h}<button data-vw="more" data-k="${k}">Details</button></div>`; }
function sum(v, l) { // one line on what the ranking means for you
  const p = read(v), i = l.indexOf(g.me), c = f => l.filter(f).length; if (v.id === 'friend') { const a = c(k => ally(k, who)), w = c(k => war(k, who)); return `${a || 'No'} ${a === 1 ? 'ally' : 'allies'}, ${c(k => p.v[k] > 20 && !ally(k, who))} friendly, ${c(k => p.v[k] < -20 && !war(k, who))} unfriendly${w ? `, ${w} at war` : ''}.`; }
  if (v.id === 'danger') { const a = c(k => p.v[k] >= 50), b = c(k => p.v[k] >= 20 && p.v[k] < 50); return a ? `${a} ${a === 1 ? 'country is' : 'countries are'} a real threat now.` : b ? `No big threat now, but keep an eye on ${b}.` : 'Nobody is a threat now.'; }
  if (v.id === 'loyal' && !c(k => p.v[k] < 1)) return 'No occupied or restless land.'; if (i < 0 || v.cats) return ''; const d = moved(v, l)?.get(g.me) || 0; return `You are number ${i + 1} of ${l.length}${d ? `, ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} since ${UI.when(past[0].t)}` : ''}.`; }
const tabs = l => l.map(([d, n, on, x = '']) => `<button ${Object.entries(d).map(([k, v]) => `data-${k}="${v}"`).join(' ')} class="${on ? 'on' : ''}" aria-pressed="${!!on}">${x}${n}</button>`).join(''); let lands = false, spread = false; // is the row of continents open, are all measures of the World panel shown?
const TURN = 'M7 4v16l-4-4M17 20V4l4 4', ends = v => v.id === 'friend' ? ['Friends', 'Enemies'] : v.id === 'danger' ? ['Danger', 'Safest'] : v.low ? ['Lowest', 'Highest'] : ['Highest', 'Lowest']; let back = false, backM = null; // the list upside down: the other end first
UI.titles.rank = () => `${pic(M)}<span>${M.n}</span>`;
UI.panels.rank = () => { join(); if (backM !== M) { backM = M; back = false; } const l = order(M), own = CONTS.includes(F); put($('rkt'), `${M.t()} ${sum(M, l)}`);
  put($('rkf'), `<div class="seg">${tabs([[{ vw: 'f', f: 'all' }, 'All', F === 'all'], [{ vw: 'f', f: 'near' }, 'Neighbors', F === 'near'], [{ vw: 'conts' }, own ? F : cont(who), own]])}<button data-vw="turn" class="tn" aria-label="${ends(M)[back ? 0 : 1]} first">${ico(TURN)}${ends(M)[back ? 0 : 1]}</button></div>${lands ? `<div class="seg">${tabs(CONTS.filter(n => g.c.some(c => live(c) && cont(c.i) === n)).map(n => [{ vw: 'f', f: n }, n, F === n]))}</div>` : ''}`); rows($('rkl'), M, back ? [...l].reverse() : l, l); };
UI.panels.world = () => { join(); const l = order(M, 'all'), n = l.length, i = l.indexOf(g.me); put($('goal'), goal());
  const b = $('by'), was = b._m; put(b, `<div>${tabs(VIEWS.filter(v => v.f && usable(v)).map(v => [{ vw: 'by', id: v.id }, v.n, v === M, pic(v)]))}</div><button data-vw="bys" aria-expanded="${spread}" aria-label="${spread ? 'Fewer' : 'All'} rankings">${DOWN}</button>`); b.classList.toggle('all', spread); if (was !== M) { b._m = M; const e = b.querySelector('.on'); if (e) b.firstChild.scrollLeft = e.offsetLeft - 26; }
  const t = UI.big() ? 9 : 4; let s = l; if (n > t + 4) s = M.own ? [...l.slice(0, t), -1, ...l.slice(-3)] : i < t + 1 ? l.slice(0, t + 2) : i < t + 4 ? l.slice(0, i + 2) : [...l.slice(0, t), -1, l[i - 1], l[i], l[i + 1] ?? -1]; rows($('rank'), M, s, l);
  put($('ranka'), `<button data-vw="all">${n > s.length ? `See all ${n}` : 'Full ranking'}</button><button data-vw="map" aria-pressed="${V === M}">${V === M ? 'Normal map' : 'Show on the map'}</button>`);
  put($('news'), g.log.slice(0, 40).map((n, j) => `<button data-news="${j}" class="${n.kind}"><time>${UI.when(n.t)}</time><span>${esc(n.text)}</span></button>`).join('') || '<p>Nothing yet.</p>'); };
function goal() { const q = g.goal(), w = g.c.reduce((n, c) => n + c.enemies.length, 0) / 2; if (!q) return `<div class="aim"><b>${g.c.filter(live).length} countries, ${w ? `${w} ${w === 1 ? 'war' : 'wars'}` : 'no wars'}</b><span>The world economy is ${money(g.world)} a year</span></div>`;
  return `<div class="aim"><b>${esc(Sim.purpose(g.opt.mode, g.want()))}</b><span>${q.aim ? `Reach ${money(q.aim)} (now ${money(g.c[g.me].gdp)})` : esc(q.text)}${q.top ? `${q.mine > 0 ? `, worth ${money(q.mine)}` : ''}. ${q.top.me ? q.top.next ? `The next has ${money(q.top.next)}` : 'No one else has any' : `${esc(q.top.n)} leads with ${money(q.top.v)}`}` : ''}${q.left && g.opt.mode !== 'siege' ? `. ${Math.ceil(q.left)} ${Math.ceil(q.left) === 1 ? 'year' : 'years'} left` : ''}</span><u><i style="width:${(q.v * 100).toFixed(1)}%"></i></u></div>`; }
function fly(k) { // go there and show its card. When watching, the ranking stays about the same country
  let i = g.home0(k); if (g.ctl[i] !== k) { i = -1; for (let j = 0; j < N; j++) if (g.ctl[j] === k && (i < 0 || g.pop[j] > g.pop[i])) i = j; } open = open === k ? -1 : k; if (i < 0) return; const w = who; UI.look(i); if (g.me < 0) { pin = { c: UI.cur, k: w }; join(); } UI.view.focus(k, 2.2); UI.refresh(); }

// ---------- the place card: its first row shows what the map shows ----------
UI.first = i => { if (V === V0 || !join()) return ''; const p = read(V), k = g.ctl[i]; let c = css(p.rgb[k]), t;
  if (V.spot) { const v = V.spot(i); t = V.tell(v, i); if (V.fill) c = !cells || cells[i] < 0 ? EMPTY : css(table(V.ramp)[cells[i] * 256 | 0]); } else if (V.cats) t = esc(V.cats[p.cat[k]][1]()); else { if (p.v[k] !== p.v[k]) return ''; t = `${V.s(p.v[k])} <small>#${place(p, k)}</small>`; }
  return `<div class="vr"><span>${V.by === 'land' ? '' : `<i style="background:${c}"></i>`}${V.n}</span><b>${t}</b></div>`; };

// ---------- wiring ----------
UI.draws.push(() => { if (!UI.playing || !join()) return; if (!usable(V)) { set(usable(prev) && prev !== V ? prev : V0); return; } remember(); paint(); legend(); });
UI.starts.push(() => { g = null; if (!join()) return; past.length = 0; open = -1; pin = null; stale++; const s = g.past; if (s) { past.push({ t: s[0], who: s[1], r: Object.fromEntries(s[2].map(([k, a]) => [k, Uint8Array.from(atob(a), c => c.charCodeAt(0))])) }); delete g.past; }
  let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {} const get = (id, d) => { const v = find(id); return v && usable(v) ? v : d; }, gdp = find('gdp'); V = get(o.v, V0); prev = V === V0 ? get('friend', V0) : V0; /* one tap from the normal map: who likes you */ M = get(o.m, gdp); if (!M.f) M = gdp; F = o.f === 'near' || CONTS.includes(o.f) ? o.f : 'all'; paint(true); legend(); });
$('layers').onclick = () => { const e = $('views'); if (e.hidden && join()) chooser(); e.hidden = !e.hidden; $('layers').setAttribute('aria-expanded', !e.hidden); }; $('views').onclick = e => { const b = e.target.closest('[data-v]'); if (b) set(find(b.dataset.v), true); else if (!e.target.closest('button')) $('layers').click(); }; // it can fill a small screen, so a tap beside its buttons closes it
$('flipv').onclick = () => set(prev, true); $('rankb').onclick = () => { if (UI.tab === 'rank') { UI.close(); return; } if (V.f) M = V; UI.show('rank'); };
UI.clicks.push(d => { if (!d.vw) return false; join(); const k = +d.k, act = a => { const r = g.act(a, k); stale++; if (r) UI.note(r); UI.refresh(); };
  if (d.vw === 'row') { fly(k); setTimeout(() => document.querySelector('[data-p].on .rkx')?.scrollIntoView({ block: 'nearest' }), 0); } else if (d.vw === 'improve' || d.vw === 'aid') act(d.vw); else if (d.vw === 'more') { if (k === g.me) UI.show('nation'); else UI.openCountry(k, true); } else if (d.vw === 'f') { F = d.f; lands = false; keep(); UI.refresh(); } else if (d.vw === 'conts') { lands = !lands; UI.refresh(); } else if (d.vw === 'turn') { back = !back; UI.refresh(); $('body').scrollTop = 0; }
  else if (d.vw === 'all') { F = 'all'; UI.show('rank'); } else if (d.vw === 'map') set(V === M ? V0 : M); else if (d.vw === 'bys') { spread = !spread; UI.refresh(); } else if (d.vw === 'by') { spread = false; set(find(d.id)); /* what the panel ranks, the map shows */ } return true; });
UI.keys.unshift(e => { const v = $('views'); if (e.key !== 'Escape' || v.hidden) return false; v.hidden = true; $('layers').setAttribute('aria-expanded', false); return true; });
addEventListener('keydown', e => { if (!UI.playing || e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'v') set(prev, true); else if (e.key === 'r' && V !== V0) $('rankb').click(); });
UI.views = { list: VIEWS, set: id => set(find(id)), get now() { return V; }, get measure() { return M; }, read: v => { join(); return read(v); }, order: (v, f) => { join(); return order(v, f); }, why: k => { join(); return why(k); }, risks: k => { join(); return risks(k); }, normal() { drawn = V0; UI.view.setView?.(null); }, fresh() { stale++; paint(); legend(); }, usable: v => { join(); return usable(v); }, moved: (v, l) => { join(); return moved(v, l); }, sheet };
}
