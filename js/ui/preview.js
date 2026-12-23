// 台座のキャラの表示。回す・つつく・ふきだし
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

// キャラ選びの3D：自分のキャラを コートの自分の場所に立たせて、ゆっくり左右に向きをかえる。画面のあいた所を ゆびで よこに なぞると回る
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
// 画面の (x, y) が 台座の キャラの 上か（足から 頭までの たての はばと、その 半分ほどの よこはば。小さい子の 指でも 当たるよう 広め）
const pv1 = new THREE.Vector3();
const pv2 = new THREE.Vector3();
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

// つつくと 出る ふきだし（キャラの 頭の上。CONFIG.entrance.poke.bubble 秒）
export const bubble = {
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
}
