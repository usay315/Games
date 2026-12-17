# 素材の決まり（ASSET_CONTRACT）

ゲームに入れる素材は、すべてこの決まりに合わせる。数字で判定できるものは `node tools/pipeline/cli.mjs validate` が自動でチェックする（決まりの数字は `assets/pipeline.json` の `contracts`）。見た目の良し悪しは人がタブレットで見る。

## 3D モデル（.glb）
| 項目 | 決まり | 自動チェック |
|---|---|---|
| 単位 | 1 = 1m。実際の大きさ（`height` に書いた高さ ±3%） | ✔ height |
| 足元 | いちばん下が y = 0（±1cm） | ✔ ground |
| まん中 | 左右・前後のまん中が原点 | ✔ center（警告） |
| 正面 | +Z を向く（glTF の決まり）。骨入りのキャラは「左腕が +X 側」で判定（横向き・うしろ向きなら、直す `optimize.yaw` の値も出す）。小物は `tools/model-sheet.html?view=front` で目で確かめる（Tripo の小物は +X 向きで出てくることがある → マニフェストの `optimize.yaw: -90`） | ✔ facing（キャラ） |
| 形式 | GLB 1ファイル。形は Draco 圧縮（`DRACOLoader` で読む） | ✔ compressed |
| 絵 | WebP。色と凹凸の絵は KTX2（Basis ETC1S。GPU に縮めたまま載る）。キャラの色の絵だけは WebP のまま（顔の大写しのため）。決め方はマニフェストの `ktx2`。一辺の上限：キャラ 2048 / 小物 1024 / 観客・木・小さい物 512 | ✔ texSize |
| 色 | 絵（テクスチャ）があること（色なしは不可） | ✔ textured |
| テカリ | 粗さ（roughness）の下限・金属（metalness）の上限を守る | ✔ shine / metal（警告） |
| 描画の回数 | 材質の数＝描画の回数。観客 1、小物 3 以下 | ✔ draws（警告） |

### 種類ごとの重さの上限
| 種類 | 三角形 | 絵 | ファイル | 並べ方 |
|---|---|---|---|---|
| キャラ（character） | 20,000 | 2048 | 4MB | 1体ずつ |
| 小物（prop：審判台・ベンチ・照明塔・スコアボード） | 8,000 | 1024 | 600KB | 1〜数個 |
| 小さい物（smallprop） | 3,000 | 512 | 250KB | 数個 |
| 木（tree） | 4,000 | 512 | 300KB | `InstancedMesh`（種類ごとに描画1回） |
| 観客（crowd） | 2,000 | 512 | 200KB | `InstancedMesh`。数百人なら遠くは板（ビルボード）か軽い版に |

画面全体の上限（iPad で 60fps の目安）：三角形 40万・描画 180回・GPU の絵 256MB・ダウンロード 25MB（`budget` で確認）。キャラ（`char.`）は、同時に画面に出る2体ぶんだけ数える（`budget.onScreen`）。

### キャラ（骨と動き）
- 骨は **Mixamo の名前**（`mixamorig:Hips` など。頭の `mixamorig:` は three.js の読みこみで消えることがあるので、検査では無視する）。必須の骨20本：Hips, Spine, Spine1, Spine2, Neck, Head, Left/Right の Shoulder・Arm・ForeArm・Hand・UpLeg・Leg・Foot
- 動き（アニメーションの名前）：`idle`・`run` は必須。テニスの動き（`forehand`・`backhand`・`serve`・`smash`）は Tripo のプリセットにないので、別に用意する（`docs/toolchain.md`）
- ラケットは右手（`RightHand` の骨）に付ける。ラケットのモデル（`prop.racket`）は、原点がグリップの端・頭が -Y・面が Z・長さ 0.61m（`optimize.align: long` で自動でそろえる）。ガットは形でなく、ゲームで透ける絵をはる（`optimize.hollow`）
- 元の絵（デザイン画）：T ポーズ（腕は体から 45°）、無地の背景、服は体にそった形（ゆったりした重ね着は骨入れでくずれやすい）
  - T ポーズでない絵は、Tripo の API で T ポーズに直せる（マニフェストの `source.tripo.tpose`。`tools/pipeline/README.md`）

## 空・テクスチャ
- HDRI：Poly Haven の `.hdr`。光と映りこみ用は 1k で十分（背景は今の空の JPG を使える）
- 背景の空（`kind: sky`）：Poly Haven の色調整ずみの JPG の上半分を、横 4096px（4:1）の JPG に。てんき（ゆうがた・よる）のように、えらんだときだけ読む物は `"load": "select"`。JPG のとなりに同じ名前の `.ktx2` も作る（ゲームは KTX2 を先に読み、読めなければ JPG）
- PBR テクスチャ：`_diff`（色）・`_nor_gl`（法線：OpenGL 形式）・`_rough`（粗さ）。ゲーム用は 1024px 以下（芝生など細かく繰り返す物は 512px）

## 音
- 効果音：モノラル mp3。ピーク -1dBFS にそろえる（短い音は LUFS が測れないため）。前後の無音は切る
- BGM・歓声など長い音：ステレオ mp3。大きさは BGM -20 LUFS、歓声 -18 LUFS くらい。ループする物は継ぎ目をクロスフェード（ざわめきなど拍のない音：`"loop": true`）。拍のある曲は `"loop": "best"`（曲の中の同じに聞こえる2か所でつなぐ。小節がずれない）
- 声（短いせりふ）：効果音と同じ形（`kind: sfx`）。声のモデルで作るときは `"tts"`（読む文）と `"voice"`（声の id）。APIキーに `text_to_speech` の権限がいる
- ゲームが読む一覧：`assets/audio/manifest.json`（いまの効果音は `assets/sfx/manifest.json`）

## 名前と置き場所
| 種類 | 元データ（git に入れない） | ゲーム用 |
|---|---|---|
| モデル | `assets/_raw/models/` | `assets/models/<種類>/<名前>.glb` |
| テクスチャ | `assets/_raw/tex/` | `assets/tex/pbr/<名前>/` |
| HDRI | （そのまま） | `assets/hdri/` |
| 背景の空 | `assets/_raw/sky/` | `assets/tex/sky_<名前>.jpg` |
| 音 | `assets/_raw/audio/` | `assets/audio/sfx/`・`assets/audio/bgm/` |
- 外から受け取るファイルは `assets/_inbox/<素材id>.glb`（例：`assets/_inbox/prop.umpire_chair.glb`）
- 大きい元データ（Tripo の高精細版など）は GitHub のリリースに置き、マニフェストの `source.release` から取る

## 出典（ライセンス）
- パイプラインが取ってきた素材は `assets/credits.json` と `assets/CREDITS.md` に自動で書く（手で直さない）
- Poly Haven・Freesound は CC0。Tripo・ElevenLabs は有料プランの商用利用の条件に従う（Eleven Music はアーティスト名・曲名をプロンプトに入れない）
- 本物のブランド・ロゴ・既存ゲームのキャラや絵柄は使わない（プロンプトの共通の一文で「no text, no logos」）
