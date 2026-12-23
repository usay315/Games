// 打球。自分の球の飛ばし方（shootTo）と、打った結果の表示（finishShot）。
// 打ったあとの共通の処理、飛びこみ、ミラクルカウンターもここにある。
// CPU の球は js/game/cpu-shot.js、必殺ショットの飛び方は js/specials.js
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HALF_W, solveShot, solveNetShot, predict, timeK } from '../ball.js';
import { rateMe, rollMiss, missAim } from '../miss.js';
import { sfx } from '../sound.js';
import { LANE_X } from '../signs.js';
import { awayFrom } from '../effects.js';
import { COURTS } from '../stages.js';
import { comboOf, comboCount, COMBO_TOTAL } from '../combos.js';
import { KT } from '../uifx.js';
import { clamp, lerp, rand, gauss } from '../util.js';
import { TOUCH } from '../dom.js';
import { footBurst } from './actor-view.js';
import { me, cpu } from './actors.js';
import { HIT_FEEL_ON, SP_SHOW_ON, slowmo, hitFeel, spUpStart } from './feel.js';
import { addCharge, judgeFeedback } from './player-shot.js';
import { practiceStruck } from './practice-match.js';
import { predictPath } from './prediction.js';
import { record, saveRecord } from './profile.js';
import { post, landMarker, signs, fx, bus, stage, trajectory, specials } from './scene-setup.js';
import { kindColor } from './shot-kinds.js';
import { G, play, ball } from './state.js';
import { firstHint, hintDone } from '../ui/hints.js';
import { updateHud, showMsg, showCombo } from '../ui/hud.js';
import { meetNote } from '../ui/notes-view.js';

const EFFECTS = CONFIG.fx;
const HIT_FEEL = CONFIG.hitFeel;
const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const CPU = CONFIG.cpu;
const SPECIAL = CONFIG.special;

// 次に打つ球が、風で曲がる強さを決める。recv は球を受ける人で、くつの効果で曲がりにくくなる。
// null ならふつうの強さにもどす
export function windTo(recv) {
  CONFIG.physics.windK = recv?.gS?.windIn ?? 1;
}

// 自分か CPU が打った直後に呼ぶ（サーブも含む）。ラリーの数を進め、受ける側の動きを始める
export function onBallStruck() {
  // 行き先を読ませない必殺ショット（分身、メテオなど）のあいだは、これから通る線を出さない
  trajectory.start(ball.p, kindColor(ball.kind), specials.hidePath() ? null : predictPath());
  fx.hit(ball.p, kindColor(ball.kind), clamp((ball.v.length() - 10) / 28, 0, 1));
  G.rally++;
  G.beep = 0;
  G.justAt = null;
  G.justLock = false;
  G.specialRoll = undefined;
  cpu.lastD = Infinity;
  updateHud();
  bus.emit('struck', { by: G.hitter, rally: G.rally, practice: !!G.practice });
  const target = G.hitter === 'cpu' ? me : cpu;
  if (target.recover <= 0) target.char.act('split'); // 打たれた瞬間の小さなジャンプ
  cpu.swung = false;
  target.plan = null;
  target.planTimer = 0;
  if (G.hitter === 'me') cpu.react = CPU.reaction * play.cpuLevel.reaction;
  setLandMarker();
  if (G.practice) practiceStruck();
}

// CPU が打った球の落ちる場所に印を出す。曲がってだます必殺ショットでも、最後に落ちる場所を示す
function setLandMarker() {
  const pr = G.hitter === 'cpu' && G.live ? predict(specials.planBall(), 1) : null;
  landMarker.visible = !!pr;
  if (pr) landMarker.position.set(pr.bounce.x, 0.015, pr.bounce.z);
}

// 必殺ショットが途中で向きを変えたときに呼ぶ。軌道の線と落ちる場所を出し直し、2人とも動きを考え直す
export function onReaim() {
  trajectory.update2(kindColor(ball.kind), specials.hidePath() ? null : predictPath());
  if (G.hitter === 'cpu') setLandMarker();
  cpu.planTimer = 0;
  me.planTimer = 0;
}

