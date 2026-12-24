// 対戦の3D。地図、駒、店、カメラなどの部品を組み立て、毎フレーム動かして描く。
// 画面の側（play.js など）は、ここで返す操作だけを使って、ルールの出来事を3Dで見せる
import * as THREE from 'three';
import { PLAYER_COLORS } from '../characters.js';
import { distancesFrom } from '../rules/paths.js';
import { easeOutBack, linear } from './animation.js';
import { PORTRAIT_ASPECT, createCameraControl } from './camera-control.js';
import { createDestinationMarks } from './destination-marks.js';
import { createDice } from './dice.js';
import { createFrameLoop } from './frame-loop.js';
import { createGoalFlag, createGoalRoulette } from './goal-marker.js';
import { createGraphicsQuality } from './graphics-quality.js';
import { createLandmarkMeshes } from './landmark-meshes.js';
import { createLighting } from './lighting.js';
import { createMoneyBags } from './money-bags.js';
import { CONFETTI_COLORS, createParticles } from './particles.js';
import { createPestToken } from './pest-token.js';
import { createPointerControl } from './pointer-control.js';
import { createRainbowTrain } from './rainbow-train.js';
import { createSeasonWeather } from './season-weather.js';
import { layoutShops } from './shop-layout.js';
import { createShopMeshes } from './shop-meshes.js';
import { createStageContext } from './stage-context.js';
import { createTokenMoves } from './token-moves.js';
import { createTokens } from './tokens.js';
import { createTownStars } from './town-stars.js';
import { createVolcanoSmoke } from './volcano-smoke.js';

const { clamp } = THREE.MathUtils;

