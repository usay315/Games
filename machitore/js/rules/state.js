// 対戦の状態（state）を作る。前の版の保存データに足りない項目も、ここで足す。
// state は JSON にできる値だけで作る。画面はこれをそのまま localStorage に保存し、読みこんで続きを遊ぶ。
// 項目名は保存データの一部なので変えられない。短い名前の意味は、下の typedef で説明する
import { CONFIG } from '../config.js';

// 番号の項目（店の持ち主、目的地のマスなど）で「なし」を表す値
export const NONE = -1;

// 最近出したクイズを覚えておく数。これより古いものは、また出てよい
const ASKED_LIMIT = 40;

/**
 * 対戦の状態。プレイヤーは players の添字、マスは board.nodes の添字、店は board.shops の添字で指す。
 * お金の単位は万円。
 *
 * @typedef {object} GameState
 * @property {number} v 保存データの形の版。createGame は、これがあれば保存データ、なければ始めるときの設定とみなす
 * @property {'japan' | 'world'} map 地図の id
 * @property {string[] | null} regions 一部の地方だけで遊ぶときの、地方の id。全体なら null
 * @property {number} seed 乱数の種（32ビット整数）。引くたびに変わるので、同じ state からは同じ続きになる
 * @property {GameOptions} opts 始めるときに選んだ設定
 * @property {PlayerState[]} players
 * @property {object[]} [custom] プレイヤーが作ったまち（じぶんのえき）。まちのデータと同じ形
 * @property {{ map: string, worth: number[] }} [leg] 日本に続けて世界を遊ぶときの、前の地図の id と各プレイヤーの総資産
 * @property {ShopState[]} shops 店の持ち主と段階。添字は board.shops と同じ
 * @property {number} turn 手番のプレイヤー
 * @property {number} month 1〜12
 * @property {number} year 1から始まる年目
 * @property {number} round 終わった月の数。0から始まり、全員の手番が済むたびに1増える
 * @property {Phase} phase いま待っている行動の種類
 * @property {number} goal 目的地のマス。決まる前は NONE
 * @property {number} goalFrom 目的地が決まったときの、最後に着いたプレイヤーからの歩数。賞金の計算に使う
 * @property {number} hints なぞなぞの目的地で、いま出ているヒントの数
 * @property {PestState} pest カラッポン
 * @property {Object<number, number>} drops マスに落ちているお金（マス → 金額）
 * @property {Pending | null} pend いまの phase の間だけ覚えておくこと
 * @property {string[]} asked 最近出したクイズの key。同じ問題が続かないようにする
 * @property {{ ranking: Ranking[], team: TeamResult | null } | null} over 終わったあとの結果
 * @property {number} dreamYears ゆめのタワーの値段を決めた年数。途中で長さを変えても、値段は変えない
 * @property {{ at: number, prev: number, left: number } | null} rb にじいろ列車。いまのマス、前にいたマス、残りの月
 * @property {Forecast | null} fc 天気予報。嵐が来るか、それるかすると null に戻る
 * @property {YearNews | null} news 今年のニュース
 * @property {string[]} newsUsed 出したニュースの id。全部出たら空に戻す
 * @property {number} lines 途中で開通した線路の数
 * @property {Object<string, number>} jan じゃんけんをした2人と、したときの round。キーは番号を小さい順に並べた文字（'02' など）
 * @property {{ ok: boolean[] } | null} cup クイズ大会の途中の、答えたプレイヤーの正誤
 */

/**
 * start：始まる前、roll：さいころかカプセル、move：行き先、shop：まちでの買い物、quiz：クイズ、
 * cup：クイズ大会、airport：空港の行き先、janken：じゃんけん、discard：持ちすぎたカプセルを捨てる、over：終わり
 *
 * @typedef {'start' | 'roll' | 'move' | 'shop' | 'quiz' | 'cup' | 'airport' | 'janken' | 'discard' | 'over'} Phase
 */

/**
 * state.pend の中身。phase ごとに形が違う。ここにない phase では使わない。
 *
 * @typedef {MovePending | ShopPending | QuizPending | CupPending | JankenPending} Pending
 */

/** @typedef {{ n: number }} MovePending move のとき。n は進める歩数 */

