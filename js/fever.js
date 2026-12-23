// ラリー・フィーバー（docs/next-ideas.md の ①）：ラリーが 続くほど、会場ぜんたいが もりあがる
// ・5ラリー「ヒートアップ！」：ラリーの数字が 大きく もえる色に・観客の手拍子（ラリー中の 静けさの かわり）・ボールの光の帯が 少し太く
// ・10ラリー「フィーバータイム！」：看板と 壁のふちが ネオンのピンクで 光る（拍に あわせて 明るく・暗く）・照明と霧が 少し パーティーの色に
//   BGM が 少し速く・観客の ウェーブ・ネットの上に ゆれる「フィーバーリング」。自分の球が 通ったら「フィーバーボーナス！」★+1（1ラリーに 1回）
// ・点が決まったら、0.8秒くらいで もとの光に もどる
// ・数えるのは 自分と CPU の 両方が 打った数（サーブも 1）。れんしゅうの 100かいラリーにも 効く（リングは 出さない：★を ためないので）
// ・重さ：ふえる描画は リング1つ（フィーバーの間だけ）。ほかは 色の数字と 音だけ。光の数・材質の種類は 変えない（シェーダーを 作り直さない）
// ・数字は js/config.js の CONFIG.fever。できごとは js/events.js から聞く
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { kinetic } from './uifx.js';

