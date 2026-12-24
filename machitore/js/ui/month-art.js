// 月の行事の絵（SVG）。横160、縦100の座標で描き、画像ファイルは使わない
const INK = '#14213a';

// ---------- 絵の部品 ----------
const circle = (x, y, radius, fill, attributes = '') =>
  `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" ${attributes}/>`;
const rect = (x, y, width, height, fill, cornerRadius = 0) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}" rx="${cornerRadius}" />`;
const shape = (d, fill, attributes = '') => `<path d="${d}" fill="${fill}" ${attributes}/>`;
const line = (d, color, width = 3) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

// 上から下へ色が変わる空。月の絵を何枚か同時に出しても色が混ざらないように、id に空の色を入れる
function sky(top, bottom) {
  const id = `sky-${top.slice(1)}`;
  const stops = `<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>`;
  const gradient = `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>`;
  return `<defs>${gradient}</defs>${rect(0, 0, 160, 100, `url(#${id})`)}`;
}

// count 個を、かたよらないように散らす。draw には番号と、0〜100 の横・縦の位置を渡す
const scatter = (count, draw) =>
  Array.from({ length: count }, (_, i) => draw(i, (i * 61.8) % 100, (i * 38.2) % 100)).join('');

// 5枚の花びらの花
function flower(x, y, scale, color, angle = 0) {
  const petals = [0, 72, 144, 216, 288].map(
    (rotation) => `<ellipse cx="0" cy="-6" rx="4" ry="6.4" fill="${color}" transform="rotate(${rotation})"/>`,
  );
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${petals.join('')}<circle r="2.4" fill="#ffd23f"/></g>`;
}

// ---------- 12か月の絵 ----------
// 1月：初日の出、富士山、門松
function newYear() {
  const pineDecoration = (x) => {
    const bamboo = [-6, 0, 6].map((dx, i) => shape(`M${x + dx - 3} 76V${44 + i * 5}l6 4V76Z`, '#5cb85c'));
    return [
      rect(x - 11, 74, 22, 22, '#c98a4b', 3),
      ...bamboo,
      circle(x - 5, 74, 4, '#ff4d5a'),
      circle(x + 6, 75, 3, '#fff'),
    ].join('');
  };
  return [
    sky('#ffd9b0', '#fff3dc'),
    circle(80, 46, 24, '#ff5a4a'),
    shape('M0 100L46 62L62 74L84 52L124 88L160 70V100Z', '#7fa6d8'),
    shape('M84 52L70 65L78 63L84 69L91 62L98 65Z', '#fff'),
    pineDecoration(24),
    pineDecoration(136),
  ].join('');
}

// 2月：鬼、豆、ます
function beanThrowing() {
  return [
    sky('#cfe2ff', '#f5f9ff'),
    rect(0, 78, 160, 22, '#e9d3a8'),
    circle(112, 48, 22, '#ff5a4a'),
    shape('M97 32l5-15 8 12ZM116 29l9-12 3 16Z', '#ffd23f'), // 角
    circle(105, 46, 3.4, INK),
    circle(120, 46, 3.4, INK),
    line('M103 38l7 4M123 38l-7 4', INK),
    shape('M103 57q9 7 19 0l-2 6h-3l-2-3-3 3Z', '#fff'), // きば
    scatter(15, (i, x, y) => circle(20 + x * 0.62, 20 + y * 0.62, 3.2, i % 3 ? '#e8c078' : '#c9954a')),
    rect(14, 62, 30, 20, '#d9a066', 3),
    line('M14 68h30', '#a9713a'),
  ].join('');
}

// 3月：ひな段と、おだいりさま・おひなさま
function dollFestival() {
  const steps = [0, 1, 2].map((i) => rect(18 - i * 9, 66 + i * 12, 124 + i * 18, 12, i % 2 ? '#ff6b7f' : '#e8394f'));
  const doll = (x, robe, innerRobe) =>
    [
      shape(`M${x - 22} 66Q${x} 26 ${x + 22} 66Z`, robe),
      shape(`M${x - 10} 66Q${x} 44 ${x + 10} 66Z`, innerRobe),
      circle(x, 36, 10, '#ffe6cf'),
      shape(`M${x - 10} 35a10 10 0 0 1 20 0q-10-6-20 0Z`, INK),
      circle(x - 3.6, 38, 1.3, INK),
      circle(x + 3.6, 38, 1.3, INK),
    ].join('');
  return [
    sky('#ffe1ec', '#fff7fa'),
    ...steps,
    doll(56, '#5a7be0', '#24306b'),
    doll(104, '#ff8fb8', '#d9447a'),
    shape('M52 26h8l-4-9Z', INK), // かんむり
    shape('M96 27q8-9 16 0Z', '#ffd23f'),
    flower(22, 24, 1.1, '#ff9ec4'),
    flower(140, 26, 1.1, '#ff9ec4', 30),
  ].join('');
}

// 4月：桜と校舎
function schoolStart() {
  const windowPane = (x) => rect(x, 50, 14, 11, '#7fd0ff', 1);
  return [
    sky('#bfe9ff', '#f1fbff'),
    rect(0, 82, 160, 18, '#8fd07a'),
    rect(24, 60, 9, 28, '#8a5a3b'),
    circle(28, 40, 24, '#ffb3cf'),
    circle(12, 50, 15, '#ffb3cf'),
    circle(47, 50, 16, '#ffb3cf'),
    rect(84, 40, 62, 44, '#fff3dc', 3),
    shape('M78 42L115 20L152 42Z', '#e85d4a'),
    circle(115, 34, 5.5, '#fff'), // 時計
    line('M115 34v-3.4M115 34h2.6', INK, 1.4),
    windowPane(92),
    windowPane(124),
    rect(109, 62, 12, 22, '#8a5f3c'),
    scatter(9, (i, x, y) => flower(x * 1.5 + 5, y * 0.8 + 8, 0.42, '#ff8fb8', i * 40)),
  ].join('');
}

// 5月：こいのぼり
function carpStreamers() {
  const carp = (y, color, length) => {
    const body = `M0 0Q${length * 0.4} -9 ${length} -5L${length + 14} -11L${length + 9} 1L${length + 14} 12L${length} 7Q${length * 0.4} 11 0 8Q-5 4 0 0Z`;
    const scales = `M${length * 0.35} -3q5 6 0 11M${length * 0.6} -3q5 6 0 10`;
    return `<g transform="translate(46 ${y})">${shape(body, color)}${circle(9, 3, 3.6, '#fff')}${circle(9, 3, 1.8, INK)}${line(scales, '#fff', 2)}</g>`;
  };
  return [
    sky('#a8dcff', '#eafaff'),
    rect(38, 8, 5, 92, '#c9954a'),
    circle(40.5, 8, 5, '#ffd23f'),
    carp(22, '#33405a', 62),
    carp(46, '#ff5a6b', 52),
    carp(68, '#3f9bff', 42),
    shape('M0 100Q40 82 80 92T160 86V100Z', '#7cc96a'),
    circle(140, 20, 10, '#fff', 'opacity=".9"'),
    circle(128, 24, 8, '#fff', 'opacity=".9"'),
  ].join('');
}

// 6月：雨、かさ、あじさい
function rainySeason() {
  const petalColors = ['#8f9bff', '#b79bff', '#7fc4ff'];
  const hydrangea = (x, y) =>
    scatter(9, (i) => {
      const distance = i % 3;
      return circle(
        x + Math.cos(i * 2.4) * distance * 5,
        y + Math.sin(i * 2.4) * distance * 4,
        4.4,
        petalColors[i % 3],
      );
    });
  return [
    sky('#a9b9d6', '#dfe8f5'),
    scatter(20, (i, x, y) => line(`M${x * 1.6} ${y * 0.8}l-3 8`, '#7fa6e0', 2)),
    shape('M46 52a34 30 0 0 1 68 0q-8-6-17 0-8-6-17 0-8-6-17 0-8-6-17 0Z', '#ff6b7f'),
    line('M80 24V84q0 8 8 8t7-7', '#5a4030', 3.4),
    hydrangea(26, 80),
    hydrangea(134, 80),
    hydrangea(118, 90),
    shape('M40 96q8-9 16 0Z', '#5cb85c'),
    circle(50, 91, 3, '#fff'),
  ].join('');
}

// 7月：天の川と、短ざくを下げた笹
function starFestival() {
  const strip = (x, y, color) => `${line(`M${x} ${y - 5}v5`, '#fff', 1)}${rect(x - 4, y, 8, 17, color, 1)}`;
  return [
    sky('#141d4d', '#3d4aa0'),
    scatter(26, (i, x, y) => circle(x * 1.6, y * 0.62, i % 4 ? 0.9 : 1.6, '#fff')),
    shape('M10 60Q70 6 160 34L160 46Q76 20 18 70Z', '#8fa6ff', 'opacity=".45"'),
    line('M34 100Q44 60 78 34M58 100Q66 72 96 54', '#5cb85c', 3),
    strip(50, 62, '#ff6b7f'),
    strip(64, 48, '#ffd23f'),
    strip(80, 66, '#6ff7ff'),
    strip(92, 58, '#fff'),
    strip(44, 80, '#ffb3cf'),
    shape('M126 60l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z', '#ffe27a'),
  ].join('');
}

// 8月：花火と、見ている人たち
function fireworks() {
  const SPARK_COUNT = 14;
  const firework = (x, y, color, radius) =>
    Array.from({ length: SPARK_COUNT }, (_, i) => {
      const angle = (i / SPARK_COUNT) * 6.283;
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      const spark = `M${x + dx * radius * 0.35} ${y + dy * radius * 0.35}L${x + dx * radius} ${y + dy * radius}`;
      return `${line(spark, color, 2)}${circle(x + dx * (radius + 3), y + dy * (radius + 3), 1.6, '#fff')}`;
    }).join('');
  const viewer = (x) => `${circle(x, 84, 6, '#1d2657')}${rect(x - 6, 88, 12, 12, '#1d2657', 4)}`;
  return [
    sky('#0e1540', '#2a2f78'),
    firework(48, 34, '#ff6b9f', 22),
    firework(112, 30, '#ffd23f', 26),
    firework(80, 58, '#6ff7ff', 16),
    rect(0, 86, 160, 14, '#0b1030'),
    ...[18, 40, 122, 144].map(viewer),
  ].join('');
}

// 9月：満月、おだんご、すすき
function moonViewing() {
  const dumpling = (x, y) => circle(x, y, 7, '#fffdf2');
  const pampasGrass = (x, i) => {
    const tipY = 52 + i * 5;
    return [
      line(`M${x} 100Q${x - 2} 74 ${x - 12} ${tipY}`, '#d9c58a', 2.4),
      line(`M${x - 12} ${tipY}q-8 0-11 7`, '#f5e7bd', 3.4),
    ].join('');
  };
  return [
    sky('#1c2658', '#54509c'),
    circle(108, 38, 25, '#fff3b8'),
    circle(100, 33, 4, '#f1dd8c'),
    circle(116, 46, 5, '#f1dd8c'),
    rect(18, 80, 52, 6, '#c98a4b'),
    rect(26, 86, 36, 14, '#a9713a'),
    dumpling(30, 74),
    dumpling(44, 74),
    dumpling(58, 74),
    dumpling(37, 63),
    dumpling(51, 63),
    dumpling(44, 52),
    ...[132, 142, 151].map(pampasGrass),
  ].join('');
}

// 10月：徒競走と、万国旗
function sportsDay() {
  const flagColors = ['#ff5a6b', '#ffd23f', '#3f9bff', '#5cb85c', '#fff', '#ff8f3d', '#b89cff'];
  const flag = (color, i) => shape(`M${14 + i * 21} ${15 + Math.sin((i / 6) * 3.14) * 6}h12l-6 12Z`, color);
  const runner = (x, headbandColor) =>
    [
      circle(x, 46, 9, '#ffe0c2'),
      rect(x - 9, 38, 18, 5, headbandColor, 2),
      shape(`M${x - 8} 56h16l3 16h-22Z`, '#fff'),
      line(`M${x - 4} 72l-9 12M${x + 4} 72l10 8M${x - 8} 58l-9 7M${x + 8} 58l9-6`, '#ffe0c2', 4.4),
    ].join('');
  return [
    sky('#9fdcff', '#f0fbff'),
    rect(0, 74, 160, 26, '#e0b77a'),
    ...[80, 88, 96].map((y) => line(`M0 ${y}Q80 ${y - 9} 160 ${y}`, '#fff', 1.6)),
    line('M4 12Q80 30 156 12', INK, 1.4),
    ...flagColors.map(flag),
    runner(56, '#ff5a6b'),
    runner(104, '#fff'),
  ].join('');
}

// 11月：紅葉とどんぐり
function autumnLeaves() {
  const leafColors = ['#ff7a2f', '#ffd23f', '#e8492f'];
  const leaf = (i, x, y) =>
    `<path transform="translate(${x * 1.5 + 6} ${y * 0.6 + 34}) rotate(${i * 47})" d="M0-5q5 5 0 10-5-5 0-10Z" fill="${leafColors[i % 3]}"/>`;
  return [
    sky('#ffdca8', '#fff4dc'),
    shape('M0 100V72Q40 52 84 70T160 62V100Z', '#d98a3a'),
    rect(118, 40, 9, 46, '#7a4e30'),
    circle(122, 32, 24, '#ff7a2f'),
    circle(102, 44, 15, '#ffb52e'),
    circle(143, 44, 15, '#e8492f'),
    circle(42, 78, 13, '#8a5a3b'), // どんぐり
    shape('M31 72q11-14 22 0-11 6-22 0Z', '#5e3a22'),
    line('M42 64v-5', '#5e3a22', 3),
    circle(66, 86, 8, '#a56a42'),
    scatter(12, leaf),
  ].join('');
}

// 12月：クリスマスツリーと雪だるま
function christmas() {
  return [
    sky('#22346f', '#7f9be0'),
    rect(0, 80, 160, 20, '#fff'),
    shape('M112 16L134 48H126L142 70H82L98 48H90Z', '#2f8f4a'),
    rect(107, 70, 10, 12, '#7a4e30'),
    shape('M112 6l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z', '#ffd23f'),
    circle(104, 40, 3.6, '#ff5a6b'),
    circle(120, 48, 3.6, '#6ff7ff'),
    circle(98, 62, 3.6, '#ffd23f'),
    circle(126, 62, 3.6, '#ff8fb8'),
    circle(112, 56, 3.6, '#fff'),
    circle(44, 72, 16, '#fff'), // 雪だるま
    circle(44, 48, 11, '#fff'),
    circle(40, 46, 1.6, INK),
    circle(48, 46, 1.6, INK),
    shape('M43 49l10 2-10 2Z', '#ff8f3d'),
    rect(34, 56, 20, 5, '#ff5a6b', 2),
    rect(36, 32, 16, 8, '#33405a', 1),
    rect(31, 39, 26, 3, '#33405a', 1),
    scatter(18, (i, x, y) => circle(x * 1.6, y * 0.9, 1.7, '#fff', 'opacity=".9"')),
  ].join('');
}

const DRAW_MONTH = {
  1: newYear,
  2: beanThrowing,
  3: dollFestival,
  4: schoolStart,
  5: carpStreamers,
  6: rainySeason,
  7: starFestival,
  8: fireworks,
  9: moonViewing,
  10: sportsDay,
  11: autumnLeaves,
  12: christmas,
};
export const monthArt = (month) =>
  `<svg class="mArt" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${DRAW_MONTH[month]()}</svg>`;

// 絵に添える、月の行事の名前
export const MONTH_EVENT = {
  1: 'お正月',
  2: 'せつぶん',
  3: 'ひなまつり',
  4: '入学と さくら',
  5: 'こいのぼり',
  6: 'つゆと あじさい',
  7: 'たなばたと 夏休み',
  8: '花火大会',
  9: 'お月見',
  10: 'うんどう会',
  11: 'もみじと どんぐり',
  12: 'クリスマスと 雪',
};