/**
 * shop のとき。この手番に、いまのまちでしたことを覚える。
 *
 * @typedef {object} ShopPending
 * @property {number[]} grown 育てた店。1つの店は、1回の手番に1段階しか育てられない
 * @property {number} bought カプセル屋で買った数
 * @property {string[]} [stock] カプセル屋に並んでいるカプセルの id。カプセル屋がなければ項目がない
 * @property {number[]} [new] 買った店。この手番の間は売れない
 * @property {number[]} [gone] 売った店
 */

/**
 * quiz のとき。q は問題（quiz.js の createQuiz の結果）、why はクイズのマス（tile）か、
 * カラッポンのいたずらを防ぐクイズ（pest）か。
 *
 * @typedef {{ q: object, why: 'tile' | 'pest' }} QuizPending
 */

/** @typedef {{ q: object, who: number }} CupPending cup のとき。q は問題、who はいま答えるプレイヤー */

/**
 * janken のとき。
 *
 * @typedef {object} JankenPending
 * @property {number} q 相手のプレイヤー
 * @property {boolean} exact ちょうどの歩数で着いたか。じゃんけんのあとに、止まる処理で使う
 * @property {number} [n] これまでに出した回数
 */

/**
 * @typedef {object} GameOptions
 * @property {number} years 遊ぶ長さ（年）
 * @property {'on' | 'mild' | 'off'} pest カラッポン。mild は、いちばん大きい姿に育たない
 * @property {boolean} tricks ほかのプレイヤーの邪魔をするカプセルを出すか
 * @property {boolean} riddle 目的地をなぞなぞで出すか
 * @property {boolean} cheer 下の順位のプレイヤーへの応援を出すか
 * @property {'all' | number} feat 初めから出す遊びの数（CONFIG.features の先頭から）。all なら全部
 * @property {number} coop みんなで協力する遊びの難しさ（1〜3）。0 なら競争
 * @property {'near' | 'normal' | 'far'} far 目的地までの遠さ
 * @property {boolean} party じゃんけん、クイズ大会、ふしぎな石を出すか
 * @property {1 | 2} map 盤の版。1 は、まちを足す前の盤で始めた保存データ
 * @property {boolean} [duel] けっせん。店を持って始まる1年の対戦
 */

/**
 * @typedef {object} PlayerState
 * @property {number} i 自分の番号（players の添字）
 * @property {string} char キャラの id
 * @property {string} name
 * @property {boolean} human false なら CPU
 * @property {'easy' | 'normal' | 'hard'} level CPU の強さ
 * @property {1 | 2 | 3} quizLv クイズの難しさ
 * @property {string[]} weak 前に間違えたクイズの key。出やすくする
 * @property {string} [skin] 汽車の色の id
 * @property {1 | 2} [plus] ハンデ。はじめのお金とカプセルが増える
 * @property {{ money: number, items: string[] }} [carry] 前の地図から持ってきたお金とカプセル
 * @property {number} money 持ち金。負の数にもなる
 * @property {number} at いまいるマス
 * @property {string[]} items 持っているカプセルの id
 * @property {PlayerEffects} fx かかっている効果
 * @property {Object<string, number>} visited 止まった回数（まちの id → 回数）
 * @property {number} arrived 目的地に着いた回数
 * @property {number} quizOk クイズに正解した数
 * @property {number} quizNg クイズに間違えた数
 * @property {number[]} history 総資産の移り変わり。はじめと、決算ごとの値
 * @property {string[]} friends なかまになった人物や生きものの、まちの id
 * @property {Object<string, number>} local ご当地の出来事が起きた年（県・国の id → year）
 * @property {number} bank ちょきんばこに入れたお金。決算で増えて戻る
 * @property {PlayerCounts} n 遊びの記録に使う回数
 * @property {number} bag 持てるカプセルの数
 * @property {string | null} rock ふしぎな石を届けるまちの id。石を持っていなければ null
 * @property {Object<string, 1>} areas 通った県・国の id
 * @property {number} km 進んだ距離（km）
 * @property {Mission | null} ms よりみちミッション
 * @property {string} [msLast] 前のミッションの種類。続けて同じものを出さない
 * @property {string[]} trail 通ったまちの id の順。前のまちから飛んできたときは、頭に ~ を付ける
 * @property {1} [air] 飛んで着いたばかり。次に通ったまちを trail に ~ 付きで書いて消す
 * @property {string[]} won 着いた目的地の、まちの id
 * @property {string[]} why 聞いた店の話の key。この中からクイズが出る
 * @property {number} [helped] dice の力を持つなかまが、最後に助けた round
 * @property {number} [hf] 目的地が決まったときの、目的地までの歩数
 * @property {0 | 1} [half] この目的地で、半分こえた賞をもらったか
 */

