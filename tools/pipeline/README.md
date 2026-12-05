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
| 何をするかだけ見る（お金を使わない） | `node tools/pipeline/cli.mjs build --dry-run` |
| 決まりに合っているか | `node tools/pipeline/cli.mjs validate` |
| 画面全体の重さの見積もり | `node tools/pipeline/cli.mjs budget` |
| ゲームの画面を自動で撮る | `node tools/pipeline/cli.mjs shots --preset game` |
| ライティング調整ページを撮る | `node tools/pipeline/cli.mjs shots --preset lookdev` |
| モデル一覧を撮る | `node tools/pipeline/cli.mjs shots --preset models` |
| 手元で開く（iPad からも同じ Wi‑Fi で） | `node tools/pipeline/cli.mjs serve` |

## コマンドの中身
| コマンド | すること | 外部サービス |
|---|---|---|
| `polyhaven search hdris --cat skies --q midday --html out.html` | 空・テクスチャ・モデルを探す。`--html` でサムネイル付きの見比べページ | Poly Haven の公開 API（キー不要） |
| `polyhaven get <id> --res 1k` | 取ってくる。出典を `assets/CREDITS.md` に自動で書く | 同上 |
| `tripo gen <素材id> [--dry-run]` | 生成 →（骨入れ → 動き）→ ダウンロード。送った仕事は `assets/_raw/tripo-tasks.json` に記録し、二重にお金を使わない | Tripo API v3（`TRIPO_API_KEY`） |
| `tripo sheet [素材id…]` | Tripo Studio の画面で手で作るときの「貼りつけ用シート」（プロンプト＋設定＋置き場所） | なし |
| `audio gen [素材id…] [--dry-run]` | 効果音（ElevenLabs Sound Effects）・BGM（Eleven Music）を作り、後処理 | ElevenLabs API（`ELEVENLABS_API_KEY`） |
| `audio post <in> <out> --trim --peak -1 --lufs -20 --loop` | 無音を切る・大きさをそろえる・ループのつなぎ目をなめらかに | なし（ffmpeg） |
| `glb inspect <file>` | 三角形・大きさ・絵・骨・動きを表示 | なし |
| `glb optimize <in> <out> --height 2.2 --faces 8000 --tex 1024` | gltf.report と同じ処理をコマンドで：大きさ・足元・まん中をそろえ、減らし、絵を縮め（WebP）、テカリを抑え、Draco で圧縮 | なし |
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
- クラウドの作業環境：環境の「ネットワークの秘密」に登録する（Claude に頼めば登録画面を出せる）。あわせて `openapi.tripo3d.ai`・`api.elevenlabs.io` への通信の許可が要る
- Tripo の API のクレジットは、Tripo Studio（Web 画面）の月額プランのクレジットとは別（Tripo のヘルプより）

## ブラウザの自動操作（API がないとき）
1. `browser login <レシピ>`：ブラウザが開くので1回だけログイン（状態は `~/.tennis-pipeline/` に保存。git には入らない）
2. `browser record <レシピ>`：1回だけ人が操作すると、操作がコードに記録される → Claude がレシピ（`recipes/<名前>.mjs`）に仕上げる
3. `browser run <レシピ> <素材id…>`：マニフェストのプロンプトで自動操作 → ダウンロードを `assets/_inbox/<素材id>.glb` で受け取る → `build`（軽量化・検査）まで自動
- いまあるレシピ：`fake-studio`（仕組みの動作確認用・テストずみ）、`tripo-studio`（下書き：Tripo の画面がこの作業環境から見えないため、ボタンの場所は記録してから埋める）
- 公式 API があるものは API を使う（画面の変更で壊れない）。画面の自動操作は、各サービスの利用規約を先に確かめる。Suno は規約で自動操作を禁じているので対象にしない

## 自動撮影（shots）
- ブラウザを自動で動かし、ゲーム・lookdev・モデル一覧の画面を PNG で残す（`assets/_report/shots/…`）。見比べ用の HTML も作る
- ゲームのコードを変えずに、**描画の回数（draw call）と三角形の数**を数える（WebGL の呼び出しを数える）
- CDN（cdn.jsdelivr.net）に出られない場所でも、npm から同じ版の three.js などを取ってきて代わりに出す
- この作業環境には GPU がないので fps は参考にならない。fps と見た目の最終判断はタブレットで

## テスト
```bash
cd tools/pipeline && npm test
```
GLB の正規化・検査（骨・動き・正面の向き）・Tripo/ElevenLabs の送る中身・音の後処理・ブラウザ自動操作（にせのサイト）を確かめる。
