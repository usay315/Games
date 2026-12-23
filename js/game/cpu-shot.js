// CPU のショット
import { CONFIG } from '../config.js';
import { HALF_L, HALF_W, solveShot, solveNetShot, timeK } from '../ball.js';
import { rateCpu, rollMiss, missAim } from '../miss.js';
import { sfx } from '../sound.js';
import { KT } from '../uifx.js';
import { clamp, rand, gauss } from '../util.js';
import { me, cpu } from './actors.js';
import { HIT_FEEL_ON, SP_SHOW_ON, slowmo, feelTier, hitFeel, spUpStart } from './feel.js';
import { knockBack, isForehand } from './movement.js';
import { post, fx, stage, specials } from './scene-setup.js';
import { onBallStruck, visibleOnCourt, specialOf, cssHex, curveSide, curveOf, startDive } from './shot.js';
import { G, play, ball } from './state.js';
import { snapBall } from './swing-timing.js';
import { firstHint } from '../ui/hints.js';
import { showMsg, showTip } from '../ui/hud.js';
import { coachSay } from '../ui/navigator.js';
import { windTo } from '../ui/screen-flow.js';

const EFFECTS = CONFIG.fx;
const HIT_FEEL = CONFIG.hitFeel;
const SHOT = CONFIG.shot;
const CPU = CONFIG.cpu;
const SPECIAL = CONFIG.special;
const HAPPEN = CONFIG.happen;

