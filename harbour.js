// The game starts loading behind the book. A choice made during loading is kept.
var harbour = (function () {
  'use strict';
  var root = document.getElementById('harbour');
  var board = document.getElementById('families');
  var play = document.getElementById('depart');
  var label = play.querySelector('span');
  var back = document.getElementById('resume');
  var change = document.getElementById('mark-city');
  var map = document.getElementById('stage');
  var notice = document.getElementById('charting');
  var address = new URLSearchParams(location.search);
  var tour = address.has('cities') || address.has('bench');
  var options = [
    { title: 'Tracked', key: 'rail', models: [
      ['round', 'Ring crawler', 'Hauls extra timber. Slow in water.'],
      ['tank', 'Twin tracks', 'Turns in place. Slow in water.']
    ] },
    { title: 'Flying', key: 'air', models: [
      ['sky', 'Balloon', 'Flies over rivers. Small cargo.'],
      ['wing', 'Winged', 'Fast flight. Carries less cargo.']
    ] },
    { title: 'Kaiju', key: 'wild', models: [
      ['beast', 'Hornback', 'Slow on land. Wades well.'],
      ['knight', 'Iron knight', 'Heavy armour. A slow stride.']
    ] }
  ];
  var chosen = 'round', loaded = false, waiting = false, current = '', timer = 0, failed = false;
  var panels = [];
  var shown = [0, 0, 0];
  var remembered;
  try { remembered = localStorage.getItem('inkvalley.hull'); } catch (e) {}

  function choose(n, side, animate) {
    var spec = options[n], model = spec.models[side], panel = panels[n];
    shown[n] = side;
    chosen = model[0];
    panels.forEach(function (other, i) {
      other.classList.toggle('picked', n === i);
      other.querySelectorAll('.model').forEach(function (button, j) {
        button.setAttribute('aria-pressed', String(i === n && j === side));
      });
    });
    panel.dataset.variant = chosen;
    panel.querySelector('.image').src = 'portraits/' + chosen + '.webp';
    panel.querySelector('.description').textContent = model[2];
    panel.querySelector('.portrait').setAttribute('aria-label', 'Select ' + spec.title + ' city, ' + model[1]);
    if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      panel.querySelector('.image').animate([{ transform: 'translateY(6px) scale(.95)', opacity: .65 },
        { transform: 'translateY(0) scale(1)', opacity: 1 }], { duration: 260, easing: 'ease-out' });
    play.setAttribute('aria-label', (current ? 'Start a new journey with ' : 'Enter the valley with ') + model[1]);
  }

  options.forEach(function (family, i) {
    var panel = document.createElement('section');
    panel.className = 'family ' + family.key;
    panel.setAttribute('aria-label', family.title);
    panel.innerHTML =
      '<button type="button" class="portrait"><span class="crest" aria-hidden="true"></span>' +
      '<span class="family-name">' + family.title + '</span>' +
      '<span class="painting"><img class="image" alt="" draggable="false"></span></button>' +
      '<div class="models"></div><p class="description"></p>';
    family.models.forEach(function (model, j) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'model';
      button.textContent = model[1];
      button.addEventListener('click', function () { choose(i, j, true); });
      panel.querySelector('.models').appendChild(button);
      var preview = new Image();
      preview.src = 'portraits/' + model[0] + '.webp';
    });
    panel.querySelector('.portrait').addEventListener('click', function () { choose(i, shown[i], true); });
    board.appendChild(panel);
    panels.push(panel);
    choose(i, 0, false);
  });
  choose(0, 0, false);
  options.forEach(function (spec, i) {
    spec.models.forEach(function (m, j) { if (remembered === m[0]) choose(i, j, false); });
  });

  // ---- The title page moves (the PC, 21 December 2026; harbour.css has what moves and why). The painting
  // is laid in a box of its own exactly where "cover" would put it, so that what moves over it (the sun's glow,
  // cloud, birds, motes in the light, glints on the river) can be placed on the painting itself, in its own
  // hundredths, and drift with it. Nothing is made for a player who has asked for less motion.
  var still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var scenery = document.createElement('div');
  scenery.className = 'scenery';
  scenery.setAttribute('aria-hidden', 'true');
  root.insertBefore(scenery, root.firstChild);
  root.classList.add('scened');
  function placeScenery() {
    // the title page's own size, not the window's: opened from an iPhone's Home Screen the window's height stops
    // short of the foot of the screen, and the page is made the whole screen's height (screen.css)
    var W = 1672, H = 941, box = scenery.parentNode.getBoundingClientRect();       // ford.webp (the painting's own size)
    var vw = box.width || window.innerWidth, vh = box.height || window.innerHeight;
    var k = Math.max(vw / W, vh / H), w = W * k, h = H * k;
    scenery.style.width = w + 'px';
    scenery.style.height = h + 'px';
    scenery.style.left = (vw - w) / 2 + 'px';
    scenery.style.top = (vh - h) / 2 + 'px';
  }
  placeScenery();
  window.addEventListener('resize', placeScenery);
  (function makeScenery() {
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function add(cls, vars, html) {
      var el = document.createElement('i');
      el.className = cls;
      for (var k in vars) el.style.setProperty('--' + k, vars[k]);
      if (html) el.innerHTML = html;
      scenery.appendChild(el);
    }
    add('sun', {});
    if (still) { add('tint', {}); return; }
    var i;
    for (i = 0; i < 4; i++)
      add('cloud', { y: rnd(1, 19) + '%', w: rnd(22, 38) + '%', o: rnd(0.22, 0.42).toFixed(2),
                     t: rnd(95, 150).toFixed(0) + 's', d: -rnd(0, 140).toFixed(0) + 's' });
    var wing = '<svg viewBox="0 0 40 16"><path class="wing" d="M20 9Q12 1 1.5 5Q12 3.6 20 11Z"/>' +
               '<path class="wing" d="M20 9Q28 1 38.5 5Q28 3.6 20 11Z"/></svg>';
    for (i = 0; i < 3; i++)
      add('bird', { y: rnd(9, 27) + '%', s: rnd(1.1, 1.8).toFixed(2) + '%', t: rnd(24, 38).toFixed(0) + 's',
                    d: -(i * 11 + rnd(0, 6)).toFixed(0) + 's', f: rnd(0.38, 0.55).toFixed(2) + 's', rise: -rnd(2, 9).toFixed(1) + 'vh' }, wing);
    add('tint', {});                    // the page's darker foot, over the land and the sky, under what shines
    for (i = 0; i < 16; i++)
      add('mote', { x: rnd(14, 86) + '%', y: rnd(42, 90) + '%', s: rnd(0.25, 0.55).toFixed(2) + '%',
                    t: rnd(8, 14).toFixed(1) + 's', d: -rnd(0, 14).toFixed(1) + 's', dx: rnd(-3, 3).toFixed(1) + 'vw' });
    // where the river catches the light, in the painting's own hundredths: the stream in front, by the bridge,
    // and far off
    [[50, 80], [53, 84], [56, 88], [59, 86], [61, 90], [63, 87], [65, 92], [67, 89], [58, 94], [62, 96], [55, 91],
     [64, 83], [60, 79], [66, 96], [69, 78], [71, 85], [73, 90], [68, 94], [45, 84], [47, 88], [49, 93],
     [58, 74], [62, 73], [67, 72], [70, 74], [48, 57], [51, 55], [53, 60]].forEach(function (p, n) {
      var far = p[1] < 65, star = !far && n % 3 === 0;
      add('glint' + (star ? ' star' : ''), { x: (p[0] + rnd(-0.6, 0.6)).toFixed(1) + '%', y: (p[1] + rnd(-0.5, 0.5)).toFixed(1) + '%',
                     s: (far ? rnd(0.6, 0.9) : star ? rnd(1.1, 1.7) : rnd(1.3, 2.4)).toFixed(2) + '%', t: rnd(2, 3.6).toFixed(1) + 's', d: -rnd(0, 4).toFixed(1) + 's' });
    });
  }());
  var leaving = false, leavingTimer = 0;

  // open: the title page is shown (and comes in); else it is put away, falling into the valley when the player
  // sets out (fall), at once otherwise.
  function cover(open, fall) {
    clearTimeout(leavingTimer);
    if (!open && fall && !root.hidden && !still) {
      leaving = true;
      root.classList.add('leaving');
      leavingTimer = setTimeout(function () { leaving = false; root.classList.remove('leaving'); root.hidden = true; }, 640);
    } else {
      leaving = false;
      root.classList.remove('leaving');
      root.hidden = !open;
    }
    if (open) { root.classList.remove('enter'); void root.offsetWidth; root.classList.add('enter'); }
    document.body.classList.toggle('choosing', open);
    map.inert = open;
    map.setAttribute('aria-hidden', String(open));
    if (open) {
      back.hidden = !current;
      label.textContent = current ? 'Start a new journey' : 'Enter the valley';
      if (current) {
        var selected = root.querySelector('[aria-pressed=true]');
        play.setAttribute('aria-label', 'Start a new journey with ' + selected.textContent);
        selected.focus({ preventScroll: true });
      }
    } else {
      map.querySelector('canvas').focus({ preventScroll: true });
    }
  }
  cover(!tour);

  function guidePlayer() {
    clearTimeout(timer);
    if (!address.has('bench') && (address.has('teach') || stored('taught') !== '1'))
      timer = setTimeout(function () { lesson.on = true; teach(); }, 1200);
  }

  function begin() {
    if (failed || root.hidden || leaving) return;
    if (!loaded) {
      waiting = true;
      label.textContent = 'Opening the valley…';
      play.setAttribute('aria-busy', 'true');
      return;
    }
    waiting = false;
    label.textContent = 'Enter the valley';
    play.removeAttribute('aria-busy');
    clearTimeout(lesson.swap);
    lesson.on = false;
    lesson.did = {};
    lesson.chosen = lesson.shows = '';
    lesson.town = false;
    lesson.rings = -1;
    lesson.lastFrom = lesson.lastTo = 0;
    hint.textContent = '';
    hint.style.opacity = 0;
    current = chosen;
    order('begin:' + chosen);
    store('hull', current);
    cover(false, true);
    guidePlayer();
  }

  function resume() {
    if (root.hidden || leaving || !current) return;
    order('resume');
    cover(false, true);
  }

  change.addEventListener('click', function () {
    if (tour || !current || !root.hidden) return;
    order('menu');
    cover(true);
  });
  play.addEventListener('click', begin);
  back.addEventListener('click', resume);
  document.addEventListener('keydown', function (e) {
    if (root.hidden || leaving || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape') { resume(); return; }
    var index = options.findIndex(function (family, i) { return family.models[shown[i]][0] === chosen; });
    var direction = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (direction) index = (index + direction + 3) % 3;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') shown[index] = 1 - shown[index];
    else if (e.key === 'Enter' && e.target === document.body) { e.preventDefault(); begin(); return; }
    else return;
    e.preventDefault();
    choose(index, shown[index], true);
    root.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  });

  return {
    ready: function () {
      loaded = true;
      notice.hidden = true;
      if (tour) { cover(false); guidePlayer(); return; }
      change.hidden = false;
      change.classList.add('shown');
      if (waiting) begin();
    },
    progress: function (n) {
      if (!waiting || tour || failed) return;
      notice.hidden = false;
      notice.textContent = 'Loading ' + Math.round(n * 100) + '%';
    },
    failed: function (text) {
      failed = true;
      play.disabled = true;
      notice.hidden = false;
      notice.textContent = text;
    }
  };
}());
