// Exercise the public engine + renderer together, offline. Confirm that the
// hand moves relative to the torso instead of merely moving the whole sprite.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const source = path.resolve(__dirname,'../entry/src/main/resources/rawfile/game/index.html');

async function run() {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage({offline:true});
    await page.goto(pathToFileURL(source).href);
    const counts = await page.evaluate(async()=>{
      function picture(name) {
        const image = new Image();
        image.src='art/'+name+'.webp';
        return image.decode().then(()=>image);
      }
      const [map,duel,units,units1,structures] = await Promise.all(
        ['map','duel','units','units1','structures'].map(picture));
      const canvas = document.createElement('canvas'), mini = document.createElement('canvas');
      const scene = new Scene(canvas,mini,{map,duel,sprites:[units,units1],structures,faces:[],costumes:[]});
      const c = canvas.getContext('2d'), draw = c.drawImage;
      const layers = new Map();
      c.drawImage=function(image,...args) {
        if (image instanceof HTMLCanvasElement && image.width===units.width/5 && image.height===units.height/2)
          layers.set(image,this.getTransform().translate(args[0],args[1]));
        return draw.call(this,image,...args);
      };
      const result = {basic:0,skills:0};
      for (const skin of [0,1]) for (let hero=0;hero<Engine.heroes.length;hero++) {
        const g=Engine.create({mode:1,hero,skin});
        const drawFrame=id=>{
          layers.clear();
          scene.draw(g,null);
          if (id===2) layers.delete(idle); // Ignore trailing images from dashes.
          if(layers.size!==id) throw Error('Unexpected layer count for '+hero+' / '+skin+' at '+g.time);
          return [...layers.keys()];
        };
        const [idle]=drawFrame(1);
        for(let i=-1;i<3;i++) {
          if(i<0) {g.attack(true);g.attack(false);}
          else if (!g.cast(i,i===0?-1:1,i===1?1:0)) throw Error('Cast rejected');
          g.step(.05);
          const [first,second]=drawFrame(2);
          const relative=()=>layers.get(first).inverse().multiply(layers.get(second));
          const before=relative();
          g.step(.125);
          drawFrame(2);
          const after=relative();
          const distance=Math.hypot(before.e-after.e,before.f-after.f);
          if(!(distance>1)) throw Error('Rigid pose for '+hero+' / '+skin+' ability '+i);
          g.step(.55);
          if(drawFrame(1)[0]!==idle) throw Error('Did not recover to idle');
          if(i<0)result.basic++;else result.skills++;
        }
      }
      return result;
    });
    assert.deepEqual(counts,{basic:20,skills:60});
    console.log('20 basic attacks and 60 skill casts have independent limb movement and recover to idle.');
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
