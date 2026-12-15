// 云海争鸣 · 原创五声音阶配乐。只在用户手势后创建声音设备。
// Shared, lazily synthesized samples keep note scheduling off the render loop.
(() => {
  'use strict';
  const rate = 24000, tau = Math.PI*2, sin = Math.sin;
  const cache = new Map(), active = new Set(), recent = new Map();
  let ctx, main, music, effects, timer = 0, tick = 0, next = 0;
  let enabled = true, armed = false, mode = 'lobby', hidden = document.hidden, blurred = false;
  const playable = () => enabled && !hidden && ctx;
  const inScore = () => mode === 'lobby' || mode === 'arena';

  // D3, D5 and D4 roots. The clear plucked attack, resonating string,
  // flute air column and drum head have independent decay curves.
  const bank = {
    zheng: [62, 2.15, (t,a,n) => {
      const p = a + .15*(1-Math.exp(-t*64));
      const body = .42*sin(p)+.17*sin(p*1.003)+.23*sin(p*2.001)*Math.exp(-2.5*t);
      const bridge = .2*sin(3.006*p)+.08*sin(4.019*p)+.06*sin(6.042*p);
      return body*Math.exp(-2.36*t) + bridge*Math.exp(-8.8*t) + .16*n*Math.exp(-205*t);
    }],
    flute: [74, 3.2, (t,a,n) => {
      const p = a + .77*Math.exp(-t*31) + .4*sin(t*33)*Math.min(1,t*3.5);
      const air = .035*n + .013*sin(p*7.05);
      return (.55*sin(p)+.15*sin(2*p)+.075*sin(3*p)+air)*(.88+.07*sin(t*14)+.05*sin(t*33));
    }],
    chime: [74, 1.8, (t,a) =>
      .52*sin(a)*Math.exp(-3*t) + (.21*sin(a*2.006)+.23*sin(a*2.78)+.11*sin(a*4.23))*Math.exp(-7.8*t)],
    drum: [50, .84, (t,a,n) =>
      .84*sin(a*.57 + 15*(1-Math.exp(-41*t)))*Math.exp(-7.3*t) + .23*n*Math.exp(-58*t)],
    wood: [62, .27, (t,a,n) =>
      (.59*sin(a)+.32*sin(1.84*a)+.3*n)*Math.exp(-31*t)],
    rush: [62, .52, (t,a,n) =>
      (n*.56 + .14*sin(a*.59*(1-1.04*t)))*Math.sin(Math.PI*t/.52)**2*Math.exp(-1.8*t)],
    contact: [62, .24, (t,a,n) =>
      (.6*n+.19*sin(a*2.12))*Math.exp(-35*t) + .51*sin(a*(1-.98*t))*Math.exp(-22*t)]
  };
  function sample(name) {
    if (cache.has(name)) return cache.get(name);
    const [root, seconds, wave] = bank[name];
    const buf = ctx.createBuffer(1,Math.round(seconds*rate),rate);
    const data = buf.getChannelData(0), pitch = tau*440*2**((root-69)/12);
    let seed = 7, smooth = 0;
    for (let i=0; i<data.length; i++) {
      seed = Math.imul(1664525,seed)+1013904223 | 0;
      smooth += ((seed/2147483648)-smooth)*(name === 'rush' ? .21 : .62);
      const t = i/rate;
      data[i] = wave(t,t*pitch,smooth)*Math.min(1,i/32,(data.length-i)/410);
    }
    cache.set(name,buf);
    return buf;
  }
  function note(bus, name, pitch, when, length, gain, bend=0) {
    if (active.size >= 32 && bus === music) return;
    const source = ctx.createBufferSource(), env = ctx.createGain();
    const speed = 2**((pitch-bank[name][0])/12);
    source.buffer = sample(name);
    source.playbackRate.setValueAtTime(speed,when);
    if (bend) {
      source.playbackRate.exponentialRampToValueAtTime(speed*2**(bend/12),when+Math.min(.25,length*.65));
    }
    const end = when + length;
    const attack = name === 'flute' ? Math.min(.093,length*.28) : .002;
    const release = Math.min(length*.4,name === 'flute' ? .23 : .075);
    env.gain.setValueAtTime(0,when);
    env.gain.linearRampToValueAtTime(gain,when+attack);
    env.gain.setValueAtTime(gain,end-release);
    env.gain.linearRampToValueAtTime(0,end);
    source.connect(env);
    env.connect(bus);
    const voice = {source,env,bus};
    active.add(voice);
    source.onended = () => {
      source.disconnect();
      env.disconnect();
      active.delete(voice);
    };
    source.start(when);
    source.stop(end+.01);
  }
  // Each entry is one bar. Numbers are half-beats, MIDI pitches and lengths.
  // The melody answers the zheng every other phrase, leaving space for actions.
  const air = [
    [[2,69,2],[4,71,1],[5,74,3]],
    [[0,76,3],[3,74,1],[4,71,2]],
    [[2,69,1],[3,66,1],[4,64,3]],
    [],
    [[0,66,2],[2,69,1],[3,71,2],[5,69,2]],
    [[0,64,1],[1,66,2],[3,69,1],[4,74,4]],
    [[0,71,2],[2,69,2],[5,66,2]],
    [[0,62,4]],
    [],
    [[2,74,1],[3,76,1],[4,78,3]],
    [[0,76,2],[2,71,2],[4,69,3]],
    [],
    [[1,66,1],[2,69,2],[4,71,2],[6,74,2]],
    [[0,76,3],[3,78,1],[4,76,1],[5,74,2]],
    [[0,71,3],[3,69,1],[4,66,2]],
    [[0,62,5]]
  ];
  const strings = [
    [50,57,64,69],[47,54,62,66],[43,50,59,66],[45,52,64,69],
    [47,54,62,66],[42,49,57,64],[43,50,62,69],[45,52,61,64],
    [50,57,66,69],[47,54,62,66],[43,50,59,66],[45,52,64,69],
    [42,49,57,64],[47,54,62,66],[43,50,59,66],[50,57,64,69]
  ];
  function beat(step, at, dt) {
    const arena = mode === 'arena', bar = Math.floor(step/8)%16, i = step%8;
    const chords = strings[bar];
    const pluck = arena ? [0,-1,1,2,0,3,1,2] : [0,1,2,-1,3,-1,2,1];
    if (pluck[i] >= 0 && (arena || i !== 7 || bar%2)) {
      note(music,'zheng',chords[pluck[i]],at,dt*3.7,i===0 ? .39 : i===4 ? .29 : .22);
    }
    if ((!arena || bar%4 < 2) && air[bar].length) {
      for (const [pos,key,length] of air[bar]) {
        if (i === pos) note(music,'flute',key,at,dt*(length+.16),arena ? .21 : .26);
      }
    } else if (!arena && i === 5) {
      // A small sweep of three strings with the last note gently pressed up.
      [64,69,74].forEach((key,j)=>note(music,'zheng',key,at+j*.08,.82,.21,j===2 ? 1 : 0));
    }
    if (arena) {
      if (i === 0 || i === 4 || (i===7 && bar%2===1)) note(music,'drum',i ? 52 : 48,at,.44,i ? .36 : .51);
      if (i === 2 || i === 6) note(music,'wood',65,at,.22,.15);
    } else if (i===0 && bar%4===0) note(music,'chime',81,at,1.5,.09);
  }
  function schedule() {
    timer = 0;
    if (!playable() || !inScore() || ctx.state==='closed') return;
    const now = ctx.currentTime, dt = 30/(mode === 'arena' ? 112 : 78);
    if (next < now-.04) next = now+.02;
    while (next < now+.16) {
      beat(tick,next,dt);
      tick = (tick+1)%128;
      next += dt;
    }
    timer = setTimeout(schedule,75);
  }
  function fade(param, value, time) {
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value,now,time);
  }
  function stop(all=false) {
    clearTimeout(timer);
    timer = 0;
    if (!ctx) return;
    for (const v of active) {
      if (!all && v.bus !== music) continue;
      fade(v.env.gain,0,.009);
      v.source.stop(ctx.currentTime+.045);
    }
    if (all) recent.clear();
  }
  function begin() {
    if (!playable() || !inScore() || timer) return;
    fade(music.gain,mode === 'arena' ? .29 : .49,.16);
    next = ctx.currentTime+.035;
    schedule();
  }
  function unlock() {
    armed = true;
    if (!enabled || hidden) return;
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      try {
        ctx = new Audio({latencyHint:'interactive'});
        main = ctx.createGain();
        main.gain.value = .72;
        music = ctx.createGain();
        music.gain.value = 0;
        effects = ctx.createGain();
        music.connect(main);
        effects.connect(main);
        main.connect(ctx.destination);
        // Two quiet reflections simulate the stone courtyard, without a
        // convolution impulse or a feedback loop.
        for (const delay of [.149,.286]) {
          const echo = ctx.createDelay(1), send = ctx.createGain();
          echo.delayTime.value = delay;
          send.gain.value = delay < .2 ? .115 : .057;
          music.connect(echo);
          echo.connect(send);
          send.connect(main);
        }
      } catch (_) {
        ctx = null;
        return;
      }
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(()=>{});
    begin();
  }
  function scene(nextMode) {
    if (mode === nextMode) return;
    stop();
    if (nextMode !== 'pause' && !(mode === 'pause' && nextMode === 'arena')) tick = 0;
    mode = nextMode;
    if (ctx) fade(music.gain,0,.015);
    begin();
  }
  function set(on) {
    enabled = Boolean(on);
    if (!enabled) {
      stop(true);
      if (ctx) fade(main.gain,0,.008);
    } else if (!hidden && armed) {
      if (ctx) fade(main.gain,.72,.03);
      unlock();
    }
  }
  // Effect tuples: instrument, MIDI key, delay, duration, volume, bend.
  const cues = {
    travel:[['rush',60,0,.8,.32],['zheng',57,0,.7,.38],['flute',69,.15,.82,.3],['chime',76,.34,1,.28],['chime',81,.58,1.2,.25]],
    shrine:[['drum',50,0,.53,.48],['zheng',69,.05,.43,.45],['zheng',76,.14,.36,.38],['chime',81,.19,.9,.34]],
    boon:[['wood',61,0,.16,.27],['chime',69,.04,.38,.31],['chime',74,.14,.47,.28],['chime',78,.22,.8,.28]],
    tap:[['wood',79,0,.11,.25],['zheng',74,0,.14,.22]],
    select:[['zheng',69,0,.4,.35],['zheng',76,.067,.5,.32]],
    skin:[['rush',72,0,.34,.38],['chime',74,.03,.65,.24],['chime',81,.13,.7,.26],['chime',88,.24,.56,.15]],
    start:[['drum',48,0,.8,.58],['zheng',50,0,.75,.42],['zheng',57,.09,.68,.4],['zheng',62,.18,.82,.41],['chime',74,.27,1,.33]],
    cast0:[['rush',76,0,.25,.88],['zheng',76,.013,.23,.28,-5]],
    cast1:[['rush',68,0,.33,.72],['drum',57,.07,.36,.39],['zheng',62,.05,.3,.25,12]],
    cast2:[['rush',58,0,.66,.83],['drum',44,.04,.78,.67],['zheng',57,.08,.42,.44],['zheng',64,.15,.5,.28],['chime',76,.27,.9,.29]],
    hit:[['contact',68,0,.13,.38],['wood',64,.01,.1,.16]],
    hurt:[['contact',53,0,.17,.31],['drum',58,0,.24,.24]],
    kill:[['drum',53,0,.38,.43],['zheng',62,0,.41,.41],['zheng',69,.075,.48,.43],['chime',78,.16,.77,.35]],
    down:[['drum',46,0,.7,.43],['zheng',64,0,.4,.35,-2],['zheng',57,.15,.44,.35],['zheng',50,.31,.76,.4]],
    tower:[['rush',53,0,.81,.72],['drum',43,.03,1,.59],['chime',48,.19,1.1,.31]],
    heal:[['chime',71,0,.62,.26],['chime',78,.11,.59,.21],['flute',81,.17,.58,.19]],
    recall:[['zheng',57,0,.8,.3],['zheng',64,.09,.7,.28],['flute',69,.22,.93,.22,2]],
    buy:[['wood',71,0,.14,.29],['chime',83,.04,.33,.28],['chime',88,.1,.36,.16]],
    level:[['zheng',71,0,.46,.28],['zheng',76,.06,.47,.29],['chime',81,.15,.58,.24]],
    respawn:[['chime',69,0,.66,.3],['zheng',74,.09,.5,.29],['flute',76,.14,.62,.24,2]],
    victory:[['drum',46,0,1,.57],['zheng',50,0,.9,.49],['zheng',57,.12,.73,.39],['zheng',62,.24,.68,.39],
      ['flute',69,.36,.36,.32],['flute',71,.63,.26,.35],['flute',74,.83,1.41,.4],['drum',50,.83,.78,.42],['chime',81,.86,1.3,.37]],
    defeat:[['drum',43,0,.97,.47],['zheng',52,0,.82,.49],['flute',69,.12,.6,.31],['flute',66,.63,.48,.29],
      ['flute',64,1,1.17,.34,-2],['zheng',47,1.18,1.39,.45]]
  };
  const interval = {hit:.115,hurt:.205,select:.075,tap:.05,kill:.19,level:.3,tower:.39};
  function play(key) {
    if (!playable() || !Object.prototype.hasOwnProperty.call(cues,key)) return;
    const now = ctx.currentTime;
    if (now-(recent.get(key) ?? -1) < (interval[key] || .11)) return;
    if ((key==='hit'||key==='hurt') && (active.size>19 || now-(recent.get('cast2') ?? -1)<.29)) return;
    recent.set(key,now);
    if (inScore() && ['start','cast2','kill','down','tower','respawn'].includes(key)) {
      fade(music.gain,.095,.034);
      music.gain.setTargetAtTime(mode==='arena' ? .29 : .49,now+.51,.28);
    }
    for (const [name,pitch,delay,length,level,bend] of cues[key]) {
      note(effects,name,pitch,now+.004+delay,length,level,bend);
    }
  }
  function visibility(hide) {
    if (hide===hidden) return;
    hidden = hide;
    if (!ctx) return;
    if (hidden) {
      stop(true);
      main.gain.cancelScheduledValues(ctx.currentTime);
      main.gain.setValueAtTime(0,ctx.currentTime);
      ctx.suspend().catch(()=>{});
    } else if (enabled) {
      fade(main.gain,.72,.06);
      unlock();
    }
  }
  window.addEventListener('blur',()=>{blurred=true; visibility(true);});
  window.addEventListener('focus',()=>{blurred=false; visibility(document.hidden);});
  document.addEventListener('visibilitychange',()=>visibility(blurred || document.hidden));
  window.addEventListener('pagehide',()=>visibility(true));
  window.addEventListener('pageshow',()=>visibility(blurred || document.hidden));
  globalThis.Music = {unlock,set,scene,play};
})();
