# まちトレ！の設計

コードの構成と、変えるときに知っておくことをまとめる。遊びの決まりは [game-spec.md](game-spec.md)、データの形は [`machitore/data/SCHEMA.md`](../../machitore/data/SCHEMA.md)、道具の使い方は [`tools/machitore/README.md`](../../tools/machitore/README.md)、書き方の決まりは [code-style.md](../code-style.md) にある。

## 動かし方

ビルドはない。`machitore/index.html` が importmap で `machitore/js/` のモジュールと CDN の three.js（0.160.0）を読み、そのまま動く。GitHub Pages が `main` をそのまま公開するので、`main` へのマージが公開になる。

手元で開くときは、リポジトリの直下で `npm start` を実行し、表示された場所の `/machitore/` を開く。キャラの3Dと音はテニスの `assets/` から読むので、`machitore/` だけを別の場所に置くと動かない。

変えたあとの検査

```bash
npm run lint && npm run format:check && (cd tools/machitore && npm test)
```

## ファイルの分け方

`machitore/` の中

| 場所 | 中身 |
|---|---|
| `index.html` | 土台の HTML、importmap、CSS の読みこみ |
| `css/` | 見た目。1つの画面か部品に1ファイル。読む順番に意味がある（`index.html` の説明を見る） |
| `data/` | まち、店、線路、出来事などのデータと、地図の形（`geo-*.json`）。`build-map.js` が1つの地図にまとめる |
| `fonts/`、`img/` | 道具が作るフォントと絵。手で直さない |
| `js/main.js` | 入り口。読みこんだだけで動き始めるのは、このファイルだけ |
| `js/navigator.js` | 画面の行き来。タイトルとメニュー、対戦、速さの計測を切りかえる |
| `js/title-globe.js`、`js/next-trip.js` | タイトルの後ろで回る地球と、「もう一度遊ぶ」の設定作り |
| `js/config.js`、`js/characters.js` | 調整する数字と、キャラの表。1つの出来事やカプセルだけで使う細かい値は、`js/rules/` のそれぞれのファイルの先頭にある |
| `js/kana.js` | ふりがなの書き方 `{漢字\|かな}` の処理 |
| `js/rules/` | ルールの計算と CPU。画面、音、3D に触れない |
| `js/play/` | 対戦の進行。行動を待ち、起きた出来事を順に見せる |
| `js/scene/` | 3D。地図、駒、店、名所、カメラ |
| `js/ui/` | HTML の画面。メニュー、ずかん、印刷の紙と、対戦中の表示やパネル |
| `js/sound/` | 曲、効果音、読み上げ |
| `js/save/` | 端末への保存と、保存した記録の集計 |
| `js/debug-api.js` | 道具と開発者ツールのための窓口（`window.__mt`） |

どのファイルも、先頭に役割を書いてある。

### 読む向き

```
main、navigator → play、scene、ui、sound、save、title-globe、next-trip
title-globe → rules、scene、ui
next-trip → save
play  → rules、scene、ui、sound、save
ui    → rules、sound、save
scene → rules、save（設定とメダルを読む）
sound → save（設定を読む）
rules、save は、上のどれも読まない
```

`config.js`、`characters.js`、`kana.js` は、どこから読んでもよい。この3つは、ほかのファイルを読まない。

- `rules/` は、この3つと、受けとった地図のデータだけを使う。DOM、three.js、`localStorage` には触れない。乱数も `random.js` から引く（例外は後の「はまりやすい所」にある CPU だけ）。テストと `tools/machitore` の道具が Node でそのまま読むので、この性質をくずさない
- `ui/` は `rules/` の計算（盤、総資産、クイズ）を使うが、対戦の状態は書きかえない
- `scene/` と `ui/` はたがいを読まない。両方を動かすのは `play/` と `navigator.js`
- 向きが守られているかは、`tools/machitore/test/files.test.mjs` が確かめる

## 起動の流れ

