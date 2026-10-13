import fs from 'node:fs';
import {KITCHEN_COLLECTION} from '../../../apps/web/src/interiors/kitchenCollection.ts';
const p=JSON.parse(fs.readFileSync('apps/web/src/fixtures/room-realism-qa.planscape.json','utf8'));
const make=(kind,position,bounds,elevation=0)=>({id:'furniture-'+String(++index).padStart(3,'0'),kind,designId:'ivory-boucle',bounds,position,rotationDegrees:0,elevation,playerCollision:false});let index=0;
const asset=(kind,pos)=>{const a=KITCHEN_COLLECTION.find(a=>a.kind===kind);return make(kind,pos,{width:a.width,depth:a.depth,height:a.height},a.elevation??0);};
p.interiors=[make('cabinet',[3000,3200],{width:2400,depth:650,height:900}),make('microwave',[3740,3200],{width:600,depth:450,height:380},900),asset('kitchen_side_by_side',[5000,4600]),asset('kitchen_gas_range',[1300,4600]),asset('kitchen_induction_hob',[2700,3200])];
fs.writeFileSync('artifacts/interiors/kitchen/qa-room.planscape.json',JSON.stringify(p,null,2)+'\n');
