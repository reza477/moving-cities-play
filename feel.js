// The feel of it (27 December 2026): small answers the page gives to what a player does and what happens to them.
//
// Asked for as "little animations or interactions that are missing from each battle or interaction that will bring
// the game to life and make it feel good doing that interaction". What the land does is the game's (World/Arms.cs);
// this is what the page can do over it. It changes no rule and no number: it listens, and shows.
//
//   * Goods fly from where they were won (a place's card, a caught city, a beaten rival) into the purse, and each
//     number jumps as they reach it.
//   * A building raised comes down on its ground with a thump, dust and a few sparks.
//   * In a battle of cities: a strength bar shows for a moment what the last hit took (a pale piece that lags
//     behind); the bar and the frame are knocked when your city is hit; the aim snaps on to its target; a crew sent
//     to a fire is seen to go; the volley's ring beats as both cities fire.
//   * A blow in a fight knocks the page's own frame, a little, the last one more.
//   * A touch of vibration under the finger, where a phone allows it (Android's browsers, and the iPhone app; an
//     iPhone's Safari does not). A switch for it stands in the settings only where there is something to switch.
//
// "Less motion" in the settings, and the phone's own setting for it, leave out all that moves.
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  if (!stage) return;
  function stored(key) { try { return localStorage.getItem('inkvalley.' + key); } catch (e) { return null; } }
  function store(key, v) { try { localStorage.setItem('inkvalley.' + key, v); } catch (e) { /* this visit only */ } }
  function still() { return document.body.classList.contains('less-motion') || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  // An order to the game (the list is above Command in ValleyStage.cs). Before the game is ready it goes nowhere.
  function order(text) { try { if (window.unityInstance) window.unityInstance.SendMessage('Valley', 'Command', text); } catch (e) { /* not there */ } }
  function restart(el, cls, ms) {
    if (!el || still()) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    clearTimeout(el['__' + cls]);
    el['__' + cls] = setTimeout(function () { el.classList.remove(cls); }, ms);
  }

  // ------------------------------------------------------------------------------------------ under the finger
  var app = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.feel;      // the iPhone app
  var coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  var able = !!app || (coarse && typeof navigator.vibrate === 'function');
  var wanted = stored('buzz') !== 'off';
  var BUZZ = { light: 8, medium: 18, heavy: 34, good: [10, 50, 16], warn: [26, 60, 26] };
  function buzz(kind) {
    if (!able || !wanted || document.hidden) return;
    try { if (app) app.postMessage(kind); else navigator.vibrate(BUZZ[kind] || 10); } catch (e) { /* the phone would rather not */ }
  }
  if (able) {
    var switches = document.querySelector('#helm-settings .switches');
    if (switches) {
      var line = document.createElement('div');
      line.className = 'line';
      line.innerHTML = '<span>Vibration</span><button type="button" id="feel-buzz"></button>';
      switches.appendChild(line);
      var button = line.querySelector('button');
      var draw = function () { button.textContent = wanted ? 'On' : 'Off'; button.setAttribute('aria-pressed', String(wanted)); };
      button.addEventListener('click', function () { wanted = !wanted; store('buzz', wanted ? 'on' : 'off'); draw(); buzz('medium'); });
      draw();
    }
    // whatever is pressed on the page is felt
    window.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || !e.target || !e.target.closest) return;
      if (e.target.closest('button')) buzz('light');
    }, true);
  }

  // ------------------------------------------------------------------------------------------ where things are
  var view = null, city = null, siteNow = -1, world = null;
  var atlas = window.valleyAtlas;
  if (atlas) {
    var start = atlas.start, frame = atlas.frame, gain = atlas.gain;
    atlas.start = function (which, map) { world = map; view = city = null; siteNow = -1; start.apply(atlas, arguments); };
    atlas.frame = function (x, y, w, h, tx, ty, site) { view = { x: x, y: y, w: w, h: h }; city = [tx, ty]; siteNow = site; frame.apply(atlas, arguments); };
    // what a caught city or a beaten rival brings: it comes from the player's city, where it was hauled aboard
    if (typeof gain === 'function') atlas.gain = function (load) { gain.apply(atlas, arguments); if (Array.isArray(load)) fly(load, cityAt()); };
  }
  function cityAt() {
    var W = stage.clientWidth, H = stage.clientHeight;
    if (!view || !city) return [W / 2, H / 2];
    return [(0.5 + (city[0] - view.x) / view.w) * W, (0.5 + (city[1] - 60 - view.y) / view.h) * H];
  }

  // ------------------------------------------------------------------------------------------ goods on the wing
  var sky = document.createElement('div');
  sky.id = 'feel-sky'; sky.setAttribute('aria-hidden', 'true');
  stage.appendChild(sky);
  // One small thing from a to b along a bow, in the stage's own pixels.
  function throwOne(node, a, b, ms, wait, bow, done) {
    node.className += ' fly';
    sky.appendChild(node);
    var mid = [(a[0] + b[0]) / 2 + bow[0], (a[1] + b[1]) / 2 + bow[1]], frames = [];
    for (var i = 0; i <= 12; i++) {
      var t = i / 12, u = 1 - t, x = u * u * a[0] + 2 * u * t * mid[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * mid[1] + t * t * b[1];
      var size = t < 0.18 ? 0.4 + t * 4.4 : 1.2 - 0.5 * (t - 0.18);
      frames.push({ transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + size.toFixed(2) + ')', opacity: t < 0.08 ? t * 12 : 1 });
    }
    var go = node.animate(frames, { duration: ms, delay: wait, easing: 'cubic-bezier(.35,.05,.55,1)', fill: 'both' });
    go.onfinish = go.oncancel = function () { node.remove(); if (done) done(); };
  }
  function fly(load, from) {
    if (still() || !document.body.animate || document.hidden) return;
    var R = stage.getBoundingClientRect();
    load.forEach(function (n, i) {
      if (!(n > 0)) return;
      var cell = document.getElementById('s' + i), item = cell && cell.parentNode, sign = item && item.querySelector('svg');
      if (!sign) return;
      var to = sign.getBoundingClientRect();
      if (!to.width) return;
      var end = [to.left - R.left + to.width / 2, to.top - R.top + to.height / 2], many = Math.min(6, 2 + Math.round(n / 3));
      for (var k = 0; k < many; k++) {
        var one = document.createElement('i');
        one.appendChild(sign.cloneNode(true));
        var a = [from[0] + (Math.random() - 0.5) * 56, from[1] + (Math.random() - 0.5) * 30];
        throwOne(one, a, end, 620 + Math.random() * 160, i * 90 + k * 55, [(Math.random() - 0.5) * 120, -40 - Math.random() * 60],
                 function () { restart(item, 'feel-in', 260); });
      }
    });
  }
  // The load on a place's card. (The page has taken it aboard already: this shows it going.)
  var pressed = null;
  document.addEventListener('click', function (e) {
    var take = e.target && e.target.closest ? e.target.closest('#collect') : null;
    if (!take) return;
    var r = take.getBoundingClientRect(), R = stage.getBoundingClientRect();
    pressed = { at: [r.left - R.left + r.width / 2, r.top - R.top + r.height / 2], t: performance.now(), site: siteNow };
  }, true);
  var GOODS = ['timber', 'scrap', 'rations'];
  function loadIn(text) {
    var load = [0, 0, 0], m, re = /(\d+) (timber|scrap|rations?)/g;
    while ((m = re.exec(text))) load[Math.max(0, GOODS.indexOf(m[2] === 'ration' ? 'rations' : m[2]))] += +m[1];
    return load;
  }

  // ------------------------------------------------------------------------------------------ a building goes up
  function puffAt(x, y, wide, sparks) {
    if (still() || !document.body.animate) return;
    for (var k = 0; k < 10 + sparks; k++) {
      var spark = k >= 10, p = document.createElement('i'), a = Math.random() * 6.283, far = wide * (spark ? 0.7 + Math.random() * 0.6 : 0.45 + Math.random() * 0.35);
      p.className = spark ? 'spark' : 'puff';
      p.style.left = x + 'px'; p.style.top = y + 'px';
      sky.appendChild(p);
      var dx = Math.cos(a) * far, dy = spark ? -Math.abs(Math.sin(a)) * far * 1.1 : Math.sin(a) * far * 0.32, s = spark ? 1 : 0.7 + Math.random() * 0.9;
      (function (node) {
        node.animate([{ transform: 'translate(-50%,-50%) scale(' + 0.4 * s + ')', opacity: 0.95 },
                      { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + (spark ? dy : dy - 6) + 'px)) scale(' + s * (spark ? 0.9 : 1.6) + ')', opacity: spark ? 1 : 0.6, offset: 0.45 },
                      { transform: 'translate(calc(-50% + ' + dx * 1.15 + 'px), calc(-50% + ' + (spark ? dy + wide * 0.5 : dy - 12) + 'px)) scale(' + s * (spark ? 0.2 : 2) + ')', opacity: 0 }],
                     { duration: spark ? 720 : 900, easing: 'ease-out', fill: 'both' }).onfinish = function () { node.remove(); };
      }(p));
    }
  }
  // (atlas.js paints a building once its sheet has come; a canvas nobody has painted is 300 by 150)
  function whenPainted(lot, tries, then) {
    var c = lot.querySelector('canvas');
    if (!tries || (c && (c.width !== 300 || c.height !== 150))) then(); else setTimeout(function () { whenPainted(lot, tries - 1, then); }, 40);
  }
  function raised(text) {
    var lot = document.querySelector('#square .lot[aria-pressed=true], #square .lot.lit');
    var grew = /built\.$|rebuilt\.$|raised to level/.test(text);
    if (!lot) return;
    var r = lot.getBoundingClientRect(), R = stage.getBoundingClientRect();
    if (!r.width) return;
    if (grew) {
      // its picture may still be on the way (the first building of a visit): it is kept out of sight until it can fall
      lot.classList.add('feel-wait');
      whenPainted(lot, 24, function () {
        lot.classList.remove('feel-wait');
        restart(lot, 'feel-raised', 640);
        restart(document.getElementById('square'), 'feel-thump', 660);
        setTimeout(function () { puffAt(r.left - R.left + r.width / 2, r.top - R.top + r.height * 0.84, Math.max(34, r.width * 0.62), 9); buzz('heavy'); }, still() ? 0 : 190);
      });
    } else {                                                // an order given: the workshop gives a nod
      restart(lot, 'feel-nod', 380);
      puffAt(r.left - R.left + r.width / 2, r.top - R.top + r.height * 0.4, Math.max(20, r.width * 0.34), 5);
    }
  }

  // ------------------------------------------------------------------------------------------ what the player's journal says
  var J = window.valleyJournal;
  if (J && !J.__felt) {
    var add = J.add;
    J.add = function (kind, text) {
      add.apply(J, arguments);
      try {
        if (kind === 'collect' && pressed && performance.now() - pressed.t < 1500) {
          fly(loadIn(text), pressed.at);
          buzz('good');
          // and on the land, crate after crate (the game's order "load": a build from before 27 December pays it no heed)
          var site = world && world.sites && world.sites[pressed.site];
          if (site) order('load:' + site.id);
          pressed = null;
        } else if (kind === 'build') setTimeout(function () { raised(String(text)); }, 0);      // (once the town is painted afresh)
        else if (kind === 'deed') buzz('good');
      } catch (e) { /* a flourish is never worth an error */ }
    };
    J.__felt = true;
  }

  // ------------------------------------------------------------------------------------------ blows
  function knock(hard) { restart(stage, hard ? 'feel-hard' : 'feel-knock', hard ? 420 : 240); }
  window.addEventListener('inkvalley-tell', function (e) {
    var a = String(e.detail).split(':');
    if (a[0] === 'fight') {
      if (a[1] === 'warn') buzz('warn');
      else if (a[1] === 'blow') { var last = a[3] === '0'; knock(last); buzz(last ? 'heavy' : 'medium'); }
      else if (a[1] === 'jab') buzz('light');
      else if (a[1] === 'won') buzz('good');
    } else if (a[0] === 'sent') buzz('light');
  });

  // ------------------------------------------------------------------------------------------ a battle of cities
  // The strength bars are drawn by siege-view.js, which sets a width. What a hit took is kept in sight a moment longer,
  // as a pale piece. Fire takes strength too, a point at a time: that is no hit, and must not shake the page while it burns.
  var HIT = 2.5;                                            // hundredths of the whole, at one go
  function watchBar(party, mine) {
    var hull = party.querySelector('.hull'), now = hull && hull.querySelector('i');
    if (!now) return;
    var ghost = document.createElement('u'), was = NaN, settled = true, fall, rest;
    hull.insertBefore(ghost, now);
    function to(w, how) { ghost.style.transition = how || 'none'; ghost.style.width = w + '%'; }
    new MutationObserver(function () {
      var w = parseFloat(now.style.width), before = was;
      if (!isFinite(w) || w === was) return;
      was = w;
      if (!(before - w >= HIT)) { if (settled) to(w); return; }
      if (settled && !still()) to(before);
      settled = false;
      clearTimeout(fall); clearTimeout(rest);
      fall = setTimeout(function () { to(was, still() ? 'none' : 'width .45s cubic-bezier(.5,0,.6,1)'); }, 400);
      rest = setTimeout(function () { settled = true; to(was); }, 900);
      restart(party, 'feel-struck', 380);
      if (mine) { knock(false); buzz('medium'); }
    }).observe(now, { attributes: true, attributeFilter: ['style'] });
  }
  var bar = document.getElementById('siege-bar');
  if (bar) {
    ['mine', 'theirs'].forEach(function (side) { var p = bar.querySelector('.party.' + side); if (p) watchBar(p, side === 'mine'); });
    // the clock to the next volley: it beats when it runs out
    var secs = bar.querySelector('.clock .secs'), before = NaN;
    if (secs) new MutationObserver(function () {
      var n = parseInt(secs.textContent, 10);
      if (isFinite(n) && n > before && before <= 1) { restart(bar.querySelector('.clock'), 'feel-fired', 520); }
      if (isFinite(n)) before = n;
    }).observe(secs, { childList: true, characterData: true, subtree: true });
  }
  // the aim snaps on; a crew is seen to run
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    var spot = e.target.closest('#siege-foe .spot');
    if (spot) { restart(spot, 'feel-lock', 420); buzz('medium'); return; }
    var row = e.target.closest('#siege-ward .row, #siege-town .spot'), siege = window.valleySiege && window.valleySiege.state;
    if (!row || !siege || still() || !row.animate) return;
    // whose building it is: the list has a row for each of the five, the town's window a mark for each that stands
    var rows = Array.prototype.slice.call(document.querySelectorAll('#siege-ward .row')), at = rows.indexOf(row);
    var house = at >= 0 ? siege.mine.b[at] : siege.mine.b.filter(function (x) { return x.spot === row; })[0];
    if (!house) return;
    var had = house.crews;
    setTimeout(function () {
      // (with every crew out, the one least needed is called over: so it is the building that is asked, not the count of crews)
      if (house.crews <= had) { restart(row, 'feel-no', 320); return; }
      var gone = document.querySelectorAll('#siege-ward .crews i.out');
      var pail = gone[gone.length - 1], sign = pail && pail.querySelector('svg'), badge = row.querySelector('.badge');
      if (!sign || !badge) return;
      var R = stage.getBoundingClientRect(), p = pail.getBoundingClientRect(), q = badge.getBoundingClientRect(), one = document.createElement('i');
      one.className = 'pail';
      one.appendChild(sign.cloneNode(true));
      throwOne(one, [p.left - R.left + p.width / 2, p.top - R.top + p.height / 2], [q.left - R.left + q.width / 2, q.top - R.top + q.height / 2], 420, 0, [26, -18], function () { restart(badge, 'feel-splash', 360); });
      buzz('medium');
    }, 0);
  }, true);

  window.valleyFeel = { buzz: buzz, fly: fly, get able() { return able; } };
}());
