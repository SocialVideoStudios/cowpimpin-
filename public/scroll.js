// Home page scroll effects: hero depth, things rising into view, numbers counting up, a progress bar.
// Nothing here is needed to read the page: without this file (or with reduced motion) it looks as before.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  var root = document.documentElement;
  root.classList.add('fx');

  // Scroll progress, under the header.
  var top = document.querySelector('.top');
  var bar = document.createElement('div');
  bar.className = 'scroll-prog'; bar.setAttribute('aria-hidden', 'true');
  if (top) top.appendChild(bar);

  // Scroll cue at the bottom of the hero.
  var hero = document.querySelector('.hero');
  var photo = hero && hero.querySelector('.hero-photo');
  var inner = hero && hero.querySelector('.hero-inner');
  if (hero) {
    var cue = document.createElement('a');
    cue.className = 'scroll-cue'; cue.href = '#shop'; cue.setAttribute('aria-label', 'Scroll down');
    cue.innerHTML = '<span>Scroll</span><i aria-hidden="true"></i>';
    hero.appendChild(cue);
  }

  // Things that rise into view, staggered within their group.
  var groups = [
    '.facts > div',
    '#shop .eyebrow, #shop h2, #shop .lead', '.shop-grid > *',
    '.band-grid > div:first-child > *', '.fee-math .fee-row, .fee-math .fee-note',
    '.about > div > *',
    '.sell-grid > div:first-child > *', '.sell-steps .step',
    '.faq .eyebrow, .faq h2', '.faq-list details',
    '.contact-grid > div:first-child > *', '.contact-grid > div:last-child',
  ];
  var items = [];
  groups.forEach(function (sel) {
    var list = document.querySelectorAll(sel);
    Array.prototype.forEach.call(list, function (el, i) {
      if (el.hasAttribute('data-rv')) return;
      el.setAttribute('data-rv', '');
      el.style.setProperty('--d', Math.min(i * 90, 450) + 'ms');
      items.push(el);
    });
  });
  // Photos fade in (they also drift; see depth below).
  var depth = Array.prototype.slice.call(document.querySelectorAll('.about-photo, .fee-photo'));
  depth.forEach(function (el) { el.setAttribute('data-rv', 'fade'); items.push(el); });

  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      seen.unobserve(e.target);
      if (e.target.querySelectorAll) Array.prototype.forEach.call(e.target.querySelectorAll('[data-count]'), count);
      if (e.target.hasAttribute('data-count')) count(e.target);
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });
  items.forEach(function (el) { seen.observe(el); });

  // Numbers that count up: "20+ years", "$5,000", "$10,000".
  function prep(el) {
    var m = el.textContent.match(/^(\D*)(\d[\d,]*)(.*)$/);
    if (!m) return;
    el.setAttribute('data-count', '');
    el.dataset.pre = m[1]; el.dataset.n = m[2].replace(/,/g, ''); el.dataset.post = m[3];
    el.setAttribute('aria-label', el.textContent);
  }
  Array.prototype.forEach.call(document.querySelectorAll('.facts strong, .fee-row strong'), prep);
  function count(el) {
    if (el.dataset.done) return; el.dataset.done = '1';
    var n = Number(el.dataset.n) || 0; var t0 = null; var dur = 1100;
    function step(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / dur); var e = 1 - Math.pow(1 - p, 3);
      el.textContent = el.dataset.pre + Math.round(n * e).toLocaleString('en-US') + el.dataset.post;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // Hero depth, photo drift and the progress bar: one scroll handler, transforms only.
  var ticking = false;
  function frame() {
    ticking = false;
    var y = window.scrollY || 0; var vh = window.innerHeight;
    var max = Math.max(1, document.documentElement.scrollHeight - vh);
    bar.style.transform = 'scaleX(' + Math.min(1, y / max) + ')';
    if (hero) {
      var h = hero.offsetHeight;
      if (y < h + 50) {
        var k = Math.min(1, y / h);
        if (photo) photo.style.transform = 'translate3d(0,' + (y * 0.35).toFixed(1) + 'px,0) scale(' + (1.06 + k * 0.06).toFixed(3) + ')';
        if (inner) { inner.style.transform = 'translate3d(0,' + (y * 0.22).toFixed(1) + 'px,0)'; inner.style.opacity = String(Math.max(0, 1 - Math.max(0, k - 0.15) * 1.6)); }
        root.classList.toggle('past-hero', k > 0.08);
      }
    }
    depth.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var off = (r.top + r.height / 2 - vh / 2) / vh; // -1 .. 1 across the screen
      el.style.transform = 'translate3d(0,' + (off * -28).toFixed(1) + 'px,0)';
    });
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  frame();
})();
