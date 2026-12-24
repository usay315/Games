// 地図のデータ（machitore/data/）の検査。型の説明は machitore/data/SCHEMA.md にある
// check-data.mjs とテストが使う
import fs from 'node:fs';
import path from 'node:path';
import { KANJI_G1, KANJI_G2, kanjiOver } from '../../pipeline/lib/kanji.mjs';
import { GAME } from './files.mjs';

const READABLE_KANJI = new Set([...KANJI_G1, ...KANJI_G2]);
const SHOP_CATEGORIES = new Set(['farm', 'fish', 'food', 'make', 'sight', 'tech']);
const LINK_TYPES = new Set(['rail', 'ship', 'air']);
const LOCAL_EVENT_EFFECTS = new Set(['money', 'capsule', 'dice', 'sale', 'guard']);
const FRIEND_KINDS = ['animal', 'master', 'person'];
const FRIEND_POWERS = new Set([...SHOP_CATEGORIES, 'dice', 'guard', 'gift', 'quiz', 'goal', 'weather']);
const STORY_KINDS = new Set(['weather', 'water', 'sea', 'land', 'people', 'history']);

// ランドマークをまちから離す距離（盤の長さの単位）。近いと駅に重なり、遠いとどのまちのものか分からない
const LANDMARK_DISTANCE = { min: 3.8, max: 7 };
// 行き止まりのまちがこの割合を超えたら知らせる
const MAX_DEAD_END_RATIO = 0.15;

// ふりがなの印 {漢字|かな} の扱い
const RUBY = /\{([^|{}]+)\|([^{}]+)\}/g;
const kanjiText = (text) => String(text).replace(RUBY, '$1');
const kanaText = (text) => String(text).replace(RUBY, '$2');
const withoutRuby = (text) => String(text).replace(/\{[^{}]*\}/g, '');

const isMonth = (month) => month >= 1 && month <= 12;

function createReport() {
  const errors = [];
  const warnings = [];
  const error = (message) => {
    errors.push(message);
  };
  const warn = (message) => {
    warnings.push(message);
  };
  // 画面に出す文の検査。maxLength は空白とふりがなを除いた字数で、超えても警告にとどめる
  const checkText = (where, text, maxLength) => {
    if (typeof text !== 'string' || !text) {
      error(`${where}：文が ない`);
      return;
    }
    if (/[{}|]/.test(withoutRuby(text))) {
      error(`${where}：ふりがなの 印が くずれている「${text}」`);
      return;
    }
    const hardKanji = kanjiOver(withoutRuby(text), READABLE_KANJI);
    if (hardKanji.length) {
      error(`${where}：3年生 以上の 漢字に ふりがなが ない「${hardKanji.join('')}」← ${text}`);
    }
    const length = [...kanjiText(text).replace(/ /g, '')].length;
    if (maxLength && length > maxLength) warn(`${where}：長い（${length} > ${maxLength}字）${text}`);
  };
  return { errors, warnings, error, warn, checkText };
}

// key の値が重なっていたら知らせて、値の集合を返す
function collectUnique(report, items, key, where) {
  const values = new Set();
  for (const item of items || []) {
    if (values.has(item[key])) report.error(`${where}.${item[key]}：1つの 場所に 2つ`);
    values.add(item[key]);
  }
  return values;
}

function checkArea({ mapData, report, regionIds }, area) {
  const where = `areas.${area.id}`;
  if (!regionIds.has(area.region)) report.error(`${where}：region「${area.region}」が ない`);
  for (const key of ['name', 'kana', 'capital', 'capitalKana', 'geo']) {
    if (!area[key]) report.error(`${where}.${key} が ない`);
  }
  if (!area.famous?.length) report.error(`${where}.famous が ない`);
  for (const product of area.famous || []) {
    report.checkText(`${where}.famous`, product.name, 14);
    if (!product.icon) report.error(`${where}.famous：icon が ない`);
    if (product.top && !product.src) report.error(`${where}.famous ${product.name}：top なのに src が ない`);
  }
  if (mapData.id !== 'world') return;
  for (const key of ['iso2', 'continent', 'hello']) if (!area[key]) report.error(`${where}.${key} が ない`);
  if (area.hello) report.checkText(`${where}.hello`, `${area.hello.text}${area.hello.lang}`);
}

