// 打ったボールの軌道：打った所からボールの通り道に線を引く（色は球種ごと＝CONFIG.kinds の color）
// 次の球を打つと、前の線はうすれて消える
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const MAX_PTS = 240;

export function createTrajectory(scene) {
  const make = () => {
    const mat = new LineMaterial({ color: 0xffffff, linewidth: 6, transparent: true, opacity: 0, depthWrite: false });
    mat.resolution.set(window.innerWidth, window.innerHeight);
    const geo = new LineGeometry();
    geo.setPositions([0, 0, 0, 0, 0.001, 0]);
    const line = new Line2(geo, mat);
    line.frustumCulled = false;
    line.visible = false;
    line.renderOrder = 2;
    scene.add(line);
    return { line, geo, mat, pts: [], live: false, alpha: 0 };
  };
  const paths = [make(), make(), make()];
  let cur = -1;
  window.addEventListener('resize', () => paths.forEach((p) => p.mat.resolution.set(window.innerWidth, window.innerHeight)));

  return {
    // 打った瞬間：新しい線を始める
    start(pos, color) {
      if (cur >= 0) paths[cur].live = false;
      cur = (cur + 1) % paths.length;
      const p = paths[cur];
      p.pts = [pos.x, pos.y, pos.z];
      p.mat.color.setHex(color);
      p.live = true;
      p.alpha = 1;
      p.line.visible = false;
    },
    // 打ち直したとき（スワイプの向きが決まった）：今の線の色だけ変える
    setColor(color) { if (cur >= 0) paths[cur].mat.color.setHex(color); },
    clear() { for (const p of paths) { p.live = false; p.alpha = 0; p.pts = []; p.line.visible = false; } },
    update(dt, pos, show) {
      for (const p of paths) {
        if (p.live && show) {
          const n = p.pts.length;
          const dx = pos.x - p.pts[n - 3], dy = pos.y - p.pts[n - 2], dz = pos.z - p.pts[n - 1];
          if (dx * dx + dy * dy + dz * dz > 0.04 && n < MAX_PTS * 3) {
            p.pts.push(pos.x, pos.y, pos.z);
            p.geo.setPositions(p.pts);
          }
        } else if (!p.live) p.alpha = Math.max(0, p.alpha - dt * 1.2);
        p.mat.opacity = 0.85 * p.alpha;
        p.line.visible = show && p.alpha > 0 && p.pts.length >= 6;
      }
    },
  };
}
