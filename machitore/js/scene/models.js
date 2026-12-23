// 手づくりの 3D（画像も外のモデルも使わない）：お店の建物・乗りもの・カラッポン・さいころ・旗・お金のふくろ
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const col = (c) => new THREE.Color(c);
// 形に色をぬって、場所を動かす（まとめて 1つの形にするため）
export function part(g, c, x = 0, y = 0, z = 0, o = {}) {
  g = g.index ? g.toNonIndexed() : g;
  const k = col(c);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) k.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  if (o.s) g.scale(...(Array.isArray(o.s) ? o.s : [o.s, o.s, o.s]));
  if (o.rx) g.rotateX(o.rx);
  if (o.ry) g.rotateY(o.ry);
  if (o.rz) g.rotateZ(o.rz);
  return g.translate(x, y, z);
}
export const mergeParts = (l) => {
  const g = mergeGeometries(l);
  g.computeVertexNormals();
  return g;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const rbox = (w, h, d, r = 0.08, s = 2) => new RoundedBoxGeometry(w, h, d, s, r);
const gable = (w, h, d) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
};

// ---------- お店（種類ごとに「体」と「持ち主の色になる部分」） ----------
export const SHOP_GEOMETRIES = {
  farm: () => ({
    body: mergeParts([
      part(box(0.95, 0.06, 0.8), '#8a5f3c', 0, 0.03, 0),
      ...[-0.3, -0.1, 0.1, 0.3].flatMap((z) =>
        [-0.36, -0.2, -0.04].map((x) => part(sph(0.075, 6, 5), '#5fbf4a', x, 0.11, z)),
      ),
      part(box(0.34, 0.3, 0.42), '#fff3dc', 0.27, 0.2, 0),
      part(box(0.12, 0.17, 0.02), '#8a5f3c', 0.27, 0.13, 0.22),
    ]),
    tint: mergeParts([part(gable(0.44, 0.24, 0.5), '#ffffff', 0.27, 0.35, 0)]),
  }),
  fish: () => ({
    body: mergeParts([
      part(box(0.95, 0.07, 0.34), '#c99a63', 0, 0.12, -0.24),
      ...[-0.4, 0, 0.4].map((x) => part(cyl(0.04, 0.04, 0.3, 6), '#8a5f3c', x, 0.06, -0.1)),
      part(sph(0.2, 10, 6), '#ffffff', 0, 0.15, 0.2, { s: [1.9, 0.55, 0.85] }),
      part(box(0.2, 0.16, 0.2), '#dff4ff', -0.08, 0.28, 0.2),
      part(cyl(0.015, 0.015, 0.42, 5), '#8a5f3c', 0.14, 0.4, 0.2),
    ]),
    tint: mergeParts([
      part(box(0.26, 0.05, 0.26), '#ffffff', -0.08, 0.385, 0.2),
      part(box(0.2, 0.13, 0.015), '#ffffff', 0.25, 0.53, 0.2),
      part(box(0.3, 0.2, 0.26), '#ffffff', -0.28, 0.26, -0.24),
    ]),
  }),
  food: () => ({
    body: mergeParts([
      part(box(0.74, 0.44, 0.56), '#fff3dc', 0, 0.22, 0),
      part(box(0.3, 0.2, 0.02), '#7fd0ff', -0.15, 0.24, 0.285),
      part(box(0.16, 0.3, 0.02), '#8a5f3c', 0.2, 0.15, 0.285),
      part(box(0.8, 0.05, 0.62), '#c98a4b', 0, 0.46, 0),
    ]),
    tint: mergeParts([
      part(box(0.82, 0.05, 0.26), '#ffffff', 0, 0.42, 0.38, { rx: 0 }),
      part(box(0.5, 0.22, 0.07), '#ffffff', 0, 0.6, 0.12),
      part(cyl(0.11, 0.08, 0.05, 10), '#ffffff', 0, 0.75, 0.12),
    ]),
  }),
  make: () => ({
    body: mergeParts([
      part(box(0.9, 0.36, 0.56), '#e8edf3', 0, 0.18, 0),
      ...[-0.28, 0, 0.28].map((x) => part(box(0.14, 0.12, 0.02), '#7fd0ff', x, 0.2, 0.285)),
      part(cyl(0.07, 0.09, 0.62, 8), '#c3ccd8', 0.32, 0.5, -0.16),
      part(cyl(0.07, 0.09, 0.5, 8), '#c3ccd8', 0.12, 0.45, -0.16),
      part(cyl(0.075, 0.075, 0.07, 8), '#ff6b5e', 0.32, 0.74, -0.16),
    ]),
    tint: mergeParts([-0.3, 0, 0.3].map((x) => part(gable(0.3, 0.17, 0.58), '#ffffff', x, 0.36, 0))),
  }),
  sight: () => ({
    body: mergeParts([
      part(box(0.8, 0.1, 0.8), '#cfd6de', 0, 0.05, 0),
      part(box(0.56, 0.24, 0.56), '#fff8ea', 0, 0.22, 0),
      part(box(0.38, 0.22, 0.38), '#fff8ea', 0, 0.5, 0),
      part(box(0.14, 0.16, 0.02), '#8a5f3c', 0, 0.18, 0.29),
      part(sph(0.05, 6, 5), '#ffd23f', 0, 0.89, 0),
    ]),
    tint: mergeParts([
      part(new THREE.ConeGeometry(0.56, 0.18, 4, 1), '#ffffff', 0, 0.42, 0, { ry: Math.PI / 4 }),
      part(new THREE.ConeGeometry(0.42, 0.26, 4, 1), '#ffffff', 0, 0.73, 0, { ry: Math.PI / 4 }),
    ]),
  }),
  tech: () => ({
    body: mergeParts([
      part(cyl(0.4, 0.42, 0.24, 14), '#f2f6fb', 0, 0.12, 0),
      part(cyl(0.05, 0.08, 0.7, 8), '#dfe6ee', 0, 0.55, 0),
      part(cyl(0.41, 0.41, 0.06, 14), '#7fd0ff', 0, 0.16, 0),
    ]),
    tint: mergeParts([
      part(new THREE.SphereGeometry(0.34, 14, 7, 0, 7, 0, Math.PI / 2), '#ffffff', 0, 0.24, 0),
      part(sph(0.11, 8, 6), '#ffffff', 0, 0.94, 0),
      part(new THREE.TorusGeometry(0.2, 0.03, 6, 14), '#ffffff', 0, 0.76, 0, { rx: Math.PI / 2 }),
    ]),
  }),
};
export const emptyPlotGeometry = () =>
  mergeParts([
    part(box(0.62, 0.05, 0.5), '#f4ead0', 0, 0.025, 0),
    part(cyl(0.02, 0.02, 0.34, 5), '#a9794c', 0, 0.18, 0),
    part(box(0.34, 0.18, 0.03), '#ffffff', 0, 0.36, 0),
  ]);

