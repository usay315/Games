# キャラを10人にする案（Gemini の案の検討・2026-12-05）

子どもの意見と Gemini の案（追加6人・新しい2タイプ・キャラごとのひっさつ・3D で見られるキャラ選び）を、このリポジトリのしくみに合わせて検討した。
**決まった（12/5）：このページのおすすめどおりに進める**。6人の顔ぶれと名前・Tripo 約 $7〜9（2体ずつ）・カードは3つの星＋とくい1行・キングは3しょうで解放・「ぜんぶ かいほう」は長押し。順番は `docs/modes-screens.md` の「進める順番」の 2。

**進み具合**
- 10-A（お金なし）：できた（`docs/plan.md` の「10-A キャラ10人」）。表は `js/characters.js`、仮の見た目は `js/avatar.js` の `addExtras`、ひっさつの数字は `js/config.js` の `specialKinds`
  - 案から変えたこと：モデルを「選んだときに読む」は 10-B へ（新しい6人はまだモデルがなく、重さが変わらないため）。`faceDY` は使わずにすんだ（顔のアイコンは、いまの撮り方のままで10人とも入った）
- 名前の変更（12/5）：**カゲ → シノブ**（ガクと 音も字の形も にていて 区別しにくい、と言われたため）。中の id（`kage`・`char.kage`）と 3D モデルは そのまま。審判の読み上げは Shinobu
- 10-B（Tripo）：できた（12/5）。新しい6人：カゲ・レックス・ルイ・ロボマル・ミオ・キング。Tripo は合計 $9.65（T ポーズの絵 $0.45・3D と骨と動き 8体 $9.20。そのうち、やめたピコ・ミケの $2.40）
  - タブレットで見て「Tripo で作ったものでないと判断できない。人型をまねた ほかの生き物は違和感が強い」→ 仮の見た目の6人は `wip` にして、モデルができるまでキャラ選びに出さない
  - 作り方を少し変えた：T ポーズの絵の見本は **ユウのデザイン画（絵柄）だけ**。キャラは文章で描かせる（いまの3人のように、ゲームの手づくりの見た目は見本にしない。違和感をそのまま持ちこまないため）
  - まず6人の T ポーズの絵だけ作る（1枚 $0.05・6枚で約 $0.30）。絵を見て、よいキャラから 3D・骨・動きへ（1体 約 $1.15。2体ずつ）
  - 6人の T ポーズの絵：できた（$0.30。残り $41.30）。`assets/_design/<id>_tpose.png`、ならべた絵は `docs/img/10b-tposes.webp`（上の段：レックス・カゲ・ピコ、下の段：ロボマル・ミケ・キング）
    - これまでの4人と同じ絵柄にそろった
    - 骨をつけるときに気をつける所：ミケのしっぽが足の間にある（足とくっつくかも）・キングの腕がまっすぐでなく下がりぎみで手が大きい・カゲは頭が小さめ（ほかより年上に見える）
  - 3D・骨・動き：2体ずつ $2.30 で、カゲ・レックス → ピコ・ロボマル → ミケ・キング（6体で $6.90）
  - **タブレットで見たあと（12/5）**：「人型の宇宙人は見た目が最悪」「ねこは人の大きさで直立すると、身近な生き物だからこそ違和感」→ ピコ・ミケをやめて、**人の子** にした（決まった：おすすめどおり・3D まで続けてよい・合計 約 $12 まで）
    - ピコ → **ルイ**（トリッキー・マジシャンの男の子。シルクハット・短いマント・ちょうネクタイ。ひっさつ「きえる まきゅう」は そのまま）
    - ミケ → **ミオ**（テクニック・めいたんていの女の子。チェックのぼうし・ケープ・虫めがねのブローチ。ひっさつ「スタードロップ」は そのまま）
    - わかったこと：人でない生き物は、もともと2本足で立つもの（恐竜・ゴリラ）や ロボットなら違和感が少ない。身近な動物・人の形の宇宙人は違和感が強い
    - T ポーズの絵：$0.15（ルイはマントがひざまであったので、短くして1回作りなおし。足といっしょに動いて形がくずれないように）

