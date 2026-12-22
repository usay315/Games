# まちトレ！の道具

`machitore/`（旅すごろく）を作る・確かめる道具。素材パイプライン（`tools/pipeline/`）の部品を使うので、先に両方の `npm ci`（はじめは `npm install`）をする。

| コマンド | 何をする | 時間 |
|---|---|---|
| `cd tools/machitore && npm test` | 頭脳・保存と再開・クイズ9000問・データ・はやさの設定の読みかえ・画面の文の漢字・`?v=` のそろい | 約1秒 |
| `node tools/machitore/check-data.mjs [japan\|world]` | マップのデータの検査（決まりは `machitore/data/SCHEMA.md`） | すぐ |
| `node tools/machitore/balance.mjs [--map japan\|world\|all] [--games 400] [--years 3] [--quick]` | コンピューターどうしで何百回も遊び、逆転・お金・強さの差を表にする | 400回で約13秒 |
| `node tools/machitore/tour.mjs [--only ipad-land,phone-port] [--map japan\|world] [--out フォルダ]` | 25画面×6サイズを実際にさわって撮り、はみ出し・重なり・小さいボタン・漢字・エラー・描く量を調べる。結果は `assets/_report/machitore/` | 6サイズで約2分半。`--only` で2組に分けて同時に走らせると約1分半 |
| `node tools/machitore/assets.mjs [fonts\|faces\|flags\|icons\|landmarks]` | フォント（使う字だけ）・キャラの顔・国旗・アイコン・ランドマークの写真を作る。**文やまちの名前を変えたら `fonts`、`js/landmarks3d.js` の形を変えたら `landmarks` を必ず** | 約5秒（写真は約15秒） |
| `node tools/machitore/pace.mjs ['{"pace":1.6,"cpu":"skip"}' …]` | ロボットが12手番遊び、1手番の秒を測る。じゅんび画面の「だいたい○分」のもと | 設定1つで約1分 |
| `node tools/machitore/pack.mjs [--out フォルダ]` | お試しページ用に、使う分だけを1つのフォルダにまとめる（約19MB・150ファイル）。外への通信が止められる場所でも動く形にする | 約5秒 |
| `node tools/machitore/build-geo.mjs` | 地図の形（`geo-*.json`）を作る | 約2秒 |

## 確認用の URL
- `machitore/index.html?q=low`：軽い画質（つけなければ、ふつうの画質）
- `?speed=60`：待ち時間なし（自動テスト用）

- `tools/machitore/landmarks.html`：ランドマーク14個の写真をとる台（`assets.mjs landmarks` が開く）

## 1手番の秒（2026-12-22 に測った）
ロボットが遊んだ12手番の平均。考える時間は0。相手は2人。同じ設定でも、だれかが目的地に着くかどうかで1〜2割ずれる。

| すすむ はやさ | CPUの番 | えんしゅつ | 人の番の動き | CPUの番 |
|---|---|---|---|---|
| ゆっくり（0.7） | 早おくり | ぜんぶ | 5.5秒 | 5.2秒 |
| **ふつう（1）** | **早おくり** | **ぜんぶ** | **4.5秒** | **4.3秒** |
| はやい（1.6） | 早おくり | ぜんぶ | 2.7秒 | 2.8秒 |
| ビュン！（2.6） | 早おくり | ぜんぶ | 1.6秒 | 1.7秒 |
| ふつう | 見る | ぜんぶ | 4.6秒 | 9.2秒（8手番） |
| ふつう | とばす | ぜんぶ | 3.6秒 | 0.6秒 |
| ふつう | 早おくり | みじかく | 3.9秒 | 3.2秒 |
| ビュン！ | とばす | みじかく | 1.8秒 | 0.5秒 |

- じゅんび画面の「だいたい○分」は、人の番に「考える15秒」を足して計算している（`js/screens.js` の `mins`）。15秒は置いた数字で、子どもではまだ測っていない。
- 一番長い手番は、目的地に着いたとき。「ふつう」で約9秒、「ゆっくり」で約15〜25秒。

## 変えるときの順番
1. 数字は `machitore/js/config.js`、まちや店は `machitore/data/*.js`
2. `check-data` → `npm test` → `balance`（数字を変えたとき）→ `assets.mjs fonts`（文を変えたとき）→ `tour`
3. `machitore/index.html` の `?v=` を全部新しくする（importmap・script・css）

## お試しページ（main に入れる前に、タブレットで試す）
- `pack.mjs` でまとめたフォルダを、Claude の非公開ページ（artifact）として出す。`.pack` 以外の全部のファイルを、同じ道のままで渡す
- 直したら、もう一度 `pack.mjs` して、変わったファイルだけを同じページに出しなおす
- お試しページの保存（つづきから・ずかん）は、本番のページとは別になる
