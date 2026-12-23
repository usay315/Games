// CPU の球。打てるかどうかの判断、コースと球種の選び方、必殺ショットの演出
import { CONFIG } from '../config.js';
import { HALF_L, HALF_W, timeK } from '../ball.js';
import { rateCpu, rollMiss } from '../miss.js';
import { sfx } from '../sound.js';
import { KT } from '../uifx.js';
import { clamp, rand, gauss } from '../util.js';
import { me, cpu } from './actors.js';
import { HIT_FEEL_ON, slowmo, feelTier, hitFeel, specialShotFx } from './feel.js';
import { CPU_REACH_HIGH, cpuAtNet, cpuCanVolley, cpuSweet } from './hit-range.js';
import { knockBack, isForehand } from './movement.js';
import { fx, stage, specials } from './scene-setup.js';
import { aimShot, launchBall, onBallStruck, specialOf, startDive, windTo } from './shot.js';
import { G, play, ball } from './state.js';
import { snapBall } from './swing-timing.js';
import { firstHint } from '../ui/hints.js';
import { showMsg, showTip } from '../ui/hud.js';
import { coachSay } from '../ui/navigator.js';

const EFFECTS = CONFIG.fx;
const SHOT = CONFIG.shot;
const CPU = CONFIG.cpu;
const CPU_SPECIAL = CONFIG.cpuSpecial;
const TACTICS = CONFIG.tactics;
const RALLY_PRACTICE = CONFIG.practice.rally;

// CPU の届く所に球が来ていたら打ち返す。1/120 秒ごとに呼ぶ（js/game/loop.js）
export function tryCpuHit() {
  if (!G.live || G.hitter !== 'me' || ball.netHit || G.serveFlight || ball.p.z > 0) return;
  // マト当てとはじめての練習では、ロボマルは打ち返さない
  if (G.practice?.kind === 'target' || G.practice?.kind === 'tut') return;
  if (G.bossCrit) return; // クリティカルを受けて、のけぞっている
  const contact = findContact();
  if (!contact) return;
  const { volley, smash, dive } = contact;
  if (!returnSpecial()) {
    // 返せないときも、近ければ飛びこむ
    if (dive) startDive(cpu, ball.p);
    return;
  }
  // 飛んでいた必殺ショットはここで終わる。「ファイアショット」を返したときは heavy に設定が入り、押されて弱い球になる
  const heavy = specials.struck();
  if (heavy) knockBack(cpu, heavy.push);
  // 体勢をくずされた度合い（0〜1.4）。遠いほど、走らされているほど大きい
  const stretch = dive || G.specialRoll ? 1 : contact.far + clamp(cpu.vel.length() / CPU.speed - 0.6, 0, 0.4);
  const situation = {
    volley,
    smash,
    dive,
    heavy,
    stretch,
    coop: G.practice?.kind === 'rally', // 100回ラリーでは、返しやすい球を打つ
    comfy: stretch < 0.3, // 余裕をもって打てる
    inside: cpu.pos.z > -(HALF_L - 1.2), // コートの中で打てる短い球
  };
  const special = wantsSpecial(situation) ? specialOf(cpu) : null;
  const shot = { attack: false, ...chooseShot(situation, special) };
  const inSpeed = ball.v.length(); // 来た球の速さ（m/s）
  launchShot(situation, shot, special, inSpeed);
  G.hitter = 'cpu';
  G.bounces = 0;
  G.cpuStretch = stretch;
  // 強打かスマッシュか。me のギア「アイスクリスタル」が、ジャストの幅を広げるのに使う
  G.inHard = smash || (shot.attack && !special && shot.kind === 'flat');
  if (special) announceSpecial(special);
  else if (situation.comfy && !G.specialRoll && !situation.coop) gainCpuCharge();
  swingAtBall(situation, shot.kind, inSpeed);
  setWaitingSpot(situation, shot.attack);
  if (dive) startDive(cpu, ball.p);
  onBallStruck();
}

