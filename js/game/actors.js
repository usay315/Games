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
    pos: new THREE.Vector3(0, 0, z),
    vel: new THREE.Vector3(),
    target: new THREE.Vector3(0, 0, z),
    pending: null,
    react: 0,
    plan: null,
    planTimer: 0,
    recover: 0,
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
  const variantDef = CONFIG.variants[variant];
  a.variant = variantDef ? variant : null;
  a.skin = pickSkin(a, skin);
  // 画面に出す名前（「ゴールドガク」など）
  a.name = variantDef ? `${variantDef.name}${a.info.name}` : a.info.name;
  a.hand = handOf(a.role, key);
  a.lv = lv ?? (a.role === 'me' && !a.variant ? friendLv(key) : 1);
  a.mod = buildMods(a, variantDef);
  // 体の大きさの倍率。カメラと足元の影も、これに合わせる
  a.size = variantDef?.size || 1;
  applyGear(a, gear);
  a.stepT = 0; // 次の足音までの残り（js/game/actor-view.js）
  a.dustT = 0; // 砂ぼこりを最後に上げてからの秒数（js/game/render.js）
  a.char = getAvatar(a);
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

// 付ける色ちがい。CPU と、特別な姿のとき、早送り（?sim=1）では付けない
function pickSkin(a, skin) {
  if (a.role !== 'me' || a.variant || SIM) return null;
  if (skin === undefined) return skinFor(a.key);
  return CONFIG.variants[skin]?.tint != null ? skin : null;
}

// 試合で使う数字。なかよしレベルで上がったステータスに、特別な姿の効果を重ねる。ギアの分は applyGear で足す
function buildMods(a, variantDef) {
  const mod = statMods(a.lv > 1 ? lvStats(a.info.stats, a.info.type, a.lv, CONFIG.capsule) : a.info.stats);
  for (const [k, x] of Object.entries(variantDef?.mods || {})) mod[k] *= x;
  // へんしんチケットで自分に付く効果。charge は必要な★の増減、mul は倍率、add は加算
  const ticket = a.role === 'me' && variantDef?.me;
  if (ticket) {
    if (ticket.charge) mod.charge = Math.max(2, mod.charge + ticket.charge);
    for (const [k, x] of Object.entries(ticket.mul || {})) mod[k] *= x;
    for (const [k, x] of Object.entries(ticket.add || {})) mod[k] += x;
  }
  return mod;
}

// ギアを付け、効き目を a.mod に足す
function applyGear(a, gear) {
  a.gear = pickGear(a.role, gear);
  if (a.gear) gearMods(a.mod, a.gear);
  // gR・gS はギアの効き目の数字、gRd・gSd はギアの見た目。「いつもの」のギアなら、見た目は null
  a.gR = gearFx(a.gear, 'racket');
  a.gS = gearFx(a.gear, 'shoes');
  a.gRd = a.gear && a.gear.racket !== 'std' ? gearDef('racket', a.gear.racket) : null;
  a.gSd = a.gear && a.gear.shoes !== 'std' ? gearDef('shoes', a.gear.shoes) : null;
}

function pickGear(role, gear) {
  if (role === 'me') return gear === false ? null : gear || activeGear();
  return gear ? { racket: gear.racket || 'std', shoes: gear.shoes || 'std' } : null;
}

// a の見た目を avatars から探し、なければ作る
function getAvatar(a) {
  let id = `${a.role}.${a.key}.${a.hand}`;
  if (a.variant) id += `.${a.variant}`;
  else if (a.skin) id += `.s-${a.skin}`;
  const saved = avatars.get(id);
  if (saved) {
    // 使い回す前に、勝利の決めポーズなどを止める
    saved.holdPose(null);
    return saved;
  }
  const char = createAvatar({ ...a.info, hand: a.hand });
  avatars.set(id, char);
  patchTransparent(char.root);
  light?.patch(char.root);
  const look = a.variant || a.skin;
  if (look) char.vfx = applyVariant(char, look, a.key);
  return char;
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