export function tryCpuHit() {
  if (!G.live || G.hitter !== 'me' || ball.netHit || G.serveFlight || ball.p.z > 0) return;
  if (G.practice?.kind === 'target' || G.practice?.kind === 'tut') return; // マトあて・はじめての れんしゅう：ロボマルは 打ちかえさない
  if (G.bossCrit) return; // ⑤ ボス HP バトル：マトに あたって のけぞっている
  const coop = G.practice?.kind === 'rally'; // 100かいラリー：あなたの近くへ やさしく かえす
  const atNet = cpu.pos.z > -7;
  // ふつうはバウンドしてから。ネットに出ているときはボレーもする
  const volley = G.bounces === 0 && atNet && ball.p.z < -0.5;
  if (G.bounces !== 1 && !volley) return;
  const d = Math.hypot(ball.p.x - cpu.pos.x, ball.p.z - cpu.pos.z);
  const lastD = cpu.lastD;
  cpu.lastD = d;
  if (ball.p.y > SHOT.reachHigh - 0.4 || cpu.recover > 0) return;
  const cSmash = ball.p.y > SHOT.smashHeight;
  // ちょうどいい距離まで引きつけて打つ。そこまで来ずに離れていく球は、届けば打つ（くずされた）／届かなければ飛びこむ
  const leaving = d > lastD;
  const dying = G.bounces === 1 && ball.v.y < 0 && ball.p.y < 0.45; // もうすぐ2回目のバウンド
  const rk = CONFIG.physics.reachK;
  const cReach = CPU.reach * cpu.mod.reach * rk;
  const cSweet = CPU.sweet * cpu.mod.reach * rk;
  const dive = (leaving || dying) && d >= cReach && d < cReach + CPU.dive + cpu.mod.dive + cpu.mod.diveR;
  if (!(d <= cSweet || ((leaving || dying) && d < cReach) || dive)) return;
  if (G.special) {
    // 必殺ショットは、ときどきしか返せない（返せないときも飛びつきはする）
    if (G.specialRoll === undefined) G.specialRoll = Math.random() < play.cpuLevel.returnRate;
    if (!G.specialRoll) {
      if (dive) startDive(cpu, ball.p);
      return;
    }
    G.special = false;
    fx.setSpecial(false);
    showTip('返された！', 'miss');
  } else if (G.counter) {
    // ミラクルカウンターの 球：ひっさつより 少し 返しやすい（config.js の miracle.returnAdd）
    if (G.specialRoll === undefined) {
      G.specialRoll = Math.random() < Math.min(0.9, play.cpuLevel.returnRate + CONFIG.miracle.returnAdd);
    }
    if (!G.specialRoll) {
      if (dive) startDive(cpu, ball.p);
      return;
    }
    G.counter = false;
    fx.setSpecial(false);
  }
  const heavy = specials.struck(); // 飛んでいた ひっさつは おわり。「おもい」を返すと はじかれて よわい球に
  if (heavy) knockBack(cpu, heavy.push);
  const stretch =
    dive || G.specialRoll
      ? 1
      : clamp((d - cSweet) / (cReach - cSweet), 0, 1) + clamp(cpu.vel.length() / CPU.speed - 0.6, 0, 0.4);
  // 一流の考え方：ラリーはクロス（ななめ）が基本、向きを変えるのは余裕があるとき、みじかい球は攻める、
  // ドロップは「相手が深く・自分がコートの中」、ロブは「相手がネットにとても近い」か「自分がピンチ」
  const TC = CONFIG.tactics;
  const meNet = me.pos.z < TC.netZ + 0.5;
  const meClose = me.pos.z < TC.closeNetZ;
  const meDeep = me.pos.z > TC.deepZ;
  const cross = cpu.pos.x > 0.6 ? -1 : cpu.pos.x < -0.6 ? 1 : me.pos.x > 0 ? -1 : 1; // クロスの向き（自分と反対側）
  const open = me.pos.x > 0 ? -1 : 1; // 相手（あなた）のいない側
  const inside = cpu.pos.z > -(HALF_L - 1.2); // コートの中で打てる＝みじかい球
  const comfy = stretch < 0.3; // 余裕をもって打てる
  const A = CPU.aggression * play.cpuLevel.aggression;
  let tx;
  let tz;
  let T;
  let kind = 'spin';
  let attack = false;
  // 必殺ショット：ゲージがたまっていて、くずされていないとき。あなたのいない側の深いところへ、速く
  const CS = CONFIG.cpuSpecial;
  // ⑤ ボス HP バトル：いかりゾーンに はねた 球は、かならず ひっさつで かえす（ジャストで かえせば ミラクルカウンター）
  const zoneFire = G.bossZone && !coop && !heavy && !cSmash && !G.specialRoll && !!cpu.info.special;
  G.bossZone = false;
  const fire =
    zoneFire ||
    (!coop &&
      !heavy &&
      G.cpuCharge >= cpuSpecialNeed() &&
      !cSmash &&
      !volley &&
      !G.specialRoll &&
      stretch < CS.maxStretch &&
      G.rally >= 2);
  const csk = fire ? specialOf(cpu) : null;
  if (coop) {
    const R = CONFIG.practice.rally;
    tx = clamp(me.pos.x * R.follow + rand(-R.spread, R.spread), -(HALF_W - 0.8), HALF_W - 0.8);
    tz = rand(...R.z);
    T = rand(...R.time);
  } else if (heavy) {
    // あなたの「おもい」ひっさつを返した：はじかれて、みじかく ふわっとした球（あなたの チャンス）
    tx = rand(-heavy.side, heavy.side);
    tz = rand(...heavy.depth);
    T = heavy.time / cpu.mod.shotT;
    kind = 'spin';
  } else if (fire) {
    // 型ごとの速さは cpuTime（子どもが返せるよう 1 に近く）。返せるかは、どの型でも同じくらい
    tx = open * rand(...CS.side);
    tz = rand(...CS.depth);
    T = (CS.time * csk.cpuTime * play.cpuLevel.shotTime * (cpu.gR.specialT || 1)) / cpu.mod.shotT;
    kind = csk.phys;
    attack = true; // ギアの ラケット（ドラゴン）：ひっさつが 速い
  } else if (cSmash) {
    tx = open * rand(1.5, 3.4);
    tz = rand(8.5, 10.5);
    T = 0.72;
    kind = 'flat'; // スマッシュ
  } else if (stretch > 0.6) {
    // ピンチ：むりに向きを変えず、高く深く。相手がネットなら、高いロブで立て直す
    if (meNet || Math.random() < 0.3) {
      tx = rand(-2, 2);
      tz = rand(9, 10.8);
      T = rand(2.1, 2.5);
      kind = 'lob';
    } else {
      tx = cross * rand(0.8, 2.4);
      tz = rand(8.5, 10.3);
      T = CPU.maxTime + 0.25;
      kind = Math.random() < 0.6 ? 'slice' : 'spin';
    }
  } else if (volley) {
    tx = open * rand(1.5, 3.4);
    tz = rand(5, 9);
    T = rand(0.8, 1.0);
    kind = 'flat'; // ボレー：相手のいない側へ
  } else if (meNet) {
    // 相手がネット：とても近ければ攻めのロブ、そうでなければ相手のいない側へ低く速く（パッシング）
    if (meClose && Math.random() < 0.5) {
      tx = rand(-2, 2);
      tz = rand(9.5, 11);
      T = rand(1.8, 2.1);
      kind = 'lob';
    } else {
      tx = open * rand(2.4, 3.6);
      tz = rand(6, 9.5);
      T = rand(CPU.minTime * 0.85, CPU.minTime);
      kind = Math.random() < 0.5 ? 'flat' : 'spin';
      attack = true;
    }
  } else if (inside && comfy) {
    // みじかい球：前に入って攻める。相手が深く下がっていれば、ときどきサイドへドロップ
    if (meDeep && Math.random() < 0.35 * play.cpuLevel.aggression) {
      tx = open * rand(1.6, 3.0);
      tz = rand(1.6, 2.6);
      T = rand(1.0, 1.2);
      kind = 'drop';
    } else {
      tx = open * rand(2.2, 3.6);
      tz = rand(8, 10.5);
      T = rand(CPU.minTime * 0.9, CPU.minTime + 0.1);
      kind = Math.random() < 0.55 ? 'flat' : 'spin';
      attack = true;
    }
  } else if (comfy && Math.abs(me.pos.x) > 2.2 && Math.random() < A) {
    // ふつうのラリーでも、余裕があって相手が外に出ていたら、空いた方へ（向きを変える）
    tx = open * rand(2.2, 3.6);
    tz = rand(8.5, 10.5);
    T = rand(CPU.minTime, (CPU.minTime + CPU.maxTime) / 2);
    kind = Math.random() < 0.5 ? 'flat' : 'spin';
    attack = true;
  } else {
    // ふつうのラリー：クロスに深く。余裕があるときだけ、ときどきストレートへ
    const line = comfy && Math.random() < 0.18 * play.cpuLevel.aggression;
    tx = (line ? -cross : cross) * rand(1.0, 3.0);
    tz = rand(8.3, 10.5);
    T = rand((CPU.minTime + CPU.maxTime) / 2, CPU.maxTime);
    if (Math.random() < CPU.sliceRate) {
      kind = 'slice';
      T += 0.15;
    }
  }
  // ギアの ラケット（G-2b・自分と 同じ 効き目）：強打・スマッシュ・ボレー（hardT）・うちゅうで ふみこむ（コスモブーツ spaceT）の 速さ・ロブ・ドロップの ずれ（softErr）
  //   CPU は ジャストが ないので、ジャストの 効き目（rhythm・justAdd・miracleWin・hardWin）は 効かない
  const cR = cpu.gR;
  const cHard = !coop && !fire && !heavy && (cSmash || volley || attack);
  if (cR.hardT && cHard) T *= cR.hardT;
  if (cpu.gS.spaceT && !coop && !fire && !heavy && kind !== 'lob' && kind !== 'drop' && stage.state.court === 'space') {
    T *= cpu.gS.spaceT;
  }
  T *= cpu.mod.shotT * timeK();
  windTo(me);
  const err = coop
    ? CONFIG.practice.rally.err
    : CPU.error *
      cpu.mod.cpuErr *
      (0.5 + stretch * CPU.stretchError) *
      (volley ? 0.8 : 1) *
      (fire ? 0.4 : 1) * // 必殺ショットはぶれにくい
      (cR.softErr && (kind === 'lob' || kind === 'drop') ? cR.softErr : 1);
  let cx = tx + gauss() * err;
  let cz = tz + gauss() * err;
  const inSpeed = ball.v.length(); // 来た球の速さ（打つ音の高さ・大きさ・はやい球の ミス）
  // CPU の ミス（ネット・アウト）：くずされた・はやい球・さげられた・せめた・ラリーが ながい・とびこみ・ひっさつを かえした（js/miss.js）
  //   つよさ・テクニックで かわる（cpu.mod.cpuErr）。ひっさつ・れんしゅうの ラリー・「おもい」で はじかれた 球は ミスしない
  const cm =
    coop || fire || heavy
      ? null
      : rollMiss(
          rateCpu({
            stretch,
            inSpeed,
            deep: (-cpu.pos.z - (HALF_L - 0.5)) / 2,
            attack,
            rally: G.rally,
            dive,
            special: !!G.specialRoll,
            err: cpu.mod.cpuErr * (play.cpuLevel.miss ?? 1),
          }),
          kind,
          ball.p.y,
        );
  let netD = null;
  if (cm) {
    const a = missAim(cm.type, cx, cz, 1);
    cx = a.tx;
    if (cm.type === 'net') netD = a.depth;
    else cz = a.tz;
  }
  G.cpuMiss = cm?.cause ?? null;
  const sv = fire
    ? specials.launch(csk, { from: ball.p, tx: cx, tz: cz, T, side: 1, recv: me.pos, cpu: true })
    : netD !== null
      ? solveNetShot(ball.p, cx, 1, kind, netD)
      : solveShot(ball.p, cx, cz, T, kind, curveSide(ball.p, cx, cz, curveOf(cpu, kind)));
  ball.v.copy(sv);
  ball.w.copy(sv.w);
  ball.kind = kind;
  ball.bounceK = fire ? sv.bounceK : null;
  ball.ghost = fire && !!sv.ghost;
  ball.hold = 0;
  G.hitter = 'cpu';
  G.bounces = 0;
  G.cpuStretch = stretch;
  G.inHard = cSmash || (attack && !fire && kind === 'flat'); // 強打・スマッシュ（ギアの アイスクリスタル）
  if (fire) {
    cpuSpecialFx(csk);
    // コーチ ON：試合で 1回めの ひっさつは、ロボマルが「ジャストで かえすと ミラクル カウンターだロボ！」（知らないと 気づけないので）
    //   ゲームの 文字では「ポン」と 言わない（音と 輪で 合わせられる。ことばは 見える物：輪・トスの いちばん上・ジャスト）
    //   まん中の 小さい 文字は、いつも 型の ヒント
    //   コーチ OFF でも、その 端末で はじめての ときは 1回だけ（はじめての ひとこと）
    if (!G.cpuSpecials) {
      if (G.coach) coachSay('ジャストで 返すと ミラクル カウンターだ{ロボ}！', 'surprised', 0, 'just');
      else {
        firstHint('miracle', 'ジャストで 返すと ミラクル カウンターだ{ロボ}！', { mood: 'surprised', voice: 'just' });
      }
    }
    G.cpuSpecials = (G.cpuSpecials || 0) + 1;
    showMsg(`${cpu.name}の ${csk.name}！`, 'bad', csk.hint || '返せるかな？', null, KT[csk.kind]);
  } else if (comfy && !G.specialRoll && !coop) {
    // 余裕をもって打てたら、ゲージがたまる。たまったら知らせる
    G.cpuCharge = Math.min(cpuSpecialNeed(), (G.cpuCharge || 0) + (G.hap === 'gold' ? HAPPEN.gold.cpu : 1)); // ゴールデンタイム：CPU も はやく たまる
    if (G.cpuCharge >= cpuSpecialNeed() && !G.cpuWarned) {
      G.cpuWarned = true;
      sfx.charge();
      coachSay(`${cpu.name}の ひっさつ ★が たまった{ロボ}！`, 'surprised', 0, 'careful');
    }
  }
  if (cSmash) {
    cpu.char.act('smash');
    if (ball.p.y > SHOT.jumpHeight) cpu.char.jump();
  } else if (!cpu.swung || cpu.char.actName() === 'smash') {
    cpu.char.act(isForehand(cpu, ball.p.x) ? 'fore' : 'back', { volley });
  }
  cpu.char.hit(ball.p);
  snapBall(cpu);
  if (cpu.gRd?.spark) fx.burst(ball.p, CONFIG.gear.sparkN, 0.35, [cpu.gRd.spark, 0xffffff]); // CPU の ギアの ラケット：打った ときの つぶ
  sfx.hit(kind === 'flat' ? 0.85 : kind === 'lob' || kind === 'drop' ? 0.35 : 0.6, {
    pos: ball.p,
    kind,
    hard: cSmash,
    smash: cSmash,
    speed: inSpeed,
  });
  if (HIT_FEEL_ON) {
    if (!G.special || G.specialBy !== 'cpu') {
      hitFeel(feelTier({ smash: cSmash, power: kind === 'lob' || kind === 'drop' ? 0.3 : 0.6, kind }), cpu);
    }
    if (cSmash) sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
  } else {
    G.squash = G.squashT = 0.12;
    G.squashK = 1;
    if (cSmash) {
      sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
      slowmo(EFFECTS.hitstopScale, EFFECTS.hitstop);
    }
  }
  // 次に待つ位置：短い球を打ったらネットに出ることがある。深く下げられたら、しばらく後ろ
  const hz = cpu.pos.z;
  if (coop) {
    cpu.target.set(ball.p.x * 0.25, 0, -CPU.homeZ);
  } // ラリーは うしろで まつ
  else if (
    atNet ||
    (hz > -9 && Math.random() < CPU.netRush) ||
    (attack && Math.random() < (inside ? 0.6 : CPU.approachRate))
  ) {
    cpu.target.set(ball.p.x * 0.3, 0, -3.8);
  } // 攻めたら（とくにコートの中から）ネットに出る
  else if (hz < -(SPECIAL.deepZ + 0.2)) cpu.target.set(ball.p.x * 0.25, 0, hz);
  else cpu.target.set(ball.p.x * 0.25, 0, -CPU.homeZ);
  if (dive) startDive(cpu, ball.p);
  onBallStruck();
}

