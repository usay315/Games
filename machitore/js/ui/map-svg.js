// 地図の SVG と、その元になる県・国の形のデータ
// 形は data/geo-*.json の areas。県・国の番号ごとに、[経度, 緯度] を並べた輪郭（ring）を持つ多角形（polygon）の配列が入る

// 読みこむ JSON にもこのファイルと同じ ?v= を付け、版が混ざらないようにする
const VERSION_QUERY = new URL(import.meta.url).search;
const loadedShapes = {};
export function loadMapShape(mapId) {
  loadedShapes[mapId] ||= fetch(new URL(`../../data/geo-${mapId}.json${VERSION_QUERY}`, import.meta.url)).then(
    (response) => response.json(),
  );
  return loadedShapes[mapId];
}

// ---------- 座標 ----------
// 日本の緯度では、経度1度の幅が緯度1度より短い
const JAPAN_LON_SCALE = 0.81;
const lonScale = (isWorld) => (isWorld ? 1 : JAPAN_LON_SCALE);

// 世界地図は、学校の地図のように太平洋を中央に置く。西経30度より西は360度ずらして東の端につなげる
const WORLD_WEST_EDGE = -30;
const eastward = (lon, isWorld) => (isWorld && lon < WORLD_WEST_EDGE ? lon + 360 : lon);
// 1つの輪郭が両端に分かれないように、経度の平均を見て輪郭ごと動かす
function ringOffset(ring, isWorld) {
  const meanLon = ring.reduce((sum, [lon]) => sum + lon, 0) / ring.length;
  return isWorld && meanLon < WORLD_WEST_EDGE ? 360 : 0;
}

const ringPath = (ring, offset, scale) =>
  `M${ring.map(([lon, lat]) => `${((lon + offset) * scale).toFixed(2)} ${(-lat).toFixed(2)}`).join('L')}Z`;

const outerRing = (polygon) => polygon[0];
const lonsOf = (ring) => ring.map(([lon]) => lon);
const latsOf = (ring) => ring.map(([, lat]) => lat);
function boxOf(points) {
  const lons = lonsOf(points);
  const lats = latsOf(points);
  return { west: Math.min(...lons), south: Math.min(...lats), east: Math.max(...lons), north: Math.max(...lats) };
}

// ---------- 地図全体 ----------
// 塗りわけられる地図の部品を返す。使う側が svg で包む
//   full：地図全体の viewBox、path：県・国ごとの path（data-a が id）、
//   dots：小さすぎて形が見えない国の丸、k：経度に掛けた値
export function mapPaths(mapData, geo) {
  const isWorld = mapData.id === 'world';
  const scale = lonScale(isWorld);
  const full = isWorld ? [-26, -72, 356, 130] : [122.5 * scale, -46, 24 * scale, 22.4];
  const path = Object.entries(geo.areas).map(([geoId, polygons]) => {
    const area = mapData.areas.find((a) => String(a.geo) === geoId);
    const outline = polygons.map(outerRing).map((ring) => ringPath(ring, ringOffset(ring, isWorld), scale));
    return `<path ${area ? `data-a="${area.id}"` : ''} d="${outline.join('')}"/>`;
  });
  return { full, path: path.join(''), dots: isWorld ? tinyAreaDots(mapData, geo, scale) : '', k: scale };
}

// いちばん大きい島でも縦横がこの度数以下の国は、丸で表す
const TINY_AREA_DEGREES = 1.6;
function isTiny(polygons = []) {
  const sizes = polygons.map(outerRing).map((ring) => {
    const { west, south, east, north } = boxOf(ring);
    return Math.max(east - west, north - south);
  });
  return !(Math.max(...sizes) > TINY_AREA_DEGREES);
}

function tinyAreaDots(mapData, geo, scale) {
  return mapData.areas
    .filter((area) => isTiny(geo.areas[area.geo]))
    .map((area) => {
      const town = mapData.towns.find((t) => t.area === area.id);
      if (!town) return '';
      const x = eastward(town.lon, true) * scale;
      return `<circle data-a="${area.id}" cx="${x.toFixed(2)}" cy="${(-town.lat).toFixed(2)}" r="2.2"/>`;
    })
    .join('');
}

// ---------- 県・国の形を当てるクイズ ----------
const SHAPE_SIZE = 200; // 長いほうの辺の長さ
const MIN_ISLAND_RATIO = 0.004; // いちばん大きい陸地に対する面積。これより小さい島は描かない

// 遠くの島まで入れると本体が小さくなるので、離れた島は描かない。値は、本体の大きさの何倍まで離れてよいか
// 世界では、本土から遠い領土が形に混ざらないように、日本より近くで切る
const farIslandLimit = (isWorld) => (isWorld ? 0.5 : 1.1);

