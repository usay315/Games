// 舞台：カメラ・光・駒・お店・旗・さいころ・紙ふぶき。頭脳の出来事（events）を 3D で見せる道具箱
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createMap } from './map.js';
import { orientationMatrix } from './projection.js';
import { pointBetween, distancesFrom } from '../rules/board.js';
import {
  SHOP_GEOMETRIES,
  emptyPlotGeometry,
  moneyBagGeometry,
  buildVehicle,
  buildPest,
  buildDie,
  buildFlag,
  DIE_ROTATIONS,
  starGeometry,
  shopGeometry,
  shopMaterial,
  rainbowTrainGeometry,
} from './models.js';
import {
  SIGHT_GEOMETRIES,
  sightType,
  capsuleShopGeometry,
  dreamTowerGeometry,
  dreamTowerSiteGeometry,
  myStationGeometry,
} from './sights.js';
import { landmarkGeometry, landmarkMaterial, SMOKE_POINTS } from './landmarks.js';
import { CHARACTERS, PLAYER_COLORS } from '../characters.js';
import { SKINS, settings } from '../save/profile.js';

const col = (c) => new THREE.Color(c);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const Q = new URLSearchParams(location.search);
const lmMat = landmarkMaterial(0.34);
const lmRing = new THREE.TorusGeometry(1.92, 0.1, 6, 40).rotateX(Math.PI / 2).translate(0, 0.08, 0);

let shared = null; // 描く係と読みこんだモデルは、遊びなおしても使い回す
function getShared(canvas) {
  if (shared) return shared;
  const low = Q.get('q') === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false; // 影は 2コマに 1回だけかく（とまっているものがほとんど）・描く量は影とさいころも入れて 1コマぶんを数える
  const CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/';
  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(`${CDN}draco/gltf/`));
  // 使うのは色の絵だけ。でこぼこ・つやの絵は読まない（KTX2 の解凍プログラムもいらなくなる）
  loader.register(({ json }) => {
    for (const m of json.materials || []) {
      delete m.normalTexture;
      delete m.occlusionTexture;
      if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.metallicRoughnessTexture;
    }
    return { name: 'colorOnly' };
  });
  const models = {};
  const model = (id) =>
    (models[id] ||= new Promise((ok) =>
      loader.load(
        new URL(`../../../assets/models/chars/${CHARACTERS[id].file}.glb`, import.meta.url).href,
        (g) => {
          g.scene.traverse((o) => {
            if (o.isMesh) {
              const m = o.material;
              o.material = new THREE.MeshLambertMaterial({ map: m.map, color: m.color });
              m.normalMap?.dispose();
              o.castShadow = true;
              o.frustumCulled = false;
            }
          });
          ok(g);
        },
        undefined,
        (e) => {
          console.warn('モデルが 読めない', id, e);
          ok(null);
        },
      ),
    ));
  shared = { renderer, model, low };
  return shared;
}
export const preload = (canvas, ids) => ids.map((i) => getShared(canvas).model(i));

