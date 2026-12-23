// クイズを データから 作る（画面なし）。問題は その場で 作るので、データを 足せば クイズも ふえる
// ・quizLv：1（2年生くらい）・2（4年生くらい）・3（おとな）。人ごとに ちがう（いっしょに 遊んでも 公平）
// ・まえに まちがえた 問題（weak）は 出やすい（思い出す ほど おぼえる）。同じ 遊びの 中では、なるべく くり返さない
// ・返す もの：{ key, kind, text, choices: [文], answer: 番号, why: せつめい, shape?/flag?/pins?/photo? }
import { next, pick, shuffle, int } from './random.js';
import { CONFIG, yen } from '../config.js';
import { whyKey } from './shop-stories.js';

export const rb = (name, kana) => (/^[ァ-ヶー・ぁ-んA-Za-z. ]+$/.test(name) ? name : `{${name}|${kana}}`);
const plain = (s) => String(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
const nChoice = (lv) => (lv >= 3 ? 4 : 3);

function make(S, lv, kind, key, text, right, wrongs, why, extra = {}) {
  const w = [];
  for (const x of shuffle(S, wrongs)) if (x !== right && !w.includes(x)) w.push(x);
  if (w.length < nChoice(lv) - 1) return null;
  const choices = shuffle(S, [right, ...w.slice(0, nChoice(lv) - 1)]);
  return { key, kind, text, choices, answer: choices.indexOf(right), why, ...extra };
}

const G = {
  // {県|けん}の 形
  shape(B, S, lv, areas) {
    const a = pick(S, areas);
    const near = B.D.areas.filter((x) => x.region === a.region && x !== a);
    const all = B.D.areas.filter((x) => x !== a);
    return make(
      S,
      lv,
      'shape',
      `shape:${a.id}`,
      B.id === 'world' ? 'この 形の 国は どこ？' : 'この 形の {都道府県|とどうふけん}は どこ？',
      rb(a.name, a.kana),
      (lv >= 2 && near.length > 3 ? near : all).map((x) => rb(x.name, x.kana)),
      `${rb(a.name, a.kana)}の 形だよ`,
      { shape: a.id },
    );
  },
  // 有名な もの → どこ？
  famous(B, S, lv, areas) {
    const a = pick(S, areas);
    const f = pick(S, a.famous);
    const nm = plain(f.name);
    const has = (x) =>
      x.famous.some((y) => plain(y.name).includes(nm) || nm.includes(plain(y.name))) ||
      B.D.towns.some((t) => t.area === x.id && t.shops.some((s) => plain(s[1]).includes(nm.slice(0, 3))));
    const others = B.D.areas.filter((x) => x !== a && !has(x)).map((x) => rb(x.name, x.kana));
    const q = f.top
      ? `とれる 数や 作る 数が ${B.id === 'world' ? '{世界|せかい}一' : '日本一'}`
      : '{名物|めいぶつ}で 知られる';
    return make(
      S,
      lv,
      'famous',
      `famous:${a.id}:${nm}`,
      `${f.icon} 「${f.name}」${f.top ? `の ${q}なのは どこ？` : `が ${q}のは どこ？`}`,
      rb(a.name, a.kana),
      others,
      `${f.icon} ${f.name}は ${rb(a.name, a.kana)}の ${f.top ? '一番の じまん！' : '{名物|めいぶつ}だよ'}`,
    );
  },
  capital(B, S, lv, areas) {
    const w = B.id === 'world';
    const c = w
      ? areas
      : areas.filter((a) => lv < 2 || plain(a.capital).replace(/[市区]$/, '') !== a.name.replace(/[都府県]$/, ''));
    const a = pick(S, c.length ? c : areas);
    const cap = (x) => rb(x.capital, x.capitalKana);
    const same = B.D.areas.filter((x) => x !== a && x.region === a.region);
    const pool = lv >= 2 && same.length > 4 ? same : B.D.areas.filter((x) => x !== a);
    return make(
      S,
      lv,
      'capital',
      `capital:${a.id}`,
      w
        ? `${rb(a.name, a.kana)}の {首都|しゅと}は どこ？`
        : `${rb(a.name, a.kana)}の {県庁|けんちょう}が ある まちは どこ？`,
      cap(a),
      pool.map(cap),
      `${rb(a.name, a.kana)}の ${w ? '{首都|しゅと}' : '{県庁|けんちょう}'}は ${cap(a)}`,
    );
  },
  region(B, S, lv, areas) {
    const a = pick(S, areas);
    const R = B.D.regions;
    const r = R.find((x) => x.id === a.region);
    const w = B.id === 'world';
    return make(
      S,
      lv,
      'region',
      `region:${a.id}`,
      `${rb(a.name, a.kana)}は どの ${w ? '{州|しゅう}（大きな {陸|りく}の グループ）' : '{地方|ちほう}'}に ある？`,
      r.name,
      R.filter((x) => x !== r).map((x) => x.name),
      `${rb(a.name, a.kana)}は ${r.name}に あるよ`,
    );
  },
  // 地図の ピンから 場所を えらぶ（見る だけでなく「思い出す」）
  locate(B, S, lv) {
    const T = B.townIds.map((t) => B.towns[t]).filter((t) => !t.mine);
    const t = pick(S, T);
    const far = T.filter(
      (x) =>
        x.area !== t.area &&
        Math.hypot(x.lat - t.lat, x.lon - t.lon) > (B.id === 'world' ? (lv > 1 ? 14 : 30) : lv > 1 ? 2.2 : 4),
    );
    const near =
      lv > 1
        ? far
            .sort((a, b) => Math.hypot(a.lat - t.lat, a.lon - t.lon) - Math.hypot(b.lat - t.lat, b.lon - t.lon))
            .slice(0, 10)
        : far;
    const w = shuffle(S, near).slice(0, nChoice(lv) - 1);
    if (w.length < 2) return null;
    const pins = shuffle(S, [t, ...w]);
    const M = ['①', '②', '③', '④'];
    const a = B.areas[t.area];
    return {
      key: `locate:${t.id}`,
      kind: 'locate',
      text: `${rb(t.name, t.kana)}は 地図の どこ？`,
      choices: pins.map((_, i) => M[i]),
      answer: pins.indexOf(t),
      why: `${rb(t.name, t.kana)}は ${rb(a.name, a.kana)}に あるよ`,
      pins: pins.map((x) => x.id),
    };
  },
  north(B, S, lv) {
    const T = shuffle(
      S,
      B.townIds.map((t) => B.towns[t]).filter((t) => !t.mine),
    );
    const out = [];
    const gap = B.id === 'world' ? 9 : lv > 1 ? 0.7 : 1.5;
    for (const t of T) {
      if (out.every((o) => Math.abs(o.lat - t.lat) >= gap && o.area !== t.area)) out.push(t);
      if (out.length === nChoice(lv)) break;
    }
    if (out.length < 3) return null;
    const N = next(S) < 0.6;
    const s = [...out].sort((a, b) => (N ? b.lat - a.lat : a.lat - b.lat));
    const nm = (t) => rb(t.name, t.kana);
    return make(
      S,
      lv,
      'north',
      `north:${s[0].id}:${N}`,
      `いちばん ${N ? '北' : '南'}に ある まちは どこ？`,
      nm(s[0]),
      s.slice(1).map(nm),
      `${N ? '北' : '南'}から じゅんに ${s.map(nm).join('・')}`,
    );
  },
  season(B, S, lv) {
    const NAME = ['{春|はる}', '夏', '秋', '冬'];
    const of = (m, south) => {
      const k = m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3;
      return south ? (k + 2) % 4 : k;
    };
    if (B.id === 'world') return null;
    const c = B.shops.filter((s) => s.season && s.cat === 'farm' && new Set(s.season.map((m) => of(m))).size === 1);
    if (!c.length) return null;
    const s = pick(S, c);
    const t = B.towns[s.town];
    const k = of(s.season[0]);
    return make(
      S,
      lv,
      'season',
      `season:${s.town}:${plain(s.name)}`,
      `${s.icon} ${rb(t.name, t.kana)}の「${s.name}」。しゅうかくが 多い きせつは？`,
      NAME[k],
      NAME.filter((_, i) => i !== k),
      `${s.icon} ${s.season.map((m) => `${m}月`).join('・')}が しゅうかくの {時期|じき}。この 月に お店を {持|も}っていると お金が 入るよ`,
    );
  },
  // ランドマークの 写真 → どこ？（専用の 3D が ある ところだけ）
  landmark(B, S, lv, areas) {
    const all = (B.D.landmarks || []).filter((l) => B.towns[l.town]);
    const here = all.filter((l) => areas.some((a) => a.id === B.towns[l.town].area));
    if (!all.length) return null;
    const m = pick(S, here.length ? here : all);
    const t = B.towns[m.town];
    const a = B.areas[t.area];
    const w = B.id === 'world';
    const o = B.D.areas.filter((x) => x !== a);
    const near = o.filter((x) => x.region === a.region);
    const nm = (x) => rb(x.name, x.kana);
    return make(
      S,
      lv,
      'landmark',
      `landmark:${a.id}`,
      w ? 'この ランドマークが ある 国は どこ？' : 'この ランドマークが ある {都道府県|とどうふけん}は どこ？',
      nm(a),
      (lv >= 2 && near.length > 3 ? near : o).map(nm),
      `${m.name}。${nm(a)}の ${rb(t.name, t.kana)}の となりに 立って いるよ（この ゲームの 地図では）`,
      { photo: m.town },
    );
  },
  // お店の「なぜ ここ？」：この 遊びで 話を 聞いた お店から だけ 出る（まえに まちがえた 話は、聞いて いなくても もう一度）
  why(B, S, lv, areas, pl, key) {
    const c = key ? [key] : (pl?.why || []).filter((k) => !S.asked.includes(`why:${k}`));
    const w = c.length ? whyKey(B, pick(S, c)) : null;
    if (!w) return null;
    const b = B.shops[w.i];
    const t = B.towns[w.town];
    return make(
      S,
      1,
      'why',
      `why:${w.key}`,
      `${b.icon} ${rb(t.name, t.kana)}の「${b.name}」。なぜ ここに ある？`,
      w.right,
      w.wrong,
      w.text,
    );
  },
  // 国旗・あいさつ・ちかさ（世界）
  flag(B, S, lv, areas) {
    if (B.id !== 'world') return null;
    const a = pick(S, areas);
    const same = B.D.areas.filter((x) => x !== a && (lv < 2 || x.region === a.region));
    return make(
      S,
      lv,
      'flag',
      `flag:${a.id}`,
      'この {国旗|こっき}は どこの 国？',
      rb(a.name, a.kana),
      same.map((x) => rb(x.name, x.kana)),
      `${rb(a.name, a.kana)}の {国旗|こっき}だよ`,
      { flag: a.iso2 },
    );
  },
  hello(B, S, lv, areas) {
    if (B.id !== 'world') return null;
    const c = areas.filter((a) => a.hello && B.D.areas.filter((x) => x.hello?.text === a.hello.text).length < 4);
    const a = pick(S, c.length ? c : areas);
    const others = B.D.areas
      .filter((x) => x.hello.text !== a.hello.text && x.hello.lang !== a.hello.lang)
      .map((x) => rb(x.name, x.kana));
    return make(
      S,
      lv,
      'hello',
      `hello:${a.id}`,
      `「${a.hello.text}」は どこの 国の「こんにちは」？`,
      rb(a.name, a.kana),
      others,
      `${a.hello.lang}の あいさつだよ`,
    );
  },
  // 算数：お店の もとが とれる 年・のこりの お金・大きい 数
  payback(B, S, lv) {
    const y = lv > 1 ? pick(S, [3, 4, 5, 6, 8]) : int(S, 2, 5);
    const inc = lv > 1 ? pick(S, [150, 250, 400, 600, 1200, 2500]) : int(S, 2, 9) * 10;
    const p = inc * y;
    const near = [y - 1, y + 1, y + 2, y * 2].filter((v) => v > 0 && v !== y);
    return make(
      S,
      lv,
      'math',
      `payback:${inc}:${y}`,
      `${yen(p)}の お店を 買うと、毎年 ${yen(inc)} もうかる。何年で 元が とれる？`,
      `${y}年`,
      near.map((v) => `${v}年`),
      `${inc} × ${y} ＝ ${p} だから ${y}年`,
    );
  },
  rest(B, S, lv) {
    const u = lv > 1 ? 50 : 100;
    const a = int(S, 5, 9) * 100 + (lv > 1 ? int(S, 1, 9) * 1000 : 0);
    const b = u * int(S, 1, Math.floor((a - u) / u) > 20 ? 20 : Math.floor((a - u) / u));
    const r = a - b;
    return make(
      S,
      lv,
      'math',
      `rest:${a}:${b}`,
      `${yen(a)} もっていて、${yen(b)}の お店を 買うと のこりは？`,
      yen(r),
      [r + 100, r - 100, r + 2 * u, a + b].filter((v) => v > 0).map((v) => yen(v)),
      `${a} − ${b} ＝ ${r}`,
    );
  },
  big(B, S, lv) {
    const v =
      lv > 1
        ? shuffle(S, [
            int(S, 10001, 19999),
            int(S, 9001, 9999),
            int(S, 2, 9) * 10000,
            int(S, 1000, 8999),
            int(S, 101, 999) * 100,
          ]).slice(0, nChoice(lv))
        : shuffle(S, [
            int(S, 1001, 1999),
            int(S, 2001, 2999),
            int(S, 901, 999),
            int(S, 1100, 1190),
            int(S, 3001, 9000),
          ]).slice(0, 3);
    if (new Set(v).size < v.length) return null;
    const m = Math.max(...v);
    return make(
      S,
      lv,
      'math',
      `big:${m}`,
      'いちばん 大きい お金は どれ？',
      yen(m),
      v.filter((x) => x !== m).map((x) => yen(x)),
      `大きい じゅんに ${[...v]
        .sort((x, y) => y - x)
        .map((x) => yen(x))
        .join('・')}`,
    );
  },
};
// レベルごとの 出やすさ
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
export function makeQuiz(B, S, pl, only = null) {
  const lv = pl.quizLv || 2;
  const mix = MIX[B.id][lv];
  const inBoard = [...new Set(B.townIds.map((t) => B.towns[t].area))].map((a) => B.areas[a]);
  // まえに まちがえた 問題：3回に 1回は、そこから
  const weak = (pl.weak || []).filter((k) => !S.asked.includes(k));
  const wk = !only && weak.length && next(S) < 0.34 ? pick(S, weak) : null;
  if (!only && !wk && pl.why?.length && next(S) < CONFIG.why.quiz) {
    const q = G.why(B, S, lv, inBoard, pl);
    if (q) return q;
  }
  for (let t = 0; t < 40; t++) {
    let kind = only || Object.keys(mix)[0];
    let areas = inBoard;
    if (wk && t < 6) {
      const [k, id] = wk.split(':');
      if (k === 'why') {
        const q = G.why(B, S, lv, areas, pl, wk.slice(4));
        if (q) return q;
        continue;
      }
      if (G[k]) {
        kind = k;
        const a = inBoard.find((x) => x.id === id);
        if (a) areas = [a];
      }
    } else if (!only) {
      let r = next(S) * Object.values(mix).reduce((s, v) => s + v, 0);
      for (const [k, w] of Object.entries(mix)) {
        r -= w;
        if (r < 0) {
          kind = k;
          break;
        }
      }
    }
    const q = G[kind]?.(B, S, lv, areas, pl);
    if (q && q.answer >= 0 && (t > 25 || !S.asked.includes(q.key))) return q;
  }
  return G.big(B, S, 1) || G.rest(B, S, 1);
}
export const QUIZ_KINDS = Object.keys(G);
