// 打球の手ごたえと、必殺ショットの見せ場。スロー、揺れ、光、アップを扱う
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { featureOn, SIM } from '../url-params.js';
import { $ } from '../dom.js';
import { me, cpu } from './actors.js';
import { post, fx, specials } from './scene-setup.js';
import { cssHex, visibleOnCourt } from './shot.js';
import { G, ball } from './state.js';

const EFFECTS = CONFIG.fx;
const HIT_FEEL = CONFIG.hitFeel;
const SP_SHOW = CONFIG.spShow;
const SPECIAL = CONFIG.special;

// 打球の手ごたえを出すか。?vs=1 で ON、?vs=0 で OFF にできる（js/url-params.js）
export const HIT_FEEL_ON = featureOn(HIT_FEEL);
// 必殺ショットの見せ場の演出を出すか
export const SP_SHOW_ON = featureOn(SP_SHOW);
// 時間の進み方を scale 倍にして、seconds 秒続ける。then に [scale, seconds] を渡すと、続けてそのスローに移る
export function slowmo(scale, seconds, then = null) {
  G.timeScale = scale;
  G.slowTimer = seconds;
  G.slowNext = then;
}

// 打った球の強さから、手ごたえの段階を決める。段階ごとの数字は CONFIG.hitFeel.tiers
export function feelTier({ res, power = 0.5, smash, jump, kind, dive }) {
  if (dive) return 'soft';
  if (smash || jump || power >= CONFIG.shot.strongPower) return 'strong';
  if (res === 'just') return 'just';
  if (kind === 'lob' || kind === 'drop' || power < HIT_FEEL.softPower) return 'soft';
  return 'normal';
}

// 打った手ごたえを出す。ボールのつぶれ、一瞬の停止、カメラの揺れ、ラケットのしなり、低い音。
// CPU は遠いので揺れと音を小さくし、強打のときだけ止める。
// 必殺ショットの停止と揺れは、必殺ショットの演出のほうで出す
export function hitFeel(tier, who, pos = ball.p, { stop = true } = {}) {
  const T = HIT_FEEL.tiers[tier];
  const far = who === cpu ? HIT_FEEL.cpuK : 1;
  G.squash = G.squashT = T.sqTime;
  G.squashK = T.squash;
  if (stop && T.stop && (who === me || tier === 'strong')) slowmo(EFFECTS.hitstopScale, T.stop);
  if (T.shake || T.roll) fx.kick(T.shake * far, HIT_FEEL.shakeTime, T.roll * far);
  who.char.flex?.(T.flex);
  if (T.thump) sfx.thump(T.thump * far, pos);
}

// 必殺ショットを打った瞬間の演出。球の帯と輪、画面の光、揺れ、停止。CPU は遠いので揺れを小さくする
export function specialShotFx(who, sk) {
  const mine = who === me;
  fx.setSpecial(visibleOnCourt(sk));
  fx.specialHit(ball.p);
  post.pulse(EFFECTS.bloomSpecial, 0.9);
  fx.flash(cssHex(sk.color));
  fx.shake(mine ? sk.shake : Math.min(0.25, sk.shake));
  if (HIT_FEEL_ON) hitFeel('special', who, ball.p);
  const roll = HIT_FEEL.tiers.special.roll * (mine ? 1 : HIT_FEEL.cpuK);
  fx.kick(EFFECTS.specialKick, EFFECTS.specialKickTime, HIT_FEEL_ON ? roll : 0);
  spUpStart(who, sk);
}

