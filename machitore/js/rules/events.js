// 出来事（event）：ルールの計算から、画面、テスト、道具に「何が起きたか」を知らせるもの。
//
// engine.js の apply が、1つの行動で起きた出来事を、起きた順の配列で返す。画面（js/play/）はそれを順に見せる。
// どれも { type, … } の形で、項目は下の一覧のとおり。項目名は画面とテストが使うので、変えるときは全部を直す。
//
// 項目名の決まり
//   p        プレイヤー（state.players の番号）
//   town     まちの id
//   node     マス（board.nodes の番号）。spots はその配列
//   shop     店（board.shops の番号）。shops はその配列
//   item     カプセルの id
//   d        お金の増減（万円）。price は払ったか受けとった額で、いつも 0 以上
//   rows     プレイヤーごとの結果の配列。対象のプレイヤーだけが入る
//   ?        ないことがある項目
//
// ---------- 対戦と手番 ----------
//   start      town, money（はじめのお金）, each（プレイヤーごとの持ち金）
//   duel       rows［{ p, shops, v（店の値段の合計） }］       けっせんで初めの店を配った
//   turn       p                                            手番が始まった
//   again      p                                            もう一回チケットで、同じプレイヤーの手番が続く
//   month      month, year, hints（ヒントの数）, known（目的地の場所が分かるか）
//   settle     year, rows［{ p, income, best（いちばんもうかる店。なければ -1）, lead（リーダーになった地方の配列）,
//              leadMoney, debt（借金の利子。0 以下）, bank?（ちょきんばこでふえた分） }］
//   rank       year, ranking, history（プレイヤーごとの総資産の移り変わり）, last（最後の年か）, team
//   over       ranking, team                                ranking と team の形は state.js の Ranking と TeamResult
//
// ---------- お金 ----------
//   money      p, d, why（理由）, left（動いたあとの持ち金）と、why ごとの項目
//     マス         plus（＋ cat：まねきねこの効果中か）, minus, drop（＋ node：拾ったマス）, happen, lost, airport, fest
//     目的地       goal, close, half
//     店           buy, grow, sellshop, prep, store（カプセル屋での売り買い）
//     クイズ       quizOk, quizNg（どちらも ＋ x：賞金の倍率）, cup
//     カラッポン   pest, pestGift
//     カプセル     item, cake, bank, seed, lucky
//     月と年       harvest, cheer, catday, storm, omikuji, income, leader, debt
//     遊び         trio, expo, local, rainbow, mission, areas, jan, rock, give
//
// ---------- 移動とマス ----------
//   roll       p, dice（目の配列）, n（進む数）, slow（半分になったか）, twin（ラッキーさいころで同じ目か）,
//              plus（ノリノリや石による増減）
//   move       p, from, path（通るマスの配列。最後が止まるマス）
//   fly        p, from, to, how（balloon, airport, heli, air, jump）
//   land       p, kind（マスの種類）, node                    まち以外のマスに止まった
//   town       p, town, first（初めて止まったか）
//   happen     p, id（出来事の種類）, to?（balloon の行き先）, shop?（tv の店）, spots?（lost でちらばったマス）
//   onsen      p, town, pest（カラッポンが眠ったか）
//   noriguard  p                                            ノリノリで、赤のマスのお金がへらなかった
//   newarea    p, area, node, n（通った県・国の数）
//   areas      p, n                                         県・国のスタンプが決まった数になった
//
// ---------- 目的地 ----------
//   goal       node, dist（歩数）, riddle（なぞなぞで出すか）, known（場所が分かるか）
//   arrive     p, node, exact（ちょうどの歩数か）, left（出ていなかったヒントの数）, bonus［exact, riddle, friend］
//   close      rows［{ p, left（目的地までの歩数）, d }］       おしい！賞
//   half       p, left, from（目的地が決まったときの歩数）    半分こえた賞
//
// ---------- 店 ----------
//   buy        p, shop, price, sale（割り引かれたか）
//   grow       p, shop, level, price（リニューアル券なら 0）
//   soldshop   p, shop, price
//   star       p, town                                      まちのスターになった
//   dream      p, shop                                      ゆめのタワーを建てた
//   friend     p, town                                      なかまになった
//   help       p, town, pw（dice, gift）                     なかまが助けた
//
// ---------- カプセル ----------
//   capsule    p, item, why, lucky（最下位なので良いものが出やすかったか）
//     why：tile, news, happen, expo, local, rainbow, omikuji, cheer, mission, areas, friend, mirror
//   discard    p, item, auto?（持ちすぎて自動で手放したか）
//   item       p, item, target, value, shop                  使った。target から後ろは、行動に付いていた値のまま
//   bought     p, item, price, left（買ったあとの持ち金）      カプセル屋で買った
//   sold       p, item, price                               カプセル屋で売った
//   bag        p, size, price                               大きなバッグを買った
//   sleep      p                                            おやつでカラッポンが眠った
//   snail      p, target
//   swap       p, target
//   bell       p, target, from, to                          target のプレイヤーが、from から to のマスに移った
//   trade      p, target, got, give（渡したカプセル。なければ null）
//   bank       p, v（ちょきんばこに入れた額）
//   flag       p, shop
//   bloom      p                                            まほうのたねが咲いた
//
// ---------- カラッポン ----------
//   form は大きさ：chibi, normal, giga
//   pest       p, why（いつも far）, form                     いちばん遠いプレイヤーにくっついた
//   touch      from, to, form, by?（おひっこしほうきなら bye） うつった
//   chase      p, with                                      協力する遊びで、2人が出会って眠らせた
//   mischief   p, act, form, item?（食べたカプセル）, d?（食べたお金。0 より大きい）
//     act：eat, gobble（お金とカプセル）, item, slow, nap, gift, empty（食べるお金がない）, sleep（眠っている）
//   shield     p, by（quiz, friend, charm）, form, town?（防いだなかまのまち）
//   evolve     p, form, tired?（疲れて戻ったか）, soap?（せっけんで戻ったか）
//   burst      why（goal, tired）, total, spots               食べたお金がマスにちらばった
//
// ---------- クイズと勝負 ----------
//   quiz       p, why（tile, pest）
//   answer     p, ok, choice, q（問題。quiz.js の createQuiz の結果）, why
//   cup        act と、act ごとの項目
//     open：year ／ answer：p, ok, choice, q ／ end：rows［{ p, ok, d }］, all（全員が正解したか）
//   janken     p, q（相手）, a（p の手）, b（q の手）, win（勝ったプレイヤー。あいこなら -1）, n（何回目か）, end（決着したか）
//   nori       p                                            ノリノリになった
//   rock       p, town                                      ふしぎな石を運ぶまちが決まった
//   treasure   p, town                                      石を届けた
//   mission    p, m（state.js の Mission の写し）
//   msdone     p, m, last（最下位で、賞金がふえたか）
//
// ---------- まちに止まったときの出来事 ----------
//   fest       p, town                                      お祭り
//   trio       p, id（三大めぐりの id）, n（止まった数）, town
//   expo       p, town                                      博覧会の会場に着いた
//   local      p, area, town, hot（旬の月か）                 ご当地の出来事
//
// ---------- 月のはじめの出来事 ----------
//   harvest    month, rows［{ p, total, shops }］             しゅうかく
//   cheer      rows［{ p, d }］, last（最下位のプレイヤー）    応援
//   news       id, got, cat?（ブームの店の種類）, town?（博覧会の会場）, year
//   stars      spots                                        お金が降った
//   rainbow    act と、act ごとの項目
//     come：at ／ move：from, path ／ catch：p, last（最下位か） ／ bye：from
//   catday     cat, month, rows［{ p, shops, d }］            種類ごとの店のもうけ
//   warn       kind, region, m（来る月）, odds, safe          天気予報
//   prep       p, price, region                             備えた
//   storm      kind, region, hit（来たか）, odds, safe（備えたプレイヤーの配列）,
//              rows［{ p, by（守ったもの：prep, friend, roof。守れなければ null）, d, n（地方の店の数） }］
//   line       k（何本目か。0から）, a, b（つながったまち）, kind（rail, air）
//   omikuji    rows［{ p, k（FORTUNES の番号）, d }］
//   give       p, target, v                                 協力する遊びで、お金を渡した

export function createEventLog() {
  let events = [];
  return {
    // 新しい配列に切りかえて、それを返す。このあとの emit は、返した配列に足される
    begin() {
      events = [];
      return events;
    },
    emit(type, detail = {}) {
      events.push({ type, ...detail });
    },
  };
}
