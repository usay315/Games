// 自分と CPU のキャラ。見た目とステータスの入れかえ
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_L } from '../ball.js';
import { createAvatar } from '../avatar.js';
import { CHARACTERS } from '../characters.js';
import { sfx } from '../sound.js';
import { modelTextures } from '../mixamo.js';
import { applyVariant } from '../variants.js';
import { patchTransparent } from '../post.js';
import { lvStats } from '../capsule.js';
import { gearDef, gearMods, gearFx } from '../gears.js';
import { clamp } from '../util.js';
import { SIM } from '../url-params.js';
import { handOf } from './hands.js';
import { friendLv, skinFor, activeGear } from './profile.js';
import { scene, light } from './scene-setup.js';

const SHOT = CONFIG.shot;

export const avatars = new Map(); // 作ったキャラ（setChar）。'me.yu.R' → キャラ
const shownChars = new Map(); // いま画面に出ているキャラ：'me' → 'yu'（setChar）
export let me;
export let cpu;
function makeActor(role, key, z, yaw) {
  const a = {
    role,
    char: null,
    yaw,
    twist: 0,
    pos: new THREE.Vector3(0, 0, z),
    vel: new THREE.Vector3(),
    target: new THREE.Vector3(0, 0, z),
    swing: { t: 1, from: 0, to: 0 },
    pending: null,
    react: 0,
    plan: null,
    planTimer: 0,
    runPhase: 0,
    recover: 0,
    dive: null,
    lastD: Infinity,
  };
  setChar(a, key, null, 1, false, null); // 記録を読む前なので、なかよしレベル・ギア・色ちがいは付けない
  return a;
}

// キャラを入れかえる（見た目とステータス）
// 一度作ったキャラは とっておいて使い回す（avatars。キャラ選びで何回も えらびなおしても、GPU のデータがふえつづけない）。自分・CPU・利き手で別々
// variant：'gold' | 'dark' | 'giant' | 'rampage'（タワーのボス・ちゅうボス。js/variants.js。ふつうのキャラとは別に作る）
//   自分の variant：ずかんの ボス・へんしんチケット（CONFIG.variants の me を 足す）。lv：なかよし Lv（わたさない ときは 自分の ふつうの キャラだけ）
//   skin：いろちがい（K-1・スペシャルカプセル。'gold' | 'dark'）。自分の キャラの 色だけ（applyVariant の 色・光。強さ・名前は かえない）
//     わたさない ときは 保存の つかう 色（record.skinOn）。variant が ある ときは つかわない。null：ふつうの 色
export function setChar(a, key, variant = null, lv = null, gear = null, skin = undefined) {
  if (a.char) scene.remove(a.char.root);
  a.key = key;
  a.info = CHARACTERS[key];
  a.cv = a.info.cv || key; // 掛け声の キャラ（マイせんしゅは えらんだ なかまの 声）
  sfx.prepare(`cv_${a.cv}`); // キャラの 掛け声（えらんだ キャラだけ 読む）
  a.variant = CONFIG.variants[variant] ? variant : null;
  a.skin =
    a.role !== 'me' || a.variant || SIM
      ? null
      : skin !== undefined
        ? CONFIG.variants[skin]?.tint != null
          ? skin
          : null
        : skinFor(key);
  a.name = a.variant ? `${CONFIG.variants[a.variant].name}${a.info.name}` : a.info.name; // 画面に出す名前（ゴールドガク など）
  a.hand = handOf(a.role, key);
  // なかよし Lv（なかまカプセル）：自分の キャラだけ、とくいの ★が 少し ふえる（CPU・ボスは そのまま）
  a.lv = lv ?? (a.role === 'me' && !a.variant ? friendLv(key) : 1);
  a.mod = statMods(a.lv > 1 ? lvStats(a.info.stats, a.info.type, a.lv, CONFIG.capsule) : a.info.stats);
  const V = CONFIG.variants[a.variant];
  if (V?.mods) for (const [k, x] of Object.entries(V.mods)) a.mod[k] *= x; // きょだい・ぼうそう：届く距離・速さ など
  if (a.role === 'me' && V?.me) {
    // へんしんチケット：★の 数（charge）・かける（mul）・足す（add）
    if (V.me.charge) a.mod.charge = Math.max(2, a.mod.charge + V.me.charge);
    for (const [k, x] of Object.entries(V.me.mul || {})) a.mod[k] *= x;
    for (const [k, x] of Object.entries(V.me.add || {})) a.mod[k] += x;
  }
  a.size = V?.size || 1; // きょだい：カメラ・足元の影を 合わせる（体は applyVariant が大きくする）
  // ギア（js/gears.js）：自分は そうび（バランス監査は startMatch の opt.gear）。タイトルの デモ（gear＝false）は なし
  //   CPU は タワー・トーナメント・サバイバルの 相手だけ（G-2b：startMatch の opt.cpuGear・タワーの 階の gear）。フリー対戦・練習は なし
  a.gear =
    a.role === 'me'
      ? gear !== false
        ? gear || activeGear()
        : null
      : gear
        ? { racket: gear.racket || 'std', shoes: gear.shoes || 'std' }
        : null;
  if (a.gear) gearMods(a.mod, a.gear);
  a.gR = gearFx(a.gear, 'racket');
  a.gS = gearFx(a.gear, 'shoes');
  a.gRd = a.gear && a.gear.racket !== 'std' ? gearDef('racket', a.gear.racket) : null; // gRd：ラケットの 見た目（帯・つぶ）
  a.gSd = a.gear && a.gear.shoes !== 'std' ? gearDef('shoes', a.gear.shoes) : null; // gSd：くつの 見た目（足元の つぶ。G-3）
  a.stepT = 0;
  const look = a.variant || a.skin; // 色を かえる もの（ボス・チケット・いろちがい）
  const ck = `${a.role}.${key}.${a.hand}${a.variant ? `.${a.variant}` : a.skin ? `.s-${a.skin}` : ''}`;
  a.char = avatars.get(ck);
  if (a.char) {
    a.char.holdPose(null);
  } // 前の動き（勝利ダンスなど）を止める
  else {
    a.char = createAvatar({ ...a.info, hand: a.hand });
    avatars.set(ck, a.char);
    patchTransparent(a.char.root);
    light?.patch(a.char.root);
    if (look) a.char.vfx = applyVariant(a.char, look, key);
  }
  a.gearReady = a.char.setGear?.(
    a.gear ? { racket: gearDef('racket', a.gear.racket), shoes: gearDef('shoes', a.gear.shoes) } : null,
  ); // ラケットの 色・大きさ・くつ（gearReady：くつを はきおわる まで。VS の 絵）
  a.spinY = 0;
  a.lookAt = null;
  a.char.root.rotation.y = a.yaw;
  scene.add(a.char.root);
  shownChars.set(a.role, key);
  releaseChars();
}

