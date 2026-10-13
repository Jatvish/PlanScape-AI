"""Build the clothed walkthrough human from reviewed CC0 Quaternius sources.

Usage: python scripts/prepare-human-avatar.py BASE_PACK_ROOT UAL1_Standard.glb
Requires numpy/Pillow. No network, Blender, credentials or paid assets. Existing
mannequin/furniture packages are retained. Source hashes fail closed on changes.
"""
from __future__ import annotations

import copy
import hashlib
import io
import json
from pathlib import Path
import struct
import sys

import numpy as np
from PIL import Image

BASE_HASH = 'e7fcea214ecf8855afbf910b50de6f9c7d1decfb71ca28bad8a4481452dafeb4'
BASE_BIN_HASH = '459003f9745853ae562a85506a2b94dd56515c1f37728f9fa3d2ce1a3e4cd92f'
HAIR_HASH = 'fe0f354d7f95d83d38e15c60794dcc063fa4d60550706f3d7ba51491cdc07c56'
ANIMATION_HASH = '69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997'
COMPONENTS = {5121: np.dtype('u1'), 5123: np.dtype('<u2'), 5125: np.dtype('<u4'), 5126: np.dtype('<f4')}
WIDTHS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
sources: dict[str, str] = {}


def read_source(path: Path, expected: str | None = None) -> bytes:
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if expected and digest != expected:
        raise ValueError(f'Unreviewed source: {path.name}; review bounds, rig and rights before changing hashes.')
    sources[path.name] = digest
    return data


def read_gltf(path: Path, expected: str):
    doc = json.loads(read_source(path, expected))
    binary = read_source(path.parent / doc['buffers'][0]['uri'], BASE_BIN_HASH if path.name.startswith('Superhero') else None)
    return doc, binary


def accessor(doc, binary, index):
    item = doc['accessors'][index]
    view = doc['bufferViews'][item['bufferView']]
    dtype = COMPONENTS[item['componentType']]
    width = WIDTHS[item['type']]
    offset = view.get('byteOffset', 0) + item.get('byteOffset', 0)
    stride = view.get('byteStride', width * dtype.itemsize)
    return np.ndarray((item['count'], width), dtype=dtype, buffer=binary,
                      offset=offset, strides=(stride, dtype.itemsize)).copy()


pack = Path(sys.argv[1])
base_path = next(pack.rglob('Superhero_Male_FullBody.gltf'))
hair_path = next(path for path in pack.rglob('Hair_SimpleParted.gltf') if 'Rigged to Head Bone' in str(path))
base, base_binary = read_gltf(base_path, BASE_HASH)
hair, hair_binary = read_gltf(hair_path, HAIR_HASH)
animation_bytes = read_source(Path(sys.argv[2]), ANIMATION_HASH)
json_size = struct.unpack_from('<I', animation_bytes, 12)[0]
animation = json.loads(animation_bytes[20:20 + json_size])
animation_binary = animation_bytes[28 + json_size:]

doc = {'asset': {'version': '2.0', 'generator': 'PlanScape deterministic human package'},
       'scene': 0, 'scenes': copy.deepcopy(base['scenes']), 'nodes': copy.deepcopy(base['nodes']),
       'skins': copy.deepcopy(base['skins']), 'meshes': [], 'materials': [], 'accessors': [],
       'bufferViews': [], 'images': [], 'textures': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
       'animations': []}
chunks = bytearray()


def append_bytes(data):
    chunks.extend(b'\0' * (-len(chunks) % 4))
    index = len(doc['bufferViews'])
    doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(chunks), 'byteLength': len(data)})
    chunks.extend(data)
    return index


def append_array(values, kind, component=5126):
    values = np.asarray(values, dtype=COMPONENTS[component]).reshape(-1, WIDTHS[kind])
    item = {'bufferView': append_bytes(values.tobytes()), 'componentType': component, 'count': len(values), 'type': kind}
    if component == 5126 and kind != 'MAT4':
        item['min'] = values.min(axis=0).tolist()
        item['max'] = values.max(axis=0).tolist()
    doc['accessors'].append(item)
    return len(doc['accessors']) - 1


