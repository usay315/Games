# 素材の決まり

ゲームに入れる素材は、すべてこの決まりに合わせる。モデルの数字は `validate`、画面全体の重さは `budget` が検査する。数字は `assets/pipeline.json` の `contracts` と `budget` にあり、変えるときはこの文書も直す。

```bash
node tools/pipeline/cli.mjs validate
node tools/pipeline/cli.mjs budget
```

見た目の良し悪しは、人が iPad で判断する。素材の作り方は [tools/pipeline/README.md](../tools/pipeline/README.md) にある。

## 3D モデル

形式は GLB 1ファイル。形は Draco で圧縮する。検査は meshopt も通すが、ゲームが読めるのは Draco だけ。

| 項目 | 決まり | 検査の名前 | 外れたとき |
|---|---|---|---|
| 大きさ | 1 = 1m。`height` の ±3% | `height` | 不合格 |
| 足元 | 一番下が y = 0（±1cm） | `ground` | 不合格 |
| 中心 | 左右と前後の中心が原点。ずれは幅の 10% まで | `center` | 警告 |
| 正面 | +Z を向く | `facing` | 不合格（骨入りのみ） |
| 三角形、ファイル、テクスチャの大きさ | 下の表の上限まで | `tris`、`bytes`、`texSize` | 不合格 |
| 描画の回数 | 下の表の目安まで。材質1つで1回 | `draws` | 警告 |
| 色 | テクスチャがある | `textured` | 不合格 |
| 圧縮 | 形が圧縮してある | `compressed` | 警告 |
| つや | 粗さが下限以上、金属が上限以下 | `shine`、`metal` | 警告 |

骨のない小物の向きは、自動では検査できない。`tools/model-sheet.html?view=front` を開き、前面が見えることを目で確かめる。Tripo のモデルは +X を向いて出てくることが多く、マニフェストの `optimize.yaw: -90` で直す。

### 種類ごとの上限

マニフェストの `contract` で種類を選ぶ。1つの素材だけ変えるときは、その素材の `check` に書く。

| `contract` | 三角形 | テクスチャの一辺 | ファイル | 描画 | 粗さの下限 | 金属の上限 |
|---|---|---|---|---|---|---|
| `character`（キャラ） | 20,000 | 2048px | 4MB | 4回 | 0.45 | 0.2 |
| `prop`（審判台、ベンチなど） | 8,000 | 1024px | 600KB | 3回 | 0.45 | 0.5 |
| `smallprop`（ラケット、くつなど） | 3,000 | 512px | 250KB | 2回 | 0.45 | なし |
| `tree`（木） | 4,000 | 512px | 300KB | 2回 | 0.7 | なし |
| `crowd`（観客） | 2,000 | 512px | 200KB | 1回 | 0.6 | なし |

実際の素材は、上限より軽く作ってある。キャラのテクスチャはすべて 1024px、観客は約 500 三角形、木は約 1,200 三角形。木と観客は `InstancedMesh` でまとめて描く。

### 画面全体の上限

iPad の Safari で 60fps を保つための目安。

| 項目 | 上限 |
|---|---|
| 三角形 | 40万 |
| 描画の回数 | 180回 |
| GPU のテクスチャ | 256MB |
| はじめに読む量 | 25MB |
| 選ぶと読む量（`"load": "select"`） | 10MB |

三角形、描画、GPU のテクスチャは、同時に画面に出る数だけを数える。キャラ2体、くつ2足、マイせんしゅの飾り4つ（`budget.onScreen`）。

### テクスチャの形式

テクスチャは WebP にし、一部を KTX2（Basis ETC1S）に変える。KTX2 は GPU に圧縮したまま載るので、メモリが少なくてすむ。

| 素材 | KTX2 にするテクスチャ |
|---|---|
| 小物、木、観客 | 色と法線 |
| キャラ、おばけ | 法線だけ。色は顔の画質を保つため WebP |
| ギアのくつ | なし |
| 背景の空 | すべて。同じ名前の JPG も置く |
| コートと芝生などの質感 | ゲームが画素を塗りかえるもの以外。同じ名前の JPG も置く |

画質は 128。設定はマニフェストの `ktx2` と、素材ごとの `optimize.ktx2`（空と質感は `ktx2`）にある。

### キャラの骨と動き

