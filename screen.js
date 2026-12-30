// The whole screen (21 December 2026).
//
// The map fills the window, whatever its shape (index.html, screen.css). This file does what a style sheet cannot:
//
//   * It tells the game what kind of screen it is on (the order "shape": how many of the screen's pixels make
//     one of the page's, and the least size the land may be drawn at). On a touch screen the land is then drawn
//     at a size a thumb can use, showing less of it at once, where it used to be a desk's view made small.
//   * The whole screen. Where a browser can give a page its whole screen (a computer, an Android phone, an
//     iPad), the settings have a switch for it, and on a touch screen setting out from the title page asks for
//     it. An iPhone's Safari cannot do that for a page in a tab: it keeps its own bars round it. There the game
//     says how to put it on the Home Screen, from where it opens by itself with nothing round it.
//     manifest.webmanifest and the head of index.html make that a proper app: its name, its picture, and the
//     game's own address to start from.
//   * "?safe=left,top,right,bottom" on the address pretends a phone's notch and bars, in pixels, to try a
//     phone's layout on a computer. "?comfort=0.6" tries another least size for the land (page pixels to one
//     stage pixel; 0.55 on a touch screen unless told, 0 leaves the view as a desk has it).
(function () {
  'use strict';
  var query = new URLSearchParams(location.search);
  var root = document.documentElement;
  function stored(key) { try { return localStorage.getItem('inkvalley.' + key); } catch (e) { return null; } }
  function store(key, v) { try { localStorage.setItem('inkvalley.' + key, v); } catch (e) { /* this visit only */ } }

  var safe = (query.get('safe') || '').split(',').map(parseFloat);
  if (safe.length === 4 && safe.every(isFinite))
    ['--sl', '--st', '--sr', '--sb'].forEach(function (name, i) { root.style.setProperty(name, Math.max(0, safe[i]) + 'px'); });

  var coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  // opened from a phone's Home Screen (or installed as an app): there is no browser round the page
  var alone = navigator.standalone === true ||
    !!(window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches));
  var apple = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  root.classList.toggle('alone', alone);

  // ---------------------------------------------------------------------------------- the size of the land
  var asked = parseFloat(query.get('comfort'));
  var comfort = isFinite(asked) ? Math.max(0, Math.min(2, asked)) : (coarse ? 0.55 : 0);
  var game = null, pixels = 1;
  function tell() {
    if (!game) return;
    try { game.SendMessage('Valley', 'Command', 'shape:' + pixels + ':' + comfort); } catch (e) { /* the game is not there */ }
  }

  // ---------------------------------------------------------------------------------- the whole screen
  var request = root.requestFullscreen || root.webkitRequestFullscreen;
  var leave = document.exitFullscreen || document.webkitExitFullscreen;
  function can() { return !!request && !!leave && (document.fullscreenEnabled === true || document.webkitFullscreenEnabled === true); }
  function on() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function fill(want) {
    try {
      if (want && !on()) { var asking = request.call(root, { navigationUI: 'hide' }); if (asking && asking.catch) asking.catch(function () {}); }
      else if (!want && on()) leave.call(document);
    } catch (e) { /* refused: the page stays as it is */ }
  }
  // Setting out, on a touch screen in a browser: the whole screen, unless the player has switched it off.
  // (A browser gives it only inside a tap, and this is one.)
  ['depart', 'resume'].forEach(function (id) {
    var button = document.getElementById(id);
    if (button) button.addEventListener('click', function () {
      if (coarse && !alone && can() && stored('screen') !== 'off') fill(true);
    }, true);
  });

  // (as Safari had it in the iOS simulator on 21 December 2026: Share is in the menu at the left of the address,
  // and Add to Home Screen under View More in the sheet that opens)
  var HOW = 'For the whole screen on an iPhone: in Safari tap the menu beside the address, then <b>Share</b>, then ' +
            '<b>Add to Home Screen</b> (it may be under <b>View More</b>). Open <b>Moving Cities</b> from the Home Screen.';
  // In the settings (helm.js builds them before this file runs): a switch where the browser can do it, and
  // on an iPhone in Safari the way to the Home Screen.
  var panel = document.getElementById('helm-settings');
  if (panel) {
    var before = panel.querySelector('h3');
    var switches = panel.querySelector('.switches');          // (helm.js: the block the switches stand in)
    if (can()) {
      var line = document.createElement('div');
      line.className = 'line';
      line.innerHTML = '<span>Whole screen</span><button type="button" id="screen-fill"></button>';
      if (switches) switches.appendChild(line); else before.parentNode.insertBefore(line, before);
      var button = line.querySelector('button');
      var draw = function () { button.textContent = on() ? 'On' : 'Off'; button.setAttribute('aria-pressed', String(on())); };
      button.addEventListener('click', function () { var want = !on(); store('screen', want ? 'on' : 'off'); fill(want); });
      ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (name) { document.addEventListener(name, draw); });
      draw();
    } else if (apple && !alone) {
      var how = document.createElement('p');
      how.className = 'screen-how';
      how.innerHTML = HOW;
      before.parentNode.insertBefore(how, before);
    }
  }
  // On the title page, under the way in: the same line, for an iPhone in Safari only. Not during play.
  if (apple && !alone && !can()) {
    var foot = document.querySelector('#harbour footer');
    if (foot) {
      var note = document.createElement('p');
      note.id = 'screen-note';
      note.innerHTML = HOW;
      foot.appendChild(note);
    }
  }

  // Under a finger there is no Space key. (The pause plate says what a finger does by itself since 26 December
  // 2026: helm.js and touch.js. This is the battle's own plate, shown only if the helm is not there.)
  if (coarse) {
    var held = document.querySelector('#siege-held span');
    if (held) held.textContent = 'Tap the pause button again to go on';
  }

  // A phone's own gestures must not take the page: no pinching the whole page larger (the game has its own
  // pinch, on the map), and no page left half scrolled after the phone is turned.
  ['gesturestart', 'gesturechange'].forEach(function (name) {
    document.addEventListener(name, function (e) { e.preventDefault(); }, { passive: false });
  });
  window.addEventListener('resize', function () { if (window.scrollX || window.scrollY) window.scrollTo(0, 0); });

  window.valleyScreen = {
    // called by index.html when the game has started, with the pixels it draws to one of the page's
    ready: function (unity, ratio) { game = unity; pixels = ratio > 0 ? ratio : 1; tell(); },
    sharp: function (ratio) { pixels = ratio > 0 ? ratio : 1; tell(); },     // frames.js has changed how sharply it is drawn
    fill: fill,
    get can() { return can(); },
    get on() { return on(); },
    get alone() { return alone; },
    get touch() { return coarse; },
    get comfort() { return comfort; }
  };
}());
