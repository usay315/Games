// ランドマーク 14この 専用 3D（ぜんぶ 手づくり。画像も 外の モデルも 使わない）
// ・1つ ＝ 1つに まとめた 形（色は 頂点）。足もとの 半径は だいたい 1.5、前（カメラの がわ）は ＋z
// ・足すとき：下の LANDMARK_GEO に 形、data の landmarks に 場所と 文、`node tools/machitore/assets.mjs landmarks` で 写真（img/lm_*.webp）
import * as THREE from 'three';
import { part as P, merge } from './models3d.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h), cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n), ico = (r) => new THREE.IcosahedronGeometry(r, 0);
// 四角い 台（上と 下で 大きさが ちがう。お城の 石がき・屋根・ピラミッド）
const frus = (wt, wb, h, dt = wt, db = wb) => { const g = new THREE.BoxGeometry(1, h, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) > 0; p.setX(i, p.getX(i) * (t ? wt : wb)); p.setZ(i, p.getZ(i) * (t ? dt : db)); } return g; };
const tri = (w, h, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
const flat = (pts, h) => { const s = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2); }; // 上から 見た 形を 上へ のばす
const star = (n, R, r, turn = 0) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2 + turn, k = i % 2 ? r : R; return [Math.sin(a) * k, -Math.cos(a) * k]; });
const circle = (r, n = 28) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r]);
// 2つの 点を つなぐ 棒
const bar = (a, b, w, c, w2 = w) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = frus(w2, w, d.length()); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const m = A.add(B).multiplyScalar(0.5); return P(g, c, m.x, m.y, m.z); };
const pine = (x, y, z, s = 1, c = '#3f9d62') => [P(cone(0.2 * s, 0.34 * s, 6), c, x, y + 0.24 * s, z), P(cone(0.15 * s, 0.28 * s, 6), c, x, y + 0.42 * s, z), P(cyl(0.035 * s, 0.045 * s, 0.12 * s, 5), '#7d5335', x, y + 0.05 * s, z)];
const tree = (x, y, z, s = 1, c = '#59b35a') => [P(ico(0.2 * s), c, x, y + 0.3 * s, z), P(cyl(0.035 * s, 0.05 * s, 0.2 * s, 5), '#7d5335', x, y + 0.08 * s, z)];
const palm = (x, y, z, s = 1) => [P(cyl(0.03 * s, 0.05 * s, 0.6 * s, 5), '#a9794c', x, y + 0.3 * s, z), ...[0, 1, 2, 3, 4].map((i) => P(frus(0.02, 0.12, 0.34, 0.01, 0.03), '#4fb155', x + Math.sin(i * 1.257) * 0.14 * s, y + 0.6 * s, z + Math.cos(i * 1.257) * 0.14 * s, { s, rx: 1.95, ry: i * 1.257 }))];
// お城・お寺の 屋根：広がった 四角い 台 ＋ 上の むね
const roof = (w, d, h, y, c, z = 0, x = 0, top = 0.62) => P(frus(w * top, w, h, d * top, d), c, x, y + h / 2, z);
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const rough = (g, k) => { const p = g.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const id = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 100)).join(); if (!m.has(id)) m.set(id, [(rnd() - 0.5) * k, (rnd() - 0.5) * k * 0.6, (rnd() - 0.5) * k]); const d = m.get(id); p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]); } return g; };

