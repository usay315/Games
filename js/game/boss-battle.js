// ボスの HP バトル（タワーの中ボス）。計算は js/bosshp.js
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { sfx } from '../sound.js';
import { bossPoint } from '../bosshp.js';
import { $ } from '../dom.js';
import { cpu } from './actors.js';
import { knockBack } from './movement.js';
import { popScore } from './practice-match.js';
import { stadium, fx, bossMarks } from './scene-setup.js';
import { G } from './state.js';
import { firstHint } from '../ui/hints.js';
import { showMsg, showTip } from '../ui/hud.js';

// ⑤ ボス HP バトル：ポイントの けっか（HP・ハート。js/bosshp.js の bossPoint）。pointWon の かわり
//   G.match.pts は サーブの 左右（デュース・アド）の ためだけに 数える。サーブは 2ポイントごとに こうたい
//   miracle：ミラクルカウンター（合体ワザ）の 球を ボスが かえせなかった
export function bossResult(winner, mySpecial) {
  const m = G.match,
    res = bossPoint(G.boss, winner, {
      crit: winner === 'me' && G.bossCrit,
      special: winner === 'me' && mySpecial,
      miracle: winner === 'me' && G.counter,
    });
  m.pts[winner]++;
  m.faults = 0;
  if ((m.pts.me + m.pts.cpu) % 2 === 0) m.server = m.server === 'me' ? 'cpu' : 'me';
  if (res.match) m.winner = winner;
  return { game: false, match: res.match, boss: res };
}

// ダメージの 数字（ボスの 上に うかぶ）・のけぞる 声・いかりモード・たおれる
export function bossHitFx(res, winner) {
  const b = G.boss;
  paintBossHud(true);
  document.body.classList.add('bossShow'); // アップの 間も HP の バー・ハートを 見せる（つぎの サーブで もどす）
  if (winner !== 'me') return;
  const d = $('bhDmg');
  d.textContent = `-${res.dmg}`;
  d.className = '';
  void d.offsetWidth;
  d.className = G.bossCrit ? 'show crit' : 'show';
  popScore(
    `-${res.dmg}`,
    cpu.pos.x,
    cpu.pos.z,
    G.bossCrit ? 'クリティカル！' : G.counter ? 'ミラクル！' : G.special && G.specialBy === 'me' ? 'ひっさつ！' : '',
  );
  fx.burst(new THREE.Vector3(cpu.pos.x, 1.6 * (cpu.size || 1), cpu.pos.z), res.match ? 120 : 40, res.match ? 1.6 : 1);
  if (res.match) {
    // たおした：目が まわって たおれる 声・大きな ゆれ・ボスの 上から 紙ふぶき
    sfx.bossDown();
    fx.shake(0.45);
    fx.flash('#ffffff');
    cpu.char.setFace('surprised', 3);
    setTimeout(() => {
      if (G.match && G.boss === b) fx.burst(new THREE.Vector3(cpu.pos.x, 3.2, cpu.pos.z), CONFIG.cutin.confetti, 0.8);
    }, 600);
  } else if (!G.bossCrit) sfx.bossHurt(); // マトの ときは はねた 時に 鳴らした
  if (res.rage) {
    // いかりモード：少し あとに 大きな 文字と ほえる声。つぎの ポイントから ボスの コートに 赤い ゾーン
    setTimeout(() => {
      if (!G.match || G.boss !== b) return;
      showMsg('いかりモード！', 'bad', '赤い ところに 打つと ボスの ひっさつが 来る！');
      sfx.bossRage();
      fx.flash('#ff3b2f');
      fx.shake(0.3);
      cpu.char.act('pose');
      firstHint('rage', '赤い ところは さけて 打とう{ロボ}！ ひっさつが 来たら ジャストで 返すんだ{ロボ}！', {
        mood: 'surprised',
        delay: 1.4,
        voice: 'careful',
        once: true,
      });
      paintBossHud();
    }, CONFIG.bossHp.rageDelay * 1000);
  }
}

// 上の HP の バー・ハート（大きく へったときは ゆれる）
export function paintBossHud(hit = false) {
  const b = G.boss;
  if (!b) return;
  const pc = `${(100 * b.hp) / b.max}%`;
  $('bhFill').style.width = pc;
  $('bhLag').style.width = pc;
  $('bhNum').textContent = `HP ${b.hp}`;
  $('bhHearts').innerHTML = Array.from(
    { length: b.maxHearts },
    (_, i) => `<i class="${i < b.hearts ? 'on' : ''}">♥</i>`,
  ).join('');
  const el = $('bossHud');
  el.classList.toggle('rage', b.rage);
  el.classList.toggle('pinch', b.hearts === 1);
  if (hit) {
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }
}

// ⑤ ボス HP バトル：じぶんの 球が ボスの コートに 入って はねた（はじめの 1回）
//   マト →「クリティカル！」ボスは のけぞって この ポイントは かえせない（tryCpuHit）・いかりゾーン → ボスが ひっさつで かえしてくる
export function bossLand(x, z) {
  if (!G.boss || G.hitter !== 'me' || !G.live) return;
  const h = bossMarks.check(x, z);
  if (h === 'crit') {
    G.bossCrit = true;
    if (G.ms) G.ms.crits++;
    bossMarks.hit();
    knockBack(cpu, CONFIG.bossHp.crit.push);
    cpu.char.act('sad');
    cpu.char.setFace('surprised', 1.2);
    fx.burst(new THREE.Vector3(x, 0.3, z), 70, 1.3);
    fx.flash('#ffd23f');
    fx.shake(0.25);
    sfx.perfect();
    sfx.bossHurt();
    stadium.cheer(1.2);
    popScore('クリティカル！', x, z, 'ボスが のけぞった！');
  } else if (h === 'zone') {
    G.bossZone = true;
    bossMarks.flash();
    sfx.charge();
    showTip('いかりゾーン！ ひっさつが 来るよ！', 'miss');
  }
}
