// What a player sees and does in a siege: city against city (20 December 2026). The rules are siege.js; the
// cities, shells and the fires on the map are the game's (World/Siege.cs).
//
// Laid out the way FTL lays out its battles, in this page's ink and brass:
//   - along the top, the two hulls with the round clock between them: the next volley, and Hold (Space);
//   - at the right, the rival's town in a spyglass, its five buildings marked: click one to aim at it;
//   - at the left, your own five buildings: what each does, how hurt it is, whether it burns, the crews at it;
//   - in your town's window (T), the same buildings burning where they stand, the rival's mark on the one it
//     aims at, and your crews' water: click a fire to send a crew there, right-click to call one back.
// The rival on the map has its name over it, or an arrow at the edge of the view while it is out of sight.
//
// When rivals come: the first a few minutes into a journey (once the teaching lines are done), the next some
// minutes after a battle ends. ?rival on the address brings one at once (?rival=knight: an Iron knight);
// ?peace brings none.
(function () {
  'use strict';
  var stage = document.getElementById('stage');
  var S = window.CitySiege, Stores = window.CityStores;
  if (!stage || !S || !Stores) return;
  var query = new URLSearchParams(location.search);
  var asked = query.has('rival') ? (query.get('rival') || 'any') : '';
  var peace = query.has('peace');
  var FIRST = 200, AFTER = [330, 460];          // seconds of journey before the first rival, and between rivals

  // ------------------------------------------------------------------------------------------------ the page
  var ICONS = {
    guns: '<path d="M3 15 15 7.5l3 3.5L6.5 18.5z"/><circle cx="7.5" cy="18.5" r="2.6"/><path d="M15.5 6.5 19 4"/>',
    drive: '<circle cx="12" cy="12" r="3.3"/><path d="M12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2 2.1 2.1M5.3 18.7l2.1-2.1m9.2-9.2 2.1-2.1"/>',
    crews: '<path d="M6 9h12l-1.6 11H7.6z"/><path d="M6.5 9a5.5 4 0 0 1 11 0"/><path d="M9.5 13.5h5"/>',
    repairs: '<path d="m13.5 3.5 7 7-3 3-7-7z"/><path d="m10.5 6.5-7.5 8 3.5 3.5 7.5-8"/>',
    healers: '<path d="M5 19C5 10 11 5 19 5c0 8-5 14-14 14z"/><path d="m5 19 8-8"/>',
    fire: '<path d="M12 2.5c1.2 4 5.5 5.2 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.4 1.2-3.6 2.3-4.6 0 2.2 1 3.3 2.2 3.3 0-3.4-1.3-5.4 1-9.2z"/>',
    aim: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6"/><path d="M12 1.5v5m0 11v5M1.5 12h5m11 0h5"/>',
    hold: '<path d="M8.5 5v14M15.5 5v14"/>',
    go: '<path d="M7 4.5 19 12 7 19.5z"/>'
  };
  function svg(name, cls) {
    return '<svg class="' + (cls || 'icon') + '" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
           'stroke-linejoin="round" stroke-linecap="round">' + ICONS[name] + '</svg>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tip(name, key, line) { return [name, key || '', line || ''].join('|'); }
  // the words fit what the player holds: a finger has neither keys nor a right button (touch.js)
  function say(mouse, touch) { return window.valleyTouch ? window.valleyTouch.say(mouse, touch) : mouse; }
  var ROLE_ID = S.ROLES.map(function (r) { return r.id; });

  var box = document.createElement('div');
  box.id = 'siege';
  box.innerHTML =
    '<div id="siege-bar" hidden>' +
      '<div class="party mine"><small>Your city</small><b class="who"></b><div class="hull"><i></i><em></em></div></div>' +
      '<div class="clock" data-tip="' + esc(tip('Volley', '', 'Both cities fire when the ring closes. Steer, aim and fight fires in between.')) + '">' +
        '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="track" cx="20" cy="20" r="16"/><circle class="fill" cx="20" cy="20" r="16"/></svg>' +
        '<b class="secs"></b><small>volley</small></div>' +
      '<button type="button" class="hold" data-tip="' + esc(tip('Hold the battle', 'Space', 'Everything stops. Aim, send crews and choose where to go, then go on.')) + '">' + svg('hold') + '</button>' +
      '<div class="party theirs"><small>Rival</small><b class="who"></b><div class="hull"><i></i><em></em></div></div>' +
      '<div class="range"></div>' +
    '</div>' +
    '<section id="siege-foe" hidden aria-label="The rival town">' +
      '<div class="glass"><canvas class="back"></canvas><canvas class="smoke"></canvas><canvas class="light"></canvas><div class="marks"></div></div>' +
      '<p class="aim"></p>' +
    '</section>' +
    '<section id="siege-ward" hidden aria-label="Your town in the battle">' +
      '<header><small>Your town</small><span class="crews"></span></header>' +
      '<div class="rows"></div><p class="note"></p>' +
    '</section>' +
    '<div id="siege-banner" role="status" hidden><small></small><b></b><span></span></div>' +
    '<div id="siege-tag" hidden><b></b><div class="hull"><i></i></div></div>' +
    '<div id="siege-arrow" hidden>' + svg('aim', 'pointer') + '<span></span></div>' +
    '<div id="siege-hint" role="status" hidden></div>' +
    '<div id="siege-held" hidden><b>Held</b><span>Space to go on</span></div>';
  stage.appendChild(box);
  var $ = function (sel) { return box.querySelector(sel); };
  var bar = $('#siege-bar'), foeBox = $('#siege-foe'), ward = $('#siege-ward'), banner = $('#siege-banner');
  var tagBox = $('#siege-tag'), arrow = $('#siege-arrow'), hintBox = $('#siege-hint'), heldBox = $('#siege-held');
  var foeMarks = foeBox.querySelector('.marks');

  // The overlay on the player's own town window lives inside atlas.js's square, which is moved and sized with
  // the window every frame.
  var townBox = document.createElement('div');
  townBox.id = 'siege-town';
  townBox.hidden = true;
  townBox.innerHTML = '<canvas class="smoke"></canvas><canvas class="light"></canvas><div class="marks"></div>';
  var townMarks = townBox.querySelector('.marks');
  function placeTownBox() {
    var square = document.getElementById('square');
    if (square && townBox.parentNode !== square) square.appendChild(townBox);
  }

  // ------------------------------------------------------------------------------------------------ state
  var hull = '', view = null, here = null, medal = null, inTown = false, menuOpen = false, west = 0;
  var phase = 'idle', st = null, foe = null, rivalAt = null, held = false, lastTick = 0;
  var journeySeconds = 0, nextRival = Infinity, askedAt = 0, outcomeAt = 0, awayFor = 0, lostFor = 0;
  var shotId = 1, inFlight = {}, salvo = [], thinkIn = 0, sentBurn = {}, sentPace = ['', ''], spared = false;
  var orders = [], taught = {}, hintUntil = 0, hintId = '', hpShown = ['', ''];
  try { taught = JSON.parse(localStorage.getItem('inkvalley.siege-taught') || '{}') || {}; } catch (e) { taught = {}; }

  function siege(text) { orders.push(text); }
  function flush() {
    while (orders.length) {
      var t = orders.shift();
      try { if (window.unityInstance) window.unityInstance.SendMessage('Valley', 'Siege', t); } catch (e) { /* the game is not there */ }
    }
  }
  function learn(id) {
    if (taught[id]) return;
    taught[id] = 1;
    try { localStorage.setItem('inkvalley.siege-taught', JSON.stringify(taught)); } catch (e) { /* kept for this visit only */ }
  }
  function title(h) { try { return Stores.fleets[h][0]; } catch (e) { return 'Rival'; } }
  function names(h) { try { return Stores.fleets[h].slice(5, 10); } catch (e) { return ['', '', '', '', '']; } }
  function plotsOf(h) { return (window.cityPlots && window.cityPlots[h]) || []; }

  // ------------------------------------------------------------------------------------------------ the game's word
  var atlas = window.valleyAtlas;
  if (atlas) {
    var start = atlas.start, frame = atlas.frame;
    atlas.start = function (which, map) {
      hull = which;
      west = map && isFinite(map.west) ? map.west : 0;
      reset();
      journeySeconds = 0;
      nextRival = peace ? Infinity : asked ? 4 : FIRST;
      start(which, map);
    };
    atlas.frame = function (x, y, w, h, tx, ty, site, moving, wet, cx, cy, scale) {
      view = { x: x, y: y, w: w, h: h };
      here = { x: tx, y: ty, moving: !!moving };
      inTown = scale > 0.58;
      medal = inTown ? { x: cx, y: cy, scale: scale } : null;
      frame.apply(atlas, arguments);
    };
  }
  window.valleySiege = {
    frame: function (rx, ry, top, dist, rivalMoving, playerMoving, flies, isHeld, mood) {
      rivalAt = { x: rx, y: ry, top: top, dist: dist, moving: !!rivalMoving, mine: !!playerMoving, flies: !!flies, mood: mood, at: performance.now() };
    },
    // for a test: where the siege stands
    get state() { return st; },
    get phase() { return phase; },
    get rival() { return rivalAt; },
    get held() { return held; },
    come: function (h, near) { if (phase === 'idle') { askedFor = h || 'any'; comeNear = !!near; nextRival = journeySeconds; } },
    aim: function (i) { aim(i); },
    crew: function (i) { return crew(i); },
    hold: function (on) { setHold(on === undefined ? !held : !!on); }
  };
  var askedFor = asked, comeNear = !!asked;

  window.addEventListener('inkvalley-tell', function (e) {
    var a = String(e.detail).split(':');
    if (a[0] !== 'siege') return;
    if (a[1] === 'spawned') spawned(a[2], a[3] === '1');
    else if (a[1] === 'land') landed(+a[2], +a[3], +a[4], +a[5]);
    else if (a[1] === 'gone') gone();
    else if (a[1] === 'pressed' && phase === 'coming') show('chase', 'To battle', foe ? foe.name : '', 'You go to meet it.', 2600);
    else if (a[1] === 'busy') hint('busy', 'Not now: a rival city is upon you.', 3);
  });

  // ------------------------------------------------------------------------------------------------ a rival comes
  function reset() {
    phase = 'idle'; st = null; foe = null; rivalAt = null; held = false; salvo = []; inFlight = {};
    sentBurn = {}; sentPace = ['', '']; awayFor = lostFor = 0; spared = false; hpShown = ['', ''];
    stage.classList.remove('siege', 'siege-held');
    [bar, foeBox, ward, tagBox, arrow, hintBox, heldBox, townBox].forEach(function (el) { el.hidden = true; });
    banner.hidden = true;
  }

  function spawned(h, flies) {
    var town = atlas && atlas.town;
    if (!town) return;
    var mineNames = town.names, theirNames = names(h), ship = Stores.fleets[h] || Stores.fleets.round;
    // a rival town: the first three buildings, and the other two as luck has it
    var lv = [1, 1, 1, Math.random() < 0.6 ? 1 : 0, Math.random() < 0.45 ? 1 : 0];
    // as strong as the player's own town, give or take: a rival is a match, not a wall
    var hp = Math.round(town.health * (0.82 + Math.random() * 0.16));
    var guard = Math.max(4, town.guard + Math.round(Math.random() * 2 - 1));
    var stock = [8 + Math.round(Math.random() * 9), 6 + Math.round(Math.random() * 8), 5 + Math.round(Math.random() * 7)];
    st = S.create({
      mine: { hull: hull, name: town.title, names: mineNames, levels: town.levels, plots: plotsOf(hull), hp: town.health, guard: town.guard },
      theirs: { hull: h, name: ship[0], names: theirNames, levels: lv, plots: plotsOf(h), hp: hp, guard: guard, stock: stock, auto: true, skill: 0.88 }
    });
    foe = { hull: h, name: ship[0], flies: flies };
    phase = 'coming';
    askedAt = 0;
    sendPlots();
    buildFoe();
    buildWard();
    stage.classList.add('siege');
    bar.hidden = foeBox.hidden = ward.hidden = false;
    $('.mine .who').textContent = town.title;
    $('.theirs .who').textContent = foe.name;
    show('warn', 'A rival city', foe.name, 'It is coming for your city. Meet it, or keep away.', 4200);
    if (!taught.hold) hint('hold', say('Space holds the battle: everything stops while you think.',
                                       'The pause button holds the battle: everything stops while you think.'), 7);
  }

  function sendPlots() {
    [st.mine, st.theirs].forEach(function (s, side) {
      var list = s.b.map(function (x) {
        return x.stands ? (x.x / 1024).toFixed(3) + ',' + (x.y / 1024).toFixed(3) : '-';
      }).join(';');
      siege('plots:' + side + ':' + list);
    });
  }

  function gone() {
    rivalAt = null;
    if (phase === 'coming' || phase === 'battle') end('quiet');
    if (phase === 'after' || phase === 'asked') {
      if (st && quiet(st.mine)) finish();
      else if (phase === 'asked') phase = 'idle';
    }
  }

  // ------------------------------------------------------------------------------------------------ orders
  function aim(i) {
    if (!st || phase === 'idle') return;
    var x = st.theirs.b[i];
    if (!x || !x.stands) return;
    st.mine.aim = i;
    learn('aim');
    if (hintId === 'aim') hint('', '');
    try { if (window.inkSound && window.inkSound.cue) window.inkSound.cue('work'); } catch (e) { /* no sound */ }
    drawMarks();
  }
  function crew(i) {
    if (!st) return false;
    var x = st.mine.b[i];
    if (x && x.stands && !x.fire && x.integrity >= 100) {
      note('The ' + x.name + ' is neither burning nor hurt: no crew is needed there.');
      return false;
    }
    var ok = S.send(st.mine, i);
    if (ok) {
      learn('crew');
      if (hintId === 'crew') hint('', '');
      try { if (window.inkSound && window.inkSound.cue) window.inkSound.cue('work'); } catch (e) { /* no sound */ }
    } else {
      try { if (window.inkSound && window.inkSound.cue) window.inkSound.cue('want'); } catch (e) { /* no sound */ }
      note(S.crewsOut(st.mine) >= S.crewsOf(st.mine) ? 'Every crew is busy where it is needed more.' : 'Three crews at most to one building.');
    }
    drawWard();
    return ok;
  }
  function uncrew(i) {
    if (st && S.recall(st.mine, i)) drawWard();
  }
  // Holding is the game's pause (helm.js), the same in a battle as out of one; this asks it, and shows it.
  function setHold(on) {
    if (window.valleyPause) { window.valleyPause.set(on); return; }
    if (phase !== 'battle' && on) return;
    if (held === on) return;
    held = on;
    learn('hold');
    if (hintId === 'hold') hint('', '');
    siege('hold:' + (on ? 1 : 0));
    heldBox.hidden = !on;
    stage.classList.toggle('siege-held', on);
    bar.querySelector('.hold').innerHTML = svg(on ? 'go' : 'hold');
    bar.querySelector('.hold').classList.toggle('on', on);
  }
  bar.querySelector('.hold').addEventListener('click', function () { setHold(!held); });
  // Space (and P) are the game's pause, in helm.js: a battle shows it on its own button.
  function showHold(on) {
    held = on;
    bar.querySelector('.hold').innerHTML = svg(on ? 'go' : 'hold');
    bar.querySelector('.hold').classList.toggle('on', on);
    if (on) { learn('hold'); if (hintId === 'hold') hint('', ''); }
  }

  // ------------------------------------------------------------------------------------------------ the spyglass
  var foeImg = null, worksImg = null;
  function buildFoe() {
    foeImg = new Image();
    foeImg.src = 'StreamingAssets/Towns/' + foe.hull + '.jpg';
    if (st.theirs.b[3].stands || st.theirs.b[4].stands) {
      worksImg = worksImg || new Image();
      if (!worksImg.src) worksImg.src = 'works.webp';
    }
    foeMarks.replaceChildren();
    var plots = plotsOf(foe.hull);
    st.theirs.b.forEach(function (x, i) {
      if (!x.stands) return;
      var p = plots[i], role = S.ROLES[i];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'spot';
      b.style.left = (p[0] / 10.24) + '%';
      b.style.top = (p[1] / 10.24) + '%';
      b.innerHTML = '<span class="ring"></span><span class="badge">' + svg(role.id) + '</span><span class="flames"></span>';
      b.setAttribute('aria-label', 'Aim at ' + x.name + ', ' + role.name);
      b.dataset.tip = tip(x.name + ' · ' + role.name, '', role.foe + ' Click to aim your volley here.');
      b.addEventListener('click', function () { aim(i); });
      foeMarks.appendChild(b);
      x.mark = b;
    });
  }

  // ------------------------------------------------------------------------------------------------ your town
  function buildWard() {
    var rows = ward.querySelector('.rows');
    rows.replaceChildren();
    st.mine.b.forEach(function (x, i) {
      var role = S.ROLES[i];
      var row = document.createElement('button');
      row.type = 'button';
      row.className = 'row' + (x.stands ? '' : ' none');
      row.innerHTML = '<span class="badge">' + svg(role.id) + '</span>' +
        '<span class="what"><b>' + esc(x.name) + '</b><small>' + role.name + (x.stands ? '' : ' · not built') + '</small></span>' +
        '<span class="state"><span class="bar"><i></i></span><span class="fires"></span><span class="pips"></span></span>' +
        '<span class="target" title="">' + svg('aim') + '</span>';
      row.dataset.tip = x.stands ? tip(x.name + ' · ' + role.name, '', role.line + ' Click to send a fire crew; right-click to call one back.')
                                 : tip(x.name, '', 'Not built, so it can be neither hit nor used.');
      row.addEventListener('click', function () { if (x.stands) crew(i); });
      row.addEventListener('contextmenu', function (e) { e.preventDefault(); uncrew(i); });
      rows.appendChild(row);
      x.row = row;
    });
    // the same five over the town's window
    townMarks.replaceChildren();
    var plots = plotsOf(hull);
    st.mine.b.forEach(function (x, i) {
      if (!x.stands) return;
      var p = plots[i];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'spot';
      b.style.left = (p[0] / 10.24) + '%';
      b.style.top = (p[1] / 10.24) + '%';
      b.style.width = Math.max(9, p[2] / 10.24 * 0.8) + '%';
      b.style.height = Math.max(9, p[3] / 10.24 * 0.8) + '%';
      b.innerHTML = '<span class="badge">' + svg(S.ROLES[i].id) + '<em></em></span>';
      b.setAttribute('aria-label', 'Send a fire crew to ' + x.name);
      b.dataset.tip = tip(x.name, '', 'Click to send a fire crew here; right-click to call one back.');
      b.addEventListener('click', function () { crew(i); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); uncrew(i); });
      townMarks.appendChild(b);
      x.spot = b;
    });
  }

  var lastWard = '';
  function drawWard() {
    if (!st) return;
    var s = st.mine, foeAim = st.theirs.aim;
    var key = s.b.map(function (x) { return [Math.ceil(x.integrity / 5), x.fire, x.crews, foeAim === x.i ? 1 : 0].join(','); }).join('/') +
              '/' + S.crewsOf(s) + '/' + S.crewsOut(s);
    if (key === lastWard) return;
    lastWard = key;
    var free = S.crewsOf(s) - S.crewsOut(s);
    var pips = '';
    for (var k = 0; k < S.crewsOf(s); k++) pips += '<i class="' + (k < free ? 'free' : 'out') + '">' + svg('crews') + '</i>';
    ward.querySelector('.crews').innerHTML = '<span>Fire crews</span>' + pips;
    s.b.forEach(function (x) {
      if (!x.row) return;
      var row = x.row;
      row.classList.toggle('burning', x.fire > 0);
      row.classList.toggle('wrecked', x.stands && x.integrity <= 0);
      row.classList.toggle('aimed', foeAim === x.i && x.stands);
      row.querySelector('.bar i').style.width = x.integrity + '%';
      row.querySelector('.bar').className = 'bar' + (x.integrity < 34 ? ' low' : x.integrity < 67 ? ' mid' : '');
      var f = '';
      for (var n = 0; n < x.fire; n++) f += svg('fire', 'flame');
      row.querySelector('.fires').innerHTML = f;
      var c = '';
      for (var m = 0; m < x.crews; m++) c += '<i></i>';
      row.querySelector('.pips').innerHTML = c;
      if (x.spot) {
        x.spot.classList.toggle('burning', x.fire > 0);
        x.spot.classList.toggle('aimed', foeAim === x.i);
        x.spot.querySelector('em').textContent = x.crews ? '×' + x.crews : '';
      }
    });
  }

  function drawMarks() {
    if (!st) return;
    st.theirs.b.forEach(function (x, i) {
      if (!x.mark) return;
      x.mark.classList.toggle('aimed', st.mine.aim === i);
      x.mark.classList.toggle('wrecked', x.integrity <= 0);
      x.mark.querySelector('.ring').style.setProperty('--left', x.integrity + '%');
      var f = '';
      for (var n = 0; n < x.fire; n++) f += svg('fire', 'flame');
      x.mark.querySelector('.flames').innerHTML = f;
    });
    var a = st.mine.aim >= 0 ? st.theirs.b[st.mine.aim] : null;
    foeBox.querySelector('.aim').innerHTML = a ? 'Your volley aims at <b>' + esc(a.name) + '</b> · ' + S.ROLES[a.i].name.toLowerCase()
      : 'Choose a building to aim at.';
  }

  // ------------------------------------------------------------------------------------------------ the fight
  function begin() {
    phase = 'battle';
    st.clock = S.ROUND + 2;          // a little longer before the first volley, to read the field and aim
    siege('mode:fight');
    show('warn', 'Battle', (st.mine.name || 'Your city') + ' against ' + foe.name, 'Aim, steer, and keep your town from burning.', 3000);
    if (!taught.aim) hint('aim', say('Click one of their buildings in the spyglass to aim your volley.',
                                     'Tap one of their buildings in the spyglass to aim your volley.'), 0);
  }

  function volley() {
    var d = rivalAt ? rivalAt.dist : Infinity;
    var near = d <= S.REACH;
    if (!near) note('Out of reach: no volley. Close in to fire.');
    var shots = [];
    if (near) S.volley(st, st.mine, st.theirs).forEach(function (s) { shots.push({ side: 0, s: s }); });
    if (near && rivalAt && rivalAt.mood === 2) S.volley(st, st.theirs, st.mine).forEach(function (s) { shots.push({ side: 1, s: s }); });
    // the two cities' shots are let go one after another, not all at once: a quarter of a second apart
    var mineN = 0, theirN = 0;
    shots.forEach(function (one) {
      var k = one.side ? theirN++ : mineN++;
      salvo.push({ at: st.time + k * 0.24 + (one.side ? 0.12 : 0), side: one.side, at_: one.s.at, accuracy: one.s.accuracy });
    });
  }

  function release() {
    for (var k = salvo.length - 1; k >= 0; k--) {
      var s = salvo[k];
      if (s.at > st.time) continue;
      salvo.splice(k, 1);
      var id = shotId++;
      inFlight[id] = { side: s.side, i: s.at_ };
      siege('fire:' + s.side + ':' + s.at_ + ':' + s.accuracy + ':' + id);
    }
  }

  function landed(id, hit, x, y) {
    var shot = inFlight[id];
    if (!shot || !st) return;
    delete inFlight[id];
    var target = shot.side === 0 ? st.theirs : st.mine;
    if (hit < 0) { number('miss', x, y, 'miss'); return; }
    var r = S.hit(st, target, hit);
    if (!r) return;
    number('\u2212' + r.hull, x, y, shot.side === 1 ? 'hurt' : 'dealt');
    if (r.lit) number(r.fire > 1 ? 'ablaze' : 'fire', x + 22, y - 26, 'small');
    if (r.wrecked) number('wrecked', x - 24, y - 44, 'small');
    if (shot.side === 1 && phase === 'battle') {
      if (!taught.crew && target.b[hit].fire)
        hint('crew', say('Fire! Click the burning building in your list, or in your town (T), to send a crew.',
                         'Fire! Tap the burning building in your list, or in your town, to send a crew.'), 0);
      else if (!taught.move && r) hint('move', 'Keep moving: shells fall where your city was.', 7, 'move');
    }
    drawWard();
    drawMarks();
  }

  function end(how) {
    if (phase !== 'battle' && phase !== 'coming') return;
    var was = phase;
    phase = 'after';
    outcomeAt = st ? st.time : 0;
    setHold(false);
    salvo = [];
    if (how === 'won') {
      var load = S.spoils(st);
      siege('mode:beaten');
      var beaten = st;
      setTimeout(function () { if (st === beaten) siege('mode:leave'); }, 5000);
      var line = load.map(function (n, i) { return n ? '<i>+' + n + ' ' + Stores.goods[i] + '</i>' : ''; }).join('') + '<i>Guard +1</i>';
      show('won', 'Their colours are struck', foe.name + ' is beaten', line, 6500);
      try { if (atlas && atlas.gain) atlas.gain(load, 1, 0); } catch (e) { /* the purse is not there */ }
    } else if (how === 'lost') {
      var town = atlas && atlas.town;
      var loss = st ? S.losses(st, town ? town.stock : [0, 0, 0]) : [0, 0, 0];
      siege('mode:leave');
      var took = loss.map(function (n, i) { return n ? '<i class="lost">\u2212' + n + ' ' + Stores.goods[i] + '</i>' : ''; }).join('');
      show('lost', 'Your city is beaten', foe.name + ' takes its share', took || 'It finds nothing worth taking.', 6500);
      try { if (atlas && atlas.lose) atlas.lose(loss); } catch (e) { /* the purse is not there */ }
    } else if (how === 'escaped') {
      siege('mode:leave');
      show('chase', 'Out of reach', 'You got away', foe.name + ' turns back.', 4200);
    } else if (how === 'fled') {
      siege('mode:leave');
      show('chase', 'Out of reach', foe.name + ' got away', 'It limps off with its stores.', 4200);
    } else if (how === 'lost-trail') {
      siege('mode:leave');
      show('chase', 'Out of sight', foe.name + ' has lost your trail', 'It turns away.', 4200);
    } else siege('mode:leave');
    if (st) S.tend(st.mine);
    var told = { won: foe.name + ' was beaten: its stores came aboard.', lost: 'Beaten by ' + foe.name + ': it took a share of your goods.',
                 escaped: 'You got away from ' + foe.name + '.', fled: foe.name + ' got away.', 'lost-trail': foe.name + ' lost your trail.' }[how];
    try { if (told && window.valleyJournal) window.valleyJournal.add('battle', told); } catch (e) { /* no journal */ }
    nextRival = journeySeconds + AFTER[0] + Math.random() * (AFTER[1] - AFTER[0]);
    hint('', '');
  }

  // The battle is over and the town has put out its fires and mended: everything is put away.
  function quiet(s) { return s.b.every(function (x) { return !x.stands || (!x.fire && x.integrity >= 100); }); }
  function finish() {
    phase = 'idle';
    hint('', '');
    st = null; foe = null;
    siege('clear');
    stage.classList.remove('siege', 'siege-held');
    [bar, foeBox, ward, tagBox, arrow, heldBox, townBox].forEach(function (el) { el.hidden = true; });
  }

  // ------------------------------------------------------------------------------------------------ words
  var bannerTimer = 0, bannerLeaving = 0;
  function show(kind, small, big, line, ms) {
    clearTimeout(bannerTimer); clearTimeout(bannerLeaving);
    banner.className = kind;
    banner.children[0].textContent = small;
    banner.children[1].textContent = big;
    banner.children[2].innerHTML = line;
    banner.hidden = false;
    banner.style.animation = 'none'; void banner.offsetWidth; banner.style.animation = '';
    bannerTimer = setTimeout(function () {
      banner.classList.add('leaving');
      bannerLeaving = setTimeout(function () { banner.hidden = true; }, 420);
    }, ms);
  }
  // A short line for a player in their first battles, at the foot of the top bar. id: what it teaches, which
  // once learnt is not taught again. seconds: how long it stands (0: until it is done).
  function hint(id, text, seconds, learnt) {
    if (id && taught[learnt || id] && id !== 'busy') return;
    hintId = id;
    hintBox.textContent = text;
    hintBox.hidden = !text;
    hintUntil = seconds ? performance.now() + seconds * 1000 : 0;
    if (learnt && text) learn(learnt);
  }
  var noteTimer = 0;
  function note(text) {
    var p = ward.querySelector('.note');
    p.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { p.textContent = ''; }, 3200);
  }
  // A number where a shell landed, in stage pixels.
  function number(text, x, y, kind) {
    if (!view) return;
    var n = document.createElement('i');
    n.className = 'siege-hit ' + (kind || '');
    n.textContent = text;
    n.style.left = (0.5 + (x - view.x) / view.w) * 100 + '%';
    n.style.top = (0.5 + (y - view.y) / view.h) * 100 + '%';
    n.setAttribute('aria-hidden', 'true');
    box.appendChild(n);
    setTimeout(function () { n.remove(); }, 1300);
  }

  // ------------------------------------------------------------------------------------------------ fire, drawn
  // Small pictures made once, then stamped: a tongue of flame, a glow, a puff (smoke and steam), a spark, a drop.
  function picture(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  function soft(rgb, middle) {
    return picture(64, 64, function (g, w) {
      var r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      r.addColorStop(0, 'rgba(' + rgb + ',1)');
      r.addColorStop(middle, 'rgba(' + rgb + ',.45)');
      r.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    });
  }
  var ART = {
    flame: picture(48, 96, function (g, w, h) {
      g.translate(w / 2, h * 0.66);
      g.scale(1, 1.9);
      var r = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      r.addColorStop(0, 'rgba(255,250,214,1)');
      r.addColorStop(0.24, 'rgba(255,208,96,1)');
      r.addColorStop(0.52, 'rgba(244,104,26,.92)');
      r.addColorStop(0.8, 'rgba(168,32,10,.55)');
      r.addColorStop(1, 'rgba(120,20,6,0)');
      g.fillStyle = r;
      g.beginPath(); g.arc(0, 0, w / 2, 0, Math.PI * 2); g.fill();
    }),
    glow: soft('255,150,60', 0.4),
    smoke: soft('44,36,32', 0.55),
    ash: soft('120,112,104', 0.55),
    steam: soft('250,250,246', 0.5),
    spark: soft('255,230,170', 0.3),
    drop: soft('210,236,255', 0.35),
    flash: soft('255,244,214', 0.25)
  };
  // Tongues of flame: a point at the top, a round foot, yellow-white low down and red at the tip. Three
  // shapes, so that a fire is never the same flame twice.
  function tongue(lean) {
    return picture(64, 128, function (g) {
      g.shadowColor = 'rgba(255,120,30,.8)';
      g.shadowBlur = 7;
      g.beginPath();
      g.moveTo(32 + lean, 6);
      g.bezierCurveTo(44 + lean * 0.4, 36, 58, 70, 50, 104);
      g.quadraticCurveTo(32, 126, 14, 104);
      g.bezierCurveTo(6, 70, 20 + lean * 0.4, 36, 32 + lean, 6);
      var r = g.createLinearGradient(0, 122, 0, 6);
      r.addColorStop(0, 'rgba(255,246,200,1)');
      r.addColorStop(0.3, 'rgba(255,196,80,1)');
      r.addColorStop(0.62, 'rgba(240,100,24,.9)');
      r.addColorStop(1, 'rgba(150,26,8,0)');
      g.fillStyle = r;
      g.fill();
    });
  }
  ART.tongue0 = tongue(-7); ART.tongue1 = tongue(0); ART.tongue2 = tongue(8);
  var LIGHT = { flame: 1, glow: 1, spark: 1, flash: 1, tongue0: 1, tongue1: 1, tongue2: 1 };

  // A painter of fire over a 1024-square town painting, on two canvases laid one on the other: smoke, soot,
  // water and the rival's mark on the lower (drawn as ink is); flames, glow and sparks on the upper, where they
  // add up as light does among themselves (a hot core where tongues overlap), over the painting as paint.
  function Painter(smoke, light) {
    this.smoke = smoke; this.light = light;
    this.g = smoke.getContext('2d');
    this.l = light.getContext('2d');
    this.motes = [];
    this.clocks = {};
  }
  Painter.prototype.size = function () {
    var r = this.smoke.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    [this.smoke, this.light].forEach(function (c) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } });
    return w / 1024;
  };
  Painter.prototype.add = function (m) { if (this.motes.length < 700) this.motes.push(m); };
  Painter.prototype.every = function (key, rate, dt) {
    var c = (this.clocks[key] || 0) + dt * rate, n = Math.floor(c);
    this.clocks[key] = c - n;
    return Math.min(n, 6);
  };
  // What each building looks like this frame: its fire, smoke, water and soot. s: the side; plots: the town's
  // plots; foeAim: the building the rival aims at, drawn only when mine is true.
  Painter.prototype.paint = function (s, plots, dt, foeAim, mine) {
    var k = this.size(), g = this.g, l = this.l, self = this, now = performance.now() / 1000;
    g.clearRect(0, 0, this.smoke.width, this.smoke.height);
    l.clearRect(0, 0, this.light.width, this.light.height);
    // flames add up where they overlap, to a hot yellow core with red at the edges
    l.globalCompositeOperation = 'lighter';
    // soot on what has been hit, and the glow of what burns, under everything that moves
    s.b.forEach(function (x, i) {
      if (!x.stands || !plots[i]) return;
      var p = plots[i], bx = p[0], by = p[1], bw = p[2], bh = p[3];
      var harm = 1 - x.integrity / 100;
      if (harm > 0.04) {
        g.globalAlpha = Math.min(0.78, 0.18 + harm * 0.6 + (x.integrity <= 0 ? 0.12 : 0));
        var w = bw * 0.66, h = bh * 0.52;
        g.drawImage(ART.smoke, (bx - w / 2) * k, (by - h * 0.55) * k, w * k, h * k);
      }
      if (x.fire > 0) {
        var flicker = 0.78 + 0.22 * Math.sin(now * 13 + i * 2.1) * Math.sin(now * 7.3 + i);
        l.globalAlpha = Math.min(1, (0.3 + 0.16 * x.fire) * flicker);
        var gw = bw * (0.6 + 0.2 * x.fire);
        l.drawImage(ART.glow, (bx - gw / 2) * k, (by - gw * 0.52) * k, gw * k, gw * k);
      }
      if (x.flash > 0) {
        l.globalAlpha = x.flash;
        var fw = bw * (1.4 - 0.6 * x.flash);
        l.drawImage(ART.flash, (bx - fw / 2) * k, (by - fw / 2) * k, fw * k, fw * k);
      }
    });
    // new motes
    if (dt > 0) s.b.forEach(function (x, i) {
      if (!x.stands || !plots[i]) return;
      var p = plots[i], bx = p[0], by = p[1], bw = p[2], bh = p[3], f = x.fire, n;
      var size = Math.max(0.55, bw / 190);
      if (f > 0) {
        for (n = self.every('f' + i, 22 + 16 * f, dt); n > 0; n--) {
          var spread = bw * 0.3 * (0.55 + 0.2 * f);
          self.add({ art: 'tongue' + (n % 3), x: bx + (Math.random() * 2 - 1) * spread, y: by + bh * 0.06 + (Math.random() * 2 - 1) * bh * 0.1,
                     vx: -6 + Math.random() * 12, vy: -(30 + 16 * f) * (0.8 + Math.random() * 0.4), ax: -8, ay: -26,
                     life: 0.38 + Math.random() * 0.3, s0: (46 + 20 * f) * size, s1: (14 + 4 * f) * size, a0: 0.95, a1: 0.15, age: 0 });
        }
        for (n = self.every('s' + i, 4 + 3 * f, dt); n > 0; n--) {
          self.add({ art: 'smoke', x: bx + (Math.random() * 2 - 1) * bw * 0.18, y: by - bh * 0.28 - Math.random() * bh * 0.1,
                     vx: -14 - Math.random() * 10, vy: -(24 + 8 * f), ax: -5, ay: -2,
                     life: 3 + Math.random() * 1.6, s0: 38 * size, s1: (130 + 35 * f) * size, a0: 0.68 + 0.1 * f, a1: 0, age: 0 });
        }
        for (n = self.every('e' + i, 5 * f, dt); n > 0; n--) {
          self.add({ art: 'spark', x: bx + (Math.random() * 2 - 1) * bw * 0.2, y: by - bh * 0.1,
                     vx: -30 + Math.random() * 50, vy: -(60 + Math.random() * 70), ax: -10, ay: 20,
                     life: 0.9 + Math.random() * 0.8, s0: 7 * size, s1: 3 * size, a0: 1, a1: 0, age: 0 });
        }
      } else if (x.integrity < 70) {
        for (n = self.every('a' + i, 0.6 + 1.4 * (1 - x.integrity / 100), dt); n > 0; n--)
          self.add({ art: 'ash', x: bx + (Math.random() * 2 - 1) * bw * 0.12, y: by - bh * 0.18,
                     vx: -10 - Math.random() * 6, vy: -22, ax: -3, ay: -1, life: 2.6 + Math.random(), s0: 18 * size, s1: 70 * size,
                     a0: 0.45, a1: 0, age: 0 });
      }
      if (x.crews > 0 && (f > 0 || x.integrity < 100)) {
        // water thrown from the street on to the fire, and steam where it meets it
        for (n = self.every('w' + i, 9 * x.crews, dt); n > 0; n--) {
          var from = { x: bx + (n % 2 ? 1 : -1) * bw * (0.42 + Math.random() * 0.12), y: by + bh * 0.4 };
          var to = { x: bx + (Math.random() * 2 - 1) * bw * 0.15, y: by - bh * 0.08 };
          var t = 0.55, grav = 700;
          self.add({ art: 'drop', x: from.x, y: from.y, vx: (to.x - from.x) / t, vy: (to.y - from.y) / t - grav * t / 2, ax: 0, ay: grav,
                     life: t, s0: 9 * size, s1: 6 * size, a0: 0.95, a1: 0.5, age: 0 });
        }
        if (f > 0)
          for (n = self.every('v' + i, 4 * x.crews, dt); n > 0; n--)
            self.add({ art: 'steam', x: bx + (Math.random() * 2 - 1) * bw * 0.18, y: by - bh * 0.12,
                       vx: -8 + Math.random() * 16, vy: -50 - Math.random() * 30, ax: -6, ay: 6,
                       life: 1.1 + Math.random() * 0.8, s0: 26 * size, s1: 90 * size, a0: 0.75, a1: 0, age: 0 });
      }
    });
    // move, and draw each on its own canvas
    var keep = [];
    this.motes.forEach(function (m) {
      m.age += dt;
      if (m.age >= m.life) return;
      m.vx += m.ax * dt; m.vy += m.ay * dt;
      m.x += m.vx * dt; m.y += m.vy * dt;
      keep.push(m);
    });
    this.motes = keep;
    this.motes.forEach(function (m) {
      var q = m.age / m.life, e = 1 - (1 - q) * (1 - q);
      var size = (m.s0 + (m.s1 - m.s0) * e) * k;
      var alpha = (m.a0 + (m.a1 - m.a0) * q) * Math.min(1, q * 8);
      if (alpha <= 0.01 || size < 0.5) return;
      var c = LIGHT[m.art] ? l : g, flame = m.art.charAt(0) === 't';
      c.globalAlpha = alpha;
      var w = size, h = size;
      if (flame) { w = size * 0.5; h = size; }
      c.drawImage(ART[m.art], m.x * k - w / 2, m.y * k - h * (flame ? 0.85 : 0.5), w, h);
    });
    // the rival's mark on the building it aims at: a red ring that turns, and draws in as its volley comes
    if (mine && foeAim >= 0 && s.b[foeAim] && s.b[foeAim].stands && plots[foeAim]) {
      var p = plots[foeAim], r = Math.max(p[2], p[3]) * 0.36 * k, cx = p[0] * k, cy = p[1] * k;
      var near = st && phase === 'battle' ? 1 - st.clock / S.ROUND : 0;
      r *= 1.25 - 0.25 * near;
      g.globalAlpha = 0.55 + 0.4 * near;
      g.lineWidth = Math.max(2, 5 * k);
      g.strokeStyle = '#ff5a34';
      g.setLineDash([r * 0.5, r * 0.28]);
      g.lineDashOffset = -now * r * 1.6;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
      g.beginPath();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        g.moveTo(cx + d[0] * r * 0.7, cy + d[1] * r * 0.7);
        g.lineTo(cx + d[0] * r * 1.25, cy + d[1] * r * 1.25);
      });
      g.stroke();
    }
    g.globalAlpha = l.globalAlpha = 1;
    l.globalCompositeOperation = 'source-over';
  };

  var foePainter = new Painter(foeBox.querySelector('canvas.smoke'), foeBox.querySelector('canvas.light'));
  var townPainter = new Painter(townBox.querySelector('canvas.smoke'), townBox.querySelector('canvas.light'));

  // The rival's town in the spyglass: its painting with the two buildings it has added, drawn once for each
  // size of the glass, under its fires.
  var foeBack = foeBox.querySelector('canvas.back'), foeBackFor = '';
  function paintFoe(dt) {
    if (!st || !foeImg || !foeImg.complete || !foeImg.naturalWidth) return;
    var k = foePainter.size(), W = foePainter.smoke.width;
    var stamp = foe.hull + '/' + W + '/' + (worksImg && worksImg.complete ? 1 : 0);
    if (stamp !== foeBackFor) {
      foeBack.width = foeBack.height = W;
      var g = foeBack.getContext('2d');
      g.clearRect(0, 0, W, W);
      g.drawImage(foeImg, 0, 0, W, W);
      var plots = plotsOf(foe.hull);
      if (worksImg && worksImg.complete && worksImg.naturalWidth)
        [3, 4].forEach(function (i) {
          var p = plots[i];
          if (!st.theirs.b[i].stands || !p || p.length < 8) return;
          g.drawImage(worksImg, p[4], p[5], p[6], p[7], (p[0] - p[2] / 2) * k, (p[1] - p[3] / 2) * k, p[2] * k, p[3] * k);
        });
      foeBackFor = stamp;
    }
    foePainter.paint(st.theirs, plotsOf(foe.hull), dt, -1, false);
  }

  // ------------------------------------------------------------------------------------------------ every frame
  function tick(now) {
    requestAnimationFrame(tick);
    var real = lastTick ? Math.min(0.1, (now - lastTick) / 1000) : 0;
    lastTick = now;
    menuOpen = document.body.classList.contains('choosing');
    var running = !!(atlas && atlas.active) && !menuOpen && !document.hidden;
    if (running) journeySeconds += real;
    flush();
    if (!running) return;
    if (hintUntil && now > hintUntil) hint('', '');

    // a rival is due
    if (phase === 'idle' && journeySeconds >= nextRival) {
      var teaching = window.lesson && window.lesson.on, rivals = true;
      try { rivals = localStorage.getItem('inkvalley.rivals') !== 'off'; } catch (e) { /* on */ }
      if (!rivals && !asked) nextRival = journeySeconds + 30;                     // the player has asked for none (helm.js)
      else if (teaching && !asked && journeySeconds < FIRST + 240) nextRival = journeySeconds + 20;
      else {
        siege('spawn:' + (askedFor || 'any') + (comeNear ? ':near' : ''));
        phase = 'asked';
        askedAt = journeySeconds;
      }
    }
    if (phase === 'asked' && journeySeconds - askedAt > 4) { phase = 'idle'; nextRival = journeySeconds + 25; }
    if (!st) return;

    if (window.valleyPause && window.valleyPause.on !== held) showHold(window.valleyPause.on);
    var dt = held ? 0 : real;
    st.weather = window.valleyWeather ? { wet: window.valleyWeather.wet, wind: window.valleyWeather.wind } : null;
    var d = rivalAt ? rivalAt.dist : Infinity;
    if (phase === 'coming') {
      if (d <= S.REACH) begin();
      else if (d > 1500) { lostFor += dt; if (lostFor > 18) end('lost-trail'); }
      else lostFor = 0;
    }
    var fighting = phase === 'battle';
    var events = S.step(st, dt, fighting);
    if (phase === 'battle') {
      S.watch(st, st.mine, dt);
      thinkIn -= dt;
      if (thinkIn <= 0) { thinkIn = 1.5; S.think(st, st.theirs, st.mine); }
      events.forEach(function (e) { if (e.what === 'volley') volley(); });
      release();
      // running: from a city beaten nearly flat
      if (!spared && st.theirs.hp < st.theirs.max * 0.22 && st.theirs.hp > 0) {
        spared = true;
        siege('mode:flee');
        show('chase', 'It turns to run', foe.name, 'Catch it before it is out of reach, or let it go.', 3400);
      }
      // out of reach for ten seconds: the battle is broken off (a city that outruns its rival gets away)
      if (d > S.REACH + 40) awayFor += dt; else awayFor = 0;
      var o = S.outcome(st);
      if (o) end(o);
      else if (awayFor > 10) end(spared ? 'fled' : 'escaped');
    } else if (phase === 'after') {
      S.tend(st.mine);
      if (quiet(st.mine) && !rivalAt) finish();
    }
    events.forEach(function (e) {
      if (e.what === 'spread' && e.who === 0) note('The fire has spread to the ' + st.mine.b[e.i].name + '.');
      if (e.what === 'wrecked' && e.who === 0) note('The ' + st.mine.b[e.i].name + ' is wrecked: it does nothing until it is mended.');
    });
    if (!st) return;
    tell();
    drawBar(d);
    drawWard();
    drawMarks();
    placeThings();
    if (!foeBox.hidden && !inTown) paintFoe(dt);
    if (inTown && medal) {
      placeTownBox();
      townBox.hidden = false;
      townPainter.paint(st.mine, plotsOf(hull), dt, phase === 'battle' ? st.theirs.aim : -1, true);
    } else townBox.hidden = true;
  }
  requestAnimationFrame(tick);

  // The rival on the chart (the Mac's minimap, atlas.js): a red mark that beats, in the chart's own pixels. The chart
  // is made again at each journey's start, and the mark with it.
  function chartMark() {
    var chartSvg = document.querySelector('#chart svg');
    if (!chartSvg) return;
    var g = chartSvg.querySelector('#chart-rival');
    var show = rivalAt && st && phase !== 'idle' && !(window.valleyWeather && window.valleyWeather.misty && rivalAt.dist > 560);
    if (!show) { if (g) g.remove(); return; }
    if (!g) {
      g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.id = 'chart-rival';
      g.innerHTML = '<circle class="pulse" r="100"><animate attributeName="r" values="100;380" dur="1.2s" repeatCount="indefinite"/>' +
        '<animate attributeName="opacity" values=".95;0" dur="1.2s" repeatCount="indefinite"/></circle><path d="M0-120 100 0 0 120-100 0Z"/>';
      chartSvg.appendChild(g);
    }
    var unit = window.valleyAtlas.chartUnit || 1;
    g.setAttribute('transform', 'translate(' + Math.round((rivalAt.x - west) / unit) + ' ' + Math.round(rivalAt.y / unit) + ')');
  }

  // What the game must hear: fire and hurt, for the fires on the map, and how fast each city can go.
  function tell() {
    [st.mine, st.theirs].forEach(function (s, side) {
      s.b.forEach(function (x, i) {
        if (!x.stands) return;
        var harm = Math.round((100 - x.integrity) / 10) * 10;
        var key = side + '/' + i;
        var now = x.fire + ':' + harm;
        if (sentBurn[key] === now) return;
        sentBurn[key] = now;
        siege('burn:' + side + ':' + i + ':' + x.fire + ':' + harm);
      });
      var drive = s.b[1];
      var pace = drive.stands ? (0.45 + 0.55 * drive.integrity / 100).toFixed(2) : '1.00';
      if (sentPace[side] !== pace) { sentPace[side] = pace; siege('pace:' + side + ':' + pace); }
    });
  }

  function drawBar(d) {
    [st.mine, st.theirs].forEach(function (s, side) {
      var el = bar.querySelector(side ? '.theirs' : '.mine');
      var hp = Math.max(0, Math.ceil(s.hp)) + ' / ' + s.max;
      if (hpShown[side] === hp) return;
      hpShown[side] = hp;
      el.querySelector('.hull i').style.width = (100 * s.hp / s.max) + '%';
      el.querySelector('.hull em').textContent = hp;
      el.classList.toggle('low', s.hp < s.max * 0.3);
    });
    var clock = bar.querySelector('.clock');
    if (phase === 'battle') {
      var left = Math.max(0, st.clock);
      clock.querySelector('.secs').textContent = Math.ceil(left);
      clock.querySelector('.fill').style.strokeDashoffset = (100.5 * left / S.ROUND).toFixed(1);
      clock.classList.toggle('soon', left < 1.5);
      clock.classList.remove('idle');
    } else {
      clock.querySelector('.secs').textContent = '';
      clock.classList.add('idle');
    }
    var range = bar.querySelector('.range');
    var word = !isFinite(d) ? '' : d <= 300 ? 'close: most shells land' : d <= 520 ? 'fair range' : d <= S.REACH ? 'long: few shells land' : 'out of reach';
    var text = phase === 'coming' ? 'Coming: ' + Math.round(d) + ' paces' : phase === 'battle' ? 'Range ' + Math.round(d) + ' · ' + word
             : phase === 'after' ? 'The fight is over' : '';
    if (range.textContent !== text) range.textContent = text;
    range.className = 'range' + (phase === 'battle' && d > S.REACH ? ' far' : phase === 'battle' && d <= 300 ? ' near' : '');
  }

  // Where the top bar is, in parts of the stage, for the rival's name to keep out from under it: on an upright phone
  // the bar is as wide as the screen and a good way down it. (Measured twice a second: it moves only with the window.)
  var barAt = null, barSeen = -1e9;
  function barBox() {
    var now = performance.now();
    if (now - barSeen < 500) return barAt;
    barSeen = now;
    var b = bar.getBoundingClientRect(), s = bar.parentNode.getBoundingClientRect(), wide = tagBox.offsetWidth || 90, tall = tagBox.offsetHeight || 34;
    barAt = !b.height || !s.width ? null
      : { left: (b.left - s.left - wide / 2) / s.width, right: (b.right - s.left + wide / 2) / s.width, foot: (b.bottom - s.top + tall + 5) / s.height };
    return barAt;
  }

  // The rival's name over it on the map, or an arrow at the edge while it is out of sight. The panels' places
  // in and out of the town's window.
  function placeThings() {
    var inside = inTown;
    ward.classList.toggle('in-town', inside);
    if (inside && medal && view) ward.classList.toggle('right', medal.x < view.x);
    foeBox.hidden = inside || phase === 'idle' || phase === 'asked' || (phase === 'after' && !rivalAt);
    bar.classList.toggle('in-town', inside);
    chartMark();
    var misty = window.valleyWeather && window.valleyWeather.misty && rivalAt && rivalAt.dist > 560;     // in mist it is seen only near
    if (!view || !rivalAt || inside || misty || performance.now() - rivalAt.at > 500) { tagBox.hidden = arrow.hidden = true; return; }
    var fx = 0.5 + (rivalAt.x - view.x) / view.w, fy = 0.5 + (rivalAt.top - 10 - view.y) / view.h;
    var gy = 0.5 + (rivalAt.y - view.y) / view.h;
    var seen = fx > 0.02 && fx < 0.98 && gy > 0.04 && fy < 0.98;
    tagBox.hidden = !seen;
    arrow.hidden = seen;
    if (seen) {
      var top = Math.max(0.1, fy), box = barBox();
      if (box && fx > box.left && fx < box.right) top = Math.max(top, box.foot);
      tagBox.style.left = (fx * 100) + '%';
      tagBox.style.top = (top * 100) + '%';
      tagBox.querySelector('b').textContent = foe.name;
      tagBox.querySelector('.hull i').style.width = (100 * st.theirs.hp / st.theirs.max) + '%';
      tagBox.classList.toggle('beaten', st.theirs.hp <= 0);
    } else {
      var dx = fx - 0.5, dy = (gy - 0.5) * view.h / view.w;
      var turn = Math.atan2(dy, dx);
      var ex = 0.5 + Math.cos(turn) * 0.46, ey = 0.5 + Math.sin(turn) * 0.42 * view.w / view.h;
      ex = Math.min(0.95, Math.max(0.05, ex));
      ey = Math.min(0.9, Math.max(0.1, ey));
      arrow.style.left = (ex * 100) + '%';
      arrow.style.top = (ey * 100) + '%';
      arrow.querySelector('svg').style.transform = 'rotate(' + turn + 'rad)';
      arrow.querySelector('span').textContent = foe.name + ' · ' + Math.round(rivalAt.dist) + ' paces';
    }
  }
}());
