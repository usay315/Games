# ユウ（A クール）を「Blender 前提」でゼロから作る上限テスト：頭〜肩（顔・髪・パーカーの首まわり・ヘッドホン）
# 使い方：python build_bust.py -- ../../models/yu_bust.glb   （bpy と scikit-image が入った Python で実行）
#
# ・Blender の座標で書く：Z が上、キャラは +Y を向く、+X がキャラの右手側（glTF にすると -Z 向き＝ゲームと同じ）
# ・頭：球を数式でなめらかに変形（あご・ほっぺ・後頭部・鼻）。顔は正面から貼る絵（ゲーム側で描く）用に UV を持つ
# ・髪：房を1本ずつ、頭の形にそって流れる「先がとがった平たいチューブ」で作る（ウルフカット・内側ミントのツートン）
# ・服：数式の形（距離の場）をなめらかにつなげて、マーチングキューブで面にする（ゆったりしたパーカー・フード）
# ・影：すきまの暗さ（AO）を頂点の色に焼きこむ → 軽いのに立体感が出る
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from skimage.measure import marching_cubes

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else 'yu_bust.glb'
for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)

# ---------- 寸法（ゲームの骨の位置：js/avatar.js の street スタイル＋ユウの体格と同じ） ----------
HC = Vector((0, 0, 1.722))    # 頭の中心（ゲームの骨より少し下げて首を短く見せる）
R0 = 0.24                     # 頭の大きさ
NECK_Z, CHEST_Z, SHOULDER_X, SHOULDER_Z = 1.4853, 1.2953, 0.209, 1.4188

# ---------- 色 ----------
NEON = dict(yellow=0xd7ff1f, pink=0xff2e88, mint=0x2affc6, orange=0xff8a00, black=0x17171f)
SKIN, WHITE = 0xffd9b8, 0xffffff
HAIR, HAIR_HI = 0x1c2233, 0x2c3a5e
def lin(h):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return np.array([f(((h >> 16) & 255) / 255), f(((h >> 8) & 255) / 255), f((h & 255) / 255)])
def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)
def mixc(a, b, t): return lin(a) * (1 - t) + lin(b) * t

PARTS = []   # (名前, 頂点, 面, 頂点ごとの色(線形RGB), UV or None)
def add_part(name, verts, faces, cols, uvs=None):
    PARTS.append((name, [Vector(v) for v in verts], faces, np.array(cols, dtype=float), uvs))

# ---------- チューブ（髪の房・ひも・ヘッドホンのバンド） ----------
def catmull(ctrl, n):
    P = [Vector(c) for c in ctrl]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    segs = len(P) - 3
    for i in range(n):
        u = i / (n - 1) * segs
        k = min(int(u), segs - 1); t = u - k
        p0, p1, p2, p3 = P[k], P[k + 1], P[k + 2], P[k + 3]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
    return out

def tube(pts, prof, up_fn, seg=12, cup=0.0):
    """pts：通り道、prof(t)→(横はば, 厚み)、up_fn(p)→厚みの向き。返り値：頂点・面・各頂点の t"""
    n = len(pts); V, F, TT = [], [], []
    for i in range(n):
        tan = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        up = up_fn(pts[i])
        N = (up - tan * up.dot(tan)).normalized()
        B = tan.cross(N)
        t = i / (n - 1)
        w, h = prof(t)
        for k in range(seg):
            a = 2 * math.pi * k / seg
            s, c = math.cos(a), math.sin(a)
            V.append(pts[i] + B * (w * s) + N * (h * c - cup * w * (s * s - 0.5)))
            TT.append(t)
    for i in range(n - 1):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            F.append((a, a + seg, b + seg, b))
    c0 = len(V); V.append(pts[0]); TT.append(0.0)
    for k in range(seg): F.append((c0, k, (k + 1) % seg))
    c1 = len(V); V.append(pts[-1]); TT.append(1.0)
    base = (n - 1) * seg
    for k in range(seg): F.append((c1, base + (k + 1) % seg, base + k))
    return V, F, TT

