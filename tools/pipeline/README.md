# 素材パイプライン（tools/pipeline）

外部ツール（Poly Haven・Tripo・ElevenLabs）の素材を、**人が手で操作しなくても**「取る → 作る → 軽くする → 検査する → 画面で確かめる」まで進めるための道具。ゲーム本体（`js/`・`index.html`）は変えない。

- 素材の一覧表：`assets/pipeline.json`（マニフェスト）。ここに書けば、あとはコマンド1つ
- 素材の決まり：`docs/ASSET_CONTRACT.md`
- 全体の考え方・評価：`docs/toolchain.md`

## はじめに（1回だけ）
```bash
cd tools/pipeline && npm install
```
Mac で画面の撮影やブラウザ自動操作を使うときは、さらに `npx playwright install chromium`。

## よく使うコマンド（リポジトリのいちばん上で）
| やりたいこと | コマンド |
|---|---|
| どこまでできているか見る | `node tools/pipeline/cli.mjs status` |
| マニフェストどおりに全部進める | `node tools/pipeline/cli.mjs build` |
| 一部だけ（例：観客） | `node tools/pipeline/cli.mjs build crowd` |
| 決めた順番で（例：Tripo の第1弾） | `node tools/pipeline/cli.mjs build --batch 1` |
| Tripo の残高・使った量 | `node tools/pipeline/cli.mjs tripo balance`・`tripo spend` |
| 何をするかだけ見る（お金を使わない） | `node tools/pipeline/cli.mjs build --dry-run` |
| 決まりに合っているか | `node tools/pipeline/cli.mjs validate` |
| 画面全体の重さの見積もり | `node tools/pipeline/cli.mjs budget` |
| ゲームの文を変えたあと（太い字のフォントを作り直す） | `node tools/pipeline/cli.mjs build font.display` |
| ゲームの名前・ロゴを変えたあと（ホーム画面のアイコンを作り直す） | `node tools/pipeline/cli.mjs build font.display icon.app` |
| ゲームの画面を自動で撮る（タイトル → メニュー → フリーたいせん → 1ゲーム → コート＆てんき → 試合。はじめての「はじめて？」は「あとで」） | `node tools/pipeline/cli.mjs shots --preset game` |
| ライティング調整ページを撮る | `node tools/pipeline/cli.mjs shots --preset lookdev` |
| モデル一覧を撮る | `node tools/pipeline/cli.mjs shots --preset models` |
| 動きのシートを撮る（コマ割り・ラケットとボールのずれ） | `node tools/pipeline/cli.mjs shots --preset motion` |
| 足すべりを 測る（足を 地面に 止める 前と 後。キャラ × 場面の 表と コマ割り） | `node tools/pipeline/cli.mjs shots --preset studio [--query chars=yu,rex,my_bear]` |
| 全画面の 自動巡回（画面の 大きさ 6つ × 全画面。ボタンの はみ出し・重なり・小ささ・文字の 切れ・4年生 より 上の 漢字・鳴りっぱなしの 音・試合 → やめる の くりかえしで メモリ） | `node tools/pipeline/cli.mjs shots --preset tour [--only ipad-land,phone-port] [--loops 8]` |
| 自動バランス監査（「自動の 自分」が 本物の 試合を 早送りで 何千回も して、キャラの 強さ・タワーの かべ・サバイバル・トーナメント・ハプニング・なかよし Lv・コインの たまり方・へんしんチケットの 強さを 表に） | `node tools/pipeline/cli.mjs balance [--quick] [--suite chars,tower]` |
| 重さの ベンチ（ゲームを `?bench=1` で ひらき、おなじ 試合を 自動で 回して 描く 回数・三角形・GPU の 絵の 量を 表に。fps は iPad で 見る） | `node tools/pipeline/cli.mjs perf [--quality light \| all] [--size ipad-mini] [--secs 10] [--query ktx2=0]` |
| 手元で開く（iPad からも同じ Wi‑Fi で） | `node tools/pipeline/cli.mjs serve` |

