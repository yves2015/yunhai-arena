/* Local equipment catalogue. Game rules, prices and the auto-build live in Engine. */
(() => {
'use strict';
const {items,heroes,builds,categories}=Engine;
const ranks=['','初级','进阶','高级'];
const coin='<svg class="forge-coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="m12 6 6 6-6 6-6-6z" fill="currentColor"/></svg>';

// Each pictogram has an outer silhouette, shadow facets, highlights and gold inlay.
// Using the shared icon everywhere also keeps the scoreboard and shortcuts legible.
const art={
  铁锋:[
    'M8 59 5 56 17 42 10 32 21 36 48 8 58 5 55 16 28 43 32 54 22 47Z',
    'M54 10 24 40 28 43 55 16ZM9 56 21 43 23 47Z',
    'M20 38 49 9 56 7 24 39ZM21 41 31 50 27 42Z',
    'M10 32 26 39 32 54 19 43Z'
  ],
  轻履:[
    'M6 51 9 44 24 37 30 29 28 11 51 14 44 33 48 43 33 49 16 54Z',
    'M7 49 24 43 40 33 47 44 18 53ZM32 29 40 31 47 16 33 16Z',
    'M8 46 23 38 33 42 25 43 17 42ZM32 27 30 14 35 14 36 29Z',
    'M27 10 54 13 50 18 30 16ZM25 35 28 30 43 36 33 40Z'
  ],
  护心甲:[
    'M9 13 22 9 32 17 42 9 55 13 60 25 50 28 46 47 32 58 18 47 14 28 4 25Z',
    'M10 20 25 17 32 24 40 17 54 20 46 26 40 43 32 56 24 43 18 26Z',
    'M7 23 13 14 22 12 25 15ZM57 23 51 14 42 12 39 15ZM32 27 17 23 23 39 32 46Z',
    'M32 23 39 32 32 42 25 32Z'
  ],
  萤星石:[
    'M32 4 51 23 48 42 32 60 16 42 13 23Z',
    'M13 23 26 25 33 59 16 42ZM51 23 38 26 32 59 48 42Z',
    'M15 23 32 5 26 23 32 46 28 25ZM38 26 47 23 34 46Z',
    'M33 6 36 21 49 23 37 26 32 40 30 26 21 23 30 21Z'
  ],
  短弦:[
    'M7 55Q29 55 41 42T57 6L46 16 40 30 23 41 14 43Z',
    'M7 55Q53 53 57 6L54 33 42 46Z',
    'M14 48 42 30 57 6 45 34ZM9 53 28 43 23 49Z',
    'M7 55 8 8 57 6 12 11ZM26 40 37 32 41 39 30 45Z'
  ],
  青玉:[
    'M32 5Q47 21 50 35Q53 56 32 59Q11 56 14 35Q17 20 32 5Z',
    'M33 8Q43 33 35 45T14 37Q12 53 32 58Q61 51 33 8',
    'M27 18Q7 42 29 48Q18 37 27 18ZM34 18 37 27 44 29 37 31 34 41 31 31 25 29 31 27Z',
    'M30 4 35 4 39 15 32 12 25 15Z'
  ],
  清音铃:[
    'M7 45Q17 41 17 26A15 15 0 0 1 47 26Q47 41 57 45L43 50Q32 67 21 50Z',
    'M32 12Q46 42 19 47L53 44Q45 39 45 27Q43 14 32 12',
    'M20 38Q19 18 31 16Q24 21 25 36Z',
    'M28 11 32 2 36 11ZM9 45 32 42 55 45 44 49 32 46 19 49ZM27 50 32 48 37 50 32 57Z'
  ],
  灵犀铃:[
    'M31 4 40 12 50 18 46 29 50 38 59 44 41 51 32 61 23 51 5 44 14 38 18 29 14 18 24 12Z',
    'M32 9 37 16 44 21 38 29 49 41 32 43 19 37 25 25Z',
    'M21 35 22 20 32 16 27 22ZM34 17 43 20 43 27Z',
    'M5 24 23 27 32 18 41 27 59 24 46 34 36 32 32 44 28 32 18 34ZM8 44 24 40 32 46 40 40 56 44 32 51ZM27 51 32 48 37 51 32 59Z'
  ],
  断霞刃:[
    'M4 56 19 39 9 23 23 31Q39 25 61 3Q52 31 33 41L40 57 24 45 10 61Z',
    'M7 56 23 39 25 42 10 59ZM25 35Q40 31 61 3Q50 27 31 40ZM41 35 52 32 44 38Z',
    'M20 34 39 24 58 7 43 26 31 34ZM28 40 44 33 54 19 47 32Z',
    'M5 27 21 34 32 30 29 40 40 57 24 42 12 46 19 38ZM25 28 26 20 42 15Z'
  ],
  逐云弓:[
    'M3 55 17 39 29 39Q46 33 42 18L60 5 57 30 49 24 47 40 31 52 16 48 27 60Z',
    'M8 53 23 44Q52 46 55 13L60 5 58 30 49 24 46 41 31 52 16 48 25 59Z',
    'M3 55 12 38 33 39 16 43ZM42 28 41 13 59 6 46 19Z',
    'M5 55 7 9 60 5 10 12ZM6 8 51 53 53 51 9 6ZM57 58 40 51 47 47 51 40Z'
  ],
  浑天仪:[
    'M32 3 39 10 52 13 55 26 62 32 55 39 51 53 39 55 32 61 25 55 11 51 8 38 3 32 9 25 13 12 25 9Z',
    'M32 11A21 21 0 1 1 31 11ZM32 18A14 14 0 1 0 33 18Z',
    'M32 10 36 27 46 33 36 37 32 54 28 37 17 33 28 27ZM11 16 20 19 33 14 22 15Z',
    'M5 47Q-1 38 25 25Q59 6 60 15Q65 24 33 41Q3 55 5 47ZM9 46Q15 50 34 38Q61 22 57 17Q52 13 27 28Q5 41 9 46Z'
  ],
  镇岳重铠:[
    'M3 7 19 17 22 7 32 13 42 7 45 17 61 7 57 23 62 31 49 36 52 46 32 61 12 46 15 36 2 31 7 23Z',
    'M11 14 15 29 7 27ZM18 20 32 27 46 20 39 37 46 43 32 58 18 43 25 37Z',
    'M9 15 23 27 15 22 6 28ZM55 15 41 27 49 22 58 28ZM15 39 31 51 20 46ZM49 39 33 51 44 46Z',
    'M5 24 20 27 32 18 44 27 59 24 48 33 42 31 32 49 22 31 16 33ZM26 31 32 27 38 31 32 42Z'
  ],
  回天甘露:[
    'M24 6 40 6 36 22C43 31 52 30 52 43Q51 60 32 60T12 43Q12 35 26 25Z',
    'M33 14C30 41 46 29 44 42Q42 59 16 48Q38 69 50 46Q52 36 37 27Z',
    'M27 13 30 14 30 25 21 36 17 43 17 36 27 25ZM33 27Q43 41 33 44Q23 41 33 27Z',
    'M21 7 32 3 43 7 39 13 26 13ZM3 22 21 33 32 47 43 33 61 22 53 41 32 53 11 41ZM22 56 42 56 47 61 17 61Z'
  ],
  残月双锋:[
    'M6 6Q22 35 50 36L58 55 46 50Q7 45 6 6ZM58 6Q42 35 14 36L6 55 18 50Q57 45 58 6Z',
    'M9 16Q23 42 46 38L55 52Q17 46 9 16ZM56 15Q44 40 19 38L10 52Q46 47 56 15Z',
    'M6 6Q16 29 37 34Q11 29 6 6ZM58 6Q48 29 27 34Q53 29 58 6Z',
    'M4 31 20 38 25 32 23 46 8 59 13 45ZM60 31 44 38 39 32 41 46 56 59 51 45Z'
  ],
  御风履:[
    'M3 52 14 41 26 32 22 14 40 6 47 21 39 38 43 46 28 53 10 57Z',
    'M6 53 29 48 38 38 42 46 28 53 11 56ZM28 18 41 12 45 22 33 30Z',
    'M13 43 28 34 23 42ZM28 32Q33 17 61 6L52 20 40 24 58 20 48 32 40 32 50 34 38 40Z',
    'M24 14 39 3 44 9 25 21ZM6 42 22 44 33 33 36 44 20 52ZM27 30 33 24 38 29 32 35Z'
  ],
  流光镜:[
    'M5 6 23 12Q47 1 57 24L60 39 43 50 32 61 24 51Q4 45 10 19Z',
    'M31 11A21 21 0 1 1 30 11ZM31 17A15 15 0 1 0 32 17Z',
    'M16 33A16 16 0 0 1 33 16L26 21 23 29ZM26 43 46 21 43 35 32 43Z',
    'M4 33 13 26 17 33 13 40ZM60 33 51 26 47 33 51 40ZM27 50 32 43 37 50 32 60ZM39 4 41 13 50 15 41 17 39 26 37 17 28 15 37 13Z'
  ],
  金乌战旗:[
    'M23 8 50 15 62 10 53 31 58 43 40 39 16 34Z',
    'M27 12 44 14 38 35 54 32 58 43 37 38 16 34Z',
    'M24 12 43 17 21 17ZM52 19 60 13 53 28 44 34ZM29 47 44 41 48 46Z',
    'M6 59 22 12 20 8 28 1 30 13 25 15 11 62ZM19 14 32 22 37 18 39 23 51 19 42 29 37 29 33 36 31 28 23 25Z'
  ],
  风雷卷:[
    'M4 18 24 9 60 45 41 56Z',
    'M10 19 20 16 51 48 42 53Z',
    'M9 18 23 12 18 20 46 50 42 53Z',
    'M3 19 19 4 26 8 8 25ZM38 53 54 38 62 42 44 59ZM51 4 22 29 33 29 17 56 48 26 38 25Z'
  ],
  惊雷弩:[
    'M3 49 21 35 13 23 4 11 20 15 37 26 48 42 56 60 42 51 29 42 12 57Z',
    'M5 12 20 21 46 45 57 60 43 51 23 40 11 56 6 53 25 32Z',
    'M6 12 32 23 42 39 57 59 35 41 30 28ZM17 55 27 40 33 41Z',
    'M10 54 42 16 33 18 60 4 47 31 47 22ZM25 22 39 24 41 38 31 33Z'
  ],
  苍竹珏:[
    'M29 4 14 20 16 43 25 58 30 42 24 33 31 19ZM35 4 50 20 48 43 39 58 34 42 40 33 33 19Z',
    'M28 15 20 19 21 39 26 54 19 39 16 26ZM37 13 45 23 42 33 39 45 42 49 48 35 48 23Z',
    'M29 5 23 22 17 34 17 21ZM36 6 42 21 42 31 46 24ZM24 43 27 46 26 52Z',
    'M5 12 16 16 22 24 29 24 22 31 9 23ZM60 12 48 16 42 24 35 24 42 31 55 23ZM32 21 38 33 32 45 26 33ZM31 49 34 49 32 62Z'
  ]
};
const colors=['#ffa13f','#59ddff','#f9bb64','#b591ff','#5fafff','#62efaf'];
const tones={断霞刃:'#ff6a47',逐云弓:'#44e7ff',浑天仪:'#d191ff',镇岳重铠:'#ff9f36',回天甘露:'#46facc',残月双锋:'#d76cfd',御风履:'#78d4ff',流光镜:'#55caff',金乌战旗:'#ff5940',风雷卷:'#7e9bff',惊雷弩:'#4f93ff',苍竹珏:'#8aef8d',清音铃:'#f8c672',灵犀铃:'#f5b44b'};
// Shared metallic inlay gradients. Keep them outside the replaceable dialog tree.
const pigments=new Set([...colors,...Object.values(tones)]);
const metal=(color,name)=>`<linearGradient id="yh-${name}" x1="0" y1="0" x2=".65" y2="1">
  <stop stop-color="${color}"/><stop offset=".34" stop-color="#fff9de"/>
  <stop offset=".51" stop-color="${color}"/><stop offset=".68" stop-color="${color}"/>
  <stop offset=".93" stop-color="#191632"/><stop offset="1" stop-color="${color}"/>
</linearGradient>`;
document.body.insertAdjacentHTML('beforeend',`<svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs>
  ${metal('#fdb24f','gilt')}${[...pigments].map(c=>metal(c,c.slice(1))).join('')}
</defs></svg>`);
function icon(id){
  const item=items[id],paths=art[item.name],tone=tones[item.name]||colors[item.icon];
  const img=paths ? `<svg viewBox="0 0 64 64" fill-rule="evenodd" aria-hidden="true">${paths.map(d=>`<path d="${d}"/>`).join('')}</svg>`
    : `<i class="skill" style="--x:${item.icon*20}%;--y:100%"></i>`;
  return `<span title="${item.name}" class="gear-icon rank${item.tier}" style="--tone:${tone};--metal:url(#yh-${tone.slice(1)})">${img}</span>`;
}

const quick=game=>{
  const id=game.recommend();
  return {id,cost:id<0?0:game.quote(id).price};
};
const failure=(game,id)=>game.quote(id).reason;
const numbers=items.map((_,id)=>id);
const roleOf=game=>heroes[game.player.hero].role;
const grade=id=>items[id].tier;
const upgrades=(list,id)=>list.filter(key=>items[key].recipe.includes(id));

function groups(list,role,tab){
  if(tab==='推荐'){
    const plan=builds[role];
    const pieces=new Set();
    for(const id of plan){
      for(const part of items[id].recipe){
        if(!plan.includes(part))pieces.add(part);
        for(const base of items[part].recipe)pieces.add(base);
      }
    }
    return [['出装',plan],['进阶',[...pieces].filter(id=>grade(id)===2)],['初级',[...pieces].filter(id=>grade(id)===1)]];
  }
  const filtered=tab==='全部'?list:list.filter(id=>items[id].category===tab);
  return [1,2,3].map(t=>[ranks[t],filtered.filter(id=>grade(id)===t)]);
}
function tile(game,id,selected,attribute,wide=false){
  const v=items[id],q=game.quote(id);
  const cost=q.owned?'已装备':coin+q.price;
  return `<button class="forge-tile ${q.owned?'equipped':q.ready?'available':''}" ${attribute}="${id}" aria-pressed="${id===selected}" aria-label="${v.name}，${q.owned?'已装备':q.price+' 金币'}">${icon(id)}<span>${v.name}</span><small>${cost}</small>${wide?`<em>${v.desc}</em>`:''}</button>`;
}
function catalogue(game,state){
  const {tab,list,selected}=state;
  const tabs=['推荐','全部',...categories.filter(cat=>list.some(i=>items[i].category===cat))];
  const nav=tabs.map(t=>`<button data-tab="${t}" aria-pressed="${t===tab}">${t}</button>`).join('');
  const rows=groups(list,roleOf(game),tab).filter(([,ids])=>ids.length);
  const columns=Math.max(...rows.map(([,ids])=>ids.length));
  const showcase=rows.map(([label,ids])=>`<div class="forge-row pieces${ids.length}" style="--pieces:${ids.length}"><b>${label}</b>${ids.map(id=>tile(game,id,selected,'data-item',columns<=3&&ids.length===1)).join('')}</div>`).join('');
  return `<section class="forge-catalog"><nav aria-label="装备类别">${nav}</nav><div class="forge-rows${columns<=3?' wide':''}" style="--count:${columns}">${showcase}</div></section>`;
}
function detail(game,{selected:id,list}){
  const item=items[id],q=game.quote(id);
  const upper=upgrades(list,id);
  const lower=item.recipe;
  const row=(label,ids)=>ids.length?`<div class="forge-links${label==='合成材料'?' ingredients':''}"><h4>${label}</h4><div>${ids.map(key=>tile(game,key,id,'data-view')).join('')}</div></div>`:'';
  const tier=ranks[item.tier]+' · '+item.category+(item.roles.length===1?' · '+roleOf(game)+'专属':'');
  const stats=item.desc.split(' · ').map(text=>`<span>${text}</span>`).join('');
  const related=lower.length?[]:[...new Set(upper.flatMap(key=>upgrades(list,key)))];
  const basics=lower.filter(part=>!game.quote(part).owned).flatMap(part=>items[part].recipe);
  const route=row('合成材料',lower)+row('基础材料',basics)+row('可升级为',upper)+row('后续成装',related);
  const due=q.discount&&!q.owned?`材料抵扣 <b>${q.discount}</b>`:'';
  const feedback=!q.ready&&!q.owned?q.reason:'';
  return `<section class="forge-detail" aria-label="装备详情">
    <div class="forge-info">${icon(id)}<div><strong>${item.name}</strong><small>${tier}</small><span>${q.discount&&!q.owned?'原价':''}${coin}${item.cost}</span></div></div>
    <div class="forge-stats">${stats}</div>
    <div class="forge-path">${route}</div>
    <div class="forge-receipt" role="status"><span>${due}</span><span>${feedback}</span></div>
  </section>`;
}
function footer(game,{selected}){
  const u=game.player,q=game.quote(selected),item=items[selected];
  const slots=Array.from({length:6},(_,i)=>{
    const owned=u.items[i];
    return owned===undefined?'<i></i>':`<button data-view="${owned}" aria-label="查看已装备的${items[owned].name}" class="${q.consume.includes(owned)&&!q.owned?'consumed':''}">${icon(owned)}</button>`;
  }).join('');
  const label=item.tier>1?'合成':'购买';
  const text=q.owned?'<strong>已装备</strong>':`${label} ${coin}<strong>${q.price}</strong>`;
  return `<div class="forge-foot">
    <div class="forge-bag"><span>已装备 <b>${u.items.length} / 6</b></span>${slots}</div>
    <div class="forge-controls"><button class="smallbtn main" data-action="close">返回对战</button>
    <button class="forge-buy" aria-label="${q.owned?'已装备':label}${item.name}" data-buy="${selected}" ${q.ready?'':'disabled'}>${text}</button></div>
  </div>`;
}
function refresh(game){
  const root=document.querySelector('#dialog.shop .forge');
  if(!root)return;
  const state=root.shopState;
  root.innerHTML=catalogue(game,state)+detail(game,state)+footer(game,state);
  document.querySelector('#dialog .forge-wallet b').textContent=game.player.gold;
}
function open(game,openDialog){
  const u=game.player,role=roleOf(game),pick=game.recommend();
  const list=numbers.filter(id=>items[id].roles.includes(role));
  const plan=builds[role];
  const selected=pick>=0?pick:plan.find(i=>!u.items.includes(i))??plan[0];
  openDialog('shop','装备商店','<div class="forge"></div>');
  const head=document.querySelector('#dialog .dialog-head');
  head.insertAdjacentHTML('beforeend',`<div class="forge-user"><img alt=""><span>${u.name}</span><b>${role}</b></div><div class="forge-wallet">${coin}<b></b></div>`);
  head.querySelector('img').src=document.querySelector('#vitals img').src;
  const root=document.querySelector('#dialog .forge');
  const state=root.shopState={selected,tab:'推荐',list};
  // Never let a browsing tap execute a purchase. Buy and close are the only
  // actions delegated to game.js, keeping its pause, audio and HUD rules intact.
  root.addEventListener('click',e=>{
    const link=e.target.closest('[data-tab],[data-item],[data-view]');
    if(!link)return;
    e.stopPropagation();
    const {tab,item,view}=link.dataset;
    if(tab){
      state.tab=tab;
      const visible=groups(list,role,tab).flatMap(([,ids])=>ids);
      if(!visible.includes(state.selected))state.selected=visible.find(id=>game.quote(id).ready)??visible[0];
    }else{
      state.selected=Number(item??view);
      if(view!==undefined && !groups(list,role,state.tab).some(([,ids])=>ids.includes(state.selected)))state.tab='全部';
    }
    refresh(game);
  });
  refresh(game);
}
window.GearShop={open,refresh,icon,quick,failure};
})();
