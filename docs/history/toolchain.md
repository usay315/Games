# 高品質化の道具：できること・作ったもの・決めてほしいこと（2026-12-05）

「外部ツール構成＋Phase 0〜3 のプロンプト」で見た目を上げる計画について、**作り始める前の準備と道具**をまとめた。ゲーム本体（`js/`・`index.html`・`models/`）は変えていない。

## 結論：できる。ただし3か所は変えた方がよい
1. **人が外部ツールを手で操作しなくてよい形にできる**
   - Poly Haven・Tripo・ElevenLabs は公式 API がある
   - 「取る → 作る → 軽くする → 検査する → 画面で確かめる」をコマンド1つで回す道具を作った（`tools/pipeline/`）
2. **変えた方がよい所**
   - **Suno → ElevenLabs Music**：Suno には公式 API がない。規約でもロボット（自動操作）を禁じている
   - **Mixamo → Tripo の骨入れ・動き（API）**：Mixamo も公式 API がない
   - **Blender・gltf.report → glTF-Transform（コマンド）**：同じ処理を自動で回せる
3. **元のプロンプトのままだと合わない所**
   - **ゲームの作りと合わない**
     - Vite 化は必須ではない
     - `public/` の置き場所は今のゲームと違う
     - three.js 0.160 では使えない機能がある
   - **重さの見積もりが合わない**：観客を数百人の 3D にすると、タブレットの上限を大きく超える
   - 直した Phase 0〜3 のプロンプト：`docs/prompts/`

## 道具ごとの評価
| 元のプロンプトの道具 | 自動化のしかた | 状態 | 要るもの |
|---|---|---|---|
| Claude Code + Vite | Vite は**後回しでよい**。今の「ビルドなし＋importmap＋GitHub Pages」で postprocessing・n8ao も動く（lookdev で確認） | 判断待ち | なし |
| Poly Haven（HDRI・PBR） | 公開 API（`polyhaven search/get`）。出典は自動で `assets/CREDITS.md` に | ✔ 取得ずみ（空2・質感3） | なし（CC0） |
| Tripo（モデル） | API v3（`tripo gen`）。二重にお金を使わないよう、送った仕事を記録する | ✔ 作った（キー待ち） | **API キー＋API 用のクレジット**（Studio の月額のクレジットとは別） |
| Tripo（Studio の画面） | ① 貼りつけ用シート（`tripo sheet`）② ブラウザ自動操作のレシピ（下書き） | △ レシピは Mac で記録が要る | Studio のログイン（Mac で1回） |
| Tripo Auto-Rig／Mixamo | Tripo API の骨入れ（Mixamo 形式）→ プリセットの動き（1回5つまで） | ✔ 作った（キー待ち） | 同上 |
| Blender／gltf.report | glTF-Transform で同じ処理（大きさ・足元・減らす・WebP・Draco・テカリ） | ✔ 動作確認ずみ | なし |
| pmndrs/postprocessing | three 0.160 では **postprocessing 6.36.7・n8ao 1.10.3** を使う（新しい版は three 0.168 以上が要る） | ✔ lookdev で確認 | iPad での fps 確認 |
| ElevenLabs（効果音） | API（`audio gen`）→ 無音を切る・音量をそろえる | ✔ 作った（キー待ち） | **API キー** |
| Suno（BGM） | **使わない**（API なし・規約で自動操作は禁止）→ ElevenLabs Music で作る | ✔ 作った（キー待ち） | 同上 |

## 作った道具
| 道具 | 場所 | 中身 |
|---|---|---|
| 素材パイプライン | `tools/pipeline/`（使い方：`tools/pipeline/README.md`） | `build`・`status`・`polyhaven`・`tripo`・`audio`・`glb`・`validate`・`budget`・`shots`・`serve`・`browser` |
| 素材の一覧表（マニフェスト） | `assets/pipeline.json` | 素材ごとの出どころ・プロンプト・高さ・数・決まり。絵柄をそろえる共通の一文もここ |
| 素材の決まり | `docs/ASSET_CONTRACT.md` | 大きさ・足元・向き・三角形・絵・骨の名前・動き・音量 |
| ライティング調整ページ | `tools/lookdev.html` | <ul><li>ゲームのコート・観客席をそのまま読みこみ、空（HDRI）・太陽・影・露出・色・AO・Bloom・SMAA をスライダーで調整</li><li>「HDRI の太陽に合わせる」ボタンあり</li><li>決めた値は JSON で保存 → Phase 1・3 の入力</li></ul> |
| モデル一覧 | `tools/model-sheet.html` | 1.75m の人と並べ、高さ・足元・三角形・大きさ・動きを表示（`?raw=1` で元データ） |
| 自動撮影 | `shots --preset game/lookdev/models` | <ul><li>ブラウザを自動で動かして撮る</li><li>描画の回数・三角形の数も数える（ゲームのコードは変えない）</li></ul> |
| ブラウザ自動操作 | `browser login/record/run` | <ul><li>API がないサービス用。ログインは1回だけ人がする</li><li>ダウンロードは `assets/_inbox/` に届き、そのまま軽量化・検査まで進む</li></ul> |
| テスト | `cd tools/pipeline && npm test` | 8件すべて通る（にせの Tripo API で、キャラの T ポーズ→3D→骨→動きの流れも） |

