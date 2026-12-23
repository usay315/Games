# Phase 2：Tripo のモデルに差しかえる（木・小物・観客・キャラの動き）

先に人がすること：
1. 観客の描き方を決める（`docs/toolchain.md`「決めてほしいこと」4）
2. `node tools/pipeline/cli.mjs build` で素材を作る（Tripo のキーがなければ `tripo sheet` のシートで Studio から → `assets/_inbox/`）
3. `validate` が通ることを確かめる

```
assets/models/ の GLB（Tripo で作り、tools/pipeline で軽くしたもの）に、背景の木・小物・観客を差しかえてください。重さの上限を守ることがいちばん大事です。

【前提】
- GLB は Draco 圧縮・実寸・足元 y=0・まん中が原点・+Z が正面にそろえてある（docs/ASSET_CONTRACT.md、node tools/pipeline/cli.mjs validate で確認ずみ）
  - ゲーム側で大きさを合わせ直さない
  - 念のための補正だけ入れる：足元 y=0 と、マニフェストの height に合わせる関数を1つ
- 置く数・高さ・どれを使うかは assets/pipeline.json の各素材（count・height・instanced）
- 読みこみは Phase 0 の js/assets.js。ファイルがなければ今の形のまま描く
- 重さの上限（iPad の目安）：描画 180回・三角形 40万
  - 今のゲームはすでに描画 約250回・三角形 22万（shots で計測）
  - node tools/pipeline/cli.mjs budget で素材ごとの見積もりが出る

【すること】
1. 木（js/scene.js 209行〜、今は 22本 × 幹と葉＝描画 44回）
   - tree.round・tree.tall・tree.shrub を、種類ごとに InstancedMesh で描く（材質ごとに描画1回）
   - 向きと大きさは少しずつばらつかせる
2. 小物
   - 審判台（js/stadium.js の chair）・ベンチ・照明塔・スコアボード・ボールかごを GLB に差しかえる
   - スコアボードの文字の板（CanvasTexture）は残し、GLB の画面の位置に重ねる
3. 観客（js/stadium.js の seats と、bodies・heads の InstancedMesh）
   - 決めた描き方で差しかえる（板／軽い版／人数）
   - crowd.* の5種を、種類ごとに InstancedMesh にする
   - 席の位置は seats をそのまま使う。コートの方を向かせ、色のばらつきは setColorAt
   - 得点でもりあがる動き（今の phase を使った上下の動き）は残す
   - tools/lookdev.js に差しかえの試作がある（crowd を ON）
4. キャラの動き
   - char.yu の GLB に idle・run などのクリップがあれば、AnimationMixer でクロスフェード（fadeIn・fadeOut 0.15〜0.25秒）して切りかえる仕組みを js/avatar.js に足す
   - forehand・backhand・serve・smash は Tripo のプリセットにない
     - 今の手づくりのスイングを、上半身だけ上から重ねる
   - 骨の名前は Mixamo 形式（mixamorig: は付いていてもいなくても同じに扱う）
   - ラケットは RightHand の骨に付ける
5. すべての GLB のメッシュに castShadow・receiveShadow
   - 遠くの観客と木の葉は castShadow しない（影の計算を減らす）

【確かめること】
- 前後の shots --preset game：描画の回数・三角形が上限の中にあること。こえたら、何を減らすか案を出す
- node tools/pipeline/cli.mjs shots --preset models の一覧と、ゲーム内の大きさが合っていること（人 1.75m と比べて）
- GLB がないときも今の形で動くこと
```
