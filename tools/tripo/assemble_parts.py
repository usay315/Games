# Tripo のパーツ集（頭・胴・腕・脚・短パン・くつ・服…）を、1人のキャラに組み立てる（Blender）
# 使い方：TRIPO_PARTS=パーツのフォルダ python assemble_parts.py -- 設定.json 出力.glb 関節.json
# （設定の file が相対パスなら TRIPO_PARTS から、face の png が相対パスなら出力と同じフォルダに作る）
#
# 座標は Blender（Z が上、正面は -Y、キャラの右手側が -X）。長さはメートル（頭のてっぺんが約 1.9 m）
# 設定（json）
#   parts: [{
#     name: 名前, file: GLB, mat: 材質の名前（同じ file は同じ材質・絵を共有する）,
#     split: 'x+' | 'x-'（左右ペアの片方だけ使う）,
#     ref: [x, y, z]（部品の中の「基準点」。部品の座標）, at: [x, y, z]（基準点を置く場所）,
#     s: 横（x・y）の倍率, sy: 前後だけの倍率（なければ s）, sz: 縦の倍率（なければ s）, zmap: [[部品の z, 置く高さ], ...]（縦を区間ごとにのばす。sz のかわり）,
#     tilt: 度（下向きの軸を +x 側へかたむける。基準点のまわり）, yaw: 度（Z のまわり）, roll: 度（前後にかたむける）,
#     mirror: true（できあがりを左右反転＝キャラの左右を入れかえ）,
#     span: { p: [部品の点A, 点B], w: [置く場所A, 置く場所B], sw: [A側の太さの倍率, B側の倍率] }
#           （A→B の向き・長さを、置く場所に合わせる。置く場所は [x,y,z] か { part, p }（前の部品の中の点））,
#     white_to_skin: true（絵の白い所（服の下のタンクトップなど）を肌の色にぬりかえる。えりから白がのぞかないように）,
#     keep_absx: x（部品の座標で、左右のはばがこれより内側の面だけ使う。Tシャツのそでを外すなど）,
#     cut_tubes: [{ axis: [[x,y,z], ...]（そでの中心線。部品の座標・左側）, r: 半径 }]（そでを切り取る。右側も同じく。
#                 絵の展開の島ごとに判定する。keep_t：付け根を中心線の最初の区間のこの割合まで残す）,
#     at は { part, p, z } でもよい（前の部品の中の点に置く。z を書くと高さはその値）,
#     paint: { mat, color: [r,g,b], except: { zmin, absx } }（except の箱の外の面を1色の別の材質にする。服の中の胴など）,
#     keep_z: [下, 上]（部品の座標で、この高さの間の面だけ使う）, newmat: 材質の名前（同じ絵を使う別の材質にする）,
#     clip_below: この高さより下の面をけずる（服の中にかくれる所）,
#     skin_paint: { mat, color, zmin, cap }（部品の座標で zmin より上の、絵が肌色の面を1色の別の材質にする。
#                 腕の付け根の肌をそでの色にするなど。cap: true なら、keep_z で切った上の穴にふたをして同じ色にする）,
#     faces: 目標の面の数, cloth: [下にある部品の名前...]（そこにめりこんだ所を外へ押し出す）, push: m
#   }]
#   joints: { 骨の名前: { part: 部品の名前, p: [部品の x, y, z] } | { at: [x, y, z] } }
# 関節.json には、ゲームの座標（Y が上、正面は -Z、キャラの右手側が +X）で書き出す
import bpy, bmesh, sys, json, math, os
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

a = sys.argv[sys.argv.index('--') + 1:]
CFG = json.load(open(a[0])); OUT = a[1]; JOUT = a[2] if len(a) > 2 else None
PARTS_DIR = os.environ.get('TRIPO_PARTS', os.path.dirname(os.path.abspath(a[0])))   # file が相対パスのときの場所
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- 読みこみ（同じファイルは1回だけ） ----------
SRC = {}
MATS = {}
def white_to_skin(img):
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)
    mx, mn = px[:, :3].max(1), px[:, :3].min(1)
    white = (mx > 0.62) & (mx - mn < 0.12)
    skin = (px[:, 0] > 0.45) & (px[:, 0] > px[:, 1] * 1.25) & (px[:, 1] > px[:, 2] * 1.15)
    col = np.median(px[skin, :3], axis=0)
    px[white, :3] = col
    img.pixels[:] = px.ravel()
    img.pack()
    print('white_to_skin', int(white.sum()), 'pixels ->', np.round(col, 3))