## 試して分かったこと
- **いまのゲームはすでに重め**
  - 描画 247回・三角形 22万（自動撮影の試合中）
  - iPad の目安の描画 180回を超えている
  - Phase 2 で物を増やす前に、木やフェンスをまとめて描く（InstancedMesh）余地がある
  - **Phase 2 のあと（2026-12-05）**：描画 165〜170回・三角形 約29万・エラー 0件（木・小物・観客・ユウを Tripo のモデルにした。くわしくは `docs/plan.md`）
  - **Phase 3 のあと（2026-12-05）**：物の描画は同じ（165〜170回）。ポストプロセスの画面全体の処理が、軽い +約15回・ふつう／高 +約40回。エラー 0件（くわしくは `docs/plan.md`）
  - **ガク・ハル・リンを Tripo のモデルにしたあと（2026-12-05）**：画質 高で描画 205〜226回 → 146〜150回、三角形 約29万 → 約27.6万、エラー 0件（手づくりのキャラは部品ごとに描いていた。くわしくは `docs/plan.md`）
- **観客の 3D 化は数が問題**
  - Tripo の観客を軽くすると、1体 732KB → 42KB、三角形 4,200 → 1,900、GPU の絵 21MB → 1.3MB になった
  - それでも 400人並べると 76万三角形で、上限 40万の約2倍
  - 選べる方法：①遠くは板（ビルボード）②1体 500 三角形の軽い版を作る③人数を減らす
- **1回目の Tripo の小物は使いにくい**
  - 審判台・ベンチ・照明塔などは色（テクスチャ）なしで、検査に落ちる
  - 仮置きとしては使えるが、作り直しが要る
- **元のプロンプトの不具合の原因は、コードで特定した**
  - スコアボードのちらつき（`js/stadium.js` 40〜43行）：文字の板が、うしろの箱の表面とまったく同じ位置にある
  - 看板の文字切れ（`js/scene.js` 184行）：1枚 205px の区画に、文字が約 240〜280px ある。となりの区画の背景で上書きされる
- **three.js 0.160 で使えない機能がある**
  - `scene.environmentIntensity`（r163 から）と `scene.environmentRotation`（r162 から）は使えない
  - 対策：材質ごとの `envMapIntensity` で代わりにし、太陽の向きを HDRI に合わせる（lookdev はこの形で作った）
- **テニスの動きは作れない**：Tripo の動きのプリセットに、フォア・バック・サーブ・スマッシュはない（idle・run・jump などはある）
- **この作業環境では fps が測れない**：GPU がないため。fps と見た目の最終判断はタブレットで

