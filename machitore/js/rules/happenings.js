// 出来事のルール（頭脳のつづき。画面なし）：土地だけの出来事・まちのなかま・三大めぐり・にじいろ列車・年のニュース・
// お店の種類の出来事・天気のよほうとそなえ・新しい線路・おみくじ。engine.js が使う道具（K）をうけとって動く
import { CONFIG } from '../config.js';
import { ITEMS } from './items.js';
import { distancesFrom, openPlannedLine } from './board.js';
import { randomInt, pickOne, nextRandom, shuffle } from './random.js';

const C = CONFIG;
const NONE = -1;
export const NEWS_IDS = ['boom', 'expo', 'newtrain', 'quizcup', 'capfes', 'stars', 'sale', 'bumper'];
export const FORTUNES = [
  ['大吉', 600],
  ['中吉', 400],
  ['小吉', 260],
  ['すえ吉', 140],
];

export function createHappenings(context) {
  const { state, board, mapData, emit, money, r10, yr, capsule, give, income, worth, rankOf, ranking, shopsOf } =
    context;
  const T = (id) => board.towns[id];
  const P = state.players;
  const mult = (a, b) => r10(a + b * yr());

  // 新しい遊びは少しずつ（feat：もう知っている数。'all' ならぜんぶ）
  const has = (f) =>
    state.opts.feat === 'all' ||
    C.features.indexOf(f) < (state.opts.feat | 0) + C.newByYear[Math.min(state.year, C.newByYear.length) - 1];

  // ---------- まちのなかま ----------
  const friendOf = (town) => (mapData.friends || []).find((f) => f.town === town) || null;
  const power = (p, pw) => P[p].friends.reduce((n, t) => n + (friendOf(t)?.pw === pw ? 1 : 0), 0);
  function join(p, town) {
    const f = friendOf(town);
    if (!f || P[p].friends.includes(town)) return;
    P[p].friends.push(town);
    emit('friend', { p, town });
  }
  function helpTurn(p) {
    // 番のはじめ：さいころをふやしてくれるなかま
    const pl = P[p];
    if (!state.round || state.round % C.friend.every || pl.helped === state.round) return;
    const f = pl.friends.find((t) => friendOf(t)?.pw === 'dice');
    if (!f) return;
    pl.helped = state.round;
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

  // ---------- 三大めぐり・ごとうち出来事・博らん会（まちに止まったとき） ----------
  function stamp(p, id, first) {
    if (first) {
      for (const t of (mapData.trios || []).filter((x) => x.towns.includes(id) && x.towns.every((q) => T(q)))) {
        const n = t.towns.filter((q) => P[p].visited[q]).length;
        emit('trio', { p, id: t.id, n, town: id });
        money(p, n === 3 ? mult(C.trio.all, C.trio.perYear) : mult(C.trio.stamp, 80), 'trio');
        if (n === 3) P[p].n.trio++;
      }
    }
    if (state.news?.id === 'expo' && state.news.town === id && !state.news.got.includes(p)) {
      state.news.got.push(p);
      emit('expo', { p, town: id });
      money(p, mult(C.news.expo, C.news.expoYear), 'expo');
      give(p, 'capsule', 'expo');
    }
  }
  function local(p, id) {
    // その県（国）に、その年はじめて止まったとき
    const a = T(id).area;
    const pl = P[p];
    const e = (mapData.events || []).find((x) => x.area === a);
    if (!e || pl.local[a] === state.year) return;
    const none = !Object.values(pl.local).includes(state.year);
    if (!(none && (state.month >= 9 || state.month <= 3)) && nextRandom(state) > C.local.chance) return;
    pl.local[a] = state.year;
    pl.n.local++;
    const hot = !!e.m?.includes(state.month);
    const k = hot ? C.local.season : 1;
    emit('local', { p, area: a, town: id, hot });
    if (e.do === 'money') money(p, mult(C.local.money, C.local.perYear) * k, 'local');
    else {
      if (hot) money(p, mult(C.local.money, C.local.perYear), 'local');
      if (e.do === 'capsule') give(p, 'capsule', 'local');
      else if (e.do === 'dice') pl.fx.dice = (pl.fx.dice || 0) + 1;
      else if (e.do === 'sale') pl.fx.sale = 1;
      else if (e.do === 'guard') give(p, state.opts.pest === 'off' || P.length < 2 ? 'capsule' : 'charm', 'local');
    }
  }

  // ---------- にじいろ列車：追いつくといいことがある ----------
  function rainbowMonth() {
    if (state.rb) {
      if (--state.rb.left <= 0) {
        emit('rainbow', { act: 'bye', from: state.rb.at });
        state.rb = null;
      } else {
        const from = state.rb.at;
        const path = [];
        for (let i = 0; i < C.rainbow.step; i++) {
          const c = board.nodes[state.rb.at].to
            .map((x) => x.n)
            .filter((n) => n !== state.rb.prev && !P.some((q) => q.at === n));
          if (!c.length) break;
          state.rb.prev = state.rb.at;
          state.rb.at = pickOne(state, c);
          path.push(state.rb.at);
        }
        if (path.length) emit('rainbow', { act: 'move', from, path });
      }
    }
    if (!state.rb && C.rainbow.months.includes(state.month) && has('rainbow')) {
      // びりの人の近くにあらわれる
      const last = ranking().at(-1).p;
      const d = distancesFrom(board, P[last].at);
      const c = board.nodes.filter((n) => n.to.length && d[n.i] >= 4 && d[n.i] <= 9 && !P.some((q) => q.at === n.i));
      if (!c.length) return;
      state.rb = { at: pickOne(state, c).i, prev: NONE, left: C.rainbow.stay };
      emit('rainbow', { act: 'come', at: state.rb.at });
    }
  }
  function rainbowCatch(p) {
    const last = P.length > 1 && rankOf(p) === P.length - 1;
    state.rb = null;
    P[p].n.rb++;
    emit('rainbow', { act: 'catch', p, last });
    money(p, mult(C.rainbow.money, C.rainbow.perYear) * (last ? C.rainbow.lastPlaceRate : 1), 'rainbow');
    give(p, 'capsule', 'rainbow');
  }

  // ---------- 年のニュース（1年つづく） ----------
  function news() {
    if (!has('news') || state.month !== (state.year === 1 ? 5 : 4)) return;
    let c = NEWS_IDS.filter((n) => !state.newsUsed.includes(n));
    if (!c.length) {
      state.newsUsed = [];
      c = NEWS_IDS;
    }
    const id = pickOne(state, c);
    const n = { id, got: [] };
    state.newsUsed.push(id);
    if (id === 'boom') {
      const cats = Object.keys(C.shopEvent.months)
        .flatMap((m) => C.shopEvent.months[m])
        .filter((k) => board.shops.some((s) => s.cat === k));
      n.cat = pickOne(state, cats);
    }
    if (id === 'expo') {
      const d = distancesFrom(board, P[ranking().at(-1).p].at);
      const l = board.townIds.filter((t) => d[T(t).node] >= 5 && d[T(t).node] <= 16 && T(t).node !== state.goal);
      n.town = pickOne(state, l.length ? l : board.townIds);
    }
    state.news = n;
    if (id === 'newtrain') {
      P.forEach((p) => {
        p.fx.pass = Math.max(p.fx.pass || 0, 4);
      });
    }
    emit('news', { ...n, year: state.year });
    if (id === 'stars') stars();
  }
  function stars() {
    const c = shuffle(
      state,
      board.nodes.filter((x) => x.kind !== 'town' && x.to.length && !state.drops[x.i]).map((x) => x.i),
    ).slice(0, 5);
    for (const n of c) state.drops[n] = mult(C.news.star, 150);
    emit('stars', { spots: c });
  }

  // ---------- お店の種類の出来事（畑は豊作・海は大漁…） ----------
  function catDay() {
    const l = C.shopEvent.months[state.month];
    if (!l || !has('cat') || (state.month === 5 && state.year === 1 && has('news'))) return;
    const own = l.filter((c) => state.shops.some((s, i) => s.o >= 0 && board.shops[i].cat === c));
    if (!own.length) return;
    const cat = pickOne(state, own);
    const rows = P.map((p) => {
      const s = shopsOf(p.i).filter((i) => board.shops[i].cat === cat);
      return {
        p: p.i,
        shops: s,
        d: s.length
          ? Math.max(
              mult(C.shopEvent.min, C.shopEvent.min),
              r10(s.reduce((v, i) => v + income(i), 0) * C.shopEvent.rate),
            )
          : 0,
      };
    }).filter((r) => r.d);
    emit('catday', { cat, month: state.month, rows });
    for (const r of rows) money(r.p, r.d, 'catday');
  }

  // ---------- 天気：よほう→そなえる→来る（それることもある） ----------
  const KIND =
    board.id === 'world'
      ? { 8: ['rain', ['asia', 'namerica', 'europe']], 1: ['snow', ['europe', 'namerica', 'asia']] }
      : {
          8: ['typhoon', ['kyushu', 'shikoku', 'kinki', 'chubu', 'kanto', 'chugoku']],
          1: ['snow', ['hokkaido', 'tohoku', 'chubu']],
        };
  const inR = (p, r) => shopsOf(p).filter((i) => board.shops[i].cat !== 'dream' && T(board.shops[i].town).region === r);
  const sumR = (p, r) => inR(p, r).reduce((v, i) => v + income(i), 0);
  function warn() {
    const k = KIND[state.month];
    if (!k || !has('weather')) return;
    const c = k[1]
      .map((r) => ({ r, n: P.filter((p) => inR(p.i, r).length).length }))
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n);
    if (!c.length) return;
    state.fc = {
      kind: k[0],
      region: pickOne(state, c.slice(0, 2)).r,
      m: (state.month % 12) + 1,
      odds: pickOne(state, C.storm.odds),
      safe: [],
    };
    emit('warn', { ...state.fc, safe: [] });
  }
  const prepCost = (p) =>
    state.fc && !state.fc.safe.includes(p) && inR(p, state.fc.region).length
      ? power(p, 'weather')
        ? 0
        : Math.max(20, r10(sumR(p, state.fc.region) * C.storm.cost))
      : null;
  function storm() {
    const f = state.fc;
    if (!f || f.m !== state.month) return;
    state.fc = null;
    const hit = nextRandom(state) * 10 < f.odds;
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
          for (const i of l) state.shops[i].z = 1;
          rows.push({ p: p.i, by: null, d: -Math.max(50, r10(sumR(p.i, f.region) * C.storm.loss)), n: l.length });
        }
      }
    }
    emit('storm', { kind: f.kind, region: f.region, hit, rows, odds: f.odds, safe: f.safe });
    for (const r of rows) money(r.p, r.d, 'storm');
  }

  // ---------- 新しい線路・おみくじ・花がさく ----------
  function line() {
    if (state.month !== 10 || !has('line') || state.lines >= board.plans.length) return;
    const e = openPlannedLine(board, state.lines);
    state.lines++;
    if (e) emit('line', { k: state.lines - 1, a: board.nodes[e.a].town, b: board.nodes[e.b].town, kind: e.type });
  }
  function omikuji() {
    // 1月：下の順位の人ほどいいくじが出やすい
    if (state.month !== 1) return;
    const n = P.length;
    const rows = P.map((p) => {
      const k = Math.min(3, Math.floor(nextRandom(state) * 4 * (n > 1 ? 1.15 - (rankOf(p.i) / (n - 1)) * 0.5 : 0.9)));
      return { p: p.i, k, d: mult(FORTUNES[k][1], FORTUNES[k][1] * 0.6) };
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

  // 月のはじめにおきること（つぎの順で）
  function month() {
    for (const s of state.shops) if (s.z && --s.z <= 0) delete s.z;
    bloom();
    storm();
    news();
    rainbowMonth();
    catDay();
    warn();
    line();
    omikuji();
    if (state.month === 7) {
      P.forEach((p) => {
        p.fx.dice = (p.fx.dice || 0) + 1;
      });
    } // 夏休み：つぎのさいころが 1こふえる（月の絵で知らせる）
    if (state.news?.id === 'stars' && state.month % 3 === 0) stars();
  }

  // ---------- カプセル屋 ----------
  const storeOpen = () =>
    has('store') &&
    (state.opts.feat === 'all' || (state.opts.feat | 0) > 0 || state.year > 1
      ? true
      : state.month >= C.store.from || state.month <= 3);
  const itemPrice = (id) => r10(ITEMS[id].price * (1 + C.store.perYear * yr()));
  function stock(node) {
    // ならべる 4つ：よくつかうもの 1つ・進むもの 1つ・あとはちがう種類から
    if (!board.stores.has(node) || !storeOpen()) return null;
    const ok = context.usable().filter((k) => ITEMS[k].price > 0);
    const out = [];
    const put = (f) => {
      const c = ok.filter((k) => f(ITEMS[k]) && !out.includes(k));
      if (c.length) out.push(pickOne(state, c));
    };
    put((I) => I.kind === 'move' && I.price <= 220);
    put((I) => I.kind === 'move' && I.price > 220);
    put((I) => I.kind === 'money');
    put((I) => I.kind !== 'move');
    return out;
  }
  // 「ひこうきチケット」の行き先 3つ：もくてきちの近く・自分のお店のまち・どこか（同じ番の間は変わらない）
  function airTowns(p) {
    const at = P[p].at;
    const d = state.goal >= 0 ? distancesFrom(board, state.goal) : distancesFrom(board, at);
    const r = { seed: (state.round * 9973 + p * 131 + at * 7) | 0 };
    const all = board.townIds.map((t) => T(t).node).filter((n) => n !== at && n !== state.goal);
    const out = [];
    const put = (l) => {
      const c = l.filter((n) => !out.includes(n));
      if (c.length) out.push(c[randomInt(r, 0, c.length - 1)]);
    };
    put(all.filter((n) => d[n] >= 2 && d[n] <= 8));
    put(
      all.filter((n) => board.nodes[n].shops.some((i) => state.shops[i].o === p && state.shops[i].l < C.shop.maxLevel)),
    );
    put(all.filter((n) => board.stores.has(n)));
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
