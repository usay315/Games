// まちトレ！の 頭脳（ルール）。画面・音・3D は 知らない。Node でも 動く（道具の 自動バランス監査が 何千回も 遊ぶ）
// ・ようす（state）は ふつうの JSON。そのまま 保存・再開 できる
// ・apply(手) を よぶと ようすが 進み、起きた ことの ならび（events）を 返す。画面は それを 順に 見せるだけ
// ・手：roll さいころ／item アイテム／move 行き先／answer クイズ／buy・grow・leave お店／discard すてる
import { CONFIG } from './config.js';
import { ITEMS } from './items.js';
import { buildBoard, distFrom, reachable } from './board.js';
import { int, pick, next, weighted, shuffle } from './rng.js';
import { makeQuiz } from './quiz.js';

const C = CONFIG, NONE = -1;

export function newState(D, o) {
  return {
    v: 1, map: D.id, regions: o.regions || null, seed: (o.seed ?? Date.now()) | 0,
    opts: { years: o.years ?? 3, pest: o.pest ?? 'on', tricks: o.tricks ?? true, riddle: !!o.riddle, cheer: o.cheer ?? true },
    players: o.players.map((p, i) => ({
      i, char: p.char, name: p.name, human: !!p.human, level: p.level || 'normal', quizLv: p.quizLv || 2, weak: p.weak || [],
      money: 0, at: 0, items: [], fx: {}, visited: {}, arrived: 0, quizOk: 0, quizNg: 0, history: [],
    })),
    shops: [], turn: 0, month: C.start.month, year: 1, round: 0, phase: 'start',
    goal: NONE, hints: 0, goalFrom: 0, pest: { on: NONE, age: 0, belly: 0, sleep: 0, from: NONE, guard: 0 },
    drops: {}, pend: null, asked: [], over: null,
  };
}

