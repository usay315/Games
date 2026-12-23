// ビーチコートの景色。砂浜、海、波打ちぎわ、遠くの島、小物（見張り台・パラソル・サーフボード）
//
// 初めてビーチを選んだときに、素材を読んで作る（assets/pipeline.json の "load": "select"）。
// コートの面に貼る砂は setCourt()、ヤシの木は trees.setBeach() で入れかえる（どちらも js/scene.js）。
// 海と波の動きは各メッシュの onBeforeRender で進めるので、毎フレーム呼ぶ関数はない。
// コートの色と物理は js/stages.js の COURTS.beach、数値は CONFIG.beach にある。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { assetInfo, loadTexture, loadPBR, loadModel, modelParts, instanced, single, place } from './assets.js';
import { gradientMap } from './scene.js';
import { TAU } from './util.js';

// 海の波の法線マップ。W は [横の回数, 縦の回数, 高さ, 位相] の並び。
// 整数回の波だけを重ねるので、並べても継ぎ目が出ない
function waveNormal(N = 256, strength = 9) {
  const W = [
    [1, 2, 0.6, 0.3],
    [3, -1, 0.4, 1.7],
    [-2, 3, 0.32, 2.4],
    [5, 4, 0.14, 0.9],
    [-6, 5, 0.11, 4.1],
    [7, -3, 0.09, 2.2],
    [-9, -7, 0.05, 5.3],
  ];
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      h[y * N + x] = W.reduce((a, [kx, ky, amp, ph]) => a + amp * Math.sin((TAU * (kx * x + ky * y)) / N + ph), 0);
    }
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * strength;
      const dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * N + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// 波打ちぎわの泡の模様。端の粒は反対側にも描き、並べても継ぎ目が出ないようにする
