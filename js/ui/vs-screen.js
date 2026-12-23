// 試合前の「VS」の画面
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { SHOW_POSE } from '../avatar.js';
import { MY } from '../mychar.js';
import { sfx } from '../sound.js';
import { shatter, vsLayout } from '../transitions.js';
import { $ } from '../dom.js';
import { me, cpu } from '../game/actors.js';
import { director } from '../game/camera.js';
import { record } from '../game/profile.js';
import { portraits } from '../game/roster.js';
import { renderer } from '../game/scene-setup.js';
import { G, play } from '../game/state.js';
import { gearChips } from './gear-popup.js';

const CAPSULE = CONFIG.capsule;

// VS に出す全身の絵。ふつうは起動時に撮った絵（js/portraits.js）を使うが、その絵にはギアがない
// ギアをつけているキャラは、試合用のモデルを撮影用のシーン（studio）へ一時的に移して撮る
const studio = new THREE.Scene();
const studioCam = new THREE.PerspectiveCamera(30, 0.75, 0.1, 50);
const STILL = new THREE.Vector3();
// 絵の大きさ。縦横 ART_SCALE 倍で描いてから縮めて、ふちをなめらかにする
const ART_W = 270;
const ART_H = 360;
const ART_SCALE = 2;
let artTarget = null;
// 撮った絵の控え。同じキャラ・利き手・色・ギアの組み合わせなら使い回す
const artCache = new Map();

// 控えは8枚まで。古いものから捨てる
function keepArt(key, url) {
  artCache.set(key, url);
  if (artCache.size > 8) artCache.delete(artCache.keys().next().value);
}

// ギアをつけたキャラの絵を撮って put(url) に渡す。ギアをつけていなければ何もしない
function gearArt(a, put) {
  const gear = a.gear;
  if (!gear || (gear.racket === 'std' && gear.shoes === 'std') || !a.char) return;
  // マイせんしゅは作りなおすと見た目が変わるので、見た目も名前に入れる
  const myLook = a.key === MY ? JSON.stringify(record.my.look) : '';
  const key = `${a.key}.${a.hand}.${a.variant || a.skin || ''}.${gear.racket}.${gear.shoes}.${myLook}`;
  if (artCache.has(key)) {
    put(artCache.get(key));
    return;
  }
  // くつのモデルの読みこみを1.5秒まで待つ。間に合わなければいったん撮り、そろってから撮り直す
  // 控えに残すのは、くつがそろった絵だけ
  const ready = a.gearReady || Promise.resolve();
  let complete = false;
  const markComplete = () => {
    complete = true;
  };
  ready.then(markComplete, markComplete);
  const shoot = () => {
    // 試合が始まったら撮らない。撮影のためにキャラを動かすと、試合の画面が乱れる
    if (G.phase !== 'vs') return;
    try {
      const url = vsShoot(a);
      if (!url) return;
      put(url);
      if (complete) keepArt(key, url);
    } catch (e) {
      console.warn('VS の絵：', e?.message || e);
    }
  };
  Promise.race([ready, new Promise((r) => setTimeout(r, 1500))])
    .catch(() => {})
    .then(() => {
      shoot();
      if (!complete) ready.then(shoot, () => {});
    });
}

// キャラを撮影用のシーンに移して撮り、元の親・位置・向き・大きさにもどす。画像の URL を返す
export function vsShoot(a) {
  const ch = a.char;
  const root = ch.root;
  const parent = root.parent;
  const pos = root.position.clone();
  const angle = root.rotation.y;
  const scale = root.scale.clone();
  const size = Math.abs(scale.y) || 1;
  parent?.remove(root);
  studio.add(root);
  root.position.set(0, 0, 0);
  root.rotation.y = 0;
  // 左ききは scale.x が負（鏡うつし）。そのまま撮るので、絵を左右反転しなくてよい
  root.scale.set(Math.sign(scale.x) || 1, 1, 1);
  let url;
  try {
    // 「きょだい」のキャラも、枠に入るようにふつうの大きさで撮る
    ch.setSize?.(1);
    ch.holdPose(SHOW_POSE);
    ch.setFace?.('happy', 0.9);
    // ポーズが決まるまで、約0.8秒分進める
    for (let i = 0; i < 50; i++) {
      ch.update(1 / 60, { vel: STILL, ball: studioCam.position, rally: false, time: i / 60 });
    }
    url = shootStudio();
  } finally {
    studio.remove(root);
    parent?.add(root);
    ch.setSize?.(size);
    root.position.copy(pos);
    root.rotation.y = angle;
    root.scale.copy(scale);
    ch.holdPose(null);
  }
  return url;
}