## コマンドの中身
| コマンド | すること | 外部サービス |
|---|---|---|
| `polyhaven search hdris --cat skies --q midday --html out.html` | 空・テクスチャ・モデルを探す。`--html` でサムネイル付きの見比べページ | Poly Haven の公開 API（キー不要） |
| `polyhaven get <id> --res 1k` | 取ってくる。出典を `assets/CREDITS.md` に自動で書く | 同上 |
| `polyhaven sky <id>` | 色調整ずみの JPG（tonemapped）を `assets/_raw/sky/` に取る。ゲーム用の背景の空は、マニフェストの `kind: sky` で `build`（下の「背景の空」） | 同上 |
| `tripo gen <素材id> [--dry-run] [--max-spend N]` | （T ポーズの絵 →）生成 →（骨入れ → 動き）→ ダウンロード。送った仕事は `assets/_raw/tripo-tasks.json` に記録し、二重にお金を使わない | Tripo API v3（`TRIPO_API_KEY`） |
| `tripo balance`・`tripo spend` | 残高と、素材ごとに使ったクレジットの合計 | 同上 |
| `tripo sheet [素材id…]` | Tripo Studio の画面で手で作るときの「貼りつけ用シート」（プロンプト＋設定＋置き場所） | なし |
| `audio gen [素材id…] [--dry-run]` | 効果音（ElevenLabs Sound Effects）・BGM（Eleven Music）・声（せりふ。Text to Speech：マニフェストの `"tts"`＝読む文・`"voice"`＝声の id）を作り、後処理 | ElevenLabs API（`ELEVENLABS_API_KEY`） |
| `audio post <in> <out> --trim --peak -1 --lufs -20 --loop` | 無音を切る・大きさをそろえる・ループのつなぎ目をなめらかに。`--loop best`（マニフェストでは `"post": { "loop": "best" }`）：拍のある曲は、曲の中の「同じに聞こえる2か所」（はじめの近く・終わりの近く）を探して、その間だけを使う（拍・和音がつながる。`findLoop`）。`--robot 1.08`（マニフェストでは `"post": { "robot": 1.08 }`）：ロボットの声（高さを 1.08倍・金属っぽい 短い ひびき。ロボマルの 声） | なし（ffmpeg） |
| `glb inspect <file>` | 三角形・大きさ・絵・骨・動きを表示 | なし |
| `glb optimize <in> <out> --height 2.2 --faces 8000 --tex 1024` | gltf.report と同じ処理をコマンドで：大きさ・足元・まん中をそろえ、減らし、絵を縮め（WebP）、テカリを抑え、Draco で圧縮 | なし |
| `glb optimize <in> <out> --height 0.61 --align long --top 0.01` | 長い物（ラケット）：向きをそろえる（原点＝細い端・太い端が -Y・面が Z）。下の「長い物」 | なし |
| `glb optimize <in> <out> --height 0.15 --tex 256 --color-only` | 色の絵だけ残す（凹凸・粗さと金属・影の絵を外し、つやなしに）。下の `optimize.colorOnly` | なし |
| `glb optimize <in> <out> --tex 1024 --ktx2 [128]` | 色と凹凸の絵を KTX2（GPU に縮めたまま載る形）に。数は画質（1〜255）。下の「KTX2」 | なし |
| `browser login/record/run <レシピ>` | API がないサービスをブラウザで自動操作（下の「ブラウザの自動操作」） | 各サービス |

## 素材の流れ
```
            ┌ Poly Haven API ───────────────┐
マニフェスト ┼ Tripo API（キーがあれば）────┼→ assets/_raw/（元データ・git に入れない）
            ├ ElevenLabs API（キーがあれば）┤        │ glb optimize / audio post / 画像の縮小
            ├ GitHub のリリース（過去の生成物）┤        ↓
            └ assets/_inbox/ に置いたファイル ┘   assets/models・assets/audio・assets/tex/pbr・assets/hdri（ゲーム用）
                （Studio・ブラウザ自動操作から）          │ validate（決まり）・budget（重さ）
                                                         ↓
                                     tools/model-sheet.html・tools/lookdev.html・shots（自動撮影）
```
- キーがない生成は止まらずに「人が要ること」の一覧に出る（Studio に貼る文と、ダウンロードの置き場所）
- `assets/_inbox/<素材id>.glb` に置けば、次の `build` で取りこまれる
- `placeholder`（仮置き）：色なしの1回目の Tripo 小物などを仮に使う。本物ができたら自動で差しかわる

## APIキー（鍵）
- Mac：リポジトリのいちばん上に `.env.local` を作り、`TRIPO_API_KEY=tsk_…`、`ELEVENLABS_API_KEY=…` と書く（git には入らない）
- クラウドの作業環境
  - 鍵は環境の「ネットワークの秘密」に登録する（Claude に頼めば登録画面を出せる）。登録すると、その送り先（`openapi.tripo3d.ai` など）への通信も許可される
  - 動かすときは `TRIPO_API_KEY=proxy` のような**仮の値**を渡す。通信の途中で本物の鍵に差しかわるので、本物の鍵はプログラムにもログにも出てこない
  - できたモデルのダウンロード先は別の住所（`openapi-dl.data.tripo3d.com`）。作業環境の通信の許可に入れてある（2026-12-05）