def texture(path, size):
    data = read_source(path)
    image = Image.open(io.BytesIO(data)).convert('RGB')
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    output = io.BytesIO()
    image.save(output, format='PNG', optimize=True)
    return embedded_texture(output.getvalue(), path.stem)


def embedded_texture(data, name):
    doc['images'].append({'name': name, 'mimeType': 'image/png', 'bufferView': append_bytes(data)})
    doc['textures'].append({'source': len(doc['images']) - 1, 'sampler': 0})
    return len(doc['textures']) - 1


def add_material(name, color, roughness, image=None, normal=None):
    material = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': color, 'metallicFactor': 0, 'roughnessFactor': roughness}}
    if image is not None:
        material['pbrMetallicRoughness']['baseColorTexture'] = {'index': image}
    if normal is not None:
        material['normalTexture'] = {'index': normal, 'scale': 0.45}
    doc['materials'].append(material)
    return len(doc['materials']) - 1


skin_color = texture(base_path.parent / 'T_Superhero_Male_Dark.png', 1024)
skin_normal = texture(base_path.parent / 'T_Superhero_Male_Normal.png', 1024)
hair_color = texture(base_path.parent / 'T_Hair_1_BaseColor.png', 512)
hair_normal = texture(base_path.parent / 'T_Hair_1_Normal.png', 512)
eye_color = texture(base_path.parent / 'T_Eye_Brown.png', 256)
skin_material = add_material('Human skin / face', [1, 1, 1, 1], 0.7, skin_color, skin_normal)
hair_material = add_material('Dark brown hair / eyebrows', [0.32, 0.21, 0.15, 1], 0.83, hair_color, hair_normal)
eye_material = add_material('Brown eyes', [1, 1, 1, 1], 0.3, eye_color)
shirt_material = add_material('Slate blue cotton T-shirt', [0.065, 0.16, 0.24, 1], 0.92)
jeans_material = add_material('Indigo denim trousers', [0.026, 0.05, 0.09, 1], 0.94)
shoe_material = add_material('Graphite trainers', [0.034, 0.039, 0.047, 1], 0.86)
sole_material = add_material('Warm grey trainer soles', [0.48, 0.49, 0.46, 1], 0.91)

doc['skins'][0]['inverseBindMatrices'] = append_array(accessor(base, base_binary, base['skins'][0]['inverseBindMatrices']), 'MAT4')


def primitive_from_source(source, binary, primitive, material, joints_map=None):
    attributes = {}
    for name in ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']:
        original = primitive['attributes'][name]
        data = accessor(source, binary, original)
        if name == 'JOINTS_0' and joints_map is not None:
            data = np.asarray(joints_map)[data]
        attributes[name] = append_array(data, source['accessors'][original]['type'], 5123 if name == 'JOINTS_0' else 5126)
    return {'attributes': attributes, 'indices': append_array(accessor(source, binary, primitive['indices']), 'SCALAR', 5125), 'material': material}


for mesh, material in zip(base['meshes'], [hair_material, eye_material, skin_material], strict=True):
    doc['meshes'].append({'name': mesh['name'], 'primitives': [primitive_from_source(base, base_binary, mesh['primitives'][0], material)]})

body = base['meshes'][2]['primitives'][0]
positions = accessor(base, base_binary, body['attributes']['POSITION']).astype(float)
normals = accessor(base, base_binary, body['attributes']['NORMAL']).astype(float)
uvs = accessor(base, base_binary, body['attributes']['TEXCOORD_0']).astype(float)
joints = accessor(base, base_binary, body['attributes']['JOINTS_0'])
weights = accessor(base, base_binary, body['attributes']['WEIGHTS_0']).astype(float)
triangles = accessor(base, base_binary, body['indices']).reshape(-1, 3)