// 必殺ショットを打った瞬間のアップ。時間をほぼ止めて打った人にカメラを寄せ、そのあとスローに移る。
// その試合で最初の自分の必殺ショットだけは長く見せ、続けてカメラがボールを追う（js/game/camera.js）。
// 止まっているあいだは球も相手も動かないので、返せるかどうかには影響しない
export function spUpStart(who, sk) {
  // 見せ場の演出が OFF のときと、試合だけを早送りするときは、アップを省いてすぐスローに移る
  if (!SP_SHOW_ON || SIM) {
    slowmo(EFFECTS.hitstopScale, EFFECTS.specialStop, [SPECIAL.slowmo, SPECIAL.slowmoTime]);
    return;
  }
  const U = SP_SHOW.up;
  const mine = who === me;
  const first = mine && G.spShowN === 0;
  if (mine) G.spShowN++;
  const dur = mine ? (first ? U.first : U.next) : U.cpu;
  G.spUp = { who, t: 0, dur, first };
  slowmo(U.scale, dur, [SPECIAL.slowmo, SPECIAL.slowmoTime]);
  const ln = $('spLines');
  ln.style.setProperty('--spc', cssHex(sk.color));
  ln.style.animationDuration = `${dur + U.out}s`;
  ln.className = '';
  void ln.offsetWidth;
  ln.className = 'on';
  if (first) {
    specials.sparkle(ball.p, sk.color, 22, 1.6);
    sfx.spx?.('sparkle', 0.7);
  }
}

// 必殺ショットのチャンスで球が来るあいだ、足元から金色のつぶを上げる。球が近いほど多い。
// gdt はゲーム内の経過秒、ch はチャンス、coming は CPU の球が飛んできているか
export function chargeFx(gdt, ch, coming) {
  if (!(ch && ch.type === 'lane' && ch.power && coming && G.phase === 'rally') || gdt <= 0) {
    G.chargeAcc = 0;
    return;
  }
  const C = SP_SHOW.charge;
  // 球が自分に届くまでの秒数
  const t = ball.v.z > 0.5 ? (me.pos.z - ball.p.z) / ball.v.z : C.far;
  const k = THREE.MathUtils.clamp((C.far - t) / (C.far - C.near), 0.25, 1);
  G.chargeAcc += C.rate * k * gdt;
  while (G.chargeAcc >= 1) {
    G.chargeAcc -= 1;
    const a = Math.random() * Math.PI * 2;
    const r = 0.35 + Math.random() * 0.2;
    const sz = me.size || 1;
    specials.puff(
      chargeAt.set(me.pos.x + Math.cos(a) * r * sz, me.pos.y + 0.05, me.pos.z + Math.sin(a) * r * sz),
      C.c,
      1,
      {
        sp: 0.15,
        up: 2.4 * sz,
        s: C.size,
        life: 0.7,
        a: 0.95,
        grow: 0.2,
      },
    );
  }
}

// つぶを出す位置の計算に使い回すベクトル
export const chargeAt = new THREE.Vector3();
// 必殺ショットの1回目のバウンドで、一瞬止めて、揺れ・低い音・光を出す
export function spImpact(pos) {
  const H = SP_SHOW.hit;
  // スローの途中なら、止めずにそのまま続ける
  if (G.slowTimer <= 0 || G.timeScale >= 0.5) slowmo(EFFECTS.hitstopScale, H.stop);
  fx.kick(H.shake, H.time, H.roll);
  sfx.thump(H.thump, pos);
  post.pulse(EFFECTS.bloomSpecial * 0.7, 0.5);
}

// 必殺ショットを打つときの決めポーズを出すか。?kime=0 で、これだけを OFF にできる
const KIME_ON = SP_SHOW_ON && featureOn(CONFIG.kime, 'kime');
// 決めポーズの強さ（0〜1）。自分の必殺ショットをアップにしているあいだだけ、0 より大きくなる。
// その間は試合の時間が止まっているので、リプレイには記録しない（js/game/render.js）
export function kimeWeight(a) {
  const s = G.spUp;
  const K = CONFIG.kime;
  if (!KIME_ON || !s || s.who !== a || a !== me || !(s.first || K.next)) return 0;
  const end = s.dur - K.tail;
  return THREE.MathUtils.smoothstep(s.t, 0, K.in) * (1 - THREE.MathUtils.smoothstep(s.t, end - K.out, end));
}