# ---------- 頭：球を変形 ----------
def head_shape(d):
    x, y, z = d.x, d.y, d.z
    p = Vector((x, y * 1.02, z * 0.98))
    s = smooth(0.05, -1.0, z)                                   # 下ほど 1
    p.x *= 1 - 0.20 * s                                         # あごに向かって細く（子どもらしく丸め）
    p.z *= 1 - 0.10 * s                                         # 顔の下半分を短く
    if y < 0: p.y *= 1 - 0.42 * s                               # 後頭部の下は首へ向かってすぼまる
    if y > 0: p.y *= 1 - 0.10 * smooth(0.45, 1.0, y)            # 顔の正面は少し平らに
    front = smooth(-0.1, 0.6, y)
    p.z -= 0.035 * math.exp(-(x * x) / 0.10) * smooth(-0.45, -1.0, z) * front   # あご（小さく丸く）
    p.y += 0.03 * math.exp(-(x * x) / 0.10) * smooth(-0.55, -1.0, z) * front
    cheek = math.exp(-((abs(x) - 0.5) ** 2) / 0.06 - ((z + 0.5) ** 2) / 0.05) * smooth(0.1, 0.7, y)
    p += d * 0.085 * cheek                                       # ぷっくりほっぺ
    nose = math.exp(-(x * x) / 0.006 - ((z + 0.45) ** 2) / 0.010) * smooth(0.75, 0.98, y)
    p += Vector((0, 1, -0.25)).normalized() * 0.055 * nose      # 小さい鼻
    brow = math.exp(-(x * x) / 0.5 - ((z + 0.02) ** 2) / 0.02) * smooth(0.5, 0.95, y)
    p += d * 0.012 * brow                                       # まゆの骨（ほんの少し）
    return p

FACE_W, FACE_ZC = 1.0, -0.2   # 顔の絵を貼る範囲（頭の大きさ基準）
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=112, v_segments=84, radius=1.0)
dirs = [v.co.normalized() for v in bm.verts]
hv, huv = [], []
for d in dirs:
    p = head_shape(d)
    hv.append(HC + p * R0)
    huv.append((0.5 - p.x / (2 * FACE_W), 0.5 + (p.z - FACE_ZC) / (2 * FACE_W)))
hf = [tuple(v.index for v in f.verts) for f in bm.faces]
bm.free()
add_part('head__head', hv, hf, [lin(WHITE)] * len(hv), huv)
head_bvh = BVHTree.FromPolygons(hv, hf)

def surf_r(d):
    hit = head_bvh.ray_cast(HC, d, 2.0)
    return (hit[0] - HC).length if hit[0] is not None else R0

# 耳
for side in (1, -1):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=18, radius=1.0)
    V = []
    for v in bm.verts:
        q = v.co.copy()
        if q.x > 0: q.x -= 0.75 * math.exp(-(q.y * q.y + (q.z + 0.1) ** 2) / 0.35)   # 耳のくぼみ
        q = Vector((q.x * 0.018, q.y * 0.040, q.z * 0.056))
        q = Matrix.Rotation(math.radians(-14), 3, 'X') @ q
        q.x *= side
        V.append(HC + Vector((side * 0.905 * R0, -0.06 * R0, -0.36 * R0)) + q)
    F = [tuple(v.index for v in f.verts) for f in bm.faces]
    if side < 0: F = [tuple(reversed(f)) for f in F]
    bm.free()
    add_part(f'head__ear{"R" if side > 0 else "L"}', V, F, [lin(SKIN)] * len(V))

# 首
pts = [Vector((0, 0.004, z)) for z in np.linspace(1.34, 1.64, 12)]
V, F, TT = tube(pts, lambda t: (0.062 - 0.004 * t, 0.058 - 0.003 * t), lambda p: Vector((0, 1, 0)), seg=32)
add_part('neck__neck', V, F, [lin(SKIN)] * len(V))

# ---------- 髪 ----------
def sph(phi, th, r):
    phi, th = math.radians(phi), math.radians(th)
    return HC + Vector((math.sin(th) * math.sin(phi), math.sin(th) * math.cos(phi), math.cos(th))) * R0 * r