// ---------- 打てるか ----------

// 球が CPU の届く所にあれば、打ち方を返す。まだ引きつけるときと、届かないときは null。
// far は、打ちやすい距離なら 0、届く限界なら 1
function findContact() {
  // ふつうはバウンドしてから打つ。ネットに出ているときは、はねる前のボレーもする
  const volley = cpuCanVolley(ball.p, G.bounces);
  if (G.bounces !== 1 && !volley) return null;
  const d = Math.hypot(ball.p.x - cpu.pos.x, ball.p.z - cpu.pos.z);
  const lastD = cpu.lastD;
  cpu.lastD = d;
  if (ball.p.y > CPU_REACH_HIGH || cpu.recover > 0) return null;
  // 打ちやすい距離（sweet）まで引きつけて打つ。
  // その前に離れていく球は、届けば体勢をくずして打ち、届かなければ飛びこむ
  const leaving = d > lastD;
  const dying = G.bounces === 1 && ball.v.y < 0 && ball.p.y < 0.45; // 2回目のバウンドの直前
  const lastChance = leaving || dying;
  const sweet = cpuSweet();
  const reach = CPU.reach * cpu.mod.reach * CONFIG.physics.reachK;
  const dive = lastChance && d >= reach && d < reach + CPU.dive + cpu.mod.dive + cpu.mod.diveR;
  if (!(d <= sweet || (lastChance && d < reach) || dive)) return null;
  return { volley, dive, smash: ball.p.y > SHOT.smashHeight, far: clamp((d - sweet) / (reach - sweet), 0, 1) };
}

// 飛んできたのが必殺ショットかミラクルカウンターなら、返せるかを確率で決める。ふつうの球はいつも返せる。
// 決めるのは1球につき1回だけで、結果は G.specialRoll に残す
function returnSpecial() {
  const special = G.special;
  if (!special && !G.counter) return true;
  if (G.specialRoll === undefined) {
    const { returnRate } = play.cpuLevel;
    // ミラクルカウンターは、必殺ショットより少し返しやすい
    G.specialRoll = Math.random() < (special ? returnRate : Math.min(0.9, returnRate + CONFIG.miracle.returnAdd));
  }
  if (!G.specialRoll) return false;
  if (special) G.special = false;
  else G.counter = false;
  fx.setSpecial(false);
  if (special) showTip('返された！', 'miss');
  return true;
}

// ---------- 打つ球を選ぶ ----------

// 必殺ショットを打つか。ゲージがたまっていて、体勢をくずされていないときに打つ
function wantsSpecial({ coop, heavy, smash, volley, stretch }) {
  const inRageZone = G.bossZone;
  G.bossZone = false;
  if (coop || heavy || smash || G.specialRoll) return false;
  // ボス戦では、いかりゾーンに入った球を必ず必殺ショットで返す
  if (inRageZone && cpu.info.special) return true;
  return G.cpuCharge >= cpuSpecialNeed() && !volley && stretch < CPU_SPECIAL.maxStretch && G.rally >= 2;
}

// me のいない側（-1 左、1 右）
const openSide = () => (me.pos.x > 0 ? -1 : 1);
// クロス（斜め向かい）の側。中央で打つときは、me のいない側
const crossSide = () => (Math.abs(cpu.pos.x) > 0.6 ? -Math.sign(cpu.pos.x) : openSide());