- Tripo の API のクレジットは、Tripo Studio（Web 画面）の月額プランのクレジットとは別（Tripo のヘルプより）

## お金を使いすぎないしくみ（Tripo）
- 1回の `build`・`tripo gen` で使ってよい量に上限がある：`assets/pipeline.json` の `tripo.maxSpendPerRun`
  - 残高の単位ごとに書く。Tripo の API の残高は **USD（ドル）** で返ってくる（2026-12 に確認）。いまは `{"USD": 3, "credits": 300}`
  - 単位の上限が書かれていなければ送らない（知らない単位で使いすぎないため）
  - その回だけ変えるなら `--max-spend 5`（残高の単位で）
- 料金表には頼らず、**残高の差**で数える。新しい仕事を送る前に「ここまでに使った量＋いちばん高かった仕事の量」が上限をこえるなら、送らずに止まる
- 使った量は仕事ごとに `assets/_raw/tripo-tasks.json` に残る。合計は `tripo spend`
- 同じ素材の仕事は使い回す（途中でダウンロードが失敗しても、もう一度 `build` すれば、払い直さずに続きから）。わざと作り直すときだけ `tripo gen <素材id> --force`
- 素材をマニフェストから消したら、ファイルも消して `build` する。マニフェストにもファイルにもない素材の出典は、`build` が `credits.json`・`CREDITS.md` から消す（手で直さない）
- 作る順番は `assets/pipeline.json` の `batches`（第1弾：木3種・審判台・ベンチ・照明塔、第2弾：スコアボード・ボールかご、第3弾：ユウ、第4弾：ガク・ハル・リン）

## キャラ（骨・動きつき）を Tripo で作る
- 元の絵が T ポーズでなければ、Tripo の API（image-to-image の `t_pose` テンプレート）で直す。マニフェストの `source.tripo.tpose: { "from": 元の絵 }`
  - `image`（T ポーズの絵）がなければ、`from` から作って `image` に置き、**そこで一度止まる**。絵を見て、よければもう一度 `build`
  - 気に入らなければ、絵を消して `tripo gen <素材id> --force`
- 絵柄をそろえて新しいキャラの絵を作るときは、いくつかの絵＋指示：`tpose: { "inputs": [絵柄の見本, キャラの見本], "prompt": "…" }`
  - 例（ガク・ハル・リン）：1枚目＝ユウのデザイン画（絵柄）、2枚目＝ゲームの手づくりのキャラを正面から描いた絵（`assets/_design/<キャラ>_ref.png`：色・髪形）。指示に「T ポーズ・ラケットなし」も書く
- 骨入れは Mixamo 形式（`tripo.rig`）。動きはプリセットを5つまで（`tripo.animations`）
  - 動きつけは「形も一緒に出す」「その場で動く」（`tripo.retarget`）。形を出さない設定だと、動きだけのファイルになる
- Tripo の出力は横（+X）を向くことがある。`validate` の facing が `optimize.yaw` の値を教えるので、マニフェストに書いて `build`（骨ごと回る）
- 確かめる：`tools/model-sheet.html?ids=char.yu&view=front&anim=none`（T ポーズ）、`&anim=run`（動き）

## もっと軽くする（たくさん並べる素材）
- マニフェストの素材に `optimize.faces`（三角形の数の目安）を書くと、決まり（contract）の上限より少なく減らせる
- 形がくずれないように止まって、目安まで減らないときは `optimize.simplifyError` を上げる（既定 0.01。骨入りは 0.005）。例：観客は `faces: 500, simplifyError: 0.05`、木は `faces: 1200, simplifyError: 0.04`
- `optimize.tex`（絵の一辺の px）を書くと、決まりの上限より小さくできる。例：ガク・ハル・リンは `tex: 1024`（4人とも 2048px だと、`budget` の GPU の絵が上限をこえる）
- `optimize.colorOnly: true`：色の絵だけ残す（凹凸・粗さと金属・影の絵を外し、つやなしにする）。ゲームの小物は軽い材質（Lambert）で色の絵しか使わないので、そのぶんファイルが軽くなる。例：ギアのくつ（`prop.shoe_*`。`tex: 256` もあわせて 1足 約 28KB）
- `budget` の `onScreen`（マニフェストの `budget.onScreen`：id の頭 → 同時に画面に出る数）：同時に出ない素材は、重い順にその数だけ数える。例：`"char.": 2`（キャラは10人いても、画面に出るのは2人。出ていないキャラの絵はゲームが GPU からおろす）・`"prop.shoe_": 2`・`"prop.my_": 4`（マイせんしゅの パーツは 4か所）。ダウンロードは ぜんぶ数える
- 減らしたら `shots --preset models` で形を見る