def hairline(phi):
    a = abs(((phi + 180) % 360) - 180)
    xs, ys = [0, 55, 95, 130, 180], [58, 82, 100, 128, 150]
    for i in range(len(xs) - 1):
        if a <= xs[i + 1]:
            t = (a - xs[i]) / (xs[i + 1] - xs[i])
            return ys[i] + (ys[i + 1] - ys[i]) * t
    return ys[-1]
def ang(d):
    return math.degrees(math.atan2(d.x, d.y)), math.degrees(math.acos(max(-1, min(1, d.z))))
def cap_off(s):   # 髪のボリューム（s：てっぺん 0 → 生えぎわ 1）
    return 0.0015 + 0.028 * (1 - smooth(0.62, 1.0, s)) ** 1.3

# 髪の土台：てっぺんから生えぎわの線まで、なめらかなふちで作る
NI, NJ = 34, 96
CV, CF = [], []
for i in range(NI + 1):
    sv = i / NI
    for j in range(NJ if i else 1):
        phi = 360 * j / NJ
        th = math.radians(max(0.5, sv * hairline(phi)))
        d = Vector((math.sin(th) * math.sin(math.radians(phi)), math.sin(th) * math.cos(math.radians(phi)), math.cos(th)))
        CV.append(HC + head_shape(d) * R0 + d * cap_off(sv))
for j in range(NJ): CF.append((0, 1 + j, 1 + (j + 1) % NJ))
for i in range(1, NI):
    r0, r1 = 1 + (i - 1) * NJ, 1 + i * NJ
    for j in range(NJ):
        CF.append((r0 + j, r1 + j, r1 + (j + 1) % NJ, r0 + (j + 1) % NJ))
fn = (CV[CF[40][1]] - CV[CF[40][0]]).cross(CV[CF[40][2]] - CV[CF[40][0]])
if fn.dot(CV[CF[40][0]] - HC) < 0: CF = [tuple(reversed(f)) for f in CF]
add_part('hair__cap', CV, CF, [mixc(HAIR, HAIR_HI, 0.15 * (1 - i / len(CV))) for i in range(len(CV))])

HV, HF, HCOL = [], [], []
def lock(ctrl, W, kind='outer', thick=0.24, cup=0.55, n=34, lift=0.004, root=0.72):
    """毛束：根元から 55% までは幅広、そこから先がとがる平たい刃の形。頭の丸みに沿って少し反る"""
    pts = catmull([sph(*c) for c in ctrl], n)
    for it in range(3):      # 頭（と髪の土台）にめりこまないよう外へ押し出す
        for i, p in enumerate(pts):
            d = (p - HC); r = d.length; d.normalize()
            t = i / (n - 1)
            phi, th = ang(d)
            sv = min(1.0, th / hairline(phi))
            g = smooth(0, 0.22, t)    # 根元は髪の土台にうめる
            need = surf_r(d) + cap_off(sv) * (0.3 + 0.7 * g) + lift * (1 - t) + W * thick * 0.5 * g
            if r < need: pts[i] = HC + d * need
        pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, n - 1)] + [pts[-1]]
    prof = lambda t: (W * (root + (1 - root) * smooth(0, 0.22, t)) * (1 - smooth(0.5, 1.0, t)) + 0.0006,
                      W * thick * (1 - 0.6 * t) * (1 - 0.85 * smooth(0.75, 1.0, t)) + 0.0006)
    V, F, TT = tube(pts, prof, lambda p: (p - HC).normalized(), seg=14, cup=cup)
    base = len(HV)
    HV.extend(V); HF.extend([tuple(i + base for i in f) for f in F])
    for t in TT:
        if kind == 'inner': c = mixc(HAIR, NEON['mint'], smooth(0.2, 0.7, t))
        elif kind == 'tip': c = mixc(HAIR, NEON['mint'], smooth(0.7, 0.97, t))
        else: c = mixc(HAIR, HAIR_HI, 0.4 * smooth(0.15, 0.85, t))
        HCOL.append(c)

