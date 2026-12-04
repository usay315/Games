// まわり：観客席と観客（得点でもりあがる）、審判台と審判、ボールボーイ、スコアボード
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { concreteMaterial } from './scene.js';

const C = CONFIG.court;
const SHIRTS = [0xff7a3d, 0x7b5cff, 0x17a2a2, 0xe23b3b, 0xffd23f, 0x4dabff, 0xff4d9a, 0x3dbb6a, 0xffffff, 0x2f3e5c];
const SKINS = [0xffd9b8, 0xf6cfae, 0xe4ae86, 0xc98e66, 0xffe0c7];

export function createStadium(scene) {
  const DW = C.doublesWidth / 2, HL = C.length / 2;
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const seats = [];
  const block = (x, z, w, d, h, color) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concreteMaterial(color)); // コンクリートの質感
    m.position.set(x, h / 2, z);
    m.receiveShadow = true;
    scene.add(m);
  };
  // 横の観客席（3段）
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (DW + 5.2 + i * 1.1), h = 0.45 + i * 0.6;
      block(x, 0, 1.1, 2 * (HL + 2), h, i % 2 ? 0x5d8fc0 : 0x6fa3d6);
      for (let z = -HL; z <= HL; z += 1.4) if (Math.random() < 0.85) seats.push(new THREE.Vector3(x, h, z + (i % 2) * 0.7));
    }
  }
  // 奥の観客席（CPUのうしろ）とスコアボード
  const zf = -(HL + C.backRoom + 2.6);
  for (let i = 0; i < 3; i++) {
    const z = zf - i * 1.1, h = 0.45 + i * 0.6;
    block(0, z, 2 * (DW + 4), 1.1, h, i % 2 ? 0x5d8fc0 : 0x6fa3d6);
    for (let x = -(DW + 3); x <= DW + 3; x += 1.3) if (Math.random() < 0.85) seats.push(new THREE.Vector3(x + (i % 2) * 0.6, h, z));
  }
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 160;
  const g = cv.getContext('2d');
  const boardTex = new THREE.CanvasTexture(cv);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 2.35), new THREE.MeshBasicMaterial({ map: boardTex }));
  board.position.set(0, 4.3, zf - 3.4);
  scene.add(board);
  block(0, zf - 3.45, 7.9, 0.1, 5.6, 0x1d2a3a);

  // 観客（たくさんいるので、まとめて1回で描く）
  const N = seats.length;
  const bodies = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 8), new THREE.MeshToonMaterial({ color: 0xffffff }), N);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshToonMaterial({ color: 0xffffff }), N);
  const col = new THREE.Color(), m4 = new THREE.Matrix4(), phase = [];
  seats.forEach((p, i) => {
    bodies.setColorAt(i, col.setHex(SHIRTS[i % SHIRTS.length]));
    heads.setColorAt(i, col.setHex(SKINS[(i * 7) % SKINS.length]));
    phase.push(Math.random() * Math.PI * 2);
  });
  scene.add(bodies, heads);

  // 審判台と審判
  const chair = new THREE.Group();
  chair.position.set(DW + 1.5, 0, 0);
  scene.add(chair);
  const white = mat(0xf4f4f4);
  for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.65, 0.06), white);
    leg.position.set(x, 0.82, z);
    chair.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.75), white);
  seat.position.y = 1.68;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.75), white);
  back.position.set(0.34, 1.98, 0);
  const ump = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.35, 4, 10), new THREE.MeshToonMaterial({ color: 0x23395b }));
  ump.position.set(0.05, 2.05, 0);
  const uHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshToonMaterial({ color: 0xf6cfae }));
  uHead.position.set(0.05, 2.5, 0);
  const uCap = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: 0xffffff }));
  uCap.position.set(0.05, 2.53, 0);
  chair.add(seat, back, ump, uHead, uCap);
  for (const m of chair.children) m.castShadow = true;

  // ボールボーイ（ネットのそばでしゃがんで待つ）
  for (const [x, z] of [[DW + 0.7, 1.2], [-(DW + 0.7), -1.2]]) {
    const kid = new THREE.Group();
    kid.position.set(x, 0, z);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 4, 8), new THREE.MeshToonMaterial({ color: 0x3dbb6a }));
    b.position.y = 0.42;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshToonMaterial({ color: 0xffd9b8 }));
    h.position.y = 0.78;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x3dbb6a }));
    cap.position.y = 0.8;
    kid.add(b, h, cap);
    for (const m of kid.children) m.castShadow = true;
    scene.add(kid);
  }

  let cheer = 0;
  return {
    // 得点したときにもりあがる（level：0〜1.5）
    cheer(level = 1) { cheer = Math.max(cheer, level); },
    update(dt, t) {
      cheer = Math.max(0, cheer - dt * 0.5);
      for (let i = 0; i < N; i++) {
        const p = seats[i];
        const j = cheer > 0 ? Math.max(0, Math.sin(t * 9 + phase[i])) * 0.25 * Math.min(1, cheer) : Math.sin(t * 1.5 + phase[i]) * 0.012;
        m4.makeTranslation(p.x, p.y + 0.36 + j, p.z); bodies.setMatrixAt(i, m4);
        m4.makeTranslation(p.x, p.y + 0.76 + j, p.z); heads.setMatrixAt(i, m4);
      }
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    },
    // スコアボード：[ [名前, ゲーム, ポイント], [名前, ゲーム, ポイント] ]
    setScore(rows) {
      g.fillStyle = '#16202c'; g.fillRect(0, 0, 512, 160);
      g.font = '900 54px sans-serif'; g.textBaseline = 'middle';
      rows.forEach(([name, games, pts], i) => {
        const y = 42 + i * 76;
        g.fillStyle = i === 0 ? '#ffb77a' : '#c7b8ff'; g.textAlign = 'left'; g.fillText(name, 24, y);
        g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.fillText(String(games), 330, y);
        g.fillStyle = '#ffd23f'; g.fillText(String(pts), 440, y);
      });
      boardTex.needsUpdate = true;
    },
  };
}
