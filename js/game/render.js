// 毎フレームの描画。キャラ・ボール・演出・カメラの順に更新して、最後に画面へ描く
import * as THREE from 'three';
import { BENCH } from '../perf.js';
import { CONFIG } from '../config.js';
import { TYPE_COLOR } from '../characters.js';
import { tickFlags } from '../flags.js';
import { query } from '../url-params.js';
import { cap } from '../ui/capsule-screen.js';
import { paintRingTag } from '../ui/hints.js';
import { updateGuide, updateMessages } from '../ui/hud.js';
import { tourStep } from '../ui/menu-tour.js';
import { navi } from '../ui/navigator.js';
import { reporter } from '../ui/news-view.js';
import { preview, bubble } from '../ui/preview.js';
import { screens } from '../ui/screen-flow.js';
import { stepUpdate } from '../ui/update-check.js';
import { syncActor } from './actor-view.js';
import { me, cpu } from './actors.js';
import { updateFeed } from './ball-feeder.js';
import { updateCamera, cutin } from './camera.js';
import { demo } from './demo-match.js';
import { HIT_FEEL_ON, kimeWeight } from './feel.js';
import { updateSigns } from './just-timing.js';
import { playReplay } from './replay-view.js';
import {
  ballView,
  BALL_RADIUS,
  bossMarks,
  camera,
  entrance,
  fever,
  footShadowAlpha,
  footShadows,
  fx,
  landMarker,
  machine,
  marks,
  post,
  racketTrails,
  renderer,
  replayBuffer,
  showcase,
  specials,
  stadium,
  standFlags,
  targets,
  trajectory,
  weather,
  world,
} from './scene-setup.js';
import { kindColor } from './shot-kinds.js';
import { G, flow, PLAYING, ball } from './state.js';
import { foresee, ballDrawPos } from './swing-timing.js';

const CAPSULE = CONFIG.capsule;
const GOLD = 0xffd23f;
const DEMO = query.get('demo') !== '0'; // ?demo=0：タイトルのデモ試合を出さない（動作確認用）
const inPlay = () => ['rally', 'point'].includes(G.phase);

const now = () => performance.now() / 1000;
const trailA = new THREE.Vector3();
const trailB = new THREE.Vector3();
const spinAxis = new THREE.Vector3();
const sparkleAt = new THREE.Vector3();
let pedestalFor = null; // 台座の色を合わせてあるキャラ

// dt は実際の経過時間、gdt はスローや一時停止をかけたゲーム内の経過時間
export function render(dt, gdt) {
  const onTitle = flow.titleReady && G.phase === 'title' && screens.current === 'title';
  demo.update(gdt, DEMO && onTitle && !G.match && !screens.busy);
  if (flow.titleReady) stepUpdate(dt);

  const inMenu = G.phase === 'title' && !demo.on;
  updatePlaces(dt, inMenu);
  updateFeed(dt);
  if (G.phase === 'replay') playReplay(dt);
  else updateActors(dt, gdt, inMenu);

  const ballAt = ballDrawPos(gdt);
  recordReplay(ballAt);
  stadium.update(dt, now());
  targets.update(dt, now());
  bossMarks.update(dt, now(), cutin.blend > 0.05); // アップのあいだは、ボスの前に大きく映るのでかくす
  if (G.phase === 'over' && cutin.who && G.overT !== -1) {
    G.overT = -1;
    cutin.who.char.act('dance');
  }

  const look = updateBallView(dt, gdt, ballAt);
  updateRacketTrails(gdt);
  updateFootShadows(gdt);
  updateMarks(dt);
  const shot = G.special || G.counter; // 小さな玉の軌跡は、必殺ショットとミラクルカウンターだけ
  const shake = fx.update(
    gdt,
    ballAt,
    look.trail && ((shot && (inPlay() || G.phase === 'replay')) || demo.special),
    kindColor(ball.kind),
    dt,
  );
  trajectory.update(gdt, ball.p, inPlay() || G.phase === 'replay' || demo.live);
  if (HIT_FEEL_ON) world.net.update(gdt);

  updateCamera(dt, shake);

  if (G.match) {
    updateSigns(gdt);
    updateGuide();
  }
  fx.feel(gdt, ballAt, ball.v, (inPlay() || demo.live) && look.trail, kindColor(ball.kind), camera);
  fever.update(gdt, { ball: ball.p, who: G.hitter, live: G.live && G.phase === 'rally' });
  paintRingTag();
  post.render(dt, !BENCH && (PLAYING.includes(G.phase) || demo.on)); // 画質「じどう」は、試合とデモのあいだの速さで決める
  snapNewsPhoto();
  updateMessages(dt);
}

// メニューの背景の3D（台座・塔・表彰台・カプセルのマシン）と、旗・天気
function updatePlaces(dt, inMenu) {
  showcase.setVisible(inMenu);
  machine.setVisible(inMenu && ['capsule', 'menu'].includes(screens.current));
  tickFlags(dt);
  standFlags.update(dt);
  weather.update(dt, G.phase !== 'title' || demo.on); // 雨つぶや木の葉は、試合とデモのあいだだけ
  if (!inMenu) return;
  me.pos.y = showcase.pedTop;
  if (pedestalFor !== me.key) {
    pedestalFor = me.key;
    showcase.setTheme(TYPE_COLOR[me.info.type] || '#ff7a3d');
  }
  showcase.update(dt);
  machine.update(dt, now());
  tourStep(dt);
}

