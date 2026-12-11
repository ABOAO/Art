"""Fit the Sunny's three sails to the original yards and paint the two mastheads.

Coordinates are from the bundled STL: X across the beam, Y aft, Z up.
The cloth atlas is drawn in sunny-sails.svg and rasterized in sunny-sails.jpg.
"""
from math import atan2, cos, floor, pi, sin, sqrt, tau
from pathlib import Path

from sunny_model import welded_parts


AFT_RISE = 550
SWATCH = {name: ((544 + i * 64) / 2048, 896 / 1024)
          for i, name in enumerate(('red', 'gold', 'ivory', 'cream', 'window', 'plum', 'wood', 'rope'))}


def rig_part(center, size):
    x, y, z = center
    w, length, h = size
    if w > 2800 and length < 400 and 1450 < h < 1700 and z > 3500:
        return 'cloth'
    if w < 12 and 1250 < length < 1350 and 1850 < h < 1950 and y > 3300:
        return 'cloth'
    if w < 15 and 490 < length < 520 and 240 < h < 270 and z > 5300:
        return 'cloth'
    if abs(x) < 310 and abs(y - 667) < 285 and 4665 < z < 5175:
        if w > 580 and 190 < h < 210:
            return 'striped roof'
        if w > 580 and 150 < h < 175:
            return 'fluted base'
        if 4870 < z < 4900:
            return 'cream' if w > 200 else 'window'
        if 5000 < z < 5100:
            return 'gold' if h > 100 else 'window'
        return 'ivory'
    if z > 5160 and abs(y - 2687) < 150 and h < 120:
        return 'ivory'
    if (abs(x) < 150 and abs(y - 671) < 140 and 3100 < z < 4650 or
            abs(x) < 160 and abs(y - 2687) < 150 and 3300 < z < 5200):
        return 'wood'
    if h > 360 and w < 32 and z > 5300:
        return 'wood'
    if y > 3300 and w < 46 and z > 3300:
        return 'rope' if h < 250 else 'wood'
    if 4450 < z < 5150 and (abs(y - 571) < 65 or abs(y - 2623) < 65):
        return 'wood' if w > 2500 or h < 65 else 'rope'
    return None


def sail_parts(model):
    primitives = model.scene['meshes'][0]['primitives']
    source = primitives[0]
    positions = model.read(source['attributes']['POSITION'])
    normals = model.read(source['attributes']['NORMAL'])
    old_indices = [row[0] for row in model.read(source['indices'])]
    faces = list(zip(old_indices[::3], old_indices[1::3], old_indices[2::3]))
    body, trim = [], []
    for group in welded_parts(positions, faces):
        points = [positions[i] for i in {v for t in group for v in t}]
        low = tuple(map(min, zip(*points)))
        high = tuple(map(max, zip(*points)))
        kind = rig_part([(a+b)/2 for a, b in zip(low, high)], [b-a for a, b in zip(low, high)])
        if kind is None:
            body.extend(group)
        elif kind != 'cloth':
            for tri in group:
                pts = [positions[i] for i in tri]
                # Raise the topsail mast from the gaff pivot. The two topping
                # lifts keep their existing gaff ends and follow the raised mast.
                if high[1] < 2850 and low[1] > 2350 and high[2] > 4295:
                    pts = [(x, y, z + AFT_RISE * min(1, max(0, (z-4295)/660))) for x,y,z in pts]
                elif high[1] > 3900 and low[2] > 4700 and kind == 'rope':
                    pts = [(x, y, z + AFT_RISE*max(0, min(1, (3920-y)/1200))
                            *max(0, min(1, (z-4295)/660))) for x,y,z in pts]
                color = kind
                if kind in ('striped roof', 'fluted base'):
                    x, y, _ = [sum(c)/3 for c in zip(*pts)]
                    sector = floor(14 * (atan2(y-667, x-2) % tau) / tau)
                    colors = ('red', 'gold') if kind == 'striped roof' else ('ivory', 'plum')
                    color = colors[sector % 2]
                trim.append((pts, [normals[i] for i in tri], color))
    source['indices'] = model.accessor(((i,) for t in body for i in t), 'SCALAR',
                                       5125, target=34963)
    return trim


class Cloth:
    def __init__(self):
        self.points, self.normals, self.uv, self.faces = [], [], [], []
        self.trim_vertices = {}

    def grid(self, cols, rows, surface, front_uv, back_uv):
        # Shared vertices give smooth fabric normals across panels; separate
        # faces on the back let the fore sail carry its print on one side only.
        stride = cols + 1
        grid = [(x / cols, y / rows) for y in range(rows + 1) for x in range(cols + 1)]
        pts = [surface(u, v) for u, v in grid]
        faces = []
        normals = [[0., 0., 0.] for _ in pts]
        for y in range(rows):
            for x in range(cols):
                i = y * stride + x
                faces.extend(((i, i+stride, i+1), (i+1, i+stride, i+stride+1)))
        for a, b, c in faces:
            ux, uy, uz = [j-i for i,j in zip(pts[a], pts[b])]
            vx, vy, vz = [j-i for i,j in zip(pts[a], pts[c])]
            n = (uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx)
            for i in (a,b,c):
                for k in range(3):
                    normals[i][k] += n[k]
        unit = [tuple(c / (sqrt(sum(t*t for t in n)) or 1) for c in n) for n in normals]
        for sign, uv in ((1, front_uv), (-1, back_uv)):
            start = len(self.points)
            self.points.extend(pts)
            self.normals.extend(tuple(sign*k for k in n) for n in unit)
            for (u, v), point in zip(grid, pts):
                px, py = uv(u, v, point)
                self.uv.append((px / 2048, py / 1024))
            self.faces.extend(tuple(start+i for i in (tri if sign == 1 else tri[::-1]))
                              for tri in faces)

    def painted_triangle(self, pts, normals, color):
        face = []
        for point, normal in zip(pts, normals):
            key = (point, normal, color)
            if key not in self.trim_vertices:
                self.trim_vertices[key] = len(self.points)
                self.points.append(point)
                self.normals.append(normal)
                self.uv.append(SWATCH[color])
            face.append(self.trim_vertices[key])
        self.faces.append(tuple(face))


