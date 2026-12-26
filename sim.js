// The rules of the game. No drawing here, so it can also run without a browser.
// The world is about 23,000 cells. Each cell knows whose it is (own), who holds it now (ctl),
// who it belonged to at the start (home), and how settled it is (hold, 0 to 1).
// In a war two countries can share a cell: alt is the second one and prog its share. Past one half, the cell changes hands.
// Armies live in war.js, ships, ports and trade in sea.js, the computer's generals in gen.js. They add their methods to Game.
(function (root) {
'use strict';
const Sim = {}; // everything the rules files share. The other files add to it

const YEAR = 120;             // ticks in a year, 3 days each
const START = Date.UTC(2027, 0, 1);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sum = a => { let s = 0; for (const v of a) s += v; return s; };
// The time a game plays in. The rules count in years of 120 ticks everywhere, but in 1939 one tick is only one day. Sim.epoch (past.js) changes these numbers together with the troops and all names
//   start, day   the first day, and days in a tick          slow   real years in 120 ticks: what grows by so much a year is multiplied by it. Money is counted for 120 ticks          month  ticks in a month
//   levy  how many take up arms at home when an enemy comes          brick  what buildings cost whatever the size of a country          host  how much of a year's income a new army costs
//   make         the part of the economy that can make weapons at the usual speed. More orders than that take longer
//   rich         what each person of a rich country earns   loud   from which size of an economy the news report, compared with today         town  the same for cities          front, blood  how fast land changes hands in a war, and how many fall
const CLOCK = { era: '', start: START, day: 365.25 / YEAR, slow: 1, gear: 1, month: 10, rich: 60, loud: 1, town: 1, front: 1, blood: 1, tired: 1, levy: 1, brick: 1, host: 1, make: .02, wide: 1, fast: 0, spoil: [.75, .5, .75, .5, .25], calm: 0, swarm: .3, plan: .88 };

// ---------- troops ----------
// One unit is 1,000 soldiers, 1 tank, 1 gun, 1 aircraft, 1 battery, 1 ship or 100 drones.
// atk and def are strength in the open, in mountains and in cities. cost and up (yearly upkeep) are $B at US prices.
const T = [
  { k: 'inf', name: 'Infantry', one: 'soldiers', mul: 1000, step: [1, 10, 50], cost: .08, up: .16, time: .35, atk: [.55, .42, .45], def: [.9, 1.25, 1.35], loss: 1.2, tip: 'Holds ground. Best in cities and mountains.',
    v: ['Militia', 'Rifle infantry', 'Motorized infantry', 'Mechanized infantry', 'Digital infantry', 'Drone-linked infantry', 'Exosuit infantry', 'Robotic infantry'] },
  { k: 'tank', name: 'Tanks', one: 'tanks', mul: 1, step: [10, 100, 500], cost: .02, up: .004, time: .6, atk: [.065, .02, .025], def: [.05, .03, .035], loss: 1.6, tip: 'Fast, and breaks through open ground. Weak in mountains and cities.',
    v: ['Surplus tanks', 'Second-generation tanks', 'Third-generation tanks', 'Modernized tanks', 'Active-armor tanks', 'Fourth-generation tanks', 'Uncrewed tanks', 'Railgun tanks'] },
  { k: 'gun', name: 'Artillery', one: 'guns', mul: 1, step: [10, 100, 500], cost: .008, up: .002, time: .5, atk: [.02, .017, .028], def: [.02, .022, .02], loss: .8, tip: 'Steady everywhere and strong against cities.',
    v: ['Towed guns', 'Rocket launchers', 'Self-propelled guns', 'Guided shells', 'Precision rockets', 'Long-range missiles', 'Hypersonic missiles', 'Swarm missiles'] },
  { k: 'air', name: 'Aircraft', one: 'aircraft', mul: 1, step: [1, 10, 100], cost: .14, up: .05, time: 1, atk: [.55, .5, .4], def: [.38, .33, .28], loss: .5, tip: 'The hardest punch, until air defense shoots it down.',
    v: ['Old jets', 'Third-generation jets', 'Fourth-generation jets', 'Modernized jets', 'Stealth jets', 'Sixth-generation jets', 'Uncrewed wingmen', 'Near-space jets'] },
  { k: 'ad', name: 'Air defense', one: 'batteries', mul: 1, step: [1, 10, 50], cost: .2, up: .02, time: .8, atk: [0, 0, 0], def: [.12, .12, .15], loss: .4, tip: 'Cancels enemy aircraft and drones.',
    v: ['Flak guns', 'Short-range missiles', 'Medium-range missiles', 'Long-range missiles', 'Layered defense', 'Anti-ballistic shield', 'Laser defense', 'Autonomous shield'] },
  { k: 'ship', name: 'Warships', one: 'ships', mul: 1, step: [1, 5, 20], cost: 2.2, up: .9, time: 1.8, atk: [1.5, .8, 1.2], def: [1.5, .8, 1.2], loss: 0, tip: 'Needed to land troops overseas and to blockade.',
    v: ['Patrol boats', 'Corvettes', 'Frigates', 'Destroyers', 'Carrier group ships', 'Stealth ships', 'Uncrewed fleet', 'Arsenal ships'] },
  { k: 'drone', name: 'Drones', one: 'drones', mul: 100, step: [10, 100, 500], cost: .02, up: .006, time: .25, atk: [.1, .09, .09], def: [.1, .1, .1], loss: 2.5, tip: 'Cheap and quick to build, but lost fast.',
    v: ['Hobby drones', 'Quadcopters', 'Exploding drones', 'Strike drones', 'Long-range drones', 'Drone swarms', 'AI swarms', 'Autonomous hives'] }];
const NT = T.length;
// what you can research: the seven troop types, then four for the whole country
const LAB = [...T.map(t => ({ name: t.name, tip: 'Newer versions to buy. Each level adds about 38% strength.' })),
  { name: 'Industry', tip: 'Faster growth, and equipment costs 4% less per level.' }, { name: 'Science', tip: 'All research runs 15% faster per level.' },
  { name: 'Logistics', tip: 'Armies move faster, reach farther and fight better far from home.' }, { name: 'Administration', tip: 'Occupied land settles faster and the country is more stable.' }];
const IND = 7, SCI = 8, LOG = 9, ADM = 10, TOPL = 8.99, CAMP = 3; // CAMP: the place of the military base in BUILD and in g.lvl[n]
const Q = l => 1.38 ** (l - 4), QI = v => 4 + Math.log(v) / Math.log(1.38); // QI: the version that is worth v. Troops of different versions together are worth exactly the sum of both, so joining armies never costs strength
const DRAFT = [{ name: 'Volunteers', cap: .012, growth: 0, stab: 0, text: 'Up to 1.2% of your people can serve.' }, { name: 'Conscription', cap: .04, growth: -.004, stab: -4, text: 'Up to 4% can serve. Slightly slower growth.' }, { name: 'Total mobilization', cap: .1, growth: -.02, stab: -14, text: 'Up to 10% can serve. The economy and mood suffer.' }];
const BUILD = [
  { k: 'factory', name: 'Industrial zone', text: 'City economy +12%', max: 3 }, { k: 'uni', name: 'University', text: 'Research 5% faster', max: 3 },
  { k: 'fort', name: 'Fortifications', text: 'Nearby defense +30%', max: 3 }, { k: 'base', name: 'Military base', text: 'New armies form here', max: 3 }, // the first level makes armies, the next two make them sooner and stronger
  { k: 'port', name: 'Port', text: 'More sea trade, ships repaired faster', max: 3 }, { k: 'self', name: 'Speciality', text: 'What the city is known for', max: 3 }]; // the last one has a name of its own in every kind of city: title() in eco.js
// kinds of land: how slowly armies move there, how much it helps the defender, and which column of atk and def counts
const LANDS = [
  { k: 'plain', name: 'Plains', move: 1, def: 1, z: 0 }, { k: 'mount', name: 'Mountains', move: 2.3, def: 1.45, z: 1 }, { k: 'desert', name: 'Desert', move: 1.3, def: .95, z: 0 }, { k: 'forest', name: 'Forest', move: 1.4, def: 1.2, z: 0 },
  { k: 'jungle', name: 'Jungle', move: 1.9, def: 1.3, z: 1 }, { k: 'cold', name: 'Tundra', move: 1.6, def: 1.1, z: 0 }, { k: 'marsh', name: 'Marsh', move: 1.8, def: 1.25, z: 0 }, { k: 'hills', name: 'Hills', move: 1.5, def: 1.25, z: 1 }];

const BLOCS = [
  'USA CAN GBR FRA DEU ITA ESP PRT NLD BEL LUX DNK NOR ISL POL CZE SVK HUN ROU BGR GRC TUR HRV SVN ALB MNE MKD EST LVA LTU FIN SWE',
  'FRA DEU ITA ESP PRT NLD BEL LUX DNK POL CZE SVK HUN ROU BGR GRC HRV SVN EST LVA LTU FIN SWE AUT IRL MLT CYP', // the European Union: its members owe each other help too
  'RUS BLR KAZ KGZ TJK', 'USA JPN', 'USA KOR', 'USA AUS', 'USA PHL', 'CHN PRK', 'CHN HKG', 'RUS PRK', 'AUS NZL', 'SAU PAK TUR',
  'SAU ARE QAT KWT BHR OMN', 'NGA GHA CIV SEN BEN TGO GMB LBR SLE GIN GNB CPV', 'ZAF NAM BWA ZWE ZMB MOZ AGO TZA MWI LSO SWZ',
  'KEN UGA TZA RWA', 'BRA ARG URY PRY', 'MLI BFA NER',
  'TUR AZE', 'TUR CYN', 'USA KOS', 'ALB KOS', 'GRC CYP', 'IND BTN', 'AUS PNG', 'USA THA', 'IDN TLS', 'VNM LAO', 'SEN GMB'].map(s => s.split(' '));
const CALM = 'AUT CHE IRL MLT CYP AND'.split(' '); // in no alliance, but on good terms with the first one
const RIVALS = 'IND PAK 75,RUS UKR 95,KOR PRK 90,ISR IRN 90,USA CHN 45,USA RUS 45,USA IRN 85,USA PRK 65,SAU IRN 50,ARM AZE 30,CHN TWN 80,GRC TUR 45,ETH ERI 65,ETH SOM 35,IND CHN 45,ISR SYR 55,ISR LBN 60,ISR PSX 80,RUS POL 60,RUS GBR 55,RUS LTU 50,RUS EST 50,RUS LVA 50,RUS DEU 45,RUS FRA 45,RUS FIN 50,DZA MAR 60,MAR SAH 60,SRB KOS 80,VEN GUY 60,VEN COL 40,SOM SOL 70,CYP CYN 60,CYP TUR 45,SDN SDS 32,COD RWA 70,PAK AFG 70,JPN CHN 45,JPN PRK 65,VNM CHN 14,PHL CHN 45,USA CUB 50,EGY ETH 40,ISR YEM 60,SAU YEM 50,THA KHM 60,BOL CHL 25,GBR ARG 25,BIH SRB 20,GEO RUS 40,MDA RUS 50';
// how well countries get on when a game starts, beyond alliances and rivals: whole groups at least this well, then single pairs
const TIES = [[24, 'IDN MYS SGP THA VNM PHL MMR KHM LAO BRN TLS'], [24, 'MEX GTM HND SLV CRI PAN BLZ DOM COL PER ECU CHL BOL BRA ARG URY PRY GUY SUR'], [30, 'JAM TTO BHS GUY BLZ SUR HTI DOM'], [26, 'EGY SAU ARE QAT KWT BHR OMN JOR PSX MAR TUN LBN IRQ LBY MRT SYR'], [26, 'KAZ UZB KGZ TJK TKM'],
  [22, 'CMR GAB COG GNQ CAF TCD STP COD AGO'], [24, 'KEN UGA TZA ETH DJI SOM SDS BDI MDG COM MUS MWI ZMB'], [20, 'NGA NER BEN CMR TCD GHA MRT SEN MLI GIN CIV BFA'], [34, 'AUS NZL PNG FJI SLB VUT WSM KIR MHL'], [34, 'SRB BIH MNE MKD ALB HRV SVN MDA UKR'], [16, 'IND BGD NPL BTN LKA MDV'], [50, 'GBR AUS NZL CAN USA JPN KOR'], [40, 'CYP IRL AUT MLT']].map(([v, l]) => [v, l.split(' ')]);
const PAIRS = `USA ISR70 SGP45 SAU40 ARE40 QAT45 KWT50 BHR50 JOR50 EGY35 MAR45 IND25 MEX22 UKR35 TWN55 ARG40 COL20 BRA8 PAN25 GUY45 SLV45 VNM20 PAK10 AFG-45 YEM-45 NIC-35 BLR-30 MMR-20 SYR5 IRQ15 GEO30 ARM30 UZB20 KAZ20 IDN20 MYS20 CHE40 SRB0 KEN35 NGA20 ZAF-10 RWA25 LBR45 CUB-50 VEN10
UKR POL60 GBR70 DEU60 FRA60 LTU70 LVA68 EST70 FIN62 SWE62 NOR62 DNK64 NLD60 CZE52 ROU50 CAN62 ITA45 ESP45 MDA55 JPN45 AUS42 HUN-20 SVK-5 TUR25 BLR-50 PRK-60 IRN-45 CHN-5 GEO35
RUS CHN55 IRN40 IND45 SRB48 CUB45 VEN15 NIC35 MLI48 BFA48 NER40 CAF45 SYR0 DZA42 EGY25 ERI35 TUR5 HUN5 SVK5 NOR-40 SWE-48 DNK-48 NLD-45 CZE-45 ROU-45 BGR-22 ITA-25 ESP-28 CAN-50 JPN-40 AUS-40 KOR-22 MNE-25 ALB-35 HRV-25 GRC-20 BEL-35 PRT-25 AZE-15 ARM5 MNG35 UZB35 TKM25 AFG15 MMR45 VNM38 LAO35 IDN15 ZAF25 KOS-45 PSX15 ISR0 SAU20 ARE25 BRA20
CHN HKG75 PAK65 KHM58 LAO52 MMR35 SRB42 IRN38 KAZ35 KGZ32 TJK32 UZB32 TKM30 MNG8 KOR-5 AUS-12 CAN-18 GBR-12 DEU-2 FRA2 LTU-30 ETH35 ZWE40 CUB45 VEN20 BRA22 ZAF28 HUN28 SAU28 ARE28 EGY28 SGP15 MYS15 IDN12 THA22 NPL20 BTN-12 LKA28 BGD28 MDV28 AFG22 SLB35 NZL5 CZE-15
IND RUS45 FRA42 JPN42 AUS42 ISR45 ARE45 SAU32 GBR30 VNM38 SGP42 ARM35 MUS50 MDV18 LKA28 NPL15 BGD-8 MMR12 AFG12 TUR-15 AZE-18 CAN5 OMN38 IRN18 PHL30 IDN30
TUR QAT55 PAK52 SYR45 SOM52 LBY25 UZB40 KAZ40 KGZ40 TKM32 GEO38 BIH50 KOS45 ARM-12 ISR-45 IRQ10 IRN0 EGY10 ARE12 SAU12 HUN52 UKR25 IND-15 AFG15 BGR48 MKD48
ISR AZE50 GRC45 CYP50 DEU42 IND45 ARE22 BHR18 MAR22 EGY0 JOR0 SAU-10 IRQ-45 QAT-30 KWT-35 DZA-45 PAK-40 MYS-35 IDN-20 ZAF-42 IRL-25 ESP-15 HUN48 CZE42 ARG45 TUN-35 LBY-30
IRN IRQ28 SYR-18 LBN5 YEM40 ARE-45 KWT-40 BHR-50 QAT-20 OMN15 AZE-20 ARM32 TKM18 AFG-12 PAK5 KAZ12 VEN5 CUB35 BOL20 GBR-42 FRA-35 DEU-30 ALB-35 CAN-40 AUS-30 TJK25
SAU EGY48 JOR55 MAR48 LBN10 SYR35 IRQ15 SDN15 YEM-50 TUN30 DJI30 IND32
EGY SDN35 JOR52 PSX32 LBY18 ERI38 SOM42 GRC42 CYP45 ETH-40 ARE48 KWT45 FRA40
ARE SDN-40 SOL45 FRA45 PSX15 SOM-5 YEM-15 ETH38 DZA-12
IRQ KWT-12 JOR35 SYR2 TUR10 PSX32 LBN25
LBN SYR8 FRA45 CYP35
DZA TUN52 MLI-28 NER2 LBY12 MRT28 SAH60 FRA-22 ESP8 ITA35 RUS42 ZAF38
MAR FRA45 ESP32 MRT25 SEN48 GAB42 ISR22 MLI20 TUN5
FRA MLI-45 BFA-42 NER-42 SEN15 CIV40 DJI45 GAB35 ARM50 TCD5 MDG20 LBN45 SUR20 BRA30 HTI5
NER BEN-24 NGA2 LBY5
TCD SDN-25 LBY0 CMR28 FRA5
ETH KEN48 DJI28 SOL42 SDN-15 SDS25 ISR35
SDS UGA38 KEN35 SDN-30 CAF10
SOM KEN8 DJI45 SOL-70 UGA38
COD COG38 AGO48 BDI45 UGA5 ZMB28 TZA38 CAF25 BEL28 ZAF42
RWA BDI-45 UGA8 CAF45 GBR30 FRA25 COD-70
CAF CMR25 SDN-5
GAB GNQ5
VEN CUB10 NIC10 BOL18 COL-22 BRA2 TTO-28 ARG-38 PRY-22 PER-25 CHL-22 ECU-28 PAN-15 SUR15 NLD-18
CUB NIC52 BOL30 MEX32 VNM45 PRK30
NIC CRI-20 COL-10 HND15 SLV0
GTM BLZ-18 MEX32 HND38 SLV38
HTI DOM-18 USA10 BHS15
COL PER4 ECU12 PAN38
PER BOL-2 CHL14 ECU38
CHL ARG45 BRA42 BOL-25
BOL BRA32 ARG10 PRY28
BRA GUY42 SUR42 COL40 PER42 PRT52 FRA30 URY52 MEX35
GUY SUR8 GBR52 TTO45 CAN45
SGP MYS45 IDN45 AUS55 GBR48 JPN45 BRN55 NZL48
MYS IDN40 BRN48 THA38 PHL12
IDN AUS35 PNG26 PHL38 JPN38
PHL JPN58 AUS56 VNM30 KOR42
MMR BGD-28 THA10 IND12 LAO25
THA LAO22 MMR10 KHM-60 JPN42
KHM VNM10 LAO30
AUS TLS48 FJI52 SLB38 KIR30 IND42 VNM35
JPN TWN52 KOR26 VNM42 THA42 AUS58 IDN38 MNG38
KOR UKR35 VNM40 MNG32 KAZ30 AUS45
TWN LTU45 CZE45 PRY45 GTM45 SWZ48 PLW40 MHL48
HKG SGP52 THA38 MYS36 ARE40 SAU34 JPN24 KOR28 PHL20 IDN28 VNM26 KHM30 IND24 KAZ22 RUS18 BRA18 CHE35 DEU22 FRA24 ITA22 NLD26 AUS8 CAN4 GBR4 USA-8 TWN6
AZE PAK48 GEO40 KAZ42 UZB42 TKM35 HUN42 ITA35 FRA-20
ARM GEO38 GRC45 FRA50 CYP42
GEO POL40 LTU42
AFG TJK-28 UZB12 TKM14 QAT25
BLR POL-42 LTU-42 LVA-34 VEN30 ZWE30 SRB25
MDA ROU66 UKR55 TUR25
SRB HUN50 GRC48 CYP45 HRV-15 MNE8 ALB-18 BIH-18 MKD20 ROU25 BGR22 KOS-75 ESP38 AZE35
KOS DEU48 GBR50 TUR46 HRV45 SVN42 MNE28 MKD25 ESP-12 GRC5
BIH HRV12 MNE30 SVN40
CYP TUR-45 GBR35 ISR50
GRC EGY42 IND35 ALB22 MKD24
MNG CHN8 RUS35
ZAF LSO45 MOZ42 ISR-42
SAH MRT15 ZAF38 VEN30 CUB38`.split('\n').flatMap(l => { const [a, ...r] = l.split(' '); return r.map(x => [a, x.slice(0, 3), +x.slice(3)]); });
const DRONES = 'UKR 4000,RUS 3500,USA 900,CHN 1500,TUR 500,ISR 350,IRN 700,IND 250,POL 200,AZE 100,PRK 100,GBR 80,FRA 80,DEU 80';

const GOVS = {
  democracy: { name: 'Democracy', text: 'Faster growth and more influence. Wars you start tire people quickly.', growth: .003, infl: 1.35, weary: 1.6, occ: .9, stab: 4, mil: 1, res: 1.05 },
  strongman: { name: 'Strong ruler', text: 'Occupied land settles faster and wars are tolerated. Slower growth, and others trust you less.', growth: -.003, infl: .7, weary: .45, occ: 1.45, stab: 0, mil: 1.06, res: .9 },
  planned: { name: 'Planned state', text: 'Research and equipment money goes further. The wider economy grows slower.', growth: -.005, infl: .85, weary: .8, occ: 1.1, stab: 2, mil: 1.03, res: 1.3 } };
const TRADE = {
  open: { name: 'Open trade', text: 'Extra growth while others like you. Sanctions and blockades hurt more.' },
  closed: { name: 'Self-reliance', text: 'Sanctions barely matter. No trade bonus.' } };
const COST = { improve: 12, ally: 25, call: 15, sanction: 10, rebels: 25, puppet: 20, capital: 15 };
const RULES = { // what the player can change before a game
  events: { name: 'World events', opts: [[0, 'Off'], [1, 'Normal'], [2.2, 'Many']] },
  war: { name: 'War speed', opts: [[.6, 'Slow'], [1, 'Normal'], [1.7, 'Fast']] },
  rise: { name: 'Uprisings', opts: [[0, 'Off'], [1, 'Normal'], [2, 'Many']] },
  grow: { name: 'Growth', opts: [[.6, 'Slow'], [1, 'Normal'], [1.7, 'Fast']] } };
const ORDERS = {
  push: { name: 'Advance', text: 'Your troops push forward on every front.' },
  hold: { name: 'Hold the line', text: 'No advance. Defense is 20% stronger and you lose fewer troops.' },
  guard: { name: 'Keep order', text: 'A quarter of the army keeps order in occupied land. Uprisings are rarer and land is annexed faster, but your fronts are weaker.' } };
const QUAKE = 'JPN TUR IRN IDN CHL PER ECU COL MEX GTM SLV NIC CRI ITA GRC NPL PAK AFG PHL PNG TWN NZL HTI DOM ALB MAR DZA TJK KGZ ARM GEO AZE MMR SYR VUT SLB BTN ROU HRV JAM TLS IRQ ISL', wet = (m, i) => ![2, 5].includes(m.land[i]) && Math.abs(m.lat[i]) < 62, lon = (m, i) => m.X[i] / m.W * 360 - 180;
const storm = (m, i) => { const l = m.lat[i], o = lon(m, i); return !m.coast[i] || Math.abs(l) > 60 ? '' : l > 8 && l < 40 && o > -100 && o < -55 ? 'A hurricane hits' : l > 5 && l < 40 && o > 100 && o < 150 ? 'A typhoon hits' : Math.abs(l) > 5 && l > -32 && l < 24 && (o > 38 && o < 95 || l < 0 && o > 110) ? 'A cyclone hits' : l > 42 ? 'A winter storm hits' : ''; };
const EVENTS = [ // share of local output and people lost, how far it spreads, how common it is, and where on earth it happens
  { k: 'quake', n: 'An earthquake hits', g: .16, p: .008, r: 1, w: 5, on: (m, i, c) => { const o = lon(m, i); return QUAKE.includes(c) || c === 'CHN' && o < 108 || c === 'USA' && o < -112 || (c === 'RUS' || c === 'SUN') && o > 145 || c === 'IND' && m.lat[i] > 28; } }, { k: 'flood', n: 'Floods hit', g: .08, p: .002, r: 2, w: 2, on: wet }, { k: 'storm', n: 'A violent storm hits', g: .09, p: .001, r: 1, w: 3, on: storm },
  { k: 'drought', n: 'A long drought hurts', g: .05, p: 0, r: 3, w: 2.5, on: (m, i) => ![4, 5].includes(m.land[i]) && Math.abs(m.lat[i]) < 44 }, { k: 'fire', n: 'Wildfires burn around', g: .04, p: 0, r: 1, w: 2, on: (m, i) => { const l = Math.abs(m.lat[i]); return ![2, 5].includes(m.land[i]) && l > 28 && l < (m.lat[i] < 0 ? 44 : 60); } }, { k: 'sick', n: 'A new disease spreads from', g: .05, p: .012, r: 3, w: .8 }, { k: 'riot', n: 'Riots break out in', g: .05, p: 0, r: 1, w: 3, sour: 1 }];

const MODES = {
  conquest: { name: 'World conquest', goal: 'Hold more than half of the world economy.', text: 'The full game, about 1½ hours.' },
  blitz: { name: 'Blitz', goal: 'Take more valuable land than anyone else in 10 years.', text: 'Everyone attacks. Over in 20 minutes.', more: 'No alliances, no uprisings.', years: 10 },
  blocs: { name: 'Superstates', goal: 'Hold more than half of the world economy.', text: 'The world is merged into 14 giant unions.' },
  siege: { name: 'Under siege', goal: 'Keep your country alive for 15 years.', text: 'Neighbors attack in waves. 25 minutes.', more: 'You have no allies.', years: 15 },
  golden: { name: 'Golden age', goal: 'Reach your growth target within 25 years.', text: 'No wars, only money. 45 minutes.', more: 'Use cities, research and trade.', years: 25 },
  equal: { name: 'Equal start', goal: 'Hold more than half of the world economy.', text: 'All countries begin equally strong.', more: 'Everyone has the same people, money and army.' },
  watch: { name: 'Watch the world', goal: 'No country to lead. See who rises and who falls.', text: 'Every country decides for itself.' } };

function rng(seed) { // mulberry32
  const f = () => { let t = f.s = f.s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.s = seed | 0; return f;
}

// ---------- the fixed map: same result every time ----------
const drain = it => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
function buildMap(raw) { return drain(charting(raw)); }
function* charting(raw) { // the same work with stops, so that the page can move while it loads
  const W = raw.w, H = raw.h, S = 8, GW = W / S, GH = Math.ceil(H / S);
  const bin = atob(raw.raster), ras = new Uint8Array(W * H);
  let p = 0, o = 0;
  const vi = () => { let n = 0, s = 0, b; do { b = bin.charCodeAt(p++); n |= (b & 127) << s; s += 7; } while (b & 128); return n; };
  while (p < bin.length) { const v = vi(), n = vi(); ras.fill(v, o, o + n); o += n; } yield;

  const R = rng(7), box = Array.from({ length: GW * GH }, () => []), X = [], Y = [], home = [];
  const vs = [], ns = []; // the countries in a box and their pixels
  const choose = gy => { for (let gx = 0; gx < GW; gx++) {
    vs.length = ns.length = 0; const y1 = Math.min(H, gy * S + S), x0 = gx * S, x1 = x0 + S;
    for (let y = gy * S; y < y1; y++) for (let q = y * W + x0, e = y * W + x1; q < e; q++) { const v = ras[q]; if (!v) continue; const n = vs.indexOf(v); if (n < 0) { vs.push(v); ns.push(1); } else ns[n]++; }
    for (let m = 0; m < vs.length; m++) {
      const v = vs[m], n = ns[m];
      if (n < 14 && near(gx, gy, v)) continue;
      let k = Math.floor(R() * n); // a random pixel of that country in this box gives natural-looking borders
      pick: for (let y = gy * S; y < y1; y++) for (let x = x0; x < x1; x++) if (ras[y * W + x] === v && k-- === 0) { box[gy * GW + gx].push(X.length); X.push(x); Y.push(y); home.push(v - 1); break pick; }
    }
  } }; for (let gy = 0; gy < GH; gy++, yield) choose(gy); // the long loops live in plain functions, here they would run at half the speed
  function near(gx, gy, v) {
    for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = gy + dy; if (yy < 0 || (dy === 0 && dx >= 0)) continue;
      for (const i of box[yy * GW + (gx + dx + GW) % GW]) if (home[i] === v - 1) return true;
    }
    return false;
  }
  const N = X.length, cell = new Uint16Array(W * H), px = new Uint16Array(N);
  const CI = [], CX = [], CY = [], CV = []; // the cell points around a box, for its pixels to choose from
  const nearest = gy => { for (let gx = 0; gx < GW; gx++) { let m = 0; const x0 = gx * S, y1 = Math.min(H, gy * S + S);
    for (let dy = -1; dy <= 1; dy++) { const yy = gy + dy; if (yy < 0 || yy >= GH) continue; for (let dx = -1; dx <= 1; dx++) for (const i of box[yy * GW + (gx + dx + GW) % GW]) { CI[m] = i; CX[m] = X[i] - x0 > W / 2 ? X[i] - W : x0 - X[i] > W / 2 ? X[i] + W : X[i]; CY[m] = Y[i]; CV[m++] = home[i] + 1; } }
    for (let y = gy * S; y < y1; y++) for (let x = x0; x < x0 + S; x++) { const v = ras[y * W + x]; if (!v) continue; let best = -1, bd = 1e9;
      for (let q = 0; q < m; q++) if (CV[q] === v) { const ex = CX[q] - x, ey = CY[q] - y, d = ex * ex + ey * ey; if (d < bd) { bd = d; best = CI[q]; } }
      if (best < 0) best = 0; else px[best]++; cell[y * W + x] = best + 1; } } }; for (let gy = 0; gy < GH; gy++, yield) nearest(gy);
  // neighbours
  const coast = new Uint8Array(N), MAX = 40, side = new Uint16Array(N * MAX), many = new Uint8Array(N), join = (a, b) => { const o = a * MAX, n = many[a]; for (let q = 0; q < n; q++) if (side[o + q] === b) return; if (n < MAX) { side[o + n] = b; many[a]++; } };
  const sides = y => { for (let x = 0, o = y * W; x < W; x++) {
    const a = cell[o + x], b = cell[x + 1 < W ? o + x + 1 : o], c = y + 1 < H ? cell[o + W + x] : a;
    if (a !== b) { if (a && b) { join(a - 1, b - 1); join(b - 1, a - 1); } else coast[(a || b) - 1] = 1; }
    if (a !== c) { if (a && c) { join(a - 1, c - 1); join(c - 1, a - 1); } else coast[(a || c) - 1] = 1; }
  } }; for (let y = 0; y < H; y++, y & 15 || (yield)) sides(y);
  const off = new Uint32Array(N + 1), nb = [];
  for (let i = 0; i < N; i++) { off[i] = nb.length; for (let q = 0; q < many[i]; q++) nb.push(side[i * MAX + q]); } off[N] = nb.length;
  yield; // people and money in each cell
  const C = raw.countries, pop = new Float32Array(N), gdp0 = new Float32Array(N), city = new Float32Array(N), sumC = new Float64Array(C.length);
  const at = (x, y, k) => { let any = -1; for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; const v = cell[yy * W + (x + dx + W) % W]; if (v) { if (k == null || home[v - 1] === k) return v - 1; if (any < 0) any = v - 1; } } return k == null ? any : -1; };
  const people = (i, n) => { city[i] += n * .7; const m = many[i] || 1; for (let q = off[i]; q < off[i + 1]; q++) { const j = nb[q]; if (home[j] === home[i]) city[j] += n * .3 / m; } sumC[home[i]] += n; };
  for (const [x, y, n] of raw.cities) { const i = at(x, y); if (i >= 0) people(i, n); }
  const cities = []; for (const [n, x, y, p, k, cap] of raw.named) { const i = at(x, y, k); if (i < 0) continue; const w = p ** 1.06 * (cap ? 1.15 : 1); people(i, w); cities.push({ n, x, y, i, k, cap, w, p: p / 100 }); }
  const lat = new Float32Array(N), km = 40075 / W, sumA = new Float64Array(C.length), sumT = new Float64Array(C.length), area = new Float32Array(N), terr = new Uint8Array(N);
  const cold = l => l > 66 ? .01 : l > 60 ? .12 : l > 54 ? .5 : 1; // few people live in the far north
  for (let i = 0; i < N; i++) {
    lat[i] = raw.lat[Math.min(raw.lat.length - 1, Y[i] / S | 0)]; const cs = Math.cos(lat[i] * Math.PI / 180); terr[i] = +raw.terrain[(Y[i] / S | 0) * GW + (X[i] / S | 0)] || 0;
    area[i] = Math.max(1, px[i]) * km * km * cs * cs; sumA[home[i]] += area[i] * cold(lat[i]) * [1, .35, .08][terr[i]]; sumT[home[i]] += city[i];
  }
  for (let i = 0; i < N; i++) {
    const h = home[i], c = C[h], a = sumA[h] ? area[i] * cold(lat[i]) * [1, .35, .08][terr[i]] / sumA[h] : 0, b = sumT[h] ? city[i] / sumT[h] : a;
    pop[i] = c.pop * (.45 * a + .55 * b); gdp0[i] = Math.max(1e-7, c.gdp * (.25 * a + .75 * b));
  }
  for (const q of cities) q.g0 = C[q.k].gdp * .75 * q.w / sumC[q.k];
  const cap = C.map((c, k) => { const q = cities.find(q => q.k === k && q.cap); if (q) return q.i; let i = -1; for (let j = 0; j < N; j++) if (home[j] === k && (i < 0 || pop[j] > pop[i])) i = j; return i; });
  if (N === HONG.cells) { // the cell of Hong Kong gets its shape: a little larger than life, like Singapore. Its far bank of the Pearl River goes to the cell next to it. Only the picture changes, so saves of every age keep opening
    const { i, west, land } = HONG; for (let y = Y[i] - 9; y < Y[i] + 9; y++) for (let p = y * W + X[i] - 9; p < y * W + X[i] + 9; p++) if (cell[p] === i + 1) cell[p] = west + 1; for (const [y, a, b] of land) cell.fill(i + 1, y * W + a, y * W + b + 1); X[i] = HONG.x; Y[i] = HONG.y; }
  return { land: Uint8Array.from(terr), W, H, N, cell, X, Y, home: Uint8Array.from(home), off, nb: Uint16Array.from(nb), coast, pop, gdp0, lat, area, terr, cap, cities, C, K: C.length };
}

// ---------- the world of today ----------
// Newer facts than those in world.json, for games that start now. A save keeps the facts it began with (opt.facts), so nothing changes in it: 0 only world.json, 1 with TODAY, 2 also with Hong Kong as a country. Sources: tools/facts.md
const FACTS = 2, TODAY = {
  pop: 'IND 1476.6,PAK 259.3,NGA 242.4,BGD 177.8,ETH 138.9,EGY 120.1,IRN 93.2,YEM 43,UKR 37', // millions of people, the UN's estimate for 2026
  gdp: 'USA 32642,CHN 21546,DEU 5471,JPN 4342,GBR 4268,IND 4060,FRA 3554,RUS 2861,ITA 2702,BRA 2655,CAN 2490,KOR 2246,MEX 2176,AUS 2111,ESP 2085,TUR 1818,IDN 1480,NLD 1424,SAU 1343,CHE 1136,POL 1133,TWN 1020,BEL 773,ARG 768,ISR 747,SWE 745,IRL 710,SGP 668,ARE 661,NOR 652,AUT 617,THA 599,COL 573,MYS 547,VNM 542,BGD 506,PHL 502,DNK 499,ZAF 489,ROU 470,PAK 450,EGY 443,CZE 428,CHL 402,PER 400,KAZ 398,NGA 387,PRT 375,FIN 339,DZA 332,IRN 312,GRC 305,NZL 273,HUN 266,IRQ 245,UKR 229,QAT 203,MAR 196,UZB 178,SVK 167,AGO 157,KEN 151,KWT 147,BGR 147,DOM 145,ECU 138,GTM 132,GHA 129,ETH 127,VEN 124,COD 122,OMN 121,HRV 116,CRI 115,SRB 111,LKA 111,CIV 110,LUX 108,BLR 108,LTU 105,PAN 96.5,TZA 96.2,URY 95.2,AZE 89.2,SVN 88.9,MMR 83.2,TKM 83,UGA 72.2,ZWE 65.9,JOR 64.9,CMR 64.8,PRY 64,TUN 62.7,LBY 57,KHM 54.2,BOL 53.8,LVA 53.2,EST 51,BHR 46,NPL 45.6,GIN 45.3,CYP 44.3,GEO 44.1,ISL 42.8,ZMB 42.4,HND 41,GUY 40.3,HTI 39.4,SLV 39.4,BIH 37.3,PNG 36.3,MLI 34.9,ARM 33,ALB 32.8,BFA 32.4,MNG 31.1,SDN 30.9,MLT 30.5,BEN 27.4,TTO 26.8,KGZ 26.7,GAB 26,NIC 25.4,TCD 25.2,MOZ 24.8,JAM 23.9,NER 23.4,MDA 22.2,BWA 22.1,MKD 21.2,TJK 21.1,MDG 21,COG 19.1,BRN 18.9,RWA 18.7,LAO 18.4,MWI 18.3,BHS 18.3,NAM 17.9,MUS 16.9', // billions of dollars in 2026
  spend: 'ALB .57,AGO 1.26,ARG 3.73,AUT 5.88,AZE 4.9,BHR 1.5,BGD 3.66,BEN .2,BOL .57,BIH .21,BWA .59,BRN .56,BGR 2.4,BFA .84,BDI .17,KHM .72,CMR .58,TCD .6,CHL 5.15,COG .19,CIV .72,HRV 1.93,CYP .63,COD 1.08,DOM 1.04,ECU 2.71,SLV .49,EST 1.6,ETH .79,GAB .34,GEO .64,GHA .39,GTM .62,GIN .59,GUY .24,HND .58,HUN 4.62,IRL 1.46,JAM .28,JOR 2.6,KAZ 1.31,KEN 1.36,KOS .22,KGZ .56,LVA 1.7,LBN .74,LBY 1.6,LTU 3,LUX .8,MWI .13,MYS 4.55,MLI .88,MLT .12,MRT .31,MDA .1,MNG .21,MNE .16,MAR 6.3,MOZ .45,NAM .39,NPL .43,NZL 2.89,NIC .11,NER .45,NGA 1.76,MKD .35,OMN 6,PNG .11,PRY .41,PER 2.43,PHL 6.3,PRT 5.5,RWA .19,SEN .53,SRB 2.55,SVK 2.87,SVN 1.14,ZAF 3.2,LKA 1.36,SDN 2.77,TJK .22,TZA .98,THA 5.57,TGO .19,TTO .23,TUN 1.35,UGA 1.2,URY 1.91,ZMB .34,ZWE .13', // billions of dollars for the military in 2025
  nukes: 'CHN 620,IND 190,PRK 60,RUS 5420,USA 5040',
  lean: 'USA 0.2,DEU -1.3,FRA -2.4,ITA -2.8,ESP -1.7,NLD -1.1,BEL -1.3,IRL -0.3,AUT -1.5,PRT -1.9,GRC -2.2,FIN -0.9,BGR -1.6,SVK -2.3,HRV -1.6,LTU -1.4,SVN -1.2,LUX -0.8,LVA -2.2,EST -1.4,CYP 0,MLT 1.2,JPN -2.6,GBR -1.2,KOR -0.2,CAN -0.9,AUS -0.9,TWN 1.7,SGP 0.7,CHE -1.2,SWE -0.2,CZE -1.5,NOR -1.1,ISR 2.1,DNK -0.3,NZL -0.4,ISL -0.6,BGD -1.8,KHM -0.2,CHN 0.9,IND 2,IDN 0.3,LAO 0.3,MYS 0.3,MNG 1.4,MMR -2,NPL -1,PNG -0.6,PHL 0.3,LKA -0.9,THA -3,VNM 3.3,ALB -1.5,BLR -2.2,BIH -1.7,HUN -2.4,KOS -0.7,MDA -2,MNE -1.9,MKD -1.7,POL -1.6,ROU -2.2,RUS -2.2,SRB -0.2,TUR -1.1,UKR -1.8,ARG -1,BOL -4,BRA -2.8,CHL -1.2,COL -2.1,CRI -0.3,DOM 0.2,ECU -1.9,SLV -0.8,GTM -0.7,GUY 4.9,HTI -4,HND -1.2,JAM -2,MEX -2.3,NIC 0.2,PAN 0.4,PRY -0.3,PER -1.4,SUR -0.2,TTO -1.7,URY -1,VEN 3.4,DZA -0.5,ARM 1.4,AZE -1.5,BHR -1.8,DJI 1.1,EGY 0.1,GEO 1.2,IRN -2.5,IRQ -2.5,JOR -1.2,KAZ 1.4,KWT -2.5,KGZ 2.8,LBY -0.8,MRT 0.4,MAR -0.4,OMN -0.9,PAK -1.7,QAT 0.2,SAU -0.4,SOM -1.3,SDN 0,TJK 2.6,TUN -2.5,TKM -1.3,ARE 0.3,UZB 2.3,YEM -3.6,AGO -0.6,BEN 2.2,BWA -2.1,BFA 0.9,BDI 0.7,CMR -0.4,CAF -0.7,TCD 1.4,COD 1.7,COG -0.3,CIV 1.3,GNQ -4,ETH 3.4,GAB -0.6,GHA 0.7,GIN 3.8,GNB 0.3,KEN -0.4,LSO -3.8,LBR 0.2,MDG -0.2,MWI -2.4,MLI 1.8,MUS -1,MOZ -2.7,NAM -1.8,NER 2.5,NGA -0.4,RWA 3,SLE -0.3,ZAF -3.2,SDS 0,TZA 1.3,TGO 1.4,UGA 4.1,ZMB 0.3,ZWE -0.5' }; // points of growth on top of the rules, so that growth starts close to the forecast for 2027
function today(map, v = FACTS) { // kept when the map is complete: while the page loads, land and sea are still being added to it
  map = map.of || map; if (map.days?.[v]) return map.days[v]; const C = map.C.map(c => ({ ...c, lead: c.lean || 0 })), by = new Map(C.map(c => [c.iso, c])), r = {};
  for (const f in TODAY) for (const x of TODAY[f].split(',')) { const [iso, v] = x.split(' '), c = by.get(iso); if (c && v) c[f] = +v; }
  for (const c of C) c.lead = Math.max(c.lead, c.lean || 0); // led by a player no country grows slower than it did in world.json
  for (const f of ['pop', 'gdp']) r[f] = C.map((c, k) => c[f] / map.C[k][f]);
  let m = { ...map, C, pop: map.pop.map((v, i) => v * r.pop[map.home[i]]), gdp0: map.gdp0.map((v, i) => v * r.gdp[map.home[i]]), cities: map.cities.map(q => ({ ...q, g0: q.g0 * r.gdp[q.k] })), of: map, days: undefined, km2: undefined, slope: undefined, fields: undefined }; // of: the map it was made from, so that nothing is added twice
  if (v > 1 && map.N === HONG.cells) m = hongkong(m, map); if (map.sea) (map.days ??= [])[v] = m; return m;
}
// Hong Kong is too small for world.json: there it lies in cell i, which belongs to China and also holds Shenzhen and Zhuhai. As a country it is the last one in the list, and only new games have it.
// It takes the cell. Shenzhen goes to the cell north of it and Zhuhai to the one in the west, over the river. China keeps its people and its economy, because its figures never counted Hong Kong
const HONG = { cells: 23619, i: 16594, north: 16421, west: 16593, x: 2510, y: 634, land: [[633, 2508, 2511], [634, 2509, 2512], [635, 2507, 2512], [636, 2507, 2508], [636, 2510, 2511]], // land: rows of pixels, from and to
  C: { name: 'Hong Kong', iso: 'HKG', pop: 7.52, gdp: 455, a2: 'hk', men: 37, spend: 3.5, kit: [0, 40, 18, 6, 4], lv: 4.4, lean: .6, lead: .6, reg: 'Eastern Asia', cont: 'Asia', cap: ['Hong Kong', 2510, 634], flag: 184 } };
function hongkong(m, base) {
  const { i, north, west, x, y, C: c } = HONG, { N, K, off, nb, bank } = m, k = m.home[i], home = base.home2 ??= Uint8Array.from(m.home, (h, j) => j === i ? K : h); // one list of owners for all these games, so that the borders are drawn only once
  for (const [a, v] of [[m.pop, c.pop], [m.gdp0, c.gdp]]) { const had = a[i]; a[north] += .57 * had; a[west] += .07 * had; a[i] = 0; let s = 0; for (let j = 0; j < N; j++) if (home[j] === k) s += a[j]; const f = 1 + .36 * had / s; for (let j = 0; j < N; j++) if (home[j] === k) a[j] *= f; a[i] = v; } // the shares of Shenzhen, Zhuhai and Hong Kong in the cell. The last one goes to all of China
  const area = m.area.slice(), had = area[i]; area[i] *= .2934; area[north] += .378 * had; area[west] += .3286 * had; // Hong Kong has 1,114 square km
  const cities = m.cities.map(q => q.i !== i ? q : q.x > 2506 ? { ...q, i: north, x: 2509, y: 632 } : { ...q, i: west, x: 2504 }); cities.push({ n: c.name, x, y, i, k: K, cap: 1, w: (c.pop * 100) ** 1.06 * 1.15, p: c.pop, g0: c.gdp * .75 });
  const e = [nb.indexOf(i, off[west]), nb.indexOf(west, off[i])], less = l => { const o = new l.constructor(l.length - 2); let n = 0; for (let j = 0; j < l.length; j++) if (j !== e[0] && j !== e[1]) o[n++] = l[j]; return o; }; // the two banks of the river are no neighbours any more
  return { ...m, K: K + 1, C: [...m.C, c], home, area, cities, cap: [...m.cap, i], off: off.map((o, j) => o - (j > west) - (j > i)), nb: less(nb), bank: bank && less(bank), land: m.land.map((l, j) => j === i ? 7 : l), harbors: m.harbors && m.harbors.map(h => h.i === i ? { ...h, c: cities.length - 1 } : h) };
}

// ---------- other versions of the world ----------
const UNIONS = [['North American Union', 'USA', 'USA CAN MEX', 'USA'], ['Latin Union', 'BRA', '', 'BRA'], ['European Union', 'FRA', '', 'BEL'], ['Eurasian Union', 'RUS', 'RUS BLR KAZ KGZ TJK UZB TKM ARM MNG', 'RUS'],
  ['Turkic Union', 'TUR', 'TUR AZE CYN GEO', 'TUR'], ['Arab League', 'EGY', 'EGY SAU ARE QAT KWT BHR OMN YEM IRQ SYR JOR LBN PSX LBY TUN DZA MAR SAH SDN MRT', 'EGY'], ['West African Union', 'NGA', '', 'NGA'], ['East African Federation', 'KEN', '', 'KEN'],
  ['Southern African Union', 'ZAF', '', 'ZAF'], ['Persian Union', 'IRN', 'IRN AFG', 'IRN'], ['South Asian Union', 'IND', 'IND BGD NPL BTN LKA MDV PAK', 'IND'], ['Greater China', 'CHN', 'CHN PRK HKG', 'CHN'],
  ['Pacific Pact', 'JPN', 'JPN KOR TWN AUS NZL PNG FJI SLB VUT WSM KIR MHL ISR', 'JPN'], ['ASEAN', 'IDN', 'IDN MYS SGP THA VNM PHL MMR KHM LAO BRN TLS', 'IDN']];
function derive(map, mode) {
  if (mode === 'equal') {
    const fields = Sim.level4?.(map), K = map.K, g = 600, p = 40, s = map.C.map(c => [p / c.pop, g / c.gdp]);
    return { ...map, fields, C: map.C.map(c => ({ ...c, pop: p, gdp: g, men: 120, spend: 15, kit: [400, 800, 150, 40, 10], lv: 4, nukes: 0, lean: 0, lead: 0 })), pop: map.pop.map((v, i) => v * s[map.home[i]][0]), gdp0: map.gdp0.map((v, i) => v * s[map.home[i]][1]), cities: map.cities.map(q => ({ ...q, p: q.p * s[q.k][0], g0: q.g0 * s[q.k][1] })) };
  }
  if (mode !== 'blocs') return map;
  const reg = { Europe: 2, 'South America': 1, 'North America': 1, Oceania: 12, Asia: 13 }, to = map.C.map(c => { let u = UNIONS.findIndex(q => q[2].split(' ').includes(c.iso)); if (u >= 0) return u; if (c.cont === 'Africa') return /Western/.test(c.reg) || /CMR TCD GAB GNQ STP/.test(c.iso) && c.iso.length === 3 && 'CMR TCD GAB GNQ STP'.includes(c.iso) ? 6 : /Eastern|Middle/.test(c.reg) && !'AGO ZMB ZWE MOZ MWI COD COG MDG MUS'.includes(c.iso) ? 7 : 8; if (c.iso === 'CYP') return 2; return reg[c.cont] ?? 12; });
  const C = UNIONS.map(([name, lead, , flag], u) => { const m = map.C.filter((c, i) => to[i] === u), L = map.C.find(c => c.iso === lead), S = f => sum(m.map(f)), g = S(c => c.gdp), F = map.C.findIndex(c => c.iso === flag);
    return { ...L, name, flag: F, pop: S(c => c.pop), gdp: g, men: S(c => c.men), spend: S(c => c.spend || c.gdp * .014), kit: [0, 1, 2, 3, 4].map(j => S(c => c.kit ? c.kit[j] : 0)), lv: S(c => (c.lv || 2.8) * c.gdp) / g, nukes: S(c => c.nukes || 0), lean: S(c => (c.lean || 0) * c.gdp) / g, lead: S(c => (c.lead ?? c.lean ?? 0) * c.gdp) / g }; });
  C[2].flag = 'eu'; const cap = UNIONS.map(q => map.cap[map.C.findIndex(c => c.iso === q[3])]);
  return { ...map, C, K: C.length, home: map.home.map(h => to[h]), cap, cities: map.cities.map(q => ({ ...q, k: to[q.k], cap: q.cap && cap.includes(q.i) ? 1 : 0 })) };
}

// Some names need "the" in a sentence: The United States invades the Netherlands. Works on finished text, also with tags in it
const ARTICLE = /(\bthe )?\b(United (?:States|Kingdom|Arab Emirates)|Netherlands|Philippines|Bahamas|Maldives|Comoros|Dominican Republic|Central African Rep\.|(?:Solomon|Marshall) Islands|(?:North American|Latin|European|Eurasian|Turkic|West African|Southern African|Persian|South Asian|Soviet) Union|Arab League|East African Federation|Pacific Pact)/gi;
const the = t => t.replace(ARTICLE, (all, has, n, at) => has ? all : (/(^|[.!?])\s*$/.test(t.slice(0, at).replace(/<[^>]*>/g, '')) ? 'The ' : 'the ') + n);

// ---------- how hard the game is ----------
// The other countries play by the same rules as the player. These numbers bend them for him or against him, and one of the rows is this.grade:
//   might, loss  what his armies are worth, and what they lose in battle       ease  how fast land that he took settles       give  the share of its people a country has lost when it gives up to him
//   eye   how much the others look at him when they choose whom to attack or to stand together against, 0 = never             pals, aid  how many friends join a country that he attacks, and how many join him       far  how many of those who come from far away
//   cross how much the world minds his wars    grow  growth a year on top      cheap  what troops and buildings cost          mind  speed of research         rise, tire  uprisings and militias, and how fast his people tire of war
//   fire  how eager all countries are to arm and to fight      wit  how well their generals lead, 0 to 2       wave  size of the attacks under siege       goal  size of the task in a golden age
//   mercy when he has lost this share of his people, his enemies go home. 0 = never      win  the share of the world economy that wins the game
const LEVELS = [
  { v: .6, name: 'Easy', might: 1.5, loss: .6, ease: 4, give: .35, eye: 0, pals: 0, far: 0, aid: 1.1, cross: .35, grow: .015, cheap: .65, mind: 1.6, rise: .25, tire: .4, fire: .5, wit: 0, wave: .5, goal: .94, mercy: .2, win: 1 / 3 },
  { v: 1, name: 'Normal', might: 1.2, loss: .75, ease: 2.6, give: .45, eye: .35, pals: .8, far: .1, aid: 1, cross: .6, grow: .007, cheap: .8, mind: 1.3, rise: .55, tire: .7, fire: .9, wit: 1, wave: .85, goal: .98, mercy: 0, win: .5 },
  { v: 1.3, name: 'Hard', might: 1, loss: .9, ease: 1.7, give: .58, eye: 1.2, pals: 1, far: 1, aid: .9, cross: 1, grow: 0, cheap: 1, mind: 1, rise: 1, tire: 1, fire: 1.2, wit: 2, wave: 1.1, goal: 1.03, mercy: 0, win: .5 },
  { v: 1.7, name: 'Very hard', might: 1, loss: 1.35, ease: 1.3, give: .7, eye: 1.7, pals: 1.08, far: 1, aid: .6, cross: 1.2, grow: -.002, cheap: 1.1, mind: .9, rise: 1.15, tire: 1.15, fire: 1.7, wit: 2, wave: 1.7, goal: 1.08, mercy: 0, win: .5 }];
const graded = v => LEVELS.reduce((a, b) => Math.abs(b.v - v) < Math.abs(a.v - v) ? b : a); // older games kept other numbers: the closest row
const purpose = (mode, win) => MODES[mode].goal.replace('half', win < .5 ? 'a third' : 'half'); // the goal of a mode in words. win: what Game.want says

// ---------- a running game ----------
// ---------- small saves ----------
// A row of whole numbers as short text. guess(i, v) says what number i most likely is, from the row v so far, and only the difference is written:
// 0..127 = so many right guesses in a row and one more, 128..254 = off by a little, 255 = off by a lot, in the next three bytes
let room = new Uint8Array(4096);
const pack = (v, guess) => { let m = 0, run = 0; const n = v.length; if (room.length < 4 * n + 8) room = new Uint8Array(4 * n + 8); const o = room;
  for (let i = 0; i < n; i++) { const d = v[i] - guess(i, v); if (d === 0) { if (++run === 128) { o[m++] = 127; run = 0; } continue; } if (run) { o[m++] = run - 1; run = 0; } const z = d > 0 ? 2 * d - 1 : -2 * d; if (z < 128) o[m++] = 127 + z; else { o[m++] = 255; o[m++] = z & 255; o[m++] = z >> 8 & 255; o[m++] = z >> 16 & 255; } }
  if (run) o[m++] = run - 1; let s = ''; for (let i = 0; i < m; i += 8192) s += String.fromCharCode.apply(null, o.subarray(i, Math.min(m, i + 8192))); return btoa(s); };
const unpack = (t, n, guess) => { const x = atob(t), v = new Int32Array(n); let i = 0; for (let m = 0; m < x.length;) { const q = x.charCodeAt(m++); if (q < 128) { for (let e = i + q; i <= e; i++) v[i] = guess(i, v); continue; } let z = q - 127; if (q === 255) { z = x.charCodeAt(m) | x.charCodeAt(m + 1) << 8 | x.charCodeAt(m + 2) << 16; m += 3; } v[i] = guess(i, v) + (z & 1 ? z + 1 >> 1 : -(z >> 1)); i++; } return v; };
const guesses = ({ N, K, home, nb }) => { let P = nb.kin; if (!P) { P = nb.kin = new Int32Array(N); nb.kinOf = home; } if (nb.kinOf !== home || !P.done) { const last = new Int32Array(256).fill(-1); for (let i = 0; i < N; i++) { P[i] = last[home[i]]; last[home[i]] = i; } nb.kinOf = home; P.done = true; } // the cell before in the same country, whose numbers mostly moved the same way
  return { kin: (i, v) => P[i] < 0 ? 32000 : v[P[i]], left: (i, v) => i ? v[i - 1] : 255, mirror: (i, v) => { const b = i % K, a = (i - b) / K; return b < a ? v[b * K + a] : 0; } }; };
const BOOK = new Float64Array(2 * NT); // for Game.audit
const short = v => { if (typeof v === 'number') { if (Number.isInteger(v) || !isFinite(v)) return v; const e = Math.abs(v); if (e >= 1e5) return Math.round(v); if (e < 1e-4) return +v.toPrecision(6); const p = 10 ** (5 - Math.floor(Math.log10(e))); return Math.round(v * p) / p; } return Array.isArray(v) ? v.map(short) : v; }; // six digits
const unpacked = (s, map) => { const { N, K, home } = map, G = guesses(map), o = { ...s }, own = o.own = unpack(s.own, N, i => home[i]); o.ctl = unpack(s.ctl, N, i => own[i]); o.hold = unpack(s.hold, N, G.left); o.gdp = unpack(s.gdp, N, G.kin); o.pop = unpack(s.pop, N, G.kin); const base = o.base = unpack(s.base, K * K, G.mirror); o.rel = unpack(s.rel, K * K, i => base[i]); o.ally = unpack(s.ally, K * K, () => 0); o.sanc = unpack(s.sanc, K * K, () => 0);
  const h = unpack(s.hist, s.hn, () => 0); let m = 0; o.c = s.c.map(l => { const x = {}; s.ck.forEach((k, n) => { if (l[n] !== null || k === 'plan') x[k] = l[n]; }); x.hist = []; let was = 0; for (let n = h[m++]; n > 0; n--) { was += h[m++]; x.hist.push(+Math.exp(was / 4000).toPrecision(4)); } return x; }); return o; };

class Game {
  constructor(base, opt) {
    opt = { ...opt, facts: opt.facts ?? (base.sea ? FACTS : 0), giant: opt.giant ?? 1 }; Sim.epoch?.(opt.era); const land = opt.era ? Sim.past(base) : opt.facts ? today(base, opt.facts) : base; if (base.sea) Sim.fields?.(land); const map = derive(land, opt.mode); this.map = map; this.opt = opt; this.saga = null; /* the course of history, see story.js */ this.grade = graded(opt.level ?? 1); const { N, K, C } = map, M = this.mode = MODES[opt.mode] || MODES.conquest;
    this.R = rng(opt.seed || 1); this.t = 0; this.me = opt.me; this.over = null; this.log = []; this.asks = []; this.pacts = {}; this.fx = []; this.caps = {}; this.rules = { events: 1, war: 1, rise: 1, grow: 1, ...opt.rules }; this.slump = 0; this.dip = null; this.price0 = null;
    this.own = Uint8Array.from(map.own0 || map.home); this.ctl = Uint8Array.from(map.ctl0 || map.home);
    this.hold = map.hold0 ? Float32Array.from(map.hold0) : new Float32Array(N).fill(1); this.gdp = Float32Array.from(map.gdp0); this.pop = Float32Array.from(map.pop);
    // what the steps of a tick keep for the next one. All named here, because the browser throws away its fast code whenever the game gets a new field
    this.yards = this.staff = this.live = this.looks = this.net = this.haul = this.cut0 = this.lines = this.gate = this.grip = this.doom = this.men0 = this.vis0 = this.visN = this.box = this.contest = this.lean = this.helm = this.line0 = this.asked = this.ops = this.book = this.bars = this.sea0 = this.gaps = undefined;
    this.keys0 = this.quays = this.press1 = this.press2 = this.tide = this.pw = this.calmSea = this.byCell = this.shutAny = this.sum1 = this.sum2 = this.watchN = this.watchS = this.rough = this.waves = this.gapTo = this.past = this.busyK = this.rim = this.rims = this.rimT = this.news = this.sailed = this.guild = this.mart = this.lore = this.cutoff = this.tale = this.lulls = this.eager = this.storm0 = this.tilt = this.stop39 = this.camp39 = this.stopL = this.folk0 = this.rage0 = undefined;
    this.dirty = true; const KK = K * K;
    this.rel = new Float32Array(KK); this.base = new Float32Array(KK);
    this.war = new Int32Array(KK); this.ally = new Uint8Array(KK); this.sanc = new Uint8Array(KK);
    this.front = new Uint16Array(KK); this.touch = new Uint8Array(KK);
    this.took = new Float32Array(KK); // population a holds of b's land
    this.prog = new Float32Array(N); this.alt = new Uint8Array(N).fill(255); this.armies = []; this.nextArmy = 1; this.rally = -1;
    this.lvl = map.cities.map(q => [0, 0, q.cap ? 1 : 0, 0, 0, 0]); this.lvl0 = this.lvl; this.jobs = []; this.deeds = []; this.diary = []; this.diary0 = 0; this.forts(); // deeds: who attacked whom lately, [tick, attacker, victim]. The neighbors remember
    const ix = {}; C.forEach((c, i) => ix[c.iso] = i); this.ix = ix; const dr = Object.fromEntries(DRONES.split(',').map(x => x.split(' ')));
    const free = opt.mode === 'equal';
    this.c = C.map((c, i) => {
      const pc = c.gdp / c.pop, all = c.all || c, rich = clamp((pc / CLOCK.rich) ** .4, 0, 1.15), spend = c.spend || clamp(c.men * .16 * this.wage(pc) * 1.5, c.gdp * .006, c.gdp * .035), lv = c.lv || 1.5 + 2.7 * rich; // all: together with what it owns elsewhere, like colonies
      const k = c.kit || [0, c.men * .6, c.men > 8 ? c.men * .15 * rich : 0, c.men * .06 * rich, map.coast.some((v, j) => v && map.home[j] === i) && c.gdp > 10 ? Math.min(3, 1 + c.gdp / 40) : 0];
      const u = [c.dead ? 0 : Math.max(.1, c.men), ...k.map(v => Math.round(v)), free ? 100 : c.at ?? +(dr[c.iso] || 0) * (opt.mode === 'blocs' ? 1.2 : 1)], j = () => free ? 0 : (this.R() - .5) * .5;
      const levels = [...T.map((_, n) => clamp(lv + j() - (n === 6 && c.at == null && !dr[c.iso] ? .7 : 0), 1, 5.95)), ...[0, 1, 2, 3].map(() => clamp(free ? 4 : 1.8 + 3 * rich + j(), 1, 5.6))];
      const a = { i, name: c.name, alive: !c.dead, fallen: false, u, q: levels.slice(0, NT).map(v => Math.max(1, v - .25)), lv: levels, lab: 0, nukes: c.nukes || 0, draft: c.men / all.pop / 1000 > DRAFT[1].cap ? 2 : c.men / all.pop / 1000 > DRAFT[0].cap * .983 ? 1 : 0,
        res: Math.round(clamp(.006 + .02 * rich, .006, .028) * 400) / 400, occ: 0, sn: Math.round((.10 + .15 * Math.min(1, rich)) * 200) / 200, trade: 'open', gov: 'democracy', stab: 72 + j() * 8, growth: 0, infl: 30, bold: this.R() ** 1.5, weary: 0, aggr: 0, gdp: all.gdp, pop: all.pop, g0: all.gdp, cells: 0, enemies: [], hist: [], lastWar: -999, kc: 1, auto: false, lord: -1, stance: 'push', lean: i === this.me ? this.spur(i) : (c.lean || 0) / 100,
        like: undefined, levy: 0, levyT: -99, parts: undefined, popG: undefined, ext: undefined, need: undefined, pace: undefined, mood: undefined, aim: undefined, uni: undefined, labRate: undefined, afloat: undefined, plan: undefined, want: undefined, hoard: undefined, lack: undefined, fill: undefined, told: undefined, focus: undefined, purse: undefined, did: undefined, know: undefined, quest: undefined, part: undefined, on: undefined, free: undefined, deep: undefined, shock: undefined, nuked: undefined, quiet: undefined, risen: undefined, warned: undefined, broke: undefined, effort: undefined, bear: undefined, hand: undefined, leeway: undefined }; // all fields from the start: see blank in war.js
      const money = all.gdp || c.gdp || 1; /* nations without a state and colonies own nothing yet */ a.kc = clamp(spend * .78 / Math.max(1e-6, this.upkeep(a)), .12, map.era ? 5 : 2.6); a.mil = a.mil0 = all.gdp ? this.upkeep(a) / .78 / money : .02; if (free) a.mil0 *= .6 + 1.1 * a.bold; a.serv = a.sn; a.lv0 = levels.slice(NT);
      a.drill = 0; a.tax = a.tax0 = Math.ceil(clamp(a.serv + a.res + this.upkeep(a) / money + .004, .08, .6) * 200) / 200; a.cash = all.gdp * .008; a.mix = T.map((t, n) => Math.max(u[n] * t.cost, n === 0 ? .01 : 0)); a.mix[6] += a.mix[0] * CLOCK.swarm; if (!u[5]) a.mix[5] = 0;
      return a;
    });
    if (map.era) C.forEach((c, i) => { this.c[i].gov = c.gov; this.c[i].lord = c.lord ?? -1; }); else for (const k of ['CHN', 'PRK', 'CUB', 'VNM', 'LAO']) if (ix[k] != null) this.c[ix[k]].gov = 'planned';
    if (!map.era) for (const k of [...'RUS BLR IRN SAU SYR EGY TKM AZE MMR ERI NIC VEN AFG TJK SDN ARE QAT KAZ UZB DZA JOR KWT BHR OMN IRQ LBY YEM KHM KGZ ETH RWA UGA TCD CMR GAB COG GNQ CAF BDI ZWE SWZ TGO GIN MLI BFA NER DJI SDS SAH PSX BRN COD MRT AGO SOM GNB MDG'.split(' ')]) if (ix[k] != null) this.c[ix[k]].gov = 'strongman';
    for (let a = 0; a < K; a++) for (let b = 0; b < a; b++) {
      const known = !['blocs', 'equal'].includes(opt.mode); let v = (this.R() + this.R() - 1) * 28; if (C[a].cont === C[b].cont) v += known ? 6 : 4; if (C[a].reg === C[b].reg) v += known ? 12 : 6; if (known && C[a].cont !== C[b].cont) v *= .5; // far countries have little to quarrel about
      if (opt.mode === 'blocs') v -= 12; this.setBase(a, b, map.era ? v * .4 : v);
    }
    const allies = opt.alliances && !['blitz', 'siege', 'blocs', 'equal'].includes(opt.mode);
    if (map.era) this.bonds(allies); else if (!['blocs', 'equal'].includes(opt.mode)) {
      for (const [v, l] of TIES) for (const p of l) for (const q of l) if (p < q && ix[p] != null && ix[q] != null) { const w = this.base[ix[p] * K + ix[q]]; if (w < v + 8) this.setBase(ix[p], ix[q], v + w * .35); }
      for (const [p, q, v] of PAIRS) if (ix[p] != null && ix[q] != null) this.setBase(ix[p], ix[q], v + (this.R() - .5) * 8);
      for (const bl of BLOCS) for (const p of bl) for (const q of bl) if (p < q && ix[p] != null && ix[q] != null) {
        { const w = this.base[ix[p] * K + ix[q]]; this.setBase(ix[p], ix[q], w > 40 ? Math.max(w, 48) : Math.max(w, 0) * .6 + 42); } if (allies) this.ally[ix[p] * K + ix[q]] = this.ally[ix[q] * K + ix[p]] = 1; }
      for (const p of CALM) for (const q of [...BLOCS[0], ...CALM]) if (p !== q && ix[p] != null && ix[q] != null && this.base[ix[p] * K + ix[q]] < 38) this.setBase(ix[p], ix[q], 38 + Math.max(0, this.base[ix[p] * K + ix[q]]) / 4);
      for (const r of RIVALS.split(',')) { const [p, q, v] = r.split(' '); if (ix[p] != null && ix[q] != null) this.setBase(ix[p], ix[q], this.ally[ix[p] * K + ix[q]] ? 8 : -v); }
    }
    this.tally();
    if (opt.mode === 'siege' && this.me >= 0) for (let b = 0; b < K; b++) if (b !== this.me) this.setBase(this.me, b, this.touch[this.me * K + b] ? -75 : Math.min(-15, this.base[this.me * K + b] - 25));
    this.stat = { wars: 0, won: 0, beat: 0, waves: 0, by: [] }; /* what the end screen tells about the player's wars */ this.rel.set(this.base); if (map.era) this.begin(); this.ports0?.(); this.lvl0 = this.lvl.map(l => l.slice()); this.recall1?.(); if (this.muse && this.me >= 0) this.muse(this.c[this.me]); if (this.train) for (const a of this.c) this.train(a); this.muster(); this.bases0(); // lvl0: what stood in the cities when the game began
    if (this.me >= 0) this.target = this.aim0(this.me);
  }
  spur(k) { const c = this.map.C[k]; return (c.lead ?? c.lean ?? 0) / 100; } // extra growth of country k when a player leads it
  aim0(k) { const m = this.c[k], g = m.gdp; const pc = m.gdp / m.pop; let G = .006 + .034 * this.rules.grow * clamp(1 - pc / CLOCK.rich, 0, 1) + this.spur(k) * .55 + .4 * .16 * Math.sqrt(m.res) - .003; return g * Math.exp((G * .93 + .012) * 25 * this.grade.goal); } // golden age: the economy to reach
  setBase(a, b, v) { const K = this.map.K; v = clamp(v, -95, 90); this.base[a * K + b] = v; this.base[b * K + a] = v; }
  date() { return new Date(CLOCK.start + this.t * 86400000 * CLOCK.day); }
  years() { return this.t / YEAR; } // years of 120 ticks, as everywhere in the rules
  say(text, kind, who, at) { this.log.unshift({ t: this.t, text: the(text), kind: kind || '', who: who == null ? -1 : who, at: at ?? -1 }); if (this.log.length > 80) this.log.pop(); this.news = (this.news || 0) + 1; }
  mine(...a) { return a.includes(this.me); }

  // ---- money and strength ----
  wage(pc) { return clamp((pc / CLOCK.rich) ** .6, .06, 1.3); }
  pc(a) { return a.gdp / Math.max(.03, a.pop); }
  upkeep(a, n) { return this.keep(a, n) * this.heavy(a); }
  heavy(a) { // an army that costs more than about 2% of the economy (more where it always did) gets dearer and dearer: workers, factories and fuel run short
    if (a.mil0 == null) return 1; const x = this.keep(a) / Math.max(1e-6, a.gdp) / (Math.max(.025, 1.25 * a.mil0) + (CLOCK.era ? a.enemies.length ? .15 : a.leeway || 0 : 0)); return x > 1 ? Math.min(3.5, 1 + 1.5 * (x - 1)) : 1; }
  keep(a, n) { const w = this.wage(this.pc(a)) * a.kc, f = i => a.u[i] * T[i].up * w * (.6 + .1 * a.q[i]) * (this.fuel?.(a, i) ?? 1); if (n != null) return f(n); let s = 0; for (let i = 0; i < NT; i++) s += f(i); return s; }
  price(a, n, old) { const w = this.wage(this.pc(a)), l = a.lv[n]; return T[n].cost * (n ? w ** .3 : w * clamp(a.kc, .4, 1.25)) * (old ? .5 : 1) * (.35 + .13 * Math.floor(l)) * (1 - .04 * (a.lv[IND] - a.lv0[0])) * (a.gov === 'planned' ? CLOCK.plan : 1) * (1 + .04 * Math.max(0, 4 - a.lv0[0])) * (this.ore?.(a, n) ?? 1) * (a.i === this.me ? this.grade.cheap : 1); }
  orderTime(n, q, old) { const a = this.c[this.me]; return this.queue(T[n].time * YEAR * (this.haste?.(a, n) ?? 1), q * this.price(a, n, old)); } // ticks until an order arrives
  queue(t, v) { const a = this.c[this.me]; for (const j of this.jobs) if (j.k === 'buy' || j.k === 'army') v += j.cost - (j.dig || 0); return Math.min((CLOCK.era ? 5 : 20) * YEAR, Math.max(1, Math.round(t * (1 + v / (a.gdp * (CLOCK.make + 1.3 * (a.bear || 0))))))); } // the more is on order, the longer everything takes, because an industry of this size makes only so much a year
  more(a) { const d = a.tax - a.tax0 - (a.bear || 0); return d + Math.max(0, d) ** 2 * 6; } // how much heavier taxes feel than usual: every further step hurts more
  back(j) { const left = (a, b) => b > a ? clamp((b - this.t) / (b - a), 0, 1) : 0; return j.dig ? j.dig * left(j.t0, j.tb) + (j.cost - j.dig) * left(j.tb, j.t1) : j.cost * left(j.tb ?? j.t0, j.t1); } // taking an order back returns the money for the part that is not made yet
  study(a, l) { return .62 * this.grade.mind * Math.sqrt(a.res * GOVS[a.gov].res / .025) * (1 + .08 * (a.lv0[1] - 4) + .15 * (a.lv[SCI] - a.lv0[1])) * (1 + (a.uni || 0)) / (1 + .35 * Math.max(0, l - 3.5)) * (l < 3.5 ? 1.4 : 1) * (this.minds?.(a) ?? 1); } // the player's research at level l, in levels a year
  due(a, n) { let l = a.lv[n], t = 0; const to = Math.floor(l) + 1; while (l < to - 1e-6) { const d = Math.min(.05, to - l); t += d / this.study(a, l + d / 2); l += d; } return t; } // years until its next level
  // P: overall strength of a country, the number shown to the player
  edge1(a, n) { return GOVS[a.gov].mil * (1 + (a.drill || 0)) * (a.lack && this.punch ? this.punch(a, n) : 1) * (n === 5 && this.knows?.(a.i, 'sub') ? 1.2 : 1) * (this.saga ? this.saga.fit[a.i] : 1); } // what the government, the training, the fuel and, in 1939, its experience make of troops of kind n
  P(k) { const a = this.c[k]; let s = 0; for (let n = 0; n < NT; n++) s += a.u[n] * (T[n].atk[0] + T[n].def[0]) * .5 * Q(a.q[n]) * this.edge1(a, n); return Math.max(.05, s); }
  part(k, n) { const a = this.c[k]; return a.u[n] * (T[n].atk[0] + T[n].def[0]) * .5 * Q(a.q[n]) * this.edge1(a, n); }
  navy(k) { const a = this.c[k]; return a.u[5] * Q(a.q[5]); }
  // Why the player's strength changes. Called after every step that can change his troops, so that the causes always add up to the change of the number he sees. diary: a row for each of the last twelve months, { m, why: [strength, thousands of soldiers] }
  audit(why) {
    const k = this.me; if (k < 0 || !this.host) return; let p = 0; BOOK.fill(0); for (const x of this.host[k]) if (!x.gone) for (let n = 0; n < NT; n++) { const v = x.u[n]; if (v) { BOOK[n] += v; BOOK[n + NT] += v * Q(x.q[n]); } }
    for (let n = 0; n < NT; n++) p += BOOK[n + NT] * (T[n].atk[0] + T[n].def[0]) * .5 * this.edge1(this.c[k], n); // the same sum as P
    const w = this.had, d = w ? p - w[0] : 0, men = w ? BOOK[0] - w[1] : 0; this.had = [p, BOOK[0]]; if (Math.abs(d) < 1e-7) return;
    const m = Math.floor(this.t / CLOCK.month), B = this.diary; let r = B[B.length - 1]; if (!r || r.m !== m) B.push(r = { m }); while (B[0].m <= m - 12) B.shift(); const x = r[why] ??= [0, 0]; x[0] += d; x[1] += men; }
  changes() { const o = {}, m = Math.floor(this.t / CLOCK.month); for (const r of this.diary) if (r.m > m - 12) for (const k in r) if (k !== 'm') { const x = o[k] ??= [0, 0]; x[0] += r[k][0]; x[1] += r[k][1]; } return o; } // the last twelve months together
  men(a) { return { now: a.u[0], cap: (this.folk ? this.folk(a.i) : a.pop) * 1000 * DRAFT[a.draft].cap * (this.knows?.(a.i, 'reserve') ? 1.33 : 1), train: a.i === this.me ? sum(this.jobs.map(j => j.k === 'army' ? j.u[0] : j.k === 'buy' && j.n === 0 ? j.q : 0)) : 0 }; }
  legion(size, at = -1) { // a whole new army for the player in one order, in the cell at: { u: troops, lv: their versions, cost, t: ticks until it is ready, P: strength, why: what is in the way, base: the military base that has to be built first, see barrack }. size: 0 small, 1 medium, 2 large
    const a = this.c[this.me], SHIP = 5, p = T.map((t, n) => this.price(a, n)), worth = u => sum(u.map((v, n) => v * p[n])), dry = u => u.map((v, n) => n === SHIP ? 0 : v), per = u => { const w = worth(u); return u.map(v => w > 0 ? v / w : 0); };
    const have = dry(a.u), is = per(have), was = per(dry(a.mix.map((v, n) => v / T[n].cost))), some = worth(have) > .0003 * a.gdp ? .5 : 0, H = this.host[a.i].filter(x => !x.gone && !x.f && !x.mil).length; // half like the armies it has now, half like those it began with, so that a lost war does not leave it without tanks for good
    const want = clamp(worth(have) / Math.max(1, H), .0015 * CLOCK.host * a.gdp, .005 * CLOCK.host * a.gdp) * [.4, 1, 2.5][size], m = this.men(a), room = m.cap - m.now - m.train, lot = this.lot(a), u = is.map((v, n) => { const q = (v * some + was[n] * (1 - some)) * want; return n ? Math.round(q) : +Math.max(lot, Math.round(q / lot) * lot).toFixed(1); }), few = room < Math.max(lot, u[0] * .3);
    if (!few && u[0] > room) u[0] = +(Math.floor(room / lot) * lot).toFixed(1); const cost = worth(u), y = at >= 0 ? this.barrack(at) : null, fast = y ? 1 - .2 * Math.max(0, y.l - 1) : 1; return { u, lv: a.lv.slice(0, NT), cost: cost + (y ? y.cost : 0), t: Math.max(1, Math.round(this.queue(sum(u.map((v, n) => v * p[n] * T[n].time * (this.haste?.(a, n) ?? 1))) / cost * YEAR * [.6, .8, 1][size], cost) * fast)) + (y ? y.wait : 0), base: y && y.wait ? y : null, P: sum(u.map((v, n) => v * (T[n].atk[0] + T[n].def[0]) * .5 * Q(a.lv[n]) * this.edge1(a, n))), why: few ? 'Not enough recruits. Change conscription to raise the limit.' : '' }; }
  budget(a) { const g = a.gdp, up = this.upkeep(a), o = { tax: a.tax * g, dodge: a.i === this.me ? -a.tax * g * .7 * clamp(1 - a.stab / 50, 0, 1) : 0, serv: -a.serv * g, up: -up, res: -a.res * g, occ: -a.occ * g, debt: a.cash < 0 ? a.cash * (this.knows?.(a.i, 'bonds') ? .02 : .05) : 0, trib: a.i === this.me ? this.tribute() : 0, raw: this.income?.(a.i) || 0, sea: this.seaTrade?.(a.i) || 0, toll: this.tolls?.(a.i) || 0, bank: this.perk?.(a.i, Sim.CRAFT.bank) || 0, worn: a.i === this.me && this.saga ? -this.worn(a) : 0 }; o.net = o.worn + o.tax + o.dodge + o.serv + o.up + o.res + o.occ + o.debt + o.trib + o.raw + o.sea + o.toll + o.bank; return o; }
  loan(a) { return (this.knows?.(a.i, 'bonds') ? .6 : .3) * a.gdp; } // how much debt a country can take on for what it orders
  bribe() { const s = this.me >= 0 && this.knows?.(this.me, 'spies') ? .5 : 1; return { cost: Math.ceil(COST.rebels * s), gap: YEAR / 2 * s }; } // paying rebels: influence, and ticks until it can be done again
  tribute() { let v = 0; for (const x of this.c) if (x.lord === this.me && x.alive) v += x.gdp * .08; return v; }
  sway() { let v = this.c[this.me].gdp; for (const x of this.c) if (x.lord === this.me && x.alive && !x.fallen) v += x.gdp * .5; return v; } // the player's part of the world economy, puppet states count half

  // ---- cities ----
  city(n) { const q = this.map.cities[n], i = q.i, g = this.gdp[i] / this.map.gdp0[i], p = this.pop[i] / Math.max(1e-6, this.map.pop[i]); return { n, name: q.n, i, cap: this.caps[this.own[i]] == null ? !!q.cap && q.k === this.own[i] : this.caps[this.own[i]] === i, gdp: q.g0 * (q.cut || 1) * g, pop: q.p * (q.more || 1) * p, ctl: this.ctl[i], own: this.own[i], home: q.k, lvl: this.lvl[n], job: this.jobs.find(j => j.k === 'city' && j.city === n) }; }
  citiesOf(k) { const o = []; this.map.cities.forEach((q, n) => { if (this.ctl[q.i] === k) o.push(this.city(n)); }); return o.sort((a, b) => b.gdp - a.gdp); }
  works(n, fn) { const c = this.map.cities[n].i, k = this.ctl[c]; this.around(c, 1, (i, r) => { if (this.ctl[i] === k) fn(i, r ? .03 : .12); }); } // an industrial zone helps its city and the land of the same country around it
  boost(n) { let v = 0; this.works(n, (i, q) => v += this.gdp[i] * q); return v; } // what it adds to the economy
  cityCost(n, b) { const a = this.c[this.me], q = this.city(n), l = q.lvl[b], w = Math.sqrt(this.wage(this.pc(a))), C = this.grade.cheap; return C * (b === 0 ? this.boost(n) * .95 * (1 + .5 * l) : b === 1 ? (.3 * CLOCK.brick + a.gdp * .002) * (1 + l * .5) * w : b === 2 ? 1.6 * CLOCK.brick * w * (1 + l) * (this.bent?.(a, 'hold') ? .75 : 1) : b === CAMP ? l ? 2.2 * CLOCK.brick * w * (1 + l) : Math.min(2.2 * CLOCK.brick * w, .003 * a.gdp) : b === 5 ? this.selfCost(n) / C : (.4 * CLOCK.brick + q.gdp * .004) * w * (1 + l)); }
  forts() { const f = this.fort = new Float32Array(this.map.N).fill(1); this.map.cities.forEach((q, n) => { const l = this.lvl[n][2]; if (l) this.around(q.i, 3, (j, r) => { f[j] = Math.max(f[j], 1 + .3 * l * (1 - r * .22)); }); });
    this.camps = null; this.map.cities.forEach((q, n) => { const l = this.lvl[n][CAMP] - 1; if (l > 0) { const c = this.camps ??= new Float32Array(this.map.N); this.around(q.i, 3, j => { c[j] = Math.max(c[j], .18 * l); }); } }); } // armies near a larger military base use more of their strength
  bases0() { // where armies can be made from the first day: the capital, the three largest cities, garrison towns, cities where armies stand, and the largest city of every region
    const Q = this.map.cities, { own, lvl, lvl0 } = this, by = this.c.map(() => []), held = new Set(); for (const a of this.armies) if (!a.f) held.add(a.i); Q.forEach((q, n) => by[own[q.i]]?.push(n));
    by.forEach((l, k) => { const cap = this.home0(k); l.sort((a, b) => Q[b].p - Q[a].p); l.forEach((n, j) => { const q = Q[n]; if (j < 3 || q.i === cap || q.kind === 'army' || held.has(q.i) || !l.some((m, u) => u < j && this.crow(Q[m].i, q.i) < 300)) lvl[n][CAMP] = lvl0[n][CAMP] = Math.max(1, lvl[n][CAMP]); }); }); this.pitch(); }
  pitch() { const at = new Set(), Q = this.map.cities; this.lvl.forEach((l, n) => { if (l[CAMP]) at.add(Q[n].i); }); this.lvl.forEach((l, n) => { if (at.has(Q[n].i)) l[CAMP] ||= 1; }); } // a military base serves all cities on its spot of land, like Busan and Daegu
  barrack(i) { // can an army form in the cell i? { n: the city there, l: the level of its military base, wait: ticks until it stands, cost: what building it first costs }. Somewhere without a city no base is needed
    const Q = this.map.cities; let n = -1, l = 0; for (let m = 0; m < Q.length; m++) if (Q[m].i === i) { const v = this.lvl[m][CAMP]; if (n < 0 || v > l || v === l && Q[m].p > Q[n].p) { n = m; l = v; } } if (n < 0 || l) return { n, l, wait: 0, cost: 0 };
    const j = this.jobs.find(j => j.k === 'city' ? j.b === CAMP && Q[j.city].i === i : j.base >= 0 && Q[j.base].i === i); return j ? { n: j.k === 'city' ? j.city : j.base, l, wait: Math.max(1, (j.k === 'city' ? j.t1 : j.tb) - this.t), cost: 0 } : { n, l, wait: this.dig1(), cost: this.cityCost(n, CAMP) }; }
  around(i, r, fn) { const { off, nb } = this.map, seen = new Set([i]); let ring = [i]; fn(i, 0); for (let d = 1; d <= r; d++) { const nx = []; for (const c of ring) for (let j = off[c]; j < off[c + 1]; j++) if (!seen.has(nb[j])) { seen.add(nb[j]); nx.push(nb[j]); fn(nb[j], d); } ring = nx; } }

  home1() { return this.home0(this.me); }

  // add up every country from its cells, and find who touches whom
  dig0() { return Math.round(YEAR * (this.me >= 0 && this.knows?.(this.me, 'prefab') ? .5 : 1)); } // ticks to build something in a city
  dig1() { return Math.max(1, Math.round(this.dig0() / 4)); } // and a first, simple military base
  tally() {
    const { K } = this.map, { c } = this; if (this.rescan === false && this.t % 3) return; // the sums over all cells are made every third tick, and when a war begins
    const F = this.sums ??= Array.from({ length: 11 }, () => new Float64Array(K)); for (const f of F) f.fill(0); const [G, P, CE, OP, OG, LO, CO, WP, LP, WC, GA] = F, busy = this.busy ??= new Uint8Array(K); for (let k = 0; k < K; k++) busy[k] = c[k].enemies.length ? 1 : 0;
    this.rescan = false; this.world = this.sweep(F, busy);
    for (let k = 0; k < K; k++) { const x = c[k]; x.gdp = G[k]; x.pop = P[k]; x.cells = CE[k]; x.occPop = OP[k]; x.occGdp = OG[k]; x.loose = LO[k]; x.core = CO[k]; x.ownPop = WP[k]; x.lostPop = LP[k]; x.ownCells = WC[k]; x.gain = GA[k] - (this.map.gain0 ? this.map.gain0[k] : 0); }
  }
  sweep([G, P, CE, OP, OG, LO, CO, WP, LP, WC, GA], busy) { // the long loops stand in functions of their own, the browser runs them much faster that way
    const { N, K, home, heart = home, off, nb, gdp0 } = this.map, { own, ctl, hold, gdp, pop, front, touch, took, war } = this, rim = this.rim ??= new Uint16Array(N), [pay2, pay3, pay4, pay5, pay6] = CLOCK.spoil, me = this.me; took.fill(0); front.fill(0); touch.fill(0); let world = 0, m = 0; // pay2: what foreign land pays right after it was annexed, pay3: what it pays while it is only occupied, pay4 to pay6: the same for the computer, pay6 is what loyalty can add
    for (let i = 0; i < N; i++) {
      const o = own[i], k = ctl[i], g = gdp[i], p = pop[i], h = home[i], l = hold[i], alien = h !== k && heart[i] !== k; world += g; CE[k]++; WC[o]++; WP[o] += p; if (alien) GA[k] += gdp0[i];
      if (o === k) { if (alien) G[k] += g * (k === me ? pay2 + (1 - pay2) * l : pay4 + pay6 * l); else G[k] += g * (.75 + .25 * l); P[k] += p; if (alien && l < .95) LO[k] += p * (1 - l); else CO[k] += p; }
      else { G[k] += g * (k === me ? pay3 : pay5); OP[k] += p; OG[k] += g; LP[o] += p; took[k * K + o] += p; }
      let last = -1; const e = off[i + 1]; // rim: the cells with a foreign neighbor
      for (let j = off[i]; j < e; j++) { const q = ctl[nb[j]]; if (q === k || q === last) continue; last = q; const x = k * K + q; touch[x] = 1; if (busy[k] && war[x]) front[x]++; }
      if (last >= 0) rim[m++] = i;
    }
    this.rims = m; this.rimT = this.t; return world;
  }

  tick() {
    if (this.over && this.over !== 'on') return; if (CLOCK.era !== (this.map.era || '')) Sim.epoch?.(this.map.era);
    const { c, me } = this; this.t++; if (this.saga) this.recount(); this.tally(); if (this.fx.length > 120) this.fx.splice(0, this.fx.length - 120);
    this.think();
    this.foes(); this.command(); this.battle(); this.naval?.(); this.audit('sea'); this.count(true); if (this.t % 5 === 0) this.pw = c.map(a => a.alive ? this.P(a.i) : .05);
    this.settle(); for (const a of c) if (a.alive && (a.i === me || (a.i + this.t) % 4 === 0 || !a.parts)) this.run(a); // the player's country every tick, the others every fourth
    if (this.t % CLOCK.month === 1 && this.market) this.market(); if (this.t % 10 === 6 && me >= 0 && this.govern && c[me].alive) { if (this.saga) this.gearup(c[me]); this.govern(c[me]); } if (this.t % 30 === 11) this.recall1?.();
    this.work(); this.fall(); if (this.rules.events) this.happen();
    if (this.t % 30 === 0) for (const a of c) if (a.alive) { a.hist.push(+a.gdp.toPrecision(4)); if (a.hist.length > 240) a.hist.shift(); }
    if (this.t % 3 === 0) this.drift(); if (this.t % 30 === 0 && me >= 0 && c[me].alive) this.proud();
    this.asks = this.asks.filter(q => { if (q.kind === 'fate') return this.fateful(q); const K = this.map.K, x = this.c[q.from], w = this.war[q.from * K + this.me], gone = !x.alive || x.fallen; if (q.end > this.t && !gone) return q.kind === 'peace' ? w : q.kind === 'defend' ? this.war[q.from * K + q.vs] && !this.war[this.me * K + q.vs] && this.ally[q.from * K + this.me] : q.kind === 'relief' && q.k === this.me || !w; if (q.kind === 'demand' && !gone && !w) this.answer(q, false); return false; });
    if (this.asks.length > 1) { const late = q => q.kind === 'relief' ? q.k === me ? 1 : 3 : q.kind === 'pact' ? 2 : 0; this.asks.sort((a, b) => late(a) - late(b)); } // only the first is shown: peace and war come before mail from friends
    if (this.opt.mode === 'siege' && me >= 0 && this.t % 110 === 50) this.wave();
    this.judge();
  }
  foes() { const { K } = this.map, { c, war } = this, n = war.length; for (const a of c) if (a.enemies.length) a.enemies.length = 0; for (let i = 0; i < n; i++) if (war[i]) { const a = c[i / K | 0]; if (a.alive) a.enemies.push(i % K); } }
  minimum(a) { return a.sn - .4 * (a.bear || 0); } // the public services that people expect. In a war economy (story.js) they put up with less
  ease() { return this.grade.ease; } // the player settles taken land faster than the computer's countries, so that a won war pays before the next one
  settle() { // every cell grows, and taken land settles down: a quarter of the land each tick, in steps of four ticks
    const { N, home, heart = home } = this.map, { own, ctl, hold, gdp, pop, c, R } = this, YEAR = 30, SLOW = CLOCK.slow / YEAR, gr = Float64Array.from(c, a => 1 + a.growth * SLOW), pg = Float64Array.from(c, a => 1 + (a.popG || 0) * SLOW), lost = 1 - .01 * SLOW, lull = c.map(a => a.enemies.length ? a.i === this.me ? .7 : .5 : 1), ease = this.ease();
    for (let i = this.t % 4; i < N; i += 4) {
      const d = ctl[i]; // occupied land slowly becomes yours, then slowly loyal
      if (own[i] !== d) { if (!this.prog[i]) hold[i] += (c[d].pace || 0) * lull[d] / YEAR * (.7 + .6 * R()); if (hold[i] >= 1) { const o = own[i]; own[i] = d; hold[i] = home[i] === d || heart[i] === d ? 1 : .3; this.dirty = true; if (c[o].alive && i === this.home0(o)) this.moved(o); } }
      else if (hold[i] < 1) { const h = hold[i]; hold[i] = Math.min(1, h + (home[i] === d || heart[i] === d ? .4 : (.17 + c[d].occ * 1.6) * (d === this.me ? ease : 1)) * GOVS[c[d].gov].occ / YEAR); gdp[i] *= 1 + .15 * (hold[i] - h); } // what the war broke is repaired as the land settles
      gdp[i] *= own[i] === d ? gr[d] : lost; pop[i] *= pg[d];
    }
  }
  home0(o) { return this.caps[o] ?? this.map.cap[o]; }
  take(i, a) {
    const d = this.ctl[i]; if (d === a) return; const own = this.own[i];
    this.ctl[i] = a; this.dirty = true; this.fx.push({ k: 'take', i, t: this.t });
    if (this.map.era && own !== a && this.native(i, a)) { this.own[i] = a; this.hold[i] = .8; } /* in 1939: land that it regards as its own */ else if (own === a) this.hold[i] = this.native(i, a) ? .8 : .3; else { this.hold[i] = 0; this.gdp[i] *= .9; this.pop[i] *= .995; }
    const cq = this.cityAt(i); if (cq && (this.me < 0 ? cq.cap || cq.p > 3 * CLOCK.town : this.mine(a, d) && (cq.cap || cq.p > .8 * CLOCK.town))) this.fx.push({ k: 'city', x: cq.x, y: cq.y, a, d, t: this.t });
    if (this.home0(own) === i && own !== a && this.c[own].alive && !this.c[own].fallen) { this.c[own].stab -= 15; if (own === this.me) this.audit('fight'); this.lose(this.c[own], .05); if (own === this.me) this.audit('capital'); this.say(`${this.c[a].name} takes ${cq && cq.n === this.c[own].name ? cq.n : `${cq ? cq.n + ', the' : 'the'} capital of ${this.c[own].name}`}.`, own === this.me ? 'bad' : a === this.me ? 'good' : 'war', own, i); }
    else if (cq && cq.p > .8 * CLOCK.town && this.mine(a, d)) this.say(`${this.c[a].name} takes ${cq.n}.`, a === this.me ? 'good' : 'bad', own, i);
  }
  native(i, k) { const { home, heart = home } = this.map; return home[i] === k || heart[i] === k; } // is a cell a part of country k's homeland?
  cityAt(i) { if (!this.byCell) { this.byCell = new Map(); for (const q of this.map.cities) { const o = this.byCell.get(q.i); if (!o || q.p > o.p) this.byCell.set(q.i, q); } } return this.byCell.get(i); }
  moved(o) { // a new capital after the old one is annexed
    let b = -1; const { N } = this.map; for (let i = 0; i < N; i++) if (this.own[i] === o && (b < 0 || this.pop[i] > this.pop[b])) b = i; if (b >= 0) { this.caps[o] = b; const n = this.map.cities.findIndex(q => q.i === b); if (n >= 0) { this.lvl[n][CAMP] ||= 1; this.pitch(); } }
  }

  // ---- the sea ----
  range(a) { const c = this.c[a]; let b = 0; if (a === this.me) this.map.cities.forEach((q, n) => { if (this.ctl[q.i] === a) b = Math.max(b, this.lvl[n][CAMP] - 1); }); return 700 + 330 * Math.max(0, c.lv[LOG] - 1) + Math.min(2600, c.u[5] * 18) + b * 600; }
  km(i, j) { const { W, X, lat } = this.map, q = Math.PI / 180; const la = lat[i] * q, lb = lat[j] * q, dl = (X[i] - X[j]) / W * 2 * Math.PI; return 6371 * Math.acos(clamp(Math.sin(la) * Math.sin(lb) + Math.cos(la) * Math.cos(lb) * Math.cos(dl), -1, 1)); }
  shore(k) { if (this.shoreT !== this.t) { this.shoreT = this.t; this.shores = null; }
    if (!this.shores) { this.shores = this.c.map(() => []); const { N, coast } = this.map; for (let i = 0; i < N; i++) if (coast[i]) this.shores[this.ctl[i]].push(i); } return this.shores[k]; }
  gap(a, b) { // shortest sea distance, from a sample of both coasts
    const p = this.shore(a), q = this.shore(b); if (!p.length || !q.length) return 1e9; let best = 1e9; const sp = Math.max(1, p.length / 70 | 0), sq = Math.max(1, q.length / 70 | 0);
    for (let i = 0; i < p.length; i += sp) for (let j = 0; j < q.length; j += sq) { const d = this.km(p[i], q[j]); if (d < best) best = d; } return best; }
  reach(a, b) { return !!this.touch[a * this.map.K + b] || this.c[a].u[5] >= 1 && this.gap(a, b) <= this.range(a); }

  // ---- one country's budget, growth and mood ----
  standing(k) { // how much of the world economy has sanctions on it, and how much it is liked. Apart from run() because it is a hot loop
    const { K } = this.map, { c, rel, sanc, world } = this; let sn = 0, like = 0; for (let b = 0, m = k; b < K; b++, m += K) { const x = c[b]; if (sanc[m]) sn += x.gdp / world; if (x.alive) like += rel[m] * x.gdp / world; } return { sn, like }; }
  run(a) {
    const { K } = this.map, { c } = this, G = GOVS[a.gov], pc = this.pc(a), me = a.i === this.me, TICKS = me ? 1 : 4, YEAR = 120 / TICKS; // YEAR: steps in a year
    if (a.fallen) { a.pace = .1; a.growth = 0; return; }
    if (!me) this.age(a, .045 * CLOCK.slow / YEAR); // the computer's countries wear out equipment and buy new. The player's stays in order, his upkeep pays for that: his troops never shrink without a reason that the game names
    const dt = .16 * Math.sqrt(a.res * G.res), old = Math.exp(-this.t * CLOCK.slow / 120 / 14);
    // research
    if (me) { let un = 0; this.map.cities.forEach((q, n) => { if (this.lvl[n][1] && this.ctl[q.i] === a.i) un += this.lvl[n][1]; }); a.uni = Math.min(.6, un * .05) * (this.knows?.(a.i, 'campus') ? 1.5 : 1); this.learn?.(a); } // see tree.js
    else for (let n = 0; n < a.lv.length; n++) a.lv[n] = Math.min(TOPL, a.lv[n] + .065 * (this.minds?.(a) ?? 1) * Math.sqrt(a.res * G.res / .02) / (1 + .2 * Math.max(0, a.lv[n] - 5)) / YEAR);
    const { sn, like } = this.standing(a.i);
    a.like = like; const ex = me ? 0 : a.mil - a.mil0, ind = a.lv[IND] - a.lv0[0], open = a.trade === 'open', D = DRAFT[a.draft], serv = a.serv - this.minimum(a), hard = CLOCK.era ? me ? a.enemies.length ? .4 : 1 : .22 : 1; // hard: how much taxes for the army hurt. In the World War people put up with more
    a.parts = { base: .003 + .034 * this.rules.grow * clamp(1 - pc / CLOCK.rich, 0, 1) + a.lean * old + G.growth, tech: .4 * dt * this.rules.grow, slump: -.05 * this.slump * (open ? 1.1 : .7), ind: ind * .0025, farm: this.crops?.(a) || 0, plan: this.bent?.(a, 'eco') ? .004 : 0, trade: open ? clamp(like / 40, -.3, 1) * .012 : 0, tax: hard * (me ? -this.more(a) * .12 : -ex * .2), serv: serv * (serv < 0 ? .16 : .1),
      sanc: -Math.min(.011, sn * .04) * (open ? 1.2 : .2), block: a.block ? -a.block * (open ? .018 : .007) : 0, war: (a.enemies.length ? -.005 : 0) - .06 * (a.bear || 0), draft: me ? D.growth : 0, debt: a.cash < 0 ? -Math.min(.03, Math.max(0, -a.cash / a.gdp - .15) * .05) : 0, need: this.dearth?.(a) || 0, mood: -Math.max(0, 50 - a.stab) * .0005, help: me ? this.grade.grow : 0 };
    let g = 0; for (const k in a.parts) g += a.parts[k]; a.growth = g; a.popG = clamp(.027 * (1 - Math.log(Math.max(.8, pc * 60 / CLOCK.rich)) / Math.log(45)), -.002, .027) - .01 * (a.lack ? a.lack[3] : 0) + (this.knows?.(a.i, 'cure') ? .004 : 0);
    a.ext = (a.occPop + a.loose) / Math.max(.05, a.core);
    const need = a.occGdp * .3 + a.occPop * .35, adm = 1 + .1 * (a.lv[ADM] - 3.5), po = me && a.stance === 'guard' ? 1 : this.order0(a.i); a.need = need; // po: share of the restless people that armies keep in check
    a.pace = clamp(.12 + (need > 0 ? .75 * a.occ * a.gdp * 1.4 / need : 0), 0, 2.2) * G.occ * adm * (me ? this.ease() : 1) * (this.opt.mode === 'blitz' ? 3 : 1) * (1 + .35 * po) * (this.knows?.(a.i, 'civil') ? 1.33 : 1);
    a.weary = a.enemies.length ? Math.min(24, a.weary + 3.2 * CLOCK.tired * G.weary * (a.aggr ? 1 : .35) * (me ? this.grade.tire : 1) / YEAR) : Math.max(0, a.weary - 9 / YEAR);
    const lost = a.lostPop / Math.max(.05, a.ownPop);
    a.mood = { calm: 72 + G.stab, stretch: -(me ? 54 - 13 * this.ease() : 48) * Math.min(1.25, a.ext) * CLOCK.wide, tax: hard * (me ? -this.more(a) * 170 : -ex * 110), serv: serv * (serv < 0 ? 190 : 140), arms: -34 * (a.bear || 0), draft: me ? D.stab : 0, weary: -a.weary, lost: -30 * lost, adm: (a.lv[ADM] - a.lv0[3]) * 2, econ: clamp((g - .01) * 180, -10, 8), sun: 20 * (this.perk?.(a.i, Sim.CRAFT.sun) || 0), food: a.lack ? -25 * a.lack[3] : 0, nuke: -(a.shock || 0) };
    if (a.shock) a.shock = Math.max(0, a.shock - 6 / YEAR);
    let m = 0; for (const k in a.mood) m += a.mood[k]; a.aim = clamp(m, 0, 100); a.stab = clamp(a.stab + (a.aim - a.stab) * .9 / YEAR, 0, 100);
    if (!a.enemies.length) a.aggr = 0;
    a.infl = Math.min(100, a.infl + (9 + 30 * Math.sqrt(a.gdp / this.world)) * G.infl * (1 + 1.5 * (this.perk?.(a.i, Sim.CRAFT.sun) || 0)) * (this.knows?.(a.i, 'radio') ? 1.4 : 1) / YEAR);
    if (me && !a.occSet) a.occ = a.occPop > .01 ? clamp(Math.ceil(need * .9 / (1.05 * a.gdp) * 200) / 200, .005, .02) : 0; // sized to the land, up to 2%, until the player sets it
    if (me) { a.cash += this.budget(a).net / YEAR; const lim = -2 * this.loan(a); if (a.cash < lim) { a.cash = lim; this.lose(a, .004); this.audit('debt'); a.stab -= .15; if (this.t - (a.broke || -999) > YEAR) { a.broke = this.t; this.say('The treasury is empty and nobody will lend more. Troops are leaving.', 'bad', a.i); } }
      if (a.auto && (!a.focus || a.focus === 'self') && this.t % 15 === 0 && !this.stock(a, Math.min(a.cash - a.gdp * .003, a.gdp * .004), true)) this.save1(a); }
    if (this.opt.mode !== 'blitz' && a.stab < 34 && a.ext > .02 && this.R() < (34 - a.stab) / 34 * .12 * TICKS * this.rules.rise * (me ? this.grade.rise : 1) * (1 - .65 * po)) this.rise(a);
    if (me && a.stab < 42 && a.ext > .1 && this.t - (a.warned || -999) > YEAR) { a.warned = this.t; this.say('Your empire is stretched too thin. Occupied regions may rise up.', 'bad', a.i); }
  }
  // buy a balanced set of troops. The player's orders take time, other countries get theirs at once, sent to the army that needs them most
  stock(a, money, queue) {
    if (money <= 0) return; const room = Math.max(0, this.men(a).cap - a.u[0]), w = a.mix.map((v, n) => n === 0 && room <= 0 ? 0 : Math.max(v, n < 5 && n > 0 ? .02 * sum(a.mix) : 0) * (n === 5 && queue && CLOCK.era && a.focus === 'army' ? .3 : 1)), tot = sum(w); if (!tot) return; const at = queue ? -1 : this.depot(a.i); let some = 0;
    for (let n = 0; n < NT; n++) { let q = money * w[n] / tot / this.price(a, n); if (n === 0) q = Math.min(q, room); if (queue) { q = Math.floor(q); if (q >= 1 && !this.act('buy', n, q)) some++; } else if (q > 0) this.arrive(a, n, q, a.lv[n], at); } return some; }
  save1(a) { // too small an economy to buy a bit of everything: one piece of what is wanted most, as soon as there is money for it
    const l = [1, 6, 2, 0, 3, 4].filter(n => a.mix[n] > 0 || n === 1 || n === 6), n = l[this.t / 15 % l.length | 0], q = n ? 1 : this.lot(a); if (q * this.price(a, n) < a.cash - a.gdp * .003) this.act('buy', n, q); }
  lot(a) { return a.pop < 1.5 ? .1 : 1; } // the smallest order of soldiers, in thousands
  work() { // orders, upgrades and building sites
    if (!this.jobs.length) return; if (this.me < 0) { this.jobs = []; return; } const a = this.c[this.me], done = this.jobs.filter(j => j.t1 <= this.t); if (done.length) this.jobs = this.jobs.filter(j => j.t1 > this.t);
    const last = this.nextArmy, came = new Set();
    for (const j of done) { if (j.k === 'army') { const safe = this.ctl[j.at] === this.me, i = safe ? j.at : this.seat(this.me), n = i => this.map.cities.find(q => q.i === i)?.n; if (i < 0) continue; const x = this.raise(this.me, i, j.u, j.lv); this.tot(this.me); this.audit('new'); this.say(`Your new ${x.n} is ready${n(i) ? ' in ' + n(i) : ''}${safe || !n(j.at) ? '' : `, because you lost ${n(j.at)}`}.`, 'good', this.me, i); }
      else if (j.k === 'buy') { came.add(this.arrive(a, j.n, j.q, j.lv, j.at)); this.audit('new'); } else if (j.k === 'mod') { this.refit(a, j.n, 9, j.lv); this.audit('better'); }
      else { const q = this.map.cities[j.city]; if (this.ctl[q.i] !== this.me) continue; const name = this.title ? this.title(j.city, j.b) : BUILD[j.b].name; this.lvl[j.city][j.b]++; if (j.b === CAMP) this.pitch(); if (this.guild) this.guild.t = -99; if (j.b === 0) this.works(j.city, (i, q) => this.gdp[i] *= 1 + q); if (j.b > 1) this.forts(); this.fx.push({ k: j.b === 4 ? 'port' : 'built', x: q.x, y: q.y, t: this.t }); this.say(`${name} finished in ${q.n}.${j.b === CAMP && this.lvl[j.city][CAMP] === 1 ? ' You can make armies there now.' : ''}`, 'good', this.me, q.i); } }
    for (const j of [...done, ...this.jobs]) if (j.base >= 0 && j.tb <= this.t) { const n = j.base, q = this.map.cities[n]; j.base = -1; if (this.ctl[q.i] !== this.me || this.lvl[n][CAMP]) continue; this.lvl[n][CAMP] = 1; this.pitch(); this.fx.push({ k: 'built', x: q.x, y: q.y, t: this.t }); this.say(`Military base finished in ${q.n}. Your new army forms there now.`, 'good', this.me, q.i); }
    if (!a.auto) for (const x of came) if (x) { const q = this.map.cities.find(q => q.i === x.i); this.say(x.id >= last ? `Your new ${x.n} is ready${q ? ' in ' + q.n : ''}.` : `New ${x.f ? 'warships' : 'troops'} join your ${x.n}${q ? ' in ' + q.n : ''}.`, 'good', a.i, x.i); }
  }
  proud() { // good news that comes slowly: taken land that became loyal, and a new place among the economies of the world
    const m = this.c[this.me], s = this.stat, had = this.tame, L = this.holdings().filter(q => q.loyal > .95), n = 1 + this.c.filter(x => x.alive && x.gdp > m.gdp).length; this.tame = new Set(L.map(q => q.k)); // not saved: the first look after loading says nothing
    if (had) for (const q of L) if (!had.has(q.k)) { const x = this.c[q.k], all = !x.alive || x.fallen; this.say(`${all ? '' : 'Your part of '}${x.name} is loyal to you now and pays full taxes. Your soldiers can leave.`, 'good', this.me, this.home0(q.k)); }
    for (const y of this.host?.[this.me] || []) if (y.o.k === 'police' && !y.path?.length && this.tame.has(this.map.home[y.i])) y.o = { k: 'hold' }; // nothing left to do there
    if (n < (s.top ?? 0) && (n < 11 || [50, 40, 30, 25, 20, 15].some(v => n <= v && s.top > v))) this.say(`You are now the ${n > 1 ? n + (n === 2 ? 'nd' : n === 3 ? 'rd' : 'th') + ' ' : ''}largest economy in the world.`, 'good', this.me); s.top = Math.min(s.top ?? n, n);
    const p = m.gdp / this.world * 100, step = [1, 2, 3, 4, 5, 7, 10, 15, 20, 25, 30, 35, 40, 45].filter(v => v <= p).pop() || 0; if (step > (s.part ?? 99) && !['blitz', 'golden'].includes(this.opt.mode)) this.say(`You hold ${step}% of the world economy now.`, 'good', this.me); s.part = Math.max(s.part ?? step, step); }
  // unsettled land breaks away and its old country can come back
  rise(a) {
    if (this.saga && this.saga.live && a.i !== this.me && this.t < CLOCK.calm) return; const { N, home, heart = home, off, nb } = this.map, { own, ctl, hold, R, c, pop } = this, cand = [];
    for (let i = 0; i < N; i++) if (ctl[i] === a.i && home[i] !== a.i && heart[i] !== a.i && (own[i] !== a.i || hold[i] < .9)) cand.push(i);
    if (!cand.length || this.t < (a.quiet || 0)) return; a.quiet = this.t + 40 + 50 * R(); let s = cand[R() * cand.length | 0]; for (let n = 0; n < 3 && this.watched(s); n++) s = cand[R() * cand.length | 0]; const h = home[s], K = this.map.K, H = c[h];
    if (h === this.me && !H.alive) return;
    const seen = new Set([s]), q = [s], max = 20 + R() * 90; let p = 0;
    for (let n = 0; n < q.length && q.length < max; n++) for (let j = off[q[n]]; j < off[q[n] + 1]; j++) { const i = nb[j]; if (!seen.has(i) && home[i] === h && ctl[i] === a.i) { seen.add(i); q.push(i); } }
    const back = !H.alive || H.fallen; if (back) this.halt(h); for (const i of q) p += pop[i]; this.spark(a.i, h, q); this.fx.push({ k: 'rise', i: s, t: this.t });
    if (back) { H.risen = this.t; H.alive = true; H.fallen = false; H.lord = -1; H.ownCells = q.length; H.stab = 70; this.gone(h); H.weary = 0; H.mil = Math.max(H.mil0, .05); H.occ = 0; H.cash = 0; H.gdp = CLOCK.loud; H.pop = p; H.lv = H.lv.map((v, n) => Math.max(v, a.lv[n] * .85)); for (let b = 0; b < K; b++) if (b !== a.i) { this.end(h, b); this.ally[h * K + b] = this.ally[b * K + h] = 0; } }
    const f = Math.min(this.P(a.i) * .22, .5 + p * 9); this.arrive(H, 0, f * .6 / 1.25, 3, s); this.arrive(H, 2, f * .2 / .03, 3, s); this.arrive(H, 6, f * .2 / .1, 3, s); this.audit(h === this.me ? 'risen' : 'other'); this.lose(a, .02); this.audit('rebels'); this.rel[h * K + a.i] = this.rel[a.i * K + h] = -90;
    if (!this.war[a.i * K + h]) this.link(h, a.i);
    if (back || this.mine(a.i, h)) this.say(back ? `${H.name} rises again against ${a.name}.` : `Uprising against ${a.name} in ${H.name}.`, a.i === this.me ? 'bad' : 'war', h, s);
    a.stab = Math.min(100, a.stab + 2);
  }

  // ---- war and peace ----
  link(a, b) { const K = this.map.K; if (a === b || this.war[a * K + b]) return; this.war[a * K + b] = this.war[b * K + a] = this.t + 1; this.rescan = true; this.lines = null; for (const [x, y] of [[a, b], [b, a]]) { if (!this.c[x].enemies.includes(y)) this.c[x].enemies.push(y); if (this.c[x].lord === y) this.c[x].lord = -1; if (y === this.me) this.c[x].fell = [0, 0]; }
    this.ally[a * K + b] = this.ally[b * K + a] = 0;
    this.rel[a * K + b] = Math.min(this.rel[a * K + b], -60); this.rel[b * K + a] = Math.min(this.rel[b * K + a], -75); this.c[a].lastWar = this.c[b].lastWar = this.t; }
  end(a, b) { const K = this.map.K; this.war[a * K + b] = this.war[b * K + a] = 0; }
  canInvade(a, b) { const K = this.map.K; if (a === b || !this.c[b].alive) return 'gone'; if (this.opt.mode === 'golden') return 'mode'; if (this.war[a * K + b]) return 'war'; if (this.c[b].fallen) return 'fallen'; if (this.ally[a * K + b]) return 'ally'; if (!this.reach(a, b)) return this.c[a].u[5] < 1 ? 'ships' : 'far'; return ''; }
  // expected balance if a attacks b: above 1 favours a. Counts the armies that can get there, the ground, and the people who live there
  odds(a, b) { const { K } = this.map, A = this.c[a], B = this.c[b], t = this.touch[a * K + b], G = this.ground0(b), home = this.field(b) * G + .9 * Math.sqrt(Math.max(0, B.ownPop)) * G; let h = this.field(a) * (t ? clamp(1.08 - this.km(this.home0(a), this.home0(b)) / 24000, .75, 1) * (1 - .45 * this.wild(a, b)) : .45), f = home, n = 0;
    for (const x of this.c) if (x.alive && !x.fallen && x.i !== a && this.ally[b * K + x.i] && !this.ally[a * K + x.i]) { const j = this.joins(x.i, b, a); f += this.field(x.i) * (j < .5 ? .03 : this.touch[x.i * K + b] || this.touch[x.i * K + a] ? .55 : .2); if (j > .5) n++; }
    if (a === this.me) h /= this.tough(); else if (b === this.me) f /= this.tough();
    for (const e of A.enemies) if (e !== b) f += this.field(e) * (this.front[e * K + a] ? .8 : .2); for (const e of B.enemies) if (e !== a) h += this.field(e) * (this.front[e * K + b] ? .5 : .1);
    return { r: h / (f + .3), n }; }
  chance(b, l = this.host[this.me]) { // the player's odds against country b with the armies l, or with all, and the words for them. odds-test.cjs plays wars to check these. Armies far away count less, over the sea odds() has that already
    const o = this.odds(this.me, b), to = this.home0(b), land = this.touch[this.me * this.map.K + b]; let s = 0; for (const x of l) if (!x.f && !x.gone) s += x.P * x.e * (land ? clamp(1.25 - this.km(x.i, to) / 8000, .4, 1) : 1); let r = o.r * Math.min(1, s / (this.field(this.me) + .01)); if (!land && this.foothold && r > .1) { const q = .75 + .55 * this.tough(); r = Math.min(r, (this.foothold(b, l, q * r ** .53) / q) ** 1.9); } // over the sea the first fight is the one for the beach. On a small island the whole army of the country waits there
    return { r, n: o.n, text: r > 2.2 ? 'You should win easily' : r > 1.45 ? 'You should win' : r > 1 ? 'It could go either way' : r > .5 ? 'You would probably lose' : 'You would lose badly' }; }
  field(k) { let s = 0; for (const x of this.host[k]) if (!x.f && !x.gone && !x.mil) s += x.P * x.e * (x.o.k === 'flee' ? .4 : 1); return s; } // what its armies on land are worth right now
  wild(a, b) { // 0 to 1: a border between a and b that runs through empty jungle or high mountains. Attacks get stuck there. Looked at once in two years, for all borders together
    const { K, nb, off, land } = this.map, { ctl, pop, rim } = this; let W = this.wilds; if (!W || this.t - W.t > 240) { const m = new Float32Array(K * K), p = new Float32Array(K * K), n = new Uint16Array(K * K); for (let q = 0; q < this.rims; q++) { const i = rim[q], k = ctl[i]; for (let j = off[i], last = -1; j < off[i + 1]; j++) { const w = nb[j], h = ctl[w], x = k * K + h; if (h === k || h === last) continue; last = h; m[x] += (LANDS[land[i]].move + LANDS[land[w]].move) / 2; p[x] += pop[w]; n[x]++; } } W = this.wilds = { t: this.t, m, p, n }; }
    const x = a * K + b, n = W.n[x]; return n ? clamp((W.m[x] / n - 1.3) / .6, 0, 1) * clamp((.5 - W.p[x] / n) / .3, 0, 1) : 0; }
  ground0(k) { // how much the land of country k helps those who defend it
    let T = this.rough; if (!T || this.t - T.t > 240) { const { N, K, land } = this.map, S = new Float64Array(K), W = new Float64Array(K); for (let i = 0; i < N; i++) { const w = .3 + Math.sqrt(this.pop[i]), o = this.ctl[i]; W[o] += w; S[o] += w * LANDS[land[i]].def * this.fort[i] * (this.pop[i] > 1.2 ? 1.15 : 1); } T = this.rough = { t: this.t, v: S.map((v, o) => W[o] ? v / W[o] : 1) }; } return T.v[k]; }
  joins(x, b, a) { // how likely its ally x goes to war for b against a: neighbours and great powers keep their word, a small country far away mostly does not. The level of the game bends this for the player
    const { K } = this.map, X = this.c[x]; if (X.lord === b || this.c[b].lord === x) return 1; const near = this.opt.mode === 'blocs' || this.touch[x * K + b] || this.touch[x * K + a], v = near || X.gdp > .03 * this.world ? .9 : .12; return v * (a === this.me ? this.grade.pals * (near ? 1 : this.grade.far) : b === this.me ? this.grade.aid : 1); }
  tough() { return this.grade.loss; } // what the player's armies lose in battle
  invade(a, b) {
    const { K } = this.map, { c, rel } = this; if (this.canInvade(a, b)) return false;
    const f = this.feud?.[a < b ? a * K + b : b * K + a], old = this.base[a * K + b] < -28, cause = f && this.t - f[0] < 4 * YEAR ? ` after a quarrel over ${f[1]}` : old && this.opt.mode === 'conquest' ? ', its old rival' : this.opt.mode === 'conquest' && this.rel[a * K + b] < -15 ? ' after years of tension' : ''; this.link(a, b); this.count1(a, b); this.deeds.push([this.t, a, b]); if (this.deeds.length > 60) this.deeds.shift(); c[a].aggr = 1; this.say(`${c[a].name} invades ${c[b].name}${a === this.me ? '' : cause}.`, b === this.me ? 'bad' : 'war', b, this.home0(b));
    const { cold, warm, d } = this.outrage(a, b); for (const x of c) rel[x.i * K + a] = clamp(rel[x.i * K + a] + d[x.i], -100, 100);
    if (a === this.me && cold) this.say(`${cold} ${cold === 1 ? 'country likes' : 'countries like'} you less for attacking ${c[b].name}${warm ? `, ${warm} ${warm === 1 ? 'likes' : 'like'} it` : ''}.`, 'bad', b);
    for (const x of c) if (x.alive && !x.fallen && this.ally[x.i * K + b] && x.i !== a) {
      if (x.i === this.me) this.asks.push({ kind: 'defend', from: b, vs: a, end: this.t + 60 });
      else if (this.ally[x.i * K + a]) { const q = x.lord === a || x.lord !== b && rel[x.i * K + a] > rel[x.i * K + b] + 25 ? b : a; this.ally[x.i * K + q] = this.ally[q * K + x.i] = 0; } // a friend of both turns its back on the attacker, unless it likes them far better
      else if (this.R() < this.joins(x.i, b, a)) this.enter(x.i, a, b); }
    for (const x of c) if (x.lord === a && x.alive && !x.fallen && x.i !== b) this.enter(x.i, b, a);
    return true;
  }
  count1(a, b) { if (!this.mine(a, b)) return; this.stat.wars++; if (b === this.me && !this.stat.by.includes(a)) this.stat.by.push(a); } // a war of the player's began, and who attacked him
  outrage(a, b) { // what the others think of an attack: neighbors and friends of the victim mind most, its enemies are pleased
    const K = this.map.K, big = clamp(.5 + 2.5 * this.c[a].gdp / this.world, .5, 1.3), d = new Float32Array(K); let cold = 0, warm = 0; for (const x of this.c) if (x.alive && x.i !== a && x.i !== b) { const r = this.rel[x.i * K + b], near = this.touch[x.i * K + b] ? 1.6 : this.map.C[x.i].cont === this.map.C[b].cont ? 1.15 : .7, v = d[x.i] = r < -38 ? 5 * near : -(6 + 6 * big) * near * clamp((r + 60) / 160, .15, 1) * (a === this.me ? this.grade.cross : 1); if (!x.fallen) { if (v < -4) cold++; else if (v > 4) warm++; } } return { d, cold, warm }; }
  enter(x, a, forB) { if (this.war[x * this.map.K + a] || x === a) return; this.link(x, a); this.count1(x, a); if (this.mine(x, a, forB) || this.c[x].gdp > 1500 * CLOCK.loud) this.say(`${this.c[x].name} joins the war against ${this.c[a].name}.`, a === this.me ? 'bad' : 'war', x); }
  score(a, b) { // above 0 means a is winning: land taken, capitals, and what both armies are worth near this front
    const K = this.map.K, A = c => Math.max(.05, c.ownPop), x = this.took[a * K + b] / A(this.c[b]), y = this.took[b * K + a] / A(this.c[a]), cap = (this.ctl[this.home0(b)] === a ? .2 : 0) - (this.ctl[this.home0(a)] === b ? .2 : 0);
    return clamp((x - y) * 1.6 + cap + Math.log((this.frontP(a, b) + .5) / (this.frontP(b, a) + .5)) * .28, -2, 2); }
  wouldPeace(ai, o, keep) { // does the computer's country accept? keep: everyone keeps what they hold now
    const K = this.map.K, A = this.c[ai], O = this.c[o], yrs = (this.t - this.war[ai * K + o]) / YEAR * CLOCK.slow * (this.saga && this.grim(ai, o) ? .4 : 1), s = this.score(ai, o), lost = this.took[o * K + ai] / Math.max(.05, A.ownPop), won = this.took[ai * K + o] / Math.max(.05, O.ownPop), idle = (this.t - (this.tide?.get(ai < o ? ai * K + o : o * K + ai)?.t ?? this.t)) / YEAR * CLOCK.slow, tired = A.weary / 24;
    if (!keep && o === this.me && this.grade.mercy && yrs > .25) return true; // on Easy the player gets out of any war
    if (yrs > .8 && !this.touch[ai * K + o] && !lost && !won) return true; // nobody is getting anywhere
    if (keep && yrs > .5 && (O.risen > this.war[ai * K + o] - 9 && A.stab < 45 || A.risen > this.war[ai * K + o] - 9)) return true; // an uprising that lasts: the empire lets go of what it has lost
    if (!keep) return s < -.1 && yrs > .3 || yrs > 1 && s < .1 + .4 * tired || yrs > 2.5 && won < .1; // back to the old border: only those who do not expect to win more
    if (won > lost && won >= (A.want?.[o] ?? .35)) return yrs > .3; // has what it came for
    return s < -.5 && yrs > .4 || yrs > .7 && idle > .5 + .5 * Math.max(0, s) || yrs > 1.5 && s < .2 + .5 * tired && lost < .3 || yrs > 3; }
  peace(a, b, keep) {
    if (this.mine(a, b)) { const me = this.me, o = a === me ? b : a, K = this.map.K, by = this.stat.by.indexOf(o); if (keep ? this.took[me * K + o] > this.took[o * K + me] : by >= 0) this.stat.won++; if (by >= 0) this.stat.by.splice(by, 1); } // won: land gained, or an attack beaten back
    if (!keep) this.giveBack(a, b); this.end(a, b); this.recall(a, b); this.dirty = true; for (const x of this.c) if (x.lord === a && this.war[x.i * this.map.K + b]) this.peace(x.i, b, keep); else if (x.lord === b && this.war[x.i * this.map.K + a]) this.peace(x.i, a, keep);
    this.asks = this.asks.filter(q => !(q.kind === 'peace' && (q.from === a || q.from === b)));
    if (this.mine(a, b) || this.c[a].gdp + this.c[b].gdp > 700 * CLOCK.loud) this.say(keep ? `${this.c[a].name} and ${this.c[b].name} make peace on the current lines.` : `${this.c[a].name} and ${this.c[b].name} make peace and return to the old border.`, 'good', this.mine(a) ? b : a);
  }
  strike(b, a) { // a nuclear power that is about to fall hits back once
    b.nuked = true; const hit = this.citiesOf(a.i).filter(q => q.home === a.i).slice(0, clamp(Math.round(b.nukes / 60), 1, 4)); b.nukes = Math.max(0, b.nukes - hit.length * 5); if (!hit.length) return; if (this.knows?.(a.i, 'shield')) { const n = hit.length; for (let i = n - 1; i >= 0; i--) if (this.R() < .8) hit.splice(i, 1); if (n > hit.length) this.say(`Your missile shield stops ${hit.length ? `${n - hit.length} of ${n}` : n > 1 ? `all ${n}` : 'the'} nuclear missile${n > 1 ? 's' : ''} from ${b.name}.`, 'good', a.i); if (!hit.length) return; }
    for (const q of hit) { this.around(q.i, 1, (i, r) => { this.gdp[i] *= r ? .75 : .3; this.pop[i] *= r ? .92 : .7; }); this.fx.push({ k: 'nuke', i: q.i, t: this.t }); } a.shock = 26; a.stab = Math.max(0, a.stab - 22);
    this.say(`${b.name} fires nuclear weapons at ${hit.map(q => q.name).join(', ')}.`, 'bad', b.i, hit[0].i); }
  fall() { // who gives up: most people lost, or the capital and the armies gone with the enemy in the country
    const { N, K } = this.map, { c, own, ctl, took } = this;
    for (const b of c) if (b.alive) {
      if (!b.ownCells) { b.alive = false; b.fallen = false; b.lord = -1; this.gone(b.i); this.halt(b.i); for (const x of c) if (x.lord === b.i) x.lord = -1; for (let a = 0; a < K; a++) { this.end(a, b.i); this.ally[a * K + b.i] = this.ally[b.i * K + a] = this.sanc[a * K + b.i] = this.sanc[b.i * K + a] = 0; }
        for (let i = 0; i < N; i++) if (ctl[i] === b.i) { ctl[i] = own[i]; this.dirty = true; } if (!this.saga || !this.saga.beat[b.i]) this.say(`${b.name} is gone from the map.`, 'war', b.i); continue; }
      if (b.fallen || !b.enemies.length) continue;
      const lost = this.saga ? this.homeLoss(b.i) : b.lostPop / Math.max(.05, b.ownPop), cl = ctl[this.home0(b.i)] !== b.i; if (lost < .1 && !cl) continue; if (b.i === this.me && this.grade.mercy && this.opt.mode !== 'siege' && (cl || lost > this.grade.mercy)) { this.spare(); continue; } let top = -1, tv = 0, foe = 0;
      for (const e of b.enemies) { const v = took[e * K + b.i]; if (v > tv) { tv = v; top = e; } for (const x of this.host[e]) if (!x.f && !x.gone && x.s < 0 && (own[x.i] === b.i || this.touch[e * K + b.i] && this.nearFoe(x))) foe += x.P * x.e; }
      if (top < 0) continue; if (b.nukes > 0 && !b.nuked && lost > .3) this.strike(b, c[top]);
      const left = this.field(b.i); if (left > .5 && this.t - (b.risen ?? -99) < 70 || this.saga && lost < .97 && this.stands(b, top, lost)) continue; if (!(lost > .78 || top === this.me && lost > this.grade.give && left < foe * 1.2 || cl && lost > .55 && left < foe * .5 || cl && lost > .12 && left < foe * .14 || lost > .5 && left < foe * .08)) continue;
      if (this.saga && this.verdict(b, top)) continue; // it signs a treaty, or its government goes on overseas
      if (b.enemies.includes(this.me)) { this.stat.won++; this.stat.by = this.stat.by.filter(x => x !== b.i); if (top === this.me) this.stat.beat++; } b.fallen = true; this.gone(b.i); b.nukes = 0; b.lord = -1; b.plan = null; for (const x of c) if (x.lord === b.i) x.lord = -1;
      if (this.me < 0 || this.mine(top) || b.enemies.includes(this.me)) { const i = this.home0(b.i), q = this.cityAt(i) || { x: this.map.X[i], y: this.map.Y[i] }; this.fx.push({ k: 'yield', x: q.x, y: q.y, a: top, d: -1, t: this.t }); } this.yield(b.i, top);
      for (const e of [...b.enemies]) this.end(e, b.i);
      if (!this.saga) { const { touch, war } = this, l = c.filter(x => x.i !== this.me && war[x.i * K + top] && this.ally[x.i * K + b.i] && !touch[x.i * K + top] && !took[x.i * K + top] && !took[top * K + x.i]); for (const x of l) { this.end(x.i, top); this.recall(x.i, top); } if (l.length && this.mine(top, ...l.map(x => x.i))) { const n = l.length, w = l.sort((x, y) => y.gdp - x.gdp)[0].name; this.say(`${n > 1 ? `${w} and ${n - 1} other${n > 2 ? 's' : ''} leave` : w + ' leaves'} the war after ${b.name} fell.`, 'good', l[0].i); } } // who only came to help goes home
      { const w = c[top], v = clamp(b.gdp / Math.max(1, w.gdp), 0, .25); w.weary *= .6 - v; w.stab = Math.min(100, w.stab + 2 + 12 * v); } // a victory makes up for much of what the war cost in patience
      if (top === this.me) { const v = b.gdp * .1, n = b.ownPop; c[top].cash += v; // a won war pays at once, and the player reads what it brought
        this.say(`${b.name} surrenders to you. You take ${n < 1 ? Math.max(1, Math.round(n * 10)) * 100 + ',000' : Math.round(n) + ' million'} people and ${v < .95 ? '$' + Math.max(1, Math.round(v * 10)) * 100 + ' million' : v < 1000 ? '$' + Math.round(v) + ' billion' : '$' + (v / 1000).toFixed(1) + ' trillion'} from its treasury.`, 'good', b.i, this.home0(b.i)); }
      else this.say(`${b.name} surrenders to ${c[top].name}.`, 'war', b.i, this.home0(b.i));
    }
  }
  spare() { // on Easy nobody is wiped out: whoever is winning against the player goes home
    const m = this.c[this.me], K = this.map.K, l = m.enemies.filter(e => this.took[e * K + m.i] > 0 || this.score(e, m.i) > 0); if (!l.length) return; l.sort((a, b) => this.took[b * K + m.i] - this.took[a * K + m.i]); const n = l.length;
    this.say(`${this.c[l[0]].name}${n > 1 ? ` and ${n - 1} other${n > 2 ? 's' : ''} have` : ' has'} made ${n > 1 ? 'their' : 'its'} point and ${n > 1 ? 'go' : 'goes'} home. The old border is back.`, 'good', l[0], this.home0(m.i)); for (const e of l) if (this.war[e * K + m.i]) this.peace(e, m.i, false); }
  drift() { const { rel, base } = this, n = rel.length; for (let i = 0; i < n; i++) { const d = base[i] - rel[i]; if (!this.war[i] && d) rel[i] += clamp(d, -4, 4) * 3 / YEAR + d * .06 * 3 / YEAR; } }

  // ---- disasters, riots and recessions ----
  happen() {
    const { map, c, R, me } = this, e = this.rules.events, year = this.t / YEAR, calm = !CLOCK.era; // in 1939 no recession, and no news about coups
    if (this.dip) { this.slump += (this.dip.to - this.slump) * .04; if (this.t >= this.dip.end) { this.dip = null; this.say('The world economy starts to recover.', 'good'); } }
    else { this.slump = this.slump < .01 ? 0 : this.slump * .975; if (calm && year > 2 && !this.slump && R() < e / (12 * YEAR)) { this.dip = { to: .45 + R() * .55, end: this.t + Math.round(YEAR * (.8 + R())) }; this.say(this.dip.to > .75 ? 'A deep recession hits the whole world.' : 'The world economy slides into recession.', 'bad'); } }
    if (calm && year > .6 && R() < e * 1.5 / YEAR) this.stir();
    if (year < .4 || R() > e * 3.2 * CLOCK.slow / YEAR) return;
    let i = 0, bv = -1; for (let n = 0; n < 6; n++) { const j = R() * map.N | 0, v = Math.sqrt(this.pop[j]) * R(); if (v > bv) { bv = v; i = j; } }
    if (me >= 0 && R() < .12) { for (let n = 0; n < 40 && this.ctl[i] !== me; n++) i = R() * map.N | 0; }
    const k = this.ctl[i], a = c[k], l = EVENTS.filter(x => (!x.on || x.on(map, i, map.C[map.home[i]].iso)) && (!x.sour || a.stab < 58)); let w = R() * sum(l.map(x => x.w)), ev = l[0]; for (const x of l) { w -= x.w; if (w <= 0) { ev = x; break; } }
    const f = .6 + R() * .9; let hurt = 0; this.around(i, ev.r, (j, r) => { if (this.ctl[j] !== k) return; const q = ev.g * f / (1 + r * .6); hurt += this.gdp[j] * q; this.gdp[j] *= 1 - q; this.pop[j] *= 1 - ev.p * f / (1 + r); });
    if (ev.sour) a.stab = Math.max(0, a.stab - 5); this.fx.push({ k: 'rise', i, t: this.t }); const where = this.near(i, k), h = map.C[map.home[i]], land = CLOCK.era && h.kind !== 's' ? h.label || h.name : map.home[i] !== k ? h.name : k === me ? '' : a.name, text = `${ev.k === 'storm' ? storm(map, i) : ev.n} ${where}${land && land !== where ? ', ' + land : ''}.`;
    if (k === me) { this.say(text, 'bad', k, i); if (hurt > a.gdp * .0008 && !this.asks.some(q => q.kind === 'relief')) this.asks.push({ kind: 'relief', from: k, at: i, r: ev.r, k, ev: ev.k, share: ev.g * f, cost: Math.max(hurt * .45, .01 * CLOCK.loud), text, end: this.t + 45 }); }
    else if (a.gdp > 1500 * CLOCK.loud || me < 0 && a.gdp > 400 * CLOCK.loud) this.say(text, '', k, i);
    if (k !== me && me >= 0 && !a.fallen && R() < .3 && !this.war[k * map.K + me] && this.rel[k * map.K + me] > -40 && !this.asks.some(q => q.kind === 'relief')) this.asks.push({ kind: 'relief', from: k, at: i, r: ev.r, k, ev: ev.k, share: ev.g * f, cost: clamp(hurt * .3, .005 * CLOCK.loud, c[me].gdp * .002), text, end: this.t + 40 });
  }
  stir() { // politics inside other countries, which changes how they look at the rest
    const { map, c, R, rel, base, me } = this, K = map.K, l = c.filter(x => x.alive && !x.fallen && x.i !== me && x.lord < 0 && !x.enemies.length && x.gdp > 8 * CLOCK.loud); if (!l.length) return; let a = null, v = 0; for (const x of l) { const w = R() * Math.sqrt(x.gdp) * (x.stab < 52 ? 6 : 1); if (w > v) { v = w; a = x; } }
    const L = CLOCK.loud, big = a.gdp > 250 * L || me >= 0 && this.touch[a.i * K + me] || me < 0 && a.gdp > 60 * L, turn = (b, d) => { for (const m of [a.i * K + b, b * K + a.i]) { rel[m] = clamp(rel[m] + d, -100, 100); base[m] = clamp(base[m] + d * .6, -95, 90); } };
    if (a.stab < 52 && this.opt.mode !== 'golden' && R() < .6) { const free = a.gov === 'strongman'; a.gov = free ? 'democracy' : 'strongman'; a.stab = clamp(a.stab + (free ? 6 : -4), 0, 100); for (const b of c) if (b.i !== a.i && b.alive && (this.touch[a.i * K + b.i] || b.i === me || b.gdp > 1500 * L)) turn(b.i, b.gov === a.gov ? 7 : -9); this.say(free ? `Protests bring down the ruler of ${a.name}. It becomes a democracy.` : `The army takes power in ${a.name}.`, '', a.i, this.home0(a.i)); return; }
    let b = -1; v = 0; for (const x of c) if (x.i !== a.i && x.alive && !x.fallen && !this.war[a.i * K + x.i] && x.lord !== a.i) { const w = R() * Math.sqrt(x.gdp) * (this.touch[a.i * K + x.i] ? 3 : 1) * (x.i === me ? 2.5 : 1); if (w > v) { v = w; b = x.i; } } if (b < 0) return;
    const r = rel[a.i * K + b], up = R() < (this.ally[a.i * K + b] ? .75 : r > 40 ? .35 : r < -40 ? .65 : .5); turn(b, (up ? 1 : -1) * (9 + 9 * R())); if (big || b === me) this.say(up ? `The new government of ${a.name} wants closer ties with ${b === me ? 'you' : c[b].name}.` : `The new government of ${a.name} turns away from ${b === me ? 'you' : c[b].name}.`, b === me ? up ? 'good' : 'bad' : '', a.i, this.home0(a.i)); }
  near(i, k) { let b = null, bd = 1e12; const { X, Y, W } = this.map; for (const q of this.map.cities) if (this.ctl[q.i] === k) { let dx = Math.abs(q.x - X[i]); if (dx > W / 2) dx = W - dx; const d = dx * dx + (q.y - Y[i]) ** 2; if (d < bd) { bd = d; b = q; } } return b ? b.n : this.c[k].name; }

  // ---- goals ----
  // how far the player is: v 0..1, text a sentence, pill a few words for the map, left years
  goal() { const m = this.me >= 0 ? this.c[this.me] : null, y = this.mode.years, left = y ? Math.max(0, y - this.t / YEAR) * CLOCK.slow : 0, n = Math.ceil(left - 1e-6), yrs = left > 1 ? `${n} years left` : left > 0 ? `${Math.max(1, Math.ceil(left * 12))} ${left > 1 / 12 ? 'months' : 'month'} left` : 'Time is up'; if (!m || this.over === 'on') return null;
    switch (this.opt.mode) {
      case 'blitz': { const l = this.c.filter(c => c.gain > 0).sort((a, b) => b.gain - a.gain), r = l.indexOf(m) + 1, top = l[0]; return { v: top && m.gain > 0 ? clamp(m.gain / Math.max(top === m && l[1] ? l[1].gain * 1.2 : top.gain, 1e-9), 0, 1) : 0, text: r ? `Number ${r} in land taken` : 'No land taken yet', pill: r ? `Number ${r} in land taken` : 'Take land to score', tag: r ? '#' + r : 'No land', sub: yrs, left, mine: m.gain, top: top && { n: top.name, v: top.gain, me: top === m, next: l[1] ? l[1].gain : 0 } }; }
      case 'siege': { const w = this.gather().length, k = m.enemies.length, N = this.stat.waves, next = (50 - this.t % 110 + 110) % 110 || 110, mon = Math.max(1, Math.round(next / CLOCK.month)), soon = `in ${mon} ${mon > 1 ? 'months' : 'month'}`, now = w ? `Wave ${N} is gathering` : k ? `${N ? `Wave ${N}: ` : ''}${k} ${k > 1 ? 'attackers' : 'attacker'}` : `Wave ${N + 1} ${soon}`; return { v: 1 - left / y / CLOCK.slow, text: `${now}. Survive ${left > 1 ? n + ' more years' : 'the last months'}`, pill: now, tag: `Wave ${w + k ? N || 1 : N + 1}`, hot: w + k > 0, sub: yrs, left }; }
      case 'golden': return { v: clamp(m.gdp / this.target, 0, 1), aim: this.target, text: 'Reach', pill: `${Math.floor(m.gdp / this.target * 100)}% of the target`, tag: `${Math.floor(m.gdp / this.target * 100)}%`, sub: yrs, left };
      default: { const win = this.want(), p = this.sway() / this.world * 100, w = Math.round(win * 100) + '% wins'; return { v: clamp(p / 100 / win, 0, 1), text: `${p.toFixed(1)}% of the world economy, ${w}`, pill: `${p < 10 ? p.toFixed(1) : Math.floor(p)}% of the world`, tag: `${p < 10 ? p.toFixed(1) : Math.floor(p)}%`, sub: w, left: 0 }; } } }
  gather() { const l = []; if (this.opt.mode === 'siege' && this.me >= 0) for (const x of this.c) if (x.alive && !x.fallen && x.plan && x.plan.sure && x.plan.b === this.me && !this.war[x.i * this.map.K + this.me]) l.push(x.i); return l; } // under siege: who gathers for the next attack
  want(k = this.me, v = this.opt.level ?? 1) { // the share of the world economy that wins. A third on Easy, but half for a giant that already starts with a fifth of it: the United States would have won after two years. giant: 0 in games begun before that
    const w = graded(v).win; return w < .5 && this.opt.giant && k >= 0 && (this.map.C[k].all || this.map.C[k]).gdp > .2 * sum(this.map.C.map(c => c.gdp)) ? .5 : w; }
  judge() {
    if (this.me < 0 || this.over === 'won' || this.over === 'lost') return; const m = this.c[this.me], y = this.mode.years, end = y && this.t >= y * YEAR; if (!m.alive || m.fallen) { this.over = 'lost'; return; } if (this.over) return;
    switch (this.opt.mode) { case 'blitz': if (end) this.over = m.gain > 0 && this.c.every(c => c === m || c.gain < m.gain) ? 'won' : 'lost'; break; case 'siege': if (end) this.over = 'won'; break;
      case 'golden': if (m.gdp >= this.target) this.over = 'won'; else if (end) this.over = 'lost'; break; default: if (this.sway() > this.world * this.want()) this.over = 'won'; } }
  harder(v) { // the player changes the level in the middle of a game
    const was = this.grade; this.opt.level = v; this.grade = graded(v); if (this.me < 0) return; const g0 = (this.map.C[this.me].all || this.map.C[this.me]).gdp; if (this.target > g0) this.target = g0 * (this.target / g0) ** (this.grade.goal / was.goal); for (const a of this.host[this.me]) this.arm(a); }
  wave() { // under siege: enough neighbours gather and attack together to be a real threat
    const me = this.me, K = this.map.K, y = this.t / YEAR, l = this.c.filter(x => x.alive && !x.fallen && x.i !== me && !x.enemies.length && !x.plan && this.reach(x.i, me)).sort((a, b) => this.touch[b.i * K + me] - this.touch[a.i * K + me] || this.R() - .5), mine = this.field(me) / this.grade.might; let s = sum(this.c.filter(x => x.enemies.includes(me) || x.plan?.b === me).map(x => this.field(x.i))); const want = mine * (.45 + .055 * y) * this.grade.wave, max = mine * (.4 + .05 * y) * this.grade.wave;
    const w = []; for (const x of l) { const p = this.field(x.i); if (s >= want) break; if (p > max || p < mine * .03) continue; x.plan = { b: me, t: this.t, sure: 1 }; s += p; w.push(x); }
    if (!w.length && s < want * .3) { const x = l.filter(x => this.field(x.i) >= mine * .03).sort((a, b) => this.field(a.i) - this.field(b.i))[0]; if (x) { x.plan = { b: me, t: this.t, sure: 1 }; w.push(x); } } // a small army or an island: the weakest of those who can come
    if (w.length) { const n = w.map(x => x.name); this.stat.waves++; this.say(`Wave ${this.stat.waves}: ${n.length > 3 ? n.slice(0, 2).join(', ') + ` and ${n.length - 2} more gather` : n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] + ' gather' : n[0] + ' gathers'} at your border.`, 'bad', w[0].i, this.home0(w[0].i)); } }

  // ---- the other countries decide ----
  think() { // every country decides four times a year, a few of them each tick
    const { c, R, opt } = this, blitz = opt.mode === 'blitz', hard = this.grade.fire * (blitz ? 1.7 : opt.mode === 'blocs' ? 1.5 : 1), pw = this.pw || c.map(a => this.P(a.i));
    for (const a of c) if (a.alive && !a.fallen && a.i !== this.me && (a.i + this.t) % 30 === 0) { this.arms(a, pw, hard); if (a.enemies.length) this.talks(a); if (opt.mode !== 'golden') this.scheme(a, pw, hard, blitz); this.court(a, blitz); } }
  arms(a, pw, hard) { // how much of the economy goes to the army
    const { K } = this.map, atWar = a.enemies.length > 0; let fear = 0; for (let b = 0; b < K; b++) if (this.touch[a.i * K + b] && !this.ally[a.i * K + b]) fear = Math.max(fear, Math.min(3, pw[b] / (pw[a.i] + .01)) * clamp((-10 - this.rel[a.i * K + b]) / 40, 0, 1.2) * (this.c[b].aggr || this.t - this.c[b].lastWar < 3 * YEAR && this.c[b].gain > 0 ? 1.4 : 1)); // a strong neighbour it dislikes, worse if he has been taking land
    if (CLOCK.era) this.mobilize(a, pw, fear); else a.mil += (clamp(atWar ? Math.max(.03, a.mil0 * 1.4) + .012 * Math.min(2, fear) : a.mil0 * (1 + .3 * Math.min(2, fear)) + .012 * Math.max(0, fear - .8) * hard + (hard - 1) * .002 + (this.grade.fire - 1) * .005, .004, Math.max(.14, a.mil0 * 1.2)) - a.mil) * .5;
    a.draft = atWar && (a.lostPop > .02 * a.ownPop || CLOCK.era && a.mil > .35) ? 2 : atWar || a.u[0] > a.pop * 12 ? 1 : 0;
    const free = (a.mil * a.gdp + (this.income?.(a.i) || 0) * .5 - this.upkeep(a)) * .25 * (this.me >= 0 && this.war[a.i * K + this.me] ? CLOCK.era ? Math.min(1, .55 + .45 * this.opt.level) : .7 : 1); if (free > 0) this.stock(a, free); else this.lose(a, Math.min(.03, -free / Math.max(1e-6, this.upkeep(a)) * .5));
    for (let n = 0; n < NT; n++) this.refit(a, n, .02, a.lv[n]); // slow upgrades
    a.occ += ((a.occPop > 0 || a.loose > 0 ? clamp(.02 + a.ext * .08, .02, .06) : 0) - a.occ) * .6; }
  talks(a) { // end a war that is won, lost or stuck
    const { K } = this.map, T = this.tide ??= new Map(); for (const b of [...a.enemies]) { if (!this.war[a.i * K + b] || this.saga && this.bound(a.i, b)) continue; const id = a.i < b ? a.i * K + b : b * K + a.i, v = (this.took[a.i * K + b] / (this.c[b].ownPop + .05) - this.took[b * K + a.i] / (a.ownPop + .05)) * (a.i < b ? 1 : -1), w = T.get(id); if (!w || Math.abs(v - w.v) > .02) T.set(id, { v, t: this.t }); // when the front last moved
      const yrs = (this.t - this.war[a.i * K + b]) / YEAR;
      if (b === this.me) { if (yrs > .4 && this.t - (a.nope ?? -999) > .8 * YEAR && this.R() < .4 && !this.asks.some(q => q.kind === 'peace' && q.from === a.i)) { const keep = this.wouldPeace(a.i, b, true); if (keep || (!this.grade.mercy || this.score(a.i, b) > -.1) && this.wouldPeace(a.i, b, false)) this.asks.push({ kind: 'peace', from: a.i, keep, end: this.t + 50 }); } }
      else if (yrs > .4) { if (this.wouldPeace(a.i, b, false) && this.wouldPeace(b, a.i, false)) this.peace(a.i, b, false); else if (this.wouldPeace(a.i, b, true) && this.wouldPeace(b, a.i, true)) this.peace(a.i, b, true); } } }
  scheme(a, pw, hard, blitz) { // wars: gather first, then attack. fixed: until the summer of 1945 the others follow the course of history (story.js). Only when the player starts a war of his own (wild) they join against him
    const { K } = this.map, { c, R, rel, ally, touch, opt } = this, S = CLOCK.slow, fixed = !!this.saga && this.saga.live && this.t < CLOCK.calm, atWar = a.enemies.length > 0, need = (opt.mode === 'equal' ? 1.05 : opt.mode === 'blocs' ? 1.25 : 1.45) - .35 * a.bold - .22 * (this.grade.fire - 1), ships = k => { let v = 0; for (const f of this.host[k]) if (f.f && !f.gone) v += f.P * f.e; return v; };
    if (a.plan && a.plan.tale) return; // gathers for a day that story.js knows
    if (a.plan) { const p = a.plan, b = c[p.b], late = this.t - p.t; if (!b.alive || b.fallen || ally[a.i * K + p.b] || this.war[a.i * K + p.b] || atWar && !p.sure || !p.sure && this.odds(a.i, p.b).r < need * .8 || late > 150 || !p.sure && opt.mode === 'conquest' && rel[a.i * K + p.b] > -15) a.plan = null; else if (late > (blitz ? 8 : 26) && (p.sure || late > 80 || this.massed(a.i, p.b) > .5)) { a.plan = null; (a.want ??= {})[p.b] = p.want ?? 1; this.invade(a.i, p.b); if (p.sure) a.aggr = 1; } return; }
    // join against an aggressor it dislikes
    if (!atWar && a.stab > 50 && R() < .07 * hard * S && this.t > 90 && !blitz) for (const b of c) if (b.aggr && b.enemies.length && (!fixed || b.i === this.me && b.wild) && rel[a.i * K + b.i] < -42 && !ally[a.i * K + b.i] && !(b.nukes && (!a.nukes || a.bold < .75)) && (b.i !== this.me || opt.mode !== 'siege' && R() < this.grade.eye)) {
      let s = pw[a.i]; for (const e of b.enemies) s += pw[e]; if (s > pw[b.i] * .9 && pw[a.i] > pw[b.i] * .06 && this.reach(a.i, b.i)) { this.enter(a.i, b.i, b.enemies[0]); return; } }
    if (fixed || atWar || a.lord >= 0 || a.stab < 56 || a.ext > .25 || this.t < (blitz ? 6 : 40) || this.t - a.lastWar < YEAR * (blitz ? .4 : 1.5) || R() > (.03 + .13 * a.bold) * hard * S) return;
    let best = -1, bv = 0; const dare = blitz || opt.mode === 'blocs' || R() < Math.min(.12, .012 * this.years()), /* few dare to attack a friend of a nuclear power, and nobody at the start */ far = a.u[5] >= 1 && R() < .5 ? c.filter(b => b.alive && !b.fallen && b.i !== a.i && !touch[a.i * K + b.i] && !ally[a.i * K + b.i] && rel[a.i * K + b.i] < -18 && this.km(this.home0(a.i), this.home0(b.i)) < 5000) : [], over = far.length ? far[R() * far.length | 0].i : -1; for (const b of c) { if (!b.alive || b.fallen || b.i === a.i || ally[a.i * K + b.i]) continue; const t = touch[a.i * K + b.i], r = rel[a.i * K + b.i]; if (r > (blitz ? 30 : opt.mode === 'equal' || opt.mode === 'blocs' ? -4 - 14 * (1 - a.bold) : -20 - 12 * (1 - a.bold) - (a.gov === 'democracy' && b.gov === 'democracy' ? 14 : 0))) continue; // only against a country it has a quarrel with, and democracies hardly ever fight each other
      if (!blitz && a.ownPop < .22 * b.ownPop && this.base[a.i * K + b.i] > -40) continue; // dwarfs leave giants alone
      if (!t && (b.i !== over || ships(a.i) < 1.1 * ships(b.i))) continue; // sometimes it looks at one country across the sea
      if (b.i === this.me && (this.t < 170 / Math.min(1, this.grade.eye) && !blitz || opt.mode === 'siege' || R() >= this.grade.eye)) continue; // time to settle in, and on the lower levels they often look elsewhere
      if (b.nukes && !blitz && (!a.nukes || a.bold < .75 || R() < .6)) continue; // nuclear weapons keep most attackers away, those of a friend too
      if (!dare && !(b.i === this.me && R() < .3 * (this.grade.fire - 1)) && c.some(x => x.nukes && x.alive && !x.fallen && ally[b.i * K + x.i] && !ally[a.i * K + x.i])) continue;
      if (!t && !blitz && (r > -18 || a.gdp < .03 * this.world && this.km(this.home0(a.i), this.home0(b.i)) > 5000) || this.canInvade(a.i, b.i)) continue; const v = (b.gdp + b.pop * .4) * (-r + 40) * (t ? 1 : .4) * (b.i === this.me ? Math.max(1, this.grade.eye) : 1) * R(); if (v > bv && this.odds(a.i, b.i).r > need) { bv = v; best = b.i; } }
    if (best >= 0) { const b = c[best], tiny = b.ownPop < .2 * a.ownPop; a.plan = { b: best, t: this.t, want: blitz || R() < (tiny ? .7 : .2 + .4 * a.bold) ? 1 : .12 + .4 * R() }; if (best === this.me) { const m = c[this.me]; if (!blitz && opt.mode === 'conquest' && this.t - (a.asked ?? -999) > 5 * YEAR && !this.asks.some(q => q.kind === 'demand') && R() < .65) { a.asked = this.t; this.asks.push({ kind: 'demand', from: a.i, cost: m.gdp * .006, want: a.plan.want, end: this.t + 45 }); a.plan = null; } else this.say(`${a.name} is moving armies to your border.`, 'bad', a.i, this.home0(a.i)); } } }
  court(a, blitz) { // seek or drop friends
    const { K } = this.map, { c, R, rel, ally } = this, S = CLOCK.slow, free = !(this.saga && this.saga.live && this.t < CLOCK.calm), near = b => this.touch[a.i * K + b.i] || a.gdp + b.gdp > .03 * this.world || this.km(this.home0(a.i), this.home0(b.i)) < 3500; // small countries look for friends nearby
    for (const id in this.pacts) { const p = id / K | 0, q = id % K, w = this.pacts[id]; if (p !== a.i && q !== a.i) continue; const o = p === a.i ? q : p; if (!ally[id]) delete this.pacts[id]; else if (rel[a.i * K + w] > 0 || c[w].fallen || !c[w].alive) { delete this.pacts[id]; ally[a.i * K + o] = ally[o * K + a.i] = 0; if (w === this.me) this.say(`${a.name} leaves its pact with ${c[o].name}: it no longer fears you.`, 'good', a.i); } } // who gets on with the one it feared needs no pact any more
    if (free && !blitz && this.opt.mode !== 'siege' && R() < .15 * S) { let g = -1, v = 1.6; for (const b of c) if (b.alive && !b.fallen && b.gain > 0 && this.touch[a.i * K + b.i] && !ally[a.i * K + b.i] && rel[a.i * K + b.i] < -12) { const p = this.field(b.i) / (this.field(a.i) + 1) * (b.i === this.me ? this.grade.eye : 1); if (p > v) { v = p; g = b.i; } } // neighbours of a growing power stand together
      if (g >= 0) { let m = null; for (const b of c) if (b.i !== a.i && b.i !== g && b.i !== this.me && b.alive && !b.fallen && b.lord < 0 && !ally[a.i * K + b.i] && !ally[b.i * K + g] && (this.touch[b.i * K + g] || this.touch[b.i * K + a.i]) && rel[b.i * K + g] < 0 && rel[a.i * K + b.i] > -8 && this.friends(b.i) < 7 && this.friends(a.i) < 7 && (!m || b.gdp > m.gdp) && near(b)) m = b; if (m) { ally[a.i * K + m.i] = ally[m.i * K + a.i] = 1; this.pacts[Math.min(a.i, m.i) * K + Math.max(a.i, m.i)] = g; if (g === this.me || a.gdp + m.gdp > 1200 * CLOCK.loud) this.say(`${a.name} and ${m.name} stand together against ${g === this.me ? 'you. Win one of them over to break the pact' : c[g].name}.`, g === this.me ? 'bad' : '', a.i); } } }
    if (free && !blitz && this.opt.mode !== 'siege' && this.opt.mode !== 'golden' && this.t > 60 && a.lord < 0 && !a.enemies.length && R() < S * (.01 + .03 * a.bold) * (this.opt.mode === 'equal' || this.opt.mode === 'blocs' ? 2.5 : 1.3 + Math.min(2.4, .13 * this.years()))) { // an old quarrel over land comes up again, more often as time goes by. Wars often follow
      let b = null, v = 0; const easy = Math.min(18, 1.5 * this.years()), old = this.opt.mode !== 'equal' && this.opt.mode !== 'blocs'; for (const x of c) { const r = rel[a.i * K + x.i]; if (x.i === a.i || !x.alive || x.fallen || !this.touch[a.i * K + x.i] || ally[a.i * K + x.i] || x.lord === a.i || r < -55 || r > 14 + easy || x.nukes && !a.nukes || x.i === this.me && (this.t < 200 || R() >= this.grade.eye) || old && a.ownPop < .3 * x.ownPop && this.base[a.i * K + x.i] > -30) continue; const o = this.odds(a.i, x.i).r, w = (x.gdp + x.pop * .4) * (20 + easy - r) * Math.min(o, 2.5) * R() * (old && a.gov === 'democracy' && x.gov === 'democracy' ? .3 : 1); if (o > .8 && w > v) { v = w; b = x; } }
      if (b) this.quarrel(a, b, 12 + 24 * R()); }
    if (free && !blitz && this.t > 90 && a.lord < 0 && !a.enemies.length && R() < .01 * S) { let b = null, v = 0; for (const x of c) { const r = rel[a.i * K + x.i], w = R() * Math.sqrt(Math.min(x.gdp, 6 * a.gdp)) * (r < -15 ? 1.6 : 1); if (x.i !== a.i && x.i !== this.me && x.alive && !x.fallen && !x.enemies.length && r > -60 && r < 25 && (this.touch[a.i * K + x.i] || Math.min(a.gdp, x.gdp) > .012 * this.world) && w > v) { v = w; b = x; } } if (b) this.settle1(a, b); }
    if (free && !blitz && R() < .05 * S) { const b = R() * K | 0, B = c[b]; if (b !== a.i && b !== this.me && B.alive && !B.fallen && !B.enemies.length && !ally[a.i * K + b] && rel[a.i * K + b] > 38 && rel[b * K + a.i] > 38 && this.friends(a.i) < 5 && this.friends(b) < 5 && near(B) && this.torn(b, a.i) < 0 && this.torn(a.i, b) < 0) { ally[a.i * K + b] = ally[b * K + a.i] = 1; if (a.gdp + B.gdp > 1200 * CLOCK.loud) this.say(`${a.name} and ${B.name} form an alliance.`, '', a.i); } }
    const me = this.me; if (me >= 0 && !['blitz', 'siege', 'golden'].includes(this.opt.mode) && this.t > 100 && !ally[a.i * K + me] && a.lord < 0 && !a.enemies.length && !c[me].enemies.length && rel[a.i * K + me] > 50 && near(c[me]) && this.torn(a.i, me) < 0 && this.torn(me, a.i) < 0 && this.t - (this.wooed ?? -999) > 2 * YEAR && !this.asks.length && R() < .12 * S) { this.wooed = this.t; this.asks.push({ kind: 'pact', from: a.i, end: this.t + 50 }); }
    for (let b = 0; b < K; b++) { if (ally[a.i * K + b] && rel[a.i * K + b] < -15 && a.lord !== b) { ally[a.i * K + b] = ally[b * K + a.i] = 0; this.base[a.i * K + b] = Math.min(this.base[a.i * K + b], 0); this.base[b * K + a.i] = Math.min(this.base[b * K + a.i], 0); if (b === this.me) this.say(`${a.name} ends its alliance with you.`, 'bad', a.i); else if (a.gdp + c[b].gdp > 4000 * CLOCK.loud) this.say(`${a.name} ends its alliance with ${c[b].name}.`, '', a.i); }
      if (this.sanc[a.i * K + b]) { if (rel[a.i * K + b] > -30) this.sanc[a.i * K + b] = 0; } else if (c[b].alive && rel[a.i * K + b] < -58 && a.gdp > 200 * CLOCK.loud && R() < .2) { this.sanc[a.i * K + b] = 1; if (b === this.me) this.say(`${a.name} puts sanctions on you.`, 'bad', a.i); } } }
  quarrel(a, b, d) { // two neighbours fall out, over something that fits them. A war often follows
    const K = this.map.K, m = a.i * K + b.i, n = b.i * K + a.i, { rel, base } = this, me = b.i === this.me, l = []; if (rel[m] < -5) l.push(['claims land from', 'land', base[m] < -11 ? 5 : 2.5]); l.push(['accuses of spying', 'spying', 1], ['clash', 'the border', 2]); if (this.shares(a.i, b.i)) l.push(['water', 'river water', 2]); if (a.stab < 56) l.push(['rebels', 'rebels', 2]);
    let w = this.R() * sum(l.map(x => x[2])), q = l[0]; for (const x of l) { w -= x[2]; if (w <= 0) { q = x; break; } }
    const A = a.name, B = me ? 'you' : b.name; (this.feud ??= {})[a.i < b.i ? m : n] = [this.t, q[1]];
    rel[m] = clamp(rel[m] - d, -100, 100); rel[n] = clamp(rel[n] - d * .7, -100, 100); base[m] = clamp(base[m] - d * .4, -100, 100); base[n] = clamp(base[n] - d * .3, -100, 100);
    if (me || a.gdp + b.gdp > 700 * CLOCK.loud) this.say(q[0] === 'clash' ? `Border guards of ${A} and ${me ? 'your country' : B} shoot at each other.` : q[0] === 'water' ? `${A} and ${B} quarrel over river water.` : q[0] === 'rebels' ? `${A} says ${B} ${me ? 'are' : 'is'} helping its rebels.` : q[0] === 'claims land from' ? `${A} claims land from ${B}.` : `${A} accuses ${B} of spying.`, me ? 'bad' : '', a.i); }
  shares(a, b) { const { N, nb, off, bank } = this.map; if (bank) for (let i = 0; i < N; i++) if (this.ctl[i] === a) for (let j = off[i]; j < off[i + 1]; j++) if (bank[j] && this.ctl[nb[j]] === b) return true; return false; } // a big river between them
  settle1(a, b) { // and some make up
    const K = this.map.K, m = a.i * K + b.i, n = b.i * K + a.i, { rel, base } = this, bad = rel[m] < -15, d = 10 + 14 * this.R(); for (const x of [m, n]) { rel[x] = clamp(rel[x] + d, -100, 100); base[x] = clamp(base[x] + d * .6, -100, 90); } if (this.feud) delete this.feud[a.i < b.i ? m : n];
    if (a.gdp + b.gdp > 900 * CLOCK.loud && Math.min(a.gdp, b.gdp) > 60 * CLOCK.loud) this.say(bad ? `${a.name} and ${b.name} agree to settle their quarrel.` : `${a.name} and ${b.name} sign a trade deal.`, 'good', a.i); }
  friends(a) { const K = this.map.K; let n = 0; for (let b = 0; b < K; b++) n += this.ally[a * K + b]; return n; }

  // ---- things the player can do; each returns '' or the reason it can't ----
  act(kind, b, arg, more) {
    const K = this.map.K, a = this.me, A = this.c[a]; if (a < 0) return 'You are only watching.';
    const pay = n => A.infl >= n ? (A.infl -= n, true) : false, cash = n => A.cash - n >= -this.loan(A) ? (A.cash -= n, true) : false, B = this.c[b], w = b * K + a, name = B && B.name;
    switch (kind) {
      case 'buy': { const n = b, q = arg, old = more; if (!(q > 0)) return ''; if (n === 5 && !this.shore(a).length) return 'You have no coast for ships.'; if (n === 0) { const m = this.men(A); if (m.now + m.train + q > m.cap) return 'Not enough recruits. Change conscription to raise the limit.'; }
        const cost = q * this.price(A, n, old); const t = this.orderTime(n, q, old); if (!cash(cost)) return 'You cannot borrow that much.';
        this.jobs.push({ k: 'buy', n, q, at: this.rally, lv: old ? Math.max(1, A.lv[n] - 1.3) : A.lv[n], cost, t0: this.t, t1: this.t + t }); return ''; }
      case 'raise': { if (this.ctl[b] !== a) return 'You do not hold this city.'; const f = this.legion(arg, b), y = f.base; if (f.why) return f.why; if (!cash(f.cost)) return 'You cannot borrow that much.'; this.jobs.push({ k: 'army', at: b, u: f.u, lv: f.lv, cost: f.cost, t0: this.t, t1: this.t + f.t, ...(y ? { base: y.n, tb: this.t + y.wait, dig: y.cost } : {}) }); return ''; } // a new army in the cell b. base: the city whose military base is built first, until the tick tb, for dig $B (nothing when another order pays for it)
      case 'drop': { const j = this.jobs[b]; if (!j || j.t1 !== arg) return ''; const n = j.k === 'city' && j.b === CAMP && !this.lvl[j.city][CAMP] ? j.city : j.dig && j.base >= 0 ? j.base : -1, o = n >= 0 && this.jobs.find(x => x !== j && x.base === n); // another army waits for this base
        if (o && j.k === 'city') return 'A new army waits for this base. Cancel the army first.'; if (o) { o.dig = j.dig; o.cost += j.dig; j.cost -= j.dig; j.dig = 0; } A.cash += this.back(j); this.jobs.splice(b, 1); return ''; }
      case 'mod': { const n = b, d = A.lv[n] - A.q[n]; if (d < .15) return 'Already up to date.'; if (this.jobs.some(j => j.k === 'mod' && j.n === n)) return 'Already being upgraded.'; const cost = this.modCost(n); if (!cash(cost)) return 'You cannot borrow that much.'; this.jobs.push({ k: 'mod', n, lv: A.lv[n], cost, t0: this.t, t1: this.t + YEAR }); return ''; }
      case 'cut': this.audit('other'); this.cut(A, b, arg); this.audit('home'); return '';
      case 'build': { const n = b, k = arg; if (this.ctl[this.map.cities[n].i] !== a) return 'You do not hold this city.'; if (this.own[this.map.cities[n].i] !== a) return 'Annex the city first.'; const first = k === CAMP && !this.lvl[n][CAMP]; if (this.lvl[n][k] >= BUILD[k].max) return 'Already at the top level.'; if (this.jobs.some(j => j.k === 'city' && j.city === n)) return 'One project at a time in each city.'; if (first) { const w = this.barrack(this.map.cities[n].i); if (!w.cost) return this.jobs.some(j => j.base === w.n) ? 'This base is already being built for your new army.' : `This base is already being built in ${this.map.cities[w.n].n}.`; } if (!first && this.places && this.places(n).left < 1) return 'This city has no room left. Tear something down first.'; const cost = this.cityCost(n, k); if (!cash(cost)) return 'You cannot borrow that much.'; this.jobs.push({ k: 'city', city: n, b: k, cost, t0: this.t, t1: this.t + (first ? this.dig1() : this.dig0()) }); return ''; } // a first military base takes no room and is ready soon
      case 'study': return arg === 'off' ? this.drop(b) : this.pick(b, arg); // a step of research (tree.js)
      case 'raze': return this.raze(b, arg); // tear a building down (eco.js)
      case 'fill': return this.fillUp(b); case 'focus': return this.head(b); case 'effort': A.effort = b ? 1 : 0; A.hand = 0; return ''; // the war economy of 1939 (story.js)
      case 'draft': if (A.effort) A.hand |= 2; if (A.draft !== b) { A.draft = b; const cap = this.men(A).cap; if (A.u[0] > cap) { this.audit('other'); this.cut(A, 0, A.u[0] - cap); this.audit('home'); } } return '';
      case 'improve': if (this.war[w]) return 'You are at war.'; if (!pay(COST.improve)) return 'Not enough influence.'; this.rel[w] = clamp(this.rel[w] + 18, -100, 100); this.rel[a * K + b] = this.rel[w]; this.base[w] = clamp(this.base[w] + 6, -100, 90); this.say(`Relations with ${name} improve.`, 'good', b); return '';
      case 'ally': if (this.ally[w]) { const was = B.lord === a; B.lord = -1; this.ally[w] = this.ally[a * K + b] = 0; this.rel[w] -= 35; this.say(`${was ? `You set ${name} free.` : `You end the alliance with ${name}.`}`, 'bad', b); return ''; }
        if (this.opt.mode === 'blitz' || this.opt.mode === 'siege') return 'No alliances in this mode.'; if (this.rel[w] < 45) return `${name} needs to like you more first.`; { const x = this.torn(b, a); if (x >= 0) return `${name} will not join a friend of ${this.c[x].name}.`; } if (this.friends(b) && B.enemies.some(e => this.ally[a * K + e])) return `${name} is fighting one of your allies.`; if (!pay(COST.ally)) return 'Not enough influence.'; this.ally[w] = this.ally[a * K + b] = 1; this.say(`${name} is now your ally.`, 'good', b); return '';
      case 'call': { const e = A.enemies.filter(x => !this.war[b * K + x] && !this.ally[b * K + x]).sort((x, y) => this.P(y) - this.P(x))[0]; if (e == null) return 'There is no enemy they can join against.'; if (!pay(COST.call)) return 'Not enough influence.';
        const no = this.refuses(b, e); if (no) { this.rel[w] -= 4; this.say(`${name} stays out of your war: ${no}.`, 'bad', b); return ''; } this.enter(b, e, a); return ''; }
      case 'sanction': if (this.sanc[a * K + b]) { this.sanc[a * K + b] = 0; return ''; } if (this.ally[w]) return 'They are your ally.'; if (!pay(COST.sanction)) return 'Not enough influence.'; this.sanc[a * K + b] = 1; this.rel[w] = clamp(this.rel[w] - 25, -100, 100); this.say(`You put sanctions on ${name}.`, '', b); return '';
      case 'invade': if (this.saga) A.wild = 1; return this.invade(a, b) ? '' : 'You cannot invade them now.';
      case 'peace': if (!this.war[w]) return `You are not at war with ${name}.`; if (this.wouldPeace(b, a, arg)) { this.peace(a, b, arg); return ''; } return arg ? `${name} won't give up that land yet.` : `${name} thinks it can still win.`;
      case 'gov': if (A.gov === b) return ''; this.audit('other'); A.gov = b; this.audit('gov'); A.stab = Math.max(0, A.stab - 18); this.say(b === 'strongman' ? 'Your country now has one strong ruler.' : `Your country becomes a ${GOVS[b].name.toLowerCase()}.`, '', a); return '';
      case 'trade': A.trade = b; return '';
      case 'stance': A.stance = b; return '';
      case 'aid': { if (this.war[w]) return 'You are at war.'; const cost = this.aidCost(b); if (!cash(cost)) return 'You cannot borrow that much.'; const v = clamp(cost / (B.gdp * .004), .15, 1); this.rel[w] = this.rel[a * K + b] = clamp(this.rel[w] + 22 * v, -100, 100); this.base[w] = clamp(this.base[w] + 6 * v, -100, 90); B.stab = Math.min(100, B.stab + 2 * v); this.say(`You send money to ${name}.`, 'good', b); return ''; }
      case 'rebels': { const R = this.bribe(); if (this.t - (A.rebT ?? -999) < R.gap) return `Your agents need ${['a month', 'two months', 'three months', 'half a year'][(R.gap < YEAR / 2 ? 0 : 1) + (CLOCK.slow < 1 ? 0 : 2)]} between operations.`; if (!pay(R.cost)) return 'Not enough influence.'; A.rebT = this.t; B.stab = Math.max(0, B.stab - 16); const had = this.log.length; if (B.occPop + B.loose > .05 && this.R() < .6) this.rise(B); else this.say(`Unrest grows in ${name}.`, '', b);
        if (this.R() < .5) { this.rel[w] = this.rel[a * K + b] = clamp(this.rel[w] - 40, -100, 100); this.base[w] = clamp(this.base[w] - 12, -95, 90); this.say(`${name} finds out that you paid the rebels.`, 'bad', b); } return ''; }
      case 'puppet': { if (B.alive && !B.fallen) return 'Their government still stands.'; const { N, home } = this.map; let n = 0; for (let i = 0; i < N; i++) if (home[i] === b && this.ctl[i] === a) n++; if (!n) return 'You hold none of their land.'; if (!pay(COST.puppet)) return 'Not enough influence.'; this.halt(b);
        for (let i = 0; i < N; i++) if (home[i] === b && this.ctl[i] === a) { this.own[i] = this.ctl[i] = b; this.hold[i] = 1; this.calm(i); }
        for (const x of this.c) { this.end(x.i, b); this.ally[x.i * K + b] = this.ally[b * K + x.i] = this.sanc[x.i * K + b] = this.sanc[b * K + x.i] = 0; if (x.i !== a) this.rel[x.i * K + a] = clamp(this.rel[x.i * K + a] + 4, -100, 100); }
        B.alive = true; B.fallen = false; B.lord = a; B.stab = 66; B.gov = A.gov; B.weary = 0; B.cash = 0; B.occ = 0; B.enemies = []; this.gone(b); B.mil = Math.max(B.mil0, .015); B.nukes = 0; this.rel[w] = this.rel[a * K + b] = 85; this.setBase(a, b, 85); this.ally[w] = this.ally[a * K + b] = 1; if (this.own[this.home0(b)] !== b) this.moved(b);
        this.rescan = true; this.tally(); this.arrive(B, 0, B.pop * 1.5 + .5, 3); this.arrive(B, 1, Math.round(B.pop * 2), 3); this.recall(a, b); this.dirty = true; this.say(`${name} becomes your puppet state.`, 'good', b); return ''; }
      case 'capital': { const i = this.map.cities[b].i; if (this.ctl[i] !== a || this.own[i] !== a) return 'Annex the city first.'; if (this.home0(a) === i) return ''; const cost = A.gdp * .01; if (A.infl < COST.capital) return 'Not enough influence.'; if (!cash(cost)) return 'You cannot borrow that much.'; pay(COST.capital); this.caps[a] = i; this.lvl[b][CAMP] ||= 1; this.pitch(); A.stab = Math.max(0, A.stab - 4); this.dirty = true; this.say(`${this.map.cities[b].n} is your new capital.`, 'good', a, i); return ''; }
      case 'free': { const { N, home } = this.map; let n = 0; for (let i = 0; i < N; i++) if (this.ctl[i] === a && this.own[i] === b && home[i] === b) { this.ctl[i] = b; this.hold[i] = 1; this.calm(i); n++; } if (!n) return 'You hold none of their land.'; this.halt(b); B.fallen = false; B.alive = true; this.arrive(B, 0, B.pop * 1.2 + .5, 3); this.recall(a, b); B.stab = 65; this.dirty = true; this.rel[w] = clamp(this.rel[w] + 60, -100, 40); for (const x of this.c) this.rel[x.i * K + a] = clamp(this.rel[x.i * K + a] + 5, -100, 100); this.say(`You withdraw from ${name}.`, 'good', b); return ''; }
    }
    return '';
  }
  torn(b, a) { // the strongest ally of a that b cannot stand: nobody joins the friends of its enemies
    const K = this.map.K; let n = -1, v = 0; for (const x of this.c) if (x.alive && !x.fallen && x.i !== b && this.ally[a * K + x.i] && this.rel[b * K + x.i] < -25) { const p = this.P(x.i); if (p > v && p > .15 * this.P(a)) { v = p; n = x.i; } } return n; }
  refuses(b, e) { // why an ally would not join your war against e, or ''
    const a = this.me, K = this.map.K, no = [[this.c[a].aggr ? 25 : 0, 'you attacked first'], [clamp(this.P(e) / (this.P(a) + this.P(b)) * 30, 0, 45), `${this.c[e].name} is too strong`], [Math.max(0, this.rel[b * K + e]) * .6, `it likes ${this.c[e].name}`]].sort((x, y) => y[0] - x[0]); return this.rel[b * K + a] - sum(no.map(x => x[0])) < 12 ? no[0][1] : ''; }
  aidCost(b) { const g = this.c[this.me].gdp; return clamp(this.c[b].gdp * .004, g * .0002, g * .004); }
  holdings() { // land you hold that was once someone else's
    const { N, home, heart = home } = this.map, m = this.me, o = new Map(); for (let i = 0; i < N; i++) if (this.ctl[i] === m && home[i] !== m && heart[i] !== m) { let q = o.get(home[i]); if (!q) o.set(home[i], q = { k: home[i], n: 0, pop: 0, gdp: 0, loyal: 0, half: 0 }); const p = this.pop[i]; q.n++; q.pop += p; q.gdp += this.gdp[i]; if (this.own[i] === m) q.loyal += p * this.hold[i]; else q.half += p; }
    const l = [...o.values()]; const A = this.c[m], v = m >= 0 ? (.17 + (A.occ || 0) * 1.6) * this.ease() * GOVS[A.gov].occ : 1; for (const q of l) { q.loyal /= Math.max(1e-6, q.pop); q.half /= Math.max(1e-6, q.pop); q.yrs = q.loyal > .95 ? 0 : CLOCK.slow * ((q.half > .1 ? 1 / Math.max(.05, A.pace || 0) : 0) + Math.max(.08, (.95 - Math.max(.3, q.loyal)) / v)); } return l.sort((a, b) => b.gdp - a.gdp); } // half: the share that is only occupied yet, yrs: about how long until all of it is loyal
  modCost(n) { const A = this.c[this.me]; return A.u[n] * this.price(A, n) * .28 * Math.max(0, A.lv[n] - A.q[n]); }
  answer(q, yes) { this.asks = this.asks.filter(x => x !== q); const K = this.map.K; if (q.kind === 'fate') { this.fate(q, yes); return; }
    if (q.kind === 'relief') { const A = this.c[this.me], own = q.k === this.me, b = this.c[q.k]; if (!yes) { if (own) A.stab = Math.max(0, A.stab - 3); return; }
      A.cash -= q.cost; this.around(q.at, q.r, (j, r) => { if (this.ctl[j] === q.k) this.gdp[j] *= 1 + q.share / (1 + r * .6) * (own ? .75 : .5); }); if (own) A.stab = Math.min(100, A.stab + 3);
      else { const w = q.k * K + this.me; this.rel[w] = this.rel[this.me * K + q.k] = clamp(this.rel[w] + 20, -100, 100); this.base[w] = clamp(this.base[w] + 5, -100, 90); A.infl = Math.min(100, A.infl + 4); this.say(`${b.name} thanks you for the help.`, 'good', q.k); } return; }
    if (q.kind === 'pact') { const w = q.from * K + this.me, v = this.me * K + q.from, n = this.c[q.from].name; if (yes) { this.ally[w] = this.ally[v] = 1; this.say(`${n} is now your ally.`, 'good', q.from); } else this.rel[w] = clamp(this.rel[w] - 6, -100, 100); return; }
    if (q.kind === 'demand') { const a = this.c[q.from], m = this.c[this.me], w = q.from * K + this.me; if (yes) { m.cash -= q.cost; a.cash += q.cost; m.stab = Math.max(0, m.stab - 2); this.rel[w] = Math.max(this.rel[w], -8); this.base[w] = Math.max(this.base[w], -14); a.lastWar = this.t + YEAR; this.say(`You pay ${a.name}. It leaves you alone for a while.`, '', q.from); }
      else { this.rel[w] = clamp(this.rel[w] - 12, -100, 100); if (!this.canInvade(q.from, this.me) && !a.enemies.length) a.plan = { b: this.me, t: this.t, want: q.want ?? .3 }; this.say(`${a.name} is moving armies to your border.`, 'bad', q.from, this.home0(q.from)); } return; }
    if (q.kind === 'peace') { if (!yes) this.c[q.from].nope = this.t; if (yes && this.war[q.from * K + this.me]) this.peace(q.from, this.me, q.keep); }
    else if (yes) { if (this.war[q.from * K + q.vs]) this.enter(this.me, q.vs, q.from); } else { this.rel[q.from * K + this.me] -= 40; this.ally[q.from * K + this.me] = this.ally[this.me * K + q.from] = 0; this.say(`${this.c[q.from].name} ends your alliance because you stayed out.`, 'bad', q.from); } }

  // ---- saving ----
  save() {
    const { map, c } = this, { N, K, home } = map, G = guesses(map), text = (v, guess) => pack(v, guess), whole = a => { const v = new Int32Array(a.length); for (let i = 0; i < v.length; i++) v[i] = Math.round(a[i]); return v; }, war = []; for (let i = 0; i < K * K; i++) if (this.war[i]) war.push(i, this.war[i]);
    const ratio = (a, z) => { const v = new Int32Array(N); for (let i = 0; i < N; i++) v[i] = clamp(Math.round((Math.log(a[i] / Math.max(1e-9, z[i])) + 8) * 4000), 0, 65535); return text(v, G.kin); }, hold = new Int32Array(N); for (let i = 0; i < N; i++) hold[i] = this.hold[i] * 255;
    const base = whole(this.base), own = this.own, keys = new Set(); for (const x of c) for (const k in x) if (x[k] !== undefined) keys.add(k); for (const k of ['parts', 'mood', 'enemies', 'hist']) keys.delete(k); const ck = [...keys], hist = []; for (const x of c) { const l = x.hist.slice(-120); hist.push(l.length); let was = 0; for (const v of l) { const q = Math.round(Math.log(Math.max(1e-6, v)) * 4000); hist.push(q - was); was = q; } }
    return { v: 4, n: N, ...this.saveWar(), ...this.saveSea?.(), opt: this.opt, t: this.t, me: this.me, over: this.over, seed: this.R.s, own: text(own, i => home[i]), ctl: text(this.ctl, i => own[i]), hold: text(hold, G.left), gdp: ratio(this.gdp, map.gdp0), pop: ratio(this.pop, map.pop), base: text(base, G.mirror), rel: text(whole(this.rel), i => base[i]), war, ally: text(this.ally, () => 0), sanc: text(this.sanc, () => 0), log: this.log.slice(0, 40), asks: this.asks, caps: this.caps, jobs: this.jobs, target: this.target, stat: this.stat, slump: this.slump, dip: this.dip, feud: this.feud, pacts: this.pacts, deeds: this.deeds, tide: [...(this.tide || [])], price: this.mart ? this.mart.price.map(v => +v.toFixed(4)) : this.price0,
      diary: this.diary.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === 'm' ? v : v.map(x => +x.toFixed(4))]))), diary0: this.diary0, saga: this.saga || undefined, lvl: this.lvl.map((l, i) => [i, ...l]).filter(l => l.some((v, b) => v && b && b !== CAMP + 1)), bases: this.lvl.map(l => l[CAMP]).join(''), ck, c: c.map(x => ck.map(k => short(x[k]))), hist: text(hist, () => 0), hn: hist.length };
  }
  static old(base, s) { // a game saved by the first version: keep the date, borders, wars and friendships, and give everyone today's armies
    if (!s || s.v !== 1 || s.n !== base.N) return null; const u = t => { const x = atob(t), a = new Uint8Array(x.length); for (let i = 0; i < a.length; i++) a[i] = x.charCodeAt(i); return a; }, K = base.K, n = s.c.length, to = s.c.map(c => base.C.findIndex(q => q.name === c.name)); if (to.includes(-1)) return null;
    const g = new Game(base, { seed: s.seed, me: s.me < 0 ? -1 : to[s.me], level: s.opt.level, alliances: s.opt.alliances, mode: s.me < 0 ? 'watch' : 'conquest', facts: 0 }), rel = new Int8Array(u(s.rel).buffer), war = new Int32Array(u(s.war).buffer), ally = u(s.ally), sanc = u(s.sanc);
    g.own = u(s.own).map(v => to[v]); g.ctl = u(s.ctl).map(v => to[v]); g.hold = Float32Array.from(u(s.hold), v => v / 255);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const x = a * n + b, y = to[a] * K + to[b]; g.rel[y] = rel[x]; g.war[y] = war[x]; g.ally[y] = ally[x]; g.sanc[y] = sanc[x]; }
    s.c.forEach((c, i) => { const a = g.c[to[i]]; a.alive = c.alive; a.fallen = c.fallen; a.stab = c.stab; a.infl = c.infl; a.gov = c.gov; a.trade = c.trade; if (!c.alive || c.fallen) g.gone(a.i); });
    g.t = s.t; g.over = s.over; g.log = s.log.map(l => ({ ...l, who: l.who < 0 ? -1 : to[l.who], at: -1 })); for (const a of g.c) if (a.alive) for (let b = 0; b < K; b++) if (g.war[a.i * K + b]) a.enemies.push(b); g.rescan = true; g.tally(); return g;
  }
  static load(base, s) {
    if (!s || ![2, 3, 4].includes(s.v) || s.n !== base.N) return null; const g = new Game(base, { ...s.opt, facts: s.opt.facts || 0, giant: s.opt.giant || 0 }), map = g.map; if (s.v === 4) s = unpacked(s, map);
    const u = t => { if (typeof t !== 'string') return t; const x = atob(t), a = new Uint8Array(x.length); for (let i = 0; i < a.length; i++) a[i] = x.charCodeAt(i); return a; }, ratio = (t, z) => Float32Array.from(typeof t === 'string' ? new Uint16Array(u(t).buffer) : t, (v, i) => Math.exp(v / 4000 - 8) * Math.max(1e-9, z[i])), signed = t => Float32Array.from(typeof t === 'string' ? new Int8Array(u(t).buffer) : t);
    g.own = Uint8Array.from(u(s.own)); g.ctl = Uint8Array.from(u(s.ctl)); g.hold = Float32Array.from(u(s.hold), v => v / 255); g.gdp = ratio(s.gdp, map.gdp0); g.pop = ratio(s.pop, map.pop);
    g.rel = signed(s.rel); g.base = signed(s.base); g.war.fill(0); for (let i = 0; i < s.war.length; i += 2) g.war[s.war[i]] = s.war[i + 1];
    for (const k of ['ally', 'sanc']) g[k] = Uint8Array.from(u(s[k]));
    g.t = s.t; g.me = s.me; g.over = s.over; g.log = s.log; g.asks = s.asks; g.caps = s.caps || {}; g.R.s = s.seed; g.jobs = s.jobs || []; g.target = s.target ?? g.target; if (s.stat) g.stat = s.stat; else for (const x of g.c) if (g.me >= 0 && g.war[g.me * map.K + x.i]) g.stat.wars++; g.slump = s.slump || 0; g.dip = s.dip || null; g.feud = s.feud || {}; g.pacts = s.pacts || {}; g.deeds = s.deeds || []; g.diary = s.diary || []; g.diary0 = s.diary0 ?? s.t; /* diary0: older saves did not write down why troops left */ g.tide = new Map(s.tide || []); g.price0 = s.price || null; if (s.saga) g.saga = s.saga; const p0 = g.lvl.map(l => l[4]), b0 = g.lvl.map(l => l[CAMP]); g.lvl = map.cities.map((_, i) => [0, 0, 0, 0, p0[i], 0]); for (const [i, ...l] of s.lvl) if (g.lvl[i]) g.lvl[i] = [...(l.length > 4 ? l : [...l, p0[i]]), 0].slice(0, 6);
    g.lvl.forEach((l, i) => { l[CAMP] = s.bases ? +s.bases[i] || 0 : l[CAMP] ? Math.min(3, l[CAMP] + 1) : b0[i]; }); if (!s.bases) for (const j of g.jobs) if (j.k === 'city' && j.b === CAMP) g.lvl[j.city][CAMP] ||= 1; g.pitch(); g.forts(); // before armies were made at bases, the first level already made armies stronger, as the second one does now
    g.rescan = true; s.c.forEach((x, i) => Object.assign(g.c[i], x)); for (const a of g.c) { a.enemies = []; if (a.alive) for (let b = 0; b < map.K; b++) if (g.war[a.i * map.K + b]) a.enemies.push(b); } if (g.me >= 0) for (const e of g.c[g.me].enemies) g.c[e].fell ??= [0, 0]; if (g.recall1) { if (g.me >= 0 && !s.c[g.me].know) g.c[g.me].know = undefined; g.lore.fill(0); g.recall1(); if (g.me >= 0 && !(g.c[g.me].quest || []).length) g.muse(g.c[g.me]); } /* a game from before the tree: the player knows what belongs to his level */ g.tally(); g.loadWar(s); g.loadSea?.(s); g.flows?.(true); g.perks?.(); g.dirty = true; return g;
  }
}
Object.assign(Sim, { CAMP, TODAY, FACTS, CLOCK, today, the, buildMap, charting, Game, GOVS, TRADE, COST, RULES, ORDERS, YEAR, MODES, T, LAB, DRAFT, BUILD, LANDS, clamp, sum, rng, Q, QI, NT, IND, SCI, LOG, ADM, TOPL, START, LEVELS, purpose });
if (typeof module !== 'undefined') module.exports = Sim; else root.Sim = Sim;
})(this);