function updateActors(dt, gdt, inMenu) {
  foresee();
  if (inMenu) {
    entrance.pre(dt);
  } // 登場の動き。syncActor の前後で、位置と回転を足してもどす
  else entrance.stop();
  syncActor(me, gdt);
  if (inMenu) {
    entrance.post();
    bubble.update(dt);
  } else if (bubble.t > 0) bubble.hide();
  if (cap.on && cap.hide) me.char.root.visible = false; // カプセルが開くまで、台座は空にしておく
  if (inMenu) sparkleBestFriend(dt);
  navi.update(dt);
  syncActor(cpu, gdt);
}

// なかよしレベルが最高のキャラは、台座の上で金色に光る
function sparkleBestFriend(dt) {
  if (me.lv < CAPSULE.lv.aura || !me.char.root.visible || !(preview.on || cap.on)) return;
  if ((cap.aura -= dt) > 0) return;
  cap.aura = 0.16;
  sparkleAt.set(
    me.pos.x + (Math.random() - 0.5) * 0.9,
    me.pos.y + 0.2 + Math.random() * 1.6 * (me.info.height || 1),
    me.pos.z + (Math.random() - 0.5) * 0.6,
  );
  specials.sparkle(sparkleAt, GOLD, 2, 0.7);
}

// リプレイ用に、このフレームの姿勢とボールを残す（必殺ショットの決めポーズで止まっているあいだは残さない）
function recordReplay(ballAt) {
  if (!inPlay() || kimeWeight(me) > 0) return;
  replayBuffer.record({
    t: G.clock,
    b: ballAt.toArray(),
    bk: ball.kind,
    me: me.char.snapshot(),
    cpu: cpu.char.snapshot(),
    sx: specials.snapshot(),
  });
}

// ボールの大きさ・つぶれ・回転・影。必殺ショットの見た目（js/specials.js の view）を返す
function updateBallView(dt, gdt, ballAt) {
  const { mesh, shadow } = ballView;
  const look = specials.view(gdt, ballAt);

  G.squash = Math.max(0, (G.squash || 0) - dt); // 打った瞬間につぶれる
  const squash = (G.squash / (G.squashT || 0.12)) * (G.squashK ?? 1);
  const size = CONFIG.physics.ballRadius / BALL_RADIUS; // ハプニング「でかボール」で大きくなる
  mesh.scale.set((1 + 0.6 * squash) * size, Math.max(0.3, 1 - 0.45 * squash) * size, (1 + 0.6 * squash) * size);
  if (look.scale !== 1) mesh.scale.multiplyScalar(look.scale);

  const seeThrough = look.alpha < 0.99;
  if (seeThrough !== mesh.material.transparent) {
    mesh.material.transparent = seeThrough;
    mesh.material.needsUpdate = true;
    if (!seeThrough) mesh.material.opacity = 1;
  }
  if (seeThrough) mesh.material.opacity = look.alpha;
  mesh.visible = shadow.visible = look.visible;
  mesh.position.copy(ballAt).setY(ballAt.y + look.lift);

  const spin = ball.w.length();
  if (spin > 1) mesh.rotateOnWorldAxis(spinAxis.copy(ball.w).divideScalar(spin), Math.min(spin * 0.075, 26) * gdt);

  shadow.position.set(ballAt.x, 0.012, ballAt.z);
  shadow.scale.setScalar((1 + ball.p.y * 0.15) * look.scale * size);
  return look;
}

// ラケットの光の帯。リプレイでは出さない
function updateRacketTrails(gdt) {
  [me, cpu].forEach((a, i) => {
    if (G.phase === 'replay') {
      racketTrails[i].hide();
      return;
    }
    a.char.racketEnds(trailA, trailB);
    const color = a.gRd?.trail ?? (a.lv >= CAPSULE.lv.gold ? GOLD : kindColor(ball.kind));
    racketTrails[i].update(gdt, a.char.sinceHit(), trailA, trailB, color);
  });
}

// 足元の丸い影。とび上がると小さくなる
function updateFootShadows(gdt) {
  footShadows[0].material.opacity = footShadowAlpha(); // 材質は2人で共通
  [me, cpu].forEach((a, i) => {
    const shadow = footShadows[i];
    const p = a.char.root.position;
    shadow.visible = a.char.root.visible !== false;
    shadow.position.set(p.x, 0.01, p.z);
    shadow.scale.setScalar(Math.max(0.5, 1 - (p.y * 0.35) / a.size) * a.size);
    if (a.slowT > 0 && G.phase !== 'replay') specials.dizzy(a.role, p, p.y + 1.85 * a.size, gdt); // よろけているときは、頭の上に星
    // きょだいなボスは、走ると砂ぼこりが上がる
    const steps = CONFIG.variants[a.variant]?.steps;
    if (steps && shadow.visible && Math.hypot(a.vel.x, a.vel.z) > 1.5 && (a.stepT += gdt) > steps.every) {
      a.stepT = 0;
      fx.bounce(p.x, p.z, steps.vy);
    }
  });
}

// バウンドのあと（少しずつ消える）と、落ちる場所の輪
function updateMarks(dt) {
  for (const m of marks) {
    if (!m.visible) continue;
    m.userData.life -= dt;
    m.material.opacity = Math.max(0, m.userData.life / 1.2) * 0.8;
    if (m.userData.life <= 0) m.visible = false;
  }
  landMarker.scale.setScalar(1 + Math.sin(performance.now() / 120) * 0.08);
}

// ミラクル新聞の写真：得点した人のアップになったところを撮る。
// 描いた直後でないと canvas の中身が消えているので、post.render のあとに呼ぶ
function snapNewsPhoto() {
  if (!reporter.want || G.phase !== 'point' || !G.closeUp || !cutin.who) return;
  if (cutin.blend > 0.85 && G.closeUp.t >= CONFIG.cutin.start + CONFIG.news.snap) reporter.snap(renderer.domElement);
}
