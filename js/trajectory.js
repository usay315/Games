// ボールの軌道（色は球種ごと＝CONFIG.kinds の color）
// ・打った瞬間に、これから飛んでいく道すじを点線で出す（バウンドして2回目に落ちるところまで）
// ・ボールが通ったところは太い線になる
// 次の球を打つと、前の線はうすれて消える
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const MAX_PTS = 400; // 通ったところの線の点の数の上限（0.2m ごと。高いロブは2回目のバウンドまで 50m ほど）

function makeLine(scene, width, dashed) {
  const mat = new LineMaterial({ color: 0xffffff, linewidth: width, transparent: true, opacity: 0, depthWrite: false, dashed, dashSize: 0.35, gapSize: 0.25 });
  mat.resolution.set(window.innerWidth, window.innerHeight);
  const geo = new LineGeometry();
  geo.setPositions([0, 0, 0, 0, 0.001, 0]);
  const line = new Line2(geo, mat);
  line.frustumCulled = false;
  line.visible = false;
  line.renderOrder = 2;
  scene.add(line);
  return { line, geo, mat };
}

export function createTrajectory(scene) {
  const paths = [0, 1, 2].map(() => ({ done: makeLine(scene, 8, false), ghost: makeLine(scene, 4, true), pts: [], ghostN: 0, live: false, alpha: 0 }));
  let cur = -1;
  window.addEventListener('resize', () => paths.forEach((p) => {
    p.done.mat.resolution.set(window.innerWidth, window.innerHeight);
    p.ghost.mat.resolution.set(window.innerWidth, window.innerHeight);
  }));
  const setGhost = (p, future) => {
    p.ghostN = future ? future.length : 0;
    if (p.ghostN >= 6) { p.ghost.geo.setPositions(future); p.ghost.line.computeLineDistances(); }
  };

  return {
    // 打った瞬間：新しい線を始める。future＝これから通る点 [x,y,z, x,y,z, ...]（予想）
    start(pos, color, future) {
      if (cur >= 0) paths[cur].live = false;
      cur = (cur + 1) % paths.length;
      const p = paths[cur];
      p.pts = [pos.x, pos.y, pos.z];
      p.done.mat.color.setHex(color); p.ghost.mat.color.setHex(color);
      setGhost(p, future);
      p.live = true;
      p.alpha = 1;
    },
    // 打ち直したとき（スワイプの向きが決まった）：色と、これからの道すじを変える
    update2(color, future) {
      if (cur < 0) return;
      const p = paths[cur];
      p.done.mat.color.setHex(color); p.ghost.mat.color.setHex(color);
      setGhost(p, future);
    },
    clear() { for (const p of paths) { p.live = false; p.alpha = 0; p.pts = []; p.ghostN = 0; } },
    update(dt, pos, show) {
      for (const p of paths) {
        if (p.live && show) {
          const n = p.pts.length;
          const dx = pos.x - p.pts[n - 3], dy = pos.y - p.pts[n - 2], dz = pos.z - p.pts[n - 1];
          if (dx * dx + dy * dy + dz * dz > 0.04 && n < MAX_PTS * 3) {
            p.pts.push(pos.x, pos.y, pos.z);
            p.done.geo.setPositions(p.pts);
          }
        } else if (!p.live) p.alpha = Math.max(0, p.alpha - dt * 1.2);
        p.done.mat.opacity = 0.95 * p.alpha;
        p.ghost.mat.opacity = (p.live ? 0.6 : 0.3) * p.alpha;
        p.done.line.visible = show && p.alpha > 0 && p.pts.length >= 6;
        p.ghost.line.visible = show && p.alpha > 0 && p.ghostN >= 6;
      }
    },
  };
}
