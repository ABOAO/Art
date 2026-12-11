"""Model the Thousand Sunny's bow in the white sculpt's native millimetre coordinates."""

import math
from collections import defaultdict


def _remove_old_figurehead(model, body):
    # The source STL splits coincident positions at facet boundaries. Rejoin them
    # to remove whole fittings while keeping every adjoining hull panel intact.
    points = model.read(body["attributes"]["POSITION"])
    triangles = [v[0] for v in model.read(body["indices"])]
    parents = list(range(len(points)))

    def root(i):
        while parents[i] != i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    by_position = {}
    for i, point in enumerate(points):
        key = tuple(round(v, 2) for v in point)
        parents[i] = by_position.setdefault(key, i)
    for a, b, c in zip(triangles[::3], triangles[1::3], triangles[2::3]):
        parent = root(a)
        parents[root(b)] = parent
        parents[root(c)] = parent

    # Vertex anchors for the original plate, inner cap, ten rivets, bones,
    # muzzle, seven rays and head. Other fittings beside the bow stay in place.
    anchors = (838, 7177, 11719, 11728, 11737, 11746, 11755, 11764, 11773,
               11782, 11791, 11800, 13495, 13511, 13527, 13542, 13557, 13632,
               7116, 14160, 14305, 14323, 14341, 14359, 14377, 14488, 14610, 14732)
    removed = {root(i) for i in anchors}
    remaining = [(v,) for v in triangles if root(v) not in removed]
    body["indices"] = model.accessor(remaining, "SCALAR", 5125, target=34963)