// コースと球種を選ぶ。tx と tz は落とす場所、T は届くまでの秒数、attack は攻める球か。
// ラリーはクロスが基本で、向きを変えるのは余裕があるときだけ。短い球は攻める
function chooseShot({ coop, heavy, smash, volley, stretch, comfy, inside }, special) {
  const open = openSide();
  if (coop) {
    const { follow, spread, z, time } = RALLY_PRACTICE;
    const tx = clamp(me.pos.x * follow + rand(-spread, spread), -(HALF_W - 0.8), HALF_W - 0.8);
    return { tx, tz: rand(...z), T: rand(...time), kind: 'spin' };
  }
  if (heavy) {
    // 「ファイアショット」を返した。はじかれて、me のチャンスになる短く浮いた球が上がる
    const T = heavy.time / cpu.mod.shotT;
    return { tx: rand(-heavy.side, heavy.side), tz: rand(...heavy.depth), T, kind: 'spin' };
  }
  if (special) {
    // me のいない側の深い所へ打つ。型ごとの速さは cpuTime で、子どもでも返せるように、自分用の time とは別に決めてある。
    // specialT はギアのラケット「ドラゴンフレイム」の効き目
    const time = CPU_SPECIAL.time * special.cpuTime * play.cpuLevel.shotTime * (cpu.gR.specialT || 1);
    return {
      tx: open * rand(...CPU_SPECIAL.side),
      tz: rand(...CPU_SPECIAL.depth),
      T: time / cpu.mod.shotT,
      kind: special.phys,
      attack: true,
    };
  }
  if (smash) return { tx: open * rand(1.5, 3.4), tz: rand(8.5, 10.5), T: 0.72, kind: 'flat' };
  if (stretch > 0.6) return pinchShot();
  if (volley) return { tx: open * rand(1.5, 3.4), tz: rand(5, 9), T: rand(0.8, 1.0), kind: 'flat' };
  if (meAtNet()) return passingShot(open);
  if (inside && comfy) return shortBallShot(open);
  if (comfy && Math.abs(me.pos.x) > 2.2 && Math.random() < CPU.aggression * play.cpuLevel.aggression) {
    // ふつうのラリーでも、余裕があって me が外に出ていれば、空いた側へ打つ
    return {
      tx: open * rand(2.2, 3.6),
      tz: rand(8.5, 10.5),
      T: rand(CPU.minTime, (CPU.minTime + CPU.maxTime) / 2),
      kind: Math.random() < 0.5 ? 'flat' : 'spin',
      attack: true,
    };
  }
  return rallyShot(comfy);
}

const meAtNet = () => me.pos.z < TACTICS.netZ + 0.5;

// ピンチ。無理に向きを変えず、高く深く返す。me がネットにいるときは、高いロブで立て直す
function pinchShot() {
  if (meAtNet() || Math.random() < 0.3) {
    return { tx: rand(-2, 2), tz: rand(9, 10.8), T: rand(2.1, 2.5), kind: 'lob' };
  }
  return {
    tx: crossSide() * rand(0.8, 2.4),
    tz: rand(8.5, 10.3),
    T: CPU.maxTime + 0.25,
    kind: Math.random() < 0.6 ? 'slice' : 'spin',
  };
}

// me がネットにいる。とても近ければロブで頭を越し、そうでなければ空いた側へ速く打って抜く
function passingShot(open) {
  if (me.pos.z < TACTICS.closeNetZ && Math.random() < 0.5) {
    return { tx: rand(-2, 2), tz: rand(9.5, 11), T: rand(1.8, 2.1), kind: 'lob' };
  }
  return {
    tx: open * rand(2.4, 3.6),
    tz: rand(6, 9.5),
    T: rand(CPU.minTime * 0.85, CPU.minTime),
    kind: Math.random() < 0.5 ? 'flat' : 'spin',
    attack: true,
  };
}

// 短い球は前に入って攻める。me が深く下がっていれば、ときどきドロップを打つ
function shortBallShot(open) {
  if (me.pos.z > TACTICS.deepZ && Math.random() < 0.35 * play.cpuLevel.aggression) {
    return { tx: open * rand(1.6, 3.0), tz: rand(1.6, 2.6), T: rand(1.0, 1.2), kind: 'drop' };
  }
  return {
    tx: open * rand(2.2, 3.6),
    tz: rand(8, 10.5),
    T: rand(CPU.minTime * 0.9, CPU.minTime + 0.1),
    kind: Math.random() < 0.55 ? 'flat' : 'spin',
    attack: true,
  };
}

