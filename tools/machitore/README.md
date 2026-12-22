# まちトレ！の道具

`machitore/`（旅すごろく）を作る・確かめる道具。素材パイプライン（`tools/pipeline/`）の部品を使うので、先に両方の `npm ci`（はじめは `npm install`）をする。

| コマンド | 何をする | 時間 |
|---|---|---|
| `cd tools/machitore && npm test` | 頭脳・保存と再開・クイズ9000問・データ・画面の文の漢字・`?v=` のそろい | 約1秒 |
| `node tools/machitore/check-data.mjs [japan\|world]` | マップのデータの検査（決まりは `machitore/data/SCHEMA.md`） | すぐ |
| `node tools/machitore/balance.mjs [--map japan\|world\|all] [--games 400] [--years 3] [--quick]` | コンピューターどうしで何百回も遊び、逆転・お金・強さの差を表にする | 400回で約13秒 |
| `node tools/machitore/tour.mjs [--only ipad-land,phone-port] [--map japan\|world] [--out フォルダ]` | 22画面×6サイズを実際にさわって撮り、はみ出し・重なり・小さいボタン・漢字・エラー・描く量を調べる。結果は `assets/_report/machitore/` | 6サイズで約2分半。`--only` で2組に分けて同時に走らせると約1分半 |
| `node tools/machitore/assets.mjs [fonts\|faces\|flags\|icons]` | フォント（使う字だけ）・キャラの顔・国旗・アイコンを作る。**文やまちの名前を変えたら `fonts` を必ず** | 約5秒 |
| `node tools/machitore/pack.mjs [--out フォルダ]` | お試しページ用に、使う分だけを1つのフォルダにまとめる（約19MB・150ファイル）。外への通信が止められる場所でも動く形にする | 約5秒 |
| `node tools/machitore/build-geo.mjs` | 地図の形（`geo-*.json`）を作る | 約2秒 |

## 確認用の URL
- `machitore/index.html?q=low`：軽い画質（つけなければ、ふつうの画質）
- `?speed=60`：待ち時間なし（自動テスト用）

## 変えるときの順番
1. 数字は `machitore/js/config.js`、まちや店は `machitore/data/*.js`
2. `check-data` → `npm test` → `balance`（数字を変えたとき）→ `assets.mjs fonts`（文を変えたとき）→ `tour`
3. `machitore/index.html` の `?v=` を全部新しくする（importmap・script・css）

## お試しページ（main に入れる前に、タブレットで試す）
- `pack.mjs` でまとめたフォルダを、Claude の非公開ページ（artifact）として出す。`.pack` 以外の全部のファイルを、同じ道のままで渡す
- 直したら、もう一度 `pack.mjs` して、変わったファイルだけを同じページに出しなおす
- お試しページの保存（つづきから・ずかん）は、本番のページとは別になる
