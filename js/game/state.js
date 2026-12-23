// 試合の状態。ほかのモジュールは、ここの G・play・flow・ball を読み書きする
import { CONFIG } from '../config.js';
import { readText } from '../storage.js';
import { createBallState } from '../ball.js';

const PLAYER = CONFIG.player;

// 1試合のあいだの状態。時間の単位は、書いていなければ秒。
// 試合の始めは js/game/start-match.js、ポイントの始めは js/game/serve.js の resetRally が、値を入れなおす
export const G = {
  // 試合の進行
  // phase は title → vs → serve → toss → rally → point → serve … → over と進む。
  // feed は練習で球出しを待つあいだ、replay はリプレイの再生中
  phase: 'title',
  timer: 0, // 次の場面までの残り時間
  next: 'serve', // point の次の場面
  paused: false, // 「やめる？」などの確認を出して止めているか
  live: false, // ボールがインプレー中か
  hitter: null, // 最後に打った人。'me' か 'cpu'
  bounces: 0, // 打たれてからのバウンド数
  serveFlight: false, // サーブがまだバウンドしていないか
  cord: false, // サーブがネットに触れたか
  tossT: 0, // トスを上げてからの時間
  cpuServeAt: 0, // CPU がサーブを打つときの tossT
  match: null, // 点数（js/match.js）
  rally: 0, // ラリーで打った数。サーブも1

  // 記録
  // この試合の記録。結果の画面のひとことに使う。lobdrop はチャンスで決めたロブとドロップの数、
  // found は発見した合体ワザ、crits はボスのマトに当てた数
  // { just, maxRally, specials, miracles, lobdrop, found, crits }
  ms: null,
  // このポイントであったこと。新聞の記事に使う。{ miracle, combo, dive }
  pt: null,

  // 打球の評価と補助
  streak: 0, // ジャストが続いた数
  assist: PLAYER.assistDefault, // 移動アシストの ON/OFF
  misses: {}, // このポイントのミスの理由と回数
  beep: 0, // 合図の音の段階（0〜3）
  // 自分が最後に打った球の向きや種類。ミスの理由を説明するときに使う
  lastShot: null,
  inHard: false, // CPU の球が、強打か1本目のサーブか
  cpuStretch: 0, // CPU が打ったときの体勢の崩れ
  // ミスの理由（js/miss.js の cause）。ミスでなければ null
  cpuMiss: null, // CPU の球
  serveMiss: null, // 自分のサーブ

  // スロー
  timeScale: 1, // 時間の進む速さ。1 が等速
  slowTimer: 0, // いまのスローの残り時間
  slowNext: null, // 次に続けるスロー。[速さ, 秒]

  // 必殺ショット
  special: false, // 必殺ショットの球が飛んでいるか
  specialBy: null, // それを打った人。'me' か 'cpu'
  // 飛んでいる必殺ショットの種類と見た目。CONFIG.specialKinds の1つに、キャラごとの名前などを足したもの
  sk: null,
  // CPU が自分の必殺ショットを返せるかの抽選の結果。まだ抽選していなければ undefined
  specialRoll: undefined,

  // 必殺ショットの演出
  spUp: null, // 発動時のアップ（js/game/feel.js）
  spShowN: 0, // この試合で自分のアップを見せた数
  chargeAcc: 0, // 足元の粒の、まだ出していない端数
  // この時刻までは打つ入力を無視する。単位は performance.now() のミリ秒。
  // リプレイを飛ばした指を離したときに、トスを上げてしまうのを防ぐ
  skipLock: 0,

  // ジャストの判定。時刻は clock の値で持つ
  clock: 0, // 試合の時計。スローでは遅く進む
  justAt: null, // ジャストになる時刻の予測
  justLock: false, // justAt を確定したか
  tossAt: 0, // トスを上げた時刻
  // スワイプの向きが決まる前に打った仮の打球。向きが決まったら打ち直す。{ o, r, at, hitY }
  prov: null,
  burstT: 9, // ジャストの輪の経過時間。0.5 で消える

  // 打った瞬間のボールのつぶれ
  squash: 0, // 残り時間
  squashT: 0.12, // つぶれている長さ
  squashK: 1, // つぶれる量の倍率

  // チャンスの表示
  chanceSeen: false, // このポイントでチャンスが出たか
  chanceWas: null, // 表示中のチャンスの種類
  myLanes: [], // 自分の直前2球のコース（-1・0・1）
  chance: null, // いまのチャンス。computeChance の値

  // ゲージとミラクルカウンター
  charge: 0, // 自分のゲージ（★の数）
  cpuCharge: 0, // CPU のゲージ
  cpuWarned: false, // CPU の必殺ショットが近いと知らせたか
  cpuSpecials: 0, // CPU がこの試合で打った必殺ショットの数
  counter: false, // ミラクルカウンターの球が飛んでいるか
  ccam: null, // ボールを追うカメラ。{ t, cfg }

  // 得点のあとのアップとリプレイ
  closeUp: null, // アップで映す人。{ who, t }。t は経過時間
  overActed: false, // 試合のあとの、喜ぶ動きや踊りを始めたか
  // リプレイの再生の状態。{ frames, time, dir, speed, real }
  rp: null,
  afterReplay: null, // リプレイの次の場面。next と同じ名前

  // ボス HP バトル
  // ボスの HP と自分のハート（js/bosshp.js）。ほかの試合では null
  boss: null,
  bossCrit: false, // このポイントでマトに当てたか
  bossZone: false, // いかりゾーンに打ったか
  bossBgm: false, // 試合中にボスの曲を流すか

  // ハプニング
  hap: null, // いまのハプニングのキー。null ならなし
  hapPlayed: false, // この試合であったか。コインに使う
  festa: false, // おまつりルールの試合か

  // 練習とコーチ
  // 練習の種類と得点（js/game/practice-match.js の startPractice）。試合では null
  practice: null,
  // コーチの ON/OFF。OFF のときは、必殺ショットのチャンスだけを知らせ、「いま！」やヒントは出さない
  coach: readText('tennis.coach') !== 'off',
  // この試合で見せたヒントの名前（Set）。同じヒントは1試合に1回だけ出す（js/ui/hints.js）
  hinted: null,
  ringTag: false, // フィーバーリングの説明を出しているか
};
// 試合や練習が進んでいる場面。「やめる」ボタンは、このあいだだけ使える
export const PLAYING = ['serve', 'toss', 'rally', 'point', 'feed'];

// いま遊んでいるモード。tower・cup・surv・practice は、そのモードのときだけ入る。フリー対戦ではすべて null
export const play = {
  format: 'game1', // 試合の長さ。game1・game3・set1
  nextFormat: 'game1', // フリー対戦の画面で選んだ長さ
  // CPU の強さ。CONFIG.cpuLevels の1つか、階や回ごとに計算した値
  cpuLevel: null,
  tower: null, // js/stages.js の TOWER の1行
  towerTicket: null, // タワーで使うへんしんチケット
  cup: null, // 進み具合（js/tournament.js）
  surv: null, // 進み具合（survival-screen.js）
  practice: null, // 種類。target・rally・tut
  won: false, // 直前の試合に勝ったか
};

// 画面の切りかえから描画へ渡す値
export const flow = {
  // 次のフレームで始めるカメラの移動（js/director.js の swoop の設定）
  swoop: null,
  titleReady: false, // タイトルを動かしてよいか
};

// 試合のボール。位置 p・速さ v・回転 w・球種 kind（js/ball.js）
export const ball = createBallState();
