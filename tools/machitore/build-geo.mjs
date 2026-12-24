// 地図の形のデータ（machitore/data/geo-japan.json と geo-world.json）を作る
//
// 使い方：node tools/machitore/build-geo.mjs（引数なし。先に tools/machitore で npm ci をしておく）
//
// 元のデータは Natural Earth（パブリックドメイン）。assets/_raw/geo/ になければ GitHub から取る。
// 国境は日本の立場の版（_jpn）を使い、北方領土は日本の教科書と同じく北海道に入れる。
// 隣の県や国とすき間ができないように、境界線を共有したまま点を減らす（TopoJSON）
//
// 出力の形。座標は [経度, 緯度] で、0.01度（約1km）単位に丸める
//   areas   { 番号: [多角形[輪[座標]]] }  番号は都道府県コードか ISO 3166-1 の国番号
//   coast   海岸線、border は県境・国境（折れ線の配列）
//   lakes   湖の輪郭（輪の配列）
//   around  日本のまわりの陸地の輪郭（輪の配列）。世界の地図では空
import fs from 'node:fs';
import path from 'node:path';
import { topology } from 'topojson-server';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { feature, mesh } from 'topojson-client';
import { GAME, ROOT } from './lib/files.mjs';

const RAW_DIR = path.join(ROOT, 'assets/_raw/geo');
const SOURCE_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';

const TOPOLOGY_QUANTIZATION = 1e5; // TopoJSON の座標の細かさ（1辺の分割数）
const KM_PER_DEGREE = 111;

// ---------- 日本の地図 ----------
const HOKKAIDO = 1;
const TOKYO = 13;
const NAGASAKI = 42;
const KAGOSHIMA = 46;
const OKINAWA = 47;
const JAPAN_KEPT_POINTS = 0.62; // 残す点の割合
const JAPAN_MIN_ISLAND_KM2 = { default: 90, [NAGASAKI]: 70, [KAGOSHIMA]: 70, [OKINAWA]: 60 };
const JAPAN_MIN_LAKE_KM2 = 60;
const NORTHERN_TERRITORIES = { west: 145.25, south: 43.25 };
const TOKYO_SOUTH_LIMIT = 32.9; // これより南の小笠原は、遠すぎて盤に入らないので除く
const JAPAN_BOX = [129, 31, 146, 45.6]; // [西, 南, 東, 北]

const NEIGHBOR_COUNTRIES = ['KOR', 'PRK', 'CHN', 'RUS', 'TWN'];
const NEIGHBOR_BOX = [116, 20, 158, 54];
const NEIGHBOR_KEPT_POINTS = 0.048;
const NEIGHBOR_MIN_KM2 = 900;

// ---------- 世界の地図 ----------
const WORLD_KEPT_POINTS = 0.022;
const WORLD_MIN_ISLAND_KM2 = 2500;
const WORLD_MIN_LAKE_KM2 = 9000;
// シンガポール、モルディブ、モーリシャス、セーシェル、フィジー、サモア、バヌアツ。小さな島の国なので、島を残す基準を下げる
const SMALL_ISLAND_COUNTRIES = new Set([702, 462, 480, 690, 242, 882, 548]);
const SMALL_ISLAND_MIN_KM2 = 150;
const FIRST_UNNUMBERED_COUNTRY = 1000; // 国番号のない地域に付ける番号の始まり
const WORLD_LAKE_STEP = 3; // 湖の輪郭は3点に1点だけ残す

