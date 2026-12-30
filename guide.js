// The guide (26 December 2026): what everything on the screen is, and how to play, on one sheet. The "?" opens it.
//
// Why: the page names its controls in tips that follow a mouse (atlas.js). A finger has no pointer to rest on a
// button, so on a phone eleven marks and buttons had no names at all, and the "?" itself did nothing a player
// could see (it started the teaching lines again). Now the "?" lays a name beside every control that is on the
// screen at that moment, and on the land itself beside the player's city, a place to gather at and a small city
// to hunt: the round of the game (travel, gather, build, hunt) is said on the things it is done with, not on a
// sheet of words laid over them. (A sheet was tried first: on a phone it covered the city it was talking about.)
// On a computer the names carry their keys.
//
// It reads the page as it is: a control that is hidden gets no name, a battle or an open town gets its own
// names. The game is held meanwhile (helm.js, valleyPause.read), unless the player had paused already or a
// fight is on. A tap anywhere puts the names away; a button at the foot starts the first steps again.
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  if (!stage) return;
  function say(mouse, touch) { return window.valleyTouch ? window.valleyTouch.say(mouse, touch) : mouse; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var box = document.createElement('div');
  box.id = 'guide'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Help: what everything is');
  box.innerHTML = '<div class="names"></div>' +
    '<div class="bar"><p class="next"></p><button type="button" class="again">Show the first steps again</button>' +
    '<button type="button" class="seal back">Back to the game</button></div>';
  stage.appendChild(box);
  var names = box.querySelector('.names'), bar = box.querySelector('.bar');

  // ------------------------------------------------------------------------------------------ what is where
  // The view and the land, as the game tells atlas.js: listened in on and passed on unchanged (as hunt.js does).
  var view = null, world = null;
  var atlas = window.valleyAtlas;
  if (atlas) {
    var start = atlas.start, frame = atlas.frame;
    atlas.start = function (which, map) { world = map; view = null; start.apply(atlas, arguments); };
    atlas.frame = function (x, y, w, h, tx, ty) { view = { x: x, y: y, w: w, h: h, tx: tx, ty: ty }; frame.apply(atlas, arguments); };
  }

  // A control and its name. The key, on a computer, is read from the control's own tip (name|key|line).
  // [selector, name, where the name stands: 'in' for a panel, which carries it on its own top edge]
  var wasPaused = false;
  function controls() {
    var tap = say('click', 'tap'), Tap = say('Click', 'Tap');
    if (stage.classList.contains('in-town')) return [
      ['#purse', 'What you carry: buildings cost it'],
      ['#choices', Tap + ' a building, then give it an order', 'in'],
      ['#square', 'Your town: a + is open ground', 'in'],
      ['#outside', 'Back to the map']
    ];
    var list = [
      ['#mark-city', 'Change city'],
      ['#purse', 'What you carry: timber, scrap, rations'],
      ['#mark-book', 'Journal'], ['#mark-gear', 'Settings'], ['#mark-sound', 'Sound'],
      ['#together-roster', 'Your company: who travels with you'],
      ['#visit', 'Your town: build here'], ['#pace', 'Speed'], ['#pause', wasPaused ? 'Go on' : 'Pause'],
      ['#compass', 'The whole land: ' + tap + ' to look', 'in'],
      ['#unroll', 'The great chart: places you know'],
      ['#stop:not(.moving)', 'This place: what it gives, and when', 'in']
    ];
    if (stage.classList.contains('siege')) list.push(
      ['#siege-bar .clock', 'Both cities fire when the ring closes'],
      ['#siege-foe .glass', 'Their town: ' + tap + ' a building to aim at it', 'in'],
      ['#siege-ward', Tap + ' a fire to send a crew; ' + say('right-click', 'hold a finger on it') + ' to call one back', 'in'],
      ['#siege-tag', 'The rival. Shells fall where a city was: keep moving']);
    return list;
  }

  function seen(el) {
    if (!el || el.hidden || !el.isConnected) return null;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return null;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 ? r : null;
  }
  function keyOf(el) {
    if (window.valleyTouch && window.valleyTouch.on) return '';
    var t = el.dataset && el.dataset.tip ? el.dataset.tip.split('|') : [];
    return t[1] || '';
  }

  // ------------------------------------------------------------------------------------------ laying it out
  var placed = [];
  // how much of a box would lie over what is already placed (0: none of it, with a little air between)
  function over(a) {
    var sum = 0;
    placed.forEach(function (b) {
      var w = Math.min(a.right, b.right + 4) - Math.max(a.left, b.left - 4), h = Math.min(a.bottom, b.bottom + 3) - Math.max(a.top, b.top - 3);
      if (w > 0 && h > 0) sum += w * h;
    });
    return sum;
  }
  // One name: beside what it names, where there is room, with a thin line to it.
  // target: the thing's box in the stage's own pixels. A control's name stands under it in the upper half of the
  // screen and over it in the lower, stepping further off while another name is in the way. A panel carries its
  // name on its own top edge ("inside"). A name on the land tries above first, then below, within the band the
  // rows of controls leave free (S.top to S.bottom).
  function name(text, key, target, S, inside, onLand) {
    var n = document.createElement('p');
    n.className = 'name' + (onLand ? ' land' : '');
    n.innerHTML = '<b>' + esc(text) + '</b>' + (key ? '<kbd>' + esc(key) + '</kbd>' : '');
    names.appendChild(n);
    var w = n.offsetWidth, h = n.offsetHeight;
    var cx = target.left + target.width / 2;
    var pad = 6, lo = pad + S.sl, hi = S.width - S.sr - pad;
    var fit = function (x) { return Math.max(lo, Math.min(hi - w, x)); };
    var left = fit(cx - w / 2);
    // (a name may also stand off to one side, its line still coming down on the thing; a panel's keeps the middle)
    var lefts = inside ? [left] : [left, fit(cx - 18), fit(cx - w + 18)];
    var gap = 9, step = h + 4, tries = [], k;
    var below = function (i) { return target.bottom + gap + i * step; }, above = function (i) { return target.top - gap - h - i * step; };
    if (inside) for (k = 0; k < 5; k++) tries.push([target.top - h / 2 + k * step, 0]);
    else if (onLand) for (k = 0; k < 3; k++) { tries.push([above(k), -1]); tries.push([below(k), 1]); }
    else if (target.top + target.height / 2 < S.height * 0.5) for (k = 0; k < 5; k++) tries.push([below(k), 1]);
    else for (k = 0; k < 5; k++) tries.push([above(k), -1]);
    var floor = onLand ? S.top + 3 : S.st + 4, ceil = (onLand ? S.bottom - 3 : S.height - S.sb - 4) - h;
    // the first place that lies over nothing; failing that, a control's name takes the place that lies over least
    var pick = null, box2 = null, least = Infinity;
    tries.some(function (c) {
      if (c[0] < floor || c[0] > ceil) return false;
      return lefts.some(function (x) {
        var b = { left: x, right: x + w, top: c[0], bottom: c[0] + h }, o = over(b);
        if (o < least) { least = o; pick = c; box2 = b; left = x; }
        return o === 0;
      });
    });
    if (!pick || (onLand && least > 0)) { n.remove(); return null; }      // on the land, better no name than one over another
    placed.push(box2);
    n.style.left = left + 'px';
    n.style.top = pick[0] + 'px';
    // the line from the name to what it names
    if (pick[1]) {
      var lead = pick[1] > 0 ? pick[0] - target.bottom : target.top - (pick[0] + h);
      n.style.setProperty('--lead', Math.max(0, lead) + 'px');
      n.style.setProperty('--at', Math.max(8, Math.min(w - 8, cx - left)) + 'px');
      n.classList.add(pick[1] > 0 ? 'under' : 'over');
    }
    return box2;
  }

  function draw() {
    names.replaceChildren();
    placed = [];
    var R = stage.getBoundingClientRect();
    // the phone's own furniture (screen.css): read off a probe, since a custom property may hold env()
    var probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;visibility:hidden;left:var(--sl,0px);top:var(--st,0px);right:var(--sr,0px);bottom:var(--sb,0px)';
    stage.appendChild(probe);
    var P = probe.getBoundingClientRect();
    var S = { width: R.width, height: R.height, sl: Math.max(0, P.left - R.left), st: Math.max(0, P.top - R.top),
              sr: Math.max(0, R.right - P.right), sb: Math.max(0, R.bottom - P.bottom) };
    probe.remove();
    function local(r) { return { left: r.left - R.left, top: r.top - R.top, width: r.width, height: r.height, right: r.right - R.left, bottom: r.bottom - R.top }; }

    // what to aim at next (deeds.js), over the two buttons
    var deed = window.valleyDeeds ? window.valleyDeeds.next : null;
    bar.querySelector('.next').innerHTML = deed ? 'Next deed: <b>' + esc(deed.title) + '</b>. ' + esc(deed.line) : '';
    // the bar at the foot and the controls keep their places in the reckoning, so that no name is laid over one
    var foot = seen(bar);
    if (foot) placed.push(local(foot));
    var list = controls(), found = [];
    list.forEach(function (c) {
      var el = document.querySelector(c[0]), r = seen(el);
      if (r) found.push([c, el, local(r)]);
    });
    found.forEach(function (f) { if (f[0][2] !== 'in') placed.push(f[2]); });
    // left to right, so that names in one row step down in turn; a panel's name last, since it has its whole
    // edge to stand on and the others have one place
    found.sort(function (a, b) { return (a[0][2] === 'in') - (b[0][2] === 'in') || a[2].left - b[2].left; });
    found.forEach(function (f) { name(f[0][1], keyOf(f[1]), f[2], S, f[0][2] === 'in', false); });

    // on the land itself: the player's city, a place to gather at, a small city (not in a town's window).
    // The band the rows of controls and their names leave free is the land's; each thing keeps its own place in
    // the reckoning before any is named, so that no name is laid over another thing.
    var top = S.st, bottom = S.height - S.sb;
    placed.forEach(function (b) { if (b.bottom < S.height * 0.42) top = Math.max(top, b.bottom); else if (b.top > S.height * 0.58) bottom = Math.min(bottom, b.top); });
    S.top = top; S.bottom = bottom;
    if (view && !stage.classList.contains('in-town')) {
      var at = function (x, y) { return [(0.5 + (x - view.x) / view.w) * S.width, (0.5 + (y - view.y) / view.h) * S.height]; };
      var within = function (p) { return p[0] > S.sl + 40 && p[0] < S.width - S.sr - 40 && p[1] > top + 12 && p[1] < bottom - 12; };
      var spot = function (p, half, up) {            // up: how far the thing rises above its place (a city's painting stands on it)
        return { left: p[0] - half, right: p[0] + half, top: p[1] - (up || half), bottom: p[1] + (up ? half * 0.3 : half), width: half * 2, height: (up || half) + (up ? half * 0.3 : half) };
      };
      var scale = S.width / view.w, tap = say('click', 'tap'), Tap = say('Click', 'Tap');
      var land = [];
      var city = at(view.tx, view.ty);
      if (isFinite(city[0]) && within(city)) land.push(['Your city: ' + tap + ' the land and it goes there', spot(city, 50 * scale, 96 * scale)]);
      if (world && world.sites) {
        var best = null, bestD = 1e12;
        world.sites.forEach(function (s) {
          if (!s.label) return;
          var p = at(s.x, s.y), d = (s.x - view.tx) * (s.x - view.tx) + (s.y - view.ty) * (s.y - view.ty);
          if (within(p) && d > 150 * 150 && d < bestD) { bestD = d; best = p; }
        });
        if (best) land.push(['A place to gather at: ' + tap + ' its gold dot', spot(best, 11)]);
      }
      var herd = window.valleyHerd || [], prey = null, preyD = 1e12;
      herd.forEach(function (q) {
        if (q.kind === 'rumour') return;
        var p = at(q.x, q.y), d = (q.x - view.tx) * (q.x - view.tx) + (q.y - view.ty) * (q.y - view.ty);
        if (within(p) && d < preyD) { preyD = d; prey = p; }
      });
      if (prey && !stage.classList.contains('siege')) land.push(['A small city: ' + tap + ' it to hunt it for its cargo', spot(prey, 24 * scale, 40 * scale)]);
      land.forEach(function (l) { placed.push(l[1]); });
      land.forEach(function (l) { name(l[0], '', l[1], S, false, true); });
    }
  }

  // ------------------------------------------------------------------------------------------ open and shut
  var shown = false, held = false;
  function open() {
    if (shown || document.body.classList.contains('choosing')) return;
    shown = true;
    try { if (window.valleyHelm) window.valleyHelm.close(); } catch (e) { /* no helm */ }
    stage.classList.add('guiding');
    wasPaused = !!(window.valleyPause && window.valleyPause.on);
    held = !!(window.valleyPause && window.valleyPause.read && window.valleyPause.read('guide', true));
    box.hidden = false;
    draw();
    var help = document.getElementById('mark-help');
    if (help) help.classList.add('on');
  }
  function shut() {
    if (!shown) return;
    shown = false;
    box.hidden = true;
    stage.classList.remove('guiding');
    if (held && window.valleyPause && window.valleyPause.read) window.valleyPause.read('guide', false);
    held = false;
    var help = document.getElementById('mark-help');
    if (help) help.classList.remove('on');
  }
  box.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('.again')) { shut(); if (window.valleyFirstSteps) window.valleyFirstSteps(); return; }
    shut();
  });
  // the game under the sheet does not hear what is done on it
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'contextmenu'].forEach(function (n) {
    box.addEventListener(n, function (e) { e.stopPropagation(); if (n === 'contextmenu') e.preventDefault(); });
  });
  window.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (shown && (e.key === 'Escape' || e.key === '?' || e.key === 'Enter')) { e.preventDefault(); e.stopPropagation(); shut(); }
    else if (!shown && e.key === '?' && !document.body.classList.contains('choosing')) { e.preventDefault(); e.stopPropagation(); open(); }
  }, true);
  window.addEventListener('resize', function () { if (shown) draw(); });
  new MutationObserver(function () { if (shown && document.body.classList.contains('choosing')) shut(); })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });

  window.valleyGuide = { open: open, shut: shut, toggle: function () { if (shown) shut(); else open(); }, get on() { return shown; } };
}());
