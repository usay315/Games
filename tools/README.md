# 道具の地図（tools/）

ゲームの素材づくりと確認の道具。ゲーム本体（`index.html`・`js/`・`models/`）とは分けてある。道具を足したり変えたりしたら、いちばん下の「更新履歴」に1行書く。

## 全体の形
```
assets/pipeline.json ……… 素材の一覧表（何を・どこから・どの大きさで・何個）＋ 決まり ＋ 作る順番
docs/ASSET_CONTRACT.md … 素材の決まり（人が読む版）
        │
        ▼
tools/pipeline/ …………… 素材パイプライン（コマンド：node tools/pipeline/cli.mjs …）
  ├ 取る     polyhaven（空・質感）・GitHub のリリース・assets/_inbox（受け取り箱）
  ├ 作る     tripo（3D モデル・骨・動き）・audio（効果音・BGM）・browser（API がないサービスの自動操作）
  ├ 軽くする glb optimize（大きさ・足元・面の数・絵の大きさ・圧縮）・audio post（音量・無音・ループ）
  ├ 検査する validate（決まり）・budget（画面全体の重さ）
  └ 見る     shots（画面を自動で撮る・描画の回数を数える）・serve（手元で開く）
        │
        ▼
assets/models・assets/hdri・assets/tex/pbr・assets/audio …… ゲームが読む素材
        │
        ▼
tools/lookdev.html ………… 光と色を決めるページ（決めた値 → assets/lookdev/default.json）
tools/model-sheet.html …… モデルを並べて大きさ・向きを確かめるページ
tools/motion-sheet.html … 動きをコマ割りで並べて、ラケットとボールのずれを測るページ
```

## いま使う道具（2026-12 から）
| 場所 | 何をする | くわしく |
|---|---|---|
| `tools/pipeline/` | 素材パイプライン | `tools/pipeline/README.md` |
| `tools/pipeline/lib/` | 中身（1ファイル＝1つの役目） | 下の表 |
| `tools/pipeline/recipes/` | ブラウザ自動操作の手順（サービスごと） | `fake-studio`（テスト用）・`tripo-studio`（下書き・予備） |
| `tools/pipeline/test/` | 自動テスト（`npm test`） | にせのサイト・にせの Tripo API で確かめる |
| `tools/lookdev.html`・`lookdev.js` | 光・影・色・ポストプロセスの調整ページ | `docs/prompts/phase1-light.md` |
| `tools/model-sheet.html` | モデル一覧（`?raw=1` で元データ、`?view=front` で正面から＝向きの確認、`?anim=run` で動きを選ぶ・`none` で止める、`?ids=` で選ぶ） | |
| `tools/motion-sheet.html` | 動きのシート：スイング・サーブ・スマッシュ・飛びこみ・横歩きなどをコマ割りで並べる。打ち出すコマ・当たるコマで、ラケットの芯とボールのずれ（cm）を出す（`?view=game/side/front/top`・`?char=`・`?hand=L`・`?rows=fore,back`・`?poses=1` でポーズの見本） | `tools/pipeline/README.md` の「動きのシート」 |

### `tools/pipeline/lib/` の中身
| ファイル | 役目 |
|---|---|
| `util.mjs` | 共通：場所・ログ・通信・鍵の読みこみ・マニフェスト・出典 |
| `polyhaven.mjs` | Poly Haven の検索・取得 |
| `tripo.mjs` | Tripo API（生成・骨入れ・動き・残高・使いすぎ防止・使った量） |
| `audio.mjs` | ElevenLabs（効果音・音楽）と ffmpeg の後処理 |
| `glb.mjs` | GLB を調べる・軽くする（glTF-Transform） |
| `validate.mjs` | 決まりに合っているか |
| `budget.mjs` | 画面全体の重さの見積もり |
| `build.mjs` | マニフェストどおりにまとめて進める・どこまでできたか |
| `server.mjs` | 手元のサーバー（CDN の代わりも出す） |
| `shots.mjs` | ブラウザを自動で動かして撮る・描画の回数を数える |
| `tour.mjs`・`kanji.mjs` | 全画面の 自動巡回（`shots --preset tour`）・小学1〜3年の 漢字の 表 |
| `balance.mjs`・`balance-bot.js` | 自動バランス監査（`balance`）：`?sim=1` の ゲームで「自動の 自分」が 試合を 早送り → 強さ・かべ・コインの 表 |
| `browser.mjs` | ブラウザ自動操作（ログイン・記録・実行） |

## 前からある道具（以前の作業で作ったもの）
| 場所 | 何をする | これから |
|---|---|---|
| `tools/assets/*.py` | Freesound から CC0 の音を集め、切り出し、効果音にする | 今の効果音（`assets/sfx/`）の元。新しい音は `audio gen` で作る |
| `tools/tripo/*.py`・`build_yu2.sh` | Tripo のパーツ集を組み立て、自前の骨を入れる（ユウ2回目） | Tripo API の骨入れ（Mixamo 形式）に置きかえる予定（`docs/pipeline-review.md`） |
| `tools/blender/*.py` | Blender でユウを作る試し | 参考として残す |
| `tools/yu*.html`・`lineup.html` | キャラの見た目・動きの確認ページ | 参考として残す |
| `tools/sfx.html` | 音の確認ページ（録音・ElevenLabs の音・ゲームでの鳴り方・BGM の切りかえ・観客のざわめき `?crowd=0/1`） | そのまま使える |

