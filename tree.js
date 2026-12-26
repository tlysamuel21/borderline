// Research as a tree: six paths, and every step unlocks something. Adds its methods to Game from sim.js. No drawing here.
//
// There are two kinds of steps, and each one has an id:
//   "1.5"      a version: step 5 of track 1 (tanks). The tracks are those of LAB, a.lv[track] says how far a country is. A step is done when the level has reached its number
//   "bridge"   know-how, see KNOW: something that a country can do or cannot do. It hangs on one step of a track
// The player:      a.know = [ids of his know-how], a.part = { id: the share that is done }, a.quest = [ids]: what the researchers do now and after that, a.free = 1 when they chose it themselves
// The others:      they know what belongs to their level as soon as they are HEAD of a step past it
//   g.knows(k, 'bridge')   the question that all other rules ask · g.step(id) everything the interface needs about a step · g.act('study', id, add) starts a step (and all that must come before it) or puts it at the end of the list
(function (root) {
'use strict';
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim, { Game, YEAR, T, NT, LAB, IND, SCI, LOG, ADM } = Sim;
const TOP = 8, HEAD = 1.5; // steps on each track

const PATHS = [
  { k: 'army', name: 'Army', text: 'Soldiers, tanks and artillery', tracks: [0, 1, 2] },
  { k: 'sea', name: 'Navy', text: 'Warships, landings and blockades', tracks: [5] },
  { k: 'air', name: 'Air', text: 'Aircraft and air defense', tracks: [3, 4] },
  { k: 'drone', name: 'Drones', text: 'Cheap, quick and everywhere', tracks: [6] },
  { k: 'eco', name: 'Economy', text: 'Factories, science and supplies', tracks: [IND, SCI] },
  { k: 'state', name: 'State', text: 'Moving armies and running a country', tracks: [LOG, ADM] } ];
const STEPS = { // the names of the steps that are no weapons
  [IND]: ['Workshops', 'Assembly lines', 'Power grid', 'Automated plants', 'Robot factories', '3D printing', 'Smart factories', 'Self-running factories'],
  [SCI]: ['Public schools', 'Technical colleges', 'Research institutes', 'Computer networks', 'Supercomputers', 'Artificial intelligence', 'Quantum computers', 'Thinking machines'],
  [LOG]: ['Truck convoys', 'Supply depots', 'Container supply', 'Satellite tracking', 'Air bridges', 'Supply drones', 'Self-driving convoys', 'Supply from anywhere'],
  [ADM]: ['Village offices', 'County offices', 'Digital files', 'Online government', 'Fair courts', 'Anti-corruption office', 'Smart cities', 'Digital citizens'] };
const GAINS = { [IND]: 'Your economy grows faster, and everything you order costs less.', [SCI]: 'All your research gets faster.', [LOG]: 'Your armies move faster, and supplies reach farther.', [ADM]: 'Your people are happier, and new land settles faster.' };

// at: [track, step] that comes before it. cost: compared with one step of that track. late: today's figures already hold what a country does of this, so nobody has it when a game starts
const KNOW = [
  { id: 'winter', name: 'Winter gear', at: [0, 3], cost: .3, text: 'Your armies fight and march in snow as well as in summer.' },
  { id: 'reserve', name: 'Reserves', at: [0, 4], cost: .4, text: 'A third more people can serve in your army.' },
  { id: 'alpine', name: 'Mountain troops', at: [0, 5], cost: .4, text: 'Mountains, hills and jungle slow your armies only half as much, and hide your enemies less.' },
  { id: 'medic', name: 'Field hospitals', at: [0, 6], cost: .5, text: 'A quarter fewer of your soldiers are lost.' },
  { id: 'bridge', name: 'Bridge tanks', at: [1, 3], cost: .3, text: 'Rivers no longer protect your enemies.' },
  { id: 'repair', name: 'Repair crews', at: [1, 4], cost: .4, text: 'A quarter fewer of your tanks are lost.' },
  { id: 'relay', name: 'Fast rotation', at: [1, 5], cost: .4, text: 'Tired armies are fresh again twice as fast.' },
  { id: 'sapper', name: 'Bunker busters', at: [2, 4], cost: .4, text: 'Forts and fortified cities protect your enemies only half as much.' },
  { id: 'marine', name: 'Marines', at: [5, 3], cost: .4, text: 'Your landings on a coast hit a third harder.' },
  { id: 'convoy', name: 'Convoys', at: [5, 4], cost: .4, text: 'A blockade stops only half of your trade.' },
  { id: 'sub', name: 'Submarines', at: [5, 5], cost: .5, text: 'Your fleets fight a fifth stronger and shut ports from farther away.' },
  { id: 'atom', name: 'Nuclear engines', at: [5, 6], cost: .5, text: 'Your fleets stay strong however far they are from home.' },
  { id: 'lift', name: 'Air supply', at: [3, 4], cost: .4, text: 'An army that is cut off still gets almost half of its supplies.' },
  { id: 'stealth', name: 'Stealth coating', at: [3, 5], cost: .5, text: 'Air defense stops only half as many of your aircraft.' },
  { id: 'radar', name: 'Radar network', at: [4, 4], cost: .4, text: 'Your air defense works half as well again over your own land.' },
  { id: 'shield', name: 'Missile shield', at: [4, 5], cost: .6, text: 'Four of five nuclear warheads are shot down.' },
  { id: 'fab', name: 'Drone factories', at: [6, 3], cost: .4, text: 'Drones cost a third less and are built twice as fast.' },
  { id: 'wall', name: 'Drone wall', at: [6, 4], cost: .4, text: 'Whoever attacks you in your own country loses a quarter more.' },
  { id: 'seadrone', name: 'Sea drones', at: [6, 5], cost: .4, text: 'Enemy warships that wait off your ports lose ships.' },
  { id: 'swarm', name: 'Hunter drones', at: [6, 6], cost: .5, text: 'Enemies who have dug in are found: it no longer helps them.' },
  { id: 'prefab', name: 'Ready-made buildings', at: [IND, 3], cost: .3, text: 'Everything you build in a city is ready in half the time.' },
  { id: 'cycle', name: 'Recycling', at: [IND, 4], cost: .4, late: 1, text: 'Your country needs 40% less metal and rare minerals.' },
  { id: 'power', name: 'Clean power', at: [IND, 5], cost: .5, late: 1, text: 'Your country needs 40% less oil and gas.' },
  { id: 'synth', name: 'Synthetic fuel', at: [IND, 6], cost: .5, late: 1, text: 'Your own factories make a quarter of the fuel you need.' },
  { id: 'agro', name: 'Better seeds', at: [SCI, 3], cost: .3, late: 1, text: 'Your farms grow a third more food.' },
  { id: 'campus', name: 'Science parks', at: [SCI, 4], cost: .4, text: 'Universities and technology cities help your research half as much again.' },
  { id: 'cure', name: 'Modern medicine', at: [SCI, 5], cost: .4, late: 1, text: 'People live longer: your population grows by 0.4% more a year.' },
  { id: 'depot', name: 'Great stores', at: [LOG, 3], cost: .3, text: 'Your stores hold 24 months instead of 12.' },
  { id: 'rail', name: 'Army railways', at: [LOG, 4], cost: .4, text: 'Your armies move half as fast again inside your country.' },
  { id: 'pipe', name: 'Field pipelines', at: [LOG, 5], cost: .4, text: 'Supplies reach a third farther into enemy land.' },
  { id: 'radio', name: 'World radio', at: [ADM, 2], cost: .3, text: 'Your influence grows 40% faster.' },
  { id: 'plan', name: 'City planning', at: [ADM, 3], cost: .4, text: 'Every city has room for one more building.' },
  { id: 'civil', name: 'Civil service', at: [ADM, 4], cost: .4, text: 'Land you take settles down a third faster.' },
  { id: 'bonds', name: 'State bonds', at: [ADM, 5], cost: .4, text: 'Debts cost less than half as much, and you may borrow twice as much.' },
  { id: 'spies', name: 'Secret service', at: [ADM, 6], cost: .4, text: 'Paying rebels costs half as much influence, and you can do it twice as often.' } ];
const NW = KNOW.length, AT = Object.fromEntries(KNOW.map((w, j) => [w.id, j])), FLOOR = l => Math.floor(l + 1e-6);
const path = t => PATHS.find(p => p.tracks.includes(t)), split = id => id in AT ? null : id.split('.').map(Number); // [track, step] of a version, null for know-how
for (const p of PATHS) p.ids = [...p.tracks.flatMap(t => Array.from({ length: TOP }, (_, l) => `${t}.${l + 1}`)), ...KNOW.filter(w => p.tracks.includes(w.at[0])).map(w => w.id)];
const called = id => { const v = split(id); return v ? v[0] < NT ? T[v[0]].v[v[1] - 1] : STEPS[v[0]][v[1] - 1] : KNOW[AT[id]].name; }; // the name of a step

Object.assign(Sim, { PATHS, KNOW, STEPS, called });
Object.assign(Game.prototype, {
  knows(k, id) { return !!this.lore && this.lore[k * NW + AT[id]] === 1; },
  grown(a, w) { return !w.off && a.lv[w.at[0]] >= (w.late ? Math.max(w.at[1], a.lv0[w.at[0] - NT]) : w.at[1]) + HEAD; }, // would a country of this level know it by itself?
  recall1() { // who knows what: at the start, after loading, and for the computer's countries again every few months
    const { c, me } = this, X = this.lore ??= new Uint8Array(c.length * NW); for (const a of c) { const o = a.i * NW; if (a.i === me) { a.know ??= KNOW.filter(w => this.grown(a, w)).map(w => w.id); for (let j = 0; j < NW; j++) X[o + j] = a.know.includes(KNOW[j].id) ? 1 : 0; } else for (let j = 0; j < NW; j++) if (!X[o + j] && this.grown(a, KNOW[j])) X[o + j] = 1; a.deep = X[o + AT.pipe] ? 1.33 : 1; } },

  // ---- the player's research ----
  has(id) { const v = split(id), a = this.c[this.me]; return v ? a.lv[v[0]] >= v[1] - 1e-6 : this.knows(this.me, id); }, // is a step done?
  before(id) { // the steps that must come first, in order
    const v = split(id), a = this.c[this.me], [t, to] = v ? [v[0], v[1] - 1] : KNOW[AT[id]].at, l = []; for (let n = FLOOR(a.lv[t]) + 1; n <= to; n++) l.push(`${t}.${n}`); return l; },
  term(id) { // years this one step still takes
    const v = split(id), a = this.c[this.me]; if (!v) { const w = KNOW[AT[id]]; return w.cost * (1 - ((a.part || {})[id] || 0)) / this.study(a, w.at[1] + .5); } let l = Math.max(a.lv[v[0]], v[1] - 1), t = 0; while (l < v[1] - 1e-6) { const d = Math.min(.1, v[1] - l); t += d / this.study(a, l + d / 2); l += d; } return t; },
  portion(id) { const v = split(id), a = this.c[this.me]; return this.has(id) ? 1 : v ? Math.max(0, Math.min(1, a.lv[v[0]] - v[1] + 1)) : (a.part || {})[id] || 0; }, // how much of it is done
  pick(id, add) { // the player wants this step. Everything on the way to it comes first. Work on other steps is not lost
    if (!split(id) && !(id in AT)) return 'There is no such step.'; const a = this.c[this.me]; if (this.has(id)) return 'You have that already.'; const l = [...this.before(id), id], old = add && !a.free ? a.quest || [] : []; a.quest = [...old, ...l.filter(x => !old.includes(x))]; a.free = 0; a.lab = a.on = this.trackOf(a.quest[0]); return ''; },
  drop(id) { const a = this.c[this.me], q = a.quest || [], n = q.indexOf(id); if (n < 0) return ''; a.quest = q.filter((x, i) => i !== n && !(i > n && this.before(x).includes(id))); if (!a.quest.length) this.muse(a); return ''; }, // take a step off the list, and what needs it
  trackOf(id) { const v = split(id); return v ? v[0] : KNOW[AT[id]].at[0]; },
  fancy(a) { // what the researchers do next when the player has not said it: what fits the focus of the country, or more of the same
    const F = Sim.FOCUS && Sim.FOCUS[a.focus], P = F ? F.path : []; let best = null, bv = 0; P.forEach((k, r) => { if (k === 'sea' && !(this.portsOf && this.portsOf(a.i).length)) return; for (const id of PATHS.find(p => p.k === k).ids) { if (this.has(id) || this.before(id).length) continue; const v = [1, .7, .5, .4][r] * (split(id) ? 1 : .85) / this.term(id) ** .7 * (.85 + .3 * this.R()); if (v > bv) { bv = v; best = id; } } }); if (best) return best;
    const t0 = a.on ?? a.lab ?? 0; for (let n = 0; n < LAB.length; n++) { const t = (t0 + n) % LAB.length, l = FLOOR(a.lv[t]) + 1; if (l <= TOP) return `${t}.${l}`; } const w = KNOW.find(w => !w.off && !this.has(w.id)); return w ? w.id : null; },
  muse(a) { const id = this.fancy(a); a.free = 1; a.quest = id ? [id] : []; if (id) a.lab = a.on = this.trackOf(id); }, // the researchers choose for themselves
  learn(a) { // one tick of research
    if (a.lab !== a.on) { a.quest = []; a.on = a.lab; a.free = 1; } // a game from before the tree: go on with what it was doing
    const Q = a.quest ??= [], P = a.part ??= {}; while (Q.length && this.has(Q[0])) Q.shift(); if (!Q.length) this.muse(a); const id = a.quest[0]; if (!id) { a.labRate = 0; return; }
    const v = split(id), t = this.trackOf(id); a.lab = a.on = t; for (let n = 0; n < a.lv.length; n++) if (n !== t || !v) a.lv[n] = Math.min(Sim.TOPL, a.lv[n] + .015 / YEAR);
    if (v) { const r = a.labRate = this.study(a, a.lv[t]); a.lv[t] = Math.min(Sim.TOPL, a.lv[t] + r / YEAR); if (a.lv[t] >= v[1] - 1e-6) this.unlocked(a, id); }
    else { const w = KNOW[AT[id]], r = a.labRate = this.study(a, w.at[1] + .5); P[id] = (P[id] || 0) + r / w.cost / YEAR; if (P[id] >= 1) { delete P[id]; a.know.push(id); this.recall1(); this.unlocked(a, id); } } },
  unlocked(a, id) { // a step is done
    const v = split(id), own = !a.free; a.quest = a.quest.filter(x => x !== id); this.eureka = { id, t: this.t, last: own && !a.quest.length }; if (!a.quest.length) this.muse(a);
    this.say(v ? v[0] < NT ? `New version ready: ${called(id).toLowerCase()}.` : `${called(id)}: ${GAINS[v[0]]}` : `New know-how: ${KNOW[AT[id]].name.toLowerCase()}. ${KNOW[AT[id]].text}`, 'idea', a.i); }, // idea: plan.js shows it on a card of its own
  step(id) { // for the interface: one step of the tree
    const v = split(id), a = this.c[this.me], [t, l] = v || KNOW[AT[id]].at, need = this.before(id), Q = a.quest || [], w = v ? null : KNOW[AT[id]]; return { id, track: t, step: l, know: !v, path: path(t).k, name: called(id), done: this.has(id), share: this.portion(id), need, open: !need.length && !this.has(id), turn: Q.indexOf(id), now: Q[0] === id, years: this.has(id) ? 0 : this.term(id), all: this.has(id) ? 0 : [...need, id].reduce((s, x) => s + this.term(x), 0),
      text: w ? w.text : t < NT ? this.stronger(t, l) : GAINS[t] }; },
  stronger(t, l) { const one = T[t].name.toLowerCase(), before = l > 1 ? T[t].v[l - 2].toLowerCase() : ''; return before ? `New ${one} are about a third stronger than ${before}. Upgrade the ones you have in the Army panel.` : `Your first ${one}.`; },
  tasks() { let s = 0; const a = this.c[this.me]; return (a.quest || []).map(id => ({ ...this.step(id), at: s += this.term(id) })); } // the player's list: at = years until each one is done
});
if (typeof module !== 'undefined') module.exports = Sim;
})(this);