## 結論
- 方向はこのままでよい。装備（ラケット・シューズ）は入れず、キャラの個性だけにしぼるのも賛成
- ただし、そのままでは使えないところが6つある（下の「直すところ」）
- 順番：Phase 5（動き）のプルリクエストのあと、Phase 6（文字・音）の前に、2つのプルリクエストで進める
  - **10-A（お金なし）**：10人の枠・ひっさつ6種・キャラ選びの画面・解放。新しい6人は仮の見た目（手づくりの子＋色＋耳やしっぽの小物）で、すぐ遊べる
  - **10-B（Tripo）**：1体ずつ3Dにする。まず形がいちばんむずかしい1体（恐竜）で試してから、残りを2体ずつ
- お金：1体 約 $1.2（これまでの4人の記録）× 6人 ＝ 約 $7.2。作り直しを入れて $8〜9。1回 $3 の上限は変えず、2体ずつ3回に分ける

## そのまま使えるところ
- 全員「腕2本・足2本の人の形」「T ポーズ」「手ぶら」：いまの作り方の決まり（`docs/ASSET_CONTRACT.md`）と同じ。骨は Mixamo の名前なので、待つ・走る・スイングを全員で使い回せる
- ラケットはモデルに入れず、ゲーム側で右手の骨につける：いまと同じ（Phase 5 で Tripo のラケットにする）
- 見た目ですぐ誰かわかる顔ぶれ（にんじゃ・きょうりゅう・うちゅうじん・ロボット・ねこ・ゴリラ）
- GLB がまだないキャラも、仮の見た目で遊べる：いまも「モデルがないキャラは手づくり」のしくみがある（`js/main.js`）
- 勝った数を `localStorage` に保存して解放：CPU のつよさ・利き手も同じ形で保存している

## 直すところ
### 1. プロンプトの絵柄の一文
- Gemini の接尾辞には、**本物のゲームの名前**が入っている。このリポジトリでは使わない（`CLAUDE.md` の決まり。似た絵柄・似たキャラが出やすくなる）
- 絵柄の一文（`assets/pipeline.json` の `style.suffix`・`characterSuffix`）は全素材で同じものを使う。変えると全部作り直しになる
- いまの4人は、Tripo への文章ではなく、**ユウのデザイン画を「絵柄の見本」にした T ポーズの絵**（Tripo の image-to-image）で絵柄をそろえている。新しい6人も同じ作り方にする
  - Gemini の各キャラの文（先頭部分）は、その T ポーズの絵の指示（`source.tripo.tpose.prompt`）に直して使う（下の「プロンプトの案」）
  - T ポーズは「腕を体から 45°」（いまの決まり。まっすぐ横より骨入れがくずれにくい）

### 2. ファイルの場所
- このリポジトリに `src/`・`public/` はない
  - キャラの表 → `js/characters.js`（新しく作る。いまは `js/avatar.js` の `CHARACTERS`）
  - モデル → `assets/pipeline.json` に書いて `build`（`assets/models/chars/<id>.glb` にできる）。手で置かない

### 3. 人でないキャラの形
- 骨とスイングの動きは人の体で作っている。腕・足の長さが人とちがうと、ラケットの位置がずれる
  - 恐竜の短い腕・ゴリラの長い腕と短い足・大きな頭・長いしっぽ が危ない
  - Phase 5 で入れた腕の IK（ラケットをボールに合わせる）でかなり吸収できる。ただし腕が短すぎると届かない
- プロンプトで「腕と足の長さは人の子どもと同じ」「しっぽは短く」「4頭身」と決める
- 「おばけ」は足のない形になりやすいので、足のある うちゅうじん（ピコ）でよい（Gemini の案と同じ）
- まず1体（レックス）で、骨入れ → ゲーム → 動きのシート（`tools/motion-sheet.html?char=rex`）まで通して確かめてから、残りを作る