def source(path, mat, p=None):
    if not os.path.isabs(path): path = os.path.join(PARTS_DIR, path)
    if path in SRC: return SRC[path]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    ob = max((o for o in new if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    me = ob.data.copy()
    me.transform(ob.matrix_world)
    for o in new: bpy.data.objects.remove(o, do_unlink=True)
    me.materials[0].name = mat
    if p and p.get('white_to_skin'):
        white_to_skin(me.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].links[0].from_node.image)
    SRC[path] = me
    return me

PIX = {}
def pixels(img):
    if img.name not in PIX:
        w, h = img.size
        PIX[img.name] = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    return PIX[img.name]

def is_skin(c):   # 肌色（オレンジや黄色は入れない）
    return c[0] > 0.45 and c[0] > c[1] * 1.25 and c[1] > c[2] * 1.15 and c[1] > c[0] * 0.55

def solid_mat(name, color):   # 1色の材質（8x8 の絵。出力と同じフォルダに png を書く）
    img = bpy.data.images.new(name, 8, 8, alpha=False)
    img.pixels[:] = (list(color) + [1.0]) * 64
    img.filepath_raw = os.path.join(os.path.dirname(os.path.abspath(OUT)), name + '.png'); img.file_format = 'PNG'; img.save()
    pm = bpy.data.materials.new(name); pm.use_nodes = True
    tn = pm.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img
    pm.node_tree.links.new(tn.outputs['Color'], pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    return pm

def where(w, mir):
    v = objs[w['part']][2](w['p']) if isinstance(w, dict) else Vector(w)
    if mir: v.x = -v.x   # あとで左右反転されるので、先に反対側にしておく
    return v

def placer(p):
    if 'span' in p:
        sp = p['span']; mir = p.get('mirror')
        p0, p1 = Vector(sp['p'][0]), Vector(sp['p'][1])
        w0, w1 = where(sp['w'][0], mir), where(sp['w'][1], mir)
        u = p1 - p0; L = u.length; u.normalize()
        v = w1 - w0; k = v.length / L; v.normalize()
        Q = u.rotation_difference(v).to_matrix()
        sb, st = sp.get('sw', [p['s'], p['s']])
        def fs(co):
            c = Vector(co) - p0; a = c.dot(u); r = c - u * a
            t = min(max(a / L, 0), 1)
            w = w0 + Q @ (r * (sb + (st - sb) * t) + u * (a * k))
            if mir: w.x = -w.x
            return w
        return fs
    ref = Vector(p.get('ref', [0, 0, 0]))
    if isinstance(p['at'], dict):
        at = where(p['at'], p.get('mirror'))
        if 'z' in p['at']: at.z = p['at']['z']
    else: at = Vector(p['at'])
    s = p['s']; sz = p.get('sz', s); sy = p.get('sy', s)
    R = Matrix.Rotation(math.radians(p.get('yaw', 0)), 3, 'Z') @ Matrix.Rotation(math.radians(-p.get('tilt', 0)), 3, 'Y') @ Matrix.Rotation(math.radians(p.get('roll', 0)), 3, 'X')
    zm = p.get('zmap')
    def zmap(z):
        for (z0, w0), (z1, w1) in zip(zm, zm[1:]):
            if z <= z1 or (z1, w1) == tuple(zm[-1]):
                t = (z - z0) / (z1 - z0); return w0 + (w1 - w0) * t
    def f(co):
        c = R @ (Vector(co) - ref)
        if zm:
            w = Vector((at.x + c.x * s, at.y + c.y * sy, zmap(co[2])))
        else:
            w = at + Vector((c.x * s, c.y * sy, c.z * sz))
        if p.get('mirror'): w.x = -w.x
        return w
    return f

objs = {}
for p in CFG['parts']:
    me = source(p['file'], p['mat'], p).copy()
    me.name = p['name']
    if p.get('newmat'):
        if p['newmat'] not in MATS:
            MATS[p['newmat']] = me.materials[0].copy(); MATS[p['newmat']].name = p['newmat']
        me.materials[0] = MATS[p['newmat']]
    bm = bmesh.new(); bm.from_mesh(me)
    # 絵の継ぎ目で分かれた頂点をくっつける（面を減らすときに穴があかないように。絵の座標は角ごとに残る）
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0001)
    # 面の表裏をそろえる（AIの服は表裏がばらばらなことがあり、服を外へ押し出す向きが逆になってしまう）
    # そろえたあと、全体として内向きなら、すべて裏返して外向きにする
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cen = sum((f.calc_center_median() for f in bm.faces), Vector()) / max(1, len(bm.faces))
    if sum(f.normal.dot(f.calc_center_median() - cen) * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    if p.get('split'):
        keep = (lambda c: c.x > 0) if p['split'] == 'x+' else (lambda c: c.x < 0)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.calc_center_median())], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    if p.get('keep_absx'):
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().x) > p['keep_absx']], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for tube in p.get('cut_tubes', []):
        # 絵の展開の「島」ごとに、そでの中心線の近くにある面の割合を見て、半分より多ければ「そでの島」として消す
        # （AIの服は、そでと体がわきの下でつながっていて、形だけでは分けにくい。絵の島はそでと体で分かれている）
        uvl = bm.loops.layers.uv.active
        bm.faces.ensure_lookup_table()
        key = lambda l: (l.vert.index, round(l[uvl].uv.x, 5), round(l[uvl].uv.y, 5))
        isl = {}; nid = 0
        for f0 in bm.faces:
            if f0 in isl: continue
            isl[f0] = nid; st = [f0]
            while st:
                fj = st.pop()
                for la in fj.loops:
                    ea = {key(la), key(la.link_loop_next)}
                    for lb in la.edge.link_loops:
                        g = lb.face
                        if g is fj or g in isl: continue
                        if {key(lb), key(lb.link_loop_next)} == ea: isl[g] = nid; st.append(g)
            nid += 1
        ax = [Vector(q) for q in tube['axis']]
        def near(c):
            c = Vector((abs(c.x), c.y, c.z))
            for k, (a0, a1) in enumerate(zip(ax, ax[1:])):
                ab = a1 - a0; t = (c - a0).dot(ab) / ab.length_squared
                if k == 0 and t < 0: continue          # 肩より上（体の側）
                if (c - (a0 + ab * min(max(t, 0), 1))).length < tube['r']: return True
            return False
        cnt = {}
        for fc in bm.faces:
            a_, b_ = cnt.get(isl[fc], (0, 0)); cnt[isl[fc]] = (a_ + near(fc.calc_center_median()), b_ + 1)
        # keep_t：そでの付け根（肩の側）を、中心線の最初の区間のこの割合まで残す（腕のそでをその中に差しこむ）
        kt = tube.get('keep_t', -1); a0, a1 = ax[0], ax[1]
        def root(c):
            c = Vector((abs(c.x), c.y, c.z)); ab = a1 - a0
            return (c - a0).dot(ab) / ab.length_squared < kt
        dead = [fc for fc in bm.faces if cnt[isl[fc]][0] > cnt[isl[fc]][1] * 0.5 and not root(fc.calc_center_median())]
        bmesh.ops.delete(bm, geom=dead, context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        print('cut tube faces', len(dead), 'islands', nid)
    if p.get('keep_z'):
        z0, z1 = p['keep_z']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not (z0 < f.calc_center_median().z < z1)], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    sk = p.get('skin_paint')
    if sk:   # 付け根の肌をそでの色に（材質の2番目。面を減らしても材質の番号は残る）
        uvl = bm.loops.layers.uv.active
        px = pixels(me.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].links[0].from_node.image)
        H, W = px.shape[:2]; n = 0
        for fc in bm.faces:
            if fc.calc_center_median().z < sk['zmin']: continue
            u = sum((l[uvl].uv for l in fc.loops), Vector((0, 0))) / len(fc.loops)
            if is_skin(px[min(H - 1, int(u.y % 1 * H)), min(W - 1, int(u.x % 1 * W))]): fc.material_index = 1; n += 1
        if sk.get('cap'):
            top = [e for e in bm.edges if e.is_boundary and min(v.co.z for v in e.verts) > sk['zmin']]
            new = bmesh.ops.holes_fill(bm, edges=top, sides=0)['faces']
            for fc in new: fc.material_index = 1
            print('cap', p['name'], len(new), 'faces')
        print('skin_paint', p['name'], n)
    f = placer(p)
    for v in bm.verts: v.co = f(v.co)
    if p.get('mirror'): bmesh.ops.reverse_faces(bm, faces=bm.faces)
    if 'clip_below' in p:   # 服の中にかくれて、はみ出してしまう所（短パンの中の腰など）をけずる
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < p['clip_below']], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(p['name'], me)
    bpy.context.scene.collection.objects.link(ob)
    if p.get('faces') and len(me.polygons) > p['faces']:
        mod = ob.modifiers.new('dec', 'DECIMATE'); mod.ratio = p['faces'] / len(me.polygons)
        dg = bpy.context.evaluated_depsgraph_get()
        nm = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        ob.modifiers.clear(); ob.data = nm; nm.name = p['name']
    for poly in ob.data.polygons: poly.use_smooth = True
    if sk: ob.data.materials.append(solid_mat(sk['mat'], sk['color']))
    if p.get('paint'):   # 服の中にかくれる所を1色の別の材質にする（すき間から見えても服の色に見えるように）
        pc = p['paint']; ex = pc.get('except', {})
        ob.data.materials.append(solid_mat(pc['mat'], pc['color'])); k = len(ob.data.materials) - 1; n = 0
        for poly in ob.data.polygons:
            c = poly.center
            if not (c.z >= ex.get('zmin', 9) and abs(c.x) <= ex.get('absx', 9)): poly.material_index = k; n += 1
        print('paint', p['name'], n)
    objs[p['name']] = (ob, p, f)
    print('part', p['name'], 'faces', len(ob.data.polygons))

