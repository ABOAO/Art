"""Fit the foremast shrouds to the four existing deadeyes on each side."""
from math import cos, dist, pi, sin

from sunny_model import welded_parts


def replace_shrouds(model):
    prim = model.scene["meshes"][0]["primitives"][0]
    points = model.read(prim["attributes"]["POSITION"])
    indices = [row[0] for row in model.read(prim["indices"])]
    faces = list(zip(*[iter(indices)] * 3))
    old_rope = set()
    for group in welded_parts(points, faces):
        if len(group) != 8:
            continue
        vertices = [points[i] for face in group for i in face]
        x, y, z = zip(*vertices)
        beam = max(x) - min(x)
        shroud = beam > 1100 and 1400 < max(z) - min(z) < 1520
        ratline = min(map(abs, x)) > 980 and beam < 22 and max(z) - min(z) < 24
        if min(y) > 610 and max(y) < 1100 and min(z) > 2080 and (shroud or ratline):
            old_rope.update(group)
    kept = [(i,) for face in faces if face not in old_rope for i in face]
    prim["indices"] = model.accessor(kept, "SCALAR", 5123, target=34963)

    vertices, normals, triangles = [], [], []

    def strand(a, b, radius):
        length = dist(a, b)
        dx, dy, dz = ((end - start) / length for start, end in zip(a, b))
        # All ropes run across or up the hull, perpendicular basis at each end.
        if abs(dz) < 0.9:
            h = (dy, -dx, 0)
        else:
            h = (0, dz, -dy)
        basis_length = dist(h, (0, 0, 0))
        h = tuple(v / basis_length for v in h)
        perpendicular = (dy*h[2] - dz*h[1], dz*h[0] - dx*h[2], dx*h[1] - dy*h[0])
        first = len(vertices)
        for end in (a, b):
            for j in range(6):
                angle = 2 * pi * j / 6
                normal = tuple(cos(angle) * u + sin(angle) * v for u, v in zip(h, perpendicular))
                vertices.append(tuple(p + radius * n for p, n in zip(end, normal)))
                normals.append(normal)
        for j in range(6):
            current, following = first + j, first + (j + 1) % 6
            triangles.extend([(current, following, current + 6),
                              (following, following + 6, current + 6)])

    def point_on(stay, t):
        return tuple(a + (b - a) * t for a, b in zip(*stay))

    for side in (-1, 1):
        stays = []
        for i, y in enumerate((875, 941, 1006, 1068)):
            stay = ((1238 * side, y, 2063), (52 * side, 634 + i * 23, 4557))
            stays.append(stay)
            strand(*stay, radius=7)
        for i in range(1, 26):
            t = i / 26
            strand(point_on(stays[0], t), point_on(stays[-1], t), radius=4.8)
    material = model.material("Tarred hemp shrouds and ratlines", (85, 57, 41))
    model.primitive(vertices, normals, triangles, material)
