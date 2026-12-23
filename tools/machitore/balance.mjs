// まちトレ！の 自動バランス監査：CPU どうしで 何百回も 遊んで 表に する（画面なし。1回 0.1秒ほど）
//   node tools/machitore/balance.mjs [--map japan|world|all] [--games 200] [--years 3] [--seed 0] [--quick] [--coop 1|2|3]
//   --seed：たねの はじまり（ちがう たねで 3回 まわして 平均を 見る）・--coop：「みんなで」の めあてに とどく わり
// 見る もの：強さの 差・逆転の おきやすさ・もくてきちに 着く 回数・お金の ふえ方・カラッポンの 痛さ・手番の 数
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = (f) => import(pathToFileURL(path.join(ROOT, 'machitore', f)).href);
const { createGame } = await imp('js/rules/engine.js');
const { choose } = await imp('js/rules/cpu.js');
const { yen } = await imp('js/config.js');

const CH = ['yu', 'gaku', 'rin', 'rex'];
export function play(D, { seed = 1, years = 3, levels = ['normal', 'normal', 'normal', 'normal'], ...o } = {}) {
  const g = createGame(D, {
    seed,
    years,
    players: levels.map((level, i) => ({ char: CH[i], name: `P${i}`, level })),
    ...o,
  });
  const st = {
    arrive: 0,
    exact: 0,
    turns: 0,
    acts: 0,
    pestLoss: 0,
    giga: 0,
    touch: 0,
    items: {},
    quiz: 0,
    lead: [],
    moves: 0,
    stay: 0,
    debt: 0,
    harvest: 0,
    income: 0,
    goal: 0,
    tile: 0,
    buys: 0,
    grows: 0,
    star: 0,
    cap: 0,
    drop: 0,
    bought: 0,
    local: 0,
    friend: 0,
    rb: 0,
    trio: 0,
    news: 0,
    dream: 0,
    storm: 0,
    safe: 0,
    tripTurns: [],
    events: 0,
  };
  let r = seed * 7919 + 13;
  const rand = () => {
    r = (r * 1103515245 + 12345) & 0x7fffffff;
    return r / 0x7fffffff;
  };
  let last = 0;
  while (g.S.phase !== 'over') {
    const a = choose(g, rand);
    if (!a) throw new Error(`手が ない：${g.S.phase}`);
    st.acts++;
    if (st.acts > 60000) throw new Error('終わらない');
    if (a.type === 'item') st.items[a.id] = (st.items[a.id] || 0) + 1;
    for (const e of g.apply(a)) {
      st.events++;
      if (e.e === 'turn') st.turns++;
      if (e.e === 'arrive') {
        st.arrive++;
        if (e.exact) st.exact++;
        st.tripTurns.push(g.S.round - last);
        last = g.S.round;
      }
      if (e.e === 'evolve' && e.form === 'giga') st.giga++;
      if (e.e === 'touch') st.touch++;
      if (e.e === 'quiz') st.quiz++;
      if (e.e === 'buy') st.buys++;
      if (e.e === 'grow') st.grows++;
      if (e.e === 'star') st.star++;
      if (e.e === 'capsule') st.cap++;
      if (['bought', 'local', 'friend', 'trio', 'news', 'dream', 'storm'].includes(e.e)) st[e.e]++;
      if (e.e === 'rainbow' && e.act === 'catch') st.rb++;
      if (e.e === 'storm') st.safe += e.rows.filter((x) => x.by).length;
      if (e.e === 'money') {
        if (e.why === 'pest') st.pestLoss -= e.d;
        if (e.why === 'harvest') st.harvest += e.d;
        if (e.why === 'income') st.income += e.d;
        if (e.why === 'goal') st.goal += e.d;
        if (e.why === 'drop') st.drop += e.d;
        if (e.why === 'plus' || e.why === 'minus') st.tile += e.d;
        if (e.left < 0) st.debt++;
      }
      if (e.e === 'rank') st.lead.push(e.ranking[0].p);
    }
    JSON.stringify(g.S).length; // いつでも 保存できる
  }
  return { st, S: g.S, rank: g.S.over.ranking, g };
}