1. `index.html` が、importmap にある `js/` のファイルを全部、先に読み始める（`modulepreload`）。import を順にたどって読むと、電波の弱い所で起動が0.5秒ほど遅くなる
2. `js/main.js` が画面の行き来（`createNavigator`）と道具のための窓口を用意する
3. フォントを読む。まちの名札は canvas に描くので、読み終えてから先へ進む（待つのは3.5秒まで）
4. タイトルの後ろの地球を作り、タイトルを出す

画面を移るときは `go(行き先, 引数)` を呼ぶ。canvas は1つしかないので、タイトルの地球と対戦は、片方を片づけてからもう片方を始める。

## 1つの行動の流れ

対戦は、`play/play.js` の `run` が次をくり返して進む。

1. **待つ**：`turn-action.js` が、いまの場面（`state.phase`）に合わせて行動を1つ決める。人なら画面の入力を待ち、CPU なら `rules/cpu.js` で選ぶ
2. **進める**：行動を `game.apply(action)` に渡す。計算が状態を書きかえ、起きた出来事の配列を返す
3. **保存する**：状態を端末に書く。演出の途中で閉じても、結果は残る
4. **見せる**：出来事を順に、`play/event-scenes/` の関数に渡す。見せ終わるまで次へ進まない

計算は一瞬で終わり、見せるのには時間がかかる。そのため、演出の間に `state` を読むと、もう先に進んだ値が見える。演出で使う値は、出来事の項目から取る。

| 調べたいこと | 見る場所 |
|---|---|
| できる行動の一覧と、場面ごとの処理 | `js/rules/actions.js` |
| 起きる出来事の一覧と、項目の意味 | `js/rules/events.js` |
| 状態の全項目の説明 | `js/rules/state.js` |
| 出来事ごとの見せ方 | `js/play/event-scenes/` |

## 状態の置き場所

| 置き場所 | 中身 |
|---|---|
| `game.state` | 対戦の状態。JSON にできる値だけを持ち、そのまま保存する。書きかえるのは `rules/` だけ |
| `game.board` | 盤。地図のデータと設定から毎回作るので、保存しない |
| `context.progress`（`play/context.js`） | 開いている画面など、対戦の画面の進み具合。保存しない |
| 3D の部品の中 | 駒の位置やアニメーションの途中の値 |
| `localStorage` の `machitore.*` | 続き、ずかん、記録、設定。キーと中身の一覧は `js/save/storage.js` |

乱数も `state.seed` に入っている。同じ状態に同じ行動を渡すと、必ず同じ結果になる。

### 部品の作り方

`rules/`、`play/`、`scene/` は、同じ形で作ってある。はじめに共有するもの（`context`）を1つ作り、各部品の `createXxx(context)` に渡す。部品は、使う関数だけを返す。

`rules/` の部品はたがいに呼びあうので、ほかの部品は使うときに `context.shops.income(…)` のように読む。作るときに取り出すと、まだ作られていないことがある。

## 保存データを壊さないために

遊んでいる子どもの続きと記録が、端末に残っている。次のことは変えない。

- `localStorage` のキーと、中身の項目の名前。`state` の項目の名前も同じ。短い名前が多いが、意味は `state.js` に書いてある
- まち、店、線路の並び順。状態は店や線路を番号で覚える。新しいまちは `data/more-japan.js`・`more-world.js` の後ろに足す
- `CONFIG.features` の並びと名前

項目を足すのはよい。足したら、前の保存データにはその項目がない場合を考え、`state.js` の `fillMissingState` で補う。前の形の保存データが読めることは、`tools/machitore/test/save-compat.test.mjs` が確かめる。

## よくある変更

| したいこと | 変える場所 | 確かめ方 |
|---|---|---|
| もうけや賞金などの数字を変える | `js/config.js`。なければ、`js/rules/` のその遊びのファイルの先頭 | `balance.mjs`、`pace.mjs` |
| まちや店を足す | `data/more-*.js`（形は `SCHEMA.md`） | `check-data.mjs`、`assets.mjs fonts`、`tour.mjs` |
| 名所の3Dを足す | `js/scene/landmarks/` の地方のファイルと、`landmarks.js` の一覧 | `assets.mjs landmarks` |
| カプセルを足す | `js/rules/items.js`（表）、`item-effects.js`（効果）、`item-targets.js`（使える条件）、`cpu-items.js`（CPU の使いどき） | `npm test`、`balance.mjs` |
| 出来事を足す | `rules/` で `emit` し、`events.js` の一覧に書き、`js/play/event-scenes/` に見せ方を足す | `npm test`（どれかが抜けると止まる）、`tour.mjs` |
| 画面の文を変える | その画面のファイル | `assets.mjs fonts`（字が増えたとき）、`tour.mjs` |
| ファイルを足す、名前を変える | 書いたあとで `node tools/machitore/version.mjs` を実行する | `npm test` |

