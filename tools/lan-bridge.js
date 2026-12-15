// Only loaded by tools/lan-desktop.cjs. Queue commands per tab, preserving
// ordering across simultaneous touches and whole-team broadcasts.
(()=>{
  'use strict';
  let active=null,closing=Promise.resolve();
  function emit(...args){window.lanEvent?.(...args)}
  function disconnect(s) {
    s.abort.abort();
    if(active!==s)return;
    active=null;
    emit('error',0,'电脑联机服务已断开，请重开启动器');
  }
  function post(s,route,body) {
    return fetch(route+'/'+s.id,{method:'POST',headers:{'Content-Type':'application/json'},
      signal:s.abort.signal,body,credentials:'omit'});
  }
  function enqueue(s,cmd) {
    if(s.queue.length>=512)return disconnect(s);
    s.queue.push(JSON.stringify(cmd));
    if(s.queue.length>1)return;
    s.write=s.write.then(async()=>{
      while(s.queue.length){
        let batch='[';
        while(s.queue.length&&batch.length<65536)batch+=s.queue.shift()+',';
        const res=await post(s,'push',batch.slice(0,-1)+']');
        if(!res.ok)throw new Error();
      }
    }).catch(()=>disconnect(s));
  }
  function close(){
    const s=active;
    if(!s)return;
    active=null;
    if(!s.ready){s.abort.abort();return}
    // Deliver e.g. a final room dismissal before handing the port back.
    enqueue(s,['close']);
    const timer=setTimeout(()=>s.abort.abort(),2000);
    closing=s.write.finally(()=>clearTimeout(timer));
  }
  async function begin(cmd) {
    close();
    const s=active={id:crypto.randomUUID().replaceAll('-',''),abort:new AbortController(),queue:[],write:Promise.resolve()};
    try {
      await closing;
      if(active!==s)return;
      const response=await post(s,'stream',JSON.stringify(cmd));
      if(!response.ok)throw new Error();
      s.ready=true;
      const reader=response.body.getReader(),decoder=new TextDecoder();
      let text='';
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        const lines=(text+decoder.decode(value,{stream:true})).split('\n');
        text=lines.pop();
        for(const line of lines){
          if(active!==s)break;
          const event=JSON.parse(line);
          if(event[0]==='error')active=null;
          emit(...event);
        }
      }
      if(active===s)disconnect(s);
    }catch{disconnect(s)}
  }
  window.YunhaiLAN=Object.freeze({
    open(){begin(['open'])},
    join(ip){begin(['join',ip])},
    send(id,line){
      if(active?.ready&&typeof line==='string'&&line.length>0&&line.length<=16384&&!/[^\x20-\x7e]/.test(line))
        enqueue(active,['send',id,line]);
    },
    drop(id){if(active?.ready)enqueue(active,['drop',id])},
    close
  });
  addEventListener('pagehide',()=>{const s=active;active=null;s?.abort.abort()});
})();
