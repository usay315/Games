// 自分（me）と CPU（cpu）のキャラ。見た目とステータスの入れかえを受けもつ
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

// 作ったキャラの使い回し。'me.yu.R' のような文字列 → キャラの見た目
export const avatars = new Map();
// 画面に出ているキャラ。'me' → 'yu'
const shownChars = new Map();
export let me;
export let cpu;
// role は 'me' か 'cpu'。z は立つ位置（m）、yaw は体の向き（ラジアン）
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
  // この時点では記録をまだ読んでいないので、なかよしレベル・ギア・色ちがいを付けない
  setChar(a, key, null, 1, false, null);
  return a;
}

// キャラを入れかえ、見た目とステータスを作りなおす。
// 見た目は avatars に残して使い回す。選びなおすたびに作ると、GPU のデータが増え続けるため。
//   variant  ボスなどの特別な姿（CONFIG.variants の gold・dark・giant・rampage）。
//            自分に付くのは、へんしんチケットを使ったときと、ずかんで見るとき
//   lv       なかよしレベル。null なら、自分のふつうのキャラだけ記録の値を使い、ほかは 1
//   gear     ギア。自分は、null なら記録にある今のギア、false ならなし。CPU は、渡したときだけ付く
//   skin     自分の色ちがい（gold・dark）。色だけで強さは変わらない。
//            省くと記録で選んだ色、null ならもとの色。variant があるときは使わない
export function setChar(a, key, variant = null, lv = null, gear = null, skin = undefined) {
  if (a.char) scene.remove(a.char.root);
  a.key = key;
  a.info = CHARACTERS[key];
  // 掛け声に使うキャラ。マイせんしゅは、選んだキャラの声を借りる
  a.cv = a.info.cv || key;
  sfx.prepare(`cv_${a.cv}`);
  a.variant = CONFIG.variants[variant] ? variant : null;
  a.skin =
    a.role !== 'me' || a.variant || SIM
      ? null
      : skin !== undefined
        ? CONFIG.variants[skin]?.tint != null
          ? skin
          : null
        : skinFor(key);
  // 画面に出す名前（「ゴールドガク」など）
  a.name = a.variant ? `${CONFIG.variants[a.variant].name}${a.info.name}` : a.info.name;
  a.hand = handOf(a.role, key);
  a.lv = lv ?? (a.role === 'me' && !a.variant ? friendLv(key) : 1);
  a.mod = statMods(a.lv > 1 ? lvStats(a.info.stats, a.info.type, a.lv, CONFIG.capsule) : a.info.stats);
  const V = CONFIG.variants[a.variant];
  if (V?.mods) for (const [k, x] of Object.entries(V.mods)) a.mod[k] *= x;
  if (a.role === 'me' && V?.me) {
    // へんしんチケットで自分に付く効果。charge は必要な★の増減、mul は倍率、add は加算
    if (V.me.charge) a.mod.charge = Math.max(2, a.mod.charge + V.me.charge);
    for (const [k, x] of Object.entries(V.me.mul || {})) a.mod[k] *= x;
    for (const [k, x] of Object.entries(V.me.add || {})) a.mod[k] += x;
  }
  // 体の大きさの倍率。カメラと足元の影も、これに合わせる
  a.size = V?.size || 1;
  a.gear =
    a.role === 'me'
      ? gear !== false
        ? gear || activeGear()
        : null
      : gear
        ? { racket: gear.racket || 'std', shoes: gear.shoes || 'std' }
        : null;
  if (a.gear) gearMods(a.mod, a.gear);
  // gR・gS はギアの効き目の数字、gRd・gSd はギアの見た目。「いつもの」のギアなら、見た目は null
  a.gR = gearFx(a.gear, 'racket');
  a.gS = gearFx(a.gear, 'shoes');
  a.gRd = a.gear && a.gear.racket !== 'std' ? gearDef('racket', a.gear.racket) : null;
  a.gSd = a.gear && a.gear.shoes !== 'std' ? gearDef('shoes', a.gear.shoes) : null;
  a.stepT = 0;
  const look = a.variant || a.skin;
  const ck = `${a.role}.${key}.${a.hand}${a.variant ? `.${a.variant}` : a.skin ? `.s-${a.skin}` : ''}`;
  a.char = avatars.get(ck);
  if (a.char) {
    // 使い回す前に、勝利の決めポーズなどを止める
    a.char.holdPose(null);
  } else {
    a.char = createAvatar({ ...a.info, hand: a.hand });
    avatars.set(ck, a.char);
    patchTransparent(a.char.root);
    light?.patch(a.char.root);
    if (look) a.char.vfx = applyVariant(a.char, look, key);
  }
  // くつのモデルを読みおわるまで待つための Promise。対戦前の画面（VS）で使う
  a.gearReady = a.char.setGear?.(
    a.gear ? { racket: gearDef('racket', a.gear.racket), shoes: gearDef('shoes', a.gear.shoes) } : null,
  );
  a.spinY = 0;
  a.lookAt = null;
  a.char.root.rotation.y = a.yaw;
  scene.add(a.char.root);
  shownChars.set(a.role, key);
  releaseChars();
}

// 画面に出ていないキャラのテクスチャを、GPU のメモリから外す。
// キャラ選びで何人も見ると全員分がたまり、iPad のメモリを超えるため。
// もう一度表示するときは three.js が自動で送りなおす
function releaseChars() {
  const keep = new Set(shownChars.values());
  for (const [k, c] of Object.entries(CHARACTERS)) {
    const m = c.mixamo || c.ghostModel;
    if (!m || keep.has(k)) continue;
    for (const t of modelTextures(m.gltf)) t.dispose();
  }
}

// ステータス（1〜5、3 が標準）を、試合で使う数字に直す。ほとんどは標準が 1 の倍率
function statMods(st) {
  return {
    // パワー。球が届くまでの時間の倍率。小さいほど速い球
    shotT: 1 - 0.06 * (st.power - 3),
    // スピード。走る速さ、飛びこめる距離（m を足す）、起き上がる時間
    speed: 1 + 0.06 * (st.speed - 3),
    dive: 0.12 * (st.speed - 3),
    recover: 1 - 0.08 * (st.speed - 3),
    // テクニック。ジャストと判定する幅（秒）、コースのずれ、必殺ショットに必要な★の数、CPU のコースのずれ
    justWin: SHOT.justWindow + 0.015 * (st.tech - 3),
    shaky: 1 - 0.15 * (st.tech - 3),
    charge: st.tech >= 5 ? 2 : st.tech <= 1 ? 4 : 3,
    cpuErr: 1 - 0.12 * (st.tech - 3),
    // スライスとドロップの横回転。0 は曲がらず、1 で最大（量は CONFIG.shot.curveSpin）
    curve: clamp(((st.curve ?? 3) - 3) / 2, 0, 1),
    // リーチ。ラケットが届く距離の倍率と、飛びこめる距離（m を足す）
    reach: 1 + SHOT.reachStat * ((st.reach ?? 3) - 3),
    diveR: SHOT.diveStat * ((st.reach ?? 3) - 3),
    // 自分の必殺ショットが届くまでの時間の倍率。へんしんチケットのダークで小さくなる
    special: 1,
  };
}

export function initActors() {
  me = makeActor('me', 'yu', HALF_L + 0.6, 0);
  cpu = makeActor('cpu', 'haru', -(HALF_L + 0.6), Math.PI);
}
