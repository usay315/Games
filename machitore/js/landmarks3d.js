// ランドマーク 40この 専用 3D（ぜんぶ 手づくり。画像も 外の モデルも 使わない）
// ・1つ ＝ 1つに まとめた 形（色は 頂点）。足もとの 半径は だいたい 1.5、前（カメラの がわ）は ＋z
// ・足すとき：下の LANDMARK_GEO に 形、data の landmarks に 場所と 文、`node tools/machitore/assets.mjs landmarks` で 写真（img/lm_*.webp）
import * as THREE from 'three';
import { part as P, merge } from './models3d.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
const ico = (r) => new THREE.IcosahedronGeometry(r, 0);
// 四角い 台（上と 下で 大きさが ちがう。お城の 石がき・屋根・ピラミッド）
const frus = (wt, wb, h, dt = wt, db = wb) => {
  const g = new THREE.BoxGeometry(1, h, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) > 0;
    p.setX(i, p.getX(i) * (t ? wt : wb));
    p.setZ(i, p.getZ(i) * (t ? dt : db));
  }
  return g;
};
const tri = (w, h, d) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
};
const flat = (pts, h) => {
  const s = new THREE.Shape();
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
}; // 上から 見た 形を 上へ のばす
const star = (n, R, r, turn = 0) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * Math.PI * 2 + turn;
    const k = i % 2 ? r : R;
    return [Math.sin(a) * k, -Math.cos(a) * k];
  });
const circle = (r, n = 28) =>
  Array.from({ length: n }, (_, i) => [Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r]);
// 2つの 点を つなぐ 棒
const bar = (a, b, w, c, w2 = w) => {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  const g = frus(w2, w, d.length());
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const m = A.add(B).multiplyScalar(0.5);
  return P(g, c, m.x, m.y, m.z);
};
const pine = (x, y, z, s = 1, c = '#3f9d62') => [
  P(cone(0.2 * s, 0.34 * s, 6), c, x, y + 0.24 * s, z),
  P(cone(0.15 * s, 0.28 * s, 6), c, x, y + 0.42 * s, z),
  P(cyl(0.035 * s, 0.045 * s, 0.12 * s, 5), '#7d5335', x, y + 0.05 * s, z),
];
const tree = (x, y, z, s = 1, c = '#59b35a') => [
  P(ico(0.2 * s), c, x, y + 0.3 * s, z),
  P(cyl(0.035 * s, 0.05 * s, 0.2 * s, 5), '#7d5335', x, y + 0.08 * s, z),
];
const palm = (x, y, z, s = 1) => [
  P(cyl(0.03 * s, 0.05 * s, 0.6 * s, 5), '#a9794c', x, y + 0.3 * s, z),
  ...[0, 1, 2, 3, 4].map((i) =>
    P(
      frus(0.02, 0.12, 0.34, 0.01, 0.03),
      '#4fb155',
      x + Math.sin(i * 1.257) * 0.14 * s,
      y + 0.6 * s,
      z + Math.cos(i * 1.257) * 0.14 * s,
      { s, rx: 1.95, ry: i * 1.257 },
    ),
  ),
];
// お城・お寺の 屋根：広がった 四角い 台 ＋ 上の むね
const roof = (w, d, h, y, c, z = 0, x = 0, top = 0.62) => P(frus(w * top, w, h, d * top, d), c, x, y + h / 2, z);
const shp = (pts) => {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}; // 正面から 見た 形
// あつみの ある 山形の やね（w はば・h 高さ・d おくゆき・t あつみ。むねは 前後の むき、ry で 回す）
const gab = (w, h, d, t, c, x, y, z, ry = 0) => {
  const k = (t * w) / 2 / h;
  return P(
    new THREE.ExtrudeGeometry(
      shp([
        [-w / 2, 0],
        [-w / 2 + k, 0],
        [0, h - t],
        [w / 2 - k, 0],
        [w / 2, 0],
        [0, h],
      ]),
      { depth: d, bevelEnabled: false },
    ).translate(0, 0, -d / 2),
    c,
    x,
    y,
    z,
    { ry },
  );
};
// 唐破風：まん中が まるく もり上がる やね
const hafu = (w, h, d, c, x, y, z, n = 12) => {
  const f = (q) => h * (0.86 * Math.exp(-((q * 2.5) ** 2)) + 0.14 * q * q);
  return P(
    new THREE.ExtrudeGeometry(
      shp([
        [-w / 2, -0.03],
        [w / 2, -0.03],
        ...Array.from({ length: n + 1 }, (_, i) => {
          const q = 1 - (i / n) * 2;
          return [(q * w) / 2, f(q) + 0.02];
        }),
      ]),
      { depth: d, bevelEnabled: false },
    ).translate(0, 0, -d / 2),
    c,
    x,
    y,
    z,
  );
};
const raw = (pos) => {
  const g = new THREE.BufferGeometry();
  const n = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}; // 三角形の 点を そのまま
const oct = (r) => new THREE.OctahedronGeometry(r, 0);
let seed = 1;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const rough = (g, k) => {
  const p = g.attributes.position;
  const m = new Map();
  for (let i = 0; i < p.count; i++) {
    const id = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 100)).join();
    if (!m.has(id)) m.set(id, [(rnd() - 0.5) * k, (rnd() - 0.5) * k * 0.6, (rnd() - 0.5) * k]);
    const d = m.get(id);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  return g;
};

