// テスト用の小さな架空の地図。本物の地図のデータを変えても、これを使うテストの結果は変わらない
const SHOP_CATEGORIES = ['farm', 'fish', 'food', 'make', 'sight', 'tech'];
const REGION_IDS = ['ra', 'rb', 'rc', 'rd'];
const COLUMNS = 8;
const SPACING = 1.1; // となりのまちとの間（度）

const month = (number) => 1 + (number % 12);

function createArea(index, areaCount) {
  return {
    id: `a${index}`,
    geo: index + 1,
    region: REGION_IDS[Math.floor((index / areaCount) * REGION_IDS.length)],
    name: `くに${index}けん`,
    kana: `くに${index}けん`,
    capital: `みやこ${index}`,
    capitalKana: `みやこ${index}`,
    iso2: 'jp',
    continent: 'asia',
    hello: { text: `ハロ${index}`, lang: `ことば${index}` },
    famous: [{ icon: '🍎', name: `めいぶつ${index}ばん`, top: index % 3 === 0, src: 'x' }],
  };
}

function createShop(townIndex, shopIndex) {
  const index = townIndex + shopIndex;
  const season = index % 6 < 2 ? [month(townIndex * 3 + shopIndex)] : undefined;
  return ['🍎', `お店${townIndex}の${shopIndex}`, SHOP_CATEGORIES[index % 6], 1 + (index % 5), season];
}

function createTown(index) {
  return {
    id: `t${index}`,
    area: `a${Math.floor(index / 2)}`,
    name: `まち${index}`,
    kana: `まち${index}`,
    lon: 130 + (index % COLUMNS) * SPACING,
    lat: 32 + Math.floor(index / COLUMNS) * SPACING + (index % 3) * 0.1,
    fact: 'ふつうの まち。',
    hint: 'なぞの まち',
    fest: index % 5 ? undefined : { m: month(index), name: 'おまつり' },
    shops: Array.from({ length: 3 + (index % 3) }, (_, shopIndex) => createShop(index, shopIndex)),
  };
}

// まちを格子に並べ、横は全部、縦は1つおきに線路でつなぐ
export function createSmallMap(townCount = 40) {
  const areaCount = townCount / 2;
  const links = [];
  for (let i = 0; i < townCount; i++) {
    if ((i + 1) % COLUMNS && i + 1 < townCount) links.push([`t${i}`, `t${i + 1}`]);
    if (i + COLUMNS < townCount && i % 2 === 0) links.push([`t${i}`, `t${i + COLUMNS}`, i % 4 ? 'rail' : 'ship']);
  }
  return {
    id: 'japan',
    name: 'にせ',
    regions: REGION_IDS.map((id, i) => ({ id, name: `みどり${i}`, color: '#7fc8f8' })),
    areas: Array.from({ length: areaCount }, (_, i) => createArea(i, areaCount)),
    towns: Array.from({ length: townCount }, (_, i) => createTown(i)),
    links,
  };
}