export async function createStage(canvas, game, mapData, { url = '', font, dieSkin = null } = {}) {
  const { renderer, model, low } = getShared(canvas);
  const { state, board } = game;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 1, 1600);
  const map = await createMap(board, mapData, scene, { url, font });
  const geo = map.geo;
  const U = geo.scale;
  const sphere = geo.sphere;
  scene.background = col(sphere ? '#0b1a3f' : '#bfe9fb');
  if (!sphere) scene.fog = new THREE.Fog('#bfe9fb', 150, 420);
  const hemi = new THREE.HemisphereLight(0xffffff, sphere ? 0x9fb4d8 : 0xbfd9c4, 2.0);
  const sun = new THREE.DirectionalLight(0xfff2d9, 2.1);
  scene.add(hemi, sun, sun.target);
  if (!low) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 190 });
  }

  // ---------- 時間（はやさ） ----------
  let speed = 1;
  let T = 0;
  const anims = new Set();
  const ticks = new Set();
  const tween = (ms, f, e = ease) =>
    new Promise((ok) => {
      if (ms / speed < 16) {
        f(1);
        ok();
        return;
      }
      anims.add({ t: 0, d: ms / 1000, f, e, ok });
    });
  const wait = (ms) => tween(ms, () => {});

  // ---------- カメラ ----------
  const viewRange = geo.view;
  const cam = {
    p: new THREE.Vector3(),
    tp: new THREE.Vector3(),
    dist: viewRange.start,
    td: viewRange.start,
    pitch: viewRange.pitch,
    tpitch: viewRange.pitch,
    k: 4.2,
    off: 0,
    toff: 0,
    sx: 0,
    sy: 0,
    tx: 0,
    ty: 0,
  };
  const fromLL = (lon, lat) => geo.pos(lon, lat, 0);
  function look(o, { dist, pitch, now, k } = {}) {
    cam.tp.copy(o.isVector3 ? o : fromLL(o.lon, o.lat));
    if (dist) cam.td = clamp(dist, viewRange.near * 0.6, viewRange.far * 1.6);
    if (pitch) cam.tpitch = pitch;
    cam.k = k || 4.2;
    if (now) {
      cam.p.copy(cam.tp);
      cam.dist = cam.td;
      cam.pitch = cam.tpitch;
    }
  }
  const nodeP = (n) => map.nodeFrame[n].p;
  function fit(nodes, { pad = 1.25, max = viewRange.far, min = viewRange.start * 0.8, k } = {}) {
    // ぜんぶ入るように
    const c = new THREE.Vector3();
    nodes.forEach((n) => c.add(nodeP(n)));
    c.divideScalar(nodes.length);
    if (sphere) c.normalize().multiplyScalar(geo.RAD);
    const asp = Math.min(1.35, camera.aspect);
    let r = 0;
    nodes.forEach((n) => {
      r = Math.max(r, nodeP(n).distanceTo(c));
    });
    look(c, {
      dist: clamp((r * 2.3 * pad) / Math.min(1, asp), min, max),
      pitch: Math.min(68, viewRange.pitch + 10),
      k,
    });
  }
  const f0 = { up: new THREE.Vector3(), north: new THREE.Vector3() };
  function placeCam(dt) {
    const a = 1 - Math.exp(-dt * cam.k * Math.max(1, speed * 0.7));
    cam.p.lerp(cam.tp, a);
    cam.dist += (cam.td - cam.dist) * a;
    cam.pitch += (cam.tpitch - cam.pitch) * a;
    cam.off += (cam.toff - cam.off) * a;
    if (sphere) {
      if (cam.p.lengthSq() < 1) cam.p.copy(cam.tp);
      cam.p.normalize().multiplyScalar(geo.RAD);
    }
    const ll = geo.toLL(cam.p);
    const f = geo.frame(ll.lon, ll.lat);
    f0.up.copy(f.up);
    f0.north.copy(f.north);
    f0.east = f.east;
    const pt = (cam.pitch * Math.PI) / 180;
    const port = camera.aspect < 0.8 ? 1.25 : 1;
    const d = cam.dist * port;
    camera.position
      .copy(cam.p)
      .addScaledVector(f.up, Math.sin(pt) * d)
      .addScaledVector(f.north, -Math.cos(pt) * d);
    camera.up.copy(f.north).multiplyScalar(0.6).add(f.up);
    const at = cam.p.clone().addScaledVector(f.north, -d * 0.03 + cam.off * d);
    camera.lookAt(at);
    camera.near = Math.max(0.5, d * 0.05);
    camera.far = sphere ? 900 : d * 6 + 300;
    cam.sx += (cam.tx - cam.sx) * a;
    cam.sy += (cam.ty - cam.sy) * a;
    {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (Math.abs(cam.sx) + Math.abs(cam.sy) > 0.002) camera.setViewOffset(w, h, cam.sx * w, cam.sy * h, w, h);
      else {
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
      }
    }
    if (scene.fog) {
      scene.fog.near = d * 1.7 + 40;
      scene.fog.far = d * 4.2 + 160;
    }
    if (!low) {
      sun.position.copy(cam.p).addScaledVector(f.up, 70).addScaledVector(f.east, -38).addScaledVector(f.north, 26);
      const w = clamp(d * 0.95, 22, 120);
      const c = sun.shadow.camera;
      if (Math.abs(c.right - w) > w * 0.12) {
        c.left = -w;
        c.right = w;
        c.top = w;
        c.bottom = -w;
        c.updateProjectionMatrix();
      }
      sun.target.position.copy(cam.p);
    } else {
      sun.position.copy(cam.p).addScaledVector(f.up, 70).addScaledVector(f.east, -38).addScaledVector(f.north, 26);
      sun.target.position.copy(cam.p);
    }
  }
  const _v = new THREE.Vector3();
  function project(n, h = 0) {
    const f = typeof n === 'number' ? map.nodeFrame[n] : n;
    _v.copy(f.p).addScaledVector(f.up, h * U);
    const vis = !sphere || camera.position.clone().sub(f.p).normalize().dot(f.up) > 0.08;
    _v.project(camera);
    return {
      x: (_v.x * 0.5 + 0.5) * canvas.clientWidth,
      y: (-_v.y * 0.5 + 0.5) * canvas.clientHeight,
      back: _v.z >= 1,
      on: vis && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1,
    };
  }

  // ---------- さわる：ひっぱって見わたす・つまんで大きさ・タップ ----------
  const ptr = new Map();
  let moved = 0;
  let downAt = 0;
  let pinch = 0;
  const handlers = { onTap: null, onDrag: null, lock: false };
  function pan(dx, dy) {
    const k = (cam.dist * 1.35) / canvas.clientHeight;
    const e = -dx * k;
    const n = dy * k * 1.15;
    if (sphere) {
      const ll = geo.toLL(cam.tp);
      const r = 57.3 / geo.RAD;
      ll.lat = clamp(ll.lat + n * r, -70, 74);
      ll.lon += (e * r) / Math.max(0.3, Math.cos(ll.lat * 0.01745));
      cam.tp.copy(fromLL(ll.lon, ll.lat));
    } else {
      cam.tp.x = clamp(cam.tp.x + e, -150, 90);
      cam.tp.z = clamp(cam.tp.z - n, -110, 160);
    }
    cam.k = 14;
  }
  const on = (el, t, f, o) => {
    el.addEventListener(t, f, o);
    return () => el.removeEventListener(t, f, o);
  };
  const offs = [
    on(canvas, 'pointerdown', (e) => {
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
      if (ptr.size === 1) {
        moved = 0;
        downAt = performance.now();
      }
      if (ptr.size === 2) {
        const [a, b] = [...ptr.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
        moved = 99;
      }
    }),
    on(canvas, 'pointermove', (e) => {
      const o = ptr.get(e.pointerId);
      if (!o) return;
      const dx = e.clientX - o.x;
      const dy = e.clientY - o.y;
      o.x = e.clientX;
      o.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (ptr.size === 2) {
        const [a, b] = [...ptr.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) cam.td = clamp((cam.td * pinch) / d, viewRange.near * 0.7, viewRange.far * 1.35);
        pinch = d;
      } else if (moved > 9) {
        pan(dx, dy);
        handlers.onDrag?.();
      }
    }),
    ...['pointerup', 'pointercancel'].map((t) =>
      on(canvas, t, (e) => {
        const had = ptr.delete(e.pointerId);
        if (ptr.size < 2) pinch = 0;
        if (had && t === 'pointerup' && !ptr.size && moved <= 9 && performance.now() - downAt < 500) {
          const r = canvas.getBoundingClientRect();
          handlers.onTap?.(e.clientX - r.left, e.clientY - r.top);
        }
      }),
    ),
    on(
      canvas,
      'wheel',
      (e) => {
        e.preventDefault();
        cam.td = clamp(cam.td * Math.exp(e.deltaY * 0.0012), viewRange.near * 0.7, viewRange.far * 1.35);
        handlers.onDrag?.();
      },
      { passive: false },
    ),
  ];
  const nearest = (x, y, list, max = 46) => {
    let b = null;
    for (const n of list) {
      const q = project(n);
      if (!q.on) continue;
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < max && (!b || d < b.d)) b = { n, d };
    }
    return b?.n ?? null;
  };

  // ---------- お店 ----------
  const m4 = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const slot = []; // お店の場所：線路の向きをさけて、まちのまわりに
  const extra = []; // お店のほかにまちにたつもの：カプセル屋・ゆめのタワー・じぶんのえき
  for (const n of board.nodes) {
    if (n.kind !== 'town') continue;
    const f = map.nodeFrame[n.i];
    const ways = [
      ...new Set([
        ...n.to.map((x) => x.n),
        ...board.plans.filter((e) => e.a === n.i || e.b === n.i).map((e) => (e.a === n.i ? e.path[1] : e.path.at(-2))),
      ]),
    ];
    const more = [
      n.dream != null && 'dream',
      board.stores.has(n.i) && 'store',
      board.towns[n.town].mine && 'mine',
    ].filter(Boolean);
    const used = ways
      .map((k) => {
        const d = nodeP(k).clone().sub(f.p);
        return Math.atan2(d.dot(f.east), d.dot(f.north));
      })
      .concat(map.marks.filter((m) => m.node === n.i && Math.hypot(...m.off) < 4.6).map((m) => Math.atan2(...m.off)));
    const c = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      c.push({ a, d: Math.min(3, ...used.map((u) => Math.abs(Math.atan2(Math.sin(a - u), Math.cos(a - u))))) });
    }
    const pos = [];
    for (const _ of [...n.shops, ...more]) {
      let b = null;
      for (const q of c) {
        const g = Math.min(3, ...pos.map((o) => Math.abs(Math.atan2(Math.sin(q.a - o), Math.cos(q.a - o)))));
        const v = Math.min(q.d * 1.5, 0.75) + Math.min(g, 1.05) * 1.4 - (Math.abs(q.a - Math.PI) < 0.5 ? 0.25 : 0);
        if (!b || v > b.v) b = { v, a: q.a };
      }
      pos.push(b.a);
    }
    n.shops.forEach((s, k) => {
      const a = pos[k];
      const p = f.p
        .clone()
        .addScaledVector(f.east, Math.sin(a) * 2.35 * U)
        .addScaledVector(f.north, Math.cos(a) * 2.35 * U);
      if (sphere) p.normalize().multiplyScalar(geo.RAD + map.TOP);
      slot[s] = { p, up: f.up, dir: f.north.clone().negate() };
    });
    more.forEach((kind, k) => {
      const a = pos[n.shops.length + k];
      const r = (kind === 'dream' ? 3.1 : 2.5) * U;
      const p = f.p
        .clone()
        .addScaledVector(f.east, Math.sin(a) * r)
        .addScaledVector(f.north, Math.cos(a) * r);
      if (sphere) p.normalize().multiplyScalar(geo.RAD + map.TOP);
      const q = { kind, node: n.i, p, up: f.up, dir: f.north.clone().negate() };
      extra.push(q);
      if (kind === 'dream') slot[n.dream] = q;
    });
  }
  // お店は形ごとに 1回で描く。だれも持っていない形はかくす（描く回数をへらす）。観光のお店は店に合う形をえらぶ
  const cats = {};
  const catOf = (s) => (s.cat === 'sight' ? `sight:${sightType(s.icon, s.name)}` : s.cat);
  const sMat = shopMaterial();
  const pMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const s of board.shops) if (s.cat !== 'dream') (cats[catOf(s)] ||= { l: [] }).l.push(s);
  for (const [k, c] of Object.entries(cats)) {
    const g = shopGeometry(k.startsWith('sight:') ? SIGHT_GEOMETRIES[k.slice(6)]() : SHOP_GEOMETRIES[k]());
    const m = new THREE.InstancedMesh(g, sMat, c.l.length);
    c.l.forEach((s, i) => {
      s.ii = i;
      s.gk = k;
      m.setMatrixAt(i, zero);
      m.setColorAt(i, col('#ffffff'));
    });
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = m.visible = false;
    scene.add(m);
    c.m = m;
    c.own = new Set();
  }
  const one = (g, f, k) => {
    const m = new THREE.Mesh(g, pMat);
    orientationMatrix(f.p, f.up, f.dir, k, m.matrix);
    m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  {
    const l = extra.filter((x) => x.kind === 'store');
    if (l.length) {
      const m = new THREE.InstancedMesh(capsuleShopGeometry(), pMat, l.length);
      l.forEach((f, i) => {
        m.setMatrixAt(i, orientationMatrix(f.p, f.up, f.dir, U * 1.25, m4));
      });
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
    }
  }
  for (const f of extra.filter((x) => x.kind === 'mine')) {
    const g = myStationGeometry();
    const c = g.tint.attributes.color;
    const r = col('#ff5d73');
    for (let i = 0; i < c.count; i++) r.toArray(c.array, i * 3);
    one(shopGeometry(g), f, U * 1.6);
  }
  const dreamF = extra.find((x) => x.kind === 'dream');
  const dream = dreamF
    ? {
        f: dreamF,
        site: one(dreamTowerSiteGeometry(), dreamF, U * 1.5),
        done: one(dreamTowerGeometry(), dreamF, U * 1.7),
      }
    : null;
  const setDream = (k = 1) => {
    const on = game.dreamOn();
    dream.site.visible = !on;
    dream.done.visible = on;
    orientationMatrix(
      dream.f.p,
      dream.f.up,
      dream.f.dir,
      [U * 1.7 * (2 - Math.min(1.5, k)), U * 1.7 * Math.max(0.01, k), U * 1.7 * (2 - Math.min(1.5, k))],
      dream.done.matrix,
    );
  };
  const plots = new THREE.InstancedMesh(
    emptyPlotGeometry(),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    board.shops.length,
  );
  plots.frustumCulled = false;
  plots.receiveShadow = true;
  scene.add(plots);
  // 見えているお店・土地だけ描く：1つずつの形（full）をおぼえておき、カメラがうごいたら見えるものを前からつめる（まちがふえても重くならない）
  const full = board.shops.map(() => ({ m: null, c: new THREE.Color('#ffffff') }));
  const plotM = board.shops.map(() => null);
  const fru = new THREE.Frustum();
  const pv = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  const seenV = new THREE.Matrix4();
  let dirty = true;
  const inView = (f) => {
    ball.center.copy(f.p);
    ball.radius = 5 * U;
    return fru.intersectsSphere(ball) && (!sphere || _v.copy(camera.position).sub(f.p).dot(f.up) > -2 * U);
  };
  function pack() {
    camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!dirty && pv.elements.every((v, i) => Math.abs(v - seenV.elements[i]) < 1e-3)) return;
    dirty = false;
    seenV.copy(pv);
    fru.setFromProjectionMatrix(pv);
    for (const c of Object.values(cats)) {
      let n = 0;
      for (const i of c.own) {
        if (inView(slot[i])) {
          c.m.setMatrixAt(n, full[i].m);
          c.m.setColorAt(n++, full[i].c);
        }
      }
      c.m.count = n;
      c.m.visible = n > 0;
      if (n) c.m.instanceMatrix.needsUpdate = c.m.instanceColor.needsUpdate = true;
    }
    let n = 0;
    plotM.forEach((m, i) => {
      if (m && inView(slot[i])) plots.setMatrixAt(n++, m);
    });
    plots.count = n;
    plots.visible = n > 0;
    plots.instanceMatrix.needsUpdate = true;
  }
  const stars = new THREE.InstancedMesh(
    starGeometry(0.6, 0.27, 0.16),
    new THREE.MeshLambertMaterial({ emissive: 0x443300 }),
    board.townIds.length,
  );
  stars.frustumCulled = false;
  stars.count = 0;
  scene.add(stars);
  let starList = [];
  function setShop(i, k = 1) {
    if (i === board.dream) {
      setDream(k);
      return;
    }
    const b = board.shops[i];
    const s = state.shops[i] || { o: -1, l: 0 };
    const f = slot[i];
    const c = cats[b.gk];
    const own = s.o >= 0;
    plotM[i] = own ? null : plotM[i] || orientationMatrix(f.p, f.up, f.dir, U * 0.95, new THREE.Matrix4());
    const z = own ? U * (1.15 + (s.l - 1) * 0.34) * k : 0;
    const y = z * (1 + (s.l - 1) * 0.22);
    orientationMatrix(
      f.p,
      f.up,
      f.dir,
      [z, y * (2 - Math.min(1.4, k || 1)) || 0, z],
      (full[i].m ||= new THREE.Matrix4()),
    );
    if (own) full[i].c.copy(col(PLAYER_COLORS[s.o]));
    own ? c.own.add(i) : c.own.delete(i);
    dirty = true;
  }
  function syncStars() {
    starList = board.townIds
      .map((t) => ({ n: board.towns[t].node, o: state.players.findIndex((p) => game.fullTown(t, p.i)) }))
      .filter((x) => x.o >= 0);
    stars.count = starList.length;
    starList.forEach((s, i) => stars.setColorAt(i, col(PLAYER_COLORS[s.o]).lerp(col('#ffffff'), 0.15)));
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
  }
  function repaint(areaId, now) {
    const o = game.areaOwner(areaId);
    map.paint(areaId, o >= 0 ? PLAYER_COLORS[o] : null, 0.6, now);
  }

  // ---------- ランドマーク（専用の 3D。つながるお店を買うと、足もとの輪が持ち主の色になる） ----------
  const lean = new THREE.Matrix4().makeShear(0, 0, 0, sphere ? -0.42 : -0.2, 0, 0); // 上から見ても正面がわかるように、上のほうを少しおくへずらす
  const landmarks = map.marks.map((m) => {
    const g = new THREE.Mesh(landmarkGeometry(m.town), lmMat);
    const n = board.nodes[m.node];
    const f = m.frame;
    const k = U * (sphere ? 1.55 : 1.05) * (m.size || 1);
    orientationMatrix(f.p, f.up, f.north.clone().negate(), k, g.matrix).multiply(lean);
    g.matrixAutoUpdate = false;
    g.castShadow = g.receiveShadow = true;
    scene.add(g);
    const ring = new THREE.Mesh(lmRing, new THREE.MeshLambertMaterial({ color: 0xffffff }));
    orientationMatrix(f.p, f.up, f.north, k, ring.matrix);
    ring.matrixAutoUpdate = false;
    ring.visible = false;
    scene.add(ring);
    return { ...m, g, ring, k, shopId: n.shops[m.shop] ?? -1 };
  });
  function lmSize(l, y = 1) {
    orientationMatrix(
      l.frame.p,
      l.frame.up,
      l.frame.north.clone().negate(),
      [l.k * (2 - y) ** 0.5, l.k * y, l.k * (2 - y) ** 0.5],
      l.g.matrix,
    ).multiply(lean);
  }
  function syncMarks() {
    for (const l of landmarks) {
      const o = l.shopId >= 0 ? (state.shops[l.shopId]?.o ?? -1) : -1;
      l.ring.visible = o >= 0;
      if (o >= 0) l.ring.material.color.set(PLAYER_COLORS[o]);
    }
  }
  const markOf = (town) => landmarks.find((l) => l.town === town) || null;
  const bounce = (l) =>
    tween(
      700,
      (k) => lmSize(l, 1 + Math.sin(k * Math.PI * 3) * 0.16 * (1 - k)),
      (x) => x,
    ).then(() => lmSize(l));
  const markAt = (x, y, max = 44) => {
    let b = null;
    for (const l of landmarks) {
      const q = project(l.frame, 1);
      const d = Math.hypot(q.x - x, q.y - y);
      if (q.on && d < max && (!b || d < b.d)) b = { l, d };
    }
    return b?.l ?? null;
  };
  {
    // 桜島のけむり
    const l = landmarks.find((q) => SMOKE_POINTS[q.town]);
    if (l) {
      const N = 7;
      const m = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(0.34, 1),
        new THREE.MeshLambertMaterial({ color: 0xf1eeec, flatShading: true }),
        N,
      );
      const [sx, sy] = SMOKE_POINTS[l.town];
      const f = l.frame;
      const p = new THREE.Vector3();
      m.frustumCulled = false;
      scene.add(m);
      let t = 0;
      ticks.add((dt) => {
        t += dt * 0.16;
        for (let i = 0; i < N; i++) {
          const a = (t + i / N) % 1;
          const s = l.k * (0.35 + a * 1.25) * Math.min(1, a * 7) * Math.min(1, (1 - a) * 3.2);
          p.copy(f.p)
            .addScaledVector(f.up, l.k * (sy + a * 2.1))
            .addScaledVector(f.north, l.k * sy * 0.2)
            .addScaledVector(f.east, l.k * (sx + a * a * 1.5 + Math.sin(i * 2.4) * 0.09));
          orientationMatrix(p, f.up, f.north, Math.max(0.0001, s), m4);
          m.setMatrixAt(i, m4);
        }
        m.instanceMatrix.needsUpdate = true;
      });
    }
  }

  // ---------- 駒 ----------
  const shadowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, 'rgba(10,25,50,.5)');
    g.addColorStop(1, 'rgba(10,25,50,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const tokens = await Promise.all(
    state.players.map(async (p) => {
      const v = buildVehicle(
        PLAYER_COLORS[p.i],
        SKINS.find((k) => k.id && k.id === p.skin),
      );
      const g = v.group;
      const holder = new THREE.Group();
      scene.add(g);
      g.add(holder);
      const blob = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 4.4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
      );
      blob.renderOrder = 3;
      scene.add(blob);
      const t = {
        p: p.i,
        v,
        g,
        holder,
        blob,
        pos: new THREE.Vector3(),
        up: new THREE.Vector3(0, 1, 0),
        dir: new THREE.Vector3(0, 0, 1),
        kind: 'rail',
        hop: 0,
        h: 0,
        mix: null,
        act: {},
        cur: null,
      };
      const gl = await model(p.char);
      if (gl) {
        const o = cloneSkinned(gl.scene);
        const bb = new THREE.Box3().setFromObject(o);
        const k = ((CHARACTERS[p.char].h || 1.75) * 0.88) / Math.max(0.1, bb.max.y - bb.min.y);
        o.scale.multiplyScalar(k);
        holder.add(o);
        t.model = o;
        if (gl.animations.length) {
          t.mix = new THREE.AnimationMixer(o);
          for (const c of gl.animations) t.act[c.name] = t.mix.clipAction(c);
        }
      }
      t.anim = (n, once) => {
        const a = t.act[n];
        if (!a || t.cur === a) return;
        a.reset();
        if (once) {
          a.setLoop(THREE.LoopOnce);
          a.clampWhenFinished = true;
        }
        a.fadeIn(0.18).play();
        t.cur?.fadeOut(0.18);
        t.cur = a;
      };
      t.anim('idle');
      t.set = (k) => {
        t.kind = k;
        v.set(k);
        holder.position.set(...v.seats[k]);
      };
      t.set('rail');
      return t;
    }),
  );
  // にじいろ列車：1台だけ。ふだんはかくしておく（頭の上に 7色のわ）
  const rb = {
    v: buildVehicle('#ff5d73', { body: '#ff5d73', lite: '#ffe14d', dark: '#3b7bff' }),
    pos: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    dir: new THREE.Vector3(0, 0, 1),
    h: 0,
    k: 1,
    on: false,
  };
  {
    const arc = new THREE.Mesh(rainbowTrainGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    arc.position.set(0, 0.5, 0);
    rb.v.group.add(arc);
    rb.v.group.visible = false;
    rb.v.group.matrixAutoUpdate = false;
    scene.add(rb.v.group);
  }
  const nodeType = (n) => (board.nodes[n].kind === 'town' ? 'rail' : board.nodes[n].type);
  const nodeAlt = (n) => (nodeType(n) === 'air' ? 1.7 * U : nodeType(n) === 'ship' ? 0.12 * U : 0.34 * U);
  function spot(p, n) {
    // 同じマスにいるとき、横にならぶ
    const here = state.players.filter((q) => q.at === n).map((q) => q.i);
    const k = here.indexOf(p);
    const c = here.length;
    const f = map.nodeFrame[n];
    const town = board.nodes[n].kind === 'town';
    const r = (town ? 1.55 : 1.15) * U;
    const pt = f.p.clone();
    if (c > 1 && k >= 0) {
      const a = (k / c) * Math.PI * 2 + Math.PI / 4;
      pt.addScaledVector(f.east, Math.cos(a) * r).addScaledVector(f.north, Math.sin(a) * r * 0.8);
    }
    return pt;
  }
  function faceCam(t, n) {
    const f = map.nodeFrame[n];
    t.dir.copy(f.north).negate().addScaledVector(f.east, 0.75).normalize();
  }
  function rest(p, now) {
    const n = state.players[p].at;
    const t = tokens[p];
    const to = spot(p, n);
    const from = t.pos.clone();
    const d0 = t.dir.clone();
    t.up.copy(map.nodeFrame[n].up);
    t.set(nodeType(n));
    if (now) {
      t.pos.copy(to);
      t.h = nodeAlt(n);
      faceCam(t, n);
      return null;
    }
    const f = map.nodeFrame[n];
    const d1 = f.north.clone().negate().addScaledVector(f.east, 0.75).normalize();
    const h0 = t.h;
    const h1 = nodeAlt(n);
    return tween(260, (k) => {
      t.pos.lerpVectors(from, to, k);
      t.dir.lerpVectors(d0, d1, k).normalize();
      t.h = h0 + (h1 - h0) * k;
    });
  }
  function settleAll(except = -1) {
    state.players.forEach((q) => {
      if (q.i !== except) rest(q.i);
    });
  }

  // ---------- カラッポン ----------
  const pest = buildPest();
  scene.add(pest.group);
  pest.group.visible = false;
  const pestAt = { off: null, pos: new THREE.Vector3(), k: 1, on: -1 };
  // ---------- 旗・お金のふくろ・行き先のしるし ----------
  const flag = buildFlag();
  scene.add(flag.group);
  flag.group.visible = false;
  flag.group.scale.setScalar(U);
  const bags = new THREE.InstancedMesh(moneyBagGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), 80);
  bags.count = 0;
  bags.frustumCulled = false;
  bags.castShadow = true;
  scene.add(bags);
  let bagList = [];
  const syncBags = () => {
    bagList = Object.keys(state.drops).map(Number).slice(0, 80);
    bags.count = bagList.length;
  };
  const ringG = new THREE.RingGeometry(1.15, 1.6, 28).rotateX(-Math.PI / 2);
  const marks = new THREE.InstancedMesh(
    ringG,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }),
    90,
  );
  marks.count = 0;
  marks.frustumCulled = false;
  marks.renderOrder = 6;
  scene.add(marks);
  const arrows = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.5, 0.8, 4).rotateX(Math.PI),
    new THREE.MeshLambertMaterial({ emissive: 0x333333 }),
    90,
  );
  arrows.count = 0;
  arrows.frustumCulled = false;
  scene.add(arrows);
  let markList = [];
  let sel = null;
  const bestStar = new THREE.Mesh(
    starGeometry(1.05, 0.48, 0.3),
    new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x6b4a00 }),
  );
  bestStar.visible = false;
  bestStar.matrixAutoUpdate = false;
  scene.add(bestStar);
  let bestN = -1;
  const pathGeo = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.26, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe14d }),
    200,
  );
  pathGeo.count = 0;
  pathGeo.frustumCulled = false;
  pathGeo.renderOrder = 7;
  scene.add(pathGeo);
  function setMarks(list, best) {
    // list：[{ n, star }]
    markList = list;
    bestN = best ?? -1;
    bestStar.visible = bestN >= 0 && list.length > 0;
    marks.count = arrows.count = list.length;
    list.forEach((m, i) => {
      const c = col(m.n === state.goal && game.goalKnown() ? '#ff3d6e' : m.town ? '#ff8a1f' : '#ffffff');
      marks.setColorAt(i, c);
      arrows.setColorAt(i, m.n === best ? col('#ffd23f') : c);
    });
    if (marks.instanceColor) marks.instanceColor.needsUpdate = arrows.instanceColor.needsUpdate = true;
    if (!list.length) {
      sel = null;
      pathGeo.count = 0;
    }
  }
  function setPath(from, path) {
    sel = path ? path.at(-1) : null;
    let k = 0;
    if (path) {
      let a = from;
      for (const n of path) {
        for (let i = 1; i <= 4 && k < 200; i++) {
          const q = pointBetween(board.nodes[a], board.nodes[n], i / 4, sphere);
          const h = nodeAlt(a) + ((nodeAlt(n) - nodeAlt(a)) * i) / 4;
          const f = geo.frame(q.lon, q.lat, map.TOP + 0.35 * U + h * 0.3);
          m4.makeScale(U, U, U).setPosition(f.p);
          pathGeo.setMatrixAt(k++, m4);
        }
        a = n;
      }
    }
    pathGeo.count = k;
    pathGeo.instanceMatrix.needsUpdate = true;
  }

  // ---------- つぶ（コイン・紙ふぶき・けむり） ----------
  const PN = low ? 90 : 240;
  const bits = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.34, 0.34, 0.05),
    new THREE.MeshLambertMaterial({ emissive: 0x222222 }),
    PN,
  );
  const bl = Array.from({ length: PN }, () => ({
    t: 9,
    life: 1,
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    up: new THREE.Vector3(),
    r: 0,
    s: 1,
  }));
  bits.frustumCulled = false;
  scene.add(bits);
  let bi = 0;
  function spray(f, n, { colors = ['#ffd23f', '#ffb52e'], speed: sp = 9, life = 1.1, size = 1, h = 1.2 } = {}) {
    for (let i = 0; i < n; i++) {
      const b = bl[bi++ % PN];
      b.t = 0;
      b.life = life * (0.7 + Math.random() * 0.6);
      b.up.copy(f.up);
      b.p.copy(f.p).addScaledVector(f.up, h * U);
      const a = Math.random() * 6.3;
      const r = Math.random() * sp * 0.55;
      b.v
        .copy(f.up)
        .multiplyScalar(sp * (0.6 + Math.random() * 0.6))
        .addScaledVector(f.east, Math.cos(a) * r)
        .addScaledVector(f.north, Math.sin(a) * r)
        .multiplyScalar(U);
      b.r = Math.random() * 6;
      b.s = size * U * (0.7 + Math.random() * 0.6);
      bits.setColorAt((bi - 1) % PN, col(colors[i % colors.length]));
    }
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  }
  const confettiColors = ['#ff4f9a', '#ffd23f', '#6ff7ff', '#8fe04a', '#ff7a3d', '#b89cff'];

  // 雪・花びら・落ち葉（季節）
  const FN = low ? 40 : 130;
  const fall = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.3, 0.3),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    FN,
  );
  const fl = Array.from({ length: FN }, () => [Math.random(), Math.random(), Math.random(), Math.random() * 6]);
  fall.frustumCulled = false;
  fall.count = 0;
  scene.add(fall);
  let fallK = null;
  function weather(month) {
    fallK = sphere
      ? null
      : month === 12 || month <= 2
        ? { c: '#ffffff', v: 3.4, s: 1 }
        : month === 3 || month === 4
          ? { c: '#ffb3cf', v: 2.2, s: 1.1 }
          : month >= 10 && month <= 11
            ? { c: '#ff9a3d', v: 2.4, s: 1.2 }
            : null;
    fall.count = fallK ? FN : 0;
    if (fallK) fall.material.color.set(fallK.c);
  }

  // ---------- さいころ（手前の別の舞台） ----------
  const ds = new THREE.Scene();
  const dc = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  dc.position.z = 13;
  ds.add(new THREE.HemisphereLight(0xffffff, 0xd8e4ff, 2.5));
  {
    const l = new THREE.DirectionalLight(0xffffff, 1.6);
    l.position.set(-3, 6, 8);
    ds.add(l);
  }
  const dice = [];
  let diceOn = false;
  async function roll(vals, sfx) {
    diceOn = true;
    while (dice.length < vals.length) {
      const d = buildDie(dieSkin);
      ds.add(d);
      dice.push(d);
    }
    const n = vals.length;
    const sz = n > 3 ? 1.15 : n > 1 ? 1.45 : 1.8;
    const gap = sz * 1.35;
    dice.forEach((d, i) => {
      d.visible = i < n;
    });
    const seeds = vals.map(() => [5 + Math.random() * 6, 4 + Math.random() * 7]);
    await tween(
      640,
      (k) => {
        vals.forEach((v, i) => {
          const d = dice[i];
          const r = DIE_ROTATIONS[v];
          const kk = clamp(k * 1.12 - i * 0.03, 0, 1);
          const y = Math.abs(Math.cos(kk * Math.PI * 2.5)) * (1 - kk) * 3.4;
          d.position.set((i - (n - 1) / 2) * gap * (0.6 + kk * 0.4), 0.7 + y, 0);
          d.scale.setScalar(sz * (0.5 + 0.5 * kk));
          d.rotation.set(r[0] + (1 - kk) * seeds[i][0] * 2, r[1] + (1 - kk) * seeds[i][1] * 2, (1 - kk) * 5);
        });
      },
      (t) => 1 - (1 - t) ** 2.2,
    );
    sfx?.();
    await tween(140, (k) => {
      vals.forEach((_, i) => dice[i].scale.setScalar(sz * (1 + Math.sin(k * Math.PI) * 0.18)));
    });
  }
  const hideDice = () =>
    tween(160, (k) => {
      dice.forEach((d) => d.scale.setScalar(Math.max(0.001, 1.6 * (1 - k))));
    }).then(() => {
      diceOn = false;
    });

  // ---------- 動き ----------
  async function travel(p, from, path, { step = 210, onStep, fast } = {}) {
    const t = tokens[p];
    let a = from;
    t.anim('idle');
    for (let i = 0; i < path.length; i++) {
      const b = path[i];
      const A = board.nodes[a];
      const N = board.nodes[b];
      const ei = A.to.find((x) => x.n === b);
      const type = ei ? board.edges[ei.e].type : 'air';
      const h0 = nodeAlt(a);
      const h1 = nodeAlt(b);
      t.set(fast && type === 'rail' ? 'fast' : type);
      const fA = map.nodeFrame[a];
      const start = i === 0 ? t.pos.clone().sub(fA.p) : null;
      const last = i === path.length - 1;
      const d0 = t.dir.clone();
      await tween(
        step,
        (k) => {
          const q = pointBetween(A, N, k, sphere);
          const q2 = pointBetween(A, N, Math.min(1, k + 0.04), sphere);
          const f = geo.frame(q.lon, q.lat, map.nodeH(A) + (map.nodeH(N) - map.nodeH(A)) * k);
          t.pos.copy(f.p);
          if (start) t.pos.addScaledVector(start, 1 - k);
          t.up.copy(f.up);
          const dir = (k < 0.96 ? geo.pos(q2.lon, q2.lat, 0) : geo.pos(N.lon, N.lat, 0)).sub(
            k < 0.96 ? geo.pos(q.lon, q.lat, 0) : geo.pos(A.lon, A.lat, 0),
          );
          if (dir.lengthSq() > 1e-9) {
            t.dir
              .copy(d0)
              .lerp(dir.normalize(), Math.min(1, k * 3))
              .normalize();
          }
          t.h =
            h0 +
            (h1 - h0) * k +
            (type === 'air' ? Math.sin(Math.PI * k) * 0.3 * U : Math.abs(Math.sin(k * Math.PI)) * 0.12 * U);
          cam.tp.copy(f.p);
          cam.k = 5.5;
        },
        last ? (x) => 1 - (1 - x) ** 1.6 : (x) => x,
      );
      if (state.drops[b] === undefined && bagList.includes(b)) syncBags();
      onStep?.(b, i);
      a = b;
    }
  }
  async function fly(p, from, to) {
    const t = tokens[p];
    const A = board.nodes[from];
    const N = board.nodes[to];
    t.set('air');
    const h0 = t.h;
    const big = clamp(nodeP(from).distanceTo(nodeP(to)) * 0.22, 3, 16) * U;
    await tween(1300, (k) => {
      const q = pointBetween(A, N, k, sphere);
      const q2 = pointBetween(A, N, Math.min(1, k + 0.03), sphere);
      const f = geo.frame(q.lon, q.lat, map.TOP);
      t.pos.copy(f.p);
      t.up.copy(f.up);
      if (k < 0.96) {
        t.dir
          .copy(geo.pos(q2.lon, q2.lat, 0))
          .sub(geo.pos(q.lon, q.lat, 0))
          .normalize();
      }
      t.h = h0 * (1 - k) + Math.sin(Math.PI * k) * big;
      cam.tp.copy(f.p);
      cam.k = 6;
    });
  }
  async function popShop(i, from = 0) {
    const f = slot[i];
    await tween(
      420,
      (k) => setShop(i, from + (1 - from) * back(k)),
      (x) => x,
    );
    setShop(i, 1);
    syncMarks();
    {
      const l = landmarks.find((q) => q.shopId === i);
      if (l) bounce(l);
    }
    spray({ p: f.p, up: f.up, east: f0.east, north: f0.north }, 14, { colors: confettiColors, sp: 6 });
  }
  async function hop(p, n = 2) {
    const t = tokens[p];
    t.anim('jump', true);
    for (let i = 0; i < n; i++) {
      await tween(260, (k) => {
        t.hop = Math.sin(k * Math.PI) * 0.9;
      });
    }
    t.hop = 0;
    t.anim('idle');
  }
  function setPest(p = state.pest.on) {
    const P = state.pest;
    const onP = (pestAt.on = p);
    pest.group.visible = onP >= 0;
    if (onP >= 0) {
      pest.form(game.pestForm(), !pest.group.userData.on);
      pest.group.userData.on = true;
      pest.st.sleep = P.sleep > 0;
    }
  }
  async function pestTo(p) {
    // うつる（とびうつり）
    const from = pestAt.pos.clone();
    const first = !pest.group.visible;
    setPest(p);
    if (first) {
      pestAt.k = 1;
      const t = tokens[p];
      from.copy(t.pos).addScaledVector(t.up, 22 * U);
    }
    await tween(520, (k) => {
      const to = pestSpot(p);
      pestAt.off = from
        .clone()
        .lerp(to, k)
        .addScaledVector(tokens[p].up, Math.sin(k * Math.PI) * 3 * U * (first ? 0 : 1));
    });
    pestAt.off = null;
    pest.bite();
  }
  const pestSpot = (p) => {
    const t = tokens[p];
    return t.pos
      .clone()
      .addScaledVector(t.up, t.h + (t.kind === 'air' ? 1.2 : 0.25) * U + (pest.st.form === 'giga' ? 0.9 * U : 0))
      .addScaledVector(t.dir, -1.5 * U)
      .addScaledVector(
        new THREE.Vector3().crossVectors(t.up, t.dir),
        (pest.st.form === 'giga' ? -3 : pest.st.form === 'normal' ? -2.3 : -1.7) * U,
      );
  }; // 駒の横にうかぶ（かくれないように）
  function setRainbow() {
    rb.on = !!state.rb;
    rb.v.group.visible = rb.on;
    if (rb.on) {
      const f = map.nodeFrame[state.rb.at];
      rb.n = state.rb.at;
      rb.v.set(nodeType(state.rb.at));
      rb.pos.copy(f.p);
      rb.up.copy(f.up);
      rb.dir.copy(f.north).negate().addScaledVector(f.east, 0.75).normalize();
      rb.h = nodeAlt(state.rb.at);
      rb.k = 1;
    }
  }
  async function rainbow(act, e) {
    if (act === 'come') {
      setRainbow();
      await tween(
        620,
        (k) => {
          rb.k = back(k);
        },
        (x) => x,
      );
      spray(map.nodeFrame[e.at], 40, { colors: confettiColors, speed: 12, life: 1.6 });
    } else if (act === 'bye' || act === 'catch') {
      if (!rb.on) return;
      await tween(700, (k) => {
        rb.k = 1 - k;
        rb.h += k * 0.5 * U;
      });
      rb.on = rb.v.group.visible = false;
    } else {
      let a = e.from;
      for (const b of e.path) {
        const A = board.nodes[a];
        const N = board.nodes[b];
        const h0 = nodeAlt(a);
        const h1 = nodeAlt(b);
        rb.v.set(nodeType(b));
        await tween(
          300,
          (k) => {
            const q = pointBetween(A, N, k, sphere);
            const f = geo.frame(q.lon, q.lat, map.nodeH(A) + (map.nodeH(N) - map.nodeH(A)) * k);
            const d = nodeP(b).clone().sub(nodeP(a));
            rb.pos.copy(f.p);
            rb.up.copy(f.up);
            if (d.lengthSq() > 1e-6) rb.dir.lerp(d.normalize(), 0.3).normalize();
            rb.h = h0 + (h1 - h0) * k;
          },
          (x) => x,
        );
        a = rb.n = b;
      }
    }
  }
  // 新しい線路が開通：マスが 1つずつとび出す
  async function openLine(k) {
    map.showLine(k);
    for (const n of map.planNodes(k)) {
      await tween(
        190,
        (t) => map.putDisc(n, back(t)),
        (x) => x,
      );
      map.putDisc(n, 1);
      spray(map.nodeFrame[n.i], 8, { colors: confettiColors, sp: 6 });
    }
  }
  // もくてきちのルーレット：光がまちを走り、だんだんおそくなって止まる
  const lamp = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 2.5, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xffe14d,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    }),
  );
  lamp.renderOrder = 19;
  lamp.visible = false;
  lamp.matrixAutoUpdate = false;
  scene.add(lamp);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 1.1, 9, 12, 1, true).translate(0, 4.5, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfff3a0,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.visible = false;
  beam.matrixAutoUpdate = false;
  scene.add(beam);
  async function roulette(goal, list, sfx) {
    lamp.visible = beam.visible = true;
    const seq = [...list, goal];
    const N = seq.length;
    for (let i = 0; i < N; i++) {
      const f = map.nodeFrame[seq[i]];
      const big = clamp(cam.dist / 46, 1, 3.4);
      const last = i === N - 1;
      orientationMatrix(
        f.p.clone().addScaledVector(f.up, 0.4 * U),
        f.up,
        f.north,
        U * big * (last ? 1.35 : 1),
        lamp.matrix,
      );
      orientationMatrix(f.p, f.up, f.north, [U * big, U * big * 0.8, U * big], beam.matrix);
      lamp.matrixWorldNeedsUpdate = beam.matrixWorldNeedsUpdate = true;
      sfx?.(i, last);
      await wait(60 + 260 * (i / N) ** 3);
    }
    await wait(180);
    lamp.visible = beam.visible = false;
  }
  function setGoal() {
    const k = game.goalKnown();
    flag.group.visible = k;
    if (k) {
      const f = map.nodeFrame[state.goal];
      orientationMatrix(f.p.clone().addScaledVector(f.north, 0.7 * U), f.up, f.north.clone().negate(), U, m4);
      flag.group.matrixAutoUpdate = false;
      flag.group.matrix.copy(m4);
    }
  }

  function sync() {
    // ようすにそろえる（はじめ・つづきから）
    syncMarks();
    board.shops.forEach((_, i) => setShop(i));
    Object.keys(map.ranges).forEach((a) => repaint(a, true));
    syncStars();
    syncBags();
    state.players.forEach((p) => rest(p.i, true));
    setPest();
    setGoal();
    setRainbow();
    if (dream) setDream();
    map.season(state.month, true);
    weather(state.month);
  }

  // ---------- 毎コマ ----------
  const q0 = (shared.q ||= { dpr: Math.min(devicePixelRatio || 1, 2), shadow: true });
  const light = () => settings().gfx === 'light';
  let lastT = 0;
  let raf = 0;
  let dead = false;
  let dpr = light() ? 1 : q0.dpr;
  let slowN = 0;
  const stats = { fps: 60, t: 0, log: null }; // q0：この回に軽くしたところまでは、つぎの遊びでもおぼえておく（はじめのカクカクをくり返さない）
  function setGraphics() {
    slowN = 0;
    dpr = light() ? 1 : q0.dpr;
    if (!low) sun.castShadow = !light() && q0.shadow;
    resize();
  } // せってい：画質（おまかせ・かるい）
  function resize() {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(low ? 1 : dpr);
    renderer.setSize(w, h, false);
    camera.aspect = dc.aspect = w / h;
    camera.fov = w / h < 0.8 ? 46 : 38;
    dc.position.z = w / h < 0.8 ? 19 : 13;
    camera.updateProjectionMatrix();
    dc.updateProjectionMatrix();
  }
  offs.push(on(window, 'resize', resize));
  setGraphics();
  const q1 = new THREE.Quaternion();
  const e1 = new THREE.Euler();
  const s1 = new THREE.Vector3();
  // ?turbo=1：道具（tools/machitore/pace.mjs）用。絵をほとんどかかずに、1コマ 1/60秒でできるだけ早く回す（ゲームの中の秒は同じ）
  const TURBO = new URLSearchParams(location.search).has('turbo');
  const mc = TURBO && new MessageChannel();
  let turn = 0;
  if (mc) mc.port1.onmessage = () => frame(performance.now());
  const tiny = [];
  scene.traverse((o) => {
    if (o.castShadow && (o.isInstancedMesh || o.material === lmMat || o.material === pMat)) tiny.push(o);
  });
  let far = false;
  const farShadow = () => {
    const on = cam.dist > viewRange.all * (far ? 0.6 : 0.68);
    if (on !== far) {
      far = on;
      for (const m of tiny) m.castShadow = !far;
    }
  }; // 地図ぜんぶのとき、小さいもの（木・お店・名所）の影は見えないのでかかない
  let shN = 0;
  let calmT = 0;
  const camWas = new THREE.Vector3();
  function frame(now) {
    if (dead) return;
    if (mc) mc.port2.postMessage(0);
    else raf = requestAnimationFrame(frame);
    if (!mc && !stats.log && calmT > 0.8 && now - lastT < 29) return; // しずかなとき（人が考えている間）は 1びょう 30回に：電池と熱のため
    const real = mc ? 1 / 60 : Math.min(0.1, (now - lastT) / 1000 || 0.016);
    const dt = Math.min(0.05, real);
    if (stats.log && lastT) stats.log.push(now - lastT);
    lastT = now;
    T += dt;
    stats.t = T;
    stats.fps += (1 / Math.max(0.001, real) - stats.fps) * 0.05;
    if (!low && document.visibilityState === 'visible') {
      if (calmT > 0.8) slowN = 0;
      else if (real > 0.027) slowN++;
      else slowN = Math.max(0, slowN - 0.6);
      if (slowN > 70 && !light()) {
        slowN = 0;
        if (dpr > 1.05) {
          dpr = q0.dpr = Math.max(1, dpr - 0.35);
          resize();
        } else if (sun.castShadow) sun.castShadow = q0.shadow = false;
      }
    } // 重い端末では自動で軽く
    for (const a of anims) {
      a.t += dt * speed;
      const k = Math.min(1, a.t / a.d);
      a.f(a.e(k));
      if (k >= 1) {
        anims.delete(a);
        a.ok();
      }
    }
    for (const f of ticks) f(dt);
    for (const t of tokens) {
      t.mix?.update(dt);
      const p = _v.copy(t.pos).addScaledVector(t.up, t.h);
      orientationMatrix(p, t.up, t.dir, U * 1.0, m4);
      t.g.matrixAutoUpdate = false;
      t.g.matrix.copy(m4);
      t.g.matrixWorldNeedsUpdate = true;
      t.holder.position.y = t.v.seats[t.kind][1] + t.hop;
      if (t.kind === 'air') t.v.prop.rotation.z += dt * 26;
      const b = orientationMatrix(
        t.pos.clone().addScaledVector(t.up, 0.36 * U + 0.02),
        t.up,
        t.dir,
        U,
        new THREE.Matrix4(),
      );
      t.blob.matrixAutoUpdate = false;
      t.blob.matrix.copy(b);
      t.blob.material.opacity = 0.8 / (1 + t.h * 0.3);
    }
    if (rb.on) {
      orientationMatrix(
        _v
          .copy(rb.pos)
          .addScaledVector(rb.up, rb.h + (0.15 + Math.abs(Math.sin(T * 3)) * 0.25) * U)
          .clone(),
        rb.up,
        rb.dir,
        U * 1.15 * Math.max(0.001, rb.k),
        rb.v.group.matrix,
      );
      rb.v.group.matrixWorldNeedsUpdate = true;
    }
    if (pest.group.visible) {
      const on = pestAt.on;
      const t = tokens[on];
      if (t) {
        const want = pestAt.off || pestSpot(on);
        pestAt.pos.lerp(want, pestAt.off ? 1 : Math.min(1, dt * 9));
        pest.update(dt, U * 0.92);
        const d = camera.position.clone().sub(pestAt.pos);
        orientationMatrix(pestAt.pos, t.up, d, 1, m4);
        q1.setFromRotationMatrix(m4);
        pest.group.position.copy(pestAt.pos);
        pest.group.quaternion.copy(q1);
      }
    }
    if (flag.group.visible) flag.update(T);
    if (starList.length) {
      starList.forEach((s, i) => {
        const f = map.nodeFrame[s.n];
        const a = T * 1.4 + i;
        orientationMatrix(
          _v
            .copy(f.p)
            .addScaledVector(f.up, (3.4 + Math.sin(T * 2 + i) * 0.2) * U)
            .clone(),
          f.up,
          f.north.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.east, Math.sin(a)),
          U,
          m4,
        );
        stars.setMatrixAt(i, m4);
      });
      stars.instanceMatrix.needsUpdate = true;
    }
    if (bagList.length) {
      bagList.forEach((n, i) => {
        const f = map.nodeFrame[n];
        const a = T * 1.8 + i;
        orientationMatrix(
          f.p.clone().addScaledVector(f.up, (0.5 + Math.abs(Math.sin(T * 2.4 + i)) * 0.35) * U),
          f.up,
          f.north.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.east, Math.sin(a)),
          U * 1.25,
          m4,
        );
        bags.setMatrixAt(i, m4);
      });
      bags.instanceMatrix.needsUpdate = true;
    }
    if (markList.length) {
      const k = 1 + Math.sin(T * 5) * 0.09;
      const big = clamp(cam.dist / 52, 0.95, 1.75);
      markList.forEach((m, i) => {
        const f = map.nodeFrame[m.n];
        const h = nodeAlt(m.n) > 1 ? 0.4 : 0.36;
        const on = m.n === sel;
        orientationMatrix(
          f.p.clone().addScaledVector(f.up, h * U),
          f.up,
          f.north,
          U * k * big * (m.town ? 1.18 : 0.8) * (on ? 1.3 : 1),
          m4,
        );
        marks.setMatrixAt(i, m4);
        orientationMatrix(
          f.p.clone().addScaledVector(f.up, (2.3 + Math.abs(Math.sin(T * 3.6 + i * 0.4)) * 0.7) * U * big),
          f.up,
          f.north,
          U * big * (on ? 1.9 : 1.15),
          m4,
        );
        if (m.n === bestN) {
          arrows.setMatrixAt(i, zero);
          orientationMatrix(
            f.p.clone().addScaledVector(f.up, (3.1 + Math.abs(Math.sin(T * 3.6)) * 0.8) * U * big),
            f.up,
            f.north
              .clone()
              .negate()
              .multiplyScalar(Math.cos(Math.sin(T * 2) * 0.6))
              .addScaledVector(f.east, Math.sin(Math.sin(T * 2) * 0.6)),
            U * big * 1.5,
            m4,
          );
          bestStar.matrix.copy(m4);
          bestStar.matrixWorldNeedsUpdate = true;
        } else arrows.setMatrixAt(i, m4);
      });
      marks.instanceMatrix.needsUpdate = arrows.instanceMatrix.needsUpdate = true;
    }
    bl.forEach((b, i) => {
      if (b.t < b.life) {
        b.t += dt;
        b.v.addScaledVector(b.up, -20 * U * dt);
        b.p.addScaledVector(b.v, dt);
        e1.set(b.t * 9 + b.r, b.t * 7, b.r);
        q1.setFromEuler(e1);
        m4.compose(b.p, q1, s1.setScalar(b.s * clamp((b.life - b.t) * 4, 0, 1)));
        bits.setMatrixAt(i, m4);
      } else if (b.t < 8) {
        b.t = 9;
        bits.setMatrixAt(i, zero);
      }
    });
    bits.instanceMatrix.needsUpdate = true;
    placeCam(dt);
    calmT =
      anims.size || ptr.size || diceOn || camera.position.distanceToSquared(camWas) > (cam.dist * 0.0006) ** 2
        ? 0
        : calmT + real;
    camWas.copy(camera.position);
    if (fallK) {
      const d = cam.dist;
      const w = d * 1.5;
      fl.forEach((f, i) => {
        const y = (((f[1] * 30 - T * fallK.v * (0.7 + f[3] * 0.08)) % 30) + 30) % 30;
        const x = cam.p.x + (((f[0] + Math.sin(T * 0.5 + f[3]) * 0.03) % 1) - 0.5) * w;
        const z = cam.p.z + (f[2] - 0.5) * w;
        e1.set(T * 1.3 + f[3], T + f[3], 0);
        q1.setFromEuler(e1);
        m4.compose(_v.set(x, y * d * 0.028, z), q1, s1.setScalar(fallK.s * d * 0.016));
        fall.setMatrixAt(i, m4);
      });
      fall.instanceMatrix.needsUpdate = true;
    }
    map.update(dt, cam.p, cam.dist);
    map.labelSize(clamp(1.25 - cam.dist / 320, 0.62, 1.1) * clamp(620 / canvas.clientHeight, 1, 1.55));
    if (mc && turn++ % 60) {
      handlers.onFrame?.(T);
      return;
    }
    pack();
    renderer.info.reset();
    farShadow();
    if (!low && !(shN++ % 2)) renderer.shadowMap.needsUpdate = true;
    renderer.clear();
    renderer.render(scene, camera);
    if (diceOn) {
      renderer.clearDepth();
      renderer.render(ds, dc);
    }
    handlers.onFrame?.(T);
  }
  bits.count = PN;
  for (let i = 0; i < PN; i++) bits.setMatrixAt(i, zero);
  look({ lon: board.nodes[state.players[0].at].lon, lat: board.nodes[state.players[0].at].lat }, { now: true });
  sync();
  raf = requestAnimationFrame(frame);

  function dispose() {
    dead = true;
    cancelAnimationFrame(raf);
    offs.forEach((f) => f());
    for (const a of anims) {
      a.f(1);
      a.ok();
    }
    anims.clear();
    scene.traverse((o) => {
      if (o.isMesh || o.isPoints) {
        if (!o.isSkinnedMesh) {
          o.geometry?.dispose();
          for (const m of [].concat(o.material)) {
            m.map?.dispose();
            m.dispose?.();
          }
        }
      }
    });
    renderer.renderLists.dispose();
  }
  return {
    map,
    geo,
    camera,
    renderer,
    handlers,
    look,
    fit,
    project,
    nearest,
    wait,
    tween,
    roll,
    hideDice,
    travel,
    fly,
    popShop,
    setShop,
    markOf,
    markAt,
    bounce,
    landmarks,
    syncStars,
    repaint,
    rest,
    settleAll,
    hop,
    pestTo,
    setPest,
    pest,
    setGoal,
    setRainbow,
    rainbow,
    rainbowNode: () => (rb.on ? rb.n : -1),
    openLine,
    roulette,
    setMarks,
    setPath,
    syncBags,
    spray,
    sync,
    weather,
    dispose,
    tokens,
    stats,
    confettiColors,
    setGraphics,
    graphics: () => ({ dpr: low ? 1 : dpr, shadow: !low && sun.castShadow, low }),
    tokenFrame: (p) => ({ p: tokens[p].pos.clone(), up: tokens[p].up, east: f0.east, north: f0.north }),
    lookAtPlayer: (p, o) => look(tokens[p].pos.clone(), { dist: viewRange.start, pitch: viewRange.pitch, ...o }),
    viewRange,
    get speed() {
      return speed;
    },
    set speed(v) {
      speed = v;
    },
    setOffset(v) {
      cam.toff = v;
    },
    shift(x = 0, y = 0) {
      cam.tx = x;
      cam.ty = y;
    }, // shift：紙の画面にかくれないように、まん中をずらす
    season: (m) => {
      map.season(m);
      weather(m);
    },
    shopFrame: (i) => slot[i],
    distFrom: (n) => distancesFrom(board, n),
  };
}
