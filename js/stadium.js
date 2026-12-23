// コートのまわりに置く物。観客席と観客、審判台、ボールボーイ、スコアボード、ベンチ、照明塔
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { concreteMaterial } from './scene.js';
import { modelParts, instanced, single, place } from './assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = CONFIG.court;
const SHIRTS = [0xff7a3d, 0x7b5cff, 0x17a2a2, 0xe23b3b, 0xffd23f, 0x4dabff, 0xff4d9a, 0x3dbb6a, 0xffffff, 0x2f3e5c];
const SKINS = [0xffd9b8, 0xf6cfae, 0xe4ae86, 0xc98e66, 0xffe0c7];
// 観客のモデルの色に掛ける薄い色。同じモデルが並んでも、少しずつちがって見える
const TINTS = [0xffffff, 0xfff1e2, 0xe6efff, 0xffe6ef, 0xeaffe6, 0xfff7d6, 0xf0e8ff];
const CROWD = ['crowd.kid', 'crowd.woman', 'crowd.man', 'crowd.grandpa', 'crowd.flag'];
const MD = CONFIG.models;

// models は loadModels()（js/assets.js）の結果 { 素材id: { gltf, info } | null }。ないものは簡単な形で作る
export function createStadium(scene, models = {}) {
  const DW = C.doublesWidth / 2;
  const HL = C.length / 2;
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const parts = (id, opts) =>
    models[id] ? modelParts(models[id].gltf, { height: models[id].info.height, ...opts }) : null;
  // 席の位置、コートを向く角度、手前の観客席かどうか
  const seats = [];
  const seatYaw = [];
  const seatNear = [];
  // 観客席の段。1つの形にまとめて1回で描くため、色は頂点に持たせる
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
  // 横の観客席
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
  // 奥の観客席（CPU のうしろ）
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
  // 手前の観客席（自分のうしろ）。試合中のカメラより後ろにあるので映らず、得点のアップで自分の背景になる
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
  // スコアボード。モデルがあるときは、その黒い画面に文字の板を重ねる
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
    // うしろの箱の表面（zf - 3.4）から 3cm 前に出す。同じ位置だとちらつく
    board.position.set(0, 4.3, zf - 3.37);
    block(0, zf - 3.45, 7.9, 0.1, 5.6, 0x1d2a3a);
  }
  scene.add(board);
  const stands = new THREE.Mesh(mergeGeometries(blocks), concreteMaterial(0xffffff));
  stands.material.vertexColors = true;
  stands.receiveShadow = true;
  scene.add(stands);
  for (const b of blocks) b.dispose();

  // 観客。InstancedMesh でまとめて描く
  const N = seats.length;
  const col = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const phase = seats.map(() => Math.random() * Math.PI * 2);
  const kinds = CROWD.filter((id) => models[id]);
  let crowd = null;
  let bodies = null;
  let heads = null;
  if (kinds.length) {
    // モデルの観客。席ごとの種類は、assets/pipeline.json の count の割合で選ぶ
    const wsum = kinds.reduce((t, id) => t + (models[id].info.count || 1), 0);
    const pick = () => {
      let r = Math.random() * wsum;
      for (const id of kinds) if ((r -= models[id].info.count || 1) < 0) return id;
      return kinds[0];
    };
    const who = seats.map(pick);
    const yaw = seats.map((_, i) => seatYaw[i] + (Math.random() - 0.5) * 0.5); // 向きを少しばらつかせる
    const q = yaw.map((y) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), y));
    const sc = seats.map(() => 0.94 + Math.random() * 0.1);
    // 手前の観客席だけ別の InstancedMesh にする。試合中は画面の外と判定され、描かずにすむ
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
            // はねたときとウェーブで上に出る分、判定の範囲を広げる
            im.boundingSphere.radius += 0.6;
          }
          scene.add(...ims);
          return { ims, idx, flag: id === 'crowd.flag' };
        }),
      )
      .filter(Boolean);
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const qr = new THREE.Quaternion();
    const fwd = new THREE.Vector3();
    // 席 i の人の行列を m4 に入れて返す。j は上へのずれ（m）、roll は左右への傾き（ラジアン。旗の人の揺れ）
    crowd.pose = (i, j, roll = 0) => {
      const qq = roll ? qr.setFromAxisAngle(fwd.set(Math.sin(yaw[i]), 0, Math.cos(yaw[i])), roll).multiply(q[i]) : q[i];
      return m4.compose(pos.set(seats[i].x, seats[i].y + j, seats[i].z), qq, scl.setScalar(sc[i]));
    };
  } else {
    // モデルがないときの、カプセルと球の観客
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
    // モデルの正面（+Z）をコートの側（-X）に向け、席に審判を座らせる。席の位置は CONFIG.models.umpireSeat
    chair.rotation.y = -Math.PI / 2;
    chair.add(single(ucParts));
    const { y, z } = MD.umpireSeat;
    ump.scale.setScalar(0.9);
    uHead.scale.setScalar(0.9);
    uCap.scale.setScalar(0.9);
    ump.position.set(0, y + 0.33, z);
    uHead.position.set(0, y + 0.74, z);
    uCap.position.set(0, y + 0.77, z);
    chair.add(ump, uHead, uCap); // 審判の影は台の影に隠れるので省く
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

  // ベンチ、ボールかご、照明塔。モデルがなければ置かない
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
      towers.push([x, z, Math.atan2(-x, -z)]); // 正面（+Z）をコートの中央へ
    }
  }
  props('prop.light_tower', towers, { receiveShadow: false });

  // 夜の照明塔のランプ。明るい芯（core）と、まわりのぼんやりした光（halo）を、それぞれ1つの Points で描く。
  // トーンマップを通さない明るさにして Bloom でにじませ、霧ではかすませない。
  // コートを照らす光そのものは、天気の sun（js/stages.js）で出す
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
    // 塔ごとに、ランプの面に cols × rows の芯を並べ、その前に光のぼかしを1つ置く。
    // d は塔からコートの中央への向き、s はそれと直角な横の向き。
    // coreT と haloT には、点がどの塔のものかを入れる。
    // 塔ごとに点灯できるように、点の色（vertexColors）で明るさを変える。加算で描くので、黒なら消えて見える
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
  // 塔ごとのランプの明るさ（0〜1）を、点の色に書く
  const lampLevel = towers.map(() => 1);
  const paintLamps = () => {
    for (const { geo, tw } of lamps.userData.parts) {
      const c = geo.attributes.color;
      tw.forEach((k, i) => c.setXYZ(i, lampLevel[k], lampLevel[k], lampLevel[k]));
      c.needsUpdate = true;
    }
  };
  // 夜に切りかえたときに、塔が1つずつ点く演出（CONFIG.models.lampsOn）
  const LS = MD.lampsOn;
  let lampSeq = null;

  // ボールボーイ。ネットのそばにしゃがんで待つ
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
    b.castShadow = h.castShadow = true; // 帽子の影は頭の影に重なるので省く
    scene.add(kid);
  }

  // ウェーブ。コートの中央から見た席の角度の順に立ち上がり、1周する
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
    // 得点などで観客を盛り上げる。level は 0〜1.5
    cheer(level = 1) {
      cheer = Math.max(cheer, level);
    },
    // 観客のウェーブを1周させる
    wave() {
      if (!wave) wave = { a: Math.PI, left: Math.PI * 2 + W.width * 2 };
    },
    // 画質「いちばん軽い」では、観客の動きを3フレームに1回だけ計算し、古いタブレットの負荷を減らす
    setLite(on) {
      lite = !!on;
    },
    // 照明塔のランプを点ける・消す。ランプは初めて点けるときに作る。
    // 消えている状態から点けるときは、塔ごとに少しずつ遅れて点く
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
    // 塔が1つ点くたびに呼ばれる。音を鳴らすために js/game/scene-setup.js が入れる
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
          // flick 秒だけ点き、いったん dim まで暗くなってから点く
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
        // 座ったまま少しはねる。静かなときも、わずかに揺れる。旗の人は体を左右に揺らす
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
    // rows は [名前, ゲーム数, ポイント] の2行。上が自分、下が CPU
    setScore(rows) {
      const H = cv.height;
      g.fillStyle = '#16202c';
      g.fillRect(0, 0, 512, H);
      const fs = Math.min(64, Math.round(H * 0.34));
      const font = (px) => `900 ${px}px sans-serif`;
      g.textBaseline = 'middle';
      rows.forEach(([name, games, pts], i) => {
        const y = H * (0.27 + i * 0.47);
        // 名前が長いときは、ゲーム数に重ならないように字を小さくする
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
