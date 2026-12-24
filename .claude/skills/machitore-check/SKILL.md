---
name: machitore-check
description: まちトレ！（machitore/ の旅すごろく）を変えたあとの確認一式。テスト・バランスの測定・画面の巡回を、変えた場所に合わせて選び、同時に走らせて、撮った画面を目で見るまで。「まちトレを直した」「バランスを確かめて」「画面がくずれていないか見て」のときに使う。
---

# まちトレ！の確認

道具の使い方は `tools/machitore/README.md`、巡回の部分（a〜h）の中身は `tools/machitore/tour.mjs` の先頭にある。

## 1. 変えたもので選ぶ

| 変えたもの | 走らせるもの |
|---|---|
| 何を変えても | `npm run lint`、`npm run format:check`、`npm --prefix tools/machitore test` |
| `js/config.js`、`js/rules/`、まちや店 | `balance.mjs` |
| 画面の文、まちや店の名前 | `assets.mjs fonts`。忘れると、足りない字だけが別の書体になる |
| `js/play/`、`js/scene/` の演出の長さ | `pace.mjs`。`--why` で、何に何秒かかったかが分かる |
| `js/ui/print/`、`css/print.css` | `tour.mjs --part g` と `--part h`。A4 に入るかも調べる |
| 店の話（`data/why-*.js`） | 出典の本文を読み、`docs/machitore/research/why-*.md` の行も直す。そのあと `assets.mjs fonts` |
| `css/`、`js/ui/`、`js/play/`、`js/scene/` | `tour.mjs` を回し、撮った絵を見る |

直すたびに全部を回さない。途中は変えた画面の部分を1〜2サイズで確かめ、最後に6サイズ全部を回す。

## 2. 重いものは分けて同時に走らせる

```bash
O=assets/_report/tour; node tools/machitore/tour.mjs --part a --only phone-port --map world --out $O-a & node tools/machitore/tour.mjs --part f --only ipad-land --out $O-f & wait
```

```bash
node tools/machitore/balance.mjs --map japan --games 200 & node tools/machitore/balance.mjs --map world --games 200 & wait
```

## 3. 結果を読む

- バランスの目標は `docs/machitore/plan.md` の「バランスの目標」にある。手番の順の差は、30回では大きくゆれるので400回で見る
- 数字に出ないことは、撮った絵で確かめる（`14-roll`、`18-move`、`19-town`、`21-rank`）
  - 駒とカラッポンが、文字やパネルに隠れていないか
  - 行き先が、指で選べる大きさか
  - 文が、単語の切れ目で折り返しているか

## 4. 終わりに

- `node tools/machitore/version.mjs <新しい版>` で `?v=` を新しくする
- 遊びの決まりが変わったら `docs/machitore/game-spec.md`、構成が変わったら `architecture.md` を直す
- iPad での速さと見た目は、ここでは分からない。人に頼む。`main` に入れる前に試すなら、`pack.mjs` でお試しページを作る
