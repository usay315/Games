// タイトルの後ろで流れるデモ試合
//
// ランダムに選んだ2人が打ちあう。点は数えず、数ラリーごとに2人を入れかえて、多くのキャラを見せる。
// 試合用の自分（me）と CPU（cpu）をそのまま動かし、タイトルを離れたら、もとのキャラと場所にもどす。
// ボールの動き（stepBall）と必殺ショット（js/specials.js）は試合と同じものを使うが、
// 試合の状態（G）、出来事の通知、記録とトロフィーには触れない。数字は CONFIG.demo。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import {
  HALF_L,
  HALF_W,
  isIn,
  createBallState,
  copyBall,
  stepBall,
  solveShot,
  timeK,
  tossSpeed,
  tossApex,
} from './ball.js';
import { clamp, rand, pick } from './util.js';

// [a, b] の範囲の整数。b も含む
const randi = ([a, b]) => Math.floor(rand(a, b + 1));

// o は js/game/demo-match.js が渡す。部品と関数のほかに、次のものを使う。
//   roster()                  出場できるキャラの一覧
//   back()                    終えたあとに出すキャラ { me, cpu }。省いた側は、デモを始める前のキャラ
//   specialFx(a, sk)          必殺ショットの光と音
//   cast(meKey, cpuKey, text) 2人の名札。text は { who, say } で、必殺ショットの名前を出すときに渡す
//   onToggle(on)              デモを始めたときと終えたときに呼ばれる
export function createDemo(o) {
  const { me, cpu, ball, spx, fx, sfx, traj } = o;
  const D = CONFIG.demo;
  const CP = CONFIG.cpu;
  const SV = CONFIG.serve;
  const SH = CONFIG.shot;
  const CS = CONFIG.cpuSpecial;
  const BACK = CONFIG.court.backRoom;
  const SL = CONFIG.court.serviceLine;
  // その人のコート。手前（自分）が +1、奥（CPU）が -1
  const side = (a) => (a === me ? 1 : -1);
  const other = (a) => (a === me ? cpu : me);
  const homeZ = (a) => side(a) * (HALF_L + 0.6);
  const zLim = (a) => (a === me ? [0.5, HALF_L + BACK] : [-HALF_L - BACK, -0.5]);
  const zero = new THREE.Vector3();
  const sim = createBallState();
  const ev = [];
  const events = [];
  // phase は off、ready（位置につく）、toss、rally、after（次のラリーまでの待ち）の順に進む。
  // len はこのラリーで打つ回数で、その回数目が決め球になる。finisher が true なら、決め球を必殺ショットにする。
  // since は最後に打ってからの秒数、stop は必殺ショットで時間を遅くする残り秒数。
  const S = {
    on: false,
    wait: 0,
    phase: 'off',
    t: 0,
    server: me,
    deuce: true,
    hitter: null,
    bounces: 0,
    shots: 0,
    len: 4,
    finisher: false,
    special: null,
    rallies: 0,
    prev: null,
    keys: [],
    stop: 0,
    since: 0,
    cam: 0,
  };

  // 打てる場所。ボールを先まで動かして、自分のコートで1回弾んだあと、打ちやすい高さ（0.45〜1.5m）になる所を探す。
  // js/game/prediction.js の interceptSpot と同じ考え方。speed は走る速さ、delay は動きだすまでの秒数。
  function plan(a, speed, delay) {
    copyBall(sim, ball);
    sim.netHit = ball.netHit;
    const s = side(a);
    const off = CP.sweet * 0.65;
    let bounced = S.bounces > 0 && ball.p.z * s > 0;
    let best = null;
    let bestScore = Infinity;
    let reach = null;
    let last = null;
    for (let t = 1 / 60, end = 4 * timeK(); t < end; t += 1 / 60) {
      ev.length = 0;
      stepBall(sim, 1 / 60, ev);
      if (sim.netHit) return null;
      let second = false;
      for (const e of ev) {
        if (e.type === 'bounce' && e.z * s > 0) {
          if (bounced) second = true;
          bounced = true;
        }
      }
      if (second) break;
      if (!bounced || sim.p.z * s < 0.3) continue;
      const y = sim.p.y;
      if (y < 0.22 || y > SH.reachHigh - 0.5) continue;
      const dir = Math.sign(sim.p.x - a.pos.x) || 1;
      const spot = { x: sim.p.x - dir * off, z: sim.p.z, t };
      last = spot;
      if (Math.hypot(spot.x - a.pos.x, spot.z - a.pos.z) / speed + delay > t) continue;
      reach = reach || spot;
      if (y >= 0.45 && y <= 1.5) {
        const score = (sim.v.y < 0.8 ? 0 : 0.6) + Math.max(0, Math.abs(sim.p.z) - (HALF_L + 1.5)) * 0.5;
        if (score < bestScore - 1e-6) {
          bestScore = score;
          best = spot;
        }
      }
    }
    return best || reach || last;
  }

  // ---------- 2人の選び方と入れかえ ----------
  // 前の2人とはちがう2人を選ぶ。puff が true なら、入れかわるときに煙を出す
  function newPair(puff) {
    const keys = o.roster();
    const fresh = keys.filter((k) => !S.keys.includes(k));
    const a = pick(fresh.length >= 2 ? fresh : keys);
    const rest = (fresh.length >= 2 ? fresh : keys).filter((k) => k !== a);
    const b = pick(rest.length ? rest : keys);
    if (puff) {
      for (const p of [me, cpu]) {
        fx.burst(new THREE.Vector3(p.pos.x, 1, p.pos.z), 22, 0.7, [0xffffff, 0xfff1b8, 0xd6ecff]);
      }
    }
    o.setChar(me, a, null, null, false);
    // 最後の false は、ギアを着けないという指定
    o.setChar(cpu, b);
    for (const p of [me, cpu]) {
      p.char.holdPose(null);
      p.lookAt = null;
      p.spinY = 0;
    }
    if (puff) sfx.spx?.('poof', 0.6);
    S.keys = [a, b];
    o.cast(a, b);
  }

  function resetActor(a, x, z) {
    a.pos.set(x, 0, z);
    a.vel.set(0, 0, 0);
    a.target.set(x, 0, z);
    a.recover = 0;
    a.dive = null;
    a.swung = false;
    a.lastD = Infinity;
    a.react = 0;
    a.planT = 0;
    a.slowT = 0;
  }
  function hideBall() {
    ball.p.set(0, -10, 0);
    ball.v.set(0, 0, 0);
    ball.w.set(0, 0, 0);
    ball.netHit = false;
    ball.bounceK = null;
    ball.ghost = false;
    ball.hold = 0;
  }
  function endFlight() {
    spx.struck();
    spx.clear?.();
    fx.setSpecial(false);
    S.special = null;
  }

  // ---------- 1ラリーの流れ ----------
  function ready() {
    S.phase = 'ready';
    S.t = D.ready;
    // サーブは1ラリーごとに交代する
    S.server = S.rallies % 2 ? cpu : me;
    S.deuce = Math.floor(S.rallies / 2) % 2 === 0;
    const s = side(S.server);
    const sx = (S.deuce ? 1 : -1) * s * 0.9;
    S.server.target.set(sx, 0, s * (HALF_L + 0.3));
    const r = other(S.server);
    r.target.set(-Math.sign(sx) * 2.3, 0, homeZ(r));
    S.len = randi(D.len);
    S.shots = 0;
    S.finisher = Math.random() < D.special;
    S.hitter = null;
    S.bounces = 0;
  }
  // トスする手の位置。ラケットを持たない側の手から上げる
  function handPos(a) {
    const s = side(a);
    return new THREE.Vector3(a.pos.x - s * 0.3 * (a.hand === 'L' ? -1 : 1), SV.tossHand, a.pos.z - s * 0.3);
  }
  function toss() {
    S.phase = 'toss';
    S.t = 0;
    ball.p.copy(handPos(S.server));
    ball.v.set(0, tossSpeed(), 0);
    ball.w.set(0, 0, 0);
    ball.kind = 'flat';
    S.server.char.act('serve');
  }
  function serve() {
    const a = S.server;
    const s = side(a);
    const r = other(a);
    const tx = -Math.sign(a.pos.x || s) * rand(0.7, 3.0);
    const tz = -s * rand(SL - 2.6, SL - 0.7);
    const T = rand(...CP.serveTimes) * a.mod.shotT * 1.08 * timeK();
    const v = solveShot(ball.p, tx, tz, T);
    ball.v.copy(v);
    ball.w.copy(v.w || zero);
    ball.kind = 'flat';
    ball.netHit = false;
    ball.bounceK = null;
    ball.ghost = false;
    ball.hold = 0;
    a.char.hit(ball.p);
    o.snapBall(a);
    sfx.hit(0.8 * D.vol, { pos: ball.p, hard: true });
    traj.start(ball.p, o.kindColor('flat'), null);
    S.phase = 'rally';
    S.hitter = a;
    S.bounces = 0;
    S.since = 0;
    a.target.set(a.pos.x * 0.3, 0, s * CP.homeZ);
    incoming(r);
  }
  // 打たれた側は、少し遅れて動きだし、打てる場所へ向かう
  function incoming(r) {
    r.react = CP.reaction;
    r.planT = 0;
    r.swung = false;
    r.lastD = Infinity;
    // 決め球には追いつけず、飛びこむ
    r.giveUp = S.shots >= S.len;
  }

  // ふつうはクロスへ深く打つ。決め球は相手のいない方へ速く打ち、ときどき必殺ショットにする
  function hit(a) {
    // 飛んでいた必殺ショットはここで終わる。「おもい」を返すときは、弱い球にするための数字（ねらいと時間）が返る
    const heavy = spx.struck();
    fx.setSpecial(false);
    S.special = null;
    S.shots++;
    const s = side(a);
    const opp = other(a);
    // 相手のいない方
    const open = opp.pos.x > 0 ? -1 : 1;
    const cross = a.pos.x > 0.6 ? -1 : a.pos.x < -0.6 ? 1 : open;
    const last = S.shots >= S.len;
    const sk = last && S.finisher ? o.specOf(a) : null;
    let tx;
    let tz;
    let T;
    let kind = 'spin';
    if (sk) {
      tx = open * rand(...CS.side);
      tz = -s * rand(...CS.depth);
      T = CS.time * sk.cpuTime;
    } else if (last) {
      tx = open * rand(2.6, 3.5);
      tz = -s * rand(8.6, 10.4);
      T = rand(CP.minTime * 0.85, CP.minTime);
      kind = Math.random() < 0.6 ? 'flat' : 'spin';
    } else if (heavy) {
      tx = rand(-heavy.side, heavy.side);
      tz = -s * rand(...heavy.depth);
      T = heavy.time;
    } else {
      const r = Math.random();
      if (r < 0.08) {
        tx = rand(-2, 2);
        tz = -s * rand(9, 10.6);
        T = rand(2.0, 2.3);
        kind = 'lob';
      } else {
        tx = (Math.random() < 0.2 ? -cross : cross) * rand(0.9, 3.0);
        tz = -s * rand(8.3, 10.4);
        T = rand((CP.minTime + CP.maxTime) / 2, CP.maxTime);
        if (r < 0.26) {
          kind = 'slice';
          T += 0.15;
        } else if (r < 0.45) kind = 'flat';
      }
    }
    // うちゅうコートでは球がゆっくり飛ぶ
    T *= a.mod.shotT * timeK();
    let v;
    if (sk) {
      v = spx.launch(sk, { from: ball.p, tx, tz, T, side: -s, recv: opp.pos, cpu: a === cpu });
      kind = sk.phys || 'flat';
    } else v = o.shoot(a, tx, tz, T, kind);
    const inSpeed = ball.v.length();
    ball.v.copy(v);
    ball.w.copy(v.w || zero);
    ball.kind = kind;
    ball.netHit = false;
    ball.bounceK = sk ? v.bounceK : null;
    ball.ghost = !!(sk && v.ghost);
    ball.hold = 0;
    if (a.char.actName() !== 'fore' && a.char.actName() !== 'back') a.char.act(o.isFore(a, ball.p.x) ? 'fore' : 'back');
    a.char.hit(ball.p);
    o.snapBall(a);
    sfx.hit((kind === 'flat' ? 0.85 : kind === 'lob' ? 0.35 : 0.6) * D.vol, { pos: ball.p, kind, speed: inSpeed });
    traj.start(ball.p, o.kindColor(kind), null);
    S.hitter = a;
    S.bounces = 0;
    S.since = 0;
    if (sk) {
      S.special = sk;
      S.stop = D.stop;
      o.specialFx(a, sk);
      o.cast(S.keys[0], S.keys[1], { who: a, say: `${a.name}の ${sk.name}！` });
    }
    a.target.set(ball.p.x * 0.25, 0, s * CP.homeZ);
    incoming(opp);
  }

  function endRally() {
    if (S.phase !== 'rally') return;
    S.phase = 'after';
    S.t = D.after;
    for (const a of [me, cpu]) a.target.set(a.pos.x * 0.5, 0, homeZ(a));
  }

  // ラリー中の1コマ。ボールを動かして、弾んだか、ネットやコートの外かを調べる。受ける側は、球が届く距離に来たら打つ
  function stepRally(dt) {
    events.length = 0;
    // 必殺ショットの向きが変わったら、打つ場所を考えなおす
    if (spx.step(dt)) for (const a of [me, cpu]) a.planT = 0;
    stepBall(ball, dt, events);
    for (const e of events) {
      if (e.type === 'cord') sfx.net(ball.p, true);
      else if (e.type === 'net') {
        sfx.net(ball.p);
        endRally();
      } else if (e.type === 'bounce') {
        if (Math.abs(ball.v.y) > 0.5 || e.vy > 0.8) {
          sfx.bounce(ball.p, (e.vy ?? Math.abs(ball.v.y) * 1.4) * D.vol);
          fx.bounce(e.x, e.z, e.vy ?? Math.abs(ball.v.y) * 1.4, ball.v);
        }
        if (S.phase !== 'rally') continue;
        if (S.bounces === 0) {
          spx.bounce(ball.p, ball.v);
          const rs = -side(S.hitter);
          if (!isIn(e.x, e.z, rs)) {
            endRally();
            continue;
          }
          S.bounces = 1;
          // 2回目に弾んだので、ラリーは終わり
        } else endRally();
      }
    }
    if (S.phase !== 'rally') return;
    S.since += dt;
    if (S.since > 6 || Math.abs(ball.p.z) > HALF_L + 9 || Math.abs(ball.p.x) > HALF_W + 9) {
      endRally();
      return;
    }
    // 受ける側
    const r = other(S.hitter);
    if (ball.p.z * side(r) <= 0 || r.recover > 0) return;
    const d = Math.hypot(ball.p.x - r.pos.x, ball.p.z - r.pos.z);
    const leaving = d > r.lastD;
    r.lastD = d;
    if (!r.swung && d < 3.2 && S.bounces === 1 && !r.giveUp) {
      r.swung = true;
      r.char.act(o.isFore(r, ball.p.x) ? 'fore' : 'back');
    }
    if (S.bounces !== 1 || ball.p.y > SH.reachHigh - 0.4) return;
    const reach = CP.reach * r.mod.reach;
    const sweet = CP.sweet * r.mod.reach;
    const dying = ball.v.y < 0 && ball.p.y < 0.45;
    if (r.giveUp) {
      // 決め球。届きそうで届かない距離で飛びこむ
      if ((leaving || dying) && d >= reach * 0.6 && d < reach + CP.dive + 0.6 && !r.dive) {
        r.dive = true;
        o.startDive(r, ball.p);
      }
      return;
    }
    if (d <= sweet || ((leaving || dying) && d < reach)) hit(r);
  }

  function move(a, dt) {
    const [z0, z1] = zLim(a);
    if (a.recover > 0) {
      a.recover -= dt;
      o.moveActor(a, zero, CP.speed * a.mod.speed, CP.accel * 0.6, dt, z0, z1);
      return;
    }
    if (S.phase === 'rally' && a !== S.hitter) {
      if (a.react > 0) {
        a.react -= dt;
        o.moveActor(a, zero, CP.speed * a.mod.speed, CP.accel, dt, z0, z1);
        return;
      }
      if ((a.planT -= dt) <= 0) {
        a.planT = 0.2;
        // 決め球を追う速さは落として、届かないようにする
        const k = a.giveUp ? 0.72 : 1;
        const sp = plan(a, CP.speed * a.mod.speed * k, 0);
        if (sp) a.target.set(sp.x, 0, clamp(sp.z, z0, z1));
        else a.target.set(clamp(ball.p.x, -HALF_W - 1, HALF_W + 1), 0, a.target.z);
      }
    }
    const k = S.phase === 'rally' && a.giveUp && a !== S.hitter ? 0.72 : 1;
    o.moveActor(a, o.toward(a, a.target), CP.speed * a.mod.speed * k, CP.accel, dt, z0, z1);
  }

  function begin() {
    S.on = true;
    S.rallies = 0;
    S.keys = [];
    const b = o.back();
    S.prev = { me: me.key, cpu: cpu.key, ...b };
    resetActor(me, 0, homeZ(me));
    resetActor(cpu, 0, homeZ(cpu));
    hideBall();
    endFlight();
    traj.clear();
    newPair(false);
    ready();
    o.onToggle(true);
  }
  function end() {
    if (!S.on) return;
    S.on = false;
    S.phase = 'off';
    endFlight();
    hideBall();
    traj.clear();
    const b = S.prev || { me: me.key, cpu: cpu.key };
    o.setChar(me, b.me);
    o.setChar(cpu, b.cpu);
    for (const a of [me, cpu]) {
      a.char.holdPose(null);
      a.lookAt = null;
    }
    resetActor(me, 0, homeZ(me));
    resetActor(cpu, 0, homeZ(cpu));
    o.onToggle(false);
  }

  return {
    get on() {
      return S.on;
    },
    // ボールの光の帯と軌道の線を出してよいか
    get live() {
      return S.on && (S.phase === 'rally' || S.phase === 'after');
    },
    get special() {
      return !!S.special;
    },
    get phase() {
      return S.phase;
    },
    get keys() {
      return S.keys.slice();
    },
    get rallies() {
      return S.rallies;
    },
    serving(a) {
      return S.on && S.phase === 'ready' && a === S.server;
    },
    // 毎フレーム呼ぶ。dt はゲーム内の時間、want はタイトルの画面を出していてデモを見せてよいか
    update(dt, want) {
      if (!want) {
        S.wait = 0;
        end();
        return;
      }
      if (!S.on) {
        if ((S.wait += dt) >= D.delay) begin();
        return;
      }
      // 必殺ショットを打った瞬間は、時間を遅くする
      if (S.stop > 0) {
        S.stop -= dt;
        dt *= 0.1;
      }
      if (S.phase === 'ready') {
        S.t -= dt;
        ball.p.copy(handPos(S.server));
        ball.v.set(0, 0, 0);
        const there = [me, cpu].every((a) => Math.hypot(a.pos.x - a.target.x, a.pos.z - a.target.z) < 0.35);
        if (S.t <= 0 && (there || S.t < -1.5)) toss();
      } else if (S.phase === 'toss') {
        S.t += dt;
        stepBall(ball, dt, null);
        // トスがいちばん高い所に来たら打つ
        if (S.t >= tossApex()) serve();
      } else if (S.phase === 'rally') stepRally(dt);
      else if (S.phase === 'after') {
        S.t -= dt;
        if (ball.p.y > -5) {
          events.length = 0;
          stepBall(ball, dt, events);
        }
        if (S.t <= 0) {
          endFlight();
          hideBall();
          traj.clear();
          S.rallies++;
          if (S.rallies % D.pair === 0) newPair(true);
          else o.cast(S.keys[0], S.keys[1]);
          for (const a of [me, cpu]) {
            a.recover = 0;
            a.dive = null;
            a.giveUp = false;
          }
          ready();
        }
      }
      for (const a of [me, cpu]) move(a, dt);
    },
    // デモ用のカメラ。手前の高い所から、左右にゆっくり揺れながら見下ろす。横長の画面は cam、縦長は port の数字を使う。
    // 見る所を手前へずらして、コートがタイトルのロゴの下におさまるようにする。
    camera(dt, portrait, camN, lookN) {
      S.cam += dt;
      const C = portrait ? D.port : D.cam;
      const a = C.a0 + Math.sin(S.cam * C.speed) * C.sway;
      // ボールを追うのは左右だけ。前後にも追うと、手前のキャラがスタートのボタンに隠れる
      const bx = ball.p.y > -5 ? ball.p.x : 0;
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      camN.set(sx * C.dist, C.y, cz * C.dist);
      lookN.set(bx * C.follow + sx * C.near, C.ly, cz * C.near);
    },
  };
}