## KTX2（GPU に縮めたまま載る絵：VS-1b）
- JPG・WebP の絵は、GPU に載るときに 1画素 4バイトに広がる。KTX2（Basis Universal の ETC1S）は、ブラウザが端末の形式（iPad は ASTC か ETC2、パソコンは BC7 など）に変えて、1画素 0.5〜1バイトのまま載せる。GPU の絵が約 1/4〜1/8 になる
- マニフェストのいちばん上の `ktx2`（`quality`・`slots`）が全部のモデルと空の決まり。素材ごとに `optimize.ktx2`（空は `ktx2`）を `false` にすると、その素材だけやめる。`{ "quality": 200 }` のように書くと、その素材だけ変える
  - `slots`：KTX2 にする絵の使われ方（いまは `baseColorTexture|normalTexture`）。キャラの材質（Lambert）は色と凹凸の絵しか使わないので、粗さと金属の絵は WebP のまま（GPU には載らない）
  - 絵は先に大きさだけそろえて PNG（画質が落ちない形）にしてから KTX2 にする（WebP と KTX2 で 2回 画質を落とさない）
  - `contracts`：決まりの種類（`contract`）ごとの上書き。いまは `character` だけ `slots: normalTexture`（キャラの色の絵は WebP のまま）。ETC1S は顔の大写し（キャラ選び・カットイン）で目のふちがブロック状になり、肌がまだらになるため。おばけ（`prop`）も素材ごとに同じ設定。重ねる順は いちばん上 → `contracts` → 素材ごと
- 空（`kind: sky`）は JPG のとなりに同じ名前の `.ktx2` を書く。KTX2 は読むときに上下を返せないので、作るときに返しておく
- 質感（`kind: pbr`・VS-1d）は、素材に `"ktx2": {…}` を 書くと、`optimize`（大きさを そろえた JPG）の となりに 同じ 名前の `.ktx2` を 書く（上下は 返して おく）
  - `skip`：KTX2 に しない 絵（ゲームが 読んだ あとに 画素を ぬりかえる 芝生・砂の 色の 絵・使わない 絵）。`linear`：名前は `_diff`（色）でも 色では なく 使う 絵（コートの かげり＝aoMap）
  - どの 絵が KTX2 か は `lib/ktx2.mjs` の `pbrKTX2Maps`。ゲームの `js/assets.js` も 同じ 決まりで 読む（`?ktx2=0` で JPG に もどして くらべられる）
  - `budget` は KTX2 の ある 絵は KTX2 の ファイルだけ 数え、GPU の 目安を（ ）に 出す
- ゲームは three.js の `KTX2Loader`（`js/assets.js`。モデルも空も同じ 1つ）で読む。KTX2 が読めないときは、モデルはいままでの形、空は JPG
- エンコーダは npm の `ktx2-encoder`（Basis Universal の wasm）。`lib/ktx2.mjs`
- `inspect`・`budget` は KTX2 の絵を 1画素 1バイト（mipmap で 4/3 倍）で数える（PC の BC7 と同じ。iPad の ETC2 では半分）

## 長い物（ラケット）
- Tripo の出力は置き方がばらばら。マニフェストに `optimize.align: "long"` と `top`（細い端の y）を書くと、`build` が向きをそろえる
  - いちばん長い向き → Y（太い端＝頭が -Y）、いちばん薄い向き → Z（面）、はば → X。長さは `height`。点のちらばり（主成分）で決めるので、ななめに置かれていてもよい
  - 変形は形の点に焼きこむ（骨がないとき）。原点はグリップの端の近く。ゲームは手の骨につけるだけ
- `optimize.hollow`（0.9 など）：ラケットの頭の内側の三角形を消す（軽くするとガットが穴だらけになるため）。頭のだ円（まん中の y・はば・高さ）は GLB のノードの extras（three.js では `userData.racketHead`）に書く。ゲームはそこに透ける糸の絵をはる
- `validate` は、長い物だけ「足元 y=0」のかわりに「いちばん上が y=top」（`origin`）を調べる
- 確かめる：`shots --preset motion`（手に持ったところ）

## 背景の空（kind: sky）
- 背景の空の絵（はれ `sky.day`・ゆうがた・よる・あめ）。空のドームにはる JPG（横長 4:1）と、そのとなりの KTX2（上の「KTX2」）
  - はれの空 `assets/tex/sky.jpg` は、はじめ手で置いていた。VS-1b でマニフェストに書いた（作りなおした絵は前のものと平均 1/255 未満のちがい）