# Smooth a fitted garment's surface across UV seams, easing the pronounced base
# muscles without changing the skin, skeleton, standing height or source model.
welded = np.unique(np.round(positions, 6), axis=0, return_inverse=True)[1]
neighbours = [set() for _ in range(int(welded.max()) + 1)]
for triangle in triangles:
    a, b, c = welded[triangle]
    neighbours[a].update([b, c]); neighbours[b].update([a, c]); neighbours[c].update([a, b])
smooth = np.zeros((len(neighbours), 3))
for i in range(len(neighbours)):
    smooth[i] = positions[welded == i].mean(axis=0)
for _ in range(4):
    averaged = np.array([smooth[list(items)].mean(axis=0) if items else smooth[i] for i, items in enumerate(neighbours)])
    smooth = smooth * 0.65 + averaged * 0.35
cloth_positions = smooth[welded]


def interpolate_vertex(a, b, t):
    influences = {}
    for vertex, fraction in [(a, 1 - t), (b, t)]:
        for joint, weight in zip(vertex[3], vertex[4], strict=True):
            influences[int(joint)] = influences.get(int(joint), 0) + weight * fraction
    selected = sorted(influences.items(), key=lambda item: (-item[1], item[0]))[:4]
    total = sum(weight for _, weight in selected)
    selected += [(0, 0)] * (4 - len(selected))
    return (a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t,
            a[2] * (1 - t) + b[2] * t,
            np.array([joint for joint, _ in selected]), np.array([weight / total for _, weight in selected]))


def clip_polygon(polygon, distance):
    output = []
    for a, b in zip(polygon, polygon[1:] + polygon[:1], strict=True):
        da, db = distance(a[0]), distance(b[0])
        if da >= 0:
            output.append(a)
        if (da >= 0) != (db >= 0):
            output.append(interpolate_vertex(a, b, da / (da - db)))
    return output


def hide_covered_skin():
    """Trim skin underneath clothing, including interpolated cuff/neck borders.

    Keeping the naked base under a smoothed garment caused small skin fragments
    to appear at the inner thigh during long strides. Trim only covered regions;
    face, neck, forearms and hands retain their original textured surface.
    """
    vertices, indices, lookup = [], [], {}
    for triangle in triangles:
        polygon = [(positions[i], normals[i], uvs[i], joints[i], weights[i]) for i in triangle]
        polygon = clip_polygon(polygon, lambda p: p[1] - 1.02)
        pieces = []
        for plane in [lambda p: 1.54 - p[1], lambda p: 0.44 - abs(p[0])]:
            if not polygon:
                break
            outside = clip_polygon(polygon, lambda p, plane=plane: -plane(p))
            if outside:
                pieces.append(outside)
            polygon = clip_polygon(polygon, plane)
        for piece in pieces:
            local = []
            for vertex in piece:
                key = tuple(np.round(np.concatenate(vertex), 6))
                if key not in lookup:
                    lookup[key] = len(vertices)
                    vertices.append(vertex)
                local.append(lookup[key])
            for i in range(1, len(piece) - 1):
                indices.extend([local[0], local[i], local[i + 1]])
    attributes = {}
    for column, attribute, kind in [(0, 'POSITION', 'VEC3'), (1, 'NORMAL', 'VEC3'), (2, 'TEXCOORD_0', 'VEC2'), (3, 'JOINTS_0', 'VEC4'), (4, 'WEIGHTS_0', 'VEC4')]:
        attributes[attribute] = append_array([vertex[column] for vertex in vertices], kind, 5123 if attribute == 'JOINTS_0' else 5126)
    doc['meshes'][2] = {'name': 'Visible human skin', 'primitives': [{'attributes': attributes,
        'indices': append_array(indices, 'SCALAR', 5125), 'material': skin_material}]}


hide_covered_skin()


