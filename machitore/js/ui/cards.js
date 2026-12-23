// 出来事のカード：月の絵・ごとうち・なかま・三大めぐり・年のニュース・天気・おみくじ・ことしのできごと。文と見た目だけ（ルールは happenings.js）
import { CONFIG, CATEGORY_NAME, CATEGORY_ICON } from '../config.js';
import { ITEMS } from '../rules/items.js';
import { PLAYER_COLORS } from '../characters.js';
import { FORTUNES } from '../rules/happenings.js';
import { MISSIONS } from '../rules/trip.js';
import { monthArt, MONTH } from './month-art.js';
import { withKana } from '../rules/quiz.js';
import { $, ruby, nameWithKana, faceImage, htmlToElement, money, sheet } from './dom.js';

export const areaName = (a) => withKana(a.name, a.kana);
export const townName = (t) => withKana(t.name, t.kana);
export const regionName = (mapData, id) => mapData.regions.find((r) => r.id === id)?.name || '';
const PW = {
  dice: '3か月に 1回、さいころが 1こ ふえる',
  guard: 'カラッポンの いたずらを ときどき ふせいで くれる',
  gift: 'けっさんの とき、カプセルを くれる',
  quiz: 'クイズの お金が 1.5{倍|ばい}',
  goal: 'もくてきちの ごほうびが ＋15％',
  weather: '{台風|たいふう}や 大雪から お店を {守|まも}って くれる',
};
export const friendPowerText = (pw) =>
  PW[pw] || `${CATEGORY_ICON[pw]} ${CATEGORY_NAME[pw]}の もうけが ＋${Math.round(CONFIG.friend.shop * 100)}％`;
export const LOCAL_EFFECT_TEXT = {
  money: '💰 お金が もらえる',
  capsule: '💊 カプセルが もらえる',
  dice: '🎲 {次|つぎ}の さいころが 1こ ふえる',
  sale: '🏷️ {次|つぎ}に 買う お店が はんがく',
  guard: '🧿 おまもりが もらえる',
};
// よりみちミッションの文（trip.js の種類ごと）
const DIR = { E: '東', W: '西', N: '北', S: '南' };
export const missionText = (m, board) =>
  ({
    areas: () => (board.id === 'world' ? 'ちがう 国を 3つ 通る' : 'ちがう {県|けん}を 3つ 通る'),
    buy: () => `「${CATEGORY_NAME[m.cat]}」の お店を 1つ 買う`,
    cheap: () => `${money(CONFIG.trip.cheap)}までの お店を 2つ 買う`,
    quiz: () => 'クイズに 1回 せいかいする',
    town: () => 'はじめての まち 2つに とまる',
    dir: () => `${townName(board.towns[m.from])}より <b>${DIR[m.w]}</b>の まちに とまる`,
    plus: () => '青の マスに 2回 とまる',
    sprint: () => `1回で ${CONFIG.trip.sprint}マス いじょう すすむ`,
  })[m.k]();
export const missionIcon = (m) => (m.k === 'buy' ? CATEGORY_ICON[m.cat] : MISSIONS[m.k].icon);
export const missionLine = (m, board) =>
  `${missionIcon(m)} ${missionText(m, board)}${m.t > 1 ? `（${m.n}／${m.t}）` : ''}`;
const KINDN = { animal: '{動物|どうぶつ}', master: '名人', person: '{歴史|れきし}の 人' };

// ---------- カードの中身（遊びの中でも、ずかんでも使う） ----------
export const localBody = (e, a, { hot = false, stamp = '' } = {}) =>
  `<div class="ev"><div class="evI"><i>${e.icon}</i>${stamp}</div><div><small class="evT">📍 ${areaName(a)}だけの {出来事|できごと}${hot ? ' <b class="hot">今が {旬|しゅん}！ 2{倍|ばい}</b>' : ''}</small><h2>${e.name}</h2><p>${e.text}</p></div></div>`;
export const friendBody = (f, t, { stamp = '' } = {}) =>
  `<div class="ev fr"><div class="evI"><i>${f.icon}</i>${stamp}</div><div><small class="evT">🐾 ${townName(t)}の なかま（${KINDN[f.kind]}）</small><h2>${f.name}</h2><p>${f.text}</p><p class="pw">✨ ${friendPowerText(f.pw)}</p></div></div>`;
export const trioBody = (t, towns, got) =>
  `<div class="trio"><small class="evT">${t.icon} 三大めぐり</small><h2>${t.name}</h2><div class="tri">${t.towns.map((id, i) => `<div class="${got.includes(id) ? 'on' : ''}"><i>${got.includes(id) ? '✓' : i + 1}</i><b>${t.spots[i]}</b><small>${towns[id] ? townName(towns[id]) : ''}</small></div>`).join('')}</div><p>${t.text}</p></div>`;
