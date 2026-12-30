// The weather (21 December 2026). Asked for in these words: "add a weather system to it with weather effects
// animation and sound".
//
// This file decides the weather and makes its sound; the game draws it (World/Weather.cs: rain, mist, the sky's
// shade, lightning, the trees in the wind). Fair weather turns to cloud, cloud to rain, rain sometimes to a storm,
// and mist comes and goes, each lasting a minute or a few. A journey begins in fair weather.
//
// What it does in the game: rain and storm slow a siege's fires and speed its crews (siege.js reads wet), a
// storm's wind sends volleys wide (wind), and in mist a rival's name and marks show only near (siege-view.js). Nothing else:
// a city travels as fast in the rain as in the sun.
//
// Its sound is a small engine of its own, here, made like the page's own from noise and tones (the page's engine
// is not changed): rain on the land (a hiss, a body, single drops), heavier on a town's roofs when its window is
// open, and thunder after lightning, later and lower the further off it struck. It keeps to the page's sound:
// silent when the speaker is off, in the menu, or when the page is not in view, and at the volume of the
// settings (helm.js). No wind: the wind was taken out of the sound on 17 December, and stays out.
//
// ?weather=storm (or rain, fog, cloud, clear) on the address: that weather, and it stays. In the console,
// valleyWeather.set('storm') does the same for a while, and valleyWeather.sampler() makes a recording to listen to.
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  if (!stage) return;
  var query = new URLSearchParams(location.search);
  var forced = query.get('weather');

  // Each weather: its name, what it does (for the tip), and what may follow it, with how likely.
  var KINDS = {
    clear: { name: 'Fair', line: 'Fair weather.', next: [['cloud', 5], ['fog', 2], ['clear', 2]], last: [110, 210] },
    cloud: { name: 'Overcast', line: 'Cloud over the land. Rain may follow.', next: [['rain', 4.5], ['clear', 4], ['fog', 1.5]], last: [60, 140] },
    rain: { name: 'Rain', line: 'In the rain, fires burn slower and crews put them out faster.', next: [['storm', 3], ['cloud', 5], ['clear', 2]], last: [60, 140] },
    storm: { name: 'Storm', line: 'The wind sends volleys wide; fires burn slower; lightning strikes the land.', next: [['rain', 7], ['cloud', 3]], last: [45, 95] },
    fog: { name: 'Mist', line: 'In the mist a rival city’s name and mark show only when it is near.', next: [['clear', 6], ['cloud', 4]], last: [60, 120] }
  };
  // Over four of the great map's countries it does not rain: there the same weather comes as snow, sand or ash (27 December
  // 2026; World/Weather.cs draws it so). The rules are the same, and so is how long it lasts.
  var LANDS = {
    snow: { rain: ['Snowfall', 'In the snow, fires burn slower and crews put them out faster.', 'The snow is coming down thicker.'],
      storm: ['Blizzard', 'The wind sends volleys wide; fires burn slower.', 'A blizzard is breaking.'] },
    sand: { rain: ['Blown sand', 'The sand smothers fires: they burn slower and crews put them out faster.', 'The wind is lifting the sand.'],
      storm: ['Sandstorm', 'The wind sends volleys wide; the sand smothers fires.', 'A sandstorm is breaking.'] },
    ash: { rain: ['Ashfall', 'The ash smothers fires: they burn slower and crews put them out faster.', 'Ash is coming down.'],
      storm: ['Ash storm', 'The wind sends volleys wide; the ash smothers fires.', 'An ash storm is breaking.'] }
  };
  var land = '';                     // the air of the country in view (Stage.json: "air")
  function words() {                 // its name, what it does, how it is announced, and its picture
    var k = KINDS[now.kind], l = LANDS[land] && LANDS[land][now.kind];
    return l ? { name: l[0], line: l[1], says: l[2], icon: land === 'sand' ? 'sand' : 'snow' } : { name: k.name, line: k.line, says: SAYS[now.kind], icon: now.kind };
  }
  var ICONS = {
    snow: '<path d="M7 14.5h10.5a3.6 3.6 0 0 0 .5-7.15A5.6 5.6 0 0 0 7.2 6.5 4 4 0 0 0 7 14.5z"/><path d="M8 18.2h.01M12 17.4h.01M16 18.2h.01M10 21h.01M14 21h.01" stroke-width="2.6"/>',
    sand: '<path d="M3 8c3-2.4 5-2.4 8 0s5 2.4 10 0M3 13c3-2.4 5-2.4 8 0s5 2.4 10 0M3 18c3-2.4 5-2.4 8 0s5 2.4 10 0"/>',
    clear: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.8m0 13.4v2.8M2.5 12h2.8m13.4 0h2.8M5.3 5.3l2 2m9.4 9.4 2 2M5.3 18.7l2-2m9.4-9.4 2-2"/>',
    cloud: '<path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.4 4.4 0 0 0 7 18z"/>',
    rain: '<path d="M7 14.5h10.5a3.6 3.6 0 0 0 .5-7.15A5.6 5.6 0 0 0 7.2 6.5 4 4 0 0 0 7 14.5z"/><path d="m8.5 17-1 3m5-3-1 3m5-3-1 3"/>',
    storm: '<path d="M7 13.5h10.5a3.6 3.6 0 0 0 .5-7.15A5.6 5.6 0 0 0 7.2 5.5 4 4 0 0 0 7 13.5z"/><path d="m12.5 13.5-2.5 4h3l-2 4"/>',
    fog: '<path d="M4 8.5h16M3 12.5h13m-10 4h15M6 20.5h9"/>'
  };
  function svg(kind) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + ICONS[kind] + '</svg>';
  }
  function stored(key) { try { return localStorage.getItem('inkvalley.' + key); } catch (e) { return null; } }
  function store(key, v) { try { localStorage.setItem('inkvalley.' + key, v); } catch (e) { /* this visit only */ } }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  var now = { kind: 'clear', amount: 1 }, until = Infinity, clock = 0, last = 0, active = false;
  var enabled = stored('weather') !== 'off', sounding = stored('weather-sound') !== 'off';
  var view = null, inTown = false, orders = [];

  function order(text) { orders.push(text); }
  function flush() {
    while (orders.length) {
      var t = orders.shift();
      try { if (window.unityInstance) window.unityInstance.SendMessage('Valley', 'Weather', t); } catch (e) { /* the game is not there */ }
    }
  }
  function pick(list) {
    var sum = 0, r;
    list.forEach(function (x) { sum += x[1]; });
    r = Math.random() * sum;
    for (var i = 0; i < list.length; i++) { r -= list[i][1]; if (r <= 0) return list[i][0]; }
    return list[0][0];
  }

  // ------------------------------------------------------------------------------------------------ the badge
  var badge = document.createElement('span');
  badge.id = 'weather';
  badge.hidden = true;
  var note = document.createElement('div');
  note.id = 'weather-note';
  note.setAttribute('role', 'status');
  note.hidden = true;
  stage.appendChild(note);
  function placeBadge() {
    var row = document.querySelector('#atlas .compass-row');
    if (row && badge.parentNode !== row) {
      row.appendChild(badge);
      var name = document.getElementById('province');
      if (name) new MutationObserver(fit).observe(name, { childList: true, characterData: true, subtree: true });
    }
  }
  function showBadge() {
    var k = words();
    badge.innerHTML = svg(k.icon) + '<span>' + k.name + '</span>';
    badge.dataset.tip = k.name + '||' + k.line + (enabled ? '' : ' (Weather is off in the settings.)');
    badge.className = now.kind;
    badge.hidden = !enabled || !active;
    fit();
  }
  // The country's name comes first at the foot of the small chart: where both do not fit, the weather keeps only its picture.
  function fit() {
    var name = document.getElementById('province');
    if (!name || badge.hidden) return;
    badge.classList.remove('brief');
    if (name.scrollWidth > name.clientWidth + 1) badge.classList.add('brief');
  }
  window.addEventListener('resize', fit);
  var noteTimer = 0;
  function announce(text) {
    note.textContent = text;
    note.hidden = false;
    note.classList.remove('going'); void note.offsetWidth; note.classList.add('going');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { note.hidden = true; }, 4200);
  }
  var SAYS = { cloud: 'Cloud is coming over.', rain: 'Rain is setting in.', storm: 'A storm is breaking.', fog: 'Mist is rising.', clear: 'The weather is clearing.' };

  function set(kind, amount, quiet) {
    if (!KINDS[kind]) return;
    var was = now.kind;
    now = { kind: kind, amount: amount === undefined ? rnd(0.6, 1) : amount };
    until = clock + rnd(KINDS[kind].last[0], KINDS[kind].last[1]);
    order('set:' + kind + ':' + now.amount.toFixed(2));
    showBadge();
    if (!quiet && kind !== was && enabled && active) {
      announce(words().says);
      try { if (window.valleyJournal) window.valleyJournal.add('weather', words().says); } catch (e) { /* no journal */ }
    }
  }

  // ------------------------------------------------------------------------------------------------ the game's word
  var atlas = window.valleyAtlas;
  if (atlas) {
    var start = atlas.start, frame = atlas.frame;
    atlas.start = function (which, map) {
      start(which, map);
      active = true;
      clock = 0;
      if (forced && KINDS[forced]) { set(forced, 1, true); until = Infinity; }
      else { set('clear', 1, true); until = rnd(150, 240); }
      order(enabled ? 'on' : 'off');
      placeBadge();
      showBadge();
    };
    atlas.frame = function (x, y, w, h, tx, ty, site, moving, wet, cx, cy, scale) {
      view = { x: x, y: y, w: w, h: h };
      var r = window.valleyRealms && window.valleyRealms.at(x, y), id = r ? r.air : '';
      if (id !== land) { land = id; if (now.kind === 'rain' || now.kind === 'storm') showBadge(); }
      inTown = scale > 0.58;
      frame.apply(atlas, arguments);
    };
  }
  window.addEventListener('inkvalley-tell', function (e) {
    var a = String(e.detail).split(':');
    if (a[0] === 'weather' && a[1] === 'strike') thunder(+a[2], +a[3]);
  });

  // ------------------------------------------------------------------------------------------------ every frame
  function tick(t) {
    requestAnimationFrame(tick);
    var real = last ? Math.min(0.1, (t - last) / 1000) : 0;
    last = t;
    var paused = !!(window.valleyPause && window.valleyPause.on);
    var running = active && !document.body.classList.contains('choosing') && !document.hidden && !paused;
    if (running) {
      clock += real;
      if (clock >= until) set(pick(KINDS[now.kind].next));
    }
    flush();
    sound(real, running || paused);
  }
  requestAnimationFrame(tick);

  // ------------------------------------------------------------------------------------------------ the sound
  // A context of its own. Rain is three layers over a loop of noise (a hiss high up, a body lower down for heavy
  // rain, and single drops, each a little burst of filtered noise); thunder is a crack and a long rumble.
  var audio = null, bus = null, bed = null, noise = null, dropIn = 0, level = 0;
  function makeNoise(ctx, seconds) {
    var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
    return b;
  }
  function makeBrown(ctx, seconds) {
    var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    return b;
  }
  // The rain's bed on a context, to its output: returned are the gains that say how loud each layer is.
  function rainBed(ctx, dest, buffer) {
    var src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    var hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 0.55;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.4;
    var g1 = ctx.createGain(), g2 = ctx.createGain();
    g1.gain.value = 0; g2.gain.value = 0;
    src.connect(hp); hp.connect(g1); g1.connect(dest);
    src.connect(lp); lp.connect(g2); g2.connect(dest);
    src.start();
    return { hiss: g1, body: g2, top: hp };
  }
  function drop(ctx, dest, buffer, when, loud, pan) {
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rnd(1800, 5200); f.Q.value = rnd(3, 7);
    var g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(loud, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0008, when + rnd(0.03, 0.07));
    src.connect(f); f.connect(g);
    if (p) { p.pan.value = pan; g.connect(p); p.connect(dest); } else g.connect(dest);
    src.start(when, Math.random() * (buffer.duration - 0.2), 0.12);
  }
  // Thunder: near, a crack first and a loud roll; far, only a low roll, later. far: 0 (overhead) to 1 (at the edge).
  function boom(ctx, dest, white, brown, when, far, pan) {
    var p = ctx.createStereoPanner ? ctx.createStereoPanner() : null, out = ctx.createGain();
    out.gain.value = 1;
    if (p) { p.pan.value = pan; out.connect(p); p.connect(dest); } else out.connect(dest);
    if (far < 0.55) {
      var crack = ctx.createBufferSource(); crack.buffer = white;
      var cf = ctx.createBiquadFilter(); cf.type = 'lowpass'; cf.frequency.setValueAtTime(5000, when); cf.frequency.exponentialRampToValueAtTime(400, when + 0.5);
      var cg = ctx.createGain(); cg.gain.setValueAtTime(0, when); cg.gain.linearRampToValueAtTime(0.9 * (1 - far), when + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.001, when + 0.7);
      crack.connect(cf); cf.connect(cg); cg.connect(out); crack.start(when, Math.random() * 0.5, 0.8);
    }
    var roll = ctx.createBufferSource(); roll.buffer = brown;
    var rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.setValueAtTime(420 - 220 * far, when); rf.frequency.linearRampToValueAtTime(120, when + 4);
    var rg = ctx.createGain(), length = 3 + 2.5 * (1 - far) + Math.random();
    rg.gain.setValueAtTime(0, when);
    rg.gain.linearRampToValueAtTime(0.75 * (1.1 - far * 0.6), when + 0.08 + far * 0.5);
    // the roll comes and goes as it travels round the hills
    for (var k = 1; k < 6; k++) rg.gain.linearRampToValueAtTime((0.35 + 0.5 * Math.random()) * (1.1 - far * 0.6), when + k * length / 6);
    rg.gain.exponentialRampToValueAtTime(0.001, when + length);
    roll.connect(rf); rf.connect(rg); rg.connect(out); roll.start(when, Math.random() * 1.5, length + 0.2);
  }

  function volume() { var v = parseFloat(window.valleyVolume); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; }
  function allowed() {
    var s = window.inkSound && window.inkSound.state ? window.inkSound.state() : null;
    return enabled && sounding && (!s || s.on) && !document.hidden && !document.body.classList.contains('choosing');
  }
  function wake() {
    if (!allowed() || audio) { if (audio && audio.state !== 'running' && allowed()) audio.resume(); return; }
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      audio = new Ctx();
      bus = audio.createGain(); bus.gain.value = 0; bus.connect(audio.destination);
      noise = makeNoise(audio, 3);
      bed = rainBed(audio, bus, noise);
      audio.brownNoise = makeBrown(audio, 6);
    } catch (e) { audio = null; }
  }
  ['pointerup', 'keydown', 'click', 'touchend'].forEach(function (n) { window.addEventListener(n, wake, true); });

  // How loud each layer is for this weather (rain 0..1), and the drops.
  function rainOf(kind, amount) { return kind === 'storm' ? 1 : kind === 'rain' ? 0.45 + 0.4 * amount : 0; }
  var rainNow = 0, drops = 1;        // drops: 0 where it comes as snow, sand or ash, which nobody hears
  function sound(real, on) {
    if (!audio || !bus) return;
    var want = allowed() && on ? volume() : 0;
    level += (want - level) * Math.min(1, real * 3);
    var t = audio.currentTime;
    bus.gain.setTargetAtTime(level * 0.9, t, 0.08);
    rainNow += (rainOf(now.kind, now.amount) - rainNow) * Math.min(1, real * 0.12);
    drops += ((LANDS[land] ? 0 : 1) - drops) * Math.min(1, real * 0.9);
    var r = rainNow * drops, roof = inTown ? 1 : 0;
    bed.hiss.gain.setTargetAtTime(r * (0.16 + 0.08 * roof), t, 0.3);
    bed.body.gain.setTargetAtTime(r * r * (0.22 + 0.1 * roof), t, 0.3);
    bed.top.frequency.setTargetAtTime(roof ? 2600 : 3300, t, 0.5);
    if (r > 0.05 && level > 0.01 && audio.state === 'running') {
      dropIn -= real;
      var rate = (6 + 30 * r) * (1 + 0.8 * roof);
      for (var n = 0; dropIn <= 0 && n < 8; n++) {
        dropIn += rnd(0.3, 1.7) / rate;
        drop(audio, bus, noise, t + rnd(0, 0.05), rnd(0.05, 0.16) * (0.6 + 0.5 * r) * (1 + 0.4 * roof), rnd(-0.8, 0.8));
      }
    }
  }
  function thunder(x, y) {
    if (!audio || !bus || !view || level < 0.01) return;
    var dx = (x - view.x) / (view.w / 2), dy = (y - view.y) / (view.h / 2);
    var far = Math.max(0, Math.min(1, Math.hypot(dx, dy) / 1.6));
    var delay = 0.35 + far * 1.6;
    boom(audio, bus, noise, audio.brownNoise, audio.currentTime + delay, far, Math.max(-0.85, Math.min(0.85, dx * 0.8)));
  }

  // A recording of the weather to listen to (a Claude cannot hear): light rain, heavy rain, a storm with a near
  // and a far thunder; 16 seconds. Returns a WAV file as base64 text.
  function sampler() {
    var Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new Off(2, 44100 * 16, 44100), out = ctx.createGain();
    out.gain.value = 0.9; out.connect(ctx.destination);
    var white = makeNoise(ctx, 3), brown = makeBrown(ctx, 6), layers = rainBed(ctx, out, white);
    var steps = [[0, 0.5], [4, 0.85], [8, 1]];
    steps.forEach(function (s) {
      layers.hiss.gain.setTargetAtTime(s[1] * 0.16, s[0], 0.4);
      layers.body.gain.setTargetAtTime(s[1] * s[1] * 0.22, s[0], 0.4);
    });
    for (var t = 0.05; t < 16; t += rnd(0.3, 1.7) / (6 + 30 * (t < 4 ? 0.5 : t < 8 ? 0.85 : 1)))
      drop(ctx, out, white, t, rnd(0.05, 0.16) * (t < 4 ? 0.85 : 1.05), rnd(-0.8, 0.8));
    boom(ctx, out, white, brown, 9.2, 0.15, -0.3);
    boom(ctx, out, white, brown, 13.4, 0.85, 0.6);
    return ctx.startRendering().then(function (buf) {
      var n = buf.length, data = new DataView(new ArrayBuffer(44 + n * 4)), L = buf.getChannelData(0), R = buf.getChannelData(1);
      function str(o, s) { for (var i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); }
      str(0, 'RIFF'); data.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); data.setUint32(16, 16, true);
      data.setUint16(20, 1, true); data.setUint16(22, 2, true); data.setUint32(24, 44100, true); data.setUint32(28, 44100 * 4, true);
      data.setUint16(32, 4, true); data.setUint16(34, 16, true); str(36, 'data'); data.setUint32(40, n * 4, true);
      for (var i = 0; i < n; i++) {
        data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true);
        data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true);
      }
      var bytes = new Uint8Array(data.buffer), text = '';
      for (var j = 0; j < bytes.length; j += 32768) text += String.fromCharCode.apply(null, bytes.subarray(j, j + 32768));
      return btoa(text);
    });
  }

  window.valleyWeather = {
    get kind() { return enabled ? now.kind : 'clear'; },
    get name() { return words().name; },
    get wet() { return !enabled ? 0 : now.kind === 'storm' ? 1 : now.kind === 'rain' ? 0.6 : 0; },
    get wind() { return !enabled ? 0 : now.kind === 'storm' ? 1 : now.kind === 'rain' ? 0.25 : 0; },
    get misty() { return enabled && now.kind === 'fog'; },
    get enabled() { return enabled; },
    get sounding() { return sounding; },
    enable: function (on) {
      enabled = !!on; store('weather', enabled ? 'on' : 'off');
      order(enabled ? 'on' : 'off');
      if (enabled) order('set:' + now.kind + ':' + now.amount.toFixed(2));
      showBadge();
    },
    sound: function (on) { sounding = !!on; store('weather-sound', sounding ? 'on' : 'off'); if (sounding) wake(); },
    set: function (kind, amount) { set(kind, amount === undefined ? 1 : amount); },
    strike: function () { order('strike'); },
    sampler: sampler
  };
}());