function shootStudio() {
  const { pixels, unit } = renderStudio(ART_W * ART_SCALE, ART_H * ART_SCALE);
  const cv = document.createElement('canvas');
  cv.width = ART_W;
  cv.height = ART_H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(ART_W, ART_H);
  shrinkPixels(pixels, unit, img.data);
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

// 撮影用のシーンを描いて、画素を読みとる。unit は、画素の値に掛けると 0〜1 になる数
// 薄い色がつぶれないように、使える端末では浮動小数の画像に描く
function renderStudio(w, h) {
  const float = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
  if (!artTarget) {
    artTarget = new THREE.WebGLRenderTarget(w, h, { type: float ? THREE.FloatType : THREE.UnsignedByteType });
  }
  const prevTarget = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(artTarget);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(studio, studioCam);
  const pixels = float ? new Float32Array(w * h * 4) : new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(artTarget, 0, 0, w, h, pixels);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  return { pixels, unit: float ? 1 : 1 / 255 };
}

// リニアの明るさ（0〜1）から sRGB（0〜255）へ
const toSrgb = (v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));

// 縦横 ART_SCALE 画素ずつを1画素にまとめ、sRGB に直して out（ART_W×ART_H の画像）に書く
function shrinkPixels(pixels, unit, out) {
  const n = ART_SCALE;
  const w = ART_W * n;
  const h = ART_H * n;
  for (let y = 0; y < ART_H; y++) {
    for (let x = 0; x < ART_W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let alpha = 0;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          // 読みとった画素は下の行から並んでいる
          const from = ((h - 1 - (y * n + j)) * w + x * n + i) * 4;
          r += pixels[from];
          g += pixels[from + 1];
          b += pixels[from + 2];
          alpha += pixels[from + 3];
        }
      }
      const to = (y * ART_W + x) * 4;
      if (alpha <= 0) {
        out[to + 3] = 0;
        continue;
      }
      // 色には透明度がかかっているので、透明度の合計で割る
      out[to] = toSrgb(r / alpha);
      out[to + 1] = toSrgb(g / alpha);
      out[to + 2] = toSrgb(b / alpha);
      out[to + 3] = Math.round(255 * Math.min(1, (alpha * unit) / (n * n)));
    }
  }
}

// 名前・なかよしレベル・タイプと、つけているギア。相手には CPU の強さも書く
function vsLabel(a) {
  const level = a.lv > 1 ? `<i class="lv${a.lv >= CAPSULE.lv.gold ? ' gd' : ''}">Lv${a.lv}</i>` : '';
  const strength = a === cpu ? `・${play.cpuLevel.vs || `CPU ${play.cpuLevel.label}`}` : '';
  const chips = gearChips(a.gear, true);
  return `${a.name}${level}<small>${a.info.type}${strength}</small>${chips ? `<span class="gchs">${chips}</span>` : ''}`;
}

// 片側に、キャラの絵と名前を出す。id は板の id（vsMe か vsCpu）
function paintSide(a, id) {
  const img = $(`${id}Img`);
  const look = a.variant || a.skin; // ボスか色ちがい
  const tint = (name) => {
    for (const v of Object.keys(CONFIG.variants)) img.classList.toggle(`v-${v}`, name === v);
  };
  img.src = portraits[a.key]?.body || '';
  img.classList.toggle('flip', a.hand === 'L');
  $(`${id}Name`).innerHTML = vsLabel(a);
  tint(look);
  $(id).style.background = look ? CONFIG.variants[look].vs : `#${new THREE.Color(a.info.shirt).getHexString()}`;
  gearArt(a, (url) => {
    // ギアつきの絵に差しかえる。利き手と色は絵に入っているので、CSS での反転と色づけを外す
    if (G.phase !== 'vs') return;
    img.src = url;
    img.classList.remove('flip');
    tint(null);
  });
}

// VS の絵が割れて、自分のうしろの低い位置から、試合のカメラへ上がっていく
function breakIntoMatch() {
  shatter($('vs'), $('vsShards'));
  sfx.vsShatter();
  const cam = CONFIG.screens.vsCam;
  director.swoop(
    new THREE.Vector3(me.pos.x * 0.5, cam.y, me.pos.z + cam.back),
    new THREE.Vector3(me.pos.x * 0.3, cam.lookY, me.pos.z - cam.ahead),
    cam,
  );
}

// VS の画面を出し、2.3秒たったら done を呼ぶ
export function showVS(done) {
  paintSide(me, 'vsMe');
  paintSide(cpu, 'vsCpu');
  const vsEl = $('vs');
  vsLayout(vsEl);
  vsEl.className = `vsBox show ${cpu.variant || ''}`;
  setTimeout(() => sfx.vsSlash(), 110); // ななめの帯が切りこむ音
  setTimeout(() => {
    if (G.phase === 'vs') breakIntoMatch();
    vsEl.className = 'vsBox';
    done();
  }, 2300);
}

export function initVsScreen() {
  // 光とカメラは js/portraits.js の全身の絵と同じにする
  studio.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(1.5, 3, -4);
  studio.add(sun);
  studioCam.position.set(0.7, 1.05, -4.4);
  studioCam.lookAt(0, 0.88, 0);
}
