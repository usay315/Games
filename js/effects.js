// 演出：ボールの軌跡、紙ふぶき、画面フラッシュ、カメラのゆれ
// ＋打った感じ（Phase 3）：ボールの帯の軌跡（球種の色・速さで太さ）、打点の輪、バウンドの砂ぼこり
import * as THREE from 'three';
import { CONFIG } from './config.js';

const FX = CONFIG.fx;
const SPECIAL_COLOR = 0xffb020;
const GLOW = 2.4; // 必殺ショットの帯・輪は明るさを 1 より上に（Bloom で光る）

const COLORS = [0xff7a3d, 0xffd23f, 0x3dff8a, 0x4dd6ff, 0xff4d9a, 0xffffff];

// まるい点の絵（砂ぼこりの粒）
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

// ひっさつの帯・輪の色を、コートの上で 見えるように：色あいが コートと近い（CONFIG.traj.away.hue 度より）なら 明るくする
//   色あいは そのまま（ほのおは オレンジ、レーザーは 水色のまま）。ほかの色は そのまま かえす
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

// 帯の よこの ふち：はしは こい紺、まん中は白（帯の色を かける）。コートと にた色の帯でも ふちで見える（CONFIG.traj）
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

// ボールの帯：通った点（時刻つき）を、カメラの方を向いた帯にする（描画1回）
function createRibbon(scene) {
  const N = 32;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 2 * 3);
  const col = new Float32Array(N * 2 * 4);
  const uv = new Float32Array(N * 2 * 2);
  for (let i = 0; i < N; i++) uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4); // v：帯の よこ（0 と 1 が ふち）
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
  const pts = []; // { p, w（太さ）, c（色）, t（時刻） }
  let clock = 0;
  let scale = 1; // scale：ふだんの帯の太さの倍率（ラリー・フィーバーで 太く）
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
    update(dt, ballPos, ballVel, show, color, special, camera) {
      clock += dt;
      const spd = ballVel.length();
      if (show && spd > 3) {
        const [s0, s1] = FX.ribbonSpeed;
        const [w0, w1] = FX.ribbonWidth;
        const k = Math.min(1, Math.max(0, (spd - s0) / (s1 - s0)));
        const last = pts[0];
        if (!last || last.p.distanceToSquared(ballPos) > 0.0004) {
          // 合体ワザ（color2）：2色が しまもように 入れかわる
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

// 打点の輪：打った場所で、球種の色の輪がぱっと広がって消える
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

// バウンドの砂ぼこり：少ない数の粒（Points：描画1回）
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
    // pos：バウンドした場所、vy：ぶつかった速さ（上下）、vel：ボールの速さ（向き）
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
        q.max = q.life = (0.45 + Math.random() * 0.3) * (CONFIG.physics.timeK || 1); // うちゅうコート：ゆっくり まう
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

// ラケットの光の帯（スウッシュ）：打ったあと swooshTime 秒、ラケットの「のど」から「先」までが通った面を、うすい帯で残す
//   面はラケットが本当に通った所（カメラの向きに合わせない）。新しいほど濃く、swooshFade 秒で消える。ふたり分（描画は出ている間だけ）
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
  const pts = []; // { a（のど）, b（先）, t }
  const c = new THREE.Color();
  const WHITE = new THREE.Color(0xffffff);
  let clock = 0;
  let color = 0xffffff;
  let on = false;
  return {
    // since：当たってから何秒か（振っていなければ null）。a・b：いまのラケットの、のど・先（ワールド座標）
    update(dt, since, a, b, kindColor) {
      clock += dt;
      const rec = since !== null && since >= 0 && since < AN.swooshTime;
      if (rec && !on) {
        pts.length = 0;
        color = kindColor;
      } // 新しく振った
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
        col.set([c.r, c.g, c.b, al * 0.35, c.r, c.g, c.b, al], i * 8); // 先のほうを濃く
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

// いなずま（かみなりの ひっさつ）：空から打点まで ギザギザの線を一瞬だけ（描画1回）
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
      mat.opacity = t < 1 ? (Math.sin(t * 40) > -0.3 ? 1 - t : 0.2) : 0; // ちかちか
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
  // 紙ふぶき：80枚を1つの InstancedMesh で（描画1回）。消えるときは小さくなる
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
    // ひっさつショットの見た目：sk＝{ kind, trail（軌跡の形：fire・drive・laser・star・dots・plain・combo）, color, color2（合体ワザの 2つめの 色）} か null。true は前の金色
    setSpecial(sk) {
      special = sk === true ? { kind: 'gold', color: SPECIAL_COLOR } : sk || null;
    },
    // 打った瞬間：打点の輪を出し、帯を新しく始める。power：0〜1
    hit(pos, color, power = 0.5) {
      rings.spawn(pos, color, power, special);
      ribbon.reset();
    },
    // 必殺ショットになった（打ち直しで決まったときも）：輪を型の色で出しなおす
    specialHit(pos) {
      rings.spawn(pos, special?.color ?? SPECIAL_COLOR, 1, special || { color: SPECIAL_COLOR });
    },
    // ひっさつの とちゅう・はねたとき（js/specials.js）：光る輪・空からの いなずま
    ring(pos, color, power = 1) {
      rings.spawn(pos, color, power, { color });
    },
    strike(pos, color) {
      bolt.strike(pos, color);
    },
    // ラリー・フィーバー（js/fever.js）：ふだんの帯の太さの倍率
    setRibbonScale(k) {
      ribbon.setScale(k);
    },
    // バウンド：砂ぼこり
    bounce(x, z, vy, vel) {
      dust.spawn(x, z, vy, vel);
    },
    // 砂ぼこりの色（コートの種類：クレーは赤い土。js/stages.js）
    setDust(hex = FX.dustColor) {
      dust.setColor(hex);
    },
    // 毎フレーム（打った感じ）：帯・輪・砂ぼこり
    feel(dt, ballPos, ballVel, showRibbon, color, camera) {
      ribbon.update(dt, ballPos, ballVel, showRibbon, color, special, camera);
      rings.update(dt, camera);
      dust.update(dt);
    },
    shake(a) {
      shake = Math.max(shake, a);
    },
    // 一瞬だけ、カメラを小さく強くゆらす（ひっさつの当たった瞬間）。止まっている・スローのあいだも、ほんとうの時間で time 秒で消える
    //   roll：カメラが 回る ゆれ（rad。VS-4a の 打った 感じ）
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
    // colors：紙の色（トランプは 白・赤など）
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
    // 毎フレーム。カメラのゆれ量（x, y）を返す。rdt：ほんとうの時間（スローでも そのまま進む。kick に使う）
    update(dt, ballPos, showTrail, color = 0xffffff, rdt = dt) {
      clock += dt;
      hist.unshift(ballPos.clone());
      if (hist.length > N * 3) hist.pop();
      // 小さな玉の軌跡（ひっさつショットのとき）：型ごとに形をかえる（CONFIG.specialKinds の trail）
      //   drive＝間をあけた残像・laser＝細く長い光・star＝にじ色の星・fire＝赤から黄色へ・dots＝点々・plain＝型の色・combo＝2色 こうご（合体ワザ）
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
      // r：回る ゆれ（左右に 2〜3回 ゆれて 消える）
      return {
        x: (Math.random() - 0.5) * a,
        y: (Math.random() - 0.5) * a,
        r: kickR * f * Math.sin((kickT - kickLeft) * 40),
      };
    },
  };
}
