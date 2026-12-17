// The only browser save is a small ledger per hull. It contains no canvas positions or clock
// timers from a running journey. A fresh departure preserves the town that its crew built.
(function (host) {
  'use strict';
  const goods = ['timber', 'scrap', 'rations'];
  const fleets = {
    round: ['Ring crawler', 'round', 110, 8, 'Broad tracks carry extra timber.', 'Council dome', 'Smithy', 'Bakery', 'Watchmaker', 'Citrus house'],
    tank: ['Twin tracks', 'round', 130, 10, 'Turns in place and hauls extra timber.', 'Clock station', 'Engine works', 'Market hall', 'Locomotive shed', 'Brass bakehouse'],
    sky: ['Balloon', 'sky', 75, 5, 'Flies over rivers. Light frame, small cargo.', 'Wind tower', 'Cable winch', 'Airmen’s lodge', 'Sail loft', 'Hanging orchard'],
    wing: ['Winged', 'sky', 85, 7, 'Flies over rivers. Light frame, small cargo.', 'Flight tower', 'Propeller docks', 'Pilots’ mess', 'Aircraft hangar', 'Wind garden'],
    beast: ['Hornback', 'beast', 140, 9, 'Slow on land, sure-footed in water.', 'Pack hall', 'Saddle works', 'Fountain court', 'Horn carver', 'Herbalist'],
    knight: ['Iron knight', 'beast', 150, 12, 'Heavy armour, steady river crossings.', 'Cathedral', 'Cloister', 'Cistern', 'Armourer', 'Glass cloister']
  };
  // Each load is measured in timber, useful scrap and meals, in that order.
  const loads = {
    mine:[0,7,0], outcrop:[0,5,0], lookout:[3,1,2], camp:[8,0,2], quarry:[0,6,0],
    stones:[0,3,2], wreck:[2,8,0], market:[3,2,4], ford:[0,0,4], aqueduct:[0,5,1],
    hamlet:[2,0,7], steading:[2,0,8], burn:[5,3,0], ridge:[0,7,0], birches:[8,0,0],
    chalk:[0,5,0], chapel:[0,1,6], columns:[0,6,0], village:[3,2,6],
    cut:[0,10,0], wire:[6,3,0], wheel:[1,11,0], platform:[5,7,0], down:[1,0,9],
    salt:[9,4,0], sail:[2,0,9], pole:[0,0,5], bells:[0,8,1], bog:[1,9,0],
    glass:[4,0,10], crash:[6,9,0], coal:[8,3,0], last:[2,1,8],
    hearth:[3,4,0], blackrail:[2,12,0], mill:[2,5,4], belfry:[0,9,2], moor:[4,8,0]
  };
  // What the crew can see from the landing and from the door of each shop.
  const fieldNotes = {
    mine:'The lift cage is stuck. Copper still runs through the tailings.',
    outcrop:'Rain has washed a green stripe down the exposed rock.',
    lookout:'A brass mirror flashes a warning above the tree line.',
    camp:'The sawyers stack green logs between the tents and the fire.',
    quarry:'Wagon axles lie under the last cut of limestone.',
    stones:'Someone has left a loaf on the lowest stone.',
    wreck:'A birch grows through the driver’s seat.',
    market:'Ferry crews trade food for anything that will hold a rivet.',
    ford:'Watch the white stones. The current runs deep on either side.',
    aqueduct:'The water is gone. Iron clamps still hold the arches together.',
    hamlet:'Bread cools on a sill made from a split railway sleeper.',
    steading:'The sheep shelter in the lee of the fallen barn.',
    burn:'No road through the flames. The charcoal crews work the edges.',
    ridge:'A line of old pick heads marks a buried seam.',
    birches:'The foresters keep one white trunk standing for a signal post.',
    chalk:'The old cart road ends in a chalk slide.',
    chapel:'Through the broken rose window you can see the whole valley.',
    columns:'Copper pins glint in the sockets of the fallen pillars.',
    village:'Families cook together in the square under the clock.',
    cut:'The last train left its wheels on the far side of the gap.',
    wire:'The signal wire hums, though the line ends here.',
    wheel:'A family once lived in the hollow of a single spoke.',
    platform:'The clock has stopped. A porter still guards the freight.',
    down:'A torn signal flag keeps the sun off the drying racks.',
    salt:'A tide mark circles the mast, high above the dry lake bed.',
    sail:'The old sails are tents now. Salt fish hangs from the stays.',
    pole:'The ferryman’s children mark the shallows with strips of cloth.',
    bells:'When the wind blows, a clapper knocks against the rubble.',
    bog:'The kilns went cold with a load of tiles still inside.',
    glass:'Bean vines climb the last unbroken panes.',
    crash:'An entire street lies beneath the ribs of the fallen airship.',
    coal:'Miners rake warm coals from the ash with long iron hooks.',
    last:'The roof fell in. The cellar shelves are still full.',
    hearth:'Coals glow under the floorboards. Skirt the burnt hall.',
    blackrail:'A collapsed boiler blocks the track. The yard is full of iron.',
    mill:'The wind still turns one sail. Flour tins survived the collapse.',
    belfry:'The bell broke the paving stones when it fell.',
    moor:'The last ship tore free, leaving its propeller behind.'
  };
  const workshopNotes = {
    round:['Lookouts count the turns of the rim.', 'A cracked cog hangs over the forge.', 'The loaves come out in rings.', 'Old springs will fit the new clocks.', 'The glass roof catches the morning sun.'],
    tank:['A shift bell rings over the platforms.', 'Fitters crawl between the two tracks.', 'Soup steams in old copper boilers.', 'The old roof fell across the rails.', 'The ovens run on engine heat.'],
    sky:['Flags tell the watch when to trim the ropes.', 'Every cable comes through this winch.', 'The crew eat in hammocks on rough days.', 'The last gale tore the loft apart.', 'Apples grow in nets below the deck.'],
    wing:['The night watch lights the landing lamps.', 'Pilots test the blade pitch by hand.', 'The cook bolts the pans to the stove.', 'A snapped propeller split the hangar.', 'Rain collects in the hollows of the wings.'],
    beast:['Scouts read the tilt of the horns.', 'Every strap is fitted to a living back.', 'The herd drinks before the town does.', 'A loose saddle crushed the old shop.', 'The healer dries herbs on the harness.'],
    knight:['The bells call the watch to the parapet.', 'Masons brace the walls at each footfall.', 'Rain runs down the gargoyles into the tank.', 'An arch gave way on the last climb.', 'Medicinal vines climb the leaded windows.']
  };
  function describe(cost) {
    return cost.map((n,i)=>n ? n+' '+(i===2 && n===1 ? 'ration' : goods[i]) : '').filter(Boolean).join(' · ');
  }
  function book(key, raw) {
    const ship = fleets[key];
    if (!Object.prototype.hasOwnProperty.call(fleets,key)) throw Error('Unknown city');
    let state = {stock:[9,7,6], level:[1,1,1,0,0], defence:0, strength:0, taken:{}};
    const ok = (a,n,max)=>Array.isArray(a) && a.length===n && a.every(v=>Number.isInteger(v)&&v>=0&&v<=max);
    try {
      const s = JSON.parse(raw);
      if (ok(s.stock,3,1e8) && ok(s.level,5,3) && s.level.slice(0,3).every(Boolean)
          && ok([s.defence,s.strength],2,1e8) && s.taken && typeof s.taken==='object'
          && !Array.isArray(s.taken) && Object.values(s.taken).every(Number.isFinite)) state = s;
    } catch (_) { /* malformed or unavailable storage starts a new ledger */ }
    const levels = state.level, stock = state.stock;
    function haul(id) {
      const a = loads[id].slice();
      if (ship[1]==='sky') return a.map(x=>Math.ceil(x*.7));
      if (ship[1]==='round' && a[0]) a[0]+=2;
      return a;
    }
    function wait(id,now) { return Math.max(0,Math.ceil(((state.taken[id]||0)-now)/1000)); }
    function collect(id,now) {
      if (!Object.prototype.hasOwnProperty.call(loads,id) || wait(id,now)) return false;
      haul(id).forEach((n,i)=>stock[i]+=n);
      state.taken[id] = now+120000;
      return true;
    }
    function action(i,kind) {
      if (!Number.isInteger(i) || i<0 || i>=5) return null;
      const level = levels[i], n=level+1;
      let title, effect, cost, apply;
      if (kind==='build' && !level) {
        title = (i===3 ? 'Rebuild ' : 'Build ')+ship[5+i]; cost = i===3 ? [4,3,0] : [3,2,0];
        effect = i===3 ? 'Clear the wreckage and open a salvage workshop.' : 'Opens a kitchen for health tonics.';
        apply = ()=>levels[i]=1;
      } else if (kind==='upgrade' && level>0 && level<3) {
        title='Upgrade to level '+n; cost=[n,n,0];
        effect='Increases output by '+[1,5,2,2,2][i]+' per order.';
        apply=()=>levels[i]++;
      } else if (kind==='work' && level>0) {
        const jobs = [
          ['Train watch',[0,0,2],'+'+n+' guard',()=>state.defence+=n],
          ['Fit braces',[0,2,0],'+'+(5*n)+' health',()=>state.strength+=5*n],
          [['Bake bread','Cook stew','Pack meals','Pack meals','Dry provisions','Draw water'][Object.keys(fleets).indexOf(key)],[1,0,0],'+'+(2*n)+' rations',()=>stock[2]+=2*n],
          ['Reclaim parts',[0,0,2],'+'+(2*n)+' scrap',()=>stock[1]+=2*n],
          ['Prepare tonics',[0,0,1],'+'+(2*n)+' health',()=>state.strength+=2*n]
        ];
        [title,cost,effect,apply]=jobs[i];
      } else return null;
      return {title,effect,cost,apply,allowed:cost.every((c,j)=>c<=stock[j])};
    }
    function perform(i,kind) {
      const job = action(i,kind);
      if (!job || !job.allowed) return false;
      job.cost.forEach((c,j)=>stock[j]-=c);
      job.apply();
      return true;
    }
    return {ship,state,stock,levels,haul,wait,collect,action,perform,
      health:()=>ship[2]+state.strength, guard:()=>ship[3]+state.defence, count:()=>levels.filter(Boolean).length};
  }
  host.CityStores = {book,goods,fleets,loads,describe,fieldNotes,workshopNotes};
}(typeof window==='object' ? window : module.exports));