function checkShop({ report }, where, shop) {
  const [icon, name, category, tier, season] = shop;
  if (!icon) report.error(`${where}：お店の 絵文字が ない`);
  report.checkText(`${where}.shops ${name}`, name, 12);
  if (!SHOP_CATEGORIES.has(category)) report.error(`${where}：お店の 種類「${category}」`);
  const isTier = Number.isInteger(tier) && tier >= 1 && tier <= 6;
  if (!isTier) report.error(`${where}：お店の 大きさ「${tier}」`);
  const isSeason = !season || (Array.isArray(season) && season.length > 0 && season.every(isMonth));
  if (!isSeason) report.error(`${where}：旬「${season}」`);
  return isTier ? tier : null;
}

// ヒントに、まちの名前や県・国の名前が入っていないか
function checkHintHidesAnswer({ report }, where, town, area) {
  const hint = kanjiText(town.hint || '') + kanaText(town.hint || '');
  const areaNames = area ? [area.name.replace(/[都府県]$/, ''), area.kana.replace(/(けん|ふ|と)$/, '')] : [];
  for (const answer of [town.name, town.kana, ...areaNames]) {
    if (answer && answer.length > 1 && hint.includes(answer)) {
      report.error(`${where}.hint：答え「${answer}」が 入っている ← ${town.hint}`);
    }
  }
}

function checkTown(context, town) {
  const { mapData, report, areas } = context;
  const where = `towns.${town.id}`;
  const area = areas.get(town.area);
  if (!area) report.error(`${where}：area「${town.area}」が ない`);
  if (!town.name || !/^[ぁ-んァ-ヶー・ ]+$/.test(town.kana || '')) {
    report.error(`${where}：name・kana を 見る（${town.name}・${town.kana}）`);
  }
  const { lon, lat } = town;
  if (!(lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90)) report.error(`${where}：lon・lat が おかしい`);
  if (mapData.id === 'japan' && !(lon > 122 && lon < 146 && lat > 24 && lat < 46)) report.error(`${where}：日本の 外`);
  report.checkText(`${where}.fact`, town.fact, 60);
  report.checkText(`${where}.hint`, town.hint, 32);
  checkHintHidesAnswer(context, where, town, area);
  if (town.fest) {
    if (!isMonth(town.fest.m)) report.error(`${where}.fest.m`);
    report.checkText(`${where}.fest`, town.fest.name, 16);
  }
  if (!(town.shops?.length >= 3 && town.shops.length <= 6)) {
    report.error(`${where}：お店は 3〜6（いま ${town.shops?.length}）`);
  }
}

function checkAreas(context) {
  const { mapData, report, areas } = context;
  for (const area of mapData.areas) {
    if (areas.has(area.id)) report.error(`areas.${area.id}：id が 重なっている`);
    areas.set(area.id, area);
    checkArea(context, area);
  }
}

// まちと店を調べて、店の数と、大きさ（1〜6）ごとの数を返す
function checkTowns(context) {
  const { mapData, report, areas, towns } = context;
  const names = new Set();
  const areasWithTown = new Set();
  const tiers = {};
  let shopCount = 0;
  for (const town of mapData.towns) {
    const where = `towns.${town.id}`;
    if (towns.has(town.id)) report.error(`${where}：id が 重なっている`);
    towns.set(town.id, town);
    if (names.has(town.name)) report.warn(`${where}：同じ 名前の まち「${town.name}」`);
    names.add(town.name);
    areasWithTown.add(town.area);
    checkTown(context, town);
    for (const shop of town.shops || []) {
      shopCount++;
      const tier = checkShop(context, where, shop);
      if (tier) tiers[tier] = (tiers[tier] || 0) + 1;
    }
  }
  for (const areaId of areas.keys()) {
    if (!areasWithTown.has(areaId)) report.error(`areas.${areaId}：まちが 1つも ない`);
  }
  return { shopCount, tiers };
}

