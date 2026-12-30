// Travelling together (26 December 2026): up to four players in one valley, each on a phone or a computer.
//
// Asked for as "4 player online for iphone". What this is, and what it is not yet:
//
//   * A "company" is made on the title page and has a word of five letters. Whoever is given the word (or the
//     link that carries it) joins. Each player travels their own journey, and sees the others' cities move on
//     the land and on the chart, with their names; a line says what each has just done (a load collected, a
//     small city caught, a building raised, a battle won), and the company's sheet keeps the tally.
//   * It is all done by the page. The game itself knows nothing of the others: their cities are pictures the
//     page lays over the map where the game's view says they are. So they cannot yet be fought, bumped into or
//     traded with, and each player has their own small cities to hunt. Those need the game's own code.
//   * Nothing is installed and no account is needed. The players' pages meet through a free public relay (an
//     MQTT broker open to anyone for trying things out; the list is below). What passes through it is each
//     city's place, kind and tally and the name the player typed, scrambled with a key made from the company's
//     word (PBKDF2, then AES-GCM), on a channel named from the same word. That keeps out a passer-by, not
//     someone determined: five letters are eight million words, and a listener with a fast computer could try
//     them all. So nothing more private than a nickname belongs in it, and the sheet says so. The relays also
//     see each player's internet address, as any site does, and promise nothing (they are there for trying
//     things out): a game shown widely should have a relay of its own, or a phone maker's own service.
//
// The page speaks the relay's language (MQTT 3.1.1 over a WebSocket) itself, in the hundred lines below: there
// is no library to fetch. window.valleyCompany is for the tests and for the other files.
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  if (!stage) return;
  var RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  var LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';              // no I and no O: they are read as 1 and 0
  var MOST = 4;                                           // players in a company
  // each city's painting in the menu (500 pixels square): how wide the city is on the land, in the land's own
  // pixels, where the solid part of the painting lies (left, right, foot, top), and how high a flying one is carried
  var HULLS = {
    round: { wide: 168, box: [21, 480, 474, 25], title: 'Ring crawler' }, tank: { wide: 168, box: [20, 480, 434, 64], title: 'Twin tracks' },
    sky: { wide: 210, box: [20, 479, 385, 114], lift: 45, title: 'Balloon' }, wing: { wide: 222, box: [21, 478, 354, 145], lift: 45, title: 'Winged' },
    beast: { wide: 210, box: [21, 479, 424, 75], title: 'Hornback' }, knight: { wide: 171, box: [66, 433, 478, 21], title: 'Iron knight' }
  };
  var COLOURS = ['#b3261e', '#1f6f9a', '#3c7d36', '#a8730c'];
  function known(hull) { return typeof hull === 'string' && Object.prototype.hasOwnProperty.call(HULLS, hull); }
  function stored(key) { try { return localStorage.getItem('inkvalley.' + key); } catch (e) { return null; } }
  function store(key, v) { try { localStorage.setItem('inkvalley.' + key, v); } catch (e) { /* this visit only */ } }
  function say(mouse, touch) { return window.valleyTouch ? window.valleyTouch.say(mouse, touch) : mouse; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var enc = new TextEncoder(), dec = new TextDecoder();

  // ------------------------------------------------------------------------------------------ the relay's language
  // One connection: connect, listen on one channel, say things on it. QoS 0 throughout (a place that is lost is
  // followed by the next a quarter of a second later).
  function Relay(url, channel, heard, changed) {
    var ws = null, open = false, shut = false, buf = new Uint8Array(0), pinger = 0, lastHeard = 0;
    function size(n) { var out = []; do { var b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; out.push(b); } while (n > 0); return out; }
    function text(s) { var b = enc.encode(s); return [b.length >> 8, b.length & 255].concat(Array.from(b)); }
    function send(head, body) { if (ws && ws.readyState === 1) ws.send(new Uint8Array([head].concat(size(body.length), body))); }
    function state(now, why) { if (open !== now || why) { open = now; changed(open, why || ''); } }
    function take(chunk) {
      var joined = new Uint8Array(buf.length + chunk.length); joined.set(buf); joined.set(chunk, buf.length); buf = joined;
      for (;;) {
        if (buf.length < 2) return;
        var n = 0, mult = 1, at = 1, b;
        do { if (at >= buf.length) return; b = buf[at++]; n += (b & 127) * mult; mult *= 128; } while (b & 128 && at < 5);
        if (buf.length < at + n) return;
        var kind = buf[0] >> 4, body = buf.subarray(at, at + n);
        lastHeard = Date.now();
        if (kind === 2) {                                               // the relay's answer to "connect"
          if (body[1] === 0) send(0x82, [0, 1].concat(text(channel), [0])); else { state(false, 'refused'); ws.close(); }
        } else if (kind === 9) state(true);                             // listening
        else if (kind === 3) {                                          // something said on the channel
          var qos = (buf[0] >> 1) & 3, tl = (body[0] << 8) | body[1], from = 2 + tl + (qos ? 2 : 0);
          if (from <= body.length) heard(body.slice(from));
        }
        buf = buf.slice(at + n);
      }
    }
    function start() {
      try { ws = new WebSocket(url, 'mqtt'); } catch (e) { state(false, 'no socket'); return; }
      ws.binaryType = 'arraybuffer';
      ws.onopen = function () {
        var id = 'mc' + Math.random().toString(36).slice(2, 12);
        send(0x10, text('MQTT').concat([4, 2, 0, 40], text(id)));        // version 3.1.1, a clean start, keep alive 40 s
      };
      ws.onmessage = function (m) { if (m.data instanceof ArrayBuffer) take(new Uint8Array(m.data)); };
      ws.onclose = function () { clearInterval(pinger); if (!shut) state(false, 'lost'); };
      ws.onerror = function () { /* onclose follows */ };
      pinger = setInterval(function () { send(0xC0, []); }, 15000);
    }
    start();
    return {
      say: function (bytes) { if (open) send(0x30, text(channel).concat(Array.from(bytes))); },
      close: function () { shut = true; clearInterval(pinger); try { send(0xE0, []); ws.close(); } catch (e) { /* gone already */ } open = false; },
      get open() { return open; }
    };
  }

  // ------------------------------------------------------------------------------------------ the company's word
  // From the word: which relay, the channel's name, and the key that scrambles what is said.
  function relayOf(word) { return RELAYS[Math.max(0, LETTERS.indexOf(word[0])) % RELAYS.length]; }
  function wordFor(relay) {
    var w = '';
    do { w = LETTERS[Math.floor(Math.random() * LETTERS.length)]; } while (LETTERS.indexOf(w) % RELAYS.length !== relay);
    for (var i = 0; i < 4; i++) w += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    return w;
  }
  function tidyWord(s) { return String(s || '').toUpperCase().replace(/[^A-Z]/g, '').replace(/I/g, 'J').replace(/O/g, 'Q').slice(0, 5); }
  function keys(word) {
    var S = window.crypto && window.crypto.subtle;
    if (!S) return Promise.reject(new Error('no crypto'));
    // (stretched: each guess at the word costs a listener the same third of a second of work it costs us once)
    return S.importKey('raw', enc.encode(word), 'PBKDF2', false, ['deriveBits']).then(function (raw) {
      return S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('moving cities, a company'), iterations: 300000 }, raw, 336);
    }).then(function (bits) {
      var all = new Uint8Array(bits);
      var hex = Array.from(all.subarray(32, 42)).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      return S.importKey('raw', all.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']).then(function (key) { return { key: key, channel: 'mc/' + hex }; });
    });
  }
  function seal(key, thing) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(thing))).then(function (c) {
      var out = new Uint8Array(12 + c.byteLength); out.set(iv); out.set(new Uint8Array(c), 12); return out;
    });
  }
  function unseal(key, bytes) {
    if (bytes.length < 29 || bytes.length > 900) return Promise.resolve(null);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12))
      .then(function (p) { return JSON.parse(dec.decode(p)); }, function () { return null; });      // not ours, or damaged: say nothing
  }

  // ------------------------------------------------------------------------------------------ who is here
  var me = { id: Math.random().toString(36).slice(2, 10), name: tidyName(stored('name') || ''), hull: known(stored('hull')) ? stored('hull') : 'round' };
  var word = '', relay = null, secret = null, status = 'alone', why = '';       // alone, joining, together, lost
  var peers = new Map();                    // id -> what is known of another player
  var view = null, world = null, here = null, moving = false, playing = false, catches = 0, wins = 0;
  var listeners = [];
  function tidyName(s) { return String(s || '').replace(/[\u0000-\u001f<>&"]/g, '').trim().slice(0, 12); }
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) { /* a listener's own trouble */ } }); }
  function others() { return Array.from(peers.values()).sort(function (a, b) { return a.since - b.since || (a.id < b.id ? -1 : 1); }).slice(0, MOST - 1); }
  function colourOf(id) {
    var all = others().map(function (p) { return p.id; }).concat([me.id]).sort();
    return COLOURS[Math.max(0, all.indexOf(id)) % COLOURS.length];
  }
  function purse() { return [0, 1, 2].map(function (i) { var e = document.getElementById('s' + i); return e ? Math.max(0, parseInt(e.textContent, 10) || 0) : 0; }); }

  function tell(thing) {
    if (!relay || !relay.open || !secret) return;
    thing.i = me.id;
    seal(secret.key, thing).then(function (bytes) { if (relay && relay.open) relay.say(bytes); }, function () { /* could not scramble: say nothing */ });
  }
  var lastFull = 0, lastPlace = 0, lastSent = '';
  function beat() {
    if (status !== 'together') return;
    var now = Date.now(), full = now - lastFull > 2000;
    // the place: four times a second while the city moves, and with every full word
    if (playing && here && (full || (moving && now - lastPlace > 240) || (!moving && lastSent !== 'still'))) {
      lastPlace = now; lastSent = moving ? 'moving' : 'still';
      var word1 = { t: 'p', x: Math.round(here[0]), y: Math.round(here[1]), m: moving ? 1 : 0 };
      if (full) { lastFull = now; word1.n = me.name; word1.u = me.hull; word1.g = purse(); word1.c = catches; word1.w = wins; word1.j = joinedAt; }
      tell(word1);
    } else if (full) { lastFull = now; tell({ t: 'p', n: me.name, u: me.hull, j: joinedAt, off: playing ? 0 : 1 }); }
    // someone not heard of for eight seconds has gone
    var gone = false;
    peers.forEach(function (p, id) { if (now - p.seen > 8000) { peers.delete(id); dropFriend(p); note(p.name + ' has left the company.'); gone = true; } });
    if (gone) { changed(); drawRoster(); }
  }
  setInterval(beat, 120);

  var heardLately = 0, heardFrom = 0;
  function heard(bytes) {
    var now = Date.now();
    if (now - heardFrom > 1000) { heardFrom = now; heardLately = 0; }
    if (++heardLately > 60 || !secret) return;                         // a flood is not listened to
    unseal(secret.key, bytes).then(function (m) {
      if (!m || typeof m !== 'object' || typeof m.i !== 'string' || m.i === me.id || m.i.length > 12) return;
      var p = peers.get(m.i);
      if (m.t === 'b') { if (p) { peers.delete(m.i); dropFriend(p); note(p.name + ' has left the company.'); changed(); drawRoster(); } return; }
      if (!p) {
        // (more than three may be heard of for a moment: a fifth who has not yet found the company full.
        // others() shows the three who came first, and the fifth takes itself off.)
        if (peers.size >= 8) return;
        p = { id: m.i, name: 'A traveller', hull: 'round', x: 0, y: 0, m: 0, on: false, purse: [0, 0, 0], catches: 0, wins: 0, since: now, seen: now, steps: [], fresh: true };
        peers.set(m.i, p);
        lastFull = 0;                      // answer a newcomer at once, not at the next full word: they are asking who is here
      }
      p.seen = now;
      if (m.t === 'p') {
        if (typeof m.n === 'string') { var nm = tidyName(m.n) || 'A traveller'; if (p.fresh || nm !== p.name) { p.name = nm; } }
        if (known(m.u) && m.u !== p.hull) { p.hull = m.u; if (p.el) { dropFriend(p); } }
        if (Array.isArray(m.g) && m.g.length === 3) p.purse = m.g.map(function (n) { return Math.max(0, Math.min(1e7, n | 0)); });
        if (isFinite(m.c)) p.catches = Math.max(0, m.c | 0);
        if (isFinite(m.w)) p.wins = Math.max(0, m.w | 0);
        if (isFinite(m.j)) p.since = +m.j;
        if (m.off) p.on = false;
        if (isFinite(m.x) && isFinite(m.y)) {
          p.on = true; p.m = m.m ? 1 : 0;
          p.steps.push({ t: now, x: +m.x, y: +m.y });
          if (p.steps.length > 12) p.steps.shift();
        }
        if (p.fresh && typeof m.n === 'string') { p.fresh = false; note(p.name + ' has joined the company.'); changed(); }
        drawRoster();
      } else if (m.t === 'e' && typeof m.s === 'string') {
        var line = p.name + ': ' + m.s.replace(/[\u0000-\u001f<>]/g, '').slice(0, 150);
        note(line);
        try { if (window.valleyJournal) addQuietly('together', line); } catch (e) { /* no journal */ }
      }
    });
  }

  var joinedAt = 0, retry = 0, tries = 0;
  var began = false;                 // this player started the company (and has the word to give away), or was asked into it
  function connect(theWord, asHost) {
    leave(true);
    began = !!asHost;
    word = theWord; status = 'joining'; why = ''; joinedAt = Date.now(); tries = 0;
    changed();
    return keys(word).then(function (k) {
      secret = k;
      open();
      return new Promise(function (done) {
        var waited = 0, wait = setInterval(function () {
          waited += 200;
          if (status === 'together' || status === 'alone' || waited > 9000) {
            clearInterval(wait);
            if (status === 'joining') { why = 'The meeting place does not answer. Try again in a moment.'; leave(true); status = 'alone'; changed(); }
            done(status === 'together');
          }
        }, 200);
      });
    }, function () { status = 'alone'; why = 'This browser cannot keep a company\'s word safe, so it cannot join one.'; changed(); return false; });
  }
  function open() {
    if (!word || !secret) return;
    var mine = relay = Relay(relayOf(word), secret.channel, heard, function (isOpen, reason) {
      if (relay !== mine) return;
      if (isOpen) {
        if (status !== 'together') {
          // a moment to hear who is there: a full company turns a newcomer away
          var first = status === 'joining';
          status = 'together'; tries = 0; lastFull = 0; changed(); drawRoster();
          if (first) setTimeout(function () {
            if (relay !== mine) return;
            // whoever came before this player; four of them make a full company, and this one a fifth
            var early = Array.from(peers.values()).filter(function (p) { return p.since < joinedAt; }).length;
            if (early >= MOST) { leave(); why = 'That company is full: four cities travel in it already.'; changed(); }
          }, 2600);
        }
      } else if (status === 'together' || status === 'lost') {
        status = 'lost'; changed(); drawRoster();
        clearTimeout(retry);
        if (tries++ < 40) retry = setTimeout(open, Math.min(8000, 1500 + tries * 500));
      }
    });
  }
  function leave(quietly) {
    clearTimeout(retry);
    if (relay) { if (!quietly) tell({ t: 'b' }); var r = relay; relay = null; setTimeout(function () { r.close(); }, quietly ? 0 : 250); }
    peers.forEach(dropFriend); peers.clear();
    secret = null; word = ''; status = 'alone';
    drawRoster(); changed();
  }
  // Start a company: the first relay that answers is the meeting place, and the word's first letter says which.
  function host() {
    status = 'joining'; why = ''; changed();
    return new Promise(function (done) {
      var n = 0;
      (function next() {
        if (n >= RELAYS.length) { status = 'alone'; why = 'No meeting place answers. Is this device online?'; changed(); done(false); return; }
        var which = n++, answered = false, probe = null;
        var over = setTimeout(function () { if (!answered) { answered = true; try { probe.close(); } catch (e) { /* never opened */ } next(); } }, 4500);
        probe = Relay(RELAYS[which], 'mc/probe/' + me.id, function () {}, function (isOpen) {
          if (answered) return;
          answered = true; clearTimeout(over); probe.close();
          if (isOpen) connect(wordFor(which), true).then(done); else next();
        });
      }());
    });
  }
  window.addEventListener('pagehide', function () { if (status === 'together') tell({ t: 'b' }); });

  // ------------------------------------------------------------------------------------------ the others, on the land
  var land = document.createElement('div');
  land.id = 'together-land'; land.setAttribute('aria-hidden', 'true');
  stage.insertBefore(land, stage.querySelector('#hint') || null);
  function dropFriend(p) { if (p.el) { p.el.remove(); p.el = null; } if (p.mark) { p.mark.remove(); p.mark = null; } }
  function placeOf(p, now) {
    // a third of a second behind what was last heard, moving evenly between the places heard
    var s = p.steps, at = now - 330;
    if (!s.length) return null;
    if (s.length === 1 || at <= s[0].t) return s[0];
    for (var i = s.length - 1; i > 0; i--) {
      if (at >= s[i - 1].t) {
        var a = s[i - 1], b = s[i], k = Math.max(0, Math.min(1, (at - a.t) / Math.max(1, b.t - a.t)));
        return at >= b.t ? b : { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
    }
    return s[0];
  }
  function drawFriends() {
    if (!view || !peers.size) { if (land.childNodes.length && !peers.size) land.replaceChildren(); return; }
    var now = Date.now(), R = { width: stage.clientWidth, height: stage.clientHeight }, scale = R.width / view.w;
    others().forEach(function (p) {
      var at = p.on ? placeOf(p, now) : null, shape = HULLS[p.hull] || HULLS.round;
      if (!at || !playing) { if (p.el) p.el.hidden = true; if (p.mark) p.mark.setAttribute('display', 'none'); return; }
      if (!p.el) {
        p.el = document.createElement('div'); p.el.className = 'friend';
        p.el.innerHTML = '<img alt="" draggable="false" src="portraits/' + p.hull + '.webp"><b></b>';
        land.appendChild(p.el);
      }
      var colour = colourOf(p.id);
      var flag = p.el.lastChild;
      if (flag.textContent !== p.name) flag.textContent = p.name;
      if (p.el.dataset.colour !== colour) { p.el.dataset.colour = colour; p.el.style.setProperty('--flag', colour); }
      var k = shape.wide / (shape.box[1] - shape.box[0]) * scale;         // the painting's pixels to the screen's
      var sx = (0.5 + (at.x - view.x) / view.w) * R.width, sy = (0.5 + (at.y - (shape.lift || 0) - view.y) / view.h) * R.height;
      var out = sx < -160 || sx > R.width + 160 || sy < -40 || sy > R.height + 260;
      p.el.hidden = out;
      if (!out) {
        p.el.style.width = (500 * k) + 'px';
        p.el.style.transform = 'translate(' + (sx - (shape.box[0] + shape.box[1]) / 2 * k) + 'px,' + (sy - shape.box[2] * k) + 'px)';
        p.el.classList.toggle('moving', !!p.m);
        // the name stands over the city's head
        flag.style.left = ((shape.box[0] + shape.box[1]) / 2 * k) + 'px';
        flag.style.top = (shape.box[3] * k - 3) + 'px';
      }
      // and on the chart
      var svg = document.querySelector('#chart svg');
      if (svg && world) {
        if (!p.mark || !p.mark.isConnected) {
          p.mark = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          p.mark.setAttribute('class', 'friend-mark'); p.mark.setAttribute('r', '92');
          svg.appendChild(p.mark);
        }
        p.mark.removeAttribute('display');
        // (on a land this wide a friend is often beyond the small chart's window: then marked at its edge, on that side)
        var c = window.valleyAtlas.onChart(at.x, at.y);
        p.mark.setAttribute('cx', c[0]); p.mark.setAttribute('cy', c[1]);
        p.mark.classList.toggle('away', c[2]);
        if (p.mark.getAttribute('fill') !== colour) p.mark.setAttribute('fill', colour);
      }
    });
  }

  // ------------------------------------------------------------------------------------------ what the game says
  var atlas = window.valleyAtlas;
  if (atlas) {
    var start = atlas.start, frame = atlas.frame;
    atlas.start = function (which, map) {
      me.hull = known(which) ? which : 'round'; world = map; view = null; here = null; playing = true; catches = 0; wins = 0; lastFull = 0;
      peers.forEach(function (p) { if (p.mark) { p.mark.remove(); p.mark = null; } });
      start.apply(atlas, arguments);
      drawRoster();
    };
    atlas.frame = function (x, y, w, h, tx, ty, site, isMoving) {
      view = { x: x, y: y, w: w, h: h }; here = [tx, ty]; moving = !!isMoving;
      frame.apply(atlas, arguments);
      if (peers.size) drawFriends();
    };
  }
  new MutationObserver(function () {
    var was = playing;
    if (document.body.classList.contains('choosing')) playing = false; else if (here) playing = true;
    if (was !== playing) { lastFull = 0; drawFriends(); drawRoster(); }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('inkvalley-tell', function (e) {
    var a = String(e.detail).split(':');
    if (a[0] === 'fight' && a[1] === 'won') { catches++; lastFull = 0; }
  });
  // What this player does goes into their journal (helm.js), and from there to the company.
  var addQuietly = function () {};
  function wrapJournal() {
    var J = window.valleyJournal;
    if (!J || J.__shared) return;
    var add = J.add;
    addQuietly = function (kind, text) { add.call(J, kind, text); };
    J.add = function (kind, text) {
      add.apply(J, arguments);
      if (status === 'together' && kind !== 'together' && kind !== 'weather' && typeof text === 'string') {
        if (kind === 'battle' && / was beaten: /.test(text)) wins++;
        tell({ t: 'e', k: String(kind).slice(0, 12), s: text.slice(0, 150) });
        lastFull = 0;
      }
    };
    J.__shared = true;
  }
  wrapJournal();

  // ------------------------------------------------------------------------------------------ the roster, and a line of news
  var roster = document.createElement('button');
  roster.type = 'button'; roster.id = 'together-roster'; roster.hidden = true;
  roster.setAttribute('aria-label', 'Your company');
  roster.dataset.tip = 'Your company||Who travels with you. ' + say('Click', 'Tap') + ' for the company\'s word and the tally.';
  stage.appendChild(roster);
  var news = document.createElement('div');
  news.id = 'together-news'; news.setAttribute('role', 'status'); news.hidden = true;
  stage.appendChild(news);
  var newsTimer = 0;
  function note(text) {
    if (!playing) return;
    news.textContent = text; news.hidden = false;
    news.style.animation = 'none'; void news.offsetWidth; news.style.animation = '';
    clearTimeout(newsTimer);
    newsTimer = setTimeout(function () { news.hidden = true; }, 5200);
  }
  function drawRoster() {
    var on = status === 'together' || status === 'lost';
    roster.hidden = !on || !playing;
    stage.classList.toggle('together', on);
    if (!on) { news.hidden = true; return; }
    var list = [{ id: me.id, name: me.name || 'You', mine: true }].concat(others());
    roster.innerHTML = list.map(function (p) {
      return '<span class="' + (p.mine ? 'mine' : '') + (p.mine || p.on ? '' : ' away') + '"><i style="background:' + colourOf(p.id) + '"></i>' + esc(p.name) + '</span>';
    }).join('') + (status === 'lost' ? '<em>finding the others…</em>' : list.length === 1 ? '<em>word ' + esc(word) + '</em>' : '');
    if (!sheet.hidden) drawSheet();
  }
  roster.addEventListener('click', function () { openSheet(); });

  // ------------------------------------------------------------------------------------------ the company's sheet
  var sheet = document.createElement('section');
  sheet.id = 'together-sheet'; sheet.hidden = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Travel together');
  document.body.appendChild(sheet);
  function link() { return location.origin + location.pathname + '?company=' + word; }
  // On the title page the way on is a button of its own: whoever came in by an invitation has nothing to give away, and
  // stood before a paper that covered "Enter the valley" with only its small cross to press (27 December 2026).
  function welcome() {
    var with_ = others().filter(function (p) { return p.name; }).map(function (p) { return '<b>' + esc(p.name) + '</b>'; });
    return 'You are in company' + (with_.length ? ' with ' + with_.join(with_.length > 2 ? ', ' : ' and ') : '') + '. Choose your city and set out: you will see one another\'s cities on the land.';
  }
  function drawSheet() {
    var on = status === 'together' || status === 'lost', busy = status === 'joining';
    var asked = tidyWord(new URLSearchParams(location.search).get('company'));
    var head = '<header><div><small>Up to four cities in one valley</small><h2>Travel together</h2></div>' +
      '<button type="button" class="shut" aria-label="Close">×</button></header><div class="body">';
    var name = '<label class="field"><span>Your name on the map</span><input id="together-name" type="text" maxlength="12" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" value="' + esc(me.name) + '" placeholder="A traveller"></label>';
    var body;
    if (on) {
      var go = '<button type="button" class="' + (began ? 'plain' : 'seal') + '" id="together-go">Choose your city</button>';
      var list = [{ id: me.id, name: me.name ? me.name + ' (you)' : 'You', hull: me.hull, purse: playing ? purse() : [0, 0, 0], catches: catches, wins: wins, on: playing, mine: true }].concat(others());
      body = '<p class="word">The company\'s word <b>' + esc(word) + '</b></p>' +
        '<p class="how">' + (began || playing ? 'Give the word, or the invitation, to up to three others. Each opens the game, ' + say('clicks', 'taps') + ' <i>Travel together</i> and joins with it.' : welcome()) + '</p>' +
        '<div class="pair">' + (began || playing ? '' : go) +
        '<button type="button" class="' + (began || playing ? 'seal' : 'plain') + '" id="together-share">' + (navigator.share ? 'Send the invitation' : 'Copy the invitation') + '</button>' +
        (began && !playing ? go : '') + '<button type="button" class="plain" id="together-leave">Leave the company</button></div>' +
        '<table><thead><tr><th>Traveller</th><th>City</th><th>Timber</th><th>Scrap</th><th>Rations</th><th>Caught</th></tr></thead><tbody>' +
        list.map(function (p) {
          return '<tr class="' + (p.on ? '' : 'away') + '"><td><i style="background:' + colourOf(p.id) + '"></i>' + esc(p.name) + '</td><td>' + esc((HULLS[p.hull] || HULLS.round).title) +
            '</td><td>' + (p.on ? p.purse[0] : '–') + '</td><td>' + (p.on ? p.purse[1] : '–') + '</td><td>' + (p.on ? p.purse[2] : '–') + '</td><td>' + (p.catches || 0) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (status === 'lost' ? '<p class="status">The meeting place has gone quiet. Trying again…</p>' : '') + name +
        '<p class="small">Use a nickname, not your real name. It passes, with your city\'s place and tally, through a free public relay, lightly scrambled. Each traveller keeps their own journey: you see one another, and cannot yet fight or trade.</p>';
    } else {
      // who opened an invitation is asked to join first; who only looked in, to start a company or join one
      var invited = asked.length === 5, off = busy ? ' disabled' : '';
      var start = '<div class="pair"><button type="button" class="' + (invited ? 'plain' : 'seal') + '" id="together-host"' + off + '>Start a company' + (invited ? ' of your own' : '') + '</button></div>';
      var join = '<label class="field join"><span>' + (invited ? 'The company\'s word' : 'Or join one: its word') + '</span><input id="together-word" type="text" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" value="' + esc(asked) + '" placeholder="five letters">' +
        '<button type="button" class="seal" id="together-join"' + off + '>Join</button></label>';
      var said = '<p class="status">' + esc(busy ? 'Finding the meeting place…' : why) + '</p>';
      body = (invited ? '<p class="how"><b>You are invited to travel in company.</b> Each traveller plays on their own phone or computer and sees the others\' cities on the land.</p>' + name + join + said + start
        : '<p class="how">Each traveller plays on their own phone or computer and sees the others\' cities on the land. One starts a company and gives its word to the rest.</p>' + name + start + join + said) +
        '<p class="small">Nothing is installed and no account is needed. Use a nickname, not your real name: it passes, with your city\'s place, through a free public relay, lightly scrambled.</p>';
    }
    // keep what is being typed, and where
    var typing = document.activeElement && sheet.contains(document.activeElement) ? document.activeElement.id : '';
    var kept = {}; ['together-name', 'together-word'].forEach(function (id) { var el = document.getElementById(id); if (el) kept[id] = el.value; });
    sheet.innerHTML = '<div class="paper">' + head + body + '</div></div>';
    Object.keys(kept).forEach(function (id) { var el = document.getElementById(id); if (el) el.value = kept[id]; });
    if (typing) { var again = document.getElementById(typing); if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch (e) { /* not a text field */ } } }
  }
  function takeName() {
    var el = document.getElementById('together-name');
    if (!el) return;
    var n = tidyName(el.value);
    if (n !== me.name) { me.name = n; store('name', n); lastFull = 0; drawRoster(); }
  }
  var heldBySheet = false;
  function openSheet() {
    try { if (window.valleyHelm) window.valleyHelm.close(); if (window.valleyGuide) window.valleyGuide.shut(); } catch (e) { /* not there */ }
    sheet.hidden = false;
    document.body.classList.add('together-open');
    drawSheet();
  }
  function shutSheet() { takeName(); sheet.hidden = true; document.body.classList.remove('together-open'); }
  sheet.addEventListener('click', function (e) {
    if (e.target === sheet) { shutSheet(); return; }                  // a press on the veil puts the paper away
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t) return;
    if (t.classList.contains('shut') || t.id === 'together-go') { shutSheet(); return; }
    takeName();
    if (t.id === 'together-host') { host().then(function () { drawSheet(); }); drawSheet(); }
    else if (t.id === 'together-join') {
      var w = tidyWord((document.getElementById('together-word') || {}).value);
      if (w.length !== 5) { why = 'A company\'s word has five letters.'; drawSheet(); return; }
      connect(w, false).then(function () { drawSheet(); }); drawSheet();
    }
    else if (t.id === 'together-leave') { leave(); why = ''; drawSheet(); }
    else if (t.id === 'together-share') {
      var text = 'Travel with me in Moving Cities. Our company\'s word is ' + word + '.';
      if (navigator.share) navigator.share({ title: 'Moving Cities', text: text, url: link() }).catch(function () { /* put away */ });
      else if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + link()).then(function () { t.textContent = 'Copied'; }, function () { t.textContent = link(); });
      else t.textContent = link();
    }
  });
  sheet.addEventListener('input', function (e) {
    if (e.target.id === 'together-word') e.target.value = tidyWord(e.target.value);
  });
  // (keys typed into a field never reach the game: touch.js sees to that, and says "field-key" to the field for
  // Enter and Escape)
  sheet.addEventListener('field-key', function (e) {
    if (e.detail === 'Escape') shutSheet();
    else if (e.target.id === 'together-word') { var j = document.getElementById('together-join'); if (j) j.click(); }
    else e.target.blur();
  });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) { e.stopPropagation(); shutSheet(); } }, true);
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'contextmenu'].forEach(function (n) { sheet.addEventListener(n, function (e) { e.stopPropagation(); }); });
  listeners.push(function () { if (!sheet.hidden) drawSheet(); });

  // the way in, on the title page: under "Enter the valley"
  var foot = document.querySelector('#harbour footer');
  var door = document.createElement('button');
  door.type = 'button'; door.id = 'together-open';
  function drawDoor() {
    door.innerHTML = status === 'together' || status === 'lost' ? 'Company <b>' + esc(word) + '</b> · ' + (peers.size + 1) + ' of ' + MOST : 'Travel together';
    door.classList.toggle('on', status === 'together' || status === 'lost');
  }
  drawDoor(); listeners.push(drawDoor);
  door.addEventListener('click', openSheet);
  if (foot) foot.appendChild(door);
  // an invitation's link opens the sheet with the word in it
  if (tidyWord(new URLSearchParams(location.search).get('company')).length === 5) setTimeout(openSheet, 600);

  window.valleyCompany = {
    host: host, join: function (w) { return connect(tidyWord(w), false); }, leave: leave, open: openSheet, shut: shutSheet,
    get word() { return word; }, get status() { return status; }, get why() { return why; }, get me() { return { id: me.id, name: me.name, hull: me.hull }; },
    set name(n) { me.name = tidyName(n); store('name', me.name); lastFull = 0; drawRoster(); },
    get others() { return others().map(function (p) { var s = p.steps[p.steps.length - 1]; return { id: p.id, name: p.name, hull: p.hull, on: p.on, colour: colourOf(p.id), x: s ? s.x : null, y: s ? s.y : null, moving: p.m, purse: p.purse, catches: p.catches, shown: !!(p.el && !p.el.hidden) }; }); },
    relays: RELAYS
  };
}());
