# 設計

「フィーバー！ラリーカップ」のコードの構成と、変えるときに知っておくことをまとめる。遊びの決まりは [game-spec.md](game-spec.md)、書き方の決まりは [code-style.md](code-style.md) にある。

## 動かし方

ビルドはない。`index.html` が importmap で `js/` のモジュールと CDN の three.js（0.160.0）を読み、そのまま動く。GitHub Pages が `main` をそのまま公開するので、`main` へのマージが公開になる。

手元で開くとき

```bash
npm start
```

書き方の検査とテスト

```bash
npm run lint && npm run format:check && npm test
```

Node はこの検査と `tools/` のためだけに使う。はじめに直下と `tools/pipeline` でそれぞれ `npm ci` を実行する。

## ファイルの分け方

| 場所 | 中身 |
|---|---|
| `index.html` | 画面の HTML、importmap、CSS の読みこみ |
| `css/` | 見た目。読む順番に意味がある（後述） |
| `js/main.js` | 起動。部品を決まった順に用意して、メインループを始める |
| `js/game/` | 試合の進行、カメラ、描画 |
| `js/ui/` | 画面と試合中の表示 |
| `js/*.js` | 部品とデータ。物理、音、演出、3D の舞台、キャラの表、設定値など |
| `js/avatar/` | キャラの体と動きの中身。`js/avatar.js` だけが読む |
| `assets/`、`models/` | 素材。`assets/pipeline.json` の一覧をもとに `tools/pipeline` が作る |
| `tools/` | 素材づくりと検査の道具。ゲームからは読まない |
| `machitore/`、`tools/machitore/` | 別のゲーム「まちトレ！」。キャラの3Dと音だけを共有する。構成は [machitore/architecture.md](machitore/architecture.md) |

`js/*.js` のおもなファイル

| 分類 | ファイル |
|---|---|
| 調整する数字と表 | `config.js`、`characters.js`、`stages.js`（コート・天気・タワー・トーナメントの対戦表） |
| 計算だけで画面を持たない | `ball.js`（物理）、`match.js`（得点）、`miss.js`、`capsule.js`、`coins.js`、`gears.js`、`mychar.js`、`tournament.js`、`combos.js`、`happenings.js`、`roulette-times.js` |
| キャラの体 | `avatar.js`（組み立てと毎フレームの動き。ポーズや部品は `js/avatar/` に分けてある）、`mixamo.js`（Tripo の骨入りモデル）、`face.js`、`feet.js`、`shoes.js`、`myparts.js`、`variants.js`、`entrance.js`、`look.js`（光とつや）、`portraits.js`（顔写真） |
| 舞台 | `scene.js`、`stadium.js`、`beach.js`、`space.js`、`weather.js`、`light.js`、`showcase.js`、`machine.js`、`flags.js`、`signs.js`（コートに置く目印） |
| 演出 | `effects.js`、`specials.js`、`trajectory.js`、`fever.js`、`bosshp.js`、`transitions.js`、`director.js`（画面の切りかえのカメラ）、`uifx.js`、`replay.js` |
| 画面に出す中身 | `navi.js`（ロボマルの吹き出し）、`notes.js`（ひみつノート）、`newspaper.js`（ミラクル新聞）、`trophies.js`、`icons.js`、`logo.js` |
| 試合以外の進行 | `demo.js`（タイトルのデモ試合）、`tutorial.js`（はじめての練習）、`practice.js`（マト当て） |
| 音 | `sound.js` |
| 土台 | `assets.js`（素材の読みこみ）、`post.js`（画質と仕上げ）、`input.js`、`storage.js`、`url-params.js`、`screens.js`、`events.js`、`dom.js`、`textures.js`、`util.js` |
| 計測と確認 | `perf.js`、`debug-api.js` |

「計算だけで画面を持たない」ファイルは、描画にも DOM にも触らない（`ball.js` は three.js のベクトルだけを使う）。`tools/pipeline/test/` のテストが Node で直接読むので、この性質をくずさない。

## 起動の流れ

`js/main.js` が次の順に進める。

1. キャラのモデルを読む（`loadRoster`）
2. three.js の舞台と部品を作る（`initScene`）
3. 保存した記録と、選んでいるキャラを読む（`initProfile`、`initSelection`）
4. 画面ごとのボタンと表示を用意する（`initXxxScreen` など）
5. タイトルを出し、メインループを始める（`startLoop`）

`js/game/` と `js/ui/` のモジュールは、読みこんだだけでは何も始めない。準備は `initXxx()` に書いてあり、`main.js` が呼ぶ。後の部品が先の部品を使うので、順番には意味がある。

## 1コマの流れ

`js/game/loop.js` が受けもつ。

- 試合は 1/120 秒の固定の刻みで進める（`tick`）。移動 → 打つ判定 → ボール → CPU の打球 → 場面の切りかえ、の順
- 描画は画面の更新ごとに1回（`js/game/render.js`）。キャラ、ボール、演出、カメラの順に更新して描く
- スローは `G.timeScale` で刻みに渡す時間を変える。描画側の `dt`（実時間）と `gdt`（試合の時間）を混ぜない

試合の場面は `G.phase` が持つ：`title → vs → serve → toss → rally → point → serve … → over`。練習では `serve` の代わりに `feed`（球出し）を使う。

## 状態の置き場所

