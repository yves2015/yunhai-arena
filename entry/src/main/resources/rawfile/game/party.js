// Local invitation and roster UI. No user-provided names or network strings
// enter HTML. The keypad keeps the landscape arena above the system keyboard.
WifiRoom.ui=function({$,prefs,icon,face,url,skins,heroes,write,sound,toast,lobby,start,openDialog,closeDialog,action,onGo,onBuy}){
  const panel=$('party');
  const room=new WifiRoom.Room(null,handle);
  let digits='',mode=prefs.mode,message='',session=null;
  window.lanEvent=(type,id,data)=>room.receive(type,id,data);
  window.addEventListener('pagehide',()=>room.stop());
  const grouped=v=>v.match(/.{1,3}/g).join('　');
  const name=n=>n===1?'飞花台':'云阙谷';
  const back=`<button class="round" aria-label="返回" data-action="wifiBack">${icon('back')}</button>`;
  function handle(evt,value){
    if(evt==='change'){if(!panel.hidden)render()}
    else if(evt==='hint')toast(value,2400);
    else if(evt==='load'){
      session=value;
      render();
      start(session);
    }else if(evt==='cancel'){
      session=null;
      lobby();show();
      toast('有玩家在载入时离开，请重新准备');
    }else if(evt==='go')onGo();
    else if(evt==='buy')onBuy(value);
    else if(evt==='end'){
      session=null;
      if(!$('arena').hidden&&$('dialog').classList.contains('result')&&!$('overlay').hidden){
        const b=$('dialog').querySelector('[data-action="wifiAgain"]');
        if(b)b.hidden=true;
        toast('房间已关闭，战绩已保存');return;
      }
      lobby();message=value;show();
    }
  }
  function show(){
    $('lobby').hidden=true;
    panel.hidden=false;
    if(!panel.style.backgroundImage)panel.style.backgroundImage=`url("${url('expedition')}")`;
    render();
  }
  function leave(){
    if(room.host&&room.state!=='idle')room.broadcast(['reject','closed']);
    session=null;room.stop();panel.hidden=true;
    message='';digits='';lobby();
  }
  function render(){
    const state=room.state;
    if(state==='room')return roster();
    const waiting=state!=='idle';
    panel.innerHTML=`<div class="party-title">${back}<h2>好友联机</h2><span>同一 Wi-Fi　·　局域网对战</span></div>`;
    if(waiting){
      const status=state==='joining'?'正在加入房间':state==='opening'?'正在创建房间':'等待双方载入战场';
      panel.insertAdjacentHTML('beforeend',`<div class="party-wait"><i></i><b>${status}</b><button class="smallbtn" data-action="wifiQuit">取消</button></div>`);
      return;
    }
    if(!window.YunhaiLAN){
      panel.insertAdjacentHTML('beforeend',`<div class="party-wait"><b>在手机或电脑上联机</b>
        <p>手机请使用鸿蒙安装版。电脑请双击工程里的「电脑联机.command」，在自动打开的页面建房或加入。</p>
        <p>单文件试玩版可直接体验经典对战和逐星远征。</p>${action('wifiQuit','返回大厅',true)}</div>`);
      return;
    }
    const modes=[1,5].map(n=>`<button class="water-card" data-party-mode="${n}" data-map="${n===1?'duel':'map'}" aria-pressed="${mode===n}">
      <i>${icon(n===1?'duel':'team')}</i><div><b>${n}V${n}　${name(n)}</b>
      <span>${n===1?'双人单挑 · 单路推塔':'2 至 10 人 · 可组队，电脑补位'}</span></div><em></em></button>`).join('');
    panel.insertAdjacentHTML('beforeend',`<div class="party-home">
      <div class="host-side"><h3>我是房主</h3><div class="water-list">${modes}</div>
        <button class="gold" id="createRoom" data-action="createRoom"><b>创建房间</b>${icon('next')}</button></div>
      <div class="join-side"><h3>加入好友</h3><div id="roomInput" role="status" aria-label="房间号"></div>
        <div class="wifi-keys">${[1,2,3,4,5,6,7,8,9,'清空',0,'退格'].map(d=>`<button data-digit="${d}">${d}</button>`).join('')}</div>
        <button class="smallbtn" id="joinRoom" data-action="joinRoom">加入房间</button></div>
      </div><p id="wifiTip" role="status"></p>`);
    for(const b of panel.querySelectorAll('[data-map]'))b.style.backgroundImage=`linear-gradient(90deg,#031528fa 0%,#06243ad6 46%,#03203665),url("${url(b.dataset.map)}")`;
    updateKeys();
    write($('wifiTip'),message||'房主创建后，将九位房间号告诉好友。请在可信的同一 Wi-Fi 下游玩。');
  }
  function updateKeys(){
    const box=$('roomInput');
    write(box,digits?grouped(digits.padEnd(9,'·')):'输入九位房间号');
    box.classList.toggle('empty',!digits);
    $('joinRoom').disabled=digits.length!==9;
  }
  function key(value){
    if(!$('roomInput')||panel.hidden)return;
    if(value==='退格')digits=digits.slice(0,-1);
    else if(value==='清空')digits='';
    else if(digits.length<9&&/^\d$/.test(value))digits+=value;
    updateKeys();
  }
  function roster(){
    const {code,members,me,host,mode:n}=room;
    const seat=k=>{
      const p=members.find(v=>v.seat===k),mine=p===me;
      const label=p?(mine?'我 · ':'')+(k===0?'房主':p.ready?'已准备':'备战中'):(host?'空位':'换到此处');
      return `<button class="peer ${mine?'mine':''} ${p?'occupied':'vacant'}" data-seat="${k}" ${p||host?'disabled':''}>
        ${p?`<img src="${face(p.hero,p.skin)}" alt=""><b>${heroes[p.hero].name}</b>`:`<i>＋</i>`}<span class="${p?.ready?'set':''}">${label}</span></button>`;
    };
    const side=t=>`<div class="camp camp${t}"><h3>${t?'红方':'蓝方'}${me.seat%2===t?' · 我方':''}</h3>
      <div>${Array.from({length:n},(_,j)=>seat(j*2+t)).join('')}</div></div>`;
    let hint=host?(members.length===1?'等待好友加入':room.canStart?'全员准备完毕':'等待好友准备'):me.ready?'已准备，等待房主开战':'选好英雄后请准备';
    if(n===5)hint+=host?'　·　空位由电脑补齐':'　·　点空位换队';
    const picks=heroes.map((h,i)=>{
      const used=n===5&&members.some(p=>p!==me&&p.hero===i);
      return `<button data-room-hero="${i}" aria-pressed="${me.hero===i}" aria-label="${h.name} ${h.role}" ${used?'disabled':''}>
        <img src="${face(i,me.hero===i?me.skin:prefs.skins[i])}" alt=""><span>${used?'已选':h.name}</span></button>`;
    }).join('');
    panel.innerHTML=`<div class="party-title">${back}<h2>${n}V${n} · ${name(n)}</h2><div id="partyCode">房间号 <b>${grouped(code)}</b></div><span>${members.length} / ${n*2} 人</span></div>
      <div class="camps size${n}">${side(0)}<i>VS</i>${side(1)}</div>
      <div class="party-foot"><div class="my-pick"><div class="pick-top"><b>${heroes[me.hero].name} · ${heroes[me.hero].role}</b>
        <button id="partySkin" data-action="wifiSkin" aria-label="切换皮肤">${icon('costume')}${skins[me.hero][me.skin]} ${icon('swap')}</button></div>
        <div id="wifiHeroes">${picks}</div></div>
      <div class="confirm-party"><p>${hint}</p><button class="gold" id="battleReady" data-action="battleReady" ${host&&!room.canStart?'disabled':''}><b>${host?'开始对战':me.ready?'取消准备':'准备就绪'}</b>${icon('next')}</button></div></div>`;
  }
  function exitPrompt(){
    if(room.state!=='room'||room.members.length<2){leave();return}
    openDialog('quit-party',room.host?'解散房间':'离开房间',
      `<p class="empty">${room.host?'解散后，其他玩家也将离开房间。':'离开后，如需返回可再次输入房间号。'}</p>`,
      action('close','留在房间')+action('wifiQuit','确认离开',true));
  }
  function click(d){
    const a=d.action;
    if(a==='wifi'){digits='';message='';mode=prefs.mode;show()}
    else if(a==='wifiBack')exitPrompt();
    else if(a==='wifiQuit')leave();
    else if(a==='wifiAgain'){lobby();if(room.state==='room')show()}
    else if(d.digit!==undefined)key(d.digit);
    else if(d.partyMode){
      mode=+d.partyMode;
      for(const b of panel.querySelectorAll('[data-party-mode]'))b.setAttribute('aria-pressed',String(mode===+b.dataset.partyMode));
    }else if(a==='createRoom'||a==='joinRoom'){
      room.net=window.YunhaiLAN;
      room.connect(mode,prefs.hero,prefs.skins[prefs.hero],a==='joinRoom'?digits:undefined);
    }else if(d.roomHero!==undefined)room.request('pick',+d.roomHero,prefs.skins[+d.roomHero]);
    else if(a==='wifiSkin')room.request('pick',room.me.hero,1-room.me.skin);
    else if(d.seat!==undefined)room.request('swap',+d.seat);
    else if(a==='battleReady'){if(room.host)room.start();else room.request('ready',!room.me.ready)}
    else return false;
    sound('tap');return true;
  }
  function keyboard(e){
    if(panel.hidden||!$('overlay').hidden)return false;
    if(e.code==='Escape')exitPrompt();
    else if($('roomInput')){
      if(e.key==='Backspace')key('退格');
      else if(e.key==='Delete')key('清空');
      else if(e.key==='Enter'&&digits.length===9)$('joinRoom').click();
      else if(/^\d$/.test(e.key))key(e.key);
      else return false;
    }else return false;
    e.preventDefault();return true;
  }
  return {room,click,keyboard,leave,valid:r=>session===r&&room.state==='loading'};
};