async function main() {
  const arg = (k, d) => {
    const i = process.argv.indexOf(`--${k}`);
    return i < 0 ? d : process.argv[i + 1];
  };
  const quick = process.argv.includes('--quick');
  const N = +arg('games', quick ? 30 : 150);
  const years = +arg('years', 3);
  const S0 = +arg('seed', 0) * 100000;
  const coop = +arg('coop', 0);
  const maps = arg('map', 'all') === 'all' ? ['japan', 'world'] : [arg('map')];
  for (const id of maps) {
    if (!fs.existsSync(path.join(ROOT, `machitore/data/${id}.js`))) {
      console.log(`${id}：データが まだ ない`);
      continue;
    }
    const D = (await imp(`data/${id}.js`)).default;
    const avg = (l) => l.reduce((s, v) => s + v, 0) / Math.max(1, l.length);
    const t0 = Date.now();
    const R = Array.from({ length: N }, (_, i) => play(D, { seed: S0 + i + 1, years, coop }));
    const B = R[0].g.B;
    const f = (k) => avg(R.map((r) => r.st[k]));
    console.log(
      `\n■ ${id}：まち ${B.townIds.length}・マス ${B.nodes.length}・お店 ${B.shops.length}（ぜんぶ 買うと ${yen(B.shops.reduce((s, b) => s + b.price, 0))}）／${years}年 × ${N}回（${Date.now() - t0}ms）`,
    );
    console.log(
      `  もくてきち：1年に ${(f('arrive') / years).toFixed(1)}回（ぴったり ${Math.round((100 * f('exact')) / f('arrive'))}%・1回に ${avg(R.flatMap((r) => r.st.tripTurns)).toFixed(1)}か月）`,
    );
    console.log(
      `  そうしさん：1位 ${yen(avg(R.map((r) => r.rank[0].worth)))}・2位 ${yen(avg(R.map((r) => r.rank[1].worth)))}・4位 ${yen(avg(R.map((r) => r.rank.at(-1).worth)))}（4位 ÷ 1位 ＝ ${Math.round(100 * avg(R.map((r) => r.rank.at(-1).worth / r.rank[0].worth)))}%）`,
    );
    const h = Array.from({ length: years }, (_, y) =>
      yen(avg(R.flatMap((r) => r.S.players.map((p) => p.history[y + 1])))),
    );
    console.log(`  年ごとの 平均：${h.join(' → ')}`);
    if (years > 1) {
      console.log(
        `  とちゅうの 1位が 最後に 1位：1年目 ${Math.round(100 * avg(R.map((r) => (r.st.lead[0] === r.rank[0].p ? 1 : 0))))}%・最後の 前の 年 ${Math.round(100 * avg(R.map((r) => (r.st.lead[years - 2] === r.rank[0].p ? 1 : 0))))}%（ぐうぜんなら 25%・低いほど 逆転が ある）`,
      );
    }
    console.log(
      `  お金の もと（1人 1年）：目的地 ${yen(f('goal') / 4 / years)}・マス ${yen(f('tile') / 4 / years)}・けっさん ${yen(f('income') / 4 / years)}・しゅうかく ${yen(f('harvest') / 4 / years)}・ひろった ${yen(f('drop') / 4 / years)}・カラッポン −${yen(f('pestLoss') / 4 / years)}`,
    );
    console.log(
      `  1ゲーム：買う ${f('buys').toFixed(1)}・育てる ${f('grows').toFixed(1)}・まちの スター ${f('star').toFixed(1)}・クイズ ${f('quiz').toFixed(1)}・カプセル ${f('cap').toFixed(1)}・タッチ ${f('touch').toFixed(1)}・ギガ ${f('giga').toFixed(2)}・マイナスの 人 ${Math.round(100 * avg(R.map((r) => (r.st.debt ? 1 : 0))))}%`,
    );
    console.log(
      `  新しい 遊び（1人 1年に 何回）：カプセル屋 ${(f('bought') / 4 / years).toFixed(2)}・ごとうち ${(f('local') / 4 / years).toFixed(2)}・にじいろ列車 ${(f('rb') / 4 / years).toFixed(2)}・三大 ${(f('trio') / 4 / years).toFixed(2)}／1ゲーム：なかま ${f('friend').toFixed(1)}・ゆめの タワー ${Math.round(100 * f('dream'))}%・天気 ${f('storm').toFixed(1)}（守れた 人 ${f('safe').toFixed(1)}）・ニュース ${f('news').toFixed(1)}`,
    );
    if (coop) {
      const t = R.map((r) => r.S.over.team);
      console.log(
        `  みんなで（むずかしさ ${coop}）：めあて ${yen(t[0].target)}・まん中 ${yen(t.map((x) => x.sum).sort((a, b) => a - b)[N >> 1])}・とどいた ${Math.round((100 * t.filter((x) => x.ok).length) / N)}%`,
      );
      continue;
    }
    const lv = Array.from({ length: N }, (_, i) => {
      const L = ['easy', 'normal', 'hard'];
      const k = i % 6;
      const o = [
        [0, 1, 2],
        [0, 2, 1],
        [1, 0, 2],
        [1, 2, 0],
        [2, 0, 1],
        [2, 1, 0],
      ][k].map((x) => L[x]);
      const r = play(D, { seed: S0 + 5000 + i, years, levels: o });
      return o[r.rank[0].p];
    });
    console.log(
      `  強さ（3人で 勝った わり）：${['easy', 'normal', 'hard'].map((l) => `${l} ${Math.round((100 * lv.filter((x) => x === l).length) / N)}%`).join('・')}`,
    );
    const seat = [0, 1, 2, 3].map((k) => Math.round(100 * avg(R.map((r) => (r.rank[0].p === k ? 1 : 0)))));
    console.log(`  順番の 差（1番目〜4番目が 勝つ わり）：${seat.join('・')}%`);
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
