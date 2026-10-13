"""Subset a licensed local Quaternius GLB to the three walkthrough clips.

Usage: python scripts/prepare-walkthrough-avatar.py PATH/UAL1_Standard.glb
No network request or modification of existing furniture packages.
"""
import hashlib
import json
import pathlib
import struct
import sys

source = pathlib.Path(sys.argv[1])
data = source.read_bytes()
expected_source = '69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997'
if hashlib.sha256(data).hexdigest() != expected_source:
    raise ValueError('Source differs from the reviewed CC0 package. Review rig, bounds, clips and rights before updating this importer.')
json_size = struct.unpack_from('<I', data, 12)[0]
doc = json.loads(data[20:20 + json_size])
binary = data[28 + json_size:]
clips = {'Idle_Loop': 'Idle', 'Walk_Loop': 'Walk', 'Sprint_Loop': 'Run'}
doc['animations'] = [clip for clip in doc['animations'] if clip['name'] in clips]
assert len(doc['animations']) == 3
for clip in doc['animations']:
    clip['name'] = clips[clip['name']]
used = set()
for mesh in doc['meshes']:
    for primitive in mesh['primitives']:
        used.update(primitive['attributes'].values())
        used.add(primitive['indices'])
for skin in doc['skins']:
    used.add(skin['inverseBindMatrices'])
for clip in doc['animations']:
    for sampler in clip['samplers']:
        used.update([sampler['input'], sampler['output']])
accessors = sorted(used)
accessor_map = {old: new for new, old in enumerate(accessors)}
views = sorted({doc['accessors'][i]['bufferView'] for i in accessors})
view_map = {old: new for new, old in enumerate(views)}
chunks = bytearray()
new_views = []
for index in views:
    view = doc['bufferViews'][index].copy()
    offset = view.get('byteOffset', 0)
    view['byteOffset'] = len(chunks)
    chunks.extend(binary[offset:offset + view['byteLength']])
    chunks.extend(b'\0' * (-len(chunks) % 4))
    new_views.append(view)
doc['bufferViews'] = new_views
doc['accessors'] = [doc['accessors'][i] for i in accessors]
for accessor in doc['accessors']:
    accessor['bufferView'] = view_map[accessor['bufferView']]
for mesh in doc['meshes']:
    for primitive in mesh['primitives']:
        primitive['attributes'] = {key: accessor_map[value] for key, value in primitive['attributes'].items()}
        primitive['indices'] = accessor_map[primitive['indices']]
for skin in doc['skins']:
    skin['inverseBindMatrices'] = accessor_map[skin['inverseBindMatrices']]
for clip in doc['animations']:
    for sampler in clip['samplers']:
        for key in ['input', 'output']:
            sampler[key] = accessor_map[sampler[key]]
# A neutral architectural human figure; original mesh, rig and motion retained.
for material, colour in zip(doc['materials'], [[0.48, 0.55, 0.50, 1], [0.045, 0.06, 0.055, 1]], strict=True):
    material['pbrMetallicRoughness']['baseColorFactor'] = colour
    material['pbrMetallicRoughness']['roughnessFactor'] = 0.78
doc['buffers'] = [{'byteLength': len(chunks)}]
doc['asset']['extras'] = {'source': 'https://quaternius.com/packs/universalanimationlibrary.html', 'license': 'CC0-1.0', 'changes': 'Idle/Walk/Run subset, neutral colours, unused binary views removed'}
json_bytes = json.dumps(doc, separators=(',', ':')).encode()
json_bytes += b' ' * (-len(json_bytes) % 4)
out = struct.pack('<4sII', b'glTF', 2, 28 + len(json_bytes) + len(chunks)) + struct.pack('<I4s', len(json_bytes), b'JSON') + json_bytes + struct.pack('<I4s', len(chunks), b'BIN\0') + chunks
target = pathlib.Path(__file__).resolve().parents[1] / 'apps/web/public/assets/walkthrough'
target.mkdir(parents=True, exist_ok=True)
(target / 'person.glb').write_bytes(out)
report = {'sourceFileSha256': hashlib.sha256(data).hexdigest(), 'file': 'person.glb', 'bytes': len(out), 'sha256': hashlib.sha256(out).hexdigest(), 'clips': list(clips.values()), 'standingMinY': 0.0004614409990608692, 'standingHeight': 1.8287165346555412, 'triangles': 13744, 'license': 'CC0-1.0', 'source': doc['asset']['extras']['source']}
(target / 'asset-lock.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf8')
print(json.dumps(report))
