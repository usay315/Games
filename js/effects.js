// 打球と得点の演出（帯、打点の輪、砂ぼこり、紙ふぶき、画面のフラッシュ、カメラのゆれ）
//
// createEffects は試合全体で1つ、createSwoosh（ラケットの光の帯）はキャラごとに作る。
// 色と数は CONFIG.fx と CONFIG.traj。必殺ショットの飛んでいる途中の粒や光は js/specials.js が作る。
import * as THREE from 'three';
import { CONFIG } from './config.js';

const FX = CONFIG.fx;
const SPECIAL_COLOR = 0xffb020;
// 必殺ショットの帯と輪にかける明るさ。1 を超えた分が Bloom で光る
const GLOW = 2.4;

// 紙ふぶきと、にじ色の軌跡の色
const COLORS = [0xff7a3d, 0xffd23f, 0x3dff8a, 0x4dd6ff, 0xff4d9a, 0xffffff];

// 縁がぼけた丸い点の絵。砂ぼこりの粒に使う
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.45, 'rgba(255,255,255,.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// コートと色あいが近い色を明るくして返す。必殺ショットの帯と輪が、コートの上で見えるようにするため
// color と ground は 0xrrggbb。色あいの差が A.hue 度より小さいときだけ、色あいを変えずに明るさを A.light まで上げる。
// 灰色に近い色と、もともと明るい色は、そのまま返す。
export function awayFrom(color, ground, A = CONFIG.traj.away) {
  const c = new THREE.Color(color);
  const a = {};
  const b = {};
  c.getHSL(a, THREE.SRGBColorSpace);
  new THREE.Color(ground).getHSL(b, THREE.SRGBColorSpace);
  const dh = Math.abs(a.h - b.h) * 360;
  const d = Math.min(dh, 360 - dh);
  if (d >= A.hue || a.s < 0.25 || a.l >= A.light) return color;
  return c.setHSL(a.h, a.s, A.light, THREE.SRGBColorSpace).getHex();
}

