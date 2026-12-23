# 素材パイプライン（tools/pipeline）

素材を取る・作る・軽くする・検査する道具と、ゲームの画面、バランス、重さを自動で調べる道具。すべて `cli.mjs` から動かす。

素材は `assets/pipeline.json`（以下、マニフェスト）に書いてから `build` する。ファイルを手で置かない。大きさや重さの決まりは [ASSET_CONTRACT.md](../../docs/ASSET_CONTRACT.md) にある。

- [準備](#準備)
- [素材を足す](#素材を足す)
- [鍵とお金](#鍵とお金)
- [種類ごとの設定](#種類ごとの設定)
- [素材を確かめる](#素材を確かめる)
- [画面を撮る](#画面を撮る)
- [確認用のページ](#確認用のページ)
- [全画面を巡回する](#全画面を巡回する)
- [バランスを測る](#バランスを測る)
- [重さを測る](#重さを測る)
- [ブラウザの自動操作](#ブラウザの自動操作)
- [テスト](#テスト)

## 準備

Node.js 20 以上を使う。

```bash
npm --prefix tools/pipeline ci
```

画面を開くコマンド（`shots`、`balance`、`perf`、`browser`、アイコンの `build`）には Chromium がいる。

```bash
cd tools/pipeline && npx playwright install chromium
```

音の後処理には `ffmpeg` がいる。

ここから先のコマンドは、リポジトリ直下で実行する。引数なしで動かすと、コマンドの一覧が出る。

```bash
node tools/pipeline/cli.mjs
```

## 素材を足す

1. マニフェストの `assets` に1件足す。形の近い素材を写して直すと早い

   ```json
   {
     "id": "prop.bench",
     "kind": "model",
     "contract": "prop",
     "height": 1.7,
     "count": 2,
     "source": { "tripo": { "mode": "text", "prompt": "a tennis player bench …", "face_limit": 6000 } },
     "raw": "assets/_raw/models/bench.glb",
     "out": "assets/models/props/bench.glb",
     "optimize": { "tex": 512, "colorOnly": true, "yaw": -90 }
   }
   ```

2. 何をするかを確かめる。外部サービスには何も送らない

   ```bash
   node tools/pipeline/cli.mjs build prop.bench --dry-run
   ```

3. 作る。取得、生成、軽量化、検査まで続けて進む

   ```bash
   node tools/pipeline/cli.mjs build prop.bench
   ```

4. [モデル一覧](#モデル一覧)などのページで見た目を確かめ、`budget` で画面全体の重さを確かめる

終わった所は飛ばすので、途中で止まっても同じコマンドで続きから進む。鍵がなくて作れない素材は飛ばし、必要な作業を最後に一覧で出す。

### `build` の対象とオプション

| 書き方 | 意味 |
|---|---|
| `build` | すべての素材 |
| `build prop.bench` | 1つだけ |
| `build crowd` | id が `crowd.` で始まるもの |
| `--batch 1` | マニフェストの `batches` に書いた組 |
| `--dry-run` | 中身の表示だけ |
| `--no-generate` | 有料の生成をしない |
| `--only optimize,validate` | 書いた段階だけ（`fetch`、`generate`、`optimize`、`validate`） |
| `--force` | 変更がなくても、軽量化、フォント、アイコンを作りなおす |
| `--max-spend 5` | この回だけ Tripo の上限を変える |

### 元データの扱い

元データは `assets/_raw/` に入る。このリポジトリは公開なので、git には入れない。Tripo に送った仕事の記録（`assets/_raw/tripo-tasks.json`）も同じ。

保管場所は非公開リポジトリ `usay315/games-raw-assets`。見るには、持ち主からの招待がいる。clone しなおした環境では、はじめに取ってくる。

```bash
git clone https://github.com/usay315/games-raw-assets assets/_raw
```

素材を作ったら、その日のうちに `assets/_raw` の中で commit して push する。Tripo は、作ったファイルを7日で消す。

元データと記録がない環境で、鍵を渡して `build` すると、すでにある素材を有料で作りなおしてしまう。必ず id を指定し、先に `--dry-run` で確かめる。生成しないなら `--no-generate` をつける。

元データがないモデルは、`optimize` の設定を変えても作りなおせない。

### 手元のファイルを使う

別の場所で作ったモデルは、`assets/_inbox/<素材id>.glb` に置いて `build` する。元データがまだないときだけ取りこむので、差しかえるときは `raw` に書いたファイルを先に消す。

GitHub のリリースに置いたファイルは、`source.release` に `tag` と `file` を書くと取ってくる。`source.placeholder` に同じ形で書いたものは、本物ができるまでの仮の素材として使う。

Tripo Studio の画面で作るときは、貼りつける文と設定を次のコマンドで出せる。

```bash
node tools/pipeline/cli.mjs tripo sheet prop.bench
```

### 素材を消す

マニフェストの項目とファイルの両方を消し、`build` を動かす。`assets/credits.json` と `assets/CREDITS.md` から出典も消える。この2つは自動で書かれるので、手で直さない。

## 鍵とお金

Tripo と ElevenLabs は有料。先に `--dry-run` で送る中身を確かめる。

### 鍵の置き場所

手元では、リポジトリ直下の `.env.local` に書く。git には入らない。

```
TRIPO_API_KEY=tsk_…
ELEVENLABS_API_KEY=…
```

クラウドの作業環境では、環境の「ネットワークの秘密」に鍵を登録し、環境変数には `TRIPO_API_KEY=proxy` のような仮の値を入れる。通信の途中で本物に差しかわるので、鍵はプログラムにもログにも出ない。Tripo で作ったモデルを受け取るには、`openapi-dl.data.tripo3d.com` への通信も許可する。

### Tripo

```bash
node tools/pipeline/cli.mjs tripo balance            # 残高
node tools/pipeline/cli.mjs tripo spend              # 素材ごとに使った額
node tools/pipeline/cli.mjs tripo gen <素材id> --dry-run
node tools/pipeline/cli.mjs tripo download <task_id> assets/_inbox/<素材id>.glb   # できたモデルを取る
```

- 1回の実行で使える上限は、マニフェストの `tripo.maxSpendPerRun`。残高の単位ごとに書き、いまは `{ "USD": 3, "credits": 300 }`。API の残高は USD で返る。上げるときは人に聞く
- 使った額は、料金表ではなく残高の差で数える。次の仕事で上限を超えそうなら、送らずに止まる。残高の単位に上限が書かれていないときも送らない
- 送った仕事は `assets/_raw/tripo-tasks.json` に残り、次からは同じ仕事を使いまわす。わざと作りなおすときだけ `tripo gen <素材id> --force` を使う
- API のクレジットは、Tripo Studio の月額プランとは別に買う
- これまでの記録では、小物1つが 0.30 USD、キャラ1体が 1.20 USD（T ポーズの絵 0.05、形 0.40、骨 0.25、動き 0.50）

### ElevenLabs

```bash
node tools/pipeline/cli.mjs audio gen <素材id> --dry-run
```

- 使いすぎを止めるしくみがない。id を必ず指定する。id なしの `audio gen` は、元データのない音をすべて作る
- 元データがある音は送らない。作りなおすときだけ `--force` をつける
- 効果音、BGM、声（せりふ）で使うモデルは、マニフェストの `elevenlabs` に書いてある。BGM の API は有料プランだけで使える。声には、鍵に `text_to_speech` の権限がいる

## 種類ごとの設定

| `kind` | 素材 | 出どころ |
|---|---|---|
| `model` | キャラ、小物、木、観客 | Tripo、GitHub のリリース、`_inbox` |
| `hdri` | 光と映りこみに使う空 | Poly Haven |
| `sky` | 背景の空の絵 | Poly Haven |
| `pbr` | コート、芝生、砂の質感 | Poly Haven |
| `sfx`、`bgm` | 効果音、声、曲 | ElevenLabs |
| `font` | 画面の文字 | Google Fonts |
| `icon` | ホーム画面とタブのアイコン | `js/logo.js` |

どの種類にも `"load": "select"` を書ける。選んだときに初めて読む素材の印で、`budget` の数え方が変わる。ゲームの読みこみ方は変わらないので、読む時期は `js/` のコードで決める。

### モデル

`optimize` に書く設定。書かないものは、決まり（`contracts`）の値か既定値になる。

| 設定 | 意味 | 既定 |
|---|---|---|
| `yaw` | 縦の軸で回す角度（度）。正面を +Z に向ける | 0 |
| `faces` | 減らす三角形の数の目標 | 決まりの上限の 95% |
| `simplifyError` | 形のくずれを許す量。目標まで減らないときに上げる | 0.01（骨入りは 0.005） |
| `tex` | テクスチャの一辺の上限（px） | 決まりの上限 |
| `colorOnly` | 色のテクスチャだけ残す | しない |
| `ktx2` | [KTX2](#ktx2) の設定。`false` で使わない | 全体の設定 |
| `align`、`top`、`hollow` | [ラケット](#ラケット)用 | なし |
| `roughMin`、`metalMax` | 粗さの下限と金属の上限 | 決まりの値 |

- `count` はゲームに置く数。`budget` がこの数で重さを計算する。`InstancedMesh` で並べるものは `"instanced": true` にする
- 遠くにたくさん並べるものは、決まりの上限よりさらに減らす。観客は `faces: 500, simplifyError: 0.05`、木は `faces: 1200, simplifyError: 0.04`
- ゲームは小物を色のテクスチャだけで描くので、小物は `colorOnly: true` にするとファイルが軽くなる
- 圧縮は Draco を使う。`glb optimize` では meshopt も選べるが、ゲームは読めない

1つのファイルだけを調べたり、試しに軽くしたりするときは `glb` を使う。

```bash
node tools/pipeline/cli.mjs glb inspect assets/models/props/bench.glb
node tools/pipeline/cli.mjs glb optimize in.glb out.glb --height 2.2 --faces 8000 --tex 1024
```

`glb optimize` は、足元を高さ 0 に、中心を原点にそろえる。そろえないときは `--no-ground`、`--no-center` をつける。絵の形式は `--format`（`webp`、`jpeg`、`png`、変えないなら `keep`）で選ぶ。

### キャラ

元の絵から T ポーズの絵を作り、形、骨、動きの順に Tripo で作る。

T ポーズの絵ができると一度止まる。絵を見て、よければもう一度 `build` する。気に入らなければ絵を消して `tripo gen <素材id> --force` で作りなおす。

- `source.tripo.image`：T ポーズの絵の置き場所。ファイルがあれば、それを使う
- `source.tripo.tpose.from`：元の絵が1枚あるとき。Tripo が T ポーズに直す
- `source.tripo.tpose.inputs` と `prompt`：見本の絵と指示から新しく描くとき。いまのキャラは、ユウのデザイン画（`models/tripo_yu_design.png`）を絵柄の見本にしている
- 骨は Mixamo 形式（`tripo.rig`）。動きは `tripo.animations` のプリセットから5つまで。ゲームが使うのは `idle` と `run` だけで、打つ動きは `js/avatar.js` で作っている
- Tripo のモデルは +X を向いて出てくることが多い。`validate` が、書くべき `optimize.yaw` の値を教える

### ラケット

長い物は、Tripo が置く向きがばらばらなので、`"align": "long"` で向きをそろえる。`height` は長さになる。

- 一番長い向きを Y、一番薄い向きを Z にし、太い端（頭）を -Y に向ける。細い端（グリップ）は `top` の高さに置く
- `hollow` は、頭の内側の三角形を消す。Tripo のガットは軽くするとくずれるため、ゲームでは代わりに透ける絵をはる。頭の大きさは GLB に書きこみ、ゲームが `userData.racketHead` で読む

### KTX2

KTX2（Basis ETC1S）は、GPU に圧縮したまま載せられるテクスチャの形式。JPG や WebP は GPU で1画素4バイトに広がるが、KTX2 なら 0.5〜1 バイトですむ。

設定はマニフェストの一番上の `ktx2` に書く。種類ごとの `ktx2.contracts`、素材ごとの設定の順に上書きする。

| 設定 | 意味 |
|---|---|
| `quality` | 画質（1〜255）。いまは 128 |
| `slots` | 変換するテクスチャの種類。いまは色と法線 |
| `skip`、`linear` | 質感（`pbr`）だけで使う。下を見る |

- キャラは法線マップだけを KTX2 にする。色のテクスチャを変換すると、顔の大写しで目のふちがブロック状になるため、WebP のまま使う
- KTX2 は読むときに上下を返せない。空と質感は、作るときに返してある
- ゲームが KTX2 を読めない端末では、空と質感は同じ名前の JPG を使う

### 背景の空

Poly Haven の色を調整ずみの JPG から、地平線より上を切り出して `out` に書き、となりに KTX2 も書く。`sky` に書く設定は次のとおり。

- `width`：横幅（px）。いまは 4096、雨の空だけ 2048
- `modulate`：`brightness`、`saturation`、`hue`
- `tint`：`[r, g, b]` を色にかける
- `levels`：`black`、`white`、`gamma`。夜の空は `{ "black": 60, "gamma": 2.2 }` で暗くしている

光と映りこみに使う空（`hdri`）は別の素材なので、同じ空を使うときも両方書く。

Poly Haven の素材は、次のコマンドで探せる。

```bash
node tools/pipeline/cli.mjs polyhaven search hdris --cat skies --q sunny --html assets/_report/skies.html
node tools/pipeline/cli.mjs polyhaven info <id>    # 作者や分類
```

### 質感

`source.maps` に書いたテクスチャを取り、`post` の大きさに縮める。`ktx2` を使うときの注意が2つある。

- `skip`：KTX2 にしないテクスチャ。ゲームが読んだあとに画素を塗りかえるもの（芝生と砂の色）は JPG が要る
- `linear`：名前は色（`diff`）でも、色として使わないテクスチャ。コートの `diff` は光の陰りに使う

どのテクスチャを KTX2 で読むかは、`lib/ktx2.mjs` と `js/assets.js` の両方に `pbrKTX2Maps` がある。変えるときはそろえる。

### 音

`source.elevenlabs` に作り方を、`post` に後処理を書く。

- 効果音は `text`（英語で具体的に）と `duration`、BGM は `prompt` と `length_ms`、声は `tts`（読む文）と `voice`（声の id）
- `variations` を書くと、その数だけ作り、`just0.mp3`、`just1.mp3` のように番号がつく
- 作った音の一覧は `assets/audio/manifest.json` に自動で書かれ、ゲームがこれを読む

| `post` | 意味 |
|---|---|
| `trim` | 前後の無音を切る |
| `peak` | 最大の音量（dBFS）。3秒未満の音はいつもこれでそろえる。既定は -1 |
| `lufs` | 平均の音量（LUFS）。3秒以上の音にだけ効く |
| `loop` | `true` は終わりと始まりを重ねる。`"best"` は拍のある曲用 |
| `mono` | 1チャンネルにする。効果音は既定で `true` |
| `kbps` | mp3 のビットレート |
| `fadeOut` | 終わりの何秒で小さくして消すか |
| `robot` | ロボットの声にする。数は高さの倍率 |

`"loop": "best"` は、曲の初めと終わりから同じに聞こえる2か所を探し、その間だけを使う。拍がずれない。ざわめきや波のように拍のない音には `true` を使う。

手元の音で試すときは、同じ処理をコマンドで動かせる。`fadeOut` は `--fade-out 0.5` のように書く。

```bash
node tools/pipeline/cli.mjs audio post in.wav out.mp3 --trim --peak -1
node tools/pipeline/cli.mjs audio measure out.mp3
```

### フォント

画面に出る文字だけを抜き出して woff2 にする。画面の文を変えたら、必ず作りなおす。

```bash
node tools/pipeline/cli.mjs build font
```

使う文字は `chars.from` のファイルから集める（コメントは除く）。`*` は1段のフォルダだけに効くので、`js/` の下にフォルダを足したら `chars.from` にも足す。英数字だけの `font.num` は集めず、`chars.extra` に書いた記号だけを足す。フォントにない文字は、端末のフォントで表示される。

### アイコン

ゲームのロゴ（`js/logo.js`、名前は `js/config.js` の `CONFIG.ui`）をブラウザで撮り、`sizes` の大きさの PNG にする。ロゴの文字に `font.display` を使うので、名前を変えたら両方作りなおす。

```bash
node tools/pipeline/cli.mjs build font.display icon.app
```

## 素材を確かめる

```bash
node tools/pipeline/cli.mjs status      # どこまでできているか
node tools/pipeline/cli.mjs validate    # 決まりに合っているか
node tools/pipeline/cli.mjs budget      # 画面全体の重さ
```

`status` の「元データ」は `assets/_raw/` にあるか、「ゲーム用」は `out` があるかを示す。

`validate` は、合格した項目を省いて出す。すべて見るときは、前に `VERBOSE=1` をつける。マニフェストにないファイルは、種類と高さを渡して調べる。

```bash
node tools/pipeline/cli.mjs validate in.glb --contract prop --height 2.2
```

`budget` は、マニフェストの素材だけを足し算した見積もり。コートやコードで作った形は入らない。実際の数は `shots` や `perf` で測る。

- 同時に画面に出ない素材は、`budget.onScreen` に書いた数だけを、重い順に数える（キャラは2体など）。ダウンロードの量はすべて数える
- `"load": "select"` の素材は「選ぶと読む」量に分けて数える

## 画面を撮る

```bash
node tools/pipeline/cli.mjs shots --preset game
```

| `--preset` | 撮るもの |
|---|---|
| `game` | タイトルから試合のラリーまで6枚 |
| `lookdev` | 光の調整ページの7つの視点 |
| `models` | モデル一覧 |
| `motion` | 動きのシート（ゲームのカメラと横から） |
| `studio` | 動きスタジオのコマ割り2枚と、足すべりの表 |
| `tour` | [全画面の巡回](#全画面を巡回する) |

- 結果は `assets/_report/shots/<日時>/` に入る。画像のほかに、見くらべ用の HTML と、エラーと数字の JSON ができる
- 描画の回数と三角形の数を、WebGL の呼び出しから数えて表示する
- `--query char=gaku` のように、ページに渡す URL パラメータを足せる。画面の大きさは `--width`、`--height`、`--scale`、保存先は `--out`
- three.js などの CDN は、npm から取った同じ版で代わりをする。CDN に出られない環境でも動く
- GPU のない環境では、fps は参考にならない。見た目と fps は iPad で判断する

## 確認用のページ

手元のサーバーを動かして、ブラウザで `http://127.0.0.1:8080/tools/model-sheet.html` のように開く。公開中のサイト（`https://usay315.github.io/Games/tools/…`）でも開ける。

```bash
node tools/pipeline/cli.mjs serve
```

このサーバーは、動かしているパソコンからしか開けない。同じ Wi-Fi の iPad で見るときは、代わりに次のコマンドを使い、`http://<パソコンの IP アドレス>:8000/` を開く。

```bash
python3 -m http.server 8000
```

### 光の調整

`tools/lookdev.html`。ゲームのコートと観客席を読み、光、影、霧、色、画面の仕上げをスライダーで変える。

値は「保存」の欄から JSON で取り出し、`assets/lookdev/default.json` に入れると、ゲームが読む。調整中の値はブラウザにも残り、次に開いたときに優先される。

| パラメータ | 意味 |
|---|---|
| `?reset` | 保存した値を使わず、最初の値で開く |
| `?post=0` | 画面の仕上げなし |
| `?gui=0` | パネルを隠す |

### モデル一覧

`tools/model-sheet.html`。身長 1.75m の棒と並べ、高さ、足元、三角形の数、ファイルの大きさ、入っている動きを出す。

| パラメータ | 意味 |
|---|---|
| `?ids=char.yu,prop.bench` | 見る素材 |
| `?files=a.glb,b.glb` | マニフェストにないファイル（リポジトリ直下からの場所） |
| `?raw=1` | 元データを見る |
| `?view=front` | 見る向き。`front`、`back`、`side`、`top` |
| `?anim=run` | 動きを選ぶ。`none` で T ポーズ |
| `?spin=1` | 回す |

向きを確かめるときは `?view=front&anim=none` で開く。前面が見えていれば正しい。

### 動きのシート

`tools/motion-sheet.html`。`js/avatar.js` の動きを、ゲームと同じ順番と刻みで動かし、コマ割りで並べる。

打つ動きには、ラケットの芯とボールのずれ（cm）が3つ出る。「打ち出すコマ」はボールが飛びだす瞬間、「当たるコマ」は画面でラケットがボールに触れる瞬間、「いちばん近い」は全体で最も近づいた瞬間の値。

| パラメータ | 意味 |
|---|---|
| `?char=gaku` | キャラ |
| `?hand=L` | 左利き |
| `?view=side` | `game`、`side`、`front`、`top` |
| `?rows=fore,back` | 並べる動き |
| `?poses=1` | 動きのもとになるポーズを4方向から |
| `?cell=220` | コマの大きさ（px） |
| `?look=1.3&zoom=2.5` | 見る高さ（m）と拡大。手元を見るとき |
| `?nomodels` | GLB を読まず、コードで作った体で見る |
| `?nogrip` | ラケットの握りの補正（`CONFIG.models.grip`）を外す |

`rows` に書ける名前

- 打つ：`fore`、`fore-cpu`、`fore-now`、`back`、`back-cpu`、`volley`、`serve`、`smash`
- 飛びこむ：`dive`、`dive-back`、`dive-run`
- 待つ、得点のあと：`wait`、`split`、`cheer`、`pose`
- 走る：`side-r`、`side-l`、`side-fast`、`back-run`、`back-fast`、`fwd-run`、`diag`
- モデルに入っている動き：`clip-dive`、`clip-jump`、`clip-turn`

### 動きスタジオ

`tools/motion-studio.html`。足を地面に止める処理（`js/feet.js`、`CONFIG.anim.feet`）の、なし（左）とあり（右）を並べて、同じ動きをくり返す。下の表に、足が地面を滑った長さが出る。

足首かつま先が、立ったときの高さから 2.5cm 以内にある間を「ついている」とみなし、その間に横へ動いた長さを1歩ごとに足す。

| パラメータ | 意味 |
|---|---|
| `?char=gaku` | キャラ。`my_bear` などマイせんしゅの体も選べる |
| `?hand=L` | 左利き |
| `?scn=cut` | 動き |
| `?cam=feet` | `low`、`side`、`feet`、`game`、`top`、`front` |

`scn` に書ける名前

- 足の動き：`wait`、`start-stop`、`shuffle`、`shuffle-l`、`cut`、`back`、`back-run`、`fwd`、`diag`、`fidget`
- 待つ間のくせ：`q-spin`、`q-hop`、`q-flex`、`q-stretch`、`q-yawn`、`q-tap`、`q-swing`、`q-strings`、`q-bow`、`q-think`、`q-look`、`q-beep`。キャラへの割りあては `CONFIG.quirk.chars`

複数のキャラの足すべりをまとめて測るときは `shots` を使う。表は `studio.md` に入る。1歩の中央値が 2cm を超えた動きを知らせる。

```bash
node tools/pipeline/cli.mjs shots --preset studio --query chars=yu,rex,my_bear
```

### 表情の一覧

`tools/face-sheet.html`。キャラごとに、ふつう、まばたき、喜び、打球、ミス、びっくりの顔を並べる。

| パラメータ | 意味 |
|---|---|
| `?chars=yu,my_bear` | キャラ。なければ、おばけ以外の全員 |
| `?size=180` | 1枚の大きさ（px） |
| `?dist=1.5` | カメラの遠さ |
| `?variant=gold` | 色ちがい。`gold`、`dark` |
| `?vs=0` | 表情の絵を重ねない |

目と口の位置がずれているときは、`js/config.js` の `CONFIG.face.chars` を直す。表情の絵を作るのにかかった時間は、開発者ツールの `window.__faces.info` で見られる。

足の接地、くせ、表情は、ゲームではまだ既定で無効にしてある。ゲームで見るには URL に `?vs=1` をつける。

### 効果音の確認

`tools/sfx.html`。録音の効果音、ElevenLabs の音、ゲームでの鳴り方（強さと位置つき）を、ボタンで聞きくらべる。`?crowd=0` と `?crowd=1` で、観客のざわめきを切りかえる。

## 全画面を巡回する

```bash
node tools/pipeline/cli.mjs shots --preset tour
```

ゲームの全画面を実際にクリックして回り、6つの画面の大きさで撮って検査する。結果は `assets/_report/tour/<日時>/tour.html` に入る。

| オプション | 意味 |
|---|---|
| `--only ipad-land,phone-port` | 画面の大きさを選ぶ。ほかに `ipad-port`、`mini-land`、`phone-land`、`pc` |
| `--loops 8` | メモリの検査で試合をくり返す回数。`0` でしない |

画面ごとに調べること

- 画面の外に出たボタンと文字、途中で切れた文字
- 重なったボタン、ほかの物の下になって押せないボタン
- 指で押すには小さいボタン（幅 40px・高さ 32px 未満）
- 小学3年生までに習わない漢字（`lib/kanji.mjs`）
- 鳴りつづけている長い音の数

最初の画面の大きさでは、試合を始めてやめるのをくり返し、three.js の形、絵、シェーダー、物の数、JS のメモリ、DOM の数が増えつづけないかも見る。

確認の窓が開いているときは窓の中だけを調べ、スクロールすれば見える物は数えない。行けなかった画面はエラーとして出る。画面を足したら、`lib/tour.mjs` に行き方を足す。

## バランスを測る

```bash
node tools/pipeline/cli.mjs balance
```

描画と音を止めたゲーム（`?sim=1`）で、自動で打つボットが試合を何千回も早送りし、勝率やコインのたまり方を表にする。ボール、CPU、必殺ショットなどの計算はゲームと同じ。すべて測ると約10分かかる。

結果は `assets/_report/balance/<日時>/balance.md`（表と「気になる所」）と `balance.json`（前の結果とくらべる用）に入る。

| オプション | 意味 |
|---|---|
| `--suite chars,tower` | 測るものを選ぶ |
| `--quick`、`--scale 0.5` | 試合の数を変える。`--quick` は 1/4 |
| `--skills normal` | ボットの腕前。`beginner`、`normal`、`good` |
| `--jobs 3` | 同時に開くページの数 |

| `--suite` | 測るもの | 気になる所とみなす目安 |
|---|---|---|
| `chars` | キャラどうしの勝率（12×11） | 平均から 12 ポイントより離れる |
| `tower` | 階ごとの勝率と、一番上まで行ける割合 | 前の階より 25 ポイント超下がる |
| `floor` | 階ごとの勝率だけ | `tower` と同じ |
| `surv` | サバイバルで勝ちぬく人数 | 平均が3人未満か15人超 |
| `cup` | トーナメントの回ごとの勝率 | 前の回より 25 ポイント超下がる |
| `happen` | ハプニングごとの勝率 | なしのときと 15 ポイント超ちがう |
| `lv` | なかよしレベル1と5の差 | 20 ポイント超 |
| `coins` | 1時間のコインと、全員そろうまでの時間 | そろうまで1時間未満か12時間超 |
| `ticket` | へんしんチケットで上がる勝率 | 8 ポイント未満か 45 ポイント超 |
| `gear` | ギアごとの勝率。効果の出る天気とコートでも測る | 標準のギアと 10 ポイント超ちがう |
| `my` | マイせんしゅの能力の組み合わせ | はじめの4人より 12 ポイント超強い |

- 目安は `lib/balance.mjs` の `TH`、試合の数は `N`、マイせんしゅの組み合わせは `MY_BUILDS` にある
- 試合の数が少なくて偶然かもしれない差は、気になる所に出さない（95% の幅で判定する）
- 階の強さを合わせるときは、`--suite floor --scale 3` のように数を増やす
- ボットは移動アシストで動き、腕前は打つ時刻のずれで表す（`lib/balance-bot.js`）。子どもの遊び方とはちがうので、数字を変える前に実際に遊んで確かめる

## 重さを測る

```bash
node tools/pipeline/cli.mjs perf --quality light
```

ゲームを `?bench=1` で開き、同じ試合（ユウ対ガク、ハードコート、晴れ）を自動で進めて、描画の回数、三角形の数、GPU のテクスチャの量を表にする。結果は `assets/_report/perf/<日時>/perf.md` に入る。

| オプション | 意味 |
|---|---|
| `--quality high,light` | 画質。`high`、`normal`、`light`、`off`、`lowest`。`all` ですべて |
| `--size ipad-mini` | 画面の大きさ。ほかに `ipad`、`phone`、`pc` |
| `--secs 10` | 測る秒数 |
| `--timeout 900` | 1つの画質を測りおわるまで待つ秒数の上限 |
| `--query ktx2=0` | ゲームの URL に足す。条件を変えてくらべるとき |

GPU のない環境では、fps と1コマの時間は参考にならない。速さは、iPad でゲームの URL に `?bench=1` をつけて開き、終わったら「コピー」で数字を取り出す。`?perf=1` なら、ふつうに遊びながら測れる。

`?bench=1` の条件は `&court=beach&weather=sunset`、`&me=rex&cpu=mio`、`&secs=60` のように変えられる。URL パラメータの一覧は `js/url-params.js` の先頭にある。

## ブラウザの自動操作

API がないサービスの画面を、手順（`recipes/<名前>.mjs`）に沿って動かし、ダウンロードしたファイルを `assets/_inbox/` で受け取って `build` まで進める。API があるサービスでは使わない。

使う前に、サービスの利用規約を確かめる。Suno は規約で自動操作を禁じているので、対象にしない。

```bash
node tools/pipeline/cli.mjs browser login <名前>             # 1回だけ人がログインする
node tools/pipeline/cli.mjs browser record <名前>            # 人の操作を記録する
node tools/pipeline/cli.mjs browser run <名前> <素材id> --headed
```

受け取るだけで `build` をしないときは、`run` に `--no-build` をつける。

ログイン状態は `~/.tennis-pipeline/` に保存される。リポジトリには入れない。記録した操作（`recipes/<名前>.recorded.js`）は、手で手順の形に直す。いまある手順は、テスト用の `fake-studio` だけ。

## テスト

```bash
npm test
```

素材の加工と検査、Tripo と ElevenLabs に送る中身、使いすぎの防止、ブラウザの自動操作に加えて、ゲームのコイン、カプセル、ギア、マイせんしゅの計算と、`index.html` と CSS の `?v=` がそろっているかを調べる。偽の API とサイトを使うので、鍵もお金もいらない。`ffmpeg` がないと音のテストが失敗し、Chromium がないとブラウザのテストは飛ばされる。

プルリクエストと main への反映では、GitHub Actions が同じテストと書き方の検査を動かす（`.github/workflows/tools-test.yml`）。
