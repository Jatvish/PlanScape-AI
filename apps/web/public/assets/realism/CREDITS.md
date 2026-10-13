# Bundled interior assets

## Bathroom collection — 9 October 2026

The 22 `bath_*` glTF/bin packages in `src/interiors/bathroomCollection.ts` are
original PlanScape decorative designs, released as CC0-1.0. Hollow fixtures,
counter aperture, framed glass, furniture casework, flutes, joined hardware,
supported contents, cotton drapes/ribs and open hamper weave are original
geometry authored by the scoped `scripts/build-bathroom-models.mjs` builder.
Existing credited fine_grained_wood, denim_fabric_05, PlanScape brushed-metal and
ambientCG Marble021 maps are reused unchanged; no texture copies/downloads.
Ceramic, sage, paper, glass/mirror and other solid materials are authored here.
The fixtures and mechanisms remain static/decorative. Measured bounds describe
complete meshes, not sourced manufacturer or blueprint specifications. Sources,
license, SHA-256 hashes and package bytes are recorded in `asset-lock.json`.

## Kitchen appliance collection — 8 October 2026

The 22 `kitchen_*` packages listed in `src/interiors/kitchenCollection.ts` are
original PlanScape decorative appliance designs, released as CC0-1.0. Authoring
includes shaped shells, connected controls/handles, hollow containers, true
oven/dishwasher/toaster/dispensing cavities, supported racks and static doors.
Existing credited PlanScape brushed-metal and Poly Haven fine_grained_wood
normal/roughness/colour maps are reused unchanged. No manufacturer mesh,
external download, new texture, paid service or operational simulation is added.
Complete-pose geometry measurements and hashes are recorded in asset-lock.json;
starting mounting heights are editable decorative settings, not installation
specifications. All earlier asset packages remain available and byte-identical.

## Premium dining and bedside tables