### 画面の文

- 1・2年生で習う漢字だけをそのまま使う。ほかは `{漢字|かな}` と書き、画面に出す所で `ruby()` か `htmlToElement()` を通すと、ふりがなになる
- 単語の間に空白を入れる。コメントと資料には入れない
- フォントには、使う字だけを入れてある。新しい字を使ったら `assets.mjs fonts` で作りなおす
- 文の中の数字（「3か月」「2倍」）は、`config.js` にある値なら `CONFIG` から読んで入れる。`js/rules/` の先頭にある値は文に直接書いてあるので、変えたら文も直す

### 古いファイルとの混ざり

ブラウザは前に読んだファイルを使い回す。新旧が混ざって止まらないように、importmap、CSS、script のすべての読みこみに `?v=` を付けている。ゲームを変えたら新しくする。

```bash
node tools/machitore/version.mjs 20270101a
```

引数を付けずに実行すると、`?v=` は変えずに、`js/` と `data/` のファイルの一覧だけを importmap に合わせる。

## 3D の決まり

- **日本は平らな地図、世界は球**：`js/scene/projection.js` が、経度・緯度から場所と向きを出す。使う側は地図の種類を気にせず、`frame(経度, 緯度, 高さ)` の結果に物を置く
- **描画の回数を増やさない**：物は部品ごとに分けず、`shapes.js` の `part` で色を頂点に付け、`mergeParts` で1つの形にまとめる。同じ形をたくさん置くときは `InstancedMesh` を使う。目安は、描画180回、三角形40万までで、`tour.mjs` が数える
- **形は上から見る前提**：見えない底の面は作らない（`openBox`、`openCylinder` など）。正面は `+z`
- **片づけ**：対戦を終えるたびに、`stage.dispose()` がシーンの中の形、材質、テクスチャを捨てる（`dispose.js`）。テクスチャは、材質の `map` か `uniforms` に入れたものだけが捨てられる。別の所に持たせたら、そこで捨てる
- `?q=low` を付けて開くと、影を切った軽い画質になる。道具が使う

## はまりやすい所

- **CPU の乱数**：CPU がどの行動を選ぶかには `Math.random` を使い、`state.seed` を進めない。CPU の行動を計算しただけで、その後のさいころの目が変わるのを防ぐため。テストでは `chooseAction(game, rand)` に決まった乱数を渡す
- **人と CPU の入れかえ**：対戦の途中でも、メニューから入れかえられる。待っている入力は `progress.restartAction` で中止して、待ちなおす
- **地方だけの盤**：店と線路の番号は、地図全体の番号ではなく、その盤の中の番号になる
- **盤の版**：`state.opts.map` が 1 の保存データは、まちを足す前の盤で作りなおす。`buildBoard` が分ける
- **印刷**：しおりとノートは、`css/print.css` で A4 の大きさに合わせている。画面で見える大きさとは別に確かめる
- **iPad の音**：画面をさわるまで音を出せない。`initSound` を最初のタップで呼ぶ

## テニスとの違い

同じリポジトリにあるが、コードは共有していない。

| | テニス | まちトレ！ |
|---|---|---|
| 状態 | `G`（`js/state.js`）を全体で共有する | `createGame` が返す `game.state` を渡していく |
| 進み方 | 1/120秒の刻みで計算する | 行動1つごとに計算する |
| 画面の漢字 | 3年生まで。ふりがなは使わない | 2年生まで。ほかはふりがなを付ける |
| 道具の窓口 | `window.__game` | `window.__mt` |
| 共有するもの | `assets/` のキャラの3Dと音。まちトレ！は読むだけ | |
