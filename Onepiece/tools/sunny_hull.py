"""Paint the existing Sunny sculpt in its source axes (X beam, Y aft, Z up).

The STL has no part names. Its disconnected shells include the gunwales,
cannon barrels, portholes, individual leaves, windowpanes and two distinct
layers of the curled side panel. Identify them by their local bounds.
"""
from io import BytesIO
import math
import random

from PIL import Image, ImageDraw

from sunny_model import linear, welded_parts


IVORY = (244, 238, 220)
CREAM = (253, 222, 153)
RED = (155, 30, 28)
SCARLET = (217, 62, 41)
GOLD = (245, 181, 42)
INK = (42, 39, 39)
ROPE = (100, 64, 40)
TEAK = (142, 85, 52)
FRAME = (73, 48, 38)
GLASS = (48, 105, 119)
LAWN = (118, 166, 71)

# Bounds exclude the filtering gutters around the individual atlas panels.
PANELS = {
    'hull': (4, 24, 1020, 252), 'deck': (4, 260, 508, 508),
    'dock': (516, 260, 764, 508), 'dome': (772, 260, 1020, 508),
    'glass': (596, 516, 764, 764),
    'lawn': (772, 516, 1020, 764), 'transom': (516, 772, 764, 856),
    'doors': (772, 772, 1020, 856), 'gallery': (264, 2, 310, 18),
    'gallerywall': (516, 864, 1020, 1016), 'door': (516, 516, 588, 764),
}


