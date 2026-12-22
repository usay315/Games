// データ（data/japan.js・world.js）から すごろくの 盤を 作る（画面なし。ゲームの 頭脳・道具・3D が 使う）
// ・ノード（マス）：駅（まち）と、線路の 上の マス。番号（0〜）で よぶ
// ・regions を わたすと、その 地方だけの 小さな 盤になる（ちほうマップ）
import { CONFIG } from './config.js';

const R = Math.PI / 180;
export function distKm(a, b) {
  const s = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lon - a.lon) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
// 2点の 間の t（0〜1）の 場所。world は 地球の 丸みに そって（大円）、japan は まっすぐ
export function between(a, b, t, sphere) {
  if (!sphere) return { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t };
  const v = (p) => [Math.cos(p.lat * R) * Math.cos(p.lon * R), Math.cos(p.lat * R) * Math.sin(p.lon * R), Math.sin(p.lat * R)];
  const A = v(a), B = v(b), w = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (w < 1e-6) return { lon: a.lon, lat: a.lat };
  const p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w), c = A.map((x, i) => x * p + B[i] * q);
  return { lon: Math.atan2(c[1], c[0]) / R, lat: Math.asin(Math.max(-1, Math.min(1, c[2]))) / R };
}

export function buildBoard(D, { regions = null } = {}) {
  const sphere = D.id === 'world', sp = CONFIG.spacing[D.id] || CONFIG.spacing.japan, K = CONFIG.shop;
  const areas = Object.fromEntries(D.areas.map((a) => [a.id, a]));
  const inR = (t) => !regions || regions.includes(areas[t.area].region);
  let towns = D.towns.filter(inR);
  const ids = new Set(towns.map((t) => t.id));
  let links = D.links.filter(([a, b]) => ids.has(a) && ids.has(b));
  // 地方だけに すると 線路が 切れる ことが ある → いちばん 近い まちと つなぐ
  if (regions) {
    const T = Object.fromEntries(towns.map((t) => [t.id, t]));
    for (;;) {
      const comp = new Map();
      const walk = (id, c) => { const q = [id]; while (q.length) { const x = q.pop(); if (comp.has(x)) continue; comp.set(x, c); for (const [a, b] of links) { if (a === x) q.push(b); if (b === x) q.push(a); } } };
      let n = 0; for (const t of towns) if (!comp.has(t.id)) walk(t.id, n++);
      if (n <= 1) break;
      let best = null;
      for (const a of towns) for (const b of towns) if (comp.get(a.id) !== comp.get(b.id)) { const d = distKm(a, b); if (!best || d < best.d) best = { a: a.id, b: b.id, d }; }
      const was = D.links.find(([x, y]) => (x === best.a && y === best.b) || (x === best.b && y === best.a));
      links = [...links, was || [best.a, best.b, areas[T[best.a].area].region !== areas[T[best.b].area].region || best.d > 250 ? 'ship' : 'rail']];
    }
  }
  const nodes = [], townNode = {}, shops = [];
  for (const t of towns) {
    const n = { i: nodes.length, kind: 'town', town: t.id, lon: t.lon, lat: t.lat, to: [], name: t.name };
    townNode[t.id] = n.i; nodes.push(n);
    n.shops = t.shops.map(([icon, name, cat, tier, season], k) => {
      // 同じ 大きさでも、まちの 中で 少しずつ ちがう ねだん（きりのいい 数に）
      const wob = [1, 1.2, 0.8, 1.5, 0.9, 1.3][k] || 1, raw = K.price[tier] * wob, unit = raw >= 10000 ? 1000 : raw >= 1000 ? 100 : 10;
      const price = Math.round(raw / unit) * unit, inc = price * K.rate[tier] * (season ? 0.9 : 1), iu = inc >= 1000 ? 100 : inc >= 100 ? 10 : 5;
      shops.push({ i: shops.length, node: n.i, town: t.id, icon, name, cat, tier, season: season || null, price, income: Math.max(iu, Math.round(inc / iu) * iu) });
      return shops.length - 1;
    });
  }
  // 近すぎる まち（京都と 大津 など）は、地図の 上で 少しだけ はなす（クイズや 道のりは 本当の 場所の まま）
  const GAP = D.id === 'world' ? 1.9 : 0.29, all = nodes.slice();
  for (let it = 0; it < 24; it++) for (const a of all) for (const b of all) { if (b.i <= a.i || Math.abs(a.lat - b.lat) > GAP) continue; const c = Math.cos((a.lat * Math.PI) / 180), dx = (b.lon - a.lon) * c, dy = b.lat - a.lat, d = Math.hypot(dx, dy) || 0.001; if (d >= GAP) continue; const m = ((GAP - d) / d) * 0.26; a.lon -= (dx * m) / c; b.lon += (dx * m) / c; a.lat -= dy * m; b.lat += dy * m; }
  const edges = [], real = Object.fromEntries(towns.map((t) => [t.id, t]));
  let ti = 0;
  for (const [a, b, type = 'rail', via = null] of links) { // via：[[経度, 緯度], …] を 通る（船が 陸を よけて 進む など）
    const A = nodes[townNode[a]], B = nodes[townNode[b]], stops = [A, ...(via || []).map(([lon, lat]) => ({ lon, lat })), B], legs = stops.slice(1).map((q, i) => distKm(stops[i], q)), sum = legs.reduce((s, v) => s + v, 0), km = via ? sum : distKm(real[a], real[b]);
    const steps = Math.max(sp.min, Math.min(sp.max, Math.round(km / sp.perKm)));
    const path = [A.i], at = (u) => { let r = u * sum; for (let i = 0; i < legs.length; i++) { if (r <= legs[i] || i === legs.length - 1) return between(stops[i], stops[i + 1], Math.min(1, r / (legs[i] || 1)), sphere); r -= legs[i]; } return B; };
    for (let k = 1; k < steps; k++) {
      const p = at(k / steps);
      const n = { i: nodes.length, kind: CONFIG.tiles[ti++ % CONFIG.tiles.length], lon: p.lon, lat: p.lat, to: [], type };
      nodes.push(n); path.push(n.i);
    }
    path.push(B.i);
    const e = { i: edges.length, a: A.i, b: B.i, type, path, km: Math.round(km) };
    edges.push(e);
    for (let k = 0; k + 1 < path.length; k++) { nodes[path[k]].to.push({ n: path[k + 1], e: e.i }); nodes[path[k + 1]].to.push({ n: path[k], e: e.i }); }
  }
  const board = { id: D.id, D, sphere, regions, nodes, edges, shops, towns: Object.fromEntries(towns.map((t) => [t.id, { ...t, node: townNode[t.id], region: areas[t.area].region }])), townIds: towns.map((t) => t.id), areas, dist: new Map() };
  return board;
}

