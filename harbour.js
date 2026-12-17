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
    panel.querySelector('.image').src = 'portraits/' + chosen + '.png';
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
      preview.src = 'portraits/' + model[0] + '.png';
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

  function cover(open) {
    root.hidden = !open;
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
    if (failed || root.hidden) return;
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
    cover(false);
    guidePlayer();
  }

  function resume() {
    if (root.hidden || !current) return;
    order('resume');
    cover(false);
  }

  change.addEventListener('click', function () {
    if (tour || !current || !root.hidden) return;
    order('menu');
    cover(true);
  });
  play.addEventListener('click', begin);
  back.addEventListener('click', resume);
  document.addEventListener('keydown', function (e) {
    if (root.hidden || e.altKey || e.metaKey || e.ctrlKey) return;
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
