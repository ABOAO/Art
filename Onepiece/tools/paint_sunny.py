"""Bake Thousand Sunny colors into sunny.glb as vertex colors.

Local coords (before node transform): x = port/starboard, y = length (bow at
-1746, stern at +4233), z = up (keel 368, mast top 5610).
"""
import json
import struct
from pathlib import Path

from bake_sails import bake_sails

import numpy as np
import trimesh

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
FLAG = (38, 38, 42)      # 黑旗          # 水線下船底

scene = trimesh.load(SRC, process=False)
mesh = list(scene.geometry.values())[0]
faces = mesh.faces
verts = mesh.vertices

comps = trimesh.graph.connected_components(
    mesh.face_adjacency, nodes=np.arange(len(faces))
)
print("components:", len(comps))


def classify(ctr, size, nfaces):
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


vcol = np.zeros((len(verts), 4), dtype=np.uint8)
vcol[:, :] = (*WOOD_TAN, 255)

hull_comp = None
for comp in comps:
    fidx = np.asarray(comp)
    vidx = np.unique(faces[fidx].ravel())
    pts = verts[vidx]
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    ctr = (lo + hi) / 2
    size = hi - lo
    color = classify(ctr, size, len(fidx))
    vcol[vidx, :3] = color
    if size[1] > 4000:  # 縱貫全船的大件 = 船殼
        hull_comp = vidx

# 船殼細部:水線以下塗深色船底
if hull_comp is not None:
    low = hull_comp[verts[hull_comp][:, 2] < 950]
    vcol[low, :3] = KEEL

# sRGB -> linear(GLTF COLOR_0 是線性色彩空間)
lin = (vcol[:, :3].astype(np.float64) / 255.0) ** 2.2
vcol[:, :3] = np.round(lin * 255).astype(np.uint8)

mesh.visual = trimesh.visual.ColorVisuals(mesh=mesh, vertex_colors=vcol)
scene.export(DST)
print("exported", DST)

# 後處理 GLB JSON:trimesh 匯出會遺失材質,補回非金屬材質
# (glTF 預設材質是 metallic=1,無環境貼圖時會整艘變暗)
with open(DST, "rb") as fp:
    header = fp.read(12)
    clen, ctype = struct.unpack("<II", fp.read(8))
    j = json.loads(fp.read(clen))
    rest = fp.read()
j["materials"] = [{
    "name": "sunny_paint",
    "doubleSided": True,
    "pbrMetallicRoughness": {
        "baseColorFactor": [1, 1, 1, 1],
        "metallicFactor": 0.0,
        "roughnessFactor": 0.85,
    },
}]
for m in j.get("meshes", []):
    for p in m.get("primitives", []):
        p["material"] = 0
blob = json.dumps(j, separators=(",", ":")).encode()
blob += b" " * (-len(blob) % 4)
with open(DST, "wb") as fp:
    total = 12 + 8 + len(blob) + len(rest)
    fp.write(b"glTF" + struct.pack("<II", 2, total))
    fp.write(struct.pack("<II", len(blob), ctype))
    fp.write(blob)
    fp.write(rest)
print("material patched")

bake_sails(DST, Path(__file__).with_name("sunny-sails.jpg"))
