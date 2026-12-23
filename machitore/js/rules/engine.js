// まちトレ！の 頭脳（ルール）。画面・音・3D は 知らない。Node でも 動く（道具の 自動バランス監査が 何千回も 遊ぶ）
// ・ようす（state）は ふつうの JSON。そのまま 保存・再開 できる
// ・apply(手) を よぶと ようすが 進み、起きた ことの ならび（events）を 返す。画面は それを 順に 見せるだけ
// ・手：roll さいころ／item アイテム／prep そなえる／give わける／move 行き先／answer クイズ／buy・grow・capsule・sell・leave まち／discard すてる
// ・土地の 出来事・年の ニュース・天気 などは happenings.js
import { CONFIG, byYears } from '../config.js';
import { ITEMS } from './items.js';
import { buildBoard, distFrom, reachable, openPlan } from './board.js';
import { int, pick, next, weighted, shuffle } from './random.js';
import { makeQuiz } from './quiz.js';
import { createHappenings } from './happenings.js';
import { createTrip } from './trip.js';
import { createParty } from './party.js';
import { createSpots } from './spots.js';
import { whyShop } from './shop-stories.js';

const C = CONFIG;
const NONE = -1;

export function newState(D, o) {
  return {
    v: 1,
    map: D.id,
    regions: o.regions || null,
    seed: (o.seed ?? Date.now()) | 0,
    opts: {
      years: o.years ?? 3,
      pest: o.pest ?? 'on',
      tricks: (o.tricks ?? true) && !o.coop,
      riddle: !!o.riddle,
      cheer: o.cheer ?? true,
      feat: o.feat ?? 'all',
      coop: o.coop || 0,
      far: o.far || 'normal',
      party: o.party ?? true,
      map: o.map || 2,
      ...(o.duel ? { duel: true } : {}),
    },
    players: o.players.map((p, i) => ({
      i,
      char: p.char,
      name: p.name,
      human: !!p.human,
      level: p.level || 'normal',
      quizLv: p.quizLv || 2,
      weak: p.weak || [],
      ...(p.skin ? { skin: p.skin } : {}),
      ...(p.plus ? { plus: p.plus } : {}),
      money: 0,
      at: 0,
      items: [],
      fx: {},
      visited: {},
      arrived: 0,
      quizOk: 0,
      quizNg: 0,
      history: [],
      ...(o.carry ? { carry: o.carry[i] } : {}),
    })),
    ...(o.custom?.length ? { custom: o.custom } : {}),
    ...(o.leg ? { leg: o.leg } : {}),
    shops: [],
    turn: 0,
    month: C.start.month,
    year: 1,
    round: 0,
    phase: 'start',
    goal: NONE,
    hints: 0,
    goalFrom: 0,
    pest: { on: NONE, age: 0, belly: 0, sleep: 0, from: NONE, guard: 0 },
    drops: {},
    pend: null,
    asked: [],
    over: null,
  };
}

// まえの 版で 保存した ようすも、そのまま 読める（足りない ところを うめる）
function upgrade(S) {
  S.opts.feat ??= 0;
  S.opts.coop ??= 0;
  S.opts.far ??= 'near';
  S.rb ??= null;
  S.fc ??= null;
  S.news ??= null;
  S.newsUsed ??= [];
  S.lines ??= 0;
  S.jan ??= {};
  S.cup ??= null;
  S.opts.party ??= true;
  S.opts.map ??= 1;
  for (const p of S.players) {
    p.friends ??= [];
    p.local ??= {};
    p.bank ??= 0;
    p.n ??= {};
    for (const k of ['rb', 'trio', 'local', 'safe', 'shop', 'drop', 'star', 'ms', 'jan', 'rock']) p.n[k] ??= 0;
    p.bag ??= C.bag;
    p.rock ??= null;
    p.areas ??= {};
    p.km ??= 0;
    p.ms ??= null;
    p.trail ??= [];
    p.won ??= [];
    p.why ??= [];
  }
}

