// Zoonyland field guide. The cards are in the page already; this adds the filters, the line-up and each animal's page.
(function () {
  'use strict';
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };
  var el = function (tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  var year = $('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
  var nav = $('.nav');
  addEventListener('scroll', function () { if (nav) nav.classList.toggle('is-scrolled', scrollY > 40); }, { passive: true });

  var IMG = '../img/animals/';
  var BIOMES = { savanna: 'Savanna', temperate: 'Temperate', rainforest: 'Rainforest', desert: 'Desert', taiga: 'Taiga',
    polar: 'Polar', wetland: 'Wetland', mountain: 'Mountain', sea: 'Sea', fresh: 'Fresh water' };
  var STATUS = [['CR', 'Critically endangered'], ['EW', 'Extinct in the wild'], ['EN', 'Endangered'], ['VU', 'Vulnerable'],
    ['NT', 'Near threatened'], ['LC', 'Least concern'], ['DD', 'Data deficient'], ['NE', 'Not evaluated'],
    ['DOM', 'Domesticated'], ['EX', 'Extinct']];
  var THREAT = {};
  STATUS.forEach(function (s, i) { THREAT[s[0]] = i; });
  // A picture for each class's button, and the animals of the line-up, smallest to largest round the keeper.
  var CLASS_ART = { mammal: 'lion', bird: 'scarlet_macaw', reptile: 'komodo_dragon', amphibian: 'red_eyed_tree_frog',
    fish: 'clownfish', invert: 'monarch', prehistoric: 'tyrannosaurus_rex' };
  var LINEUP = ['meerkat', 'emperor_penguin', 'red_panda', 'keeper', 'greater_flamingo', 'western_lowland_gorilla', 'lion',
    'plains_zebra', 'common_ostrich', 'polar_bear', 'giraffe', 'african_elephant', 'triceratops', 'tyrannosaurus_rex'];
  // Which to drop first when the screen is too narrow for them all.
  var LINEUP_KEEP = ['keeper', 'lion', 'giraffe', 'tyrannosaurus_rex', 'meerkat', 'african_elephant', 'plains_zebra',
    'greater_flamingo', 'emperor_penguin', 'western_lowland_gorilla', 'polar_bear', 'common_ostrich', 'red_panda', 'triceratops'];

  var grid = $('#list');
  var cards = {};
  $$('.sp', grid).forEach(function (li) { cards[li.dataset.id] = li; });
  var D, byId = {}, order = [], groupHeads = {}, maxAppeal = 1;
  var state = { q: '', c: '', b: '', co: '', home: '', st: '', sort: 'group' };
  var FILTERS = ['q', 'c', 'b', 'co', 'home', 'st', 'sort'];

  fetch('data.json').then(function (r) { return r.json(); }).then(init).catch(function () {
    // Without the data the cards still link nowhere useful: leave them as a plain list.
  });

  function init(data) {
    D = data;
    D.species.forEach(function (s, i) {
      s.i = i;
      byId[s.id] = s;
      var row = D.tree.rows[s.row];
      s.key = [s.n, s.sci, s.fam, s.g, row ? row[0] + ' ' + D.tree.orders[row[2]][0] : ''].join(' ').toLowerCase();
      if (s.app > maxAppeal) maxAppeal = s.app;
    });
    D.classLabel = {};
    D.classes.forEach(function (c) { D.classLabel[c[0]] = c[1]; });
    D.homeLabel = {};
    D.homes.forEach(function (h) { D.homeLabel[h[0]] = h[1]; });
    D.contLabel = {};
    D.continents.forEach(function (c) { D.contLabel[c[0]] = c[1]; });
    buildControls();
    buildLineup();
    readQuery();
    apply();
    wire();
    if (location.hash.length > 1) openAnimal(decodeURIComponent(location.hash.slice(1)), 'replace');
  }

  /* ---------- Filters ---------- */
  function count(pred) { return D.species.filter(pred).length; }

  function buildControls() {
    var classes = $('.gh__classes'), chips = $('.finder__chips');
    var all = el('button', 'chipbtn', 'All');
    all.type = 'button';
    all.dataset.c = '';
    chips.appendChild(all);
    D.classes.forEach(function (c) {
      var n = count(function (s) { return s.c === c[0]; });
      if (!n) return;
      var li = el('li');
      var b = el('button', 'cls');
      b.type = 'button';
      b.dataset.c = c[0];
      b.setAttribute('data-cls', c[0]);
      var art = el('span', 'cls__art');
      var img = el('img');
      img.src = IMG + CLASS_ART[c[0]] + '.webp';
      img.alt = '';
      art.appendChild(img);
      b.appendChild(art);
      b.appendChild(el('span', 'cls__label', c[1]));
      b.appendChild(el('span', 'cls__n', String(n)));
      li.appendChild(b);
      classes.appendChild(li);
      var chip = el('button', 'chipbtn', c[1] + ' ');
      chip.type = 'button';
      chip.dataset.c = c[0];
      chip.setAttribute('data-cls', c[0]);
      chip.appendChild(el('small', null, String(n)));
      chips.appendChild(chip);
    });
    var biomes = {};
    D.species.forEach(function (s) { if (s.b) biomes[s.b] = 1; });
    fill('#f-b', Object.keys(BIOMES).filter(function (b) { return biomes[b]; }).map(function (b) { return [b, BIOMES[b]]; }));
    fill('#f-co', D.continents);
    fill('#f-home', D.homes);
    fill('#f-st', [['threat', 'Threatened (CR, EN, VU)']].concat(STATUS.filter(function (s) {
      return count(function (x) { return x.st === s[0]; });
    })));
  }

  function fill(sel, options) {
    var s = $(sel);
    options.forEach(function (o) {
      var opt = el('option', null, o[1]);
      opt.value = o[0];
      s.appendChild(opt);
    });
  }

  function readQuery() {
    var p = new URLSearchParams(location.search);
    FILTERS.forEach(function (k) { if (p.get(k)) state[k] = p.get(k); });
    syncControls();
  }

  function writeQuery() {
    var p = new URLSearchParams();
    FILTERS.forEach(function (k) { if (state[k] && !(k === 'sort' && state[k] === 'group')) p.set(k, state[k]); });
    var qs = p.toString();
    history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }

  function syncControls() {
    $('#q').value = state.q;
    $$('[data-c]').forEach(function (b) {
      if (b.classList.contains('chipbtn')) b.setAttribute('aria-pressed', String(b.dataset.c === state.c));
    });
    [['#f-b', 'b'], ['#f-co', 'co'], ['#f-home', 'home'], ['#f-st', 'st'], ['#f-sort', 'sort']].forEach(function (pair) {
      var s = $(pair[0]);
      s.value = state[pair[1]];
      if (s.value !== state[pair[1]]) { state[pair[1]] = pair[1] === 'sort' ? 'group' : ''; s.value = state[pair[1]]; }
      s.closest('.sel').classList.toggle('is-set', pair[1] !== 'sort' && !!state[pair[1]]);
    });
    $('.finder__reset').hidden = !(state.q || state.c || state.b || state.co || state.home || state.st);
  }

  function matches(s) {
    var q = state.q.trim().toLowerCase();
    if (state.c && s.c !== state.c) return false;
    if (state.b && s.b !== state.b) return false;
    if (state.co && (s.co || []).indexOf(state.co) < 0) return false;
    if (state.home && s.home !== state.home) return false;
    if (state.st === 'threat') { if (['CR', 'EN', 'VU'].indexOf(s.st) < 0) return false; }
    else if (state.st && s.st !== state.st) return false;
    if (q && s.key.indexOf(q) < 0) return false;
    return true;
  }

  function sorter() {
    var byName = function (a, b) { return a.n.localeCompare(b.n); };
    switch (state.sort) {
      case 'az': return byName;
      case 'big': return function (a, b) { return (b.len || 0) - (a.len || 0) || byName(a, b); };
      case 'small': return function (a, b) { return (a.len || 0) - (b.len || 0) || byName(a, b); };
      case 'threat': return function (a, b) { return THREAT[a.st] - THREAT[b.st] || byName(a, b); };
      case 'appeal': return function (a, b) { return (b.app || 0) - (a.app || 0) || byName(a, b); };
      default: return function (a, b) { return a.i - b.i; };
    }
  }

  function apply() {
    var list = D.species.filter(matches).sort(sorter());
    order = list.map(function (s) { return s.id; });
    var frag = document.createDocumentFragment();
    var heads = state.sort === 'group';
    var perGroup = {};
    if (heads) list.forEach(function (s) { perGroup[s.g] = (perGroup[s.g] || 0) + 1; });
    var last = null;
    list.forEach(function (s) {
      if (heads && s.g !== last) {
        last = s.g;
        var h = groupHeads[s.g];
        if (!h) {
          h = groupHeads[s.g] = el('li', 'sp-head', s.g + ' ');
          h.setAttribute('data-cls', s.c);
          h.setAttribute('aria-hidden', 'true');
          h.appendChild(el('small'));
        }
        h.lastChild.textContent = String(perGroup[s.g]);
        frag.appendChild(h);
      }
      if (cards[s.id]) frag.appendChild(cards[s.id]);
    });
    grid.textContent = '';
    grid.appendChild(frag);
    var total = D.species.length;
    $('.finder__count').textContent = list.length === total ? total + ' species' : list.length + ' of ' + total + ' species';
    $('.dexgrid__none').hidden = list.length > 0;
    syncControls();
    writeQuery();
  }

  var typing;
  function set(k, v) {
    clearTimeout(typing);
    if (k !== 'q') state.q = $('#q').value;  // what is in the box counts, even inside the typing pause
    state[k] = v;
    apply();
  }

  /* ---------- The line-up ---------- */
  function picOf(id) {
    if (id === 'keeper') return { src: IMG + 'keeper.webp', hm: D.keeper.hm, wm: D.keeper.wm, name: 'Keeper' };
    var s = byId[id];
    if (!s || !s.f || !s.f.length) return null;
    // The card picture: the same cut-out as the page's first form, smaller.
    return { src: IMG + id + '.webp', hm: s.f[0].hm, wm: s.f[0].wm, name: s.n, id: id };
  }

  var lineupPics = [];
  function buildLineup() {
    var row = $('.lineup__row');
    LINEUP.forEach(function (id) {
      var p = picOf(id);
      if (!p) return;
      var b = el('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.dataset.name = p.name;
      if (p.id) b.dataset.open = p.id;
      var img = el('img');
      img.src = p.src;
      img.alt = '';
      img.decoding = 'async';
      b.appendChild(img);
      row.appendChild(b);
      lineupPics.push({ id: id, pic: p, button: b, img: img });
    });
    layoutLineup();
  }

  function layoutLineup() {
    var row = $('.lineup__row');
    if (!row || !lineupPics.length) return;
    var width = row.clientWidth - 24, height = row.clientHeight - 8;
    // Drop the least wanted until the rest fit with the keeper at least 30 pixels tall.
    var shown = lineupPics.slice();
    var rank = function (x) { return LINEUP_KEEP.indexOf(x.id); };
    var scale;
    for (;;) {
      var tall = 0, wide = 0;
      shown.forEach(function (x) { tall = Math.max(tall, x.pic.hm); wide += x.pic.wm * 0.78; });
      scale = Math.min(height / tall, width / wide);
      if (D.keeper.hm * scale >= 30 || shown.length <= 4) break;
      var worst = shown.reduce(function (a, b) { return rank(a) > rank(b) ? a : b; });
      shown.splice(shown.indexOf(worst), 1);
    }
    lineupPics.forEach(function (x) {
      var on = shown.indexOf(x) >= 0;
      x.button.hidden = !on;
      if (!on) return;
      x.img.style.height = Math.max(6, x.pic.hm * scale) + 'px';
      // Each overlaps its neighbours a little, as a crowd would stand.
      x.button.style.margin = '0 ' + (-x.pic.wm * scale * 0.11) + 'px';
    });
  }

  /* ---------- An animal's page ---------- */
  var dlg = $('.dex'), card = $('.dex__card');
  var current = null, form = 0, baseTitle = document.title;

  function openAnimal(id, how) {
    var s = byId[id];
    if (!s || !dlg) return;
    if (how === 'push') history.pushState({ dex: id }, '', location.pathname + location.search + '#' + id);
    else if (how === 'replace') history.replaceState({ dex: id, root: !(history.state && history.state.dex) }, '', location.pathname + location.search + '#' + id);
    current = s;
    form = 0;
    render(s);
    if (!dlg.open) dlg.showModal();
    card.scrollTop = 0;
    layoutSize();
    document.title = s.n + ' | Zoonyland field guide';
  }

  function closeAnimal() {
    if (!dlg.open) return;
    if (history.state && history.state.dex && !history.state.root) { history.back(); return; }
    dlg.close();
  }

  function render(s) {
    var stage = $('.dex__stage');
    stage.className = 'dex__stage sp__art--' + (s.b || 'none');
    var forms = $('.dex__forms');
    forms.textContent = '';
    if (s.f.length > 1) s.f.forEach(function (f, i) {
      var b = el('button', 'chipbtn', f.l);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(i === form));
      b.addEventListener('click', function () { showForm(i); });
      forms.appendChild(b);
    });
    showForm(form, true);
    $('.dex__kicker').textContent = s.g + ' · ' + (s.fam || '');
    $('.dex__name').textContent = s.n;
    $('.dex__sci').textContent = s.sci || '';
    var tags = $('.dex__tags');
    tags.textContent = '';
    tags.appendChild(el('span', 'st st--' + s.st.toLowerCase(), s.stn));
    if (s.b && BIOMES[s.b]) tags.appendChild(el('span', 'tag', BIOMES[s.b]));
    tags.appendChild(el('span', 'tag', D.homeLabel[s.home] || ''));
    if (s.fl) tags.appendChild(el('span', 'tag', 'Flies'));
    if (s.start) tags.appendChild(el('span', 'tag', 'Available from the start'));
    $('.dex__desc').textContent = s.d || '';

    // Where it lives.
    var fossil = s.c === 'prehistoric';
    $('.panel--map h3').textContent = fossil ? 'Where its fossils are found' : 'Where it lives';
    var range = $('.map__range');
    if (s.map) range.src = IMG + 'range/' + s.id + '.webp'; else range.removeAttribute('src');
    var words = $('.map__words');
    words.textContent = '';
    words.appendChild(el('b', null, s.r || ''));
    if (s.per) { words.appendChild(document.createElement('br')); words.appendChild(document.createTextNode('Lived: ' + s.per)); }

    // Facts.
    var facts = $('.panel--facts .facts');
    facts.textContent = '';
    stat(facts, 'Family', s.fam);
    stat(facts, 'Length', s.len ? metres(s.len) : '');
    stat(facts, 'Lifespan', s.life ? s.life + ' years' + (s.lifen ? ' (' + (s.lifen === 'estimate' ? 'estimate' : 'unverified') + ')' : '') : '');
    stat(facts, 'Diet', s.diet);
    stat(facts, 'Habit', s.sp);
    stat(facts, 'Status', s.stn);

    careSheet(s);
    treeOf(s);
    $('.dex__prev').hidden = $('.dex__next').hidden = order.indexOf(s.id) < 0 || order.length < 2;
  }

  function showForm(i, first) {
    var s = current;
    var f = s.f[i] || s.f[0];
    form = i;
    var img = $('.dex__img');
    img.classList.remove('is-swapping');
    void img.offsetWidth;
    img.classList.add('is-swapping');
    img.width = f.w;
    img.height = f.h;
    img.src = IMG + 'big/' + f.f + '.webp';
    img.alt = s.n + (s.f.length > 1 ? ', ' + f.l.toLowerCase() : '');
    $$('.dex__forms .chipbtn').forEach(function (b, j) { b.setAttribute('aria-pressed', String(j === i)); });
    if (!first) layoutSize();
  }

  /* ---------- The care sheet (the game's ZooSim.Care.cs) ---------- */
  var NATURES = [['bold', 'Bold', 'Comes to the front.'], ['steady', 'Steady', 'Does not mind being watched.'],
    ['wary', 'Wary', 'Wants cover to go behind when many watch.'], ['shy', 'Shy', 'Needs cover, and suffers in front of a crowd.']];
  var COLD = -40, HOT = 45;   // the climate bar's ends, in Celsius

  function careSheet(s) {
    var box = $('.care');
    box.textContent = '';
    if (s.note) {
      var note = el('figure', 'care__note');
      var who = el('figcaption', 'care__who', "Keeper's note");
      if (s.est) who.appendChild(el('span', 'care__est', s.c === 'prehistoric' ? 'from the fossils and its living relatives' : 'an estimate'));
      note.appendChild(who);
      note.appendChild(el('blockquote', null, s.note));
      box.appendChild(note);
    }
    var grid = el('div', 'care__grid');
    box.appendChild(grid);

    if (s.cmp) {
      var company = tile(grid, 'Company');
      company.appendChild(el('p', 'care__big', s.cmp[0]));
      s.cmp[1].forEach(function (line) { company.appendChild(el('p', 'care__line', line)); });
    }

    if (s.nat) {
      var nature = tile(grid, 'Nature');
      var scale = el('div', 'scale');
      scale.setAttribute('role', 'img');
      NATURES.forEach(function (n) {
        var step = el('span', n[0] === s.nat ? 'is-on' : '', n[1]);
        scale.appendChild(step);
        if (n[0] === s.nat) {
          scale.setAttribute('aria-label', n[1] + ', on a scale from bold to shy');
          nature.appendChild(scale);
          nature.appendChild(el('p', 'care__line', n[2]));
        }
      });
    }

    // Weather for an animal outdoors; a tank's own climate for one kept in a house.
    if (s.t && !s.aq) {
      var climate = tile(grid, s.ex ? 'Climate' : 'Weather');
      climate.appendChild(thermo(s.t));
      climate.appendChild(el('p', 'care__line', (s.ex ? 'Kept at ' : 'Comfortable at ') + s.t[0] + ' to ' + s.t[1] + '\u00a0°C (' +
        fahrenheit(s.t[0]) + ' to ' + fahrenheit(s.t[1]) + '\u00a0°F)'));
      if (s.hum || s.cov || s.bask) {
        var dl = el('dl', 'facts facts--small');
        row(dl, 'Humidity', s.hum ? 'At least ' + s.hum + '%' : '');
        row(dl, 'Cover', s.cov ? 'Plants or hides over ' + s.cov + '% of the floor' : '');
        row(dl, 'Basking', s.bask ? 'A rock under a heat lamp' : '');
        climate.appendChild(dl);
      }
    }

    var home = tile(grid, 'Where it is kept');
    var hl = el('dl', 'facts facts--small');
    row(hl, 'Lives in', D.homeLabel[s.home] + (s.water ? ', ' + s.water + ' water' : ''));
    row(hl, 'Room', s.space && !s.ex ? s.space + ' m² each' : '');
    row(hl, 'Uses', (s.uses || []).join(', '));
    row(hl, 'Escapes', s.esc);
    if (s.app) {
      var pips = el('span', 'pips');
      var on = Math.max(1, Math.round(s.app / maxAppeal * 5));
      for (var i = 0; i < 5; i++) pips.appendChild(el('i', i < on ? 'on' : ''));
      pips.setAttribute('aria-label', on + ' of 5');
      row(hl, 'Guest appeal', pips);
    }
    home.appendChild(hl);

    if (s.eats && s.eats.length) {
      var food = tile(grid, 'Fed on');
      var chips = el('p', 'care__food');
      s.eats.forEach(function (f) { chips.appendChild(el('span', 'tag', f.charAt(0).toUpperCase() + f.slice(1))); });
      food.appendChild(chips);
    }

    if (s.br) {
      var young = tile(grid, 'Breeding');
      var bl = el('dl', 'facts facts--small');
      row(bl, 'Breeds from', s.br.from || '');
      row(bl, 'Young', s.br.y ? s.br.y + ' at a time' : '');
      row(bl, 'How often', !s.br.gap ? '' : /^1 /.test(s.br.gap) ? 'About once a ' + s.br.gap.slice(2) : 'About every ' + s.br.gap);
      row(bl, laysEggs(s) ? 'Eggs hatch in' : bornOf(s) ? 'Carried' : 'Born or hatched in', s.br.after || '');
      young.appendChild(bl);
    }
  }

  function tile(grid, title) {
    var t = el('section', 'care__tile');
    t.appendChild(el('h4', null, title));
    grid.appendChild(t);
    return t;
  }

  function fahrenheit(c) { return Math.round(c * 9 / 5 + 32); }

  // A bar from cold to hot, the comfortable part of it drawn in.
  function thermo(t) {
    var bar = el('div', 'thermo');
    bar.setAttribute('aria-hidden', 'true');
    var at = function (c) { return Math.max(0, Math.min(100, (c - COLD) / (HOT - COLD) * 100)); };
    var band = el('i', 'thermo__band');
    band.style.left = at(t[0]) + '%';
    band.style.width = Math.max(2, at(t[1]) - at(t[0])) + '%';
    bar.appendChild(band);
    [-20, 0, 20, 40].forEach(function (c) {
      var tick = el('b', 'thermo__tick', c + '°');
      tick.style.left = at(c) + '%';
      bar.appendChild(tick);
    });
    return bar;
  }

  // Its class on the Tree of Life: mammals carry their young (but for the platypus and echidnas); birds sit on eggs.
  function classOf(s) { var r = D.tree.rows[s.row]; return r ? D.tree.classes[D.tree.orders[r[2]][2]][0] : ''; }
  function laysEggs(s) { return classOf(s) === 'birds' || /^(Ornithorhynchidae|Tachyglossidae)$/.test(s.fam || ''); }
  function bornOf(s) { return classOf(s) === 'mammals'; }

  /* ---------- The Tree of Life (the game's ZooSim.TreeOfLife.cs) ---------- */
  function inSentence(name) {
    // "Cats" as "cats", but "Old World monkeys" as it is.
    return / [A-Z]/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  }

  function treeOf(s) {
    var box = $('.tree');
    box.textContent = '';
    var r = D.tree.rows[s.row];
    if (!r) return;
    var ord = D.tree.orders[r[2]], cls = D.tree.classes[ord[2]];
    var path = el('p', 'tree__path');
    path.appendChild(el('span', null, cls[1]));
    path.appendChild(el('span', null, ord[0]));
    var fam = el('span', 'tree__fam', r[0]);
    if (r[1] && r[1] !== r[0]) fam.appendChild(el('i', null, ' ' + r[1]));
    path.appendChild(fam);
    box.appendChild(path);

    var dl = el('dl', 'facts');
    var open;
    if (s.gate === 's') open = 'From the start';
    else if (s.gate === 'c') open = "Never sold: it comes up a refuge's fresh water each late summer";
    else if (s.gate === 'f') open = 'First of its family';
    else if (typeof s.gate === 'number') open = 'With ' + s.gate + ' know-how in ' + inSentence(r[0]);
    else if (s.gate === 'r') {
      open = el('span', 'tree__when');
      if (s.rel && byId[s.rel]) {
        open.appendChild(el('span', null, 'When'));
        open.appendChild(mini(byId[s.rel]));
        open.appendChild(el('span', null, 'is at gold in one track'));
      } else open.textContent = 'When its living relative is at gold in one track';
    }
    row(dl, 'Opens', open);
    box.appendChild(dl);

    if (r[3].length > 1) {
      box.appendChild(el('h4', 'tree__h', r[3].length + ' in its family, in the order they open'));
      var list = el('div', 'tree__row');
      r[3].forEach(function (id) {
        if (!byId[id]) return;
        var m = mini(byId[id]);
        if (id === s.id) { m.classList.add('is-here'); m.setAttribute('aria-current', 'true'); }
        list.appendChild(m);
      });
      box.appendChild(list);
    }
    box.appendChild(el('p', 'tree__note', 'Know-how is the mastery earned with the animals you keep, counted by family, order and class.'));
  }

  // A fact in the strip under the map: its label over it.
  function stat(dl, label, value) {
    if (value == null || value === '') return;
    var pair = el('div');
    pair.appendChild(el('dt', null, label));
    pair.appendChild(el('dd', null, value));
    dl.appendChild(pair);
  }

  function row(dl, label, value) {
    if (value == null || value === '') return;
    dl.appendChild(el('dt', null, label));
    var dd = el('dd');
    if (typeof value === 'string') dd.textContent = value; else dd.appendChild(value);
    dl.appendChild(dd);
  }

  function mini(s) {
    var a = el('a', 'mini');
    a.href = '#' + s.id;
    a.dataset.open = s.id;
    var art = el('span', 'mini__art sp__art--' + (s.b || 'none'));
    var img = el('img');
    img.src = IMG + s.id + '.webp';
    img.alt = '';
    img.loading = 'lazy';
    art.appendChild(img);
    a.appendChild(art);
    a.appendChild(el('span', null, s.n));
    return a;
  }

  function metres(m) {
    if (m >= 1) return (Math.round(m * 10) / 10) + ' m';
    if (m >= 0.01) return Math.round(m * 100) + ' cm';
    return (Math.round(m * 10000) / 10) + ' mm';
  }

  // The animal beside a keeper, both as the game draws them.
  function layoutSize() {
    if (!current || !dlg.open) return;
    var box = $('.size');
    $$('figure', box).forEach(function (f) { f.remove(); });
    var f = current.f[form] || current.f[0];
    var k = D.keeper;
    var height = box.clientHeight - 56, width = box.clientWidth - 60;
    var scale = Math.min(height / Math.max(k.hm, f.hm), width / (k.wm + f.wm));
    var tiny = f.hm * scale < 5;
    box.appendChild(figure(IMG + 'keeper.webp', k.hm * scale, 'Keeper'));
    var young = f.k === 'young';
    box.appendChild(figure(IMG + 'big/' + f.f + '.webp', f.hm * scale, young ? 'Young' : current.n, tiny));
    var words = $('.size__words');
    var keeperTall = 1.7;
    var len = current.len ? metres(current.len) + ' long' : '';
    words.textContent = (young ? current.n + ', young. ' + (len ? 'Adults are ' + len + '. ' : '')
      : (len ? current.n + ': ' + len + '. ' : '')) + 'The keeper is ' + keeperTall + ' m tall.' +
      (tiny ? ' Too small to see at this scale.' : '');
  }

  function figure(src, h, label, tiny) {
    var fig = el('figure');
    if (tiny) fig.appendChild(el('span', 'size__dot'));
    else {
      var img = el('img');
      img.src = src;
      img.alt = '';
      img.style.height = Math.max(4, h) + 'px';
      fig.appendChild(img);
    }
    fig.appendChild(el('figcaption', null, label));
    return fig;
  }

  function step(d) {
    if (!current) return;
    var i = order.indexOf(current.id);
    if (i < 0 || !order.length) return;
    openAnimal(order[(i + d + order.length) % order.length], 'replace');
  }

  /* ---------- Events ---------- */
  function wire() {
    $('#q').addEventListener('input', function (e) {
      clearTimeout(typing);
      typing = setTimeout(function () { set('q', e.target.value); }, 120);
    });
    document.addEventListener('click', function (e) {
      var c = e.target.closest('[data-c]');
      if (c && (c.classList.contains('chipbtn') || c.classList.contains('cls'))) {
        set('c', c.classList.contains('chipbtn') && c.dataset.c === state.c ? '' : c.dataset.c);
        if (c.classList.contains('cls')) $('.finder').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      var open = e.target.closest('[data-open]');
      if (open) {
        e.preventDefault();
        openAnimal(open.dataset.open, dlg.open ? 'replace' : 'push');
        return;
      }
      var link = e.target.closest('.sp__link');
      if (link) {
        e.preventDefault();
        openAnimal(link.closest('.sp').dataset.id, 'push');
      }
    });
    [['#f-b', 'b'], ['#f-co', 'co'], ['#f-home', 'home'], ['#f-st', 'st'], ['#f-sort', 'sort']].forEach(function (pair) {
      $(pair[0]).addEventListener('change', function (e) { set(pair[1], e.target.value); });
    });
    $('.finder__reset').addEventListener('click', function () {
      ['q', 'c', 'b', 'co', 'home', 'st'].forEach(function (k) { state[k] = ''; });
      apply();
    });
    $('.dex__close').addEventListener('click', closeAnimal);
    $('.dex__prev').addEventListener('click', function () { step(-1); });
    $('.dex__next').addEventListener('click', function () { step(1); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeAnimal(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeAnimal(); });
    dlg.addEventListener('close', function () {
      current = null;
      document.title = baseTitle;
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    });
    dlg.addEventListener('keydown', function (e) {
      if (e.target.closest('input, select')) return;
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });
    addEventListener('popstate', function () {
      var id = location.hash.slice(1);
      if (id && byId[id]) openAnimal(id);
      else if (dlg.open) dlg.close();
    });
    var resizing;
    addEventListener('resize', function () {
      clearTimeout(resizing);
      resizing = setTimeout(function () { layoutLineup(); layoutSize(); }, 100);
    });
  }
})();
