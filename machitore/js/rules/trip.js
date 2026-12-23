// 長い 旅を 楽しくする ルール（頭脳の つづき。画面なし）：よりみちミッション・県（国）スタンプ・半分 こえた賞・走った きょり
// engine.js が 使う 道具（K）を うけとって 動く
import { CONFIG } from '../config.js';
import { ITEMS } from './items.js';
import { distKm, distFrom } from './board.js';
import { pick, next } from './random.js';

const C = CONFIG;
// ミッションの 種類：t＝いくつで できたか
export const MS = {
  areas: { icon: '🗾', t: 3 },
  buy: { icon: '🏪', t: 1 },
  cheap: { icon: '🪙', t: 2 },
  quiz: { icon: '❓', t: 1 },
  town: { icon: '🚉', t: 2 },
  dir: { icon: '🧭', t: 1 },
  plus: { icon: '🔵', t: 2 },
  sprint: { icon: '💨', t: 1 },
};
const side = (a, b, w) => {
  let d = b - a;
  if (w) {
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
  }
  return d;
};

export function createTrip(K) {
  const { S, B, emit, money, r10, yr, capsule, rankOf, prize } = K;
  const P = S.players;
  const T = (id) => B.towns[id];
  const world = B.id === 'world';
  const mult = (a, b) => r10(a + b * yr());
  const far = world ? [18, 12] : [1.3, 1]; // 「東の まち」と 言える はなれぐあい（経度・緯度）
  const goes = {
    E: (a, b) => side(a.lon, b.lon, world) >= far[0],
    W: (a, b) => side(a.lon, b.lon, world) <= -far[0],
    N: (a, b) => b.lat - a.lat >= far[1],
    S: (a, b) => a.lat - b.lat >= far[1],
  };

  // ---------- よりみちミッション：1人に 1つ。できたら 次の 番に 新しい もの ----------
  function assign(p) {
    const pl = P[p];
    const me = B.nodes[pl.at];
    const d = distFrom(B, pl.at);
    const near = B.townIds.map((t) => B.nodes[T(t).node]).filter((n) => d[n.i] > 0 && d[n.i] <= 14);
    const L = [];
    const base = me.kind === 'town' ? me.town : B.townIds.reduce((a, b) => (d[T(b).node] < d[T(a).node] ? b : a));
    const free = (f) => near.some((n) => n.shops.some((i) => S.shops[i].o < 0 && f(B.shops[i])));
    if (Object.keys(B.areas).filter((a) => B.townIds.some((t) => T(t).area === a)).length > 6) {
      L.push({ k: 'areas', got: [] });
    }
    for (const c of ['farm', 'fish', 'food', 'make', 'sight', 'tech']) {
      if (free((b) => b.cat === c && b.price <= Math.max(300, pl.money))) L.push({ k: 'buy', cat: c });
    }
    if (free((b) => b.price <= C.trip.cheap)) L.push({ k: 'cheap' });
    L.push({ k: 'quiz' }, { k: 'plus' });
    if (near.filter((n) => !pl.visited[n.town]).length > 3) L.push({ k: 'town' });
    for (const w of 'EWNS') if (near.some((n) => goes[w](T(base), n))) L.push({ k: 'dir', w });
    if (
      pl.items.some((i) => ['dice2', 'dice3', 'dice4', 'dice5', 'tic1', 'tic2', 'tic3', 'lucky', 'pass'].includes(i))
    ) {
      L.push({ k: 'sprint' });
    }
    const kinds = [...new Set(L.map((x) => x.k))].filter((k) => k !== pl.msLast);
    const k = pick(S, kinds.length ? kinds : ['quiz']);
    const m = pick(
      S,
      L.filter((x) => x.k === k),
    );
    if (m.k === 'dir') Object.assign(m, { from: base, lon: T(base).lon, lat: T(base).lat });
    pl.ms = { ...m, n: 0, t: MS[m.k].t, since: S.round };
    pl.msLast = m.k;
    emit('mission', { p, m: { ...pl.ms } });
  }
  function begin(p) {
    const pl = P[p];
    if (!S.round || !K.has('mission') || (S.opts.feat === 0 && S.year === 1 && S.round < C.calm)) return;
    if (pl.ms && S.round - pl.ms.since >= C.trip.expire) pl.ms = null;
    if (!pl.ms) assign(p);
  }
  function on(p, what, x) {
    // 起きた ことを ミッションに 数える
    const m = P[p].ms;
    if (!m) return;
    const was = m.n;
    if (m.k === 'areas' && what === 'area' && !m.got.includes(x)) {
      m.got.push(x);
      m.n++;
    } else if (m.k === 'buy' && what === 'buy' && B.shops[x].cat === m.cat) m.n++;
    else if (m.k === 'cheap' && what === 'buy' && B.shops[x].price <= C.trip.cheap) m.n++;
    else if (m.k === 'town' && what === 'town' && x.first) m.n++;
    else if (m.k === 'dir' && what === 'town' && goes[m.w](m, B.nodes[x.node])) m.n++;
    else if (m.k === 'sprint' && what === 'steps' && x >= C.trip.sprint) m.n++;
    else if ((m.k === 'quiz' && what === 'quiz') || (m.k === 'plus' && what === 'plus')) m.n++;
    if (m.n === was || m.n < m.t) return;
    const pl = P[p];
    const last = P.length > 1 && rankOf(p) === P.length - 1;
    pl.ms = null;
    pl.n.ms++;
    emit('msdone', { p, m: { ...m }, last });
    money(p, r10(mult(C.trip.ms, C.trip.msYear) * (last ? C.trip.last : 1)), 'mission');
    if (pl.n.ms % C.trip.capsule === 0) capsule(p, 'mission');
  }

  // ---------- 県（国）スタンプ：通るだけで 1つ。5つごとに ごほうび ----------
  function pass(p, node) {
    const n = B.nodes[node];
    if (n.kind !== 'town') return;
    const a = T(n.town).area;
    const pl = P[p];
    pl.trail.push(pl.air ? `~${n.town}` : n.town);
    delete pl.air;
    on(p, 'area', a);
    if (pl.areas[a]) return;
    pl.areas[a] = 1;
    const c = Object.keys(pl.areas).length;
    emit('newarea', { p, area: a, node, n: c });
    if (c % C.trip.areaEvery === 0) {
      emit('areas', { p, n: c });
      money(p, mult(C.trip.area, C.trip.areaYear), 'areas');
      if (c % (C.trip.areaEvery * 2) === 0) capsule(p, 'areas');
    }
  }
  // ---------- 半分 こえた：目的地が 決まった ときの 自分の 道のりの 半分 ----------
  function goal() {
    const d = distFrom(B, S.goal);
    for (const pl of P) {
      pl.hf = d[pl.at];
      pl.half = 0;
    }
  }
  function half(p) {
    const pl = P[p];
    const d = distFrom(B, S.goal)[pl.at];
    if (pl.half || (pl.hf || 0) < C.trip.halfMin || d <= 0 || d * 2 > pl.hf) return;
    pl.half = 1;
    emit('half', { p, left: d, from: pl.hf });
    money(p, r10(prize() * C.trip.half), 'half');
  }
  // ---------- 走った きょり（km）：線路の 本当の 長さを 足す ----------
  function step(p, a, b) {
    const t = B.nodes[a].to.find((x) => x.n === b);
    const e = t && B.edges[t.e];
    P[p].km += e ? e.km / (e.path.length - 1) : 0;
  }
  function flew(p, a, b) {
    P[p].km += distKm(B.nodes[a], B.nodes[b]);
    P[p].air = 1;
  } // air：つぎの まちまでは 空の 道（旅の しおりの 線）
  return { begin, on, pass, goal, half, step, flew };
}
export const kmText = (km) =>
  km >= 40000
    ? `{地球|ちきゅう} ${(km / 40000).toFixed(1)}しゅう分`
    : km >= 800
      ? `東京と {大阪|おおさか}の 間を ${Math.floor(km / 400)}回分`
      : '';
// 通った まちの 順 → 線（空の 道は 点線）。世界で 地図の はしを こえる 線は 両はしに 分けて かく
export function lines(trail, T, xy, wrap = 0, off = 0, sky = () => false) {
  // sky(a, b)：飛行機・船の 道か
  let a = null;
  let was = '';
  const land = [];
  const air = [];
  for (const s of trail) {
    const id = s[0] === '~' ? s.slice(1) : s;
    const fly = s[0] === '~' || sky(was, id);
    const t = T[id];
    if (!t) continue;
    was = id;
    const b = xy(t).map((v) => v + off);
    if (a && (a[0] !== b[0] || a[1] !== b[1])) {
      const d = b[0] - a[0];
      const put = (p, q) =>
        (fly ? air : land).push(`M${p[0].toFixed(2)} ${p[1].toFixed(2)}L${q[0].toFixed(2)} ${q[1].toFixed(2)}`);
      if (wrap && Math.abs(d) > wrap / 2) {
        const w = d > 0 ? wrap : -wrap;
        put(a, [b[0] - w, b[1]]);
        put([a[0] + w, a[1]], b);
      } else put(a, b);
    }
    a = b;
  }
  return { land: [...new Set(land)].join(''), air: [...new Set(air)].join('') };
}