# ---------- 服・くつ：下の部品にめりこんだ所を外へ ----------
def tree(ob): return BVHTree.FromPolygons([v.co.copy() for v in ob.data.vertices], [tuple(q.vertices) for q in ob.data.polygons])
for ob, p, _ in objs.values():
    if not p.get('cloth'): continue
    trees = [tree(objs[n][0]) for n in p['cloth']]
    push = p.get('push', 0.006); moved = 0
    for v in ob.data.vertices:
        best = None
        for tr in trees:
            hit = tr.find_nearest(v.co, 0.08)
            if hit[0] is not None and (best is None or hit[3] < best[3]): best = hit
        if best is None: continue
        d = (v.co - best[0]).dot(best[1])
        if d < push: v.co = v.co + best[1] * (push - d); moved += 1
    ob.data.update()
    print('cloth', p['name'], 'pushed', moved)

# ---------- 顔の絵（まばたき用）：顔だけ正面からまっすぐ写した展開にして、元の絵から色を焼きうつす ----------
# face: { zmin, zmax（あご〜おでこの高さ）, xmax（左右のはば）, res（絵の大きさ）, png（保存先） }
def face_bake(ob, cfg):
    me = ob.data
    FRONT = Vector((0, -1, 0))
    dg = bpy.context.evaluated_depsgraph_get()
    tree = BVHTree.FromObject(ob, dg)
    cand = [p.index for p in me.polygons if cfg['zmin'] < p.center.z < cfg['zmax'] and p.normal.dot(FRONT) > 0.1 and abs(p.center.x) < cfg['xmax']]
    face = [i for i in cand if tree.ray_cast(me.polygons[i].center + FRONT * 0.0005, FRONT, 2)[0] is None]   # 前髪のうしろなどは入れない
    fs = set(face)
    xs = [me.vertices[v].co.x for i in face for v in me.polygons[i].vertices]
    zz = [me.vertices[v].co.z for i in face for v in me.polygons[i].vertices]
    cx, cz = (max(xs) + min(xs)) / 2, (max(zz) + min(zz)) / 2
    W = max(max(xs) - min(xs), max(zz) - min(zz)) * 1.04
    me.uv_layers.new(name='OLD', do_init=True)
    me.uv_layers.active = me.uv_layers[0]
    uvd = me.uv_layers[0].data
    for i in face:
        for li in me.polygons[i].loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uvd[li].uv = (0.5 + (co.x - cx) / W, 0.5 + (co.z - cz) / W)
    print('face polys', len(face), 'size', round(W, 4))
    body = me.materials[0]; bnt = body.node_tree
    src = bnt.nodes['Principled BSDF'].inputs['Base Color'].links[0].from_node.image
    img = bpy.data.images.new('yu_face', cfg.get('res', 1024), cfg.get('res', 1024), alpha=False)
    dummy = bpy.data.images.new('dummy', 8, 8)
    tdummy = bnt.nodes.new('ShaderNodeTexImage'); tdummy.image = dummy; bnt.nodes.active = tdummy
    fmat = bpy.data.materials.new('yu_face'); fmat.use_nodes = True; fnt = fmat.node_tree
    tfc = fnt.nodes.new('ShaderNodeTexImage'); tfc.image = img
    fnt.links.new(tfc.outputs['Color'], fnt.nodes['Principled BSDF'].inputs['Base Color'])
    fnt.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
    me.materials.append(fmat)
    for p in me.polygons:
        if p.index in fs: p.material_index = len(me.materials) - 1
    emi = fnt.nodes.new('ShaderNodeEmission'); uvn = fnt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'OLD'
    tsrc = fnt.nodes.new('ShaderNodeTexImage'); tsrc.image = src; tsrc.interpolation = 'Cubic'
    fnt.links.new(uvn.outputs['UV'], tsrc.inputs['Vector']); fnt.links.new(tsrc.outputs['Color'], emi.inputs['Color'])
    fout = fnt.nodes['Material Output']; keep = fout.inputs['Surface'].links[0].from_socket
    fnt.links.new(emi.outputs['Emission'], fout.inputs['Surface'])
    fnt.nodes.active = tfc
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
    sc.render.bake.margin = 8
    for o in bpy.context.view_layer.objects: o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='EMIT', use_selected_to_active=False)
    fnt.links.new(keep, fout.inputs['Surface'])
    for n in (emi, uvn, tsrc): fnt.nodes.remove(n)
    bnt.nodes.remove(tdummy); bpy.data.images.remove(dummy)
    me.uv_layers.remove(me.uv_layers['OLD'])
    png = cfg['png'] if os.path.isabs(cfg['png']) else os.path.join(os.path.dirname(os.path.abspath(OUT)), cfg['png'])
    img.filepath_raw = png; img.file_format = 'PNG'; img.save()
    print('face baked', png)

for ob, p, _ in objs.values():
    if p.get('face'): face_bake(ob, p['face'])

# ---------- 関節 ----------
if JOUT:
    J = {}
    for n, j in CFG.get('joints', {}).items():
        w = Vector(j['at']) if 'at' in j else objs[j['part']][2](j['p'])
        J[n] = [round(-w.x, 4), round(w.z, 4), round(w.y, 4)]    # ゲームの座標へ
    json.dump(J, open(JOUT, 'w'), indent=1)
    print('joints', J)

# ---------- 1つにまとめて書き出す（材質ごとに分かれる） ----------
for o in bpy.data.objects: o.select_set(True)
bpy.context.view_layer.objects.active = next(iter(objs.values()))[0]
bpy.ops.object.join()
body = bpy.context.view_layer.objects.active; body.name = 'yu'
zs = [v.co.z for v in body.data.vertices]
print('height', round(max(zs), 3), 'bottom', round(min(zs), 3), 'faces', len(body.data.polygons))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_materials='EXPORT', export_texcoords=True, export_normals=True, export_image_format='AUTO', export_skins=False)
print('OK', OUT)