def garment(name, material, planes, padding):
    vertices, indices, lookup = [], [], {}
    for triangle in triangles:
        polygon = [(cloth_positions[i], normals[i], uvs[i], joints[i], weights[i]) for i in triangle]
        for plane in planes:
            polygon = clip_polygon(polygon, plane)
            if not polygon:
                break
        local = []
        for position, normal, uv, joint, weight in polygon:
            position = position + normal * padding
            key = tuple(np.round(np.concatenate([position, uv, joint, weight]), 6))
            if key not in lookup:
                lookup[key] = len(vertices)
                vertices.append((position, normal, uv, joint, weight))
            local.append(lookup[key])
        for i in range(1, len(local) - 1):
            indices.extend([local[0], local[i], local[i + 1]])
    pos = np.array([item[0] for item in vertices])
    # Garments use their own smooth surface normals, rather than carrying the
    # unclothed body's pronounced pectoral/abdominal shading through the fabric.
    _, weld = np.unique(np.round(pos, 6), axis=0, return_inverse=True)
    faces = np.asarray(indices).reshape(-1, 3)
    face_normals = np.cross(pos[faces[:, 1]] - pos[faces[:, 0]], pos[faces[:, 2]] - pos[faces[:, 0]])
    sums = np.zeros((int(weld.max()) + 1, 3))
    for corner in range(3):
        np.add.at(sums, weld[faces[:, corner]], face_normals)
    sums /= np.maximum(1e-10, np.linalg.norm(sums, axis=1))[:, None]
    vertices = [(point, sums[weld[i]], uv, joint, weight) for i, (point, _, uv, joint, weight) in enumerate(vertices)]
    # Real folded edges: close exposed collar, cuffs, waist and ankles with a
    # narrow strip back toward the body; no disconnected line/piping overlays.
    edges = {}
    for a, b, c in np.asarray(indices).reshape(-1, 3):
        for edge in [(a, b), (b, c), (c, a)]:
            key = tuple(sorted(edge))
            edges.setdefault(key, []).append(edge)
    for occurrences in edges.values():
        if len(occurrences) != 1:
            continue
        a, b = occurrences[0]
        # UV-seam duplicates are already on the same geometric surface. Thin
        # returns there remain flush; border strips stay attached to the skin.
        inner = []
        for index in [a, b]:
            point, normal, uv, joint, weight = vertices[index]
            inner.append(len(vertices))
            vertices.append((point - normal * padding * 0.85, normal, uv, joint, weight))
        indices.extend([a, inner[0], b, b, inner[0], inner[1]])
    attributes = {}
    for column, attribute, kind in [(0, 'POSITION', 'VEC3'), (1, 'NORMAL', 'VEC3'), (2, 'TEXCOORD_0', 'VEC2'), (3, 'JOINTS_0', 'VEC4'), (4, 'WEIGHTS_0', 'VEC4')]:
        attributes[attribute] = append_array([vertex[column] for vertex in vertices], kind, 5123 if attribute == 'JOINTS_0' else 5126)
    mesh = len(doc['meshes'])
    doc['meshes'].append({'name': name, 'primitives': [{'attributes': attributes, 'indices': append_array(indices, 'SCALAR', 5125), 'material': material}]})
    node = len(doc['nodes'])
    doc['nodes'].append({'name': name, 'mesh': mesh, 'skin': 0})
    doc['nodes'][68]['children'].append(node)
    return pos, np.array([vertex[3] for vertex in vertices[:len(pos)]]), np.array([vertex[4] for vertex in vertices[:len(pos)]])


garment('Fitted cotton shirt', shirt_material,
        [lambda p: p[1] - 1.005, lambda p: 1.545 - p[1], lambda p: 0.445 - abs(p[0])], 0.013)
garment('Straight denim trousers', jeans_material,
        [lambda p: 1.035 - p[1], lambda p: p[1] - 0.075], 0.014)
