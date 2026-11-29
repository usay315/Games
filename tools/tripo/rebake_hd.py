# 顔をくっきりさせる焼き直し（Blender）
# 使い方：python rebake_hd.py -- 高精細.glb 軽いモデル.glb 出力.glb [体の凹凸の絵=2048] [顔の絵=1024]
#
# 1. 顔（頭の前側）だけ別の「顔の絵」にする：正面からまっすぐ写した展開（1枚の島）。
#    → 顔に画素をたくさん使える。正面から見たとおりの絵なので、あとで表情（まばたきなど）を描きやすい
# 2. 顔の絵は、高精細モデル（Tripo の元：約500万三角形・4096px）から色を焼きうつす
# 3. 細かい凹凸を「凹凸の絵（ノーマルマップ）」に焼く（体・顔それぞれ）→ 軽いまま、しわや耳・鼻の形が出る
#    体の色の絵は、いまの Tripo の展開・絵をそのまま使う
import bpy, bmesh, sys, math, os
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
HI, LO, OUT = a[0], a[1], a[2]
RES = int(a[3]) if len(a) > 3 else 2048
FRES = int(a[4]) if len(a) > 4 else 1024
TMP = os.path.dirname(os.path.abspath(OUT))

bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(path, name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    ob = [o for o in bpy.data.objects if o not in before and o.type == 'MESH'][0]
    ob.name = name
    return ob
hi = imp(HI, 'HI')
lo = imp(LO, 'LO')
print('HI faces', len(hi.data.polygons), 'LO faces', len(lo.data.polygons))

# ---------- 1. 顔の展開（正面から写す） ----------
me = lo.data
zs = [v.co.z for v in me.vertices]
H = max(zs) - min(zs); z0 = min(zs)
HEAD_Z = z0 + H * (1.47 / 1.9)          # 首の上（ゲームの高さ 1.9 m のときの 1.47 m）
FRONT = Vector((0, -1, 0))              # Blender の座標：Z が上、キャラの正面は -Y
M = H / 1.9                             # ゲームでの 1 m
# 顔：あごの下（1.40 m）〜 おでこの上（1.76 m）、左右 ±0.11 m、正面を向いた面
cand = [p.index for p in me.polygons if z0 + 1.40 * M < p.center.z < z0 + 1.76 * M and p.normal.dot(FRONT) > 0.1 and abs(p.center.x) < 0.11 * M]   # 目じりなど、顔の横に回りこむ所までふくめる
# 正面から見えている面だけ（前髪の下のおでこ・えりのうしろの首などは重なるので体の絵のまま）
from mathutils.bvhtree import BVHTree
dg = bpy.context.evaluated_depsgraph_get()
lbvh = BVHTree.FromObject(lo, dg)
face = []
for i in cand:
    c = me.polygons[i].center
    hit = lbvh.ray_cast(c + FRONT * (0.0005 * H), FRONT, H)
    if hit[0] is None: face.append(i)
fs = set(face)
xs = [me.vertices[v].co.x for i in face for v in me.polygons[i].vertices]
zz = [me.vertices[v].co.z for i in face for v in me.polygons[i].vertices]
cx, cz = (max(xs) + min(xs)) / 2, (max(zz) + min(zz)) / 2
W = max(max(xs) - min(xs), max(zz) - min(zz)) * 1.04
old = me.uv_layers.new(name='OLD', do_init=True)   # Tripo の展開（色を元の絵から写すのに使う）
me.uv_layers.active = me.uv_layers[0]
uvd = me.uv_layers[0].data
for i in face:
    p = me.polygons[i]
    for li in p.loop_indices:
        co = me.vertices[me.loops[li].vertex_index].co
        uvd[li].uv = (0.5 + (co.x - cx) / W, 0.5 + (co.z - cz) / W)
print('face polys', len(face), 'face size', round(W, 4), 'center', round(cx, 4), round(cz, 4))

# ---------- 2・3. 焼く ----------
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 1
bk = sc.render.bake
bk.use_selected_to_active = True
bk.cage_extrusion = H * 0.002   # 元と軽いモデルの差はとても小さいので、短い距離でさがす（前髪など浮いた所を拾わない）
bk.max_ray_distance = H * 0.005
bk.margin = 8

def new_img(name, res, color):
    img = bpy.data.images.new(name, res, res, alpha=False, float_buffer=False)
    if not color: img.colorspace_settings.name = 'Non-Color'
    return img
img_fc, img_fn = new_img('yu_face_color', FRES, True), new_img('yu_face_normal', FRES, False)
img_bn, dummy = new_img('yu_body_normal', RES, False), new_img('dummy', 8, True)

def add_normal(nt, img):
    bsdf = nt.nodes['Principled BSDF']
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return tn
body = me.materials[0]; body.name = 'yu_body'
bnt = body.node_tree
tbn = add_normal(bnt, img_bn)
tdummy = bnt.nodes.new('ShaderNodeTexImage'); tdummy.image = dummy
fmat = bpy.data.materials.new('yu_face'); fmat.use_nodes = True
fnt = fmat.node_tree
tfc = fnt.nodes.new('ShaderNodeTexImage'); tfc.image = img_fc
fnt.links.new(tfc.outputs['Color'], fnt.nodes['Principled BSDF'].inputs['Base Color'])
tfn = add_normal(fnt, img_fn)
me.materials.append(fmat)
for p in me.polygons: p.material_index = 1 if p.index in fs else 0

# 色：元の 4096px の絵を、Tripo の展開（OLD）で読んで、顔の展開に写す（光や形のずれの影響なし）
src = [n.image for n in hi.data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE'][0]
print('source texture', src.size[0], src.size[1])
emi = fnt.nodes.new('ShaderNodeEmission'); uvn = fnt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'OLD'
tsrc = fnt.nodes.new('ShaderNodeTexImage'); tsrc.image = src; tsrc.interpolation = 'Cubic'
fnt.links.new(uvn.outputs['UV'], tsrc.inputs['Vector']); fnt.links.new(tsrc.outputs['Color'], emi.inputs['Color'])
fout = fnt.nodes['Material Output']; keep_link = fout.inputs['Surface'].links[0].from_socket
fnt.links.new(emi.outputs['Emission'], fout.inputs['Surface'])
for o in bpy.context.view_layer.objects: o.select_set(o == lo)
bpy.context.view_layer.objects.active = lo
bnt.nodes.active = tdummy; fnt.nodes.active = tfc        # 体は今の絵のまま（ダミーに書く）
bpy.ops.object.bake(type='EMIT', use_selected_to_active=False)
print('baked face color')
fnt.links.new(keep_link, fout.inputs['Surface'])
for n in (emi, uvn, tsrc): fnt.nodes.remove(n)
for o in bpy.context.view_layer.objects: o.select_set(o in (hi, lo))
bnt.nodes.active = tbn; fnt.nodes.active = tfn           # 凹凸：体と顔
bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', use_selected_to_active=True)
print('baked normals')
bnt.nodes.remove(tdummy); bpy.data.images.remove(dummy)
me.uv_layers.remove(me.uv_layers['OLD'])
for img, nm_ in ((img_fc, 'yu_face_color.png'), (img_fn, 'yu_face_normal.png'), (img_bn, 'yu_body_normal.png')):
    img.filepath_raw = os.path.join(TMP, nm_); img.file_format = 'PNG'; img.save()

# ---------- 書き出し ----------
bpy.data.objects.remove(hi)
for o in list(bpy.data.objects): o.select_set(o == lo)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_materials='EXPORT', export_texcoords=True, export_normals=True, export_image_format='AUTO')
print('OK', OUT)
