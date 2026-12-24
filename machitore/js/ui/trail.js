// 通った道の見せ方：地図に引く線と、距離の言いかえ。記録そのもの（trail と km）は trip.js が付ける

const EARTH_AROUND_KM = 40000;
const TOKYO_OSAKA_KM = 400;

// 距離を、子どもが想像しやすい長さで言いかえる。短ければ空文字
export function kmText(km) {
  if (km >= EARTH_AROUND_KM) return `{地球|ちきゅう} ${(km / EARTH_AROUND_KM).toFixed(1)}しゅう分`;
  if (km >= TOKYO_OSAKA_KM * 2) return `東京と {大阪|おおさか}の 間を ${Math.floor(km / TOKYO_OSAKA_KM)}回分`;
  return '';
}

const svgLine = (from, to) => `M${from[0].toFixed(2)} ${from[1].toFixed(2)}L${to[0].toFixed(2)} ${to[1].toFixed(2)}`;

// 線の始まりと終わりの組。地図の端を越える線は、両端に分ける。wrap は地図の幅で、0 なら分けない
function splitAtMapEdge(from, to, wrap) {
  const dx = to[0] - from[0];
  if (!wrap || Math.abs(dx) <= wrap / 2) return [[from, to]];
  const shift = dx > 0 ? wrap : -wrap;
  return [
    [from, [to[0] - shift, to[1]]],
    [[from[0] + shift, from[1]], to],
  ];
}

// 通ったまちの順 trail から、地図に重ねる SVG の線（path の d）を作る。land は線路、air は飛んだ道。
// toXY はまちを地図の座標に直す関数、offset は座標に足すずれ（プレイヤーの線が重ならないようにする）、
// isAirRoute は、~ の印がない2つのまちの間も、飛んだ道として扱うかを返す関数。~ は、飛んで着いたまちに trip.js が付ける
export function trailLines(trail, towns, toXY, wrap = 0, offset = 0, isAirRoute = () => false) {
  const lines = { land: new Set(), air: new Set() }; // 同じ道を何度通っても、線は1本にする
  let previous = null;
  let previousTown = '';
  for (const entry of trail) {
    const hasAirMark = entry.startsWith('~');
    const id = hasAirMark ? entry.slice(1) : entry;
    const isAir = hasAirMark || isAirRoute(previousTown, id);
    const town = towns[id];
    if (!town) continue;
    previousTown = id;
    const point = toXY(town).map((value) => value + offset);
    if (previous && (previous[0] !== point[0] || previous[1] !== point[1])) {
      for (const [from, to] of splitAtMapEdge(previous, point, wrap)) {
        lines[isAir ? 'air' : 'land'].add(svgLine(from, to));
      }
    }
    previous = point;
  }
  return { land: [...lines.land].join(''), air: [...lines.air].join('') };
}
