# まちトレ！の データの 型（japan.js・world.js）

- **まちを 足す ときは** `more-japan.js`・`more-world.js` に 書く（中身の 型は 下と 同じ）。`japan.js`・`world.js` が さいごに 合わせて 1つの マップに する
- 足した まちには `add: 2` が つく。前の 版の セーブ（`map` が ない もの）は、`add` の ない まちと `links1` だけの 盤で つづきが できる。まちを 消したり 並べかえたり しない
- `spots`：`{ onsen: ['まちの id', …], airport: [ … ] }`。その まちの となりに 温泉・空港の マスが できる（`js/spots.js`）。本当に 温泉・空港が ある まちだけ。出典は `docs/machitore/data-check.md`

ゲームの マップは、この 型の データ 1つで できる。駅・線路・お店・豆知識・クイズは、ぜんぶ ここから 作られる。
直したら `node tools/machitore/check-data.mjs` で 確かめる（つながり・漢字・はんい・なまえの もれ）。

```js
export default {
  id: 'japan', name: '日本',
  regions: [ { id: 'tohoku', name: '{東北|とうほく}', color: '#7fc8f8' }, … ],
  areas: [   // 日本＝都道府県、世界＝国
    { id: 'aomori', geo: 2, region: 'tohoku', name: '青森県', kana: 'あおもりけん', capital: '青森市', capitalKana: 'あおもりし',
      famous: [ { icon: '🍎', name: 'りんご', top: true, src: '農林水産省 作況調査 2024年産' }, { icon: '🐟', name: 'まぐろ' } ] },
    // 世界の 国は、さらに iso2: 'fr'（国旗）・continent: 'europe'・hello: { text: 'ボンジュール', lang: 'フランス語' }
  ],
  towns: [
    { id: 'aomori', area: 'aomori', name: '青森', kana: 'あおもり', lon: 140.74, lat: 40.82,
      fact: '{夏|なつ}の ねぶた{祭|まつ}りでは、大きな 紙の 人形が 夜の まちを ねり歩く。',
      hint: 'りんごが 日本一 たくさん とれる 県の まち',
      fest: { m: 8, name: 'ねぶた{祭|まつ}り' },              // あれば（毎年の 月が はっきりしている もの）
      shops: [ ['🍎', 'りんご{園|えん}', 'farm', 2, [10, 11]], ['🐟', 'ほたて{漁|りょう}', 'fish', 3], ['🏛️', '…', 'sight', 3] ] },
  ],
  // 専用の 3D が ある ランドマーク（なくても よい）
  landmarks: [ { town: 'himeji', name: '{姫路城|ひめじじょう}', off: [3.61, 3.61], on: 'land', shop: 0, fact: '…' } ],
  // 土地の 出来事・なかま・三大めぐり・ゆめの タワー（local-japan.js・local-world.js に 分けて ある。なくても 動く）
  events: [ { area: 'akita', icon: '👹', name: 'なまはげが 来た', text: '…', do: 'guard', m: [12] } ],
  friends: [ { town: 'abashiri', icon: '🐚', name: 'クリオネ', kind: 'animal', pw: 'weather', text: '…' } ],
  trios: [ { id: 'sankei', icon: '🌊', name: '日本{三景|さんけい}', towns: ['sendai', 'maizuru', 'hiroshima'], spots: ['{松島|まつしま}', …], text: '…' } ],
  dream: { town: 'nagano', icon: '🗼', name: 'ゆめの タワー' },
  whys: [ ['sapporo', '{牛|うし}の {牧場|ぼくじょう}', 'weather', '文（70字まで）', '正しい わけ', 'ちがう わけ', 'ちがう わけ'] ],  // お店の「なぜ ここ？」。why-east.js・why-west.js・why-world.js
  links: [ ['aomori', 'hachinohe'], ['aomori', 'hakodate', 'ship'], ['tokyo', 'naha', 'air'] ],  // 3つめを 書かないと 線路（rail）。4つめ [[経度, 緯度], …] は 通り道（船が 陸を よける など）
};
```

