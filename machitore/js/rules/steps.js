// 線路の上にマスをいくつ、どこに置くか。
// 長さは「駒1つ分が1」の単位で、3D の地図の上で駒やマスが重ならないかを見るために使う。
import { distKm } from './geo.js';

// 駅のとなりのマスは、駅前の広場の分だけ離す
const STATION_GAP = 2.45;
const TILE_GAP = 1.74;

// 地図の上での2点の間の長さ。日本は緯度と経度の1度あたり、世界は km から換算する
export const mapLength = (a, b, sphere) =>
  sphere ? distKm(a, b) / 63.71 : Math.hypot((b.lon - a.lon) * 8.99, (b.lat - a.lat) * 11.1);

// 重ならずに置ける歩数。wanted をこえない
function fitSteps(length, wanted) {
  if (length < STATION_GAP * 2) return 1;
  const most = 2 + Math.floor((length - STATION_GAP * 2) / TILE_GAP + 1e-6);
  return Math.max(1, Math.min(wanted, most));
}

// 駅から駅までの歩数と、k 歩目の位置（0〜1）を返す関数を作る。
// km は本当の距離、length は地図の上の長さ、minSteps は最低の歩数。
// far が 'near' のときは、前の保存データとマスの番号を合わせるため、重なりを調べずに等分する
export function layOutSteps({ km, length, spacing, far, minSteps = 1 }) {
  const wanted = Math.max(spacing.min, minSteps, Math.min(spacing.max, Math.round(km / spacing.perKm)));
  if (far === 'near') return { steps: wanted, positionOf: (k) => k / wanted };
  const steps = Math.max(minSteps, fitSteps(length, wanted));
  const isEven = steps < 3 || length / steps >= STATION_GAP;
  const positionOf = (k) => {
    if (isEven) return k / steps;
    return (STATION_GAP + ((length - STATION_GAP * 2) * (k - 1)) / (steps - 2)) / length;
  };
  return { steps, positionOf };
}

// 線路が通るマスを、となりどうしで行き来できるようにつなぐ
export function connectPath(nodes, edge) {
  const { path } = edge;
  for (let k = 0; k + 1 < path.length; k++) {
    nodes[path[k]].to.push({ n: path[k + 1], e: edge.i });
    nodes[path[k + 1]].to.push({ n: path[k], e: edge.i });
  }
}
