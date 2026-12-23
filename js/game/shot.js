// 打球：コース・球種・必殺ショット・ミラクルカウンター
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
import { windTo } from '../ui/screen-flow.js';

const EFFECTS = CONFIG.fx;
const HIT_FEEL = CONFIG.hitFeel;
const PLAYER = CONFIG.player;
const SHOT = CONFIG.shot;
const CPU = CONFIG.cpu;
const SPECIAL = CONFIG.special;

// だれかが打った直後に呼ぶ
export function onBallStruck() {
  trajectory.start(ball.p, kindColor(ball.kind), specials.hidePath() ? null : predictPath()); // ひっさつで にせもの・消える・高く上がる間は、点線を出さない
  fx.hit(ball.p, kindColor(ball.kind), clamp((ball.v.length() - 10) / 28, 0, 1)); // 打点の輪・帯を新しく
  G.rally++;
  G.beep = 0;
  G.justAt = null;
  G.justLock = false;
  G.specialRoll = undefined;
  cpu.lastD = Infinity;
  updateHud();
  bus.emit('struck', { by: G.hitter, rally: G.rally, practice: !!G.practice });
  const target = G.hitter === 'cpu' ? me : cpu;
  if (target.recover <= 0) target.char.act('split'); // 相手が打った瞬間に小さくジャンプ
  cpu.swung = false;
  target.plan = null;
  target.planTimer = 0;
  if (G.hitter === 'me') cpu.react = CPU.reaction * play.cpuLevel.reaction;
  setLandMarker();
  if (G.practice) practiceStruck();
}

// 落ちる所の印（CPU が打った球だけ）：だます ひっさつ（メテオ・ふわふわ など）は、ほんとうに落ちる所
function setLandMarker() {
  const pr = G.hitter === 'cpu' && G.live ? predict(specials.planBall(), 1) : null;
  landMarker.visible = !!pr;
  if (pr) landMarker.position.set(pr.bounce.x, 0.015, pr.bounce.z);
}

// ひっさつが とちゅうで向きを変えた：点線・落ちる所の印を かきなおし、ふたりとも すぐ動きを考えなおす
export function onReaim() {
  trajectory.update2(kindColor(ball.kind), specials.hidePath() ? null : predictPath());
  if (G.hitter === 'cpu') setLandMarker();
  cpu.planTimer = 0;
  me.planTimer = 0;
}

// 打ち出す：今のボールの位置から、レーン・強さ・球種・当たりの良さで飛ばす
// o = { lane, power, kind, res, q, elapsed, allowSpecial, good, chance, dive, smash }
//   good：「ポン」の前後 special.timing 秒以内に押せたか / chance：打った瞬間のチャンス
// o.aim：-1（左）〜 1（右）の細かいコース（なければ o.lane）
// 返り値 { special, lane（実際に飛んだレーン）, aim（実際のコース）, kind（実際の球種）, lob（意図しないロブになった）, slip（コースがずれた） }
// コース：自分の位置から決める（数字は config.js の shot）
//   まっすぐ振ると、打った所からまっすぐ飛ぶ（右はしにいれば、相手コートの右はしへ）
//   左・右にかたむけるほど、そのがわのサイドラインのきわへ。いちばんかたむけると、ラインのすぐ内がわ
const EDGE = HALF_W - SHOT.edgeMargin;
const courseX = (aim) => {
  const x0 = clamp(ball.p.x, -EDGE, EDGE);
  return aim >= 0 ? lerp(x0, EDGE, aim) : lerp(x0, -EDGE, -aim);
};
// 落ちる所が、相手コートの左・まん中・右のどのレーンか（3つに分けた区切り）
const laneAt = (x) => (x > LANE_X / 2 ? 1 : x < -LANE_X / 2 ? -1 : 0);
// ひっさつショットの型（キャラの special.kind → config.js の specialKinds）。color はキャラの色があれば、そちら
// ひっさつの帯・輪の色：コートと にた色なら 明るく（js/effects.js の awayFrom）。画面の光・ずかんの字は もとの色
export const visibleOnCourt = (sk) => {
  const c = COURTS[stage.state.court] || COURTS.hard;
  const s = c.surface ?? c.swatch;
  return { ...sk, color: awayFrom(sk.color, s), ...(sk.color2 != null ? { color2: awayFrom(sk.color2, s) } : {}) };
};
export const specialOf = (a) => {
  const sp = a.info.special || {};
  const key = CONFIG.specialKinds[sp.kind] ? sp.kind : 'zigzag';
  const k = CONFIG.specialKinds[key];
  return { ...k, kind: key, name: sp.name || 'ひっさつショット', color: sp.color ?? k.color };
};
export const cssHex = (hex) => `#${new THREE.Color(hex).getHexString()}`;
// 横回転の向きと強さ：ねらう向き（左右）へ曲がる。amount：config の curveSpin などの強さ
export function curveSide(from, tx, tz, amount) {
  if (!amount) return 0;
  const dx = Math.sign(tx - from.x) || (Math.random() < 0.5 ? -1 : 1);
  return dx * Math.sign(tz - from.z) * amount;
}

