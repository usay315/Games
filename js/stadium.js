// まわり：観客席と観客（得点でもりあがる）、審判台と審判、ボールボーイ、スコアボード
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { concreteMaterial } from './scene.js';
import { modelParts, instanced, single, place } from './assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = CONFIG.court;
const SHIRTS = [0xff7a3d, 0x7b5cff, 0x17a2a2, 0xe23b3b, 0xffd23f, 0x4dabff, 0xff4d9a, 0x3dbb6a, 0xffffff, 0x2f3e5c];
const SKINS = [0xffd9b8, 0xf6cfae, 0xe4ae86, 0xc98e66, 0xffe0c7];
// Tripo の観客の色のばらつき（絵の色にかける。うすい色だけ）
const TINTS = [0xffffff, 0xfff1e2, 0xe6efff, 0xffe6ef, 0xeaffe6, 0xfff7d6, 0xf0e8ff];
const CROWD = ['crowd.kid', 'crowd.woman', 'crowd.man', 'crowd.grandpa', 'crowd.flag'];
const MD = CONFIG.models;

// models：{ 素材id: { gltf, info } | null }（js/assets.js の loadModels）。ないものは今の形で描く
export function createStadium(scene, models = {}) {
  const DW = C.doublesWidth / 2;
  const HL = C.length / 2;
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const parts = (id, opts) =>
    models[id] ? modelParts(models[id].gltf, { height: models[id].info.height, ...opts }) : null;
  const seats = [];
  const seatYaw = [];
  const seatNear = []; // 席の場所と、コートの方を向く向き、手前の観客席か
  // 観客席の段：ぜんぶ1つの形にまとめて、1回で描く（色は頂点の色。質感はコンクリート）
  const blocks = [];
  const vc = new THREE.Color();
  const block = (x, z, w, d, h, color) => {
    const b = new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z);
    vc.setHex(color);
    b.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        Array.from({ length: b.attributes.position.count }, () => [vc.r, vc.g, vc.b]).flat(),
        3,
      ),
    );
    blocks.push(b);
  };
  // 横の観客席（3段）
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (DW + 5.2 + i * 1.1);
      const h = 0.45 + i * 0.6;
      block(x, 0, 1.1, 2 * (HL + 2), h, i % 2 ? 0x5d8fc0 : 0x6fa3d6);
      for (let z = -HL; z <= HL; z += 1.4) {
        if (Math.random() < 0.85) {
          seats.push(new THREE.Vector3(x, h, z + (i % 2) * 0.7));
          seatYaw.push((-s * Math.PI) / 2);
        }
      }
    }
  }
  // 奥の観客席（CPUのうしろ）とスコアボード
  const zf = -(HL + C.backRoom + 2.6);
  for (let i = 0; i < 3; i++) {
    const z = zf - i * 1.1;
    const h = 0.45 + i * 0.6;
    block(0, z, 2 * (DW + 4), 1.1, h, i % 2 ? 0x5d8fc0 : 0x6fa3d6);
    for (let x = -(DW + 3); x <= DW + 3; x += 1.3) {
      if (Math.random() < 0.85) {
        seats.push(new THREE.Vector3(x + (i % 2) * 0.6, h, z));
        seatYaw.push(0);
      }
    }
  }
  // 手前の観客席（自分のうしろ）：ふだんのカメラのさらにうしろなので、試合中は映らない
  //   得点のアップで自分を正面から映すと、うしろに見える（前は何もない芝生と地平線だった）
  const SN = MD.nearStand;
  for (let i = 0; i < SN.rows; i++) {
    const z = SN.z + i * 1.1;
    const h = 0.45 + i * 0.6;
    block(0, z, SN.width, 1.1, h, i % 2 ? 0x5d8fc0 : 0x6fa3d6);
    for (let x = -SN.width / 2 + 1; x <= SN.width / 2 - 1; x += 1.3) {
      if (Math.random() < 0.85) {
        seats.push(new THREE.Vector3(x + (i % 2) * 0.6, h, z));
        seatYaw.push(Math.PI);
        seatNear[seats.length - 1] = true;
      }
    }
  }
  // スコアボード：Tripo のモデルがあれば、その黒い画面に文字の板（CanvasTexture）を重ねる
  const sbParts = parts('prop.scoreboard');
  const SS = MD.scoreScreen;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = sbParts ? Math.round((512 * SS.h) / SS.w) : 160;
  const g = cv.getContext('2d');
  const boardTex = new THREE.CanvasTexture(cv);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;
  const board = new THREE.Mesh(
    sbParts ? new THREE.PlaneGeometry(SS.w, SS.h) : new THREE.PlaneGeometry(7.5, 2.35),
    new THREE.MeshBasicMaterial({ map: boardTex }),
  );
  if (sbParts) {
    const sb = single(sbParts, { castShadow: false });
    sb.position.set(0, 0, zf - 3.45);
    scene.add(sb);
    board.position.set(0, SS.y, zf - 3.45 + SS.z);
  } else {
    board.position.set(0, 4.3, zf - 3.37); // うしろの箱の表面（zf - 3.4）から 3cm 前に（同じ位置だと、ちらつく）
    block(0, zf - 3.45, 7.9, 0.1, 5.6, 0x1d2a3a);
  }
  scene.add(board);
  const stands = new THREE.Mesh(mergeGeometries(blocks), concreteMaterial(0xffffff));
  stands.material.vertexColors = true;
  stands.receiveShadow = true;
  scene.add(stands);
  for (const b of blocks) b.dispose();

  // 観客（たくさんいるので、まとめて1回で描く）
  const N = seats.length;
  const col = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const phase = seats.map(() => Math.random() * Math.PI * 2);
  const kinds = CROWD.filter((id) => models[id]);
  let crowd = null;
  let bodies = null;
  let heads = null;
  if (kinds.length) {
    // Tripo の観客（いすにすわった人）：種類ごとに InstancedMesh。どの席にどの種類かは、マニフェストの count の割合で
    const wsum = kinds.reduce((t, id) => t + (models[id].info.count || 1), 0);
    const pick = () => {
      let r = Math.random() * wsum;
      for (const id of kinds) if ((r -= models[id].info.count || 1) < 0) return id;
      return kinds[0];
    };
    const who = seats.map(pick);
    const yaw = seats.map((_, i) => seatYaw[i] + (Math.random() - 0.5) * 0.5); // 少しずつ向きをばらつかせる
    const q = yaw.map((y) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), y));
    const sc = seats.map(() => 0.94 + Math.random() * 0.1);
    // 手前の観客席の人は別のまとまりに：ふだんのカメラには映らないので、画面の外として描かない（得点のアップのときだけ描く）
    crowd = kinds
      .flatMap((id) =>
        [false, true].map((near) => {
          const idx = seats.map((_, i) => i).filter((i) => who[i] === id && !!seatNear[i] === near);
          if (!idx.length) return null;
          const ims = instanced(
            parts(id),
            idx.map((i) => place(seats[i].x, seats[i].y, seats[i].z, yaw[i], sc[i])),
            { receiveShadow: false, colors: idx.map((i) => new THREE.Color(TINTS[i % TINTS.length])) },
          );
          for (const im of ims) {
            im.computeBoundingSphere();
            im.boundingSphere.radius += 0.6;
          } // はねる・ウェーブで少し上に出る分
          scene.add(...ims);
          return { ims, idx, flag: id === 'crowd.flag' };
        }),
      )
      .filter(Boolean);
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const qr = new THREE.Quaternion();
    const fwd = new THREE.Vector3();
    // j：上へのずれ。roll：前後の軸まわりのかたむき（旗の人のゆれ）
    crowd.pose = (i, j, roll = 0) => {
      const qq = roll ? qr.setFromAxisAngle(fwd.set(Math.sin(yaw[i]), 0, Math.cos(yaw[i])), roll).multiply(q[i]) : q[i];
      return m4.compose(pos.set(seats[i].x, seats[i].y + j, seats[i].z), qq, scl.setScalar(sc[i]));
    };
  } else {
    bodies = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.2, 0.3, 4, 8),
      new THREE.MeshToonMaterial({ color: 0xffffff }),
      N,
    );
    heads = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.15, 12, 8),
      new THREE.MeshToonMaterial({ color: 0xffffff }),
      N,
    );
    seats.forEach((p, i) => {
      bodies.setColorAt(i, col.setHex(SHIRTS[i % SHIRTS.length]));
      heads.setColorAt(i, col.setHex(SKINS[(i * 7) % SKINS.length]));
    });
    scene.add(bodies, heads);
  }

  // 審判台と審判
  const chair = new THREE.Group();
  chair.position.set(DW + 1.5, 0, 0);
  scene.add(chair);
  const ump = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.2, 0.35, 4, 10),
    new THREE.MeshToonMaterial({ color: 0x23395b }),
  );
  const uHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshToonMaterial({ color: 0xf6cfae }));
  const uCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshToonMaterial({ color: 0xffffff }),
  );
  const ucParts = parts('prop.umpire_chair');
  if (ucParts) {
    // Tripo の審判台（正面 +Z）をコートの方（-X）に向け、席に審判をすわらせる（数字は config.js の models）
    chair.rotation.y = -Math.PI / 2;
    chair.add(single(ucParts));
    const { y, z } = MD.umpireSeat;
    ump.scale.setScalar(0.9);
    uHead.scale.setScalar(0.9);
    uCap.scale.setScalar(0.9);
    ump.position.set(0, y + 0.33, z);
    uHead.position.set(0, y + 0.74, z);
    uCap.position.set(0, y + 0.77, z);
    chair.add(ump, uHead, uCap); // 審判の影は、台のかさの影にかくれるので落とさない
  } else {
    const white = mat(0xf4f4f4);
    for (const [x, z] of [
      [-0.25, -0.25],
      [0.25, -0.25],
      [-0.25, 0.25],
      [0.25, 0.25],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.65, 0.06), white);
      leg.position.set(x, 0.82, z);
      chair.add(leg);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.75), white);
    seat.position.y = 1.68;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.75), white);
    back.position.set(0.34, 1.98, 0);
    ump.position.set(0.05, 2.05, 0);
    uHead.position.set(0.05, 2.5, 0);
    uCap.position.set(0.05, 2.53, 0);
    chair.add(seat, back, ump, uHead, uCap);
    for (const m of chair.children) m.castShadow = true;
  }

  // 小物（Tripo のモデルがあるときだけ）：ベンチ・ボールかご・照明塔
  const props = (id, list, opts) => {
    const p = parts(id);
    if (p) {
      scene.add(
        ...instanced(
          p,
          list.map(([x, z, yaw]) => place(x, 0, z, yaw)),
          opts,
        ),
      );
    }
  };
  props(
    'prop.bench',
    [
      [DW + 2.8, 3.4, -Math.PI / 2],
      [DW + 2.8, -3.4, -Math.PI / 2],
    ],
    { castShadow: true },
  );
  props(
    'prop.ball_basket',
    [
      [DW + 2.9, -1.6, -Math.PI / 2 + 0.3],
      [-(DW + 1.6), -2.4, Math.PI / 2 - 0.4],
    ],
    { castShadow: true },
  );
  const towers = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (DW + 9.5);
      const z = sz * (HL + 4.5);
      towers.push([x, z, Math.atan2(-x, -z)]); // 正面（+Z）をコートのまん中に向ける
    }
  }
  props('prop.light_tower', towers, { receiveShadow: false });

  // よる（てんき「よる」。js/stages.js）：照明塔のランプを光らせる。光の玉（芯）と、まわりのぼんやりした光（かさ）
  //   点の絵（Points）を2つだけ＝描画2回。トーンマップをかけない明るさにして、Bloom でにじませる。霧にかすませない
  //   コートを照らす光そのものは、てんきの「太陽」（上からの白い光）
  let lamps = null;
  const makeLamps = () => {
    const L = MD.lamps;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    // 塔ごとに：コートのまん中への向き（d）と、それに直角な横の向き（s）。玉は面の上に cols × rows、かさは面の前に1つ
    //   点ごとの色（vertexColors）で 塔ごとに 点ける（足し算の 光なので、黒 ＝ 消えている）。描画は 2回のまま
    const core = [];
    const halo = [];
    const coreT = [];
    const haloT = [];
    towers.forEach(([x, z], k) => {
      const len = Math.hypot(x, z);
      const dx = -x / len;
      const dz = -z / len;
      const sx = -dz;
      const sz = dx;
      const fx = x + dx * L.face;
      const fz = z + dz * L.face;
      for (const c of L.cols) {
        for (const y of L.rows) {
          core.push(fx + sx * c, y, fz + sz * c);
          coreT.push(k);
        }
      }
      halo.push(fx + dx * 0.6, L.haloY, fz + dz * 0.6);
      haloT.push(k);
    });
    const group = new THREE.Group();
    group.userData.parts = [];
    for (const [pos, tw, size, opacity] of [
      [core, coreT, L.core, 1],
      [halo, haloT, L.halo, L.haloAlpha],
    ]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length).fill(1), 3));
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          map: tex,
          color: L.color,
          size,
          opacity,
          transparent: true,
          vertexColors: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          toneMapped: false,
        }),
      );
      pts.frustumCulled = false;
      group.add(pts);
      group.userData.parts.push({ geo, tw });
    }
    scene.add(group);
    return group;
  };
  // ランプの 明るさ（塔ごと 0〜1）を 色に 書く
  const lampLevel = towers.map(() => 1);
  const paintLamps = () => {
    for (const { geo, tw } of lamps.userData.parts) {
      const c = geo.attributes.color;
      tw.forEach((k, i) => c.setXYZ(i, lampLevel[k], lampLevel[k], lampLevel[k]));
      c.needsUpdate = true;
    }
  };
  // 点く 演出：塔ごとに 少しずつ おくれて「ガチャン」（ちかっと して から 点く）。onLamp(k)：音を鳴らす（main.js）
  const LS = MD.lampsOn;
  let lampSeq = null;

  // ボールボーイ（ネットのそばでしゃがんで待つ）
  for (const [x, z] of [
    [DW + 0.7, 1.2],
    [-(DW + 0.7), -1.2],
  ]) {
    const kid = new THREE.Group();
    kid.position.set(x, 0, z);
    const b = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.16, 0.22, 4, 8),
      new THREE.MeshToonMaterial({ color: 0x3dbb6a }),
    );
    b.position.y = 0.42;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshToonMaterial({ color: 0xffd9b8 }));
    h.position.y = 0.78;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshToonMaterial({ color: 0x3dbb6a }),
    );
    cap.position.y = 0.8;
    kid.add(b, h, cap);
    b.castShadow = h.castShadow = true; // ぼうしの影は頭の影と重なるので落とさない
    scene.add(kid);
  }

  // ウェーブ：コートのまわりを、ぐるりと1周（席の向き＝コートのまん中から見た角度の順に立ち上がる）
  const W = MD.wave;
  const seatAng = seats.map((p) => Math.atan2(p.x, p.z));
  let wave = null;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const waveLift = (i) => {
    if (!wave) return 0;
    const d = wrap(seatAng[i] - wave.a);
    return Math.abs(d) < W.width ? Math.cos(((d / W.width) * Math.PI) / 2) ** 2 * W.lift : 0;
  };
  let cheer = 0;
  let lite = false;
  let liteN = 0;
  return {
    // 得点したときにもりあがる（level：0〜1.5）
    cheer(level = 1) {
      cheer = Math.max(cheer, level);
    },
    // ウェーブを1周（ゲームをとったとき・長いラリーのあと）
    wave() {
      if (!wave) wave = { a: Math.PI, left: Math.PI * 2 + W.width * 2 };
    },
    // 画質「いちばん軽い」：観客の動きを3コマに1回だけ計算する（古いタブレットの CPU を休ませる）
    setLite(on) {
      lite = !!on;
    },
    // よる：照明塔のランプを光らせる（はじめて よる にしたときに作る）
    //   消えていた所から 点くときは、塔ごとに おくれて「ガチャン」（lampsOn）
    setNight(on) {
      const was = !!lamps?.visible;
      if (on && !lamps) lamps = makeLamps();
      if (!lamps) return;
      lamps.visible = !!on;
      if (on && !was && LS) {
        lampSeq = { t: 0, fired: towers.map(() => false) };
        lampLevel.fill(0);
        paintLamps();
      }
      if (!on) lampSeq = null;
    },
    onLamp: null,
    get lampSeq() {
      return lampSeq;
    },
    update(dt, t) {
      if (lampSeq) {
        lampSeq.t += dt;
        let done = true;
        towers.forEach((_, k) => {
          const u = lampSeq.t - LS.delay - k * LS.gap;
          if (u >= 0 && !lampSeq.fired[k]) {
            lampSeq.fired[k] = true;
            this.onLamp?.(k);
          }
          // ちかっ（flick 秒 点く → 少し消える → 点く）
          lampLevel[k] = u < 0 ? 0 : u < LS.flick ? 1 : u < LS.flick * 2.2 ? LS.dim : 1;
          if (u < LS.flick * 2.2) done = false;
        });
        paintLamps();
        if (done) lampSeq = null;
      }
      cheer = Math.max(0, cheer - dt * 0.5);
      if (wave) {
        wave.a += W.speed * dt;
        wave.left -= W.speed * dt;
        if (wave.left <= 0) wave = null;
      }
      if (lite && ++liteN % 3) return;
      const hop = (i, amp) =>
        (cheer > 0
          ? Math.max(0, Math.sin(t * 9 + phase[i])) * amp * Math.min(1, cheer)
          : Math.sin(t * 1.5 + phase[i]) * 0.012) + waveLift(i);
      if (crowd) {
        // いすごと少しはねる（静かなときはゆらゆら）。旗の人は、旗をふるように体を左右にゆらす
        for (const c of crowd) {
          const { ims, idx, flag } = c;
          idx.forEach((i, k) => {
            crowd.pose(
              i,
              Math.max(0, hop(i, MD.crowdHop)),
              flag ? Math.sin(t * (cheer > 0 || wave ? 7 : 2.2) + phase[i]) * (cheer > 0 || wave ? 0.16 : 0.05) : 0,
            );
            for (const im of ims) im.setMatrixAt(k, m4);
          });
          for (const im of ims) im.instanceMatrix.needsUpdate = true;
        }
        return;
      }
      for (let i = 0; i < N; i++) {
        const p = seats[i];
        const j = hop(i, 0.25);
        m4.makeTranslation(p.x, p.y + 0.36 + j, p.z);
        bodies.setMatrixAt(i, m4);
        m4.makeTranslation(p.x, p.y + 0.76 + j, p.z);
        heads.setMatrixAt(i, m4);
      }
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    },
    // スコアボード：[ [名前, ゲーム, ポイント], [名前, ゲーム, ポイント] ]
    setScore(rows) {
      const H = cv.height;
      g.fillStyle = '#16202c';
      g.fillRect(0, 0, 512, H);
      const fs = Math.min(64, Math.round(H * 0.34));
      const font = (px) => `900 ${px}px sans-serif`;
      g.textBaseline = 'middle';
      rows.forEach(([name, games, pts], i) => {
        const y = H * (0.27 + i * 0.47);
        // 名前は 数字の 手前まで（「きょだいロボマル」など 長い名前は 字を小さく）
        g.font = font(fs);
        const w = g.measureText(name).width;
        if (w > 270) g.font = font(Math.floor((fs * 270) / w));
        g.fillStyle = i === 0 ? '#ffb77a' : '#c7b8ff';
        g.textAlign = 'left';
        g.fillText(name, 24, y);
        g.font = font(fs);
        g.fillStyle = '#ffffff';
        g.textAlign = 'center';
        g.fillText(String(games), 330, y);
        g.fillStyle = '#ffd23f';
        g.fillText(String(pts), 440, y);
      });
      boardTex.needsUpdate = true;
    },
  };
}
