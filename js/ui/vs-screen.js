// 試合前の「VS」画面
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { SHOW_POSE } from '../avatar.js';
import { sfx } from '../sound.js';
import { shatter, vsLayout } from '../transitions.js';
import { $ } from '../dom.js';
import { me, cpu } from '../game/actors.js';
import { director } from '../game/camera.js';
import { portraits } from '../game/roster.js';
import { renderer } from '../game/scene-setup.js';
import { G, play } from '../game/state.js';
import { gearChips } from './gear-popup.js';

const CAPSULE = CONFIG.capsule;

// VS の 全身の 絵（G-3）：はじめに 撮った 絵（makePortraits）は ギア なし。ギアを もつ ときは、試合の キャラ
//   （ギアの ラケット・くつを もう もって いる）を ゲームの 描き係で その場で 撮る。同じ キャラ・ギアは 1回だけ（vsArts）
//   撮る あいだ（1つの 処理の 中）だけ キャラを 写真の 場（光は makePortraits と 同じ）に うつして、すぐ もどす
const vsArts = new Map();
const vsScene = new THREE.Scene();
const vsCam = new THREE.PerspectiveCamera(30, 0.75, 0.1, 50);
const vsZero = new THREE.Vector3();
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

export function vsShoot(a) {
  const ch = a.char;
  const R = ch.root;
  const par = R.parent;
  const pos = R.position.clone();
  const rot = R.rotation.y;
  const sc = R.scale.clone();
  const k = Math.abs(sc.y) || 1;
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
  const fl = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
  const w = W * k;
  const h = H * k;
  if (!vsRT) vsRT = new THREE.WebGLRenderTarget(w, h, { type: fl ? THREE.FloatType : THREE.UnsignedByteType });
  const prevT = renderer.getRenderTarget();
  const prevC = renderer.getClearColor(new THREE.Color());
  const prevA = renderer.getClearAlpha();
  renderer.setRenderTarget(vsRT);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(sc, cam);
  const buf = fl ? new Float32Array(w * h * 4) : new Uint8Array(w * h * 4);
  const u = fl ? 1 : 1 / 255;
  renderer.readRenderTargetPixels(vsRT, 0, 0, w, h, buf);
  renderer.setRenderTarget(prevT);
  renderer.setClearColor(prevC, prevA);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(W, H);
  const D = img.data;
  const enc = (v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let al = 0;
      for (let j = 0; j < k; j++) {
        for (let i = 0; i < k; i++) {
          const o = ((h - 1 - (y * k + j)) * w + x * k + i) * 4;
          r += buf[o];
          g += buf[o + 1];
          b += buf[o + 2];
          al += buf[o + 3];
        }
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
  }
  cx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

export function showVS(done) {
  const side = (a, img, nm, box) => {
    $(img).src = portraits[a.key]?.body || '';
    $(img).classList.toggle('flip', a.hand === 'L');
    $(nm).innerHTML =
      `${a.name}${a.lv > 1 ? `<i class="lv${a.lv >= CAPSULE.lv.gold ? ' gd' : ''}">Lv${a.lv}</i>` : ''}<small>${a.info.type}${a === cpu ? `・${play.cpuLevel.vs || `CPU ${play.cpuLevel.label}`}` : ''}</small>${
        a.gear && gearChips(a.gear) ? `<span class="gchs">${gearChips(a.gear, true)}</span>` : ''
      }`; // ギア（G-2b：じぶんも CPU も）
    const look = a.variant || a.skin; // いろちがい（K-1）も 絵の 色と うしろの 色を かえる
    for (const v of Object.keys(CONFIG.variants)) $(img).classList.toggle(`v-${v}`, look === v);
    $(box).style.background = look ? CONFIG.variants[look].vs : `#${new THREE.Color(a.info.shirt).getHexString()}`; // ボスは金・むらさき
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
  const vsEl = $('vs');
  const variant = cpu.variant || '';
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
        new THREE.Vector3(me.pos.x * 0.5, VC.y, me.pos.z + VC.back),
        new THREE.Vector3(me.pos.x * 0.3, VC.lookY, me.pos.z - VC.ahead),
        VC,
      );
    }
    vsEl.className = 'vsBox';
    done();
  }, 2300);
}

export function initVsScreen() {
  vsScene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.3));
  {
    const s = new THREE.DirectionalLight(0xffffff, 1.5);
    s.position.set(1.5, 3, -4);
    vsScene.add(s);
  }
  vsCam.position.set(0.7, 1.05, -4.4);
  vsCam.lookAt(0, 0.88, 0);
}
