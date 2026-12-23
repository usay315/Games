# Phase 0〜3 のプロンプト（今のコードに合わせて直した版）

元のプロンプト（外部ツール構成と Phase 0〜3）を、このリポジトリの実際のファイル・three.js の版・作った道具に合わせて直したもの。上から順に、1つずつ Claude に渡す。

| Phase | ファイル | 何をするか | 先に要るもの |
|---|---|---|---|
| 0 | [phase0-foundation.md](phase0-foundation.md) | 読みこみの土台（ローディング画面・素材の読みこみ係）。Vite は使わない | なし |
| 1 | [phase1-light.md](phase1-light.md) | 空（HDRI）・太陽・影・質感、スコアボードと看板の不具合 | `assets/lookdev/default.json`（lookdev で決めた値） |
| 2 | [phase2-models.md](phase2-models.md) | Tripo のモデル（木・小物・観客）に差しかえ、動きの切りかえ | `build` で作った素材・観客の描き方の決定 |
| 3 | [phase3-post-audio.md](phase3-post-audio.md) | AO・Bloom・SMAA、打った感じの演出、音 | lookdev の値・`audio gen` の音 |
| 4〜6 | [../finish-plan.md](../finish-plan.md) | 仕上げ（Gemini の評価を足した）：4 得点のカメラ・背景・観客と動きのすぐ効く4つ → 5 動きの作りこみ → 6 画面の文字・コーチ・光る演出・音 | Phase 0〜3・1 が終わっていること |

## 元のプロンプトから変えたこと
- Vite 化と `public/`・`src/` への引っ越しはしない
  - 今の「ビルドなし＋importmap＋GitHub Pages」のままで、外部の .glb・.hdr は読みこめる
  - 引っ越すと、ほぼ全部のファイルにさわることになり、壊す危険が大きい
- 調整用の lil-gui は、ゲームには入れない
  - `tools/lookdev.html` で決めた値（JSON）を、ゲームが読む
  - ゲームに入れるのは `?debug=1` のときだけ
- three.js 0.160 で使えない機能をよける（`scene.environmentIntensity` など）
- 「テカリを抑える・大きさと足元をそろえる」は、素材を作るときに道具がすませる（`build`）
  - ゲーム側の補正は、念のための最小限だけ
- フォア・バック・サーブ・スマッシュの動きは、Tripo のプリセットにない
  - 今の `js/avatar.js` の手づくりのスイングを残し、待機・走るだけクリップにする
- 観客を数百人の 3D にするのは、重さの上限を超える。描き方を先に決める（`docs/toolchain.md`）
- 各 Phase の前後で `node tools/pipeline/cli.mjs shots --preset game` を撮り、描画の回数・三角形・エラーを比べる

## どの Phase でも守ること（プロンプトの最後に付ける）
```
- ショット・CPU・スコア・リプレイ・いどうアシストの動きを変えない（js/ball.js・js/match.js・js/replay.js・js/input.js と main.js の進行）
- 変える前と後で `node tools/pipeline/cli.mjs shots --preset game` を撮り、描画の回数・三角形・ページのエラーを報告する（iPad の目安：描画 180回・三角形 40万）
- index.html の ?v= を新しくする
- 素材の決まりは docs/ASSET_CONTRACT.md、数字の調整は js/config.js にまとめる
- 終わったら docs/plan.md に、何を変えたかと、子どもテストで確かめることを書く
```