# 前髪（幅広の4束、キャラの右＝見る人の左へ流す。毛先の長さはバラバラ）
for phi, tip, w, k in [(-40, 93, 0.050, 'outer'), (-15, 101, 0.058, 'tip'), (10, 97, 0.056, 'outer'), (33, 90, 0.048, 'tip')]:
    lock([(phi * 0.5, 12, 0.93), (phi + 5, 52, 1.13), (phi + 15, tip, 1.06)], w, k, root=0.45)
# てっぺん（大きな束を放射状に。うしろほど長い）
for phi in range(45, 360, 45):   # 正面（0度）は前髪にまかせる
    back = abs(((phi + 180) % 360) - 180) / 180
    lock([(phi, 12, 0.93), (phi + 10, 42, 1.16), (phi + 18, 68 + 34 * back, 1.12)], 0.075, 'outer', thick=0.26, root=0.3)
# 横（顔のりんかくにそって、ほっぺの横まで）
for s in (1, -1):
    for phi, tip, w in [(70, 120, 0.05), (96, 127, 0.056)]:
        lock([(s * phi, 30, 0.96), (s * (phi + 2), 84, 1.1), (s * (phi - 12), tip, 1.05)], w, 'outer')
# 内側のミント（耳のうしろ、外の束の下からのぞく）
for s in (1, -1):
    for phi in (122, 148):
        lock([(s * phi, 76, 0.97), (s * phi, 114, 1.05), (s * (phi - 10), 140, 1.14)], 0.048, 'inner', lift=0.0)
# うしろ（上の段：外へはねる）
for phi in (138, 166, 194, 222):
    lock([(phi, 24, 0.94), (phi, 84, 1.15), (phi + (12 if phi < 180 else -12), 120, 1.13)], 0.068, 'outer', thick=0.26)
# えりあし（ウルフの長い毛：外へはねる、毛先ミント）
for phi in (156, 180, 204):
    out = 0 if phi == 180 else (1 if phi < 180 else -1)
    lock([(phi, 74, 0.96), (phi, 122, 1.07), (phi - 16 * out, 150, 1.26)], 0.05, 'tip', lift=0.0)
# アホ毛（てっぺんの1本）
pts_ah = [HC + Vector(v) * R0 for v in [(0.02, 0.05, 1.0), (0.05, 0.18, 1.2), (0.02, 0.12, 1.36), (-0.06, -0.04, 1.38)]]
V, F, TT = tube(catmull(pts_ah, 24), lambda t: (0.02 * (1 - t) ** 0.7 + 0.0005, 0.007 * (1 - t) ** 0.5 + 0.0005),
                lambda p: Vector((1, 0, 0)), seg=10)
base = len(HV); HV.extend(V); HF.extend([tuple(i + base for i in f) for f in F]); HCOL.extend([lin(HAIR)] * len(V))
add_part('hair__locks', HV, HF, HCOL)

# ---------- パーカー（距離の場をなめらかにつないで面にする） ----------
def sd_ell(P, c, r):
    q = (P - c) / r
    k0 = np.linalg.norm(q, axis=-1); k1 = np.linalg.norm(q / r, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def sd_cap(P, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.array(a), np.array(b)
    pa = P - a; ba = b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (ra + (rb - ra) * h)
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)

def sdf_mesh(name, fn, lo, hi, step, color_fn, decimate=0.35):
    xs = [np.arange(lo[i], hi[i], step) for i in range(3)]
    G = np.stack(np.meshgrid(*xs, indexing='ij'), axis=-1)
    D = fn(G)
    verts, faces, _, _ = marching_cubes(D, 0.0, spacing=(step, step, step))
    verts += np.array(lo)
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=step * 0.05)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for _ in range(4): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new('dec', 'DECIMATE'); mod.ratio = decimate
    dg = bpy.context.evaluated_depsgraph_get()
    me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    V = [v.co.copy() for v in me2.vertices]
    F = [tuple(p.vertices) for p in me2.polygons]
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(me2)
    add_part(name, V, F, [color_fn(v) for v in V])
    return V, F