// サイドライン際を狙うときの x（m）
const EDGE = HALF_W - SHOT.edgeMargin;
// コース aim（-1 左 〜 1 右）を、狙う x に直す。0 なら打った所からまっすぐ、±1 ならサイドライン際へ飛ぶ
const courseX = (aim) => {
  const x0 = clamp(ball.p.x, -EDGE, EDGE);
  return aim >= 0 ? lerp(x0, EDGE, aim) : lerp(x0, -EDGE, -aim);
};
// x が相手コートのどのレーンに入るか（-1 左、0 中央、1 右）
const laneAt = (x) => (x > LANE_X / 2 ? 1 : x < -LANE_X / 2 ? -1 : 0);
// 必殺ショットの帯と輪の色を、コートの色に紛れないように明るくする（js/effects.js の awayFrom）。
// 画面の光とずかんの文字には、もとの色を使う
export const visibleOnCourt = (sk) => {
  const c = COURTS[stage.state.court] || COURTS.hard;
  const s = c.surface ?? c.swatch;
  return { ...sk, color: awayFrom(sk.color, s), ...(sk.color2 != null ? { color2: awayFrom(sk.color2, s) } : {}) };
};
// キャラの必殺ショットの設定。CONFIG.specialKinds の型に、キャラごとの名前と色を重ねる
export const specialOf = (a) => {
  const sp = a.info.special || {};
  const key = CONFIG.specialKinds[sp.kind] ? sp.kind : 'zigzag';
  const k = CONFIG.specialKinds[key];
  return { ...k, kind: key, name: sp.name || 'ひっさつショット', color: sp.color ?? k.color };
};
export const cssHex = (hex) => `#${new THREE.Color(hex).getHexString()}`;
// 横回転の量。from から見て、落ちる場所がある側へ曲がる向きにする。amount は回転の強さ
export function curveSide(from, tx, tz, amount) {
  if (!amount) return 0;
  const dx = Math.sign(tx - from.x) || (Math.random() < 0.5 ? -1 : 1);
  return dx * Math.sign(tz - from.z) * amount;
}

// スライスとドロップだけ、キャラのステータス「カーブ」に応じて曲げる
export const curveOf = (a, kind) => (kind === 'slice' || kind === 'drop' ? a.mod.curve * SHOT.curveSpin : 0);

