// The whole expedition is local. Save only completed stages and choices, never a
// combat snapshot. Reloading halfway through a fight restarts that same stage.
(function(root){
'use strict';
const {heroes,stages,pathsByRole,blessings}=root.Engine;
const roles=Object.keys(pathsByRole);
const pathOf=(hero,id)=>pathsByRole[heroes[hero].role].find(v=>v.id===id);
const boon=id=>blessings.find(v=>v.id===id);
const distinct=list=>Array.from(new Set(list));
const natural=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const validHero=i=>Number.isInteger(i)&&!!heroes[i];
const stars=mask=>(mask&1)+((mask>>1)&1)+((mask>>2)&1);
const total=data=>data.marks.reduce((sum,v)=>sum+stars(v),0);
const badges={
  战士:['赤霄','#ff855e'],射手:['流金','#ffce66'],法师:['月华','#bca0ff'],
  坦克:['玄山','#8fcbff'],刺客:['暮影','#ff95de'],辅助:['青鹿','#6ffec0'],九曜:['九曜','#fff1ad']
};
function restore(saved){
  const s=saved||{},r=s.run;
  const medals=roles.filter(role=>Array.isArray(s.medals)&&s.medals.includes(role));
  const data={run:null,marks:stages.map((_,i)=>natural(s.marks?.[i])&7),medals,
    clears:natural(s.clears),best:natural(s.best),wear:''};
  if(medals.includes(s.wear)||(s.wear==='九曜'&&total(data)===9))data.wear=s.wear;
  if(r && validHero(r.hero)&&validHero(r.opponent)&&r.opponent!==r.hero &&
     pathOf(r.hero,r.path)&&[1,2,3].includes(r.stage)&&Array.isArray(r.blessings)&&Array.isArray(r.offer)){
    const ids=r.blessings.concat(r.offer);
    if(ids.every(boon)&&ids.length===distinct(ids).length&&
       ((r.blessings.length===r.stage-1&&!r.offer.length)||(r.blessings.length===r.stage-2&&r.offer.length===3))){
      data.run={hero:r.hero,skin:r.skin===1?1:0,path:r.path,opponent:r.opponent,stage:r.stage,
        blessings:r.blessings.slice(),offer:r.offer.slice(),elapsed:natural(r.elapsed)};
    }
  }
  return data;
}
function begin(data,hero,skin,path){
  if(data.run||!validHero(hero)||!pathOf(hero,path))return false;
  const opponent=(hero+1+Math.floor(Math.random()*(heroes.length-1)))%heroes.length;
  data.run={hero,skin:skin===1?1:0,path,opponent,stage:1,blessings:[],offer:[],elapsed:0};
  return true;
}
function choose(data,id){
  const r=data.run;
  if(!r||!r.offer.includes(id))return false;
  r.blessings.push(id);r.offer=[];return true;
}
function settle(data,g){
  const run=data.run,p=g.player;
  if(!run||run.offer.length||g.stage!==run.stage||p.hero!==run.hero||g.winner===null||g.path!==run.path)return;
  const won=g.winner===0,mark=won?(1|(g.stats.captures?2:0)|(p.deaths<=3?4:0)):0;
  const result={mark,earned:0,newBadge:'',best:false,elapsed:run.elapsed+Math.floor(g.time)};
  if(!won)return result;
  result.earned=stars(mark&~data.marks[run.stage-1]);
  data.marks[run.stage-1]|=mark;
  run.elapsed=result.elapsed;
  if(run.stage<3){
    run.stage++;
    const pool=blessings.map(b=>b.id).filter(id=>!run.blessings.includes(id));
    for(let i=0;i<3;i++)run.offer.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
  }else{
    const role=heroes[run.hero].role;
    if(!data.medals.includes(role)){
      data.medals.push(role);
      result.newBadge=badges[role][0];
      if(!data.wear)data.wear=role;
    }
    data.clears++;
    if(!data.best||run.elapsed<data.best){data.best=run.elapsed;result.best=true}
    data.run=null;
  }
  if(total(data)===9&&result.earned>0)result.newBadge+=(result.newBadge?'、':'')+'九曜';
  return result;
}
root.Voyage={restore,begin,choose,settle,boon,stars,total,badges,pathOf,roles};
})(globalThis);

