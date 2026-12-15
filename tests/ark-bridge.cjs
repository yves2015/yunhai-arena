'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const net = require('node:net');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
// Exercise the shipped ArkTS bridge through mock NetworkKit and ArkWeb
// interfaces backed by real TCP loopback. This does not emulate OS permissions.
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH || '/Applications/DevEco-Studio.app/Contents/tools/hvigor/hvigor/node_modules/typescript/lib/typescript.js');
const src = fs.readFileSync(path.join(__dirname,'../entry/src/main/ets/lan/LanBridge.ets'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021} }).outputText;
const pauses = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const serverAddr = '192.168.15.20';
let loopPort = 0;
let pending = [];
let clients = [];
let closeCount = 0;
let connects = 0;
let listeners = 0;
class Channel extends EventEmitter {
  constructor(remote,channel = new net.Socket()) {
    super();
    this.remote=remote;
    this.conn=channel;
    channel.setNoDelay();
    channel.on('error',err=>this.emit('error',err));
    channel.on('close',()=>this.emit('close'));
    channel.on('data', chunk=>{
      // Every TCP delivery is deliberately split at the first byte.
      for(const part of [chunk.subarray(0,1),chunk.subarray(1)]) {
        if (part.length) this.emit('message',{message:Uint8Array.from(part).buffer});
      }
    });
  }
  async bind({ address,port,family }) {
    assert.equal(port,0);
    assert.equal(family,1);
    assert.equal(address,this.myIp);
  }
  async setExtraOptions(args) { assert.equal(args.TCPNoDelay,true); }
  async getRemoteAddress(){await pauses(12);return {address:this.remote};}
  async connect({address}) {
    assert.equal(address.port,37681);
    assert.equal(address.address,serverAddr);
    connects++;
    pending.push(this.myIp);
    clients.push(this);
    await new Promise((resolve,reject)=>{
      this.conn.once('error',reject);
      this.conn.connect(loopPort,'127.0.0.1',resolve);
    });
  }
  async send({data}) {
    await pauses(1);
    await new Promise((resolve,reject)=>this.conn.write(data,e=>e?reject(e):resolve()));
  }
  async close(){ this.conn.end();}
}
class Listener extends EventEmitter {
  constructor() {
    super();
    this.server=net.createServer(conn=>{
      const channel=new Channel(pending.shift(),conn);
      this.emit('connect',channel);
    });
  }
  async listen(address) {
    assert.equal(address.address,serverAddr);assert.equal(address.port,37681);
    this.local=address;
    await new Promise((resolve,reject)=>{
      this.server.once('error',reject);
      this.server.listen(0,'127.0.0.1',()=>{listeners++;loopPort=this.server.address().port;resolve()});
    });
  }
  async close(){this.server.close();closeCount++;}
  async setExtraOptions(options) { assert.equal(options.TCPNoDelay,true); }
  async getLocalAddress(){ return this.local; }
}
function bridge(ip,sdk=26,opts={}) {
  const connection={
    NetBearType:{BEARER_WIFI:1,BEARER_VPN:4},
    async getAllNets(){return opts.offline?[]:[1,2,3,4]},
    async getNetCapabilities(n) {if(n===1)throw Error('gone');return {bearerTypes:n===2?[1,4]:n===3?[0]:[1]};},
    async getConnectionProperties(n){assert.equal(n,4);return {linkAddresses:[
      {address:{address:'2001:db8::11'},prefixLength:64},
      {address:{address:ip},prefixLength:24} ]};}
  };
  const socket={
    constructTCPSocketServerInstance:()=>new Listener(),
    constructTCPSocketInstance:()=>Object.assign(new Channel(serverAddr),{myIp:ip})
  };
  const kits={
    '@kit.BasicServicesKit':{deviceInfo:{sdkApiVersion:sdk}},
    '@kit.ArkTS':{util:{TextDecoder:{create:()=>({decodeToString:x=>Buffer.from(x).toString()})}}},
    '@kit.NetworkKit':{socket,connection}
  };
  const exports={};
  new Function('require','exports',js)(name=>kits[name],exports);
  const received=[];
  const window={lanEvent:(...args)=>{received.push(args);if (opts.onEvent)opts.onEvent(...args);}};
  const controller={async runJavaScript(code){await pauses(1);vm.runInNewContext(code,{window});}};
  return {room:new exports.LanBridge(controller),window,received};
}
async function until(fn,desc){
  for(let n=0;n<300;n++){if(fn())return;await pauses(8);}
  throw new Error('timeout '+desc);
}

const gameRoot=path.join(__dirname,'../entry/src/main/resources/rawfile/game/');
require(gameRoot+'engine.js');
require(gameRoot+'lan.js');
function mesh(ip){
  let room,battle;
  const link=bridge(ip,26,{onEvent:(...args)=>room.receive(...args)});
  const history=[];
  room=new WifiRoom.Room(link.room,(type,data)=>{
    history.push([type,data]);
    if(type==='load'){
      battle=Engine.create(data); room.loaded(battle);
    }
  });
  return {room,history,link,get battle(){return battle;}};
}
async function match(mode,humans) {
  const host=mesh(serverAddr);
  host.room.connect(mode,0,1);
  await until(()=>host.room.state==='room','host');
  assert.match(host.room.code,/^\d{9}$/);
  const clients=[host];
  for(let i=1;i<humans;i++) {
    const player=mesh('192.168.15.'+(i+31));
    player.room.connect(mode,i,i%2,host.room.code);
    clients.push(player);
  }
  const all=fn=>clients.every(fn);
  await until(()=>all(p=>p.room.state==='room' && p.room.members.length===humans),'members');
  clients.slice(1).forEach(p=>p.room.request('ready',true));
  await until(()=>host.room.canStart,'ready');
  host.room.start();
  await until(()=>all(p=>p.room.state==='playing'),'go');
  for(let n=0;n<180;n++) {
    for(const player of clients) {
      const room=player.room;
      const d=(room.seat%2===0?1:-1);
      if(n===0){room.input('buy',0);room.input('attack',true);room.input('move',d*.7,-d*.7);}
      if(n===90){room.input('move',0,0);}
      if(n%16===0){room.input('cast',n%3);}
      if(n===140){room.input('heal');}
      if(n===160){room.input('recall');}
      room.frame(4);
    }
    assert.ok(all(p=>p.room.state==='playing'),'playing '+n);
    await pauses(4);
  }
  const digest=WifiRoom.digest(host.battle);
  await until(()=>all(p=>{if(!p.room.host)p.room.frame(0);return p.room.ticks===host.room.ticks}),'catchup');
  assert.ok(all(p=>WifiRoom.digest(p.battle)===digest),'host and clients agree');
  console.log('PASS',mode+'v'+mode,humans,'players,',host.room.ticks,'ticks, digest',digest);
  clients[1].room.stop();
  await until(()=>host.room.members.length===humans-1,'disconnected bot');
  host.room.frame(5);
  await until(()=>clients.slice(2).every(p=>{p.room.frame(0);return p.room.ticks===host.room.ticks}),'bot frame');
  assert.ok(clients.slice(2).every(p=>WifiRoom.digest(p.battle)===WifiRoom.digest(host.battle)),'bot state');
  host.room.stop();
  await until(()=>all(p=>p.room.state==='idle'),'close');
  console.log('PASS bot takeover and host teardown');
}
(async()=>{await match(1,2);await match(5,3);await match(5,10);})().catch(err=>{console.error(err);process.exit(1)});

