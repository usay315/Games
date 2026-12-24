// 家族でもりあがるルール（頭脳のつづき。画面なし）：じゃんけん・年のおわりのクイズ大会・ノリノリ・ふしぎな石・大きなバッグ・けっせん
// engine.js が使う道具（K）をうけとって動く。まけてもお金はへらない・びりの人ほどうれしい、がきまり
import { CONFIG } from '../config.js';
import { distancesFrom } from './board.js';
import { randomInt, pickOne, shuffle } from './random.js';
import { createQuiz } from './quiz.js';

const C = CONFIG.party;
export const JANKEN_HANDS = ['✊', '✌️', '✋'];
export const jankenWinner = (a, b) => [0, -1, 1][(a - b + 3) % 3]; // 1：a の勝ち・-1：b の勝ち・0：あいこ（グー0・チョキ1・パー2）

export function createParty(context) {
  const { state, board, emit, money, r10, yr, ranking, worth } = context;
  const P = state.players;
  const on = () => state.opts.party !== false;
  const mult = (a, b) => r10(a + b * yr());

  // ---------- じゃんけん：同じマスに止まった人と。勝ちはたくさん・まけても少しもらえる ----------
  function meet(p) {
    // だれとするか（いなければ -1）。同じ 2人は every か月あける
    if (!on() || !context.has('janken') || !state.round) return -1;
    const key = (q) => [p, q].sort().join('');
    const c = P.filter(
      (q) => q.i !== p && q.at === P[p].at && state.round - (state.jan[key(q.i)] ?? -99) >= C.janken.every,
    );
    if (!c.length) return -1;
    const q = pickOne(state, c).i;
    state.jan[key(q)] = state.round;
    return q;
  }
  function janken(a) {
    // →おわったら true・あいこならもう一度（3回あいこでなかよし賞）
    const p = state.turn;
    const q = state.pend.q;
    const h = (v) => (v >= 0 && v <= 2 ? v | 0 : randomInt(state, 0, 2));
    const x = h(a.a);
    const y = h(a.b);
    const w = jankenWinner(x, y);
    const n = (state.pend.n = (state.pend.n || 0) + 1);
    const win = w > 0 ? p : w < 0 ? q : -1;
    const end = w || n >= C.janken.ties;
    emit('janken', { p, q, a: x, b: y, win, n, end: !!end });
    if (!end) return false;
    if (w) {
      P[win].n.jan++;
      money(win, mult(C.janken.win, C.janken.winYear), 'jan');
      money(win === p ? q : p, mult(C.janken.lose, C.janken.loseYear), 'jan');
    } else for (const i of [p, q]) money(i, mult(C.janken.tie, C.janken.tieYear), 'jan');
    return true;
  }

  // ---------- 年のおわりのクイズ大会（12月）：みんな 1問ずつ。ぜんいんせいかいで、みんなにおまけ ----------
  function openCup() {
    if (!on() || state.month !== 12) return false;
    state.cup = { ok: [] };
    emit('cup', { act: 'open', year: state.year });
    askCup(0);
    return true;
  }
  function askCup(who) {
    const q = createQuiz(board, state, P[who]);
    state.asked.push(q.key);
    if (state.asked.length > 40) state.asked.shift();
    state.pend = { q, who };
    state.phase = 'cup';
  }
  function answerCup(a) {
    // →おわったら true
    const { q, who } = state.pend;
    const ok = a.choice === q.answer;
    ok ? P[who].quizOk++ : P[who].quizNg++;
    state.cup.ok.push(ok);
    emit('cup', { act: 'answer', p: who, ok, choice: a.choice, q });
    if (who + 1 < P.length) {
      askCup(who + 1);
      return false;
    }
    const all = P.length > 1 && state.cup.ok.every(Boolean);
    const rows = P.map((p, i) => ({
      p: i,
      ok: state.cup.ok[i],
      d:
        (state.cup.ok[i] ? mult(C.cup.right, C.cup.rightYear) : mult(C.cup.wrong, 50)) +
        (all ? mult(C.cup.all, C.cup.allYear) : 0),
    }));
    state.cup = null;
    state.pend = null;
    emit('cup', { act: 'end', rows, all });
    for (const r of rows) money(r.p, r.d, 'cup');
    return true;
  }

  // ---------- ノリノリ：はなれてまけている人だけ。3か月さいころ＋2・赤のマスでへらない ----------
  function nori() {
    if (P.length < 2 || !context.has('nori')) return;
    const r = ranking();
    const l = r.at(-1);
    if (r[0].worth <= 0 || l.worth > r[0].worth * C.nori.gap || P[l.p].fx.nori) return;
    P[l.p].fx.nori = C.nori.months + (l.p === state.turn ? 1 : 0);
    emit('nori', { p: l.p });
  }
  const mod = (p) => (P[p].fx.nori ? C.nori.plus : 0) - (P[p].items.includes('rock') ? C.rock.dice : 0); // さいころの合計に足す数

  // ---------- ふしぎな石：重い（さいころ−1）けれど、しらべてくれるまちまではこぶと宝物 ----------
  function rock(p) {
    const pl = P[p];
    if (!pl.items.includes('rock')) {
      pl.rock = null;
      return;
    }
    if (pl.rock && board.towns[pl.rock]) return;
    const d = distancesFrom(board, pl.at);
    const far = board.townIds.filter((t) => {
      const x = d[board.towns[t].node];
      return x >= C.rock.from && x <= C.rock.to;
    });
    const any = board.townIds.filter((t) => d[board.towns[t].node] > 0);
    pl.rock = pickOne(state, far.length ? far : any);
    emit('rock', { p, town: pl.rock });
  }
  function deliver(p, town) {
    const pl = P[p];
    const k = pl.items.indexOf('rock');
    if (k < 0 || pl.rock !== town) return;
    pl.items.splice(k, 1);
    pl.rock = null;
    pl.n.rock++;
    emit('treasure', { p, town });
    money(p, mult(C.rock.prize, C.rock.perYear), 'rock');
  }

  // ---------- 大きなバッグ（カプセル屋） ----------
  const bagOf = (p) => P[p].bag || CONFIG.bag;
  const bagNext = (p) => {
    const x = C.bag.find((b) => b[0] > bagOf(p));
    return x ? { size: x[0], price: r10(x[1] * (1 + 0.3 * yr())) } : null;
  };
  function buyBag(p) {
    const x = bagNext(p);
    if (!state.pend.stock || !x || P[p].money < x.price) throw new Error('買えない バッグ');
    P[p].bag = x.size;
    emit('bag', { p, size: x.size, price: x.price });
    money(p, -x.price, 'store');
  }

  // ---------- けっせん：お店をもってはじまる 1年 ----------
  function duel() {
    const pool = shuffle(
      state,
      board.shops
        .map((b) => b.i)
        .filter((i) => board.shops[i].cat !== 'dream' && board.shops[i].price >= 200 && board.shops[i].price <= 1800),
    );
    const used = new Set();
    const rows = P.map((p) => ({ p: p.i, shops: [], v: 0 }));
    for (let k = 0; k < C.duel.shops; k++) {
      for (const r of rows) {
        const want = (C.duel.value - r.v) / (C.duel.shops - k);
        const c = pool
          .filter((i) => state.shops[i].o < 0 && !used.has(board.shops[i].town))
          .sort((a, b) => Math.abs(board.shops[a].price - want) - Math.abs(board.shops[b].price - want))
          .slice(0, 4);
        if (!c.length) continue;
        const i = pickOne(state, c);
        used.add(board.shops[i].town);
        state.shops[i] = { o: r.p, l: 1 };
        r.shops.push(i);
        r.v += board.shops[i].price;
      }
    }
    emit('duel', { rows });
    for (const p of P) p.history = [worth(p.i)];
  }
  return { meet, janken, openCup, answerCup, nori, mod, rock, deliver, bagOf, bagNext, buyBag, duel };
}
