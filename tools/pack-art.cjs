// Pack the original generated PNGs into local WebP textures and portrait tiles.
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');
const input=process.argv[2];
if(!input) throw new Error('请指定 PNG 原画所在目录');
const dest=path.join(__dirname,'../entry/src/main/resources/rawfile/game/art');
const centers=[[.55,.321],[.607,.29],[.67,.32],[.625,.212],[.607,.307],[.595,.283],[.667,.219],[.613,.246],[.632,.245],[.633,.20]];
const altCenters=[];
async function pack(key) {
  const name=path.join(input,key+'.png');
  if(!fs.existsSync(name))return;
  const img=sharp(name),{width,height}=await img.metadata();
  const to=(i,k,q=88)=>i.webp({quality:q,effort:5}).toFile(path.join(dest,k+'.webp'));
  if(/^hero|^alt/.test(key)){
    const n=Number(key.slice(-1)),alt=key.startsWith('alt');
    const [x,y]=(alt && altCenters[n]) || centers[n],size=Math.round(height*.43);
    const left=Math.round(x*width-size*.5),top=Math.max(0,Math.round(y*height-size*.51));
    await to(img.clone().extract({left,top,width:size,height:size}).resize(196),(alt?'costume':'face')+n,90);
    await to(img,key,86);
  }else if(key.startsWith('units')){
    await to(img.resize(1500,600,{fit:'fill'}),key,93);
  }else await to(img,key,93);
}
(async()=>{for(const k of ['duel','structures','map','units','units1','skills',...Array.from({length:10},(_,i)=>'hero'+i),...Array.from({length:10},(_,i)=>'alt'+i)])await pack(k)})();
