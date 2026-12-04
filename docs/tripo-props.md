# Tripo で作る小物（キャラ以外）のプロンプト

## 使い方
- Tripo の **テキストから3D（Text to 3D）** に、下のプロンプトを1つずつ入れる（英語の方が安定）
- **どのプロンプトにも、最後に「共通の一文」を付ける**（絵柄をそろえるため）
- 設定が選べるなら
  - **面の数を少なく（ローポリ・Smart Low Poly など）**：観客は 1,000〜2,000、小物は 2,000〜5,000、大きい物（審判台・ベンチ・スコアボード）は 5,000〜10,000 くらい
  - 絵（テクスチャ）は 1K〜2K、骨入れ（リギング）はなし、**GLB** でダウンロード
- できたら GitHub の Releases に新しいタグ **`tripo-props-1`** でまとめてアップ（ファイル名は下の「ファイル名」にしてくれると助かります）
- 本物のブランドのロゴ・文字は入れない（共通の一文に入っています）

## 共通の一文（毎回、最後に付ける）

```
, stylized 3D game asset, clean simple shapes, bright friendly colors, matte materials, no text, no logos, single object, centered
```

## プロンプト一覧（上ほど、ゲームで目立つ・効果が大きい）

| # | 作る物 | ゲームでの使い道 | ファイル名 | プロンプト |
|---|---|---|---|---|
| 1 | 観客（すわって応援する子ども） | 観客席の人（いまはカプセル） | crowd_kid.glb | `a cheering spectator kid sitting on a stadium seat, raising both arms` |
| 2 | 観客（すわる女の人・サングラス） | 〃 | crowd_woman.glb | `a spectator woman with sunglasses sitting on a stadium seat, clapping` |
| 3 | 観客（すわる男の人・ぼうし） | 〃 | crowd_man.glb | `a spectator man with a baseball cap sitting on a stadium seat, clapping` |
| 4 | 観客（すわるおじいさん） | 〃 | crowd_grandpa.glb | `a spectator grandpa with a sun hat sitting on a stadium seat, smiling` |
| 5 | 観客（旗をふる子ども） | 〃 | crowd_flag.glb | `a spectator kid sitting on a stadium seat, waving a small blank flag` |
| 6 | 審判台 | コート横の審判の台（いまは箱） | umpire_chair.glb | `a tall tennis umpire chair, white metal frame with a ladder and a small sunshade roof` |
| 7 | 選手のベンチ | コート横（選手が休む所） | player_bench.glb | `a tennis player bench with a small umbrella, a towel and a cooler box beside it` |
| 8 | トロフィー | 試合に勝ったときの表彰 | trophy.glb | `a shiny golden tennis trophy cup with two handles on a round base` |
| 9 | ラケット | 手に持つラケット（いまは簡単な形） | racket.glb | `a tennis racket with an oval head, strings and grip tape, lying flat` |
| 10 | ボールかご | ボールボーイのそば・練習の雰囲気 | ball_basket.glb | `a metal tennis ball basket on small wheels, full of yellow tennis balls` |
| 11 | 電光スコアボード | 奥のスコアボード（いまは板） | scoreboard.glb | `a stadium electronic scoreboard on two poles with a blank dark screen` |
| 12 | テレビカメラ | 観客席の前（試合の雰囲気） | tv_camera.glb | `a TV broadcast camera on a tripod` |
| 13 | 植木 | コートのまわり | planter.glb | `a round green shrub in a square wooden planter box` |
| 14 | 木 | 会場の外（いまは丸い木） | tree.glb | `a stylized round leafy tree with a short trunk` |
| 15 | 照明塔 | 夜の試合（あとで作るとき） | light_tower.glb | `a stadium floodlight tower with a grid of lamps on a tall pole` |

## メモ
- 観客は何百人も並べるので、**面の数を少なく**作るのが大事（多いとタブレットがかくつく）
- 色はゲーム側で少し変えられるので、観客は5種類あれば、色ちがいで大人数に見せられます
- ラケットは、キャラごとの色に塗りかえて使う予定です