def shell_style(center, extent):
    """Return an sRGB color, an atlas panel, or the original paint."""
    x, y, z = map(round, center)
    x = abs(x)
    sx, sy, sz = map(round, extent)
    # Side plating, white raised scrollwork, black rubbing strake and dock.
    if sy > 4000 and z < 1500:
        return 'hull'
    if 1150 < y < 1200 and sx > 2400 and z < 1500:
        return 'black-wale'
    if 1250 < x < 1290 and 1210 < y < 1230 and sy > 930:
        return INK
    if x == 1297 and sy > 820 and abs(y - 1222) < 2:
        return 'dock'
    if 1200 < x < 1300 and abs(y - 1882) < 3 and sz > 940:
        return 'aft-scroll'
    if 1290 < x < 1305 and abs(y - 536) < 3 and sz > 940:
        return RED
    if abs(y - 531) < 3 and 1200 < x < 1300 and sz > 1450:
        return IVORY
    if 1190 < x < 1230 and sy > 1500 and y < 1300:
        return IVORY
    if x > 1150 and z < 2350 and 95 <= sy <= 125 and 95 <= sz <= 120:
        return 'gun-barrel'
    if x > 1100 and 150 < sy < 165 and 150 < sz < 165:
        return IVORY

    # Bow plating and its raised gold ornaments are discrete shells.
    if abs(y + 476) < 5 and sy > 1100 and sz > 1800:
        return 'bow'
    if y < -850:
        return None  # figurehead is painted by the figurehead stage
    if y < -100 and x > 200 and z < 2300:
        if sy > 400 and sx > 600:
            return IVORY
        if 200 <= sx < 350:
            return 'brass-boss' if z < 1800 else GOLD
        if z > 2000:
            return IVORY
    if y < -200 and z > 2100 and sx > 2000:
        return 'deck' if sz < 30 else IVORY

    # Stern engine, rudder, cabin, library dome and lookout.
    if abs(y - 3918) < 3 and sx > 850:
        return TEAK
    if abs(z - 1846) < 4 and y > 3450:
        return INK if sx < 540 and y > 3700 else TEAK
    if abs(y - 3288) < 3 or (y > 2750 and z < 1400):
        return FRAME if sx < 300 else TEAK
    if abs(y - 3713) < 5 and sx > 900:
        if z > 2950:
            return 'dome'
        return CREAM if z > 2600 else IVORY
    if abs(y - 667) < 4 and 540 < sx < 620 and z > 4600:
        return 'dome' if z > 4950 else IVORY
    if (abs(y - 3713) < 3 and z == 3230) or (abs(y - 667) < 4 and z == 5159):
        return IVORY
    if abs(y - 671) < 5 and abs(z - 4887) < 3 and sx > 530:
        return CREAM
    if 4650 < z < 5100 and 370 < y < 966 and sx < 150 and sz > 90:
        return GLASS if sz < 135 else INK
    if 2635 < z < 2870 and y > 3230 and sy < 145 and sz > 180:
        return 'glass'
    if abs(y - 3725) < 10 and x > 495 and z > 2800:
        return (85, 183, 198) if 2970 < z < 3005 else INK
    if abs(y - 2780) < 2 and sx > 2500 and sz > 130:
        return 'gallery'
    if abs(y - 2763) < 3 and sx > 2500 and sz > 100:
        return INK
    if sx > 2300 and sz > 350 and abs(y - 2715) < 3:
        return 'gallerywall'
    if abs(y - 2686) < 3 and sx > 1300 and sz > 500:
        return 'cabin-roof'
    if abs(y - 2172) < 2 and sx > 1300:
        return 'transom'
    if abs(y - 3200) < 2 and sx > 1300:
        return 'transom'
    if abs(z - 2010) < 65 and 2200 < y < 3500 and 100 < sz < 260 and sx < 180:
        return 'glass'
    if x == 643 and abs(y - 2686) < 2 and sy > 1000:
        return 'doors'
    if (x in (643, 644) and abs(z - 2293) < 3 and sz > 290) or (
            2140 < y < 2180 and 2280 < z < 2360 and sz > 285 and sx < 250):
        return 'door'
    if 1860 < z < 2390 and 1850 < y < 3200 and max(sx, sy, sz) < 90 and max(sx, sy) > 78:
        return GLASS
    if 1900 < y < 3550 and 2250 < z < 2330 and sz < 20:
        return IVORY
    if abs(y - 3208) < 2 and sx > 1000:
        return 'parapet'
    if 2150 < z < 2210 and sx > 2400 and sz < 15:
        return 'deck'
    if abs(y - 1212) < 3 and z == 1871 and sx > 2400:
        return 'lawn'
    if abs(y + 282) < 3 and z == 2444 and sx > 2300:
        return 'deck'

    # Tangerine trees in the lawn and rooftop beds. Leaf cards are separate
    # shells from their branches, which go all the way down to the planter.
    if ((1420 < y < 1860 and x < 620 and 1980 < z < 2450) or
            (2740 < y < 3180 and x < 350 and 2670 < z < 2990)):
        if sz > 180 and sx < 175:
            return TEAK
        t = (x * 17 + y * 7 + z) % 19
        return (50 + t, 115 + t, 55 + t // 2)

    # Guard rails, mast bands, shrouds, stays and deadeyes.
    if 835 < y < 1120 and 1190 < x < 1330 and 1880 < z < 2120:
        return INK if sz > 22 else ROPE
    if 700 < y < 970 and 2150 < z < 3000 and (sx > 1000 or sy < 200 and x > 980):
        return ROPE
    if z > 2950 and y > 1900 and sy > 1000 and sx < 60 and sz > 150:
        return None  # spars and sails are handled separately
    if abs(y - 671) < 5 and x < 4 and z > 2200 and sz < 110:
        return FRAME
    if abs(y - 671) < 3 and z == 3266:
        return TEAK
    if 2380 < z < 2620 and -680 < y < 460 and sx < 18 and sz > 250:
        return IVORY
    if z < 5200 and sx < 10 and sy < 10 and sz > 400:
        return FRAME
    if 1880 < z < 2650 and max(sx, sy) < 145 and sz < 145:
        return IVORY if x > 690 or y > 3190 else None
    if 1800 < z < 1880 and 2000 < y < 3560 and max(sx, sy, sz) < 105:
        return GOLD
    return None


SWATCHES = (IVORY, RED, SCARLET, CREAM, TEAK)


def face_paint(style, triangle):
    x, y, z = [sum(values) / 3 for values in zip(*triangle)]
    if style == 'aft-scroll':
        return RED if all(1296 < abs(v[0]) < 1301 for v in triangle) else IVORY
    if style == 'cabin-roof':
        return 'deck' if all(v[2] > 2630 for v in triangle) else SCARLET
    if style == 'parapet':
        return IVORY
    return style


def make_atlas():
    randomizer = random.Random(479)
    atlas = Image.new('RGB', (1024, 1024), IVORY)

    def timber(size, base, course, plank):
        width, height = size
        panel = Image.new('RGB', size)
        draw = ImageDraw.Draw(panel)
        for y in range(-course // 2, height, course):
            x = -randomizer.randrange(plank)
            while x < width:
                end = x + randomizer.randrange(plank * 3 // 4, plank * 5 // 4)
                offset = randomizer.randint(-7, 7)
                face = tuple(channel + offset for channel in base)
                draw.rectangle((x, y, end, y + course), fill=face)
                draw.line((x, y, end, y), fill=tuple(c - 29 for c in face))
                draw.line((x, y, x, y + course), fill=tuple(c - 22 for c in face))
                draw.line((x + 1, y + 1, end - 1, y + 1), fill=tuple(c + 7 for c in face))
                for _ in range(3):
                    yy = y + randomizer.randrange(2, course)
                    gray = randomizer.randint(-9, 5)
                    points = [(xx, yy + round(math.sin((xx - x) / 21))) for xx in range(x + 2, end, 7)]
                    if len(points) > 1:
                        draw.line(points, fill=tuple(c + gray for c in face))
                x = end
        return panel

    def paste(name, panel):
        left, top, right, bottom = PANELS[name]
        panel = panel.resize((right - left, bottom - top), Image.Resampling.LANCZOS)
        atlas.paste(panel, (left, top))
        # Extrude edge texels to keep mip filtering clear of neighbouring paint.
        for pad in range(1, 5):
            atlas.paste(panel.crop((0, 0, 1, panel.height)), (left-pad, top))
            atlas.paste(panel.crop((panel.width-1, 0, panel.width, panel.height)), (right+pad-1, top))
            atlas.paste(atlas.crop((left-4, top, right+4, top+1)), (left-4, top-pad))
            atlas.paste(atlas.crop((left-4, bottom-1, right+4, bottom)), (left-4, bottom+pad-1))

    paste('hull', timber((1016, 248), (183, 135, 87), 17, 195))
    paste('deck', timber((504, 248), (218, 180, 126), 13, 119))
    hatch = timber((248, 248), (159, 111, 74), 30, 245)
    # Slab-serif numeral on the Soldier Dock's wooden shutter.
    numeral = [(84,76),(116,48),(141,48),(141,183),(157,183),
               (157,197),(92,197),(92,183),(111,183),(111,76),(92,88)]
    draw = ImageDraw.Draw(hatch)
    draw.polygon([(u+2,v+2) for u,v in numeral], fill=(87,44,32))
    draw.polygon(numeral, fill=(145,37,34))
    paste('dock', hatch)
    dome = Image.new('RGB', (248,248), GOLD)
    draw = ImageDraw.Draw(dome)
    for i in range(7):
        draw.pieslice((-110,-110,358,358), i*360/7, (i+.5)*360/7, fill=SCARLET)
    paste('dome', dome)

    pane = Image.new('RGB', (248,248), GLASS)
    draw = ImageDraw.Draw(pane)
    for y in range(248):
        t = y / 248
        draw.line((0,y,247,y), fill=(round(72-43*t),round(146-68*t),round(160-61*t)))
    for x in (0,120,239):
        draw.rectangle((x,0,x+7,248), fill=FRAME)
    for y in (0,112,239):
        draw.rectangle((0,y,248,y+7), fill=FRAME)
    paste('glass',pane)
    lawn = Image.new('RGB',(248,248),LAWN)
    draw = ImageDraw.Draw(lawn)
    for _ in range(8500):
        x,y = randomizer.randrange(248),randomizer.randrange(248)
        shade = randomizer.randint(-12,9)
        draw.line((x,y,x+1,y-2),fill=tuple(c+shade for c in LAWN))
    paste('lawn', lawn)

    transom = Image.new('RGB', (504,248), CREAM)
    draw = ImageDraw.Draw(transom)
    draw.rounded_rectangle((200,85,304,248), radius=48, fill=SCARLET)
    draw.rounded_rectangle((211,96,293,248), radius=38, fill=TEAK)
    draw.ellipse((229,116,275,162),fill=GLASS,outline=FRAME,width=4)
    for y in (125,162,199,236):
        draw.rectangle((200,y,210,y+15), fill=IVORY)
        draw.rectangle((294,y,304,y+15), fill=IVORY)
    for x in (109,395):
        draw.ellipse((x-13,133,x+13,159),fill=GLASS,outline=FRAME,width=3)
    paste('transom',transom)
    wall = Image.new('RGB', (504,152), CREAM)
    trim = ImageDraw.Draw(wall)
    for x in (35,102,188,321,414,482):
        trim.rectangle((x-14,46,x+14,105), fill=FRAME)
        trim.rectangle((x-12,48,x+12,103), fill=GLASS)
        trim.line((x,49,x,103), fill=INK, width=2)
        trim.line((x-12,70,x+12,70), fill=INK, width=2)
    trim.rounded_rectangle((244,46,279,117),radius=15, fill=SCARLET)
    trim.rounded_rectangle((249,51,274,117),radius=10, fill=TEAK)
    for y in (60,78,96,114):
        trim.rectangle((244,y,248,y+7),fill=IVORY)
        trim.rectangle((275,y,279,y+7),fill=IVORY)
    paste('gallerywall',wall)
    door = timber((192,256),(143,94,62),20,230).transpose(Image.Transpose.ROTATE_90)
    trim = ImageDraw.Draw(door)
    trim.ellipse((93,36,163,106), fill=FRAME, outline=GOLD, width=6)
    trim.ellipse((100,43,156,99), fill=GLASS)
    trim.ellipse((187,124,201,138), fill=GOLD)
    paste('door',door)
    doors = Image.new('RGB', (504,170), TEAK)
    for x in (57,186,315,444):
        doors.paste(door.resize((100,140)), (x-50,30))
    paste('doors',doors)
    band = Image.new('RGB',(48,64),IVORY)
    ImageDraw.Draw(band).rectangle((0,15,48,47),fill=RED)
    paste('gallery',band)
    brush = ImageDraw.Draw(atlas)
    for i,color in enumerate(SWATCHES):
        brush.rectangle((32*i, 0, 32*i+31, 18),fill=color)
    out = BytesIO()
    atlas.save(out, 'PNG', optimize=True)
    return out.getvalue()


def project(panel, point, center, extent):
    x, y, z = point
    cx, cy, cz = center
    sx, sy, sz = extent
    if isinstance(panel, tuple):
        return ((SWATCHES.index(panel)*32+16)/1024, 8/1024)
    if panel == 'hull':
        # The courses rise gently towards the stem and transom.
        u, v = (y + 870) / 4520, 1 - (z - 275 * ((y - 1280) / 2250)**2) / 1930
    elif panel in ('deck', 'lawn'):
        u, v = .5 + (y - cy) / sy, .5 + (x - cx) / sx
    elif panel == 'dock':
        u, v = .5 + math.copysign(1,x)*(y-cy)/720, .5 - (z-cz)/720
    elif panel == 'dome':
        u, v = .5 + (x-cx)/sx, .5 + (y-cy)/sy
    elif panel == 'gallery':
        u, v = .5, .5 - (z-cz)/sz
    elif panel == 'doors':
        u, v = .5 + (y-cy)/sy, .5 - (z-cz)/sz
    elif panel == 'gallerywall':
        u = 1 - abs(math.atan2(x, y-1960))/(math.pi/2)
        v = (2196-z)/360
    elif panel == 'door':
        u = .5 + ((y-cy)/sy if sy > sx else (x-cx)/sx)
        v = .5 - (z-cz)/sz
    elif panel == 'transom':
        u, v = .5 + (x-cx)/sx, .5 - (z-cz)/sz
    else:
        # Tangent to the arc of each window on the rounded aft gallery.
        r = math.hypot(cx,cy-2980)
        tangent = (-(cy-2980)/r, cx/r)
        width = max(1, abs(tangent[0])*sx + abs(tangent[1])*sy)
        u = .5 + ((x-cx)*tangent[0]+(y-cy)*tangent[1])/width
        v = .5 - (z-cz)/sz
    left, top, right, bottom = PANELS[panel]
    return ((left+.5 + min(1,max(0,u))*(right-left-1))/1024,
            (top+.5 + min(1,max(0,v))*(bottom-top-1))/1024)


def balcony_railings(model):
    """Turn the library balcony and its roof crown around their original centre."""
    points, normals, faces = [], [], []
    center_y = 3713

    def turn(cx, cy, profile, sides):
        for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
            length = math.hypot(r1-r0, z1-z0)
            base = len(points)
            for step in range(sides):
                angle = math.tau * step / sides
                c, s = math.cos(angle), math.sin(angle)
                normal = (c*(z1-z0)/length, s*(z1-z0)/length, (r0-r1)/length)
                for radius, height in ((r0,z0), (r1,z1)):
                    points.append((cx+radius*c, cy+radius*s, height))
                    normals.append(normal)
            for step in range(sides):
                a = base + step*2
                b = base + ((step+1)%sides)*2
                faces.extend(((a,b,b+1),(a,b+1,a+1)))

    for radius, floor, height, count in ((532,2660,76,40),(207,3250,66,20)):
        turn(0,center_y,[(radius-23,floor-19),(radius+12,floor-19),
                        (radius+12,floor),(radius-23,floor)],64)
        turn(0,center_y,[(radius-11,floor+height-12),(radius+11,floor+height-12),
                        (radius+11,floor+height),(radius-11,floor+height),
                        (radius-11,floor+height-12)],64)
        for step in range(count):
            angle = math.tau*step/count
            turn(radius*math.cos(angle),center_y+radius*math.sin(angle),
                 [(8,floor),(7,floor+height-12)],6)
    # Broad deck planks already close the floor underneath the gallery.
    model.primitive(points,normals,faces,model.material('Ivory library balustrade',IVORY))


def decorate_hull(model):
    body = model.scene['meshes'][0]['primitives'][0]
    vertices = model.read(body['attributes']['POSITION'])
    normals = model.read(body['attributes']['NORMAL'])
    colors = model.read(body['attributes']['COLOR_0'])
    indices = model.read(body['indices'])
    faces = [tuple(row[0] for row in indices[i:i+3]) for i in range(0,len(indices),3)]
    textured_faces = set()
    tex_vertices, tex_normals, tex_uv, tex_faces = [], [], [], []
    bow_found = False
    encoded = {}
    for island in welded_parts(vertices, faces):
        vertex_ids = {i for face in island for i in face}
        points = [vertices[i] for i in vertex_ids]
        bounds = [(min(axis),max(axis)) for axis in zip(*points)]
        center = [(lo+hi)/2 for lo,hi in bounds]
        extent = [hi-lo for lo,hi in bounds]
        style = shell_style(center, extent)
        if style is None:
            continue
        if style == 'bow':
            # The recessed shield is surrounded by an actual raised moulding.
            # The STL shares positions at their seam but has split normals and
            # separate vertex indices. Give the lip (including its thickness)
            # ivory paint, then fill only the large inset surface in enamel.
            for patch in welded_parts(range(len(vertices)), island):
                ids = {i for face in patch for i in face}
                span = max(vertices[i][0] for i in ids) - min(vertices[i][0] for i in ids)
                inset = 2350 < span < 2430
                rgb = RED if inset else IVORY
                color = tuple(round(linear(c)*255) for c in rgb) + (255,)
                for i in ids:
                    colors[i] = color
                bow_found |= inset
            continue
        if style in ('brass-boss','black-wale'):
            # Preserve the extrusion behind the plating. A small stand-off
            # keeps the coloured cap and rubbing strake proud of curved planks.
            amount = 8 if style == 'brass-boss' else 3
            for i in vertex_ids:
                x,y,z = vertices[i]
                if style == 'black-wale':
                    vertices[i] = (x + math.copysign(amount,x),y,z)
                else:
                    nx, ny = center[0], center[1]-80
                    length = math.hypot(nx,ny)
                    vertices[i] = (x+amount*nx/length,y+amount*ny/length,z)
            style = GOLD if style == 'brass-boss' else INK
        if style == 'gun-barrel':
            # The repeated cap normal follows the bore even on the angled
            # aft guns. Seat the dark muzzle just ahead of its ivory gunport.
            axis_candidates = {}
            for face in island:
                a,b,c = (vertices[i] for i in face)
                u = [p-q for p,q in zip(b,a)]
                v = [p-q for p,q in zip(c,a)]
                n = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
                length = math.hypot(*n)
                if length and n[0]*center[0] > .70 * length * abs(center[0]):
                    unit = tuple(round(k/length,2) for k in n)
                    axis_candidates[unit] = axis_candidates.get(unit,0)+1
            axis = max(axis_candidates, key=axis_candidates.get)
            scale = math.hypot(*axis)
            axis = tuple(v/scale for v in axis)
            distances = {i:sum(a*b for a,b in zip(vertices[i],axis)) for i in vertex_ids}
            back = min(distances.values())
            for i,d in distances.items():
                vertices[i] = tuple(v - n*(d-back)*.69 for v,n in zip(vertices[i],axis))
            style = INK
        if isinstance(style, tuple):
            if style not in encoded:
                encoded[style] = tuple(round(linear(c)*255) for c in style) + (255,)
            for i in vertex_ids:
                colors[i] = encoded[style]
            continue
        remap = {}
        for source_face in island:
            triangle = [vertices[i] for i in source_face]
            paint = face_paint(style, triangle)
            face = []
            for i in source_face:
                key = i, paint
                if key not in remap:
                    remap[key] = len(tex_vertices)
                    tex_vertices.append(vertices[i])
                    tex_normals.append(normals[i])
                    tex_uv.append(project(paint, vertices[i], center, extent))
                face.append(remap[key])
            tex_faces.append(face)
            textured_faces.add(source_face)
    if not bow_found:
        raise ValueError('Sunny bow plating not found in the sculpt')
    # Preserve the source vertex numbering for the figurehead and rigging stages.
    body['attributes']['POSITION'] = model.accessor(vertices,'VEC3')
    body['attributes']['COLOR_0'] = model.accessor(colors,'VEC4',5121,normalized=True)
    keep = [(i,) for face in faces if face not in textured_faces for i in face]
    body['indices'] = model.accessor(keep,'SCALAR',5125,target=34963)
    view = model.view(make_atlas())
    images = model.scene.setdefault('images', [])
    textures = model.scene.setdefault('textures', [])
    images.append({'name':'Sunny hull paint, decking and windows','bufferView':view,'mimeType':'image/png'})
    textures.append({'source':len(images)-1})
    material = model.material('Painted shipwright timber and enamel',(255,255,255))
    mat = model.scene['materials'][material]
    mat['doubleSided'] = True
    mat['pbrMetallicRoughness']['baseColorTexture'] = {'index':len(textures)-1}
    primitive = model.primitive(tex_vertices,tex_normals,tex_faces,material)
    primitive['attributes']['TEXCOORD_0'] = model.accessor(tex_uv,'VEC2')
    balcony_railings(model)
