// データ（data/japan.js・world.js）から すごろくの 盤を 作る（画面なし。ゲームの 頭脳・道具・3D が 使う）
// ・ノード（マス）：駅（まち）と、線路の 上の マス。番号（0〜）で よぶ
// ・map：盤の 版。2 ＝ まちを 足した 盤（まえの セーブは 1 の まま つづける。番号が ずれない）
// ・regions を わたすと、その 地方だけの 小さな 盤になる（ちほうマップ）
// ・custom：子どもが 作った「じぶんの えき」。いちばん 近い まちと 線路で つなぐ
// ・plans：とちゅうで 開通する 線路。マスは はじめから いちばん うしろに 作って おき、openPlan で つなぐ（番号が ずれない）
// ・stores：カプセル屋が ある まち（線路が たくさん 集まる ところ）・dream：ゆめの タワーの お店（いちばん さいごの 番号）
import { CONFIG } from '../config.js';
import { placeSpots } from './spots.js';

const R = Math.PI / 180;
export function distKm(a, b) {
  const s =
    Math.sin(((b.lat - a.lat) * R) / 2) ** 2 +
    Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lon - a.lon) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
// 2点の 間の t（0〜1）の 場所。world は 地球の 丸みに そって（大円）、japan は まっすぐ
export function between(a, b, t, sphere) {
  if (!sphere) return { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
  const v = (p) => [
    Math.cos(p.lat * R) * Math.cos(p.lon * R),
    Math.cos(p.lat * R) * Math.sin(p.lon * R),
    Math.sin(p.lat * R),
  ];
  const A = v(a);
  const B = v(b);
  const w = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (w < 1e-6) return { lon: a.lon, lat: a.lat };
  const p = Math.sin((1 - t) * w) / Math.sin(w);
  const q = Math.sin(t * w) / Math.sin(w);
  const c = A.map((x, i) => x * p + B[i] * q);
  return { lon: Math.atan2(c[1], c[0]) / R, lat: Math.asin(Math.max(-1, Math.min(1, c[2]))) / R };
}

// マスの ならべかた：地図の 上で 重ならない 数まで（L：駅から 駅までの 長さ。駒 1つ分が 1）。まちの すぐ となりは 広場の 分だけ あける
const NEAR = 2.45;
const STEP = 1.74;
const fit = (L, want) => Math.max(1, Math.min(want, L < NEAR * 2 ? 1 : 2 + Math.floor((L - NEAR * 2) / STEP + 1e-6)));
const where = (L, n) => (k) => (n < 3 || L / n >= NEAR ? k / n : (NEAR + ((L - NEAR * 2) * (k - 1)) / (n - 2)) / L);
const lenOf = (a, b, sphere) =>
  sphere ? distKm(a, b) / 63.71 : Math.hypot((b.lon - a.lon) * 8.99, (b.lat - a.lat) * 11.1);

export function buildBoard(D, { regions = null, custom = [], dream = 0, far = 'normal', map = 2 } = {}) {
  const sphere = D.id === 'world';
  const sp = (CONFIG.spacing[D.id] || CONFIG.spacing.japan)[
    far === 'near' ? 'near' : far === 'far' || regions ? 'long' : 'wide'
  ];
  const K = CONFIG.shop;
  const areas = Object.fromEntries(D.areas.map((a) => [a.id, a]));
  const inR = (t) => !regions || regions.includes(areas[t.area].region);
  const LINKS = (map < 2 && D.links1) || D.links;
  const towns = [
    ...D.towns.filter((t) => (t.add || 1) <= map),
    ...(custom || []).filter((t) => t.map === D.id && areas[t.area]),
  ].filter(inR);
  const ids = new Set(towns.map((t) => t.id));
  let links = LINKS.filter(([a, b]) => ids.has(a) && ids.has(b));
  // 地方だけに すると 線路が 切れる ことが ある → いちばん 近い まちと つなぐ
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
    // じぶんの えき：いちばん 近い まちへ。2番目も 近ければ、そこへも
    const T = towns.filter((t) => !t.mine);
    for (const t of towns.filter((x) => x.mine)) {
      const l = T.map((q) => ({ q, d: distKm(t, q) })).sort((a, b) => a.d - b.d);
      links = [...links, [t.id, l[0].q.id, l[0].d > (D.id === 'world' ? 2500 : 220) ? 'ship' : 'rail']];
      if (l[1] && l[1].d < Math.max(l[0].d * 2.2, D.id === 'world' ? 900 : 90)) {
        links.push([t.id, l[1].q.id, l[1].d > (D.id === 'world' ? 2500 : 220) ? 'ship' : 'rail']);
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
      // 同じ 大きさでも、まちの 中で 少しずつ ちがう ねだん（きりのいい 数に）
      const wob = [1, 1.2, 0.8, 1.5, 0.9, 1.3][k] || 1;
      const raw = K.price[tier] * wob;
      const unit = raw >= 10000 ? 1000 : raw >= 1000 ? 100 : 10;
      const price = Math.round(raw / unit) * unit;
      const inc = price * K.rate[tier] * (season ? 0.9 : 1);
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
  // 近すぎる まち（京都と 大津 など）は、地図の 上で 少しだけ はなす（クイズや 道のりは 本当の 場所の まま）
  const GAP = D.id === 'world' ? 1.9 : 0.29;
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
    // via：[[経度, 緯度], …] を 通る（船が 陸を よけて 進む など）
    const A = nodes[townNode[a]];
    const B = nodes[townNode[b]];
    const stops = [A, ...(via || []).map(([lon, lat]) => ({ lon, lat })), B];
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
          return between(stops[i], stops[i + 1], Math.min(1, r / (legs[i] || 1)), sphere);
        }
        r -= legs[i];
      }
      return B;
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
    path.push(B.i);
    const e = { i: edges.length, a: A.i, b: B.i, type, path, km: Math.round(km) };
    edges.push(e);
    for (let k = 0; k + 1 < path.length; k++) {
      nodes[path[k]].to.push({ n: path[k + 1], e: e.i });
      nodes[path[k + 1]].to.push({ n: path[k], e: e.i });
    }
  }
  if (map > 1) placeSpots(D, nodes, edges, townNode);
  // カプセル屋：線路が 4本 いじょう 集まる まち。小さい 盤では、多い じゅんに 5分の1
  const deg = towns.map((t) => ({ n: townNode[t.id], d: nodes[townNode[t.id]].to.length })).sort((a, b) => b.d - a.d);
  const few = Math.max(2, Math.ceil(towns.length / 5));
  const stores = new Set(deg.filter((x, i) => x.d >= 4 || i < few).map((x) => x.n));
  const board = {
    id: D.id,
    D,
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
  if (dream && D.dream) {
    // ゆめの タワー：1つだけの とくべつな お店。まちの スターには 数えない
    const at = ids.has(D.dream.town)
      ? D.dream.town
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
      icon: D.dream.icon,
      name: D.dream.name,
      cat: 'dream',
      tier: 7,
      season: null,
      price: dream,
      income: Math.round((dream * K.dreamRate) / 100) * 100,
    });
  }
  return board;
}

