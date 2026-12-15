// Wi-Fi rooms use a single clock. Only the host assigns a seat and stamps
// input batches with a simulation step. No WebSocket, Internet or cloud relay.
(function(root){
'use strict';
const VERSION=1, MAX_BATCH=16, PORTAL_TIMEOUT=11000;
const integer=(n,max)=>Number.isInteger(n)&&n>=0&&n<max;
const axis=n=>Number.isFinite(n)&&Math.abs(n)<=1.001;
const validHero=(hero,skin)=>integer(hero,10)&&integer(skin,2);
function validCommand(cmd,server=false){
  if(!Array.isArray(cmd))return false;
  const [op,a,b,c]=cmd;
  switch(op){
    case 'move':return cmd.length===3&&axis(a)&&axis(b);
    case 'attack':return cmd.length===2&&typeof a==='boolean';
    case 'cast':return integer(a,3)&&(cmd.length===2||cmd.length===4&&axis(b)&&axis(c));
    case 'heal':case 'recall':return cmd.length===1;
    case 'buy':return cmd.length===2&&integer(a,Engine.items.length);
    case 'bot':return server&&cmd.length===1;
    default:return false;
  }
}
function checkRoster(mode,list,mine){
  if(![1,5].includes(mode)||!Array.isArray(list)||!list.length||list.length>mode*2)return false;
  const seats=new Set(),chosen=new Set();
  for(const p of list){
    if(!p||!integer(p.seat,mode*2)||seats.has(p.seat)||typeof p.ready!=='boolean'||
       !validHero(p.hero,p.skin)||(mode===5&&chosen.has(p.hero)))return false;
    seats.add(p.seat);chosen.add(p.hero);
  }
  return seats.has(mine)&&seats.has(0);
}
// The five prefix digits encode two IPv4 octets. The last four digits are
// random for this room only. The bridge checks the actual interface and mask.
function roomNumber(address){
  const ip=address.split('.').map(Number);
  if(ip.length!==4||!ip.every(n=>integer(n,256)))throw Error('address');
  const pin=crypto.getRandomValues(new Uint32Array(1))[0]%10000;
  return String(ip[2]*256+ip[3]).padStart(5,'0')+String(pin).padStart(4,'0');
}
function destination(code){
  if(typeof code!=='string'||!/^\d{9}$/.test(code))return '';
  const n=+code.slice(0,5);
  return n<65536?'~'+(n>>8)+'.'+(n&255):'';
}
const reasons={
  code:'房间号有误，请核对房主屏幕上的九位数字',busy:'房间已满或正在对战',
  version:'游戏版本不同，请更新到相同版本',pick:'该英雄已被选择，请换一位',
  seat:'这个位置已有玩家',closed:'房间已解散，请重新建房或加入',
  sync:'战斗状态不同步，已退出对局，本场不计入战绩',limit:'请求过于频繁，请稍后重试',
  timeout:'未收到房主回应，请检查 Wi-Fi 和房间号',network:'连接中断，请确认连接同一 Wi-Fi 且允许设备互访'
};
// Exclude local-only visual events, motion poses and personal statistics.
function digest(g){
  let value=2166136261;
  const add=n=>{value=Math.imul(value^(n|0),16777619)};
  add(g.score[0]);add(g.score[1]);
  for(const u of g.units){
    add(u.id);add(Math.round(u.hp*100));add(Math.round(u.x*100));add(Math.round(u.y*100));
    if(u.kind==='hero'){
      add(u.gold);add(u.level);add(u.kills);add(u.deaths);add(u.assists);
      for(const i of u.items)add(i);
    }
  }
  return value>>>0;
}
function player(seat,hero,skin){
  return {seat,hero,skin,ready:seat===0};
}
class Room{
  constructor(bridge,event){
    this.net=bridge;
    this.event=event;
    this.state='idle';
    this.peers=new Map();
    this.members=[];
    this.host=false;
    this.timer=null;
    this.resetGame();
  }
  resetGame(){
    this.buffer=new Map();
    this.ticks=0;
    this.battle=null;
    this.batches=[];
    this.finalRoster=null;
    this.finalReason='';
    this.readyLocal=false;
    this.seq=0;
  }
  get me(){return this.members.find(p=>p.seat===this.seat)}
  get canStart(){return this.host&&this.state==='room'&&this.members.length>1&&this.members.every(p=>p.ready)}
  connect(mode,hero,skin,code){
    if(this.state!=='idle'||!validHero(hero,skin))return;
    const hosting=code===undefined;
    if(!hosting&&!destination(code)){this.event('hint',reasons.code);return}
    this.host=hosting;
    this.seat=hosting?0:-1;
    this.mode=mode;
    this.initPick=[hero,skin];
    this.members=hosting?[player(0,hero,skin)]:[];
    this.code=code||'';
    this.state=hosting?'opening':'joining';
    this.lastRx=this.since=Date.now();
    this.event('change');
    this.timer=setInterval(()=>this.pulse(),1500);
    try{
      if(hosting)this.net.open();else this.net.join(destination(code));
    }catch{this.stop(reasons.network)}
  }
  stop(reason){
    if(this.state==='idle')return;
    clearInterval(this.timer);
    this.state='idle';
    this.peers.clear();
    this.members=[];
    this.resetGame();
    this.code='';
    try{this.net.close()}catch{}
    if(reason)this.event('end',reason);
  }
  tx(id,msg){this.net.send(id,JSON.stringify(msg))}
  broadcast(msg){
    const wire=JSON.stringify(msg);
    for(const [id,p] of this.peers)if(p.seat>0)this.net.send(id,wire);
  }
  pulse(){
    const now=Date.now();
    if(this.state==='idle')return;
    if(this.state==='joining'||this.state==='opening'){
      if(now-this.since>PORTAL_TIMEOUT)this.stop(this.host?'创建房间超时，请重新连接 Wi-Fi':reasons.timeout);
      return;
    }
    if(!this.host){
      if(now-this.lastRx>PORTAL_TIMEOUT||
        (this.state==='playing'&&now-this.lastFrame>PORTAL_TIMEOUT))this.stop(reasons.timeout);
      else {
        if(this.state==='playing'&&now-this.lastFrame>2200)this.event('hint','等待房主恢复连接…');
        this.tx(0,['ping']);
      }
      return;
    }
    for(const [id,p] of this.peers){
      if(now-p.last>(p.seat>0?PORTAL_TIMEOUT:5000)||
        (this.state==='loading'&&!p.loaded&&now-this.since>20000))this.drop(id);
      else if(p.seat>0)this.tx(id,['pong']);
    }
  }
  drop(id){
    this.net.drop(id);
    this.lost(id);
  }
  remoteEnd(reason){
    // A TCP read can include the decisive step and a room dismissal together.
    // Let the next draw record the result before dismissing the room.
    if(this.state==='playing'&&this.batches.at(-1)?.[3]!=null){
      if(!this.finalReason)this.finalReason=reason;
    }else this.stop(reason);
  }
  lost(id){
    if(!this.host){if(id===0)this.remoteEnd(reasons.network);return}
    const peer=this.peers.get(id);
    if(!peer)return;
    this.peers.delete(id);
    if(peer.seat<1)return;
    this.members=this.members.filter(p=>p.seat!==peer.seat);
    if(this.state==='room')this.publish();
    else if(this.state==='loading')this.cancelStart();
    else if(this.state==='playing'){
      this.buffer.set(peer.seat,[['bot']]);
      this.event('hint','有玩家离线，已由电脑接管');
    }
  }
  receive(type,id,data){
    if(this.state==='idle')return;
    if(type==='error'){this.stop(typeof data==='string'&&data?data:reasons.network);return}
    if(type==='host'&&this.state==='opening'){
      try{this.code=roomNumber(data)}catch{this.stop('无法获取局域网地址，请连接 Wi-Fi');return}
      this.state='room';this.publish();return;
    }
    if(type==='peer'){
      if(this.host&&id>0){
        if(this.peers.size>=16){this.net.drop(id);return}
        this.peers.set(id,{last:Date.now(),seat:-1,rate:0,at:0});
      }else if(!this.host&&this.state==='joining'&&id===0)this.tx(0,['hello',VERSION,this.code,...this.initPick]);
      return;
    }
    if(type==='left'){this.lost(id);return}
    if(type!=='message'||typeof data!=='string'||data.length>16384)return;
    let msg;
    try{msg=JSON.parse(data)}catch{return}
    if(!Array.isArray(msg)||typeof msg[0]!=='string')return;
    if(this.host){
      const peer=this.peers.get(id);
      if(!peer||data.length>1536)return;
      const now=Date.now();
      if(now-peer.at>=1000){peer.rate=0;peer.at=now}
      if(++peer.rate>200){this.drop(id);return}
      if(peer.seat<0){
        if(msg[0]!=='hello'||peer.rejected){this.drop(id);return}
        const [,v,code,hero,skin]=msg;
        const problem=v!==VERSION?'version':code!==this.code?'code':
          this.state!=='room'||this.members.length>=this.mode*2?'busy':'';
        if(problem||!validHero(hero,skin)){
          this.tx(id,['reject',problem||'version']);peer.rejected=true;return;
        }
        let seat=1;
        while(this.members.some(p=>p.seat===seat))seat++;
        const used=n=>this.members.some(p=>p.hero===n);
        const pick=this.mode===5&&used(hero)?Engine.heroes.findIndex((_,n)=>!used(n)):hero;
        peer.seat=seat;
        this.members.push(player(seat,pick,pick===hero?skin:0));
        this.publish();
        return;
      }
      peer.last=now;
      if(msg[0]==='ping')return;
      if(msg[0]==='input'&&this.state==='playing'){
        if(Array.isArray(msg[1])&&msg[1].length<=MAX_BATCH)
          for(const cmd of msg[1])this.enqueue(peer.seat,cmd);
      }else if(msg[0]==='loaded'&&this.state==='loading'){
        peer.loaded=true;this.tryGo();
      }else if(this.state==='room')this.edit(peer.seat,msg,id);
    }else if(id===0){
      this.lastRx=Date.now();
      this.fromHost(msg);
    }
  }
  fromHost([op,a,b,c,d,e]){
    if(op==='room'&&this.state==='playing'&&this.batches.at(-1)?.[3]!=null){
      this.finalRoster=[op,a,b,c];return;
    }
    if(op==='reject'){this.remoteEnd(typeof a==='string'&&Object.hasOwn(reasons,a)?reasons[a]:reasons.closed);return}
    if(op==='hint'){if(a==='pick'||a==='seat')this.event('hint',reasons[a]);return}
    if(op==='room'&&['joining','room','loading'].includes(this.state)){
      if(!checkRoster(a,c,b)||b===0){this.stop(reasons.network);return}
      const prev=this.state;
      this.mode=a;this.seat=b;this.members=c.map(p=>({...player(p.seat,p.hero,p.skin),ready:p.ready}));
      this.state='room';
      if(prev==='loading'){this.resetGame();this.event('cancel')}
      this.event('change');return;
    }
    if(op==='load'&&this.state==='room'&&this.members.length>1){this.load();return}
    if(op==='go'&&this.state==='loading'&&this.readyLocal){
      this.state='playing';this.lastFrame=Date.now();this.event('go');return;
    }
    if(op==='f'&&this.state==='playing'){
      if(!integer(a,1e9)||a!==this.seq||!integer(b,10)||b===0||!Array.isArray(c)||c.length>160||
        !c.every(t=>Array.isArray(t)&&this.members.some(p=>p.seat===t[0])&&validCommand(t.slice(1),true))||
        ![null,0,1].includes(e)||this.batches.length>=150){this.stop(reasons.sync);return}
      this.seq+=b;
      this.batches.push([b,c,d,e]);this.lastFrame=Date.now();
    }
  }
  publish(){
    for(const [id,p] of this.peers)if(p.seat>0)this.tx(id,['room',this.mode,p.seat,this.members]);
    this.event('change');
  }
  request(...msg){
    if(this.state!=='room')return;
    if(this.host)this.edit(0,msg,0);else this.tx(0,msg);
  }
  edit(seat,[op,a,b],id){
    const p=this.members.find(m=>m.seat===seat);
    if(!p)return;
    const warn=key=>id?this.tx(id,['hint',key]):this.event('hint',reasons[key]);
    if(op==='pick'&&validHero(a,b)){
      if(this.mode===5&&this.members.some(m=>m!==p&&m.hero===a)){warn('pick');return}
      if(p.hero===a&&p.skin===b)return;
      p.hero=a;p.skin=b;p.ready=!seat;
    }else if(op==='swap'&&id&&integer(a,this.mode*2)&&a>0){
      if(this.members.some(m=>m.seat===a)){warn('seat');return}
      this.peers.get(id).seat=p.seat=a;p.ready=false;
    }else if(op==='ready'&&seat&&typeof a==='boolean')p.ready=a;
    else return;
    this.publish();
  }
  start(){
    if(!this.canStart)return;
    for(const peer of this.peers.values())peer.loaded=false;
    this.broadcast(['load']);this.load();
  }
  load(){
    this.state='loading';this.since=Date.now();
    this.resetGame();
    this.event('load',{mode:this.mode,players:this.members.map(p=>({...p})),localSeat:this.seat});
  }
  loaded(battle){
    if(this.state!=='loading')return;
    this.battle=battle;this.readyLocal=true;
    if(this.host)this.tryGo();else this.tx(0,['loaded']);
  }
  cancelStart(){
    this.state='room';this.resetGame();
    for(const p of this.members)p.ready=!p.seat;
    this.event('cancel');this.publish();
  }
  tryGo(){
    if(!this.readyLocal||this.state!=='loading')return;
    for(const p of this.peers.values())if(p.seat>0&&!p.loaded)return;
    this.broadcast(['go']);this.state='playing';this.event('go');
  }
  enqueue(seat,cmd){
    if(!validCommand(cmd))return false;
    const q=this.buffer.get(seat)||[];
    if(cmd[0]==='move'&&q.at(-1)?.[0]==='move')q.pop();
    if(q.length>=MAX_BATCH)return false;
    q.push(cmd);
    this.buffer.set(seat,q);
    return true;
  }
  input(...cmd){
    return this.state==='playing'&&this.enqueue(this.seat,cmd);
  }
  perform(count,cmds){
    const g=this.battle;
    for(const [seat,op,...args] of cmds){
      const ok=g.command(seat,op,...args);
      if(op==='buy'&&seat===this.seat)this.event('buy',{ok,index:args[0]});
      if(!this.host&&op==='bot')this.event('hint','有玩家离线，已由电脑接管');
    }
    for(let n=0;n<count&&g.winner===null;n++)g.step(1/60);
    this.ticks+=count;
  }
  // Guest devices consume only confirmed batches. A shop or score panel
  // releases local buttons, but never pauses another player's clock.
  frame(count){
    if(this.state!=='playing')return;
    if(!this.host){
      const pending=this.buffer.get(this.seat);
      if(pending?.length){this.tx(0,['input',pending]);this.buffer.clear()}
      for(const [steps,cmds,check,winner] of this.batches){
        this.perform(steps,cmds);
        if((check!==null&&digest(this.battle)!==check)||this.battle.winner!==winner){
          this.stop(reasons.sync);return;
        }
      }
      this.batches.length=0;
    }else if(count>0){
      count=Math.min(9,count);
      const cmds=[];
      for(const [seat,q] of this.buffer)for(const cmd of q)cmds.push([seat,...cmd]);
      this.buffer.clear();
      const start=this.ticks;
      this.perform(count,cmds);
      const check=this.ticks%60<count||this.battle.winner!==null?digest(this.battle):null;
      this.broadcast(['f',start,count,cmds,check,this.battle.winner]);
    }
    if(this.battle.winner!==null){
      const roster=this.finalRoster,reason=this.finalReason;
      this.state='room';
      for(const m of this.members)m.ready=m.seat===0;
      this.resetGame();
      if(this.host)this.publish();
      else if(roster)this.fromHost(roster);
      if(reason)queueMicrotask(()=>this.stop(reason));
    }
  }
}
root.WifiRoom={Room,destination,validCommand,digest};
})(globalThis);