- Poly Haven の色調整ずみの JPG（8k）を `assets/_raw/sky/<name>.jpg` に取って、上半分（地平線より上）を切り出し、はば `sky.width`（4096）に縮める
- 色の調整（マニフェストの `sky`）：`modulate`（`brightness`・`saturation`・`hue`）、`tint`（[r, g, b] をかける）、`levels`（`black`・`white`・`gamma`。色ごとに [r, g, b] でも書ける）
  - 例：ゆうがた `{ "modulate": { "saturation": 1.35 }, "tint": [1.08, 0.98, 0.9] }`（ピンクの雲・オレンジの地平線を少し強く）
  - 例：よる `{ "levels": { "black": 60, "gamma": 2.2 } }`（元の絵は明るすぎるので、空を紺に。月と星は明るいまま）
- 光と映りこみ（HDRI）は別の素材（`kind: hdri`）。同じ空を使うときは、両方をマニフェストに書く
- `"load": "select"`：えらんだときだけゲームが読む素材（てんき・くつ・マイせんしゅの体と パーツ）。`budget` は、はじめに読む ぶん（上限 `budget.maxDownload`＝25MB）に入れず、えらぶと読む ぶん（上限 `budget.maxSelect`＝10MB）に べつに 数える

## フォント（kind: font）
- 見出し・ボタンの太い字は、無料のフォント（SIL OFL）。元のフォント（日本語は 2〜5MB）を取って、**ゲームで使う文字だけ**にしぼり、woff2 にする（約 30KB）
- 使う文字は `chars.from` のファイル（`index.html`・`js/*.js`・`manifest.webmanifest`）から集める。コメントの文字は入れない。`chars.extra` はいつも入れる文字
- 文字が変わっていなければ作り直さない。フォントにない文字は表示に出る（その文字は端末の文字で出る）
- 出典は `assets/CREDITS.md` に自動で書く

## アイコン（kind: icon）
- ホーム画面・タブのアイコンは、ゲームのロゴ（`js/logo.js` の SVG。名前は `js/config.js` の `CONFIG.ui`）を**ブラウザで撮って** PNG にする（手作業なし・画像生成 AI なし）
- 大きさは `sizes`（180・192・512）。出す場所は `out` の「-512」を大きさにかえたもの（`assets/icons/icon-180.png` …）
- 先に `font.display` を作っておく（ロゴの文字に使う）。ロゴ・名前・フォントが変わっていなければ作り直さない

## 動きのシート（tools/motion-sheet.html）
- 手づくりの動き（`js/avatar.js`）を、キャラに当てて、決まった時間ごとにコマ割りで並べる。ゲームと同じ順（構える → 先読み → 打ち出す）で、1/120秒きざみで動かす
- 行ごとに「打ち出すコマのずれ」（打ち出す瞬間のラケットの芯とボール）・「当たるコマのずれ」（ゲームはラケットが当たるまで、ボールの絵を打ち出した所に止めて描く。そのときのずれ）・「いちばん近い」を cm で出す。緑 15cm 未満・黄 40cm 未満・赤
- `?view=game|side|front|top`・`?char=gaku`・`?hand=L`・`?rows=fore,back,serve`（行の名前：fore・fore-cpu・back・back-cpu・fore-now・volley・serve・smash・dive・dive-back（バック側へ 飛びこむ）・dive-run（飛びこみ → 走る）・wait（待つ構え）・split・side-r・cheer（ガッツポーズ）・pose（決めポーズ） など）・`?cell=220`（コマの大きさ）・`?classic`（手づくりの体）・`?poses=1`（ポーズの見本を4方向から。ラケットの芯の場所を出す）・`?look=1.3&zoom=2.5`（カメラの 見る 高さと 大きさ。手元を 見る）・`?nogrip`（前の ラケットの にぎり方で 見くらべる）
- `shots --preset motion` で、ゲームのカメラと横からの2枚を撮る（結果の数字も `motion-report.json` に入る）

