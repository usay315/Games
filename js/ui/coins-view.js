// コインの表示
import { initSound, sfx } from '../sound.js';
import { icon } from '../icons.js';
import { escapeHtml } from '../util.js';
import { $ } from '../dom.js';
import { CONFIG } from '../config.js';
import { record, saveRecord, coinAdd } from '../game/profile.js';
import { G } from '../game/state.js';
import { navi } from './navigator.js';
import { screens } from './screen-flow.js';

const COINS = CONFIG.coins;

// 数を from から to へ ふやして 見せる：time 秒（はじめ 速く、さいご ゆっくり）。ふえる たびに 小さな 音、おわりに done
export function countUp(el, from, to, time, fmt = (v) => `${v}`, done = null) {
  const id = (el._count = (el._count || 0) + 1);
  const t0 = performance.now();
  let last = from;
  let k = 0;
  let tick = 0;
  el.textContent = fmt(from);
  const step = (now) => {
    if (el._count !== id) return; // もっと 新しい 数え上げが はじまった
    const t = Math.min(1, (now - t0) / (time * 1000));
    const v = Math.round(from + (to - from) * (1 - (1 - t) ** 2));
    if (v !== last) {
      el.textContent = fmt(v);
      last = v;
      if (t < 1 && now - tick > 60) {
        sfx.coinTick(k++);
        tick = now;
      }
    }
    if (t < 1) requestAnimationFrame(step);
    else {
      el.textContent = fmt(to);
      done?.();
    }
  };
  requestAnimationFrame(step);
}

// けっかの 画面：「＋30」が 数え上がって チャリーン。下に 小さく 内わけ と もっている 数
export function showCoins(items) {
  const el = $('overCoins');
  const n = coinAdd(items);
  el._count = (el._count || 0) + 1; // 前の 数え上げを 止める
  if (!n) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = `<span class="cn">${icon('coin')}<b>+0</b></span><small>${items.map((x) => `${escapeHtml(x.label)} ${x.n}`).join('・')}<br>もっている ${record.coins}</small>`;
  const cn = el.querySelector('.cn');
  const b = cn.querySelector('b');
  setTimeout(() => {
    if (G.phase !== 'over' || !cn.isConnected) return;
    countUp(
      b,
      0,
      n,
      COINS.count.time,
      (v) => `+${v}`,
      () => {
        cn.classList.add('done');
        sfx.coin();
      },
    );
  }, COINS.count.delay * 1000);
}

// まだ わたしていない ごほうび（メニューの まどで わたす まで、右上の 数に 入れない）
const giftPending = () => record.coinBonus > 0 && !record.coinGiftSeen;
// メニュー 右上の もっている コイン。from を わたすと そこから 数え上がって ぽんっ
export function paintCoins(from = null) {
  const b = $('coinN');
  const n = (record.coins || 0) - (giftPending() ? record.coinBonus : 0);
  if (from === null || from >= n) {
    b._count = (b._count || 0) + 1;
    b.textContent = n;
    return;
  }
  countUp(b, from, n, COINS.count.time, undefined, () => {
    const p = $('coinPill');
    p.classList.remove('pop');
    void p.offsetWidth;
    p.classList.add('pop');
    sfx.coin();
  });
}

// 前の 勝ちの ごほうび（いちど だけ）：メニューに 来たら「ごほうび！ いままで ○回 勝った」と コインを わたす
export function coinGift() {
  if (!giftPending() || $('coinGift').classList.contains('show')) return;
  if (screens.busy) return void setTimeout(coinGift, 150);
  if (screens.current !== 'menu' || $('tutAsk').classList.contains('show')) return;
  $('giftFace').replaceChildren(navi.faceFor('happy'));
  $('giftP').textContent = `いままで ${record.wins || 0}回 勝った ごほうび！`;
  $('coinGift').classList.add('show');
  sfx.charge();
  const b = $('giftN').querySelector('b');
  b.textContent = '0';
  setTimeout(() => {
    if ($('coinGift').classList.contains('show')) {
      countUp(b, 0, record.coinBonus, COINS.count.time * 1.4, undefined, () => sfx.coin());
    }
  }, 500);
}

export function initCoinsView() {
  $('giftOk').addEventListener('click', (e) => {
    e.stopPropagation();
    initSound();
    sfx.ok();
    $('coinGift').classList.remove('show');
    record.coinGiftSeen = true;
    saveRecord();
    setTimeout(() => paintCoins(Math.max(0, (record.coins || 0) - record.coinBonus)), 250);
  });
}
