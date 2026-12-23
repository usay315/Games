// ボス HP バトル（タワーの中ボスの試合）。
// ポイントを取るとボスの HP が減り、取られると自分のハートが減る。先に 0 になったほうが負け。
// HP の計算と、マトといかりゾーンの表示は js/bosshp.js にある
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

// ポイントの結果を HP とハートに反映する。ふつうの試合の pointWon の代わりに呼び、同じ形の値を返す。
// G.match.pts は、サーブの左右を決めるためだけに数える。サーブは2ポイントごとに交代する。
// mySpecial は、自分の必殺ショットで決めたか
export function bossResult(winner, mySpecial) {
  const m = G.match;
  const res = bossPoint(G.boss, winner, {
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

// ポイントのあとの演出。HP とハートを描きなおし、ダメージを与えたら、数字・声・倒れる動きなどを出す
export function bossHitFx(res, winner) {
  paintBossHud(true);
  // 得点のあとのアップでも HP とハートを隠さない。次のサーブで元に戻す
  document.body.classList.add('bossShow');
  if (winner !== 'me') return;
  showBossDamage(res);
  // ボスの声は、マトに当てたときは bossLand が弾んだ時点で鳴らしているので、ここでは鳴らさない
  if (res.match) bossDownFx(G.boss);
  else if (!G.bossCrit) sfx.bossHurt();
  if (res.rage) bossRageFx(G.boss);
}

// ダメージの数字を、HP の横とボスの頭の上に出す
function showBossDamage(res) {
  const el = $('bhDmg');
  el.textContent = `-${res.dmg}`;
  el.className = '';
  void el.offsetWidth;
  el.className = G.bossCrit ? 'show crit' : 'show';
  popScore(`-${res.dmg}`, cpu.pos.x, cpu.pos.z, damageLabel());
  fx.burst(new THREE.Vector3(cpu.pos.x, 1.6 * (cpu.size || 1), cpu.pos.z), res.match ? 120 : 40, res.match ? 1.6 : 1);
}

function damageLabel() {
  if (G.bossCrit) return 'クリティカル！';
  if (G.counter) return 'ミラクル！';
  return G.special && G.specialBy === 'me' ? 'ひっさつ！' : '';
}

function bossDownFx(boss) {
  sfx.bossDown();
  fx.shake(0.45);
  fx.flash('#ffffff');
  cpu.char.setFace('surprised', 3);
  setTimeout(() => {
    if (G.match && G.boss === boss) fx.burst(new THREE.Vector3(cpu.pos.x, 3.2, cpu.pos.z), CONFIG.cutin.confetti, 0.8);
  }, 600);
}

// いかりモードに入ったことを知らせる。得点の文字と重ならないように、少し待ってから出す
function bossRageFx(boss) {
  setTimeout(() => {
    if (!G.match || G.boss !== boss) return;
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

// 画面の上の、ボスの HP とハートの表示。hit が true なら揺らす
export function paintBossHud(hit = false) {
  const { boss } = G;
  if (!boss) return;
  const width = `${(100 * boss.hp) / boss.max}%`;
  $('bhFill').style.width = width;
  $('bhLag').style.width = width;
  $('bhNum').textContent = `HP ${boss.hp}`;
  $('bhHearts').innerHTML = Array.from(
    { length: boss.maxHearts },
    (_, i) => `<i class="${i < boss.hearts ? 'on' : ''}">♥</i>`,
  ).join('');
  const el = $('bossHud');
  el.classList.toggle('rage', boss.rage);
  el.classList.toggle('pinch', boss.hearts === 1);
  if (hit) {
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }
}

// 自分の球がボスのコートで最初に弾んだときに呼ぶ。
// マトに当たると「クリティカル！」になり、ボスはこのポイントを返せない。いかりゾーンに入ると、ボスが必殺ショットで返してくる
export function bossLand(x, z) {
  if (!G.boss || G.hitter !== 'me' || !G.live) return;
  const mark = bossMarks.check(x, z);
  if (mark === 'crit') {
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
  } else if (mark === 'zone') {
    G.bossZone = true;
    bossMarks.flash();
    sfx.charge();
    showTip('いかりゾーン！ ひっさつが 来るよ！', 'miss');
  }
}
