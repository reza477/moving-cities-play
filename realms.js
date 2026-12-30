// The great map on the page (27 December 2026). Asked for in these words: "Make the map 5 times larger and more
// interesting." The land is the game's (World/Land.cs, tools/make_great_map.py); this is what a player learns of it:
//
//   - The chart fills in as the city travels. What the crew have not seen is bare parchment; the first valley they know.
//   - A country crossed into for the first time is announced with its emblem, and so, smaller, is one come back to.
//   - A place passed close by is found: a line says so, the journal keeps it, and it is on the chart from then on.
//   - Where goods are taken aboard, people talk: the crew hear of the nearest place they have not found, and it is
//     marked on the chart as a rumour. On land this wide a player wants to be told of somewhere to go.
//   - The great chart (N, or the small chart's corner): all the land across the window, the ten countries' emblems along
//     its foot, and every place known. Touch a place to read of it and to send the city there; touch the land to look.
//
// It changes no rule of the game: it listens to the game's lines, and gives orders a player could give by hand ("go:",
// "look:"). What is known is kept in this browser (inkvalley.realms), across every city a player takes.
(function () {
  'use strict';
  var stage = document.getElementById('stage'), atlas = window.valleyAtlas;
  if (!stage || !atlas) return;
  function say(mouse, touch) { return window.valleyTouch ? window.valleyTouch.say(mouse, touch) : mouse; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function order(text) { try { if (window.unityInstance) window.unityInstance.SendMessage('Valley', 'Command', text); } catch (e) { /* not there */ } }
  function still() { return document.body.classList.contains('less-motion') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  // the emblems, in the order they are painted (realms.webp, made by tools/make_realm_marks.py): five across, two down
  var MARKS = ['ford', 'snow', 'wood', 'fen', 'meadow', 'city', 'sand', 'red', 'ash', 'sea'];
  function emblem(id) {
    var n = Math.max(0, MARKS.indexOf(id));
    return '<i class="realm-mark" style="background-position:' + (n % 5) * 25 + '% ' + (n > 4 ? 100 : 0) + '%"></i>';
  }

  // ------------------------------------------------------------------------------------------ what is known
  var CELL = 120, SIGHT = 800, NEAR = 470;                  // stage pixels: a square of the chart, how far the crew see, how near a place is found
  var known = { realms: [], places: [], heard: [], seen: '' }, seen = null, across = 0, down = 0;
  try {
    var kept = JSON.parse(localStorage.getItem('inkvalley.realms') || 'null');
    if (kept && typeof kept === 'object') {
      ['realms', 'places', 'heard'].forEach(function (k) {
        if (Array.isArray(kept[k])) known[k] = kept[k].filter(function (v) { return typeof v === 'string' && /^[a-z]{1,20}$/i.test(v); }).slice(0, 200);
      });
      if (typeof kept.seen === 'string') known.seen = kept.seen;
    }
  } catch (e) { /* nothing kept, or nothing can be */ }
  var keeping = 0;
  function keep() {
    if (keeping) return;
    keeping = setTimeout(function () {
      keeping = 0;
      if (seen) known.seen = pack(seen);
      try { localStorage.setItem('inkvalley.realms', JSON.stringify(known)); } catch (e) { /* this visit only */ }
    }, 900);
  }
  function pack(a) { for (var s = '', i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unpack(s, n) {
    var a = new Uint8Array(n);
    try { var t = atob(s); if (t.length === n) for (var i = 0; i < n; i++) a[i] = t.charCodeAt(i); } catch (e) { /* start afresh */ }
    return a;
  }

  // ------------------------------------------------------------------------------------------ the land
  var world = null, hull = '', here = null, playing = false, places = [], where = '', middle = {};
  function realmAt(x, y) {
    if (!world || !world.realmMap || !world.realms) return null;
    var c = world.realmCell || CELL, rows = world.realmMap;
    var row = rows[Math.max(0, Math.min(rows.length - 1, Math.floor(y / c)))];
    var n = row.charCodeAt(Math.max(0, Math.min(row.length - 1, Math.floor((x - world.west) / c)))) - 97;
    return world.realms[n] || null;
  }
  // What the small chart calls the land the view is over. The old land kept the names of its four provinces.
  function label(x, y) {
    var r = realmAt(x, y);
    if (!r) return '';
    if (r.id !== 'ford') return r.name.replace(/^The /, '');
    return y >= 864 ? (x >= 2494 ? 'Ash Fields' : 'Saltwash') : (x >= 2494 ? 'Iron Downs' : 'Copper Ford');
  }
  function placeOf(id) { return places.find(function (p) { return p.id === id; }); }
  function bit(x, y) { return y * across + x; }
  function sees(x, y) {
    if (!seen) return true;
    var cx = Math.floor((x - world.west) / CELL), cy = Math.floor(y / CELL);
    if (cx < 0 || cy < 0 || cx >= across || cy >= down) return false;
    var b = bit(cx, cy);
    return !!(seen[b >> 3] & (1 << (b & 7)));
  }

  // ------------------------------------------------------------------------------------------ the veil: parchment over what is not known
  // One picture of it, 12 stage pixels to a pixel, rubbed out where the city has been; it lies over both charts.
  var veil = document.createElement('canvas'), ink = null, veilAt = 12;
  function newVeil() {
    veil.width = Math.ceil(world.wide / veilAt); veil.height = Math.ceil(world.height / veilAt);
    ink = veil.getContext('2d');
    // (drawn in a sheet 432 across, whatever the picture's own size)
    var w = 432, h = 432 * world.height / world.wide, fit = veil.width / w;
    ink.setTransform(fit, 0, 0, fit, 0, 0);
    ink.globalCompositeOperation = 'source-over';
    ink.fillStyle = '#d8bd88'; ink.fillRect(0, 0, w, h);
    // a paper's grain and a few pen strokes, always the same
    var s = 7;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < 900; i++) { ink.fillStyle = r() < .5 ? 'rgba(255,240,205,.10)' : 'rgba(120,84,40,.07)'; ink.fillRect(r() * w, r() * h, 4 + r() * 22, .4 + r() * 1.4); }
    ink.strokeStyle = 'rgba(92,60,28,.42)'; ink.lineWidth = .55; ink.lineCap = 'round';
    for (i = 0; i < 90; i++) {                              // hills, as a mapmaker marks what he has only heard of
      var x = r() * w, y = r() * h, k = 3 + r() * 3;
      ink.beginPath(); ink.moveTo(x - k, y); ink.quadraticCurveTo(x - k * .2, y - k * 1.5, x + k, y); ink.moveTo(x + k * .2, y - k * .7); ink.lineTo(x + k * .55, y - k * .1); ink.stroke();
    }
    ink.setTransform(1, 0, 0, 1, 0, 0);
    var before = unpack(known.seen, seen.length);
    for (var cy = 0; cy < down; cy++) for (var cx = 0; cx < across; cx++) {
      var b = bit(cx, cy);
      var home = (cx + .5) * CELL + world.west > -960 && (cx + .5) * CELL + world.west < 2494 && cy * CELL < 864;
      if (home || (before[b >> 3] & (1 << (b & 7)))) { seen[b >> 3] |= 1 << (b & 7); rub((cx + .5) * CELL, (cy + .5) * CELL, 200); }
    }
  }
  function rub(x, y, r) {                                   // pixels of the land, from its west edge
    x /= veilAt; y /= veilAt; r /= veilAt;
    ink.globalCompositeOperation = 'destination-out';
    var g = ink.createRadialGradient(x, y, r * .45, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.6, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ink.fillStyle = g;
    ink.beginPath(); ink.arc(x, y, r, 0, 7); ink.fill();
  }
  var rubbed = null;
  function look(x, y) {
    if (rubbed && Math.abs(rubbed[0] - x) + Math.abs(rubbed[1] - y) < 90) return;
    rubbed = [x, y];
    var fresh = false, r = SIGHT / CELL, mx = (x - world.west) / CELL, my = y / CELL;
    for (var cy = Math.max(0, Math.floor(my - r)); cy <= Math.min(down - 1, Math.ceil(my + r)); cy++)
      for (var cx = Math.max(0, Math.floor(mx - r)); cx <= Math.min(across - 1, Math.ceil(mx + r)); cx++) {
        var dx = cx + .5 - mx, dy = (cy + .5 - my) * 1.35;  // the view is wider than it is tall
        if (dx * dx + dy * dy > r * r) continue;
        var b = bit(cx, cy);
        if (!(seen[b >> 3] & (1 << (b & 7)))) { seen[b >> 3] |= 1 << (b & 7); fresh = true; rub((cx + .5) * CELL, (cy + .5) * CELL, 200); }
      }
    if (fresh) { keep(); dots(); if (great && !great.hidden) drawGreat(); }
  }
  // The small chart is atlas.js's, made anew at every start. The veil goes between its painting and its marks, and a place
  // the crew have not seen has no dot there.
  function dressChart() {
    var chart = document.getElementById('chart'), svg = chart && chart.querySelector('svg');
    if (!svg) return;
    veil.className = 'veil';
    chart.insertBefore(veil, svg);
    dots();
  }
  function dots() {
    if (!world) return;
    document.querySelectorAll('#chart-sites [data-site]').forEach(function (d) {
      var p = world.sites[+d.dataset.site];
      var on = known.places.indexOf(p.id) >= 0 || sees(p.x, p.y), heard = !on && known.heard.indexOf(p.id) >= 0;
      d.classList.toggle('unseen', !on && !heard); d.classList.toggle('heard', heard);
    });
  }

  // ------------------------------------------------------------------------------------------ what is announced
  var banner = document.createElement('div'), note = document.createElement('div');
  banner.id = 'realm-banner'; banner.hidden = true; banner.setAttribute('role', 'status');
  note.id = 'find-note'; note.hidden = true; note.setAttribute('role', 'status');
  stage.appendChild(banner); stage.appendChild(note);
  var bannerFor = 0, lines = [], noteFor = 0, lastBanner = {};
  function busy() {
    return stage.classList.contains('fighting') || stage.classList.contains('siege') || stage.classList.contains('in-town') || document.body.classList.contains('choosing');
  }
  function announce(r, first) {
    clearTimeout(bannerFor);
    banner.className = first ? 'first' : '';
    banner.innerHTML = emblem(r.id) + '<span>' + (first ? '<small>A new country · ' + known.realms.length + ' of ' + world.realms.length + '</small>' : '') +
      '<b>' + esc(r.name) + '</b><em>' + esc(r.note) + '</em></span>';
    banner.hidden = false;
    banner.style.animation = 'none'; void banner.offsetWidth; banner.style.animation = '';
    if (first) cue('work');
    bannerFor = setTimeout(function () { banner.hidden = true; }, first ? 5600 : 3000);
  }
  function cue(name) { try { if (window.inkSound && window.inkSound.cue) window.inkSound.cue(name); } catch (e) { /* no sound */ } }
  function journal(kind, text) { try { if (window.valleyJournal) window.valleyJournal.add(kind, text); } catch (e) { /* no journal */ } }
  function enter(id) {
    if (!world || !playing) return;
    var r = world.realms.find(function (q) { return q.id === id; });
    if (!r || where === id) return;
    var began = where === '';
    where = id;
    var first = known.realms.indexOf(id) < 0;
    if (first) {
      known.realms.push(id); keep();
      if (id !== 'ford') journal('find', 'Came into ' + r.name.replace(/^The /, 'the ') + ', ' + r.note + '.');
      changed();
    }
    // (the first country is where the journey starts: the title page has just said so)
    if (began && id === 'ford') return;
    if (!first && Date.now() - (lastBanner[id] || 0) < 90000) return;     // no more than a word now and then at a border
    lastBanner[id] = Date.now();
    if (!busy()) announce(r, first);
  }
  function tellLine(html) { lines.push(html); showLine(); }
  function showLine() {
    if (noteFor || !lines.length) return;
    var deed = document.getElementById('deed-note'), help = document.getElementById('helm-hint');
    while (lines.length > 2) lines.shift();                // (where places lie thick: the journal keeps them all)
    if (busy() || (deed && !deed.hidden) || (help && !help.hidden) || !banner.hidden) { noteFor = setTimeout(function () { noteFor = 0; showLine(); }, 900); return; }
    note.innerHTML = lines.shift();
    note.hidden = false;
    note.style.animation = 'none'; void note.offsetWidth; note.style.animation = '';
    noteFor = setTimeout(function () { note.hidden = true; noteFor = setTimeout(function () { noteFor = 0; showLine(); }, 300); }, 4200);
  }
  function find(p, quiet) {
    if (known.places.indexOf(p.id) >= 0) return;
    known.places.push(p.id);
    known.heard = known.heard.filter(function (id) { return id !== p.id; });
    keep(); dots();
    if (quiet) { changed(); return; }
    tellLine('<small>Found · ' + known.places.length + ' of ' + places.length + '</small><b>' + esc(p.label) + '</b><em>' + esc(p.note || '') + '</em>');
    journal('find', 'Found ' + p.label + (p.note ? ', ' + p.note : '') + '.');
    changed();
  }
  // People talk where goods change hands: the nearest place not yet found, and which way it lies.
  var WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  function wayTo(a, b) { return WAYS[(Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)) + 8) % 8]; }
  function hear(from) {
    var best = null, d = 1e18;
    places.forEach(function (p) {
      if (p.id === from.id || known.places.indexOf(p.id) >= 0 || known.heard.indexOf(p.id) >= 0 || sees(p.x, p.y)) return;
      var q = (p.x - from.x) * (p.x - from.x) + (p.y - from.y) * (p.y - from.y);
      if (q < d) { d = q; best = p; }
    });
    if (!best) return;
    known.heard.push(best.id); keep(); dots();
    var way = wayTo([from.x, from.y], [best.x, best.y]);
    tellLine('<small>They speak of a place to the ' + way + '</small><b>' + esc(best.label) + '</b><em>' + esc(best.note || '') + '</em>');
    journal('find', 'At ' + from.label + ' they spoke of ' + best.label + ', to the ' + way + '.');
    changed();
  }

  // ------------------------------------------------------------------------------------------ the great chart
  var great = null, table, land, marks, names, card, tally, chosen = null, near = false, dragged = false;
  var LENS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.7 10.5h5.6"/><path class="more" d="M10.5 7.7v5.6"/></svg>';
  function makeGreat() {
    great = document.createElement('section');
    great.id = 'great-chart'; great.hidden = true; great.setAttribute('role', 'dialog'); great.setAttribute('aria-label', 'The great chart');
    great.innerHTML = '<div class="sheet"><header><h2>The Great Chart</h2><p class="tally"></p><button type="button" class="closer" aria-pressed="false">' + LENS + '<span>Closer</span></button>' +
      '<button type="button" class="shut" aria-label="Close the great chart">×</button></header>' +
      '<div class="table"><div class="land"><img alt="" draggable="false"><canvas></canvas><div class="names"></div><div class="marks"></div><div class="friends"></div><i class="you"></i></div></div>' +
      '<div class="known"></div><div class="card" role="status"></div></div>';
    stage.appendChild(great);
    table = great.querySelector('.table'); land = great.querySelector('.land'); marks = great.querySelector('.marks'); names = great.querySelector('.names');
    card = great.querySelector('.card'); tally = great.querySelector('.tally');
    great.querySelector('.shut').addEventListener('click', shut);
    great.addEventListener('pointerdown', function (e) { e.stopPropagation(); if (e.target === great) shut(); });
    great.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true });
    great.querySelector('.closer').addEventListener('click', function () { closer(!near); });
    window.addEventListener('resize', function () { if (near) closer(false); });
    // a mouse takes hold of the chart and pulls it along (a finger does so by itself)
    var from = null;
    table.addEventListener('pointerdown', function (e) { dragged = false; if (near && e.pointerType === 'mouse' && !e.button) from = [e.clientX, e.clientY, table.scrollLeft, table.scrollTop]; });
    window.addEventListener('pointermove', function (e) {
      if (!from) return;
      if (Math.abs(e.clientX - from[0]) + Math.abs(e.clientY - from[1]) > 5) dragged = true;
      if (dragged) { table.scrollLeft = from[2] + from[0] - e.clientX; table.scrollTop = from[3] + from[1] - e.clientY; }
    });
    window.addEventListener('pointerup', function () { from = null; });
    land.addEventListener('click', function (e) {
      if (dragged) { dragged = false; return; }
      var b = e.target.closest('button');
      if (b) { choose(b.dataset.id); return; }
      var r = land.getBoundingClientRect();
      var x = world.west + (e.clientX - r.left) / r.width * world.wide, y = (e.clientY - r.top) / r.height * world.height;
      order('look:' + Math.round(x) + ':' + Math.round(y));
      shut();
    });
  }
  // Closer: the chart two and a half times as large, to be pulled about under the same window, from where the city is or the
  // place that was chosen. Where places lie thick, as in the first valley, a finger can then pick one out.
  function closer(on) {
    near = on;
    var b = great.querySelector('.closer');
    // (on a phone held upright the window grows into the paper below it, as far as that goes)
    var upright = window.innerWidth <= 700 && window.innerHeight > window.innerWidth;
    table.style.height = on ? (upright ? Math.round(table.clientWidth * 1.15) : table.clientHeight) + 'px' : '';
    great.classList.toggle('near', on);
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('span').textContent = on ? 'All the land' : 'Closer';
    var p = chosen && placeOf(chosen);
    middleOn(p ? [p.x, p.y] : here);
  }
  function middleOn(at) {
    if (!at) return;
    table.scrollLeft = (at[0] - world.west) / world.wide * table.scrollWidth - table.clientWidth / 2;
    table.scrollTop = at[1] / world.height * table.scrollHeight - table.clientHeight / 2;
  }
  function per(x, y) { return 'left:' + ((x - world.west) / world.wide * 100).toFixed(3) + '%;top:' + (y / world.height * 100).toFixed(3) + '%'; }
  function drawGreat() {
    var c = land.querySelector('canvas');
    c.width = veil.width; c.height = veil.height;
    c.getContext('2d').drawImage(veil, 0, 0);
    names.innerHTML = world.realms.map(function (r) {
      var m = middle[r.id];
      if (!m) return '';
      var on = known.realms.indexOf(r.id) >= 0;
      return '<span class="' + (on ? '' : 'unknown') + '" style="' + per(m[0], m[1]) + '">' + (on ? esc(r.name) : '?') + '</span>';
    }).join('');
    marks.innerHTML = places.map(function (p) {
      var on = known.places.indexOf(p.id) >= 0, heard = known.heard.indexOf(p.id) >= 0;
      if (!on && !heard && !sees(p.x, p.y)) return '';
      return '<button type="button" data-id="' + p.id + '" class="' + (on ? 'found' : heard ? 'heard' : 'seen') + (chosen === p.id ? ' on' : '') + '" style="' + per(p.x, p.y) + '" aria-label="' + esc(p.label) + '"></button>';
    }).join('');
    great.querySelector('.known').innerHTML = MARKS.map(function (id) {
      var r = world.realms.find(function (q) { return q.id === id; }), on = known.realms.indexOf(id) >= 0;
      return r ? '<span class="' + (on ? '' : 'unknown') + '">' + emblem(id) + '<b>' + (on ? esc(r.name.replace(/^The /, '')) : 'Not found yet') + '</b></span>' : '';
    }).join('');
    tally.textContent = known.realms.length + ' of ' + world.realms.length + ' countries · ' + known.places.length + ' of ' + places.length + ' places';
    drawYou(); drawCard();
  }
  // The player's own city, and those of a company (together.js) wherever they are, with their names: a press there looks at them.
  var company = '';
  function drawYou() {
    if (here) land.querySelector('.you').style.cssText = per(here[0], here[1]);
    var C = window.valleyCompany, html = (C ? C.others : []).filter(function (p) { return p.on && p.x !== null; }).map(function (p) {
      return '<i style="' + per(+p.x, +p.y) + ';--flag:' + p.colour + '"><b>' + esc(p.name) + '</b></i>';
    }).join('');
    if (html !== company) { company = html; land.querySelector('.friends').innerHTML = html; }
  }
  function choose(id) { chosen = id; marks.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.id === id); }); drawCard(); }
  function drawCard() {
    var p = chosen && placeOf(chosen);
    if (!p) { card.innerHTML = '<p>' + say('Click a place to read of it, or the land to look there.', 'Tap a place to read of it, or the land to look there.') + '</p>'; return; }
    var on = known.places.indexOf(p.id) >= 0, S = window.CityStores, r = realmAt(p.x, p.y);
    card.innerHTML = '<div><b>' + esc(p.label) + '</b><em>' + (on || known.heard.indexOf(p.id) < 0 ? '' : 'heard of · ') + esc(p.note || '') + (r ? ' · ' + esc(r.name) : '') + '</em>' +
      (on && S && S.fieldNotes[p.id] ? '<span>' + esc(S.fieldNotes[p.id]) + '</span>' : '') + '</div>' +
      '<div class="ways"><button type="button" class="seal go">Go there' + far(p) + '</button><button type="button" class="look">Look</button></div>';
    card.querySelector('.go').addEventListener('click', function () { order('go:' + family() + ':' + p.id); order('home'); shut(); });
    card.querySelector('.look').addEventListener('click', function () { order('look:' + Math.round(p.x) + ':' + Math.round(p.y)); shut(); });
  }
  function family() { var S = window.CityStores; try { return S.book(hull, null).ship[1]; } catch (e) { return 'round'; } }
  function far(p) {
    if (!here) return '';
    var unit = (world.units || []).find(function (u) { return u.id === family(); }), pace = (unit && unit.speed) || 34;
    var s = Math.hypot((p.dockX || p.x) - here[0], (p.dockY || p.y) - here[1]) / pace * 1.15;
    return s < 5 ? '' : '<small>' + (s < 55 ? 'about ' + Math.max(5, Math.round(s / 5) * 5) + ' s' : 'about ' + Math.round(s / 60) + ' min') + '</small>';
  }
  function open() {
    if (!world || !playing || document.body.classList.contains('choosing') || stage.classList.contains('in-town')) return;
    if (!great) makeGreat();
    if (window.valleyHelm) window.valleyHelm.close();
    great.hidden = false; stage.classList.add('charting-land');
    var img = land.querySelector('img');
    if (!img.getAttribute('src')) img.src = 'chart-great.webp';
    if (chosen && !placeOf(chosen)) chosen = null;
    drawGreat();
    middleOn(here);                                         // (on a narrow screen the chart is wider than its window)
    if (window.valleyPause && window.valleyPause.read) window.valleyPause.read('chart', true);
  }
  function shut() {
    if (!great || great.hidden) return;
    if (near) closer(false);
    great.hidden = true; stage.classList.remove('charting-land');
    if (window.valleyPause && window.valleyPause.read) window.valleyPause.read('chart', false);
  }
  window.addEventListener('keydown', function (e) {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape' && great && !great.hidden) { shut(); e.stopPropagation(); e.preventDefault(); }
    else if (e.key.toLowerCase() === 'n') { if (great && !great.hidden) shut(); else open(); }
  }, true);

  // ------------------------------------------------------------------------------------------ listening
  var hearers = [], lastLook = 0;
  function changed() { hearers.forEach(function (f) { try { f(); } catch (e) { /* a listener's own trouble */ } }); }
  var start = atlas.start, frame = atlas.frame;
  atlas.start = function (which, map) {
    hull = which; world = map; playing = true; where = ''; rubbed = null; chosen = null;
    places = (map.sites || []).filter(function (s) { return s.label; });
    across = Math.ceil(map.wide / CELL); down = Math.ceil(map.height / CELL);
    seen = new Uint8Array(Math.ceil(across * down / 8));
    newVeil();
    // where each country's name is written: the middle of its squares
    var sum = {};
    (map.realmMap || []).forEach(function (row, j) {
      for (var i = 0; i < row.length; i++) {
        var r = map.realms[row.charCodeAt(i) - 97]; if (!r) continue;
        var s = sum[r.id] = sum[r.id] || [0, 0, 0]; s[0] += i + .5; s[1] += j + .5; s[2]++;
      }
    });
    middle = {};
    Object.keys(sum).forEach(function (id) { middle[id] = [map.west + sum[id][0] / sum[id][2] * (map.realmCell || CELL), sum[id][1] / sum[id][2] * (map.realmCell || CELL)]; });
    start.apply(atlas, arguments);
    dressChart();
    addCorner();
  };
  atlas.frame = function (x, y, w, h, tx, ty) {
    frame.apply(atlas, arguments);
    here = [tx, ty];
    var now = Date.now();
    if (!world || now - lastLook < 400) return;
    lastLook = now;
    // what lies round the city when it sets out is known already: a journey does not begin with a dozen announcements
    if (!rubbed) places.forEach(function (p) { if (Math.hypot(p.x - tx, (p.y - ty) * 1.35) < 640) find(p, true); });
    look(tx, ty);
    if (great && !great.hidden) drawYou();
    for (var i = 0; i < places.length; i++) {
      var p = places[i];
      if (known.places.indexOf(p.id) >= 0) continue;
      var a = Math.hypot(p.x - tx, p.y - ty), b = Math.hypot((p.dockX || p.x) - tx, (p.dockY || p.y) - ty);
      if (Math.min(a, b) < NEAR) { find(p); break; }        // one at a time: the next is found half a second later
    }
    var r = realmAt(tx, ty), s = realmAt(tx, ty + 190);
    if (s && s.id === 'sea') r = s;                          // the beach is the sea's: few cities get their feet further in
    if (r) enter(r.id);
  };
  function addCorner() {
    var box = document.getElementById('compass');
    if (!box || box.querySelector('#unroll')) return;
    var b = document.createElement('button');
    b.id = 'unroll'; b.type = 'button'; b.setAttribute('aria-label', 'Open the great chart');
    b.dataset.tip = 'The great chart|N|All the land, the countries and the places you know. Choose one and go there.';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
    b.addEventListener('click', open);
    box.querySelector('.compass-row').appendChild(b);
  }
  // goods taken aboard (the journal hears of it from atlas.js)
  function wrapJournal() {
    var J = window.valleyJournal;
    if (!J || J.__realms) return;
    var add = J.add;
    J.add = function (kind, text) {
      add.apply(J, arguments);
      if (kind !== 'collect' || typeof text !== 'string') return;
      var name = text.split(' at ').pop().replace(/\.$/, ''), p = places.find(function (q) { return q.label === name; });
      if (!p) return;
      find(p);
      setTimeout(function () { hear(p); }, 1500);
    };
    J.__realms = true;
  }
  wrapJournal();
  // the title page over the game: nothing is announced behind it, and the chart is put away
  new MutationObserver(function () {
    if (!document.body.classList.contains('choosing')) { if (world) playing = true; return; }
    playing = false; shut(); banner.hidden = true;
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  window.valleyRealms = {
    at: realmAt, label: label, sees: sees, open: open, shut: shut, emblem: emblem, enter: enter, find: function (id) { var p = placeOf(id); if (p) find(p); },
    onchange: function (f) { hearers.push(f); },
    get known() { return { realms: known.realms.slice(), places: known.places.slice(), heard: known.heard.slice(), of: world ? [world.realms.length, places.length] : [10, 92] }; },
    get reading() { return !!great && !great.hidden; }
  };
}());