// 自分の球を飛ばす。ボールの今の位置から、コース・強さ・球種・当たりの良さで初速を決める。
//
// o の中身
//   aim, lane           コース（-1 左 〜 1 右）。aim がなければ lane を使う
//   power, kind         振りの強さ（0〜1）と球種
//   res, q              判定の結果（'just'・'early'・'late'・'near'・'far'）と、当たりの良さ（0〜1）
//   good, chance        ジャストの範囲で押したかと、打った瞬間のチャンス（computeChance の値）
//   smash, jump, dive   スマッシュか、ジャンプして打ったか、飛びこんだか
//   heavy               CPU の「ファイアショット」を返したときの、弱い球の設定
//   counter             ミラクルカウンターか
//   elapsed             打ち直しのとき、最初に打ってからの秒数
//   allowSpecial        必殺ショットを打ってよいか
//   noMiss              true ならミスを起こさない
//   inSpeed, hitY       来た球の速さ（m/s）と打点の高さ（m）
//
// 返り値の want は狙ったレーン、lane は実際に飛んだレーン、aim と tx は実際のコース、kind は実際の球種、
// lob は意図しないロブになったか、slip はコースがずれたか、miss はミスの種類と原因（なければ null）
export function shootTo(o) {
  windTo(cpu);
  const ch = o.chance;
  let aim = o.aim ?? o.lane ?? 0;
  const want = laneAt(courseX(aim)); // ずれる前の、狙ったレーン
  // 必殺ショットになるのは、ゲージが満タンで、光ったレーンへジャストで打ったとき
  const special =
    o.allowSpecial && o.good && ch?.type === 'lane' && ch.power && want === ch.lane && !o.heavy && !o.counter;
  let kind = o.kind || 'spin';
  let lob = false;
  let slip = false;
  if (o.smash || o.jump || o.counter) kind = 'flat';
  else if (!special && o.res !== 'just' && kind !== 'lob' && kind !== 'drop') {
    // ジャストでないときと飛びこんだときは、コースがずれたり、浮いてロブになったりする
    const bad = (1 - o.q + (o.dive ? SHOT.diveShaky : 0)) * me.mod.shaky;
    if (Math.random() < SHOT.slipRate * bad) {
      // 左右に大きくずれる。端を狙っていたら内側へ寄る
      const d = rand(0.7, 1.1);
      const dir = Math.abs(aim) > 0.6 ? -Math.sign(aim) : Math.random() < 0.5 ? -1 : 1;
      aim = clamp(aim + dir * d, -1, 1);
      slip = true;
    }
    if (Math.random() < SHOT.lobRate * bad) {
      lob = true;
      kind = 'lob';
    }
  }
  const tx = courseX(aim);
  const lane = laneAt(tx);
  // 角度の鋭さ（0〜1）。横に大きく動かす球は手前に落とし、相手をコートの外へ走らせる
  const angle =
    clamp(Math.abs(tx - clamp(ball.p.x, -EDGE, EDGE)) / SHOT.angleSpan, 0, 1) *
    THREE.MathUtils.smoothstep(Math.abs(aim), SHOT.angleFrom, 1);
  let tz;
  let T;
  let err;
  const sk = special ? specialOf(me) : null;
  let cx = null;
  // ギアのラケットの効き目（js/gears.js）。gk は届くまでの時間の倍率で、小さいほど速い。
  // hardT は強打とスマッシュ、rhythm はジャストの連続、offJustT はジャストでない球に効く。softErr はロブとドロップのずれの倍率
  const R = me.gR;
  const hardShot = o.smash || o.jump || o.power >= 0.75;
  let gk = R.hardT && hardShot ? R.hardT : 1;
  // G.streak はこのあと judgeFeedback で増えるので、いまの1回を足して数える
  if (R.rhythm) gk *= o.res === 'just' ? 1 - R.rhythm * Math.min(R.rhythmMax, G.streak + 1) : R.offJustT;
  // コスモブーツは、宇宙コートで打つ球が速い
  if (me.gS?.spaceT && stage.state.court === 'space') gk *= me.gS.spaceT;
  if (special) {
    // 飛び方は js/specials.js が決める。ここでは、型ごとの速さと狙いだけを渡す
    kind = sk.phys;
    tz = -SPECIAL.depth;
    T = SPECIAL.time * sk.time * me.mod.special;
    err = 0.08;
  } else if (o.counter) {
    // ミラクルカウンター。スワイプした側の深い隅へ速く返す。ほぼ正面なら、CPU のいない側を選ぶ
    const MS = CONFIG.miracle.shot;
    const sd = Math.abs(aim) > 0.15 ? Math.sign(aim) : cpu.pos.x > 0 ? -1 : 1;
    cx = sd * rand(...MS.side);
    tz = -rand(...MS.depth);
    T = MS.time * me.mod.shotT;
    err = MS.err;
  } else if (o.heavy) {
    // CPU の「ファイアショット」を返した。はじかれて、CPU のチャンスになる弱い球が上がる
    kind = 'spin';
    tz = -rand(...o.heavy.depth);
    T = o.heavy.time;
    err = 0.3;
  } else if (o.smash) {
    tz = -rand(9, 10.5);
    T = 0.65 * gk;
    err = (1 - o.q) * 1.2 + 0.1;
  } else if (o.jump) {
    // ジャンプショット。高い打点から速く打ちこむ
    tz = -lerp(9.5, 10.8, o.power);
    T = SHOT.fastTime * 0.85 * me.mod.shotT * gk + (1 - o.q) * 0.2;
    err = (1 - o.q) * 1.2 + 0.15;
  } else if (kind === 'lob') {
    if (lob) {
      // 意図しないロブ。浅く浮いて、CPU のチャンスになる
      tz = -rand(6.5, 9.5);
      T = rand(2.1, 2.6);
      err = 0.6;
    } else {
      // 狙って打つロブ。相手の頭を越えて深く落とす
      tz = -rand(10, 11);
      T = rand(1.9, 2.2);
      err = (0.35 + (1 - o.q) * 1.5) * (R.softErr || 1);
    }
  } else if (kind === 'drop') {
    tz = -rand(1.6, 3.0);
    T = rand(1.25, 1.45);
    err = (0.3 + (1 - o.q) * 1.2) * (R.softErr || 1);
  } else {
    // 弱く振るとサービスラインのあたり、強く振ると奥に落ちる。角度をつけた球は手前に寄せる
    tz =
      -Math.max(SHOT.depthMin, lerp(SHOT.depthSlow, SHOT.depthFast, o.power) - angle * SHOT.angleShort) +
      (kind === 'slice' ? 0.6 : 0);
    T =
      (lerp(SHOT.slowTime, SHOT.fastTime, o.power) + (kind === 'slice' ? 0.15 : 0)) * me.mod.shotT * gk +
      (1 - o.q) * 0.3;
    err = (1 - o.q) * lerp(SHOT.errorBase, SHOT.errorPower, o.power) + o.power * (o.res === 'just' ? 0.1 : 0.25);
  }
  let ax =
    cx !== null
      ? cx + gauss() * err
      : o.heavy
        ? clamp(tx, -o.heavy.side, o.heavy.side) + gauss() * 0.3
        : tx + gauss() * err * 0.6;
  let az = tz + gauss() * err;
  // ミス（ネットとアウト）を起こすか決める（js/miss.js）。必殺ショット、ミラクルカウンター、練習では起こさない
  const miss =
    special || o.counter || o.heavy || o.noMiss || G.practice
      ? null
      : rollMiss(rateMe(o, o.inSpeed, me.mod.shaky), kind, o.hitY);
  let netD = null;
  if (miss) {
    const a = missAim(miss.type, ax, az, -1);
    ax = a.tx;
    if (miss.type === 'net') netD = a.depth;
    else az = a.tz;
  }
  // 宇宙コートやでかボールでは、ゆっくり届くように時間をのばす
  T *= timeK();
  // 打ち直しでは、最初に打ってからの時間を差し引く
  const Tl = Math.max(0.35, T - (o.elapsed || 0));
  const v = special
    ? specials.launch(sk, { from: ball.p, tx: ax, tz: az, T: Tl, side: -1, recv: cpu.pos })
    : netD !== null
      ? solveNetShot(ball.p, ax, -1, kind, netD)
      : solveShot(ball.p, ax, az, Tl, kind, curveSide(ball.p, ax, az, curveOf(me, kind)));
  // 当たりが悪いほど、高さもばらつかせる
  if (!special && !miss && !o.smash && !o.jump && !o.counter && kind !== 'lob') {
    v.y += (Math.random() - 0.65) * (1 - o.q) * (kind === 'drop' ? 1.2 : 2.2);
  }
  ball.v.copy(v);
  ball.w.copy(v.w);
  ball.kind = kind;
  ball.bounceK = special ? v.bounceK : null;
  ball.ghost = special && !!v.ghost;
  ball.hold = 0;
  return { special, lane: cx !== null ? laneAt(cx) : lane, want, aim, tx: cx ?? tx, kind, lob, slip, miss };
}

