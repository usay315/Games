// れんしゅう（マトあて・100かいラリー）の部品
// ・マトあて：あいてのコートに マトが3つ。打った球が はじめに はねた所が マトの中なら てん（小さい マトほど たかい）
//   あたった マトは はじけて、べつの場所に 出なおす。まん中（金色）なら おまけ、つづけて あてると コンボ
// ・試合の流れ（ロボマルが球を出す・はねた所を見る・おわり）は js/main.js。ここは マトの見た目・置き場所・てんの計算
// ・数字は CONFIG.practice
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';
import { cssColor } from './util.js';

const FONT = '"Dela Gothic One", "Hiragino Maru Gothic ProN", sans-serif';

// マトの絵：外から 色・白・色・金（まん中）・白。ふちに うすい かげ（どのコートの色でも 見えるように）
export function markTex(color) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const c = cssColor(color);
  const C = CONFIG.practice.target.center;
  const disc = (r, fill) => {
    g.beginPath();
    g.arc(128, 128, r * 126, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  disc(1, 'rgba(20,24,40,.45)');
  for (const [r, f] of [
    [0.95, c],
    [0.78, '#ffffff'],
    [0.6, c],
    [C, '#ffd23f'],
    [C * 0.45, '#ffffff'],
  ]) {
    disc(r, f);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// マトの まわりの 光の かべ（下が こく、上へ すける）。うしろから 見ると マトは うすい だ円なので、高さで 見やすく
let wallTex = null;
export function wallAlpha() {
  if (wallTex) return wallTex;
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#000000');
  gr.addColorStop(1, '#ffffff'); // alphaMap は 明るさ（みどり）で すける
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 64);
  wallTex = new THREE.CanvasTexture(cv);
  return wallTex;
}
// 上に うかぶ てんの数字（太い字が 読みおわったら かきなおす）
function labelTex(text, color) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 256, 128);
    g.font = `400 92px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 16;
    g.strokeStyle = 'rgba(15,20,40,.85)';
    g.strokeText(text, 128, 68);
    g.fillStyle = cssColor(color);
    g.fillText(text, 128, 68);
    g.lineWidth = 0;
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillText(text, 128, 64);
    t.needsUpdate = true;
  };
  draw();
  document.fonts
    ?.load(`400 92px ${FONT}`)
    .then(draw)
    .catch(() => {});
  return t;
}

// マトの置き場所（あいてのコート：z がマイナス）。ほかの マトと かさならない・前の場所から はなれた所
//   marks：[{ r, deep, x, z }]（x・z は いまの場所。まだなら undefined）、i：置きなおす マト
function placeMark(marks, i, rand = Math.random) {
  const T = CONFIG.practice.target;
  const m = marks[i];
  const xMax = HALF_W - m.r - 0.05;
  const zFar = HALF_L - m.r - 0.1;
  const zNear = m.deep ? T.deepZ : 1.6 + m.r;
  let best = null;
  let bestGap = -Infinity;
  for (let k = 0; k < 60; k++) {
    const x = (rand() * 2 - 1) * xMax;
    const z = -(zNear + rand() * (zFar - zNear));
    let gap = Infinity;
    marks.forEach((o, j) => {
      if (j !== i && o.x !== undefined) gap = Math.min(gap, Math.hypot(o.x - x, o.z - z) - o.r - m.r - 0.5);
    });
    if (m.x !== undefined) gap = Math.min(gap, Math.hypot(m.x - x, m.z - z) - 1.5); // おなじ所には 出ない
    if (gap >= 0) return { x, z };
    if (gap > bestGap) {
      bestGap = gap;
      best = { x, z };
    }
  }
  return best;
}

// あたった マト（なければ null）：{ i, pts, center }
function hitMark(marks, x, z) {
  const T = CONFIG.practice.target;
  let hit = null;
  marks.forEach((m, i) => {
    if (m.x === undefined || m.off) return;
    const d = Math.hypot(x - m.x, z - m.z);
    if (d <= m.r + T.hitPad && (!hit || m.r < marks[hit.i].r)) {
      hit = { i, pts: m.pts, center: d <= m.r * T.center + T.hitPad * 0.5 };
    }
  });
  return hit;
}

// てん：マトの てん ＋ まん中の おまけ ＋ コンボ（streak：つづけて あてた かず。この1こも入れる）
export function shotScore(hit, streak) {
  const T = CONFIG.practice.target;
  const combo = Math.min(T.comboMax, T.combo * Math.max(0, streak - 1));
  return {
    pts: hit.pts,
    center: hit.center ? T.centerBonus : 0,
    combo,
    total: hit.pts + (hit.center ? T.centerBonus : 0) + combo,
  };
}

// コートの上の マト（3D）。show・reset・check・hit・update
export function createTargets(scene) {
  const T = CONFIG.practice.target;
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const marks = T.marks.map((d) => {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(d.r, 48),
      new THREE.MeshBasicMaterial({
        map: markTex(d.color),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.renderOrder = 1;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(d.r, d.r, T.wall, 48, 1, true),
      new THREE.MeshBasicMaterial({
        color: d.color,
        alphaMap: wallAlpha(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    wall.renderOrder = 1;
    disc.add(wall);
    wall.rotation.x = Math.PI / 2; // disc は ねかせてあるので、かべを たてに もどす
    wall.position.set(0, 0, T.wall / 2);
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: labelTex(String(d.pts), d.color), transparent: true, depthWrite: false }),
    );
    label.scale.set(T.label, T.label / 2, 1);
    group.add(disc, label);
    return { ...d, disc, wall, label, x: undefined, z: undefined, pop: -1, grow: 1, off: false };
  });
  const put = (i) => {
    const m = marks[i];
    const p = placeMark(marks, i);
    m.x = p.x;
    m.z = p.z;
    m.disc.position.set(p.x, 0.02, p.z);
    m.label.position.set(p.x, T.labelY, p.z);
  };
  return {
    marks,
    show(on) {
      group.visible = on;
    },
    reset() {
      for (const m of marks) {
        m.x = m.z = undefined;
        m.pop = -1;
        m.grow = 1;
        m.off = false;
      }
      marks.forEach((m, i) => put(i));
    },
    check: (x, z) => hitMark(marks, x, z),
    // あたった：はじけて（0.35秒）、べつの場所に 出なおす（0.3秒で 大きくなる）
    hit(i) {
      const m = marks[i];
      m.pop = 0;
      m.off = true;
    },
    update(dt, t) {
      if (!group.visible) return;
      marks.forEach((m, i) => {
        let s = 1;
        let a = 1;
        if (m.pop >= 0) {
          m.pop += dt / 0.35;
          s = 1 + 0.6 * m.pop;
          a = Math.max(0, 1 - m.pop);
          if (m.pop >= 1) {
            m.pop = -1;
            m.grow = 0;
            put(i);
          }
        } else if (m.grow < 1) {
          m.grow = Math.min(1, m.grow + dt / 0.3);
          s = THREE.MathUtils.smoothstep(m.grow, 0, 1) * (1 + 0.15 * Math.sin(m.grow * Math.PI));
          if (m.grow >= 1) m.off = false;
        }
        m.disc.scale.setScalar(Math.max(0.001, s));
        m.disc.material.opacity = a;
        m.wall.material.opacity = a * (0.55 + 0.25 * Math.sin(t * 3 + i)); // ゆっくり 光る
        m.label.material.opacity = a;
        m.label.position.y = T.labelY + 0.12 * Math.sin(t * 2.4 + i * 2);
        m.label.scale.set(T.label * Math.max(0.001, s), (T.label / 2) * Math.max(0.001, s), 1);
      });
    },
  };
}
