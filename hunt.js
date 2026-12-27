// The words of the hunt and of a fight (20 December 2026).
//
// The game says what is happening as short lines of text (the 'inkvalley-tell' event, which the teaching
// lines also listen to); this file turns the ones about the hunt into what a player reads:
//
//   hunt:after:<kind>:<name>                 the city has been sent after a small city
//   fight:warn:<kind>:<name>                 a fight is about to begin: the warning
//   fight:blow:<n>:<left>:<of>:<took>:<x>:<y> the city's blow landed: what it took, and where on the map
//   fight:jab:<n>:<took>                     the small one hit back
//   fight:won:<kind>:<name>:<timber>:<scrap>:<rations>   it is caught, with what it carried
//   burrow:near | burrow:far | burrow:found:<name>        the city under the ground
//   herd:<kind>,<x>,<y>,<hunted>,<running>;...            where the small cities are, twice a second (for the chart)
//
// What is caught goes into the town's stores through atlas.js (valleyAtlas.gain), and makes the town a
// little stronger. The town's guard is how hard the city hits: the game is told it (order 'power:<n>') when a
// journey begins and whenever it changes.
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  if (!stage) return;
  var box = document.createElement('div');
  box.id = 'hunt';
  box.innerHTML = '<div id="hunt-banner" role="status" hidden><small></small><b></b><span></span></div>';
  stage.appendChild(box);
  var banner = box.firstChild, parts = banner.children, timer = 0, leaving = 0;
  var hull = '', view = null, lastGuard = -1;
  var nouns = { wagon: 'a wagon-town', skiff: 'a sky-skiff', calf: 'a young kaiju', mole: 'the burrowing city' };
  // What a catch adds to the town for good: [guard, health]. A stronger guard hits harder in the next fight.
  var spoils = { wagon: [1, 0], skiff: [0, 3], calf: [1, 3], mole: [2, 10] };
  var goods = ['timber', 'scrap', 'rations'];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mine() {
    try { return window.CityStores.fleets[hull][0]; } catch (e) { return 'Your city'; }
  }
  function show(kind, small, big, line, ms) {
    clearTimeout(timer); clearTimeout(leaving);
    banner.className = kind;
    parts[0].textContent = small;
    parts[1].textContent = big;
    parts[2].innerHTML = line;
    banner.hidden = false;
    // start the way in again, even when a banner is already showing
    banner.style.animation = 'none'; void banner.offsetWidth; banner.style.animation = '';
    timer = setTimeout(hide, ms);
  }
  function hide() {
    if (banner.hidden) return;
    banner.classList.add('leaving');
    leaving = setTimeout(function () { banner.hidden = true; }, 420);
  }
  // A number rising from a point of the map (stage pixels, as the game counts them).
  function number(text, x, y, small) {
    if (!view) return;
    var n = document.createElement('i');
    n.className = 'hunt-hit' + (small ? ' small' : '');
    n.textContent = text;
    n.style.left = (0.5 + (x - view.x) / view.w) * 100 + '%';
    n.style.top = (0.5 + (y - view.y) / view.h) * 100 + '%';
    n.setAttribute('aria-hidden', 'true');
    box.appendChild(n);
    setTimeout(function () { n.remove(); }, 1050);
  }
  // While a fight is on, the stage carries the class "fighting" (a fight broken off says nothing at its end, so
  // the class is let go after half a minute whatever happens).
  var fightTimer = 0;
  function fighting(on) {
    var stage = document.getElementById('stage');
    clearTimeout(fightTimer);
    if (stage) stage.classList.toggle('fighting', on);
    if (on) fightTimer = setTimeout(function () { fighting(false); }, 30000);
  }
  // Tell the game how hard this city hits: its town's guard.
  function power() {
    var atlas = window.valleyAtlas;
    if (!atlas || !atlas.active || typeof window.order !== 'function') return;
    var guard = atlas.guard;
    if (guard === lastGuard || !(guard > 0)) return;
    lastGuard = guard;
    window.order('power:' + guard);
  }

  // The chart and this file both want to know where the view is and which city is played: listen in on what
  // the game tells atlas.js, and pass it on unchanged.
  var atlas = window.valleyAtlas;
  if (atlas) {
    var start = atlas.start, frame = atlas.frame;
    atlas.start = function (which, map) {
      hull = which; lastGuard = -1; view = null;
      window.valleyHerd = [];
      banner.hidden = true;
      start(which, map);
      setTimeout(power, 0);          // never an order from inside the game's own call
    };
    atlas.frame = function (x, y, w, h) {
      view = { x: x, y: y, w: w, h: h };
      frame.apply(atlas, arguments);
    };
  }
  setInterval(power, 1500);

  window.valleyHerd = [];
  window.addEventListener('inkvalley-tell', function (e) {
    var text = String(e.detail), a = text.split(':');
    if (a[0] === 'herd') {
      window.valleyHerd = text.length > 5 ? text.slice(5).split(';').map(function (one) {
        var v = one.split(',');
        return { kind: v[0], x: +v[1], y: +v[2], hunted: v[3] === '1', running: v[4] === '1' };
      }) : [];
      return;
    }
    if (a[0] === 'hunt' && a[1] === 'after') {
      show('chase', 'The hunt is on', a[3], esc(mine()) + ' is after ' + nouns[a[2]] + '. It will run, and it will tire.', 4200);
    } else if (a[0] === 'fight' && a[1] === 'warn') {
      show('warn', 'A fight', mine() + ' against ' + a[3], (a[2] === 'mole' ? 'The burrowing city' : 'It') + ' turns to face you.', 2800);
      fighting(true);
    } else if (a[0] === 'fight' && a[1] === 'blow') {
      number('\u2212' + a[5], +a[6], +a[7], false);
    } else if (a[0] === 'fight' && a[1] === 'won') {
      var load = [+a[4] || 0, +a[5] || 0, +a[6] || 0], more = spoils[a[2]] || [0, 0];
      var line = load.map(function (n, i) { return n ? '<i>+' + n + ' ' + goods[i] + '</i>' : ''; }).join('');
      if (more[0]) line += '<i>Guard +' + more[0] + '</i>';
      if (more[1]) line += '<i>Health +' + more[1] + '</i>';
      show('won', 'Caught', a[3], line, 5200);
      fighting(false);
      try { if (window.valleyAtlas && window.valleyAtlas.gain) window.valleyAtlas.gain(load, more[0], more[1]); } catch (err) { }
      power();
    } else if (a[0] === 'burrow' && a[1] === 'near') {
      show('chase', 'Something moves under the ground', 'Listen', 'The beeps quicken as you close in. Look for ripples in the earth, and stand over them.', 6000);
    } else if (a[0] === 'burrow' && a[1] === 'found') {
      show('warn', 'It breaks the surface', a[2], 'The burrowing city, loaded with ore.', 2600);
    }
  });
}());
