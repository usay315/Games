// ボールの軌道（色は球種ごと＝CONFIG.kinds の color）
// ・打った瞬間に、これから飛んでいく道すじを点線で出す（バウンドして2回目に落ちるところまで）
// ・ボールが通ったところは太い線になる
// 次の球を打つと、前の線はうすれて消える
// ・線の下に、太めの こい紺の ふち（casing）を しく。コートと 同じような色の線（青いコートの スライス・クレーの スピン・しばふの ドロップ）でも見える
//   （12/5 子どもテスト：コートの色と ショットの色が にていて 見づらい）。色の見本（点数板の下）と同じ色のまま
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { CONFIG } from './config.js';

const MAX_PTS = 400; // 通ったところの線の点の数の上限（0.2m ごと。高いロブは2回目のバウンドまで 50m ほど）

const CASE = CONFIG.traj;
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
  // ふち：同じ点（geo を いっしょに使う）を、太く・こい色で 先に描く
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
// 線の こさ・見える（ふちも いっしょに）
function setLine(L, opacity, visible) {
  L.mat.opacity = opacity;
  L.caseMat.opacity = opacity * CASE.caseAlpha;
  L.line.visible = L.casing.visible = visible;
}

export function createTrajectory(scene) {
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
      p.ghost.line.computeLineDistances();
    } // 点線の間かくは geo に入るので、ふちも同じ点線
  };

  return {
    // 打った瞬間：新しい線を始める。future＝これから通る点 [x,y,z, x,y,z, ...]（予想）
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
    // 打ち直したとき（スワイプの向きが決まった）：色と、これからの道すじを変える
    update2(color, future) {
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
