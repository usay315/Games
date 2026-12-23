// three.js の土台：描画・シーン・カメラ・ボール・コート・演出の部品を作る
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L } from '../ball.js';
import { createWorld, createBall, createRing } from '../scene.js';
import { createLight } from '../light.js';
import { setFaceRenderer } from '../face.js';
import { createStadium } from '../stadium.js';
import { createReplay } from '../replay.js';
import { sfx } from '../sound.js';
import { createSigns } from '../signs.js';
import { createEffects, createSwoosh } from '../effects.js';
import { createSpecials } from '../specials.js';
import { createTrajectory } from '../trajectory.js';
import { createEvents } from '../events.js';
import { createFever } from '../fever.js';
import { createShowcase } from '../showcase.js';
import { trophyAtlas, createStadiumFlags } from '../flags.js';
import { createEntrance } from '../entrance.js';
import { createStage } from '../stages.js';
import { createBeach } from '../beach.js';
import { createSpace } from '../space.js';
import { createTargets } from '../practice.js';
import { createBossMarks } from '../bosshp.js';
import { createWeather } from '../weather.js';
import { TROPHIES } from '../trophies.js';
import { createPost, patchTransparent } from '../post.js';
import { createMachine } from '../machine.js';
import { query } from '../url-params.js';
import { readText } from '../storage.js';
import { initActors } from './actors.js';
import { $, TOUCH } from '../dom.js';
import { MODELS } from './roster.js';
import { ball } from './state.js';

// ジャギー消し：ポストプロセスを使うときは SMAA（js/post.js）。画質「なし」で始めるときだけ、描画のアンチエイリアス
// 描画のアンチエイリアス（MSAA）は、ふつうの細かさの画面（パソコンの画面など）だけ。Retina の画面では、細かいのでいらない
//   （iPad で MSAA を使うと、画素が4倍になったのと同じくらい重い。古い iPad mini がカクカクした原因の1つ）
export let renderer;
export let scene;
export let camera;
// 画面の仕上げ（AO・Bloom・SMAA・ビネット）と画質（タブレットは iPad にキーボードをつけたときも「軽い」から）。URL：?quality=high|normal|light|off（?post=0 は off と同じ）
export let post;
export let world;
export let stadium;
export const replayBuffer = createReplay();
export let light; // 光（Phase 1：空の光・太陽と影・霧・露出。js/light.js）。キャラを入れかえたら、空の光の強さをつける
export let dayLight; // はれの 空と地面の光・太陽（キャラ選びの「スタジオの 光」：ゆうがた・よるでも キャラを はっきり）
export let ballView;
export const BALL_RADIUS = CONFIG.physics.ballRadius; // ボールの 見た目の 大きさ（でかボールの ときは js/stages.js が P.ballRadius を かえる）
export let landMarker;
export let marks; // バウンドのあとの輪（6つを使いまわす）
export let signs;
export let fx;
export let bus; // できごと係：試合の できごとを 演出に つたえる（js/events.js）
export let fever; // ラリー・フィーバー（js/fever.js）
let beach; // ビーチコートの 砂はま・海・小物（js/beach.js。はじめて えらんだときに 作る）
export let weather; // ハプニング天気の 動き（かぜ・あめ・かみなり：js/weather.js）
export let space; // うちゅうコートの 星空・地球・月の 地面（js/space.js。はじめて えらんだときに 作る）
export let stage; // コート・てんき（js/stages.js）。えらぶのは「コート＆てんき」の画面
export let trajectory; // 打ったボールの軌道（球種の色）
export let specials; // ひっさつ12種の 飛び方・見た目（js/specials.js）
export let entrance; // キャラの 登場・つつく（js/entrance.js）
export let targets; // れんしゅう「マトあて」の マト（js/practice.js）
export let bossMarks; // ⑤ ボス HP バトルの マト・いかりゾーン（js/bosshp.js）
// 育つスタジアム（js/flags.js）：トロフィーの 絵（旗・ずかんの 棚の 名札）と、とった トロフィー 1こに 1本の 観客席の 旗
let trophyArt;
export let standFlags;
// 画面ごとの「場所」（js/showcase.js）：キャラ選びの台座・タワー（クリアで 旗）・表彰台とカップ・ずかんの トロフィー棚。メニュー・タイトルの間だけ 出す
export let showcase;
export let machine; // なかまカプセルの マシン（台座の となり）
export let racketTrails; // ラケットの光の帯（自分・CPU）
// 足元の丸い影：足が地面についている感じを足す（ふたり。2回描く）。どの画質でもいつも出す（6-C）
//   こさは画質で：本物の影がない（いちばん軽い）＝こい・影はあるが AO（接地のうすい陰）がない＝中くらい・AO もある＝うすい
export let footShadows;
export const footShadowAlpha = () => {
  const q = CONFIG.post.quality[post.tier];
  const A = CONFIG.anim.blobAlpha;
  return q.shadows === false ? A.noShadow : q.ao ? A.ao : A.shadow;
};
export const view = { portrait: false };
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  post.setSize(w, h);
  camera.aspect = w / h;
  view.portrait = h > w;
  camera.fov = view.portrait ? 60 : 45;
  camera.updateProjectionMatrix();
  $('rotateHint').style.display = view.portrait && TOUCH ? 'block' : 'none';
}