export function createGame(D, optsOrState) {
  const S = optsOrState.v ? optsOrState : newState(D, optsOrState);
  upgrade(S);
  const B = buildBoard(D, {
    far: S.opts.far,
    regions: S.regions,
    custom: S.custom,
    map: S.opts.map,
    dream: byYears(C.dream.price, (S.dreamYears ??= S.opts.years)),
  });
  for (let k = 0; k < S.lines; k++) openPlan(B, k);
  while (S.shops.length < B.shops.length) S.shops.push({ o: NONE, l: 0 });
  let ev = [];
  const emit = (e, o = {}) => {
    ev.push({ e, ...o });
  };
  const P = () => S.players[S.turn];
  const yr = () => S.year - 1;
  const grow = (o, k = 'base') => o[k] + o.perYear * yr();

  // ---------- しらべる ----------
  const town = (node) => {
    const n = B.nodes[node];
    return n.kind === 'town' ? B.towns[n.town] : null;
  };
  const shopsOf = (p) =>
    S.shops.reduce((a, s, i) => {
      if (s.o === p) a.push(i);
      return a;
    }, []);
  const coop = S.opts.coop > 0; // みんなで：まちの スターは、だれの お店でも ぜんぶ 売れたら
  const fullTown = (node, p) => {
    const l = B.nodes[node].shops;
    return l.length > 0 && l.every((i) => (coop ? S.shops[i].o >= 0 : S.shops[i].o === p));
  };
  const income = (i) => {
    // お店 1つの 1年の もうけ（まちの スター・なかまの 力・年の ニュースで ふえる）
    const s = S.shops[i];
    const b = B.shops[i];
    if (b.cat === 'dream') return b.income;
    return Math.round(
      b.income *
        (1 + (Math.max(1, s.l) - 1) * C.shop.growGain) *
        (s.o >= 0 && fullTown(b.node, s.o) ? C.shop.fullTown : 1) *
        (s.o >= 0 ? 1 + C.friend.shop * H.power(s.o, b.cat) : 1) *
        (S.news?.id === 'boom' && S.news.cat === b.cat ? C.news.boom : 1),
    );
  };
  const worth = (p) =>
    S.players[p].money +
    S.players[p].bank +
    (S.players[p].fx.seed ? ITEMS.seed.p : 0) +
    shopsOf(p).reduce((s, i) => s + B.shops[i].price * (1 + (S.shops[i].l - 1) * C.shop.growCost), 0);
  const ranking = () =>
    S.players
      .map((p) => ({ p: p.i, worth: worth(p.i), money: p.money, shops: shopsOf(p.i).length }))
      .sort((a, b) => b.worth - a.worth || b.money - a.money);
  const rankOf = (p) => ranking().findIndex((r) => r.p === p);
  const goalKnown = () => S.goal >= 0 && (!S.opts.riddle || S.hints > C.riddleHints);
  const priceOf = (p, i) =>
    B.shops[i].cat === 'dream'
      ? B.shops[i].price
      : Math.round(
          B.shops[i].price *
            (S.players[p].fx.sale ? 0.5 : S.players[p].fx.deal ? 0.8 : 1) *
            (S.news?.id === 'sale' ? C.news.sale : 1),
        );
  const dreamOn = () => B.dream >= 0 && S.shops[B.dream].o >= 0;
  const leaders = () => {
    // 地方（世界では 州）ごとに、お店を いちばん 多く 持つ 人（同じ なら いない）
    const by = {};
    S.shops.forEach((s, i) => {
      if (s.o >= 0) {
        const r = B.towns[B.shops[i].town].region;
        ((by[r] ||= {})[s.o] ||= { n: 0, v: 0 }).n++;
        by[r][s.o].v += B.shops[i].price;
      }
    });
    return Object.fromEntries(
      Object.entries(by).map(([r, o]) => {
        const l = Object.entries(o).sort((a, b) => b[1].n - a[1].n || b[1].v - a[1].v);
        return [r, { p: +l[0][0], n: l[0][1].n }];
      }),
    );
  };
  const areaOwner = (a) => {
    const c = {};
    B.shops.forEach((b, i) => {
      if (S.shops[i].o >= 0 && B.towns[b.town].area === a) c[S.shops[i].o] = (c[S.shops[i].o] || 0) + b.price;
    });
    const l = Object.entries(c).sort((x, y) => y[1] - x[1]);
    return l.length ? +l[0][0] : NONE;
  };

  // ---------- お金 ----------
  function money(p, d, why, extra = {}) {
    d = Math.round(d);
    if (!d) return;
    S.players[p].money += d;
    emit('money', { p, d, why, left: S.players[p].money, ...extra });
  }
  const r10 = (v) => Math.round(v / 10) * 10;

  // ---------- もくてきち ----------
  const famous = new Set([
    ...(D.landmarks || []).map((m) => m.town),
    ...(D.friends || []).map((f) => f.town),
    ...(D.trios || []).flatMap((t) => t.towns),
  ]);
  // 三大めぐりの とちゅうの 人が いると、のこりの まちが もくてきちに なりやすい（あと 1つなら もっと）
  function trioWish() {
    const w = {};
    for (const t of D.trios || []) {
      for (const p of S.players) {
        const rest = t.towns.filter((q) => !p.visited[q] && B.towns[q]);
        if (rest.length && rest.length < 3 && t.towns.every((q) => B.towns[q])) {
          for (const q of rest) w[q] = Math.max(w[q] || 0, C.trio.wish[rest.length - 1]);
        }
      }
    }
    return w;
  }
  function newGoal(from) {
    const d = distFrom(B, from);
    const all = B.townIds.map((t) => B.towns[t].node).filter((n) => n !== S.goal && n !== from);
    const R = GR;
    // だれからも 近すぎない ところ：いちばん 近い 人からも any マスは はなす。せまい 地図では、地図の 広さに 合わせて ちぢめる
    const each = S.players.map((p) => distFrom(B, p.at));
    const near = (n) => Math.min(...each.map((l) => l[n]));
    const span = Math.max(...all.map((n) => d[n]));
    const k = Math.min(1, (span * 0.95) / R.to) * (S.round ? 1 : C.goal.first);
    const lo = R.from * k;
    const hi = R.to * k;
    let c = [];
    for (let q = 1; q > 0.2 && c.length < Math.min(4, all.length / 3); q -= 0.2) {
      c = all.filter((n) => d[n] >= lo * q && d[n] <= hi && near(n) >= R.any * k * q);
    }
    if (S.opts.map > 1) {
      const l = c.length ? c : all;
      const w = trioWish();
      c = l.flatMap((n) => Array(w[B.nodes[n].town] || (famous.has(B.nodes[n].town) ? C.named : 1)).fill(n));
    }
    S.goal = pick(S, c.length ? c : all);
    S.goalFrom = d[S.goal];
    S.hints = 1;
    trip.goal();
    emit('goal', { node: S.goal, dist: S.goalFrom, riddle: S.opts.riddle, known: goalKnown() });
  }
  const GR = C.goal.range[S.opts.far] || C.goal.range.normal;
  const prize = () => r10(grow(GR) + GR.perStep * S.goalFrom);

  // ---------- カラッポン ----------
  const pestForm = () =>
    S.opts.pest === 'mild'
      ? S.pest.age < C.pest.grow[0]
        ? 'chibi'
        : 'normal'
      : S.pest.age < C.pest.grow[0]
        ? 'chibi'
        : S.pest.age < C.pest.grow[1]
          ? 'normal'
          : 'giga';
  function burst(why) {
    // おなかの お金を まき散らす：だれでも ひろえる
    const b = S.pest.belly;
    S.pest.belly = 0;
    if (b < 10) return;
    const n = Math.min(8, Math.max(3, Math.round(b / 300)));
    const spots = shuffle(
      S,
      B.nodes.filter((x) => x.kind !== 'town' && x.to.length && !S.drops[x.i]).map((x) => x.i),
    ).slice(0, n);
    for (const s of spots) S.drops[s] = Math.max(10, r10(b / spots.length));
    emit('burst', { why, total: b, spots });
  }
  function attach(p, why) {
    S.pest.on = p;
    S.pest.from = NONE;
    emit('pest', { p, why, form: pestForm() });
  }
  function touch(from, to) {
    if (S.pest.on !== from || to === from) return false;
    if (coop) {
      if (S.pest.sleep > 0) return false;
      S.pest.sleep = 2;
      emit('chase', { p: from, with: to });
      return true;
    } // みんなで：出会うと 力を 合わせて ねむらせる
    if (S.pest.guard > 0 && S.pest.from === to) return false;
    S.pest.on = to;
    S.pest.from = from;
    S.pest.guard = C.pest.guard * S.players.length;
    emit('touch', { from, to, form: pestForm() });
    return true;
  }
  function mischief(p) {
    const pl = S.players[p];
    const f = pestForm();
    const base = C.pest.base[f] * (1 + C.pest.perYear * yr());
    const acts =
      f === 'giga'
        ? ['eat', 'eat', 'eat', 'gobble']
        : f === 'normal'
          ? ['eat', 'eat', 'item', 'slow', 'nap']
          : ['eat', 'eat', 'nap', 'gift'];
    let a = pick(S, acts);
    if ((a === 'item' || a === 'gobble') && !pl.items.length) a = 'eat';
    if (a === 'item') {
      const k = int(S, 0, pl.items.length - 1);
      const id = pl.items.splice(k, 1)[0];
      emit('mischief', { p, act: 'item', form: f, item: id });
      return;
    }
    if (a === 'slow') {
      pl.fx.slow = Math.max(pl.fx.slow || 0, 1);
      emit('mischief', { p, act: 'slow', form: f });
      return;
    }
    if (a === 'nap') {
      emit('mischief', { p, act: 'nap', form: f });
      return;
    }
    if (a === 'gift') {
      emit('mischief', { p, act: 'gift', form: f });
      money(p, r10(base), 'pestGift');
      return;
    }
    // 持っている お金より 多くは 食べない（お店に かえて おけば 守れる）
    const eat = Math.min(
      Math.max(0, r10(pl.money - 5)),
      Math.max(10, r10((Math.max(0, pl.money) * C.pest.eat[f] + base) * (0.7 + next(S) * 0.6))),
    );
    if (eat < 10) {
      emit('mischief', { p, act: 'empty', form: f });
      return;
    }
    if (a === 'gobble') {
      const k = int(S, 0, pl.items.length - 1);
      const id = pl.items.splice(k, 1)[0];
      emit('mischief', { p, act: 'gobble', form: f, d: eat, item: id });
    } else emit('mischief', { p, act: 'eat', form: f, d: eat });
    S.pest.belly += eat;
    money(p, -eat, 'pest');
  }
  function pestTurn(p, ok) {
    // クイズの あと。せいかいなら ふせげて 育たない
    if (ok) {
      emit('shield', { p, by: 'quiz', form: pestForm() });
      return;
    }
    const fr = H.friendGuard(p);
    if (fr) {
      emit('shield', { p, by: 'friend', town: fr, form: pestForm() });
      return;
    }
    const c = S.players[p].items.indexOf('charm');
    if (c >= 0) {
      S.players[p].items.splice(c, 1);
      emit('shield', { p, by: 'charm', form: pestForm() });
      return;
    }
    mischief(p);
    const was = pestForm();
    S.pest.age++;
    const now = pestForm();
    if (was !== now) emit('evolve', { p, form: now });
    if (was === 'giga' && S.pest.age >= C.pest.grow[1] + C.pest.gigaTurns) {
      S.pest.age = 0;
      emit('evolve', { p, form: 'chibi', tired: true });
      burst('tired');
    }
  }

  // ---------- カプセル ----------
  const usable = (p) =>
    Object.keys(ITEMS).filter(
      (k) =>
        !ITEMS[k].hide &&
        (k !== 'rock' ||
          (S.opts.party !== false && H.has('rock') && p != null && !S.players[p].items.includes('rock'))) &&
        (S.opts.tricks || ITEMS[k].kind !== 'trick') &&
        (S.opts.pest !== 'off' || ITEMS[k].need !== 'pest') &&
        (ITEMS[k].need !== 'weather' || H.has('weather')) &&
        (S.players.length > 1 || (!ITEMS[k].target && k !== 'cake')) &&
        !(coop && k === 'bye'),
    );
  function capsule(p, why) {
    const last = S.players.length > 1 && rankOf(p) === S.players.length - 1;
    return give(
      p,
      weighted(S, usable(p), (k) => ITEMS[k].w * (last ? 1 + ITEMS[k].good * C.catchup.capsule * 4 : 1)),
      why,
      last,
    );
  }
  function give(p, id, why, lucky = false) {
    // いっぱいの とき：自分の 番なら 1つ すてる・人の 番なら いちばん よくある ものと とりかえる
    if (id === 'capsule') return capsule(p, why);
    const pl = S.players[p];
    pl.items.push(id);
    emit('capsule', { p, item: id, why, lucky });
    if (pl.items.length > party.bagOf(p)) {
      if (p !== S.turn || monthly) {
        let k = 0;
        pl.items.forEach((x, i) => {
          if (ITEMS[x].w > ITEMS[pl.items[k]].w) k = i;
        });
        const out = pl.items.splice(k, 1)[0];
        emit('discard', { p, item: out, auto: true });
      }
    }
    return id;
  }
  let monthly = false; // 月の はじめの 出来事の とちゅうか（この あいだは「1つ すてる」を きかない）
  const H = createHappenings({
    S,
    B,
    D,
    emit,
    money,
    r10,
    yr,
    capsule,
    give,
    income,
    worth,
    rankOf,
    ranking,
    shopsOf,
    usable,
  });

  const trip = createTrip({ S, B, has: H.has, emit, money, r10, yr, capsule, rankOf, prize });
  const party = createParty({ S, B, has: H.has, emit, money, r10, yr, ranking, worth });

  const spots = createSpots({ S, B, D, emit, r10, yr });

  // ---------- クイズ ----------
  function ask(p, why) {
    const q = makeQuiz(B, S, S.players[p]);
    S.asked.push(q.key);
    if (S.asked.length > 40) S.asked.shift();
    S.pend = { q, why };
    S.phase = 'quiz';
    emit('quiz', { p, why });
  }

  // ---------- ハプニング ----------
  function happen(p) {
    const pl = S.players[p];
    const mult = 1 + 0.5 * yr();
    const m = S.month;
    const own = shopsOf(p);
    const list = ['wind', 'find', 'gift', 'sale', 'lost', 'fog', 'balloon'];
    if (S.players.length > 1) list.push('party');
    if (own.length) list.push('tv', 'tv');
    if (m === 12 || m <= 2) list.push('snow', 'snow');
    if (m >= 7 && m <= 8) list.push('beach', 'beach');
    const id = pick(S, list);
    const h = (o = {}) => emit('happen', { p, id, ...o });
    if (id === 'wind') {
      pl.fx.dice = (pl.fx.dice || 0) + 1;
      h();
    } else if (id === 'find') {
      h();
      money(p, r10(250 * mult), 'happen');
    } else if (id === 'snow' || id === 'beach') {
      h();
      money(p, r10(300 * mult), 'happen');
    } else if (id === 'gift') {
      h();
      capsule(p, 'happen');
    } else if (id === 'sale') {
      pl.fx.sale = 1;
      h();
    } else if (id === 'fog') {
      pl.fx.slow = 1;
      h();
    } else if (id === 'party') {
      h();
      for (const q of S.players) money(q.i, r10(150 * mult), 'happen');
    } else if (id === 'tv') {
      const s = pick(S, own);
      h({ shop: s });
      money(p, Math.max(50, r10(income(s) * 0.6)), 'happen');
    } else if (id === 'balloon') {
      const d = distFrom(B, pl.at);
      const c = B.townIds.map((t) => B.towns[t].node).filter((n) => d[n] >= 3 && d[n] <= 10 && n !== S.goal);
      const to = pick(S, c.length ? c : [B.towns[B.townIds[0]].node]);
      h({ to });
      fly(p, to, 'balloon');
      return 'town';
    } else if (id === 'lost') {
      // お金を おとした：近くの マスに ちらばる（だれでも ひろえる）
      const v = Math.max(0, r10(Math.min(Math.max(0, pl.money) * 0.1 + 60, 400 * mult)));
      const d = distFrom(B, pl.at);
      const c = shuffle(
        S,
        B.nodes.filter((x) => x.kind !== 'town' && d[x.i] > 0 && d[x.i] <= 5 && !S.drops[x.i]).map((x) => x.i),
      ).slice(0, 3);
      for (const s of c) S.drops[s] = Math.max(10, r10(v / c.length));
      h({ spots: c });
      if (v) money(p, -v, 'lost');
    }
    return null;
  }
  function fly(p, to, how) {
    const from = S.players[p].at;
    S.players[p].at = to;
    trip.flew(p, from, to);
    emit('fly', { p, from, to, how });
    trip.pass(p, to);
  }

  // ---------- 進む・止まる ----------
  function walk(p, path) {
    const pl = S.players[p];
    emit('move', { p, from: pl.at, path });
    let touched = false;
    for (const n of path) {
      trip.step(p, pl.at, n);
      pl.at = n;
      trip.pass(p, n);
      if (S.drops[n]) {
        const v = S.drops[n];
        delete S.drops[n];
        pl.n.drop++;
        money(p, v, 'drop', { node: n });
      }
      if (S.rb?.at === n) H.rainbowCatch(p);
      if (!touched && S.pest.on === p) {
        for (const q of S.players) {
          if (q.i !== p && q.at === n && touch(p, q.i)) {
            touched = true;
            break;
          }
        }
      }
    }
  }
  function land(p, exact) {
    stop(p, exact);
    trip.half(p);
  }
  function arrive(p, exact) {
    const pl = S.players[p];
    const left = S.opts.riddle ? Math.max(0, C.riddleHints + 1 - S.hints) : 0;
    let v = prize();
    const bonus = [];
    if (exact) {
      bonus.push('exact');
      v *= 1 + C.goal.exact;
    }
    if (left) {
      bonus.push('riddle');
      v *= 1 + C.goal.riddle * left;
    }
    {
      const f = H.power(p, 'goal');
      if (f) {
        bonus.push('friend');
        v *= 1 + C.friend.goal * f;
      }
    }
    pl.arrived++;
    pl.won.push(B.nodes[S.goal].town);
    emit('arrive', { p, node: S.goal, exact, left, bonus });
    money(p, r10(v), 'goal');
    {
      // おしい！賞：ちかくまで 来て いた 人ほど 多い（長い 旅が むだに ならない ように）
      const d = distFrom(B, S.goal);
      const rows = S.players
        .filter((q) => q.i !== p)
        .map((q) => ({ p: q.i, left: d[q.at], k: 1 - d[q.at] / Math.max(1, S.goalFrom) }))
        .filter((x) => x.k >= C.goal.shareFrom)
        .map((x) => ({ p: x.p, left: x.left, d: r10(prize() * C.goal.share * x.k) }));
      if (rows.length) {
        emit('close', { rows });
        for (const x of rows) money(x.p, x.d, 'close');
      }
    }
    if (S.opts.pest !== 'off' && S.players.length > 1) {
      if (pestForm() === 'giga') S.pest.age = 0;
      burst('goal');
      S.pest.sleep = 0;
      S.pest.guard = 0;
      const d = distFrom(B, S.goal);
      const far = S.players.filter((q) => q.i !== p).sort((a, b) => d[b.at] - d[a.at] || worth(b.i) - worth(a.i))[0];
      attach(far.i, 'far');
    }
    newGoal(pl.at);
  }
  function stop(p, exact) {
    const pl = S.players[p];
    const n = B.nodes[pl.at];
    const m = S.month - 1;
    if (n.kind === 'town') {
      const t = B.towns[n.town];
      const first = !pl.visited[t.id];
      pl.visited[t.id] = (pl.visited[t.id] || 0) + 1;
      emit('town', { p, town: t.id, first });
      party.deliver(p, t.id);
      trip.on(p, 'town', { first, node: n.i });
      if (pl.at === S.goal) arrive(p, exact);
      if (t.fest && t.fest.m === S.month) {
        emit('fest', { p, town: t.id });
        money(p, r10(300 + 150 * yr()), 'fest');
      }
      H.stamp(p, t.id, first);
      H.local(p, t.id);
      S.phase = 'shop';
      S.pend = { ...(S.pend || {}), grown: [], bought: 0 };
      {
        const st = H.stock(pl.at);
        if (st) S.pend.stock = st;
      }
      return;
    }
    emit('land', { p, kind: n.kind, node: n.i });
    if (n.kind === 'plus') trip.on(p, 'plus');
    const rnd = 0.7 + next(S) * 0.6;
    if (n.kind === 'plus') {
      money(
        p,
        Math.max(10, r10(grow(C.plus) * C.plus.month[m] * rnd * (pl.fx.cat ? 3 : 1) * (dreamOn() ? C.dream.plus : 1))),
        'plus',
        { cat: !!pl.fx.cat },
      );
    } else if (n.kind === 'minus' && pl.fx.nori) emit('noriguard', { p });
    else if (n.kind === 'minus') money(p, -Math.max(10, r10(grow(C.minus) * C.minus.month[m] * rnd)), 'minus');
    else if (n.kind === 'capsule') {
      capsule(p, 'tile');
      if (S.news?.id === 'capfes') capsule(p, 'news');
    } else if (n.kind === 'quiz') {
      ask(p, 'tile');
      return;
    } else if (n.kind === 'onsen') spots.onsen(p);
    else if (n.kind === 'airport' && spots.ports(p).length) {
      S.phase = 'airport';
      S.pend = null;
      return;
    } else if (n.kind === 'happen' && happen(p) === 'town') {
      land(p, false);
      return;
    }
    after(p);
  }

  // ---------- 手番の 終わり → 次の 人 → 次の 月 ----------
  function after(p) {
    if (S.players[p].items.length > party.bagOf(p)) {
      S.phase = 'discard';
      return;
    } // もちすぎ：1つ すてる
    S.pend = null;
    if (S.pest.on === p) {
      if (S.pest.sleep > 0) {
        S.pest.sleep--;
        emit('mischief', { p, act: 'sleep', form: pestForm() });
      } else {
        ask(p, 'pest');
        return;
      }
    }
    endTurn();
  }
  function endTurn() {
    const pl = P();
    if (pl.fx.again) {
      delete pl.fx.again;
      S.pend = null;
      emit('again', { p: S.turn });
      begin();
      return;
    } // もう一回チケット
    for (const k of ['cat', 'pass', 'tired', 'nori']) if (pl.fx[k] && --pl.fx[k] <= 0) delete pl.fx[k];
    if (S.pest.guard > 0) S.pest.guard--;
    S.pend = null;
    S.turn++;
    if (S.turn >= S.players.length) {
      S.turn = 0;
      endMonth();
      if (S.phase === 'over' || S.phase === 'cup') return;
    }
    begin();
  }
  function begin() {
    S.phase = 'roll';
    S.pend = null;
    emit('turn', { p: S.turn });
    H.helpTurn(S.turn);
    party.rock(S.turn);
    trip.begin(S.turn);
  }
  function endMonth() {
    S.round++;
    if (S.opts.riddle) S.hints++;
    const wasMarch = S.month === 3;
    S.month = (S.month % 12) + 1;
    if (wasMarch) settle();
    if (S.phase === 'over') return;
    emit('month', { month: S.month, year: S.year, hints: S.hints, known: goalKnown() });
    monthly = true;
    harvest();
    cheer();
    H.month();
    monthly = false;
    party.openCup();
  }
  function cheer() {
    // おうえん：3か月ごとに、下の 順位の 人ほど 少し 助ける（1位は なし）。びりには カプセルも
    if (S.players.length < 2 || !S.opts.cheer || !C.cheer.months.includes(S.month)) return;
    const r = ranking();
    const rows = r.map((x, i) => ({ p: x.p, d: r10((grow(C.cheer) * i) / (r.length - 1)) })).filter((x) => x.d);
    const last = r.at(-1).p;
    emit('cheer', { rows, last });
    for (const x of rows) money(x.p, x.d, 'cheer');
    if (S.players[last].items.length < party.bagOf(last)) capsule(last, 'cheer');
    party.nori();
  }
  function harvest() {
    const rows = S.players.map((p) => ({ p: p.i, total: 0, shops: [] }));
    S.shops.forEach((s, i) => {
      const b = B.shops[i];
      if (s.o >= 0 && b.season?.includes(S.month)) {
        rows[s.o].total += Math.max(
          10,
          r10((income(i) * C.shop.harvest * (S.news?.id === 'bumper' ? 2 : 1)) / b.season.length),
        );
        rows[s.o].shops.push(i);
      }
    });
    const hit = rows.filter((r) => r.total);
    if (!hit.length) return;
    emit('harvest', { month: S.month, rows: hit });
    for (const r of hit) money(r.p, r.total, 'harvest');
  }
  function settle() {
    // 3月の 終わり：けっさん
    const L = leaders();
    const rows = S.players.map((p) => {
      const own = shopsOf(p.i);
      const inc = own.reduce((s, i) => s + income(i), 0);
      const best = own.sort((a, b) => income(b) - income(a))[0] ?? NONE;
      const lead = Object.entries(L)
        .filter(([, v]) => v.p === p.i)
        .map(([r]) => r);
      const regionTowns = (r) => B.townIds.filter((t) => B.towns[t].region === r).length;
      const leadMoney = r10(
        lead.reduce((s, r) => s + regionTowns(r) * 0.12, 0) * (C.leader.perTown + C.leader.perYear * yr()),
      );
      const debt = p.money < 0 ? Math.round(p.money * C.debtRate) : 0;
      return { p: p.i, income: inc, best, lead, leadMoney, debt };
    });
    emit('settle', { year: S.year, rows });
    for (const p of S.players) {
      if (p.bank) {
        const v = Math.round(p.bank * 1.2);
        const was = p.bank;
        p.bank = 0;
        rows[p.i].bank = v - was;
        money(p.i, v, 'bank');
      }
    }
    for (const r of rows) {
      money(r.p, r.income, 'income');
      money(r.p, r.leadMoney, 'leader');
      money(r.p, r.debt, 'debt');
    }
    monthly = true;
    for (const p of S.players) {
      if (H.power(p.i, 'gift')) {
        emit('help', { p: p.i, town: p.friends.find((t) => H.friendOf(t)?.pw === 'gift'), pw: 'gift' });
        capsule(p.i, 'friend');
      }
    }
    monthly = false;
    for (const p of S.players) p.history.push(worth(p.i));
    emit('rank', {
      year: S.year,
      ranking: ranking(),
      history: S.players.map((p) => [...p.history]),
      last: S.year >= S.opts.years,
      team: team(),
    });
    if (S.year >= S.opts.years) {
      S.phase = 'over';
      S.over = { ranking: ranking(), team: team() };
      emit('over', S.over);
      return;
    }
    S.year++;
    if (S.news) S.news = null;
  }
  // みんなで：めあては「人数 × 長さ × むずかしさ」。みんなの そうしさんを 足した 数で きまる
  const team = () =>
    coop
      ? (() => {
          const target =
            Math.round((byYears(C.coop.base, S.opts.years) * C.coop.level[S.opts.coop] * S.players.length) / 100) * 100;
          const sum = S.players.reduce((s, p) => s + worth(p.i), 0);
          return { target, sum, ok: sum >= target };
        })()
      : null;
  function owned(p, i) {
    // お店が ふえた あと：まちの スター・なかまが 来る
    const b = B.shops[i];
    if (b.cat === 'dream') {
      emit('dream', { p, shop: i });
      return;
    }
    if (fullTown(b.node, p)) {
      S.players[p].n.star++;
      emit('star', { p, town: b.town });
      H.join(p, b.town);
    }
  }
  function pay(p, i) {
    // お店の ねだんを はらって 買う（わりびきは 1回ずつ へる）
    const pl = S.players[p];
    const v = priceOf(p, i);
    const dream = B.shops[i].cat === 'dream';
    const sale = !dream && (!!pl.fx.sale || !!pl.fx.deal);
    if (!dream) {
      if (pl.fx.sale) delete pl.fx.sale;
      else if (pl.fx.deal && --pl.fx.deal <= 0) delete pl.fx.deal;
    }
    S.shops[i] = { o: p, l: 1 };
    if (S.pend) (S.pend.new ||= []).push(i);
    emit('buy', { p, shop: i, price: v, sale });
    money(p, -v, 'buy');
    owned(p, i);
    trip.on(p, 'buy', i);
    hear(p, i);
  }

  // お店の「なぜ ここ？」を 聞いた：この 人の クイズに 出る ように なる（買った とき・画面で「なぜ？」を おした とき）
  function hear(p, i) {
    const w = whyShop(B, i);
    const l = S.players[p].why;
    if (w && !l.includes(w.key)) l.push(w.key);
    return w;
  }

  // ---------- 手 ----------
  const A = {
    start() {
      const cap = pick(
        S,
        B.townIds.filter((t) => B.nodes[B.towns[t].node].to.length >= 3),
      );
      const short = S.opts.years <= 1 ? 2 : 1;
      const duel = S.opts.duel;
      for (const p of S.players) {
        p.at = B.towns[cap].node;
        p.money = C.start.money * short * C.start.plus[p.plus || 0] + (p.carry?.money || 0);
        p.areas[B.towns[cap].area] = 1;
        p.visited[cap] = 1;
        p.trail = [cap];
        p.history = [p.money];
        for (const id of p.carry?.items || []) p.items.push(id);
      }
      emit('start', { town: cap, money: C.start.money * short, each: S.players.map((p) => p.money) });
      for (const p of S.players) {
        for (let k = 0; k < (duel ? C.party.duel.items : short) + (p.plus || 0); k++) {
          const id = pick(S, ['dice2', 'dice3', 'pick', 'heli']);
          p.items.push(id);
        }
      }
      if (duel) {
        for (const p of S.players) p.money += C.party.duel.money - C.start.money * short;
        party.duel();
      }
      newGoal(P().at);
      emit('month', { month: S.month, year: 1, hints: S.hints, known: goalKnown() });
      begin();
    },
    roll(a) {
      const pl = P();
      const fx = pl.fx;
      let n = a.dice || 1;
      if (fx.pass) n = Math.max(n, 2);
      if (fx.dice) {
        n += fx.dice;
        delete fx.dice;
      }
      const dice = a.value ? [a.value] : Array.from({ length: n }, () => int(S, 1, 6));
      let sum = dice.reduce((s, v) => s + v, 0);
      const slow = !!fx.slow;
      if (slow) {
        sum = Math.max(1, Math.ceil(sum / 2));
        if (--fx.slow <= 0) delete fx.slow;
      }
      const plus = a.value ? 0 : party.mod(pl.i);
      if (plus) sum = Math.max(1, sum + plus);
      const twin = a.lucky && dice[0] === dice[1];
      emit('roll', { p: pl.i, dice, n: sum, slow, twin, plus });
      if (twin) money(pl.i, r10(dice[0] * 100 * (1 + 0.5 * yr())), 'lucky');
      S.pend = { n: sum };
      S.phase = 'move';
    },
    move(a) {
      const pl = P();
      const R = reachable(B, pl.at, S.pend.n);
      const path = R.get(a.node);
      if (!path) throw new Error(`行けない マス ${a.node}`);
      const exact = path.length === S.pend.n;
      S.pend = null;
      walk(pl.i, path);
      trip.on(pl.i, 'steps', path.length);
      const q = party.meet(pl.i);
      if (q >= 0) {
        S.phase = 'janken';
        S.pend = { q, exact };
        return;
      }
      land(pl.i, exact);
    },
    flyto(a) {
      const p = S.turn;
      if (a.node == null) {
        after(p);
        return;
      }
      const o = spots.ports(p).find((x) => x.node === a.node);
      if (!o || S.players[p].money < o.price) throw new Error('とべない まち');
      money(p, -o.price, 'airport');
      fly(p, o.node, 'airport');
      land(p, false);
    },
    janken(a) {
      const x = S.pend.exact;
      if (party.janken(a)) {
        S.pend = null;
        land(S.turn, x);
      }
    },
    answer(a) {
      if (S.phase === 'cup') {
        if (party.answerCup(a)) begin();
        return;
      }
      const p = S.turn;
      const pl = P();
      const { q, why } = S.pend;
      const ok = a.choice === q.answer;
      ok ? pl.quizOk++ : pl.quizNg++;
      emit('answer', { p, ok, choice: a.choice, q, why });
      S.pend = null;
      if (ok) trip.on(p, 'quiz');
      if (why === 'pest') {
        pestTurn(p, ok);
        S.pend = null;
        endTurn();
        return;
      }
      const x = ok
        ? (S.news?.id === 'quizcup' ? 2 : 1) * (pl.fx.study ? 3 : 1) * (1 + C.friend.quiz * H.power(p, 'quiz'))
        : 1;
      if (ok) delete pl.fx.study;
      money(p, r10((ok ? C.quiz.right + C.quiz.perYear * yr() : C.quiz.wrong) * x), ok ? 'quizOk' : 'quizNg', { x });
      after(p);
    },
    buy(a) {
      const p = S.turn;
      const pl = P();
      const b = B.shops[a.shop];
      if (!b || b.node !== pl.at || S.shops[a.shop].o >= 0 || pl.money < priceOf(p, a.shop)) {
        throw new Error('買えない');
      }
      pay(p, a.shop);
    },
    capsule(a) {
      // カプセル屋：1回に 2つまで
      const p = S.turn;
      const pl = P();
      const k = S.pend.stock?.indexOf(a.id) ?? -1;
      const v = H.itemPrice(a.id);
      if (k < 0 || S.pend.bought >= C.store.max || pl.items.length >= party.bagOf(p) || pl.money < v) {
        throw new Error('買えない カプセル');
      }
      S.pend.stock.splice(k, 1);
      S.pend.bought++;
      pl.n.shop++;
      pl.items.push(a.id);
      emit('bought', { p, item: a.id, price: v, left: pl.money - v });
      money(p, -v, 'store');
    },
    sell(a) {
      const p = S.turn;
      const pl = P();
      const id = pl.items[a.index];
      if (!S.pend.stock || !id) throw new Error('売れない');
      const v = r10(Math.max(100, H.itemPrice(id)) * C.store.sell);
      pl.items.splice(a.index, 1);
      emit('sold', { p, item: id, price: v });
      money(p, v, 'store');
    },
    bag() {
      party.buyBag(S.turn);
    },
    sellshop(a) {
      const p = S.turn;
      const v = sellPrice(p, a.shop);
      if (v == null) throw new Error('売れない お店');
      S.shops[a.shop] = { o: NONE, l: 0 };
      (S.pend.gone ||= []).push(a.shop);
      emit('soldshop', { p, shop: a.shop, price: v });
      money(p, v, 'sellshop');
    },
    prep() {
      const p = S.turn;
      const v = H.prepCost(p);
      if (v == null || P().money < v) throw new Error('そなえられない');
      S.fc.safe.push(p);
      emit('prep', { p, price: v, region: S.fc.region });
      money(p, -v, 'prep');
    },
    give(a) {
      const p = S.turn;
      const v = r10(a.v);
      if (!coop || a.target === p || !S.players[a.target] || v < 10 || P().money < v) throw new Error('わけられない');
      emit('give', { p, target: a.target, v });
      money(p, -v, 'give');
      money(a.target, v, 'give');
    },
    grow(a) {
      const p = S.turn;
      const pl = P();
      const b = B.shops[a.shop];
      const s = S.shops[a.shop];
      const v = Math.round(b.price * C.shop.growCost);
      if (
        b.node !== pl.at ||
        b.cat === 'dream' ||
        s.o !== p ||
        s.l >= C.shop.maxLevel ||
        pl.money < v ||
        S.pend.grown.includes(a.shop)
      ) {
        throw new Error('育てられない');
      }
      s.l++;
      S.pend.grown.push(a.shop);
      emit('grow', { p, shop: a.shop, level: s.l, price: v });
      money(p, -v, 'grow');
    },
    leave() {
      after(S.turn);
    },
    discard(a) {
      const id = P().items.splice(a.index, 1)[0];
      emit('discard', { p: S.turn, item: id });
      after(S.turn);
    },
    item(a) {
      const p = S.turn;
      const pl = P();
      const k = pl.items.indexOf(a.id);
      const I = ITEMS[a.id];
      if (k < 0) throw new Error('持っていない');
      if (!canUse(a.id)) throw new Error('いまは 使えない');
      if (I.next) pl.items[k] = I.next;
      else pl.items.splice(k, 1);
      emit('item', { p, item: a.id, target: a.target, value: a.value, shop: a.shop });
      const mult = 1 + 0.6 * yr();
      const T = a.target;
      const towns = B.townIds.map((t) => B.towns[t].node).filter((n) => n !== pl.at && n !== S.goal);
      const to = (n, how) => {
        fly(p, n, how);
        return land(p, false);
      };
      switch (a.id) {
        case 'dice2':
        case 'tic3':
        case 'tic2':
        case 'tic1':
          return A.roll({ dice: 2 });
        case 'lucky':
          return A.roll({ dice: 2, lucky: true });
        case 'dice3':
          return A.roll({ dice: 3 });
        case 'dice4':
          return A.roll({ dice: 4 });
        case 'again':
          pl.fx.again = 1;
          return;
        case 'rock':
          pl.rock = null;
          return; // 手ばなす
        case 'air': {
          const c = H.airTowns(p);
          if (!c.includes(a.node)) throw new Error('えらべない まち');
          return to(a.node, 'air');
        }
        case 'home': {
          const c = towns
            .filter((n) => B.nodes[n].shops.some((i) => S.shops[i].o === p))
            .sort((x, y) => gain(p, y) - gain(p, x));
          return to(c[0], 'heli');
        }
        case 'hunt': {
          const c = towns.filter(
            (n) => B.nodes[n].shops.filter((i) => S.shops[i].o < 0 && priceOf(p, i) <= pl.money).length >= 2,
          );
          return to(pick(S, c.length ? c : towns), 'heli');
        }
        case 'cake': {
          const v = r10(150 * mult);
          money(p, v * 4, 'item');
          for (const q of S.players) if (q.i !== p) money(q.i, v, 'cake');
          return;
        }
        case 'seed':
          pl.fx.seed = 6;
          return;
        case 'bank': {
          const v = Math.floor(pl.money / 20) * 10;
          pl.bank += v;
          emit('bank', { p, v });
          return money(p, -v, 'bank');
        }
        case 'deal':
          pl.fx.deal = 3;
          return;
        case 'study':
          pl.fx.study = 1;
          return;
        case 'phone': {
          const i = a.shop;
          if (!phoneShops(p).includes(i)) throw new Error('注文 できない');
          return pay(p, i);
        }
        case 'flag': {
          const i = shopsOf(p)
            .filter((x) => B.shops[x].cat !== 'dream')
            .sort((x, y) => income(y) - income(x))[0];
          emit('flag', { p, shop: i });
          return money(p, Math.max(200, r10(income(i) * 0.5)), 'item');
        }
        case 'mirror': {
          const id = pick(S, S.players[T].items);
          return give(p, ITEMS[id].hide ? 'tic1' : id, 'mirror');
        }
        case 'soap':
          S.pest.age = 0;
          return emit('evolve', { p, form: 'chibi', soap: true });
        case 'bell': {
          const q = S.players[T];
          const from = q.at;
          q.at = pl.at;
          q.air = 1;
          return emit('bell', { p, target: T, from, to: pl.at });
        }
        case 'dice5':
          return A.roll({ dice: 5 });
        case 'pick':
          return A.roll({ value: Math.max(1, Math.min(6, a.value | 0)) });
        case 'pass':
          pl.fx.pass = 4;
          return; // この月を ふくめて 3か月 のこる ように（手番の 終わりに へる）
        case 'heli': {
          const r = regionOf(pl.at);
          const c = B.townIds
            .map((t) => B.towns[t])
            .filter((t) => t.region === r && t.node !== pl.at && t.node !== S.goal);
          fly(p, pick(S, c.length ? c : B.townIds.map((t) => B.towns[t])).node, 'heli');
          return land(p, false);
        }
        case 'jump': {
          const d = distFrom(B, S.goal);
          const c = B.townIds.map((t) => B.towns[t].node).filter((n) => d[n] > 0 && d[n] <= 7 && n !== pl.at);
          fly(p, c.length ? pick(S, c) : S.goal, 'jump');
          return land(p, false);
        }
        case 'swap': {
          const q = S.players[T];
          const x = pl.at;
          pl.at = q.at;
          q.at = x;
          pl.air = q.air = 1;
          emit('swap', { p, target: T });
          return;
        }
        case 'cash':
          return money(p, r10(500 * mult * (0.8 + next(S) * 0.8)), 'item');
        case 'sale':
          pl.fx.sale = 1;
          return;
        case 'build': {
          const s = S.shops[a.shop];
          if (s?.o !== p || s.l >= C.shop.maxLevel || a.shop === B.dream) throw new Error('育てられない');
          s.l++;
          return emit('grow', { p, shop: a.shop, level: s.l, price: 0 });
        }
        case 'cat':
          pl.fx.cat = 4;
          return;
        case 'snack':
          S.pest.sleep = 3;
          return emit('sleep', { p });
        case 'bye': {
          S.pest.on = T;
          S.pest.from = p;
          S.pest.guard = S.players.length;
          return emit('touch', { from: p, to: T, form: pestForm(), by: 'bye' });
        }
        case 'goal':
          return newGoal(pl.at);
        case 'snail':
          S.players[T].fx.slow = 2;
          return emit('snail', { p, target: T });
        case 'peek': {
          const q = S.players[T];
          const i = int(S, 0, q.items.length - 1);
          const got = q.items[i];
          const gi = pl.items.length ? int(S, 0, pl.items.length - 1) : -1;
          const give = gi >= 0 ? pl.items[gi] : null;
          q.items.splice(i, 1);
          if (give) {
            pl.items.splice(gi, 1);
            q.items.push(give);
          }
          pl.items.push(got);
          return emit('trade', { p, target: T, got, give });
        }
      }
    },
  };
  // お店を 売る：その まちに いる ときだけ・自分で きめた ときだけ（いま 買った・育てた ばかりの 店は だめ）
  const sellPrice = (p, i) => {
    const b = B.shops[i];
    const s = S.shops[i];
    return S.phase === 'shop' &&
      s?.o === p &&
      b.cat !== 'dream' &&
      b.node === S.players[p].at &&
      !S.pend.grown.includes(i) &&
      !S.pend.new?.includes(i)
      ? r10(b.price * (1 + (s.l - 1) * C.shop.growCost) * C.party.sellShop)
      : null;
  };
  const regionOf = (node) => {
    // マスの 地方：いちばん 近い 駅の
    const t = town(node);
    if (t) return t.region;
    const d = distFrom(B, node);
    return B.townIds.map((x) => B.towns[x]).sort((a, b) => d[a.node] - d[b.node])[0].region;
  };
  const gain = (p, n) =>
    B.nodes[n].shops.reduce(
      (v, i) =>
        v +
        (S.shops[i].o === p && S.shops[i].l < C.shop.maxLevel && B.shops[i].price <= S.players[p].money
          ? B.shops[i].price
          : S.shops[i].o === p
            ? 1
            : 0),
      0,
    ); // 育てられる お店が 多い まち
  const phoneShops = (p) => {
    const r = regionOf(S.players[p].at);
    return B.shops
      .map((b) => b.i)
      .filter(
        (i) =>
          B.shops[i].cat !== 'dream' &&
          S.shops[i].o < 0 &&
          B.shops[i].node !== S.players[p].at &&
          B.towns[B.shops[i].town].region === r &&
          priceOf(p, i) <= S.players[p].money,
      );
  };
  function canUse(id) {
    const p = S.turn;
    const pl = P();
    if (id === 'rock') return S.phase === 'roll' && pl.items.includes('rock');
    if (S.phase !== 'roll' || !pl.items.includes(id) || ITEMS[id].auto) return false;
    if (id === 'snack' || id === 'bye' || id === 'soap') return S.pest.on === p && (id !== 'soap' || S.pest.age > 0);
    if (id === 'home' || id === 'flag') {
      return shopsOf(p).some(
        (i) =>
          B.shops[i].cat !== 'dream' && (id === 'flag' || (B.shops[i].node !== pl.at && B.shops[i].node !== S.goal)),
      );
    }
    if (id === 'phone') return phoneShops(p).length > 0;
    if (id === 'bank') return pl.money >= 100;
    if (id === 'seed') return !pl.fx.seed;
    if (id === 'deal') return !pl.fx.deal;
    if (id === 'study') return !pl.fx.study;
    if (id === 'again') return !pl.fx.again;
    if (id === 'mirror') return S.players.some((q) => q.i !== p && q.items.length);
    if (id === 'bell') return S.players.some((q) => q.i !== p && q.at !== pl.at);
    if (id === 'build') return shopsOf(p).some((i) => B.shops[i].cat !== 'dream' && S.shops[i].l < C.shop.maxLevel);
    if (id === 'peek') return S.players.some((q) => q.i !== p && q.items.length);
    if (id === 'sale') return !pl.fx.sale;
    if (id === 'cat') return !pl.fx.cat;
    if (id === 'pass') return !pl.fx.pass;
    if (ITEMS[id].target) return S.players.length > 1;
    return true;
  }
  // いま できる 手（画面の ボタン・CPU が 使う）
  function options() {
    const pl = P();
    const ph = S.phase;
    if (ph === 'roll') {
      const c = H.prepCost(S.turn);
      return {
        roll: true,
        items: [...new Set(pl.items)].filter(canUse),
        prep: c != null ? { cost: c, can: pl.money >= c, ...S.fc } : null,
        give: coop && S.players.length > 1 && pl.money >= 100,
      };
    }
    if (ph === 'move') return { n: S.pend.n, to: reachable(B, pl.at, S.pend.n) };
    if (ph === 'cup') return { q: S.pend.q, who: S.pend.who, why: 'cup' };
    if (ph === 'airport') {
      return {
        ports: spots.ports(S.turn).map((x) => ({
          ...x,
          can: S.players[S.turn].money >= x.price,
          left: goalKnown() ? distFrom(B, S.goal)[x.node] : null,
        })),
        now: goalKnown() ? distFrom(B, S.goal)[S.players[S.turn].at] : null,
      };
    }
    if (ph === 'janken') return { q: S.pend.q, n: S.pend.n || 0 };
    if (ph === 'quiz') return { q: S.pend.q, why: S.pend.why };
    if (ph === 'discard') return { items: [...pl.items] };
    if (ph === 'shop') {
      const n = B.nodes[pl.at];
      const full = pl.items.length >= party.bagOf(S.turn) || S.pend.bought >= C.store.max;
      return {
        store: S.pend.stock
          ? {
              list: S.pend.stock.map((id) => ({
                id,
                price: H.itemPrice(id),
                can: !full && pl.money >= H.itemPrice(id),
              })),
              left: C.store.max - S.pend.bought,
              full: pl.items.length >= party.bagOf(S.turn),
              bag: party.bagNext(S.turn),
              sell: pl.items.map((id, index) => ({
                id,
                index,
                price: r10(Math.max(100, H.itemPrice(id)) * C.store.sell),
              })),
            }
          : null,
        shops: [...n.shops, ...(n.dream != null ? [n.dream] : [])].map((i) => {
          const s = S.shops[i];
          const b = B.shops[i];
          const mine = s.o === S.turn;
          const price = s.o < 0 ? priceOf(S.turn, i) : Math.round(b.price * C.shop.growCost);
          return {
            i,
            owner: s.o,
            level: s.l,
            price,
            income: income(i),
            sell: sellPrice(S.turn, i),
            can:
              s.o < 0
                ? pl.money >= price
                  ? 'buy'
                  : null
                : mine && b.cat !== 'dream' && s.l < C.shop.maxLevel && pl.money >= price && !S.pend.grown.includes(i)
                  ? 'grow'
                  : null,
          };
        }),
      };
    }
    return {};
  }
  function apply(a) {
    ev = [];
    if (S.phase === 'over') return ev;
    const need = {
      start: 'start',
      roll: 'roll',
      item: 'roll',
      prep: 'roll',
      give: 'roll',
      move: 'move',
      answer: 'quiz',
      buy: 'shop',
      grow: 'shop',
      capsule: 'shop',
      sell: 'shop',
      bag: 'shop',
      sellshop: 'shop',
      janken: 'janken',
      flyto: 'airport',
      leave: 'shop',
      discard: 'discard',
    }[a.type];
    if (S.phase !== need && !(a.type === 'answer' && S.phase === 'cup')) {
      throw new Error(`いま（${S.phase}）は できない 手：${a.type}`);
    }
    A[a.type](a);
    return ev;
  }
  // とちゅうで 変える（メニュー）：長さは いまの 年より 短く できない・人と CPUの 入れかえ
  const setYears = (y) => {
    S.opts.years = Math.max(S.year, y | 0);
  };
  const setHuman = (p, on, o = {}) => {
    Object.assign(S.players[p], { human: !!on }, o);
  };
  const actor = () => (S.phase === 'cup' ? S.pend.who : S.turn); // いま 答える 人
  const trioTowns = new Set((D.trios || []).flatMap((t) => t.towns));
  return {
    S,
    B,
    H,
    hear,
    trioTowns,
    apply,
    actor,
    party,
    bagOf: party.bagOf,
    options,
    canUse,
    setYears,
    setHuman,
    team,
    dreamOn,
    phoneShops,
    airTowns: H.airTowns,
    worth,
    income,
    ranking,
    rankOf,
    shopsOf,
    fullTown: (t, p) => fullTown(B.towns[t].node, p),
    leaders,
    areaOwner,
    goalKnown,
    prize,
    pestForm,
    priceOf,
    regionOf,
    dist: (a, b) => distFrom(B, a)[b],
  };
}
