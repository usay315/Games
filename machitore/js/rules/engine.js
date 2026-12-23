// まちトレ！の頭脳（ルール）。画面・音・3D は知らない。Node でも動く（道具の自動バランス監査が何千回も遊ぶ）
// ・ようす（state）はふつうの JSON。そのまま保存・再開できる
// ・apply(手) をよぶとようすが進み、起きたことのならび（events）を返す。画面はそれを順に見せるだけ
// ・手：roll さいころ／item アイテム／prep そなえる／give わける／move 行き先／answer クイズ／buy・grow・capsule・sell・leave まち／discard すてる
// ・土地の出来事・年のニュース・天気などは happenings.js
import { CONFIG, valueForYears } from '../config.js';
import { ITEMS } from './items.js';
import { buildBoard, distancesFrom, reachableNodes, openPlannedLine } from './board.js';
import { randomInt, pickOne, nextRandom, pickWeighted, shuffle } from './random.js';
import { createQuiz } from './quiz.js';
import { createHappenings } from './happenings.js';
import { createTrip } from './trip.js';
import { createParty } from './party.js';
import { createSpots } from './spots.js';
import { storyOfShop } from './shop-stories.js';

const C = CONFIG;
const NONE = -1;

export function createState(mapData, o) {
  return {
    v: 1,
    map: mapData.id,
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

// まえの版で保存したようすも、そのまま読める（足りないところをうめる）
function upgrade(state) {
  state.opts.feat ??= 0;
  state.opts.coop ??= 0;
  state.opts.far ??= 'near';
  state.rb ??= null;
  state.fc ??= null;
  state.news ??= null;
  state.newsUsed ??= [];
  state.lines ??= 0;
  state.jan ??= {};
  state.cup ??= null;
  state.opts.party ??= true;
  state.opts.map ??= 1;
  for (const p of state.players) {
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

export function createGame(mapData, optsOrState) {
  const state = optsOrState.v ? optsOrState : createState(mapData, optsOrState);
  upgrade(state);
  const board = buildBoard(mapData, {
    far: state.opts.far,
    regions: state.regions,
    custom: state.custom,
    map: state.opts.map,
    dream: valueForYears(C.dream.price, (state.dreamYears ??= state.opts.years)),
  });
  for (let k = 0; k < state.lines; k++) openPlannedLine(board, k);
  while (state.shops.length < board.shops.length) state.shops.push({ o: NONE, l: 0 });
  let ev = [];
  const emit = (type, detail = {}) => {
    ev.push({ type, ...detail });
  };
  const P = () => state.players[state.turn];
  const yr = () => state.year - 1;
  const grow = (o, k = 'base') => o[k] + o.perYear * yr();

  // ---------- しらべる ----------
  const town = (node) => {
    const n = board.nodes[node];
    return n.kind === 'town' ? board.towns[n.town] : null;
  };
  const shopsOf = (p) =>
    state.shops.reduce((a, s, i) => {
      if (s.o === p) a.push(i);
      return a;
    }, []);
  const coop = state.opts.coop > 0; // みんなで：まちのスターは、だれのお店でもぜんぶ売れたら
  const fullTown = (node, p) => {
    const l = board.nodes[node].shops;
    return l.length > 0 && l.every((i) => (coop ? state.shops[i].o >= 0 : state.shops[i].o === p));
  };
  const income = (i) => {
    // お店 1つの 1年のもうけ（まちのスター・なかまの力・年のニュースでふえる）
    const s = state.shops[i];
    const b = board.shops[i];
    if (b.cat === 'dream') return b.income;
    return Math.round(
      b.income *
        (1 + (Math.max(1, s.l) - 1) * C.shop.growGain) *
        (s.o >= 0 && fullTown(b.node, s.o) ? C.shop.fullTown : 1) *
        (s.o >= 0 ? 1 + C.friend.shop * happenings.power(s.o, b.cat) : 1) *
        (state.news?.id === 'boom' && state.news.cat === b.cat ? C.news.boom : 1),
    );
  };
  const worth = (p) =>
    state.players[p].money +
    state.players[p].bank +
    (state.players[p].fx.seed ? ITEMS.seed.price : 0) +
    shopsOf(p).reduce((s, i) => s + board.shops[i].price * (1 + (state.shops[i].l - 1) * C.shop.growCost), 0);
  const ranking = () =>
    state.players
      .map((p) => ({ p: p.i, worth: worth(p.i), money: p.money, shops: shopsOf(p.i).length }))
      .sort((a, b) => b.worth - a.worth || b.money - a.money);
  const rankOf = (p) => ranking().findIndex((r) => r.p === p);
  const goalKnown = () => state.goal >= 0 && (!state.opts.riddle || state.hints > C.riddleHints);
  const priceOf = (p, i) =>
    board.shops[i].cat === 'dream'
      ? board.shops[i].price
      : Math.round(
          board.shops[i].price *
            (state.players[p].fx.sale ? 0.5 : state.players[p].fx.deal ? 0.8 : 1) *
            (state.news?.id === 'sale' ? C.news.sale : 1),
        );
  const dreamOn = () => board.dream >= 0 && state.shops[board.dream].o >= 0;
  const leaders = () => {
    // 地方（世界では州）ごとに、お店をいちばん多く持つ人（同じならいない）
    const by = {};
    state.shops.forEach((s, i) => {
      if (s.o >= 0) {
        const r = board.towns[board.shops[i].town].region;
        ((by[r] ||= {})[s.o] ||= { n: 0, v: 0 }).n++;
        by[r][s.o].v += board.shops[i].price;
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
    board.shops.forEach((b, i) => {
      if (state.shops[i].o >= 0 && board.towns[b.town].area === a) {
        c[state.shops[i].o] = (c[state.shops[i].o] || 0) + b.price;
      }
    });
    const l = Object.entries(c).sort((x, y) => y[1] - x[1]);
    return l.length ? +l[0][0] : NONE;
  };

  // ---------- お金 ----------
  function money(p, d, why, extra = {}) {
    d = Math.round(d);
    if (!d) return;
    state.players[p].money += d;
    emit('money', { p, d, why, left: state.players[p].money, ...extra });
  }
  const r10 = (v) => Math.round(v / 10) * 10;

  // ---------- もくてきち ----------
  const famous = new Set([
    ...(mapData.landmarks || []).map((m) => m.town),
    ...(mapData.friends || []).map((f) => f.town),
    ...(mapData.trios || []).flatMap((t) => t.towns),
  ]);
  // 三大めぐりのとちゅうの人がいると、のこりのまちがもくてきちになりやすい（あと 1つならもっと）
  function trioWish() {
    const w = {};
    for (const t of mapData.trios || []) {
      for (const p of state.players) {
        const rest = t.towns.filter((q) => !p.visited[q] && board.towns[q]);
        if (rest.length && rest.length < 3 && t.towns.every((q) => board.towns[q])) {
          for (const q of rest) w[q] = Math.max(w[q] || 0, C.trio.wish[rest.length - 1]);
        }
      }
    }
    return w;
  }
  function newGoal(from) {
    const d = distancesFrom(board, from);
    const all = board.townIds.map((t) => board.towns[t].node).filter((n) => n !== state.goal && n !== from);
    const R = GR;
    // だれからも近すぎないところ：いちばん近い人からも any マスははなす。せまい地図では、地図の広さに合わせてちぢめる
    const each = state.players.map((p) => distancesFrom(board, p.at));
    const near = (n) => Math.min(...each.map((l) => l[n]));
    const span = Math.max(...all.map((n) => d[n]));
    const k = Math.min(1, (span * 0.95) / R.to) * (state.round ? 1 : C.goal.first);
    const lo = R.from * k;
    const hi = R.to * k;
    let c = [];
    for (let q = 1; q > 0.2 && c.length < Math.min(4, all.length / 3); q -= 0.2) {
      c = all.filter((n) => d[n] >= lo * q && d[n] <= hi && near(n) >= R.any * k * q);
    }
    if (state.opts.map > 1) {
      const l = c.length ? c : all;
      const w = trioWish();
      c = l.flatMap((n) =>
        Array(w[board.nodes[n].town] || (famous.has(board.nodes[n].town) ? C.famousTownRate : 1)).fill(n),
      );
    }
    state.goal = pickOne(state, c.length ? c : all);
    state.goalFrom = d[state.goal];
    state.hints = 1;
    trip.goal();
    emit('goal', { node: state.goal, dist: state.goalFrom, riddle: state.opts.riddle, known: goalKnown() });
  }
  const GR = C.goal.range[state.opts.far] || C.goal.range.normal;
  const prize = () => r10(grow(GR) + GR.perStep * state.goalFrom);

  // ---------- カラッポン ----------
  const pestForm = () =>
    state.opts.pest === 'mild'
      ? state.pest.age < C.pest.grow[0]
        ? 'chibi'
        : 'normal'
      : state.pest.age < C.pest.grow[0]
        ? 'chibi'
        : state.pest.age < C.pest.grow[1]
          ? 'normal'
          : 'giga';
  function burst(why) {
    // おなかのお金をまき散らす：だれでもひろえる
    const b = state.pest.belly;
    state.pest.belly = 0;
    if (b < 10) return;
    const n = Math.min(8, Math.max(3, Math.round(b / 300)));
    const spots = shuffle(
      state,
      board.nodes.filter((x) => x.kind !== 'town' && x.to.length && !state.drops[x.i]).map((x) => x.i),
    ).slice(0, n);
    for (const s of spots) state.drops[s] = Math.max(10, r10(b / spots.length));
    emit('burst', { why, total: b, spots });
  }
  function attach(p, why) {
    state.pest.on = p;
    state.pest.from = NONE;
    emit('pest', { p, why, form: pestForm() });
  }
  function touch(from, to) {
    if (state.pest.on !== from || to === from) return false;
    if (coop) {
      if (state.pest.sleep > 0) return false;
      state.pest.sleep = 2;
      emit('chase', { p: from, with: to });
      return true;
    } // みんなで：出会うと力を合わせてねむらせる
    if (state.pest.guard > 0 && state.pest.from === to) return false;
    state.pest.on = to;
    state.pest.from = from;
    state.pest.guard = C.pest.guard * state.players.length;
    emit('touch', { from, to, form: pestForm() });
    return true;
  }
  function mischief(p) {
    const pl = state.players[p];
    const f = pestForm();
    const base = C.pest.base[f] * (1 + C.pest.perYear * yr());
    const acts =
      f === 'giga'
        ? ['eat', 'eat', 'eat', 'gobble']
        : f === 'normal'
          ? ['eat', 'eat', 'item', 'slow', 'nap']
          : ['eat', 'eat', 'nap', 'gift'];
    let a = pickOne(state, acts);
    if ((a === 'item' || a === 'gobble') && !pl.items.length) a = 'eat';
    if (a === 'item') {
      const k = randomInt(state, 0, pl.items.length - 1);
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
    // 持っているお金より多くは食べない（お店にかえておけば守れる）
    const eat = Math.min(
      Math.max(0, r10(pl.money - 5)),
      Math.max(10, r10((Math.max(0, pl.money) * C.pest.eat[f] + base) * (0.7 + nextRandom(state) * 0.6))),
    );
    if (eat < 10) {
      emit('mischief', { p, act: 'empty', form: f });
      return;
    }
    if (a === 'gobble') {
      const k = randomInt(state, 0, pl.items.length - 1);
      const id = pl.items.splice(k, 1)[0];
      emit('mischief', { p, act: 'gobble', form: f, d: eat, item: id });
    } else emit('mischief', { p, act: 'eat', form: f, d: eat });
    state.pest.belly += eat;
    money(p, -eat, 'pest');
  }
  function pestTurn(p, ok) {
    // クイズのあと。せいかいならふせげて育たない
    if (ok) {
      emit('shield', { p, by: 'quiz', form: pestForm() });
      return;
    }
    const fr = happenings.friendGuard(p);
    if (fr) {
      emit('shield', { p, by: 'friend', town: fr, form: pestForm() });
      return;
    }
    const c = state.players[p].items.indexOf('charm');
    if (c >= 0) {
      state.players[p].items.splice(c, 1);
      emit('shield', { p, by: 'charm', form: pestForm() });
      return;
    }
    mischief(p);
    const was = pestForm();
    state.pest.age++;
    const now = pestForm();
    if (was !== now) emit('evolve', { p, form: now });
    if (was === 'giga' && state.pest.age >= C.pest.grow[1] + C.pest.gigaTurns) {
      state.pest.age = 0;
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
          (state.opts.party !== false &&
            happenings.has('rock') &&
            p != null &&
            !state.players[p].items.includes('rock'))) &&
        (state.opts.tricks || ITEMS[k].kind !== 'trick') &&
        (state.opts.pest !== 'off' || ITEMS[k].need !== 'pest') &&
        (ITEMS[k].need !== 'weather' || happenings.has('weather')) &&
        (state.players.length > 1 || (!ITEMS[k].target && k !== 'cake')) &&
        !(coop && k === 'bye'),
    );
  function capsule(p, why) {
    const last = state.players.length > 1 && rankOf(p) === state.players.length - 1;
    return give(
      p,
      pickWeighted(state, usable(p), (k) => ITEMS[k].weight * (last ? 1 + ITEMS[k].good * C.catchup.capsule * 4 : 1)),
      why,
      last,
    );
  }
  function give(p, id, why, lucky = false) {
    // いっぱいのとき：自分の番なら 1つすてる・人の番ならいちばんよくあるものととりかえる
    if (id === 'capsule') return capsule(p, why);
    const pl = state.players[p];
    pl.items.push(id);
    emit('capsule', { p, item: id, why, lucky });
    if (pl.items.length > party.bagOf(p)) {
      if (p !== state.turn || monthly) {
        let k = 0;
        pl.items.forEach((x, i) => {
          if (ITEMS[x].weight > ITEMS[pl.items[k]].weight) k = i;
        });
        const out = pl.items.splice(k, 1)[0];
        emit('discard', { p, item: out, auto: true });
      }
    }
    return id;
  }
  let monthly = false; // 月のはじめの出来事のとちゅうか（このあいだは「1つすてる」をきかない）
  const happenings = createHappenings({
    state,
    board,
    mapData,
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

  const trip = createTrip({ state, board, has: happenings.has, emit, money, r10, yr, capsule, rankOf, prize });
  const party = createParty({ state, board, has: happenings.has, emit, money, r10, yr, ranking, worth });

  const spots = createSpots({ state, board, mapData, emit, r10, yr });

  // ---------- クイズ ----------
  function ask(p, why) {
    const q = createQuiz(board, state, state.players[p]);
    state.asked.push(q.key);
    if (state.asked.length > 40) state.asked.shift();
    state.pend = { q, why };
    state.phase = 'quiz';
    emit('quiz', { p, why });
  }

  // ---------- ハプニング ----------
  function happen(p) {
    const pl = state.players[p];
    const mult = 1 + 0.5 * yr();
    const m = state.month;
    const own = shopsOf(p);
    const list = ['wind', 'find', 'gift', 'sale', 'lost', 'fog', 'balloon'];
    if (state.players.length > 1) list.push('party');
    if (own.length) list.push('tv', 'tv');
    if (m === 12 || m <= 2) list.push('snow', 'snow');
    if (m >= 7 && m <= 8) list.push('beach', 'beach');
    const id = pickOne(state, list);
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
      for (const q of state.players) money(q.i, r10(150 * mult), 'happen');
    } else if (id === 'tv') {
      const s = pickOne(state, own);
      h({ shop: s });
      money(p, Math.max(50, r10(income(s) * 0.6)), 'happen');
    } else if (id === 'balloon') {
      const d = distancesFrom(board, pl.at);
      const c = board.townIds
        .map((t) => board.towns[t].node)
        .filter((n) => d[n] >= 3 && d[n] <= 10 && n !== state.goal);
      const to = pickOne(state, c.length ? c : [board.towns[board.townIds[0]].node]);
      h({ to });
      fly(p, to, 'balloon');
      return 'town';
    } else if (id === 'lost') {
      // お金をおとした：近くのマスにちらばる（だれでもひろえる）
      const v = Math.max(0, r10(Math.min(Math.max(0, pl.money) * 0.1 + 60, 400 * mult)));
      const d = distancesFrom(board, pl.at);
      const c = shuffle(
        state,
        board.nodes.filter((x) => x.kind !== 'town' && d[x.i] > 0 && d[x.i] <= 5 && !state.drops[x.i]).map((x) => x.i),
      ).slice(0, 3);
      for (const s of c) state.drops[s] = Math.max(10, r10(v / c.length));
      h({ spots: c });
      if (v) money(p, -v, 'lost');
    }
    return null;
  }
  function fly(p, to, how) {
    const from = state.players[p].at;
    state.players[p].at = to;
    trip.flew(p, from, to);
    emit('fly', { p, from, to, how });
    trip.pass(p, to);
  }

  // ---------- 進む・止まる ----------
  function walk(p, path) {
    const pl = state.players[p];
    emit('move', { p, from: pl.at, path });
    let touched = false;
    for (const n of path) {
      trip.step(p, pl.at, n);
      pl.at = n;
      trip.pass(p, n);
      if (state.drops[n]) {
        const v = state.drops[n];
        delete state.drops[n];
        pl.n.drop++;
        money(p, v, 'drop', { node: n });
      }
      if (state.rb?.at === n) happenings.rainbowCatch(p);
      if (!touched && state.pest.on === p) {
        for (const q of state.players) {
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
    const pl = state.players[p];
    const left = state.opts.riddle ? Math.max(0, C.riddleHints + 1 - state.hints) : 0;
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
      const f = happenings.power(p, 'goal');
      if (f) {
        bonus.push('friend');
        v *= 1 + C.friend.goal * f;
      }
    }
    pl.arrived++;
    pl.won.push(board.nodes[state.goal].town);
    emit('arrive', { p, node: state.goal, exact, left, bonus });
    money(p, r10(v), 'goal');
    {
      // おしい！賞：ちかくまで来ていた人ほど多い（長い旅がむだにならないように）
      const d = distancesFrom(board, state.goal);
      const rows = state.players
        .filter((q) => q.i !== p)
        .map((q) => ({ p: q.i, left: d[q.at], k: 1 - d[q.at] / Math.max(1, state.goalFrom) }))
        .filter((x) => x.k >= C.goal.shareFrom)
        .map((x) => ({ p: x.p, left: x.left, d: r10(prize() * C.goal.share * x.k) }));
      if (rows.length) {
        emit('close', { rows });
        for (const x of rows) money(x.p, x.d, 'close');
      }
    }
    if (state.opts.pest !== 'off' && state.players.length > 1) {
      if (pestForm() === 'giga') state.pest.age = 0;
      burst('goal');
      state.pest.sleep = 0;
      state.pest.guard = 0;
      const d = distancesFrom(board, state.goal);
      const far = state.players
        .filter((q) => q.i !== p)
        .sort((a, b) => d[b.at] - d[a.at] || worth(b.i) - worth(a.i))[0];
      attach(far.i, 'far');
    }
    newGoal(pl.at);
  }
  function stop(p, exact) {
    const pl = state.players[p];
    const n = board.nodes[pl.at];
    const m = state.month - 1;
    if (n.kind === 'town') {
      const t = board.towns[n.town];
      const first = !pl.visited[t.id];
      pl.visited[t.id] = (pl.visited[t.id] || 0) + 1;
      emit('town', { p, town: t.id, first });
      party.deliver(p, t.id);
      trip.on(p, 'town', { first, node: n.i });
      if (pl.at === state.goal) arrive(p, exact);
      if (t.fest && t.fest.m === state.month) {
        emit('fest', { p, town: t.id });
        money(p, r10(300 + 150 * yr()), 'fest');
      }
      happenings.stamp(p, t.id, first);
      happenings.local(p, t.id);
      state.phase = 'shop';
      state.pend = { ...(state.pend || {}), grown: [], bought: 0 };
      {
        const st = happenings.stock(pl.at);
        if (st) state.pend.stock = st;
      }
      return;
    }
    emit('land', { p, kind: n.kind, node: n.i });
    if (n.kind === 'plus') trip.on(p, 'plus');
    const rnd = 0.7 + nextRandom(state) * 0.6;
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
      if (state.news?.id === 'capfes') capsule(p, 'news');
    } else if (n.kind === 'quiz') {
      ask(p, 'tile');
      return;
    } else if (n.kind === 'onsen') spots.onsen(p);
    else if (n.kind === 'airport' && spots.ports(p).length) {
      state.phase = 'airport';
      state.pend = null;
      return;
    } else if (n.kind === 'happen' && happen(p) === 'town') {
      land(p, false);
      return;
    }
    after(p);
  }

  // ---------- 手番の終わり→次の人→次の月 ----------
  function after(p) {
    if (state.players[p].items.length > party.bagOf(p)) {
      state.phase = 'discard';
      return;
    } // もちすぎ：1つすてる
    state.pend = null;
    if (state.pest.on === p) {
      if (state.pest.sleep > 0) {
        state.pest.sleep--;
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
      state.pend = null;
      emit('again', { p: state.turn });
      begin();
      return;
    } // もう一回チケット
    for (const k of ['cat', 'pass', 'tired', 'nori']) if (pl.fx[k] && --pl.fx[k] <= 0) delete pl.fx[k];
    if (state.pest.guard > 0) state.pest.guard--;
    state.pend = null;
    state.turn++;
    if (state.turn >= state.players.length) {
      state.turn = 0;
      endMonth();
      if (state.phase === 'over' || state.phase === 'cup') return;
    }
    begin();
  }
  function begin() {
    state.phase = 'roll';
    state.pend = null;
    emit('turn', { p: state.turn });
    happenings.helpTurn(state.turn);
    party.rock(state.turn);
    trip.begin(state.turn);
  }
  function endMonth() {
    state.round++;
    if (state.opts.riddle) state.hints++;
    const wasMarch = state.month === 3;
    state.month = (state.month % 12) + 1;
    if (wasMarch) settle();
    if (state.phase === 'over') return;
    emit('month', { month: state.month, year: state.year, hints: state.hints, known: goalKnown() });
    monthly = true;
    harvest();
    cheer();
    happenings.month();
    monthly = false;
    party.openCup();
  }
  function cheer() {
    // おうえん：3か月ごとに、下の順位の人ほど少し助ける（1位はなし）。びりにはカプセルも
    if (state.players.length < 2 || !state.opts.cheer || !C.cheer.months.includes(state.month)) return;
    const r = ranking();
    const rows = r.map((x, i) => ({ p: x.p, d: r10((grow(C.cheer) * i) / (r.length - 1)) })).filter((x) => x.d);
    const last = r.at(-1).p;
    emit('cheer', { rows, last });
    for (const x of rows) money(x.p, x.d, 'cheer');
    if (state.players[last].items.length < party.bagOf(last)) capsule(last, 'cheer');
    party.nori();
  }
  function harvest() {
    const rows = state.players.map((p) => ({ p: p.i, total: 0, shops: [] }));
    state.shops.forEach((s, i) => {
      const b = board.shops[i];
      if (s.o >= 0 && b.season?.includes(state.month)) {
        rows[s.o].total += Math.max(
          10,
          r10((income(i) * C.shop.harvest * (state.news?.id === 'bumper' ? 2 : 1)) / b.season.length),
        );
        rows[s.o].shops.push(i);
      }
    });
    const hit = rows.filter((r) => r.total);
    if (!hit.length) return;
    emit('harvest', { month: state.month, rows: hit });
    for (const r of hit) money(r.p, r.total, 'harvest');
  }
  function settle() {
    // 3月の終わり：けっさん
    const L = leaders();
    const rows = state.players.map((p) => {
      const own = shopsOf(p.i);
      const inc = own.reduce((s, i) => s + income(i), 0);
      const best = own.sort((a, b) => income(b) - income(a))[0] ?? NONE;
      const lead = Object.entries(L)
        .filter(([, v]) => v.p === p.i)
        .map(([r]) => r);
      const regionTowns = (r) => board.townIds.filter((t) => board.towns[t].region === r).length;
      const leadMoney = r10(
        lead.reduce((s, r) => s + regionTowns(r) * 0.12, 0) * (C.leader.perTown + C.leader.perYear * yr()),
      );
      const debt = p.money < 0 ? Math.round(p.money * C.debtRate) : 0;
      return { p: p.i, income: inc, best, lead, leadMoney, debt };
    });
    emit('settle', { year: state.year, rows });
    for (const p of state.players) {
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
    for (const p of state.players) {
      if (happenings.power(p.i, 'gift')) {
        emit('help', { p: p.i, town: p.friends.find((t) => happenings.friendOf(t)?.pw === 'gift'), pw: 'gift' });
        capsule(p.i, 'friend');
      }
    }
    monthly = false;
    for (const p of state.players) p.history.push(worth(p.i));
    emit('rank', {
      year: state.year,
      ranking: ranking(),
      history: state.players.map((p) => [...p.history]),
      last: state.year >= state.opts.years,
      team: team(),
    });
    if (state.year >= state.opts.years) {
      state.phase = 'over';
      state.over = { ranking: ranking(), team: team() };
      emit('over', state.over);
      return;
    }
    state.year++;
    if (state.news) state.news = null;
  }
  // みんなで：めあては「人数×長さ×むずかしさ」。みんなのそうしさんを足した数できまる
  const team = () =>
    coop
      ? (() => {
          const target =
            Math.round(
              (valueForYears(C.coop.base, state.opts.years) * C.coop.level[state.opts.coop] * state.players.length) /
                100,
            ) * 100;
          const sum = state.players.reduce((s, p) => s + worth(p.i), 0);
          return { target, sum, ok: sum >= target };
        })()
      : null;
  function owned(p, i) {
    // お店がふえたあと：まちのスター・なかまが来る
    const b = board.shops[i];
    if (b.cat === 'dream') {
      emit('dream', { p, shop: i });
      return;
    }
    if (fullTown(b.node, p)) {
      state.players[p].n.star++;
      emit('star', { p, town: b.town });
      happenings.join(p, b.town);
    }
  }
  function pay(p, i) {
    // お店のねだんをはらって買う（わりびきは 1回ずつへる）
    const pl = state.players[p];
    const v = priceOf(p, i);
    const dream = board.shops[i].cat === 'dream';
    const sale = !dream && (!!pl.fx.sale || !!pl.fx.deal);
    if (!dream) {
      if (pl.fx.sale) delete pl.fx.sale;
      else if (pl.fx.deal && --pl.fx.deal <= 0) delete pl.fx.deal;
    }
    state.shops[i] = { o: p, l: 1 };
    if (state.pend) (state.pend.new ||= []).push(i);
    emit('buy', { p, shop: i, price: v, sale });
    money(p, -v, 'buy');
    owned(p, i);
    trip.on(p, 'buy', i);
    hear(p, i);
  }

  // お店の「なぜここ？」を聞いた：この人のクイズに出るようになる（買ったとき・画面で「なぜ？」をおしたとき）
  function hear(p, i) {
    const w = storyOfShop(board, i);
    const l = state.players[p].why;
    if (w && !l.includes(w.key)) l.push(w.key);
    return w;
  }

  // ---------- 手 ----------
  const A = {
    start() {
      const cap = pickOne(
        state,
        board.townIds.filter((t) => board.nodes[board.towns[t].node].to.length >= 3),
      );
      const short = state.opts.years <= 1 ? 2 : 1;
      const duel = state.opts.duel;
      for (const p of state.players) {
        p.at = board.towns[cap].node;
        p.money = C.start.money * short * C.start.handicapRates[p.plus || 0] + (p.carry?.money || 0);
        p.areas[board.towns[cap].area] = 1;
        p.visited[cap] = 1;
        p.trail = [cap];
        p.history = [p.money];
        for (const id of p.carry?.items || []) p.items.push(id);
      }
      emit('start', { town: cap, money: C.start.money * short, each: state.players.map((p) => p.money) });
      for (const p of state.players) {
        for (let k = 0; k < (duel ? C.party.duel.items : short) + (p.plus || 0); k++) {
          const id = pickOne(state, ['dice2', 'dice3', 'pick', 'heli']);
          p.items.push(id);
        }
      }
      if (duel) {
        for (const p of state.players) p.money += C.party.duel.money - C.start.money * short;
        party.duel();
      }
      newGoal(P().at);
      emit('month', { month: state.month, year: 1, hints: state.hints, known: goalKnown() });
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
      const dice = a.value ? [a.value] : Array.from({ length: n }, () => randomInt(state, 1, 6));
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
      state.pend = { n: sum };
      state.phase = 'move';
    },
    move(a) {
      const pl = P();
      const R = reachableNodes(board, pl.at, state.pend.n);
      const path = R.get(a.node);
      if (!path) throw new Error(`行けない マス ${a.node}`);
      const exact = path.length === state.pend.n;
      state.pend = null;
      walk(pl.i, path);
      trip.on(pl.i, 'steps', path.length);
      const q = party.meet(pl.i);
      if (q >= 0) {
        state.phase = 'janken';
        state.pend = { q, exact };
        return;
      }
      land(pl.i, exact);
    },
    flyto(a) {
      const p = state.turn;
      if (a.node == null) {
        after(p);
        return;
      }
      const o = spots.ports(p).find((x) => x.node === a.node);
      if (!o || state.players[p].money < o.price) throw new Error('とべない まち');
      money(p, -o.price, 'airport');
      fly(p, o.node, 'airport');
      land(p, false);
    },
    janken(a) {
      const x = state.pend.exact;
      if (party.janken(a)) {
        state.pend = null;
        land(state.turn, x);
      }
    },
    answer(a) {
      if (state.phase === 'cup') {
        if (party.answerCup(a)) begin();
        return;
      }
      const p = state.turn;
      const pl = P();
      const { q, why } = state.pend;
      const ok = a.choice === q.answer;
      ok ? pl.quizOk++ : pl.quizNg++;
      emit('answer', { p, ok, choice: a.choice, q, why });
      state.pend = null;
      if (ok) trip.on(p, 'quiz');
      if (why === 'pest') {
        pestTurn(p, ok);
        state.pend = null;
        endTurn();
        return;
      }
      const x = ok
        ? (state.news?.id === 'quizcup' ? 2 : 1) *
          (pl.fx.study ? 3 : 1) *
          (1 + C.friend.quiz * happenings.power(p, 'quiz'))
        : 1;
      if (ok) delete pl.fx.study;
      money(p, r10((ok ? C.quiz.right + C.quiz.perYear * yr() : C.quiz.wrong) * x), ok ? 'quizOk' : 'quizNg', { x });
      after(p);
    },
    buy(a) {
      const p = state.turn;
      const pl = P();
      const b = board.shops[a.shop];
      if (!b || b.node !== pl.at || state.shops[a.shop].o >= 0 || pl.money < priceOf(p, a.shop)) {
        throw new Error('買えない');
      }
      pay(p, a.shop);
    },
    capsule(a) {
      // カプセル屋：1回に 2つまで
      const p = state.turn;
      const pl = P();
      const k = state.pend.stock?.indexOf(a.id) ?? -1;
      const v = happenings.itemPrice(a.id);
      if (k < 0 || state.pend.bought >= C.store.max || pl.items.length >= party.bagOf(p) || pl.money < v) {
        throw new Error('買えない カプセル');
      }
      state.pend.stock.splice(k, 1);
      state.pend.bought++;
      pl.n.shop++;
      pl.items.push(a.id);
      emit('bought', { p, item: a.id, price: v, left: pl.money - v });
      money(p, -v, 'store');
    },
    sell(a) {
      const p = state.turn;
      const pl = P();
      const id = pl.items[a.index];
      if (!state.pend.stock || !id) throw new Error('売れない');
      const v = r10(Math.max(100, happenings.itemPrice(id)) * C.store.sell);
      pl.items.splice(a.index, 1);
      emit('sold', { p, item: id, price: v });
      money(p, v, 'store');
    },
    bag() {
      party.buyBag(state.turn);
    },
    sellshop(a) {
      const p = state.turn;
      const v = sellPrice(p, a.shop);
      if (v == null) throw new Error('売れない お店');
      state.shops[a.shop] = { o: NONE, l: 0 };
      (state.pend.gone ||= []).push(a.shop);
      emit('soldshop', { p, shop: a.shop, price: v });
      money(p, v, 'sellshop');
    },
    prep() {
      const p = state.turn;
      const v = happenings.prepCost(p);
      if (v == null || P().money < v) throw new Error('そなえられない');
      state.fc.safe.push(p);
      emit('prep', { p, price: v, region: state.fc.region });
      money(p, -v, 'prep');
    },
    give(a) {
      const p = state.turn;
      const v = r10(a.v);
      if (!coop || a.target === p || !state.players[a.target] || v < 10 || P().money < v) {
        throw new Error('わけられない');
      }
      emit('give', { p, target: a.target, v });
      money(p, -v, 'give');
      money(a.target, v, 'give');
    },
    grow(a) {
      const p = state.turn;
      const pl = P();
      const b = board.shops[a.shop];
      const s = state.shops[a.shop];
      const v = Math.round(b.price * C.shop.growCost);
      if (
        b.node !== pl.at ||
        b.cat === 'dream' ||
        s.o !== p ||
        s.l >= C.shop.maxLevel ||
        pl.money < v ||
        state.pend.grown.includes(a.shop)
      ) {
        throw new Error('育てられない');
      }
      s.l++;
      state.pend.grown.push(a.shop);
      emit('grow', { p, shop: a.shop, level: s.l, price: v });
      money(p, -v, 'grow');
    },
    leave() {
      after(state.turn);
    },
    discard(a) {
      const id = P().items.splice(a.index, 1)[0];
      emit('discard', { p: state.turn, item: id });
      after(state.turn);
    },
    item(a) {
      const p = state.turn;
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
      const towns = board.townIds.map((t) => board.towns[t].node).filter((n) => n !== pl.at && n !== state.goal);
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
          const c = happenings.airTowns(p);
          if (!c.includes(a.node)) throw new Error('えらべない まち');
          return to(a.node, 'air');
        }
        case 'home': {
          const c = towns
            .filter((n) => board.nodes[n].shops.some((i) => state.shops[i].o === p))
            .sort((x, y) => gain(p, y) - gain(p, x));
          return to(c[0], 'heli');
        }
        case 'hunt': {
          const c = towns.filter(
            (n) => board.nodes[n].shops.filter((i) => state.shops[i].o < 0 && priceOf(p, i) <= pl.money).length >= 2,
          );
          return to(pickOne(state, c.length ? c : towns), 'heli');
        }
        case 'cake': {
          const v = r10(150 * mult);
          money(p, v * 4, 'item');
          for (const q of state.players) if (q.i !== p) money(q.i, v, 'cake');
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
            .filter((x) => board.shops[x].cat !== 'dream')
            .sort((x, y) => income(y) - income(x))[0];
          emit('flag', { p, shop: i });
          return money(p, Math.max(200, r10(income(i) * 0.5)), 'item');
        }
        case 'mirror': {
          const id = pickOne(state, state.players[T].items);
          return give(p, ITEMS[id].hide ? 'tic1' : id, 'mirror');
        }
        case 'soap':
          state.pest.age = 0;
          return emit('evolve', { p, form: 'chibi', soap: true });
        case 'bell': {
          const q = state.players[T];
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
          return; // この月をふくめて 3か月のこるように（手番の終わりにへる）
        case 'heli': {
          const r = regionOf(pl.at);
          const c = board.townIds
            .map((t) => board.towns[t])
            .filter((t) => t.region === r && t.node !== pl.at && t.node !== state.goal);
          fly(p, pickOne(state, c.length ? c : board.townIds.map((t) => board.towns[t])).node, 'heli');
          return land(p, false);
        }
        case 'jump': {
          const d = distancesFrom(board, state.goal);
          const c = board.townIds.map((t) => board.towns[t].node).filter((n) => d[n] > 0 && d[n] <= 7 && n !== pl.at);
          fly(p, c.length ? pickOne(state, c) : state.goal, 'jump');
          return land(p, false);
        }
        case 'swap': {
          const q = state.players[T];
          const x = pl.at;
          pl.at = q.at;
          q.at = x;
          pl.air = q.air = 1;
          emit('swap', { p, target: T });
          return;
        }
        case 'cash':
          return money(p, r10(500 * mult * (0.8 + nextRandom(state) * 0.8)), 'item');
        case 'sale':
          pl.fx.sale = 1;
          return;
        case 'build': {
          const s = state.shops[a.shop];
          if (s?.o !== p || s.l >= C.shop.maxLevel || a.shop === board.dream) throw new Error('育てられない');
          s.l++;
          return emit('grow', { p, shop: a.shop, level: s.l, price: 0 });
        }
        case 'cat':
          pl.fx.cat = 4;
          return;
        case 'snack':
          state.pest.sleep = 3;
          return emit('sleep', { p });
        case 'bye': {
          state.pest.on = T;
          state.pest.from = p;
          state.pest.guard = state.players.length;
          return emit('touch', { from: p, to: T, form: pestForm(), by: 'bye' });
        }
        case 'goal':
          return newGoal(pl.at);
        case 'snail':
          state.players[T].fx.slow = 2;
          return emit('snail', { p, target: T });
        case 'peek': {
          const q = state.players[T];
          const i = randomInt(state, 0, q.items.length - 1);
          const got = q.items[i];
          const gi = pl.items.length ? randomInt(state, 0, pl.items.length - 1) : -1;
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
  // お店を売る：そのまちにいるときだけ・自分できめたときだけ（いま買った・育てたばかりの店はだめ）
  const sellPrice = (p, i) => {
    const b = board.shops[i];
    const s = state.shops[i];
    return state.phase === 'shop' &&
      s?.o === p &&
      b.cat !== 'dream' &&
      b.node === state.players[p].at &&
      !state.pend.grown.includes(i) &&
      !state.pend.new?.includes(i)
      ? r10(b.price * (1 + (s.l - 1) * C.shop.growCost) * C.party.sellShop)
      : null;
  };
  const regionOf = (node) => {
    // マスの地方：いちばん近い駅の
    const t = town(node);
    if (t) return t.region;
    const d = distancesFrom(board, node);
    return board.townIds.map((x) => board.towns[x]).sort((a, b) => d[a.node] - d[b.node])[0].region;
  };
  const gain = (p, n) =>
    board.nodes[n].shops.reduce(
      (v, i) =>
        v +
        (state.shops[i].o === p && state.shops[i].l < C.shop.maxLevel && board.shops[i].price <= state.players[p].money
          ? board.shops[i].price
          : state.shops[i].o === p
            ? 1
            : 0),
      0,
    ); // 育てられるお店が多いまち
  const phoneShops = (p) => {
    const r = regionOf(state.players[p].at);
    return board.shops
      .map((b) => b.i)
      .filter(
        (i) =>
          board.shops[i].cat !== 'dream' &&
          state.shops[i].o < 0 &&
          board.shops[i].node !== state.players[p].at &&
          board.towns[board.shops[i].town].region === r &&
          priceOf(p, i) <= state.players[p].money,
      );
  };
  function canUse(id) {
    const p = state.turn;
    const pl = P();
    if (id === 'rock') return state.phase === 'roll' && pl.items.includes('rock');
    if (state.phase !== 'roll' || !pl.items.includes(id) || ITEMS[id].auto) return false;
    if (id === 'snack' || id === 'bye' || id === 'soap') {
      return state.pest.on === p && (id !== 'soap' || state.pest.age > 0);
    }
    if (id === 'home' || id === 'flag') {
      return shopsOf(p).some(
        (i) =>
          board.shops[i].cat !== 'dream' &&
          (id === 'flag' || (board.shops[i].node !== pl.at && board.shops[i].node !== state.goal)),
      );
    }
    if (id === 'phone') return phoneShops(p).length > 0;
    if (id === 'bank') return pl.money >= 100;
    if (id === 'seed') return !pl.fx.seed;
    if (id === 'deal') return !pl.fx.deal;
    if (id === 'study') return !pl.fx.study;
    if (id === 'again') return !pl.fx.again;
    if (id === 'mirror') return state.players.some((q) => q.i !== p && q.items.length);
    if (id === 'bell') return state.players.some((q) => q.i !== p && q.at !== pl.at);
    if (id === 'build') {
      return shopsOf(p).some((i) => board.shops[i].cat !== 'dream' && state.shops[i].l < C.shop.maxLevel);
    }
    if (id === 'peek') return state.players.some((q) => q.i !== p && q.items.length);
    if (id === 'sale') return !pl.fx.sale;
    if (id === 'cat') return !pl.fx.cat;
    if (id === 'pass') return !pl.fx.pass;
    if (ITEMS[id].target) return state.players.length > 1;
    return true;
  }
  // いまできる手（画面のボタン・CPU が使う）
  function options() {
    const pl = P();
    const ph = state.phase;
    if (ph === 'roll') {
      const c = happenings.prepCost(state.turn);
      return {
        roll: true,
        items: [...new Set(pl.items)].filter(canUse),
        prep: c != null ? { cost: c, can: pl.money >= c, ...state.fc } : null,
        give: coop && state.players.length > 1 && pl.money >= 100,
      };
    }
    if (ph === 'move') return { n: state.pend.n, to: reachableNodes(board, pl.at, state.pend.n) };
    if (ph === 'cup') return { q: state.pend.q, who: state.pend.who, why: 'cup' };
    if (ph === 'airport') {
      return {
        ports: spots.ports(state.turn).map((x) => ({
          ...x,
          can: state.players[state.turn].money >= x.price,
          left: goalKnown() ? distancesFrom(board, state.goal)[x.node] : null,
        })),
        now: goalKnown() ? distancesFrom(board, state.goal)[state.players[state.turn].at] : null,
      };
    }
    if (ph === 'janken') return { q: state.pend.q, n: state.pend.n || 0 };
    if (ph === 'quiz') return { q: state.pend.q, why: state.pend.why };
    if (ph === 'discard') return { items: [...pl.items] };
    if (ph === 'shop') {
      const n = board.nodes[pl.at];
      const full = pl.items.length >= party.bagOf(state.turn) || state.pend.bought >= C.store.max;
      return {
        store: state.pend.stock
          ? {
              list: state.pend.stock.map((id) => ({
                id,
                price: happenings.itemPrice(id),
                can: !full && pl.money >= happenings.itemPrice(id),
              })),
              left: C.store.max - state.pend.bought,
              full: pl.items.length >= party.bagOf(state.turn),
              bag: party.bagNext(state.turn),
              sell: pl.items.map((id, index) => ({
                id,
                index,
                price: r10(Math.max(100, happenings.itemPrice(id)) * C.store.sell),
              })),
            }
          : null,
        shops: [...n.shops, ...(n.dream != null ? [n.dream] : [])].map((i) => {
          const s = state.shops[i];
          const b = board.shops[i];
          const mine = s.o === state.turn;
          const price = s.o < 0 ? priceOf(state.turn, i) : Math.round(b.price * C.shop.growCost);
          return {
            i,
            owner: s.o,
            level: s.l,
            price,
            income: income(i),
            sell: sellPrice(state.turn, i),
            can:
              s.o < 0
                ? pl.money >= price
                  ? 'buy'
                  : null
                : mine &&
                    b.cat !== 'dream' &&
                    s.l < C.shop.maxLevel &&
                    pl.money >= price &&
                    !state.pend.grown.includes(i)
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
    if (state.phase === 'over') return ev;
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
    if (state.phase !== need && !(a.type === 'answer' && state.phase === 'cup')) {
      throw new Error(`いま（${state.phase}）は できない 手：${a.type}`);
    }
    A[a.type](a);
    return ev;
  }
  // とちゅうで変える（メニュー）：長さはいまの年より短くできない・人と CPUの入れかえ
  const setYears = (y) => {
    state.opts.years = Math.max(state.year, y | 0);
  };
  const setHuman = (p, on, o = {}) => {
    Object.assign(state.players[p], { human: !!on }, o);
  };
  const actor = () => (state.phase === 'cup' ? state.pend.who : state.turn); // いま答える人
  const trioTowns = new Set((mapData.trios || []).flatMap((t) => t.towns));
  return {
    state,
    board,
    happenings,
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
    airTowns: happenings.airTowns,
    worth,
    income,
    ranking,
    rankOf,
    shopsOf,
    fullTown: (t, p) => fullTown(board.towns[t].node, p),
    leaders,
    areaOwner,
    goalKnown,
    prize,
    pestForm,
    priceOf,
    regionOf,
    dist: (a, b) => distancesFrom(board, a)[b],
  };
}
