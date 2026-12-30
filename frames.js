// How often the game draws (26 December 2026). Loaded before the game's own loader.
//
// The game draws sixty pictures a second for as long as its page is open: also behind the title page, which
// covers it whole, where a phone left on the menu was drawing a valley nobody could see, and warming. This
// file stands between the page and the browser's clock for drawing (requestAnimationFrame), so that the page
// can say "one picture in so many":
//
//   * behind the title page, once the game is up: one in twelve (five a second), but not on an iPhone or iPad
//     (below). The title page's own motion is the style sheet's and is not slowed. Setting out puts it back at once.
//   * a title page nobody has touched for three quarters of a minute holds still (the class "resting", screen.css)
//     and wakes at the first touch, key or movement of the mouse. Its motion turned out to cost more than the
//     game does: in a hidden Chrome on a Mac, about one whole core moving and a sixteenth of one still.
//     ?rest=5 on the address tries it after five seconds.
//   * "Save battery" in the settings: one in two (thirty a second), for a phone that runs warm or low. The game
//     counts time, not pictures, so nothing in it runs slower: it is only drawn half as often.
//   * a screen that shows 120 pictures a second or more (27 December 2026): one in two there, one in four at 240. Cities
//     that walk at this pace look no smoother at 120, and it was twice the work and the warmth.
//
// And how sharply (27 December 2026): where a phone or an old computer cannot keep up, below 38 pictures a second for eight
// seconds together, the game is drawn a fifth less sharply, and again if need be, never under one pixel to a page pixel (one and
// a quarter on a phone's fine screen). A step that has not clearly helped is taken back, and that is the end of it: then it was
// not the drawing that was slow. ?dpr= on the address holds the sharpness.
//
// valleyFrames.every says how things stand; ?frames=2 on the address holds one rate throughout, title page
// included (?frames=1 is how the game drew before this file).
(function () {
  'use strict';
  var raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  var every = 1;                    // one picture in this many
  var beat = 1, rate = 0;           // the same for a fast screen, and how many pictures a second the screen shows
  var waiting = new Map(), next = 1;
  window.requestAnimationFrame = function (draw) {
    if (every <= 1) return raf(draw);
    var id = next++, left = every - 1;
    var step = function (t) {
      if (left-- > 0) { waiting.set(id, raf(step)); return; }
      waiting.delete(id);
      draw(t);
    };
    waiting.set(id, raf(step));
    return -id;                     // (the browser's own numbers are above nought: these are told apart by their sign)
  };
  window.cancelAnimationFrame = function (id) {
    if (id < 0) { var real = waiting.get(-id); if (real !== undefined) { caf(real); waiting.delete(-id); } }
    else caf(id);
  };

  function stored(key) { try { return localStorage.getItem('inkvalley.' + key); } catch (e) { return null; } }
  function store(key, v) { try { localStorage.setItem('inkvalley.' + key, v); } catch (e) { /* this visit only */ } }
  var asked = parseInt(new URLSearchParams(location.search).get('frames'), 10);
  var saving = stored('frames') === 'half';
  function choosing() { return document.body && document.body.classList.contains('choosing'); }
  var upAt = 0;                     // when the game was first seen to be up
  // Not on an iPhone or an iPad, for now. On 27 December 2026 the game lost its drawing (its WebGL context) in the
  // iPhone simulator about when this came on. The Mac was badly overloaded, which is the likelier cause, but it was
  // not proved, and a menu that draws a little less is not worth a game that does not draw. Take "apple" out once a
  // real phone has sat on the title page with it and then gone into the valley.
  var apple = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function settle() {
    // behind the title page the game need only tick over, but not before it has been up for three seconds: its
    // first pictures set its stage, and must not be held back
    if (asked > 0) every = asked;                      // (the address rules everywhere, the title page too: for measuring)
    else if (!apple && choosing() && upAt && performance.now() - upAt > 3000) every = 12 * beat;
    else every = beat * (saving ? 2 : 1);
  }
  // The time between the browser's own pictures, in milliseconds: of `n` of them, or as many as come in `most` milliseconds.
  function gaps(n, most, then) {
    var all = [], last = 0, from = performance.now();
    raf(function tick(t) {
      if (last) all.push(t - last);
      last = t;
      if (all.length < n && performance.now() - from < most) { raf(tick); return; }
      then(all.sort(function (a, b) { return a - b; }));
    });
  }
  // The screen's own beat: a busy page misses some of its pictures, so the quicker ones tell it, and the best that was ever
  // seen counts. It is listened for before the game is up, when nothing is in the way. (A phone in its low power mode shows
  // thirty; there is then nothing slow about thirty.)
  function listen() {
    gaps(60, 4000, function (all) {
      if (all.length < 20) return;
      rate = Math.max(rate, 1000 / Math.max(1, all[Math.floor(all.length * 0.3)]));
      beat = Math.max(1, Math.floor((rate + 6) / 60));
      settle();
    });
  }
  // ---- sharpness
  var full = 0, now = 0, prior = 0, slow = 0, before = 0, done = false, seen = 0;      // seen: milliseconds to a picture at the last look
  function least() { return full >= 2 ? 1.25 : 1; }         // a phone's fine screen shows a softer picture plainly
  function sharpen(r) {
    now = r;
    try { window.unityInstance.Module.devicePixelRatio = r; if (window.valleyScreen) window.valleyScreen.sharp(r); } catch (e) { done = true; }
  }
  function watch() {
    if (done || document.hidden || choosing() || !window.unityInstance || (window.valleyPause && window.valleyPause.on)) { slow = 0; return; }
    if (!full) full = now = (window.inkValleyLoad && window.inkValleyLoad.ratio) || 1;
    if (full <= 1) { done = true; return; }
    gaps(400, 4000, function (all) {
      if (document.hidden || choosing() || all.length < 12) { slow = 0; return; }
      var mean = seen = all.reduce(function (s, g) { return s + g; }, 0) / all.length;
      if (before) {                 // it was made less sharp a while ago: was that any use?
        if (mean > before * 0.85) { sharpen(prior); done = true; }      // (a third fewer pixels should show, if it was them)
        before = 0;
        return;
      }
      if (mean < Math.max(26, 1350 / (rate || 60))) { slow = 0; return; }
      if (++slow < 2) { setTimeout(watch, 300); return; }
      slow = 0;
      if (now <= least()) { done = true; return; }
      before = mean;
      prior = now;                  // (back by one step only: the steps before it did help)
      sharpen(Math.max(least(), now * 0.8));
      setTimeout(watch, 2500);
    });
  }
  function begin() {
    settle();
    setTimeout(listen, 700);
    new MutationObserver(function () { settle(); stir(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // the game comes up a moment after the page (index.html sets unityInstance when it is): look again then
    var tries = 0, wait = setInterval(function () {
      if (!upAt && window.unityInstance) {
        upAt = performance.now();
        setTimeout(listen, 2500);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(listen, 1500); });
        if (!new URLSearchParams(location.search).has('dpr')) setInterval(watch, 20000);
      }
      settle();
      if ((upAt && performance.now() - upAt > 3500) || ++tries > 1200) clearInterval(wait);
    }, 500);
    // the switch, with the others in the settings (helm.js builds them; it is there once the page has loaded)
    var switches = document.querySelector('#helm-settings .switches');
    if (switches) {
      var line = document.createElement('div');
      line.className = 'line';
      line.innerHTML = '<span>Save battery</span><button type="button" id="frames-half"></button>';
      switches.appendChild(line);
      var button = line.querySelector('button');
      var draw = function () { button.textContent = saving ? 'On' : 'Off'; button.setAttribute('aria-pressed', String(saving)); };
      button.addEventListener('click', function () { saving = !saving; store('frames', saving ? 'half' : 'full'); settle(); draw(); });
      draw();
    }
  }
  // ---- a title page left alone holds still
  var after = parseFloat(new URLSearchParams(location.search).get('rest'));
  if (!(after > 0)) after = 45;
  var resting = 0;
  function rest(on) { var page = document.getElementById('harbour'); if (page) page.classList.toggle('resting', on); }
  function stir() {
    clearTimeout(resting);
    rest(false);
    resting = setTimeout(function () { if (choosing()) rest(true); }, after * 1000);
  }
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'focus'].forEach(function (name) { window.addEventListener(name, stir, { capture: true, passive: true }); });
  stir();

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();

  window.valleyFrames = { get every() { return every; }, get saving() { return saving; }, settle: settle, get rate() { return Math.round(rate); },
    get sharp() { return now || full; }, get seen() { return +seen.toFixed(1); }, watch: watch };
}());
