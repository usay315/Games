// 試合前の「VS」の画面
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

// VS に出す全身の絵。ふつうは起動時に撮った絵（js/portraits.js）を使うが、その絵にはギアがない
// ギアをつけているキャラは、試合用のモデルを撮影用のシーンへ一時的に移して撮る
// vsArts は撮った絵の控え。同じキャラ・利き手・色・ギアの組み合わせなら使い回す
const vsArts = new Map();
const vsScene = new THREE.Scene();
const vsCam = new THREE.PerspectiveCamera(30, 0.75, 0.1, 50);
const vsZero = new THREE.Vector3();
let vsRT = null;
// ギアをつけたキャラの絵を撮って put(url) に渡す。ギアをつけていなければ何もしない
function vsArt(a, put) {
  const g = a.gear;
  if (!g || (g.racket === 'std' && g.shoes === 'std') || !a.char) return;
  const k = `${a.key}.${a.hand}.${a.variant || a.skin || ''}.${g.racket}.${g.shoes}`;
  if (vsArts.has(k)) {
    put(vsArts.get(k));
    return;
  }
  // くつのモデルの読みこみを1.5秒まで待つ。間に合わなければいったん撮り、そろってから撮り直す
  // 控えに残すのは、くつがそろった絵だけ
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
    // 試合が始まったら撮らない。撮影のためにキャラを動かすと、試合の画面が乱れる
    if (G.phase !== 'vs') return;
    try {
      const url = vsShoot(a);
      if (!url) return;
      put(url);
      if (full) {
        vsArts.set(k, url);
        // 控えは8枚まで。古いものから捨てる
        if (vsArts.size > 8) vsArts.delete(vsArts.keys().next().value);
      }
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

// キャラを撮影用のシーンに移して撮り、元の親・位置・向き・大きさにもどす。画像の URL を返す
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
  // 左ききは scale.x が負（鏡うつし）。そのまま撮るので、絵を左右反転しなくてよい
  R.scale.set(Math.sign(sc.x) || 1, 1, 1);
  let url;
  try {
    // 「きょだい」のキャラも、枠に入るようにふつうの大きさで撮る
    ch.setSize?.(1);
    ch.holdPose(SHOW_POSE);
    ch.setFace?.('happy', 0.9);
    // ポーズが決まるまで、約0.8秒分進める
    for (let i = 0; i < 50; i++) ch.update(1 / 60, { vel: vsZero, ball: vsCam.position, rally: false, time: i / 60 });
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

// 縦横 k 倍の大きさで描き、k×k 画素を1画素にまとめて、ふちをなめらかにする
// 薄い色がつぶれないように、使える端末では浮動小数の画像に描き、最後に sRGB へ直す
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
  // リニアの明るさ（0〜1）から sRGB（0〜255）へ
  const enc = (v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let al = 0;
      for (let j = 0; j < k; j++) {
        for (let i = 0; i < k; i++) {
          // 読みとった画素は下の行から並んでいる
          const o = ((h - 1 - (y * k + j)) * w + x * k + i) * 4;
          r += buf[o];
          g += buf[o + 1];
          b += buf[o + 2];
          al += buf[o + 3];
        }
      }
      const q = (y * W + x) * 4;
      if (al <= 0) {
        D[q + 3] = 0;
        continue;
      }
      // 色には透明度がかかっているので、透明度の合計で割る
      D[q] = enc(r / al);
      D[q + 1] = enc(g / al);
      D[q + 2] = enc(b / al);
      D[q + 3] = Math.round(255 * Math.min(1, (al * u) / (k * k)));
    }
  }
  cx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

// VS の画面を出し、2.3秒たったら done を呼ぶ
export function showVS(done) {
  const side = (a, img, nm, box) => {
    $(img).src = portraits[a.key]?.body || '';
    $(img).classList.toggle('flip', a.hand === 'L');
    $(nm).innerHTML =
      `${a.name}${a.lv > 1 ? `<i class="lv${a.lv >= CAPSULE.lv.gold ? ' gd' : ''}">Lv${a.lv}</i>` : ''}<small>${a.info.type}${a === cpu ? `・${play.cpuLevel.vs || `CPU ${play.cpuLevel.label}`}` : ''}</small>${
        a.gear && gearChips(a.gear) ? `<span class="gchs">${gearChips(a.gear, true)}</span>` : ''
      }`;
    const look = a.variant || a.skin; // ボスか色ちがい
    for (const v of Object.keys(CONFIG.variants)) $(img).classList.toggle(`v-${v}`, look === v);
    $(box).style.background = look ? CONFIG.variants[look].vs : `#${new THREE.Color(a.info.shirt).getHexString()}`;
    vsArt(a, (url) => {
      // ギアつきの絵に差しかえる。利き手と色は絵に入っているので、CSS での反転と色づけを外す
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
  setTimeout(() => sfx.vsSlash(), 110); // ななめの帯が切りこむ音
  setTimeout(() => {
    // VS の絵が割れて、自分のうしろの低い位置から、試合のカメラへ上がっていく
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
  // 光とカメラは js/portraits.js の全身の絵と同じにする
  vsScene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.3));
  {
    const s = new THREE.DirectionalLight(0xffffff, 1.5);
    s.position.set(1.5, 3, -4);
    vsScene.add(s);
  }
  vsCam.position.set(0.7, 1.05, -4.4);
  vsCam.lookAt(0, 0.88, 0);
}