// CPU の必殺ショット：金色の帯・光・スロー（自分の必殺ショットと同じ演出。光の色は CPU の紫）。はじめての れんしゅうの ゆっくり ひっさつも
export function cpuSpecialFx(csk) {
  G.cpuCharge = 0;
  G.cpuWarned = false;
  G.special = true;
  G.specialBy = 'cpu';
  sfx.special();
  sfx.voice(cpu.info.voice, cpu.cv, cpu.pos);
  G.sk = csk;
  fx.setSpecial(visibleOnCourt(csk));
  fx.specialHit(ball.p);
  post.pulse(EFFECTS.bloomSpecial, 0.9);
  fx.flash(cssHex(csk.color));
  fx.shake(Math.min(0.25, csk.shake));
  if (HIT_FEEL_ON) hitFeel('special', cpu, ball.p); // VS-4a
  fx.kick(EFFECTS.specialKick, EFFECTS.specialKickTime, HIT_FEEL_ON ? HIT_FEEL.tiers.special.roll * HIT_FEEL.cpuK : 0);
  if (SP_SHOW_ON) {
    spUpStart(cpu, csk);
  } // VS-4b：CPU も 短く アップ（何が 来るか 見える）
  else slowmo(EFFECTS.hitstopScale, EFFECTS.specialStop, [SPECIAL.slowmo, SPECIAL.slowmoTime]);
}

// CPU の必殺ショットに要るゲージの数（キャラのテクニック・CPU のつよさで変わる）
// CPU の ひっさつに いる ★：テクニック 5 でも へらさない（12/14：CPU の リン・ミオが 強すぎた。自分で 使う ときは ★2つで いっぱいの まま）
export function cpuSpecialNeed() {
  return clamp(
    CONFIG.cpuSpecial.need +
      Math.max(0, cpu.mod.charge - 3) +
      (play.cpuLevel.specialNeed || 0) +
      (CONFIG.variants[cpu.variant]?.specialNeed || 0) +
      (CONFIG.variants[me.variant]?.me?.cpuNeed || 0),
    2,
    9,
  ); // 自分が ダークに へんしん：相手の ★が たまりにくい
}
