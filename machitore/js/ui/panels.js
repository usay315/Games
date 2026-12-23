// 紙の 画面（パネル）：まちと お店・クイズ・カプセル・けっさん・メニュー。えらんだ ものを 約束（Promise）で 返すだけで、ルールは 変えない
import { CONFIG, SEASON, SEASON_NAME, CAT_NAME, CAT_ICON } from '../config.js';
import { ITEMS } from '../rules/items.js';
import { COLORS, CHARS } from '../characters.js';
import { $, $$, R, nm, fimg, el, money, sheet, chart, shapeSVG, photo } from './dom.js';
import { rb } from '../rules/quiz.js';
import { S as SE, volume, setVolume } from '../sound/sound.js';
import { settings, setSetting, addZ } from '../save/profile.js';
import { powerText, townN, msLine } from './cards.js';
import { whyShop, whyBody } from '../rules/shop-stories.js';
import { VOICE, canSpeak, speak, hush } from '../sound/voice.js';

export const PEST = {
  name: 'カラッポン',
  form: { chibi: 'チビ カラッポン', normal: 'カラッポン', giga: 'ギガ カラッポン' },
};
const V = new URL(import.meta.url).search;
const geoCache = {};
export const loadGeo = (id) =>
  (geoCache[id] ||= fetch(new URL(`../../data/geo-${id}.json${V}`, import.meta.url)).then((r) => r.json()));
const months = (l) => l.map((m) => `${m}月`).join('・');

