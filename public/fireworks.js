/* CowPimpin' New Year fireworks, 2027.
   Plays on the home page (once per visit, and again on a full refresh) through the end of January 5 (Eastern time), then switches itself off.
   Add ?fireworks to any address to preview it anytime. One file, no outside libraries. */
(function () {
  'use strict';
  var END = Date.UTC(2027, 0, 6, 5, 0, 0); // midnight starting Jan 6, Eastern (EST is UTC-5)
  var YEAR = '2027';
  var LOGO = '/img/logo-light.png';
  var SOUND = '/fireworks-2027.m4a';

  var forced = /[?&]fireworks\b/.test(location.search);
  if (!forced && Date.now() >= END) return;
  if (window.top !== window.self) return;
  if (navigator.webdriver) return;
  if (/bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|slack|preview|lighthouse|headless|pingdom|uptime|monitor|phantom|puppeteer|playwright|selenium/i.test(navigator.userAgent || '')) return;
  if (location.pathname.indexOf('/admin') === 0) return;

  // Home page only. Plays once per visit; after that, only on a full refresh of the home page.
  var home = /^\/(index(\.html)?)?$/.test(location.pathname);
  if (!forced) {
    if (!home) return;
    var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    var reload = nav.type ? nav.type === 'reload' : (performance.navigation && performance.navigation.type === 1);
    var seen = false; try { seen = sessionStorage.getItem('cp-fw-2027') === '1'; } catch (e) {}
    if (seen && !reload) return;
    try { sessionStorage.setItem('cp-fw-2027', '1'); } catch (e) {}
  }

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HEAD = '"Raleway", Arial, sans-serif', BODY = '"Lato", Arial, sans-serif';

  function start() {
    if (document.getElementById('cp-fw')) return;

    // ---------- Styles ----------
    var css = document.createElement('style');
    css.id = 'cp-fw-css';
    css.textContent = [
      '#cp-fw{position:fixed;inset:0;z-index:2147483646;opacity:0;transition:opacity .5s ease;cursor:crosshair;-webkit-tap-highlight-color:transparent;overflow:hidden;touch-action:manipulation}',
      '#cp-fw.in{opacity:1}',
      '#cp-fw.out{opacity:0;transition:opacity 1.4s ease}',
      '#cp-fw.quick-out{opacity:0;transition:opacity .55s ease}',
      '#cp-fw .fw-dim{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(12,8,6,.62) 0%,rgba(10,7,5,.78) 55%,rgba(8,5,3,.86) 100%),linear-gradient(180deg,rgba(0,0,0,0) 55%,rgba(60,26,10,.35) 100%);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px)}',
      '#cp-fw canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
      '#cp-fw .fw-flash{position:absolute;inset:0;opacity:0;pointer-events:none;background:radial-gradient(circle at var(--fx,50%) var(--fy,30%),rgba(255,226,170,.55),rgba(255,190,120,.12) 45%,rgba(0,0,0,0) 75%)}',
      '#cp-fw .fw-msg{position:absolute;left:0;right:0;top:55%;text-align:center;pointer-events:none;padding:0 16px}',
      '#cp-fw .fw-hny{font:800 clamp(34px,6.4vw,72px)/1.05 ' + HEAD + ';color:#FFF6E6;letter-spacing:.01em;text-shadow:0 0 18px rgba(255,190,90,.75),0 0 44px rgba(255,140,40,.45);white-space:nowrap}',
      '#cp-fw .fw-hny span{display:inline-block;opacity:0;transform:translateY(26px) scale(.6)}',
      '#cp-fw .fw-hny span.on{animation:cpfwBounce .62s cubic-bezier(.2,1.6,.4,1) forwards}',
      '#cp-fw .fw-hny .sp{width:.28em}',
      '@keyframes cpfwBounce{0%{opacity:0;transform:translateY(26px) scale(.6)}60%{opacity:1;transform:translateY(-8px) scale(1.08)}100%{opacity:1;transform:none}}',
      '#cp-fw .fw-logo{display:block;margin:clamp(14px,2.6vh,26px) auto 0;width:auto;height:auto;max-width:min(56vw,300px);max-height:min(19vh,165px);opacity:0;transition:opacity 1.2s ease;filter:brightness(0) invert(1) drop-shadow(0 0 10px rgba(255,196,90,.55));animation:cpfwGlow 2.4s ease-in-out infinite}',
      '#cp-fw .fw-logo.on{opacity:1}',
      '@keyframes cpfwGlow{0%,100%{filter:brightness(0) invert(1) drop-shadow(0 0 6px rgba(255,196,90,.35))}50%{filter:brightness(0) invert(1) drop-shadow(0 0 22px rgba(255,190,70,.9))}}',
      '#cp-fw .fw-year{font:800 clamp(64px,17vw,210px)/1 ' + HEAD + ';color:#FFD98A;text-shadow:0 0 24px rgba(255,190,80,.7);opacity:0;transition:opacity 1s ease;margin-bottom:10px}',
      '#cp-fw .fw-year.on{opacity:1}',
      '#cp-fw .fw-x{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.35);color:#fff;font:400 26px/1 ' + BODY + ';cursor:pointer;display:flex;align-items:center;justify-content:center}',
      '#cp-fw .fw-x:hover,#cp-fw .fw-go:hover,#cp-fw .fw-snd:hover{background:rgba(255,255,255,.16)}',
      '#cp-fw .fw-bottom{position:absolute;left:0;right:0;bottom:max(22px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:12px;pointer-events:none}',
      '#cp-fw .fw-go{pointer-events:auto;border:1px solid rgba(255,255,255,.45);background:rgba(0,0,0,.35);color:#fff;border-radius:999px;padding:12px 22px;font:700 14px ' + HEAD + ';letter-spacing:1.5px;text-transform:uppercase;cursor:pointer}',
      '#cp-fw .fw-hint{font:400 14px ' + BODY + ';color:rgba(255,240,220,.78);letter-spacing:.02em}',
      '#cp-fw .fw-snd{position:absolute;top:max(14px,env(safe-area-inset-top));left:max(14px,env(safe-area-inset-left));border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.35);color:#fff;border-radius:999px;padding:9px 14px;font:700 13px ' + BODY + ';cursor:pointer}',
      '#cp-fw button:focus-visible{outline:2px solid #FFD98A;outline-offset:3px}',
      '.cp-fw-lock,.cp-fw-lock body{overflow:hidden!important}',
      '@media (max-height:700px){#cp-fw .fw-msg{top:53%}#cp-fw .fw-logo{max-height:15vh}}',
      '@media (max-width:560px){#cp-fw .fw-msg{top:54%}#cp-fw .fw-hint{font-size:13px}}',
    ].join('\n');
    document.head.appendChild(css);

    // ---------- Overlay ----------
    var root = document.createElement('div');
    root.id = 'cp-fw';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Happy New Year from CowPimpin’');
    var word = 'Happy New Year';
    var letters = word.split('').map(function (c) { return c === ' ' ? '<span class="sp"> </span>' : '<span>' + c + '</span>'; }).join('');
    root.innerHTML =
      '<div class="fw-dim"></div><canvas aria-hidden="true"></canvas><div class="fw-flash"></div>' +
      '<div class="fw-msg">' + (reduce ? '<div class="fw-year">' + YEAR + '</div>' : '') +
      '<div class="fw-hny" aria-label="Happy New Year">' + letters + '</div>' +
      '<img class="fw-logo" src="' + LOGO + '" alt="CowPimpin’"></div>' +
      '<button type="button" class="fw-x" aria-label="Close">×</button>' +
      '<button type="button" class="fw-snd" hidden>🔊 Sound on</button>' +
      '<div class="fw-bottom"><button type="button" class="fw-go">Continue to site →</button>' +
      (reduce ? '' : '<div class="fw-hint">Tap anywhere to launch a firework</div>') + '</div>';
    document.body.appendChild(root);
    document.documentElement.classList.add('cp-fw-lock');

    var canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d');
    var flashEl = root.querySelector('.fw-flash');
    var hny = root.querySelectorAll('.fw-hny span:not(.sp)');
    var logo = root.querySelector('.fw-logo');
    var sndBtn = root.querySelector('.fw-snd');

    // Hide floating cart, chat and call buttons while the show is up.
    var hidden = [];
    function hideFloaters() {
      var all = document.body.querySelectorAll('body > *, body > * > *');
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (el === root || root.contains(el) || el.dataset.cpFwHid) continue;
        var cs = getComputedStyle(el);
        if (cs.position === 'fixed' && cs.visibility !== 'hidden') {
          el.dataset.cpFwHid = '1'; hidden.push([el, el.style.visibility]); el.style.visibility = 'hidden';
        }
      }
    }
    hideFloaters();
    var hideTimer = setInterval(hideFloaters, 700);

    // ---------- Sound ----------
    var audio = null, soundOn = false;
    if (!reduce) {
      audio = new Audio(SOUND);
      audio.preload = 'auto';
      audio.volume = 0.5;
    }
    function playSound() {
      if (!audio || soundOn || closing) return;
      var p = audio.play();
      if (p && p.then) p.then(function () { soundOn = true; sndBtn.hidden = true; removeUnlock(); }).catch(function () { sndBtn.hidden = false; });
      else { soundOn = true; }
    }
    function unlock() { playSound(); }
    function removeUnlock() { ['pointerdown', 'keydown', 'touchend'].forEach(function (t) { window.removeEventListener(t, unlock, true); }); }
    if (audio) {
      ['pointerdown', 'keydown', 'touchend'].forEach(function (t) { window.addEventListener(t, unlock, true); });
      sndBtn.addEventListener('click', function (e) { e.stopPropagation(); playSound(); });
    }
    function fadeSound(ms) {
      if (!audio) return;
      var v0 = audio.volume, t0 = performance.now();
      (function step() {
        var k = Math.min(1, (performance.now() - t0) / ms);
        try { audio.volume = Math.max(0, v0 * (1 - k)); } catch (e) {}
        if (k < 1) requestAnimationFrame(step); else { audio.pause(); }
      })();
    }

    // ---------- Canvas ----------
    var W = 0, H = 0, DPR = 1;
    function size() {
      W = window.innerWidth; H = window.innerHeight;
      DPR = Math.min(window.devicePixelRatio || 1, W < 700 ? 1.5 : 2);
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    size();
    window.addEventListener('resize', size);
    var small = W < 700;
    var SCALE = Math.max(0.62, Math.min(1.25, Math.min(W, H * 1.3) / 900));
    var MAXP = small ? 1700 : 3200;

    var PALETTE = [[255, 214, 120], [255, 90, 70], [120, 200, 255], [255, 255, 255], [180, 120, 255], [110, 255, 160], [255, 150, 60], [255, 120, 200]];
    var GOLD = [255, 205, 110];
    var parts = [], rockets = [], flash = 0, flashX = 0.5, flashY = 0.3;

    function P(o) { parts.length < MAXP && parts.push(o); return o; }
    function spark(x, y, vx, vy, c, opt) {
      opt = opt || {};
      return P({ x: x, y: y, px: x, py: y, vx: vx, vy: vy, c: c, life: 1, decay: opt.decay || (0.011 + Math.random() * 0.008), g: opt.g == null ? 0.06 : opt.g,
        drag: opt.drag || 0.985, w: opt.w || 2, tw: opt.tw || 0, split: opt.split || 0, trail: opt.trail || 0, kind: opt.kind || 0 });
    }

    function doFlash(x, y, amt) { flash = Math.min(1, flash + amt); flashX = x / W; flashY = y / H; }

    // Shell types
    function burst(type, x, y, color, big) {
      var s = SCALE * (big ? 1.45 : 1), n, i, a, sp, c = color || PALETTE[(Math.random() * PALETTE.length) | 0];
      doFlash(x, y, big ? 0.55 : 0.28);
      if (type === 'peony') {
        n = small ? 70 : 110;
        for (i = 0; i < n; i++) { a = Math.random() * Math.PI * 2; sp = (Math.random() * 0.6 + 0.6) * 4.6 * s; spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, c, { w: 2.4 }); }
      } else if (type === 'chrys') {
        n = small ? 90 : 140;
        for (i = 0; i < n; i++) { a = (i / n) * Math.PI * 2 + Math.random() * 0.05; sp = (0.85 + Math.random() * 0.25) * 5 * s; spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, c, { w: 1.6, decay: 0.009, trail: 1 }); }
      } else if (type === 'willow') {
        n = small ? 80 : (big ? 170 : 120);
        for (i = 0; i < n; i++) { a = Math.random() * Math.PI * 2; sp = (Math.random() * 0.5 + 0.5) * 4.2 * s; spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 0.6, GOLD, { w: 1.8, decay: 0.0042 + Math.random() * 0.002, g: 0.035, drag: 0.972, trail: 2, tw: 0.25 }); }
      } else if (type === 'ring') {
        n = small ? 50 : 72; var tilt = Math.random() * Math.PI, sq = 0.35 + Math.random() * 0.55;
        for (i = 0; i < n; i++) { a = (i / n) * Math.PI * 2; var rx = Math.cos(a) * 4.8 * s, ry = Math.sin(a) * 4.8 * s * sq;
          spark(x, y, rx * Math.cos(tilt) - ry * Math.sin(tilt), rx * Math.sin(tilt) + ry * Math.cos(tilt), c, { w: 2.4, decay: 0.012 }); }
      } else if (type === 'heart') {
        n = small ? 60 : 84; var hc = [255, 80, 110];
        for (i = 0; i < n; i++) { var t = (i / n) * Math.PI * 2;
          var hx = 16 * Math.pow(Math.sin(t), 3), hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          spark(x, y, hx * 0.3 * s, hy * 0.3 * s, hc, { w: 2.4, decay: 0.011, g: 0.03, drag: 0.975 }); }
      } else if (type === 'crossette') {
        n = small ? 14 : 20;
        for (i = 0; i < n; i++) { a = (i / n) * Math.PI * 2; sp = 4.4 * s; spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, c, { w: 2.6, decay: 0.016, split: 1 }); }
      } else if (type === 'glitter') {
        n = small ? 80 : 120;
        for (i = 0; i < n; i++) { a = Math.random() * Math.PI * 2; sp = Math.random() * 4.4 * s + 1; spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, [255, 240, 210], { w: 1.6, decay: 0.008, tw: 1 }); }
      } else if (type === 'palm') {
        n = small ? 8 : 11;
        for (i = 0; i < n; i++) { a = -Math.PI / 2 + (i / n - 0.5) * Math.PI * 1.7 + (Math.random() - 0.5) * 0.2; sp = (5 + Math.random()) * s;
          spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, GOLD, { w: 3.4, decay: 0.0085, g: 0.07, drag: 0.982, trail: 3 }); }
      }
      // a few bright core sparks
      for (i = 0; i < (big ? 18 : 8); i++) { a = Math.random() * Math.PI * 2; sp = Math.random() * 1.6; spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, [255, 250, 235], { w: 3, decay: 0.05 }); }
    }

    var TYPES = ['peony', 'chrys', 'willow', 'ring', 'heart', 'crossette', 'glitter', 'palm'];
    function rocket(tx, ty, type, color, big, onBurst) {
      var x0 = tx + (Math.random() - 0.5) * W * 0.08, y0 = H + 10;
      var frames = 52 + Math.random() * 14;
      rockets.push({ x: x0, y: y0, px: x0, py: y0, vx: (tx - x0) / frames, vy: (ty - y0) / frames, tx: tx, ty: ty, f: 0, n: frames,
        type: type || TYPES[(Math.random() * TYPES.length) | 0], c: color, big: big, cb: onBurst });
    }

    // ---------- "2027" formed from sparks ----------
    var yearPts = [], yearState = 0, yearT0 = 0;
    function sampleYear() {
      var fs = Math.min(W * 0.36, H * 0.3, 280);
      var oc = document.createElement('canvas'), ow = Math.ceil(fs * 2.8), oh = Math.ceil(fs * 1.2);
      oc.width = ow; oc.height = oh;
      var o = oc.getContext('2d');
      o.fillStyle = '#fff'; o.textAlign = 'center'; o.textBaseline = 'middle';
      o.font = '800 ' + fs + 'px ' + HEAD;
      o.fillText(YEAR, ow / 2, oh / 2);
      var d = o.getImageData(0, 0, ow, oh).data, step = Math.max(3, Math.round(fs / (small ? 20 : 30))), pts = [];
      for (var y = 0; y < oh; y += step) for (var x = 0; x < ow; x += step) if (d[(y * ow + x) * 4 + 3] > 140) pts.push([x - ow / 2, y - oh / 2]);
      var cx = W / 2, cy = H * (small ? 0.36 : 0.34);
      yearPts = pts.map(function (p) { return [cx + p[0], cy + p[1]]; });
    }
    var yearSparks = [];
    function formYear(x, y) {
      yearState = 1; yearT0 = performance.now();
      doFlash(x, y, 0.7);
      yearSparks = yearPts.map(function (p) {
        var a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 7;
        return { x: x, y: y, px: x, py: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, tx: p[0], ty: p[1], life: 1, ph: Math.random() * 6.28, held: false };
      });
      burst('glitter', x, y, null, true);
    }
    function releaseYear() {
      yearState = 2;
      yearSparks.forEach(function (s) { s.vx = (Math.random() - 0.5) * 1.6; s.vy = Math.random() * -1.2; });
    }

    // ---------- Loop ----------
    var last = performance.now(), running = true;
    function frame(now) {
      if (!running) return;
      var dt = Math.min(2.2, (now - last) / 16.67); last = now;
      // fade trails softly
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,' + (0.2 * dt).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // rockets
      for (var i = rockets.length - 1; i >= 0; i--) {
        var r = rockets[i];
        r.px = r.x; r.py = r.y; r.f += dt;
        var k = Math.min(1, r.f / r.n), ease = 1 - Math.pow(1 - k, 2.2);
        r.x = (r.tx - r.vx * r.n) + r.vx * r.n * ease;
        r.y = (r.ty - r.vy * r.n) + r.vy * r.n * ease;
        ctx.strokeStyle = 'rgba(255,220,170,0.9)'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(r.px, r.py); ctx.lineTo(r.x, r.y); ctx.stroke();
        if (Math.random() < 0.9) spark(r.x, r.y, (Math.random() - 0.5) * 0.8, Math.random() * 1.2 + 0.3, [255, 190, 120], { w: 1.3, decay: 0.05, g: 0.02 });
        if (k >= 1) { rockets.splice(i, 1); if (r.cb) r.cb(r.x, r.y); else burst(r.type, r.x, r.y, r.c, r.big); }
      }

      // sparks
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.px = p.x; p.py = p.y;
        p.vx *= Math.pow(p.drag, dt); p.vy = p.vy * Math.pow(p.drag, dt) + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.life -= p.decay * dt;
        if (p.split && p.life < 0.55) {
          p.split = 0; p.life = 0;
          for (var q = 0; q < 4; q++) { var a = q * Math.PI / 2 + Math.PI / 4; spark(p.x, p.y, Math.cos(a) * 2.4 * SCALE + p.vx * 0.3, Math.sin(a) * 2.4 * SCALE + p.vy * 0.3, p.c, { w: 1.8, decay: 0.022 }); }
        }
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        var al = p.life;
        if (p.tw) al *= (Math.random() < p.tw * 0.5 ? 0.15 : 1);
        ctx.strokeStyle = 'rgba(' + p.c[0] + ',' + p.c[1] + ',' + p.c[2] + ',' + al.toFixed(3) + ')';
        ctx.lineWidth = p.w * (0.5 + p.life * 0.6);
        ctx.beginPath(); ctx.moveTo(p.px - p.vx * p.trail * 0.6, p.py - p.vy * p.trail * 0.6); ctx.lineTo(p.x, p.y); ctx.stroke();
      }

      // the year
      if (yearState) {
        var t = (now - yearT0) / 1000;
        ctx.fillStyle = 'rgba(255,214,130,1)';
        for (i = 0; i < yearSparks.length; i++) {
          var s = yearSparks[i];
          s.px = s.x; s.py = s.y;
          if (yearState === 1) {
            if (t < 0.35) { s.vx *= 0.93; s.vy *= 0.93; s.x += s.vx * dt; s.y += s.vy * dt; }
            else { var f = Math.min(1, (t - 0.35) / 0.9), pull = 0.06 + f * 0.16; s.x += (s.tx - s.x) * pull * dt; s.y += (s.ty - s.y) * pull * dt; }
            var sh = 0.55 + 0.45 * Math.sin(now / 140 + s.ph);
            ctx.strokeStyle = 'rgba(255,' + (200 + (sh * 40 | 0)) + ',' + (110 + (sh * 60 | 0)) + ',' + (0.55 + sh * 0.45).toFixed(2) + ')';
            ctx.lineWidth = (small ? 2.4 : 3.4) * (0.8 + sh * 0.4);
          } else {
            s.vy += 0.09 * dt; s.vx *= 0.99; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= 0.011 * dt;
            ctx.strokeStyle = 'rgba(255,210,120,' + Math.max(0, s.life).toFixed(2) + ')';
            ctx.lineWidth = 2.4 * Math.max(0.3, s.life);
          }
          ctx.beginPath(); ctx.moveTo(s.px, s.py); ctx.lineTo(s.x + 0.01, s.y + 0.01); ctx.stroke();
        }
        if (yearState === 2 && t > 12) { yearState = 0; yearSparks = []; }
      }

      // sky flash
      if (flash > 0.005) {
        flashEl.style.setProperty('--fx', (flashX * 100).toFixed(1) + '%');
        flashEl.style.setProperty('--fy', (flashY * 100).toFixed(1) + '%');
        flashEl.style.opacity = flash.toFixed(3);
        flash *= Math.pow(0.86, dt);
      } else if (flashEl.style.opacity !== '0') flashEl.style.opacity = '0';

      requestAnimationFrame(frame);
    }

    // ---------- Sequence ----------
    var timers = [];
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    var closing = false, closeAt = 0, lastTap = 0;
    function side(i) { return i % 2 ? W * (0.7 + Math.random() * 0.2) : W * (0.1 + Math.random() * 0.2); }
    function skyY() { return H * (0.12 + Math.random() * 0.22); }

    function showMessage() {
      hny.forEach(function (el, i) { setTimeout(function () { el.classList.add('on'); }, i * 70); });
      setTimeout(function () { logo.classList.add('on'); }, hny.length * 70 + 300);
    }

    function close(quick) {
      if (closing) return;
      closing = true;
      timers.forEach(clearTimeout);
      root.classList.remove('in'); root.classList.add(quick ? 'quick-out' : 'out');
      fadeSound(quick ? 600 : 1400);
      removeUnlock();
      setTimeout(function () {
        running = false;
        clearInterval(hideTimer);
        hidden.forEach(function (h) { h[0].style.visibility = h[1]; delete h[0].dataset.cpFwHid; });
        document.documentElement.classList.remove('cp-fw-lock');
        window.removeEventListener('resize', size);
        document.removeEventListener('keydown', onKey);
        root.remove(); css.remove();
      }, quick ? 600 : 1450);
    }
    function onKey(e) { if (e.key === 'Escape') close(true); }
    document.addEventListener('keydown', onKey);
    root.querySelector('.fw-x').addEventListener('click', function (e) { e.stopPropagation(); close(true); });
    root.querySelector('.fw-go').addEventListener('click', function (e) { e.stopPropagation(); close(true); });

    // Wait until the show has been quiet for a bit, then fade out.
    function scheduleClose(ms) {
      closeAt = Math.max(closeAt, performance.now() + ms);
      (function check() {
        if (closing) return;
        var left = closeAt - performance.now();
        if (left <= 0) close(false); else timers.push(setTimeout(check, Math.min(left, 400)));
      })();
    }

    requestAnimationFrame(function () { root.classList.add('in'); });
    playSound();
    root.querySelector('.fw-go').focus({ preventScroll: true });

    if (reduce) {
      // Calm version: the message and logo, no fireworks.
      at(200, function () { root.querySelector('.fw-year').classList.add('on'); });
      at(700, function () { hny.forEach(function (el) { el.style.opacity = 1; el.style.transform = 'none'; }); logo.classList.add('on'); });
      scheduleClose(7000);
      return;
    }

    // Taps launch a firework where they tap and keep the show going.
    root.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      var now = performance.now();
      if (now - lastTap < 90) return; lastTap = now;
      rocket(e.clientX, Math.min(e.clientY, H * 0.9), null, null, Math.random() < 0.25);
      if (!closing) closeAt = Math.max(closeAt, now + 3500);
    });

    requestAnimationFrame(frame);
    var fontReady = document.fonts && document.fonts.load ? document.fonts.load('800 120px Raleway').catch(function () {}) : Promise.resolve();
    Promise.race([fontReady, new Promise(function (r) { setTimeout(r, 900); })]).then(sampleYear);

    // 1. opening shells
    at(250, function () { rocket(W * 0.24, H * 0.24, 'peony'); });
    at(750, function () { rocket(W * 0.78, H * 0.2, 'chrys'); });
    // 2. big gold shell spells the year
    at(1300, function () {
      if (!yearPts.length) sampleYear();
      rocket(W / 2, H * 0.16, 'willow', GOLD, true, function (x, y) { formYear(x, y); });
    });
    // 3 & 4. message and logo
    at(3300, showMessage);
    // 5. alternating shells
    var types = ['ring', 'heart', 'crossette', 'palm', 'glitter', 'peony', 'chrys'];
    for (var j = 0; j < 7; j++) (function (j) { at(3700 + j * 620, function () { rocket(side(j), skyY(), types[j % types.length]); }); })(j);
    // the year falls away
    at(8000, releaseYear);
    // 6. grand finale
    for (var f = 0; f < 14; f++) (function (f) { at(8000 + f * 140, function () { rocket(W * (0.1 + Math.random() * 0.8), H * (0.1 + Math.random() * 0.3), TYPES[(Math.random() * TYPES.length) | 0], null, Math.random() < 0.3); }); })(f);
    at(10100, function () { rocket(W / 2, H * 0.14, 'willow', GOLD, true); });
    // 7. fade out (about 13s total), later if they're still tapping
    at(11000, function () { scheduleClose(600); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