export function createFever({ scene, world, fx, sfx, events, stadium, rallyEl, bannerEl }) {
  const F = CONFIG.fever;
  const R = F.ring;
  let level = 0; // 0 ふつう・1 ヒートアップ・2 フィーバー
  let mix = 0; // パーティーの光の まざりぐあい（0〜1。ゆっくり 変える）
  let clock = 0;
  let base = null; // フィーバーの前の 光の色（もどすときに使う）
  let practice = false;
  const party = {
    sky: new THREE.Color(F.party.sky),
    ground: new THREE.Color(F.party.ground),
    sun: new THREE.Color(F.party.sun),
    fog: new THREE.Color(F.party.fog),
  };
  const neonColor = new THREE.Color(F.neon.color);
  const tmp = new THREE.Color();
  const { hemi, sun } = world;
  const neon = world.neon || { boards: [], edges: [] };

  // フィーバーリング：ネットの上で 左右に ゆっくり ゆれる 光る輪
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(R.r, R.tube, 10, 48),
    new THREE.MeshBasicMaterial({ color: R.color, transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.visible = false;
  ring.renderOrder = 4;
  scene.add(ring);
  let ringWant = false;
  let ringA = 0;
  let ringUsed = false;
  let pop = 0;
  const prev = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let prevOk = false;

  // 光の色：フィーバーの前の色を 覚えておき、そこから パーティーの色へ まぜる
  function applyLight() {
    if (mix <= 0.001) {
      if (base) {
        // もとに もどす
        hemi.color.copy(base.sky);
        hemi.groundColor.copy(base.ground);
        sun.color.copy(base.sun);
        if (scene.fog && base.fog) scene.fog.color.copy(base.fog);
        base = null;
      }
      return;
    }
    if (!base) {
      base = {
        sky: hemi.color.clone(),
        ground: hemi.groundColor.clone(),
        sun: sun.color.clone(),
        fog: scene.fog ? scene.fog.color.clone() : null,
      };
    }
    const k = mix * F.party.amount;
    hemi.color.copy(base.sky).lerp(party.sky, k);
    hemi.groundColor.copy(base.ground).lerp(party.ground, k);
    sun.color.copy(base.sun).lerp(party.sun, k * 0.6);
    if (scene.fog && base.fog) scene.fog.color.copy(base.fog).lerp(party.fog, k);
  }
  // ネオン：拍に あわせて 明るく・暗く
  function applyNeon() {
    const beat = 0.5 + 0.5 * Math.cos((clock * Math.PI * 2 * F.neon.bpm) / 60);
    const k = mix * (1 - F.neon.pulse + F.neon.pulse * beat);
    for (const m of neon.boards) m.emissive.copy(tmp.copy(neonColor).multiplyScalar(k * F.neon.boards));
    for (const m of neon.edges) m.emissive.copy(tmp.copy(neonColor).multiplyScalar(k * F.neon.edges));
  }
  // 大きな文字：ヒートアップ！・フィーバータイム！
  function banner(text, cls) {
    if (!bannerEl) return;
    bannerEl.innerHTML = kinetic(text, cls === 'fever' ? 'wave rainbow' : 'wave'); // 1文字ずつ 波打つ（フィーバーは にじ色。js/uifx.js）
    bannerEl.className = '';
    void bannerEl.offsetWidth; // もう一度 はじめから 動かす
    bannerEl.className = `show ${cls}`;
  }
  function paintRally(bump) {
    if (!rallyEl) return;
    rallyEl.classList.toggle('heat', level === 1);
    rallyEl.classList.toggle('fever', level === 2);
    if (bump && level) {
      rallyEl.classList.remove('bump');
      void rallyEl.offsetWidth;
      rallyEl.classList.add('bump');
    }
  }
  function setLevel(lv) {
    if (lv === level) return;
    const up = lv > level;
    level = lv;
    fx.setRibbonScale(lv === 2 ? F.ribbon[1] : lv === 1 ? F.ribbon[0] : 1);
    if (lv >= 1) {
      sfx.hush(false);
      sfx.clap(true, F.clap[lv - 1]);
    } else sfx.clap(false);
    sfx.bgmRate(lv === 2 ? F.bgmRate : 1);
    if (up && lv === 1) {
      banner('ヒートアップ！', 'heat');
      sfx.feverHeat();
    }
    if (up && lv === 2) {
      banner('フィーバータイム！', 'fever');
      sfx.feverStart();
      stadium?.wave?.();
      stadium?.cheer?.(1.1);
      if (!practice) {
        ringWant = true;
        ringUsed = false;
        pop = 0;
      }
    }
    if (lv < 2) ringWant = false;
    paintRally(false);
  }
  // すぐ ふつうに（試合を やめた・ポイントの はじめ）
  function clear() {
    setLevel(0);
    mix = 0;
    applyLight();
    applyNeon();
    ringWant = false;
    ringA = 0;
    ring.visible = false;
    prevOk = false;
    if (bannerEl) bannerEl.className = '';
  }

  events.on('struck', ({ rally, practice: p }) => {
    practice = !!p;
    setLevel(rally >= F.at ? 2 : rally >= F.heat ? 1 : level);
    paintRally(true);
  });
  events.on('pointEnd', () => {
    setLevel(0);
  }); // 光は update で 0.8秒かけて もどす
  events.on('reset', clear);

  return {
    get level() {
      return level;
    },
    get ring() {
      return ring;
    },
    // 毎フレーム：光・ネオン・リング。ball：ボールの いまの場所、who：最後に 打った人、live：ラリー中か
    update(dt, { ball, who, live }) {
      clock += dt;
      const want = level === 2 ? 1 : 0;
      const before = mix;
      mix = want > mix ? Math.min(1, mix + dt / F.inTime) : Math.max(0, mix - dt / F.outTime);
      if (mix > 0 || before > 0) {
        applyLight();
        applyNeon();
      }
      // リング：あらわれる・消える（ボーナスのあとは 大きくなって 消える）
      const show = ringWant && !ringUsed;
      ringA = show ? Math.min(1, ringA + dt * 2.5) : Math.max(0, ringA - dt * 3);
      if (pop > 0) pop = Math.max(0, pop - dt);
      ring.visible = ringA > 0.01 || pop > 0;
      if (ring.visible) {
        const s = 1 + (pop > 0 ? (1 - pop / 0.45) * 0.9 : 0);
        ring.position.set(Math.sin(clock * Math.PI * 2 * R.speed) * R.sway, R.y + Math.sin(clock * 2.3) * 0.08, 0);
        ring.rotation.z += dt * 0.8;
        ring.scale.setScalar((0.6 + 0.4 * ringA) * s);
        ring.material.opacity = pop > 0 ? pop / 0.45 : ringA * (0.75 + 0.25 * Math.sin(clock * 9));
      }
      // 自分の球が ネットの上の 輪を 通ったか（ネットの面を こえた 瞬間の 場所で しらべる）
      if (show && ringA > 0.5 && live && who === 'me' && prevOk && prev.z > 0 && ball.z <= 0) {
        const f = prev.z / (prev.z - ball.z);
        cross.lerpVectors(prev, ball, f);
        if (Math.hypot(cross.x - ring.position.x, cross.y - ring.position.y) < R.r * ring.scale.x * R.hit) {
          ringUsed = true;
          pop = 0.45;
          events.emit('feverBonus', { pos: cross.clone() });
        }
      }
      prev.copy(ball);
      prevOk = true;
    },
    clear,
  };
}
