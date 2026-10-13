// Authored synthetic QA dimensions; no customer blueprint or baseline fixture is edited.
import { readFile, writeFile } from 'node:fs/promises';
const project = JSON.parse(await readFile('apps/web/src/fixtures/room-realism-qa.planscape.json', 'utf8'));
project.savedAt = '2026-10-07T00:00:00Z';
const plan = project.promotion.candidate;
plan.building.name = 'Fan clearance check (synthetic fixture)';
plan.building.defaultCeilingHeight = 3000;
plan.rooms[0].name = 'Synthetic fan review';
plan.rooms[0].ceilingHeight = 3000;
plan.walls.forEach(wall => { wall.height = 3000; });
project.wallFinishes.regions.forEach(region => { region.vEndMm = Math.min(region.vEndMm, 3000); });
project.promotion.manifest.candidateId = 'fan-clearance-qa';
project.promotion.manifest.promotedAt = project.savedAt;
project.ceilings.features = [
  { id: 'qa-false-ceiling', roomId: 'room_living', featureId: 'atelier-cove', dropMm: 220 },
  { id: 'qa-fandelier', roomId: 'room_living', featureId: 'fandelier', dropMm: 300,
    position: [700, 3000], rotationDegrees: 90, light: { enabled: true, brightnessPercent: 70, temperatureKelvin: 3000 } },
];
await writeFile('artifacts/interiors/fan-clearance-qa/fan-clearance.planscape.json', JSON.stringify(project, null, 2) + '\n');