## 鍵・お金・ログイン
- 鍵は `.env.local`（Mac）か、作業環境のネットワークの秘密（クラウド）。git には入れない
- Tripo は API で動かす。1回の上限は `assets/pipeline.json` の `tripo.maxSpendPerRun`（残高は USD。いまは $3）
- ブラウザのログイン状態は `~/.tennis-pipeline/`（リポジトリの外）

## 更新履歴
| 日付 | 変えたこと |
|---|---|
| 2026-12-05 | 素材パイプライン・lookdev・モデル一覧・自動撮影・ブラウザ自動操作を作った |
| 2026-12-05 | Tripo を API で動かす準備：使いすぎ防止（1回の上限・残高の差で数える）、`tripo spend`、`build --batch`、にせの API のテスト |
| 2026-12-05 | 本物の API につないで確認：残高が USD で返ってくるので、上限を単位ごと（`maxSpendPerRun`）に直した。残高 $0 では送らずに止まることを確認 |
| 2026-12-05 | GitHub Actions で道具のテストを自動で走らせる（`.github/workflows/tools-test.yml`）。これからの更新は「ブランチ → プルリクエスト → main」 |
| 2026-12-05 | Tripo 第1弾を API で作った（6つ・$1.80）。モデルのダウンロード先 `openapi-dl.data.tripo3d.com` を通信の許可に足した。Tripo で作ったモデルも出典（credits）に自動で書くようにした |
| 2026-12-05 | Tripo 第2弾（スコアボード・ボールかご、$0.60）。モデル一覧に `?view=front/back/side/top` を足した。審判台・ベンチ・スコアボードが +X 向きだったので `optimize.yaw: -90` で +Z に直した |
| 2026-12-05 | Tripo 第3弾（ユウ、$1.20）。T ポーズの絵を API で作る段（`tpose`、できたら一度止まる）を足した。動きつけを「形つき・その場で」に直した（前は動きだけのファイルになる設定だった）。キャラの版を SDK にある v3.1 に戻した。validate の正面の検査が横向きを見逃していたのを直した。モデル一覧に `?anim=`、骨入りモデルの大きさの表示を直した |
| 2026-12-05 | Phase 2（ゲームに Tripo のモデルを入れる）のために：マニフェストの `optimize.simplifyError`（形のくずれの上限）を `build` に通した。観客を1人 約500三角形、木を約1,200三角形に減らした。審判台を高さ 3.0m（審判がかさの下に入る）、スコアボードを 7.0m（画面が奥の観客席の上に出る）で作り直した |
| 2026-12-05 | Phase 3 の音（効果音4つ×3通り）を ElevenLabs で作った。ElevenLabs で作った音も出典（credits）に自動で書くようにした（`audio post` のあと）。BGM は無料プランでは作れない（音楽の API は有料プランだけ） |
| 2026-12-05 | Tripo 第4弾（ガク・ハル・リン）。T ポーズの絵の段で、いくつかの絵＋指示（`tpose.inputs`・`prompt`）を使えるようにした（ユウのデザイン画の絵柄で、ゲームのキャラを描き直す）。3体で $3.45。絵は `optimize.tex: 1024`（4人で GPU の絵の上限に収めるため） |
| 2026-12-05 | Phase 5：動きのシート（`tools/motion-sheet.html`、`shots --preset motion`）を作った。ラケットを Tripo で作った（$0.30）。`optimize.align: long`（長い物の向きそろえ：原点＝グリップの端・頭が -Y・面が Z。点のちらばりで決めるので、ななめでもよい）と `optimize.hollow`（ラケットの頭の内側＝くずれたガットを抜き、頭の大きさを GLB に書く）を足した。`validate` は長い物だけ、足元のかわりにグリップの端（`origin`）を調べる |
| 2026-12-05 | ゲームにメニューの画面が入ったので、`shots --preset game` がタイトル → メニュー → フリーたいせん → 1ゲーム と進むようにした（前の版のゲームでも動く。ふくらむスタートのボタンは、止まるのを待たずに押す） |
| 2026-12-05 | 動きのシートに「待つ（構え）」の行（`?rows=wait`）を足した。ボールを待つ間の構え（レディポジション）を見るため |
| 2026-12-05 | 6-A（画面）のために、素材の種類を2つ足した。`font`：無料のフォント（Dela Gothic One）を、ゲームで使う文字だけにしぼって woff2 に（2.4MB → 33KB。`subset-font` を使う）。`icon`：ゲームのロゴ（`js/logo.js` の SVG）をブラウザで撮って、ホーム画面のアイコン（180・192・512）に |
| 2026-12-05 | `budget` に `onScreen`（同時に画面に出る数）を足した。キャラ10人のうち画面に出るのは2人なので、`char.` は重い順に2体だけ数える（三角形・描画・GPU の絵。ダウンロードは ぜんぶ）。ゲームは出ていないキャラの絵を GPU からおろす（`js/main.js` の `releaseChars`） |
| 2026-12-05 | `build` のあと、マニフェストから消して ファイルもない素材の出典を、`credits.json`・`CREDITS.md` から消すようにした（`pruneCredits`。作りなおしで別のキャラに変えたときなど。元データ `assets/_raw/` とマニフェストの外の今ある物は残す） |
| 2026-12-05 | 6-B（音）：`audio post` の `loop: "best"`（拍のある曲を、曲の中の同じに聞こえる2か所でつなぐ。前の「終わりと始まりを重ねる」だと、小節の途中で切れて拍がずれていた）。`budget`・`status` が、いくつか作る音（`just0.mp3`・`just1.mp3` …）も数えるように（前は「まだない」になっていた）。`tools/sfx.html` に ElevenLabs の音・試合の BGM の切りかえ・観客のざわめき 2つの聞きくらべを足した |
| 2026-12-05 | 6-C（見せ場と動き）：動きのシートに「飛びこみ → 走る」の行（`dive-run`。0.9秒で起き上がり、すぐ左へ走る）。`vel` に時間で変わる速さ（関数）を書けるようにした。「飛びこみ」の行は、寝る → しゃがむ → 構え のコマに |
| 2026-12-05 | コート×てんき：素材の種類 `sky`（背景の空の絵）を足した。Poly Haven の色調整ずみの JPG を取って、上半分を切り出し、色を整える（`modulate`・`tint`・`levels`。夜は黒の位置とガンマで紺に）。`polyhaven sky <id>`。`budget` に `"load": "select"`（えらんだときだけ読む素材）の量を出すようにした |
| 2026-12-05 | `shots --preset game`：「1ゲーム」のあとの「コート＆てんき」の画面も撮って（`game-stage.png`）、「しあい スタート！」で試合へ。その画面がない前の版でも動く |
| 2026-12-05 | タワー：ElevenLabs の声（せりふ）に対応（`ttsRequest`。マニフェストの `"tts"`＝読む文・`"voice"`＝声の id・`"settings"`。`/v1/text-to-speech`）。いまの APIキーには その権限がないので、ボスの声は効果音のモデルで作った |
| 2026-12-08 | ④ ロボマルの ふきだし：`audio post` に `robot`（ロボットの声。高さを上げ、金属っぽい 短い ひびきを 重ねる。マニフェストでは `"post": { "robot": 1.08 }`・コマンドでは `--robot 1.08`）。テストを 1つ 足した。声そのものは、ElevenLabs の 鍵に 声を 読む 権限（text_to_speech）が なく、まだ 作っていない |
| 2026-12-08 | `shots --preset game`：はじめて ひらいた ときの「はじめて？ れんしゅう してみる？」で 止まっていたので、出たら「あとで」を 押して、もう一度 フリーたいせんへ（その ひとことが ない 前の版でも 動く） |
| 2026-12-08 | 動きのシートに「飛びこみ（バック側）」の行（`dive-back`。ラケットと 反対の 側へ 飛ぶ）。飛びこみを 腰を 軸に 作りなおしたので、両がわを 見るため |
| 2026-12-10 | 全画面の 自動巡回（`shots --preset tour`）を 足した。画面の 大きさ 6つで 全画面を クリックして まわり、ボタンの はみ出し・重なり・小ささ・文字の 切れ・4年生 より 上の 漢字・鳴りっぱなしの 音と、試合 → やめる の くりかえしの メモリを 見る（`docs/gacha-events.md` の 1） |
| 2026-12-10 | 巡回の 直し：ワイプが 終わるまで 待つ・行き先の 画面に 着いたか 確かめる（iPad で 練習から 先へ 行けて いなかった）・メニューそのものを 確かめの 窓と まちがえない・メモリは 相手を ガクに 決めて 8回（はじめて 出る キャラの ぶんを「ふえ続け」と しない） |
| 2026-12-10 | 巡回で「なかまカプセル」の 画面も 撮る（メニューの 6まいめの カード） |
| 2026-12-12 | 自動バランス監査（`balance`）を 足した。ゲームを `?sim=1`（描かない・音なし・演出を とばす）で ひらき、「自動の 自分」（`lib/balance-bot.js`：いどうアシスト＋ジャストの 時刻 ± ずれ。うでまえ 3つ）が 本物の 試合を 早送りで 何千回も する。キャラ 12×11・タワーの 階と のぼり・サバイバル・ハプニング・なかよし Lv・コインと カプセルを 表に して「気になる所」を 出す（`docs/gacha-events.md` の 6） |
| 2026-12-13 | バランス監査：タワーの「まけると やさしく なる」を なくした ので、のぼりは「まけたら 同じ 階に もう一度」（つよさは かわらない）。`--suite` に `coins` が ない ときは「全員 そろうまで」を —（前は 0.0 時間・Infinity と 出て、気になる所にも 出ていた） |
