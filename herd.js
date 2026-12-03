/* The Animals buttons and the way into the field guide.
   Each button's window shows one animal from the game at a time. Clicking a link marked data-herd sends a dust cloud
   across the page with a herd running behind it; the guide page (see the script in its head) opens with the herd
   still running, and the dust behind it uncovers the guide. With reduced motion, links just go. */
(function () {
  'use strict';

  var root = document.documentElement;
  var BASE = new URL('.', document.currentScript ? document.currentScript.src : location.href).href;
  var KEY = 'zoony-herd';
  var still = matchMedia('(prefers-reduced-motion: reduce)');

  // Trailing to leading: the T. rex is chasing the rest. [id, height in game units, picture width / height]
  var HERD = [
    ['tyrannosaurus_rex', 1.3159, 1.964], ['african_elephant', 1.2248, 1.424], ['white_rhinoceros', 0.6478, 1.619],
    ['giraffe', 1.632, 0.59], ['plains_zebra', 0.5591, 0.928], ['common_ostrich', 0.7519, 0.657], ['lion', 0.5072, 1.126],
    ['emperor_penguin', 0.3586, 0.35], ['meerkat', 0.1342, 0.445]
  ];
  // For the buttons' square windows: animals about as tall as they are long, so none shows as a sliver.
  var BADGE = ['lion', 'giraffe', 'emperor_penguin', 'plains_zebra', 'western_lowland_gorilla', 'red_kangaroo', 'giant_panda',
    'okapi', 'bald_eagle', 'koala', 'meerkat', 'bengal_tiger', 'american_bison', 'greater_flamingo', 'ring_tailed_lemur'];
  var OUT = 640;         // ms from the click to leaving the page
  var OVERLAP = 0.08;     // each animal stands this share of its width into the next

  function pic(id) { return BASE + 'img/animals/' + id + '.webp'; }

  var warmed = false;
  function warm(href) {
    if (href && !document.querySelector('link[rel="prefetch"][href="' + href + '"]')) {
      var l = document.createElement('link');
      l.rel = 'prefetch';
      l.href = href;
      document.head.appendChild(l);
    }
    if (warmed) return;
    warmed = true;
    HERD.forEach(function (h) { new Image().src = pic(h[0]); });
  }

  /* ---------- The overlay ---------- */
  function layout() {
    var vw = innerWidth, vh = innerHeight;
    var wide = HERD.reduce(function (a, h) { return a + h[1] * h[2] * (1 - OVERLAP); }, 0);
    var scale = Math.min(vh * 0.42 / 1.632, vw * 2.1 / wide);
    return { vw: vw, vh: vh, scale: scale, rowWidth: wide * scale, wall: Math.max(70, Math.min(150, vh * 0.16)) };
  }

  function build(m) {
    var herd = document.createElement('div');
    herd.className = 'herd';
    herd.setAttribute('aria-hidden', 'true');
    var scene = document.createElement('div');
    scene.className = 'herd__scene';
    var row = document.createElement('div');
    row.className = 'herd__row';
    HERD.forEach(function (h, i) {
      var tall = h[1] * m.scale, wide = tall * h[2];
      var run = document.createElement('span');
      run.className = 'herd__runner';
      run.style.width = wide + 'px';
      run.style.height = tall + 'px';
      run.style.marginRight = (-wide * OVERLAP) + 'px';
      run.style.setProperty('--hop', Math.round(200 + Math.min(tall, 300) * 0.5) + 'ms');
      run.style.setProperty('--dl', (-i * 97) + 'ms');
      var img = document.createElement('img');
      img.src = pic(h[0]);
      img.alt = '';
      run.appendChild(img);
      row.appendChild(run);
    });
    scene.appendChild(row);
    herd.appendChild(scene);

    // A wall of dust: puffs drawn twice, ink behind and cream in front, so the outline goes round the whole cloud.
    var wall = document.createElement('div');
    wall.className = 'herd__wall';
    var back = document.createElement('div'), front = document.createElement('div');
    back.className = 'herd__puffs herd__puffs--ink';
    front.className = 'herd__puffs';
    var step = m.wall * 0.5, n = (Math.ceil(m.vh / step) + 2) * 2;
    for (var i = 0; i < n; i++) {
      var d = m.wall * (0.6 + Math.random() * 0.45);
      var x = (i % 2 ? 0.28 : -0.28) * m.wall + (Math.random() - 0.5) * m.wall * 0.2;
      var y = (Math.floor(i / 2) - 0.5 + (i % 2) * 0.5) * step + (Math.random() - 0.5) * step * 0.3;
      var delay = -Math.round(Math.random() * 600) + 'ms';
      [back, front].forEach(function (layer, k) {
        var p = document.createElement('i');
        var size = d + (k ? 0 : 7);
        p.style.width = p.style.height = size + 'px';
        p.style.left = (x - size / 2) + 'px';
        p.style.top = (y - size / 2) + 'px';
        p.style.animationDelay = delay;
        layer.appendChild(p);
      });
    }
    wall.appendChild(back);
    wall.appendChild(front);
    herd.appendChild(wall);
    document.body.appendChild(herd);
    return { herd: herd, scene: scene, row: row, wall: wall };
  }

  function edge(x, side) {
    // The scene's clip: everything left of x (side 'left') or right of x (side 'right').
    return side === 'left'
      ? 'polygon(-10px -10px, ' + x + 'px -10px, ' + x + 'px calc(100% + 10px), -10px calc(100% + 10px))'
      : 'polygon(' + x + 'px -10px, calc(100% + 10px) -10px, calc(100% + 10px) calc(100% + 10px), ' + x + 'px calc(100% + 10px))';
  }

  function go(link) {
    var href = link.href;
    var m = layout();
    var o = build(m);
    link.classList.add('is-going');
    // The dust sweeps across and the herd runs in behind it, until the herd is in the middle of the screen.
    var wallOpts = { duration: OUT * 0.8, easing: 'cubic-bezier(.3, .55, .45, 1)', fill: 'forwards' };
    var from = -m.wall, to = m.vw + m.wall;
    o.wall.animate([{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + to + 'px)' }], wallOpts);
    o.scene.animate([{ clipPath: edge(from, 'left') }, { clipPath: edge(to, 'left') }], wallOpts);
    o.row.animate([{ transform: 'translateX(' + (-m.rowWidth) + 'px)' }, { transform: 'translateX(' + (m.vw - m.rowWidth) / 2 + 'px)' }],
      { duration: OUT, easing: 'linear', fill: 'forwards' });
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch (e) { /* the guide opens plainly */ }
    setTimeout(function () { location.href = href; }, OUT);
  }

  function arrive() {
    root.classList.remove('herd-in');
    try { sessionStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ }
    if (still.matches) return;
    var m = layout();
    var o = build(m);
    // The herd keeps its speed from the page before and runs off to the right; the dust trails behind the last one.
    var speed = ((m.vw + m.rowWidth) / 2) / OUT;
    var start = (m.vw - m.rowWidth) / 2, end = m.vw + m.wall * 1.2;
    var opts = { duration: (end - start) / speed, easing: 'linear', fill: 'forwards' };
    var tail = start - m.wall * 0.3;
    o.row.animate([{ transform: 'translateX(' + start + 'px)' }, { transform: 'translateX(' + end + 'px)' }], opts);
    o.wall.animate([{ transform: 'translateX(' + tail + 'px)' }, { transform: 'translateX(' + (tail + end - start) + 'px)' }], opts);
    var done = function () { o.herd.remove(); };
    o.scene.animate([{ clipPath: edge(tail, 'right') }, { clipPath: edge(tail + end - start, 'right') }], opts)
      .finished.then(done);
    // Without frames (a page opened in the background) the animation waits; the guide must not.
    setTimeout(done, opts.duration + 500);
    // Clicks go through to the guide as soon as it shows.
    o.herd.style.pointerEvents = 'none';
  }

  /* ---------- The button's window ---------- */
  function badge(btn) {
    var img = btn.querySelector('.herdbtn__badge img');
    if (!img || still.matches) return;
    var i = Math.max(0, BADGE.indexOf(img.getAttribute('src').split('/').pop().replace('.webp', ''))), busy = false;
    setTimeout(function () { setInterval(turn, 2600); }, Math.random() * 1300);
    function turn() {
      if (document.hidden || busy || btn.matches(':hover')) return;
      busy = true;
      i = (i + 1) % BADGE.length;
      var next = new Image();
      next.src = pic(BADGE[i]);
      (next.decode ? next.decode() : Promise.resolve()).catch(function () {}).then(function () {
        img.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(110%)' }], { duration: 180, easing: 'ease-in' })
          .finished.then(function () {
            img.src = next.src;
            return img.animate([
              { transform: 'translateY(-110%)' }, { transform: 'translateY(8%)', offset: 0.7 }, { transform: 'translateY(0)' }
            ], { duration: 360, easing: 'ease-out' }).finished;
          })
          .then(function () { busy = false; }, function () { busy = false; });
      });
    }
  }

  /* ---------- Wiring ---------- */
  document.addEventListener('click', function (e) {
    var here = e.target.closest('.herdbtn[aria-current="page"]');
    if (here && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      e.preventDefault();
      scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
      return;
    }
    var a = e.target.closest('a[data-herd]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (still.matches || !('animate' in a)) return;
    e.preventDefault();
    if (!a.classList.contains('is-going')) go(a);
  });
  ['pointerenter', 'focusin', 'touchstart'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      var a = e.target.closest && e.target.closest('a[data-herd]');
      if (a) warm(a.href);
    }, { passive: true, capture: true });
  });
  // Back to this page from the guide: the browser may keep the page as it was left, dust and all.
  addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    document.querySelectorAll('.herd').forEach(function (h) { h.remove(); });
    document.querySelectorAll('.is-going').forEach(function (a) { a.classList.remove('is-going'); });
  });

  document.querySelectorAll('.herdbtn__badge').forEach(function (b) { badge(b.closest('a')); });
  if (root.classList.contains('herd-in')) arrive();
  if (document.querySelector('a[data-herd]')) {
    var later = window.requestIdleCallback || function (f) { setTimeout(f, 1500); };
    addEventListener('load', function () { later(function () { warm(); }); });
  }
})();