garment('Trainer uppers', shoe_material, [lambda p: 0.1 - p[1]], 0.012)
sole_points, sole_joints, sole_weights = garment('Trainer soles', sole_material, [lambda p: 0.022 - p[1]], 0.014)

joint_by_name = {base['nodes'][node]['name']: index for index, node in enumerate(base['skins'][0]['joints'])}
hair_map = [joint_by_name[hair['nodes'][node]['name']] for node in hair['skins'][0]['joints']]
hair_mesh = len(doc['meshes'])
doc['meshes'].append({'name': 'Parted human hairstyle', 'primitives': [primitive_from_source(hair, hair_binary, hair['meshes'][0]['primitives'][0], hair_material, hair_map)]})
hair_node = len(doc['nodes'])
doc['nodes'].append({'name': 'Parted hair', 'mesh': hair_mesh, 'skin': 0})
doc['nodes'][68]['children'].append(hair_node)


def multiply_quaternion(a, b):
    x, y, z, w = a; X, Y, Z, W = b
    return np.array([w*X + x*W + y*Z - z*Y, w*Y - x*Z + y*W + z*X,
                     w*Z + x*Y - y*X + z*W, w*W - x*X - y*Y - z*Z])


def inverse_quaternion(q):
    return q * [-1, -1, -1, 1] / np.dot(q, q)


def transform_matrix(q, translation, scale):
    x, y, z, w = q
    matrix = np.eye(4)
    matrix[:3, :3] = np.array([
        [1 - 2*(y*y + z*z), 2*(x*y - z*w), 2*(x*z + y*w)],
        [2*(x*y + z*w), 1 - 2*(x*x + z*z), 2*(y*z - x*w)],
        [2*(x*z - y*w), 2*(y*z + x*w), 1 - 2*(x*x + y*y)]]) @ np.diag(scale)
    matrix[:3, 3] = translation
    return matrix


def sample_rotation(times, values, time):
    index = min(len(times) - 2, max(0, int(np.searchsorted(times, time, side='right')) - 1))
    a, b = values[index], values[index + 1]
    t = np.clip((time - times[index]) / max(1e-8, times[index + 1] - times[index]), 0, 1)
    dot = np.dot(a, b)
    if dot < 0:
        b = -b; dot = -dot
    if dot > 0.9995:
        q = a * (1 - t) + b * t
    else:
        angle = np.arccos(np.clip(dot, -1, 1))
        q = (a * np.sin((1 - t) * angle) + b * np.sin(t * angle)) / np.sin(angle)
    return q / np.linalg.norm(q)


bone_nodes = set(base['skins'][0]['joints'])
parents = {child: parent for parent, node in enumerate(base['nodes']) for child in node.get('children', [])}
source_by_name = {node['name']: i for i, node in enumerate(animation['nodes'])}


def bone_order(node=64):
    return [node] + [descendant for child in base['nodes'][node].get('children', []) for descendant in bone_order(child)]


order = bone_order()
base_world, source_world = {}, {}
for node in order:
    parent = parents.get(node)
    base_rotation = np.array(base['nodes'][node].get('rotation', [0, 0, 0, 1]))
    source_rotation = np.array(animation['nodes'][source_by_name[base['nodes'][node]['name']]].get('rotation', [0, 0, 0, 1]))
    base_world[node] = multiply_quaternion(base_world.get(parent, [0, 0, 0, 1]), base_rotation)
    source_world[node] = multiply_quaternion(source_world.get(parent, [0, 0, 0, 1]), source_rotation)

