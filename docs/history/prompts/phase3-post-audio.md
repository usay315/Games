# Phase 3：仕上げ（AO・Bloom・SMAA、打った感じ、音）

先に人がすること：
1. lookdev の「ポストプロセス」の値（AO・Bloom・ビネット）を決めて `assets/lookdev/default.json` に入れる
2. 音を作る：`node tools/pipeline/cli.mjs build sfx bgm`（ElevenLabs のキーが要る）

```
画面の仕上げ（ポストプロセス）と、打った感じの演出・音を足してください。値は assets/lookdev/default.json の post を使います（tools/lookdev.js と同じ組み方）。

【前提】
- three.js 0.160.0 に合う版を使う。新しい版は three 0.168 以上が要るので使わない
  - postprocessing：6.36.7
  - n8ao：1.10.3
  - importmap に "postprocessing"・"n8ao" と、n8ao が使う "three/examples/jsm/" を足す（tools/lookdev.html と同じ）
- 組み方（lookdev.js と同じ）：RenderPass → N8AOPostPass（gammaCorrection: false）→ EffectPass（Bloom・色・ToneMapping・Vignette）→ 別の EffectPass（SMAA）
  - トーンマッピングは EffectPass の中でかけ、renderer 側は NoToneMapping にする（二重にかけない）
- 今ある演出：js/effects.js（軌跡・紙ふぶき・フラッシュ・カメラのゆれ）、js/trajectory.js（打った球の通り道）
  - 作り直さずに足す
- 今ある音：js/sound.js（assets/sfx/manifest.json を読み、Web Audio で鳴らす。ランダムに選ぶ・パン・フィルター）
  - 新しい音は assets/audio/manifest.json（tools/pipeline が書く）

【すること】
1. ポストプロセス
   - AO：足元・ネットの柱・観客席のつなぎ目に、うすい陰
   - Bloom：mipmapBlur・しきい値高め。白い線・必殺ショット・太陽の照り返しだけが光る
   - SMAA・軽いビネット
   - 画質の切りかえ：高（全部）／ふつう（AO は半分の解像度）／軽い（AO なし）
     - fps が落ちたら1段下げる自動の仕組みも
     - iPad で重ければ「ふつう」を初期値にする
2. 打った感じ
   - ボールの帯の軌跡：球種の色（スピン＝オレンジ、つよく＝赤、スライス＝青、ロブ＝むらさき、ドロップ＝緑）と同じにし、太さは球の速さで変える
   - ヒットストップ：つよく打ったとき・ジャストのとき 0.04秒
   - 打点の輪、バウンドの砂ぼこり（少ない数の粒、InstancedMesh か Points）
   - 必殺ショットと得点では Bloom を一瞬強める
3. 音（js/sound.js を広げる）
   - assets/audio/manifest.json の新しい音（sfx.special_charge・special_hit・point_jingle・ui_tap、bgm.menu・bgm.victory）を同じ仕組みで鳴らす
   - 打った音は、球の速さで音程と音量を少しずつランダムに変える
   - BGM はメニューでループ（つなぎ目は道具でなめらかにしてある）。試合中は止めるか小さくする

【確かめること】
- 前後の shots --preset game（描画の回数・三角形・エラー）。ポストプロセスで描画の回数が数回ふえるのは正常
- 画質の切りかえが効くこと
- タブレットで fps と音のずれ（遅れ）を人に確かめてもらう項目を docs/plan.md に書く
```
