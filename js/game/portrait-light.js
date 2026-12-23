// 勝った人のアップや、台座のキャラを見せるときに使う光
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { setLookStudio } from '../look.js';
import { cap } from '../ui/capsule-screen.js';
import { preview } from '../ui/preview.js';
import { me } from './actors.js';
import { cutin } from './camera.js';
import { scene, world, light, dayLight, showcase } from './scene-setup.js';
import { G } from './state.js';

const { lerp } = THREE.MathUtils;
const CUTIN_COLOR = 0xfff4e8;

// 光の数が変わると、シェーダーが作り直されて画面が一瞬止まる。最初に1つ置いておき、使わないときは明るさを 0 にする
let fill;
let rim = 0; // 台座のキャラを照らす強さ（0〜1）
let studioOn = false;
const tmpColor = new THREE.Color();

export function initPortraitLight() {
  fill = new THREE.DirectionalLight(CUTIN_COLOR, 0);
  scene.add(fill, fill.target);
}

// 下から見上げるアップでは顔が暗くなるので、カメラの少し上から照らす
export function aimCutinLight(cameraPos, lookPos) {
  fill.position.copy(cameraPos).setY(cameraPos.y + 1.6);
  fill.target.position.copy(lookPos);
}

export function updatePortraitLight(dt) {
  const onPedestal = G.phase === 'title' && (preview.on || cap.on);
  rim += ((onPedestal ? 1 : 0) - rim) * Math.min(1, dt * 3);
  studioLight(rim);
  // 前から照らしているあいだは、つやを抑える
  setLookStudio(Math.max(rim, cutin.who ? cutin.blend : 0));

  if (rim > 0.01 && cutin.blend < 0.01) {
    // 台座のキャラは、後ろから得意タイプの色で照らして、ふちを光らせる
    fill.color.copy(showcase.theme);
    fill.position.set(me.pos.x + 1.4, me.pos.y + 3.4, me.pos.z + 3.6);
    fill.target.position.set(me.pos.x, me.pos.y + 1, me.pos.z);
    fill.intensity = CONFIG.showcase.pedestal.rim * rim;
  } else {
    fill.color.setHex(CUTIN_COLOR);
    fill.intensity = cutin.who ? CONFIG.cutin.fill * cutin.blend : 0;
  }
}

// 夕方や夜の天気でも台座のキャラがはっきり見えるように、空と太陽の光を晴れの設定に近づける。
// 太陽はふだんキャラの背中側にあり、そのままでは前が影になるので、向きもカメラの左上へ寄せる。
// k が 0 なら天気の設定のまま、1 なら晴れの光で前から照らす
function studioLight(k) {
  if (!light || (k < 0.001 && !studioOn)) return;
  studioOn = k >= 0.001;
  const now = light.look;
  const day = dayLight;
  const PREVIEW = CONFIG.screens.preview;
  const KEY = PREVIEW.key;
  const a = studioOn ? k * PREVIEW.studio : 0;
  world.hemi.intensity = lerp(now.hemi.intensity, Math.max(now.hemi.intensity, day.hemi.intensity), a);
  world.hemi.color.set(now.hemi.sky).lerp(tmpColor.set(day.hemi.sky), a);
  world.hemi.groundColor.set(now.hemi.ground).lerp(tmpColor.set(day.hemi.ground), a);
  world.sun.intensity = lerp(now.sun.intensity, Math.max(now.sun.intensity, day.sun.intensity) * KEY.boost, a);
  world.sun.color.set(now.sun.color).lerp(tmpColor.set(day.sun.color), a);
  light.aim(studioOn ? k * KEY.k : 0, KEY.az, KEY.el);
}