## 決めたこと
- **Tripo は API のクレジットを買って動かす**（2026-12-05）
  - Claude が `build --batch 1` から順に自動で作る。Studio のブラウザ自動操作のレシピは、予備として下書きのまま残す
  - API キーは作業環境に登録ずみ。つながることを確認した（残高 $0.00。**API の残高は USD で表示される**）
  - 使いすぎ防止：1回の実行の上限 $3（`tripo.maxSpendPerRun`）。残高の差で数え、こえる前に止まる
  - 料金の目安（第三者のまとめ。公式ページはこの作業環境から開けず、未確認）
    - 色つきのモデル1つ：約 20〜50 クレジット。骨入れ：約 25 クレジット。100 クレジット ≒ 1 ドル
    - 第1弾（6つ）で約 120〜300 クレジット（約 1〜3 ドル）。実際の量は `tripo spend` で分かる
  - **実際（2026-12-05）**：第1弾の6つ（木3種・審判台・ベンチ・照明塔）を作った
    - 1つ **$0.30**（v3.1・色つき・PBR・低ポリ）、合計 $1.80
    - 6つとも決まりの検査に通った。一覧の画像：`docs/img/tripo-batch1.png`
    - 1つあたり、作るのに約1分半。ダウンロード → 軽くする → 検査まで自動
  - **第2弾（2026-12-05）**：スコアボード・ボールかご。1つ $0.30、合計 $0.60。これで小物・木はすべて Tripo の色つきになった
    - 審判台・ベンチ・スコアボードは正面が +X を向いて出てきた。軽くするときに -90° 回して +Z にそろえた（`docs/img/tripo-front.png`）
  - **第3弾（2026-12-05）**：ユウ（骨・動きつき）。合計 **$1.20**
    - 流れ：前のデザイン画（`models/tripo_yu_design.png`）→ Tripo の API で T ポーズの絵（$0.05）→ 3D（$0.40）→ 骨入れ・Mixamo 形式（$0.25）→ 動き5つ（$0.50）
    - できたもの：`assets/models/chars/yu.glb`（1.3MB・三角形 14,000・骨 65本・動き idle/run/jump/dive/turn）。決まりの検査に通った
    - 見比べ：`docs/img/tripo-yu.png`（元の絵 → T ポーズの絵 → 3D）
    - これも +X 向きで出てきたので、骨ごと -90° 回した
    - 気をつけること：ジャケットが前の開いたゆったりした形のまま。動かしたときに服がくずれないか、タブレットで見る
    - テニスの動き（フォア・バック・サーブ・スマッシュ）は Tripo のプリセットにないので、まだない
  - 出典：[WaveSpeed のレビュー](https://wavespeed.ai/blog/3d-model-access/tripo-ai-review/)、[Tripo のクレジットの説明](https://www.tripo3d.ai/getting-started/zero-to-3d-getting-started-credits-pricing-guide)、[AWS Marketplace の掲載](https://aws.amazon.com/marketplace/pp/prodview-hwlbvx7vubh7c)

## 決めてほしいこと
1. （決定ずみ：Tripo は API。上の「決めたこと」）
2. **ElevenLabs の API キー**（効果音・BGM）
3. **クラウドで Claude に生成まで任せるか**
   - 任せる場合、作業環境で2つ許可する
     - 通信：`openapi.tripo3d.ai`・`api.elevenlabs.io`
     - 鍵の登録
   - Mac で動かすなら `.env.local` に書くだけ
4. （決定ずみ：観客は軽い版。1人 約500三角形を、いまの席の数（約125人）だけ並べる。Phase 2 で入れた）
5. **three.js の版上げの時期**：上げると環境光の強さ・回転が使える。ゲームの修正なので別の作業にする
6. **Vite に移すか**：おすすめは「今は移さない」。移すなら GitHub Actions でビルドして Pages に出す

## 進め方（案）
1. 上の「決めてほしいこと」を決める
2. 素材を作る：`build --dry-run` → `build`
   - 作った素材は `validate`・`budget`・`shots --preset models` で確かめる
3. 光と色を決める
   - `tools/lookdev.html` をタブレットで開き、いちばんきれいに見える値を JSON で保存する
   - その JSON を `assets/lookdev/default.json` に置く
4. Phase 0〜3：`docs/prompts/` のプロンプトで、1つずつゲームに入れる
   - それぞれの前後に `shots --preset game` で比べる
   - 子どもテストも続ける

## 出典
- Tripo
  - [Tripo の API（v3）](https://developers.tripo3d.com/en/docs)
  - 骨入れ：[rig](https://developers.tripo3d.com/en/docs/animations-rig)、[retarget](https://developers.tripo3d.com/en/docs/animations-retarget)
  - [公式 SDK](https://github.com/VAST-AI-Research/tripo-python-sdk)
  - クレジット：[How do credits work](https://www.tripo3d.ai/help/credit/how-do-credits-work)、[API の支払いのお知らせ](https://www.tripo3d.ai/blog/announcement-tripo-openapi-platform-payment-system)
  - [ゲーム向けのライセンス](https://www.tripo3d.ai/game-development/3d-assets-license-game-development)
- ElevenLabs
  - 効果音：[Sound Effects](https://elevenlabs.io/docs/capabilities/sound-effects)、[API](https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert)
  - 音楽：[Music](https://elevenlabs.io/docs/capabilities/music)、[API](https://elevenlabs.io/docs/api-reference/music/compose)、[Music の利用条件](https://elevenlabs.io/music-terms)
  - [料金](https://elevenlabs.io/pricing)
- Suno
  - [利用規約](https://suno.com/legal/terms)
  - [規約の条文の整理（第三者）](https://conductatlas.com/platform/suno/suno-terms-of-service/prohibition-on-data-mining-and-scraping/)
- Mixamo（公式 API はなく、有志のスクリプトだけ）
  - [Adobe のコミュニティ](https://community.adobe.com/t5/mixamo-discussions/is-there-a-way-to-download-mixamo-anims-via-an-api/td-p/11671791)
  - [有志のスクリプト](https://github.com/gnuton/mixamo_anims_downloader)
- Poly Haven：[API](https://polyhaven.com/our-api)、[ライセンス（CC0）](https://polyhaven.com/license)
- 以前の調査（いまのやり方の問題点）：`docs/pipeline-review.md`
