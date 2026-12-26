// Armies: where they stand, how they march, how they fight, and how they push the border bit by bit.
// Adds its methods to Game from sim.js. No drawing here.
//
// The idea: every army spreads its strength over the land around it, strongest where it stands. In each cell the attacker's
// strength is weighed against the defender's, and the attacker's share of the cell (prog) creeps towards his share of the
// strength. Past one half the cell changes hands, but only next to land he already holds. A cell further ahead gets part of
// the share of the cell before it. So the stripes in front of a front grow deeper with time and fade with distance.
//
// What an army a knows besides the fields in SPEC.md:
//   goal  the enemy cell it wants next, or -1 · wait  the tick when it looks for a goal again · o.near  it stays at a border and leans on the land in reach
//   edge  how its battle goes, -1 losing .. 1 winning · r  damage taken, 1 = an even fight · foes, fw  enemies in the battle and how close they are, 0 to 1.2
//   e  the part of its strength it can use now, from readiness and supply · A, D  attack and defence in the open, in rough land, in cities · air, guard  aircraft and air defence
//   pass  on its way home through foreign land · auto  led by a general · road  km in one tick on good roads, set by its slowest troops
//   mil  militia: people who took up arms when their land was invaded · calm  how long it has seen no enemy
// What others may ask: force(cell, k) = [friends, enemies] around a cell, fed(a), eta(a), route(id, to), plan(a, cell), zone(cell), crow(cell, cell) km, seat(k), order0(k), lines = enemy cells along each front
(function (root) {
'use strict';
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim, { Game, T, NT, LANDS, GOVS, LOG, Q, QI, CLOCK, clamp, sum } = Sim;
const NONE = 255, IDLE = 254, TANK = 1, AIR = 3, GUARD = 4, SHIP = 5, DRONE = 6;
const FRONT = .064, // how fast the share of a cell follows the strength there, per tick
  PASS = .68,      // the part of its share that a cell hands on to the cell behind it
  BLOOD = .0085, NERVE = .02, // men and readiness lost per tick in an even fight
  BREAK = .18,     // an army runs when its readiness falls below this
  CUT = 5200;      // no supply arrives over roads longer than this
const RUN = [58, 84, 58, 0, 62, 0, 0], runs = n => T[n].road || RUN[n]; // how far each kind of troops gets in one tick on good roads, in km. 0: it flies along and holds nobody up. T[n].road: another number for another time
const MOVE = Float32Array.from(LANDS, l => l.move), ROAD = MOVE.map(v => v ** .7), SLOW = MOVE.map(v => v ** .45), DEF = Float32Array.from(LANDS, l => l.def), HALF = a => a.map(v => Math.min(v, 1 + (v - 1) / 2)), MOVE2 = HALF(MOVE), SLOW2 = HALF(SLOW), DEF2 = HALF(DEF); // the second ones: for mountain troops

// ---------- searching the land ----------
const HQ = new Int32Array(400000), HK = new Float64Array(400000); let hn = 0;
const heap = {
  clear() { hn = 0; }, get size() { return hn; },
  push(v, k) { let i = hn++; while (i) { const p = i - 1 >> 1; if (HK[p] <= k) break; HQ[i] = HQ[p]; HK[i] = HK[p]; i = p; } HQ[i] = v; HK[i] = k; },
  pop() { const r = HQ[0]; if (--hn) { const v = HQ[hn], k = HK[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && HK[c + 1] < HK[c]) c++; if (HK[c] >= k) break; HQ[i] = HQ[c]; HK[i] = HK[c]; i = c; } HQ[i] = v; HK[i] = k; } return r; } };
Sim.heap = heap;
// One search at a time uses these. A cell with cost -1-c is done and lies c away, from leads back to the start.
let cost = null, from = null, seen = null, stamp = 0; const TOLL = new Float32Array(256), ZC = new Uint16Array(4096), ZD = new Float32Array(4096);
const scratch = n => { if (!cost || cost.length < n) { cost = new Float64Array(n); from = new Int32Array(n); seen = new Int32Array(n); stamp = 0; } stamp++; };
const trail = (a, b) => { const p = []; for (let i = b; i !== a; i = from[i]) p.push(i); return p.reverse(); };

const SUM = new Float64Array(2 * NT), BIN = 52; // the search for supply roads goes in steps of 52 km
const blank = () => { // every army has the same fields in the same order from the start, also those that only fleets or a few armies use, and broken numbers where numbers will be broken: that is much quicker for the browser
  const a = { id: 0, k: 0, f: 0, n: '', i: 0, s: -1, x: .5, y: .5, px: .5, py: .5, u: null, q: null, org: .5, sup: .5, dig: .5, o: null, path: null, go: .5, auto: true, hit: 0, foes: null, gone: false, goal: -1, since: 0, wait: 0, shun: -1, shunT: 0, redo: 0, pass: false, ferried: 0, mil: 0, calm: 0, road: 58.5,
    A: null, D: null, W: null, P: .5, R: .5, e: .5, ram: .5, air: .5, guard: .5, E: .5, fly: .5, fw: null, att: false, r: .5, edge: .5, job: null, food: .5, foodT: -99,
    share: undefined, trip: undefined, at: undefined, was: undefined, shore0: undefined, way: undefined, mask: undefined, port: undefined, to: undefined, far: undefined, mine: undefined, sight: undefined, near0: undefined, fire: undefined, lame: undefined, hot: undefined, bar: undefined, met: undefined, raid: undefined, thin: undefined };
  a.org = a.sup = 1; a.go = a.P = a.R = a.ram = a.air = a.guard = a.E = a.fly = a.r = a.edge = 0; return a; };
const ORD = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const some = p => !!p && p.length > 0, HAUL = c => (1250 + 380 * c.lv[LOG]) * (c.deep || 1); // how far supplies reach, in km of good road

Object.assign(Game.prototype, {
  // ---- the land armies walk on ----
  spots() { // each cell as a point on the globe in km, for quick straight distances
    const { nb, N, X, W, lat } = this.map; if (nb.spots) return nb.spots; const S = nb.spots = new Float64Array(3 * N), q = Math.PI / 180;
    for (let i = 0; i < N; i++) { const a = lat[i] * q, b = X[i] / W * 2 * Math.PI, c = 6371 * Math.cos(a); S[3 * i] = c * Math.cos(b); S[3 * i + 1] = c * Math.sin(b); S[3 * i + 2] = 6371 * Math.sin(a); }
    return S; },
  crow(i, j) { // straight distance in km
    const S = this.map.nb.spots || this.spots(), x = S[3 * i] - S[3 * j], y = S[3 * i + 1] - S[3 * j + 1], z = S[3 * i + 2] - S[3 * j + 2]; return Math.sqrt(x * x + y * y + z * z); },
  hops() { // km from each cell to each neighbour, in the order of nb
    const { nb, off, N } = this.map; if (nb.km) return nb.km; const L = nb.km = new Float32Array(nb.length);
    for (let i = 0; i < N; i++) for (let j = off[i]; j < off[i + 1]; j++) L[j] = Math.max(8, this.crow(i, nb[j]));
    return L; },
  isles() { // which cells hang together over land
    const { nb, off, N } = this.map; if (nb.isle) return nb.isle; const I = nb.isle = new Int32Array(N).fill(-1), q = new Int32Array(N); let n = 0;
    for (let s = 0; s < N; s++) if (I[s] < 0) { let a = 0, b = 1; q[0] = s; I[s] = n; while (a < b) { const v = q[a++]; for (let j = off[v]; j < off[v + 1]; j++) if (I[nb[j]] < 0) { I[nb[j]] = n; q[b++] = nb[j]; } } n++; }
    return I; },
  zone(i) { // the cells within 460 km over land, nearest first: { c: cells, d: km }
    const { nb, off, N } = this.map, Z = nb.zone ??= new Array(N); if (Z[i]) return Z[i]; const L = this.hops(); scratch(N); heap.clear(); heap.push(i, 0); cost[i] = 0; seen[i] = stamp; let n = 0;
    while (heap.size) { const v = heap.pop(), g = cost[v]; if (g < 0) continue; cost[v] = -1 - g; ZC[n] = v; ZD[n++] = g;
      for (let j = off[v]; j < off[v + 1]; j++) { const w = nb[j], k = g + L[j]; if (k < 460 && (seen[w] !== stamp || k < cost[w])) { seen[w] = stamp; cost[w] = k; heap.push(w, k); } } }
    return Z[i] = { c: ZC.slice(0, n), d: ZD.slice(0, n) }; },
  side(k, h) { return h === k || this.ally[k * this.map.K + h] > 0; }, // land this country's troops may use
  toll(k, pass) { // what a km costs in each country's land. pass: 0 other countries are closed, 1 or true walk through anyone, 2 only friendly land
    const { K } = this.map, { ally, war, c } = this, o = k * K;
    for (let h = 0; h < K; h++) TOLL[h] = h === k || ally[o + h] ? 1 : pass === 2 ? 0 : war[o + h] ? 2.4 : c[h].fallen ? 1.5 : pass ? 3 : 0;
    return TOLL; },
  way(k, a, b, pass) { // quickest way over land from cell a to cell b as a list of cells, or null
    if (a === b) return []; const { nb, off, N, land, bank } = this.map, I = this.isles(), { ctl } = this; if (!(a >= 0 && b >= 0) || I[a] !== I[b]) return null; const F = this.toll(k, pass); if (!F[ctl[b]]) return null;
    const L = this.hops(), S = this.spots(), bx = S[3 * b], by = S[3 * b + 1], bz = S[3 * b + 2]; scratch(N); heap.clear(); cost[a] = 0; from[a] = -1; seen[a] = stamp; heap.push(a, 0);
    while (heap.size) { const v = heap.pop(), g = cost[v]; if (v === b) return trail(a, b); if (g < 0) continue; cost[v] = -1 - g;
      for (let j = off[v]; j < off[v + 1]; j++) { const w = nb[j], f = F[ctl[w]]; if (!f || seen[w] === stamp && cost[w] < 0) continue; const c = g + (L[j] * MOVE[land[w]] + (bank && bank[j] ? 40 : 0)) * f;
        if (seen[w] !== stamp || c < cost[w]) { seen[w] = stamp; cost[w] = c; from[w] = v; const x = S[3 * w] - bx, y = S[3 * w + 1] - by, z = S[3 * w + 2] - bz; heap.push(w, c + .98 * Math.sqrt(x * x + y * y + z * z)); } } }
    return null; },
  roam(k, a, pass, max, f) { // look at the cells around a, nearest first, until f says yes. trail(a, cell) then gives the way. f must not start another search
    const { nb, off, N, land } = this.map, { ctl } = this, F = this.toll(k, pass), L = this.hops(); scratch(N); heap.clear(); cost[a] = 0; from[a] = -1; seen[a] = stamp; heap.push(a, 0);
    while (heap.size) { const v = heap.pop(), g = cost[v]; if (g < 0) continue; if (g > max) return -1; cost[v] = -1 - g; if (f(v, g)) return v;
      for (let j = off[v]; j < off[v + 1]; j++) { const w = nb[j], t = F[ctl[w]]; if (!t || seen[w] === stamp && cost[w] < 0) continue; const c = g + L[j] * MOVE[land[w]] * t; if (seen[w] !== stamp || c < cost[w]) { seen[w] = stamp; cost[w] = c; from[w] = v; heap.push(w, c); } } }
    return -1; },
  bend(d) { const W = this.map.W; return d > W / 2 ? d - W : d < -W / 2 ? d + W : d; },
  place(a) { // an army that was put into another cell stands there. One that is walking stays where it is
    const { X, Y, W } = this.map; if (a.s >= 0 || a.i < 0) return; if (Math.hypot(this.bend(a.x - X[a.i]), a.y - Y[a.i]) > 16) { a.x = X[a.i]; a.y = Y[a.i]; a.go = 0; } a.x = (a.x + W) % W; },

  // ---- raising and counting troops ----
  army(id) { return this.armies.find(a => a.id === id); },
  raise(k, i, u, q, x) {
    const { X, Y } = this.map, f = x && x.f ? 1 : 0, no = this.c[k].made ??= [0, 0];
    const a = Object.assign(blank(), { id: this.nextArmy++, k, f, n: ORD(++no[f]) + (f ? ' Fleet' : ' Army'), i, x: X[i], y: Y[i], px: X[i], py: Y[i], u: Array.from(u), q: Array.from(q), o: { k: 'hold' }, auto: k !== this.me }, x);
    this.armies.push(a); this.host[k].push(a); return this.arm(a); },
  pool(a, n, q, lv) { const u = a.u[n]; if (u + q > 1e-9) a.q[n] = u < 1e-9 ? lv : a.q[n] === lv ? lv : QI((u * Q(a.q[n]) + q * Q(lv)) / (u + q)); a.u[n] += q; }, // more troops of one kind
  join(a, n, q, lv) { this.pool(a, n, q, lv); },
  arm(a) { // its strength in the open, in rough land and in cities: A attack, D defence, W the part of the attack that flies, ram the part of tanks in the open
    const c = this.c[a.k], A = a.A ??= [0, 0, 0], D = a.D ??= [0, 0, 0], F = a.W ??= [0, 0, 0]; A[0] = A[1] = A[2] = D[0] = D[1] = D[2] = F[0] = F[1] = F[2] = 0; a.air = a.guard = 0; let tank = 0;
    for (let n = 0; n < NT; n++) { if (n === SHIP || !a.u[n]) continue; const v = a.u[n] * Q(a.q[n]) * this.edge1(c, n), x = T[n].atk, y = T[n].def, w = n === AIR ? 1 : n === DRONE && !T[DRONE].road ? .6 : 0; for (let z = 0; z < 3; z++) { A[z] += v * x[z]; D[z] += v * y[z]; F[z] += v * x[z] * w; }
      if (n === AIR) { a.air += v * .5; a.guard += v * .12; } else if (n === DRONE) a.air += T[DRONE].road ? 0 : v * .05; else if (n === GUARD) a.guard += v * .8; else if (n === TANK) tank = v * x[0]; }
    a.ram = tank / (A[0] + 1e-9); a.P = a.f ? a.u[SHIP] * Q(a.q[SHIP]) * 1.5 * this.edge1(c, SHIP) : (A[0] + D[0]) / 2; a.R = clamp(110 + 42 * Math.log(1 + a.P), 140, 450);
    let v = 90; for (let n = 0; n < NT; n++) if (runs(n) && a.u[n] * Q(a.q[n]) * this.edge1(c, n) * (T[n].atk[0] + T[n].def[0]) > .32 * a.P) v = Math.min(v, runs(n) + 4 * (a.q[n] - 3)); a.road = v; return this.edge0(a); },
  edge0(a) { a.e = (.35 + .65 * a.org) * (.4 + .6 * a.sup) * (a.k === this.me ? this.grade.might : 1); if (this.camps && !a.f && this.ctl[a.i] === a.k) a.e *= 1 + this.camps[a.i]; return a; }, // how much of its strength it can use: tired or hungry troops fight badly
  tot(k) { // a country's totals are always the sum of its armies
    const { u, q } = this.c[k]; SUM.fill(0); for (const a of this.host[k]) if (!a.gone) for (let n = 0; n < NT; n++) { const v = a.u[n]; if (v) { SUM[n] += v; SUM[n + NT] += v * Q(a.q[n]); } } for (let n = 0; n < NT; n++) { u[n] = SUM[n]; if (u[n] > 1e-6) q[n] = QI(SUM[n + NT] / u[n]); } },
  count(few) { // add up every country from its armies. few: countries at peace only every fourth tick, unless troops wear down on foreign land
    const H = this.host ??= this.c.map(() => []), away = new Uint8Array(H.length); let out = false; for (const l of H) l.length = 0; for (const a of this.armies) if (a.gone) out = true; else { H[a.k].push(a); if (a.s < 0 && this.own[a.i] !== a.k) away[a.k] = 1; } if (out) this.armies = this.armies.filter(a => !a.gone);
    for (let k = 0; k < H.length; k++) if (!few || k === this.me || (k + this.t) % 4 === 0 || this.c[k].enemies.length || away[k]) this.tot(k); },
  muster() { // the armies every country starts with, placed near its capital, its cities and its rivals
    const { K, off, nb, cities, coast } = this.map, { ctl, c, rel } = this, U = c.map(a => [...a.u]), QQ = c.map(a => [...a.q]); this.hops(); this.isles(); this.armies = []; this.nextArmy = 1; this.host = c.map(() => []);
    const edge = c.map(() => new Map()); for (let i = 0; i < ctl.length; i++) { const k = ctl[i]; for (let j = off[i]; j < off[i + 1]; j++) { const b = ctl[nb[j]]; if (b !== k && rel[k * K + b] < -22) { let e = edge[k].get(b); if (!e) edge[k].set(b, e = []); if (e[e.length - 1] !== i) e.push(i); } } }
    const town = c.map(() => []); for (const q of cities) town[ctl[q.i]].push(q); for (const l of town) l.sort((x, y) => y.p - x.p);
    for (const a of c) { a.made = [0, 0]; if (!a.alive || a.fallen) continue; const k = a.i, u = U[k], q = QQ[k], cap = this.seat(k), mine = k === this.me; if (cap < 0) continue;
      const P = this.P(k) - this.part(k, SHIP), n = clamp(Math.round(.5 + Math.log2(1 + P / 14)), 1, 9), posts = [{ i: cap, w: 1.3 }], want = [];
      if (!mine) for (const [b, e] of edge[k]) { const w = -rel[k * K + b] / 60 * Math.min(1.6, .5 + this.P(b) / (P + 1)); want.push({ i: e[e.length >> 1], w: .6 + w }); if (e.length > 24) want.push({ i: e[e.length >> 2], w: .35 + w }, { i: e[e.length * 3 >> 2], w: .35 + w }); }
      for (const t of town[k].slice(0, 14)) want.push({ i: t.i, w: (.35 + Math.sqrt(t.p) * .12) * (mine ? 1 / (1 + this.crow(t.i, cap) / 1500) : 1) }); // the player's armies wait at home
      want.sort((x, y) => y.w - x.w); for (const gap of [420, 200, 60]) for (const w of want) if (posts.length < n && !posts.some(p => p.i === w.i || this.crow(p.i, w.i) < gap)) posts.push(w);
      const sent = this.map.posts?.[k], left = u.slice(); if (sent) { for (const [i, m, t, w] of sent) if (i !== cap && ctl[i] === k) { const v = u.map((x, n) => n === SHIP ? 0 : x * (n === TANK ? t : n === AIR ? w : m) / 100); v.forEach((x, n) => left[n] -= x); this.raise(k, i, v, q); } left[SHIP] = 0; if (sum(left) > .1) this.raise(k, cap, left.map(x => Math.max(0, x)), q); posts.length = 0; } /* where they really stood. The rest is at the capital */ const all = sum(posts.map(p => p.w)); for (const p of posts) { const v = u.map((x, m) => m === SHIP ? 0 : x * p.w / all); if (sum(v) > 0) this.raise(k, p.i, v, q); }
      if (u[SHIP] >= .5) { const l = town[k].filter(t => coast[t.i]).slice(0, 8), m = clamp(Math.round(u[SHIP] / 30), 1, 4), at = []; for (const t of l) if (at.length < m && !at.some(i => this.crow(i, t.i) < 400)) at.push(t.i); if (!at.length) { const s = this.shore(k); if (s.length) at.push(s[0]); } for (const i of at) this.raise(k, i, u.map((x, m) => m === SHIP ? x / at.length : 0), q, { f: 1 }); } }
    this.count(); },
  seat(k) { // the cell of the capital, or the most populous one it still holds, or -1
    const i = this.home0(k); if (this.ctl[i] === k) return i; let b = -1; for (let j = 0; j < this.map.N; j++) if (this.ctl[j] === k && (b < 0 || this.pop[j] > this.pop[b])) b = j; return b; },
  arrive(a, n, q, lv, at = -1) { // new troops join the army standing there, or form a new one. Returns that army
    if (!(q > 0)) return; const k = a.i, H = this.host[k], u = [0, 0, 0, 0, 0, 0, 0], v = a.lv.slice(0, NT); u[n] = q; v[n] = lv;
    if (n === SHIP) { let f = H.find(x => x.f && !x.gone); if (f) { this.pool(f, n, q, lv); this.arm(f); } else { const s = this.shore(k); if (!s.length) return; const t = this.map.cities.find(t => this.ctl[t.i] === k && this.map.coast[t.i]); f = this.raise(k, t ? t.i : s[0], u, v, { f: 1 }); } this.tot(k); return f; }
    const i = at >= 0 && this.ctl[at] === k ? at : this.seat(k); if (i < 0) return;
    let best = null, bd = 130; for (const x of H) if (!x.f && !x.gone && !x.mil && x.s < 0 && x.o.k !== 'flee') { const d = this.crow(x.i, i); if (d < bd) { bd = d; best = x; } }
    if (best) { this.pool(best, n, q, lv); this.arm(best); } else best = this.raise(k, i, u, v); this.tot(k); return best; },
  each(k, f) { for (const a of this.host[k]) if (!a.gone) f(a); },
  age(a, f) { this.each(a.i, x => { for (let n = 1; n < NT; n++) x.u[n] *= 1 - f; }); for (let n = 1; n < NT; n++) a.u[n] *= 1 - f; }, // equipment wears out
  wise(k, id) { return this.knows !== undefined && this.knows(k, id); }, // know-how from the research tree
  hurt(a, f) { const had = a.u[0]; for (let n = 0; n < NT; n++) if (T[n].loss) a.u[n] *= 1 - Math.min(.25, f * T[n].loss * (n === 0 && this.wise(a.k, 'medic') || n === TANK && this.wise(a.k, 'repair') ? .75 : 1)); this.bury(a, had - a.u[0]); },
  bury(a, d) { // soldiers who fell in the player's wars. c[k].fell = [ours, theirs] in thousands, kept while k is or was at war with the player
    const { me, c } = this; if (me < 0 || !(d > 0) || !a.foes) return; if (a.k !== me) { if (c[a.k].fell && a.foes.some(x => x.k === me)) c[a.k].fell[1] += d; return; } const l = new Set(a.foes.map(x => x.k)); for (const k of l) if (c[k].fell) c[k].fell[0] += d / l.size; },
  lose(a, f) { this.each(a.i, x => { if (!x.f) this.hurt(x, Math.min(.05, f)); }); this.tot(a.i); },
  cut(a, n, q) { const t = a.u[n]; if (!t) return; const f = clamp(1 - q / t, 0, 1); this.each(a.i, x => { x.u[n] *= f; this.arm(x); }); this.tot(a.i); },
  refit(a, n, d, max) { this.each(a.i, x => { if (x.q[n] < max) x.q[n] = Math.min(max, x.q[n] + d); }); this.tot(a.i); },
  gone(k) { for (const a of this.armies) if (a.k === k) a.gone = true; this.c[k].u.fill(0); if (this.host) this.host[k] = []; },

  // ---- orders ----
  order(ids, k, arg = {}) { // for the player and for generals: '' if at least one army obeys, or the reason why not
    const l = [].concat(ids).map(id => this.army(id)).filter(a => a && !a.gone), used = []; let why = 'No army is selected.', ok = false;
    for (const a of l) { if (a.o.k === 'flee') { why = `${a.n} is falling back. It will listen again once it has rested.`; continue; }
      const r = this.tell(a, k, k === 'go' && l.length > 1 && !a.f && arg.i >= 0 ? { ...arg, i: this.aside(arg.i, used) } : arg); if (r) why = r; else ok = true; }
    return ok ? '' : why; },
  aside(i, used) { // several armies sent to one place stand next to each other, not on top of each other
    const z = this.zone(i), h = this.ctl[i]; let b = i; if (used.length) for (let m = 0; m < z.c.length && z.d[m] < 330; m++) { const j = z.c[m]; if (this.ctl[j] === h && !used.some(u => this.crow(u, j) < 95)) { b = j; break; } } used.push(b); return b; },
  tell(a, k, arg = {}) { // give one army an order: '' or the reason why it cannot be done
    const { K } = this.map; if (a.gone) return 'This army no longer exists.';
    if (a.f) return this.sail ? this.sail(a, k, arg) : k === 'hold' ? (a.o = { k }, '') : 'Fleets stay in port for now.';
    if (a.s >= 0) return this.ferry && k === 'go' ? this.ferry(a, arg.i) : `${a.n} is at sea.`;
    if (k === 'hold') { a.o = { k }; a.path = null; a.goal = -1; a.redo = 0; return ''; }
    if (k === 'take') { const b = arg.b ?? null; if (b != null && !this.war[a.k * K + b]) return `You are not at war with ${this.c[b].name}.`; if (b == null && !this.c[a.k].enemies.length) return 'You are not at war with anyone.';
      a.o = b == null ? { k } : { k, b }; a.path = null; a.goal = -1; a.wait = 0; a.ferried = 0; return ''; }
    if (k === 'go') { const w = this.plan(a, arg.i), h = this.ctl[arg.i]; if (!w.p) return w.sea && this.ferry ? this.ferry(a, arg.i) : w.why;
      a.o = this.war[a.k * K + h] ? { k, i: arg.i, b: h } : { k, i: arg.i }; a.goal = a.o.b != null ? arg.i : -1; this.lead(a, w.p); return ''; }
    if (k === 'police') { const i = arg.i ?? this.unrest(a); if (!(i >= 0)) return 'You hold no restless land.'; if (this.ctl[i] !== a.k) return 'You can only keep order in land that you hold.';
      const w = this.plan(a, i); if (!w.p) return w.sea && this.ferry ? this.ferry(a, i) : w.why; a.o = { k, i }; a.goal = -1; this.lead(a, w.p); return ''; }
    if (k === 'rest') { const p = this.refuge(a, 0); a.o = { k, i: some(p) ? p[p.length - 1] : a.i }; a.goal = -1; if (p) this.lead(a, p); else a.path = null; return ''; }
    if (k === 'join') { const b = this.army(arg.id); if (!b || b.gone || b === a) return 'There is no army to join.'; if (b.k !== a.k || b.f || b.s >= 0) return 'These two cannot join.';
      const p = this.way(a.k, a.i, b.i); if (!p) return 'They cannot reach each other over land.'; a.o = { k, id: b.id }; a.goal = -1; this.lead(a, p); return ''; }
    return 'Unknown order.'; },
  plan(a, i) { // can it go there over land? { p: cells or null, why, foe: the country it would attack or that is in the way, sea: only ships can help }
    const { K } = this.map, { ctl, war, c } = this, o = a.k * K, no = (why, foe = -1, sea = false) => ({ p: null, why, foe, sea }); if (!(i >= 0)) return no('Armies need land under their feet.');
    const h = ctl[i], shut = x => !this.side(a.k, x) && !war[o + x] && !c[x].fallen; if (shut(h)) return no(`You are not at war with ${c[h].name}.`, h);
    const p = this.way(a.k, a.i, i); if (p) { const j = p.find(j => war[o + ctl[j]]); return { p, why: '', foe: j == null ? -1 : ctl[j], sea: false }; }
    const q = this.way(a.k, a.i, i, 1), x = q ? q.find(j => shut(ctl[j])) : null; if (x == null) return no('There is no way over land.', -1, true);
    return no(`The way leads through ${c[ctl[x]].name}. You need an alliance to cross it, or a war.`, ctl[x], true); },
  lead(a, p) { a.path = p; a.redo = 0; if (p.length) a.dig = 0; }, // start walking along a new way
  split(id, f = .5) { // part of an army forms a new one. f is a share, or a list with a share for each kind of troops
    const a = this.army(id); if (!a || a.gone || a.s >= 0 && !a.f || a.o.k === 'flee' || a.P < 1) return 0;
    const u = a.u.map((v, n) => v * clamp(Array.isArray(f) ? f[n] || 0 : f, 0, 1)); if (!(sum(u) > 0) || !(sum(a.u) - sum(u) > 1e-6)) return 0; for (let n = 0; n < NT; n++) a.u[n] -= u[n];
    const b = this.raise(a.k, a.i, u, a.q, { f: a.f, s: a.s, x: a.x, y: a.y, px: a.x, py: a.y, org: a.org, sup: a.sup, dig: a.dig, auto: a.auto }); this.arm(a); if (a.f) return b.id;
    const { nb, off } = this.map, h = this.ctl[a.i]; let j = -1, v = 9; if (this.side(a.k, h)) for (let m = off[a.i]; m < off[a.i + 1]; m++) if (this.ctl[nb[m]] === h && this.prog[nb[m]] < v) { v = this.prog[nb[m]]; j = nb[m]; } // it steps aside, so both can be seen
    if (j >= 0) { b.o = { k: 'go', i: j }; b.path = [j]; } return b.id; },
  quick(id, ask) { // the fast part of an army goes ahead: its tanks, up to as much strength in aircraft, and as many soldiers as ride along without slowing it. ask: only tells how much faster it would be, 0 when that makes no sense
    const a = this.army(id); if (!a || a.gone || a.f || a.mil || a.s >= 0 || a.trip || a.o.k === 'flee' || !(a.u[TANK] > 0)) return 0; const c = this.c[a.k], p = n => a.u[n] * Q(a.q[n]) * this.edge1(c, n) * (T[n].atk[0] + T[n].def[0]) / 2, tank = p(TANK), wing = Math.min(.5, tank / Math.max(1e-9, p(AIR))), fast = tank + p(AIR) * wing;
    const road = Math.min(90, runs(TANK) + 4 * (a.q[TANK] - 3)), lift = 9 * (c.lv[LOG] - 3); if (tank < 1 || a.P - fast < 1 || road < a.road + 8) return 0; return ask ? (road + lift) / (a.road + lift) - 1 : this.split(id, [Math.min(.5, .12 * fast / Math.max(1e-9, p(0))), 1, 0, wing, 0, 0, 0]); },
  merge(ids) { // the first army takes in the others. Those further away walk to it
    const l = ids.map(id => this.army(id)).filter(a => a && !a.gone), a = l.shift(); if (!a || !l.length) return 'Choose at least two armies.'; let n = 0, why = 'They are too far apart.';
    for (const b of l) { if (b === a) continue; if (b.f !== a.f || b.k !== a.k) { why = 'Armies and fleets cannot join.'; continue; } if (b.s >= 0 !== a.s >= 0) { why = 'One of them is at sea.'; continue; }
      if (b.o.k === 'flee' || a.o.k === 'flee') { why = `${(b.o.k === 'flee' ? b : a).n} is falling back.`; continue; } if (b.i === a.i || this.crow(a.i, b.i) < 110) { this.absorb(a, b); n++; } else if (!a.f && a.s < 0) { const r = this.tell(b, 'join', { id: a.id }); if (r) why = r; else n++; } }
    this.count(); return n ? '' : why; },
  absorb(a, b) { const w = b.P / Math.max(1e-9, a.P + b.P); for (let n = 0; n < NT; n++) if (b.u[n]) this.pool(a, n, b.u[n], b.q[n]); a.org += (b.org - a.org) * w; a.sup += (b.sup - a.sup) * w; a.dig *= 1 - w; b.gone = true; b.u = b.u.map(() => 0); if (a.mil && !b.mil) { a.mil = 0; a.n = b.n; } this.arm(a); },
  crossing(a, p) { // ticks an army needs for a way: marching, and waiting while the front moves through enemy land
    const { K, land, nb, off } = this.map, { ctl, war, pop } = this, L = this.hops(), v = Math.max(5, this.pace(a)); let t = 0, i = a.i; const up = this.wise(a.k, 'alpine'), M = up ? MOVE2 : MOVE, B = up ? SLOW2 : SLOW;
    for (const j of p) { let e = off[i]; while (e < off[i + 1] && nb[e] !== j) e++; t += (e < off[i + 1] ? L[e] : 90) * M[land[j]] / v; if (war[a.k * K + ctl[j]]) t += 7 * B[land[j]] * (1 + .1 * Math.min(12, pop[j])); i = j; } return t; },
  eta(a) { return some(a.path) ? Math.max(1, Math.ceil(this.crossing(a, a.path))) : 0; }, // ticks until it arrives
  route(id, to = {}) { // what a move would look like, without changing anything: { ok, why, pts, days, sea, foe }
    const a = typeof id === 'object' ? id : this.army(id), { X, Y, W, H, cell } = this.map, no = (why, foe = -1, sea = false) => ({ ok: false, why, pts: [], days: 0, sea, foe });
    if (!a || a.gone) return no('No army is selected.'); if (a.f) return no('Fleets stay in port for now.'); if (a.s >= 0) return no(`${a.n} is at sea.`, -1, true); if (a.o.k === 'flee') return no(`${a.n} is falling back. It will listen again once it has rested.`);
    let i = to.i; if (i == null) { const x = Math.floor((to.x % W + W) % W), y = Math.floor(to.y); i = y >= 0 && y < H ? cell[y * W + x] - 1 : -1; } const w = this.plan(a, i); if (!w.p) return no(w.why, w.foe, w.sea);
    const pts = [[a.x, a.y]]; let x = a.x; for (const j of w.p) { x += this.bend(X[j] - x); pts.push([x, Y[j]]); } let [px, py] = pts[0]; for (let n = 1; n < pts.length - 1; n++) { const [cx, cy] = pts[n], [nx, ny] = pts[n + 1]; pts[n] = [(px + 2 * cx + nx) / 4, (py + 2 * cy + ny) / 4]; px = cx; py = cy; }
    return { ok: true, why: '', pts, days: Math.max(1, Math.round(this.crossing(a, w.p) * CLOCK.day)), sea: false, foe: w.foe }; },

  // ---- where the fronts are ----
  scan() { // every sixth tick: the enemy cells along each front, and the pockets that are lost
    const { N, K, nb, off, home } = this.map, { ctl, war, ally, c } = this, F = this.lines ??= new Map(), gate = this.gate ??= new Uint8Array(K * K), G = this.grip ??= new Float32Array(N), cut = this.cut0 ??= new Uint8Array(N), doom = this.doom ??= [];
    for (const l of F.values()) l.length = 0; gate.fill(0); doom.length = 0; let any = false; for (const a of c) if (a.alive && a.enemies.length) { any = true; for (const h of a.enemies) for (let q = 0; q < K; q++) if (q === a.i || q !== h && ally[a.i * K + q]) gate[h * K + q] = 1; } if (!any) return F; // gate: an enemy of h can stand in q
    const men = this.men0 ??= new Uint8Array(N), V = this.vis0 ??= new Int32Array(N); let vs = this.visN || 0; const first = vs; for (const a of this.armies) if (!a.f && !a.gone && a.s < 0 && a.o.k !== 'flee') men[a.i] = 1;
    const rival = (i, h) => { let e = -1, n = 0; for (let j = off[i]; j < off[i + 1]; j++) { const q = ctl[nb[j]]; if (!war[q * K + h]) continue; let m = 0; for (let x = off[i]; x < off[i + 1]; x++) if (ctl[nb[x]] === q) m++; if (m > n) { n = m; e = q; } } return e; };
    if (this.rimT !== this.t) this.border(); const rim = this.rim; G.fill(0); for (let r = 0; r < this.rims; r++) { const i = rim[r], h = ctl[i], o = h * K, e = off[i + 1]; if (!c[h].enemies.length) continue;
      let n = 0; for (let j = off[i]; j < e; j++) { const q = ctl[nb[j]]; if (q === h || !gate[o + q]) continue; n++; let l = F.get(q * K + h); if (!l) F.set(q * K + h, l = []); if (l[l.length - 1] !== i) l.push(i); } G[i] = n / (e - off[i]); if (!n) continue;
      if (cut[i] >= 30) { const r = rival(i, h); if (r >= 0) doom.push(i, r); continue; } if (G[i] < .5 || V[i] > first) continue;
      const q = [i], s = ++vs; V[i] = s; let ok = true, out = false; // small leftovers behind the front, cut out of a larger piece of land, with no army inside
      for (let m = 0; m < q.length && ok; m++) { const v = q[m]; if (men[v]) ok = false; for (let j = off[v]; j < off[v + 1]; j++) { const w = nb[j], x = ctl[w]; if (x !== h) { if (!gate[o + x]) ok = false; else if (home[w] === home[v]) out = true; } else if (V[w] !== s) { V[w] = s; q.push(w); if (q.length > 6) { ok = false; break; } } } }
      if (ok && out) for (const v of q) { const r = rival(v, h); if (r >= 0) doom.push(v, r); } }
    this.visN = vs; for (const a of this.armies) men[a.i] = 0; return F; },
  border() { // the cells with a foreign neighbor, when the sums of this tick have not found them already
    const { N, nb, off } = this.map, { ctl } = this, rim = this.rim ??= new Uint16Array(N); let m = 0; for (let i = 0; i < N; i++) for (let j = off[i], h = ctl[i]; j < off[i + 1]; j++) if (ctl[nb[j]] !== h) { rim[m++] = i; break; } this.rims = m; this.rimT = this.t; },
  force(i, k) { // strength around a cell as country k sees it: [friends, enemies]
    const { K } = this.map, { war, ally } = this, o = k * K; let f = 0, e = 0;
    for (const a of this.live || this.armies) { if (a.f || a.gone || a.s >= 0) continue; const foe = war[o + a.k]; if (!foe && a.k !== k && !ally[o + a.k]) continue; const d = this.crow(a.i, i); if (d > 430) continue; const v = a.P * a.e * (1 - d / 560) * (a.o.k === 'flee' ? .3 : 1); if (foe) e += v; else f += v; } return [f, e]; },
  next(a) { // attack orders: pick the next piece of enemy land. Near, valuable, within our strength and not already taken care of
    const { K, land } = this.map, { ctl, own, war, ally, pop, fort } = this, k = a.k, b = a.o.b, F = this.lines || this.scan(), I = this.isles(), isle = I[a.i], C = [], V = [], S = [], mates = [], shun = this.t < (a.shunT || 0) ? a.shun : -1; let first = 1e9;
    if (war[k * K + ctl[a.i]]) { a.goal = a.i; a.since = this.t; a.path = null; return true; } // just landed: first the ground it stands on
    for (const x of this.host[k]) if (x !== a && x.goal >= 0 && !x.f && !x.gone && x.s < 0) mates.push(x.goal);
    for (const h of b != null ? [b] : this.c[k].enemies) if (war[k * K + h]) for (let q = 0; q < K; q++) if (q === k || ally[k * K + q]) for (const v of F.get(q * K + h) || []) if (ctl[v] === h && I[v] === isle) { const d = this.crow(a.i, v); C.push(v); S.push(d); if (d < first) first = d; }
    for (let n = 0; n < C.length; n++) { const v = C[n], h = ctl[v], cap = this.home0(h), c = this.cityAt(v);
      let s = (.5 + .7 * Math.sqrt(pop[v]) + (c && c.p > .8 * CLOCK.town ? .8 : 0) + (v === cap ? 2.5 : 0) + (own[v] === k ? .9 : 0) + 1.7 * this.grip[v] + 1.5 / (1 + this.crow(v, cap) / 500)) / (1 + (S[n] - .7 * first) / 260); // a long way to the front counts less than a detour along it
      if (a.o.at >= 0) s /= 1 + this.crow(v, a.o.at) / 800; for (const g of mates) { const d = this.crow(g, v); if (d < 280) s *= .2 + .75 * d / 280; } if (shun >= 0 && this.crow(shun, v) < 130) s *= .25; V.push(s); }
    let wait = null; for (let n = 0; n < 4; n++) { let m = -1; for (let j = 0; j < C.length; j++) if (V[j] > 0 && (m < 0 || V[j] > V[m])) m = j; if (m < 0) break; const v = C[m], [f, e] = this.force(v, k), d = this.crow(a.i, v), mine = a.P * a.e, ours = f + mine - (d > 430 ? 0 : mine * (1 - d / 560));
      const hard = e * DEF[land[v]] * fort[v] > 1.7 * ours, p = !hard || !wait ? this.way(k, a.i, v) : null; if (p && !hard) { a.goal = v; a.since = this.t; this.lead(a, p); return true; } if (p && !wait) wait = p; for (let j = 0; j < C.length; j++) if (this.crow(C[j], v) < 280) V[j] = 0; }
    if (!wait) return false; a.goal = -1; a.wait = this.t + 6; wait.pop(); if (wait.length > 1) this.lead(a, wait); else a.path = null; return true; }, // too strong for now: gather near the front

  // ---- one step of the war ----
  battle() {
    const live = this.live ??= [], { t } = this; live.length = 0; this.looks = 0; this.net ??= new Float32Array(this.map.N); if (this.haul?.b >= 0 || t % 10 === 1) this.feed(this.map.N >> 2); if (t % 6 === 3 || !this.lines || this.rescan) this.scan(); if (t % 5 === 0) this.stray(); this.audit('other'); if (t % 5 === 2) { this.bands(); this.audit('band'); }
    for (const a of this.armies) { a.px = a.x; a.py = a.y; a.hit = 0; a.foes = null; if (a.gone) continue; if ((t + a.id) % 8 === 0) this.arm(a); if (a.f || a.s >= 0) continue; if (this.c[a.k].enemies.length || some(a.path)) { live.push(a); continue; }
      a.org = Math.min(1, a.org + .03); a.sup = Math.min(1, a.sup + .04); a.dig = Math.min(1, a.dig + .02); if (a.o.k !== 'hold' && a.o.k !== 'police') a.o = { k: 'hold' }; }
    this.wane(); for (const a of live) this.march(a); this.fight(live); let n = 0; for (const a of live) if (!a.gone && a.s < 0) live[n++] = a; live.length = n; this.press(live); this.audit('fight'); this.rest(live); this.audit('food'); },
  pace(a) { const c = this.c[a.k], k = a.k, i = a.i; return (a.road + 9 * (c.lv[LOG] - 3)) * (.55 + .45 * a.org) * (.5 + .5 * a.sup) * (a.o.k === 'flee' ? 1.35 : 1) * (this.chill && !this.wise(k, 'winter') ? 1 - .35 * this.chill(i) : 1) * (c.lack ? 1 - .35 * c.lack[0] : 1) * (this.own[i] === k && this.ctl[i] === k && this.wise(k, 'rail') ? 1.5 : 1); }, // km in one tick on good roads
  march(a) {
    const { K, land, nb, off, X, Y, W, bank } = this.map, { ctl, war, ally, prog, alt, t } = this, k = a.k, o = k * K, ours = h => h === k || ally[o + h] > 0, L = this.hops(), run = a.o.k === 'flee';
    if (!ours(ctl[a.i]) && war[o + ctl[a.i]] && !(some(a.path) && ours(ctl[a.path[0]]))) { // the front has passed over it: step back, unless it is surrounded
      let b = -1, v = 9; for (let j = off[a.i]; j < off[a.i + 1]; j++) { const w = nb[j]; if (ours(ctl[w]) && prog[w] < v) { v = prog[w]; b = w; } } if (b >= 0) { a.path = [b]; a.redo = 1; } }
    if (!some(a.path) && a.redo) { a.redo = 0; const g = a.o.k === 'join' ? this.army(a.o.id)?.i : a.o.i; if (g >= 0 && a.o.k !== 'take') { const p = this.way(k, a.i, g); if (p) this.lead(a, p); else if (!run) a.o = { k: 'hold' }; } }
    if (a.o.near && a.o.k === 'take' && !a.redo) { // sent to a border: it stays there and leans on the enemy land in reach
      if (a.goal < 0 || !war[o + ctl[a.goal]] || (t + a.id) % 12 === 0) { const j = a.goal = this.inReach(a); a.o = j < 0 ? { k: 'hold' } : { ...a.o, b: ctl[j] }; } a.go = 0; a.dig = Math.min(.6, a.dig + .02); return; }
    if (a.o.k === 'take' && !a.redo) { if (a.o.b != null && !war[o + a.o.b]) { a.o = k === this.me && !a.auto && !this.c[k].enemies.length && this.restless(a.i, k) > 0 ? { k: 'police', i: a.i } : { k: 'hold' }; a.path = null; a.goal = -1; a.dig = Math.min(1, a.dig + .03); return; } // that country is beaten: the player's armies keep order where they stand
      if (a.goal >= 0 && !war[o + ctl[a.goal]]) { a.goal = -1; a.path = null; } else if (a.goal >= 0 && t - a.since > 60) { a.shun = a.goal; a.shunT = t + 90; a.goal = -1; a.path = null; } // done, or stuck: look elsewhere
      if (a.goal < 0 && a.org < .32 && !a.foes) a.path = null; // gets its breath back before the next attack
      else if (a.goal < 0 && !some(a.path) && t >= (a.wait || 0) && this.looks++ < 24 && !this.next(a)) { // only so many armies look for a new goal in one tick, the others wait for the next one
         a.wait = t + 8; if (this.ferry && a.o.b != null && !a.ferried) { a.ferried = t; const b = a.o.b, why = this.ferry(a, this.bridge ? this.bridge(k, b) : this.home0(b)); if (a.s >= 0) return; if (why && k === this.me && !a.auto && !this.touch[o + b]) { a.o = { k: 'hold' }; this.say(`Your ${a.n} stays. ${why}`, 'bad', k, a.i); } } } }
    else if (a.o.k === 'go' && !a.redo && some(a.path) && a.path.length > 2 && (t + a.id) % 14 === 0) { const p = this.way(k, a.i, a.o.i); if (p) a.path = p; } // the front moves, so look for a better way now and then
    else if (a.o.k === 'join' && (t + a.id) % 6 === 0) { const b = this.army(a.o.id), p = b && !b.gone && b.s < 0 ? this.way(k, a.i, b.i) : null; if (p) a.path = p; else { a.o = { k: 'hold' }; a.path = null; } }
    if (!some(a.path)) { a.go = 0; a.dig = Math.min(1, a.dig + .03); if (!a.redo) this.reached(a); return; }
    let v = this.pace(a) * (a.foes && !run ? .6 : 1); a.dig = 0; const M = this.wise(k, 'alpine') ? MOVE2 : MOVE;
    while (v > .01 && a.path.length) { const j = a.path[0], h = ctl[j], open = ours(h) || this.c[h].fallen, foe = !open && war[o + h] > 0; if (run && !open) { a.path = null; break; }
      if (!open && !foe && !a.pass) { const g = a.o.k === 'join' ? this.army(a.o.id)?.i : a.o.i, p = g >= 0 ? this.way(k, a.i, g) : null; if (p && p.length && p[0] !== j) { a.path = p; continue; }
        a.path = null; a.o = { k: 'hold' }; if (k === this.me) this.say(`Your ${a.n} stops. The way through ${this.c[h].name} is closed.`, '', k, a.i); break; }
      let e = off[a.i]; while (e < off[a.i + 1] && nb[e] !== j) e++; if (e === off[a.i + 1]) { a.path = null; a.redo = 1; break; }
      const dx = this.bend(X[j] - X[a.i]), dy = Y[j] - Y[a.i], km = L[e] / Math.max(1, Math.hypot(dx, dy)), theirs = open && !run && alt[j] !== NONE && !ours(alt[j]) ? Math.min(.5, prog[j]) : 0; let tx = X[j], ty = Y[j]; // km: per map pixel here
      if (foe) { const f = .25 + (alt[j] !== NONE && ours(alt[j]) ? .7 * Math.min(.5, prog[j]) : 0); tx = X[a.i] + dx * f; ty = Y[a.i] + dy * f; a.go = f; } // stands at the edge of enemy land and follows the front
      else { a.since = t; if (a.path.length > 1) { const n = a.path[1]; tx += (this.bend(X[n] - X[j]) - dx) * .18; ty += (Y[n] - Y[j] - dy) * .18; } } // cuts corners a little
      const ex = this.bend(tx - a.x), ey = ty - a.y, d = Math.hypot(ex, ey) * km * M[land[j]] / (1 - 1.5 * theirs); if (d > v) { a.x += ex * v / d; a.y += ey * v / d; if (!foe) a.go = clamp(1 - Math.hypot(ex, ey) * (1 - v / d) * km / L[e], 0, .99); break; }
      a.x = tx; a.y = ty; v -= d + (bank && bank[e] && !foe ? 12 : 0); if (foe) break; a.i = j; a.go = 0; a.path.shift(); if (a.pass && ours(ctl[j])) a.pass = false; }
    a.x = (a.x + W) % W; if (!some(a.path) && !a.redo) this.reached(a); },
  reached(a) { // at the end of its way
    const { K } = this.map, k = a.o.k; a.path = null;
    if (k === 'go') { const b = a.o.b, on = b != null && (this.war[a.k * K + b] || this.nearFoe(a)); a.o = on ? { k: 'take', ...(this.war[a.k * K + b] ? { b } : {}), at: a.o.i } : { k: 'hold' }; a.goal = -1; a.wait = 0;
      if (!on && !a.auto && this.nearFoe(a)) { const j = this.inReach(a); if (j >= 0) { a.o = { k: 'take', b: this.ctl[j], near: 1 }; a.goal = j; } } }
    else if (k === 'join') { const b = this.army(a.o.id); a.o = { k: 'hold' }; if (b && !b.gone && b.k === a.k && this.crow(a.i, b.i) < 130) this.absorb(b, a); } },
  inReach(a) { const z = this.zone(a.i), { K } = this.map, o = a.k * K; for (let m = 0; m < z.c.length && z.d[m] < .8 * a.R; m++) if (this.war[o + this.ctl[z.c[m]]]) return z.c[m]; return -1; }, // the closest enemy land it can lean on
  nearFoe(a) { const { nb, off, K } = this.map; for (let j = off[a.i]; j < off[a.i + 1]; j++) if (this.war[a.k * K + this.ctl[nb[j]]]) return true; return false; },
  ground(i) { return this.pop[i] > 1.2 ? 2 : LANDS[this.map.land[i]].z; },
  bold(a) { return !this.side(a.k, this.ctl[a.i]) || some(a.path) && this.war[a.k * this.map.K + this.ctl[a.path[0]]] > 0; }, // is it attacking?
  fight(live) { // hostile armies close to each other wear each other down
    const { K, W, nb, off, lat, land, bank } = this.map, { war, ctl, own, fort, t, lulls: Hu, tilt: Ti } = this, B = 128, col = Math.ceil(W / B), box = this.box ??= new Map(), cold = i => this.chill ? 1 - .3 * this.chill(i) : 1; for (const l of box.values()) l.length = 0;
    for (const a of live) { a.E = a.fly = 0; if (a.gone || a.s >= 0) continue; const k = (a.x / B | 0) + (a.y / B | 0) * col; let l = box.get(k); if (!l) box.set(k, l = []); l.push(a); }
    let any = false; for (const a of live) { if (a.gone || a.s >= 0) continue; const gx = a.x / B | 0, gy = a.y / B | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = box.get((gx + dx + col) % col + (gy + dy) * col); if (l) for (const b of l) {
      if (b.id <= a.id || !war[a.k * K + b.k] || Hu && Hu[a.k * K + b.k] && Hu[b.k * K + a.k] && !this.bold(a) && !this.bold(b)) continue; const top = Math.min(330, .4 * (a.R + b.R)); if (this.crow(a.i, b.i) > top) continue; const z = this.zone(a.i), m = z.c.indexOf(b.i); if (m < 0 || z.d[m] > top) continue;
      const w = 1.2 - .7 * z.d[m] / top; any = true; if (!a.foes) { a.foes = []; a.fw = []; } if (!b.foes) { b.foes = []; b.fw = []; } a.foes.push(b); a.fw.push(w); b.foes.push(a); b.fw.push(w); } } }
    if (!any) return; for (const a of live) if (a.foes) a.att = a.o.k !== 'flee' && this.bold(a);
    for (const a of live) if (a.foes) { let s = 1e-9; for (let n = 0; n < a.foes.length; n++) s += a.foes[n].P * a.fw[n]; // it spreads its fire over all enemies in reach
      for (let n = 0; n < a.foes.length; n++) { const b = a.foes[n], w = a.fw[n] * (Ti ? Ti[a.k * K + b.k] : 1), z = this.ground(a.att ? b.i : a.i), G = b.guard * (this.wise(a.k, 'stealth') ? .5 : 1) * (own[b.i] === b.k && this.wise(b.k, 'radar') ? 1.5 : 1), cover = G / (G + a.air + .001), full = a.att ? a.A[z] : a.D[z], hit = Math.max(0, full - a.W[z] * (a.att ? .8 : .55) * cover) * a.e * (a.o.k === 'flee' ? .3 : 1) * (a.att ? this.wise(a.k, 'winter') ? 1 : cold(b.i) : own[a.i] === a.k && this.wise(a.k, 'wall') ? 1.25 : 1); // air defence stops aircraft
        let wall = 1; if (!b.att) { if (this.side(b.k, ctl[b.i])) wall = (this.wise(a.k, 'alpine') ? DEF2 : DEF)[land[b.i]] * (this.wise(a.k, 'sapper') ? .5 + fort[b.i] / 2 : fort[b.i]) * (this.wise(a.k, 'swarm') ? 1 : 1 + .35 * b.dig) * (own[b.i] === b.k ? 1.25 : 1); if (bank && a.att && some(a.path) && !this.wise(a.k, 'bridge')) for (let j = off[a.i]; j < off[a.i + 1]; j++) if (nb[j] === a.path[0] && bank[j]) wall *= 1.25; }
        if (a.att && !z) wall = 1 + (wall - 1) * (1 - .7 * a.ram); // tanks break through in the open
        b.E += hit * b.P * w / s * (a.att || b.att ? w : .25 * w) / wall; a.fly += cover * w; } }
    for (const a of live) if (a.foes) { let sur = 1; if (a.foes.length > 1) { let x = 0, y = 0, s = 1e-9; const c = Math.cos(lat[a.i] * Math.PI / 180); for (const b of a.foes) { const ex = this.bend(b.x - a.x) * c, ey = b.y - a.y, d = Math.hypot(ex, ey) || 1, w = b.P * b.e; x += ex / d * w; y += ey / d * w; s += w; } sur = 1 + .6 * (1 - Math.hypot(x, y) / s); } // attacked from several sides
      const r = a.r = Math.min(4, a.E * sur / Math.max(.05, a.P * a.e)) * this.rules.war ** .5 * (a.o.k === 'flee' ? .5 : 1) * (a.k === this.me ? this.tough() * (a.auto && this.c[a.k].stance === 'hold' ? .85 : 1) : 1);
      this.hurt(a, BLOOD * CLOCK.blood * r); if (a.att && a.u[AIR]) a.u[AIR] *= 1 - Math.min(.06, BLOOD * CLOCK.blood * 1.6 * a.fly / a.foes.length); a.org = Math.max(0, a.org - NERVE * r); a.sup = Math.max(0, a.sup - .008); a.hit = 1; if (this.R() < .6) this.fx.push({ k: 'hit', i: a.i, t }); }
    for (const a of live) if (a.foes) { let s = 0; for (const b of a.foes) s += b.r; s /= a.foes.length; a.edge = (s - a.r) / (s + a.r + 1e-9); // -1 losing to 1 winning
      if (a.org < BREAK && (a.o.k !== 'flee' || !some(a.path)) && ((t + a.id) % 3 === 0 || a.org < .04)) this.flee(a); } },
  refuge(a, want = 380) { // the way to a safe city behind the lines, some way off and out of the enemy's reach, or null
    const foes = []; for (const e of this.c[a.k].enemies) for (const b of this.host[e]) if (!b.f && !b.gone && b.s < 0 && b.o.k !== 'flee' && this.crow(a.i, b.i) < 2200) foes.push(b.i);
    const cut = this.cut0; let best = -1, bv = 1e9; const far = HAUL(this.c[a.k]); this.roam(a.k, a.i, 2, want ? 1700 : 3200, (v, g) => { if (!this.side(a.k, this.ctl[v]) || cut && cut[v] > 10) return; let s = Math.abs(g - want) + (this.cityAt(v) ? 0 : 450) + this.prog[v] * 900 + 5000 * Math.max(0, .75 - 1.18 + (this.net ? this.net[v] : 0) / far); if (s >= bv) return; for (const b of foes) { const d = this.crow(b, v); if (d < 340) s += (340 - d) * 3; } if (s < bv) { bv = s; best = v; } });
    return best < 0 ? null : trail(a.i, best); },
  flee(a) { // a broken army runs. With nowhere to go it fights on where it stands, and then gives up. o.then: the country it was attacking, an army of the player's goes on with that after a rest
    const f = a.foes || [], us = a.k === this.me, them = f.some(b => b.k === this.me); if (a.mil) { a.gone = true; a.path = null; if (us || them) this.fx.push({ k: 'white', x: a.x, y: a.y, t: this.t }); if (us) this.say(`The ${a.n} is beaten and goes home.`, 'bad', a.k, a.i); return; }
    const p = this.refuge(a), here = !!p && !p.length; if (here && a.org >= .04) return;
    if (!p || here) { a.gone = true; a.path = null; this.bury(a, a.u[0]); if (us || them) this.fx.push({ k: 'white', x: a.x, y: a.y, t: this.t }); if (us || them) this.say(us ? `Your ${a.n} is surrounded and surrenders.` : `${a.n} of ${this.c[a.k].name} surrenders.`, us ? 'bad' : 'good', a.k, a.i); return; }
    const again = a.o.k === 'flee', then = again ? a.o.then : us && !a.auto ? a.o.b ?? a.o.then : null; a.o = then == null ? { k: 'flee' } : { k: 'flee', then }; a.goal = -1; this.lead(a, p); if (again) return; if (us || them && a.P > 5) this.fx.push({ k: us ? 'lost' : 'won', x: a.x, y: a.y, t: this.t }); if (us) this.say(`Your ${a.n} is beaten and falls back.`, 'bad', a.k, a.i); else if (them && a.P > 5) this.say(`${a.n} of ${this.c[a.k].name} is beaten and runs.`, 'good', a.k, a.i); },
  locals(j, d, e) { const o = this.own[j]; return (.7 + 2.4 * Math.sqrt(this.pop[j])) * (.3 + .22 * Q(this.c[d].lv[0])) * (o === d ? 1 : o === e ? .25 : .35); }, // what the local people and garrisons can do on their own
  press(live) { // every army leans on the land around it
    const { N, K, nb, off, land, bank, era, heart } = this.map, { ctl, own, war, ally, prog, alt, fort, pop, c, me, lulls: Hu, tilt: Ti, stop39: He } = this, whose = j => { const w = own[j]; if (!era || w !== ctl[j]) return w; const h = heart[j]; return h !== w && c[h].alive && !c[h].fallen ? h : w; }, storm = this.saga ? this.gust() : null, con = this.contest ??= new Set(), V = FRONT * CLOCK.front * this.rules.war, F32 = () => new Float32Array(N), U8 = () => new Uint8Array(N);
    const X = this.lean ??= { a: F32(), b: F32(), d: F32(), t: F32(), k: U8().fill(NONE), p: U8(), u: U8(), z: U8(), l: new Int32Array(N), hot: [], set: 0 }, { hot, l, a: Xa, b: Xb, d: Xd, t: Xt, k: Xk, p: Xp, u: Xu, z: Z } = X; hot.length = 0;
    if (!X.set || this.t % 12 === 0) { X.set = 1; for (let i = 0; i < N; i++) Z[i] = this.ground(i); }
    // the attackers, one country after the other. u: 1 somebody pushes, 2 an army has landed right there, 4 an army that pushes stands next to it
    for (const C of c) { const k = C.i, o = k * K, bar = He ? this.camp39[k] : 0; if (!C.enemies.length) continue; let n = 0; const soft = k === me && C.stance === 'hold', weak = k === me && C.stance === 'guard' ? .75 : 1;
      for (const a of this.host[k]) { if (a.gone || a.f || a.s >= 0 || a.o.k === 'flee' || a.o.k === 'rest') continue; const there = !this.side(k, ctl[a.i]), push = !(soft && a.auto) && (there || a.o.k === 'take' || a.o.b != null), s = a.e * (a.auto ? weak : 1), z = this.zone(a.i), A = a.A, R = a.R, m = z.c.length;
        for (let q = 0; q < m; q++) { const d = z.d[q]; if (d >= R) break; const j = z.c[q], h = ctl[j]; if (!war[o + h] || Hu && Hu[o + h] || bar && He[j] & bar && h !== me) continue; if (!Xt[j]) l[n++] = j; const all = push || own[j] === k; Xt[j] += A[Z[j]] * s * (Ti ? Ti[o + h] : 1) * (all ? 1 : .5) * (1 - d / R) + 1e-6; if (all) Xp[j] |= d < 125 ? 5 : 1; if (there && d < 125) Xp[j] |= 2; } } // an army on hold only wins back land of its own country
      for (let q = 0; q < n; q++) { const j = l[q], v = Xt[j], p = Xp[j], w = whose(j); Xt[j] = 0; Xp[j] = 0; const e = w !== k && w !== ctl[j] && ally[o + w] && war[w * K + ctl[j]] ? w : k, was = Xk[j]; // land of a friend goes back to the friend. In 1939 also land that was annexed
        if (was === NONE) { hot.push(j); Xk[j] = e; Xa[j] = v; Xu[j] = p; } else if (was === e) { Xa[j] += v; Xu[j] |= p; } else if (v * (alt[j] === e ? 1.4 : 1) > Xa[j] * (alt[j] === was ? 1.4 : 1)) { Xb[j] += Xa[j]; Xa[j] = v; Xk[j] = e; Xu[j] = p; } else Xb[j] += v; } }
    const doom = this.doom || []; for (let n = 0; n < doom.length; n += 2) { const j = doom[n], e = doom[n + 1], d = ctl[j]; if (!war[e * K + d]) continue; if (Xk[j] === NONE) { hot.push(j); Xk[j] = e; Xa[j] = 0; Xu[j] = 0; } Xa[j] += 1 + 4 * this.locals(j, d, e); Xu[j] |= 1; } // lost pockets give up by themselves
    for (const j of con) if (Xk[j] === NONE) { Xk[j] = IDLE; hot.push(j); }
    // the defenders: at least as strong as in attack, so no cell flips back and forth
    for (const a of live) { const z = this.zone(a.i), k = a.k, o = k * K, st = k === me && a.auto ? c[k].stance : '', s = 1.05 * a.e * (1 + .3 * a.dig) * (a.o.k === 'flee' ? .3 : 1) * (st === 'hold' ? 1.2 : st === 'guard' ? .75 : 1), A = a.A, D = a.D, R = a.R, m = z.c.length;
      for (let q = 0; q < m; q++) { const d = z.d[q]; if (d >= R) break; const j = z.c[q]; if (Xk[j] === NONE) continue; const h = ctl[j]; if (h === k || ally[o + h]) { const g = Z[j]; Xd[j] += (D[g] > A[g] ? (D[g] + A[g]) / 2 : A[g]) * s * (Ti && Xk[j] !== IDLE ? Ti[o + Xk[j]] : 1) * (1 - d / R); } } }
    for (let q = 0; q < hot.length; q++) { const j = hot[q], d = ctl[j], e = Xk[j], A0 = Xa[j] + Xb[j] * .6, D0 = Xd[j]; let p = prog[j]; Xk[j] = NONE; Xa[j] = Xb[j] = Xd[j] = 0;
      if (e === IDLE || alt[j] !== NONE && alt[j] !== e && p > 0) { p -= .008 + .05 * p; if (p > .004 && alt[j] !== d) prog[j] = p; else this.calm(j); continue; } // nobody presses here any more, or someone else does: the old stripes fade
      const o = e * K, m0 = off[j], m1 = off[j + 1]; let n = 0, dry = 0, S = 0; for (let m = m0; m < m1; m++) { const w = nb[m], h = ctl[w]; if (h === e || ally[o + h]) { n++; if (!bank || !bank[m]) dry++; } else if (prog[w] > S && (alt[w] === e || ally[o + alt[w]])) S = prog[w]; } if (!n && Xu[j] & 2) n = dry = 1;
      if (n && !dry && this.wise(e, 'bridge')) dry = 1; const up = this.wise(e, 'alpine'), f = n && Xu[j] & 4 ? Math.max(.3, n / (m1 - m0)) : n / (m1 - m0), wall = (up ? DEF2 : DEF)[land[j]] * (this.wise(e, 'sapper') ? .5 + fort[j] / 2 : fort[j]) * (n && !dry ? 1.25 : 1), r = A0 * (this.chill && !this.wise(e, 'winter') ? 1 - .3 * this.chill(j) : 1) / ((D0 * (this.wise(e, 'swarm') ? .85 : 1) + this.locals(j, d, e)) * wall + .001) * (.76 + .6 * Math.min(.8, f)) * (f > .8 ? 2 : 1); // f: how far it is surrounded
      let g = r / (1 + r), v = V / (up ? SLOW2 : SLOW)[land[j]] / (1 + .1 * Math.min(12, pop[j])); if (n) { if (!(Xu[j] & 1) && f < .8) g = Math.min(g, .45); v *= (.45 + 3 * f * f) * (own[j] === e ? 1.4 : 1) * (dry ? 1 : .75) * (era ? (r > 2 ? 1 + CLOCK.fast * Math.min(2.5, Math.log2(r / 2)) : 1) * (storm ? storm[e] : 1) : r > 4 ? 1 + clamp((this.t - war[o + d]) / 60 - .8, 0, 1) * Math.min(1.5, .6 * Math.log2(r / 4)) : 1); /* after half a year a hopeless front gives way faster and faster. In the World War tanks break through a weak one at once */ } else { g = Math.min(g, S * PASS); v *= 1.7; }
      if (g > p) p += (g - p) * Math.min(.3, v); else p = Math.max(g, p - .003 - (p - g) * Math.min(.3, v * 1.5));
      if (p > .5) { this.take(j, e); alt[j] = d; prog[j] = 1 - p; con.add(j); } else if (p > .004) { alt[j] = e; prog[j] = p; con.add(j); } else this.calm(j); } },
  calm(i) { this.prog[i] = 0; this.alt[i] = NONE; this.contest?.delete(i); },
  rest(live) { // supply, readiness and wear. Nobody gets ready again while troops from the sea storm the beach in front of him (raid: the last tick of that)
    const { ctl, own } = this; for (const a of live) { if (a.gone) continue; const h = ctl[a.i], still = !some(a.path), safe = own[a.i] === h && this.side(a.k, h); a.sup = clamp(a.sup + clamp(Math.max(this.wise(a.k, 'lift') ? .45 : 0, this.fed(a)) - a.sup, -.033, .045), 0, 1); const top = .5 + .5 * a.sup;
      if (!a.foes && !(this.t - a.raid < 2)) { if (a.org < top) a.org = Math.min(top, a.org + (.009 + (still ? .011 : 0) + (safe ? .005 : 0)) * (.3 + .7 * a.sup) * (still && (a.o.k === 'rest' || a.o.k === 'flee') ? 1.4 : 1) * (this.wise(a.k, 'relay') ? 2 : 1)); else a.org = Math.max(top, a.org - .008); }
      if (a.sup < .15) { a.org = Math.max(0, a.org - .03); this.hurt(a, .004); if (a.k === this.me && !(this.t - a.thin < 120)) { a.thin = this.t; this.say(`Your ${a.n} gets no supplies and loses soldiers. Bring it back toward your cities.`, 'bad', a.k, a.i); } if (a.org < .05 && !a.foes) this.flee(a); } // starving
      else if (!safe && a.k !== this.me) this.hurt(a, .0004); // the computer's troops also grow fewer just from being far from home, and it buys new ones. The player's do not
      const b = a.o.then ?? -1, on = b >= 0 && this.war[a.k * this.map.K + b] > 0;
      if (still && a.o.k === 'flee' && a.org > .55) { a.o = on ? { k: 'rest', i: a.i, then: b } : { k: 'hold' }; if (a.k === this.me && !on) this.say(`Your ${a.n} has rested and is ready again.`, 'good', a.k, a.i); }
      else if (still && a.o.k === 'rest' && (on ? a.org > Math.min(.85, top - .03) && a.sup > .3 : a.org > .97 && a.sup > .6)) { a.o = { k: 'hold' }; if (on) this.say(this.field(a.k) < this.field(b) || this.tell(a, 'take', { b }) ? `Your ${a.n} has rested and is ready again.` : `Your ${a.n} has rested and attacks ${this.c[b].name} again.`, 'good', a.k, a.i); }
      if (a.P < .03 || a.P < .25 && a.org < BREAK) a.gone = true; if (a.foes || (this.t + a.id) % 4 === 0) this.arm(a); else this.edge0(a); } },

  // ---- militia ----
  bands() { // every fifth tick: where an enemy stands in a country, people take up arms. They are few and badly armed, fight only at home, and go back to work when the enemy is gone
    const { c, own, ctl, pop, war, me, t, map: { N, K } } = this, usual = this.opt.mode === 'golden' ? 0 : this.rules.rise;
    for (const a of c) { const k = a.i, l = this.host[k].filter(x => x.mil && !x.gone), much = usual * (a.enemies.includes(me) ? this.grade.rise : 1); if (!a.alive || a.fallen || !l.length && (!much || !a.enemies.length)) continue;
      const foes = []; for (const e of a.enemies) for (const x of this.host[e]) if (!x.f && !x.gone && x.s < 0 && own[x.i] === k && this.native(x.i, k)) foes.push(x); let held = a.enemies.length > 0 && a.lostPop > .01 * a.ownPop; if (held && !foes.length) { let v = 0; for (let i = 0; i < N; i++) if (own[i] === k && ctl[i] !== k && this.native(i, k)) v += pop[i]; held = v > .01 * a.ownPop; } // enemies in the homeland, or a part of it that they hold. Nobody rises for land that was taken from others
      let home = null; for (const x of l) { if (!foes.length && !held) { x.calm += a.enemies.length ? 5 : 20; if (x.calm > 40) { x.gone = true; home = home ? 'Your militias go' : `The ${x.n} goes`; } continue; }
        x.calm = 0; if (x.hit || some(x.path) || !x.auto && k === me) continue; const z = this.zone(x.i); let b = -1, bv = 0; // the nearest piece of its own land that the enemy holds only weakly
        for (let m = 0, n = 0; m < z.c.length && z.d[m] < 360 && n < 12; m++) { const i = z.c[m]; if (own[i] !== k || !war[k * K + ctl[i]]) continue; n++; const [f, e] = this.force(i, k), v = Math.sqrt(pop[i] + .1) / (1 + z.d[m] / 150); if (e < 1.1 * f && v > bv) { bv = v; b = i; } }
        if (b >= 0) this.tell(x, 'go', { i: b }); else if (x.o.k !== 'hold') this.tell(x, 'hold', {}); }
      if (home) this.tot(k); if (home && k === me) this.say(`The enemy is gone. ${home} home.`, 'good', k);
      if (!much || !foes.length && !held) { a.levy = Math.max(0, (a.levy || 0) - .02); continue; } // the longer the peace, the more are ready again
      const most = 1 + (a.ownCells > 40) + (a.ownCells > 160) + (a.ownCells > 600), all = .6 * this.map.C[k].men + .8 * a.ownPop * CLOCK.levy; if (l.length >= most || (a.levy || 0) > .35 || this.R() > .1 * much * (1 + .4 * most) * clamp(a.stab / 65, .5, 1.2)) continue; // levy: the share of those able to fight who were called up
      let i = -1, bv = 0; for (let j = 0; j < N; j++) { if (own[j] !== k || pop[j] < .004 || !this.native(j, k)) continue; const h = ctl[j]; if (h === k ? !foes.length : !war[k * K + h]) continue; let d = foes.length ? 1e9 : 300; for (const x of foes) d = Math.min(d, this.crow(x.i, j)); if (h === k ? d < 90 || d > 420 : d < 150 || d > 800) continue; const v = this.R() * Math.sqrt(pop[j]) * (h === k ? 1 : .6); if (v > bv) { bv = v; i = j; } } if (i < 0) continue; // near the front, or behind the enemy where he has no army
      const f = .04 + .025 * this.R(), q = Math.max(1, a.lv[0] * .55), town = this.townBy(i, k), x = this.raise(k, i, [clamp(all * f, .8, 140), 0, 0, 0, 0, 0, 0], a.lv.slice(0, NT).map((v, n) => n ? v : q), { n: town + ' Militia', mil: 1, org: .75, auto: true }); a.made[0]--; a.levy = (a.levy || 0) + f;
      if (ctl[i] !== k) { const { nb, off } = this.map, free = j => !foes.some(y => this.crow(y.i, j) < 110); for (const j of [i, ...nb.slice(off[i], off[i + 1])]) if (own[j] === k && war[k * K + ctl[j]] && free(j)) { ctl[j] = k; this.calm(j); } this.dirty = true; }
      const ours = foes.some(y => y.k === me) || a.enemies.includes(me); if (k === me || ours || me < 0) this.fx.push({ k: 'rise', i, t }); if (k === me) this.say(`People near ${town} take up arms against the invaders.`, 'good', k, i); else if (ours && t - (a.levyT ?? -99) > 40) { a.levyT = t; this.say(`Militia rises against you near ${town}.`, 'war', k, i); } this.tot(k); } },
  townBy(i, k) { let b = null, bd = 1e9; for (const q of this.map.cities) if (q.k === k) { const d = this.crow(q.i, i); if (d < bd) { bd = d; b = q; } } return b ? b.n : this.c[k].name; }, // the town of a country closest to a place

  // ---- order in occupied land ----
  restless(i, k) { return this.ctl[i] !== k ? 0 : this.own[i] !== k ? this.pop[i] : !this.native(i, k) && this.hold[i] < .95 ? this.pop[i] * (1 - this.hold[i]) : 0; }, // people in a cell who do not accept this country
  unrest(a) { let b = -1, v = 0; const { N } = this.map; for (let i = 0; i < N; i++) { const p = this.restless(i, a.k); if (p > 0) { const s = Math.sqrt(p) / (1 + this.crow(a.i, i) / 500); if (s > v) { v = s; b = i; } } } return b; },
  order0(k) { // share of a country's restless people that its armies keep in check. 'police' counts fully, just standing there a little
    const c = this.c[k], all = (c.occPop || 0) + (c.loose || 0); if (all < .01) return 0; const M = this.watchN ??= new Int32Array(this.map.N), s = this.watchS = (this.watchS || 0) + 1; let men = 0, near = 0;
    for (const a of this.host[k]) { if (a.gone || a.f || a.s >= 0 || some(a.path) || a.o.k !== 'police' && a.o.k !== 'hold') continue; const z = this.zone(a.i); let p = 0; for (let m = 0; m < z.c.length && z.d[m] < 280; m++) { const j = z.c[m]; if (M[j] !== s) { M[j] = s; p += this.restless(j, k); } }
      if (p) { near += p; men += (a.u[0] * .05 + a.P * .02) * (a.o.k === 'police' ? 1 : .3) * (.4 + .6 * a.org); } } // a thousand soldiers can watch 50,000 people
    return clamp(Math.min(near, men) / all, 0, 1); },
  watched(i) { for (const a of this.host[this.ctl[i]]) if (!a.gone && !a.f && a.s < 0 && a.o.k === 'police' && this.crow(a.i, i) < 280) return true; return false; }, // uprisings start elsewhere

  // ---- food, fuel and ammunition ----
  feed(most = 0) { // how far each cell of a country at war is from its cities and ports, over land it and its friends hold. With a number it looks at only so many cells and goes on the next time, so no tick gets slow
    const { N, nb, off, land, cities } = this.map, { ctl, own, hold, c, prog } = this, L = this.hops(), Z = this.haul ??= { net: new Float32Array(N), H: new Int32Array(CUT / BIN + 2), to: new Int32Array(4 * N), v: new Int32Array(4 * N), b: -1, n: 0, for: [] }, { net, H, to, v } = Z, cut = this.cut0 ??= new Uint8Array(N);
    const put = (i, d) => { net[i] = d; if (d >= CUT || Z.n >= v.length) return; const b = d / BIN | 0; v[Z.n] = i; to[Z.n] = H[b]; H[b] = Z.n++; }, seed = (i, d) => { if (d < net[i]) put(i, d); };
    if (Z.b < 0 || !most) { Z.b = Z.n = 0; net.fill(1e6); H.fill(-1); Z.for = c.map(a => a.enemies.length > 0);
      for (const q of cities) { const k = ctl[q.i]; if (c[k].enemies.length && own[q.i] === k && (q.p >= .15 || q.cap)) seed(q.i, 0); } for (const a of c) if (a.enemies.length && a.alive) { const i = this.home0(a.i); if (ctl[i] === a.i) seed(i, 0); }
      if (this.ports) for (const p of this.ports) { const k = ctl[p.i]; if (c[k].enemies.length) seed(p.i, (own[p.i] === k ? 0 : 450) + 1800 * (p.shut || 0)); } // a captured harbour brings in less
      for (const a of this.armies) { const o = a.shore0; if (o && !a.gone && !a.f && a.s < 0 && o.i === a.i && o.v > .1 && this.t - o.t < 40 && this.side(a.k, ctl[a.i])) seed(a.i, (1.18 - o.v) * HAUL(c[a.k])); } } // ships feed a landing over the beach (shore0: see fed in sea.js)
    for (let left = most || 1e9; Z.b < H.length; Z.b++) while (H[Z.b] >= 0) { if (left-- <= 0) return; const e = H[Z.b], i = v[e], g = net[i]; H[Z.b] = to[e]; if (g < Z.b * BIN) continue; const k = ctl[i]; // already done from a nearer place
      for (let j = off[i]; j < off[i + 1]; j++) { const w = nb[j]; if (net[w] <= g) continue; const h = ctl[w]; if (h !== k && !this.side(k, h)) continue; const d = g + L[j] * ROAD[land[w]] * (own[w] === h ? 1 : 1.4 - .3 * hold[w]) * (1 + 1.6 * prog[w]); if (d < net[w]) put(w, d); } }
    Z.b = -1; Z.net = this.net || new Float32Array(N); this.net = net; for (let i = 0; i < N; i++) { if (net[i] >= CUT && !Z.for[ctl[i]]) net[i] = 0; if (net[i] < CUT) cut[i] = 0; else if (cut[i] < 240) cut[i] += 10; } }, // cut: ticks without supply. This starts anew every tenth tick
  fed(a) { // 0 to 1: how much of what it needs reaches an army
    const { nb, off, coast } = this.map, c = this.c[a.k]; if (!c.enemies.length || !this.net) return 1; const f = i => { if (!this.side(a.k, this.ctl[i])) return 0; const d = this.net[i]; return d > CUT ? 0 : clamp(1.18 - d / HAUL(c), .35, 1); };
    let v = f(a.i); if (!v) for (let j = off[a.i]; j < off[a.i + 1]; j++) v = Math.max(v, f(nb[j]) * .85); return coast[a.i] && c.u[SHIP] >= 1 ? Math.max(v, .3) : v; }, // ships can bring a little over any beach

  // ---- the end of a war ----
  wash(b, top, list, back, max = 26) { // land passes from b to top in a wave that starts at the winner's own border
    const { nb, off } = this.map, { ctl } = this, left = new Set(list), far = new Map(), q = []; let m = 1; for (const i of list) for (let j = off[i]; j < off[i + 1]; j++) if (ctl[nb[j]] === top) { far.set(i, 0); q.push(i); break; }
    for (let n = 0; n < q.length; n++) { const d = far.get(q[n]) + 1; for (let j = off[q[n]]; j < off[q[n] + 1]; j++) { const w = nb[j]; if (left.has(w) && !far.has(w)) { far.set(w, d); m = Math.max(m, d); q.push(w); } } } for (const i of list) if (!far.has(i)) far.set(i, m);
    (this.waves ??= []).push({ b, top, t: this.t, d: Math.min(4, max / m), far, ...(back ? { back: 1 } : {}) }); },
  halt(b, top = -1) { // land on its way to a country that falls goes on to the one who beat it. Without top every handover from or to country b stops
    for (const w of this.waves || []) if (w.top === b && top >= 0 && w.b !== top && !w.back && !w.rise) w.top = top; else if (w.top === b || top < 0 && w.b === b) w.far.clear(); },
  yield(b, top) { // a beaten country falls into the winner's hands in a wave, not all at once. Land it had taken goes back to the owners
    this.halt(b, top); const { ctl, own, c } = this, by = new Map(), heir = this.saga ? this.heirs(b, top) : null; for (let i = 0; i < ctl.length; i++) if (ctl[i] === b) { const o = own[i], k = heir ? heir(i) : o === b || !c[o].alive || c[o].fallen ? top : o; let l = by.get(k); if (!l) by.set(k, l = []); l.push(i); } for (const [k, l] of by) this.wash(b, k, l, !heir && k !== top); },
  giveBack(a, b) { // peace on the old border: both sides hand back what they hold of the other, and go home
    const { ctl, own } = this; for (const [k, h] of [[a, b], [b, a]]) { const l = []; for (let i = 0; i < ctl.length; i++) if (ctl[i] === k && own[i] === h) l.push(i); if (!l.length) continue; this.wash(k, h, l, true, 14); const s = new Set(l); for (const x of this.host[k]) if (!x.gone && !x.f && x.s < 0 && s.has(x.i)) this.homeward(x, s); } },
  spark(k, h, list) { // an uprising: the land belongs to country h again at once, and its fighters take it from k bit by bit, starting at list[0]
    const { nb, off } = this.map, { ctl, own, hold } = this, left = new Set(list), near = new Set([list[0]]); for (let j = off[list[0]]; j < off[list[0] + 1]; j++) if (left.has(nb[j])) near.add(nb[j]); for (const i of list) { own[i] = h; hold[i] = 1; if (near.has(i)) { ctl[i] = h; this.calm(i); left.delete(i); } }
    if (left.size) { this.wash(k, h, [...left], true, 16); this.waves[this.waves.length - 1].rise = 1; } this.dirty = true; },
  wane() { // land that changes hands without a fight
    if (!this.waves || !this.waves.length) return; const { ctl, own, prog, alt, war } = this, con = this.contest ??= new Set(), K = this.map.K; for (const w of this.waves) { if (war[w.b * K + w.top] ? !w.rise : w.rise) { w.far.clear(); continue; } // a new war stops the handover, and peace an uprising
      const men = w.rise ? this.host[w.b].filter(a => !a.f && !a.gone && a.s < 0 && a.o.k !== 'flee') : null; // no uprising right next to an army
      for (const [i, d] of w.far) { if (men && ctl[i] === w.b && men.some(a => this.crow(a.i, i) < 110)) { w.far.delete(i); continue; } const q = clamp((this.t - w.t - d * w.d) / 8, 0, 1), k = ctl[i];
        if (k === w.b) { if (q <= 0) continue; if (alt[i] !== w.top) { if (alt[i] !== NONE && prog[i] > .1) { prog[i] -= .1; continue; } alt[i] = w.top; prog[i] = 0; con.add(i); } const p = Math.max(prog[i], q); if (p <= .5) { prog[i] = p; continue; }
          if (!w.back) this.take(i, w.top); else { ctl[i] = w.top; this.dirty = true; if (own[i] === w.top) this.hold[i] = .8; } alt[i] = w.b; prog[i] = Math.min(.5, 1 - p); }
        else if (k === w.top && alt[i] === w.b) { prog[i] = Math.min(prog[i], 1 - q); if (q >= 1) { this.calm(i); w.far.delete(i); } } else w.far.delete(i); } }
    this.waves = this.waves.filter(w => w.far.size); },
  homeward(x, not) { // troops on foreign land walk to the nearest land of their own or of a friend. From an island they take ships
    const { X, Y, sea } = this.map, { ctl, own } = this, k = x.k, i = this.roam(k, x.i, 1, 1e6, v => this.side(k, ctl[v]) && (!not || !not.has(v) && own[v] === ctl[v])); x.goal = -1; x.redo = 0; if (i === x.i) { x.path = null; x.o = { k: 'hold' }; return; }
    if (i >= 0) { x.pass = true; x.o = { k: 'go', i }; this.lead(x, trail(x.i, i)); return; }
    if (sea && this.turnBack && Sim.seaTools?.shores) { const { ao, at } = Sim.seaTools.shores(this.map), v = this.roam(k, x.i, 1, 1e6, v => ao[v + 1] > ao[v]); if (v >= 0 && v !== x.i) { x.pass = true; x.o = { k: 'go', i: v }; this.lead(x, trail(x.i, v)); return; } // to the coast first
      if (v >= 0) { x.pass = false; x.path = null; x.go = 0; x.o = { k: 'hold' }; x.s = at[ao[v]]; x.x = sea.X[x.s]; x.y = sea.Y[x.s]; this.turnBack(x); return; } }
    const h = this.seat(k); if (h < 0) { x.gone = true; return; } x.i = h; x.path = null; x.go = 0; x.pass = false; x.o = { k: 'hold' }; x.x = x.px = X[h]; x.y = x.py = Y[h]; },
  stray() { // no army stays in a country it has no business in
    const { K } = this.map, { ctl, war, c } = this; for (const a of this.armies) { if (a.gone || a.f || a.s >= 0) continue; if (!(a.i >= 0)) { a.i = Math.max(0, this.seat(a.k)); this.place(a); } const h = ctl[a.i]; if (a.pass && some(a.path) || this.side(a.k, h) || war[a.k * K + h] || c[h].fallen) continue; this.homeward(a); } },
  recall(a, b) { // after peace: orders against the old enemy end, and troops on foreign land walk home
    const { K } = this.map; for (const [k, h] of [[a, b], [b, a]]) { const more = this.c[k].enemies.some(e => e !== h && this.war[k * K + e]); for (const x of this.host[k]) { if (x.gone || x.f || x.s >= 0) continue; if (x.o.b === h || x.o.k === 'take' && x.o.b == null && !more) { x.o = { k: 'hold' }; x.path = null; x.goal = -1; }
      const y = this.ctl[x.i]; if (!x.pass && !this.side(k, y) && !this.war[k * K + y]) this.homeward(x); } } },

  // ---- saving ----
  saveWar() { const r = v => Math.round(v * 1000) / 1000; return { arm: this.armies.filter(a => !a.gone).map(a => [a.id, a.k, a.f, a.n, a.i, a.s, r(a.x), r(a.y), a.u.map(r), a.q.map(r), r(a.org), r(a.sup), r(a.dig), a.o, some(a.path) ? a.path.slice(0, 400) : 0, r(a.go), a.auto ? 1 : 0, a.goal ?? -1, a.pass ? 1 : 0, a.since || 0, a.wait || 0, a.mil]),
    nextArmy: this.nextArmy, rally: this.rally, share: [...(this.contest || [])].map(i => [i, this.alt[i], r(this.prog[i])]), waves: (this.waves || []).map(w => ({ ...w, far: [...w.far] })) }; },
  loadWar(s) {
    this.waves = []; this.contest = new Set(); this.net = this.lines = null; this.hops(); this.isles(); if (!s.arm) { this.muster(); this.rally = -1; return; } this.armies = []; this.host = this.c.map(() => []);
    for (const [id, k, f, n, i, S, x, y, u, q, org, sup, dig, o, path, go, auto, goal, pass, since, wait, mil] of s.arm) this.armies.push(this.arm(Object.assign(blank(), { id, k, f, n, i, s: S, x, y, px: x, py: y, u, q, org, sup, dig, o, path: path || null, go, auto: !!auto, goal: goal ?? -1, pass: !!pass, since: since || 0, wait: wait || 0, mil: mil || 0 })));
    this.nextArmy = s.nextArmy; this.rally = s.rally ?? -1; for (const [i, k, p] of s.share || []) { this.alt[i] = k; this.prog[i] = p; this.contest.add(i); } this.waves = (s.waves || []).map(w => ({ ...w, far: new Map(w.far) })); this.count(); }
});
if (typeof module !== 'undefined') module.exports = Sim;
})(this);