## 動きスタジオ（tools/motion-studio.html・VS-2）
- 足を 地面に 止める（`js/feet.js`・`CONFIG.anim.feet`）前と 後を 左右に ならべて、同じ 台本（スティックの 向き）で 動かす。速さと 加速は ゲームの `moveActor` と 同じ
- 場面：wait（待つ）・start-stop（走り出し → 止まる）・shuffle・shuffle-l（横歩き）・cut（切りかえし）・back（うしろ歩き）・back-run（うしろへ 走る）・fwd（前へ）・diag（ななめ うしろ）・fidget（小さく 動く）
- 足すべり：足首と つま先の どちらかが 立った ときの 高さ ＋2.5cm より 低い 間を「ついている」と して、その 間に 横へ 動いた 長さを ふみ1回ごとに 足す（かかと → つま先へ ころがる ぶんは 数えない）。まん中・90%・いちばん・地面に うまる 深さ（cm）
- `?char=gaku`（`my_bear`・`my_fox` など マイせんしゅの 体も）・`?hand=L`・`?scn=cut`・`?cam=low|side|feet|game|top|front`・`?sheet=1`（コマ割り。道具が 撮る）
- `shots --preset studio`：`studio.md`（表）と `studio-low.png`・`studio-feet.png`。`--query chars=yu,rex`（表に ならべる キャラ。コマ割りは さいしょの `char`）。めやす（ふみ1回の まん中 2cm）を こえた 場面を しらせる
- ゲームで 足を 止めるのは `?vs=1`（`?vs=0` で 止めない。ふだんは `CONFIG.anim.feet.on`）
- 待つ 間の くせ（VS-3b）：「動き」の さいごに「くせ：…」が 12こ（`?scn=q-spin`・`q-hop`・`q-flex`・`q-stretch`・`q-yawn`・`q-tap`・`q-swing`・`q-strings`・`q-bow`・`q-think`・`q-look`・`q-beep`）。0秒で はじまる。「ゆっくり ×0.25」で 形を 見る。足すべりの 表と `shots --preset studio` には 入れない。キャラごとの くせは `CONFIG.quirk.chars`

## 顔の シール 見本（tools/face-sheet.html・VS-3）
- 顔の シール（`js/face.js`・`CONFIG.face`）を、キャラ × 表情（ふつう・まばたき・＾＾・＞＜・くやしい・びっくり）で ならべる。1列めの「ふつう」が もとの 絵の 顔
- `?chars=yu,gaku`（なし＝16体 ＋ ドラゴン。`my_bear` など マイせんしゅの 体も）・`?size=180`（1まいの 画素）・`?dist=1.5`（カメラの 遠さ）・`?vs=0`（シールなし）・`?variant=gold|dark`（いろちがい）
- `window.__faces.info`：キャラごとの シールを 作る 時間（`ms`：写す・うめる・線・合わせる）
- 目・口の 場所は `CONFIG.face.chars`（頭の 骨から の 長さ）。合わない ときは ここを 直して 見本で 見る
- ゲームで シールを 出すのは `?vs=1`（`?vs=0` で 出さない。ふだんは `CONFIG.face.on`）

## ブラウザの自動操作（API がないとき）
1. `browser login <レシピ>`：ブラウザが開くので1回だけログイン（状態は `~/.tennis-pipeline/` に保存。git には入らない）
2. `browser record <レシピ>`：1回だけ人が操作すると、操作がコードに記録される → Claude がレシピ（`recipes/<名前>.mjs`）に仕上げる
3. `browser run <レシピ> <素材id…>`：マニフェストのプロンプトで自動操作 → ダウンロードを `assets/_inbox/<素材id>.glb` で受け取る → `build`（軽量化・検査）まで自動
- いまあるレシピ：`fake-studio`（仕組みの動作確認用・テストずみ）、`tripo-studio`（下書き：Tripo の画面がこの作業環境から見えないため、ボタンの場所は記録してから埋める）
- 公式 API があるものは API を使う（画面の変更で壊れない）。画面の自動操作は、各サービスの利用規約を先に確かめる。Suno は規約で自動操作を禁じているので対象にしない

