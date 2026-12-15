#!/usr/bin/env node
// The browser connects only to this process on loopback. One streaming HTTP
// response owns one room connection, so tab close also releases the TCP peer.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const http = require('node:http');
const {randomBytes} = require('node:crypto');
const {execFile,execFileSync} = require('node:child_process');
const {once} = require('node:events');

const GAME = path.resolve(__dirname,'../entry/src/main/resources/rawfile/game');
const LOCAL = '127.0.0.1', PORT = 37681, MAX_LINE = 16384;
const privateIP = ip => net.isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const addressBits = ip => ip.split('.').reduce((n,part)=>(n<<8)|Number(part),0);

function sameNetwork(iface, ip) {
  if(iface.address===LOCAL) return ip===LOCAL;
  if(!privateIP(ip) || !privateIP(iface.address) || !net.isIPv4(iface.netmask)) return false;
  const a=addressBits(ip), b=addressBits(iface.address), mask=addressBits(iface.netmask);
  return !!mask && a!==b && (a&mask)===(b&mask) && (a&~mask)!==0 && (a&~mask)!==~mask;
}

// Resolve the radio when a user opens or joins a room. Never choose an
// interface merely because it holds a private address (e.g. a VPN).
function wifi() {
  const interfaces=os.networkInterfaces();
  let names=Object.keys(interfaces).filter(n=>/^(wl[a-z0-9_-]+|wi-?fi( \d+)?|无线局域网( \d+)?)$/i.test(n));
  if(process.platform==='darwin') {
    try {
      const list=execFileSync('/usr/sbin/networksetup',['-listallhardwareports'],{encoding:'utf8',timeout:1800});
      names=Array.from(list.matchAll(/(?:Wi-Fi|AirPort)[^\n]*\n[^\n]*?\b(en\d+)\b/gi),m=>m[1]);
    } catch {return null}
  }
  for(const name of names) {
    const iface=interfaces[name]?.find(i=>!i.internal && privateIP(i.address));
    if(iface) return iface;
  }
  return null;
}

const printable = s=>typeof s==='string' && s.length>0 && s.length<=MAX_LINE && !/[^\x20-\x7e]/.test(s);

function session(res,network) {
  let stopped=false,server,connecting,next=1;
  const peers=new Map();
  function close(flush=false) {
    if(stopped)return;
    stopped=true;
    server?.close();
    connecting?.destroy();
    for(const peer of peers.values()) {
      if(flush)peer.setTimeout(2000,()=>peer.destroy()).destroySoon();
      else peer.destroy();
    }
    peers.clear();
    res.end();
  }
  res.on('close',close);
  function event(type,id=0,data='') {
    if(stopped)return;
    if(res.writableLength>1<<20){close();return}
    res.write(JSON.stringify([type,id,data])+'\n');
  }
  function fail(text) {event('error',0,text);close()}
  function add(socket,id) {
    if(stopped){socket.destroy();return}
    peers.set(id,socket);
    socket.setNoDelay(true);
    socket.setKeepAlive(true,6000);
    let partial='',period=Date.now(),count=0;
    socket.on('error',()=>socket.destroy());
    socket.on('close',()=>{
      if(peers.delete(id))event('left',id);
    });
    socket.on('data',chunk=>{
      // latin1 preserves high bytes so the printable ASCII test rejects them.
      if(!peers.has(id))return;
      if(Date.now()-period>=1000){period=Date.now();count=0}
      const pieces=(partial+chunk.toString('latin1')).split('\n');
      partial=pieces.pop();
      if(partial.length>MAX_LINE){socket.destroy();return}
      for(const line of pieces) {
        if(++count>512 || !printable(line)){socket.destroy();return}
        event('message',id,line);
      }
    });
    event('peer',id);
  }
  function begin(cmd) {
    const iface=network.local();
    if(!iface)return fail('请连接有局域网 IPv4 地址的无线网络');
    const host=iface.address;
    if(cmd[0]==='open') {
      server=net.createServer(socket=>{
        if(peers.size>=9||!sameNetwork(iface,socket.remoteAddress))return socket.destroy();
        add(socket,next++);
      });
      server.on('error',e=>fail(e.code==='EADDRINUSE'?'本机已有房间，请先关闭旧房间':'创建房间失败，请检查无线网络'));
      server.listen({host,port:network.port},()=>{
        if(stopped){server.close();return}
        network.port=server.address().port;
        event('host',0,host);
      });
    } else {
      const target=cmd[1];
      const ip=typeof target==='string'&&/^~\d{1,3}\.\d{1,3}$/.test(target)?
        host.split('.').slice(0,2).join('.')+'.'+target.slice(1):target;
      if(!sameNetwork(iface,ip))return fail('请输入同一无线网络内的房主 IPv4 地址');
      if(!network.port)return fail('未找到房间');
      const client=connecting=net.createConnection({host:ip,port:network.port,localAddress:host,family:4});
      client.setTimeout(6500,()=>client.destroy(new Error('timeout')));
      const lost=()=>fail('连接失败，请确认房间已开启且双方连接同一 Wi-Fi');
      client.once('error',lost);
      client.once('connect',()=>{
        client.setTimeout(0);
        client.off('error',lost);
        connecting=null;
        add(client,0);
      });
    }
  }
  function apply(cmd) {
    if(stopped||!Array.isArray(cmd))return;
    const [op,id,line]=cmd;
    if(op==='close')return close(true);
    const socket=peers.get(id);
    if(!socket)return;
    if(op==='drop'){
      peers.delete(id);
      socket.setTimeout(2000,()=>socket.destroy()).destroySoon();
    }else if(op==='send'&&printable(line)){
      if(socket.writableLength>1<<20)return socket.destroy();
      socket.write(line+'\n','ascii');
    }
  }
  return {begin,apply,close};
}