export const LANDMARK_GEO = {
  // 五稜郭：星の 形の ほりと 石がき・まん中に 役所・まわりに さくら
  hakodate() {
    const T = Math.PI, l = [P(flat(star(5, 1.72, 1.12, T), 0.05), '#d9e7b8'), P(flat(star(5, 1.6, 1.0, T), 0.08), '#4fb4ea'), P(flat(star(5, 1.34, 0.82, T), 0.26), '#b9bfc4'), P(flat(star(5, 1.24, 0.74, T), 0.32), '#7ecb62'), P(flat(star(5, 0.98, 0.58, T), 0.27 + 0.06), '#e9dcae')];
    star(5, 1.03, 0, T).forEach(([x, z], i) => { if (i % 2 === 0) l.push(...tree(x, 0.3, z, 1.05, '#ffb3cf')); }); star(5, 0.66, 0, T + 0.62).forEach(([x, z], i) => { if (i % 2 === 0) l.push(...tree(x, 0.3, z, 0.72, i % 4 ? '#ffc4da' : '#5fbf5a')); });
    l.push(P(box(0.78, 0.2, 0.36), '#fff6e2', 0, 0.43, 0.02), roof(0.94, 0.52, 0.17, 0.53, '#5b6675', 0.02), P(box(0.3, 0.2, 0.3), '#fff6e2', 0, 0.44, 0.22), roof(0.42, 0.4, 0.14, 0.54, '#5b6675', 0.24), P(box(0.17, 0.24, 0.17), '#fff6e2', 0, 0.8, 0.02), roof(0.3, 0.3, 0.12, 0.92, '#4d5766', 0.02, 0, 0.2), P(box(0.12, 0.14, 0.02), '#8a5f3c', 0, 0.41, 0.38));
    l.push(P(box(0.13, 0.05, 0.5), '#c79a63', 0, 0.3, 1.02)); return l;
  },
  // 山寺：岩の がけの 上の おどう・長い 石だん
  yamagata() {
    seed = 11; const l = [P(rough(cyl(0.85, 1.6, 0.62, 11), 0.16), '#7fae68', 0, 0.28, 0), P(rough(frus(0.95, 1.7, 1.2, 0.8, 1.35), 0.26), '#a59a8c', -0.32, 1.05, -0.35), P(rough(frus(0.62, 1.0, 0.9, 0.55, 0.9), 0.2), '#b3a796', 0.55, 1.0, -0.3), P(rough(ico(0.36), 0.12), '#978c7e', 0.92, 0.72, 0.34), P(rough(ico(0.28), 0.1), '#a59a8c', -1.02, 0.66, 0.4)];
    const st = [[0.62, 0.12, 1.3], [0.35, 0.62, 0.72], [-0.3, 0.86, 0.5], [0.12, 1.32, 0.16], [0.42, 1.48, 0.0]]; // 石だん（ジグザグ）
    for (let i = 0; i + 1 < st.length; i++) { const [a, b] = [st[i], st[i + 1]], n = 7; for (let k = 0; k < n; k++) { const t = k / n; l.push(P(box(0.3, 0.12, 0.17), k % 2 ? '#e8e2d5' : '#d5cdbd', a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)); } }
    const hall = (x, y, z, w, stilts) => { if (stilts) for (const dx of [-0.36, 0, 0.36]) l.push(P(box(0.05, 0.5, 0.05), '#6b4a30', x + dx * w * 1.5, y - 0.24, z + 0.2)); l.push(P(box(w * 1.3, 0.06, 0.58), '#8a5f3c', x, y, z + 0.02), P(box(w, 0.3, 0.38), '#a8744a', x, y + 0.17, z), P(box(w * 0.7, 0.18, 0.02), '#fff3dc', x, y + 0.17, z + 0.2), roof(w * 1.5, 0.74, 0.22, y + 0.32, '#5e554d', z), P(tri(w * 0.9, 0.2, 0.5), '#6e645a', x, y + 0.5, z)); l.at(-2).translate(x, 0, 0); };
    hall(-0.36, 1.72, -0.3, 0.6, true); hall(0.56, 1.5, -0.32, 0.36, false);
    for (const [x, y, z, s] of [[-1.2, 0.3, -0.5, 1.5], [-1.25, 0.2, 0.25, 1.2], [-0.72, 0.5, 0.75, 1.3], [1.15, 0.35, -0.35, 1.5], [1.2, 0.15, 0.6, 1.1], [-0.2, 0.2, 1.05, 1.1], [0.2, 1.3, -0.85, 1.4], [-0.9, 1.2, -0.75, 1.3], [1.0, 0.1, 1.05, 1]]) l.push(...pine(x, y, z, s, z > 0.5 ? '#4aa86a' : '#38905a')); return l;
  },
  // 634メートルの タワー：三本足から 丸い 柱へ・2つの てんぼう台・細い 先
  tokyo() {
    const l = [P(flat(circle(1.05), 0.08), '#dfe6ea'), P(flat(circle(0.8), 0.13), '#c6d2da')], A = [0, 2.094, 4.189].map((a) => a + 0.5);
    for (const a of A) { l.push(bar([Math.sin(a) * 0.62, 0.1, Math.cos(a) * 0.62], [Math.sin(a) * 0.22, 2.7, Math.cos(a) * 0.22], 0.17, '#f4f9fc', 0.12)); for (let k = 0; k < 6; k++) { const b = a + 2.094, y = 0.3 + k * 0.4, r = (v) => 0.62 - (v - 0.1) * 0.154; l.push(bar([Math.sin(a) * r(y), y, Math.cos(a) * r(y)], [Math.sin(b) * r(y + 0.4), y + 0.4, Math.cos(b) * r(y + 0.4)], 0.045, '#c3d6e2'), bar([Math.sin(b) * r(y), y, Math.cos(b) * r(y)], [Math.sin(a) * r(y + 0.4), y + 0.4, Math.cos(a) * r(y + 0.4)], 0.045, '#c3d6e2')); } }
    for (let k = 0; k < 9; k++) l.push(P(cyl(0.225 - k * 0.006, 0.23 - k * 0.006, 0.3, 14), k % 2 ? '#d3e2ec' : '#f4f9fc', 0, 0.3 + k * 0.3, 0));
    l.push(P(cyl(0.44, 0.27, 0.2, 18), '#eaf3f8', 0, 3.02, 0), P(cyl(0.45, 0.45, 0.13, 18), '#6fc4ee', 0, 3.18, 0), P(cyl(0.36, 0.44, 0.09, 18), '#ffffff', 0, 3.29, 0), P(cyl(0.17, 0.2, 0.62, 12), '#dfeaf2', 0, 3.62, 0), P(cyl(0.3, 0.2, 0.13, 16), '#eaf3f8', 0, 3.96, 0), P(cyl(0.3, 0.3, 0.1, 16), '#6fc4ee', 0, 4.07, 0), P(cyl(0.2, 0.29, 0.07, 16), '#ffffff', 0, 4.16, 0), P(cyl(0.085, 0.11, 0.62, 8), '#eef4f8', 0, 4.5, 0), P(cyl(0.05, 0.07, 0.42, 8), '#cfdde6', 0, 5.0, 0), P(cyl(0.012, 0.035, 0.4, 6), '#ffffff', 0, 5.4, 0));
    for (const [x, z, h, c] of [[-0.95, 0.55, 0.42, '#ffd9a8'], [-0.72, 0.86, 0.3, '#bfe3f5'], [0.98, 0.42, 0.36, '#f7c5c0'], [0.82, -0.7, 0.5, '#d8d2f0'], [-0.9, -0.55, 0.56, '#cfe8cf']]) l.push(P(box(0.26, h, 0.26), c, x, h / 2 + 0.03, z), P(box(0.28, 0.04, 0.28), '#ffffff', x, h + 0.05, z)); l.push(...tree(0.55, 0.05, 0.95, 0.8), ...tree(0.1, 0.05, 1.12, 0.7), ...tree(-0.35, 0.05, 1.08, 0.75)); return l;
  },
  // 恐竜の 博物館：銀色の たまごの ドーム・草を 食べる 首の 長い 恐竜
  fukui() {
    const l = [P(flat(circle(1.6), 0.06), '#a5dc7c'), P(box(1.9, 0.26, 0.8), '#eef0ee', -0.12, 0.18, -0.62), P(box(1.7, 0.1, 0.02), '#7cc7ea', -0.12, 0.22, -0.21)];
    const e = sph(0.72, 18, 12); l.push(P(e, '#ccd6de', -0.42, 0.66, -0.62, { s: [1.18, 0.86, 1] })); for (const [y, r] of [[0.46, 0.7], [0.66, 0.725], [0.86, 0.69], [1.04, 0.57]]) l.push(P(new THREE.TorusGeometry(r, 0.013, 4, 26), '#9fb0bd', -0.42, y, -0.62, { rx: Math.PI / 2, s: [1.18, 1, 1] }));
    l.push(P(box(0.36, 0.3, 0.3), '#dfe4e2', 0.72, 0.42, -0.62), P(box(0.4, 0.05, 0.34), '#ffffff', 0.72, 0.59, -0.62));
    const G = '#5fbf6a', g2 = '#a6e08c', X = 0.32, Z = 0.55; // 恐竜
    l.push(P(sph(0.36, 12, 9), G, X, 0.62, Z, { s: [1.35, 0.92, 0.86] }), P(sph(0.3, 10, 7), g2, X, 0.52, Z, { s: [1.25, 0.8, 0.8] })); for (const [dx, dz] of [[-0.26, 0.17], [0.24, 0.17], [-0.26, -0.17], [0.24, -0.17]]) l.push(P(cyl(0.085, 0.1, 0.44, 8), '#4fae5b', X + dx, 0.26, Z + dz));
    const nk = [[0.36, 0.74], [0.54, 0.98], [0.64, 1.26], [0.68, 1.54]]; nk.forEach(([x, y], i) => { const n = nk[i + 1]; if (n) l.push(bar([X + x, y, Z], [X + n[0], n[1], Z], 0.25 - i * 0.05, G, 0.2 - i * 0.045)); l.push(P(sph(0.13 - i * 0.018, 8, 6), G, X + x, y, Z)); });
    l.push(P(sph(0.13, 10, 8), G, X + 0.78, 1.6, Z, { s: [1.45, 0.92, 0.95] }), ...[-1, 1].map((s) => P(sph(0.032, 6, 5), '#14213a', X + 0.8, 1.65, Z + 0.105 * s)), P(sph(0.014, 5, 4), '#ffffff', X + 0.81, 1.665, Z + 0.133));
    const tl = [[-0.4, 0.62, 0.24], [-0.72, 0.5, 0.17], [-1.04, 0.5, 0.1], [-1.32, 0.62, 0.03]]; tl.forEach((a, i) => { const b = tl[i + 1]; if (b) l.push(bar([X + a[0], a[1], Z], [X + b[0], b[1], Z], a[2], G, b[2])); }); for (let i = 0; i < 6; i++) l.push(P(cone(0.05, 0.1, 5), '#ffb35c', X - 0.36 + i * 0.14, 0.96 - Math.abs(i - 2.4) * 0.028, Z));
    l.push(...tree(1.28, 0.04, -0.1, 1.1), ...tree(-1.2, 0.04, 0.5, 1), ...pine(1.2, 0.04, 0.95, 1), ...tree(-0.7, 0.04, 1.15, 0.8, '#7ccf5e')); return l;
  },
  // 姫路城：石がき・白い かべ・かさなる 屋根・金の しゃち
  himeji() {
    const l = [P(flat(circle(1.6), 0.07), '#9ad47a')], W = '#ffffff', R = '#8794a3', S = '#c9c0ae';
    const keep = (x, z, b, n, k, h0) => { l.push(P(frus(b * 1.02, b * 1.34, h0, b * 0.86, b * 1.16), S, x, 0.05 + h0 / 2, z)); let y = 0.05 + h0, w = b; for (let i = 0; i < n; i++) { const h = 0.27 * k; l.push(P(box(w, h, w * 0.82), W, x, y + h / 2, z)); for (let q = -1; q <= 1; q++) if (w > 0.4 || q === 0) l.push(P(box(0.05 * k, 0.1 * k, 0.02), '#4d5766', x + q * w * 0.28, y + h * 0.45, z + w * 0.41)); y += h; const last = i === n - 1; l.push(roof(w * 1.36, w * 1.18, (last ? 0.2 : 0.13) * k, y, R, z, x, last ? 0.5 : 0.74), roof(w * 1.4, w * 1.22, 0.03 * k, y - 0.02 * k, '#e6ebf0', z, x, 1)); if (i === 0 || i === 2) l.push(P(tri(w * 0.5, 0.2 * k, 0.12), W, x, y + 0.0, z + w * 0.53), P(tri(w * 0.62, 0.25 * k, 0.05), R, x, y + 0.005, z + w * 0.5)); y += (last ? 0.2 : 0.12) * k; w *= last ? 1 : 0.83; }
      l.push(P(tri(w * 0.62, 0.17 * k, w * 0.66), R, x, y - 0.03, z, { ry: Math.PI / 2 })); return y; };
    const y = keep(0.12, -0.25, 1.02, 5, 1, 0.55); for (const s of [-1, 1]) l.push(P(cone(0.04, 0.13, 5), '#ffd23f', 0.12 + s * 0.19, y + 0.17, -0.25, { rz: s * 0.3 }));
    keep(-0.95, 0.1, 0.5, 3, 0.85, 0.4); keep(1.05, 0.2, 0.44, 2, 0.85, 0.36); l.push(P(frus(1.9, 2.1, 0.24, 0.2, 0.34), S, 0, 0.17, 0.86), P(box(1.86, 0.2, 0.1), W, 0, 0.38, 0.86), roof(1.96, 0.26, 0.1, 0.47, R, 0.86), P(box(0.32, 0.4, 0.3), W, 0.35, 0.3, 0.92), roof(0.5, 0.46, 0.15, 0.5, R, 0.92, 0.35), P(box(0.18, 0.22, 0.02), '#8a5f3c', 0.35, 0.2, 1.08));
    for (const [x, z] of [[-1.3, 0.75], [1.35, -0.45], [-1.2, -0.7], [1.3, 0.85], [-0.55, 1.2]]) l.push(...tree(x, 0.05, z, 0.95, '#ffb9d2')); return l;
  },
  // 宮島の 大鳥居：海に 立つ 朱色の 門
  hiroshima() {
    const V = '#f2552c', l = [P(cyl(1.5, 1.62, 0.56, 28), '#efe0b2', 0, -0.285, 0), P(flat(circle(1.5), 0.03), '#5fd0ee'), P(flat(circle(1.05), 0.05), '#a8ecf4'), P(flat(circle(0.62, 16), 0.07), '#d8f7f5')];
    for (const s of [-1, 1]) { l.push(P(cyl(0.115, 0.165, 1.9, 10), V, s * 0.72, 0.98, 0, { rz: s * 0.055 }), P(cyl(0.19, 0.2, 0.16, 10), '#3b3f47', s * 0.77, 0.1, 0)); for (const z of [-0.48, 0.48]) l.push(P(cyl(0.075, 0.09, 1.02, 8), V, s * 0.77, 0.5, z), P(box(0.17, 0.05, 0.17), '#3b3f47', s * 0.77, 1.03, z), P(cyl(0.1, 0.11, 0.12, 8), '#3b3f47', s * 0.77, 0.08, z)); l.push(P(box(0.08, 0.08, 1.12), V, s * 0.765, 0.8, 0), P(box(0.08, 0.08, 1.12), V, s * 0.765, 0.42, 0)); }
    l.push(P(box(1.94, 0.13, 0.13), V, 0, 1.45, 0), P(box(0.24, 0.3, 0.1), '#2f7d5a', 0, 1.68, 0.02), P(box(0.17, 0.22, 0.12), '#ffd23f', 0, 1.68, 0.03));
    for (let i = -5; i <= 5; i++) { const x = i * 0.2, up = (i / 5) ** 2 * 0.15, r = -(i / 5) * 0.14 * -1; l.push(P(box(0.215, 0.13, 0.19), V, x, 1.9 + up, 0, { rz: r }), P(box(0.225, 0.075, 0.33), '#6d4a35', x * 1.03, 2.01 + up, 0, { rz: r })); }
    for (const [x, z, a] of [[-1.15, 0.7, 0.3], [1.1, 0.85, -0.4], [0.2, 1.1, 0], [-0.4, -0.95, 0.2]]) l.push(P(box(0.36, 0.012, 0.035), '#ffffff', x, 0.045, z, { ry: a })); l.push(P(frus(0.2, 0.1, 0.1, 0.55, 0.36), '#a9794c', 1.12, 0.08, 0.35, { ry: 0.5 }), P(cone(0.09, 0.09, 8), '#ffe9a8', 1.12, 0.26, 0.35), P(sph(0.055, 7, 6), '#ffd7b0', 1.12, 0.2, 0.35)); return l;
  },
  // かずら橋：谷に かかる つるの つり橋
  miyoshi() {
    seed = 5; const l = [P(flat(circle(1.55), 0.05), '#8ed37a'), P(box(0.72, 0.03, 2.86), '#56bdf0', 0, 0.06, 0)], Y = 1.05;
    for (const s of [-1, 1]) { l.push(P(rough(frus(0.78, 1.02, 1.05, 2.0, 2.5), 0.16), '#9c9283', s * 0.98, 0.52, 0), P(rough(frus(0.6, 0.86, 0.26, 1.7, 2.1), 0.1), '#6dbb58', s * 1.02, 1.12, 0)); for (const z of [-0.2, 0.2]) l.push(P(cyl(0.06, 0.08, 0.86, 7), '#7d5335', s * 0.66, 1.5, z)); l.push(P(box(0.08, 0.08, 0.56), '#7d5335', s * 0.66, 1.86, 0)); for (const [z, k] of [[-0.75, 1.5], [0.72, 1.35], [-0.35, 1.1]]) l.push(...pine(s * (1.12 + (z > 0 ? 0.05 : 0)), 1.18, z, k)); }
    const sag = (x) => 1.2 - (1 - (x / 0.66) ** 2) * 0.17; for (let i = -6; i <= 6; i++) { const x = i * 0.105; l.push(P(box(0.07, 0.035, 0.36), i % 2 ? '#c08a55' : '#a8744a', x, sag(x), 0)); }
    for (const z of [-0.2, 0.2]) for (let i = -6; i < 6; i++) { const x = i * 0.11, x2 = x + 0.11, u = (q) => 1.82 - (1 - (q / 0.66) ** 2) * 0.36; l.push(bar([x, u(x), z], [x2, u(x2), z], 0.05, '#6f8a3a'), bar([x, u(x), z], [x, sag(x), z], 0.024, '#8a9a4a')); if (i % 3 === 0) l.push(P(ico(0.05), '#78b94a', x, u(x), z)); }
    for (const [x, z, r] of [[0.16, 0.7, 0.12], [-0.2, 1.0, 0.1], [0.2, -0.8, 0.12], [-0.1, -0.55, 0.08], [0.05, 1.25, 0.08]]) l.push(P(rough(ico(r), 0.03), '#c9c4ba', x, 0.09, z)); for (const z of [-1.1, -0.2, 0.45, 1.15]) l.push(P(box(0.3, 0.012, 0.04), '#ffffff', -0.05, 0.085, z, { ry: 0.3 })); return l;
  },
  // 桜島：海の 火山（けむりは stage が うごかす）
  kagoshima() {
    seed = 21; const g = new THREE.LatheGeometry([[1.72, 0], [1.42, 0.2], [1.05, 0.56], [0.74, 1.02], [0.5, 1.46], [0.36, 1.66], [0.25, 1.62], [0.1, 1.42], [0, 1.4]].map(([x, y]) => new THREE.Vector2(x, y)), 15); const h = rough(g, 0.13), q = h.toNonIndexed(), p = q.attributes.position, c = new Float32Array(p.count * 3), C = [['#6fb861', 0.28], ['#8fae6b', 0.62], ['#a08d78', 1.05], ['#8b7d74', 1.5], ['#75675f', 9]].map(([a, b]) => [new THREE.Color(a), b]), hot = new THREE.Color('#ff7a3d');
    for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, r = Math.hypot((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3), k = r < 0.14 ? hot : C.find((v) => y < v[1])[0]; for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.deleteAttribute('uv');
    const l = [q, P(cyl(1.86, 1.95, 0.56, 28), '#e9d6a0', 0, -0.285, 0), P(flat(circle(1.86), 0.05), '#f1e0b0')]; for (const [a, r, s] of [[0.3, 1.42, 0.9], [0.9, 1.5, 0.8], [1.7, 1.46, 0.9], [-0.5, 1.45, 0.8], [-1.2, 1.5, 0.9], [2.6, 1.45, 0.8], [-2.3, 1.48, 0.9]]) l.push(...tree(Math.sin(a) * r, 0.12, Math.cos(a) * r, s, '#4fae5b')); for (const [x, z, c2] of [[0.1, 1.55, '#ff8a5c'], [-0.22, 1.5, '#ffffff'], [0.42, 1.48, '#ffd85c']]) l.push(P(box(0.16, 0.13, 0.14), '#fff6e2', x, 0.2, z), P(tri(0.2, 0.1, 0.18), c2 === '#ffffff' ? '#7cc7ea' : c2, x, 0.26, z)); return l;
  },

  // 万里の長城：山の 尾根を うねる かべと 見はり台
  beijing() {
    seed = 9; const l = [P(rough(frus(1.9, 3.1, 0.34, 1.6, 2.7), 0.14), '#86c56c', 0, 0.16, 0)]; for (const [x, z, r, h] of [[-0.85, -0.45, 0.85, 1.0], [0.1, -0.2, 0.8, 0.72], [0.95, -0.55, 0.8, 1.3], [-0.2, 0.7, 0.75, 0.5], [1.05, 0.5, 0.6, 0.5]]) l.push(P(rough(cone(r, h, 9), 0.1), h > 0.9 ? '#6fae5c' : '#7cbd63', x, h / 2 + 0.24, z));
    const path = [[-1.35, 0.42, 0.55], [-1.05, 0.86, 0.1], [-0.72, 1.12, -0.28], [-0.3, 0.86, -0.12], [0.06, 0.82, 0.04], [0.42, 0.94, -0.18], [0.8, 1.32, -0.42], [1.12, 1.08, -0.2], [1.36, 0.62, 0.3]];
    for (let i = 0; i + 1 < path.length; i++) { const a = new THREE.Vector3(...path[i]), b = new THREE.Vector3(...path[i + 1]), n = 4; for (let k = 0; k < n; k++) { const p = a.clone().lerp(b, (k + 0.5) / n), ry = Math.atan2(b.x - a.x, b.z - a.z), len = a.distanceTo(b) / n; l.push(P(box(0.2, 0.62, len * 1.12), k % 2 ? '#dcc9a2' : '#d2bd93', p.x, p.y - 0.12, p.z, { ry })); for (const s of [-1, 1]) l.push(P(box(0.045, 0.1, len * 0.55), '#c2ab7f', p.x + Math.cos(ry) * 0.09 * s, p.y + 0.24, p.z - Math.sin(ry) * 0.09 * s, { ry })); } }
    for (const [i, s] of [[0, 0.85], [2, 1.05], [4, 0.9], [6, 1.15], [8, 0.85]]) { const [x, y, z] = path[i]; l.push(P(frus(0.36, 0.42, 0.72), '#cdb88c', x, y + 0.05, z, { s }), P(box(0.44, 0.06, 0.44), '#b9a272', x, y + 0.42 * s, z, { s }), ...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]].map(([a, b]) => P(box(0.1, 0.1, 0.1), '#cdb88c', x + a * 0.17 * s, y + 0.5 * s, z + b * 0.17 * s, { s })), P(box(0.1, 0.16, 0.02), '#5d4a35', x, y + 0.12 * s, z + 0.205 * s, { s })); }
    for (const [x, y, z] of [[-1.2, 0.25, 1.0], [0.3, 0.42, 1.05], [-0.75, 0.3, 1.2], [1.45, 0.25, 0.8], [-1.55, 0.2, -0.2], [0.75, 0.3, 1.15]]) l.push(...pine(x, y, z, 1)); return l;
  },
  // エッフェル塔：4本の 足が 上で 1本に なる 鉄の 塔
  paris() {
    const C = '#a8744a', D = '#8a5c38', l = [P(flat([[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]], 0.05), '#a5dc7c'), P(box(0.5, 0.07, 2.6), '#f0e3c0', 0, 0.035, 0), P(box(2.6, 0.068, 0.5), '#f0e3c0', 0, 0.035, 0)];
    const w = (y) => 0.05 + 0.92 * Math.exp(-y * 0.92), Y = [0.08, 0.45, 0.85, 1.25, 1.7, 2.2, 2.75, 3.35, 4.0]; // 外の はばの 半分
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let i = 0; i + 1 < Y.length; i++) { const a = w(Y[i]), b = w(Y[i + 1]), t = 0.26 * Math.exp(-Y[i] * 0.42) + 0.035, t2 = 0.26 * Math.exp(-Y[i + 1] * 0.42) + 0.035; if (i < 4) { l.push(bar([sx * (a - t * 0.4), Y[i], sz * (a - t * 0.4)], [sx * (b - t2 * 0.4), Y[i + 1], sz * (b - t2 * 0.4)], t, i % 2 ? C : '#b58054', t2)); } }
    for (let i = 4; i + 1 < Y.length; i++) l.push(P(frus(w(Y[i + 1]) * 2, w(Y[i]) * 2, Y[i + 1] - Y[i]), i % 2 ? '#b58054' : C, 0, (Y[i] + Y[i + 1]) / 2, 0)); for (let i = 4; i + 1 < Y.length; i++) for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const a = w(Y[i]) * 0.9, b = w(Y[i + 1]) * 0.9, k = (x, y, z) => [x * Math.cos(r) + z * Math.sin(r), y, z * Math.cos(r) - x * Math.sin(r)]; l.push(bar(k(-a, Y[i], a * 1.13), k(b, Y[i + 1], b * 1.13), 0.03, D), bar(k(a, Y[i], a * 1.13), k(-b, Y[i + 1], b * 1.13), 0.03, D)); }
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) l.push(P(new THREE.TorusGeometry(0.56, 0.04, 5, 14, Math.PI), D, Math.sin(r) * 0.72, 0.18, Math.cos(r) * 0.72, { ry: r }));
    l.push(P(box(1.24, 0.12, 1.24), D, 0, 0.88, 0), P(box(1.32, 0.05, 1.32), '#c79a63', 0, 0.96, 0), P(box(0.64, 0.1, 0.64), D, 0, 1.72, 0), P(box(0.72, 0.045, 0.72), '#c79a63', 0, 1.79, 0), P(box(0.24, 0.12, 0.24), D, 0, 4.04, 0), P(box(0.28, 0.04, 0.28), '#c79a63', 0, 4.11, 0), P(cyl(0.06, 0.09, 0.2, 8), C, 0, 4.22, 0), P(cyl(0.012, 0.035, 0.5, 6), D, 0, 4.55, 0));
    for (const [x, z] of [[-1.1, 0.55], [-1.1, 1.05], [1.1, 0.55], [1.1, 1.05], [-1.1, -0.7], [1.1, -0.7], [-0.6, 1.12], [0.6, 1.12]]) l.push(...tree(x, 0.04, z, 0.78)); return l;
  },
  // ピラミッドと スフィンクス
  cairo() {
    const l = [P(flat(circle(1.75), 0.05), '#f2d48c')], A = '#e8c274', B = '#dcb263';
    const pyr = (x, z, w, h, n, cap) => { for (let i = 0; i < n; i++) { const a = 1 - i / n, b = 1 - (i + 1) / n, c = cap && i >= n - 2; l.push(P(frus(w * (b + 0.02), w * a, h / n), c ? '#fff3d6' : i % 2 ? A : B, x, 0.04 + (h / n) * (i + 0.5), z)); } };
    pyr(-0.55, -0.5, 1.75, 1.42, 9, false); pyr(0.72, -0.72, 1.25, 1.06, 8, true); pyr(1.32, 0.1, 0.62, 0.48, 5, false);
    const S = '#d9a85a', X = 0.2, Z = 0.72; l.push(P(box(0.42, 0.24, 1.0), '#e3bf7c', X, 0.14, Z - 0.05), P(sph(0.21, 9, 7), S, X, 0.36, Z - 0.32, { s: [0.95, 0.85, 1.6] }), P(box(0.36, 0.3, 0.32), S, X, 0.4, Z + 0.12), ...[-1, 1].map((s) => P(box(0.11, 0.1, 0.5), S, X + s * 0.13, 0.31, Z + 0.44)), P(frus(0.3, 0.46, 0.36, 0.22, 0.28), '#e9c678', X, 0.68, Z + 0.14), P(box(0.24, 0.27, 0.2), '#edc98a', X, 0.71, Z + 0.24), P(frus(0.2, 0.32, 0.1, 0.2, 0.3), '#d9a85a', X, 0.9, Z + 0.16), ...[-1, 1].flatMap((s) => [P(box(0.05, 0.03, 0.01), '#5d4a35', X + s * 0.06, 0.76, Z + 0.345), P(box(0.07, 0.3, 0.05), '#c9954a', X + s * 0.18, 0.62, Z + 0.24)]), P(box(0.035, 0.07, 0.03), '#d9a85a', X, 0.71, Z + 0.35), P(box(0.09, 0.02, 0.01), '#a8744a', X, 0.64, Z + 0.345));
    l.push(...palm(-1.05, 0.04, 0.75, 1.25), ...palm(-0.8, 0.04, 1.05, 1), ...palm(1.2, 0.04, 0.95, 1.1)); return l;
  },
  // 自由の女神：星の 形の 台・たいまつ・7本の とげの かんむり
  newyork() {
    const G = '#79c9ae', g2 = '#5fb396', S = '#e6d6b4', l = [P(flat(circle(1.42), 0.1), '#8fd07a'), P(flat(circle(1.55), 0.06), '#d9cfb8'), P(flat(star(11, 1.08, 0.86), 0.34), '#cdbb95'), P(frus(0.74, 0.92, 0.36), S, 0, 0.5, 0), P(frus(0.6, 0.7, 0.7), '#efe2c4', 0, 1.0, 0), P(box(0.76, 0.09, 0.76), S, 0, 1.38, 0), ...[-1, 1].flatMap((s) => [P(box(0.09, 0.42, 0.02), '#b3a17c', s * 0.15, 1.0, 0.335), P(box(0.02, 0.42, 0.09), '#b3a17c', 0.335 * s, 1.0, 0)])];
    l.push(P(cyl(0.19, 0.36, 1.1, 10), G, 0, 1.96, 0), P(cyl(0.2, 0.22, 0.42, 10), G, 0, 2.62, 0, { s: [1.12, 1, 0.9] })); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; l.push(bar([Math.sin(a) * 0.355, 1.43, Math.cos(a) * 0.355], [Math.sin(a) * 0.2, 2.5, Math.cos(a) * 0.2], 0.075, i % 2 ? g2 : '#8bd6bd', 0.04)); }
    l.push(bar([-0.22, 2.78, 0.18], [0.24, 2.2, 0.27], 0.12, '#8bd6bd'), P(cyl(0.07, 0.08, 0.14, 8), G, 0, 2.88, 0), P(sph(0.165, 10, 9), G, 0, 3.04, 0.01, { s: [0.92, 1.12, 0.98] }), P(cyl(0.175, 0.17, 0.06, 12), g2, 0, 3.14, 0), P(sph(0.13, 8, 6), g2, 0, 3.1, -0.08), ...[-1, 1].map((s) => P(box(0.035, 0.018, 0.01), '#3b6f5e', s * 0.055, 3.05, 0.165)), P(box(0.025, 0.06, 0.035), g2, 0, 3.02, 0.17));
    for (let i = 0; i < 7; i++) { const a = -1.32 + i * 0.44; l.push(P(cone(0.026, 0.27, 5), '#8bd6bd', Math.sin(a) * 0.27, 3.17 + Math.cos(a) * 0.17, 0.03, { rz: -a })); }
    l.push(bar([-0.2, 2.76, 0], [-0.4, 3.18, 0.03], 0.13, G, 0.1), bar([-0.4, 3.16, 0.03], [-0.36, 3.62, 0.03], 0.1, G, 0.07), P(cyl(0.1, 0.045, 0.15, 8), g2, -0.36, 3.68, 0.03), P(sph(0.1, 8, 7), '#ffd23f', -0.36, 3.85, 0.03, { s: [0.85, 1.35, 0.85] }), P(cone(0.05, 0.14, 6), '#ff9a3d', -0.36, 4.0, 0.03)); l.push(bar([0.21, 2.74, 0.02], [0.31, 2.4, 0.18], 0.11, G), P(box(0.2, 0.32, 0.06), '#a5e3cd', 0.31, 2.44, 0.24, { rx: -0.2, rz: 0.12 }));
    for (const [x, z] of [[-1.15, 0.5], [1.15, 0.5], [-1.1, -0.55], [1.12, -0.5], [-0.62, 1.12], [0.62, 1.12]]) l.push(...tree(x, 0.08, z, 0.75)); return l;
  },
  // モアイ：石の 台に ならぶ
  easterisland() {
    seed = 3; const l = [P(flat(circle(1.6), 0.08), '#9fd67a'), P(rough(frus(2.5, 2.8, 0.22, 0.62, 0.9), 0.06), '#8b857c', 0, 0.18, -0.15), P(rough(frus(2.7, 2.9, 0.1, 0.5, 0.7), 0.05), '#a39c91', 0, 0.1, 0.42)];
    const moai = (x, z, s, c, hat) => { const y0 = 0.28, a = (g, cc, dx, y, dz, o = {}) => l.push(P(g, cc, x + dx * s, y0 + y * s, z + dz * s, { ...o, s: o.s ? (Array.isArray(o.s) ? o.s.map((v) => v * s) : o.s * s) : s })), d = '#6f6a63';
      a(frus(0.4, 0.46, 0.56, 0.26, 0.32), c, 0, 0.28, 0); a(box(0.09, 0.44, 0.2), c, -0.24, 0.28, 0.02); a(box(0.09, 0.44, 0.2), c, 0.24, 0.28, 0.02); a(box(0.3, 0.05, 0.05), d, 0, 0.1, 0.17); a(frus(0.32, 0.36, 0.62, 0.26, 0.3), c, 0, 0.86, 0.03); a(box(0.34, 0.08, 0.1), c, 0, 1.03, 0.17); a(frus(0.07, 0.12, 0.3, 0.05, 0.13), c, 0, 0.86, 0.2); a(box(0.19, 0.05, 0.08), c, 0, 0.67, 0.17); a(box(0.17, 0.018, 0.03), d, 0, 0.7, 0.2); a(frus(0.26, 0.22, 0.12, 0.12, 0.1), c, 0, 0.59, 0.14); for (const q of [-1, 1]) { a(box(0.09, 0.055, 0.02), '#4d4943', q * 0.095, 0.965, 0.178); a(box(0.05, 0.38, 0.12), c, q * 0.2, 0.84, 0.0); } if (hat) { a(cyl(0.2, 0.22, 0.2, 10), '#b5523b', 0, 1.27, 0.02); a(cyl(0.1, 0.13, 0.08, 8), '#a3452f', 0, 1.41, 0.02); } };
    moai(-1.05, -0.15, 0.98, '#9a948a'); moai(-0.52, -0.15, 1.12, '#a7a196', true); moai(0.03, -0.15, 1.24, '#9a948a'); moai(0.58, -0.15, 1.08, '#aaa499'); moai(1.09, -0.15, 0.95, '#979187');
    for (const [x, z, r] of [[-0.9, 0.95, 0.09], [0.5, 1.15, 0.11], [1.2, 0.8, 0.08], [-0.3, 1.25, 0.07]]) l.push(P(rough(ico(r), 0.03), '#8b857c', x, 0.1, z)); l.push(...palm(-1.25, 0.06, 0.62, 1), ...palm(1.38, 0.06, -0.55, 1.15)); return l;
  },
  // 海べの オペラハウス：ヨットの ほ・貝がらの ような 白い 屋根
  sydney() {
    const l = [P(flat([[-1.35, -1.25], [1.15, -1.25], [1.3, 0.7], [0.75, 1.5], [-0.75, 1.5], [-1.35, 0.7]], 0.2), '#d9a58c'), P(flat([[-1.35, -1.25], [1.15, -1.25], [1.3, 0.7], [0.75, 1.5], [-0.75, 1.5], [-1.35, 0.7]], 0.56).translate(0, -0.56, 0), '#c99480'), P(flat([[-1.2, -1.1], [1.02, -1.1], [1.14, 0.62], [0.66, 1.28], [-0.66, 1.28], [-1.2, 0.62]], 0.3), '#e8c0a8'), P(box(1.5, 0.08, 0.18), '#f3d9c8', 0, 0.12, -1.3)];
    for (let i = 0; i < 4; i++) l.push(P(box(1.3, 0.06, 0.09), '#f3d9c8', -0.05, 0.04 + i * 0.07, -1.52 + i * 0.09));
    // 貝がら 1まい：足もと（左右）から、後ろ → 先へ のびる むね（背）へ、ふくらんだ 面を はる
    const shell = (x, z, s, dir = 1, tilt = 0) => { const pos = [], N = 9, M = 6, V = (u, v, sd) => { const a = u * 1.42, rx = 0, ry = 0.1 + Math.sin(a) * 1.02, rz = -0.62 + (1 - Math.cos(a)) * 1.12, fx = 0.46 * sd, fy = 0, fz = -0.34 + u * 0.3, b = Math.sin(v * Math.PI) * 0.2, k = v ** 0.86; return [fx + (rx - fx) * k + sd * b * 0.95, fy + (ry - fy) * k + b * 0.35, fz + (rz - fz) * k - b * 0.12]; };
      for (const sd of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = [V(i / N, j / M, sd), V((i + 1) / N, j / M, sd), V((i + 1) / N, (j + 1) / M, sd), V(i / N, (j + 1) / M, sd)]; for (const k of sd > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[k]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); const ry = (dir > 0 ? 0 : Math.PI) + tilt; l.push(P(g, '#ffffff', x, 0.3, z, { s, ry }));
      const gl = new THREE.BufferGeometry(), gp = []; const F = [[V(0.72, 0, -1), V(0.72, 0, 1)], ...[0.2, 0.45, 0.7, 0.95].map((t) => [V(0.72, t, -1), V(0.72, t, 1)])]; for (let i = 0; i + 1 < F.length; i++) gp.push(...F[i][0], ...F[i][1], ...F[i + 1][1], ...F[i][0], ...F[i + 1][1], ...F[i + 1][0]); gl.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gl.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(gp.length), 3)); gl.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((gp.length / 3) * 2), 2)); l.push(P(gl, '#7a5a52', x, 0.3, z, { s, ry })); };
    shell(-0.52, 0.56, 0.98, 1, 0.06); shell(-0.55, 0.02, 1.22, 1, 0.06); shell(-0.58, -0.4, 0.8, -1, 0.06); shell(0.5, 0.52, 0.82, 1, -0.08); shell(0.52, 0.06, 1.0, 1, -0.08); shell(0.54, -0.32, 0.68, -1, -0.08); shell(0.86, -0.9, 0.42, 1, -0.2); shell(0.84, -0.98, 0.36, -1, -0.2);
    for (const [x, z, c] of [[1.62, 0.55, '#ffffff'], [-1.2, 1.55, '#ffd23f']]) l.push(P(frus(0.16, 0.07, 0.09, 0.42, 0.26), '#ff6b6b', x, 0.05, z), P(tri(0.26, 0.42, 0.015), c, x, 0.12, z, { ry: 1.1 })); return l.map((g) => g.rotateY(-1.12));
  },
};
const cache = {};
export const landmarkGeo = (id) => (cache[id] ||= merge(LANDMARK_GEO[id]()));
// lift：カメラの がわ（南）が かげに なりすぎないよう、色を 少し 光らせる
export const landmarkMat = (lift = 0) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }); if (lift) m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(2)};`); }; return m; };
export const SMOKE = { kagoshima: [0, 1.62, 0] }; // けむりが 出る ところ
