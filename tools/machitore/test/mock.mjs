// テスト用の 小さな にせマップ（本物の データが 変わっても、頭脳の テストは 変わらない）
export function mock(id = 'japan', n = 40) {
  const cats = ['farm', 'fish', 'food', 'make', 'sight', 'tech'];
  const W = 8;
  const regions = ['ra', 'rb', 'rc', 'rd'].map((r, i) => ({ id: r, name: `みどり${i}`, color: '#7fc8f8' }));
  const areas = Array.from({ length: n / 2 }, (_, i) => ({
    id: `a${i}`,
    geo: i + 1,
    region: regions[Math.floor((i / (n / 2)) * 4)].id,
    name: `くに${i}けん`,
    kana: `くに${i}けん`,
    capital: `みやこ${i}`,
    capitalKana: `みやこ${i}`,
    iso2: 'jp',
    continent: 'asia',
    hello: { text: `ハロ${i}`, lang: `ことば${i}` },
    famous: [{ icon: '🍎', name: `めいぶつ${i}ばん`, top: i % 3 === 0, src: 'x' }],
  }));
  const towns = Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    area: `a${i >> 1}`,
    name: `まち${i}`,
    kana: `まち${i}`,
    lon: 130 + (i % W) * 1.1,
    lat: 32 + Math.floor(i / W) * 1.1 + (i % 3) * 0.1,
    fact: 'ふつうの まち。',
    hint: 'なぞの まち',
    fest: i % 5 ? undefined : { m: 1 + (i % 12), name: 'おまつり' },
    shops: Array.from({ length: 3 + (i % 3) }, (_, k) => [
      '🍎',
      `お店${i}の${k}`,
      cats[(i + k) % 6],
      1 + ((i + k) % 5),
      (i + k) % 6 < 2 ? [1 + ((i * 3 + k) % 12)] : undefined,
    ]),
  }));
  const links = [];
  for (let i = 0; i < n; i++) {
    if ((i + 1) % W && i + 1 < n) links.push([`t${i}`, `t${i + 1}`]);
    if (i + W < n && i % 2 === 0) links.push([`t${i}`, `t${i + W}`, i % 4 ? 'rail' : 'ship']);
  }
  return { id, name: 'にせ', regions, areas, towns, links };
}
