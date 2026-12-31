// CowPimpin' site stats. First-party, no cookies, no names or emails.
// A random visitor id lives in this browser so returning visitors can be told apart.
(function () {
  try {
    if (location.pathname.indexOf('/admin') === 0) return;
    if (localStorage.getItem('cp-no-track') === '1') return; // the team's own visits don't count
  } catch (e) { return; }

  var URL_T = '/api/t';
  var rnd = function () { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); };
  var isNew = false, vid, sid;
  try {
    vid = localStorage.getItem('cp-v');
    if (!vid) { vid = rnd(); localStorage.setItem('cp-v', vid); isNew = true; }
    var last = Number(sessionStorage.getItem('cp-st') || 0);
    sid = sessionStorage.getItem('cp-s');
    if (!sid || Date.now() - last > 30 * 60 * 1000) { sid = rnd(); sessionStorage.setItem('cp-s', sid); }
    sessionStorage.setItem('cp-st', String(Date.now()));
  } catch (e) { vid = rnd(); sid = rnd(); }

  var path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  var q = new URLSearchParams(location.search);
  var viewId = null, queue = [];
  var visibleSince = document.visibilityState === 'visible' ? Date.now() : null, activeMs = 0, maxScroll = 0;

  function send(body, beacon) {
    var data = JSON.stringify(body);
    if (beacon && navigator.sendBeacon) { try { if (navigator.sendBeacon(URL_T, new Blob([data], { type: 'text/plain' }))) return Promise.resolve(); } catch (e) {} }
    return fetch(URL_T, { method: 'POST', body: data, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).then(function (r) { return r.json(); }).catch(function () {});
  }
  function docH() { return Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0); }
  function ev(kind, label, x, y, beacon) {
    var b = { t: 'ev', id: viewId, v: vid, s: sid, p: path, k: kind, l: label ? String(label).replace(/\s+/g, ' ').trim().slice(0, 120) : null,
      x: x, y: y, w: document.documentElement.clientWidth, h: docH() };
    if (!viewId && !beacon) { queue.push(b); return; }
    send(b, beacon);
  }

  send({ t: 'view', v: vid, s: sid, n: isNew, p: path, ti: document.title, r: document.referrer, w: screen.width,
    l: navigator.language, us: q.get('utm_source') || q.get('src'), um: q.get('utm_medium'), uc: q.get('utm_campaign') })
    .then(function (r) {
      viewId = r && r.id; while (queue.length) { var b = queue.shift(); b.id = viewId; send(b); }
    });

  // Scroll depth and time actually looking at the page.
  function onScroll() {
    var h = docH() - window.innerHeight;
    var pct = h > 0 ? Math.round((window.scrollY / h) * 100) : 100;
    if (pct > maxScroll) maxScroll = Math.min(100, pct);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(onScroll, 500);
  function flush() {
    if (visibleSince) { activeMs += Date.now() - visibleSince; visibleSince = null; }
    if (viewId) send({ t: 'end', id: viewId, d: activeMs, sc: maxScroll, h: docH() }, true);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(); else visibleSince = Date.now();
  });
  window.addEventListener('pagehide', flush);
  // Save progress every 15 seconds too, in case the browser skips the leave event (common on iPhone).
  setInterval(function () {
    if (!viewId || document.visibilityState !== 'visible') return;
    var ms = activeMs + (visibleSince ? Date.now() - visibleSince : 0);
    send({ t: 'end', id: viewId, d: ms, sc: maxScroll, h: docH() });
  }, 15000);

  // What people tap, and where on the page (for the heat map).
  function labelOf(el) {
    return el.getAttribute('aria-label') || el.getAttribute('title') || (el.innerText || el.textContent || '').trim().slice(0, 80) || el.getAttribute('href') || el.tagName.toLowerCase();
  }
  document.addEventListener('click', function (e) {
    if (!e.isTrusted || (!e.pageX && !e.pageY)) return; // clicks made by scripts, not people
    var t = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
    if (!t) return;
    var path0 = e.composedPath ? e.composedPath() : [];
    var x = e.pageX / Math.max(1, document.documentElement.clientWidth), y = Math.round(e.pageY);
    var a = t.closest('a,button,[role=button],summary');
    var kind = 'tap', label = null;
    var inShop = path0.some(function (n) { return n.classList && (n.classList.contains('shop-embed') || n.classList.contains('listings-bare')); });
    if (inShop) {
      // A HerdYard listing card: name it by its heading.
      var card = null;
      for (var i = 0; i < path0.length && i < 12; i++) { var n = path0[i]; if (n.querySelector && n.querySelector('h2,h3,h4')) { card = n; break; } }
      kind = 'listing'; label = card ? card.querySelector('h2,h3,h4').textContent : (a ? labelOf(a) : 'Listing');
    } else if (a) {
      var href = a.getAttribute('href') || '';
      label = labelOf(a);
      if (/^tel:/i.test(href)) kind = 'call';
      else if (/^sms:/i.test(href)) kind = 'text';
      else if (/^mailto:/i.test(href)) kind = 'email';
      else if (/facebook\.com|instagram\.com|tiktok\.com|youtube\.com|x\.com|twitter\.com/i.test(href)) kind = 'social';
      else if (/herdyard\.com/i.test(href)) kind = 'herdyard';
      else if (/^https?:/i.test(href) && a.hostname !== location.hostname) kind = 'outbound';
      else if (href) kind = 'link';
      else kind = 'button';
    }
    ev(kind, label, Math.round(x * 1000) / 1000, y);
  }, true);

  // Forms: started, sent, and leads that went through.
  var started = [], lastForm = null;
  function formName(f) {
    var box = f.closest('dialog,[role=dialog],.pop,section,.modal,main') || f;
    var h = box.querySelector('h1,h2,h3') || document.querySelector('h1');
    return ((h && h.textContent) || f.getAttribute('aria-label') || 'Form').replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  document.addEventListener('focusin', function (e) {
    var f = e.target.closest && e.target.closest('form');
    if (f) lastForm = f;
    if (f && started.indexOf(f) < 0) { started.push(f); ev('form_start', formName(f)); }
  });
  document.addEventListener('submit', function (e) { if (e.target.tagName === 'FORM') ev('form_submit', formName(e.target)); }, true);
  if (window.fetch) {
    var real = window.fetch;
    window.fetch = function (u, o) {
      var p = real.apply(this, arguments);
      if (String(u).indexOf('/api/public/inquiry') >= 0) {
        var kind = 'Contact';
        try { var b = JSON.parse(o && o.body || '{}'); kind = b.form === 'sell' || b.looking_to === 'Sell cattle' ? 'Seller' : b.form === 'refer' ? 'Referral' : /buy/i.test(b.looking_to || '') ? 'Buyer' : 'Contact'; } catch (e) {}
        var fname = lastForm ? formName(lastForm) : 'Form';
        p.then(function (r) { if (r.ok) { ev('lead', kind); ev('form_sent', fname); } }).catch(function () {});
      }
      return p;
    };
  }

  // Which home page sections people actually reach.
  if ('IntersectionObserver' in window) {
    var seen = {};
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting && !seen[x.target.id]) { seen[x.target.id] = 1; ev('section', x.target.id); } });
    }, { threshold: 0.35 });
    document.querySelectorAll('section[id],footer[id]').forEach(function (s) { io.observe(s); });
  }
})();
