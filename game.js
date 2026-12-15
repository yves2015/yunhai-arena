(() => {
'use strict';
const $=id=>document.getElementById(id);
const all=selector=>Array.from(document.querySelectorAll(selector));
const html=(id,content)=>{$(id).innerHTML=content};
function write(el,value) {
  if(el.textContent!==String(value)) el.textContent=value;
}
const pressed=(el,yes)=>el.setAttribute('aria-pressed',String(yes));
const paths={
  trophy:'M7 3H17V8Q17 15 12 15Q7 15 7 8ZM7 5H3Q3 12 8 12M17 5H21Q21 12 16 12M12 15V19M7 21H17M10 19H14',
  book:'M12 6Q8 3 2 4V18Q8 17 12 20Q16 17 22 18V4Q16 3 12 6V20M5 8L9 9M15 9L19 8M15 12L19 11M5 11L9 12',
  sound:'M3 9H7L12 4V20L7 15H3ZM16 8C18.4 10 18.4 14 16 16M19 5C23 9 23 15 19 19',
  mute:'M3 9H7L12 4V20L7 15H3ZM16 9L22 15M16 15L22 9',
  costume:'M8 3Q12 7 16 3L22 7L19 12L17 11V21H7V11L5 12L2 7ZM8 3L14 10M16 3L7 14M7 14H17M7 17H17',
  swap:'M4 8H20L16 4M20 16H4L8 20',next:'M4 4L12 12L4 20M12 4L20 12L12 20',
  duel:'M20 3L15 4L5 15L9 19L20 8ZM3 13L11 21M7 17L3 21M9 7L7 4L3 3L4 8L7 11M16 14L21 19M14 21L21 14',
  team:'M12 2L8 4V8L12 12L16 8V4ZM7 21V16L12 13L17 16V21M5 7L2 8V11L5 14L7 12M5 16L2 18V21M19 7L22 8V11L19 14L17 12M19 16L22 18V21',
  coin:'M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2ZM12 7L17 12L12 17L7 12Z',
  plus:'M12 4V20M4 12H20',pause:'M8 5V19M16 5V19',
  recall:'M12 2L8 7L12 12L16 7ZM6 9C-6 21 30 21 18 9M4 17Q12 25 20 17M12 12V16',
  heal:'M9 3H15V9H21V15H15V21H9V15H3V9H9Z',
  attack:'M21 2L15 4L5 15L9 19L20 9ZM18 6L8 16M2 12L12 22M7 17L3 21M2 20L4 22',
  close:'M5 5L19 19M19 5L5 19',right:'M8 4L16 12L8 20',back:'M16 4L8 12L16 20',
  cross:'M12 2L20 6V17L12 22L4 17V6ZM7 12H17M12 7V17'
};
function icon(key){
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${key==='pause'?3.8:1.65}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
}
const skillIcon=n=>`<span class="skill" style="--x:${n%6*20}%;--y:${Math.floor(n/6)*20}%"></span>`;
const url=key=>window.BUNDLED_ART?.[key]||`art/${key}.webp`;
const face=(h,skin=0)=>url((skin?'costume':'face')+h);
const portrait=(n,s,attribute)=>`<button class="portrait" ${attribute} aria-label="${Engine.heroes[n].name}"><img src="${face(n,s)}" alt=""><span>${Engine.heroes[n].name}</span><i></i></button>`;
const heroes=Engine.heroes,items=Engine.items;
const roleTabs=['全部','战士','坦克','刺客','法师','射手','辅助'];
const laneByRole={战士:0,坦克:0,法师:1,射手:2,刺客:2,辅助:2};
const specialties=['突进 · 连斩','火雨 · 速射','冰封 · 爆发','护盾 · 强控','突袭 · 收割',
  '治疗 · 定身','击退 · 开团','牵引 · 保护','远射 · 连发','聚敌 · 承伤'];
const tactics=[
  '先用流虹减速，再踏云近身。等敌人失去位移时，发动万剑归墟。',
  '用焰翎清理兵线，离火步拉开距离，再用火雨封住退路。',
  '用凝霜留住敌人，接天河坠。调整站位，让月轮往返都能命中。',
  '用裂地冲打断敌人，接岩震减速。山门留给被围攻的队友。',
  '用影穿切入后排，夜刃回复生命，最后用绝影收割残血目标。',
  '用缠枝拦住突进的敌人。靠近队友施放灵泉，在人群中开启万木同春。',
  '先开燃锋，用炎龙跃落入敌阵，再用破阵把目标推向己方。',
  '用海眼聚拢敌人，回澜保护身边队友。被近身时用潮汐击退。',
  '先用锁星定住目标，接星轨。开启千机引后，保持距离持续普攻。',
  '用拂尘突入人群，接万象寂聚敌。听松命中后能恢复生命。'
];
const titles=['云阙剑仙','丹霞神射','月宫星使','金阙神将','夜行无踪','青林灵使','燎原骁将','沧溟神女','云城巧匠','伏虎行者'];
const skins=[
  ['鹤影流光','赤龙焚天'],['凤舞长空','霜羽凌冬'],['月落星河','金乌照夜'],['雄关金狮','极地壁垒'],['紫夜无声','白羽破晓'],
  ['林深见鹿','樱落春山'],['赤焰龙骑','寒江飞雪'],['碧海潮生','幻海明珠'],['鎏金机巧','霓虹追光'],['松风入定','烈日金身']
];
const saveKey='yunhai.profile.v1';
let prefs={mode:5,hero:0,skins:Array(10).fill(0),opponent:-1,audio:true,total:0,wins:0,records:[]};
try {
  const data=JSON.parse(localStorage.getItem(saveKey));
  if(data&&heroes[data.hero]&&[1,5].includes(data.mode)&&data.skins?.length===10&&Array.isArray(data.records)) Object.assign(prefs,data);
} catch {}
let memoryOnly=false;
function save(){
  try{localStorage.setItem(saveKey,JSON.stringify(prefs))}
  catch{if(!memoryOnly){memoryOnly=true;toast('存储不可用，本次战绩仅在游戏内保留')}}
}
const skin=()=>prefs.skins[prefs.hero];
const fmt=time=>[Math.floor(time/60),Math.floor(time)%60].map(n=>String(n).padStart(2,'0')).join(':');
const kda=u=>[u.kills,u.deaths,u.assists].join(' / ');
const laneName=['上路','中路','下路'];
const modeName=mode=>mode===1?'1V1 · 飞花台':'5V5 · 云阙谷';
const audio=window.Music;
function sound(key){if(prefs.audio)audio?.play(key)}
function syncAudio(){
  audio?.set(prefs.audio);
  all('[data-action="audio"]').forEach(b=>{b.innerHTML=icon(prefs.audio?'sound':'mute');pressed(b,prefs.audio);b.title=prefs.audio?'关闭声音':'开启声音'});
}
function music(){audio?.scene(document.hidden?'off':!game?'lobby':dialog||game.winner!==null?'pause':'arena')}
let game=null,scene=null,dialog='',loading=false;
const victory=()=>game.winner===game.player.team;
let toastTimer,noticeTimer;
function toast(s,ms=1700){
  write($('toast'),s);$('toast').hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,ms);
}
function notice(s,duration=2000,tone=''){
  write($('banner'),s);$('banner').className=tone;$('banner').hidden=false;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('banner').hidden=true,duration);
}
function showHero(){
  const n=prefs.hero,h=heroes[n],s=skin(),pic=new Image();
  pic.alt=h.name+' · '+skins[n][s];pic.src=url((s?'alt':'hero')+n);
  const request=n*2+s;
  const reveal=()=>{
    if(request!==prefs.hero*2+skin())return;
    const box=$('panorama');
    const prev=box.lastElementChild;
    box.replaceChildren(...(prev?[prev,pic]:[pic]));
    if(prev)setTimeout(()=>prev.remove(),630);
  };
  if(pic.complete)reveal();else pic.onload=reveal;
  write($('name'),h.name);write($('title'),titles[n]);write($('role'),h.role);write($('skinName'),skins[n][s]);
  $('skin').title='切换皮肤 · '+skins[n][1-s];
  all('.skin-gems i').forEach((el,i)=>el.classList.toggle('lit',i===s));
  html('abilities',h.skills.map((skill,i)=>`<button class="ability" data-info="${i}" aria-label="${skill.name} 技能说明">${skillIcon(n*3+i)}${skill.name}</button>`).join(''));
  all('#roster [data-pick]').forEach((b,i)=>{
    pressed(b,n===i);
    const img=b.querySelector('img'),src=face(i,prefs.skins[i]);
    if(img.getAttribute('src')!==src)img.src=src;
  });
  if(!$('draft').hidden)updateDraft();
}
function showMode(){
  all('[data-mode]').forEach(el=>pressed(el,+el.dataset.mode===prefs.mode));
  for(const id of ['opponent','draftRival']){
    $(id).hidden=prefs.mode!==1;
    html(id,`对手 <span>${heroes[prefs.opponent]?.name||'随机英雄'}</span>${icon('right')}`);
  }
}
function draft(){
  if(game)lobby();
  $('hall').hidden=true;
  $('draft').hidden=false;
  $('lobby').classList.add('drafting');
  $('draft').querySelector('[data-action="back"]').setAttribute('aria-label',tour.choosing?'返回星图':'返回大厅');
  $('paths').hidden=!tour.choosing;
  $('draftRival').hidden=tour.choosing||prefs.mode!==1;
  $('draft').classList.toggle('expedition',tour.choosing);
  write($('draftMode'),tour.choosing?'逐星远征 · 踏星渡':modeName(prefs.mode));
  html('roleTabs',roleTabs.map(name=>`<button data-role="${name}">${name}</button>`).join(''));
  html('candidates',heroes.map((h,n)=>portrait(n,prefs.skins[n],`data-hero="${n}" title="${h.role} · ${h.name}"`)).join(''));
  $('candidates').insertAdjacentHTML('beforeend','<div id="heroStats" hidden></div><p id="heroTip" hidden></p>');
  filterRole('全部');
  sound('select');
}
function backToHall(){
  tour.dismiss();$('travel').hidden=true;
  $('lobby').hidden=false;
  $('draft').hidden=true;
  $('hall').hidden=false;
  $('lobby').classList.remove('drafting');
}
function filterRole(role){
  $('heroStats').hidden=$('heroTip').hidden=role==='全部';
  all('[data-role]').forEach(b=>pressed(b,b.dataset.role===role));
  all('[data-hero]').forEach(b=>{b.hidden=role!=='全部'&&heroes[b.dataset.hero].role!==role});
  if(role!=='全部'&&heroes[prefs.hero].role!==role){
    prefs.hero=heroes.findIndex(h=>h.role===role);
    showHero();save();
  }else updateDraft();
}
function updateDraft(){
  const n=prefs.hero,h=heroes[n],s=skin(),gear=Engine.builds[h.role];
  if(!$('heroStats').hidden){
    html('heroStats',[['生命',h.hp],['普攻',h.damage],['射程',h.range],['移速',h.speed]].map(([key,value])=>`<span>${key}<b>${value}</b></span>`).join(''));
    write($('heroTip'),tactics[n]);
  }
  write($('draftName'),h.name);write($('draftRole'),h.role);
  write($('draftSkin').querySelector('b'),skins[n][s]);
  $('draftSkin').title='切换皮肤 · '+skins[n][1-s];
  tour.renderPaths(n);
  const lane=!tour.choosing&&prefs.mode===5?laneName[laneByRole[h.role]]:h.range>=200?'远程':'近战';
  html('specialty',`<b>${lane}</b>${specialties[n]}`);
  all('[data-hero]').forEach(b=>{
    const i=+b.dataset.hero;
    pressed(b,i===n);
    if(i===n&&b.querySelector('img').getAttribute('src')!==face(i,s))b.querySelector('img').src=face(i,s);
  });
  html('draftAbilities',h.skills.map((v,i)=>`<button data-info="${i}" aria-label="${v.name} 技能说明">${skillIcon(n*3+i)}<span>${v.name}</span></button>`).join(''));
  html('draftGear',gear.slice(0,3).map(i=>`<button data-build="${i}" aria-label="${items[i].name} 出装说明">${GearShop.icon(i)}<span>${items[i].name}</span></button>`).join(''));
}
function showBuild(focus){
  const h=heroes[prefs.hero];
  const rows=Engine.builds[h.role].map(i=>{
    const v=items[i];
    const recipe=v.recipe.map(id=>items[id].name).join(' + ');
    const stats=v.desc.split(' · ').map(part=>`<span class="attribute">${part}</span>`).join('');
    return `<div class="detail ${i===focus?'accent':''}">${GearShop.icon(i)}<div><b>${v.name}</b><small>${v.category} · ${v.cost} 金币</small><p>${stats}</p><p class="parts">${recipe?'材料　'+recipe:'基础装备'}</p></div></div>`;
  }).join('');
  openDialog('build',h.name+' · 推荐出装',`<div class="build-items">${rows}</div>`,action('close','返回选角',true));
}
function init(){
  all('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
  html('roster',heroes.map((_,n)=>portrait(n,prefs.skins[n],`data-pick="${n}"`)).join(''));
  html('dust',Array.from({length:22},(_,i)=>`<i style="left:${i*67%101}%;animation-duration:${8+i%8}s;animation-delay:-${i*1.71}s"></i>`).join(''));
  showHero();showMode();syncAudio();music();
}

// Overlays release all inputs. Only a single-player battle pauses its clock.
function openDialog(kind,title,body,footer='',back='close'){
  clearInput();clearTimeout(toastTimer);$('toast').hidden=true;dialog=kind;music();
  $('overlay').hidden=false;
  $('dialog').className=kind;
  html('dialog',`<div class="dialog-head"><h3 id="dialogTitle">${title}</h3>${back?`<button class="round" aria-label="关闭" data-action="${back}">${icon('close')}</button>`:''}</div>
    <div class="content">${body}</div>${footer?`<div class="dialog-buttons">${footer}</div>`:''}`);
  if(kind==='result')$('dialog').classList.toggle('won',victory());
}
function closeDialog(){
  if(game&&game.winner!==null)return;
  dialog='';$('overlay').hidden=true;resetClock();music();
}
const action=(key,label,primary=false)=>`<button class="smallbtn ${primary?'main':''}" data-action="${key}">${label}</button>`;
function skills(n,focus=-1){
  const h=heroes[n];
  return `<div class="skill-list">${h.skills.map((s,i)=>`<div class="detail ${i===focus?'accent':''}">${skillIcon(n*3+i)}<div><b>${s.name}</b><small>${s.cd} 秒冷却</small><p>${s.desc}</p></div></div>`).join('')}</div>`;
}
function help(){
  const rows=[
    ['取胜','跟随兵线，摧毁敌方任意一座防御塔，再击破敌方云核。兵线进塔能减弱建筑防护。'],
    ['联机','大厅右上点好友联机。房主选模式建房，好友连同一 Wi-Fi，输入九位房间号。5V5 可点空位换队。联机时打开菜单不会暂停。'],
    ['远征','三关沿用同一英雄和流派，每次过关可选一份祝福。站入星阵 2.5 秒即可占领，交战双方在阵内会暂停进度。'],
    ['分路','1V1 单路决斗。5V5 推荐战士和坦克走上路，法师走中路，射手搭配辅助或刺客走下路。'],
    ['移动','只用左下角摇杆控制方向，松手即停。小地图仅供观察，普攻不会自动追击。'],
    ['战斗','按住大剑持续普攻。点按技能自动瞄准，按住拖动调整方向，拖到取消区松手可撤销。'],
    ['装备','点金币查看本职业装备。购买进阶装备时，已有材料会自动抵扣，合成后材料消耗。'],
    ['补给','回城需引导 3 秒，受伤或移动会打断。己方云核附近可快速回血。'],
    ['键盘','空格普攻，Q / E / R 施法，F 治疗，B 回城，P 商店，Esc 暂停。']
  ];
  openDialog('help','对战指南',rows.map(([a,b])=>`<div class="guide"><b>${a}</b><p>${b}</p></div>`).join(''),action('close','知道了',true));
}
function history(){
  const list=prefs.records.map(r=>`<div class="history"><img src="${face(r.hero,r.skin)}" alt=""><b>${heroes[r.hero].name}</b><span>${r.online?r.mode+'V'+r.mode+' · 联机':Engine.stages[r.stage-1]?.name||modeName(r.mode)}</span><span>${r.kda}</span><span>${fmt(r.time)}</span><b class="${r.win?'positive':'negative'}">${r.win?'胜利':'落败'}</b></div>`).join('');
  openDialog('records','对战记录',`<div class="stats"><span>累计对局 <b>${prefs.total}</b></span><span>胜场 <b>${prefs.wins}</b></span><span>胜率 <b>${prefs.total?Math.round(prefs.wins/prefs.total*100):0}%</b></span></div>${list||'<p class="empty">完成第一场对战后，这里会记下你的战绩。</p>'}`);
}
function rivals(){
  openDialog('rivals','选择对手',`<div class="choices">${heroes.map((h,i)=>portrait(i,0,`data-rival="${i}" aria-pressed="${prefs.opponent===i}"`)).join('')}</div>`,action('random','随机英雄',true));
}
function shop(){
  GearShop.open(game,openDialog);
}
function campHint(){
  return game.player.team?'红方 · 向左下进攻':'蓝方 · 向右上进攻';
}
function pause(){
  if(!game||game.winner!==null)return;
  if(game.online){
    openDialog('pause','联机对战',`<div class="summary">${campHint()}　 ${game.player.name}</div>
      <p class="pause-goal">战斗仍在继续。${party.room.host?'房主退出将结束所有人的对局，请保持游戏在前台。':'你退出后，电脑会接管英雄。'}</p>${skills(game.player.hero)}`,
      action('leave','退出对局')+action('score','战况')+action('close','继续对战',true));
    return;
  }
  const place=game.stage?game.mode+'V'+game.mode+' · 逐星远征':modeName(game.mode);
  openDialog('pause','对战暂停',`<div class="summary">${place}　 ${fmt(game.time)}　 ${game.player.name} · ${laneName[game.player.lane]}</div>${tour.pause(game)}${skills(game.player.hero)}`,
    action('leave','退出对局')+action('score','战况')+action('close','继续对战',true));
}
function score(result=false){
  const won=victory();
  const team=t=>`<div class="team team${t}"><div class="tabline"><b>${t===game.player.team?'我方':'敌方'}　${game.score[t]}</b><small>击杀 / 阵亡 / 助攻</small></div>${game.heroes.filter(u=>u.team===t).map(u=>
    `<div class="history ${u===game.player?'mine':''}"><img src="${face(u.hero,u.skin)}" alt=""><div><b>${u.name}${u===game.player?' · 我':''}</b><small>Lv.${u.level}</small></div><div class="gear">${u.items.map(i=>GearShop.icon(i)).join('')}</div><span>${kda(u)}</span></div>`).join('')}</div>`;
  openDialog(result?'result':'score',result?(won?'胜利':'落败'):'对战详情',
    `${result&&game.stage?tour.result(game):''}<div class="summary">${game.online?'好友联机 · '+(game.player.team?'红方':'蓝方'):game.stage?Engine.stages[game.stage-1].name:modeName(game.mode)}　 ${fmt(game.time)}　 ${result?(won?'敌方云核已被摧毁':'我方云核已被摧毁'):'摧毁敌方云核取得胜利'}</div><div class="tally"><span>英雄伤害 <b>${Math.round(game.stats.heroDamage)}</b></span><span>建筑伤害 <b>${Math.round(game.stats.towerDamage)}</b></span><span>治疗 <b>${game.stats.healing}</b></span><span>清兵 <b>${game.stats.minions}</b></span>${game.stage?`<span>占阵 <b>${game.stats.captures}</b></span>`:''}</div><div class="teams">${team(0)}${team(1)}</div>`,
    result?(game.online?action('wifiQuit','离开房间')+action('wifiAgain','返回房间',true):game.stage?tour.actions(game):action('lobby','返回大厅')+action('again','再战一局',true)):action('close','继续对战',true),result?'':'close');
}
function buy(i){
  if(!game||game.winner!==null)return;
  if(game.online){
    if(!game.quote(i).ready){toast(GearShop.failure(game,i));return}
    party.room.input('buy',i);return;
  }
  if(!game.buy(i)){toast(GearShop.failure(game,i));return}
  if(dialog==='shop'){GearShop.refresh(game);sound('buy')}
  updateHud();
}
function click(b){
  const d=b.dataset,a=d.action;
  if(loading)return;
  if(party.click(d)||tour.handle(d))return;
  if(a==='audio'){prefs.audio=!prefs.audio;syncAudio();save();music();sound('tap');return}
  if(a==='start'||a==='again'){draft();return}
  if(a==='back'){if(tour.choosing)tour.visit();else backToHall();sound('tap');return}
  if(a==='confirm'){start(tour.ready());return}
  if(d.role!==undefined){filterRole(d.role);sound('tap');return}
  if(d.build!==undefined){showBuild(+d.build);sound('tap');return}
  if(a==='skin'){prefs.skins[prefs.hero]=1-skin();showHero();save();sound('skin');return}
  if(d.pick!==undefined||d.hero!==undefined){prefs.hero=+(d.pick??d.hero);showHero();save();sound('select');return}
  if(d.mode){prefs.mode=+d.mode;showMode();save();sound('select');return}
  if(d.buy!==undefined){buy(+d.buy);return}
  if(d.info!==undefined){openDialog('skills',heroes[prefs.hero].name+' · 技能',skills(prefs.hero,+d.info),action('close','返回选角',true))}
  if(d.rival!==undefined||a==='random'){prefs.opponent=a==='random'?-1:+d.rival;showMode();closeDialog();save()}
  if(a==='opponent')rivals();
  if(a==='history')history();
  if(a==='help')help();
  if(a==='pause')pause();
  if(a==='shop')shop();
  if(a==='score')score();
  if(a==='close')closeDialog();
  if(a==='leave'&&game.online){
    openDialog('leave',party.room.host?'解散对局':'退出联机',
      `<p class="empty">${party.room.host?'房主退出后，所有人的对局都将结束。':'你的英雄将交给电脑，其他人可以继续。'}本局不计入你的战绩。</p>`,
      action('close','继续对战')+action('wifiQuit','确认退出',true),'pause');
    return;
  }
  if(a==='leave')openDialog('leave','退出对局',game.stage?'<p class="empty">保留已通过的关卡与祝福。下次从本关开头继续。</p>':'<p class="empty">这场对战的进度将丢失，本局不会计入战绩。</p>',action('pause','继续留在本局')+action(game.stage?'map':'lobby','确认退出',true),'pause');
  if(a==='lobby')lobby();
  sound('tap');
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b&&!b.closest('.pad')&&!b.disabled&&(!dialog||b.closest('#dialog')))click(b);
  else if(e.target===$('overlay')&&dialog!=='result')closeDialog();
});


