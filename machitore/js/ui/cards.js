// 出来事の カード：月の 絵・ごとうち・なかま・三大めぐり・年の ニュース・天気・おみくじ・ことしの できごと。文と 見た目だけ（ルールは happenings.js）
import { CONFIG, CAT_NAME, CAT_ICON } from '../config.js';
import { ITEMS } from '../rules/items.js';
import { COLORS } from '../characters.js';
import { LUCK } from '../rules/happenings.js';
import { MS } from '../rules/trip.js';
import { monthArt, MONTH } from './month-art.js';
import { rb } from '../rules/quiz.js';
import { $, R, nm, fimg, el, money, sheet } from './dom.js';

export const areaN = (a) => rb(a.name, a.kana);
export const townN = (t) => rb(t.name, t.kana);
export const regN = (D, id) => D.regions.find((r) => r.id === id)?.name || '';
const PW = {
  dice: '3か月に 1回、さいころが 1こ ふえる',
  guard: 'カラッポンの いたずらを ときどき ふせいで くれる',
  gift: 'けっさんの とき、カプセルを くれる',
  quiz: 'クイズの お金が 1.5{倍|ばい}',
  goal: 'もくてきちの ごほうびが ＋15％',
  weather: '{台風|たいふう}や 大雪から お店を {守|まも}って くれる',
};
export const powerText = (pw) =>
  PW[pw] || `${CAT_ICON[pw]} ${CAT_NAME[pw]}の もうけが ＋${Math.round(CONFIG.friend.shop * 100)}％`;
export const DO = {
  money: '💰 お金が もらえる',
  capsule: '💊 カプセルが もらえる',
  dice: '🎲 {次|つぎ}の さいころが 1こ ふえる',
  sale: '🏷️ {次|つぎ}に 買う お店が はんがく',
  guard: '🧿 おまもりが もらえる',
};
// よりみちミッションの 文（trip.js の 種類ごと）
const DIR = { E: '東', W: '西', N: '北', S: '南' };
export const msText = (m, B) =>
  ({
    areas: () => (B.id === 'world' ? 'ちがう 国を 3つ 通る' : 'ちがう {県|けん}を 3つ 通る'),
    buy: () => `「${CAT_NAME[m.cat]}」の お店を 1つ 買う`,
    cheap: () => `${money(CONFIG.trip.cheap)}までの お店を 2つ 買う`,
    quiz: () => 'クイズに 1回 せいかいする',
    town: () => 'はじめての まち 2つに とまる',
    dir: () => `${townN(B.towns[m.from])}より <b>${DIR[m.w]}</b>の まちに とまる`,
    plus: () => '青の マスに 2回 とまる',
    sprint: () => `1回で ${CONFIG.trip.sprint}マス いじょう すすむ`,
  })[m.k]();
export const msIcon = (m) => (m.k === 'buy' ? CAT_ICON[m.cat] : MS[m.k].icon);
export const msLine = (m, B) => `${msIcon(m)} ${msText(m, B)}${m.t > 1 ? `（${m.n}／${m.t}）` : ''}`;
const KINDN = { animal: '{動物|どうぶつ}', master: '名人', person: '{歴史|れきし}の 人' };

// ---------- カードの 中身（遊びの 中でも、ずかんでも 使う） ----------
export const localBody = (e, a, { hot = false, stamp = '' } = {}) =>
  `<div class="ev"><div class="evI"><i>${e.icon}</i>${stamp}</div><div><small class="evT">📍 ${areaN(a)}だけの {出来事|できごと}${hot ? ' <b class="hot">今が {旬|しゅん}！ 2{倍|ばい}</b>' : ''}</small><h2>${e.name}</h2><p>${e.text}</p></div></div>`;
export const friendBody = (f, t, { stamp = '' } = {}) =>
  `<div class="ev fr"><div class="evI"><i>${f.icon}</i>${stamp}</div><div><small class="evT">🐾 ${townN(t)}の なかま（${KINDN[f.kind]}）</small><h2>${f.name}</h2><p>${f.text}</p><p class="pw">✨ ${powerText(f.pw)}</p></div></div>`;
export const trioBody = (t, towns, got) =>
  `<div class="trio"><small class="evT">${t.icon} 三大めぐり</small><h2>${t.name}</h2><div class="tri">${t.towns.map((id, i) => `<div class="${got.includes(id) ? 'on' : ''}"><i>${got.includes(id) ? '✓' : i + 1}</i><b>${t.spots[i]}</b><small>${towns[id] ? townN(towns[id]) : ''}</small></div>`).join('')}</div><p>${t.text}</p></div>`;
