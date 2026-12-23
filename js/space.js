// うちゅうコートの景色。星空、地球、輪のある星、流れ星、月の地面、遠くの山と基地
//
// 画像の素材は使わず、すべてキャンバスに描く。初めてうちゅうコートを選んだときに作る。
// 増える描画は5回（地球、大気の光、星、星の輪、流れ星）。ふだんの木は隠す（js/scene.js の trees.setSpace()）。
// 動きは各メッシュの onBeforeRender で進めるので、毎フレーム呼ぶ関数はない。
// コートの色と物理は js/stages.js の COURTS.space、光は WEATHERS.space、数値は CONFIG.space にある。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { TAU, clamp01, ease } from './util.js';

// 種を決めた乱数。毎回同じ絵になる
function rng(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
// なめらかなむら（0〜1）を返す関数を作る。w×h の格子に置いた乱数を補間する。左右と上下の端はつながる
function noise2(w, h, seed) {
  const r = rng(seed);
  const g = Float32Array.from({ length: w * h }, r);
  const at = (x, y) => g[(((y % h) + h) % h) * w + (((x % w) + w) % w)];
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = ease(x - x0);
    const fy = ease(y - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return a + (b - a) * fy;
  };
}
// キャンバスに描いた絵をテクスチャにする。draw は w×h の座標で描く。
// 最後の引数 [横, 縦] は画素数の倍率（CONFIG.texSize）
function canvas(w, h, draw, [sx, sy] = [1, 1]) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * sx);
  cv.height = Math.round(h * sy);
  const g = cv.getContext('2d');
  g.scale(cv.width / w, cv.height / h);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 星空。空のドーム（上半分の球）に貼るので、絵の上の端が真上、下の端が地平線になる。n は星の数
function skyTexture(n) {
  return canvas(4096, 1024, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#02030a');
    bg.addColorStop(0.7, '#070a1c');
    bg.addColorStop(1, '#141a3c');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const r = rng(42);
    // 星雲。左右の端がつながるように、絵1枚分ずつずらした位置にも描く
    for (const [u, v, rad, c] of [
      [0.47, 0.55, 260, '120,80,200'],
      [0.56, 0.42, 200, '60,120,220'],
      [0.18, 0.5, 240, '200,90,170'],
      [0.82, 0.6, 220, '80,90,210'],
    ]) {
      for (const dx of [-w, 0, w]) {
        const gr = g.createRadialGradient(u * w + dx, v * h, 0, u * w + dx, v * h, rad);
        gr.addColorStop(0, `rgba(${c},0.32)`);
        gr.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = gr;
        g.fillRect(u * w + dx - rad, v * h - rad, rad * 2, rad * 2);
      }
    }
    // 天の川。波打つ帯の中に細かい星を散らす
    for (let i = 0; i < 5000; i++) {
      const u = r();
      const band = Math.sin(u * TAU * 1 + 0.6) * 0.22 + 0.5;
      const v = band + (r() + r() + r() - 1.5) * 0.09;
      if (v < 0.02 || v > 0.98) continue;
      g.fillStyle = `rgba(220,225,255,${0.12 + r() * 0.3})`;
      g.fillRect(u * w, v * h, 1.4, 1.4);
    }
    // 星。絵は真上に近いほど横に縮んで貼られるので、球の上で同じ密度になるように地平線の近くを多くする
    const tint = ['255,255,255', '255,240,210', '200,220,255', '255,210,200'];
    for (let i = 0; i < n; i++) {
      const u = r();
      const lat = Math.asin(r());
      const v = 1 - lat / (Math.PI / 2);
      const x = u * w;
      const y = v * h;
      const big = r() < 0.06;
      const a = 0.45 + r() * 0.55;
      const c = tint[Math.floor(r() * tint.length)];
      const s = big ? 2.6 + r() * 1.8 : 1 + r() * 1.3;
      g.fillStyle = `rgba(${c},${a})`;
      g.beginPath();
      g.arc(x, y, s / 2, 0, TAU);
      g.fill();
      if (big) {
        // 明るい星には十字の光を足す
        g.strokeStyle = `rgba(${c},${a * 0.55})`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x - s * 3, y);
        g.lineTo(x + s * 3, y);
        g.moveTo(x, y - s * 3);
        g.lineTo(x, y + s * 3);
        g.stroke();
      }
    }
  });
}

