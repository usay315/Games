// 緯度と経度の計算。距離と、2点の間の位置
const RADIAN = Math.PI / 180;
const EARTH_DIAMETER_KM = 12742;

// 2点の間の距離（km）。地球の表面に沿って測る
export function distKm(a, b) {
  const s =
    Math.sin(((b.lat - a.lat) * RADIAN) / 2) ** 2 +
    Math.cos(a.lat * RADIAN) * Math.cos(b.lat * RADIAN) * Math.sin(((b.lon - a.lon) * RADIAN) / 2) ** 2;
  return EARTH_DIAMETER_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

// 中心から見た、地球の表面の点の向き（長さ1）
const directionOf = (point) => [
  Math.cos(point.lat * RADIAN) * Math.cos(point.lon * RADIAN),
  Math.cos(point.lat * RADIAN) * Math.sin(point.lon * RADIAN),
  Math.sin(point.lat * RADIAN),
];

// a から b へ ratio（0〜1）だけ進んだ位置。sphere が true（世界）なら地球の丸みに沿い、false（日本）なら緯度と経度をまっすぐ結ぶ
export function pointBetween(a, b, ratio, sphere) {
  if (!sphere) return { lon: a.lon + (b.lon - a.lon) * ratio, lat: a.lat + (b.lat - a.lat) * ratio };
  const from = directionOf(a);
  const to = directionOf(b);
  const angle = Math.acos(Math.max(-1, Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2])));
  if (angle < 1e-6) return { lon: a.lon, lat: a.lat };
  const fromWeight = Math.sin((1 - ratio) * angle) / Math.sin(angle);
  const toWeight = Math.sin(ratio * angle) / Math.sin(angle);
  const [x, y, z] = from.map((value, i) => value * fromWeight + to[i] * toWeight);
  return { lon: Math.atan2(y, x) / RADIAN, lat: Math.asin(Math.max(-1, Math.min(1, z))) / RADIAN };
}
