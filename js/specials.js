// 必殺ショット12種の飛び方と見た目
//
// 型ごとの数字は CONFIG.specialKinds にある。ゲージなどの出し方と、スロー・カメラ・名前の表示は型によらず同じなので、js/game/ にある。
// ここで決めるのは、打った瞬間のねらい（launch）、飛んでいる間の動き（step）、1回目のバウンド（bounce）、見た目（view）。
//
// 途中で向きを変えるときは、今の位置から落ちる場所へ、残り時間で届く速度を計算しなおす（solveShot）。
// 落ちる場所の予測・ジャストの輪・CPU の動きは毎フレームボールから計算しなおしているので、合わせて変える必要はない。
//
// だます飛び方（zigzag、feather、meteor、warp、phase）では、最後に落ちる場所へ素直に飛ぶ見えないボール（truthBall）も
// いっしょに進める。CPU の動きと、自分のコートに出す落ちる場所の印には、こちらを使う。
// CPU が返せる確率を、どの型でも同じにするため。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W, solveShot, stepBall, createBallState, timeK } from './ball.js';
import { clamp, smoothstep, rand } from './util.js';

const R = CONFIG.physics.ballRadius;
const EDGE = HALF_W - CONFIG.shot.edgeMargin;

// 縁がぼけた丸い点の絵。光・煙・羽の粒に使う
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.4, 'rgba(255,255,255,.6)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// ねらいの印の絵。二重の輪と十字（pinpoint と charge で使う）
function reticleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(64, 64, 52, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 6;
  g.beginPath();
  g.arc(64, 64, 26, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 8;
  for (const [x0, y0, x1, y1] of [
    [64, 2, 64, 30],
    [64, 98, 64, 126],
    [2, 64, 30, 64],
    [98, 64, 126, 64],
  ]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(64, 64, 7, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// こげあとの絵。中心ほど濃い（heavy、meteor、giant で使う）
function scorchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(20,12,6,.85)');
  r.addColorStop(0.55, 'rgba(40,24,10,.6)');
  r.addColorStop(0.8, 'rgba(255,140,40,.35)');
  r.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  // ひび割れ
  g.strokeStyle = 'rgba(10,6,2,.7)';
  g.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
    g.beginPath();
    g.moveTo(64, 64);
    for (let k = 1; k <= 4; k++) {
      const x = 64 + Math.cos(a + (Math.random() - 0.5) * 0.5) * k * 15;
      const y = 64 + Math.sin(a + (Math.random() - 0.5) * 0.5) * k * 15;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 光の粒。粒ごとに大きさ・色・濃さが違うが、1つの Points にまとめて描画を1回ですませる
function createParticles(scene, N = 220) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 4);
  const size = new Float32Array(N);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.PointsMaterial({
    size: 1,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  // PointsMaterial は粒ごとの大きさを持てないので、シェーダーを書きかえて aSize を足す
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = `attribute float aSize;\n${sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;')}`;
  };
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.visible = false;
  pts.renderOrder = 4;
  scene.add(pts);
  const P = Array.from({ length: N }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    c: new THREE.Color(),
    life: 0,
    max: 1,
    s: 0.2,
    a: 1,
    g: 0,
    d: 0,
    grow: 0,
  }));
  let k = 0;
  let alive = 0;
  return {
    // o = { v（速度 m/s）, life（秒）, s（大きさ m）, c（色）, a（濃さ）, g（重力 m/s²）, d（空気抵抗）, grow（1秒に大きくなる量 m） }
    spawn(p, o) {
      const q = P[k++ % N];
      q.p.copy(p);
      q.v.copy(o.v || ZERO);
      q.c.setHex(o.c ?? 0xffffff);
      q.max = q.life = o.life ?? 0.5;
      q.s = o.s ?? 0.2;
      q.a = o.a ?? 0.9;
      q.g = o.g ?? 0;
      q.d = o.d ?? 0;
      q.grow = o.grow ?? 0;
      alive = N;
    },
    update(dt) {
      if (!alive) return;
      let live = 0;
      for (let j = 0; j < N; j++) {
        const q = P[j];
        if (q.life > 0) {
          q.life -= dt;
          q.v.y -= q.g * dt;
          if (q.d) q.v.multiplyScalar(Math.max(0, 1 - q.d * dt));
          q.p.addScaledVector(q.v, dt);
          if (q.p.y < 0.03) {
            q.p.y = 0.03;
            q.v.y = Math.abs(q.v.y) * 0.2;
          }
          q.s += q.grow * dt;
          live++;
        }
        const u = q.life > 0 ? q.life / q.max : 0;
        pos[j * 3] = q.p.x;
        pos[j * 3 + 1] = q.p.y;
        pos[j * 3 + 2] = q.p.z;
        col[j * 4] = q.c.r;
        col[j * 4 + 1] = q.c.g;
        col[j * 4 + 2] = q.c.b;
        col[j * 4 + 3] = q.a * Math.min(1, u * 2.2);
        size[j] = q.life > 0 ? q.s : 0;
      }
      alive = live;
      pts.visible = live > 0;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
    },
    clear() {
      for (const q of P) q.life = 0;
      alive = N;
    },
  };
}
const ZERO = new THREE.Vector3();

export function createSpecials({ scene, ball, ballView, fx, sfx }) {
  const parts = createParticles(scene);
  const dot = dotTexture();
  // clone の偽物。形も材質も本物と同じにして、影だけ出さない
  const fakes = [0, 1].map(() => {
    const m = new THREE.Mesh(ballView.mesh.geometry, ballView.mesh.material);
    m.castShadow = false;
    m.visible = false;
    scene.add(m);
    return m;
  });
  // ボールのまわりの光（heavy、meteor、phase、giant と、charge でためている間）
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: dot,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.visible = false;
  glow.renderOrder = 4;
  scene.add(glow);
  // charge が止まっている間に出す、ねらいの線
  const beamGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0x4de8ff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  beam.visible = false;
  beam.renderOrder = 4;
  beam.frustumCulled = false;
  scene.add(beam);
  // 地面に置く絵（ねらいの印とこげあと）
  const flat = (tex, size) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    m.renderOrder = 2;
    scene.add(m);
    return m;
  };
  const reticle = flat(reticleTexture(), 1);
  const scorch = flat(scorchTexture(), 1);
  const scorchState = { t: 0, max: 1 };

  // だます飛び方の型で使う、最後に落ちる場所へ素直に飛ぶ見えないボール
  const truthBall = createBallState();
  // 今飛んでいる必殺ショット。次にだれかが打つと null になる
  let S = null;
  // リプレイで表示中のフレームの見た目（snapshot の戻り値）
  let replay = null;
  // 1個に満たない粒の端数。emit が key ごとに持ち越す
  const emitAcc = {};
  const tv = new THREE.Vector3();
  const tv2 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const dirV = new THREE.Vector3();
  const ax1 = new THREE.Vector3();
  const ax2 = new THREE.Vector3();
  // foot（足元の粒）用
  const fB = new THREE.Vector3();
  const fV = new THREE.Vector3();
  const fP = new THREE.Vector3();

  const solve = (from, x, z, T, throughNet = false) => solveShot(from, x, z, T, S.phys, S.spin, throughNet);
  // truthBall を、今の位置から (x, z) に残り T 秒で落ちるように飛ばす
  function setTruth(from, x, z, T) {
    const v = solveShot(from, x, z, Math.max(0.2, T), S.phys, S.spin, S.kd === 'phase');
    truthBall.p.copy(from);
    truthBall.v.copy(v);
    truthBall.w.copy(v.w);
    truthBall.netHit = false;
    truthBall.kind = S.phys;
    truthBall.bounceK = S.bounceK;
    truthBall.hold = 0;
    truthBall.ghost = S.kd === 'phase';
    S.truth = true;
  }
  // zigzag 用。次に曲がる時刻 kt に、まっすぐの道から横に off ずれた所を通るための、仮の落ちる場所の x を返す
  // ts は今の時刻、xs は今の x。
  const zigX = (xs, ts, kt, off) =>
    xs + ((S.fx + (S.tx - S.fx) * (kt / S.T) + off - xs) * (S.T - ts)) / Math.max(0.05, kt - ts);
  // 今の位置から (x, z) に、残り rem 秒で届くように向きを変える
  function reaim(x, z, rem, throughNet = S.kd === 'phase') {
    const v = solve(ball.p, x, z, Math.max(0.12, rem), throughNet);
    ball.v.copy(v);
    ball.w.copy(v.w);
  }
  // 粒を1秒に rate 個のペースで出す。端数を持ち越すので、フレームの長さが変わっても数がそろう
  const emit = (key, rate, dt, fn) => {
    emitAcc[key] = (emitAcc[key] || 0) + rate * dt;
    while (emitAcc[key] >= 1) {
      emitAcc[key] -= 1;
      fn();
    }
  };
  const rnd3 = (s) => tv2.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  const sparkle = (p, c, n, sp = 2.5, s = 0.16, life = 0.5) => {
    for (let i = 0; i < n; i++) parts.spawn(p, { v: rnd3(sp).clone(), c, s, life: life * rand(0.6, 1.2), d: 2, a: 1 });
  };
  const ring = (p, c, power = 1) => fx.ring?.(p, c, power);

  return {
    // 必殺ショットを打った瞬間に呼ぶ。型ごとのねらいを決めて、打ち出す速度を返す
    // o = { from（打った位置）, tx・tz（ねらう場所）, T（届くまでの秒）, side（受ける人のコート。1 は手前、-1 は奥）,
    //       recv（受ける人の位置）, cpu（CPU が打ったか） }
    // 戻り値の .w は回転、.bounceK は1回目のバウンドの弾み方、.ghost はネットをすり抜けるかどうか。
    launch(sk, o) {
      const { from, side, recv } = o;
      let { tx, tz, T } = o;
      S = {
        sk,
        kd: sk.kind,
        side,
        t: 0,
        T,
        tx,
        tz,
        phys: sk.phys || 'flat',
        spin: 0,
        bounceK: sk.bounce || null,
        truth: false,
        bounced: false,
        step: 0,
        by: o.cpu ? 'cpu' : 'me',
        color: sk.color,
      };
      for (const k in emitAcc) emitAcc[k] = 0;
      const kd = S.kd;
      let v;
      if (kd === 'zigzag') {
        // 左右に1回ずつ振ってから、本来の場所へ落とす。swing は、曲がる瞬間のずれの幅（m）。
        // 落ちる場所をずらすだけでは、曲がる瞬間にはまだ少ししかずれないので、zigX で仮の場所を遠くに置く
        const d = Math.abs(tx) > 1.2 ? -Math.sign(tx) : Math.random() < 0.5 ? -1 : 1;
        const A = sk.swing;
        S.offs = [d * A, -d * A * 0.9, 0];
        S.kinks = sk.at.map((f) => f * T);
        S.fx = from.x;
        v = solve(from, zigX(from.x, 0, S.kinks[0], S.offs[0]), tz, T);
        setTruth(from, tx, tz, T);
        fx.strike?.(from, sk.color);
      } else if (kd === 'feather') {
        tz = S.tz = side * rand(...sk.depth);
        S.next = sk.every;
        v = solve(from, tx, tz, T);
        setTruth(from, tx, tz, T);
      } else if (kd === 'clone') {
        // 本物は左・中央・右のどれか。ねらいがコートの端に近ければ、偽物が内側に出る並びにする
        S.real = tx > 1.5 ? 1 : tx < -1.5 ? -1 : [-1, 0, 1][Math.floor(Math.random() * 3)];
        S.offs = [-1, 0, 1].filter((k) => k !== S.real).map((k) => k - S.real);
        v = solve(from, tx, tz, T);
      } else if (kd === 'meteor') {
        // まず高く上げる。頂点の位置は、打った所から落ちる場所までの apex の割合の所。頂点に着いたら、落ちる場所へまっすぐ落とす
        const vx = from.x + (tx - from.x) / sk.apex;
        const vz = from.z + (tz - from.z) / sk.apex;
        // timeK はうちゅうコートで球をゆっくりにする倍率。T には呼ぶ側でかけてあるが、up と fall にはここでかける
        v = solve(from, vx, vz, sk.up * 2 * timeK());
        S.fall = (o.cpu ? sk.cpuFall : sk.fall) * timeK();
        // 重力だけで見積もった、頂点までの時間
        const tApex = Math.max(0.3, v.y / CONFIG.physics.gravity);
        S.T = tApex + S.fall;
        setTruth(from, tx, tz, S.T);
      } else if (kd === 'warp') {
        // 現れる場所。ねらった場所から反対側へ shift だけずらし、コートの中に収める
        S.dir = tx > 0.3 ? -1 : tx < -0.3 ? 1 : Math.random() < 0.5 ? -1 : 1;
        S.tx2 = clamp(tx + S.dir * sk.shift, -EDGE, EDGE);
        v = solve(from, tx, tz, T);
        setTruth(from, S.tx2, tz, T);
      } else if (kd === 'charge') {
        S.fire = o.cpu ? sk.cpuFire : sk.fire;
        v = solve(from, tx, tz, T);
        reticle.material.color.setHex(sk.color);
      } else if (kd === 'pinpoint') {
        // 受ける人からいちばん遠い隅をねらう。候補は奥と手前、左と右の4か所
        // 手前の隅は選ばれにくくするため、距離を 0.92 倍にして比べる
        const m = sk.margin;
        const xs = [-(HALF_W - m), HALF_W - m];
        const zs = [side * (HALF_L - m), side * sk.short];
        let best = null;
        let bd = -1;
        for (const x of xs) {
          for (const z of zs) {
            const d = Math.hypot(x - recv.x, z - recv.z) * (Math.abs(z) < 4 ? 0.92 : 1);
            if (d > bd) {
              bd = d;
              best = { x, z };
            }
          }
        }
        tx = S.tx = best.x;
        tz = S.tz = best.z;
        if (Math.abs(tz) < 4) {
          T = S.T = T * sk.shortTime;
          S.bounceK = sk.shortBounce;
        }
        v = solve(from, tx, tz, T);
        reticle.material.color.setHex(sk.color);
        S.ret = 0;
      } else if (kd === 'tornado') {
        // サイドラインの近くへ打つ。外へ出るように見えてから内側へ曲がる向きに、横回転をかける
        const sx = Math.sign(tx) || (Math.random() < 0.5 ? -1 : 1);
        tx = S.tx = sx * Math.max(Math.abs(tx), 2.4);
        S.spin = -sx * Math.sign(tz - from.z) * sk.side;
        v = solve(from, tx, tz, T);
        ring(from, sk.color, 1);
      } else if (kd === 'phase') {
        // まずネットの 2.2m 向こうへ低く飛ばしてネットをすり抜け、抜けたら落ちる場所へ向けなおす（step）
        tz = S.tz = side * rand(...sk.depth);
        const f = (Math.abs(from.z) + 2.2) / (Math.abs(from.z) + Math.abs(tz));
        v = solveShot(from, from.x + (tx - from.x) * f, side * 2.2, T * f, S.phys, 0, true);
        setTruth(from, tx, tz, T);
      } else {
        // heavy、sonic、giant はまっすぐ飛ぶ。違うのは見た目とバウンドの弾み方
        v = solve(from, tx, tz, T);
        if (kd === 'sonic') ring(from, sk.color, 1);
      }
      v.bounceK = S.bounceK;
      v.ghost = kd === 'phase';
      return v;
    },

    // だれかが打ったときに呼び、飛んでいる必殺ショットを終わらせる
    // heavy が返されたときだけ、返した球を弱くする数字（specialKinds の back と push）を返す。
    struck() {
      const was = S;
      S = null;
      fakes.forEach((m) => {
        m.visible = false;
      });
      beam.visible = false;
      return was?.kd === 'heavy' ? { ...was.sk.back, push: was.sk.push } : null;
    },

    // 飛んでいる間に、試合の 1/120 秒きざみで呼ぶ
    // 向きや見え方が変わったら true を返す。呼ぶ側は、軌道の線と落ちる場所の印を描きなおす（js/game/shot.js の onReaim）。
    step(dt) {
      if (!S) return false;
      S.t += dt;
      if (S.truth) stepBall(truthBall, dt, null);
      if (S.bounced) return false;
      const sk = S.sk;
      const t = S.t;
      const kd = S.kd;
      if (kd === 'zigzag') {
        if (S.step < S.kinks.length && t >= S.kinks[S.step]) {
          S.step++;
          const off = S.offs[S.step];
          if (S.step < S.kinks.length) reaim(zigX(ball.p.x, t, S.kinks[S.step], off), S.tz, S.T - t);
          else {
            reaim(S.tx, S.tz, S.T - t);
            S.truth = false;
          }
          fx.strike?.(ball.p, sk.color);
          sparkle(ball.p, sk.color, 10, 4);
          fx.shake(0.12);
          sfx.spx?.('zap');
          return true;
        }
      } else if (kd === 'feather') {
        const u = t / S.T;
        if (S.truth && (S.next -= dt) <= 0) {
          S.next = sk.every;
          if (u < sk.until) reaim(S.tx + sk.sway * Math.sin((u / sk.until) * Math.PI * 2 * sk.waves), S.tz, S.T - t);
          else {
            reaim(S.tx, S.tz, S.T - t);
            S.truth = false;
          }
          return true;
        }
      } else if (kd === 'clone') {
        if (!S.poofed && t >= sk.poof * S.T) {
          S.poofed = true;
          fakes.forEach((m) => {
            if (m.visible) {
              for (let i = 0; i < 10; i++) {
                parts.spawn(m.position, {
                  v: rnd3(2.4).clone(),
                  c: 0xe8e0ff,
                  s: 0.42,
                  life: 0.5,
                  d: 3,
                  a: 0.8,
                  grow: 0.8,
                });
              }
            }
            m.visible = false;
          });
          sfx.spx?.('poof');
          return true;
        }
      } else if (kd === 'meteor') {
        if (!S.fallen && t > 0.25 && ball.v.y <= 0) {
          S.fallen = true;
          S.truth = false;
          S.T = t + S.fall;
          reaim(S.tx, S.tz, S.fall);
          ring(ball.p, sk.color, 1);
          sparkle(ball.p, 0xffd23f, 14, 5, 0.2);
          sfx.spx?.('whoosh');
          return true;
        }
      } else if (kd === 'warp') {
        if (!S.hidden && !S.shown && t >= sk.hide * S.T) {
          S.hidden = true;
          fx.burst(ball.p, 14, 0.5, [0xffffff, 0xe23b3b, 0xffffff, 0x23233a]);
          sfx.spx?.('poof');
          return true;
        }
        if (S.hidden && t >= sk.show * S.T) {
          S.hidden = false;
          S.shown = true;
          S.truth = false;
          ball.p.x = clamp(ball.p.x + S.dir * sk.shift * 0.7, -HALF_W - 1, HALF_W + 1);
          reaim(S.tx2, S.tz, S.T - t);
          fx.burst(ball.p, 14, 0.5, [0xffffff, 0xe23b3b, 0xffffff, 0x23233a]);
          sparkle(ball.p, sk.color, 12, 3);
          sfx.spx?.('poof');
          return true;
        }
      } else if (kd === 'charge') {
        // ネットの手前で止まり、hold 秒ためてから発射する。止めるときに発射後の速度を入れておくので、予測がずれない
        if (!S.held && (ball.p.z * -S.side <= sk.near || t >= 0.7 * S.T) && ball.p.z * S.side < 0.5) {
          S.held = true;
          S.fireAt = t + sk.hold;
          reaim(S.tx, S.tz, S.fire);
          ball.hold = sk.hold;
          sfx.spx?.('charge');
          return true;
        }
        if (S.held && !S.fired && t >= S.fireAt) {
          S.fired = true;
          ring(ball.p, sk.color, 1);
          fx.flash('rgba(77,232,255,.5)');
          fx.shake(0.15);
          sfx.spx?.('laser');
        }
      } else if (kd === 'phase') {
        if (!S.crossed && Math.sign(ball.p.z) === S.side) {
          S.crossed = true;
          S.truth = false;
          ring(tv.set(ball.p.x, ball.p.y, 0), sk.color, 0.9);
          for (let i = 0; i < 10; i++) {
            parts.spawn(tv, { v: rnd3(1.5).clone(), c: sk.color, s: 0.3, life: 0.6, d: 2, a: 0.7, grow: 0.4 });
          }
          reaim(S.tx, S.tz, S.T - t, true);
          sfx.spx?.('ghost');
          return true;
        }
      }
      return false;
    },

    // 1回目のバウンド。型ごとの音と粒を出す。{ stun } を返したときは、受ける人がよろける
    bounce(pos, vel) {
      if (!S || S.bounced) return null;
      S.bounced = true;
      const sk = S.sk;
      const kd = S.kd;
      const c = sk.color;
      fakes.forEach((m) => {
        m.visible = false;
      });
      const burn = (size, time) => {
        scorch.position.set(pos.x, 0.02, pos.z);
        scorch.scale.setScalar(size);
        scorch.rotation.z = Math.random() * 6.28;
        scorch.visible = true;
        scorchState.t = scorchState.max = time;
      };
      if (kd === 'zigzag') {
        fx.strike?.(pos, c);
        ring(pos, c, 1);
        sparkle(pos, c, 12, 4);
        fx.shake(0.12);
      } else if (kd === 'heavy') {
        ring(pos, c, 1);
        for (let k = 0; k < 3; k++) fx.bounce(pos.x, pos.z, 9 + k * 3, vel);
        sparkle(pos, 0xffb020, 14, 4, 0.22);
        burn(1.1, 1.6);
        fx.shake(0.18);
        sfx.spx?.('boom', 0.5);
      } else if (kd === 'sonic') {
        ring(pos, c, 1);
        fx.bounce(pos.x, pos.z, 12, vel);
        sfx.spx?.('whoosh');
      } else if (kd === 'feather') {
        for (let i = 0; i < 12; i++) {
          parts.spawn(pos, {
            v: tv.set(rand(-1, 1), rand(0.6, 1.6), rand(-1, 1)).clone(),
            c: i % 3 ? 0xffffff : c,
            s: 0.32,
            life: 1.1,
            g: 1.2,
            d: 2.5,
            a: 0.9,
          });
        }
      } else if (kd === 'meteor') {
        ring(pos, c, 1);
        ring(pos, 0xffd23f, 0.7);
        for (let k = 0; k < 4; k++) fx.bounce(pos.x, pos.z, 10 + k * 3, vel);
        sparkle(pos, 0xffb020, 24, 6, 0.24, 0.7);
        burn(2.0, 2.4);
        fx.shake(0.3);
        fx.kick();
        sfx.spx?.('boom', 1);
      } else if (kd === 'warp') {
        fx.burst(pos, 10, 0.5, [0xffffff, 0xe23b3b]);
      } else if (kd === 'charge') {
        ring(pos, c, 1);
        sparkle(pos, c, 12, 4);
      } else if (kd === 'pinpoint') {
        ring(pos, 0xffffff, 0.9);
        ring(pos, c, 1);
        sparkle(pos, c, 18, 4.5, 0.2);
        fx.burst(pos, 16, 0.5, [0xffc23a, 0xffffff]);
        sfx.spx?.('sparkle');
        S.ret = 1;
      } else if (kd === 'giant') {
        ring(pos, c, 1);
        for (let k = 0; k < 3; k++) fx.bounce(pos.x, pos.z, 12, vel);
        burn(1.6, 1.8);
        fx.shake(0.3);
        fx.kick();
        sfx.spx?.('boom', 0.9);
        return { stun: sk.stun };
      } else if (kd === 'tornado') {
        ring(pos, c, 1);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          parts.spawn(pos, {
            v: tv.set(Math.cos(a) * 3, 0.8, Math.sin(a) * 3).clone(),
            c: i % 2 ? 0xffffff : c,
            s: 0.28,
            life: 0.5,
            d: 3,
            a: 0.7,
          });
        }
        sfx.spx?.('wind');
      } else if (kd === 'phase') {
        for (let i = 0; i < 10; i++) {
          parts.spawn(pos, {
            v: tv.set(rand(-0.8, 0.8), rand(0.6, 1.4), rand(-0.8, 0.8)).clone(),
            c,
            s: 0.34,
            life: 0.8,
            d: 2,
            a: 0.6,
            grow: 0.4,
          });
        }
      }
      return null;
    },

    // 落ちる場所の予測に使うボール。だます飛び方の間は truthBall、それ以外は本物のボール
    planBall() {
      return S?.truth ? truthBall : ball;
    },
    // 予想の点線を隠すか。偽物がいる間、消えている間、頂点に着くまで、ネットを抜けるまでは隠す
    hidePath() {
      return (
        !!S &&
        !S.bounced &&
        ((S.kd === 'clone' && !S.poofed) ||
          (S.kd === 'warp' && !S.shown) ||
          (S.kd === 'meteor' && !S.fallen) ||
          (S.kd === 'phase' && !S.crossed))
      );
    },
    // 今飛んでいる必殺ショットの型。なければ null
    active() {
      return S ? S.kd : null;
    },

    // よろけている人の頭の上で回る星。よろけている間、毎フレーム呼ぶ。key は人ごとに変え、h は星を出す高さ（m）
    dizzy(key, p, h, gdt) {
      emit(`dizzy${key}`, 10, gdt, () => {
        const a = Math.random() * Math.PI * 2;
        parts.spawn(tv.set(p.x + Math.cos(a) * 0.35, h, p.z + Math.sin(a) * 0.35), {
          v: tv2.set(-Math.sin(a) * 1.2, 0.3, Math.cos(a) * 1.2).clone(),
          c: 0xffe14a,
          s: 0.18,
          life: 0.45,
          a: 1,
        });
      });
    },

    // 登場の動きやカプセルなど、ほかのファイルからも使う粒
    // sparkle はまわりに散る光、puff は広がりながら大きくなる煙。
    // o = { up（上への速さ）, sp（横への広がり）, s（大きさ）, life（秒）, grow, a（濃さ） }
    sparkle(p, c, n = 12, sp = 2.5) {
      sparkle(p, c, n, sp);
    },
    puff(p, c, n = 10, o = {}) {
      const sp = o.sp ?? 1.2;
      const up = o.up ?? 0.8;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = rand(0.4, 1) * sp;
        parts.spawn(p, {
          v: tv.set(Math.cos(a) * r, rand(0.3, 1) * up, Math.sin(a) * r).clone(),
          c: Array.isArray(c) ? c[i % c.length] : c,
          s: o.s ?? 0.36,
          life: (o.life ?? 0.7) * rand(0.7, 1.2),
          d: 2.2,
          a: o.a ?? 0.7,
          grow: o.grow ?? 0.6,
        });
      }
    },

    // くつのギアの、足元の粒。p は足元の位置、st は CONFIG.gear.shoes の step、vel は走る速度（null ならその場）、n は粒の数
    // st.kind は dirt（土煙）、wind（風）、boing（はねる粒）、star（星）、jet（噴射）、spark（火花）、feather（羽）。
    foot(p, st, vel = null, n = 2) {
      const bk = fB.set(vel ? -vel.x : 0, 0, vel ? -vel.z : 0);
      const sp = bk.length();
      // 走る向きの反対
      if (sp > 1e-3) bk.multiplyScalar(1 / sp);
      for (let i = 0; i < n; i++) {
        const c = i % 2 && st.c2 != null ? st.c2 : st.c;
        const a = Math.random() * Math.PI * 2;
        const sx = Math.cos(a);
        const sz = Math.sin(a);
        const k = st.kind;
        const o = { c, v: fV };
        if (k === 'dirt') {
          fV.set(bk.x * 0.7 + sx * 0.35, rand(0.25, 0.7), bk.z * 0.7 + sz * 0.35);
          Object.assign(o, { s: rand(0.15, 0.24), life: 0.55, d: 2.6, a: 0.55, grow: 0.35 });
        } else if (k === 'wind') {
          fV.set(bk.x * rand(1.8, 2.8) + sx * 0.3, rand(0.05, 0.35), bk.z * rand(1.8, 2.8) + sz * 0.3);
          Object.assign(o, { s: 0.09, life: 0.38, d: 1.4, a: 0.85 });
        } else if (k === 'boing') {
          fV.set(sx * 0.5, rand(1.3, 2.2), sz * 0.5);
          Object.assign(o, { s: 0.12, life: 0.6, g: 6, a: 0.95 });
        } else if (k === 'star') {
          fV.set(sx * 0.45 + bk.x * 0.4, rand(0.4, 0.95), sz * 0.45 + bk.z * 0.4);
          Object.assign(o, { s: rand(0.1, 0.17), life: 0.85, d: 1.2, a: 1 });
        } else if (k === 'jet') {
          fV.set(bk.x * rand(1.2, 2) + sx * 0.2, rand(0.1, 0.4), bk.z * rand(1.2, 2) + sz * 0.2);
          Object.assign(o, { s: 0.13, life: 0.32, d: 2, a: 0.9, grow: 0.45 });
        } else if (k === 'spark') {
          const r = rand(1.2, 2.6);
          fV.set(sx * r, rand(0.7, 1.6), sz * r);
          Object.assign(o, { s: 0.08, life: 0.3, g: 5, a: 1 });
        } else if (k === 'feather') {
          fV.set(sx * 0.6 + bk.x * 0.3, rand(0.6, 1.1), sz * 0.6 + bk.z * 0.3);
          Object.assign(o, { s: 0.16, life: 1.1, g: 0.6, d: 2.2, a: 0.9 });
        } else continue;
        parts.spawn(fP.set(p.x + sx * 0.04, p.y, p.z + sz * 0.04), o);
      }
    },

    // リプレイに記録する、1フレーム分の見た目。k は型、s は大きさ、a は濃さ、v は見えるか、f は偽物2つの位置
    snapshot() {
      if (!S) return null;
      const V = this.look();
      return {
        k: S.kd,
        s: V.scale,
        a: V.alpha,
        v: V.visible,
        f: fakes[0].visible
          ? [
              fakes[0].position.x,
              fakes[0].position.y,
              fakes[0].position.z,
              fakes[1].position.x,
              fakes[1].position.y,
              fakes[1].position.z,
            ]
          : null,
      };
    },
    // リプレイで表示するフレームの見た目を渡す。これ以降、endReplay を呼ぶまで view は記録どおりに描く
    apply(sx) {
      replay = sx || { k: null };
    },
    endReplay() {
      replay = null;
    },

    // 今のボールの見た目。scale は大きさ、alpha は濃さ、trail は軌跡を出すか、lift は大きくなった分だけ持ち上げる高さ（m）
    look() {
      const V = { scale: 1, alpha: 1, visible: true, trail: true, lift: 0 };
      if (!S) return V;
      const sk = S.sk;
      const t = S.t;
      if (S.kd === 'giant') V.scale = 1 + (sk.scale - 1) * smoothstep(0, sk.grow, t);
      else if (S.kd === 'heavy') V.scale = 1.35;
      else if (S.kd === 'meteor') V.scale = S.fallen ? 1.7 : 1.25;
      else if (S.kd === 'charge' && S.held && !S.fired) V.scale = 1.3 + 0.25 * Math.sin(t * 40);
      else if (S.kd === 'phase') V.alpha = sk.alpha + 0.2 * Math.sin(t * 14);
      else if (S.kd === 'warp' && S.hidden) {
        V.visible = false;
        V.trail = false;
      } else if (S.kd === 'clone' && !S.poofed && !S.bounced) V.trail = false;
      V.lift = (V.scale - 1) * R * 0.9;
      return V;
    },

    // 毎フレーム呼び、偽物・光・線・印・粒を更新する。bp はボールを描く位置。戻り値は look() と同じ
    view(gdt, bp) {
      parts.update(gdt);
      if (scorch.visible) {
        scorchState.t -= gdt;
        scorch.material.opacity = clamp((scorchState.t / scorchState.max) * 1.5, 0, 1);
        if (scorchState.t <= 0) scorch.visible = false;
      }
      if (replay) {
        // リプレイでは記録した見た目だけを描き、光・線・印は出さない
        glow.visible = beam.visible = reticle.visible = false;
        const f = replay.f;
        fakes.forEach((m, i) => {
          m.visible = !!f;
          if (f) m.position.set(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
        });
        this.trailParticles(replay.k, bp, gdt, replay.v !== false);
        return {
          scale: replay.s ?? 1,
          alpha: replay.a ?? 1,
          visible: replay.v ?? true,
          trail: replay.v ?? true,
          lift: ((replay.s ?? 1) - 1) * R * 0.9,
        };
      }
      const V = this.look();
      if (!S) {
        glow.visible = beam.visible = false;
        fakes.forEach((m) => {
          m.visible = false;
        });
        if (reticle.visible) reticle.visible = false;
        return V;
      }
      const sk = S.sk;
      const kd = S.kd;
      const t = S.t;
      // 偽物は左右に分かれて、本物と同じ高さ・同じ前後の位置を飛ぶ
      if (kd === 'clone' && !S.poofed && !S.bounced) {
        const g = smoothstep(0, sk.grow * S.T, t);
        fakes.forEach((m, i) => {
          m.visible = g > 0.02;
          m.position.set(bp.x + S.offs[i] * sk.spread * g, bp.y, bp.z);
          m.quaternion.copy(ballView.mesh.quaternion);
        });
      } else {
        fakes.forEach((m) => {
          m.visible = false;
        });
      }
      // ボールのまわりの光
      const glowOn =
        !S.bounced &&
        V.visible &&
        (kd === 'heavy' ||
          kd === 'meteor' ||
          kd === 'phase' ||
          (kd === 'charge' && S.held && !S.fired) ||
          kd === 'giant');
      glow.visible = glowOn;
      if (glowOn) {
        glow.position.set(bp.x, bp.y + V.lift, bp.z);
        glow.material.color.setHex(sk.color);
        const base =
          kd === 'charge'
            ? 0.9 + 0.5 * Math.min(1, (t - (S.fireAt - sk.hold)) / sk.hold)
            : kd === 'giant'
              ? 0.9
              : kd === 'phase'
                ? 0.7
                : 0.75;
        glow.scale.setScalar(base * V.scale * (1 + 0.12 * Math.sin(t * 30)));
        glow.material.opacity = kd === 'phase' ? 0.5 : 0.8;
      }
      // charge が止まっている間、ボールから落ちる場所へ線を出す
      const beamOn = kd === 'charge' && S.held && !S.fired;
      beam.visible = beamOn;
      if (beamOn) {
        tv.set(S.tx, 0.03, S.tz);
        beam.position.copy(bp);
        beam.scale.set(1, 1, bp.distanceTo(tv));
        beam.lookAt(tv);
        beam.material.color.setHex(sk.color);
        beam.material.opacity = 0.55 + 0.45 * (Math.sin(t * 50) > 0 ? 1 : 0.4);
      }
      // ねらいの印。pinpoint は打ったときから、charge は止まっている間に出す
      const retOn = (kd === 'pinpoint' && (!S.bounced || S.ret > 0)) || beamOn;
      reticle.visible = retOn;
      if (retOn) {
        const lock =
          kd === 'pinpoint' ? smoothstep(0, 0.3, t) : smoothstep(S.fireAt - sk.hold, S.fireAt - sk.hold + 0.2, t);
        if (S.bounced) S.ret = Math.max(0, S.ret - gdt * 3);
        reticle.position.set(S.tx, 0.025, S.tz);
        reticle.scale.setScalar(
          (kd === 'pinpoint' ? 1.1 : 0.8) * (1 + (1 - lock) * 2.2) * (S.bounced ? 1 + (1 - S.ret) : 1),
        );
        reticle.rotation.z = t * 1.5;
        reticle.material.opacity = (0.35 + 0.65 * lock) * (S.bounced ? S.ret : 1);
      }
      if (!S.bounced) this.trailParticles(kd, bp, gdt, V.visible, t);
      return V;
    },

    // 飛んでいる間に型ごとの粒を出す。リプレイからも呼ばれる
    trailParticles(kd, bp, gdt, visible, t = performance.now() / 1000) {
      if (!kd || !visible || !gdt) return;
      const c = CONFIG.specialKinds[kd]?.color ?? 0xffffff;
      const vel = ball.v;
      if (kd === 'zigzag') {
        emit('z', 30, gdt, () =>
          parts.spawn(tv.copy(bp).add(rnd3(0.3)), {
            v: rnd3(2).clone(),
            c: Math.random() < 0.5 ? 0xffffff : c,
            s: 0.12,
            life: 0.25,
            a: 1,
          }),
        );
      } else if (kd === 'heavy' || kd === 'meteor') {
        emit('h', kd === 'meteor' ? 45 : 28, gdt, () =>
          parts.spawn(tv.copy(bp).add(rnd3(0.2)), {
            v: rnd3(1).clone().setY(rand(0.3, 1.2)),
            c: Math.random() < 0.5 ? 0xffd23f : c,
            s: rand(0.14, 0.26),
            life: 0.45,
            d: 1.5,
            a: 0.95,
          }),
        );
      } else if (kd === 'feather') {
        emit('f', 14, gdt, () =>
          parts.spawn(tv.copy(bp).add(rnd3(0.4)), {
            v: tv2.set(rand(-0.5, 0.5), rand(-0.2, 0.3), rand(-0.5, 0.5)).clone(),
            c: Math.random() < 0.6 ? 0xffffff : c,
            s: 0.3,
            life: 1.0,
            g: 0.6,
            d: 2.5,
            a: 0.9,
          }),
        );
      } else if (kd === 'warp' || kd === 'pinpoint' || kd === 'giant') {
        emit('w', 14, gdt, () =>
          parts.spawn(tv.copy(bp).add(rnd3(0.35)), {
            v: rnd3(0.6).clone(),
            c: Math.random() < 0.5 ? 0xffffff : c,
            s: 0.14,
            life: 0.5,
            a: 1,
          }),
        );
      } else if (kd === 'phase') {
        emit('p', 22, gdt, () =>
          parts.spawn(tv.copy(bp).add(rnd3(0.2)), {
            v: tv2.set(rand(-0.3, 0.3), rand(0.2, 0.7), rand(-0.3, 0.3)).clone(),
            c,
            s: 0.3,
            life: 0.7,
            d: 1,
            a: 0.55,
            grow: 0.3,
          }),
        );
      } else if (kd === 'charge' && ball.hold > 0) {
        emit('c', 40, gdt, () => {
          // ためている間は、まわりからボールへ光が吸いこまれる
          const d = rnd3(1).normalize().multiplyScalar(0.9);
          parts.spawn(tv.copy(bp).add(d), { v: d.clone().multiplyScalar(-3), c, s: 0.13, life: 0.28, a: 1 });
        });
      } else if (kd === 'tornado') {
        // 進む向きのまわりを回る風
        const L = vel.length() || 1;
        dirV.copy(vel).divideScalar(L);
        ax1.crossVectors(dirV, up).normalize();
        ax2.crossVectors(ax1, dirV).normalize();
        emit('t', 60, gdt, () => {
          const ang = t * 18 + Math.random() * 0.6;
          const r = 0.45;
          const off = ax1
            .clone()
            .multiplyScalar(Math.cos(ang) * r)
            .addScaledVector(ax2, Math.sin(ang) * r);
          const sw = ax1
            .clone()
            .multiplyScalar(-Math.sin(ang) * 3)
            .addScaledVector(ax2, Math.cos(ang) * 3);
          parts.spawn(tv2.copy(bp).add(off), {
            v: sw,
            c: Math.random() < 0.5 ? 0xffffff : c,
            s: 0.17,
            life: 0.35,
            d: 1,
            a: 0.8,
          });
        });
      }
    },

    // ポイントの初めと試合の終わりに、すべて元に戻す
    clear() {
      S = null;
      replay = null;
      ball.hold = 0;
      ball.ghost = false;
      fakes.forEach((m) => {
        m.visible = false;
      });
      glow.visible = beam.visible = reticle.visible = scorch.visible = false;
      parts.clear();
    },
  };
}
