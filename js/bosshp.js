// ⑤ ボス HP バトル（タワーの ちゅうボス：3かい きょだいロボマル・8かい ぼうそうレックス。js/stages.js の TOWER の hp）
// ・点の かわりに ボスの HP と じぶんの ハート。ポイントを とると ボスに ダメージ、とられると ハートが 1つ へる
// ・ボスの コートに マト（1つ。ポイントごとに 置きなおす）：じぶんの 球が はじめに はねた 所が マトの 中なら「クリティカル！」
//   ボスは のけぞって かえせない（その ポイントは じぶんの もの・ダメージ ふえる）
// ・HP が はんぶんを きると「いかりモード！」：ボスの コートに いかりゾーン（赤）。そこに はねると ボスが ひっさつで かえしてくる
//   （ジャストで かえせば ミラクルカウンター＝大ダメージ）
// ・試合の 流れ（ポイント・けっか・タワー）は js/main.js。ここは HP の 計算・マトと ゾーンの 見た目・置き場所
// ・数字は CONFIG.bossHp
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';
import { markTex, wallAlpha } from './practice.js';
import { cssColor } from './util.js';

const FONT = '"Dela Gothic One", "Hiragino Maru Gothic ProN", sans-serif';
const rnd = (a, b, rand) => a + rand() * (b - a);

// HP バトルの はじめ：hp（ボスの HP）・ease（タワーで まけて やさしく なっている）
export function newBossHp(hp) {
  const hearts = CONFIG.bossHp.hearts;
  return { hp, max: hp, hearts, maxHearts: hearts, rage: false };
}

// ポイントを とった ときの ダメージ：crit（マトに あたった）・special（じぶんの ひっさつで きめた）・miracle（ミラクルカウンター・合体ワザの 球で きめた）
function bossDamage({ crit = false, special = false, miracle = false } = {}) {
  const D = CONFIG.bossHp.dmg;
  return D.base + (crit ? D.crit : 0) + (special ? D.special : 0) + (miracle ? D.miracle : 0);
}

// ポイントの けっか（b：newBossHp の 値を かきかえる）。winner：'me' | 'cpu'
//   返り値：{ dmg, rage（いま いかりモードに なった）, match（おわった）, winner }
export function bossPoint(b, winner, hit = {}) {
  if (winner === 'cpu') {
    b.hearts = Math.max(0, b.hearts - 1);
    return { dmg: 0, rage: false, match: b.hearts <= 0, winner };
  }
  const dmg = bossDamage(hit);
  const was = b.rage;
  b.hp = Math.max(0, b.hp - dmg);
  b.rage = b.hp > 0 && b.hp <= b.max * CONFIG.bossHp.rage;
  return { dmg, rage: b.rage && !was, match: b.hp <= 0, winner };
}

// マト・ゾーンの 置き場所（ボスの コート：z が マイナス）。boss：ボスの いる 所 { x, z }。avoid：かさならない ように する 丸 { x, z, r }
//   ボスの すぐ よこ・うしろは さける（minGap）。左右は ボスの いない がわを よく えらぶ
function placeBossMark(boss, r, avoid = null, rand = Math.random) {
  const M = CONFIG.bossHp.mark;
  const xMax = HALF_W - r - 0.1;
  const zFar = HALF_L - r - 0.15;
  let best = null;
  let bestGap = -Infinity;
  for (let k = 0; k < 60; k++) {
    const side = rand() < 0.7 ? -Math.sign(boss.x || rand() - 0.5) : Math.sign(boss.x || rand() - 0.5);
    const x = side * Math.min(xMax, rnd(M.x[0], M.x[1], rand));
    const z = -Math.min(zFar, rnd(M.z[0], M.z[1], rand));
    let gap = Math.hypot(x - boss.x, z - boss.z) - r - M.minGap;
    if (avoid) gap = Math.min(gap, Math.hypot(x - avoid.x, z - avoid.z) - r - avoid.r - CONFIG.bossHp.zone.gap);
    if (gap >= 0) return { x, z };
    if (gap > bestGap) {
      bestGap = gap;
      best = { x, z };
    }
  }
  return best;
}

