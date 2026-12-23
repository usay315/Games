// データ（data/japan.js・world.js）からすごろくの盤を作る（画面なし。ゲームの頭脳・道具・3D が使う）
// ・ノード（マス）：駅（まち）と、線路の上のマス。番号（0〜）でよぶ
// ・map：盤の版。2 ＝まちを足した盤（まえのセーブは 1 のままつづける。番号がずれない）
// ・regions をわたすと、その地方だけの小さな盤になる（ちほうマップ）
// ・custom：子どもが作った「じぶんのえき」。いちばん近いまちと線路でつなぐ
// ・plans：とちゅうで開通する線路。マスははじめからいちばんうしろに作っておき、openPlan でつなぐ（番号がずれない）
// ・stores：カプセル屋があるまち（線路がたくさん集まるところ）・dream：ゆめのタワーのお店（いちばんさいごの番号）
import { CONFIG } from '../config.js';
import { placeSpots } from './spots.js';

const R = Math.PI / 180;
export function distKm(a, b) {
  const s =
    Math.sin(((b.lat - a.lat) * R) / 2) ** 2 +
    Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lon - a.lon) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
// 2点の間の t（0〜1）の場所。world は地球の丸みにそって（大円）、japan はまっすぐ
export function pointBetween(a, b, t, sphere) {
  if (!sphere) return { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
  const v = (p) => [
    Math.cos(p.lat * R) * Math.cos(p.lon * R),
    Math.cos(p.lat * R) * Math.sin(p.lon * R),
    Math.sin(p.lat * R),
  ];
  const A = v(a);
  const board = v(b);
  const w = Math.acos(Math.max(-1, Math.min(1, A[0] * board[0] + A[1] * board[1] + A[2] * board[2])));
  if (w < 1e-6) return { lon: a.lon, lat: a.lat };
  const p = Math.sin((1 - t) * w) / Math.sin(w);
  const q = Math.sin(t * w) / Math.sin(w);
  const c = A.map((x, i) => x * p + board[i] * q);
  return { lon: Math.atan2(c[1], c[0]) / R, lat: Math.asin(Math.max(-1, Math.min(1, c[2]))) / R };
}

// マスのならべかた：地図の上で重ならない数まで（L：駅から駅までの長さ。駒 1つ分が 1）。まちのすぐとなりは広場の分だけあける
const NEAR = 2.45;
const STEP = 1.74;
const fit = (L, want) => Math.max(1, Math.min(want, L < NEAR * 2 ? 1 : 2 + Math.floor((L - NEAR * 2) / STEP + 1e-6)));
const where = (L, n) => (k) => (n < 3 || L / n >= NEAR ? k / n : (NEAR + ((L - NEAR * 2) * (k - 1)) / (n - 2)) / L);
const lenOf = (a, b, sphere) =>
  sphere ? distKm(a, b) / 63.71 : Math.hypot((b.lon - a.lon) * 8.99, (b.lat - a.lat) * 11.1);

export function buildBoard(mapData, { regions = null, custom = [], dream = 0, far = 'normal', map = 2 } = {}) {
  const sphere = mapData.id === 'world';
  const sp = (CONFIG.spacing[mapData.id] || CONFIG.spacing.japan)[
    far === 'near' ? 'near' : far === 'far' || regions ? 'long' : 'wide'
  ];
  const context = CONFIG.shop;
  const areas = Object.fromEntries(mapData.areas.map((a) => [a.id, a]));
  const inR = (t) => !regions || regions.includes(areas[t.area].region);
  const LINKS = (map < 2 && mapData.links1) || mapData.links;
  const towns = [
    ...mapData.towns.filter((t) => (t.add || 1) <= map),
    ...(custom || []).filter((t) => t.map === mapData.id && areas[t.area]),
  ].filter(inR);
  const ids = new Set(towns.map((t) => t.id));
  let links = LINKS.filter(([a, b]) => ids.has(a) && ids.has(b));
  // 地方だけにすると線路が切れることがある→いちばん近いまちとつなぐ
  if (regions) {
    const T = Object.fromEntries(towns.map((t) => [t.id, t]));
    for (;;) {
      const comp = new Map();
      const walk = (id, c) => {
        const q = [id];
        while (q.length) {
          const x = q.pop();
          if (comp.has(x)) continue;
          comp.set(x, c);
          for (const [a, b] of links) {
            if (a === x) q.push(b);
            if (b === x) q.push(a);
          }
        }
      };
      let n = 0;
      for (const t of towns) if (!comp.has(t.id)) walk(t.id, n++);
      if (n <= 1) break;
      let best = null;
      for (const a of towns) {
        for (const b of towns) {
          if (comp.get(a.id) !== comp.get(b.id)) {
            const d = distKm(a, b);
            if (!best || d < best.d) best = { a: a.id, b: b.id, d };
          }
        }
      }
      const was = LINKS.find(([x, y]) => (x === best.a && y === best.b) || (x === best.b && y === best.a));
      links = [
        ...links,
        was || [
          best.a,
          best.b,
          areas[T[best.a].area].region !== areas[T[best.b].area].region || best.d > 250 ? 'ship' : 'rail',
        ],
      ];
    }
  }
  {
    // じぶんのえき：いちばん近いまちへ。2番目も近ければ、そこへも
    const T = towns.filter((t) => !t.mine);
    for (const t of towns.filter((x) => x.mine)) {
      const l = T.map((q) => ({ q, d: distKm(t, q) })).sort((a, b) => a.d - b.d);
      links = [...links, [t.id, l[0].q.id, l[0].d > (mapData.id === 'world' ? 2500 : 220) ? 'ship' : 'rail']];
      if (l[1] && l[1].d < Math.max(l[0].d * 2.2, mapData.id === 'world' ? 900 : 90)) {
        links.push([t.id, l[1].q.id, l[1].d > (mapData.id === 'world' ? 2500 : 220) ? 'ship' : 'rail']);
      }
    }
  }
  const nodes = [];
  const townNode = {};
  const shops = [];
  for (const t of towns) {
    const n = { i: nodes.length, kind: 'town', town: t.id, lon: t.lon, lat: t.lat, to: [], name: t.name };
    townNode[t.id] = n.i;
    nodes.push(n);
    n.shops = t.shops.map(([icon, name, cat, tier, season], k) => {
      // 同じ大きさでも、まちの中で少しずつちがうねだん（きりのいい数に）
      const wob = [1, 1.2, 0.8, 1.5, 0.9, 1.3][k] || 1;
      const raw = context.price[tier] * wob;
      const unit = raw >= 10000 ? 1000 : raw >= 1000 ? 100 : 10;
      const price = Math.round(raw / unit) * unit;
      const inc = price * context.rate[tier] * (season ? 0.9 : 1);
      const iu = inc >= 1000 ? 100 : inc >= 100 ? 10 : 5;
      shops.push({
        i: shops.length,
        node: n.i,
        town: t.id,
        icon,
        name,
        cat,
        tier,
        season: season || null,
        price,
        income: Math.max(iu, Math.round(inc / iu) * iu),
      });
      return shops.length - 1;
    });
  }
  // 近すぎるまち（京都と大津など）は、地図の上で少しだけはなす（クイズや道のりは本当の場所のまま）
  const GAP = mapData.id === 'world' ? 1.9 : 0.29;
  const all = nodes.slice();
  for (let it = 0; it < 24; it++) {
    for (const a of all) {
      for (const b of all) {
        if (b.i <= a.i || Math.abs(a.lat - b.lat) > GAP) continue;
        const c = Math.cos((a.lat * Math.PI) / 180);
        const dx = (b.lon - a.lon) * c;
        const dy = b.lat - a.lat;
        const d = Math.hypot(dx, dy) || 0.001;
        if (d >= GAP) continue;
        const m = ((GAP - d) / d) * 0.26;
        a.lon -= (dx * m) / c;
        b.lon += (dx * m) / c;
        a.lat -= dy * m;
        b.lat += dy * m;
      }
    }
  }
  const edges = [];
  const real = Object.fromEntries(towns.map((t) => [t.id, t]));
  let ti = 0;
  for (const [a, b, type = 'rail', via = null] of links) {
    // via：[[経度, 緯度], …] を通る（船が陸をよけて進むなど）
    const A = nodes[townNode[a]];
    const board = nodes[townNode[b]];
    const stops = [A, ...(via || []).map(([lon, lat]) => ({ lon, lat })), board];
    const legs = stops.slice(1).map((q, i) => distKm(stops[i], q));
    const sum = legs.reduce((s, v) => s + v, 0);
    const km = via ? sum : distKm(real[a], real[b]);
    const want = Math.max(sp.min, Math.min(sp.max, Math.round(km / sp.perKm)));
    const L = stops.slice(1).reduce((s, q, i) => s + lenOf(stops[i], q, sphere), 0);
    const steps = far === 'near' ? want : fit(L, want);
    const pos = far === 'near' ? (k) => k / steps : where(L, steps);
    const path = [A.i];
    const at = (u) => {
      let r = u * sum;
      for (let i = 0; i < legs.length; i++) {
        if (r <= legs[i] || i === legs.length - 1) {
          return pointBetween(stops[i], stops[i + 1], Math.min(1, r / (legs[i] || 1)), sphere);
        }
        r -= legs[i];
      }
      return board;
    };
    for (let k = 1; k < steps; k++) {
      const p = at(pos(k));
      const n = {
        i: nodes.length,
        kind: CONFIG.tiles[ti++ % CONFIG.tiles.length],
        lon: p.lon,
        lat: p.lat,
        to: [],
        type,
      };
      nodes.push(n);
      path.push(n.i);
    }
    path.push(board.i);
    const e = { i: edges.length, a: A.i, b: board.i, type, path, km: Math.round(km) };
    edges.push(e);
    for (let k = 0; k + 1 < path.length; k++) {
      nodes[path[k]].to.push({ n: path[k + 1], e: e.i });
      nodes[path[k + 1]].to.push({ n: path[k], e: e.i });
    }
  }
  if (map > 1) placeSpots(mapData, nodes, edges, townNode);
  // カプセル屋：線路が 4本いじょう集まるまち。小さい盤では、多いじゅんに 5分の1
  const deg = towns.map((t) => ({ n: townNode[t.id], d: nodes[townNode[t.id]].to.length })).sort((a, b) => b.d - a.d);
  const few = Math.max(2, Math.ceil(towns.length / 5));
  const stores = new Set(deg.filter((x, i) => x.d >= 4 || i < few).map((x) => x.n));
  const board = {
    id: mapData.id,
    mapData,
    map,
    sphere,
    regions,
    far,
    stores,
    plans: [],
    dream: -1,
    nodes,
    edges,
    shops,
    towns: Object.fromEntries(towns.map((t) => [t.id, { ...t, node: townNode[t.id], region: areas[t.area].region }])),
    townIds: towns.map((t) => t.id),
    areas,
    dist: new Map(),
  };
  planLines(board, towns, townNode, sp);
  if (dream && mapData.dream) {
    // ゆめのタワー：1つだけのとくべつなお店。まちのスターには数えない
    const at = ids.has(mapData.dream.town)
      ? mapData.dream.town
      : towns
          .filter((t) => !t.mine)
          .map((t) => t.id)
          .sort((a, b) => nodes[townNode[b]].to.length - nodes[townNode[a]].to.length)[0];
    board.dream = shops.length;
    nodes[townNode[at]].dream = shops.length;
    shops.push({
      i: shops.length,
      node: townNode[at],
      town: at,
      icon: mapData.dream.icon,
      name: mapData.dream.name,
      cat: 'dream',
      tier: 7,
      season: null,
      price: dream,
      income: Math.round((dream * context.dreamRate) / 100) * 100,
    });
  }
  return board;
}

// とちゅうで開通する線路の候補：まっすぐなら近いのに、いまの線路だと遠いところ（ゲームの中だけの線路）
const LAND = { hokkaido: 1, shikoku: 2, kyushu: 3 };
const far = new Set(['okinawa']);
const isle = new Set([
  'tanegashima',
  'amami',
  'naha',
  'ishigaki',
  'sado',
  'izuoshima',
  'okinoshima',
  'shodoshima',
  'tsushima',
  'goto',
  'yakushima',
  'miyakojima',
]);
function planLines(board, towns, at, sp) {
  const w = board.id === 'world';
  const [lo, hi] = w ? [1500, 9000] : [70, 420];
  const T = towns.filter((t) => !t.mine);
  const c = [];
  for (let i = 0; i < T.length; i++) {
    for (let j = i + 1; j < T.length; j++) {
      const a = T[i];
      const b = T[j];
      const km = distKm(a, b);
      if (km < lo || km > hi) continue;
      const w0 = Math.max(2, Math.min(sp.max, Math.round(km / sp.perKm)));
      const st =
        board.far === 'near' ? w0 : Math.max(2, fit(lenOf(board.nodes[at[a.id]], board.nodes[at[b.id]], w), w0));
      const d = distancesFrom(board, at[a.id])[at[b.id]];
      if (d - st < 4) continue;
      c.push({ a, b, km, st, v: d / st + (d - st) * 0.12 });
    }
  }
  c.sort((x, y) => y.v - x.v || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
  const used = new Set();
  const g = (t) => (isle.has(t.id) || far.has(t.area) ? t.id : LAND[board.areas[t.area].region] || 0);
  for (const p of c) {
    if (board.plans.length >= 10) break;
    if (used.has(p.a.id) || used.has(p.b.id)) continue;
    used.add(p.a.id);
    used.add(p.b.id);
    const A = board.nodes[at[p.a.id]];
    const Z = board.nodes[at[p.b.id]];
    const type = !w && g(p.a) === g(p.b) ? 'rail' : 'air';
    const path = [A.i];
    const k = board.plans.length;
    const pos = board.far === 'near' ? (i) => i / p.st : where(lenOf(A, Z, w), p.st);
    for (let i = 1; i < p.st; i++) {
      const q = pointBetween(A, Z, pos(i), board.sphere);
      const n = {
        i: board.nodes.length,
        kind: i % 2 ? 'plus' : 'capsule',
        lon: q.lon,
        lat: q.lat,
        to: [],
        type,
        plan: k,
      };
      board.nodes.push(n);
      path.push(n.i);
    }
    path.push(Z.i);
    const e = { i: board.edges.length, a: A.i, b: Z.i, type, path, km: Math.round(p.km), plan: k };
    board.edges.push(e);
    board.plans.push(e);
  }
}
export function openPlannedLine(board, k) {
  // 開通：マスをつなぐ
  const e = board.plans[k];
  if (!e || e.open) return null;
  e.open = true;
  board.dist.clear();
  for (let j = 0; j + 1 < e.path.length; j++) {
    board.nodes[e.path[j]].to.push({ n: e.path[j + 1], e: e.i });
    board.nodes[e.path[j + 1]].to.push({ n: e.path[j], e: e.i });
  }
  return e;
}

// あるマスから全部のマスまでの歩数（1回計算したらおぼえておく）
export function distancesFrom(board, from) {
  let d = board.dist.get(from);
  if (d) return d;
  d = new Int16Array(board.nodes.length).fill(-1);
  d[from] = 0;
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    for (const { n } of board.nodes[q[h]].to) {
      if (d[n] < 0) {
        d[n] = d[q[h]] + 1;
        q.push(n);
      }
    }
  }
  board.dist.set(from, d);
  return d;
}

// さいころの目 n で行けるマス：ちょうど n歩のマスと、n歩までにある駅（とちゅうで降りてよい）
// ・来た道をその場で引き返すことはできない（行き止まりの駅では引き返せる）
// → Map(マス→道のり [マス…]。はじめのマスはふくまない)
export function reachableNodes(board, from, n) {
  const out = new Map();
  const seen = new Set();
  const stack = [{ at: from, prev: -1, path: [] }];
  while (stack.length) {
    const s = stack.pop();
    const k = s.path.length;
    if (k) {
      const town = board.nodes[s.at].kind === 'town';
      if (k === n || town) {
        const o = out.get(s.at);
        if (!o || o.length > k || (k === n && o.length !== n)) out.set(s.at, s.path);
      }
      if (k === n) continue;
    }
    const nx = board.nodes[s.at].to;
    for (const { n: m } of nx) {
      if (m === s.prev && nx.length > 1) continue;
      const key = s.at * 100000 + m * 10 + 0 + (k + 1) / 1000; // 同じ所を同じ歩数で通る道は 1回だけしらべる
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push({ at: m, prev: s.at, path: [...s.path, m] });
    }
  }
  out.delete(from);
  return out;
}
