// コインの表示。結果画面の数え上げ、メニューの枚数、勝ち数のごほうび
import { initSound, sfx } from '../sound.js';
import { icon } from '../icons.js';
import { clamp, escapeHtml } from '../util.js';
import { $ } from '../dom.js';
import { CONFIG } from '../config.js';
import { record, saveRecord, coinAdd } from '../game/profile.js';
import { G } from '../game/state.js';
import { navi } from './navigator.js';
import { screens } from './screen-flow.js';

const COINS = CONFIG.coins;

// el の数字を from から to まで、time 秒かけて数え上げる。初めは速く、終わりはゆっくり。
// 数が変わるときに小さな音を鳴らし、終わると done を呼ぶ。同じ el で次の数え上げが始まると、途中でやめる
export function countUp(el, from, to, time, fmt = (v) => `${v}`, done = null) {
  const id = (el._count = (el._count || 0) + 1);
  const t0 = performance.now();
  let last = from;
  let k = 0;
  let tick = 0;
  el.textContent = fmt(from);
  const step = (now) => {
    if (el._count !== id) return; // 次の数え上げが始まった
    // now はそのコマの始まりの時刻なので、最初のコマでは t0 より前のことがある
    const t = clamp((now - t0) / (time * 1000), 0, 1);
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

// 結果画面の「+30」の数え上げ。下に内わけと、持っている枚数を小さく出す。items は { label, n } の一覧
export function showCoins(items) {
  const el = $('overCoins');
  const n = coinAdd(items);
  el._count = (el._count || 0) + 1; // 途中の数え上げを止める
  if (!n) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = `<span class="cn">${icon('coin')}<b>+0</b></span><small>${items.map((x) => `${escapeHtml(x.label)} ${x.n}`).join('・')}<br>持って いる ${record.coins}</small>`;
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

// 勝ち数のごほうび（record.coinBonus。js/game/profile.js）を、まだ渡していないか。
// メニューの窓で渡すまでは、右上の枚数に含めない
const giftPending = () => record.coinBonus > 0 && !record.coinGiftSeen;
// メニューの右上の、持っているコインの枚数。from を渡すと、そこから数え上げて最後に跳ねる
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

// 勝ち数のごほうびを渡す窓。メニューに来たときに一度だけ出す。
// 画面の切りかえ中なら終わるのを待つ。「はじめての練習」の確認と重なるときは、次にメニューへ来たときに出す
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