export const LANDMARK_GEO = {
  // 五稜郭：星の 形の ほりと 石がき・まん中に 役所・まわりに さくら
  hakodate() {
    const T = Math.PI;
    const l = [
      P(flat(star(5, 1.72, 1.12, T), 0.05), '#d9e7b8'),
      P(flat(star(5, 1.6, 1.0, T), 0.08), '#4fb4ea'),
      P(flat(star(5, 1.34, 0.82, T), 0.26), '#b9bfc4'),
      P(flat(star(5, 1.24, 0.74, T), 0.32), '#7ecb62'),
      P(flat(star(5, 0.98, 0.58, T), 0.27 + 0.06), '#e9dcae'),
    ];
    star(5, 1.03, 0, T).forEach(([x, z], i) => {
      if (i % 2 === 0) l.push(...tree(x, 0.3, z, 1.05, '#ffb3cf'));
    });
    star(5, 0.66, 0, T + 0.62).forEach(([x, z], i) => {
      if (i % 2 === 0) l.push(...tree(x, 0.3, z, 0.72, i % 4 ? '#ffc4da' : '#5fbf5a'));
    });
    l.push(
      P(box(0.78, 0.2, 0.36), '#fff6e2', 0, 0.43, 0.02),
      roof(0.94, 0.52, 0.17, 0.53, '#5b6675', 0.02),
      P(box(0.3, 0.2, 0.3), '#fff6e2', 0, 0.44, 0.22),
      roof(0.42, 0.4, 0.14, 0.54, '#5b6675', 0.24),
      P(box(0.17, 0.24, 0.17), '#fff6e2', 0, 0.8, 0.02),
      roof(0.3, 0.3, 0.12, 0.92, '#4d5766', 0.02, 0, 0.2),
      P(box(0.12, 0.14, 0.02), '#8a5f3c', 0, 0.41, 0.38),
    );
    l.push(P(box(0.13, 0.05, 0.5), '#c79a63', 0, 0.3, 1.02));
    return l;
  },
  // 山寺：岩の がけの 上の おどう・長い 石だん
  yamagata() {
    seed = 11;
    const l = [
      P(rough(cyl(0.85, 1.6, 0.62, 11), 0.16), '#7fae68', 0, 0.28, 0),
      P(rough(frus(0.95, 1.7, 1.2, 0.8, 1.35), 0.26), '#a59a8c', -0.32, 1.05, -0.35),
      P(rough(frus(0.62, 1.0, 0.9, 0.55, 0.9), 0.2), '#b3a796', 0.55, 1.0, -0.3),
      P(rough(ico(0.36), 0.12), '#978c7e', 0.92, 0.72, 0.34),
      P(rough(ico(0.28), 0.1), '#a59a8c', -1.02, 0.66, 0.4),
    ];
    const st = [
      [0.62, 0.12, 1.3],
      [0.35, 0.62, 0.72],
      [-0.3, 0.86, 0.5],
      [0.12, 1.32, 0.16],
      [0.42, 1.48, 0.0],
    ]; // 石だん（ジグザグ）
    for (let i = 0; i + 1 < st.length; i++) {
      const [a, b] = [st[i], st[i + 1]];
      const n = 7;
      for (let k = 0; k < n; k++) {
        const t = k / n;
        l.push(
          P(
            box(0.3, 0.12, 0.17),
            k % 2 ? '#e8e2d5' : '#d5cdbd',
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t,
          ),
        );
      }
    }
    const hall = (x, y, z, w, stilts) => {
      if (stilts) {
        for (const dx of [-0.36, 0, 0.36]) {
          l.push(P(box(0.05, 0.5, 0.05), '#6b4a30', x + dx * w * 1.5, y - 0.24, z + 0.2));
        }
      }
      l.push(
        P(box(w * 1.3, 0.06, 0.58), '#8a5f3c', x, y, z + 0.02),
        P(box(w, 0.3, 0.38), '#a8744a', x, y + 0.17, z),
        P(box(w * 0.7, 0.18, 0.02), '#fff3dc', x, y + 0.17, z + 0.2),
        roof(w * 1.5, 0.74, 0.22, y + 0.32, '#5e554d', z),
        P(tri(w * 0.9, 0.2, 0.5), '#6e645a', x, y + 0.5, z),
      );
      l.at(-2).translate(x, 0, 0);
    };
    hall(-0.36, 1.72, -0.3, 0.6, true);
    hall(0.56, 1.5, -0.32, 0.36, false);
    for (const [x, y, z, s] of [
      [-1.2, 0.3, -0.5, 1.5],
      [-1.25, 0.2, 0.25, 1.2],
      [-0.72, 0.5, 0.75, 1.3],
      [1.15, 0.35, -0.35, 1.5],
      [1.2, 0.15, 0.6, 1.1],
      [-0.2, 0.2, 1.05, 1.1],
      [0.2, 1.3, -0.85, 1.4],
      [-0.9, 1.2, -0.75, 1.3],
      [1.0, 0.1, 1.05, 1],
    ]) {
      l.push(...pine(x, y, z, s, z > 0.5 ? '#4aa86a' : '#38905a'));
    }
    return l;
  },
  // 634メートルの タワー：三本足から 丸い 柱へ・2つの てんぼう台・細い 先
  tokyo() {
    const l = [P(flat(circle(1.05), 0.08), '#dfe6ea'), P(flat(circle(0.8), 0.13), '#c6d2da')];
    const A = [0, 2.094, 4.189].map((a) => a + 0.5);
    for (const a of A) {
      l.push(
        bar(
          [Math.sin(a) * 0.62, 0.1, Math.cos(a) * 0.62],
          [Math.sin(a) * 0.22, 2.7, Math.cos(a) * 0.22],
          0.17,
          '#f4f9fc',
          0.12,
        ),
      );
      for (let k = 0; k < 6; k++) {
        const b = a + 2.094;
        const y = 0.3 + k * 0.4;
        const r = (v) => 0.62 - (v - 0.1) * 0.154;
        l.push(
          bar(
            [Math.sin(a) * r(y), y, Math.cos(a) * r(y)],
            [Math.sin(b) * r(y + 0.4), y + 0.4, Math.cos(b) * r(y + 0.4)],
            0.045,
            '#c3d6e2',
          ),
          bar(
            [Math.sin(b) * r(y), y, Math.cos(b) * r(y)],
            [Math.sin(a) * r(y + 0.4), y + 0.4, Math.cos(a) * r(y + 0.4)],
            0.045,
            '#c3d6e2',
          ),
        );
      }
    }
    for (let k = 0; k < 9; k++) {
      l.push(P(cyl(0.225 - k * 0.006, 0.23 - k * 0.006, 0.3, 14), k % 2 ? '#d3e2ec' : '#f4f9fc', 0, 0.3 + k * 0.3, 0));
    }
    l.push(
      P(cyl(0.44, 0.27, 0.2, 18), '#eaf3f8', 0, 3.02, 0),
      P(cyl(0.45, 0.45, 0.13, 18), '#6fc4ee', 0, 3.18, 0),
      P(cyl(0.36, 0.44, 0.09, 18), '#ffffff', 0, 3.29, 0),
      P(cyl(0.17, 0.2, 0.62, 12), '#dfeaf2', 0, 3.62, 0),
      P(cyl(0.3, 0.2, 0.13, 16), '#eaf3f8', 0, 3.96, 0),
      P(cyl(0.3, 0.3, 0.1, 16), '#6fc4ee', 0, 4.07, 0),
      P(cyl(0.2, 0.29, 0.07, 16), '#ffffff', 0, 4.16, 0),
      P(cyl(0.085, 0.11, 0.62, 8), '#eef4f8', 0, 4.5, 0),
      P(cyl(0.05, 0.07, 0.42, 8), '#cfdde6', 0, 5.0, 0),
      P(cyl(0.012, 0.035, 0.4, 6), '#ffffff', 0, 5.4, 0),
    );
    for (const [x, z, h, c] of [
      [-0.95, 0.55, 0.42, '#ffd9a8'],
      [-0.72, 0.86, 0.3, '#bfe3f5'],
      [0.98, 0.42, 0.36, '#f7c5c0'],
      [0.82, -0.7, 0.5, '#d8d2f0'],
      [-0.9, -0.55, 0.56, '#cfe8cf'],
    ]) {
      l.push(P(box(0.26, h, 0.26), c, x, h / 2 + 0.03, z), P(box(0.28, 0.04, 0.28), '#ffffff', x, h + 0.05, z));
    }
    l.push(...tree(0.55, 0.05, 0.95, 0.8), ...tree(0.1, 0.05, 1.12, 0.7), ...tree(-0.35, 0.05, 1.08, 0.75));
    return l;
  },
  // 恐竜の 博物館：銀色の たまごの ドーム・草を 食べる 首の 長い 恐竜
  fukui() {
    const l = [
      P(flat(circle(1.6), 0.06), '#a5dc7c'),
      P(box(1.9, 0.26, 0.8), '#eef0ee', -0.12, 0.18, -0.62),
      P(box(1.7, 0.1, 0.02), '#7cc7ea', -0.12, 0.22, -0.21),
    ];
    const e = sph(0.72, 18, 12);
    l.push(P(e, '#ccd6de', -0.42, 0.66, -0.62, { s: [1.18, 0.86, 1] }));
    for (const [y, r] of [
      [0.46, 0.7],
      [0.66, 0.725],
      [0.86, 0.69],
      [1.04, 0.57],
    ]) {
      l.push(
        P(new THREE.TorusGeometry(r, 0.013, 4, 26), '#9fb0bd', -0.42, y, -0.62, { rx: Math.PI / 2, s: [1.18, 1, 1] }),
      );
    }
    l.push(P(box(0.36, 0.3, 0.3), '#dfe4e2', 0.72, 0.42, -0.62), P(box(0.4, 0.05, 0.34), '#ffffff', 0.72, 0.59, -0.62));
    const G = '#5fbf6a';
    const g2 = '#a6e08c';
    const X = 0.32;
    const Z = 0.55; // 恐竜
    l.push(
      P(sph(0.36, 12, 9), G, X, 0.62, Z, { s: [1.35, 0.92, 0.86] }),
      P(sph(0.3, 10, 7), g2, X, 0.52, Z, { s: [1.25, 0.8, 0.8] }),
    );
    for (const [dx, dz] of [
      [-0.26, 0.17],
      [0.24, 0.17],
      [-0.26, -0.17],
      [0.24, -0.17],
    ]) {
      l.push(P(cyl(0.085, 0.1, 0.44, 8), '#4fae5b', X + dx, 0.26, Z + dz));
    }
    const nk = [
      [0.36, 0.74],
      [0.54, 0.98],
      [0.64, 1.26],
      [0.68, 1.54],
    ];
    nk.forEach(([x, y], i) => {
      const n = nk[i + 1];
      if (n) l.push(bar([X + x, y, Z], [X + n[0], n[1], Z], 0.25 - i * 0.05, G, 0.2 - i * 0.045));
      l.push(P(sph(0.13 - i * 0.018, 8, 6), G, X + x, y, Z));
    });
    l.push(
      P(sph(0.13, 10, 8), G, X + 0.78, 1.6, Z, { s: [1.45, 0.92, 0.95] }),
      ...[-1, 1].map((s) => P(sph(0.032, 6, 5), '#14213a', X + 0.8, 1.65, Z + 0.105 * s)),
      P(sph(0.014, 5, 4), '#ffffff', X + 0.81, 1.665, Z + 0.133),
    );
    const tl = [
      [-0.4, 0.62, 0.24],
      [-0.72, 0.5, 0.17],
      [-1.04, 0.5, 0.1],
      [-1.32, 0.62, 0.03],
    ];
    tl.forEach((a, i) => {
      const b = tl[i + 1];
      if (b) l.push(bar([X + a[0], a[1], Z], [X + b[0], b[1], Z], a[2], G, b[2]));
    });
    for (let i = 0; i < 6; i++) {
      l.push(P(cone(0.05, 0.1, 5), '#ffb35c', X - 0.36 + i * 0.14, 0.96 - Math.abs(i - 2.4) * 0.028, Z));
    }
    l.push(
      ...tree(1.28, 0.04, -0.1, 1.1),
      ...tree(-1.2, 0.04, 0.5, 1),
      ...pine(1.2, 0.04, 0.95, 1),
      ...tree(-0.7, 0.04, 1.15, 0.8, '#7ccf5e'),
    );
    return l;
  },
  // 姫路城：石がき・白い かべ・かさなる 屋根・金の しゃち
  himeji() {
    const l = [P(flat(circle(1.6), 0.07), '#9ad47a')];
    const W = '#ffffff';
    const R = '#8794a3';
    const S = '#c9c0ae';
    const keep = (x, z, b, n, k, h0) => {
      l.push(P(frus(b * 1.02, b * 1.34, h0, b * 0.86, b * 1.16), S, x, 0.05 + h0 / 2, z));
      let y = 0.05 + h0;
      let w = b;
      for (let i = 0; i < n; i++) {
        const h = 0.27 * k;
        l.push(P(box(w, h, w * 0.82), W, x, y + h / 2, z));
        for (let q = -1; q <= 1; q++) {
          if (w > 0.4 || q === 0) {
            l.push(P(box(0.05 * k, 0.1 * k, 0.02), '#4d5766', x + q * w * 0.28, y + h * 0.45, z + w * 0.41));
          }
        }
        y += h;
        const last = i === n - 1;
        l.push(
          roof(w * 1.36, w * 1.18, (last ? 0.2 : 0.13) * k, y, R, z, x, last ? 0.5 : 0.74),
          roof(w * 1.4, w * 1.22, 0.03 * k, y - 0.02 * k, '#e6ebf0', z, x, 1),
        );
        if (i === 0 || i === 2) {
          l.push(
            P(tri(w * 0.5, 0.2 * k, 0.12), W, x, y + 0.0, z + w * 0.53),
            P(tri(w * 0.62, 0.25 * k, 0.05), R, x, y + 0.005, z + w * 0.5),
          );
        }
        y += (last ? 0.2 : 0.12) * k;
        w *= last ? 1 : 0.83;
      }
      l.push(P(tri(w * 0.62, 0.17 * k, w * 0.66), R, x, y - 0.03, z, { ry: Math.PI / 2 }));
      return y;
    };
    const y = keep(0.12, -0.25, 1.02, 5, 1, 0.55);
    for (const s of [-1, 1]) {
      l.push(P(cone(0.04, 0.13, 5), '#ffd23f', 0.12 + s * 0.19, y + 0.17, -0.25, { rz: s * 0.3 }));
    }
    keep(-0.95, 0.1, 0.5, 3, 0.85, 0.4);
    keep(1.05, 0.2, 0.44, 2, 0.85, 0.36);
    l.push(
      P(frus(1.9, 2.1, 0.24, 0.2, 0.34), S, 0, 0.17, 0.86),
      P(box(1.86, 0.2, 0.1), W, 0, 0.38, 0.86),
      roof(1.96, 0.26, 0.1, 0.47, R, 0.86),
      P(box(0.32, 0.4, 0.3), W, 0.35, 0.3, 0.92),
      roof(0.5, 0.46, 0.15, 0.5, R, 0.92, 0.35),
      P(box(0.18, 0.22, 0.02), '#8a5f3c', 0.35, 0.2, 1.08),
    );
    for (const [x, z] of [
      [-1.3, 0.75],
      [1.35, -0.45],
      [-1.2, -0.7],
      [1.3, 0.85],
      [-0.55, 1.2],
    ]) {
      l.push(...tree(x, 0.05, z, 0.95, '#ffb9d2'));
    }
    return l;
  },
  // 宮島の 大鳥居：海に 立つ 朱色の 門
  hiroshima() {
    const V = '#f2552c';
    const l = [
      P(cyl(1.5, 1.62, 0.56, 28), '#efe0b2', 0, -0.285, 0),
      P(flat(circle(1.5), 0.03), '#5fd0ee'),
      P(flat(circle(1.05), 0.05), '#a8ecf4'),
      P(flat(circle(0.62, 16), 0.07), '#d8f7f5'),
    ];
    for (const s of [-1, 1]) {
      l.push(
        P(cyl(0.115, 0.165, 1.9, 10), V, s * 0.72, 0.98, 0, { rz: s * 0.055 }),
        P(cyl(0.19, 0.2, 0.16, 10), '#3b3f47', s * 0.77, 0.1, 0),
      );
      for (const z of [-0.48, 0.48]) {
        l.push(
          P(cyl(0.075, 0.09, 1.02, 8), V, s * 0.77, 0.5, z),
          P(box(0.17, 0.05, 0.17), '#3b3f47', s * 0.77, 1.03, z),
          P(cyl(0.1, 0.11, 0.12, 8), '#3b3f47', s * 0.77, 0.08, z),
        );
      }
      l.push(P(box(0.08, 0.08, 1.12), V, s * 0.765, 0.8, 0), P(box(0.08, 0.08, 1.12), V, s * 0.765, 0.42, 0));
    }
    l.push(
      P(box(1.94, 0.13, 0.13), V, 0, 1.45, 0),
      P(box(0.24, 0.3, 0.1), '#2f7d5a', 0, 1.68, 0.02),
      P(box(0.17, 0.22, 0.12), '#ffd23f', 0, 1.68, 0.03),
    );
    for (let i = -5; i <= 5; i++) {
      const x = i * 0.2;
      const up = (i / 5) ** 2 * 0.15;
      const r = -(i / 5) * 0.14 * -1;
      l.push(
        P(box(0.215, 0.13, 0.19), V, x, 1.9 + up, 0, { rz: r }),
        P(box(0.225, 0.075, 0.33), '#6d4a35', x * 1.03, 2.01 + up, 0, { rz: r }),
      );
    }
    for (const [x, z, a] of [
      [-1.15, 0.7, 0.3],
      [1.1, 0.85, -0.4],
      [0.2, 1.1, 0],
      [-0.4, -0.95, 0.2],
    ]) {
      l.push(P(box(0.36, 0.012, 0.035), '#ffffff', x, 0.045, z, { ry: a }));
    }
    l.push(
      P(frus(0.2, 0.1, 0.1, 0.55, 0.36), '#a9794c', 1.12, 0.08, 0.35, { ry: 0.5 }),
      P(cone(0.09, 0.09, 8), '#ffe9a8', 1.12, 0.26, 0.35),
      P(sph(0.055, 7, 6), '#ffd7b0', 1.12, 0.2, 0.35),
    );
    return l;
  },
  // かずら橋：谷に かかる つるの つり橋
  miyoshi() {
    seed = 5;
    const l = [P(flat(circle(1.55), 0.05), '#8ed37a'), P(box(0.72, 0.03, 2.86), '#56bdf0', 0, 0.06, 0)];
    const Y = 1.05;
    for (const s of [-1, 1]) {
      l.push(
        P(rough(frus(0.78, 1.02, 1.05, 2.0, 2.5), 0.16), '#9c9283', s * 0.98, 0.52, 0),
        P(rough(frus(0.6, 0.86, 0.26, 1.7, 2.1), 0.1), '#6dbb58', s * 1.02, 1.12, 0),
      );
      for (const z of [-0.2, 0.2]) l.push(P(cyl(0.06, 0.08, 0.86, 7), '#7d5335', s * 0.66, 1.5, z));
      l.push(P(box(0.08, 0.08, 0.56), '#7d5335', s * 0.66, 1.86, 0));
      for (const [z, k] of [
        [-0.75, 1.5],
        [0.72, 1.35],
        [-0.35, 1.1],
      ]) {
        l.push(...pine(s * (1.12 + (z > 0 ? 0.05 : 0)), 1.18, z, k));
      }
    }
    const sag = (x) => 1.2 - (1 - (x / 0.66) ** 2) * 0.17;
    for (let i = -6; i <= 6; i++) {
      const x = i * 0.105;
      l.push(P(box(0.07, 0.035, 0.36), i % 2 ? '#c08a55' : '#a8744a', x, sag(x), 0));
    }
    for (const z of [-0.2, 0.2]) {
      for (let i = -6; i < 6; i++) {
        const x = i * 0.11;
        const x2 = x + 0.11;
        const u = (q) => 1.82 - (1 - (q / 0.66) ** 2) * 0.36;
        l.push(bar([x, u(x), z], [x2, u(x2), z], 0.05, '#6f8a3a'), bar([x, u(x), z], [x, sag(x), z], 0.024, '#8a9a4a'));
        if (i % 3 === 0) l.push(P(ico(0.05), '#78b94a', x, u(x), z));
      }
    }
    for (const [x, z, r] of [
      [0.16, 0.7, 0.12],
      [-0.2, 1.0, 0.1],
      [0.2, -0.8, 0.12],
      [-0.1, -0.55, 0.08],
      [0.05, 1.25, 0.08],
    ]) {
      l.push(P(rough(ico(r), 0.03), '#c9c4ba', x, 0.09, z));
    }
    for (const z of [-1.1, -0.2, 0.45, 1.15]) l.push(P(box(0.3, 0.012, 0.04), '#ffffff', -0.05, 0.085, z, { ry: 0.3 }));
    return l;
  },
  // 桜島：海の 火山（けむりは stage が うごかす）
  kagoshima() {
    seed = 21;
    const g = new THREE.LatheGeometry(
      [
        [1.72, 0],
        [1.42, 0.2],
        [1.05, 0.56],
        [0.74, 1.02],
        [0.5, 1.46],
        [0.36, 1.66],
        [0.25, 1.62],
        [0.1, 1.42],
        [0, 1.4],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      15,
    );
    const h = rough(g, 0.13);
    const q = h.toNonIndexed();
    const p = q.attributes.position;
    const c = new Float32Array(p.count * 3);
    const C = [
      ['#6fb861', 0.28],
      ['#8fae6b', 0.62],
      ['#a08d78', 1.05],
      ['#8b7d74', 1.5],
      ['#75675f', 9],
    ].map(([a, b]) => [new THREE.Color(a), b]);
    const hot = new THREE.Color('#ff7a3d');
    for (let i = 0; i < p.count; i += 3) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const r = Math.hypot(
        (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3,
        (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3,
      );
      const k = r < 0.14 ? hot : C.find((v) => y < v[1])[0];
      for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3);
    }
    q.setAttribute('color', new THREE.BufferAttribute(c, 3));
    q.deleteAttribute('uv');
    const l = [q, P(cyl(1.86, 1.95, 0.56, 28), '#e9d6a0', 0, -0.285, 0), P(flat(circle(1.86), 0.05), '#f1e0b0')];
    for (const [a, r, s] of [
      [0.3, 1.42, 0.9],
      [0.9, 1.5, 0.8],
      [1.7, 1.46, 0.9],
      [-0.5, 1.45, 0.8],
      [-1.2, 1.5, 0.9],
      [2.6, 1.45, 0.8],
      [-2.3, 1.48, 0.9],
    ]) {
      l.push(...tree(Math.sin(a) * r, 0.12, Math.cos(a) * r, s, '#4fae5b'));
    }
    for (const [x, z, c2] of [
      [0.1, 1.55, '#ff8a5c'],
      [-0.22, 1.5, '#ffffff'],
      [0.42, 1.48, '#ffd85c'],
    ]) {
      l.push(
        P(box(0.16, 0.13, 0.14), '#fff6e2', x, 0.2, z),
        P(tri(0.2, 0.1, 0.18), c2 === '#ffffff' ? '#7cc7ea' : c2, x, 0.26, z),
      );
    }
    return l;
  },
  // 札幌の 時計台：白い 板の かべ・赤い やね・まん中に 時計の 塔
  sapporo() {
    const W = '#fffdf4';
    const R = '#d9493c';
    const D = '#4b6378';
    const Z = -0.28;
    const l = [
      P(flat(circle(1.55), 0.07), '#9ad47a'),
      P(box(0.5, 0.03, 1.1), '#f0e3c0', 0, 0.075, 0.92),
      P(box(2.1, 0.12, 1.02), '#b7b0a4', 0, 0.12, Z),
      P(box(2.0, 0.76, 0.92), W, 0, 0.52, Z),
    ];
    l.push(
      P(tri(0.92, 0.42, 1.98), W, 0, 0.9, Z, { ry: Math.PI / 2 }),
      gab(1.24, 0.56, 2.24, 0.1, R, 0, 0.86, Z, Math.PI / 2),
      P(box(2.26, 0.05, 0.08), '#a8352c', 0, 1.42, Z),
    );
    for (const s of [-1, 1]) {
      for (const x of [0.45, 0.68, 0.9]) {
        for (const y of [0.36, 0.7]) l.push(P(box(0.13, 0.21, 0.02), D, s * x, y, Z + 0.465));
      }
    }
    for (const s of [-1, 1]) for (const z of [-0.24, 0.24]) l.push(P(box(0.02, 0.24, 0.14), D, s * 1.005, 0.55, Z + z));
    l.push(
      P(box(0.62, 0.72, 0.42), W, 0, 0.46, 0.36),
      P(tri(0.62, 0.28, 0.42), W, 0, 0.82, 0.36),
      gab(0.84, 0.38, 0.56, 0.08, R, 0, 0.78, 0.37),
      P(box(0.22, 0.36, 0.02), '#8a5f3c', 0, 0.28, 0.575),
      P(box(0.36, 0.05, 0.14), '#b7b0a4', 0, 0.1, 0.64),
      P(
        new THREE.ExtrudeGeometry(shp(star(5, 0.1, 0.04).map(([x, z]) => [x, -z])), {
          depth: 0.02,
          bevelEnabled: false,
        }),
        R,
        0,
        0.9,
        0.57,
      ),
    );
    const y = 1.98;
    const zt = -0.06;
    l.push(
      P(box(0.6, 1.06, 0.6), W, 0, 1.25, zt),
      P(box(0.8, 0.06, 0.8), '#e4dccb', 0, 1.62, zt),
      P(box(0.74, 0.72, 0.74), W, 0, y + 0.02, zt),
      P(box(0.86, 0.06, 0.86), '#e4dccb', 0, 2.38, zt),
      P(frus(0.1, 0.96, 0.42), R, 0, 2.61, zt),
      P(cyl(0.015, 0.02, 0.26, 5), '#6b7280', 0, 2.93, zt),
      P(sph(0.045, 6, 5), '#ffd23f', 0, 3.07, zt),
    );
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const q = (g, c, x, dy, d) =>
        l.push(
          P(g, c, x, dy, d)
            .rotateY(a)
            .translate(0, y + 0.02, zt),
        );
      if (i === 2) continue;
      q(new THREE.CircleGeometry(0.33, 20), '#3a4252', 0, 0, 0.376);
      q(new THREE.CircleGeometry(0.275, 20), '#ffffff', 0, 0, 0.385);
      q(box(0.045, 0.23, 0.02), '#1f2737', 0, 0.09, 0.395);
      q(box(0.17, 0.045, 0.02), '#1f2737', 0.065, 0, 0.395);
    }
    for (const [x, z, s] of [
      [-1.18, 0.62, 1.15],
      [1.2, 0.6, 1.05],
      [-0.72, 1.05, 0.8],
      [1.3, -0.5, 0.9],
    ]) {
      l.push(...tree(x, 0.05, z, s));
    }
    l.push(
      ...pine(-1.35, 0.05, -0.4, 1.4),
      ...[-0.42, 0.42].flatMap((x) =>
        [0.75, 1.0].map((z) => P(ico(0.07), z < 0.9 ? '#ff8fb8' : '#ffd85c', x, 0.11, z)),
      ),
    );
    return l;
  },
  // 会津の 鶴ヶ城：赤い かわら・白い かべの 大きな 天守 1つ・長い ろうか・前に 赤べこ
  aizuwakamatsu() {
    const W = '#ffffff';
    const R = '#cc5138';
    const S = '#c4baa6';
    const X = 0.18;
    const Z = -0.32;
    const l = [P(flat(circle(1.6), 0.07), '#9ad47a'), P(frus(1.26, 1.72, 0.66, 1.06, 1.46), S, X, 0.36, Z)];
    let y = 0.69;
    let w = 1.2;
    for (let i = 0; i < 5; i++) {
      const h = [0.3, 0.27, 0.25, 0.23, 0.24][i];
      const last = i === 4;
      l.push(P(box(w, h, w * 0.84), W, X, y + h / 2, Z));
      for (let q = -1; q <= 1; q++) {
        l.push(P(box(0.07, 0.1, 0.02), '#4d5766', X + q * w * 0.3, y + h * 0.5, Z + w * 0.42));
      }
      y += h;
      l.push(
        roof(w * 1.36, w * 1.2, last ? 0.2 : 0.13, y, R, Z, X, last ? 0.5 : 0.76),
        roof(w * 1.4, w * 1.24, 0.03, y - 0.02, '#f3dccb', Z, X, 1),
      );
      if (i === 1 || i === 3) {
        l.push(P(tri(w * 0.42, 0.18, 0.1), W, X, y, Z + w * 0.54), P(tri(w * 0.56, 0.24, 0.05), R, X, y, Z + w * 0.51));
      }
      y += last ? 0.19 : 0.12;
      w *= last ? 1 : 0.8;
    }
    l.push(
      P(tri(w * 0.66, 0.18, w * 0.74), R, X, y - 0.02, Z, { ry: Math.PI / 2 }),
      ...[-1, 1].map((s) => P(cone(0.035, 0.11, 5), '#e9eef2', X + s * w * 0.33, y + 0.18, Z, { rz: s * 0.3 })),
    );
    // 走長屋（ながい ろうか）と すみの やぐら
    l.push(
      P(frus(0.36, 0.56, 0.4, 1.3, 1.5), S, -1.05, 0.24, 0.2),
      P(box(0.3, 0.22, 1.2), W, -1.05, 0.54, 0.2),
      P(tri(0.46, 0.2, 1.3), R, -1.05, 0.64, 0.2),
      P(box(0.42, 0.42, 0.42), W, -1.05, 0.62, 0.8),
      roof(0.62, 0.62, 0.22, 0.83, R, 0.8, -1.05, 0.3),
      roof(0.64, 0.64, 0.03, 0.81, '#f3dccb', 0.8, -1.05, 1),
      P(box(0.1, 0.1, 0.02), '#4d5766', -1.05, 0.66, 1.02),
    );
    // 赤べこ
    const B = '#ee3f30';
    const bx = 0.62;
    const bz = 0.98;
    const a = 0.5;
    const q = (g, c, x, yy, z, o) => l.push(P(g, c, x, yy, z, o).rotateY(-a).translate(bx, 0.07, bz));
    q(sph(0.2, 9, 7), B, 0, 0.3, 0, { s: [1.45, 0.92, 0.95] });
    for (const dx of [-0.17, 0.17]) for (const dz of [-0.09, 0.09]) q(box(0.09, 0.22, 0.09), B, dx, 0.11, dz);
    q(sph(0.135, 8, 6), B, 0.33, 0.42, 0, { s: [1.05, 0.95, 1] });
    q(box(0.04, 0.1, 0.13), '#fff6e2', 0.46, 0.39, 0);
    for (const s of [-1, 1]) {
      q(cone(0.03, 0.11, 5), '#3a3f4a', 0.31, 0.57, s * 0.07);
      q(box(0.05, 0.045, 0.02), '#1f2737', 0.4, 0.45, s * 0.108);
      q(cyl(0.085, 0.085, 0.03, 8).rotateX(Math.PI / 2), '#fff6e2', -0.08, 0.34, s * 0.178);
      q(cyl(0.055, 0.055, 0.04, 8).rotateX(Math.PI / 2), '#2a2f3a', -0.08, 0.34, s * 0.18);
    }
    for (const [x, z, s, c] of [
      [1.32, 0.25, 1, '#ff9d4a'],
      [-0.35, 1.2, 0.85, '#ffb35c'],
      [-1.3, -0.65, 1, '#ff9d4a'],
    ]) {
      l.push(...tree(x, 0.05, z, s, c));
    }
    l.push(...pine(1.3, 0.05, -0.75, 1.3), ...pine(1.35, 0.05, 0.72, 1));
    return l;
  },
  // 日光の 陽明門：白い 柱・金の かざり・黒い やね（まん中が まるく もり上がる 唐破風）
  nikko() {
    const W = '#fffaf0';
    const G = '#ffc933';
    const K = '#454c5a';
    const V = '#e2472f';
    const S = '#cdc7bb';
    const l = [
      P(flat(circle(1.6), 0.06), '#8fcf74'),
      P(box(2.0, 0.16, 1.15), S, 0, 0.13, -0.1),
      ...[0, 1, 2].map((i) =>
        P(box(0.8, 0.14 - i * 0.045, 0.14), i % 2 ? '#d9d4c9' : '#c4bdb0', 0, 0.11 - i * 0.02, 0.54 + i * 0.13),
      ),
      P(box(0.62, 0.03, 0.6), '#e6dcc2', 0, 0.06, 1.15),
    ];
    for (const x of [-0.68, -0.27, 0.27, 0.68]) {
      l.push(P(cyl(0.062, 0.062, 0.7, 7), W, x, 0.56, 0.2), P(box(0.15, 0.06, 0.15), G, x, 0.24, 0.2));
    }
    for (const s of [-1, 1]) {
      l.push(
        P(box(0.34, 0.6, 0.06), '#f2e8d2', s * 0.475, 0.53, 0.12),
        P(box(0.22, 0.3, 0.03), G, s * 0.475, 0.54, 0.16),
        P(box(0.14, 0.2, 0.03), '#2f9d6a', s * 0.475, 0.54, 0.175),
        P(box(0.06, 0.6, 0.6), '#f2e8d2', s * 0.68, 0.53, -0.1),
      );
    }
    l.push(P(box(0.5, 0.62, 0.03), '#5a3a2c', 0, 0.52, -0.42));
    const band = (y, w, d, n, h, cs) => {
      l.push(P(box(w, h, d), cs[0], 0, y, -0.11));
      for (let i = 0; i < n; i++) {
        l.push(
          P(
            box((w / n) * 0.55, h * 0.8, 0.07),
            cs[1 + (i % (cs.length - 1))],
            (i - (n - 1) / 2) * (w / n),
            y,
            -0.11 + d / 2 + 0.01,
          ),
        );
      }
    };
    band(0.95, 1.56, 0.8, 8, 0.12, [G, '#2f9d6a', W, '#3f86d6']);
    l.push(
      P(box(1.84, 0.05, 1.06), K, 0, 1.05, -0.11),
      P(box(1.8, 0.13, 0.03), V, 0, 1.14, 0.4),
      P(box(1.82, 0.03, 0.05), G, 0, 1.22, 0.4),
      P(box(1.4, 0.42, 0.66), W, 0, 1.28, -0.11),
    );
    for (const x of [-0.7, -0.27, 0.27, 0.7]) {
      l.push(P(cyl(0.055, 0.055, 0.42, 6), W, x, 1.28, 0.24), P(box(0.12, 0.05, 0.12), G, x, 1.46, 0.24));
    }
    l.push(P(box(0.36, 0.3, 0.03), G, 0, 1.3, 0.23), P(box(0.24, 0.2, 0.03), '#2b4f86', 0, 1.3, 0.245));
    for (const s of [-1, 1]) l.push(P(box(0.26, 0.26, 0.03), V, s * 0.485, 1.3, 0.23));
    band(1.55, 1.6, 0.86, 9, 0.12, [G, '#3f86d6', W, V, W]); // やね
    l.push(
      P(box(2.24, 0.05, 1.42), G, 0, 1.64, -0.11),
      P(frus(1.5, 2.3, 0.3, 0.62, 1.48), K, 0, 1.8, -0.11),
      P(tri(0.62, 0.3, 1.5), K, 0, 1.93, -0.11, { ry: Math.PI / 2 }),
      P(box(1.6, 0.09, 0.11), '#343a46', 0, 2.24, -0.11),
      P(box(1.62, 0.03, 0.13), G, 0, 2.29, -0.11),
      ...[-1, 1].flatMap((s) => [
        P(tri(0.44, 0.22, 0.02), G, s * 0.752, 1.96, -0.11, { ry: Math.PI / 2 }),
        P(cone(0.06, 0.18, 5), G, s * 0.8, 2.36, -0.11, { rz: -s * 0.35 }),
      ]),
    );
    l.push(
      hafu(1.16, 0.34, 0.5, G, 0, 1.64, 0.42),
      hafu(1.2, 0.38, 0.46, K, 0, 1.655, 0.4),
      P(box(0.3, 0.14, 0.03), W, 0, 1.7, 0.67),
      P(oct(0.06), G, 0, 1.72, 0.69),
    );
    for (const s of [-1, 1]) {
      for (const z of [0.6, -0.8]) l.push(P(cone(0.05, 0.16, 5), G, s * 1.12, 1.7, z, { rz: -s * 1.0 }));
    }
    for (const s of [-1, 1]) {
      l.push(
        P(box(0.52, 0.5, 0.36), V, s * 1.2, 0.36, -0.3),
        P(box(0.36, 0.22, 0.02), '#2f9d6a', s * 1.2, 0.38, -0.115),
        P(box(0.54, 0.05, 0.38), G, s * 1.2, 0.6, -0.3),
        P(tri(0.6, 0.2, 0.62), K, s * 1.2, 0.63, -0.3, { ry: Math.PI / 2 }),
        P(cyl(0.05, 0.07, 0.24, 6), S, s * 0.72, 0.18, 1.02),
        P(box(0.14, 0.11, 0.14), '#e6e0d4', s * 0.72, 0.35, 1.02),
        P(cone(0.14, 0.1, 6), '#a7a195', s * 0.72, 0.45, 1.02),
      );
    }
    for (const [x, z, s] of [
      [-1.3, -0.85, 2.3],
      [-0.72, -1.2, 2.6],
      [0.66, -1.22, 2.5],
      [1.28, -0.85, 2.2],
      [-1.32, 0.62, 1.2],
      [1.32, 0.62, 1.2],
    ]) {
      l.push(...pine(x, 0.02, z, s, s > 2 ? '#2f8a54' : '#4aa86a'));
    }
    return l;
  },
  // 白川郷の 合掌造り：手を 合わせた 形の 草の 大きな やね・田んぼ
  takayama() {
    const l = [P(flat(circle(1.6), 0.06), '#9ad47a')];
    const K = '#c2a56c';
    const house = (x, z, s, ry, full) => {
      const h = [
        P(box(0.98, 0.36, 1.3), '#7a5233', 0, 0.18, 0),
        gab(1.5, 1.34, 1.52, 0.24, K, 0, 0.22, 0),
        P(tri(1.06, 1.0, 1.3), '#96683f', 0, 0.35, 0),
        P(tri(0.34, 0.22, 1.6), '#8f7748', 0, 1.38, 0),
      ];
      for (const d of full ? [-1, 1] : [1]) {
        for (const [n, y] of [
          [3, 0.55],
          [2, 0.82],
          [1, 1.07],
        ]) {
          for (let i = 0; i < n; i++) {
            h.push(P(box(0.15, 0.15, 0.02), '#fff8e6', (i - (n - 1) / 2) * 0.23, y, d * 0.656));
          }
        }
        h.push(
          P(box(1.02, 0.07, 0.2), '#a98d58', 0, 0.4, d * 0.72, { rx: d * 0.4 }),
          P(box(0.24, 0.28, 0.02), '#5d4028', -0.18, 0.15, d * 0.656),
          P(box(0.3, 0.17, 0.02), '#fff8e6', 0.22, 0.2, d * 0.656),
        );
      }
      if (full) {
        for (let i = 0; i < 5; i++) h.push(P(tri(0.3, 0.2, 0.05), '#5f4a30', 0, 1.42, -0.6 + i * 0.3));
        for (const sx of [-1, 1]) {
          for (const z2 of [-0.35, 0.05, 0.42]) h.push(P(box(0.02, 0.16, 0.2), '#fff8e6', sx * 0.5, 0.17, z2));
        }
      }
      h.forEach((g) => l.push(g.scale(s, s, s).rotateY(ry).translate(x, 0.05, z)));
    };
    house(0.12, -0.18, 1.2, 0.5, true);
    house(-1.02, -0.72, 0.62, 0.35);
    house(1.12, -0.86, 0.56, 0.62);
    const f = (x, z, w, d, ry, c) => {
      const o = [P(box(w + 0.08, 0.06, d + 0.08), '#7fb85a', 0, 0.06, 0), P(box(w, 0.07, d), c, 0, 0.065, 0)];
      for (let i = 0; i < 4; i++) o.push(P(box(w * 0.88, 0.09, 0.03), '#5fbf4a', 0, 0.09, (i - 1.5) * d * 0.23));
      o.forEach((g) => l.push(g.rotateY(ry).translate(x, 0, z)));
    };
    f(-0.86, 0.72, 0.72, 0.5, 0.35, '#8fdcf0');
    f(1.08, 0.74, 0.5, 0.44, -0.4, '#8fdcf0');
    l.push(P(box(0.24, 0.02, 0.62), '#ecdcb4', 0.24, 0.065, 1.16, { ry: 0.3 }));
    for (const [x, z, s] of [
      [-0.5, -1.2, 1.6],
      [0.45, -1.32, 1.5],
      [1.42, -0.2, 1.1],
      [-1.45, -0.05, 1.1],
    ]) {
      l.push(...pine(x, 0.03, z, s, '#38905a'));
    }
    l.push(...tree(-0.28, 0.04, 1.28, 0.75, '#7ccf5e'), ...tree(0.72, 0.04, 1.2, 0.7, '#ffb35c'));
    return l;
  },
  // 奈良の 大仏：銅の 大仏・金の 光背・はすの 台・おじぎの シカ
  nara() {
    const C = '#7f927c';
    const D = '#64765f';
    const H = '#56687a';
    const G = '#f2c13f';
    const l = [
      P(flat(circle(1.6), 0.07), '#9ad47a'),
      P(cyl(1.02, 1.1, 0.16, 16), '#cfc6b2', 0, 0.14, -0.3),
      P(cyl(0.88, 0.7, 0.24, 14), D, 0, 0.34, -0.3),
    ];
    const Z = -0.3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.2832;
      l.push(
        P(oct(0.2), i % 2 ? '#93a58e' : '#778a74', Math.sin(a) * 0.84, 0.36, Z + Math.cos(a) * 0.84, {
          s: [0.95, 1.1, 0.5],
          rx: 0.5,
          ry: a,
        }),
      );
    }
    // 光背（うしろの 金の わ）
    l.push(
      P(
        new THREE.ExtrudeGeometry(shp(star(16, 1.15, 0.98)), { depth: 0.05, bevelEnabled: false }),
        '#e0a92e',
        0,
        1.45,
        Z - 0.56,
      ),
      P(new THREE.CircleGeometry(0.96, 20), G, 0, 1.45, Z - 0.49),
      P(new THREE.CircleGeometry(0.84, 20), '#ffe08a', 0, 1.45, Z - 0.47),
    );
    for (let i = 0; i < 9; i++) {
      const a = -1.9 + i * 0.475;
      l.push(P(oct(0.1), '#fff6d8', Math.sin(a) * 0.7, 1.45 + Math.cos(a) * 0.7, Z - 0.45, { s: [0.75, 1.15, 0.5] }));
    }
    // からだ
    l.push(
      P(sph(0.62, 11, 6), C, 0, 0.66, Z + 0.1, { s: [1.3, 0.4, 0.9] }),
      P(sph(0.48, 10, 7), C, 0, 1.12, Z - 0.04, { s: [1.08, 1.2, 0.74] }),
      P(sph(0.3, 7, 5), '#93a58e', 0, 1.24, Z + 0.17, { s: [0.7, 1.1, 0.6] }),
      P(cyl(0.13, 0.16, 0.18, 8), C, 0, 1.68, Z),
    );
    for (const [y, r] of [
      [1.1, 0.38],
      [0.88, 0.48],
    ]) {
      l.push(
        P(new THREE.TorusGeometry(r, 0.028, 3, 8, 2.5), D, 0.04, y + 0.12, Z + 0.32 + (0.5 - r) * 0.1, {
          rx: -0.25,
          rz: -2.82,
        }),
      );
    }
    l.push(
      P(sph(0.27, 10, 8), '#8a9d86', 0, 1.92, Z + 0.03, { s: [0.98, 1.1, 0.98] }),
      P(new THREE.IcosahedronGeometry(0.295, 1), H, 0, 2.02, Z - 0.03, { s: [1, 0.86, 1] }),
      P(ico(0.15), H, 0, 2.29, Z - 0.03),
      P(oct(0.03), '#ffe9a8', 0, 1.99, Z + 0.3),
    );
    for (const s of [-1, 1]) {
      l.push(
        P(box(0.055, 0.26, 0.09), C, s * 0.275, 1.85, Z),
        P(box(0.1, 0.022, 0.02), '#2f3b36', s * 0.1, 1.91, Z + 0.285),
        P(box(0.1, 0.018, 0.02), D, s * 0.1, 1.965, Z + 0.285),
      );
    }
    l.push(
      P(frus(0.035, 0.065, 0.1, 0.03, 0.05), C, 0, 1.87, Z + 0.3),
      P(box(0.1, 0.022, 0.02), '#4d5c4c', 0, 1.785, Z + 0.285),
    );
    // うで：右手は 前へ 上げて、左手は ひざの 上
    l.push(
      bar([-0.44, 1.4, Z], [-0.6, 0.98, Z + 0.22], 0.25, C, 0.22),
      bar([-0.6, 0.98, Z + 0.2], [-0.46, 1.22, Z + 0.56], 0.18, C, 0.14),
      P(box(0.17, 0.17, 0.06), '#93a58e', -0.45, 1.34, Z + 0.6),
      ...[0, 1, 2, 3].map((i) => P(box(0.034, 0.13, 0.045), '#93a58e', -0.513 + i * 0.042, 1.48, Z + 0.6)),
      P(box(0.04, 0.1, 0.05), '#93a58e', -0.35, 1.38, Z + 0.6, { rz: -0.5 }),
      bar([0.44, 1.4, Z], [0.62, 0.94, Z + 0.2], 0.25, C, 0.22),
      bar([0.62, 0.95, Z + 0.16], [0.42, 0.9, Z + 0.56], 0.18, C, 0.14),
      P(box(0.2, 0.06, 0.26), '#93a58e', 0.36, 0.93, Z + 0.66, { ry: -0.35 }),
    );
    const deer = (x, z, ry, bow, s = 1) => {
      const F = '#c98a4e';
      const h = [
        P(sph(0.13, 6, 5), F, 0, 0.27, 0, { s: [0.85, 0.85, 1.35] }),
        P(oct(0.055), '#ffffff', 0, 0.31, -0.17),
        ...[-1, 1].flatMap((sx) => [-0.1, 0.1].map((dz) => P(box(0.035, 0.2, 0.035), '#a86f3c', sx * 0.06, 0.1, dz))),
      ];
      const n = bow ? [0, 0.2, 0.3] : [0, 0.47, 0.2];
      h.push(
        bar([0, 0.3, 0.12], n, 0.08, F),
        P(box(0.09, 0.09, 0.16), F, n[0], n[1], n[2] + 0.04, { rx: bow ? 0.9 : 0.15 }),
        P(box(0.04, 0.035, 0.03), '#3a2a20', n[0], n[1] - (bow ? 0.08 : 0.01), n[2] + (bow ? 0.09 : 0.125)),
      );
      for (const sx of [-1, 1]) {
        h.push(
          bar(
            [sx * 0.03, n[1] + 0.04, n[2] - 0.01],
            [sx * 0.1, n[1] + (bow ? 0.1 : 0.2), n[2] + (bow ? 0.14 : -0.02)],
            0.022,
            '#8a6a48',
          ),
        );
      }
      h.forEach((g) => l.push(g.scale(s, s, s).rotateY(ry).translate(x, 0.06, z)));
    };
    deer(0.98, 0.82, -1.0, false, 1.15);
    deer(-0.35, 1.08, 1.25, true, 1.1);
    for (const [x, z, s] of [
      [-1.3, 0.35, 1.1],
      [1.36, -0.2, 1],
      [-1.12, 0.98, 0.7],
    ]) {
      l.push(...tree(x, 0.05, z, s));
    }
    return l;
  },
  // 出雲の 大しめなわ：ふとい わらの つな・X の 形の 千木が ある おやしろ
  izumo() {
    const l = [
      P(flat(circle(1.6), 0.06), '#9ad47a'),
      P(box(0.9, 0.03, 1.0), '#ece2cb', 0, 0.06, 1.05),
      P(box(2.1, 0.14, 1.36), '#cdc7bb', 0, 0.12, -0.28),
    ];
    const N = '#a8744a';
    const R = '#7d6757';
    const Z = -0.32;
    l.push(P(box(1.72, 0.1, 1.12), '#c08a55', 0, 0.24, Z), P(box(1.4, 0.62, 0.9), '#e9cfa4', 0, 0.58, Z));
    for (const x of [-0.7, -0.24, 0.24, 0.7]) l.push(P(cyl(0.05, 0.05, 0.64, 7), N, x, 0.58, Z + 0.47));
    l.push(
      P(box(0.42, 0.44, 0.02), '#6b4a30', 0, 0.48, Z + 0.455),
      ...[-1, 1].map((s) => P(box(0.3, 0.3, 0.02), '#fff8e6', s * 0.47, 0.58, Z + 0.455)),
    );
    l.push(
      P(tri(1.5, 0.66, 1.0), '#e9cfa4', 0, 0.88, Z),
      gab(2.32, 0.98, 1.5, 0.2, R, 0, 0.78, Z),
      gab(2.36, 1.0, 0.07, 0.13, '#c79a63', 0, 0.78, Z + 0.76),
      P(box(0.07, 0.4, 0.04), N, 0, 1.1, Z + 0.52),
      P(box(0.9, 0.06, 0.04), N, 0, 1.02, Z + 0.52),
      P(box(0.2, 0.12, 1.6), '#5c4b40', 0, 1.76, Z),
    );
    for (const z of [-0.42, 0, 0.42]) {
      l.push(P(cyl(0.065, 0.065, 0.5, 7).rotateZ(Math.PI / 2), '#8a7059', 0, 1.88, Z + z));
    }
    for (const z of [-0.74, 0.76]) {
      for (const s of [-1, 1]) {
        l.push(
          bar([s * 0.16, 1.58, Z + z], [-s * 0.34, 2.36, Z + z], 0.09, '#8a7059'),
          P(box(0.12, 0.05, 0.1), '#ffc933', -s * 0.345, 2.37, Z + z, { rz: s * 0.57 }),
        );
      }
    }
    // しめなわ：ねじった 太い つな（色は らせん）
    const Lx = 1.24;
    const Y = 0.9;
    const zr = 0.74;
    const N9 = 9;
    const M = 26;
    const rr = (t) => 0.06 + 0.2 * Math.cos((t * Math.PI) / 2) ** 1.3;
    const V = (i, j) => {
      const t = (i / M) * 2 - 1;
      const a = (j / N9) * 6.2832 + i * 0.62;
      const r = rr(t) * (j % 3 ? 1.06 : 0.8);
      return [t * Lx, Y - (1 - t * t) * 0.08 + Math.cos(a) * r, zr + Math.sin(a) * r];
    };
    const a1 = [];
    const a2 = [];
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < N9; j++) {
        for (const [p, q] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ]) {
          (j % 3 < 2 ? a1 : a2).push(...V(i + p, j + q));
        }
      }
    }
    l.push(P(raw(a1), '#f7dc98'), P(raw(a2), '#b98d45'));
    for (const x of [-0.62, 0, 0.62]) {
      l.push(P(cyl(0.09, 0.2, 0.36, 8), '#eccf86', x, 0.5, zr), P(cyl(0.12, 0.13, 0.05, 8), '#b98d45', x, 0.6, zr));
    }
    for (const s of [-1, 1]) {
      l.push(P(cyl(0.05, 0.06, 1.12, 7), N, s * 1.2, 0.6, zr), P(cyl(0.1, 0.11, 0.1, 7), '#8f887c', s * 1.2, 0.1, zr));
    }
    l.push(P(box(2.56, 0.08, 0.08), N, 0, 1.17, zr - 0.02));
    for (const [x, z, s] of [
      [-1.36, -0.55, 1.6],
      [1.36, -0.55, 1.6],
      [-0.9, -1.24, 1.8],
      [0.9, -1.24, 1.8],
      [-1.22, 1.0, 1],
      [1.22, 1.0, 1],
    ]) {
      l.push(...pine(x, 0.03, z, s, s > 1.2 ? '#38905a' : '#4aa86a'));
    }
    return l;
  },
  // 道後温泉 本館：かさなる やね・こうしの まど・赤い ガラスの 太鼓の へやと 白さぎ・ゆげ
  matsuyama() {
    const W = '#fff0d2';
    const N = '#8a5f3c';
    const R = '#66788e';
    const E = '#d5dee6';
    const l = [P(flat(circle(1.6), 0.06), '#e6dcc4'), P(flat(circle(1.45), 0.07), '#efe7d3')];
    const floor = (x, z, w, d, y, h, n) => {
      l.push(
        P(box(w, h, d), N, x, y + h / 2, z),
        P(box(w * 0.94, h * 0.56, 0.02), W, x, y + h * 0.5, z + d / 2 + 0.005),
      );
      for (let i = 0; i < n; i++) {
        l.push(P(box(0.028, h * 0.56, 0.02), N, x + ((i + 0.5) / n - 0.5) * w * 0.94, y + h * 0.5, z + d / 2 + 0.014));
      }
      l.push(
        P(box(0.02, h * 0.56, d * 0.8), W, x + w / 2 + 0.005, y + h * 0.5, z),
        P(box(0.02, h * 0.56, d * 0.8), W, x - w / 2 - 0.005, y + h * 0.5, z),
      );
    };
    const rf = (x, z, w, d, y, h, top) =>
      l.push(roof(w, d, h, y, R, z, x, top), roof(w + 0.05, d + 0.05, 0.03, y - 0.015, E, z, x, 1));
    floor(-0.1, -0.2, 1.9, 1.1, 0.06, 0.44, 9);
    rf(-0.1, -0.2, 2.2, 1.42, 0.5, 0.17, 0.8);
    floor(-0.16, -0.26, 1.42, 0.84, 0.62, 0.36, 7);
    rf(-0.16, -0.26, 1.74, 1.16, 0.98, 0.16, 0.74);
    floor(-0.2, -0.3, 0.92, 0.6, 1.1, 0.32, 5);
    rf(-0.2, -0.3, 1.26, 0.96, 1.42, 0.16, 0.62);
    l.push(
      P(tri(0.62, 0.28, 0.86), R, -0.2, 1.55, -0.3, { ry: Math.PI / 2 }),
      P(box(0.92, 0.05, 0.08), E, -0.2, 1.83, -0.3),
      ...[-1, 1].map((s) => P(tri(0.42, 0.18, 0.02), W, -0.2 + s * 0.432, 1.58, -0.3, { ry: Math.PI / 2 })),
    );
    // 上の 太鼓の へや（赤い ガラス）と 白さぎ
    l.push(
      P(box(0.4, 0.08, 0.4), N, -0.2, 1.86, -0.3),
      P(box(0.3, 0.26, 0.3), '#ff4f3a', -0.2, 2.02, -0.3),
      ...[-1, 1].flatMap((a) =>
        [-1, 1].map((b) => P(box(0.045, 0.28, 0.045), '#fffaf0', -0.2 + a * 0.15, 2.02, -0.3 + b * 0.15)),
      ),
      P(box(0.31, 0.025, 0.31), '#fffaf0', -0.2, 2.03, -0.3),
      roof(0.54, 0.54, 0.2, 2.16, R, -0.3, -0.2, 0.16),
      roof(0.56, 0.56, 0.025, 2.15, E, -0.3, -0.2, 1),
    );
    {
      const x = -0.2;
      const z = -0.3;
      const y = 2.36;
      l.push(
        P(cyl(0.012, 0.012, 0.12, 4), '#5d6b7a', x, y + 0.04, z),
        P(sph(0.085, 7, 5), '#ffffff', x, y + 0.16, z, { s: [1.5, 0.85, 0.8], rz: 0.35 }),
        P(frus(0.02, 0.09, 0.14, 0.02, 0.05), '#ffffff', x - 0.13, y + 0.11, z, { rz: 1.9 }),
        bar([x + 0.09, y + 0.19, z], [x + 0.13, y + 0.35, z], 0.045, '#ffffff', 0.035),
        P(ico(0.042), '#ffffff', x + 0.14, y + 0.37, z),
        P(cone(0.018, 0.1, 4), '#ffb52e', x + 0.21, y + 0.36, z, { rz: -1.6 }),
      );
    }
    // 右の べつの たてもの（やねの むきが ちがう）
    floor(1.0, 0.02, 0.56, 0.84, 0.06, 0.66, 3);
    rf(1.0, 0.02, 0.82, 1.1, 0.72, 0.12, 0.76);
    l.push(
      P(tri(0.58, 0.3, 0.84), R, 1.0, 0.82, 0.02),
      P(tri(0.4, 0.2, 0.02), W, 1.0, 0.84, 0.445),
      P(box(0.07, 0.05, 0.9), E, 1.0, 1.12, 0.02),
    );
    // げんかん：まるい やねと のれん
    l.push(
      P(box(0.7, 0.4, 0.34), N, -0.2, 0.26, 0.5),
      P(box(0.52, 0.18, 0.02), '#2f62c4', -0.2, 0.34, 0.68),
      P(cyl(0.06, 0.06, 0.02, 8).rotateX(Math.PI / 2), '#ffffff', -0.2, 0.34, 0.69),
      P(box(0.5, 0.16, 0.02), '#4a3222', -0.2, 0.15, 0.675),
      hafu(0.98, 0.26, 0.5, E, -0.2, 0.465, 0.54),
      hafu(1.02, 0.3, 0.46, R, -0.2, 0.475, 0.53),
    );
    for (const s of [-1, 1]) {
      l.push(P(sph(0.065, 7, 5), '#ffd98a', -0.2 + s * 0.42, 0.36, 0.72, { s: [0.85, 1.25, 0.85] }));
    }
    // 足湯と ゆげ
    l.push(
      P(cyl(0.34, 0.36, 0.1, 10), '#b7b0a4', 0.82, 0.1, 0.98),
      P(cyl(0.28, 0.28, 0.02, 10), '#6fd3ea', 0.82, 0.155, 0.98),
    );
    for (const [x, y, z, r] of [
      [0.76, 0.3, 0.98, 0.08],
      [0.9, 0.44, 0.96, 0.1],
      [0.82, 0.62, 0.94, 0.07],
      [-0.98, 1.0, -0.6, 0.12],
      [-1.08, 1.24, -0.62, 0.15],
      [-0.96, 1.5, -0.64, 0.11],
    ]) {
      l.push(P(ico(r), '#ffffff', x, y, z));
    }
    l.push(P(cyl(0.06, 0.08, 0.4, 6), '#b7b0a4', -0.98, 0.74, -0.6));
    for (const [x, z, s] of [
      [-1.26, 0.6, 1.05],
      [-0.86, 1.02, 0.7],
      [1.36, -0.62, 1.1],
      [0.28, 1.2, 0.65],
    ]) {
      l.push(...tree(x, 0.05, z, s));
    }
    l.push(...pine(-1.36, 0.04, -0.5, 1.2));
    return l;
  },
  // 長崎の めがね橋：石の アーチが 2つ。水に うつると めがね
  nagasaki() {
    const S = '#c3bcae';
    const D = '#9a9386';
    const l = [P(cyl(1.6, 1.7, 0.56, 28), '#a9a294', 0, -0.285, 0), P(flat(circle(1.6), 0.03), '#4fb4ea')];
    const r = 0.46;
    const cx = 0.53;
    const zf = 0.02;
    const dp = 0.56;
    const top = (x) => 0.86 - (x / 1.3) ** 2 * 0.24;
    const arc = (k, n = 12) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = Math.PI - (i / n) * Math.PI;
        return [k * cx + Math.cos(a) * r, 0.1 + Math.sin(a) * r];
      });
    const deck = Array.from({ length: 13 }, (_, i) => {
      const x = 1.3 - (i / 12) * 2.6;
      return [x, top(x)];
    });
    const body = [
      [-1.3, 0],
      ...arc(-1).flatMap((p, i) => (i === 0 ? [[p[0], 0], p] : i === 12 ? [p, [p[0], 0]] : [p])),
      ...arc(1).flatMap((p, i) => (i === 0 ? [[p[0], 0], p] : i === 12 ? [p, [p[0], 0]] : [p])),
      [1.3, 0],
      ...deck,
    ];
    l.push(P(new THREE.ExtrudeGeometry(shp(body), { depth: dp, bevelEnabled: false }), S, 0, 0.03, zf - dp));
    for (const k of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const a = ((i + 0.5) / 11) * Math.PI;
        l.push(
          P(
            box(0.1, 0.128, 0.05),
            i % 2 ? '#ded7c8' : '#aaa294',
            k * cx + Math.cos(a) * (r + 0.045),
            0.13 + Math.sin(a) * (r + 0.045),
            zf + 0.012,
            { rz: a },
          ),
        );
      }
    }
    for (const z of [zf - 0.03, zf - dp + 0.03]) {
      for (let i = 0; i < 8; i++) {
        const x = -1.3 + (i / 8) * 2.6;
        const x2 = x + 0.325;
        l.push(bar([x, top(x) + 0.15, z], [x2, top(x2) + 0.15, z], 0.06, '#d6cfc0'));
        if (i) l.push(P(box(0.07, 0.22, 0.07), D, x, top(x) + 0.12, z));
      }
    }
    // 水に うつった かげ（前の 水面に さかさの 形。すきまが めがねの レンズ）
    const k = 1.25;
    const un = (g, c, x, y, z) => l.push(P(g.scale(1, k, 1).rotateX(Math.PI / 2), c, x, y, z));
    un(
      new THREE.ShapeGeometry(shp([[-1.18, 0], [1.18, 0], ...deck.slice(1, 12).map(([x, y]) => [x * 0.92, y])])),
      '#8fa9b0',
      0,
      0.045,
      zf + 0.03,
    );
    for (const s of [-1, 1]) {
      un(new THREE.CircleGeometry(r + 0.1, 14, 0, Math.PI), '#d5ddd6', s * cx, 0.052, zf + 0.03);
      un(new THREE.CircleGeometry(r, 14, 0, Math.PI), '#4fb4ea', s * cx, 0.059, zf + 0.03);
    }
    // 川岸の 石がき・木・とび石・ハートの 石
    for (const s of [-1, 1]) {
      const b = circle(1.6, 40).filter(([x]) => x * s > 1.0);
      const o = b.sort((p, q) => p[1] - q[1]);
      l.push(P(flat(o, 0.62), '#b4ac9d'), P(flat(o, 0.05), '#8ed37a', 0, 0.62, 0));
    }
    l.push(
      P(box(0.42, 0.03, 0.5), '#e6dcc2', 1.28, 0.665, zf - 0.28),
      P(box(0.42, 0.03, 0.5), '#e6dcc2', -1.28, 0.665, zf - 0.28),
    );
    for (const x of [-0.75, -0.38, 0, 0.38, 0.75]) l.push(P(cyl(0.1, 0.11, 0.09, 7), '#d6cfc0', x, 0.07, 1.22));
    for (const [x, z] of [
      [-0.3, 1.42],
      [0.5, -0.95],
      [-0.45, -1.15],
      [0.1, -1.35],
    ]) {
      l.push(P(box(0.32, 0.012, 0.035), '#ffffff', x, 0.04, z));
    }
    l.push(
      P(
        new THREE.ExtrudeGeometry(
          shp([
            [0, -0.1],
            [0.1, 0.02],
            [0.085, 0.085],
            [0.04, 0.095],
            [0, 0.055],
            [-0.04, 0.095],
            [-0.085, 0.085],
            [-0.1, 0.02],
          ]),
          { depth: 0.03, bevelEnabled: false },
        ),
        '#ff8fa3',
        -0.985,
        0.36,
        0.72,
        { ry: Math.PI / 2 },
      ),
    );
    for (const [x, z, s, c] of [
      [-1.24, 0.6, 1.15, '#7ccf5e'],
      [1.26, 0.55, 1.25, '#59b35a'],
      [-1.22, -0.72, 1.2, '#59b35a'],
      [1.2, -0.8, 1.1, '#7ccf5e'],
    ]) {
      l.push(...tree(x, 0.64, z, s, c));
    }
    return l;
  },

  // 万里の長城：山の 尾根を うねる かべと 見はり台
  beijing() {
    seed = 9;
    const l = [P(rough(frus(1.9, 3.1, 0.34, 1.6, 2.7), 0.14), '#86c56c', 0, 0.16, 0)];
    for (const [x, z, r, h] of [
      [-0.85, -0.45, 0.85, 1.0],
      [0.1, -0.2, 0.8, 0.72],
      [0.95, -0.55, 0.8, 1.3],
      [-0.2, 0.7, 0.75, 0.5],
      [1.05, 0.5, 0.6, 0.5],
    ]) {
      l.push(P(rough(cone(r, h, 9), 0.1), h > 0.9 ? '#6fae5c' : '#7cbd63', x, h / 2 + 0.24, z));
    }
    const path = [
      [-1.35, 0.42, 0.55],
      [-1.05, 0.86, 0.1],
      [-0.72, 1.12, -0.28],
      [-0.3, 0.86, -0.12],
      [0.06, 0.82, 0.04],
      [0.42, 0.94, -0.18],
      [0.8, 1.32, -0.42],
      [1.12, 1.08, -0.2],
      [1.36, 0.62, 0.3],
    ];
    for (let i = 0; i + 1 < path.length; i++) {
      const a = new THREE.Vector3(...path[i]);
      const b = new THREE.Vector3(...path[i + 1]);
      const n = 4;
      for (let k = 0; k < n; k++) {
        const p = a.clone().lerp(b, (k + 0.5) / n);
        const ry = Math.atan2(b.x - a.x, b.z - a.z);
        const len = a.distanceTo(b) / n;
        l.push(P(box(0.2, 0.62, len * 1.12), k % 2 ? '#dcc9a2' : '#d2bd93', p.x, p.y - 0.12, p.z, { ry }));
        for (const s of [-1, 1]) {
          l.push(
            P(
              box(0.045, 0.1, len * 0.55),
              '#c2ab7f',
              p.x + Math.cos(ry) * 0.09 * s,
              p.y + 0.24,
              p.z - Math.sin(ry) * 0.09 * s,
              { ry },
            ),
          );
        }
      }
    }
    for (const [i, s] of [
      [0, 0.85],
      [2, 1.05],
      [4, 0.9],
      [6, 1.15],
      [8, 0.85],
    ]) {
      const [x, y, z] = path[i];
      l.push(
        P(frus(0.36, 0.42, 0.72), '#cdb88c', x, y + 0.05, z, { s }),
        P(box(0.44, 0.06, 0.44), '#b9a272', x, y + 0.42 * s, z, { s }),
        ...[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
          [0, 1],
          [0, -1],
        ].map(([a, b]) => P(box(0.1, 0.1, 0.1), '#cdb88c', x + a * 0.17 * s, y + 0.5 * s, z + b * 0.17 * s, { s })),
        P(box(0.1, 0.16, 0.02), '#5d4a35', x, y + 0.12 * s, z + 0.205 * s, { s }),
      );
    }
    for (const [x, y, z] of [
      [-1.2, 0.25, 1.0],
      [0.3, 0.42, 1.05],
      [-0.75, 0.3, 1.2],
      [1.45, 0.25, 0.8],
      [-1.55, 0.2, -0.2],
      [0.75, 0.3, 1.15],
    ]) {
      l.push(...pine(x, y, z, 1));
    }
    return l;
  },
  // エッフェル塔：4本の 足が 上で 1本に なる 鉄の 塔
  paris() {
    const C = '#a8744a';
    const D = '#8a5c38';
    const l = [
      P(
        flat(
          [
            [-1.3, -1.3],
            [1.3, -1.3],
            [1.3, 1.3],
            [-1.3, 1.3],
          ],
          0.05,
        ),
        '#a5dc7c',
      ),
      P(box(0.5, 0.07, 2.6), '#f0e3c0', 0, 0.035, 0),
      P(box(2.6, 0.068, 0.5), '#f0e3c0', 0, 0.035, 0),
    ];
    const w = (y) => 0.05 + 0.92 * Math.exp(-y * 0.92);
    const Y = [0.08, 0.45, 0.85, 1.25, 1.7, 2.2, 2.75, 3.35, 4.0]; // 外の はばの 半分
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      for (let i = 0; i + 1 < Y.length; i++) {
        const a = w(Y[i]);
        const b = w(Y[i + 1]);
        const t = 0.26 * Math.exp(-Y[i] * 0.42) + 0.035;
        const t2 = 0.26 * Math.exp(-Y[i + 1] * 0.42) + 0.035;
        if (i < 4) {
          l.push(
            bar(
              [sx * (a - t * 0.4), Y[i], sz * (a - t * 0.4)],
              [sx * (b - t2 * 0.4), Y[i + 1], sz * (b - t2 * 0.4)],
              t,
              i % 2 ? C : '#b58054',
              t2,
            ),
          );
        }
      }
    }
    for (let i = 4; i + 1 < Y.length; i++) {
      l.push(
        P(frus(w(Y[i + 1]) * 2, w(Y[i]) * 2, Y[i + 1] - Y[i]), i % 2 ? '#b58054' : C, 0, (Y[i] + Y[i + 1]) / 2, 0),
      );
    }
    for (let i = 4; i + 1 < Y.length; i++) {
      for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const a = w(Y[i]) * 0.9;
        const b = w(Y[i + 1]) * 0.9;
        const k = (x, y, z) => [x * Math.cos(r) + z * Math.sin(r), y, z * Math.cos(r) - x * Math.sin(r)];
        l.push(
          bar(k(-a, Y[i], a * 1.13), k(b, Y[i + 1], b * 1.13), 0.03, D),
          bar(k(a, Y[i], a * 1.13), k(-b, Y[i + 1], b * 1.13), 0.03, D),
        );
      }
    }
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      l.push(
        P(new THREE.TorusGeometry(0.56, 0.04, 5, 14, Math.PI), D, Math.sin(r) * 0.72, 0.18, Math.cos(r) * 0.72, {
          ry: r,
        }),
      );
    }
    l.push(
      P(box(1.24, 0.12, 1.24), D, 0, 0.88, 0),
      P(box(1.32, 0.05, 1.32), '#c79a63', 0, 0.96, 0),
      P(box(0.64, 0.1, 0.64), D, 0, 1.72, 0),
      P(box(0.72, 0.045, 0.72), '#c79a63', 0, 1.79, 0),
      P(box(0.24, 0.12, 0.24), D, 0, 4.04, 0),
      P(box(0.28, 0.04, 0.28), '#c79a63', 0, 4.11, 0),
      P(cyl(0.06, 0.09, 0.2, 8), C, 0, 4.22, 0),
      P(cyl(0.012, 0.035, 0.5, 6), D, 0, 4.55, 0),
    );
    for (const [x, z] of [
      [-1.1, 0.55],
      [-1.1, 1.05],
      [1.1, 0.55],
      [1.1, 1.05],
      [-1.1, -0.7],
      [1.1, -0.7],
      [-0.6, 1.12],
      [0.6, 1.12],
    ]) {
      l.push(...tree(x, 0.04, z, 0.78));
    }
    return l;
  },
  // ピラミッドと スフィンクス
  cairo() {
    const l = [P(flat(circle(1.75), 0.05), '#f2d48c')];
    const A = '#e8c274';
    const B = '#dcb263';
    const pyr = (x, z, w, h, n, cap) => {
      for (let i = 0; i < n; i++) {
        const a = 1 - i / n;
        const b = 1 - (i + 1) / n;
        const c = cap && i >= n - 2;
        l.push(P(frus(w * (b + 0.02), w * a, h / n), c ? '#fff3d6' : i % 2 ? A : B, x, 0.04 + (h / n) * (i + 0.5), z));
      }
    };
    pyr(-0.55, -0.5, 1.75, 1.42, 9, false);
    pyr(0.72, -0.72, 1.25, 1.06, 8, true);
    pyr(1.32, 0.1, 0.62, 0.48, 5, false);
    const S = '#d9a85a';
    const X = 0.2;
    const Z = 0.72;
    l.push(
      P(box(0.42, 0.24, 1.0), '#e3bf7c', X, 0.14, Z - 0.05),
      P(sph(0.21, 9, 7), S, X, 0.36, Z - 0.32, { s: [0.95, 0.85, 1.6] }),
      P(box(0.36, 0.3, 0.32), S, X, 0.4, Z + 0.12),
      ...[-1, 1].map((s) => P(box(0.11, 0.1, 0.5), S, X + s * 0.13, 0.31, Z + 0.44)),
      P(frus(0.3, 0.46, 0.36, 0.22, 0.28), '#e9c678', X, 0.68, Z + 0.14),
      P(box(0.24, 0.27, 0.2), '#edc98a', X, 0.71, Z + 0.24),
      P(frus(0.2, 0.32, 0.1, 0.2, 0.3), '#d9a85a', X, 0.9, Z + 0.16),
      ...[-1, 1].flatMap((s) => [
        P(box(0.05, 0.03, 0.01), '#5d4a35', X + s * 0.06, 0.76, Z + 0.345),
        P(box(0.07, 0.3, 0.05), '#c9954a', X + s * 0.18, 0.62, Z + 0.24),
      ]),
      P(box(0.035, 0.07, 0.03), '#d9a85a', X, 0.71, Z + 0.35),
      P(box(0.09, 0.02, 0.01), '#a8744a', X, 0.64, Z + 0.345),
    );
    l.push(...palm(-1.05, 0.04, 0.75, 1.25), ...palm(-0.8, 0.04, 1.05, 1), ...palm(1.2, 0.04, 0.95, 1.1));
    return l;
  },
  // 自由の女神：星の 形の 台・たいまつ・7本の とげの かんむり
  newyork() {
    const G = '#79c9ae';
    const g2 = '#5fb396';
    const S = '#e6d6b4';
    const l = [
      P(flat(circle(1.42), 0.1), '#8fd07a'),
      P(flat(circle(1.55), 0.06), '#d9cfb8'),
      P(flat(star(11, 1.08, 0.86), 0.34), '#cdbb95'),
      P(frus(0.74, 0.92, 0.36), S, 0, 0.5, 0),
      P(frus(0.6, 0.7, 0.7), '#efe2c4', 0, 1.0, 0),
      P(box(0.76, 0.09, 0.76), S, 0, 1.38, 0),
      ...[-1, 1].flatMap((s) => [
        P(box(0.09, 0.42, 0.02), '#b3a17c', s * 0.15, 1.0, 0.335),
        P(box(0.02, 0.42, 0.09), '#b3a17c', 0.335 * s, 1.0, 0),
      ]),
    ];
    l.push(
      P(cyl(0.19, 0.36, 1.1, 10), G, 0, 1.96, 0),
      P(cyl(0.2, 0.22, 0.42, 10), G, 0, 2.62, 0, { s: [1.12, 1, 0.9] }),
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      l.push(
        bar(
          [Math.sin(a) * 0.355, 1.43, Math.cos(a) * 0.355],
          [Math.sin(a) * 0.2, 2.5, Math.cos(a) * 0.2],
          0.075,
          i % 2 ? g2 : '#8bd6bd',
          0.04,
        ),
      );
    }
    l.push(
      bar([-0.22, 2.78, 0.18], [0.24, 2.2, 0.27], 0.12, '#8bd6bd'),
      P(cyl(0.07, 0.08, 0.14, 8), G, 0, 2.88, 0),
      P(sph(0.165, 10, 9), G, 0, 3.04, 0.01, { s: [0.92, 1.12, 0.98] }),
      P(cyl(0.175, 0.17, 0.06, 12), g2, 0, 3.14, 0),
      P(sph(0.13, 8, 6), g2, 0, 3.1, -0.08),
      ...[-1, 1].map((s) => P(box(0.035, 0.018, 0.01), '#3b6f5e', s * 0.055, 3.05, 0.165)),
      P(box(0.025, 0.06, 0.035), g2, 0, 3.02, 0.17),
    );
    for (let i = 0; i < 7; i++) {
      const a = -1.32 + i * 0.44;
      l.push(P(cone(0.026, 0.27, 5), '#8bd6bd', Math.sin(a) * 0.27, 3.17 + Math.cos(a) * 0.17, 0.03, { rz: -a }));
    }
    l.push(
      bar([-0.2, 2.76, 0], [-0.4, 3.18, 0.03], 0.13, G, 0.1),
      bar([-0.4, 3.16, 0.03], [-0.36, 3.62, 0.03], 0.1, G, 0.07),
      P(cyl(0.1, 0.045, 0.15, 8), g2, -0.36, 3.68, 0.03),
      P(sph(0.1, 8, 7), '#ffd23f', -0.36, 3.85, 0.03, { s: [0.85, 1.35, 0.85] }),
      P(cone(0.05, 0.14, 6), '#ff9a3d', -0.36, 4.0, 0.03),
    );
    l.push(
      bar([0.21, 2.74, 0.02], [0.31, 2.4, 0.18], 0.11, G),
      P(box(0.2, 0.32, 0.06), '#a5e3cd', 0.31, 2.44, 0.24, { rx: -0.2, rz: 0.12 }),
    );
    for (const [x, z] of [
      [-1.15, 0.5],
      [1.15, 0.5],
      [-1.1, -0.55],
      [1.12, -0.5],
      [-0.62, 1.12],
      [0.62, 1.12],
    ]) {
      l.push(...tree(x, 0.08, z, 0.75));
    }
    return l;
  },
  // モアイ：石の 台に ならぶ
  easterisland() {
    seed = 3;
    const l = [
      P(flat(circle(1.6), 0.08), '#9fd67a'),
      P(rough(frus(2.5, 2.8, 0.22, 0.62, 0.9), 0.06), '#8b857c', 0, 0.18, -0.15),
      P(rough(frus(2.7, 2.9, 0.1, 0.5, 0.7), 0.05), '#a39c91', 0, 0.1, 0.42),
    ];
    const moai = (x, z, s, c, hat) => {
      const y0 = 0.28;
      const a = (g, cc, dx, y, dz, o = {}) =>
        l.push(
          P(g, cc, x + dx * s, y0 + y * s, z + dz * s, {
            ...o,
            s: o.s ? (Array.isArray(o.s) ? o.s.map((v) => v * s) : o.s * s) : s,
          }),
        );
      const d = '#6f6a63';
      a(frus(0.4, 0.46, 0.56, 0.26, 0.32), c, 0, 0.28, 0);
      a(box(0.09, 0.44, 0.2), c, -0.24, 0.28, 0.02);
      a(box(0.09, 0.44, 0.2), c, 0.24, 0.28, 0.02);
      a(box(0.3, 0.05, 0.05), d, 0, 0.1, 0.17);
      a(frus(0.32, 0.36, 0.62, 0.26, 0.3), c, 0, 0.86, 0.03);
      a(box(0.34, 0.08, 0.1), c, 0, 1.03, 0.17);
      a(frus(0.07, 0.12, 0.3, 0.05, 0.13), c, 0, 0.86, 0.2);
      a(box(0.19, 0.05, 0.08), c, 0, 0.67, 0.17);
      a(box(0.17, 0.018, 0.03), d, 0, 0.7, 0.2);
      a(frus(0.26, 0.22, 0.12, 0.12, 0.1), c, 0, 0.59, 0.14);
      for (const q of [-1, 1]) {
        a(box(0.09, 0.055, 0.02), '#4d4943', q * 0.095, 0.965, 0.178);
        a(box(0.05, 0.38, 0.12), c, q * 0.2, 0.84, 0.0);
      }
      if (hat) {
        a(cyl(0.2, 0.22, 0.2, 10), '#b5523b', 0, 1.27, 0.02);
        a(cyl(0.1, 0.13, 0.08, 8), '#a3452f', 0, 1.41, 0.02);
      }
    };
    moai(-1.05, -0.15, 0.98, '#9a948a');
    moai(-0.52, -0.15, 1.12, '#a7a196', true);
    moai(0.03, -0.15, 1.24, '#9a948a');
    moai(0.58, -0.15, 1.08, '#aaa499');
    moai(1.09, -0.15, 0.95, '#979187');
    for (const [x, z, r] of [
      [-0.9, 0.95, 0.09],
      [0.5, 1.15, 0.11],
      [1.2, 0.8, 0.08],
      [-0.3, 1.25, 0.07],
    ]) {
      l.push(P(rough(ico(r), 0.03), '#8b857c', x, 0.1, z));
    }
    l.push(...palm(-1.25, 0.06, 0.62, 1), ...palm(1.38, 0.06, -0.55, 1.15));
    return l;
  },
  // 海べの オペラハウス：ヨットの ほ・貝がらの ような 白い 屋根
  sydney() {
    const l = [
      P(
        flat(
          [
            [-1.35, -1.25],
            [1.15, -1.25],
            [1.3, 0.7],
            [0.75, 1.5],
            [-0.75, 1.5],
            [-1.35, 0.7],
          ],
          0.2,
        ),
        '#d9a58c',
      ),
      P(
        flat(
          [
            [-1.35, -1.25],
            [1.15, -1.25],
            [1.3, 0.7],
            [0.75, 1.5],
            [-0.75, 1.5],
            [-1.35, 0.7],
          ],
          0.56,
        ).translate(0, -0.56, 0),
        '#c99480',
      ),
      P(
        flat(
          [
            [-1.2, -1.1],
            [1.02, -1.1],
            [1.14, 0.62],
            [0.66, 1.28],
            [-0.66, 1.28],
            [-1.2, 0.62],
          ],
          0.3,
        ),
        '#e8c0a8',
      ),
      P(box(1.5, 0.08, 0.18), '#f3d9c8', 0, 0.12, -1.3),
    ];
    for (let i = 0; i < 4; i++) l.push(P(box(1.3, 0.06, 0.09), '#f3d9c8', -0.05, 0.04 + i * 0.07, -1.52 + i * 0.09));
    // 貝がら 1まい：足もと（左右）から、後ろ → 先へ のびる むね（背）へ、ふくらんだ 面を はる
    const shell = (x, z, s, dir = 1, tilt = 0) => {
      const pos = [];
      const N = 9;
      const M = 6;
      const V = (u, v, sd) => {
        const a = u * 1.42;
        const rx = 0;
        const ry = 0.1 + Math.sin(a) * 1.02;
        const rz = -0.62 + (1 - Math.cos(a)) * 1.12;
        const fx = 0.46 * sd;
        const fy = 0;
        const fz = -0.34 + u * 0.3;
        const b = Math.sin(v * Math.PI) * 0.2;
        const k = v ** 0.86;
        return [fx + (rx - fx) * k + sd * b * 0.95, fy + (ry - fy) * k + b * 0.35, fz + (rz - fz) * k - b * 0.12];
      };
      for (const sd of [-1, 1]) {
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < M; j++) {
            const q = [
              V(i / N, j / M, sd),
              V((i + 1) / N, j / M, sd),
              V((i + 1) / N, (j + 1) / M, sd),
              V(i / N, (j + 1) / M, sd),
            ];
            for (const k of sd > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[k]);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      const ry = (dir > 0 ? 0 : Math.PI) + tilt;
      l.push(P(g, '#ffffff', x, 0.3, z, { s, ry }));
      const gl = new THREE.BufferGeometry();
      const gp = [];
      const F = [
        [V(0.72, 0, -1), V(0.72, 0, 1)],
        ...[0.2, 0.45, 0.7, 0.95].map((t) => [V(0.72, t, -1), V(0.72, t, 1)]),
      ];
      for (let i = 0; i + 1 < F.length; i++) {
        gp.push(...F[i][0], ...F[i][1], ...F[i + 1][1], ...F[i][0], ...F[i + 1][1], ...F[i + 1][0]);
      }
      gl.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
      gl.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(gp.length), 3));
      gl.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((gp.length / 3) * 2), 2));
      l.push(P(gl, '#7a5a52', x, 0.3, z, { s, ry }));
    };
    shell(-0.52, 0.56, 0.98, 1, 0.06);
    shell(-0.55, 0.02, 1.22, 1, 0.06);
    shell(-0.58, -0.4, 0.8, -1, 0.06);
    shell(0.5, 0.52, 0.82, 1, -0.08);
    shell(0.52, 0.06, 1.0, 1, -0.08);
    shell(0.54, -0.32, 0.68, -1, -0.08);
    shell(0.86, -0.9, 0.42, 1, -0.2);
    shell(0.84, -0.98, 0.36, -1, -0.2);
    for (const [x, z, c] of [
      [1.62, 0.55, '#ffffff'],
      [-1.2, 1.55, '#ffd23f'],
    ]) {
      l.push(
        P(frus(0.16, 0.07, 0.09, 0.42, 0.26), '#ff6b6b', x, 0.05, z),
        P(tri(0.26, 0.42, 0.015), c, x, 0.12, z, { ry: 1.1 }),
      );
    }
    return l.map((g) => g.rotateY(-1.12));
  },
  // マチュピチュ：とがった 山・だんだん畑・石の いえ・ラマ
  cusco() {
    seed = 17;
    const l = [
      P(rough(cyl(1.5, 1.74, 0.3, 13), 0.08), '#7cbd63', 0, 0.13, 0),
      P(rough(cyl(0.4, 0.72, 0.9, 9), 0.14), '#6aa95c', -0.3, 0.95, -0.95),
      P(rough(cyl(0.2, 0.4, 0.66, 8), 0.12), '#5f9a58', -0.32, 1.7, -0.98),
      P(rough(cone(0.21, 0.32, 7), 0.07), '#78b566', -0.33, 2.15, -0.98),
      P(rough(cyl(0.16, 0.5, 0.95, 7), 0.12), '#74b264', 0.5, 0.92, -1.05),
      P(rough(cyl(0.13, 0.42, 0.7, 7), 0.1), '#74b264', -1.0, 0.85, -0.8),
      P(rough(frus(0.2, 0.3, 0.6, 0.1, 0.16), 0.08), '#a39a86', -0.2, 1.5, -0.66),
    ];
    const ST = '#c9c1b1';
    const S2 = '#aca496';
    // だんだん畑（右の 前へ おりる）と 広場
    for (let i = 0; i < 6; i++) {
      const y = 1.0 - i * 0.14;
      const z = i * 0.2;
      const w = 1.44 - i * 0.12;
      l.push(
        P(box(w, 0.24, 0.42), i % 2 ? S2 : ST, 0.5, y - 0.12, z),
        P(box(w - 0.02, 0.03, 0.4), i % 2 ? '#8fdc6a' : '#a4e57c', 0.5, y + 0.005, z),
      );
    }
    l.push(
      P(rough(frus(1.9, 2.3, 0.62, 0.6, 1.1), 0.06), '#8a9c6e', 0, 0.58, -0.36),
      P(box(1.14, 0.06, 0.94), '#93df70', -0.52, 0.9, 0.0),
      P(box(1.2, 0.3, 0.06), ST, -0.52, 0.78, 0.5),
      ...[0, 1, 2].flatMap((i) => [
        P(box(1.2 - i * 0.16, 0.24, 0.24), i % 2 ? ST : S2, -0.5 + i * 0.06, 0.61 - i * 0.14, 0.62 + i * 0.2),
        P(
          box(1.18 - i * 0.16, 0.03, 0.22),
          i % 2 ? '#8fdc6a' : '#a4e57c',
          -0.5 + i * 0.06,
          0.735 - i * 0.14,
          0.62 + i * 0.2,
        ),
      ]),
    );
    // 石の いえ（やねは ない。三角の かべが のこる）
    const home = (x, y, z, w, d, ry) => {
      const h = [
        P(box(w, 0.2, 0.05), ST, 0, 0.1, d / 2),
        P(box(w, 0.2, 0.05), S2, 0, 0.1, -d / 2),
        ...[-1, 1].flatMap((s) => [
          P(box(0.05, 0.2, d), ST, (s * w) / 2, 0.1, 0),
          P(tri(d, 0.19, 0.05), '#ddd6c8', (s * w) / 2, 0.2, 0, { ry: Math.PI / 2 }),
        ]),
        P(box(0.08, 0.13, 0.02), '#5d564b', 0, 0.075, d / 2 + 0.022),
        P(box(w * 0.94, 0.02, d * 0.94), '#8a7f6e', 0, 0.02, 0),
      ];
      h.forEach((g) => l.push(g.rotateY(ry).translate(x, y, z)));
    };
    home(-0.82, 0.93, 0.24, 0.4, 0.3, 0.1);
    home(-0.3, 0.93, 0.26, 0.36, 0.28, -0.05);
    home(-0.86, 0.93, -0.18, 0.36, 0.28, 0.05);
    home(0.3, 1.0, -0.34, 0.44, 0.3, 0);
    home(0.86, 1.0, -0.36, 0.4, 0.3, -0.1);
    home(-0.36, 0.93, -0.2, 0.34, 0.26, 0.1);
    l.push(
      P(box(1.5, 0.24, 0.5), '#8a9c6e', 0.58, 0.88, -0.36),
      P(box(1.46, 0.03, 0.48), '#93df70', 0.58, 0.995, -0.36),
    );
    for (let i = 0; i < 6; i++) l.push(P(box(0.16, 0.06, 0.12), '#e6dfd0', -0.02, 0.9 - i * 0.1, 0.36 + i * 0.13));
    // ラマ
    {
      const L = '#fff6e6';
      const b = 0.3;
      const x0 = -0.78;
      const h = [
        P(sph(0.15, 8, 6), L, 0, 0.3, 0, { s: [0.85, 0.9, 1.4] }),
        ...[-1, 1].flatMap((s) => [-0.11, 0.11].map((z) => P(box(0.05, 0.22, 0.05), '#efe0c6', s * 0.07, 0.1, z))),
        bar([0, 0.34, 0.15], [0, 0.64, 0.22], 0.11, L, 0.09),
        P(box(0.11, 0.12, 0.17), L, 0, 0.67, 0.26),
        P(box(0.07, 0.05, 0.03), '#6b4a30', 0, 0.65, 0.35),
        ...[-1, 1].flatMap((s) => [
          P(cone(0.025, 0.1, 4), L, s * 0.035, 0.77, 0.21),
          P(box(0.02, 0.025, 0.025), '#1f2737', s * 0.057, 0.69, 0.29),
        ]),
        P(box(0.27, 0.05, 0.2), '#ff5d7a', 0, 0.42, 0),
        P(box(0.275, 0.04, 0.06), '#ffd23f', 0, 0.425, 0),
        P(ico(0.06), L, 0, 0.36, -0.22),
      ];
      h.forEach((g) => l.push(g.scale(1.15, 1.15, 1.15).rotateY(0.75).translate(x0, b, 1.1)));
    }
    for (const [x, y, z, s] of [
      [-1.42, 0.3, 0.5, 1],
      [-1.2, 0.36, 0.9, 0.8],
      [1.45, 0.3, -0.1, 0.9],
    ]) {
      l.push(...tree(x, y, z, s, '#4fae5b'));
    }
    for (const [x, y, z, r] of [
      [-1.35, 0.98, -0.5, 0.2],
      [-1.12, 0.9, -0.4, 0.15],
      [1.2, 1.1, -0.9, 0.2],
      [0.96, 1.18, -0.96, 0.16],
      [1.42, 0.66, 0.55, 0.17],
    ]) {
      l.push(P(ico(r), '#ffffff', x, y, z, { s: [1.5, 0.7, 1] }));
    }
    return l;
  },
  // ロンドンの はね橋：2つの とがった 塔・青い つり橋・まん中が ひらいて 船が 通る
  london() {
    const S = '#efe0bd';
    const T = '#d9c79c';
    const B = '#58aee6';
    const R = '#6d86a6';
    const l = [P(cyl(1.62, 1.7, 0.56, 28), '#8fc7e4', 0, -0.285, 0), P(flat(circle(1.62), 0.03), '#4fb4ea')];
    const X = 0.6;
    const dY = 0.5;
    for (const s of [-1, 1]) {
      const x = s * X;
      l.push(
        P(
          flat(
            [
              [-0.26, 0.3],
              [0, 0.52],
              [0.26, 0.3],
              [0.26, -0.3],
              [0, -0.52],
              [-0.26, -0.3],
            ].map(([a, b]) => [x + a, b]),
            0.3,
          ),
          '#b9b0a0',
        ),
        P(box(0.42, 1.36, 0.42), S, x, 0.96, 0),
        P(box(0.48, 0.05, 0.48), T, x, 0.98, 0),
        P(box(0.48, 0.05, 0.48), T, x, 1.4, 0),
        P(box(0.5, 0.06, 0.5), T, x, 1.66, 0),
        P(frus(0.05, 0.44, 0.46), R, x, 1.92, 0),
        P(cone(0.03, 0.18, 5), '#ffd23f', x, 2.22, 0),
      );
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          l.push(
            P(cyl(0.065, 0.065, 1.5, 6), '#f8edd2', x + a * 0.21, 1.03, b * 0.21),
            P(cone(0.09, 0.28, 6), R, x + a * 0.21, 1.92, b * 0.21),
            P(oct(0.034), '#ffd23f', x + a * 0.21, 2.07, b * 0.21),
          );
        }
      }
      for (const d of [-1, 1]) {
        l.push(
          P(tri(0.24, 0.24, 0.04), S, x, 1.67, d * 0.23),
          P(box(0.12, 0.2, 0.02), '#4f6b8a', x, 1.2, d * 0.215),
          P(box(0.12, 0.16, 0.02), '#4f6b8a', x, 1.54, d * 0.215),
        );
      }
      l.push(
        P(box(0.02, 0.3, 0.2), '#4a5568', x - s * 0.212, dY + 0.16, 0),
        P(box(0.02, 0.3, 0.2), '#4a5568', x + s * 0.212, dY + 0.16, 0),
      );
    }
    for (const z of [-0.12, 0.12]) {
      l.push(P(box(0.8, 0.06, 0.08), '#ffffff', 0, 1.6, z), P(box(0.8, 0.05, 0.08), B, 0, 1.46, z));
      for (let i = 0; i < 4; i++) {
        l.push(
          bar([-0.39 + i * 0.195, i % 2 ? 1.6 : 1.46, z], [-0.195 + i * 0.195, i % 2 ? 1.46 : 1.6, z], 0.03, '#d5ecf9'),
        );
      }
    } // 上の わたりろうか
    for (const s of [-1, 1]) {
      const x0 = s * 0.38;
      const a = 0.72;
      const L = 0.36;
      l.push(
        bar([x0, dY, 0], [x0 - s * Math.cos(a) * L, dY + Math.sin(a) * L, 0], 0.05, '#5b6675').scale(1, 1, 6.4),
        bar([x0, dY + 0.03, 0], [x0 - s * Math.cos(a) * L, dY + 0.03 + Math.sin(a) * L, 0], 0.03, '#e9f3fa').scale(
          1,
          1,
          8,
        ),
      ); // ひらいた 道
      l.push(
        P(box(0.66, 0.08, 0.34), '#5b6675', s * 1.12, dY, 0),
        P(box(0.66, 0.09, 0.03), B, s * 1.12, dY + 0.06, 0.18),
        P(box(0.66, 0.09, 0.03), B, s * 1.12, dY + 0.06, -0.18),
        P(box(0.24, 0.78, 0.42), S, s * 1.42, 0.41, 0),
        P(box(0.28, 0.05, 0.46), T, s * 1.42, 0.82, 0),
        P(frus(0.05, 0.26, 0.24, 0.12, 0.42), R, s * 1.42, 0.96, 0),
      ); // 外の 橋と 小さい 塔
      for (const z of [-0.18, 0.18]) {
        const c = (t) => [s * (0.8 + t * 0.58), 1.42 - Math.sin(t * Math.PI * 0.5) * 0.86 + t * t * 0.24, z];
        for (let i = 0; i < 5; i++) l.push(bar(c(i / 5), c((i + 1) / 5), 0.055, B));
        for (const t of [0.22, 0.45, 0.68]) {
          const p = c(t);
          l.push(bar(p, [p[0], dY + 0.08, z], 0.02, '#ffffff'));
        }
      }
    }
    // 赤い 二かいだてバス と 船
    l.push(
      P(box(0.3, 0.2, 0.15), '#f0382e', 1.1, dY + 0.17, 0.02),
      P(box(0.31, 0.04, 0.155), '#dff4ff', 1.1, dY + 0.15, 0.02),
      P(box(0.31, 0.04, 0.155), '#dff4ff', 1.1, dY + 0.225, 0.02),
      P(frus(0.3, 0.16, 0.16, 0.76, 0.5), '#2f5fc4', 0, 0.12, 0.66),
      P(box(0.24, 0.03, 0.6), '#fff3dc', 0, 0.2, 0.66),
      P(box(0.18, 0.15, 0.22), '#ffffff', 0, 0.28, 0.54),
      P(cyl(0.05, 0.05, 0.16, 7), '#ff5d4a', 0, 0.42, 0.52),
      P(cyl(0.012, 0.012, 0.36, 4), '#8a5f3c', 0, 0.38, 0.84),
    );
    for (const [x, z, a] of [
      [-0.55, 1.05, 0.2],
      [0.62, 1.12, -0.2],
      [-0.95, 0.7, 0.1],
      [1.0, 0.66, -0.1],
      [-0.5, -1.0, 0.1],
      [0.55, -0.9, 0],
    ]) {
      l.push(P(box(0.32, 0.012, 0.035), '#ffffff', x, 0.045, z, { ry: a }));
    }
    return l;
  },
  // 金閣：池に うつる 金の 三階だて（1階だけ 木の 色）・やねの 上の 鳥
  kyoto() {
    const G = '#ffc933';
    const g2 = '#ffe17a';
    const R = '#8a6a4a';
    const l = [
      P(flat(circle(1.62), 0.05), '#8fd07a'),
      P(
        flat(
          Array.from({ length: 22 }, (_, i) => {
            const a = (i / 22) * 6.2832;
            const k = 1.22 + Math.sin(a * 3) * 0.12;
            return [Math.sin(a) * k, Math.cos(a) * k * 0.72 + 0.42];
          }),
          0.08,
        ),
        '#56b9dd',
      ),
      P(
        flat(
          [
            [-0.86, -0.92],
            [0.9, -0.92],
            [0.86, 0.34],
            [-0.82, 0.34],
          ],
          0.17,
        ),
        '#cfc7b4',
      ),
    ];
    const fl = (y, w, d, h, c, post) => {
      l.push(P(box(w, h, d), c, 0, y + h / 2, -0.3), P(box(w * 1.16, 0.05, d * 1.2), post, 0, y + 0.02, -0.3));
      for (let i = 0; i < 5; i++) {
        l.push(P(box(0.05, h, 0.03), post, -w / 2 + 0.03 + (i * (w - 0.06)) / 4, y + h / 2, -0.3 + d / 2 + 0.01));
      }
      for (let i = 0; i < 4; i++) {
        l.push(P(box(w * 0.15, h * 0.5, 0.02), '#fff6dc', -w * 0.36 + i * w * 0.24, y + h * 0.5, -0.3 + d / 2 + 0.005));
      }
    };
    fl(0.17, 1.3, 0.86, 0.42, '#b98a5e', '#6b4a30');
    l.push(roof(1.72, 1.24, 0.1, 0.6, R, -0.3, 0, 0.8));
    fl(0.68, 1.26, 0.82, 0.38, G, '#e0a020');
    for (const z of [0.2, 0.0]) l.push(P(box(1.44, 0.03, 0.03), g2, 0, 0.8 + z * 0.4, 0.18));
    l.push(roof(1.8, 1.3, 0.2, 1.08, R, -0.3, 0, 0.56), roof(1.84, 1.34, 0.03, 1.06, g2, -0.3, 0, 1));
    fl(1.27, 0.76, 0.6, 0.34, G, '#e0a020');
    l.push(
      roof(1.14, 0.98, 0.26, 1.63, R, -0.3, 0, 0.12),
      roof(1.18, 1.02, 0.03, 1.61, g2, -0.3, 0, 1),
      P(cyl(0.05, 0.07, 0.08, 8), G, 0, 1.92, -0.3),
      P(sph(0.075, 8, 6), G, 0, 2.06, -0.3, { s: [0.8, 1, 1.3] }),
      P(cone(0.04, 0.16, 5), G, 0, 2.16, -0.24),
      ...[-1, 1].map((s) => P(frus(0.03, 0.12, 0.2, 0.03, 0.03), g2, s * 0.11, 2.14, -0.32, { rz: -s * 0.6 })),
      P(cone(0.05, 0.2, 5), g2, 0, 2.14, -0.44, { rx: -0.7 }),
    );
    for (const [x, z, s] of [
      [-1.2, -0.7, 1.5],
      [1.25, -0.62, 1.6],
      [-0.2, -1.25, 1.5],
      [0.7, -1.15, 1.3],
      [-1.35, 0.1, 1.1],
    ]) {
      l.push(...pine(x, 0.05, z, s, '#3f9560'));
    }
    for (const [x, z, r] of [
      [0.6, 0.86, 0.13],
      [-0.55, 1.0, 0.16],
      [-0.85, 0.62, 0.1],
    ]) {
      l.push(P(ico(r), '#a9a294', x, 0.12, z), P(ico(r * 0.8), '#4fa35e', x, 0.12 + r, z));
    }
    return l;
  },
  // 松本城：黒い いたの かべと 白い かべの 五重・赤い 橋・北アルプスの 山
  matsumoto() {
    seed = 31;
    const K = '#262c36';
    const W = '#ffffff';
    const R = '#5b6675';
    const l = [
      P(flat(circle(1.62), 0.05), '#9ad47a'),
      P(
        flat(
          [
            [-1.35, -0.2],
            [1.35, -0.2],
            [1.25, 1.1],
            [-1.25, 1.1],
          ],
          0.08,
        ),
        '#58b4e2',
      ),
    ];
    for (const [x, z, h, r] of [
      [-0.95, -1.15, 1.15, 0.62],
      [0.0, -1.3, 1.4, 0.7],
      [0.95, -1.15, 1.05, 0.6],
    ]) {
      l.push(
        P(rough(cone(r, h, 7), 0.1), '#7f9bb5', x, h / 2, z),
        P(cone(r * 0.42, h * 0.42, 7), '#ffffff', x, h * 0.81, z),
      );
    }
    const keep = (x, z, b, n, k, h0) => {
      l.push(P(frus(b * 1.04, b * 1.3, h0, b * 0.9, b * 1.14), '#b9b2a2', x, 0.05 + h0 / 2, z));
      let y = 0.05 + h0;
      let w = b;
      for (let i = 0; i < n; i++) {
        const h = 0.29 * k;
        l.push(
          P(box(w, h * 0.62, w * 0.84), K, x, y + h * 0.31, z),
          P(box(w * 0.98, h * 0.4, w * 0.82), W, x, y + h * 0.8, z),
        );
        for (let q = -1; q <= 1; q++) {
          if (w > 0.45 || !q) {
            l.push(P(box(0.06 * k, 0.09 * k, 0.02), '#8fa0b0', x + q * w * 0.28, y + h * 0.36, z + w * 0.425));
          }
        }
        y += h;
        l.push(roof(w * 1.34, w * 1.18, (i === n - 1 ? 0.22 : 0.12) * k, y, R, z, x, i === n - 1 ? 0.4 : 0.76));
        y += (i === n - 1 ? 0.22 : 0.09) * k;
        w *= 0.84;
      }
      return y;
    };
    const y = keep(0.2, -0.28, 0.98, 5, 1, 0.42);
    for (const s of [-1, 1]) {
      l.push(P(cone(0.035, 0.12, 5), '#dfe6ec', 0.2 + s * 0.12, y + 0.02, -0.28, { rz: s * 0.3 }));
    }
    keep(-0.78, -0.22, 0.46, 3, 0.8, 0.34);
    keep(1.0, 0.02, 0.4, 1, 0.9, 0.34);
    for (let i = -4; i <= 4; i++) {
      l.push(
        P(box(0.14, 0.05, 0.24), '#e8432e', -0.62 + i * 0.13, 0.24 + (1 - (i / 4) ** 2) * 0.12, 0.74, {
          rz: -(i / 4) * 0.2,
        }),
      );
    }
    for (const z of [0.62, 0.86]) {
      for (let i = -4; i <= 4; i += 2) {
        l.push(P(box(0.04, 0.18, 0.04), '#c2301f', -0.62 + i * 0.13, 0.34 + (1 - (i / 4) ** 2) * 0.12, z));
      }
    }
    for (const [x, z] of [
      [1.3, 0.75],
      [-1.42, 0.05],
      [0.72, 1.2],
    ]) {
      l.push(...tree(x, 0.05, z, 0.9, '#ffb9d2'));
    }
    l.push(
      P(sph(0.09, 8, 6), W, 0.7, 0.13, 0.7, { s: [1, 0.7, 1.4] }),
      P(bar([0, 0, 0], [0.02, 0.17, 0.02], 0.03, W), W, 0.7, 0.15, 0.8),
      P(sph(0.045, 6, 5), W, 0.72, 0.34, 0.83),
      P(cone(0.02, 0.06, 5), '#ff9a2e', 0.72, 0.34, 0.89, { rx: 1.57 }),
    );
    return l;
  },
  // 立山の 雪の かべ：切り立った 白い かべの 間を バスが 通る
  tateyama() {
    seed = 41;
    const l = [
      P(flat(circle(1.62), 0.05), '#e9f3fa'),
      P(box(0.92, 0.03, 3.0), '#6b7480', 0, 0.075, 0),
      P(box(0.05, 0.034, 2.9), '#ffffff', 0, 0.078, 0),
    ];
    for (const [x, z, h, r] of [
      [-0.75, -1.2, 1.9, 0.85],
      [0.35, -1.45, 2.25, 0.95],
      [1.25, -1.1, 1.5, 0.7],
    ]) {
      l.push(
        P(rough(cone(r, h, 7), 0.16), '#8aa4c0', x, h / 2, z),
        P(cone(r * 0.55, h * 0.55, 7), '#ffffff', x, h * 0.735, z),
      );
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const h = 1.5 - k * 0.14;
        const z = -1.02 + k * 0.42;
        l.push(P(box(0.62, h, 0.43), k % 2 ? '#f7fbff' : '#eaf4fb', s * 0.82, h / 2 + 0.05, z));
        for (let q = 1; q < 5; q++) {
          if (q * 0.27 < h) l.push(P(box(0.012, 0.022, 0.42), '#b9d3e6', s * 0.507, 0.05 + q * 0.27, z));
        }
        l.push(P(rough(ico(0.3), 0.1), '#ffffff', s * 0.86, h + 0.02, z, { s: [1.2, 0.5, 0.9] }));
      }
      l.push(P(rough(ico(0.34), 0.12), '#ffffff', s * 1.25, 0.2, 0.5, { s: [1, 0.8, 1.6] }));
    }
    const Y = 0.1;
    l.push(
      P(box(0.42, 0.36, 0.86), '#ffffff', -0.2, Y + 0.27, 0.1),
      P(box(0.43, 0.09, 0.87), '#2f9d6a', -0.2, Y + 0.16, 0.1),
      P(box(0.435, 0.12, 0.7), '#5aa9d8', -0.2, Y + 0.33, 0.1),
      P(box(0.34, 0.16, 0.02), '#5aa9d8', -0.2, Y + 0.32, 0.535),
    );
    for (const x of [-0.38, -0.02]) {
      for (const z of [-0.16, 0.36]) l.push(P(cyl(0.075, 0.075, 0.05, 10), '#2b3440', x, Y + 0.08, z, { rz: 1.57 }));
    }
    for (const [x, z, c] of [
      [0.3, 0.78, '#ff5d4a'],
      [0.42, 1.0, '#ffd23f'],
      [0.24, 1.18, '#4a8dff'],
    ]) {
      l.push(
        P(cyl(0.05, 0.075, 0.2, 7), c, x, 0.2, z),
        P(sph(0.06, 7, 6), '#ffd7b0', x, 0.36, z),
        P(cone(0.065, 0.09, 7), c, x, 0.44, z),
      );
    }
    return l;
  },
  // 屋久島の とても 古い すぎ：こぶだらけの 太い みき・見る ための 台
  yakushima() {
    seed = 51;
    const B = '#8f6f55';
    const b2 = '#a5846a';
    const l = [
      P(flat(circle(1.62), 0.05), '#5fae62'),
      P(rough(cyl(1.0, 1.55, 0.4, 11), 0.18), '#4f9a58', 0, 0.18, -0.2),
    ];
    const g = new THREE.LatheGeometry(
      [
        [1.02, 0],
        [0.74, 0.22],
        [0.6, 0.6],
        [0.6, 1.1],
        [0.54, 1.55],
        [0.42, 1.95],
        [0.26, 2.2],
        [0.0, 2.3],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      11,
    );
    l.push(P(rough(g, 0.22), B, 0, 0.18, -0.25));
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const y = 0.4 + (i / 13) * 1.55;
      const r = 0.6 - Math.max(0, y - 1.1) * 0.16;
      l.push(
        P(
          rough(ico(0.17 + rnd() * 0.09), 0.06),
          i % 2 ? b2 : '#7d5f49',
          Math.sin(a) * r,
          y + 0.1,
          -0.25 + Math.cos(a) * r,
        ),
      );
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.2;
      l.push(
        bar(
          [Math.sin(a) * 0.6, 0.42, -0.25 + Math.cos(a) * 0.6],
          [Math.sin(a) * 1.2, 0.12, -0.25 + Math.cos(a) * 1.05],
          0.24,
          B,
          0.09,
        ),
      );
    }
    for (const [a, y, r, s] of [
      [0.3, 2.1, 0.75, 0.42],
      [1.5, 2.3, 0.86, 0.46],
      [2.8, 2.15, 0.7, 0.44],
      [4.1, 2.35, 0.9, 0.48],
      [5.3, 2.05, 0.8, 0.42],
      [0.9, 2.65, 0.35, 0.46],
      [3.6, 2.8, 0.3, 0.5],
    ]) {
      const x = Math.sin(a) * r;
      const z = -0.25 + Math.cos(a) * r;
      l.push(
        bar([Math.sin(a) * 0.3, y - 0.4, -0.25 + Math.cos(a) * 0.3], [x, y, z], 0.14, b2, 0.07),
        P(rough(ico(s), 0.14), '#3f8f4f', x, y + 0.12, z, { s: [1.15, 0.72, 1.1] }),
        P(rough(ico(s * 0.66), 0.1), '#5fb25c', x * 0.95, y + 0.38, z, { s: [1.1, 0.7, 1] }),
      );
    }
    l.push(P(box(1.2, 0.05, 0.42), '#c79a63', 0.1, 0.42, 1.12));
    for (const x of [-0.45, 0.1, 0.65]) {
      for (const z of [0.95, 1.3]) l.push(P(box(0.05, 0.42, 0.05), '#8a5f3c', x, 0.2, z));
    }
    for (const x of [-0.45, -0.17, 0.1, 0.38, 0.65]) l.push(P(box(0.035, 0.2, 0.035), '#8a5f3c', x, 0.54, 1.31));
    l.push(P(box(1.2, 0.035, 0.04), '#a9794c', 0.1, 0.64, 1.31));
    for (const [x, c] of [
      [-0.12, '#ff7a3d'],
      [0.14, '#4a8dff'],
    ]) {
      l.push(
        P(cyl(0.05, 0.075, 0.2, 7), c, x, 0.54, 1.1),
        P(sph(0.06, 7, 6), '#ffd7b0', x, 0.7, 1.1),
        P(cyl(0.09, 0.09, 0.02, 8), '#fff3c9', x, 0.75, 1.1),
      );
    }
    for (const [x, z, s] of [
      [-1.3, 0.35, 1.3],
      [1.32, 0.1, 1.4],
      [-1.05, -1.0, 1.5],
      [1.0, -1.1, 1.5],
    ]) {
      l.push(...pine(x, 0.05, z, s, '#37865a'));
    }
    return l;
  },
  // コロッセオ：アーチが ならぶ 丸い 競技場。かた方の かべが 高く のこる
  rome() {
    const C = '#e6c79a';
    const c2 = '#d3ae7c';
    const D = '#6d5238';
    const A = 1.36;
    const Bz = 1.08;
    const n = 26;
    const l = [
      P(flat(circle(1.68), 0.05), '#b9d98a'),
      P(
        flat(
          circle(1).map(([x, z]) => [x * 1.52, z * 1.24]),
          0.08,
        ),
        '#e9dcb8',
      ),
    ];
    const arch = new THREE.ExtrudeGeometry(
      shp([
        [-0.078, 0],
        [0.078, 0],
        [0.078, 0.16],
        [0.045, 0.215],
        [-0.045, 0.215],
        [-0.078, 0.16],
      ]),
      { depth: 0.175, bevelEnabled: false },
    ).translate(0, 0, -0.0875);
    const at = (i, k = 1) => {
      const a = (i / n) * 6.2832;
      return [Math.sin(a) * A * k, Math.cos(a) * Bz * k, Math.atan2(Math.sin(a) / A, Math.cos(a) / Bz)];
    };
    const W = 0.34;
    for (let i = 0; i < n; i++) {
      const [x, z, ry] = at(i);
      const hi = z < 0.42 && !(x > 0.7 && z > 0) ? 4 : z > 0.86 ? 2 : x > 0 ? 2 : 3;
      for (let f = 0; f < hi; f++) {
        const y = 0.08 + f * 0.31;
        l.push(P(box(W, 0.31, 0.16), f % 2 ? C : '#edd3aa', x, y + 0.155, z, { ry }));
        if (f < 3) l.push(P(arch.clone(), D, x, y + 0.04, z, { ry }));
        else l.push(P(box(0.07, 0.08, 0.175), D, x, y + 0.16, z, { ry }));
        l.push(P(box(W * 1.04, 0.035, 0.2), '#f7e6c8', x, y + 0.31, z, { ry }));
      }
    }
    for (const [k, h, c] of [
      [0.84, 0.62, c2],
      [0.7, 0.44, C],
      [0.56, 0.26, c2],
    ]) {
      for (let i = 0; i < n; i++) {
        const [x, z, ry] = at(i, k);
        if (h > 0.5 && z > 0.6) continue;
        l.push(P(box(W * k * 1.02, h, 0.2), c, x, 0.08 + h / 2, z, { ry }));
      }
    } // かんきゃくせき
    l.push(
      P(
        flat(
          circle(1).map(([x, z]) => [x * 0.66, z * 0.5]),
          0.12,
        ),
        '#f3dda4',
      ),
    );
    for (const x of [-0.3, -0.1, 0.1, 0.3]) l.push(P(box(0.05, 0.05, 0.7), D, x, 0.13, 0));
    for (const [x, z, s] of [
      [-1.42, 0.72, 0.9],
      [1.45, 0.66, 0.9],
      [0.4, 1.45, 0.7],
    ]) {
      l.push(
        P(cyl(0.03, 0.045, 0.4 * s, 5), '#7d5335', x, 0.22, z),
        P(sph(0.24 * s, 8, 5), '#4f9a58', x, 0.5 * s, z, { s: [1.2, 0.5, 1.2] }),
      );
    }
    return l;
  },
  // パルテノン神殿：丘の 上・ならんだ 白い はしら・こわれた やね
  athens() {
    seed = 61;
    const W = '#fff4dc';
    const c2 = '#ecdcb8';
    const l = [
      P(flat(circle(1.62), 0.05), '#b9cf86'),
      P(rough(frus(2.05, 2.7, 0.72, 1.5, 2.15), 0.16), '#c9b189', 0, 0.36, -0.1),
      P(frus(1.94, 2.0, 0.07, 1.28, 1.34), c2, 0, 0.75, -0.1),
      P(frus(1.84, 1.9, 0.07, 1.18, 1.24), W, 0, 0.81, -0.1),
    ];
    const y0 = 0.845;
    const H = 0.74;
    const col = (x, z, h = H) => {
      l.push(P(cyl(0.058, 0.076, h, 9), W, x, y0 + h / 2, z));
      if (h === H) l.push(P(box(0.18, 0.05, 0.18), c2, x, y0 + h + 0.02, z));
    };
    for (let i = 0; i < 8; i++) {
      const x = -0.8 + i * 0.2286;
      col(x, 0.42);
      col(x, -0.62);
    }
    for (let k = 1; k < 6; k++) {
      col(-0.8, 0.42 - k * 0.173);
      col(0.8, 0.42 - k * 0.173, k === 3 ? 0.4 : H);
    }
    l.push(
      P(box(0.86, 0.42, 0.52), '#e2cfa6', 0, y0 + 0.21, -0.1),
      P(box(1.82, 0.12, 0.2), W, 0, y0 + H + 0.1, 0.42),
      P(box(1.82, 0.12, 0.2), W, 0, y0 + H + 0.1, -0.62),
      P(box(0.2, 0.12, 0.86), W, -0.81, y0 + H + 0.1, -0.1),
      P(box(0.2, 0.12, 0.34), W, 0.81, y0 + H + 0.1, 0.24),
    );
    for (let i = 0; i < 9; i++) l.push(P(box(0.07, 0.08, 0.02), '#7ea6c4', -0.76 + i * 0.19, y0 + H + 0.1, 0.525));
    l.push(
      P(
        new THREE.ExtrudeGeometry(
          shp([
            [-0.98, 0],
            [0.98, 0],
            [0.62, 0.13],
            [0.42, 0.12],
            [0.24, 0.25],
            [0, 0.34],
          ]),
          { depth: 0.18, bevelEnabled: false },
        ).translate(0, 0, -0.09),
        W,
        0,
        y0 + H + 0.16,
        0.42,
      ),
      P(
        new THREE.ExtrudeGeometry(
          shp([
            [-0.7, 0.07],
            [0.3, 0.07],
            [0.12, 0.2],
            [0, 0.25],
          ]),
          { depth: 0.02, bevelEnabled: false },
        ),
        '#d9c493',
        0,
        y0 + H + 0.18,
        0.5,
      ),
      P(
        new THREE.ExtrudeGeometry(
          shp([
            [-0.98, 0],
            [0.98, 0],
            [0, 0.34],
          ]),
          { depth: 0.16, bevelEnabled: false },
        ).translate(0, 0, -0.08),
        W,
        0,
        y0 + H + 0.16,
        -0.62,
      ),
    );
    for (let k = 0; k < 6; k++) l.push(P(box(0.5, 0.12, 0.13), k % 2 ? W : c2, 0, 0.1 + k * 0.12, 1.36 - k * 0.09));
    for (const [x, z] of [
      [0.95, 0.86],
      [-0.7, 0.86],
      [1.05, 0.2],
    ]) {
      l.push(P(cyl(0.075, 0.075, 0.16, 8), W, x, 0.76, z, { rz: 1.57, ry: x }));
    }
    for (const [x, z, s] of [
      [-1.32, 0.72, 1.1],
      [1.36, 0.66, 1.1],
      [1.25, -0.95, 1],
      [-1.25, -0.95, 1.1],
      [0.62, 1.38, 0.8],
    ]) {
      l.push(...tree(x, 0.05, z, s, '#7f9f62'));
    }
    return l;
  },
  // ゴールデンゲートブリッジ：赤い 二つの 塔と 長い ケーブル・きり
  sanfrancisco() {
    seed = 71;
    const V = '#e8492e';
    const v2 = '#c93a22';
    const l = [
      P(cyl(1.6, 1.7, 0.56, 28), '#cfe0b0', 0, -0.285, 0),
      P(flat(circle(1.6), 0.03), '#4aa8e0'),
      P(flat(circle(1.15), 0.05), '#6cc0ec'),
    ];
    const Y = 0.62;
    const X = 0.7;
    const T = 2.2;
    for (const s of [-1, 1]) {
      l.push(
        P(rough(frus(0.36, 0.62, 0.62, 0.95, 1.35), 0.14), '#b59a72', s * 1.48, 0.28, 0),
        P(rough(frus(0.3, 0.42, 0.12, 0.8, 0.98), 0.06), '#8fc46a', s * 1.5, 0.6, 0),
        P(box(0.36, 0.2, 0.62), '#d8d0c0', s * X, 0.1, 0),
      );
      for (const z of [-0.17, 0.17]) {
        let y = 0.15;
        for (const [h, w] of [
          [0.7, 0.16],
          [0.55, 0.14],
          [0.45, 0.12],
          [0.35, 0.1],
        ]) {
          l.push(P(box(w, h, w * 0.9), V, s * X, y + h / 2, z));
          y += h;
        }
      }
      for (const [y, h] of [
        [0.42, 0.06],
        [0.98, 0.12],
        [1.38, 0.11],
        [1.74, 0.1],
        [2.1, 0.1],
      ]) {
        l.push(P(box(0.09, h, 0.34), v2, s * X, y, 0));
      }
    }
    l.push(P(box(3.1, 0.06, 0.34), v2, 0, Y, 0), P(box(3.1, 0.02, 0.27), '#59616b', 0, Y + 0.04, 0));
    for (const z of [-0.165, 0.165]) {
      l.push(P(box(3.1, 0.05, 0.02), V, 0, Y + 0.08, z));
      const c = (x) => {
        const a = Math.abs(x);
        return a <= X ? Y + 0.16 + (x / X) ** 2 * (T - Y - 0.16) : T - ((a - X) / 0.82) * (T - Y - 0.12);
      };
      const n = 26;
      const d = 3.04 / n;
      for (let i = 0; i < n; i++) {
        const a = -1.52 + i * d;
        l.push(bar([a, c(a), z], [a + d, c(a + d), z], 0.045, V));
        if (i && Math.abs(Math.abs(a) - X) > 0.07 && c(a) > Y + 0.16) {
          l.push(bar([a, c(a), z], [a, Y + 0.06, z], 0.018, '#f0806a'));
        }
      }
    }
    for (const [x, c2, z] of [
      [-0.3, '#ffd23f', 0.06],
      [0.15, '#ffffff', -0.06],
      [1.0, '#4a8dff', 0.06],
    ]) {
      l.push(P(box(0.15, 0.07, 0.08), c2, x, Y + 0.09, z));
    }
    for (const [x, y, z, r] of [
      [-1.1, 0.2, 0.62, 0.2],
      [-0.82, 0.17, 0.74, 0.26],
      [-0.5, 0.14, 0.66, 0.18],
      [0.95, 0.22, -0.62, 0.24],
      [1.22, 0.2, -0.5, 0.18],
    ]) {
      l.push(P(ico(r), '#ffffff', x, y, z, { s: [1.5, 0.55, 1] }));
    } // きり
    l.push(
      P(frus(0.16, 0.08, 0.1, 0.46, 0.3), '#ffffff', 0.36, 0.09, 0.82, { ry: 0.6 }),
      P(
        new THREE.ExtrudeGeometry(
          shp([
            [0, 0],
            [0.2, 0],
            [0, 0.44],
          ]),
          { depth: 0.012, bevelEnabled: false },
        ),
        '#ffffff',
        0.36,
        0.16,
        0.82,
        { ry: 0.3 },
      ),
    );
    for (const [x, z, a] of [
      [-0.2, 1.15, 0.2],
      [0.7, 1.12, -0.2],
      [0.1, -0.9, 0],
      [-0.75, -0.85, 0.1],
    ]) {
      l.push(P(box(0.32, 0.012, 0.035), '#ffffff', x, 0.055, z, { ry: a }));
    }
    return l;
  },
  // オランダの 風車：水を くみ上げる 風車が ならぶ・水路・チューリップ
  amsterdam() {
    const l = [
      P(flat(circle(1.62), 0.05), '#8fd07a'),
      P(
        flat(
          [
            [-1.42, 0.42],
            [1.42, 0.12],
            [1.36, 0.6],
            [-1.3, 0.9],
          ],
          0.07,
        ),
        '#56b4e0',
      ),
    ];
    const mill = (x, z, k, turn) => {
      const Q = (g, c, X, Y, Z, o = {}) => P(g, c, x + X * k, 0.05 + Y * k, z + Z * k, { ...o, s: k });
      l.push(
        Q(cyl(0.44, 0.5, 0.34, 8), '#a5573c', 0, 0.17, 0),
        Q(cyl(0.26, 0.45, 0.98, 8), '#8a6a4a', 0, 0.82, 0),
        Q(cyl(0.58, 0.58, 0.04, 12), '#fff3dc', 0, 0.36, 0),
        Q(cyl(0.05, 0.29, 0.3, 8), '#5e4a38', 0, 1.46, 0),
        Q(box(0.14, 0.14, 0.34), '#3a6a4a', 0, 1.4, 0.24),
        Q(box(0.15, 0.22, 0.02), '#2f7d5a', 0, 0.13, 0.49),
        Q(box(0.12, 0.13, 0.02), '#ffffff', 0, 0.7, 0.4, { rx: -0.19 }),
        Q(box(0.12, 0.12, 0.02), '#ffffff', 0, 1.02, 0.33, { rx: -0.19 }),
        Q(cyl(0.07, 0.07, 0.12, 8), '#ffd23f', 0, 1.4, 0.44, { rx: 1.57 }),
      );
      for (let i = 0; i < 4; i++) {
        const a = turn + i * 1.5708;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const q = (r, o) => [x + (s * r + c * o) * k, 0.05 + (1.4 + c * r - s * o) * k, z + 0.48 * k];
        l.push(bar(q(0, 0), q(0.98, 0), 0.05 * k, '#7d5335'));
        for (let j = 0; j < 6; j++) {
          l.push(bar(q(0.24 + j * 0.145, 0), q(0.24 + j * 0.145, 0.22), 0.022 * k, '#c79a63'));
        }
        l.push(
          bar(q(0.22, 0.22), q(0.97, 0.22), 0.025 * k, '#c79a63'),
          P(box(0.17 * k, 0.72 * k, 0.012), '#fff6e2', ...q(0.6, 0.11), { rz: -a }),
        );
      }
    };
    mill(0.12, -0.35, 1.28, 0.5);
    mill(-1.05, -0.62, 0.74, 0.2);
    mill(1.15, -0.8, 0.66, 0.9);
    const T = ['#ff5d6e', '#ffd23f', '#ff9ad0', '#ff8a3d', '#b48cff'];
    for (let r = 0; r < 4; r++) {
      for (let i = 0; i < 11; i++) {
        const x = -0.92 + i * 0.18 + r * 0.02;
        const z = 0.94 + r * 0.14;
        if (Math.hypot(x, z) > 1.5) continue;
        l.push(
          P(box(0.02, 0.1, 0.02), '#4a9f55', x, 0.1, z),
          P(cone(0.05, 0.09, 5), T[(r + 1) % 5], x, 0.18, z, { rx: Math.PI }),
        );
      }
    }
    l.push(P(frus(0.14, 0.07, 0.07, 0.42, 0.28), '#c8543a', -0.55, 0.12, 0.62, { ry: 1.75 }));
    for (let i = -2; i <= 2; i++) {
      l.push(P(box(0.1, 0.03, 0.42), '#fff3dc', 0.75 + i * 0.09, 0.15 + (1 - (i / 2) ** 2) * 0.07, 0.36, { ry: 0.1 }));
    }
    return l;
  },
  // ビクトリアの たき：はばの 広い 水の かべ・水けむり・にじ
  livingstone() {
    seed = 81;
    const l = [P(flat(circle(1.62), 0.05), '#7fae5c')];
    const n = 15;
    const f = (i) => {
      const t = (i / (n - 1)) * 2 - 1;
      return [t * 1.42, -0.42 + t * t * 0.32];
    };
    l.push(
      P(
        flat(
          [
            [-1.5, -0.12],
            [-1.2, -1.02],
            [-0.5, -1.45],
            [0.5, -1.45],
            [1.2, -1.02],
            [1.5, -0.12],
            [0.8, -0.32],
            [0, -0.42],
            [-0.8, -0.32],
          ],
          1.12,
        ),
        '#8b7a62',
        0,
        0.02,
        0,
      ),
      P(
        flat(
          [
            [-1.3, -0.28],
            [-1.02, -1.02],
            [-0.45, -1.38],
            [0.45, -1.38],
            [1.02, -1.02],
            [1.3, -0.28],
            [0.7, -0.38],
            [0, -0.44],
            [-0.7, -0.38],
          ],
          0.05,
        ),
        '#5fbbe4',
        0,
        1.13,
        0,
      ),
    );
    for (let i = 0; i < n; i++) {
      const [x, z] = f(i);
      const rock = i % 5 === 3;
      l.push(P(box(0.2, 1.1, 0.12), rock ? '#6f7f52' : i % 2 ? '#e8f7ff' : '#c4e8f8', x, 0.62, z + 0.06));
      if (rock) l.push(P(ico(0.13), '#4f9a58', x, 1.24, z, { s: [1.1, 0.8, 1] }));
      else {
        l.push(
          P(box(0.035, 1.0, 0.13), '#9fd6f0', x + 0.05, 0.6, z + 0.066),
          P(ico(0.19), '#ffffff', x, 0.18, z + 0.24, { s: [1.1, 0.75, 1] }),
        );
      }
    }
    l.push(
      P(
        flat(
          [
            [-1.4, 0.05],
            [0, -0.28],
            [1.4, 0.05],
            [1.3, 0.42],
            [0.3, 0.5],
            [0.35, 1.5],
            [-0.05, 1.55],
            [-0.1, 0.5],
            [-1.3, 0.42],
          ],
          0.05,
        ),
        '#3f9fd0',
        0,
        0.03,
        0,
      ),
    );
    for (const s of [-1, 1]) {
      l.push(
        P(rough(frus(0.78, 0.98, 0.5, 0.62, 0.8), 0.12), '#94826a', s * (s > 0 ? 0.94 : 0.82), 0.28, 0.86),
        P(rough(frus(0.72, 0.84, 0.12, 0.56, 0.68), 0.08), '#6bb158', s * (s > 0 ? 0.94 : 0.82), 0.58, 0.86),
      );
    }
    ['#ff6b6b', '#ffb347', '#ffe15a', '#6fd672', '#5ab4ff', '#a98bff'].forEach((c, i) =>
      l.push(P(new THREE.TorusGeometry(0.98 - i * 0.05, 0.026, 4, 22, Math.PI), c, 0.12, 0.42, 0.34)),
    ); // にじ
    for (const [x, y, z, r] of [
      [-0.6, 1.5, -0.2, 0.2],
      [-0.2, 1.68, -0.25, 0.26],
      [0.3, 1.6, -0.2, 0.2],
    ]) {
      l.push(P(ico(r), '#ffffff', x, y, z, { s: [1.3, 0.8, 0.8] }));
    }
    for (const [x, y, z, s] of [
      [-1.12, 0.6, 0.78, 1.1],
      [-0.62, 0.6, 1.0, 0.9],
      [1.2, 0.6, 0.72, 1.1],
      [0.8, 0.6, 1.02, 0.9],
      [-0.9, 1.14, -1.0, 0.9],
      [0.85, 1.14, -1.02, 0.9],
    ]) {
      l.push(...tree(x, y, z, s, '#5aa34f'));
    }
    return l;
  },
  // 太陽の ピラミッド：五だんの 石の 山・まん中の 長い 石だん
  mexicocity() {
    const l = [P(flat(circle(1.68), 0.05), '#c9cf86'), P(box(0.62, 0.02, 0.9), '#e6d3a2', 0, 0.06, 1.2)];
    const S = ['#b98f68', '#c79d74', '#bd946b', '#cda57c', '#c2986f'];
    const T = [
      [2.3, 0.3],
      [1.86, 0.3],
      [1.42, 0.26],
      [1.0, 0.24],
      [0.6, 0.2],
    ];
    let y = 0.05;
    T.forEach(([w, h], i) => {
      l.push(
        P(frus(w * 0.88, w, h, w * 0.88, w), S[i], 0, y + h / 2, -0.15),
        P(box(w * 0.9, 0.035, w * 0.9), '#e2c79c', 0, y + h, -0.15),
      );
      for (let k = 0; k < 3; k++) {
        l.push(
          P(
            box(w * 0.93, 0.014, 0.02),
            '#96704f',
            0,
            y + h * (0.25 + k * 0.25),
            -0.15 + (w / 2) * (0.99 - (0.25 + k * 0.25) * 0.12) + 0.004,
          ),
        );
      }
      y += h;
    });
    const n = 22;
    const z0 = 1.2;
    const z1 = 0.12;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      l.push(
        P(box(0.34 - t * 0.1, 0.075, 0.1), k % 2 ? '#f3dfb6' : '#dcc296', 0, 0.09 + t * (y - 0.12), z0 + (z1 - z0) * t),
      );
    }
    for (const s of [-1, 1]) l.push(bar([s * 0.21, 0.1, z0], [s * 0.15, y - 0.02, z1], 0.07, '#b3895f', 0.05));
    l.push(P(box(0.2, 0.16, 0.2), '#d9b98a', 0, y + 0.08, -0.15));
    for (const [x, z, h] of [
      [-1.3, 0.75, 0.3],
      [1.3, 0.75, 0.3],
      [-1.32, 0.35, 0.22],
    ]) {
      l.push(
        P(frus(0.24, 0.36, h, 0.24, 0.36), '#bd946b', x, 0.05 + h / 2, z),
        P(box(0.26, 0.04, 0.26), '#e2c79c', x, 0.07 + h, z),
      );
    }
    const cac = (x, z, s) =>
      l.push(
        P(cyl(0.05 * s, 0.055 * s, 0.42 * s, 7), '#4f9f5c', x, 0.05 + 0.21 * s, z),
        P(cyl(0.035 * s, 0.035 * s, 0.14 * s, 6), '#4f9f5c', x + 0.08 * s, 0.05 + 0.2 * s, z, { rz: 1.57 }),
        P(cyl(0.035 * s, 0.035 * s, 0.18 * s, 6), '#4f9f5c', x + 0.14 * s, 0.05 + 0.28 * s, z),
        P(cyl(0.035 * s, 0.035 * s, 0.12 * s, 6), '#4f9f5c', x - 0.08 * s, 0.05 + 0.26 * s, z, { rz: 1.57 }),
        P(cyl(0.035 * s, 0.035 * s, 0.14 * s, 6), '#4f9f5c', x - 0.13 * s, 0.05 + 0.32 * s, z),
      );
    cac(-0.82, 1.2, 1.2);
    cac(0.9, 1.22, 1);
    cac(1.4, -0.1, 1.1);
    for (const [x, z, c] of [
      [0.42, 1.38, '#ff5d6e'],
      [-0.4, 1.42, '#4a8dff'],
    ]) {
      l.push(
        P(cyl(0.05, 0.075, 0.2, 7), c, x, 0.16, z),
        P(sph(0.06, 7, 6), '#e0aa7a', x, 0.32, z),
        P(cyl(0.085, 0.085, 0.02, 8), '#ffffff', x, 0.36, z),
        P(cyl(0.05, 0.055, 0.05, 7), '#ffffff', x, 0.39, z),
      );
    }
    return l;
  },
  // タージマハル：白い ドーム・4つの 細い 塔・まっすぐな 長い 池（ニューデリーの 南の アーグラに ある）
  newdelhi() {
    const W = '#fffdf6';
    const w2 = '#efe6dc';
    const S = '#a9b4cf';
    const Z = -0.42;
    const l = [
      P(flat(circle(1.64, 20), 0.05), '#8fd07a'),
      P(box(2.36, 0.07, 1.5), '#d9835c', 0, 0.075, Z),
      P(box(2.0, 0.17, 1.3), W, 0, 0.18, Z),
      P(box(2.05, 0.03, 1.35), w2, 0, 0.27, Z),
    ];
    const y = 0.28;
    const H = 0.72;
    const arch = (w, h, c, x, yy, z) =>
      P(
        new THREE.ShapeGeometry(
          shp([
            [-w / 2, 0],
            [w / 2, 0],
            [w / 2, h * 0.62],
            [w * 0.27, h * 0.86],
            [0, h],
            [-w * 0.27, h * 0.86],
            [-w / 2, h * 0.62],
          ]),
        ),
        c,
        x,
        yy,
        z,
      );
    const o8 = (k, h) =>
      flat(
        [
          [-0.36, -0.5],
          [0.36, -0.5],
          [0.54, -0.32],
          [0.54, 0.32],
          [0.36, 0.5],
          [-0.36, 0.5],
          [-0.54, 0.32],
          [-0.54, -0.32],
        ].map(([a, b]) => [a * k, b * k]),
        h,
      ); // 先の とがった アーチ・八角の たてもの
    l.push(P(o8(1, H), W, 0, y, Z), P(o8(1.05, 0.04), w2, 0, y + H, Z));
    for (let i = 0; i < 4; i++) {
      if (i === 2) continue;
      const q = (g) => l.push(g.rotateY((i * Math.PI) / 2).translate(0, y, Z));
      const f = i % 2 ? 0.54 : 0.5;
      q(P(box(0.42, H + 0.12, 0.08), W, 0, (H + 0.12) / 2, f));
      q(arch(0.29, 0.68, S, 0, 0, f + 0.044));
      q(arch(0.15, 0.38, '#6f7da3', 0, 0, f + 0.05));
      if (!i) for (const s of [-1, 1]) for (const yy of [0.05, 0.39]) q(arch(0.1, 0.26, S, s * 0.288, yy, f + 0.006));
    }
    for (const s of [-1, 1]) {
      for (const yy of [0.05, 0.39]) {
        l.push(
          arch(0.13, 0.26, S, 0, yy, 0.012)
            .rotateY(s * 0.785)
            .translate(s * 0.45, y, Z + 0.41),
        );
      }
    }
    const dome = (x, y0, z, k, n, p) =>
      l.push(
        P(
          new THREE.LatheGeometry(
            p.map(([a, b]) => new THREE.Vector2(a * k, b * k)),
            n,
          ),
          W,
          x,
          y0,
          z,
        ),
      );
    const sm = [
      [0.8, 0],
      [1.05, 0.5],
      [0.7, 1.15],
      [0, 1.9],
    ];
    l.push(P(cyl(0.29, 0.3, 0.2, 10), W, 0, y + H + 0.12, Z), P(cyl(0.325, 0.325, 0.035, 10), w2, 0, y + H + 0.22, Z));
    dome(0, y + H + 0.23, Z, 0.36, 14, [
      [0.84, 0],
      [1, 0.32],
      [1.02, 0.6],
      [0.88, 0.95],
      [0.58, 1.28],
      [0.24, 1.52],
      [0, 1.78],
    ]);
    l.push(P(cone(0.024, 0.2, 5), '#ffc933', 0, y + H + 0.95, Z), P(oct(0.045), '#ffc933', 0, y + H + 0.89, Z));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        let x = sx * 0.37;
        let z = Z + sz * 0.3;
        l.push(P(cyl(0.085, 0.085, 0.14, 6), S, x, y + H + 0.1, z));
        dome(x, y + H + 0.16, z, 0.115, 7, sm);
        x = sx * 0.9;
        z = Z + sz * 0.55;
        l.push(P(cyl(0.058, 0.085, 1.24, 7), W, x, 0.88, z, { rz: -sx * 0.025 }));
        for (const q of [0.74, 1.12, 1.47]) {
          l.push(P(box(0.17 - q * 0.03, 0.045, 0.17 - q * 0.03), w2, x + sx * (q - 0.88) * 0.025, q, z, { ry: 0.785 }));
        }
        dome(x + sx * 0.016, 1.49, z, 0.078, 7, sm);
      }
    } // 塔は 少し 外へ かたむく
    l.push(
      P(box(0.5, 0.05, 1.12), W, 0, 0.06, 0.94),
      P(box(0.36, 0.06, 1.0), '#4fb9ee', 0, 0.062, 0.94),
      P(box(0.12, 0.062, 0.86), '#a9e3fb', 0, 0.063, 0.92),
    );
    for (const s of [-1, 1]) {
      l.push(P(box(0.14, 0.03, 1.1), '#e7a07c', s * 0.33, 0.055, 0.92));
      for (const z of [0.52, 0.92, 1.32]) l.push(P(cone(0.09, 0.38, 6), '#3f9560', s * 0.52, 0.24, z));
      l.push(
        P(box(0.32, 0.06, 0.26), s > 0 ? '#ff9ac0' : '#ffd23f', s * 0.86, 0.06, 0.62),
        ...tree(s * 1.24, 0.04, 0.74, 0.9),
      );
    }
    return l;
  },
  // カッパドキア：ぼうしを かぶった きのこ岩・岩を ほった 家・空の 気球
  cappadocia() {
    seed = 91;
    const l = [
      P(flat(circle(1.62, 24), 0.05), '#ecd49c'),
      P(rough(cyl(0.95, 1.4, 0.16, 11), 0.08), '#e2c389', -0.05, 0.1, -0.25),
    ];
    const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
    const rock = (x, z, h, r, d = 0) => {
      const y = Math.hypot(x, z) < 0.9 ? 0.12 : 0.04;
      const n = 8;
      l.push(
        P(
          rough(
            new THREE.LatheGeometry(
              V([
                [r * 1.35, 0],
                [r, h * 0.28],
                [r * 0.8, h * 0.6],
                [r * 0.52, h],
              ]),
              n,
            ),
            r * 0.2,
          ),
          '#f8e8c6',
          x,
          y,
          z,
        ),
        P(
          rough(
            new THREE.LatheGeometry(
              V([
                [r * 0.45, 0],
                [r * 1.06, r * 0.12],
                [r * 0.86, r * 0.52],
                [0, r * 1.15],
              ]),
              n,
            ),
            r * 0.16,
          ),
          '#a8735a',
          x,
          y + h - 0.02,
          z,
        ),
      );
      for (const [dx, dy, w, hh] of [
        [0, 0.1, 0.14, 0.2],
        [-0.09, 0.4, 0.08, 0.1],
        [0.1, 0.46, 0.08, 0.1],
      ].slice(0, d)) {
        l.push(P(box(w, hh, 0.08), '#7d5335', x + dx, y + dy, z + r * (1.2 - (dy * 0.75) / h)));
      }
    };
    rock(-0.12, -0.42, 1.36, 0.34, 3);
    rock(0.64, -0.3, 1.0, 0.28, 3);
    rock(-0.86, -0.2, 0.9, 0.26, 1);
    rock(0.24, 0.46, 0.58, 0.2, 1);
    rock(-0.46, 0.66, 0.42, 0.17);
    rock(1.12, 0.32, 0.5, 0.18);
    const bal = (x, y, z, k, a, b) => {
      const p = V([
        [0.1, -0.42],
        [0.27, -0.2],
        [0.41, 0.08],
        [0.38, 0.3],
        [0, 0.52],
      ]);
      const n = 10;
      for (let i = 0; i < n; i++) {
        l.push(P(new THREE.LatheGeometry(p, 1, (i / n) * 6.2832, 6.2832 / n), i % 2 ? a : b, x, y, z, { s: k }));
      }
      l.push(
        P(box(0.17, 0.13, 0.17), '#a9794c', x, y - 0.66 * k, z, { s: k }),
        ...[-1, 1].map((s) => P(box(0.015, 0.2, 0.1), '#8a5f3c', x + s * 0.07 * k, y - 0.5 * k, z, { s: k })),
      );
    };
    bal(0.5, 2.36, -0.05, 0.95, '#ff5d5a', '#ffd23f');
    bal(-0.84, 2.0, -0.1, 0.74, '#4a8dff', '#ffffff');
    bal(1.22, 1.66, -0.35, 0.6, '#35b57a', '#fff3c9');
    for (const [x, z, s, c] of [
      [-1.2, 0.5, 0.8, '#8fb45f'],
      [0.72, 0.98, 0.75, '#ffb35c'],
      [-0.02, 1.2, 0.7, '#8fb45f'],
      [1.2, -0.7, 0.9, '#8fb45f'],
    ]) {
      l.push(...tree(x, 0.04, z, s, c));
    }
    return l;
  },
  // バオバブの 並木：とても 太い みき・てっぺんだけの 枝・赤土の 道（島の 西がわに ある）
  antananarivo() {
    seed = 101;
    const l = [
      P(flat(circle(1.62, 20), 0.05), '#b9c96a'),
      P(
        flat(
          [
            [-0.3, 1.5],
            [0.3, 1.5],
            [0.2, 0.2],
            [0.06, -1.52],
            [-0.2, -1.52],
            [-0.24, 0.2],
          ],
          0.065,
        ),
        '#e0905c',
      ),
    ];
    const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
    const bao = (x, z, h, r, t) => {
      l.push(
        P(
          rough(
            new THREE.LatheGeometry(
              V([
                [r * 1.32, 0],
                [r * 1.02, h * 0.1],
                [r * 1.14, h * 0.42],
                [r * 0.6, h],
              ]),
              9,
            ),
            r * 0.12,
          ),
          t > 0.4 ? '#c99a7c' : '#bd8b70',
          x,
          0.04,
          z,
        ),
      );
      for (let i = 0; i < 4; i++) {
        const a = i * 1.5708 + t;
        const R = r * (1.75 + (i % 2) * 0.4);
        const X = x + Math.sin(a) * R;
        const Q = z + Math.cos(a) * R;
        const Y = h + 0.17 + (i % 2) * 0.09;
        l.push(
          bar(
            [x + Math.sin(a) * r * 0.3, h * 0.94, z + Math.cos(a) * r * 0.3],
            [X, Y, Q],
            r * 0.4,
            '#b07e64',
            r * 0.16,
          ),
          P(ico(r * 0.78), i % 2 ? '#5fae52' : '#4a9a4c', X, Y + 0.05, Q, { s: [1.2, 0.62, 1.1] }),
        );
      }
      l.push(P(ico(r * 0.9), '#6dbb58', x, h + 0.26, z, { s: [1.45, 0.7, 1.35] }));
    };
    bao(-0.6, -0.98, 1.95, 0.2, 0.3);
    bao(0.36, -1.18, 1.85, 0.2, 0.9);
    bao(-0.98, -0.1, 1.7, 0.23, 0.1);
    bao(1.1, 0.16, 1.8, 0.23, 0.6);
    bao(-0.74, 0.82, 1.2, 0.19, 0.5);
    bao(0.78, 0.98, 1.0, 0.17, 0.1);
    l.push(
      P(cyl(0.05, 0.085, 0.24, 6), '#ff7a3d', -0.06, 0.18, 0.86),
      P(sph(0.066, 6, 4), '#a8714f', -0.06, 0.36, 0.86),
      P(cyl(0.1, 0.06, 0.08, 6), '#ffd98a', -0.06, 0.45, 0.86),
      P(cyl(0.04, 0.066, 0.17, 6), '#4a8dff', 0.12, 0.15, 0.94),
      P(sph(0.056, 6, 4), '#a8714f', 0.12, 0.28, 0.94),
    ); // かごを のせて 歩く 人
    for (const [x, z] of [
      [-1.35, 0.5],
      [0.45, 0.45],
      [1.38, -0.55],
    ]) {
      l.push(P(ico(0.1), '#8fb84e', x, 0.1, z, { s: [1.4, 0.8, 1.2] }));
    }
    return l;
  },
  // 兵馬俑：ならんだ 土の 兵士と 馬（まちの 東の 外がわに ある）
  xian() {
    const T = ['#d9a27a', '#c98f69', '#e2b189'];
    const D = '#8a5a3f';
    const l = [
      P(flat(circle(1.64, 20), 0.05), '#a9cf7c'),
      P(box(2.62, 0.08, 1.96), '#c99a6b', 0, 0.08, 0),
      P(box(2.62, 0.52, 0.6), '#d3a677', 0, 0.3, -0.68),
      P(box(2.62, 0.3, 0.6), '#cb9d6e', 0, 0.19, -0.09),
      P(box(2.74, 0.7, 0.1), '#e3c08f', 0, 0.38, -1.02),
    ];
    for (const s of [-1, 1]) l.push(P(box(0.12, 0.4, 2.06), '#e3c08f', s * 1.31, 0.22, 0));
    const eye = (x, y, z, w, h, ry = 0) => P(new THREE.PlaneGeometry(w, h), '#3a241a', x, y, z, { ry });
    const A = '#a8724f';
    const man = (x, y, z, c, back) => {
      l.push(
        P(cyl(0.13, 0.2, 0.32, 6), c, x, y + 0.16, z),
        P(frus(0.29, 0.24, 0.21, 0.19), A, x, y + 0.38, z),
        P(back ? sph(0.14, 6, 4) : sph(0.15, 8, 5), c, x, y + 0.61, z),
        P(oct(0.068), D, x + 0.045, y + 0.775, z - 0.02),
        ...[-1, 1].map((s) => eye(x + s * 0.055, y + 0.63, z + (back ? 0.136 : 0.144), 0.034, 0.05, s * 0.3)),
      );
      if (back) return;
      for (const s of [-1, 1]) l.push(bar([x + s * 0.16, y + 0.46, z], [x + s * 0.165, y + 0.25, z + 0.08], 0.085, c));
      l.push(
        P(
          new THREE.ShapeGeometry(
            shp([
              [-0.045, 0.014],
              [0, -0.02],
              [0.045, 0.014],
              [0, -0.003],
            ]),
          ),
          '#3a241a',
          x,
          y + 0.565,
          z + 0.15,
        ),
      );
    };
    const horse = (x, y, z, c) => {
      for (const dx of [-0.085, 0.085]) {
        for (const dz of [-0.17, 0.13]) l.push(P(box(0.075, 0.28, 0.075), D, x + dx, y + 0.14, z + dz));
      }
      l.push(
        P(sph(0.19, 7, 5), c, x, y + 0.38, z - 0.02, { s: [0.9, 0.85, 1.45] }),
        bar([x, y + 0.44, z + 0.13], [x, y + 0.7, z + 0.2], 0.18, c, 0.14),
        P(frus(0.12, 0.17, 0.32, 0.11, 0.15), c, x, y + 0.68, z + 0.31, { rx: 2.2 }),
        P(box(0.05, 0.32, 0.09), D, x, y + 0.7, z + 0.12, { rx: 0.25 }),
      );
      for (const s of [-1, 1]) {
        l.push(
          P(cone(0.034, 0.11, 4), D, x + s * 0.055, y + 0.86, z + 0.21),
          eye(x + s * 0.083, y + 0.73, z + 0.28, 0.04, 0.05, s * 1.35),
        );
      }
    };
    for (const s of [-1, 1]) {
      man(s * 0.98, 0.12, 0.62, T[1]);
      horse(s * 0.33, 0.12, 0.58, s < 0 ? T[1] : T[2]);
      man(s * 0.66, 0.34, -0.08, T[0]);
      man(s * 0.98, 0.56, -0.68, T[2], true);
      man(s * 0.33, 0.56, -0.68, T[1], true);
    }
    man(0, 0.34, -0.08, T[2]);
    for (const x of [-1.08, 1.05]) l.push(P(ico(0.17), '#59b35a', x, 0.14, 1.18, { s: [1.2, 0.9, 1] }));
    return l;
  },
  // テーブルマウンテン：上が まっ平らな 山・テーブルクロスの ような 雲・ふもとの まちと ペンギン
  capetown() {
    seed = 111;
    const W = '#ffffff';
    const l = [
      P(cyl(1.62, 1.7, 0.56, 24), '#e9d9ac', 0, -0.285, 0),
      P(flat(circle(1.62, 24), 0.05), '#8fd07a'),
      P(
        flat(
          [
            [-1.42, 0.62],
            [-0.6, 0.92],
            [0.5, 0.9],
            [1.42, 0.6],
            [1.08, 1.12],
            [0.5, 1.48],
            [-0.5, 1.48],
            [-1.08, 1.12],
          ],
          0.065,
        ),
        '#4fb4ea',
      ),
    ];
    l.push(
      P(rough(frus(1.98, 2.5, 0.42, 0.9, 1.5), 0.1), '#6fae58', 0, 0.24, -0.4),
      P(rough(frus(1.76, 1.98, 0.32, 0.7, 0.94), 0.06), '#93a35f', 0, 0.6, -0.44),
    );
    const n = 11;
    const f = Array.from({ length: n }, (_, i) => [-0.86 + (i / (n - 1)) * 1.72, -0.13 + (i % 2 ? 0.08 : -0.03)]);
    l.push(
      P(flat([...f, [0.92, -0.45], [0.84, -0.78], [-0.84, -0.78], [-0.92, -0.45]], 0.6), '#b3a18a', 0, 0.74, 0),
      P(box(1.72, 0.05, 0.6), '#8fbf68', 0, 1.35, -0.47),
    ); // たいらな 上
    l.push(
      P(rough(cone(0.52, 1.06, 7), 0.1), '#a08f7a', -1.06, 0.56, -0.3),
      P(rough(cone(0.4, 0.7, 7), 0.08), '#a8987c', 1.12, 0.4, -0.12),
    ); // りょうがわの とがった 山
    const hem = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24;
      return [
        0.84 - t * 1.5,
        -(0.06 + Math.abs(Math.sin(t * Math.PI * 4)) ** 0.45 * (0.2 + 0.08 * Math.sin(t * 9 + 1))),
      ];
    });
    l.push(
      P(
        new THREE.ExtrudeGeometry(shp([[-0.66, 0.05], [0.84, 0.05], ...hem]), { depth: 0.07, bevelEnabled: false }),
        W,
        0,
        1.4,
        -0.075,
        { rx: -0.1 },
      ),
      P(box(1.5, 0.1, 0.62), W, 0.09, 1.42, -0.4),
    ); // 雲の テーブルクロス：前へ たれる
    for (const [x, z, r] of [
      [-0.6, -0.3, 0.19],
      [-0.3, -0.36, 0.25],
      [0.1, -0.3, 0.29],
      [0.5, -0.36, 0.25],
      [0.84, -0.3, 0.2],
    ]) {
      l.push(P(sph(r, 8, 5), W, x, 1.46, z, { s: [1.25, 0.68, 1.15] }));
    }
    for (const [x, z, h, k] of [
      [-0.62, 0.55, 0.16, '#ffd9a8'],
      [-0.38, 0.62, 0.22, W],
      [-0.12, 0.6, 0.18, '#f7c5c0'],
      [0.14, 0.64, 0.26, '#bfe3f5'],
      [0.4, 0.6, 0.17, '#fff0b8'],
    ]) {
      l.push(P(box(0.17, h, 0.16), k, x, 0.06 + h / 2, z), P(tri(0.2, 0.08, 0.18), '#e8694a', x, 0.06 + h, z));
    }
    const K = '#2b3440';
    const pen = (x, z, k, a) => {
      for (const g of [
        P(sph(0.12, 7, 5), K, 0, 0.17, 0, { s: [0.9, 1.3, 0.85] }),
        P(sph(0.1, 6, 4), W, 0, 0.16, 0.038, { s: [0.82, 1.25, 0.8] }),
        P(sph(0.088, 7, 5), K, 0, 0.36, 0),
        P(ico(0.062), W, 0, 0.345, 0.045),
        P(cone(0.024, 0.08, 4), '#ff9a2e', 0, 0.345, 0.12, { rx: 1.57 }),
        P(box(0.03, 0.15, 0.07), K, -0.115, 0.19, 0, { rz: -0.3 }),
        P(box(0.03, 0.15, 0.07), K, 0.115, 0.19, 0, { rz: 0.3 }),
      ]) {
        l.push(g.scale(k, k, k).rotateY(a).translate(x, 0.09, z));
      }
    };
    l.push(P(rough(ico(0.24), 0.05), '#e6dabd', 0.9, 0.05, 1.02, { s: [1.5, 0.4, 1] }));
    pen(0.78, 1.04, 1.1, -0.1);
    pen(1.06, 0.94, 0.85, 0.3);
    l.push(
      P(frus(0.13, 0.07, 0.07, 0.36, 0.24), W, -0.5, 0.1, 1.2, { ry: 1.2 }),
      P(
        new THREE.ShapeGeometry(
          shp([
            [0, 0],
            [0.2, 0],
            [0, 0.34],
          ]),
        ),
        '#ff6b5e',
        -0.52,
        0.14,
        1.2,
      ),
    );
    return l;
  },
  // 間欠泉：地面から ふき上がる お湯・青い 池・見て いる 人（ゆげは stage が うごかす）
  reykjavik() {
    seed = 121;
    const W = '#ffffff';
    const Z = 0.12;
    const l = [
      P(cyl(1.62, 1.7, 0.56, 24), '#c9b79a', 0, -0.285, 0),
      P(flat(circle(1.62, 24), 0.05), '#9cc873'),
      P(
        flat(
          circle(1.12, 16).map(([x, z], i) => [x * (1 + (i % 3) * 0.05), z * (1 + (i % 2) * 0.06) + Z]),
          0.075,
        ),
        '#dcc8a4',
      ),
    ];
    for (const [r, h, c] of [
      [0.72, 0.095, '#f6eed8'],
      [0.57, 0.11, '#7fd8ee'],
      [0.38, 0.125, '#3fa9dc'],
    ]) {
      l.push(
        P(
          flat(
            circle(r, 16).map(([x, z]) => [x, z + Z]),
            h,
          ),
          c,
        ),
      );
    }
    for (const [x, z, h, r] of [
      [-0.98, -0.98, 0.95, 0.52],
      [-0.2, -1.22, 1.2, 0.6],
      [0.72, -1.1, 0.9, 0.52],
    ]) {
      l.push(P(rough(cone(r, h, 7), 0.1), '#6f8496', x, h / 2, z), P(cone(r * 0.5, h * 0.5, 7), W, x, h * 0.76, z));
    }
    l.push(
      P(
        new THREE.LatheGeometry(
          [
            [0.3, 0],
            [0.15, 0.18],
            [0.12, 0.7],
            [0.2, 1.45],
            [0.24, 1.78],
            [0, 2.02],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          9,
        ),
        '#e6f7ff',
        0,
        0.1,
        Z,
      ),
    );
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566;
      l.push(
        bar(
          [Math.sin(a) * 0.1, 0.2, Z + Math.cos(a) * 0.1],
          [Math.sin(a) * 0.2, 1.6, Z + Math.cos(a) * 0.2],
          0.05,
          '#8fd6f4',
        ),
      );
    }
    for (const [x, y, z, r] of [
      [0, 2.06, 0, 0.21],
      [-0.2, 1.88, 0.06, 0.18],
      [0.21, 1.84, 0.04, 0.19],
      [0.02, 1.78, 0.2, 0.17],
    ]) {
      l.push(P(sph(r, 7, 5), W, x, y, z + Z));
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698 + 0.2;
      const R = 0.34 + (i % 3) * 0.08;
      l.push(
        P(oct(0.05), i % 2 ? '#8fd6f4' : W, Math.sin(a) * R, 1.6 - (i % 4) * 0.28, Z + Math.cos(a) * R, {
          s: [0.8, 1.6, 0.8],
        }),
      );
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + 0.5;
      l.push(P(ico(0.13), W, Math.sin(a) * 0.3, 0.15, Z + Math.cos(a) * 0.3, { s: [1.2, 0.8, 1.2] }));
    }
    for (const [x, z, c] of [
      [-0.74, 1.08, '#ff5d4a'],
      [-0.5, 1.22, '#ffd23f'],
      [0.78, 1.04, '#4a8dff'],
    ]) {
      l.push(
        P(cyl(0.05, 0.08, 0.22, 6), c, x, 0.16, z),
        P(sph(0.068, 6, 4), '#ffd7b0', x, 0.33, z),
        P(cone(0.07, 0.1, 6), c, x, 0.4, z),
      );
    }
    for (const [x, z, r] of [
      [-0.95, 0.42, 0.13],
      [1.02, 0.3, 0.16],
      [0.35, 1.08, 0.09],
      [-1.22, -0.2, 0.12],
    ]) {
      l.push(P(rough(ico(r), 0.04), '#8d8f92', x, 0.09, z));
    }
    return l;
  },
};
const cache = {};
export const landmarkGeo = (id) => (cache[id] ||= merge(LANDMARK_GEO[id]()));
// lift：カメラの がわ（南）が かげに なりすぎないよう、色を 少し 光らせる
export const landmarkMat = (lift = 0) => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  if (lift) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(2)};`,
      );
    };
  }
  return m;
};
export const SMOKE = { kagoshima: [0, 1.62, 0], reykjavik: [0.05, 1.75, 0] }; // けむりが 出る ところ
