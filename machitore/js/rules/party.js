// 家族で もりあがる ルール（頭脳の つづき。画面なし）：じゃんけん・年の おわりの クイズ大会・ノリノリ・ふしぎな 石・大きな バッグ・けっせん
// engine.js が 使う 道具（K）を うけとって 動く。まけても お金は へらない・びりの 人ほど うれしい、が きまり
import { CONFIG } from '../config.js';
import { distFrom } from './board.js';
import { int, pick, shuffle } from './random.js';
import { makeQuiz } from './quiz.js';

const C = CONFIG.party;
export const HANDS = ['✊', '✌️', '✋'];
export const janWin = (a, b) => [0, -1, 1][(a - b + 3) % 3]; // 1：a の 勝ち・-1：b の 勝ち・0：あいこ（グー0・チョキ1・パー2）

export function createParty(K) {
  const { S, B, emit, money, r10, yr, ranking, worth } = K;
  const P = S.players;
  const on = () => S.opts.party !== false;
  const mult = (a, b) => r10(a + b * yr());

  // ---------- じゃんけん：同じ マスに 止まった 人と。勝ちは たくさん・まけても 少し もらえる ----------
  function meet(p) {
    // だれと するか（いなければ -1）。同じ 2人は every か月 あける
    if (!on() || !K.has('janken') || !S.round) return -1;
    const key = (q) => [p, q].sort().join('');
    const c = P.filter((q) => q.i !== p && q.at === P[p].at && S.round - (S.jan[key(q.i)] ?? -99) >= C.jan.every);
    if (!c.length) return -1;
    const q = pick(S, c).i;
    S.jan[key(q)] = S.round;
    return q;
  }
  function janken(a) {
    // → おわったら true・あいこなら もう一度（3回 あいこで なかよし賞）
    const p = S.turn;
    const q = S.pend.q;
    const h = (v) => (v >= 0 && v <= 2 ? v | 0 : int(S, 0, 2));
    const x = h(a.a);
    const y = h(a.b);
    const w = janWin(x, y);
    const n = (S.pend.n = (S.pend.n || 0) + 1);
    const win = w > 0 ? p : w < 0 ? q : -1;
    const end = w || n >= C.jan.ties;
    emit('janken', { p, q, a: x, b: y, win, n, end: !!end });
    if (!end) return false;
    if (w) {
      P[win].n.jan++;
      money(win, mult(C.jan.win, C.jan.winYear), 'jan');
      money(win === p ? q : p, mult(C.jan.lose, C.jan.loseYear), 'jan');
    } else for (const i of [p, q]) money(i, mult(C.jan.tie, C.jan.tieYear), 'jan');
    return true;
  }

  // ---------- 年の おわりの クイズ大会（12月）：みんな 1問ずつ。ぜんいん せいかいで、みんなに おまけ ----------
  function openCup() {
    if (!on() || S.month !== 12) return false;
    S.cup = { ok: [] };
    emit('cup', { act: 'open', year: S.year });
    askCup(0);
    return true;
  }
  function askCup(who) {
    const q = makeQuiz(B, S, P[who]);
    S.asked.push(q.key);
    if (S.asked.length > 40) S.asked.shift();
    S.pend = { q, who };
    S.phase = 'cup';
  }
  function answerCup(a) {
    // → おわったら true
    const { q, who } = S.pend;
    const ok = a.choice === q.answer;
    ok ? P[who].quizOk++ : P[who].quizNg++;
    S.cup.ok.push(ok);
    emit('cup', { act: 'answer', p: who, ok, choice: a.choice, q });
    if (who + 1 < P.length) {
      askCup(who + 1);
      return false;
    }
    const all = P.length > 1 && S.cup.ok.every(Boolean);
    const rows = P.map((p, i) => ({
      p: i,
      ok: S.cup.ok[i],
      d:
        (S.cup.ok[i] ? mult(C.cup.right, C.cup.rightYear) : mult(C.cup.wrong, 50)) +
        (all ? mult(C.cup.all, C.cup.allYear) : 0),
    }));
    S.cup = null;
    S.pend = null;
    emit('cup', { act: 'end', rows, all });
    for (const r of rows) money(r.p, r.d, 'cup');
    return true;
  }

  // ---------- ノリノリ：はなれて まけて いる 人だけ。3か月 さいころ ＋2・赤の マスで へらない ----------
  function nori() {
    if (P.length < 2 || !K.has('nori')) return;
    const r = ranking();
    const l = r.at(-1);
    if (r[0].worth <= 0 || l.worth > r[0].worth * C.nori.gap || P[l.p].fx.nori) return;
    P[l.p].fx.nori = C.nori.months + (l.p === S.turn ? 1 : 0);
    emit('nori', { p: l.p });
  }
  const mod = (p) => (P[p].fx.nori ? C.nori.plus : 0) - (P[p].items.includes('rock') ? C.rock.dice : 0); // さいころの 合計に 足す 数

  // ---------- ふしぎな 石：重い（さいころ −1）けれど、しらべて くれる まちまで はこぶと 宝物 ----------
  function rock(p) {
    const pl = P[p];
    if (!pl.items.includes('rock')) {
      pl.rock = null;
      return;
    }
    if (pl.rock && B.towns[pl.rock]) return;
    const d = distFrom(B, pl.at);
    const far = B.townIds.filter((t) => {
      const x = d[B.towns[t].node];
      return x >= C.rock.from && x <= C.rock.to;
    });
    const any = B.townIds.filter((t) => d[B.towns[t].node] > 0);
    pl.rock = pick(S, far.length ? far : any);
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

  // ---------- 大きな バッグ（カプセル屋） ----------
  const bagOf = (p) => P[p].bag || CONFIG.bag;
  const bagNext = (p) => {
    const x = C.bag.find((b) => b[0] > bagOf(p));
    return x ? { size: x[0], price: r10(x[1] * (1 + 0.3 * yr())) } : null;
  };
  function buyBag(p) {
    const x = bagNext(p);
    if (!S.pend.stock || !x || P[p].money < x.price) throw new Error('買えない バッグ');
    P[p].bag = x.size;
    emit('bag', { p, size: x.size, price: x.price });
    money(p, -x.price, 'store');
  }

  // ---------- けっせん：お店を もって はじまる 1年 ----------
  function duel() {
    const pool = shuffle(
      S,
      B.shops
        .map((b) => b.i)
        .filter((i) => B.shops[i].cat !== 'dream' && B.shops[i].price >= 200 && B.shops[i].price <= 1800),
    );
    const used = new Set();
    const rows = P.map((p) => ({ p: p.i, shops: [], v: 0 }));
    for (let k = 0; k < C.duel.shops; k++) {
      for (const r of rows) {
        const want = (C.duel.value - r.v) / (C.duel.shops - k);
        const c = pool
          .filter((i) => S.shops[i].o < 0 && !used.has(B.shops[i].town))
          .sort((a, b) => Math.abs(B.shops[a].price - want) - Math.abs(B.shops[b].price - want))
          .slice(0, 4);
        if (!c.length) continue;
        const i = pick(S, c);
        used.add(B.shops[i].town);
        S.shops[i] = { o: r.p, l: 1 };
        r.shops.push(i);
        r.v += B.shops[i].price;
      }
    }
    emit('duel', { rows });
    for (const p of P) p.history = [worth(p.i)];
  }
  return { meet, janken, openCup, answerCup, nori, mod, rock, deliver, bagOf, bagNext, buyBag, duel };
}