def square_sail(cloth, aft=False):
    # Attachment spacing follows the individual lashings in the source model.
    knots = [-1638, -1155, -738, -140, 140, 738, 1155, 1638]
    width = 1505 if aft else 1638
    yard_y, yard_z = (2628, 5020 + AFT_RISE) if aft else (576, 4472)

    def surface(u, v):
        span = min(int(u * 7), 6)
        local = u * 7 - span
        s = ((1-local) * knots[span] + local * knots[span+1]) / 1638
        edge = abs(s)
        x = s * width * (1 - (.06 if aft else .21) * v)
        head = yard_z - 45 * sin(pi * local)
        # The fore clews pull back toward the rail, with a lifted, curved foot.
        foot = (3475 + AFT_RISE if aft else 2830 - 655 * edge**6)
        bow = (242 if aft else 370) * (1-.32*edge) * sin(pi * v)
        panel = 25 * sin(pi * v) * cos(tau*u*7 + .5*v)
        y = yard_y - bow + panel + (40 if aft else 75 + 615*edge**5) * v**2
        return (x, y, head*(1-v) + foot*v)

    def plain(u, v, p):
        return (1029 + 1014*u, 5 + 502*v)

    def printed(u, v, point):
        x, _, z = point
        return (512 + x * 1024/3450, 8 + (4510-z)*756/2460)

    cloth.grid(56, 18, surface, plain if aft else printed, plain)


def aft_gaff(cloth):
    def surface(u, v):
        # Both spars rise toward the stern. The sail is tacked fore-and-aft,
        # with the belly pushed to port and the stripes following its weave.
        y = (2794 + 1145*u)*(1-v) + (2787 + 1250*u)*v
        top = 4353 + 683*u - 22*sin(pi*(u*7 % 1))
        bottom = 3127 + 448*u + 23*sin(pi*(u*7 % 1))
        belly = sin(pi*v) * (38 + 102*sin(pi*u) + 13*cos(tau*7*u))
        return (belly, y + 76*sin(pi*v), top*(1-v) + bottom*v)

    def uv(u, v, p):
        return (1030 + 1012*u, 517 + 502*v)

    cloth.grid(42, 16, surface, uv, uv)


def mast_flag(cloth, pole_y, top):
    def surface(u, v):
        wave = tau*u*1.15 + .32*v
        return (u*(38*sin(wave) + 13*sin(2*wave)), pole_y - 503*u,
                top - 250*v + u*(22*cos(wave)-12))
    def uv(u, v, p):
        return (3 + 505*u, 771 + 249*v)
    cloth.grid(16, 5, surface, uv, uv)


def lower_yard(cloth):
    # The aft white topsail is laced to a second transverse spar at its foot.
    for left, right, radius, color in [(-1505, 1505, 24, 'wood')] + [
            (x-10, x+10, 28, 'rope') for x in (-1400,-980,-600,0,600,980,1400)]:
        for j in range(12):
            angles = (tau*j/12, tau*(j+1)/12)
            normals = [(0, cos(a), sin(a)) for a in angles]
            def point(x, n):
                return (x, 2668 + radius*n[1], 3475 + AFT_RISE + radius*n[2])
            p, q = normals
            cloth.painted_triangle([point(left,p), point(left,q), point(right,p)], [p,q,p], color)
            cloth.painted_triangle([point(right,p), point(left,q), point(right,q)], [p,q,q], color)
            if color == 'wood':
                for x, outward in ((left, -1), (right, 1)):
                    rim = [point(x,p), point(x,q)]
                    if outward < 0:
                        rim.reverse()
                    cloth.painted_triangle([(x, 2668, 3475 + AFT_RISE), *rim],
                                           [(outward, 0, 0)] * 3, color)


def decorate_sails(model):
    cloth = Cloth()
    for pts, normals, color in sail_parts(model):
        cloth.painted_triangle(pts, normals, color)
    square_sail(cloth)
    square_sail(cloth, aft=True)
    aft_gaff(cloth)
    mast_flag(cloth, 665, 5492)
    mast_flag(cloth, 2683, 5577 + AFT_RISE)
    lower_yard(cloth)

    atlas = Path(__file__).with_name('sunny-sails.jpg').read_bytes()
    scene = model.scene
    images = scene.setdefault('images', [])
    textures = scene.setdefault('textures', [])
    textures.append({'source': len(images)})
    images.append({'name': 'Straw Hats sailcloth and rig', 'bufferView': model.view(atlas),
                   'mimeType': 'image/jpeg'})
    material = model.material('Painted canvas and mast fittings', (255,255,255), .92)
    scene['materials'][material]['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(textures)-1}
    prim = model.primitive(cloth.points, cloth.normals, cloth.faces, material)
    prim['attributes']['TEXCOORD_0'] = model.accessor(cloth.uv, 'VEC2')
