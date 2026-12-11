"""Build the sailing model from the original Thousand Sunny sculpt.

Local coords (before node transform): x = port/starboard, y = length (bow at
-1746, stern at +4233), z = up (keel 368, mast top 5610).
"""
from collections import defaultdict
from pathlib import Path

from sunny_model import SunnyModel

MODELS = Path(__file__).resolve().parents[1] / "models"
SRC = MODELS / "sunny_white_original.glb"
DST = MODELS / "sunny.glb"

# sRGB palette
WOOD_TAN = (208, 168, 102)   # 船殼主木色
WOOD_LIGHT = (232, 205, 148) # 甲板地板
WOOD_DARK = (110, 76, 44)    # 桅杆、深色飾條
WHITE = (242, 240, 232)      # 欄杆、艙房牆
SAIL = (250, 247, 238)       # 帆
GRASS = (104, 168, 74)       # 草皮甲板
GOLD = (244, 196, 48)        # 獅子頭
ORANGE = (234, 148, 36)      # 獅子鬃毛
GREY = (208, 206, 196)       # 瞭望台圓頂
KEEL = (94, 62, 36)
FLAG = (38, 38, 42)          # 黑旗


def base_color(ctr, size, nfaces):
    x, y, z = ctr
    sx, sy, sz = size
    # 獅子艏像區:船頭前段、甲板以上
    if y < -850 and z > 2300:
        if nfaces >= 1000 or y < -1500:
            return GOLD
        return ORANGE
    # 桅頂黑旗(高處、貼近船中線的薄片)
    if z > 4400 and abs(x) < 300 and sy < 80 and sz > 90:
        return FLAG
    # 帆:高掛的大弧面(x 向很寬、y 向薄、z 向高)
    if z > 3000 and sx > 2500 and sy < 400 and sz > 1400:
        return SAIL
    # 瞭望台圓頂
    if z > 4600 and sx > 400:
        return GREY
    # 草皮甲板:寬而平、在甲板高度、船身前段(後甲板是木板)
    if 2250 < z < 2650 and sz < 350 and sx > 1500 and sy > 600 and abs(x) < 300:
        if y < 1200:
            return GRASS
        return WOOD_LIGHT
    # 桅杆:高瘦直立
    if sz > 900 and sx < 420 and sy < 420:
        return WOOD_DARK
    # 帆桁:橫向長桿
    if z > 2800 and sx > 2000 and sy < 300 and sz < 300:
        return WOOD_DARK
    # 舷側欄板(x 極薄、貼在船側)
    if abs(x) > 1050 and sx < 80:
        return WHITE
    # 船尾大圓窗
    if y > 3400 and 2200 < z < 3300 and sx > 900:
        return WHITE
    # 後甲板艙房
    if y > 2200 and 2100 < z < 2700 and sx > 1200 and sz > 300:
        return WHITE
    # 甲板平面(低於草皮、大而平)
    if sz < 200 and sx > 1500 and z < 2100:
        return WOOD_LIGHT
    # 桅頂小旗桿 / 高處小件
    if z > 4300 and nfaces <= 64 and sx < 200:
        return WOOD_DARK
    return WOOD_TAN


def connected_faces(faces):
    """Group faces sharing indexed edges, keeping the STL's hard edges split."""
    parents = list(range(len(faces)))

    def root(i):
        while i != parents[i]:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    edges = defaultdict(list)
    for i, (a, b, c) in enumerate(faces):
        for u, v in [(a, b), (b, c), (c, a)]:
            edges[min(u, v), max(u, v)].append(i)
    for neighbours in edges.values():
        if len(neighbours) == 2:
            a, b = neighbours
            parents[root(b)] = root(a)
    groups = defaultdict(list)
    for i, face in enumerate(faces):
        groups[root(i)].append(face)
    return groups.values()


def painted_base(path):
    model = SunnyModel(path)
    prim = model.scene["meshes"][0]["primitives"][0]
    pos = model.read(prim["attributes"]["POSITION"])
    indices = [r[0] for r in model.read(prim["indices"])]
    faces = zip(*[iter(indices)] * 3)
    colors = [WOOD_TAN] * len(pos)
    for group in connected_faces(list(faces)):
        vertices = {i for face in group for i in face}
        coords = list(zip(*(pos[i] for i in vertices)))
        bounds = [(min(v), max(v)) for v in coords]
        size = [hi - lo for lo, hi in bounds]
        centre = [(lo + hi) / 2 for lo, hi in bounds]
        color = base_color(centre, size, len(group))
        for i in vertices:
            colors[i] = KEEL if size[1] > 4000 and pos[i][2] < 950 else color
    # Preserve the base palette of the carved fittings left in place.
    palette = {c: tuple(round(255 * (v / 255) ** 2.2) for v in c) + (255,) for c in set(colors)}
    prim["attributes"]["COLOR_0"] = model.accessor((palette[c] for c in colors), "VEC4", 5121,
                                                  normalized=True)
    model.scene["materials"] = [{"name": "Painted fittings", "doubleSided": True,
                                 "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.85}}]
    return model


def build():
    from bake_sails import decorate_sails
    from sunny_figurehead import decorate_figurehead
    from sunny_hull import decorate_hull
    from sunny_model import compact_buffer
    from sunny_rigging import replace_shrouds

    model = painted_base(SRC)
    decorate_sails(model)
    decorate_figurehead(model)
    decorate_hull(model)
    replace_shrouds(model)
    model.scene["asset"]["extras"]["modifications"] = (
        "Reconstructed figurehead, sails, foremast rigging and materials. "
        "Modified model distributed under CC BY-SA 4.0."
    )
    compact_buffer(model)
    model.save(DST)


if __name__ == "__main__":
    build()
