// まちトレ！のデータの検査（machitore/data/*.js）。型は machitore/data/SCHEMA.md
//   node tools/machitore/check-data.mjs [japan|world]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KANJI_G1, KANJI_G2 } from '../pipeline/lib/kanji.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OK = new Set([...KANJI_G1, ...KANJI_G2]);
const CATS = new Set(['farm', 'fish', 'food', 'make', 'sight', 'tech']);
const TYPES = new Set(['rail', 'ship', 'air']);
const DO = new Set(['money', 'capsule', 'dice', 'sale', 'guard']);
const POWER = new Set(['dice', 'guard', 'gift', 'quiz', 'goal', 'weather']);
const WHY = new Set(['weather', 'water', 'sea', 'land', 'people', 'history']);
const strip = (s) => String(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$1');
const kana = (s) => String(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '$2');
const bare = (s) => String(s).replace(/\{[^{}]*\}/g, '');

export function checkMap(mapData) {
  const err = [];
  const warn = [];
  const E = (m) => err.push(m);
  const W = (m) => warn.push(m);
  const text = (where, s, max) => {
    if (typeof s !== 'string' || !s) return E(`${where}：文が ない`);
    if (/[{}|]/.test(bare(s))) E(`${where}：ふりがなの 印が くずれている「${s}」`);
    const ng = [...new Set([...bare(s)].filter((c) => /[\u4e00-\u9fff]/.test(c) && !OK.has(c)))];
    if (ng.length) E(`${where}：3年生 以上の 漢字に ふりがなが ない「${ng.join('')}」← ${s}`);
    if (max && [...strip(s).replace(/ /g, '')].length > max) {
      W(`${where}：長い（${[...strip(s).replace(/ /g, '')].length} > ${max}字）${s}`);
    }
  };
  const regions = new Set(mapData.regions.map((r) => r.id));
  for (const r of mapData.regions) text(`regions.${r.id}`, r.name);
  const areas = new Map();
  for (const a of mapData.areas) {
    if (areas.has(a.id)) E(`areas.${a.id}：id が 重なっている`);
    areas.set(a.id, a);
    if (!regions.has(a.region)) E(`areas.${a.id}：region「${a.region}」が ない`);
    for (const k of ['name', 'kana', 'capital', 'capitalKana', 'geo']) if (!a[k]) E(`areas.${a.id}.${k} が ない`);
    if (!a.famous?.length) E(`areas.${a.id}.famous が ない`);
    for (const f of a.famous || []) {
      text(`areas.${a.id}.famous`, f.name, 14);
      if (!f.icon) E(`areas.${a.id}.famous：icon が ない`);
      if (f.top && !f.src) E(`areas.${a.id}.famous ${f.name}：top なのに src が ない`);
    }
    if (mapData.id === 'world') {
      for (const k of ['iso2', 'continent', 'hello']) if (!a[k]) E(`areas.${a.id}.${k} が ない`);
      if (a.hello) text(`areas.${a.id}.hello`, `${a.hello.text}${a.hello.lang}`);
    }
  }
  const towns = new Map();
  const used = new Set();
  const names = new Set();
  let shops = 0;
  const tiers = {};
  for (const t of mapData.towns) {
    const w = `towns.${t.id}`;
    if (towns.has(t.id)) E(`${w}：id が 重なっている`);
    towns.set(t.id, t);
    if (names.has(t.name)) W(`${w}：同じ 名前の まち「${t.name}」`);
    names.add(t.name);
    const a = areas.get(t.area);
    if (!a) E(`${w}：area「${t.area}」が ない`);
    used.add(t.area);
    if (!t.name || !/^[ぁ-んァ-ヶー・ ]+$/.test(t.kana || '')) E(`${w}：name・kana を 見る（${t.name}・${t.kana}）`);
    if (!(t.lon >= -180 && t.lon <= 180 && t.lat >= -90 && t.lat <= 90)) E(`${w}：lon・lat が おかしい`);
    if (mapData.id === 'japan' && !(t.lon > 122 && t.lon < 146 && t.lat > 24 && t.lat < 46)) E(`${w}：日本の 外`);
    text(`${w}.fact`, t.fact, 60);
    text(`${w}.hint`, t.hint, 32);
    const h = strip(t.hint || '') + kana(t.hint || '');
    const an = a ? [a.name.replace(/[都府県]$/, ''), a.kana.replace(/(けん|ふ|と)$/, '')] : [];
    for (const n of [t.name, t.kana, ...an]) {
      if (n && n.length > 1 && h.includes(n)) E(`${w}.hint：答え「${n}」が 入っている ← ${t.hint}`);
    }
    if (t.fest) {
      if (!(t.fest.m >= 1 && t.fest.m <= 12)) E(`${w}.fest.m`);
      text(`${w}.fest`, t.fest.name, 16);
    }
    if (!(t.shops?.length >= 3 && t.shops.length <= 6)) E(`${w}：お店は 3〜6（いま ${t.shops?.length}）`);
    for (const s of t.shops || []) {
      shops++;
      const [icon, name, cat, tier, season] = s;
      if (!icon) E(`${w}：お店の 絵文字が ない`);
      text(`${w}.shops ${name}`, name, 12);
      if (!CATS.has(cat)) E(`${w}：お店の 種類「${cat}」`);
      if (!(tier >= 1 && tier <= 6 && Number.isInteger(tier))) E(`${w}：お店の 大きさ「${tier}」`);
      else tiers[tier] = (tiers[tier] || 0) + 1;
      if (season && (!Array.isArray(season) || !season.length || season.some((m) => !(m >= 1 && m <= 12)))) {
        E(`${w}：旬「${season}」`);
      }
    }
  }
  for (const a of areas.keys()) if (!used.has(a)) E(`areas.${a}：まちが 1つも ない`);
  const adj = new Map([...towns.keys()].map((k) => [k, new Set()]));
  for (const [a, b, type = 'rail'] of mapData.links) {
    if (!towns.has(a) || !towns.has(b)) {
      E(`links：${a} - ${b} の まちが ない`);
      continue;
    }
    if (a === b || adj.get(a).has(b)) E(`links：${a} - ${b} が 重なっている`);
    if (!TYPES.has(type)) E(`links：${a} - ${b} の 種類「${type}」`);
    adj.get(a).add(b);
    adj.get(b).add(a);
  }
  const seen = new Set();
  const q = [[...towns.keys()][0]];
  while (q.length) {
    const x = q.pop();
    if (seen.has(x)) continue;
    seen.add(x);
    q.push(...adj.get(x));
  }
  if (seen.size !== towns.size) {
    E(`つながって いない まち：${[...towns.keys()].filter((k) => !seen.has(k)).join('・')}`);
  }
  // 専用の 3D があるランドマーク：まち・つながるお店・文・写真・形
  const lm = new Set();
  for (const m of mapData.landmarks || []) {
    const w = `landmarks.${m.town}`;
    const t = towns.get(m.town);
    if (!t) {
      E(`${w}：まちが ない`);
      continue;
    }
    if (lm.has(m.town)) E(`${w}：1つの まちに 2つ`);
    lm.add(m.town);
    text(`${w}.name`, m.name, 14);
    text(`${w}.fact`, m.fact, 60);
    if (m.shop != null && !t.shops[m.shop]) E(`${w}.shop：お店が ない`);
    if (!(m.off?.length === 2) || Math.hypot(...m.off) < 3.8 || Math.hypot(...m.off) > 7) {
      E(`${w}.off：まちから 3.8〜7 はなす`);
    }
    if (!['land', 'sea'].includes(m.on)) E(`${w}.on は land か sea`);
    if (!fs.existsSync(path.join(ROOT, `machitore/img/lm_${m.town}.webp`))) {
      E(`${w}：写真が ない（node tools/machitore/assets.mjs landmarks）`);
    }
  }
  for (const r of regions) {
    if (mapData.landmarks && !mapData.landmarks.some((m) => areas.get(towns.get(m.town)?.area)?.region === r)) {
      E(`landmarks：「${r}」に 1つも ない`);
    }
  }
  // 土地の出来事・まちのなかま・三大めぐり・ゆめのタワー（data/local-*.js）
  const once = (list, key, w) => {
    const s = new Set();
    for (const x of list || []) {
      if (s.has(x[key])) E(`${w}.${x[key]}：1つの 場所に 2つ`);
      s.add(x[key]);
    }
    return s;
  };
  const ev = once(mapData.events, 'area', 'events');
  once(mapData.friends, 'town', 'friends');
  for (const e of mapData.events || []) {
    const w = `events.${e.area}`;
    if (!areas.has(e.area)) E(`${w}：県・国が ない`);
    if (!e.icon) E(`${w}：icon が ない`);
    text(`${w}.name`, e.name, 14);
    text(`${w}.text`, e.text, 70);
    if (!DO.has(e.do)) E(`${w}.do「${e.do}」`);
    if (e.m && (!e.m.length || e.m.some((m) => !(m >= 1 && m <= 12)))) E(`${w}.m「${e.m}」`);
  }
  if (mapData.id === 'japan' && mapData.events) {
    for (const a of areas.keys()) if (!ev.has(a)) E(`events：「${a}」に ない（日本は 47 ぜんぶ）`);
  }
  for (const f of mapData.friends || []) {
    const w = `friends.${f.town}`;
    const t = towns.get(f.town);
    if (!t) {
      E(`${w}：まちが ない`);
      continue;
    }
    if (!f.icon) E(`${w}：icon が ない`);
    text(`${w}.name`, f.name, 14);
    text(`${w}.text`, f.text, 70);
    if (!['animal', 'master', 'person'].includes(f.kind)) E(`${w}.kind「${f.kind}」`);
    if (!CATS.has(f.pw) && !POWER.has(f.pw)) E(`${w}.pw「${f.pw}」`);
    if (mapData.dream?.town === f.town) W(`${w}：ゆめの タワーと 同じ まち`);
  }
  for (const t of mapData.trios || []) {
    const w = `trios.${t.id}`;
    if (t.towns?.length !== 3 || t.spots?.length !== 3 || new Set(t.towns).size !== 3) E(`${w}：まちと 場所は 3つずつ`);
    for (const k of t.towns || []) if (!towns.has(k)) E(`${w}：まち「${k}」が ない`);
    text(`${w}.name`, t.name, 14);
    text(`${w}.text`, t.text, 70);
    for (const x of t.spots || []) text(`${w}.spots`, x, 12);
  }
  // お店の「なぜここ？」（data/why-*.js）：[まち, お店の名前, わけの種類, 文, 正しいわけ, ちがうわけ, ちがうわけ]
  const why = new Set();
  for (const y of mapData.whys || []) {
    const [tid, shop, kind, txt, right, ...wrong] = y;
    const w = `whys.${tid} ${shop}`;
    const t = towns.get(tid);
    if (!t) {
      E(`${w}：まちが ない`);
      continue;
    }
    if (!t.shops.some((s) => s[1] === shop)) E(`${w}：お店が ない`);
    if (why.has(tid + shop)) E(`${w}：2つ ある`);
    why.add(tid + shop);
    if (!WHY.has(kind)) E(`${w}：種類「${kind}」`);
    text(`${w}.文`, txt, 70);
    for (const x of [right, ...wrong]) text(`${w}.わけ`, x, 16);
    if (wrong.length !== 2 || new Set([right, ...wrong]).size !== 3) {
      E(`${w}：ちがう わけは 2つ（正しい わけと べつの もの）`);
    }
  }
  if (mapData.dream) {
    if (!towns.has(mapData.dream.town)) E(`dream：まち「${mapData.dream.town}」が ない`);
    text('dream.name', mapData.dream.name, 10);
  }
  const dead = [...adj].filter(([, s]) => s.size === 1).map(([k]) => k);
  if (dead.length > towns.size * 0.15) W(`行き止まりが 多い（${dead.length}）：${dead.join('・')}`);
  return {
    err,
    warn,
    stat: {
      areas: areas.size,
      towns: towns.size,
      links: mapData.links.length,
      shops,
      landmarks: lm.size,
      events: ev.size,
      friends: mapData.friends?.length || 0,
      trios: mapData.trios?.length || 0,
      whys: why.size,
      tiers,
      dead: dead.length,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let bad = 0;
  for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ['japan', 'world']) {
    const f = path.join(ROOT, `machitore/data/${id}.js`);
    if (!fs.existsSync(f)) {
      console.log(`- ${id}：まだ ない`);
      continue;
    }
    const { err, warn, stat } = checkMap((await import(pathToFileURL(f).href)).default);
    console.log(`${err.length ? '✗' : '✓'} ${id}`, JSON.stringify(stat));
    err.forEach((e) => console.log('  ✗', e));
    warn.forEach((e) => console.log('  ・', e));
    bad += err.length;
  }
  process.exit(bad ? 1 : 0);
}
