// Zoonyland site: motion, video loading, the exhibits sequence and the screenshot viewer.
// Everything is visible without this file; it only adds movement on top.
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };

  var year = $('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- Scroll progress and nav state ---------- */
  var bar = $('.progress span');
  var nav = $('.nav');
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var max = document.documentElement.scrollHeight - innerHeight;
      if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, scrollY / max) : 0) + ')';
      if (nav) nav.classList.toggle('is-scrolled', scrollY > 40);
      ticking = false;
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Active section in the nav ---------- */
  var links = $$('.nav__links a');
  if ('IntersectionObserver' in window && links.length) {
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var sectionIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('is-active'); });
        var a = byId[e.target.id];
        if (a) a.classList.add('is-active');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(byId).forEach(function (id) { var el = document.getElementById(id); if (el) sectionIO.observe(el); });
  }

  /* ---------- Videos: load when near, play only while on screen ---------- */
  function load(v) {
    if (v.dataset.src && !v.getAttribute('src')) { v.src = v.dataset.src; v.load(); }
  }
  function play(v) {
    if (reduce) return;
    load(v);
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }
  var clips = $$('video.clip');
  if (reduce) clips.forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
  if ('IntersectionObserver' in window) {
    var nearIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { load(e.target); nearIO.unobserve(e.target); } });
    }, { rootMargin: '600px 0px' });
    var seenIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (v.closest('.scrolly__item') && !v.closest('.scrolly__item.is-active')) return; // the sequence decides
        if (e.isIntersecting) play(v); else v.pause();
      });
    }, { threshold: 0.2 });
    clips.forEach(function (v) { nearIO.observe(v); seenIO.observe(v); });
  } else {
    clips.forEach(function (v) { load(v); play(v); });
  }

  /* ---------- Exhibits sequence: the step in the middle of the screen picks the picture ---------- */
  var steps = $$('.step');
  var items = $$('.scrolly__item');
  var dots = $$('.scrolly__dots li');
  function setStep(n) {
    steps.forEach(function (s) { s.classList.toggle('is-active', s.dataset.step === n); });
    dots.forEach(function (d, i) { d.classList.toggle('is-active', String(i) === n); });
    items.forEach(function (it) {
      var on = it.dataset.step === n;
      it.classList.toggle('is-active', on);
      var v = $('video', it);
      if (v) { if (on) play(v); else v.pause(); }
    });
  }
  if (steps.length && 'IntersectionObserver' in window) {
    var stepIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) setStep(e.target.dataset.step); });
    }, { rootMargin: '-48% 0px -48% 0px' });
    steps.forEach(function (s) { stepIO.observe(s); });
    // Preload the sequence's videos once the section is near.
    var seq = $('.scrolly__sticky');
    if (seq) {
      var seqIO = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { $$('video', seq).forEach(load); seqIO.disconnect(); }
      }, { rootMargin: '400px 0px' });
      seqIO.observe(seq);
    }
  }

  /* ---------- Counting figures ---------- */
  var nums = $$('[data-count]');
  if (!reduce && nums.length && 'IntersectionObserver' in window) {
    var countIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        countIO.unobserve(e.target);
        var el = e.target, to = +el.dataset.count, t0 = performance.now(), dur = to > 20 ? 1600 : 900;
        (function tick(t) {
          var k = Math.min(1, (t - t0) / dur);
          el.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 4))));
          if (k < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }, { threshold: 0.6 });
    nums.forEach(function (n) { n.textContent = '0'; countIO.observe(n); });
  }

  /* ---------- Screenshot viewer ---------- */
  var box = $('.lightbox');
  var shots = $$('.shot');
  if (box && shots.length && typeof box.showModal === 'function') {
    var img = $('img', box), caption = $('.lightbox__caption', box), index = 0;
    var show = function (i) {
      index = (i + shots.length) % shots.length;
      var shot = shots[index];
      img.classList.remove('is-swapping'); void img.offsetWidth; img.classList.add('is-swapping');
      img.src = $('button', shot).getAttribute('data-full');
      img.alt = $('img', shot).alt;
      caption.textContent = $('span', shot).textContent;
    };
    shots.forEach(function (shot, i) {
      $('button', shot).addEventListener('click', function () { show(i); box.showModal(); });
    });
    $('.lightbox__close', box).addEventListener('click', function () { box.close(); });
    $('.lightbox__prev', box).addEventListener('click', function () { show(index - 1); });
    $('.lightbox__next', box).addEventListener('click', function () { show(index + 1); });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') show(index - 1);
      if (e.key === 'ArrowRight') show(index + 1);
    });
  }

  /* ---------- GSAP motion (skipped for reduced motion, or if the library didn't load) ---------- */
  if (reduce || !window.gsap || !window.ScrollTrigger) return;
  var gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger);

  // The wordmark, letter by letter.
  $$('.wordmark span').forEach(function (part) {
    var text = part.textContent;
    part.textContent = '';
    text.split('').forEach(function (c) {
      var s = document.createElement('span');
      s.className = 'ch';
      s.textContent = c;
      part.appendChild(s);
    });
  });

  var intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
  intro
    .from('.hero__shot', { x: 80, y: 30, rotation: 6, opacity: 0, duration: 1.1 }, 0)
    .from('.hero [data-intro]:first-child', { y: 20, opacity: 0, duration: .6 }, .1)
    .from('.wordmark .ch', { y: 90, rotation: -14, opacity: 0, duration: .9, ease: 'back.out(2.2)', stagger: .045 }, .15)
    .from('.hero__lead, .hero__copy, .hero__ctas', { y: 28, opacity: 0, duration: .8, stagger: .1 }, .55)
    .from('.hero .sticker', { scale: 0, opacity: 0, duration: .6, ease: 'back.out(3)', stagger: .12 }, .9)
    .from('.hero__hills', { yPercent: 30, duration: 1.4 }, 0);

  // Hero layers drift at different speeds as the page scrolls.
  $$('.hero [data-depth]').forEach(function (el) {
    var depth = parseFloat(el.dataset.depth);
    gsap.to(el, {
      y: function () { return depth * innerHeight; }, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, invalidateOnRefresh: true }
    });
  });

  // The hero picture leans toward the pointer.
  var frame = $('.hero__frame');
  if (frame && window.matchMedia('(hover: hover)').matches) {
    gsap.set(frame, { transformPerspective: 1000 });
    var rx = gsap.quickTo(frame, 'rotationX', { duration: .6, ease: 'power3.out' });
    var ry = gsap.quickTo(frame, 'rotationY', { duration: .6, ease: 'power3.out' });
    $('.hero').addEventListener('pointermove', function (e) {
      var r = frame.getBoundingClientRect();
      ry(((e.clientX - (r.left + r.width / 2)) / innerWidth) * 14);
      rx(-((e.clientY - (r.top + r.height / 2)) / innerHeight) * 10);
    });
    $('.hero').addEventListener('pointerleave', function () { rx(0); ry(0); });
  }

  // Text and cards rise into place as they come on screen, a few at a time.
  var reveal = $$('[data-reveal]');
  gsap.set(reveal, { y: 36, opacity: 0 });
  window.ScrollTrigger.batch(reveal, {
    start: 'top 90%',
    once: true,
    onEnter: function (batch) {
      gsap.to(batch, { y: 0, opacity: 1, duration: .8, ease: 'power3.out', stagger: .07, overwrite: true });
    }
  });

  // Feature pictures swing in, then drift gently while they pass.
  $$('[data-media]').forEach(function (el, i) {
    var dir = el.closest('.feature--flip') ? 1 : -1;
    gsap.from(el, {
      x: dir * 90, y: 50, rotation: dir * 6, scale: .9, opacity: 0, duration: 1.1, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 85%', once: true }
    });
    var inner = $('img, video', el);
    if (inner) {
      gsap.fromTo(inner, { scale: 1.14, yPercent: -3 }, {
        scale: 1.02, yPercent: 3, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    }
  });

  // Ticker rows slide a little further with the scroll, on top of their own drift.
  $$('.ticker__row').forEach(function (row, i) {
    gsap.fromTo(row, { x: i ? -80 : 80 }, {
      x: i ? 80 : -80, ease: 'none',
      scrollTrigger: { trigger: '.ticker', start: 'top bottom', end: 'bottom top', scrub: true }
    });
  });

  // The exhibits picture eases in as the section arrives.
  gsap.from('.scrolly__sticky', {
    y: 80, scale: .94, opacity: 0, duration: 1.1, ease: 'power3.out',
    scrollTrigger: { trigger: '.scrolly', start: 'top 80%', once: true }
  });

  // The Steam band's hills roll as it scrolls in.
  gsap.fromTo('.steam__hills', { scaleY: .4, transformOrigin: '50% 0%' }, {
    scaleY: 1.4, ease: 'none',
    scrollTrigger: { trigger: '.steam', start: 'top bottom', end: 'center center', scrub: true }
  });

  // Fonts and lazy images change heights; keep the triggers in step.
  addEventListener('load', function () { window.ScrollTrigger.refresh(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { window.ScrollTrigger.refresh(); });
})();