// ---------- 乗りもの（汽車・船・ひこうき）。前は +z ----------
// skin：汽車の色（きせかえ）。人の色（color）は、うしろの車・えんとつ・つばさにのこす＝だれの駒かいつも分かる
export function buildVehicle(color, skin = null) {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const own = col(color);
  const c = skin?.body ? col(skin.body) : own;
  const dark = skin?.dark ? col(skin.dark) : c.clone().multiplyScalar(0.62);
  const lite = skin?.lite ? col(skin.lite) : c.clone().lerp(col('#ffffff'), 0.45);
  const wing = skin?.body ? own : lite;
  const wheels = (zs, x = 0.52, r = 0.2) =>
    zs.flatMap((z) =>
      [-x, x].map((s) =>
        part(cyl(r, r, 0.12, 12), '#33405a', s, r, z, { rz: 0 })
          .translate(-s, -r, -z)
          .rotateZ(Math.PI / 2)
          .translate(s, r, z),
      ),
    );
  const M = (l) => {
    const m = new THREE.Mesh(mergeParts(l), mat);
    m.castShadow = true;
    return m;
  };
  const rail = new THREE.Group();
  rail.add(
    M([
      // 機関車
      part(rbox(1.0, 0.22, 1.7, 0.08), dark, 0, 0.36, 0.95),
      part(cyl(0.38, 0.38, 1.05, 14), c, 0, 0.82, 1.2, { rx: Math.PI / 2 }),
      part(rbox(0.94, 0.86, 0.6, 0.1), c, 0, 0.92, 0.42),
      part(rbox(1.08, 0.12, 0.74, 0.05), lite, 0, 1.4, 0.42),
      part(cyl(0.17, 0.12, 0.4, 10), dark, 0, 1.32, 1.44),
      part(cyl(0.21, 0.21, 0.08, 10), lite, 0, 1.52, 1.44),
      part(sph(0.12, 8, 6), '#ffd23f', 0, 1.24, 1.04),
      part(cyl(0.16, 0.16, 0.08, 12), '#fff7c2', 0, 0.86, 1.76, { rx: Math.PI / 2 }),
      part(box(0.9, 0.16, 0.14), '#ffd23f', 0, 0.34, 1.84),
      part(box(0.3, 0.3, 0.64), '#9fe0ff', 0.34, 1.05, 0.42),
      part(box(0.3, 0.3, 0.64), '#9fe0ff', -0.34, 1.05, 0.42),
      ...wheels([0.42, 0.95, 1.48]),
    ]),
  );
  rail.add(
    M(
      [
        // 人が乗る車（やねなし）
        part(rbox(1.06, 0.2, 1.3, 0.08), dark, 0, 0.36, -0.72),
        part(rbox(1.08, 0.42, 0.12, 0.05), own, 0, 0.6, -0.12),
        part(rbox(1.08, 0.42, 0.12, 0.05), own, 0, 0.6, -1.32),
        part(rbox(0.12, 0.42, 1.3, 0.05), own, 0.5, 0.6, -0.72),
        part(rbox(0.12, 0.42, 1.3, 0.05), own, -0.5, 0.6, -0.72),
        part(box(0.86, 0.02, 1.08), '#fff3dc', 0, 0.47, -0.72),
        ...wheels([-1.1, -0.36]),
      ].filter(Boolean),
    ),
  );
  const fast = new THREE.Group();
  fast.add(
    M([
      // さいころ 3こいじょうのとき：鼻の長いはやい列車
      part(sph(0.5, 16, 10), c, 0, 0.56, 0.82, { s: [1.06, 0.84, 2.5] }),
      part(rbox(1.08, 0.56, 1.9, 0.16), c, 0, 0.56, -0.55),
      part(rbox(1.1, 0.13, 2.0, 0.05), lite, 0, 0.5, -0.5),
      part(rbox(0.86, 0.04, 1.2, 0.02), '#fff3dc', 0, 0.85, -0.72),
      part(sph(0.4, 12, 8), '#9fe0ff', 0, 0.82, 0.5, { s: [0.92, 0.62, 1.15] }),
      part(rbox(0.96, 0.2, 2.7, 0.06), dark, 0, 0.22, -0.05),
      part(sph(0.09, 8, 6), '#fff7c2', 0.27, 0.5, 1.83),
      part(sph(0.09, 8, 6), '#fff7c2', -0.27, 0.5, 1.83),
      part(rbox(0.09, 0.42, 0.5, 0.04), own, 0.48, 0.98, -1.2),
      part(rbox(0.09, 0.42, 0.5, 0.04), own, -0.48, 0.98, -1.2),
    ]),
  );
  const ship = new THREE.Group();
  const hull = rbox(1.25, 0.5, 2.7, 0.22, 3);
  {
    const p = hull.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      const y = p.getY(i);
      if (z > 0.3) p.setX(i, p.getX(i) * (1 - (z - 0.3) * 0.62));
      if (y < 0) p.setX(i, p.getX(i) * 0.72);
    }
  }
  ship.add(
    M([
      part(hull, c, 0, 0.26, 0),
      part(rbox(1.1, 0.06, 2.1, 0.03), '#fff3dc', 0, 0.5, -0.12),
      part(rbox(0.7, 0.46, 0.6, 0.1), '#ffffff', 0, 0.78, 0.42),
      part(box(0.72, 0.16, 0.62), '#9fe0ff', 0, 0.86, 0.42),
      part(cyl(0.16, 0.18, 0.5, 10), wing, 0, 1.2, 0.36),
      part(cyl(0.17, 0.17, 0.12, 10), dark, 0, 1.42, 0.36),
      part(new THREE.TorusGeometry(0.16, 0.05, 6, 12), '#ff6b5e', 0.6, 0.42, 0.1, { ry: Math.PI / 2 }),
    ]),
  );
  const air = new THREE.Group();
  const prop = M([part(rbox(0.12, 1.3, 0.06, 0.03), '#ffe27a', 0, 0, 0), part(sph(0.11, 8, 6), '#ffffff', 0, 0, 0.05)]);
  prop.position.set(0, 0.56, 1.52);
  air.add(
    M([
      part(sph(0.52, 14, 10), c, 0, 0.55, 0.1, { s: [1, 0.92, 2.7] }),
      part(rbox(3.5, 0.1, 0.72, 0.05), wing, 0, 0.5, 0.3),
      part(rbox(1.4, 0.08, 0.4, 0.04), wing, 0, 0.72, -1.12),
      part(rbox(0.09, 0.62, 0.46, 0.04), c, 0, 1.02, -1.14),
      part(rbox(0.72, 0.1, 0.9, 0.05), '#fff3dc', 0, 0.98, -0.35),
      part(cyl(0.16, 0.16, 0.7, 8), dark, 0.62, 0.12, 0.3, { rx: Math.PI / 2 }),
      part(cyl(0.16, 0.16, 0.7, 8), dark, -0.62, 0.12, 0.3, { rx: Math.PI / 2 }),
    ]),
    prop,
  );
  g.add(rail, fast, ship, air);
  fast.visible = ship.visible = air.visible = false;
  const seats = { rail: [0, 0.48, -0.72], fast: [0, 0.6, -0.72], ship: [0, 0.52, -0.5], air: [0, 1.0, -0.35] };
  return {
    group: g,
    kinds: { rail, fast, ship, air },
    prop,
    seats,
    set(k) {
      for (const [n, o] of Object.entries({ rail, fast, ship, air })) o.visible = n === k;
    },
  };
}

