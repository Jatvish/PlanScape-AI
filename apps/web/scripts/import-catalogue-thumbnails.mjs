// Converts the authoring-page download into cacheable, content-hashed images.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const input=process.argv[2];
if(!input)throw new Error('Pass the downloaded planscape-catalogue-thumbnails.json path');
const bundle=JSON.parse(await readFile(input,'utf8'));
if(bundle.version!==1||bundle.view!=='front'||bundle.width!==320||bundle.height!==240||!Array.isArray(bundle.items))throw new Error('Unsupported thumbnail bundle');
const root=fileURLToPath(new URL('../public/assets/catalogue/',import.meta.url));
await mkdir(root,{recursive:true});
const items=bundle.completeCatalogue===false?JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8')).items:{},seen=new Set();
for(const {kind,data}of bundle.items){
  if(!/^[a-z][a-z0-9_]+$/.test(kind)||seen.has(kind)||typeof data!=='string'||!data.startsWith('data:image/webp;base64,'))throw new Error(`Invalid thumbnail: ${kind}`);
  seen.add(kind);const bytes=Buffer.from(data.split(',')[1],'base64');
  if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||bytes.length<200)throw new Error(`Invalid WebP: ${kind}`);
  const sha256=createHash('sha256').update(bytes).digest('hex'),file=`${kind}.${sha256.slice(0,12)}.webp`;
  await writeFile(path.join(root,file),bytes);items[kind]={file,bytes:bytes.length,sha256};
}
const manifest={version:1,designId:bundle.designId,view:bundle.view,width:bundle.width,height:bundle.height,items};
await writeFile(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
// Vite serves public files by URL; runtime imports use a small generated source
// table instead of importing a public asset (which triggers Vite warnings).
const table={items:Object.fromEntries(Object.entries(items).map(([kind,image])=>[kind,{file:image.file}]))};
await writeFile(fileURLToPath(new URL('../src/interiors/furnitureThumbnailManifest.json',import.meta.url)),JSON.stringify(table,null,2)+'\n');
console.log(`Updated ${seen.size} of ${Object.keys(items).length} thumbnails · ${Object.values(items).reduce((n,i)=>n+i.bytes,0)} bytes`);