def hoodie_sdf(P):
    d = sd_ell(P, np.array([0, 0.0, 1.22]), np.array([0.2, 0.126, 0.23]))
    d = smin(d, sd_cap(P, (-0.16, -0.008, 1.378), (0.16, -0.008, 1.378), 0.074), 0.05)
    for s in (1, -1):
        d = smin(d, sd_cap(P, (s * 0.21, -0.006, 1.36), (s * 0.255, 0.004, 1.08), 0.074, 0.068), 0.04)
    # しわ（わきの下からむねへ、ゆるい2本）
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    for s in (1, -1):
        u = (s * x - 0.13) * 0.8 + (z - 1.29) * 0.6
        d = d - 0.0035 * np.exp(-((u % 0.05 - 0.025) ** 2) / 0.00006) * np.exp(-((s * x - 0.15) ** 2 + (z - 1.27) ** 2) / 0.004) * (y > 0)
    neck = np.sqrt(x * x + (y - 0.004) ** 2) - 0.07
    d = smax(d, -smax(neck, 1.385 - z, 0.01), 0.012)          # 首の穴
    d = smax(d, 1.03 - z, 0.01)                                # 胸の下で切る（上半身テスト）
    return d
yellow = lin(NEON['yellow'])
HOODIE_V, HOODIE_F = sdf_mesh('chest__hoodie', hoodie_sdf, (-0.36, -0.2, 1.0), (0.36, 0.2, 1.52), 0.0045, lambda v: yellow)

ARC = []
for a in np.linspace(-118, 118, 15):
    r = math.radians(a)
    ARC.append(np.array([0.112 * math.sin(r), -0.112 * math.cos(r) + 0.004, 1.452 - 0.026 * (a / 118) ** 2]))
def hood_sdf(P):
    d = sd_ell(P, np.array([0, -0.122, 1.39]), np.array([0.12, 0.03, 0.065]))
    d = smin(d, sd_ell(P, np.array([0, -0.13, 1.31]), np.array([0.05, 0.024, 0.07])), 0.05)   # 下へ細くなるフードの先
    for i in range(len(ARC) - 1):
        t = abs(i / (len(ARC) - 2) - 0.5) * 2
        d = smin(d, sd_cap(P, ARC[i], ARC[i + 1], 0.038 - 0.012 * t), 0.03)
    return d
sdf_mesh('chest__hood', hood_sdf, (-0.25, -0.22, 1.22), (0.25, 0.14, 1.53), 0.0045,
         lambda v: lin(0xc9ee14))

# えり（首まわりのリブ）
pts = []
for a in np.linspace(0, 360, 49)[:-1]:
    r = math.radians(a); pts.append(Vector((0.081 * math.sin(r), 0.081 * math.cos(r) + 0.004, 1.418)))
pts.append(pts[0]); pts.append(pts[1])
V, F, TT = tube(pts, lambda t: (0.019, 0.016), lambda p: Vector((0, 0, 1)), seg=12)
add_part('chest__collar', V, F, [lin(0xb9dc10)] * len(V))
# フードのふち（黒）
pts = [Vector((0.112 * math.sin(math.radians(a)) * 0.9, (-0.112 * math.cos(math.radians(a)) + 0.004) * 0.9, 1.452 - 0.026 * (a / 118) ** 2 + 0.033))
       for a in np.linspace(-112, 112, 30)]
V, F, TT = tube(pts, lambda t: (0.009, 0.009), lambda p: Vector((0, 0, 1)), seg=10)
add_part('chest__trim', V, F, [lin(NEON['black'])] * len(V))

# ひも（むねにそって下がる。先はミント）
def chest_y(x, z):
    hit = HOODIE_BVH.ray_cast(Vector((x, 0.5, z)), Vector((0, -1, 0)), 1.0)
    return hit[0].y if hit[0] is not None else 0.14
HOODIE_BVH = BVHTree.FromPolygons(HOODIE_V, HOODIE_F)
for s in (1, -1):
    ctrl = []
    for i, z in enumerate(np.linspace(1.405, 1.215, 9)):
        x = s * (0.032 + 0.012 * (i / 8))
        ctrl.append(Vector((x, chest_y(x, z) + 0.009, z)))
    ctrl[0].y += 0.004
    V, F, TT = tube(catmull(ctrl, 26), lambda t: (0.0068 if t < 0.86 else 0.0088, 0.0068 if t < 0.86 else 0.0088),
                    lambda p: Vector((0, 1, 0)), seg=10)
    add_part(f'chest__string{"R" if s > 0 else "L"}', V, F, [lin(NEON['mint']) if t > 0.86 else lin(NEON['black']) for t in TT])

