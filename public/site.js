// Menu toggle for small screens
(function () {
  var btn = document.getElementById('menuBtn');
  var nav = document.getElementById('nav');
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
    btn.textContent = open ? 'Close' : 'Menu';
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.textContent = 'Menu'; }
  });

  // If HerdYard's listings don't load (blocked or none), collapse their spot so there's no gap.
  var lst = document.querySelector('.listings-bare');
  function checkListings() {
    if (!lst) return;
    var inner = lst.querySelector('.wrap');
    var shown = Array.prototype.some.call(inner.children, function (n) { return n.tagName !== 'SCRIPT' && n.tagName !== 'NOSCRIPT' && n.offsetHeight > 20; });
    lst.classList.toggle('is-empty', !shown);
  }
  lst && lst.classList.add('is-empty');
  if (lst && 'MutationObserver' in window) new MutationObserver(checkListings).observe(lst, { childList: true, subtree: true });
  window.addEventListener('load', function () { checkListings(); setTimeout(checkListings, 2500); });

  // Cattle page: hide the "loading" note once HerdYard's listings appear.
  var shop = document.querySelector('.shop-embed');
  function checkShop() {
    if (!shop) return;
    var w = shop.querySelector('.wrap');
    var shown = Array.prototype.some.call(w.children, function (n) { return !/^(SCRIPT|NOSCRIPT)$/.test(n.tagName) && !n.classList.contains('shop-empty-note') && n.offsetHeight > 20; });
    shop.classList.toggle('has-listings', shown);
  }
  if (shop && 'MutationObserver' in window) new MutationObserver(checkShop).observe(shop, { childList: true, subtree: true });
  window.addEventListener('load', checkShop);

  // Highlight the menu item for the section on screen (home page).
  var spyLinks = document.querySelectorAll('.nav a[data-spy]');
  var spyIds = { shop: ['cattle', 'shop'], 'finders-fee': ['finders-fee'], sell: ['sell'] };
  var spyTargets = [];
  Object.keys(spyIds).forEach(function (k) { spyIds[k].forEach(function (id) { var el = document.getElementById(id); if (el && el.tagName === 'SECTION') spyTargets.push({ key: k, el: el }); }); });
  function spy() {
    if (!spyTargets.length) return;
    var line = window.innerHeight * 0.35, active = null;
    spyTargets.forEach(function (t) { var r = t.el.getBoundingClientRect(); if (r.top <= line && r.bottom > line && r.height > 0) active = t.key; });
    spyLinks.forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-spy') === active); });
  }
  window.addEventListener('scroll', spy, { passive: true }); window.addEventListener('resize', spy); spy();

  // Cattle page: always show every listing. HerdYard's store shows each kind as a
  // scrolling row with a "See all" button, so open every row and hide that button.
  if (document.querySelector('.shop-embed')) {
    var tries = 0;
    var openAll = function (root) {
      if (!root.getElementById('cp-show-all')) {
        var st = document.createElement('style');
        st.id = 'cp-show-all';
        st.textContent = '[data-expand]{display:none!important}';
        root.appendChild(st);
      }
      root.querySelectorAll('[data-expand][aria-expanded="false"]').forEach(function (b) { b.click(); });
    };
    var waitForStore = setInterval(function () {
      var host = document.getElementById('hy-embed-host');
      var root = host && host.shadowRoot;
      if (root && root.querySelector('[data-expand]')) {
        clearInterval(waitForStore);
        openAll(root);
        new MutationObserver(function () { openAll(root); }).observe(root, { childList: true, subtree: true });
      } else if (++tries > 100) clearInterval(waitForStore);
    }, 200);
  }

  // Contact form: the "what kind / how many / where" questions are for buyers only.
  var cf = document.getElementById('contactForm');
  if (cf) {
    var syncBuy = function () {
      var v = (cf.querySelector('input[name=looking_to]:checked') || {}).value;
      var buy = v === 'Buy cattle';
      cf.querySelectorAll('.buy-only').forEach(function (el) { el.hidden = !buy; el.querySelectorAll('input,select').forEach(function (i) { i.disabled = !buy; }); });
      cf.querySelectorAll('.msg-buy').forEach(function (el) { el.hidden = !buy; });
      cf.querySelectorAll('.msg-other').forEach(function (el) { el.hidden = buy; });
      var ta = cf.querySelector('textarea[name=message]');
      if (ta) ta.placeholder = buy ? 'Weights, age, breed, when you need them…' : v === 'Sell cattle' ? 'Head count, class, weights, where they are…' : "Who they are and what they're after…";
    };
    cf.addEventListener('change', function (e) { if (e.target.name === 'looking_to') syncBuy(); });
    syncBuy();
  }

  // Show the floating Call Clay button once you're past the hero.
  var fc = document.getElementById('floatCall'), hero = document.querySelector('.hero');
  function onScroll() { if (fc) fc.classList.toggle('show', window.scrollY > (hero ? hero.offsetHeight - 120 : 160)); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // Tuck it away where the phone number is already on screen (contact section and footer).
  if (fc && 'IntersectionObserver' in window) {
    var near = new Set();
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) near.add(e.target); else near.delete(e.target); }); fc.classList.toggle('away', near.size > 0); }, { threshold: 0.15 });
    document.querySelectorAll('#contact, .foot').forEach(function (el) { io.observe(el); });
  }

  // Contact form: saves to the admin (Leads, or Sellers for "Sell cattle"). HerdYard also
  // keeps a copy of forms with an email field as leads once the site is live.
  var form = document.getElementById('contactForm');
  var msg = document.getElementById('formMsg');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!form.checkValidity()) {
      msg.style.color = '#9A3F1C';
      var bad = form.querySelector(':invalid');
      msg.textContent = bad && bad.name === 'referred_by_phone' ? "Add the phone number for the person who sent you, so Clay can pay their finder's fee." : 'Please add your name and phone so Clay can reach you.';
      if (bad) bad.focus();
      return;
    }
    var btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Sending…';
    var data = Object.fromEntries(new FormData(form).entries());
    fetch('/api/public/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.j.error || 'not saved');
        msg.style.color = '#2F6B3A';
        msg.textContent = "Thanks! Clay got your note and will be in touch. Need him sooner? Call or text (979) 541-6703.";
        form.reset();
      })
      .catch(function (err) {
        msg.style.color = '#9A3F1C';
        msg.textContent = (err && err.message && err.message !== 'not saved' && err.message.indexOf('fetch') < 0 ? err.message + ' ' : "That didn't go through. ") + 'Please call or text Clay at (979) 541-6703.';
      })
      .finally(function () { btn.disabled = false; btn.textContent = 'Send to Clay'; });
  });

  // ---------- pop-ups for quick forms ----------
  function openPop(id) {
    var d = document.getElementById(id);
    if (!d || typeof d.showModal !== 'function') return false;
    var f = d.querySelector('form');
    if (f && f.dataset.done) { f.reset(); f.querySelectorAll('.pop-done').forEach(function (n) { n.remove(); }); f.querySelectorAll('[data-hide]').forEach(function (n) { n.hidden = false; n.removeAttribute('data-hide'); }); delete f.dataset.done; }
    d.querySelectorAll('.form-msg').forEach(function (n) { n.textContent = ''; });
    d.showModal();
    document.body.classList.add('pop-open');
    var first = d.querySelector('input:not([type=hidden]):not(.hp),textarea,select');
    if (first) setTimeout(function () { first.focus(); }, 30);
    return true;
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-pop]');
    if (t && openPop(t.getAttribute('data-pop'))) { e.preventDefault(); return; }
    var x = e.target.closest('[data-close]');
    if (x) { var d = x.closest('dialog'); if (d) d.close(); return; }
    if (e.target.tagName === 'DIALOG') { var r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); }
  });
  document.querySelectorAll('dialog.pop').forEach(function (d) { d.addEventListener('close', function () { document.body.classList.remove('pop-open'); }); });

  document.querySelectorAll('form.js-form').forEach(function (f) {
    var m = f.querySelector('.form-msg');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!f.checkValidity()) { m.style.color = '#9A3F1C'; var bad = f.querySelector(':invalid'); m.textContent = bad && bad.name === 'referred_by_phone' ? "Add the phone number for the person who sent you, so Clay can pay their finder's fee." : 'Please fill in the boxes marked above so Clay can reach you.'; if (bad) bad.focus(); return; }
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Sending…';
      fetch('/api/public/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(f).entries())) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || ''); }); })
        .then(function () {
          f.dataset.done = '1';
          Array.prototype.forEach.call(f.children, function (n) { if (!n.classList.contains('pop-head')) { n.setAttribute('data-hide', ''); n.hidden = true; } });
          var done = document.createElement('div'); done.className = 'pop-done';
          done.innerHTML = '<span class="check" aria-hidden="true">✓</span><p></p><button type="button" class="btn btn-dark" data-close>Done</button>';
          done.querySelector('p').textContent = f.dataset.ok; f.appendChild(done); done.querySelector('button').focus();
        })
        .catch(function (err) { m.style.color = '#9A3F1C'; m.textContent = (err.message && err.message.indexOf('fetch') < 0 ? err.message + ' ' : "That didn't go through. ") + 'Please call or text Clay at (979) 541-6703.'; })
        .finally(function () { btn.disabled = false; btn.textContent = 'Send to Clay'; });
    });
  });
})();

// "Who sent you?": once a name is typed, ask for their phone (and email) so Clay can pay the finder's fee.
document.querySelectorAll('input[name="referred_by"]').forEach(function (inp) {
  var form = inp.form, more = form && form.querySelector('.ref-more');
  if (!more) return;
  var phone = more.querySelector('input[name="referred_by_phone"]');
  function sync() {
    var on = /\S/.test(inp.value) && !/^(no|none|n\/a|nobody|-)$/i.test(inp.value.trim());
    more.hidden = !on; if (phone) phone.required = on;
  }
  inp.addEventListener('input', sync); sync();
  form.addEventListener('reset', function () { setTimeout(sync, 0); });
});