// ---------- にじいろ列車のにじ（駒の上にかかる 7色のわ。1つの形） ----------
export const RAINBOW_COLORS = ['#ff4d5a', '#ff9a2e', '#ffe14d', '#4fd06a', '#38b6ff', '#5a6bff', '#b06bff'];
export const rainbowTrainGeometry = () =>
  mergeParts(
    RAINBOW_COLORS.map((c, i) => part(new THREE.TorusGeometry(2.05 - i * 0.15, 0.09, 5, 22, Math.PI), c, 0, 0.1, 0)),
  );
// お店の「体」と「持ち主の色」を 1つに（描く回数が半分になる）。aTint が 1のところだけ、持ち主の色がかかる
export function shopGeometry({ body, tint }) {
  for (const [g, v] of [
    [body, 0],
    [tint, 1],
  ]) {
    g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  }
  const g = mergeGeometries([body, tint]);
  body.dispose();
  tint.dispose();
  return g;
}
export function shopMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = `attribute float aTint;\n${s.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nvColor *= mix(vec3(1.), instanceColor, aTint);\n#endif')}`;
  };
  return m;
}

// ---------- カラッポン：おなかをすかせたがまぐち（小銭入れ）のおばけ ----------
export function buildPest() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const skin = new THREE.MeshLambertMaterial({ color: 0x8b5cf6 });
  const inner = new THREE.MeshLambertMaterial({ color: 0x3b1f5e, side: THREE.DoubleSide });
  const gold = new THREE.MeshLambertMaterial({ color: 0xffcf3f });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const black = new THREE.MeshBasicMaterial({ color: 0x1c1430 });
  const tongue = new THREE.MeshLambertMaterial({ color: 0xff6f91 });
  const low = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), skin);
  low.scale.set(1.08, 0.86, 0.86);
  const lin = new THREE.Mesh(new THREE.CircleGeometry(0.98, 24).rotateX(-Math.PI / 2), inner);
  lin.scale.set(1.06, 1, 0.84);
  lin.position.y = 0.0;
  const rim = (y) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 8, 28).rotateX(Math.PI / 2), gold);
    m.scale.set(1.08, 1, 0.86);
    m.position.y = y;
    return m;
  };
  const tg = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), tongue);
  tg.scale.set(1, 0.28, 1.1);
  tg.position.set(0, 0.04, 0.42);
  const upper = new THREE.Group();
  upper.position.set(0, 0, -0.72);
  const up = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin);
  up.scale.set(1.08, 0.82, 0.86);
  up.position.z = 0.72;
  const uin = new THREE.Mesh(new THREE.CircleGeometry(0.98, 24).rotateX(Math.PI / 2), inner);
  uin.scale.set(1.06, 1, 0.84);
  uin.position.set(0, 0.0, 0.72);
  const ur = rim(0.0);
  ur.position.z = 0.72;
  const eye = (x) => {
    const e = new THREE.Group();
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), white);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), black);
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), white);
    b.position.set(0, 0.0, 0.18);
    s.position.set(0.05, 0.07, 0.29);
    e.add(w, b, s);
    e.position.set(x, 0.44, 1.32);
    return e;
  };
  const e1 = eye(-0.36);
  const e2 = eye(0.36);
  const brow = (x) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.1, 0.12, 2, 0.04), black);
    m.position.set(x, 0.76, 1.4);
    m.rotation.z = x < 0 ? -0.35 : 0.35;
    return m;
  };
  const b1 = brow(-0.36);
  const b2 = brow(0.36);
  const clasp = (x) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), gold);
    m.position.set(x, 0.92, 0.72);
    return m;
  };
  const teeth = [-0.5, -0.17, 0.17, 0.5].map((x) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 6).rotateX(Math.PI), white);
    m.position.set(x, -0.08, 0.72 + Math.sqrt(1 - x * x) * 0.78);
    return m;
  });
  upper.add(up, uin, ur, e1, e2, b1, b2, clasp(-0.24), clasp(0.24), ...teeth);
  const foot = (x) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), gold);
    m.scale.set(1, 0.55, 1.3);
    m.position.set(x, -0.86, 0.18);
    return m;
  };
  const arm = (x) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), skin);
    m.position.set(x, -0.1, 0.35);
    m.scale.set(0.9, 1.5, 0.9);
    m.rotation.z = x < 0 ? -0.7 : 0.7;
    return m;
  };
  body.add(low, lin, rim(0), tg, upper, foot(-0.4), foot(0.4), arm(-1.12), arm(1.12));
  body.position.y = 1.05;
  body.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  const LOOK = {
    chibi: { s: 0.62, c: 0x9fd0ff, brow: false, teeth: false },
    normal: { s: 1, c: 0x8b5cf6, brow: true, teeth: false },
    giga: { s: 2.1, c: 0xe2365a, brow: true, teeth: true },
  };
  const st = { open: 0.12, want: 0.12, scale: 0.62, wantS: 0.62, t: Math.random() * 9, sleep: false, form: 'chibi' };
  return {
    group: g,
    st,
    form(f, now) {
      const L = LOOK[f];
      st.form = f;
      st.wantS = L.s;
      if (now) st.scale = L.s;
      skin.color.set(L.c);
      b1.visible = b2.visible = L.brow;
      teeth.forEach((t) => {
        t.visible = L.teeth;
      });
    },
    bite() {
      st.want = 1;
      setTimeout(() => {
        st.want = 0.02;
      }, 260);
      setTimeout(() => {
        st.want = 0.85;
      }, 480);
      setTimeout(() => {
        st.want = 0.12;
      }, 700);
    },
    update(dt, base) {
      st.t += dt;
      st.open += (st.want - st.open) * Math.min(1, dt * 16);
      st.scale += (st.wantS - st.scale) * Math.min(1, dt * 5);
      upper.rotation.x = -st.open * 0.95;
      const b = Math.sin(st.t * (st.sleep ? 1.5 : 3.2));
      body.position.y = 1.05 + (st.sleep ? 0 : Math.max(0, b) * 0.22);
      body.scale.set(1 + b * 0.03, 1 - b * 0.04, 1 + b * 0.03);
      body.rotation.z = Math.sin(st.t * 1.7) * 0.08;
      e1.scale.y = e2.scale.y = st.sleep || st.t % 3.4 < 0.12 ? 0.12 : 1;
      g.scale.setScalar(st.scale * base);
    },
  };
}

