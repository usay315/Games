// 出来事の ルール（頭脳の つづき。画面なし）：土地だけの 出来事・まちの なかま・三大めぐり・にじいろ列車・年の ニュース・
// お店の 種類の 出来事・天気の よほうと そなえ・新しい 線路・おみくじ。engine.js が 使う 道具（K）を うけとって 動く
import { CONFIG } from '../config.js';
import { ITEMS } from './items.js';
import { distFrom, openPlan } from './board.js';
import { int, pick, next, shuffle } from './random.js';

const C = CONFIG;
const NONE = -1;
export const NEWS = ['boom', 'expo', 'newtrain', 'quizcup', 'capfes', 'stars', 'sale', 'bumper'];
export const LUCK = [
  ['大吉', 600],
  ['中吉', 400],
  ['小吉', 260],
  ['すえ吉', 140],
];

export function createHappenings(K) {
  const { S, B, D, emit, money, r10, yr, capsule, give, income, worth, rankOf, ranking, shopsOf } = K;
  const T = (id) => B.towns[id];
  const P = S.players;
  const mult = (a, b) => r10(a + b * yr());

  // 新しい 遊びは 少しずつ（feat：もう 知っている 数。'all' なら ぜんぶ）
  const has = (f) =>
    S.opts.feat === 'all' ||
    C.features.indexOf(f) < (S.opts.feat | 0) + C.newByYear[Math.min(S.year, C.newByYear.length) - 1];

  // ---------- まちの なかま ----------
  const friendOf = (town) => (D.friends || []).find((f) => f.town === town) || null;
  const power = (p, pw) => P[p].friends.reduce((n, t) => n + (friendOf(t)?.pw === pw ? 1 : 0), 0);
  function join(p, town) {
    const f = friendOf(town);
    if (!f || P[p].friends.includes(town)) return;
    P[p].friends.push(town);
    emit('friend', { p, town });
  }
  function helpTurn(p) {
    // 番の はじめ：さいころを ふやして くれる なかま
    const pl = P[p];
    if (!S.round || S.round % C.friend.every || pl.helped === S.round) return;
    const f = pl.friends.find((t) => friendOf(t)?.pw === 'dice');
    if (!f) return;
    pl.helped = S.round;
    pl.fx.dice = (pl.fx.dice || 0) + 1;
    emit('help', { p, town: f, pw: 'dice' });
  }
  function friendGuard(p) {
    const pl = P[p];
    const f = pl.friends.find((t) => friendOf(t)?.pw === 'guard');
    if (!f || pl.fx.tired) return null;
    pl.fx.tired = C.friend.guard;
    return f;
  }

  // ---------- 三大めぐり・ごとうち出来事・博らん会（まちに 止まった とき） ----------
  function stamp(p, id, first) {
    if (first) {
      for (const t of (D.trios || []).filter((x) => x.towns.includes(id) && x.towns.every((q) => T(q)))) {
        const n = t.towns.filter((q) => P[p].visited[q]).length;
        emit('trio', { p, id: t.id, n, town: id });
        money(p, n === 3 ? mult(C.trio.all, C.trio.perYear) : mult(C.trio.stamp, 80), 'trio');
        if (n === 3) P[p].n.trio++;
      }
    }
    if (S.news?.id === 'expo' && S.news.town === id && !S.news.got.includes(p)) {
      S.news.got.push(p);
      emit('expo', { p, town: id });
      money(p, mult(C.news.expo, C.news.expoYear), 'expo');
      give(p, 'capsule', 'expo');
    }
  }
  function local(p, id) {
    // その 県（国）に、その年 はじめて 止まった とき
    const a = T(id).area;
    const pl = P[p];
    const e = (D.events || []).find((x) => x.area === a);
    if (!e || pl.local[a] === S.year) return;
    const none = !Object.values(pl.local).includes(S.year);
    if (!(none && (S.month >= 9 || S.month <= 3)) && next(S) > C.local.p) return;
    pl.local[a] = S.year;
    pl.n.local++;
    const hot = !!e.m?.includes(S.month);
    const k = hot ? C.local.season : 1;
    emit('local', { p, area: a, town: id, hot });
    if (e.do === 'money') money(p, mult(C.local.money, C.local.perYear) * k, 'local');
    else {
      if (hot) money(p, mult(C.local.money, C.local.perYear), 'local');
      if (e.do === 'capsule') give(p, 'capsule', 'local');
      else if (e.do === 'dice') pl.fx.dice = (pl.fx.dice || 0) + 1;
      else if (e.do === 'sale') pl.fx.sale = 1;
      else if (e.do === 'guard') give(p, S.opts.pest === 'off' || P.length < 2 ? 'capsule' : 'charm', 'local');
    }
  }

  // ---------- にじいろ列車：追いつくと いい ことが ある ----------
  function rainbowMonth() {
    if (S.rb) {
      if (--S.rb.left <= 0) {
        emit('rainbow', { act: 'bye', from: S.rb.at });
        S.rb = null;
      } else {
        const from = S.rb.at;
        const path = [];
        for (let i = 0; i < C.rainbow.step; i++) {
          const c = B.nodes[S.rb.at].to.map((x) => x.n).filter((n) => n !== S.rb.prev && !P.some((q) => q.at === n));
          if (!c.length) break;
          S.rb.prev = S.rb.at;
          S.rb.at = pick(S, c);
          path.push(S.rb.at);
        }
        if (path.length) emit('rainbow', { act: 'move', from, path });
      }
    }
    if (!S.rb && C.rainbow.months.includes(S.month) && has('rainbow')) {
      // びりの 人の 近くに あらわれる
      const last = ranking().at(-1).p;
      const d = distFrom(B, P[last].at);
      const c = B.nodes.filter((n) => n.to.length && d[n.i] >= 4 && d[n.i] <= 9 && !P.some((q) => q.at === n.i));
      if (!c.length) return;
      S.rb = { at: pick(S, c).i, prev: NONE, left: C.rainbow.stay };
      emit('rainbow', { act: 'come', at: S.rb.at });
    }
  }
  function rainbowCatch(p) {
    const last = P.length > 1 && rankOf(p) === P.length - 1;
    S.rb = null;
    P[p].n.rb++;
    emit('rainbow', { act: 'catch', p, last });
    money(p, mult(C.rainbow.money, C.rainbow.perYear) * (last ? C.rainbow.last : 1), 'rainbow');
    give(p, 'capsule', 'rainbow');
  }

  // ---------- 年の ニュース（1年 つづく） ----------
  function news() {
    if (!has('news') || S.month !== (S.year === 1 ? 5 : 4)) return;
    let c = NEWS.filter((n) => !S.newsUsed.includes(n));
    if (!c.length) {
      S.newsUsed = [];
      c = NEWS;
    }
    const id = pick(S, c);
    const n = { id, got: [] };
    S.newsUsed.push(id);
    if (id === 'boom') {
      const cats = Object.keys(C.cat.months)
        .flatMap((m) => C.cat.months[m])
        .filter((k) => B.shops.some((s) => s.cat === k));
      n.cat = pick(S, cats);
    }
    if (id === 'expo') {
      const d = distFrom(B, P[ranking().at(-1).p].at);
      const l = B.townIds.filter((t) => d[T(t).node] >= 5 && d[T(t).node] <= 16 && T(t).node !== S.goal);
      n.town = pick(S, l.length ? l : B.townIds);
    }
    S.news = n;
    if (id === 'newtrain') {
      P.forEach((p) => {
        p.fx.pass = Math.max(p.fx.pass || 0, 4);
      });
    }
    emit('news', { ...n, year: S.year });
    if (id === 'stars') stars();
  }
  function stars() {
    const c = shuffle(
      S,
      B.nodes.filter((x) => x.kind !== 'town' && x.to.length && !S.drops[x.i]).map((x) => x.i),
    ).slice(0, 5);
    for (const n of c) S.drops[n] = mult(C.news.star, 150);
    emit('stars', { spots: c });
  }

  // ---------- お店の 種類の 出来事（畑は 豊作・海は 大漁…） ----------
  function catDay() {
    const l = C.cat.months[S.month];
    if (!l || !has('cat') || (S.month === 5 && S.year === 1 && has('news'))) return;
    const own = l.filter((c) => S.shops.some((s, i) => s.o >= 0 && B.shops[i].cat === c));
    if (!own.length) return;
    const cat = pick(S, own);
    const rows = P.map((p) => {
      const s = shopsOf(p.i).filter((i) => B.shops[i].cat === cat);
      return {
        p: p.i,
        shops: s,
        d: s.length ? Math.max(mult(C.cat.min, C.cat.min), r10(s.reduce((v, i) => v + income(i), 0) * C.cat.rate)) : 0,
      };
    }).filter((r) => r.d);
    emit('catday', { cat, month: S.month, rows });
    for (const r of rows) money(r.p, r.d, 'catday');
  }

  // ---------- 天気：よほう → そなえる → 来る（それる ことも ある） ----------
  const KIND =
    B.id === 'world'
      ? { 8: ['rain', ['asia', 'namerica', 'europe']], 1: ['snow', ['europe', 'namerica', 'asia']] }
      : {
          8: ['typhoon', ['kyushu', 'shikoku', 'kinki', 'chubu', 'kanto', 'chugoku']],
          1: ['snow', ['hokkaido', 'tohoku', 'chubu']],
        };
  const inR = (p, r) => shopsOf(p).filter((i) => B.shops[i].cat !== 'dream' && T(B.shops[i].town).region === r);
  const sumR = (p, r) => inR(p, r).reduce((v, i) => v + income(i), 0);
  function warn() {
    const k = KIND[S.month];
    if (!k || !has('weather')) return;
    const c = k[1]
      .map((r) => ({ r, n: P.filter((p) => inR(p.i, r).length).length }))
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n);
    if (!c.length) return;
    S.fc = {
      kind: k[0],
      region: pick(S, c.slice(0, 2)).r,
      m: (S.month % 12) + 1,
      odds: pick(S, C.storm.odds),
      safe: [],
    };
    emit('warn', { ...S.fc, safe: [] });
  }
  const prepCost = (p) =>
    S.fc && !S.fc.safe.includes(p) && inR(p, S.fc.region).length
      ? power(p, 'weather')
        ? 0
        : Math.max(20, r10(sumR(p, S.fc.region) * C.storm.cost))
      : null;
  function storm() {
    const f = S.fc;
    if (!f || f.m !== S.month) return;
    S.fc = null;
    const hit = next(S) * 10 < f.odds;
    const rows = [];
    if (hit) {
      for (const p of P) {
        const l = inR(p.i, f.region);
        if (!l.length) continue;
        let by = f.safe.includes(p.i) ? 'prep' : power(p.i, 'weather') ? 'friend' : null;
        const k = p.items.indexOf('roof');
        if (!by && k >= 0) {
          p.items.splice(k, 1);
          by = 'roof';
        }
        if (by) {
          p.n.safe++;
          rows.push({ p: p.i, by, d: mult(C.storm.prize, 80), n: l.length });
        } else {
          for (const i of l) S.shops[i].z = 1;
          rows.push({ p: p.i, by: null, d: -Math.max(50, r10(sumR(p.i, f.region) * C.storm.loss)), n: l.length });
        }
      }
    }
    emit('storm', { kind: f.kind, region: f.region, hit, rows, odds: f.odds, safe: f.safe });
    for (const r of rows) money(r.p, r.d, 'storm');
  }

  // ---------- 新しい 線路・おみくじ・花が さく ----------
  function line() {
    if (S.month !== 10 || !has('line') || S.lines >= B.plans.length) return;
    const e = openPlan(B, S.lines);
    S.lines++;
    if (e) emit('line', { k: S.lines - 1, a: B.nodes[e.a].town, b: B.nodes[e.b].town, type: e.type });
  }
  function omikuji() {
    // 1月：下の 順位の 人ほど いい くじが 出やすい
    if (S.month !== 1) return;
    const n = P.length;
    const rows = P.map((p) => {
      const k = Math.min(3, Math.floor(next(S) * 4 * (n > 1 ? 1.15 - (rankOf(p.i) / (n - 1)) * 0.5 : 0.9)));
      return { p: p.i, k, d: mult(LUCK[k][1], LUCK[k][1] * 0.6) };
    });
    emit('omikuji', { rows });
    for (const r of rows) {
      money(r.p, r.d, 'omikuji');
      if (r.k === 0) give(r.p, 'capsule', 'omikuji');
    }
  }
  function bloom() {
    for (const p of P) {
      if (p.fx.seed && --p.fx.seed <= 0) {
        delete p.fx.seed;
        emit('bloom', { p: p.i });
        money(p.i, mult(900, 500), 'seed');
      }
    }
  }

  // 月の はじめに おきること（つぎの 順で）
  function month() {
    for (const s of S.shops) if (s.z && --s.z <= 0) delete s.z;
    bloom();
    storm();
    news();
    rainbowMonth();
    catDay();
    warn();
    line();
    omikuji();
    if (S.month === 7) {
      P.forEach((p) => {
        p.fx.dice = (p.fx.dice || 0) + 1;
      });
    } // 夏休み：つぎの さいころが 1こ ふえる（月の 絵で 知らせる）
    if (S.news?.id === 'stars' && S.month % 3 === 0) stars();
  }

  // ---------- カプセル屋 ----------
  const storeOpen = () =>
    has('store') &&
    (S.opts.feat === 'all' || (S.opts.feat | 0) > 0 || S.year > 1 ? true : S.month >= C.store.from || S.month <= 3);
  const itemPrice = (id) => r10(ITEMS[id].p * (1 + C.store.perYear * yr()));
  function stock(node) {
    // ならべる 4つ：よく つかう もの 1つ・進む もの 1つ・あとは ちがう 種類から
    if (!B.stores.has(node) || !storeOpen()) return null;
    const ok = K.usable().filter((k) => ITEMS[k].p > 0);
    const out = [];
    const put = (f) => {
      const c = ok.filter((k) => f(ITEMS[k]) && !out.includes(k));
      if (c.length) out.push(pick(S, c));
    };
    put((I) => I.kind === 'move' && I.p <= 220);
    put((I) => I.kind === 'move' && I.p > 220);
    put((I) => I.kind === 'money');
    put((I) => I.kind !== 'move');
    return out;
  }
  // 「ひこうきチケット」の 行き先 3つ：もくてきちの 近く・自分の お店の まち・どこか（同じ 番の 間は 変わらない）
  function airTowns(p) {
    const at = P[p].at;
    const d = S.goal >= 0 ? distFrom(B, S.goal) : distFrom(B, at);
    const r = { seed: (S.round * 9973 + p * 131 + at * 7) | 0 };
    const all = B.townIds.map((t) => T(t).node).filter((n) => n !== at && n !== S.goal);
    const out = [];
    const put = (l) => {
      const c = l.filter((n) => !out.includes(n));
      if (c.length) out.push(c[int(r, 0, c.length - 1)]);
    };
    put(all.filter((n) => d[n] >= 2 && d[n] <= 8));
    put(all.filter((n) => B.nodes[n].shops.some((i) => S.shops[i].o === p && S.shops[i].l < C.shop.maxLevel)));
    put(all.filter((n) => B.stores.has(n)));
    while (out.length < 3 && out.length < all.length) put(all);
    return out;
  }
  return {
    has,
    friendOf,
    power,
    join,
    helpTurn,
    friendGuard,
    stamp,
    local,
    month,
    rainbowCatch,
    stars,
    prepCost,
    storeOpen,
    itemPrice,
    stock,
    airTowns,
    worth,
  };
}
