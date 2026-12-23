// ボスの HP バトル（タワーの中ボス）の計算と、コートに出すマトといかりゾーン
//
// 点の代わりに、ボスの HP と自分のハートで勝負する。ポイントを取るとボスの HP が減り、取られるとハートが1つ減る。
// 自分の球が最初に弾んだ所がマトの中なら「クリティカル」。ボスはその球を返せず、ダメージも増える。
// HP が半分以下になると「いかりモード」に入り、ボスのコートに赤いいかりゾーンが出る。
// そこに弾んだ球は、ボスが必殺ショットで返してくる。ジャストで返せばミラクルカウンターになり、大きなダメージが入る。
//
// 試合の進行は js/game/boss-battle.js、対象の階と HP は js/stages.js の TOWER、数字は CONFIG.bossHp。
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HALF_L, HALF_W } from './ball.js';
import { markTex, wallAlpha } from './practice.js';
import { cssColor } from './util.js';

const FONT = '"Dela Gothic One", "Hiragino Maru Gothic ProN", sans-serif';
const rnd = (a, b, rand) => a + rand() * (b - a);

// バトルを始めるときの状態。hp はボスの HP
export function newBossHp(hp) {
  const hearts = CONFIG.bossHp.hearts;
  return { hp, max: hp, hearts, maxHearts: hearts, rage: false };
}

// 取ったポイントのダメージ。crit はマトに当てた、special は自分の必殺ショットで決めた、
// miracle はミラクルカウンターか合体ワザで決めた。
function bossDamage({ crit = false, special = false, miracle = false } = {}) {
  const D = CONFIG.bossHp.dmg;
  return D.base + (crit ? D.crit : 0) + (special ? D.special : 0) + (miracle ? D.miracle : 0);
}

// ポイントの結果を b（newBossHp の戻り値）に反映する。
// 戻り値の rage は、このポイントでいかりモードに入ったときだけ true。match はバトルが終わったか。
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

// マトとゾーンの場所を選ぶ。ボスのコートの中で、ボスから離し、avoid { x, z, r } の丸とも重ならないようにする。
// 左右は、ボスがいない側を7割の確率で選ぶ。60回試して見つからなければ、いちばんましな所を使う。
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

// マトの上に浮かぶ文字。フォントが読みこまれる前にも一度描き、読みこみのあとで描きなおす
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
// いかりゾーンの絵。赤い丸に斜めのしまと、黄色い稲妻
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

// コートに置くマトといかりゾーンの3Dの部品。それぞれ1つずつ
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
    // 円は寝かせてあるので、壁を縦にもどす
    w.rotation.x = Math.PI / 2;
    w.position.set(0, 0, h / 2);
    return w;
  };
  const mark = flat(M.r, markTex(M.color));
  const mWall = wallOf(M.r, M.color, CONFIG.practice.target.wall * 1.4);
  mark.add(mWall);
  const label = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: wordTex('ねらえ！', M.color), transparent: true, depthWrite: false }),
  );
  label.scale.set(M.label * 2, M.label / 2, 1);
  const zone = flat(Z.r, zoneTex(Z.color));
  const zWall = wallOf(Z.r, Z.color, 0.6);
  zone.add(zWall);
  group.add(mark, label, zone);
  // mark と zone は今の場所 { x, z, r }。pop は当たって消える動き（0〜1、-1 は動いていない）、
  // grow は現れる動き（0〜1）、zT はゾーンが強く光る残り（1〜0）。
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
    // ポイントの始めに、マトを置きなおす。いかりモード（rage）ならゾーンも置く。boss はボスの位置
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
    // 着地点がマトの中なら 'crit'、いかりゾーンの中なら 'zone'、どちらでもなければ null
    check(x, z) {
      const pad = CONFIG.practice.target.hitPad;
      if (st.mark && st.pop < 0 && Math.hypot(x - st.mark.x, z - st.mark.z) <= st.mark.r + pad) return 'crit';
      if (st.zone && Math.hypot(x - st.zone.x, z - st.zone.z) <= st.zone.r) return 'zone';
      return null;
    },
    // マトをはじけさせて消す。次のポイントでまた出る
    hit() {
      st.pop = 0;
    },
    // ゾーンを一瞬強く光らせる
    flash() {
      st.zT = 1;
    },
    // hide が true の間（ボスを大きく映すカットイン）は見せない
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
        const k = 0.75 + 0.25 * Math.sin(t * 6);
        zone.material.opacity = Math.min(1, k + st.zT);
        zWall.material.opacity = 0.45 + 0.35 * Math.sin(t * 6) + st.zT * 0.5;
        zone.scale.setScalar(1 + st.zT * 0.25);
      }
    },
  };
}
