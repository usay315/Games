# Blender でユウ（A クール／B ポップ）の3Dモデルを作り、.glb に書き出すスクリプト
# 使い方：python build_yu.py -- A ../../models/yu_a.glb   （bpy が入った Python で実行）
#
# ・座標はゲーム（three.js）と同じ考え方で書き、最後に Blender の向き（Z が上）に直す
#   ゲーム：x＝キャラの右、y＝上、z＝うしろ（キャラは -z を向く）
# ・骨の位置は js/avatar.js と同じ計算（STYLES.street とユウの体格）
# ・パーツ名は「グループ__名前」。ゲームはグループを見て、どの骨にくっつけるかを決める
#   （torso, neck, armR, armL, legR, legL, head, handR, handL, footR, footL, chest, rLA）
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
VAR = (ARGS[0] if ARGS else 'A').upper()
OUT = ARGS[1] if len(ARGS) > 1 else f'yu_{VAR.lower()}.glb'

# ---------- 寸法（js/avatar.js と同じ） ----------
S = dict(head=1.28, len=0.95, leg=1.2, thick=1.1)
L, T, HS, LEG = S['len'], S['thick'], S['head'], S['leg']
HEAD_R = 0.19
DEF = [
    ('hips', None, 0, 0.93, 0), ('spine', 'hips', 0, 0.1, 0), ('chest', 'spine', 0, 0.16, 0),
    ('neck', 'chest', 0, 0.2, 0), ('head', 'neck', 0, 0.09, 0),
    ('rUA', 'chest', 0.19, 0.13, 0), ('rLA', 'rUA', 0, -0.26, 0), ('rH', 'rLA', 0, -0.24, 0),
    ('lUA', 'chest', -0.19, 0.13, 0), ('lLA', 'lUA', 0, -0.26, 0), ('lH', 'lLA', 0, -0.24, 0),
    ('rUL', 'hips', 0.09, -0.05, 0), ('rLL', 'rUL', 0, -0.41, 0), ('rF', 'rLL', 0, -0.41, 0),
    ('lUL', 'hips', -0.09, -0.05, 0), ('lLL', 'lUL', 0, -0.41, 0), ('lF', 'lLL', 0, -0.41, 0),
]
ANKLE = 0.06 * T
J = {}
for n, par, x, y, z in DEF:
    if n == 'hips': loc = Vector((0, (0.05 + 0.82 * LEG) * L + ANKLE, 0))
    elif n in ('rLL', 'lLL', 'rF', 'lF'): loc = Vector((x * T, y * L * LEG, z))
    else: loc = Vector((x * T, y * L, z))
    J[n] = (J[par] + loc) if par else loc
HC = J['head'] + Vector((0, 0.15 * HS, 0))      # 頭の中心
def H(x, y, z):                                 # 頭の骨からの位置（いまの形の数字）→ ゲームの座標
    return J['head'] + Vector((x, y, z)) * HS

# ---------- 色 ----------
NEON = dict(yellow=0xd7ff1f, pink=0xff2e88, mint=0x2affc6, orange=0xff8a00, black=0x17171f)
SKIN, WHITE = 0xffd9b8, 0xffffff
if VAR == 'A':
    C = dict(hair=0x1c2233, hair2=NEON['mint'], top=NEON['yellow'], pocket=0xc3e612, accent=NEON['black'], bottoms=NEON['black'],
             sock=WHITE, sockStripe=NEON['mint'], shoe=NEON['black'], sole=WHITE, shoeAccent=NEON['mint'], band=NEON['pink'])
else:
    C = dict(hair=0x3a2418, hair2=NEON['orange'], top=NEON['black'], accent=NEON['yellow'], bottoms=NEON['black'],
             sock=NEON['pink'], sockStripe=WHITE, shoe=WHITE, sole=NEON['black'], shoeAccent=NEON['pink'], band=NEON['yellow'],
             cap=NEON['pink'], brim=NEON['black'])

