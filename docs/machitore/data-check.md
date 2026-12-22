# まちトレ！ データの確認状況（2026-12-22）

子どもが読む地理の文なので、どこまで確かめたかを残す。直したら、ここも直す。

## 確かさの段階
| 段階 | 中身 |
|---|---|
| 形の検査ずみ | `node tools/machitore/check-data.mjs`：つながり・ふりがな・旬・国旗や地図との対応・重なり |
| 検索で確認ずみ | 下の表。Web 検索の要約と引用で確かめた（元のページの本文は開けていない） |
| 集計サイトの値 | 日本の「日本一」46品目（29県）。公的な統計の原本とは、まだ照らしていない |
| **未確認** | 世界の項目のほとんど（1位・あいさつ・まちの話）、祭りの月の全部、旬の月の一部 |

## 検索で確認ずみ
| 項目 | 出典 |
|---|---|
| 高松：うどんに使うお金が全国1位 | [香川県](https://www.pref.kagawa.lg.jp/tokei/sogo/udonken/0004.html) |
| お茶：いまの1位は鹿児島 | [農林水産省 九州農政局](https://www.maff.go.jp/kyusyu/miyazaki/attach/pdf/2026_bunseki-20.pdf) |
| 真珠：1位は長崎 | [水産庁](https://www.jfa.maff.go.jp/j/saibai/attach/pdf/shinju-65.pdf)（号は推定） |
| のり：令和7年度は佐賀1位・兵庫2位 | [兵庫県](https://web.pref.hyogo.lg.jp/nk16/press/20260508.html) |
| 福岡の屋台 101けん | [福岡市](https://www.city.fukuoka.lg.jp/keizai/yatai/shisei/documents/260423_siryo2.pdf)（推定） |
| 丸亀のうちわ 約9割 | [国土交通省](https://www.mlit.go.jp/tagengo-db/H30-01114.html) |
| 愛知のうずら卵 約7割 | [愛知県](https://www.pref.aichi.jp/soshiki/chikusan/uzuraouen.html) |
| 浜松のピアノ | [静岡県](https://www.pref.shizuoka.jp/kensei/information/myshizuoka/1002260/1040946/1011310.html) |
| 倉敷のジーンズ | [nippon.com](https://www.nippon.com/ja/japan-topics/g02518/) |
| 千葉のモノレール 15.2km・世界最長 | [千葉市](https://www.city.chiba.jp/keizainosei/keizai/promotion/sekaiichi.html) |
| 気仙沼のサメ | [MATCHA](https://matcha-jp.com/jp/10271) |
| 別府の温泉の量 | [大分県](https://www.pref.oita.jp/uploaded/attachment/1023300.pdf)（推定） |
| 石垣から見える星座 88のうち84 | [まっぷる](https://www.mapple.net/article/326586/) |
| インドネシアの首都はジャカルタのまま | [The Jakarta Post](https://www.thejakartapost.com/indonesia/2026/05/15/court-ruling-raises-further-questions-over-nusantaras-future.html) |

## 人が見てほしいところ（大事な順）
1. **世界のあいさつとまちの話**：`machitore/data/world.js`。その国にくわしい人か、外務省・大使館の子ども向けページで。
2. **日本の「日本一」46品目**：農林水産省の作物統計・漁業統計で。年によって変わる。鳥取のらっきょう・福岡のたけのこは2023年の値で少し古い。
3. **祭りの月**：旧暦や日程の変更でずれるものがある。
4. 近くの市町村のものを、その駅の話にしているもの：那覇の水族館、岸和田の空港、豊岡の温泉旅館、山口の鍾乳洞。

## 決めたこと
- 店はすべて業種の名前（「うなぎ屋」「水族館」）。実在の会社・商品・産地ブランドの名前は出さない。
- 「1位」は年で変わるので、画面の「おうちの方へ」に、年によって変わると書いた。店の値段は遊び用の数字で、実際の値段ではないことも書いた。
- 地図の国の境目は、Natural Earth（パブリックドメイン）を元に、北方領土を日本側にそろえた（日本の学校の地図と同じ）。世界の地図でもそろっているかは、人が目で確かめてほしい。
- 国旗は flag-icons（MIT）。対象は60か国で、`world.js` の `iso2` が一覧。
- 京都と大津のように近すぎるまちは、画面の上でだけ少し離して置く。クイズの答えと道のりは、本当の場所で計算する。
