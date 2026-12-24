// 線路・航路・空路の線。あとで開通する線路は、作っておいて隠す
import * as THREE from 'three';
import { pointBetween } from '../../rules/board.js';
import { createCanvasTexture } from '../canvas-texture.js';
import { addMesh, overlayMaterial, ribbonGeometry } from './ribbon.js';

const SPHERE_STEP_KM = 250; // 球では、線をこの距離より短く分けて、球の丸みに沿わせる
const MIN_SPHERE_STEPS = 4;
// textureRepeat：長さ1あたりに模様をくり返す回数（縮尺1のとき）
const LINE_STYLES = {
  rail: { width: 0.85, textureRepeat: 1.15, renderOrder: 1 },
  ship: { width: 0.6, textureRepeat: 0.62, renderOrder: 2 },
  air: { width: 0.6, textureRepeat: 0.62, renderOrder: 2 },
};

export function createEdgeLines(context) {
  const { board, projection, scale, lineHeights, root } = context;
  const materials = createLineMaterials();
  const addLines = (type, edges) => {
    const { width, textureRepeat, renderOrder } = LINE_STYLES[type];
    const lines = edges.map((edge) => unwrapLongitudes(edgePoints(edge, board, projection.sphere)));
    const geometry = ribbonGeometry(projection, lines, width * scale, lineHeights[type], Infinity);
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (textureRepeat / scale));
    return addMesh(root, geometry, materials[type], renderOrder);
  };

  for (const type of Object.keys(LINE_STYLES)) {
    const edges = board.edges.filter((edge) => edge.type === type && edge.plan == null);
    if (edges.length) addLines(type, edges);
  }
  const plannedLines = board.plans.map((edge) => {
    const line = addLines(edge.type, [edge]);
    line.visible = Boolean(edge.open);
    return line;
  });
  return {
    showLine(planIndex) {
      plannedLines[planIndex].visible = true;
    },
  };
}

// 線の通る点 [経度, 緯度]。球では、マスの間を大円に沿って細かく分ける
function edgePoints(edge, board, sphere) {
  const nodes = edge.path.map((nodeIndex) => board.nodes[nodeIndex]);
  const steps = sphere ? Math.max(MIN_SPHERE_STEPS, Math.ceil(edge.km / SPHERE_STEP_KM / (nodes.length - 1))) : 1;
  const points = [[nodes[0].lon, nodes[0].lat]];
  for (let i = 1; i < nodes.length; i++) {
    for (let step = 1; step <= steps; step++) {
      const { lon, lat } = pointBetween(nodes[i - 1], nodes[i], step / steps, sphere);
      points.push([lon, lat]);
    }
  }
  return points;
}

// 経度180度の線をまたいでも、値が飛ばないようにする
function unwrapLongitudes(points) {
  for (let i = 1; i < points.length; i++) {
    while (points[i][0] - points[i - 1][0] > 180) points[i][0] -= 360;
    while (points[i][0] - points[i - 1][0] < -180) points[i][0] += 360;
  }
  return points;
}

// ---------- 模様 ----------
const createLineMaterials = () => ({
  rail: new THREE.MeshLambertMaterial({ map: repeating(railTexture()), side: THREE.DoubleSide }),
  ship: overlayMaterial({ map: repeating(dashTexture('#ffffff')), opacity: 0.8 }),
  air: overlayMaterial({ map: repeating(dashTexture('#ffd54a')), opacity: 0.95 }),
});
function repeating(texture) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
// 枕木とレール
const railTexture = () =>
  createCanvasTexture(64, 64, (context) => {
    context.fillStyle = '#f7ead0';
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = '#9b6b43';
    context.fillRect(6, 10, 52, 13);
    context.fillRect(6, 42, 52, 13);
    context.fillStyle = '#6c7a8c';
    context.fillRect(14, 0, 8, 64);
    context.fillRect(42, 0, 8, 64);
  });
const dashTexture = (color) =>
  createCanvasTexture(32, 64, (context) => {
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(9, 8, 14, 34, 7);
    context.fill();
  });