export function shapeSVG(polygons, isWorld) {
  const islands = polygons.map(outerRing).map((ring) => {
    const box = boxOf(ring);
    return { ring, box, size: (box.east - box.west) * (box.north - box.south) };
  });
  const largest = Math.max(...islands.map((island) => island.size));
  const main = islands.find((island) => island.size === largest).box;
  const mainSpan = Math.max(main.east - main.west, main.north - main.south);
  const isFar = ({ west, south, east, north }) => {
    const gap = Math.max(0, west - main.east, main.west - east, south - main.north, main.south - north);
    return gap > mainSpan * farIslandLimit(isWorld);
  };
  const shown = islands.filter(({ box, size }) => size > largest * MIN_ISLAND_RATIO && !isFar(box));

  const { west, south, east, north } = boxOf(shown.flatMap(({ ring }) => ring));
  const lonRatio = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const width = (east - west) * lonRatio;
  const height = north - south;
  const scale = SHAPE_SIZE / Math.max(width, height);
  const toPoint = ([lon, lat]) =>
    `${((lon - west) * lonRatio * scale).toFixed(1)} ${((north - lat) * scale).toFixed(1)}`;
  const outline = shown.map(({ ring }) => `M${ring.map(toPoint).join('L')}Z`).join('');
  return [
    `<svg class="shape" viewBox="-6 -6 ${width * scale + 12} ${height * scale + 12}" role="img" aria-label="もんだいの 形">`,
    `<path d="${outline}" fill="#5cc46b" stroke="#14213a" stroke-width="3" stroke-linejoin="round"/></svg>`,
  ].join('');
}

// ---------- ピンの場所を当てるクイズ ----------
const PIN_LETTERS = ['①', '②', '③', '④'];
const PIN_COLOR = '#ff4d5a';
const WORLD_VIEW = { x: -26, y: -76, width: 356, height: 134 };

// 日本では、ピンが全部入る3:2の範囲に寄る
function japanView(points) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const spanX = Math.max(9, (Math.max(...xs) - Math.min(...xs)) * 1.5);
  const spanY = Math.max(6.4, (Math.max(...ys) - Math.min(...ys)) * 1.4);
  const width = Math.max(spanX, spanY * 1.5);
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const x = centerX - width / 2;
  const y = centerY - width / 3;
  // 引き算の誤差まで含めて、右端・下端との差を幅と高さにする
  return { x, y, width: centerX + width / 2 - x, height: centerY + width / 3 - y };
}

// unit は地図の幅の100分の1。寄り方が変わっても、ピンの見た目の大きさを同じにする
function pinSVG([x, y], number, unit) {
  const headY = y - unit * 4.4;
  return [
    `<g><circle cx="${x}" cy="${y}" r="${unit * 0.8}" fill="${PIN_COLOR}" stroke="#fff" stroke-width="${unit * 0.3}"/>`,
    `<path d="M${x} ${y}l${-unit * 1.6} ${-unit * 3}h${unit * 3.2}Z" fill="${PIN_COLOR}"/>`,
    `<circle cx="${x}" cy="${headY}" r="${unit * 2.7}" fill="${PIN_COLOR}" stroke="#fff" stroke-width="${unit * 0.35}"/>`,
    `<text x="${x}" y="${y - unit * 3.2}" font-size="${unit * 3.6}" text-anchor="middle" fill="#fff">${number}</text></g>`,
  ].join('');
}

// 南極大陸は地図の端から端まで続くので、右側にも同じものを描いて切れ目をなくす
const isAntarctica = (ring) => ring.some(([, lat]) => lat < -78);

export function quizMapSVG(geo, pins, isWorld) {
  const scale = lonScale(isWorld);
  const points = pins.map((town) => [eastward(town.lon, isWorld) * scale, -town.lat]);
  const view = isWorld ? WORLD_VIEW : japanView(points);
  const land = Object.values(geo.areas)
    .flat()
    .map(outerRing)
    .flatMap((ring) => {
      const paths = [ringPath(ring, ringOffset(ring, isWorld), scale)];
      if (isWorld && isAntarctica(ring)) paths.push(ringPath(ring, 360, scale));
      return paths;
    });
  const unit = view.width / 100;
  const frame = `${view.x} ${view.y} ${view.width} ${view.height}`;
  const legend = PIN_LETTERS.slice(0, pins.length).map((letter, i) => `${letter}＝${i + 1}ばんの ピン`);
  return [
    `<svg class="miniMap" viewBox="${frame}" role="img" aria-label="地図">`,
    `<rect x="${view.x}" y="${view.y}" width="${view.width}" height="${view.height}" fill="#aee3f7"/>`,
    `<path d="${land.join('')}" fill="#8fd07a" stroke="#fff" stroke-width="${unit * 0.22}"/>`,
    ...points.map((point, i) => pinSVG(point, i + 1, unit)),
    `</svg><p class="mapNo">${legend.join('　')}</p>`,
  ].join('');
}
