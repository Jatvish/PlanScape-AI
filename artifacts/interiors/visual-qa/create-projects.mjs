// Synthetic QA dimensions only. Run from the repository root.
import { readFile, writeFile } from 'node:fs/promises';
import { REFERENCE_SOFAS } from '../../../apps/web/src/interiors/referenceSofas.ts';
import { REFINED_SEATING_BEDS } from '../../../apps/web/src/interiors/refinedSeatingBeds.ts';
import { LUXURY_COLLECTION } from '../../../apps/web/src/interiors/luxuryCollection.ts';
const base = JSON.parse(await readFile('apps/web/src/fixtures/room-realism-qa.planscape.json','utf8'));
for (const [name, assets, width, depth, positions] of [
  ['beds', REFINED_SEATING_BEDS.filter(asset=>asset.family==='Beds'),6000,6000,[[1500,1500],[4400,1500],[1500,4400],[4400,4400]]],
  ['sofas', REFERENCE_SOFAS,10000,14000,[[2500,2500],[7500,2500],[2500,11500],[7500,11500],[2500,7500],[7500,7500]]],
  ['sleigh', LUXURY_COLLECTION.filter(asset=>asset.kind==='luxury_arch_bed'),6000,6000,[[3000,3000]]],
]) {
  const project=structuredClone(base), plan=project.promotion.candidate;
  const label={beds:'Bed',sofas:'Sofa',sleigh:'Sleigh-bed'}[name];
  plan.building.name=`${label} appearance benchmark (synthetic fixture)`;
  plan.rooms[0].name=`Synthetic ${name} review`;
  plan.rooms[0].polygon=[[0,0],[width,0],[width,depth],[0,depth]];
  for(const [wall,start,end] of [[plan.walls[0],[0,0],[width,0]],[plan.walls[1],[width,0],[width,depth]],[plan.walls[2],[0,depth],[width,depth]],[plan.walls[3],[0,0],[0,depth]]]) {wall.start=start;wall.end=end;}
  project.promotion.manifest.candidateId=`interior-${name}-qa`;
  project.promotion.manifest.promotedAt='2026-10-07T00:00:00Z';
  project.savedAt='2026-10-07T00:00:00Z';
  for(const region of project.wallFinishes.regions)region.uEndMm=region.wallId==='east'?depth:width;
  project.interiors=assets.map((asset,index)=>({id:`furniture-${String(index+1).padStart(3,'0')}`,kind:asset.kind,designId:'ivory-boucle',bounds:{width:asset.width,depth:asset.depth,height:asset.height},position:positions[index],rotationDegrees:0,elevation:0,playerCollision:false}));
  await writeFile(`artifacts/interiors/visual-qa/${name}.planscape.json`,JSON.stringify(project,null,2)+'\n');
}