// あるマスから 全部の マスまでの 歩数（1回 計算したら おぼえておく）
export function distFrom(board, from) {
  let d = board.dist.get(from);
  if (d) return d;
  d = new Int16Array(board.nodes.length).fill(-1); d[from] = 0;
  const q = [from];
  for (let h = 0; h < q.length; h++) for (const { n } of board.nodes[q[h]].to) if (d[n] < 0) { d[n] = d[q[h]] + 1; q.push(n); }
  board.dist.set(from, d);
  return d;
}

// さいころの 目 n で 行ける マス：ちょうど n歩の マスと、n歩までに ある 駅（とちゅうで 降りて よい）
// ・来た 道を その場で 引き返す ことは できない（行き止まりの 駅では 引き返せる）
// → Map(マス → 道のり [マス…]。はじめの マスは ふくまない)
export function reachable(board, from, n) {
  const out = new Map(), seen = new Set();
  const stack = [{ at: from, prev: -1, path: [] }];
  while (stack.length) {
    const s = stack.pop(), k = s.path.length;
    if (k) {
      const town = board.nodes[s.at].kind === 'town';
      if (k === n || town) { const o = out.get(s.at); if (!o || o.length > k || (k === n && o.length !== n)) out.set(s.at, s.path); }
      if (k === n) continue;
    }
    const nx = board.nodes[s.at].to;
    for (const { n: m } of nx) {
      if (m === s.prev && nx.length > 1) continue;
      const key = s.at * 100000 + m * 10 + 0 + (k + 1) / 1000; // 同じ 所を 同じ 歩数で 通る 道は 1回だけ しらべる
      if (seen.has(key)) continue; seen.add(key);
      stack.push({ at: m, prev: s.at, path: [...s.path, m] });
    }
  }
  out.delete(from);
  return out;
}
