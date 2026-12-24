// 地図の形（多角形）の計算。座標は経度・緯度（度）
import * as THREE from 'three';

const { DEG2RAD } = THREE.MathUtils;
// 三角形の数がこれをこえたら、辺が長くても分けるのをやめる
const MAX_TRIANGLES = 60000;

// 多角形を三角形に分ける。polygon は輪の配列で、最初が外側、残りが穴。
// 返り値は、点の配列 pts と、点の番号3つずつの配列 tris。
// maxDegrees をこえる長い辺は半分に分け、球の表面に沿わせる。0 なら分けない
export function triangulate(polygon, maxDegrees) {
  const outer = ringToPoints(polygon[0]);
  const holes = polygon.slice(1).map(ringToPoints);
  if (outer.length < 3) return { pts: [], tris: [] };
  if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse();
  holes.forEach((hole) => {
    if (!THREE.ShapeUtils.isClockWise(hole)) hole.reverse();
  });
  const pts = [...outer, ...holes.flat()].map((point) => [point.x, point.y]);
  const triangles = THREE.ShapeUtils.triangulateShape(outer, holes);
  return { pts, tris: maxDegrees ? splitLongEdges(pts, triangles, maxDegrees) : triangles };
}

// 輪の最後の点は最初の点と同じなので、除く
const ringToPoints = (ring) => ring.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y));

// 長い辺の真ん中に点を足して三角形を分ける。足した点は pts の後ろに入る
function splitLongEdges(pts, triangles, maxDegrees) {
  const midpoints = new Map();
  const edgeLength = (a, b) => {
    // 経度1度の長さは、緯度が高いほど短くなる
    const lonScale = Math.cos(((pts[a][1] + pts[b][1]) / 2) * DEG2RAD);
    return Math.hypot((pts[a][0] - pts[b][0]) * Math.max(0.25, lonScale), pts[a][1] - pts[b][1]);
  };
  // となりの三角形と同じ点を使うために、辺ごとに1つだけ作る。別々に作ると、すきまができる
  const midpointOf = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (!midpoints.has(key)) {
      midpoints.set(key, pts.length);
      pts.push([(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2]);
    }
    return midpoints.get(key);
  };

  const result = [];
  const stack = [...triangles];
  while (stack.length) {
    const [a, b, c] = stack.pop();
    const ab = edgeLength(a, b);
    const bc = edgeLength(b, c);
    const longest = Math.max(ab, bc, edgeLength(c, a));
    if (longest <= maxDegrees || result.length > MAX_TRIANGLES) {
      result.push([a, b, c]);
    } else if (longest === ab) {
      const middle = midpointOf(a, b);
      stack.push([a, middle, c], [middle, b, c]);
    } else if (longest === bc) {
      const middle = midpointOf(b, c);
      stack.push([a, b, middle], [a, middle, c]);
    } else {
      const middle = midpointOf(c, a);
      stack.push([a, b, middle], [middle, b, c]);
    }
  }
  return result;
}

// 点(x, y)が輪の中にあるか
export function isInsideRing(x, y, ring) {
  let isInside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) isInside = !isInside;
  }
  return isInside;
}
