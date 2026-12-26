// More about the land: land types, heights, winters, rivers, lakes, names of seas and ranges, and natural resources.
// The facts come from geo.json (made by tools/build-geo.*). Sim.addGeo puts them on the map; the rules for resources and winter are methods of Game.
// Without geo.json the game still runs: no resources, no winter, and the simple land types of world.json.
(function (root) {
'use strict';
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim, { Game, YEAR, CLOCK, clamp } = Sim;

// what a site brings its holder. pay: $B a year for a site of size 3, when the world economy is as big as at the start
const GOODS = {
  oil: { name: 'Oil', pay: 12, text: 'Tanks, aircraft and ships cost less to run' }, gas: { name: 'Gas', pay: 9, text: 'Tanks, aircraft and ships cost less to run' },
  metal: { name: 'Metals', pay: 6, text: 'New equipment costs less' }, rare: { name: 'Rare minerals', pay: 7, text: 'Research runs faster' },
  gold: { name: 'Gold and gems', pay: 7, text: 'Pays well' }, farm: { name: 'Farmland', pay: 4, text: 'The economy grows a little faster' } };
const KINDS = Object.keys(GOODS), SIZE = [0, .28, .58, 1], NEED = { fuel: ['oil', 'gas'], metal: ['metal'], rare: ['rare'], farm: ['farm'] };
const MOST = { fuel: .15, metal: .12, rare: .2, farm: .0025 }; // the full effect, once a country has enough for an economy of its size
Object.assign(Sim, { GOODS, MOST, SIZE });

// ---------- unpacking geo.json ----------
const bytes = s => { const b = atob(s), n = b.length, o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = b.charCodeAt(i); return o; };
function lines(s, counts, z) { // paths as small steps from point to point
  const b = bytes(s); let p = 0; const step = () => { let n = 0, k = 0, v; do { v = b[p++]; n |= (v & 127) << k; k += 7; } while (v & 128); return n & 1 ? -(n + 1 >> 1) : n >> 1; };
  return counts.map(n => { const o = new Float32Array(n * 2); for (let i = 0, x = 0, y = 0; i < n; i++) { x += step(); y += step(); o[2 * i] = x / z; o[2 * i + 1] = y / z; } return o; }); }
function round(p) { // cut every corner once, so rivers look smooth from close up
  const n = p.length / 2; if (n < 3) return p; const o = new Float32Array(n * 4 - 4); let k = 0; const put = (a, b, t) => { o[k++] = p[a * 2] + (p[b * 2] - p[a * 2]) * t; o[k++] = p[a * 2 + 1] + (p[b * 2 + 1] - p[a * 2 + 1]) * t; };
  put(0, 0, 0); put(0, 1, .75); for (let i = 1; i < n - 2; i++) { put(i, i + 1, .25); put(i, i + 1, .75); } put(n - 2, n - 1, .25); put(n - 1, n - 1, 0); return o; }
// People in the big cities in 2025, in millions, where the map's own list is from about 2008, and a few names it spells wrong. Rounded by hand after the UN's city projections, not copied from a table. Only what is shown changes, not the money or the people of the land
const BIG = "JPN Tokyo 37,Ōsaka 18.9=Osaka,Nagoya 9.5,Fukuoka 5.5|USA Dallas 6.7,Houston 6.9,Atlanta 6.2,Phoenix 4.8,Washington DC 5.6|MEX Mexico City 22.8,Guadalajara 5.5,Monterrey 5.2|IND Mumbai 22.1,New Delhi 34.7,Delhi 34.7,Chennai 12.3,Bengaluru 14.4,Hyderabad 11.3,Ahmedabad 9.1,Pune 7.5,Surat 8.6,Jaipur 4.4,Lucknow 4.1,Amaravati 2.4|BRA São Paulo 23,Rio de Janeiro 13.9,Brasília 4.9,Recife 4.3,Curitiba 3.9,Campinas 3.5|CHN Shanghai 30.5,Beijing 22.6,Guangzhou 14.9,Shenzhen 13.5,Wuhan 8.9,Tianjin 14.7,Chongqing 18.2,Chengdu 9.9,Nanjing 10,Xian 8.7=Xi'an,Shenyeng 7.8=Shenyang,Hangzhou 8.5,Harbin 7,Dongguan 7.7,Qingdao 6.1,Zhengzhou 6.2,Jinan 6.1,Changsha 5.1,Kunming 4.9,Dalian 6.2,Ürümqi 5.2|BGD Dhaka 24.7,Chattogram 5.7|PAK Karachi 18.1,Lahore 14.8,Faisalabad 3.9,Rawalpindi 2.5|EGY Cairo 23.1,Alexandria 5.8|PHL Manila 15.2,Davao 2|RUS Moscow 12.7,St.  Petersburg 5.6=St. Petersburg|TUR Istanbul 16.2,Ankara 5.5,İzmir 3.1,Bursa 2.2,Adana 1.9,Gaziantep 1.9,Konya 1.5,Antalya 1.5,Diyarbakır 1.2,Icel 1.1=Mersin,Kayseri 1.2,Eskişehir .8|FRA Paris 11.3|NGA Lagos 17.2,Kano 4.5,Ibadan 4,Abuja 4.2,Port Harcourt 3.8,Benin City 2|IDN Jakarta 11.6|GBR London 9.8|PER Lima 11.5|IRN Tehran 9.8|COD Kinshasa 17.8,Lubumbashi 3,Mbuji-Mayi 3|COL Bogota 11.8=Bogotá,Medellín 4.2|THA Bangkok 11.4|CHL Santiago 7|ESP Madrid 6.8,Barcelona 5.7|VNM Ho Chi Minh City 9.8,Hanoi 5.5|CAN Toronto 6.5,Montréal 4.3,Calgary 1.7|SGP Singapore 6|AGO Luanda 10|IRQ Baghdad 8.1,Mosul 1.9|AUS Sydney 5.2,Melbourne 5.4,Brisbane 2.6,Perth 2.2|SAU Riyadh 7.9,Jeddah 5|MMR Yangon 5.7|CIV Abidjan 6.1|ZAF Johannesburg 6.4,Cape Town 5.1|ITA Rome 4.3|AFG Kabul 4.9|MAR Casablanca 3.9|ETH Addis Ababa 5.9|KEN Nairobi 5.6,Mombasa 1.5|TZA Dar es Salaam 8.6|SEN Dakar 3.5|ISR Tel Aviv 4.4|ARE Dubai 3.8,Abu Dhabi 1.6|GHA Kumasi 3.9,Accra 2.8|UGA Kampala 4.2|ZMB Lusaka 3.5|CMR Yaoundé 4.9,Douala 4.3|MLI Bamako 3.2|BFA Ouagadougou 3.5|MDG Antananarivo 4.2|SOM Mogadishu 2.8|YEM Sanaa 3.4|KWT Kuwait City 3.3|JOR Amman 2.3|UZB Tashkent 2.7|KAZ Almaty 2.1,Astana 1.4|KHM Phnom Penh 2.4|NER Niamey 1.6|TCD N'Djamena 1.7|UKR Kyiv 3|RWA Kigali 1.3|QAT Doha 1.8|MNG Ulaanbaatar 1.7";
// The usual English names, where the map data has a local or an older one. A name with 2 is the second of that name in the country, where the data repeats a big city in the wrong place
const NAMES = "EGY Bur Said=Port Said,El Mansura=Mansoura,El Minya=Minya|CHN Jinxi=Huludao,Jianmen=Jiangmen,Luan=Lu'an,Taian=Tai'an,Huaiyin=Huai'an,Mudangiang=Mudanjiang,Maanshan=Ma'anshan,Shache=Yarkand,Zhaotang=Zhaotong,Yingkow=Yingkou,Xuanzhou=Xuancheng|RUS Rostov=Rostov-on-Don,Saint Petersburg=St. Petersburg|ESP La Coruña=A Coruña|IRQ Irbil=Erbil,As Sulaymaniyah=Sulaymaniyah,Al Hillah=Hillah,An Nasiriyah=Nasiriyah,Ad Diwaniyah=Diwaniyah,Al Amarah=Amarah,Al Kut=Kut|SDN Al-Ubayyid=El Obeid,Medani=Wad Madani|SAU Makkah=Mecca,At Taif=Taif,Yanbu al Bahr=Yanbu|VNM Qui Nhon=Quy Nhon,Buon Me Thuot=Buon Ma Thuot|USA Ft. Worth=Fort Worth|CIV San-Pédro=San Pedro,San-Pedro=San Pedro|BRA Natal 2=Apuí|DEU Nürnberg=Nuremberg|AFG Kondoz=Kunduz|GRC Patra=Patras,Iraklio=Heraklion|ETH Nazret=Adama,Dese=Dessie|UKR Odessa=Odesa,Zaporizhzhya=Zaporizhzhia,Kryvyy Rih=Kryvyi Rih,Mykolayiv=Mykolaiv,Khmelnytskyy=Khmelnytskyi,Vinnytsya=Vinnytsia|SYR Dayr az Zawr=Deir ez-Zor|LBY Banghazi=Benghazi,Tubruq=Tobruk,Al Khums=Khoms|UZB Fargona=Fergana,Qoqon=Kokand|AZE Ganca=Ganja,Naxcivan=Nakhchivan,Saki=Shaki,Şirvan=Shirvan|YEM Al Hudaydah=Hodeidah,Taizz=Taiz,Al Mukalla=Mukalla|LBN Ṭarābulus=Tripoli,Nabatiye et Tahta=Nabatieh|BLR Homyel=Gomel,Mahilyow=Mogilev,Vitsyebsk=Vitebsk,Hrodna=Grodno|BEL Antwerpen=Antwerp,Gent=Ghent|KHM Kompong Chhnang=Kampong Chhnang|COG Loubomo=Dolisie|SWE Göteborg=Gothenburg|CZE Pizen=Pilsen|CAN Québec=Quebec City|SOM Kismaayo=Kismayo,Baydhabo=Baidoa,Boosaaso=Bosaso|TJK Qurghonteppa=Bokhtar,Uroteppa=Istaravshan|DNK København=Copenhagen,Århus=Aarhus|JOR Al Aqabah=Aqaba,Al Karak=Karak,Al Mafraq=Mafraq|ISR Beer Sheva=Beersheba|NER Niamey 2=Maradi|KGZ Jalal Abad=Jalal-Abad|LAO Louangphrabang=Luang Prabang,Pakxe=Pakse|LVA Liepaga=Liepaja|MRT Saint-Louis=Rosso|OMN Suhar=Sohar|TKM Daşoguz=Dashoguz|ARE Al Ayn=Al Ain,Ras al Khaymah=Ras Al Khaimah,Al Fujayrah=Fujairah|KOS Pec=Peja|KAZ Nur-Sultan=Astana,Qaraghandy=Karaganda,Qyzylorda=Kyzylorda,Aqtobe=Aktobe|IND Vishakhapatnam=Visakhapatnam,Nasik=Nashik,Allahabad=Prayagraj,Sholapur=Solapur,Jullundur=Jalandhar,Dehra Dun=Dehradun|TTO Port-of-Spain=Port of Spain|PNG Mt. Hagen=Mount Hagen|CYP Lemosos=Limassol";
const BARE = 'ALB POL TUR AZE TKM VNM EGY LBN CHN JPN ISL DZA TUN CZE SVK SRB HUN DNK AGO SAH CHE CAN', ENGLISH = new Map(NAMES.split('|').flatMap(p => p.slice(4).split(',').map(x => { const [a, b] = x.split('='); return [p.slice(0, 4) + a, b]; })));
// the name to show. Marks that English readers know from French, Spanish or German stay (São Paulo, Düsseldorf). A name with any other mark loses them all (Lodz, Izmir), and so do all names of the BARE countries
const KNOWN = 'éèêëáàâãíîïóôõöúûüñçäÉÈÁÀÂÍÎÓÔÖÚÜÑÇÄ', PLAIN = { ł: 'l', Ł: 'L', ø: 'o', Ø: 'O', æ: 'ae', ı: 'i', đ: 'd', '’': "'" };
const letters = (n, all) => { all ||= [...n].some(c => c > '~' && !KNOWN.includes(c)); return Array.from(n, c => c <= '~' || !all ? c : PLAIN[c] ?? c.normalize('NFD').replace(/[^ -~]/g, '')).join('').replace(/ {2,}/g, ' '); };
Sim.said = (n, iso = '') => n && (ENGLISH.get(iso + ' ' + n.replace(/ {2,}/g, ' ')) || letters(n, iso && BARE.includes(iso)));
function modern(map) { const by = new Map(); map.C.forEach((c, k) => by.set(c.iso, k)); for (const part of BIG.split('|')) { const k = by.get(part.slice(0, 3)); for (const x of part.slice(4).split(',')) { const [, n, p, to] = x.match(/^(.+) ([\d.]+)(?:=(.+))?$/), q = map.cities.find(q => q.k === k && q.n === n); if (q) { q.more = Math.min(+p, map.C[k].pop * .92) / q.p; if (to) q.n = to; } } }
  const seen = new Set(); for (const q of map.cities) { const iso = map.C[q.k].iso, id = iso + ' ' + q.n, two = seen.has(id) && ENGLISH.get(id + ' 2'); seen.add(id); q.n = two || Sim.said(q.n, iso); if (two === 'Apuí') q.more = .02 / q.p; } // the data has a second Natal in the rainforest
  for (const q of map.cities) { const c = map.C[q.k], pc = c.gdp / c.pop, most = clamp(1.6 + (40 - pc) / 35 * 1.9, 1.6, 3.5) * pc * q.p * (q.more || 1); if (q.g0 > most) q.cut = most / q.g0; } } // no city earns more than about twice as much for each person as its country
Sim.addGeo = function (map, g) {
  modern(map); const said = n => Sim.said(n);
  if (!g || g.cells !== map.N) return map; // made for another map
  const { N, nb } = map, land = new Uint8Array(N), e = bytes(g.elev), elev = new Uint16Array(N), bank = new Uint8Array(nb.length), b = bytes(g.bank);
  for (let i = 0; i < N; i++) { land[i] = g.land.charCodeAt(i) - 48; elev[i] = e[i] * e[i] * 6000 / 65025 + .5; }
  for (let p = 0, j = 0; p < b.length;) { let n = 0, k = 0, v; do { v = b[p++]; n |= (v & 127) << k; k += 7; } while (v & 128); j += n; bank[j] = 1; }
  const at = new Map(), sites = g.sites.map(([k, n, i, x, y, v], q) => { at.set(i, q); return { k, n: said(n), i, x, y, v }; }), rv = lines(g.rivers, g.river.map(r => r[2]), g.z).map(round), lk = lines(g.lakes, g.lake.map(l => l[1]), g.z);
  map.land = land; map.elev = elev; map.bank = bank;
  map.geo = { seas: g.seas.map(([n, x, y, w, r]) => ({ n: said(n), x, y, w, r })), // w is how wide the name may be, in map pixels
    names: g.names.map(([n, k, x, y, w, r, h, a, l]) => ({ n: said(n), k, x, y, w, r, h, a, l })), // a: angle along a range or river, l: length of the range
    rivers: g.river.map(([n, r], i) => ({ n: said(n), r, p: rv[i] })), lakes: g.lake.map(([n], i) => ({ n: said(n), p: lk[i] })), sites, at, mid: bytes(g.mid), amp: bytes(g.amp) };
  return map;
};

// ---------- resources ----------
const NONE = { fuel: 0, metal: 0, rare: 0, farm: 0, pay: 0, has: {} };
Object.assign(Game.prototype, {
  site(i) { const m = this.map.geo, q = m ? m.at.get(i) : null; return q == null ? null : m.sites[q]; }, // the resource in a cell, or null
  sitesOf(k) { const m = this.map.geo; return m ? m.sites.filter(s => this.ctl[s.i] === k) : []; }, // everything a country controls
  share(s) { return this.own[s.i] === this.ctl[s.i] ? 1 : .5; }, // occupied land gives half
  goods(k) { // what a country gets out of its sites now: { fuel, metal, rare, farm: 0..1 of the need covered, pay: $B a year more or less than at the start, has: { oil: amount, ... } }
    const S = this.map.geo && this.map.geo.sites; if (!S || k < 0) return NONE; if (this.goodsT === this.t && this.goodsL) return this.goodsL[k];
    const { map, ctl } = this, K = map.K, L = this.goodsL = Array.from({ length: K }, () => ({ fuel: 0, metal: 0, rare: 0, farm: 0, pay: 0, has: {} })), all = {}; this.goodsT = this.t;
    const w0 = this.w0 ??= map.gdpAll = map.C.reduce((a, c) => a + c.gdp, 0), world = this.world || w0; // the world economy at the start and now
    for (const s of S) { const v = this.share(s), o = L[ctl[s.i]], pay = GOODS[s.k].pay * SIZE[s.v] * world / w0; o.has[s.k] = (o.has[s.k] || 0) + s.v * v; all[s.k] = (all[s.k] || 0) + s.v; o.pay += pay * v; L[(map.ctl0 || map.home)[s.i]].pay -= pay * (map.own0 && map.own0[s.i] !== map.ctl0[s.i] ? .5 : 1); }
    for (let k = 0; k < K; k++) { const o = L[k], part = (this.c ? this.c[k].gdp : map.C[k].gdp) / world + .002; // a big economy needs more of everything for the same effect
      for (const f in NEED) { let a = 0, b = 0; for (const q of NEED[f]) { a += o.has[q] || 0; b += all[q] || 0; } o[f] = b ? Math.min(1, a / b / part) : 0; } if (Math.abs(o.pay) < 1e-9) o.pay = 0; }
    return L[k]; },
  income(k) { const v = this.goods(k).pay; return v < 0 && this.c ? Math.max(v, -.03 * this.c[k].gdp) : v; }, // resources taken or lost since the start, $B a year. What is lost never costs more than 3% of what is left
  fuel(a, n) { return n === 1 || n === 3 || n === 5 ? 1 - MOST.fuel * this.goods(a.i).fuel : 1; }, // running costs of tanks, aircraft and ships
  ore(a, n) { if (!n) return 1; const o = this.goods(a.i); return (1 - MOST.metal * o.metal) * (CLOCK.era && n < 4 ? 1 - .1 * o.rare : 1); }, // price of new equipment. In 1939 rubber makes tanks, guns and aircraft cheaper
  minds(a) { return CLOCK.era ? 1 : 1 + MOST.rare * this.goods(a.i).rare; }, // speed of research
  crops(a) { return MOST.farm * this.goods(a.i).farm; }, // extra growth
  // ---------- winter ----------
  warmth(i, t = this.t) { const m = this.map.geo; if (!m) return 15; return (m.mid[i] - 128) / 3 + (m.amp[i] - 128) / 3 * Math.cos(2 * Math.PI * ((CLOCK.turn || 0) + t / YEAR * CLOCK.slow - .55)); }, // usual temperature of a cell on this date, in degrees C
  chill(i, t) { return clamp((1 - this.warmth(i, t)) / 19, 0, 1); } // 0 no winter .. 1 deep winter: snow at 1 degree, the worst at -18 (Moscow in January .6, Berlin .1, Yakutsk 1)
});
if (typeof module !== 'undefined') module.exports = Sim;
})(this);