// ---------- さいころ（出た目を上・手前に見せる） ----------
export function buildDie(k = null) {
  const tex = (n) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = k?.bg || '#fffdf6';
    x.fillRect(0, 0, 128, 128);
    const P = {
      1: [[64, 64]],
      2: [
        [36, 36],
        [92, 92],
      ],
      3: [
        [32, 32],
        [64, 64],
        [96, 96],
      ],
      4: [
        [36, 36],
        [92, 36],
        [36, 92],
        [92, 92],
      ],
      5: [
        [34, 34],
        [94, 34],
        [64, 64],
        [34, 94],
        [94, 94],
      ],
      6: [
        [38, 30],
        [38, 64],
        [38, 98],
        [90, 30],
        [90, 64],
        [90, 98],
      ],
    }[n];
    x.fillStyle = n === 1 ? k?.one || '#ff4d5e' : k?.dot || '#22304f';
    for (const [a, b] of P) {
      x.beginPath();
      x.arc(a, b, n === 1 ? 24 : 14, 0, 7);
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const order = [3, 4, 1, 6, 2, 5]; // +x -x +y -y +z -z（向かいあう面は足して 7）
  const m = new THREE.Mesh(
    new RoundedBoxGeometry(1, 1, 1, 4, 0.14),
    order.map((n) => new THREE.MeshLambertMaterial({ map: tex(n) })),
  );
  return m;
}
// 出た目 n がカメラのほう（+z）を向く回し方
export const DIE_ROTATIONS = {
  2: [0, 0, 0],
  5: [0, Math.PI, 0],
  3: [0, -Math.PI / 2, 0],
  4: [0, Math.PI / 2, 0],
  1: [Math.PI / 2, 0, 0],
  6: [-Math.PI / 2, 0, 0],
};

export function buildFlag(color = '#ff3d6e') {
  // もくてきちの旗
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    cyl(0.07, 0.09, 4.4, 8).translate(0, 2.2, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );
  const ball = new THREE.Mesh(sph(0.2), new THREE.MeshLambertMaterial({ color: 0xffd23f }));
  ball.position.y = 4.45;
  const fg = new THREE.PlaneGeometry(2.1, 1.25, 12, 1).translate(1.05, 0, 0);
  const flag = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  flag.position.y = 3.65;
  const star = new THREE.Mesh(starGeometry(0.36, 0.16, 0.08), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  star.position.set(0.95, 3.65, 0);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.35, 9, 24, 1, true).translate(0, 4.5, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: col('#ffd23f') } },
      vertexShader:
        'varying float y; void main(){ y = position.y/9.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'uniform vec3 uC; varying float y; void main(){ float a = pow(1.-y, 1.6)*.55; gl_FragColor = vec4(uC*a, a); }',
    }),
  );
  g.add(pole, ball, flag, star, beam);
  const p = fg.attributes.position;
  const x0 = Float32Array.from(p.array);
  return {
    group: g,
    beam,
    update(t) {
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(x0[i * 3] * 2.6 - t * 5) * 0.13 * x0[i * 3]);
      p.needsUpdate = true;
      star.position.z = Math.sin(0.95 * 2.6 - t * 5) * 0.13;
    },
  };
}
export function starGeometry(R = 1, r = 0.45, d = 0.3) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r : R;
    i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, {
    depth: d,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 1,
  }).translate(0, 0, -d / 2);
}
export const moneyBagGeometry = () =>
  mergeParts([
    part(sph(0.42, 10, 8), '#d99a4a', 0, 0.36, 0, { s: [1, 0.92, 1] }),
    part(cyl(0.12, 0.2, 0.18, 8), '#d99a4a', 0, 0.78, 0),
    part(new THREE.TorusGeometry(0.15, 0.05, 6, 12), '#ff6b5e', 0, 0.72, 0, { rx: Math.PI / 2 }),
    part(cyl(0.2, 0.2, 0.05, 12), '#ffd23f', 0, 0.4, 0.4, { rx: Math.PI / 2 }),
  ]);