// View helpers for the three-stage route. Only confirmed choices mutate the save.
Voyage.ui=function({$,html,write,icon,face,url,action,prefs,save,sound,fmt,openDialog,closeDialog,lobby,draft,start}){
  const {heroes,pathsByRole,stages}=Engine;
  const {boon,stars,total,badges,pathOf,roles}=Voyage;
  const data=prefs.expedition=Voyage.restore(prefs.expedition);
  const glyphs={
    wings:'M5 19Q13 2 34 4L26 13 15 17 26 15 19 23 12 23 6 31M6 31 19 18',
    sun:'M18 11A7 7 0 1 1 17.9 11M18 2V7M18 29V34M2 18H7M29 18H34M6 6 10 10M26 26 30 30M6 30 10 26M26 10 30 6',
    moon:'M24 4A15 15 0 1 0 32 24Q13 25 24 4ZM29 5 30 10 34 11 30 12 29 17 27 12 23 11 27 10Z',
    coin:'M4 18A14 14 0 1 0 32 18A14 14 0 1 0 4 18M12 18 18 12 24 18 18 24ZM5 12Q18 4 31 12M5 24Q18 32 31 24',
    jade:'M18 2Q5 16 7 23A11 11 0 1 0 29 23Q31 16 18 2ZM12 23Q11 20 15 16M19 31V27M15 23H23M19 19V26',
    banner:'M7 33 12 3M12 5C21 2 24 11 33 6L27 14 30 23Q23 24 18 20T10 19M11 9 22 13 10 15',
    star:'M18 1 22 13 35 18 22 22 18 35 14 22 1 18 14 13Z',
    lock:'M8 16H28V30H8ZM12 16V12A6 6 0 0 1 24 12V16M18 20V25'
  };
  const symbol=key=>`<svg aria-hidden="true" class="celestial" viewBox="0 0 36 36" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[key]}"/></svg>`;
  const marks=mask=>`<span class="marks" aria-label="已得${stars(mask)}星">${[1,2,4].map(n=>`<i class="${mask&n?'lit':''}">${symbol('star')}</i>`).join('')}</span>`;
  const current=()=>stages[(data.run?.stage||1)-1];
  const pathName=r=>pathOf(r.hero,r.path).name;
  let selected='',choosing=false,last=null;
  function refreshBadge(){
    write($('journeyBadge'),data.run?.offer.length?'选祝福':data.run?'第 '+data.run.stage+' 关':data.clears?'再启程':'启程');
    const badge=badges[data.wear];
    $('vitals').classList.toggle('wear',!!badge);
    if(badge)$('vitals').style.setProperty('--medal',badge[1]);
  }
  function visit(){
    lobby();
    $('lobby').hidden=true;$('travel').hidden=false;
    drawMap();sound('travel');
  }
  function drawMap(){
    const r=data.run,here=current(),reward=r?.offer.length>0;
    html('honors',`${symbol('star')}<b>${total(data)} / 9</b><span>星册</span>${icon('right')}`);
    html('waypoints',stages.map(s=>{
      const state=s.id===here.id?'current':s.id<here.id?'past':'later';
      const locked=state==='later'&&!data.marks[s.id-1];
      return `<button data-chapter="${s.id}" aria-label="第${s.id}关 ${s.name}" class="station ${state}"><i>${locked?symbol('lock'):symbol('star')}</i>
        <span><b>${s.name}</b>${marks(data.marks[s.id-1])}</span></button>`;
    }).join(''));
    const player=r?`<img src="${face(r.hero,r.skin)}" alt=""><span>${heroes[r.hero].name} · ${pathName(r)}</span>`:'';
    html('chapter',`<div class="chapter-heading"><b>第${'一二三'[here.id-1]}关　${here.name}</b><small>${here.mode}V${here.mode}</small>${player}</div>
      <p>${here.desc}</p><div class="chapter-rule">${r?.blessings.length?'已携带　'+r.blessings.map(id=>boon(id).name).join(' · '):'站入金色星阵 2.5 秒夺阵，推塔破核获胜。'}</div>`);
    const label=reward?'选取祝福':r?'继续远征':'选择英雄';
    html('routeActions',`<button id="embark" class="gold" data-action="embark"><b>${label}</b><span>${icon('next')}</span></button>${r?'<button class="reset-run" data-action="resetRun">重选英雄</button>':''}`);
  }
  function chapter(id){
    const s=stages[id-1],m=data.marks[id-1];
    const goals=['推塔破核获胜','亲自占领星阵','阵亡不超过 3 次'];
    openDialog('route-guide',s.name,`<p class="summary">${s.mode}V${s.mode}　${s.desc}</p><p class="chapter-hint">站在阵中 2.5 秒即可占领。双方都在阵中时，进度暂停。占领后 22 秒星阵重开。</p>
      <div class="conditions">${goals.map((goal,i)=>`<div class="${m&(1<<i)?'lit':''}">${symbol('star')}${goal}</div>`).join('')}</div>
      <p class="chapter-hint">获胜时点亮达成的星，已得星会永久保留。${id!==current().id?'本次从'+current().name+'继续。':''}</p>`,
      id===current().id?action('embark',data.run?.offer.length?'选取祝福':data.run?'继续远征':'选择英雄',true):action('close','返回星图',true));
  }
  function honors(){
    const unlocked=[...data.medals,...(total(data)===9?['九曜']:[])];
    const list=roles.concat('九曜').map(role=>{
      const [name,tone]=badges[role],ok=unlocked.includes(role);
      return `<button data-wear="${role}" style="--medal:${tone}" aria-pressed="${role===data.wear}" ${ok?'':'disabled'}>
        <i>${symbol(ok?'star':'lock')}</i><b>${name}</b><span>${role===data.wear?'佩戴中':role==='九曜'?'集齐九星':role}</span></button>`;
    }).join('');
    openDialog('honor','远征星册',`<div class="summary">星辉　${total(data)} / 9　　 通关　${data.clears} 次　　 最快　${data.best?fmt(data.best):'—'}</div><div class="medals">${list}</div>
      <p>用不同职业通关三关，解锁对应头像光环。点亮九颗星可得九曜光环。点击已解锁的光环佩戴或卸下。最快用时仅计三场胜局。</p>`,action('close','返回星图',true));
  }
  let pick='';
  function offers(){
    if(!data.run?.offer.length)return;
    pick='';
    openDialog('reward','择一祝福',`<p class="summary">从${current().name}开始生效，持续至本次远征结束。</p><div class="offer-list">${data.run.offer.map(id=>{
      const v=boon(id);
      return `<button data-boon="${id}" aria-pressed="false"><i>${symbol(id)}</i><b>${v.name}</b><span>${v.desc}</span></button>`;
    }).join('')}</div>`,action('acceptBoon','携带祝福',true));
    document.querySelector('[data-action="acceptBoon"]').disabled=true;
  }
  function renderPaths(n){
    if(!choosing)return;
    const options=pathsByRole[heroes[n].role];
    if(!options.some(v=>v.id===selected))selected=options[0].id;
    const desc=pathOf(n,selected).desc;
    html('paths',`<div><b>流派</b>${options.map(v=>`<button data-path="${v.id}" aria-pressed="${selected===v.id}">${v.name}</button>`).join('')}</div><p>${desc}</p>`);
  }
  function pause(g){
    if(!g.stage)return '<p class="pause-goal">跟随兵线推塔，再击破敌方云核。</p>';
    const path=pathOf(g.player.hero,g.path);
    const info=g.blessings.map(k=>boon(k).name+'　'+boon(k).desc);
    return `<div class="voyage-goal"><b>${stages[g.stage-1].name}</b>　${stages[g.stage-1].desc}站入金圈 2.5 秒夺阵，推塔破核获胜。
      <p>${path.name}　${path.desc}</p>${info.map(s=>`<p>${s}</p>`).join('')}
      <p>已占阵 ${g.stats.captures} 次　阵亡 ${g.player.deaths} 次　获胜、亲自占阵、阵亡不超过 3 次各得一星</p></div>`;
  }
  function ready(){
    if(!choosing)return;
    if(Voyage.begin(data,prefs.hero,prefs.skins[prefs.hero],selected))save();
    return data.run;
  }
  function finish(g){
    last=Voyage.settle(data,g);
    refreshBadge();
  }
  function result(g){
    const s=stages[g.stage-1],win=g.winner===0;
    const extra=last.newBadge?'解锁 '+last.newBadge+' 光环':last.earned?'新获 '+last.earned+' 星':'';
    const tips=g.stats.captures?'跟着兵线进塔，残血时先回城再出击。':'沿中路前往金色星阵，停留 2.5 秒争取优势。';
    return `<div class="stage-report">${marks(last.mark)}<div><b>${s.name} · ${win?(g.stage===3?'远征通关':'已通过'):'可重试'}</b>
      <p>${win?'亲自占阵 '+g.stats.captures+' 次　阵亡 '+g.player.deaths+' 次　'+extra:tips}</p></div></div>`+
      (win&&g.stage===3?`<div class="summary">三关胜局用时　${fmt(last.elapsed)}　${last.best?'个人最佳':''}</div>`:'');
  }
  function actions(g){
    return action('map','返回星图')+action(g.winner!==0?'retry':g.stage===3?'medals':'reward',g.winner!==0?'重试本关':g.stage===3?'查看星册':'选取祝福',true);
  }
  function handle(d){
    const a=d.action;
    if(a==='journey'||a==='map')visit();
    else if(a==='hall')lobby();
    else if(d.chapter)chapter(+d.chapter);
    else if(a==='embark'){
      closeDialog();
      if(!data.run){choosing=true;selected='';$('travel').hidden=true;$('lobby').hidden=false;draft()}
      else if(data.run.offer.length)offers();
      else start(data.run);
    }else if(d.path&&choosing){selected=d.path;renderPaths(prefs.hero);sound('select')}
    else if(a==='reward'){visit();offers()}
    else if(d.boon){
      pick=d.boon;
      for(const el of document.querySelectorAll('[data-boon]'))el.setAttribute('aria-pressed',String(el.dataset.boon===pick));
      document.querySelector('[data-action="acceptBoon"]').disabled=false;sound('select');
    }else if(a==='acceptBoon'&&Voyage.choose(data,pick)){save();closeDialog();drawMap();refreshBadge();sound('boon')}
    else if(a==='retry'){lobby();start(data.run)}
    else if(a==='honors'||a==='medals'){if(a==='medals')visit();honors()}
    else if(d.wear){
      const id=d.wear;
      if(!data.medals.includes(id)&&!(id==='九曜'&&total(data)===9))return true;
      data.wear=id===data.wear?'':id;refreshBadge();save();honors();sound('boon');
    }else if(a==='resetRun'){
      openDialog('restart','重新启程','<p class="chapter-hint">重选会清空本趟关卡和祝福，已得星、光环与通关纪录保留。</p>',action('close','继续当前远征')+action('resetYes','确认重选',true));
    }else if(a==='resetYes'){data.run=null;save();refreshBadge();closeDialog();drawMap()}
    else return false;
    return true;
  }
  // Decode in the lobby so that a first visit cannot reveal an empty map.
  const landscape=new Image();
  landscape.src=url('expedition');
  landscape.decode().catch(()=>{});
  $('travel').querySelector('.route-land').style.backgroundImage=`url("${landscape.src}")`;
  refreshBadge();
  return {visit,drawMap,renderPaths,ready,handle,finish,result,actions,pause,
    get choosing(){return choosing},dismiss(){choosing=false}};
};
