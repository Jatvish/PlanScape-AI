# Public source plans

Retrieved 6 October 2026 from the USDA National Agricultural Library. These are full, unchanged source PDFs, not newly authored or synthetic floor plans. NAL's item records identify both works as public domain. They are archived historic examples used only for evaluation; their construction recommendations are not product design guidance.

| Local PDF | Source record / rights | Original PDF | SHA-256 |
|---|---|---|---|
| `usda-7137.pdf` | [Farm Cottage, plan 7137 (July 1959)](https://www.nal.usda.gov/exhibits/ipd/ruralusa/items/show/52) | [NAL original](https://www.nal.usda.gov/exhibits/ipd/ruralusa/files/original/1fd9f0975f07237be6cbcd5108214bae.pdf) | `722f2e0e1563936c856d07115a49bc3830b56d0a2c7473de54babd88e95356c1` |
| `usda-7213.pdf` | [Two-Bedroom Farmhouse, plan 7213 (December 1978)](https://www.nal.usda.gov/exhibits/ipd/ruralusa/items/show/50) | [NAL original](https://www.nal.usda.gov/exhibits/ipd/ruralusa/files/original/29074b7f7812efe19e69bee63bfb7e2f.pdf) | `0870bf25e63e20a224320347498d0356976e620ba0a30a93bb73aeb98712793d` |

Each PDF has six pages including archival wrapper/blank pages. Its floor-plan illustration is on **PDF page 3, zero-based index 2**. Source measurements were visually checked on that complete page. Existing embedded text extraction omits many plan labels; it is not used as a complete room/opening inventory.

## Accepted measurement scope

All expected values below are conversions of explicit printed lengths using exactly `1 ft = 304.8 mm`. They do not establish interior footprints or wall centrelines.

| Plan | Printed measurement | Canonical mm | Meaning |
|---|---|---:|---|
| 7137 | 26′-0″ | 7924.8 | Overall exterior width |
| 7137 | 18′-0″ | 5486.4 | Overall exterior depth |
| 7137 | 8′-0″ × 14′-0″ | 2438.4 × 4267.2 | WORKPORCH printed pair; axis orientation unconfirmed |
| 7137 | 6′-0″ × 21′-6″ | 1828.8 × 6553.2 | PORCH printed pair; axis orientation unconfirmed |
| 7213 | 41′-3″ | 12573 | Overall exterior width |
| 7213 | 23′-11″ | 7289.8 | Overall exterior depth |

Nine space labels are recorded for 7137; seven have no printed dimension pair. Eleven labels are recorded for 7213, including two distinct unnumbered BEDROOM labels; all have unknown room dimensions. Kitchen/living/dining/sleeping area labels in the open-plan cottage do not prove separate enclosed rooms. Labels and repeated-label counts do not establish instance locations.

Only one clear anonymous front-entry door symbol is recorded per plan. Other visible door/window symbols are not surveyed or claimed absent. No code schedule or complete adjacency inventory is supplied, so those category metrics are unscored. Room boundaries/origin/orientation, aperture offsets/widths/heights/sills, wall thickness/height, exterior-edge classification and architectural floor coverage remain unknown.

The canonical observations under `apps/api/app/fixtures/recorded_plans/` are explicitly **manual-source-transcription**, supplied through the existing `manual_json` evidence contract. They declare the exact source SHA-256 and case ID. Expected facts are separately stored under `apps/api/app/benchmarks/public/`, and neither file supplies reconstruction overrides. The captures and facts share visual transcription; agreement between them checks contract/math behavior, not live model extraction accuracy. No detector/OCR/paid provider call was performed.

Preserve original PDF bytes and hashes. Replacing a source requires a new visual audit and corresponding facts/capture review, not simply updating its hash. See [the evaluation workflow](../../REAL_PLAN_EVALUATION.md) and the catalog for commands and limits.

## Dedicated schedule source — Missouri S&T, 2017

Retrieved 6 October 2026 from [DOE's current team deliverables archive](https://www.energy.gov/cmei/buildings/buildingsnext/buildingsnext-deliverables): [original Missouri construction drawings](https://www1.eere.energy.gov/buildingsNEXT/files/2017/assets/pdfs/missouri-drawings.pdf). The legacy solardecathlon.gov URL now redirects to a landing page and is not the downloaded source.

Full unchanged PDF: `missouri-2017.pdf`, 83 pages, SHA-256 `8efae1358cebbb05819682dcdc1c974dcb02f93ae1fe0da9e39e4fde2fe52034`. The reviewed A-101/A-601/A-602 title blocks state **NONE: PROJECT IS PUBLIC DOMAIN**.

Plan: PDF page 29 / A-101 (index 28). Door schedule: page 43 / A-601 (index 42). Window schedule: page 44 / A-602 (index 43). Seven manually transcribed rows and separately reviewed mm conversions are in `apps/web/src/reconstruction/fixtures/missouri-2017-schedules.json`. Printed WIDTH/HEIGHT, diagram outer dimensions and some product SIZE values differ; structural aperture meanings and plan-instance links remain unaccepted. Door sill values remain unknown.

This is an offline schedule-review fixture, not an additional reconstruction CLI case, provider capture or proof of automated accuracy. No surveyed walls, offsets or opening inventory is supplied. See [the schedule workflow and limitations](../../OPENING_SCHEDULE_REVIEW.md).