## 自動撮影（shots）
- ブラウザを自動で動かし、ゲーム・lookdev・モデル一覧・動きのシートの画面を PNG で残す（`assets/_report/shots/…`）。見比べ用の HTML も作る
- ゲームのコードを変えずに、**描画の回数（draw call）と三角形の数**を数える（WebGL の呼び出しを数える）
- CDN（cdn.jsdelivr.net）に出られない場所でも、npm から同じ版の three.js などを取ってきて代わりに出す
- この作業環境には GPU がないので fps は参考にならない。fps と見た目の最終判断はタブレットで
- `--preset tour`（全画面の 自動巡回。`lib/tour.mjs`）
  - 画面の 大きさ 6つ：`ipad-land`（1180×820）・`ipad-port`・`mini-land`（1133×744）・`phone-land`（844×390）・`phone-port`・`pc`（1440×900）。`--only` で しぼれる
  - じっさいに クリックして まわる：タイトル → メニュー（タブ 4まい：あそぶ・なかま・おみせ・きろく）→ タワー・トーナメント・サバイバル・練習・ずかん・なかまカプセル・どうぐの おみせ・マイせんしゅ・遊び方・せってい → フリーたいせん → コート＆てんき → 試合 → やめる
    - メニューの かくれた タブ（`[data-mpane]`）の 中の ボタンは、先に その タブ（`[data-mtab]`）を おして から おす
    - メニューの タブを 撮る 前に、はじめての「はじめて？ れんしゅう してみる？」の 窓を「あとで」で とじる
  - 画面ごとに 見る こと：画面の 外の ボタン・ボタンの 重なり・ボタンの 上の 物（おせない）・指で おすには 小さい ボタン（40×32 より 小さい）・切れた 文字・画面の 外の 文字・小学4年生 より 上の 漢字（`lib/kanji.mjs` の 440字）・鳴りっぱなしの 長い 音
    - 確かめの 窓（`.overlay` で 画面（`.screen`）では ない もの）が 出て いる ときは 窓の 中だけ。スクロールする 箱の 中は 「画面の 外」に 数えない
  - 画面の 切りかえ（ワイプ）が 終わるまで 待って から おす。行き先の 画面に 着かなければ もう1回。着けなければ エラーに 書く
  - メモリ：さいしょの 大きさで 試合 → やめる を `--loops` 回（ふつう 8。相手は 毎回 ガク。音の 切りかえが 終わる 4.5秒 あとに 測る）。three.js の 形・絵・シェーダー・シーンの 物の 数・JS の メモリ・DOM の 数が、2回め から ふえて、さいごの 3回も まだ ふえて いたら「ふえ続け」
  - 出力：`assets/_report/tour/…/tour.html`（表と スクリーンショット）・`tour-report.json`

## 自動バランス監査（balance）
- ゲームを `?sim=1` で ひらく（描かない・音なし・VS／リプレイ／けっかの 画面を とばす。ふだんの ゲームは かわらない）。`lib/balance-bot.js`（「自動の 自分」）を 入れて、`window.__game.advance` で 試合を 早送り（1試合 0.1〜0.5秒）
  - ボール・CPU・ミス・ひっさつ・ミラクルカウンター・ボス HP・ハプニングは 本物の まま。描かないだけ
  - 自動の 自分：うごきは いどうアシスト。押す 時刻 ＝「ジャスト」の 時刻 ＋ ずれ（ふつう分布）。うでまえ 3つ（はじめて・ふつう・じょうず：ずれ・おくれ・押しわすれ・金色の レーンに 従う わり合い）
- しらべる こと（`--suite` で しぼれる。ふつうは ぜんぶ。`--quick` は 数を 1/4・`--scale 0.5` などでも）
  - `chars`：12人 × 11人（自分 × CPU。ふつうの 子・ふつうの CPU・1ゲーム）。自分で 使った ときと CPU の ときの 勝率
  - `tower`：階ごとの 勝率・1かいから のぼって てっぺんまで 行けるか（まけたら 同じ 階に もう一度）。CPU の ギアは その 階の `gear`
  - `floor`：タワーの 階ごとの 勝率 だけ（のぼるのは なし）。`--scale 3` などで 数を ふやして、階の 強さを 合わせる とき
  - `surv`：サバイバルの 勝ちぬき 人数（ルーレットは ゲームと 同じ きめ方。相手の ギアも ゲームと 同じ）
  - `cup`：トーナメント。カップ 3つ × 回 3つ（1回せん・じゅん決勝・決勝）× うでまえ の 勝率（はじめの 4人・相手は くじ）。CPU の ギアは ゲームと 同じ（`CUPS` の `gear`・`CONFIG.gear.cpuFav`。ボットの `cup`）
  - `happen`：ハプニング 5つと「なし」の 勝率・ラリー・ひっさつ
  - `lv`：なかよし Lv1 と Lv5（タイプ 1人ずつ）
  - `coins`：遊びごとの 1時間の コイン（`js/coins.js` の 計算）と、カプセルで 全員 そろう・全員 Lv5 まで の 回数・1回で 出る へんしんチケットの まい数（`js/capsule.js` の くじを そのまま。ブラウザ なし）
  - `ticket`：へんしんチケット。タワーの むずかしい 階（4・7・9・10階）で、自分が へんしん した ときと しない ときの 勝率（はじめの 4人・はじめてと ふつう）
  - `gear`：ギア（ラケット・くつ。`docs/gear.md`）。1つずつ つけて「いつもの」と くらべる（ふつうの 子・ふつうの CPU・1ゲーム・はじめの 4人）。ハード・晴れで ぜんぶ と、効く 場所（クレースパイク：クレー・雨、コスモブーツ：うちゅう、ウインドフェザー：風）で その ギアと「いつもの」（場所は `lib/balance.mjs` の `GEAR_HOME`）。ボットの `play` に `gear`（ゲームは `?sim=1` の ときだけ `startMatch` の `opt.gear` を 使う）。CPU の ギアは `cpuGear`（`startMatch` の `opt.cpuGear`。ふだんの ゲームでも 使う）
  - `my`：マイせんしゅ（`js/mychar.js`・`docs/kids-wishes.md`）。15ポイントの かたよった 組み合わせ 9つ（みんな 3・パワー5＋スピード3 など。1つ 2〜5。ひっさつは ユウの）で 12人 みんなと やり、同じ 相手と やった「はじめの 4人」の 勝率と くらべる（ふつうの 子・ふつうの CPU・1ゲーム）。組み合わせは `lib/balance.mjs` の `MY_BUILDS`。ボットの `play` に `my`（ゲームは `?sim=1` の ときだけ `sim.setMy` が ある）