clip_names = {'Idle_Loop': 'Idle', 'Walk_Loop': 'Walk', 'Sprint_Loop': 'Run'}
for original in animation['animations']:
    if original['name'] not in clip_names:
        continue
    channels = {}
    for channel in original['channels']:
        sampler = original['samplers'][channel['sampler']]
        channels[(animation['nodes'][channel['target']['node']]['name'], channel['target']['path'])] = (
            accessor(animation, animation_binary, sampler['input']).ravel(),
            accessor(animation, animation_binary, sampler['output']))
    duration = max(times[-1] for times, _ in channels.values())
    times = np.linspace(0, duration, int(round(duration * 60)) + 1)
    output_rotations = {node: [] for node in order}
    for time in times:
        source_pose, target_pose = {}, {}
        for node in order:
            name = base['nodes'][node]['name']
            rest = animation['nodes'][source_by_name[name]].get('rotation', [0, 0, 0, 1])
            local = sample_rotation(*channels[(name, 'rotation')], time) if (name, 'rotation') in channels else rest
            parent = parents.get(node)
            source_pose[node] = multiply_quaternion(source_pose.get(parent, [0, 0, 0, 1]), local)
            target_pose[node] = multiply_quaternion(multiply_quaternion(source_pose[node], inverse_quaternion(source_world[node])), base_world[node])
            target_local = multiply_quaternion(inverse_quaternion(target_pose.get(parent, np.array([0, 0, 0, 1]))), target_pose[node])
            target_local /= np.linalg.norm(target_local)
            output_rotations[node].append(target_local)
    clip = {'name': clip_names[original['name']], 'samplers': [], 'channels': []}
    time_accessor = append_array(times, 'SCALAR')
    for node, values in output_rotations.items():
        clip['channels'].append({'sampler': len(clip['samplers']), 'target': {'node': node, 'path': 'rotation'}})
        clip['samplers'].append({'input': time_accessor, 'output': append_array(values, 'VEC4'), 'interpolation': 'LINEAR'})
    # Keep bone lengths fixed. Only pelvis translation carries the original
    # in-place vertical gait; its rest offset is adapted to this human's hips.
    source_rest = np.array(animation['nodes'][source_by_name['pelvis']]['translation'])
    target_rest = np.array(base['nodes'][63]['translation'])
    src_times, src_values = channels[('pelvis', 'translation')]
    values = np.array([np.array([np.interp(time, src_times, src_values[:, axis]) for axis in range(3)]) for time in times])
    values = target_rest + (values - source_rest) * (target_rest[2] / source_rest[2])
    if clip['name'] != 'Run':
        # Adapt planted feet to the new limb lengths and thick trainer soles.
        # Retain sprint's intentional airborne phase. Correction is baked into
        # the pelvis track, never a runtime teleport or change to the collider.
        inverse_binds = accessor(base, base_binary, base['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
        points = np.column_stack([sole_points, np.ones(len(sole_points))])
        for frame in range(len(times)):
            matrices = {}
            for node in order:
                translation = values[frame] if node == 63 else base['nodes'][node].get('translation', [0, 0, 0])
                local = transform_matrix(output_rotations[node][frame], translation, base['nodes'][node].get('scale', [1, 1, 1]))
                matrices[node] = matrices.get(parents.get(node), np.eye(4)) @ local
            skin_matrices = np.array([matrices[node] @ inverse_binds[i] for i, node in enumerate(base['skins'][0]['joints'])])
            deformed = np.zeros((len(points), 4))
            for influence in range(4):
                transformed = np.einsum('nij,nj->ni', skin_matrices[sole_joints[:, influence]], points)
                deformed += transformed * sole_weights[:, influence, None]
            correction = sole_points[:, 1].min() - deformed[:, 1].min()
            if abs(correction) > 0.15:
                raise ValueError('Retargeted foot correction exceeds the reviewed gait range.')
            values[frame, 2] += correction
    clip['channels'].append({'sampler': len(clip['samplers']), 'target': {'node': 63, 'path': 'translation'}})
    clip['samplers'].append({'input': time_accessor, 'output': append_array(values, 'VEC3'), 'interpolation': 'LINEAR'})
    doc['animations'].append(clip)

min_y = min(doc['accessors'][p['attributes']['POSITION']]['min'][1] for mesh in doc['meshes'] for p in mesh['primitives'])
max_y = max(doc['accessors'][p['attributes']['POSITION']]['max'][1] for mesh in doc['meshes'] for p in mesh['primitives'])
doc['asset']['extras'] = {'license': 'CC0-1.0', 'creator': 'Quaternius; animations by Gonzalo Furnier',
    'source': 'https://quaternius.com/packs/universalbasecharacters.html',
    'animationSource': 'https://quaternius.com/packs/universalanimationlibrary.html',
    'changes': 'Original fitted clothing / trainers, local reduced textures, head-rigged hair, rest-pose retargeted in-place Idle/Walk/Run'}
# Remove the full source body's unused views after trimming covered skin.
used = {skin['inverseBindMatrices'] for skin in doc['skins']}
for mesh in doc['meshes']:
    for primitive in mesh['primitives']:
        used.update(primitive['attributes'].values()); used.add(primitive['indices'])
for clip in doc['animations']:
    for sampler in clip['samplers']:
        used.update([sampler['input'], sampler['output']])
accessor_order = sorted(used)
accessor_map = {old: new for new, old in enumerate(accessor_order)}
views = sorted({doc['accessors'][index]['bufferView'] for index in used} | {image['bufferView'] for image in doc['images']})
view_map = {old: new for new, old in enumerate(views)}
packed = bytearray()
new_views = []
for index in views:
    view = doc['bufferViews'][index].copy()
    offset = view['byteOffset']; view['byteOffset'] = len(packed)
    packed.extend(chunks[offset:offset + view['byteLength']]); packed.extend(b'\0' * (-len(packed) % 4))
    new_views.append(view)
doc['bufferViews'] = new_views
doc['accessors'] = [doc['accessors'][index] for index in accessor_order]
for item in doc['accessors']:
    item['bufferView'] = view_map[item['bufferView']]
for image in doc['images']:
    image['bufferView'] = view_map[image['bufferView']]
for skin in doc['skins']:
    skin['inverseBindMatrices'] = accessor_map[skin['inverseBindMatrices']]
for mesh in doc['meshes']:
    for primitive in mesh['primitives']:
        primitive['attributes'] = {name: accessor_map[index] for name, index in primitive['attributes'].items()}
        primitive['indices'] = accessor_map[primitive['indices']]
for clip in doc['animations']:
    for sampler in clip['samplers']:
        sampler['input'] = accessor_map[sampler['input']]; sampler['output'] = accessor_map[sampler['output']]
chunks = packed
chunks.extend(b'\0' * (-len(chunks) % 4))
doc['buffers'] = [{'byteLength': len(chunks)}]
json_bytes = json.dumps(doc, separators=(',', ':')).encode()
json_bytes += b' ' * (-len(json_bytes) % 4)
output = struct.pack('<4sII', b'glTF', 2, 28 + len(json_bytes) + len(chunks)) + struct.pack('<I4s', len(json_bytes), b'JSON') + json_bytes + struct.pack('<I4s', len(chunks), b'BIN\0') + chunks
target = Path(__file__).resolve().parents[1] / 'apps/web/public/assets/walkthrough'
target.joinpath('human.glb').write_bytes(output)
report = {'file': 'human.glb', 'sha256': hashlib.sha256(output).hexdigest(), 'bytes': len(output),
    'standingHeight': max_y - min_y, 'standingMinY': min_y,
    'triangles': sum(doc['accessors'][primitive['indices']]['count'] // 3 for mesh in doc['meshes'] for primitive in mesh['primitives']),
    'materialPrimitives': sum(len(mesh['primitives']) for mesh in doc['meshes']),
    'clips': ['Idle', 'Walk', 'Run'], 'license': 'CC0-1.0', 'sources': sources, 'source': doc['asset']['extras']['source']}
target.joinpath('human-asset-lock.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf8')
target.joinpath('HUMAN_LICENSE.txt').write_bytes(read_source(next(pack.rglob('License_Standard.txt'))))
print(json.dumps({key: value for key, value in report.items() if key != 'sources'}, indent=2))
