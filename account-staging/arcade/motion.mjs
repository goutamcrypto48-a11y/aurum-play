import { range, rand } from './engine.mjs';
import { canvasArt } from './canvas-art.mjs';
import {racerTilt,roadPhase,impactSpecks,ballTrail} from './neo-motion.mjs';
const gold = '#f3c85e',
  mint = '#36d6ac',
  red = '#ff637e',
  sky = '#58bbff',
  ink = '#322b46',
  white = '#faf8f3';
const clamp = (x, l, h) => Math.min(h, Math.max(l, x));
export function arena(c, title, help, setup) {
  const {
    stage,
    controls,
    stats,
    button,
    on,
    signal,
    msg,
    el,
    intro,
    stopped,
    end,
    beep,
  } = c;
  intro(title, help);
  let canvas = el('canvas', stage);
  const fx=globalThis.aurumFX;
  const splash=stage?.classList?el('div',stage,'','arcade-splash pointer-events-none'):null;
  let bestKey,personalBest;
  function state(name){
    if(!splash)return;
    stage.dataset.transport=name;
    splash.hidden=name==='playing'||name==='finished';
    if(splash.hidden)return;
    const paused=name==='paused';
    splash.replaceChildren();
    const eyebrow=el('small',splash,paused?'PAUSED':'READY');
    fx?.decorate(eyebrow,paused?'Pause':'Play');
    el('strong',splash,title);
    el('span',splash,paused?'Resume when ready':'Choose speed, then press Start');
    fx?.enter(splash);
  }
  function impact(){
    fx?.impact(canvas);beep('impact');
  }
  canvas.width = 720;
  canvas.height = 720;
  canvas.setAttribute('aria-label', title + ' playfield');
  let g = canvas.getContext('2d');
  g.scale(2, 2);
  const art = canvasArt(g, c.canvasNumber);
  function rect(x, y, w, h, color = gold) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }
  function circle(x, y, r, color = gold) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  function line(x, y, a, b, width, color = gold) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(a, b);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  function label(t, x, y, size = 16, color = white) {
    g.fillStyle = color;
    g.font = 'bold ' + size + 'px system-ui';
    g.textAlign = 'center';
    g.fillText(t, x, y);
  }
  // One input ending must not cancel a second finger or a held keyboard key.
  const sources = new Map(), held = new Set(),
    press = {},
    keys = {
      ArrowLeft: '←',
      ArrowRight: '→',
      ArrowUp: '↑',
      ArrowDown: '↓',
      ' ': 'action',
    };
  const normalRate = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1.1;
  let playing = false,
    frame = 0,
    rate = normalRate,
    started = false,
    tap,
    move,
    release,
    raf,
    score = 0,
    last,
    dt = 0,
    info = '';
  function clearInput(){sources.clear();held.clear();}
  function releaseInput(source){
    const key=sources.get(source);
    if(!sources.delete(source))return;
    for(const other of sources.values())if(other===key)return;
    held.delete(key);
  }
  const hud = (s, desc = '') => {
    if (score !== s || desc !== info) {
      score = s;
      info = desc;
      stats(['Score', score], ['Status', desc || 'Playing']);
    }
  };
  const finish = (s, text = 'Round over') => {
    playing=false;
    clearInput();
    canvas.setAttribute('aria-label',title+' · finished');
    hud(s, 'Finished');
    state('finished');
    end(text + ' · ' + s);
    // A tab-local best is cosmetic and never submitted to account services.
    if(!splash||!Number.isFinite(s)||/stroke|golf/i.test(title+' '+text))return;
    const result=stage.querySelector('.result');
    if(!result)return;
    const improved=s>0&&(personalBest===null||s>personalBest);
    const record=Math.max(personalBest??0,s);
    result.dataset.best=(improved?'New best':'Tab best')+' · '+record;
    if(improved){
      try{sessionStorage.setItem(bestKey,String(s))}catch{}
      fx?.score(stage,true);
    }
  };
  function control(name, fn = () => {}, key = name) {
    let b = button(name, () => {
      if (playing) fn();
    });
    press[key] = fn;
    on(b, 'pointerdown', (e) => {
      if(!playing||stopped())return;
      b.setPointerCapture(e.pointerId);
      sources.set(e.pointerId,key);
      held.add(key);
    });
    for (let evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
      on(b, evt, e => releaseInput(e.pointerId));
  }
  const api = {
    g,
    sprite: (...args) => art.sprite(...args),
    surface: (...args) => art.surface(...args),
    rect,
    circle,
    line,
    label,
    hud,
    finish,
    control,
    held,
    beep,
    impact,
    clamp,
    colors: [gold, mint, red, sky, white],
    aim: (fn, drag, up) => {
      tap = fn;
      move = drag;
      release = up;
    },
    get t() {
      return frame;
    },
  };
  const go = button(
    'Start',
    () => {
      playing = !playing;
      beep(playing?'start':'pause');
      if(!started&&splash){
        bestKey='aurum-best-v1:'+title+':'+rate;
        try{personalBest=Number(sessionStorage.getItem(bestKey))||null}catch{personalBest=null}
      }
      started = true;
      state(playing?'playing':'paused');
      go.textContent = playing ? 'Pause' : 'Resume';
      clearInput();
      aiming=null;
      last = undefined;
      dt = 0;
      difficulty.disabled = true;
      canvas.setAttribute('aria-label',title+(playing?' · playing':' · paused'));
      if (playing) { paint(); request(); }
      else {cancelAnimationFrame(raf);paint();}
    },
    'primary',
  );
  go.dataset.transport='true';
  const difficulty = button('Normal', (b) => {
    rate = rate === normalRate ? 0.75 : rate === 0.75 ? 1.25 : normalRate;
    b.textContent = rate === normalRate ? 'Normal' : rate === 0.75 ? 'Relaxed' : 'Fast';
  });
  const game = setup(api);
  const keyboardAim=tap&&!press.action;
  const cursor={x:180,y:180,shown:false};
  if(keyboardAim&&splash){
    const rules=document.getElementById('game-help');
    if(rules)rules.textContent+=' Aim with W, A, S, D and press Space to tap.';
  }
  function point(e) {
    const b = canvas.getBoundingClientRect();
    return [
      ((e.clientX - b.left) * 360) / b.width,
      ((e.clientY - b.top) * 360) / b.height,
    ];
  }
  let aiming=null;
  on(canvas, 'pointerdown', (e) => {
    if (!playing || aiming!==null) return;
    cursor.shown=false;
    aiming=e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    tap?.(...point(e));
  });
  on(canvas, 'pointermove', (e) => {
    if (playing && aiming===e.pointerId && canvas.hasPointerCapture(e.pointerId)) move?.(...point(e));
  });
  on(canvas, 'pointerup', (e) => {
    if(aiming!==e.pointerId)return;
    aiming=null;
    if (playing) release?.(...point(e));
  });
  for(const event of ['pointercancel','lostpointercapture'])on(canvas,event,e=>{
    if(aiming===e.pointerId)aiming=null;
  });
  on(document, 'keydown', (e) => {
    if(document.getElementById('guide-button')?.getAttribute?.('aria-expanded')==='true'||
       (document.getElementById('round-tools')?.hasAttribute?.('popover')&&document.getElementById('round-tools').matches(':popover-open')))return;
    if(!stopped()&&!e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.target.matches?.('input,textarea,select,[contenteditable]')&&
       (e.code==='KeyP'||(e.key==='Enter'&&!playing&&!e.target.closest?.('button,a')))){
      e.preventDefault();go.click();return;
    }
    if(playing&&!stopped()&&keyboardAim&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&
       !e.target.matches?.('input,textarea,select,[contenteditable]')&&
       ['KeyW','KeyA','KeyS','KeyD','Space'].includes(e.code)){
      e.preventDefault();
      cursor.shown=true;
      const step=e.shiftKey?3:15;
      cursor.x=clamp(cursor.x+step*((e.code==='KeyD')-(e.code==='KeyA')),3,357);
      cursor.y=clamp(cursor.y+step*((e.code==='KeyS')-(e.code==='KeyW')),3,357);
      if(e.code==='Space'&&!e.repeat){tap(cursor.x,cursor.y);release?.(cursor.x,cursor.y)}
      else if(held.has('aim'))move?.(cursor.x,cursor.y);
      if(e.code==='Space'){held.add('aim');sources.set(e.key,'aim')}
      return;
    }
    if (!playing || stopped() || !Object.hasOwn(keys,e.key) || !press[keys[e.key]] ||
        e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select,[contenteditable]')) return;
    e.preventDefault();
    const k = keys[e.key];
    sources.set(e.key,k);
    held.add(k);
    if (!e.repeat) press[k]();
  });
  on(document, 'keyup', (e) => {
    // Space can otherwise click a still-focused Pause button after an aim or shot.
    if(e.code==='Space'&&sources.has(e.key))e.preventDefault();
    releaseInput(e.key);
  });
  const pauseForGuide=()=>{if(playing&&!stopped())go.click();};
  on(document.getElementById('guide-button'),'click',pauseForGuide);
  on(document,'visibilitychange',()=>{if(document.hidden)pauseForGuide()});
  on(window, 'blur', () => {
    if (playing && !stopped()) go.click();
  });
  // Cache the static grid and lighting at the game canvas backing resolution.
  const backdrop=document.createElement('canvas');
  backdrop.width=backdrop.height=720;
  const bg=backdrop.getContext('2d');
  bg.scale(2,2);
  function cacheBackdrop(){
    if(art.background(bg)){
      bg.fillStyle='#05051b25';bg.fillRect(0,0,360,360);return;
    }
    const wash=bg.createRadialGradient(180,30,4,180,80,342);
    wash.addColorStop(0,'#22324b');wash.addColorStop(.58,'#161729');wash.addColorStop(1,'#0b0b18');
    bg.fillStyle=wash;bg.fillRect(0,0,360,360);bg.fillStyle='#a4cde12b';
    for(let y=0;y<360;y+=24)for(let x=0;x<360;x+=24)bg.fillRect(x,y,1,1);
  }
  cacheBackdrop();
  function paint() {
    g.drawImage(backdrop,0,0,360,360);
    game.draw();
    if(playing&&cursor.shown){
      const {x,y}=cursor;
      g.save();
      g.shadowBlur=4;g.shadowColor='#08061b';
      g.strokeStyle='#fff8cb';g.lineWidth=2;
      g.beginPath();g.arc(x,y,10,0,Math.PI*2);g.stroke();
      circle(x,y,2,white);g.restore();
    }
    if(splash){
      if(!started&&c.artwork?.naturalWidth){
        const w=c.artwork.naturalWidth,h=c.artwork.naturalHeight;
        g.drawImage(c.artwork,(w-h)/2,0,h,h,0,0,360,360);
      }
      if(!playing)rect(0,0,360,360,started?'#070616a6':'#09062033');
      return;
    }
    if (!started) {
      if(c.artwork?.naturalWidth){
        rect(0,0,360,360,'#141120');
        g.drawImage(c.artwork,0,0,360,225);
        label(title,180,259,21);
        label('Choose speed, then press Start',180,291,15,gold);
        label('Relaxed   /   Normal   /   Fast',180,323,13,'#bfb6d6');
      }else{
        rect(65, 152, 230, 54, '#090715e8');
        label('Press Start to play', 180, 185, 18, gold);
      }
    }else if(!playing&&!stopped()){
      rect(0,0,360,360,'#0a0a1bd9');
      circle(180,121,24,'#302e40');
      rect(172,112,5,18,gold);rect(183,112,5,18,gold);
      label('Paused',180,177,23,gold);
      label('Press Resume to continue',180,201,14);
    }
  }
  function request() {
    raf = requestAnimationFrame((now) => {
      if (stopped() || !playing) return;
      dt += Math.min(80, now - (last ?? now)) * rate;
      last = now;
      const previousFrame = frame;
      while (dt >= 1000 / 60 && !stopped()) {
        dt -= 1000 / 60;
        frame++;
        game.step();
      }
      // On high-refresh displays a callback may have no new simulation frame.
      if (frame !== previousFrame) paint();
      if (!stopped()) request();
    });
  }
  on(signal, 'abort', () => cancelAnimationFrame(raf));
  if(c.artwork)on(c.artwork,'load',()=>{if(!started&&!stopped())paint()});
  state('ready');
  stats(['Score', 0], ['Status', 'Ready']);
  paint();
  art.load(()=>{cacheBackdrop();if(!playing&&!stopped())paint();},signal);
}
export function play(n, c) {
  const names = {
    36: [
      'Snake',
      'Steer with arrows. Eat fruit without touching the walls or your tail.',
    ],
    37: [
      'Brick Breaker',
      'Move the bat left and right. Clear all 32 bricks before losing three balls.',
    ],
    38: [
      'Pong',
      'Move up or down and outplay the right paddle. First to five.',
    ],
    39: [
      'Space Defender',
      'Move and fire to stop the falling crystals. Clear 20 before three escape.',
    ],
    40: [
      'Tower Defense',
      'Tap empty tiles to build towers for 20 stars. Stop three waves before five enemies get through.',
    ],
    41: [
      'Platform Dash',
      'Use arrows and jump to reach the gold flag. Land on floating platforms.',
    ],
    42: [
      'Endless Runner',
      'Jump over obstacles. Every obstacle cleared scores a point.',
    ],
    44: [
      'Stack Tower',
      'Drop each slab onto the previous one. Overhangs fall away.',
    ],
    45: [
      'Fruit Slice',
      'Swipe through fruit, avoiding bombs. Three missed fruit ends the round.',
    ],
    46: [
      'Color Switch',
      'Tap Jump to lift the orb through the matching arc of each rotating gate.',
    ],
    47: [
      'Rhythm Tap',
      'Tap a lane when its note reaches the gold line. Play all 24 beats.',
    ],
    48: [
      'Pinball',
      'Tap the flippers to keep the ball in play. Three balls, ten points per bumper.',
    ],
    49: [
      'Traffic Racer',
      'Steer between traffic. Score one point per overtake.',
    ],
    50: [
      'Kart Racing',
      'Steer around the curved circuit. Stay on track to beat your rival to the finish.',
    ],
    51: [
      'Drift Challenge',
      'Hold a direction through corners. Score for controlled slides on the road. Finish three laps.',
    ],
  };
  return arena({...c, canvasNumber:n}, ...names[n], (a) => {
    const {
      g,
      sprite,
      surface,
      rect,
      circle,
      label,
      line,
      hud,
      finish,
      control,
      held,
      aim,
      impact,
      beep,
    } = a;
    const lr = () => Number(held.has('→')) - Number(held.has('←')),
      horiz = () => {
        control('←');
        control('→');
      };
    let x = 180,
      y = 290,
      vx = 0,
      vy = 0,
      s = 0,
      lives = 3,
      items = [];
    if (n === 36) {
      let body = [149, 148, 147],
        dir = 1,
        next = 1,
        fruit = 155;
      [-18, -1, 18, 1].forEach((d, i) =>
        control(['↑', '←', '↓', '→'][i], () => {
          if (dir !== -d) next = d;
        }),
      );
      return {
        step() {
          if (a.t % Math.max(5, 11 - Math.floor(s / 4))) return;
          dir = next;
          let h = body[0] + dir;
          if (
            h < 0 ||
            h >= 324 ||
            Math.abs((h % 18) - (body[0] % 18)) > 1 ||
            body.slice(0, -1).includes(h)
          ){impact();return finish(s)}
          body.unshift(h);
          if (h === fruit) {
            s++;
            beep('score');
            if (body.length === 324) return finish(s, 'Board full');
            do {
              fruit = rand(324);
            } while (body.includes(fruit));
          } else body.pop();
          hud(s, 'Growing');
        },
        draw() {
          for(let i=body.length-1;i>=0;i--){
            const u=body[i]%18*20+10,v=Math.floor(body[i]/18)*20+10;
            const shade=i?'#36ddb5':gold;
            const prev=body[i+1];
            if(prev!==undefined)line(u,v,prev%18*20+10,Math.floor(prev/18)*20+10,14,shade);
            const angle=dir===1?0:dir===18?Math.PI/2:dir===-1?Math.PI:-Math.PI/2;
            if(sprite(i?'snakeBody':'snakeHead',u-10,v-10,20,20,i?0:angle))continue;
            circle(u,v,9,shade);
            if(i===0){
              const dx=Math.abs(dir)===1?dir:0,dy=dir===18?1:dir===-18?-1:0;
              for(const sign of [-1,1])circle(u+dx*4+dy*4*sign,v+dy*4+dx*4*sign,2,'#1e1728');
            }else circle(u-2,v-3,2,'#e5ffff85');
          }
          const u=fruit%18*20+10,v=Math.floor(fruit/18)*20+10;
          if(!sprite('apple',u-10,v-10,20,20)){
            circle(u,v,10,'#ff497244');circle(u,v,7,red);circle(u-2,v-2,2,'#fff2cc');
            line(u+1,v-5,u+5,v-9,3,mint);
          }
        },
      };
    }
    if (n === 37 || n === 38) {
      let pong = n === 38,
        bat = 180,
        ai = 180,
        opp = 0;
      const calm=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
      const trail=[],impacts=[];
      const wall=g.createLinearGradient(0,0,0,360);
      wall.addColorStop(0,'#1b2847');wall.addColorStop(.58,'#112437');wall.addColorStop(1,'#091722');
      const ballGlow=g.createRadialGradient(-2,-3,0,0,0,9);
      ballGlow.addColorStop(0,'#ffffff');ballGlow.addColorStop(.57,'#fff1c4');ballGlow.addColorStop(1,'#efba65');
      const burst=(u,v,color)=>{
        a.impact();
        if(calm())return;
        impacts.push({x:u,y:v,t:a.t,color});
        if(impacts.length>8)impacts.shift();
      };
      const brickPalette=[['#43d5c4','#11696d'],['#fb9b81','#994656'],['#f5d17e','#a77b32'],['#78bbf5','#365b9b']];
      if (pong) {
        control('↑');
        control('↓');
      } else horiz();
      items = range(32).map((i) => [
        6 + 44 * (i % 8),
        20 + 21 * Math.floor(i / 8),
      ]);
      const serve = () => {
        trail.length=0;impacts.length=0;
        x = 180;
        y = 190;
        vx = pong ? -3.4 : 2.1;
        vy = pong ? 2.5 : -3.4;
      };
      serve();
      return {
        step() {
          if(!calm()){trail.push([x,y]);if(trail.length>5)trail.shift();}
          else trail.length=0;
          while(impacts.length&&a.t-impacts[0].t>=18)impacts.shift();
          x += vx;
          y += vy;
          if (pong) {
            bat = clamp(bat + 5 * (held.has('↓') - held.has('↑')), 34, 326);
            ai += clamp(y - ai, -2.55, 2.55);
            if (y < 7 || y > 353) vy = y < 7 ? Math.abs(vy) : -Math.abs(vy);
            if (
              (vx < 0 && x < 26 && x > 13 && Math.abs(y - bat) < 40) ||
              (vx > 0 && x > 334 && x < 347 && Math.abs(y - ai) < 40)
            ) {
              vy = (y - (vx < 0 ? bat : ai)) * 0.12;
              vx *= -1.045;
              burst(x,y,'#fff1c4');
              beep();
            }
            if (x < 0 || x > 360) {
              if (x < 0) opp++;
              else s++;
              serve();
              if (Math.max(s, opp) >= 5)
                return finish(s, s > opp ? 'Won' : 'Rival won ' + opp);
            }
            hud(s, 'Rival ' + opp);
          } else {
            bat = clamp(bat + 5 * lr(), 36, 324);
            if (x < 7 || x > 353) vx = x < 7 ? Math.abs(vx) : -Math.abs(vx);
            if (y < 7) vy = Math.abs(vy);
            if (vy > 0 && y > 323 && y < 336 && Math.abs(x - bat) < 41) {
              vy = -Math.abs(vy);
              vx = (x - bat) * 0.11;
              burst(x,y,'#74e5d4');
            }
            let j = items.findIndex(
              ([u, v]) => x >= u - 4 && x <= u + 45 && y >= v - 6 && y < v + 22,
            );
            if (j >= 0) {
              burst(items[j][0]+20,items[j][1]+8,brickPalette[Math.floor(items[j][1]/21)]?.[0]||'#f5d17e');
              items.splice(j, 1);
              vy *= -1;
              s += 10;
              beep();
              if (!items.length) return finish(s, 'Board clear');
            }
            if (y > 365) {
              impact();
              if (!--lives) return finish(s);
              serve();
            }
            hud(s, lives + ' balls');
          }
        },
        draw() {
          if(!surface(4))rect(0,0,360,360,wall);
          // Fixed geometry; no animation can alter the existing hit regions.
          g.save();g.strokeStyle='#a3c8dc24';g.lineWidth=1;g.strokeRect(3,3,354,354);g.restore();
          if(pong){
            for(let k=6;k<360;k+=16)line(180,k,180,k+7,1,'#9bbdca54');
            g.save();g.strokeStyle='#a3c8dc35';g.beginPath();g.arc(180,180,32,0,Math.PI*2);g.stroke();g.restore();
            if(!sprite('brick',-19,bat-5,68,10,Math.PI/2)){
              rect(10,bat-34,10,68,'#156e76');rect(11,bat-32,8,64,'#74e5d4');
            }
            if(!sprite('brick',311,ai-5,68,10,Math.PI/2)){
              rect(340,ai-34,10,68,'#97415c');rect(341,ai-32,8,64,'#ffa18c');
            }
          }else{
            items.forEach(([u,v])=>{
              const [top,base]=brickPalette[Math.floor(v/21)]||brickPalette[0];
              if(sprite('brick',u,v-3,40,23)){
                rect(u+4,v+10,32,2,top);return;
              }
              rect(u,v+2,40,14,base);rect(u+1,v,38,12,top);
              rect(u+3,v+1,34,2,'#ffffff55');
              rect(u+3,v+12,34,2,'#00000025');
            });
            if(!sprite('brick',bat-36,327,72,16)){
              rect(bat-36,330,72,10,'#11696d');rect(bat-35,330,70,6,'#74e5d4');
              rect(bat-30,331,60,2,'#e0fff299');
            }
          }
          g.save();
          for(const p of ballTrail(trail,calm())){g.globalAlpha=p.alpha;circle(p.x,p.y,p.r,'#fff1c4');}
          for(const hit of impacts){for(const p of impactSpecks(hit.x,hit.y,a.t-hit.t,calm())){g.globalAlpha=p.alpha;circle(p.x,p.y,p.r,hit.color);}}
          g.restore();
          if(!sprite('pingpong',x-7,y-7,14,14)){
            g.save();g.translate(x,y);circle(0,0,7,ballGlow);circle(-2,-3,1.8,'#ffffffc9');g.restore();
          }
        },
      };
    }
    if (n === 39) {
      horiz();
      let shots = [];
      const fire = () => {
        if (!shots.length || shots.at(-1).y < 285) shots.push({ x, y: 310 });
      };
      control('Fire', fire, 'action');
      return {
        step() {
          x = clamp(x + 4 * lr(), 15, 345);
          if (a.t % 42 === 1) items.push({ x: 18 + rand(324), y: 0 });
          shots.forEach((o) => (o.y -= 7));
          for (let o of items) {
            o.y += 1.2 + s * 0.05;
            let hit = shots.find((q) => Math.hypot(o.x - q.x, o.y - q.y) < 16);
            if (hit) {
              hit.y = -50;
              o.gone = true;
              s++;
              beep();
            } else if (o.y > 332) {
              impact();lives--;
              o.gone = true;
            }
          }
          shots = shots.filter((o) => o.y >= 0);
          items = items.filter((o) => !o.gone);
          hud(s, lives + ' shields');
          if (lives <= 0 || s >= 20)
            finish(s, s >= 20 ? 'Sky clear' : 'Overrun');
        },
        draw() {
          items.forEach((o) => {
            if(sprite('crystal',o.x-15,o.y-15,30,30,Math.sin(o.y/44)*.26))return;
            g.save();g.translate(o.x,o.y);g.rotate(Math.sin(o.y/44)*.26);
            g.fillStyle=red;g.beginPath();g.moveTo(0,-15);g.lineTo(13,0);g.lineTo(0,15);g.lineTo(-13,0);g.closePath();g.fill();
            line(-12,0,0,-14,2,'#ffd6b9');line(0,14,5,-4,3,'#a71c5d');
            circle(0,-3,4,'#fff6bc');g.restore();
          });
          shots.forEach((o) => rect(o.x - 2, o.y, 4, 12, mint));
          line(x,328,x,341+a.t%4,5,'#ff8753');
          if(!sprite('ship',x-19,303,38,38)){
            g.beginPath();g.moveTo(x,307);g.lineTo(x+17,334);g.lineTo(x,328);g.lineTo(x-17,334);g.closePath();
            g.fillStyle=sky;g.fill();line(x,311,x,326,5,white);circle(x,321,3,ink);
          }
        },
      };
    }
    if (n === 40) {
      let stars = 60,
        spawn = 0,
        towers = [],
        rays = [];
      lives = 5;
      let route = (d) =>
        d < 300 ? [d, 90] : d < 480 ? [300, d - 210] : [780 - d, 270];
      aim((x, y) => {
        let u = Math.floor(x / 60) * 60 + 30,
          v = Math.floor(y / 60) * 60 + 30;
        if (
          stars < 20 ||
          v === 90 ||
          v === 270 ||
          (v === 150 && u === 270) ||
          (v === 210 && u === 270) ||
          towers.some((t) => t.x === u && t.y === v)
        )
          return;
        stars -= 20;
        towers.push({ x: u, y: v });
      });
      return {
        step() {
          if (a.t % 72 === 1 && spawn < 24) {
            items.push({ d: 0, hp: 3 + Math.floor(spawn / 8) * 2 });
            spawn++;
          }
          rays = [];
          for (let o of items) {
            o.d += 0.9 + Math.floor(spawn / 9) * 0.2;
            if (o.d > 780) {
              lives--;
              o.hp = 0;
            }
          }
          for (let t of towers) {
            let o = items.find((o) => {
              let [u, v] = route(o.d);
              return o.hp && Math.hypot(t.x - u, t.y - v) < 106;
            });
            if (o && a.t % 24 === 0) {
              rays.push([t.x, t.y, ...route(o.d)]);
              if (!--o.hp) {
                stars += 6;
                s++;
                beep();
              }
            }
          }
          items = items.filter((o) => o.hp);
          hud(s, stars + ' ★ · ' + lives + ' ♥');
          if (lives <= 0 || (spawn === 24 && !items.length))
            finish(s, lives > 0 ? 'Base secure' : 'Base lost');
        },
        draw() {
          for (let i = 0; i < 6; i++)
            for (let j = 0; j < 6; j++)
              rect(i * 60 + 1, j * 60 + 1, 58, 58, '#081b1a30');
          rect(0, 73, 317, 34, ink);
          rect(283, 90, 34, 180, ink);
          rect(0, 253, 317, 34, ink);
          towers.forEach((o) => {
            if(!sprite('turret',o.x-20,o.y-20,40,40)){
              circle(o.x, o.y, 16, mint);
              circle(o.x, o.y, 8, ink);
            }
          });
          items.forEach((o) => {
            let [u, v] = route(o.d);
            if(!sprite('enemy',u-16,v-16,32,32))circle(u, v, 13, red);
            rect(u-9,v-25,18,13,'#09151de6');label(o.hp, u, v - 14, 11);
          });
          rays.forEach((r) => line(...r, 4));
          label(
            'Wave ' + Math.min(3, 1 + Math.floor((spawn - 1) / 8)),
            180,
            32,
          );
        },
      };
    }
    if (n === 41 || n === 42) {
      let runner = n === 42,
        ground = true,
        cam = 0;
      x = 38;
      y = 300;
      if (!runner) horiz();
      control(
        'Jump',
        () => {
          if (ground) {
            vy = -10;
            ground = false;
          }
        },
        'action',
      );
      let platforms = range(15).map((i) => [i * 124, 300 - (i % 3) * 36, 90]);
      return {
        step() {
          let old = y;
          vy += 0.44;
          y += vy;
          ground = false;
          if (runner) {
            if (y >= 300) {
              y = 300;
              vy = 0;
              ground = true;
            }
            if (a.t % 90 === 1) items.push({ x: 370, h: 20 + rand(35) });
            for (let o of items) {
              o.x -= 3 + Math.min(3, s * 0.1);
              if (Math.abs(x - o.x) < 20 && y > 300 - o.h) return finish(s);
              if (o.x < -12) s++;
            }
            items = items.filter((o) => o.x >= -12);
          } else {
            x = clamp(x + 3.5 * lr(), 10, 1800);
            cam = Math.max(0, x - 110);
            for (let [u, v, w] of platforms)
              if (old <= v && y >= v && x >= u && x <= u + w) {
                y = v;
                ground = true;
                vy = 0;
              }
            if (y > 360) return finish(s);
            s = Math.max(s, Math.floor(x / 124));
            if (x > 1750 && ground) return finish(s, 'Flag reached');
          }
          hud(s, runner ? 'Cleared' : 'Platforms');
        },
        draw() {
          if (runner) {
            rect(0, 300, 360, 8, mint);
            items.forEach((o) => {
              if(!sprite('crate',o.x-11,300-o.h,22,o.h))rect(o.x - 10, 300 - o.h, 20, o.h, red);
            });
          } else {
            platforms.forEach(([u, v, w]) => {
              if(!sprite('brick',u-cam,v-3,w,16))rect(u - cam, v, w, 9, mint);
            });
            rect(1755 - cam, 168, 3, 60);
            rect(1755 - cam, 168, 30, 18);
          }
          if(!sprite('runner',x-cam-14,y-30,28,30)){
            rect(x - cam - 10, y - 24, 20, 24, gold);
            circle(x - cam + 4, y - 17, 3, ink);
          }
        },
      };
    }
    if (n === 44) {
      let width = 158,
        left = 101,
        dx = 2;
      x = 0;
      items = [[left, width]];
      const drop = () => {
        let l = Math.max(left, x),
          r = Math.min(left + width, x + width);
        if (r <= l) return finish(s);
        width = r - l;
        left = l;
        items.push([l, width]);
        s++;
        dx = (2 + s * 0.22) * (s % 2 ? -1 : 1);
        x = dx < 0 ? 360 - width : 0;
        hud(s, 'Floors');
      };
      control('Drop', drop, 'action');
      aim(drop);
      return {
        step() {
          x += dx;
          if (x <= 0 || x + width >= 360) {
            dx = -dx;
            x = clamp(x, 0, 360 - width);
          }
        },
        draw() {
          let stack = items.slice(-13);
          stack.forEach(([l, w], i) => {
            if(!sprite('brick',l,307-i*21,w,25))rect(l, 310 - i * 21, w, 19, i % 2 ? mint : sky);
          });
          if(!sprite('brick',x,307-stack.length*21,width,25))rect(x, 310 - stack.length * 21, width, 19);
          line(x,310-stack.length*21,x+width,310-stack.length*21,2,gold);
        },
      };
    }
    if (n === 45) {
      let cut = (u, v) => {
        for (let o of items)
          if (!o.gone && Math.hypot(u - o.x, v - o.y) < 29) {
            if (o.bomb) return finish(s, 'Bomb');
            o.gone = true;
            s++;
            beep();
          }
      };
      aim(cut, cut);
      return {
        step() {
          if (a.t % 41 === 1)
            items.push({
              x: 60 + rand(240),
              y: 360,
              v: -9 - rand(3),
              dx: (rand(5) - 2) * 0.5,
              bomb: rand(6) === 0,
            });
          for (let o of items) {
            o.x += o.dx;
            o.y += o.v;
            o.v += 0.2;
            if (o.y > 380 && !o.gone && !o.bomb) lives--;
          }
          items = items.filter((o) => !o.gone && o.y <= 380);
          hud(s, lives + ' lives');
          if (lives <= 0) finish(s);
        },
        draw() {
          items.forEach((o) => {
            if(!sprite(o.bomb?'bomb':o.dx>0?'apple':'orange',o.x-23,o.y-23,46,46))
              label(o.bomb ? '💣' : o.dx > 0 ? '🍏' : '🍊', o.x, o.y + 12, 36);
          });
        },
      };
    }
    if (n === 46) {
      let ring = 155,
        phase = 0,
        palette = [red, mint, sky, gold],
        idx = 0;
      control('Jump', () => (vy = -4.8), 'action');
      aim(() => (vy = -4.8));
      return {
        step() {
          phase += 0.014 + s * 0.001;
          vy += 0.16;
          y += vy;
          if (y > 310) {
            y = 310;
            vy = 0;
          }
          if (Math.abs(Math.abs(y - ring) - 67) < 11) {
            let theta =
              ((y > ring ? Math.PI / 2 : Math.PI * 1.5) -
                phase +
                20 * Math.PI) %
              (2 * Math.PI);
            if (Math.floor(theta / (Math.PI / 2)) !== idx) return finish(s);
          }
          if (y < ring - 82) {
            s++;
            idx = rand(4);
            phase = 0;
            y = 290;
            vy = 0;
            beep();
          }
          hud(s, 'Gates');
        },
        draw() {
          for (let i = 0; i < 4; i++) {
            g.beginPath();
            g.strokeStyle = palette[i];
            g.lineWidth = 10;
            g.arc(
              180,
              ring,
              67,
              phase + (i * Math.PI) / 2,
              phase + ((i + 1) * Math.PI) / 2,
            );
            g.stroke();
          }
          circle(180, y, 8, palette[idx]);
        },
      };
    }
    if (n === 47) {
      let notes = range(24).map((i) => ({ lane: rand(4), t: 120 + i * 32 })),
        hit = (i) => {
          let o = notes.find(
            (o) => !o.done && o.lane === i && Math.abs(a.t - o.t) <= 9,
          );
          if (o) {
            s += Math.abs(a.t - o.t) <= 3 ? 100 : 50;
            o.done = true;
            beep();
          }
        };
      ['←', '↑', '↓', '→'].forEach((k, i) => control(k, () => hit(i)));
      aim((u) => hit(Math.floor(u / 90)));
      return {
        step() {
          if (a.t % 32 === 24) beep();
          hud(s, '24 beats');
          if (a.t > 880) finish(s, 'Track complete');
        },
        draw() {
          for (let i = 1; i < 4; i++) rect(i * 90, 0, 2, 360, ink);
          rect(0, 294, 360, 6);
          for (let o of notes)
            if (!o.done){
              if(sprite('brick',o.lane*90+8,286+(a.t-o.t)*3,74,23)){
                rect(o.lane*90+14,299+(a.t-o.t)*3,62,3,[red,mint,sky,gold][o.lane]);continue;
              }
              rect(
                o.lane * 90 + 8,
                290 + (a.t - o.t) * 3,
                74,
                13,
                [red, mint, sky, gold][o.lane],
              );
            }
        },
      };
    }
    if (n === 48) {
      let bump = [
          [90, 135],
          [270, 135],
          [180, 72],
          [180, 205],
        ],
        flip = [0, 0];
      const serve = () => {
        x = 325;
        y = 250;
        vx = -2.1;
        vy = -8;
      };
      serve();
      ['←', '→'].forEach((k, i) => control(k, () => (flip[i] = 10)));
      return {
        step() {
          vy += 0.115;
          x += vx;
          y += vy;
          if (x < 10 || x > 350) {
            vx = x < 10 ? Math.abs(vx) : -Math.abs(vx);
            x = clamp(x, 10, 350);
          }
          if (y < 10) {
            y = 10;
            vy = Math.abs(vy);
          }
          for (let [u, v] of bump) {
            let d = Math.hypot(x - u, y - v) || 1;
            if (d < 33) {
              vx = ((x - u) * 6) / d;
              vy = ((y - v) * 6) / d;
              x = u + vx * 5.6;
              y = v + vy * 5.6;
              s += 10;
              beep();
            }
          }
          let i = x < 180 ? 0 : 1;
          if (y > 280 && y < 330 && vy > 0) {
            if (flip[i]) {
              vy = -8.4;
              vx = i ? -3 : 3;
            } else if (Math.abs(x - 180) > 98) {
              vx = i ? -3 : 3;
              vy = -3;
            }
          }
          flip = flip.map((z) => Math.max(0, z - 1));
          if (y > 370) {
            if (!--lives) return finish(s);
            serve();
          }
          hud(s, lives + ' balls');
        },
        draw() {
          bump.forEach(([u, v]) => {
            if(!sprite('malletRed',u-24,v-24,48,48)){
              circle(u, v, 24, red);
              circle(u, v, 16, ink);
            }
          });
          for (let i of [0, 1]) {
            line(i * 360, 266, i ? 278 : 82, 300, 10, sky);
            line(
              i ? 278 : 82,
              300,
              i ? 194 : 166,
              flip[i] ? 272 : 327,
              12,
              mint,
            );
          }
          if(!sprite('pingpong',x-9,y-9,18,18))circle(x, y, 9);
        },
      };
    }
    horiz();
    let distance = 0,
      drift = 0;
    const road = (u) =>
      180 + (n === 49 ? 0 : 92 * Math.sin(u / 175) + 24 * Math.cos(u / 71));
    const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
    const asphalt=g.createLinearGradient(0,0,0,360);
    asphalt.addColorStop(0,'#343d45');asphalt.addColorStop(1,'#242c34');
    let raceFinished=false;
    const finishRace=(score,text)=>{
      raceFinished=true;finish(score,text);
      if(!reduced()){
        const burst=c.el('span',c.stage,'🏁','race-finish-burst');
        burst.setAttribute('aria-hidden','true');
        for(let k=0;k<6;k++)c.el('i',burst,'','race-spark');
      }
    };
    const car = (x, y, color, steering=0, player=false) => {
      g.save();g.translate(x,y);g.rotate(racerTilt(steering,reduced()));
      // Visual geometry only: existing hit detection remains unchanged.
      if(sprite(player?(n===50?'kart':'carGold'):color===sky?'kart':'carRed',-13,-20,26,40,Math.PI)){
        if(player&&!reduced()&&!raceFinished&&a.t>0){
          rect(-7,22,3,5+(a.t%4)*2,'#f3c85e99');rect(4,22,3,4+(a.t%3)*3,'#58bbff99');
        }
        g.restore();return;
      }
      rect(-16,-14,6,12,'#090811');rect(10,-14,6,12,'#090811');
      rect(-16,8,6,13,'#090811');rect(10,8,6,13,'#090811');
      rect(-13,-20,26,40,color);
      rect(-11,-17,22,3,white);
      rect(-9,-10,18,14,'#17192d');rect(-8,-9,16,4,'#75a9ce');
      rect(-12,14,7,3,red);rect(5,14,7,3,red);
      rect(-3,-19,6,36,'#ffffff29');
      if(player&&!reduced()&&!raceFinished&&a.t>0){
        rect(-7,22,3,5+(a.t%4)*2,'#f3c85e99');rect(4,22,3,4+(a.t%3)*3,'#58bbff99');
      }
      g.restore();
    };
    return {
      step() {
        let mid = road(distance),
          off = Math.abs(x - mid) > 74;
        vx = n === 51 ? clamp(vx * 0.91 + lr() * 0.42, -4, 4) : lr() * 4;
        x = clamp(x + vx, 14, 346);
        distance += off ? 1 : 3.5;
        if (n === 49) {
          if (a.t % 62 === 1) items.push({ x: 120 + rand(3) * 60, y: -20 });
          for (let o of items) {
            o.y += 3 + Math.min(3, s * 0.12);
            if (Math.abs(x - o.x) < 26 && Math.abs(y - o.y) < 39){impact();return finish(s)}
            if (o.y > 385) s++;
          }
          items = items.filter((o) => o.y <= 385);
          if (off){impact();return finish(s, 'Off road')}
        }
        if (n === 50) {
          s = Math.floor(distance / 10);
          if (distance >= 5400 || a.t >= 1830)
            return finishRace(s, distance >= 5400 ? 'Race won' : 'Rival finished');
        }
        if (n === 51) {
          if (
            !off &&
            Math.abs(vx) > 1.6 &&
            Math.abs(road(distance + 60) - mid) > 16
          )
            drift++;
          s = Math.floor(drift / 3);
          if (distance >= 5400) return finishRace(s, 'Three laps complete');
        }
        hud(
          s,
          n === 49
            ? 'Overtakes'
            : 'Lap ' + Math.min(3, 1 + Math.floor(distance / 1800)),
        );
      },
      draw() {
        const calm=reduced();
        if(!surface(5))rect(0,0,360,360,'#193b35');
        // Independent roadside scenery inspired by the observed pavement/trees.
        // Scenery positions are derived from distance; no RNG or gameplay changes.
        for(let j=0;j<360;j+=6){
          const mid=road(distance+y-j);
          rect(mid-110,j,16,6,'#73827e');rect(mid+94,j,16,6,'#73827e');
          if(roadPhase(distance,j,24)<1.5){
            rect(mid-110,j,16,1,'#bac5be66');rect(mid+94,j,16,1,'#bac5be66');
          }
        }
        for(let i=0;i<5;i++){
          const sy=roadPhase(distance*.7,i*76,360),mid=road(distance+y-sy);
          for(const side of [-1,1]){
            const u=mid+side*126;
            if(sprite('tree',u-13,sy-14,26,26))continue;
            circle(u+2,sy+5,11,'#0c2424a6');
            rect(u-2,sy-4,4,15,'#71593b');
            circle(u,sy-5,10,'#337a5c');circle(u-3,sy-8,6,'#6cba76');
          }
        }
        for (let j = 0; j < 360; j += 4) {
          const u = road(distance + y - j);
          rect(u - 92, j, 184, 4, asphalt);
          const curb=roadPhase(distance,j,32)<16?'#e16b60':'#e7e8df';
          rect(u - 94, j, 4, 4, curb);
          rect(u + 90, j, 4, 4, curb);
          if (roadPhase(distance,j,40)<18)
            for (let d of [-30,30]) rect(u+d,j,2,4,'#ded9efb0');
        }
        if(!calm&&!raceFinished&&a.t>0){
          for(let i=0;i<8;i++){
            const sy=roadPhase(-distance*1.4,i*51,360),mid=road(distance+y-sy),sx=mid+(i%2?1:-1)*(66+i%3*7);
            line(sx,sy,sx,Math.min(360,sy+13+i%3*4),1,'#b8c5ef30');
          }
        }
        if (n === 50)
          car(
            road((a.t * 5400) / 1830) + 28,
            y + distance - (a.t * 5400) / 1830,
            sky,
          );
        items.forEach((o) => car(o.x, o.y, red));
        car(x,y,gold,vx,true);
        if(raceFinished){for(let i=0;i<18;i++)for(let j=0;j<2;j++)rect(18+i*18,24+j*9,18,9,(i+j)%2?'#141120':'#faf8f3');}
      },
    };
  });
}
