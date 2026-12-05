# 長すぎる辺を分けて、三角形を細かくそろえる（軽くしたときに平らなところが大きな三角形になり、
# 動かしたときに細長くのびて「糸」のように見えるのを防ぐ）
# 使い方：python split_long_edges.py -- 入力.glb 出力.glb 最大の辺の長さ（モデルの単位）
import bpy, bmesh, sys
a = sys.argv[sys.argv.index('--') + 1:]
SRC, DST, L = a[0], a[1], float(a[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bm = bmesh.new(); bm.from_mesh(ob.data)
n0 = len(bm.faces)
for it in range(5):
    long = [e for e in bm.edges if e.calc_length() > L]
    if not long: break
    bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(ob.data); bm.free()
for p in ob.data.polygons: p.use_smooth = True
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=DST, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                          export_materials='EXPORT', export_texcoords=True, export_normals=True, export_image_format='AUTO')
print('OK faces', n0, '->', len(ob.data.polygons))
