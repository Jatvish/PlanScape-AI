import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {BATHROOM_COLLECTION} from '../../../apps/web/src/interiors/bathroomCollection.ts';
const require=createRequire(import.meta.url),sharp=require('C:/Users/jatvi/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const root=new URL('./',import.meta.url);
for(const view of ['front','back'])for(let page=0;page<2;page++){
 const inputs=[];const assets=BATHROOM_COLLECTION.slice(page*11,page*11+11);
 for(let i=0;i<assets.length;i++)inputs.push({input:await sharp(await fs.readFile(new URL(assets[i].kind+'-'+view+'.png',root))).resize(640,360).toBuffer(),left:(i%3)*640,top:Math.floor(i/3)*360});
 await sharp({create:{width:1920,height:1440,channels:3,background:'#26332f'}}).composite(inputs).png().toFile(new URL('bathroom-'+(page+1)+(view==='back'?'-back':'')+'.png',root).pathname.replace(/^\/(\w:)/,'$1'));
}

