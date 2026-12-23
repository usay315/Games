// 打球の手ごたえと、必殺ショットの見せ場（スロー・ゆれ・光・アップ）
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { featureOn, SIM } from '../url-params.js';
import { $ } from '../dom.js';
import { me, cpu } from './actors.js';
import { post, fx, specials } from './scene-setup.js';
import { cssHex } from './shot.js';
import { G, ball } from './state.js';

const EFFECTS = CONFIG.fx;
const HIT_FEEL = CONFIG.hitFeel;
const SP_SHOW = CONFIG.spShow;
const SPECIAL = CONFIG.special;

// VS-4a 打った 感じ（CONFIG.hitFeel）：?vs=1 で ON・?vs=0 で OFF。ない ときは CONFIG.hitFeel.on
export const HIT_FEEL_ON = featureOn(HIT_FEEL);
// VS-4b ひっさつの 見せ場（CONFIG.spShow）：?vs=1 で ON・?vs=0 で OFF。ない ときは CONFIG.spShow.on
export const SP_SHOW_ON = featureOn(SP_SHOW);
// then：[scale, seconds] があれば、終わったあと続けてそのスローに（ひっさつ：止まる → スロー）
export function slowmo(scale, seconds, then = null) {
  G.timeScale = scale;
  G.slowTimer = seconds;
  G.slowNext = then;
}

// 強さの 段：special（ひっさつ）・strong（強打・スマッシュ・ジャンプ）・just（ジャスト）・soft（ロブ・ドロップ・よわい・飛びこみ）・normal
export function feelTier({ special, res, power = 0.5, smash, jump, kind, dive }) {
  if (special) return 'special';
  if (dive) return 'soft';
  if (smash || jump || power >= HIT_FEEL.strongPower) return 'strong';
  if (res === 'just') return 'just';
  if (kind === 'lob' || kind === 'drop' || power < HIT_FEEL.softPower) return 'soft';
  return 'normal';
}

// 段の 打った 感じ：ボールの つぶれ・止まる・カメラの ゆれと 回る ゆれ・ラケットの しなり・低い「ドン」
//   who：打った 人（CPU は 遠いので ゆれ・音を 小さく、スマッシュ いがいは 止めない）。special の 止まる・ゆれは ひっさつの 演出（いまの まま）に まかせる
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

// ② 発動の アップ：時間を 止めて、打った 人に カメラが よる → もとの スローへ。はじめての 自分の ひっさつは 長く・ボールを 追う カメラも
//   当たりの 計算は かえない（時間が 止まる だけ。止まって いる 間は 球も 相手も 動かない）
export function spUpStart(who, sk) {
  if (SIM) {
    slowmo(EFFECTS.hitstopScale, EFFECTS.specialStop, [SPECIAL.slowmo, SPECIAL.slowmoTime]);
    return;
  } // バランス監査：いまの まま
  const U = SP_SHOW.up;
  const mine = who === me;
  const first = mine && G.spShowN === 0;
  if (mine) G.spShowN++;
  const dur = mine ? (first ? U.first : U.next) : U.cpu;
  G.spUp = { who, t: 0, dur, first };
  slowmo(U.scale, dur, [SPECIAL.slowmo, SPECIAL.slowmoTime]); // 止める → いまの ひっさつの スロー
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

// ① ためる：金色の レーン（ひっさつチャンス）が 出て、球が 自分へ 来る 間、足元から 金の つぶが のぼる（球が 近いほど 多い）
export function chargeFx(gdt, ch, coming) {
  if (!(ch && ch.type === 'lane' && ch.power && coming && G.phase === 'rally') || gdt <= 0) {
    G.chargeAcc = 0;
    return;
  }
  const C = SP_SHOW.charge;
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

export const chargeAt = new THREE.Vector3();
// ④ 当たる：ひっさつの 1回めの バウンドで 止まる・ゆれ・回る ゆれ・低い「ドン」・光
export function spImpact(pos) {
  const H = SP_SHOW.hit;
  if (G.slowTimer <= 0 || G.timeScale >= 0.5) slowmo(EFFECTS.hitstopScale, H.stop); // スローの とちゅうなら そのまま
  fx.kick(H.shake, H.time, H.roll);
  sfx.thump(H.thump, pos);
  post.pulse(EFFECTS.bloomSpecial * 0.7, 0.5);
}

// ひっさつの 決めポーズ（VS-7）の 重さ 0〜1：自分の ひっさつの アップの 間（ほんとうの 時間で すすむ s.t）。0 より 大きい 間は リプレイに 記録しない
const KIME_ON = SP_SHOW_ON && featureOn(CONFIG.kime, 'kime'); // ?kime=0：決めポーズ だけ 消す（見くらべ）
export function kimeWeight(a) {
  const s = G.spUp;
  const K = CONFIG.kime;
  if (!KIME_ON || !s || s.who !== a || a !== me || !(s.first || K.next)) return 0;
  const end = s.dur - K.tail;
  return THREE.MathUtils.smoothstep(s.t, 0, K.in) * (1 - THREE.MathUtils.smoothstep(s.t, end - K.out, end));
}
