// 遊びの ようす：家族で 遊んだ とき、どこで 迷ったか・何を 読んだかを 数に する（おうちの 人が 見る）
// ・さいきんの 5回ぶん。この きかいの 中だけ（machitore.watch）で、どこにも 送らない。名前は キャラの 名前だけ
// ・見る ところと「こう だったら こう する」は docs/machitore/gap-plan.md の「子どもテストで 見ること」と 同じ
import { CONFIG } from '../config.js';
import { store } from '../save/profile.js';
export const KEEP = 5;
export const STEP_MAX = 180; // 1手が 3分より 長い ときは、席を 立ったと 見て 3分で 数える
const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const r1 = (v) => Math.round(v * 10) / 10;
export const watched = () => store.get('watch', []);

// 1回の 遊びを 書きとめる 係。S は いまの 盤（つづきから でも 同じ 遊びとして つづける）
export function createWatch(S, { day = new Date(), save = true } = {}) {
  const id = `${S.map}:${S.seed}`;
  const old = watched().find((x) => x.id === id);
  const w = old || {
    id,
    d: `${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()}`,
    map: S.map,
    years: S.opts.years,
    far: S.opts.far || 'normal',
    sec: 0,
    goals: 0,
    months: 0,
    over: false,
    note: [0, 0],
    p: S.players.map((p) => ({
      i: p.i,
      c: p.char,
      n: p.name,
      h: !!p.human,
      first: [],
      turns: 0,
      sec: 0,
      why: 0,
      read: 0,
      fast: 0,
      pest: 0,
    })),
  };
  const put = () => {
    w.sec = r1(w.sec);
    for (const p of w.p) {
      p.sec = r1(p.sec);
      p.read = r1(p.read);
    }
    if (save) store.set('watch', [w, ...watched().filter((x) => x.id !== id)].slice(0, KEEP));
  };
  const P = (i) => w.p[i];
  let hear = null;
  let turn = null;
  const shut = (now) => {
    if (!hear) return;
    const s = Math.min(60, (now - hear.t) / 1000);
    const p = P(hear.p);
    p.read += s;
    if (s < CONFIG.watch.quick) p.fast++;
    hear = null;
  };
  return {
    data: w,
    put,
    turn(p, S) {
      turn = { p, s: 0 };
      w.months = S.round;
      w.years = S.opts.years;
      const q = P(p);
      q.h = !!S.players[p].human;
      if (S.pest.on === p && S.players[p].human) q.pest++;
      if (q.h) q.turns++;
    },
    act(p, ms) {
      const s = Math.min(STEP_MAX, ms / 1000);
      const q = P(p);
      q.sec += s;
      if (turn?.p === p) turn.s += s;
    }, // 人が 考えて いた 時間（番の 中で 足す）
    end() {
      if (turn && P(turn.p).h && turn.s > 0 && P(turn.p).first.length < 3) P(turn.p).first.push(r1(turn.s));
      turn = null;
    },
    hear(p, now) {
      shut(now);
      P(p).why++;
      hear = { p, t: now };
    },
    shut, // 「なぜ ここ？」を ひらいた・とじた
    note(quick) {
      w.note[0]++;
      if (quick) w.note[1]++;
    }, // 新しい 遊びの せつめい：読まずに 先へ 行ったか
    goal() {
      w.goals++;
    },
    time(ms) {
      w.sec += Math.min(STEP_MAX, ms / 1000);
    },
    over() {
      w.over = true;
      put();
    },
  };
}

// 数 → 「こう だったら、こう する」。ok：そのまま で よい・do：する こと（せっていの 名前）
export function advise(w) {
  const C = CONFIG.watch;
  const H = w.p.filter((p) => p.h);
  const out = [];
  const add = (icon, name, val, ok, todo) => out.push({ icon, name, val, ok, todo: ok ? '' : todo });
  if (!H.length) return out;
  if (w.months >= 6) {
    const m = r1(w.months / Math.max(1, w.goals));
    add(
      '🚩',
      'もくてきちに {着|つ}くまで',
      `1回 ${m}か月（${w.goals}回）`,
      m >= C.goal[0] && m <= C.goal[1],
      m > C.goal[1] ? 'もくてきちまでの 道を「ちかい」に' : 'もくてきちまでの 道を「とおい」に',
    );
  }
  const f = H.filter((p) => p.first.length);
  if (f.length) {
    const s = Math.max(...f.map((p) => mean(p.first)));
    add(
      '🎲',
      'さいしょの 3手',
      f.map((p) => `${p.n} ${Math.round(mean(p.first))}びょう`).join('・'),
      s <= C.first,
      'タイトルの「れんしゅう」を 先に あそぶ',
    );
  }
  if (w.months >= 6) {
    const s = Math.max(...H.map((p) => p.pest / Math.max(1, p.turns)));
    add(
      '👛',
      'カラッポンと いっしょの 月',
      H.map((p) => `${p.n} ${p.pest}か月`).join('・'),
      s <= C.pest,
      'カラッポンを「やさしい」に',
    );
  }
  const y = H.reduce((n, p) => n + p.why, 0);
  const rd = y ? H.reduce((n, p) => n + p.read, 0) / y : 0;
  add(
    '💡',
    '「なぜ ここ？」を 読んだ',
    y ? `${y}回・1回 ${r1(rd)}びょう` : '0回',
    y > 0 && rd >= C.read,
    'せっていの「よみ上げ」を「ゆっくり」に',
  );
  if (w.note[0]) {
    add(
      '📌',
      '新しい {遊|あそ}びの せつめい',
      `${w.note[0]}回の うち ${w.note[1]}回は すぐ 先へ`,
      w.note[1] / w.note[0] <= C.skip,
      'えんしゅつを「みじかく」に',
    );
  }
  return out;
}
const plain = (s) => s.replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1');
export const minutes = (w) => Math.max(1, Math.round(w.sec / 60));
export const watchText = (w) =>
  [
    `遊びの ようす（${w.map === 'world' ? '世界' : '日本'}・${w.years}年・${w.d}・${minutes(w)}分${w.over ? '' : '・とちゅう'}）`,
    ...advise(w).map((x) => `${plain(x.name)}：${x.val}${x.ok ? '' : ` → ${plain(x.todo)}`}`),
  ].join('\n');
