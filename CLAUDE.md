# このリポジトリで作業するときの決まり

子ども向けの3Dテニスゲーム「フィーバー！ラリーカップ」（three.js、ビルドなし、GitHub Pages）。

- コードの構成と注意点：`docs/architecture.md`（はじめに読む）
- 遊びの仕様：`docs/game-spec.md`
- いまの状態とこれからの作業：`docs/plan.md`
- コードとコメントの書き方、用語：`docs/code-style.md`
- 過去の作業記録：`docs/history/`（更新しない）

## ゲーム本体
- ファイル：`index.html`、`css/*.css`、`js/**/*.js`、`models/`。試合の進行は `js/game/`、画面は `js/ui/`、起動は `js/main.js`
- 調整用の数字は `js/config.js` にまとめる
- 頼まれていないときは、ゲーム本体を変えない。道具、調査、準備の作業は `tools/`、`docs/`、`assets/` の中で行う
- ゲームを変えたら、`index.html` の `?v=` を新しくする（importmap、CSS、script のすべて）。古いファイルが使い回されて、新旧が混ざって止まるのを防ぐため
- `js/` にファイルを足したら、`index.html` の importmap にも足す
- 画面の文は、小学3年生までに習う漢字だけを使い、単語の間に空白を入れる。コメントと資料には空白を入れない。画面に新しい文字を出したら、フォントを作りなおす（`docs/architecture.md` の「画面の文」）
- three.js は 0.160.0（CDN の importmap）
  - `scene.environmentIntensity` と `environmentRotation` は使えない
  - postprocessing は 6.36.7、n8ao は 1.10.3 を使う
- `window.__game`（`js/debug-api.js`）の項目の名前は、`tools/pipeline` が使っている。変えるときは両方を直す
- 見た目と fps の最終判断は、人がタブレット（iPad の Safari）でする
- 子どもテストの結果は `docs/plan.md` に書く

## まちトレ！（旅すごろく・`machitore/`）
- テニスとは別のゲーム。資料の一覧は `docs/machitore/README.md`。コードの構成は `docs/machitore/architecture.md`（はじめに読む）、遊びの仕様は `game-spec.md`、これからの作業と課題は `plan.md`、道具は `tools/machitore/README.md`
- 数字は `machitore/js/config.js`（1つの出来事だけの細かい値は `machitore/js/rules/` の各ファイルの先頭）、まち・店・線路は `machitore/data/*.js`（形は `SCHEMA.md`）。新しいまちは `more-japan.js`・`more-world.js` に足す
- **保存データを壊さない。** まち・店・線路の並び、`state` の項目の名前、`localStorage` のキーは変えない（`architecture.md` の「保存データを壊さないために」）
- `js/`・`data/` にファイルを足したら、`node tools/machitore/version.mjs` で `index.html` の importmap を合わせる。ゲームを変えたら、新しい版を渡して `?v=` も新しくする
- 画面の文は、1・2年生の漢字だけそのまま。ほかは `{漢字|かな}`
- 変えたら：`npm --prefix tools/machitore test`。数字なら `balance`、文なら `assets.mjs fonts`、名所の形なら `assets.mjs landmarks`、演出の長さなら `pace`、画面なら `tour`
- 地理の事実は出典を確かめて `docs/machitore/data-check.md` に書く。実在の会社・商品の名前、既存のゲームの名前・キャラ・用語は使わない
- キャラと音はテニスの `assets/` をそのまま読む。消したり名前を変えたりするときは、両方のゲームを確かめる

## 公開（GitHub Pages）
- 公開元は **main**（2026-12-05 に `ccr-dca48aee-3hzxcl` から切りかえた）。`https://usay315.github.io/Games/`
- **main にマージすると、そのまま公開中のゲームが変わる**
  - ゲームを変えるときも「ブランチ → プルリクエスト → main」。main に直接は入れない
  - マージはマージコミットで行う。squash にすると、`.git-blame-ignore-revs` のハッシュが効かなくなる
  - マージのあと、人がタブレットで公開中のゲームを確かめる。おかしければ、元に戻すプルリクエストを出す
- `ccr-dca48aee-3hzxcl` は古いブランチ。もう公開されないので、作業にも使わない
- 道具のページ（`tools/lookdev.html`・`tools/model-sheet.html`）も同じ場所から開ける

## 素材（3D モデル・空・質感・音）
- 素材の一覧表は `assets/pipeline.json`、決まりは `docs/ASSET_CONTRACT.md`
- 素材を足すときは、マニフェストに書いてから `build` する。手で置かない
- 外から届いたファイルは `assets/_inbox/<素材id>.glb` に置く
- 道具の使い方は `tools/pipeline/README.md`
  - `node tools/pipeline/cli.mjs status`：どこまでできているか
  - `node tools/pipeline/cli.mjs build [id…] [--dry-run]`：取る・作る・軽くする・検査する
  - `node tools/pipeline/cli.mjs validate` と `budget`：決まりと重さ
  - `node tools/pipeline/cli.mjs shots --preset game|lookdev|models`：画面を撮る（描画の回数・三角形も数える）
  - `node tools/pipeline/cli.mjs shots --preset tour`：全画面の自動巡回（画面の大きさ6つ。はみ出し・重なり・漢字・メモリ）
- お金がかかる生成（Tripo・ElevenLabs）
  - 先に `--dry-run` で中身を見せる
  - 送った仕事は `assets/_raw/tripo-tasks.json` に記録され、同じものは二度送らない
  - Tripo は API のクレジットで動かす（Studio の手作業はしない）。1回の上限は `tripo.maxSpendPerRun`（API の残高は USD。いまは $3）。上げるときは人に聞く
  - クラウドでは `TRIPO_API_KEY=proxy`（仮の値）で動かす。本物の鍵は作業環境のネットワークの秘密にあり、通信の途中で差しかわる
- 元データ（`assets/_raw/`）の保管場所は、非公開リポジトリ `usay315/games-raw-assets`。素材を作ったら、その日のうちに `assets/_raw` の中で commit して push する
- 出典は `assets/credits.json`・`assets/CREDITS.md` に自動で書かれる。手で直さない
- プロンプトの絵柄の一文（`style.suffix`）は全素材で同じものを使う。既存のゲームやブランドの名前・絵柄は入れない

## 鍵とログイン
- API キーは環境変数か `.env.local`（git に入らない）。コード・ログ・コミットに書かない
- ブラウザ自動操作のログイン状態は `~/.tennis-pipeline/` に置く（リポジトリの外）
- 公式 API があるサービスは API を使う。画面の自動操作は、利用規約を先に確かめる
  - Suno は規約で自動操作を禁じているので、対象にしない

## 検査とテスト
- プルリクエストでは、書き方の検査（ESLint、Prettier）とテストが GitHub Actions で走る（`.github/workflows/tools-test.yml`）
- 出す前に手元で：`npm run lint`、`npm run format:check`、`npm test`。書式は `npm run format` で直る
- `npm test` はテニスの道具のテスト。まちトレ！のテストは `npm --prefix tools/machitore test`

## 道具を変えるとき
- 道具の地図は `tools/README.md`。道具を足したら、その表にも足す
- コマンドを変えたら `tools/pipeline/README.md` と `cli.mjs` のヘルプもそろえる
- `assets/_raw/`、`assets/_inbox/`、`assets/_report/`、`tools/pipeline/node_modules/`、`.cache/` はコミットしない（`.gitignore` にある）