// とちゅうで 開通する 線路の 候補：まっすぐなら 近いのに、いまの 線路だと 遠い ところ（ゲームの 中だけの 線路）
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
function planLines(B, towns, at, sp) {
  const w = B.id === 'world';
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
      const st = B.far === 'near' ? w0 : Math.max(2, fit(lenOf(B.nodes[at[a.id]], B.nodes[at[b.id]], w), w0));
      const d = distFrom(B, at[a.id])[at[b.id]];
      if (d - st < 4) continue;
      c.push({ a, b, km, st, v: d / st + (d - st) * 0.12 });
    }
  }
  c.sort((x, y) => y.v - x.v || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
  const used = new Set();
  const g = (t) => (isle.has(t.id) || far.has(t.area) ? t.id : LAND[B.areas[t.area].region] || 0);
  for (const p of c) {
    if (B.plans.length >= 10) break;
    if (used.has(p.a.id) || used.has(p.b.id)) continue;
    used.add(p.a.id);
    used.add(p.b.id);
    const A = B.nodes[at[p.a.id]];
    const Z = B.nodes[at[p.b.id]];
    const type = !w && g(p.a) === g(p.b) ? 'rail' : 'air';
    const path = [A.i];
    const k = B.plans.length;
    const pos = B.far === 'near' ? (i) => i / p.st : where(lenOf(A, Z, w), p.st);
    for (let i = 1; i < p.st; i++) {
      const q = between(A, Z, pos(i), B.sphere);
      const n = { i: B.nodes.length, kind: i % 2 ? 'plus' : 'capsule', lon: q.lon, lat: q.lat, to: [], type, plan: k };
      B.nodes.push(n);
      path.push(n.i);
    }
    path.push(Z.i);
    const e = { i: B.edges.length, a: A.i, b: Z.i, type, path, km: Math.round(p.km), plan: k };
    B.edges.push(e);
    B.plans.push(e);
  }
}
export function openPlan(B, k) {
  // 開通：マスを つなぐ
  const e = B.plans[k];
  if (!e || e.open) return null;
  e.open = true;
  B.dist.clear();
  for (let j = 0; j + 1 < e.path.length; j++) {
    B.nodes[e.path[j]].to.push({ n: e.path[j + 1], e: e.i });
    B.nodes[e.path[j + 1]].to.push({ n: e.path[j], e: e.i });
  }
  return e;
}

// あるマスから 全部の マスまでの 歩数（1回 計算したら おぼえておく）
export function distFrom(board, from) {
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

// さいころの 目 n で 行ける マス：ちょうど n歩の マスと、n歩までに ある 駅（とちゅうで 降りて よい）
// ・来た 道を その場で 引き返す ことは できない（行き止まりの 駅では 引き返せる）
// → Map(マス → 道のり [マス…]。はじめの マスは ふくまない)
export function reachable(board, from, n) {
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
      const key = s.at * 100000 + m * 10 + 0 + (k + 1) / 1000; // 同じ 所を 同じ 歩数で 通る 道は 1回だけ しらべる
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push({ at: m, prev: s.at, path: [...s.path, m] });
    }
  }
  out.delete(from);
  return out;
}
