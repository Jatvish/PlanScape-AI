/** Original static furniture. Bounds are measured from the complete authored
 * mesh, not retail specifications or dimensions inferred from a plan. */
export const DINING_LOUNGE_COLLECTION = ([
  { kind: 'dining_wrap_chair', label: 'Arden wrap dining chair', family: 'Chairs', width: 608, depth: 538, height: 810, detail: 'Curved linen bucket, piped seat and splayed walnut legs.' },
  { kind: 'dining_oak_chair', label: 'Mora sculpted oak chair', family: 'Chairs', width: 571, depth: 522, height: 820, detail: 'Bent solid-oak back, exposed joinery and fitted linen seat.' },
  { kind: 'dining_channel_chair', label: 'Noelle channel dining chair', family: 'Chairs', width: 522, depth: 563, height: 892, detail: 'Fluted velvet back, welted seat and connected bronze frame.' },
  { kind: 'dining_cane_chair', label: 'Soren woven dining chair', family: 'Chairs', width: 520, depth: 565, height: 833, detail: 'Open woven-cane back, walnut rails and tailored seat.' },
  { kind: 'dining_counter_stool', label: 'Cleo counter stool', family: 'Chairs', width: 608, depth: 538, height: 1100, detail: 'Curved leather back, padded seat and a joined metal footrest.' },
  { kind: 'lounge_sling_chair', label: 'Noma leather sling chair', family: 'Chairs', width: 744, depth: 836, height: 882, detail: 'Suspended cognac leather, fitted head cushion and tubular frame.' },
  { kind: 'lounge_barrel_chair', label: 'Oriel swivel barrel chair', family: 'Chairs', width: 965, depth: 797, height: 830, detail: 'Sculpted ivory wrap, loose cushion, fitted welt and recessed swivel base.' },
  { kind: 'lounge_wing_chair', label: 'Haven wing lounge chair', family: 'Chairs', width: 917, depth: 794, height: 1119, detail: 'Tall shaped wings, separate head cushion, upholstered arms and walnut feet.' },
  { kind: 'dining_oval_table', label: 'Arden oval walnut dining table', family: 'Tables', width: 2208, depth: 1058, height: 760, detail: 'Bevelled oval top, reeded twin pedestals and connected support rails.' },
  { kind: 'dining_round_table', label: 'Cleo round marble dining table', family: 'Tables', width: 1308, depth: 1308, height: 750, detail: 'Rounded veined stone top and sculpted bronze tulip pedestal.' },
  { kind: 'dining_trestle_table', label: 'Mora oak trestle dining table', family: 'Tables', width: 2100, depth: 1000, height: 760, detail: 'Joined timber top, shaped trestles and pegged through-stretcher.' },
  { kind: 'lounge_nested_tables', label: 'Oriel nested coffee tables', family: 'Tables', width: 1468, depth: 853, height: 410, detail: 'Two overlapping, independently supported stone and walnut tables.' },
  { kind: 'lounge_travertine_table', label: 'Haven sculpted stone coffee table', family: 'Tables', width: 1208, depth: 749, height: 380, detail: 'Organic bevelled stone top and three fitted curved slab supports.' },
  { kind: 'lounge_cloud_sofa', label: 'Oriel curved lounge sofa', family: 'Sofas', width: 2430, depth: 885, height: 859, detail: 'Continuous curved upholstered shell, three sculpted seats and loose back cushions.' },
  { kind: 'lounge_daybed', label: 'Noma walnut lounge daybed', family: 'Sofas', width: 2055, depth: 790, height: 738, detail: 'Exposed walnut frame, sculpted leather mattress, bolster and attached slings.' },
  { kind: 'lounge_ottoman', label: 'Haven upholstered ottoman', family: 'Miscellaneous', width: 800, depth: 650, height: 449, detail: 'Crowned cushion, fitted welt, fabric skirt and recessed walnut plinth.' },
] as const).map(asset => ({ ...asset, assetId: asset.kind, category: 'furniture' as const, provider: 'authored' as const, yaw: 0 }));