// 帯の幅方向の絵。両端を紺色、中央を白にして、帯の色をかける。コートと似た色の帯でも縁で見える
function edgeTexture() {
  const T = CONFIG.traj;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d');
  const e = Math.round(64 * T.ribbonEdge);
  const k = new THREE.Color(T.caseColor);
  g.fillStyle = `rgba(${Math.round(k.r * 255)},${Math.round(k.g * 255)},${Math.round(k.b * 255)},${T.ribbonEdgeAlpha})`;
  g.fillRect(0, 0, 4, 64);
  g.fillStyle = '#ffffff';
  g.fillRect(0, e, 4, 64 - 2 * e);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ボールの帯。通った点を時刻つきで覚え、カメラの方を向いた1枚の帯にする
function createRibbon(scene) {
  const N = 32;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3);
  const col = new Float32Array(N * 2 * 4);
  const uv = new Float32Array(N * 2 * 2);
  // v は帯の幅方向で、0 と 1 が縁
  for (let i = 0; i < N; i++) uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const idx = [];
  for (let i = 0; i < N - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      map: edgeTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  scene.add(mesh);
  // 新しい順に並べた点 { p（位置）, w（太さ m）, c（色）, g（明るさの倍率）, t（時刻） }
  const pts = [];
  let clock = 0;
  // 必殺ショット以外の帯の太さの倍率。ラリー・フィーバーで太くする
  let scale = 1;
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const c = new THREE.Color();
  return {
    reset() {
      pts.length = 0;
    },
    setScale(k) {
      scale = k;
    },
    // show は帯を出すか、special は setSpecial で決めた必殺ショットの見た目（なければ null）
    update(dt, ballPos, ballVel, show, color, special, camera) {
      clock += dt;
      const spd = ballVel.length();
      if (show && spd > 3) {
        const [s0, s1] = FX.ribbonSpeed;
        const [w0, w1] = FX.ribbonWidth;
        const k = Math.min(1, Math.max(0, (spd - s0) / (s1 - s0)));
        const last = pts[0];
        if (!last || last.p.distanceToSquared(ballPos) > 0.0004) {
          // 合体ワザは2色をしま模様に入れかえる
          const c2 = special?.color2 != null && Math.floor(clock * (special.stripe || 9)) % 2;
          pts.unshift({
            p: ballPos.clone(),
            w: (w0 + (w1 - w0) * k) * (special ? (special.width ?? FX.specialRibbon) : scale),
            c: special ? (c2 ? special.color2 : (special.color ?? SPECIAL_COLOR)) : color,
            g: special ? GLOW : 1,
            t: clock,
          });
          if (pts.length > N) pts.pop();
        }
      }
      while (pts.length && clock - pts[pts.length - 1].t > FX.ribbonTime) pts.pop();
      mesh.visible = show && pts.length >= 2;
      if (!mesh.visible) return;
      const n = pts.length;
      for (let i = 0; i < N; i++) {
        const q = pts[Math.min(i, n - 1)];
        const a = pts[Math.max(0, Math.min(i, n - 1) - 1)];
        const b = pts[Math.min(n - 1, Math.min(i, n - 1) + 1)];
        tan.subVectors(a.p, b.p);
        if (tan.lengthSq() < 1e-8) tan.set(0, 0, 1);
        toCam.subVectors(camera.position, q.p);
        side.crossVectors(tan, toCam).normalize();
        const age = Math.min(1, (clock - q.t) / FX.ribbonTime);
        const fade = i < n ? 1 - age : 0;
        const w = q.w * 0.5 * fade;
        pos[i * 6] = q.p.x + side.x * w;
        pos[i * 6 + 1] = q.p.y + side.y * w;
        pos[i * 6 + 2] = q.p.z + side.z * w;
        pos[i * 6 + 3] = q.p.x - side.x * w;
        pos[i * 6 + 4] = q.p.y - side.y * w;
        pos[i * 6 + 5] = q.p.z - side.z * w;
        c.setHex(q.c).multiplyScalar(q.g);
        const al = 0.8 * fade * fade;
        col.set([c.r, c.g, c.b, al, c.r, c.g, c.b, al], i * 8);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}

// 打点の輪。打った場所で、球種の色の輪が広がって消える
function createHitRings(scene) {
  const rings = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 40),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    m.visible = false;
    m.renderOrder = 3;
    scene.add(m);
    return { m, t: 1, size: 1 };
  });
  let i = 0;
  return {
    spawn(pos, color, power, special) {
      const r = rings[i++ % rings.length];
      r.m.position.copy(pos);
      r.m.material.color
        .setHex(special ? (special.color ?? SPECIAL_COLOR) : color)
        .multiplyScalar(special ? GLOW : 1.15);
      r.t = 0;
      r.size = FX.hitRing * (0.6 + 0.4 * power) * (special ? 1.6 : 1);
      r.m.visible = true;
    },
    update(dt, camera) {
      for (const r of rings) {
        if (!r.m.visible) continue;
        r.t += dt / 0.28;
        if (r.t >= 1) {
          r.m.visible = false;
          continue;
        }
        const e = 1 - (1 - r.t) * (1 - r.t);
        r.m.scale.setScalar(0.12 + r.size * e);
        r.m.quaternion.copy(camera.quaternion);
        r.m.material.opacity = 0.9 * (1 - r.t);
      }
    },
  };
}

// バウンドの砂ぼこり。粒を1つの Points にまとめ、描画を1回ですませる
function createDust(scene) {
  const M = 48;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(M * 3);
  const col = new Float32Array(M * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.22,
      map: dotTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  pts.frustumCulled = false;
  pts.visible = false;
  scene.add(pts);
  const P = Array.from({ length: M }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1 }));
  const base = new THREE.Color(FX.dustColor);
  let k = 0;
  let alive = 0;
  return {
    // x、z はバウンドした場所、vy はぶつかった上下の速さ（m/s）、vel はボールの速度。粒は進む向きに少し流れる
    spawn(x, z, vy = 6, vel = null) {
      const n = Math.max(3, Math.round(FX.dust * Math.min(1, vy / 9)));
      for (let j = 0; j < n; j++) {
        const q = P[k++ % M];
        const a = Math.random() * Math.PI * 2;
        const s = 0.5 + Math.random() * 1.1;
        q.p.set(x, 0.04, z);
        q.v.set(Math.cos(a) * s, 0.35 + Math.random() * 0.9, Math.sin(a) * s);
        if (vel) {
          q.v.x += vel.x * 0.06;
          q.v.z += vel.z * 0.06;
        }
        // うちゅうコートでは時間が延びるので、粒も長く舞う
        q.max = q.life = (0.45 + Math.random() * 0.3) * (CONFIG.physics.timeK || 1);
      }
      alive = M;
    },
    update(dt) {
      if (!alive) {
        pts.visible = false;
        return;
      }
      let live = 0;
      for (let j = 0; j < M; j++) {
        const q = P[j];
        if (q.life > 0) {
          q.life -= dt;
          q.v.y -= (2.2 * dt * CONFIG.physics.gravity) / 9.8;
          q.v.multiplyScalar(1 - 2.5 * dt);
          q.p.addScaledVector(q.v, dt);
          if (q.p.y < 0.02) q.p.y = 0.02;
          live++;
        }
        const al = q.life > 0 ? 0.55 * Math.min(1, (q.life / q.max) * 1.6) : 0;
        pos[j * 3] = q.p.x;
        pos[j * 3 + 1] = q.p.y;
        pos[j * 3 + 2] = q.p.z;
        col[j * 4] = base.r;
        col[j * 4 + 1] = base.g;
        col[j * 4 + 2] = base.b;
        col[j * 4 + 3] = al;
      }
      alive = live;
      pts.visible = live > 0;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    setColor(hex) {
      base.setHex(hex);
    },
  };
}

// ラケットの光の帯。打ったあと swooshTime 秒のあいだ、ラケットののど（ガットの下）から先までが通った面を薄く残す
// ラケットが実際に通った面なので、カメラの方へは向けない。swooshFade 秒で消える。
export function createSwoosh(scene) {
  const AN = CONFIG.anim;
  const N = 20;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3);
  const col = new Float32Array(N * 2 * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  const idx = [];
  for (let i = 0; i < N - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  scene.add(mesh);
  // 新しい順に並べた点 { a（のど）, b（先）, t（時刻） }
  const pts = [];
  const c = new THREE.Color();
  const WHITE = new THREE.Color(0xffffff);
  let clock = 0;
  let color = 0xffffff;
  let on = false;
  return {
    // since は当たってからの秒数で、振っていなければ null。a と b は今のラケットの、のどと先のワールド座標
    update(dt, since, a, b, kindColor) {
      clock += dt;
      const rec = since !== null && since >= 0 && since < AN.swooshTime;
      // 新しく振りはじめたので、前の帯を消す
      if (rec && !on) {
        pts.length = 0;
        color = kindColor;
      }
      on = rec;
      if (rec) {
        pts.unshift({ a: a.clone(), b: b.clone(), t: clock });
        if (pts.length > N) pts.pop();
      }
      while (pts.length && clock - pts[pts.length - 1].t > AN.swooshFade + (rec ? AN.swooshTime : 0)) pts.pop();
      mesh.visible = pts.length >= 2;
      if (!mesh.visible) return;
      const n = pts.length;
      c.setHex(color).lerp(WHITE, 0.45);
      for (let i = 0; i < N; i++) {
        const q = pts[Math.min(i, n - 1)];
        const age = rec ? i / Math.max(1, n - 1) : Math.min(1, (clock - q.t) / AN.swooshFade);
        const al = i < n ? 0.55 * (1 - age) * (1 - i / N) : 0;
        pos.set([q.a.x, q.a.y, q.a.z, q.b.x, q.b.y, q.b.z], i * 6);
        // 先のほうを濃くする
        col.set([c.r, c.g, c.b, al * 0.35, c.r, c.g, c.b, al], i * 8);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    hide() {
      pts.length = 0;
      on = false;
      mesh.visible = false;
    },
  };
}

// いなずま。空から打点まで、ギザギザの線を一瞬だけ出す
function createBolt(scene) {
  const P = 12;
  const pos = new Float32Array(P * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.visible = false;
  line.renderOrder = 4;
  scene.add(line);
  let t = 1;
  return {
    strike(at, color) {
      for (let i = 0; i < P; i++) {
        const k = i / (P - 1);
        const j = i && i < P - 1 ? 0.5 : 0;
        pos.set([at.x + (Math.random() - 0.5) * j, at.y + (1 - k) * 9, at.z + (Math.random() - 0.5) * j], i * 3);
      }
      geo.attributes.position.needsUpdate = true;
      mat.color.setHex(color ?? 0xffd23f).multiplyScalar(GLOW);
      t = 0;
      line.visible = true;
    },
    update(dt) {
      if (!line.visible) return;
      t += dt / 0.25;
      // ちかちかと点滅させる
      mat.opacity = t < 1 ? (Math.sin(t * 40) > -0.3 ? 1 - t : 0.2) : 0;
      if (t >= 1) line.visible = false;
    },
  };
}

export function createEffects(scene) {
  const N = 18;
  const trail = Array.from({ length: N }, () => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }),
    );
    scene.add(m);
    return m;
  });
  const hist = [];
  // 紙ふぶき。80枚を1つの InstancedMesh にまとめ、描画を1回ですませる
  const CN = 80;
  const confMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.18, 0.11),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    CN,
  );
  confMesh.frustumCulled = false;
  confMesh.visible = false;
  confMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < CN; i++) confMesh.setColorAt(i, new THREE.Color(0xffffff));
  scene.add(confMesh);
  const conf = Array.from({ length: CN }, (_, i) => ({
    i,
    o: new THREE.Object3D(),
    v: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    life: 0,
    on: false,
  }));
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < CN; i++) confMesh.setMatrixAt(i, hidden);
  const tmpC = new THREE.Color();
  let ci = 0;
  let shake = 0;
  let special = null;
  let clock = 0;
  let kickA = 0;
  let kickT = 0;
  let kickLeft = 0;
  let kickR = 0;
  const flashEl = document.getElementById('flash');
  const ribbon = createRibbon(scene);
  const rings = createHitRings(scene);
  const dust = createDust(scene);
  const bolt = createBolt(scene);
  const tc = new THREE.Color();
  const tc2 = new THREE.Color();

  return {
    // 帯・輪・小さな玉の軌跡を、必殺ショットの見た目にする。null か false で、ふつうの球の見た目に戻す
    // sk = { kind, trail（軌跡の形）, color, color2（合体ワザの2つめの色）, stripe（2色が入れかわる速さ） }。true なら金色。
    setSpecial(sk) {
      special = sk === true ? { kind: 'gold', color: SPECIAL_COLOR } : sk || null;
    },
    // 打った瞬間に、打点の輪を出して帯を新しく始める。power は球の速さから決めた輪の大きさ（0〜1）
    hit(pos, color, power = 0.5) {
      rings.spawn(pos, color, power, special);
      ribbon.reset();
    },
    // 必殺ショットに決まったときに、輪をその色で出しなおす
    specialHit(pos) {
      rings.spawn(pos, special?.color ?? SPECIAL_COLOR, 1, special || { color: SPECIAL_COLOR });
    },
    // 必殺ショットの途中やバウンドで出す、光る輪といなずま
    ring(pos, color, power = 1) {
      rings.spawn(pos, color, power, { color });
    },
    strike(pos, color) {
      bolt.strike(pos, color);
    },
    // 必殺ショット以外の帯の太さの倍率（js/fever.js）
    setRibbonScale(k) {
      ribbon.setScale(k);
    },
    // バウンドの砂ぼこり
    bounce(x, z, vy, vel) {
      dust.spawn(x, z, vy, vel);
    },
    // 砂ぼこりの色。コートの種類で変える（js/stages.js）
    setDust(hex = FX.dustColor) {
      dust.setColor(hex);
    },
    // 毎フレーム呼ぶ。帯・輪・砂ぼこりを進める
    feel(dt, ballPos, ballVel, showRibbon, color, camera) {
      ribbon.update(dt, ballPos, ballVel, showRibbon, color, special, camera);
      rings.update(dt, camera);
      dust.update(dt);
    },
    // カメラのゆれを始める。a はゆれの幅（m）。1秒に 0.8m ずつ小さくなる
    shake(a) {
      shake = Math.max(shake, a);
    },
    // カメラを一瞬だけ強くゆらす。スローやヒットストップの最中も、実際の時間で time 秒かけて消える
    // a はゆれの幅（m）、roll は画面が回るゆれの大きさ（rad）。
    kick(a = FX.specialKick, time = FX.specialKickTime, roll = 0) {
      kickA = a;
      kickR = roll;
      kickT = kickLeft = time;
    },
    flash(color = '#fff') {
      flashEl.style.background = color;
      flashEl.className = '';
      void flashEl.offsetWidth;
      flashEl.className = 'show';
    },
    // 紙ふぶきを n 枚出す。80枚を使い回すので、それを超えた分は出ない。colors は紙の色
    burst(pos, n = 50, speed = 1, colors = COLORS) {
      for (let i = 0; i < n; i++) {
        const c = conf[ci++ % conf.length];
        c.o.position.copy(pos).setY(Math.max(pos.y, 0.3));
        c.o.rotation.set(0, 0, 0);
        c.v.set((Math.random() - 0.5) * 7 * speed, (3 + Math.random() * 6) * speed, (Math.random() - 0.5) * 7 * speed);
        c.spin.set(Math.random() * 12, Math.random() * 12, Math.random() * 12);
        confMesh.setColorAt(c.i, tmpC.setHex(colors[i % colors.length]));
        c.on = true;
        c.life = 1.4;
      }
      confMesh.instanceColor.needsUpdate = true;
      confMesh.visible = true;
    },
    // 毎フレーム呼ぶ。カメラのゆれ { x, y（m）, r（rad） } を返す
    // rdt は実際の経過時間。スローでも遅くならず、kick に使う。
    update(dt, ballPos, showTrail, color = 0xffffff, rdt = dt) {
      clock += dt;
      hist.unshift(ballPos.clone());
      if (hist.length > N * 3) hist.pop();
      // 小さな玉の軌跡。見た目は必殺ショットの trail で決まる（CONFIG.specialKinds）
      //   drive  間をあけた残像      laser  細くて長い光      star   6色が入れかわる
      //   fire   黄色から型の色へ    dots   1つおきの点々     plain  型の色だけ
      //   combo  合体ワザ。2色を交互に出す
      const kd = special?.trail ?? special?.kind;
      const step = kd === 'drive' ? 3 : 1;
      trail.forEach((m, i) => {
        const p = hist[i * step];
        m.visible = showTrail && !!p && !(kd === 'dots' && i % 2);
        if (!m.visible) return;
        const k = 1 - i / N;
        m.position.copy(p);
        const size = !special ? 0.07 : kd === 'drive' ? 0.13 : kd === 'laser' ? 0.09 : kd === 'fire' ? 0.24 : 0.2;
        m.scale.setScalar(size * (kd === 'drive' || kd === 'laser' ? Math.sqrt(k) : k));
        if (kd === 'star') m.material.color.setHex(COLORS[(i + Math.floor(clock * 20)) % COLORS.length]);
        else if (kd === 'fire') m.material.color.copy(tc.setHex(0xffd23f).lerp(tc2.setHex(special.color), i / N));
        else if (kd === 'combo') {
          m.material.color.setHex((i + Math.floor(clock * 12)) % 2 ? (special.color2 ?? special.color) : special.color);
        } else m.material.color.setHex(special ? special.color : color);
        m.material.opacity = (special ? 0.85 : 0.45) * k;
      });
      bolt.update(dt);
      let live = 0;
      for (const c of conf) {
        if (!c.on) continue;
        c.life -= dt;
        c.v.y -= 9.8 * dt;
        c.v.multiplyScalar(1 - 1.5 * dt);
        c.o.position.addScaledVector(c.v, dt);
        c.o.rotation.x += c.spin.x * dt;
        c.o.rotation.y += c.spin.y * dt;
        c.o.rotation.z += c.spin.z * dt;
        if (c.o.position.y < 0.02) {
          c.o.position.y = 0.02;
          c.v.set(0, 0, 0);
        }
        c.o.scale.setScalar(Math.min(1, c.life * 1.5));
        if (c.life <= 0) {
          c.on = false;
          confMesh.setMatrixAt(c.i, hidden);
          continue;
        }
        c.o.updateMatrix();
        confMesh.setMatrixAt(c.i, c.o.matrix);
        live++;
      }
      if (confMesh.visible) {
        confMesh.instanceMatrix.needsUpdate = true;
        if (!live) confMesh.visible = false;
      }
      shake = Math.max(0, shake - dt * 0.8);
      kickLeft = Math.max(0, kickLeft - rdt);
      const f = kickT > 0 ? (kickLeft / kickT) ** 2 : 0;
      const a = shake + kickA * f;
      // r は左右に数回ゆれて消える
      return {
        x: (Math.random() - 0.5) * a,
        y: (Math.random() - 0.5) * a,
        r: kickR * f * Math.sin((kickT - kickLeft) * 40),
      };
    },
  };
}
