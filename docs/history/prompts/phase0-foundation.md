# Phase 0：読みこみの土台（ビルドなしのまま）

```
テニスゲームに、外の素材（HDRI・PBR テクスチャ・Tripo の GLB・音）をまとめて読みこむ土台を作ってください。見た目はまだ変えません。

【前提】
- ビルドなし・importmap（three@0.160.0）・GitHub Pages のまま。Vite・public/・src/ への引っ越しはしない
- 素材の置き場所：assets/hdri/・assets/tex/pbr/<名前>/・assets/models/<種類>/・assets/audio/（音は audio gen のあとにできる。一覧は assets/pipeline.json）
- 素材の決まり：docs/ASSET_CONTRACT.md（GLB は Draco 圧縮・足元 y=0・実寸・+Z が正面）

【作るもの】
1. js/assets.js（素材の読みこみ係）
   - THREE.LoadingManager を1つ持ち、GLTFLoader（DRACOLoader つき。デコーダーは https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/）・RGBELoader・TextureLoader・音（fetch → decodeAudioData）を同じ進み具合で数える
   - loadModel(id) は assets/pipeline.json の id から out のファイルを読む。同じファイルは1回だけ読む（キャッシュ）
   - ファイルがない（まだ作っていない）ときは null を返し、ゲームは今の形のまま動く（エラーで止めない）
2. ローディング画面
   - タイトル画面の上に、進み具合のバー（％）を出す。読みこみが終わったら消す
   - 子ども向けのやさしい文言にする
3. まだどこからも使わなくてよい。Phase 1〜3 でここを使う

【確かめること】
- 変える前と後で node tools/pipeline/cli.mjs shots --preset game を撮り、見た目・描画の回数が変わっていないこと、ページのエラーが0件であることを報告する
- 素材がない状態（assets/models を空にしたとき）でもゲームが始められること
```
