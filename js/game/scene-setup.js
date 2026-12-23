// three.js の土台。描画、シーン、カメラ、コート、ボール、演出の部品をここで作り、ほかのファイルが読みこむ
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

// export let のものは initScene が中身を入れる。それより前に使うと undefined になる
export let renderer;
export let scene;
export let camera;
// 画面の仕上げ（AO、Bloom、色の調整、ジャギー消し）と画質（js/post.js）
export let post;
export let world;
export let stadium;
export const replayBuffer = createReplay();
// 空の光、太陽、影、霧、露出（js/light.js）
export let light;
// 晴れのときの空と太陽の光。夕方や夜でも、台座のキャラをはっきり見せるために使う（js/game/portrait-light.js）
export let dayLight;
export let ballView;
// ふだんのボールの半径（m）。「でかボール」のときは CONFIG.physics.ballRadius のほうが変わる
export const BALL_RADIUS = CONFIG.physics.ballRadius;
// CPU の球が落ちる場所の輪
export let landMarker;
// バウンドの跡の輪。6つを使い回す
export let marks;
// コートの上の案内。ジャストの輪、レーン、サービスボックスの光（js/signs.js）
export let signs;
// 光、火花、揺れなどの演出（js/effects.js）
export let fx;
// 打球や得点などの出来事を、演出や画面に知らせる（js/events.js）
export let bus;
export let fever;
// 風、雨、雷（js/weather.js）
export let weather;
// 宇宙コートの星空と地面（js/space.js）。ビーチと同じく、最初に選んだときに中身を作る
export let space;
// コートと天気の切りかえ（js/stages.js）
export let stage;
// 打ったボールの軌道の線（js/trajectory.js）
export let trajectory;
// 必殺ショットの飛び方と見た目（js/specials.js）
export let specials;
// 台座に登場するときと、つつかれたときの動き（js/entrance.js）
export let entrance;
// マト当ての練習のマト（js/practice.js）
export let targets;
// ボス HP バトルのマトといかりゾーン（js/bosshp.js）
export let bossMarks;
// 取ったトロフィーの数だけ、観客席に旗が立つ（js/flags.js）
export let standFlags;
// メニューの背景に置く台座、タワー、表彰台、トロフィーの棚（js/showcase.js）。試合中は隠す
export let showcase;
// 台座の隣に置くカプセルのマシン（js/machine.js）
export let machine;
// ラケットの光の帯。自分、CPU の順
export let racketTrails;
// 足元の丸い影。自分、CPU の順。どの画質でも出し、足が地面についているように見せる。
// 本物の影や AO（物が接する所の陰）がある画質では、二重に暗くならないように薄くする
export let footShadows;
export const footShadowAlpha = () => {
  const q = CONFIG.post.quality[post.tier];
  const A = CONFIG.anim.blobAlpha;
  return q.shadows === false ? A.noShadow : q.ao ? A.ao : A.shadow;
};
// portrait は、画面が縦長なら true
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

// 足元の丸い影を2人分作る。中心から外へ薄くなる絵を、地面すれすれに置く。材質は2人で共通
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

// 描画の準備。キャラのモデル（loadRoster）を読んだあとに、js/main.js から1回だけ呼ぶ
export async function initScene() {
  createRenderer();
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  post = await createPost(renderer, scene, camera, {
    // キーボードをつけた iPad は (pointer: coarse) に当たらないので、触れる点の数でも見分ける
    touch: TOUCH || navigator.maxTouchPoints > 1,
    force: query.get('post') === '0' ? 'off' : query.get('quality'),
  });
  world = createWorld(scene, MODELS);
  stadium = createStadium(scene, MODELS);
  // createLight は、シーンにある物の材質に光の設定を付ける。キャラにも付くように、先に作っておく
  initActors();
  light = await createLight(scene, renderer, world, { onTone: (t) => post.setTone(t) });
  dayLight = { hemi: { ...light.look.hemi }, sun: { ...light.look.sun } };
  createMatchParts();
  createMenuPlaces();
  // 夜のコートで照明塔が点く音。k は何番目の塔か
  stadium.onLamp = (k) => sfx.lampOn(k);
  racketTrails = [createSwoosh(scene), createSwoosh(scene)];
  footShadows = createFootShadows();
  // 半透明の物の重なり方を、ポストプロセスの有無でそろえる
  patchTransparent(scene);
  window.addEventListener('resize', resize);
  resize();
}

function createRenderer() {
  const startQuality = query.get('quality') || readText('tennis.quality');
  // ジャギー消しは、ふつうは js/post.js が行う。描画側のアンチエイリアスは、ポストプロセスを使わない画質で始め、
  // かつ画面の画素が粗いときだけ使う。iPad のような細かい画面では、効果が小さいのに重い
  renderer = new THREE.WebGLRenderer({
    antialias:
      (window.devicePixelRatio || 1) < 1.5 && (['off', 'lowest'].includes(startQuality) || query.get('post') === '0'),
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  // キャラの顔の絵を、このレンダラーで描いて作る（js/face.js）
  setFaceRenderer(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('app').appendChild(renderer.domElement);
}

// 試合で使う物。ボール、コートの案内、演出、天気とコートの切りかえ、練習とボスのマト。
// 先に作った物をあとの物に渡すので、順番を変えない
function createMatchParts() {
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
  const beach = createBeach({ scene, world });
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
}

// メニューの背景に置く物と、観客席の旗
function createMenuPlaces() {
  // トロフィーの絵。観客席の旗と、ずかんの棚の両方で使う
  const trophyArt = trophyAtlas(TROPHIES);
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
}
