// 平らな地図の上の位置と範囲。mapPaths の SVG に印や文字を重ねるときに使う
// 使う所は、ずかんの白地図、旅のしおり、白地図の紙、じぶんの えき

// 世界地図は太平洋を真ん中に置く。西経30度より西は、東の端の続きにかく
export const mapLongitude = (map, longitude) => (map === 'world' && longitude < -30 ? longitude + 360 : longitude);

// まちの緯度と経度を、SVG の x と y にする関数を作る。scaleX は mapPaths が返す k（経度1度の幅）
export const createPlotter = (map, scaleX) => (place) => [mapLongitude(map, place.lon) * scaleX, -place.lat];

// 点を全部ふくむ範囲。viewBox と同じ [左, 上, 幅, 高さ]
export function boundsOf(points, margin) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs) - margin;
  const top = Math.min(...ys) - margin;
  return [left, top, Math.max(...xs) - left + margin, Math.max(...ys) - top + margin];
}

// 地方を大きく映すときに、範囲の計算に入れるまちか
// ロシアの東のまちを入れると、ヨーロッパのほかの国が小さくなりすぎる
export const isInRegionView = (town) => !(town.area === 'russia' && town.lon > 60);