// カーブ（キャラの curve）：スライス・ドロップは、ねらった所へ曲がりながら落ちる
export const curveOf = (a, kind) => (kind === 'slice' || kind === 'drop' ? a.mod.curve * SHOT.curveSpin : 0);
export function shootTo(o) {
  windTo(cpu);
  const ch = o.chance;
  let aim = o.aim ?? o.lane ?? 0;
  const want = laneAt(courseX(aim)); // ねらったレーン（ずれる前）
  const special =
    o.allowSpecial && o.good && ch?.type === 'lane' && ch.power && want === ch.lane && !o.heavy && !o.counter;
  let kind = o.kind || 'spin';
  let lob = false;
  let slip = false;
  if (o.smash || o.jump || o.counter) kind = 'flat';
  else if (!special && o.res !== 'just' && kind !== 'lob' && kind !== 'drop') {
    // ジャストでないとき・飛びこんだときは不安定：コースがずれたり、ふわっとロブになったりする
    const bad = (1 - o.q + (o.dive ? SHOT.diveShaky : 0)) * me.mod.shaky;
    if (Math.random() < SHOT.slipRate * bad) {
      // コースがずれる：左右に大きくぶれる（はしを狙っていたら内側へ）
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
  // 鋭い角度（横に大きく動く球を、いちばんかたむけて打つ）：奥ではなく手前に落ちて、相手を横に走らせる
  const angle =
    clamp(Math.abs(tx - clamp(ball.p.x, -EDGE, EDGE)) / SHOT.angleSpan, 0, 1) *
    THREE.MathUtils.smoothstep(Math.abs(aim), SHOT.angleFrom, 1);
  let tz;
  let T;
  let err;
  const sk = special ? specialOf(me) : null;
  let cx = null;
  // ギアの ラケット（js/gears.js）：強打・スマッシュ（hardT）・ジャストが つづく（rhythm）・ジャストで ない（offJustT）の 速さ。ロブ・ドロップの ずれ（softErr）
  const R = me.gR;
  const hardShot = o.smash || o.jump || o.power >= 0.75;
  let gk = R.hardT && hardShot ? R.hardT : 1;
  if (R.rhythm) gk *= o.res === 'just' ? 1 - R.rhythm * Math.min(R.rhythmMax, G.streak + 1) : R.offJustT; // G.streak は この あと（judgeFeedback）で ふえる
  if (me.gS?.spaceT && stage.state.court === 'space') gk *= me.gS.spaceT; // コスモブーツ：うちゅうで ふみこんで 打つ 球が 速い
  if (special) {
    kind = sk.phys;
    tz = -SPECIAL.depth;
    T = SPECIAL.time * sk.time * me.mod.special;
    err = 0.08; // 型ごとの速さ（config.js の specialKinds）。飛び方は js/specials.js
  } else if (o.counter) {
    // ミラクルカウンター：スワイプした がわ（まん中なら あいての いない がわ）の 深い すみへ 速く（config.js の miracle.shot）
    const MS = CONFIG.miracle.shot;
    const sd = Math.abs(aim) > 0.15 ? Math.sign(aim) : cpu.pos.x > 0 ? -1 : 1;
    cx = sd * rand(...MS.side);
    tz = -rand(...MS.depth);
    T = MS.time * me.mod.shotT;
    err = MS.err;
  } else if (o.heavy) {
    // CPU の「おもい」ひっさつを返した：はじかれて、よわい球（あいての チャンスボール）になる
    kind = 'spin';
    tz = -rand(...o.heavy.depth);
    T = o.heavy.time;
    err = 0.3;
  } else if (o.smash) {
    tz = -rand(9, 10.5);
    T = 0.65 * gk;
    err = (1 - o.q) * 1.2 + 0.1;
  } else if (o.jump) {
    tz = -lerp(9.5, 10.8, o.power);
    T = SHOT.fastTime * 0.85 * me.mod.shotT * gk + (1 - o.q) * 0.2;
    err = (1 - o.q) * 1.2 + 0.15; // ジャンプショット：上から速く
  } else if (kind === 'lob') {
    if (lob) {
      tz = -rand(6.5, 9.5);
      T = rand(2.1, 2.6);
      err = 0.6;
    } // ふわっと浮いてしまった
    else {
      tz = -rand(10, 11);
      T = rand(1.9, 2.2);
      err = (0.35 + (1 - o.q) * 1.5) * (R.softErr || 1);
    } // ねらったロブ：相手の頭をこえて深く
  } else if (kind === 'drop') {
    tz = -rand(1.6, 3.0);
    T = rand(1.25, 1.45);
    err = (0.3 + (1 - o.q) * 1.2) * (R.softErr || 1);
  } else {
    // 前後：ゆっくり振ると、まん中くらい（サービスラインのあたり）。はやく振ると奥。鋭い角度は手前へ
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
  // ミス（ネット・アウト）：はやい・おそい・強く ふった・ライン ぎりぎり・はやい球・とびこみ で おきる（js/miss.js）。ひっさつ・れんしゅうは なし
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
  T *= timeK(); // うちゅうコート：とどくまでの 秒を のばす（ふわ〜っと ゆっくり）
  const Tl = Math.max(0.35, T - (o.elapsed || 0));
  const v = special
    ? specials.launch(sk, { from: ball.p, tx: ax, tz: az, T: Tl, side: -1, recv: cpu.pos })
    : netD !== null
      ? solveNetShot(ball.p, ax, -1, kind, netD)
      : solveShot(ball.p, ax, az, Tl, kind, curveSide(ball.p, ax, az, curveOf(me, kind)));
  if (!special && !miss && !o.smash && !o.jump && !o.counter && kind !== 'lob') {
    v.y += (Math.random() - 0.65) * (1 - o.q) * (kind === 'drop' ? 1.2 : 2.2);
  }
  ball.v.copy(v);
  ball.w.copy(v.w);
  ball.kind = kind;
  ball.bounceK = special ? v.bounceK : null; // ひっさつの はずみ（はねたあと 進まない・大きくはねる など）
  ball.ghost = special && !!v.ghost;
  ball.hold = 0; // すりぬけボール（ネットに 当たらない）
  return { special, lane: cx !== null ? laneAt(cx) : lane, want, aim, tx: cx ?? tx, kind, lob, slip, miss };
}

// 打った結果の表示（レーンが光る・ジャスト・必殺ショット・球種・チャンスをのがした理由・不安定な球）
export function finishShot(o, r) {
  const ch = o.chance;
  // 戦術のふりかえり用：ピンチだったか、向きを変えた（ストレート）か、どこから打ったか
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
  G.counter = !!o.counter && !r.special; // ミラクルカウンターの 球（CPU が 返しにくい）
  G.myLanes = [...G.myLanes, r.lane].slice(-2);
  signs.lanes[r.lane + 1].flash = 1;
  me.twist = -(r.aim ?? o.lane) * 0.45;
  judgeFeedback(o.res);
  if (!HIT_FEEL_ON) {
    G.squash = G.squashT = 0.12;
    G.squashK = 1;
  } // HF_ON：打った しゅんかんに 段ごとに（hitFeel）
  if (r.special || o.smash || o.jump || o.power >= 0.75) sfx.voice(me.info.voice, me.cv, me.pos);
  if (!HIT_FEEL_ON && !r.special && (o.res === 'just' || o.smash || o.jump || o.power >= 0.75)) {
    slowmo(EFFECTS.hitstopScale, EFFECTS.hitstop);
  } // ヒットストップ：一瞬止まる
  if (r.special) {
    const sk = specialOf(me);
    G.sk = sk;
    G.charge = 0;
    meetNote('special');
    hintDone('power');
    hintDone('full'); // ひっさつを 打てた：もう 教えない
    updateHud();
    sfx.special();
    fx.setSpecial(visibleOnCourt(sk));
    fx.specialHit(ball.p);
    post.pulse(EFFECTS.bloomSpecial, 0.9); // Bloom を一瞬強める
    fx.flash(cssHex(sk.color));
    fx.shake(sk.shake);
    if (HIT_FEEL_ON) hitFeel('special', me, ball.p); // VS-4a：ボールの つぶれ・ラケットの しなり・低い「ドン」
    fx.kick(EFFECTS.specialKick, EFFECTS.specialKickTime, HIT_FEEL_ON ? HIT_FEEL.tiers.special.roll : 0);
    if (SP_SHOW_ON) {
      spUpStart(me, sk);
    } // VS-4b：止めて アップ → スロー
    else slowmo(EFFECTS.hitstopScale, EFFECTS.specialStop, [SPECIAL.slowmo, SPECIAL.slowmoTime]); // 当たった瞬間に止まる → スロー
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
    // ロブ・ドロップチャンス：そのボタンで、ポンで打てたか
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
  bus.emit('shot', {
    res: o.res,
    special: r.special,
    lane: r.lane,
    kind: r.kind,
    counter: !!o.counter,
    practice: !!G.practice,
  }); // うった けっか（はじめての れんしゅうが 数える）
}

// 飛びこむ：ボールの方へすべりこみ、起き上がるまで動けない
export function startDive(a, tp) {
  const dx = tp.x - a.pos.x;
  const dz = tp.z - a.pos.z;
  const L = Math.hypot(dx, dz) || 1;
  a.vel.set((dx / L) * PLAYER.diveSpeed, 0, (dz / L) * PLAYER.diveSpeed);
  a.recover = (a === me ? PLAYER.diveRecover : CPU.diveRecover) * a.mod.recover;
  a.dive = { t: 0, side: Math.sign(dx) || 1 };
  a.char.act('dive', { side: (Math.sign(dx) || 1) * (a === me ? 1 : -1), dur: a.recover }); // キャラから見た左右。dur：起き上がって動けるようになるまで
  footBurst(a, CONFIG.gear.stepFx.dive); // ギアの くつ：とびこむ ときに つぶ（G-3）
  sfx.dive(a.pos);
  sfx.gasp(0.5);
}

// ミラクルカウンター：止まる → スロー・ボールに 寄る カメラ・「ミラクル カウンター！」・★+2（ジャストの ★+1 に くわえて）
//   sk：返した CPU の ひっさつ。できごと係に 'miracle' を 出す
//   ちがう キャラ どうしなら 合体ワザ（js/combos.js）：名前・2人の 色の 帯と 光の つぶ・2人の ひっさつの 音。はじめての ワザは「はっけん！」と 保存
//   れんしゅう（はじめての れんしゅうの 7 も）は ふつうの ミラクルカウンター
export function miracleCounter(sk) {
  const M = CONFIG.miracle;
  const col = new THREE.Color(M.color);
  const cb = G.practice ? null : comboOf(me.info.from || me.key, cpu.key);
  const mine = specialOf(me);
  const theirs = sk || specialOf(cpu);
  G.counter = true; // スワイプの 向きが まだでも（あとで 打ち直す）、すぐ 光の つぶを 出す
  // 帯と 玉の 軌跡：ミラクルは 水色・合体ワザは 2人の 色（CPU が 返すか、ポイントが おわると もどる）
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

// 合体ワザの 音：あいての ひっさつの 音 → すこし あとに 自分の ひっさつの 音
export function comboSfx(a, b) {
  const S = CONFIG.combo.spx;
  if (S[a]) sfx.spx(S[a], 0.8);
  if (S[b] && S[b] !== S[a]) setTimeout(() => sfx.spx(S[b], 0.8), CONFIG.combo.gap * 1000);
}

// はじめての 合体ワザなら 保存して true（record.combos・この しあいの G.ms.found）
function findCombo(cb) {
  if (!Array.isArray(record.combos)) record.combos = [];
  if (record.combos.includes(cb.key)) return false;
  record.combos.push(cb.key);
  saveRecord();
  G.ms?.found.push(cb);
  return true;
}