const NEWS = {
  boom: (n) => [
    CAT_ICON[n.cat],
    `${CAT_NAME[n.cat]} ブーム！`,
    `この 1年、${CAT_NAME[n.cat]}の もうけが ${CONFIG.news.boom}{倍|ばい}`,
  ],
  expo: (n, B) => [
    '🎪',
    'はくらん会が ひらかれる！',
    `<b>${townN(B.towns[n.town])}</b>へ 行くと、お金と カプセルが もらえる（1人 1回）`,
  ],
  newtrain: () => ['🚄', '新がた {列車|れっしゃ} デビュー！', 'みんな 3か月の 間、さいころが 2こに なる'],
  quizcup: () => ['🎓', 'クイズ大会の 年', 'クイズの マスで もらえる お金が 2{倍|ばい}'],
  capfes: () => ['🎊', 'カプセル まつりの 年', 'カプセルの マスで 2こ もらえる'],
  stars: () => ['🌠', 'ながれ星の 年', '3か月ごとに 星が 5つ おちて くる。ひろうと お金に なる'],
  sale: () => ['🏷️', 'お店の 大売り出し', 'この 1年、お店の ねだんが 1わり引き'],
  bumper: () => ['🌾', '大{豊作|ほうさく}の 年', '「しゅうかく」で もらえる お金が 2{倍|ばい}'],
};
export const newsInfo = (n, B) => NEWS[n.id](n, B);
export const newsBody = (n, B) => {
  const [i, t, x] = newsInfo(n, B);
  return `<div class="news"><div class="newsH">📰 ${n.year}年目の ニュース</div><div class="ev"><div class="evI"><i>${i}</i></div><div><h2>${t}</h2><p>${x}</p></div></div></div>`;
};
export const WX = { typhoon: ['🌀', '{台風|たいふう}'], rain: ['🌧️', '大雨'], snow: ['🌨️', '大雪'] };
export const warnBody = (f, D, { ask = '' } = {}) =>
  `<div class="ev"><div class="evI"><i>${WX[f.kind][0]}</i></div><div><small class="evT">📡 天気よほう</small><h2>${f.m}月に ${regN(D, f.region)}へ ${WX[f.kind][1]}？</h2><div class="odds" aria-label="10回に ${f.odds}回">${Array.from({ length: 10 }, (_, i) => `<i class="${i < f.odds ? 'on' : ''}">${i < f.odds ? WX[f.kind][0] : '☀️'}</i>`).join('')}</div><p>10回の うち <b class="ngT">${f.odds}回</b>は 来る 天気。お店が ある 人は、<b>そなえる</b>か えらぼう。${ask}</p></div></div>`;
export const omikujiBody = (S, rows) =>
  `<div class="omi"><h2>⛩️ お正月の おみくじ</h2><div class="omiR">${rows.map((r, i) => `<div style="--c:${COLORS[r.p]};--d:${i * 0.35}s">${fimg(S.players[r.p].char)}<b class="k${r.k}">${LUCK[r.k][0].replace('吉', '<ruby>吉<rt>きち</rt></ruby>')}</b><small>＋${money(r.d)}${r.k === 0 ? '<br>💊 つき' : ''}</small></div>`).join('')}</div></div>`;

// カード：まん中に 出して、さわると 先へ（待つのは play.js）
export const card = (root, body, cls = '') => (
  $('.mPop', root)?.remove(),
  sheet(root, `<div class="evC">${R(body)}</div>`, { veil: false, cls: `cp evs ${cls}` })
);

// 月の 絵：右上に 小さく 出て、じどうで 消える（待たせない）
export function monthPop(root, m, note, ms = 2600) {
  $('.mPop', root)?.remove();
  const e = el(
    `<div class="mPop">${monthArt(m)}<div><b>${m}月</b> ${R(MONTH[m])}${note ? `<small>${R(note)}</small>` : ''}</div></div>`,
  );
  root.append(e);
  setTimeout(() => e.classList.add('out'), ms);
  setTimeout(() => e.remove(), ms + 400);
}

// ---------- ことしの できごと（カレンダーを タップ） ----------
export function yearPanel(root, game, D) {
  const { S, B } = game;
  const n = S.news;
  const f = S.fc;
  const tm = game.team();
  const rows = [];
  if (tm) {
    rows.push([
      '🤝',
      `みんなの めあて ${money(tm.target)}`,
      `いま ${money(tm.sum)}（${Math.min(100, Math.floor((tm.sum / tm.target) * 100))}％）`,
    ]);
  }
  if (n) {
    const [i, t, x] = newsInfo(n, B);
    rows.push([i, t, x]);
  }
  if (f) {
    rows.push([
      WX[f.kind][0],
      `${f.m}月に ${regN(D, f.region)}へ ${WX[f.kind][1]}が 来るかも`,
      `10回の うち ${f.odds}回 くらい。${f.safe.length ? `そなえた 人：${f.safe.map((p) => S.players[p].name).join('・')}` : 'お店が ある 人は、さいころの 前に「そなえる」が できる'}`,
    ]);
  }
  if (S.rb) {
    rows.push([
      '🌈',
      'にじいろ{列車|れっしゃ}が 走って いる',
      `あと ${S.rb.left}か月で いなく なる。同じ マスを 通ると つかまえられる`,
    ]);
  }
  if (B.dream >= 0) {
    const o = S.shops[B.dream].o;
    rows.push([
      '🗼',
      `ゆめの タワー（${townN(B.towns[B.shops[B.dream].town])}）`,
      o >= 0
        ? `${S.players[o].name}が たてた！ みんなの 青の マスの お金が ${CONFIG.dream.plus}{倍|ばい}`
        : `${money(B.shops[B.dream].price)}で たてられる。たつと みんなの 青の マスの お金が ふえる`,
    ]);
  }
  for (let k = 0; k < S.lines; k++) {
    const e = B.plans[k];
    rows.push([
      { rail: '🛤️', ship: '⛴️', air: '✈️' }[e.type],
      `新しい 道：${townN(B.towns[B.nodes[e.a].town])}〜${townN(B.towns[B.nodes[e.b].town])}`,
      'この {遊|あそ}びの 中だけの 道だよ',
    ]);
  }
  const s = sheet(
    root,
    `<div class="yp"><div class="ypA">${monthArt(S.month)}</div><div><h2>${S.year}年目 ${S.month}月</h2><p class="sub">${R(MONTH[S.month])}</p></div></div><div class="ypL">${rows.map(([i, t, x]) => `<div class="fact pz" data-e="${i}"><span><b>${R(t)}</b><br>${R(x)}</span></div>`).join('')}</div><div class="row"><button class="btn" data-x data-snd="back">とじる</button></div>`,
    { cls: 'ypS' },
  );
  $('[data-x]', s.el).onclick = s.close;
  if (s.veil) s.veil.onclick = s.close;
  return s;
}
export { ITEMS, nm };
