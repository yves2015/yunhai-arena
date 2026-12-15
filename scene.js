// Sky court arena. The unit sprites and painted terrain are bundled locally.
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, p) => a + (b - a) * p;
  const teamPaint = [
    { sun: '#eaffff', ice: '#95fffb', light: '#38dfef', main: '#1c9be4', dark: '#14549c', shade: '#163666', ink: '#0c2339' },
    { sun: '#fffde9', ice: '#ffcfac', light: '#ff8569', main: '#ef464f', dark: '#ab254e', shade: '#66223e', ink: '#321d2e' },
  ];
  const gold = '#f1c57c', glint = '#fff0ba', bronze = '#785036';
  const ink = '#182638', stone = '#354663', sky = '#667e93', ivory = '#f5eddc';

  function path(c, points, fill, stroke, weight = 1) {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    if (fill) {
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = weight;
      c.stroke();
    }
  }
  function oval(c, x, y, rx, ry, fill, stroke, weight = 1, from = 0, to = TAU) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, from, to);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = weight;
      c.stroke();
    }
  }
  function gradient(c, x0, y0, x1, y1, ...colors) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function canvas(w, h) {
    const el = document.createElement('canvas');
    el.width = Math.ceil(w);
    el.height = Math.ceil(h);
    return el;
  }
  function tile(w, h, centerY, paint, res = 1.6) {
    const bitmap = canvas(w * res, h * res), c = bitmap.getContext('2d');
    c.scale(res, res);
    c.translate(w / 2, centerY);
    c.lineJoin = c.lineCap = 'round';
    paint(c);
    return (ctx, x = 0, y = 0) => ctx.drawImage(bitmap, x - w / 2, y - centerY, w, h);
  }

  function ruin(c) {
    oval(c, 0,4, 56,34, '#151b268c', bronze, 3);
    oval(c, 0,1, 46,27, '#293343b8', stone, 4);
    for (let i = 0; i < 14; i++) {
      const a = TAU * i / 14, x = Math.sin(a) * 47, y = Math.cos(a) * 28, h = 10 + (i % 4) * 7;
      path(c, [x-8,y+3, x-10,y-h*.7, x+3,y-h, x+11,y-8, x+8,y+4], stone, ink, 2);
      path(c, [x-10,y-h*.7, x+3,y-h, x+11,y-8], sky);
    }
  }
  function star(c, x, y, r, color) {
    path(c, [x-r,y, x-r*.17,y-r*.16, x,y-r*1.6, x+r*.17,y-r*.16,
      x+r,y, x+r*.17,y+r*.16, x,y+r*1.6, x-r*.17,y+r*.16], color);
  }
  function textures(atlas) {
    // Two mirrored teams. Rectangle bounds follow the rendered silhouettes,
    // so the larger round core gets more space than a tower or a guard.
    const cut = (row, x, w, width, height, foot) => ctx =>
      ctx.drawImage(atlas,x,row*443,w,443,-width/2,-foot,width,height);
    const shades = new Map();
    return {
      guards: [0,1].map(i => [cut(i,880,450,62,61,55), cut(i,1335,439,59,60,55)]),
      towers: [0,1].map(i => cut(i,555,296,121,187,154)),
      bases: [0,1].map(i => cut(i,0,544,238,204,139)),
      ruin: tile(130,123,74, ruin),
      glow(c, x, y, r, color) {
        let sprite = shades.get(color);
        if (!sprite) {
          sprite = canvas(96,96);
          const ctx = sprite.getContext('2d'), g = ctx.createRadialGradient(48,48,0,48,48,48);
          g.addColorStop(0, color);
          g.addColorStop(.33, color + '77');
          g.addColorStop(1, color + '00');
          ctx.fillStyle = g;
          ctx.fillRect(0,0,96,96);
          shades.set(color, sprite);
        }
        c.drawImage(sprite, x-r,y-r,2*r,2*r);
      }
    };
  }
  function monument(c, art, u, t) {
    const big = u.kind === 'base', p = teamPaint[u.team];
    c.save();
    c.translate(u.x,u.y);
    oval(c, 1, 9, big ? 107 : 55, big ? 54 : 28, '#0b172b4d');
    (big ? art.bases : art.towers)[u.team](c);
    const phase = t * 2.5 + u.x, h = (big ? -89 : -130) + 2 * Math.sin(phase);
    const r = big ? 40 : 21;
    c.globalAlpha = .24 + .12 * Math.sin(phase);
    art.glow(c, 0,h,r*2, p.light);
    c.globalAlpha = 1;
    c.save();
    c.translate(0,h);
    c.rotate(.22 * Math.sin(t * 1.4));
    oval(c, 0,0, r*1.25,r*.44, null, gold+'95', 1.4, 0, Math.PI);
    const a = t * 2;
    oval(c, 0,0, r*1.25,r*.44, null, p.sun, 2.2, a, a+1.3);
    star(c, r*1.25*Math.cos(a), r*.44*Math.sin(a), big ? 7 : 4, glint);
    c.restore();
    for (let i = 0; i < (big ? 12 : 6); i++) {
      const y = ((t * .52 + i * .236) % 1), x = Math.sin(phase * .63 + 15.6 * i) * r * 1.55;
      c.globalAlpha = Math.sin(y * Math.PI);
      star(c,x, -34-y*132, (i % 3)+1.6, p.ice);
    }
    c.restore();
  }

  function ring(c, x, y, r, color, width, start = 0, end = TAU) {
    oval(c,x,y,r,r,null,color,width,start,end);
  }
  // Each hero's area effect has its own silhouette as well as a skin tint.
  function sigil(c, id, color, r, t) {
    c.save();
    const v = r*.82;
    c.globalAlpha = .8*(1-t);
    if (id === 2 || id === 7) {
      // Inward lunar arcs or the spiraling undertow.
      c.rotate(t*(id === 2 ? 2 : -3));
      for (let i=0; i<3; i++) {
        c.rotate(TAU/3);
        c.beginPath();
        c.arc(0,0,v,-1.2,.6);
        c.quadraticCurveTo(v*.97,v*-.48,v*(id === 2 ? .35 : .02),v*(id === 2 ? -.93 : .12));
        c.quadraticCurveTo(v*.77,-v*.21,Math.cos(-1.2)*v,Math.sin(-1.2)*v);
        c.fillStyle = gradient(c,0,0,v,0,color+'00',color,'#e5ffff');
        c.fill();
      }
      if (id === 2) star(c,0,0,r*.36,'#fff5c8');
    } else if (id === 1 || id === 6) {
      for (let i=0; i<11; i++) {
        const x = Math.cos(i*19.7)*v*.86, y = Math.sin(i*15.4)*v*.84;
        const h = 100*(1-t)*(1+i%3*.2);
        path(c,[x,y,x-6,y-13,x-h*.3,y-h,x+5,y-16],color,'#ffe0af',1.5);
        star(c,x,y,8,'#ffeeca');
      }
    } else {
      const count = id === 8 ? 6 : 10;
      c.rotate((id === 0 ? t*2 : -.2*t));
      for (let i=0; i<count; ++i) {
        c.rotate(TAU/count);
        if (id === 0) {
          path(c,[-5,v*.77, -3,v*.45, 0,v*.14, 5,v*.72, 0,v*.8], '#dfffff',color,2);
          path(c,[-12,v*.72, 0,v*.77, 12,v*.72],null,glint,3);
        } else if (id === 3) {
          path(c,[-11,v, -23,v*.71, 2,v*.46, 12,v*.8, 10,v],color,'#fff0d3',2);
          path(c,[-23,v*.71,2,v*.46,-6,v*.86], '#fff7d6');
        } else if (id === 5 || id === 9) {
          c.beginPath();
          c.moveTo(0,v*.12);
          c.bezierCurveTo(-v*.25,v*.41,-v*.17,v*.58,0,v);
          c.bezierCurveTo(v*.17,v*.58,v*.25,v*.41,0,v*.12);
          c.fillStyle = color+'74';
          c.strokeStyle = '#e5ffe3';
          c.lineWidth = 1.6;
          c.fill();
          c.stroke();
        } else if (id === 8) {
          path(c,[0,v, v*.866,-v*.5, -v*.866,-v*.5, 0,v], null,glint,1.4);
        }
      }
    }
    c.restore();
  }
  function spell(c, art, e, sprites) {
    const k = e.kind, x = e.x, y = e.y;
    const t = clamp(e.time / e.duration, 0, 1), fade = 1 - t;
    const r = e.r || 22, color = e.color || teamPaint[e.team].light;
    c.save();
    c.translate(x, y);
    if (k === 'bolt' || k === 'beam' || k === 'dash') {
      const elevation = u => !u ? 33 : u.kind === 'minion' ? 24 : u.kind === 'hero' ? 44 : 103;
      const h = k === 'dash' ? 24 : elevation(e.source);
      const tracking = k === 'bolt' && e.target && e.target.hp>0;
      const dx = (tracking ? e.target.x : e.x2) - x;
      const dy = (tracking ? e.target.y : e.y2) - y + h - (k === 'dash' ? 24 : elevation(e.target));
      const len = Math.hypot(dx,dy);
      if (k === 'dash' && e.source.kind === 'hero') {
        c.save();
        c.scale(dx<0 ? -1 : 1,1);
        for (let i=0; i<3; ++i) {
          const u = i*.25+t*.25;
          c.globalAlpha = fade*(.16+.12*i);
          drawHero(c,sprites,e.source,Math.abs(dx)*u,dy*u);
        }
        c.restore();
      }
      c.translate(0,-h);
      c.rotate(Math.atan2(dy,dx));
      if (k === 'bolt') {
        // Hero projectiles leave the hand at release. The simulation's hit
        // time is unchanged, even for a point-blank or high-speed shot.
        const shot = e.source.kind==='hero';
        const pull = shot ? Math.min(.068,e.duration*.43) : 0;
        if (e.time<pull) { c.restore(); return; }
        const launch = shot ? Math.min(41,len*.6) : 0;
        const travel = mix(launch,len,(e.time-pull)/(e.duration-pull));
        const tail = Math.min(travel-launch,74), speed = clamp(r*.7, 4, 11);
        c.translate(travel,0);
        c.fillStyle = gradient(c, -tail,0, 0,0, color + '00', color);
        c.fillRect(-tail, -speed*.56, tail, speed*1.12);
        art.glow(c,0,0,speed*3.6,color);
        if (shot && (e.source.hero===1 || e.source.hero===8)) {
          path(c,[-21,0,-7,-2,-10,-7,14,0,-10,7,-7,2],ivory,color,1.8);
        } else {
          oval(c,0,0,speed*1.4,speed*.7,'#ffffff',color,2);
          star(c,0,0,speed*.95,'#ffffff');
        }
      } else {
        const w = clamp(r*(k === 'dash' ? .68 : 1), 14, 70);
        c.globalAlpha = .75*fade;
        c.fillStyle = gradient(c, 0,-w, 0,w, color+'00', color, '#ffffff', color, color+'00');
        c.fillRect(0,-w,len,w*2);
        c.globalAlpha = fade;
        for (let i = 0; i < 11; i++) {
          const u = (i*.157 + t * .3) % 1;
          const offset = Math.sin(i*14) * w;
          path(c, [len * u-29,offset, len*u,offset, len*u-8,offset+2], i % 2 ? color : '#ffffff');
        }
        art.glow(c,len,0,w*1.5,color);
        star(c,len,0,w*.55,'#ffffff');
        if (k === 'beam') {
          const pos = len*Math.min(1,t*1.6);
          if (e.source.hero === 2) {
            ring(c,pos-w*.8,0,w,'#f8f3ff',7,-1.65,1.65);
            ring(c,pos-w*.4,0,w*.72,color,4,-1.25,1.25);
          } else if (e.source.hero === 5) {
            for (let i=0; i<7; i++) {
              const at = len*(i+.5)/7;
              const sign = i%2 ? 1 : -1;
              path(c,[at,0,at+8,w*.5*sign,at+39,w*.91*sign,at+25,w*.22*sign],color,'#e7ffe4',1.7);
            }
          } else {
            path(c,[pos-48,0,pos-17,-w*.43,pos+31,0,pos-17,w*.43],'#fff9e9',color,3);
          }
        }
      }
    } else if (k === 'slash' && e.spread) {
      c.globalAlpha = fade;
      c.rotate(e.angle);
      const radius = r*(.6+.4*Math.sqrt(t));
      c.fillStyle = gradient(c, 0,0, radius,0,color+'00',color+'29',color+'72');
      c.beginPath();
      c.moveTo(0,0);
      c.arc(0,0,radius,-e.spread,e.spread);
      c.fill();
      ring(c,0,0,radius,color,5,-e.spread,e.spread);
      ring(c,0,0,radius-5,'#fff',2,-e.spread,e.spread);
    } else if (k === 'slash') {
      c.translate(0,-30);
      if (e.source.kind==='hero') c.globalAlpha=smooth(t/.27);
      c.rotate((e.angle || 0) + .94 - 1.75*t);
      c.scale(.94 + t*.13, .94 + t*.13);
      c.globalAlpha *= 1 - t*t;
      const g = gradient(c, 0,-r,0,r, color+'00',color+'4d',color, '#ffffffef');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0,0,r,-1.43,1.3);
      c.quadraticCurveTo(r*1.21,r*.03,r*.14,-r*.99);
      c.fill();
      ring(c,0,0,r, '#ffffff', 2.6,-.48,1.3);
      ring(c,0,0,r*1.08, color, 1.8,-1,.64);
      star(c,r*Math.cos(1.18),r*Math.sin(1.18),11,'#fff');
    } else if (k === 'telegraph') {
      const danger = teamPaint[e.team];
      const area = e.team ? '#fc4644' : '#40dce9';
      oval(c,0,0,r,r,area+'26', danger.light, 2.3);
      oval(c,0,0,t*r,t*r,area+'55');
      ring(c,0,0,r-1, danger.sun, 3.5,-Math.PI/2,TAU*t-Math.PI/2);
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI*.5);
        path(c, [-10,r+5, 0,r-7, 10,r+5], danger.light, danger.ice, 1);
      }
    } else if (k === 'aoe' || k === 'heal' || k === 'shield') {
      const wave = 1 - fade*fade;
      c.globalAlpha = Math.min(1,fade*2);
      const R = r*(.63+wave*.37);
      oval(c,0,0,R,R,color+'39',color,3.6);
      ring(c,0,0,R*.85, color+'b0',2);
      c.rotate(t*1.3);
      for (let i = 0; i < 8; i++) {
        c.rotate(TAU/8);
        ring(c,0,0,R-4,'#fffee4',1.7,.04,.52);
        path(c,[0,R+11, -4,R, 0,R-11, 4,R], color, '#fffce6', 1.5);
      }
      c.rotate(-t*1.3);
      if (r>105 && e.source.kind === 'hero') sigil(c,e.source.hero,color,R,t);
      c.globalAlpha = fade;
      art.glow(c, 0,0, r, color);
      for (let i = 0; i < 12; i++) {
        const ph = i * 3.44, dx = Math.cos(ph) * ((i%3+2)/5) * R, dy = Math.sin(ph) * R*.85 - t * 57;
        if (k === 'heal') {
          c.fillStyle = '#dcffc0';
          c.fillRect(dx-6,dy-2,12,4);
          c.fillRect(dx-2,dy-6,4,12);
        } else star(c,dx,dy,4+i%4,'#fff');
      }
    } else {
      c.globalAlpha = fade;
      c.translate(0,-24);
      art.glow(c,0,0,r*1.5,color);
      star(c,0,0,Math.min(r,42)*fade,'#fff6e1');
      c.rotate(.73);
      star(c,0,0,Math.min(r,32)*fade,color);
      if (k !== 'hit') ring(c,0,0,r*Math.sqrt(t), color, 4*fade+.2);
      for (let i = 0; i < (k === 'hit' ? 5 : 15); i++) {
        c.rotate(2.4);
        const d = (.7+(i%4)*.25) * r * t;
        path(c, [d,-1.8, d+6+fade*13,0, d,1.8], i%2 ? color : '#fff5d6');
      }
    }
    c.restore();
  }

  function aiming(c, who, aim) {
    const s = Engine.heroes[who.hero].skills[aim.index];
    const len = s.range, r = s.radius;
    const line = '#affffa', fill = '#39e9ec41', edge = '#ffffff';
    const norm = Math.hypot(aim.dx,aim.dy);
    const angle = norm > .001 ? Math.atan2(aim.dy,aim.dx) : Math.atan2(who.dir.y,who.dir.x);
    c.save();
    c.translate(who.x,who.y);
    c.rotate(angle);
    if (len > 0) {
      oval(c, 0,0,len,len,'#67dbfa14','#a2efff95',2);
    }
    if (s.shape === 'area' || s.shape === 'self') {
      oval(c,len,0,r,r,fill,line,3);
      ring(c,len,0,r*.88,edge,1.2);
      path(c, [0,0,len,0], null, line, 2);
      path(c, [len-12,0, len,-12, len+12,0, len,12], edge);
    } else if (s.shape === 'fan') {
      const half = Math.atan2(r,len);
      c.beginPath();
      c.moveTo(0,0);
      c.arc(0,0,len,-half,half);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = line;
      c.lineWidth = 2.6;
      c.stroke();
    } else {
      c.beginPath();
      c.arc(len,0,r,-Math.PI/2,Math.PI/2);
      c.arc(0,0,r,Math.PI/2,Math.PI*1.5);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = line;
      c.lineWidth = 2.4;
      c.stroke();
      path(c,[12,0,len-10,0],null,edge,2);
      path(c,[len-32,-13, len-6,0, len-32,13, len-25,0],edge);
    }
    c.restore();
  }

  function drawText(c, str, x, y, size, color, stroke = 3) {
    c.font = 'bold ' + size + 'px system-ui,"PingFang SC",sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeStyle = '#0a1424ec';
    c.lineWidth = stroke;
    c.strokeText(str,x,y);
    c.fillStyle = color;
    c.fillText(str,x,y);
  }

  const heights = [111,110,114,116,106,114,118,116,110,115];
  const isBuilding = u => u.kind === 'base' || u.kind === 'tower';
  function drawHero(c, sprites, u, x, y) {
    const height = heights[u.hero];
    c.drawImage(layers(sprites,u).idle,x-height/2,y-height,height,height);
  }
  // The original costumes have very different silhouettes. Rig the hand and
  // what's held in it separately for each, in local 240 x 240 atlas coordinates.
  // [shoulder, wrist, point of contact, cutout polygon, sleeve, joint width].
  const rigs = [
    [ // 凌霄 · sweep from the trailing hand
      [[94,114],[72,135],[6,210],[0,142,49,132,63,118,87,129,80,146,64,161,0,232],'#194c5d',24],
      [[134,112],[99,145],[4,228],[0,159,72,134,100,141,108,146,98,161,53,203,0,237],'#862926',27]
    ],
    [ // 朱翎 · bow, with the drawing arm anchored at the chest
      [[153,129],[202,141],[207,142],[149,0,240,0,240,240,153,240,146,202,189,156,177,145,181,132,193,125,179,108,179,82],'#af3325',17],
      [[158,111],[211,116],[217,116],[174,0,240,0,240,240,155,240,154,193,191,139,191,106,187,72],'#8fb0dd',17]
    ],
    [ // 望舒 · open palm / solar disc
      [[188,135],[209,145],[233,157],[199,122,240,122,240,187,214,181,200,160],'#8873bf',20],
      [[161,129],[194,113],[201,87],[180,38,240,38,240,130,179,123,168,115,174,108,169,74],'#ba3721',19]
    ],
    [ // 岩铠 · shield bash
      [[158,139],[189,134],[232,143],[159,122,194,80,240,54,240,223,153,224],'#774429',30],
      [[159,142],[193,141],[236,148],[149,137,175,108,202,82,240,74,240,240,180,230],'#345485',30]
    ],
    [ // 朔影 · inner and outer daggers
      [[188,142],[213,167],[232,218],[199,139,221,129,240,148,240,240,199,218,201,179,197,161],'#3f2861',19],
      [[199,120],[213,126],[236,173],[199,125,217,115,240,133,240,201,209,166],'#786081',19]
    ],
    [ // 鹿音 · staff
      [[157,125],[182,122],[215,70],[119,220,174,128,173,114,185,102,189,56,222,16,240,15,240,130,196,128,172,160,138,222],'#60944d',18],
      [[153,123],[184,115],[209,85],[165,128,179,111,187,78,196,31,240,14,240,178,199,166,188,116,170,133],'#d47586',18]
    ],
    [ // 烬川 · two-handed thrust
      [[167,138],[128,160],[239,205],[9,109,36,115,125,151,140,157,166,159,217,170,240,181,240,226,151,193,124,171,38,138,9,128],'#852b2a',21],
      [[177,121],[150,148],[239,215],[9,76,81,105,140,138,155,137,183,150,240,199,240,234,162,184,141,156,78,121,7,89],'#3a6482',21]
    ],
    [ // 澜歌 · trident
      [[159,128],[191,123],[211,48],[172,185,183,125,176,117,188,112,190,91,178,42,181,0,240,0,240,79,201,103,199,128,180,183],'#4184ca',19],
      [[144,118],[173,108],[214,54],[124,157,163,110,176,97,189,69,179,47,240,9,240,87,191,91,182,116,128,164],'#8849b0',18]
    ],
    [ // 星弦 · articulated crossbow
      [[145,122],[159,138],[233,143],[128,109,156,108,182,75,240,68,240,193,161,187,157,148,140,138,132,129],'#945129',20],
      [[125,108],[148,123],[237,140],[132,106,157,102,184,66,240,71,240,176,153,169,153,141,131,126],'#644295',19]
    ],
    [ // 墨禅 · palm strike
      [[179,114],[198,107],[226,117],[187,94,212,80,240,91,240,147,190,128],'#22695c',31],
      [[184,94],[206,93],[234,89],[194,81,217,60,240,61,240,130,195,113],'#c77b29',33]
    ]
  ];
  // Cuff materials come from the same costume, so each sleeve keeps the
  // detail and lighting of its original fabric as the elbow bends.
  const swatches = [
    [[140,138],[138,105]],[[105,144],[115,131]],[[124,145],[145,135]],
    [[89,82],[105,82]],[[130,132],[126,110]],[[144,124],[135,124]],
    [[84,93],[112,86]],[[139,151],[143,129]],[[107,128],[119,132]],
    [[177,121],[164,150]]
  ];
  const armCache = new WeakMap();
  function layers(sprites,u) {
    const sheet = sprites[u.skin] || sprites[0], id = u.hero;
    let cells = armCache.get(sheet);
    if (!cells) armCache.set(sheet,cells=[]);
    if (cells[id]) return cells[id];
    const [shoulder,wrist,tip,shape,color,width] = rigs[id][u.skin || 0];
    // Isolate each cell once. Multiplying its alpha suppresses the soft
    // matte around the original silhouettes without any GPU readback.
    const w = sheet.width/5, h = sheet.height/2;
    const idle=canvas(w,h), base=idle.getContext('2d');
    base.drawImage(sheet,(id%5)*w,Math.floor(id/5)*h,w,h,0,0,w,h);
    if (id===6 && u.skin) {
      // Petals in the adjacent sprite extend a few texels past its edge.
      base.clearRect(w-7,0,7,h*.65);
    }
    base.globalCompositeOperation='destination-in';
    base.drawImage(idle,0,0);
    const [cx,cy]=swatches[id][u.skin||0];
    const material=canvas(42,42);
    material.getContext('2d').drawImage(idle,(cx-16)*w/240,(cy-16)*h/240,w*32/240,h*32/240,0,0,42,42);
    function layer(body) {
      const el = canvas(w,h), c = el.getContext('2d');
      c.save();
      c.scale(w/240,h/240);
      c.beginPath();
      if (body) c.rect(0,0,240,240);
      c.moveTo(shape[0],shape[1]);
      for(let i=2; i<shape.length; i+=2)c.lineTo(shape[i],shape[i+1]);
      c.closePath();
      c.clip('evenodd');
      c.drawImage(idle,0,0,240,240);
      c.restore();
      return el;
    }
    const torso=layer(true);
    if (id===6 || id===7 || (id===5 && !u.skin)) {
      // Continue the fabric behind long props that cross the tunic.
      const c=torso.getContext('2d');
      c.scale(w/240,h/240);
      c.beginPath();
      c.moveTo(shape[0],shape[1]);
      for(let i=2;i<shape.length;i+=2)c.lineTo(shape[i],shape[i+1]);
      c.closePath();c.clip();
      c.beginPath();
      const seam=id===6 ? (u.skin ? [44,74,150,130,153,159,130,176,52,116] : [36,90,145,136,139,163,96,162,30,141]) :
                 id===5 ? [152,131,189,125,174,181,144,180] :
                 u.skin ? [119,129,185,108,180,134,136,182] : [160,118,199,120,190,179,174,177];
      c.moveTo(seam[0],seam[1]);
      for(let i=2;i<seam.length;i+=2)c.lineTo(seam[i],seam[i+1]);
      c.closePath();c.clip();
      c.globalCompositeOperation='destination-over';
      if(id!==6) c.drawImage(idle,21,0,240,240);
      c.drawImage(idle,0,30,240,240);
      if (id!==6) c.drawImage(idle,0,-20,240,240);
    }
    return cells[id] = {shoulder,wrist,tip,color,width,material,idle,torso,hand:layer(false)};
  }
  const smooth = v => {v=clamp(v,0,1);return v*v*(3-2*v)};
  function motionPose(u,t) {
    const a = u.action;
    if (!a || u.stun>0) return null;
    const cast = a.skill>=0, ult = a.skill===2;
    const length = cast ? (ult ? .63 : .48) : clamp(.88*u.period,.22,u.ranged ? .39 : .49);
    const age = t-a.start;
    if (age<0 || age>=length) return null;
    const phase = age/length, impact = cast ? .34 : u.ranged ? .235 : .305;
    const gather = smooth(phase/(impact*.55)), release = smooth((phase-impact*.55)/(impact*.45));
    const settle = smooth((phase-.48)/.52), wind = gather-release;
    const extend = release-settle;
    const recoil = release * (1-smooth((phase-impact)/.26));
    const aim = Math.atan2(Math.sin(a.angle),Math.abs(Math.cos(a.angle)));
    const sign = Math.cos(a.angle)<0 ? -1 : 1;
    return {wind,extend,recoil,aim,sign,ult,cast,phase,alternate:a.seq%2===0,
      shape:cast ? Engine.heroes[u.hero].skills[a.skill].shape : 'strike'};
  }
  // Shoulder and wrist drive the elbow. The sleeve shortens as it bends, and
  // the cuff/hand stay attached throughout both reach and follow-through.
  function sleeve(c,rig,x,y,power) {
    const {shoulder:[sx,sy],width:w,color,material} = rig;
    const dx=x-sx, dy=y-sy, length=Math.hypot(dx,dy);
    if (length<5 || power<.01) return;
    const bend = Math.min(w*.74,Math.sqrt(Math.max(0,75*75-length*length))*.25);
    const ex = sx+dx*.52-dy*bend/length, ey = sy+dy*.52+dx*bend/length;
    c.save();
    c.globalAlpha *= smooth(power*3);
    path(c,[sx,sy,ex,ey,x,y],null,'#20202c',w+2);
    path(c,[sx,sy,ex,ey,x,y],null,color,w);
    function segment(ax,ay,bx,by,r){
      const l=Math.hypot(bx-ax,by-ay);
      c.save();
      c.translate(ax,ay);
      c.rotate(Math.atan2(by-ay,bx-ax));
      c.beginPath();
      c.moveTo(0,-r);c.lineTo(l,-r*.74);c.arc(l,0,r*.74,-Math.PI/2,Math.PI/2);
      c.lineTo(0,r);c.arc(0,0,r,Math.PI/2,Math.PI*1.5);c.clip();
      const size=Math.max(l+2*r,2.6*r);
      c.drawImage(material,-r,-size*.5,size,size);
      c.fillStyle=gradient(c,0,-r,0,r,'#fff0d060','#9a693b00','#120b257f');
      c.fillRect(-r,-r,size,2*r);
      path(c,[0,-r*.91,l*.72,-r*.76],null,'#ffedc575',1.45);
      c.restore();
    }
    segment(sx,sy,ex,ey,w*.54);
    segment(ex,ey,x,y,w*.48);
    c.translate(x,y); c.rotate(Math.atan2(y-ey,x-ex));
    oval(c,-w*.49,0,w*.21,w*.46,bronze,gold,1.3);
    path(c,[-w*.58,-w*.38,-w*.6,w*.1],null,glint,2);
    c.restore();
  }
  function attackPose(c,art,sprites,u,a,stride,phase) {
    const {aim,wind,extend,recoil,shape,ult,cast,alternate} = a, id=u.hero;
    const rig=layers(sprites,u), [wx,wy]=rig.wrist, [tx,ty]=rig.tip;
    const tipAngle=Math.atan2(ty-wy,tx-wx);
    const heavy=id===3 || id===9, shoot=id===1 || id===8;
    const sweep=id===0 || id===4, reach=cast?1.16:1;
    const up=shape==='self' || shape==='area';
    const dirX=Math.cos(aim), dirY=Math.sin(aim);
    const lunge=u.ranged ? (shoot?-8*recoil:6*extend) : (heavy?17:23)*extend;
    const lift=(up?13:id===4?9:3)*Math.sin(Math.PI*a.phase);
    const lean=(u.ranged ? .056 : heavy ? .115 : .19)*extend-(heavy ? .12 : .09)*wind-(shoot ? .145 : 0)*recoil;
    c.translate((lunge-6*wind)*dirX, (lunge-6*wind)*dirY-lift+3*wind);
    c.rotate(lean+Math.sin(phase)*stride*.024);
    const scale=heights[id]/240;
    c.scale(scale,scale);
    c.translate(-120,-240);

    const power=wind+extend, pitch=clamp(aim,-1.18,1.18);
    let x=wx, y=wy, turn=0;
    if (sweep) {
      const arc=(alternate ? .24 : -.2)*(1-recoil);
      x+=wind*(id===0?-19:-12)+(id===0?(u.skin?68:90):22)*extend*(.45+.55*dirX);
      y+=wind*(id===0?-24:17)+((id===0?17:-21)+dirY*44)*extend;
      turn=wind*.62+(pitch*.86-tipAngle+arc-lean)*extend;
    } else if (heavy) {
      const reachX=(id===3?27:43)*reach;
      x+=reachX*extend*dirX-wind*15;
      y+=dirY*extend*(id===3?33:49)+wind*11;
      turn=(pitch*(id===3 ? .38 : .75)-lean)*extend+wind*.21;
    } else if (shoot) {
      x+=10*wind+9*extend-recoil*13;
      y+=(up?-26:18*dirY)*extend;
      turn=((up?-.39:pitch*.56)-lean-(id===8 ? .19 : .08))*power-.13*recoil;
    } else if (id===6) {
      x+=reach*43*extend*dirX-wind*19;
      y+=(dirY*31+2)*extend+wind*7;
      turn=(pitch*.36-tipAngle*.55-lean)*extend+.22*wind;
    } else {
      const raise=up || ult;
      x+=extend*(raise?-9:25*dirX)-wind*8;
      y-=extend*(raise?39:7-30*dirY)+wind*16;
      turn=(raise?-.35:((id===2 ? .26 : .62)+pitch*.35))*extend-.32*wind;
    }
    const tipX=x+(tx-wx)*Math.cos(turn)-(ty-wy)*Math.sin(turn);
    const tipY=y+(tx-wx)*Math.sin(turn)+(ty-wy)*Math.cos(turn);
    // Distal parts pass behind the silhouette on an upward attack.
    const behind = !up && aim<-.69 && id!==6 && id!==0;
    function arm() {
      c.save();
      c.translate(x,y);
      c.rotate(turn);
      c.drawImage(rig.hand,-wx,-wy,240,240);
      c.restore();
    }
    const farArm = id!==0 && id!==6 && id!==4;
    if (farArm) sleeve(c,rig,x,y,power);
    if (behind) arm();
    c.drawImage(rig.torso,0,0,240,240);
    if (!farArm) sleeve(c,rig,x,y,power);
    if (id===6) {
      const dx=(u.skin?84:48)-wx,dy=(u.skin?113:132)-wy;
      sleeve(c,{...rig,shoulder:u.skin?[105,98]:[66,98]},
             x+dx*Math.cos(turn)-dy*Math.sin(turn),y+dy*Math.cos(turn)+dx*Math.sin(turn),power);
    }
    if (!behind) arm();
    if (id===1) {
      // Bowstring pulls to the drawing hand then snaps forward at release.
      const mx=wx+(u.skin?-79:-88), my=u.skin?104:121;
      const top=u.skin?[190,30]:[158,24], low=u.skin?[168,196]:[151,194];
      c.save();
      c.translate(x,y);
      c.rotate(turn);
      c.globalAlpha*=power;
      const back=1-smooth((a.phase-.16)/.09);
      path(c,[top[0]-wx,top[1]-wy,(mx-wx)*back,(my-wy)*back,low[0]-wx,low[1]-wy],null,glint+'bb',1.8);
      c.restore();
    }
    if (a.phase>.13 && a.phase<.58) {
      // Even a practice swing without a target has a readable release.
      // This cosmetic ribbon follows the wrist and never spawns a hitbox.
      const swing=(a.phase-.13)/.45;
      c.save();
      c.translate(tipX,tipY);
      c.rotate(aim-lean);
      c.globalAlpha*=Math.sin(swing*Math.PI);
      const streak=gradient(c,-92,0,2,0,u.color+'00',u.color,glint);
      if (sweep) {
        c.beginPath();
        c.moveTo(-80,85);
        c.quadraticCurveTo(-18,74,0,0);
        c.quadraticCurveTo(-1,67,-80,85);
        c.fillStyle=streak;
        c.fill();
      } else if (u.ranged && !shoot) {
        c.rotate(swing*2);
        ring(c,0,0,(cast?36:23)*(1.25-.6*swing),u.color,3,.32,4.7);
        star(c,(cast?36:23)*(1.25-.6*swing),0,7,glint);
      } else {
        path(c,[-86,-13,0,-3,9,0,-88,0],streak);
        path(c,[-53,11,-3,5,-1,7,-59,15],streak);
      }
      c.restore();
    }
    if (power>.03) {
      const k=Math.min(1,power*.42+recoil*.58);
      c.globalAlpha = k;
      art.glow(c,tipX,tipY,(cast?64:41)*k,u.color);
      star(c,tipX,tipY,(cast?17:11)*k,ivory);
    }
  }
  function actor(c, art, sprites, u, player, t) {
    const hero = u.kind === 'hero', r = hero ? 43 : u.heavy ? 30 : 23;
    const dir = u.dir;
    const pose = hero && motionPose(u,t);
    const facing = pose ? pose.sign : dir.x < 0 ? -1 : 1;
    const p = teamPaint[u.team];
    const motion = Math.hypot(u.vx, u.vy);
    const stride = Math.min(1,motion / 110);
    const phase = 13*t + u.id * 2.6;
    const attack = hero ? 0 : Math.sin(Math.PI * clamp(u.swing * 4,0,1));
    const leap = Math.abs(Math.sin(phase)) * stride * (hero ? 6 : 4);
    const lunge = (u.ranged ? -6 : 12) * attack;
    c.save();
    c.translate(u.x,u.y);
    oval(c,0,1, r*.92,r*.42, '#07111a70');
    oval(c,0,2, r*.64,r*.29, '#07101a56');
    if (hero) {
      const me = u === player, outline = me ? '#a5ffb2' : p.light;
      oval(c,0,0,r,r*.57, p.light+'27', outline, me ? 3 : 2);
      if (me) {
        oval(c,0,0,r+6,r*.57+4,null,'#082a3fb1',6.5);
        oval(c,0,0,r+6,r*.57+4,null,'#bdffe6',3.1);
        for (const side of [-1,1]) {
          const x=side*(r+5);
          path(c,[x-side*5,0,x,-7,x+side*11,0,x,7],glint,bronze,1.3);
        }
        path(c,[-11,28,0,31,11,28,0,38],glint,'#684828',1.3);
      }
      if (u.haste>0 || u.fury>0 || u.marksman>0) {
        oval(c,0,0,r+9,r*.85,u.color+'40',u.color,2);
        for (let i=0; i<9; i++) {
          const a = TAU*i/9+t*4, h = ((t*1.43+i/9)%1)*75;
          star(c,(r+6)*Math.cos(a),r*.6*Math.sin(a)-h,6,u.color);
        }
      }
      if (stride > .2) {
        for (let i = 0; i < 4; i++) {
          const age = (t*2.8+i*.25)%1;
          c.globalAlpha = .66*(1-age);
          const tx = -dir.x * age*67 + Math.sin(i*4)*12;
          const ty = -dir.y * age*67 - 16*age;
          star(c,tx,ty,5*(1-age),p.ice);
        }
        c.globalAlpha = 1;
      }
    }
    c.save();
    c.translate(dir.x*lunge, dir.y*lunge-leap-attack*4);
    c.scale(facing, 1);
    if (hero) {
      c.translate(0, 3 + Math.sin(t*3+u.hero)*1.5);
      if (pose) attackPose(c,art,sprites,u,pose,stride,phase);
      else {
        c.rotate(Math.sin(phase)*stride*.032);
        drawHero(c,sprites,u,0,0);
      }
    } else {
      if (u.heavy) c.scale(1.28,1.28);
      c.rotate(Math.sin(phase)*stride*.089 + attack * (u.ranged ? -.13 : .21));
      art.guards[u.team][u.ranged ? 1 : 0](c);
    }
    c.restore();
    if (u.shield > 0) {
      const h = hero ? 52 : 28;
      const bg = gradient(c,0,-2*h,0,0, p.light+'66',p.light+'0e',p.light+'55');
      oval(c,0,-h*.77,h*1.12,h*1.16,bg,p.ice,2);
      oval(c,0,-h*.77,h*1.07,h*1.1,null,p.sun,3,t,t+.59);
    }
    if (u.stun > 0) {
      const h = hero ? -99 : -52;
      oval(c,0,h,r*.65,6,null,gold,2);
      for (let i=0; i<3; i++) {
        const a = t*6 + TAU*i/3;
        star(c,Math.cos(a)*r*.65,h+Math.sin(a)*6,6,glint);
      }
    } else if (u.slow > 0) {
      oval(c,0,0,r+2,r*.52,'#6cedff50','#b3fbff',2);
    }
    c.restore();
  }

  function nameplate(c, u, heroPlayer, yOffset, shift) {
    const mine = u === heroPlayer, hero = u.kind === 'hero', big = u.kind === 'base';
    const minion = u.kind === 'minion';
    const width = mine ? 109 : hero ? 95 : minion ? 42 : big ? 144 : 108;
    const h = minion ? 5 : hero ? 10 : 12;
    const x = Math.round(u.x+shift) - width/2;
    const y = Math.round(u.y) - yOffset;
    const fraction = clamp(u.hp/u.maxHp,0,1);
    const p = teamPaint[u.team];
    if (minion && fraction >= 1) return;
    const color = mine ? '#53f49b' : u.team === 1 ? '#fe5c67' : '#43c9ff';
    const shadow = mine ? '#0f783e' : p.dark;
    const border = mine ? '#e8ffbf' : big ? gold : '#182134';
    const pad = minion ? 1.5 : 2;
    c.fillStyle = '#0c1825e3';
    c.fillRect(x-pad,y-pad,width+pad*2,h+pad*2);
    if (!minion) {
      c.strokeStyle = border;
      c.lineWidth = mine ? 1.6 : 1;
      c.strokeRect(x-pad,y-pad,width+pad*2,h+pad*2);
    }
    c.fillStyle = shadow;
    c.fillRect(x,y,width*fraction,h);
    c.fillStyle = color;
    c.fillRect(x,y,width*fraction,h*.74);
    c.fillStyle = '#ffffff71';
    c.fillRect(x,y,width*fraction,1.6);
    if (minion) return;
    if (hero) {
      c.fillStyle = '#0e1b344a';
      for (let i=1; i<5; i++) c.fillRect(x+width*i/5,y,1,h);
      if (u.shield>0) {
        c.fillStyle = '#fff6dc';
        c.fillRect(x,y+h-2,width*Math.min(1,u.shield/u.maxHp),3);
      }
      const cy = y+h/2;
      oval(c,x-8,cy,12.5,12.5,'#102439',mine ? glint : p.light,2);
      drawText(c,u.level,x-8,cy+.3,16,ivory,2);
      if (mine) {
        const mid=x+width*.5;
        path(c,[mid-42,y-2,mid-35,y-28,mid+35,y-28,mid+42,y-2],'#071f32c9');
        path(c,[x-23,y-27,x-9,y-21,x+5,y-27,x-9,y-10],gold,'#543624',2);
        path(c,[x-22,y-26,x-9,y-17,x+4,y-26,x-9,y-22],glint);
      }
      drawText(c,u.name,x+width/2,y-16,mine ? 22 : 19,mine ? '#fff0b9' : '#ffffff',4);
    } else {
      const cy = y+h/2;
      path(c, [x-13,cy,x-1,cy-11,x+10,cy,x-1,cy+11], p.dark,gold,1.5);
      path(c, [x-7,cy,x-1,cy-6,x+5,cy,x-1,cy+6],p.ice);
      if (u.locked) {
        const bx = x+width;
        oval(c,bx,cy,14,14,ink,gold,1.5);
        ring(c,bx,cy-3,5,glint,3,-Math.PI,0);
        c.fillStyle = glint;
        c.fillRect(bx-7,cy-3,14,10);
        c.fillStyle = bronze;
        c.fillRect(bx-1.5,cy,3,5);
      }
    }
  }

  function ground(c, u, g) {
    const p = teamPaint[u.team], t = g.time;
    const me = g.player, enemy = u.team !== me.team;
    if (isBuilding(u)) {
      const r = u.range + me.r;
      const dist = Math.hypot(u.x-me.x,u.y-me.y);
      if (enemy && dist < r+220 && u.hp>0) {
        const dangerous = u.target === me;
        const active = dist <= r && me.hp>0;
        const line = dangerous ? '#ff604e' : active ? '#ffd890' : '#ffab80b0';
        const dangerFill = dangerous ? '#ff1d222b' : '#ff773611';
        oval(c,u.x,u.y,r,r,dangerFill,line,dangerous ? 4 : 2.5);
        if (dangerous) {
          path(c,[u.x,u.y-97,me.x,me.y-40],null,'#ff775b',3);
          // Warn outside the silhouette even under the largest shield.
          for(let j=0;j<4;j++){
            const a=t*.9+j*Math.PI/2;
            ring(c,me.x,me.y-39,65,'#8b1326',7,a,a+.79);
            ring(c,me.x,me.y-39,65,'#ffbc75',3,a,a+.79);
          }
        }
      } else if (u.kind === 'base' && !enemy && dist < 360 && me.hp < me.maxHp) {
        ring(c,u.x,u.y,220,p.light+'68',3,t,t+4.8);
      }
    }
    if (u.recall>0) {
      oval(c,u.x,u.y,62,62,p.light+'49',p.light,2);
      const k = clamp(1-u.recall/3,0,1);
      ring(c,u.x,u.y,60,p.sun,4,-Math.PI/2,k*TAU-Math.PI/2);
      const light = gradient(c,0,u.y,0,u.y-200,p.light+'7a',p.light+'00');
      c.fillStyle = light;
      c.fillRect(u.x-52,u.y-200,104,201);
      for(let i=0; i<3; i++) {
        const a = (t*1.8+i/3)%1;
        oval(c,u.x,u.y-146*a,47,25,null,'#affcff9e',2.6);
      }
    }
  }

  // Lighting is painted once per encounter. The expedition climbs from
  // a moonlit ford into a turquoise gale and a warm, ember-filled summit.
  const skies = [
    ['#10375210','#09294228','#0616279a','#ffdfeb','#ffbfc9','#ffef97'],
    ['#13246520','#171e6552','#060e3cb3','#d8eeff','#c3aafd','#8defff'],
    ['#04434d0d','#0455553a','#041c39a8','#cefff5','#a3ebbd','#8fffea'],
    ['#c4650212','#9b3c173a','#3d1526b8','#ffd185','#ffa678','#ffb750']
  ];
  function lightMap(stage) {
    const image = canvas(384,384);
    const c = image.getContext('2d'), sky = skies[stage] || skies[0];
    const grad = c.createRadialGradient(192,192,18,192,192,268);
    grad.addColorStop(0,sky[0]);
    grad.addColorStop(.61,sky[1]);
    grad.addColorStop(1,sky[2]);
    c.fillStyle=grad;
    c.fillRect(0,0,384,384);
    return image;
  }

  const beacon = ['#7af7ff','#ff917e'];
  function skySeal(c,x,y,r,paint) {
    c.save();
    c.translate(x,y);
    c.scale(r,r);
    path(c,[0,-1.07,.23,-.25,1,0,.23,.25,0,1.07,-.23,.25,-1,0,-.23,-.25],paint,'#071d35',.11);
    path(c,[0,-.44,.14,0,0,.44,-.14,0],'#fffbd9');
    c.restore();
  }
  function shrineGround(c,art,g) {
    const a = g.shrine, {x,y,r,active,progress,contested,team} = a;
    const color = beacon[team] || '#ffe395';
    const t = g.time, spin = t*.24, pulse = .5+.5*Math.sin(t*2.9);
    c.save(); c.translate(x,y);
    if (!active) {
      ring(c,0,0,r,'#0c224056',3);
      ring(c,0,0,r,color+'9d',3,-Math.PI/2,-Math.PI/2+TAU*(1-a.remaining/22));
      c.restore();
      return;
    }
    oval(c,0,0,r,r,'#0b2d4c4f','#08233eae',9);
    ring(c,0,0,r,color,3.8);
    if (contested) {
      ring(c,0,0,r,beacon[0],6,spin,spin+Math.PI);
      ring(c,0,0,r,beacon[1],6,spin+Math.PI,spin+TAU);
    }
    const glow = color+'91';
    ring(c,0,0,r-17,glow,1.6);
    for (let i=0;i<8;i++){
      c.save();c.rotate(spin+i*Math.PI/4);
      const k = i%2 ? 6 : 11;
      path(c,[r-k-4,0,r,-k*.56,r+k+4,0,r,k*.56],color,ink,1.65);
      path(c,[r-32,0,r-24,0],null,color,2.8);
      if (i%2===0) {
        const inner = (r-36)*.7;
        path(c,[inner*.38,inner*.38,r-41,0,inner*.38,-inner*.38],null,glow,2);
        ring(c,0,0,r-27,glow,1.8,.09,.55);
      }
      c.restore();
    }
    if (team!==null && progress>0) {
      ring(c,0,0,r-10,ink+'af',8);
      ring(c,0,0,r-10,color,7.6,-Math.PI/2,-Math.PI/2+TAU*progress);
    }
    art.glow(c,0,0,74+8*pulse,color);
    ring(c,0,0,47,color+'a4',2.1);
    skySeal(c,0,0,35+4*pulse,color);
    c.restore();
  }

  // The objective cue stays outside the skill, map and joystick zones.
  // It is part of the canvas and has no tap handler.
  function shrineGuide(c,scene,g) {
    const a=g.shrine;
    if (!a || g.player.hp<=0) return;
    const {w,h}=scene, sx=a.x-scene.x, sy=a.y-scene.y;
    const color = a.contested ? '#ffce87' : beacon[a.team] || '#ffe395';
    if (sx<0 || sy<0 || sx>w || sy>h) {
      if (!a.active) return;
      const player=g.player, dx=a.x-player.x, dy=a.y-player.y;
      const ratio=1/Math.max(Math.abs(dx)/(.24*w),Math.abs(dy)/(.24*h),1);
      const x=scene.x+w*.49+dx*ratio, y=scene.y+h*.485+dy*ratio;
      if (Math.hypot(x-player.x,y-player.y+46)<118) return;
      c.save();
      c.translate(x,y);
      oval(c,0,0,22,22,'#051f35e3',color,2.3);
      skySeal(c,0,0,15,color);
      c.rotate(Math.atan2(dy,dx));
      path(c,[24,-12,45,0,24,12,29,0],color,'#0c2135',2);
      c.restore();
      drawText(c,'星阵',x,y+(dy>0?-38:40),20,color,4);
      return;
    }
    const caption = !a.active ? Math.ceil(a.remaining)+' 秒' :
      a.contested ? '争夺中' : a.team===null ? ['','入阵回复','入阵召兵','入阵破城'][g.stage] :
      (a.team===0?'我方 ':'敌方 ')+Math.floor(a.progress*100)+'%';
    const width = a.active ? 114 : 78;
    const space = (x,y) => {
      const px=(x-scene.x)/w, py=(y-scene.y)/h;
      return px>.23 && px<.75 && py>.19 && py<.87 &&
        !g.heroes.some(u=>u.hp>0 && Math.abs(u.x-x)<109 && u.y>y-39 && u.y<y+154);
    };
    let x=a.x, y=a.y+a.r+29;
    if (!space(x,y)){
      y=a.y-a.r-28;
      if(!space(x,y)) {
        y=a.y;
        x=a.x+a.r+width*.5+19;
        if(!space(x,y)) {
          x=a.x-a.r-width*.5-19;
          if (!space(x,y)) return;
        }
      }
    }
    c.save();
    c.translate(x,y);
    path(c,[-width/2-12,0,-width/2,-17,width/2,-17,width/2+12,0,width/2,17,-width/2,17],'#061c30d9',color+'a9',1.8);
    drawText(c,caption,0,1,21,color,2);
    c.restore();
  }

  const WORLD = 3000;
  function cameraAxis(p, size, nearPad, farPad, focus) {
    // Keep the player out from under the touch pads even at the map edge.
    const min = Math.min(0,p-nearPad), max = Math.max(WORLD-size,p+farPad-size);
    return clamp(p-size*focus,min,max);
  }
  // Registration of the painted arenas. The untrimmed outer mountains also
  // cover the small camera overscan when following players along side lanes.
  const teamRect = {x:65,y:47,w:1120,h:1130};
  const duelRect = {x:17,y:5,w:1220,h:1199};
  const river5 = [[301,296],[323,340],[367,389],[387,442],[457,462],[551,526],[672,700],[766,751],[818,771],[844,813],[921,878],[936,945],[985,981]];
  const river1 = [[106,538],[152,559],[224,563],[266,564],[320,572],[357,596],[399,612],[445,624],[506,614],[717,620],[774,637],[828,624],[861,650],[918,668],[984,686],[1025,692],[1116,663]];
  function atmosphere(c, scene, mode, t) {
    const {x,y,w,h} = scene;
    const river = mode === 1 ? river1 : river5, rect = mode === 1 ? duelRect : teamRect;
    const stage=scene.game.stage, sky=skies[stage] || skies[0];
    const wind=stage===2 ? 71 : stage===3 ? -23 : 31;
    c.drawImage(scene.light,x,y,w,h);
    for (let i = 0; i<river.length; ++i) {
      const a = t*1.7 + i*26.31;
      const x1 = (river[i][0]-rect.x)*WORLD/rect.w+19*Math.sin(a);
      const y1 = (river[i][1]-rect.y)*WORLD/rect.h+7*Math.cos(a);
      if (x1<x-48 || y1<y-20 || x1>x+w+48 || y1>y+h+20) continue;
      const phase = (a*.39)%1;
      c.globalAlpha = Math.sin(phase*Math.PI)*.73;
      oval(c,x1,y1,41*phase,13*phase,null,'#c6ffff',1.7,.7,2.7);
      star(c,x1,y1,6*phase+3,'#fffde1');
    }
    // Windborne petals and small fireflies. Deterministic world positions
    // keep these independent of camera motion, frame rate and pausing.
    for (let i=1; i<=170; ++i) {
      const a = t*.85+i*4.31;
      const px = (i*953 + (t*wind)%3370+3370)%3370 - 166 + Math.sin(a)*21;
      const py = (i*2147 + i*i*13 + (t*(stage===3 ? -39 : 16))%3240 + 3240)%3240 - 120 + Math.cos(a*2.17)*6;
      if (px<x-12 || py<y-12 || px>x+w+12 || py>y+h+12) continue;
      c.globalAlpha = .51+.32*Math.sin(a);
      if (i%3===0) {
        oval(c,px,py,2.7,2.7,'#fffecd');
        scene.tiles.glow(c,px,py,17,sky[5]);
      } else {
        c.save();
        c.translate(px,py);
        c.rotate(a);
        if (stage===1) star(c,0,0,3.2+1.5*Math.sin(a),sky[3]);
        else oval(c,0,0,stage===2 ? 8 : 5.7,1.9+Math.cos(a)*1.2,i%2 ? sky[3] : sky[4]);
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }
  function mapGround(c, art, mode, x, y, w, h) {
    const atlas = mode === 1 ? art.duel : art.map;
    const bounds = mode === 1 ? duelRect : teamRect;
    const scale = atlas.width / 1254;
    const u = (bounds.x+x/WORLD*bounds.w)*scale;
    const v = (bounds.y+y/WORLD*bounds.h)*scale;
    const dw = w/WORLD*bounds.w*scale, dh = h/WORLD*bounds.h*scale;
    if (u<0 || v<0 || u+dw>atlas.width || v+dh>atlas.height) {
      c.fillStyle = '#132539';
      c.fillRect(x,y,w,h);
    }
    c.drawImage(atlas,u,v,dw,dh,x,y,w,h);
  }
  function mapThumbnail(art, g) {
    const image = canvas(384,384), c = image.getContext('2d');
    c.scale(384/WORLD,384/WORLD);
    mapGround(c,art,g.mode,0,0,WORLD,WORLD);
    c.fillStyle = '#07182891';
    c.fillRect(0,0,WORLD,WORLD);
    c.lineJoin = 'round';
    for (const lane of g.lanes) {
      const coords = [];
      for (const p of lane) coords.push(p.x,p.y);
      path(c,coords,null,'#0815248f',202);
      path(c,coords,null,'#e9cf9577',137);
      path(c,coords,null,'#faf3c580',14);
    }
    return image;
  }
  function minimap(c, background, art, g, scene) {
    const res = c.canvas.width/WORLD;
    c.setTransform(res,0,0,res,0,0);
    c.drawImage(background,0,0,WORLD,WORLD);
    c.strokeStyle = '#efffffbd';
    c.lineWidth = 20;
    c.strokeRect(scene.x,scene.y,scene.w,scene.h);
    for (const u of g.units) {
      if (u.hp<=0 || u.kind === 'hero') continue;
      const p = teamPaint[u.team];
      if (isBuilding(u)) {
        const r = u.kind === 'base' ? 155 : 105;
        path(c,[u.x-r,u.y,u.x,u.y-r*1.15,u.x+r,u.y,u.x,u.y+r*1.15],p.main,p.ice,24);
        oval(c,u.x,u.y,r*.44,r*.44,p.sun);
      } else {
        oval(c,u.x,u.y,37,37,p.light);
      }
    }
    const a=g.shrine;
    if (a && a.active) {
      oval(c,a.x,a.y,210,210,'#00132abc',gold,24);
      skySeal(c,a.x,a.y,185,'#ffe362');
    }
    function pip(u) {
      const mine = u === g.player;
      const r = mine ? 180 : 135;
      const x = clamp(u.x,r,WORLD-r), y = clamp(u.y,r,WORLD-r);
      const color = mine ? '#7bf391' : u.team === 1 ? '#ff665a' : '#50d8ff';
      c.save();
      if (mine) {
        ring(c,x,y,r+46,'#fff9bbd9',18);
        const a = Math.atan2(u.dir.y,u.dir.x);
        c.save();
        c.translate(x,y);
        c.rotate(a);
        path(c,[r+48,-80, r+170,0, r+48,80],glint,ink,15);
        c.restore();
      }
      oval(c,x,y,r+21,r+21,color,ink,20);
      const face = (u.skin ? art.costumes : art.faces)[u.hero];
      if (face && face.width) {
        oval(c,x,y,r-14,r-14,null);
        c.clip();
        c.drawImage(face,x-r,y-r,r*2,r*2);
      }
      c.restore();
    }
    for (const u of g.heroes) if (u !== g.player && u.hp>0) pip(u);
    if (g.player.hp>0) pip(g.player);
    if (a && a.active) {
      const r=225+30*Math.sin(g.time*3);
      if (a.contested) {
        ring(c,a.x,a.y,r,beacon[0],40,0,Math.PI);
        ring(c,a.x,a.y,r,beacon[1],40,Math.PI,TAU);
      } else {
        ring(c,a.x,a.y,r,'#fffcc090',23);
        if (a.progress>0) ring(c,a.x,a.y,r,beacon[a.team],44,-Math.PI/2,TAU*a.progress-Math.PI/2);
      }
    }
  }

  class Scene {
    constructor(canvas, miniCanvas, art) {
      this.canvas = canvas;
      this.mini = miniCanvas;
      this.c = canvas.getContext('2d', {alpha:false});
      this.mc = miniCanvas.getContext('2d', {alpha:false});
      this.art = art;
      this.tiles = textures(art.structures);
      this.x = this.y = this.lastDraw = 0;
      this.resize();
    }
    resize() {
      const c = this.canvas, m = this.mini;
      const width = c.clientWidth || 960, height = c.clientHeight || 480;
      // Render at native density up to a fixed pixel budget for mobile GPUs.
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(2457600 / (width*height)));
      c.width = Math.round(width*dpr);
      c.height = Math.round(height*dpr);
      m.width = m.height = Math.min(480,Math.round((m.clientWidth || 128)*Math.min(window.devicePixelRatio || 1,3)));
      const aspect = width / height;
      this.h = clamp(650 * Math.sqrt(2 / aspect), 565, 820);
      this.w = this.h * aspect;
      this.scale = width / this.w;
      this.forceCamera = true;
      this.nextMini = 0;
    }
    camera(g) {
      const u = g.player, w = this.w, h = this.h;
      const tx = cameraAxis(u.x,w,Math.min(280,w*.22),Math.min(303,w*.235),.46);
      const ty = cameraAxis(u.y,h,Math.min(246,h*.39),Math.min(188,h*.32),.62);
      const rect = g.mode === 1 ? duelRect : teamRect;
      const jump = Math.abs(tx-this.x)>w*.46 || Math.abs(ty-this.y)>h*.48;
      const dt = Math.max(0,g.time-this.lastDraw);
      const smooth = this.forceCamera || jump ? 1 : 1-Math.exp(-dt*13.5);
      this.x = clamp(mix(this.x,tx,smooth), 1-rect.x*WORLD/rect.w, (1254-rect.x)*WORLD/rect.w-w-1);
      this.y = clamp(mix(this.y,ty,smooth), 1-rect.y*WORLD/rect.h, (1254-rect.y)*WORLD/rect.h-h-1);
      this.lastDraw = g.time;
      this.forceCamera = false;
    }
    draw(g, aim) {
      if (this.game !== g) {
        this.game = g;
        this.background = mapThumbnail(this.art,g);
        this.light = lightMap(g.stage);
        this.forceCamera = true;
        this.nextMini = 0;
      }
      this.camera(g);
      const c = this.c, t = g.time, me = g.player;
      const sx = c.canvas.width/this.w, sy = c.canvas.height/this.h;
      c.setTransform(sx,0,0,sy,-this.x*sx,-this.y*sy);
      c.lineCap = c.lineJoin = 'round';
      const left = this.x, right = left+this.w, top = this.y, bottom = top+this.h;
      const visible = (u,r) => u.x+r>=left && u.x-r<=right && u.y+r>=top && u.y-r<=bottom;
      mapGround(c,this.art,g.mode,left,top,this.w,this.h);
      atmosphere(c,this,g.mode,t);
      if (g.shrine && visible(g.shrine,g.shrine.r+30)) shrineGround(c,this.tiles,g);
      const units = [];
      for (const u of g.units) {
        if (u.hp<=0) {
          if (isBuilding(u) && visible(u,100)) this.tiles.ruin(c,u.x,u.y);
          continue;
        }
        if (!visible(u,isBuilding(u) ? 415 : 188)) continue;
        ground(c,u,g);
        units.push(u);
      }
      // Draw heroes last: a tower column must not hide a melee fighter
      // standing directly behind it.
      const layer = u => u.kind === 'hero' ? 2 : u.kind === 'minion' ? 1 : 0;
      units.sort((a,b)=>layer(a)-layer(b)||Number(a===me)-Number(b===me)||a.y-b.y);
      const fx = g.fx.filter(e=>visible(e,e.x2 !== undefined ? 750 : e.r+185));
      for (const e of fx) {
        if (e.kind === 'telegraph' || e.kind === 'aoe' || e.kind === 'heal') spell(c,this.tiles,e,this.art.sprites);
      }
      if (aim && me.hp>0) aiming(c,me,aim);
      for (const u of units) {
        if (isBuilding(u)) monument(c,this.tiles,u,t);
        else actor(c,this.tiles,this.art.sprites,u,me,t);
      }
      for (const e of fx) {
        if (e.kind !== 'text' && e.kind !== 'telegraph' && e.kind !== 'aoe' && e.kind !== 'heal') spell(c,this.tiles,e,this.art.sprites);
      }
      // Reserve the player first. Nearby heroes can tuck their nameplate
      // around the player; never stack names under the score or over the hero.
      const occupied = [];
      const safe = (x,y) => {
        const px=(x-left)/this.w, py=(y-top)/this.h;
        if (py<.063 || py>.97 || px<.04 || px>.96) return false;
        if (py<.145 && px>.31) return false;
        if (py<.49 && px<.23) return false;
        if (py>.58 && (px<.23 || px>.75)) return false;
        if (py>.84 && px>.41) return false;
        if (me.hp>0 && Math.abs(me.x-x)<104 && y>me.y-140 && y<me.y+35) return false;
        return !occupied.some(o=>Math.abs(o.x-x)<125 && Math.abs(o.y-y)<46);
      };
      const labels = u => {
        const hero=u.kind==='hero';
        let dy=hero ? 123 : u.kind==='minion' ? (u.heavy ? 76 : 63) : u.kind==='base' ? 182 : 162;
        if (u.kind==='minion') {
          if (u.hp<u.maxHp && safe(u.x,u.y-dy)) nameplate(c,u,me,dy,0);
          return;
        }
        if (u.kind==='base' && u.team===me.team && u.locked && u.hp===u.maxHp) return;
        const y=u.y-dy;
        let shift=0;
        if (u!==me && !safe(u.x,y)) {
          const side=u.x<me.x ? -1 : 1;
          // Limit displacement, so a bar cannot be mistaken for another unit.
          if (safe(u.x,y-46)) dy+=46;
          else if (safe(u.x+side*57,y-12)) {dy+=12;shift=side*57}
          else if (safe(u.x-side*57,y-12)) {dy+=12;shift=-side*57}
          else if (u.hp<u.maxHp || u.team!==me.team) {
            const cy=y+15;
            if (Math.abs(me.x-u.x)<65 && cy>me.y-160 && cy<me.y+18) return;
            if (occupied.some(o=>Math.abs(o.x-u.x)<86 && Math.abs(o.y-cy)<33)) return;
            c.fillStyle='#031427cc'; c.fillRect(u.x-30,cy-2,60,10);
            c.fillStyle=teamPaint[u.team].light;
            c.fillRect(u.x-28,cy,56*u.hp/u.maxHp,6);
            return;
          } else return;
          if (hero) path(c,[u.x,y+7,u.x+shift,u.y-dy+5],null,teamPaint[u.team].light+'ce',1.8);
        }
        occupied.push({x:u.x+shift,y:u.y-dy});
        nameplate(c,u,me,dy,shift);
      };
      if (me.hp>0) labels(me);
      for (const u of units) if (u.team!==me.team) labels(u);
      for (const u of units) if (u.team===me.team && u!==me) labels(u);
      for (const u of units) {
        if (!isBuilding(u) || u.target!==me || me.hp<=0 || u.team===me.team) continue;
        drawText(c,'敌塔锁定',me.x,me.y+62,21,'#ffe599',5);
        break;
      }
      let j = 0;
      for (const e of fx) {
        if (e.kind !== 'text') continue;
        const a = clamp(e.time/e.duration,0,1);
        const offset = isBuilding(e.source) ? 128 : e.source.kind === 'hero' ? 74 : 51;
        const side = Math.sin(e.x*.13 + e.y*.02 + (t-e.time)*10.53);
        const gap = e.source.kind === 'minion' ? 12 : 56;
        const x = e.x + Math.sign(side) * gap + (22 + 34*a) * side;
        const y = e.y - offset - a*63 - (j++%3)*13;
        c.globalAlpha = Math.min(1,(1-a)*3);
        drawText(c,e.text,x,y,22+Math.max(0,.26-a)*29,e.color,4);
      }
      c.globalAlpha = 1;
      if (!aim) shrineGuide(c,this,g);
      if (t >= this.nextMini) {
        minimap(this.mc,this.background,this.art,g,this);
        this.nextMini = t + 1/24;
      }
    }
  }

  globalThis.Scene = Scene;
})();