| 置き場所 | 中身 |
|---|---|
| `G`（`js/game/state.js`） | 1試合の状態 |
| `play`（同） | いまのモードと設定（試合の長さ、CPU の強さ、タワーの階など） |
| `flow`（同） | 画面をまたぐ流れ |
| `me`、`cpu`（`js/game/actors.js`） | 2人のキャラ。位置、向き、ステータス、見た目 |
| `record` など（`js/game/profile.js`） | 端末に保存する記録 |
| 各画面のファイルの変数 | その画面だけの状態。ほかから変えるときは、そのファイルの関数を呼ぶ |

端末への保存は `js/storage.js` を通す。キーの一覧は、そのファイルの先頭にある。キーの名前や中身の形を変えると、遊んでいる人の記録が読めなくなる。

試合の出来事（打った、得点が決まった、など）は `js/events.js` で知らせる。演出を足すときは、試合の処理を変えずに `bus.on(...)` で受け取る。

## 画面

画面は `index.html` にすべて書いてあり、`js/screens.js` が1つずつ表示する。一覧と行き来は `js/ui/screen-flow.js` にある。画面を足す手順

1. `index.html` に `<div id="…" class="overlay screen">` を足す
2. `js/ui/` にファイルを作り、`initXxx()`、`enterXxx()`、必要なら `exitXxx()` を書く
3. `screen-flow.js` に `.add(...)` で登録し、`main.js` から `initXxx()` を呼ぶ
4. importmap に1行足す
5. `tools/pipeline/lib/tour.mjs`（全画面の自動巡回）に、その画面への行き方を足す

### CSS

`index.html` の `<link>` の順に読み、同じ強さの指定は後のファイルが勝つ。

- `base.css`：フォント、色と大きさの変数、板・ボタンなど共通の部品
- 画面ごとのファイル：`hud.css`（試合中）、`menu.css`、`char-select.css`、`modes.css`（タワー・トーナメント・サバイバル・練習）など
- `small-screen.css`：高さ 520px 以下などの小さい画面。ほかのファイルを上書きするので、画面ごとのファイルより後に読む
- `effects.css`：ボタンの跳ね返りや、動く文字

### 画面の文

小学生が読むので、漢字は小学3年生までに習うものだけを使い、単語の間に空白を入れる。長い文は、この空白で折り返す（`base.css` の `word-break`）。`shots --preset tour` が、範囲を超えた漢字とはみ出しを知らせる。

フォントは、使う文字だけを抜き出して作っている（`assets/fonts/`）。新しい文字を画面に出すときは作りなおす。

```bash
node tools/pipeline/cli.mjs build font.display font.head font.num font.body font.bodyX
```

## 素材

素材は手で置かず、`assets/pipeline.json` に書いて `build` で作る。モデルの向き・大きさ・重さの決まりは [ASSET_CONTRACT.md](ASSET_CONTRACT.md)、道具の使い方は [tools/pipeline/README.md](../tools/pipeline/README.md) にある。`assets/credits.json` と `assets/CREDITS.md` は自動で書かれる。

キャラのモデルは起動時にまとめて読む。`"load": "select"` の素材（一部の空、マイせんしゅの体と飾り）だけは、選んだときに読む。

## 画質と重さ

目標の端末は iPad mini（第5世代）の Safari。画質は5段（高、ふつう、軽い、なし、一番軽い。`js/post.js`）あり、「自動」では遅いときに下がる。

確かめるときは、同じ試合を自動で進める `?bench=1` と、計測の板を出す `?perf=1` を使う。URL の `?` で切りかえる設定は `js/url-params.js` の先頭に一覧がある。

まだ既定で有効にしていない見た目の機能がある（`CONFIG` の `on: false`。足の接地、表情、手ごたえなど）。`?vs=1` でまとめて試せる。採用の流れは [vs-check.md](vs-check.md)。

## テストと確かめ方

| 確かめること | コマンド |
|---|---|
| 計算と道具のテスト、importmap の抜け | `npm test` |
| 書き方 | `npm run lint`、`npm run format:check` |
| 素材の決まりと重さ | `node tools/pipeline/cli.mjs validate`、`… budget` |
| 画面の写真と描画の回数 | `node tools/pipeline/cli.mjs shots --preset game` |
| 全画面の巡回（はみ出し、重なり、漢字、メモリ） | `node tools/pipeline/cli.mjs shots --preset tour` |
| 強さのバランス | `node tools/pipeline/cli.mjs balance` |

プルリクエストでは、テストと書き方の検査が GitHub Actions で走る。見た目と fps の最終判断は、人が iPad でする。

`window.__game`（`js/debug-api.js`）は、道具とブラウザの開発者ツールのための窓口。項目の名前を `tools/pipeline` が使っているので、変えるときは両方を直す。

## はまりやすい所

- `index.html` の `?v=` は、ゲームを変えるたびに新しくする（importmap、CSS、最後の script）。古いファイルと新しいファイルが混ざると止まる。値は前の版と違えば何でもよい（いまの数字は通し番号で、日付ではない）。そろっているかはテストが調べる
- トップレベルの `await` は `main.js` だけで使う。ほかのモジュールで使うと、Safari で読みこみが止まることがある
- three.js は 0.160.0 に固定している。`scene.environmentIntensity` と `environmentRotation` はこの版にない。postprocessing は 6.36.7、n8ao は 1.10.3 を使う
- 打球の速さは、狙った場所と飛ぶ秒数から計算する（`js/ball.js`）。重力や風を変えると、CPU の読みと軌道の線も同じ計算で変わる
- キャラのモデルの正面は +Z、足元は y = 0。向きがおかしいときは、コードではなく `pipeline.json` の `optimize.yaw` で直す
- `.git-blame-ignore-revs` に書式だけのコミットを書いてある。squash でマージするとハッシュが変わって効かなくなるので、マージコミットでまとめる
