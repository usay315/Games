---
name: machitore-check
description: まちトレ！（machitore/ の旅すごろく）を変えたあとの確認一式。テスト・バランス監査・画面の巡回を、変えた場所に合わせて選び、同時に走らせて、撮った画面を目で見るまで。「まちトレを直した」「バランスを確かめて」「画面がくずれていないか見て」のときに使う。
---

# まちトレ！の確認

## 1. 変えたもので選ぶ
| 変えたもの | すること |
|---|---|
| なんでも | `cd tools/machitore && npm test`（約8秒） |
| `js/config.js`・`engine.js`・`cpu.js`・`items.js`・`board.js`・まちや店 | `balance.mjs` |
| 画面の文・まちや店の名前 | `assets.mjs fonts`（しないと、字だけちがう書体になる） |
| `play.js`・`stage.js` の時間（見せる長さ） | `pace.mjs`（`--why` で、何に何秒かかったか） |
| `shiori.js`・`note.js`（印刷） | `tour.mjs --part g` と `--part h`（A4に入るかも見る） |
| `why-*.js`（店の話） | 出典の本文を読む → `docs/machitore/research/why-*.md` の行も直す → `assets.mjs fonts` |
| `css/`・`ui.js`・`panels.js`・`play.js`・`screens.js`・`stage.js`・`map3d.js` | `tour.mjs` と、撮った画面を見る |

## 2. 重いものは分けて同時に（それぞれ2分以内）
```bash
O=assets/_report/tour; node tools/machitore/tour.mjs --part a --only phone-port --map world --out $O-a & node tools/machitore/tour.mjs --part f --only ipad-land --out $O-f & wait
```
```bash
node tools/machitore/balance.mjs --map japan --games 200 & node tools/machitore/balance.mjs --map world --games 200 & wait
```

## 3. バランスのめやす
- 目的地：1回に2.5〜3.5か月（近すぎると「つまらない」と言われた）／1年目の1位が最後も1位：35%まで／4位÷1位：60%以上
- 順番の差：どれも20〜30%（30回では大きくゆれる。400回で見る）
- だれかがマイナスになった回：20%まで／カラッポンの害：目的地の収入の1割以下

直すたびに全部は回さない。変えた画面の部分（a〜h の中身は `tools/machitore/README.md`）を1〜2サイズ、終わりに6サイズ全部。

## 4. 目で見る（数字に出ない）
`tour` の 14-roll・18-move・19-town・21-rank を開いて見る。
- こまとカラッポンが、文字やパネルにかくれていないか
- 行き先が、指でえらべるか（下の「まちのボタン」が出ているか）
- 文が、ことばの切れ目で折り返しているか

## 5. 終わり
- `machitore/index.html` の `?v=` を全部新しくする
- 数字が変わったら `docs/machitore/design.md` の6章を直す
- iPad 実機の速さと見た目は、ここでは分からない。人に頼む。main に入れる前なら `pack.mjs` でお試しページを作る（`tools/machitore/README.md`）