// ふつうのラリー。クロスに深く返し、余裕があるときだけ、ときどきストレートに打つ
function rallyShot(comfy) {
  const straight = comfy && Math.random() < 0.18 * play.cpuLevel.aggression;
  const shot = {
    tx: (straight ? -crossSide() : crossSide()) * rand(1.0, 3.0),
    tz: rand(8.3, 10.5),
    T: rand((CPU.minTime + CPU.maxTime) / 2, CPU.maxTime),
    kind: 'spin',
  };
  if (Math.random() < CPU.sliceRate) {
    shot.kind = 'slice';
    shot.T += 0.15;
  }
  return shot;
}

// ---------- 打ち出す ----------

const isSoft = (kind) => kind === 'lob' || kind === 'drop';

// 選んだ球に、ギアの効き目・コースのブレ・ミスを加えて打ち出す
function launchShot({ coop, heavy, smash, volley, dive, stretch }, shot, special, inSpeed) {
  const { kind, attack } = shot;
  let { T } = shot;
  // 必殺ショット、100回ラリー、はじかれた弱い球には、ギアの効き目がなく、ミスも起きない
  const ordinary = !coop && !special && !heavy;
  const racket = cpu.gR;
  // ギアの効き目は自分と同じ。hardT は攻める球・ボレー・スマッシュ、spaceT は宇宙コートで打つ球、softErr はロブとドロップにかかる。
  // CPU の打球にはジャストの判定がないので、ジャストに関わる効き目（rhythm・justAdd・miracleWin・hardWin）は使わない
  if (ordinary && racket.hardT && (smash || volley || attack)) T *= racket.hardT;
  if (ordinary && cpu.gS.spaceT && !isSoft(kind) && stage.state.court === 'space') T *= cpu.gS.spaceT;
  T *= cpu.mod.shotT * timeK();
  windTo(me);
  const err = coop
    ? RALLY_PRACTICE.err
    : CPU.error *
      cpu.mod.cpuErr *
      (0.5 + stretch * CPU.stretchError) *
      (volley ? 0.8 : 1) *
      (special ? 0.4 : 1) * // 必殺ショットはぶれにくい
      (racket.softErr && isSoft(kind) ? racket.softErr : 1);
  const x = shot.tx + gauss() * err;
  const z = shot.tz + gauss() * err;
  let miss = null;
  if (ordinary) {
    const rate = rateCpu({
      stretch,
      inSpeed,
      deep: (-cpu.pos.z - (HALF_L - 0.5)) / 2,
      attack,
      rally: G.rally,
      dive,
      special: !!G.specialRoll,
      err: cpu.mod.cpuErr * (play.cpuLevel.miss ?? 1),
    });
    miss = rollMiss(rate, kind, ball.p.y);
  }
  G.cpuMiss = miss?.cause ?? null;
  const v = special
    ? specials.launch(special, { from: ball.p, tx: x, tz: z, T, side: 1, recv: me.pos, cpu: true })
    : aimShot(cpu, kind, x, z, T, miss);
  launchBall(v, kind);
}

// ラケットを振る動きと、打った音・手ごたえ
function swingAtBall({ smash, volley }, kind, inSpeed) {
  if (smash) {
    cpu.char.act('smash');
    if (ball.p.y > SHOT.jumpHeight) cpu.char.jump();
  } else if (!cpu.swung || cpu.char.actName() === 'smash') {
    cpu.char.act(isForehand(cpu, ball.p.x) ? 'fore' : 'back', { volley });
  }
  cpu.char.hit(ball.p);
  snapBall(cpu);
  if (cpu.gRd?.spark) fx.burst(ball.p, CONFIG.gear.sparkN, 0.35, [cpu.gRd.spark, 0xffffff]);
  const loudness = kind === 'flat' ? 0.85 : isSoft(kind) ? 0.35 : 0.6;
  sfx.hit(loudness, { pos: ball.p, kind, hard: smash, smash, speed: inSpeed });
  if (HIT_FEEL_ON) {
    // 必殺ショットの手ごたえは、specialShotFx で出している
    if (!G.special || G.specialBy !== 'cpu') {
      hitFeel(feelTier({ smash, power: isSoft(kind) ? 0.3 : 0.6, kind }), cpu);
    }
    if (smash) sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
  } else {
    G.squash = G.squashT = 0.12;
    G.squashK = 1;
    if (smash) {
      sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
      slowmo(EFFECTS.hitstopScale, EFFECTS.hitstop);
    }
  }
}

