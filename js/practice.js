// マト当ての練習で使う、コートのマト
//
// 相手のコートにマトを3つ置く。打った球が最初に弾んだ所がマトの中なら点になり、小さいマトほど点が高い。
// 当たったマトははじけて、別の場所に出なおす。真ん中の金色に当てるか、続けて当てるとおまけの点がつく。
// 球出しと着地の判定は js/game/practice-match.js、数字は CONFIG.practice。
// マトの絵と光の壁は、ボス戦のマト（js/bosshp.js）でも使う。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';
import { fadeUpTexture, labelTexture, ringsTexture } from './textures.js';
import { cssColor } from './util.js';

// マトの絵。外から色・白・色・金・白の順の輪
export function markTex(color) {
  const c = cssColor(color);
  const center = CONFIG.practice.target.center;
  return ringsTexture([
    [0.95, c],
    [0.78, '#ffffff'],
    [0.6, c],
    [center, '#ffd23f'],
    [center * 0.45, '#ffffff'],
  ]);
}

// マト i の新しい場所を選ぶ。ほかのマトと重ならず、前の場所からも離れた所にする。
// 60回試して見つからなければ、いちばんましな所を使う。marks は [{ r, deep, x, z }] で、置く前の x・z は undefined。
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
    // 前と同じ所には出さない
    if (m.x !== undefined) gap = Math.min(gap, Math.hypot(m.x - x, m.z - z) - 1.5);
    if (gap >= 0) return { x, z };
    if (gap > bestGap) {
      bestGap = gap;
      best = { x, z };
    }
  }
  return best;
}

// 着地点 (x, z) に当たったマトを { i, pts, center } で返す。なければ null。重なっているときは小さいほうを選ぶ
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

// 1球の点数。マトの点に、真ん中のおまけとコンボを足す。streak は続けて当てた数で、この球も数える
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

// コートに置くマトの3Dの部品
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
        alphaMap: fadeUpTexture(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    wall.renderOrder = 1;
    disc.add(wall);
    // disc は寝かせてあるので、壁を縦にもどす
    wall.rotation.x = Math.PI / 2;
    wall.position.set(0, 0, T.wall / 2);
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: labelTexture(String(d.pts), d.color, 256, 92),
        transparent: true,
        depthWrite: false,
      }),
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
    // 当たったマトを消す。0.35秒ではじけて消え、別の場所に0.3秒で大きくなって出る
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
        m.wall.material.opacity = a * (0.55 + 0.25 * Math.sin(t * 3 + i));
        m.label.material.opacity = a;
        m.label.position.y = T.labelY + 0.12 * Math.sin(t * 2.4 + i * 2);
        m.label.scale.set(T.label * Math.max(0.001, s), (T.label / 2) * Math.max(0.001, s), 1);
      });
    },
  };
}
