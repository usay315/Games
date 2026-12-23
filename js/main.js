// ゲームの進行：サーブ、ラリー、自分とCPUの動き、ポイント判定、サインと演出
import * as THREE from 'three';
import { PERF, BENCH, BENCH_OPT, startPerf } from './perf.js'; // 重さを はかる（?perf=1・?bench=1。描き係を 作る 前に 用意する ので 先に 読む）
import { CONFIG } from './config.js';
import {
  HALF_L,
  HALF_W,
  isIn,
  createBallState,
  copyBall,
  stepBall,
  solveShot,
  solveNetShot,
  predict,
  timeK,
  tossSpeed,
  tossApex,
} from './ball.js';
import { rateMe, rateServe, rateCpu, rollMiss, missAim } from './miss.js';
import { createWorld, createBall, createRing } from './scene.js';
import { createLight } from './light.js';
import { setLookTier, setLookStudio } from './look.js';
import { createAvatar, SHOW_POSE, setRacketModel } from './avatar.js';
import { setFaceRenderer } from './face.js';
import { preloadShoes } from './shoes.js';
import { CHARACTERS, TYPE_COLOR } from './characters.js';
import { makePortraits } from './portraits.js';
import { createStadium } from './stadium.js';
import { createReplay } from './replay.js';
import { createInput } from './input.js';
import { initSound, sfx, getVolume, setVolume } from './sound.js';
import { createMatch, pointWon, currentServer, isDeuceCourt, pointLabels, statusText } from './match.js';
import { createSigns, LANE_X } from './signs.js';
import { createEffects, createSwoosh, awayFrom } from './effects.js';
import { createSpecials } from './specials.js';
import { modelTextures } from './mixamo.js';
import { createTrajectory } from './trajectory.js';
import { onProgress, loadModels, loadModel, preloadPBR } from './assets.js';
import { loadMyPart } from './myparts.js';
import { createScreens } from './screens.js';
import { shatter, vsLayout } from './transitions.js';
import { createDirector } from './director.js';
import { createEvents } from './events.js';
import { createFever } from './fever.js';
import { createShowcase } from './showcase.js';
import { trophyAtlas, createStadiumFlags, tickFlags } from './flags.js';
import { createEntrance } from './entrance.js';
import { createNavi, roboFace } from './navi.js';
import { createTutorial } from './tutorial.js';
import { createDemo } from './demo.js';
import {
  COURTS,
  WEATHERS,
  createStage,
  TOWER,
  towerCpu,
  towerLevel,
  CUPS,
  ROUNDS,
  pickWeathers,
  weatherFor,
} from './stages.js';
import { createBeach } from './beach.js';
import { createSpace } from './space.js';
import { newRun, opponentOf, roundOf, playResult, bracketSVG } from './tournament.js';
import { applyVariant } from './variants.js';
import { createTargets, shotScore } from './practice.js';
import { createBossMarks, newBossHp, bossPoint } from './bosshp.js';
import { createWeather } from './weather.js';
import { TROPHIES, trophyStats, earnedTrophies } from './trophies.js';
import { comboOf, combosWith, comboCount, COMBO_TOTAL, COMBO_WORDS } from './combos.js';
import { createPost, patchTransparent } from './post.js';
import { logoSVG } from './logo.js';
import { icon, fillIcons } from './icons.js';
import { createUiFx, kinetic, KT, soundOf } from './uifx.js';
import { matchCoins, practiceCoins, extraCoins, bonusCoins, sumCoins } from './coins.js';
import {
  capsuleInit,
  capsuleDraw,
  capsuleMulti,
  capsuleSpecial,
  capsuleDone,
  capsuleAll,
  specialDone,
  skinLeft,
  skinOf,
  skinSet,
  lvOf as lvIn,
  lvStats,
  tkSplit,
  tkList,
  tkCount,
  tkGive,
  tkUse,
} from './capsule.js';
import { createMachine } from './machine.js';
import {
  MY,
  MY_STATS,
  MY_STAT_NAME,
  MY_STAT_HINT,
  MY_LOOK,
  MY_SLOTS,
  MY_NAMES,
  myRange,
  mySum,
  myCanUp,
  myClean,
  myChar,
  myDefault,
  myChoices,
} from './mychar.js';
import { HAPPENINGS, happenFor, happenList, hapPhys } from './happenings.js';
import {
  createReporter,
  headline,
  saveNews,
  loadNews,
  nextIssue,
  drawNewspaper,
  paperBlob,
  savePaper,
  paperDate,
} from './newspaper.js';
import { NOTES, NOTE_KEYS, loadNotes, saveNotes } from './notes.js';
import {
  GEAR_SLOTS,
  gearIds,
  gearDef,
  gearInit,
  gearList,
  gearOn,
  gearHas,
  gearMods,
  gearFx,
  gearMove,
  gearKey,
  gearSplit,
  gearHow,
  gearGive,
  gearSeen,
  gearBuy,
  gearRewards,
  gearLeft,
  gearCount,
  cpuGear,
} from './gears.js';
import { clamp, lerp, rand, gauss, cssColor, escapeHtml } from './util.js';
import { query, featureOn } from './url-params.js';

// ---------- 素材の読みこみ（タイトルの「じゅんび中」のバー） ----------
// Tripo（AIで絵→3D）で作った木・小物・観客・ユウ（assets/models。一覧は assets/pipeline.json）
// ない・読めないものは、いままでの形で描く。URL に ?nomodels をつけると、ぜんぶいままでの形
// ?sim=1：自動バランス監査（tools/pipeline の balance・docs/gacha-events.md の 6）。描かない・音なし・VS／リプレイ／ルーレットを とばして、
//   道具が window.__game.advance で 試合を 早送りする。ふだんの ゲームは 何も かわらない
const SIM = query.get('sim') === '1';
document.getElementById('logo').innerHTML = logoSVG({ ...CONFIG.ui, mode: 'title', parts: true }); // タイトルのロゴ（名前は CONFIG.ui.title）。1文字ずつ つつける（音階の ロゴ）
const uifx = createUiFx({ sfx, initSound }); // UI-3 さわって 楽しい 4つ（js/uifx.js）
uifx.logoNotes(document.getElementById('logo'));
{
  let shown = 0;
  const bar = document.querySelector('#loading i'),
    txt = document.querySelector('#loading span');
  onProgress((p) => {
    shown = Math.max(shown, p); // 読むものがあとから増えても、バーは戻さない
    if (bar) bar.style.width = `${Math.round(shown * 100)}%`;
    if (txt) txt.textContent = `じゅんび中… ${Math.round(shown * 100)}%`;
  });
}
// キャラ：ふだんは骨と動きの入ったモデル（js/characters.js の modelId。いまは10人とも）。ないキャラは手づくりの仮の見た目
const MODEL_IDS = [
  'tree.round',
  'tree.tall',
  'tree.pine',
  'tree.palm',
  'tree.birch',
  'tree.shrub',
  'prop.umpire_chair',
  'prop.bench',
  'prop.light_tower',
  'prop.scoreboard',
  'prop.ball_basket',
  'prop.racket',
  'crowd.kid',
  'crowd.woman',
  'crowd.man',
  'crowd.grandpa',
  'crowd.flag',
];
const CHAR_IDS = Object.values(CHARACTERS)
  .map((c) => c.modelId)
  .filter(Boolean);
const [MODELS] = await Promise.all([
  query.has('nomodels') ? {} : loadModels([...MODEL_IDS, ...CHAR_IDS]),
  preloadPBR(['tex.court', 'tex.apron', 'tex.grass']),
]); // 質感の KTX2（VS-1d）も いっしょに
for (const c of Object.values(CHARACTERS))
  if (MODELS[c.modelId]) c[c.body === 'ghost' ? 'ghostModel' : 'mixamo'] = MODELS[c.modelId]; // おばけは 骨なしの体（js/avatar.js）
const ROSTER = Object.keys(CHARACTERS); // キャラ選びに出すキャラ
setRacketModel(MODELS['prop.racket']); // Tripo のラケット（読めなかったときは手づくり）
// 利き手：自分のキャラ・CPU のキャラで別々に、キャラごとに決める（タイトルのカードで切りかえ、ブラウザに覚える）。'R'＝右きき、'L'＝左きき
// 保存の形：{ me: { gaku: 'L' }, cpu: { rin: 'L' } }。前の形（{ gaku: 'L' }：自分・CPU 共通）は、両方に入れる
const HAND_KEY = 'tennis.hand';
const hands = { me: {}, cpu: {} };
try {
  const h = JSON.parse(localStorage.getItem(HAND_KEY) || '{}') || {};
  if (h.me || h.cpu) Object.assign(hands, { me: h.me || {}, cpu: h.cpu || {} });
  else for (const [k, v] of Object.entries(h)) hands.me[k] = hands.cpu[k] = v;
} catch {
  /* 保存できなくても遊べる */
}
const handOf = (role, key) => (hands[role][key] === 'L' ? 'L' : 'R');

const FX = CONFIG.fx;
// VS-4a 打った 感じ（CONFIG.hitFeel）：?vs=1 で ON・?vs=0 で OFF。ない ときは CONFIG.hitFeel.on
const HF = CONFIG.hitFeel,
  HF_ON = featureOn(HF);
// VS-4b ひっさつの 見せ場（CONFIG.spShow）：?vs=1 で ON・?vs=0 で OFF。ない ときは CONFIG.spShow.on
const SPS = CONFIG.spShow,
  SPS_ON = featureOn(SPS);
const PL = CONFIG.player,
  SH = CONFIG.shot,
  CP = CONFIG.cpu,
  SV = CONFIG.serve,
  SG = CONFIG.signs,
  SP = CONFIG.special;
const SL = CONFIG.court.serviceLine;
const BACK = CONFIG.court.backRoom; // ベースラインの後ろに下がれる距離
// トスが いちばん上に 来るまでの 時間：tossApex()（うちゅうコートでは 重力が かわる。js/ball.js）
const $ = (id) => document.getElementById(id);
fillIcons(); // UI-2：index.html の <i data-ic="…"> に アイコンを 入れる（js/icons.js）
const TOUCH = matchMedia('(pointer: coarse)').matches;
const REAIM = 0.45; // タッチで先に打ったあと、スワイプの向きで打ち直せる時間

// ---------- 描画の準備 ----------
// ジャギー消し：ポストプロセスを使うときは SMAA（js/post.js）。画質「なし」で始めるときだけ、描画のアンチエイリアス
let savedQ = null;
try {
  savedQ = localStorage.getItem('tennis.quality');
} catch {
  /* 保存できなくても遊べる */
}
// 描画のアンチエイリアス（MSAA）は、ふつうの細かさの画面（パソコンの画面など）だけ。Retina の画面では、細かいのでいらない
//   （iPad で MSAA を使うと、画素が4倍になったのと同じくらい重い。古い iPad mini がカクカクした原因の1つ）
const renderer = new THREE.WebGLRenderer({
  antialias:
    (window.devicePixelRatio || 1) < 1.5 &&
    (['off', 'lowest'].includes(query.get('quality') || savedQ) || query.get('post') === '0'),
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
setFaceRenderer(renderer); // 顔の シール（VS-3）：顔を 正面から とる 係
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
// 画面の仕上げ（AO・Bloom・SMAA・ビネット）と画質（タブレットは iPad にキーボードをつけたときも「軽い」から）。URL：?quality=high|normal|light|off（?post=0 は off と同じ）
const post = await createPost(renderer, scene, camera, {
  touch: TOUCH || navigator.maxTouchPoints > 1,
  force: query.get('post') === '0' ? 'off' : query.get('quality'),
});
const world = createWorld(scene, MODELS);

const avatars = new Map(); // 作ったキャラ（setChar）。'me.yu.R' → キャラ
const onStage = new Map(); // いま画面に出ているキャラ：'me' → 'yu'（setChar）
const stadium = createStadium(scene, MODELS);
const rec = createReplay();
let light = null; // 光（Phase 1：空の光・太陽と影・霧・露出。js/light.js）。キャラを入れかえたら、空の光の強さをつける
let lvFor = () => 1; // 自分の キャラの なかよし Lv（なかまカプセル。保存を 読んだ あとで 入れかえる）
let skinFor = () => null; // 自分の キャラの いろちがい（K-1・スペシャルカプセル。保存を 読んだ あとで 入れかえる）
let meGear = () => null; // 自分の ギアの そうび（保存を 読んだ あとで 入れかえる）
const me = makeActor('me', 'yu', HALF_L + 0.6, 0);
const cpu = makeActor('cpu', 'haru', -(HALF_L + 0.6), Math.PI);
light = await createLight(scene, renderer, world, { onTone: (t) => post.setTone(t) });
const dayLight = { hemi: { ...light.look.hemi }, sun: { ...light.look.sun } }; // はれの 空と地面の光・太陽（キャラ選びの「スタジオの 光」：ゆうがた・よるでも キャラを はっきり）

const ball = createBallState();
const ballView = createBall(scene);
const BALL_R0 = CONFIG.physics.ballRadius; // ボールの 見た目の 大きさ（でかボールの ときは js/stages.js が P.ballRadius を かえる）
const landMarker = createRing(scene, 0xffef5a, 0.4);
const marks = Array.from({ length: 6 }, () => createRing(scene, 0xffffff, 0.22));
let markIdx = 0;
const signs = createSigns(scene);
const fx = createEffects(scene);
const bus = createEvents(); // できごと係：試合の できごとを 演出に つたえる（js/events.js）
const fever = createFever({
  scene,
  world,
  fx,
  sfx,
  events: bus,
  stadium,
  rallyEl: $('rally'),
  bannerEl: $('feverBanner'),
}); // ラリー・フィーバー（js/fever.js）
const beach = createBeach({ scene, world }); // ビーチコートの 砂はま・海・小物（js/beach.js。はじめて えらんだときに 作る）
const weather = createWeather({ scene, camera, renderer, world, fx, sfx }); // ハプニング天気の 動き（かぜ・あめ・かみなり：js/weather.js）
const space = createSpace({ scene, world }); // うちゅうコートの 星空・地球・月の 地面（js/space.js。はじめて えらんだときに 作る）
const stage = createStage({
  world,
  light,
  fx,
  stadium,
  beach,
  space,
  happen: weather,
  onChange: (k) => sfx.waves(k === 'beach'),
  onGround: (g) => sfx.ground(g),
}); // コート・てんき（js/stages.js）。えらぶのは「コート＆てんき」の画面
const traj = createTrajectory(scene); // 打ったボールの軌道（球種の色）
const spx = createSpecials({ scene, ball, ballView, fx, sfx }); // ひっさつ12種の 飛び方・見た目（js/specials.js）
const entrance = createEntrance({ fx, sfx, spx }); // キャラの 登場・つつく（js/entrance.js）
entrance.init(new THREE.Vector3());
const targets = createTargets(scene); // れんしゅう「マトあて」の マト（js/practice.js）
const bossMarks = createBossMarks(scene); // ⑤ ボス HP バトルの マト・いかりゾーン（js/bosshp.js）
// 育つスタジアム（js/flags.js）：トロフィーの 絵（旗・ずかんの 棚の 名札）と、とった トロフィー 1こに 1本の 観客席の 旗
const trophyArt = trophyAtlas(TROPHIES);
const standFlags = createStadiumFlags({ scene, art: trophyArt });
light.patch(standFlags.mesh);
// 画面ごとの「場所」（js/showcase.js）：キャラ選びの台座・タワー（クリアで 旗）・表彰台とカップ・ずかんの トロフィー棚。メニュー・タイトルの間だけ 出す
const showcase = createShowcase({
  scene,
  home: new THREE.Vector3(0, 0, HALF_L + 0.6),
  art: trophyArt,
  trophies: TROPHIES,
});
const machine = createMachine({ scene, ped: new THREE.Vector3(0, showcase.pedTop, HALF_L + 0.6) }); // なかまカプセルの マシン（台座の となり）
patchTransparent(showcase.root);
light.patch(showcase.root);
stadium.onLamp = (k) => sfx.lampOn(k); // よるの 照明塔が 点く「ガチャン」
const swooshes = [createSwoosh(scene), createSwoosh(scene)]; // ラケットの光の帯（自分・CPU）
const swA = new THREE.Vector3(),
  swB = new THREE.Vector3();
const kindColor = (k) => (CONFIG.kinds[k] || CONFIG.kinds.flat).color;
const KIND_NAME = { spin: 'スピン', flat: '強く', slice: 'スライス', lob: 'ロブ', drop: 'ドロップ' };
// 足元の丸い影：足が地面についている感じを足す（ふたり。2回描く）。どの画質でもいつも出す（6-C）
//   こさは画質で：本物の影がない（いちばん軽い）＝こい・影はあるが AO（接地のうすい陰）がない＝中くらい・AO もある＝うすい
const blobs = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d'),
    gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(10,20,30,0.55)');
  gr.addColorStop(0.55, 'rgba(10,20,30,0.3)');
  gr.addColorStop(1, 'rgba(10,20,30,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -24,
  });
  const geo = new THREE.PlaneGeometry(CONFIG.anim.blobSize, CONFIG.anim.blobSize).rotateX(-Math.PI / 2);
  return [0, 1].map(() => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = 0.01;
    m.renderOrder = 1;
    scene.add(m);
    return m;
  });
})();
const blobAlpha = () => {
  const q = CONFIG.post.quality[post.tier],
    A = CONFIG.anim.blobAlpha;
  return q.shadows === false ? A.noShadow : q.ao ? A.ao : A.shadow;
};
patchTransparent(scene); // 半とうめいの重ね方を、ポストプロセスのあり・なしでそろえる
// 軌道の色の見本（点数板の下）
$('kindLegend').innerHTML = Object.entries(KIND_NAME)
  .map(([k, n]) => `<span><i style="background:#${kindColor(k).toString(16).padStart(6, '0')}"></i>${n}</span>`)
  .join('');

function makeActor(role, key, z, yaw) {
  const a = {
    role,
    char: null,
    yaw,
    twist: 0,
    pos: new THREE.Vector3(0, 0, z),
    vel: new THREE.Vector3(),
    target: new THREE.Vector3(0, 0, z),
    swing: { t: 1, from: 0, to: 0 },
    pending: null,
    react: 0,
    plan: null,
    planTimer: 0,
    runPhase: 0,
    recover: 0,
    dive: null,
    lastD: Infinity,
  };
  setChar(a, key);
  return a;
}

// キャラを入れかえる（見た目とステータス）
// 一度作ったキャラは とっておいて使い回す（avatars。キャラ選びで何回も えらびなおしても、GPU のデータがふえつづけない）。自分・CPU・利き手で別々
// variant：'gold' | 'dark' | 'giant' | 'rampage'（タワーのボス・ちゅうボス。js/variants.js。ふつうのキャラとは別に作る）
//   自分の variant：ずかんの ボス・へんしんチケット（CONFIG.variants の me を 足す）。lv：なかよし Lv（わたさない ときは 自分の ふつうの キャラだけ）
//   skin：いろちがい（K-1・スペシャルカプセル。'gold' | 'dark'）。自分の キャラの 色だけ（applyVariant の 色・光。強さ・名前は かえない）
//     わたさない ときは 保存の つかう 色（record.skinOn）。variant が ある ときは つかわない。null：ふつうの 色
function setChar(a, key, variant = null, lv = null, gear = null, skin = undefined) {
  if (a.char) scene.remove(a.char.root);
  a.key = key;
  a.info = CHARACTERS[key];
  a.cv = a.info.cv || key; // 掛け声の キャラ（マイせんしゅは えらんだ なかまの 声）
  sfx.prepare(`cv_${a.cv}`); // キャラの 掛け声（えらんだ キャラだけ 読む）
  a.variant = CONFIG.variants[variant] ? variant : null;
  a.skin =
    a.role !== 'me' || a.variant || SIM
      ? null
      : skin !== undefined
        ? CONFIG.variants[skin]?.tint != null
          ? skin
          : null
        : skinFor(key);
  a.name = a.variant ? `${CONFIG.variants[a.variant].name}${a.info.name}` : a.info.name; // 画面に出す名前（ゴールドガク など）
  a.hand = handOf(a.role, key);
  // なかよし Lv（なかまカプセル）：自分の キャラだけ、とくいの ★が 少し ふえる（CPU・ボスは そのまま）
  a.lv = lv ?? (a.role === 'me' && !a.variant ? lvFor(key) : 1);
  a.mod = statMods(a.lv > 1 ? lvStats(a.info.stats, a.info.type, a.lv, CONFIG.capsule) : a.info.stats);
  const V = CONFIG.variants[a.variant];
  if (V?.mods) for (const [k, x] of Object.entries(V.mods)) a.mod[k] *= x; // きょだい・ぼうそう：届く距離・速さ など
  if (a.role === 'me' && V?.me) {
    // へんしんチケット：★の 数（charge）・かける（mul）・足す（add）
    if (V.me.charge) a.mod.charge = Math.max(2, a.mod.charge + V.me.charge);
    for (const [k, x] of Object.entries(V.me.mul || {})) a.mod[k] *= x;
    for (const [k, x] of Object.entries(V.me.add || {})) a.mod[k] += x;
  }
  a.size = V?.size || 1; // きょだい：カメラ・足元の影を 合わせる（体は applyVariant が大きくする）
  // ギア（js/gears.js）：自分は そうび（バランス監査は startMatch の opt.gear）。タイトルの デモ（gear＝false）は なし
  //   CPU は タワー・トーナメント・サバイバルの 相手だけ（G-2b：startMatch の opt.cpuGear・タワーの 階の gear）。フリー対戦・練習は なし
  a.gear =
    a.role === 'me'
      ? gear !== false
        ? gear || meGear()
        : null
      : gear
        ? { racket: gear.racket || 'std', shoes: gear.shoes || 'std' }
        : null;
  if (a.gear) gearMods(a.mod, a.gear);
  a.gR = gearFx(a.gear, 'racket');
  a.gS = gearFx(a.gear, 'shoes');
  a.gRd = a.gear && a.gear.racket !== 'std' ? gearDef('racket', a.gear.racket) : null; // gRd：ラケットの 見た目（帯・つぶ）
  a.gSd = a.gear && a.gear.shoes !== 'std' ? gearDef('shoes', a.gear.shoes) : null; // gSd：くつの 見た目（足元の つぶ。G-3）
  a.stepT = 0;
  const look = a.variant || a.skin; // 色を かえる もの（ボス・チケット・いろちがい）
  const ck = `${a.role}.${key}.${a.hand}${a.variant ? `.${a.variant}` : a.skin ? `.s-${a.skin}` : ''}`;
  a.char = avatars.get(ck);
  if (a.char)
    a.char.holdPose(null); // 前の動き（勝利ダンスなど）を止める
  else {
    a.char = createAvatar({ ...a.info, hand: a.hand });
    avatars.set(ck, a.char);
    patchTransparent(a.char.root);
    light?.patch(a.char.root);
    if (look) a.char.vfx = applyVariant(a.char, look, key);
  }
  a.gearReady = a.char.setGear?.(
    a.gear ? { racket: gearDef('racket', a.gear.racket), shoes: gearDef('shoes', a.gear.shoes) } : null,
  ); // ラケットの 色・大きさ・くつ（gearReady：くつを はきおわる まで。VS の 絵）
  a.spinY = 0;
  a.lookAt = null;
  a.char.root.rotation.y = a.yaw;
  scene.add(a.char.root);
  onStage.set(a.role, key);
  releaseChars();
}

// 画面に出ていないキャラ（Tripo のモデル）の絵を GPU からおろす
// ・キャラ選びで何人も見ると、見たキャラの絵が GPU にたまる（10人ぶんで iPad のメモリをこえる）
// ・おろしても、また出すときに three.js が のせなおす。GPU にのるのは、いつも自分と あいての2人ぶん
function releaseChars() {
  const keep = new Set(onStage.values());
  for (const [k, c] of Object.entries(CHARACTERS)) {
    const m = c.mixamo || c.ghostModel;
    if (!m || keep.has(k)) continue;
    for (const t of modelTextures(m.gltf)) t.dispose();
  }
}

// ステータス（1〜5）が効くところ。3 がふつう
function statMods(st) {
  return {
    shotT: 1 - 0.06 * (st.power - 3), // パワー：球が届くまでの時間が短い＝速い球
    speed: 1 + 0.06 * (st.speed - 3), // スピード：走る速さ
    dive: 0.12 * (st.speed - 3), // スピード：飛びこめる距離
    recover: 1 - 0.08 * (st.speed - 3), // スピード：起き上がりの速さ
    justWin: SH.justWindow + 0.015 * (st.tech - 3), // テクニック：ジャストの判定の幅
    shaky: 1 - 0.15 * (st.tech - 3), // テクニック：コースのずれ・ロブになる不安定さ
    charge: st.tech >= 5 ? 2 : st.tech <= 1 ? 4 : 3, // テクニック：ひっさつゲージに必要なジャストの数
    cpuErr: 1 - 0.12 * (st.tech - 3), // テクニック（CPU）：コースのブレ
    curve: clamp(((st.curve ?? 3) - 3) / 2, 0, 1), // カーブ：スライス・ドロップの横回転（0＝なし、1＝いちばん曲がる。数字は config.js の shot.curveSpin）
    reach: 1 + SH.reachStat * ((st.reach ?? 3) - 3), // リーチ：ラケットが届く距離にかける
    diveR: SH.diveStat * ((st.reach ?? 3) - 3), // リーチ：飛びこめる距離に足す
    special: 1, // 自分の ひっさつが とどく 時間に かける（へんしんチケットの ダーク）
  };
}

const view = { portrait: false };
function resize() {
  const w = window.innerWidth,
    h = window.innerHeight;
  post.setSize(w, h);
  camera.aspect = w / h;
  view.portrait = h > w;
  camera.fov = view.portrait ? 60 : 45;
  camera.updateProjectionMatrix();
  $('rotateHint').style.display = view.portrait && TOUCH ? 'block' : 'none';
}
window.addEventListener('resize', resize);
resize();

// ---------- ゲームの状態 ----------
const G = {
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
  assist: PL.assistDefault,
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
  coach: true, // コーチ：ON は「チャンス！」「いま！」・みじかい コツを出す。OFF は ひっさつチャンス だけ（せってい で えらぶ・この端末に覚える）
};
const reporter = createReporter(); // ミラクル新聞：自分が 取った すごい 点の 写真係（js/newspaper.js）
try {
  G.coach = localStorage.getItem('tennis.coach') !== 'off';
} catch {
  /* 保存できなくても遊べる */
}
window.__game = {
  G,
  me,
  cpu,
  ball,
  ballView,
  scene,
  camera,
  renderer,
  post,
  fx,
  sfx,
  spx,
  traj,
  light,
  shootTo,
  events: bus,
  fever,
  world,
  hitFeel: HF_ON ? hitFeel : null,
  spShow: SPS_ON ? { up: spUpStart } : null,
}; // 動作確認用（tools の画面撮りでも使う）
// フィーバーリングを 自分の球が 通った：★+1（ひっさつの ゲージ。れんしゅうでは リングは 出ない）
bus.on('feverBonus', ({ pos }) => {
  addCharge(1);
  updateHud();
  hintDone('fever');
  hintDone('ring');
  G.ringTag = false; // フィーバーリングを 通せた：もう 教えない
  showCombo('フィーバーボーナス！ ★+1', 'just');
  sfx.feverBonus();
  fx.ring(pos, new THREE.Color(CONFIG.fever.ring.color).getHex(), 1.2); // setHex なので 数で わたす
  fx.burst(pos, 30, 0.7);
});

me.pressAt = -9;
const input = createInput(renderer.domElement, onShot, onPress);

// しあいの ながさ をえらんだら、つぎは「コート＆てんき」（試合はそこの「しあい スタート」から）
let pendingFormat = 'game1';
for (const b of document.querySelectorAll('[data-format]')) {
  b.addEventListener('click', () => {
    pendingFormat = b.dataset.format;
    screens.go('stage');
  });
}
// ボタンの音（タイトル・メニュー・試合のあと…）。さわったときに音の準備もする（iPad はタップの中で音を始める決まり）
for (const id of [
  'title',
  'menu',
  'free',
  'stage',
  'tower',
  'cup',
  'surv',
  'practice',
  'zukan',
  'capsule',
  'shop',
  'my',
  'help',
  'settings',
  'over',
  'quitAsk',
  'gearPop',
  'backBtn',
]) {
  $(id).addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest('button, summary');
      if (!btn) return;
      initSound();
      sfx[soundOf(btn)](); // 決める・もどる・切りかえ・そのほか（js/uifx.js）
      if (
        G.phase === 'title' &&
        !e.target.closest('[data-format], #stageGo, #towerGo, #cupGo, #survGo, [data-practice]')
      )
        sfx.bgm('menu'); // メニューの BGM（ファイルがあれば）
    },
    true,
  );
}
$('assistBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  G.assist = !G.assist;
  updateHud();
});

let lastFormat = 'game1';
let towerRun = null; // いま遊んでいるタワーの階（TOWER の1行）。フリーたいせんは null
let cupPlay = null; // いま しあい ちゅうの トーナメント（js/tournament.js の newRun）。ほかは null
let survPlay = null; // いま しあい ちゅうの サバイバル（survNew）。ほかは null
let towerTk = null; // タワーの いまの しあいで つかって いる へんしんチケット（tkTake）。トーナメント・サバイバルは run.tk
// opt（タワー）：{ floor（TOWER の1行）, cpu（あいて）, variant（ダーク・ゴールド）, lv（CPU のつよさ）, me・meVariant（へんしんチケット） }
//   （トーナメント）：{ cup（トーナメント）, me（じぶんの キャラ）, meVariant, cpu, lv, bgm: 'boss'（けっしょう） }
//   （サバイバル）：{ surv（サバイバル）, me, meVariant, cpu, variant, lv, bgm: 'boss'・warn: true（ボス：らんにゅうの 演出） }
//   cpuGear：CPU の ギア { racket, shoes }（G-2b。トーナメント・サバイバル。タワーは floor.gear）
function startMatch(format, opt = null) {
  if (!SIM) initSound(); // バランス監査は 音なし（音の 関数は 何も しない）
  towerRun = opt?.floor || null;
  cupPlay = opt?.cup || null;
  survPlay = opt?.surv || null;
  practiceRun = null;
  G.practice = null;
  targets.show(false);
  document.body.classList.remove('practicing', 'tutoring');
  tutorial.stop();
  G.bossBgm = !!towerRun?.boss || opt?.bgm === 'boss';
  // 試合の BGM（効果音より小さく。マッチポイントで もりあがる曲へ：updateHud）。ボスは、らんにゅうの サイレンのあとで ボスの曲
  //   トーナメントの けっしょうは、はじめから ボスの曲
  const warn = !!towerRun?.boss || !!opt?.warn; // ボスの らんにゅう（サイレンの あとで ボスの 曲）
  sfx.bgm(warn ? null : G.bossBgm ? 'boss' : 'match', { vol: CONFIG.sound.matchBgm });
  lastFormat = format;
  // イベント球：サバイバルは ルーレットで きまった もの（opt.happen）。フリーたいせんは おまつりルールの とき ミニ ルーレット。ほかは なし
  setHap(null);
  hideHapBand();
  G.hapPlayed = false;
  G.festa = !opt && festa;
  const hapKey = opt ? opt.happen || null : G.festa ? happenFor(stage.state.court) : null;
  screens.hide();
  director.cancel();
  swoopWant = null;
  vsHold.pos.copy(orbit.pos);
  vsHold.look.copy(orbit.look); // VS の間は いまの カメラのまま
  G.closeUp = null;
  G.paused = false;
  $('shotBtns').style.display = TOUCH ? 'block' : 'none';
  $('shotBtns').style.display = 'none';
  const keys = ROSTER.filter((k) => k !== sel.me); // おまかせ：CPU は 12人 みんな（まだ なかまに なっていない キャラも 相手には 出る）
  const cpuKey = opt ? opt.cpu : sel.cpu === 'random' ? keys[Math.floor(Math.random() * keys.length)] : sel.cpu;
  preview.on = false;
  me.pos.set(0, 0, HALF_L + 0.6);
  cpu.pos.set(0, 0, -(HALF_L + 0.6));
  const meKey = opt?.me || sel.me;
  setChar(me, meKey, opt?.meVariant || null, opt?.meVariant ? lvFor(meKey) : null, SIM ? opt?.gear || null : null); // へんしんチケット：なかよし Lv は そのまま・ギア：バランス監査で ためす もの
  for (const v of Object.keys(CONFIG.variants)) $('icMe').classList.toggle(`v-${v}`, (me.variant || me.skin) === v); // いろちがい（K-1）も 顔の 色
  setChar(cpu, cpuKey, opt?.variant, null, opt?.cpuGear || opt?.floor?.gear || null);
  // CPUのつよさ：走る速さ・ブレ・球の速さ・飛びこみ（反応・攻め・必殺を返す確率は使うところで）
  LV = opt?.lv || CONFIG.cpuLevels[sel.level];
  cpu.mod.speed *= LV.speed;
  cpu.mod.cpuErr *= LV.error;
  cpu.mod.shotT *= LV.shotTime;
  cpu.mod.dive += LV.dive;
  $('icMe').src = portraits[meKey]?.face || '';
  $('icCpu').src = portraits[cpuKey]?.face || '';
  $('icMe').classList.toggle('flip', me.hand === 'L'); // 顔写真は右ききで撮ってある。左ききは左右反転
  $('icCpu').classList.toggle('flip', cpu.hand === 'L');
  for (const v of Object.keys(CONFIG.variants)) $('icCpu').classList.toggle(`v-${v}`, cpu.variant === v); // ボスの顔の色
  const first = Math.random() < 0.5 ? 'me' : 'cpu';
  G.match = createMatch(format, first);
  // ⑤ ボス HP バトル（タワーの ちゅうボス）：点の かわりに ボスの HP と じぶんの ハート（js/bosshp.js）
  G.boss = towerRun?.hp ? newBossHp(towerRun.hp) : null;
  if (G.boss) G.match.f = { ...G.match.f, label: 'ボス HP バトル' };
  G.bossCrit = false;
  G.bossZone = false;
  document.body.classList.toggle('bossing', !!G.boss);
  document.body.classList.remove('bossShow');
  $('bhDmg').className = '';
  bossMarks.show(!!G.boss);
  if (G.boss) {
    $('bhFace').src = portraits[cpuKey]?.face || '';
    $('bhFace').className = cpu.variant ? `v-${cpu.variant}` : '';
    $('bhName').textContent = cpu.name;
  }
  post.recheck();
  G.streak = 0;
  G.charge = 0;
  G.cpuCharge = 0;
  G.cpuWarned = false;
  G.cpuSpecials = 0; // この試合で CPU が ひっさつを 打った 回数（1回めは ミラクルカウンターの ヒントを 出す）
  G.hinted = new Set();
  G.ringTag = false;
  hideStarTip(); // はじめての ひとことは 1しあいに 1回まで（js/config.js の hints）
  // この試合の きろく（けっかの ひとことで ほめる）：ジャスト・いちばん ながい ラリー・ひっさつで とった 点・ミラクル・うまく いった ロブ／ドロップ
  G.spShowN = 0;
  G.spUp = null; // VS-4b：この 試合の 自分の ひっさつの 数（はじめは 長く 見せる）
  G.ms = { just: 0, maxRally: 0, specials: 0, miracles: 0, lobdrop: 0, found: [], crits: 0 }; // found：この しあいで はっけんした 合体ワザ・crits：ボスの マトに あてた かず
  reporter.start(); // ミラクル新聞：この しあいの 写真を あつめなおす
  navi.hide();
  navi.setCast([meKey, cpuKey]); // ロボマルが 試合に 出ているときは、かわりの 人が 話す
  G.phase = 'vs';
  updateHud();
  const begin = () => {
    setupServe();
    showMsg(first === 'me' ? 'あなたの サーブ' : `${cpu.name}の サーブ`, 'info');
    if (G.boss)
      firstHint('bossHp', 'ボスの HPを 0に したら 勝ち{ロボ}！ オレンジの マトに 当てると 大ダメージ{ロボね}！', {
        mood: 'focus',
        delay: 1.6,
        voice: 'careful',
        once: true,
      }); // はじめての ボス HP バトル
    else if (cpu.variant)
      firstHint('boss', 'ボスは 強い{ロボ}。ジャストを ねらおう{ロボね}！', {
        mood: 'focus',
        delay: 1.6,
        voice: 'careful',
        once: true,
      }); // はじめての ボス（タワー）
  };
  if (SIM) {
    weather.start();
    if (hapKey) setHap(hapKey);
    begin();
    return;
  } // バランス監査：らんにゅう・VS・帯を とばして すぐ サーブ
  const vs = () =>
    showVS(() => {
      $('shotBtns').style.display = TOUCH ? 'block' : 'none';
      weather.start(); // ハプニング天気の かぜ：試合の はじめの 風
      if (hapKey)
        hapBand(hapKey, G.festa, begin); // イベント球：帯（おまつりルールは ミニ ルーレット）→ サーブ
      else begin();
    });
  if (warn) showWarn(vs);
  else vs();
}

// ボスの らんにゅう：「けいこく！」とサイレン → ボスを正面のアップで（決めポーズ・「チャレンジャー！」）→ VS
//   小さい子が こわがらないよう、短く・明るい色で（CONFIG.tower.warn 秒）
function showWarn(done) {
  $('warnSub').textContent = `${cpu.name}が あらわれた！`;
  $('warn').className = `show ${cpu.variant || ''}`;
  sfx.siren();
  if (CONFIG.tower.voice)
    setTimeout(() => {
      if (G.phase === 'vs') sfx.bossVoice();
    }, 1000);
  G.closeUp = { who: cpu, t: CONFIG.cutin.start }; // カットインのカメラで、ボスを正面から
  cpu.lookAt = camera.position;
  cpu.char.act('pose');
  setTimeout(() => {
    $('warn').className = '';
    if (G.phase !== 'vs') return; // やめた
    G.closeUp = null;
    cpu.lookAt = null;
    sfx.bgm('boss', { vol: CONFIG.sound.matchBgm });
    done();
  }, CONFIG.tower.warn * 1000);
}

// ---------- イベント球（ハプニング。js/happenings.js・CONFIG.happen・docs/gacha-events.md の 4）----------
// ・サバイバル：ルーレットの 4つめの 枠で きまる（survPickNext の happen）→ VS の あとに 帯
// ・フリーたいせんの「おまつりルール」（コート＆てんきの 画面の スイッチ。この 端末に 覚える）：試合の はじめと 1ゲーム ごとに ミニ ルーレット
// ・G.hap：いまの ハプニング（null は ふだん）。点数板の 下に 小さな しるし（#hapRow）
const HC = CONFIG.happen,
  FESTA_KEY = 'tennis.festa';
let festa = false,
  hapTok = 0;
try {
  festa = localStorage.getItem(FESTA_KEY) === 'on';
} catch {
  /* 保存できなくても遊べる */
}
function setHap(key) {
  const k = HAPPENINGS[key] ? key : null,
    H = HAPPENINGS[k];
  G.hap = k;
  if (k) G.hapPlayed = true;
  stage.setMods(hapPhys(k)); // でかボール・ふわふわ重力・ぽよんぽよん（js/stages.js → js/ball.js。CPU の 読みも 同じ）
  weather.spin(k === 'spin' ? HC.turn : 0); // かぜグルグル（js/weather.js）
  $('hapRow').innerHTML = H ? `${icon(H.icon)}<b>${H.name}</b>` : '';
  document.body.classList.toggle('happening', !!k);
}
function hideHapBand() {
  hapTok++;
  $('hapBand').className = '';
}
function paintHapBand(k) {
  const H = HAPPENINGS[k];
  $('hbIc').innerHTML = icon(H.icon);
  $('hbName').textContent = `${H.name}！`;
}
// 帯「ハプニング　でかボール！」。spin：ミニ ルーレット（アイコンと 名前が くるくる → だんだん ゆっくり → きまる）
//   きまったら ハプニングを かえて、ロボマルの 1行。band 秒 たったら 帯を けして done（とちゅうで やめたら なにも しない）
function hapBand(key, spin, done) {
  const tok = ++hapTok,
    m = G.match,
    el = $('hapBand');
  const alive = () => tok === hapTok && G.match === m;
  const land = () => {
    if (!alive()) return;
    paintHapBand(key);
    el.className = 'show land';
    setHap(key);
    sfx.chance();
    navi.say(HAPPENINGS[key].say, { mood: 'happy', delay: 0.4 });
    setTimeout(() => {
      if (!alive()) return;
      el.className = '';
      done();
    }, HC.band * 1000);
  };
  el.className = spin ? 'show spin' : 'show';
  if (!spin) {
    land();
    return;
  }
  const pool = happenList(stage.state.court),
    R = HC.spin,
    at = [0]; // k 回めに かわる 時刻（サバイバルの ルーレットと 同じ）
  for (let k = 1; k <= R.steps; k++) at.push(at[k - 1] + R.first + (R.last - R.first) * (k / R.steps) ** 2);
  const scale = R.time / at[R.steps],
    t0 = performance.now();
  let k = 0,
    last = key;
  const step = () => {
    if (!alive()) return;
    const now = (performance.now() - t0) / 1000,
      k0 = k;
    while (k < R.steps && at[k] * scale <= now) k++;
    if (k >= R.steps) {
      land();
      return;
    }
    if (k !== k0) {
      let c;
      do {
        c = pool[Math.floor(Math.random() * pool.length)];
      } while (pool.length > 1 && c === last);
      last = c;
      paintHapBand(c);
      sfx.tick();
    }
    setTimeout(step, Math.max(0, at[k] * scale - now) * 1000);
  };
  paintHapBand(pool[0]);
  step();
}
// おまつりルール：ゲームが おわったら、つぎの サーブの 前に ミニ ルーレット（さっきと ちがう ハプニング）
function hapNext() {
  if (SIM) {
    setHap(happenFor(stage.state.court, G.hap));
    G.phase = 'point';
    G.next = 'serve';
    G.timer = 0.15;
    return;
  } // バランス監査：ルーレットなしで きめる
  G.phase = 'point';
  G.next = 'serve';
  G.timer = Infinity; // ルーレットの あいだは まつ
  hapBand(happenFor(stage.state.court, G.hap), true, () => {
    if (G.phase === 'point' && G.next === 'serve') G.timer = 0.15;
  });
}
function paintFesta() {
  $('festaBtn').classList.toggle('on', festa);
  $('festaBtn').setAttribute('aria-pressed', festa ? 'true' : 'false');
  $('festaOn').textContent = festa ? 'ON' : 'OFF';
}
$('festaBtn').onclick = () => {
  festa = !festa;
  try {
    localStorage.setItem(FESTA_KEY, festa ? 'on' : 'off');
  } catch {
    /* 保存できなくても遊べる */
  }
  paintFesta();
  if (festa) sfx.chance();
};
window.__game.hap = {
  set: setHap,
  band: hapBand,
  next: hapNext,
  point: (w, text = 'ナイス！') => endPoint(w, text),
  get festa() {
    return festa;
  },
  set festa(v) {
    festa = !!v;
    paintFesta();
  },
}; // 動作確認用（point：その 点を おわらせる）

// ---------- キャラ選び・VS画面 ----------
const portraits = makePortraits({ only: ROSTER });
window.__game.portraits = portraits; // 動作確認用
// ④ ロボマルの ふきだし（左の はし・点数板の 下）：コーチ ON の コツ・あいての ★・はじめての ひっさつ。けっかの ひとことは いつも
const navi = createNavi({ el: $('navi'), sfx, portraits });
window.__game.navi = navi; // 動作確認用
// はじめての れんしゅう（js/tutorial.js）：ロボマルが 1つずつ 教える 7だんかい。球出し・サーブ・はねた所は ここ（practiceFeed・tutLand・tutEnd）
const tutorial = createTutorial({
  G,
  me,
  cpu,
  scene,
  bus,
  navi,
  sfx,
  fx,
  stadium,
  touch: TOUCH,
  hold: () => setupFeed(Infinity), // ロボマルが ボールを もって まつ（はしる・あいさつ・だんかいの あいだ）
  feedNow: (d) => setupFeed(d),
  serve: () => {
    G.match = createMatch('game1', 'me');
    setupServe();
  },
  cut: (t) => {
    G.live = false;
    G.serveFlight = false;
    landMarker.visible = false;
    G.phase = 'point';
    G.next = 'tut';
    G.timer = t;
  },
  over: () => showOver(),
  ask: () => askTut('mid'),
  setJust: (k) => {
    if (tutorial.justWin0 !== null) me.mod.justWin = tutorial.justWin0 * k;
  },
  setCharge: (n) => {
    G.charge = n;
    updateHud();
  },
  msg: (a, b, c) => showMsg(a, b, c),
  hud: () => updateHud(),
  save: (i) => {
    record.tutAt = i;
    saveRecord();
  },
});
window.__game.tutorial = tutorial; // 動作確認用
// コーチの ひとことを ふきだしで（コーチ OFF なら 出さない）
const coachSay = (text, mood = 'normal', delay = 0, voice = null) => {
  if (G.coach) navi.say(text, { mood, delay, voice });
};
// 勝ち・負けの数・コイン・なかま（なかまカプセル）と、おうちの人の「ぜんぶ かいほう」（タイトルのすみを長押し）
const REC_KEY = 'tennis.record',
  UNLOCK_KEY = 'tennis.unlockAll';
const record = (() => {
  try {
    return JSON.parse(localStorage.getItem(REC_KEY) || '{}') || {};
  } catch {
    return {};
  }
})();
const saveRecord = () => {
  if (BENCH) return;
  try {
    localStorage.setItem(REC_KEY, JSON.stringify(record));
  } catch {
    /* 保存できなくても遊べる */
  }
}; // ?bench=1：子どもの きろくを かえない
// コイン（js/coins.js・docs/gacha-events.md の 2）：record.coins（もっている）・record.coinsTotal（ぜんぶで もらった）
//   ゲームの 中だけの コイン（本物の お金・広告は ない）。つかう のは なかまカプセル（次の だんかい）
const CC = CONFIG.coins;
function coinAdd(items) {
  const n = sumCoins(items);
  if (n > 0) {
    record.coins = (record.coins || 0) + n;
    record.coinsTotal = (record.coinsTotal || 0) + n;
    saveRecord();
  }
  return n;
}
// コインが できる 前から 遊んでいた 人：前の しょうり × perWin（上限 max）を いちど だけ（メニューで「ごほうび！」の まど）
if (record.coinBonus === undefined) {
  record.coinBonus = bonusCoins(CC, record.wins || 0);
  if (!coinAdd([{ label: 'ごほうび', n: record.coinBonus }])) saveRecord();
}
// なかま（js/capsule.js・docs/gacha-events.md の 3）：record.owned（いる なかま。はじめは 4人）・lv（なかよし Lv）・stamps（スタンプ）
//   自分が 使えるのは いる なかま だけ。CPU（相手）は 12人 みんな
capsuleInit(record);
saveRecord();
const CAP = CONFIG.capsule;
let unlockAll = false;
try {
  unlockAll = localStorage.getItem(UNLOCK_KEY) === '1';
} catch {
  /* 保存できなくても遊べる */
}
const owned = (k) => record.owned.includes(k);
// マイせんしゅ（K-3・js/mychar.js・docs/kids-wishes.md）：record.my が あれば CHARACTERS.my を 作る
//   ROSTER（12人）を 決めた あとで 足すので、CPU（相手）・なかまカプセル・ずかんの 12人 には 出ない。自分 だけ 使える
//   K-3b：体（char.my_*）と パーツ（prop.my_*）は えらんだ ものだけ 読む（"load": "select"）。読めない 体は 手づくりの 体（MY_BODY_LOOK）
const MYC = CONFIG.my;
const myOn = () => !!record.my;
const myModels = {}; // char.my_* → { gltf, info } | null（読んだ 体）
const myNoModel = query.has('nomodels');
// 体と パーツを 読む（読みおわったら、applyMy で つける）
function myLoad(def) {
  const L = myClean(def, MYC.total).look,
    id = `char.my_${L.body}`,
    jobs = [];
  if (!myNoModel && !(id in myModels))
    jobs.push(
      loadModel(id).then(
        (m) => {
          myModels[id] = m || null;
        },
        () => {
          myModels[id] = null;
        },
      ),
    );
  for (const k of MY_SLOTS) if (L[k] !== 'none') jobs.push(loadMyPart(L[k]));
  return Promise.all(jobs);
}
function applyMy(def = record.my) {
  if (!def) {
    delete CHARACTERS[MY];
    return;
  }
  const c = myChar(def, MYC.total),
    m = myModels[c.modelId],
    B = MYC.bodies[c.myBody] || {};
  if (m) Object.assign(c, { mixamo: m, faceDY: B.faceDY, faceFar: B.faceFar });
  CHARACTERS[MY] = c;
}
if (record.my) {
  record.my = myClean(record.my, MYC.total);
  await myLoad(record.my);
  applyMy();
}
if (record.my) Object.assign(portraits, makePortraits({ only: [MY] }));
const meRoster = () => (myOn() ? [MY, ...ROSTER] : ROSTER); // 自分が えらぶ ならび（マイせんしゅ は いちばん 前）
const canUse = (k) => (k === MY ? myOn() : ROSTER.includes(k) && (unlockAll || owned(k)));
const lvOf = (k) => lvIn(record, k) || 1; // いない キャラ（ぜんぶ かいほう）は Lv1
lvFor = lvOf;
skinFor = (k) => skinOf(record, k);
// ギア（js/gears.js・docs/gear.md）：record.gear（そうび）・record.gearOwn（もって いる もの）。ぜんぶ かいほう なら ぜんぶ つかえる
gearInit(record);
saveRecord();
const gearAll = () => unlockAll;
let gearTry = null; // おみせで ためしに もつ・はく（{ racket, shoes }）。null ＝ そうびの まま
const gearNow = () => ({ racket: gearOn(record, 'racket', gearAll()), shoes: gearOn(record, 'shoes', gearAll()) });
meGear = () => gearTry || gearNow();
const gearColor = (d) => (d.color != null ? `#${new THREE.Color(d.color).getHexString()}` : 'rgba(255,255,255,.18)');
const gearIc = (s) => icon(s === 'racket' ? 'racket' : 'shoe');
const gearNewTag = (fresh, s, id) => (fresh.includes(gearKey(s, id)) ? '<i class="gnw">NEW</i>' : '');
// もって いる ギアの しるし（G-2b：VS・タワーの 地図・サバイバル・トーナメントの 次の 相手）：色の まる＋ラケット・くつ。names：名前も。ふつうの ものは 出さない
const gearChips = (g, names = false) =>
  g
    ? GEAR_SLOTS.filter((s) => g[s] && g[s] !== 'std')
        .map((s) => {
          const d = gearDef(s, g[s]);
          return `<span class="gch" style="--gc:${gearColor(d)}"><i class="gdot">${gearIc(s)}</i>${names ? `<em>${d.name}</em>` : ''}</span>`;
        })
        .join('')
    : '';
const gearPre = (g) => {
  if (g?.shoes && g.shoes !== 'std') preloadShoes(gearDef('shoes', g.shoes));
}; // 次の 相手の くつを 先に 読む（VS の 絵に まにあう ように・G-3）
// ギアの そうび（G-1・docs/gear.md）：ラケット・くつを えらぶ まど（#gearPop）。そうびは 全員の キャラで 同じ
//   もって いる ものが 2つ いじょう ある とき だけ「ギア」の ボタンを 出す（G-2：おみせ・ごほうび・カプセルで ふえる）。新しい ものが あれば NEW
const gearUi = () => GEAR_SLOTS.some((s) => gearList(record, s, gearAll()).length > 1);
const gearBtn = () =>
  gearUi()
    ? `<button class="chr gearOpen" data-gearopen="1"><i class="tkI">${icon('racket')}</i><div class="nm">ギア</div>${record.gearNew.length ? '<i class="gnw">NEW</i>' : ''}</button>`
    : ''; // キャラの ならびの さいご
const gearPop = {
  slot: 'racket',
  fresh: [],
  open() {
    this.fresh = [...record.gearNew];
    if (gearSeen(record)) saveRecord();
    this.paint();
    $('gearPop').style.display = 'flex';
  },
  close() {
    $('gearPop').style.display = 'none';
    this.fresh = [];
    for (const b of document.querySelectorAll('[data-gearopen] .gnw')) b.remove();
  },
  paint() {
    const all = gearAll(),
      s = this.slot,
      cur = gearOn(record, s, all);
    for (const b of $('gearTabs').children) b.classList.toggle('on', b.dataset.gslot === s);
    $('gearList').innerHTML = gearList(record, s, all)
      .map((id) => {
        const d = gearDef(s, id);
        return `<button class="gi${id === cur ? ' on' : ''}" data-gid="${id}" style="--gc:${gearColor(d)}"><i class="sw">${gearIc(s)}</i><b>${d.name}</b>${d.capsule ? `<em>${icon('capsule')}</em>` : ''}${gearNewTag(this.fresh, s, id)}</button>`;
      })
      .join('');
    const d = gearDef(s, cur);
    $('gearDesc').innerHTML =
      `<b>${d.name}</b><span class="gd">◎ ${d.good}</span>${d.bad ? `<span class="bd">△ ${d.bad}</span>` : ''}`;
  },
  pick(id) {
    record.gear[this.slot] = id;
    saveRecord();
    this.paint();
    if (preview.on) {
      preview.show(me.key, true);
      if (this.slot === 'shoes') footBurst(me, CONFIG.gear.stepFx.shop);
    } // キャラ選びの 3D：はきかえて 見せる（くつは 足元に つぶ）
  },
};
$('gearTabs').onclick = (e) => {
  const b = e.target.closest('[data-gslot]');
  if (b) {
    gearPop.slot = b.dataset.gslot;
    gearPop.paint();
  }
};
$('gearList').onclick = (e) => {
  const b = e.target.closest('[data-gid]');
  if (b) gearPop.pick(b.dataset.gid);
};
$('gearOk').onclick = () => gearPop.close();
$('gearPop').addEventListener('click', (e) => {
  if (e.target === $('gearPop')) gearPop.close();
});
const lvTag = (k, small = false) =>
  owned(k) && lvOf(k) > 1
    ? `<i class="lv${lvOf(k) >= CAP.lv.gold ? ' gd' : ''}">${small ? '' : 'Lv'}${lvOf(k)}</i>`
    : '';
const sel = { me: 'yu', cpu: 'random', level: 'normal' };
try {
  const lv = localStorage.getItem('tennis.level');
  if (lv && CONFIG.cpuLevels[lv]) sel.level = lv;
  const s0 = JSON.parse(localStorage.getItem('tennis.sel') || '{}') || {}; // 前に えらんだ キャラ
  if (CHARACTERS[s0.me]) sel.me = s0.me;
  if (s0.cpu === 'random' || CHARACTERS[s0.cpu]) sel.cpu = s0.cpu;
} catch {
  /* 保存できなくても遊べる */
}
if (!canUse(sel.me)) sel.me = 'yu';
if (sel.cpu !== 'random' && !ROSTER.includes(sel.cpu)) sel.cpu = 'random';
const saveSel = () => {
  try {
    localStorage.setItem('tennis.sel', JSON.stringify({ me: sel.me, cpu: sel.cpu }));
  } catch {
    /* 保存できなくても遊べる */
  }
};
let LV = CONFIG.cpuLevels[sel.level]; // CPUのつよさ
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
// キャラ選び（フリーたいせん）：10人の顔のカード（5×2）・えらんだキャラの くわしい（星3つ・とくい・ひっさつ）・あいて・つよさ
//   えらんだキャラは、画面の左に大きく（いまのレンダラーで。コートの自分の場所に立たせて、カメラを前へ）
//   まだ なかまに なっていない キャラは、かげ と カプセルの しるし（相手には えらべる）
function buildPicker() {
  const face = (k, L, sk) => {
    const cl = [L && 'flip', sk && `v-${sk}`].filter(Boolean).join(' ');
    return `<img src="${portraits[k]?.face || ''}" alt=""${cl ? ` class="${cl}"` : ''}>`;
  };
  const card = (k, small) => {
    const c = CHARACTERS[k],
      role = small ? 'cpu' : 'me',
      L = handOf(role, k) === 'L',
      ok = small || canUse(k);
    const nm = !ok ? '？？？' : c.custom ? `<span class="myn">${c.nameParts.join('<wbr>')}</span>` : c.name; // マイせんしゅの 長い 名前は 2行（まえ／うしろ）
    return (
      `<button class="chr${ok ? '' : ' lock'}" data-k="${k}">${face(k, L, !small && ok && skinFor(k))}<div class="nm">${nm}</div>` +
      (small || !ok ? '' : `<div class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</div>`) +
      (ok ? (small ? '' : lvTag(k)) : `<i class="lk">${icon('capsule')}</i>`) +
      '</button>'
    );
  };
  const handBtn = (role, k) => {
    const L = handOf(role, k) === 'L';
    return `<span class="hand ${L ? 'L' : 'R'}" data-hand="${k}" data-role="${role}">${L ? '左きき' : '右きき'} ${icon('swap')}</span>`;
  };
  const info = () => {
    const c = CHARACTERS[sel.me],
      sp = c.special;
    const up = lvOf(sel.me) > 1 ? new Set(CAP.boost[c.type] || []) : new Set(),
      st = (s, n) => `<span>${n} <i>${stars(Math.round(c.stats[s]))}</i>${up.has(s) ? '<em>UP</em>' : ''}</span>`;
    $('pickInfo').innerHTML =
      `<div class="pi"><b>${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>${sel.me === MY ? '<span class="gearChip myEdit" data-myedit="1">なおす</span>' : ''}${lvOf(sel.me) > 1 ? `<span class="lvb">なかよし Lv${lvOf(sel.me)}</span>` : ''}${handBtn('me', sel.me)}${gearUi() ? `<span class="gearChip" data-gearopen="1">${icon('racket')}ギア${record.gearNew.length ? '<i class="gnw">NEW</i>' : ''}</span>` : ''}</div>` +
      `<div class="st">${st('power', 'パワー')} ${st('speed', 'スピード')} ${st('tech', 'テクニック')}</div>` +
      `<div class="gd"><span>とくい：<b>${c.good}</b></span> <span>ひっさつ：<b style="color:${'#' + new THREE.Color(sp.color ?? CONFIG.specialKinds[sp.kind].color).getHexString()}">${sp.name}</b></span></div>` +
      `<div class="sd">${CONFIG.specialKinds[sp.kind].desc}</div>` + // ひっさつの とびかた（12種で ちがう）
      skinRow(); // いろちがい（K-1）
    $('cpuInfo').innerHTML =
      sel.cpu === 'random'
        ? '相手：<b>おまかせ</b>'
        : `相手：<b>${CHARACTERS[sel.cpu].name}</b> ${handBtn('cpu', sel.cpu)}`;
  };
  // いろちがい（K-1・スペシャルカプセル）：もって いる 色が ある キャラだけ。ふつう・ゴールド・ダーク（見た目だけ。強さは そのまま）
  const skinRow = () => {
    const have = CAP.special.skins.filter((v) => (record.skins || []).includes(`${v}.${sel.me}`));
    if (!have.length || !canUse(sel.me)) return '';
    const cur = skinFor(sel.me);
    return `<div class="skins">いろ <button type="button" data-skin=""${!cur ? ' class="on"' : ''}>ふつう</button>${have.map((v) => `<button type="button" data-skin="${v}" class="sk-${v}${cur === v ? ' on' : ''}">${CONFIG.variants[v].name}</button>`).join('')}<small>見た目だけ</small></div>`;
  };
  const cards = () => {
    for (const k of ROSTER) sfx.prepare(`cv_${k}`); // 12人の 掛け声を 先に 読む（登場の 声に 間に合うように。ぜんぶで 約0.3MB）
    // マイせんしゅ（K-3）：つくって いれば いちばん 前。まだ なら おわりに「つくる」
    const keys = meRoster(),
      n = keys.length + (myOn() ? 0 : 1);
    $('pickMe').innerHTML =
      keys.map((k) => card(k)).join('') +
      (myOn()
        ? ''
        : `<button class="chr myNew" data-mynew="1"><i class="tkI">＋</i><div class="nm">マイせんしゅ</div><div class="ty myt">つくる</div></button>`);
    $('pickMe').style.setProperty('--cols', n > 10 ? Math.ceil(n / 2) : Math.min(5, n)); // 4人なら4列・12人なら 6×2・13まいなら 7×2
    $('pickCpu').innerHTML =
      '<button class="chr" data-k="random"><div class="any">？</div><div class="nm">おまかせ</div></button>' +
      ROSTER.map((k) => card(k, true)).join('');
    info();
    mark();
  };
  const mark = () => {
    for (const b of $('pickMe').children) b.classList.toggle('on', b.dataset.k === sel.me);
    for (const b of $('pickCpu').children) b.classList.toggle('on', b.dataset.k === sel.cpu);
    for (const b of $('pickLevel').children) b.classList.toggle('on', b.dataset.level === sel.level);
    // スマホ横：相手（CPU）の 顔は 横に すべらせる 1だん。えらんで いる 顔が 見える ところまで ずらす
    const row = $('pickCpu'),
      on = row.querySelector('.on');
    if (on && row.scrollWidth > row.clientWidth + 2) {
      const r = on.getBoundingClientRect(),
        rr = row.getBoundingClientRect();
      if (r.left < rr.left) row.scrollLeft -= rr.left - r.left + 6;
      else if (r.right > rr.right) row.scrollLeft += r.right - rr.right + 6;
    }
  };
  $('pickLevel').innerHTML = Object.entries(CONFIG.cpuLevels)
    .map(([k, v]) => `<button data-level="${k}">${v.label}</button>`)
    .join('');
  $('pickLevel').onclick = (e) => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    sel.level = b.dataset.level;
    try {
      localStorage.setItem('tennis.level', sel.level);
    } catch {
      /* 保存できなくても遊べる */
    }
    mark();
  };
  // 利き手のボタン（くわしい の行）：そのキャラの利き手を切りかえる。自分・CPU で別々
  const toggleHand = (e) => {
    const h = e.target.closest('[data-hand]');
    if (!h) return false;
    const { role, hand: k } = h.dataset;
    hands[role][k] = handOf(role, k) === 'L' ? 'R' : 'L';
    try {
      localStorage.setItem(HAND_KEY, JSON.stringify(hands));
    } catch {
      /* 保存できなくても遊べる */
    }
    if (role === 'me') preview.show(sel.me, true);
    cards();
    return true;
  };
  const locked = () => toast('なかまカプセルで 出るよ！', 'capsule');
  $('cpuInfo').onclick = toggleHand;
  $('pickInfo').onclick = (e) => {
    const sk = e.target.closest('[data-skin]');
    if (sk) {
      skinSet(record, sel.me, sk.dataset.skin || null);
      saveRecord();
      preview.show(sel.me, true);
      cards();
      return;
    } // いろちがいを かえる
    if (e.target.closest('[data-gearopen]')) gearPop.open();
    else if (e.target.closest('[data-myedit]')) screens.go('my');
    else toggleHand(e);
  };
  $('pickMe').onclick = (e) => {
    if (e.isTrusted) stopRoulette($('rollMe')); // 🎲 おまかせの とちゅうで 手で えらんだ
    const b = e.target.closest('.chr');
    if (!b) return;
    if (b.dataset.mynew) return screens.go('my'); // マイせんしゅを つくる
    if (!canUse(b.dataset.k)) return locked();
    sel.me = b.dataset.k;
    saveSel();
    preview.show(sel.me);
    info();
    mark();
  };
  $('pickCpu').onclick = (e) => {
    const b = e.target.closest('.chr');
    if (!b) return;
    sel.cpu = b.dataset.k;
    saveSel();
    info();
    mark();
  };
  cards();
  return cards;
}
const refreshPicker = buildPicker();
// 🎲 おまかせ（じぶんの キャラ・コート・てんき）：カードを じゅんばんに 光らせて（だんだん ゆっくり）、いまと ちがう ランダムな 1まいで 止まり、その カードを おす
//   カードの 数に かかわらず time 秒で 止まる。コートと てんきは いっしょに 回せる。数字は CONFIG.screens.roulette
//   screen：その 画面を はなれたら やめる。手で カードを おしても やめる（stopRoulette）
function stopRoulette(btn) {
  const r = btn._roll;
  if (!r) return;
  clearTimeout(r.timer);
  btn.classList.remove('spin');
  for (const b of r.items) b.classList.remove('roll');
  btn._roll = null;
}
function roulette(btn, screen, items) {
  if (btn._roll || items.length < 2) return;
  initSound();
  const R = CONFIG.screens.roulette,
    n = items.length;
  const start = Math.max(
    0,
    items.findIndex((b) => b.classList.contains('on')),
  );
  const pool = [...Array(n).keys()].filter((i) => i !== start);
  const end = pool[Math.floor(Math.random() * pool.length)];
  const steps = R.steps + ((((end - start - R.steps) % n) + n) % n); // ちょうど end で 止まる 回数
  const gap = (k) => R.first + (R.last - R.first) * (k / steps) ** 2; // だんだん ゆっくり
  const at = [0]; // k 回めに 光る 時刻（秒）。重い 端末で おくれても、time 秒で 止まるように 時計で きめる
  for (let k = 1; k <= steps; k++) at.push(at[k - 1] + gap(k));
  const scale = R.time / at[steps],
    t0 = performance.now();
  let k = 0;
  const r = (btn._roll = { items, timer: 0 });
  btn.classList.add('spin');
  const step = () => {
    if (screens.current !== screen) return stopRoulette(btn);
    const now = (performance.now() - t0) / 1000;
    const k0 = k;
    while (k < steps && at[k] * scale <= now) k++;
    const i = (start + k) % n;
    for (const b of items) b.classList.toggle('roll', b === items[i]);
    if (k !== k0) sfx.tick();
    if (k < steps) {
      r.timer = setTimeout(step, Math.max(0, at[k] * scale - now) * 1000);
      return;
    }
    r.timer = setTimeout(() => {
      stopRoulette(btn);
      if (screens.current === screen) {
        items[i].click();
        sfx.chance();
      }
    }, R.hold * 1000);
  };
  step();
}
$('rollMe').onclick = () =>
  roulette(
    $('rollMe'),
    'free',
    [...$('pickMe').children].filter((b) => canUse(b.dataset.k)),
  );
// キャラ選びの3D：自分のキャラを コートの自分の場所に立たせて、ゆっくり左右に向きをかえる。画面のあいた所を ゆびで よこに なぞると回る
const preview = {
  on: false,
  spin: 0,
  t: 0,
  drag: null,
  start(key = sel.me, variant = null, skin = undefined) {
    if (G.match || G.phase !== 'title') clearCourt();
    this.on = true;
    this.spin = 0;
    this.t = 0;
    this.show(key, false, variant, skin);
  },
  stop() {
    this.on = false;
    me.spinY = 0;
    me.lookAt = null;
    entrance.stop();
    bubble.hide();
  },
  show(key, quiet = false, variant = null, skin = undefined) {
    // variant：ずかんの ボス（ゴールド・ダーク）・skin：いろちがい（null：ふつうの 色。わたさない ときは つかう 色）
    entrance.stop();
    bubble.hide();
    me.pos.set(0, 0, HALF_L + 0.6);
    me.vel.set(0, 0, 0);
    me.target.copy(me.pos);
    setChar(me, key, variant, null, null, skin);
    if (!quiet) entrance.play(me); // 台座へ 登場 → 決めポーズ（js/entrance.js）
    this.t = 0;
  },
  update(dt) {
    this.t += dt;
    if (!this.drag) this.spin *= Math.exp(-dt * 0.8); // はなすと、正面へゆっくりもどる
    me.spinY = this.spin + Math.sin(this.t * 0.6) * CONFIG.screens.preview.sway;
    if (!me.char.actName() && !entrance.busy) me.char.holdPose(SHOW_POSE, true); // 決めポーズのあとは、ラケットを横で立てて見せる（構えだと、前から見て顔にかかる）
  },
};
$('free').addEventListener('pointerdown', (e) => {
  if (e.target === $('free')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
});
window.addEventListener('pointermove', (e) => {
  if (preview.drag) preview.spin = preview.drag.s + (e.clientX - preview.drag.x) * 0.012;
});
window.addEventListener('pointerup', (e) => {
  const d = preview.drag;
  preview.drag = null;
  // つつく：指が ほとんど 動かず、すぐ はなした ときだけ（なぞって 回すのと 区別する）
  if (
    d &&
    preview.on &&
    Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 &&
    performance.now() - d.at < 450 &&
    overChar(e.clientX, e.clientY)
  ) {
    preview.spin = d.s;
    const text = entrance.poke(me, performance.now() / 1000);
    if (text) {
      bubble.show(text);
      bus.emit('poke', { key: me.key });
    }
  }
});
// 画面の (x, y) が 台座の キャラの 上か（足から 頭までの たての はばと、その 半分ほどの よこはば。小さい子の 指でも 当たるよう 広め）
const pv1 = new THREE.Vector3(),
  pv2 = new THREE.Vector3();
function overChar(x, y) {
  const r = me.char.root.position,
    h = 1.8 * (me.size || 1) * (me.info.height || 1),
    W = window.innerWidth,
    H = window.innerHeight;
  pv1.set(r.x, r.y, r.z).project(camera);
  pv2.set(r.x, r.y + h, r.z).project(camera);
  const bot = ((1 - pv1.y) / 2) * H,
    top = ((1 - pv2.y) / 2) * H,
    cx = ((pv1.x + 1) / 2) * W,
    w = (bot - top) * 0.32 + 24;
  return y > top - 24 && y < bot + 12 && Math.abs(x - cx) < w;
}
// つつくと 出る ふきだし（キャラの 頭の上。CONFIG.entrance.poke.bubble 秒）
const bubble = {
  t: 0,
  // show：出るたびに ぽよん（animation を はじめから）
  show(text) {
    const el = $('bubble');
    el.textContent = text;
    el.style.display = 'block';
    el._hw = 0;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    this.t = CONFIG.entrance.poke.bubble;
    this.place();
  },
  hide() {
    this.t = 0;
    $('bubble').style.display = 'none';
  },
  place() {
    const r = me.char.root.position;
    placeOver($('bubble'), r.x, r.y + 2.05 * (me.size || 1) * (me.info.height || 1), r.z);
  },
  update(dt) {
    if (this.t <= 0) return;
    if ((this.t -= dt) <= 0 || !preview.on) this.hide();
    else this.place();
  },
};

// コート＆てんき：3つずつのカード。おすと、うしろの 3D（コートの色・空・光）が すぐ かわる。ゆうがた・よるの空は ここで読む
//   「しあい スタート」は、読みおわってから（試合の前に読みおえる。試合のとちゅうで止まらない）
const STAGE_KEY = 'tennis.stage';
const stageSel = { court: 'hard', weather: 'sunny' };
try {
  const s0 = JSON.parse(localStorage.getItem(STAGE_KEY) || '{}') || {};
  if (COURTS[s0.court]) stageSel.court = s0.court;
  if (WEATHERS[s0.weather] && !WEATHERS[s0.weather].only) stageSel.weather = s0.weather;
} catch {
  /* 保存できなくても遊べる */
}
let stageLoading = 0;
function paintStage() {
  for (const b of $('pickCourt').children) b.classList.toggle('on', b.dataset.court === stageSel.court);
  for (const b of $('pickWeather').children) b.classList.toggle('on', b.dataset.weather === stageSel.weather);
  // うちゅう：天気は えらべない（カードを うすく・おまかせも 止める）。ほかの コートに もどすと 前の 天気に もどる
  const noWx = !!COURTS[stageSel.court]?.weather;
  $('pickWeather').classList.toggle('lock', noWx);
  $('rollWeather').disabled = noWx;
  $('wxNote').hidden = !noWx;
  $('stageGo').classList.toggle('wait', stageLoading > 0);
  $('stageGo').textContent = stageLoading > 0 ? 'じゅんび中…' : 'しあい スタート！';
  paintFesta();
}
function applyStage() {
  try {
    localStorage.setItem(STAGE_KEY, JSON.stringify(stageSel));
  } catch {
    /* 保存できなくても遊べる */
  }
  stageLoading++;
  paintStage();
  return stage.set(stageSel).finally(() => {
    stageLoading--;
    paintStage();
  });
}
function enterStage() {
  if (G.match || G.phase !== 'title') clearCourt();
  $('pickCourt').innerHTML = Object.entries(COURTS)
    .map(
      ([k, c]) =>
        `<button class="tile" data-court="${k}"><i class="sw" style="--sw:${cssColor(c.swatch)}"></i><b>${c.name}</b><small>${c.sub}</small></button>`,
    )
    .join('');
  $('pickWeather').innerHTML = pickWeathers()
    .map((k) => [k, WEATHERS[k]])
    .map(
      ([k, w]) =>
        `<button class="tile${w.happen ? ' hap' : ''}" data-weather="${k}"><i class="ic">${icon(w.icon)}</i><b>${w.name}</b>${w.sub ? `<small>${w.sub}</small>` : ''}</button>`,
    )
    .join(''); // 2だんめは ハプニング天気（ひとこと つき）
  applyStage();
}
$('pickCourt').onclick = (e) => {
  if (e.isTrusted) stopRoulette($('rollCourt'));
  const b = e.target.closest('[data-court]');
  if (b) {
    stageSel.court = b.dataset.court;
    applyStage();
  }
};
$('pickWeather').onclick = (e) => {
  if (e.isTrusted) stopRoulette($('rollWeather'));
  const b = e.target.closest('[data-weather]');
  if (b) {
    stageSel.weather = b.dataset.weather;
    applyStage();
  }
};
$('rollCourt').onclick = () => roulette($('rollCourt'), 'stage', [...$('pickCourt').children]);
$('rollWeather').onclick = () =>
  !$('rollWeather').disabled && roulette($('rollWeather'), 'stage', [...$('pickWeather').children]);
$('stageGo').addEventListener('click', async () => {
  if (screens.current !== 'stage') return;
  await stage.ready;
  if (screens.current === 'stage') startMatch(pendingFormat);
});
window.__game.stage = stage;
window.__game.weather = weather;
window.__game.space = space; // 動作確認用

// ---------- チャンピオン・タワー（10かい。5かい・10かいは ボス）----------
// 地図：下が1かい、上が10かい（フィーバーカップ けっしょう）。いまの階・のぼった階・まだの階。まだ行っていないボスは「？？？」
// 保存（この端末）：いまの階・ゆうしょうの数（まけても つよさは かわらない。前の 版の「階ごとの 負けの 数」は 読んだら すてる）
const TOWER_KEY = 'tennis.tower';
const tower = { floor: 1, clears: 0 };
try {
  Object.assign(tower, JSON.parse(localStorage.getItem(TOWER_KEY) || '{}') || {});
} catch {
  /* 保存できなくても遊べる */
}
tower.floor = Math.min(TOWER.length, Math.max(1, Math.floor(tower.floor) || 1));
delete tower.lose;
tower.top = Math.max(tower.top || 0, tower.floor - 1, tower.clears ? TOWER.length : 0); // 勝った いちばん上の かい（ずかんの ボス・トロフィー）
const saveTower = () => {
  try {
    localStorage.setItem(TOWER_KEY, JSON.stringify(tower));
  } catch {
    /* 保存できなくても遊べる */
  }
};
const towerFloor = () => TOWER[tower.floor - 1];
const bossWord = (f) => (f.mid ? '中ボス' : 'ボス'); // ちゅうボス：きょだい・ぼうそう（1ゲーム）
const towerLV = (f) => ({
  ...towerLevel(f.level),
  label: `${f.floor}階`,
  vs: f.boss ? bossWord(f) : `タワー ${f.floor}階`,
});
const fmtName = { game1: '1ゲーム', game3: '3ゲーム先取', set1: '1セット' };
const hidden = (f) => f.boss && f.floor >= tower.floor; // まだ勝っていないボスは ひみつ（らんにゅうで わかる）
let towerLoading = 0;
function paintTower({ climb = false } = {}) {
  const cur = tower.floor;
  $('towerCups').innerHTML = tower.clears ? `${icon('cup')}×${tower.clears}` : '';
  $('towerList').innerHTML = TOWER.slice()
    .reverse()
    .map((f) => {
      const key = towerCpu(f, meNow()),
        c = CHARACTERS[key],
        V = CONFIG.variants[f.variant],
        hide = hidden(f);
      const cls = [
        'fl',
        f.boss ? `boss ${f.variant}` : '',
        f.floor < cur ? 'done' : '',
        f.floor === cur ? 'now' : '',
        climb && f.floor === cur - 1 ? 'justDone' : '',
        climb && f.floor === cur ? 'arrive' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const img = `<img src="${portraits[key]?.face || ''}" alt="" class="${hide ? 'hide' : f.variant ? `v-${f.variant}` : ''}">`;
      const sub = f.final
        ? `フィーバーカップ 決勝 ${icon('cup')}`
        : f.hp
          ? `${bossWord(f)}・HP バトル`
          : f.boss
            ? bossWord(f)
            : '';
      return (
        `<div class="${cls}"><b class="no">${f.floor}<small>階</small></b>${img}<span class="nm">${hide ? '？？？' : V ? `${V.name}${c.name}` : c.name}${sub ? `<small>${sub}</small>` : ''}</span>` +
        `<span class="gr">${hide ? '' : gearChips(f.gear)}</span>` + // CPU の ギア（G-2b）
        `<i class="sw" style="--sw:${cssColor(COURTS[f.court].swatch)}"></i><i class="wi">${icon(WEATHERS[f.weather].icon)}</i>` +
        `<span class="st">${f.floor < cur ? icon('check') : f.floor === cur ? '今' : ''}</span></div>`
      );
    })
    .join('');
  // つぎの あいて
  const f = towerFloor(),
    key = towerCpu(f, meNow()),
    hide = hidden(f),
    V = CONFIG.variants[f.variant];
  gearPre(f.gear);
  $('towerNext').innerHTML =
    `<img src="${portraits[key]?.face || ''}" alt="" class="${hide ? 'hide' : ''}">` +
    `<div><b>${f.floor}階：${hide ? '？？？' : V ? `${V.name}${CHARACTERS[key].name}` : CHARACTERS[key].name}</b>` +
    `<small>${COURTS[f.court].name}・${WEATHERS[f.weather].name}・${f.hp ? 'ボス HP バトル' : fmtName[f.format] || ''}</small>` +
    `${hide ? `<small class="bossNote">${bossWord(f)}の 階！ だれが 来るかな？</small>` : f.gear ? `<small class="gchs">${gearChips(f.gear, true)}</small>` : ''}</div>`;
  // じぶんの キャラ（つかえる キャラだけ）＋ へんしんチケット
  $('towerMe').innerHTML = meBtns();
  $('towerGo').classList.toggle('wait', towerLoading > 0);
  $('towerGo').textContent = towerLoading > 0 ? 'じゅんび中…' : `${f.floor}階に ちょうせん！`;
}
function enterTower(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  // コート・てんきは、その階のもの（ゆうがた・よるの空は ここで読む。フリーたいせんの えらんだものは かえない）
  const f = towerFloor();
  towerLoading++;
  stage.set({ court: f.court, weather: f.weather }).finally(() => {
    towerLoading--;
    if (screens.current === 'tower') paintTower();
  });
  paintTower(params);
  if (params.climb)
    setTimeout(() => {
      if (screens.current === 'tower') sfx.towerUp();
    }, 250);
  if (params.champion) {
    sfx.charge();
    toast('フィーバーカップ ゆうしょう！ おめでとう！', 'cup');
  }
  $('towerList').querySelector('.now')?.scrollIntoView({ block: 'center' });
}
$('towerMe').onclick = (e) => {
  if (mePick(e)) paintTower();
};
$('towerGo').addEventListener('click', async () => {
  if (screens.current !== 'tower') return;
  await stage.ready;
  if (screens.current === 'tower') startTower();
});
function startTower() {
  const f = towerFloor();
  towerTk = tkTake(); // へんしんチケット（えらんで いれば）。この しあい だけ
  const meKey = towerTk ? towerTk.k : sel.me;
  startMatch(f.format, {
    floor: f,
    me: meKey,
    meVariant: towerTk?.v,
    cpu: towerCpu(f, meKey),
    variant: f.variant,
    lv: towerLV(f),
  });
}
// 試合のあと（showOver）：勝ったら1つのぼる（10かいで勝ったら ゆうしょう → 1かいから）。負けたら その階に もう一度
function towerResult(won) {
  const f = towerRun;
  if (won) {
    tower.top = Math.max(tower.top || 0, f.floor);
    if (f.final) {
      tower.clears = (tower.clears || 0) + 1;
      tower.floor = 1;
    } else tower.floor = f.floor + 1;
  }
  saveTower();
  if (won)
    return f.final
      ? `${icon('cup')} フィーバーカップ ゆうしょう！<small>タワーの てっぺん だよ。おめでとう！</small>`
      : `<span class="tw">▲ 次は ${f.floor + 1}階！</span>`;
  return `<small>${f.floor}階から もう一度 できるよ</small>`;
}
window.__game.tower = { state: tower, TOWER, start: startTower, save: saveTower }; // 動作確認用

// ---------- トーナメント（8人・3しあいで ゆうしょう。カップ3つ。js/tournament.js・js/stages.js の CUPS）----------
// 画面（'cup'）：やぐらの表・カップを えらぶ・じぶんの キャラ・「スタート」。しあいの あとは いつも ここへ もどって、かち上がりを 見せる
// ゆうしょうの かずは record.cups（{ rookie: 1, ... }）。とちゅうの トーナメントは メモリだけ（ページを とじると さいしょから）
let cupRun = null; // いまの トーナメント。おわっても、つぎを えらぶまで のこす（だれが ゆうしょう したかを 見せる）
let cupSel = null; // えらんでいる カップの id
let cupLoading = 0,
  cupAnim = 0;
const cupOf = (id) => CUPS.find((c) => c.id === id) || CUPS[0];
const cupWins = (id) => record.cups?.[id] || 0;
const cupOpen = (c) => unlockAll || !c.need || cupWins(c.need) > 0;
const cupFaces = (k) => portraits[k]?.face || '';
const fmtShort = { game1: '1ゲーム', game3: '3ゲーム先取', set1: '1セット' };
function paintCupGo() {
  const run = cupRun,
    live = run && !run.done;
  $('cupGo').classList.toggle('wait', cupLoading > 0 || cupAnim > 0);
  $('cupGo').textContent = cupAnim
    ? '組み合わせ…'
    : cupLoading
      ? 'じゅんび中…'
      : live
        ? 'しあい スタート！'
        : run
          ? 'もう一度！'
          : 'スタート！'; // 回の なまえは 上の「つぎの あいて」に
}
function paintCup() {
  const run = cupRun,
    live = !!run && !run.done,
    cup = cupOf(run ? run.cup : cupSel);
  $('cupBracket').innerHTML = bracketSVG(run, { face: cupFaces, me: run ? run.me : sel.me, cup });
  if (run) run.fresh = []; // いま かわった ところは 1回だけ ぽんと 出す
  $('cupPick').style.display = live ? 'none' : '';
  $('cupNext').style.display = live ? '' : 'none';
  $('cupQuit').style.display = live ? '' : 'none';
  $('cupCups').innerHTML = CUPS.map((c) => {
    const open = cupOpen(c),
      n = cupWins(c.id);
    return (
      `<button class="cupT${c.id === cupSel ? ' on' : ''}${open ? '' : ' lock'}" data-cup="${c.id}" style="--cc:${c.color}"><i>${icon(open ? c.icon : 'lock')}</i><b>${c.name.replace('カップ', '<wbr>カップ')}</b>` +
      `<small>${open ? `${COURTS[c.court].name}・${WEATHERS[c.weather].name}${n ? `　${icon(c.icon)}×${n}` : ''}` : `${cupOf(c.need).name.replace('カップ', '')}で ゆうしょう したら`}</small></button>`
    );
  }).join('');
  $('cupMe').innerHTML = meBtns();
  if (live) {
    const k = opponentOf(run),
      R = roundOf(run),
      g = cupGear(run);
    gearPre(g);
    $('cupNext').innerHTML =
      `<div class="pickLabel">次の 相手（${R.name}）</div><div class="cn"><img src="${cupFaces(k)}" alt=""><div><b>${CHARACTERS[k].name}</b><small>${fmtShort[R.format]}</small>${g ? `<small class="gchs">${gearChips(g, true)}</small>` : ''}</div></div>`;
  }
  $('cupMsg').innerHTML = !run
    ? ''
    : run.champ === run.me
      ? `${icon(cup.icon)} あなたの ゆうしょう！`
      : run.done
        ? `${CHARACTERS[run.champ].name}の ゆうしょう`
        : '';
  paintCupGo();
}
// その カップの コート・てんきを 読む（読みおわるまで「じぶんの しあい」は はじめない）
function loadCupStage() {
  const c = cupOf(cupRun && !cupRun.done ? cupRun.cup : cupSel);
  cupLoading++;
  stage.set({ court: c.court, weather: c.weather }).finally(() => {
    cupLoading--;
    if (screens.current === 'cup') paintCupGo();
  });
}
function enterCup(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  const open = CUPS.filter(cupOpen);
  if (!cupSel || !cupOpen(cupOf(cupSel))) cupSel = (open.find((c) => !cupWins(c.id)) || open.at(-1)).id; // まだ ゆうしょう していない カップから
  loadCupStage();
  paintCup();
  if (params.after === 'win')
    setTimeout(() => {
      if (screens.current === 'cup') sfx.towerUp();
    }, 250);
  if (params.after === 'champ') {
    sfx.charge();
    toast(`${cupOf(cupRun.cup).name} ゆうしょう！ おめでとう！`, cupOf(cupRun.cup).icon);
  }
}
$('cupCups').onclick = (e) => {
  const b = e.target.closest('[data-cup]');
  if (!b || cupAnim) return;
  const c = cupOf(b.dataset.cup);
  if (!cupOpen(c)) {
    toast(`${cupOf(c.need).name}で ゆうしょう すると 遊べるよ！`);
    return;
  }
  cupSel = c.id;
  if (cupRun?.done) cupRun = null; // まえの けっかは けして、あたらしい カップの やぐらに
  loadCupStage();
  paintCup();
};
$('cupMe').onclick = (e) => {
  if (cupAnim) return;
  const p = mePick(e);
  if (!p) return;
  if (p !== 'ui' && cupRun?.done) cupRun = null;
  paintCup();
};
$('cupQuit').onclick = () => {
  if (!cupAnim) {
    tkBack(cupRun?.tk);
    cupRun = null;
    paintCup();
  }
}; // まだ しあいが 1つも おわって いない チケットは もどす
$('cupGo').addEventListener('click', async () => {
  if (screens.current !== 'cup' || cupAnim) return;
  if (!cupRun || cupRun.done) {
    drawCup();
    return;
  }
  await stage.ready;
  if (screens.current === 'cup' && !cupAnim) startCup();
});
// くみあわせ：あいての 顔が くるくる かわって、きまる（CONFIG.tournament.shuffle 秒）
function drawCup() {
  const tk = tkTake(),
    meKey = tk ? tk.k : sel.me; // へんしんチケット：この トーナメントの あいだ ずっと
  const pool = ROSTER.filter((k) => k !== meKey); // 相手は 12人 みんな
  cupRun = newRun(cupSel, meKey, pool);
  cupRun.tk = tk;
  cupAnim = 1;
  paintCupGo();
  $('cupPick').style.display = 'none';
  const fake = { ...cupRun, list: [cupRun.list[0].slice()], fresh: [] },
    cup = cupOf(cupSel);
  const t0 = performance.now();
  let n = 0;
  const step = () => {
    if (screens.current !== 'cup') {
      cupAnim = 0;
      return;
    }
    if (performance.now() - t0 < CONFIG.tournament.shuffle * 1000) {
      for (let i = 1; i < 8; i++) fake.list[0][i] = pool[Math.floor(Math.random() * pool.length)];
      $('cupBracket').innerHTML = bracketSVG(fake, { face: cupFaces, me: sel.me, cup });
      if (n++ % 2 === 0) sfx.tap();
      setTimeout(step, 90);
      return;
    }
    cupAnim = 0;
    cupRun.fresh = cupRun.list[0].map((_, i) => `0:${i}`);
    sfx.chance();
    paintCup();
  };
  step();
}
// 次の 相手の ギア（G-2b）：カップの 回ごとの 枠（CUPS の gear）× その キャラに にあう ギア
const cupGear = (run) => cpuGear(opponentOf(run), cupOf(run.cup).gear?.[run.round] || 0);
function startCup() {
  const run = cupRun,
    cup = cupOf(run.cup),
    r = run.round,
    R = ROUNDS[r];
  const lv = { ...towerLevel(cup.levels[r]), label: R.name, vs: `${cup.name} ${R.name}` };
  startMatch(R.format, {
    cup: run,
    me: run.me,
    meVariant: run.tk?.v,
    cpu: opponentOf(run),
    lv,
    cpuGear: cupGear(run),
    bgm: r === ROUNDS.length - 1 ? 'boss' : null,
  });
}
// 試合のあと（showOver）：かち上がり・ほかの しあいを きめる。ゆうしょうしたら record.cups に 数える
function cupResult(won) {
  const run = cupPlay,
    cup = cupOf(run.cup);
  playResult(run, won);
  if (run.champ === run.me) {
    record.cups = record.cups || {};
    record.cups[cup.id] = (record.cups[cup.id] || 0) + 1;
    saveRecord();
    const nx = CUPS.find((c) => c.need === cup.id);
    return `${icon(cup.icon)} ${cup.name} ゆうしょう！<small>${nx && record.cups[cup.id] === 1 ? `${nx.name}が 遊べるように なったよ` : 'おめでとう！'}</small>`;
  }
  if (won) return `<span class="tw">▲ 次は ${roundOf(run).name}！</span>`;
  return `<small>トーナメントは ここまで。${CHARACTERS[run.champ].name}が ゆうしょう したよ</small>`;
}
window.__game.cup = {
  get run() {
    return cupRun;
  },
  set run(v) {
    cupRun = v;
  },
  start: startCup,
  CUPS,
  playResult,
}; // 動作確認用

// ---------- サバイバル（かちぬき。CONFIG.survival）----------
// 画面（'surv'）：ハート・勝ちぬいた 数・次の 相手（ルーレットで きまる）・自分の キャラ・「スタート」。しあいの あとは いつも ここへ もどる
// ・1ゲームの しあいを つづける。負けると ハートが 1つ へる。0に なったら おしまい。つよさは 勝つほど 上がる（towerLevel）
// ・次の 相手は まだ 会っていない キャラから じゅんに（ぜんいんと 会ったら また さいしょから）。コート・天気は くじ（さいしょの calm しあいは ハプニング天気なし）
// ・5人目・10人目…は ボス（ゴールド・ダーク。らんにゅうの 演出）。勝つと ハートが 1つ もどる
// ・ベスト（勝ちぬいた 数）は record.survBest。とちゅうの サバイバルは メモリだけ（ページを とじると さいしょから）
// ・しあいを やめた（quit）ときは、同じ 相手・コート・天気の まま ここへ もどる（ハートは へらない）
let survRun = null; // { me, wins, hearts, next（次の 相手：{ n, cpu, variant, boss, court, weather }）, bag（まだ 会っていない キャラ）, over, newBest, fx（ハートの うごき：'lost'・'gain'） }
let survSpinning = 0,
  survLoading = 0;
const SU = CONFIG.survival;
const survBest = () => record.survBest || 0;
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const survNew = (me) => ({
  me,
  wins: 0,
  hearts: SU.hearts,
  next: null,
  bag: [],
  over: false,
  newBest: false,
  fx: null,
});
function survPickNext(run) {
  const n = run.wins + 1,
    B = SU.boss,
    boss = n % B.every === 0;
  if (!run.bag.length) {
    run.bag = ROSTER.filter((k) => k !== run.me);
    for (let i = run.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [run.bag[i], run.bag[j]] = [run.bag[j], run.bag[i]];
    }
  }
  const weathers = pickWeathers().filter((w) => n > SU.calm || !WEATHERS[w].happen),
    court = pickOne(Object.keys(COURTS));
  const happen = !boss && n > SU.calm && Math.random() < HC.surv ? happenFor(court) : null; // イベント球：ときどき 4つめの 枠（ボスの しあいは なし）
  const cpu = run.bag.pop(),
    gear = cpuGear(cpu, boss || n >= SU.gear.shoes ? 2 : n >= SU.gear.racket ? 1 : 0); // 相手の ギア（G-2b）
  return {
    n,
    cpu,
    gear,
    boss,
    variant: boss ? B.variants[(n / B.every - 1) % B.variants.length] : null,
    court,
    weather: weatherFor(court, pickOne(weathers)),
    happen,
  }; // うちゅうの 天気は うちゅう
}
// CPU の つよさ：はじめ → 1人 勝つごとに ふえる（いちばん 上まで）。ボスは すこし つよい
const survLV = (nx) => {
  const L = SU.level,
    x = Math.min(L[2], L[0] + L[1] * (nx.n - 1)) + (nx.boss ? SU.boss.level : 0);
  return { ...towerLevel(x), label: `${nx.n}人目`, vs: nx.boss ? 'サバイバル ボス' : `サバイバル ${nx.n}人目` };
};
function paintSurvNext(fake = null) {
  const nx = fake || survRun?.next,
    el = $('survNext');
  if (!nx) {
    el.className = '';
    el.innerHTML = `<i class="q">？</i><b>？？？</b><div class="sp"><span>コート ？</span><span>天気 ？</span></div>`;
    return;
  }
  const V = !fake && CONFIG.variants[nx.variant],
    c = CHARACTERS[nx.cpu],
    W = WEATHERS[nx.weather];
  if (!fake) gearPre(nx.gear);
  el.className = fake ? 'spin' : nx.boss ? 'boss' : '';
  el.innerHTML =
    `<img src="${portraits[nx.cpu]?.face || ''}" alt="" class="${V ? `v-${nx.variant}` : ''}">` +
    `<b>${nx.n}人目：${V ? `${V.name}${c.name}` : c.name}</b>` +
    `<div class="sp"><span>${COURTS[nx.court].name}</span><span>${icon(W.icon)} ${W.name}</span>${V ? `<span>${icon('crown')} ボス</span>` : ''}${nx.happen ? `<span class="hap">${icon(HAPPENINGS[nx.happen].icon)} ${HAPPENINGS[nx.happen].name}</span>` : ''}` +
    `${!fake && nx.gear ? `<span class="gr">${gearChips(nx.gear, true)}</span>` : ''}</div>`;
}
function paintSurvGo() {
  const run = survRun,
    live = !!run && !run.over;
  $('survGo').classList.toggle('wait', survSpinning > 0 || survLoading > 0);
  $('survGo').textContent = survSpinning
    ? 'ルーレット…'
    : survLoading
      ? 'じゅんび中…'
      : live
        ? run.next
          ? 'しあい スタート！'
          : '次の 相手を きめる！'
        : run
          ? 'もう一度 ちょうせん！'
          : 'スタート！';
}
function paintSurv() {
  const run = survRun,
    live = !!run && !run.over,
    S = SU;
  $('survBest').textContent = survBest() ? `ベスト ${survBest()}人` : '';
  const hearts = run ? run.hearts : S.hearts;
  $('survHearts').innerHTML = Array.from(
    { length: S.hearts },
    (_, i) =>
      `<i class="${i < hearts ? 'on' : ''}${run?.fx === 'lost' && i === hearts ? ' lost' : run?.fx === 'gain' && i === hearts - 1 ? ' gain' : ''}">♥</i>`,
  ).join('');
  $('survWins').innerHTML = `${run ? run.wins : 0}人<small>勝ちぬき</small>`;
  $('survPick').style.display = live ? 'none' : '';
  $('survQuit').style.display = live && (run.wins > 0 || run.hearts < S.hearts) ? '' : 'none';
  $('survMe').innerHTML = meBtns();
  paintSurvNext();
  $('survNext').style.display = $('survNextL').style.display = run?.over ? 'none' : ''; // おしまい：次の 相手は 出さない
  $('survMsg').innerHTML = !run
    ? `ハートが なくなるまで、何人 勝ちぬけるかな？<small>1ゲームずつ。${SU.boss.every}人ごとに ボスが 来るよ</small>`
    : run.over
      ? `おしまい！ ${run.wins}人 勝ちぬき${run.newBest ? '　ベスト きろく！' : ''}<small>もう一度 ちょうせん してみよう</small>`
      : run.next?.boss
        ? 'ボスが 来た！ 勝つと ハートが 1つ もどる'
        : run.next?.happen
          ? `ハプニング！ 勝つと コイン ＋${CC.happen}`
          : '';
  paintSurvGo();
}
// その しあいの コート・天気を 読む（読みおわるまで しあいは はじめない）
function loadSurvStage() {
  const nx = survRun?.next;
  if (!nx) return;
  survLoading++;
  paintSurvGo();
  stage.set({ court: nx.court, weather: nx.weather }).finally(() => {
    survLoading--;
    if (screens.current === 'surv') paintSurvGo();
  });
}
// 次の 相手・コート・天気の ルーレット（顔・コート・天気が くるくる かわって、だんだん ゆっくり → きまる）
function survSpin() {
  const run = survRun;
  if (!run || run.over || run.next || survSpinning) return;
  initSound();
  const nx = survPickNext(run),
    R = SU.spin;
  const pool = ROSTER.filter((k) => k !== run.me),
    courts = Object.keys(COURTS),
    weathers = pickWeathers();
  const at = [0]; // k 回めに かわる 時刻（秒）。重い 端末で おくれても time 秒で きまるように 時計で きめる
  for (let k = 1; k <= R.steps; k++) at.push(at[k - 1] + R.first + (R.last - R.first) * (k / R.steps) ** 2);
  const scale = R.time / at[R.steps],
    t0 = performance.now();
  let k = 0;
  survSpinning = 1;
  paintSurv();
  const step = () => {
    if (screens.current !== 'surv' || survRun !== run) {
      survSpinning = 0;
      run.bag.push(nx.cpu);
      return;
    } // とちゅうで ほかの 画面へ：もどったら もう一度
    const now = (performance.now() - t0) / 1000,
      k0 = k;
    while (k < R.steps && at[k] * scale <= now) k++;
    if (k < R.steps) {
      if (k !== k0) {
        const c = pickOne(courts);
        paintSurvNext({
          n: nx.n,
          cpu: pickOne(pool),
          court: c,
          weather: weatherFor(c, pickOne(weathers)),
          happen: nx.happen ? happenFor(c) : null,
        });
        sfx.tick();
      } // ハプニングの 枠は、ある ときだけ 回る
      setTimeout(step, Math.max(0, at[k] * scale - now) * 1000);
      return;
    }
    survSpinning = 0;
    run.next = nx;
    paintSurv();
    $('survNext').classList.add('land');
    if (nx.boss || nx.happen) sfx.charge();
    else sfx.chance();
    loadSurvStage();
  };
  step();
}
function enterSurv(params = {}) {
  if (G.match || G.phase !== 'title') clearCourt();
  paintShowcase();
  const run = survRun;
  paintSurv();
  if (run) run.fx = null; // ハートの うごきは 1回だけ
  if (params.after === 'win') {
    setTimeout(() => {
      if (screens.current === 'surv') sfx.towerUp();
    }, 250);
    $('survWins').classList.add('up');
  }
  if (params.after === 'over' && run?.newBest) {
    sfx.charge();
    toast(`ベスト きろく！ ${run.wins}人 勝ちぬき！`, 'medal');
  }
  if (run && !run.over && !run.next)
    setTimeout(
      () => {
        if (screens.current === 'surv' && survRun === run) survSpin();
      },
      params.after ? 1000 : 350,
    ); // 次の 相手を きめる
  else if (run?.next && !run.over) loadSurvStage(); // その コート・天気に もどす（ほかの 画面で かわったかも）
}
$('survMe').onclick = (e) => {
  if (survSpinning) return;
  const p = mePick(e);
  if (!p) return;
  if (p !== 'ui' && survRun?.over) survRun = null; // まえの けっかは けして、あたらしい キャラで
  paintSurv();
};
$('survQuit').onclick = () => {
  if (!survSpinning) {
    tkBack(survRun?.tk);
    survRun = null;
    paintSurv();
  }
};
$('survGo').addEventListener('click', async () => {
  if (screens.current !== 'surv' || survSpinning) return;
  if (!survRun || survRun.over) {
    const tk = tkTake();
    survRun = survNew(tk ? tk.k : sel.me);
    survRun.tk = tk;
    survSpin();
    return;
  } // へんしんチケット：この サバイバルの あいだ ずっと
  if (!survRun.next) {
    survSpin();
    return;
  }
  await stage.ready;
  if (screens.current === 'surv' && !survSpinning && survRun?.next) startSurv();
});
function startSurv() {
  const run = survRun,
    nx = run.next;
  startMatch(SU.format, {
    surv: run,
    me: run.me,
    meVariant: run.tk?.v,
    cpu: nx.cpu,
    variant: nx.variant,
    lv: survLV(nx),
    cpuGear: nx.gear,
    bgm: nx.boss ? 'boss' : null,
    warn: nx.boss,
    happen: nx.happen,
  });
}
// 試合のあと（showOver）：勝ちぬいた 数・ハート・ベスト
function survResult(won) {
  const run = survPlay,
    nx = run.next,
    S = SU;
  run.next = null;
  if (won) {
    run.wins++;
    const heal = nx.boss ? Math.min(S.boss.heal, S.hearts - run.hearts) : 0;
    run.hearts += heal;
    run.fx = heal ? 'gain' : null;
    if (run.wins > survBest()) {
      record.survBest = run.wins;
      saveRecord();
      run.newBest = true;
    } // ベストは とちゅうでも 覚える
    return `<span class="tw">▲ ${run.wins}人 勝ちぬき！</span>${heal ? '<small>ボスに 勝った！ ハートが 1つ もどったよ</small>' : ''}`;
  }
  run.hearts--;
  run.fx = 'lost';
  if (run.hearts > 0) return `<small>ハートが へった… のこり ${run.hearts}つ</small>`;
  run.over = true;
  return `サバイバル おしまい！ ${run.wins}人 勝ちぬき${run.newBest ? '<small>ベスト きろく！ おめでとう！</small>' : survBest() ? `<small>ベストは ${survBest()}人</small>` : ''}`;
}
window.__game.surv = {
  get run() {
    return survRun;
  },
  set run(v) {
    survRun = v;
  },
  start: startSurv,
  spin: survSpin,
  level: survLV,
  pickNext: survPickNext,
}; // 動作確認用

// ---------- れんしゅう（マトあて・100かいラリー）----------
// あいては ロボマル（CONFIG.practice。自分が ロボマルなら ハル）。コートは ハード・はれ。しあいの かち には 数えない
// マトあて：ロボマルが ゆっくり球を出す（G.phase 'feed'）→ 打った球が はじめに はねた所が マトなら てん（js/practice.js）→ つぎの球
// 100かいラリー：ロボマルは あなたの近くへ やさしく かえす（tryCpuHit の coop）。2人の 打った数を 数える。おちたら おわり
// ハイスコア・ベストは record（target・rally）に覚える
let practiceRun = null; // 'target' | 'rally'（けっかの「もういちど」・やめたあと 用）
const partnerKey = () => (sel.me === CONFIG.practice.partner ? CONFIG.practice.alt : CONFIG.practice.partner);
let practiceLoading = 0;
const charBtns = (cur) =>
  meRoster()
    .filter(canUse)
    .map(
      (k) =>
        `<button class="chr${k === cur ? ' on' : ''}" data-k="${k}"><img src="${portraits[k]?.face || ''}" alt=""${handOf('me', k) === 'L' ? ' class="flip"' : ''}><div class="nm">${CHARACTERS[k].name}</div></button>`,
    )
    .join('');

// ---------- へんしんチケット（12/14・js/capsule.js の tk…・CONFIG.capsule.tickets）----------
// カプセルの おまけ。1まい ＝ へんしん（ゴールド・ダーク・きょだい・ぼうそう）× キャラ 1人。タワー・トーナメント・サバイバルで 1回 つかえる
// ・えらぶ：「自分の キャラ」の ならびの おわりの「チケット」→ チケットの ならびに かわる（もどる で キャラへ）。えらんだ ものは sel.tk（'gold.rin'）
// ・つかう：タワーは その しあい、トーナメント・サバイバルは その ちょうせんの あいだ ずっと。はじめる ときに もって いる 数から へらす（tkTake）
//   しあいが 1つ おわると（勝っても 負けても）つかった ことに なる（tkSpend）。その 前に やめたら もどす（tkBack）
//   とちゅうで ページを とじた：record.tkHeld に のこって いる ので、つぎに ひらいた とき もどす
// ・まだ なかまに なって いない キャラの チケットも つかえる（ためしに 1回）。なかよし Lv は その キャラの まま
const TKC = CAP.tickets,
  tkUi = { open: false };
const tkOk = (key) =>
  !!key && record.tickets?.[key] > 0 && !!CONFIG.variants[tkSplit(key).v] && ROSTER.includes(tkSplit(key).k);
const meNow = () => (tkOk(sel.tk) ? tkSplit(sel.tk).k : sel.me); // えらんで いる 自分の キャラ（チケットなら その キャラ）
const tkName = (key) => {
  const { v, k } = tkSplit(key);
  return `${CONFIG.variants[v].name}${CHARACTERS[k].name}`;
};
const tkFace = (key) => {
  const { v, k } = tkSplit(key);
  return `<img src="${portraits[k]?.face || ''}" alt="" class="v-${v}">`;
};
// 「自分の キャラ」の ならび（タワー・トーナメント・サバイバル）
function meBtns() {
  if (sel.tk && !tkOk(sel.tk)) sel.tk = null;
  const list = tkList(record, TKC.order).filter((t) => tkOk(t.key));
  const info = sel.tk
    ? `<div class="tkInfo"><b>${tkName(sel.tk)}</b>${CONFIG.variants[tkSplit(sel.tk).v].meDesc}<small>タワーは 1しあい、トーナメントと サバイバルは さいごまで。つかうと なくなるよ</small></div>`
    : '';
  if (tkUi.open && list.length) {
    return (
      `<button class="chr tkBack" data-tkback="1"><i class="tkI">←</i><div class="nm">もどる</div></button>` +
      list
        .map(
          (t) =>
            `<button class="chr tk${t.key === sel.tk ? ' on' : ''}" data-tk="${t.key}">${tkFace(t.key)}<div class="nm">${CONFIG.variants[t.v].name}</div>${t.n > 1 ? `<i class="tkN">${t.n}</i>` : ''}</button>`,
        )
        .join('') +
      info
    );
  }
  tkUi.open = false;
  return (
    charBtns(sel.tk ? null : sel.me) +
    (list.length
      ? `<button class="chr tkOpen${sel.tk ? ' on' : ''}" data-tkopen="1">${sel.tk ? tkFace(sel.tk) : `<i class="tkI">${icon('ticket')}</i>`}<div class="nm">${sel.tk ? CONFIG.variants[tkSplit(sel.tk).v].name : 'チケット'}</div><i class="tkN">${tkCount(record)}</i></button>`
      : '') +
    gearBtn() +
    info
  );
}
// ならびを おした：'ui'（チケットの ならびを ひらく・とじる）・'tk'（チケット）・'me'（キャラ）・false（ほかの 所）
function mePick(e) {
  const b = e.target.closest('[data-k],[data-tk],[data-tkopen],[data-tkback],[data-gearopen]');
  if (!b) return false;
  if (b.dataset.gearopen) {
    gearPop.open();
    return false;
  } // ギア：まどを ひらく だけ（ならびは そのまま）
  if (b.dataset.tkopen) {
    tkUi.open = true;
    return 'ui';
  }
  if (b.dataset.tkback) {
    tkUi.open = false;
    return 'ui';
  }
  if (b.dataset.tk) {
    sel.tk = sel.tk === b.dataset.tk ? null : b.dataset.tk;
    tkUi.open = false;
    return 'tk';
  }
  sel.me = b.dataset.k;
  sel.tk = null;
  saveSel();
  return 'me';
}
// はじめる：えらんだ チケットを 1まい へらして とっておく（{ key, v, k }）。えらんで いない・もう ない ときは null
function tkTake() {
  const key = sel.tk;
  sel.tk = null;
  tkUi.open = false;
  if (!tkOk(key) || !tkUse(record, key)) return null;
  record.tkHeld = [...(record.tkHeld || []), key];
  saveRecord();
  return { key, ...tkSplit(key), done: false };
}
const tkHeldOff = (key) => {
  const h = record.tkHeld || [],
    i = h.indexOf(key);
  if (i >= 0) h.splice(i, 1);
};
// しあいが 1つ おわった：つかった ことに する
function tkSpend(t) {
  if (!t || t.done) return;
  t.done = true;
  tkHeldOff(t.key);
  saveRecord();
}
// しあいが 1つも おわらない うちに やめた：もどす
function tkBack(t) {
  if (!t || t.done) return;
  t.done = true;
  tkHeldOff(t.key);
  tkGive(record, t.key);
  saveRecord();
}
// 前に とじた とき とって おいた まま だった チケットを もどす
if (Array.isArray(record.tkHeld) && record.tkHeld.length)
  for (const key of record.tkHeld) if (typeof key === 'string') tkGive(record, key);
record.tkHeld = [];
saveRecord();
function paintPractice() {
  const pn = CHARACTERS[partnerKey()].name;
  $('bestTarget').textContent = record.target ? `ハイスコア ${record.target}点` : 'まだ きろく なし';
  $('bestRally').textContent = record.rally ? `ベスト ${record.rally}回` : 'まだ きろく なし';
  $('practiceTargetSub').textContent = `${pn}の ボールを 打って マトに 当てよう（${CONFIG.practice.target.balls}球）`;
  $('practiceRallySub').textContent = `${pn}と いっしょに 長く つづけよう`;
  $('practiceTutSub').textContent =
    record.tutAt && !record.tutDone ? 'つづきから：サーブ・ミラクル' : `${pn}が 1つずつ 教えるよ（4〜5分）`;
  $('bestTut').innerHTML = record.tutDone ? `${icon('beginner')} クリア！` : '';
  $('practiceMe').innerHTML = charBtns(sel.me) + gearBtn();
  for (const b of document.querySelectorAll('[data-practice]')) b.classList.toggle('wait', practiceLoading > 0);
}
function enterPractice() {
  if (G.match || G.phase !== 'title') clearCourt();
  practiceLoading++;
  stage.set({ court: 'hard', weather: 'sunny' }).finally(() => {
    practiceLoading--;
    if (screens.current === 'practice') paintPractice();
  });
  targets.reset();
  targets.show(true); // うしろの コートに マトを見せる
  paintPractice();
}
$('practiceMe').onclick = (e) => {
  if (e.target.closest('[data-gearopen]')) {
    gearPop.open();
    return;
  }
  const b = e.target.closest('[data-k]');
  if (!b) return;
  sel.me = b.dataset.k;
  saveSel();
  paintPractice();
};
$('practice').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-practice]');
  if (!b || screens.current !== 'practice') return;
  await stage.ready;
  if (screens.current === 'practice') startPractice(b.dataset.practice);
});
function startPractice(kind) {
  initSound();
  towerRun = null;
  cupPlay = null;
  survPlay = null;
  G.bossBgm = false;
  G.boss = null;
  bossMarks.show(false);
  document.body.classList.remove('bossing', 'bossShow');
  hideHapBand();
  setHap(null);
  G.festa = false; // 練習に イベント球は ない
  practiceRun = kind;
  navi.hide();
  sfx.bgm('match', { vol: CONFIG.sound.matchBgm });
  screens.hide();
  swoopWant = { dur: CONFIG.screens.vsCam.dur, lift: 1.5, ease: 'inout' }; // れんしゅう：メニューの カメラから すーっと コートへ
  G.closeUp = null;
  G.paused = false;
  preview.on = false;
  me.pos.set(0, 0, HALF_L + 0.6);
  cpu.pos.set(0, 0, -(HALF_L + 0.6));
  setChar(me, sel.me);
  setChar(cpu, partnerKey());
  LV = { ...CONFIG.cpuLevels.normal, label: '練習', reaction: 0.4 };
  if (kind === 'rally') {
    cpu.mod.speed *= CONFIG.practice.rally.speed;
    cpu.mod.reach *= CONFIG.practice.rally.reach;
  } // とりにくい球も ひろう
  G.match = createMatch('game1', 'cpu'); // 点数は使わない（サーブの係・点数板が見るので、形だけ）
  G.practice = {
    kind,
    left: CONFIG.practice.target.balls,
    score: 0,
    streak: 0,
    hits: 0,
    count: 0,
    best: record[kind] || 0,
    done: false,
  };
  post.recheck();
  G.streak = 0;
  G.charge = 0;
  G.cpuCharge = 0;
  G.cpuWarned = false;
  document.body.classList.add('practicing');
  targets.reset();
  targets.show(kind === 'target');
  $('shotBtns').style.display = TOUCH && kind !== 'tut' ? 'block' : 'none'; // はじめての れんしゅう：ロブ・ドロップの ボタンは 出さない（試合で はじめて 光ったときに 教える）
  if (kind === 'tut') {
    // はじめての れんしゅう：ロボマルの あいさつ → 1 はしる（5 の あとで「しあいへ」を えらんだ 人は 6 サーブから）
    document.body.classList.add('tutoring');
    tutorial.start(record.tutAt && !record.tutDone ? record.tutAt : 0);
    showMsg('はじめての 練習', 'info', `${cpu.name}と 1つずつ やってみよう`);
    return;
  }
  setupFeed(CONFIG.practice.feed.delay + 0.8);
  showMsg(
    kind === 'target' ? 'マト当て！' : '100回ラリー！',
    'info',
    kind === 'target' ? '小さい マトほど 高い 点' : `${cpu.name}と いっしょに つづけよう`,
  );
}
// ロボマルが 球を出す じゅんび：コートの おくで、ボールを手に（delay 秒あと practiceFeed）
function setupFeed(delay = CONFIG.practice.feed.delay) {
  resetRally();
  G.phase = 'feed';
  G.timer = delay;
  cpu.target.set(rand(-1, 1), 0, -(HALF_L + 0.3));
  updateHud();
}
function holdFeedBall() {
  const hs = cpu.hand === 'L' ? -1 : 1;
  ball.p.set(cpu.pos.x - 0.55 * hs, 0.95, cpu.pos.z + 0.35); // フォアの がわ・こしの 高さ
}
function practiceFeed() {
  const F = CONFIG.practice.feed,
    tf = G.practice?.kind === 'tut' ? tutorial.feed() : null; // はじめての れんしゅう：ゆっくり・あなたの よこへ
  holdFeedBall();
  if (tf?.special) return tutSpecialFeed(tf);
  const v = tf
    ? solveShot(ball.p, tf.x, tf.z, tf.time * timeK(), 'spin', 0)
    : solveShot(ball.p, rand(-F.x, F.x), rand(F.z[0], F.z[1]), rand(F.time[0], F.time[1]) * timeK(), 'spin', 0);
  ball.v.copy(v);
  ball.w.copy(v.w);
  ball.kind = 'spin';
  ball.netHit = false;
  ball.bounceK = null;
  G.phase = 'rally';
  G.live = true;
  G.serveFlight = false;
  G.cord = false;
  G.hitter = 'cpu';
  G.bounces = 0;
  cpu.char.act(isFore(cpu, ball.p.x) ? 'fore' : 'back');
  cpu.char.hit(ball.p);
  snapBall(cpu);
  sfx.hit(0.45, { pos: ball.p, kind: 'spin' });
  onBallStruck();
}
// マトあて：じぶんの球が はじめに はねた（あいての コート・外）
function practiceLand(x, z) {
  const P = G.practice,
    inCourt = isIn(x, z, -1),
    hit = inCourt ? targets.check(x, z) : null;
  if (hit) {
    P.streak++;
    P.hits++;
    const sc = shotScore(hit, P.streak);
    P.score += sc.total;
    targets.hit(hit.i);
    fx.burst(new THREE.Vector3(x, 0.3, z), sc.center ? 70 : 45, sc.center ? 1.3 : 1);
    sfx.win();
    if (sc.center) sfx.perfect();
    stadium.cheer(sc.center ? 1.2 : 0.8);
    popScore(`+${sc.total}`, x, z, sc.center ? 'ど真ん中！' : P.streak >= 2 ? `コンボ ×${P.streak}` : '');
  } else {
    P.streak = 0;
    if (!inCourt) sfx.call('Out!');
    showTip(inCourt ? 'おしい！ マトの 外' : 'アウト', 'miss');
  }
  nextBall();
}
function nextBall() {
  const P = G.practice;
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
  P.left--;
  if (P.left <= 0) {
    G.next = 'over';
    G.timer = 1.6;
  } else {
    G.next = 'feed';
    G.timer = CONFIG.practice.next;
  }
  updateHud();
}
// はじめての れんしゅう 7 ミラクル：ロボマルが ゆっくりの ひっさつを 出す（とび方は まっすぐな「おもい」・CONFIG.tutorial.miracle）
function tutSpecialFeed(tf) {
  const key = CONFIG.specialKinds[tf.kind] ? tf.kind : 'heavy',
    k = CONFIG.specialKinds[key],
    sp = cpu.info.special || {};
  const csk = { ...k, kind: key, name: 'ゆっくり ひっさつ', color: sp.color ?? k.color, hint: 'ジャストで 返そう！' };
  const sv = spx.launch(csk, {
    from: ball.p,
    tx: tf.x,
    tz: tf.z,
    T: CONFIG.cpuSpecial.time * csk.cpuTime * tf.slow * timeK(),
    side: 1,
    recv: me.pos,
    cpu: true,
  });
  ball.v.copy(sv);
  ball.w.copy(sv.w);
  ball.kind = csk.phys;
  ball.netHit = false;
  ball.bounceK = sv.bounceK;
  ball.ghost = !!sv.ghost;
  ball.hold = 0;
  G.phase = 'rally';
  G.live = true;
  G.serveFlight = false;
  G.cord = false;
  G.hitter = 'cpu';
  G.bounces = 0;
  cpu.char.act(isFore(cpu, ball.p.x) ? 'fore' : 'back');
  cpu.char.hit(ball.p);
  snapBall(cpu);
  sfx.hit(0.85, { pos: ball.p, kind: csk.phys, hard: true });
  cpuSpecialFx(csk);
  showMsg(`${cpu.name}の ${csk.name}！`, 'bad', csk.hint, null, KT[csk.kind]);
  onBallStruck();
}
// はじめての れんしゅう：じぶんの 球が はじめに はねた（サーブは サービスボックスに 入ったか）→ 1きゅう おわり
function tutLand(x, z, ok) {
  const serve = G.serveFlight;
  if (!ok) {
    sfx.call(serve ? 'Fault' : 'Out!');
    showTip(serve ? 'フォルト' : 'アウト', 'miss');
  }
  tutEnd({ ok, x, z, why: ok ? null : serve ? 'フォルト' : 'アウト！' });
}
// 1きゅう おわり → js/tutorial.js が 数えて、つぎ（球出し・サーブ・つぎの だんかい）を きめる
function tutEnd(res) {
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
  sfx.hush(false);
  const nx = tutorial.ball(res);
  G.next = nx.next;
  G.timer = nx.t;
  updateHud();
}
// 1きゅう・ラリーが おわった（endPoint から。ネット・アウト・2かい はねた）
//   winner・text は endPoint と同じ：打った人の球が ネット・アウトなら あいての かち、2かい はねたら 打った人の かち
function practiceEnd(winner, text) {
  const P = G.practice,
    feedMiss = G.hitter === 'cpu' && G.rally <= 1 && winner === 'me'; // ロボマルの 出した球が ネット・アウト
  G.live = false;
  G.serveFlight = false;
  landMarker.visible = false;
  G.phase = 'point';
  if (feedMiss) {
    G.next = 'feed';
    G.timer = 0.6;
    return;
  } // 数えないで もう1回
  const why = /ネット/.test(text) ? 'ネット！' : /アウト/.test(text) ? 'アウト！' : null;
  if (P.kind === 'tut') return tutEnd({ ok: false, why }); // はじめての れんしゅう：ネット・とれなかった
  if (P.kind === 'target') {
    P.streak = 0;
    showTip(why || '取れなかった…', 'miss');
    return nextBall();
  }
  // ラリー：おちたら おわり
  const n = P.count,
    cn = cpu.name;
  const sub =
    G.hitter === 'me'
      ? winner === 'me'
        ? `${cn}が とどかなかった。やさしく 返そう`
        : why
      : winner === 'me'
        ? `${cn}の ミス！`
        : '取れなかった…';
  showMsg(`${n}回！`, n > P.best ? 'good' : 'info', sub || '');
  sfx.crowd(n >= 10 ? 1 : 0.6);
  G.next = 'over';
  G.timer = 1.8;
  updateHud();
}
// 100かいラリー：打つたびに 数える（ロボマルの 出した球は 数えない）。きりのいい数で おいわい・100かいで おわり
function practiceStruck() {
  const P = G.practice,
    R = CONFIG.practice.rally;
  if (P.kind !== 'rally') return;
  P.count = Math.max(0, G.rally - 1);
  const n = P.count;
  if (n >= R.goal) {
    P.done = true;
    G.live = false;
    landMarker.visible = false;
    G.phase = 'point';
    G.next = 'over';
    G.timer = 2.4;
    showMsg(`${R.goal}回 たっせい！`, 'special', 'すごい！');
    sfx.special();
    stadium.cheer(1.5);
    stadium.wave();
    fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
  } else if (R.marks.includes(n)) {
    showMsg(`${n}回！`, 'good', n > P.best && P.best ? 'ベスト こえ！' : 'その 調子！');
    sfx.chance();
    stadium.cheer(1);
    if (n >= 50) stadium.wave();
  } else if (P.best && n === P.best + 1) {
    showCombo('ベスト こえ！', 'just');
    sfx.chance();
  }
  updateHud();
}
// マトに あたった てん（マトの上に うかんで きえる）
function popScore(text, x, z, sub) {
  const el = $('pPop');
  el.innerHTML = '';
  el.append(text);
  if (sub) {
    const s = document.createElement('small');
    s.textContent = sub;
    el.append(s);
  }
  placeOver(el, x, 1.6, z);
  el.className = '';
  void el.offsetWidth;
  el.className = 'show';
}
// けっか：ハイスコア・ベストを 覚える。トロフィーが とれたら 知らせる
function showPracticeOver() {
  hideNews(); // ミラクル新聞は 試合だけ
  if (G.practice.kind === 'tut') return showTutOver();
  const P = G.practice,
    before = trophiesNow();
  G.phase = 'over';
  $('overNavi').classList.add('off');
  navi.hide(); // れんしゅうの けっかには ロボマルの ひとことは 出さない
  G.closeUp = { who: me, t: 1 };
  G.overT = 0;
  const v = P.kind === 'target' ? P.score : P.count,
    best0 = record[P.kind] || 0,
    nb = v > best0;
  if (nb) {
    record[P.kind] = v;
    saveRecord();
  }
  if (P.kind === 'target') {
    setOverTitle(nb ? 'ハイスコア！' : 'おしまい！');
    $('overScore').textContent = `マト当て　${P.score}点（当たった マト ${P.hits}/${CONFIG.practice.target.balls}）`;
  } else {
    setOverTitle(P.done ? `${CONFIG.practice.rally.goal}回 たっせい！` : nb ? 'ベスト きろく！' : 'ナイス ラリー！');
    $('overScore').textContent = `100回ラリー　${P.count}回`;
  }
  const bv = record[P.kind] || 0,
    best = !bv ? '' : P.kind === 'target' ? `ハイスコア ${bv}点` : `ベスト ${bv}回`; // まだ きろくが なければ 出さない
  const coins0 = record.coins || 0;
  showCoins([...practiceCoins(CC, P.kind, v), ...extraCoins(CC, freshTiers(before))]);
  $('overUnlock').innerHTML =
    trophyNews(before) +
    gearNews() +
    capsuleNews(coins0) +
    (best ? `<small>${best}${nb && best0 ? `（前は ${best0}）` : ''}</small>` : '');
  overWon = true;
  $('againBtn').textContent = 'もう一度';
  $('menuBtn').textContent = '練習へ';
  if (nb || P.done)
    for (let i = 0; i < (P.done ? 3 : 1); i++)
      setTimeout(
        () => {
          if (G.phase === 'over') fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
        },
        500 + i * 700,
      );
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm(nb || P.done ? 'victory' : null);
}

// はじめての れんしゅう の おわり：「ぜんぶ できた！」・トロフィー・ロボマルの ひとこと（声）
//   ボタン：「しあいを してみる」（よわい CPU と 1ゲーム）・「メニューへ」
function showTutOver() {
  hideNews();
  const before = trophiesNow(),
    r = tutorial.result(),
    first = !record.tutDone;
  G.phase = 'over';
  G.closeUp = { who: me, t: 1 };
  G.overT = 0;
  record.tutDone = true;
  record.tutAt = 0;
  saveRecord(); // トロフィー「はじめての れんしゅう」
  tutorial.stop();
  document.body.classList.remove('tutoring');
  const n = Math.min(r.total, r.ok + r.from),
    all = n >= r.total; // つづきから した 人は、前に やった ぶんも 入れる
  setOverTitle(all ? '全部 できた！' : 'さいごまで できた！');
  $('overScore').textContent = `はじめての 練習　${n}/${r.total} できた`;
  const coins0 = record.coins || 0;
  showCoins([...practiceCoins(CC, 'tut', 0, first), ...extraCoins(CC, freshTiers(before))]);
  $('overUnlock').innerHTML =
    trophyNews(before) +
    gearNews() +
    capsuleNews(coins0) +
    '<small>次は しあいで ジャストと ひっさつを ためしてみよう！</small>';
  navi.hide();
  const el = $('overNavi');
  el.querySelector('.face').replaceChildren(navi.faceFor('happy'));
  el.querySelector('p').textContent = navi.fmt(
    all ? '全部 できた{ロボ}！ すごい{ロボ}！' : 'さいごまで がんばった{ロボ}！ すごい{ロボ}！',
  );
  el.classList.remove('off');
  setTimeout(() => {
    if (G.phase === 'over') sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', 'happy', all ? 'clear' : 'great');
  }, 600);
  overWon = true;
  $('againBtn').textContent = 'しあいを してみる';
  $('menuBtn').textContent = 'メニューへ';
  for (let i = 0; i < 3; i++)
    setTimeout(
      () => {
        if (G.phase === 'over') fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
      },
      500 + i * 700,
    );
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm('victory');
}
// はじめての れんしゅうの あと：よわい CPU と 1ゲーム（コートは いまの ハード・はれ。あいては じぶんと ちがう 人）
function tutMatch() {
  const M = CONFIG.tutorial.match;
  const opp = M.cpu.find((k) => k !== sel.me) || ROSTER.find((k) => k !== sel.me);
  startMatch('game1', { cpu: opp, lv: CONFIG.cpuLevels[M.level] });
}
// 「つづける？」の まど：mid（はじめての れんしゅう 5 の あと。そのあいだ 止める）・first（はじめて ひらいた とき：「れんしゅう してみる？」）
let askKind = null,
  askFn = null;
function askTut(kind) {
  const mid = kind === 'mid';
  if (!mid) navi.setCast([sel.me]); // 顔：ロボマル（じぶんが ロボマルなら ハル）
  $('tutAskH').textContent = mid ? 'ここまで できた！' : 'はじめて？';
  $('tutAskP').textContent = mid
    ? '次は サーブと ミラクル カウンター。つづける？'
    : `${CHARACTERS[partnerKey()].name}と 練習 してみる？（4〜5分）`;
  $('tutYes').textContent = mid ? 'つづける' : 'やる';
  $('tutNo').textContent = mid ? 'しあいへ' : 'あとで';
  $('tutAskFace').replaceChildren(navi.faceFor('happy'));
  askKind = kind;
  askFn = mid
    ? {
        yes: () => {
          G.paused = false;
          tutorial.begin();
        },
        no: () => {
          G.paused = false;
          tutMatch();
        },
      }
    : { yes: () => goTutorial(), no: () => toast('練習の「はじめての 練習」で いつでも できるよ') };
  if (mid) G.paused = true;
  $('tutAsk').classList.add('show');
}
for (const [id, k] of [
  ['tutYes', 'yes'],
  ['tutNo', 'no'],
]) {
  $(id).addEventListener('click', (e) => {
    e.stopPropagation();
    initSound();
    if (k === 'yes') sfx.ok();
    else sfx.back();
    $('tutAsk').classList.remove('show');
    const f = askFn?.[k];
    askKind = null;
    askFn = null;
    f?.();
  });
}
// れんしゅうの 画面へ 行って、じゅんびが できたら はじめての れんしゅう
function goTutorial() {
  screens.go('practice');
  const go = () => {
    if (screens.busy || practiceLoading > 0) return void setTimeout(go, 120);
    if (screens.current === 'practice') startPractice('tut');
  };
  setTimeout(go, 150);
}
// 「つぎへ ▶」：いまの だんかいを とばす
$('tutSkip').addEventListener('click', (e) => {
  e.stopPropagation();
  if (G.paused || !tutorial.on) return;
  initSound();
  sfx.tap();
  tutorial.skip();
});

// はじめての ひとこと：新しい しくみが 出たとき、ロボマルが 1行（コーチ OFF でも。試合は 止めない）
//   12/13：1回で おわりに しない。できるように なるまで（hintDone）、1しあいに 1回・CONFIG.hints.repeat 回まで くりかえす。once：1回だけ
//   できた／もう 出さない ものは tennis.seen、出した 回数は tennis.hintN。せっていの「もう一度 出す」で わすれる
//   出会った しくみは ひみつノート（ずかん）に 1ページ ふえる：meetNote
const SEEN_KEY = 'tennis.seen',
  HINTN_KEY = 'tennis.hintN';
const seen = (() => {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'));
  } catch {
    return new Set();
  }
})();
const hintN = (() => {
  try {
    const o = JSON.parse(localStorage.getItem(HINTN_KEY) || '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
})();
function saveSeen() {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
    localStorage.setItem(HINTN_KEY, JSON.stringify(hintN));
  } catch {
    /* 保存できなくても遊べる */
  }
}
const NOTE_OF = { power: 'special', full: 'special' }; // ひとことの 名前 → ノートの ページ（同じ 名前は そのまま）
function firstHint(key, text, o = {}) {
  meetNote(NOTE_OF[key] || key);
  if (seen.has(key) || G.practice || G.hinted?.has(key)) return false;
  const { once, ...say } = o;
  G.hinted?.add(key);
  hintN[key] = (hintN[key] || 0) + 1;
  if (once || hintN[key] >= CONFIG.hints.repeat) seen.add(key);
  saveSeen();
  navi.say(text, { mood: 'happy', ...say });
  return true;
}
// できるように なった：もう 出さない
function hintDone(key) {
  if (seen.has(key)) return;
  seen.add(key);
  saveSeen();
}
// ★を たす（ジャスト・フィーバーリング・ミラクルカウンター）。はじめて いっぱいに なったら、ひっさつの 打ち方を 教える
function addCharge(n) {
  const was = G.charge,
    full = me.mod.charge;
  G.charge = Math.min(full, G.charge + n);
  if (G.charge > was) meetNote('star');
  if (was < full && G.charge >= full && !G.practice)
    firstHint('full', '★が いっぱい{ロボ}！ 相手を 左・右に ふると 金色の レーンが 出る{ロボね}！', {
      delay: 0.5,
      voice: 'chance',
    });
}
// 5ラリー（ヒートアップ）：フィーバーと リングを 教える（リングを 通せるまで）。10ラリー（フィーバータイム）：リングの 上に「通すと ★+1」
bus.on('struck', (e) => {
  if (e.practice) return;
  if (e.rally === CONFIG.fever.heat)
    firstHint('fever', 'ラリーが 10回 つづくと フィーバータイム{ロボ}！ ピンクの わに 通すと ★+1{ロボね}！', {
      delay: 0.4,
    });
  if (e.rally === CONFIG.fever.at) {
    meetNote('ring');
    if (!seen.has('ring')) {
      hintN.ring = (hintN.ring || 0) + 1;
      if (hintN.ring >= CONFIG.hints.ringTag) seen.add('ring');
      saveSeen();
      G.ringTag = true;
    }
  }
});
bus.on('pointEnd', () => {
  G.ringTag = false;
});
// フィーバーリングの 上の「ここを 通すと ★+1」：リングに ついて いく（frame から）
function paintRingTag() {
  const el = $('ringTag'),
    r = fever.ring;
  const on = !!G.ringTag && G.live && r.visible && r.material.opacity > 0.25;
  if (on !== el._on) {
    el._on = on;
    el.style.display = on ? 'block' : 'none';
  }
  if (on) placeOver(el, r.position.x, r.position.y + CONFIG.fever.ring.r * r.scale.x + 0.3, r.position.z);
}
// ★の ゲージ（左上の「ひっさつ」）を タップ：★の ためかたと ひっさつの 打ち方（試合は 止めない。もう一度 タップか 数秒で きえる）
let starTipTimer = 0;
function hideStarTip() {
  clearTimeout(starTipTimer);
  $('starTip').classList.remove('show');
}
$('chargeRow').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if ($('starTip').classList.contains('show')) return hideStarTip();
  meetNote('star');
  const b = $('board').getBoundingClientRect();
  $('starTip').style.top = `${Math.round(b.bottom + 6)}px`;
  $('starTip').style.left = `${Math.round(b.left)}px`;
  $('starTip').innerHTML =
    `<b>★の ためかた</b>` +
    `<div class="row">ジャスト <i>★+1</i>・フィーバーリング <i>★+1</i>・ミラクルカウンター <i>★+2</i></div>` +
    `<div>★が ${me.mod.charge}こ たまったら、相手を 左・右に ふると <i>金色の レーン</i>。そこへ ジャストで ひっさつ！</div>`;
  $('starTip').classList.add('show');
  clearTimeout(starTipTimer);
  starTipTimer = setTimeout(hideStarTip, CONFIG.hints.starTip * 1000);
});

// ---------- ひみつノート（ずかんの タブ・js/notes.js）----------
// 出会った しくみ → 1ページ（NEW）。ノートで 見ると NEW が 消える。メニューの ずかんにも NEW
const notes = loadNotes();
function meetNote(key) {
  if (!NOTE_KEYS.has(key) || notes[key] || SIM || BENCH) return;
  notes[key] = 1;
  saveNotes(notes);
}
const noteFresh = () => NOTES.filter((n) => notes[n.key] === 1).map((n) => n.key);
// ノートの 文の {cost} などに js/config.js の 数を 入れる
const noteText = (t) =>
  t.replace(
    /\{(\w+)\}/g,
    (m, k) =>
      ({ cost: CONFIG.capsule.cost, stamp: CONFIG.capsule.stamp.need, keep: CONFIG.news.keep })[k] ??
      (k.length > 1 ? icon(k) : m),
  );

// ---------- ずかん（キャラ・きろく・トロフィー）----------
// キャラ：10人＋タワーの ボス（たおすと 出る）。えらぶと 左に 大きく 3D（キャラ選びと同じ）。ステータス5つ・とくい・ひっさつ・この キャラの かち まけ
// がったいワザ：はっけんした 合体ワザ（66とおり。js/combos.js）
// きろく：しあい・タワー・れんしゅうの きろくと、トロフィー21こ（js/trophies.js。とれていない ものは とりかたを 見せる）
const trophiesNow = (rec = record) => earnedTrophies(trophyStats(rec, tower, ROSTER));
// 見た トロフィー（ずかんの 棚で）：とった じゅんに ならぶ。まだ 見ていない ものは「NEW」（メニューの ずかん・棚で 点めつ）
const TSEEN_KEY = 'tennis.trophySeen';
const trophySeen = (() => {
  try {
    const a = JSON.parse(localStorage.getItem(TSEEN_KEY) || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
})();
const trophyFresh = () => trophiesNow().filter((id) => !trophySeen.includes(id));
function markTrophiesSeen() {
  const f = trophyFresh();
  if (!f.length) return;
  trophySeen.push(...f);
  try {
    localStorage.setItem(TSEEN_KEY, JSON.stringify(trophySeen));
  } catch {
    /* 保存できなくても遊べる */
  }
}
// 観客席の 旗：とった トロフィー 1こに 1本。見た じゅん → まだ 見ていない もの（ふえた 旗が いつも うしろに つく）。pop：ふえた 旗を 生やす
function growStadium(pop = true) {
  const got = trophiesNow(),
    order = [...trophySeen.filter((id) => got.includes(id)), ...got.filter((id) => !trophySeen.includes(id))];
  standFlags.set(
    order.map((id) => TROPHIES.findIndex((t) => t.id === id)).filter((i) => i >= 0),
    { pop },
  );
}
growStadium(false);
window.__game.stand = { flags: standFlags, grow: growStadium }; // 動作確認用
// ギアの ごほうび（G-2・js/gears.js の gearRewards）：前に とった トロフィー・うちゅうの かち の ぶんも、ひらいた ときに わたす（NEW の しるし）
if (gearRewards(record, new Set(trophiesNow())).length) saveRecord();
// しあい・練習の あと：新しく もらえた ギア → けっかの 画面の 文
function gearNews() {
  const got = gearRewards(record, new Set(trophiesNow()));
  if (!got.length) return '';
  saveRecord();
  return `${icon('racket')} ごほうび！ ${got
    .map((k) => {
      const g = gearSplit(k);
      return `<span style="white-space:nowrap">${gearDef(g.slot, g.id).name}</span>`;
    })
    .join('・')} ゲット！<small>「どうぐの おみせ」か、キャラを えらぶ 画面の「ギア」で そうび できるよ</small>`;
}
window.__game.gearNews = gearNews; // 動作確認用
// 新しく とれた トロフィー（before：前の id）→ けっかの 画面の 文。観客席に 旗が 生える
function trophyNews(before) {
  const fresh = trophiesNow()
    .filter((id) => !before.includes(id))
    .map((id) => TROPHIES.find((t) => t.id === id));
  if (!fresh.length) return '';
  setTimeout(() => sfx.charge(), 600);
  growStadium(true);
  return `${icon('medal')} トロフィー ゲット！ ${fresh.map((t) => `<span style="white-space:nowrap">${icon(t.icon)}${t.name}</span>`).join('・')}<small>ずかんの たなに かざったよ！ スタジアムに はたも 立ったよ</small>`;
}
// コインが カプセル 1回ぶん（cost の かず）を こえた → けっかの 画面で「なかまカプセルを 回せるよ！」（coins0：しあいの 前）
const capsuleNews = (coins0) =>
  !capsuleDone(record, CAP, gearLeft(record)) &&
  Math.floor(coins0 / CAP.cost) < Math.floor((record.coins || 0) / CAP.cost)
    ? `${icon('capsule')} なかまカプセルを 回せるよ！<small>メニューの「なかま」の「なかまカプセル」（1回 コイン ${CAP.cost}）</small>`
    : '';
// この しあいで はっけんした 合体ワザ → けっかの 画面の 文
const comboNews = (found = []) =>
  found.length
    ? `${icon('puzzle')} 合体ワザ 発見！ ${found.map((c) => `<span style="white-space:nowrap">${c.name}</span>`).join('・')}<small>ずかんの「合体ワザ」で 見られるよ（${comboCount(record.combos)}/${COMBO_TOTAL}）</small>`
    : '';
// 見た 合体ワザ（ずかんで）：まだ 見ていない ものは「NEW」
const CSEEN_KEY = 'tennis.comboSeen';
const comboSeen = (() => {
  try {
    const a = JSON.parse(localStorage.getItem(CSEEN_KEY) || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
})();
const comboFresh = () => (record.combos || []).filter((k) => !comboSeen.includes(k));
function markCombosSeen() {
  const f = comboFresh();
  if (!f.length) return;
  comboSeen.push(...f);
  try {
    localStorage.setItem(CSEEN_KEY, JSON.stringify(comboSeen));
  } catch {
    /* 保存できなくても遊べる */
  }
}
const BOSSES = TOWER.filter((f) => f.variant).map((f) => ({
  key: f.cpu,
  variant: f.variant,
  floor: f.floor,
  mid: !!f.mid,
}));
const bossMet = (b) => (tower.top || 0) >= b.floor;
const zk = { k: 'yu', v: null, tab: 'chars', fresh: [], cfresh: [], nk: 'just' }; // fresh・cfresh：この ずかんで 見せる「NEW」（トロフィー・合体ワザ）・nk：ひみつノートで ひらいて いる ページ
const STAT_NAME = { power: 'パワー', speed: 'スピード', tech: 'テクニック', curve: 'カーブ', reach: 'リーチ' };
function paintZukan() {
  const ok = (k, v) => (v ? bossMet(BOSSES.find((b) => b.variant === v)) : canUse(k));
  const card = (k, v) => {
    const on = ok(k, v),
      c = CHARACTERS[k],
      sel0 = zk.k === k && zk.v === v;
    const img = `<img src="${portraits[k]?.face || ''}" alt="" class="${v ? `v-${v}` : ''}">`;
    return `<button class="chr${on ? '' : ' lock'}${sel0 ? ' on' : ''}${v ? ' boss' : ''}" data-k="${k}"${v ? ` data-v="${v}"` : ''}>${img}<div class="nm">${on ? (v ? `<small class="vn">${CONFIG.variants[v].name}</small>${c.name}` : c.name) : '？？？'}</div>${v ? `<i class="bt">${BOSSES.find((b) => b.variant === v)?.mid ? '中ボス' : 'ボス'}</i>` : on ? lvTag(k) : `<i class="lk">${icon('capsule')}</i>`}</button>`;
  };
  $('zkGrid').innerHTML =
    ROSTER.map((k) => card(k, null)).join('') + BOSSES.map((b) => card(b.key, b.variant)).join('');
  $('zkGrid').style.setProperty('--cols', 6);
  // くわしい
  const c = CHARACTERS[zk.k],
    sp = c.special,
    V = zk.v ? CONFIG.variants[zk.v] : null,
    r = record.chars?.[zk.k] || { w: 0, l: 0 };
  const boss = zk.v && BOSSES.find((b) => b.variant === zk.v);
  $('zkInfo').innerHTML =
    `<div class="pi"><b>${V ? V.name : ''}${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>` +
    `${!V ? `<span class="rar r${c.rarity}">${'★'.repeat(c.rarity)}</span>` : ''}${!V && owned(zk.k) && lvOf(zk.k) > 1 ? `<span class="lvb">なかよし Lv${lvOf(zk.k)}</span>` : ''}</div>` +
    `<div class="tl">${boss ? `チャンピオン・タワー ${boss.floor}階の ${boss.mid ? '中ボス' : 'ボス'}${V.desc ? `<small>${V.desc}</small>` : ''}` : c.tagline}</div>` +
    `<div class="st5">${Object.entries(STAT_NAME)
      .map(([s, n]) => `<span>${n} <i>${stars(c.stats[s])}</i></span>`)
      .join('')}</div>` +
    `<div class="gd"><span>とくい：<b>${c.good}</b></span> <span>ひっさつ：<b style="color:${cssColor(sp.color ?? CONFIG.specialKinds[sp.kind].color)}">${sp.name}</b></span></div>` +
    `<div class="sd">${CONFIG.specialKinds[sp.kind].desc}</div>` +
    `<div class="rc">${boss ? 'タワーで たおした！' : r.w + r.l ? `この キャラで 勝ち ${r.w}・負け ${r.l}` : 'まだ しあいに 出ていない'}</div>`;
  // きろく・トロフィー
  const S = trophyStats(record, tower, ROSTER),
    got = new Set(earnedTrophies(S));
  $('zkStats').innerHTML = [
    ['しあい', `勝ち ${record.wins || 0}・負け ${record.losses || 0}`],
    [
      'タワー',
      `${S.towerTop ? `${S.towerTop}階まで クリア` : 'まだ'}${tower.clears ? `　${icon('cup')}×${tower.clears}` : ''}`,
    ],
    ['サバイバル', survBest() ? `ベスト ${survBest()}人 勝ちぬき` : 'まだ'],
    [
      'トーナメント',
      CUPS.some((c) => cupWins(c.id))
        ? CUPS.filter((c) => cupWins(c.id))
            .map((c) => `${icon(c.icon)}×${cupWins(c.id)}`)
            .join(' ')
        : 'まだ ゆうしょう なし',
    ],
    ['マト当て', record.target ? `${record.target}点` : '—'],
    ['100回ラリー', record.rally ? `${record.rally}回` : '—'],
    ['ひっさつで 取った', `${record.specials || 0}ポイント`],
    ['勝った コート', `${S.courts} / ${Object.keys(COURTS).length}`],
    [
      'コイン',
      `${icon('coin')} ${record.coins || 0}${record.coinsTotal ? `<small>（ぜんぶで ${record.coinsTotal}）</small>` : ''}`,
    ],
  ]
    .map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`)
    .join('');
  paintZkNews();
  $('zkTrophies').innerHTML = TROPHIES.map(
    (t, i) =>
      `<div class="tr${got.has(t.id) ? ' got' : ''}${zk.fresh.includes(t.id) ? ' new' : ''}" data-i="${i}"><i>${icon(t.icon)}</i><b>${t.name}</b><small>${got.has(t.id) ? 'ゲット！' : t.hint}</small></div>`,
  ).join('');
  $('zkCount').innerHTML = `${icon('medal')} ${got.size}/${TROPHIES.length}`;
  paintCombos();
  for (const b of document.querySelectorAll('[data-ztab]')) b.classList.toggle('on', b.dataset.ztab === zk.tab);
  $('zkChars').style.display = zk.tab === 'chars' ? '' : 'none';
  $('zkCombo').style.display = zk.tab === 'combo' ? '' : 'none';
  $('zkRec').style.display = zk.tab === 'rec' ? '' : 'none';
  $('zkNote').style.display = zk.tab === 'note' ? '' : 'none';
  paintNotes();
}
// ひみつノート：上に ひらいた ページ（アイコン・名前・絵の 行・2行）、下に ぜんぶの ページ（出会って いない ものは ？？？）
function paintNotes() {
  const got = NOTES.filter((n) => notes[n.key]).length,
    fresh = noteFresh();
  for (const b of document.querySelectorAll('[data-ztab="note"]')) b.classList.toggle('nw', fresh.length > 0);
  if (zk.tab !== 'note') return;
  const n = NOTES.find((x) => x.key === zk.nk && notes[x.key]);
  $('znPage').innerHTML = n
    ? `<div class="nh">${icon(n.icon)}<b>${n.name}</b></div><div class="hpic">${n.pic.split(' > ').map(noteText).join('<i>→</i>')}</div>${n.lines.map((l) => `<p>${noteText(l)}</p>`).join('')}`
    : `<div class="nh">${icon('book')}<b>ひみつノート</b></div><p>しあいで 新しい しくみに 出会うと、ページが ふえるよ。</p><p>？？？ を タップすると、出会い方が わかる。</p>`;
  $('znList').innerHTML =
    `<div class="nc">${got} / ${NOTES.length}</div>` +
    NOTES.map((x) => {
      const on = !!notes[x.key];
      return `<button class="nt${on ? ' got' : ''}${x.key === zk.nk && on ? ' on' : ''}${notes[x.key] === 1 ? ' new' : ''}" data-nk="${x.key}">${on ? icon(x.icon) : '<i>？</i>'}<b>${on ? (x.tile || x.name).split('|').join('<wbr>') : '？？？'}</b></button>`;
    }).join('');
}
// ページを ひらく：NEW を 消す
function openNote(key) {
  zk.nk = key;
  if (notes[key] === 1) {
    notes[key] = 2;
    saveNotes(notes);
  }
  paintNotes();
}
// がったいワザ：12人の 顔（その キャラの はっけんした かず）→ えらんだ キャラと くむ 11の ワザ（はっけんした ものは 名前、まだは ？？？）
//   3D は キャラの タブと 同じ（えらんだ キャラが 台座に）
function paintCombos() {
  const got = new Set(record.combos || []),
    k = COMBO_WORDS[zk.k] ? zk.k : 'yu';
  const sc = (c) => cssOf(specOf({ info: CHARACTERS[c] }).color);
  $('zkcHead').innerHTML =
    `${icon('puzzle')} 発見 <b>${comboCount(record.combos)}</b> / ${COMBO_TOTAL}<small>相手の ひっさつを ジャストで 返すと、2人の ひっさつが 合体！</small>`;
  $('zkcFaces').innerHTML = ROSTER.filter((c) => COMBO_WORDS[c])
    .map((c) => {
      const all = combosWith(c),
        n = all.filter((x) => got.has(x.key)).length;
      return `<button class="cf${c === k ? ' on' : ''}${n === all.length ? ' full' : ''}" data-ck="${c}"><img src="${portraits[c]?.face || ''}" alt=""><i>${n}/${all.length}</i></button>`;
    })
    .join('');
  $('zkcList').innerHTML = combosWith(k)
    .map((x) => {
      const on = got.has(x.key);
      return `<div class="cb${on ? ' got' : ''}${zk.cfresh.includes(x.key) ? ' new' : ''}" data-key="${x.key}" data-p="${x.partner}"${on ? ` style="--ca:${sc(k)};--cb:${sc(x.partner)}"` : ''}><img src="${portraits[x.partner]?.face || ''}" alt=""><b${on && x.name.length >= 10 ? ' class="lg"' : ''}>${on ? x.name : '？？？'}</b></div>`;
    })
    .join('');
}
function enterZukan(o = {}) {
  if (!canUse(zk.k)) {
    zk.k = 'yu';
    zk.v = null;
  }
  if (o.tab)
    zk.tab = o.tab; // メニューの タイル（キャラ・トロフィー・合体ワザ・ひみつノート）から
  else if (trophyFresh().length)
    zk.tab = 'rec'; // 新しい トロフィーが あるときは 棚から
  else if (comboFresh().length)
    zk.tab = 'combo'; // 新しい 合体ワザ
  else if (noteFresh().length) zk.tab = 'note'; // 新しい ひみつノートの ページ
  if (zk.tab === 'note') {
    const f = noteFresh();
    if (f.length) zk.nk = f[0];
  }
  zukanTab(zk.tab);
}
// タブ：キャラ（台座の キャラ）・きろく（トロフィー棚へ カメラ）
function zukanTab(tab) {
  zk.tab = tab;
  if (tab === 'rec') {
    zk.fresh = trophyFresh();
    markTrophiesSeen();
    showcase.setShelf(trophiesNow(), zk.fresh);
    preview.stop();
  } else {
    if (tab === 'note') {
      const f = noteFresh();
      if (f.length) zk.nk = f[0];
      if (notes[zk.nk] === 1) {
        notes[zk.nk] = 2;
        saveNotes(notes);
      }
    }
    if (tab === 'combo') {
      zk.cfresh = comboFresh();
      markCombosSeen();
      if (zk.v || !COMBO_WORDS[zk.k]) {
        zk.v = null;
        if (!COMBO_WORDS[zk.k]) zk.k = 'yu';
      }
    }
    preview.start(zk.k, zk.v, null); // ずかんは ふつうの 色（いろちがいは つかわない）
  }
  paintZukan();
}
$('zukan').addEventListener('click', (e) => {
  const t = e.target.closest('[data-ztab]');
  if (t) {
    if (t.dataset.ztab !== zk.tab) {
      zukanTab(t.dataset.ztab);
      swoopWant = { dur: 1.1, ease: 'inout' };
    }
    return;
  }
  const nt = e.target.closest('#znList [data-nk]');
  if (nt) {
    // ひみつノート：出会った ページは ひらく・まだの ページは 出会い方
    const n = NOTES.find((x) => x.key === nt.dataset.nk);
    if (!n) return;
    if (notes[n.key]) {
      openNote(n.key);
      sfx.spx('sparkle', 0.4);
    } else toast(n.where, 'book');
    return;
  }
  const np = e.target.closest('#zkNews .np');
  if (np) {
    openNews(loadNews()[+np.dataset.n]);
    return;
  }
  const tr = e.target.closest('#zkTrophies .tr');
  if (tr) {
    // 一覧を タップ → 棚の その トロフィーが はねる・とりかた（スマホ たてでは 一覧に 出ない）
    const t = TROPHIES[+tr.dataset.i];
    showcase.focusShelf(+tr.dataset.i);
    sfx.spx('sparkle', 0.6);
    if (t) toast(`${t.name}：${trophiesNow().includes(t.id) ? 'ゲット！' : t.hint}`, t.icon);
    return;
  }
  // がったいワザ：顔 → その キャラを 台座に。ワザ → はっけんした ものは 名前と 音、まだの ものは ためしかた
  const cf = e.target.closest('#zkcFaces [data-ck]');
  if (cf) {
    zk.k = cf.dataset.ck;
    zk.v = null;
    preview.show(zk.k, false, null, null);
    paintZukan();
    return;
  }
  const cw = e.target.closest('#zkcList [data-key]');
  if (cw) {
    const x = combosWith(zk.k).find((c) => c.key === cw.dataset.key),
      P = CHARACTERS[cw.dataset.p];
    if (!x) return;
    if ((record.combos || []).includes(x.key)) {
      toast(x.name, 'puzzle');
      comboSfx(specOf({ info: P }).kind, specOf({ info: CHARACTERS[zk.k] }).kind);
    } else toast(`${CHARACTERS[zk.k].name}で ${P.name}の ひっさつを ジャストで 返そう！`);
    return;
  }
  const b = e.target.closest('#zkGrid [data-k]');
  if (!b) return;
  const k = b.dataset.k,
    v = b.dataset.v || null;
  if (v) {
    const boss = BOSSES.find((x) => x.variant === v);
    if (!bossMet(boss)) return toast(`タワーの ${boss.floor}階で 会えるよ！`);
  } else if (!canUse(k)) return toast('なかまカプセルで 出るよ！', 'capsule');
  zk.k = k;
  zk.v = v;
  preview.show(k, false, v, null);
  paintZukan();
});
$('zukan').addEventListener('pointerdown', (e) => {
  if (e.target === $('zukan')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
});

// ---------- どうぐの おみせ（G-2・docs/gear.md の 4）----------
// ぜんぶの ギアが ならぶ（ギアの 一覧も かねる）。おすと 台座の キャラが ためしに もつ・はく（gearTry。もって いない ものも）
//   下に いいところ・がまん する ところと、おみせの ギアは「買う」（コイン。買うと すぐ そうび）・もって いる ものは「そうび する」
//   ごほうび・カプセルの ギアは 手に 入れ方を 出す。おうちの人の「ぜんぶ かいほう」なら ぜんぶ もって いる
//   新しく 手に 入れた もの（record.gearNew）は この 画面の あいだ NEW（入った ときに 見た ことに する）
const shop = { slot: 'racket', id: null, fresh: [] };
function gearHowText(s, id) {
  const d = gearDef(s, id),
    how = gearHow(s, id);
  if (how === 'shop') return `${icon('coin')} おみせで ${d.shop}`;
  if (how === 'capsule') return `${icon('capsule')} なかまカプセルの おまけで ときどき 出る`;
  if (how === 'reward')
    return `${icon('medal')} ごほうび：${d.reward === 'space' ? CONFIG.gear.spaceHint : TROPHIES.find((t) => t.id === d.reward)?.hint || ''}`;
  return 'はじめから もって いる';
}
function paintShop() {
  const all = gearAll(),
    s = shop.slot,
    cur = gearOn(record, s, all),
    coins = record.coins || 0;
  if (!shop.id || !gearIds(s).includes(shop.id)) shop.id = gearTry?.[s] || cur;
  $('shopCoins').innerHTML = `${icon('coin')}<b>${coins}</b>`;
  for (const b of $('shopTabs').children) b.classList.toggle('on', b.dataset.sslot === s);
  const c = gearCount(record, all);
  $('shopCount').textContent = `もって いる ギア ${c.own}/${c.total}`;
  $('shopList').innerHTML = gearIds(s)
    .map((id) => {
      const d = gearDef(s, id),
        has = gearHas(record, s, id, all) || id === 'std',
        how = gearHow(s, id);
      const tag = has
        ? id === cur
          ? `<em class="eq">そうび</em>`
          : ''
        : how === 'shop'
          ? `<em class="pr${coins >= d.shop ? ' ok' : ''}">${icon('coin')}${d.shop}</em>`
          : `<em class="lk">${icon(how === 'capsule' ? 'capsule' : 'medal')}</em>`;
      return `<button class="gi${id === shop.id ? ' on' : ''}${has ? '' : ' no'}" data-sid="${id}" style="--gc:${gearColor(d)}"><i class="sw">${gearIc(s)}</i><b>${d.name}</b>${tag}${gearNewTag(shop.fresh, s, id)}</button>`;
    })
    .join('');
  const id = shop.id,
    d = gearDef(s, id),
    has = gearHas(record, s, id, all) || id === 'std',
    how = gearHow(s, id);
  let btn = '';
  if (has)
    btn =
      id === cur
        ? '<button class="big" type="button" disabled>そうび ちゅう</button>'
        : '<button class="big" id="shopEquip" type="button">そうび する</button>';
  else if (how === 'shop')
    btn =
      coins >= d.shop
        ? `<button class="big buy" id="shopBuy" type="button">${icon('coin')} ${d.shop}で 買う</button>`
        : `<button class="big" type="button" disabled>${icon('coin')} あと ${d.shop - coins}</button>`;
  $('shopInfo').innerHTML =
    `<div class="sd"><b>${d.name}</b><span class="gd">◎ ${d.good}</span>${d.bad ? `<span class="bd">△ ${d.bad}</span>` : ''}${has || how === 'shop' ? '' : `<span class="how">${gearHowText(s, id)}</span>`}</div>` +
    (btn ? `<div class="formats">${btn}</div>` : '');
}
// ためしに もつ・はく（台座の キャラが すぐ かわる）
function shopTry(id) {
  shop.id = id;
  const now = gearNow();
  gearTry = { ...now, ...(gearTry || {}), [shop.slot]: id };
  if (gearTry.racket === now.racket && gearTry.shoes === now.shoes) gearTry = null;
  preview.show(me.key, true);
  if (shop.slot === 'shoes') footBurst(me, CONFIG.gear.stepFx.shop); // くつ：はいた とき 足元に つぶ（G-3）
  paintShop();
}
function shopBuy() {
  const s = shop.slot,
    id = shop.id,
    d = gearDef(s, id),
    c0 = record.coins || 0;
  if (!gearBuy(record, s, id)) return;
  record.gear[s] = id;
  saveRecord();
  if (gearTry) {
    gearTry[s] = id;
    const now = gearNow();
    if (gearTry.racket === now.racket && gearTry.shoes === now.shoes) gearTry = null;
  }
  preview.show(me.key, true);
  paintShop();
  countUp($('shopCoins').querySelector('b'), c0, record.coins, 0.4, undefined, null);
  sfx.charge();
  sfx.spx('sparkle', 0.6);
  const p = me.char.root.position;
  spx.sparkle(new THREE.Vector3(p.x, p.y + 0.9, p.z), d.color ?? 0xffd23f, 26, 2.4);
  toast(`${d.name} ゲット！ そうび したよ`, s === 'racket' ? 'racket' : 'shoe');
}
function shopEquip() {
  record.gear[shop.slot] = shop.id;
  saveRecord();
  if (gearTry) {
    const now = gearNow();
    if (gearTry.racket === now.racket && gearTry.shoes === now.shoes) gearTry = null;
  }
  preview.show(me.key, true);
  paintShop();
  sfx.spx('sparkle', 0.4);
}
function enterShop(o = {}) {
  if (o.slot) shop.slot = o.slot; // メニューの タイル（ラケット・くつ）から
  shop.fresh = [...record.gearNew];
  if (gearSeen(record)) saveRecord();
  shop.id = null;
  gearTry = null;
  preview.start(sel.me);
  paintShop();
}
function exitShop() {
  preview.stop();
  shop.fresh = [];
  if (gearTry) {
    gearTry = null;
    setChar(me, sel.me);
  } // ためしに もった ものを もどす
}
$('shop').addEventListener('click', (e) => {
  const t = e.target.closest('[data-sslot]');
  if (t) {
    if (t.dataset.sslot !== shop.slot) {
      shop.slot = t.dataset.sslot;
      shop.id = null;
      paintShop();
    }
    return;
  }
  const g = e.target.closest('[data-sid]');
  if (g) {
    shopTry(g.dataset.sid);
    return;
  }
  if (e.target.closest('#shopBuy')) shopBuy();
  else if (e.target.closest('#shopEquip')) shopEquip();
});
$('shop').addEventListener('pointerdown', (e) => {
  if (e.target === $('shop')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
});

// ---------- マイせんしゅ（K-3・js/mychar.js・docs/kids-wishes.md）----------
// つくる 画面：右の 板で つよさ・ひっさつ（＋こえ）・見た目・名前を えらぶ。左の 台座に 3D（見た目を 変える たびに 着がえる）
//   1つ 変える ごとに すぐ 保存（record.my）。まだ つくって いない ときは 下書き（なにか 変えるか「できた！」で はじめて 保存）
//   はなれる とき：顔の 写真を 作りなおす（変えた ときだけ）。「できた！」→ フリーたいせんの キャラ選び（マイせんしゅを えらんだ まま）
const myEd = { tab: 'look', def: null, dirty: false };
// ひっさつの 名前は、ことばの さかい目でだけ 行を かえる（「サンダーシ／ョット」に しない）
const spBreak = (n) =>
  n
    .replace(/ /g, '<wbr>')
    .replace(/(ショット|ドライブ|ドロップ|ファイア|ビーム|スマッシュ|トルネード|ボール)$/, '<wbr>$1');
// 古い 3D を すてる（見た目を 変えた とき。いまの 台座の キャラは のこす）。形と 色の 材質だけ（ラケットの 形などは 使いまわし なので、また のせなおされる）
//   顔の 絵（map）と 骨の 絵（skeleton.boneTexture）は 1人ずつ 作る ので いっしょに すてる（gradientMap は みんなで 使う ので のこす）
function dropTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    if (o.isSkinnedMesh) o.skeleton?.dispose();
    for (const m of [].concat(o.material || []))
      if (m?.isMeshToonMaterial) {
        m.map?.dispose();
        m.dispose();
      }
  });
}
function myRefresh(kind) {
  const old = kind === 'look' ? [...avatars].filter(([k]) => k.split('.')[1] === MY) : [];
  for (const [k] of old) avatars.delete(k);
  applyMy(myEd.def);
  if (kind === 'look') preview.show(MY, true);
  else if (kind === 'cv')
    preview.show(MY, false); // 登場と 声を 見せる
  else if (me.key === MY) {
    me.info = CHARACTERS[MY];
    me.name = me.info.name;
  }
  if (kind === 'from') {
    const sp = CHARACTERS[MY].special,
      p = me.char.root.position;
    spx.sparkle(new THREE.Vector3(p.x, p.y + 1, p.z), sp.color ?? CONFIG.specialKinds[sp.kind].color, 22, 2.4);
    sfx.spx('sparkle', 0.5);
  }
  for (const [, c] of old) if (c !== me.char) dropTree(c.root);
}
function myChange(kind) {
  myEd.def = myClean(myEd.def, MYC.total);
  record.my = myEd.def;
  saveRecord();
  myEd.dirty = true;
  paintMy();
  if (kind !== 'look') return myRefresh(kind);
  // 見た目：えらんだ 体・パーツを 読んでから 着がえる（さいごに えらんだ ものだけ）
  const want = JSON.stringify(myEd.def.look);
  myEd.want = want;
  myLoad(myEd.def).then(() => {
    if (myEd.want === want && screens.current === 'my') myRefresh('look');
  });
}
function paintMy() {
  const d = myEd.def,
    c = CHARACTERS[MY];
  $('myName').innerHTML = c.nameParts.join('<wbr>'); // ことばの 切れ目で おりかえす（ことばは 決まった 表から。字は 打たない）
  for (const b of $('myTabs').children) b.classList.toggle('on', b.dataset.mytab === myEd.tab);
  const face = (k) => `<img src="${portraits[k]?.face || ''}" alt=""${handOf('me', k) === 'L' ? ' class="flip"' : ''}>`;
  let h;
  if (myEd.tab === 'stats') {
    const left = MYC.total - mySum(d.stats);
    h =
      `<div class="myLeft">のこり <b>${left}</b> ポイント<small>${MYC.total}ポイントを 5つに わけよう</small></div>` +
      MY_STATS.map((k) => {
        const [lo] = myRange(k),
          n = d.stats[k];
        return (
          `<div class="msr"><span class="mn"><b>${MY_STAT_NAME[k]}</b><small>${MY_STAT_HINT[k]}${k === 'curve' ? '（3から）' : ''}</small></span>` +
          `<button class="pm" type="button" data-st="${k}" data-d="-1"${n <= lo ? ' disabled' : ''}>−</button><i class="ms">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</i>` +
          `<button class="pm" type="button" data-st="${k}" data-d="1"${myCanUp(d.stats, k, MYC.total) ? '' : ' disabled'}>＋</button></div>`
        );
      }).join('') +
      `<div class="myType">タイプ<span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>とくい：<b>${c.good}</b></div>`;
  } else if (myEd.tab === 'sp') {
    const ks = myChoices(record.owned, unlockAll);
    h =
      '<div class="myH">ひっさつ</div><div class="myGrid sp">' +
      ks
        .map((k) => {
          const s = CHARACTERS[k].special,
            col = '#' + new THREE.Color(s.color ?? CONFIG.specialKinds[s.kind].color).getHexString();
          return `<button class="mch${d.from === k ? ' on' : ''}" type="button" data-from="${k}">${face(k)}<b style="color:${col}">${spBreak(s.name)}</b></button>`;
        })
        .join('') +
      '</div>' +
      `<div class="sd">${CONFIG.specialKinds[CHARACTERS[d.from].special.kind].desc}</div>` +
      '<div class="myH">こえ と 登場</div><div class="myGrid cv">' +
      ks
        .map(
          (k) =>
            `<button class="mch${d.cv === k ? ' on' : ''}" type="button" data-cv="${k}">${face(k)}<b>${CHARACTERS[k].name}</b></button>`,
        )
        .join('') +
      '</div>' +
      (ks.length < ROSTER.length
        ? `<p class="note">${icon('capsule')} なかまが ふえると、えらべる ひっさつと こえも ふえるよ</p>`
        : '');
  } else if (myEd.tab === 'look') {
    const row = (k, label) =>
      `<div class="myRow"><span class="ml">${label}</span><div class="mopts">` +
      MY_LOOK[k]
        .map((x) => {
          const v = Array.isArray(x) ? x[0] : x,
            on = d.look[k] === v ? ' on' : '';
          return Array.isArray(x)
            ? `<button class="mo${on}" type="button" data-lk="${k}" data-v="${v}">${x[1]}</button>`
            : `<button class="msw${on}" type="button" data-lk="${k}" data-v="${v}" style="--c:${v}" aria-label="${label}"></button>`;
        })
        .join('') +
      '</div></div>';
    h =
      `<button class="pill myDice" type="button" data-mydice="look">${icon('dice')} おまかせ</button>` +
      row('body', 'からだ') +
      row('head', 'あたま') +
      row('face', 'かお') +
      row('back', 'せなか') +
      row('hip', 'こし') +
      row('accent', 'ポイントの 色') +
      row('height', 'せの 高さ');
  } else {
    const opts = (i, list) =>
      '<div class="mopts nm">' +
      list
        .map(
          (w, j) =>
            `<button class="mo${d.name[i] === j ? ' on' : ''}" type="button" data-nm="${i}" data-i="${j}">${w}</button>`,
        )
        .join('') +
      '</div>';
    h =
      `<div class="myNm">${c.name}</div><button class="pill myDice" type="button" data-mydice="name">${icon('dice')} おまかせ</button>` +
      `<div class="myH">まえ</div>${opts(0, MY_NAMES.a)}<div class="myH">うしろ</div>${opts(1, MY_NAMES.b)}`;
  }
  const keep = myEd.tab === myEd.painted ? $('myBody').scrollTop : 0; // 同じ タブの なかで おした：スクロールの 場所を そのまま
  $('myBody').innerHTML = h;
  $('myBody').scrollTop = keep;
  myEd.painted = myEd.tab;
}
$('my').addEventListener('click', (e) => {
  const t = e.target.closest('[data-mytab]');
  if (t) {
    myEd.tab = t.dataset.mytab;
    paintMy();
    return;
  }
  const d = myEd.def;
  const st = e.target.closest('[data-st]');
  if (st) {
    const k = st.dataset.st,
      dd = Number(st.dataset.d),
      n = d.stats[k] + dd;
    if (dd > 0 ? !myCanUp(d.stats, k, MYC.total) : n < myRange(k)[0]) return;
    d.stats[k] = n;
    return myChange('stats');
  }
  const f = e.target.closest('[data-from]');
  if (f) {
    d.from = f.dataset.from;
    return myChange('from');
  }
  const v = e.target.closest('[data-cv]');
  if (v) {
    d.cv = v.dataset.cv;
    return myChange('cv');
  }
  const l = e.target.closest('[data-lk]');
  if (l) {
    const k = l.dataset.lk,
      x = MY_LOOK[k]?.find((y) => String(Array.isArray(y) ? y[0] : y) === l.dataset.v);
    if (x === undefined) return;
    d.look[k] = Array.isArray(x) ? x[0] : x;
    return myChange('look');
  }
  const nm = e.target.closest('[data-nm]');
  if (nm) {
    d.name[Number(nm.dataset.nm)] = Number(nm.dataset.i);
    return myChange('name');
  }
  const dice = e.target.closest('[data-mydice]');
  if (dice) {
    if (dice.dataset.mydice === 'name') {
      d.name = [Math.floor(Math.random() * MY_NAMES.a.length), Math.floor(Math.random() * MY_NAMES.b.length)];
      return myChange('name');
    }
    // おまかせ：体・色・せは どれか、パーツは 半分くらい「なし」
    for (const k of Object.keys(d.look)) {
      const L = MY_LOOK[k],
        x = MY_SLOTS.includes(k) && Math.random() < 0.5 ? L[0] : pickOne(L);
      d.look[k] = Array.isArray(x) ? x[0] : x;
    }
    return myChange('look');
  }
  if (e.target.closest('#myDone')) {
    myEd.def = myClean(myEd.def, MYC.total);
    record.my = myEd.def;
    saveRecord();
    myEd.dirty = true;
    sel.me = MY;
    saveSel();
    screens.go('free');
  }
});
$('my').addEventListener('pointerdown', (e) => {
  if (e.target === $('my')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
});
function enterMy() {
  myEd.def = myClean(record.my || myDefault(), MYC.total);
  myEd.dirty = false;
  myEd.painted = null;
  if (!record.my) {
    myEd.tab = 'look';
    myEd.def.name = [Math.floor(Math.random() * MY_NAMES.a.length), Math.floor(Math.random() * MY_NAMES.b.length)];
  }
  applyMy(myEd.def); // まだ つくって いない ときは 下書き（保存は まだ）
  if (!portraits[MY]) Object.assign(portraits, makePortraits({ only: [MY] }));
  preview.start(MY);
  paintMy();
  // 下書きの 体（いつもの いなずま）が まだ 読めて いない とき：読んでから 着がえる
  if (!CHARACTERS[MY].mixamo && !myNoModel) {
    const want = JSON.stringify(myEd.def.look);
    myEd.want = want;
    myLoad(myEd.def).then(() => {
      if (myEd.want === want && screens.current === 'my') myRefresh('look');
    });
  }
}
function exitMy() {
  preview.stop();
  if (!record.my)
    applyMy(null); // なにも 変えずに もどった：つくらない
  else if (myEd.dirty) Object.assign(portraits, makePortraits({ only: [MY] })); // 顔の 写真を 新しく
  if (!myOn()) {
    delete portraits[MY];
    if (me.key === MY) setChar(me, canUse(sel.me) ? sel.me : 'yu');
  } else if (me.key === MY && sel.me !== MY) setChar(me, sel.me);
  refreshPicker();
}

// ---------- なかまカプセル（js/capsule.js・js/machine.js・docs/gacha-events.md の 3）----------
// まわす（ボタン・ハンドルを ゆびで ぐるっと なぞる）→ コインを はらって くじ（その とき 保存）→ カプセルが 台座へ → タップで パカッ → 出た キャラが 登場 → 結果の カード
//   台座は はじめ 空っぽ（キャラは かくす）。画面を はなれたら えらんで いた キャラに もどす
//   とちゅうで はなれた とき：結果は もう 保存して ある。もう一度 来たら お金を とらずに カプセルを 出しなおす（res・shown）
//   phase：ready（まわせる）→ crank（ハンドルが 回る）→ roll（カプセルが ころがる）→ wait（あけるのを 待つ）→ open（パカッ）→ show（結果）
//   kind（K-1・docs/kids-wishes.md）：one（1回）・multi（10回 まとめて）・special（スペシャルカプセル）
//     multi：ハンドルが 2回 回る → 小さい カプセル 10こが 台座に ならぶ → 「ぜんぶ あける！」→ じゅんばんに パカッ（mopen。★★ いじょうは ゆっくり・★★★ は カメラが よる）
//       → いちばん レアな キャラが 台座に 登場 → 10まいの カード（タップで 台座の キャラが かわる）。とちゅうで「はやく あける」
//     special：マシンが 金色に 光る → にじいろの カプセル → パカッ（かみふぶき 多め）→ ★★★ の キャラ ＋ いろちがい（すぐ つかう 色に する）
//     1000 コインの ときは 先に「1000コイン つかうよ。いい？」（ask）。1回（100）は いままで どおり すぐ まわす
const cap = {
  on: false,
  phase: 'ready',
  kind: 'one',
  res: null,
  shown: true,
  spun: 0,
  angle: 0,
  a0: 0,
  turns: 1,
  t: 0,
  crankT: 0,
  tick: 0,
  hide: false,
  near: false,
  focus: 0,
  drag: null,
  aura: 0,
  ask: null,
  mi: 0,
  fast: false,
  pick: 0,
};
const capCost = (kind) => (kind === 'multi' ? CAP.multi.cost : kind === 'special' ? CAP.special.cost : CAP.cost);
const capLeft = (kind = 'one') =>
  kind === 'special' ? !specialDone(record, CAP) : !capsuleDone(record, CAP, gearLeft(record)); // まだ 出る ものが ある
const capCanPull = (kind = 'one') => capLeft(kind) && (record.coins || 0) >= capCost(kind);
const capBusy = () => cap.phase !== 'ready' && cap.phase !== 'show';
function capHideMe(h) {
  cap.hide = h;
  me.char.root.visible = !h;
}
function paintCapsule() {
  const coinsEl = $('capCoins');
  coinsEl.innerHTML = `${icon('coin')}<b>${record.coins || 0}</b>`;
  $('capRates').innerHTML =
    `でやすさ ${[1, 2, 3].map((t) => `<span class="r r${t}"><i>${'★'.repeat(t)}</i> ${CAP.rates[t]}%</span>`).join('')}`;
  $('capFaces').innerHTML = ROSTER.map((k) => {
    const c = CHARACTERS[k],
      on = owned(k),
      sk = on && skinFor(k);
    return `<div class="chr${on ? '' : ' lock'}${cap.res?.key === k && cap.phase === 'show' ? ' on' : ''}"><img src="${portraits[k]?.face || ''}" alt=""${sk ? ` class="v-${sk}"` : ''}><div class="nm">${on ? c.name : '？？？'}</div><i class="rar r${c.rarity}">${'★'.repeat(c.rarity)}</i>${on ? lvTag(k) : ''}</div>`;
  }).join('');
  const all = capsuleAll(record),
    st = Math.min(CAP.stamp.need, record.stamps || 0),
    nTk = tkCount(record);
  const gAll = GEAR_SLOTS.flatMap((s) => gearIds(s).filter((id) => gearDef(s, id).capsule)).length,
    gHave = gAll - gearLeft(record).length;
  const skAll = CAP.special.skins.length * ROSTER.length,
    skHave = skAll - skinLeft(record, CAP).length;
  $('capTk').innerHTML =
    `<span class="it">${icon('ticket')} へんしんチケット <b>${nTk}</b>まい</span><span class="it">${icon('racket')} とくべつな ギア <b>${gHave}</b>/${gAll}</span><span class="it">${icon('party')} いろちがい <b>${skHave}</b>/${skAll}</span><small>${nTk ? 'チケットは タワー・トーナメント・サバイバルで「自分の キャラ」の おわりから つかえる' : 'チケット・ギアは カプセルの おまけで ときどき 出る（★★★なら チケットは かならず）'}</small>`;
  $('capStamps').innerHTML = all
    ? `<small>${icon('party')} みんな そろった！ 同じ なかまが 出ると なかよし Lv が 上がるよ</small>`
    : `スタンプ <span class="st">${Array.from({ length: CAP.stamp.need }, (_, i) => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</span>` +
      `<small>${st >= CAP.stamp.need ? 'つぎは かならず 新しい なかま！' : `新しい なかまが 出なかったら 1こ。${CAP.stamp.need}こで つぎは かならず 新しい なかま`}</small>`;
  const go = $('capGo'),
    need = CAP.cost - (record.coins || 0),
    busy = capBusy();
  let hint = '';
  go.classList.toggle('open', cap.phase === 'wait');
  if (cap.phase === 'wait') {
    go.disabled = false;
    go.textContent = cap.kind === 'multi' ? 'ぜんぶ あける！' : 'あける！';
    hint = 'カプセルを タップしても あくよ';
  } else if (cap.phase === 'mopen') {
    go.disabled = cap.fast;
    go.textContent = 'はやく あける';
    hint = `${cap.mi}/${cap.res.list.length} こ あけたよ`;
  } else if (busy) {
    go.disabled = true;
    go.textContent = '出てくるよ…';
  } else if (!capLeft()) {
    go.disabled = true;
    go.textContent = 'コンプリート！';
    hint = 'みんな そろって なかよし Lv5、とくべつな ギアも ぜんぶ！';
  } else if (need > 0) {
    go.disabled = true;
    go.innerHTML = `${icon('coin')} あと ${need}`;
    hint = 'しあいや 練習で コインを ためよう';
  } else {
    go.disabled = false;
    go.innerHTML = `${icon('coin')} ${CAP.cost}で 1回 まわす`;
    hint = `マシンの ハンドルを ${TOUCH ? 'ゆび' : 'マウス'}で ぐるっと なぞっても まわせるよ`;
  }
  $('capHint').textContent = hint;
  // 10回 まとめて・スペシャル（K-1）：でやすさ を ボタンに 書く。たりない ときは「あと ○○」
  const more = (id, kind, title, note) => {
    const b = $(id),
      n = capCost(kind) - (record.coins || 0),
      left = capLeft(kind);
    b.disabled = busy || !left || n > 0;
    b.innerHTML = `<b>${title}</b><span>${!left ? 'コンプリート！' : `${icon('coin')}${n > 0 ? `あと ${n}` : capCost(kind)}`}</span><small>${note}</small>`;
  };
  more('capMulti', 'multi', '10回 まとめて', `10回めは ★★ いじょう 100%`);
  more(
    'capSp',
    'special',
    'スペシャル',
    skinLeft(record, CAP).length ? '★★★ 100%＋いろちがい' : '★★★ 100%（いろちがい コンプリート）',
  );
  $('capMore').hidden = busy;
  paintRun();
}
// 10回 まとめての とちゅう：あけた カプセルの 顔と、まだの カプセルの 色（10こ）
function paintRun() {
  const el = $('capRun'),
    r = cap.res,
    on = !!r?.multi && ['roll', 'wait', 'mopen'].includes(cap.phase);
  el.hidden = !on;
  if (!on) return;
  el.innerHTML = r.list
    .map(
      (d, i) =>
        `<i class="t${d.tier}${i < cap.mi ? ` k-${d.kind}` : ' q'}" style="--tc:${CAP.tier[d.tier].top}">${i < cap.mi ? `<img src="${portraits[d.key]?.face || ''}" alt="">` : ''}</i>`,
    )
    .join('');
}
// おまけ・もどり：コイン（Lv MAX）・とくべつな ギア（G-2）
function capGive(d) {
  if (d.refund) record.coins += d.refund;
  if (d.gear) {
    const g = gearSplit(d.gear);
    gearGive(record, g.slot, g.id);
  }
}
// 1000 コインの ときは 先に 聞く（K-1）。「つかう」で まわす・「やめる」で もどる
function capAsk(kind) {
  if (capBusy()) return false;
  if (!capCanPull(kind)) {
    if (capLeft(kind)) toast(`コインが ${capCost(kind)} いるよ`, 'coin');
    return false;
  }
  cap.ask = kind;
  $('capAskQ').innerHTML = `${icon('coin')} ${capCost(kind)}コイン つかうよ。いい？`;
  $('capAskN').textContent =
    kind === 'multi'
      ? '10回 まわすよ。10回めは かならず ★★ いじょう'
      : '★★★ の なかまが かならず 出るよ。いろちがい（キャラの 色）も 1つ';
  $('capsule').classList.add('ask');
  return true;
}
function capAskEnd(yes) {
  const kind = cap.ask;
  cap.ask = null;
  $('capsule').classList.remove('ask');
  if (yes && kind) capPull(false, false, kind);
}
// まわす：はらって くじ → ハンドルが 回る（swipe：ゆびで もう 回した ので すぐ 出す）。again：前の 結果を 出しなおす（お金は とらない）
function capPull(swipe = false, again = false, kind = 'one') {
  if (capBusy()) return false;
  if (!again) {
    if (!capCanPull(kind)) {
      if (capLeft(kind)) toast(`コインが ${capCost(kind)} いるよ`, 'coin');
      return false;
    }
    const c0 = record.coins;
    record.coins -= capCost(kind);
    let r;
    if (kind === 'multi') {
      const list = capsuleMulti(record, CAP, Math.random, gearLeft(record));
      for (const d of list) capGive(d);
      r = {
        multi: true,
        list,
        tier: Math.max(...list.map((d) => d.tier)),
        refund: list.reduce((n, d) => n + (d.refund || 0), 0),
      };
    } else {
      r =
        kind === 'special'
          ? capsuleSpecial(record, CAP, Math.random, gearLeft(record))
          : capsuleDraw(record, CAP, Math.random, gearLeft(record));
      capGive(r);
      if (r.skin) {
        const sk = tkSplit(r.skin);
        skinSet(record, sk.k, sk.v);
      } // いろちがい：すぐ つかう 色に（キャラを えらぶ 画面で もどせる）
    }
    saveRecord();
    cap.res = r;
    cap.shown = false;
    cap.kind = kind;
    countUp($('capCoins').querySelector('b'), c0, record.coins, 0.4, undefined, null);
  }
  initSound();
  $('capsule').classList.remove('res', 'ask');
  capHideMe(true);
  entrance.stop();
  bubble.hide();
  const K = cap.kind;
  machine.setSpecial(K === 'special');
  cap.phase = 'crank';
  cap.t = 0;
  cap.a0 = cap.angle;
  cap.turns = K === 'multi' ? 2 : 1;
  cap.crankT = swipe ? 0 : CAP.time.crank * (K === 'multi' ? 1.7 : K === 'special' ? 1.3 : 1);
  cap.spun = 0;
  cap.near = false;
  cap.mi = 0;
  cap.fast = false;
  cap.pick = 0;
  if (K === 'special') sfx.spx('charge', 0.5);
  paintCapsule();
  return true;
}
function capDispense() {
  cap.phase = 'roll';
  const r = cap.res;
  if (r.multi) {
    machine.dispenseMulti(
      r.list.map((d) => d.tier),
      { onLand: capLand },
    );
    for (let i = 0; i < r.list.length; i += 2)
      setTimeout(() => {
        if (cap.on && cap.phase === 'roll') sfx.pop();
      }, i * 130);
  } else {
    machine.dispense(r.tier, { onLand: capLand, rainbow: !!r.special });
    sfx.pop();
    setTimeout(() => {
      if (cap.on && cap.phase === 'roll') sfx.roll();
    }, CAP.time.drop * 1000);
  }
  paintCapsule();
}
function capLand() {
  if (!cap.on) return;
  const r = cap.res;
  cap.phase = 'wait';
  cap.near = !r.multi && r.tier >= 3; // ★★★：カメラが よる
  sfx.spx('thud', 0.35);
  if (r.multi) {
    if (r.tier >= 2) sfx.spx('sparkle', r.tier >= 3 ? 0.8 : 0.5);
  } else if (r.tier >= 2) {
    sfx.spx('sparkle', r.tier >= 3 ? 0.8 : 0.5);
    spx.sparkle(
      machine.capPos(new THREE.Vector3()).setY(showcase.pedTop + 0.4),
      CAP.tier[r.tier].glow,
      r.special ? 40 : r.tier >= 3 ? 26 : 14,
      2.2,
    );
  }
  paintCapsule();
}
function capOpen() {
  if (cap.phase !== 'wait') return;
  if (cap.res.multi) {
    cap.phase = 'mopen';
    cap.mi = 0;
    capNext();
    paintCapsule();
    return;
  }
  if (!machine.open({ onBurst: capBurst })) return;
  cap.phase = 'open';
  sfx.spx('charge', cap.res.special ? 0.6 : 0.35);
  paintCapsule();
}
// 10回 まとめて：つぎの 1こを あける。★★ いじょうは ゆっくり・★★★ は カメラが 台座に よる。fast：「はやく あける」の あと
function capNext() {
  if (!cap.on || cap.phase !== 'mopen') return;
  const list = cap.res.list,
    i = cap.mi,
    M = CAP.multi;
  if (i >= list.length) {
    capMultiDone();
    return;
  }
  const d = list[i];
  cap.near = !cap.fast && d.tier >= 3;
  if (d.tier >= 2 && !cap.fast) sfx.spx('charge', 0.25);
  const ok = machine.openSmall(i, {
    slow: cap.fast ? 0.3 : d.tier >= 2 ? M.slow : 1,
    onPop: (p) => {
      if (!cap.on || cap.phase !== 'mopen') return;
      sfx.open(d.tier);
      spx.sparkle(p, CAP.tier[d.tier].glow, 10 + d.tier * 6, 1.6);
      if (d.tier >= 3) {
        fx.burst(p.clone().setY(p.y + 0.3), 30, 0.6);
        fx.shake(0.03);
      }
      cap.mi = i + 1;
      paintCapsule();
      setTimeout(capNext, (cap.fast ? 0.05 : d.tier >= 3 ? 0.7 : 0.18) * 1000);
    },
  });
  if (!ok) setTimeout(capNext, 100); // まだ 台座に のって いない（さいごの 1こが のった あとなので ふつうは ない）
}
// 10こ ぜんぶ あいた：いちばん レアな キャラ（同じなら NEW → Lv UP）が 台座に 登場 → 10まいの カード
const capScore = (d) => d.tier * 10 + (d.kind === 'new' ? 5 : d.kind === 'up' ? 2 : 0);
function capMultiDone() {
  const list = cap.res.list;
  let best = 0;
  list.forEach((d, i) => {
    if (capScore(d) > capScore(list[best])) best = i;
  });
  cap.pick = best;
  const d = list[best],
    p = new THREE.Vector3(0, showcase.pedTop, HALF_L + 0.6);
  fx.burst(p.clone().setY(p.y + 0.4), CONFIG.cutin.confetti, d.tier >= 3 ? 1 : 0.7);
  spx.sparkle(p, CAP.tier[d.tier].glow, 24 + d.tier * 8, 3);
  capHideMe(false);
  preview.show(d.key);
  cap.phase = 'show';
  cap.near = true;
  cap.shown = true;
  paintCapsule();
  setTimeout(() => {
    if (cap.on && cap.phase === 'show') capResult();
  }, 700);
}
// パカッ：光と 紙ふぶき → 出た キャラが 台座へ 登場（js/entrance.js）。スペシャルは 紙ふぶき 多め・音も 高く 長く
function capBurst() {
  if (!cap.on) return;
  const r = cap.res,
    p = machine.capPos(new THREE.Vector3()),
    big = !!r.special;
  sfx.open(r.tier, big);
  fx.burst(
    p.clone().setY(p.y + 0.4),
    Math.round(CONFIG.cutin.confetti * (big ? CAP.special.confetti : 1)),
    r.tier >= 3 ? 1 : 0.7,
  );
  if (big)
    setTimeout(() => {
      if (cap.on) fx.burst(p.clone().setY(p.y + 1.1), CONFIG.cutin.confetti, 1);
    }, 380);
  spx.sparkle(p, CAP.tier[r.tier].glow, (24 + r.tier * 8) * (big ? 2 : 1), 3);
  if (r.tier >= 3) fx.shake(big ? 0.08 : 0.05);
  capHideMe(false);
  preview.show(r.key);
  cap.phase = 'show';
  cap.near = true;
  cap.shown = true;
  setTimeout(() => {
    if (cap.on && cap.phase === 'show') capResult();
  }, 700);
}
// 結果の 板の 下：つかって みる・もう1回（同じ まわし方。1000 コインは 聞いてから）
const capButtons = () =>
  `<div class="formats"><button class="big" id="capUse" type="button">つかって みる</button><button class="big sub" id="capAgain" type="button">${capCanPull(cap.kind) ? (cap.kind === 'multi' ? 'もう10回' : 'もう1回') : 'とじる'}</button></div>`;
const capGearHtml = (gears) =>
  gears.length
    ? `<div class="tks gearB"><div class="tkH">${icon('racket')} おまけ！ とくべつな ギア${gears.length > 1 ? ` ×${gears.length}` : ''}</div>${gears
        .map((x) => {
          const g = gearSplit(x),
            d = gearDef(g.slot, g.id);
          return `<div class="tkC"><i class="sw" style="--gc:${gearColor(d)}">${gearIc(g.slot)}</i><b>${d.name}</b><small>◎ ${d.good}</small></div>`;
        })
        .join('')}</div>`
    : '';
function capResult() {
  machine.setSpecial(false);
  if (cap.res.multi) {
    capResultMulti();
    return;
  }
  const r = cap.res,
    c = CHARACTERS[r.key],
    T = CAP.tier[r.tier];
  const ups = (CAP.boost[c.type] || []).map((s) => STAT_NAME[s]).join('・');
  const head = r.kind === 'new' ? 'NEW！' : r.kind === 'up' ? 'Lv UP！' : 'Lv MAX！';
  const sub =
    r.kind === 'new'
      ? `あたらしい なかま！ フリーたいせんで えらべるよ${r.pity ? `<br>（スタンプ ${CAP.stamp.need}こ たまって いたよ）` : ''}`
      : r.kind === 'up'
        ? `なかよし <b>Lv${r.lv}</b>！ ${ups}が 少し 強く なった${r.lv === CAP.lv.gold ? '<br>ラケットの 光が 金色に！' : r.lv === CAP.lv.aura ? '<br>キラキラの オーラ！' : ''}`
        : `もう Lv${CAP.lv.max}！ コインが <b>${r.refund}</b> もどったよ`;
  const tks = r.tickets || [];
  const line = r.special
    ? r.skin
      ? 'スペシャルだ{ロボ}！ いろちがいも 出た{ロボ}！ キャラの 色が かわる{ロボね}！'
      : 'スペシャルだ{ロボ}！ スーパーレアの なかま{ロボ}！'
    : r.gear
      ? 'とくべつな ギアも 出た{ロボ}！ キャラを えらぶ 画面の「ギア」で そうび して みて{ロボね}！'
      : tks.length && r.kind !== 'new'
        ? 'へんしんチケットも 出た{ロボ}！ タワーで つかって みて{ロボね}！'
        : r.kind === 'new'
          ? r.tier >= 3
            ? 'スーパーレアだ{ロボ}！ すごい{ロボ}！'
            : 'あたらしい なかまだ{ロボ}！'
          : r.kind === 'up'
            ? 'もっと なかよしに なった{ロボ}！'
            : 'コインが もどった{ロボ}！';
  // いろちがい（スペシャル）：タップで 台座に その キャラ（その 色）
  const skin = !r.special
    ? ''
    : r.skin
      ? (() => {
          const { v, k } = tkSplit(r.skin),
            V = CONFIG.variants[v];
          return `<div class="tks skinB"><div class="tkH">${icon('party')} スペシャル！ いろちがい</div><button class="tkC" type="button" data-show="${k}"><img src="${portraits[k]?.face || ''}" alt="" class="v-${v}"><b>${V.name}の ${CHARACTERS[k].name}</b><small>${owned(k) ? 'タップで 台に 出るよ。色は キャラを えらぶ 画面で かえられる' : 'まだ なかまに なって いない キャラ。なかまに なったら この 色に なるよ'}（強さは そのまま）</small></button></div>`;
        })()
      : `<div class="tks skinB"><div class="tkH">${icon('party')} いろちがいは もう ぜんぶ もって いるよ</div></div>`;
  const tkHtml =
    capGearHtml(r.gear ? [r.gear] : []) +
    (tks.length
      ? `<div class="tks"><div class="tkH">${icon('ticket')} おまけ！ へんしんチケット${tks.length > 1 ? ` ×${tks.length}` : ''}</div>${tks.map((key) => `<div class="tkC v-${tkSplit(key).v}">${tkFace(key)}<b>${tkName(key)}</b><small>${CONFIG.variants[tkSplit(key).v].meDesc}</small></div>`).join('')}</div>`
      : '');
  if (tks.length) meetNote('ticket');
  $('capResult').innerHTML =
    `<div class="cr t${r.tier} k-${r.kind}${r.special ? ' sp' : ''}"><div class="kd">${head}</div>` +
    `<div class="who" style="--tc:${T.top}"><img src="${portraits[r.key]?.face || ''}" alt=""${skinFor(r.key) ? ` class="v-${skinFor(r.key)}"` : ''}><div><span class="rar r${r.tier}">${'★'.repeat(r.tier)}</span> <small style="display:inline">${T.name}</small><b>${c.name}</b><span class="ty" style="background:${TYPE_COLOR[c.type]}">${c.type}</span>${lvTag(r.key) ? `<span class="lvb">なかよし Lv${lvOf(r.key)}</span>` : ''}</div></div>` +
    `<div class="sub">${sub}</div>${skin}${tkHtml}<div class="nv"><div class="face"></div><p>${escapeHtml(navi.fmt(line))}</p></div>${capButtons()}</div>`;
  $('capResult').querySelector('.face').replaceChildren(navi.faceFor('happy'));
  $('capsule').classList.add('res');
  paintCapsule();
  sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', 'happy', r.kind === 'new' || r.special ? 'great' : 'nice');
  if (r.kind === 'new' && capsuleAll(record))
    setTimeout(() => {
      if (cap.on) toast('なかま コンプリート！ ずかんに トロフィーが ふえたよ', 'medal');
    }, 1200);
}
// 10回 まとめての 結果：10まいの カード（タップで 台座の キャラが かわる）・まとめ（NEW・Lv UP・もどった コイン）・おまけ
function capResultMulti() {
  const r = cap.res,
    L = r.list,
    n = (k) => L.filter((d) => d.kind === k).length;
  const tks = L.flatMap((d) => d.tickets || []),
    gears = L.map((d) => d.gear).filter(Boolean);
  const cards = L.map(
    (d, i) =>
      `<button class="mc t${d.tier} k-${d.kind}${i === cap.pick ? ' on' : ''}" type="button" data-i="${i}" style="--tc:${CAP.tier[d.tier].top}"><img src="${portraits[d.key]?.face || ''}" alt=""><b>${d.kind === 'new' ? 'NEW' : d.kind === 'up' ? `Lv${d.lv}` : 'MAX'}</b><i class="rar r${d.tier}">${'★'.repeat(d.tier)}</i></button>`,
  ).join('');
  const sum =
    [n('new') && `NEW ${n('new')}`, n('up') && `Lv UP ${n('up')}`, n('max') && `Lv MAX ${n('max')}`]
      .filter(Boolean)
      .join('・') + (r.refund ? `（コイン ＋${r.refund}）` : '');
  const tk = tks.length
    ? `<div class="tks"><div class="tkH">${icon('ticket')} おまけ！ へんしんチケット ×${tks.length}</div><div class="tkRow">${tks.map((key) => tkFace(key)).join('')}</div></div>`
    : '';
  if (tks.length) meetNote('ticket');
  const best = L[cap.pick];
  const line = n('new')
    ? `あたらしい なかまが ${n('new')}人 来た{ロボ}！`
    : best.tier >= 3
      ? 'スーパーレアが 出た{ロボ}！'
      : 'みんな もっと なかよしに なった{ロボ}！';
  $('capResult').innerHTML =
    `<div class="cr multi t${r.tier}"><div class="kd">10回 けっか！</div><div class="mres">${cards}</div>` +
    `<div class="sub">${sum}<br>カードを タップすると 台の キャラが かわるよ</div>${capGearHtml(gears)}${tk}` +
    `<div class="nv"><div class="face"></div><p>${escapeHtml(navi.fmt(line))}</p></div>${capButtons()}</div>`;
  $('capResult').querySelector('.face').replaceChildren(navi.faceFor('happy'));
  $('capsule').classList.add('res');
  paintCapsule();
  sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', 'happy', n('new') || best.tier >= 3 ? 'great' : 'nice');
  if (n('new') && capsuleAll(record))
    setTimeout(() => {
      if (cap.on) toast('なかま コンプリート！ ずかんに トロフィーが ふえたよ', 'medal');
    }, 1200);
}
function enterCapsule() {
  if (G.match || G.phase !== 'title') clearCourt();
  preview.stop();
  cap.on = true;
  cap.focus = 0;
  cap.near = false;
  cap.spun = 0;
  cap.ask = null;
  $('capsule').classList.remove('res', 'ask');
  machine.reset();
  capHideMe(true);
  me.pos.set(0, 0, HALF_L + 0.6);
  me.vel.set(0, 0, 0);
  me.target.copy(me.pos);
  if (cap.res && !cap.shown) {
    cap.phase = 'ready';
    capPull(false, true);
  } // とちゅうで はなれた：もう一度 出す（お金は もう はらった）
  else {
    cap.phase = 'ready';
    paintCapsule();
  }
}
function exitCapsule() {
  cap.on = false;
  cap.drag = null;
  cap.ask = null;
  $('capsule').classList.remove('ask');
  machine.reset();
  entrance.stop();
  bubble.hide();
  capHideMe(false);
  if (me.key !== sel.me || me.variant || me.skin !== skinFor(sel.me)) setChar(me, sel.me);
  me.spinY = 0;
  me.lookAt = null;
}
const capFast = () => {
  if (cap.phase === 'mopen' && !cap.fast) {
    cap.fast = true;
    paintCapsule();
  }
}; // 10回：のこりを はやく あける
$('capGo').addEventListener('click', () => {
  if (cap.phase === 'wait') capOpen();
  else if (cap.phase === 'mopen') capFast();
  else capPull(false, false, 'one');
});
$('capMulti').addEventListener('click', () => capAsk('multi'));
$('capSp').addEventListener('click', () => capAsk('special'));
$('capYes').addEventListener('click', () => capAskEnd(true));
$('capNo').addEventListener('click', () => capAskEnd(false));
$('capResult').addEventListener('click', (e) => {
  const mc = e.target.closest('.mc[data-i]'); // 10回：カードの キャラを 台座に
  if (mc) {
    cap.pick = +mc.dataset.i;
    for (const b of $('capResult').querySelectorAll('.mc')) b.classList.toggle('on', b === mc);
    capHideMe(false);
    preview.show(cap.res.list[cap.pick].key);
    return;
  }
  const sh = e.target.closest('[data-show]'); // いろちがい：その キャラを 台座に
  if (sh) {
    capHideMe(false);
    preview.show(sh.dataset.show);
    return;
  }
  if (e.target.closest('#capUse')) {
    const k = me.key;
    if (!canUse(k)) {
      toast('まだ なかまに なって いないよ', 'capsule');
      return;
    }
    sel.me = k;
    saveSel();
    screens.go('free');
    return;
  }
  if (e.target.closest('#capAgain')) {
    if (capCanPull(cap.kind)) {
      if (cap.kind === 'one') capPull(false, false, 'one');
      else capAsk(cap.kind);
    } else {
      $('capsule').classList.remove('res');
      cap.phase = 'ready';
      paintCapsule();
    }
  }
});
// ハンドルを ゆびで なぞる（板の ない 所）：なぞった 長さ ぶん 回る。CAP.turn で 1回 → まわす（1回の くじ）。タップ：カプセルを あける・キャラを つつく
$('capsule').addEventListener('pointerdown', (e) => {
  if (e.target !== $('capsule') || cap.ask) return;
  cap.drag = { x: e.clientX, y: e.clientY, at: performance.now(), len: 0 };
  if (cap.phase === 'ready' && !capCanPull() && capLeft()) toast(`コインが ${CAP.cost} いるよ`, 'coin');
});
window.addEventListener('pointermove', (e) => {
  const d = cap.drag;
  if (!d || !cap.on) return;
  const step = Math.hypot(e.clientX - d.x, e.clientY - d.y);
  d.x = e.clientX;
  d.y = e.clientY;
  d.len += step;
  if (cap.phase !== 'ready' || !capCanPull()) return;
  cap.spun += step;
  cap.angle += (step / CAP.turn) * Math.PI * 2;
  if (cap.spun >= CAP.turn) {
    cap.drag = null;
    capPull(true, false, 'one');
  }
});
window.addEventListener('pointerup', (e) => {
  const d = cap.drag;
  cap.drag = null;
  if (!d || !cap.on || d.len > 12 || performance.now() - d.at > 500) return;
  if (cap.phase === 'wait') capOpen();
  else if (cap.phase === 'mopen') capFast();
  else if (cap.phase === 'show' && overChar(e.clientX, e.clientY)) {
    const text = entrance.poke(me, performance.now() / 1000);
    if (text) bubble.show(text);
  } else if (cap.phase === 'ready' && capCanPull())
    toast(`ハンドルを ${TOUCH ? 'ゆび' : 'マウス'}で ぐるっと なぞってね`);
});
// まいコマ：ハンドル（カチッ）・カメラ（マシンと 台座が 板の ない あきに 入る。★★★ と 結果は 台座に よる）・なかよし Lv5 の キラキラ
const capV = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
function capUpdate(dt) {
  if (cap.phase === 'crank') {
    cap.t += dt;
    const u = cap.crankT > 0 ? Math.min(1, cap.t / cap.crankT) : 1;
    if (cap.crankT > 0)
      cap.angle = cap.a0 + Math.PI * 2 * cap.turns * (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2); // 10回 まとめては 2回 回る
    if (u >= 1) capDispense();
  }
  machine.setAngle(cap.angle);
  const k = Math.floor(cap.angle / (Math.PI / 4));
  if (k !== cap.tick) {
    if (k > cap.tick) sfx.crank(k);
    cap.tick = k;
  }
  // カメラ
  const K = CAP.cam,
    r = freeRegion(dt),
    tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
    th = tv * camera.aspect;
  cap.focus += ((cap.near ? 1 : 0) - cap.focus) * Math.min(1, dt * 2.2);
  const f = cap.focus,
    mx = machine.root.position.x;
  const xl = THREE.MathUtils.lerp(mx + Math.max(0.75, machine.reach + K.pad), 1.05, f),
    xr = THREE.MathUtils.lerp(-1.45, -1.05, f); // 画面の 左（+x）〜 右（-x）
  const w = xl - xr,
    h = THREE.MathUtils.lerp(2.35, 2.25 * (me.size || 1), f),
    cx = (xl + xr) / 2,
    cz = HALF_L + 0.75;
  const d = THREE.MathUtils.clamp(
    Math.max((w * K.margin) / ((r.x1 - r.x0) * th), (h * K.margin) / ((r.y1 - r.y0) * tv)),
    2.4,
    16,
  );
  capV.look.set(cx, K.y + f * 0.05, cz);
  capV.pos.set(cx, K.y + K.lift * (d / 6), cz - d);
  camN.copy(capV.pos);
  showcase.frame(camera, capV.pos, capV.look, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, lookN);
}
window.__game.capsule = { cap, machine, pull: capPull, open: capOpen, ask: capAsk, answer: capAskEnd, record }; // 動作確認用
window.__game.practice = { targets, start: startPractice, record, trophies: () => trophiesNow() }; // 動作確認用

// 画質（じどう・高・ふつう・軽い・なし）。「じどう」は、遅いと1段ずつ下がる
function buildQuality() {
  const st = post.state();
  const opts = [
    ['auto', st.choice === 'auto' ? `自動（${CONFIG.post.quality[st.tier].label}）` : '自動'],
    ...Object.entries(CONFIG.post.quality).map(([k, v]) => [k, v.label]),
  ];
  // この きかい で黒くなった画質には「くらくなる」と出す（押せば、もう一度ためせる）
  $('pickQuality').innerHTML = opts
    .map(
      ([k, l]) =>
        `<button data-q="${k}" class="${st.choice === k ? 'on' : ''}"${!st.available && CONFIG.post.quality[k]?.post ? ' disabled' : ''}>${l}${st.broken.includes(k) ? '<small>（暗くなる）</small>' : ''}</button>`,
    )
    .join('');
}
$('pickQuality').onclick = (e) => {
  const b = e.target.closest('[data-q]');
  if (b && !b.disabled) post.choose(b.dataset.q);
};
// コーチ ON/OFF（せってい）
function buildSettings() {
  buildQuality();
  for (const b of $('pickCoach').querySelectorAll('[data-c]'))
    b.classList.toggle('on', (b.dataset.c === 'on') === G.coach);
  const v = getVolume();
  for (const [id, k] of [
    ['volMusic', 'music'],
    ['volSfx', 'sfx'],
  ]) {
    $(id).value = Math.round(v[k] * 100);
    $(id + 'N').textContent = `${Math.round(v[k] * 100)}%`;
  }
}
// おんがく・こうかおん（0〜100%。この端末に覚える）。こうかおん は、動かしたら打つ音で ためし に鳴らす
for (const [id, k] of [
  ['volMusic', 'music'],
  ['volSfx', 'sfx'],
]) {
  $(id).step = CONFIG.sound.volumeStep;
  $(id).addEventListener('input', () => {
    initSound();
    setVolume(k, Number($(id).value) / 100);
    $(id + 'N').textContent = `${$(id).value}%`;
  });
  if (k === 'sfx') $(id).addEventListener('change', () => sfx.hit(0.6, { kind: 'spin' }));
}
$('pickCoach').onclick = (e) => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  G.coach = b.dataset.c === 'on';
  try {
    localStorage.setItem('tennis.coach', G.coach ? 'on' : 'off');
  } catch {
    /* 保存できなくても遊べる */
  }
  buildSettings();
};
// 遊び方（12/13）：しくみ ごとの カード。上の ボタンで きりかえ（さいごに 見た カードを 覚えて おく）。数は js/config.js から
let helpAt = 'ctrl';
function helpTab(t) {
  helpAt = t;
  for (const b of document.querySelectorAll('[data-htab]')) b.classList.toggle('on', b.dataset.htab === t);
  for (const c of document.querySelectorAll('#help .hc')) c.classList.toggle('on', c.dataset.hc === t);
  $('help').querySelector('.card').scrollTop = 0;
}
for (const el of document.querySelectorAll('[data-cfg]'))
  el.textContent = { capCost: CONFIG.capsule.cost, capStamp: CONFIG.capsule.stamp.need }[el.dataset.cfg] ?? '';
$('help').addEventListener('click', (e) => {
  const t = e.target.closest('[data-htab]');
  if (t && t.dataset.htab !== helpAt) helpTab(t.dataset.htab); // 音は ボタンの 音（上の 画面ごとの click）
});
// はじめての ひとこと（ひっさつチャンス・ロブ／ドロップ・フィーバー・CPU の ひっさつ・ボス）を、もういちど 出す（できるまで くりかえす）
$('seenReset').onclick = () => {
  seen.clear();
  for (const k of Object.keys(hintN)) delete hintN[k];
  try {
    localStorage.removeItem(SEEN_KEY);
    localStorage.removeItem(HINTN_KEY);
  } catch {
    /* 保存できなくても遊べる */
  }
  toast('はじめての ひとことを もう一度 出すよ');
};
// 画質ごとの細かさ（影・低い木・観客の動き）。「いちばん軽い」は古いタブレット用
let shadowsOn = true;
function applyDetail() {
  const q = CONFIG.post.quality[post.tier];
  const sh = q.shadows !== false;
  if (sh !== shadowsOn) {
    shadowsOn = sh;
    renderer.shadowMap.enabled = sh;
    scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) m.needsUpdate = true;
    }); // 影のある・なしで、材質を作り直す
  }
  light?.shadowCap(q.shadowSize); // 画質ごとの 影の 絵の 大きさ（VS-1）
  setLookTier(post.tier); // VS-5：つやを 出す 画質か（?vs=1。js/look.js）
  scene.traverse((o) => {
    if (o.userData.liteHide) o.visible = !q.lite;
  });
  document.body.classList.toggle('lite', !!q.lite); // 画面のぼかし（CSS）もしない
  stadium.setLite(q.lite);
}
post.onChange((st, why) => {
  buildQuality();
  applyDetail();
  if (why === 'auto') showTip(`がしつ「${st.label}」に しました`, 'miss');
  if (why === 'broken') showTip(`画面が 暗いので がしつ「${st.label}」に しました`, 'miss');
});
buildQuality();
applyDetail();

// ---------- 画面（タイトル → メニュー → フリーたいせん → 試合 → けっか）----------
// 画面ごとの出し入れは js/screens.js。試合中（G.phase が serve・rally など）は、どの画面も出さない
// タイトル・メニューのあいだは G.phase = 'title'（試合は止まっている。カメラはコートのまわりを回る）
// 画面のつなぎ（docs/screens-3d.md の A）：ちがう流れの画面へは ボール・ワイプ（js/screens.js）。画面が変わったら カメラが「シュッ」と 動く（js/director.js）
//   同じ流れの中（キャラ選び ↔ コートと てんき・メニュー ↔ あそびかた・せってい）は ワイプせず、すーっという音だけ
const director = createDirector();
// ---------- 画面ごとの「場所」（js/showcase.js・docs/screens-3d.md の B）----------
let themeKey = null,
  rimK = 0;
// タワーの 進み具合・カップの ゆうしょうを 3D に
function paintShowcase() {
  showcase.setTower({ floor: tower.floor, clears: tower.clears });
  showcase.setCups(Object.fromEntries(CUPS.map((c) => [c.id, cupWins(c.id)])));
  showcase.setShelf(trophiesNow(), zk.fresh);
  growStadium(true);
}
// ---------- メニュー（K-2・docs/kids-wishes.md）：上の タブ・おすすめの 帯・うしろの 3D の 順ぐり ----------
// おすすめの 帯：その 子の いまに 合わせた カードを 上から CONFIG.showcase.menu.cards まい（bandCards）。every 秒ごとに 次へ。
//   カードには 見せる 場所（view：CONFIG.showcase.view の menu…）が あり、うしろの カメラも その 場所へ「シュッ」と 動く。その 遊びの タイルが 光る（.tease）
//   タップで その 遊びへ（go・opt）。タブ（menu.tab）は この ゲームを ひらいて いる 間 おぼえる（カプセルから もどると「なかま」の まま）
const menu = { tab: 'play' };
const tour = { i: 0, t: 0, place: null, cards: [] };
function menuTab(tab) {
  menu.tab = tab;
  for (const b of $('menu').querySelectorAll('[data-mtab]')) {
    const on = b.dataset.mtab === tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  for (const p of $('menu').querySelectorAll('[data-mpane]')) p.hidden = p.dataset.mpane !== tab;
}
// カード：id・go（画面）・opt（画面に わたす）・tile（光らせる タイル）・view（3D の 場所）・k（色）・t（見出し）・s（ひとこと）・img か ic（絵）・nw（NEW）
function bandCards() {
  const M = CONFIG.showcase.menu,
    out = [],
    body = (k) => portraits[k]?.body || '';
  const add = (c) => {
    if (out.length < M.cards && !out.some((x) => x.id === c.id)) out.push(c);
  };
  const notOwned = ROSTER.filter((k) => !owned(k)),
    name = (k) => CHARACTERS[k].name;
  // はじめての 子：まず 練習
  if (!record.tutDone && !record.wins && !record.losses)
    add({
      id: 'tut',
      go: 'practice',
      tile: '[data-mode="practice"]',
      view: 'menuPractice',
      k: 'practice',
      t: 'はじめての 練習',
      s: 'ロボマルと 打ち方を おぼえよう',
      img: body('robo'),
      nw: true,
    });
  // カプセル：スペシャルが 回せる → スペシャル。1回 回せる → ふつう（まだ いない 子の かげ）
  if (capCanPull('special')) {
    const top = ROSTER.filter((k) => CHARACTERS[k].rarity === CAP.special.tier),
      k = pickOne(top.filter((x) => !owned(x))) || pickOne(top);
    add({
      id: 'cap',
      go: 'capsule',
      tile: '[data-mode="capsule"]',
      view: 'menuFree',
      k: 'special',
      t: 'スペシャルカプセル',
      s: owned(k) ? `★★★ かくてい ＋ いろちがい！` : `★★★ かくてい！ ${name(k)}が 出るかも`,
      img: body(k),
      imgCls: owned(k) ? 'v-gold' : '',
    });
  } else if (capCanPull()) {
    const k = pickOne(notOwned);
    add({
      id: 'cap',
      go: 'capsule',
      tile: '[data-mode="capsule"]',
      view: 'menuFree',
      k: 'capsule',
      t: 'なかまカプセル',
      s: `コイン ${CAP.cost}で 1回！ だれが 出るかな？`,
      ...(k ? { img: body(k), imgCls: 'hide' } : { ic: 'capsule' }),
    });
  }
  // 新しく 手に 入れた ギア・新しい トロフィー
  if (record.gearNew.length) {
    const { slot } = gearSplit(record.gearNew[0]);
    add({
      id: 'gear',
      go: 'shop',
      opt: { slot },
      tile: `[data-mode="shop"][data-ss="${slot}"]`,
      view: 'menuFree',
      k: 'shop',
      t: '新しい ギア！',
      s: 'おみせで そうび してみよう',
      ic: slot === 'shoes' ? 'shoe' : 'racket',
      nw: true,
    });
  }
  if (trophyFresh().length)
    add({
      id: 'trophy',
      go: 'zukan',
      opt: { tab: 'rec' },
      tile: '[data-mode="zukan"][data-zt="rec"]',
      view: 'menuShelf',
      k: 'rec',
      t: '新しい トロフィー！',
      s: 'たなに かざったよ。見に いこう',
      ic: 'cupG',
      nw: true,
    });
  // マイせんしゅ：まだ つくって いない
  if (!myOn())
    add({
      id: 'my',
      go: 'my',
      tile: '[data-mode="my"]',
      view: 'menuFree',
      k: 'my',
      t: 'マイせんしゅを つくろう',
      s: '見た目・つよさ・ひっさつを じぶんで',
      ic: 'dice',
      nw: true,
    });
  // タワー：つぎの あいて（まだ 勝って いない ボスは かげ）
  {
    const f = towerFloor(),
      key = towerCpu(f, meNow()),
      hide = hidden(f),
      V = CONFIG.variants[f.variant];
    add({
      id: 'tower',
      go: 'tower',
      tile: '[data-mode="tower"]',
      view: 'menuTower',
      k: 'tower',
      t: `タワー ${f.floor}階`,
      s: hide ? `${bossWord(f)}の 階！ だれが 来るかな？` : `つぎの あいて：${V ? V.name : ''}${name(key)}`,
      img: body(key),
      imgCls: hide ? 'hide' : f.variant ? `v-${f.variant}` : '',
    });
  }
  // トーナメント：とちゅう → つづき。まだ ゆうしょう して いない カップ
  {
    const c = cupRun && !cupRun.done ? cupOf(cupRun.cup) : CUPS.filter(cupOpen).find((x) => !cupWins(x.id));
    if (c)
      add({
        id: 'cup',
        go: 'cup',
        tile: '[data-mode="cup"]',
        view: 'menuCup',
        k: 'cup',
        t: c.name,
        s: cupRun && !cupRun.done ? `${roundOf(cupRun).name}から つづき` : '8人で ゆうしょうを 目指せ',
        ic: c.icon,
      });
  }
  add({
    id: 'free',
    go: 'free',
    tile: '[data-mode="free"]',
    view: 'menuFree',
    k: 'free',
    t: 'フリーたいせん',
    s: `${name(canUse(sel.me) ? sel.me : 'yu')}で しあい！`,
    img: body(canUse(sel.me) ? sel.me : 'yu'),
    imgCls: handOf('me', canUse(sel.me) ? sel.me : 'yu') === 'L' ? 'flip' : '',
  });
  add({
    id: 'surv',
    go: 'surv',
    tile: '[data-mode="surv"]',
    view: 'menuPractice',
    k: 'surv',
    t: 'サバイバル',
    s: survBest() ? `ベストは ${survBest()}人。こえられる？` : 'ハート3つで 何人 勝ちぬける？',
    ic: 'burst',
  });
  return out;
}
function paintBand() {
  const el = $('mBand'),
    c = tour.cards[tour.i];
  if (!c) {
    el.innerHTML = '';
    return;
  }
  const art = c.img
    ? `<span class="bArt"><img src="${c.img}" alt=""${c.imgCls ? ` class="${c.imgCls}"` : ''}></span>`
    : c.ic
      ? `<span class="bArt ic">${icon(c.ic)}</span>`
      : '';
  el.innerHTML =
    `<button class="bCard k-${c.k}" type="button" data-band="${tour.i}">${art}<span class="bTxt"><em${c.nw ? ' class="nw"' : ''}>${c.nw ? 'NEW' : 'おすすめ'}</em><b>${escapeHtml(c.t)}</b><small>${escapeHtml(c.s)}</small></span><span class="bGo">いく！</span></button>` +
    (tour.cards.length > 1
      ? `<span class="bDots">${tour.cards.map((_, i) => `<i${i === tour.i ? ' class="on"' : ''}></i>`).join('')}</span>`
      : '');
}
// いま 帯に 出して いる 遊びの タイルを 光らせる
function tourPaint() {
  const c = tour.place && tour.cards[tour.i];
  for (const b of $('menu').querySelectorAll('.modes [data-mode]'))
    b.classList.toggle('tease', !!c && b.matches(c.tile));
}
function tourGo(i) {
  const c = tour.cards[i];
  tour.i = i;
  tour.t = 0;
  paintBand();
  tourPaint();
  if (c && c.view !== tour.place) {
    tour.place = c.view;
    swoopWant = { dur: CONFIG.showcase.menu.swoop, ease: 'inout' };
  }
}
function tourStart() {
  tour.cards = bandCards();
  tour.i = 0;
  tour.t = 0;
  tour.place = tour.cards[0]?.view || 'menuFree';
  paintBand();
  tourPaint();
}
function tourStop() {
  tour.place = null;
  tourPaint();
}
function tourStep(dt) {
  if (screens.current !== 'menu' || !tour.place || tour.cards.length < 2) return;
  if ((tour.t += dt) >= CONFIG.showcase.menu.every) tourGo((tour.i + 1) % tour.cards.length);
}
// いまの画面で 決まった カメラを 使うか（ない ときは 回るカメラ）
function placeView() {
  const s = screens.current;
  if (s === 'tower' || s === 'cup') return s;
  if (s === 'zukan' && zk.tab === 'rec') return 'shelf';
  if (s === 'menu' && tour.place) return tour.place;
  return null;
}
// メニューの カメラ：板（.mBody）の ない 所に 見せる（横長は 板の 左の まん中・たて長は タブと 帯の あいだ）。-1〜1。0.25秒ごとに はかる
const mshift = { fx: null, fy: null };
let mshiftT = 0;
function menuShift(dt) {
  if ((mshiftT -= dt) > 0) return mshift;
  mshiftT = 0.25;
  const W = innerWidth,
    H = innerHeight,
    b = $('menu').querySelector('.mBody')?.getBoundingClientRect(),
    t = $('menu').querySelector('.mTabs')?.getBoundingClientRect();
  mshift.fx = mshift.fy = null;
  if (!b || !b.width) return mshift;
  if (!view.portrait)
    mshift.fx = Math.max(-0.8, ((2 * b.left) / W - 2) / 2); // 左はし（-1）と 板の 左（2*left/W-1）の まん中
  else mshift.fy = Math.min(0.8, 1 - ((t ? t.bottom : 60) + b.top - 30) / H); // タブの 下と 帯の 上（はみ出す 絵の ぶん 少し 上）の まん中
  return mshift;
}
// ロボマルの 球出し（れんしゅうの 画面・メニューで れんしゅうを 見せる間）：ほんとうの ボールの 動き（stepBall）で
const feed = { t: 0.6, live: false, bounces: 0, after: 0 },
  feedEvents = [];
function updateFeed(dt) {
  const want =
    G.phase === 'title' &&
    (screens.current === 'practice' || (screens.current === 'menu' && tour.place === 'menuPractice'));
  if (!want) {
    if (feed.live) {
      ball.p.set(0, -10, 0);
      ball.v.set(0, 0, 0);
      ball.w.set(0, 0, 0);
    }
    feed.live = false;
    feed.t = 0.6;
    return;
  }
  if (cpu.key !== 'robo') setChar(cpu, 'robo');
  if (!feed.live && (feed.t -= dt) <= 0) {
    const F = CONFIG.practice.feed;
    holdFeedBall();
    const v = solveShot(ball.p, rand(-F.x, F.x), rand(F.z[0], F.z[1]), rand(F.time[0], F.time[1]) * timeK(), 'spin', 0);
    ball.v.copy(v);
    ball.w.copy(v.w);
    ball.kind = 'spin';
    ball.netHit = false;
    ball.bounceK = null;
    ball.hold = 0;
    cpu.char.act(isFore(cpu, ball.p.x) ? 'fore' : 'back');
    cpu.char.hit(ball.p);
    if (screens.current === 'practice') sfx.hit(0.3, { pos: ball.p, kind: 'spin' });
    feed.live = true;
    feed.bounces = 0;
    feed.after = 0;
  }
  if (!feed.live) return;
  for (let n = Math.max(1, Math.round(dt / STEP)); n > 0; n--) {
    feedEvents.length = 0;
    stepBall(ball, STEP, feedEvents);
    for (const e of feedEvents)
      if (e.type === 'bounce') {
        feed.bounces++;
        if (e.vy > 1) fx.bounce(e.x, e.z, e.vy, ball.v);
      }
  }
  if ((feed.bounces >= 2 && (feed.after += dt) > 0.5) || ball.p.z > HALF_L + 6) {
    ball.p.set(0, -10, 0);
    ball.v.set(0, 0, 0);
    ball.w.set(0, 0, 0);
    feed.live = false;
    feed.t = CONFIG.showcase.feed.every;
  }
}

let swoopWant = null,
  screensShown = false,
  titleReady = false; // つぎのフレームで カメラの「シュッ」を始める（カメラは 描くところで 動かす）
const screens = createScreens({
  backBtn: $('backBtn'),
  wipeEl: $('wipe'),
  wipeSound: () => sfx.wipe(),
  onChange(name, prev, { wiped }) {
    if (!screensShown) {
      screensShown = true;
      return;
    } // さいしょの画面
    if (name === 'over') return; // けっか：得点のカメラのまま
    swoopWant = CONFIG.screens.swoop;
    if (!wiped) sfx.swoosh();
  },
});
let toastTimer = 0;
function toast(text, ic = '') {
  // ic：前に つける アイコン（js/icons.js）
  $('toast').innerHTML = `${ic ? `${icon(ic)} ` : ''}${escapeHtml(text)}`;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1700);
}
// ---------- コイン の 見せかた（けっかの「＋30」・メニュー 右上の もっている 数・前の 勝ちの ごほうび）----------
// 数を from から to へ ふやして 見せる：time 秒（はじめ 速く、さいご ゆっくり）。ふえる たびに 小さな 音、おわりに done
function countUp(el, from, to, time, fmt = (v) => `${v}`, done = null) {
  const id = (el._count = (el._count || 0) + 1),
    t0 = performance.now();
  let last = from,
    k = 0,
    tick = 0;
  el.textContent = fmt(from);
  const step = (now) => {
    if (el._count !== id) return; // もっと 新しい 数え上げが はじまった
    const t = Math.min(1, (now - t0) / (time * 1000)),
      v = Math.round(from + (to - from) * (1 - (1 - t) ** 2));
    if (v !== last) {
      el.textContent = fmt(v);
      last = v;
      if (t < 1 && now - tick > 60) {
        sfx.coinTick(k++);
        tick = now;
      }
    }
    if (t < 1) requestAnimationFrame(step);
    else {
      el.textContent = fmt(to);
      done?.();
    }
  };
  requestAnimationFrame(step);
}
// けっかの 画面：「＋30」が 数え上がって チャリーン。下に 小さく 内わけ と もっている 数
function showCoins(items) {
  const el = $('overCoins'),
    n = coinAdd(items);
  el._count = (el._count || 0) + 1; // 前の 数え上げを 止める
  if (!n) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = `<span class="cn">${icon('coin')}<b>+0</b></span><small>${items.map((x) => `${escapeHtml(x.label)} ${x.n}`).join('・')}<br>もっている ${record.coins}</small>`;
  const cn = el.querySelector('.cn'),
    b = cn.querySelector('b');
  setTimeout(() => {
    if (G.phase !== 'over' || !cn.isConnected) return;
    countUp(
      b,
      0,
      n,
      CC.count.time,
      (v) => `+${v}`,
      () => {
        cn.classList.add('done');
        sfx.coin();
      },
    );
  }, CC.count.delay * 1000);
}
// とった トロフィー（before：前の id）の tier の ならび（コインの おまけ）
const freshTiers = (before) =>
  trophiesNow()
    .filter((id) => !before.includes(id))
    .map((id) => TROPHIES.find((t) => t.id === id)?.tier)
    .filter(Boolean);
// まだ わたしていない ごほうび（メニューの まどで わたす まで、右上の 数に 入れない）
const giftPending = () => record.coinBonus > 0 && !record.coinGiftSeen;
// メニュー 右上の もっている コイン。from を わたすと そこから 数え上がって ぽんっ
function paintCoins(from = null) {
  const b = $('coinN'),
    n = (record.coins || 0) - (giftPending() ? record.coinBonus : 0);
  if (from === null || from >= n) {
    b._count = (b._count || 0) + 1;
    b.textContent = n;
    return;
  }
  countUp(b, from, n, CC.count.time, undefined, () => {
    const p = $('coinPill');
    p.classList.remove('pop');
    void p.offsetWidth;
    p.classList.add('pop');
    sfx.coin();
  });
}
// 前の 勝ちの ごほうび（いちど だけ）：メニューに 来たら「ごほうび！ いままで ○回 勝った」と コインを わたす
function coinGift() {
  if (!giftPending() || $('coinGift').classList.contains('show')) return;
  if (screens.busy) return void setTimeout(coinGift, 150);
  if (screens.current !== 'menu' || $('tutAsk').classList.contains('show')) return;
  $('giftFace').replaceChildren(navi.faceFor('happy'));
  $('giftP').textContent = `いままで ${record.wins || 0}回 勝った ごほうび！`;
  $('coinGift').classList.add('show');
  sfx.charge();
  const b = $('giftN').querySelector('b');
  b.textContent = '0';
  setTimeout(() => {
    if ($('coinGift').classList.contains('show'))
      countUp(b, 0, record.coinBonus, CC.count.time * 1.4, undefined, () => sfx.coin());
  }, 500);
}
$('giftOk').addEventListener('click', (e) => {
  e.stopPropagation();
  initSound();
  sfx.ok();
  $('coinGift').classList.remove('show');
  record.coinGiftSeen = true;
  saveRecord();
  setTimeout(() => paintCoins(Math.max(0, (record.coins || 0) - record.coinBonus)), 250);
});
// 試合をやめた・終わったあと：コートを片づける（ボールをかくす・光の演出を止める）
// 風で 球が 曲がる 大きさ（CONFIG.physics.windK）：つぎに 打つ 球を うける 人の くつ（ウインドフェザー：来る 球が 曲がりにくい）
function windTo(recv) {
  CONFIG.physics.windK = recv?.gS?.windIn ?? 1;
}
function clearCourt() {
  windTo(null);
  G.match = null;
  G.phase = 'title';
  G.next = null;
  G.closeUp = null;
  G.paused = false;
  hideHapBand();
  setHap(null);
  G.festa = false; // イベント球：もとの 物理・風に
  G.boss = null;
  bossMarks.show(false);
  document.body.classList.remove('bossing', 'bossShow');
  G.practice = null;
  targets.show(false);
  document.body.classList.remove('practicing', 'tutoring');
  tutorial.stop();
  if (askKind === 'mid') {
    $('tutAsk').classList.remove('show');
    askKind = null;
  }
  G.special = false;
  G.specialBy = null;
  fx.setSpecial(false);
  spx.clear();
  G.counter = false;
  G.ccam = null;
  G.timeScale = 1;
  G.slowTimer = 0;
  G.slowNext = null;
  G.spUp = null;
  $('spLines').className = '';
  ball.p.set(0, -10, 0);
  ball.v.set(0, 0, 0);
  traj.clear();
  bus.emit('reset');
}
screens
  .add('title', {
    el: $('title'),
    enter() {
      G.phase = 'title';
    },
  })
  .add('menu', {
    el: $('menu'),
    back: 'title',
    enter() {
      if (G.match || G.phase !== 'title') clearCourt();
      $('record').textContent = record.wins ? `しょうり ${record.wins}回` : '';
      $('towerProg').innerHTML = `${tower.clears ? `${icon('cup')}×${tower.clears}　` : ''}今 ${tower.floor}階`;
      $('practiceProg').innerHTML =
        record.target || record.rally
          ? `${icon('target')}${record.target || 0}　${icon('loop')}${record.rally || 0}`
          : record.tutDone
            ? 'NEW'
            : 'はじめて'; // はじめての れんしゅうが まだ
      $('survProg').textContent =
        survRun && !survRun.over ? `今 ${survRun.wins}人 勝ちぬき` : survBest() ? `ベスト ${survBest()}人` : 'NEW';
      $('cupProg').innerHTML =
        cupRun && !cupRun.done
          ? `${roundOf(cupRun).name}から`
          : CUPS.some((c) => cupWins(c.id))
            ? CUPS.filter((c) => cupWins(c.id))
                .map((c) => `${icon(c.icon)}×${cupWins(c.id)}`)
                .join(' ')
            : 'NEW';
      {
        const done = capsuleDone(record, CAP, gearLeft(record)),
          ready = capCanPull();
        $('capProg').innerHTML = done ? 'コンプリート' : ready ? 'まわせる！' : `${icon('coin')} ${CAP.cost}`;
        $('menu').querySelector('.mode.capsule').classList.toggle('ready', ready);
      } // 1回 まわせる だけ コインが ある：光る
      const NW = ' <em class="nw">NEW</em>';
      for (const s of GEAR_SLOTS) {
        // おみせ：ラケット・くつ ごとに もって いる 数（「いつもの」を のぞく）と NEW
        const ids = gearIds(s).filter((id) => id !== 'std'),
          own = ids.filter((id) => gearHas(record, s, id, gearAll())).length;
        $(s === 'shoes' ? 'shoeProg' : 'shopProg').innerHTML =
          `${own}/${ids.length}${record.gearNew.some((k) => gearSplit(k).slot === s) ? NW : ''}`;
      }
      $('myProg').textContent = myOn() ? CHARACTERS[MY].name : 'NEW';
      $('charProg').textContent = `なかま ${ROSTER.filter(owned).length}/${ROSTER.length}`;
      $('zukanProg').innerHTML =
        `${icon('medal')} ${trophiesNow().length}/${TROPHIES.length}${trophyFresh().length ? NW : ''}`;
      $('comboProg').innerHTML = `${comboCount(record.combos)}/${COMBO_TOTAL}${comboFresh().length ? NW : ''}`;
      $('noteProg').innerHTML =
        `${NOTES.filter((n) => notes[n.key]).length}/${NOTES.length}${noteFresh().length ? NW : ''}`;
      // タブの 点：中に 新しい もの・できる ことが ある
      const dot = {
        team: capCanPull() || !myOn(),
        shop: record.gearNew.length > 0,
        rec: trophyFresh().length + comboFresh().length + noteFresh().length > 0,
      };
      for (const b of $('menu').querySelectorAll('[data-mtab]')) b.classList.toggle('nw', !!dot[b.dataset.mtab]);
      menuTab(menu.tab);
      paintCoins();
      setTimeout(coinGift, 300);
      paintShowcase();
      tourStart();
    },
    exit() {
      tourStop();
    },
  })
  .add('free', {
    el: $('free'),
    back: 'menu',
    group: 'free',
    enter() {
      refreshPicker();
      preview.start();
    },
    exit() {
      preview.stop();
    },
  })
  .add('stage', { el: $('stage'), back: 'free', group: 'free', enter: enterStage })
  .add('tower', { el: $('tower'), back: 'menu', enter: enterTower })
  .add('cup', {
    el: $('cup'),
    back: 'menu',
    enter: enterCup,
    exit() {
      cupAnim = 0;
    },
  })
  .add('surv', { el: $('surv'), back: 'menu', enter: enterSurv })
  .add('practice', {
    el: $('practice'),
    back: 'menu',
    enter: enterPractice,
    exit() {
      targets.show(false);
    },
  })
  .add('zukan', {
    el: $('zukan'),
    back: 'menu',
    enter: enterZukan,
    exit() {
      preview.stop();
      zk.fresh = [];
      showcase.setShelf(trophiesNow());
    },
  })
  .add('capsule', { el: $('capsule'), back: 'menu', enter: enterCapsule, exit: exitCapsule })
  .add('shop', { el: $('shop'), back: 'menu', enter: enterShop, exit: exitShop })
  .add('my', { el: $('my'), back: 'menu', enter: enterMy, exit: exitMy })
  .add('help', { el: $('help'), back: 'menu', group: 'menu', enter: () => helpTab(helpAt) })
  .add('settings', { el: $('settings'), back: 'menu', group: 'menu', enter: buildSettings })
  .add('over', { el: $('over'), wipe: false }); // けっか：勝った人の アップの上に そのまま出す
screens.go('title');
const TUT_ASKED = 'tennis.tutAsked';
const startGame = () => {
  if ($('title').classList.contains('loading')) return;
  initSound();
  sfx.bgm('menu');
  if (screens.current === 'title' && !screens.busy) uifx.smash([$('logo'), $('startBtn')]); // ロゴと スタートが 打たれて 奥へ（ワイプと 重ねる）
  screens.go('menu');
  // はじめて ひらいた（保存が ない）：「はじめて？ れんしゅう してみる？」を 1回だけ
  let asked = true;
  try {
    asked = localStorage.getItem(TUT_ASKED) === '1';
  } catch {
    /* 保存できなくても遊べる */
  }
  const fresh =
    !record.tutDone && !record.wins && !record.losses && !record.target && !record.rally && !(tower.top > 0);
  if (!asked && fresh) {
    const ask = () => {
      if (screens.busy) return void setTimeout(ask, 150);
      if (screens.current !== 'menu') return;
      try {
        localStorage.setItem(TUT_ASKED, '1');
      } catch {
        /* 保存できなくても遊べる */
      }
      askTut('first');
    };
    setTimeout(ask, 500);
  }
};
$('startBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  startGame();
});
$('title').addEventListener('click', startGame); // がめんの どこを タップしても はじまる
// おうちの かたへ：タイトルの みぎしたの かぎを 長押し（config.js の ui.unlockHold 秒）で、ぜんぶの キャラを かいほう。もう一度 長押しで もとにもどす
{
  const b = $('unlockBtn');
  let t = 0;
  const paint = () => {
    b.innerHTML = icon(unlockAll ? 'unlock' : 'lock');
  };
  const cancel = () => {
    clearTimeout(t);
    t = 0;
    b.classList.remove('hold');
  };
  paint();
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    b.classList.add('hold');
    t = setTimeout(() => {
      unlockAll = !unlockAll;
      try {
        localStorage.setItem(UNLOCK_KEY, unlockAll ? '1' : '0');
      } catch {
        /* 保存できなくても遊べる */
      }
      if (!canUse(sel.me)) sel.me = 'yu';
      paint();
      cancel();
      refreshPicker();
      sfx.charge();
      toast(unlockAll ? '全部の キャラと ギアを かいほう しました' : 'かいほうを 元に もどしました');
    }, CONFIG.ui.unlockHold * 1000);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, cancel);
  b.addEventListener('click', (e) => e.stopPropagation()); // 「どこでも タップで はじまる」にしない
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
window.addEventListener('keydown', (e) => {
  if (screens.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame();
});
// Esc：メニューでは「もどる」、試合中は「やめる？」（もう一度で つづける）
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape') return;
  if ($('gearPop').style.display === 'flex') gearPop.close();
  else if ($('quitAsk').style.display === 'flex') $('quitNo').click();
  else if (screens.current) screens.back();
  else $('quitBtn').click();
});
$('menu').addEventListener('click', (e) => {
  const t = e.target.closest('[data-mtab]');
  if (t) {
    if (t.dataset.mtab !== menu.tab) menuTab(t.dataset.mtab);
    return;
  }
  const bc = e.target.closest('[data-band]'); // おすすめの 帯
  if (bc) {
    const c = tour.cards[+bc.dataset.band];
    if (c) screens.go(c.go, c.opt || {});
    return;
  }
  const m = e.target.closest('[data-mode]'); // タイル：ずかんは タブ（data-zt）・おみせは ラケット／くつ（data-ss）から
  if (m) {
    screens.go(m.dataset.mode, m.dataset.zt ? { tab: m.dataset.zt } : m.dataset.ss ? { slot: m.dataset.ss } : {});
    return;
  }
  const g = e.target.closest('[data-go]');
  if (g) screens.go(g.dataset.go);
});
// もういちど：おなじ キャラ・おなじ ながさで（タワーは、勝ったら地図へ・負けたら その階を もういちど）
let overWon = false;
$('againBtn').addEventListener('click', () => {
  hideNews();
  if (practiceRun === 'tut') return tutMatch(); // はじめての れんしゅうの あと：しあいを してみる
  if (practiceRun) return startPractice(practiceRun);
  if (cupPlay) {
    sfx.bgm('menu');
    return screens.go('cup', { after: cupPlay.champ === cupPlay.me ? 'champ' : overWon ? 'win' : 'lose' });
  } // トーナメント：やぐらへ もどって かち上がりを 見せる
  if (survPlay) {
    sfx.bgm('menu');
    return screens.go('surv', { after: overWon ? 'win' : survPlay.over ? 'over' : 'lose' });
  } // サバイバル：ハートと 勝ちぬいた 数を 見せて、次の 相手を ルーレットで
  if (!towerRun) return startMatch(lastFormat);
  if (overWon) {
    sfx.bgm('menu');
    screens.go('tower', { climb: !towerRun.final, champion: !!towerRun.final });
  } else startTower();
});
$('menuBtn').addEventListener('click', () => {
  hideNews();
  sfx.bgm('menu');
  screens.go(practiceRun === 'tut' ? 'menu' : practiceRun ? 'practice' : towerRun && !overWon ? 'tower' : 'menu');
});
// しあいを やめる：たしかめてから。たしかめているあいだは止める
const PLAYING = ['serve', 'toss', 'rally', 'point', 'feed'];
$('quitBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!PLAYING.includes(G.phase)) return;
  initSound();
  sfx.tap();
  G.paused = true;
  $('quitAsk').style.display = 'flex';
});
$('quitNo').addEventListener('click', () => {
  $('quitAsk').style.display = 'none';
  G.paused = false;
});
$('quitYes').addEventListener('click', () => {
  $('quitAsk').style.display = 'none';
  if (towerRun) {
    tkBack(towerTk);
    towerTk = null;
  } // タワーの へんしんチケット：おわらずに やめたら もどす（トーナメント・サバイバルは つづきが ある ので そのまま）
  $('shotBtns').style.display = 'none';
  clearCourt();
  $('warn').className = '';
  sfx.bgm('menu');
  screens.go(towerRun ? 'tower' : cupPlay ? 'cup' : survPlay ? 'surv' : practiceRun ? 'practice' : 'menu'); // タワーの試合は タワーの地図へ・トーナメントは やぐらへ・サバイバルは サバイバルへ（同じ 相手の まま）・れんしゅうは れんしゅうへ
});
$('title').classList.remove('loading'); // 読みこみが終わった：ボタンを押せるように
titleReady = true; // タイトルの デモ試合を はじめて よい（js/demo.js）
if (record.gear?.shoes && record.gear.shoes !== 'std') preloadShoes(gearDef('shoes', record.gear.shoes)); // はいて いる くつを 先に 読む（VS の 絵・G-3）
post.recheck();
// ?perf=1・?bench=1：重さの 板（js/perf.js）。場面の 名前：試合中は「試合」、ほかは 画面の 名前
if (PERF) {
  const dbg = renderer.getContext().getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? renderer.getContext().getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
  startPerf({
    scene: () =>
      G.match && PLAYING.includes(G.phase)
        ? '試合'
        : G.phase === 'replay'
          ? 'リプレイ'
          : screens.current || (G.match ? '試合の あいだ' : 'その他'),
    info: () => {
      const q = post.state();
      return {
        label: q.label,
        choice: q.choice,
        ratio: renderer.getPixelRatio(),
        scale: q.scale,
        size: `${renderer.domElement.width}×${renderer.domElement.height}`,
        gpu,
      };
    },
    onBenchDone: () => {
      G.paused = true;
    },
  });
}
// ?bench=1：ユウ × ガク・ハードコート・晴れ・1セットを すぐ 始める（せーぶは しない：とちゅうで 止める）
//   （?me=・?cpu=：動きの 確かめ用に キャラを かえる。いない キャラ・マイせんしゅが ない ときは ユウ × ガク）
if (BENCH)
  stage.set({ court: BENCH_OPT.court, weather: BENCH_OPT.weather }).finally(() =>
    startMatch(BENCH_OPT.format, {
      me: CHARACTERS[BENCH_OPT.me] ? BENCH_OPT.me : 'yu',
      cpu: CHARACTERS[BENCH_OPT.cpu] && BENCH_OPT.cpu !== MY ? BENCH_OPT.cpu : 'gaku',
    }),
  );

// VS の 全身の 絵（G-3）：はじめに 撮った 絵（makePortraits）は ギア なし。ギアを もつ ときは、試合の キャラ
//   （ギアの ラケット・くつを もう もって いる）を ゲームの 描き係で その場で 撮る。同じ キャラ・ギアは 1回だけ（vsArts）
//   撮る あいだ（1つの 処理の 中）だけ キャラを 写真の 場（光は makePortraits と 同じ）に うつして、すぐ もどす
const vsArts = new Map(),
  vsScene = new THREE.Scene(),
  vsCam = new THREE.PerspectiveCamera(30, 0.75, 0.1, 50),
  vsZero = new THREE.Vector3();
vsScene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.3));
{
  const s = new THREE.DirectionalLight(0xffffff, 1.5);
  s.position.set(1.5, 3, -4);
  vsScene.add(s);
}
vsCam.position.set(0.7, 1.05, -4.4);
vsCam.lookAt(0, 0.88, 0);
let vsRT = null;
function vsArt(a, put) {
  const g = a.gear;
  if (!g || (g.racket === 'std' && g.shoes === 'std') || !a.char) return;
  const k = `${a.key}.${a.hand}.${a.variant || a.skin || ''}.${g.racket}.${g.shoes}`;
  if (vsArts.has(k)) {
    put(vsArts.get(k));
    return;
  }
  // くつを はきおわる まで 待つ（1.5秒 まで）。まだ なら いったん 撮って、はきおわったら 撮りなおす（ぜんぶ そろった 絵だけ 覚える）
  const ready = a.gearReady || Promise.resolve();
  let full = false;
  ready.then(
    () => {
      full = true;
    },
    () => {
      full = true;
    },
  );
  const shoot = () => {
    if (G.phase !== 'vs') return; // 試合が はじまった あとは 撮らない（キャラを うごかさない）
    try {
      const url = vsShoot(a);
      if (!url) return;
      put(url);
      if (full) {
        vsArts.set(k, url);
        if (vsArts.size > 8) vsArts.delete(vsArts.keys().next().value);
      } // 覚えるのは 8まい まで
    } catch (e) {
      console.warn('VS の 絵：', e?.message || e);
    }
  };
  Promise.race([ready, new Promise((r) => setTimeout(r, 1500))])
    .catch(() => {})
    .then(() => {
      shoot();
      if (!full) ready.then(shoot, () => {});
    });
}
function vsShoot(a) {
  const ch = a.char,
    R = ch.root,
    par = R.parent,
    pos = R.position.clone(),
    rot = R.rotation.y,
    sc = R.scale.clone(),
    k = Math.abs(sc.y) || 1;
  par?.remove(R);
  vsScene.add(R);
  R.position.set(0, 0, 0);
  R.rotation.y = 0;
  R.scale.set(Math.sign(sc.x) || 1, 1, 1); // 左ききは 鏡うつしの まま（絵は 反転しない）
  let url;
  try {
    ch.setSize?.(1);
    ch.holdPose(SHOW_POSE);
    ch.setFace?.('happy', 0.9); // きょだいでも 絵は ふつうの 大きさ（わくに 入る ように）
    for (let i = 0; i < 50; i++) ch.update(1 / 60, { vel: vsZero, ball: vsCam.position, rally: false, time: i / 60 }); // ポーズまで すすめる
    url = shootRT(vsScene, vsCam, 270, 360, 2);
  } finally {
    vsScene.remove(R);
    par?.add(R);
    ch.setSize?.(k);
    R.position.copy(pos);
    R.rotation.y = rot;
    R.scale.copy(sc);
    ch.holdPose(null);
  }
  return url;
}
// 絵を 撮る：2ばいの 大きさで 描いて 2×2 を 1つに（ふちが なめらか）。うすい 色が つぶれない ように 小数の 絵で 描いて、sRGB に なおす
function shootRT(sc, cam, W, H, k) {
  const fl = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float'),
    w = W * k,
    h = H * k;
  if (!vsRT) vsRT = new THREE.WebGLRenderTarget(w, h, { type: fl ? THREE.FloatType : THREE.UnsignedByteType });
  const prevT = renderer.getRenderTarget(),
    prevC = renderer.getClearColor(new THREE.Color()),
    prevA = renderer.getClearAlpha();
  renderer.setRenderTarget(vsRT);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(sc, cam);
  const buf = fl ? new Float32Array(w * h * 4) : new Uint8Array(w * h * 4),
    u = fl ? 1 : 1 / 255;
  renderer.readRenderTargetPixels(vsRT, 0, 0, w, h, buf);
  renderer.setRenderTarget(prevT);
  renderer.setClearColor(prevC, prevA);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const cx = cv.getContext('2d'),
    img = cx.createImageData(W, H),
    D = img.data;
  const enc = (v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0,
        g = 0,
        b = 0,
        al = 0;
      for (let j = 0; j < k; j++)
        for (let i = 0; i < k; i++) {
          const o = ((h - 1 - (y * k + j)) * w + x * k + i) * 4;
          r += buf[o];
          g += buf[o + 1];
          b += buf[o + 2];
          al += buf[o + 3];
        } // 下から 上へ ならんで いる
      const q = (y * W + x) * 4;
      if (al <= 0) {
        D[q + 3] = 0;
        continue;
      }
      D[q] = enc(r / al);
      D[q + 1] = enc(g / al);
      D[q + 2] = enc(b / al);
      D[q + 3] = Math.round(255 * Math.min(1, (al * u) / (k * k)));
    }
  cx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

window.__game.vsShoot = (who = 'me') => vsShoot(who === 'cpu' ? cpu : me); // 動作確認用（VS の 絵を 撮る）

function showVS(done) {
  const side = (a, img, nm, box) => {
    $(img).src = portraits[a.key]?.body || '';
    $(img).classList.toggle('flip', a.hand === 'L');
    $(nm).innerHTML =
      `${a.name}${a.lv > 1 ? `<i class="lv${a.lv >= CAP.lv.gold ? ' gd' : ''}">Lv${a.lv}</i>` : ''}<small>${a.info.type}${a === cpu ? `・${LV.vs || `CPU ${LV.label}`}` : ''}</small>` +
      (a.gear && gearChips(a.gear) ? `<span class="gchs">${gearChips(a.gear, true)}</span>` : ''); // ギア（G-2b：じぶんも CPU も）
    const look = a.variant || a.skin; // いろちがい（K-1）も 絵の 色と うしろの 色を かえる
    for (const v of Object.keys(CONFIG.variants)) $(img).classList.toggle(`v-${v}`, look === v);
    $(box).style.background = look ? CONFIG.variants[look].vs : '#' + new THREE.Color(a.info.shirt).getHexString(); // ボスは金・むらさき
    vsArt(a, (url) => {
      // ギアを もつ ときは、ギアつきの 絵に かえる（ボスの 色も 絵に 入って いる）
      if (G.phase !== 'vs') return;
      $(img).src = url;
      $(img).classList.remove('flip');
      for (const v of Object.keys(CONFIG.variants)) $(img).classList.remove(`v-${v}`);
    });
  };
  side(me, 'vsMeImg', 'vsMeName', 'vsMe');
  side(cpu, 'vsCpuImg', 'vsCpuName', 'vsCpu');
  const vsEl = $('vs'),
    variant = cpu.variant || '';
  vsLayout(vsEl);
  vsEl.className = `vsBox show ${variant}`;
  setTimeout(() => sfx.vsSlash(), 110); // まん中の ななめの帯が 切りこむ
  setTimeout(() => {
    // VS が われて、選手のうしろの 低い所から 試合のカメラへ 上がる（CONFIG.screens.vsCam）
    if (G.phase === 'vs') {
      shatter(vsEl, $('vsShards'));
      sfx.vsShatter();
      const VC = CONFIG.screens.vsCam;
      director.swoop(
        vsLow.set(me.pos.x * 0.5, VC.y, me.pos.z + VC.back),
        vsLowLook.set(me.pos.x * 0.3, VC.lookY, me.pos.z - VC.ahead),
        VC,
      );
    }
    vsEl.className = 'vsBox';
    done();
  }, 2300);
}

// ---------- 表示 ----------
function updateHud() {
  const m = G.match;
  if (m) {
    const pl = pointLabels(m);
    $('gMe').textContent = m.games.me;
    $('gCpu').textContent = m.games.cpu;
    $('pMe').textContent = pl.me;
    $('pCpu').textContent = pl.cpu;
    const s = currentServer(m);
    $('srvMe').style.visibility = s === 'me' ? 'visible' : 'hidden';
    $('srvCpu').style.visibility = s === 'cpu' ? 'visible' : 'hidden';
    const st = G.boss
      ? [
          G.boss.rage ? 'いかりモード！' : G.boss.hearts === 1 && !m.winner ? 'ピンチ！ ハート のこり 1' : '',
          m.faults ? 'セカンドサーブ' : '',
        ]
          .filter(Boolean)
          .join('・')
      : [statusText(m), m.faults ? 'セカンドサーブ' : ''].filter(Boolean).join('・');
    if (G.boss) paintBossHud();
    $('status').textContent = st;
    $('status').style.display = st ? 'block' : 'none';
    // 試合の BGM：どちらかのマッチポイントのときは、もりあがる曲へ（決まったら、けっかの画面で切りかえる）
    //   ボス戦は、ずっと ボスの曲（らんにゅうの あいだは まだ鳴らさない）
    if (!m.winner && G.phase !== 'vs')
      sfx.bgm(G.bossBgm ? 'boss' : st.includes('マッチポイント') ? 'matchpoint' : 'match', {
        vol: CONFIG.sound.matchBgm,
        fade: CONFIG.sound.mpFade,
      });
  }
  $('rally').textContent = G.rally >= 2 ? `ラリー ${G.rally}` : '';
  const P = G.practice;
  if (P?.kind === 'tut') {
    // はじめての れんしゅう：「はじめての れんしゅう 3/7」と、できた かず（●○）・★
    const h = tutorial.hud();
    $('pBig').textContent = h.big;
    $('pSub').innerHTML = `${icon(h.ic)} ${escapeHtml(h.sub)}`;
    stadium.setScore([
      [me.name, h.n, '-'],
      [cpu.name, '-', '-'],
    ]);
  } else if (P) {
    // れんしゅう：まん中の上に てん（かず）と のこり（ベスト）。点数板の かわり
    const tg = P.kind === 'target',
      v = tg ? P.score : P.count,
      best = Math.max(P.best, v);
    $('pBig').innerHTML = tg ? `${icon('target')} ${P.score}点` : `${icon('loop')} ${P.count}回`;
    $('pSub').textContent = tg
      ? `のこり ${P.left}球${P.best ? `　ハイスコア ${best}` : ''}`
      : `ベスト ${best}回　目指せ ${CONFIG.practice.rally.goal}回`;
    stadium.setScore([
      [me.name, v, '-'],
      [cpu.name, '-', '-'],
    ]);
  } else if (G.boss)
    stadium.setScore([
      [me.name, `♥${G.boss.hearts}`, '-'],
      [cpu.name, `HP${G.boss.hp}`, '-'],
    ]); // ⑤ ボス HP バトル：会場の 点数板も ハートと HP
  else if (m) {
    const pl = pointLabels(m);
    stadium.setScore([
      [me.name, m.games.me, pl.me || '-'],
      [cpu.name, m.games.cpu, pl.cpu || '-'],
    ]);
  }
  $('charge').textContent = '★'.repeat(G.charge) + '☆'.repeat(Math.max(0, me.mod.charge - G.charge));
  $('chargeRow').classList.toggle('full', G.charge >= me.mod.charge);
  const cn = cpuSpecialNeed();
  $('cpuCharge').textContent =
    '★'.repeat(Math.min(cn, G.cpuCharge || 0)) + '☆'.repeat(Math.max(0, cn - (G.cpuCharge || 0)));
  $('cpuChargeRow').classList.toggle('full', (G.cpuCharge || 0) >= cn);
  $('assistBtn').textContent = `いどうアシスト：${G.assist ? 'ON' : 'OFF'}`;
  $('assistBtn').classList.toggle('on', G.assist);
}

// 操作の帯：はじめの サーブ2回だけ出して、うすく消える。しばらく さわらないと、また出る
let lastGuide = '',
  servesSeen = 0,
  lastInput = performance.now();
for (const ev of ['keydown', 'pointerdown'])
  addEventListener(
    ev,
    () => {
      lastInput = performance.now();
    },
    true,
  );
function updateGuide() {
  const p = G.phase;
  let t = '';
  if (p === 'serve' || p === 'toss') {
    if (currentServer(G.match) === 'me')
      t = TOUCH
        ? '右を タップで トス → 一番 上で ↖ ↑ ↗ に スワイプ'
        : '[A D] 立つ場所　[スペース] トス → 一番 上で [J K L] サーブ';
    else t = `${cpu.name}の サーブ。かまえて まとう`;
  } else if (p === 'feed') {
    t = `${cpu.name}が ボールを 出すよ。かまえて まとう`;
  } else if (p === 'rally' || p === 'point') {
    t = TOUCH
      ? '左：走る　右：↑スピン ↓スライス　ボタン：ロブ・ドロップ'
      : '[WASD] 走る　[J K L] スピン　[M , .] スライス　[U I O] 強く　[Q] ロブ　[E] ドロップ';
  }
  if (G.practice?.kind === 'tut' && p !== 'serve' && p !== 'toss') t = ''; // はじめての れんしゅう：やることは ロボマルの ふきだしで（サーブの 操作だけ 帯も）
  if (t !== lastGuide) {
    $('guide').textContent = t;
    $('guide').style.display = t ? 'block' : 'none';
    lastGuide = t;
  }
  const idle = (performance.now() - lastInput) / 1000 > CONFIG.ui.guideIdle;
  $('guide').classList.toggle('on', !!t && (servesSeen <= CONFIG.ui.guideServes || idle));
}

let msgTimer = 0;
// vars：CSS の 色の 変数（合体ワザ：{ '--ca': 自分の 色, '--cb': あいての 色 }）
// kt：生きている 文字の 動き（js/uifx.js の kinetic。'fire'・'wave rainbow' など）
function showMsg(text, cls = '', sub = '', vars = null, kt = '') {
  const m = $('msg');
  m.innerHTML = kt ? kinetic(text, kt) : '';
  m.style.cssText = '';
  if (vars) for (const [k, v] of Object.entries(vars)) m.style.setProperty(k, v);
  if (!kt) m.append(text);
  if (sub) {
    const s = document.createElement('small');
    if (sub.ic) s.innerHTML = `${icon(sub.ic)} ${escapeHtml(sub.text)}`;
    else s.textContent = sub;
    m.append(s);
  } // sub：文字 か { ic, text }
  m.className = '';
  void m.offsetWidth;
  m.className = `show ${cls}`;
  msgTimer = 1.6;
  if (tipTimer > 0) {
    tipTimer = 0;
    $('tip').className = '';
  } // 前の おしらせは消す（重ねない）
}
// コツ・おしらせ：文字は1つずつ。点の文字（msg）が出ているあいだは待って、消えてから出す
// コーチの文（コツ・ナイス・あいての ★）は ④ から ロボマルの ふきだし（coachSay・js/navi.js）
let tipTimer = 0,
  tipWait = null;
function showTip(text, cls) {
  if (msgTimer > 0) {
    tipWait = [text, cls];
    return;
  }
  const t = $('tip');
  t.textContent = text;
  t.className = '';
  void t.offsetWidth;
  t.className = `show ${cls}`;
  tipTimer = 1.6;
}
// けっかの 見出し：1文字ずつ ピタッと 止まって「シャキーン」
function setOverTitle(text) {
  $('overTitle').innerHTML = kinetic(text, 'pin');
  sfx.text(0.12);
}
let comboTimer = 0;
function showCombo(text, cls = 'just') {
  if (cls === 'miss' && !G.coach) return; // 「おしい！」の ヒントは コーチ ON のときだけ
  if (cls === 'just' && text.startsWith('ジャスト'))
    $('combo').innerHTML = kinetic(text, 'just'); // ピカッと 光って はねる
  else $('combo').textContent = text;
  $('combo').className = cls;
  comboTimer = 1.0;
}

// 3Dの位置を画面の位置にして要素を置く
const tmpV = new THREE.Vector3();
function placeOver(el, x, y, z) {
  tmpV.set(x, y, z).project(camera);
  const W = window.innerWidth,
    H = window.innerHeight;
  // 画面の外にはみ出さない：長い文字は はばの半分だけ 内がわへ（はばは 文字が 変わったときだけ はかる）
  if (el._hwText !== el.textContent || !el._hw) {
    el._hwText = el.textContent;
    el._hw = el.offsetWidth / 2;
  }
  const mx = Math.min(W / 2, Math.max(70, el._hw + 8));
  el.style.left = `${clamp(((tmpV.x + 1) / 2) * W, mx, W - mx)}px`;
  el.style.top = `${clamp(((1 - tmpV.y) / 2) * H, 60, H - 50)}px`;
}

// then：[scale, seconds] があれば、終わったあと続けてそのスローに（ひっさつ：止まる → スロー）
function slowmo(scale, seconds, then = null) {
  G.timeScale = scale;
  G.slowTimer = seconds;
  G.slowNext = then;
}

// ---------- 打った 感じ（VS-4a・CONFIG.hitFeel。HF_ON の ときだけ） ----------
// 強さの 段：special（ひっさつ）・strong（強打・スマッシュ・ジャンプ）・just（ジャスト）・soft（ロブ・ドロップ・よわい・飛びこみ）・normal
function feelTier({ special, res, power = 0.5, smash, jump, kind, dive }) {
  if (special) return 'special';
  if (dive) return 'soft';
  if (smash || jump || power >= HF.strongPower) return 'strong';
  if (res === 'just') return 'just';
  if (kind === 'lob' || kind === 'drop' || power < HF.softPower) return 'soft';
  return 'normal';
}
// 段の 打った 感じ：ボールの つぶれ・止まる・カメラの ゆれと 回る ゆれ・ラケットの しなり・低い「ドン」
//   who：打った 人（CPU は 遠いので ゆれ・音を 小さく、スマッシュ いがいは 止めない）。special の 止まる・ゆれは ひっさつの 演出（いまの まま）に まかせる
function hitFeel(tier, who, pos = ball.p, { stop = true } = {}) {
  const T = HF.tiers[tier],
    far = who === cpu ? HF.cpuK : 1;
  G.squash = G.squashT = T.sqTime;
  G.squashK = T.squash;
  if (stop && T.stop && (who === me || tier === 'strong')) slowmo(FX.hitstopScale, T.stop);
  if (T.shake || T.roll) fx.kick(T.shake * far, HF.shakeTime, T.roll * far);
  who.char.flex?.(T.flex);
  if (T.thump) sfx.thump(T.thump * far, pos);
}

// ---------- ひっさつの 見せ場（VS-4b・CONFIG.spShow。SPS_ON の ときだけ） ----------
// ② 発動の アップ：時間を 止めて、打った 人に カメラが よる → もとの スローへ。はじめての 自分の ひっさつは 長く・ボールを 追う カメラも
//   当たりの 計算は かえない（時間が 止まる だけ。止まって いる 間は 球も 相手も 動かない）
function spUpStart(who, sk) {
  if (SIM) {
    slowmo(FX.hitstopScale, FX.specialStop, [SP.slowmo, SP.slowmoTime]);
    return;
  } // バランス監査：いまの まま
  const U = SPS.up,
    mine = who === me,
    first = mine && G.spShowN === 0;
  if (mine) G.spShowN++;
  const dur = mine ? (first ? U.first : U.next) : U.cpu;
  G.spUp = { who, t: 0, dur, first };
  slowmo(U.scale, dur, [SP.slowmo, SP.slowmoTime]); // 止める → いまの ひっさつの スロー
  const ln = $('spLines');
  ln.style.setProperty('--spc', cssOf(sk.color));
  ln.style.animationDuration = `${dur + U.out}s`;
  ln.className = '';
  void ln.offsetWidth;
  ln.className = 'on';
  if (first) {
    spx.sparkle(ball.p, sk.color, 22, 1.6);
    sfx.spx?.('sparkle', 0.7);
  }
}
// ① ためる：金色の レーン（ひっさつチャンス）が 出て、球が 自分へ 来る 間、足元から 金の つぶが のぼる（球が 近いほど 多い）
function chargeFx(gdt, ch, coming) {
  if (!(ch && ch.type === 'lane' && ch.power && coming && G.phase === 'rally') || gdt <= 0) {
    G.chargeAcc = 0;
    return;
  }
  const C = SPS.charge,
    t = ball.v.z > 0.5 ? (me.pos.z - ball.p.z) / ball.v.z : C.far;
  const k = THREE.MathUtils.clamp((C.far - t) / (C.far - C.near), 0.25, 1);
  G.chargeAcc += C.rate * k * gdt;
  while (G.chargeAcc >= 1) {
    G.chargeAcc -= 1;
    const a = Math.random() * Math.PI * 2,
      r = 0.35 + Math.random() * 0.2,
      sz = me.size || 1;
    spx.puff(chargeAt.set(me.pos.x + Math.cos(a) * r * sz, me.pos.y + 0.05, me.pos.z + Math.sin(a) * r * sz), C.c, 1, {
      sp: 0.15,
      up: 2.4 * sz,
      s: C.size,
      life: 0.7,
      a: 0.95,
      grow: 0.2,
    });
  }
}
const chargeAt = new THREE.Vector3();
// ④ 当たる：ひっさつの 1回めの バウンドで 止まる・ゆれ・回る ゆれ・低い「ドン」・光
function spImpact(pos) {
  const H = SPS.hit;
  if (G.slowTimer <= 0 || G.timeScale >= 0.5) slowmo(FX.hitstopScale, H.stop); // スローの とちゅうなら そのまま
  fx.kick(H.shake, H.time, H.roll);
  sfx.thump(H.thump, pos);
  post.pulse(FX.bloomSpecial * 0.7, 0.5);
}
// リプレイの おわり（さいごまで 見た・おして とばした）
function endReplay() {
  $('replayTag').style.display = 'none';
  spx.endReplay();
  if (G.afterReplay === 'over') showOver();
  else if (G.afterReplay === 'hap') hapNext();
  else setupServe();
}

// ---------- サーブ ----------
// sx：サーバーが立つ側（xの向き）。ねらうサービスボックスは対角の -sx 側
function serveSide() {
  const server = currentServer(G.match);
  const sx = (isDeuceCourt(G.match) ? 1 : -1) * (server === 'me' ? 1 : -1);
  return { server, sx, box: -sx > 0 ? [0, HALF_W] : [-HALF_W, 0] };
}

// 1ポイントの はじめ：ラリーの数・ひっさつ・チャンス・ボールを もとにもどす（サーブ・れんしゅうの 球出し）
function resetRally() {
  traj.clear();
  G.live = false;
  G.serveFlight = false;
  G.cord = false;
  G.rally = 0;
  G.special = false;
  G.specialBy = null;
  G.prov = null;
  G.chance = null;
  G.chanceSeen = false;
  G.chanceWas = null;
  G.myLanes = [];
  G.counter = false;
  G.ccam = null;
  G.pt = { miracle: false, combo: null, dive: false }; // ミラクル新聞：この 1点で 自分が した すごい こと
  $('chance').className = '';
  G.cpuStretch = 0;
  G.misses = {};
  G.tj = null;
  G.cpuMiss = null;
  G.serveMiss = null;
  fx.setSpecial(false);
  G.closeUp = null;
  ball.netHit = false;
  ball.v.set(0, 0, 0);
  ball.w.set(0, 0, 0);
  ball.bounceK = null;
  spx.clear(); // ボールの「止まる」「すりぬけ」・にせもの・光も もとに
  landMarker.visible = false;
  me.pending = null;
  me.recover = cpu.recover = 0;
  me.dive = cpu.dive = null;
  me.slowT = cpu.slowT = 0;
  bus.emit('reset');
}
function setupServe() {
  resetRally();
  servesSeen++;
  // ハプニング天気の かぜ：2点ごとに 向き・強さが かわる（セカンドサーブ・れんしゅうは 数えない）
  const wp = G.match && !G.practice && !G.match.faults && weather.point();
  if (wp) {
    toast(wp === 'turn' ? '風が ぐるっと まわった！' : '風が かわった！', 'wind');
    sfx.swoosh();
  } // かぜグルグル（イベント球）は 1点 ごと
  const { server, sx } = serveSide();
  G.phase = 'serve';
  const zs = server === 'me' ? 1 : -1;
  const srv = server === 'me' ? me : cpu,
    rcv = server === 'me' ? cpu : me;
  srv.pos.set(sx * 0.9, 0, zs * (HALF_L + 0.35));
  rcv.pos.set(-sx * 2.0, 0, -zs * (HALF_L + 0.5));
  me.vel.set(0, 0, 0);
  cpu.vel.set(0, 0, 0);
  cpu.target.copy(cpu.pos);
  signs.boxHi.position.set((-sx * HALF_W) / 2, 0.012, (-zs * SL) / 2);
  if (G.boss) {
    G.bossCrit = false;
    G.bossZone = false;
    bossMarks.place(cpu.pos, G.boss.rage);
    document.body.classList.remove('bossShow');
  } // ⑤ ボス HP バトル
  G.timer = CP.serveDelay;
  updateHud();
}

function holdBallInHand() {
  const srvMe = currentServer(G.match) === 'me';
  const s = srvMe ? me : cpu;
  ball.p.set(s.pos.x + (srvMe ? -0.3 : 0.3) * (s.hand === 'L' ? -1 : 1), SV.tossHand, s.pos.z + (srvMe ? -0.3 : 0.3)); // トスはラケットを持たない手から
}

function toss() {
  holdBallInHand();
  ball.v.set(0, tossSpeed(), 0);
  ball.w.set(0, 0, 0); // トスは回転なし
  ball.kind = 'flat';
  G.phase = 'toss';
  (currentServer(G.match) === 'me' ? me : cpu).char.act('serve');
  G.tossT = 0;
  G.tossAt = G.clock;
  G.beep = 0;
  G.cpuServeAt = tossApex() + rand(-0.06, 0.06);
  sfx.hush('toss', tossApex() + 0.4); // S-1：トスの「しーん」（打つと hush(true)）
}

function launchServe(v, hitter) {
  ball.v.copy(v);
  if (v.w) ball.w.copy(v.w);
  else ball.w.set(0, 0, 0);
  ball.kind = 'flat';
  ball.netHit = false;
  G.phase = 'rally';
  G.live = true;
  G.serveFlight = true;
  G.cord = false;
  G.hitter = hitter;
  G.bounces = 0;
  (hitter === 'me' ? me : cpu).char.hit(ball.p);
  snapBall(hitter === 'me' ? me : cpu);
  sfx.hush(true);
  onBallStruck();
}

function playerServe(shot) {
  const off = shot.pressAt - (G.tossAt + tossApex()); // マイナス＝はやい、プラス＝おそい
  const just = Math.abs(off) <= SV.apexWindow;
  const q = clamp(1 - Math.max(0, Math.abs(off) - SV.apexWindow) / 0.35, 0.15, 1);
  const { box } = serveSide();
  const tx = lerp(box[0] + 0.4, box[1] - 0.4, ((shot.aim ?? shot.lane) + 1) / 2);
  const tz = -(SL - SV.boxDepth);
  const err = (1 - q) * lerp(SV.errorBase, SV.errorPower, shot.power) + shot.power * (just ? 0.08 : 0.2);
  const T = (lerp(SV.slowTime, SV.fastTime, shot.power) + (1 - q) * 0.2) * me.mod.shotT * timeK(); // うちゅうコートでは ゆっくり
  windTo(cpu);
  // フォルト：強い サーブ・トスの いちばん上から ずれた ときに おきやすい（セカンドは ていねい。js/miss.js）
  const sm = G.practice
    ? null
    : rollMiss(rateServe({ q, off, just, power: shot.power, second: G.match.faults === 1 }), 'flat');
  G.serveMiss = sm?.cause ?? null;
  let v;
  if (sm) {
    const a = missAim(sm.type, tx, tz, -1, box);
    v = sm.type === 'net' ? solveNetShot(ball.p, a.tx, -1, 'flat', a.depth) : solveShot(ball.p, a.tx, a.tz, T);
  } else {
    v = solveShot(ball.p, tx + gauss() * err * 0.6, tz + gauss() * err, T);
    v.y += (Math.random() - 0.6) * (1 - q) * 2.5;
  }
  sfx.hit(shot.power, { pos: ball.p, hard: shot.power >= 0.75 });
  if (HF_ON) hitFeel(feelTier({ res: just ? 'just' : null, power: shot.power }), me);
  me.lastHitZ = me.pos.z;
  me.home = null;
  sfx.swing(shot.power, me.pos);
  judgeFeedback(just ? 'just' : off < 0 ? 'serveEarly' : 'serveLate');
  launchServe(v, 'me');
}

function cpuServe() {
  const { box } = serveSide();
  const second = G.match.faults === 1;
  const err = second ? CP.serveSecondError : CP.serveFirstError;
  const T = (second ? CP.serveTimes[1] + 0.1 : rand(CP.serveTimes[0], CP.serveTimes[1])) * cpu.mod.shotT * timeK();
  windTo(me);
  const tx = lerp(box[0] + 0.35, box[1] - 0.35, Math.random());
  // フォルト：ファーストは ときどき・セカンドは たまに（つよさ・テクニックで かわる。ダブルフォルトも ある）
  const fp = CONFIG.miss.cpu.serve[second ? 1 : 0] * cpu.mod.cpuErr * (LV.miss ?? 1);
  const sm = G.practice ? null : rollMiss({ p: fp, t: { base: fp } }, 'flat');
  let v;
  if (sm) {
    const a = missAim(sm.type, tx, SL - SV.boxDepth, 1, box);
    v = sm.type === 'net' ? solveNetShot(ball.p, a.tx, 1, 'flat', a.depth) : solveShot(ball.p, a.tx, a.tz, T);
  } else v = solveShot(ball.p, tx + gauss() * err, SL - SV.boxDepth + gauss() * err, T);
  sfx.hit(second ? 0.45 : 0.8, { pos: ball.p, hard: !second });
  if (HF_ON) hitFeel(second ? 'normal' : 'strong', cpu, ball.p, { stop: false });
  G.inHard = !second; // ファーストサーブは 強打（ギアの アイスクリスタル）
  cpu.target.set(0, 0, -CP.homeZ);
  launchServe(v, 'cpu');
}

function fault(text) {
  if (G.practice?.kind === 'tut') return tutEnd({ ok: false, why: text }); // はじめての れんしゅう：セカンドサーブに しない（何回でも）
  if (G.match.faults === 0) {
    G.live = false;
    G.serveFlight = false;
    landMarker.visible = false;
    G.match.faults = 1;
    G.phase = 'point';
    G.next = 'serve';
    G.timer = CONFIG.timing.faultDelay;
    showMsg(text, 'info', 'セカンドサーブ');
    if (G.hitter === 'me' && G.serveMiss === 'power')
      coachSay('セカンドは ゆっくり 打つと 入りやすい{ロボね}！', 'normal', CONFIG.navi.delay);
    sfx.call('Fault');
    sfx.hush(false);
    updateHud();
  } else {
    sfx.call('Double fault');
    endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'ダブルフォルト');
  }
}

function letServe() {
  G.live = false;
  G.serveFlight = false;
  G.phase = 'point';
  G.next = 'serve';
  G.timer = CONFIG.timing.faultDelay;
  showMsg('レット', 'info', 'もう一度 サーブ');
  sfx.call('Let');
  sfx.hush(false);
}

// ---------- ポイントの流れ ----------
// コツ（コーチ ON のときだけ・みじかく）。長い説明は「あそびかた」に
//   ④ ロボマルの ふきだしで 言う。{ロボ}・{ロボね} は 話す人の 語尾（ロボマル：「…ロボ！」。js/navi.js）
const COACH = {
  early: 'もっと 引きつけよう{ロボね}！',
  late: '少し 早めに 打とう{ロボね}！',
  near: 'ボールの 横に 立とう{ロボね}！',
  far: 'もっと 近づこう{ロボね}！',
  serveEarly: 'トスの 一番 上で 打とう{ロボね}！',
  serveLate: 'トスが 落ちる 前に 打とう{ロボね}！',
};
// ミスの わけ（js/miss.js の cause）ごとの コツ。はやい・おそいは 上の COACH（いちばん 多かった ずれ）で 言う
const MISS_TIP = {
  power: '強く ふりすぎると アウトしやすい{ロボね}！',
  edge: 'ライン ぎりぎりは ミスしやすい{ロボね}！',
  pace: '速い 球は 真ん中へ 返そう{ロボね}！',
  far: '早めに 動いて 近くで 打とう{ロボね}！',
};
// CPU が ミスした わけ：くずした・つよい球・ねばった なら ほめる（じぶんから の ミスは 言わない）
const CPU_MISS_TIP = {
  stretch: 'ナイス！ ふって ミスを さそった{ロボね}！',
  dive: 'ナイス！ ふって ミスを さそった{ロボね}！',
  pace: 'ナイス！ 強い 球で ミスを さそった{ロボね}！',
  deep: 'ナイス！ 深い 球で ミスを さそった{ロボね}！',
  special: 'ナイス！ 強い 球で ミスを さそった{ロボね}！',
  rally: 'ナイス！ ねばって ミスを さそった{ロボね}！',
};

// 審判のコール（英語）：サーブ側の点数を先に。アドバンテージ・ゲームは名前つき
const CALL_PT = ['love', 'fifteen', 'thirty', 'forty'];
const CALL_NUM = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
function scoreCall(r, winner) {
  const m = G.match,
    nm = (w) => (w === 'me' ? me : cpu).info.call || (w === 'me' ? 'player' : 'CPU'); // 名前は js/characters.js の call
  if (r.match) return `Game, set and match, ${nm(winner)}`;
  if (r.game) return `Game, ${nm(winner)}`;
  const s = currentServer(m),
    o = s === 'me' ? 'cpu' : 'me',
    a = m.pts[s],
    b = m.pts[o];
  if (m.tiebreak) return `${CALL_NUM[a] ?? a}, ${CALL_NUM[b] ?? b}`;
  if (a >= 3 && b >= 3) return a === b ? 'Deuce' : `Advantage, ${nm(a > b ? s : o)}`;
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  return a === b ? `${cap(CALL_PT[a])} all` : `${cap(CALL_PT[a])}, ${CALL_PT[b]}`;
}

// ⑤ ボス HP バトル：ポイントの けっか（HP・ハート。js/bosshp.js の bossPoint）。pointWon の かわり
//   G.match.pts は サーブの 左右（デュース・アド）の ためだけに 数える。サーブは 2ポイントごとに こうたい
//   miracle：ミラクルカウンター（合体ワザ）の 球を ボスが かえせなかった
function bossResult(winner, mySpecial) {
  const m = G.match,
    res = bossPoint(G.boss, winner, {
      crit: winner === 'me' && G.bossCrit,
      special: winner === 'me' && mySpecial,
      miracle: winner === 'me' && G.counter,
    });
  m.pts[winner]++;
  m.faults = 0;
  if ((m.pts.me + m.pts.cpu) % 2 === 0) m.server = m.server === 'me' ? 'cpu' : 'me';
  if (res.match) m.winner = winner;
  return { game: false, match: res.match, boss: res };
}
// ダメージの 数字（ボスの 上に うかぶ）・のけぞる 声・いかりモード・たおれる
function bossHitFx(res, winner) {
  const b = G.boss;
  paintBossHud(true);
  document.body.classList.add('bossShow'); // アップの 間も HP の バー・ハートを 見せる（つぎの サーブで もどす）
  if (winner !== 'me') return;
  const d = $('bhDmg');
  d.textContent = `-${res.dmg}`;
  d.className = '';
  void d.offsetWidth;
  d.className = G.bossCrit ? 'show crit' : 'show';
  popScore(
    `-${res.dmg}`,
    cpu.pos.x,
    cpu.pos.z,
    G.bossCrit ? 'クリティカル！' : G.counter ? 'ミラクル！' : G.special && G.specialBy === 'me' ? 'ひっさつ！' : '',
  );
  fx.burst(new THREE.Vector3(cpu.pos.x, 1.6 * (cpu.size || 1), cpu.pos.z), res.match ? 120 : 40, res.match ? 1.6 : 1);
  if (res.match) {
    // たおした：目が まわって たおれる 声・大きな ゆれ・ボスの 上から 紙ふぶき
    sfx.bossDown();
    fx.shake(0.45);
    fx.flash('#ffffff');
    cpu.char.setFace('surprised', 3);
    setTimeout(() => {
      if (G.match && G.boss === b) fx.burst(new THREE.Vector3(cpu.pos.x, 3.2, cpu.pos.z), CONFIG.cutin.confetti, 0.8);
    }, 600);
  } else if (!G.bossCrit) sfx.bossHurt(); // マトの ときは はねた 時に 鳴らした
  if (res.rage) {
    // いかりモード：少し あとに 大きな 文字と ほえる声。つぎの ポイントから ボスの コートに 赤い ゾーン
    setTimeout(() => {
      if (!G.match || G.boss !== b) return;
      showMsg('いかりモード！', 'bad', '赤い ところに 打つと ボスの ひっさつが 来る！');
      sfx.bossRage();
      fx.flash('#ff3b2f');
      fx.shake(0.3);
      cpu.char.act('pose');
      firstHint('rage', '赤い ところは さけて 打とう{ロボ}！ ひっさつが 来たら ジャストで 返すんだ{ロボ}！', {
        mood: 'surprised',
        delay: 1.4,
        voice: 'careful',
        once: true,
      });
      paintBossHud();
    }, CONFIG.bossHp.rageDelay * 1000);
  }
}
// 上の HP の バー・ハート（大きく へったときは ゆれる）
function paintBossHud(hit = false) {
  const b = G.boss;
  if (!b) return;
  const pc = `${(100 * b.hp) / b.max}%`;
  $('bhFill').style.width = pc;
  $('bhLag').style.width = pc;
  $('bhNum').textContent = `HP ${b.hp}`;
  $('bhHearts').innerHTML = Array.from(
    { length: b.maxHearts },
    (_, i) => `<i class="${i < b.hearts ? 'on' : ''}">♥</i>`,
  ).join('');
  const el = $('bossHud');
  el.classList.toggle('rage', b.rage);
  el.classList.toggle('pinch', b.hearts === 1);
  if (hit) {
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }
}

function endPoint(winner, text) {
  if (!G.live) return;
  bus.emit('pointEnd', { winner, rally: G.rally });
  if (G.practice) return practiceEnd(winner, text); // れんしゅう：点数は つけない
  const mySpecial = G.special && G.specialBy === 'me'; // 自分の必殺ショットで決めた（CPU の必殺ショットがアウトのときは、ちがう）
  if (mySpecial && winner === 'me') {
    record.specials = (record.specials || 0) + 1;
    saveRecord();
  } // ずかんの きろく・トロフィー
  if (G.ms) {
    G.ms.maxRally = Math.max(G.ms.maxRally, G.rally);
    if (mySpecial && winner === 'me') G.ms.specials++;
  }
  G.live = false;
  G.serveFlight = false;
  G.phase = 'point';
  G.next = 'serve';
  G.timer = CONFIG.timing.pointDelay;
  landMarker.visible = false;
  const r = G.boss ? bossResult(winner, mySpecial) : pointWon(G.match, winner);
  if (winner === 'me')
    reporter.point({
      combo: G.pt?.combo || null,
      special: mySpecial ? specOf(me).name : null,
      miracle: !!G.pt?.miracle,
      dive: !!G.pt?.dive,
      match: !!r.match,
      rally: G.rally,
    }); // ミラクル新聞：すごい 点なら カットインで 撮る
  // 文字の主語は、カメラにうつる人（点をとった人）。あいての ミスは、下の小さい文字に
  const cn = cpu.name,
    err = /^(アウト|ネット|ダブルフォルト)/.test(text),
    why = err ? text.replace(/！$/, '') : '';
  const main =
    winner === 'me'
      ? err
        ? 'あなたの ポイント！'
        : text
      : text.includes('エース')
        ? `${cn}の サービスエース！`
        : G.special && G.specialBy === 'cpu'
          ? `${cn}の ${specOf(cpu).name}！`
          : `${cn}の ポイント！`;
  let sub = '';
  if (r.match) sub = winner === 'me' ? 'しあいに 勝った！' : 'ゲームセット';
  else if (r.game) sub = `${r.broke ? 'ブレーク！ ' : ''}ゲーム ${winner === 'me' ? 'あなた' : cn}`;
  if (r.boss)
    sub =
      winner === 'me'
        ? r.match
          ? 'ボスを たおした！'
          : `ボスに ${r.boss.dmg} ダメージ！`
        : r.match
          ? 'ハートが なくなった…'
          : `ハートが へった…　のこり ${G.boss.hearts}`;
  showMsg(
    main,
    mySpecial && winner === 'me' ? 'special' : winner === 'me' ? 'good' : 'bad',
    [why, sub].filter(Boolean).join('　'),
  );
  // よろこぶ・がっかりする
  const wa = winner === 'me' ? me : cpu,
    la = winner === 'me' ? cpu : me;
  if (wa.recover <= 0) wa.char.act(Math.random() < 0.5 ? 'pose' : 'cheer'); // 決めポーズか、ガッツポーズ
  G.closeUp = { who: G.boss && winner === 'me' ? cpu : wa, t: 0 }; // 少ししてから、勝った人をアップで（ボス HP バトルで じぶんが とったら、いたがる ボスを）
  const longRally = G.rally >= 10;
  stadium.cheer(G.special ? 1.5 : r.game || longRally ? 1.2 : 0.8);
  if (r.game || longRally) stadium.wave(); // ゲームをとったとき・長いラリーのあとは、観客がウェーブ
  sfx.crowd(G.special || r.game ? 1.4 : longRally ? 1.2 : 0.8);
  if (!r.boss || r.match) sfx.call(scoreCall(r, winner), 1.3); // ボス HP バトルは 点の コールなし（おわりだけ）
  if (r.boss) bossHitFx(r.boss, winner);
  if (la.recover <= 0) la.char.act('sad');
  if (text.includes('エース')) la.char.setFace('surprised', 1.5);
  if (winner === 'me') {
    sfx.win();
    post.pulse(mySpecial ? FX.bloomSpecial : FX.bloomPoint, 0.7);
    fx.burst(ball.p, mySpecial || r.game ? 80 : 45, mySpecial ? 1.4 : 1);
    fx.flash(mySpecial ? '#ffd23f' : '#ffffff');
    fx.shake(mySpecial ? 0.4 : 0.15);
    slowmo(0.4, 0.6);
  } else {
    sfx.lose();
  }
  // ポイントの合間に：戦術の理由で負けたときはそのコツ、そうでなければ、いちばん多かったずれのコツを1つだけ
  const ls = G.lastShot,
    myError = winner === 'cpu' && G.hitter === 'me',
    cpuError = winner === 'me' && G.hitter === 'cpu' && !G.serveFlight;
  const tact =
    myError && !G.serveFlight && ls?.miss && MISS_TIP[ls.miss]
      ? MISS_TIP[ls.miss]
      : cpuError && CPU_MISS_TIP[G.cpuMiss] && !['open', 'attack'].includes(ls?.chance)
        ? CPU_MISS_TIP[G.cpuMiss]
        : !ls
          ? null
          : myError && ls.pinch && ls.line
            ? 'ピンチは クロスへ 返そう{ロボね}！'
            : myError && ls.kind === 'drop' && ls.z > HALF_L - 0.5
              ? 'ドロップは コートの 中から 打とう{ロボね}！'
              : myError && ls.kind === 'lob' && !ls.pinch && ls.chance !== 'offense'
                ? 'ロブは 相手が ネットに 来た ときだ{ロボ}！'
                : winner === 'me' && ls.chance === 'open'
                  ? 'ナイス！ 空いた ところを ねらった{ロボね}！'
                  : winner === 'me' && ls.chance === 'attack'
                    ? 'ナイス！ せめた{ロボね}！'
                    : null;
  G.lastShot = null;
  const worst = Object.entries(G.misses).sort((a, b) => b[1] - a[1])[0];
  // コツ：ロボマルの ふきだしで（点の 大きな 文字の すこし あと）。試合が おわる 点では 言わない（けっかの ひとことが ある）
  const D = CONFIG.navi.delay;
  if ((mySpecial && winner === 'me') || r.match) {
    /* リプレイ・けっかが あるので、コツは出さない */
  } else if (tact)
    coachSay(tact, tact.startsWith('ナイス') ? 'happy' : 'normal', D, tact.startsWith('ナイス') ? 'nice' : null);
  else if (worst) coachSay(COACH[worst[0]], 'normal', D);
  else if (!G.chanceSeen && G.rally >= 3) coachSay('左・右に ふると チャンスだ{ロボ}！', 'happy', D, 'chance');
  $('chance').className = '';
  if (r.match) {
    G.next = 'over';
    G.timer = 2.4;
  } else if (r.game && G.festa) G.next = 'hap'; // おまつりルール：1ゲーム ごとに ハプニングが かわる（hapNext）
  // 必殺ショットで決めたらリプレイ
  if (mySpecial && winner === 'me' && !SIM) {
    G.afterReplay = G.next;
    G.next = 'replay';
    G.timer = 1.4;
    if (SPS_ON) {
      // VS-4b ⑤ 余韻：スロー と きらきら。2回めからは リプレイまで 短く
      const A = SPS.after;
      G.timer = SPS.replay.wait[(G.ms?.specials || 1) <= 1 ? 0 : 1];
      slowmo(A.slow, A.time);
      spx.sparkle(chargeAt.copy(ball.p).setY(Math.max(0.3, ball.p.y)), specOf(me).color, A.sparkle, 3.5);
      spx.sparkle(chargeAt.copy(me.pos).setY(1.6 * (me.size || 1)), 0xffd23f, Math.round(A.sparkle / 2), 2.5);
    }
  }
  updateHud();
}

function showOver() {
  if (G.practice) return showPracticeOver();
  // 試合の 前の トロフィー（合体ワザは 試合の とちゅうで 保存しているので、この しあいで はっけんした ぶんを のぞいて 数える）
  const found = G.ms?.found || [],
    trophies0 = trophiesNow(
      found.length
        ? { ...record, combos: (record.combos || []).filter((k) => !found.some((c) => c.key === k)) }
        : record,
    );
  G.phase = 'over';
  const m = G.match,
    won = m.winner === 'me';
  G.closeUp = { who: won ? me : cpu, t: 1 }; // 勝った人をアップで、くり返しよろこぶ
  G.overT = 0;
  const cupFinal = cupPlay && won && cupPlay.round === ROUNDS.length - 1; // トーナメントの けっしょうで かった
  setOverTitle(won ? (towerRun?.final || cupFinal ? 'ゆうしょう！' : 'しょうり！') : `${cpu.name}の 勝ち`);
  $('overScore').textContent =
    `${towerRun ? `タワー ${towerRun.floor}階　` : cupPlay ? `${cupOf(cupPlay.cup).name} ${roundOf(cupPlay).name}　` : survPlay?.next ? `サバイバル ${survPlay.next.n}人目　` : ''}${m.f.label}　` +
    (G.boss
      ? won
        ? `のこり ハート ${G.boss.hearts}`
        : `${cpu.name}の HP のこり ${G.boss.hp}`
      : `${me.name} ${m.games.me} - ${m.games.cpu} ${cpu.name}`);
  record[won ? 'wins' : 'losses'] = (record[won ? 'wins' : 'losses'] || 0) + 1;
  // ずかんの きろく：キャラごとの かち・まけ、かった コート
  record.chars = record.chars || {};
  const cr = (record.chars[me.key] = record.chars[me.key] || { w: 0, l: 0 });
  cr[won ? 'w' : 'l']++;
  if (won) {
    record.courts = record.courts || {};
    record.courts[stage.state.court] = (record.courts[stage.state.court] || 0) + 1;
  }
  if (won && G.boss) {
    record.bossHp = record.bossHp || {};
    record.bossHp[cpu.key] = (record.bossHp[cpu.key] || 0) + 1;
  } // ⑤ ボス HP バトルで たおした（トロフィー「ボス たいじ」）
  saveRecord();
  const survBoss = !!survPlay?.next?.boss;
  // コイン：あそびの けっか（勝ち・階・ボス・ゆうしょう）＋ この しあいで とった トロフィー・はじめて 見つけた 合体ワザ
  const coinRun = towerRun
    ? { mode: 'tower', floor: towerRun.floor, boss: !!towerRun.boss, final: !!towerRun.final }
    : cupPlay
      ? { mode: 'cup', final: cupPlay.round === ROUNDS.length - 1, champ: cupFinal }
      : survPlay
        ? { mode: 'surv', boss: survBoss }
        : { mode: 'free' };
  for (const t of [towerRun && towerTk, cupPlay?.tk, survPlay?.tk]) tkSpend(t); // へんしんチケット：しあいが 1つ おわった
  const tw = towerRun ? towerResult(won) : cupPlay ? cupResult(won) : survPlay ? survResult(won) : '';
  showNaviPraise(won);
  overNews(won); // ミラクル新聞：いちばん すごい 点の 写真で 新聞を 作って 保存（カードの 右上に 小さく）
  const coins0 = record.coins || 0;
  showCoins([
    ...matchCoins(CC, { ...coinRun, won, happen: G.hapPlayed, mult: CONFIG.variants[me.variant]?.me?.coins || 1 }),
    ...extraCoins(CC, freshTiers(trophies0), found.length),
  ]); // happen：イベント球の しあい・mult：へんしんチケットの ゴールド
  $('overUnlock').innerHTML = tw + comboNews(found) + trophyNews(trophies0) + gearNews() + capsuleNews(coins0);
  // ボタン：タワーで勝った →「つぎの かいへ」（地図で1つのぼる）。負けた →「もういちど」（その階から）・「タワーへ」
  overWon = won;
  $('againBtn').textContent =
    towerRun && won
      ? towerRun.final
        ? 'タワーへ'
        : '次の 階へ'
      : cupPlay
        ? won && !cupPlay.done
          ? '次の しあいへ'
          : 'トーナメントへ'
        : survPlay
          ? survPlay.over
            ? 'サバイバルへ'
            : '次の しあいへ'
          : 'もう一度';
  $('menuBtn').textContent = towerRun && !won ? 'タワーへ' : 'メニューへ';
  // タワー・トーナメントの ゆうしょう：紙ふぶきを3回
  if (won && (towerRun?.final || cupFinal || G.boss || survBoss))
    for (let i = 0; i < 3; i++)
      setTimeout(
        () => {
          if (G.phase === 'over') fx.burst(new THREE.Vector3(me.pos.x, 2.8, me.pos.z), CONFIG.cutin.confetti, 0.8);
        },
        500 + i * 700,
      );
  screens.go('over');
  $('shotBtns').style.display = 'none';
  sfx.bgm(won ? 'victory' : null); // 勝ったときはファンファーレ。負けたときは試合の曲を止める
}

// ---------- ミラクル新聞（js/newspaper.js・docs/gacha-events.md の 5） ----------
let newsNow = null,
  newsDrawn = null,
  newsBlob = null,
  newsTok = 0;
// 記者（その ときの ふきだしの 人）と 2人の 顔
const newsArt = (e) => ({
  robo:
    e.repKey && e.repKey !== CONFIG.navi.who && portraits[e.repKey]
      ? portraits[e.repKey].face
      : roboFace(e.mood || 'happy'),
  me: portraits[e.me]?.face,
  cpu: portraits[e.cpu]?.face,
});
function hideNews() {
  newsTok++;
  $('newsBtn').classList.add('off');
  $('newsBtn').classList.remove('pop');
  $('news').classList.remove('show');
}
// 新聞を 大きな canvas に 描いて、ほぞん用の 絵も 先に 作る（iPad は 押した すぐ あとで ないと 共有の 画面が 出ない）
async function paintNews(e) {
  if (newsDrawn === e) return $('newsCv');
  newsDrawn = null;
  newsBlob = null;
  $('newsSave').disabled = true;
  const cv = await drawNewspaper($('newsCv'), e, newsArt(e));
  newsDrawn = e;
  paperBlob(cv).then((b) => {
    if (newsDrawn === e) {
      newsBlob = b;
      $('newsSave').disabled = !b;
    }
  });
  return cv;
}
// けっか：この しあいの いちばん すごい 写真から 新聞を 作って 保存し、カードの 右上に 小さく 出す（れんしゅうは なし）
function overNews(won) {
  hideNews();
  newsNow = null;
  const b = reporter.best;
  if (!b || G.practice) return;
  const st = stage.state,
    W = WEATHERS[st.weather],
    { text, mood } = naviPraise(won);
  const e = {
    no: nextIssue(),
    t: Date.now(),
    photo: b.photo,
    pw: b.pw,
    ph: b.ph,
    kind: b.kind,
    rally: b.rally,
    special: b.special,
    combo: b.combo,
    me: me.key,
    cpu: cpu.key,
    meName: me.name,
    cpuName: cpu.name,
    won,
    mood,
    repKey: navi.who,
    reporter: CHARACTERS[navi.who]?.name || 'ロボマル',
    sub: $('overScore').textContent.trim(),
    place: `${COURTS[st.court]?.name || ''}コート${W && !W.only ? `・${W.name}` : ''}`,
    praise: navi.fmt(text),
  };
  e.head = headline(e);
  saveNews(e);
  newsNow = e;
  const tok = newsTok;
  paintNews(e)
    .then((cv) => {
      if (tok !== newsTok || G.phase !== 'over') return;
      const th = $('newsThumb');
      th.getContext('2d').drawImage(cv, 0, 0, th.width, th.height);
      setTimeout(() => {
        if (tok !== newsTok || G.phase !== 'over') return;
        const btn = $('newsBtn');
        btn.classList.remove('off');
        void btn.offsetWidth;
        btn.classList.add('pop');
        sfx.swoosh();
      }, CONFIG.news.popDelay * 1000);
    })
    .catch((err) => console.warn('ミラクル新聞:', err));
}
// 大きく 見る（けっかの 画面・ずかんの「きろく」）
async function openNews(e) {
  if (!e) return;
  initSound();
  sfx.tap();
  await paintNews(e);
  $('news').classList.add('show');
  sfx.swoosh();
}
$('newsBtn').addEventListener('click', () => openNews(newsNow));
window.__game.news = {
  reporter,
  open: openNews,
  list: loadNews,
  get now() {
    return newsNow;
  },
}; // 動作確認用
$('newsClose').addEventListener('click', () => {
  sfx.tap();
  $('news').classList.remove('show');
});
$('newsSave').addEventListener('click', () => {
  const e = newsDrawn;
  if (!e || !newsBlob) return;
  const d = new Date(e.t),
    z = (n) => String(n).padStart(2, '0');
  sfx.tap();
  savePaper(newsBlob, `rally-shinbun-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${e.no}.jpg`);
});
// ずかんの「きろく」：新しい 新聞（CONFIG.news.keep まい）
function paintZkNews() {
  const list = loadNews();
  $('zkNews').innerHTML = list.length
    ? `<div class="setH">${icon('news')} しんぶん</div><div class="nps">${list.map((e, i) => `<button class="np" data-n="${i}"><img src="${e.photo}" alt=""><b>${paperDate(e.t).replace(/^[0-9]+年/, '')}</b></button>`).join('')}</div>`
    : '';
}

// ④ けっかの ひとこと（コーチ OFF でも 出す）：この試合で いちばん よかった ことを 1つ ほめる
//   ミラクル → ひっさつ → 長い ラリー → ジャスト → ロブ・ドロップ → いちばん ながい ラリー の じゅん。かず は CONFIG.navi.praise
function naviPraise(won) {
  const m = G.ms || {},
    P = CONFIG.navi.praise;
  const head = won ? 'やった{ロボね}！' : 'おしかった{ロボね}！';
  const body = m.found?.length
    ? `合体ワザ「${m.found[0].name}」を 発見した{ロボ}！`
    : G.boss && won
      ? m.crits
        ? `マトに ${m.crits}回 当てて ボスを たおした{ロボ}！`
        : 'ボスを たおした{ロボ}！ すごい{ロボ}！'
      : G.boss && m.crits
        ? `マトに ${m.crits}回 当てた{ロボね}！ 次は たおせる{ロボ}！`
        : m.miracles
          ? 'ミラクル カウンター、すごかった{ロボ}！'
          : m.specials
            ? 'ひっさつ、決まった{ロボね}！'
            : m.maxRally >= P.rally
              ? `${m.maxRally}回の ラリー、つづいた{ロボね}！`
              : m.just >= P.just
                ? `ジャスト ${m.just}回！ いい タイミングだった{ロボ}！`
                : m.lobdrop
                  ? 'ロブ・ドロップ、上手だった{ロボ}！'
                  : m.maxRally >= P.minRally
                    ? `一番 長い ラリーは ${m.maxRally}回 だった{ロボ}！`
                    : won
                      ? '次も この 調子だ{ロボ}！'
                      : '次は ジャストを ねらおう{ロボね}！';
  return { text: `${head}\n${body}`, mood: won || m.miracles || m.specials ? 'happy' : 'normal' };
}
function showNaviPraise(won) {
  navi.hide();
  const { text, mood } = naviPraise(won),
    el = $('overNavi');
  el.querySelector('.face').replaceChildren(navi.faceFor(mood));
  el.querySelector('p').textContent = navi.fmt(text);
  el.classList.remove('off');
  setTimeout(() => {
    if (G.phase === 'over') sfx.navi(navi.who === CONFIG.navi.who ? 'robo' : 'kid', mood, won ? 'win' : 'lose');
  }, 600); // ロボマルの 声「やったロボ！ おめでとうロボ！」「ドンマイロボ！ …」
}

// だれかが打った直後に呼ぶ
function onBallStruck() {
  traj.start(ball.p, kindColor(ball.kind), spx.hidePath() ? null : predictPath()); // ひっさつで にせもの・消える・高く上がる間は、点線を出さない
  fx.hit(ball.p, kindColor(ball.kind), clamp((ball.v.length() - 10) / 28, 0, 1)); // 打点の輪・帯を新しく
  G.rally++;
  G.beep = 0;
  G.justAt = null;
  G.justLock = false;
  G.specialRoll = undefined;
  cpu.lastD = Infinity;
  updateHud();
  bus.emit('struck', { by: G.hitter, rally: G.rally, practice: !!G.practice });
  const target = G.hitter === 'cpu' ? me : cpu;
  if (target.recover <= 0) target.char.act('split'); // 相手が打った瞬間に小さくジャンプ
  cpu.swung = false;
  target.plan = null;
  target.planTimer = 0;
  if (G.hitter === 'me') cpu.react = CP.reaction * LV.reaction;
  setLandMarker();
  if (G.practice) practiceStruck();
}
// 落ちる所の印（CPU が打った球だけ）：だます ひっさつ（メテオ・ふわふわ など）は、ほんとうに落ちる所
function setLandMarker() {
  const pr = G.hitter === 'cpu' && G.live ? predict(spx.planBall(), 1) : null;
  landMarker.visible = !!pr;
  if (pr) landMarker.position.set(pr.bounce.x, 0.015, pr.bounce.z);
}
// ひっさつが とちゅうで向きを変えた：点線・落ちる所の印を かきなおし、ふたりとも すぐ動きを考えなおす
function onReaim() {
  traj.update2(kindColor(ball.kind), spx.hidePath() ? null : predictPath());
  if (G.hitter === 'cpu') setLandMarker();
  cpu.planTimer = 0;
  me.planTimer = 0;
}

// ---------- 自分のショット ----------
function onShot(shot) {
  if (!G.match || G.phase === 'title' || G.phase === 'over' || G.paused) return;
  if (SPS_ON && G.phase === 'replay') {
    skipCutin();
    return;
  } // VS-4b：ボタンで リプレイを とばす（打つ 動きに しない）
  if (SPS_ON && performance.now() < G.skipLock) return; // VS-4b：とばした 指を はなした とき（スワイプの おわり）で トスしない
  // タッチは指がふれた瞬間をタイミングにする（スワイプの向きが決まるまでの遅れを取りのぞく）
  shot.pressAt = shot.touch && G.clock - me.pressAt < 0.5 ? me.pressAt : G.clock;
  const srvMe = currentServer(G.match) === 'me';
  if (G.phase === 'serve' && srvMe) {
    toss();
    return;
  }
  if (G.phase === 'toss' && srvMe) {
    playerServe(shot);
    return;
  }
  if (me.recover > 0.25 && !G.prov) return; // 飛びこんだあとは、起き上がるまで打てない
  if (shot.touch && me.pending && me.pending.lane === null) {
    // 指がふれた時点で構えていた → 向きだけ決める
    me.pending.lane = shot.lane;
    me.pending.aim = shot.aim;
    me.pending.power = shot.power;
    me.pending.kind = shot.kind;
    return;
  }
  if (shot.touch && G.prov && G.clock - G.prov.at < REAIM) {
    // 指がふれた瞬間にもう打っていた → スワイプの向きに打ち直す
    const o = {
      ...G.prov.o,
      lane: shot.lane,
      aim: shot.aim,
      power: shot.power,
      kind: shot.kind,
      elapsed: G.clock - G.prov.at,
    };
    // 強いスワイプで高めの球だった → ジャンプショット
    if (!o.smash && !o.jump && shot.power >= 0.75 && G.prov.hitY > SH.jumpShotHeight) {
      o.jump = true;
      me.char.jump(0.4);
    }
    G.prov = null;
    finishShot(o, shootTo(o));
    traj.update2(kindColor(ball.kind), predictPath());
    cpu.planTimer = 0;
    return;
  }
  startSwing(me, isFore(me, ball.p.x), shot.aim ?? shot.lane);
  me.pending = { ...shot, window: PL.swingWindow };
}

// 指が右側にふれた瞬間：ボールが来ているなら、すぐ構えて打てる状態にする
function onPress() {
  if (G.paused) return; // 「やめる？」をたしかめているあいだは打たない
  me.pressAt = G.clock;
  if (G.phase === 'rally' && G.live && G.hitter === 'cpu' && !me.pending) {
    startSwing(me, isFore(me, ball.p.x), 0);
    me.pending = { lane: null, power: 0.45, pressAt: G.clock, window: PL.swingWindow + 0.1, touch: true };
  }
}

// ジャストかどうか、ずれたなら理由（はやい・おそい・ちかい・とおい）
function judge(bp, bv, d) {
  const L = Math.hypot(bv.x, bv.z) || 1;
  const wx = me.pos.x - bp.x,
    wz = me.pos.z - bp.z;
  const lateral = Math.abs(wx * bv.z - wz * bv.x) / L; // ボールの通り道と自分の横の距離
  const along = (wx * bv.x + wz * bv.z) / L; // プラス＝まだ近づいてくる途中
  if (lateral < PL.jamDist) return 'near';
  if (Math.abs(d - PL.sweetSpot) <= PL.justTol) return 'just';
  if (d < PL.sweetSpot) return 'late';
  if (lateral > PL.sweetSpot + PL.justTol) return 'far';
  return along > 0 ? 'early' : 'late';
}

// ジャストは頭の上に小さく。ずれはポイントの合間にまとめて伝える
function judgeFeedback(res) {
  if (res === 'just') {
    G.streak++;
    meetNote('just');
    if (!G.practice || tutorial.allow('charge')) addCharge(G.hap === 'gold' ? me.mod.charge : 1); // れんしゅうでは ひっさつは ためない（はじめての れんしゅう 5 は ためる）。ゴールデンタイム：1回で まんタン
    updateHud();
    showCombo(G.streak >= 2 ? `ジャスト×${G.streak}！` : 'ジャスト！');
    G.burstT = 0;
    sfx.perfect();
    sfx.justNote(G.streak); // S-1：ジャストが 続くと 音階が 上がる
    if (G.ms && !G.practice) G.ms.just++;
  } else {
    G.streak = 0;
    G.misses[res] = (G.misses[res] || 0) + 1;
  }
}

// いまの ジャストの はば（秒）：ギアの ラケットで、相手の ひっさつ（miracleWin）・強打・スマッシュ（hardWin）を 返す ときだけ 広く
function justWinNow() {
  const R = me.gR;
  return (
    me.mod.justWin *
    (R.miracleWin && G.special && G.specialBy === 'cpu' ? R.miracleWin : 1) *
    (R.hardWin && G.inHard && !G.special ? R.hardWin : 1)
  );
}
const hittable = () =>
  G.live && G.hitter === 'cpu' && !ball.netHit && !G.serveFlight && ball.p.z > 0.2 && ball.p.y < SH.reachHigh;

// 打ち出す：今のボールの位置から、レーン・強さ・球種・当たりの良さで飛ばす
// o = { lane, power, kind, res, q, elapsed, allowSpecial, good, chance, dive, smash }
//   good：「ポン」の前後 special.timing 秒以内に押せたか / chance：打った瞬間のチャンス
// o.aim：-1（左）〜 1（右）の細かいコース（なければ o.lane）
// 返り値 { special, lane（実際に飛んだレーン）, aim（実際のコース）, kind（実際の球種）, lob（意図しないロブになった）, slip（コースがずれた） }
// コース：自分の位置から決める（数字は config.js の shot）
//   まっすぐ振ると、打った所からまっすぐ飛ぶ（右はしにいれば、相手コートの右はしへ）
//   左・右にかたむけるほど、そのがわのサイドラインのきわへ。いちばんかたむけると、ラインのすぐ内がわ
const EDGE = HALF_W - SH.edgeMargin;
const courseX = (aim) => {
  const x0 = clamp(ball.p.x, -EDGE, EDGE);
  return aim >= 0 ? lerp(x0, EDGE, aim) : lerp(x0, -EDGE, -aim);
};
// 落ちる所が、相手コートの左・まん中・右のどのレーンか（3つに分けた区切り）
const laneAt = (x) => (x > LANE_X / 2 ? 1 : x < -LANE_X / 2 ? -1 : 0);
// ひっさつショットの型（キャラの special.kind → config.js の specialKinds）。color はキャラの色があれば、そちら
// ひっさつの帯・輪の色：コートと にた色なら 明るく（js/effects.js の awayFrom）。画面の光・ずかんの字は もとの色
const onCourt = (sk) => {
  const c = COURTS[stage.state.court] || COURTS.hard,
    s = c.surface ?? c.swatch;
  return { ...sk, color: awayFrom(sk.color, s), ...(sk.color2 != null ? { color2: awayFrom(sk.color2, s) } : {}) };
};
const specOf = (a) => {
  const sp = a.info.special || {},
    key = CONFIG.specialKinds[sp.kind] ? sp.kind : 'zigzag',
    k = CONFIG.specialKinds[key];
  return { ...k, kind: key, name: sp.name || 'ひっさつショット', color: sp.color ?? k.color };
};
const cssOf = (hex) => '#' + new THREE.Color(hex).getHexString();
// 横回転の向きと強さ：ねらう向き（左右）へ曲がる。amount：config の curveSpin などの強さ
function curveSide(from, tx, tz, amount) {
  if (!amount) return 0;
  const dx = Math.sign(tx - from.x) || (Math.random() < 0.5 ? -1 : 1);
  return dx * Math.sign(tz - from.z) * amount;
}
// カーブ（キャラの curve）：スライス・ドロップは、ねらった所へ曲がりながら落ちる
const curveOf = (a, kind) => (kind === 'slice' || kind === 'drop' ? a.mod.curve * SH.curveSpin : 0);
function shootTo(o) {
  windTo(cpu);
  const ch = o.chance;
  let aim = o.aim ?? o.lane ?? 0;
  const want = laneAt(courseX(aim)); // ねらったレーン（ずれる前）
  const special =
    o.allowSpecial && o.good && ch?.type === 'lane' && ch.power && want === ch.lane && !o.heavy && !o.counter;
  let kind = o.kind || 'spin',
    lob = false,
    slip = false;
  if (o.smash || o.jump || o.counter) kind = 'flat';
  else if (!special && o.res !== 'just' && kind !== 'lob' && kind !== 'drop') {
    // ジャストでないとき・飛びこんだときは不安定：コースがずれたり、ふわっとロブになったりする
    const bad = (1 - o.q + (o.dive ? SH.diveShaky : 0)) * me.mod.shaky;
    if (Math.random() < SH.slipRate * bad) {
      // コースがずれる：左右に大きくぶれる（はしを狙っていたら内側へ）
      const d = rand(0.7, 1.1),
        dir = Math.abs(aim) > 0.6 ? -Math.sign(aim) : Math.random() < 0.5 ? -1 : 1;
      aim = clamp(aim + dir * d, -1, 1);
      slip = true;
    }
    if (Math.random() < SH.lobRate * bad) {
      lob = true;
      kind = 'lob';
    }
  }
  const tx = courseX(aim),
    lane = laneAt(tx);
  // 鋭い角度（横に大きく動く球を、いちばんかたむけて打つ）：奥ではなく手前に落ちて、相手を横に走らせる
  const angle =
    clamp(Math.abs(tx - clamp(ball.p.x, -EDGE, EDGE)) / SH.angleSpan, 0, 1) *
    THREE.MathUtils.smoothstep(Math.abs(aim), SH.angleFrom, 1);
  let tz, T, err;
  const sk = special ? specOf(me) : null;
  let cx = null;
  // ギアの ラケット（js/gears.js）：強打・スマッシュ（hardT）・ジャストが つづく（rhythm）・ジャストで ない（offJustT）の 速さ。ロブ・ドロップの ずれ（softErr）
  const R = me.gR,
    hardShot = o.smash || o.jump || o.power >= 0.75;
  let gk = R.hardT && hardShot ? R.hardT : 1;
  if (R.rhythm) gk *= o.res === 'just' ? 1 - R.rhythm * Math.min(R.rhythmMax, G.streak + 1) : R.offJustT; // G.streak は この あと（judgeFeedback）で ふえる
  if (me.gS?.spaceT && stage.state.court === 'space') gk *= me.gS.spaceT; // コスモブーツ：うちゅうで ふみこんで 打つ 球が 速い
  if (special) {
    kind = sk.phys;
    tz = -SP.depth;
    T = SP.time * sk.time * me.mod.special;
    err = 0.08; // 型ごとの速さ（config.js の specialKinds）。飛び方は js/specials.js
  } else if (o.counter) {
    // ミラクルカウンター：スワイプした がわ（まん中なら あいての いない がわ）の 深い すみへ 速く（config.js の miracle.shot）
    const MS = CONFIG.miracle.shot,
      sd = Math.abs(aim) > 0.15 ? Math.sign(aim) : cpu.pos.x > 0 ? -1 : 1;
    cx = sd * rand(...MS.side);
    tz = -rand(...MS.depth);
    T = MS.time * me.mod.shotT;
    err = MS.err;
  } else if (o.heavy) {
    // CPU の「おもい」ひっさつを返した：はじかれて、よわい球（あいての チャンスボール）になる
    kind = 'spin';
    tz = -rand(...o.heavy.depth);
    T = o.heavy.time;
    err = 0.3;
  } else if (o.smash) {
    tz = -rand(9, 10.5);
    T = 0.65 * gk;
    err = (1 - o.q) * 1.2 + 0.1;
  } else if (o.jump) {
    tz = -lerp(9.5, 10.8, o.power);
    T = SH.fastTime * 0.85 * me.mod.shotT * gk + (1 - o.q) * 0.2;
    err = (1 - o.q) * 1.2 + 0.15; // ジャンプショット：上から速く
  } else if (kind === 'lob') {
    if (lob) {
      tz = -rand(6.5, 9.5);
      T = rand(2.1, 2.6);
      err = 0.6;
    } // ふわっと浮いてしまった
    else {
      tz = -rand(10, 11);
      T = rand(1.9, 2.2);
      err = (0.35 + (1 - o.q) * 1.5) * (R.softErr || 1);
    } // ねらったロブ：相手の頭をこえて深く
  } else if (kind === 'drop') {
    tz = -rand(1.6, 3.0);
    T = rand(1.25, 1.45);
    err = (0.3 + (1 - o.q) * 1.2) * (R.softErr || 1);
  } else {
    // 前後：ゆっくり振ると、まん中くらい（サービスラインのあたり）。はやく振ると奥。鋭い角度は手前へ
    tz =
      -Math.max(SH.depthMin, lerp(SH.depthSlow, SH.depthFast, o.power) - angle * SH.angleShort) +
      (kind === 'slice' ? 0.6 : 0);
    T = (lerp(SH.slowTime, SH.fastTime, o.power) + (kind === 'slice' ? 0.15 : 0)) * me.mod.shotT * gk + (1 - o.q) * 0.3;
    err = (1 - o.q) * lerp(SH.errorBase, SH.errorPower, o.power) + o.power * (o.res === 'just' ? 0.1 : 0.25);
  }
  let ax =
      cx !== null
        ? cx + gauss() * err
        : o.heavy
          ? clamp(tx, -o.heavy.side, o.heavy.side) + gauss() * 0.3
          : tx + gauss() * err * 0.6,
    az = tz + gauss() * err;
  // ミス（ネット・アウト）：はやい・おそい・強く ふった・ライン ぎりぎり・はやい球・とびこみ で おきる（js/miss.js）。ひっさつ・れんしゅうは なし
  const miss =
    special || o.counter || o.heavy || o.noMiss || G.practice
      ? null
      : rollMiss(rateMe(o, o.inSpeed, me.mod.shaky), kind, o.hitY);
  let netD = null;
  if (miss) {
    const a = missAim(miss.type, ax, az, -1);
    ax = a.tx;
    if (miss.type === 'net') netD = a.depth;
    else az = a.tz;
  }
  T *= timeK(); // うちゅうコート：とどくまでの 秒を のばす（ふわ〜っと ゆっくり）
  const Tl = Math.max(0.35, T - (o.elapsed || 0));
  const v = special
    ? spx.launch(sk, { from: ball.p, tx: ax, tz: az, T: Tl, side: -1, recv: cpu.pos })
    : netD !== null
      ? solveNetShot(ball.p, ax, -1, kind, netD)
      : solveShot(ball.p, ax, az, Tl, kind, curveSide(ball.p, ax, az, curveOf(me, kind)));
  if (!special && !miss && !o.smash && !o.jump && !o.counter && kind !== 'lob')
    v.y += (Math.random() - 0.65) * (1 - o.q) * (kind === 'drop' ? 1.2 : 2.2);
  ball.v.copy(v);
  ball.w.copy(v.w);
  ball.kind = kind;
  ball.bounceK = special ? v.bounceK : null; // ひっさつの はずみ（はねたあと 進まない・大きくはねる など）
  ball.ghost = special && !!v.ghost;
  ball.hold = 0; // すりぬけボール（ネットに 当たらない）
  return { special, lane: cx !== null ? laneAt(cx) : lane, want, aim, tx: cx ?? tx, kind, lob, slip, miss };
}

// 打った結果の表示（レーンが光る・ジャスト・必殺ショット・球種・チャンスをのがした理由・不安定な球）
function finishShot(o, r) {
  const ch = o.chance;
  // 戦術のふりかえり用：ピンチだったか、向きを変えた（ストレート）か、どこから打ったか
  const side = Math.sign(me.pos.x);
  G.lastShot = {
    pinch: ch?.type === 'pinch' || ch?.why === 'defense' || !!o.dive,
    line: Math.abs(me.pos.x) > 1 && r.lane === side,
    kind: r.kind,
    z: me.pos.z,
    chance: ch?.why || ch?.type || null,
    miss: r.miss?.cause || null,
  };
  G.special = r.special;
  G.specialBy = r.special ? 'me' : null;
  G.counter = !!o.counter && !r.special; // ミラクルカウンターの 球（CPU が 返しにくい）
  G.myLanes = [...G.myLanes, r.lane].slice(-2);
  signs.lanes[r.lane + 1].flash = 1;
  me.twist = -(r.aim ?? o.lane) * 0.45;
  judgeFeedback(o.res);
  if (!HF_ON) {
    G.squash = G.squashT = 0.12;
    G.squashK = 1;
  } // HF_ON：打った しゅんかんに 段ごとに（hitFeel）
  if (r.special || o.smash || o.jump || o.power >= 0.75) sfx.voice(me.info.voice, me.cv, me.pos);
  if (!HF_ON && !r.special && (o.res === 'just' || o.smash || o.jump || o.power >= 0.75))
    slowmo(FX.hitstopScale, FX.hitstop); // ヒットストップ：一瞬止まる
  if (r.special) {
    const sk = specOf(me);
    G.sk = sk;
    G.charge = 0;
    meetNote('special');
    hintDone('power');
    hintDone('full'); // ひっさつを 打てた：もう 教えない
    updateHud();
    sfx.special();
    fx.setSpecial(onCourt(sk));
    fx.specialHit(ball.p);
    post.pulse(FX.bloomSpecial, 0.9); // Bloom を一瞬強める
    fx.flash(cssOf(sk.color));
    fx.shake(sk.shake);
    if (HF_ON) hitFeel('special', me, ball.p); // VS-4a：ボールの つぶれ・ラケットの しなり・低い「ドン」
    fx.kick(FX.specialKick, FX.specialKickTime, HF_ON ? HF.tiers.special.roll : 0);
    if (SPS_ON)
      spUpStart(me, sk); // VS-4b：止めて アップ → スロー
    else slowmo(FX.hitstopScale, FX.specialStop, [SP.slowmo, SP.slowmoTime]); // 当たった瞬間に止まる → スロー
    showMsg(`${sk.name}！`, 'special', '', null, KT[sk.kind]);
  } else if (o.smash) {
    showCombo(o.jump ? 'ジャンプスマッシュ！' : 'スマッシュ！', 'just');
  } else if (o.jump) {
    showCombo('ジャンプショット！', 'just');
  } else if (ch && ch.type === 'pinch') {
    if (!G.lastShot.line && (r.kind === 'spin' || r.kind === 'slice' || r.kind === 'lob'))
      showCombo('ナイス 立て直し！', 'just');
  } else if (ch && ch.type !== 'lane') {
    // ロブ・ドロップチャンス：そのボタンで、ポンで打てたか
    const name = ch.type === 'lob' ? 'ロブ' : 'ドロップ';
    if (r.kind !== ch.type)
      showCombo(`おしい！ ${name}${TOUCH ? 'ボタン' : `（${ch.type === 'lob' ? 'Q' : 'E'}）`}`, 'miss');
    else showCombo(o.good ? `ナイス ${name}！` : 'おしい！ タイミング', o.good ? 'just' : 'miss');
    if (r.kind === ch.type && o.good && G.ms && !G.practice) {
      G.ms.lobdrop++;
      hintDone('lobdrop');
    }
  } else if (ch && ch.type === 'lane' && ch.power) {
    showCombo(r.want !== ch.lane ? 'おしい！ 金色へ' : 'おしい！ タイミング', 'miss');
  } else if (r.lob) {
    showCombo('ロブに なった', 'miss');
  } else if (r.slip) {
    showCombo('コースが ずれた', 'miss');
  } else if (o.dive) {
    showCombo('とびこみ！', 'miss');
  }
  bus.emit('shot', {
    res: o.res,
    special: r.special,
    lane: r.lane,
    kind: r.kind,
    counter: !!o.counter,
    practice: !!G.practice,
  }); // うった けっか（はじめての れんしゅうが 数える）
}

// 飛びこむ：ボールの方へすべりこみ、起き上がるまで動けない
function startDive(a, tp) {
  const dx = tp.x - a.pos.x,
    dz = tp.z - a.pos.z,
    L = Math.hypot(dx, dz) || 1;
  a.vel.set((dx / L) * PL.diveSpeed, 0, (dz / L) * PL.diveSpeed);
  a.recover = (a === me ? PL.diveRecover : CP.diveRecover) * a.mod.recover;
  a.dive = { t: 0, side: Math.sign(dx) || 1 };
  a.char.act('dive', { side: (Math.sign(dx) || 1) * (a === me ? 1 : -1), dur: a.recover }); // キャラから見た左右。dur：起き上がって動けるようになるまで
  footBurst(a, CONFIG.gear.stepFx.dive); // ギアの くつ：とびこむ ときに つぶ（G-3）
  sfx.dive(a.pos);
  sfx.gasp(0.5);
}

// ミラクルカウンター：止まる → スロー・ボールに 寄る カメラ・「ミラクル カウンター！」・★+2（ジャストの ★+1 に くわえて）
//   sk：返した CPU の ひっさつ。できごと係に 'miracle' を 出す
//   ちがう キャラ どうしなら 合体ワザ（js/combos.js）：名前・2人の 色の 帯と 光の つぶ・2人の ひっさつの 音。はじめての ワザは「はっけん！」と 保存
//   れんしゅう（はじめての れんしゅうの 7 も）は ふつうの ミラクルカウンター
function miracleCounter(sk) {
  const M = CONFIG.miracle,
    col = new THREE.Color(M.color);
  const cb = G.practice ? null : comboOf(me.info.from || me.key, cpu.key),
    mine = specOf(me),
    theirs = sk || specOf(cpu);
  G.counter = true; // スワイプの 向きが まだでも（あとで 打ち直す）、すぐ 光の つぶを 出す
  // 帯と 玉の 軌跡：ミラクルは 水色・合体ワザは 2人の 色（CPU が 返すか、ポイントが おわると もどる）
  fx.setSpecial(
    onCourt(
      cb
        ? { kind: 'combo', trail: 'combo', color: mine.color, color2: theirs.color, stripe: CONFIG.combo.stripe }
        : { kind: 'miracle', trail: 'plain', color: col.getHex() },
    ),
  );
  addCharge(M.stars);
  updateHud();
  meetNote('miracle');
  hintDone('miracle');
  slowmo(FX.hitstopScale, M.stop, [M.slowScale, M.slow]);
  G.ccam = { t: 0 };
  const found = cb ? findCombo(cb) : false;
  if (cb) {
    showMsg(
      `${cb.name}！`,
      'miracle combo',
      `合体ワザ　★+${M.stars}`,
      { '--ca': cssOf(mine.color), '--cb': cssOf(theirs.color) },
      'wave rainbow',
    );
    showCombo(found ? `発見！ ${comboCount(record.combos)}/${COMBO_TOTAL}` : 'ひっさつを ジャストで 返した！', 'just');
  } else {
    showMsg('ミラクル カウンター！', 'miracle', `★+${M.stars}`, null, 'wave rainbow');
    showCombo('ひっさつを ジャストで 返した！', 'just');
  }
  sfx.miracle();
  if (cb) comboSfx(theirs.kind, mine.kind);
  sfx.voice(me.info.voice, me.cv, me.pos);
  sfx.crowd(1.4);
  fx.flash(cb ? cssOf(mine.color) : M.color);
  fx.ring(ball.p, cb ? mine.color : col.getHex(), 1.6);
  if (cb) fx.ring(ball.p, theirs.color, 1.25);
  fx.burst(ball.p, cb ? CONFIG.combo.burst : 40, 0.9, cb ? [mine.color, theirs.color, 0xffffff] : undefined);
  fx.specialHit(ball.p);
  post.pulse(FX.bloomSpecial, 0.9);
  fx.shake(0.18);
  fx.kick();
  if (G.ms && !G.practice) G.ms.miracles++;
  if (G.pt) {
    G.pt.miracle = true;
    if (cb) G.pt.combo = cb.name;
  }
  if (found)
    firstHint('combo', '合体ワザを 発見{ロボ}！ ずかんの「合体ワザ」で 見られる{ロボね}！', { delay: 1.2, once: true });
  bus.emit('miracle', { sk, pos: ball.p.clone(), combo: cb, found });
}
// 合体ワザの 音：あいての ひっさつの 音 → すこし あとに 自分の ひっさつの 音
function comboSfx(a, b) {
  const S = CONFIG.combo.spx;
  if (S[a]) sfx.spx(S[a], 0.8);
  if (S[b] && S[b] !== S[a]) setTimeout(() => sfx.spx(S[b], 0.8), CONFIG.combo.gap * 1000);
}
// はじめての 合体ワザなら 保存して true（record.combos・この しあいの G.ms.found）
function findCombo(cb) {
  if (!Array.isArray(record.combos)) record.combos = [];
  if (record.combos.includes(cb.key)) return false;
  record.combos.push(cb.key);
  saveRecord();
  G.ms?.found.push(cb);
  return true;
}

function tryPlayerHit(dt) {
  if (G.prov && G.clock - G.prov.at >= REAIM) {
    // 向きが決まらないまま時間がたった → まん中に打ったことにする
    finishShot({ ...G.prov.o, lane: 0, aim: 0 }, G.prov.r);
    G.prov = null;
  }
  const p = me.pending;
  if (!p) return;
  p.window -= dt;
  const d = Math.hypot(ball.p.x - me.pos.x, ball.p.z - me.pos.z);
  const lastD = p.lastD ?? Infinity;
  p.lastD = d;
  const ok = hittable();
  const smash = ball.p.y > SH.smashHeight; // 高い球は自動でスマッシュ
  // もっと高い球はジャンプしてスマッシュ。強いショットで高めの球はジャンプショット
  const jump = ball.p.y > SH.jumpHeight || (!smash && p.power >= 0.75 && ball.p.y > SH.jumpShotHeight);
  // 届く範囲なら打つ。届かなくても、遠ざかっていく球には飛びこんで打つ
  const reach = PL.reach * me.mod.reach * CONFIG.physics.reachK; // reachK：イベント球の でかボール
  const dive = ok && d >= reach && d < reach + PL.diveReach + me.mod.dive + me.mod.diveR && d > lastD;
  if (ok && (d < reach || dive)) {
    me.pending = null;
    const chance = G.chance;
    // タイミングは「押した（指がふれた）瞬間」と「ポン」のずれで判定する
    let res,
      q,
      good = false;
    if (dive) {
      res = 'far';
      q = 0.35;
    } else if (G.justAt !== null) {
      const off = p.pressAt - G.justAt,
        jw = justWinNow();
      good = Math.abs(off) <= jw;
      res = Math.abs(off) <= jw ? 'just' : off < 0 ? 'early' : 'late';
      q = clamp(1 - Math.max(0, Math.abs(off) - jw) / 0.3, 0.2, 1);
    } else {
      res = judge(ball.p, ball.v, d);
      q = clamp(1 - Math.max(0, Math.abs(d - PL.sweetSpot) - PL.justTol) / 0.8, 0.2, 1);
    }
    if (res === 'near') q = Math.min(q, 0.45);
    const backSpecial = G.special && G.specialBy === 'cpu'; // CPU の必殺ショットを返した
    const miracle = backSpecial && res === 'just' && (!G.practice || tutorial.allow('miracle')); // ミラクルカウンター：ひっさつを「ポン」で 返した（はじめての れんしゅう 7 も）
    const csk = backSpecial ? G.sk : null;
    if (backSpecial) {
      G.special = false;
      G.specialBy = null;
      fx.setSpecial(false);
    }
    const struck = spx.struck(); // 飛んでいた ひっさつは おわり。「おもい」を返すと はじかれる（ミラクルカウンターなら はじかれない）
    const heavy = miracle ? null : struck;
    if (heavy) knockBack(me, heavy.push);
    G.hitter = 'me';
    me.lastHitZ = me.pos.z;
    me.home = null;
    G.bounces = 0;
    const inSpeed = ball.v.length(); // 来た球の 速さ（打つ音・はやい球の ミス）
    sfx.hit(p.power, { pos: ball.p, kind: p.kind, hard: smash || jump, smash, speed: inSpeed });
    sfx.swing(p.power, me.pos);
    if (HF_ON)
      hitFeel(feelTier({ res, power: p.power, smash, jump, kind: p.kind, dive }), me, ball.p, { stop: !miracle }); // 打った しゅんかんに（ひっさつは あとで 上のせ）
    if (me.gRd?.spark) fx.burst(ball.p, CONFIG.gear.sparkN, 0.35, [me.gRd.spark, 0xffffff]); // ギアの ラケット：打った ときの つぶ
    if (dive) {
      startDive(me, ball.p);
      if (G.pt) G.pt.dive = true;
    } else if (smash) {
      me.char.act('smash');
      me.char.hit(ball.p);
      if (jump) me.char.jump();
    } else {
      if (me.char.actName() === 'smash') me.char.act(isFore(me, ball.p.x) ? 'fore' : 'back'); // 高いと思って構えたが、ふつうの高さだった
      me.char.hit(ball.p);
      if (jump) me.char.jump(0.4);
    }
    snapBall(me);
    const o = {
      lane: p.lane,
      aim: p.aim,
      power: p.power,
      kind: p.kind,
      res,
      q,
      elapsed: 0,
      allowSpecial: !dive && (!G.practice || tutorial.allow('special')) && !miracle,
      good,
      chance,
      dive,
      smash: smash && !miracle,
      jump: jump && !miracle,
      heavy,
      counter: miracle,
      inSpeed,
      hitY: ball.p.y,
    };
    if (p.lane === null) {
      // スワイプの向きがまだ決まっていない：いったんまっすぐ打ち出し、決まったら打ち直す（ミスは 打ち直す ときに きめる）
      const r = shootTo({ ...o, lane: 0, aim: 0, kind: 'spin', res: 'just', allowSpecial: false, noMiss: true });
      G.special = false;
      G.prov = { o, r, at: G.clock, hitY: ball.p.y };
    } else {
      finishShot(o, shootTo(o));
    }
    onBallStruck();
    if (miracle) miracleCounter(csk);
    else if (backSpecial) {
      showCombo(heavy ? '重い！ はじかれた' : 'ひっさつを 返した！', heavy ? 'miss' : 'just');
      sfx.crowd(1.1);
    }
  } else if (p.window <= 0) {
    me.pending = null;
  }
}

// ---------- CPUのショット ----------
function tryCpuHit() {
  if (!G.live || G.hitter !== 'me' || ball.netHit || G.serveFlight || ball.p.z > 0) return;
  if (G.practice?.kind === 'target' || G.practice?.kind === 'tut') return; // マトあて・はじめての れんしゅう：ロボマルは 打ちかえさない
  if (G.bossCrit) return; // ⑤ ボス HP バトル：マトに あたって のけぞっている
  const coop = G.practice?.kind === 'rally'; // 100かいラリー：あなたの近くへ やさしく かえす
  const atNet = cpu.pos.z > -7;
  // ふつうはバウンドしてから。ネットに出ているときはボレーもする
  const volley = G.bounces === 0 && atNet && ball.p.z < -0.5;
  if (G.bounces !== 1 && !volley) return;
  const d = Math.hypot(ball.p.x - cpu.pos.x, ball.p.z - cpu.pos.z);
  const lastD = cpu.lastD;
  cpu.lastD = d;
  if (ball.p.y > SH.reachHigh - 0.4 || cpu.recover > 0) return;
  const cSmash = ball.p.y > SH.smashHeight;
  // ちょうどいい距離まで引きつけて打つ。そこまで来ずに離れていく球は、届けば打つ（くずされた）／届かなければ飛びこむ
  const leaving = d > lastD;
  const dying = G.bounces === 1 && ball.v.y < 0 && ball.p.y < 0.45; // もうすぐ2回目のバウンド
  const rk = CONFIG.physics.reachK,
    cReach = CP.reach * cpu.mod.reach * rk,
    cSweet = CP.sweet * cpu.mod.reach * rk;
  const dive = (leaving || dying) && d >= cReach && d < cReach + CP.dive + cpu.mod.dive + cpu.mod.diveR;
  if (!(d <= cSweet || ((leaving || dying) && d < cReach) || dive)) return;
  if (G.special) {
    // 必殺ショットは、ときどきしか返せない（返せないときも飛びつきはする）
    if (G.specialRoll === undefined) G.specialRoll = Math.random() < LV.returnRate;
    if (!G.specialRoll) {
      if (dive) startDive(cpu, ball.p);
      return;
    }
    G.special = false;
    fx.setSpecial(false);
    showTip('返された！', 'miss');
  } else if (G.counter) {
    // ミラクルカウンターの 球：ひっさつより 少し 返しやすい（config.js の miracle.returnAdd）
    if (G.specialRoll === undefined)
      G.specialRoll = Math.random() < Math.min(0.9, LV.returnRate + CONFIG.miracle.returnAdd);
    if (!G.specialRoll) {
      if (dive) startDive(cpu, ball.p);
      return;
    }
    G.counter = false;
    fx.setSpecial(false);
  }
  const heavy = spx.struck(); // 飛んでいた ひっさつは おわり。「おもい」を返すと はじかれて よわい球に
  if (heavy) knockBack(cpu, heavy.push);
  const stretch =
    dive || G.specialRoll
      ? 1
      : clamp((d - cSweet) / (cReach - cSweet), 0, 1) + clamp(cpu.vel.length() / CP.speed - 0.6, 0, 0.4);
  // 一流の考え方：ラリーはクロス（ななめ）が基本、向きを変えるのは余裕があるとき、みじかい球は攻める、
  // ドロップは「相手が深く・自分がコートの中」、ロブは「相手がネットにとても近い」か「自分がピンチ」
  const TC = CONFIG.tactics;
  const meNet = me.pos.z < TC.netZ + 0.5,
    meClose = me.pos.z < TC.closeNetZ,
    meDeep = me.pos.z > TC.deepZ;
  const cross = cpu.pos.x > 0.6 ? -1 : cpu.pos.x < -0.6 ? 1 : me.pos.x > 0 ? -1 : 1; // クロスの向き（自分と反対側）
  const open = me.pos.x > 0 ? -1 : 1; // 相手（あなた）のいない側
  const inside = cpu.pos.z > -(HALF_L - 1.2); // コートの中で打てる＝みじかい球
  const comfy = stretch < 0.3; // 余裕をもって打てる
  const A = CP.aggression * LV.aggression;
  let tx,
    tz,
    T,
    kind = 'spin',
    attack = false;
  // 必殺ショット：ゲージがたまっていて、くずされていないとき。あなたのいない側の深いところへ、速く
  const CS = CONFIG.cpuSpecial;
  // ⑤ ボス HP バトル：いかりゾーンに はねた 球は、かならず ひっさつで かえす（ジャストで かえせば ミラクルカウンター）
  const zoneFire = G.bossZone && !coop && !heavy && !cSmash && !G.specialRoll && !!cpu.info.special;
  G.bossZone = false;
  const fire =
    zoneFire ||
    (!coop &&
      !heavy &&
      G.cpuCharge >= cpuSpecialNeed() &&
      !cSmash &&
      !volley &&
      !G.specialRoll &&
      stretch < CS.maxStretch &&
      G.rally >= 2);
  const csk = fire ? specOf(cpu) : null;
  if (coop) {
    const R = CONFIG.practice.rally;
    tx = clamp(me.pos.x * R.follow + rand(-R.spread, R.spread), -(HALF_W - 0.8), HALF_W - 0.8);
    tz = rand(...R.z);
    T = rand(...R.time);
  } else if (heavy) {
    // あなたの「おもい」ひっさつを返した：はじかれて、みじかく ふわっとした球（あなたの チャンス）
    tx = rand(-heavy.side, heavy.side);
    tz = rand(...heavy.depth);
    T = heavy.time / cpu.mod.shotT;
    kind = 'spin';
  } else if (fire) {
    // 型ごとの速さは cpuTime（子どもが返せるよう 1 に近く）。返せるかは、どの型でも同じくらい
    tx = open * rand(...CS.side);
    tz = rand(...CS.depth);
    T = (CS.time * csk.cpuTime * LV.shotTime * (cpu.gR.specialT || 1)) / cpu.mod.shotT;
    kind = csk.phys;
    attack = true; // ギアの ラケット（ドラゴン）：ひっさつが 速い
  } else if (cSmash) {
    tx = open * rand(1.5, 3.4);
    tz = rand(8.5, 10.5);
    T = 0.72;
    kind = 'flat'; // スマッシュ
  } else if (stretch > 0.6) {
    // ピンチ：むりに向きを変えず、高く深く。相手がネットなら、高いロブで立て直す
    if (meNet || Math.random() < 0.3) {
      tx = rand(-2, 2);
      tz = rand(9, 10.8);
      T = rand(2.1, 2.5);
      kind = 'lob';
    } else {
      tx = cross * rand(0.8, 2.4);
      tz = rand(8.5, 10.3);
      T = CP.maxTime + 0.25;
      kind = Math.random() < 0.6 ? 'slice' : 'spin';
    }
  } else if (volley) {
    tx = open * rand(1.5, 3.4);
    tz = rand(5, 9);
    T = rand(0.8, 1.0);
    kind = 'flat'; // ボレー：相手のいない側へ
  } else if (meNet) {
    // 相手がネット：とても近ければ攻めのロブ、そうでなければ相手のいない側へ低く速く（パッシング）
    if (meClose && Math.random() < 0.5) {
      tx = rand(-2, 2);
      tz = rand(9.5, 11);
      T = rand(1.8, 2.1);
      kind = 'lob';
    } else {
      tx = open * rand(2.4, 3.6);
      tz = rand(6, 9.5);
      T = rand(CP.minTime * 0.85, CP.minTime);
      kind = Math.random() < 0.5 ? 'flat' : 'spin';
      attack = true;
    }
  } else if (inside && comfy) {
    // みじかい球：前に入って攻める。相手が深く下がっていれば、ときどきサイドへドロップ
    if (meDeep && Math.random() < 0.35 * LV.aggression) {
      tx = open * rand(1.6, 3.0);
      tz = rand(1.6, 2.6);
      T = rand(1.0, 1.2);
      kind = 'drop';
    } else {
      tx = open * rand(2.2, 3.6);
      tz = rand(8, 10.5);
      T = rand(CP.minTime * 0.9, CP.minTime + 0.1);
      kind = Math.random() < 0.55 ? 'flat' : 'spin';
      attack = true;
    }
  } else if (comfy && Math.abs(me.pos.x) > 2.2 && Math.random() < A) {
    // ふつうのラリーでも、余裕があって相手が外に出ていたら、空いた方へ（向きを変える）
    tx = open * rand(2.2, 3.6);
    tz = rand(8.5, 10.5);
    T = rand(CP.minTime, (CP.minTime + CP.maxTime) / 2);
    kind = Math.random() < 0.5 ? 'flat' : 'spin';
    attack = true;
  } else {
    // ふつうのラリー：クロスに深く。余裕があるときだけ、ときどきストレートへ
    const line = comfy && Math.random() < 0.18 * LV.aggression;
    tx = (line ? -cross : cross) * rand(1.0, 3.0);
    tz = rand(8.3, 10.5);
    T = rand((CP.minTime + CP.maxTime) / 2, CP.maxTime);
    if (Math.random() < CP.sliceRate) {
      kind = 'slice';
      T += 0.15;
    }
  }
  // ギアの ラケット（G-2b・自分と 同じ 効き目）：強打・スマッシュ・ボレー（hardT）・うちゅうで ふみこむ（コスモブーツ spaceT）の 速さ・ロブ・ドロップの ずれ（softErr）
  //   CPU は ジャストが ないので、ジャストの 効き目（rhythm・justAdd・miracleWin・hardWin）は 効かない
  const cR = cpu.gR,
    cHard = !coop && !fire && !heavy && (cSmash || volley || attack);
  if (cR.hardT && cHard) T *= cR.hardT;
  if (cpu.gS.spaceT && !coop && !fire && !heavy && kind !== 'lob' && kind !== 'drop' && stage.state.court === 'space')
    T *= cpu.gS.spaceT;
  T *= cpu.mod.shotT * timeK();
  windTo(me);
  const err = coop
    ? CONFIG.practice.rally.err
    : CP.error *
      cpu.mod.cpuErr *
      (0.5 + stretch * CP.stretchError) *
      (volley ? 0.8 : 1) *
      (fire ? 0.4 : 1) * // 必殺ショットはぶれにくい
      (cR.softErr && (kind === 'lob' || kind === 'drop') ? cR.softErr : 1);
  let cx = tx + gauss() * err,
    cz = tz + gauss() * err;
  const inSpeed = ball.v.length(); // 来た球の速さ（打つ音の高さ・大きさ・はやい球の ミス）
  // CPU の ミス（ネット・アウト）：くずされた・はやい球・さげられた・せめた・ラリーが ながい・とびこみ・ひっさつを かえした（js/miss.js）
  //   つよさ・テクニックで かわる（cpu.mod.cpuErr）。ひっさつ・れんしゅうの ラリー・「おもい」で はじかれた 球は ミスしない
  const cm =
    coop || fire || heavy
      ? null
      : rollMiss(
          rateCpu({
            stretch,
            inSpeed,
            deep: (-cpu.pos.z - (HALF_L - 0.5)) / 2,
            attack,
            rally: G.rally,
            dive,
            special: !!G.specialRoll,
            err: cpu.mod.cpuErr * (LV.miss ?? 1),
          }),
          kind,
          ball.p.y,
        );
  let netD = null;
  if (cm) {
    const a = missAim(cm.type, cx, cz, 1);
    cx = a.tx;
    if (cm.type === 'net') netD = a.depth;
    else cz = a.tz;
  }
  G.cpuMiss = cm?.cause ?? null;
  const sv = fire
    ? spx.launch(csk, { from: ball.p, tx: cx, tz: cz, T, side: 1, recv: me.pos, cpu: true })
    : netD !== null
      ? solveNetShot(ball.p, cx, 1, kind, netD)
      : solveShot(ball.p, cx, cz, T, kind, curveSide(ball.p, cx, cz, curveOf(cpu, kind)));
  ball.v.copy(sv);
  ball.w.copy(sv.w);
  ball.kind = kind;
  ball.bounceK = fire ? sv.bounceK : null;
  ball.ghost = fire && !!sv.ghost;
  ball.hold = 0;
  G.hitter = 'cpu';
  G.bounces = 0;
  G.cpuStretch = stretch;
  G.inHard = cSmash || (attack && !fire && kind === 'flat'); // 強打・スマッシュ（ギアの アイスクリスタル）
  if (fire) {
    cpuSpecialFx(csk);
    // コーチ ON：試合で 1回めの ひっさつは、ロボマルが「ジャストで かえすと ミラクル カウンターだロボ！」（知らないと 気づけないので）
    //   ゲームの 文字では「ポン」と 言わない（音と 輪で 合わせられる。ことばは 見える物：輪・トスの いちばん上・ジャスト）
    //   まん中の 小さい 文字は、いつも 型の ヒント
    //   コーチ OFF でも、その 端末で はじめての ときは 1回だけ（はじめての ひとこと）
    if (!G.cpuSpecials) {
      if (G.coach) coachSay('ジャストで 返すと ミラクル カウンターだ{ロボ}！', 'surprised', 0, 'just');
      else
        firstHint('miracle', 'ジャストで 返すと ミラクル カウンターだ{ロボ}！', { mood: 'surprised', voice: 'just' });
    }
    G.cpuSpecials = (G.cpuSpecials || 0) + 1;
    showMsg(`${cpu.name}の ${csk.name}！`, 'bad', csk.hint || '返せるかな？', null, KT[csk.kind]);
  } else if (comfy && !G.specialRoll && !coop) {
    // 余裕をもって打てたら、ゲージがたまる。たまったら知らせる
    G.cpuCharge = Math.min(cpuSpecialNeed(), (G.cpuCharge || 0) + (G.hap === 'gold' ? HC.gold.cpu : 1)); // ゴールデンタイム：CPU も はやく たまる
    if (G.cpuCharge >= cpuSpecialNeed() && !G.cpuWarned) {
      G.cpuWarned = true;
      sfx.charge();
      coachSay(`${cpu.name}の ひっさつ ★が たまった{ロボ}！`, 'surprised', 0, 'careful');
    }
  }
  if (cSmash) {
    cpu.char.act('smash');
    if (ball.p.y > SH.jumpHeight) cpu.char.jump();
  } else if (!cpu.swung || cpu.char.actName() === 'smash')
    cpu.char.act(isFore(cpu, ball.p.x) ? 'fore' : 'back', { volley });
  cpu.char.hit(ball.p);
  snapBall(cpu);
  if (cpu.gRd?.spark) fx.burst(ball.p, CONFIG.gear.sparkN, 0.35, [cpu.gRd.spark, 0xffffff]); // CPU の ギアの ラケット：打った ときの つぶ
  sfx.hit(kind === 'flat' ? 0.85 : kind === 'lob' || kind === 'drop' ? 0.35 : 0.6, {
    pos: ball.p,
    kind,
    hard: cSmash,
    smash: cSmash,
    speed: inSpeed,
  });
  if (HF_ON) {
    if (!G.special || G.specialBy !== 'cpu')
      hitFeel(feelTier({ smash: cSmash, power: kind === 'lob' || kind === 'drop' ? 0.3 : 0.6, kind }), cpu);
    if (cSmash) sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
  } else {
    G.squash = G.squashT = 0.12;
    G.squashK = 1;
    if (cSmash) {
      sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
      slowmo(FX.hitstopScale, FX.hitstop);
    }
  }
  // 次に待つ位置：短い球を打ったらネットに出ることがある。深く下げられたら、しばらく後ろ
  const hz = cpu.pos.z;
  if (coop)
    cpu.target.set(ball.p.x * 0.25, 0, -CP.homeZ); // ラリーは うしろで まつ
  else if (
    atNet ||
    (hz > -9 && Math.random() < CP.netRush) ||
    (attack && Math.random() < (inside ? 0.6 : CP.approachRate))
  )
    cpu.target.set(ball.p.x * 0.3, 0, -3.8); // 攻めたら（とくにコートの中から）ネットに出る
  else if (hz < -(SP.deepZ + 0.2)) cpu.target.set(ball.p.x * 0.25, 0, hz);
  else cpu.target.set(ball.p.x * 0.25, 0, -CP.homeZ);
  if (dive) startDive(cpu, ball.p);
  onBallStruck();
}

// CPU の必殺ショット：金色の帯・光・スロー（自分の必殺ショットと同じ演出。光の色は CPU の紫）。はじめての れんしゅうの ゆっくり ひっさつも
function cpuSpecialFx(csk) {
  G.cpuCharge = 0;
  G.cpuWarned = false;
  G.special = true;
  G.specialBy = 'cpu';
  sfx.special();
  sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
  G.sk = csk;
  fx.setSpecial(onCourt(csk));
  fx.specialHit(ball.p);
  post.pulse(FX.bloomSpecial, 0.9);
  fx.flash(cssOf(csk.color));
  fx.shake(Math.min(0.25, csk.shake));
  if (HF_ON) hitFeel('special', cpu, ball.p); // VS-4a
  fx.kick(FX.specialKick, FX.specialKickTime, HF_ON ? HF.tiers.special.roll * HF.cpuK : 0);
  if (SPS_ON)
    spUpStart(cpu, csk); // VS-4b：CPU も 短く アップ（何が 来るか 見える）
  else slowmo(FX.hitstopScale, FX.specialStop, [SP.slowmo, SP.slowmoTime]);
}
// CPU の必殺ショットに要るゲージの数（キャラのテクニック・CPU のつよさで変わる）
// CPU の ひっさつに いる ★：テクニック 5 でも へらさない（12/14：CPU の リン・ミオが 強すぎた。自分で 使う ときは ★2つで いっぱいの まま）
function cpuSpecialNeed() {
  return clamp(
    CONFIG.cpuSpecial.need +
      Math.max(0, cpu.mod.charge - 3) +
      (LV.specialNeed || 0) +
      (CONFIG.variants[cpu.variant]?.specialNeed || 0) +
      (CONFIG.variants[me.variant]?.me?.cpuNeed || 0),
    2,
    9,
  ); // 自分が ダークに へんしん：相手の ★が たまりにくい
}

// チャンス：{ type: 'lane'（空いたレーン）| 'lob'（相手がネット）| 'drop'（相手が後ろ）, lane, power（ひっさつゲージ満タン） }
// why：'open'（振って空いた）／'attack'（みじかい球を攻める）／'pass'（ネットの相手を抜く）
//      'offense'・'defense'（ロブ：攻め・立て直し）／'drop'（深い相手に、コートの中から）／'pinch'（ピンチ：高く深くクロスへ）
// 優先順：ピンチ → 相手がネット → みじかい球 → 振って空いた。ふつうのラリーはクロスが基本なので、チャンスは出さない
function computeChance() {
  if (G.practice) return tutChance(); // れんしゅうでは「チャンス！」を出さない（ラリーを つづける・マトを ねらう）。はじめての れんしゅう 5 だけ ひっさつチャンス
  if (!(G.live && G.hitter === 'cpu' && !G.serveFlight && G.rally >= 2 && ball.p.z > 0)) return null;
  const TC = CONFIG.tactics;
  const pr = predict(ball, 1);
  if (!pr) return null;
  let best = 0,
    gap = -1; // 相手からいちばん遠いレーン
  for (const l of [-1, 0, 1]) {
    const g = Math.abs(l * LANE_X - cpu.pos.x);
    if (g > gap) {
      gap = g;
      best = l;
    }
  }
  const power = G.charge >= me.mod.charge;
  const sp = interceptSpot(me, 1, PL.speed * me.mod.speed, 0, PL.sweetSpot);
  const pinch = !!sp && Math.hypot(sp.x - me.pos.x, sp.z - me.pos.z) > TC.pinchDist;
  const oppZ = Math.max(cpu.pos.z, cpu.target.z); // ネットに向かって走っているときは、行き先で考える
  const atNet = oppZ > -TC.netZ,
    closeNet = oppZ > -TC.closeNetZ;
  if (pinch) return atNet ? { type: 'lob', why: 'defense', lane: 0 } : { type: 'pinch', lane: 0 };
  if (atNet)
    return closeNet ? { type: 'lob', why: 'offense', lane: 0 } : { type: 'lane', why: 'pass', lane: best, power };
  if (pr.bounce.z < TC.shortBounce) {
    if (cpu.pos.z < -TC.deepZ && cpu.recover <= 0) return { type: 'drop', why: 'drop', lane: 0 };
    return { type: 'lane', why: 'attack', lane: best, power };
  }
  // 「振った」：直前の2球が別のレーンで、最後が左右のどちらか
  const h = G.myLanes;
  const swung = h.length >= 2 && h[0] !== h[1] && Math.abs(h[1]) === 1;
  if ((swung && gap >= SP.gap) || G.cpuStretch > SP.weakStretch)
    return { type: 'lane', why: 'open', lane: best, power };
  return null;
}

// はじめての れんしゅう 5：★が いっぱいなら、ロボマルから 遠い がわの レーンが 金色（ラリーの 数・ふった かは 見ない）
function tutChance() {
  if (
    !tutorial.allow('special') ||
    G.charge < me.mod.charge ||
    !(G.live && G.hitter === 'cpu' && !G.serveFlight && ball.p.z > 0)
  )
    return null;
  return { type: 'lane', why: 'open', lane: cpu.pos.x > 0 ? -1 : 1, power: true };
}
// ボールが z の位置を通るときの x と高さ（ネットでボレーを待つため）
const simC = createBallState();
// これからボールが通る道すじ（2回目のバウンド・ネット・コートの外まで）：[x,y,z, ...]
const simP = createBallState(),
  evP = [];
// 2回目のバウンドまで。高いロブは2回目まで4秒以上かかるので、8秒まで見る。奥・手前は観客席の前の壁まで
const PATH_END_Z = HALF_L + CONFIG.court.backRoom + 2.6; // 観客席の前（js/stadium.js と同じ）
function predictPath() {
  copyBall(simP, ball);
  simP.netHit = ball.netHit;
  const out = [ball.p.x, ball.p.y, ball.p.z];
  let bounces = 0;
  for (let i = 1, end = 60 * 8 * timeK(); i < end; i++) {
    evP.length = 0;
    stepBall(simP, 1 / 60, evP);
    for (const e of evP) if (e.type === 'bounce') bounces++;
    if (i % 2 === 0 || evP.length) out.push(simP.p.x, simP.p.y, simP.p.z);
    if (bounces >= 2 || simP.netHit || Math.abs(simP.p.z) > PATH_END_Z) break;
  }
  return out;
}

// 2バウンドする前に打てる場所：バウンドしたあと、打てる高さ（0.22 m〜）で、走って間に合う点。
// 打ちごろ（0.45〜1.5m：落ちてくるところ優先、深すぎる所は減点）に間に合えばそこ、だめなら間に合ういちばん早い点、
// それもなければ2回目のバウンド直前（飛びこみ）。side：1＝手前（自分）、-1＝向こう（CPU）
// 返り値 { x, z }：立つ場所（ボールの通り道から offset だけ横）
const simI = createBallState(),
  evI = [];
function interceptSpot(a, side, speed, delay, offset, src = ball) {
  copyBall(simI, src);
  simI.netHit = src.netHit;
  let bounced = G.bounces > 0 && src.p.z * side > 0;
  let reach = null,
    last = null,
    best = null,
    bestScore = Infinity;
  for (let t = 1 / 60, end = 4 * timeK(); t < end; t += 1 / 60) {
    evI.length = 0;
    stepBall(simI, 1 / 60, evI);
    if (simI.netHit) return null;
    let second = false;
    for (const e of evI)
      if (e.type === 'bounce' && e.z * side > 0) {
        if (bounced) second = true;
        bounced = true;
      }
    if (second) break;
    if (!bounced || simI.p.z * side < 0.3) continue;
    const y = simI.p.y;
    if (y < 0.22 || y > SH.reachHigh - 0.5) continue;
    const dir = Math.sign(simI.p.x - a.pos.x) || 1;
    const spot = { x: simI.p.x - dir * offset, z: simI.p.z, t };
    last = spot;
    if (Math.hypot(spot.x - a.pos.x, spot.z - a.pos.z) / speed + delay <= t) {
      reach = reach || spot;
      // 打ちごろ（高さ 0.45〜1.5m）の中から点数でえらぶ：落ちてくるところがいちばん。上がりぎわは少し減点。
      // ベースラインの 1.5m よりうしろは、下がるほど減点（深く高い球は、下がらずライジングでとらえる）
      if (y >= 0.45 && y <= 1.5) {
        const score = (simI.v.y < 0.8 ? 0 : 0.6) + Math.max(0, Math.abs(simI.p.z) - (HALF_L + 1.5)) * 0.5;
        if (score < bestScore - 1e-6) {
          bestScore = score;
          best = spot;
        }
      }
    }
  }
  return best || reach || last;
}

function crossAt(z, src = ball) {
  copyBall(simC, src);
  simC.netHit = false;
  for (let t = 0, end = 3 * timeK(); t < end; t += 1 / 60) {
    stepBall(simC, 1 / 60, null);
    if (simC.netHit) return null;
    if (simC.p.z <= z) return { x: simC.p.x, y: simC.p.y };
  }
  return null;
}

// ---------- 動き ----------
function moveActor(a, wish, speed, accel, dt, zMin, zMax) {
  if (a.slowT > 0) {
    a.slowT -= dt;
    speed *= a.slowK;
  } // よろけている（ひっさつ「ジャイアントスマッシュ」）
  const wet = CONFIG.physics.grip < 1;
  if (a.gear) {
    // ギアの くつ（js/gears.js）：前・後ろ・コート・フィーバー・走りだし・止まり
    const gm = gearMove(a.gS, Math.sign(a.pos.z) || 1, wish, a.vel, {
      court: stage.state.court,
      fever: fever.level,
      wet,
    });
    speed *= gm.speed;
    accel *= gm.accel;
  }
  const dv = wish.clone().multiplyScalar(speed).sub(a.vel);
  if (!(wet && a.gS?.noSlip)) accel *= CONFIG.physics.grip; // あめ：走りだし・止まりが すべる（自分も CPU も。js/stages.js）。クレースパイクは すべらない
  if (dv.length() > accel * dt) dv.setLength(accel * dt);
  a.vel.add(dv);
  a.pos.addScaledVector(a.vel, dt);
  a.pos.x = clamp(a.pos.x, -HALF_W - 3, HALF_W + 3);
  a.pos.z = clamp(a.pos.z, zMin, zMax);
}

// はじかれる（ひっさつ「ファイアショット」を返した）：うしろへ よろけて、砂ぼこり
function knockBack(a, push) {
  a.vel.z += Math.sign(a.pos.z) * push * 7;
  fx.bounce(a.pos.x, a.pos.z, 8);
  fx.shake(0.12);
  sfx.spx('thud', 0.8);
}
// よろける（ひっさつ「ジャイアントスマッシュ」が はねた）：少しのあいだ 足が おそい
function stun(a, s) {
  a.slowT = s.t;
  a.slowK = s.k;
  if (a === me) showCombo('よろけた！', 'miss');
}

function toward(a, target, slow = 0.6) {
  const d = new THREE.Vector3(target.x - a.pos.x, 0, target.z - a.pos.z);
  const len = d.length();
  if (len < 0.05) return d.set(0, 0, 0);
  return d.multiplyScalar(Math.min(1, len / slow) / len);
}

// ロブ：バウンドする前にスマッシュできる高さまで落ちてくる場所（なければ null）
const simA = createBallState();
const evA = [];
function airSpot() {
  if (G.serveFlight) return null;
  copyBall(simA, ball);
  simA.netHit = false;
  for (let t = 0, end = 3 * timeK(); t < end; t += 1 / 60) {
    evA.length = 0;
    stepBall(simA, 1 / 60, evA);
    if (evA.length) return null;
    if (simA.v.y < 0 && simA.p.y < SH.reachHigh - 0.3 && simA.p.z > 1.5) {
      if (simA.p.y < SH.smashHeight) return null;
      const side = simA.p.x - me.pos.x >= 0 ? 1 : -1;
      return { x: simA.p.x - side * PL.sweetSpot * 0.6, z: simA.p.z + 0.2 };
    }
  }
  return null;
}

// ボールを打つのにちょうどいい立ち位置（ボールの横、ラケット1本分）
function standSpot(plan) {
  const h = plan.hit;
  const side = h.x - me.pos.x >= 0 ? 1 : -1;
  return { x: h.x - side * PL.sweetSpot, z: Math.max(h.z + 0.3, 1.5) };
}

// 打ったあとに戻る場所（リカバリー）
// ・左右：相手が打てる範囲のまん中＝ほぼコートのまん中（相手が打つ場所の側に少しだけ寄る）
// ・前後：ベースラインのすぐうしろ。ただしサービスラインより前（ネットの近く）で打ったときは、
//   下がるとちゅうで打たれてしまう（いちばん取りにくい場所に立つ）ので、ネットで構える
function recoverSpot() {
  const atNet = (me.lastHitZ ?? HALF_L) < SL + 0.5;
  const pr = G.serveFlight ? null : predict(ball, -1);
  const ox = pr ? pr.hit.x : cpu.pos.x;
  return { x: clamp(ox * 0.2, -0.9, 0.9), z: atNet ? 3.6 : HALF_L + 0.6 };
}

function updatePlayer(dt) {
  const m = input.read();
  const srvMe = G.match && currentServer(G.match) === 'me';
  if (G.phase === 'toss' && srvMe) {
    me.vel.set(0, 0, 0);
    return;
  }
  if (G.phase === 'serve' && srvMe) {
    // サーブ前は、ベースラインの後ろで左右だけ動ける
    const { sx } = serveSide();
    const x = me.pos.x + m.x * PL.speed * 0.6 * dt;
    me.pos.x = sx > 0 ? clamp(x, 0.2, HALF_W - 0.1) : clamp(x, -HALF_W + 0.1, -0.2);
    return;
  }
  if (me.recover > 0) {
    me.recover -= dt;
    moveActor(me, new THREE.Vector3(), PL.speed, PL.accel * 0.6, dt, 1.0, HALF_L + BACK);
    return;
  }
  if (G.live && G.hitter === 'cpu') {
    me.planTimer -= dt;
    if (me.planTimer <= 0) {
      me.plan = predict(ball, 1);
      me.planTimer = 0.15;
    }
  } else me.plan = null;
  let wish = new THREE.Vector3(m.x, 0, m.z);
  let speed = PL.speed * me.mod.speed;
  if (G.assist && wish.lengthSq() < 0.01 && me.plan) {
    const sp = interceptSpot(me, 1, speed * PL.assistSpeedRate, 0, PL.sweetSpot);
    wish = toward(
      me,
      (ball.kind === 'lob' && airSpot()) || (sp ? { x: sp.x, z: Math.max(sp.z, 1.5) } : standSpot(me.plan)),
    ); // ロブならスマッシュできる場所へ
    speed *= PL.assistSpeedRate;
  } else if (G.assist && wish.lengthSq() < 0.01 && G.live && G.hitter === 'me') {
    // 打ったら、次の球にそなえて戻る（リカバリー）
    me.homeTimer = (me.homeTimer ?? 0) - dt;
    if (me.homeTimer <= 0 || !me.home) {
      me.home = recoverSpot();
      me.homeTimer = 0.25;
    }
    wish = toward(me, me.home, 0.35);
    speed *= PL.assistSpeedRate;
  }
  moveActor(me, wish, speed, PL.accel, dt, 1.0, HALF_L + BACK);
}

function updateCpu(dt) {
  if (G.phase === 'serve' || G.phase === 'toss') return;
  if (G.practice?.kind === 'target' || G.practice?.kind === 'tut') {
    moveActor(cpu, toward(cpu, cpu.target), CP.speed * cpu.mod.speed, CP.accel, dt, -HALF_L - BACK, -1);
    return;
  } // マトあて：球出しの 場所に いる
  // ボールが近づいたらテイクバックを始める
  if (
    G.live &&
    G.hitter === 'me' &&
    !cpu.swung &&
    cpu.recover <= 0 &&
    ball.p.z < 0 &&
    Math.hypot(ball.p.x - cpu.pos.x, ball.p.z - cpu.pos.z) < 3.2
  ) {
    cpu.swung = true;
    const f = foreseeHit(cpu, 0.8); // 高い球なら、はじめからスマッシュの構え
    cpu.char.act(f && f.p.y > SH.smashHeight ? 'smash' : isFore(cpu, ball.p.x) ? 'fore' : 'back', {
      volley: G.bounces === 0,
    });
  }
  if (cpu.recover > 0) {
    cpu.recover -= dt;
    moveActor(cpu, new THREE.Vector3(), CP.speed * cpu.mod.speed, CP.accel * 0.6, dt, -HALF_L - BACK, -1);
    return;
  }
  if (G.live && G.hitter === 'me' && !ball.netHit) {
    if (cpu.react > 0) {
      cpu.react -= dt;
      moveActor(cpu, new THREE.Vector3(), CP.speed * cpu.mod.speed, CP.accel, dt, -HALF_L - BACK, -1);
      return;
    }
    cpu.planTimer -= dt;
    if (cpu.planTimer <= 0) {
      const cr = cpu.pos.z > -7 ? crossAt(cpu.pos.z, spx.planBall()) : null; // だます ひっさつは、ほんとうの道すじで考える（返せる確率を どの型でも同じに）
      if (cr && cr.y < SH.reachHigh - 0.4)
        cpu.target.set(cr.x + (cr.x > cpu.pos.x ? -0.6 : 0.6), 0, cpu.pos.z); // ネットでボレーを待つ
      else {
        const sp = interceptSpot(
          cpu,
          -1,
          CP.speed * cpu.mod.speed,
          Math.max(0, cpu.react),
          CP.sweet * 0.65,
          spx.planBall(),
        );
        if (sp) cpu.target.set(sp.x, 0, Math.min(sp.z, -1.5));
      }
      cpu.planTimer = 0.2;
    }
  }
  moveActor(cpu, toward(cpu, cpu.target), CP.speed * cpu.mod.speed, CP.accel, dt, -HALF_L - BACK, -1);
}

// lane：打つ方向に体を少しひねる（-1 左 / 0 まん中 / 1 右）
// ボールがラケットを持つ手の側（フォア）か。自分は奥（-Z）、CPU は手前を向いているので、右手の側が反対。左ききはさらに反対
function isFore(a, bx) {
  return (bx - a.pos.x) * (a === me ? 1 : -1) * (a.hand === 'L' ? -1 : 1) >= 0;
}

// テイクバックを始める（当たった瞬間に char.hit() で振りぬく）
function startSwing(a, forehand, lane) {
  const f = a === me && G.live ? foreseeHit(me, 0.8) : null; // 高い球なら、はじめからスマッシュの構え
  a.char.act(f && f.p.y > SH.smashHeight ? 'smash' : forehand ? 'fore' : 'back', {
    lane: lane || 0,
    volley: G.live && G.bounces === 0 && !G.serveFlight,
  });
}

// ---------- 先読み（見た目だけ）：スイングを、ボールに当たる瞬間に合わせる ----------
// 打つかどうか・ジャストの判定は今までどおり（tryPlayerHit・tryCpuHit）。ここは「あと何秒で・どこで当たりそうか」を
// キャラに知らせるだけ（js/avatar.js の expect。腕をそこへのばし、当たる瞬間に振りが「当たる姿勢」になる）
// ボールを 1/120秒ずつ進めて、打つ条件（届く距離・高さ・バウンド）になる時を探す
const predB = createBallState(),
  predEv = [];
function foreseeHit(a, horizon = 0.25) {
  const isMe = a === me;
  copyBall(predB, ball);
  let bounces = G.bounces;
  for (let i = 1, n = Math.round(horizon * 120); i <= n; i++) {
    predEv.length = 0;
    stepBall(predB, 1 / 120, predEv);
    for (const e of predEv) if (e.type === 'bounce') bounces++;
    if (predB.netHit || bounces > 1) return null;
    const t = i / 120,
      d = Math.hypot(predB.p.x - (a.pos.x + a.vel.x * t), predB.p.z - (a.pos.z + a.vel.z * t));
    const ok = isMe
      ? predB.p.z > 0.2 &&
        predB.p.y < SH.reachHigh &&
        d < PL.reach * me.mod.reach * CONFIG.physics.reachK &&
        !(G.serveFlight && bounces === 0)
      : predB.p.z < 0 &&
        predB.p.y <= SH.reachHigh - 0.4 &&
        d <= CP.sweet * cpu.mod.reach * CONFIG.physics.reachK &&
        (bounces === 1 || (bounces === 0 && cpu.pos.z > -7 && predB.p.z < -0.5));
    if (ok) return { t, p: predB.p };
  }
  return null;
}
function foresee() {
  if (!G.live || G.phase !== 'rally') return;
  if (me.pending && G.hitter === 'cpu') {
    const f = foreseeHit(me);
    if (f) me.char.expect(f.t, f.p);
  }
  if (cpu.swung && G.hitter === 'me' && cpu.recover <= 0) {
    const f = foreseeHit(cpu);
    if (f) cpu.char.expect(f.t, f.p);
  }
}

// 打った瞬間のボールの絵：ラケットの芯から飛び出すように見せる（計算のボールはそのまま。見た目だけ、snapTime 秒で本当の位置へ）
// 振りが当たる姿勢に追いつく前（サーブ・押したときもう届いていた球）は、打った場所で待たせる
const snap = { a: null, p0: new THREE.Vector3(), anchor: new THREE.Vector3(), t: 0, t0: -1, u0: 0 };
const drawBall = new THREE.Vector3();
function snapBall(a) {
  snap.a = a;
  snap.p0.copy(ball.p);
  snap.t = 0;
  snap.t0 = -1;
  snap.u0 = 0;
}
function ballDrawPos(gdt) {
  drawBall.copy(ball.p);
  const a = snap.a;
  if (!a || G.phase === 'replay' || G.phase === 'serve') {
    snap.a = null;
    return drawBall;
  }
  if (snap.t0 < 0) {
    const until = a.char.contactIn();
    if (until != null && until > 0.001 && snap.t < 0.2) {
      // 当たるまで待つあいだ（サーブ・スマッシュは数コマ）：ボールの絵を、ラケットの芯のほうへ少しずつ寄せる
      // （サーブのトスは子どもの手が届く高さより上なので、当たる瞬間にパッと飛ばないように）
      snap.u0 = Math.max(snap.u0, until);
      snap.t += gdt;
      const k = 1 - until / snap.u0;
      return a.char
        .racketCenter(drawBall)
        .sub(snap.p0)
        .clampLength(0, CONFIG.anim.snapMax)
        .multiplyScalar(k)
        .add(snap.p0);
    }
    a.char.racketCenter(snap.anchor).sub(snap.p0).clampLength(0, CONFIG.anim.snapMax).add(snap.p0);
    snap.t0 = snap.t;
  }
  const u = (snap.t - snap.t0) / CONFIG.anim.snapTime;
  snap.t += gdt;
  if (u >= 1) {
    snap.a = null;
    return drawBall;
  }
  return drawBall.lerpVectors(snap.anchor, ball.p, u * u * (3 - 2 * u));
}

// ---------- ボール ----------
const events = [];
function updateBall(dt) {
  if (G.phase === 'serve') {
    holdBallInHand();
    return;
  }
  if (G.phase === 'feed') {
    holdFeedBall();
    return;
  }
  events.length = 0;
  if (spx.step(dt)) onReaim(); // ひっさつ：とちゅうで 向きを変える・止まる・消える
  stepBall(ball, dt, events);
  if (G.phase === 'toss') return;
  for (const e of events) {
    if (e.type === 'cord') {
      sfx.net(ball.p, true);
      if (HF_ON) world.net.hit(e.x, e.dir, 0, true); // 網が 少し ゆれる（VS-4a）
      if (G.live) sfx.gasp(0.8); // 白帯にかすった：どよめき
      if (G.serveFlight) G.cord = true;
    } else if (e.type === 'net') {
      sfx.net(ball.p);
      if (HF_ON) world.net.hit(e.x, e.dir, e.speed); // 網が ふくらんで ゆれる（VS-4a）
      if (!G.live) continue;
      if (G.serveFlight) fault('ネット！');
      else endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'ネット！');
    } else if (e.type === 'bounce') {
      if (Math.abs(ball.v.y) > 0.5 || e.vy > 0.8) {
        sfx.bounce(ball.p, e.vy ?? Math.abs(ball.v.y) * 1.4, G.hap === 'big' ? HC.big.sound : 1); // でかボール：ひくい「ぼよん」
        fx.bounce(e.x, e.z, e.vy ?? Math.abs(ball.v.y) * 1.4, ball.v); // 砂ぼこり
      }
      if (G.bounces === 0) {
        if (SPS_ON && spx.active() && G.live) spImpact(ball.p);
        const r = spx.bounce(ball.p, ball.v);
        if (r?.stun && G.live) stun(e.z > 0 ? me : cpu, r.stun);
      } // ひっさつの1回目のバウンド（型ごとの はじけ方）
      leaveMark(e.x, e.z);
      if (!G.live) continue;
      const rs = G.hitter === 'me' ? -1 : 1; // 受ける側のコート
      if (G.practice?.kind === 'target' && G.hitter === 'me' && G.bounces === 0) {
        practiceLand(e.x, e.z);
        continue;
      } // マトあて：はねた所で てん
      if (G.practice?.kind === 'tut' && G.hitter === 'me' && G.bounces === 0) {
        tutLand(e.x, e.z, G.serveFlight ? inServeBox(e.x, e.z, rs) : isIn(e.x, e.z, rs));
        continue;
      } // はじめての れんしゅう
      if (G.bounces === 0) {
        landMarker.visible = false;
        if (G.serveFlight) {
          const inBox = inServeBox(e.x, e.z, rs);
          if (!inBox) fault('フォルト');
          else if (G.cord) letServe();
          else {
            G.serveFlight = false;
            G.bounces = 1;
            bossLand(e.x, e.z);
          }
        } else if (!isIn(e.x, e.z, rs)) {
          sfx.call('Out!');
          if (Math.max(Math.abs(e.x) - HALF_W, Math.abs(e.z) - HALF_L) < 0.3) sfx.ooh(); // ぎりぎりのアウト
          endPoint(G.hitter === 'me' ? 'cpu' : 'me', 'アウト！');
        } else {
          G.bounces = 1;
          bossLand(e.x, e.z);
        }
      } else if (G.rally === 1) {
        endPoint(G.hitter, G.hitter === 'me' ? 'サービスエース！' : 'エースを 取られた…');
      } else {
        endPoint(
          G.hitter,
          G.special
            ? G.hitter === 'me'
              ? `${specOf(me).name}！`
              : 'ひっさつ'
            : G.hitter === 'me'
              ? 'ナイスショット！'
              : '取れなかった…',
        );
      }
    }
  }
}

// ⑤ ボス HP バトル：じぶんの 球が ボスの コートに 入って はねた（はじめの 1回）
//   マト →「クリティカル！」ボスは のけぞって この ポイントは かえせない（tryCpuHit）・いかりゾーン → ボスが ひっさつで かえしてくる
function bossLand(x, z) {
  if (!G.boss || G.hitter !== 'me' || !G.live) return;
  const h = bossMarks.check(x, z);
  if (h === 'crit') {
    G.bossCrit = true;
    if (G.ms) G.ms.crits++;
    bossMarks.hit();
    knockBack(cpu, CONFIG.bossHp.crit.push);
    cpu.char.act('sad');
    cpu.char.setFace('surprised', 1.2);
    fx.burst(new THREE.Vector3(x, 0.3, z), 70, 1.3);
    fx.flash('#ffd23f');
    fx.shake(0.25);
    sfx.perfect();
    sfx.bossHurt();
    stadium.cheer(1.2);
    popScore('クリティカル！', x, z, 'ボスが のけぞった！');
  } else if (h === 'zone') {
    G.bossZone = true;
    bossMarks.flash();
    sfx.charge();
    showTip('いかりゾーン！ ひっさつが 来るよ！', 'miss');
  }
}
// サーブが サービスボックスに 入ったか（rs：受ける がわの コート。ラインの 上は 入り）
function inServeBox(x, z, rs) {
  const { box } = serveSide(),
    m = 0.03;
  return x >= box[0] - m && x <= box[1] + m && z * rs >= 0 && z * rs <= SL + m;
}
function leaveMark(x, z) {
  const m = marks[markIdx++ % marks.length];
  m.position.x = x;
  m.position.z = z;
  m.visible = true;
  m.userData.life = 1.2;
}

// ---------- 縮む輪と「ピッ・ピッ・ポン」 ----------
// 今の立ち位置のまま待ったら、あと何秒でジャストの距離に来るか（来ないなら null）
const simB = createBallState();
const simEv = [];
function timeToJust() {
  if (!(G.live && G.hitter === 'cpu' && !ball.netHit)) return null;
  copyBall(simB, ball);
  simB.netHit = false;
  let bounces = 0,
    best = null,
    bestD = Infinity;
  const dt = 1 / 60;
  for (let t = 0, end = 2.2 * timeK(); t < end; t += dt) {
    simEv.length = 0;
    stepBall(simB, dt, simEv);
    if (simB.netHit) break;
    for (const e of simEv) if (e.type === 'bounce') bounces++;
    if (bounces >= 2) break;
    if (simB.p.z <= 0.2 || simB.p.y >= SH.reachHigh || (G.serveFlight && bounces === 0)) continue;
    const d = Math.hypot(simB.p.x - me.pos.x, simB.p.z - me.pos.z);
    if (d <= PL.sweetSpot) return judge(simB.p, simB.v, d) === 'near' ? null : t; // ちょうどの距離まで来た
    if (d < bestD) {
      bestD = d;
      best = t;
    } else if (best !== null && d > bestD + 0.05) break; // 遠ざかりはじめた
  }
  // ちょうどの距離までは来なくても、いちばん近づくところが届くならそこを「ポン」にする
  return bestD <= PL.sweetSpot + PL.justTol + 0.15 ? best : null;
}

// 「ポン」の時刻を予測（近づいている間だけ更新し、ポンの直前で固定）。描画ごと（updateSigns）に よぶ
function updateJust() {
  if (!(G.live && G.hitter === 'cpu') || G.justLock) return;
  const tj = timeToJust();
  G.justAt = tj === null ? null : G.clock + tj;
  if (tj !== null && tj <= 0.08) G.justLock = true; // コマ落ちしても予測が消えないよう少し前で固定
}

function beepFor(t) {
  const [b1, b2] = SG.beeps;
  if (G.beep === 0 && t <= b1) {
    sfx.tick();
    G.beep = t <= b2 ? 2 : 1;
  } else if (G.beep === 1 && t <= b2) {
    sfx.tick();
    G.beep = 2;
  } else if (G.beep === 2 && t <= 0.02) {
    sfx.pon();
    G.beep = 3;
  }
}

function updateSigns(dt) {
  const s = signs;
  const rallyView = G.phase === 'rally' || G.phase === 'point';
  const coming = G.live && G.hitter === 'cpu';
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 110);

  updateJust();
  const srvToss = G.phase === 'toss' && currentServer(G.match) === 'me';
  let ringT = null;
  if (srvToss) ringT = G.tossAt + tossApex() - G.clock;
  else if (coming && G.justAt !== null) ringT = G.justAt - G.clock;
  const win = srvToss ? SV.apexWindow : justWinNow();
  const isJust = ringT !== null && Math.abs(ringT) <= win;

  // 白い的の輪に、黄色い輪が縮んで重なる。ポンの瞬間は両方とも金色に光る
  s.target.visible = rallyView || srvToss;
  s.target.position.set(me.pos.x, 0.021, me.pos.z);
  s.target.material.color.set(isJust ? 0xffb300 : 0xffffff);
  s.target.material.opacity = isJust ? 1 : 0.55;
  s.target.scale.setScalar(isJust ? 1.1 + 0.12 * pulse : 1);
  s.approach.visible = ringT !== null && ringT > -win && ringT < SG.showTime;
  if (s.approach.visible) {
    s.approach.position.set(me.pos.x, 0.023, me.pos.z);
    s.approach.scale.setScalar(PL.sweetSpot + Math.max(0, ringT) * SG.ringSpeed);
    s.approach.material.color.set(isJust ? 0xffb300 : 0xffe14d);
    beepFor(ringT);
  }
  // ジャストで打てたら、金色の輪がパッと広がる
  if (G.burstT < 0.5) {
    G.burstT += dt;
    s.burst.visible = true;
    s.burst.position.set(me.pos.x, 0.025, me.pos.z);
    s.burst.scale.setScalar(PL.sweetSpot + G.burstT * 7);
    s.burst.material.opacity = Math.max(0, 1 - G.burstT * 2);
  } else s.burst.visible = false;

  // いま！・ジャスト表示
  const nowOn = isJust && G.coach; // 「いま！」は コーチ ON のときだけ（輪と音は いつも）
  $('now').style.display = nowOn ? 'block' : 'none';
  if (nowOn) placeOver($('now'), me.pos.x, 2.5, me.pos.z);
  $('combo').style.display = comboTimer > 0 ? 'block' : 'none';
  if (comboTimer > 0) placeOver($('combo'), me.pos.x, 3.1, me.pos.z);

  // チャンス：一度出たら、自分が打つまで消さない（点いたり消えたりしないように）
  if (!(coming && G.chance)) G.chance = computeChance();
  const ch = G.chance;
  if (ch) G.chanceSeen = true;
  const chKey = ch ? ch.type + ch.lane + (ch.power ? 'p' : '') : '';
  if (chKey !== G.chanceWas) {
    // みじかい バッジ（長い説明は「あそびかた」）。コーチ OFF のときは ひっさつチャンス だけ
    const power = ch && ch.type === 'lane' && ch.power;
    if (ch && (G.coach || power)) {
      const LOB = TOUCH ? '' : '（Q）',
        DROP = TOUCH ? '' : '（E）';
      $('chance').textContent = power
        ? 'ひっさつチャンス！'
        : ch.type === 'pinch'
          ? 'ピンチ！ 深く クロス'
          : ch.type === 'lob'
            ? ch.why === 'defense'
              ? `ピンチ！ ロブ${LOB}`
              : `ロブ チャンス！${LOB}`
            : ch.type === 'drop'
              ? `ドロップ チャンス！${DROP}`
              : ch.why === 'attack'
                ? 'チャンス！ せめよう'
                : ch.why === 'pass'
                  ? 'パッシング チャンス！'
                  : 'チャンス！';
      $('chance').className = power
        ? 'show power'
        : ch.type === 'pinch' || ch.why === 'defense'
          ? 'show pinch'
          : 'show';
      if (power) sfx.charge();
      else sfx.chance(); // ひっさつチャンスは、力がたまる音
    } else $('chance').className = '';
    // はじめての ひとこと：はじめて ひっさつチャンス・はじめて ロブ／ドロップの ボタンが 光った
    if (ch && ch.type === 'lane' && ch.power)
      firstHint('power', '金色の レーンへ ジャストで 打つ{ロボ}！', { voice: 'chance' });
    else if (ch && (ch.type === 'lob' || ch.type === 'drop'))
      firstHint(
        'lobdrop',
        TOUCH
          ? '光った ボタンを おしてみて{ロボね}！'
          : `${ch.type === 'lob' ? 'Q で ロブ' : 'E で ドロップ'}を 打ってみて{ロボね}！`,
      );
    G.chanceWas = chKey;
  }
  $('btnLob').classList.toggle('glow', ch?.type === 'lob');
  $('btnDrop').classList.toggle('glow', ch?.type === 'drop');
  if (SPS_ON) chargeFx(dt, ch, coming); // VS-4b ① ためる
  const open = ch && ch.type === 'lane' ? ch.lane : null;
  for (const L of s.lanes) {
    L.flash = Math.max(0, L.flash - dt * 2.5);
    const isOpen = open === L.l;
    L.m.material.color.set(isOpen ? 0xffb300 : 0xffffff);
    L.m.material.opacity = isOpen ? 0.45 + 0.25 * pulse : 0.07 + L.flash * 0.35;
  }
  s.boxHi.visible = G.phase === 'serve' || G.phase === 'toss' || G.serveFlight;
}

// ---------- 見た目の更新 ----------
// ひっさつの 決めポーズ（VS-7）の 重さ 0〜1：自分の ひっさつの アップの 間（ほんとうの 時間で すすむ s.t）。0 より 大きい 間は リプレイに 記録しない
const KIME_ON = SPS_ON && featureOn(CONFIG.kime, 'kime'); // ?kime=0：決めポーズ だけ 消す（見くらべ）
function kimeW(a) {
  const s = G.spUp,
    K = CONFIG.kime;
  if (!KIME_ON || !s || s.who !== a || a !== me || !(s.first || K.next)) return 0;
  const end = s.dur - K.tail;
  return THREE.MathUtils.smoothstep(s.t, 0, K.in) * (1 - THREE.MathUtils.smoothstep(s.t, end - K.out, end));
}
function syncActor(a, dt) {
  a.char.root.position.copy(a.pos);
  a.char.root.rotation.y = a.yaw + (a.spinY || 0); // spinY：キャラ選びで くるっと回す
  const serving =
    (G.phase === 'serve' && !!G.match && currentServer(G.match) === (a === me ? 'me' : 'cpu')) || demo.serving(a);
  // idle：待つ 間の くせ（VS-3b）を して よい とき。キャラ選び・ずかんの 台座（登場の あと）と、試合で サーブを 待つ 人（打つ 人は ボールを 持つので しない）
  const idle =
    (preview.on && a === me && !entrance.busy) ||
    (G.phase === 'serve' && !!G.match && !serving && !G.closeUp && !demo.on);
  a.char.update(dt, {
    vel: a.vel,
    ball: a.lookAt || ball.p,
    rally: G.phase === 'rally' || demo.on,
    time: performance.now() / 1000,
    serving,
    idle,
    kime: kimeW(a),
  });
  a.char.vfx?.update(dt, performance.now() / 1000); // ボスの光のつぶ・ふちの光
  // 足音と、急に止まったり向きを変えたときのシューズの「キュッ」
  const spd = a.vel.length();
  a.stepT = (a.stepT ?? 1) - dt * spd * 0.55;
  if (spd > 1.8 && a.stepT <= 0) {
    a.stepT = 1;
    if (a.info.body !== 'ghost') sfx.step(a === me ? 1 : 0.35, a.pos);
  } // おばけは 足音なし
  // ギアの くつ：走ると 足元に つぶ（G-3。CONFIG.gear.stepFx・くつの step）。左右の 足を こうごに
  const st = a.gSd?.step,
    SF = CONFIG.gear.stepFx;
  if (st && spd > SF.min && G.phase !== 'replay') {
    a.fxD = (a.fxD ?? 0) + spd * dt;
    if (a.fxD >= SF.every) {
      a.fxD = 0;
      a.fxS = -(a.fxS || 1);
      spx.foot(footAt(a, a.fxS), st, a.vel, a === me ? SF.n : SF.nCpu);
    }
  }
  const acc = a.lastVel ? a.lastVel.distanceTo(a.vel) / Math.max(dt, 1e-3) : 0;
  a.lastVel = (a.lastVel || new THREE.Vector3()).copy(a.vel);
  a.squeakT = (a.squeakT ?? 0) - dt;
  if (a === me && acc > 22 && spd > 1.2 && a.squeakT <= 0 && a.info.body !== 'ghost') {
    a.squeakT = 0.6;
    sfx.squeak(a.pos);
  }
}

// 足元の つぶを 出す 場所（G-3）：side＝走る 向きの 右（1）・左（-1）・まん中（0）。少し うしろ。おばけは 浮いた くつの 高さ
const footV = new THREE.Vector3();
function footAt(a, side = 0) {
  const r = a.char.root.position,
    v = a.vel,
    L = Math.hypot(v.x, v.z),
    nx = L > 0.1 ? v.x / L : 0,
    nz = L > 0.1 ? v.z / L : 0;
  return footV.set(
    r.x - nz * side * 0.1 - nx * 0.08,
    r.y + (a.info.body === 'ghost' ? 0.16 : 0.05) * (a.size || 1),
    r.z + nx * side * 0.1 - nz * 0.08,
  );
}
// その場で ぱっと（とびこみ・おみせ・ギアの まどで はいた とき）
function footBurst(a, n) {
  const st = a.gSd?.step;
  if (st && a.char) spx.foot(footAt(a, 0), st, a.vel.lengthSq() > 0.01 ? a.vel : null, n);
}

// ---------- リプレイ（必殺ショットのあと） ----------
function startReplay() {
  G.phase = 'replay';
  // VS-4b：その 試合で はじめて 決めた ときは 少し 長く、2回めからは 短く（前は いつも 2.8秒ぶんを 0.4倍＝7秒）
  const [sec, speed] = SPS_ON ? SPS.replay[(G.ms?.specials || 1) <= 1 ? 'first' : 'next'] : [2.8, 0.4];
  G.rp = { frames: rec.last(sec), time: 0, dir: 0, speed, real: 0 };
  traj.clear();
  G.closeUp = null;
  $('replayTag').classList.toggle('skip', SPS_ON); // 「おすと とばす」
  $('replayTag').style.display = 'block';
}
function playReplay(dt) {
  const fr = G.rp.frames;
  G.rp.real += dt;
  G.rp.time += dt * G.rp.speed; // ゆっくり
  const t = fr.length ? fr[0].t + G.rp.time : 0;
  const f = fr.find((x) => x.t >= t);
  if (!f) {
    endReplay();
    return;
  }
  me.char.apply(f.me);
  cpu.char.apply(f.cpu);
  ball.p.fromArray(f.b);
  ball.kind = f.bk;
  spx.apply(f.sx); // ひっさつの見た目（大きさ・消える・にせもの）
  // 軌道：ボールの向き（前後）が変わった＝打った
  const i = fr.indexOf(f),
    pv = fr[Math.max(0, i - 1)],
    dir = Math.sign(f.b[2] - pv.b[2]);
  if (dir && dir !== G.rp.dir) {
    G.rp.dir = dir;
    traj.start(ball.p, kindColor(ball.kind));
  }
}

const spinAxis = new THREE.Vector3();
const auraAt = new THREE.Vector3(); // なかよし Lv5 の キラキラの 場所
const upPos = new THREE.Vector3(),
  upLook = new THREE.Vector3(); // VS-4b 発動の アップ
const camN = new THREE.Vector3(),
  lookN = new THREE.Vector3(),
  camC = new THREE.Vector3(),
  lookC = new THREE.Vector3(),
  confettiAt = new THREE.Vector3(),
  ccPos = new THREE.Vector3();
let camBlend = 0,
  closeWho = null,
  cutinOn = false;
// タイトル・メニューの回るカメラ：コートのまわりを楕円で回る（いまの角度・横と縦のはなれ具合・高さ・見る高さ）
// pos・look は、いま映している場所。試合のあとは、試合のカメラから なめらかに うつる
const orbit = {
  a: 0.6,
  rx: 13.5,
  rz: 20.5,
  y: 11,
  ly: 0,
  pos: new THREE.Vector3(),
  look: new THREE.Vector3(),
  on: false,
};
const vsHold = { pos: new THREE.Vector3(), look: new THREE.Vector3() }; // VS の間 止めておく カメラ（メニューの さいごの 場所）
const vsLow = new THREE.Vector3(),
  vsLowLook = new THREE.Vector3(); // VS が われたあと 上がりはじめる 低い所
window.__game.orbit = orbit; // 動作確認用（回るカメラの角度を変えて撮る）
// カットインのあいだだけ、カメラの少し上から勝った人を照らす（下から見上げると、顔が暗くなるので）。
// 光の数が変わるとシェーダーを作り直して止まるので、はじめから置いておき、明るさだけ変える
const cutFill = new THREE.DirectionalLight(0xfff4e8, 0);
scene.add(cutFill, cutFill.target);
// カットインのあいだは、上下の黒い帯を出し、点数板・ボタン・操作の説明をかくす（index.html の body.cutin）
function setCutin(on) {
  if (on === cutinOn) return;
  cutinOn = on;
  document.body.classList.toggle('cutin', on);
}
// カットインは、画面を押す（スペース・Enter）と、つぎへ進む
function skipCutin() {
  if (G.phase === 'point' && G.closeUp && G.closeUp.t > CONFIG.cutin.start + CONFIG.cutin.skipAfter)
    G.timer = Math.min(G.timer, 0.05);
  if (SPS_ON && G.phase === 'replay' && G.rp && G.rp.real > SPS.replay.skipAfter) {
    G.skipLock = performance.now() + SPS.replay.lock * 1000;
    endReplay();
  } // VS-4b：リプレイを とばす
}
renderer.domElement.addEventListener('pointerdown', skipCutin);
addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') skipCutin();
});
// キャラ選び（横長）：キャラを 右の 板（カード）の 左の あきの まん中へ。カメラを 横へ ずらす 量（m）
//   スマホの 横は 板が 画面の 半分より 広いので、きまった ずらし（side）だと キャラが 板の 下に 入っていた。板の 場所は 0.25秒ごとに はかる
let pvFree = 1,
  pvT = 0;
function previewSide(z, dt) {
  const PV = CONFIG.screens.preview;
  if ((pvT -= dt) <= 0) {
    pvT = 0.25;
    const card = $(screens.current || 'free')?.querySelector('.card'),
      r = card?.getBoundingClientRect();
    pvFree = r && r.width ? THREE.MathUtils.clamp(r.left / innerWidth, 0.2, 1) : 1; // 板の 左はし（画面の はばに 対する わり合い）
  }
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  return Math.max(PV.side * z, (1 - pvFree) * PV.dist * z * tanH); // あきの まん中（画面の 左から pvFree/2）に キャラが くる ずらし
}
// 決まった 場所の カメラ（js/showcase.js）。shelf（ずかんの トロフィー棚）は 板の ない あきに 入る きょりから
function placeCam(name, dt) {
  const t = performance.now() / 1000;
  return name === 'shelf'
    ? showcase.shelfView(camera, freeRegion(dt), t, camN, lookN)
    : showcase.view(name, view.portrait, camera, t, camN, lookN, name.startsWith('menu') ? menuShift(dt) : null);
}
// 板（.card）の ない あき：画面の -1〜1 の 四角。板の 左と 上の 広い方（横長は 左・縦長は 上）。上の もどるボタンの ぶんは あける
const region = { x0: -1, x1: 1, y0: -1, y1: 1 };
let regionT = 0;
function freeRegion(dt) {
  if ((regionT -= dt) > 0) return region;
  regionT = 0.25;
  const W = innerWidth,
    H = innerHeight,
    r = $(screens.current)?.querySelector('.card')?.getBoundingClientRect(),
    m = 0.04;
  Object.assign(region, { x0: -1 + m, x1: 1 - m, y0: -1 + m, y1: 1 - 2 * Math.min(0.2, 64 / H) });
  if (r && r.width) {
    const left = r.left / W,
      above = r.top / H;
    if (left >= above) region.x1 = Math.max(-0.4, 2 * left - 1 - m);
    else region.y0 = Math.min(region.y1 - 0.4, 1 - 2 * above + m);
  }
  return region;
}
// キャラ選び・ずかん：ゆうがた・よるでも キャラが はっきり 見えるように、空と地面の光・太陽の 色と 強さを「はれ」へ よせる
//   太陽の 向きも 前（カメラの 左上）へ よせる（preview.key）。太陽は ふだん 手前の うしろ ＝ 台座の キャラの せなかに あり、
//   キャラの 体（光を 1方向からしか うけない 材質）の 前が かげに なって、明るい 色の ロボマル いがいは 暗く 見えていた
//   光は 足さない。k：0＝てんきの まま、1＝はれ・前から。はなれたら てんきの 値と 向きに もどす
const studioC = new THREE.Color();
let studioOn = false;
function studioLight(k) {
  if (!light || (k < 0.001 && !studioOn)) return;
  studioOn = k >= 0.001;
  const L = light.look,
    D = dayLight,
    a = studioOn ? k * CONFIG.screens.preview.studio : 0,
    lerp = THREE.MathUtils.lerp;
  world.hemi.intensity = lerp(L.hemi.intensity, Math.max(L.hemi.intensity, D.hemi.intensity), a);
  world.hemi.color.set(L.hemi.sky).lerp(studioC.set(D.hemi.sky), a);
  world.hemi.groundColor.set(L.hemi.ground).lerp(studioC.set(D.hemi.ground), a);
  const K = CONFIG.screens.preview.key;
  world.sun.intensity = lerp(L.sun.intensity, Math.max(L.sun.intensity, D.sun.intensity) * K.boost, a);
  world.sun.color.set(L.sun.color).lerp(studioC.set(D.sun.color), a);
  light.aim(studioOn ? k * K.k : 0, K.az, K.el);
}
function render(dt, gdt) {
  // タイトルの デモ試合（js/demo.js）：タイトルの 画面の 間だけ。ランダムな 2人が 打ちあう（台座・塔などは かくす）
  demo.update(
    gdt,
    DEMO && titleReady && G.phase === 'title' && screens.current === 'title' && !G.match && !screens.busy,
  );
  if (titleReady) stepUpdate(dt); // 新しい版が 出ていたら、タイトルの 画面で 読みなおす
  // 画面ごとの「場所」：メニュー・タイトルの間だけ。自分のキャラは 台座の上に
  const inMenu = G.phase === 'title' && !demo.on;
  showcase.setVisible(inMenu);
  machine.setVisible(inMenu && (screens.current === 'capsule' || screens.current === 'menu')); // なかまカプセルの マシン：メニューと カプセルの 画面だけ
  tickFlags(dt);
  standFlags.update(dt); // 旗の 波・生える 旗
  weather.update(dt, G.phase !== 'title' || demo.on); // ハプニング天気（雨つぶ・木の葉・ピカッは 試合と デモの ときだけ）
  if (inMenu) {
    me.pos.y = showcase.pedTop;
    if (themeKey !== me.key) {
      themeKey = me.key;
      showcase.setTheme(TYPE_COLOR[me.info.type] || '#ff7a3d');
    }
    showcase.update(dt);
    machine.update(dt, performance.now() / 1000);
    tourStep(dt);
  }
  updateFeed(dt);
  if (G.phase === 'replay') playReplay(dt);
  else {
    foresee();
    if (inMenu) entrance.pre(dt);
    else entrance.stop(); // 登場の うごき（台座の上の 位置・回転・大きさを 上のせ）
    syncActor(me, gdt);
    if (inMenu) {
      entrance.post();
      bubble.update(dt);
    } else if (bubble.t > 0) bubble.hide(); // 試合へ 行ったら ふきだしは 消す
    if (cap.on && cap.hide) me.char.root.visible = false; // なかまカプセル：カプセルが あくまで 台座は 空っぽ
    // なかよし Lv5（なかまカプセル）：台座の 上で 金の キラキラ（キャラ選び・カプセル・ずかん）
    if (inMenu && me.lv >= CAP.lv.aura && me.char.root.visible && (preview.on || cap.on) && (cap.aura -= dt) <= 0) {
      cap.aura = 0.16;
      spx.sparkle(
        auraAt.set(
          me.pos.x + (Math.random() - 0.5) * 0.9,
          me.pos.y + 0.2 + Math.random() * 1.6 * (me.info.height || 1),
          me.pos.z + (Math.random() - 0.5) * 0.6,
        ),
        0xffd23f,
        2,
        0.7,
      );
    }
    navi.update(dt); // ④ ロボマルの ふきだし（ほんとうの 時間で 消える）
    syncActor(cpu, gdt);
  }
  const bp = ballDrawPos(gdt); // ボールの絵の場所（打った直後だけ、ラケットの芯から）
  if ((G.phase === 'rally' || G.phase === 'point') && !(kimeW(me) > 0))
    rec.record({
      t: G.clock,
      b: bp.toArray(),
      bk: ball.kind,
      me: me.char.snapshot(),
      cpu: cpu.char.snapshot(),
      sx: spx.snapshot(),
    });
  stadium.update(dt, performance.now() / 1000);
  targets.update(dt, performance.now() / 1000);
  bossMarks.update(dt, performance.now() / 1000, camBlend > 0.05); // アップ（カットイン）の 間は マト・ゾーンを かくす（ボスの 前に 大きく うつる）
  if (G.phase === 'over' && closeWho && G.overT !== -1) {
    G.overT = -1;
    closeWho.char.act('dance');
  } // 勝利ダンス
  // ボールがつぶれる（打った瞬間）
  G.squash = Math.max(0, (G.squash || 0) - dt);
  const sq = (G.squash / (G.squashT || 0.12)) * (G.squashK ?? 1); // squashK：つぶれの 強さ（VS-4a の 段ごと。ふだんは 1）
  const bsz = CONFIG.physics.ballRadius / BALL_R0; // イベント球の でかボール
  ballView.mesh.scale.set((1 + 0.6 * sq) * bsz, Math.max(0.3, 1 - 0.45 * sq) * bsz, (1 + 0.6 * sq) * bsz);
  // ひっさつの見た目（js/specials.js）：大きさ・うすさ（すりぬけ）・消える（ワープ）・にせもの・光・ねらう線
  const SV = spx.view(gdt, bp),
    bm = ballView.mesh.material,
    see = SV.alpha < 0.99;
  if (SV.scale !== 1) ballView.mesh.scale.multiplyScalar(SV.scale);
  if (see !== bm.transparent) {
    bm.transparent = see;
    bm.needsUpdate = true;
    if (!see) bm.opacity = 1;
  }
  if (see) bm.opacity = SV.alpha;
  ballView.mesh.visible = ballView.shadow.visible = SV.visible;
  ballView.mesh.position.copy(bp).setY(bp.y + SV.lift);
  ballView.shadow.position.set(bp.x, 0.012, bp.z);
  // ボールの回転（スピンは前に、スライスは逆に回る）
  const wl = ball.w.length();
  if (wl > 1) ballView.mesh.rotateOnWorldAxis(spinAxis.copy(ball.w).divideScalar(wl), Math.min(wl * 0.075, 26) * gdt);
  ballView.shadow.scale.setScalar((1 + ball.p.y * 0.15) * SV.scale * bsz);
  // ラケットの光の帯（打ったあと、少しだけ）。リプレイでは出さない
  [me, cpu].forEach((a, i) => {
    if (G.phase === 'replay') {
      swooshes[i].hide();
      return;
    }
    a.char.racketEnds(swA, swB);
    swooshes[i].update(
      gdt,
      a.char.sinceHit(),
      swA,
      swB,
      a.gRd?.trail ?? (a.lv >= CAP.lv.gold ? 0xffd23f : kindColor(ball.kind)),
    ); // ギアの ラケットの 色・なかよし Lv3 から 金色
  });
  // 足元の丸い影：とび上がると小さく・うすく
  blobs[0].material.opacity = blobAlpha(); // ふたりで同じ材質
  [me, cpu].forEach((a, i) => {
    const b = blobs[i],
      p = a.char.root.position;
    b.visible = a.char.root.visible !== false;
    b.position.set(p.x, 0.01, p.z);
    b.scale.setScalar(Math.max(0.5, 1 - (p.y * 0.35) / a.size) * a.size);
    if (a.slowT > 0 && G.phase !== 'replay') spx.dizzy(a.role, p, p.y + 1.85 * a.size, gdt); // よろけている：頭の上に ほし
    // きょだいの 足音：走ると すなぼこり
    const ST = CONFIG.variants[a.variant]?.steps;
    if (ST && b.visible && Math.hypot(a.vel.x, a.vel.z) > 1.5 && (a.stepT += gdt) > ST.every) {
      a.stepT = 0;
      fx.bounce(p.x, p.z, ST.vy);
    }
  });
  for (const m of marks) {
    if (!m.visible) continue;
    m.userData.life -= dt;
    m.material.opacity = Math.max(0, m.userData.life / 1.2) * 0.8;
    if (m.userData.life <= 0) m.visible = false;
  }
  landMarker.scale.setScalar(1 + Math.sin(performance.now() / 120) * 0.08);
  const shake = fx.update(
    gdt,
    bp,
    SV.trail &&
      (((G.special || G.counter) && (G.phase === 'rally' || G.phase === 'point' || G.phase === 'replay')) ||
        demo.special),
    kindColor(ball.kind),
    dt,
  ); // 小さな玉の軌跡は必殺ショット・ミラクルカウンターのときだけ
  traj.update(gdt, ball.p, G.phase === 'rally' || G.phase === 'point' || G.phase === 'replay' || demo.live);
  if (HF_ON) world.net.update(gdt); // ネットの 網の ゆれ（VS-4a）

  // カメラは自分の後ろから、左右・前後に少しついていく
  const px = me.pos.x,
    dz = (me.pos.z - (HALF_L + 0.6)) * 0.8;
  if (view.portrait) camN.set(px * 0.35, 13, HALF_L + 13 + dz);
  else camN.set(px * 0.4, 9.5, HALF_L + 12 + dz);
  lookN.set(px * 0.25, 0, (view.portrait ? 0 : 2.4) + dz);
  // VS の間：メニューの さいごの カメラのまま 止めておく（2D の絵が すべりこむ うしろで、試合のカメラに パッと 変わらない）
  if (G.phase === 'vs') {
    camN.copy(vsHold.pos);
    lookN.copy(vsHold.look);
  }
  // VS-4b ② 発動の アップ：止まって いる 間、打った 人の 正面 ななめ から（すっと よって、少し 近づき、もどる）
  if (G.spUp) {
    const U = SPS.up,
      s = G.spUp,
      w = s.who,
      f = w === me ? -1 : 1,
      sz = w.size || 1;
    s.t += dt;
    if (s.t >= s.dur || !G.match) {
      G.spUp = null;
      $('spLines').className = '';
      if (s.first && G.phase === 'rally') G.ccam = { t: 0, cfg: SPS.fly }; // ③ 飛ぶ：はじめては ボールを 追う
    } else {
      const k = THREE.MathUtils.smoothstep(s.t, 0, U.in) * (1 - THREE.MathUtils.smoothstep(s.t, s.dur - U.out, s.dur));
      const sx = w.pos.x > 0 ? -1 : 1,
        d = U.dist * sz * (view.portrait ? U.portrait : 1) * (1 - U.push * Math.min(1, s.t / s.dur)); // たて長は 横が せまいので はなれる
      upPos.set(w.pos.x + sx * U.side * sz, U.y * sz + w.pos.y, w.pos.z + f * d);
      upLook.set(w.pos.x, U.lookY * sz + w.pos.y, w.pos.z).lerp(ball.p, U.ball); // 体と ボールの 間を 見る（ラケットと 球も 入る）
      camN.lerp(upPos, k);
      lookN.lerp(upLook, k);
    }
  }
  // ミラクルカウンター：返した ボールの うしろ・上から ボールを 見る（すっと 寄って、少し そのまま、もどる）。VS-4b ③ も 同じ 作り（cfg）
  if (G.ccam) {
    const MC = G.ccam.cfg || CONFIG.miracle.cam,
      u = (G.ccam.t += dt) / MC.dur;
    if (u >= 1 || G.phase !== 'rally') G.ccam = null;
    else {
      const k = MC.amount * THREE.MathUtils.smoothstep(u, 0, 0.18) * (1 - THREE.MathUtils.smoothstep(u, MC.hold, 1));
      ccPos.set(ball.p.x + (ball.p.x > 0 ? MC.side : -MC.side), ball.p.y + MC.up, ball.p.z + MC.back);
      camN.lerp(ccPos, k);
      lookN.lerp(ball.p, k);
    }
  }
  // アップ（カットイン）：得点のあとと試合のあとは、勝った人を正面の低いところから見上げる（数字は config.js の cutin）
  //   前は少し上から映していて、自分が勝つと、うしろの何もない芝生と地平線だけが映っていた
  const CI = CONFIG.cutin;
  if (G.closeUp) {
    const t0 = G.closeUp.t;
    G.closeUp.t += dt;
    closeWho = G.closeUp.who;
    if (t0 <= CI.start && G.closeUp.t > CI.start && G.closeUp.who === me && G.phase === 'point') {
      fx.burst(confettiAt.copy(me.pos).setY(2.8), CI.confetti, 0.8); // 頭の上から紙ふぶき
    }
  }
  const want =
    G.closeUp && G.closeUp.t > CI.start && (G.phase === 'point' || G.phase === 'over' || G.phase === 'vs') ? 1 : 0; // vs：ボスの らんにゅう
  camBlend += (want - camBlend) * Math.min(1, dt * 5);
  setCutin(want > 0 || G.spUp?.who === me); // VS-4b：自分の ひっさつの アップの 間も 黒い 帯・点数板を かくす（CPU は 短いので 出さない）
  if (camBlend > 0.001 && closeWho) {
    const f = closeWho === me ? -1 : 1; // 正面（ネットの方）
    const u = G.closeUp ? THREE.MathUtils.smootherstep((G.closeUp.t - CI.start) / CI.dur, 0, 1) : 1;
    const L = ([a, b]) => a + (b - a) * u,
      sx = closeWho.pos.x > 0 ? -1 : 1,
      k = closeWho.size || 1; // コートのまん中の側から。きょだいは 大きさの ぶん はなれる（高さは そのまま：下から 見上げて 大きく）
    camC.set(closeWho.pos.x + sx * L(CI.side) * k, L(CI.camY), closeWho.pos.z + f * L(CI.dist) * k);
    lookC.set(closeWho.pos.x, CI.lookY * k, closeWho.pos.z);
    camN.lerp(camC, camBlend);
    lookN.lerp(lookC, camBlend);
    cutFill.position.copy(camC).setY(camC.y + 1.6);
    cutFill.target.position.copy(lookC);
  }
  // キャラ選び・ずかん：うしろから テーマ色の光（ふちが 光る）。カットインの 光を 使いまわす（光の数を ふやさない）
  rimK += ((G.phase === 'title' && (preview.on || cap.on) ? 1 : 0) - rimK) * Math.min(1, dt * 3);
  studioLight(rimK);
  setLookStudio(Math.max(rimK, closeWho ? camBlend : 0)); // VS-5：前から 光を 足す 間は つやを へらす（js/look.js）
  if (rimK > 0.01 && camBlend < 0.01) {
    cutFill.color.copy(showcase.theme);
    cutFill.position.set(me.pos.x + 1.4, me.pos.y + 3.4, me.pos.z + 3.6);
    cutFill.target.position.set(me.pos.x, me.pos.y + 1, me.pos.z);
    cutFill.intensity = CONFIG.showcase.pedestal.rim * rimK;
  } else {
    cutFill.color.setHex(0xfff4e8);
    cutFill.intensity = closeWho ? CI.fill * camBlend : 0;
  }
  // リプレイは横から
  if (G.phase === 'replay') {
    // 観客席の上から。ふたりとボールがぜんぶ入るよう、はなれ具合に合わせて引く
    const zs = [me.char.root.position.z, cpu.char.root.position.z, ball.p.z];
    const z0 = Math.min(...zs) - 2.5,
      z1 = Math.max(...zs) + 2.5,
      cz = (z0 + z1) / 2;
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const dist = (z1 - z0) / 2 / Math.tan(half) + 2;
    camN.set(dist * 0.82, dist * 0.5, cz);
    lookN.set(0, 0.4, cz);
  }
  // タイトル・メニュー：コートのまわりを、ゆっくり回るカメラ（画面ごとの高さ・はなれ具合は config.js の screens.cam）
  //   楕円の大きさは、照明塔（コートのななめ外・高さ 14m）より内側、観客席より外側。木・スコアボードにも入らない
  // 画面が変わった：いまのカメラから「シュッ」と（js/director.js。行き先は 下で 毎フレーム決める）
  if (swoopWant) {
    director.swoop(orbit.pos, orbit.look, swoopWant);
    swoopWant = null;
  }
  // 行き先へ：「シュッ」の間は そのとちゅう。ないときは 少しずつ 近づく
  const follow = (k) => {
    if (director.apply(dt, camN, lookN)) {
      orbit.pos.copy(camN);
      orbit.look.copy(lookN);
      return;
    }
    orbit.pos.lerp(camN, k);
    orbit.look.lerp(lookN, k);
    camN.copy(orbit.pos);
    lookN.copy(orbit.look);
  };
  if (G.phase === 'title' && !G.closeUp && cap.on) {
    // なかまカプセル：マシンと 台座（js/machine.js）。結果は 台座の キャラへ よる
    capUpdate(dt);
    if (!cap.hide) {
      preview.update(dt);
      me.lookAt = camera.position;
    }
    follow(Math.min(1, dt * 2.5));
    orbit.on = true;
  } else if (G.phase === 'title' && !G.closeUp && preview.on) {
    // キャラ選び：自分のキャラを前から。横長の画面は左に（右はカードの板）、縦長は上に
    const PV = CONFIG.screens.preview,
      k = Math.min(1, dt * 2.5),
      z = (me.size || 1) * (PV.far[me.key] || 1),
      sx = view.portrait ? 0 : previewSide(z, dt); // z：きょだい（ずかん）・背の高いキャラ（タツ）は はなれて 頭が切れないように
    preview.update(dt);
    camN.set(me.pos.x - sx, PV.y * z + me.pos.y, me.pos.z - PV.dist * (view.portrait ? 1.25 : 1) * z); // me.pos.y：台座の 高さ
    lookN.set(me.pos.x - sx, (view.portrait ? PV.ly - 0.75 : PV.ly) * z + me.pos.y, me.pos.z);
    follow(k);
    me.lookAt = camera.position;
  } else if (G.phase === 'title' && !G.closeUp && placeView() && placeCam(placeView(), dt)) {
    // タワー・トーナメント・メニューの 順ぐり：その場所を 見る カメラ（js/showcase.js の view）
    follow(Math.min(1, dt * 2.5));
    orbit.on = true;
  } else if (demo.on && !G.closeUp) {
    // タイトルの デモ試合：コートの まわりを ゆっくり（見る所は 少し ボールへ）。たて長は 手前の はしから
    demo.camera(dt, view.portrait, camN, lookN);
    follow(Math.min(1, dt * 1.6));
    orbit.on = true;
  } else if (G.phase === 'title' && !G.closeUp) {
    const C = CONFIG.screens.cam[screens.current] || CONFIG.screens.cam.menu,
      k = Math.min(1, dt * 1.5);
    orbit.a += dt * C.speed;
    for (const n of ['rx', 'rz', 'y', 'ly']) orbit[n] = director.on ? C[n] : orbit[n] + (C[n] - orbit[n]) * k; // 「シュッ」の間は 行き先の形のまま
    camN.set(Math.sin(orbit.a) * orbit.rx, orbit.y, Math.cos(orbit.a) * orbit.rz);
    lookN.set(0, orbit.ly, 0);
    follow(orbit.on ? Math.min(1, dt * 2.5) : 1);
    orbit.on = true;
  } else {
    director.apply(dt, camN, lookN); // VS のあと：低い所から 試合のカメラへ 上がる・れんしゅうの はじめ
    orbit.pos.copy(camN);
    orbit.look.copy(lookN); // 試合のカメラを覚えておく（メニューにもどるとき、ここから回りはじめる）
  }
  camera.position.copy(camN);
  camera.lookAt(lookN);
  camera.position.x += shake.x;
  camera.position.y += shake.y;
  if (shake.r) camera.rotateZ(shake.r); // 回る ゆれ（VS-4a）
  if (window.__cam) {
    camera.position.copy(window.__cam.p);
    camera.lookAt(window.__cam.l);
  } // 動作確認用
  if (G.match) {
    updateSigns(gdt);
    updateGuide();
  }
  fx.feel(
    gdt,
    bp,
    ball.v,
    (G.phase === 'rally' || G.phase === 'point' || demo.live) && SV.trail,
    kindColor(ball.kind),
    camera,
  ); // 帯の軌跡・打点の輪・砂ぼこり
  fever.update(gdt, { ball: ball.p, who: G.hitter, live: G.live && G.phase === 'rally' }); // ラリー・フィーバーの 光・ネオン・リング
  paintRingTag();
  post.render(dt, !BENCH && (['serve', 'toss', 'rally', 'point', 'feed'].includes(G.phase) || demo.on)); // 試合中と タイトルの デモ試合で、速さを見はる（画質「じどう」）。?bench=1 は とちゅうで かえない
  // ミラクル新聞：得点の カメラが 勝った 人に よった コマを 撮る（描いた すぐ あとで ないと 絵が 消えて いる）。画面を 押して 飛ばせる 前に 撮りおわる
  if (
    reporter.want &&
    G.phase === 'point' &&
    G.closeUp &&
    closeWho &&
    camBlend > 0.85 &&
    G.closeUp.t >= CONFIG.cutin.start + CONFIG.news.snap
  )
    reporter.snap(renderer.domElement);

  if (msgTimer > 0 && (msgTimer -= dt) <= 0) $('msg').className = '';
  if (tipTimer > 0 && (tipTimer -= dt) <= 0) $('tip').className = '';
  if (tipWait && msgTimer <= 0) {
    const [t, c] = tipWait;
    tipWait = null;
    showTip(t, c);
  }
  if (comboTimer > 0) comboTimer -= dt;
}

// ---------- メインループ ----------
const STEP = 1 / 120;
let acc = 0,
  last = performance.now();
// ?bench=1（js/perf.js）：じぶんも 自動で 打つ。いどうアシストで 走り、ボールが 来たら ボタンを おした ことに する。
//   コースは じゅんばんに 左・まん中・右・まん中（毎回 同じ 試合に 近く なるように）
const bot = { t: 0, n: 0 };
function benchBot(dt) {
  if (!G.match || G.paused) return;
  if (!G.assist) {
    G.assist = true;
    updateHud();
  } // いどうアシストで 自動で 動く（ボタンの 文字も ON に）
  const lane = [-1, 0, 1, 0][bot.n % 4],
    shot = () => {
      bot.n++;
      return { aim: lane * 0.7, lane, power: 0.5, kind: 'spin' };
    };
  const srvMe = currentServer(G.match) === 'me';
  if (G.phase === 'serve' && srvMe) {
    if ((bot.t += dt) > 0.8) {
      bot.t = 0;
      onShot(shot());
    }
    return;
  }
  bot.t = 0;
  if (G.phase === 'toss' && srvMe) {
    if (G.clock - G.tossAt >= tossApex()) onShot(shot());
    return;
  }
  if (G.phase === 'rally' && G.live && G.hitter === 'cpu' && !me.pending && !G.prov && ball.v.z > 0.5) {
    const t = (me.pos.z - ball.p.z) / ball.v.z;
    if (t > 0 && t < PL.swingWindow * 0.7) onShot(shot());
  }
}
function tick(dt) {
  if (['title', 'over', 'vs', 'replay'].includes(G.phase)) return;
  G.clock += dt;
  const srvMe = currentServer(G.match) === 'me';
  if (BENCH) benchBot(dt);
  updatePlayer(dt);
  updateCpu(dt);
  tryPlayerHit(dt);
  updateBall(dt);
  tryCpuHit();
  if (G.practice?.kind === 'tut') tutorial.update(dt); // はじめての れんしゅう：光る まる・できた・時間で つぎへ
  if (G.phase === 'feed') {
    if ((G.timer -= dt) <= 0) practiceFeed();
  } // れんしゅう：ロボマルの 球出し（G.timer が Infinity：もって まつ）
  else if (G.phase === 'serve' && !srvMe && (G.timer -= dt) <= 0) toss();
  else if (G.phase === 'toss') {
    G.tossT += dt;
    if (!srvMe && G.tossT >= G.cpuServeAt) cpuServe();
    else if (srvMe && ball.v.y < 0 && ball.p.y < SV.tossHand - 0.3) {
      G.phase = 'serve';
      showTip('もう一度 トス', 'miss');
      sfx.hush(false);
    }
  } else if (G.phase === 'point' && (G.timer -= dt) <= 0) {
    if (G.next === 'over') {
      if (SIM) G.phase = 'over';
      else showOver();
    } else if (G.next === 'replay') startReplay();
    else if (G.next === 'feed') setupFeed();
    else if (G.next === 'tut') tutorial.begin();
    else if (G.next === 'hap') hapNext();
    else setupServe();
  }
}
function frame(now) {
  if (SIM) return; // バランス監査：描かない（道具が advance で すすめる）
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (G.slowTimer > 0) G.slowTimer -= dt;
  else if (G.slowNext) {
    [G.timeScale, G.slowTimer] = G.slowNext;
    G.slowNext = null;
  } else G.timeScale = 1;
  const gdt = G.paused ? 0 : dt * G.timeScale; // 「やめる？」をたしかめているあいだは止める
  acc += gdt;
  while (acc >= STEP) {
    acc -= STEP;
    tick(STEP);
  }
  render(dt, gdt);
  requestAnimationFrame(frame);
}
// ---------- タイトルの デモ試合（js/demo.js・docs/screens-3d.md の D）----------
// ?demo=0 で 出さない（動作確認用）
const DEMO = new URLSearchParams(location.search).get('demo') !== '0';
function demoCast(a, b, text) {
  const el = $('demoCast'),
    face = (k, L) => `<img src="${portraits[k]?.face || ''}" alt=""${L ? ' class="flip"' : ''}>`;
  el.innerHTML = text
    ? `${face(text.who === cpu ? b : a, text.who.hand === 'L')}<em>${text.say}</em>`
    : `${face(a, me.hand === 'L')}<b>${CHARACTERS[a].name}</b><i>VS</i><b>${CHARACTERS[b].name}</b>${face(b, cpu.hand === 'L')}`;
  el.classList.add('show');
}
const demo = createDemo({
  me,
  cpu,
  ball,
  spx,
  fx,
  sfx,
  traj,
  kindColor,
  roster: () => ROSTER, // デモは CPU どうし：12人 みんな（まだ なかまに なっていない キャラも 見せる）
  back: () => ({ me: canUse(sel.me) ? sel.me : 'yu' }), // タイトルを はなれたら：自分は えらんだ キャラ（メニューの 台座）
  setChar,
  isFore,
  moveActor,
  toward,
  startDive,
  snapBall,
  specOf,
  shoot: (a, tx, tz, T, kind) => solveShot(ball.p, tx, tz, T, kind, curveSide(ball.p, tx, tz, curveOf(a, kind))),
  specialFx(a, sk) {
    // ひっさつ：試合と 同じ 光・ゆれ・声（スローは なし）
    sfx.special();
    sfx.voice(a.info.voice, a.cv || a.key, a.pos);
    fx.setSpecial(onCourt(sk));
    fx.specialHit(ball.p);
    post.pulse(FX.bloomSpecial, 0.9);
    fx.flash(cssOf(sk.color));
    fx.shake(Math.min(0.2, sk.shake));
    fx.kick();
  },
  cast: (a, b, text) => demoCast(a, b, text),
  onToggle(on) {
    $('title').classList.toggle('demo', on);
    if (!on) $('demoCast').classList.remove('show');
  },
});
window.__game.demo = demo;

// 新しい版の 見はり：公開中の index.html を 取りに行き、main.js の ?v= が いまと ちがえば、タイトルの 画面で 読みなおす
//   開いたままの タブは 古い版の まま 動きつづける（12/9：スマホで デモの カメラが 照明塔に 入る・キャラが 暗い が、直したあとも 古いまま 見えた）
//   ?u=（新しい版）を つけて 読みなおす：ブラウザに のこった 古い index.html を 使わないように。同じ版へは 1回だけ（くりかえさない）
//   試合・メニューの とちゅうでは 読みなおさない（タイトルに もどったとき）
const newVer = { now: new URL(import.meta.url).searchParams.get('v'), next: null, t: CONFIG.update.first };
async function checkUpdate() {
  if (!newVer.now || newVer.next) return;
  try {
    const html = await (await fetch(`./index.html?check=${Date.now()}`, { cache: 'no-store' })).text();
    const v = html.match(/js\/main\.js\?v=([\w-]+)/)?.[1];
    if (v && v !== newVer.now && sessionStorage.getItem('tennis.update') !== v) newVer.next = v;
  } catch {
    /* つながらない ときは そのまま 遊ぶ */
  }
}
function stepUpdate(dt) {
  if ((newVer.t -= dt) <= 0) {
    newVer.t = CONFIG.update.every;
    checkUpdate();
  }
  if (!newVer.next || G.phase !== 'title' || G.match || screens.current !== 'title' || screens.busy) return;
  try {
    sessionStorage.setItem('tennis.update', newVer.next);
  } catch {
    /* 保存できなくても 1回は 読みなおす */
  }
  const u = new URL(location.href);
  u.searchParams.set('u', newVer.next);
  newVer.now = newVer.next = null;
  location.replace(u.href);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') newVer.t = Math.min(newVer.t, 0.5);
});
window.__game.newVer = newVer; // 動作確認用

updateHud();
requestAnimationFrame(frame);
Object.assign(window.__game, {
  showOver,
  finishShot,
  onBallStruck,
  specOf,
  spx,
  screens,
  preview,
  setChar,
  showcase,
  tour,
  tourPaint,
  tourGo,
  menuTab,
  feed,
  stadium,
  entrance,
  bubble,
  bossMarks,
}); // 動作確認用（けっかの画面・ひっさつの型・画面ごとの場所を撮る。ぜんぶ決まってから入れる）
window.__game.updateJust = updateJust; // 動作確認用：advance で すすめるときは 描画が ないので、ボットが よぶ
window.__game.advance = (sec, each) => {
  for (let i = 0, n = Math.round(sec / STEP); i < n; i++) {
    tick(STEP);
    if (each && each(i) === false) break;
  }
}; // 動作確認用：描画を待たずに ゲームの時計だけ進める（遅い端末・テストで飛び方を調べる）
// 自動バランス監査（?sim=1 の ときだけ）：道具（tools/pipeline/lib/balance.mjs）の「自動の 自分」が 使う
if (SIM)
  window.__game.sim = {
    startMatch,
    onShot,
    computeChance,
    updateJust,
    tossApex,
    currentServer,
    CONFIG,
    ROSTER,
    CHARACTERS,
    TOWER,
    towerCpu,
    towerLevel,
    CUPS,
    ROUNDS,
    matchCoins,
    HAPPENINGS,
    happenList,
    record,
    cpuGear,
    setMy: (d) => {
      record.my = d ? myClean(d, MYC.total) : null;
      applyMy();
    },
  }; // マイせんしゅ（監査 --suite my）
