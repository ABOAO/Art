"""Project the ship's existing insignia and a striped aft sail onto the two canvas meshes."""
import json
import struct
from pathlib import Path


def bake_sails(model_path, cloth_path):
    model = Path(model_path).read_bytes()
    json_len = struct.unpack_from('<I', model, 12)[0]
    scene = json.loads(model[20:20 + json_len])
    data = bytearray(model[28 + json_len:][:scene['buffers'][0]['byteLength']])
    primitive = scene['meshes'][0]['primitives'][0]
    accessors = scene['accessors']
    views = scene['bufferViews']

    def read(attribute, format_string):
        accessor = accessors[attribute]
        view = views[accessor['bufferView']]
        offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        size = struct.calcsize(format_string) * accessor['count']
        return list(struct.iter_unpack(format_string, data[offset:offset + size]))

    def add_view(payload, target=None):
        data.extend(b'\x00' * (-len(data) % 4))
        view = {'buffer': 0, 'byteOffset': len(data), 'byteLength': len(payload)}
        if target:
            view['target'] = target
        data.extend(payload)
        views.append(view)
        return len(views) - 1

    vertices = read(primitive['attributes']['POSITION'], '<3f')
    colors = read(primitive['attributes']['COLOR_0'], '<4B')
    indices = [v[0] for v in read(primitive['indices'], '<I')]
    # This is the quantized linear RGB of paint_sunny.SAIL.
    sail_vertices = {i for i, color in enumerate(colors) if color[:3] == (244, 238, 219)}
    hull, sails = [], []
    for start in range(0, len(indices), 3):
        face = indices[start:start + 3]
        (sails if all(i in sail_vertices for i in face) else hull).extend(face)
    if not sails:
        raise ValueError('No canvas triangles in the painted mesh')

    texcoords = {}
    for side in (0, 1):
        # The fore and aft canvas are separated by the midship deckhouse.
        subset = {i for i in sails if int(vertices[i][1] > 1500) == side}
        xs, _, zs = zip(*(vertices[i] for i in subset))
        left, right, foot, head = min(xs), max(xs), min(zs), max(zs)
        for i in subset:
            x, _, z = vertices[i]
            u = 0.5 * (side + 0.005 + 0.99 * (x - left) / (right - left))
            v = 0.005 + 0.99 * (head - z) / (head - foot)
            texcoords[i] = (u, v)

    # Reuse the existing contiguous index buffer; both primitives use the
    # original positions and normals. Only the sail vertices need UV values.
    hull_accessor = accessors[primitive['indices']]
    index_view = views[hull_accessor['bufferView']]
    index_offset = index_view.get('byteOffset', 0) + hull_accessor.get('byteOffset', 0)
    struct.pack_into(f'<{len(indices)}I', data, index_offset, *hull, *sails)
    hull_accessor.update(count=len(hull), min=[min(hull)], max=[max(hull)])
    sail_index = len(accessors)
    accessors.append({'bufferView': hull_accessor['bufferView'], 'byteOffset': len(hull) * 4,
                      'count': len(sails), 'componentType': 5125, 'type': 'SCALAR'})
    uv_indices = sorted(texcoords)
    uv_values = b''.join(struct.pack('<2f', *texcoords[i]) for i in uv_indices)
    uv_accessor = len(accessors)
    accessors.append({
        'count': len(vertices), 'componentType': 5126, 'type': 'VEC2',
        'sparse': {
            'count': len(uv_indices),
            'indices': {'bufferView': add_view(struct.pack(f'<{len(uv_indices)}H', *uv_indices)),
                        'componentType': 5123},
            'values': {'bufferView': add_view(uv_values)},
        },
    })
    attributes = {'POSITION': primitive['attributes']['POSITION'],
                  'NORMAL': primitive['attributes']['NORMAL'], 'TEXCOORD_0': uv_accessor}
    scene['meshes'][0]['primitives'].append({'attributes': attributes,
                                             'indices': sail_index, 'material': 1})
    scene['images'] = [{'bufferView': add_view(Path(cloth_path).read_bytes()),
                        'mimeType': 'image/jpeg', 'name': 'Woven sails'}]
    scene['textures'] = [{'source': 0}]
    scene['materials'].append({'name': 'Woven sails', 'doubleSided': True, 'pbrMetallicRoughness': {
        'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.93}})
    scene['buffers'][0]['byteLength'] = len(data)
    data.extend(b'\x00' * (-len(data) % 4))
    header = json.dumps(scene, separators=(',', ':')).encode()
    header += b' ' * (-len(header) % 4)
    Path(model_path).write_bytes(struct.pack('<4sIIII', b'glTF', 2, 28 + len(header) + len(data),
                                             len(header), 0x4e4f534a) + header +
                                 struct.pack('<I4s', len(data), b'BIN\x00') + data)