// Load artwork once, independently of device network and browser caches.
let textures;
function loadArt(){
  if(!textures){
    const image=k=>new Promise((resolve,reject)=>{
      const p=new Image();
      p.onload=()=>resolve(p);p.onerror=()=>reject(new Error(k));p.src=url(k);
    });
    textures=Promise.all(['map','duel','units','units1','structures',...heroes.map((_,i)=>'face'+i),...heroes.map((_,i)=>'costume'+i)].map(image))
      .then(([map,duel,first,second,structures,...portraits])=>({map,duel,structures,sprites:[first,second],faces:portraits.slice(0,10),costumes:portraits.slice(10)}))
      .catch(err=>{textures=null;throw err});
  }
  return textures;
}
const keys=new Set(), fingers=new Map();
let aim=null,frameId=0,last=0,lag=0,nextHud=0,nextHit=0,quick=-1;
const playing=()=>game&&!dialog&&!loading&&game.winner===null&&(!game.online||party.room.state==='playing');
const resetClock=()=>{last=lag=nextHud=0};
async function start(run){
  if(loading)return;
  loading=true;
  const online=!!run?.players;
  const label=($('travel').hidden?$('confirm'):$('embark')).querySelector('b');
  const initialLabel=label.textContent;
  write(label,'载入战场');
  try{
    const art=await loadArt();
    if(online&&!party.valid(run))return;
    game=Engine.create(run||{mode:prefs.mode,hero:prefs.hero,skin:skin(),opponent:prefs.opponent});
    game.online=online;
    if(online){
      for(const op of ['move','attack','cast','heal','recall']){
        game[op]=(...args)=>op==='cast'&&args[1]==null?party.room.input(op,args[0]):party.room.input(op,...args);
      }
      $('arena').dataset.camp=game.player.team;
    }else delete $('arena').dataset.camp;
    $('pause').setAttribute('aria-label',online?'联机菜单':'暂停');
    $('party').hidden=true;
    $('party').replaceChildren();
    clearInput();resetClock();nextHit=0;quick=-1;html('quick','');
    dialog='';$('overlay').hidden=$('travel').hidden=$('lobby').hidden=true;$('arena').hidden=false;$('toast').hidden=true;
    const u=game.player;
    $('joystick').classList.toggle('tutorial',!prefs.moved);
    $('vitals').querySelector('img').src=face(u.hero,u.skin);
    html('powers',heroes[u.hero].skills.map((s,i)=>`<button class="pad ability${i}" aria-label="${s.name}" data-cast="${i}">${skillIcon(3*u.hero+i)}<i></i><small>${s.name}</small><kbd>${'QER'[i]}</kbd></button>`).join(''));
    if(scene)scene.resize();else scene=new Scene($('world'),$('mini'),art);
    scene.draw(game,null);updateHud();sound('start');music();
    const opening=game.mode===1?'对阵 '+game.heroes[1].name:'推荐'+laneName[u.lane];
    if(online){
      notice('等待其他玩家载入',21000);
      party.room.loaded(game);
    }else if(game.stage)notice(Engine.stages[game.stage-1].name+'　沿中路入阵 2.5 秒，推塔破核',4300);
    else notice(opening+'　跟随兵线，推塔破核',3700);
    cancelAnimationFrame(frameId);
    frameId=requestAnimationFrame(frame);
  }catch(err){
    console.error('无法进入战场',String(err));if(online)party.leave();else lobby();toast('本地战场载入失败，请重新开始');
  }finally{
    loading=false;write(label,initialLabel);
    if(document.hidden&&playing())pause();
  }
}
function lobby(){
  $('party').hidden=true;
  clearInput();cancelAnimationFrame(frameId);game=null;dialog='';backToHall();
  $('overlay').hidden=$('arena').hidden=$('banner').hidden=true;$('lobby').hidden=false;music();
}
function finish(){
  const u=game.player,win=victory();
  clearInput();prefs.total++;prefs.wins+=Number(win);
  if(game.stage)tour.finish(game);
  prefs.records.unshift({win,online:game.online,stage:game.stage,hero:u.hero,skin:u.skin,mode:game.mode,time:game.time,kda:kda(u)});
  prefs.records.length=Math.min(12,prefs.records.length);save();score(true);sound(win?'victory':'defeat');
}
function events(){
  for(const ev of game.events){
    const {source:s,target:t,type}=ev,me=s===game.player;
    if(type==='capture'){
      const benefit=['','回血并重置技能','重甲兵抵达中路','攻城增伤 16 秒'][game.stage];
      const who=ev.personal?'你已占阵':ev.team?'敌方占阵':'队友占阵';
      notice(who+'　'+benefit,2100,ev.team?'negative':'positive');
      sound(ev.team?'tower':'shrine');
    }else if(type==='shrine'){
      notice('中路星阵已开启',1350);
    }else if(type==='kill'){
      const name=s.name||(s.team!==game.player.team?'敌方小兵':'我方小兵');
      notice(name+'　击败　'+t.name,1850,t.team!==game.player.team?'positive':'negative');
      if(me||t===game.player)sound(me?'kill':'down');
    }else if(type==='tower'){
      const own=t.team===game.player.team;
      notice((own?'我方':'敌方')+t.name+'已被摧毁',1900,own?'negative':'positive');sound('tower');
    }else if(type==='hit'){
      if((me||t===game.player)&&game.time>=nextHit){
        nextHit=game.time+.16;sound(me?'hit':'hurt');
      }
    }else if(me){
      if(type==='level')notice('升至 '+s.level+' 级',1000);
      if(type==='respawn')notice('已复活　前往'+laneName[s.lane],1700);
      sound(type==='cast'?'cast'+ev.index:type);
    }
  }
  game.events.length=0;
}
function frame(now){
  if(!game||game.winner!==null)return;
  if(playing()||game.online&&party.room.state==='playing'){
    if(last)lag+=Math.max(0,Math.min(.15,(now-last)/1000));
    last=now;
    if(game.online){
      const room=party.room;
      const ticks=room.host&&lag>=1/30?Math.min(9,Math.floor(lag*60)):0;
      lag=room.host?lag-ticks/60:0;
      room.frame(ticks);
      if(!game)return;
      if(dialog==='shop'&&$('dialog').querySelector('.forge-wallet b')?.textContent!==String(game.player.gold))GearShop.refresh(game);
    }else while(lag>=1/60&&game.winner===null){game.step(1/60);lag-=1/60}
    events();
    scene.draw(game,aim?.cancel?null:aim);
    if(game.time>=nextHud||game.winner!==null){updateHud();nextHud=game.time+.075}
    if(game.winner!==null){finish();return}
  }
  frameId=requestAnimationFrame(frame);
}
function cooldown(b,t,total){
  const mask=b.querySelector('i');
  mask.hidden=t<=0;
  if(t>0){
    write(mask,t<1?t.toFixed(1):Math.ceil(t));
    mask.style.setProperty('--clock',Math.min(100,t/total*100)+'%');
  }
}
function updateHud(){
  const u=game.player,h=heroes[u.hero];
  if(game.time>6)$('joystick').classList.remove('tutorial');
  write($('timer'),fmt(game.time));write($('blue'),game.score[0]);write($('red'),game.score[1]);
  write($('kda'),kda(u));write($('balance'),u.gold);
  const vit=$('vitals');
  write(vit.querySelector('span'),u.level);
  vit.querySelector('i').style.width=Math.max(0,100*u.hp/u.maxHp)+'%';
  vit.querySelector('em').style.width=(u.level===12?100:u.xp/u.nextXp*100)+'%';
  $('blood').style.opacity=u.hp>0?Math.max(0,1-u.hp/u.maxHp*3):0;
  const {id:next,cost}=GearShop.quick(game);
  const offer=next+'-'+cost;
  if(quick!==offer){
    quick=offer;
    html('quick',next<0?'':`<button data-buy="${next}" aria-label="购买${items[next].name}">${GearShop.icon(next)}<span>${items[next].name}<b>${cost}</b></span></button>`);
  }
  all('#powers button').forEach((b,i)=>cooldown(b,u.cd[i],h.skills[i].cd));
  cooldown($('heal'),u.healCd,35);cooldown($('recall'),u.recall,3);
  const status=u.hp<=0?'复活倒计时　'+Math.ceil(u.respawn):u.recall>0?'回城中　'+u.recall.toFixed(1):u.stun>0?'眩晕中':'';
  $('state').hidden=!status;write($('state'),status);
  $('arena').classList.toggle('dead',u.hp<=0);
}
function activate(index,dir){
  if(!playing())return;
  const u=game.player;
  if(index==='heal'){
    if(!game.heal()&&u.healCd===0&&u.hp>=u.maxHp)toast('生命值已满',800);
  }else if(index==='recall')game.recall();
  else game.cast(index,dir?.dx,dir?.dy);
  updateHud();
}
const nub=$('joystick').querySelector('b');
function clearInput(){
  keys.clear();fingers.clear();aim=null;
  nub.style.transform='';$('cancel').hidden=true;
  all('.held').forEach(el=>el.classList.remove('held'));
  if(game){game.attack(false);game.move(0,0)}
}
function joystick(x,y,r){
  const length=Math.hypot(x,y);
  if(length<r*.12){nub.style.transform='';game.move(0,0);return}
  if(!prefs.moved){$('joystick').classList.remove('tutorial');prefs.moved=true;save()}
  const scale=Math.max(r,length);
  nub.style.transform=`translate(${r*x/scale}px,${r*y/scale}px)`;
  game.move(x/scale,y/scale);
}
function steer(f,e){
  const dx=e.clientX-f.x,dy=e.clientY-f.y;
  if(f.type==='move')joystick(dx,dy,f.r);
  if(f.type==='cast'){
    const len=Math.hypot(dx,dy);
    const box=$('cancel').getBoundingClientRect();
    const cancel=e.clientX>=box.left&&e.clientX<=box.right&&e.clientY>=box.top&&e.clientY<=box.bottom;
    const manual=len>Math.max(6,f.r*.26);
    aim={index:f.i,dx:manual?dx/len:0,dy:manual?dy/len:0,cancel};
    $('cancel').classList.toggle('hot',cancel);
  }
}
function unlock(){
  audio?.unlock();
}
window.addEventListener('pointerdown',unlock,{capture:true});
window.addEventListener('pointerup',unlock,{capture:true});
$('arena').addEventListener('pointerdown',e=>{
  if(!playing()||e.button!==0)return;
  const el=e.target.closest('.pad,#joystick');
  if(!el)return;
  e.preventDefault();
  const b=el.getBoundingClientRect();
  const f={el,x:e.clientX,y:e.clientY,r:b.width*.45};
  if(el.id==='joystick'){
    f.type='move';f.x=b.left+b.width/2;f.y=b.top+b.height/2;f.r=b.width*.36;
  }else if(el.dataset.cast!==undefined){
    f.type='cast';f.i=+el.dataset.cast;
    if(game.player.cd[f.i]>0||game.player.hp<=0)return;
  }else f.type=el.id;
  if([...fingers.values()].some(a=>a.type===f.type))return;
  fingers.set(e.pointerId,f);el.setPointerCapture(e.pointerId);
  el.classList.add('held');
  if(f.type==='cast')$('cancel').hidden=false;
  if(f.type==='strike')game.attack(true);
  steer(f,e);
});
window.addEventListener('pointermove',e=>{
  const f=fingers.get(e.pointerId);
  if(f&&playing())steer(f,e);
});
function release(e){
  const f=fingers.get(e.pointerId);
  if(!f)return;
  fingers.delete(e.pointerId);f.el.classList.remove('held');
  if(!playing())return;
  const perform=e.type==='pointerup';
  if(f.type==='move'){nub.style.transform='';game.move(0,0)}
  else if(f.type==='strike')game.attack(keys.has('Space'));
  else if(f.type==='cast'){
    if(perform){
      steer(f,e);
      if(!aim.cancel)activate(f.i,aim);
    }
    $('cancel').hidden=true;aim=null;
  }else if(perform)activate(f.type);
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(name,release);
window.addEventListener('contextmenu',e=>e.preventDefault());
const hotkeys={KeyQ:0,KeyE:1,KeyR:2,Digit1:0,Digit2:1,Digit3:2,KeyF:'heal',KeyB:'recall'};
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  unlock();
  const k=e.code;
  if(!loading&&party.keyboard(e))return;
  if(k==='Escape'&&!e.repeat){
    if(dialog){if(dialog!=='result')closeDialog()}
    else if(playing())pause();
    else if(!game&&!loading&&!$('travel').hidden)lobby();
    else if(!game&&!loading&&!$('draft').hidden){if(tour.choosing)tour.visit();else backToHall()}
    return;
  }
  if(k==='KeyP'&&!e.repeat&&dialog==='shop'){closeDialog();return}
  if(k==='KeyM'&&!e.repeat){click($('rightTop').querySelector('[data-action="audio"]'));return}
  if(!playing()||!(k in hotkeys||k==='Space'||k==='KeyP'||k==='Tab'))return;
  e.preventDefault();if(e.repeat)return;
  keys.add(k);
  if(k in hotkeys)activate(hotkeys[k]);
  if(k==='Space')game.attack(true);
  if(k==='KeyP')shop();
  if(k==='Tab')score();
});
window.addEventListener('keyup',e=>{
  keys.delete(e.code);
  if(!playing())return;
  if(e.code==='Space')game.attack([...fingers.values()].some(f=>f.type==='strike'));
});
function background(){
  if(playing())pause();
  audio?.scene('off');
}
window.addEventListener('blur',background);
window.addEventListener('focus',music);
document.addEventListener('visibilitychange',()=>document.hidden?background():music());
window.addEventListener('resize',()=>{
  if(!game||!scene)return;
  clearInput();scene.resize();scene.draw(game,null);
  if(innerHeight>innerWidth&&playing())pause();
});
const party=WifiRoom.ui({$,prefs,icon,face,url,skins,heroes,write,sound,toast,lobby,start,openDialog,closeDialog,action,
  onGo(){resetClock();notice(campHint()+'　跟随兵线推塔破核',4300)},
  onBuy({ok,index}){
    if(!ok){toast(GearShop.failure(game,index));return}
    if(dialog==='shop')GearShop.refresh(game);
    sound('buy');updateHud();
  }
});
const tour=Voyage.ui({$,html,write,icon,face,url,action,prefs,save,sound,fmt,openDialog,closeDialog,lobby,draft,start});
init();
})();
