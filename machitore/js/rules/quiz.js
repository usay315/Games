// クイズをデータから作る（画面なし）。問題はその場で作るので、データを足せばクイズもふえる
// ・quizLv：1（2年生くらい）・2（4年生くらい）・3（おとな）。人ごとにちがう（いっしょに遊んでも公平）
// ・まえにまちがえた問題（weak）は出やすい（思い出すほどおぼえる）。同じ遊びの中では、なるべくくり返さない
// ・返すもの：{ key, kind, text, choices: [文], answer: 番号, why: せつめい, shape?/flag?/pins?/photo? }
import { nextRandom, pickOne, shuffle, randomInt } from './random.js';
import { CONFIG, formatMoney } from '../config.js';
import { storyByKey } from './shop-stories.js';

export const withKana = (name, kana) => (/^[ァ-ヶー・ぁ-んA-Za-z. ]+$/.test(name) ? name : `{${name}|${kana}}`);
const plain = (s) => String(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
const nChoice = (lv) => (lv >= 3 ? 4 : 3);

function make(state, lv, kind, key, text, right, wrongs, why, extra = {}) {
  const w = [];
  for (const x of shuffle(state, wrongs)) if (x !== right && !w.includes(x)) w.push(x);
  if (w.length < nChoice(lv) - 1) return null;
  const choices = shuffle(state, [right, ...w.slice(0, nChoice(lv) - 1)]);
  return { key, kind, text, choices, answer: choices.indexOf(right), why, ...extra };
}

const G = {
  // {県|けん}の形
  shape(board, state, lv, areas) {
    const a = pickOne(state, areas);
    const near = board.mapData.areas.filter((x) => x.region === a.region && x !== a);
    const all = board.mapData.areas.filter((x) => x !== a);
    return make(
      state,
      lv,
      'shape',
      `shape:${a.id}`,
      board.id === 'world' ? 'この 形の 国は どこ？' : 'この 形の {都道府県|とどうふけん}は どこ？',
      withKana(a.name, a.kana),
      (lv >= 2 && near.length > 3 ? near : all).map((x) => withKana(x.name, x.kana)),
      `${withKana(a.name, a.kana)}の 形だよ`,
      { shape: a.id },
    );
  },
  // 有名なもの→どこ？
  famous(board, state, lv, areas) {
    const a = pickOne(state, areas);
    const f = pickOne(state, a.famous);
    const nm = plain(f.name);
    const has = (x) =>
      x.famous.some((y) => plain(y.name).includes(nm) || nm.includes(plain(y.name))) ||
      board.mapData.towns.some((t) => t.area === x.id && t.shops.some((s) => plain(s[1]).includes(nm.slice(0, 3))));
    const others = board.mapData.areas.filter((x) => x !== a && !has(x)).map((x) => withKana(x.name, x.kana));
    const q = f.top
      ? `とれる 数や 作る 数が ${board.id === 'world' ? '{世界|せかい}一' : '日本一'}`
      : '{名物|めいぶつ}で 知られる';
    return make(
      state,
      lv,
      'famous',
      `famous:${a.id}:${nm}`,
      `${f.icon} 「${f.name}」${f.top ? `の ${q}なのは どこ？` : `が ${q}のは どこ？`}`,
      withKana(a.name, a.kana),
      others,
      `${f.icon} ${f.name}は ${withKana(a.name, a.kana)}の ${f.top ? '一番の じまん！' : '{名物|めいぶつ}だよ'}`,
    );
  },
  capital(board, state, lv, areas) {
    const w = board.id === 'world';
    const c = w
      ? areas
      : areas.filter((a) => lv < 2 || plain(a.capital).replace(/[市区]$/, '') !== a.name.replace(/[都府県]$/, ''));
    const a = pickOne(state, c.length ? c : areas);
    const cap = (x) => withKana(x.capital, x.capitalKana);
    const same = board.mapData.areas.filter((x) => x !== a && x.region === a.region);
    const pool = lv >= 2 && same.length > 4 ? same : board.mapData.areas.filter((x) => x !== a);
    return make(
      state,
      lv,
      'capital',
      `capital:${a.id}`,
      w
        ? `${withKana(a.name, a.kana)}の {首都|しゅと}は どこ？`
        : `${withKana(a.name, a.kana)}の {県庁|けんちょう}が ある まちは どこ？`,
      cap(a),
      pool.map(cap),
      `${withKana(a.name, a.kana)}の ${w ? '{首都|しゅと}' : '{県庁|けんちょう}'}は ${cap(a)}`,
    );
  },
  region(board, state, lv, areas) {
    const a = pickOne(state, areas);
    const R = board.mapData.regions;
    const r = R.find((x) => x.id === a.region);
    const w = board.id === 'world';
    return make(
      state,
      lv,
      'region',
      `region:${a.id}`,
      `${withKana(a.name, a.kana)}は どの ${w ? '{州|しゅう}（大きな {陸|りく}の グループ）' : '{地方|ちほう}'}に ある？`,
      r.name,
      R.filter((x) => x !== r).map((x) => x.name),
      `${withKana(a.name, a.kana)}は ${r.name}に あるよ`,
    );
  },
  // 地図のピンから場所をえらぶ（見るだけでなく「思い出す」）
  locate(board, state, lv) {
    const T = board.townIds.map((t) => board.towns[t]).filter((t) => !t.mine);
    const t = pickOne(state, T);
    const far = T.filter(
      (x) =>
        x.area !== t.area &&
        Math.hypot(x.lat - t.lat, x.lon - t.lon) > (board.id === 'world' ? (lv > 1 ? 14 : 30) : lv > 1 ? 2.2 : 4),
    );
    const near =
      lv > 1
        ? far
            .sort((a, b) => Math.hypot(a.lat - t.lat, a.lon - t.lon) - Math.hypot(b.lat - t.lat, b.lon - t.lon))
            .slice(0, 10)
        : far;
    const w = shuffle(state, near).slice(0, nChoice(lv) - 1);
    if (w.length < 2) return null;
    const pins = shuffle(state, [t, ...w]);
    const M = ['①', '②', '③', '④'];
    const a = board.areas[t.area];
    return {
      key: `locate:${t.id}`,
      kind: 'locate',
      text: `${withKana(t.name, t.kana)}は 地図の どこ？`,
      choices: pins.map((_, i) => M[i]),
      answer: pins.indexOf(t),
      why: `${withKana(t.name, t.kana)}は ${withKana(a.name, a.kana)}に あるよ`,
      pins: pins.map((x) => x.id),
    };
  },
  north(board, state, lv) {
    const T = shuffle(
      state,
      board.townIds.map((t) => board.towns[t]).filter((t) => !t.mine),
    );
    const out = [];
    const gap = board.id === 'world' ? 9 : lv > 1 ? 0.7 : 1.5;
    for (const t of T) {
      if (out.every((o) => Math.abs(o.lat - t.lat) >= gap && o.area !== t.area)) out.push(t);
      if (out.length === nChoice(lv)) break;
    }
    if (out.length < 3) return null;
    const N = nextRandom(state) < 0.6;
    const s = [...out].sort((a, b) => (N ? b.lat - a.lat : a.lat - b.lat));
    const nm = (t) => withKana(t.name, t.kana);
    return make(
      state,
      lv,
      'north',
      `north:${s[0].id}:${N}`,
      `いちばん ${N ? '北' : '南'}に ある まちは どこ？`,
      nm(s[0]),
      s.slice(1).map(nm),
      `${N ? '北' : '南'}から じゅんに ${s.map(nm).join('・')}`,
    );
  },
  season(board, state, lv) {
    const NAME = ['{春|はる}', '夏', '秋', '冬'];
    const of = (m, south) => {
      const k = m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3;
      return south ? (k + 2) % 4 : k;
    };
    if (board.id === 'world') return null;
    const c = board.shops.filter((s) => s.season && s.cat === 'farm' && new Set(s.season.map((m) => of(m))).size === 1);
    if (!c.length) return null;
    const s = pickOne(state, c);
    const t = board.towns[s.town];
    const k = of(s.season[0]);
    return make(
      state,
      lv,
      'season',
      `season:${s.town}:${plain(s.name)}`,
      `${s.icon} ${withKana(t.name, t.kana)}の「${s.name}」。しゅうかくが 多い きせつは？`,
      NAME[k],
      NAME.filter((_, i) => i !== k),
      `${s.icon} ${s.season.map((m) => `${m}月`).join('・')}が しゅうかくの {時期|じき}。この 月に お店を {持|も}っていると お金が 入るよ`,
    );
  },
  // ランドマークの写真→どこ？（専用の 3D があるところだけ）
  landmark(board, state, lv, areas) {
    const all = (board.mapData.landmarks || []).filter((l) => board.towns[l.town]);
    const here = all.filter((l) => areas.some((a) => a.id === board.towns[l.town].area));
    if (!all.length) return null;
    const m = pickOne(state, here.length ? here : all);
    const t = board.towns[m.town];
    const a = board.areas[t.area];
    const w = board.id === 'world';
    const o = board.mapData.areas.filter((x) => x !== a);
    const near = o.filter((x) => x.region === a.region);
    const nm = (x) => withKana(x.name, x.kana);
    return make(
      state,
      lv,
      'landmark',
      `landmark:${a.id}`,
      w ? 'この ランドマークが ある 国は どこ？' : 'この ランドマークが ある {都道府県|とどうふけん}は どこ？',
      nm(a),
      (lv >= 2 && near.length > 3 ? near : o).map(nm),
      `${m.name}。${nm(a)}の ${withKana(t.name, t.kana)}の となりに 立って いるよ（この ゲームの 地図では）`,
      { photo: m.town },
    );
  },
  // お店の「なぜここ？」：この遊びで話を聞いたお店からだけ出る（まえにまちがえた話は、聞いていなくてももう一度）
  why(board, state, lv, areas, pl, key) {
    const c = key ? [key] : (pl?.why || []).filter((k) => !state.asked.includes(`why:${k}`));
    const w = c.length ? storyByKey(board, pickOne(state, c)) : null;
    if (!w) return null;
    const b = board.shops[w.i];
    const t = board.towns[w.town];
    return make(
      state,
      1,
      'why',
      `why:${w.key}`,
      `${b.icon} ${withKana(t.name, t.kana)}の「${b.name}」。なぜ ここに ある？`,
      w.right,
      w.wrong,
      w.text,
    );
  },
  // 国旗・あいさつ・ちかさ（世界）
  flag(board, state, lv, areas) {
    if (board.id !== 'world') return null;
    const a = pickOne(state, areas);
    const same = board.mapData.areas.filter((x) => x !== a && (lv < 2 || x.region === a.region));
    return make(
      state,
      lv,
      'flag',
      `flag:${a.id}`,
      'この {国旗|こっき}は どこの 国？',
      withKana(a.name, a.kana),
      same.map((x) => withKana(x.name, x.kana)),
      `${withKana(a.name, a.kana)}の {国旗|こっき}だよ`,
      { flag: a.iso2 },
    );
  },
  hello(board, state, lv, areas) {
    if (board.id !== 'world') return null;
    const c = areas.filter(
      (a) => a.hello && board.mapData.areas.filter((x) => x.hello?.text === a.hello.text).length < 4,
    );
    const a = pickOne(state, c.length ? c : areas);
    const others = board.mapData.areas
      .filter((x) => x.hello.text !== a.hello.text && x.hello.lang !== a.hello.lang)
      .map((x) => withKana(x.name, x.kana));
    return make(
      state,
      lv,
      'hello',
      `hello:${a.id}`,
      `「${a.hello.text}」は どこの 国の「こんにちは」？`,
      withKana(a.name, a.kana),
      others,
      `${a.hello.lang}の あいさつだよ`,
    );
  },
  // 算数：お店のもとがとれる年・のこりのお金・大きい数
  payback(board, state, lv) {
    const y = lv > 1 ? pickOne(state, [3, 4, 5, 6, 8]) : randomInt(state, 2, 5);
    const inc = lv > 1 ? pickOne(state, [150, 250, 400, 600, 1200, 2500]) : randomInt(state, 2, 9) * 10;
    const p = inc * y;
    const near = [y - 1, y + 1, y + 2, y * 2].filter((v) => v > 0 && v !== y);
    return make(
      state,
      lv,
      'math',
      `payback:${inc}:${y}`,
      `${formatMoney(p)}の お店を 買うと、毎年 ${formatMoney(inc)} もうかる。何年で 元が とれる？`,
      `${y}年`,
      near.map((v) => `${v}年`),
      `${inc} × ${y} ＝ ${p} だから ${y}年`,
    );
  },
  rest(board, state, lv) {
    const u = lv > 1 ? 50 : 100;
    const a = randomInt(state, 5, 9) * 100 + (lv > 1 ? randomInt(state, 1, 9) * 1000 : 0);
    const b = u * randomInt(state, 1, Math.floor((a - u) / u) > 20 ? 20 : Math.floor((a - u) / u));
    const r = a - b;
    return make(
      state,
      lv,
      'math',
      `rest:${a}:${b}`,
      `${formatMoney(a)} もっていて、${formatMoney(b)}の お店を 買うと のこりは？`,
      formatMoney(r),
      [r + 100, r - 100, r + 2 * u, a + b].filter((v) => v > 0).map((v) => formatMoney(v)),
      `${a} − ${b} ＝ ${r}`,
    );
  },
  big(board, state, lv) {
    const v =
      lv > 1
        ? shuffle(state, [
            randomInt(state, 10001, 19999),
            randomInt(state, 9001, 9999),
            randomInt(state, 2, 9) * 10000,
            randomInt(state, 1000, 8999),
            randomInt(state, 101, 999) * 100,
          ]).slice(0, nChoice(lv))
        : shuffle(state, [
            randomInt(state, 1001, 1999),
            randomInt(state, 2001, 2999),
            randomInt(state, 901, 999),
            randomInt(state, 1100, 1190),
            randomInt(state, 3001, 9000),
          ]).slice(0, 3);
    if (new Set(v).size < v.length) return null;
    const m = Math.max(...v);
    return make(
      state,
      lv,
      'math',
      `big:${m}`,
      'いちばん 大きい お金は どれ？',
      formatMoney(m),
      v.filter((x) => x !== m).map((x) => formatMoney(x)),
      `大きい じゅんに ${[...v]
        .sort((x, y) => y - x)
        .map((x) => formatMoney(x))
        .join('・')}`,
    );
  },
};
// レベルごとの出やすさ
const MIX = {
  japan: {
    1: { famous: 4, landmark: 3, shape: 2, locate: 3, region: 1, north: 2, season: 2, payback: 1, rest: 2, big: 2 },
    2: {
      famous: 4,
      landmark: 2,
      shape: 3,
      locate: 3,
      capital: 3,
      region: 2,
      north: 2,
      season: 2,
      payback: 2,
      rest: 1,
      big: 1,
    },
    3: { famous: 4, landmark: 1, shape: 4, locate: 3, capital: 4, north: 3, season: 2, payback: 1 },
  },
  world: {
    1: { flag: 5, landmark: 3, locate: 3, famous: 3, region: 2, hello: 2, rest: 2, big: 2 },
    2: { flag: 4, landmark: 2, capital: 2, locate: 3, famous: 3, region: 2, hello: 2, shape: 2, north: 1, payback: 2 },
    3: { flag: 4, landmark: 1, capital: 5, locate: 3, famous: 3, shape: 3, hello: 2, north: 2 },
  },
};
export function createQuiz(board, state, pl, only = null) {
  const lv = pl.quizLv || 2;
  const mix = MIX[board.id][lv];
  const inBoard = [...new Set(board.townIds.map((t) => board.towns[t].area))].map((a) => board.areas[a]);
  // まえにまちがえた問題：3回に 1回は、そこから
  const weak = (pl.weak || []).filter((k) => !state.asked.includes(k));
  const wk = !only && weak.length && nextRandom(state) < 0.34 ? pickOne(state, weak) : null;
  if (!only && !wk && pl.why?.length && nextRandom(state) < CONFIG.why.quiz) {
    const q = G.why(board, state, lv, inBoard, pl);
    if (q) return q;
  }
  for (let t = 0; t < 40; t++) {
    let kind = only || Object.keys(mix)[0];
    let areas = inBoard;
    if (wk && t < 6) {
      const [k, id] = wk.split(':');
      if (k === 'why') {
        const q = G.why(board, state, lv, areas, pl, wk.slice(4));
        if (q) return q;
        continue;
      }
      if (G[k]) {
        kind = k;
        const a = inBoard.find((x) => x.id === id);
        if (a) areas = [a];
      }
    } else if (!only) {
      let r = nextRandom(state) * Object.values(mix).reduce((s, v) => s + v, 0);
      for (const [k, w] of Object.entries(mix)) {
        r -= w;
        if (r < 0) {
          kind = k;
          break;
        }
      }
    }
    const q = G[kind]?.(board, state, lv, areas, pl);
    if (q && q.answer >= 0 && (t > 25 || !state.asked.includes(q.key))) return q;
  }
  return G.big(board, state, 1) || G.rest(board, state, 1);
}
export const QUIZ_KINDS = Object.keys(G);