// 画面に出ていないキャラ（Tripo のモデル）の絵を GPU からおろす
// ・キャラ選びで何人も見ると、見たキャラの絵が GPU にたまる（10人ぶんで iPad のメモリをこえる）
// ・おろしても、また出すときに three.js が のせなおす。GPU にのるのは、いつも自分と あいての2人ぶん
function releaseChars() {
  const keep = new Set(shownChars.values());
  for (const [k, c] of Object.entries(CHARACTERS)) {
    const m = c.mixamo || c.ghostModel;
    if (!m || keep.has(k)) continue;
    for (const t of modelTextures(m.gltf)) t.dispose();
  }
}

// ステータス（1〜5）が効くところ。3 がふつう
function statMods(st) {
  return {
    shotT: 1 - 0.06 * (st.power - 3), // パワー：球が届くまでの時間が短い＝速い球
    speed: 1 + 0.06 * (st.speed - 3), // スピード：走る速さ
    dive: 0.12 * (st.speed - 3), // スピード：飛びこめる距離
    recover: 1 - 0.08 * (st.speed - 3), // スピード：起き上がりの速さ
    justWin: SHOT.justWindow + 0.015 * (st.tech - 3), // テクニック：ジャストの判定の幅
    shaky: 1 - 0.15 * (st.tech - 3), // テクニック：コースのずれ・ロブになる不安定さ
    charge: st.tech >= 5 ? 2 : st.tech <= 1 ? 4 : 3, // テクニック：ひっさつゲージに必要なジャストの数
    cpuErr: 1 - 0.12 * (st.tech - 3), // テクニック（CPU）：コースのブレ
    curve: clamp(((st.curve ?? 3) - 3) / 2, 0, 1), // カーブ：スライス・ドロップの横回転（0＝なし、1＝いちばん曲がる。数字は config.js の shot.curveSpin）
    reach: 1 + SHOT.reachStat * ((st.reach ?? 3) - 3), // リーチ：ラケットが届く距離にかける
    diveR: SHOT.diveStat * ((st.reach ?? 3) - 3), // リーチ：飛びこめる距離に足す
    special: 1, // 自分の ひっさつが とどく 時間に かける（へんしんチケットの ダーク）
  };
}

export function initActors() {
  me = makeActor('me', 'yu', HALF_L + 0.6, 0);
  cpu = makeActor('cpu', 'haru', -(HALF_L + 0.6), Math.PI);
}