function resources() {
  const mime={'.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2',
    '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
  const assets=new Map();
  function add(url,file) {assets.set(url,[mime[path.extname(file)],fs.readFileSync(file)])}
  for(const folder of ['','art/']) {
    for(const item of fs.readdirSync(path.join(GAME,folder),{withFileTypes:true})) {
      if(item.isFile()&&mime[path.extname(item.name)])add(folder+item.name,path.join(GAME,folder,item.name));
    }
  }
  add('lan-bridge.js',path.join(__dirname,'lan-bridge.js'));
  const html=fs.readFileSync(path.join(GAME,'index.html'),'utf8').replace('</head>',
    '<link rel="icon" href="data:,"><script src="lan-bridge.js"></script></head>');
  assets.set('',['text/html; charset=utf-8',html]);
  return assets;
}

async function start({testLoopback=false}={}) {
  // Tests allocate an ephemeral loopback TCP port, never the real game port.
  const network=testLoopback===true?{local:()=>({address:LOCAL}),port:0}:{local:wifi,port:PORT};
  const root='/'+randomBytes(24).toString('hex')+'/', assets=resources(), sessions=new Map();
  let origin;
  const httpd=http.createServer(async(req,res)=>{
    const reject=(code=403)=>{res.writeHead(code);res.end()};
    if('http://'+req.headers.host!==origin || !req.url.startsWith(root) ||
       (req.headers.origin&&req.headers.origin!==origin) ||
       !['none','same-origin',undefined].includes(req.headers['sec-fetch-site']))return reject();
    const route=req.url.slice(root.length);
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if(req.method==='GET'){
      const file=assets.get(route);
      if(!file)return reject(404);
      res.writeHead(200,{'Content-Type':file[0]});res.end(file[1]);return;
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json'||
       !/^(stream|push)\/[0-9a-f]{32}$/.test(route))return reject();
    const [action,id]=route.split('/');
    try {
      let body='';
      for await(const chunk of req) {
        body+=chunk.toString('latin1');
        if(body.length>131072)return reject(413);
      }
      const cmd=JSON.parse(body);
      if(!Array.isArray(cmd))return reject(400);
      if(action==='stream'){
        if(!['open','join'].includes(cmd[0])||sessions.has(id)||sessions.size>=12)return reject(400);
        res.writeHead(200,{'Content-Type':'application/x-ndjson'});
        res.flushHeaders();
        const room=session(res,network);
        sessions.set(id,room);
        res.on('close',()=>sessions.delete(id));
        room.begin(cmd);
      }else{
        if(!sessions.has(id)||cmd.length>512)return reject(400);
        const room=sessions.get(id);
        for(const item of cmd)room.apply(item);
        res.writeHead(204);res.end();
      }
    }catch {
      if(!res.headersSent)reject(400);else res.end();
    }
  });
  httpd.listen(0,LOCAL);
  await once(httpd,'listening');
  origin='http://'+LOCAL+':'+httpd.address().port;
  return {url:origin+root,get tcpPort(){return network.port},close:()=>new Promise(resolve=>{
    for(const room of sessions.values())room.close();
    httpd.close(resolve);
    httpd.closeAllConnections();
  })};
}
module.exports={start,sameNetwork};
if(require.main===module) {
  start().then(srv=>{
    console.log('云海争鸣 · 同一 Wi-Fi 联机\n请在本机浏览器中游戏，联机期间请保持本窗口开启。按 Control+C 退出。\n'+srv.url);
    if(process.platform==='darwin')execFile('/usr/bin/open',[srv.url],()=>{});
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>srv.close());
  }).catch(e=>{console.error('启动失败',e.message);process.exitCode=1});
}
