# フィーバー！ラリーカップ

子ども向けの3Dテニスゲーム。CPU を左右に振り、空いたコースへ打ち込んで点を取る。タブレット・スマホ・PC のブラウザで動く。

遊ぶ：https://usay315.github.io/Games/

## 操作

| | タッチ | キーボード |
|---|---|---|
| 走る | 画面の左側に指を置いて動かす | WASD か矢印キー |
| 打つ | 画面の右側をスワイプ。上でスピン、下でスライス。傾けた分だけ左右へ飛び、速いほど強い | J・K・L でスピン（左・まっすぐ・右）、M・,・. でスライス、U・I・O で強打 |
| ロブ、ドロップ | 右下のボタン | Q、E |
| サーブ | 右側をタップしてトスを上げ、いちばん上でスワイプ | スペースでトス、いちばん上で J・K・L |

黄色い輪が縮んで白い輪に重なったときに打つと「ジャスト」になり、★が1つたまる。★がいっぱいのときに CPU を左右に振ってコースが空くと、必殺ショットを打てる。

## 開発

ビルドは不要。Node 20 以上があれば、手元で開ける。

```bash
npm ci && npm --prefix tools/pipeline ci
```

```bash
npm start
```

変更はブランチを作り、プルリクエストで `main` に入れる。`main` に入ると、そのまま公開される。

## 資料

| 資料 | 中身 |
|---|---|
| [docs/architecture.md](docs/architecture.md) | コードの構成、起動の流れ、変えるときの注意。はじめに読む |
| [docs/game-spec.md](docs/game-spec.md) | 遊びの仕様 |
| [docs/plan.md](docs/plan.md) | いまの状態と、これからの作業 |
| [docs/code-style.md](docs/code-style.md) | コードとコメントの書き方 |
| [docs/ASSET_CONTRACT.md](docs/ASSET_CONTRACT.md) | 3D モデル・画像・音の決まり |
| [docs/vs-check.md](docs/vs-check.md) | 見た目の新機能を iPad で確かめる表 |
| [tools/README.md](tools/README.md) | 素材づくりと検査の道具 |
| [docs/history/](docs/history/) | 過去の作業記録と検討メモ |

`machitore/` には、別のゲーム「まちトレ！」（旅すごろく）が入っている。資料は [docs/machitore/](docs/machitore/) にある。

素材の出典は [assets/CREDITS.md](assets/CREDITS.md)。
