// 地図の 形を 作る：Natural Earth（パブリックドメイン）→ machitore/data/geo-japan.json・geo-world.json
//   node tools/machitore/build-geo.mjs
// ・元データは assets/_raw/geo/（git に 入れない）。なければ GitHub の 公開リポジトリ（nvkelso/natural-earth-vector）から 取る
// ・となりの 県（国）と すきまが できないように、つながりを 保ったまま 点を へらす（topojson）
// ・日本の 見かた（adm0 の _jpn 版）を 使う。北方領土は 日本の 教科書と 同じく 北海道に 入れる
// ・出力：{ areas: { 番号: [ 多角形[ 輪[ [経度,緯度], … ] ] ] }, coast: [線], border: [線], lakes: [輪], around: [輪] }  座標は 0.01度（約1km）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { topology } from 'topojson-server';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { feature, mesh } from 'topojson-client';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RAW = path.join(ROOT, 'assets/_raw/geo');
const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
async function load(name) {
  const f = path.join(RAW, name);
  if (!fs.existsSync(f)) {
    fs.mkdirSync(RAW, { recursive: true });
    const r = await fetch(`${BASE}/${name}`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
const polysOf = (g) =>
  !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
const linesOf = (g) =>
  !g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
// 面積（km²）の めやす
function km2(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    s += x1 * y2 - x2 * y1;
  }
  const lat = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  return Math.abs(s / 2) * 111 * 111 * Math.cos((lat * Math.PI) / 180);
}
const r2 = (v) => Math.round(v * 100) / 100;
const clean = (ring) => {
  const o = [];
  for (const p of ring) {
    const q = [r2(p[0]), r2(p[1])];
    const l = o.at(-1);
    if (!l || l[0] !== q[0] || l[1] !== q[1]) o.push(q);
  }
  return o;
};
const inBox = (ring, [a, b, c, d]) => ring.some(([x, y]) => x > a && x < c && y > b && y < d);

function build(fc, { keep, minKm2, lakes = [], around = [] }) {
  const topo = topology({ a: fc }, 1e5);
  const pre = presimplify(topo);
  const s = simplify(pre, quantile(pre, keep));
  const areas = {};
  for (const f of feature(s, s.objects.a).features) {
    const list = polysOf(f.geometry)
      .filter((p) => p[0].length >= 4 && km2(p[0]) >= minKm2(f.properties.id, p[0]))
      .map((p) => p.map(clean).filter((r) => r.length >= 4));
    if (list.filter((p) => p.length).length) areas[f.properties.id] = list.filter((p) => p.length);
  }
  const used = new Set(); // 消した 小さな 島の 海岸線は 書かない
  for (const ps of Object.values(areas)) for (const p of ps) for (const r of p) for (const q of r) used.add(q.join());
  const lines = (g) =>
    linesOf(g)
      .map(clean)
      .filter((l) => l.length > 1 && l.every((q) => used.has(q.join())));
  const coast = lines(mesh(s, s.objects.a, (a, b) => a === b));
  const border = lines(mesh(s, s.objects.a, (a, b) => a !== b));
  return { areas, coast, border, lakes: lakes.map(clean), around: around.map(clean).filter((r) => r.length >= 4) };
}
const count = (o) => Object.values(o.areas).flat(2).length;
function save(name, o) {
  const f = path.join(ROOT, 'machitore/data', name);
  fs.writeFileSync(f, JSON.stringify(o));
  console.log(
    `${name}: ${Object.keys(o.areas).length}こ・点 ${Object.values(o.areas)
      .flat(2)
      .reduce(
        (n, r) => n + r.length,
        0,
      )}・海岸 ${o.coast.length}本・境 ${o.border.length}本・${Math.round(fs.statSync(f).size / 1024)}KB`,
  );
}

const [adm1, adm0, lakes10, lakes50] = await Promise.all(
  [
    'ne_10m_admin_1_states_provinces.geojson',
    'ne_10m_admin_0_countries_jpn.geojson',
    'ne_10m_lakes.geojson',
    'ne_50m_lakes.geojson',
  ].map(load),
);

// ---- 日本 ----
{
  const jpn = adm0.features.find((f) => f.properties.ADM0_A3 === 'JPN');
  const north = polysOf(jpn.geometry).filter((p) => p[0].every(([x, y]) => x > 145.25 && y > 43.25)); // 北方領土
  const fs1 = adm1.features
    .filter((f) => f.properties.adm0_a3 === 'JPN')
    .map((f) => {
      const id = +f.properties.iso_3166_2.slice(3);
      let polys = polysOf(f.geometry);
      if (id === 1) {
        polys = polys.concat(
          north.filter(
            (n) =>
              !polys.some((p) =>
                p[0].some((q) => Math.abs(q[0] - n[0][0][0]) < 0.05 && Math.abs(q[1] - n[0][0][1]) < 0.05),
              ),
          ),
        );
      }
      if (id === 13) polys = polys.filter((p) => p[0].every((q) => q[1] > 32.9)); // 小笠原は 地図の 外（遠すぎるため）
      return { type: 'Feature', properties: { id }, geometry: { type: 'MultiPolygon', coordinates: polys } };
    });
  const lakes = lakes10.features
    .flatMap((f) => polysOf(f.geometry))
    .map((p) => p[0])
    .filter((r) => inBox(r, [129, 31, 146, 45.6]) && r.every((q) => q[0] > 129 && q[0] < 146) && km2(r) > 60);
  // まわりの 国（うすい 色の 陸。名前は 出さない）
  const box = [116, 20, 158, 54];
  const around = simplifyRings(
    adm0.features
      .filter((f) => ['KOR', 'PRK', 'CHN', 'RUS', 'TWN'].includes(f.properties.ADM0_A3))
      .flatMap((f) => polysOf(f.geometry))
      .map((p) => p[0])
      .filter((r) => inBox(r, box) && km2(r) > 900),
    0.012,
    box,
  );
  save(
    'geo-japan.json',
    build(
      { type: 'FeatureCollection', features: fs1 },
      { keep: 0.62, minKm2: (id) => (id === 47 ? 60 : id === 42 || id === 46 ? 70 : 90), lakes, around },
    ),
  );
}

// 広い 陸を 四角で 切って あらくする（まわりの 国・背景用）
function simplifyRings(rings, keep, [x0, y0, x1, y1]) {
  const cut = (ring, inside, cross) => {
    const o = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const ia = inside(a);
      const ib = inside(b);
      if (ia) o.push(a);
      if (ia !== ib) o.push(cross(a, b));
    }
    return o;
  };
  const at = (a, b, k, v) => {
    const t = (v - a[k]) / (b[k] - a[k]);
    return k ? [a[0] + (b[0] - a[0]) * t, v] : [v, a[1] + (b[1] - a[1]) * t];
  };
  let rs = rings.map((r) => r.slice(0, -1));
  for (const [ins, k, v] of [
    [(p) => p[0] >= x0, 0, x0],
    [(p) => p[0] <= x1, 0, x1],
    [(p) => p[1] >= y0, 1, y0],
    [(p) => p[1] <= y1, 1, y1],
  ]) {
    rs = rs.map((r) => cut(r, ins, (a, b) => at(a, b, k, v))).filter((r) => r.length > 2);
  }
  const fc = {
    type: 'FeatureCollection',
    features: rs.map((r) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [[...r, r[0]]] },
    })),
  };
  const pre = presimplify(topology({ a: fc }, 1e5));
  const s = simplify(pre, quantile(pre, keep * 4));
  return feature(s, s.objects.a)
    .features.flatMap((f) => polysOf(f.geometry))
    .map((p) => p[0])
    .filter((r) => r.length > 4);
}

