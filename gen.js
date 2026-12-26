// The generals: they lead the armies of the computer's countries, and the player's armies that are set to automatic.
//
// At war, every country looks at its front each sixth tick. The front is cut into sectors of about nine cells. In each one the
// general weighs both sides, decides how much is needed there, and shares out the armies: hold here, push there, chase, rest.
// An army keeps its job (a.job) for a while, so nobody runs back and forth. In peace armies stand at risky borders and large cities.
(function (root) {
'use strict';
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim, { Game, LANDS, clamp, sum } = Sim;
const TURN = 6, KEEP = 24, // ticks between two looks at a front, and how long an army stays with its sector at least
  FIGHT = new Set(['push', 'hold', 'chase', 'rest', 'out']); // jobs of war. The others: post (peace), land (over the sea)
const BASE = { tired: .36, edge: -.35, yield: .5, start: 1.15, local: 1.5, stop: .75, mass: 1.9, back: .5, reach: 1.12, two: 1.5, many: 2.4, chase: 1, neck: 3, trap: 1, need: .75, near: .22, fear: 1.1, three: 1, call: 2.8, size: .7 };
const EASY = { ...BASE, tired: .24, yield: .34, start: .85, local: 1.15, stop: .5, mass: 1.3, reach: .85, chase: 0, neck: 0, call: 1.6 }, // attacks too soon, with too little, and too long
  HARD = { ...BASE, neck: 4, trap: 2, call: 3.4 }, OURS = { ...HARD, dare: 1.2 }; // OURS: the player's generals do not throw his army away
const use = x => 1 - Math.exp(-1.6 * x); // how well a sector is served with x times the strength it needs

// ---------- distances: straight through the earth, close enough and very fast ----------
function globe(m) { if (m.ball) return m.ball; const u = m.ball = new Float32Array(m.N * 3), q = Math.PI / 180; for (let i = 0; i < m.N; i++) { const a = m.lat[i] * q, b = m.X[i] / m.W * 2 * Math.PI; u[3 * i] = 6371 * Math.cos(a) * Math.cos(b); u[3 * i + 1] = 6371 * Math.cos(a) * Math.sin(b); u[3 * i + 2] = 6371 * Math.sin(a); } return u; }
let U = null; const far = (i, j) => { const x = U[3 * i] - U[3 * j], y = U[3 * i + 1] - U[3 * j + 1], z = U[3 * i + 2] - U[3 * j + 2]; return Math.sqrt(x * x + y * y + z * z); };

// ---------- the staff's desk: working notes, never saved ----------
const desk = g => { const { N, K } = g.map, I = () => new Int32Array(N); U = globe(g.map); return g.staff ??= { t: -99, line: g.c.map(() => []), fronts: g.c.map(() => []), towns: [], homes: new Map(), alarm: new Int32Array(K), foe: new Uint8Array(N), tag: I(), vis: I(), n: 0, v: 0, F: new Float32Array(N), M: new Float32Array(N), had: [], todo: new Set() }; };
const able = a => !a.f && !a.gone && a.s < 0 && !a.trip && a.o.k !== 'flee', might = a => a.P * a.e;

// the long loops stand in functions of their own, the browser runs them much faster that way
function sort(N, K, ctl, S, O, at) { S.fill(0); for (let i = 0; i < N; i++) S[ctl[i] + 1]++; for (let k = 0; k < K; k++) { S[k + 1] += S[k]; at[k] = S[k]; } for (let i = 0; i < N; i++) O[at[ctl[i]]++] = i; }
function face(k, p, m, g, D, l) { const { off, nb } = m, { ctl, war } = g, w = k * m.K, { start, land, foe } = D; for (let n = start[k]; n < start[k + 1]; n++) { const i = land[n]; for (let j = off[i]; j < off[i + 1]; j++) { const q = ctl[nb[j]]; if (q !== k && (war[w + q] || q === p)) { foe[i] = q; l.push(i); break; } } } }
function survey(g, D) { // sort the land by who holds it, then find where enemies stand face to face, and who holds which city
  const { N, K, cities } = g.map, { ctl, c } = g; D.start ??= new Int32Array(K + 1); D.land ??= new Uint16Array(N); D.at ??= new Int32Array(K); D.t = g.t; sort(N, K, ctl, D.start, D.land, D.at);
  D.towns.length = 0; let any = false; for (const a of c) { const k = a.i, l = D.line[k]; l.length = 0; if (!a.alive || a.fallen || !a.enemies.length && !a.plan) continue; any = true; face(k, a.plan ? a.plan.b : -1, g.map, g, D, l); }
  if (any) for (const q of cities) if (q.p > .25 || q.cap) (D.towns[ctl[q.i]] ??= []).push(q); }

function cut(g, D, k) { // the front of country k in sectors
  const { off, nb } = g.map, { ctl } = g, line = D.line[k], { tag, vis, foe } = D, st = ++D.n, out = []; for (const i of line) if (ctl[i] === k) tag[i] = st;
  const flood = i0 => { const v = ++D.v, q = [i0]; vis[i0] = v; for (let h = 0; h < q.length; h++) for (let i = q[h], j = off[i]; j < off[i + 1]; j++) { const w = nb[j]; if (tag[w] === st && vis[w] !== v && foe[w] === foe[i0]) { vis[w] = v; q.push(w); } } return q; };
  for (const i of line) if (tag[i] === st && ctl[i] === k) { const a = flood(i), q = flood(a[a.length - 1]), m = Math.max(1, Math.round(q.length / 9)); for (let p = 0; p < m; p++) out.push({ k, e: foe[i], c: q.slice(Math.round(p * q.length / m), Math.round((p + 1) * q.length / m)) }); for (const w of q) tag[w] = 0; }
  const mid = s => { let x = 0, y = 0, z = 0, b = 1e12; for (const i of s.c) { x += U[3 * i]; y += U[3 * i + 1]; z += U[3 * i + 2]; } const n = s.c.length; x /= n; y /= n; z /= n; for (const i of s.c) { const d = (U[3 * i] - x) ** 2 + (U[3 * i + 1] - y) ** 2 + (U[3 * i + 2] - z) ** 2; if (d < b) { b = d; s.i = i; } } }; out.forEach(mid);
  for (let n = 0; n < out.length; n++) { const s = out[n]; if (s.c.length > 3) continue; let b = null, bd = 330; for (const o of out) if (o !== s && o.e === s.e && o.c.length + s.c.length < 14) { const d = far(o.i, s.i); if (d < bd) { bd = d; b = o; } } if (b) { b.c.push(...s.c); mid(b); out.splice(n--, 1); } } // crumbs join the next sector
  return out; }

function lay(g, D, A, list) { for (const a of list) { const z = g.zone(a.i), v = might(a), R = a.R * 1.18; for (let m = 0; m < z.c.length; m++) { const d = z.d[m]; if (d > a.R) break; A[z.c[m]] += v * (1 - d / R); D.had.push(z.c[m]); } } } // add up strength over the land around armies
const wipe = D => { for (const i of D.had) D.F[i] = D.M[i] = 0; D.had.length = 0; };

// ---------- one country at war ----------
function lead(g, D, c) {
  const k = c.i, { K } = g.map, { ctl, own, pop, war, ally } = g, human = k === g.me, like39 = !!g.saga && (!human || c.led), Z = g.skill?.[k] || (human ? OURS : [EASY, BASE, HARD][g.grade.wit]); let order = human ? c.stance : 'push';
  const I = g.isles(), all = g.host[k].filter(a => !a.f && !a.gone && !a.mil && a.s < 0 && !a.trip); let L = all.filter(a => a.auto && a.o.k !== 'flee' && a.o.k !== 'join'); D.fronts[k] = cut(g, D, k); if (!L.length) return;
  if (human && order === 'guard' && L.length > 2) L = police(g, D, c, L, Math.round(L.length / 4)); // a quarter of the army keeps order
  const planned = c.plan ? c.plan.b : -1, foes = planned >= 0 && !c.enemies.includes(planned) ? [...c.enemies, planned] : c.enemies, pals = []; for (let b = 0; b < K; b++) if (b !== k && ally[k * K + b] && g.c[b].alive && g.c[b].enemies.some(e => war[k * K + e])) pals.push(b);
  const S = [...D.fronts[k]]; for (const b of pals) for (const s of D.fronts[b]) if (war[k * K + s.e] && ctl[s.i] === b) S.push({ ...s, pal: true });
  const A = [], B = []; for (const e of foes) for (const a of g.host[e]) if (!a.f && !a.gone && a.s < 0) A.push(a); for (const b of pals) for (const a of g.host[b]) if (able(a)) B.push(a);
  if (g.lulls && !human) for (const s of S) s.dull = g.lulls[k * K + s.e]; // a quiet front: both sides stay behind their lines
  wipe(D); lay(g, D, D.F, A.filter(a => a.o.k !== 'flee')); lay(g, D, D.M, B); // F: the enemy's strength around each cell. M: what friends do there, own armies are added sector by sector
  const boats = g.ferry && (!human || order === 'push') && S.some(s => L.some(a => I[a.i] !== I[s.i])) && navy(g, [k, ...pals]) > .6 * navy(g, foes); // armies cross the sea only when the enemy's warships cannot sink them
  const cap = g.home0(k), capOk = ctl[cap] === k, total = sum(L.map(might)) + 1e-6, foeAll = sum(A.map(a => might(a) * (g.lulls && !human && g.lulls[k * K + a.k] ? .25 : 1))) + 1e-6; // an enemy behind a quiet front counts little

  // tired armies rest, rested ones come back, those cut off break out
  const fit = []; for (const a of L) { if (a.job && a.job.k === 'land') a.job = null; const j = a.job, m = might(a); if (j && j.k === 'rest') { if (a.org > .84 && a.sup > .45 || g.t - j.t > 60 || D.F[a.i] > 3 * m && !a.hit) a.job = null; else continue; }
    if (a.sup < .4 && g.net && !(g.net[a.i] < 5200)) { if (j && j.k === 'out' && g.t - j.t < 20 && a.o.k === 'go') continue; const i = exit(g, D, a); if (i >= 0) { a.job = { k: 'out', s: a.i, i, t: g.t }; D.todo.add(a); continue; } } else if (j && j.k === 'out') a.job = null;
    if (all.length > 1 && (a.org < Z.tired || a.hit && a.org < Z.yield && a.edge < Z.edge)) { retire(g, D, a); continue; } fit.push(a); }
  if (!S.length) { idle(g, D, c, fit); return; }
  if (!human && all.length > 1 && !(c.lord >= 0) && !D.line[k].some(i => ctl[i] === k && own[i] === k) && !g.deeds.some(d => d[1] === k && c.enemies.includes(d[2]) || d[2] === k && c.enemies.includes(d[1]))) { // who only helps a friend far away sends a part of the army, the rest guards the country
    const out = a => ctl[a.i] !== k || a.trip || a.s >= 0, most = .4 * sum(all.map(might)); let v = sum(g.host[k].filter(a => !a.f && !a.gone && !fit.includes(a) && out(a)).map(might)); const go = [], home = []; for (const a of fit.sort((a, b) => (out(b) - out(a)) || might(a) - might(b))) if (v + might(a) <= most || out(a) && v < most) { go.push(a); v += might(a); } else home.push(a); fit.length = 0; fit.push(...go); if (home.length) posts(g, D, c, home, false); if (!fit.length) return; }
  if (!human && total > Z.call * foeAll) { // a small war does not need the whole army: those at the front or nearest go, the rest guard the country
    const d = a => { let v = 1e9; for (const s of S) v = Math.min(v, far(a.i, s.i) + (I[a.i] === I[s.i] ? 0 : boats ? 700 : 9000)); return v - (a.job && FIGHT.has(a.job.k) ? 900 : 0); }, l = fit.map(a => [a, d(a)]).sort((a, b) => a[1] - b[1]), home = []; let v = 0; fit.length = 0; for (const [a, m] of l) if (v < Z.call * foeAll + 1 || m < 250 || !fit.length) { fit.push(a); v += might(a); } else home.push(a); if (home.length) posts(g, D, c, home, false); }

  const W = like39 && g.wards(k); if (W) { const free = new Set(fit); for (const [i, v] of W) { if (S.some(s => far(s.i, i) < 420)) continue; let need = v * total; for (let n = 0; n < 2 && need > .3 * v * total; n++) { let b = null, bv = 1e9; for (const a of free) { const m = might(a), d = far(a.i, i) - (a.job && a.job.k === 'post' && a.job.s === i ? 2500 : 0) + (m > 2 * need ? 900 : 0); if (d < bv) { bv = d; b = a; } } if (!b) break; free.delete(b); need -= might(b); // some armies guard places far from the front
        if (far(b.i, i) < 130) { b.job = { k: 'post', s: i, i: b.i, t: g.t }; if (b.o.k !== 'hold' && !b.foes) g.tell(b, 'hold', {}); } else if (!(b.o.k === 'go' && b.job && b.job.k === 'post' && b.job.s === i)) { b.job = { k: 'post', s: i, i, t: g.t }; D.todo.add(b); } } } fit.length = 0; fit.push(...free); if (!fit.length) return; }

  // what each sector is worth, what stands against it, and what it needs
  const far1 = like39, near0 = b => !!g.map.era && (g.c[b].lord === k || k === g.ix.GBR && b === g.ix.EGY); // friends that a country of 1939 defends like its own land
  const He = g.stop39, bar = He && !human ? g.camp39[k] : 0; // land that never fell: no use in running against it
  for (const s of S) { let F = 0, O = 0, open = 0, shut = 0; for (const i of s.c) { if (D.F[i] > F) F = D.F[i]; O += D.M[i]; } s.F = F; s.O = O / s.c.length; s.G = 0; s.T = 0; s.list = []; s.near = []; const z = g.zone(s.i); let mine = 0, theirs = 0, lost = 0; for (let m = 0; m < z.c.length && z.d[m] < 340; m++) { const i = z.c[m]; if (ctl[i] === k) mine += pop[i]; else if (ctl[i] === s.e) { if (bar && He[i] & bar && s.e !== g.me) { shut++; continue; } open++; theirs += pop[i]; if (own[i] === k) lost += pop[i]; } }
    if (shut > 2 * open) s.dull = 1;
    for (const a of A) if (a.k === s.e) { const d = far(a.i, s.i); if (d < 1100) s.T += might(a) * (1 - d / 1100); if (d < 480) s.near.push(a); }
    const e = g.c[s.e], dc = capOk ? far(cap, s.i) : 1e4, ec = far(g.home0(s.e), s.i);
    s.v = (.5 + 2 * Math.sqrt(mine / (c.ownPop + .1)) + 1.8 * clamp(1 - dc / 600, 0, 1)) * (s.pal ? near0(ctl[s.i]) ? 1.6 : .55 : 1) * (far1 ? g.stress(k, s) : 1); s.w = (.5 + 1.6 * Math.sqrt(theirs / (e.ownPop + .1)) + 1.1 * clamp(1 - ec / 700, 0, 1) + (lost > 0 ? .8 + 2 * Math.sqrt(lost / (c.ownPop + .1)) : 0)) * (s.pal ? .7 : 1);
    s.need = Math.max(Z.need * s.F + Z.near * s.T - s.O * .8, .04 * foeAll, .5) * (s.dull ? .4 : 1); }

  // where to push: as many places as the strength allows, best chances first, and not somewhere else every month
  const rho = (total + .5 * sum(B.map(might))) / foeAll, reach = s => { const l = fit.map(a => might(a) * clamp(1.15 - far(a.i, s.i) / 2200, .1, 1)).sort((a, b) => b - a); return (l[0] || 0) + (l[1] || 0) + (l[2] || 0) * Z.three; };
  if (human && order === 'push' && rho < Z.dare) order = 'hold'; // too weak to win now: they keep what they have and wait for new troops
  if (order === 'push') { for (const s of S) s.q = s.w * clamp(reach(s) / (1.25 * s.F + .3 * s.T + 1) / 1.6, 0, 1.4) ** 1.5 * (fit.some(a => a.job && a.job.k === 'push' && far(a.job.s, s.i) < 260) ? 1.7 : 1) * (s.dull ? 0 : 1);
    let spare = total - .62 * sum(S.map(s => s.need)), n = 0; const top = rho > Z.many ? 6 : rho > Z.two ? 3 : 1; for (const s of [...S].sort((a, b) => b.q - a.q)) { if (n >= top || s.q < .1) break; const want = Z.mass * s.F + Z.back * s.T + 2; if (n && spare < want * .8 || reach(s) < s.F * Z.reach) continue; s.push = true; s.need = Math.max(s.need, want - s.O * .6); s.v = s.v * .5 + 1.4 + s.w * .7; spare -= want; n++; } }

  // share out the armies: young jobs stay, the others go where they help most
  const near = i => { let b = null, bd = 330; for (const s of S) { const d = far(s.i, i); if (d < bd) { bd = d; b = s; } } return b; }, give = (a, s) => { s.G += might(a); s.list.push(a); a.at = s; }, far0 = like39 && g.saga.live, shut = (a, s) => I[a.i] !== I[s.i] && (!boats || far0 && s.pal && !g.helps(k, ctl[s.i])) || far0 && g.tied(a, s) || a.bar && g.t < a.bar.t && far(a.bar.i, s.i) < 700;
  const open = []; for (const a of fit) { a.at = null; const j = a.job; if (j && (j.k === 'push' || j.k === 'hold' || j.k === 'chase')) { a.was = near(j.s); if (a.was && g.t - j.t < KEEP && !shut(a, a.was)) { give(a, a.was); continue; } } else a.was = near(a.i); open.push(a); }
  for (const a of open.sort((a, b) => might(b) - might(a))) { const p = might(a); let b = null, bv = -1e9; for (const s of S) { if (shut(a, s)) continue; const d = far(a.i, s.i), sea = I[a.i] !== I[s.i], v = s.v * (use((s.G + p) / s.need) - use(s.G / s.need)) - (sea ? Math.min(d, 3000) / 2600 + .3 : d / 2600) + (a.was === s ? .22 : 0); if (v > bv) { bv = v; b = s; } } if (b) give(a, b); }
  const gap = s => s.v * (1 - use(s.G / s.need)); let worst = null; for (const s of S) if (!worst || gap(s) > gap(worst)) worst = s; // one army may leave a quiet place for a place in trouble
  if (worst && worst.G < .7 * worst.need) { let b = null, bv = .12; for (const a of fit) { const s = a.at; if (s === worst || !s || s.push && s.list.length < 3 || shut(a, worst)) continue; const p = might(a), v = worst.v * (use((worst.G + p) / worst.need) - use(worst.G / worst.need)) - s.v * (use(s.G / s.need) - use((s.G - p) / s.need)) - far(a.i, worst.i) / 2200 - (I[a.i] === I[worst.i] ? 0 : .4); if (v > bv) { bv = v; b = a; } } if (b) { const s = b.at; s.list.splice(s.list.indexOf(b), 1); s.G -= might(b); give(b, worst); } }

  for (const s of S) if (s.list.length) sector(g, D, c, s, s.dull ? 'hold' : order, Z);
  tidy(g, S, fit, total, human, Z); for (const a of fit) a.at = a.was = null; }

function sector(g, D, c, s, order, Z) { // orders for the armies of one sector
  const k = c.i, { land, off, nb, bank, K } = g.map, { ctl, fort, pop, ally } = g, l = s.list, here = sum(l.filter(a => far(a.i, s.i) < 420).map(might)), aims = l.filter(a => a.job && a.job.k === 'push' && ctl[a.job.i] === s.e).map(a => a.job.i);
  const goes = (a, kind, i, x) => { const j = a.job; a.job = { k: kind, s: s.i, i, t: j && j.k === kind && far(j.s, s.i) < 200 ? j.t : g.t, ...(x ? { x } : {}) }; D.todo.add(a); };
  const chase = a => { const j = a.job; if (a.org < .5 || !Z.chase) return false; if (j && j.k === 'chase') { const x = s.near.find(x => x.id === j.x); if (x && !x.gone && (x.o.k === 'flee' || x.org < .4) && far(x.i, a.i) < 420 && g.t - j.t < 16) { if (x.i !== j.i && far(x.i, j.i) > 120) goes(a, 'chase', x.i, x.id); return true; } a.job = null; return false; } // a broken enemy close by: finish it
    let b = null, bd = 230; for (const x of s.near) { if (x.gone || x.o.k !== 'flee' && x.org > .3 || D.F[x.i] > .7 * might(a) + might(x)) continue; const d = far(x.i, a.i); if (d < bd) { bd = d; b = x; } } if (!b) return false; goes(a, 'chase', b.i, b.id); return true; };
  for (const a of l) if (a.job) a.job.s = s.i;
  if (order === 'push' && g.war[k * K + s.e]) { const r = (here + s.O * .8) / (s.F * 1.3 + 1.2);
    if (r > (aims.length ? Z.stop : s.push ? Z.start : Z.local) && (aims.length || here > .6 * s.G)) { const same = x => aims.filter(y => y === x).length, i = aims.length ? aims.sort((a, b) => same(b) - same(a))[0] : strike(g, D, k, s, Z);
      if (i >= 0) { const used = []; for (const a of [...l].sort((a, b) => far(a.i, i) - far(b.i, i))) { if (order === 'push' && chase(a)) continue; const j = used.length ? beside(g, i, a, used, s.e) : i; used.push(j); if (a.job && a.job.k === 'push' && a.job.i === j && a.o.k !== 'hold') continue; goes(a, 'push', j); } return; } } }
  // hold: stand on good ground close to the front, behind a river if there is one, spread along the sector
  const z = g.zone(s.i), spots = [], good = i => { let b = 0; if (bank) for (let j = off[i]; j < off[i + 1]; j++) if (bank[j] && D.F[nb[j]] >= D.F[i]) b++; return Math.log(LANDS[land[i]].def * fort[i]) * 1.4 + (pop[i] > 1.2 ? .25 : 0) + .09 * Math.min(3, b) - .55 * Math.max(0, D.F[i] / (s.G + 1) - Z.fear); };
  for (const a of l.sort((a, b) => might(b) - might(a))) { if (order === 'push' && chase(a)) continue; if (a.job && a.job.k !== 'hold') a.job = null;
    let b = -1, bv = -1e9; for (let m = 0; m < z.c.length; m++) { const i = z.c[m]; if (ctl[i] !== k && !ally[k * K + ctl[i]]) continue; let v = good(i) - far(a.i, i) / 1500 - z.d[m] / 700; if (i === a.i) v += .3; if (a.job && a.job.i === i) v += .35; for (const p of spots) { const d = far(p, i); if (d < 210) v -= .9 * (1 - d / 260); } if (v > bv) { bv = v; b = i; } }
    if (b < 0) b = s.i; spots.push(b); if (far(a.i, b) < 75 && (ctl[a.i] === k || ally[k * K + ctl[a.i]])) { if (a.o.k !== 'hold') g.tell(a, 'hold', {}); a.job = { k: 'hold', s: s.i, i: b, t: a.job ? a.job.t : g.t }; continue; }
    if (a.job && a.job.i === b && a.o.k === 'go') continue; goes(a, 'hold', b); } }

function strike(g, D, k, s, Z) { // where a push should go: cities worth taking that are near and weakly held, land of our own first, or the neck behind an army that sticks out
  const { off, nb, land } = g.map, { ctl, own, pop, fort } = g, I = g.isles(), cap = g.home0(s.e), home = g.home0(k); let best = -1, bv = 0; const odds = i => 1 / (1 + (D.F[i] * LANDS[land[i]].def * fort[i] + 2 * Math.sqrt(pop[i])) / (s.G + 1)), look = (i, v) => { if (v > bv) { bv = v; best = i; } };
  for (const q of D.towns[s.e] || []) { const i = q.i; if (ctl[i] !== s.e || I[i] !== I[s.i]) continue; const d = far(i, s.i); if (d < 900) look(i, (.5 + Math.sqrt(q.p) + (i === cap ? 2.2 : 0) + (own[i] === k ? 1.2 : 0) + (i === home ? 2 : 0)) / (1 + (d / 330) ** 1.5) * odds(i)); }
  for (const i of s.c) for (let j = off[i]; j < off[i + 1]; j++) { const w = nb[j]; if (ctl[w] !== s.e) continue; let n = 0, m = 0; for (let x = off[w]; x < off[w + 1]; x++) { m++; if (ctl[nb[x]] === k) n++; } look(w, (.25 + .35 * Math.sqrt(pop[w]) + (own[w] === k ? .8 : 0) + n / m * .5) * odds(w)); }
  if (Z.neck) for (const x of s.near) if (x.o.k !== 'flee' && ctl[x.i] === s.e) { const i = neck(g, D, x.i, s, Z.neck); if (i >= 0) look(i, Z.trap * (1 + 1.6 * clamp(might(x) / (s.G + 1), 0, 1)) * odds(i)); }
  return best; }

const navy = (g, l) => { let v = 0; for (const k of l) for (const f of g.host[k]) if (f.f && !f.gone) v += f.P * f.e; return v; }; // strength of the warships of some countries

function neck(g, D, i0, s, most) { // walk out from an army ring by ring. A ring of three cells or fewer with much more land behind it is a neck
  const { off, nb } = g.map, { ctl } = g, { vis } = D, v = ++D.v, h = ctl[i0]; let L = [i0], n = 1, b = null; vis[i0] = v; for (let d = 1; d < 8; d++) { const M = []; for (const i of L) for (let j = off[i]; j < off[i + 1]; j++) { const w = nb[j]; if (ctl[w] === h && vis[w] !== v) { vis[w] = v; M.push(w); } } if (!M.length) return -1; if (d > 1 && M.length <= most && n < 36 && (!b || M.length <= b.length)) b = M; n += M.length; if (n > 90) break; L = M; }
  if (!b || n < 50) return -1; return b.reduce((x, y) => far(y, s.i) < far(x, s.i) ? y : x); }

function beside(g, i, a, used, e) { // a second army goes next to the first, not onto it
  const ok = (j, d) => d > 80 && d < 300 && g.ctl[j] === e && !used.some(u => u !== i && far(u, j) < 110); if (a.job && a.job.k === 'push' && ok(a.job.i, far(a.job.i, i))) return a.job.i;
  const z = g.zone(i); let b = i, bv = 1e9; for (let m = 1; m < z.c.length && z.d[m] < 270; m++) { const j = z.c[m]; if (!ok(j, z.d[m])) continue; const v = far(a.i, j) + z.d[m] * .5; if (v < bv) { bv = v; b = j; } } return b; }

function exit(g, D, a) { // the nearest land of ours that still gets supplies
  const I = g.isles(); let b = -1, bd = 1400; for (const q of D.towns[a.k] || []) if (g.ctl[q.i] === a.k && I[q.i] === I[a.i] && g.net[q.i] < 3000) { const d = far(q.i, a.i); if (d < bd) { bd = d; b = q.i; } } return b; }

function retire(g, D, a) { a.job = { k: 'rest', s: a.i, i: -1, t: g.t }; if (!g.tell(a, 'rest', {})) return; // pull back to a quiet city
  const I = g.isles(); let b = -1, bv = 1e9; for (const q of D.towns[a.k] || []) { const d = far(a.i, q.i); if (d > 1500 || g.prog[q.i] > .05 || I[q.i] !== I[a.i]) continue; const v = Math.abs(d - 330) + D.F[q.i] / (might(a) + 1) * 260 - Math.min(150, q.p * 30); if (v < bv) { bv = v; b = q.i; } } a.job.i = b; if (b < 0 || b === a.i) g.tell(a, 'hold', {}); else D.todo.add(a); }

function tidy(g, S, l, total, human, Z) { // join crumbs, split giants
  if (human || !l.length) return; const mean = total / l.length;
  for (const s of S) if (s.list.length > 1) { const q = [...s.list].sort((a, b) => a.P - b.P), a = q[0]; if (a.P < .3 * mean || l.length > 12) { const b = q.slice(1).find(x => far(x.i, a.i) < (a.hit ? 150 : 500)); if (b) { g.merge([b.id, a.id]); return; } } }
  const want = clamp(Math.max(S.filter(s => !s.pal).length + 1, Math.round(Z.size * (.7 + Math.log2(1 + total / 14)))), 2, 11); if (l.length < want) { const b = l.reduce((x, y) => y.P > x.P ? y : x); if (b.P > 1.7 * total / want && b.P > 6 && !b.hit) { const id = g.split(b.id, .5), n = id && g.army(id); if (n) n.job = null; } } }

// ---------- peace ----------
function edges(g, D, k) { // border cells towards each neighbour
  const { off, nb } = g.map, { ctl } = g, E = new Map(); for (let n = D.start[k]; n < D.start[k + 1]; n++) { const i = D.land[n]; if (ctl[i] === k) for (let j = off[i], l = -1; j < off[i + 1]; j++) { const b = ctl[nb[j]]; if (b === k || b === l) continue; l = b; let e = E.get(b); if (!e) E.set(b, e = []); if (e[e.length - 1] !== i) e.push(i); } } return E; }

function camp(g, k, i, r) { // the best ground for a camp near cell i
  const z = g.zone(i), { land } = g.map; let b = i, bv = -1e9; for (let m = 0; m < z.c.length && z.d[m] < r; m++) { const j = z.c[m]; if (g.ctl[j] !== k) continue; const v = Math.log(LANDS[land[j]].def * g.fort[j]) + (g.pop[j] > 1.2 ? .3 : 0) - z.d[m] / 420; if (v > bv) { bv = v; b = j; } } return b; }

function danger(g, k, b) { // how much country k should fear its neighbour b, 0 to about 4
  const K = g.map.K, B = g.c[b]; if (!B.alive || B.fallen || g.ally[k * K + b] || B.lord === k) return 0; const like = g.rel[b * K + k], p = g.P(b) / (g.P(k) + .1); return clamp((-like - 8) / 60, 0, 1.4) * Math.sqrt(clamp(p, 0, 2.5)) + (B.enemies.length && like < 30 ? .14 : 0); }

function posts(g, D, c, l, all = true) { // spread armies over the capital, risky borders and large cities. Only what is clearly out of place moves
  const k = c.i, { K } = g.map, human = k === g.me; if (!c.enemies.length) for (const a of g.host[k]) if (a.trip && a.trip.op && a.s < 0) a.trip = a.job = null; // the landing is off
  const raw = c.occPop + c.loose; if (human || l.length > 1) l = police(g, D, c, l, !human ? Math.round(l.length * clamp(raw / (c.ownPop + .1), 0, .4)) : raw > .05 ? Math.max(1, Math.round(l.length * clamp(3 * raw / (c.ownPop + .1), 0, .7))) : 0); if (!l.length) return; const P = sum(l.map(a => a.P)) + 1e-6, want = [{ i: g.home0(k), w: .7 }];
  for (const [b, e] of edges(g, D, k)) { if (g.war[k * K + b]) continue; let w = danger(g, k, b); if (w < .1) continue; const at = e[e.length >> 1]; let mass = 0; if (g.rel[b * K + k] < 0) for (const x of g.host[b]) if (!x.f && far(x.i, at) < 520) mass += x.P; mass = clamp(mass / (g.P(k) + .1) - .35, 0, 1.3); if (mass > .3) D.alarm[k] = g.t + 90; w *= 1 + 1.6 * mass; // a neighbour massing troops is answered
    const parts = e.length > 46 ? [.5, .18, .82] : e.length > 20 ? [.3, .7] : [.5]; parts.forEach((f, n) => want.push({ i: e[Math.min(e.length - 1, e.length * f | 0)], w: w * (n ? .7 : 1), b })); }
  let T = D.homes.get(k); if (!T) D.homes.set(k, T = g.map.cities.filter(q => g.ctl[q.i] === k).sort((a, b) => b.p - a.p).slice(0, 7)); for (const q of T) if (g.ctl[q.i] === k) want.push({ i: q.i, w: .1 + .11 * Math.sqrt(q.p) });
  const sent = g.map.posts?.[k]; if (sent && !human) for (const [i, m] of sent) if (g.ctl[i] === k || g.ally[k * K + g.ctl[i]] && g.saga && g.saga.live) want.push({ i, w: .3 + .06 * m }); // where its armies stood in 1939
  want.sort((a, b) => b.w - a.w); const at = []; for (const gap of [420, 230, 90]) for (const w of want) if (at.length < l.length && !at.includes(w) && !at.some(p => far(p.i, w.i) < gap)) at.push(w); if (!at.length) return; const W = sum(at.map(p => p.w)), left = new Set(l); let moves = 0;
  const I = g.isles(); for (const p of at) { let a = null, bv = 1e9; for (const x of left) { const sea = I[x.i] !== I[p.i]; if (sea && !g.ferry) continue; const v = far(x.i, p.i) / 900 + (sea ? .8 : 0) + .5 * Math.abs(Math.log((x.P + .01) / (P * p.w / W + .01))) - (x.job && x.job.k === 'post' && far(x.job.i, p.i) < 260 ? .7 : 0); if (v < bv) { bv = v; a = x; } } if (!a) continue; left.delete(a); a.share = p.w / W;
    if (a.o.k === 'go' && a.job && a.job.k === 'post' && far(a.job.i, p.i) < 260) continue; if (far(a.i, p.i) < 230) { if (!a.job || a.job.k !== 'post') a.job = { k: 'post', s: p.i, i: a.i, t: g.t }; if (a.o.k !== 'hold' && a.o.k !== 'go') g.tell(a, 'hold', {}); continue; } if (moves >= (all ? 2 : 1) || human && p.w < .4) continue; moves++; a.job = { k: 'post', s: p.i, i: camp(g, k, p.i, 170), t: g.t }; D.todo.add(a); }
  for (const a of left) { a.share = .02; if (!a.job || a.job.k !== 'post') { a.job = { k: 'post', s: a.i, i: a.i, t: g.t }; if (a.o.k !== 'hold') g.tell(a, 'hold', {}); } }
  if (human) return; const n = clamp(Math.round(.7 + Math.log2(1 + P / 14)), 1, 9), big = l.reduce((x, y) => y.P > x.P ? y : x), low = l.reduce((x, y) => y.P < x.P ? y : x); if (sent && l.length < sent.length + 3) return; // the right number of armies for its size
  if (l.length < n && big.P > 1.9 * P / l.length || l.length < n - 2 && big.P > 5) { const id = g.split(big.id, .5), x = id && g.army(id); if (x) x.job = null; } else if (l.length > 1 && (l.length > n + 2 || low.P < .12 * P / l.length)) { let b = null, bd = 2500; for (const x of l) if (x !== low) { const d = far(x.i, low.i); if (d < bd) { bd = d; b = x; } } if (b) g.merge([b.id, low.id]); } }

function police(g, D, c, l, n) { // some armies keep order in occupied land. Returns the others
  const k = c.i, on = l.filter(a => a.job && a.job.k === 'police' && a.o.k === 'police' && a.sup > .3), rest = l.filter(a => !on.includes(a)); while (on.length > n) rest.push(on.pop()); if (on.length < n && c.occPop + c.loose > .05) { const a = rest.filter(a => !a.hit && a.org > .5).sort((a, b) => a.P - b.P)[0]; if (a) { a.job = { k: 'police', s: a.i, i: a.i, t: g.t }; if (g.tell(a, 'police', {})) a.job = null; else { rest.splice(rest.indexOf(a), 1); } } } for (const a of rest) if (a.o.k === 'police') { a.job = null; g.tell(a, 'hold', {}); } return rest; }

function idle(g, D, c, l) { // at war, but no enemy within reach over land
  if ((g.t + c.i) % 40 < TURN) posts(g, D, c, l); }

function obey(g, D) { // ways take time to find, so a tick has room for about a dozen short ones, or a few and then one that is very long or goes over the sea
  const I = g.isles(), era = g.map.era; let n = 0, late = null; for (const a of D.todo) { if (n > 16) return; const j = a.job; if ((n > 3 || era && a !== late) && j && j.i >= 0 && (I[a.i] !== I[j.i] || far(a.i, j.i) > 1500)) { if (era && !late && n < 11) { late = a; D.todo.delete(a); D.todo.add(a); } continue; } /* in 1939 the empires have so many long ways that the short ones go first: a long one goes to the end of the line and has its turn there */ D.todo.delete(a); if (!j || a.gone || a.s >= 0 || a.trip || a.o.k === 'flee' || !(j.i >= 0) || !a.auto && a.k === g.me) continue; if (a.i === j.i) { g.tell(a, 'hold', {}); continue; } if (a.o.k === 'go' && a.o.i === j.i && a.path && a.path.length) continue;
    const why = g.tell(a, 'go', { i: j.i }); n += a.trip ? 16 + 1 : why ? 5 : 1 + a.path.length / 9; if (why) { a.bar = { i: j.i, t: g.t + 80 }; if (j.k === 'push' && g.c[a.k].enemies.includes(g.ctl[j.i])) g.tell(a, 'take', { b: g.ctl[j.i] }); else a.job = null; } } }

Object.assign(Game.prototype, {
  command() { // called every tick, before the armies move
    const D = desk(this), { c, t } = this, slow = this.grade.wit ? 1 : 2; if (t - D.t >= TURN || t < D.t || this.rescan && t !== D.t) survey(this, D); if (t % 240 === 0) D.homes.clear(); let wars = 0; for (const a of c) if (a.alive && a.enemies.length) wars++; this.busyK = wars;
    let n = 0; const turn = clamp(Math.ceil(wars / 3), TURN, 2 * TURN) * slow; for (const a of c) if (a.alive && !a.fallen) { if (a.enemies.length || a.plan) { if ((t + n++) % (a.i === this.me ? TURN : turn) === 0 || this.eager && this.eager.includes(a.i) && a.i !== this.me) lead(this, D, a); } // countries at war take turns, so no tick gets them all
      else if ((t + 7 * a.i) % (D.alarm[a.i] > t ? 15 : a.i === this.me && a.occPop + a.loose > .05 ? 20 : this.host[a.i].length < 4 ? 120 : 60) === 0) { const l = this.host[a.i].filter(x => x.auto && !x.mil && able(x) && x.o.k !== 'join'); if (l.length) posts(this, D, a, l); } }
    if (this.eager) this.eager = undefined; obey(this, D); },
  frontP(k, b) { // how strong country k is where it meets country b
    const S = desk(this).fronts[k].filter(s => s.e === b); let v = 0; for (const a of this.host[k]) { if (a.f || a.gone) continue; let d = 1e9; for (const s of S) d = Math.min(d, far(s.i, a.i)); v += a.P * a.e * (a.o.k === 'flee' ? .4 : 1) * (S.length ? clamp(1.2 - d / 1500, .15, 1) : .3); } return v; },
  massed(k, b) { // before an attack: how much of the army it needs already stands at that border, 0 to 1
    const S = desk(this).fronts[k].filter(s => s.e === b); if (!S.length) return 1; let v = 0, all = 0; for (const a of this.host[k]) if (able(a)) { const p = might(a); all += p; if (S.some(s => far(s.i, a.i) < 480)) v += p; } return v / (Math.min(all, 2.2 * this.field(b) + 1) + 1e-6); },
  depot(k) { // where new troops go: the army that is weakest for its job, as long as supplies get through
    let b = null, bv = 1e9; const war = this.c[k].enemies.length > 0; for (const a of this.host[k]) { if (!able(a) || a.mil || this.ctl[a.i] !== k || this.prog[a.i] > .1) continue; let v = a.P / Math.max(.05, a.share || .3); if (war) { if (a.sup < .5) continue; v = a.P * (a.hit ? 2.2 : 1) * (a.job && FIGHT.has(a.job.k) ? 1 : 2); } if (v < bv) { bv = v; b = a; } } return b ? b.i : -1; }
});
if (typeof module !== 'undefined') module.exports = Sim;
})(this);
