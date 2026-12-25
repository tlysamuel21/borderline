// Only in the version for phones: it keeps the game on the phone, brings new versions, shows how to put it on the Home Screen, and keeps the screen on during play.
'use strict';
{ const nav = navigator, apple = /iPhone|iPod|iPad/.test(nav.userAgent) || /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1, own = nav.standalone === true || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches, app = document.getElementById('app'), SKIP = 'borderline-here';

  // ---------- on the phone, and up to date ----------
  let next = null, ready = false; const swap = () => { if (next) { const w = next; next = null; w.postMessage('go'); } }, idle = () => typeof UI === 'undefined' || !UI.playing;
  const stored = () => { if (ready) return; ready = true; nav.storage?.persist?.().catch(() => {}); if (own && !localStorage.getItem('borderline-kept')) { try { localStorage.setItem('borderline-kept', '1'); } catch {} say('The game is on your phone now. It also works without internet.'); } };
  if (nav.serviceWorker && isSecureContext) { let had = !!nav.serviceWorker.controller; nav.serviceWorker.register('sw.js').then(r => {
      const watch = w => { if (!w) return; const see = () => { if (w.state === 'installed' && nav.serviceWorker.controller) { next = w; if (idle()) swap(); } else if (w.state === 'activated') stored(); }; w.addEventListener('statechange', see); see(); };
      watch(r.waiting || r.installing || r.active); r.addEventListener('updatefound', () => watch(r.installing)); let t = Date.now(), away = 0;
      document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); return; } if (away && Date.now() - away > 3e4) swap(); if (Date.now() - t > 36e5) { t = Date.now(); r.update().catch(() => {}); } }); }).catch(e => console.warn('offline copy', e));
    nav.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; }); } // the game saves when the page goes, and goes on where it was
  let free = 0; function say(text) { const now = Date.now(), wait = Math.max(0, free - now); free = now + wait + 7300; setTimeout(() => { const e = document.createElement('div'); e.className = 'told'; e.setAttribute('role', 'status'); e.textContent = text; app.append(e); setTimeout(() => e.remove(), 7000); }, wait); } // one after the other

  // ---------- the screen stays on while the game runs ----------
  let lock = null; setInterval(async () => { const on = typeof UI !== 'undefined' && UI.run && UI.playing && !document.hidden; try { if (on && !lock) { lock = 'soon'; lock = await nav.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null); } else if (!on && lock?.release) { const l = lock; lock = null; l.release(); } } catch { lock = null; } }, 4000);

  // ---------- iOS 27 forgets a strip of the screen when an app starts or comes back sideways. Turning the phone upright and back brings it back ----------
  if (own && /iPhone|iPod/.test(nav.userAgent)) { let n = 0; const t = setInterval(() => { n = !document.hidden && innerWidth > innerHeight && Math.min(screen.width, screen.height) - innerHeight > 40 ? n + 1 : 0; if (n < 3) return; clearInterval(t); try { if (localStorage.getItem('borderline-strip')) return; localStorage.setItem('borderline-strip', '1'); } catch {} say('An empty strip at the edge? Hold the phone upright for a moment and turn it back. Then the game fills the screen.'); }, 1000); }

  // ---------- how to get it onto the Home Screen ----------
  if (apple && !own) {
    splash(); let skip = false; try { skip = sessionStorage.getItem(SKIP) === '1'; } catch {}
    if (!skip) { const pad = /iPad|Macintosh/.test(nav.userAgent), e = document.createElement('div'); e.id = 'hold'; const pic = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, SHARE = 'M12 15V3M8 6.500L12 2.500l4 4M7 10H5.500v11h13V10H17', PLUS = 'M4 4h16v16H4zM12 8.500v7M8.500 12h7';
      e.innerHTML = `<div><img src="icon-180.png" alt="" width="92" height="92"><h1>Borderline</h1><p>Put it on your Home Screen. Then it opens like any other app, full screen and also without internet.</p><ol><li><b>Tap Share ${pic(SHARE)}</b><span>${pad ? 'It is at the top of Safari.' : 'It is at the bottom of Safari. If you only see three dots, tap those first.'}</span></li><li><b>Tap Add to Home Screen ${pic(PLUS)}</b><span>You may have to scroll down or tap More.</span></li><li><b>Tap Add</b><span>Leave “Open as Web App” on, and open it once while you have internet.</span></li></ol><button>Play here instead</button><small>Can’t find it? Open this page in the Safari app first.</small></div>`;
      e.querySelector('button').onclick = () => { try { sessionStorage.setItem(SKIP, '1'); } catch {} e.remove(); }; document.body.append(e); } }
  function splash() { // the picture while the app opens. The iPhone wants one that is exactly as large as its screen, so it is drawn here
    const im = new Image(); im.onload = () => { const r = devicePixelRatio, a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height); for (const [w, h, o] of [[a, b, 'portrait'], [b, a, 'landscape']]) { const c = document.createElement('canvas'); c.width = w * r; c.height = h * r; const x = c.getContext('2d'), s = 120 * r, q = s * .225, X = (c.width - s) / 2, Y = (c.height - s) / 2; x.fillStyle = '#0b333a'; x.fillRect(0, 0, c.width, c.height); x.beginPath(); x.moveTo(X + q, Y); x.arcTo(X + s, Y, X + s, Y + s, q); x.arcTo(X + s, Y + s, X, Y + s, q); x.arcTo(X, Y + s, X, Y, q); x.arcTo(X, Y, X + s, Y, q); x.clip(); x.drawImage(im, X, Y, s, s);
        const l = document.createElement('link'); l.rel = 'apple-touch-startup-image'; l.media = `(orientation: ${o})`; l.href = c.toDataURL('image/png'); document.head.append(l); } }; im.src = 'icon-512.png'; }
}
