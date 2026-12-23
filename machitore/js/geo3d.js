// 経度・緯度 → 3D の 場所。日本は 平らな 地図・世界は 地球（球）。ほかの ファイルは、どちらでも 同じように 書ける
//   frame(lon, lat, h) → { p: 場所, up: 上の 向き, north: 北の 向き, east: 東の 向き }
import * as THREE from 'three';

const R = Math.PI / 180;
export function createGeo(id) {
  const sphere = id === 'world';
  if (sphere) {
    const RAD = 62;
    const up = (lon, lat, o = new THREE.Vector3()) =>
      o.set(Math.cos(lat * R) * Math.sin(lon * R), Math.sin(lat * R), Math.cos(lat * R) * Math.cos(lon * R));
    return {
      id,
      sphere,
      RAD,
      scale: 0.62,
      home: { lon: 138, lat: 24 }, // scale：駒・お店の 大きさ
      up,
      pos: (lon, lat, h = 0, o = new THREE.Vector3()) => up(lon, lat, o).multiplyScalar(RAD + h),
      frame(lon, lat, h = 0) {
        const u = up(lon, lat);
        const east = new THREE.Vector3(Math.cos(lon * R), 0, -Math.sin(lon * R));
        const north = new THREE.Vector3().crossVectors(u, east);
        return { p: u.clone().multiplyScalar(RAD + h), up: u, north, east };
      },
      toLL(p) {
        const n = p.clone().normalize();
        return { lon: Math.atan2(n.x, n.z) / R, lat: Math.asin(n.y) / R };
      },
      view: { near: 24, far: 118, start: 40, all: 150, pitch: 56 },
    };
  }
  const K = 11.1;
  const kx = K * 0.81;
  const LON = 137.6;
  const LAT = 37;
  const Y = new THREE.Vector3(0, 1, 0);
  const N = new THREE.Vector3(0, 0, -1);
  const E = new THREE.Vector3(1, 0, 0);
  return {
    id,
    sphere,
    RAD: 0,
    scale: 1,
    home: { lon: 138, lat: 37 },
    up: (lon, lat, o = new THREE.Vector3()) => o.copy(Y),
    pos: (lon, lat, h = 0, o = new THREE.Vector3()) => o.set((lon - LON) * kx, h, -(lat - LAT) * K),
    frame: (lon, lat, h = 0) => ({
      p: new THREE.Vector3((lon - LON) * kx, h, -(lat - LAT) * K),
      up: Y.clone(),
      north: N.clone(),
      east: E.clone(),
    }),
    toLL: (p) => ({ lon: p.x / kx + LON, lat: -p.z / K + LAT }),
    view: { near: 22, far: 170, start: 38, all: 210, pitch: 50 },
  };
}
// 場所と 向き（dir：進む 向き）から 行列を 作る（z ＝ 前・y ＝ 上）
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
export function lookMat(p, up, dir, s = 1, m = new THREE.Matrix4()) {
  _z.copy(dir).addScaledVector(up, -dir.dot(up));
  if (_z.lengthSq() < 1e-8) _z.set(up.y, up.z, up.x);
  _z.normalize();
  _x.crossVectors(up, _z);
  const t = typeof s === 'number' ? [s, s, s] : s;
  return m.set(
    _x.x * t[0],
    up.x * t[1],
    _z.x * t[2],
    p.x,
    _x.y * t[0],
    up.y * t[1],
    _z.y * t[2],
    p.y,
    _x.z * t[0],
    up.z * t[1],
    _z.z * t[2],
    p.z,
    0,
    0,
    0,
    1,
  );
}

// 多角形（輪の 組・経度緯度）→ 三角形。長い 辺は 半分に わる（球に そわせる。辺ごとに 決めるので すきまが できない）
export function triangulate(poly, maxDeg) {
  const V = (r) => r.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y));
  const outer = V(poly[0]);
  const holes = poly.slice(1).map(V);
  if (outer.length < 3) return { pts: [], tris: [] };
  if (THREE.ShapeUtils.isClockWise(outer)) outer.reverse();
  holes.forEach((h) => {
    if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
  });
  const pts = [...outer, ...holes.flat()].map((v) => [v.x, v.y]);
  const base = THREE.ShapeUtils.triangulateShape(outer, holes);
  if (!maxDeg) return { pts, tris: base };
  const mid = new Map();
  const tris = [];
  const q = [...base];
  const len = (a, b) => {
    const c = Math.cos(((pts[a][1] + pts[b][1]) / 2) * R);
    return Math.hypot((pts[a][0] - pts[b][0]) * Math.max(0.25, c), pts[a][1] - pts[b][1]);
  };
  const half = (a, b) => {
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    if (!mid.has(k)) {
      mid.set(k, pts.length);
      pts.push([(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2]);
    }
    return mid.get(k);
  };
  while (q.length) {
    const [a, b, c] = q.pop();
    const l = [len(a, b), len(b, c), len(c, a)];
    const m = Math.max(...l);
    if (m <= maxDeg || tris.length > 60000) {
      tris.push([a, b, c]);
      continue;
    }
    if (m === l[0]) {
      const h = half(a, b);
      q.push([a, h, c], [h, b, c]);
    } else if (m === l[1]) {
      const h = half(b, c);
      q.push([a, b, h], [a, h, c]);
    } else {
      const h = half(c, a);
      q.push([a, b, h], [h, b, c]);
    }
  }
  return { pts, tris };
}
// 点が 輪の 中に あるか
export function inside(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