def decorate_figurehead(model):
    """Replace the bow ornament in place. +u is starboard, +v up, +w forward."""
    _remove_old_figurehead(model, model.scene["meshes"][0]["primitives"][0])
    surfaces = defaultdict(lambda: ([], []))

    def skin(material, rings):
        # Rings are counterclockwise around their axis. Ends may be single poles.
        points, faces = surfaces[material]
        start = len(points)
        for prev, ring in zip(rings, rings[1:]):
            points.extend(prev)
            end = start + len(prev)
            count = max(len(prev), len(ring))
            for i in range(count):
                j = (i + 1) % count
                a, b = start + i % len(prev), start + j % len(prev)
                c, d = end + i % len(ring), end + j % len(ring)
                if a != b:
                    faces.append((a, b, c))
                if c != d:
                    faces.append((b, d, c))
            start = end
        points.extend(rings[-1])

    def angles(n):
        return [2 * math.pi * i / n for i in range(n)]

    def lathe(material, profile, center=(0, 0), segments=64):
        u, v = center
        rings = [[(u + r * math.cos(a), v + r * math.sin(a), w)
                  for a in (angles(segments) if r else [0])] for r, w in profile]
        skin(material, rings)

    def ellipsoid(material, center, size, yaw=0, pitch=0, roll=0, detail=24):
        # Orient small details along the curved surface of the face.
        ca, sa = math.cos(yaw), math.sin(yaw)
        cb, sb = math.cos(pitch), math.sin(pitch)
        cc, sc = math.cos(roll), math.sin(roll)
        rings = []
        for j in range(detail // 2 + 1):
            t = -math.pi / 2 + math.pi * j / (detail // 2)
            ring = []
            for a in (angles(detail) if 0 < j < detail // 2 else [0]):
                x = size[0] * math.cos(t) * math.cos(a)
                y = size[1] * math.cos(t) * math.sin(a)
                z = size[2] * math.sin(t)
                x, y = cc*x - sc*y, sc*x + cc*y
                y, z = cb*y + sb*z, -sb*y + cb*z
                x, z = ca*x + sa*z, -sa*x + ca*z
                ring.append((center[0] + x, center[1] + y, center[2] + z))
            rings.append(ring)
        skin(material, rings)

    # The brass shield is slightly raked back against the foredeck.
    lathe("brass", [(0, -55), (724, -55), (757, -40), (770, -20), (770, 15),
                    (761, 28), (743, 36), (531, 36), (516, 28), (508, 16)])
    lathe("recess", [(512, 14), (510, 19), (0, 19)])
    lathe("recess", [(0, 15), (278, 15), (272, 51), (224, 170), (219, 233), (0, 233)])
    for a in angles(12):
        ellipsoid("brass", (653*math.sin(a), 653*math.cos(a), 31),
                  (59, 59, 36), detail=16)

    # Each continuous bone flares into two rounded lobes at either end.
    for hand in (-1, 1):
        direction = (hand * .708, .706)
        lateral = (direction[1], -direction[0])
        rings = []
        sections = [(-1, t) for t in (1, .86, .68, .48, .25, 0)]
        sections += [(0, t) for t in (-.90, -.81, -.69, -.40, 0, .40, .69, .81, .90)]
        sections += [(1, t) for t in (0, .25, .48, .68, .86, 1)]
        for end, t in sections:
            ring = []
            for a in ([0] if end and t == 1 else angles(22)):
                if end:
                    arc = t * math.pi / 2
                    width = 111 * math.cos(arc) * math.cos(a)
                    depth = 74 * math.cos(arc) * math.sin(a)
                    notch = 64 * math.sin(arc)**3 * math.exp(-(width/40)**2)
                    length = end * (665 + 106 * math.sin(arc) - notch)
                else:
                    belly = min(1, max(0, (abs(t) - .64) / .36)) ** 2
                    width = (43 + 68*belly) * math.cos(a)
                    depth = (43 + 31*belly) * math.sin(a)
                    length = 665*t
                u = direction[0]*length + lateral[0]*width
                v = direction[1]*length + lateral[1]*width
                ring.append((u, v, 119 - depth))
            rings.append(ring)
        skin("bone", rings)

    # Cross sections follow the seven curved blades seen from the bow. A raised
    # central ridge and swept-back tips give each ray a distinct side profile.
    mane = [
        ((0, .65), (0, 1.40), (.02, 2.11), .47, 109),
        ((.44, .58), (1.13, 1.16), (1.16, 1.84), .47, 116),
        ((.66, .07), (1.38, .05), (2.01, .72), .49, 126),
        ((.23, -.66), (.95, -1.27), (1.78, -1.05), .43, 193),
    ]
    radius = 319
    for i, (start, control, tip, width, tip_depth) in enumerate(mane):
        for hand in ([1] if i == 0 else [-1, 1]):
            rings = []
            for k in range(13):
                t = k / 12
                s = 1 - t
                x, y = [s*s*a + 2*s*t*b + t*t*c for a,b,c in zip(start, control, tip)]
                dx, dy = [2*(s*(b-a) + t*(c-b)) for a,b,c in zip(start, control, tip)]
                span = radius * width * (1 - t**1.4) * (.91 + .15*math.sin(math.pi*t))
                nx, ny = dy/math.hypot(dx,dy), -hand*dx/math.hypot(dx,dy)
                base_depth = 334 - 30*math.sin(math.pi*t) + (tip_depth - 334)*t
                ring = []
                for a in ([0] if k == 12 else angles(12)):
                    offset = span * math.cos(a)
                    ridge = -math.sin(a) * (1 - .36*abs(math.cos(a)))
                    ring.append((radius*x*hand + nx*offset, radius*y + ny*offset,
                                 base_depth + 0.65*span*ridge))
                rings.append(ring)
            skin("mane", rings)

    ellipsoid("gold", (0, -3, 358), (319, 319, 290), detail=48)
    for hand in (-1, 1):
        eye = (hand*185, 66, 583)
        ellipsoid("bone", eye, (60, 68, 24), hand*.53, .18, hand*.13, 28)
        ellipsoid("eye", (eye[0] + hand*8, eye[1]+3, eye[2]+15),
                  (44, 51, 17), hand*.53, .18, hand*.13, 28)

    # The cream muzzle is circular, with a small brown nose and the vertical
    # seam down to the opening of the Gaon Cannon.
    ellipsoid("muzzle", (0, -108, 620), (145, 141, 111), detail=40)
    ellipsoid("nose", (0, -50, 722), (39, 38, 26), detail=24)
    seam_rings = []
    for i in range(11):
        v = -161 + i*10.5
        w = 620 + 111*math.sqrt(1 - ((v + 108)/141)**2)
        seam_rings.append([(6*math.cos(a), v, w - 3.8*math.sin(a)) for a in angles(8)])
    skin("nose", seam_rings)

    # The closed lower cannon door crosses the muzzle and meets an inset
    # vertical joint on either cheek. Keep these hairline cuts visible in profile.
    jaw = []
    for v in (-158.5, -155):
        cross_section = math.sqrt(1 - ((v + 108)/141)**2)
        jaw.append([((145*cross_section + .9)*math.cos(a), v,
                     620 - (111*cross_section + .9)*math.sin(a)) for a in angles(48)])
    skin("carving", jaw)
    for hand in (-1, 1):
        edge = []
        for k in range(17):
            v = -261 + 192*k/16
            u = hand * (143 + 3*k/16)
            w = 358 + 290*math.sqrt(1 - (u/319)**2 - ((v+3)/319)**2)
            edge.append([(u + 1.8*math.cos(a), v, w + .6 - 1.6*math.sin(a))
                         for a in angles(6)])
        skin("carving", edge)

    palette = {
        "brass": ("Bow shield and studs", (231, 174, 49), .45),
        "recess": ("Bow shield recess", (51, 39, 33), .83),
        "bone": ("Figurehead ivory", (248, 243, 224), .67),
        "mane": ("Lion vermilion mane", (242, 100, 43), .61),
        "gold": ("Lion sunflower yellow", (255, 210, 54), .58),
        "eye": ("Lion eyes", (46, 41, 39), .4),
        "muzzle": ("Lion cream muzzle", (255, 235, 184), .65),
        "nose": ("Lion umber nose", (102, 62, 39), .49),
        "carving": ("Gaon Cannon door seams", (205, 158, 78), .70),
    }
    tilt = .145
    for name, (points, faces) in surfaces.items():
        # Rotate the bow ornament onto the plane of the existing hull opening.
        vertices = [(u, -1021 + v*math.sin(tilt) - w*math.cos(tilt),
                     2142 + v*math.cos(tilt) + w*math.sin(tilt)) for u,v,w in points]
        normals = [[0.,0.,0.] for _ in vertices]
        for a,b,c in faces:
            ab = [q-p for p,q in zip(vertices[a],vertices[b])]
            ac = [q-p for p,q in zip(vertices[a],vertices[c])]
            nx = ab[1]*ac[2] - ab[2]*ac[1]
            ny = ab[2]*ac[0] - ab[0]*ac[2]
            nz = ab[0]*ac[1] - ab[1]*ac[0]
            for i in (a,b,c):
                normals[i][0] += nx
                normals[i][1] += ny
                normals[i][2] += nz
        normals = [tuple(v/(math.hypot(*normal) or 1) for v in normal) for normal in normals]
        material = model.material(*palette[name])
        model.primitive(vertices, normals, faces, material)
