"""Read and write the single embedded glTF buffer used by the Sunny model tools."""
import json
import struct
from pathlib import Path
from tempfile import TemporaryDirectory


FORMATS = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def linear(channel):
    s = channel / 255
    return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4


class SunnyModel:
    def __init__(self, path):
        raw = Path(path).read_bytes()
        size, = struct.unpack_from("<I", raw, 12)
        self.scene = json.loads(raw[20:20 + size])
        self.data = bytearray(raw[28 + size:28 + size + self.scene["buffers"][0]["byteLength"]])

    def read(self, index):
        acc = self.scene["accessors"][index]
        view = self.scene["bufferViews"][acc["bufferView"]]
        offset = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        row = struct.Struct("<" + FORMATS[acc["componentType"]] * WIDTHS[acc["type"]])
        stride = view.get("byteStride", row.size)
        return [row.unpack_from(self.data, offset + i * stride) for i in range(acc["count"])]

    def view(self, payload, target=None):
        self.data.extend(b"\x00" * (-len(self.data) % 4))
        view = {"buffer": 0, "byteOffset": len(self.data), "byteLength": len(payload)}
        if target is not None:
            view["target"] = target
        self.data.extend(payload)
        views = self.scene["bufferViews"]
        views.append(view)
        return len(views) - 1

    def accessor(self, rows, kind, component_type=5126, *, target=34962, normalized=False):
        pack = struct.Struct("<" + FORMATS[component_type] * WIDTHS[kind])
        rows = list(rows)
        payload = b"".join(pack.pack(*row) for row in rows)
        # Bounds must reflect the encoded precision of FLOAT positions.
        columns = list(zip(*pack.iter_unpack(payload)))
        acc = {"bufferView": self.view(payload, target), "count": len(rows), "type": kind,
               "componentType": component_type, "min": list(map(min, columns)),
               "max": list(map(max, columns))}
        if normalized:
            acc["normalized"] = True
        self.scene["accessors"].append(acc)
        return len(self.scene["accessors"]) - 1

    def material(self, name, rgb, roughness=0.8):
        mats = self.scene.setdefault("materials", [])
        mats.append({"name": name, "pbrMetallicRoughness": {
            "baseColorFactor": [*map(linear, rgb), 1], "roughnessFactor": roughness,
            "metallicFactor": 0}})
        return len(mats) - 1

    def primitive(self, positions, normals, triangles, material):
        pos = self.accessor(positions, "VEC3")
        norm = self.accessor(normals, "VEC3")
        indices = [(i,) for face in triangles for i in face]
        index_type = 5123 if max(indices)[0] < 65535 else 5125
        prim = {"attributes": {"POSITION": pos, "NORMAL": norm}, "material": material,
                "indices": self.accessor(indices, "SCALAR", index_type, target=34963)}
        self.scene["meshes"][0]["primitives"].append(prim)
        return prim

    def save(self, path):
        self.scene["buffers"][0]["byteLength"] = len(self.data)
        header = json.dumps(self.scene, separators=(",", ":"), allow_nan=False).encode()
        header += b" " * (-len(header) % 4)
        binary = self.data + b"\x00" * (-len(self.data) % 4)
        target = Path(path)
        with TemporaryDirectory(dir=target.parent) as staging:
            staged = Path(staging) / target.name
            staged.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(binary),
                                           len(header), b"JSON") + header +
                               struct.pack("<I4s", len(binary), b"BIN\x00") + binary)
            staged.replace(target)


def welded_parts(positions, faces):
    """Group source faces into sculpted pieces across duplicated STL vertices."""
    representative = {}
    parents = list(range(len(positions)))

    def root(i):
        while i != parents[i]:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    for face in faces:
        for i in face:
            same_point = representative.setdefault(positions[i], i)
            parents[root(i)] = root(same_point)
        parents[root(face[0])] = root(face[1])
        parents[root(face[1])] = root(face[2])
    groups = {}
    for face in faces:
        groups.setdefault(root(face[0]), []).append(face)
    return groups.values()


def compact_buffer(model):
    """Discard replaced surfaces and pack the visible geometry and textures."""
    scene = model.scene
    primitives = scene["meshes"][0]["primitives"]
    # The first primitive retained the STL's vertex numbers throughout painting.
    # Reindex it only after all stages have identified their individual fittings.
    body = primitives[0]
    indices = [v for v, in model.read(body["indices"])]
    visible = sorted(set(indices))
    new_index = {old: idx for idx, old in enumerate(visible)}
    for key, old in body["attributes"].items():
        acc = scene["accessors"][old]
        rows = model.read(old)
        body["attributes"][key] = model.accessor(
            (rows[i] for i in visible), acc["type"], acc["componentType"],
            normalized=acc.get("normalized", False))
    body["indices"] = model.accessor(((new_index[i],) for i in indices),
                                     "SCALAR", 5123, target=34963)
    accessors, views = scene["accessors"], scene["bufferViews"]
    used = sorted({a for p in primitives for a in (p["indices"], *p["attributes"].values())})
    remap = {old: new for new, old in enumerate(used)}
    for p in primitives:
        p["indices"] = remap[p["indices"]]
        p["attributes"] = {key: remap[a] for key, a in p["attributes"].items()}
    scene["accessors"] = [accessors[i] for i in used]
    binary = model.data
    model.data = bytearray()
    scene["bufferViews"] = []
    used_views = {}
    for item in [*scene["accessors"], *scene.get("images", [])]:
        old = item["bufferView"]
        if old not in used_views:
            v = views[old]
            start = v.get("byteOffset", 0)
            used_views[old] = model.view(binary[start:start + v["byteLength"]], v.get("target"))
            if "byteStride" in v:
                scene["bufferViews"][-1]["byteStride"] = v["byteStride"]
        item["bufferView"] = used_views[old]