// url はデータのファイルに付ける版（?v=…）、font は地図の名札の書体、dieSkin はさいころの色
export async function createStage(canvas, game, mapData, { url = '', font, dieSkin = null } = {}) {
  const context = await createStageContext(canvas, game, mapData, { url, font });
  const { state, board, renderer, scene, camera, map, projection, animation } = context;
  // 画面の側が入れる関数。onTap(x, y) は地図のタップ、onFrame(time) は毎フレーム
  const handlers = { onTap: null, onFrame: null };

  // 部品は、作った順にシーンへ入る。半透明のものの重なり方が変わるので、順番を入れかえない
  const lighting = createLighting(context);
  const cameraControl = createCameraControl(context, lighting);
  const pointerControl = createPointerControl(canvas, cameraControl, (x, y) => handlers.onTap?.(x, y));
  const shopLayout = layoutShops(context);
  const { shopFrames } = shopLayout;
  const shops = createShopMeshes(context, shopLayout);
  const townStars = createTownStars(context);
  const landmarkMeshes = createLandmarkMeshes(context, cameraControl);
  const volcanoSmoke = createVolcanoSmoke(context, landmarkMeshes.landmarks);
  const playerTokens = await createTokens(context);
  const { tokens } = playerTokens;
  const rainbowTrain = createRainbowTrain(context);
  const pestToken = createPestToken(context, tokens);
  const goalFlag = createGoalFlag(context);
  const moneyBags = createMoneyBags(context);
  const destinationMarks = createDestinationMarks(context, cameraControl);
  const particles = createParticles(context);
  const seasonWeather = createSeasonWeather(context, cameraControl);
  const dice = createDice(context, dieSkin);
  const spinRoulette = createGoalRoulette(context, cameraControl);
  const tokenMoves = createTokenMoves(context, { tokens, moneyBags, cameraControl });

  const quality = createGraphicsQuality({ low: context.low, sun: lighting.sun, onResize: resize });

  // ---------- 毎フレーム ----------

  const frameLoop = createFrameLoop({
    quality,
    update,
    draw,
    isActive: () =>
      animation.isRunning() || pointerControl.isTouching() || dice.isVisible() || cameraControl.isMoving(),
    onFrame: (time) => handlers.onFrame?.(time),
  });

  function update(dt, time) {
    animation.update(dt);
    volcanoSmoke?.update(dt);
    playerTokens.update(dt);
    rainbowTrain.update(time);
    pestToken.update(dt);
    goalFlag.update(time);
    townStars.update(time);
    moneyBags.update(time);
    destinationMarks.update(time);
    particles.update(dt);
    cameraControl.update(dt);
    seasonWeather.update(time);
    map.update(dt, cameraControl.center, cameraControl.distance);
    // 名札は、近くでは大きく、遠くでは小さくする。背の低い画面では、読めるように全体を大きくする
    const labelZoom = clamp(1.25 - cameraControl.distance / 320, 0.62, 1.1);
    map.labelSize(labelZoom * clamp(620 / canvas.clientHeight, 1, 1.55));
  }

  function draw() {
    shops.packVisible();
    renderer.info.reset();
    lighting.updateShadows(cameraControl.distance);
    renderer.clear();
    renderer.render(scene, camera);
    dice.draw();
  }

  function resize() {
    const width = canvas.clientWidth || innerWidth;
    const height = canvas.clientHeight || innerHeight;
    const aspect = width / height;
    const isPortrait = aspect < PORTRAIT_ASPECT;
    renderer.setPixelRatio(quality.pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = aspect;
    camera.fov = isPortrait ? 46 : 38;
    camera.updateProjectionMatrix();
    dice.resize(aspect, isPortrait);
  }

  // ---------- いくつかの部品にまたがる動き ----------

  // 県や国を、店をいちばん多く持つプレイヤーの色で塗る。isInstant が true なら、すぐに塗りかえる
  function repaint(areaId, isInstant) {
    const owner = game.areaOwner(areaId);
    map.paint(areaId, owner >= 0 ? PLAYER_COLORS[owner] : null, 0.6, isInstant);
  }

  // 店が建つ、または育つ。from は、はじめの大きさの割合
  async function popShop(shopId, from = 0) {
    await animation.tween(420, (t) => shops.setShop(shopId, from + (1 - from) * easeOutBack(t)), linear);
    shops.setShop(shopId);
    landmarkMeshes.syncOwners();
    const landmark = landmarkMeshes.landmarkOfShop(shopId);
    if (landmark) landmarkMeshes.bounce(landmark);
    const { p, up } = shopFrames[shopId];
    particles.spray({ ...cameraControl.axes, p, up }, 14, { colors: CONFETTI_COLORS });
  }

  // 新しい線路が開通する。線路のマスを1つずつ出す
  async function openLine(planIndex) {
    map.showLine(planIndex);
    for (const node of map.planNodes(planIndex)) {
      await animation.tween(190, (t) => map.putDisc(node, easeOutBack(t)), linear);
      map.putDisc(node, 1);
      particles.spray(map.nodeFrame[node.i], 8, { colors: CONFETTI_COLORS });
    }
  }

  // 出来事 rainbow を見せる
  async function rainbow(act, event) {
    await rainbowTrain.play(act, event);
    if (act === 'come') {
      particles.spray(map.nodeFrame[event.at], 40, { colors: CONFETTI_COLORS, speed: 12, life: 1.6 });
    }
  }

  function setSeason(month) {
    map.season(month);
    seasonWeather.setMonth(month);
  }

  // 全部を、今の対戦の状態に合わせる。始めるときと、途中から再開するときに使う
  function sync() {
    landmarkMeshes.syncOwners();
    board.shops.forEach((_, shopId) => shops.setShop(shopId));
    Object.keys(map.ranges).forEach((areaId) => repaint(areaId, true));
    townStars.sync();
    moneyBags.sync();
    state.players.forEach((player) => playerTokens.rest(player.i, true));
    pestToken.sync();
    goalFlag.sync();
    rainbowTrain.sync();
    map.season(state.month, true);
    seasonWeather.setMonth(state.month);
  }

  function dispose() {
    frameLoop.stop();
    window.removeEventListener('resize', resize);
    pointerControl.dispose();
    animation.finishAll();
    scene.traverse((object) => {
      // キャラのモデルは、次の対戦でも使い回す
      if (!(object.isMesh || object.isPoints) || object.isSkinnedMesh) return;
      object.geometry.dispose();
      for (const material of [object.material].flat()) {
        material.map?.dispose();
        material.dispose();
      }
    });
    renderer.renderLists.dispose();
  }

  // ---------- 開始 ----------

  window.addEventListener('resize', resize);
  quality.apply();
  lighting.collectSmallCasters([landmarkMeshes.material, shops.buildingMaterial]);
  cameraControl.look(board.nodes[state.players[0].at], { now: true });
  sync();
  frameLoop.start();

  return {
    // 部品と状態
    map,
    geo: projection,
    camera,
    renderer,
    handlers,
    tokens,
    pest: pestToken.pest,
    landmarks: landmarkMeshes.landmarks,
    stats: frameLoop.stats,
    viewRange: projection.view,
    confettiColors: CONFETTI_COLORS,
    // 時間
    tween: animation.tween,
    wait: animation.wait,
    get speed() {
      return animation.speed;
    },
    set speed(value) {
      animation.speed = value;
    },
    // カメラ
    look: cameraControl.look,
    fit: cameraControl.fit,
    lookAtPlayer: (playerIndex, options) =>
      cameraControl.look(tokens[playerIndex].pos, {
        dist: projection.view.start,
        pitch: projection.view.pitch,
        ...options,
      }),
    setOffset: cameraControl.setOffset,
    // 紙の画面に隠れないように、見る所を画面の中心からずらす。引数なしで元に戻す
    shift: (x = 0, y = 0) => cameraControl.setShift(x, y),
    project: cameraControl.project,
    nearest: cameraControl.nearestNode,
    // さいころと駒
    roll: dice.roll,
    hideDice: dice.hide,
    travel: tokenMoves.travel,
    fly: tokenMoves.fly,
    rest: playerTokens.rest,
    settleAll: playerTokens.restAll,
    hop: playerTokens.hop,
    // プレイヤーの駒の場所と向き。粒を出すときなどに使う
    tokenFrame: (playerIndex) => ({
      p: tokens[playerIndex].pos.clone(),
      up: tokens[playerIndex].up,
      east: cameraControl.axes.east,
      north: cameraControl.axes.north,
    }),
    // カラッポンとにじいろ列車
    pestTo: pestToken.jumpTo,
    setPest: pestToken.sync,
    setRainbow: rainbowTrain.sync,
    rainbow,
    rainbowNode: rainbowTrain.currentNode,
    // 店とまち
    popShop,
    setShop: shops.setShop,
    shopFrame: (shopId) => shopFrames[shopId],
    syncStars: townStars.sync,
    repaint,
    openLine,
    // ランドマーク
    markOf: landmarkMeshes.landmarkOf,
    markAt: landmarkMeshes.landmarkAt,
    bounce: landmarkMeshes.bounce,
    // 目的地と行き先
    setGoal: goalFlag.sync,
    roulette: spinRoulette,
    setMarks: destinationMarks.setMarks,
    setPath: destinationMarks.setPath,
    distFrom: (node) => distancesFrom(board, node),
    // 飾り
    syncBags: moneyBags.sync,
    spray: particles.spray,
    season: setSeason,
    weather: seasonWeather.setMonth,
    // 全体
    sync,
    setGraphics: quality.apply,
    graphics: quality.summary,
    dispose,
  };
}
