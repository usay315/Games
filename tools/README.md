# 道具の地図（tools/）

素材を作る道具と、ゲームを自動で確かめる道具を置いている。ゲーム本体（`index.html`、`js/`、`css/`、`models/`）は、ここのファイルを読まない。

道具を足したら、この地図の表にも足す。

## よく使うコマンド

リポジトリ直下で実行する。はじめに1回だけ、直下と `tools/pipeline` の両方で依存パッケージを入れる。

```bash
npm ci
npm --prefix tools/pipeline ci
```

```bash
npm start          # 手元のサーバーでゲームを開く（http://127.0.0.1:8080）
npm test           # 道具とゲームの計算のテスト
npm run lint       # 書き方の検査
npm run format     # 書式をそろえる
```

素材と画面の確認は `tools/pipeline/cli.mjs` を使う。使い方は [pipeline/README.md](pipeline/README.md) にある。

## 素材ができるまで

```
assets/pipeline.json（素材の一覧表）
    │  tools/pipeline の build が読む
    ▼
取る・作る … Poly Haven、Tripo、ElevenLabs、GitHub のリリース、assets/_inbox
    │  assets/_raw/（元データ。非公開リポジトリに保管）
    ▼
軽くする … 大きさと向きをそろえる、面を減らす、絵と音を縮める
    ▼
検査する … validate（素材の決まり）、budget（画面全体の重さ）
    ▼
assets/ の models、hdri、tex、audio、fonts、icons（ゲームが読む）
```

素材の決まりは [docs/ASSET_CONTRACT.md](../docs/ASSET_CONTRACT.md) にある。

## 場所の一覧

| 場所 | 役目 |
|---|---|
| [`pipeline/`](pipeline/README.md) | 素材づくり、検査、自動撮影、巡回、バランスと重さの計測 |
| `pipeline/lib/` | 上の中身。下の表を見る |
| `pipeline/recipes/` | ブラウザ自動操作の手順 |
| `pipeline/test/` | 自動テスト |
| [`machitore/`](machitore/README.md) | まちトレ！（旅すごろく）の道具一式 |
| `assets/*.py` | `assets/sfx/` の録音の効果音を作ったスクリプト |

`assets/*.py` は、Freesound から CC0 の録音を集め（`freesound_collect.py`）、1音ずつ切り出し（`sfx_segments.py`）、ゲーム用に仕上げる（`build_sfx.py`）。新しい効果音は、これではなく `pipeline` の `audio gen` で作る。

### 確認用のページ

ゲームと同じコードと素材を読む、確認専用のページ。URL につけるパラメータは [pipeline/README.md の「確認用のページ」](pipeline/README.md#確認用のページ)に書いてある。

| ページ | 見るもの |
|---|---|
| `lookdev.html`、`lookdev.js` | 光、影、空、色、画面の仕上げの調整 |
| `model-sheet.html` | モデルの大きさ、向き、三角形の数 |
| `motion-sheet.html` | 打つ・走るなどの動きのコマ割りと、ラケットとボールのずれ |
| `motion-studio.html` | 足が地面を滑る長さと、待つ間のくせ |
| `face-sheet.html` | キャラごとの表情 |
| `sfx.html` | 効果音と BGM の聞きくらべ |

### `pipeline/lib/` の中身

| ファイル | 役目 |
|---|---|
| `util.mjs` | 共通の処理（パス、ログ、通信、鍵、マニフェスト、出典） |
| `build.mjs` | マニフェストどおりに素材を作る。`status` もここ |
| `polyhaven.mjs` | Poly Haven の検索と取得、空の絵の加工 |
| `tripo.mjs` | Tripo API での生成と、使いすぎの防止 |
| `audio.mjs` | ElevenLabs での生成と、ffmpeg での後処理 |
| `glb.mjs` | GLB の調査と軽量化 |
| `ktx2.mjs` | KTX2 への変換 |
| `fonts.mjs` | 使う文字だけのフォントを作る |
| `icons.mjs` | ロゴからアイコンを作る |
| `validate.mjs` | 素材の決まりの検査 |
| `budget.mjs` | 画面全体の重さの見積もり |
| `server.mjs` | 手元のサーバーと、自動操作のときの CDN の代わり |
| `shots.mjs` | 自動撮影と、描画回数の計測 |
| `tour.mjs`、`kanji.mjs` | 全画面の巡回と、使ってよい漢字の表 |
| `balance.mjs`、`balance-bot.js` | バランスの計測と、試合を進めるボット |
| `perf.mjs` | 重さの計測 |
| `browser.mjs` | API がないサービスのブラウザ操作 |

## 鍵とお金

- API キーは、手元では `.env.local`、クラウドの作業環境ではネットワークの秘密に置く。どちらも git に入れない
- Tripo と ElevenLabs の生成は有料。先に `--dry-run` で中身を確かめる
- Tripo が1回の実行で使える上限は、`assets/pipeline.json` の `tripo.maxSpendPerRun`（いまは 3 USD）。上げるときは人に聞く
- ElevenLabs には上限のしくみがない。素材の id を指定して動かす
- ブラウザ操作のログイン状態は `~/.tennis-pipeline/`（リポジトリの外）に保存される

詳しくは [pipeline/README.md の「鍵とお金」](pipeline/README.md#鍵とお金)を見る。
