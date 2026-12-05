# Phase 1：空の光（HDRI）・太陽・影・質感

先に人がすること：
1. `tools/lookdev.html` をタブレットで開く
2. いちばんきれいに見える値を決め、「JSON をダウンロード」する
3. その JSON を `assets/lookdev/default.json` に置く（Claude に渡してコミットしてもらう）

```
assets/lookdev/default.json（tools/lookdev.html で決めた値）を使って、ゲームの光と質感を上げてください。lookdev.html と同じ計算にすれば、調整ページで見たとおりの見た目になります（tools/lookdev.js を読んでから始める）。

【前提】
- three.js は 0.160.0。scene.environmentIntensity（r163〜）と scene.environmentRotation（r162〜）は使えない
  - 環境光の強さ：材質ごとの envMapIntensity で代わりにする（lookdev.js と同じ）
  - 空の向き：HDRI を回さず、太陽の向き（azimuth・elevation）を HDRI の太陽に合わせる
- 光の今の作り：js/scene.js の createWorld
  - 空：sky.jpg のドーム
  - 光：HemisphereLight・DirectionalLight
  - 影：影のカメラは ±16〜20m、PCFSoftShadowMap は main.js
- 質感の今の作り：Poly Haven のテクスチャを一部使っている（assets/tex/painted_concrete_* など）。新しい質感は assets/tex/pbr/{court,apron,grass}/ にある（_diff・_nor_gl・_rough。1024px 以下）
- Phase 0 の js/assets.js で読みこむ

【すること】
1. 空と環境光
   - assets/hdri/sky_day_1k.hdr を RGBELoader＋PMREMGenerator で scene.environment にする
   - 背景は default.json の env.background にしたがう
     - game：今の sky.jpg
     - hdri：backgroundBlurriness・backgroundIntensity を使う
2. 太陽と影
   - DirectionalLight の向き・色・強さは default.json の sun
   - 影は mapSize 2048 以上
   - 影のカメラは、太陽から見たコートの範囲にぴったり合わせる（lookdev.js の fitShadow と同じ計算）
   - bias・normalBias・radius も JSON の値
3. 露出と色：toneMapping（ACESFilmic など）・露出・フォグは JSON の値（今は toneMapping 未設定）
4. 質感
   - コート・エプロン・芝生に map・normalMap・roughnessMap
   - タイル（何 m で1回くり返すか）は今の uvMeters を使う
5. 不具合の直し（原因はコードで特定ずみ）
   - スコアボードのちらつき（js/stadium.js 40〜43行）
     - 原因：文字の板（z = zf - 3.4）が、うしろの箱（block(0, zf - 3.45, 7.9, 0.1, …)）の表面とまったく同じ位置にある
     - 直し方：板を 2〜3cm 前に出す（必要なら polygonOffset も）
   - 看板の文字切れ（js/scene.js 184行）
     - 原因：1024px を5区画（1区画 約205px）に分けている。「テニスゲーム」（46px×6字 ≒ 276px）と「ひっさつショット」（30px×8字 ≒ 240px）が区画からはみ出し、となりの区画の背景で上書きされる
     - 直し方：measureText で区画に収まる大きさに縮める。キャンバスは 2048×256 にして、文字をくっきりさせる
     - 壁の長さで看板が途中で切れないように、くり返しの幅も合わせる
6. ?debug=1 のときだけ lil-gui を出し、露出・太陽・影・フォグをその場で変えられるようにする（ふだんは読みこまない）

【確かめること】
- 前後の shots --preset game を並べて見せる。描画の回数・三角形も報告する
- node tools/pipeline/cli.mjs shots --preset lookdev と見た目が近いこと
- タブレットで fps が落ちていないか、人に確かめてもらう項目を docs/plan.md に書く
```