// ---------- ランドマークの 記念写真 ----------
export const plain = (s) => String(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
export const markCard = (m, t, a, { stamp = '' } = {}) =>
  `<div class="lmCard"><div class="ph"><img src="${photo(m.town)}" alt="${plain(m.name)}の 絵">${stamp}</div><h2>${R(m.name)}</h2><p class="pl2">📍 ${R(rb(a.name, a.kana))}・${nm(t)}</p><p>${R(m.fact)}</p></div>`;
export function markPanel(root, game, D, m, { auto = false, first = false } = {}) {
  const t = game.B.towns[m.town];
  const s = sheet(
    root,
    markCard(m, t, game.B.areas[t.area], { stamp: first ? '<span class="stamp">パシャ！<br>ゲット</span>' : '' }) +
      (auto ? '' : '<div class="row"><button class="btn" data-x data-snd="back">とじる</button></div>'),
    { veil: !auto, cls: 'lm' },
  );
  if (!auto) {
    s.el.querySelector('[data-x]').onclick = s.close;
    if (s.veil) s.veil.onclick = s.close;
  }
  return s;
}

// ---------- まちと お店 ----------
// play：お店を 買える（手番の 人）／なければ 見るだけ。next() は 次の 手を 待つ
export function townPanel(root, game, D, townId, { play = false, first = false, quizLv = 2, onClose, onWhy } = {}) {
  const { S, B } = game;
  const t = B.towns[townId];
  const a = B.areas[t.area];
  const r = D.regions.find((x) => x.id === t.region);
  const p = S.turn;
  const lm = (D.landmarks || []).find((l) => l.town === townId);
  const fr = game.H.friendOf(townId);
  const tn = B.nodes[t.node];
  const tw = B.dream;
  const dreamHere = tn.dream != null;
  const heard = new Set();
  let done = null; // heard：いま ひらいて いる「なぜ ここ？」
  const s = sheet(root, '', { side: true, veil: false, cls: 'town' });
  function render() {
    const O = play ? game.options() : null;
    const opt = play
      ? O.shops
      : [...tn.shops, ...(dreamHere ? [tw] : [])].map((i) => ({
          i,
          owner: S.shops[i]?.o ?? -1,
          level: S.shops[i]?.l ?? 0,
          price: B.shops[i].price,
          income: game.income(i),
          can: null,
        }));
    const base = opt.filter((o) => o.i !== tw);
    const mine = base.filter((o) => (S.opts.coop ? o.owner >= 0 : o.owner === p)).length;
    const left = base.length - mine;
    const frBy = fr && S.players.find((q) => q.friends.includes(townId));
    const keep = s.el.scrollTop;
    s.el.innerHTML =
      R(`<div class="tHead"><h2${t.name.length > 5 ? ` style="font-size:${t.name.length > 8 ? 1.15 : 1.4}em"` : ''}>${nm(t)}</h2><span class="ar" style="--rc:${r.color}">${R(rb(a.name, a.kana))}</span>${first ? '<span class="stamp">はじめて<br>来た！</span>' : ''}${play ? `<div class="mo"><small>もっている お金</small>${money(S.players[p].money)}</div>` : ''}</div>
      <div class="fact"><span>${R(t.fact)}${t.fest ? `<br>🏮 ${t.fest.m}月は「${R(t.fest.name)}」` : ''}</span>${lm ? `<button class="lmTh" data-lm aria-label="${plain(lm.name)}の しゃしんを 見る"><img src="${photo(townId)}" alt=""></button>` : ''}</div>
      ${fr ? `<p class="tip frT">${fr.icon} ${frBy ? `「${fr.name}」は ${frBy.name}の なかま` : `お店を ぜんぶ 買うと「<b>${fr.name}</b>」が なかまに！`}</p>` : ''}${play && base.length > 1 && left && left < base.length ? `<p class="tip">あと <b>${left}つ</b>で まちの スター！ もうけが 2{倍|ばい}</p>`.replace(/\{([^|]+)\|([^}]+)\}/, '<ruby>$1<rt>$2</rt></ruby>') : ''}
      <div class="shops">${opt.map((o) => shopRow(o)).join('')}</div>${O?.store ? storeH(O.store) : !play && B.stores.has(t.node) && game.H.storeOpen() ? '<p class="tip">💊 この まちには カプセル{屋|や}が あるよ</p>' : ''}
      <div class="row foot">${play ? '<button class="btn red" data-a="leave">つぎへ ▶</button>' : '<button class="btn" data-a="close" data-snd="back">とじる</button>'}</div>`);
    s.el.scrollTop = keep;
  }
  function storeH(st) {
    // カプセル屋：ねだん・おつり・1回に 2つまで・いらない ものは 売れる
    const m = S.players[p].money;
    const full = st.full
      ? 'カプセルが いっぱい（売ると 買える）'
      : st.left
        ? `1回に ${CONFIG.store.max}つまで（あと ${st.left}つ）`
        : 'きょうは もう おしまい';
    return `<h3 class="stH"><span>💊 カプセル{屋|や}さん</span><small>${full}</small>${st.sell.length ? '<button class="btn" data-sellp>売る</button>' : ''}</h3><div class="shops">${st.bag ? `<div class="shop"><span class="ei">🎒</span><div><div class="nm">大きな バッグ</div><div class="nf">カプセルを <b>${st.bag.size}こ</b>まで {持|も}てる（いまは ${game.bagOf(p)}こ）</div></div><button class="btn ${m >= st.bag.price ? 'sun' : ''}" data-bag ${m >= st.bag.price ? '' : 'disabled'}>${money(st.bag.price)}<small>${m >= st.bag.price ? '買う' : 'お金が たりない'}</small></button></div>` : ''}${st.list
      .map((x) => {
        const I = ITEMS[x.id];
        return `<div class="shop"><span class="ei">${I.icon}</span><div><div class="nm">${I.name}</div><div class="nf">${I.text}${x.can ? `<br><span class="calc">${money(m)} − ${money(x.price)} ＝ <b>${money(m - x.price)}</b></span>` : ''}</div></div><button class="btn ${x.can ? 'sun' : ''}" data-cap="${x.id}" ${x.can ? '' : 'disabled'}>${money(x.price)}<small>${x.can ? '買う' : m < x.price ? 'お金が たりない' : '買えない'}</small></button></div>`;
      })
      .join('')}</div>`;
  }
  async function sellPick(st) {
    const w = sheet(
      root,
      `<h2 class="ctr">💊 どれを 売る？</h2><div class="items">${st.sell.map((x) => itemCard(x.id, x.index, false, `<b class="okT">${money(x.price)}</b>で 売れる`)).join('')}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
    );
    return choose(w, '[data-k]', (b) => +b.dataset.k);
  }
  function dreamRow(o) {
    const b = B.shops[o.i];
    const own = o.owner >= 0;
    return `<div class="shop dreamR" style="--c:${own ? COLORS[o.owner] : 'transparent'}"><span class="ei">${b.icon}</span><div><div class="nm">${b.name}</div><div class="nf">1年の もうけ <b>${money(o.income)}</b>。みんなの 青の マスも ${CONFIG.dream.plus}{倍|ばい}に</div></div>${own ? `<div class="ow">${fimg(S.players[o.owner].char, `style="box-shadow:0 0 0 .16em ${COLORS[o.owner]}"`)}</div>` : play ? `<button class="btn ${o.can ? 'red' : ''}" data-buy="${o.i}" ${o.can ? '' : 'disabled'}>${money(o.price)}<small>${o.can ? 'たてる！' : 'お金が たりない'}</small></button>` : `<div class="ow">${money(b.price)}</div>`}</div>`;
  }
  function shopRow(o) {
    if (o.i === tw) return dreamRow(o);
    const b = B.shops[o.i];
    const own = o.owner >= 0;
    const me = play && o.owner === p;
    const sale = play && !own && o.price < b.price;
    const max = o.level >= CONFIG.shop.maxLevel;
    const back = Math.max(1, Math.round(b.price / Math.max(1, b.income)));
    const info = `1年の もうけ <b>${money(o.income)}</b>${!own && play && quizLv > 1 ? `（${back}年で {元|もと}が とれる）` : ''}${b.season?.length ? ` <em>しゅうかく ${months(b.season)}</em>` : ''}${S.news?.id === 'boom' && S.news.cat === b.cat ? ' <em>🔥ブーム</em>' : ''}${o.level && S.shops[o.i].z ? ' <em class="ngT">なおして いる ところ</em>' : ''}`;
    const sell =
      me && o.sell != null ? `<button class="sellB" data-sellshop="${o.i}" data-v="${o.sell}">売る</button>` : '';
    const w = whyShop(B, o.i);
    const wOn = w && heard.has(o.i);
    const ask = w
      ? `<button class="whyB ${wOn ? 'on' : ''}" data-why="${o.i}" aria-expanded="${!!wOn}">なぜ ここ？</button>`
      : '';
    const btn = !own
      ? play
        ? `<button class="btn ${o.can ? 'sun' : ''}" data-buy="${o.i}" ${o.can ? '' : 'disabled'}>${sale ? '🏷️' : ''}${money(o.price)}<small>${o.can ? '買う' : 'お金が たりない'}</small></button>`
        : `<div class="ow">${money(b.price)}</div>`
      : me && !max
        ? `<button class="btn green" data-grow="${o.i}" ${o.can ? '' : 'disabled'}>${money(o.price)}<small>${o.can ? `{育|そだ}てる ⭐${o.level + 1}` : S.pend?.grown?.includes(o.i) ? '{育|そだ}てた！' : 'お金が たりない'}</small></button>`
        : `<div class="ow">${fimg(S.players[o.owner].char, `style="box-shadow:0 0 0 .16em ${COLORS[o.owner]}"`)} ${me ? 'さいこう！' : ''}</div>`;
    return `<div class="shop ${me ? 'mine' : own ? 'other' : ''}" style="--c:${own ? COLORS[o.owner] : 'transparent'}"><span class="ei">${b.icon}</span><div><div class="nm">${R(b.name)} ${own ? '⭐'.repeat(o.level) : ''}</div><div class="nf">${R(info)}${sell}${ask}</div></div>${btn}${wOn ? R(whyBody(w)) : ''}</div>`;
  }
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const go = (v) => {
      const d = done;
      done = null;
      d?.(v);
    };
    if (b.dataset.why) {
      const i = +b.dataset.why;
      if (heard.has(i)) heard.delete(i);
      else tellWhy(i);
      render();
    } else if (b.dataset.buy) {
      const i = +b.dataset.buy;
      heard.clear();
      if (i !== tw) tellWhy(i);
      go({ type: 'buy', shop: i });
    } else if (b.dataset.cap) go({ type: 'capsule', id: b.dataset.cap });
    else if ('sellp' in b.dataset) {
      sellPick(game.options().store).then((i) => {
        if (i != null) go({ type: 'sell', index: i });
      });
    } else if (b.dataset.grow) go({ type: 'grow', shop: +b.dataset.grow });
    else if (b.dataset.sellshop) {
      if (b.dataset.sure) go({ type: 'sellshop', shop: +b.dataset.sellshop });
      else {
        b.dataset.sure = 1;
        b.classList.add('sure');
        b.innerHTML = `${money(+b.dataset.v)}で 本当に 売る？`;
      }
    } else if ('bag' in b.dataset) go({ type: 'bag' });
    else if ('lm' in b.dataset) markPanel(root, game, D, lm);
    else if (b.dataset.a === 'leave') go({ type: 'leave' });
    else if (b.dataset.a === 'close') {
      s.close();
      onClose?.();
    }
  });
  function tellWhy(i) {
    const w = whyShop(B, i);
    if (!w) return;
    heard.clear();
    heard.add(i);
    if (S.players[p]?.human) game.hear(p, i);
    addZ('whys', `${D.id}:${w.key}`);
    onWhy?.(w);
  } // 話を ひらく：ずかんに のこり、クイズに 出る ように なる
  render();
  return {
    render,
    next: () => {
      render();
      return new Promise((r) => {
        done = r;
      });
    },
    close: s.close,
    el: s.el,
  };
}

// ---------- クイズ ----------
const KIND = {
  landmark: 'ランドマークの クイズ',
  shape: '形の クイズ',
  famous: '{名物|めいぶつ}の クイズ',
  capital: 'まちの 名前の クイズ',
  region: 'ばしょの クイズ',
  locate: '地図の クイズ',
  north: '北と 南の クイズ',
  season: 'きせつの クイズ',
  flag: '{国旗|こっき}の クイズ',
  hello: 'あいさつの クイズ',
  why: 'なぜ ここ？ クイズ',
  math: 'お金の 計算',
};
export function quizPanel(root, game, D, q, { why = 'tile', geo, char, name = '', count = '' } = {}) {
  const { B } = game;
  let done = null;
  const art =
    q.shape && geo
      ? shapeSVG(geo.areas[B.areas[q.shape].geo] || [], B.id === 'world')
      : q.flag
        ? `<img class="flagImg" src="${new URL(`../../img/flags/${q.flag}.svg`, import.meta.url).href}" alt="もんだいの {国旗|こっき}">`.replace(
            /\{([^|]+)\|[^}]+\}/,
            '$1',
          )
        : q.photo
          ? `<img class="lmPh" src="${photo(q.photo)}" alt="もんだいの ランドマーク">`
          : q.pins && geo
            ? mapSVG(
                geo,
                q.pins.map((id) => B.towns[id]),
                B.id === 'world',
              )
            : '';
  const s = sheet(
    root,
    `<div class="quiz"><div class="top"><b>${why === 'pest' ? `👛 ${PEST.name}の いたずらを ふせげ！` : `${why === 'cup' ? '🏆 クイズ大会' : `❓ ${R(KIND[q.kind] || 'クイズ')}`}`}</b><span>${count || (char ? `${fimg(char, 'style="width:2em;height:2em;border-radius:50%;vertical-align:middle"')} ${name}` : '')}</span></div>${art}<div class="q">${R(q.text)}</div><div class="chs n${q.choices.length}">${q.choices.map((c, i) => `<button class="ch" data-i="${i}" data-snd="none">${R(c)}</button>`).join('')}</div><div class="after"></div></div>`,
    { cls: 'qz' },
  );
  const pick = (i) => {
    if (!done) return;
    const d = done;
    done = null;
    $$('.ch', s.el).forEach((b) => {
      b.disabled = true;
    });
    d(i);
  };
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) pick(+b.dataset.i);
  });
  return {
    el: s.el,
    close: s.close,
    ask: () =>
      new Promise((r) => {
        done = r;
      }),
    reveal(choice, ok, extra = '') {
      // 答えあわせ：まちがえても「なぜ」を 必ず 見せる
      ok ? SE.right() : SE.wrong();
      $$('.ch', s.el).forEach((b, i) => b.classList.add(i === q.answer ? 'ok' : i === choice ? 'ng' : 'dim'));
      const a = $('.after', s.el);
      a.innerHTML = `<div class="why"><b class="${ok ? 'okT' : 'ngT'}">${ok ? '◎ せいかい！' : 'おしい！'}</b> ${R(q.why)}${extra ? `<br>${extra}` : ''}</div><div class="row"><button class="btn red" data-n>つぎへ ▶</button></div>`;
      s.el.scrollTop = 9999;
      return new Promise((r) => {
        $('[data-n]', a).onclick = r;
      });
    },
  };
}
export function mapSVG(geo, pins, sphere) {
  // 小さい 地図と ピン。世界は 太平洋を まん中に（学校の 地図と 同じ）
  const M = ['①', '②', '③', '④'];
  const sh = (lon) => (sphere && lon < -30 ? lon + 360 : lon);
  const k = sphere ? 1 : 0.81;
  const P = pins.map((t) => [sh(t.lon) * k, -t.lat]);
  const all = sphere
    ? [-26, -76, 330, 58]
    : (() => {
        const x = P.map((p) => p[0]);
        const y = P.map((p) => p[1]);
        const cx = (Math.min(...x) + Math.max(...x)) / 2;
        const cy = (Math.min(...y) + Math.max(...y)) / 2;
        const w = Math.max(9, (Math.max(...x) - Math.min(...x)) * 1.5);
        const h = Math.max(6.4, (Math.max(...y) - Math.min(...y)) * 1.4);
        const W = Math.max(w, h * 1.5);
        return [cx - W / 2, cy - W / 3, cx + W / 2, cy + W / 3];
      })();
  const [x0, y0, x1, y1] = all;
  const W = x1 - x0;
  const H = y1 - y0;
  const d = [];
  for (const ps of Object.values(geo.areas)) {
    for (const poly of ps) {
      const r = poly[0];
      const mid = r.reduce((s, q) => s + q[0], 0) / r.length;
      const add = sphere && mid < -30 ? 360 : 0;
      const put = (o) => d.push(`M${r.map((q) => `${((q[0] + o) * k).toFixed(2)} ${(-q[1]).toFixed(2)}`).join('L')}Z`);
      put(add);
      if (sphere && r.some((q) => q[1] < -78)) put(360);
    }
  }
  const u = W / 100;
  return `<svg class="miniMap" viewBox="${x0} ${y0} ${W} ${H}" role="img" aria-label="地図"><rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="#aee3f7"/><path d="${d.join('')}" fill="#8fd07a" stroke="#fff" stroke-width="${u * 0.22}"/>${P.map(([x, y], i) => `<g><circle cx="${x}" cy="${y}" r="${u * 0.8}" fill="#ff4d5a" stroke="#fff" stroke-width="${u * 0.3}"/><path d="M${x} ${y}l${-u * 1.6} ${-u * 3}h${u * 3.2}Z" fill="#ff4d5a"/><circle cx="${x}" cy="${y - u * 4.4}" r="${u * 2.7}" fill="#ff4d5a" stroke="#fff" stroke-width="${u * 0.35}"/><text x="${x}" y="${y - u * 3.2}" font-size="${u * 3.6}" text-anchor="middle" fill="#fff">${i + 1}</text></g>`).join('')}</svg><p class="mapNo">${M.slice(
    0,
    pins.length,
  )
    .map((m, i) => `${m}＝${i + 1}ばんの ピン`)
    .join('　')}</p>`;
}

// ---------- カプセル（アイテム） ----------
const itemCard = (id, i, dis, note) => {
  const I = ITEMS[id];
  return `<button class="item" data-k="${i}" ${dis ? 'disabled' : ''}><span class="ei">${I.icon}</span><div><b>${R(I.name)}</b><span>${R(I.text)}${note ? `<br>${note}` : ''}</span></div></button>`;
};
const choose = (s, sel, map) =>
  new Promise((ok) =>
    s.el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if ('x' in b.dataset) {
        s.close();
        ok(null);
      } else if (b.matches(sel)) {
        s.close();
        ok(map(b));
      }
    }),
  );
export async function itemsPanel(root, game) {
  // → { id, target?, value?, shop? } か null
  const { S } = game;
  const pl = S.players[S.turn];
  const can = game.options().items || [];
  const s = sheet(
    root,
    `<div class="tHead"><h2>🎒 カプセルの {中身|なかみ}</h2><div class="mo"><small>{持|も}てるのは ${game.bagOf(pl.i)}こまで</small>${pl.items.length}こ</div></div><div class="items">${pl.items.map((id, i) => itemCard(id, i, !can.includes(id), ITEMS[id].auto ? 'じどうで {使|つか}う' : '')).join('') || '<p>まだ 何も {持|も}って いない。💊の マスで もらえるよ</p>'}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
  );
  const id = await choose(s, '[data-k]', (b) => pl.items[+b.dataset.k]);
  if (!id) return null;
  const I = ITEMS[id];
  if (I.value) {
    const v = await pickNumber(root);
    return v ? { id, value: v } : null;
  }
  if (I.town) {
    const n = await pickTown(root, game, game.airTowns(pl.i));
    return n == null ? null : { id, node: n };
  }
  if (I.phone) {
    const sh = await pickPhone(root, game, game.phoneShops(pl.i));
    return sh == null ? null : { id, shop: sh };
  }
  if (I.target) {
    const t = await pickPlayer(
      root,
      S.players.filter(
        (q) =>
          q.i !== pl.i && (!['peek', 'mirror'].includes(id) || q.items.length) && (id !== 'bell' || q.at !== pl.at),
      ),
      I,
    );
    return t == null ? null : { id, target: t };
  }
  if (I.shop) {
    const sh = await pickShop(root, game);
    return sh == null ? null : { id, shop: sh };
  }
  return { id };
}
const pickNumber = (root) =>
  choose(
    sheet(
      root,
      `<h2 class="ctr">🎯 どの 目を 出す？</h2><div class="pick">${[1, 2, 3, 4, 5, 6].map((n) => `<button data-v="${n}">${n}</button>`).join('')}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
    ),
    '[data-v]',
    (b) => +b.dataset.v,
  );
const pickPlayer = (root, list, I, verb = '{使|つか}う') =>
  choose(
    sheet(
      root,
      `<h2 class="ctr">${I.icon} だれに ${verb}？</h2><div class="pick">${list.map((p) => `<button data-v="${p.i}" style="box-shadow:0 0 0 .18em ${COLORS[p.i]}">${fimg(p.char)}${p.name}</button>`).join('')}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
    ),
    '[data-v]',
    (b) => +b.dataset.v,
  );
const X = '<div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>';
const pickTown = (root, game, list) => {
  const { S, B } = game;
  return choose(
    sheet(
      root,
      `<h2 class="ctr">✈️ どの まちへ とぶ？</h2><div class="pick">${list
        .map((n) => {
          const t = B.towns[B.nodes[n].town];
          const free = B.nodes[n].shops.filter((i) => S.shops[i].o < 0).length;
          return `<button data-v="${n}">${nm(t)}<small>${game.goalKnown() ? `🚩まで あと ${game.dist(S.goal, n)}` : R(townN(B.areas[t.area]))}<br>${free ? `買える お店 ${free}` : 'お店は 売り切れ'}</small></button>`;
        })
        .join('')}</div>${X}`,
    ),
    '[data-v]',
    (b) => +b.dataset.v,
  );
};
const pickPhone = (root, game, l) => {
  const { S, B } = game;
  return choose(
    sheet(
      root,
      `<h2 class="ctr">☎️ どの お店を 買う？</h2><div class="shops">${[...l]
        .sort((a, b) => B.shops[b].price - B.shops[a].price)
        .map((i) => {
          const b = B.shops[i];
          return `<div class="shop"><span class="ei">${b.icon}</span><div><div class="nm">${R(b.name)}</div><div class="nf">${nm(B.towns[b.town])}　1年の もうけ <b>${money(game.income(i))}</b></div></div><button class="btn sun" data-v="${i}">${money(game.priceOf(S.turn, i))}</button></div>`;
        })
        .join('')}</div>${X}`,
    ),
    '[data-v]',
    (b) => +b.dataset.v,
  );
};
export const givePanel = async (root, game) => {
  const { S } = game;
  const pl = S.players[S.turn];
  const t = await pickPlayer(
    root,
    S.players.filter((q) => q.i !== pl.i),
    { icon: '🤝' },
    'わける',
  );
  if (t == null) return null;
  const v = await choose(
    sheet(
      root,
      `<h2 class="ctr">🤝 いくら わける？</h2><p class="ctr sub">いま ${money(pl.money)} もって いる</p><div class="pick">${[
        ...new Set([0.1, 0.25, 0.5].map((k) => Math.max(10, Math.floor((pl.money * k) / 100) * 100))),
      ]
        .filter((x) => x <= pl.money)
        .map((x) => `<button data-v="${x}">${money(x)}</button>`)
        .join('')}</div>${X}`,
    ),
    '[data-v]',
    (b) => +b.dataset.v,
  );
  return v ? { type: 'give', target: t, v } : null;
};
const pickShop = (root, game) => {
  const { S, B } = game;
  const l = game
    .shopsOf(S.turn)
    .filter((i) => i !== B.dream && S.shops[i].l < CONFIG.shop.maxLevel)
    .sort((a, b) => B.shops[b].price - B.shops[a].price);
  return choose(
    sheet(
      root,
      `<h2 class="ctr">🔨 どの お店を {育|そだ}てる？</h2><div class="shops">${l
        .map((i) => {
          const b = B.shops[i];
          const t = B.towns[b.town];
          return `<div class="shop"><span class="ei">${b.icon}</span><div><div class="nm">${R(b.name)} ${'⭐'.repeat(S.shops[i].l)}</div><div class="nf">${nm(t)}　もうけ <b>${money(game.income(i))}</b></div></div><button class="btn green" data-v="${i}">{育|そだ}てる</button></div>`;
        })
        .join('')}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
    ),
    '[data-v]',
    (b) => +b.dataset.v,
  );
};
export const discardPanel = (root, game) => {
  const { S } = game;
  return choose(
    sheet(
      root,
      `<h2 class="ctr">カプセルが いっぱい！ 1つ すてよう</h2><div class="items">${S.players[S.turn].items.map((id, i) => itemCard(id, i)).join('')}</div>`,
    ),
    '[data-k]',
    (b) => +b.dataset.k,
  );
};
export function capsulePop(root, id, who) {
  const I = ITEMS[id];
  return sheet(
    root,
    `<div class="capPop"><div class="capBall"><i></i><span>${I.icon}</span></div><h2>${R(I.name)}</h2><p>${R(I.text)}</p>${who ? `<small>${who}が もらった</small>` : ''}</div>`,
    { veil: false, cls: 'cp' },
  );
}

// ---------- けっさん（3月の 終わり） ----------
const okRow = (s, label = 'つぎへ ▶') =>
  new Promise((r) => {
    const w = el(`<div class="row foot"><button class="btn red big">${label}</button></div>`);
    s.el.append(w);
    $('button', w).onclick = () => {
      s.close();
      r();
    };
  });
export function settlePanel(root, game, D, ev) {
  const { S, B } = game;
  const reg = (id) => R(D.regions.find((r) => r.id === id).name);
  const rows = [...ev.rows].sort((a, b) => b.income + b.leadMoney - a.income - a.leadMoney);
  const s = sheet(
    root,
    `<h2 class="ctr">📒 ${ev.year}年目の けっさん</h2><p class="ctr sub">1年間 お店が がんばって もうけた お金が 入るよ</p><div class="rank">${rows
      .map((r) => {
        const p = S.players[r.p];
        const b = r.best >= 0 ? B.shops[r.best] : null;
        return `<div class="rk1 set" style="--c:${COLORS[r.p]}">${fimg(p.char)}<div><span class="hd">${p.name}</span><small>${b ? `いちばんの お店 ${b.icon}${R(b.name)}` : 'お店は まだ ない'}</small>${r.lead.length ? `<small>👑 リーダー：${r.lead.map(reg).join('・')}</small>` : ''}</div><div class="w">＋${money(r.income)}${r.leadMoney ? `<small>👑 リーダー{賞|しょう} ＋${money(r.leadMoney)}</small>`.replace('{賞|しょう}', '<ruby>賞<rt>しょう</rt></ruby>') : ''}${r.bank ? `<small>🐷 ちょきん ＋${money(r.bank)}</small>` : ''}${r.debt ? `<small class="ngT">りし ${money(r.debt)}</small>` : ''}</div></div>`;
      })
      .join('')}</div>`,
  );
  return okRow(s);
}
export function rankPanel(root, game, ev) {
  const { S } = game;
  const s = sheet(
    root,
    `<h2 class="ctr">🏅 ${ev.year}年目が {終|お}わった ところの じゅんい</h2>${rankRows(game, ev.ranking)}${ev.team ? teamBar(ev.team) : ''}<p class="ctr sub"><b>そうしさん</b>＝ もっている お金 ＋ お店の ねだん</p>${chart(S.players, ev.history)}`,
  );
  return okRow(s, ev.last ? 'けっかを 見る ▶' : '{次|つぎ}の 年へ ▶');
}
export const teamBar = (t) =>
  `<div class="teamB"><div><b>🤝 みんなの めあて</b><span>${money(t.sum)} ／ ${money(t.target)}</span></div><i><s style="width:${Math.min(100, (t.sum / t.target) * 100)}%"></s></i></div>`;
export const rankRows = (game, ranking) =>
  `<div class="rank">${ranking
    .map((r, i) => {
      const p = game.S.players[r.p];
      return `<div class="rk1" style="--c:${COLORS[r.p]}"><span class="no">${i + 1}</span>${fimg(p.char)}<div><span class="hd">${p.name}</span><small>お金 ${money(r.money)}・お店 ${r.shops}こ</small></div><div class="w">${money(r.worth)}</div></div>`;
    })
    .join('')}</div>`;

// ---------- もくてきちを くわしく（上の 赤い ところを タップ） ----------
export function goalPanel(root, game, D, { hints } = {}) {
  const { S, B } = game;
  const known = game.goalKnown();
  const t = B.towns[B.nodes[S.goal].town];
  const a = B.areas[t.area];
  const r = D.regions.find((x) => x.id === t.region);
  const lm = (D.landmarks || []).find((l) => l.town === t.id);
  const me = S.players[S.turn];
  const d = game.dist(S.goal, me.at);
  const hum = S.players.filter((p) => p.human && p.ms);
  const six = Math.ceil(d / 6);
  const avg = Math.max(1, Math.round(d / 3.5));
  const race = S.players.map((p) => ({ p, d: game.dist(S.goal, p.at) })).sort((x, y) => x.d - y.d);
  const far = Math.max(...race.map((x) => x.d), 1);
  const body = known
    ? `<div class="tHead"><h2>🚩 ${nm(t)}</h2><span class="ar" style="--rc:${r.color}">${R(townN(a))}</span><div class="mo"><small>一番のりの ごほうび</small>${money(game.prize())}</div></div>
    <div class="fact"><span>${R(t.fact)}<br>${(a.famous || [])
      .slice(0, 3)
      .map((f) => `${f.icon} ${R(f.name)}`)
      .join('　')}</span>${lm ? `<span class="lmTh"><img src="${photo(t.id)}" alt=""></span>` : ''}</div>
    <p class="gpN">${me.name}は あと <b>${d}</b>マス　<small>6が 出つづけたら ${six}回・さいころ 1こなら だいたい ${avg}回</small></p>
    <div class="race">${race.map((x, i) => `<div style="--c:${COLORS[x.p.i]}"><b>${i + 1}</b>${fimg(x.p.char)}<i><s style="left:${100 - (x.d / far) * 100}%"></s></i><span>あと ${x.d}</span></div>`).join('')}</div>`
    : `<h2 class="ctr">🕵️ なぞなぞの もくてきち</h2>${hints()
        .map((h, i) => `<div class="fact pz" data-e="${i + 1}"><span>${R(h)}</span></div>`)
        .join('')}`;
  const s = sheet(
    root,
    `${body}${hum.length ? `<h3>📌 よりみち ミッション</h3>${hum.map((p) => `<div class="msR" style="--c:${COLORS[p.i]}">${fimg(p.char)}<span>${R(msLine(p.ms, B))}</span></div>`).join('')}` : ''}<div class="row"><button class="btn" data-x data-snd="back">とじる</button></div>`,
    { cls: 'gp' },
  );
  if (s.veil) s.veil.onclick = s.close;
  return choose(s, '.none', () => null);
}

// ---------- 空港：行き先と ねだん（きょりで かわる）。→ マスの 番号・とばないなら null ----------
export async function airportPanel(root, game, o) {
  const { S, B } = game;
  const m = S.players[S.turn].money;
  const s = sheet(
    root,
    `<h2 class="ctr">🛫 {空港|くうこう}：どこへ とぶ？</h2><p class="sub ctr">もって いる お金 ${money(m)}${o.now != null ? `　／　もくてきちまで あと ${o.now}マス` : ''}</p><div class="shops">${o.ports
      .map((x) => {
        const t = B.towns[x.town];
        return `<div class="shop"><span class="ei">✈️</span><div><div class="nm">${nm(t)}<small class="ar">${R(rb(B.areas[t.area].name, B.areas[t.area].kana))}</small></div><div class="nf">${x.km.toLocaleString()}km${x.left != null ? `　もくてきちまで あと <b>${x.left}</b>マス` : ''}</div></div><button class="btn ${x.can ? 'sun' : ''}" data-fly="${x.node}" ${x.can ? '' : 'disabled'}>${money(x.price)}<small>${x.can ? 'とぶ' : 'お金が たりない'}</small></button></div>`;
      })
      .join('')}</div><div class="row foot"><button class="btn" data-fly="-1" data-snd="back">とばない</button></div>`,
    { cls: 'port' },
  );
  const v = await choose(s, '[data-fly]', (b) => +b.dataset.fly);
  return v < 0 ? null : v;
}

// ---------- じゃんけん：人は 1人ずつ えらぶ（CPUは じどう）。→ { a, b } ----------
const HAND = [
  ['✊', 'グー'],
  ['✌️', 'チョキ'],
  ['✋', 'パー'],
];
export async function jankenPanel(root, game, p, q, n = 0) {
  const { S } = game;
  const out = {};
  const both = S.players[p].human && S.players[q].human;
  for (const [k, i] of [
    ['a', p],
    ['b', q],
  ]) {
    if (!S.players[i].human) continue;
    const s = sheet(
      root,
      `<div class="jan"><small>${n ? 'あいこで… もう 1回！' : `${S.players[p].name}と ${S.players[q].name}が 出会った！`}</small><h2>${fimg(S.players[i].char, `style="box-shadow:0 0 0 .18em ${COLORS[i]}"`)} ${S.players[i].name}の 手は？</h2>${both ? `<p class="sub">${S.players[i === p ? q : p].name}は、見ないでね 🙈</p>` : ''}<div class="janB">${HAND.map(([e, t], v) => `<button data-h="${v}"><i>${e}</i>${t}</button>`).join('')}</div></div>`,
      { cls: 'janS' },
    );
    out[k] = await choose(s, '[data-h]', (b) => +b.dataset.h);
  }
  return out;
}
export const jankenShow = (root, game, e) => {
  const { S } = game;
  const f = (i, h, w) =>
    `<div class="${w ? 'win' : ''}" style="--c:${COLORS[i]}">${fimg(S.players[i].char)}<i>${HAND[h][0]}</i><b>${S.players[i].name}</b></div>`;
  return sheet(
    root,
    `<div class="jan"><div class="janV">${f(e.p, e.a, e.win === e.p)}<span>VS</span>${f(e.q, e.b, e.win === e.q)}</div><h2>${e.win >= 0 ? `${S.players[e.win].name}の {勝|か}ち！` : e.end ? 'なかよし{賞|しょう}！' : 'あいこ！'}</h2></div>`,
    { veil: false, cls: 'cp janS' },
  );
};
export const cupShow = (root, game, e) => {
  const { S } = game;
  return sheet(
    root,
    `<div class="cupP"><h2>🏆 クイズ大会の けっか</h2>${e.all ? '<p class="okT"><b>ぜんいん せいかい！ みんなに おまけ</b></p>' : ''}<div class="cupR">${e.rows.map((r, i) => `<div class="${r.ok ? 'ok' : 'ng'}" style="--c:${COLORS[r.p]};--d:${i * 0.2}s">${fimg(S.players[r.p].char)}<i>${r.ok ? '◎' : '△'}</i><small>＋${money(r.d)}</small></div>`).join('')}</div></div>`,
    { veil: false, cls: 'cp evs' },
  );
};
export const duelShow = (root, game, e) => {
  const { S, B } = game;
  return sheet(
    root,
    `<div class="cupP"><h2>⚔️ けっせん！ お店を もって スタート</h2><div class="duelR">${e.rows.map((r) => `<div style="--c:${COLORS[r.p]}">${fimg(S.players[r.p].char)}<span>${r.shops.map((i) => `${B.shops[i].icon} ${nm(B.towns[B.shops[i].town])}`).join('　')}</span><b>${money(r.v)}</b></div>`).join('')}</div></div>`,
    { veil: false, cls: 'cp evs' },
  );
};

// ---------- れんしゅうの おわり ----------
export const lessonEnd = (root, how) =>
  new Promise((ok) => {
    // → 'again' か 'title'
    const s = sheet(
      root,
      R(
        `<h2 class="ctr">${how === 'goal' ? '🎉 もくてきちに {着|つ}いた！' : '👏 ここまで できたら バッチリ！'}</h2><div class="how les"><div><b>🎲 さいころ</b>出た 数だけ すすむ。まちには とちゅうでも おりられる</div><div><b>🚩 もくてきち</b>一番のりで 大きな ごほうび。{着|つ}いたら つぎの もくてきちが 出る</div><div><b>🏪 お店</b>買うと、3月に 1年分の もうけが 入る</div></div><p class="ctr sub">さいごに「お金 ＋ お店の ねだん」が 一番 多い 人の {勝|か}ち！</p><div class="row"><button class="btn" data-r="again">もう いちど</button><button class="btn red big" data-r="mode">🚂 本番へ！</button></div>`,
      ),
      { cls: 'les' },
    );
    s.el.onclick = (e) => {
      const b = e.target.closest('[data-r]');
      if (b) {
        s.close();
        ok(b.dataset.r);
      }
    };
  });

// ---------- プレイヤーの ようす ----------
export function playerPanel(root, game, p) {
  const { S, B } = game;
  const pl = S.players[p];
  const own = game.shopsOf(p).sort((a, b) => game.income(b) - game.income(a));
  const inc = own.reduce((s, i) => s + game.income(i), 0);
  const L = Object.entries(game.leaders()).filter(([, v]) => v.p === p).length;
  const s = sheet(
    root,
    `<div class="tHead">${fimg(pl.char, `style="width:3em;height:3em;border-radius:50%;background:#fff;box-shadow:0 0 0 .18em ${COLORS[p]}"`)}<h2>${pl.name}</h2><div class="mo"><small>そうしさん</small>${money(game.worth(p))}</div></div>
    <div class="facts3"><div><small>もっている お金</small><b>${money(pl.money)}</b></div><div><small>1年の もうけ</small><b>${money(inc)}</b></div><div><small>とうちゃく・リーダー</small><b>🚩${pl.arrived}　👑${L}</b></div><div><small>${R('{旅|たび}')}した きょり・スタンプ</small><b>${Math.round(pl.km).toLocaleString('ja-JP')}km　🗾${Object.keys(pl.areas).length}</b></div></div>${pl.ms ? `<p class="msR" style="--c:${COLORS[p]}"><span>📌 ${R(msLine(pl.ms, B))}</span></p>` : ''}
    ${pl.human ? '' : `<p class="sub">すきな お店：${CAT_ICON[CHARS[pl.char].like]} ${R(CAT_NAME[CHARS[pl.char].like])}</p>`}${
      pl.friends.length
        ? `<h3>なかま（${pl.friends.length}）</h3><div class="frL">${pl.friends
            .map((id) => {
              const f = game.H.friendOf(id);
              return `<div><i>${f.icon}</i><b>${R(f.name)}</b><small>${R(powerText(f.pw))}</small></div>`;
            })
            .join('')}</div>`
        : ''
    }${pl.bank ? `<p>🐷 ちょきん <b class="okT">${money(pl.bank)}</b>（けっさんで 2わり ふえる）</p>` : ''}
    <h3>カプセル（${pl.items.length}）</h3><p class="bagL">${pl.items.map((id) => `<span title="">${ITEMS[id].icon}${R(ITEMS[id].name)}</span>`).join('') || 'なし'}</p>
    <h3>お店（${own.length}）</h3><div class="shops two">${
      own
        .map((i) => {
          const b = B.shops[i];
          const t = B.towns[b.town];
          return `<div class="shop mine" style="--c:${COLORS[p]}"><span class="ei">${b.icon}</span><div><div class="nm">${R(b.name)} ${'⭐'.repeat(S.shops[i].l)}</div><div class="nf">${nm(t)}${game.fullTown(b.town, p) ? ' 🌟' : ''}　<b>${money(game.income(i))}</b></div></div></div>`;
        })
        .join('') || '<p>まだ ない</p>'
    }</div><div class="row"><button class="btn" data-x data-snd="back">とじる</button></div>`,
  );
  return choose(s, '.none', () => null);
}

// ---------- メニュー ----------
export const SPEEDS = [
  [0.7, 'ゆっくり'],
  [1, 'ふつう'],
  [1.6, 'はやい'],
  [2.6, 'ビュン！'],
]; // すすむ はやさ（ぜんぶの 番）
export const CPUS = [
  ['same', '見る'],
  ['fast', '早おくり'],
  ['skip', 'とばす'],
];
export const CPU_X = { same: 1, fast: 2, skip: 12 }; // CPUの 番：上の はやさに かける
export const paceRows = (st) =>
  `<div class="opt"><span>すすむ はやさ<small>コマ・文字・えんしゅつの はやさ。{遊|あそ}びながら ⏩でも かえられる</small></span>${seg('pace', SPEEDS, st.pace)}</div><div class="opt"><span>CPUの 番<small>とばす：けっかだけ 見る</small></span>${seg('cpu', CPUS, st.cpu)}</div><div class="opt"><span>えんしゅつ<small>みじかく：せつめいや お{祝|いわ}いを すばやく</small></span>${seg(
    'scene',
    [
      ['full', 'ぜんぶ'],
      ['short', 'みじかく'],
    ],
    st.scene,
  )}</div>`;
export const savePace = (k, v) => {
  setSetting(k, k === 'pace' ? +v : v);
  if (k === 'voice') v === 'off' ? hush() : speak('こんな ふうに 読むよ', v);
};
export const seg = (key, list, cur) =>
  `<div class="seg" data-seg="${key}">${list.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${R(t)}</button>`).join('')}</div>`;
export const onSeg = (root, f) =>
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-seg] button');
    if (!b) return;
    const g = b.parentElement;
    $$('button', g).forEach((x) => x.classList.toggle('on', x === b));
    f(g.dataset.seg, b.dataset.v);
  });
export function volumeRows() {
  const v = volume();
  const L = [
    [0, 'なし'],
    [0.4, '小'],
    [0.7, '中'],
    [1, '大'],
  ];
  const near = (x) => L.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))[0];
  return `<div class="opt"><span>おんがく</span>${seg('music', L, near(v.music))}</div><div class="opt"><span>こうかおん</span>${seg('sfx', L, near(v.sfx))}</div>`;
}
export const onVolume = (k, v) => {
  if (k === 'music' || k === 'sfx') {
    setVolume(k, +v);
    if (k === 'sfx') SE.coin(2);
    return true;
  }
  return false;
};
export const voiceRow = (st) =>
  `<div class="opt"><span>よみ上げ<small>${canSpeak() ? '文を 声で 読む。この きかいに 入って いる 声を {使|つか}う' : 'この きかいでは つかえない'}</small></span>${seg('voice', VOICE, st.voice)}</div>`;
export const tuneRow = (st) =>
  `<div class="opt"><span>{遊|あそ}びの {曲|きょく}<small>ちほうの {曲|きょく}：まわる {場所|ばしょ}で {曲|きょく}が かわる</small></span>${seg(
    'tune',
    [
      ['area', 'ちほうの {曲|きょく}'],
      ['usual', 'いつもの {曲|きょく}'],
    ],
    st.tune,
  )}</div>`;
export const gfxRow = (st) =>
  `<div class="opt"><span>{画質|がしつ}<small>おまかせ：おそい ときは じどうで かるく する</small></span>${seg(
    'gfx',
    [
      ['auto', 'おまかせ'],
      ['light', 'かるい'],
    ],
    st.gfx,
  )}</div>`;
export function menuPanel(root, game, { onSpeed, onPlayer, onYears, onTune, onGfx } = {}) {
  // → 'quit' か null
  const st = settings();
  const s = sheet(
    root,
    `<h2 class="ctr">メニュー</h2>${volumeRows()}${R(paceRows(st))}<div class="opt"><span>道あんない<small>もくてきちに 近づく 道に ⭐を 出す</small></span>${seg(
      'guide',
      [
        ['auto', 'おまかせ'],
        ['on', '出す'],
        ['off', '出さない'],
      ],
      st.guide === true ? 'on' : st.guide === false ? 'auto' : st.guide,
    )}</div>${R(voiceRow(st))}${R(tuneRow(st))}${R(gfxRow(st))}<h3>とちゅうで かえる</h3><div class="opt"><span>長さ</span>${seg(
      'years',
      [...new Set([game.S.year, ...CONFIG.years, game.S.opts.years])]
        .filter((y) => y >= game.S.year)
        .sort((a, b) => a - b)
        .map((y) => [y, `${y}年`]),
      game.S.opts.years,
    )}</div>${game.S.players
      .map(
        (p) =>
          `<div class="opt"><span class="who">${fimg(p.char)} ${p.name}</span>${seg(
            `who${p.i}`,
            [
              ['me', '人'],
              ['cpu', 'CPU'],
            ],
            p.human ? 'me' : 'cpu',
          )}</div>`,
      )
      .join(
        '',
      )}<div class="row"><button class="btn" data-q>タイトルへ もどる<small class="b">じどうで ほぞん ずみ</small></button><button class="btn red" data-x data-snd="back">つづける</button></div>`,
  );
  onSeg(s.el, (k, v) => {
    if (onVolume(k, v)) return;
    if (k === 'years') {
      onYears?.(+v);
      return;
    }
    if (k.startsWith('who')) {
      const i = +k.slice(3);
      if (v === 'cpu' && !game.S.players.some((p) => p.human && p.i !== i)) {
        $$(`[data-seg="${k}"] button`, s.el).forEach((b) => b.classList.toggle('on', b.dataset.v === 'me'));
        return;
      }
      onPlayer?.(i, v === 'me');
      return;
    }
    savePace(k, v);
    if (k === 'tune') onTune?.();
    if (k === 'gfx') onGfx?.();
    if (['pace', 'cpu', 'scene'].includes(k)) onSpeed?.();
  });
  return choose(s, '[data-q]', () => 'quit');
}
export const seasonNote = (m) => {
  const k = SEASON[m - 1];
  return [
    `${SEASON_NAME[0]}：お金の マスは ふつう`,
    `${SEASON_NAME[1]}：<b class="okT">青の マス</b>で たくさん もらえる！`,
    `${SEASON_NAME[2]}：しゅうかくの お店が ふえる`,
    `${SEASON_NAME[3]}：<b class="ngT">赤の マス</b>で 出ていく お金が 大きい`,
  ][k];
};
export { CHARS };