### 4. 既にあるキャラに似せない
- 「緑の恐竜」「王冠のゴリラ」は、有名なゲームのキャラに寄りやすい
  - レックス：オレンジの恐竜にする
  - キング：王冠ではなく金色のサンバイザー、ネクタイはつけない
- 名前（カゲ・レックス・ピコ・ロボマル・ミケ・キング）はふつうの言葉なので、このままでよい

### 5. ステータスの見せ方
- 5つの星（パワー・スピード・テクニック・カーブ・リーチ）は、小2にはカードの上で多すぎる
  - カードは、いまの3つの星＋「とくい」1行（例：「よく まがる」「とどく はんいが ひろい」）
  - 中では5つの数字（1〜5）を持つ
- ゲームへの効き方（`js/main.js` の `statMods` に2つ足す）
  - カーブ：ボールの横回転。`js/ball.js` の `solveShot` は横回転があっても、ねらった所に落ちるように計算できる（もう入っている）。スライス・ドロップが、ねらった所へ曲がりながら落ちる
  - リーチ：ラケットが届く距離（`player.reach`）・飛びこめる距離（`diveReach`）にかける
- 強すぎるキャラが出ないよう、5つの合計をそろえる（いまの4人は 15。新しい5人も 15。キングだけ 18）

### 6. ひっさつショット
- いまのひっさつは1種類（相手をくずして、光ったレーンにジャストで打つ・金色の光と軌跡）。CPU も打つ（ゲージ・返せる確率は CPU のつよさで変わる）
- 出し方（ゲージ・レーン・ジャスト）は全員同じのまま、**飛び方の少しのちがい＋見た目**をキャラごとにする。6つの型を10人で分ける（同じ型でも名前と色を変える）
- 子どもが CPU のひっさつを受けるときに、理不尽にならないようにする
  | 型 | 見た目 | 飛び方 | 気をつけること |
  |---|---|---|---|
  | ほのお | 炎の軌跡・着いたとき爆発 | 速い・大きくはねる | — |
  | ドライブ | 紫の軌跡・残像 | いちばん速い | 速すぎると返せない：返せる確率でそろえる |
  | きえる | 点滅しながら半とうめい | 横に大きく曲がる | 見えなくしない（うすさは半分まで）。影と着く所の印は消さない |
  | レーザー | まっすぐの光の線 | 低く速く、ほぼまっすぐ | 重力は変えない（ゲームの物理がくずれる）。届く時間を短くして「まっすぐに見える」軌道にする |
  | スター | 虹色の星 | はねたあと、ほとんど進まない | はねたあとの速さを減らす（`js/ball.js`） |
  | かみなり | 雷・画面のゆれ | 速い・強い | 画面のゆれは短く小さく（0.3秒）。酔わないように |
- 返せる確率（`cpuLevels.returnRate`）は型によらず同じにする。見た目はちがっても、強さはそろえる

### 7. キャラ選びの3D と重さ
- いまは4人のモデルを、始めにぜんぶ読みこんでいる（`js/main.js` の `loadModels`）。10人だと約10MB と、GPU の絵が多くなる（iPad で重い・落ちることがある）
  - 始めは顔のアイコンだけ。モデルは、選んだときに読む。試合に出るのは2人だけ
  - プレビューは、いまのレンダラーで、キャラ選びの画面のうしろにキャラを大きく出して回す（もう1つ WebGL を作らない）
- 試合中の重さは変わらない（いまも2人）

### 8. 解放
- 新しい5人は始めから選べる。キングだけ「3しょうで かいほう」（Gemini の案どおり）
- 「ぜんぶ かいほう」のスイッチは、親用に**長押し**（子どもがうっかり押さない）。タイトル画面のすみ

## データの案（`js/characters.js`）
いまの4人はそのまま（`stats` に `curve`・`reach` を足して 3、ひっさつの型をつける）。