// 打った結果の表示と記録。o は shootTo に渡した値、r はその返り値
export function finishShot(o, r) {
  const ch = o.chance;
  // 得点のあとのアドバイス（js/game/points.js）に使う。line は、コートの端から同じ側へまっすぐ打ったか（ストレート）
  const side = Math.sign(me.pos.x);
  G.lastShot = {
    pinch: ch?.type === 'pinch' || ch?.why === 'defense' || !!o.dive,
    line: Math.abs(me.pos.x) > 1 && r.lane === side,
    kind: r.kind,
    z: me.pos.z,
    chance: ch?.why || ch?.type || null,
    miss: r.miss?.cause || null,
  };
  G.special = r.special;
  G.specialBy = r.special ? 'me' : null;
  G.counter = !!o.counter && !r.special; // CPU は返しにくくなる
  G.myLanes = [...G.myLanes, r.lane].slice(-2);
  signs.lanes[r.lane + 1].flash = 1;
  judgeFeedback(o.res);
  // HIT_FEEL_ON のときは、打った瞬間に hitFeel でつぶしている
  if (!HIT_FEEL_ON) {
    G.squash = G.squashT = 0.12;
    G.squashK = 1;
  }
  if (r.special || o.smash || o.jump || o.power >= 0.75) sfx.voice(me.info.voice, me.cv, me.pos);
  // ヒットストップ。強い当たりで一瞬止める
  if (!HIT_FEEL_ON && !r.special && (o.res === 'just' || o.smash || o.jump || o.power >= 0.75)) {
    slowmo(EFFECTS.hitstopScale, EFFECTS.hitstop);
  }
  if (r.special) {
    const sk = specialOf(me);
    G.sk = sk;
    G.charge = 0;
    meetNote('special');
    // 必殺ショットを打てたので、打ち方のヒントはもう出さない
    hintDone('power');
    hintDone('full');
    updateHud();
    sfx.special();
    fx.setSpecial(visibleOnCourt(sk));
    fx.specialHit(ball.p);
    post.pulse(EFFECTS.bloomSpecial, 0.9);
    fx.flash(cssHex(sk.color));
    fx.shake(sk.shake);
    if (HIT_FEEL_ON) hitFeel('special', me, ball.p);
    fx.kick(EFFECTS.specialKick, EFFECTS.specialKickTime, HIT_FEEL_ON ? HIT_FEEL.tiers.special.roll : 0);
    // 見せ場の演出では、止めてアップにしてからスローへ移る。なければ、一瞬止めてすぐスローへ
    if (SP_SHOW_ON) {
      spUpStart(me, sk);
    } else slowmo(EFFECTS.hitstopScale, EFFECTS.specialStop, [SPECIAL.slowmo, SPECIAL.slowmoTime]);
    showMsg(`${sk.name}！`, 'special', '', null, KT[sk.kind]);
  } else if (o.smash) {
    showCombo(o.jump ? 'ジャンプスマッシュ！' : 'スマッシュ！', 'just');
  } else if (o.jump) {
    showCombo('ジャンプショット！', 'just');
  } else if (ch && ch.type === 'pinch') {
    if (!G.lastShot.line && (r.kind === 'spin' || r.kind === 'slice' || r.kind === 'lob')) {
      showCombo('ナイス 立て直し！', 'just');
    }
  } else if (ch && ch.type !== 'lane') {
    // ロブかドロップのチャンス。その球種を、ジャストで打てたかを伝える
    const name = ch.type === 'lob' ? 'ロブ' : 'ドロップ';
    if (r.kind !== ch.type) {
      showCombo(`おしい！ ${name}${TOUCH ? 'ボタン' : `（${ch.type === 'lob' ? 'Q' : 'E'}）`}`, 'miss');
    } else showCombo(o.good ? `ナイス ${name}！` : 'おしい！ タイミング', o.good ? 'just' : 'miss');
    if (r.kind === ch.type && o.good && G.ms && !G.practice) {
      G.ms.lobdrop++;
      hintDone('lobdrop');
    }
  } else if (ch && ch.type === 'lane' && ch.power) {
    showCombo(r.want !== ch.lane ? 'おしい！ 金色へ' : 'おしい！ タイミング', 'miss');
  } else if (r.lob) {
    showCombo('ロブに なった', 'miss');
  } else if (r.slip) {
    showCombo('コースが ずれた', 'miss');
  } else if (o.dive) {
    showCombo('とびこみ！', 'miss');
  }
  // はじめての練習が、できた回数を数えるのに使う（js/tutorial.js）
  bus.emit('shot', {
    res: o.res,
    special: r.special,
    lane: r.lane,
    kind: r.kind,
    counter: !!o.counter,
    practice: !!G.practice,
  });
}