// 上に うかぶ 字（マトの「ねらえ！」）
function wordTex(text, color) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    g.font = `400 80px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 16;
    g.strokeStyle = 'rgba(15,20,40,.85)';
    g.strokeText(text, 256, 68);
    g.fillStyle = cssColor(color);
    g.fillText(text, 256, 68);
    g.lineWidth = 0;
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillText(text, 256, 64);
    t.needsUpdate = true;
  };
  draw();
  document.fonts
    ?.load(`400 80px ${FONT}`)
    .then(draw)
    .catch(() => {});
  return t;
}
// いかりゾーンの 絵：赤い まる・ななめの しま・まん中に きいろい いなずま
function zoneTex(color) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const c = cssColor(color);
  g.save();
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = c;
  g.globalAlpha = 0.42;
  g.fillRect(0, 0, 256, 256);
  g.globalAlpha = 0.5;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 14;
  for (let i = -256; i < 512; i += 44) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 256, 256);
    g.stroke();
  }
  g.restore();
  g.globalAlpha = 1;
  g.lineWidth = 12;
  g.strokeStyle = c;
  g.beginPath();
  g.arc(128, 128, 118, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#ffe14a';
  g.strokeStyle = 'rgba(40,10,0,.8)';
  g.lineWidth = 6;
  g.lineJoin = 'round';
  g.beginPath();
  for (const [x, y] of [
    [146, 34],
    [86, 140],
    [124, 140],
    [104, 222],
    [174, 108],
    [136, 108],
    [160, 34],
  ]) {
    g.lineTo(x, y);
  }
  g.closePath();
  g.stroke();
  g.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// コートの 上の マト（1つ）と いかりゾーン（1つ）。show・place・check・hit・update
export function createBossMarks(scene) {
  const B = CONFIG.bossHp;
  const M = B.mark;
  const Z = B.zone;
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const flat = (r, map, extra = {}) => {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(r, 48),
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        ...extra,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
    return m;
  };
  const wallOf = (r, color, h) => {
    const w = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, 48, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        alphaMap: wallAlpha(),
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    w.renderOrder = 1;
    w.rotation.x = Math.PI / 2; // 円は ねかせてあるので、かべを たてに もどす
    w.position.set(0, 0, h / 2);
    return w;
  };
  // マト：練習の マトと 同じ 絵（オレンジ）・光の かべ・上に「ねらえ！」
  const mark = flat(M.r, markTex(M.color));
  const mWall = wallOf(M.r, M.color, CONFIG.practice.target.wall * 1.4);
  mark.add(mWall);
  const label = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: wordTex('ねらえ！', M.color), transparent: true, depthWrite: false }),
  );
  label.scale.set(M.label * 2, M.label / 2, 1);
  // いかりゾーン：赤い しまの まる・いなずま・赤い かべ
  const zone = flat(Z.r, zoneTex(Z.color));
  const zWall = wallOf(Z.r, Z.color, 0.6);
  zone.add(zWall);
  group.add(mark, label, zone);
  const st = { on: false, mark: null, zone: null, pop: -1, grow: 1, zT: 0 };
  return {
    get mark() {
      return st.mark;
    },
    get zone() {
      return st.zone;
    },
    show(on) {
      st.on = group.visible = on;
      if (!on) {
        st.mark = st.zone = null;
      }
    },
    // ポイントの はじめ：マトを（いかりモードなら ゾーンも）置きなおす。boss：ボスの いる 所
    place(boss, rage, rand = Math.random) {
      const z = rage ? placeBossMark(boss, Z.r, null, rand) : null;
      st.zone = z ? { ...z, r: Z.r } : null;
      const p = placeBossMark(boss, M.r, st.zone, rand);
      st.mark = { ...p, r: M.r };
      mark.position.set(p.x, 0.021, p.z);
      label.position.set(p.x, M.labelY, p.z);
      zone.visible = !!z;
      if (z) zone.position.set(z.x, 0.02, z.z);
      st.pop = -1;
      st.grow = 0;
      st.zT = 0;
      mark.visible = label.visible = true;
    },
    // はねた 所：'crit'（マト）・'zone'（いかりゾーン）・null
    check(x, z) {
      const pad = CONFIG.practice.target.hitPad;
      if (st.mark && st.pop < 0 && Math.hypot(x - st.mark.x, z - st.mark.z) <= st.mark.r + pad) return 'crit';
      if (st.zone && Math.hypot(x - st.zone.x, z - st.zone.z) <= st.zone.r) return 'zone';
      return null;
    },
    // マトに あたった：はじけて きえる（つぎの ポイントで また 出る）
    hit() {
      st.pop = 0;
    },
    // ゾーンに はねた：ぴかっと 光る
    flash() {
      st.zT = 1;
    },
    // hide：アップ（カットイン）の 間は 見せない
    update(dt, t, hide = false) {
      group.visible = st.on && !hide;
      if (!group.visible) return;
      let s = 1;
      let a = 1;
      if (st.pop >= 0) {
        st.pop = Math.min(1, st.pop + dt / 0.35);
        s = 1 + 0.7 * st.pop;
        a = 1 - st.pop;
        if (st.pop >= 1) mark.visible = label.visible = false;
      } else if (st.grow < 1) {
        st.grow = Math.min(1, st.grow + dt / 0.3);
        s = THREE.MathUtils.smoothstep(st.grow, 0, 1) * (1 + 0.15 * Math.sin(st.grow * Math.PI));
      }
      mark.scale.setScalar(Math.max(0.001, s));
      mark.material.opacity = a;
      mWall.material.opacity = a * (0.55 + 0.25 * Math.sin(t * 3));
      label.material.opacity = a;
      label.position.y = M.labelY + 0.12 * Math.sin(t * 2.4);
      if (zone.visible) {
        st.zT = Math.max(0, st.zT - dt * 2);
        const k = 0.75 + 0.25 * Math.sin(t * 6); // どくどく 光る
        zone.material.opacity = Math.min(1, k + st.zT);
        zWall.material.opacity = 0.45 + 0.35 * Math.sin(t * 6) + st.zT * 0.5;
        zone.scale.setScalar(1 + st.zT * 0.25);
      }
    },
  };
}