function foamTex(N = 128) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = '#d8d8d8';
  g.fillRect(0, 0, N, N);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const r = 2 + rnd() * 7;
    for (const [dx, dy] of [
      [0, 0],
      [N, 0],
      [-N, 0],
      [0, N],
      [0, -N],
    ]) {
      g.fillStyle = `rgba(255,255,255,${0.4 + rnd() * 0.5})`;
      g.beginPath();
      g.arc(x + dx, y + dy, r, 0, TAU);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 遠くの景色の筒に貼る、島・灯台・ヨットの絵。ほかの所は透明で、うしろの海と空が見える。
// 筒の大きさと u の向きは js/scene.js の scenery() と同じ（半径 105m、高さ 26m、u=0.5 が CPU のうしろ）
function islandsTex() {
  const w = 4096;
  const h = 512;
  const H = 26;
  const Y0 = -1;
  const PX = h / H;
  const base = h + Y0 * PX;
  // 描く座標は w×h のまま、画素数だけを減らす
  const [sx, sy] = CONFIG.texSize.scenery;
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * sx);
  cv.height = Math.round(h * sy);
  const g = cv.getContext('2d');
  g.scale(cv.width / w, cv.height / h);
  g.clearRect(0, 0, w, h);
  const X = (u) => u * w;
  const Y = (m) => base - m * PX;
  // 島。砂のふち、緑の丘、ヤシの影の順に描く。u と wid は絵の横幅を1とした位置と幅、hgt は高さ（m）、palms はヤシの本数
  const isle = (u, wid, hgt, palms) => {
    const x0 = X(u - wid / 2);
    const x1 = X(u + wid / 2);
    g.fillStyle = '#f2dfb0';
    g.beginPath();
    g.ellipse(X(u), Y(0.2), ((x1 - x0) / 2) * 1.06, 0.9 * PX, 0, 0, TAU);
    g.fill();
    for (const [c, k] of [
      ['#5f9f74', 1],
      ['#7cb98a', 0.62],
    ]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x0, Y(0.3));
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        g.lineTo(
          x0 + (x1 - x0) * t,
          Y(0.3 + hgt * k * Math.pow(Math.sin(Math.PI * t), 1.6) * (1 + 0.12 * Math.sin(TAU * 3 * t + u * 40))),
        );
      }
      g.closePath();
      g.fill();
    }
    g.strokeStyle = '#4d7f5c';
    g.fillStyle = '#4d7f5c';
    g.lineWidth = 0.35 * PX;
    for (let i = 0; i < palms; i++) {
      const t = (i + 0.5) / palms;
      const px = x0 + (x1 - x0) * (0.2 + 0.6 * t);
      const top = hgt * 0.75 + 2.2 + (i % 2) * 0.8;
      g.beginPath();
      g.moveTo(px, Y(hgt * 0.5));
      g.quadraticCurveTo(px + 0.6 * PX, Y(top * 0.7), px + 0.3 * PX, Y(top));
      g.stroke();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI * (0.1 + k * 0.16);
        g.beginPath();
        g.ellipse(
          px + 0.3 * PX + Math.cos(a) * 0.9 * PX,
          Y(top) - Math.sin(a) * 0.3 * PX + 0.4 * PX,
          1.1 * PX,
          0.25 * PX,
          -Math.cos(a) * 0.6,
          0,
          TAU,
        );
        g.fill();
      }
    }
  };
  // ヨット。s は大きさの倍率
  const boat = (u, s) => {
    const x = X(u);
    g.fillStyle = '#d85a4a';
    g.beginPath();
    g.moveTo(x - 1.4 * s * PX, Y(0.5));
    g.lineTo(x + 1.4 * s * PX, Y(0.5));
    g.lineTo(x + 1 * s * PX, Y(0));
    g.lineTo(x - 1 * s * PX, Y(0));
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(x, Y(3.6 * s));
    g.lineTo(x + 1.3 * s * PX, Y(0.7));
    g.lineTo(x, Y(0.7));
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(x - 0.15 * PX, Y(3.0 * s));
    g.lineTo(x - 0.15 * PX, Y(0.7));
    g.lineTo(x - 1.0 * s * PX, Y(0.7));
    g.closePath();
    g.fill();
  };
  // 灯台
  const lighthouse = (u) => {
    const x = X(u);
    const hh = 7;
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? '#e0504a' : '#ffffff';
      const y0 = Y(1 + (i * hh) / 5);
      const y1 = Y(1 + ((i + 1) * hh) / 5);
      const r0 = (0.9 - i * 0.08) * PX;
      const r1 = (0.9 - (i + 1) * 0.08) * PX;
      g.beginPath();
      g.moveTo(x - r0, y0);
      g.lineTo(x + r0, y0);
      g.lineTo(x + r1, y1);
      g.lineTo(x - r1, y1);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#ffe08a';
    g.fillRect(x - 0.45 * PX, Y(hh + 1.8), 0.9 * PX, 0.8 * PX);
    g.fillStyle = '#e0504a';
    g.beginPath();
    g.moveTo(x - 0.7 * PX, Y(hh + 1.8));
    g.lineTo(x + 0.7 * PX, Y(hh + 1.8));
    g.lineTo(x, Y(hh + 3));
    g.closePath();
    g.fill();
  };
  isle(0.36, 0.06, 5, 3);
  isle(0.455, 0.018, 2.2, 1);
  isle(0.6, 0.085, 7.5, 4);
  isle(0.86, 0.05, 4.5, 2);
  isle(0.11, 0.07, 6, 3);
  isle(0.72, 0.025, 2.6, 1);
  lighthouse(0.585);
  for (const [u, s] of [
    [0.41, 1],
    [0.52, 0.8],
    [0.68, 1.1],
    [0.04, 0.9],
    [0.27, 0.7],
    [0.94, 1],
  ]) {
    boat(u, s);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// world は createWorld()（js/scene.js）の返り値。地面と遠くの景色のテクスチャを貼りかえ、木をヤシに替える
export function createBeach({ scene, world }) {
  const B = CONFIG.beach;
  const gm = world.ground.material;
  const ground0 = { map: gm.map, normalMap: gm.normalMap, roughnessMap: gm.roughnessMap, color: gm.color.getHex() };
  const ring0 = world.ring.material.map;
  let built = null;
  let parts = null;
  let on = false;

  // 海。砂浜を囲む大きな輪で、岸の近くは水色、沖は濃い青にする（頂点の色）。波の法線マップをゆっくり流す
  function sea() {
    const geo = new THREE.RingGeometry(B.shore - 1, B.seaOuter, 128, 16);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const col = [];
    const a = new THREE.Color(B.sea.shallow);
    const b = new THREE.Color(B.sea.deep);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const r = Math.hypot(x, y);
      c.copy(a).lerp(b, THREE.MathUtils.smoothstep(r, B.shore + 2, B.sea.deepAt));
      col.push(c.r, c.g, c.b);
      uv.setXY(i, x / B.sea.tile, y / B.sea.tile);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const nor = waveNormal();
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: B.sea.rough,
      metalness: 0,
      normalMap: nor,
      normalScale: new THREE.Vector2(B.sea.wave, B.sea.wave),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    mesh.onBeforeRender = () => {
      const t = performance.now() / 1000;
      nor.offset.set(t * B.sea.speed[0], t * B.sea.speed[1]);
    };
    return mesh;
  }
  // 波打ちぎわ。内側から順に、ぬれた砂、白い泡、海へ消える薄い泡。rings は [半径, 色, 不透明度] の並び。
  // 輪の大きさを少しだけ変えて、波が寄せて返すように見せる
  function shoreline() {
    const R = B.shore;
    const F = B.foam;
    const segs = 160;
    const wet = new THREE.Color(0xc9a66c);
    const foam = new THREE.Color(0xffffff);
    const rings = [
      [R - F.wet, wet, 0],
      [R - 1.4, wet, 0.5],
      [R - 0.4, foam, 0.95],
      [R + 0.6, foam, 0.55],
      [R + F.width, foam, 0],
    ];
    const p = [];
    const col = [];
    const uv = [];
    const idx = [];
    rings.forEach(([r, cc, al]) => {
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * TAU;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        p.push(x, 0, z);
        col.push(cc.r, cc.g, cc.b, al);
        uv.push(x / 3, z / 3);
      }
    });
    for (let k = 0; k < rings.length - 1; k++) {
      for (let i = 0; i < segs; i++) {
        const a = k * (segs + 1) + i;
        const b = a + segs + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const tex = foamTex();
    const m = new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      map: tex,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -12,
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.y = 0.035;
    mesh.onBeforeRender = () => {
      const t = performance.now() / 1000;
      const s = 1 + (F.pulse / R) * Math.sin((TAU * t) / F.period);
      mesh.scale.set(s, 1, s);
      tex.offset.x = t * 0.01;
    };
    return mesh;
  }

  async function build() {
    const info = await assetInfo('tex.sand');
    const dir = info?.out || 'assets/tex/pbr/sand/';
    const n = info?.name || 'sand';
    // 色の画像は gradientMap() で画素を塗りかえるので、JPG を読む。凹凸と粗さは、KTX2 があればそれを使う
    const [map, normal, rough] = await Promise.all([
      loadTexture(`${dir}${n}_diff.jpg`),
      loadPBR('tex.sand', 'nor_gl'),
      loadPBR('tex.sand', 'rough'),
    ]);
    for (const t of [map, normal, rough]) {
      if (t) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
      }
    }
    if (map) gradientMap(map, B.sandDetail[0], B.sandDetail[1], B.sandDetail[2]);
    const group = new THREE.Group();
    group.visible = false;
    group.add(sea(), shoreline());
    // 小物。読めなかったものは置かない
    const [lg, pa, sb] = await Promise.all(
      ['prop.lifeguard', 'prop.parasol', 'prop.surfboards'].map((id) => loadModel(id)),
    );
    const face = (x, z) => Math.atan2(-x, -z); // 正面（+Z）をコートの中央へ向ける角度
    if (lg) {
      const o = single(modelParts(lg.gltf, { height: lg.info.height }), { castShadow: false });
      o.position.set(B.lifeguard[0], 0, B.lifeguard[1]);
      o.rotation.y = face(...B.lifeguard);
      group.add(o);
    }
    if (pa) {
      group.add(
        ...instanced(
          modelParts(pa.gltf, { height: pa.info.height }),
          B.parasols.map(([x, z], i) => place(x, 0, z, face(x, z) + ((i % 3) - 1) * 0.6, 0.9 + (i % 4) * 0.07)),
        ),
      );
    }
    if (sb) {
      group.add(
        ...instanced(
          modelParts(sb.gltf, { height: sb.info.height }),
          B.surfboards.map(([x, z]) => place(x, 0, z, face(x, z))),
          { castShadow: true },
        ),
      );
    }
    scene.add(group);
    parts = { group, tex: map && normal && rough ? { map, normal, rough } : null, ringTex: islandsTex() };
  }

  function apply() {
    const b = on && parts;
    if (parts) parts.group.visible = !!b;
    world.trees?.setBeach(!!b);
    world.ring.material.map = b ? parts.ringTex : ring0;
    const want =
      b && parts.tex ? { map: parts.tex.map, normalMap: parts.tex.normal, roughnessMap: parts.tex.rough } : ground0;
    for (const k of ['map', 'normalMap', 'roughnessMap']) {
      if (gm[k] !== want[k]) {
        gm[k] = want[k];
        gm.needsUpdate = true;
      }
    }
    gm.color.setHex(b && parts.tex ? B.ground : ground0.color);
  }

  return {
    // ビーチの景色を出す（true）、元にもどす（false）。初めてのときは、読みこみが終わるまで待つ
    async set(v) {
      on = !!v;
      if (on && !built) built = build().catch((e) => console.warn('ビーチを作れなかった', e?.message || e));
      if (built) await built;
      apply();
    },
    // コートの面に貼る砂の画像。js/stages.js が setCourt() に渡す。読みおわる前と、読めなかったときは null
    get tex() {
      return parts?.tex || null;
    },
  };
}
