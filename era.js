// The world of today as plain lists, made by tools/data/era.cjs: what each city is known for, and what countries make and use. The rules in eco.js read them.
// A game in another time needs its own set of lists here, and nothing else. Sources: tools/facts.md
(function (root) {
'use strict';
const Sim = typeof module !== 'undefined' ? require('./sim.js') : root.Sim;
Sim.ERAS = { today: {
// Fuel: thousand barrels a day that a country makes and uses, oil and gas together. Rounded from the Energy Institute and the U.S. Energy Information Administration by way of Our World in Data (CC BY 4.0), the last year on record. A few small producers are estimates
fuel: 'USA 32730 30570,CHN 7990 21450,DEU 59 3160,JPN 40 4340,GBR 1060 2200,IND 1140 6010,FRA 12 1770,ITA 130 2100,RUS 20020 11120,BRA 3780 2810,CAN 8560 4020,AUS 2700 1600,MEX 2380 3230,ESP 0 1650,KOR 0 3510,TUR 190 1880,IDN 1710 2180,NLD 130 1120,SAU 11520 5260,CHE 0 230,POL 58 975,TWN 0 1200,IRL 0 220,BEL 0 740,SWE 0 235,ISR 345 350,ARG 1810 1280,SGP 0 1680,AUT 20 320,ARE 4360 2180,NOR 3430 230,THA 690 1840,COL 945 625,VNM 260 725,MYS 1750 1550,PHL 40 485,BGD 320 700,DNK 85 170,ROU 200 375,ZAF 15 510,CZE 0 290,EGY 1350 1670,CHL 25 500,PAK 420 965,PER 355 425,PRT 0 255,NGA 2230 535,KAZ 2120 645,FIN 0 160,DZA 2640 1220,GRC 0 385,IRN 8630 5640,NZL 55 195,HUN 45 285,IRQ 4230 1180,UKR 290 500,QAT 4310 1040,MAR 0 285,UZB 715 985,KWT 2690 845,SVK 0 150,AGO 1080 98,BGR 0 140,KEN 0 89,ECU 480 275,DOM 0 130,GTM 0 91,COD 0 40,ETH 0 89,GHA 180 105,OMN 1630 710,HRV 25 115,CIV 75 77,SRB 18 180,VEN 1440 820,LUX 0 54,CRI 0 46,CUB 50 84,LTU 0 88,BLR 35 420,LKA 0 105,URY 0 45,PAN 0 100,TZA 25 80,SVN 0 55,MMR 240 135,TKM 1350 600,BOL 190 105,AZE 1160 320,UGA 0 32,CMR 90 35,JOR 0 110,TUN 28 120,PRY 0 52,ZWE 0 52,LVA 0 43,LBY 1270 215,KHM 0 80,EST 0 30,BHR 265 260,NPL 0 57,CYP 0 47,SDN 35 90,ISL 0 18,GEO 0 63,HND 0 52,ZMB 0 50,SEN 130 44,SLV 0 45,HTI 0 12,BIH 0 85,LBN 0 73,PNG 210 27,GUY 575 11,MLI 0 30,ALB 14 23,BFA 0 23,ARM 0 47,MLT 0 38,SYR 75 94,GIN 0 22,MNG 14 67,BEN 0 27,TTO 455 260,TCD 125 8.5,NER 100 14,NIC 0 21,KGZ 0 57,GAB 210 16,MOZ 100 57,JAM 0 35,MDA 0 36,BWA 0 24,MKD 0 28,MDG 0 17,TJK 0 49,AFG 0 41,LAO 0 77,MWI 0 11,PRK 0 185,RWA 0 7.4,NAM 0 19,MUS 0 22,COG 255 13,BHS 0 12,BRN 260 54,PSX 0 24,MRT 0 21,SOM 0 3.5,GNQ 81 29,TGO 0 12,MNE 0 12,SLE 0 5.7,MDV 0 7.8,BDI 0 3.8,YEM 33 34,FJI 0 6.9,SDS 80 7,SUR 15 11,SWZ 0 6.8,LBR 0 2.9,DJI 0 3.5,BTN 0 15,CAF 0 1.4,BLZ 0 3.7,CPV 0 3.1,LSO 0 5.5,GNB 0 1.5,GMB 0 2.2,TLS 0 2.8,ERI 0 3,SLB 0 1.3,COM 0 1.8,VUT 0 1.2,WSM 0 1.5,STP 0 0.6,SAH 0 1.2,KIR 0 0.3,HKG 0 380',
// Metals (iron ore, copper, bauxite, nickel) and rare minerals (rare earths, lithium, cobalt, uranium and others): percent of the world's supply that a country digs up and uses. Estimates, rounded by hand
metal: 'AUS 19 .9,CHN 15 48,BRA 10.5 2,RUS 6.5 3.2,CHL 7 .5,IND 6 8,PER 4.5 .4,IDN 6 1.6,USA 5 7.5,COD 5 .1,ZAF 4 .8,CAN 4 1.2,MEX 2.2 2,KAZ 2.2 .4,GIN 2.6 .02,UKR 1.6 .5,SWE 1.7 .5,ZMB 1.4 .1,IRN 2 1.6,POL .9 1.1,MNG 1.1 .05,PHL 1 .7,FRA .7 1.3,TUR .9 2.4,GAB .9 .02,MRT .6 .02,VNM .5 2,MYS .4 1,PNG .6 .03,MMR .4 .1,LAO .4 .05,UZB .5 .3,ARM .2 .05,BGR .4 .2,SRB .4 .2,FIN .5 .4,NOR .3 .3,ESP .5 1.1,PRT .2 .3,JAM .3 .02,PAN .3 .1,GHA .4 .1,SLE .3 .01,LBR .2 .01,BWA .1 .03,NAM .1 .03,ZWE .5 .05,MAR .3 .3,SAU .5 1.2,OMN .2 .3,ARG .4 .4,BOL .3 .05,ECU .3 .15,COL .2 .3,CUB .2 .05,DOM .1 .15,ALB .1 .04,MKD .1 .05,KOS .1 .03,GRC .2 .3,PRK .3 .2,PAK .2 .6,AFG .1 .04,KGZ .1 .04,TJK .1 .05,GEO .1 .06,MDG .2 .02,MOZ .1 .1,TZA .1 .15,ERI .1 .01,JPN .1 3.8,KOR .1 3.6,DEU .1 2.4,TWN 0 1.3,THA .1 1.1,ITA 0 1.6,GBR 0 .9,EGY .2 .9,DZA .1 .4,NLD 0 .5,BEL 0 .6,AUT .1 .5,CZE 0 .5,BGD 0 .6,ARE 0 .8,ISR 0 .3,CHE 0 .3,SGP 0 .4,HKG 0 .15,IRQ 0 .4,NGA 0 .5,KEN 0 .15,ROU .1 .4,HUN 0 .3,SVK 0 .4',
rare: 'CHN 45 38,COD 12 .05,AUS 11 .6,CHL 7 .2,KAZ 6 .2,CAN 4 1.2,USA 4.5 14,ARG 2.5 .2,MMR 3 .05,NAM 2 .02,NER .8 .01,ZWE 1.5 .02,RUS 2.2 2,BRA 2.2 1,IDN 2 .7,IND 1.3 3,ZAF 2 .4,UZB .8 .1,VNM .3 1.5,TUR .9 .8,BOL .3 .03,SRB .2 .05,DNK .2 .4,MDG .8 .01,THA .5 1,NGA .5 .1,RWA .6 .01,MYS .3 1.2,UKR .3 .3,MOZ .4 .02,EST .1 .05,PRT .2 .2,TJK .2 .01,KGZ .1 .02,GAB .2 .01,GHA .1 .05,ZMB .2 .03,BDI .1 .005,MNG .1 .03,SWE .1 .8,FIN .2 .5,NOR .1 .3,ESP .1 1,FRA .1 3.2,JPN .1 8.5,KOR 0 8,DEU .1 5,TWN 0 5.5,GBR 0 2,ITA 0 1.3,NLD 0 1.5,CHE 0 .9,ISR 0 .8,SGP 0 1.3,POL 0 .9,HUN 0 .6,CZE 0 .6,AUT 0 .5,BEL 0 .6,IRL 0 .6,MEX .1 1.2,HKG 0 .2',
// Food: how much of what its people eat a country grows itself, in percent. The first 18 are published figures for all food together, the others are estimates
food: 'ARG 273,URY 232,AUS 207,UKR 193,NZL 185,CAN 183,BGR 171,HUN 162,LTU 149,MYS 145,USA 124,FRA 111,DEU 80,GBR 65,ITA 63,CHE 54,KOR 44,JPN 40,BRA 165,PRY 250,BOL 110,CHL 95,PER 85,ECU 100,COL 85,VEN 60,GUY 140,SUR 110,MEX 80,GTM 80,HND 80,SLV 60,NIC 95,CRI 85,PAN 60,BLZ 110,CUB 45,DOM 70,HTI 45,JAM 40,TTO 20,BHS 10,RUS 150,BLR 115,MDA 140,POL 120,CZE 115,SVK 110,ROU 150,SRB 145,HRV 100,SVN 65,BIH 70,MKD 75,ALB 75,MNE 45,KOS 60,GRC 85,CYP 35,CYN 45,MLT 15,ESP 92,PRT 65,NLD 70,BEL 65,LUX 50,DNK 135,SWE 75,NOR 50,FIN 85,EST 130,LVA 150,IRL 110,AUT 90,ISL 50,AND 10,TUR 95,GEO 60,ARM 60,AZE 70,KAZ 180,UZB 85,TKM 80,KGZ 75,TJK 55,MNG 70,AFG 70,PAK 100,IND 104,NPL 85,BTN 65,BGD 90,LKA 75,MDV 10,CHN 92,TWN 33,PRK 80,HKG 5,VNM 125,LAO 120,KHM 130,THA 160,MMR 125,SGP 8,BRN 20,PHL 80,IDN 105,TLS 60,PNG 80,FJI 70,SLB 75,VUT 80,WSM 60,KIR 35,MHL 20,IRN 75,IRQ 50,SYR 55,LBN 35,ISR 45,PSX 35,JOR 20,SAU 28,YEM 25,OMN 25,ARE 15,QAT 12,KWT 10,BHR 10,EGY 55,LBY 25,TUN 55,DZA 40,MAR 65,SAH 20,MRT 45,SDN 85,SDS 65,ETH 90,ERI 45,DJI 10,SOM 45,SOL 45,KEN 75,UGA 105,TZA 105,RWA 85,BDI 80,COD 80,COG 40,GAB 35,GNQ 40,CMR 90,CAF 80,TCD 90,NER 85,NGA 88,BEN 90,TGO 90,GHA 80,CIV 105,LBR 55,SLE 75,GIN 80,GNB 70,SEN 60,GMB 45,MLI 100,BFA 95,CPV 20,STP 50,ZAF 110,NAM 60,BWA 35,LSO 40,SWZ 70,ZWE 75,ZMB 110,MWI 100,MOZ 75,AGO 65,MDG 85,MUS 25,COM 45',
// Cities: name, speciality, how famous it is for that (1 to 3), what it is known for. Written by hand
towns: `USA|New York bank3 The world's money|Los Angeles sun3 Films and music|Chicago bank2 Grain and futures exchange|Miami sun2 Beaches and cruise ships|Philadelphia tech2 Medicine and universities|Washington DC army3 Government and defense|Dallas tech2 Telecoms and chips|Atlanta port2 World's busiest airport|Boston tech3 Universities and medicine|Houston oil3 The oil capital|Detroit arms3 Cars and tanks|Phoenix tech2 Chips and solar power|San Francisco tech3 Software and AI|Seattle air3 Airliners and software|Irvine tech1 Medical technology|San Diego army3 Home port of the navy|Minneapolis farm2 Flour and food companies|San Juan sun2 Beaches and old town|Tampa army2 Military headquarters|Denver air2 Satellites and space|Baltimore port2 Port for cars and coal|St. Louis air2 Fighter jets|Cleveland mine2 Steel|Portland tech2 Chips|Pittsburgh mine2 Steel and robots|Las Vegas sun2 Casinos and shows|San Bernardino port2 Warehouses of the west|San Jose tech3 Silicon Valley|Cincinnati air2 Jet engines|Sacramento farm3 Fruit and vegetables|Virginia Beach yard3 Aircraft carriers|San Antonio army2 Training soldiers|Kansas City farm2 Wheat and railroads|Fort Worth air3 Fighter jets|Indianapolis tech1 Medicines|Milwaukee make2 Engines and beer|Orlando sun3 Theme parks|Providence yard2 Submarine parts|Columbus arms1 Cars and chips|West Palm Beach air1 Aircraft engines|Raleigh tech2 Research Triangle|Austin tech2 Chips and electric cars|Birmingham mine2 Iron and steel|Memphis port2 Air freight|Bridgeport air2 Helicopters|Buffalo mine1 Steel and water power|Charlotte bank2 Big banks|Jacksonville army2 Navy base|Salt Lake City mine2 Copper|Louisville make2 Cars and home machines|Tulsa oil2 Oil and pipelines|Hartford bank2 Insurance|Richmond bank1 Banks|Albuquerque tech2 Nuclear research|Omaha army2 Strategic command|Nashville sun2 Country music|Albany tech1 Chip research|New Haven tech1 University|Tucson air2 Missiles|Oklahoma City oil2 Oil and gas|Honolulu army3 Pearl Harbor|New Orleans port2 Mouth of the Mississippi|Dayton air2 Home of the first airplane|Rochester tech1 Cameras and optics|Lowell tech1 Radar and electronics|Tacoma port2 Container port|Akron make2 Tires|Anchorage oil2 Alaska's oil|Mobile yard2 Ships and airliners|Savannah port2 Container port|Dutch Harbor farm1 Fishing port
CHN|Shanghai port3 World's busiest port|Beijing tech3 Universities and AI|Guangzhou make3 Trade fairs and cars|Shenzhen tech3 Electronics and drones|Wuhan tech2 Optics and cars|Tianjin air2 Airliners and rockets|Chongqing arms3 Cars and motorcycles|Shenyang air3 Fighter jets|Dongguan make3 Phones and toys|Chengdu air3 Stealth jets|Xi'an air3 Bombers and rockets|Hechi mine2 Tin and zinc|Nanjing tech2 Electronics and universities|Guiyang tech2 Data centers|Harbin air2 Helicopters and turbines|Urumqi oil2 Oil and gas of the west|Zhangzhou farm2 Fruit and flowers|Changchun arms3 Cars and trains|Dalian yard3 Aircraft carriers|Zibo make2 Ceramics and chemicals|Hangzhou tech3 Online shops and AI|Kunming farm2 Flowers|Taiyuan mine2 Coal and steel|Qingdao port3 Container port and navy|Jinan arms2 Heavy trucks|Zhengzhou make3 Smartphones|Fuzhou port1 Sea trade|Changsha arms2 Building machines|Lanzhou oil2 Oil refinery|Xiamen port2 Container port|Huludao yard3 Nuclear submarines|Shijiazhuang tech1 Medicines|Jilin make2 Chemicals|Wenzhou make2 Shoes and glasses|Nanchang air2 Training jets|Nanchong make1 Silk|Nanning port1 Trade with Vietnam|Zaozhuang mine1 Coal|Yantai yard2 Oil rigs and wine|Xuzhou arms2 Cranes and diggers|Linyi make2 Wholesale markets|Haikou sun2 Island holidays|Baotou arms3 Tanks, steel and rare earths|Hefei tech2 Quantum computers and screens|Suzhou make3 Electronics factories|Nanyang farm1 Wheat and herbs|Ningbo port3 Largest port by weight|Tangshan mine3 Steel|Datong mine2 Coal|Shuyang farm1 Flowers and trees|Shangqiu farm1 Wheat|Wuxi tech2 Chips and sensors|Hohhot farm2 Milk|Luoyang arms2 Tractors and bearings|Jiangmen make1 Motorcycles and paper|Daqing oil3 Oil|Lu'an farm1 Tea|Wanzhou port1 Yangtze river port|Qiqihar arms2 Heavy machines|Anshan mine3 Iron and steel|Handan mine2 Steel|Tai'an sun1 Holy mountain|Shantou make2 Toys|Zhanjiang army2 South Sea Fleet|Xiantao make1 Medical textiles|Weifang farm2 Vegetables and kites|Xinyang farm1 Tea|Luzhou make1 Liquor|Ganzhou mine2 Rare earths|Liuzhou arms2 Small cars|Fushun mine2 Coal and oil shale|Changde farm1 Rice|Neijiang farm1 Sugar|Quanzhou make2 Sportswear|Huainan oil2 Coal power|Mianyang tech2 Nuclear and radar research|Ma'anshan mine2 Steel|Yiyang farm1 Bamboo and tea|Heze farm1 Peonies|Changzhou make2 Batteries and solar panels|Huzhou make1 Silk and batteries|Tianshui farm1 Apples|Liupanshui mine2 Coal and steel|Maoming oil2 Oil refinery|Jining sun1 Home of Confucius|Leshan sun2 Giant Buddha|Shangrao tech1 Solar panels|Baoding arms2 Pickup trucks|Ankang farm1 Silk and tea|Jinhua make2 World market for small goods|Zhuzhou arms2 Trains|Xiangyang arms1 Trucks|Zhucheng farm1 Meat|Zhangjiakou sun1 Winter sports|Zhuhai air2 Air shows and seaplanes|Jiamusi farm2 Grain|Hengyang mine1 Lead and zinc|Benxi mine2 Steel|Qinhuangdao port2 Coal port|Baoshan farm1 Coffee|Yinchuan farm1 Wine|Jiaxing make1 Clothes|Guilin sun2 River mountains|Yangquan mine1 Coal|Jixi mine1 Coal|Pingxiang mine1 Coal|Jinzhou port1 Oil port|Nantong yard2 Ships and textiles|Huaibei mine1 Coal|Xinyu mine1 Steel and lithium|Xinxiang make1 Batteries|Yibin make2 Liquor and batteries|Bengbu make1 Glass|Anyang mine1 Steel|Tongliao farm1 Beef and maize|Yichang oil3 Three Gorges Dam|Yangjiang make1 Knives|Kaifeng sun1 Old imperial capital|Dandong port1 Trade with North Korea|Xuancheng make1 Fine paper|Rizhao port2 Container and ore port|Jiaozuo sun1 Home of tai chi|Zhenjiang make1 Vinegar and ship parts|Yarkand farm1 Cotton and almonds|Anshun sun1 Great waterfalls|Zunyi make1 Liquor|Pingdingshan mine1 Coal|Yancheng oil1 Wind power|Linfen mine1 Coal|Yueyang port1 Yangtze river port|Wuhu arms2 Cars|Zhaotong farm1 Apples and potatoes|Baoji mine2 Titanium|Yingkou port2 Container port|Shaoxing make2 Cloth|Shiyan arms2 Trucks|Fuxin mine1 Coal|Jincheng mine1 Coal|Hegang mine1 Coal|Beihai port2 Gulf ports of the south|Shaoguan mine1 Lead and zinc|Lianyungang port2 Rail and sea to Europe|Changzhi mine1 Coal|Sanya sun2 Beaches|Mudanjiang make1 Tires and wood|Chifeng mine1 Gold and coal|Huai'an farm1 Food and salt
DEU|Berlin tech2 Start-ups and science|Stuttgart arms3 Cars|Frankfurt bank3 Banks|Mannheim make3 Chemicals|Hamburg port3 Port and airliners|Essen mine2 Steel of the Ruhr|Munich arms3 Cars and tanks|Düsseldorf arms2 Weapons and trade fairs|Saarbrücken mine2 Steel|Nuremberg make2 Toys and trains|Bremen air2 Rockets and satellites|Hanover arms1 Trucks and trade fairs|Bonn tech1 Telecoms|Dresden tech2 Chips|Kiel yard2 Submarines|Rostock yard1 Ships and cruises
JPN|Tokyo tech3 Robots and electronics|Osaka make3 Machines and medicines|Nagoya arms3 Cars and aircraft parts|Fukuoka tech1 Start-ups|Sapporo farm2 Milk and beer|Sendai tech1 Chips and universities|Hiroshima arms2 Cars and ships|Kyoto sun3 Temples and games|Kitakyushu mine2 Steel|Hamamatsu make2 Motorcycles and pianos|Naha army2 Military bases|Okayama make1 Jeans|Kumamoto tech2 Chips|Shizuoka farm1 Tea|Niigata farm2 Rice|Kagoshima air1 Rocket launches|Sasebo army2 Naval base|Hakodate farm1 Squid and fish
GBR|London bank3 Banks and insurance|Birmingham arms2 Cars and machines|Manchester sun2 Football and music|Leeds bank1 Finance|Sheffield mine2 Steel|Glasgow yard2 Warships|Newcastle oil1 Offshore wind|Cardiff mine1 Coal and steel|Nottingham air2 Jet engines|Liverpool port2 Port and music|Southend-on-Sea sun1 Seaside|Bristol air2 Aircraft and engines|Edinburgh bank1 Finance and festivals|Brighton sun1 Seaside|Belfast yard2 Ships and aircraft|Southampton port2 Port for cruises and cars|Hull oil1 Offshore wind|Plymouth army2 Naval base|Stanley farm1 Fish and wool
IND|Mumbai bank3 Banks and films|Kolkata yard2 Warships and river port|Chennai arms3 Cars and tanks|Bengaluru tech3 Software and aircraft|Hyderabad tech2 Medicines and software|Amaravati farm2 Rice and chili|Ahmedabad make2 Cotton and medicines|Pune arms2 Cars and universities|Surat make2 Diamonds and cloth|Kanpur make2 Leather|Jaipur sun2 Palaces and gems|Lucknow make1 Embroidery|Nagpur farm1 Oranges|Patna farm1 Rice|Indore farm1 Soybeans|Vadodara oil2 Oil refinery|Bhopal arms1 Turbines|Coimbatore make2 Cloth and pumps|Ludhiana make2 Wool and bicycles|Agra sun2 Taj Mahal|Visakhapatnam yard2 Submarines and steel|Kochi yard2 Aircraft carrier|Nashik air2 Fighter jets and grapes|Meerut make1 Sports goods|Varanasi sun2 Holy city on the Ganges|Asansol mine2 Coal and steel|Jamshedpur mine3 Steel|Madurai sun1 Temples|Jabalpur arms2 Guns and army trucks|Rajkot make1 Machine parts|Dhanbad mine2 Coal|Amritsar sun2 Golden Temple|Warangal farm1 Cotton|Prayagraj sun1 Kumbh Mela|Srinagar sun1 Lakes and mountains|Aurangabad sun1 Ajanta caves|Bhilai mine2 Steel|Solapur make1 Towels|Ranchi mine1 Iron and coal|Jodhpur sun1 The blue city|Guwahati farm2 Tea|Chandigarh tech1 Planned city with schools|Gwalior army1 Air base|Thiruvananthapuram air2 Rockets|Kozhikode farm1 Spices|Tiruchirappalli arms1 Rifles and boilers|Mysuru sun1 Palace and silk|Salem mine1 Steel|Jalandhar make1 Sports goods|Bhubaneswar mine1 Iron ore|Kota tech1 Schools|Aligarh make1 Locks|Bhiwandi make2 Cloth|Jammu army1 Garrison|Moradabad make1 Brass|Mangaluru oil1 Refinery and port|Kolhapur farm1 Sugar|Amravati farm1 Cotton|Dehradun army2 Officers' school|New Delhi tech2 Government and technology|Kandla port3 Busiest ports of India|Port Blair army1 Island base|Goa sun2 Beaches
FRA|Paris sun3 Fashion and museums|Lyon make2 Chemicals and food|Marseille port2 Port and refinery|Lille make1 Textiles and trade|Nice sun2 The Riviera|Toulouse air3 Airliners and space|Bordeaux air2 Fighter jets and wine|Rouen oil1 Refinery and river port|Strasbourg sun1 European Parliament|Nantes yard2 Cruise ships and carriers|Metz mine1 Steel|Grenoble tech2 Chips and physics|Toulon army3 Naval base|Montpellier tech1 Medicine|Fort-de-France farm1 Bananas and rum|Le Havre port2 Container port|Saint-Denis farm1 Sugar and vanilla|Brest army2 Nuclear submarines|Papeete sun1 Islands and pearls|Nouméa mine2 Nickel|Cayenne air2 Spaceport|Bastia sun1 Mountains and sea
ITA|Rome sun3 Ancient Rome|Milan bank2 Fashion and banks|Naples sun2 Pizza and Pompeii|Turin arms2 Cars|Florence sun2 Renaissance art|Salerno farm1 Tomatoes and pasta|Palermo sun1 Old Sicily|Catania tech1 Chips|Genoa port2 Port and shipyards|Bari farm1 Olive oil|Bologna make2 Sports cars and food|Verona farm1 Wine|Pescara arms1 Vans|Cagliari oil1 Oil refinery|Venice sun2 Canals|Taranto mine2 Steel and navy|Livorno port1 Port and naval academy
RUS|Moscow tech2 Science and finance|St. Petersburg yard3 Warships and icebreakers|Novosibirsk tech2 Science city|Yekaterinburg arms2 Heavy machines and guns|Nizhny Novgorod arms2 Cars and trucks|Samara air2 Rockets|Omsk oil2 Oil refinery|Kazan air2 Helicopters and bombers|Chelyabinsk mine2 Steel and tractors|Rostov-on-Don farm2 Grain and harvesters|Ufa oil2 Oil and engines|Perm arms2 Engines and artillery|Volgograd arms1 Tractors and steel|Krasnoyarsk mine2 Aluminum|Voronezh farm2 Black earth grain|Saratov farm1 Sunflowers and grain|Tolyatti arms2 Cars|Vladivostok army2 Pacific Fleet|Makhachkala army1 Caspian Flotilla|Astrakhan farm1 Fish and caviar|Kaliningrad army2 Baltic Fleet|Sevastopol army2 Black Sea Fleet|Arkhangelsk yard3 Nuclear submarines|Murmansk army3 Northern Fleet|Novorossiysk oil2 Oil and grain port|Petropavlovsk army2 Submarine base|Magadan mine1 Gold|Korsakov oil1 Liquid gas|Anadyr farm1 Reindeer and fish|Tiksi army1 Arctic base
BRA|São Paulo make3 Factories and banks|Rio de Janeiro sun3 Carnival and beaches|Belo Horizonte mine2 Iron ore|Brasília sun1 Modern capital|Porto Alegre farm2 Rice and beef|Recife tech1 Software|Fortaleza make1 Cloth and shoes|Salvador sun1 Music and old town|Curitiba arms1 Cars|Campinas tech2 Universities and electronics|Belém farm2 Fruit of the Amazon|Goiânia farm2 Cattle and soy|Manaus make2 Factories in the rainforest|Santos port2 Coffee and soy port|Vitória mine1 Iron ore port|Maceió farm1 Sugar|Natal sun1 Beaches|São Luís mine2 Iron ore port|Florianópolis tech1 Software and beaches|Joinville make1 Machines|Apuí farm1 Cattle|João Pessoa sun1 Beaches|Cuiabá farm2 Soybeans|Campo Grande farm1 Cattle|São José dos Campos air2 Airliners|Rio Grande port1 Grain port
CAN|Toronto bank3 Banks and mining shares|Montreal air2 Aircraft and video games|Vancouver port2 Pacific port|Ottawa tech1 Government and telecoms|Calgary oil3 Oil companies|Edmonton oil2 Oil sands|Hamilton mine2 Steel|Winnipeg farm2 Grain|Quebec City yard1 Old town and shipyard|Oshawa arms1 Cars|Kitchener tech2 Quantum computers|Halifax yard2 Warships|London arms2 Armored vehicles|Victoria army1 Naval base|St. John's oil1 Offshore oil and fish|Prince Rupert port1 Pacific port|Churchill port1 Arctic grain port
AUS|Sydney bank2 Finance and harbor|Melbourne tech2 Medicine and sport|Brisbane oil1 Gas and coal|Perth mine3 Iron ore and gold|Adelaide yard2 Submarines and wine|Newcastle mine2 Coal port|Gold Coast sun2 Beaches|Canberra army2 Defense headquarters|Wollongong mine2 Steel|Townsville army2 Army base|Darwin army2 Northern base and gas|Hobart yard1 Fast ferries|Gladstone mine2 Aluminum and gas|Port Hedland mine3 Iron ore port|Broome sun1 Pearls and beaches|Weipa mine2 Bauxite
MEX|Mexico City bank2 Finance and culture|Guadalajara tech2 Electronics and tequila|Monterrey make3 Steel and factories|Puebla arms2 Cars|Toluca arms1 Cars|León make2 Shoes|Ciudad Juárez make2 Factories at the border|Torreón farm1 Milk|San Luis Potosí arms1 Cars|Mérida sun1 Maya cities|Querétaro air2 Aircraft parts|Mexicali make1 Factories at the border|Aguascalientes arms1 Cars|Tampico oil2 Oil port|Cuernavaca sun1 City of eternal spring|Culiacán farm2 Tomatoes|Chihuahua air1 Aircraft parts|Saltillo arms2 Trucks and cars|Acapulco sun2 Beaches|Veracruz port2 Old harbor|Lázaro Cárdenas port2 Steel and containers|Manzanillo port2 Container port|Salina Cruz oil1 Oil refinery
ESP|Madrid bank2 Banks and museums|Barcelona sun3 Gaudí and beaches|Seville air2 Transport planes|Bilbao yard1 Steel and ships|Valencia port2 Port and oranges|Zaragoza arms1 Cars|Málaga sun2 Costa del Sol|Murcia farm2 Vegetables|Granada sun2 Alhambra|Vigo arms1 Cars and fish|Las Palmas sun1 Canary Islands|Palma sun2 Island holidays|A Coruña make2 Fashion|San Sebastián sun1 Food and film|Cádiz yard2 Warships|Cartagena yard2 Submarines|Algeciras port2 Gate of the Mediterranean
KOR|Seoul tech3 Electronics and pop music|Busan port3 Container port|Daegu make2 Textiles and machines|Daejeon tech2 Science city|Gwangju arms1 Cars|Changwon arms3 Tanks and howitzers|Ulsan yard3 Ships and cars|Jeonju sun1 Food and old houses|Pohang mine2 Steel|Jeju sun2 Holiday island|Yeosu oil2 Refinery and chemicals|Mokpo yard2 Ships
TUR|Istanbul port3 Trade between two continents|Ankara air2 Fighter jets and rockets|Izmir port2 Port and figs|Bursa arms2 Cars|Adana farm1 Cotton and oranges|Gaziantep make2 Carpets and food|Konya farm2 Wheat|Antalya sun3 Beaches|Trabzon farm1 Hazelnuts and tea|Diyarbakir farm1 Melons and grain|Mersin port2 Container port|Samsun farm1 Tobacco|Kayseri make2 Furniture|Eskisehir air2 Jet engines|Iskenderun mine2 Steel
IDN|Jakarta port2 Port and finance|Surabaya yard2 Warships|Bandung air2 Aircraft|Medan farm2 Palm oil|Palembang oil2 Oil refinery|Semarang make1 Textiles and furniture|Makassar port1 Port of the east|Cilacap oil2 Oil refinery|Bandar Lampung farm1 Coffee and pepper|Padang mine1 Coal and cement|Malang farm1 Apples|Pekanbaru oil2 Oil|Denpasar sun3 Bali|Pontianak farm1 Palm oil and rubber|Banda Aceh oil1 Gas|Bitung farm1 Tuna|Balikpapan oil2 Oil refinery|Ambon farm1 Spices|Merauke farm1 Rice
NLD|The Hague port3 Port of Rotterdam|Amsterdam bank2 Trade and canals|Utrecht tech1 University|Eindhoven tech3 Machines that make chips|Groningen oil2 Gas|Willemstad oil1 Refinery and beaches
SAU|Riyadh bank2 Finance and government|Jeddah port2 Red Sea port|Dammam oil3 World center of oil|Mecca sun3 Holy city|Medina sun2 Holy city|Taif farm1 Roses|Hofuf oil2 Oil and dates|Tabuk army2 Air base|Buraydah farm1 Dates|Hail farm1 Wheat|Al Kharj arms2 Weapons and milk|Yanbu oil2 Oil port|Jizan oil1 Oil refinery
CHE|Geneva bank2 Banks and diplomacy|Zurich bank3 Banks|Basel tech2 Medicines|Lausanne tech1 Science and Olympics
POL|Katowice mine2 Coal and steel|Warsaw bank1 Finance|Lodz make1 Textiles and home machines|Krakow sun2 Old royal city|Gdansk yard2 Shipyards and port|Wroclaw tech1 Electronics|Poznan arms1 Vans and army vehicles|Szczecin port1 Baltic port|Bydgoszcz arms1 Trains and explosives|Lublin air1 Helicopters|Bialystok farm1 Milk
TWN|Taipei tech3 Computers|Kaohsiung port3 Port, steel and ships|Taichung air2 Fighter jets and machines|Hsinchu tech3 Chips|Chiayi farm1 Rice and tea|Hualien sun1 Marble gorge
IRL|Dublin tech2 Internet companies|Cork tech1 Medicines and phones|Galway tech1 Medical devices|Waterford make1 Crystal glass
BEL|Brussels army2 NATO and the European Union|Antwerp port3 Port and diamonds|Liège arms2 Steel and rifles|Ghent mine1 Steel and cars|Charleroi air1 Aircraft parts
SWE|Stockholm tech2 Mobile networks and music|Gothenburg arms2 Trucks and cars|Uppsala tech1 University|Vasteras make2 Robots|Lulea mine2 Iron and steel|Karlskrona yard2 Submarines
ISR|Tel Aviv tech3 Start-ups|Jerusalem sun3 Holy city|Haifa port2 Port and refinery|Beersheba tech2 Cyber defense|Eilat sun1 Red Sea
ARG|Buenos Aires farm3 Beef and grain|Córdoba arms1 Cars and aircraft|Rosario farm2 Soybean port|Mendoza farm2 Wine|Tucumán farm1 Lemons and sugar|La Plata oil1 Oil refinery|Mar del Plata sun1 Beaches|San Juan mine1 Silver and wine|Resistencia farm1 Cotton|San Salvador de Jujuy mine2 Lithium|Bahía Blanca oil1 Grain and gas port|Comodoro Rivadavia oil2 Oil|Ushuaia sun1 The end of the world
SGP|Singapore port3 Port and banks
HKG|Hong Kong bank3 Banks and port
AUT|Vienna sun2 Music and diplomacy|Linz mine2 Steel|Graz arms2 Cars and rifles|Salzburg sun1 Mozart|Innsbruck sun1 Skiing
ARE|Dubai port3 Port, gold and towers|Abu Dhabi oil3 Oil|Al Ain farm1 Oasis|Ras Al Khaimah make1 Ceramics|Fujairah oil2 Oil port outside the strait
NOR|Oslo bank2 Shipping and the oil fund|Bergen farm1 Fish and shipping|Stavanger oil3 Offshore oil|Trondheim tech1 Engineers|Tromso farm1 Arctic fish|Narvik mine2 Iron ore port|Longyearbyen mine1 Arctic coal
THA|Bangkok sun3 World's most visited city|Chiang Mai sun1 Temples|Nakhon Ratchasima farm1 Cassava and silk|Hat Yai farm1 Rubber|Ubon Ratchathani farm1 Rice|Laem Chabang port2 Cars and containers|Phuket sun2 Beaches
COL|Bogotá farm2 Flowers|Medellín make2 Clothes and fashion|Cali farm1 Sugar|Barranquilla port1 River and sea port|Bucaramanga oil1 Oil and shoes|Cartagena port2 Port and old town|Pereira farm1 Coffee|Santa Marta mine1 Coal and bananas|Ibagué farm1 Rice and coffee|Villavicencio oil1 Oil and cattle|Valledupar mine1 Coal|Buenaventura port1 Pacific port
VNM|Ho Chi Minh City make3 Clothes and electronics|Hanoi tech1 Phones and universities|Haiphong port2 Port and electric cars|Can Tho farm2 Rice|Da Nang sun1 Beaches and software|Hue sun1 Imperial city|Thai Nguyen make2 Smartphones|Nha Trang sun1 Beaches|Ca Mau farm1 Shrimp|Long Xuyen farm1 Rice and catfish|Buon Ma Thuot farm2 Coffee
MYS|George Town tech2 Chips|Kuala Lumpur port3 Port Klang and banks|Malacca sun1 Old trading port|Ipoh mine1 Tin|Kuching farm1 Palm oil|Kota Kinabalu sun1 Mountain and islands|Sandakan farm1 Palm oil|Kuantan oil1 Oil and chemicals|Kuala Terengganu oil1 Offshore gas|Alor Setar farm1 Rice|Tawau farm1 Cocoa and palm oil
PHL|Manila port2 Port and call centers|Davao farm1 Bananas|Cagayan de Oro farm1 Pineapples|General Santos farm2 Tuna|Bacolod farm1 Sugar|Cebu yard2 Ships and beaches|Zamboanga farm1 Sardines|Iligan mine1 Steel and water power|Baguio sun1 Mountain town|Batangas oil1 Refinery and gas|Legazpi sun1 Volcano|Angeles army1 Old air base|Olongapo yard1 Old navy yard|Puerto Princesa sun1 Underground river
BGD|Dhaka make3 Clothes for the world|Chattogram port2 Port and shipyards|Khulna farm1 Shrimp and jute|Rajshahi make1 Silk
DNK|Copenhagen tech2 Medicines and design|Aarhus oil1 Wind power|Odense tech1 Robots|Esbjerg oil1 Offshore wind|Nuuk farm1 Fish|Torshavn farm1 Salmon
ROU|Bucharest tech1 Software|Cluj-Napoca tech1 Software|Timisoara make1 Electronics|Galati yard1 Steel and ships|Brasov air1 Helicopters|Craiova arms1 Cars|Constanta port2 Black Sea port
ZAF|Cape Town sun2 Table Mountain and wine|Johannesburg bank2 Gold and banks|Durban port2 Busiest port of the south|Pretoria arms2 Armored cars|Vereeniging mine1 Steel|Port Elizabeth arms1 Cars|Welkom mine1 Gold|Mbombela farm1 Citrus fruit|East London arms1 Cars|Richards Bay port2 Coal port
CZE|Prague sun2 The golden city|Ostrava mine2 Steel and coal|Brno arms2 Rifles and machines|Pilsen make2 Beer and trains|Zlin make1 Shoes
EGY|Cairo sun2 Pyramids|Alexandria port2 Port and cotton|Ismailia port1 Suez Canal|Port Said port2 Gate of the Suez Canal|Luxor sun2 Temples|Suez oil1 Canal and refinery|Damanhur farm1 Cotton|Aswan oil2 High Dam|Safaga port1 Red Sea port
CHL|Santiago bank1 Finance and wine|Concepción yard1 Steel and navy yard|Valparaíso port2 Port and murals|Antofagasta mine3 Copper|Temuco farm1 Wheat and wood|Puerto Montt farm2 Salmon|Punta Arenas sun1 Gate to Antarctica
PAK|Karachi port2 Port, banks and shipyard|Lahore make2 Cloth and Mughal gardens|Faisalabad make2 Cotton cloth|Saidu sun1 Swat valley|Multan farm1 Mangoes|Gujranwala make1 Fans and machines|Peshawar army1 Garrison at the pass|Abbottabad army1 Military academy|Islamabad arms2 Tanks and jets|Sargodha army2 Air force base|Gwadar port1 New deep-sea port
PER|Lima port2 Pacific ports|Arequipa mine2 Copper|Trujillo farm2 Asparagus and berries|Chiclayo farm1 Rice and sugar|Iquitos oil1 Oil in the jungle|Huancayo mine1 Zinc|Piura farm1 Mangoes|Cusco sun2 Machu Picchu|Chimbote farm1 Fish|Tacna mine1 Copper|Ica farm1 Grapes|Paita farm1 Squid|Matarani mine1 Copper port
PRT|Lisbon sun2 Old harbor city|Porto make1 Wine and shoes|Braga tech1 Electronics|Funchal sun1 Flower island|Coimbra tech1 University|Ponta Delgada farm1 Milk and tuna
NGA|Lagos port2 Trade, music and films|Kano make1 Leather and cloth|Ibadan farm1 Cocoa|Kaduna arms1 Arms factory|Port Harcourt oil3 Oil|Aba make1 Shoes and clothes|Warri oil2 Oil|Jos mine1 Tin|Sokoto farm1 Onions and hides
KAZ|Almaty bank1 Banks and apples|Shymkent oil1 Oil refinery|Karaganda mine2 Coal and steel|Pavlodar mine1 Aluminum|Oskemen mine2 Titanium and uranium|Kyzylorda air2 Baikonur spaceport|Aktobe mine1 Chrome|Atyrau oil2 Oil|Aktau oil1 Oil port
FIN|Helsinki tech2 Phones and icebreakers|Tampere arms1 Forest machines and armor|Turku yard2 Cruise ships|Oulu tech2 Mobile networks|Lahti make1 Wood and winter sports
DZA|Algiers port1 Port|Oran oil2 Gas port|Constantine arms1 Engines and tractors|Annaba mine1 Steel|Bejaia oil1 Oil port
GRC|Athens port3 Shipping and the Acropolis|Thessaloniki port1 Port of the Balkans|Heraklion sun1 Beaches of Crete|Larissa army1 Air force base|Rhodes sun1 Beaches and castles
IRN|Tehran arms2 Cars and missiles|Mashhad sun2 Holy shrine|Isfahan mine2 Steel and great squares|Tabriz make2 Carpets and tractors|Shiraz sun1 Gardens and poets|Ahvaz oil3 Oil|Qom sun1 Holy city|Rasht farm1 Rice|Kerman mine1 Copper and pistachios|Bandar Abbas port2 Port at the Strait of Hormuz|Bushehr oil2 Gas and nuclear power|Bandar Imam oil1 Oil port|Chabahar port1 Ocean port
NZL|Auckland yard1 Yachts and trade|Wellington sun1 Films and government|Christchurch farm1 Sheep and grain|Hamilton farm2 Milk|Tauranga farm1 Kiwifruit port|Dunedin tech1 University
HUN|Budapest sun2 Baths and bridges|Miskolc mine1 Steel|Debrecen arms1 Cars and batteries|Szeged farm1 Paprika
IRQ|Baghdad sun1 City of the caliphs|Mosul farm1 Wheat|Basra oil3 Oil port|Kirkuk oil2 Oil|Najaf sun1 Holy shrine|Nasiriyah oil1 Oil|Amarah oil1 Oil
UKR|Kyiv tech2 Drones and aircraft|Kharkiv arms2 Tanks and tractors|Dnipro air2 Rockets|Odesa port2 Grain port|Donetsk mine2 Coal and steel|Lviv tech1 Software and coffee|Zaporizhzhia air1 Aircraft engines|Kryvyi Rih mine2 Iron ore|Mykolaiv yard2 Shipyards|Mariupol mine1 Steel|Luhansk arms1 Locomotives|Khmelnytskyi oil1 Nuclear power|Horlivka mine1 Coal|Vinnytsia farm1 Sugar
QAT|Doha oil3 Liquid gas
MAR|Casablanca bank2 Finance and port|Rabat sun1 Royal city|Fez sun1 Old city|Marrakesh sun2 Markets and palaces|Agadir farm1 Fish and tomatoes|Tangier port3 Busiest port of Africa|Meknes farm1 Olives and wine|Kenitra arms1 Cars|Safi farm2 Fertilizer|Laayoune mine1 Phosphate|Dakhla farm1 Fish
UZB|Tashkent make2 Cotton cloth|Fergana make1 Silk|Samarkand sun2 Silk Road|Andijan arms1 Cars|Qarshi oil1 Gas|Bukhara sun1 Silk Road
KWT|Kuwait City oil3 Oil
SVK|Bratislava arms2 Cars|Kosice mine2 Steel|Zilina arms1 Cars|Trnava arms1 Cars
AGO|Luanda oil2 Offshore oil|Huambo farm1 Maize|Lobito port2 End of the copper railway
BGR|Sofia tech1 Software|Varna yard1 Ships and beaches|Burgas oil1 Oil refinery
KEN|Nairobi tech1 Mobile money|Mombasa port2 Port of East Africa|Kisumu farm1 Fish|Nakuru farm2 Tea and flowers|Eldoret farm1 Maize and runners
ECU|Guayaquil farm2 Bananas and shrimp|Quito sun1 Old town in the Andes|Cuenca make1 Straw hats|Portoviejo farm1 Tuna
DOM|Santo Domingo port1 First port of the Americas|Santiago make1 Cigars|San Pedro de Macorís farm1 Sugar|Higuey sun2 Beaches
GTM|Guatemala City farm1 Coffee|Quetzaltenango farm1 Coffee and vegetables|Escuintla farm1 Sugar|Puerto Barrios farm1 Banana port
COD|Kinshasa sun1 Music|Lubumbashi mine2 Copper|Mbuji-Mayi mine2 Diamonds|Bukavu mine1 Coltan|Likasi mine1 Copper|Kolwezi mine3 Cobalt|Tshikapa mine1 Diamonds
ETH|Addis Ababa port2 Airline hub of Africa|Adama make1 Factories at the railway|Bahir Dar farm1 Grain at Lake Tana
GHA|Accra port2 Port and gold trade|Kumasi mine1 Gold and cocoa|Sekondi oil1 Offshore oil
OMN|Muscat oil2 Oil and gas|Salalah port2 Container port|Sohar mine1 Metals and port|Duqm oil1 Oil port
HRV|Split sun2 Roman palace and beaches|Rijeka yard1 Ships
CIV|Abidjan farm2 Cocoa port|Bouaké make1 Cotton cloth|Daloa farm1 Cocoa|San Pedro farm1 Cocoa port
SRB|Kragujevac arms2 Weapons and cars|Novi Sad farm1 Grain|Cacak arms1 Shells
VEN|Maracaibo oil3 Oil|Valencia arms1 Cars|Barquisimeto farm1 Sugar|Ciudad Guayana mine2 Iron and aluminum|Barcelona oil2 Oil refinery|Cabimas oil1 Oil|Maturín oil2 Oil
LUX|Luxembourg bank3 Banks and funds
CRI|San José tech1 Medical devices|Limón farm1 Bananas and pineapples|Puntarenas sun1 Beaches|Liberia sun1 Beaches and volcanoes
CUB|Havana sun2 Old town and cigars|Camagüey farm1 Cattle and sugar|Holguín mine1 Nickel|Guantánamo army1 Naval base
LTU|Vilnius tech1 Lasers|Klaipeda port2 Baltic port|Siauliai army1 Air base
BLR|Minsk arms2 Trucks and tractors|Gomel oil1 Oil refinery|Grodno farm1 Fertilizer|Brest port1 Rail gate to Europe
LKA|Colombo port2 Container port|Kandy farm2 Tea|Trincomalee army1 Naval base
URY|Montevideo farm2 Beef and wool|Punta del Este sun1 Beaches|Paysandú farm1 Citrus and beef
PAN|Panama City port3 Canal and banks|Colón port3 Port at the canal|David farm1 Cattle and fruit
TZA|Dar es Salaam port2 Port|Moshi sun1 Kilimanjaro|Mwanza mine1 Gold and fish|Zanzibar sun1 Spices and beaches|Arusha sun1 Safaris|Mtwara oil1 Gas
MMR|Yangon make1 Clothes|Mandalay mine1 Jade|Naypyidaw army1 Army headquarters|Sittwe oil1 Gas
TKM|Mary oil2 Gas|Balkanabat oil1 Oil|Turkmenbashi oil1 Oil refinery|Turkmenabat make1 Cotton
BOL|Santa Cruz farm2 Soybeans and gas|La Paz sun1 City in the sky|Oruro mine1 Tin
AZE|Baku oil3 Oil|Ganja make1 Carpets
UGA|Kampala farm1 Coffee|Jinja oil1 Dam at the source of the Nile
CMR|Douala port2 Port|Garoua farm1 Cotton
JOR|Aqaba port1 Red Sea port|Karak mine1 Potash
TUN|Sfax farm1 Olive oil|Sousse sun1 Beaches|Gabes farm1 Fertilizer
PRY|Asunción farm1 Beef and soy|Ciudad del Este oil2 Itaipú Dam
ZWE|Mutare mine1 Diamonds|Gweru mine1 Chrome|Kwekwe mine1 Gold and steel|Harare farm1 Tobacco
LVA|Riga port2 Baltic port|Ventspils oil1 Oil port
LBY|Benghazi oil1 Oil port|Misrata mine1 Steel|Tobruk oil1 Oil port
KHM|Phnom Penh make2 Clothes|Battambang farm1 Rice|Siem Reap sun2 Temples of Angkor|Sihanoukville port1 Sea port
EST|Tallinn tech2 Digital government|Tartu tech1 University|Narva oil1 Oil shale|Kohtla-Järve oil1 Oil shale|Pärnu sun1 Beaches
BHR|Manama bank2 Banks and aluminum
NPL|Kathmandu sun2 Himalayas|Pokhara sun1 Mountains and lakes
CYP|Limassol port1 Shipping companies
SDN|Port Sudan port1 Red Sea port|Wad Madani farm1 Cotton
ISL|Reykjavik farm1 Fish and hot springs|Akureyri farm1 Fish
GEO|Tbilisi farm1 Wine|Batumi sun1 Beaches and port|Poti port1 Black Sea port
HND|San Pedro Sula make1 Clothes|La Ceiba farm1 Bananas|Choluteca farm1 Melons and shrimp
ZMB|Kitwe mine2 Copper|Ndola mine1 Copper|Kabwe mine1 Lead and zinc
SEN|Dakar port2 Port of West Africa|Kaolack farm1 Peanuts and salt
SLV|San Salvador make1 Clothes|Santa Ana farm1 Coffee
HTI|Port-au-Prince make1 Clothes
BIH|Zenica mine1 Steel|Mostar sun1 Old bridge|Tuzla mine1 Salt and coal
LBN|Beirut bank1 Banks and food
PNG|Port Moresby oil1 Liquid gas|Lae port1 Port|Mount Hagen farm1 Coffee
GUY|Georgetown oil2 Offshore oil|New Amsterdam farm1 Sugar|Linden mine1 Bauxite
MLI|Bamako mine1 Gold trade|Sikasso farm1 Cotton and mangoes|Mopti farm1 Fish and rice
ALB|Durres port1 Port and beaches|Vlore sun1 Beaches
BFA|Ouagadougou sun1 African films|Bobo Dioulasso farm1 Cotton
ARM|Yerevan tech1 Software and brandy|Gyumri army1 Military base
MLT|Valletta port2 Harbor of the knights
SYR|Aleppo make1 Cloth and soap|Homs oil1 Oil refinery|Latakia port1 Port|Tartus army1 Naval base|Deir ez-Zor oil1 Oil
GIN|Conakry mine2 Bauxite port
MNG|Ulaanbaatar mine1 Coal and cashmere|Erdenet mine2 Copper
BEN|Cotonou port1 Port|Parakou farm1 Cotton
TTO|Port of Spain oil2 Gas and Carnival
TCD|Moundou farm1 Cotton
NER|Agadez mine1 Uranium
NIC|Estelí make1 Cigars|Matagalpa farm1 Coffee
KGZ|Osh sun1 Silk Road market
GAB|Port-Gentil oil2 Oil|Franceville mine1 Manganese
MOZ|Maputo mine1 Aluminum and port|Beira port1 Port|Nacala mine1 Coal port
JAM|Kingston sun2 Reggae and port|Montego Bay sun1 Beaches|Mandeville mine1 Bauxite
MDA|Chisinau farm1 Wine|Tiraspol make1 Brandy and cloth
BWA|Gaborone mine2 Diamonds|Lobatse farm1 Beef
MKD|Skopje make1 Car parts
MDG|Toamasina farm1 Vanilla port|Antsirabe make1 Cloth
TJK|Khujand make1 Silk|Bokhtar oil1 Great dams
AFG|Kabul mine1 Gems|Kandahar farm1 Pomegranates|Herat farm1 Saffron|Mazar-i-Sharif make1 Carpets
LAO|Vientiane oil1 Dams on the Mekong|Luang Prabang sun1 Temples|Pakse farm1 Coffee
MWI|Blantyre farm1 Tea and tobacco
PRK|Pyongyang arms2 Rockets and parades|Hamhung make1 Chemicals|Chongjin mine1 Steel|Kanggye arms1 Weapons|Wonsan army1 Naval base
RWA|Kigali tech1 Clean and digital|Ruhengeri sun1 Mountain gorillas
NAM|Walvis Bay port1 Port|Windhoek mine1 Uranium and diamonds
MUS|Port Louis bank2 Finance and sugar
COG|Pointe-Noire oil2 Oil
BHS|Nassau sun2 Beaches and banks
BRN|Bandar Seri Begawan oil2 Oil and gas
MRT|Nouakchott farm1 Fish|Nouadhibou mine2 Iron ore port
SOM|Mogadishu port1 Port|Bosaso farm1 Livestock port
GNQ|Malabo oil2 Oil and gas|Bata oil1 Gas
TGO|Lomé port2 Port
MNE|Podgorica sun1 Mountains and coast
SLE|Freetown port1 Great harbor|Koidu mine1 Diamonds
MDV|Malé sun2 Islands and reefs
BDI|Bujumbura farm1 Coffee
YEM|Sanaa sun1 Old tower houses|Aden port1 Port at the strait|Mukalla oil1 Oil port|Hodeidah port1 Red Sea port
FJI|Suva sun1 Islands|Lautoka farm1 Sugar
SUR|Paramaribo mine1 Gold
LBR|Monrovia farm1 Rubber|Buchanan mine1 Iron ore port
AND|Andorra sun1 Skiing and shops
DJI|Djibouti army2 Foreign bases and port
SOL|Berbera port1 Port
BTN|Thimphu sun1 Monasteries
STP|São Tomé farm1 Cocoa
CPV|Praia sun1 Islands and music
GMB|Banjul farm1 Peanuts
TLS|Dili farm1 Coffee
VUT|Port Vila sun1 Islands
WSM|Apia farm1 Coconuts
COM|Moroni farm1 Vanilla and cloves
SLB|Honiara farm1 Fish and wood
KIR|Tarawa farm1 Fish
MHL|Majuro farm1 Fish
CYN|Famagusta port1 Port and old walls
PSX|Nablus make1 Soap and sweets
BLZ|Belize City sun1 Reef
ERI|Asmara sun1 Modern architecture|Massawa port1 Red Sea port
LSO|Maseru make1 Clothes
GNB|Bissau farm1 Cashew nuts
SWZ|Mbabane farm1 Sugar
KOS|Pristina mine1 Coal and lead` } };
if (typeof module !== 'undefined') module.exports = Sim;
})(this);
