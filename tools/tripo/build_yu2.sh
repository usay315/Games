#!/bin/bash
# Tripo のパーツ集（tripo-yu-2）から、ゲームのユウ（models/tripo_yu2.glb）を作る
# 使い方：bash tools/tripo/build_yu2.sh パーツ集を広げたフォルダ 作業フォルダ
#   パーツ集を広げたフォルダ：08_head.glb などが入っている所
#   必要なもの：Blender の Python（BLENDER_PY。bpy が入った python）・gltf-transform（GT）
# 1. 重いパーツを軽くする（gltf-transform weld + simplify）
# 2. 組み立てる（assemble_parts.py ＋ yu2_parts.json：大きさ・位置・前の開いたジャケット（そでは外す）・Tシャツ・ひじまでまくったそでの腕・顔の絵。寸法は models/tripo_yu_design.png から）
# 3. 目の場所をさがす（find_eyes.py）→ 骨をつける（rig_kit.py）
# 4. 絵を小さくする（頭 2048・ほか 1024・ほぼ見えない胴 512）→ prune → webp
set -e
SRC=$1; WORK=$2
BLENDER_PY=${BLENDER_PY:-python}; GT=${GT:-gltf-transform}
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
mkdir -p "$WORK/yu2_lo" "$WORK/yu2_cloth" "$WORK/asm"
for f in 07_sneakers_pair 08_head 09_torso 10_arm_teal_band 12_legs_pair 13_shorts 14_arm_yellow_band; do
  [ -f "$WORK/yu2_lo/$f.s.glb" ] || { $GT weld "$SRC/$f.glb" "$WORK/yu2_lo/$f.w.glb" && $GT simplify "$WORK/yu2_lo/$f.w.glb" "$WORK/yu2_lo/$f.s.glb" --ratio 0.008 --error 0.0005 && rm "$WORK/yu2_lo/$f.w.glb"; }
done
for f in 01_tshirt_option_a 06_jacket_option_b; do [ -f "$WORK/yu2_cloth/$f.glb" ] || cp "$SRC/$f.glb" "$WORK/yu2_cloth/"; done
TRIPO_PARTS="$WORK" $BLENDER_PY -I "$HERE/assemble_parts.py" -- "$HERE/yu2_parts.json" "$WORK/asm/yu2.glb" "$WORK/asm/joints.json"
python3 "$HERE/find_eyes.py" "$WORK/asm/yu_face.png" "$WORK/asm/face.json"
(cd "$HERE" && python3 rig_kit.py "$WORK/asm/yu2.glb" "$WORK/asm/joints.json" "$WORK/asm/yu2_rig.glb" "$WORK/asm/face.json")
cd "$WORK/asm"
$GT resize yu2_rig.glb t1.glb --width 2048 --height 2048
$GT resize t1.glb t2.glb --width 1024 --height 1024 --pattern 'tripo_{rgb_84b0*,rgb_f011*,rgb_cb6f*,rgb_d43b*,rgb_2c29*,rgb_e089*,node_*}'
$GT resize t2.glb t3.glb --width 512 --height 512 --pattern 'tripo_rgb_84b0*'
$GT prune t3.glb t4.glb
$GT webp t4.glb "$ROOT/models/tripo_yu2.glb" --quality 90
rm -f t1.glb t2.glb t3.glb t4.glb
ls -la "$ROOT/models/tripo_yu2.glb"