```js
// type：パワー・スピード・テクニック・バランス・トリッキー・ディフェンス
// stats：1〜5（3 がふつう）。合計 15（キングだけ 18）
// special：ひっさつの型（fire・drive・ghost・laser・star・thunder）と名前
// model：assets/pipeline.json の id（GLB がまだないときは、手づくりの仮の見た目）
// unlockWins：解放に要る勝ち数（0 ＝ 始めから）
export const CHARACTERS = {
  yu:   { name: 'ユウ', type: 'バランス', stats: { power: 3, speed: 3, tech: 3, curve: 3, reach: 3 }, special: { kind: 'thunder', name: 'サンダーショット' }, model: 'char.yu', unlockWins: 0, /* いまの色・身長など */ },
  gaku: { name: 'ガク', type: 'パワー',   stats: { power: 5, speed: 2, tech: 2, curve: 3, reach: 3 }, special: { kind: 'fire',    name: 'ファイアショット' }, model: 'char.gaku', unlockWins: 0 },
  haru: { name: 'ハル', type: 'スピード', stats: { power: 2, speed: 5, tech: 2, curve: 3, reach: 3 }, special: { kind: 'drive',   name: 'ソニックドライブ' }, model: 'char.haru', unlockWins: 0 },
  rin:  { name: 'リン', type: 'テクニック', stats: { power: 2, speed: 2, tech: 5, curve: 3, reach: 3 }, special: { kind: 'star',  name: 'フェザードロップ' }, model: 'char.rin', unlockWins: 0 },
  kage: {
    name: 'カゲ', type: 'スピード', tagline: 'はやさと きりかえし なら まけない！',
    stats: { power: 1, speed: 5, tech: 3, curve: 3, reach: 3 },
    special: { kind: 'drive', name: 'しゅりけんショット', color: 0x9b5cff },
    model: 'char.kage', unlockWins: 0, height: 0.98, voice: 1.1,
    // 仮の見た目（手づくり）：skin・hair・shirt・accent… ＋ 小物 extras: ['headbandTails', 'scarf']
  },
  rex:  { name: 'レックス', type: 'パワー',     tagline: 'ドカンと つよい ボール！',     stats: { power: 5, speed: 2, tech: 1, curve: 3, reach: 4 }, special: { kind: 'fire',    name: 'メテオファイア' },     model: 'char.rex',  unlockWins: 0 },
  pico: { name: 'ピコ',     type: 'トリッキー', tagline: 'ぐにゃっと まがる ふしぎな ボール', stats: { power: 2, speed: 3, tech: 3, curve: 5, reach: 2 }, special: { kind: 'ghost',   name: 'きえる まきゅう' },    model: 'char.pico', unlockWins: 0 },
  robo: { name: 'ロボマル', type: 'ディフェンス', tagline: 'どんな ボールも とどく！',   stats: { power: 3, speed: 2, tech: 2, curve: 3, reach: 5 }, special: { kind: 'laser',   name: 'レーザービーム' },     model: 'char.robo', unlockWins: 0 },
  mike: { name: 'ミケ',     type: 'テクニック', tagline: 'コートの すみを ねらいうち',   stats: { power: 2, speed: 3, tech: 5, curve: 3, reach: 2 }, special: { kind: 'star',    name: 'スタードロップ' },     model: 'char.mike', unlockWins: 0 },
  king: { name: 'キング',   type: 'パワー',     tagline: 'さいきょうの チャンピオン',     stats: { power: 5, speed: 3, tech: 3, curve: 3, reach: 4 }, special: { kind: 'thunder', name: 'サンダースマッシュ' }, model: 'char.king', unlockWins: 3 },
};
```

## プロンプトの案（T ポーズの絵の指示。英語）
いまの3人と同じく「1枚目はユウのデザイン画（絵柄の見本だけ）」＋下の文。どれも最後に「two arms and two legs with the same length as a human child, empty hands」を入れる。

