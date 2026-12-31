// Clay Live: YouTube player on the left, the site's own live chat on the right.
// Checks for new comments and reactions every couple of seconds while Clay is live.
(function () {
  var root = document.getElementById('live');
  if (!root) return;
  var $ = function (s) { return root.querySelector(s); };
  var feed = $('.live-feed'), form = $('.live-form'), nameIn = $('.live-name'), textIn = $('.live-text'), msg = $('.live-msg');
  var player = $('.live-player'), off = $('.live-off'), floats = $('.live-floats'), jump = $('.live-jump');
  var EMOJI = { heart: '❤️', like: '👍', fire: '🔥', laugh: '😂', clap: '👏', cow: '🐄' };
  var vid; try { vid = localStorage.getItem('cp-v') || ('l' + Math.random().toString(36).slice(2)); localStorage.setItem('cp-v', vid); } catch (e) { vid = 'l' + Math.random().toString(36).slice(2); }
  var liked = {}; try { liked = JSON.parse(localStorage.getItem('cp-live-likes') || '{}'); } catch (e) {}
  try { nameIn.value = localStorage.getItem('cp-live-name') || ''; } catch (e) {}
  var lastId = 0, lastR = 0, first = true, isLive = null, embedSrc = null, timer = null, seen = {};
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
  function ago(at) {
    var s = Math.max(0, (Date.now() - new Date(at).getTime()) / 1000);
    if (s < 45) return 'now'; if (s < 3600) return Math.round(s / 60) + 'm'; if (s < 86400) return Math.round(s / 3600) + 'h';
    return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  function initials(n) { return String(n).trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  var HUES = [18, 32, 145, 200, 265, 330, 50, 0];
  function hue(n) { var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return HUES[h % HUES.length]; }
  function nearBottom() { return feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80; }

  function addComment(c, mine) {
    if (seen[c.id]) return; seen[c.id] = 1;
    var li = document.createElement('li');
    li.className = 'live-c' + (c.from_clay ? ' is-clay' : '') + (mine ? ' is-mine' : '') + (first ? '' : ' is-new');
    li.dataset.id = c.id;
    var on = liked[c.id];
    li.innerHTML = '<span class="live-av" style="background:hsl(' + hue(c.name) + ' 45% 42%)">' + esc(initials(c.name) || '?') + '</span>' +
      '<div class="live-c-body"><p><strong>' + esc(c.name) + '</strong>' + (c.from_clay ? '<span class="live-badge">Clay</span>' : '') +
      '<span class="live-ago" data-at="' + c.at + '">' + ago(c.at) + '</span></p><p class="live-c-text">' + esc(c.body) + '</p></div>' +
      '<button type="button" class="live-like' + (on ? ' on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="Like this comment">' +
      '<span aria-hidden="true">♥</span><span class="n">' + (c.likes || '') + '</span></button>';
    var stick = nearBottom();
    feed.appendChild(li);
    while (feed.children.length > 200) feed.removeChild(feed.firstChild);
    if (stick || mine || first) feed.scrollTop = feed.scrollHeight; else jump.hidden = false;
  }
  function setLikes(list) {
    list.forEach(function (x) { var b = feed.querySelector('li[data-id="' + x.id + '"] .live-like .n'); if (b) b.textContent = x.likes || ''; });
  }
  function hideIds(ids) { ids.forEach(function (id) { var li = feed.querySelector('li[data-id="' + id + '"]'); if (li) li.remove(); }); }

  // Floating reactions, like Facebook and YouTube live.
  function float(kind) {
    if (reduce || !EMOJI[kind] || floats.childElementCount > 40) return;
    var e = document.createElement('span'); e.className = 'live-float'; e.textContent = EMOJI[kind];
    e.style.left = (70 + Math.random() * 25) + '%';
    e.style.setProperty('--drift', (Math.random() * 60 - 30).toFixed(0) + 'px');
    e.style.animationDuration = (2.4 + Math.random() * 1.4).toFixed(2) + 's';
    floats.appendChild(e); setTimeout(function () { e.remove(); }, 4200);
  }

  function setState(d) {
    var L = d.live || {};
    var nowLive = Boolean(L.on);
    root.dataset.state = nowLive ? 'on' : 'off';
    root.dataset.chat = L.chat ? 'open' : 'closed';
    $('.live-status').textContent = nowLive ? 'Live now' : 'From the pasture to your phone';
    $('#live-h').textContent = nowLive && L.title ? L.title : 'Clay Live';
    var v = $('.live-viewers'); v.hidden = !nowLive; $('.live-count').textContent = d.viewers || 1;
    var nx = $('.live-next'); nx.hidden = !L.next; nx.textContent = L.next ? 'Next live: ' + L.next : '';
    var showPlayer = nowLive && L.embed;
    if (showPlayer && embedSrc !== L.embed) {
      embedSrc = L.embed;
      var sep = L.embed.indexOf('?') >= 0 ? '&' : '?';
      player.innerHTML = '<iframe src="' + L.embed + sep + 'autoplay=1&mute=1&playsinline=1&rel=0" title="Clay Live on YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    }
    if (!showPlayer && embedSrc) { player.innerHTML = ''; embedSrc = null; }
    player.hidden = !showPlayer; off.hidden = Boolean(showPlayer);
    document.documentElement.classList.toggle('clay-is-live', nowLive);
    if (isLive !== nowLive) { isLive = nowLive; schedule(); }
  }

  var inView = false, lastPoll = 0;
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { inView = es[0].isIntersecting; if (inView) poll(); }).observe(root);
  function poll() {
    lastPoll = Date.now();
    fetch('/api/public/live?after=' + lastId + '&r=' + lastR + '&vid=' + encodeURIComponent(vid), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        setState(d);
        (d.comments || []).forEach(function (c) { addComment(c); lastId = Math.max(lastId, Number(c.id)); });
        setLikes(d.likes || []); hideIds(d.hidden || []);
        if (!first && document.visibilityState === 'visible') (d.reactions || []).slice(0, 25).forEach(function (k, i) { setTimeout(function () { float(k); }, i * 120); });
        lastR = Math.max(lastR, Number(d.lastR) || 0);
        first = false;
        if (!feed.children.length) feed.innerHTML = '<li class="live-empty">' + 'No comments yet. Say howdy 👋' + '</li>';
        else { var em = feed.querySelector('.live-empty'); if (em) em.remove(); }
      })
      .catch(function () {});
  }
  function schedule() {
    clearInterval(timer);
    // Quick while the chat is on screen or Clay is live; slow when nobody's looking at it.
    timer = setInterval(function () { if (document.visibilityState === 'visible' && (isLive || inView)) poll(); else if (document.visibilityState === 'visible' && Date.now() - lastPoll > 30000) poll(); }, 2500);
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') poll(); });
  setInterval(function () { feed.querySelectorAll('.live-ago').forEach(function (s) { s.textContent = ago(s.dataset.at); }); }, 30000);

  feed.addEventListener('scroll', function () { if (nearBottom()) jump.hidden = true; });
  jump.addEventListener('click', function () { feed.scrollTop = feed.scrollHeight; jump.hidden = true; });

  function post(body) {
    return fetch('/api/public/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = nameIn.value.trim(), text = textIn.value.trim();
    msg.textContent = '';
    if (!name) { msg.textContent = 'Add your name first.'; nameIn.focus(); return; }
    if (!text) { textIn.focus(); return; }
    try { localStorage.setItem('cp-live-name', name); } catch (er) {}
    var btn = form.querySelector('.live-send'); btn.disabled = true;
    post({ t: 'comment', name: name, body: text, vid: vid, hp: form.hp.value })
      .then(function (j) { textIn.value = ''; if (j.comment) { addComment(j.comment, true); lastId = Math.max(lastId, Number(j.comment.id)); } root.classList.add('has-name'); })
      .catch(function (er) { msg.textContent = er.message; })
      .then(function () { btn.disabled = false; textIn.focus(); });
  });
  if (nameIn.value) root.classList.add('has-name');

  root.querySelectorAll('.live-react button').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.dataset.r; float(k); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      post({ t: 'react', kind: k, vid: vid }).catch(function () {});
    });
  });
  feed.addEventListener('click', function (e) {
    var b = e.target.closest('.live-like'); if (!b) return;
    var li = b.closest('li'), id = li.dataset.id, undo = Boolean(liked[id]);
    var n = b.querySelector('.n'); var v = (Number(n.textContent) || 0) + (undo ? -1 : 1); n.textContent = v > 0 ? v : '';
    b.classList.toggle('on', !undo); b.setAttribute('aria-pressed', undo ? 'false' : 'true');
    if (undo) delete liked[id]; else liked[id] = 1;
    try { localStorage.setItem('cp-live-likes', JSON.stringify(liked)); } catch (er) {}
    post({ t: 'like', id: id, undo: undo, vid: vid }).catch(function () {});
  });

  poll(); schedule();
})();