// 線路を調べて、行き止まりのまちの id を返す
function checkLinks({ mapData, report, towns }) {
  const neighbors = new Map([...towns.keys()].map((id) => [id, new Set()]));
  for (const [from, to, type = 'rail'] of mapData.links) {
    if (!towns.has(from) || !towns.has(to)) {
      report.error(`links：${from} - ${to} の まちが ない`);
      continue;
    }
    if (from === to || neighbors.get(from).has(to)) report.error(`links：${from} - ${to} が 重なっている`);
    if (!LINK_TYPES.has(type)) report.error(`links：${from} - ${to} の 種類「${type}」`);
    neighbors.get(from).add(to);
    neighbors.get(to).add(from);
  }
  const reached = new Set();
  const queue = [[...towns.keys()][0]];
  while (queue.length) {
    const id = queue.pop();
    if (reached.has(id)) continue;
    reached.add(id);
    queue.push(...neighbors.get(id));
  }
  if (reached.size !== towns.size) {
    const isolated = [...towns.keys()].filter((id) => !reached.has(id));
    report.error(`つながって いない まち：${isolated.join('・')}`);
  }
  return [...neighbors].filter(([, others]) => others.size === 1).map(([id]) => id);
}

// 専用の3Dがあるランドマーク。3Dの形そのものは machitore/js/scene/landmarks.js にある
function checkLandmarks({ mapData, report, regionIds, areas, towns }) {
  const seen = new Set();
  for (const landmark of mapData.landmarks || []) {
    const where = `landmarks.${landmark.town}`;
    const town = towns.get(landmark.town);
    if (!town) {
      report.error(`${where}：まちが ない`);
      continue;
    }
    if (seen.has(landmark.town)) report.error(`${where}：1つの まちに 2つ`);
    seen.add(landmark.town);
    report.checkText(`${where}.name`, landmark.name, 14);
    report.checkText(`${where}.fact`, landmark.fact, 60);
    if (landmark.shop != null && !town.shops[landmark.shop]) report.error(`${where}.shop：お店が ない`);
    const distance = landmark.off?.length === 2 ? Math.hypot(...landmark.off) : NaN;
    if (!(distance >= LANDMARK_DISTANCE.min && distance <= LANDMARK_DISTANCE.max)) {
      report.error(`${where}.off：まちから 3.8〜7 はなす`);
    }
    if (!['land', 'sea'].includes(landmark.on)) report.error(`${where}.on は land か sea`);
    if (!fs.existsSync(path.join(GAME, `img/lm_${landmark.town}.webp`))) {
      report.error(`${where}：写真が ない（node tools/machitore/assets.mjs landmarks）`);
    }
  }
  if (mapData.landmarks) {
    const regionsWithLandmark = new Set(mapData.landmarks.map((l) => areas.get(towns.get(l.town)?.area)?.region));
    for (const regionId of regionIds) {
      if (!regionsWithLandmark.has(regionId)) report.error(`landmarks：「${regionId}」に 1つも ない`);
    }
  }
  return seen.size;
}

function checkLocalEvents({ mapData, report, areas }) {
  const areasWithEvent = collectUnique(report, mapData.events, 'area', 'events');
  for (const event of mapData.events || []) {
    const where = `events.${event.area}`;
    if (!areas.has(event.area)) report.error(`${where}：県・国が ない`);
    if (!event.icon) report.error(`${where}：icon が ない`);
    report.checkText(`${where}.name`, event.name, 14);
    report.checkText(`${where}.text`, event.text, 70);
    if (!LOCAL_EVENT_EFFECTS.has(event.do)) report.error(`${where}.do「${event.do}」`);
    if (event.m && !(event.m.length && event.m.every(isMonth))) report.error(`${where}.m「${event.m}」`);
  }
  if (mapData.id === 'japan' && mapData.events) {
    for (const areaId of areas.keys()) {
      if (!areasWithEvent.has(areaId)) report.error(`events：「${areaId}」に ない（日本は 47 ぜんぶ）`);
    }
  }
  return areasWithEvent.size;
}

