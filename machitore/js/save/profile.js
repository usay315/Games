// この端末におぼえるもの：ずかん・記録室・メダル・クイズのせいせき・つづき（3つまで）・じぶんのえき・せってい
// ・鍵はぜんぶ machitore.〜。まえの版の鍵（zukan・save・settings・quiz）はそのまま使い、足すだけ（消さない・名前を変えない）
import { countRealVisits } from '../ui/real-visits.js';
import { CONFIG } from '../config.js';
const K = 'machitore.';
const get = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(K + k)) ?? d;
  } catch {
    return d;
  }
};
const set = (k, v) => {
  try {
    localStorage.setItem(K + k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
export const store = {
  get,
  set,
  del: (k) => {
    try {
      localStorage.removeItem(K + k);
    } catch {}
  },
};

// ---------- ずかん ----------
export const zukan = () => ({
  towns: {},
  shops: {},
  marks: {},
  items: {},
  fests: {},
  locals: {},
  areas: {},
  friends: {},
  trios: {},
  whys: {},
  wins: 0,
  plays: 0,
  ...get('zukan', {}),
});
export function addToZukan(kind, key) {
  const z = zukan();
  const first = !z[kind][key];
  z[kind][key] = (z[kind][key] || 0) + 1;
  set('zukan', z);
  return first;
} // 数える（はじめてなら true）
export const addLandmark = (map, id) => !zukan().marks[`${map}:${id}`] && addToZukan('marks', `${map}:${id}`);
export const addTown = (map, id) => addToZukan('towns', `${map}:${id}`);
export const addShop = (map, id) => addToZukan('shops', `${map}:${id}`);
export const isInZukan = (kind, key) => !!zukan()[kind][key];
export const countInZukan = (kind, pre = '') => Object.keys(zukan()[kind]).filter((k) => k.startsWith(pre)).length;

// ---------- 記録室 ----------
const REC = { best: {}, top: {}, log: [], coop: 0, abroad: 0, rainbow: 0, safe: 0, dream: 0, star: 0, perfect: 0 };
export const records = () => ({ ...REC, ...get('rec', {}) });
export const countUp = (k, n = 1) => {
  const r = records();
  r[k] = (r[k] || 0) + n;
  set('rec', r);
};
export function addPlay(win) {
  const z = zukan();
  z.plays++;
  if (win) z.wins++;
  set('zukan', z);
}
// あそびおわり：最高のそうしさん（マップと長さごと）・いちばん多かった数・さいきん 10回。新しい記録の名前をかえす
export function addResult(game, day = new Date()) {
  const { state } = game;
  const r = records();
  const hum = state.players.filter((p) => p.human);
  const news = [];
  const rk = state.over.ranking;
  const d = `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`;
  const best = hum.map((p) => ({ p, w: game.worth(p.i) })).sort((a, b) => b.w - a.w)[0];
  if (!best) return news;
  if (!state.regions) {
    const k = `${state.map}:${state.opts.years}`;
    const b = r.best[k];
    if (!b || best.w > b.w) {
      r.best[k] = { w: best.w, name: best.p.name, char: best.p.char, d };
      news.push('best');
    }
  }
  const T = {
    arrived: (p) => p.arrived,
    shops: (p) => game.shopsOf(p.i).length,
    towns: (p) => Object.keys(p.visited).length,
    quiz: (p) => p.quizOk,
    friends: (p) => p.friends.length,
    km: (p) => Math.round(p.km),
    areas: (p) => Object.keys(p.areas).length,
    ms: (p) => p.n.ms,
  };
  r.km = (r.km || 0) + Math.round(hum.reduce((n, p) => n + p.km, 0));
  r.ms = (r.ms || 0) + hum.reduce((n, p) => n + p.n.ms, 0);
  for (const [k, f] of Object.entries(T)) {
    const x = hum.map((p) => ({ p, v: f(p) })).sort((a, b) => b.v - a.v)[0];
    if (x.v > (r.top[k]?.v || 0)) {
      r.top[k] = { v: x.v, name: x.p.name, char: x.p.char, d };
      if (x.v > 1) news.push(k);
    }
  }
  r.log = [
    {
      d,
      map: state.map,
      years: state.opts.years,
      part: !!state.regions,
      coop: state.opts.coop || 0,
      ok: state.over.team?.ok,
      rank: rk.map((x) => ({
        c: state.players[x.p].char,
        n: state.players[x.p].name,
        w: x.worth,
        h: state.players[x.p].human,
      })),
    },
    ...r.log,
  ].slice(0, 10);
  if (state.over.team?.ok) r.coop++;
  if (state.leg) r.abroad++;
  set('rec', r);
  return news;
}

// ---------- 旅のしおり：1回の遊びをさいきんの 5回のこす（紙にするのは shiori.js） ----------
export const TRIPS_KEPT = 5;
export const recentTrips = () => store.get('trips', []);
// 遊びのおわりに 1つのこす
export function tripRecord(game, day = new Date()) {
  const { state, board } = game;
  const rank = (state.over?.ranking || state.players.map((p) => ({ p: p.i }))).map((r) => r.p);
  return {
    v: 1,
    id: +day,
    d: `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`,
    map: state.map,
    years: state.opts.years,
    part: state.regions || null,
    coop: !!state.opts.coop,
    rank,
    custom: (state.custom || [])
      .filter((t) => t.map === state.map)
      .map(({ id, name, area, lon, lat }) => ({ id, name, kana: name, area, lon, lat })),
    p: state.players.map((p) => ({
      c: p.char,
      n: p.name,
      h: !!p.human,
      w: Math.round(game.worth(p.i)),
      t: p.trail || [],
      won: p.won || [],
      a: Object.keys(p.areas),
      v: Object.keys(p.visited).length,
      km: Math.round(p.km),
      q: p.quizOk,
      s: game
        .shopsOf(p.i)
        .filter((i) => i !== board.dream)
        .sort((a, b) => board.shops[b].price - board.shops[a].price)
        .slice(0, 12)
        .map((i) => [board.shops[i].icon, board.shops[i].name]),
      sn: game.shopsOf(p.i).length,
      y: p.why || [],
    })),
  };
}
export function addTrip(game, day) {
  const t = tripRecord(game, day);
  const l = [t, ...recentTrips()].slice(0, TRIPS_KEPT);
  while (l.length > 1 && !store.set('trips', l)) l.pop();
  if (l.length === 1) store.set('trips', l);
  return t;
} // 入りきらないときは古いものからへらす

// ---------- 旅のメダル（32こ）と汽車の色 ----------
const Z = (k, pre) => countInZukan(k, pre);
const towns = () => Z('towns', 'japan:') + Z('towns', 'world:');
export const MEDALS = [
  ['play1', '🚂', 'はじめての たび', 'さいごまで 1回 {遊|あそ}ぶ', () => [zukan().plays, 1]],
  ['play10', '🎒', 'たびの たつじん', '10回 {遊|あそ}ぶ', () => [zukan().plays, 10]],
  ['win1', '🏆', 'はじめての 1{位|い}', '1{位|い}に なる', () => [zukan().wins, 1]],
  ['town10', '📍', '10の まち', '10の まちに 行く', () => [towns(), 10]],
  ['town50', '🗺️', '50の まち', '50の まちに 行く', () => [towns(), 50]],
  ['town150', '🌏', '150の まち', '150の まちに 行く', () => [towns(), 150]],
  ['mark5', '📸', 'カメラマン', 'ランドマークの {写真|しゃしん}を 5まい', () => [Z('marks'), 5]],
  ['mark20', '🎞️', '{写真|しゃしん}{家|か}', 'ランドマークの {写真|しゃしん}を 20まい', () => [Z('marks'), 20]],
  ['shop50', '🏪', 'お買いもの 名人', '50しゅるいの お店を 買う', () => [Z('shops'), 50]],
  ['star1', '🌟', 'まちの スター', '1つの まちの お店を ぜんぶ 買う', () => [records().star, 1]],
  ['friend1', '🐾', 'はじめての なかま', 'まちの なかまに 来て もらう', () => [Z('friends'), 1]],
  ['friend10', '🦌', 'なかまが いっぱい', 'なかま 10しゅるい', () => [Z('friends'), 10]],
  ['local10', '📖', 'ものしり', 'ごとうち {出来事|できごと} 10しゅるい', () => [Z('locals'), 10]],
  ['local50', '🎓', 'ものしり はかせ', 'ごとうち {出来事|できごと} 50しゅるい', () => [Z('locals'), 50]],
  ['rainbow', '🌈', 'にじを つかまえた', 'にじいろ{列車|れっしゃ}に {追|お}いつく', () => [records().rainbow, 1]],
  ['trio1', '🗾', '三大めぐり', '「三大〇〇」を 1つ そろえる', () => [trioDone(), 1]],
  ['item20', '💊', 'カプセル はかせ', 'カプセルを 20しゅるい あつめる', () => [Z('items'), 20]],
  ['quiz50', '❓', 'クイズ 50{問|もん}', 'クイズに 50{問|もん} せいかい', () => [quizLog().ok, 50]],
  ['perfect', '💯', 'パーフェクト', 'クイズとっくんで 10{問|もん} ぜんぶ せいかい', () => [records().perfect, 1]],
  ['safe3', '☂️', 'そなえ 名人', '天気から お店を 3回 {守|まも}る', () => [records().safe, 3]],
  ['dream', '🗼', 'ゆめの タワー', 'ゆめの タワーを たてる', () => [records().dream, 1]],
  ['abroad', '✈️', '日本から {世界|せかい}へ', '日本の つづきで {世界|せかい}を めぐる', () => [records().abroad, 1]],
  ['coop', '🤝', 'みんなの 力', '「みんなで」の めあてに とどく', () => [records().coop, 1]],
  ['mine', '🏠', 'えきちょう さん', 'じぶんの えきを 作る', () => [myTowns().length, 1]],
  ['ms10', '📌', 'よりみち 名人', 'よりみち ミッションを 10こ クリア', () => [records().ms || 0, 10]],
  ['earth', '🌐', '{地球|ちきゅう} 1しゅう', 'ぜんぶで 4万km {旅|たび}する', () => [records().km || 0, 40000]],
  [
    'all47',
    '🗾',
    '47 せいは',
    '47の {都道府県|とどうふけん}を ぜんぶ {通|とお}る',
    () => [Object.keys(zukan().areas).filter((k) => k.startsWith('japan:')).length, 47],
  ],
  [
    'nation30',
    '🌍',
    '30か国',
    '30の 国を {通|とお}る',
    () => [Object.keys(zukan().areas).filter((k) => k.startsWith('world:')).length, 30],
  ],
  ['why10', '💡', 'なぜ？ はかせ', 'お店の「なぜ ここ？」を 10こ 聞く', () => [Z('whys'), 10]],
  ['why100', '🔎', 'なぜ？ 大はかせ', 'お店の「なぜ ここ？」を 100こ 聞く', () => [Z('whys'), 100]],
  ['real1', '🥇', '本ものの {旅人|たびびと}', '「本当に 行った！」を 1つ', () => [countRealVisits(), 1]],
  ['real10', '👑', '本ものの {旅|たび} 名人', '「本当に 行った！」を 10こ', () => [countRealVisits(), 10]],
].map(([id, icon, name, text, now]) => ({ id, icon, name, text, now }));
function trioDone() {
  const n = {};
  for (const k of Object.keys(zukan().trios)) {
    const [m, id] = k.split(':');
    n[`${m}:${id}`] = (n[`${m}:${id}`] || 0) + 1;
  }
  return Object.values(n).filter((v) => v >= 3).length;
}
export const medals = () => get('medals', {});
export function checkMedals() {
  const m = medals();
  const out = MEDALS.filter((x) => {
    if (m[x.id]) return false;
    const [a, b] = x.now();
    return a >= b;
  });
  if (out.length) {
    for (const x of out) m[x.id] = Date.now();
    set('medals', m);
  }
  return out;
}
// 汽車の色：メダルの数でふえる（買わせない）。body 車体・lite 明るいところ・dark こいところ。なしは人の色
export const SKINS = [
  { id: '', name: 'きほん', need: 0 },
  { id: 'sakura', name: 'さくら', need: 1, body: '#ff9ec4', lite: '#fff0f6', dark: '#c75d8a' },
  { id: 'wave', name: 'なみ', need: 2, body: '#38b6e8', lite: '#e6fbff', dark: '#1b6f9c' },
  { id: 'lemon', name: 'レモン', need: 4, body: '#ffe03d', lite: '#fffbd6', dark: '#c79a00' },
  { id: 'leaf', name: 'わかば', need: 6, body: '#7ed957', lite: '#f0ffe3', dark: '#3f8f2c' },
  { id: 'maple', name: 'もみじ', need: 8, body: '#ff7a2f', lite: '#ffe6b3', dark: '#a63a12' },
  { id: 'choco', name: 'チョコ', need: 10, body: '#8a5a3b', lite: '#ffe9cf', dark: '#4d2f1e' },
  { id: 'grape', name: 'ぶどう', need: 12, body: '#9b6bff', lite: '#f1e8ff', dark: '#5a34a8' },
  { id: 'snow', name: 'ゆき', need: 14, body: '#f7fbff', lite: '#bfe6ff', dark: '#7aa9cc' },
  { id: 'night', name: 'よぞら', need: 17, body: '#24306b', lite: '#ffe27a', dark: '#121a40' },
  { id: 'gold', name: 'きん', need: 20, body: '#ffc83a', lite: '#fff6c9', dark: '#a8730a' },
  { id: 'rainbow', name: 'にじ', need: 24, body: '#ff5d73', lite: '#ffe14d', dark: '#3b7bff' },
];
export const unlockedSkins = () => {
  const n = Object.keys(medals()).length;
  return SKINS.filter((s) => n >= s.need);
};

// ---------- クイズ：まちがえたら覚えておき、2回つづけてせいかいしたら卒業（間をあけてもう一度出す） ----------
export const quizLog = () => ({ ok: 0, ng: 0, kinds: {}, weak: {}, ...get('quiz', {}) });
export function addQuiz(map, lv, q, ok) {
  const z = quizLog();
  const w = (z.weak[`${map}${lv}`] ||= {});
  ok ? z.ok++ : z.ng++;
  const k = (z.kinds[q.kind] ||= [0, 0]);
  k[ok ? 0 : 1]++;
  if (!ok) w[q.key] = 0;
  else if (q.key in w && ++w[q.key] >= 2) delete w[q.key];
  const ks = Object.keys(w);
  if (ks.length > 60) delete w[ks[0]];
  set('quiz', z);
}
export const weakQuestions = (map, lv) => Object.keys(quizLog().weak[`${map}${lv}`] || {});

// ---------- つづき：3つまで（1つめはまえの版と同じ鍵） ----------
export const SAVE_SLOTS = ['save', 'save2', 'save3'];
export const savedGames = () =>
  SAVE_SLOTS.map((k, slot) => {
    const s = get(k, null);
    return s && s.v === 1 && s.phase !== 'over' ? { slot, s } : null;
  });
export const saveGame = (slot, state) => set(SAVE_SLOTS[slot], { ...state, savedAt: Date.now() });
export const deleteSave = (slot) => store.del(SAVE_SLOTS[slot]);
export const freeSlot = () => {
  const i = savedGames().findIndex((x) => !x);
  return i;
}; // なければ−1

// ---------- じぶんのえき（3つまで） ----------
export const myTowns = () => get('mine', []);
export function saveMyTown(t) {
  const l = myTowns();
  const i = l.findIndex((x) => x.id === t.id);
  if (i >= 0) l[i] = t;
  else l.push(t);
  return set('mine', l.slice(0, 3));
}
export const deleteMyTown = (id) =>
  set(
    'mine',
    myTowns().filter((t) => t.id !== id),
  );
// 名前につかえる字：ひらがな・カタカナ・数字・アルファベット（記号は入れない＝画面がこわれない）
export const cleanName = (s, n = 8) =>
  [...String(s).normalize('NFKC')]
    .filter((c) => /[ぁ-ゖァ-ヺーA-Za-z0-9]/.test(c))
    .slice(0, n)
    .join('');

// ---------- 新しい遊びは少しずつ：もう知っている数（この順でふえる） ----------
export const knownFeatures = () => {
  const f = get('feat', {});
  let n = 0;
  const old = zukan().plays > 0 ? ['mission', 'janken', 'nori', 'rock'] : [];
  while (n < CONFIG.features.length && (f[CONFIG.features[n]] || old.includes(CONFIG.features[n]))) n++;
  return n;
}; // old：まえの版でもう出会っているもの
export function learnFeature(id) {
  const f = get('feat', {});
  if (f[id]) return false;
  f[id] = 1;
  set('feat', f);
  return true;
}

// すすむはやさ（pace：ぜんぶの番）・CPUの番（cpu）・えんしゅつ（scene）・遊びの曲（tune）。まえの版の cpuSpeed も読める
const OLD = { 1: 'same', 2: 'fast', 4: 'fast', 12: 'skip' };
export const settings = () => {
  const v = get('settings', {});
  const r = {
    pace: v.cpuSpeed === 4 && v.pace == null ? 1.6 : 1,
    cpu: OLD[v.cpuSpeed] || 'fast',
    scene: 'full',
    guide: false,
    tune: 'area',
    voice: 'off',
    gfx: 'auto',
    ...v,
  };
  if (!(r.pace > 0)) r.pace = 1;
  return r;
};
export const setSetting = (k, v) => set('settings', { ...settings(), [k]: v });
