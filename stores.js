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
    hearth:[3,4,0], blackrail:[2,12,0], mill:[2,5,4], belfry:[0,9,2], moor:[4,8,0],
    // the great map (27 December 2026): the White Teeth
    icewheel:[2,10,0], mirror:[0,0,7], stars:[1,7,2], springs:[0,2,8], mammoth:[0,6,3], icetower:[4,4,0], wagons:[5,2,5],
    // Elderwood, and the Lantern Fen
    greatoak:[9,0,4], giant:[0,8,1], ninecol:[0,6,2], doortree:[7,0,3], ringstones:[0,2,6], cutter:[10,1,0],
    lantern:[2,2,8], drowned:[2,10,0], church:[1,7,1], paddle:[6,6,0], stilt:[2,0,9],
    // the Painted Meadows
    mills:[3,1,8], orchard:[2,0,9], barnround:[6,1,5], boats:[6,0,6], keep:[1,8,3], ribbon:[0,1,8], honey:[1,0,10], rose:[0,5,4],
    // the Bone Sands, and the Scarlet Cut
    bones:[0,9,2], sunwell:[1,0,10], caravan:[3,3,7], arches:[0,8,0], head:[0,9,1], sails:[8,3,1], archrock:[1,3,3],
    cliff:[2,4,6], chimneys:[0,9,0], redmine:[2,11,0], watertower:[6,4,1], petrified:[0,10,0],
    // Old Meridian, and Mount Cinder
    tower:[1,9,2], station:[4,8,1], halfhouse:[5,5,1], tram:[3,9,0], horseman:[0,7,2],
    crater:[0,8,0], forge:[1,12,0], brokenwheel:[0,11,0], walker:[1,12,0], kilns:[3,7,2], basalt:[0,3,7],
    // the shore of the Teal Sea
    light:[2,3,5], wharf:[7,2,5], sunkcity:[1,9,2], shipwreck:[8,7,0], belltop:[0,8,3]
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
    moor:'The last ship tore free, leaving its propeller behind.',
    // the great map
    icewheel:'A whole ship hangs in the glacier. In the thaw its wheel turns a little.',
    mirror:'Someone keeps a ring of fishing holes open and sweeps the ice for skating.',
    stars:'The dome stands open to the sky. The great lens has frozen to its mount.',
    springs:'Warm water runs down the steps. Snow never settles here.',
    mammoth:'Two tusks curve out of the drift, each longer than a bridge.',
    icetower:'Icicles bar the door. The watch left their lanterns on the hooks.',
    wagons:'Three wagons froze where they stopped. The kettle is still on its hook.',
    greatoak:'Rope bridges run from bough to bough. Children wave from the highest one.',
    giant:'It lies on its back in the moss. Birds nest in its open hand.',
    ninecol:'Eight columns stand. The ninth became a bench.',
    doortree:'There is a door in the fallen trunk, and a light behind it.',
    ringstones:'Mushrooms mark the gaps. No two counts of the stones agree.',
    cutter:'Seasoned planks lean by a broken mill wheel. The stream has the rest of it.',
    lantern:'Forty lanterns and not a road in sight. Everyone here came by boat.',
    drowned:'A walking city went down here. Its chimneys make good moorings.',
    church:'Only the roof shows. The bell hangs a yard above the water.',
    paddle:'The Paddle Queen ran aground at full steam. Reeds grow in the saloon.',
    stilt:'Eels smoke over a slow fire. The ladder is pulled up after dark.',
    mills:'Four mills and one miller, who runs between them.',
    orchard:'The trees were planted in straight rows. The bees never noticed.',
    barnround:'They built it round, so that bad luck finds no corner to hide in.',
    boats:'Upturned hulls dry on the slips. The pike here are as long as oars.',
    keep:'The castle has no bridge. A ferryman rows out with what he can find.',
    ribbon:'Every summer each village ties on a new ribbon. Some knots are very old.',
    honey:'Three hives, one roof and a cat. The honey tastes of lavender.',
    rose:'She lay down before the roses came. Nobody has had the heart to move her.',
    bones:'Caravans shelter between the ribs. The skull still faces the sea.',
    sunwell:'The water is cold even at noon. Every traveller leaves a stone.',
    caravan:'Forty empty stables round one courtyard, and a very good cook.',
    arches:'The gate still stands. The city it belonged to has blown away.',
    head:'The rest of the king is somewhere below you.',
    sails:'They crossed the sand under sail until the wind dropped for good.',
    archrock:'A rope ladder hangs from the arch. Someone has cut it short.',
    cliff:'Whole streets are carved into the wall. Washing hangs over the drop.',
    chimneys:'Red stacks stand in a row, like a foundry nobody built.',
    redmine:'The rails run into the dark. A loaded cart waits at the mouth.',
    watertower:'The tank holds an inch of rust and one surprised frog.',
    petrified:'The trees turned to stone standing up. You can still count their summers.',
    tower:'It has leaned for two hundred years. The birches may be holding it up.',
    station:'Trams once left here every minute. Ivy has taken the tracks.',
    halfhouse:'Half of every room is still furnished. A table is laid on the third floor.',
    tram:'Line nine was under the bridge on the day the bridge came down.',
    horseman:'The fountain is dry. Swallows nest under the stone horse.',
    crater:'The ground is warm here. Keep one eye on the rim.',
    forge:'The anvil is as large as a house. Whoever swung the hammer is gone.',
    brokenwheel:'It rolled out of the forge one night and stopped here.',
    walker:'A city that came too close. Lava still runs between its legs.',
    kilns:'Two kilns are cold. Someone feeds the third, and hides when you come.',
    basalt:'A warm pool in a ring of black columns. The crew ask to stay the night.',
    light:'The keeper waves. The lamp has not gone out in ninety years.',
    wharf:'Three boats, one of them dry. The gulls run the harbour now.',
    sunkcity:'The causeway runs down into clear water. The bells move with the swell.',
    shipwreck:'Her cargo comes ashore a crate at a time.',
    belltop:'Only the top of the belfry is dry. The gulls have moved in upstairs.'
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