export function createGame(D, optsOrState) {
  const S = optsOrState.v ? optsOrState : newState(D, optsOrState);
  const B = buildBoard(D, { regions: S.regions });
  if (!S.shops.length) S.shops = B.shops.map(() => ({ o: NONE, l: 0 }));
  let ev = [];
  const emit = (e, o = {}) => { ev.push({ e, ...o }); };
  const P = () => S.players[S.turn];
  const yr = () => S.year - 1;
  const grow = (o, k = 'base') => o[k] + o.perYear * yr();

  // ---------- しらべる ----------
  const town = (node) => { const n = B.nodes[node]; return n.kind === 'town' ? B.towns[n.town] : null; };
  const shopsOf = (p) => S.shops.reduce((a, s, i) => { if (s.o === p) a.push(i); return a; }, []);
  const fullTown = (node, p) => { const l = B.nodes[node].shops; return l.length > 0 && l.every((i) => S.shops[i].o === p); };
  const income = (i) => { // お店 1つの 1年の もうけ
    const s = S.shops[i], b = B.shops[i];
    return Math.round(b.income * (1 + (Math.max(1, s.l) - 1) * C.shop.growGain) * (s.o >= 0 && fullTown(b.node, s.o) ? C.shop.fullTown : 1));
  };
  const worth = (p) => S.players[p].money + shopsOf(p).reduce((s, i) => s + B.shops[i].price * (1 + (S.shops[i].l - 1) * C.shop.growCost), 0);
  const ranking = () => S.players.map((p) => ({ p: p.i, worth: worth(p.i), money: p.money, shops: shopsOf(p.i).length })).sort((a, b) => b.worth - a.worth || b.money - a.money);
  const rankOf = (p) => ranking().findIndex((r) => r.p === p);
  const goalKnown = () => S.goal >= 0 && (!S.opts.riddle || S.hints > C.riddleHints);
  const priceOf = (p, i) => Math.round(B.shops[i].price * (S.players[p].fx.sale ? 0.5 : 1));
  const leaders = () => { // 地方（世界では 州）ごとに、お店を いちばん 多く 持つ 人（同じ なら いない）
    const by = {};
    S.shops.forEach((s, i) => { if (s.o >= 0) { const r = B.towns[B.shops[i].town].region; ((by[r] ||= {})[s.o] ||= { n: 0, v: 0 }).n++; by[r][s.o].v += B.shops[i].price; } });
    return Object.fromEntries(Object.entries(by).map(([r, o]) => { const l = Object.entries(o).sort((a, b) => b[1].n - a[1].n || b[1].v - a[1].v); return [r, { p: +l[0][0], n: l[0][1].n }]; }));
  };
  const areaOwner = (a) => { const c = {}; B.shops.forEach((b, i) => { if (S.shops[i].o >= 0 && B.towns[b.town].area === a) c[S.shops[i].o] = (c[S.shops[i].o] || 0) + b.price; }); const l = Object.entries(c).sort((x, y) => y[1] - x[1]); return l.length ? +l[0][0] : NONE; };

  // ---------- お金 ----------
  function money(p, d, why, extra = {}) {
    d = Math.round(d); if (!d) return;
    S.players[p].money += d; emit('money', { p, d, why, left: S.players[p].money, ...extra });
  }
  const r10 = (v) => Math.round(v / 10) * 10;

  // ---------- もくてきち ----------
  function newGoal(from) {
    const d = distFrom(B, from), all = B.townIds.map((t) => B.towns[t].node).filter((n) => n !== S.goal && n !== from);
    const span = Math.max(...all.map((n) => d[n])), lo = Math.min(10, span * 0.35), hi = Math.max(14, Math.min(30, span * 0.85));
    const c = all.filter((n) => d[n] >= lo && d[n] <= hi && !S.players.some((p) => p.at === n));
    S.goal = pick(S, c.length ? c : all); S.goalFrom = d[S.goal]; S.hints = 1;
    emit('goal', { node: S.goal, dist: S.goalFrom, riddle: S.opts.riddle, known: goalKnown() });
  }
  const prize = () => r10(grow(C.goal) + C.goal.perStep * S.goalFrom);

  // ---------- カラッポン ----------
  const pestForm = () => (S.opts.pest === 'mild' ? (S.pest.age < C.pest.grow[0] ? 'chibi' : 'normal') : S.pest.age < C.pest.grow[0] ? 'chibi' : S.pest.age < C.pest.grow[1] ? 'normal' : 'giga');
  function burst(why) { // おなかの お金を まき散らす：だれでも ひろえる
    const b = S.pest.belly; S.pest.belly = 0;
    if (b < 10) return;
    const n = Math.min(8, Math.max(3, Math.round(b / 300))), spots = shuffle(S, B.nodes.filter((x) => x.kind !== 'town' && !S.drops[x.i]).map((x) => x.i)).slice(0, n);
    for (const s of spots) S.drops[s] = Math.max(10, r10(b / spots.length));
    emit('burst', { why, total: b, spots });
  }
  function attach(p, why) { S.pest.on = p; S.pest.from = NONE; emit('pest', { p, why, form: pestForm() }); }
  function touch(from, to) {
    if (S.pest.on !== from || to === from) return false;
    if (S.pest.guard > 0 && S.pest.from === to) return false;
    S.pest.on = to; S.pest.from = from; S.pest.guard = C.pest.guard * S.players.length;
    emit('touch', { from, to, form: pestForm() });
    return true;
  }
  function mischief(p) {
    const pl = S.players[p], f = pestForm(), base = C.pest.base[f] * (1 + C.pest.perYear * yr());
    const acts = f === 'giga' ? ['eat', 'eat', 'eat', 'gobble'] : f === 'normal' ? ['eat', 'eat', 'item', 'slow', 'nap'] : ['eat', 'eat', 'nap', 'gift'];
    let a = pick(S, acts);
    if ((a === 'item' || a === 'gobble') && !pl.items.length) a = 'eat';
    if (a === 'item') { const k = int(S, 0, pl.items.length - 1), id = pl.items.splice(k, 1)[0]; emit('mischief', { p, act: 'item', form: f, item: id }); return; }
    if (a === 'slow') { pl.fx.slow = Math.max(pl.fx.slow || 0, 1); emit('mischief', { p, act: 'slow', form: f }); return; }
    if (a === 'nap') { emit('mischief', { p, act: 'nap', form: f }); return; }
    if (a === 'gift') { emit('mischief', { p, act: 'gift', form: f }); money(p, r10(base), 'pestGift'); return; }
    // 持っている お金より 多くは 食べない（お店に かえて おけば 守れる）
    const eat = Math.min(Math.max(0, r10(pl.money - 5)), Math.max(10, r10((Math.max(0, pl.money) * C.pest.eat[f] + base) * (0.7 + next(S) * 0.6))));
    if (eat < 10) { emit('mischief', { p, act: 'empty', form: f }); return; }
    if (a === 'gobble') { const k = int(S, 0, pl.items.length - 1), id = pl.items.splice(k, 1)[0]; emit('mischief', { p, act: 'gobble', form: f, d: eat, item: id }); } else emit('mischief', { p, act: 'eat', form: f, d: eat });
    S.pest.belly += eat; money(p, -eat, 'pest');
  }
  function pestTurn(p, ok) { // クイズの あと。せいかいなら ふせげて 育たない
    if (ok) { emit('shield', { p, by: 'quiz', form: pestForm() }); return; }
    const c = S.players[p].items.indexOf('charm');
    if (c >= 0) { S.players[p].items.splice(c, 1); emit('shield', { p, by: 'charm', form: pestForm() }); return; }
    mischief(p);
    const was = pestForm(); S.pest.age++; const now = pestForm();
    if (was !== now) emit('evolve', { p, form: now });
    if (was === 'giga' && S.pest.age >= C.pest.grow[1] + C.pest.gigaTurns) { S.pest.age = 0; emit('evolve', { p, form: 'chibi', tired: true }); burst('tired'); }
  }

  // ---------- カプセル ----------
  function capsule(p, why) {
    const pl = S.players[p], last = S.players.length > 1 && rankOf(p) === S.players.length - 1;
    const ids = Object.keys(ITEMS).filter((k) => (S.opts.tricks || ITEMS[k].kind !== 'trick') && (S.opts.pest !== 'off' || (ITEMS[k].need !== 'pest' && k !== 'charm')) && (S.players.length > 1 || !ITEMS[k].target));
    const id = weighted(S, ids, (k) => ITEMS[k].w * (last ? 1 + ITEMS[k].good * C.catchup.capsule * 4 : 1));
    pl.items.push(id); emit('capsule', { p, item: id, why, lucky: last });
    if (pl.items.length > C.bag) S.pend = { ...(S.pend || {}), discard: true };
    return id;
  }

  // ---------- クイズ ----------
  function ask(p, why) {
    const q = makeQuiz(B, S, S.players[p]);
    S.asked.push(q.key); if (S.asked.length > 40) S.asked.shift();
    S.pend = { q, why }; S.phase = 'quiz'; emit('quiz', { p, why });
  }

  // ---------- ハプニング ----------
  function happen(p) {
    const pl = S.players[p], mult = 1 + 0.5 * yr(), m = S.month, own = shopsOf(p);
    const list = ['wind', 'find', 'gift', 'sale', 'lost', 'fog', 'balloon'];
    if (S.players.length > 1) list.push('party');
    if (own.length) list.push('tv', 'tv');
    if (m === 12 || m <= 2) list.push('snow', 'snow');
    if (m >= 7 && m <= 8) list.push('beach', 'beach');
    const id = pick(S, list), h = (o = {}) => emit('happen', { p, id, ...o });
    if (id === 'wind') { pl.fx.dice = (pl.fx.dice || 0) + 1; h(); }
    else if (id === 'find') { h(); money(p, r10(250 * mult), 'happen'); }
    else if (id === 'snow' || id === 'beach') { h(); money(p, r10(300 * mult), 'happen'); }
    else if (id === 'gift') { h(); capsule(p, 'happen'); }
    else if (id === 'sale') { pl.fx.sale = 1; h(); }
    else if (id === 'fog') { pl.fx.slow = 1; h(); }
    else if (id === 'party') { h(); for (const q of S.players) money(q.i, r10(150 * mult), 'happen'); }
    else if (id === 'tv') { const s = pick(S, own); h({ shop: s }); money(p, Math.max(50, r10(income(s) * 0.6)), 'happen'); }
    else if (id === 'balloon') { const d = distFrom(B, pl.at), c = B.townIds.map((t) => B.towns[t].node).filter((n) => d[n] >= 3 && d[n] <= 10 && n !== S.goal); const to = pick(S, c.length ? c : [B.towns[B.townIds[0]].node]); h({ to }); fly(p, to, 'balloon'); return 'town'; }
    else if (id === 'lost') { // お金を おとした：近くの マスに ちらばる（だれでも ひろえる）
      const v = Math.max(0, r10(Math.min(Math.max(0, pl.money) * 0.1 + 60, 400 * mult))), d = distFrom(B, pl.at);
      const c = shuffle(S, B.nodes.filter((x) => x.kind !== 'town' && d[x.i] > 0 && d[x.i] <= 5 && !S.drops[x.i]).map((x) => x.i)).slice(0, 3);
      for (const s of c) S.drops[s] = Math.max(10, r10(v / c.length));
      h({ spots: c }); if (v) money(p, -v, 'lost');
    }
    return null;
  }
  function fly(p, to, how) { const from = S.players[p].at; S.players[p].at = to; emit('fly', { p, from, to, how }); }

  // ---------- 進む・止まる ----------
  function walk(p, path) {
    const pl = S.players[p];
    emit('move', { p, from: pl.at, path });
    let touched = false;
    for (const n of path) {
      pl.at = n;
      if (S.drops[n]) { const v = S.drops[n]; delete S.drops[n]; money(p, v, 'drop', { node: n }); }
      if (!touched && S.pest.on === p) for (const q of S.players) if (q.i !== p && q.at === n && touch(p, q.i)) { touched = true; break; }
    }
  }
  function arrive(p, exact) {
    const pl = S.players[p], left = S.opts.riddle ? Math.max(0, C.riddleHints + 1 - S.hints) : 0;
    let v = prize(); const bonus = [];
    if (exact) { bonus.push('exact'); v *= 1 + C.goal.exact; }
    if (left) { bonus.push('riddle'); v *= 1 + C.goal.riddle * left; }
    pl.arrived++; emit('arrive', { p, node: S.goal, exact, left, bonus });
    money(p, r10(v), 'goal');
    if (S.opts.pest !== 'off' && S.players.length > 1) {
      if (pestForm() === 'giga') S.pest.age = 0; burst('goal'); S.pest.sleep = 0; S.pest.guard = 0;
      const d = distFrom(B, S.goal), far = S.players.filter((q) => q.i !== p).sort((a, b) => d[b.at] - d[a.at] || worth(b.i) - worth(a.i))[0];
      attach(far.i, 'far');
    }
    newGoal(pl.at);
  }
  function land(p, exact) {
    const pl = S.players[p], n = B.nodes[pl.at], m = S.month - 1;
    if (n.kind === 'town') {
      const t = B.towns[n.town], first = !pl.visited[t.id]; pl.visited[t.id] = (pl.visited[t.id] || 0) + 1;
      emit('town', { p, town: t.id, first });
      if (pl.at === S.goal) arrive(p, exact);
      if (t.fest && t.fest.m === S.month) { emit('fest', { p, town: t.id }); money(p, r10((300 + 150 * yr())), 'fest'); }
      S.phase = 'shop'; S.pend = { ...(S.pend || {}), grown: [] };
      return;
    }
    emit('land', { p, kind: n.kind, node: n.i });
    const rnd = 0.7 + next(S) * 0.6;
    if (n.kind === 'plus') money(p, Math.max(10, r10(grow(C.plus) * C.plus.month[m] * rnd * (pl.fx.cat ? 3 : 1))), 'plus', { cat: !!pl.fx.cat });
    else if (n.kind === 'minus') money(p, -Math.max(10, r10(grow(C.minus) * C.minus.month[m] * rnd)), 'minus');
    else if (n.kind === 'capsule') capsule(p, 'tile');
    else if (n.kind === 'quiz') { ask(p, 'tile'); return; }
    else if (n.kind === 'happen' && happen(p) === 'town') { land(p, false); return; }
    after(p);
  }

  // ---------- 手番の 終わり → 次の 人 → 次の 月 ----------
  function after(p) {
    if (S.pend?.discard) { S.phase = 'discard'; return; }
    S.pend = null;
    if (S.pest.on === p) {
      if (S.pest.sleep > 0) { S.pest.sleep--; emit('mischief', { p, act: 'sleep', form: pestForm() }); } else { ask(p, 'pest'); return; }
    }
    endTurn();
  }
  function endTurn() {
    const pl = P();
    for (const k of ['cat', 'pass']) if (pl.fx[k] && --pl.fx[k] <= 0) delete pl.fx[k];
    if (S.pest.guard > 0) S.pest.guard--;
    S.pend = null; S.turn++;
    if (S.turn >= S.players.length) { S.turn = 0; endMonth(); if (S.phase === 'over') return; }
    begin();
  }
  function begin() { S.phase = 'roll'; S.pend = null; emit('turn', { p: S.turn }); }
  function endMonth() {
    S.round++; if (S.opts.riddle) S.hints++;
    const wasMarch = S.month === 3;
    S.month = (S.month % 12) + 1;
    if (wasMarch) settle();
    if (S.phase === 'over') return;
    emit('month', { month: S.month, year: S.year, hints: S.hints, known: goalKnown() });
    harvest(); cheer();
  }
  function cheer() { // おうえん：3か月ごとに、下の 順位の 人ほど 少し 助ける（1位は なし）。びりには カプセルも
    if (S.players.length < 2 || !S.opts.cheer || !C.cheer.months.includes(S.month)) return;
    const r = ranking(), rows = r.map((x, i) => ({ p: x.p, d: r10((grow(C.cheer) * i) / (r.length - 1)) })).filter((x) => x.d), last = r.at(-1).p;
    emit('cheer', { rows, last });
    for (const x of rows) money(x.p, x.d, 'cheer');
    if (S.players[last].items.length < C.bag) capsule(last, 'cheer');
  }
  function harvest() {
    const rows = S.players.map((p) => ({ p: p.i, total: 0, shops: [] }));
    S.shops.forEach((s, i) => { const b = B.shops[i]; if (s.o >= 0 && b.season?.includes(S.month)) { rows[s.o].total += Math.max(10, r10((income(i) * C.shop.harvest) / b.season.length)); rows[s.o].shops.push(i); } });
    const hit = rows.filter((r) => r.total);
    if (!hit.length) return;
    emit('harvest', { month: S.month, rows: hit });
    for (const r of hit) money(r.p, r.total, 'harvest');
  }
  function settle() { // 3月の 終わり：けっさん
    const L = leaders(), rows = S.players.map((p) => {
      const own = shopsOf(p.i), inc = own.reduce((s, i) => s + income(i), 0), best = own.sort((a, b) => income(b) - income(a))[0] ?? NONE;
      const lead = Object.entries(L).filter(([, v]) => v.p === p.i).map(([r]) => r);
      const regionTowns = (r) => B.townIds.filter((t) => B.towns[t].region === r).length;
      const leadMoney = r10(lead.reduce((s, r) => s + regionTowns(r) * 0.12, 0) * (C.leader.perTown + C.leader.perYear * yr()));
      const debt = p.money < 0 ? Math.round(p.money * C.debtRate) : 0;
      return { p: p.i, income: inc, best, lead, leadMoney, debt };
    });
    emit('settle', { year: S.year, rows });
    for (const r of rows) { money(r.p, r.income, 'income'); money(r.p, r.leadMoney, 'leader'); money(r.p, r.debt, 'debt'); }
    for (const p of S.players) p.history.push(worth(p.i));
    emit('rank', { year: S.year, ranking: ranking(), history: S.players.map((p) => [...p.history]), last: S.year >= S.opts.years });
    if (S.year >= S.opts.years) { S.phase = 'over'; S.over = { ranking: ranking() }; emit('over', S.over); return; }
    S.year++;
  }

  // ---------- 手 ----------
  const A = {
    start() {
      const cap = pick(S, B.townIds.filter((t) => B.nodes[B.towns[t].node].to.length >= 3));
      const short = S.opts.years <= 1 ? 2 : 1;
      for (const p of S.players) { p.at = B.towns[cap].node; p.money = C.start.money * short; p.visited[cap] = 1; p.history = [p.money]; }
      emit('start', { town: cap, money: C.start.money * short });
      for (const p of S.players) for (let k = 0; k < short; k++) { const id = pick(S, ['dice2', 'dice3', 'pick', 'heli']); p.items.push(id); }
      newGoal(P().at); emit('month', { month: S.month, year: 1, hints: S.hints, known: goalKnown() }); begin();
    },
    roll(a) {
      const pl = P(), fx = pl.fx; let n = a.dice || 1;
      if (fx.pass) n = Math.max(n, 2);
      if (fx.dice) { n += fx.dice; delete fx.dice; }
      const dice = a.value ? [a.value] : Array.from({ length: n }, () => int(S, 1, 6));
      let sum = dice.reduce((s, v) => s + v, 0); const slow = !!fx.slow;
      if (slow) { sum = Math.max(1, Math.ceil(sum / 2)); if (--fx.slow <= 0) delete fx.slow; }
      emit('roll', { p: pl.i, dice, n: sum, slow }); S.pend = { n: sum }; S.phase = 'move';
    },
    move(a) {
      const pl = P(), R = reachable(B, pl.at, S.pend.n), path = R.get(a.node);
      if (!path) throw new Error(`行けない マス ${a.node}`);
      const exact = path.length === S.pend.n; S.pend = null;
      walk(pl.i, path); land(pl.i, exact);
    },
    answer(a) {
      const p = S.turn, pl = P(), { q, why } = S.pend, ok = a.choice === q.answer;
      ok ? pl.quizOk++ : pl.quizNg++;
      emit('answer', { p, ok, choice: a.choice, q, why }); S.pend = null;
      if (why === 'pest') { pestTurn(p, ok); S.pend = null; endTurn(); return; }
      money(p, r10((ok ? C.quiz.right + C.quiz.perYear * yr() : C.quiz.wrong) * (ok ? 1 : 1)), ok ? 'quizOk' : 'quizNg');
      after(p);
    },
    buy(a) {
      const p = S.turn, pl = P(), b = B.shops[a.shop], v = priceOf(p, a.shop);
      if (b.node !== pl.at || S.shops[a.shop].o >= 0 || pl.money < v) throw new Error('買えない');
      const sale = !!pl.fx.sale; delete pl.fx.sale;
      S.shops[a.shop] = { o: p, l: 1 }; emit('buy', { p, shop: a.shop, price: v, sale }); money(p, -v, 'buy');
      if (fullTown(b.node, p)) emit('star', { p, town: b.town });
    },
    grow(a) {
      const p = S.turn, pl = P(), b = B.shops[a.shop], s = S.shops[a.shop], v = Math.round(b.price * C.shop.growCost);
      if (b.node !== pl.at || s.o !== p || s.l >= C.shop.maxLevel || pl.money < v || S.pend.grown.includes(a.shop)) throw new Error('育てられない');
      s.l++; S.pend.grown.push(a.shop); emit('grow', { p, shop: a.shop, level: s.l, price: v }); money(p, -v, 'grow');
    },
    leave() { after(S.turn); },
    discard(a) { const id = P().items.splice(a.index, 1)[0]; emit('discard', { p: S.turn, item: id }); if (S.pend) delete S.pend.discard; S.phase = 'x'; after(S.turn); },
    item(a) {
      const p = S.turn, pl = P(), k = pl.items.indexOf(a.id), I = ITEMS[a.id];
      if (k < 0) throw new Error('持っていない');
      if (!canUse(a.id)) throw new Error('いまは 使えない');
      pl.items.splice(k, 1); emit('item', { p, item: a.id, target: a.target, value: a.value, shop: a.shop });
      const mult = 1 + 0.6 * yr(), T = a.target;
      switch (a.id) {
        case 'dice2': return A.roll({ dice: 2 });
        case 'dice3': return A.roll({ dice: 3 });
        case 'dice5': return A.roll({ dice: 5 });
        case 'pick': return A.roll({ value: Math.max(1, Math.min(6, a.value | 0)) });
        case 'pass': pl.fx.pass = 4; return;                         // この月を ふくめて 3か月 のこる ように（手番の 終わりに へる）
        case 'heli': { const r = regionOf(pl.at), c = B.townIds.map((t) => B.towns[t]).filter((t) => t.region === r && t.node !== pl.at && t.node !== S.goal); fly(p, pick(S, c.length ? c : B.townIds.map((t) => B.towns[t])).node, 'heli'); return land(p, false); }
        case 'jump': { const d = distFrom(B, S.goal), c = B.townIds.map((t) => B.towns[t].node).filter((n) => d[n] > 0 && d[n] <= 7 && n !== pl.at); fly(p, c.length ? pick(S, c) : S.goal, 'jump'); return land(p, false); }
        case 'swap': { const q = S.players[T], x = pl.at; pl.at = q.at; q.at = x; emit('swap', { p, target: T }); return; }
        case 'cash': return money(p, r10(500 * mult * (0.8 + next(S) * 0.8)), 'item');
        case 'sale': pl.fx.sale = 1; return;
        case 'build': { const s = S.shops[a.shop]; s.l++; return emit('grow', { p, shop: a.shop, level: s.l, price: 0 }); }
        case 'cat': pl.fx.cat = 4; return;
        case 'snack': S.pest.sleep = 3; return emit('sleep', { p });
        case 'bye': { S.pest.on = T; S.pest.from = p; S.pest.guard = S.players.length; return emit('touch', { from: p, to: T, form: pestForm(), by: 'bye' }); }
        case 'goal': return newGoal(pl.at);
        case 'snail': S.players[T].fx.slow = 2; return emit('snail', { p, target: T });
        case 'peek': { const q = S.players[T], i = int(S, 0, q.items.length - 1), got = q.items[i], gi = pl.items.length ? int(S, 0, pl.items.length - 1) : -1, give = gi >= 0 ? pl.items[gi] : null; q.items.splice(i, 1); if (give) { pl.items.splice(gi, 1); q.items.push(give); } pl.items.push(got); return emit('trade', { p, target: T, got, give }); }
      }
      void I;
    },
  };
  const regionOf = (node) => { // マスの 地方：いちばん 近い 駅の
    const t = town(node); if (t) return t.region;
    const d = distFrom(B, node); return B.townIds.map((x) => B.towns[x]).sort((a, b) => d[a.node] - d[b.node])[0].region;
  };
  function canUse(id) {
    const p = S.turn, pl = P();
    if (S.phase !== 'roll' || !pl.items.includes(id)) return false;
    if (id === 'charm') return false; // 持っているだけで きく
    if (id === 'snack' || id === 'bye') return S.pest.on === p;
    if (id === 'build') return shopsOf(p).some((i) => S.shops[i].l < C.shop.maxLevel);
    if (id === 'peek') return S.players.some((q) => q.i !== p && q.items.length);
    if (id === 'sale') return !pl.fx.sale; if (id === 'cat') return !pl.fx.cat; if (id === 'pass') return !pl.fx.pass;
    if (ITEMS[id].target) return S.players.length > 1;
    return true;
  }
  // いま できる 手（画面の ボタン・CPU が 使う）
  function options() {
    const pl = P(), ph = S.phase;
    if (ph === 'roll') return { roll: true, items: [...new Set(pl.items)].filter(canUse) };
    if (ph === 'move') return { n: S.pend.n, to: reachable(B, pl.at, S.pend.n) };
    if (ph === 'quiz') return { q: S.pend.q, why: S.pend.why };
    if (ph === 'discard') return { items: [...pl.items] };
    if (ph === 'shop') {
      return { shops: B.nodes[pl.at].shops.map((i) => {
        const s = S.shops[i], b = B.shops[i], mine = s.o === S.turn, price = s.o < 0 ? priceOf(S.turn, i) : Math.round(b.price * C.shop.growCost);
        return { i, owner: s.o, level: s.l, price, income: income(i), can: s.o < 0 ? (pl.money >= price ? 'buy' : null) : mine && s.l < C.shop.maxLevel && pl.money >= price && !S.pend.grown.includes(i) ? 'grow' : null };
      }) };
    }
    return {};
  }
  function apply(a) {
    ev = [];
    if (S.phase === 'over') return ev;
    const need = { start: 'start', roll: 'roll', item: 'roll', move: 'move', answer: 'quiz', buy: 'shop', grow: 'shop', leave: 'shop', discard: 'discard' }[a.type];
    if (S.phase !== need) throw new Error(`いま（${S.phase}）は できない 手：${a.type}`);
    A[a.type](a);
    return ev;
  }
  return { S, B, apply, options, canUse, worth, income, ranking, rankOf, shopsOf, fullTown: (t, p) => fullTown(B.towns[t].node, p), leaders, areaOwner, goalKnown, prize, pestForm, priceOf, regionOf, dist: (a, b) => distFrom(B, a)[b] };
}