// 地球。海、大陸、氷、雲を1画素ずつ塗る。左右の端はつながる
function earthTexture() {
  return canvas(512, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    const d = img.data;
    const land = [noise2(6, 3, 7), noise2(12, 6, 11), noise2(24, 12, 13)];
    const cloud = [noise2(8, 4, 21), noise2(20, 10, 23), noise2(40, 20, 29)];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const v = y / h;
        const lat = Math.abs(v - 0.5) * 2;
        const L = land[0](u * 6, v * 3) * 0.55 + land[1](u * 12, v * 6) * 0.3 + land[2](u * 24, v * 12) * 0.15;
        const C = cloud[0](u * 8, v * 4) * 0.5 + cloud[1](u * 20, v * 10) * 0.32 + cloud[2](u * 40, v * 20) * 0.18;
        let c;
        if (lat > 0.86) {
          // 氷
          c = [240, 246, 255];
        } else if (L > 0.56) {
          // 大陸（砂漠と森）
          c = L > 0.66 ? [176, 150, 98] : [86, 168, 82];
        } else {
          // 海。浅い所は明るく、深い所は暗い
          const k = Math.min(1, (0.56 - L) * 4);
          c = [40 - 22 * k, 130 - 50 * k, 220 - 40 * k];
        }
        const cl = clamp01((C - 0.55) * 4) * 0.85; // 雲の濃さ
        const i = (y * w + x) * 4;
        d[i] = c[0] + (255 - c[0]) * cl;
        d[i + 1] = c[1] + (255 - c[1]) * cl;
        d[i + 2] = c[2] + (255 - c[2]) * cl;
        d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}
// 輪のある星の、むらさき・ピンク・オレンジの縞
function planetTexture() {
  return canvas(256, 128, (g, w, h) => {
    const n = noise2(8, 4, 31);
    const cols = ['#8f6bd8', '#b47ad6', '#e08fb0', '#f2b07a', '#c98bd8', '#7f62c9'];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x += 2) {
        const k = (y / h) * 7 + n((x / w) * 8, (y / h) * 4) * 1.4;
        g.fillStyle = cols[Math.floor(k) % cols.length];
        g.fillRect(x, y, 2, 1);
      }
    }
  });
}
// 星の輪。RingGeometry の UV は四角い板と同じなので、絵の中心からの距離で縞を描く。
// inner は、輪の外径を1としたときの内径
function ringTexture(inner) {
  return canvas(256, 256, (g, w) => {
    const c = w / 2;
    const R = w / 2;
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      const r0 = R * (inner + (1 - inner) * t);
      const a = 0.35 + 0.5 * Math.abs(Math.sin(t * 17)) * (t > 0.55 && t < 0.62 ? 0.15 : 1);
      g.strokeStyle = `rgba(${230 - t * 40},${200 - t * 30},${160 + t * 40},${a})`;
      g.lineWidth = (R * (1 - inner)) / 44 + 0.6;
      g.beginPath();
      g.arc(c, c, r0, 0, TAU);
      g.stroke();
    }
  });
}
// 地球をとりまく大気の光
function glowTexture(rgb) {
  return canvas(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2);
    gr.addColorStop(0, `rgba(${rgb},0.75)`);
    gr.addColorStop(0.35, `rgba(${rgb},0.3)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });
}
// 流れ星。右の端が明るい頭で、左へ尾が薄れていく
function streakTexture() {
  return canvas(256, 16, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(160,200,255,0)');
    gr.addColorStop(0.85, 'rgba(210,230,255,0.7)');
    gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w - 6, h / 2 - 4);
    g.arc(w - 6, h / 2, 4, -Math.PI / 2, Math.PI / 2);
    g.lineTo(0, h / 2);
    g.fill();
  });
}

// 月の地面。灰色のむらの上に、クレーターを n 個描く。
// 左上から光が当たって見えるように、右下のふちを明るく、左上のふちを暗くする
function moonGround(n) {
  return canvas(512, 512, (g, w) => {
    const img = g.createImageData(w, w);
    const d = img.data;
    const nz = noise2(32, 32, 5);
    const r = rng(77);
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        const v = 150 + (nz(x / 16, y / 16) - 0.5) * 46 + (r() - 0.5) * 26;
        const i = (y * w + x) * 4;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v + 4;
        d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < n; k++) {
      const x = r() * w;
      const y = r() * w;
      const rad = 5 + Math.pow(r(), 2.2) * 60;
      // 絵の端をまたぐクレーターは反対側にも描き、並べたときにつながるようにする
      for (const [dx, dy] of [
        [0, 0],
        [w, 0],
        [-w, 0],
        [0, w],
        [0, -w],
        [w, w],
        [-w, -w],
        [w, -w],
        [-w, w],
      ]) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx < -rad * 1.3 || cx > w + rad * 1.3 || cy < -rad * 1.3 || cy > w + rad * 1.3) continue;
        const ins = g.createRadialGradient(cx - rad * 0.25, cy - rad * 0.25, rad * 0.1, cx, cy, rad);
        ins.addColorStop(0, 'rgba(60,60,70,0.42)');
        ins.addColorStop(0.75, 'rgba(70,70,80,0.3)');
        ins.addColorStop(1, 'rgba(70,70,80,0)');
        g.fillStyle = ins;
        g.beginPath();
        g.arc(cx, cy, rad, 0, TAU);
        g.fill();
        g.lineWidth = Math.max(1.5, rad * 0.16);
        g.strokeStyle = 'rgba(235,235,245,0.45)';
        g.beginPath();
        g.arc(cx, cy, rad, -0.2 * Math.PI, 0.8 * Math.PI);
        g.stroke();
        g.strokeStyle = 'rgba(50,50,60,0.35)';
        g.beginPath();
        g.arc(cx, cy, rad, 0.8 * Math.PI, 1.8 * Math.PI);
        g.stroke();
      }
    }
  });
}

// 遠くの景色の筒に貼る、月の山と基地の絵。上のほうは透明で、星空が見える。
// 筒の大きさと u の向きは js/scene.js の scenery() と同じ（半径 105m、高さ 26m、u=0.5 が CPU のうしろ）
function moonRingTex() {
  return canvas(
    4096,
    512,
    (g, w, h) => {
      const H = 26;
      const Y0 = -1;
      const PX = h / H;
      const base = h + Y0 * PX;
      const X = (u) => u * w;
      const Y = (m) => base - m * PX;
      const ridge = (u, f) => f.reduce((y, [k, a, ph]) => y + a * Math.abs(Math.sin(Math.PI * k * u + ph)), 0);
      const fill = (color, hAt) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, h);
        for (let x = 0; x <= w; x += 4) g.lineTo(x, Y(hAt(x / w)));
        g.lineTo(w, h);
        g.closePath();
        g.fill();
      };
      g.clearRect(0, 0, w, h);
      // 遠くの山
      fill(
        '#4a4d5e',
        (u) =>
          4 +
          ridge(u, [
            [4, 5, 0.3],
            [10, 2.5, 1.1],
            [23, 1.2, 2.0],
            [51, 0.5, 0.4],
          ]),
      );
      // 近くの丘
      fill(
        '#6b6e7e',
        (u) =>
          1.6 +
          ridge(u, [
            [6, 1.8, 2.2],
            [15, 0.9, 0.5],
            [37, 0.4, 1.7],
          ]),
      );
      // ドームの基地（u は 0.40〜0.46）。白い半円に影と窓を付け、通路でつなぐ
      const dome = (u, r) => {
        const x = X(u);
        g.fillStyle = '#dfe4ef';
        g.beginPath();
        g.arc(x, Y(0.6), r * PX, Math.PI, 0);
        g.fill();
        g.fillStyle = 'rgba(70,80,110,0.35)';
        g.beginPath();
        g.arc(x, Y(0.6), r * PX, -0.5 * Math.PI, 0);
        g.lineTo(x, Y(0.6));
        g.fill();
        g.fillStyle = '#ffd86a';
        for (let i = -1; i <= 1; i++) {
          g.fillRect(x + i * r * 0.45 * PX - 0.25 * PX, Y(0.6 + r * 0.35), 0.5 * PX, 0.4 * PX);
        }
      };
      g.fillStyle = '#b9bfcf';
      g.fillRect(X(0.405), Y(1.4), X(0.455) - X(0.405), 0.7 * PX);
      dome(0.405, 3.2);
      dome(0.43, 4.6);
      dome(0.455, 2.6);
      // ロケットと発射台（u は 0.585）
      const rx = X(0.585);
      const rw = 1.6 * PX;
      g.strokeStyle = '#8c93a8';
      g.lineWidth = 0.25 * PX;
      for (let i = 0; i <= 8; i++) {
        g.beginPath();
        g.moveTo(rx + 2.2 * PX, Y(i * 2));
        g.lineTo(rx + 3.6 * PX, Y(i * 2 + 2));
        g.moveTo(rx + 3.6 * PX, Y(i * 2));
        g.lineTo(rx + 2.2 * PX, Y(i * 2 + 2));
        g.stroke();
      }
      g.fillStyle = '#8c93a8';
      g.fillRect(rx + 2.1 * PX, Y(17), 0.3 * PX, 17 * PX);
      g.fillRect(rx + 3.5 * PX, Y(17), 0.3 * PX, 17 * PX);
      g.fillStyle = '#f4f6fb';
      g.fillRect(rx - rw / 2, Y(14), rw, 13.4 * PX);
      g.fillStyle = '#ff5a5f';
      g.beginPath();
      g.moveTo(rx - rw / 2, Y(14));
      g.quadraticCurveTo(rx, Y(19), rx + rw / 2, Y(14));
      g.closePath();
      g.fill();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(rx + (s * rw) / 2, Y(4));
        g.lineTo(rx + s * (rw / 2 + 1.3 * PX), Y(0.6));
        g.lineTo(rx + (s * rw) / 2, Y(0.6));
        g.closePath();
        g.fill();
      }
      g.fillStyle = '#3fa9ff';
      g.beginPath();
      g.arc(rx, Y(10.5), 0.5 * PX, 0, TAU);
      g.fill();
      // アンテナ（u は 0.31）
      const ax = X(0.31);
      g.strokeStyle = '#9aa1b5';
      g.lineWidth = 0.35 * PX;
      g.beginPath();
      g.moveTo(ax, Y(0.6));
      g.lineTo(ax, Y(5));
      g.stroke();
      g.fillStyle = '#dfe4ef';
      g.beginPath();
      g.ellipse(ax, Y(6), 2.6 * PX, 1.2 * PX, -0.5, 0, Math.PI);
      g.fill();
      g.fillStyle = '#ff5a5f';
      g.beginPath();
      g.arc(ax - 0.6 * PX, Y(7.4), 0.35 * PX, 0, TAU);
      g.fill();
      // 下の端の、地面につながる帯
      g.fillStyle = '#7d808f';
      g.fillRect(0, Y(0.7), w, h - Y(0.7));
    },
    CONFIG.texSize.scenery,
  );
}

// world は createWorld()（js/scene.js）の返り値。地面と遠くの景色の絵を貼りかえ、木を隠す
export function createSpace({ scene, world }) {
  const S = CONFIG.space;
  const gm = world.ground.material;
  const ground0 = { map: gm.map, normalMap: gm.normalMap, roughnessMap: gm.roughnessMap, color: gm.color.getHex() };
  const ring0 = world.ring.material.map;
  let parts = null;
  let on = false;
  let sky = null;

  // 方角 az と高さ el（度）を、長さ1のベクトルにする。az は CPU のうしろが 0、左がマイナス
  const dir = (az, el) => {
    const a = THREE.MathUtils.degToRad(az);
    const e = THREE.MathUtils.degToRad(el);
    return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  };

  function build() {
    const group = new THREE.Group();
    group.visible = false;
    // 地球。シーンの太陽で照らし、emissive で影の側も少し見せる。halo は大気の光
    const E = S.earth;
    const eTex = earthTexture();
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(E.r, 48, 24),
      new THREE.MeshLambertMaterial({ map: eTex, emissive: 0x6c7890, emissiveMap: eTex, fog: false }),
    );
    earth.position.copy(dir(E.az, E.el).multiplyScalar(E.dist));
    earth.rotation.z = 0.4;
    earth.onBeforeRender = () => {
      earth.rotation.y = (performance.now() / 1000) * E.spin;
    };
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture('110,180,255'),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    halo.position.copy(earth.position);
    halo.scale.setScalar(E.r * 2.9);
    // 輪のある星
    const Pn = S.planet;
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(Pn.r, 32, 16),
      new THREE.MeshLambertMaterial({ map: planetTexture(), emissive: 0x504060, fog: false }),
    );
    planet.position.copy(dir(Pn.az, Pn.el).multiplyScalar(Pn.dist));
    const inner = 1.35 / 2.3;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Pn.r * 1.35, Pn.r * 2.3, 64),
      new THREE.MeshBasicMaterial({
        map: ringTexture(inner),
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      }),
    );
    ring.position.copy(planet.position);
    ring.lookAt(0, 0, 0);
    ring.rotateX(Math.PI / 2 - Pn.tilt);
    ring.rotateY(0.35);
    // 流れ星。CONFIG.space.meteor の秒数をあけて、空を斜めに走る
    const met = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: streakTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        opacity: 0,
      }),
    );
    met.frustumCulled = false;
    const mv = new THREE.Vector3();
    const mx = new THREE.Vector3();
    const my = new THREE.Vector3();
    const mz = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    // 流れ始めてからの秒。マイナスの間は、次を待っている
    let mt = -2;
    let mLife = 1;
    let last = 0;
    met.onBeforeRender = () => {
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, now - (last || now));
      last = now;
      mt += dt;
      if (mt < 0) {
        met.material.opacity = 0;
        return;
      }
      if (mt - dt < 0) {
        // 流れ始めに、場所、向き、長さを決める。ta と te は、その場所から見た横と上の向き
        const az = -60 + Math.random() * 120;
        const el = 22 + Math.random() * 22;
        const d = dir(az, el);
        const down = 0.4 + Math.random() * 0.4;
        const side = Math.random() < 0.5 ? -1 : 1;
        met.position.copy(d).multiplyScalar(158);
        const a = THREE.MathUtils.degToRad(az);
        const e = THREE.MathUtils.degToRad(el);
        const ta = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const te = new THREE.Vector3(-Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e));
        mv.copy(ta)
          .multiplyScalar(side * Math.cos(down))
          .addScaledVector(te, -Math.sin(down))
          .normalize();
        mx.copy(mv);
        mz.copy(d).negate();
        my.crossVectors(mz, mx).normalize();
        mz.crossVectors(mx, my);
        basis.makeBasis(mx, my, mz);
        met.quaternion.setFromRotationMatrix(basis);
        met.scale.set(16 + Math.random() * 10, 0.7, 1);
        mLife = 0.7 + Math.random() * 0.5;
      }
      met.position.addScaledVector(mv, dt * 60);
      const k = mt / mLife;
      met.material.opacity = k < 0.2 ? k / 0.2 : Math.max(0, 1 - (k - 0.2) / 0.8);
      if (mt > mLife) mt = -(S.meteor[0] + Math.random() * (S.meteor[1] - S.meteor[0]));
    };
    group.add(earth, halo, planet, ring, met);
    scene.add(group);
    const gTex = moonGround(S.crater);
    gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping;
    // 地面の UV は 2.5m で画像1枚になっている（js/scene.js の uvMeters()）
    gTex.repeat.setScalar(2.5 / S.tile);
    const rTex = moonRingTex();
    rTex.wrapS = THREE.RepeatWrapping;
    parts = { group, ground: gTex, ring: rTex };
  }

  function apply() {
    const b = on && parts;
    if (parts) parts.group.visible = !!b;
    world.trees?.setSpace?.(!!b);
    world.ring.material.map = b ? parts.ring : ring0;
    const want = b ? { map: parts.ground, normalMap: null, roughnessMap: null } : ground0;
    for (const k of ['map', 'normalMap', 'roughnessMap']) {
      if (gm[k] !== want[k]) {
        gm[k] = want[k];
        gm.needsUpdate = true;
      }
    }
    gm.color.setHex(b ? S.ground : ground0.color);
  }

  return {
    // 月の景色を出す（true）、元にもどす（false）
    async set(v) {
      on = !!v;
      if (on && !parts) build();
      apply();
    },
    // 星空の絵。js/stages.js が WEATHERS.space の空に使う。初めて呼ばれたときに描く
    skyTex() {
      return (sky ||= skyTexture(S.stars));
    },
    get on() {
      return on;
    },
  };
}