// 足元の丸い影の板を2人分作る。中心から外へうすくなる絵を、地面すれすれに置く
function createFootShadows() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(10,20,30,0.55)');
  gradient.addColorStop(0.55, 'rgba(10,20,30,0.3)');
  gradient.addColorStop(1, 'rgba(10,20,30,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -24,
  });
  const geometry = new THREE.PlaneGeometry(CONFIG.anim.blobSize, CONFIG.anim.blobSize).rotateX(-Math.PI / 2);
  return [0, 1].map(() => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 0.01;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return mesh;
  });
}

export async function initScene() {
  const startQuality = query.get('quality') || readText('tennis.quality');
  renderer = new THREE.WebGLRenderer({
    antialias:
      (window.devicePixelRatio || 1) < 1.5 && (['off', 'lowest'].includes(startQuality) || query.get('post') === '0'),
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setFaceRenderer(renderer); // 顔の シール（VS-3）：顔を 正面から とる 係
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('app').appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  post = await createPost(renderer, scene, camera, {
    touch: TOUCH || navigator.maxTouchPoints > 1,
    force: query.get('post') === '0' ? 'off' : query.get('quality'),
  });
  world = createWorld(scene, MODELS);
  stadium = createStadium(scene, MODELS);
  initActors(); // 光の設定をキャラにもつけるため、createLight より先に作る
  light = await createLight(scene, renderer, world, { onTone: (t) => post.setTone(t) });
  dayLight = { hemi: { ...light.look.hemi }, sun: { ...light.look.sun } };
  ballView = createBall(scene);
  landMarker = createRing(scene, 0xffef5a, 0.4);
  marks = Array.from({ length: 6 }, () => createRing(scene, 0xffffff, 0.22));
  signs = createSigns(scene);
  fx = createEffects(scene);
  bus = createEvents();
  fever = createFever({
    scene,
    world,
    fx,
    sfx,
    events: bus,
    stadium,
    rallyEl: $('rally'),
    bannerEl: $('feverBanner'),
  });
  beach = createBeach({ scene, world });
  weather = createWeather({ scene, camera, renderer, world, fx, sfx });
  space = createSpace({ scene, world });
  stage = createStage({
    world,
    light,
    fx,
    stadium,
    beach,
    space,
    happen: weather,
    onChange: (k) => sfx.waves(k === 'beach'),
    onGround: (g) => sfx.ground(g),
  });
  trajectory = createTrajectory(scene);
  specials = createSpecials({ scene, ball, ballView, fx, sfx });
  entrance = createEntrance({ fx, sfx, spx: specials });
  entrance.init(new THREE.Vector3());
  targets = createTargets(scene);
  bossMarks = createBossMarks(scene);
  trophyArt = trophyAtlas(TROPHIES);
  standFlags = createStadiumFlags({ scene, art: trophyArt });
  light.patch(standFlags.mesh);
  showcase = createShowcase({
    scene,
    home: new THREE.Vector3(0, 0, HALF_L + 0.6),
    art: trophyArt,
    trophies: TROPHIES,
  });
  machine = createMachine({ scene, ped: new THREE.Vector3(0, showcase.pedTop, HALF_L + 0.6) });
  patchTransparent(showcase.root);
  light.patch(showcase.root);
  stadium.onLamp = (k) => sfx.lampOn(k); // よるの 照明塔が 点く「ガチャン」
  racketTrails = [createSwoosh(scene), createSwoosh(scene)];
  footShadows = createFootShadows();
  patchTransparent(scene); // 半とうめいの重ね方を、ポストプロセスのあり・なしでそろえる
  window.addEventListener('resize', resize);
  resize();
}