- 「気になる所」：勝率が へいきんから 12 より はなれた キャラ・ふつうの 子の 勝率が 25 より 下がる 階・Lv5 で 20 より 上がる・ハプニングで 15 より かわる・へんしんで ふつうの 子の 勝率が 8 より 上がらない／45 より 上がる・ギアで「いつもの」より 10 より かわる・マイせんしゅの 組み合わせが はじめの 4人より 12 より 強い・トーナメントの 回で ふつうの 子の 勝率が 25 より 下がる など（しきいは `lib/balance.mjs` の `TH`）。数が 少なくて 95% の はばが 物さしを ふくむ ときは 出さない
- 本物の 時間は 見つもり（ゲームの 時計 ＋ 1試合 12秒 ＋ ひっさつの リプレイ 3秒 ＋ イベント球の 帯 3秒。`REAL`）
- 出力：`assets/_report/balance/<日時>/balance.md`（表）・`balance.json`（前と くらべる 用）。ページ 3つ（`--jobs`）で ぜんぶ 約 10分
- 自動の 自分は 子どもでは ない。数を 変える 前に、タブレットで 遊んで 確かめる

## 重さの ベンチ（perf）
- ゲームの `js/perf.js`：`?perf=1` で 画面の 上に 小さな 板（fps・1コマの 時間の 分け方 p50/p95/p99・50ms より 長い コマ・JS の 時間・描く 回数・三角形・GPU の 絵の 量・画質の 名前と 細かさ。「じどう」が 細かさを 下げて いる ときは「動的 ×0.8」など：VS-1c）。場面ごと（試合・リプレイ・タイトル など）に 分けて 数え、「コピー」で 文字に して 送れる
- `?bench=1`：ユウ × ガク・ハードコート・晴れ・1セットの 試合を すぐ 始め、自分も 自動で 打つ（いどうアシスト＋ボタン）。はじめの 3秒を すてて 30秒（`&secs=10` で かえる）はかり、おわると「コピー」の 板が 出る。子どもの きろく・ノート・自動の 画質下げ・動的な 細かさは かえない
- `perf` コマンドは この ベンチを ブラウザで 回す（`--quality` ごと・`all` で 5つ）。大きさは iPad mini（1133×744・細かさ 2）が きほん。`--size ipad|phone|pc`
  - `--query ktx2=0` の ように 書くと、ゲームの URL に つけたして はかる（くらべる ため。VS-1d）。`?bench=1&court=beach&weather=sunset` で コートと てんきも かえられる（ふだんは ハード・晴れ）
- 出力：`assets/_report/perf/<日時>/perf.md`（表＋画質ごとの きろく）と 画質ごとの 絵
- この 作業環境は GPU が ないので fps・1コマの 時間は 参考に ならない。くらべるのは 描く 回数・三角形・GPU の 絵の 量。速さは 人が iPad で `?bench=1` を ひらいて「コピー」した 数字で 見る（`docs/quality-up.md`）

## テスト
```bash
cd tools/pipeline && npm test
```
GLB の正規化・検査（骨・動き・正面の向き。横向きも見つける）・Tripo/ElevenLabs の送る中身・音の後処理・ブラウザ自動操作（にせのサイト）・Tripo の流れ（にせの API で、生成→ダウンロード・使った量の記録・上限で止まる・二重に送らない・キャラの T ポーズの絵→3D→骨→動き）を確かめる。

GitHub でも自動で走る（`.github/workflows/tools-test.yml`）：プルリクエストと main への反映のたび、`tools/pipeline/` か `assets/pipeline.json` が変わっていれば動く。鍵は使わず、お金のかかるサービスにも送らない。結果はプルリクエストの画面の「Checks」で見られる。
