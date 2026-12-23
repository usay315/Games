// 地図の 3D：陸（県・国ごとの色）・海・線路・マス・まちの名札・木・山・季節
// ・三角形はまとめて 1つの形に（描く回数をへらす）。マス・木・お店は InstancedMesh
import * as THREE from 'three';
import { createProjection, orientationMatrix, triangulate, isInsideRing } from './projection.js';
import { pointBetween } from '../rules/board.js';

const TOP = 0.55; // 陸の高さ
const col = (c) => new THREE.Color(c);
const plain = (s) => String(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');

// 山（経度・緯度・大きさ・雪）。富士山は特別に大きく
const MOUNTAINS = {
  japan: [
    [138.73, 35.36, 2.6, 1],
    [137.65, 36.29, 1.7, 1],
    [137.6, 36.57, 1.6, 1],
    [138.2, 35.67, 1.7, 1],
    [137.82, 35.8, 1.4, 1],
    [138.37, 35.97, 1.2, 0],
    [142.86, 43.66, 1.7, 1],
    [142.75, 42.9, 1.3, 0],
    [141.0, 39.85, 1.2, 0],
    [140.05, 39.1, 1.2, 1],
    [140.44, 38.14, 1.0, 0],
    [140.07, 37.6, 1.0, 0],
    [139.0, 37.0, 1.2, 0],
    [138.5, 36.4, 1.1, 0],
    [136.77, 36.15, 1.2, 1],
    [135.9, 34.17, 1.1, 0],
    [133.54, 35.37, 1.1, 0],
    [133.12, 33.77, 1.1, 0],
    [134.1, 33.86, 1.0, 0],
    [131.1, 32.88, 1.2, 0],
    [130.86, 31.93, 1.0, 0],
    [145.12, 44.08, 1.0, 1],
    [140.81, 42.83, 1.1, 1],
    [140.3, 40.65, 1.0, 0],
  ],
  world: [
    [86.9, 27.98, 2.6, 1],
    [82, 29.5, 2.2, 1],
    [77, 34, 2, 1],
    [90, 31, 1.8, 1],
    [7.9, 46.2, 1.4, 1],
    [11, 46.8, 1.2, 1],
    [-70, -32.6, 2, 1],
    [-71, -15, 1.9, 1],
    [-78, -1.5, 1.7, 1],
    [-72, -45, 1.4, 1],
    [-68, -22, 1.8, 0],
    [-106, 39.5, 1.7, 1],
    [-113, 48, 1.6, 1],
    [-118, 53, 1.7, 1],
    [-151, 63, 1.8, 1],
    [37.35, -3.07, 1.8, 1],
    [138.73, 36, 1.3, 1],
    [59, 60, 1.1, 0],
    [-5, 32, 1.3, 0],
    [43, 42.7, 1.4, 1],
    [170, -43.6, 1.3, 1],
    [38.5, 11, 1.3, 0],
    [98, 38, 1.5, 0],
    [88, 49, 1.5, 1],
    [148, -36.5, 0.9, 0],
    [137, -4, 1.3, 0],
  ],
};

export async function createMap(board, mapData, scene, { font = 'sans-serif', url = '' } = {}) {
  const geo = createProjection(board.id);
  const S = geo.scale;
  const sphere = geo.sphere;
  const G = await (await fetch(new URL(`../../data/geo-${board.id}.json${url}`, import.meta.url))).json();
  const root = new THREE.Group();
  scene.add(root);
  const T = { value: 0 };
  const U = { uTime: T, uSnowN: { value: 0 }, uSnowS: { value: 0 }, uAut: { value: 0 }, uAutS: { value: 0 } };
  const regionColor = Object.fromEntries(mapData.regions.map((r) => [r.id, col(r.color)]));
  const byGeo = {};
  mapData.areas.forEach((a) => {
    byGeo[a.geo] ||= a;
  });
  const inBoard = new Set(Object.values(board.towns).map((t) => t.area));

  // ---------- 陸 ----------
  const pos = [];
  const colr = [];
  const lat = [];
  const ranges = {};
  const push = (lon, la, h, c) => {
    const p = geo.pos(lon, la, h);
    pos.push(p.x, p.y, p.z);
    colr.push(c.r, c.g, c.b);
    lat.push(la);
  };
  const tint = (id, a) => {
    // 県・国の色：地方の色を少しずつずらす
    const k = (Math.sin(id * 12.9898) * 43758.5453) % 1;
    const base = a ? regionColor[a.region].clone() : col('#e9e2cf');
    const hsl = {};
    base.getHSL(hsl);
    base.setHSL(
      (hsl.h + k * 0.035 + 1) % 1,
      Math.min(1, hsl.s * (0.82 + Math.abs(k) * 0.28)),
      Math.min(0.86, hsl.l + k * 0.07),
    );
    if (a && board.regions && !inBoard.has(a.id)) base.lerp(col('#e4e0d4'), 0.75);
    return base;
  };
  for (const [id, polys] of Object.entries(G.areas)) {
    const a = byGeo[id];
    const c = tint(+id, a);
    const from = pos.length / 3;
    for (const poly of polys) {
      const { pts, tris } = triangulate(poly, sphere ? 4 : 0);
      for (const [x, y, z] of tris) for (const k of [x, y, z]) push(pts[k][0], pts[k][1], TOP * S, c);
    }
    if (a) ranges[a.id] = { from, to: pos.length / 3, base: c };
  }
  const areaEnd = pos.length / 3;
  for (const ring of G.around) {
    const { pts, tris } = triangulate([ring], 0);
    const c = col('#dfe6df');
    for (const t of tris) for (const k of t) push(pts[k][0], pts[k][1], 0.18, c);
  }
  const landGeo = new THREE.BufferGeometry();
  landGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  landGeo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  landGeo.setAttribute('aLat', new THREE.Float32BufferAttribute(lat, 1));
  if (sphere) {
    const n = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) {
      const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]);
      n[i] = pos[i] / l;
      n[i + 1] = pos[i + 1] / l;
      n[i + 2] = pos[i + 2] / l;
    }
    landGeo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  } else {
    const n = new Float32Array(pos.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 1;
    landGeo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  }
  const landMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  landMat.onBeforeCompile = (sh) => {
    // 季節：雪（北・南でぎゃく）・紅葉の色。となりの色むらを少し
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLat; varying float vLat; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLat = aLat; vW = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying float vLat; varying vec3 vW; uniform float uSnowN, uSnowS, uAut, uAutS;
      float h3(vec3 p){ return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float nz = n3(vW * ${sphere ? '0.9' : '0.35'}) * .65 + n3(vW * ${sphere ? '2.6' : '1.3'}) * .35;
      diffuseColor.rgb *= .93 + nz * .15;
      float north = ${sphere ? 'smoothstep(34., 50., vLat + (nz - .5) * 14.)' : 'smoothstep(34.6, 38.6, vLat + (nz - .5) * 2.6)'};
      float south = ${sphere ? 'smoothstep(34., 48., -vLat + (nz - .5) * 14.)' : '0.'};
      float polar = ${sphere ? 'smoothstep(62., 72., abs(vLat) + (nz - .5) * 10.)' : '0.'};
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, .94, .76), clamp(uAut * step(0., vLat) + uAutS * step(vLat, 0.), 0., 1.) * .7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.97, .985, 1.), clamp(max(polar * .85, max(uSnowN * north, uSnowS * south)) , 0., .9));`,
      );
  };
  const land = new THREE.Mesh(landGeo, landMat);
  land.receiveShadow = true;
  root.add(land);

  // 海岸のがけ（すな色→下は海の中）
  {
    const p = [];
    const c = [];
    const n = [];
    const a = col('#f3e2b3');
    const b = col('#d9b978');
    for (const line of G.coast) {
      for (let i = 0; i + 1 < line.length; i++) {
        const [x1, y1] = line[i];
        const [x2, y2] = line[i + 1];
        const seg = sphere ? Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 5)) : 1;
        for (let k = 0; k < seg; k++) {
          const L = (t) => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
          const A = L(k / seg);
          const B = L((k + 1) / seg);
          const t1 = geo.pos(A[0], A[1], TOP * S);
          const t2 = geo.pos(B[0], B[1], TOP * S);
          const d1 = geo.pos(A[0], A[1], -0.5);
          const d2 = geo.pos(B[0], B[1], -0.5);
          const nn = new THREE.Vector3().crossVectors(t2.clone().sub(t1), geo.up(A[0], A[1])).normalize();
          for (const [v, cc] of [
            [t1, a],
            [d1, b],
            [t2, a],
            [t2, a],
            [d1, b],
            [d2, b],
          ]) {
            p.push(v.x, v.y, v.z);
            c.push(cc.r, cc.g, cc.b);
            n.push(nn.x, nn.y, nn.z);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    root.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }
  // 線のリボン（境・海岸のあさい海・線路）
  function ribbon(lines, w, h, { seg = sphere ? 3 : 999 } = {}) {
    const p = [];
    const u = [];
    const idx = [];
    const nn = [];
    for (const line of lines) {
      const pts = [];
      for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [line[i], line[i + 1]];
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / seg));
        for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }
      pts.push(line.at(-1));
      const V = pts.map((q) => geo.pos(q[0], q[1], h));
      let s = 0;
      const b0 = p.length / 3;
      V.forEach((v, i) => {
        const d = (V[i + 1] || v)
          .clone()
          .sub(V[i - 1] || v)
          .normalize();
        const sd = new THREE.Vector3()
          .crossVectors(geo.up(pts[i][0], pts[i][1]), d)
          .normalize()
          .multiplyScalar(w / 2);
        if (i) s += v.distanceTo(V[i - 1]);
        p.push(v.x + sd.x, v.y + sd.y, v.z + sd.z, v.x - sd.x, v.y - sd.y, v.z - sd.z);
        u.push(0, s, 1, s);
        {
          const q = geo.up(pts[i][0], pts[i][1], new THREE.Vector3());
          nn.push(q.x, q.y, q.z, q.x, q.y, q.z);
        }
        if (i) {
          const k = b0 + i * 2;
          idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
        }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
    g.setIndex(idx);
    return g;
  }
  const flat = (o) =>
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });
  const add = (g, m, order = 0) => {
    const x = new THREE.Mesh(g, m);
    x.renderOrder = order;
    root.add(x);
    return x;
  };
  add(ribbon(G.border, 0.2 * S, TOP * S + 0.02), flat({ color: 0xffffff, opacity: 0.6 }), 1);
  add(ribbon(G.coast, 3.4 * S, 0.03), flat({ color: 0x8ff0e6, opacity: 0.4 }), -2);
  const foam = add(ribbon(G.coast, 1.7 * S, 0.05), flat({ color: 0xffffff, opacity: 0.5 }), -1);
  if (G.lakes.length) {
    // みずうみ
    const p = [];
    for (const r of G.lakes) {
      const { pts, tris } = triangulate([[...r, r[0]]], sphere ? 4 : 0);
      for (const t of tris) {
        for (const k of t) {
          const v = geo.pos(pts[k][0], pts[k][1], TOP * S + 0.03);
          p.push(v.x, v.y, v.z);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    add(g, new THREE.MeshBasicMaterial({ color: 0x4fb9ee, side: THREE.DoubleSide }), 0);
  }

  // ---------- 海 ----------
  const seaMat = new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uA: { value: col('#2f9fe8') },
      uB: { value: col('#5fd0f2') },
      uFog: { value: col('#bfe9fb') },
      uC: { value: new THREE.Vector3() },
      uFar: { value: 200 },
    },
    vertexShader:
      'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vP, vN, vV; uniform float uTime, uFar; uniform vec3 uA, uB, uFog, uC;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ float a = n(vP*.12 + uTime*.05), b = n(vP*.55 + vec3(uTime*.18, 0., uTime*.12)), c = n(vP*1.5 - uTime*.3);
        vec3 k = mix(uA, uB, a*.7 + b*.25); float line = smoothstep(.62,.66,b)*smoothstep(.74,.68,b); k += line*.10 + smoothstep(.86,.93,c)*.13;
        ${sphere ? 'float rim = pow(1. - max(0., dot(vN, vV)), 2.6); k = mix(k, vec3(.62,.88,1.), rim*.85);' : 'float d = distance(vP.xz, uC.xz); k = mix(k, uFog, smoothstep(uFar*.55, uFar*1.25, d));'}
        gl_FragColor = vec4(k,1.); #include <colorspace_fragment>
      }`,
  });
  seaMat.fragmentShader = seaMat.fragmentShader.replace(
    '#include <colorspace_fragment>',
    '\n#include <colorspace_fragment>\n',
  );
  const sea = new THREE.Mesh(
    sphere ? new THREE.SphereGeometry(geo.RAD, 96, 64) : new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2),
    seaMat,
  );
  sea.renderOrder = -5;
  root.add(sea);
  if (sphere) {
    // 大気の光と星
    const at = new THREE.Mesh(
      new THREE.SphereGeometry(geo.RAD * 1.13, 64, 48),
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader:
          'varying vec3 n; varying vec3 v; void main(){ n = normalize(normalMatrix*normal); vec4 m = modelViewMatrix*vec4(position,1.); v = normalize(-m.xyz); gl_Position = projectionMatrix*m; }',
        fragmentShader:
          'varying vec3 n; varying vec3 v; void main(){ float a = pow(max(0., dot(-n, v)), 3.2); gl_FragColor = vec4(vec3(.45,.8,1.)*a*1.5, a); }',
      }),
    );
    root.add(at);
    const sp = [];
    for (let i = 0; i < 900; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(420 + Math.random() * 160);
      sp.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    root.add(
      new THREE.Points(
        sg,
        new THREE.PointsMaterial({
          color: 0xffffff,
          size: 1.6,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0.85,
        }),
      ),
    );
  }

  // ---------- 線路・航路・空路 ----------
  const edgeLine = (e) => {
    const n = sphere ? Math.max(4, Math.ceil(e.km / 250 / (e.path.length - 1))) : 1;
    const out = [];
    e.path.forEach((k, j) => {
      if (!j) {
        out.push([board.nodes[k].lon, board.nodes[k].lat]);
        return;
      }
      const A = board.nodes[e.path[j - 1]];
      const B = board.nodes[k];
      for (let i = 1; i <= n; i++) {
        const q = pointBetween(A, B, i / n, sphere);
        out.push([q.lon, q.lat]);
      }
    });
    return out;
  };
  const onLand = (n) => n.kind === 'town' || n.type === 'rail';
  const H = { rail: TOP * S + 0.05, ship: 0.09, air: TOP * S + 0.09 };
  const canvas = (w, h, f) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    f(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const railTex = canvas(64, 64, (x) => {
    x.fillStyle = '#f7ead0';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#9b6b43';
    x.fillRect(6, 10, 52, 13);
    x.fillRect(6, 42, 52, 13);
    x.fillStyle = '#6c7a8c';
    x.fillRect(14, 0, 8, 64);
    x.fillRect(42, 0, 8, 64);
  });
  const dashTex = (c1) =>
    canvas(32, 64, (x) => {
      x.clearRect(0, 0, 32, 64);
      x.fillStyle = c1;
      x.beginPath();
      x.roundRect(9, 8, 14, 34, 7);
      x.fill();
    });
  const lineTex = {};
  const plans = [];
  const drawLines = (type, es) => {
    // 球の上では線の uv の継ぎ目が出ないよう、edge ごとに線を作る
    const lines = es.map(edgeLine).map((l) => {
      for (let i = 1; i < l.length; i++) {
        while (l[i][0] - l[i - 1][0] > 180) l[i][0] -= 360;
        while (l[i][0] - l[i - 1][0] < -180) l[i][0] += 360;
      }
      return l;
    });
    const g = ribbon(lines, (type === 'rail' ? 0.85 : 0.6) * S, H[type], { seg: 999 });
    const uv = g.attributes.uv;
    const k = (type === 'rail' ? 1.15 : 0.62) / S;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * k);
    const t = (lineTex[type] ||= type === 'rail' ? railTex : dashTex(type === 'ship' ? '#ffffff' : '#ffd54a'));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return add(
      g,
      type === 'rail'
        ? new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide })
        : flat({ map: t, opacity: type === 'ship' ? 0.8 : 0.95 }),
      type === 'rail' ? 1 : 2,
    );
  };
  for (const type of ['rail', 'ship', 'air']) {
    const es = board.edges.filter((e) => e.type === type && e.plan == null);
    if (es.length) drawLines(type, es);
  }
  for (const e of board.plans) {
    const m = drawLines(e.type, [e]);
    m.visible = !!e.open;
    plans.push(m);
  } // とちゅうで開通する線路は、はじめはかくす

  // ---------- マス ----------
  const KIND = {
    plus: ['#36b7ff', '＋'],
    minus: ['#ff6b6b', '−'],
    capsule: ['#ffb52e', 'カ'],
    quiz: ['#9b6bff', '？'],
    happen: ['#2ec98f', '！'],
    onsen: ['#ff7f50', 'ゆ'],
    airport: ['#2f5fd0', '空'],
  };
  const disc = new THREE.CylinderGeometry(1, 1.12, 0.34, 20, 1, true).translate(0, 0.17, 0);
  const top = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).translate(0, 0.345, 0);
  const m4 = new THREE.Matrix4();
  const nodeH = (n) => (n.kind === 'town' ? TOP * S : H[n.type]);
  const nodeFrame = board.nodes.map((n) => geo.frame(n.lon, n.lat, nodeH(n)));
  // ランドマークの場所：まちから東・北へはなしたところ（木と山もここをよける）
  const marks = (mapData.landmarks || [])
    .filter((l) => board.towns[l.town])
    .map((l) => {
      const n = board.nodes[board.towns[l.town].node];
      const f = nodeFrame[n.i];
      const q = geo.toLL(
        f.p
          .clone()
          .addScaledVector(f.east, l.off[0] * S)
          .addScaledVector(f.north, l.off[1] * S),
      );
      return {
        ...l,
        node: n.i,
        lon: q.lon,
        lat: q.lat,
        frame: geo.frame(q.lon, q.lat, l.on === 'sea' ? 0.05 : TOP * S),
      };
    });
  const markNear = (lon, la, d) => {
    if (!marks.length) return false;
    const p = geo.pos(lon, la, 0);
    return marks.some((m) => m.frame.p.distanceTo(p) < d * S + TOP * S);
  };
  const R0 = (board.far === 'near' ? 0.92 : 0.8) * S; // 長い道ではマスを少し小さく（重ならないように）
  for (const [k, [c, ch]] of Object.entries(KIND)) {
    const ns = board.nodes.filter((n) => n.kind === k);
    if (!ns.length) continue;
    const tex = canvas(128, 128, (x) => {
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(64, 64, 64, 0, 7);
      x.fill();
      x.fillStyle = c;
      x.beginPath();
      x.arc(64, 64, 54, 0, 7);
      x.fill();
      x.fillStyle = '#fff';
      x.strokeStyle = '#fff';
      if (k === 'plus' || k === 'minus') {
        x.beginPath();
        x.roundRect(28, 54, 72, 20, 8);
        if (k === 'plus') x.roundRect(54, 28, 20, 72, 8);
        x.fill();
      } else if (k === 'capsule') {
        x.lineWidth = 9;
        x.beginPath();
        x.arc(64, 64, 30, Math.PI, 0);
        x.fill();
        x.beginPath();
        x.arc(64, 64, 30, 0, 7);
        x.stroke();
      } else {
        x.font = `900 86px ${font}`;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(ch, 64, 70);
      }
    });
    const a = new THREE.InstancedMesh(
      disc,
      new THREE.MeshLambertMaterial({ color: col(c).multiplyScalar(0.82) }),
      ns.length,
    );
    const b = new THREE.InstancedMesh(top, new THREE.MeshBasicMaterial({ map: tex }), ns.length);
    ns.forEach((n, i) => {
      n.disc = [a, b, i];
      putDisc(n, n.plan == null || board.plans[n.plan].open ? 1 : 0);
    });
    a.receiveShadow = true;
    root.add(a, b);
  }
  function putDisc(n, k) {
    const f = nodeFrame[n.i];
    const [a, b, i] = n.disc;
    if (k) orientationMatrix(f.p, f.up, f.north.clone().negate(), R0 * k, m4);
    else m4.makeScale(0, 0, 0);
    a.setMatrixAt(i, m4);
    b.setMatrixAt(i, m4);
    a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
  }
  const planNodes = (k) => board.plans[k].path.slice(1, -1).map((i) => board.nodes[i]); // 新しい線路のマス
  const showLine = (k) => {
    plans[k].visible = true;
  };
  // まちの広場（白い台と地方の色の輪）
  const tn = board.nodes.filter((n) => n.kind === 'town');
  const plaza = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.35, 1.5, 0.3, 24, 1, true).translate(0, 0.15, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    tn.length,
  );
  const ringTex = canvas(128, 128, (x) => {
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(64, 64, 63, 0, 7);
    x.fill();
    x.lineWidth = 13;
    x.strokeStyle = '#fff';
    x.fillStyle = '#ff7a3d';
    x.beginPath();
    x.arc(64, 64, 50, 0, 7);
    x.fill();
    x.fillStyle = '#fff';
    x.beginPath();
    x.arc(64, 64, 34, 0, 7);
    x.fill();
  });
  const plazaTop = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2).translate(0, 0.305, 0),
    new THREE.MeshBasicMaterial({ map: ringTex }),
    tn.length,
  );
  tn.forEach((n, i) => {
    const f = nodeFrame[n.i];
    orientationMatrix(f.p, f.up, f.north.clone().negate(), S, m4);
    plaza.setMatrixAt(i, m4);
    plazaTop.setMatrixAt(i, m4);
    plazaTop.setColorAt(i, col('#ffffff'));
    n.ti = i;
  });
  plaza.receiveShadow = true;
  root.add(plaza, plazaTop);

  // ---------- まちの名札（1まいの絵にならべて、1回で描く） ----------
  const CW = 256;
  const CH = 84;
  const COLS = 8;
  const rows = Math.ceil(tn.length / COLS);
  const lab = canvas(CW * COLS, CH * rows, (x) => {
    tn.forEach((n, i) => {
      const t = board.towns[n.town];
      const X = (i % COLS) * CW;
      const Y = Math.floor(i / COLS) * CH;
      const name = plain(t.name);
      const ruby = !/^[ァ-ヶー・ぁ-ん.A-Za-z]+$/.test(name);
      x.textAlign = 'center';
      x.textBaseline = 'alphabetic';
      x.lineJoin = 'round';
      let fs = 42;
      x.font = `900 ${fs}px ${font}`;
      while (x.measureText(name).width > CW - 26 && fs > 18) {
        fs -= 2;
        x.font = `900 ${fs}px ${font}`;
      }
      const w = Math.max(x.measureText(name).width, 40) + 24;
      const y0 = ruby ? 4 : 14;
      x.fillStyle = 'rgba(20,33,58,.86)';
      x.beginPath();
      x.roundRect(X + (CW - w) / 2, Y + y0, w, ruby ? 76 : 60, 16);
      x.fill();
      x.fillStyle = '#fff';
      x.fillText(name, X + CW / 2, Y + 70 - (ruby ? 2 : 12) - (42 - fs) / 3);
      if (ruby) {
        x.fillStyle = '#ffe27a';
        let r = 19;
        x.font = `800 ${r}px ${font}`;
        while (x.measureText(t.kana).width > w - 8 && r > 11) {
          r--;
          x.font = `800 ${r}px ${font}`;
        }
        x.fillText(t.kana, X + CW / 2, Y + 25);
      }
    });
  });
  lab.anisotropy = 4;
  lab.generateMipmaps = true;
  const lg = new THREE.InstancedBufferGeometry();
  const pl = new THREE.PlaneGeometry(1, 1);
  lg.index = pl.index;
  lg.setAttribute('position', pl.attributes.position);
  lg.setAttribute('uv', pl.attributes.uv);
  lg.instanceCount = tn.length;
  const iP = new Float32Array(tn.length * 3);
  const iU = new Float32Array(tn.length * 2);
  const iN = new Float32Array(tn.length * 3);
  const iH = new Float32Array(tn.length).fill(1);
  tn.forEach((n, i) => {
    const f = nodeFrame[n.i];
    f.p.toArray(iP, i * 3);
    f.up.toArray(iN, i * 3);
    iU[i * 2] = (i % COLS) / COLS;
    iU[i * 2 + 1] = 1 - (Math.floor(i / COLS) + 1) / rows;
  });
  lg.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 3));
  lg.setAttribute('iU', new THREE.InstancedBufferAttribute(iU, 2));
  lg.setAttribute('iN', new THREE.InstancedBufferAttribute(iN, 3));
  const aH = new THREE.InstancedBufferAttribute(iH, 1);
  lg.setAttribute('iH', aH);
  const labels = new THREE.Mesh(
    lg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uT: { value: lab },
        uS: { value: S },
        uK: { value: new THREE.Vector2(1 / COLS, 1 / rows) },
        uZ: { value: 1 },
        uAsp: { value: CW / CH },
      },
      vertexShader: `attribute vec3 iP, iN; attribute vec2 iU; attribute float iH; uniform vec2 uK; uniform float uS, uZ, uAsp; varying vec2 vU; varying float vA;
      void main(){ vU = iU + uv * uK; vec3 c = iP; vec4 v = viewMatrix * vec4(c, 1.); vec3 up = normalize((viewMatrix * vec4(iN, 0.)).xyz);
        float face = dot(normalize(cameraPosition - c), iN); vA = iH * smoothstep(${sphere ? '.12, .3' : '-1., -.9'}, face);
        float d = -v.z, s = clamp(d * .026, .82 * uS, 6.) * uZ * iH; v.xyz += up * uS * -1.5; v.xy += position.xy * vec2(uAsp, 1.) * s * vec2(1.) - vec2(0., s * .55); gl_Position = projectionMatrix * v; }`,
      fragmentShader:
        'uniform sampler2D uT; varying vec2 vU; varying float vA; void main(){ vec4 c = texture2D(uT, vU); if (c.a * vA < .02) discard; gl_FragColor = vec4(c.rgb, c.a * vA);\n#include <colorspace_fragment>\n}',
    }),
  );
  labels.frustumCulled = false;
  labels.renderOrder = 20;
  root.add(labels);

  // ---------- 山・木 ----------
  const near = (lon, la, d) =>
    board.nodes.some((n) => {
      const k = Math.cos(la * 0.01745);
      return Math.hypot((n.lon - lon) * k, n.lat - la) < d;
    });
  const mt = MOUNTAINS[board.id].filter((m) => !markNear(m[0], m[1], 2.1 + m[2]));
  const cone = new THREE.ConeGeometry(1.25, 1.5, 7, 3).translate(0, 0.72, 0);
  const snowCone = new THREE.ConeGeometry(0.56, 0.68, 7).translate(0, 1.15, 0);
  {
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0.05 && y < 1.4) {
        p.setX(i, p.getX(i) * (0.86 + ((i * 37) % 10) / 40));
        p.setZ(i, p.getZ(i) * (0.86 + ((i * 53) % 10) / 40));
      }
    }
    cone.computeVertexNormals();
  }
  const mA = new THREE.InstancedMesh(
    cone,
    new THREE.MeshLambertMaterial({ color: 0x8fae7b, flatShading: true }),
    mt.length,
  );
  const mB = new THREE.InstancedMesh(
    snowCone,
    new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
    mt.filter((m) => m[3]).length,
  );
  let sb = 0;
  mt.forEach(([lon, la, s, snow], i) => {
    const f = geo.frame(lon, la, TOP * S - 0.02);
    const z = near(lon, la, sphere ? 2 : 0.18) ? 0.55 : 1;
    orientationMatrix(f.p, f.up, f.north, s * S * 1.25 * z, m4);
    mA.setMatrixAt(i, m4);
    mA.setColorAt(i, col(s > 2.3 && !sphere ? '#7f93c9' : snow ? '#8aa0b8' : '#86b06f'));
    if (snow) mB.setMatrixAt(sb++, m4);
  });
  mA.castShadow = mB.castShadow = true;
  mA.receiveShadow = true;
  root.add(mA, mB);
  // 木：陸の上にばらまく（駅・線路の近くはさける）
  const spots = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const edgeNear = (lon, la, d) =>
    board.edges.some((e) => {
      if (e.type !== 'rail') return false;
      const A = board.nodes[e.a];
      const B = board.nodes[e.b];
      const vx = B.lon - A.lon;
      const vy = B.lat - A.lat;
      const t = Math.max(0, Math.min(1, ((lon - A.lon) * vx + (la - A.lat) * vy) / (vx * vx + vy * vy || 1)));
      return Math.hypot(lon - A.lon - vx * t, la - A.lat - vy * t) < d;
    });
  const big = Object.entries(G.areas)
    .filter(([id]) => !(sphere && (+id === 10 || +id === 304)))
    .flatMap(([, ps]) => ps)
    .map((p) => {
      const xs = p[0].map((q) => q[0]);
      const ys = p[0].map((q) => q[1]);
      return { p, b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    });
  for (const { p, b } of big) {
    const area = (b[2] - b[0]) * (b[3] - b[1]);
    const n = Math.min(sphere ? 40 : 34, Math.round(area * (sphere ? 0.07 : 14)));
    for (let i = 0; i < n; i++) {
      const x = b[0] + rnd() * (b[2] - b[0]);
      const y = b[1] + rnd() * (b[3] - b[1]);
      if (
        isInsideRing(x, y, p[0]) &&
        !markNear(x, y, 1.75) &&
        !near(x, y, sphere ? 2.6 : 0.24) &&
        !edgeNear(x, y, sphere ? 1.2 : 0.09) &&
        !(sphere && Math.abs(y) > 66) &&
        !mt.some((m) => Math.hypot(m[0] - x, m[1] - y) < (sphere ? 3 : 0.22))
      ) {
        spots.push([x, y]);
      }
    }
  }
  const crown = new THREE.IcosahedronGeometry(0.42, 0).translate(0, 0.72, 0);
  const trunk = new THREE.CylinderGeometry(0.08, 0.11, 0.42, 5).translate(0, 0.2, 0);
  const pine = new THREE.ConeGeometry(0.42, 1.05, 6).translate(0, 0.85, 0);
  const isPine = ([, y]) => (sphere ? Math.abs(y) > 46 : y > 40.5) || rnd() < 0.22;
  const P = [];
  const Q = [];
  spots.forEach((s) => (isPine(s) ? P : Q).push(s));
  const trees = [
    [crown, Q],
    [pine, P],
  ].map(([g, l]) => {
    const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ flatShading: true }), Math.max(1, l.length));
    l.forEach(([x, y], i) => {
      const f = geo.frame(x, y, TOP * S);
      const a = rnd() * 6.3;
      orientationMatrix(
        f.p,
        f.up,
        f.north.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.east, Math.sin(a)),
        S * (0.75 + rnd() * 0.65),
        m4,
      );
      m.setMatrixAt(i, m4);
      m.setColorAt(i, col('#59b35a'));
    });
    m.count = l.length;
    m.castShadow = true;
    root.add(m);
    return { m, l };
  });
  const tr = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: 0x9b6b43 }), spots.length);
  [...Q, ...P].forEach(([x, y], i) => {
    const f = geo.frame(x, y, TOP * S);
    orientationMatrix(f.p, f.up, f.north, S, m4);
    tr.setMatrixAt(i, m4);
  });
  root.add(tr);

  // ---------- 季節 ----------
  // month 1〜12。北半球が冬のとき、南半球は夏（世界のマップで見てわかる）
  const PAL = [
    ['#ffb3cf', '#ff9fc2', '#8fd069'],
    ['#4fb155', '#62c45f', '#3f9d50'],
    ['#ff9a3d', '#f2643d', '#ffc83d'],
    ['#dfeef6', '#f4fbff', '#b9d3c4'],
  ]; // 春桜・夏緑・秋紅葉・冬雪
  const SEA = [
    ['#38a6ea', '#74d6f0'],
    ['#1f93ea', '#54d2f5'],
    ['#2f8fd6', '#62bfe2'],
    ['#2a7fc4', '#7cc3e2'],
  ];
  const seaT = [col(SEA[1][0]), col(SEA[1][1])]; // 春やさしい・夏あかるい・秋ふかい・冬さむい
  function season(month, now = false) {
    const k = month >= 3 && month <= 5 ? 0 : month >= 6 && month <= 8 ? 1 : month >= 9 && month <= 11 ? 2 : 3;
    tgt = {
      n: month === 12 || month <= 2 ? 1 : month === 3 ? 0.35 : 0,
      s: month >= 6 && month <= 8 ? 1 : 0,
      a: k === 2 ? 1 : 0,
      as: k === 0 && sphere ? 1 : 0,
    };
    if (!sphere) {
      seaT[0].set(SEA[k][0]);
      seaT[1].set(SEA[k][1]);
      if (now) {
        seaMat.uniforms.uA.value.copy(seaT[0]);
        seaMat.uniforms.uB.value.copy(seaT[1]);
      }
    }
    for (const { m, l } of trees) {
      const pineT = m === trees[1].m;
      l.forEach(([, y], i) => {
        const kk = sphere && y < 0 ? (k + 2) % 4 : k;
        const warm = sphere ? Math.abs(y) < 28 : y < 33.5;
        const pal = warm
          ? PAL[1]
          : pineT
            ? kk === 3
              ? PAL[3]
              : ['#3f9d62', '#4aa86a', '#38905a']
            : month === 3 || month === 4 || kk !== 0 || sphere
              ? PAL[kk]
              : PAL[1];
        m.setColorAt(i, col(pal[i % 3]));
      });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (now) {
      U.uSnowN.value = tgt.n;
      U.uSnowS.value = tgt.s;
      U.uAut.value = tgt.a;
      U.uAutS.value = tgt.as;
    }
  }
  let tgt = { n: 0, s: 0, a: 0, as: 0 };

  // ---------- 陣地の色：県・国を、お店をいちばん持っている人の色にそめる ----------
  const fades = [];
  function paint(areaId, color, k = 0.62, now = false) {
    const r = ranges[areaId];
    if (!r) return;
    const c = color ? r.base.clone().lerp(col(color), k) : r.base.clone();
    const a = landGeo.attributes.color;
    const from = new THREE.Color(a.getX(r.from), a.getY(r.from), a.getZ(r.from));
    if (now) {
      for (let i = r.from; i < r.to; i++) a.setXYZ(i, c.r, c.g, c.b);
      a.needsUpdate = true;
      return;
    }
    fades.push({ r, from, c, t: 0 });
  }
  function update(dt, camP, dist) {
    T.value += dt;
    const e = 1 - Math.exp(-dt * 1.2);
    U.uSnowN.value += (tgt.n - U.uSnowN.value) * e;
    U.uSnowS.value += (tgt.s - U.uSnowS.value) * e;
    U.uAut.value += (tgt.a - U.uAut.value) * e;
    U.uAutS.value += (tgt.as - U.uAutS.value) * e;
    if (!sphere) {
      seaMat.uniforms.uA.value.lerp(seaT[0], e);
      seaMat.uniforms.uB.value.lerp(seaT[1], e);
    }
    foam.material.opacity = 0.38 + Math.sin(T.value * 1.4) * 0.14;
    seaMat.uniforms.uC.value.copy(camP);
    seaMat.uniforms.uFar.value = Math.max(190, dist * 2.2);
    if (fades.length) {
      const a = landGeo.attributes.color;
      for (const f of fades) {
        f.t = Math.min(1, f.t + dt / 0.8);
        const c = f.from.clone().lerp(f.c, f.t);
        for (let i = f.r.from; i < f.r.to; i++) a.setXYZ(i, c.r, c.g, c.b);
      }
      a.needsUpdate = true;
      for (let i = fades.length - 1; i >= 0; i--) if (fades[i].t >= 1) fades.splice(i, 1);
    }
  }
  const labelSize = (z) => {
    labels.material.uniforms.uZ.value = z;
  };
  const showLabel = (town, v) => {
    const n = board.nodes[board.towns[town].node];
    iH[n.ti] = v;
    aH.needsUpdate = true;
  };
  const focusLabels = (nodes) => {
    const on = nodes && new Set(nodes);
    tn.forEach((n) => {
      iH[n.ti] = !on || on.has(n.i) ? 1 : 0;
    });
    aH.needsUpdate = true;
  }; // えらべるまちの名前だけにする（なし＝ぜんぶ）
  return {
    geo,
    root,
    marks,
    focusLabels,
    showLine,
    planNodes,
    putDisc,
    nodeFrame,
    nodeH,
    TOP: TOP * S,
    season,
    paint,
    update,
    labelSize,
    showLabel,
    labels,
    G,
    ranges,
    H,
    onLand,
    plazaTop,
    tn,
    areaEnd,
  };
}