// 飛びこむ。ボールの方へすべりこみ、起き上がるまで動けない
export function startDive(a, tp) {
  const dx = tp.x - a.pos.x;
  const dz = tp.z - a.pos.z;
  const L = Math.hypot(dx, dz) || 1;
  a.vel.set((dx / L) * PLAYER.diveSpeed, 0, (dz / L) * PLAYER.diveSpeed);
  a.recover = (a === me ? PLAYER.diveRecover : CPU.diveRecover) * a.mod.recover;
  // side はキャラから見た左右。CPU は手前を向いているので逆になる
  a.char.act('dive', { side: (Math.sign(dx) || 1) * (a === me ? 1 : -1), dur: a.recover });
  footBurst(a, CONFIG.gear.stepFx.dive);
  sfx.dive(a.pos);
  sfx.gasp(0.5);
}

// ミラクルカウンターの演出。sk は返した CPU の必殺ショット。
// 時間を止めてからスローにし、カメラでボールを追い、ゲージを CONFIG.miracle.stars だけ増やす。
// 相手と違うキャラなら、2人の必殺ショットを合わせた「合体ワザ」になる（js/combos.js）。
// 初めて出した合体ワザは保存する。練習では合体ワザにしない
export function miracleCounter(sk) {
  const M = CONFIG.miracle;
  const col = new THREE.Color(M.color);
  const cb = G.practice ? null : comboOf(me.info.from || me.key, cpu.key);
  const mine = specialOf(me);
  const theirs = sk || specialOf(cpu);
  // スワイプの向きが決まる前でも、すぐに光の軌跡を出す
  G.counter = true;
  // 帯と軌跡の色。ミラクルカウンターは水色、合体ワザは2人の色。CPU が返すか、ポイントが終わると消える
  fx.setSpecial(
    visibleOnCourt(
      cb
        ? { kind: 'combo', trail: 'combo', color: mine.color, color2: theirs.color, stripe: CONFIG.combo.stripe }
        : { kind: 'miracle', trail: 'plain', color: col.getHex() },
    ),
  );
  addCharge(M.stars);
  updateHud();
  meetNote('miracle');
  hintDone('miracle');
  slowmo(EFFECTS.hitstopScale, M.stop, [M.slowScale, M.slow]);
  G.ccam = { t: 0 };
  const found = cb ? findCombo(cb) : false;
  if (cb) {
    showMsg(
      `${cb.name}！`,
      'miracle combo',
      `合体ワザ　★+${M.stars}`,
      { '--ca': cssHex(mine.color), '--cb': cssHex(theirs.color) },
      'wave rainbow',
    );
    showCombo(found ? `発見！ ${comboCount(record.combos)}/${COMBO_TOTAL}` : 'ひっさつを ジャストで 返した！', 'just');
  } else {
    showMsg('ミラクル カウンター！', 'miracle', `★+${M.stars}`, null, 'wave rainbow');
    showCombo('ひっさつを ジャストで 返した！', 'just');
  }
  sfx.miracle();
  if (cb) comboSfx(theirs.kind, mine.kind);
  sfx.voice(me.info.voice, me.cv, me.pos);
  sfx.crowd(1.4);
  fx.flash(cb ? cssHex(mine.color) : M.color);
  fx.ring(ball.p, cb ? mine.color : col.getHex(), 1.6);
  if (cb) fx.ring(ball.p, theirs.color, 1.25);
  fx.burst(ball.p, cb ? CONFIG.combo.burst : 40, 0.9, cb ? [mine.color, theirs.color, 0xffffff] : undefined);
  fx.specialHit(ball.p);
  post.pulse(EFFECTS.bloomSpecial, 0.9);
  fx.shake(0.18);
  fx.kick();
  if (G.ms && !G.practice) G.ms.miracles++;
  if (G.pt) {
    G.pt.miracle = true;
    if (cb) G.pt.combo = cb.name;
  }
  if (found) {
    firstHint('combo', '合体ワザを 発見{ロボ}！ ずかんの「合体ワザ」で 見られる{ロボね}！', { delay: 1.2, once: true });
  }
  bus.emit('miracle', { sk, pos: ball.p.clone(), combo: cb, found });
}

// 合体ワザの音。相手の必殺ショットの音に、少し遅れて自分の必殺ショットの音を重ねる
export function comboSfx(a, b) {
  const S = CONFIG.combo.spx;
  if (S[a]) sfx.spx(S[a], 0.8);
  if (S[b] && S[b] !== S[a]) setTimeout(() => sfx.spx(S[b], 0.8), CONFIG.combo.gap * 1000);
}

// 初めての合体ワザなら、保存して true を返す。この試合で見つけた分（G.ms.found）は、試合の結果に出す
function findCombo(cb) {
  if (!Array.isArray(record.combos)) record.combos = [];
  if (record.combos.includes(cb.key)) return false;
  record.combos.push(cb.key);
  saveRecord();
  G.ms?.found.push(cb);
  return true;
}