// ---- 世界 ----
{
  const small = new Set([702, 462, 480, 690, 242, 882, 548]); // 小さな 島の 国は 消さない
  const fs2 = adm0.features
    .map((f) => {
      const p = f.properties;
      let id = +p.ISO_N3 > 0 ? +p.ISO_N3 : +p.ISO_N3_EH > 0 ? +p.ISO_N3_EH : 0;
      if (!id) id = 1000 + adm0.features.indexOf(f); // 番号の ない 所
      return { type: 'Feature', properties: { id }, geometry: f.geometry };
    })
    .filter((f) => f.geometry);
  // 同じ 番号は 1つに まとめる
  const by = new Map();
  for (const f of fs2) {
    const o = by.get(f.properties.id);
    if (o) o.geometry.coordinates.push(...polysOf(f.geometry));
    else {
      by.set(f.properties.id, {
        type: 'Feature',
        properties: f.properties,
        geometry: { type: 'MultiPolygon', coordinates: [...polysOf(f.geometry)] },
      });
    }
  }
  const lakes = lakes50.features
    .flatMap((f) => polysOf(f.geometry))
    .map((p) => p[0])
    .filter((r) => km2(r) > 9000);
  const slim = lakes.map((r) => r.filter((_, i) => i % 3 === 0 || i === r.length - 1));
  save(
    'geo-world.json',
    build(
      { type: 'FeatureCollection', features: [...by.values()] },
      { keep: 0.022, minKm2: (id) => (small.has(id) ? 150 : 2500), lakes: slim },
    ),
  );
}