def lin(h):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(((h >> 16) & 255) / 255), f(((h >> 8) & 255) / 255), f((h & 255) / 255), 1.0)
def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)
def mix(h1, h2, t):
    a, b = lin(h1), lin(h2)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(4))

def bv(p): return Vector((p[0], -p[2], p[1]))   # ゲーム → Blender
def tv(v): return Vector((v.x, v.z, -v.y))      # Blender → ゲーム

# ---------- 形づくりの道具 ----------
def finish(ob, color):
    """モディファイアを確定し、頂点に色を塗る。color は色(hex) か、ゲーム座標→色 の関数"""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    bpy.data.meshes.remove(old)
    me.name = ob.name
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        c = color(tv(v.co)) if callable(color) else color
        ca.data[i].color = lin(c) if isinstance(c, int) else c
    me.color_attributes.active_color = ca
    for poly in me.polygons: poly.use_smooth = True
    return ob

def new_obj(name, me):
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob

def chain(name, pts, radii, color, subdiv=2):
    """関節の位置と太さから、なめらかな体・服をつくる（スキン＋細分化）"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([bv(p) for p in pts], [(i, i + 1) for i in range(len(pts) - 1)], [])
    ob = new_obj(name, me)
    sk = ob.modifiers.new('skin', 'SKIN')
    sk.use_smooth_shade = True
    data = me.skin_vertices[0].data
    for i, r in enumerate(radii):
        data[i].radius = r if isinstance(r, tuple) else (r, r)
    data[0].use_root = True
    if subdiv:
        sub = ob.modifiers.new('sub', 'SUBSURF')
        sub.levels = sub.render_levels = subdiv
    return finish(ob, color)

def rot3(rx=0, ry=0, rz=0):  # three.js の Euler 'XYZ' と同じ順番
    return Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rz, 4, 'Z')

def prim(name, kind, center, size, rot=(0, 0, 0), color=WHITE, subdiv=0, keep=None, **kw):
    """基本の形（球・円すい・円柱・箱・ドーナツ）を、ゲーム座標で置く。keep(ローカル座標)→False の頂点は消す"""
    bm = bmesh.new()
    swap = True
    if kind == 'sphere': bmesh.ops.create_uvsphere(bm, u_segments=kw.get('u', 28), v_segments=kw.get('v', 18), radius=1)
    elif kind == 'cone': bmesh.ops.create_cone(bm, cap_ends=True, segments=kw.get('seg', 14), radius1=1, radius2=kw.get('r2', 0.0), depth=2)
    elif kind == 'cyl': bmesh.ops.create_cone(bm, cap_ends=kw.get('caps', True), segments=kw.get('seg', 20), radius1=1, radius2=1, depth=2)
    elif kind == 'cube': bmesh.ops.create_cube(bm, size=2)
    elif kind == 'torus':
        swap = False
        R, r, seg, rs, arc = kw.get('R', 1), kw.get('r', 0.2), kw.get('seg', 28), kw.get('rs', 10), kw.get('arc', 2 * math.pi)
        closed = abs(arc - 2 * math.pi) < 1e-6
        rings = []
        for i in range(seg if closed else seg + 1):
            a = arc * i / seg
            rings.append([bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
                          for b in [2 * math.pi * j / rs for j in range(rs)]])
        for i in range(seg):
            r0, r1 = rings[i], rings[(i + 1) % len(rings)]
            for j in range(rs): bm.faces.new((r0[j], r0[(j + 1) % rs], r1[(j + 1) % rs], r1[j]))
    if keep:
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(Vector((v.co.x, v.co.z, v.co.y)) if swap else v.co)], context='VERTS')
    M = Matrix.Translation(Vector(center)) @ rot3(*rot) @ Matrix.Diagonal((*size, 1))
    for v in bm.verts:
        p = Vector((v.co.x, v.co.z, v.co.y)) if swap else v.co.copy()  # 円すい・円柱の軸（Z）→ ゲームの y
        v.co = bv(M @ p)
    # 軸の入れかえ（円すい・円柱の Z → y）は鏡うつしになり面の表裏が逆になるので、もとに戻す
    if swap: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    else: bm.normal_update(); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = new_obj(name, me)
    if subdiv:
        sub = ob.modifiers.new('sub', 'SUBSURF')
        sub.levels = sub.render_levels = subdiv
    return finish(ob, color)

def lerp(a, b, t): return a + (b - a) * t

# ---------- 体（AとB共通） ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
hy, sy, cy = J['hips'].y, J['spine'].y, J['chest'].y
TORSO = [(hy - 0.12 * L, (0.115 * T, 0.085 * T)), (hy, (0.15 * T, 0.108 * T)), (sy + 0.02, (0.138 * T, 0.1 * T)),
         (cy + 0.02, (0.158 * T, 0.112 * T)), (cy + 0.11 * L, (0.163 * T, 0.112 * T)), (cy + 0.175 * L, (0.07 * T, 0.065 * T))]
# 服の下にかくれる体は、服と同じ色にしておく（動いて少しはみ出しても目立たない）
chain('torso__body', [Vector((0, y, 0)) for y, _ in TORSO], [r for _, r in TORSO], lambda p: C['bottoms'] if p.y < hy + 0.03 else C['top'])
chain('neck__neck', [Vector((0, cy + 0.15 * L, 0)), Vector((0, J['head'].y + 0.05 * HS, 0))], [0.052 * T, 0.05 * T], SKIN)
for s, sx in (('R', 1), ('L', -1)):
    k = s.lower()
    chain(f'arm{s}__arm', [J[k + 'UA'], J[k + 'LA'], J[k + 'H']], [0.05 * T, 0.043 * T, 0.034 * T], lambda p: C['top'] if VAR == 'A' or p.y > J['rH'].y + 0.03 else SKIN)
    knee_y = J[k + 'LL'].y
    chain(f'leg{s}__leg', [J[k + 'UL'] + Vector((0, 0.03, 0)), J[k + 'LL'], J[k + 'F']], [0.08 * T, 0.06 * T, 0.042 * T], lambda p, ky=knee_y: C['bottoms'] if p.y > ky + 0.68 * (J['rUL'].y - ky) else SKIN)  # ショートパンツの範囲（太ももの上の方）だけ
    # 手（親指つきのミトン）
    w = J[k + 'H']
    prim(f'hand{s}__palm', 'cube', w + Vector((0, -0.045 * T, 0)), (0.034 * T, 0.05 * T, 0.022 * T), color=SKIN, subdiv=2)
    prim(f'hand{s}__thumb', 'sphere', w + Vector((-sx * 0.03 * T, -0.032 * T, -0.022 * T)), (0.016 * T, 0.024 * T, 0.016 * T), color=SKIN)
# 頭・耳・鼻
prim('head__head', 'sphere', HC, (HEAD_R * HS, HEAD_R * 1.04 * HS, HEAD_R * 0.96 * HS), color=SKIN, u=40, v=24)
for sx in (1, -1):
    prim('head__ear', 'sphere', H(sx * HEAD_R * 0.98, 0.15, 0.01), (0.026 * HS, 0.042 * HS, 0.038 * HS), color=SKIN)
prim('head__nose', 'sphere', H(0, 0.095, -0.176), (0.022 * HS, 0.02 * HS, 0.022 * HS), color=SKIN)

# ---------- 服（上） ----------
def side_stripe(p):  # ジャージの横のライン
    return C['accent'] if math.atan2(abs(p.x), abs(p.z) / 0.72 + 1e-6) > 1.22 else C['top']
loose = 1.12 if VAR == 'A' else 1.07
top_color = C['top'] if VAR == 'A' else side_stripe
HEM = hy - (0.09 if VAR == 'A' else 0.055) * L  # すそ（パーカーは長め）
SHELL = [(HEM, 1.0), (sy + 0.02, 1.0), (cy + 0.02, 1.0), (cy + 0.11 * L, 1.0)]
radius_at = {y: r for y, r in TORSO}
def shell_r(y):
    ys = [t[0] for t in TORSO]
    for i in range(len(ys) - 1):
        if ys[i] <= y <= ys[i + 1]:
            u = (y - ys[i]) / (ys[i + 1] - ys[i]); a, b = TORSO[i][1], TORSO[i + 1][1]
            return (lerp(a[0], b[0], u), lerp(a[1], b[1], u))
    return TORSO[0][1]
shell_pts = [Vector((0, y, 0)) for y, _ in SHELL] + [Vector((0, cy + 0.165 * L, 0))]
shell_rad = [(shell_r(y)[0] * loose + 0.012, shell_r(y)[1] * loose + 0.012) for y, _ in SHELL] + [(0.08 * T, 0.072 * T)]
chain('torso__top', shell_pts, shell_rad, top_color)
for s, sx in (('R', 1), ('L', -1)):
    k = s.lower()
    a, e, w = J[k + 'UA'] + Vector((0, 0.01, 0)), J[k + 'LA'], J[k + 'H'] + Vector((0, 0.018, 0))
    if VAR == 'A':
        sleeve = C['top']
    else:  # ジャージのそでのライン
        def sleeve(p, a=a, w=w):
            t = (a.y - p.y) / (a.y - w.y)
            return C['accent'] if (0.3 < t < 0.35) or (0.72 < t < 0.77) else C['top']
    chain(f'arm{s}__sleeve', [a, e, w], [0.064 * T, 0.058 * T, 0.05 * T], sleeve)
    prim(f'arm{s}__cuff', 'torus', w, (1, 1, 1), rot=(math.pi / 2, 0, 0), color=C['accent'], R=0.048 * T, r=0.012 * T)
front = -(0.112 * T * loose + 0.012)
if VAR == 'A':
    # パーカー：すそのリブ・ポケット・ひも・フード
    prim('torso__hem', 'torus', Vector((0, HEM, 0)), (1, 1, 0.74), rot=(math.pi / 2, 0, 0), color=C['accent'], R=0.165 * T * loose + 0.012, r=0.018 * T, seg=36)
    prim('torso__pocket', 'cube', Vector((0, sy - 0.005, -(0.1 * T * loose + 0.02))), (0.095 * T, 0.045 * T, 0.012), color=C['pocket'], subdiv=1)
    for sx in (1, -1):
        prim('chest__string', 'cyl', Vector((sx * 0.03 * T, cy + 0.08 * L, front - 0.006)), (0.006, 0.06, 0.006), color=C['accent'], seg=8)
    prim('chest__hood', 'torus', Vector((0, cy + 0.155 * L, 0.055 * T)), (1.05, 1, 1), rot=(math.pi / 2 - 0.55, 0, 0), color=C['top'], R=0.09 * T, r=0.045 * T, arc=math.pi, seg=20)
    # 首にかけたヘッドホン
    prim('chest__phoneBand', 'torus', Vector((0, cy + 0.175 * L, 0)), (1.05, 1, 1), rot=(math.pi / 2 + 0.25, 0, 0), color=NEON['black'], R=0.095 * T, r=0.016 * T, arc=math.pi, seg=20)
    for sx in (1, -1):
        prim('chest__phoneCup', 'cyl', Vector((sx * 0.082 * T, cy + 0.145 * L, -0.07 * T)), (0.05 * T, 0.02 * T, 0.05 * T), rot=(math.pi / 2 - 0.5, 0, sx * 0.35), color=NEON['pink'], subdiv=1)
else:
    # ジャージ：立ちえり・ファスナー
    prim('chest__collar', 'cyl', Vector((0, cy + 0.18 * L, 0)), (0.075 * T, 0.03, 0.066 * T), color=C['top'], caps=False)
    prim('chest__zip', 'cube', Vector((0, cy + 0.06 * L, front - 0.002)), (0.0045, 0.11 * L, 0.004), color=0x55555f)
    prim('chest__zipPull', 'cube', Vector((0.008, cy + 0.15 * L, front - 0.006)), (0.01, 0.016, 0.005), color=C['accent'], subdiv=1)

# ---------- 服（下）・くつ・リストバンド ----------
chain('torso__shorts', [Vector((0, hy - 0.12 * L, 0)), Vector((0, hy + 0.02, 0))], [(0.122 * T, 0.094 * T), (0.16 * T, 0.118 * T)], C['bottoms'])
for s, sx in (('R', 1), ('L', -1)):
    k = s.lower()
    top, knee, ank = J[k + 'UL'] + Vector((0, 0.035, 0)), J[k + 'LL'], J[k + 'F']
    chain(f'leg{s}__shorts', [top, top.lerp(knee, 0.32)], [0.086 * T, 0.078 * T], C['bottoms'])
    s0 = knee.lerp(ank, 0.12)
    def sock(p, s0=s0, ank=ank):
        t = (s0.y - p.y) / (s0.y - ank.y)
        return C['sockStripe'] if (0.06 < t < 0.13) or (0.18 < t < 0.25) else C['sock']
    chain(f'leg{s}__sock', [s0, ank + Vector((0, 0.02, 0))], [0.064 * T, 0.048 * T], sock)
    # 厚底のハイカットスニーカー
    prim(f'foot{s}__shoe', 'cube', ank + Vector((0, -0.005, -0.05 * T)), (0.06 * T, 0.05 * T, 0.13 * T), color=C['shoe'], subdiv=2)
    prim(f'foot{s}__sole', 'cube', ank + Vector((0, -0.042 * T, -0.05 * T)), (0.068 * T, 0.022 * T, 0.14 * T), color=C['sole'], subdiv=2)
    prim(f'foot{s}__collar', 'cyl', ank + Vector((0, 0.035 * T, 0.004)), (0.057 * T, 0.05 * T, 0.057 * T), color=C['shoe'], subdiv=1)
    prim(f'foot{s}__line', 'cube', ank + Vector((sx * 0.061 * T, -0.004, -0.045 * T)), (0.004, 0.014 * T, 0.085 * T), color=C['shoeAccent'], subdiv=1)
    prim(f'foot{s}__lace', 'cube', ank + Vector((0, 0.04 * T, -0.1 * T)), (0.03 * T, 0.008, 0.04 * T), rot=(-0.5, 0, 0), color=WHITE if VAR == 'A' else NEON['pink'], subdiv=1)
wrist = J['rLA'].lerp(J['rH'], 0.82)
prim('rLA__band', 'torus', wrist, (1, 1, 1), rot=(math.pi / 2, 0, 0), color=C['band'], R=0.05 * T, r=0.016 * T)

# ---------- 髪（2色のグラデーション：根元 → 毛先） ----------
def hair_tip(base, tip):
    d = tip - base
    return lambda p: mix(C['hair'], C['hair2'], smooth(0.35, 1.0, (p - base).dot(d) / d.length_squared))
def clump(name, base, direction, r, h, flat=(1, 1)):
    """毛の房：根元 base から direction の向きに長さ h、太さ r の円すい"""
    d = direction.normalized()
    q = Vector((0, 1, 0)).rotation_difference(d)
    e = q.to_euler('XYZ')
    center = base + d * (h / 2)
    # three.js の Euler 'XYZ'（Rx@Ry@Rz）と、mathutils の 'XYZ' は順番がちがうので、行列を直接つかう
    M = Matrix.Translation(center) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((r * flat[0], h / 2, r * flat[1], 1))
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=1, radius2=0.0, depth=2)
    for v in bm.verts:
        v.co = bv(M @ Vector((v.co.x, v.co.z, v.co.y)))
    bmesh.ops.reverse_faces(bm, faces=bm.faces)  # 軸の入れかえで逆になった表裏を戻す
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = new_obj(name, me)
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = 1
    return finish(ob, hair_tip(base, base + d * h))

hairC = lambda p: C['hair']
def cap_part(name, r, y0, ofs=(0, 0.015, 0.012), sc=(1, 1.04, 0.98), color=None):
    prim(name, 'sphere', HC + Vector(ofs) * HS, (r * HS * sc[0], r * HS * sc[1], r * HS * sc[2]), color=color or C['hair'], u=36, v=20, keep=lambda v: v.y > y0)

if VAR == 'A':
    # ウルフカット：てっぺん → 段のついたえりあし・横 → とがった前髪
    cap_part('head__hairCap', HEAD_R * 1.07, -0.05)
    prim('head__hairBack', 'sphere', HC + Vector((0, 0, 0.01)) * HS, (HEAD_R * 1.05 * HS, HEAD_R * 1.08 * HS, HEAD_R * 1.03 * HS), color=C['hair'], keep=lambda v: v.z > -0.1 and -0.75 < v.y < 0.2)
    for x, y, z, tx, tz in [(-0.1, 0.03, 0.15, -0.35, 0.5), (0, 0.0, 0.17, 0, 0.55), (0.1, 0.03, 0.15, 0.35, 0.5), (-0.17, 0.06, 0.05, -0.55, 0.1), (0.17, 0.06, 0.05, 0.55, 0.1), (-0.15, 0.04, 0.11, -0.45, 0.35), (0.15, 0.04, 0.11, 0.45, 0.35)]:
        clump('head__wolf', H(x, y + 0.07, z), Vector((tx, -1, tz)), 0.05 * HS, 0.19 * HS, (1.1, 0.8))
    for x, tilt in [(-0.11, -0.3), (-0.04, -0.1), (0.04, 0.1), (0.11, 0.3)]:
        clump('head__bangs', H(x, 0.31, -0.15), Vector((tilt, -1, -0.35)), 0.045 * HS, 0.13 * HS, (1.4, 0.55))
    for sx in (1, -1):
        clump('head__side', H(sx * 0.172, 0.2, -0.035), Vector((sx * 0.1, -1, 0.05)), 0.04 * HS, 0.13 * HS, (0.7, 1))
else:
    # うしろ向きキャップ＋ツンツン（キャップの下からはみ出す）
    cap_part('head__hairCap', HEAD_R * 1.06, -0.1)
    prim('head__cap', 'sphere', HC + Vector((0, 0.025, 0.005)) * HS, (HEAD_R * 1.1 * HS, HEAD_R * 1.08 * HS, HEAD_R * 1.12 * HS), color=C['cap'], keep=lambda v: v.y > 0.22)
    prim('head__brim', 'cyl', HC + Vector((0, 0.09, 0.17)) * HS, (0.15 * HS, 0.007 * HS, 0.135 * HS), rot=(0.18, 0, 0), color=C['brim'], keep=lambda v: v.z > 0.0)
    prim('head__button', 'sphere', HC + Vector((0, 0.235, 0)) * HS, (0.018 * HS,) * 3, color=C['brim'])
    for dx, dy, dz in [(0, 0.25, 0.97), (0.45, 0.2, 0.87), (-0.45, 0.2, 0.87), (0.8, 0.15, 0.5), (-0.8, 0.15, 0.5)]:
        d = Vector((dx, dy * 1.04, dz * 0.98)).normalized()
        clump('head__spike', HC + d * HEAD_R * 0.92 * HS, d + Vector((0, -0.35, 0)), 0.05 * HS, 0.15 * HS, (1, 0.8))
    for x, tilt in [(-0.1, -0.35), (0, 0), (0.1, 0.35)]:
        clump('head__fringe', H(x, 0.3, -0.155), Vector((tilt, -1, -0.6)), 0.045 * HS, 0.13 * HS, (1.3, 0.7))
    for sx in (1, -1):
        clump('head__side', H(sx * 0.172, 0.2, -0.035), Vector((sx * 0.1, -1, 0.05)), 0.04 * HS, 0.12 * HS, (0.7, 1))

# ---------- 書き出し ----------
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_vertex_color='ACTIVE', export_materials='NONE', export_texcoords=False)
nv = sum(len(o.data.vertices) for o in bpy.data.objects if o.type == 'MESH')
print(f'OK {VAR} -> {OUT}  parts={len(bpy.data.objects)} verts={nv}')