const NEWS = {
  boom: (n) => [
    CATEGORY_ICON[n.cat],
    `${CATEGORY_NAME[n.cat]} ブーム！`,
    `この 1年、${CATEGORY_NAME[n.cat]}の もうけが ${CONFIG.news.boom}{倍|ばい}`,
  ],
  expo: (n, board) => [
    '🎪',
    'はくらん会が ひらかれる！',
    `<b>${townName(board.towns[n.town])}</b>へ 行くと、お金と カプセルが もらえる（1人 1回）`,
  ],
  newtrain: () => ['🚄', '新がた {列車|れっしゃ} デビュー！', 'みんな 3か月の 間、さいころが 2こに なる'],
  quizcup: () => ['🎓', 'クイズ大会の 年', 'クイズの マスで もらえる お金が 2{倍|ばい}'],
  capfes: () => ['🎊', 'カプセル まつりの 年', 'カプセルの マスで 2こ もらえる'],
  stars: () => ['🌠', 'ながれ星の 年', '3か月ごとに 星が 5つ おちて くる。ひろうと お金に なる'],
  sale: () => ['🏷️', 'お店の 大売り出し', 'この 1年、お店の ねだんが 1わり引き'],
  bumper: () => ['🌾', '大{豊作|ほうさく}の 年', '「しゅうかく」で もらえる お金が 2{倍|ばい}'],
};
export const newsInfo = (n, board) => NEWS[n.id](n, board);
export const newsBody = (n, board) => {
  const [i, t, x] = newsInfo(n, board);
  return `<div class="news"><div class="newsH">📰 ${n.year}年目の ニュース</div><div class="ev"><div class="evI"><i>${i}</i></div><div><h2>${t}</h2><p>${x}</p></div></div></div>`;
};
export const WEATHER = { typhoon: ['🌀', '{台風|たいふう}'], rain: ['🌧️', '大雨'], snow: ['🌨️', '大雪'] };
export const warnBody = (f, mapData, { ask = '' } = {}) =>
  `<div class="ev"><div class="evI"><i>${WEATHER[f.kind][0]}</i></div><div><small class="evT">📡 天気よほう</small><h2>${f.m}月に ${regionName(mapData, f.region)}へ ${WEATHER[f.kind][1]}？</h2><div class="odds" aria-label="10回に ${f.odds}回">${Array.from({ length: 10 }, (_, i) => `<i class="${i < f.odds ? 'on' : ''}">${i < f.odds ? WEATHER[f.kind][0] : '☀️'}</i>`).join('')}</div><p>10回の うち <b class="ngT">${f.odds}回</b>は 来る 天気。お店が ある 人は、<b>そなえる</b>か えらぼう。${ask}</p></div></div>`;
export const omikujiBody = (state, rows) =>
  `<div class="omi"><h2>⛩️ お正月の おみくじ</h2><div class="omiR">${rows.map((r, i) => `<div style="--c:${PLAYER_COLORS[r.p]};--d:${i * 0.35}s">${faceImage(state.players[r.p].char)}<b class="k${r.k}">${FORTUNES[r.k][0].replace('吉', '<ruby>吉<rt>きち</rt></ruby>')}</b><small>＋${money(r.d)}${r.k === 0 ? '<br>💊 つき' : ''}</small></div>`).join('')}</div></div>`;

// カード：まん中に出して、さわると先へ（待つのは play.js）
export const card = (root, body, cls = '') => (
  $('.mPop', root)?.remove(),
  sheet(root, `<div class="evC">${ruby(body)}</div>`, { veil: false, cls: `cp evs ${cls}` })
);

// 月の絵：右上に小さく出て、じどうで消える（待たせない）
export function monthPop(root, m, note, ms = 2600) {
  $('.mPop', root)?.remove();
  const e = htmlToElement(
    `<div class="mPop">${monthArt(m)}<div><b>${m}月</b> ${ruby(MONTH[m])}${note ? `<small>${ruby(note)}</small>` : ''}</div></div>`,
  );
  root.append(e);
  setTimeout(() => e.classList.add('out'), ms);
  setTimeout(() => e.remove(), ms + 400);
}

// ---------- ことしのできごと（カレンダーをタップ） ----------
export function yearPanel(root, game, mapData) {
  const { state, board } = game;
  const n = state.news;
  const f = state.fc;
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
    const [i, t, x] = newsInfo(n, board);
    rows.push([i, t, x]);
  }
  if (f) {
    rows.push([
      WEATHER[f.kind][0],
      `${f.m}月に ${regionName(mapData, f.region)}へ ${WEATHER[f.kind][1]}が 来るかも`,
      `10回の うち ${f.odds}回 くらい。${f.safe.length ? `そなえた 人：${f.safe.map((p) => state.players[p].name).join('・')}` : 'お店が ある 人は、さいころの 前に「そなえる」が できる'}`,
    ]);
  }
  if (state.rb) {
    rows.push([
      '🌈',
      'にじいろ{列車|れっしゃ}が 走って いる',
      `あと ${state.rb.left}か月で いなく なる。同じ マスを 通ると つかまえられる`,
    ]);
  }
  if (board.dream >= 0) {
    const o = state.shops[board.dream].o;
    rows.push([
      '🗼',
      `ゆめの タワー（${townName(board.towns[board.shops[board.dream].town])}）`,
      o >= 0
        ? `${state.players[o].name}が たてた！ みんなの 青の マスの お金が ${CONFIG.dream.plus}{倍|ばい}`
        : `${money(board.shops[board.dream].price)}で たてられる。たつと みんなの 青の マスの お金が ふえる`,
    ]);
  }
  for (let k = 0; k < state.lines; k++) {
    const e = board.plans[k];
    rows.push([
      { rail: '🛤️', ship: '⛴️', air: '✈️' }[e.type],
      `新しい 道：${townName(board.towns[board.nodes[e.a].town])}〜${townName(board.towns[board.nodes[e.b].town])}`,
      'この {遊|あそ}びの 中だけの 道だよ',
    ]);
  }
  const s = sheet(
    root,
    `<div class="yp"><div class="ypA">${monthArt(state.month)}</div><div><h2>${state.year}年目 ${state.month}月</h2><p class="sub">${ruby(MONTH[state.month])}</p></div></div><div class="ypL">${rows.map(([i, t, x]) => `<div class="fact pz" data-e="${i}"><span><b>${ruby(t)}</b><br>${ruby(x)}</span></div>`).join('')}</div><div class="row"><button class="btn" data-x data-snd="back">とじる</button></div>`,
    { cls: 'ypS' },
  );
  $('[data-x]', s.el).onclick = s.close;
  if (s.veil) s.veil.onclick = s.close;
  return s;
}
export { ITEMS, nameWithKana };