/**
 * プレイヤーにかかっている効果。かかっていないものは項目がない。
 *
 * @typedef {object} PlayerEffects
 * @property {number} [dice] 次に振るさいころに足す個数
 * @property {number} [slow] さいころの合計が半分になる、残りの回数
 * @property {1} [again] 手番が終わったら、もう一度自分の手番になる
 * @property {number} [pass] とっきゅうパス（さいころが2個になる）の残りの手番
 * @property {number} [cat] まねきねこ（青のマスのお金が増える）の残りの手番
 * @property {number} [nori] ノリノリの残りの手番
 * @property {number} [tired] カラッポンを防いだなかまが休む、残りの手番
 * @property {1} [sale] 次に買う店が半額
 * @property {number} [deal] 2割引きで買える残りの店の数
 * @property {1} [study] 次に正解したクイズの賞金が増える
 * @property {number} [seed] まほうのたねが咲くまでの月
 */

/**
 * 遊びの記録に使う回数。
 *
 * @typedef {object} PlayerCounts
 * @property {number} rb にじいろ列車に追いついた
 * @property {number} trio 三大めぐりをそろえた
 * @property {number} local ご当地の出来事が起きた
 * @property {number} safe 嵐から店を守った
 * @property {number} shop カプセル屋で買った
 * @property {number} drop 落ちているお金を拾った
 * @property {number} star まちのスターになった
 * @property {number} ms ミッションをやりとげた
 * @property {number} jan じゃんけんに勝った
 * @property {number} rock ふしぎな石を届けた
 */

/**
 * @typedef {object} ShopState
 * @property {number} o 持ち主のプレイヤー。売れていなければ NONE
 * @property {number} l 段階（1〜3）。売れていなければ 0
 * @property {1} [z] 嵐で壊れて直しているところ。次の月のはじめに消える。もうけは変わらない
 */

/**
 * @typedef {object} PestState
 * @property {number} on くっついているプレイヤー。いなければ NONE
 * @property {number} age いたずらを防げなかった回数。大きさが決まる
 * @property {number} belly 食べたお金の合計。目的地に着いたときなどに、マスに散らばる
 * @property {number} sleep 眠っている残りの手番
 * @property {number} from 移した前のプレイヤー。いなければ NONE
 * @property {number} guard from へ移し返せない、残りの手番（全員の手番を数える）
 */

/**
 * @typedef {object} Mission
 * @property {string} k 種類。trip.js の MISSIONS のキー
 * @property {number} n できた数
 * @property {number} t 目標の数
 * @property {number} since もらったときの round
 * @property {string[]} [got] areas：通った県・国の id
 * @property {string} [cat] buy：買う店の種類
 * @property {'E' | 'W' | 'N' | 'S'} [w] dir：向かう方角
 * @property {string} [from] dir：もとになるまちの id
 * @property {number} [lon] dir：もとになるまちの経度
 * @property {number} [lat] dir：もとになるまちの緯度
 */

/**
 * @typedef {object} Forecast
 * @property {'typhoon' | 'rain' | 'snow'} kind
 * @property {string} region 来る地方の id
 * @property {number} m 来る月
 * @property {number} odds 10回のうち何回来るか
 * @property {number[]} safe 備えたプレイヤー
 */

/**
 * @typedef {object} YearNews
 * @property {string} id 種類。news.js の NEWS_IDS
 * @property {number[]} got 博覧会の会場に着いて、賞金をもらったプレイヤー
 * @property {string} [cat] boom：もうけが増える店の種類
 * @property {string} [town] expo：会場のまちの id
 */