Five original PlanScape meshes (CC0): Grigio marble dining, Crema walnut dining,
Atelier glass dining, Nocturne walnut bedside, and Grigio sculpted bedside.
Continuous stone maps reuse locally licensed ambientCG [Marble012](https://ambientcg.com/a/Marble012)
and [Marble021](https://ambientcg.com/a/Marble021), CC0 1.0. Colour maps are resized
to 1K and normal/roughness maps to 512 pixels for this furniture release; hashes
are recorded in `asset-lock.json`. Walnut uses the existing CC0 fine-grained wood
surface credited below. Glass and metal use authored physical materials.
Mesh dimensions are authored design bounds rather than manufacturer specifications.

The Espresso leather lounge recliner is another original PlanScape mesh (CC0)
using the existing Poly Haven `leather_white` maps credited below. Its contoured
upholstery, piping, mechanism and controls are authored geometry; pose is fixed.

The Poly Haven source models, shared textures and HDR are distributed under **CC0 1.0** by
[Poly Haven](https://polyhaven.com/license). Original PlanScape models are credited
separately below and also released under CC0 1.0.
They are stored locally: no third-party asset API is contacted by the running app.
Source authorship and downloaded-file SHA-256 hashes are recorded in `asset-lock.json`.

| Source asset | Creator | In-app item |
| --- | --- | --- |
| [GothicBed_01](https://polyhaven.com/a/GothicBed_01) | Kirill Sannikov | Carved oak & linen bed |
| [sofa_02](https://polyhaven.com/a/sofa_02) | Kirill Sannikov | Tufted leather salon sofa |
| [sofa_03](https://polyhaven.com/a/sofa_03) | Fran Calvente | Heritage jacquard sofa |
| [modern_arm_chair_01](https://polyhaven.com/a/modern_arm_chair_01) | Vibrant Nordic | Sculpted leather lounge chair |
| [modern_coffee_table_01](https://polyhaven.com/a/modern_coffee_table_01) | Amin | Stone & oak inlay table |
| [modern_wooden_cabinet](https://polyhaven.com/a/modern_wooden_cabinet) | Patrik Pangerl | Wave-front timber sideboard |
| [Ottoman_01](https://polyhaven.com/a/Ottoman_01) | Caspian Fortune | Tufted leather ottoman |
| [wicker_basket_01](https://polyhaven.com/a/wicker_basket_01) | Kuutti Siitonen | Handwoven wicker basket |
| [potted_plant_01](https://polyhaven.com/a/potted_plant_01) | Rico Cilliers | Leafy terracotta planter |
| [studio_small_09](https://polyhaven.com/a/studio_small_09) | Poly Haven (see source page) | Material-lighting environment |

Models retain their authored geometry, UVs and 1K PBR texture maps. PlanScape applies
an instance-only orientation, floor anchor and editable bounding-box normalization.
Displayed starting dimensions are measured from model bounds, not verified retail
specifications. No manufacturer affiliation is implied. Licensing record retrieved
30 September 2026.

## Luxury collection additions

Additional source models retain their authored UVs and PBR maps.

| Source asset | Creator | In-app item |
| --- | --- | --- |
| [mid_century_lounge_chair](https://polyhaven.com/a/mid_century_lounge_chair) | Kuutti Siitonen | Walnut swivel lounge chair |
| [ArmChair_01](https://polyhaven.com/a/ArmChair_01) | Kirill Sannikov | Carved linen salon chair |
| [dining_chair_02](https://polyhaven.com/a/dining_chair_02) | James Ray Cock | Tufted leather dining chair |
| [bar_chair_round_01](https://polyhaven.com/a/bar_chair_round_01) | Dairon Sanchez | Turned timber bar chair |
| [modern_coffee_table_02](https://polyhaven.com/a/modern_coffee_table_02) | Amin | Geometric timber glass table |
| [coffee_table_round_01](https://polyhaven.com/a/coffee_table_round_01) | Ulan Cabanilla | Stone-top loop coffee table |
| [round_wooden_table_02](https://polyhaven.com/a/round_wooden_table_02) | Ulan Cabanilla | Panelled pedestal side table |
| [chinese_console_table](https://polyhaven.com/a/chinese_console_table) | Kirill Sannikov | Carved hardwood console |
| [chinese_tea_table](https://polyhaven.com/a/chinese_tea_table) | Kirill Sannikov | Hardwood tea table |
| [chinese_cabinet](https://polyhaven.com/a/chinese_cabinet) | Kirill Sannikov | Hardwood display hutch |
| [chinese_commode](https://polyhaven.com/a/chinese_commode) | Kirill Sannikov | Hardwood drawer chest |
| [ClassicNightstand_01](https://polyhaven.com/a/ClassicNightstand_01) | Kirill Sannikov | Carved bedside cabinet |
| [ornate_mirror_01](https://polyhaven.com/a/ornate_mirror_01) | James Ray Cock | Gilded arched wall mirror |
| [brass_vase_01](https://polyhaven.com/a/brass_vase_01) | Rico Cilliers | Turned brass statement vase |
| [ceramic_vase_03](https://polyhaven.com/a/ceramic_vase_03) | James Ray Cock | Angular ivory ceramic vase |
| [potted_plant_04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock | Sculpted succulent planter |

Shared original-model texture surfaces (all CC0):

- [leather_white](https://polyhaven.com/a/leather_white) — Rob Tuytel.
- [denim_fabric_05](https://polyhaven.com/a/denim_fabric_05) — colormass, Rico Cilliers.
- [fine_grained_wood](https://polyhaven.com/a/fine_grained_wood) — Rob Tuytel.
- [marble_01](https://polyhaven.com/a/marble_01) — Rob Tuytel.

The 48 designs with `planscape:authored/` provenance in the lock have PlanScape-authored
frames/designs, distributed under CC0 1.0. Eight beds additionally retain
folded linen mesh geometry, UVs and texture maps from GothicBed_01 by Kirill Sannikov
(CC0). This derivative provenance is recorded explicitly in the lock and glTF.
Geometry authoring is in
`apps/web/scripts/build-luxury-models.mjs`. They are not manufacturer products
or scans. Their fixed material combinations use the surfaces above and physical
metal, glass and ceramic properties. Authored design labels:

- Cloud upholstered king bed
- Heritage tufted suite bed (source folded linen)
- Walnut panel estate bed (source folded linen)
- Tailored upholstered sleigh bed (source folded linen)
- Carved crown estate bed (source folded linen)
- Cloud island sofa
- Tailored five-seat corner sofa
- Crescent conversation sofa
- Channel leather tuxedo sofa
- Atelier chaise sofa
- Cocoon swivel chair
- Smoked-glass dressing wardrobe
- Reeded oak marble credenza
- Graphite induction range
- Stainless French-door refrigerator
- Bronze espresso station
- Built-in steam microwave
- Stone downdraft cooking island
- Oval stone soaking bath
- Double-basin fluted vanity
- Bronze walk-in shower suite
- Sculpted smart WC
- Monolithic stone washstand
- Tailored suite bench
- Segmented leather pouf
- Bronze marble serving trolley
- Arched bronze dressing mirror
- Sculptural walnut coat tree
- Stone arch table lamp
- Linen lounge L sofa
- Leather club L sofa
- Low-profile modular L sofa
- Linen salon two-seater
- Leather club two-seater
- Linen salon three-seater
- Architectural three-seater
- Ergonomic mesh office chair
- White lacquer study desk

Collection provenance checked 1 October 2026. The lock records exact local files,
byte counts and SHA-256 checksums for both source and original assets.

## Refined sofa and bed release

Only the twelve rejected, recently PlanScape-authored sofas are retired from the
design picker. The fifteen original procedural sofas remain selectable. All
assets and IDs remain available to previously saved projects.
Heritage jacquard sofa and Tufted leather salon sofa are unchanged.

- **Carved linen salon sofa**: [Sofa_01](https://polyhaven.com/a/Sofa_01),
  Kirill Sannikov, CC0 1.0. Geometry, UVs and PBR textures are unchanged.
- **Champagne velvet tailored sofa**: [GlamVelvetSofa](https://github.com/KhronosGroup/glTF-Sample-Assets/blob/f36bfdabd1031c3cf6689a50570b8cdf3678b49c/Models/GlamVelvetSofa/README.md),
  © 2021 Wayfair, LLC; Eric Chadwick for model/material authoring.
  **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**, not CC0.
  Changes: selected the source champagne material instead of navy; removed the
  demo scene light so each placed sofa does not add lighting to the apartment.
  Per-instance orientation/bounds normalization applies as for all furniture.
  Source README and full license are bundled in `GlamVelvetSofa/` and checksummed.
  No manufacturer endorsement or affiliation is implied.
- **Headboard-free Japanese oak platform**, **Headboard-free upholstered storage bed**,
  **Low-headboard walnut slat bed**, **Low-headboard curved upholstered bed**:
  PlanScape frame/trim geometry, CC0; folded linen geometry, UVs and PBR maps
  derived from GothicBed_01 by Kirill Sannikov, CC0. No tall footboards. Both
  headboard-free models contain no headboard geometry. The other two have low
  856 mm / 962 mm overall headboard heights at their default dimensions. Complete
  connected linen components replace the earlier face mask; both pillows are
  resized/lifted symmetrically. Authored woven quilt/runner additions use the
  credited denim_fabric_05 surface. Eight bed derivatives share the cloth repair.

All items use fixed authored finishes; no per-item colour picker is offered.

## Reference-inspired upholstery

- Serene ivory linen L sofa
- Mayfair tailored grey L sofa
- Mayfair tailored grey two-seater
- Mayfair tailored grey three-seater
- Mayfair tailored dark beige L sofa
- Mayfair tailored midnight navy L sofa

Original PlanScape upholstery geometry, CC0 1.0, authored offline in
`build-reference-sofas.mjs`. The two supplied photographs inform shape and
proportion only; no manufacturer identity, retail dimensions, scans, or exact
replica status is claimed. No reference photograph is bundled as a texture.
All three Mayfair pieces share their grey weave, arm/cushion profile and black
timber finish. These models use the credited Poly Haven `denim_fabric_05`
normal/roughness surface with fixed neutral dye colours and fabric sheen.
The dark beige and midnight navy L finishes retain the original grey L mesh,
sharing its local binary while adding their own coherent fixed dye/pillow colours.

## Residential furniture — 8 October 2026

26 original PlanScape furniture designs, `residential_*`, CC0 1.0. Frames,
mechanisms, storage, upholstery, open cane weave and detailed fittings are authored
offline by `build-residential-models.mjs`; measured dimensions are design bounds.
All six beds reuse complete folded linen geometry, original UVs and maps from
[GothicBed_01](https://polyhaven.com/a/GothicBed_01), Kirill Sannikov, CC0 1.0.

Timber surfaces reuse unchanged local 2K ambientCG
[Wood048](https://ambientcg.com/a/Wood048) and
[Wood049](https://ambientcg.com/a/Wood049), CC0 1.0. Their provenance and exact
file hashes remain in `../flooring/asset-lock.json`; new glTF dependencies refer
to those existing files instead of duplicating them. Stone/fabric/leather relief
uses the existing credited marble_01, denim_fabric_05 and leather_white maps.
Original periodic 512 px brushed-metal normal/roughness maps are PlanScape CC0,
reproduced by the generator and locked as `planscape_brushed_metal`.
No manufacturer identity, scanned-product status, photograph-derived dimensions,
photorealistic quality approval or functional mechanism/climbing is claimed.

## Additional Atelier furniture — 8 October 2026

The eight new model packages named in `apps/web/src/interiors/atelierCollection.ts`
are original PlanScape decorative designs, released as CC0-1.0. They retain every
earlier model. Original authored geometry includes curved padded headboards,
surface-fitted seams, bowed drawers, capsule reeding, glass cabinet hardware,
arched panels, supported gallery shelves and closed-bottom hollow ceramics.
The three beds retain five complete connected folded-linen components and their
UVs from [GothicBed_01 by Kirill Sannikov](https://polyhaven.com/a/GothicBed_01),
CC0-1.0. Timber, fabric and leather PBR samples and PlanScape metal maps reuse
the previously bundled materials credited above. Continuous stone maps reuse
the existing [ambientCG Marble021](https://ambientcg.com/a/Marble021) table
surface package, CC0-1.0. Dependencies and package hashes are in asset-lock.json;
no new external download or runtime service is required.

## Additional crafted storage — 8 October 2026

The eight `crafted_*` packages listed in `apps/web/src/interiors/craftedStorage.ts`
are original PlanScape decorative designs released as CC0-1.0. Geometry includes
open lined storage, fitted lid/flap/door hardware, shaped bottles and hollow
stemware, twenty-four separate labelled drawers, interlaced cane doors, leather
trunk straps/guards and four-sided open book storage. Static poses do not imply
functional mechanisms, measured products or installation suitability.
They reuse the previously credited fine_grained_wood, denim_fabric_05,
leather_white and PlanScape brushed-metal samples, plus the existing ambientCG
Marble021 table surface package. All model/package hashes are in asset-lock.json.
No new map download, duplicate texture package or runtime service is introduced;
every earlier model and texture remains unchanged.

## Additional storage collection II — 8 October 2026

The eight `storage2_*` model packages in `apps/web/src/interiors/storageCollectionII.ts`
are original PlanScape decorative designs, released as CC0-1.0. Authored details
include connected library ladder/track, circular shelving, curved cabinet glass,
hooked jewellery, lined tilted hamper, horizontal wine cradles, open cubbies,
four-sided woven baskets and an elliptical fluted drawer cabinet. All mechanisms
and the ladder remain static decorative furniture, not functional installations.
The existing credited fine_grained_wood, denim_fabric_05, leather_white,
PlanScape brushed-metal and ambientCG Marble021 maps are reused unchanged.
Package hashes/provenance are in asset-lock.json. No earlier model is regenerated,
no texture is duplicated and no new external download/service is required.

## Apartment access and seating — 9 October 2026

Seven original PlanScape CC0 designs: `studio_walnut_stair`, `studio_stone_turn_stair`, `studio_spiral_stair`, `studio_glass_lift`, `studio_open_lift`, `studio_l_sofa_left`, `studio_l_sofa_right`. Authored treads, supports, handrails, cabin glazing/hardware and tailored cushions; shared previously credited/locked wood, fabric, brushed-metal and marble maps. No new external asset dependency. Complete static-pose bounds and component metadata are in each glTF; SHA-256 packages are in `asset-lock.json`. Decorative stairs/lifts do not replace structural building stairs or add lift simulation. Runtime bedding contrast derives immutable vertex-colour copies from the existing credited source cloth; it does not alter any earlier asset package.

## Kitchen cabinetry, worktops and sinks — 9 October 2026

Twenty-one separate original PlanScape designs (`cabinet_*`), released CC0-1.0:
shaker/drawer/corner/sink bases; three wall-storage designs; open-door pantry,
oven housing and pull-out larder; waterfall and butcher-block islands; three
separate worktops; three open sinks with fitted mixers; two separate taps.
The sink base has an authored counter opening. Complete static-pose dimensions
include handles/open doors/rails/taps and do not certify retail or installation
specifications. Earlier models and saved kind IDs are retained.

They reuse the existing credited Poly Haven fine_grained_wood normal/roughness/
colour maps, PlanScape brushed-metal maps and ambientCG Marble021 stone maps.
These dependencies remain locked, locally bundled and unchanged; no new texture
download, duplicate map, runtime external service or paid dependency.
Authoring: `apps/web/scripts/build-kitchen-cabinetry.mjs`. Hashes and measured
bounds/components are in the asset lock, glTF extras and geometry audit.

## Dining and lounge collection — 10 October 2026

Sixteen original PlanScape CC0-1.0 models in `diningLoungeCollection.ts`:
eight dining/lounge chairs and counter stool, five dining/coffee tables,
one curved lounge sofa, one walnut/leather daybed and one upholstered ottoman.
They reuse the unchanged credited fine_grained_wood, denim_fabric_05,
leather_white, PlanScape brushed-metal and ambientCG Marble021 surface maps.
No new external download or texture dependency. Complete mesh bounds and
component metadata are in the glTF extras; packages/hashes are in the lock.
Authoring: `apps/web/scripts/build-dining-lounge.mjs`. Static decorative poses.
The accompanying front images are rendered adaptations using these same models,
and all older image sources retain their original credits/licenses (see the
separate catalogue image credits). Earlier model packages remain byte-identical.