// 打ったあと、次の球を待つ位置を決める
function setWaitingSpot({ coop, inside }, attack) {
  const { z } = cpu.pos;
  // 攻めたあとと短い球を打ったあとは、ネットに出ることがある
  const rush =
    !coop &&
    (cpuAtNet() ||
      (z > -9 && Math.random() < CPU.netRush) ||
      (attack && Math.random() < (inside ? 0.6 : CPU.approachRate)));
  if (rush) {
    cpu.target.set(ball.p.x * 0.3, 0, -3.8);
    return;
  }
  // 深く下げられたときは、その場で待つ
  const stay = !coop && z < -(CONFIG.special.deepZ + 0.2);
  cpu.target.set(ball.p.x * 0.25, 0, stay ? z : -CPU.homeZ);
}

// ---------- 必殺ショットとゲージ ----------

// 必殺ショットの演出を出し、名前とヒントを見せる
function announceSpecial(special) {
  cpuSpecialFx(special);
  // その試合で最初の必殺ショットのとき、ミラクルカウンターのやり方を教える。
  // コーチ OFF のときは、まだ覚えていない人にだけ出す（firstHint）
  if (!G.cpuSpecials) {
    const text = 'ジャストで 返すと ミラクル カウンターだ{ロボ}！';
    if (G.coach) coachSay(text, 'surprised', 0, 'just');
    else firstHint('miracle', text, { mood: 'surprised', voice: 'just' });
  }
  G.cpuSpecials = (G.cpuSpecials || 0) + 1;
  showMsg(`${cpu.name}の ${special.name}！`, 'bad', special.hint || '返せるかな？', null, KT[special.kind]);
}

// CPU の必殺ショットの演出（帯・光・スロー）。はじめての練習で見せる必殺ショットにも使う
export function cpuSpecialFx(special) {
  G.cpuCharge = 0;
  G.cpuWarned = false;
  G.special = true;
  G.specialBy = 'cpu';
  sfx.special();
  sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
  G.sk = special;
  specialShotFx(cpu, special);
}

// 余裕をもって打てた球で、ゲージをためる。満タンになったら1回だけ知らせる
function gainCpuCharge() {
  const need = cpuSpecialNeed();
  G.cpuCharge = Math.min(need, (G.cpuCharge || 0) + (G.hap === 'gold' ? CONFIG.happen.gold.cpu : 1));
  if (G.cpuCharge >= need && !G.cpuWarned) {
    G.cpuWarned = true;
    sfx.charge();
    coachSay(`${cpu.name}の ひっさつ ★が たまった{ロボ}！`, 'surprised', 0, 'careful');
  }
}

// CPU が必殺ショットを打つのに要るゲージの数。キャラのテクニック、CPU の強さ、ボスの種類で変わる。
// テクニックが高くても減らさない。減らすと、テクニックの高い CPU が強くなりすぎる。
// cpuNeed は、me がへんしんチケット「ダーク」を使ったときに増える分
export function cpuSpecialNeed() {
  return clamp(
    CPU_SPECIAL.need +
      Math.max(0, cpu.mod.charge - 3) +
      (play.cpuLevel.specialNeed || 0) +
      (CONFIG.variants[cpu.variant]?.specialNeed || 0) +
      (CONFIG.variants[me.variant]?.me?.cpuNeed || 0),
    2,
    9,
  );
}
