// Deeds (26 December 2026): something to aim at.
//
// The game had a round (gather on the road, build at home), small cities to hunt and rivals to fight, and nothing
// that said what a player might do next or that they had done it: the last teaching line was "that is the
// journey", and after it the page was silent. This is a short ladder of deeds, each a thing the game already
// lets a player do. The journal shows the next three and those done; a ribbon says when one is done; the guide
// (the "?") names the next. A deed gives nothing but its tick: no goods, no strength, so nothing in the game's
// balance is touched.
//
// It only listens: to what the game tells the page, to the player's own journal (helm.js) and to where the city
// is. Kept in this browser (inkvalley.deeds), across every city a player takes.
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  if (!stage) return;
  function say(mouse, touch) { return window.valleyTouch ? window.valleyTouch.say(mouse, touch) : mouse; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // [what it is called, what to do]: in the order a journey tends to meet them
  var DEEDS = {
    out: ['Under way', function () { return say('Click the land and send your city somewhere.', 'Tap the land and send your city somewhere.'); }],
    load: ['First load aboard', function () { return 'Reach a place with a gold dot and collect what it gives.'; }],
    town: ['At home', function () { return 'Look inside your own town.'; }],
    build: ['Builders', function () { return 'Build, rebuild or raise a building in your town.'; }],
    places: ['Five places', function () { return 'Collect at five different places.' + count(state.places.length, 5); }],
    hunt: ['The hunt', function () { return say('Click a small city and chase it down.', 'Tap a small city and chase it down.'); }],
    full: ['A full town', function () { return 'Have all five buildings standing.'; }],
    lands: ['Four countries', function () { return 'Cross into three countries beyond the Copper Ford.' + count(lands(), 4); }],
    hunter: ['A seasoned hunter', function () { return 'Catch five small cities.' + count(state.catches, 5); }],
    mole: ['What moves under the ground', function () { return 'Find the burrowing city: listen for it, and look for ripples in the earth.'; }],
    battle: ['Colours struck', function () { return 'Beat a rival city in battle.'; }],
    sights: ['Twenty places found', function () { return 'Pass close by twenty places: the great chart keeps them.' + count(sights(), 20); }],
    high: ['A great house', function () { return 'Raise a building to its highest level.'; }],
    world: ['The whole chart', function () { return 'Find all ten countries, the sea among them.' + count(lands(), 10); }],
    company: ['Good company', function () { return 'Travel with another player: Travel together, on the title page.'; }]
  };
  // (what is known of the land is kept by realms.js)
  function lands() { return window.valleyRealms ? window.valleyRealms.known.realms.length : 0; }
  function sights() { return window.valleyRealms ? window.valleyRealms.known.places.length : 0; }
  var ORDER = Object.keys(DEEDS);
  function count(n, of) { return n > 0 && n < of ? ' (' + n + ' of ' + of + ')' : ''; }

  var state = { done: {}, places: [], catches: 0 };
  try {
    var kept = JSON.parse(localStorage.getItem('inkvalley.deeds') || 'null');
    if (kept && typeof kept === 'object') {
      if (kept.done && typeof kept.done === 'object') ORDER.forEach(function (id) { if (kept.done[id]) state.done[id] = +kept.done[id] || 1; });
      if (Array.isArray(kept.places)) state.places = kept.places.filter(function (p) { return typeof p === 'string'; }).slice(0, 60);
      if (kept.catches > 0) state.catches = Math.min(1e6, kept.catches | 0);
    }
  } catch (e) { /* nothing kept, or nothing can be: the deeds start afresh */ }
  function keep() { try { localStorage.setItem('inkvalley.deeds', JSON.stringify(state)); } catch (e) { /* this visit only */ } }
  function tally() { return ORDER.filter(function (id) { return state.done[id]; }).length; }
  function next() { var id = ORDER.find(function (id) { return !state.done[id]; }); return id ? { id: id, title: DEEDS[id][0], line: DEEDS[id][1]() } : null; }

  // ------------------------------------------------------------------------------------------ a deed done
  var ribbon = document.createElement('div');
  ribbon.id = 'deed-note'; ribbon.setAttribute('role', 'status'); ribbon.hidden = true;
  stage.appendChild(ribbon);
  var waiting = [], showing = 0, playing = false;
  function show() {
    if (showing || !waiting.length) return;
    // (a teaching line of the helm's stands in the same place: after it. It is never up for long)
    var help = document.getElementById('helm-hint');
    if (help && !help.hidden && help.offsetHeight) { showing = setTimeout(function () { showing = 0; show(); }, 500); return; }
    var id = waiting.shift();
    ribbon.innerHTML = '<small>Deed done · ' + tally() + ' of ' + ORDER.length + '</small><b>' + esc(DEEDS[id][0]) + '</b>';
    ribbon.hidden = false;
    ribbon.style.animation = 'none'; void ribbon.offsetWidth; ribbon.style.animation = '';
    try { if (window.inkSound && window.inkSound.cue) window.inkSound.cue('work'); } catch (e) { /* no sound */ }
    showing = setTimeout(function () { ribbon.hidden = true; showing = 0; setTimeout(show, 350); }, 4200);
  }
  function did(id) {
    if (state.done[id] || !DEEDS[id]) return;
    state.done[id] = Date.now();
    keep();
    waiting.push(id);
    // (not in the first second of a journey, when the land is still falling into place)
    setTimeout(show, playing ? 700 : 2500);
    try { if (window.valleyJournal) window.valleyJournal.add('deed', 'Deed done: ' + DEEDS[id][0] + ' (' + tally() + ' of ' + ORDER.length + ').'); } catch (e) { /* no journal */ }
    draw();
  }

  // ------------------------------------------------------------------------------------------ listening
  var hull = '';
  var atlas = window.valleyAtlas;
  if (atlas) {
    var start = atlas.start;
    atlas.start = function (which) { hull = which; playing = true; start.apply(atlas, arguments); draw(); };
  }
  if (window.valleyRealms) window.valleyRealms.onchange(function () {
    if (lands() >= 4) did('lands');
    if (lands() >= 10) did('world');
    if (sights() >= 20) did('sights');
    draw();
  });
  window.addEventListener('inkvalley-tell', function (e) {
    var a = String(e.detail).split(':');
    if (a[0] === 'sent') did('out');
    else if (a[0] === 'town' && a[1] === '1') did('town');
    else if (a[0] === 'burrow' && a[1] === 'found') did('mole');
    else if (a[0] === 'fight' && a[1] === 'won') {
      state.catches++; keep(); did('hunt');
      if (a[2] === 'mole') did('mole');
      if (state.catches >= 5) did('hunter'); else draw();
    }
  });
  function standing() {
    try { var s = JSON.parse(localStorage.getItem('inkvalley.town.' + hull) || 'null'); return s && Array.isArray(s.level) ? s.level : null; } catch (e) { return null; }
  }
  function wrapJournal() {
    var J = window.valleyJournal;
    if (!J || J.__deeds) return;
    var add = J.add;
    J.add = function (kind, text) {
      add.apply(J, arguments);
      if (typeof text !== 'string') return;
      if (kind === 'collect') {
        did('load');
        var place = text.split(' at ').pop().replace(/\.$/, '');
        if (place && state.places.indexOf(place) < 0) { state.places.push(place); keep(); if (state.places.length >= 5) did('places'); else draw(); }
      } else if (kind === 'build') {
        did('build');
        if (/raised to level 3/.test(text)) did('high');
        // (the town's ledger is written before the journal is: atlas.js)
        var levels = standing();
        if (levels && levels.length === 5 && levels.every(function (v) { return v >= 1; })) did('full');
      } else if (kind === 'battle' && / was beaten: /.test(text)) did('battle');
    };
    J.__deeds = true;
  }
  wrapJournal();
  setInterval(function () {
    playing = !document.body.classList.contains('choosing') && !!hull;
    var C = window.valleyCompany;
    if (playing && !state.done.company && C && C.status === 'together' && C.others.some(function (o) { return o.on; })) did('company');
  }, 3000);

  // ------------------------------------------------------------------------------------------ in the journal
  var box = document.createElement('section');
  box.id = 'deeds';
  function draw() {
    var body = document.querySelector('#helm-journal .body');
    if (body && box.parentNode !== body) body.insertBefore(box, body.firstChild);
    var undone = ORDER.filter(function (id) { return !state.done[id]; }), done = ORDER.filter(function (id) { return state.done[id]; });
    box.innerHTML = '<h3>Deeds <span>' + done.length + ' of ' + ORDER.length + '</span></h3>' +
      (undone.length ? '<ul>' + undone.slice(0, 3).map(function (id, i) {
        return '<li' + (i === 0 ? ' class="next"' : '') + '><b>' + esc(DEEDS[id][0]) + '</b><span>' + esc(DEEDS[id][1]()) + '</span></li>';
      }).join('') + '</ul>' : '<p class="all">Every deed is done. The valley knows your city.</p>') +
      (done.length ? '<p class="done">Done: ' + done.map(function (id) { return esc(DEEDS[id][0]); }).join(' · ') + '</p>' : '');
  }
  draw();
  document.addEventListener('DOMContentLoaded', draw);
  if (window.valleyTouch) window.valleyTouch.watch(draw);

  window.valleyDeeds = {
    get next() { return next(); }, get done() { return tally(); }, get of() { return ORDER.length; },
    get state() { return JSON.parse(JSON.stringify(state)); }
  };
}());