/** @typedef {{ p: number, worth: number, money: number, shops: number }} Ranking 1人分の順位の行。shops は店の数 */
/** @typedef {{ target: number, sum: number, ok: boolean }} TeamResult 協力する遊びの目標、全員の総資産の合計、届いたか */

function createPlayer(player, playerIndex, options) {
  return {
    i: playerIndex,
    char: player.char,
    name: player.name,
    human: !!player.human,
    level: player.level || 'normal',
    quizLv: player.quizLv || 2,
    weak: player.weak || [],
    ...(player.skin ? { skin: player.skin } : {}),
    ...(player.plus ? { plus: player.plus } : {}),
    money: 0,
    at: 0,
    items: [],
    fx: {},
    visited: {},
    arrived: 0,
    quizOk: 0,
    quizNg: 0,
    history: [],
    ...(options.carry ? { carry: options.carry[playerIndex] } : {}),
  };
}

// 始めるときの設定 options から、対戦の状態を作る。
// options には GameOptions の項目と、players、seed、regions、custom、leg、carry を渡せる。必須なのは players だけ
export function createState(mapData, options) {
  return {
    v: 1,
    map: mapData.id,
    regions: options.regions || null,
    seed: (options.seed ?? Date.now()) | 0, // 32ビット整数に丸める
    opts: {
      years: options.years ?? 3,
      pest: options.pest ?? 'on',
      tricks: (options.tricks ?? true) && !options.coop,
      riddle: !!options.riddle,
      cheer: options.cheer ?? true,
      feat: options.feat ?? 'all',
      coop: options.coop || 0,
      far: options.far || 'normal',
      party: options.party ?? true,
      map: options.map || 2,
      ...(options.duel ? { duel: true } : {}),
    },
    players: options.players.map((player, playerIndex) => createPlayer(player, playerIndex, options)),
    ...(options.custom?.length ? { custom: options.custom } : {}),
    ...(options.leg ? { leg: options.leg } : {}),
    shops: [],
    turn: 0,
    month: CONFIG.start.month,
    year: 1,
    round: 0,
    phase: 'start',
    goal: NONE,
    hints: 0,
    goalFrom: 0,
    pest: { on: NONE, age: 0, belly: 0, sleep: 0, from: NONE, guard: 0 },
    drops: {},
    pend: null,
    asked: [],
    over: null,
  };
}

const COUNT_KEYS = ['rb', 'trio', 'local', 'safe', 'shop', 'drop', 'star', 'ms', 'jan', 'rock'];

// 足りない項目を初めの値で埋める。createState が作った直後の状態と、前の版の保存データの両方に使う。
// opts.far と opts.map は、createState の初めの値に合わせてはいけない。
// 盤のマスの番号が変わり、保存してある位置や店がずれてしまう
export function fillMissingState(state) {
  state.opts.feat ??= 0;
  state.opts.coop ??= 0;
  state.opts.far ??= 'near';
  state.rb ??= null;
  state.fc ??= null;
  state.news ??= null;
  state.newsUsed ??= [];
  state.lines ??= 0;
  state.jan ??= {};
  state.cup ??= null;
  state.opts.party ??= true;
  state.opts.map ??= 1;
  for (const player of state.players) {
    player.friends ??= [];
    player.local ??= {};
    player.bank ??= 0;
    player.n ??= {};
    for (const key of COUNT_KEYS) player.n[key] ??= 0;
    player.bag ??= CONFIG.bag;
    player.rock ??= null;
    player.areas ??= {};
    player.km ??= 0;
    player.ms ??= null;
    player.trail ??= [];
    player.won ??= [];
    player.why ??= [];
  }
  state.dreamYears ??= state.opts.years;
}

// 効果の残りの回数を1減らす。0 になったら項目を消して true を返す
export function countDown(target, key) {
  if (!target[key]) return false;
  target[key]--;
  if (target[key] > 0) return false;
  delete target[key];
  return true;
}

// 出したクイズを覚える
export function rememberQuiz(state, quiz) {
  state.asked.push(quiz.key);
  if (state.asked.length > ASKED_LIMIT) state.asked.shift();
}