function checkFriends({ mapData, report, towns }) {
  collectUnique(report, mapData.friends, 'town', 'friends');
  for (const friend of mapData.friends || []) {
    const where = `friends.${friend.town}`;
    if (!towns.has(friend.town)) {
      report.error(`${where}：まちが ない`);
      continue;
    }
    if (!friend.icon) report.error(`${where}：icon が ない`);
    report.checkText(`${where}.name`, friend.name, 14);
    report.checkText(`${where}.text`, friend.text, 70);
    if (!FRIEND_KINDS.includes(friend.kind)) report.error(`${where}.kind「${friend.kind}」`);
    if (!FRIEND_POWERS.has(friend.pw)) report.error(`${where}.pw「${friend.pw}」`);
    if (mapData.dream?.town === friend.town) report.warn(`${where}：ゆめの タワーと 同じ まち`);
  }
}

function checkTrios({ mapData, report, towns }) {
  for (const trio of mapData.trios || []) {
    const where = `trios.${trio.id}`;
    if (trio.towns?.length !== 3 || trio.spots?.length !== 3 || new Set(trio.towns).size !== 3) {
      report.error(`${where}：まちと 場所は 3つずつ`);
    }
    for (const townId of trio.towns || []) {
      if (!towns.has(townId)) report.error(`${where}：まち「${townId}」が ない`);
    }
    report.checkText(`${where}.name`, trio.name, 14);
    report.checkText(`${where}.text`, trio.text, 70);
    for (const spot of trio.spots || []) report.checkText(`${where}.spots`, spot, 12);
  }
}

// 店の話（data/why-*.js）。クイズの選択肢にもなるので、正しい理由と違う理由2つが別々の文であること
function checkStories({ mapData, report, towns }) {
  const seen = new Set();
  for (const [townId, shopName, kind, text, rightReason, ...wrongReasons] of mapData.whys || []) {
    const where = `whys.${townId} ${shopName}`;
    const town = towns.get(townId);
    if (!town) {
      report.error(`${where}：まちが ない`);
      continue;
    }
    if (!town.shops.some(([, name]) => name === shopName)) report.error(`${where}：お店が ない`);
    if (seen.has(townId + shopName)) report.error(`${where}：2つ ある`);
    seen.add(townId + shopName);
    if (!STORY_KINDS.has(kind)) report.error(`${where}：種類「${kind}」`);
    report.checkText(`${where}.文`, text, 70);
    const reasons = [rightReason, ...wrongReasons];
    for (const reason of reasons) report.checkText(`${where}.わけ`, reason, 16);
    if (wrongReasons.length !== 2 || new Set(reasons).size !== 3) {
      report.error(`${where}：ちがう わけは 2つ（正しい わけと べつの もの）`);
    }
  }
  return seen.size;
}

function checkDreamTower({ mapData, report, towns }) {
  if (!mapData.dream) return;
  if (!towns.has(mapData.dream.town)) report.error(`dream：まち「${mapData.dream.town}」が ない`);
  report.checkText('dream.name', mapData.dream.name, 10);
}

// 1つの地図を調べる。errors が空なら合格、counts はまちや店の数
export function checkMap(mapData) {
  const report = createReport();
  const context = {
    mapData,
    report,
    regionIds: new Set(mapData.regions.map((region) => region.id)),
    areas: new Map(),
    towns: new Map(),
  };
  for (const region of mapData.regions) report.checkText(`regions.${region.id}`, region.name);
  checkAreas(context);
  const { shopCount, tiers } = checkTowns(context);
  const deadEnds = checkLinks(context);
  const landmarkCount = checkLandmarks(context);
  const localEventCount = checkLocalEvents(context);
  checkFriends(context);
  checkTrios(context);
  const storyCount = checkStories(context);
  checkDreamTower(context);
  if (deadEnds.length > context.towns.size * MAX_DEAD_END_RATIO) {
    report.warn(`行き止まりが 多い（${deadEnds.length}）：${deadEnds.join('・')}`);
  }
  return {
    errors: report.errors,
    warnings: report.warnings,
    counts: {
      areas: context.areas.size,
      towns: context.towns.size,
      links: mapData.links.length,
      shops: shopCount,
      landmarks: landmarkCount,
      events: localEventCount,
      friends: mapData.friends?.length || 0,
      trios: mapData.trios?.length || 0,
      whys: storyCount,
      tiers,
      dead: deadEnds.length,
    },
  };
}
