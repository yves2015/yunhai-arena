// Pack the exact offline game shipped by ArkWeb into a standalone desktop preview.
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve(__dirname, '../entry/src/main/resources/rawfile/game');
const read = file => fs.readFileSync(path.join(base, file),'utf8');
const data = (file, mime) => 'data:'+mime+';base64,'+fs.readFileSync(path.join(base,file)).toString('base64');
const src = {};
for(const name of fs.readdirSync(path.join(base, 'art'))){
  if(name.endsWith('.webp') && name!=='skills.webp') src[name.slice(0,-5)] = data('art/'+name,'image/webp');
}
const licenses = ['brush','song'].map(k=>read('art/'+k+'-LICENSE.txt')).join('\n');
const css = file => read(file).replace(/url\((art\/[^)]+)\)/g,(_,file)=>'url('+data(file,file.endsWith('.woff2')?'font/woff2':file.endsWith('.svg')?'image/svg+xml':'image/webp')+')');
const code = 'window.BUNDLED_ART='+JSON.stringify(src)+';';
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="([a-z]+\.css)">/g,(_,file)=>'<style>'+css(file)+'</style>')
  .replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,file)=>'<script>\n'+(file==='game.js'?code:'')+read(file)+'\n</script>')
  .replace('</body>',()=>'<script type="text/plain" id="font-licenses">'+licenses+'</script>\n</body>');
const target=path.resolve(__dirname,'../dist/云海争鸣.html');
fs.mkdirSync(path.dirname(target),{recursive:true});
fs.writeFileSync(target,html);
console.log('桌面离线试玩版已打包',target);

