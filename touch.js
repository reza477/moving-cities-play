// A finger or a mouse (26 December 2026). Loaded before every other file of the page.
//
// The page's words were written for a mouse and a keyboard: "Click one of their buildings", "Town (T)", "Space
// holds the battle". A phone has neither, and a player told to press a key they have not got stops reading the
// lines. This file knows which the player is using, and the other files ask it for the right words:
//
//     valleyTouch.say('Click the land', 'Tap the land')      the first for a mouse, the second for a finger
//     valleyTouch.on                                          true while it is a finger
//     valleyTouch.watch(function (finger) { ... })            told when it changes
//
// A phone or a tablet is a finger from the start. A laptop with a touch screen is whichever was used last.
// The root of the page carries the class "fingers" meanwhile, for a style sheet that wants to know.
//
// It also gives a finger the one thing only a mouse had: where the page listens for the right button (a battle's
// fire crews are called back with it), holding a finger still for a moment does the same. And it answers a tap
// on the land that sends the city with two rings where the tap fell.
(function () {
  'use strict';
  var root = document.documentElement;
  var on = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  var heard = [];
  function set(now) {
    if (now === on) return;
    on = now;
    root.classList.toggle('fingers', on);
    heard.forEach(function (f) { try { f(on); } catch (e) { /* one listener's trouble is not the others' */ } });
  }
  root.classList.toggle('fingers', on);

  // ---------------------------------------------------------------------------- a held finger is the right button
  // Only where the page has something for it: your town's rows and its buildings in a battle (siege-view.js).
  var HELD = '#siege-ward .row, #siege-town .spot';
  var holding = 0, startX = 0, startY = 0, own = false;
  function drop() { clearTimeout(holding); holding = 0; }
  function swallow(e) { e.stopPropagation(); e.preventDefault(); }
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') set(true);
    else if (e.pointerType === 'mouse') set(false);
    drop();
    if (e.pointerType !== 'touch' || !e.target || !e.target.closest) return;
    var what = e.target.closest(HELD);
    if (!what) return;
    startX = e.clientX; startY = e.clientY;
    // (an Android phone sends the right button's event itself after about half a second, and then this one must
    // not: it waits a little longer than that, and stands down if the phone's own has come)
    holding = setTimeout(function () {
      holding = 0;
      own = true;
      what.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: startX, clientY: startY }));
      own = false;
      // the finger's lifting must not then count as a tap on the same thing
      window.addEventListener('click', swallow, true);
      setTimeout(function () { window.removeEventListener('click', swallow, true); }, 900);
    }, 620);
  }, true);
  window.addEventListener('pointermove', function (e) {
    if (holding && (Math.abs(e.clientX - startX) > 12 || Math.abs(e.clientY - startY) > 12)) drop();
  }, true);
  ['pointerup', 'pointercancel'].forEach(function (name) { window.addEventListener(name, drop, true); });
  window.addEventListener('contextmenu', function () { if (!own) drop(); }, true);

  // ---------------------------------------------------------------------------- a tap on the land is answered
  // Sending the city is the first thing a player does, and what answered it was a thin dashed line and a ring a
  // few pixels across at its far end: on a phone, next to nothing, and the city itself takes a moment to stir.
  // When the game says a city has set off (the tell "sent") just after a finger or the mouse has let go of the
  // map, two rings open on the ground where it let go. (screen.css draws them; the game's own signs are its own.)
  var stage = document.getElementById('stage'), canvas = document.getElementById('unity-canvas');
  var last = null;
  if (canvas) canvas.addEventListener('pointerup', function (e) { last = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
  window.addEventListener('inkvalley-tell', function (e) {
    if (String(e.detail).indexOf('sent:') !== 0 || !last || !stage) return;
    var was = last;
    last = null;
    if (performance.now() - was.t > 450) return;
    var r = stage.getBoundingClientRect(), mark = document.createElement('i');
    mark.className = 'tap-answer';
    mark.setAttribute('aria-hidden', 'true');
    mark.style.left = (was.x - r.left) + 'px';
    mark.style.top = (was.y - r.top) + 'px';
    stage.appendChild(mark);
    setTimeout(function () { mark.remove(); }, 900);
  });

  // ---------------------------------------------------------------------------- what is typed into a field is the field's
  // The game listens for every key on the whole window, and would take the letters of a name being typed (and
  // answer T, H, Space). This file is loaded before the game and before the page's own key handlers, so what it
  // stops here none of them hears. Enter and Escape are passed to the field as "field-key".
  ['keydown', 'keypress', 'keyup'].forEach(function (name) {
    window.addEventListener(name, function (e) {
      var el = e.target;
      if (!el || !el.matches || !el.matches('input[type=text], input:not([type]), textarea')) return;
      e.stopImmediatePropagation();
      if (name === 'keydown' && (e.key === 'Enter' || e.key === 'Escape'))
        el.dispatchEvent(new CustomEvent('field-key', { bubbles: true, detail: e.key }));
    }, true);
  });

  window.valleyTouch = {
    get on() { return on; },
    say: function (mouse, touch) { return on ? touch : mouse; },
    watch: function (f) { heard.push(f); }
  };
}());
