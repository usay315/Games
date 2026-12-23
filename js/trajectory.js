// ボールの軌道の線
//
// 打った瞬間に、2回目のバウンドまでの予想を点線で出し、通った部分を太い線に変えていく。次の球が打たれると薄くなって消える。
// 色は球種ごと（CONFIG.kinds の color）。コートと似た色の線でも見えるように、下にひと回り太い紺色の線を敷いて、ふちにする（CONFIG.traj）。
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { CONFIG } from './config.js';

// 1本の線に使う点の上限。点は 0.2m ごとに足す。高いロブは2回目のバウンドまで 50m ほどある
const MAX_PTS = 400;

const CASE = CONFIG.traj;
// 線とふちを1組作る。width の単位は画面の px
function makeLine(scene, width, dashed) {
  const mat = new LineMaterial({
    color: 0xffffff,
    linewidth: width,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    dashed,
    dashSize: 0.35,
    gapSize: 0.25,
  });
  mat.resolution.set(window.innerWidth, window.innerHeight);
  const geo = new LineGeometry();
  geo.setPositions([0, 0, 0, 0, 0.001, 0]);
  const line = new Line2(geo, mat);
  line.frustumCulled = false;
  line.visible = false;
  line.renderOrder = 2;
  // ふち。線と同じ点（geo）を使い、先に太く描く
  const caseMat = new LineMaterial({
    color: CASE.caseColor,
    linewidth: width + CASE.caseWidth,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    dashed,
    dashSize: 0.35,
    gapSize: 0.25,
  });
  caseMat.resolution.copy(mat.resolution);
  const casing = new Line2(geo, caseMat);
  casing.frustumCulled = false;
  casing.visible = false;
  casing.renderOrder = 1;
  scene.add(casing, line);
  return { line, geo, mat, casing, caseMat };
}
// 線とふちの濃さと表示を、まとめて変える
function setLine(L, opacity, visible) {
  L.mat.opacity = opacity;
  L.caseMat.opacity = opacity * CASE.caseAlpha;
  L.line.visible = L.casing.visible = visible;
}

export function createTrajectory(scene) {
  // 3組を順に使い回す。done は通った部分の線、ghost は予想の点線
  const paths = [0, 1, 2].map(() => ({
    done: makeLine(scene, 8, false),
    ghost: makeLine(scene, 4, true),
    pts: [],
    ghostN: 0,
    live: false,
    alpha: 0,
  }));
  let cur = -1;
  window.addEventListener('resize', () =>
    paths.forEach((p) => {
      for (const L of [p.done, p.ghost]) {
        L.mat.resolution.set(window.innerWidth, window.innerHeight);
        L.caseMat.resolution.copy(L.mat.resolution);
      }
    }),
  );
  const setGhost = (p, future) => {
    p.ghostN = future ? future.length : 0;
    if (p.ghostN >= 6) {
      p.ghost.geo.setPositions(future);
      // 点線の間隔は geo に入るので、ふちも同じ点線になる
      p.ghost.line.computeLineDistances();
    }
  };

  return {
    // 打った瞬間に、新しい線を始める。future は予想の点を [x, y, z, x, y, z, ...] と並べた配列。null なら点線を出さない
    start(pos, color, future) {
      if (cur >= 0) paths[cur].live = false;
      cur = (cur + 1) % paths.length;
      const p = paths[cur];
      p.pts = [pos.x, pos.y, pos.z];
      p.done.mat.color.setHex(color);
      p.ghost.mat.color.setHex(color);
      setGhost(p, future);
      p.live = true;
      p.alpha = 1;
    },
    // 飛んでいる途中で向きや球種が変わったとき、色と予想の点線だけを差しかえる
    redirect(color, future) {
      if (cur < 0) return;
      const p = paths[cur];
      p.done.mat.color.setHex(color);
      p.ghost.mat.color.setHex(color);
      setGhost(p, future);
    },
    clear() {
      for (const p of paths) {
        p.live = false;
        p.alpha = 0;
        p.pts = [];
        p.ghostN = 0;
      }
    },
    // 毎フレーム呼ぶ。pos は今のボールの位置、show が false の間は線を隠す
    update(dt, pos, show) {
      for (const p of paths) {
        if (p.live && show) {
          const n = p.pts.length;
          const dx = pos.x - p.pts[n - 3];
          const dy = pos.y - p.pts[n - 2];
          const dz = pos.z - p.pts[n - 1];
          if (dx * dx + dy * dy + dz * dz > 0.04 && n < MAX_PTS * 3) {
            p.pts.push(pos.x, pos.y, pos.z);
            p.done.geo.setPositions(p.pts);
          }
        } else if (!p.live) p.alpha = Math.max(0, p.alpha - dt * 1.2);
        setLine(p.done, 0.95 * p.alpha, show && p.alpha > 0 && p.pts.length >= 6);
        setLine(p.ghost, (p.live ? 0.6 : 0.3) * p.alpha, show && p.alpha > 0 && p.ghostN >= 6);
      }
    },
  };
}
