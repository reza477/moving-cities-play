// The rules of a siege: city against city (20 December 2026). Asked for in these words: "I want people to be
// able to target specific structures of each other's cities ... I want it to be like FTL and have it be semi
// turn based fighting with the player themselves controlling in real time where their cities should move next
// and how they are dealing with the fire in the zoomed in city."
//
// Nothing is drawn here: siege-view.js draws and listens, World/Siege.cs moves the cities and flies the
// shells, and decides which building a shell lands on. Kept apart so that tools/check-siege-rules.cjs can
// fight whole battles in Node and look at the numbers.
//
// The shape of it. Volleys are on a round clock (ROUND seconds): at the end of each round both cities fire
// at the building each has chosen. Between volleys everything is the player's to do in real time: steer the
// city (a moving city is harder to hit, and out of reach it cannot be hit at all), choose what to aim at,
// and send fire crews to whatever burns. Each of a town's five buildings does one thing in a fight (ROLES),
// so what is hit matters: guns that are hit fire fewer, a drive that is hit slows the city, and so on.
(function (host) {
  'use strict';

  // What each of a town's five buildings does in a fight: the same five, in the same order, as stores.js.
  const ROLES = [
    { id: 'guns', name: 'Guns', line: 'Fires your volleys. Hurt, it fires fewer shells, and wider.', foe: 'Their guns. Hit them, and they fire fewer shells, and wider.' },
    { id: 'drive', name: 'Drive', line: 'Moves the city. Hurt, the city is slower, and easier to hit.', foe: 'Their drive. Hit it, and they slow down and are easier to hit.' },
    { id: 'crews', name: 'Crews', line: 'Feeds the fire crews. Hurt, there are fewer of them.', foe: 'Their fire crews. Hit it, and they have fewer to fight their fires.' },
    { id: 'repairs', name: 'Repairs', line: 'While it stands, crews put out fires and mend faster.', foe: 'Their repairs. Hit it, and their crews work more slowly.' },
    { id: 'healers', name: 'Healers', line: 'While it stands, the hull mends slowly.', foe: 'Their healers. Hit them, and their hull stops mending.' }
  ];
  const ROUND = 7;              // seconds from one volley to the next
  const REACH = 720;            // stage pixels: beyond this a volley falls short and is not fired
  const GROW = 7;               // seconds for an untended fire to grow by one
  const DOUSE = 3.2;            // crew-seconds to bring a fire down by one
  const SPREAD = 6;             // seconds between chances for a large fire to catch the next building
  // How a rival's buildings are chosen as targets: guns first, then the drive and the crews.
  const AIM_WEIGHT = [4, 1.5, 2, 1, 1];

  // A small random number maker that can be started from a seed, so that a check gives the same battle twice.
  function random(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // One side of a siege. levels: the five buildings' levels (0: none there). plots: each one's middle in the
  // town's painting (1024 square). names: the buildings' names.
  function side(o) {
    const b = [0, 1, 2, 3, 4].map(i => ({
      i, name: o.names[i], level: o.levels[i] || 0, stands: (o.levels[i] || 0) > 0,
      x: o.plots[i][0], y: o.plots[i][1],
      integrity: (o.levels[i] || 0) > 0 ? 100 : 0, fire: 0, grow: 0, douse: 0, spread: 0, ember: 0,
      crews: 0, hot: 0, flash: 0, burnt: 0
    }));
    // the nearest standing building is where a fire goes next
    b.forEach(one => {
      let best = -1, bestD = Infinity;
      b.forEach(other => {
        if (other === one || !other.stands) return;
        const d = Math.hypot(other.x - one.x, other.y - one.y);
        if (d < bestD) { bestD = d; best = other.i; }
      });
      one.next = best;
    });
    return {
      hull: o.hull, name: o.name, hp: o.hp, max: o.hp, guard: o.guard, stock: (o.stock || [0, 0, 0]).slice(), skill: o.skill || 1,
      b, aim: -1, fired: 0, hits: 0, taken: 0, auto: !!o.auto
    };
  }

  function create(o) {
    return {
      rnd: random(o.seed || Date.now()),
      mine: side(o.mine), theirs: side(o.theirs),
      round: 0, clock: ROUND, time: 0, over: '', aimEvery: 2
    };
  }

  const standing = s => s.b.filter(x => x.stands && x.integrity > 0);
  const works = (s, i) => s.b[i].stands && s.b[i].integrity >= 50;

  // How many fire crews a town has: three while the building that feeds them stands sound, fewer as it is hurt.
  function crewsOf(s) {
    const c = s.b[2];
    if (!c.stands) return 2;
    return 1 + (c.integrity >= 34 ? 1 : 0) + (c.integrity >= 67 ? 1 : 0);
  }
  const crewsOut = s => s.b.reduce((n, x) => n + x.crews, 0);

  // A crew to building i. If none is free, the one doing least elsewhere is called over.
  function send(s, i) {
    const to = s.b[i];
    if (!to || !to.stands || to.crews >= 3) return false;
    if (crewsOut(s) >= crewsOf(s)) {
      let from = null;
      s.b.forEach(x => {
        if (x === to || !x.crews) return;
        const need = x.fire * 100 + (100 - x.integrity);
        if (!from || need < from.need) from = { x, need };
      });
      const mine = to.fire * 100 + (100 - to.integrity);
      if (!from || from.need >= mine) return false;
      from.x.crews--;
    }
    to.crews++;
    return true;
  }
  function recall(s, i) {
    const x = s.b[i];
    if (!x || !x.crews) return false;
    x.crews--;
    return true;
  }
  // Crews beyond what the town now has (its crews' building was hit) go home.
  function trimCrews(s) {
    let extra = crewsOut(s) - crewsOf(s);
    for (let k = 0; extra > 0 && k < 20; k++) {
      const x = s.b.filter(b => b.crews).sort((p, q) => (p.fire * 100 + 100 - p.integrity) - (q.fire * 100 + 100 - q.integrity))[0];
      if (!x) break;
      x.crews--; extra--;
    }
  }

  // The shells of a volley: how many, how true, and at what.
  function volley(st, s, foe) {
    const g = s.b[0];
    let count;
    if (!g.stands) count = 1;
    else if (g.integrity <= 0) count = 0;
    else if (g.integrity < 50) count = 1;
    else count = Math.min(4, Math.max(2, 1 + Math.ceil(s.guard / 6)));
    const sound = g.stands ? g.integrity / 100 : 0.6;
    const wind = st.weather ? st.weather.wind || 0 : 0;                // a storm's wind sends shells wide (weather.js)
    const accuracy = Math.max(0.2, (0.45 + 0.55 * sound - 0.12 * (g.stands ? g.fire : 0)) * s.skill * (1 - 0.16 * wind));
    const targets = standing(foe).length ? standing(foe) : foe.b.filter(x => x.stands);
    if (!targets.length) return [];
    const shots = [];
    for (let k = 0; k < count; k++) {
      let at = s.aim >= 0 && foe.b[s.aim] && foe.b[s.aim].stands ? s.aim : -1;
      if (at < 0) at = targets[Math.floor(st.rnd() * targets.length)].i;
      shots.push({ at, accuracy: Math.round(accuracy * 100) / 100 });
    }
    s.fired += shots.length;
    return shots;
  }

  // A shell landed on building i of side s. Returns what it did.
  function hit(st, s, i) {
    const x = s.b[i];
    if (!x || !x.stands) return null;
    const heavy = st.rnd() < 0.25;
    const harm = Math.round(18 + st.rnd() * 8 + (heavy ? 6 : 0));
    const before = x.integrity;
    x.integrity = Math.max(0, x.integrity - harm);
    const hull = Math.round(3 + st.rnd() * 2 + (heavy ? 1 : 0));
    s.hp = Math.max(0, s.hp - hull);
    s.taken += hull;
    let lit = false;
    if (x.integrity > 0 && st.rnd() < (before < 60 ? 0.75 : 0.55)) {
      const now = Math.max(x.fire, heavy ? 2 : 1);
      lit = now > x.fire;
      x.fire = now;
      x.grow = 0;
    }
    x.flash = 1;
    trimCrews(s);
    return { harm: before - x.integrity, hull, lit, wrecked: before > 0 && x.integrity === 0, fire: x.fire };
  }

  // The part of a second that passes. Fires grow, spread and burn; crews put them out and mend; the healers
  // mend the hull; the round clock runs. Returns what happened, for the view to show: 'volley' at the end of
  // a round, and 'spread', 'out', 'wrecked' with the side and the building.
  function step(st, dt, fighting) {
    const told = [];
    st.time += dt;
    // rain slows a fire and helps those who fight it (weather.js gives wet: 0 dry, 0.6 rain, 1 storm)
    const wet = st.weather ? st.weather.wet || 0 : 0;
    [st.mine, st.theirs].forEach((s, who) => {
      trimCrews(s);
      const quick = works(s, 3) ? 1.6 : 1;
      s.b.forEach(x => {
        x.flash = Math.max(0, x.flash - dt * 2.5);
        if (!x.stands) return;
        if (x.fire > 0) {
          x.hot = Math.min(1, x.hot + dt);
          if (x.integrity > 0) {
            const before = x.integrity;
            x.integrity = Math.max(0, x.integrity - 1.1 * x.fire * dt);
            if (before > 0 && x.integrity === 0) told.push({ what: 'wrecked', who, i: x.i });
          }
          s.hp = Math.max(0, s.hp - 0.09 * x.fire * dt);
          if (x.crews > 0) {
            x.grow = 0;
            x.douse += dt * x.crews * quick * (1 + 0.5 * wet);
            if (x.douse >= DOUSE) {
              x.douse = 0;
              x.fire--;
              if (x.fire === 0) told.push({ what: 'out', who, i: x.i });
            }
          } else if (x.integrity <= 0) {
            // a wreck burns itself out
            x.grow += dt;
            if (x.grow >= 5) { x.grow = 0; x.fire--; if (!x.fire) told.push({ what: 'out', who, i: x.i }); }
          } else {
            x.grow += dt;
            if (x.grow >= GROW * (1 + 0.8 * wet) && x.fire < 3) { x.grow = 0; x.fire++; }
          }
          if (x.fire >= 2) {
            x.spread += dt;
            if (x.spread >= SPREAD) {
              x.spread = 0;
              const n = s.b[x.next];
              if (n && n.stands && n.integrity > 0 && !n.fire && st.rnd() < (0.3 + 0.12 * (x.fire - 2)) * (1 - 0.5 * wet)) {
                n.fire = 1; n.grow = 0;
                told.push({ what: 'spread', who, i: n.i, from: x.i });
              }
            }
          } else x.spread = 0;
        } else {
          x.hot = Math.max(0, x.hot - dt * 0.25);
          x.spread = x.grow = x.douse = 0;
          if (x.crews > 0 && x.integrity < 100) x.integrity = Math.min(100, x.integrity + dt * x.crews * 3 * quick);
        }
      });
      if (works(s, 4) && s.hp > 0 && s.hp < s.max) s.hp = Math.min(s.max, s.hp + 0.3 * dt);
      // crews that have nothing left to do where they are come home by themselves
      s.b.forEach(x => { if (x.crews && !x.fire && x.integrity >= 100) x.crews = 0; });
      trimCrews(s);
    });
    if (fighting && !st.over) {
      st.clock -= dt;
      if (st.clock <= 0) {
        st.clock += ROUND;
        st.round++;
        told.push({ what: 'volley', round: st.round });
      }
    }
    return told;
  }

  // The town looks after itself where nobody has been sent: a fire left alone until it is at its worst gets a
  // crew of its own after a while, if one is free (the town's own watch). Far slower than being sent.
  function watch(st, s, dt) {
    s.b.forEach(x => {
      if (!x.stands || x.crews || x.fire < 3) { x.ember = 0; return; }
      x.ember += dt;
      if (x.ember >= 6 && crewsOut(s) < crewsOf(s)) { x.ember = 0; x.crews = 1; }
    });
  }

  // After the fighting: every crew the town has goes to what still burns, then to what is hurt.
  function tend(s) {
    s.b.forEach(x => { if (!x.fire && x.integrity >= 100) x.crews = 0; });
    const need = s.b.filter(x => x.stands && (x.fire || x.integrity < 100)).sort((p, q) => q.fire - p.fire || p.integrity - q.integrity);
    let free = crewsOf(s) - crewsOut(s);
    for (let k = 0; free > 0 && need.length && k < 12; k++) {
      const x = need[k % need.length];
      if (x.crews < 3) { x.crews++; free--; }
    }
  }

  // The rival's mind: what to aim at, and where its crews go. It sees what a player would see.
  function think(st, s, foe) {
    if (s.aim < 0 || st.round % st.aimEvery === 0 || !foe.b[s.aim].stands || foe.b[s.aim].integrity <= 0) {
      const choices = foe.b.filter(x => x.stands && x.integrity > 0);
      if (choices.length) {
        let sum = 0;
        const w = choices.map(x => (sum += AIM_WEIGHT[x.i] * (x.fire ? 0.7 : 1)));
        const r = st.rnd() * sum;
        s.aim = choices[w.findIndex(v => v >= r)].i;
      }
    }
    // crews: to the worst fires first, then to what is most hurt
    s.b.forEach(x => { if (!x.fire && x.crews && x.integrity >= 100) x.crews = 0; });
    const fires = s.b.filter(x => x.stands && x.fire).sort((p, q) => q.fire - p.fire);
    fires.forEach(x => { while (x.crews < x.fire && send(s, x.i)) { /* sent */ } });
    if (!fires.length) {
      const hurt = s.b.filter(x => x.stands && x.integrity < 70).sort((p, q) => p.integrity - q.integrity)[0];
      if (hurt && hurt.crews < 2) send(s, hurt.i);
    }
  }

  // Is it over? 'won' (their hull is gone), 'lost' (ours is), or ''.
  function outcome(st) {
    if (st.over) return st.over;
    if (st.theirs.hp <= 0) st.over = 'won';
    else if (st.mine.hp <= 0) st.over = 'lost';
    return st.over;
  }

  // What changes hands at the end: the rival's stores to a winner, a share of ours to a winning rival.
  function spoils(st) {
    if (st.over === 'won') return st.theirs.stock.map(n => Math.max(0, Math.round(n)));
    return [0, 0, 0];
  }
  function losses(st, stock) {
    if (st.over !== 'lost') return [0, 0, 0];
    return stock.map(n => Math.min(n, Math.ceil(n * 0.3)));
  }

  host.CitySiege = { ROLES, ROUND, REACH, random, create, crewsOf, crewsOut, send, recall, volley, hit, step, watch, tend, think,
                     outcome, spoils, losses, works };
}(typeof window === 'object' ? window : module.exports));