| id | 文（先頭部分） |
|---|---|
| kage | a cool ninja kid tennis player, dark navy headband with two long tails, short navy scarf, sleeveless dark blue sporty tennis shirt with purple trim, black shorts, purple wristbands, black and purple sneakers, sharp energetic eyes |
| rex | a cute friendly orange dinosaur kid standing upright like a child, big round eyes, short thick tail, small rounded spikes on the back, red headband and wristbands, white sporty tennis shirt with red trim, red sneakers |
| pico | a playful little alien kid with lavender skin, two short antennas with glowing tips, big shiny eyes, mischievous smile, neon green tennis shirt, white shorts, green sneakers |
| robo | a friendly small robot kid with rounded white and sky-blue armor, a visor-shaped face screen showing two simple glowing eyes, blue racing stripes, round joints |
| mike | a cute calico cat kid standing upright like a child, cat ears, short fluffy tail, a small pointed wizard hat, pastel pink and lavender tennis outfit with tiny star patterns, pink sneakers |
| king | a big friendly gorilla champion with a golden sun visor, confident grin, orange and gold tennis jersey with a big star, white wristbands, black sneakers |

## 変えるファイル
| ファイル | 変えること | PR |
|---|---|---|
| `js/characters.js`（新） | 10人の表（上の案）。`js/avatar.js` の `CHARACTERS` を移す | 10-A |
| `js/avatar.js` | 表を `characters.js` から読む。仮の見た目の小物（耳・しっぽ・アンテナ・はちまき・ぼうし・ロボの頭） | 10-A |
| `js/main.js` | キャラ選び（10枚のカード・とくい・解放・3D プレビュー）、`statMods` にカーブ・リーチ、ひっさつをキャラの型で、モデルは選んだときに読む、勝ち数の保存 | 10-A |
| `js/effects.js` | ひっさつの見た目6つ（炎・残像・点滅・光の線・星・雷） | 10-A |
| `js/ball.js` | スターのはずみ（はねたあとの速さ） | 10-A |
| `js/config.js` | 型ごとの数字（速さ・曲がり・はずみ・ゆれ）、新しいキャラの `faceDY` | 10-A・B |
| `js/portraits.js` | 顔のアイコン10人 | 10-A |
| `index.html` | キャラ選びの画面の形、`?v=` | 10-A・B |
| `assets/pipeline.json` | `char.kage` など6つ（T ポーズの絵の指示・身長） | 10-B |
| `tools/model-sheet.html`・`tools/motion-sheet.html` | 新しいキャラを `?char=` で見られるか確かめる（表を読んでいれば変えなくてよい） | 10-B |
| `docs/plan.md`・`docs/finish-plan.md` | 結果・子どもテスト | 10-A・B |

## お金（Tripo）
| 段 | 1体 | 6人 |
|---|---|---|
| T ポーズの絵 | $0.05 | $0.30 |
| 3D | $0.40 | $2.40 |
| 骨入れ | $0.25 | $1.50 |
| 動きつけ（いままでは 待つ・走る・ジャンプ・飛びこみ・向きを変える） | $0.50 | $3.00 |
| 合計 | 約 $1.20 | 約 $7.20 |

- Phase 5 で、ジャンプ・飛びこみ・向きを変えるの3つは使わないと決めた。待つ・走るだけにすれば安くなるかもしれない（値段は dry-run で確かめる）
- 残高は 約 $41.9（Phase 5 のラケット $0.30 の前）。足りる
- 1回 $3 の上限は変えない。1体目（レックス）→ よければ 2体ずつ（$2.40）→ 2体 → 1体

## 子どもテストで確かめること
- 10人から迷わず選べるか（カードの字・アイコン・とくいの1行が読めるか）
- ひっさつのちがいがわかるか、どれも「かっこいい」か
- CPU のひっさつ（とくに きえる・ドライブ）が、ずるいと感じないか
- 人でないキャラのスイングが変に見えないか（ラケットがボールに当たって見えるか）

## 決めてほしいこと
1. 新しい6人の顔ぶれと名前は、このままでよいか（子どもの意見で変えるなら、ここで）
2. Tripo に 合計 約 $7〜9 使ってよいか（1回 $3 の上限は変えない。2体ずつ）
3. カードは「3つの星＋とくい1行」でよいか（5つの星を全部出すか）
4. キングは「3しょうで かいほう」、「ぜんぶ かいほう」は長押し、でよいか
5. 順番：Phase 5 → 10-A → 10-B → Phase 6 でよいか
