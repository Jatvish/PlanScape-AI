// Authored QA room; dimensions are not extracted blueprint measurements.
import { readFile, writeFile } from 'node:fs/promises';
const project = JSON.parse(await readFile('apps/web/src/fixtures/room-realism-qa.planscape.json', 'utf8'));
project.savedAt = '2026-10-07T00:00:00Z';
project.promotion.candidate.building.name = 'Door appearance check (synthetic fixture)';
project.promotion.candidate.rooms[0].name = 'Synthetic door review';
project.promotion.manifest.candidateId = 'door-appearance-qa';
project.promotion.manifest.promotedAt = project.savedAt;
project.promotion.candidate.doors = ['north', 'east', 'south', 'west'].map((wallId, index) => ({
  id: `door_${wallId}`, code: index === 0 ? 'MDG' : `D${index}`, wallId,
  offset: 1800, width: 900, height: 2100, sillHeight: 0,
}));
project.promotion.candidate.windows = project.promotion.candidate.windows.filter(window => window.wallId === 'north');
project.interiors = [];
project.scenePresentation.doorsOpen = false;
project.doorDesigns.assignments = ['walnut-panel', 'oak-slat', 'charcoal-modern', 'ivory-lacquer'].map((designId, index) => ({
  doorId: project.promotion.candidate.doors[index].id, designId,
}));
project.doorOpeningEdits = { assignments: [] };
await writeFile('artifacts/interiors/door-qa/doors.planscape.json', JSON.stringify(project, null, 2) + '\n');