## 決まり
- `landmarks`：1つの まちに 1つまで。形は `js/landmarks3d.js` の `LANDMARK_GEO[まちの id]`、写真は `img/lm_<まちの id>.webp`（`node tools/machitore/assets.mjs landmarks` で 作る）
  - `off` は まちの マスから どれだけ ずらすか `[東, 北]`。長さは 3.8〜7。近くの マス・線路・名札に 重ならない ところを えらび、画面で 確かめる
  - `size`（なくても よい）：大きさの 倍率。まちが こみあって いる ところは `.78` くらいに する
  - 線路・マスと 重ならない ことは テスト（`test/wide.test.mjs`）で 確かめる。まちや 線路を 足したら、もう一度 見る
  - `on`：`land`（陸の 高さ）か `sea`（海の 高さ）。海に はみ出す ときは、形の ほうに 台を つける
  - `shop`：この ランドマークと つながる お店の 番号（0から）。買うと、足もとの 輪が 持ち主の 色に なる
  - `fact` は まちの `fact` と ちがう 話に する。出典を `docs/machitore/data-check.md` に 書く
- `events`（ごとうち）：1つの 県・国に 1つまで。日本は 47 ぜんぶに ある。`do` は `money`・`capsule`・`dice`・`sale`・`guard`、`m` は 旬の 月（あれば。その 月は 2倍）。`name` 14字・`text` 70字まで
- `friends`（なかま）：お店が 3つ いじょう ある まちに 1つまで。`kind` は `animal`・`master`（名人）・`person`（歴史の 人）、`pw` は 店の 種類（farm・fish・food・make・sight・tech）か `dice`・`guard`・`gift`・`quiz`・`goal`・`weather`
- `trios`（三大めぐり）：`towns` と `spots` を 3つずつ。だれが 決めたか 分からない ものは、文に そう 書く
- `whys`（なぜ ここ？）：`[まちの id, お店の 名前（towns の 字と 同じ）, わけの 種類, 文, 正しい わけ, ちがう わけ, ちがう わけ]`。種類は `weather`（天気）・`water`（水）・`sea`（海）・`land`（山と 土）・`people`（人の ちえ）・`history`（れきし）。文 70字・わけ 16字まで（ふりがなは 数えない）。「なぜ この まちに あるのか」を 言える ものだけ。ちがう わけは、ほかの まちなら 正しいかも しれない くらいに する（ふざけた ものに しない）。出典は `docs/machitore/research/why-*.md`。お店の 名前を 変えたら、ここも 変える（`check-data` が 見つける）
- どれも 出典を `docs/machitore/research/local-*.md` に 1行 書く（出典の ない ものは 入れない）
- `icon` は 絵文字 1つ（iPad で 出る もの。国旗の 絵文字は 使わない）
- お店 = `[絵文字, 名前, 種類, 大きさ, 旬の月（あれば）]`
  - 種類：`farm`（田畑・果物・牛など）・`fish`（漁・海産物）・`food`（食べもの屋・おかし）・`make`（工場・工芸）・`sight`（観光・スポーツ・文化）・`tech`（科学・宇宙・乗りもの）
  - 大きさ 1〜6：1 屋台・小さな店 ／ 2 店・畑 ／ 3 大きな店・牧場 ／ 4 工場・旅館・水族館 ／ 5 大工場・遊園地・空港 ／ 6 その国を代表する大きな産業（日本で 8つくらいまで）。小さい まちは 1〜3、大きい まちは 3〜6 が 中心。値段と もうけは `js/config.js` が 大きさから 決める
  - 旬：farm・fish の ほとんどに 書く（1〜12 の 月。1〜4こ）。よくある しゅうかくの 時期。世界は 南半球の 季節に 気をつける
- 文字：**1・2年生の 漢字だけ そのまま** 使える。それ以外の 漢字は `{漢字|かな}` で ふりがなを つける。ことばの 間を 空ける（わかち書き）。カタカナの 国名は そのまま
  - `areas.name`・`towns.name`・`capital` は 正式な 漢字（かなは `kana`・`capitalKana`）。ここは ふりがなの 印を つけない
- `fact` は 60字までの 1文か 2文。子どもが「へえ！」と 言う、いまも 正しい 事実。まちの 名前を 入れてよい
- `hint` は 32字まで。まちの 名前・県名（国名）を 入れない。なぞなぞの 目的地に 使う。答えが 1つに しぼれるもの
- 会社名・商標・ブランド名（例：ブランド牛や 登録された 作物の 名前、店の 名前、キャラクター）は 使わない。一般の 言い方に する（「メロン{畑|ばたけ}」「{牛|うし}の ステーキ{屋|や}」）
- 「日本一」「世界一」は、公的な 統計や 広く 知られた 事実で 言える ときだけ。`famous.top: true` は 生産量などの 1位が 確かな ものだけ（`src` に 根拠を 書く）
- 国や 人を からかう・きめつける 書き方を しない。戦争・領土の 争い・宗教の 対立には ふれない
