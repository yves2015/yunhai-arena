/*
 * Battle simulation. Distances are in map units, time in seconds.
 * No DOM state or wall clock is read by the simulation.
 */
(function (root) {
  'use strict';

  const SIZE = 3000;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  const dist2 = (a,b) => (a.x-b.x)**2 + (a.y-b.y)**2;
  const dist = (a,b) => Math.sqrt(dist2(a,b));
  const point = (x,y) => ({x,y});
  // LAN peers integrate the same inputs in fixed steps. Avoid implementation-
  // dependent Math.hypot rounding in gameplay (including AI path following).
  function magnitude(x,y) {
    const m=Math.max(Math.abs(x),Math.abs(y));
    return m ? m*Math.sqrt((x/m)**2 + (y/m)**2) : 0;
  }
  function unit(dx,dy) {
    const length = magnitude(dx,dy) || 1;
    return point(dx/length, dy/length);
  }
  const direction = (a,b) => unit(b.x-a.x,b.y-a.y);
  const offset = (a,d,length) => point(a.x+d.x*length, a.y+d.y*length);
  const HOME = [point(360,2640), point(2640,360)];
  const PATHS = [
    [HOME[0], point(190,2430), point(190,315), point(290,215), point(2390,215), HOME[1]],
    [HOME[0], HOME[1]],
    [HOME[0], point(570,2810), point(2685,2810), point(2785,2710), point(2785,610), HOME[1]]
  ];

  // Each lane uses distance along its polyline. Projecting back onto the lane
  // after a skirmish lets units rejoin without retracing old waypoints.
  function path(points) {
    const parts = [];
    let length = 0;
    for (let i=1; i<points.length; ++i) {
      const a=points[i-1], b=points[i], len=dist(a,b);
      parts.push({a,b,len,start:length,d:direction(a,b)});
      length+=len;
    }
    function at(s) {
      s=clamp(s,0,length);
      const p=parts.find(p=>s<=p.start+p.len) || parts[parts.length-1];
      return offset(p.a, p.d, s-p.start);
    }
    function progress(v) {
      let best=Infinity, s=0;
      for (const p of parts) {
        const k=clamp((v.x-p.a.x)*p.d.x+(v.y-p.a.y)*p.d.y,0,p.len);
        const d=dist2(v,offset(p.a,p.d,k));
        if (d<best) { best=d; s=p.start+k; }
      }
      return s;
    }
    return {length,at,progress};
  }
  const lanes = PATHS.map(path);

  function skill(name,desc,cd,shape,range,radius) {
    return {name,desc,cd,shape,range,radius};
  }

  function hero(name,role,color,hp,damage,period,range,speed,skills) {
    return {name,role,color,hp,damage,period,range,speed,skills};
  }

  const heroes = [
    hero('凌霄','战士','#49e2ed',1380,92,.79,108,194,[
      skill('流虹','挥出穿透剑气，减速沿途敌人。',4.2,'line',470,52),
      skill('踏云','向前突进斩击，获得短暂护盾。',7,'dash',244,70),
      skill('万剑归墟','以自身为阵眼，连续发动五次环斩。',18,'self',0,220)
    ]),
    hero('朱翎','射手','#ff7747',1030,89,.72,302,177,[
      skill('焰翎','向前方扇形区域齐射火羽。',4.8,'fan',425,215),
      skill('离火步','向指定方向翻跃，短时间提升攻速。',8,'dash',198,40),
      skill('凤落九天','召唤三轮火雨，灼烧并减速区域内的敌人。',20,'area',416,187)
    ]),
    hero('望舒','法师','#9baaff',1090,71,.89,266,180,[
      skill('月轮','月轮往返两次切割沿途目标。',4.5,'line',465,58),
      skill('凝霜','冰封目标区域，眩晕敌人 1.2 秒。',8.6,'area',342,118),
      skill('天河坠','短暂蓄势后落下星陨，重创范围内敌人。',19,'area',435,193)
    ]),
    hero('岩铠','坦克','#e6ac5f',1800,77,.88,107,164,[
      skill('岩震','猛击地面，减速附近的敌人。',4.5,'self',0,186),
      skill('山门','为附近队友和自己施加护盾。',10,'self',0,266),
      skill('裂地冲','冲锋撞开沿途敌人，使其眩晕 1.5 秒。',18,'dash',320,106)
    ]),
    hero('朔影','刺客','#c492ff',1110,100,.71,94,211,[
      skill('影穿','疾掠斩敌，命中英雄后缩短一半冷却。',5.2,'dash',216,72),
      skill('夜刃','投出飞刃，减速并汲取敌人生命。',7,'line',353,56),
      skill('绝影','瞬身突袭，目标生命越低，所受伤害越高。',18,'dash',300,83)
    ]),
    hero('鹿音','辅助','#66efac',1170,70,.85,258,188,[
      skill('缠枝','召唤藤蔓，对沿途敌人造成伤害和眩晕。',6,'line',403,60),
      skill('灵泉','治疗自身与附近友方英雄。',9,'self',0,265),
      skill('万木同春','以自身为中心连续五次治疗队友并打击敌人。',21,'self',0,260)
    ]),
    hero('烬川','战士','#ff6548',1440,96,.82,133,181,[
      skill('破阵','长枪贯刺，击退命中的敌人。',4,'line',295,61),
      skill('燃锋','强化自身，短时间提升移速与普攻伤害。',9,'self',0,96),
      skill('炎龙跃','跃至目标地点，造成范围伤害和眩晕。',17,'area',340,182)
    ]),
    hero('澜歌','法师','#4fbbff',1070,73,.87,274,181,[
      skill('潮汐','涌起潮浪，伤害并击退前方扇形区域的敌人。',5.1,'fan',368,215),
      skill('回澜','为自己施加护盾，治疗附近队友。',10,'self',0,226),
      skill('海眼','形成涡流，四次牵引并打击区域内敌人。',20,'area',425,203)
    ]),
    hero('星弦','射手','#ecc968',1020,80,.64,314,177,[
      skill('星轨','发射贯穿弩箭，沿途所有敌人受到伤害。',4,'line',544,38),
      skill('锁星','引爆机关，使范围内的敌人眩晕 1 秒。',8.6,'area',330,110),
      skill('千机引','开启连射，五秒内大幅提升攻速和射程。',21,'self',0,401)
    ]),
    hero('墨禅','坦克','#53dbbd',1630,80,.8,106,177,[
      skill('听松','向前打出掌风并恢复部分生命。',5.5,'fan',223,181),
      skill('拂尘','向前突进，获得护盾并减速命中的敌人。',8.5,'dash',246,72),
      skill('万象寂','聚拢附近敌人并使其眩晕 1.6 秒。',19,'self',0,225)
    ])
  ];
  const skinColors = [
    '#ff783f','#93ecff','#ffbd44','#64baff','#ffe499',
    '#ff99be','#76e7ff','#e29aff','#b88dff','#ff9c35'
  ];

  // Expedition choices are per run. They never alter the classic hero or
  // equipment definitions, including when a campaign is resumed from disk.
  const stages=[
    {id:1,mode:1,name:'踏星渡',desc:'单路争阵，占阵回复生命并重置技能。'},
    {id:2,mode:5,name:'巡云关',desc:'占阵召来两名中路重甲兵，亲自占阵可强化他们。'},
    {id:3,mode:5,name:'天阙巅',desc:'三路决战，占阵令全队对建筑增伤 50%，持续 16 秒。'}
  ];
  const pathsByRole={
    战士:[
      {id:'ember',name:'燎刃',desc:'施法后 4 秒内，下一次普攻增伤 80%。'},
      {id:'forge',name:'锻体',desc:'施放二技能时，回复 12% 最大生命。'}
    ],
    射手:[
      {id:'echo',name:'惊弦',desc:'每三次普攻，额外造成 60% 范围伤害。'},
      {id:'wind',name:'乘风',desc:'施法后 3 秒内，移速提高 25%，攻速提高 40%。'}
    ],
    法师:[
      {id:'thunder',name:'引雷',desc:'技能命中英雄会引爆雷霆，每 4 秒一次。'},
      {id:'frost',name:'凝露',desc:'技能命中英雄时减速，技能冷却减 1 秒，每 3 秒一次。'}
    ],
    坦克:[
      {id:'quake',name:'震岳',desc:'每受击三次，震伤并减速身边敌人，冷却 3 秒。'},
      {id:'shell',name:'磐石',desc:'受击后生命低于 40% 时获得 25% 最大生命护盾，冷却 16 秒。'}
    ],
    刺客:[
      {id:'hunt',name:'追月',desc:'对生命不足一半的英雄增伤 30%。'},
      {id:'shadow',name:'回影',desc:'击杀或助攻后，重置前两技能并回复 16% 最大生命。'}
    ],
    辅助:[
      {id:'bloom',name:'繁花',desc:'施法时，为附近生命比例最低的队友或自己回复 10% 生命。'},
      {id:'vow',name:'同心',desc:'施放二技能时，附近友方英雄获得 3 秒护盾和攻速加成。'}
    ]
  };
  const blessings=[
    {id:'wings',name:'青羽',desc:'移速 +22，攻速 +18%。'},
    {id:'sun',name:'曜光',desc:'对英雄的伤害提高 18%。'},
    {id:'moon',name:'月华',desc:'技能威力提高 16%，技能冷却缩短 10%。'},
    {id:'coin',name:'聚宝',desc:'开局多 350 金币，击败小兵多得 30 金币。'},
    {id:'jade',name:'玉露',desc:'最大生命 +300，普攻吸血 +8%。'},
    {id:'banner',name:'破垒',desc:'对兵线和建筑的伤害提高 30%。'}
  ];

  // Catalog costs are full prices. Each named piece can be carried once.
  // Recipes refer to catalog indices. A completed part replaces its ingredients.
  const categories=['攻击','法术','防御','移动','辅助'];
  const allRoles=[...new Set(heroes.map(h=>h.role))];
  const physical=['战士','射手','刺客','坦克'];
  const agile=['战士','射手','刺客'];
  const mystic=['法师','辅助','刺客'];
  const guard=['战士','法师','坦克','辅助'];
  function item(name,category,cost,icon,roles,recipe,stats) {
    const labels={
      attack:'攻击',hp:'生命',speed:'移速',haste:'攻速',skill:'技能威力',
      drain:'普攻吸血',ward:'治疗护盾',armor:'减伤',cooldown:'冷却缩减'
    };
    const desc=Object.entries(stats).map(([stat,n])=>
      labels[stat]+' +'+n+(['attack','hp','speed'].includes(stat)?'':'%')).join(' · ');
    return {name,category,cost,icon,roles,recipe,stats,desc,tier:recipe.length+1};
  }
  const items=[
    // 0–5, 13: intermediate equipment
    item('逐日锋','攻击',450,0,physical,[6],{attack:36}),
    item('流云履','移动',320,1,allRoles,[7],{speed:36}),
    item('玄岳甲','防御',480,2,allRoles,[8],{hp:480}),
    item('凝星印','法术',500,3,mystic,[9],{skill:30}),
    item('鸣雷弦','攻击',450,4,agile,[10],{haste:35}),
    item('回春玉','攻击',420,5,physical,[11],{drain:18}),
    // 6–12: basic components
    item('铁锋','攻击',140,0,allRoles,[],{attack:10}),
    item('轻履','移动',110,1,allRoles,[],{speed:12}),
    item('护心甲','防御',150,2,allRoles,[],{hp:130}),
    item('萤星石','法术',150,3,allRoles,[],{skill:8}),
    item('短弦','攻击',130,4,agile,[],{haste:9}),
    item('青玉','攻击',140,5,physical,[],{drain:5}),
    item('清音铃','辅助',130,5,guard,[],{ward:6}),
    item('灵犀铃','辅助',390,5,guard,[12],{ward:18}),
    // 14–25: finished equipment
    item('断霞刃','攻击',1190,0,['战士'],[0,2],{attack:52,hp:580}),
    item('逐云弓','攻击',1150,4,['射手'],[4,0],{attack:44,haste:52}),
    item('浑天仪','法术',1230,3,['法师'],[3,2],{skill:47,hp:560}),
    item('镇岳重铠','防御',1160,2,['坦克'],[2,13],{hp:720,ward:20,armor:8}),
    item('回天甘露','辅助',1140,5,['辅助'],[13,3],{skill:32,ward:30}),
    item('残月双锋','攻击',1220,0,['刺客'],[0,3],{attack:48,skill:38}),
    item('御风履','移动',690,1,allRoles,[1,8],{speed:50,hp:230}),
    item('流光镜','防御',840,2,allRoles,[2,9],{hp:560,skill:10,armor:5}),
    item('金乌战旗','防御',1050,0,['战士','坦克'],[0,13],{attack:42,ward:20,hp:250}),
    item('风雷卷','法术',850,3,['法师','辅助'],[3,6],{skill:33,attack:18,cooldown:8}),
    item('惊雷弩','攻击',1090,4,['射手','刺客'],[4,5],{haste:44,drain:22}),
    item('苍竹珏','辅助',1080,5,['法师','辅助'],[13,2],{ward:22,hp:610,cooldown:8})
  ];
  const builds={
    战士:[14,20,22,21,4,5], 射手:[15,20,24,21,0,2], 法师:[16,20,23,25,21,13],
    刺客:[19,20,24,21,0,5], 坦克:[17,20,22,21,0,5], 辅助:[18,20,25,23,21,13]
  };

  // Static jungle obstacles. Ordinary movement respects their outlines.
  // Only AI units use the visibility graph to navigate around them.
  const rocks = [
    [431,473,104], [1045,627,275], [1835,433,120], [474,1120,166],
    [905,1638,160], [410,2100,96], [1055,2618,117], [1789,2403,259],
    [1848,1768,114], [1961,1378,161], [2563,1067,169], [2424,1954,216],
    [2638,2615,94], [1227,1168,101], [1096,1300,70], [1915,903,50]
  ].map(([x,y,r])=>({x,y,r}));
  const MARGIN = 170;
  const DUEL_WIDTH = 470;
  function constrain(pos,r,mode) {
    pos.x=clamp(pos.x,MARGIN,SIZE-MARGIN);
    pos.y=clamp(pos.y,MARGIN,SIZE-MARGIN);
    if (mode===1) {
      const d=pos.x+pos.y-SIZE;
      const shift=(clamp(d,-DUEL_WIDTH,DUEL_WIDTH)-d)/2;
      pos.x+=shift; pos.y+=shift;
      return;
    }
    for (const c of rocks) {
      const d=dist(pos,c);
      if (d>=c.r+r) continue;
      const edge=offset(c,d ? direction(c,pos) : point(1,0),c.r+r);
      pos.x=edge.x; pos.y=edge.y;
    }
  }
  function clear(a,b) {
    const dx=b.x-a.x, dy=b.y-a.y;
    const len2=dx*dx+dy*dy || 1;
    for (const c of rocks) {
      const t=clamp(((c.x-a.x)*dx+(c.y-a.y)*dy)/len2,0,1);
      if ((c.x-a.x-t*dx)**2+(c.y-a.y-t*dy)**2<(c.r+24-.01)**2) return false;
    }
    return true;
  }
  const navigation=new Map();
  function graph(lan) {
    if (navigation.has(lan)) return navigation.get(lan);
    const nodes=[];
    // Keep existing offline waypoint ties. LAN uses exact 30-degree steps
    // independent of browser trig rounding. Each layout is built only once.
    const k=Math.sqrt(3)/2,cos=[1,k,.5,0,-.5,-k,-1,-k,-.5,0,.5,k];
    const apothem=lan?Math.sqrt((1+k)/2):Math.cos(Math.PI/12);
    for (const c of rocks) {
      for (let n=0;n<12;++n) {
        const angle=n*Math.PI/6;
        const vertex=lan?point(cos[n],cos[(n+9)%12]):point(Math.cos(angle),Math.sin(angle));
        const p=offset(c,vertex,(c.r+26)/apothem);
        if (p.x>MARGIN && p.y>MARGIN && p.x<SIZE-MARGIN && p.y<SIZE-MARGIN && clear(p,p)) nodes.push(p);
      }
    }
    const edges=nodes.map(a=>nodes.map(b=>clear(a,b)?dist(a,b):Infinity));
    const nav={nodes,edges};
    navigation.set(lan,nav);
    return nav;
  }
  function route(a,b,mode,nav) {
    constrain(b,24,mode);
    if (mode===1 || clear(a,b)) return [b];
    const {nodes,edges}=nav;
    const open=nodes.map(p=>clear(a,p)?dist(a,p):Infinity);
    const from=nodes.map(()=>-1), closed=nodes.map(()=>false);
    let best=Infinity,last=-1;
    for (;;) {
      let next=-1,value=best;
      for(let i=0;i<nodes.length;++i) {
        if(!closed[i] && open[i]<value) {value=open[i];next=i;}
      }
      if(next===-1) break;
      closed[next]=true;
      const n=nodes[next];
      if (clear(n,b) && value+dist(n,b)<best) { best=value+dist(n,b);last=next; }
      for(let j=0;j<nodes.length;++j) {
        const cost=value+edges[next][j];
        if (!closed[j] && cost<open[j]) {open[j]=cost;from[j]=next;}
      }
    }
    const steps=[b];
    while (last!==-1) {steps.unshift(nodes[last]);last=from[last];}
    return steps;
  }

  const alive = u => u && u.hp>0;
  const building = u => u.kind==='tower' || u.kind==='base';
  const attackable = (u,v) => alive(v) && v.team!==u.team && !v.locked;
  const reachable = (u,v,r=u.range) => dist2(u,v)<=(r+v.r)**2;
  const side = u => u.team===0?1:-1;
  const teamColor = ['#72e5ff','#ff7355'];
  const rolePairs=[[0,6],[3,9],[2,7],[1,8],[4,5]];
  const slotLanes=[0,0,1,2,2];

  // Seats alternate blue/red. Order by seat so message delivery order and
  // local viewpoint can never decide lineups, spawn points, or target ties.
  function lineup(mode,players,localSeat) {
    const seats=new Array(mode*2),teamByHero=new Map();
    if (!Array.isArray(players)) throw new RangeError('Invalid player list');
    for (const p of players) {
      if (!p || !Number.isInteger(p.seat) || p.seat<0 || p.seat>=seats.length || seats[p.seat] ||
          !Number.isInteger(p.hero) || !heroes[p.hero] || (mode===5 && teamByHero.has(p.hero))) {
        throw new RangeError('Invalid seat or hero');
      }
      seats[p.seat]={seat:p.seat,hero:p.hero,skin:p.skin===1?1:0,human:true};
      teamByHero.set(p.hero,p.seat%2);
    }
    if (!Number.isInteger(localSeat) || !seats[localSeat]) throw new RangeError('Missing local seat');
    function fill(hero,team) {
      let seat=seats.findIndex((p,i)=>!p && i%2===team);
      if (seat<0) seat=seats.findIndex(p=>!p);
      seats[seat]={seat,hero,skin:0,human:false};
      teamByHero.set(hero,seat%2);
    }
    if (mode===1) {
      if (!seats[1-localSeat]) fill((seats[localSeat].hero+1)%heroes.length,1-localSeat);
      return [[seats[0]],[seats[1]]];
    }
    // Complete split role pairs before assigning untouched pairs. Friends
    // may choose both heroes in a role, so always respect the team limit.
    for (const [a,b] of rolePairs) {
      if (teamByHero.has(a)===teamByHero.has(b)) continue;
      const [taken,open]=teamByHero.has(a)?[a,b]:[b,a];
      fill(open,1-teamByHero.get(taken));
    }
    for (const [a,b] of rolePairs) if (!teamByHero.has(a)) {
      fill(a,0);
      fill(b,1);
    }
    // A bot should yield the role's natural lane when it shares a role with
    // a human because all seats on the other side were already occupied.
    const members=seats.slice().sort((a,b)=>Number(b.human)-Number(a.human)||a.seat-b.seat);
    return [0,1].map(team=>{
      const slots=new Array(mode),extras=[];
      for (const p of members) if (p.seat%2===team) {
        const slot=rolePairs.findIndex(pair=>pair.includes(p.hero));
        if (!slots[slot]) slots[slot]=p;
        else extras.push({p,lane:slotLanes[slot]});
      }
      for (const {p,lane} of extras) {
        const preferred=slots.findIndex((value,i)=>!value && slotLanes[i]===lane);
        slots[preferred<0?slots.findIndex(value=>!value):preferred]=p;
      }
      return slots;
    });
  }

  function create(options={}) {
    const lan=options.players!==undefined;
    const localSeat=options.localSeat??0;
    const challenge=!lan && stages.find(s=>s.id===options.stage);
    const stage=challenge?.id || 0;
    const mode=challenge?.mode || (Number(options.mode)===5?5:1);
    const nav=mode===5 && graph(lan);
    const index=Number(options.hero);
    const selected=Number.isInteger(index) && heroes[index]?index:0;
    const paths=pathsByRole[heroes[selected].role];
    const style=stage ? paths.find(p=>p.id===options.path) || paths[0] : null;
    const pathId=style?.id || null;
    const selectedBoons=stage && Array.isArray(options.blessings)
      ? [...new Set(options.blessings)].filter(id=>blessings.some(b=>b.id===id)).slice(0,stage-1)
      : [];
    const boons=new Set(selectedBoons);
    const shrine=stage ? {
      x:stage===1 ? 1350 : 1500,y:stage===1 ? 1650 : 1500,r:150,
      active:true,team:null,progress:0,contested:false,remaining:0
    } : null;
    let triggerAt=0, empoweredUntil=0, charges=0, lastProc=-Infinity;
    const active=mode===1?[1]:[0,1,2];
    let seq=0, nextWave=0, wave=0, nextGold=1;
    const g={
      mode,time:0,winner:null,score:[0,0],player:null,heroes:[],units:[],towers:[],bases:[],
      stage,path:pathId,blessings:selectedBoons,shrine,siege:[0,0],
      stats:{captures:0,heroDamage:0,towerDamage:0,healing:0,minions:0,procs:0},
      lanes:active.map(i=>PATHS[i]),obstacles:mode===5?rocks:[],fx:[],events:[],
      step,command,move:(x,y)=>move(g.player,x,y),attack:pressed=>attack(g.player,pressed),
      cast:(i,x,y)=>cast(g.player,i,x,y),
      heal:()=>heal(g.player),recall:()=>recall(g.player),buy:i=>buy(g.player,i),
      quote:i=>quote(g.player,i),recommend:()=>recommend(g.player)
    };
    const seated=[];
    const later=[];
    function delay(seconds,action) {
      later.push({time:g.time+seconds,action});
    }
    function event(type,data) {
      // Bound the queue even when a headless consumer does not drain it.
      if (g.events.length===256) g.events.splice(0,64);
      g.events.push({type,...data});
    }
    function effect(kind,source,p,r,duration,extra) {
      g.fx.push({kind,x:p.x,y:p.y,r,angle:0,time:0,duration,team:source.team,
        color:source.color || teamColor[source.team],source,...extra});
    }
    function floating(u,text,color) {
      effect('text',u,u,20,.72,{text,color});
    }
    function spawn(kind,team,lane,p,r,hp,damage,period,range,speed) {
      const u={
        id:++seq,kind,team,lane,x:p.x,y:p.y,vx:0,vy:0,r,hp,maxHp:hp,
        dir:team===0 ? point(.707,-.707) : point(-.707,.707),
        damage,period,range,ranged:range>=200,speed,stun:0,slow:0,shield:0,shieldTime:0,
        attackCd:0,swing:0,target:null,locked:false,brain:0,waypoint:null
      };
      g.units.push(u);
      return u;
    }
    function recruit(team,lane,index,skin,slot,member) {
      const h=heroes[index],home=HOME[team];
      const start=mode===1?point(76,-76):[point(-90,-130),point(13,-184),point(130,-130),point(184,-13),point(130,90)][slot];
      const pos=offset(home,start,team===0?1:-1);
      const u=spawn('hero',team,lane,pos,24,h.hp,h.damage,h.period,h.range,h.speed);
      Object.assign(u,{hero:index,skin,name:h.name,color:skin ? skinColors[index] : h.color,spawn:pos,items:[],gear:gearStats([]),gold:350,level:1,
        xp:0,nextXp:165,kills:0,deaths:0,assists:0,cd:[0,0,0],healCd:0,recall:0,respawn:0,
        retreat:false,lastHurt:-10,credits:new Map(),haste:0,fury:0,marksman:0,life:0,
        wind:0,vow:0});
      g.heroes.push(u);
      const local=member ? member.seat===localSeat : team===0 && index===selected;
      if (local) g.player=u;
      u.human=member ? member.human : local;
      if (u.human) u.control={dx:0,dy:0,attack:false};
      if (member) {
        u.seat=member.seat;
        seated[u.seat]=u;
      }
    }
    for (let team=0;team<=1;team++) {
      const base=spawn('base',team,1,HOME[team],75,mode===5?3900:2600,126,.94,322,0);
      base.name=team===(lan?localSeat%2:0)?'我方云核':'敌方云核';
      base.locked=true;
      g.bases.push(base);
      for(const i of active) {
        const path=lanes[i];
        const k=i===1 ? .297 : .345;
        const tower=spawn('tower',team,i,path.at(path.length*(team===0?k:1-k)),46,mode===5?2750:2300,152,.97,344,0);
        tower.name=['上路','中路','下路'][i]+'防御塔';
        g.towers.push(tower);
      }
    }
    if (lan) {
      lineup(mode,options.players,localSeat).forEach((team,t)=>{
        team.forEach((p,i)=>recruit(t,mode===1?1:slotLanes[i],p.hero,p.skin,i,p));
      });
    } else if (mode===1) {
      const manual=Number(options.opponent);
      const enemy=Number.isInteger(manual) && heroes[manual]?manual:(selected+1+Math.floor(Math.random()*9))%10;
      recruit(0,1,selected,options.skin===1?1:0,0);
      recruit(1,1,enemy,0,0);
    } else {
      const picks=rolePairs.map(pair=>pair.includes(selected)?pair.indexOf(selected):(Math.random()<.5?0:1));
      for (let team=0;team<=1;team++) {
        rolePairs.forEach((pair,j)=>{
          const index=pair[picks[j]^team];
          recruit(team,slotLanes[j],index,index===selected && options.skin===1?1:0,j);
        });
      }
    }

    if (boons.has('coin')) g.player.gold+=350;
    if (selectedBoons.length) refresh(g.player);

    // Later waves can end a stalemate, even if both teams lose their carries.
    function spawnWave() {
      ++wave;
      const tier=Math.min(6,Math.floor(g.time/35));
      const siege=clamp(Math.floor((g.time-96)/35),0,3);
      for (const i of active) {
        const path=lanes[i];
        for(let team=0;team<=1;team++) {
          const broken=g.towers.some(u=>u.team!==team && u.lane===i && !alive(u));
          const count=(broken || wave%3===0)?4:3;
          for(let j=0;j<count;j++) {
            const ranged=j===2,heavy=j===3;
            const s=180-j*47;
            const p=path.at(team===0?s:path.length-s);
            const hp=(heavy?560:ranged?225:352)+tier*39+siege*48;
            const attack=(heavy?58:ranged?38:31)+tier*5+siege*5;
            const u=spawn('minion',team,i,p,heavy?21:16,hp,attack,1.14,ranged?217:69,132);
            u.heavy=heavy;
          }
        }
      }
      nextWave+=mode===1?12:13;
    }

    function inShrine(u) {
      return alive(u) && dist2(u,shrine)<=shrine.r**2;
    }
    function capture(team) {
      shrine.active=false;
      shrine.remaining=22;
      shrine.progress=1;
      const personal=team===0 && inShrine(g.player);
      if (personal) g.stats.captures++;
      const owner=personal ? g.player : g.heroes.find(u=>u.team===team && inShrine(u));
      if (stage===1) {
        restore(owner,.3*owner.maxHp);
        owner.cd.fill(0);
        effect('heal',owner,shrine,shrine.r,.68);
      } else if (stage===2) {
        // Spawn on the winning team's side of the crossing. These are actual
        // lane units with normal targeting and bounty, not remote tower damage.
        const hp=680+owner.level*42+(personal?280:0);
        const attack=64+owner.level*4+(personal?28:0);
        for (const d of [95,162]) {
          const p=lanes[1].at(lanes[1].length/2-side(owner)*d);
          const escort=spawn('minion',team,1,p,21,hp,attack,1.12,70,146);
          escort.heavy=escort.escort=true;
          effect('flash',escort,p,66,.53);
        }
      } else {
        g.siege[team]=16;
      }
      effect('flash',owner,shrine,shrine.r,.62);
      event('capture',{team,personal});
    }
    function tickShrine(dt) {
      for (let team=0;team<2;team++) g.siege[team]=Math.max(0,g.siege[team]-dt);
      if (!shrine.active) {
        shrine.remaining-=dt;
        if (shrine.remaining>1e-8) return;
        shrine.remaining=0;
        shrine.active=true;
        shrine.team=null;
        shrine.progress=0;
        event('shrine');
        return;
      }
      let mask=0;
      for (const u of g.heroes) if (inShrine(u)) mask|=1<<u.team;
      shrine.contested=mask===3;
      if (shrine.contested) return;
      if (!mask) {
        shrine.progress=Math.max(0,shrine.progress-dt*.8);
        if (!shrine.progress) shrine.team=null;
        return;
      }
      const team=mask-1;
      if (shrine.team!==team) {
        shrine.team=team;
        shrine.progress=0;
      }
      // Multiple allies do not speed up a capture. Fighting or casting in
      // the ring never cancels it, but an enemy entering freezes the meter.
      shrine.progress+=dt/2.5;
      if (shrine.progress>=1-1e-8) capture(team);
    }

    function gearStats(ids) {
      const stats={hp:0,attack:0,speed:0,haste:0,skill:0,drain:0,ward:0,armor:0,cooldown:0};
      for (const id of ids) {
        for (const [key,value] of Object.entries(items[id].stats)) stats[key]+=value;
      }
      return stats;
    }
    function refresh(u) {
      const h=heroes[u.hero],gear=u.gear;
      const wings=u===g.player && boons.has('wings');
      const life=h.hp+(u.level-1)*88+gear.hp+(u===g.player && boons.has('jade')?300:0);
      if (alive(u)) u.hp+=life-u.maxHp;
      u.maxHp=life;
      u.damage=(h.damage+(u.level-1)*8+gear.attack)*(u.fury>0?1.45:1);
      u.speed=(h.speed+gear.speed+(wings?22:0))*(u.fury>0?1.32:1)*(u.wind>0?1.25:1);
      u.period=h.period/(1+gear.haste/100+(u.haste>0 ? .55 : 0)+(u.marksman>0?1.25:0)+
        (wings ? .18 : 0)+(u.wind>0 ? .4 : 0)+(u.vow>0 ? .3 : 0));
      u.range=h.range+(u.marksman>0?87:0);
    }
    function gain(u,gold,xp) {
      u.gold+=gold;
      if (u.level>=12) return;
      u.xp+=xp;
      while (u.level<12 && u.xp>=u.nextXp) {
        u.xp-=u.nextXp;
        u.level++;
        u.nextXp+=40;
        refresh(u);
        event('level',{source:u});
        if (u===g.player) floating(u,'Lv.'+u.level,'#ffe89e');
      }
    }
    function quote(u,index) {
      const piece=Number.isInteger(index) && items[index];
      const allowed=!!piece && piece.roles.includes(heroes[u.hero].role);
      const owned=u.items.includes(index);
      const boots=piece && piece.category==='移动' &&
        u.items.some(id=>items[id].category==='移动' && items[id].tier>piece.tier);
      // Stop at a matching component. Its own ingredients are already included
      // in its price, so a second loose ingredient must remain in inventory.
      const consume=[];
      function collect(id) {
        if (u.items.includes(id) && !consume.includes(id)) consume.push(id);
        else items[id].recipe.forEach(collect);
      }
      if (piece) piece.recipe.forEach(collect);
      const discount=consume.reduce((sum,id)=>sum+items[id].cost,0);
      const price=piece?piece.cost-discount:0;
      const missing=Math.max(0,price-u.gold);
      const full=u.items.length-consume.length>=6;
      const reason=g.winner!==null?'对战已结束':!piece?'装备不存在':!allowed?'职业不符':
        owned?'已装备':boots?'已有更高阶鞋履':full?'装备栏已满':missing?'还差 '+missing+' 金币':'';
      return {allowed,owned,full,ready:!reason,price,discount,consume,missing,reason};
    }
    // Finish one recommendation before moving down the build. When gold is
    // short, offer a part that moves towards that goal, never a duplicate.
    function recommend(u) {
      function next(id) {
        for (const part of items[id].recipe) {
          if (u.items.includes(part)) continue;
          if (quote(u,part).ready) return part;
          const choice=next(part);
          if (choice!==-1) return choice;
        }
        return -1;
      }
      for (const id of builds[heroes[u.hero].role]) {
        if (u.items.includes(id)) continue;
        const q=quote(u,id);
        if (q.ready) return id;
        if (!q.full && q.missing) return next(id);
      }
      return -1;
    }
    function buy(u,index) {
      const q=quote(u,index);
      if (!q.ready) return false;
      const kept=u.items.filter(id=>!q.consume.includes(id));
      kept.push(index);
      u.gold-=q.price;
      u.items=kept;
      u.gear=gearStats(kept);
      refresh(u);
      event('buy',{source:u,index,price:q.price,consume:q.consume});
      return true;
    }
    function restore(u,value,source=u) {
      if (!alive(u)) return;
      const amount=Math.min(value,u.maxHp-u.hp);
      u.hp+=amount;
      if (source===g.player) g.stats.healing+=Math.round(amount);
      if (amount>=27 && u===g.player) floating(u,'+'+Math.round(amount),'#75ffb9');
    }
    function heal(u) {
      if (g.winner!==null || !alive(u) || u.healCd>0 || u.stun>0 || u.hp>=u.maxHp) return false;
      restore(u,.28*u.maxHp*(1+u.gear.ward/100));
      u.healCd=35;
      effect('heal',u,u,112,.65);
      event('heal',{source:u});
      return true;
    }

    // The host authenticates the seat. Only fixed actions can be replayed,
    // and legality (including gold, cooldown and life) is checked at the tick.
    function command(seat,method,a,b,c) {
      const u=Number.isInteger(seat) && seated[seat];
      if (!u || !u.human || g.winner!==null) return false;
      switch (method) {
        case 'move': return Number.isFinite(a) && Number.isFinite(b) && move(u,a,b);
        case 'attack': return typeof a==='boolean' && attack(u,a);
        case 'cast':
          if (!Number.isInteger(a) || a<0 || a>=3) return false;
          if (b==null && c==null) return cast(u,a);
          return Number.isFinite(b) && Number.isFinite(c) && cast(u,a,b,c);
        case 'recall': return recall(u);
        case 'heal': return heal(u);
        case 'buy': return Number.isInteger(a) && buy(u,a);
        case 'bot':
          stopAll(u);
          u.human=false;
          u.brain=u.recall=0;
          u.target=u.waypoint=null;
          return true;
        default: return false;
      }
    }
    function stopAll(u) {
      const control=u.control;
      control.dx=control.dy=0;
      control.attack=false;
    }
    function move(u,dx,dy) {
      if (!u.human || g.winner!==null || !alive(u)) return false;
      const control=u.control;
      const m=Math.max(1,magnitude(dx,dy));
      control.dx=dx/m;control.dy=dy/m;
      if(dx || dy) u.recall=0;
      return true;
    }
    // A practice swing only changes the pose. No hit, projectile or combat
    // cooldown is created, so a target entering reach can be hit immediately.
    function practice(u,tap=false) {
      if (u.attackCd>0) return;
      if (u.action) {
        const age=g.time-u.action.start;
        if (u.action.skill>=0 && age<(u.action.skill===2 ? .63 : .48)) return;
        if (!tap && u.action.skill<0 && age<u.period) return;
      }
      u.action={start:g.time,angle:Math.atan2(u.dir.y,u.dir.x),skill:-1,
        seq:(u.action?.seq||0)+1,preview:true};
    }
    function attack(u,pressed) {
      if (!u.human) return false;
      const control=u.control;
      const tap=pressed && !control.attack;
      control.attack=!!pressed && alive(u) && g.winner===null;
      if (!control.attack) return !pressed;
      u.recall=0;
      // Short taps can begin and end between two animation frames.
      if (tap && u.stun<=0) {
        const v=pick(u,u.range);
        if (v) basic(u,v);
        else practice(u,true);
      }
      return true;
    }
    function recall(u) {
      if (!u.human || g.winner!==null || !alive(u) || u.stun>0) return false;
      stopAll(u);
      u.recall=u.recall>0?0:3;
      if (u.recall) event('recall',{source:u});
      return true;
    }

    function death(v,source) {
      v.hp=0;
      v.recall=0;
      v.target=null;
      v.shield=v.stun=v.slow=0;
      if (v.human) stopAll(v);
      if (v===g.player) charges=empoweredUntil=0;
      const team=source.team;
      effect('burst',v,v,building(v)?169:v.kind==='hero'?104:42,.52);
      if (v.kind==='base') {
        g.winner=team;
        event('end',{winner:team});
      } else if (v.kind==='tower') {
        g.bases[v.team].locked=false;
        for (const ally of g.heroes) if (ally.team===team) gain(ally,160,100);
        event('tower',{source,target:v});
      } else if (v.kind==='hero') {
        ++v.deaths;
        ++g.score[team];
        v.respawn=Math.min(24,5+v.level*.8+Math.max(0,g.time-150)/12);
        v.fury=v.marksman=v.haste=v.wind=v.vow=0;
        refresh(v);
        const recent=Array.from(v.credits.entries()).filter(([,t])=>g.time-t<6).sort((a,b)=>b[1]-a[1]);
        const killer=source.kind==='hero'?source:recent.length?recent[0][0]:source;
        if (killer.kind==='hero') { ++killer.kills; gain(killer,182,175); }
        for (const [ally] of recent) {
          if (ally!==killer) {++ally.assists;gain(ally,85,90);}
        }
        if (pathId==='shadow' && alive(g.player) && (killer===g.player || recent.some(([a])=>a===g.player))) {
          g.player.cd[0]=g.player.cd[1]=0;
          restore(g.player,.16*g.player.maxHp);
          proc();
        }
        v.credits.clear();
        event('kill',{source:killer,target:v});
      } else {
        if (source===g.player) {
          g.stats.minions++;
          if (boons.has('coin')) source.gold+=30;
        }
        for(const ally of g.heroes) {
          if (ally.team===team && alive(ally) && dist2(ally,v)<=580**2) gain(ally,ally===source?59:37,46);
        }
      }
    }
    function damage(u,v,power,isBasic=false) {
      if (g.winner!==null || !attackable(u,v)) return 0;
      if (u===g.player && stage) {
        if (v.kind==='hero') {
          if (boons.has('sun')) power*=1.18;
          if (pathId==='hunt' && v.hp<.5*v.maxHp) {
            power*=1.3;
            proc();
          }
        } else if (boons.has('banner')) power*=1.3;
      }
      if (building(v)) {
        if (g.siege[u.team]>0) power*=1.5;
        if (u.kind==='hero') {
          const escorted=g.units.some(m=>m.kind==='minion' && m.team===u.team && alive(m) && reachable(v,m));
          power*=escorted ? .93 : .19;
        } else if (u.kind==='minion') power*=1.3;
        power*=1+clamp((g.time-105)/55,0,3);
      } else if (v.kind==='minion' && u.kind==='hero') {
        power*=1+clamp((g.time-120)/125,0,1.3);
      } else if (v.kind==='hero') {
        v.recall=0;
        power*=1-v.gear.armor/100;
        v.lastHurt=g.time;
        if (u.kind==='hero') v.credits.set(u,g.time);
      }
      const absorbed=Math.min(v.shield,power);
      v.shield-=absorbed;
      const amount=Math.min(v.hp,Math.max(0,Math.round(power-absorbed)));
      v.hp-=amount;
      if (u===g.player) {
        if (v.kind==='hero') g.stats.heroDamage+=amount;
        if (building(v)) g.stats.towerDamage+=amount;
      }
      if (isBasic && u.kind==='hero' && !building(v)) {
        const drain=u.gear.drain+(u===g.player && boons.has('jade') ? 8 : 0);
        if (drain) restore(u,amount*drain/100);
      }
      if (amount && (u===g.player || v===g.player || building(v))) {
        floating(v,''+amount,v===g.player?'#ff9172':isBasic?'#fff3cf':'#91ecff');
      }
      event('hit',{source:u,target:v,amount});
      effect('hit',u,v,building(v)?44:25,.18);
      if (v.hp<=0) death(v,u);
      else if (v===g.player && g.time>=triggerAt) {
        if (pathId==='shell' && v.hp<.4*v.maxHp) {
          triggerAt=g.time+16;
          shield(v,.25*v.maxHp);
          proc();
        } else if (pathId==='quake' && ++charges===3) {
          charges=0;
          triggerAt=g.time+3;
          ripple(v,194,85+8*v.level,1.25);
        }
      }
      return amount;
    }

    // Path effects run only from the action that triggered them. Secondary
    // impacts are ordinary damage and never count as casts or basic attacks.
    function proc() {
      g.stats.procs++;
      if (g.time-lastProc<.9) return;
      lastProc=g.time;
      event('path',{source:g.player,id:pathId,name:style.name});
      floating(g.player,style.name,'#ffdc82');
      effect('flash',g.player,g.player,67,.38);
    }
    function ripple(center,r,power,slow=0) {
      const p=g.player;
      proc();
      effect('aoe',p,center,r,.42,{color:'#ffc865'});
      for (const v of g.units) {
        if (building(v) || !attackable(p,v) || !reachable(center,v,r)) continue;
        damage(p,v,power);
        if (alive(v)) v.slow=Math.max(v.slow,slow);
      }
    }
    function onCast(u,index) {
      switch(pathId) {
        case 'ember': empoweredUntil=g.time+4;break;
        case 'forge':
          if (index===1) {
            restore(u,u.maxHp*.12);
            proc();
          }
          break;
        case 'wind':
          u.wind=3;
          refresh(u);
          proc();
          break;
        case 'bloom': {
          let target=u;
          for (const v of g.heroes) {
            if (v.team===u.team && alive(v) && reachable(u,v,400) && v.hp/v.maxHp<target.hp/target.maxHp) target=v;
          }
          if (target.hp<target.maxHp) {
            restore(target,target.maxHp*.10,u);
            effect('heal',u,target,83,.53);
            proc();
          }
          break;
        }
        case 'vow':
          if (index===1) {
            for (const v of g.heroes) {
              if (v.team!==u.team || !alive(v) || !reachable(u,v,320)) continue;
              v.vow=3;
              shield(v,v.maxHp*.13);
              refresh(v);
            }
            proc();
          }
          break;
      }
    }

    // Prefer heroes already in reach. Abilities never damage buildings.
    function pick(u,r,skills=false) {
      let best=null,score=Infinity;
      for (const v of g.units) {
        if (!attackable(u,v) || (skills&&building(v)) || !reachable(u,v,r)) continue;
        let rank=dist(u,v);
        if (v.kind==='hero') rank+=v.hp/v.maxHp*155-520;
        else if (building(v)) rank-=45;
        if (rank<score) { score=rank;best=v; }
      }
      return best;
    }
    function shield(u,value) {
      u.shield=Math.max(value,u.shield);
      u.shieldTime=3;
      effect('shield',u,u,52,.46);
    }
    function displace(v,d,n) {
      v.x+=d.x*n;v.y+=d.y*n;
      constrain(v,v.r,mode);
      v.waypoint=null;
    }

    function cast(u,index,dx,dy) {
      const h=heroes[u.hero],s=h.skills[index];
      if (!s || !alive(u) || u.stun>0 || u.cd[index]>0 || g.winner!==null) return false;
      u.recall=0;
      const moon=u===g.player && boons.has('moon');
      u.cd[index]=s.cd*(1-u.gear.cooldown/100)*(moon ? .9 : 1);
      u.swing=.25;
      const manual=!!(dx || dy),origin=point(u.x,u.y);
      const focused=manual?null:pick(u,s.range+(s.shape==='area'?s.radius*.56:0),true);
      let d=manual?unit(dx,dy):focused?direction(u,focused):u.dir;
      const sid=u.hero*3+index;
      // The archer's un-aimed roll retreats from the nearest threat.
      if (sid===4 && !manual) {
        const danger=pick(u,410,true);
        if (danger) d=direction(danger,u);
      }
      let length=s.range;
      if (focused && (s.shape==='area' || s.shape==='dash') && sid!==4)
        length=Math.min(length,dist(origin,focused)+(s.shape==='dash'?30:0));
      const end=offset(origin,d,length);
      const angle=Math.atan2(d.y,d.x);
      const radius=s.radius;
      const scale=(1+(u.level-1)*.076)*(1+u.gear.skill/100)*(moon?1.16:1);
      const support=scale*(1+u.gear.ward/100);
      const life=u.life;
      const active=()=>alive(u) && life===u.life;
      const fixed=s.shape==='area';
      if (s.shape!=='self') u.dir=d;
      event('cast',{source:u,index});
      if (u===g.player && style) onCast(u,index);

      function friends(fn) {
        for (const v of g.heroes) if (v.team===u.team && alive(v) && reachable(u,v,radius)) fn(v);
      }
      // Shapes share the same hit test as their indicators. Line and dash
      // shapes are capsules, including targets just beyond each endpoint.
      function strike(power,slow=0,stun=0,push=0) {
        const center=fixed?end:u;
        let hits=0,heroHits=0;
        for (const v of g.units) {
          if (!attackable(u,v) || building(v)) continue;
          if (fixed || s.shape==='self') {
            if (!reachable(center,v,radius)) continue;
          } else {
            const x=v.x-origin.x,y=v.y-origin.y;
            const forward=x*d.x+y*d.y;
            if (s.shape==='fan') {
              const lateral=Math.abs(x*d.y-y*d.x);
              if (forward<-v.r || dist2(origin,v)>(s.range+v.r)**2 ||
                  lateral > (forward*radius/s.range)+v.r) continue;
            } else if (dist2(v,offset(origin,d,clamp(forward,0,length)))>(radius+v.r)**2) continue;
          }
          hits++;
          if (v.kind==='hero') heroHits++;
          const execute=sid===14?1+1.2*(1-v.hp/v.maxHp):1;
          damage(u,v,power*scale*execute);
          if (u===g.player && v.kind==='hero' && active() && g.time>=triggerAt) {
            if (pathId==='thunder') {
              triggerAt=g.time+4;
              ripple(v,154,120+8*u.level);
            } else if (pathId==='frost') {
              triggerAt=g.time+3;
              v.slow=Math.max(v.slow,1.6);
              for (let i=0;i<3;i++) u.cd[i]=Math.max(0,u.cd[i]-1);
              proc();
            }
          }
          if (!alive(v)) continue;
          v.slow=Math.max(v.slow,slow);
          v.stun=Math.max(v.stun,stun);
          if (push>0) displace(v,d,push);
          if (push<0) displace(v,direction(v,center),Math.min(-push,Math.max(0,dist(center,v)-36)));
        }
        return {hits,heroHits};
      }
      function pulse(power,slow=0,stun=0,push=0) {
        effect('aoe',u,fixed?end:u,radius,.4,{angle});
        strike(power,slow,stun,push);
      }
      function repeat(count,interval,fn) {
        fn();
        for (let j=1;j<count;j++) delay(j*interval,()=>{if (fixed || active()) fn();});
      }
      function telegraph(wait,fn) {
        effect('telegraph',u,end,radius,wait);
        delay(wait,fn);
      }
      function beam(a,b) {
        effect('beam',u,a,radius,.29,{x2:b.x,y2:b.y,angle});
      }
      function dash() {
        displace(u,d,length);
        effect('dash',u,origin,radius,.31,{x2:u.x,y2:u.y,angle});
      }

      if (s.shape==='line') beam(origin,end);
      if (s.shape==='fan') {
        const spread=Math.atan2(radius,length);
        effect('slash',u,u,length,.32,{angle,spread});
        for (let i=-2;i<=2;i++) {
          const a=angle+i*spread/2;
          const tip=offset(origin,point(Math.cos(a),Math.sin(a)),length);
          effect('bolt',u,origin,10,.2,{x2:tip.x,y2:tip.y,angle:a});
        }
      }
      if (s.shape==='dash') dash();

      switch(sid) {
        case 0: strike(177,1.4); break;
        case 1: strike(126); shield(u,142*support); break;
        case 2: repeat(5,.36,()=>pulse(83,.55)); break;
        case 3: strike(192); break;
        case 4: u.haste=3.2; refresh(u); break;
        case 5: telegraph(.35,()=>repeat(3,.65,()=>pulse(148,1.2))); break;
        case 6:
          strike(124);
          delay(.42,()=>{beam(end,origin);strike(119,.8);});
          break;
        case 7: telegraph(.26,()=>pulse(115,0,1.2)); break;
        case 8: telegraph(.7,()=>pulse(480,.9)); break;
        case 9: pulse(155,2); break;
        case 10: friends(v=>shield(v,216*support)); break;
        case 11: strike(294,0,1.5,88); break;
        case 12: if (strike(148).heroHits>0) u.cd[0]*=.5; break;
        case 13:
          if (strike(154,1.8).hits>0) {restore(u,116*support);effect('heal',u,u,64,.42);}
          break;
        case 14: strike(282); break;
        case 15: strike(160,0,1); break;
        case 16: friends(v=>restore(v,212*support,u));effect('heal',u,u,radius,.52);break;
        case 17: repeat(5,.53,()=>{pulse(67);friends(v=>restore(v,59*support,u));});break;
        case 18: strike(187,0,0,60);break;
        case 19: u.fury=4;refresh(u);effect('flash',u,u,96,.51);break;
        case 20: dash();end.x=u.x;end.y=u.y;pulse(347,0,1.15);break;
        case 21: strike(213,.8,0,86);break;
        case 22: shield(u,145*support);friends(v=>restore(v,129*support,u));effect('heal',u,u,radius,.52);break;
        case 23: telegraph(.28,()=>repeat(4,.45,()=>pulse(114,.8,0,-81)));break;
        case 24: strike(179);break;
        case 25: telegraph(.26,()=>pulse(132,0,1));break;
        case 26: u.marksman=5;refresh(u);effect('flash',u,u,106,.52);break;
        case 27: if(strike(165).hits>0) restore(u,106*support);break;
        case 28: strike(114,1.7);shield(u,166*support);break;
        case 29: pulse(310,0,1.6,-184);break;
      }
      u.action={start:g.time,angle,skill:index,seq:(u.action?.seq||0)+1};
      return true;
    }

    function basic(u,v) {
      u.target=v;
      if (u.attackCd>0 || !attackable(u,v) || !reachable(u,v)) return;
      u.swing=.25;
      u.dir=direction(u,v);
      u.attackCd=u.period;
      const angle=Math.atan2(u.dir.y,u.dir.x);
      if (u.kind==='hero' && !(u.action?.skill>=0 && g.time-u.action.start<.12)) {
        u.action={start:g.time,angle,skill:-1,seq:(u.action?.seq||0)+1};
      }
      let power=u.damage;
      if (u===g.player && pathId==='ember' && g.time<empoweredUntil) {
        empoweredUntil=0;
        power*=1.8;
        proc();
      }
      if (u.ranged) {
        const duration=.07+dist(u,v)/1380;
        const life=v.life;
        effect('bolt',u,u,building(u)?18:u.kind==='hero'?12:8,duration,{x2:v.x,y2:v.y,target:v,angle});
        delay(duration,()=>{
          if (life!==v.life || !attackable(u,v)) return;
          damage(u,v,power,true);
          if (u===g.player && pathId==='echo' && alive(u) && ++charges===3) {
            charges=0;
            ripple(v,155,power*.6);
          }
        });
      } else {
        effect('slash',u,u,u.range+9,.23,{angle});
        damage(u,v,power,true);
      }
    }
    function walk(u,d,dt,speed=u.speed) {
      const amount=speed*dt*(u.slow>0 ? .54 : 1);
      const x=u.x,y=u.y;
      u.x+=d.x*amount;u.y+=d.y*amount;
      constrain(u,u.r,mode);
      u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;
      if (u.swing<=0) u.dir=d;
    }
    function toward(u,dest,dt) {
      // Use a cached detour only for blocked segments. Minions usually
      // follow a straight lane without doing any graph searches.
      let p=dest;
      if (mode===5 && rocks.length && !clear(u,dest)) {
        if (!u.waypoint || dist2(u,u.waypoint)<12**2 || g.time>u.repath) {
          u.waypoint=route(u,point(dest.x,dest.y),mode,nav)[0];
          u.repath=g.time+.72;
        }
        p=u.waypoint;
      } else u.waypoint=null;
      const gap=dist(u,p);
      if (gap>.5) walk(u,direction(u,p),dt,Math.min(u.speed,gap/dt));
    }
    function playerTurn(u,dt) {
      const control=u.control;
      if (u.recall>0) {
        u.recall=Math.max(0,u.recall-dt);
        if (u.recall===0) {
          u.x=u.spawn.x;u.y=u.spawn.y;
          effect('flash',u,u,109,.6);
        }
        return;
      }
      if (control.dx || control.dy) walk(u,point(control.dx,control.dy),dt);
      // Attacking never walks the player towards a target.
      u.target=control.attack?pick(u,u.range):null;
      if (u.target) basic(u,u.target);
      else if (control.attack) practice(u);
    }

    function defend(u) {
      if (!attackable(u,u.target) || !reachable(u,u.target)) u.target=null;
      if (!u.target && u.brain<=0) {
        u.brain=.16;
        let best=Infinity;
        for(const v of g.units) {
          if (building(v) || !attackable(u,v) || !reachable(u,v)) continue;
          const value=dist2(u,v)+(v.kind==='hero'?500000:0);
          if (value<best) {u.target=v;best=value;}
        }
      }
      if (u.target) basic(u,u.target);
    }
    function follow(u,dt,direction=1) {
      const lane=lanes[u.lane];
      const p=lane.at(lane.progress(u)+side(u)*direction*139);
      toward(u,p,dt);
    }
    function minionTurn(u,dt) {
      if (!attackable(u,u.target) || !reachable(u,u.target,342)) u.target=null;
      if (!u.target && u.brain<=0) {
        u.brain=.23;
        let best=Infinity;
        for (const v of g.units) {
          if (!attackable(u,v) || !reachable(u,v,279)) continue;
          if (v.kind==='minion' && u.lane!==v.lane) continue;
          const score=dist(u,v)+(v.kind==='hero'?64:0);
          if (score<best) {u.target=v;best=score;}
        }
      }
      if (!u.target) follow(u,dt);
      else if (reachable(u,u.target)) basic(u,u.target);
      else toward(u,u.target,dt);
    }
    function botAbility(u,v) {
      const h=heroes[u.hero];
      if (u.hp<.54*u.maxHp) heal(u);
      if (u.retreat || !alive(v) || building(v)) return;
      for (const i of [2,1,0]) {
        if (u.cd[i]>0) continue;
        const s=h.skills[i],sid=u.hero*3+i;
        const reach=s.shape==='self'?s.radius:s.range;
        if (!reachable(u,v,reach)) continue;
        if (i===2 && v.kind!=='hero') continue;
        if ((sid===10 || sid===16 || sid===22) &&
            !g.heroes.some(a=>a.team===u.team && alive(a) && reachable(u,a,s.radius) && a.hp<a.maxHp*.78)) continue;
        if (sid===4 && (v.kind!=='hero' || dist(u,v)>169)) continue;
        if (sid===14 && v.hp>v.maxHp*.66) continue;
        if (i===1 && s.shape==='dash' && v.kind!=='hero') continue;
        cast(u,i);
        break;
      }
    }
    function threatened(u) {
      for (const tower of g.towers.concat(g.bases)) {
        if (tower.team===u.team || !alive(tower) || !reachable(tower,u,tower.range+65)) continue;
        if (g.time>122 && u.hp/u.maxHp>.48 && !tower.locked) continue;
        if (tower.target===u || !g.units.some(v=>v.kind==='minion' && v.team===u.team && alive(v) && reachable(tower,v))) return tower;
      }
      return null;
    }
    function botTurn(u,dt) {
      if (u.brain<=0) {
        u.brain=.21+(u.id%4)*.023;
        const next=recommend(u);
        if (next!==-1) buy(u,next);
        if (u.hp<u.maxHp*.23 && u.healCd>0) u.retreat=true;
        if (u.retreat && u.hp>u.maxHp*.87) u.retreat=false;
        const danger=threatened(u);
        u.avoid=danger;
        const core=g.bases[1-u.team];
        const v=attackable(u,core) && reachable(u,core,385) && (g.time>122 || core.hp<core.maxHp*.3) ? core:pick(u,475);
        u.target=v;
        if (!danger || (v && v.kind==='hero' && reachable(u,v))) botAbility(u,v);
      }
      if (u.retreat) {
        if (dist2(u,HOME[u.team])>155**2) follow(u,dt,-1);
        return;
      }
      if (alive(u.avoid)) { follow(u,dt,-1); return; }
      const v=u.target;
      // Middle-lane bots deliberately contest the crossing. They can attack
      // in the ring but can still be displaced, forced to retreat or flanked.
      if (shrine?.active && u.lane===1 && dist2(u,shrine)<500**2 && u.hp>.35*u.maxHp) {
        if (attackable(u,v) && reachable(u,v)) basic(u,v);
        if (dist2(u,shrine)>(shrine.r*.74)**2) toward(u,shrine,dt);
        return;
      }
      if (!attackable(u,v)) {follow(u,dt);return;}
      if (reachable(u,v)) {
        basic(u,v);
        if (u.ranged && v.kind==='hero' && !v.ranged && dist(u,v)<u.range*.56 && u.attackCd>.25)
          follow(u,dt,-1);
      } else toward(u,v,dt);
    }

    function heroUpdate(u,dt) {
      u.healCd=Math.max(0,u.healCd-dt);
      for (let i=0;i<3;i++) u.cd[i]=Math.max(0,u.cd[i]-dt);
      if (!alive(u)) {
        u.respawn=Math.max(0,u.respawn-dt);
        if (!u.respawn) {
          u.life++;
          u.hp=u.maxHp;u.x=u.spawn.x;u.y=u.spawn.y;
          u.retreat=false;u.avoid=u.waypoint=null;u.brain=0;
          // In the late game reinforcements group up through an open lane.
          if (mode===5 && g.time>135 && !u.human) {
            const open=g.towers.filter(t=>!alive(t) && t.team!==u.team);
            if (open.length) u.lane=(open.find(t=>t.lane===1) || open[0]).lane;
          }
          // Leave time to react to attackers already besieging the spawn.
          if (g.heroes.some(v=>v.team!==u.team && alive(v) && dist2(v,u)<550**2)) {
            shield(u,Math.round(u.maxHp*.50));
          }
          effect('flash',u,u,111,.6);
          event('respawn',{source:u});
        }
        return;
      }
      if (u.haste>0 || u.fury>0 || u.marksman>0 || u.wind>0 || u.vow>0) {
        u.wind=Math.max(0,u.wind-dt);
        u.vow=Math.max(0,u.vow-dt);
        u.haste=Math.max(0,u.haste-dt);
        u.fury=Math.max(0,u.fury-dt);
        u.marksman=Math.max(0,u.marksman-dt);
        refresh(u);
      }
      if (dist2(u,HOME[u.team])<220**2) restore(u,u.maxHp*(g.time-u.lastHurt<2 ? .035 : .17)*dt,null);
      else if (g.time-u.lastHurt>5) restore(u,u.maxHp*.009*dt,null);
      if (u.stun>0) return;
      if (u.human) playerTurn(u,dt);
      else botTurn(u,dt);
    }
    // Gentle separation keeps waves legible while allowing heroes to walk
    // through a crowd. Towers, cores and terrain remain stationary.
    function separate() {
      const units=g.units;
      for(let i=0;i<units.length;++i) {
        const a=units[i];
        if (!alive(a) || building(a)) continue;
        for (let j=0;j<i;j++) {
          const b=units[j];
          if (!alive(b)) continue;
          // The home tower sits exactly on the opening diagonal. It must
          // not trap a player following the lane with a steady joystick.
          if (a.human && building(b) && a.team===b.team) continue;
          const min=(a.r+b.r)*(building(b) ? .76 : .93);
          const dx=a.x-b.x,dy=a.y-b.y;
          if (Math.abs(dx)>=min || Math.abs(dy)>=min) continue;
          const len=Math.sqrt(dx*dx+dy*dy);
          if (len>=min) continue;
          const d=len?point(dx/len,dy/len):point(1,0);
          // Passing waves go around the player instead of dragging them.
          const weight=building(b)?1:a.human && b.human ? .5 : b.human?1:a.human?0:
            a.kind==='minion' && b.kind==='hero' ? .91 : .5;
          displace(a,d,(min-len)*weight*.35);
          if (weight<1) displace(b,d,-(min-len)*(1-weight)*.35);
        }
      }
    }
    function tick(dt) {
      g.time+=dt;
      for (let i=g.fx.length-1;i>=0;--i) {
        const fx=g.fx[i];
        fx.time+=dt;
        if (fx.time>=fx.duration) g.fx.splice(i,1);
      }
      for(let i=later.length-1;i>=0;--i) {
        if (later[i].time<=g.time+1e-8) {
          const task=later.splice(i,1)[0];
          task.action();
          if (g.winner!==null) return;
        }
      }
      if (g.time>=nextWave) spawnWave();
      if (g.time>=nextGold) {
        nextGold++;
        for (const u of g.heroes) gain(u,6,5);
      }
      for (const u of g.units) {
        u.vx=u.vy=0;
        u.brain-=dt;
        u.stun=Math.max(0,u.stun-dt);
        u.slow=Math.max(0,u.slow-dt);
        u.swing=Math.max(0,u.swing-dt);
        u.attackCd=Math.max(0,u.attackCd-dt);
        if (u.shieldTime>0 && (u.shieldTime-=dt)<=0) u.shield=0;
        if (u.kind==='hero') heroUpdate(u,dt);
        else if (alive(u) && u.stun<=0) {
          if (building(u)) defend(u);
          else minionTurn(u,dt);
        }
        if (g.winner!==null) return;
      }
      for (let i=g.units.length-1;i>=0;--i) {
        if (g.units[i].kind==='minion' && !alive(g.units[i])) g.units.splice(i,1);
      }
      separate();
      if (shrine) tickShrine(dt);
    }
    function step(dt) {
      if (!Number.isFinite(dt) || dt<=0 || g.winner!==null) return;
      // Keep large frames stable if a caller misses a timer tick.
      const parts=Math.ceil(dt*60);
      for(let i=0;i<parts && g.winner===null;i++) tick(dt/parts);
    }
    return g;
  }
  root.Engine={heroes,items,categories,builds,stages,pathsByRole,blessings,create};
})(globalThis);