async function loadGeoJSON(name) {
  const file = path.join(RAW_DIR, name);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(RAW_DIR, { recursive: true });
    const response = await fetch(`${SOURCE_URL}/${name}`);
    if (!response.ok) throw new Error(`${name} を取れない：${response.status}`);
    fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// ---------- 形の計算 ----------
function polygonsOf(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function linesOf(geometry) {
  if (geometry?.type === 'LineString') return [geometry.coordinates];
  if (geometry?.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

const outerRings = (features) => features.flatMap((item) => polygonsOf(item.geometry)).map(([outer]) => outer);

// 輪の面積の目安（km²）。緯度による幅の縮みは、平均の緯度で補正する
function areaKm2(ring) {
  let doubledArea = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    doubledArea += x1 * y2 - x2 * y1;
  }
  const latitude = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  return Math.abs(doubledArea / 2) * KM_PER_DEGREE * KM_PER_DEGREE * Math.cos((latitude * Math.PI) / 180);
}

const roundCoordinate = (value) => Math.round(value * 100) / 100;

// 座標を丸めて、続けて同じになった点を1つにまとめる
function roundPoints(points) {
  const rounded = [];
  for (const [lon, lat] of points) {
    const point = [roundCoordinate(lon), roundCoordinate(lat)];
    const last = rounded.at(-1);
    if (!last || last[0] !== point[0] || last[1] !== point[1]) rounded.push(point);
  }
  return rounded;
}

const touchesBox = (ring, [west, south, east, north]) =>
  ring.some(([lon, lat]) => lon > west && lon < east && lat > south && lat < north);

function simplifyFeatures(features, keptPoints) {
  const presimplified = presimplify(
    topology({ shapes: { type: 'FeatureCollection', features } }, TOPOLOGY_QUANTIZATION),
  );
  return simplify(presimplified, quantile(presimplified, keptPoints));
}

// 輪を、縦か横の1本の直線で切って、内側だけを残す。axis は 0 が経度、1 が緯度
function cutRing(ring, axis, limit, keepsGreater) {
  const isInside = (point) => (keepsGreater ? point[axis] >= limit : point[axis] <= limit);
  const crossing = (a, b) => {
    const ratio = (limit - a[axis]) / (b[axis] - a[axis]);
    return axis === 1 ? [a[0] + (b[0] - a[0]) * ratio, limit] : [limit, a[1] + (b[1] - a[1]) * ratio];
  };
  const result = [];
  ring.forEach((point, i) => {
    const next = ring[(i + 1) % ring.length];
    if (isInside(point)) result.push(point);
    if (isInside(point) !== isInside(next)) result.push(crossing(point, next));
  });
  return result;
}

// 背景用の広い陸地を、四角の範囲で切って点を減らす
function cropAndSimplify(rings, keptPoints, [west, south, east, north]) {
  let cropped = rings.map((ring) => ring.slice(0, -1)); // 最後の点は最初の点と同じなので外す
  for (const [axis, limit, keepsGreater] of [
    [0, west, true],
    [0, east, false],
    [1, south, true],
    [1, north, false],
  ]) {
    cropped = cropped.map((ring) => cutRing(ring, axis, limit, keepsGreater)).filter((ring) => ring.length > 2);
  }
  const simplified = simplifyFeatures(
    cropped.map((ring) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] },
    })),
    keptPoints,
  );
  return outerRings(feature(simplified, simplified.objects.shapes).features).filter((ring) => ring.length > 4);
}

// ---------- 組み立て ----------
// features の properties.id が、出力の areas の番号になる。minKm2(id) より小さい島は消す
function buildGeo(features, { keptPoints, minKm2, lakes = [], around = [] }) {
  const simplified = simplifyFeatures(features, keptPoints);
  const { shapes } = simplified.objects;
  const areas = {};
  for (const { geometry, properties } of feature(simplified, shapes).features) {
    const polygons = polygonsOf(geometry)
      .filter(([outer]) => outer.length >= 4 && areaKm2(outer) >= minKm2(properties.id))
      .map((rings) => rings.map(roundPoints).filter((ring) => ring.length >= 4))
      .filter((rings) => rings.length);
    if (polygons.length) areas[properties.id] = polygons;
  }
  // 消した島の海岸線が残らないように、areas に残った点だけを通る線を選ぶ
  const keptPointKeys = new Set(
    Object.values(areas)
      .flat(2)
      .flatMap((ring) => ring.map((point) => point.join())),
  );
  const keptLines = (geometry) =>
    linesOf(geometry)
      .map(roundPoints)
      .filter((line) => line.length > 1 && line.every((point) => keptPointKeys.has(point.join())));
  return {
    areas,
    coast: keptLines(mesh(simplified, shapes, (a, b) => a === b)),
    border: keptLines(mesh(simplified, shapes, (a, b) => a !== b)),
    lakes: lakes.map(roundPoints),
    around: around.map(roundPoints).filter((ring) => ring.length >= 4),
  };
}

function save(name, geo) {
  const file = path.join(GAME, 'data', name);
  fs.writeFileSync(file, JSON.stringify(geo));
  const pointCount = Object.values(geo.areas)
    .flat(2)
    .reduce((sum, ring) => sum + ring.length, 0);
  const sizeKB = Math.round(fs.statSync(file).size / 1024);
  console.log(
    `${name}: ${Object.keys(geo.areas).length}こ・点 ${pointCount}・海岸 ${geo.coast.length}本・境 ${geo.border.length}本・${sizeKB}KB`,
  );
}

