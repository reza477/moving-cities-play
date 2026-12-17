// The InkAtlas layer above Unity's map. Camera, dwellings, speech and supplies all use the
// live city's coordinates. Only this page draws the buttons, so touch and keyboard share them.
(function () {
  'use strict';
  const root = document.createElement('div');
  root.id = 'atlas';
  root.hidden = true;
  document.getElementById('stage').appendChild(root);
  const $ = id => root.querySelector('#'+id);
  const { book, goods, describe, fieldNotes, workshopNotes } = window.CityStores;
  const icons = [
    '<path d="M5 12 14 3 21 10 12 19 M4 12q4-3 8 3t-4 6Q1 18 4 12ZM10 10l6-6m-3 9 6-6M6 15q3 0 3 3"/>',
    '<path d="m4 9 10-5 7 5-10 6z M4 9l-1 6 8 5 10-5V9m-10 6v5 M9 8l5 3"/>',
    '<path d="M4 21 17 5M8 16Q2 16 4 10Q9 11 8 16ZM12 12Q6 11 9 5q5 2 3 7ZM8 16q6-3 8 2-5 4-8-2ZM12 12q5-4 8 0-4 5-8 0ZM15 8q-1-6 6-6-1 6-6 6Z"/>',
    '<path d="M4 20h16M6 20V5h3v3h6V5h3v15m-8 0v-4a2 2 0 1 1 4 0v4M12 8V2l5 1-5 2"/>',
    '<circle cx="12" cy="12" r="7"/><path d="M1 12h7m8 0h7M12 1v7m0 8v7"/><circle cx="12" cy="12" r="1"/>'
  ].map(path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+path+'</svg>');
  root.innerHTML = `
    <div id="purse" aria-label="City supplies">${goods.map((n,i)=>'<span title="'+n+'">'+icons[i]+'<b id="s'+i+'"></b><span>'+n+'</span></span>').join('')}</div>
    <div id="compass">
      <button id="chart" aria-label="Look around the world map" title="Move the view anywhere on the map"></button>
      <div class="compass-row"><button id="locate" aria-label="Find my city" title="Find my city">${icons[4]}</button><span id="province"></span></div>
    </div>
    <div id="controls"><button id="visit">${icons[3]} Town</button><button id="pace" title="Change travel speed" aria-label="Travel speed">1×</button></div>
    <div id="wet" hidden>Crossing water</div>
    <section id="stop" class="paper" hidden aria-label="Location supplies">
      <button class="shut" id="drop" aria-label="Close location">×</button><small id="kind"></small><h2 id="place"></h2>
      <div id="outlook"></div><div id="load"></div><button id="collect" class="seal"></button>
    </section>
    <div id="square" hidden></div>
    <div id="saying" role="status" hidden></div>
    <section id="district" class="paper" hidden aria-label="City buildings">
      <button class="shut" id="outside" aria-label="Return to map">×</button>
      <small id="serial"></small><h2 id="settlement"></h2>
      <div id="town-stats"></div><div id="choices"></div><div id="detail"></div>
      <div id="result" role="status"></div>
    </section>`;
  let saved, key, world, plots, family, city, frameBox, focus = -1, destination = -1, dismissed = false;
  let previous = '', inTown = false, lastSpeech = '', lastWait = '', lastScale = 0, lastWidth = 0, lastSide = '', endNotice = 0;
  const lots = [], buttons = [];
  const numerals = ['+', 'I', 'II', 'III'];
  const chart = $('chart'), square = $('square'), district = $('district'), speech = $('saying');
  const order = text => window.order(text);
  const perc = n => n*100+'%';
  const clip = (x,y)=>Math.max(0,Math.min(y,x));
  function supplies() {
    goods.forEach((g,i)=>{
      $('s'+i).textContent = saved.stock[i];
      const label=saved.stock[i]===1 && g==='rations' ? 'ration' : g;
      $('s'+i).nextElementSibling.textContent=label;
      $('s'+i).parentNode.setAttribute('aria-label',saved.stock[i]+' '+label);
    });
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
  function chartMap() {
    const dots = world.sites.filter(s=>s.label).map(s=>'<circle cx="'+(s.x-world.west)+'" cy="'+s.y+'" r="42"/>').join('');
    chart.innerHTML = `<svg aria-hidden="true" viewBox="0 0 6908 1728" preserveAspectRatio="none">
      <path fill="#829564" d="M0 0h1180l360 160-750 290-370-50-420 670ZM3410 30l580 60-90 330-380-80-250 390-490-100ZM200 1650l980-50 420 128H0Z"/>
      <path fill="#c7804f" d="M3760 900l980-70 440 190 580-150 460 190 688-170v838H3650l690-590Z"/>
      <path stroke="#598c94" stroke-width="138" fill="none" d="M2240-40q-300 170-150 440t-102 440 10 290-120 190 141 230t0 240"/>
      <g fill="#583a22">${dots}</g>
      <rect id="view-area" fill="#fffbe5" fill-opacity=".28" stroke="#3b281f" stroke-width="40" />
      <circle id="here" r="120" stroke="#fff6ce" stroke-width="48" fill="#952e19"/>
    </svg>`;
    city=$('here'); frameBox=$('view-area');
  }
  function pan(e) {
    const b = chart.getBoundingClientRect();
    const x = clip((e.clientX-b.left)/b.width,1), y = clip((e.clientY-b.top)/b.height,1);
    order('look:'+Math.round(world.west+x*world.wide)+':'+Math.round(y*world.height));
    window.lesson.did.looked = true;
    window.teach();
  }
  chart.onpointerdown = e=>{chart.setPointerCapture(e.pointerId);pan(e);};
  chart.onpointermove = e=>{if(chart.hasPointerCapture(e.pointerId))pan(e);};
  chart.onclick = e=>{if (!e.detail) order('home');};
  $('locate').onclick=()=>order('home');
  $('visit').onclick=()=>order('town:'+family);
  $('outside').onclick=()=>order('town');
  $('pace').onclick=()=>order($('pace').textContent==='1×'?'fast':'normal');
  $('drop').onclick=()=>{dismissed=true;$('stop').hidden=true;};
  window.addEventListener('inkvalley-tell',e=>{if (String(e.detail).startsWith('sent:')) dismissed=false;});
  root.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key))e.stopPropagation();},true);
  function button(text,cl,fn) {
    const b=document.createElement('button');
    b.type='button'; b.className=cl; b.textContent=text; b.onclick=fn;
    return b;
  }
  function makeLots() {
    square.replaceChildren(); $('choices').replaceChildren();
    plots.forEach(([x,y,w,h,sx,sy,sw,sh],i)=>{
      const name = saved.ship[5+i];
      const lot = button('', 'lot', ()=>select(i));
      Object.assign(lot.style,{left:perc(x/1024),top:perc(y/1024),width:perc(w/1024),height:perc(h/1024)});
      lot.title = name;
      if (sw) {
        const art = document.createElement('i');
        art.style.backgroundSize = perc(1448/sw)+' '+perc(1086/sh);
        art.style.backgroundPosition = perc(sx/(1448-sw))+' '+perc(sy/(1086-sh));
        lot.appendChild(art);
      }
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
  function select(i) {
    focus=i; $('result').textContent='';
    render();
    district.scrollTop=i<0?0:district.scrollHeight;
  }
  function render() {
    lastSpeech='';
    $('serial').textContent=saved.count()+' of 5 buildings';
    $('town-stats').textContent='Health '+saved.health()+'    ·    Guard '+saved.guard();
    plots.forEach((p,i)=>{
      const level=saved.levels[i], lot=lots[i], row=buttons[i], name=saved.ship[5+i];
      lot.classList.toggle('built',!!level);
      lot.classList.toggle('added',i>2 && !!level);
      lot.classList.toggle('damaged',i===3 && !level);
      lot.lastChild.textContent=numerals[level];
      lot.setAttribute('aria-label',level ? 'Inspect '+name : (i===3?'Ruins for ':'Site for ')+name);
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
      const action=button('',kind==='upgrade'?'upgrade':'seal',()=>{
        if (!saved.perform(i,kind)) return;
        write();
        if (kind==='build') footprints();
        render();
        notify(kind==='build'?saved.ship[5+i]+(i===3?' rebuilt.':' built.'):kind==='upgrade'?saved.ship[5+i]+' upgraded.':job.effect);
        district.scrollTop=district.scrollHeight;
      });
      action.disabled=!job.allowed;
      action.innerHTML='<strong>'+job.title+'</strong><span>'+describe(job.cost)+'</span>';
      action.title=job.effect;
      if (kind!=='upgrade') {
        const desc=document.createElement('div');
        desc.textContent=job.effect;
        pane.appendChild(desc);
      }
      pane.appendChild(action);
      if (!job.allowed) {
        const explain=document.createElement('div');
        explain.className='short';
        explain.textContent='Need '+describe(job.cost.map((c,j)=>Math.max(0,c-saved.stock[j])))+' more.';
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
    lastScale=0; dismissed=false;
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
  function depot(site,moving,now) {
    if (site!==destination) {destination=site; dismissed=false;lastWait='';}
    const where = world.sites[site];
    if (!where || !where.label || dismissed || inTown) { $('stop').hidden=true; return; }
    const rest=saved.wait(where.id,now);
    const stamp=where.id+'/'+rest+'/'+moving;
    if (stamp!==lastWait) {
      $('kind').textContent=moving?'En route':'Arrived';
      $('place').textContent=where.label;
      $('outlook').textContent=fieldNotes[where.id];
      $('load').textContent=(rest?'Next delivery · ':'')+describe(saved.haul(where.id));
      const take=$('collect');
      take.textContent=rest?'Restocking in '+rest+'s':moving?'Collect on arrival':'Collect supplies';
      take.disabled=!!(moving||rest);
      take.onclick=()=>{
        if (destination!==site || moving || !saved.collect(where.id,Date.now()))return;
        write();depot(site,moving,Date.now());
      };
      lastWait=stamp;
    }
    $('stop').hidden=false;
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
  function frame(x,y,w,h,tx,ty,site,moving,wet,cx,cy,scale,line,sx,sy,fast) {
    if (!saved) return;
    const now=Date.now(), opened=scale>.58;
    if (opened!==inTown) {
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
    const token=[Math.round(x),Math.round(y),Math.round(tx),Math.round(ty),w,h,wet,fast].join('/');
    if (token===previous) return;
    previous=token;
    city.setAttribute('cx',tx-world.west);city.setAttribute('cy',ty);
    frameBox.setAttribute('x',x-world.west-w/2);frameBox.setAttribute('y',y-h/2);
    frameBox.setAttribute('width',w);frameBox.setAttribute('height',h);
    $('province').textContent=(y<864 ? (x<2494?'Copper Ford':'Iron Downs') : (x<2494?'Saltwash':'Ash Fields'));
    $('wet').hidden=!wet;
    if(wet) $('wet').textContent='Wading · '+(family==='beast'?'75%':'45%')+' speed';
    $('pace').textContent=fast?'4×':'1×';
  }
  window.valleyAtlas={start,frame,get active(){return !!saved;}};
}());