- 骨の名前は Mixamo 形式。頭につく `mixamorig:` は、three.js が読むときに消えることがあるので、検査では無視する
- 必要な骨は20本。`Hips`、`Spine`、`Spine1`、`Spine2`、`Neck`、`Head` と、左右の `Shoulder`、`Arm`、`ForeArm`、`Hand`、`UpLeg`、`Leg`、`Foot`。足りないと不合格（`bones`）
- 動きは `idle` と `run` が必要（`clips`）。打つ、飛びこむなどの動きは、`js/avatar.js` が骨を直接動かして作る
- 正面は、左腕が +X 側にあるかで判定する。向きがちがうときは、`validate` が `optimize.yaw` に書く値を出す
- 元の絵は、腕を横に広げた T ポーズ、正面、全身、無地の背景、手に何も持たない。服は体に沿った形にする。ゆったりした重ね着は、骨を入れるとくずれやすい

おばけ（`char.ghost`）は足がなく、人の骨を入れられない。骨のないモデルとして `prop` の決まりを使う。

### ラケット

長さは 0.61m。頭が -Y、面が Z を向き、グリップの端が y = 0.01 にくる。`optimize.align: "long"` で自動でそろう。検査は足元の代わりに、一番上の位置を見る（`origin`、±1cm）。

ガットは形に入れず、ゲームで透ける絵をはる（`optimize.hollow`）。

## 空と質感

| 素材 | 形式 | 大きさ |
|---|---|---|
| 光と映りこみの空（`hdri`） | `.hdr` | 1k |
| 背景の空（`sky`） | JPG と KTX2。横4：縦1 | 横 4096px（雨は 2048px） |
| 質感（`pbr`） | JPG と KTX2 | 512px |

質感は3枚1組で、名前の終わりを `_diff`（色）、`_nor_gl`（法線、OpenGL 形式）、`_rough`（粗さ）にする。

## 音

すべて mp3。前後の無音は切る。

| 種類 | チャンネル | 音量 |
|---|---|---|
| 効果音と声（3秒未満） | モノラル | ピーク -1〜-4 dBFS |
| 試合とメニューの曲 | ステレオ | -20 LUFS |
| 勝ったときの曲 | ステレオ | -18 LUFS |
| ざわめき、波、雨、風、手拍子 | ステレオかモノラル | -24〜-25 LUFS |

- 短い音は LUFS を正しく測れないので、ピークでそろえる。3秒未満の音に `lufs` を書いても効かない
- くり返す音は継ぎ目をなくす。拍のない音は `"loop": true`、曲は `"loop": "best"`

## 置き場所

| 種類 | 元データ（git に入らない） | ゲーム用 |
|---|---|---|
| モデル | `assets/_raw/models/` | `assets/models/<種類>/` |
| 光の空 | なし | `assets/hdri/` |
| 背景の空 | `assets/_raw/sky/` | `assets/tex/sky*.jpg`、`.ktx2` |
| 質感 | `assets/_raw/tex/` | `assets/tex/pbr/<名前>/` |
| 効果音と曲 | `assets/_raw/audio/` | `assets/audio/sfx/`、`amb/`、`bgm/` |
| フォント | `assets/_raw/fonts/` | `assets/fonts/` |
| アイコン | なし | `assets/icons/` |

- キャラの元の絵は `assets/_design/` に置き、git に入れる
- 別の場所で作ったモデルは `assets/_inbox/<素材id>.glb` に置く
- 音の一覧は2つある。`assets/audio/manifest.json` は自動で書かれ、`assets/sfx/manifest.json`（録音の効果音）は変えない

## 出典と権利

- 出典は `assets/credits.json` と `assets/CREDITS.md` に自動で書かれる。手で直さない
- Poly Haven と Freesound の素材は CC0。フォントは SIL Open Font License。Tripo と ElevenLabs は、それぞれの利用規約に従う。ElevenLabs の無料プランで作った音には、elevenlabs.io の表記がいる
- 実在のブランド、ロゴ、既存のゲームのキャラや絵柄は使わない。音楽の指示文に、アーティストの名前や曲名を入れない
- 絵柄をそろえるため、Tripo の指示文の最後には、マニフェストの `style.suffix` が自動でつく。変えると新しい素材だけ絵柄がずれるので、変えない