// 都道府県のデータにない北方領土の島を、国のデータから北海道に足す
function addNorthernTerritories(hokkaidoPolygons, japanPolygons) {
  const isNorthern = ([outer]) =>
    outer.every(([lon, lat]) => lon > NORTHERN_TERRITORIES.west && lat > NORTHERN_TERRITORIES.south);
  const isAlreadyIncluded = ([outer]) =>
    hokkaidoPolygons.some(([ring]) =>
      ring.some(([lon, lat]) => Math.abs(lon - outer[0][0]) < 0.05 && Math.abs(lat - outer[0][1]) < 0.05),
    );
  return hokkaidoPolygons.concat(japanPolygons.filter((polygon) => isNorthern(polygon) && !isAlreadyIncluded(polygon)));
}

function buildJapan({ provinces, countries, detailedLakes }) {
  const japan = countries.features.find((country) => country.properties.ADM0_A3 === 'JPN');
  const prefectures = provinces.features
    .filter((province) => province.properties.adm0_a3 === 'JPN')
    .map((province) => {
      const id = Number(province.properties.iso_3166_2.slice(3)); // 例：JP-01 → 1
      let polygons = polygonsOf(province.geometry);
      if (id === HOKKAIDO) polygons = addNorthernTerritories(polygons, polygonsOf(japan.geometry));
      if (id === TOKYO) {
        polygons = polygons.filter(([outer]) => outer.every(([, lat]) => lat > TOKYO_SOUTH_LIMIT));
      }
      return { type: 'Feature', properties: { id }, geometry: { type: 'MultiPolygon', coordinates: polygons } };
    });
  const [west, , east] = JAPAN_BOX;
  const lakes = outerRings(detailedLakes.features).filter(
    (ring) =>
      touchesBox(ring, JAPAN_BOX) &&
      ring.every(([lon]) => lon > west && lon < east) &&
      areaKm2(ring) > JAPAN_MIN_LAKE_KM2,
  );
  const neighbors = countries.features.filter((country) => NEIGHBOR_COUNTRIES.includes(country.properties.ADM0_A3));
  const neighborRings = outerRings(neighbors).filter(
    (ring) => touchesBox(ring, NEIGHBOR_BOX) && areaKm2(ring) > NEIGHBOR_MIN_KM2,
  );
  return buildGeo(prefectures, {
    keptPoints: JAPAN_KEPT_POINTS,
    minKm2: (id) => JAPAN_MIN_ISLAND_KM2[id] ?? JAPAN_MIN_ISLAND_KM2.default,
    lakes,
    around: cropAndSimplify(neighborRings, NEIGHBOR_KEPT_POINTS, NEIGHBOR_BOX),
  });
}

// ISO 3166-1 の国番号。元のデータでは、番号がないと負の数になっている
function countryNumber({ properties }, index) {
  const number = [properties.ISO_N3, properties.ISO_N3_EH].map(Number).find((value) => value > 0);
  return number ?? FIRST_UNNUMBERED_COUNTRY + index;
}

function buildWorld({ countries, coarseLakes }) {
  // 1つの国が複数の項目に分かれていることがあるので、国番号ごとにまとめる
  const byNumber = new Map();
  countries.features.forEach((country, index) => {
    if (!country.geometry) return;
    const id = countryNumber(country, index);
    if (!byNumber.has(id)) {
      byNumber.set(id, {
        type: 'Feature',
        properties: { id },
        geometry: { type: 'MultiPolygon', coordinates: [] },
      });
    }
    byNumber.get(id).geometry.coordinates.push(...polygonsOf(country.geometry));
  });
  const lakes = outerRings(coarseLakes.features)
    .filter((ring) => areaKm2(ring) > WORLD_MIN_LAKE_KM2)
    .map((ring) => ring.filter((_, i) => i % WORLD_LAKE_STEP === 0 || i === ring.length - 1));
  return buildGeo([...byNumber.values()], {
    keptPoints: WORLD_KEPT_POINTS,
    minKm2: (id) => (SMALL_ISLAND_COUNTRIES.has(id) ? SMALL_ISLAND_MIN_KM2 : WORLD_MIN_ISLAND_KM2),
    lakes,
  });
}

const [provinces, countries, detailedLakes, coarseLakes] = await Promise.all(
  [
    'ne_10m_admin_1_states_provinces.geojson',
    'ne_10m_admin_0_countries_jpn.geojson',
    'ne_10m_lakes.geojson',
    'ne_50m_lakes.geojson',
  ].map(loadGeoJSON),
);
save('geo-japan.json', buildJapan({ provinces, countries, detailedLakes }));
save('geo-world.json', buildWorld({ countries, coarseLakes }));
