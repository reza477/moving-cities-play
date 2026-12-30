// The InkAtlas layer above Unity's map. Camera, dwellings, speech and supplies all use the
// live city's coordinates. Only this page draws the buttons, so touch and keyboard share them.
//
// The interface pass of 20 December 2026 (docs/pc/ui-review-2026-12-20.md) added what a strategy
// game's interface is expected to do: the stop's card keeps clear of the city and of the place it
// is bound for; goods are seen to come aboard and to be spent; costs are drawn as the goods
// themselves, with what is missing marked in red and flashed in the purse; the town's panel keeps
// still under the pointer; every control has a tip with its key; a stop can be looked at before
// going there; and three keys: T (town), H (find the city), C (collect).
(function () {
  'use strict';
  const root = document.createElement('div');
  root.id = 'atlas';
  root.hidden = true;
  const stageBox = document.getElementById('stage');
  stageBox.appendChild(root);
  const $ = id => root.querySelector('#'+id);
  const { book, goods, describe, fieldNotes, workshopNotes } = window.CityStores;
  const icons = [
    '<path d="M5 12 14 3 21 10 12 19 M4 12q4-3 8 3t-4 6Q1 18 4 12ZM10 10l6-6m-3 9 6-6M6 15q3 0 3 3"/>',
    '<path d="m4 9 10-5 7 5-10 6z M4 9l-1 6 8 5 10-5V9m-10 6v5 M9 8l5 3"/>',
    '<path d="M4 21 17 5M8 16Q2 16 4 10Q9 11 8 16ZM12 12Q6 11 9 5q5 2 3 7ZM8 16q6-3 8 2-5 4-8-2ZM12 12q5-4 8 0-4 5-8 0ZM15 8q-1-6 6-6-1 6-6 6Z"/>',
    '<path d="M4 20h16M6 20V5h3v3h6V5h3v15m-8 0v-4a2 2 0 1 1 4 0v4M12 8V2l5 1-5 2"/>',
    '<circle cx="12" cy="12" r="7"/><path d="M1 12h7m8 0h7M12 1v7m0 8v7"/><circle cx="12" cy="12" r="1"/>'
  ].map(path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+path+'</svg>');
  // What each good is for, as the purse's tips say it.
  const uses = [
    'Felled at camps and groves. Spent on building and upgrades.',
    'Salvaged from mines, wrecks and ruins. Spent on building, upgrades and braces.',
    'Traded at markets and hamlets. Feeds the watch and the workshops.'
  ];
  // A tip is written name|key|line; the key and the line may be left empty.
  const tipOf = (name,key,line)=>[name,key||'',line||''].join('|');
  root.innerHTML = `
    <div id="purse" aria-label="City supplies">${goods.map((n,i)=>'<span class="good" data-tip="'+tipOf(n[0].toUpperCase()+n.slice(1),'',uses[i])+'">'+icons[i]+'<b id="s'+i+'"></b><span>'+n+'</span></span>').join('')}</div>
    <div id="compass">
      <div id="wet" hidden>Crossing water</div>
      <button id="chart" aria-label="Look around the world map" data-tip="${tipOf('The chart','','The land round here. Click or drag to look there. The red mark is your city; the small marks are cities you can hunt.')}"></button>
      <div class="compass-row"><button id="locate" aria-label="Find my city" data-tip="${tipOf('Find my city','H','Bring the view back to your city.')}">${icons[4]}</button><span id="province"></span></div>
    </div>
    <div id="controls"><button id="visit" data-tip="${tipOf('Town','T','Look inside your city and give its buildings orders.')}">${icons[3]} Town</button><button id="pace" aria-label="Travel speed" data-tip="${tipOf('Travel speed','F','Run time four times faster, and back again.')}">1×</button></div>
    <section id="stop" class="paper" hidden aria-label="Location supplies">
      <button class="shut" id="drop" aria-label="Close location">×</button><small id="kind"></small><h2 id="place"></h2>
      <div id="outlook"></div><div id="load"></div><button id="collect" class="seal" data-tip="${tipOf('Collect','C','Load these supplies aboard.')}"></button>
    </section>
    <div id="square" hidden></div>
    <div id="saying" role="status" hidden></div>
    <section id="district" class="paper" hidden aria-label="City buildings">
      <button class="shut" id="outside" aria-label="Return to map" data-tip="${tipOf('Back to the map','T','Esc does the same.')}">×</button>
      <small id="serial"></small><h2 id="settlement"></h2>
      <div id="town-stats"></div><div id="choices"></div><div id="detail"></div>
      <div id="result" role="status"></div><div id="lesson-tip" role="status" hidden></div>
    </section>`;
  let saved, key, world, plots, family, city, frameBox, focus = -1, destination = -1, dismissed = false;
  let previous = '', inTown = false, lastSpeech = '', lastWait = '', lastScale = 0, lastWidth = 0, lastSide = '', endNotice = 0;
  let shownStock = null, collectReady = false, wasMoving = false, cardEast = false, nextPlace = 0, view = null, here = null, fastNow = false;
  let frameEdge, shade, herdBox, herdNodes = [], lastHerd = null, chartSite = -2, tidy = 0;
  const lots = [], buttons = [];
  const numerals = ['+', 'I', 'II', 'III'];
  const chart = $('chart'), square = $('square'), district = $('district'), speech = $('saying');
  const order = text => window.order(text);
  const perc = n => n*100+'%';
  const clip = (x,y)=>Math.max(0,Math.min(y,x));
  const clock = s => Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  // A sound for a moment of the interface, if the page's sound is running (index.html, cue).
  const cue = name => { try { if (window.inkSound && window.inkSound.cue) window.inkSound.cue(name); } catch (_) {} };
  // The teaching lines (index.html) are told what the player has done here, after this frame is over.
  const told = () => queueMicrotask(()=>{ try { if (window.teach) window.teach(); } catch (_) {} });
  const learn = flag => { try { if (window.lesson) window.lesson.did[flag] = true; } catch (_) {} told(); };
  // A line in the journey's journal (helm.js), if there is one.
  const journal = (kind, text) => { try { if (window.valleyJournal) window.valleyJournal.add(kind, text); } catch (_) {} };

  // Goods drawn as themselves: an icon and a number. mark(n,i) may add a class: 'short' for what is
  // missing. sign puts a + in front of goods that are to come aboard.
  const chip = (n,i,cls,sign) => '<span class="cost'+(cls?' '+cls:'')+'">'+icons[i]+'<b>'+(sign||'')+n+'</b></span>';
  const chips = (cost,mark,sign) => cost.map((n,i)=>n ? chip(n,i,mark?mark(n,i):'',sign) : '').join('');

  // ------------------------------------------------------------------------------------------------ tips
  // One small label of ink and brass for whatever a mouse rests on: what it is, its key, and a line on what
  // it does. A finger gets none: there is no resting a finger on something without pressing it.
  const tip = document.createElement('div');
  tip.id = 'tip'; tip.setAttribute('role','tooltip'); tip.hidden = true;
  stageBox.appendChild(tip);
  let tipFor = null, tipTimer = 0;
  function hideTip() { clearTimeout(tipTimer); tipFor = null; tip.hidden = true; }
  function tipText(spec) {
    const [name,keyName,line] = spec.split('|');
    return '<b>'+esc(name)+'</b>'+(keyName?'<kbd>'+esc(keyName)+'</kbd>':'')+(line?'<p>'+esc(line)+'</p>':'');
  }
  // Put the label above a point of the stage (or under it, near the top), kept inside the stage.
  function showTip(html, x, y, under) {
    tip.innerHTML = html; tip.hidden = false;
    const S = stageBox.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = clip(x - w/2, S.width - w - 6) + 'px';
    let top = under ? y : y - h;
    if (top < 6) top = Math.min(S.height - h - 6, y + 22);
    tip.style.top = clip(top, S.height - h - 6) + 'px';
  }
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || !e.target.closest) return;
    const el = e.target.closest('[data-tip]');
    if (!el || el === tipFor) return;
    hideTip(); tipFor = el;
    tipTimer = setTimeout(() => {
      if (tipFor !== el || !el.isConnected || stageBox.classList.contains('busy')) return;
      const r = el.getBoundingClientRect(), S = stageBox.getBoundingClientRect();
      if (!r.width) return;
      const under = r.top - S.top < S.height * .25;
      showTip(tipText(el.dataset.tip), r.left + r.width/2 - S.left, under ? r.bottom - S.top + 8 : r.top - S.top - 8, under);
    }, 380);
  });
  document.addEventListener('pointerout', e => {
    if (!tipFor || tipFor.place !== undefined || !e.target.closest) return;
    if (e.target.closest('[data-tip]') === tipFor && !(e.relatedTarget && tipFor.contains(e.relatedTarget))) hideTip();
  });
  ['pointerdown','keydown','wheel'].forEach(n => document.addEventListener(n, () => { if (tipFor) hideTip(); }, true));

  // A look at a stop before going there, and at the city itself, as the mouse rests on them.
  const canvas = document.getElementById('unity-canvas');
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !saved || !view || inTown || stageBox.classList.contains('busy') || stageBox.classList.contains('sliding')) {
      if (tipFor && tipFor.place !== undefined) hideTip();
      return;
    }
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const sx = view.x + ((e.clientX - r.left) / r.width - .5) * view.w, sy = view.y + ((e.clientY - r.top) / r.height - .5) * view.h;
    let best = -1, bestD = 34 * 34;
    world.sites.forEach((s,i) => { if (!s.label) return; const d = (s.x-sx)*(s.x-sx) + (s.y-sy)*(s.y-sy); if (d < bestD) { bestD = d; best = i; } });
    let what = best;
    if (best < 0 && here && Math.abs(sx - here[0]) < 100 && sy < here[1] + 12 && sy > here[1] - 220) what = 'city';
    if (what === -1) { if (tipFor && tipFor.place !== undefined) hideTip(); return; }
    if (tipFor && tipFor.place === what) return;
    hideTip(); tipFor = { place: what };
    const mine = tipFor;
    tipTimer = setTimeout(() => {
      if (tipFor !== mine || !view) return;
      const S = stageBox.getBoundingClientRect();
      if (what === 'city') {
        const px = (.5 + (here[0]-view.x)/view.w) * S.width, py = (.5 + (here[1]-220-view.y)/view.h) * S.height;
        showTip('<b>'+esc(saved.ship[0])+'</b><p>Health '+saved.health()+' · Guard '+saved.guard()+'</p><p class="hint">Double-click or press T to look inside.</p>', px, py, false);
        return;
      }
      const s = world.sites[what], rest = saved.wait(s.id, Date.now());
      const status = what === destination ? (wasMoving ? 'Your city is on its way here.' : 'Your city is here.')
        : rest ? 'Restocks in '+clock(rest)+'.' : 'Click to travel here.';
      const px = (.5 + (s.x-view.x)/view.w) * S.width, py = (.5 + (s.y-view.y)/view.h) * S.height - 16;
      showTip('<b>'+esc(s.label)+'</b>'+(s.note?'<small>'+esc(s.note)+'</small>':'')+
        '<span class="costs gain'+(rest?' later':'')+'">'+chips(saved.haul(s.id),null,'+')+'</span><p class="hint">'+status+'</p>', px, py, false);
    }, 260);
  });
  canvas.addEventListener('pointerleave', () => { if (tipFor && tipFor.place !== undefined) hideTip(); });

  // ------------------------------------------------------------------------------------------ the purse
  function supplies() {
    goods.forEach((g,i)=>{
      const n = saved.stock[i], cell = $('s'+i);
      cell.textContent = n;
      const label = n===1 && g==='rations' ? 'ration' : g;
      cell.nextElementSibling.textContent = label;
      cell.parentNode.setAttribute('aria-label', n+' '+label);
      if (shownStock && shownStock[i] !== n) float(cell.parentNode, n - shownStock[i]);
    });
    shownStock = saved.stock.slice();
  }
  // Goods coming aboard rise out of the purse in green, goods spent in red, and the number gives a jump.
  function float(item, change) {
    const d = document.createElement('i');
    d.className = 'delta ' + (change > 0 ? 'gain' : 'spend');
    d.textContent = (change > 0 ? '+' : '−') + Math.abs(change);
    d.setAttribute('aria-hidden','true');
    item.appendChild(d);
    setTimeout(() => d.remove(), 1600);
    flash(item, 'bump');
  }
  function flash(item, cls) { item.classList.remove(cls); void item.offsetWidth; item.classList.add(cls); }
  // Asked for more than the city carries: the goods it lacks flash in the purse.
  function want(cost) {
    cost.forEach((c,i)=>{ if (c > saved.stock[i]) flash($('s'+i).parentNode, 'lack'); });
    cue('want');
  }

  function footprints() {
    // The broken workshop occupies its lot even before the player rebuilds it.
    const rects = plots.slice(3).map(([x,y,w,h],i)=>{
      if (!saved.levels[3+i]) {
        if (i) return '';
        w=-w;
      }
      return [x,y,w,h].join(':');
    }).filter(Boolean);
    order(['footprints'].concat(rects).join(':'));
  }
  function write() {
    try { localStorage.setItem('inkvalley.town.'+key, JSON.stringify(saved.state)); }
    catch (_) { root.dataset.unsaved = 'true'; }
    supplies();
  }
  // The small chart is a window on the land, 5760 stage pixels across: all of it until the great map (27 December 2026), and
  // since then the part round where the player is looking, so that it stays large enough to read. It slides along with the
  // view, and holds still under a finger or a mouse pressed on it. The whole land is on the great chart (realms.js).
  // One of the chart's own units is `unit` stage pixels; its marks are placed from the land's west edge.
  const SPAN = 5760;
  let unit = 1, chartHigh = 2560, chartAt = null, chartDrawn = null, chartHeld = false, chartSvg, rose;
  function slide() {
    if (!view || !chartSvg) return;
    const lie = (v,span,all) => Math.max(0,Math.min(all-span,v-span/2));
    const x = lie(view.x-world.west,SPAN,world.wide), y = lie(view.y,chartHigh,world.height);
    if (!chartAt) chartAt = [x,y];
    else if (!chartHeld) {
      const dx = x-chartAt[0], dy = y-chartAt[1];
      chartAt = Math.abs(dx)+Math.abs(dy) < 4 ? [x,y] : [chartAt[0]+dx*.16,chartAt[1]+dy*.16];
    }
    if (chartDrawn && Math.abs(chartDrawn[0]-chartAt[0])+Math.abs(chartDrawn[1]-chartAt[1]) < 5) return;
    chartDrawn = chartAt;
    const [a,b] = chartAt.map(Math.round);
    chartSvg.setAttribute('viewBox',a+' '+b+' '+SPAN+' '+chartHigh);
    rose.setAttribute('transform','translate('+(a+250)+' '+(b+chartHigh-270)+')');
    // the painting, and the veil realms.js lays over it, are the whole land, slid along behind the window
    chart.querySelectorAll('img,.veil').forEach(e=>{
      e.style.width = perc(world.wide/SPAN); e.style.height = perc(world.height/chartHigh);
      e.style.transform = 'translate('+(-a/world.wide*100)+'%,'+(-b/world.height*100)+'%)';
    });
    return true;
  }
  function chartMap() {
    // The land itself, drawn small (chart.jpg, made by tools/make_chart.py), with what moves on it drawn over: the part in
    // view left bright and the rest in shade, the stops, the small cities that can be hunted, a rumour of the one under the
    // ground, and the player's city. (realms.js lays its veil between the two, over what is not yet known.)
    const W = SPAN, H = chartHigh = Math.min(world.height, Math.round(SPAN*world.height/world.wide));
    chartAt = chartDrawn = null;
    chart.style.aspectRatio = W+' / '+H;
    const dots = world.sites.map((s,i)=>s.label ? '<circle data-site="'+i+'" cx="'+Math.round((s.x-world.west)/unit)+'" cy="'+Math.round(s.y/unit)+'" r="30"/>' : '').join('');
    chart.innerHTML = `<img src="chart.jpg" alt="" draggable="false"><svg aria-hidden="true" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <path id="chart-shade" fill-rule="evenodd"/>
      <g id="chart-rose" transform="translate(250 ${H-270})"><path d="M0-190 44-44 190 0 44 44 0 190-44 44-190 0-44-44Z"/><circle r="26"/></g>
      <g id="chart-sites">${dots}</g>
      <g id="chart-herd"></g>
      <rect id="view-edge"/>
      <rect id="view-area"/>
      <g id="here"><circle class="pulse" r="110"><animate attributeName="r" values="110;420" dur="1.9s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0" dur="1.9s" repeatCount="indefinite"/></circle><circle class="pin" r="104"/></g>
    </svg>`;
    city=$('here'); frameBox=$('view-area'); frameEdge=$('view-edge'); shade=$('chart-shade'); herdBox=$('chart-herd'); chartSvg=chart.querySelector('svg'); rose=$('chart-rose');
    herdNodes=[]; lastHerd=null; chartSite=-2;
  }
  // The small cities on the chart, as hunt.js last heard of them (twice a second). The marks are kept and
  // moved, so that a hunted one's ring goes on beating; they are made again only when one comes or goes.
  function drawHerd() {
    const herd = window.valleyHerd || [];
    if (herd === lastHerd || !herdBox) return;
    lastHerd = herd;
    if (herd.length !== herdNodes.length || herd.some((q,i)=>q.kind !== herdNodes[i].kind)) {
      const beat = '<circle class="pulse" r="90"><animate attributeName="r" values="90;340" dur="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values=".95;0" dur="1.1s" repeatCount="indefinite"/></circle>';
      herdBox.innerHTML = herd.map(q => q.kind === 'rumour' ? '<g class="rumour"><circle r="330"/><text y="100">?</text></g>'
        : '<g class="prey '+q.kind+'">'+beat+(q.kind === 'skiff' ? '<ellipse rx="80" ry="54"/><path d="M-44 84h88"/>'
          : q.kind === 'calf' ? '<path d="M-90 50 0-74 90 50Z"/>' : '<rect x="-82" y="-46" width="164" height="92" rx="26"/>')+'</g>').join('');
      herdNodes = herd.map((q,i)=>({kind:q.kind, node:herdBox.children[i]}));
    }
    herd.forEach((q,i)=>{
      const node = herdNodes[i].node;
      node.setAttribute('transform','translate('+(q.x-world.west)/unit+' '+q.y/unit+')');
      node.classList.toggle('hunted',!!q.hunted);
      // (the great map: a small city is marked only where the crew have been; realms.js knows where that is)
      node.classList.toggle('unseen',q.kind !== 'rumour' && !q.hunted && !!window.valleyRealms && !window.valleyRealms.sees(q.x,q.y));
    });
  }
  function pan(e) {
    const b = chart.querySelector('svg').getBoundingClientRect();
    const x = clip((e.clientX-b.left)/b.width,1), y = clip((e.clientY-b.top)/b.height,1), at = chartAt || [0,0];
    order('look:'+Math.round(world.west+at[0]+x*SPAN)+':'+Math.round(at[1]+y*chartHigh));
    window.lesson.did.looked = true;
    window.teach();
  }
  chart.onpointerdown = e=>{chartHeld=true;chart.setPointerCapture(e.pointerId);pan(e);};
  chart.onlostpointercapture = ()=>{chartHeld=false;};
  chart.onpointermove = e=>{if(chart.hasPointerCapture(e.pointerId))pan(e);};
  chart.onclick = e=>{if (!e.detail) order('home');};
  $('locate').onclick=()=>order('home');
  $('visit').onclick=()=>order('town:'+family);
  $('outside').onclick=()=>order('town');
  $('pace').onclick=()=>order($('pace').textContent==='1×'?'fast':'normal');
  $('drop').onclick=()=>{dismissed=true;$('stop').hidden=true;readyToCollect(false);};
  window.addEventListener('inkvalley-tell',e=>{if (String(e.detail).startsWith('sent:')) dismissed=false;});
  root.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key))e.stopPropagation();},true);
  // The keys of the journey. Z, Return, Esc, F, the arrows and WASD are the game's own (ValleyStage.Update);
  // these three are free there. M (the sound) is the page's, in index.html.
  window.addEventListener('keydown', e => {
    if (!saved || e.repeat || e.altKey || e.ctrlKey || e.metaKey || document.body.classList.contains('choosing')) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 't') order(inTown ? 'town' : 'town:'+family);
    else if (k === 'h') order('home');
    else if (k === 'c') { const take = $('collect'); if ($('stop').hidden || take.disabled) return; take.click(); }
  });
  function button(text,cl,fn) {
    const b=document.createElement('button');
    b.type='button'; b.className=cl; b.textContent=text; b.onclick=fn;
    return b;
  }
  // Resample the sprite to the actual display size once, including when the
  // device rotates. A large CSS background loses fine roof lines on small lots.
  const buildingSizes = new ResizeObserver(entries=>{
    for (const {target,contentRect} of entries) target.paint(contentRect);
  });
  function clearBuilding(lot) {
    const art=lot.querySelector('i');
    if (art) { buildingSizes.unobserve(art); art.remove(); }
  }
  function paintBuilding(lot,i,level) {
    if (lot.dataset.level===String(level)) return;
    lot.dataset.level=level;
    const [x,y,w,h,sx,sy,sw,sh]=window.buildingView(key,i,level);
    Object.assign(lot.style,{left:perc(x/1024),top:perc(y/1024),width:perc(w/1024),height:perc(h/1024)});
    // The first three level I buildings are part of the original town painting.
    // Replace the overlay only when the level changes, including on save restore.
    clearBuilding(lot);
    if (!sw || !level) return;
    const art=document.createElement('i');
    art.setAttribute('aria-hidden','true');
    const sheet=new Image(), canvas=document.createElement('canvas');
    art.appendChild(canvas);
    art.paint=({width,height})=>{
      if (!width || !height || !sheet.naturalWidth) return;
      canvas.width=Math.ceil(width*devicePixelRatio);
      canvas.height=Math.ceil(height*devicePixelRatio);
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(sheet,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
    };
    lot.prepend(art);
    sheet.onload=()=>{ if (art.isConnected) buildingSizes.observe(art); };
    sheet.src=level>1 ? 'rise-'+key+'.webp' : 'works.webp';        // (made small by tools/make_page_webp.py)
  }
  function makeLots() {
    lots.forEach(clearBuilding);
    square.replaceChildren(); $('choices').replaceChildren();
    plots.forEach((_,i)=>{
      const name = saved.ship[5+i];
      const lot = button('', 'lot', ()=>select(i));
      lot.appendChild(document.createElement('b'));
      lots[i] = lot;
      square.appendChild(lot);
      const row = button('', 'entry', ()=>select(i));
      row.innerHTML='<span></span><strong>'+name+'</strong><em></em>';
      buttons[i]=row; $('choices').appendChild(row);
      [row,lot].forEach(b=>{
        b.onpointerenter=()=>lot.classList.add('lit');
        b.onpointerleave=()=>lot.classList.remove('lit');
      });
    });
  }
  function notify(text) { $('result').textContent=text; endNotice=Date.now()+3500; }
  // Bring the orders of the chosen building into view without moving the list under the pointer: the panel
  // stands from a fixed top, and scrolls only as far as it must (on a small screen).
  function showOrders() {
    const last = $('detail').lastElementChild;
    if (last && district.scrollHeight > district.clientHeight + 1) last.scrollIntoView({block:'nearest'});
  }
  function select(i) {
    focus=i; $('result').textContent='';
    render();
    if (i<0) district.scrollTop=0; else showOrders();
  }
  function render() {
    lastSpeech='';
    $('serial').textContent=saved.count()+' of 5 buildings';
    $('town-stats').textContent='Health '+saved.health()+'    ·    Guard '+saved.guard();
    plots.forEach((p,i)=>{
      const level=saved.levels[i], lot=lots[i], row=buttons[i], name=saved.ship[5+i];
      paintBuilding(lot,i,level);
      lot.classList.toggle('built',!!level);
      lot.classList.toggle('added',i>2 && !!level);
      lot.classList.toggle('damaged',i===3 && !level);
      lot.lastChild.textContent=numerals[level];
      lot.setAttribute('aria-label',level ? 'Inspect '+name+', level '+level : (i===3?'Ruins for ':'Site for ')+name);
      lot.dataset.tip=tipOf(name,'',level ? 'Level '+level+(level<3?'. It can be upgraded.':', the highest.') : i===3 ? 'Ruins. Rebuild to open a salvage workshop.' : 'Open ground to build on.');
      // A site the city can afford to build on now is marked, the way a game shows what can be done.
      const build=!level && saved.action(i,'build');
      const ready=!!(build && build.allowed);
      lot.classList.toggle('ready',ready); row.classList.toggle('ready',ready);
      row.firstChild.textContent=numerals[level];row.lastChild.textContent=level ? 'Level '+level : i===3 ? 'Rebuild' : 'Build';
      [row,lot].forEach(b=>b.setAttribute('aria-pressed',String(focus===i)));
    });
    const pane=$('detail');
    pane.replaceChildren();
    if (focus===-1) {
      pane.textContent=saved.ship[4]+(saved.count()<5?' Select a building or a + site.':' Select a building to give orders.');
      return;
    }
    const scene=document.createElement('div');
    scene.className='vignette';
    scene.textContent=focus===3 && saved.levels[3] ? 'The crew sorts salvaged metal by the sound it makes.' : workshopNotes[key][focus];
    pane.appendChild(scene);
    for (const kind of ['build','work','upgrade']) {
      const i=focus, job=saved.action(i,kind);
      if (!job) continue;
      let explain=null;
      const action=button('',kind==='upgrade'?'upgrade':'seal',()=>{
        // What cannot be afforded is not greyed out of reach: pressing it says what is missing, as a game does.
        if (!saved.action(i,kind).allowed) {
          want(job.cost);
          if (explain) flash(explain,'nudge');
          return;
        }
        if (!saved.perform(i,kind)) return;
        write();
        if (kind==='build') footprints();
        cue(kind==='work' ? 'work' : kind);
        learn('built');
        const what=saved.ship[5+i];
        journal('build', kind==='build' ? what+(i===3?' rebuilt.':' built.') : kind==='upgrade' ? what+' raised to level '+saved.levels[i]+'.' : what+': '+job.effect+'.');
        render();
        notify(kind==='build'?saved.ship[5+i]+(i===3?' rebuilt.':' built.'):kind==='upgrade'?saved.ship[5+i]+' upgraded.':job.effect);
        showOrders();
      });
      const short=(n,j)=>n>saved.stock[j]?'short':'';
      action.innerHTML='<strong>'+job.title+'</strong><span class="costs">'+chips(job.cost,short)+'</span>';
      action.setAttribute('aria-label',job.title+', costs '+describe(job.cost));
      action.dataset.tip=tipOf(job.title,'',job.effect);
      if (!job.allowed) { action.classList.add('cant'); action.setAttribute('aria-disabled','true'); }
      if (kind!=='upgrade') {
        const desc=document.createElement('div');
        desc.textContent=job.effect;
        pane.appendChild(desc);
      }
      pane.appendChild(action);
      if (!job.allowed) {
        explain=document.createElement('div');
        explain.className='short';
        const missing=job.cost.map((c,j)=>Math.max(0,c-saved.stock[j]));
        explain.innerHTML='Need <span class="costs">'+chips(missing,()=>'short')+'</span> more.';
        explain.setAttribute('aria-label','Need '+describe(missing)+' more.');
        pane.appendChild(explain);
      }
    }
    if (saved.levels[focus]===3) pane.append('Fully upgraded');
  }
  function start(hull,map) {
    key=hull;world=map;plots=window.cityPlots[key]; let raw=null;
    try {raw=localStorage.getItem('inkvalley.town.'+key);}catch(_){}
    saved=book(key,raw);family=saved.ship[1];
    root.hidden=false;
    $('settlement').textContent=saved.ship[0];
    insideOff(); $('stop').hidden=true;
    focus=destination=-1; previous=lastSpeech=lastWait=lastSide='';
    lastScale=0; dismissed=false; shownStock=null; collectReady=false; wasMoving=false; view=null; here=null;
    hideTip();
    chartMap(); makeLots(); render(); supplies();
    // Do not issue a nested SendMessage inside Unity's begin callback.
    queueMicrotask(footprints);
  }
  function insideOff() {
    root.classList.remove('inside');
    root.parentNode.classList.remove('in-town');
    speech.hidden=district.hidden=square.hidden=true;
    inTown=false;
  }
  function readyToCollect(ready) {
    if (ready === collectReady) return;
    collectReady = ready;
    told();
  }
  function depot(site,moving,now) {
    if (site!==destination) {destination=site; dismissed=false;lastWait='';}
    const where = world.sites[site];
    const card = $('stop');
    if (!where || !where.label || dismissed || inTown) { card.hidden=true; readyToCollect(false); return; }
    const rest=saved.wait(where.id,now);
    const soon=moving?eta(where):'';
    const stamp=where.id+'/'+rest+'/'+moving+'/'+soon;
    if (stamp!==lastWait) {
      $('kind').textContent=moving?'En route'+(soon?' · '+soon:''):'Arrived';
      $('place').textContent=where.label;
      $('outlook').textContent=fieldNotes[where.id];
      $('load').innerHTML=(rest?'<span class="later">Next load </span>':'')+'<span class="costs gain'+(rest?' later':'')+'">'+chips(saved.haul(where.id),null,'+')+'</span>';
      $('load').setAttribute('aria-label',(rest?'Next load: ':'')+describe(saved.haul(where.id)));
      const take=$('collect');
      take.textContent=rest?'Restocks in '+clock(rest):moving?'Collect on arrival':'Collect supplies';
      take.disabled=!!(moving||rest);
      // A card on the way is small: where to, and what waits there. On arrival it opens to its full size.
      card.classList.toggle('moving',!!moving);
      take.classList.toggle('status',!!(moving||rest));
      if (wasMoving && !moving) flash(card,'fresh');
      wasMoving=!!moving;
      take.onclick=()=>{
        if (destination!==site || moving || !saved.collect(where.id,Date.now()))return;
        write();cue('collect');learn('collected');depot(site,moving,Date.now());
        journal('collect','Collected '+describe(saved.haul(where.id))+' at '+where.label+'.');
        // On a small screen the card, its work done, covered a third of the land until its cross was found
        // (26 December 2026): there it puts itself away once the load has been seen to go aboard. Tapping the
        // stop's gold dot shows it again.
        clearTimeout(tidy);
        if (window.matchMedia && matchMedia('(max-width:1000px), (max-height:550px)').matches)
          tidy=setTimeout(()=>{
            // (a mouse resting on the card is a player reading it; a finger leaves ":hover" behind on what it last touched)
            const reading=!(window.valleyTouch && window.valleyTouch.on) && $('stop').matches(':hover');
            if (destination===site && !$('stop').hidden && !reading) $('drop').click();
          },2600);
      };
      lastWait=stamp;
    }
    card.hidden=false;
    readyToCollect(!moving && !rest);
  }
  // About how long the city has still to go: as the crow flies at its own pace, and a little for the way round.
  function eta(where) {
    if (!here || !world) return '';
    const unit=(world.units||[]).find(u=>u.id===family);
    const pace=((unit&&unit.speed)||34)*(fastNow?4:1);
    const d=Math.hypot((where.dockX||where.x)-here[0],(where.dockY||where.y)-here[1]);
    const s=d/pace*1.15;
    if (s<4) return 'arriving';
    return s<55 ? 'about '+Math.max(5,Math.round(s/5)*5)+' s' : 'about '+Math.round(s/60)+' min';
  }
  // The stop's card stands at the side of the view away from the city and from the place it is bound for,
  // so that it never hides either. It changes sides only when the other side is clearly better.
  function placeStop(x,y,w,h,tx,ty,site,now) {
    const card=$('stop');
    if (card.hidden || now<nextPlace) return;
    nextPlace=now+120;
    const R=root.getBoundingClientRect(), r=card.getBoundingClientRect();
    if (!R.width || !r.width || r.top>=R.bottom-1) return;     // (on an upright phone the card is under the map)
    const now_=[(r.left-R.left)/R.width,(r.top-R.top)/R.height,(r.right-R.left)/R.width,(r.bottom-R.top)/R.height];
    const other=[1-now_[2],now_[1],1-now_[0],now_[3]];
    // the city stands on its feet: about 210 stage pixels wide and 230 tall
    const fx=.5+(tx-x)/w, fy=.5+(ty-y)/h, cw=105/w, ch=230/h;
    const body=[fx-cw,fy-ch,fx+cw,fy+.02];
    const goal=world.sites[site];
    const gx=goal?.5+(goal.x-x)/w:-9, gy=goal?.5+(goal.y-y)/h:-9;
    const spot=[gx-.035,gy-.07,gx+.035,gy+.03];
    const meet=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
    const covers=box=>3*meet(box,body)+meet(box,spot);
    if (covers(other)+.002<covers(now_)) { cardEast=!cardEast; card.classList.toggle('east',cardEast); }
  }
  // A pair pauses in place to speak. Measure once per line, not every animation
  // frame. Keep the dialog clear of the five badges, including the two new lots.
  window.addEventListener('resize',()=>{lastSpeech='';});
  function say(line,x,y) {
    speech.hidden=!line; speech.textContent=line; lastSpeech=line;
    if (!line) return;
    const rect=root.getBoundingClientRect();
    const badges=lots.map(l=>l.lastChild.getBoundingClientRect());
    const width=speech.offsetWidth, height=speech.offsetHeight, gap=height*.3;
    const target=rect.left+x*rect.width;
    let left=Math.min(rect.right-width-5,Math.max(rect.left+5,target-width/2));
    let bottom=rect.top+y*rect.height-gap;
    // Prefer a small nudge sideways so the pointer still aims at the speaker.
    for (let pass=0; pass<badges.length; pass++) {
      const badge=badges.find(b=>left<b.right+7 && left+width>b.left-7 &&
        bottom>b.top-8 && bottom-height<b.bottom+7);
      if (!badge) break;
      const side=target<badge.left+badge.width/2?badge.left-width-9:badge.right+9;
      if(side+15<target && side+width-15>target && side>=rect.left && side+width<=rect.right)
        left=side;
      else bottom=badge.top-10;
    }
    speech.style.left=perc((left+width/2-rect.left)/rect.width);
    speech.style.top=perc((bottom-rect.top)/rect.height);
    speech.style.setProperty('--tail',clip(target-left-7,width-20)+'px');
  }
  // Where a city's mark goes on the small chart. One beyond the chart's window is marked at its edge, on the side where it is
  // (the third is then true). The others' cities are marked this way too (together.js).
  function onChart(x,y) {
    const px=x-(world ? world.west : 0), at=chartAt || [0,0], keep=(v,from,span)=>Math.max(from+170,Math.min(from+span-170,v));
    const nx=keep(px,at[0],SPAN), ny=keep(y,at[1],chartHigh);
    return [nx,ny,Math.abs(nx-px)+Math.abs(ny-y)>200];
  }
  function frame(x,y,w,h,tx,ty,site,moving,wet,cx,cy,scale,line,sx,sy,fast) {
    if (!saved) return;
    const now=Date.now(), opened=scale>.58;
    view={x,y,w,h}; here=[tx,ty]; fastNow=!!fast;
    if (opened!==inTown) {
      hideTip();
      if (opened) {
        inTown=true;root.classList.add('inside');root.parentNode.classList.add('in-town');
        square.hidden=district.hidden=false;select(-1);
      } else { insideOff();lastSpeech='';lastSide=''; }
    }
    if (inTown) {
      const side=cx<x?'right':'left';
      if (side!==lastSide) { district.className='paper '+side; lastSide=side; }
      const left=.5+(cx-x)/w,top=.5+(cy-y)/h;
      if(scale!==lastScale || lastWidth!==w){lastWidth=w;square.style.width=perc(scale*1024/w);square.style.height=perc(scale*1024/h);}
      square.style.left=perc(left); square.style.top=perc(top);
      if (line!==lastSpeech || (!line && !speech.hidden) || (line && scale!==lastScale))
        say(line,.5+(sx-x)/w,.5+(sy-y)/h);
      if (endNotice && now>endNotice) { $('result').textContent=''; endNotice=0; }
    }
    lastScale=scale;
    depot(site,moving,now);
    placeStop(x,y,w,h,tx,ty,site,now);
    drawHerd();
    if (site!==chartSite) {
      // the stop the city is bound for, or stands at, is picked out in gold
      chartSite=site;
      chart.querySelectorAll('[data-site]').forEach(dot=>{
        const on=+dot.dataset.site===site;
        dot.classList.toggle('bound',on); dot.setAttribute('r',on?48:30);
      });
    }
    const slid=slide();
    const token=[Math.round(x),Math.round(y),Math.round(tx),Math.round(ty),w,h,wet,fast].join('/');
    if (token===previous && !slid) return;
    previous=token;
    const [nx,ny,away]=onChart(tx,ty);
    city.setAttribute('transform','translate('+nx+' '+ny+')');
    city.classList.toggle('away',away);
    const vx=(x-world.west-w/2)/unit, vy=(y-h/2)/unit, vw=w/unit, vh=h/unit;
    [frameBox,frameEdge].forEach(r=>{r.setAttribute('x',vx);r.setAttribute('y',vy);r.setAttribute('width',vw);r.setAttribute('height',vh);});
    shade.setAttribute('d','M'+chartAt[0]+' '+chartAt[1]+'h'+SPAN+'v'+chartHigh+'h'+(-SPAN)+'ZM'+vx+' '+vy+'h'+vw+'v'+vh+'h'+(-vw)+'Z');
    // (realms.js knows the ten countries, and the four provinces the old land was divided into)
    $('province').textContent=window.valleyRealms ? window.valleyRealms.label(x,y) : '';
    $('wet').hidden=!wet;
    if(wet) $('wet').textContent='Wading · '+(family==='beast'?'75%':'45%')+' speed';
    $('pace').textContent=fast?'4×':'1×';
    $('pace').classList.toggle('fast',!!fast);
  }
  // The teaching lines (index.html) put their line for a player in town at the top of the town's panel,
  // and ask for the Collect button to be pointed out.
  function lessonTip(text) {
    const box=$('lesson-tip');
    if (box.textContent!==text) box.textContent=text;
    box.hidden=!text;
  }
  function beckon(on) { $('collect').classList.toggle('beckon',!!on); }
  // What a caught city brings aboard (hunt.js): its goods into the purse, where they are seen to come, and
  // a town that is the stronger for it (its guard and its health are kept with the rest of the town).
  function gain(load,guard,health) {
    if (!saved) return;
    load.forEach((n,i)=>{ if (n>0) saved.stock[i]+=n; });
    if (guard>0) saved.state.defence+=guard;
    if (health>0) saved.state.strength+=health;
    write(); cue('collect'); render();
  }
  // What a lost siege takes (siege-view.js): goods out of the purse, where they are seen to go.
  function lose(load) {
    if (!saved) return;
    load.forEach((n,i)=>{ if (n>0) saved.stock[i]=Math.max(0,saved.stock[i]-n); });
    write(); render();
  }
  window.valleyAtlas={start,frame,tip:lessonTip,beckon,gain,lose,onChart,
    get chartUnit(){return unit;},
    get guard(){return saved ? saved.guard() : 0;},
    // the town as a siege needs it (siege-view.js): its buildings, their levels and names, its hull and guard
    get town(){return saved ? {key, title:saved.ship[0], names:saved.ship.slice(5,10), levels:saved.levels.slice(),
      health:saved.health(), guard:saved.guard(), stock:saved.stock.slice()} : null;},
    get active(){return !!saved;},
    get canCollect(){return !!saved && collectReady && !$('stop').hidden;}};
}());
