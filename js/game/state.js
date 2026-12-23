// 試合の状態。ほかのモジュールは、ここの G と play を読み書きする
import { CONFIG } from '../config.js';
import { readText } from '../storage.js';
import { createBallState } from '../ball.js';

const PLAYER = CONFIG.player;

export const G = {
  phase: 'title', // title → serve → toss → rally → point → serve ... → over
  timer: 0,
  next: 'serve',
  live: false, // ボールがインプレー中か
  hitter: null, // 最後に打ったのは 'me' か 'cpu'
  bounces: 0, // 最後に打たれてからのバウンド回数
  serveFlight: false,
  cord: false,
  tossT: 0,
  cpuServeAt: 0,
  match: null,
  rally: 0,
  streak: 0,
  assist: PLAYER.assistDefault,
  misses: {},
  beep: 0,
  tj: null,
  cpuStretch: 0,
  special: false,
  timeScale: 1,
  slowTimer: 0,
  slowNext: null,
  spUp: null,
  spShowN: 0,
  chargeAcc: 0,
  skipLock: 0,
  clock: 0,
  justAt: null,
  justLock: false,
  tossAt: 0,
  prov: null,
  burstT: 9,
  chanceSeen: false,
  chanceWas: null,
  myLanes: [],
  chance: null,
  charge: 0,
  counter: false,
  ccam: null, // ミラクルカウンター：返した球が 飛んでいる間・ボールに 寄る カメラ（{ t }）
  hap: null,
  hapPlayed: false,
  festa: false, // イベント球：いまの ハプニング（js/happenings.js）・この しあいで あったか（コイン）・おまつりルールの しあいか
  practice: null, // れんしゅうの あいだ：{ kind: 'target'|'rally', left, score, streak, hits, count, best, done }（startPractice）
  coach: readText('tennis.coach') !== 'off', // コーチ：ON は「チャンス！」「いま！」・みじかい コツを出す。OFF は ひっさつチャンス だけ（せってい で えらぶ・この端末に覚える）
};
// しあいを やめる：たしかめてから。たしかめているあいだは止める
export const PLAYING = ['serve', 'toss', 'rally', 'point', 'feed'];

// いま遊んでいるモード。tower・cup・surv・practice は、そのモードのときだけ入る（フリー対戦では、ぜんぶ null）
export const play = {
  format: 'game1', // 試合の長さ：'game1' | 'game3' | 'set1'
  nextFormat: 'game1', // フリー対戦で、えらんだばかりの長さ
  cpuLevel: null, // CPU の強さ（CONFIG.cpuLevels の1つか、階や回ごとに計算した値）
  tower: null, // タワーの階（js/stages.js の TOWER の1行）
  towerTicket: null, // タワーの試合で使っている、へんしんチケット
  cup: null, // トーナメントの進み具合（js/tournament.js の newRun）
  surv: null, // サバイバルの進み具合（js/ui/survival-screen.js の newSurvRun）
  practice: null, // 練習の種類：'target' | 'rally' | 'tut'（得点などは G.practice）
  won: false, // 直前の試合に勝ったか
};

// 画面の切りかえと、描画のあいだの受けわたし
export const flow = {
  swoop: null, // つぎのフレームで始めるカメラの移動（js/director.js の swoop の設定）
  titleReady: false, // 読みこみが終わり、タイトルを動かしてよいか
};

// 試合のボール（位置 p・速さ v・回転 w・球種 kind。js/ball.js）
export const ball = createBallState();
