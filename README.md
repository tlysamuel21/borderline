# Borderline

A world strategy game on a map of real countries and cities. Lead flag soldiers and fleets, move borders bit by bit, build up your country and make allies. Start in today's world or on 1 September 1939, with the borders, countries, alliances and armies of that day. It is played sideways, on a phone or a computer.

## Put it on an iPhone

1. Open the link of the game in Safari. Only people who have the link can see it, and search engines are asked to stay away.
2. Open Safari's menu for this page. In iOS 27 that is the small button at the left end of the address bar, in iOS 26 the three dots at the right end. Older versions have the Share button right in the bar.
3. Tap Share, then Add to Home Screen, then Add. If Add to Home Screen is missing, tap View More first.
4. Open it once from the Home Screen while you have internet. From then on it also works without.

New versions arrive by themselves the next time the game is opened with internet. Saved games stay on the phone.

## What is in here

Everything is plain HTML, CSS and JavaScript, without a build step or outside services. `index.html` is the page, `sim.js` holds the rules, `war.js` the armies, `sea.js` the ships, `gen.js` the computer players, `eco.js` and `tree.js` supplies and research, `y1939.js`, `past.js` and `story.js` the start in 1939, `map.js` and `pins.js` draw the map and the soldiers, `ui.js`, `cmd.js` and `views.js` are the screens. `phone.js` and `sw.js` keep the game on the phone.

## Where the data comes from

Map, cities, rivers and names: Natural Earth. Heights: NOAA and USGS. Land cover: ESA WorldCover 2021 (contains modified Copernicus Sentinel data) and climate: NASA POWER, both CC BY 4.0 and simplified. Economies: IMF. Soldiers and populations: Wikipedia and the United Nations. Military spending and nuclear weapons: SIPRI. Numbers of tanks, guns, aircraft, ships and drones and the economies of cities are rounded estimates. Flags: flag-icons.

The start in 1939: populations and economies follow the Maddison Project Database 2020 by Jutta Bolt and Jan Luiten van Zanden (CC BY 4.0, rounded). Soldiers and military spending follow the Correlates of War project and the studies of Mark Harrison. The borders are drawn for this game on the map of Natural Earth. Front lines, equipment, city sizes and who likes whom are estimates.

Fonts: Archivo and Archivo Narrow. Licences: `licenses.txt`.