# ヘッドホン（首にかける）
band = [Vector(v) for v in [(-0.112, 0.03, 1.478), (-0.108, -0.035, 1.505), (-0.068, -0.086, 1.528), (0, -0.104, 1.536),
                            (0.068, -0.086, 1.528), (0.108, -0.035, 1.505), (0.112, 0.03, 1.478)]]
V, F, TT = tube(catmull(band, 40), lambda t: (0.013, 0.0065), lambda p: Vector((p.x, p.y, 0)).normalized(), seg=12)
add_part('chest__phoneBand', V, F, [lin(NEON['black'])] * len(V))
for s in (1, -1):
    c = Vector((s * 0.112, 0.062, 1.447))
    ax = Vector((s * 1.0, 0.25, 0.45)).normalized()
    pts = [c - ax * 0.018 + ax * (0.036 * i / 15) for i in range(16)]
    def cup_prof(t):
        r = 0.046 * (1 - abs(2 * t - 1) ** 5) ** 0.2 + 0.0005
        return (r, r)
    V, F, TT = tube(pts, cup_prof, lambda p: Vector((0, 0, 1)), seg=32)
    add_part(f'chest__phoneCup{"R" if s > 0 else "L"}', V, F,
             [lin(NEON['black']) if t < 0.38 else (lin(NEON['mint']) if 0.52 < t < 0.62 else lin(NEON['pink'])) for t in TT])
    # バンドとカップをつなぐ金具
    yk = [c + Vector((0, -0.012, 0.03)), c + Vector((0, -0.03, 0.045)) + Vector((-s * 0.002, 0, 0)), band[0 if s < 0 else -1] + Vector((0, -0.006, 0.002))]
    V, F, TT = tube(catmull(yk, 12), lambda t: (0.008, 0.005), lambda p: Vector((s, 0, 0)), seg=10)
    add_part(f'chest__phoneYoke{"R" if s > 0 else "L"}', V, F, [lin(NEON['black'])] * len(V))

# ---------- AO（すき間の暗さ）を焼きこむ ----------
allv, allf = [], []
for name, V, F, C, U in PARTS:
    base = len(allv); allv.extend(V); allf.extend([tuple(i + base for i in f) for f in F])
BVH = BVHTree.FromPolygons(allv, allf)
golden = math.pi * (3 - math.sqrt(5))
SAMPLES = []
for i in range(24):
    r = math.sqrt((i + 0.5) / 24); a = i * golden
    SAMPLES.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(max(0, 1 - r * r)))))

objs = []
for name, V, F, C, U in PARTS:
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], F)
    me.update()
    bm = bmesh.new(); bm.from_mesh(me)
    if not name.startswith('head__head') and name != 'hair__cap':
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    DIST = 0.05
    ao = np.ones(len(me.vertices))
    for i, v in enumerate(me.vertices):
        n = v.normal
        t1 = n.orthogonal().normalized(); t2 = n.cross(t1)
        o = v.co + n * 0.0015
        occ = 0.0
        for s in SAMPLES:
            w = t1 * s.x + t2 * s.y + n * s.z
            hit = BVH.ray_cast(o, w, DIST)
            if hit[0] is not None: occ += (1 - hit[3] / DIST) ** 0.7
        ao[i] = 1 - occ / len(SAMPLES)
    ao = 0.35 + 0.65 * ao
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i in range(len(me.vertices)):
        c = C[i] * ao[i]
        ca.data[i].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = ca
    if U is not None:
        uvl = me.uv_layers.new(name='UVMap')
        for loop in me.loops: uvl.data[loop.index].uv = U[loop.vertex_index]
    objs.append(ob)

bpy.ops.object.select_all(action='DESELECT')
for ob in objs: ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_vertex_color='ACTIVE', export_materials='NONE', export_texcoords=True, export_normals=True)
print('OK', OUT, 'parts', len(objs), 'verts', sum(len(o.data.vertices) for o in objs))
