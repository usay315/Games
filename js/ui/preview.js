// 台座に立つキャラの表示。キャラ選び・ずかん・お店などの画面で使う
// 横になぞると回り、つつくと動いてふきだしが出る
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L } from '../ball.js';
import { SHOW_POSE } from '../avatar.js';
import { $ } from '../dom.js';
import { me, setChar } from '../game/actors.js';
import { camera, bus, entrance } from '../game/scene-setup.js';
import { sel } from '../game/selection.js';
import { G } from '../game/state.js';
import { clearCourt } from './screen-flow.js';
import { placeOver } from './hud.js';

// 自分のキャラ（me）を、コートの自分の位置に立たせて見せる。触らない間は、ゆっくり左右に向きを変える
//   spin  なぞって回した角度（ラジアン）
//   drag  なぞり始めの位置・角度・時刻。指が離れているときは null
export const preview = {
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
  // キャラを入れかえる。quiet なら登場の動きをつけない
  // variant はずかんで見せるボスの姿。skin は色ちがいで、null なら元の色、省くと保存してある色を使う
  show(key, quiet = false, variant = null, skin = undefined) {
    entrance.stop();
    bubble.hide();
    me.pos.set(0, 0, HALF_L + 0.6);
    me.vel.set(0, 0, 0);
    me.target.copy(me.pos);
    setChar(me, key, variant, null, null, skin);
    if (!quiet) entrance.play(me);
    this.t = 0;
  },
  update(dt) {
    this.t += dt;
    if (!this.drag) this.spin *= Math.exp(-dt * 0.8); // 離すと、ゆっくり正面へもどる
    me.spinY = this.spin + Math.sin(this.t * 0.6) * CONFIG.screens.preview.sway;
    // 登場の動きが終わったら、ラケットを横に立てたポーズで止める。試合の構えでは、ラケットが顔にかかる
    if (!me.char.actName() && !entrance.busy) me.char.holdPose(SHOW_POSE, true);
  },
};
// 計算に使い回すベクトル
const pv1 = new THREE.Vector3();
const pv2 = new THREE.Vector3();
// 画面の点 (x, y) が、台座のキャラの上にあるか。小さい子の指でも当たるように、見た目より広くとる
export function overChar(x, y) {
  const r = me.char.root.position;
  const h = 1.8 * (me.size || 1) * (me.info.height || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  pv1.set(r.x, r.y, r.z).project(camera);
  pv2.set(r.x, r.y + h, r.z).project(camera);
  const bot = ((1 - pv1.y) / 2) * H;
  const top = ((1 - pv2.y) / 2) * H;
  const cx = ((pv1.x + 1) / 2) * W;
  const w = (bot - top) * 0.32 + 24;
  return y > top - 24 && y < bot + 12 && Math.abs(x - cx) < w;
}

// つついたときに頭の上に出るふきだし。CONFIG.entrance.poke.bubble 秒で消える
export const bubble = {
  t: 0,
  show(text) {
    const el = $('bubble');
    el.textContent = text;
    el.style.display = 'block';
    // 前の文字で測った幅を捨てる。placeOver が測り直す
    el._hw = 0;
    // 弾むアニメーションを最初からやり直す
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

export function initPreview() {
  $('free').addEventListener('pointerdown', (e) => {
    if (e.target === $('free')) preview.drag = { x: e.clientX, y: e.clientY, s: preview.spin, at: performance.now() };
  });
  window.addEventListener('pointermove', (e) => {
    if (preview.drag) preview.spin = preview.drag.s + (e.clientX - preview.drag.x) * 0.012;
  });
  window.addEventListener('pointerup', (e) => {
    const d = preview.drag;
    preview.drag = null;
    // つついたとみなすのは、指がほとんど動かず（10px 未満）、すぐ離したとき（0.45秒未満）だけ
    // なぞって回す操作と区別するため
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
}
