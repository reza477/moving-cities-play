// The helm (21 December 2026): what a game's interface is expected to have, and this one did not. Asked for in
// these words: "what do u think this game would need As far as the UI UX go, that it's missing ... Go ahead and
// fix whatever ... needs to be added". Looked at as a strategy game's interface designer would, after the hunt
// and the siege had come in (docs/pc/ui-review-2026-12-21.md has what was found and why):
//
//   - Pause, anywhere (Space or P, or the button beside the travel speed): the world stops, the view can still
//     be moved and orders still given, as in FTL. In a battle it is the battle's Hold. Not while a small city is
//     being fought (that fight runs on its own clock).
//   - Settings (the gear, top right): the loudness of everything; weather and its sound; rival cities; tips
//     under the pointer; larger words; less motion; and every key the game answers to.
//   - A journal (the book, top right, or J): what has happened on this journey, newest first, with how long ago:
//     supplies collected, buildings raised, small cities caught, battles, the weather.
//   - A few lines that teach what the first steps do not: the small cities, the pause, the journal. Each once.
//   - Bigger marks and buttons for a finger (helm.css).
// The settings are kept on this computer or phone, beside the town (localStorage, "inkvalley.*").
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  if (!stage || !window.valleyAtlas) return;
  function stored(key) { try { return localStorage.getItem('inkvalley.' + key); } catch (e) { return null; } }
  function store(key, v) { try { localStorage.setItem('inkvalley.' + key, v); } catch (e) { /* this visit only */ } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var ICON = {
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8l1.6 2.4 2.8-.8.6 2.8 2.8.6-.8 2.8 2.4 1.6-2.4 1.6.8 2.8-2.8.6-.6 2.8-2.8-.8L12 21.2l-1.6-2.4-2.8.8-.6-2.8-2.8-.6.8-2.8L2.6 12l2.4-1.6-.8-2.8 2.8-.6.6-2.8 2.8.8z"/>',
    book: '<path d="M4 5.5c2.6-1 5.3-1 8 .7 2.7-1.7 5.4-1.7 8-.7v13c-2.6-1-5.3-1-8 .7-2.7-1.7-5.4-1.7-8-.7z"/><path d="M12 6.2v13"/>',
    pause: '<path d="M8.5 5v14M15.5 5v14"/>',
    play: '<path d="M7 4.5 19 12 7 19.5z"/>',
    collect: '<path d="M4 9l8-4 8 4v9l-8 4-8-4z"/><path d="M4 9l8 4 8-4M12 13v9"/>',
    build: '<path d="M4 20h16M6 20V9l6-5 6 5v11"/><path d="M10 20v-5h4v5"/>',
    hunt: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/>',
    battle: '<path d="M5 19 19 5M14 5h5v5M9.5 14.5 6 18m2.5-5.5L4.5 16.5"/>',
    find: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
    weather: '<path d="M7 15h10.5a3.6 3.6 0 0 0 .5-7.15A5.6 5.6 0 0 0 7.2 7 4 4 0 0 0 7 15z"/>'
  };
  function svg(name) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>';
  }
  function order(text) { try { if (window.unityInstance) window.unityInstance.SendMessage('Valley', 'Command', text); } catch (e) { /* not there */ } }
  // the words fit what the player holds: a finger has no keys (touch.js)
  function say(mouse, touch) { return window.valleyTouch ? window.valleyTouch.say(mouse, touch) : mouse; }
  function fingers() { return !!(window.valleyTouch && window.valleyTouch.on); }
  function siegeOrder(text) { try { if (window.unityInstance) window.unityInstance.SendMessage('Valley', 'Siege', text); } catch (e) { /* not there */ } }
  var active = false;
  function choosing() { return document.body.classList.contains('choosing'); }

  // ------------------------------------------------------------------------------------------------ the marks
  function mark(id, icon, label, tip, n) {
    var b = document.createElement('button');
    b.id = id; b.type = 'button'; b.className = 'mark round helm'; b.tabIndex = -1;
    b.setAttribute('aria-label', label); b.dataset.tip = tip;
    b.style.setProperty('--n', n);
    // drawn as the page's other marks are (index.html): a disc of parchment, the sign in ink
    b.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#f7ecd2" fill-opacity=".93" stroke="#3a281c" stroke-width="1.6"/>' +
      '<g transform="translate(9.5 9.5) scale(.875)" fill="none" stroke="#3a281c" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + ICON[icon] + '</g></svg>';
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    stage.appendChild(b);
    return b;
  }
  var gear = mark('mark-gear', 'gear', 'Settings', 'Settings||Loudness, weather, rival cities, tips, larger words, less motion, and the keys.', 2);
  var book = mark('mark-book', 'book', 'Journal', 'Journal|J|What has happened on this journey.', 3);

  // ------------------------------------------------------------------------------------------------ pause
  var paused = false, huntFight = false, huntSince = 0, pausedBySettings = false;
  var veil = document.createElement('div');
  veil.id = 'helm-paused'; veil.hidden = true;
  // (26 December 2026: the word and its line were written straight on the land near the foot of the map, where
  // on a phone they ran under the chart and through the teaching line. They are a plate now, and the line says
  // how to go on with what the player has, or that it is the settings or the guide that hold the game.)
  veil.innerHTML = '<p><b>Paused</b><span></span></p>';
  stage.appendChild(veil);
  var heldBy = '';
  function pauseLine() {
    veil.querySelector('span').textContent =
      heldBy === 'settings' ? 'The game waits while the settings are open.' :
      heldBy === 'guide' || heldBy === 'chart' ? 'The game waits while you read.' :
      say('Space to go on. You can still look around and give orders.', 'Tap \u25B6 to go on. You can still look around and give orders.');
  }
  pauseLine();
  if (window.valleyTouch) window.valleyTouch.watch(pauseLine);
  var pauseButton = null;
  function placePauseButton() {
    var controls = document.querySelector('#atlas #controls');
    if (!controls || (pauseButton && pauseButton.parentNode === controls)) return;
    pauseButton = document.createElement('button');
    pauseButton.id = 'pause'; pauseButton.type = 'button';
    pauseButton.setAttribute('aria-label', 'Pause');
    pauseButton.dataset.tip = 'Pause|Space|Stop the world to think. You can still look around and give orders.';
    pauseButton.innerHTML = svg('pause');
    pauseButton.addEventListener('click', function () { setPause(!paused); pauseButton.blur(); });
    controls.appendChild(pauseButton);
  }
  function setPause(on) {
    on = !!on;
    if (on === paused) return;
    if (huntFight && Date.now() - huntSince > 30000) huntFight = false;       // (a fight broken off says nothing at its end)
    if (on && (!active || choosing() || huntFight)) return;
    paused = on;
    pausedBySettings = false;                    // (open() sets it again when it is the settings that hold the game)
    heldBy = ''; pauseLine();
    siegeOrder('hold:' + (on ? 1 : 0));
    veil.hidden = !on;
    stage.classList.toggle('paused', on);
    if (pauseButton) { pauseButton.innerHTML = svg(on ? 'play' : 'pause'); pauseButton.classList.toggle('on', on); pauseButton.setAttribute('aria-label', on ? 'Go on' : 'Pause'); }
    if (on) taught('pause');
  }
  window.valleyPause = {
    get on() { return paused; }, set: setPause, toggle: function () { setPause(!paused); },
    // hold the game for a sheet the player is reading (the guide), and let it go again: nothing is done if the
    // player had paused already, so that closing the sheet does not start a game they had stopped
    read: function (what, on) {
      if (on) { if (paused) return false; setPause(true); if (!paused) return false; heldBy = what; pauseLine(); return true; }
      if (paused && heldBy === what) setPause(false);
      return false;
    }
  };
  new MutationObserver(function () { if (choosing() && paused) setPause(false); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // ------------------------------------------------------------------------------------------------ settings
  var panel = document.createElement('section');
  panel.id = 'helm-settings'; panel.className = 'helm-paper'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Settings');
  // what a finger does, shown in place of the keys on a touch screen (26 December 2026: a phone was shown twelve
  // lines of keys it has not got)
  var TOUCH = [
    ['Tap the land or a gold dot', 'send your city there'], ['Tap a small city', 'give chase'],
    ['Drag', 'look around'], ['Tap the chart', 'look anywhere on it'], ['The arrows under the chart', 'the great chart: every place you know, and how to go there'],
    ['Tap Town, or the lens by your city', 'your town; the \u00D7 brings you back'],
    ['Spread two fingers on a city', 'look inside it; pinch to come out'],
    ['In a battle', 'tap their buildings to aim; tap your fires to send crews; hold a finger on one to call a crew back']
  ];
  var KEYS = [
    ['Click the land or a gold dot', 'send your city there'], ['Click a small city', 'give chase'],
    ['Drag, wheel, arrows or W A S D', 'look around'], ['T', 'your town, and back'], ['H', 'find your city'],
    ['C', 'collect supplies at a stop'], ['Space or P', 'pause, and go on'], ['F', 'four times as fast, and back'],
    ['J', 'the journal'], ['N', 'the great chart'], ['M', 'sound on or off'], ['?', 'what everything is'], ['Esc', 'close a window, or let go of the city'],
    ['In a battle', 'click their buildings to aim; click your fires to send crews']
  ];
  // (the switches stand in one block, "switches", which a wide and low screen lays out in two columns: helm.css)
  // (the heading and the cross are a head that keeps its place; what is under it, "body", is read down: helm.css)
  panel.innerHTML = '<header><div><small>Settings</small><h2>Your journey</h2></div>' +
    '<button type="button" class="shut" aria-label="Close settings">×</button></header>' +
    '<div class="body"><div class="switches">' +
    '<label class="line wide"><span>Loudness</span><input id="helm-volume" type="range" min="0" max="100" step="5"><output></output></label>' +
    '<div class="line"><span>Weather</span><button type="button" data-set="weather"></button></div>' +
    '<div class="line"><span>Sound of the weather</span><button type="button" data-set="weather-sound"></button></div>' +
    '<div class="line"><span>Rival cities</span><button type="button" data-set="rivals"></button></div>' +
    '<div class="line for-mouse"><span>Tips under the pointer</span><button type="button" data-set="tips"></button></div>' +
    '<div class="line"><span>Larger words</span><button type="button" data-set="big"></button></div>' +
    '<div class="line"><span>Less motion</span><button type="button" data-set="still"></button></div>' +
    '</div>' +
    '<h3 class="ways"></h3><dl class="ways"></dl>' +
    '<button type="button" class="seal" id="helm-teach">Show the first steps again</button></div>';
  stage.appendChild(panel);
  function drawWays() {
    var touch = fingers();
    panel.querySelector('h3.ways').textContent = touch ? 'By touch' : 'Keys';
    panel.querySelector('dl.ways').innerHTML = (touch ? TOUCH : KEYS).map(function (k) { return '<dt>' + esc(k[0]) + '</dt><dd>' + esc(k[1]) + '</dd>'; }).join('');
    panel.classList.toggle('by-touch', touch);
  }
  drawWays();
  if (window.valleyTouch) window.valleyTouch.watch(drawWays);
  var SETTINGS = {
    weather: { get: function () { return !window.valleyWeather || window.valleyWeather.enabled; }, set: function (on) { if (window.valleyWeather) window.valleyWeather.enable(on); } },
    'weather-sound': { get: function () { return !window.valleyWeather || window.valleyWeather.sounding; }, set: function (on) { if (window.valleyWeather) window.valleyWeather.sound(on); } },
    rivals: { get: function () { return stored('rivals') !== 'off'; }, set: function (on) { store('rivals', on ? 'on' : 'off'); } },
    tips: { get: function () { return stored('tips') !== 'off'; }, set: function (on) { store('tips', on ? 'on' : 'off'); apply(); } },
    big: { get: function () { return stored('big') === 'on'; }, set: function (on) { store('big', on ? 'on' : 'off'); apply(); } },
    still: { get: function () { return stored('still') === 'on'; }, set: function (on) { store('still', on ? 'on' : 'off'); apply(); } }
  };
  function apply() {
    document.body.classList.toggle('no-tips', !SETTINGS.tips.get());
    document.body.classList.toggle('big-words', SETTINGS.big.get());
    document.body.classList.toggle('less-motion', SETTINGS.still.get());
  }
  function drawSettings() {
    panel.querySelectorAll('[data-set]').forEach(function (b) {
      var on = SETTINGS[b.dataset.set].get();
      b.textContent = on ? 'On' : 'Off';
      b.setAttribute('aria-pressed', String(on));
    });
    var v = Math.round(volume() * 100);
    panel.querySelector('#helm-volume').value = v;
    panel.querySelector('output').textContent = v + '%';
  }
  panel.querySelectorAll('[data-set]').forEach(function (b) {
    b.addEventListener('click', function () { var s = SETTINGS[b.dataset.set]; s.set(!s.get()); drawSettings(); });
  });
  // Loudness: the page's own engine is turned by its table's master (index.html, MIX), the weather's by
  // valleyWeather; both are told the same, and it is kept.
  var baseMaster = window.MIX && isFinite(window.MIX.master) ? window.MIX.master : 1;
  function volume() { var v = parseFloat(stored('volume')); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8; }
  function setVolume(v) {
    window.valleyVolume = v;
    if (window.MIX) window.MIX.master = baseMaster * v / 0.8;     // 80 is how loud the page has always been
    store('volume', String(v));
  }
  setVolume(volume());
  panel.querySelector('#helm-volume').addEventListener('input', function (e) {
    setVolume(e.target.value / 100);
    panel.querySelector('output').textContent = e.target.value + '%';
  });
  panel.querySelector('#helm-teach').addEventListener('click', function () {
    close();
    // (the "?" opens the guide since 26 December 2026; the first steps are the page's own: index.html)
    if (window.valleyFirstSteps) window.valleyFirstSteps();
  });
  panel.querySelector('.shut').addEventListener('click', function () { close(); });
  gear.addEventListener('click', function () { open(panel.hidden ? panel : null); });
  apply();

  // ------------------------------------------------------------------------------------------------ the journal
  var journal = document.createElement('section');
  journal.id = 'helm-journal'; journal.className = 'helm-paper'; journal.hidden = true;
  journal.setAttribute('aria-label', 'Journal');
  journal.innerHTML = '<header><div><small>Journal</small><h2>This journey</h2></div>' +
    '<button type="button" class="shut" aria-label="Close the journal">×</button></header>' +
    '<div class="body"><ol></ol><p class="empty">Nothing has happened yet. Travel, collect, build, hunt.</p></div>';
  stage.appendChild(journal);
  var entries = [];
  function ago(t) {
    var s = Math.round((Date.now() - t) / 1000);
    return s < 20 ? 'just now' : s < 90 ? Math.round(s / 10) * 10 + ' s ago' : Math.round(s / 60) + ' min ago';
  }
  function drawJournal() {
    var list = journal.querySelector('ol');
    list.innerHTML = entries.map(function (e) {
      return '<li class="' + e.kind + '">' + svg(ICON[e.kind] ? e.kind : 'build') + '<span>' + esc(e.text) + '</span><time>' + ago(e.t) + '</time></li>';
    }).join('');
    journal.querySelector('.empty').hidden = entries.length > 0;
  }
  window.valleyJournal = {
    add: function (kind, text) {
      entries.unshift({ kind: kind, text: text, t: Date.now() });
      if (entries.length > 40) entries.pop();
      book.classList.add('fresh');
      if (!journal.hidden) drawJournal();
      if (entries.length === 1) hint('journal', say('J opens your journal: what has happened on this journey.', 'The book at the top is your journal: what has happened on this journey.'), 7);
    },
    get entries() { return entries.slice(); }
  };
  journal.querySelector('.shut').addEventListener('click', function () { close(); });
  book.addEventListener('click', function () { open(journal.hidden ? journal : null); });
  setInterval(function () { if (!journal.hidden) drawJournal(); }, 10000);

  function open(which) {
    [panel, journal].forEach(function (p) { p.hidden = p !== which; });
    if (which === panel) drawSettings();
    if (which === journal) { drawJournal(); book.classList.remove('fresh'); }
    gear.classList.toggle('on', which === panel);
    book.classList.toggle('on', which === journal);
    // The settings hold the game while they are open, as a game's menu does, so that nothing burns while the
    // sound is turned down; closed, the game goes on, unless the player paused or went on meanwhile. The journal
    // does not hold it: it is read on the move.
    if (which === panel && !paused) { setPause(true); pausedBySettings = paused; if (paused) { heldBy = 'settings'; pauseLine(); } }
    else if (which !== panel && pausedBySettings) setPause(false);
  }
  function close() { open(null); }
  window.valleyHelm = { close: close, get reading() { return !panel.hidden || !journal.hidden; } };

  // ------------------------------------------------------------------------------------------------ teaching
  var told = {};
  try { told = JSON.parse(stored('hints') || '{}') || {}; } catch (e) { told = {}; }
  function taught(id) { if (!told[id]) { told[id] = 1; store('hints', JSON.stringify(told)); } }
  var tipBox = document.createElement('div');
  tipBox.id = 'helm-hint'; tipBox.setAttribute('role', 'status'); tipBox.hidden = true;
  stage.appendChild(tipBox);
  var tipTimer = 0;
  function hint(id, text, seconds) {
    if (told[id] || (window.lesson && window.lesson.on)) return;
    // (a deed's plate stands where this line does: after it)
    var deed = document.getElementById('deed-note');
    if (deed && !deed.hidden) { setTimeout(function () { hint(id, text, seconds); }, 900); return; }
    taught(id);
    tipBox.textContent = text;
    tipBox.hidden = false;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { tipBox.hidden = true; }, seconds * 1000);
  }

  // ------------------------------------------------------------------------------------------------ the game's word
  var view = null, journeyStart = 0;
  var atlas = window.valleyAtlas, start = atlas.start, frame = atlas.frame;
  atlas.start = function (which, map) {
    start(which, map);
    active = true;
    huntFight = false;
    setPause(false);
    entries = []; drawJournal(); book.classList.remove('fresh');
    journeyStart = Date.now();
    placePauseButton();
    [gear, book].forEach(function (b) { b.classList.add('shown'); });
  };
  atlas.frame = function (x, y, w, h) {
    view = { x: x, y: y, w: w, h: h };
    frame.apply(atlas, arguments);
  };
  window.addEventListener('inkvalley-tell', function (e) {
    var a = String(e.detail).split(':');
    if (a[0] === 'fight' && a[1] === 'warn') { huntFight = true; huntSince = Date.now(); setPause(false); }
    else if (a[0] === 'fight' && a[1] === 'won') {
      huntFight = false;
      var goods = ['timber', 'scrap', 'rations'], load = [+a[4] || 0, +a[5] || 0, +a[6] || 0];
      window.valleyJournal.add('hunt', 'Caught ' + a[3] + ': ' + load.map(function (n, i) { return n ? '+' + n + ' ' + goods[i] : ''; }).filter(Boolean).join(', ') + '.');
    }
    else if (a[0] === 'burrow' && a[1] === 'found') window.valleyJournal.add('hunt', 'The burrowing city broke out of the ground: ' + a[2] + '.');
    else if (a[0] === 'siege' && a[1] === 'spawned') huntFight = false;
  });

  // ------------------------------------------------------------------------------------------------ keys
  window.addEventListener('keydown', function (e) {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || !active || choosing()) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var k = (e.key || '').toLowerCase();
    if (k === ' ' || k === 'p') { e.preventDefault(); e.stopPropagation(); setPause(!paused); }
    else if (k === 'j') { e.preventDefault(); open(journal.hidden ? journal : null); }
    else if (k === 'escape' && (!panel.hidden || !journal.hidden)) { close(); }
  }, true);

  // ------------------------------------------------------------------------------------------------ now and then
  setInterval(function () {
    if (!active || choosing() || document.hidden) return;
    // the first small city in view: say what it is for
    var herd = window.valleyHerd || [];
    // (not in the first seconds, before the first steps have begun, nor in a battle, where small cities are refused)
    var settled = Date.now() - journeyStart > 9000 && !stage.classList.contains('siege');
    if (settled && view && !told.hunt && herd.some(function (q) {
      return q.kind !== 'rumour' && Math.abs(q.x - view.x) < view.w * 0.42 && Math.abs(q.y - view.y) < view.h * 0.42;
    })) hint('hunt', say('Small cities roam the land: click one and your city gives chase. What it carries comes aboard.',
                         'Small cities roam the land: tap one and your city gives chase. What it carries comes aboard.'), 9);
    if (settled && Date.now() - journeyStart > 150000)
      hint('pause', say('Space pauses the game. You can still look around and give orders.',
                        'The button beside the speed pauses the game. You can still look around and give orders.'), 7);
  }, 1500);
}());
